#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 16, item 1; the owner, 2026-12-07: the ThinkPad on a phone's hotspot said "Connected" and nothing
# reached the internet: the phone answered every connection beyond itself with "network unreachable"): rudolfd's network check
# (rudolfd-netportal.inc, compiled from rudolfd.c: fixtures/netportal.c) says why there is no internet. In network namespaces of
# their own: this computer (np0, 10.77.0.2, its default route through 10.77.0.1) and a stand-in network (namespace "gw": np1,
# 10.77.0.1) that, as told, refuses (no way on: "unreachable" at once, as the phone did), drops everything (a blackhole), has a
# name server that never answers, or passes traffic to a stand-in internet (203.0.113.80 and .81, Firefox's and Ubuntu's checks).
#   1. refused: "unreachable" from the gateway at once; 2. timeout: everything dropped (8 s), asked by a child that is "nobody";
#   3. nodns: the network's name server asked, never answers; 4. the stand-in internet answers: online, no reason; 5. noroute:
#      an address, no default route (and a name server with no way to it)
#   6. the main loop: a network joined that refuses: "none" with "refused" in RUN/netportal.json, said to the desktop (RUN/events)
#      and in the health log, once; GET net/portal and net/status carry it
#   7. the reason changes (refused, then dropped): said again; 8. through again (POST check=1): online, the reason gone
#   9. the default route removed (the adapter keeps its address): checked within seconds, noroute
#  10. Settings › Privacy off: state off, no reason, nothing asked of the network
#  11. still the one request: only the check's address is asked when it answers
# Needs root (unshare: private network and mount namespaces; ip netns), gcc, python3, ip.   sh noinet164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for x in gcc python3 ip unshare; do command -v $x >/dev/null || { echo "SKIP: needs $x"; exit 0; }; done
[ -z "$NI164_INNER" ] && exec env NI164_INNER=1 unshare -m -n --propagation private sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/ni164.XXXXXX); chmod 755 $T; PIDS=""
cleanup() { for p in $PIDS; do kill $p 2>/dev/null; done; ip netns del gw 2>/dev/null; rm -rf $T; }
trap cleanup EXIT; trap "exit 1" INT TERM
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
w8() { i=0; while [ $i -lt ${2:-50} ]; do eval "$1" && return 0; timeout 0.2 tail -f /dev/null; i=$((i+1)); done; return 1; }
mount -t tmpfs none /run; mkdir -p /run/rudolf /run/netns /persist; mount -t tmpfs none /persist; touch /run/rudolf/persistent
ip link set lo up
ip netns add gw 2>$T/e || { cat $T/e; echo "SKIP: no ip netns here"; exit 0; }
ip link add np0 type veth peer name np1 2>/dev/null || { echo "SKIP: no veth adapters here"; exit 0; }
ip link set np1 netns gw
G() { ip netns exec gw "$@"; }
G ip link set lo up; G ip addr add 10.77.0.1/24 dev np1; G ip link set np1 up; G sh -c 'echo 1 > /proc/sys/net/ipv4/ip_forward'
G sh -c 'echo 0 > /proc/sys/net/ipv4/icmp_ratelimit' 2>/dev/null   # (every "unreachable" said, as a test asks often)
ip addr add 10.77.0.2/24 dev np0; ip link set np0 up; ip route add default via 10.77.0.1 dev np0
w8 'ping -c1 -W1 10.77.0.1 >/dev/null 2>&1 || G ip neigh show | grep -q 10.77.0.2 || [ -n "$(ip neigh show 10.77.0.1)" ]' 10
printf '127.0.0.1 localhost\n203.0.113.80 ff.check.test\n203.0.113.81 ub.check.test\n' > $T/hosts; mount --bind $T/hosts /etc/hosts
printf 'nameserver 10.77.0.1\noptions timeout:1 attempts:1\n' > $T/resolv; touch /etc/resolv.conf 2>/dev/null; mount --bind $T/resolv /etc/resolv.conf
gcc -O2 -w -o $T/t $HERE/fixtures/netportal.c -lz -lcrypto 2>$T/cc || gcc -O2 -w -o $T/t $HERE/fixtures/netportal.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build (rudolfd)"; exit 1; }
# the stand-in network's name server: every question logged, none answered
cat > $T/dns.py <<'P'
import socket, sys
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.bind(('10.77.0.1', 53))
while True:
    d, a = s.recvfrom(2048)
    with open(sys.argv[1] + '/dnslog', 'a') as f: f.write(a[0] + '\n')
