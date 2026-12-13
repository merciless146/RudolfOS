#!/bin/sh
# 1.6.4 (docs/pentest-benchmark.md section 8, W-2): a Windows program's listener behind the firewall. On the ThinkPad
# (1.6.3) wineserver64 held UDP 0.0.0.0:7819; a program under Wine may bind any port on every address. Here, in network
# namespaces of this test's own (never the host's network or firewall): this computer's namespace with "wlan0" (the home
# network: private and public IPv4, ULA and global IPv6 peers), "ap0" (this computer's hotspot) and "wwan0" (a cellular
# modem's, in the firewall's cellular set); the firewall's real rules (iso/sys/root/usr/lib/rudolf/firewall, as the
# release loads them) loaded with nft; a stand-in Windows program (fixtures/winelisten.py) bound to UDP and TCP on
# 0.0.0.0 and [::] on 7819 and the ports the feature chains use (mDNS 5353, WSD 3702, remote 8443, the hotspot's 53 and
# 67, the LAN game relay's, DHCP's 68 and 546, one other); each feature chain off, on alone, all on together (as
# Settings and rudolfd turn them on: firewall remote on, hotspot IF, duel on PORT, wsd open), and off again; from each
# peer, to each port, UDP (from an ordinary port, and mDNS- and DHCP-shaped) and TCP. Nothing may reach the stand-in
# but what a chain deliberately lets in (and then only that feature's own port, protocol and peers); the control, with
# the firewall off, sees every case arrive.
# Needs unshare, ip (iproute2), nft, python3, nsenter. As root (CI: sudo) or, where user namespaces are allowed, as anyone.
#   sh winelisten164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; FX=$HERE/fixtures/winelisten.py
for c in unshare ip nft python3 nsenter; do command -v $c >/dev/null || { echo "SKIP: needs $c"; exit 0; }; done
if [ -z "$WL164_INNER" ]; then
	if [ "$(id -u)" = 0 ]; then exec env WL164_INNER=1 unshare -n sh "$0" "$@"; else exec env WL164_INNER=1 unshare -rn sh "$0" "$@"; fi
fi
T=$(mktemp -d); PIDS=""
cleanup() { for p in $PIDS; do kill $p 2>/dev/null; done; rm -rf "$T"; }   # (only what this test started)
trap cleanup EXIT INT TERM
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 3000)"; F=$((F+1)); fi; }
w8() { i=0; while [ $i -lt 50 ]; do eval "$1" && return 0; timeout 0.1 tail -f /dev/null; i=$((i+1)); done; return 1; }
DUEL=41234
# (a kernel without IPv6, as some sandboxes have: the IPv6 cases left out, and said; GitHub's runner has it)
WL_NO6=0; [ -e /proc/net/if_inet6 ] || { WL_NO6=1; echo "NOTE: no IPv6 in this kernel: the IPv6 cases are left out here"; }; export WL_NO6

# ---- the networks: L the home network's peer (wlan0), H a device on this computer's hotspot (ap0), C a cellular one (wwan0)
ip link set lo up
for n in L H C; do unshare -n tail -f /dev/null & eval P$n=$!; eval PIDS=\"\$PIDS \$P$n\"; done
nsok() { for p in $PL $PH $PC; do [ "$(readlink /proc/$p/ns/net)" != "$(readlink /proc/self/ns/net)" ] || return 1; done; }
w8 nsok
mk() {   # mk IF PEERIF PID "4ADDR..." "6ADDR..."  (this computer's .1 / ::1, the peer's .2 / ::2)
	ip link add $1 type veth peer name $2 && ip link set $2 netns $3 || { echo "SKIP: veth pairs cannot be made here"; exit 0; }
	nsenter -t $3 -n ip link set lo up
	for a in $4; do ip addr add $a.1/24 dev $1 && nsenter -t $3 -n ip addr add $a.2/24 dev $2 || { echo "FAIL: the addresses $a.1/.2"; exit 1; }; done
	[ $WL_NO6 = 1 ] || for a in $5; do ip addr add $a::1/64 dev $1 nodad && nsenter -t $3 -n ip addr add $a::2/64 dev $2 nodad || { echo "FAIL: the addresses $a::1/::2"; exit 1; }; done
	ip link set $1 up; nsenter -t $3 -n ip link set $2 up
	nsenter -t $3 -n ip route add 224.0.0.0/4 dev $2 2>/dev/null
}
mk wlan0 lan0 $PL "192.168.77 203.0.113" "fd77 2001:db8:77"
mk ap0 hs0 $PH "10.42.0" "fd42"
mk wwan0 cell0 $PC "10.64.0" "fd64"
w8 "ip -o link show wlan0 | grep -q LOWER_UP && ip -o link show ap0 | grep -q LOWER_UP && ip -o link show wwan0 | grep -q LOWER_UP"

# ---- the stand-in Windows program: UDP and TCP on 0.0.0.0 and [::], every port; UDP also in the mDNS group on each link
PORTS=7819,5353,3702,8443,53,67,68,546,40000,$DUEL
python3 $FX standin $PORTS 192.168.77.1,10.42.0.1,10.64.0.1 $T/got $T/ready 2>$T/standin.err & PIDS="$PIDS $!"
w8 "[ -s $T/ready ]"
U4=$(cat /proc/net/udp); U6=$(cat /proc/net/udp6 2>/dev/null); T4=$(cat /proc/net/tcp); T6=$(cat /proc/net/tcp6 2>/dev/null); miss=""
for p in $(echo $PORTS | tr , ' '); do h=$(printf %04X $p)
	echo "$U4" | grep -q " 00000000:$h " || miss="$miss udp4:$p"; echo "$T4" | grep -q " 00000000:$h 00000000:0000 0A " || miss="$miss tcp4:$p"
	[ $WL_NO6 = 1 ] && continue
	echo "$U6" | grep -q " 00000000000000000000000000000000:$h " || miss="$miss udp6:$p"; echo "$T6" | grep -q " 00000000000000000000000000000000:$h 00000000000000000000000000000000:0000 0A " || miss="$miss tcp6:$p"