P
# the stand-in internet (in gw, on 203.0.113.80 and .81 once they are given): Firefox's "success", Ubuntu's 204; every request logged
cat > $T/net.py <<'P'
import http.server, sys, json
T, addr, kind = sys.argv[1], sys.argv[2], sys.argv[3]
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        with open(T + '/netlog', 'a') as f: f.write(json.dumps({'to': addr, 'from': self.client_address[0], 'path': self.path}) + '\n')
        if kind == 'ff': self.send_response(200); self.send_header('Content-Type', 'text/plain'); self.end_headers(); self.wfile.write(b'success\n')
        else: self.send_response(204); self.end_headers()
http.server.HTTPServer.allow_reuse_address = True
http.server.HTTPServer((addr, 80), H).serve_forever()
P
G python3 -I $T/dns.py $T & PIDS="$PIDS $!"
# the network, as told: refuse (no way on), drop (a blackhole), online (the stand-in internet reached)
net() {
	G ip route del default 2>/dev/null; G ip addr del 203.0.113.80/32 dev lo 2>/dev/null; G ip addr del 203.0.113.81/32 dev lo 2>/dev/null
	case $1 in
	refuse) ;;
	drop) G ip route add blackhole default;;
	online) G ip addr add 203.0.113.80/32 dev lo; G ip addr add 203.0.113.81/32 dev lo
		if [ -z "$WEB" ]; then G python3 -I $T/net.py $T 203.0.113.80 ff & WEB="$!"; G python3 -I $T/net.py $T 203.0.113.81 ub & WEB="$WEB $!"; PIDS="$PIDS $WEB"; fi
		w8 'G python3 -c "import socket;socket.create_connection((\"203.0.113.80\",80),1);socket.create_connection((\"203.0.113.81\",80),1)" 2>/dev/null' 50;;
	esac
}
WEB=""
export RUDOLFD_NETCHECK='http://ff.check.test/success.txt|success;http://ub.check.test/|204'
NODNS='http://nx-ff.check.test/success.txt|success;http://nx-ub.check.test/|204'
chk() { $T/t check 2>$T/child; }
st() { python3 -c 'import json,sys; d=json.loads(sys.stdin.read()); print(d["state"]+"|"+d.get("why","?"))' 2>&1; }
secs() { python3 -c 'import time;print(time.monotonic())'; }
net refuse; a=$(secs); o=$(chk); b=$(secs)
ok "1. the network refuses (\"unreachable\" from its gateway at once, as the phone's hotspot did): none, refused, at once (not after 8 s)" "$([ "$(echo "$o" | st)" = "none|refused" ] && echo 1)$(python3 -c "print(1 if $b-$a < 5 else 0)")" "$o $(python3 -c "print($b-$a)")"
net drop; a=$(secs); ( chk > $T/o2 ) & A=$!; w8 'grep -q child $T/child' 25; cp=$(sed -n 's/child //p' $T/child); timeout 1 tail -f /dev/null
u=$(awk '/^Uid:/{print $2}' /proc/$cp/status 2>/dev/null); wait $A; b=$(secs); o=$(cat $T/o2)
ok "2. the network drops everything: none, timeout (after the 8 s); asked by a child that is not root (uid $u)" "$([ "$(echo "$o" | st)" = "none|timeout" ] && echo 1)$(python3 -c "print(1 if $b-$a >= 7.5 else 0)")$([ -n "$u" ] && [ "$u" != 0 ] && echo 1)" "$o $(python3 -c "print($b-$a)") uid=$u"
net online; : > $T/dnslog; o=$(RUDOLFD_NETCHECK="$NODNS" chk)
ok "3. the network's name server asked, never answers: none, nodns" "$([ "$(echo "$o" | st)" = "none|nodns" ] && echo 1)$([ -s $T/dnslog ] && echo 1)" "$o / $(cat $T/dnslog)"
o=$(chk)
ok "4. the stand-in internet answers: online, no reason" "$([ "$(echo "$o" | st)" = "online|" ] && echo 1)" "$o"
ip route del default; o=$(chk)
r1=$(echo "$o" | st)
printf 'nameserver 10.99.0.53\noptions timeout:1 attempts:1\n' > $T/resolv; o2=$(RUDOLFD_NETCHECK="$NODNS" chk); printf 'nameserver 10.77.0.1\noptions timeout:1 attempts:1\n' > $T/resolv
ok "5. an address but no default route: none, noroute (from the connection; and from a name server with no way to it)" "$([ "$r1" = "none|noroute" ] && echo 1)$([ "$(echo "$o2" | st)" = "none|noroute" ] && echo 1)$(has "$o" '"network":"np0 10.77.0.2"')" "$o / $o2"
ip route add default via 10.77.0.1 dev np0
# ---- 6-10: the main loop
rm -f /run/rudolf/netportal.json /run/rudolf/events; net refuse; : > $T/netlog
$T/t tick 75 & L=$!; PIDS="$PIDS $L"
w8 'grep -q "netportal none" /run/rudolf/events 2>/dev/null' 50
o=$($T/t 'GET net/portal' | cut -d'|' -f2-); s=$($T/t 'GET net' | cut -d'|' -f2-)
ok "6. a network joined that refuses: none with refused kept, said to the desktop and in the health log; net/portal and net/status carry it" "$([ "$(grep -c 'netportal none' /run/rudolf/events)" = 1 ] && echo 1)$(echo "$o" | python3 -c 'import json,sys; d=json.load(sys.stdin)["portal"]; print(1 if d["state"]=="none" and d["why"]=="refused" else 0)' 2>&1)$(echo "$s" | python3 -c 'import json,sys; d=json.load(sys.stdin)["portal"]; print(1 if d["why"]=="refused" else 0)' 2>&1)$(grep -q 'no internet: it refuses to pass traffic' /persist/var/log/health.log && echo 1)" "$o / $(cat /run/rudolf/events) / $(cat /persist/var/log/health.log 2>/dev/null)"
net drop; $T/t 'POST net/portal?check=1' >/dev/null; w8 '[ "$(grep -c "netportal none" /run/rudolf/events)" = 2 ]' 120
o=$($T/t 'GET net/portal' | cut -d'|' -f2-)
ok "7. the reason changes (now everything dropped): said again, timeout kept, in the health log" "$(has "$o" '"why":"timeout"')$([ "$(grep -c 'netportal none' /run/rudolf/events)" = 2 ] && echo 1)$(grep -q 'no internet: nothing answered in 8 s' /persist/var/log/health.log && echo 1)" "$o / $(cat /run/rudolf/events)"
net online; $T/t 'POST net/portal?check=1' >/dev/null; w8 'grep -q "netportal online" /run/rudolf/events' 120
o=$($T/t 'GET net/portal' | cut -d'|' -f2-)
ok "8. through again (POST check=1): online, the reason gone" "$(has "$o" '"state":"online"')$(has "$o" '"why":""')" "$o"
c1=$(echo "$o" | sed 's/.*"checked":\([0-9]*\).*/\1/'); timeout 2 tail -f /dev/null; $T/t 'POST net/portal?check=1' >/dev/null; w8 '[ "$($T/t "GET net/portal" | sed "s/.*\"checked\":\([0-9]*\).*/\1/")" -gt "$c1" ]' 60
o=$($T/t 'GET net/portal' | cut -d'|' -f2-)
ok "8b. asked again with the same answer: when it was last checked moves on (the desktop's Check now waits for that)" "$([ "$(echo "$o" | sed 's/.*"checked":\([0-9]*\).*/\1/')" -gt "$c1" ] 2>/dev/null && has "$o" '"state":"online"')" "$c1 $o"
net refuse; ip route del default; w8 '[ "$(grep -c "netportal none" /run/rudolf/events)" = 3 ]' 60
o=$($T/t 'GET net/portal' | cut -d'|' -f2-)
ok "9. the default route removed, the address kept: checked within seconds, noroute" "$(has "$o" '"why":"noroute"')$(has "$o" '"state":"none"')$(grep -q 'no internet: it gave no way out' /persist/var/log/health.log && echo 1)" "$o / $(cat /run/rudolf/events)"
ip route add default via 10.77.0.1 dev np0; w8 'grep -q "\"why\":\"refused\"" /run/rudolf/netportal.json' 60
$T/t 'POST net/portal?on=0' >/dev/null; w8 'grep -q "netportal off" /run/rudolf/events' 15; c=$(wc -l < $T/netlog); timeout 4 tail -f /dev/null
o=$($T/t 'GET net/portal' | cut -d'|' -f2-)
ok "10. Settings › Privacy off: state off, no reason; nothing asked of the network" "$(has "$o" '"state":"off"')$(has "$o" '"why":""')$(has "$o" '"check":false')$([ "$(wc -l < $T/netlog)" = "$c" ] && echo 1)" "$o"
kill $L 2>/dev/null
# ---- 11: still the one request: what reached the stand-in internet, and who asked
net online; : > $T/netlog; chk > $T/o11
ok "11. still the one plain request: to the check's address only (Firefox's; Ubuntu's not needed when it answers), its path" "$([ "$(wc -l < $T/netlog)" = 1 ] && echo 1)$(has "$(cat $T/netlog)" '"to": "203.0.113.80"')$(has "$(cat $T/netlog)" '"path": "/success.txt"')$(has "$(cat $T/o11)" '"state":"online"')" "$(cat $T/netlog) / $(cat $T/o11)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