done
ok "1. the stand-in Windows program listens on UDP and TCP, 0.0.0.0 and [::], on 7819 and every feature chain's port (as wineserver64 held UDP 0.0.0.0:7819)" "$([ -z "$miss" ] && echo 1)" "missing:$miss $(cat $T/standin.err)"

# ---- the firewall: its real rules (its paths moved into this test's folder), wwan0 a cellular modem's
mkdir -p $T/p $T/run; sed -e "s#/persist/etc#$T/p#g" -e "s#/run/rudolf#$T/run#g" $SYS/root/usr/lib/rudolf/firewall > $T/fw; chmod +x $T/fw
$T/fw start && $T/fw cellular add wwan0
ok "2. the firewall's rules load (nft) in this namespace, wwan0 in its cellular set" "$(nft list table inet rudolf >/dev/null 2>&1 && nft list set inet rudolf cellular | grep -q '"wwan0"' && echo 1)" "$(nft list ruleset 2>&1 | head -40)"
blocked() { $T/fw status | awk '{print $2}'; }

# run STATE: every peer's cases at once; then what reached the stand-in against what the rules mean to let in
run() {
	python3 $FX cases $1 $DUEL > $T/cases.$1; : > $T/got
	for n in L H C; do case $n in L) pr=lan;; H) pr=hs;; C) pr=cell;; esac; eval pp=\$P$n
		nsenter -t $pp -n python3 $FX probe $T/cases.$1 $pr 2>>$T/probe.err & eval Q$n=$!; done
	wait $QL; wait $QH; wait $QC; timeout 0.7 tail -f /dev/null
	python3 - $T/cases.$1 $T/got <<'EOF'
import json, sys
cs = json.load(open(sys.argv[1])); got = set(l.strip() for l in open(sys.argv[2]) if l.strip())
exp = set(c[0] for c in cs if c[9]); tags = set(c[0] for c in cs)
extra = sorted(got & tags - exp); lost = sorted(exp - got); stray = sorted(got - tags)
print('cases %d expected-in %d got %d' % (len(cs), len(exp), len(got & tags)))
for t in extra: print('GOT-THROUGH ' + t)
for t in lost: print('NOT-ARRIVED ' + t)
for t in stray: print('STRAY ' + t)
EOF
}
summ() { echo "$1" | head -1; }
bad() { echo "$1" | grep -E '^(GOT-THROUGH|NOT-ARRIVED|STRAY) ' | head -40; }

b0=$(blocked); o=$(run base); b1=$(blocked)
ok "3. every feature chain off: nothing reaches the stand-in from any peer (UDP and TCP, IPv4 and IPv6, port 7819 among them) but DHCP's and multicast DNS's answers on their own ports ($(summ "$o")); the blocked counter rose ($b0 -> $b1)" "$([ -z "$(bad "$o")" ] && [ "$b1" -gt "$b0" ] && echo 1)" "$(bad "$o")"
$T/fw remote on; o=$(run remote)
ok "4. remote access on: and TCP 8443 from the local network's private and ULA addresses (and the hotspot's), not from a public or global address nor the cellular link; nothing else ($(summ "$o"))" "$([ -z "$(bad "$o")" ] && echo 1)" "$(bad "$o")"
$T/fw remote off; $T/fw hotspot ap0; o=$(run hotspot)
ok "5. the hotspot on (ap0): and UDP 53, 67 and TCP 53 from the hotspot's devices only; nothing else ($(summ "$o"))" "$([ -z "$(bad "$o")" ] && echo 1)" "$(bad "$o")"
$T/fw hotspot off; $T/fw duel on $DUEL; o=$(run duel)
ok "6. a LAN game hosted (duel on $DUEL): and TCP $DUEL from private IPv4 addresses, not the cellular link; nothing else ($(summ "$o"))" "$([ -z "$(bad "$o")" ] && echo 1)" "$(bad "$o")"
$T/fw duel off; $T/fw wsd open; o=$(run wsd)
ok "7. WS-Discovery's window open (wsd open): and UDP 3702 from private IPv4 addresses, not the cellular link; nothing else ($(summ "$o"))" "$([ -z "$(bad "$o")" ] && echo 1)" "$(bad "$o")"
timeout 11 tail -f /dev/null
$T/fw remote on; $T/fw hotspot ap0; $T/fw duel on $DUEL; $T/fw wsd open; o=$(run all)
ok "8. every feature chain on together: only the union of 4-7 gets through, each to its own port, protocol and peers ($(summ "$o"))" "$([ -z "$(bad "$o")" ] && echo 1)" "$(bad "$o")"
$T/fw remote off; $T/fw hotspot off; $T/fw duel off; timeout 11 tail -f /dev/null; o=$(run after)
ok "9. each turned off again (and WS-Discovery's window closed by itself after ten seconds): as 3 ($(summ "$o"))" "$([ -z "$(bad "$o")" ] && echo 1)" "$(bad "$o")"
$T/fw off; o=$(run off)
ok "10. (control) the firewall off: every case reaches the stand-in, so 3-9 were the firewall's doing ($(summ "$o"))" "$([ -z "$(bad "$o")" ] && echo 1)" "$(bad "$o") $(head -c 800 $T/probe.err)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
