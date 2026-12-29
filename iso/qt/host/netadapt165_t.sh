#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 22): a network adapter plugged in by USB waits for an answer, and no network's own words
# take more of the traffic than they must. netplug with a stand-in /sys; udhcpc.sh with BusyBox's ip on the kernel's own
# routes, in a network namespace of its own (nothing of the computer's network is touched).
#   sudo sh netadapt165_t.sh          Needs root, unshare, busybox, veth.                                 GPL-2.0-or-later.
if [ "$1" != in ]; then command -v busybox >/dev/null && unshare -n true 2>/dev/null || { echo "SKIP: needs root, unshare and busybox"; exit 0; }; exec unshare -n sh "$0" in; fi
HERE=$(cd "$(dirname "$0")" && pwd); L=${NETADAPT_LIB:-$HERE/../../sys/root/usr/lib/rudolf}; W=$(mktemp -d /tmp/netadapt.XXXXXX) || exit 1
trap 'for p in $(cat $W/run/nointernet/*.pid 2>/dev/null); do kill $p 2>/dev/null; done; rm -rf "${W:?}"' EXIT; P=0; F=0
ok() { if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
is() { [ "$2" = "$3" ]; ok "$1" $? "$2, not $3"; }
# ---- the adapters (netplug)
S=$W/sys; N=$S/class/net; U=$S/bus/usb/devices; mkdir -p $N $U $S/drivers/r8152 $S/drivers/rndis_host $S/drivers/e1000e $W/run $W/etc
usb() {   # DEV IF VID PID SERIAL MAC DRIVER PRODUCT
	d=$S/devices/usb1/$1; mkdir -p "$d/$1:1.0/net/$2"; echo $3 > $d/idVendor; echo $4 > $d/idProduct; [ -z "$5" ] || echo $5 > $d/serial; echo "$8" > $d/product; echo 'Maker "x"' > $d/manufacturer
	ln -sfn ../../../devices/usb1/$1 $U/$1; ln -sfn $S/drivers/$7 "$d/$1:1.0/driver"; echo $6 > "$d/$1:1.0/net/$2/address"; ln -sfn "$d/$1:1.0" "$d/$1:1.0/net/$2/device"; ln -sfn "$d/$1:1.0/net/$2" $N/$2; }
gone() { rm -f "${N:?}/${1:?}"; }
mkdir -p $S/devices/pci0/net/eth0; echo 00:11:22:33:44:55 > $S/devices/pci0/net/eth0/address; ln -s $S/devices/pci0 $S/devices/pci0/net/eth0/device; ln -s $S/drivers/e1000e $S/devices/pci0/driver; ln -s $S/devices/pci0/net/eth0 $N/eth0
np() { env RUDOLF_SYS=$S RUDOLF_RUN=$W/run RUDOLF_ETC=$W/etc RUDOLF_VAR=$W/var RUDOLF_NOUP=1 RUDOLF_PROCNET=$W/none RUDOLF_MM=/none "$@"; }
plug() { np ACTION=add INTERFACE=$1 sh $L/netplug; }; unplug() { np ACTION=remove INTERFACE=$1 sh $L/netplug; }
cmd() { np sh $L/netplug "$@"; }
last() { tail -1 $W/run/up.log 2>/dev/null; }
js() { cmd adapters | python3 -c "import json,sys; j=json.load(sys.stdin); a={x['if']:x for x in j['adapters']}; print(*[$1])"; }
usb 1-1 eth1 0bda 8153 000001 00:e0:4c:00:00:01 r8152 "Dock LAN"
plug eth1; is "1. the first start with this: an adapter that is there is kept as allowed, and used" "$(last) $(js "a['eth1']['allowed'], a['eth1']['held']")" "eth1 yes False"
echo '#on' >> $W/etc/rudolf-adapters
usb 1-2 eth2 0bda 8153 000001 00:e0:4c:00:00:02 r8152 "Turtle"
plug eth2; is "2. another one after it, the same make and serial number: it waits, and nothing starts on it" "$(last) $(js "a['eth2']['allowed'], a['eth2']['held'], j['ask']['dev'], j['ask']['name']")" "=eth2 new True 1-2 Turtle"
grep -q '"a":"ask","net":true,"dev":"1-2"' $W/run/events; ok "3. the desktop is told to ask" $?
! grep -q '"t":"net","if":"eth2"' $W/run/events; ok "...and not that it is connected" $?
plug eth0; is "4. a built-in adapter is never asked about" "$(last) $(js "a['eth0']['allowed']")" "eth0 builtin"
cmd deny 1-2 >/dev/null; is "5. the answer no: held, still listed, not asked again" "$(js "a['eth2']['allowed'], a['eth2']['held'], j['ask']")" "no True None"
unplug eth2; : > $W/run/events; plug eth2; is "6. plugged in again: still no, no question" "$(last) $(grep -c '"a":"ask"' $W/run/events) $(js "a['eth2']['allowed']")" "=eth2 0 no"
cmd allow 1-2 >/dev/null; is "7. allowed: used at once" "$(last) $(js "a['eth2']['allowed'], a['eth2']['held']")" "eth2 yes False"
cmd deny 1-2 >/dev/null; is "8. taken back while in use: stopped" "$(tail -2 $W/run/up.log | tr '\n' ' ')$(js "a['eth2']['held']")" "-eth2 =eth2 True"
cmd allow 1-2 >/dev/null; unplug eth2; gone eth2; usb 1-2 eth3 0bda 8153 000001 00:e0:4c:00:00:99 r8152 "Turtle"
plug eth3; is "9. the same make with another hardware address is another adapter: it waits" "$(js "a['eth3']['allowed'], a['eth3']['held']")" "new True"
usb 1-3 usb0 18d1 4ee3 PHONE1 02:00:00:00:00:01 rndis_host "Pixel"; plug usb0; cmd allow 1-3 >/dev/null; unplug usb0; echo 02:00:00:00:00:77 > $N/usb0/address
plug usb0; is "10. a phone, which makes a new hardware address each time, is asked about once" "$(last) $(js "a['usb0']['allowed']")" "usb0 yes"
cmd local eth0 >/dev/null; np sh $L/netplug localok eth0; ok "11. without internet its own devices allowed: a built-in one too" $?
cmd nolocal eth0 >/dev/null; ! np sh $L/netplug localok eth0; ok "...and taken back" $?
np sh $L/netplug allow '1-2;id' >/dev/null 2>&1; is "12. a name that is not one is refused" $? 2
cmd allow 9-9 >/dev/null 2>&1; is "...and one that is not plugged in" $? 1
# ---- the requests (rudolfd's api(), rudolfd-netadapt.inc; the helper rudolf-network, which runs netplug)
if command -v gcc >/dev/null; then I=$HERE/../../sys; mkdir -p $W/root $W/lib; printf '#!/bin/sh\nexport RUDOLF_SYS=%s RUDOLF_RUN=%s RUDOLF_ETC=%s RUDOLF_VAR=%s RUDOLF_NOUP=1 RUDOLF_PROCNET=%s/none RUDOLF_MM=/none\nexec sh %s "$@"\n' $S $W/run $W/etc $W/var $W $L/netplug > $W/lib/netplug; chmod +x $W/lib/netplug
	printf 'RR_TEST_LIB=%s/lib\nRR_TEST_HEALTH=%s/health.log\nRR_TEST_DIR=%s/root\nRR_TEST_RUN=%s/run\nRR_TEST_SYS=%s/sys\n' $W $W $W $W $W > $W/rr.conf
	gcc -O2 -w -DRD_ROOT_DIR="\"$W/root\"" -DFRESH_FILE="\"$W/fresh\"" -DFRESH_DIR="\"$W/freshd\"" -o $W/api $HERE/fixtures/usbholdapi.c -lz 2>$W/cc && gcc -O2 -Wall -Wno-format-truncation -DRR_TEST -DRR_TEST_CONF="\"$W/rr.conf\"" -o $W/root/network $I/rudolf-network.c 2>>$W/cc; ok "13. rudolfd and the helper build" $? "$(head -5 $W/cc)"
	chmod 700 $W/root/network
	printf '#!/bin/sh\necho "{\"ok\":true,\"locked\":false,\"held\":[],\"ask\":null,\"kept\":[]}"\n' > $W/root/devices; chmod +x $W/root/devices
	t() { $W/api $W/run "$1" 2>&1; }
	o=$(t "GET net/adapters"); case "$o" in *' 200 '*'"dev":"1-2"'*'"allowed":"new"'*) true;; *) false;; esac; ok "14. GET net/adapters: what netplug says" $? "$o"
	o=$(t "GET usb/hold"); echo "${o#*|}" | python3 -c "import json,sys; j=json.load(sys.stdin); a=j['ask']; sys.exit(not (a['net'] is True and a['dev']=='1-2' and j['kept']==[]))"; ok "15. GET usb/hold carries it as its question, whole JSON" $? "$o"
	o=$(t "POST net/adapter/allow?dev=1-2"); case "$o" in *' 403 '*'"fresh":"net/adapter/allow"'*) true;; *) false;; esac; ok "16. allowing it without an administrator's permission: refused" $? "$o"
	echo off > $W/fresh; o=$(t "POST net/adapter/allow?dev=1-2")$(t "POST net/adapter/local?dev=1-2"); case "$o" in *' 403 '*' 403 '*) true;; *) false;; esac; ok "...also while \"Ask again before system changes\" is off" $? "$o"
	is "...and it still waits" "$(js "a['eth3']['allowed'], a['eth3']['held']")" "new True"
	o=$(t "POST net/adapter/deny?dev=1-2"); case "$o" in *' 200 '*) true;; *) false;; esac; ok "17. not allowing it needs none" $? "$o"; is "...and is kept" "$(js "a['eth3']['allowed']")" no
	$W/root/network dhcp eth3 >/dev/null 2>&1; [ $? != 0 ]; ok "...and Settings' \"Use automatic\" does not start it" $?
	o=$(t "POST net/adapter/deny?dev=1-2;id")$(t "POST net/adapter/deny?dev=-x")$(t "GET net/adapter/deny?dev=1-2"); case "$o" in *' 400 '*' 400 '*' 405 '*) true;; *) false;; esac; ok "18. a name that is not one, or a GET: refused" $? "$o"
fi
# ---- the routes (udhcpc.sh)
REAL=$(command -v ip)   # (iproute2: "route get", veth; the script itself has BusyBox's, as on Rudolf OS)
B=$W/bin; mkdir -p $B $W/proc; ln -s "$(command -v busybox)" $B/ip; IPR=$REAL; printf '#!/bin/sh\nwhile [ $# -gt 0 ]; do [ "$1" = -I ] && i=$2; shift; done; [ -e %s/online.$i ]\n' $W > $B/ping
printf '#!/bin/sh\n[ -e %s/localok ]\n' $W > $B/np; chmod +x $B/ping $B/np; mkdir -p $W/proc/ipv6/conf/rg; echo 0 > $W/proc/ipv6/conf/rg/disable_ipv6; v6() { cat $W/proc/ipv6/conf/rg/disable_ipv6; }; export PATH=$B:$PATH; rm -rf "${W:?}/run"; mkdir -p $W/run/dns
$IPR link add wl type veth peer name wlp 2>/dev/null || { echo "SKIP: no veth here: the routes were not tried"; echo "$P passed, $F failed"; [ $F = 0 ]; exit; }
$IPR link add rg type veth peer name rgp; for i in lo wl wlp rg rgp; do ip link set $i up; done
ip addr add 192.168.1.50/24 dev wl; ip route add default via 192.168.1.1 dev wl metric 600; echo "nameserver 192.168.1.1" > $W/run/dns/wl
u() { e=$1; shift; env RUDOLF_RUN=$W/run RUDOLF_RESOLV=$W/resolv RUDOLF_NETCHECK_EVERY=${EVERY:-600} RUDOLF_NETPLUG=$B/np RUDOLF_PROCNET=$W/proc interface=rg "$@" sh $L/udhcpc.sh $e; }
to() { for x; do $IPR route get $x 2>/dev/null | grep -o 'dev [a-z]*' | head -1 | cut -c5- | tr '\n' ' '; done; }
off() { for p in $(cat $W/run/nointernet/*.pid 2>/dev/null); do kill $p 2>/dev/null; done; u deconfig; rm -f $W/online.rg $W/localok; }
u deconfig; is "19. before any address, another connection in use: IPv6 is off on it" "$(v6)" 1
u bound ip=151.0.0.10 mask=1 router=151.0.0.1 dns=151.0.0.1
is "20. without internet, \"half of the internet is here\": nothing goes to it" "$(to 151.101.1.1 93.184.216.34 151.0.0.1)" "wl wl wl "
grep -q '192.168.1.1' $W/resolv; ok "...and the names are still asked of the Wi-Fi's" $?
is "...while what is bound to it (its trial) does" "$($IPR route get 1.1.1.1 oif rg 2>/dev/null | grep -o 'dev [a-z]*')" "dev rg"
[ -e $W/run/nointernet/rg ]; ok "...and it is marked no internet" $?; off
u bound ip=192.168.1.200 mask=25 router=192.168.1.129; is "21. half of the home network, narrower than it: nothing goes to it" "$(to 192.168.1.20 192.168.1.140)" "wl wl "; off
u bound ip=192.168.50.9 mask=24; is "22. no gateway (a cable to a printer): not reached before it is allowed" "$(to 192.168.50.1)" "wl "
: > $W/localok; u bound ip=192.168.50.9 mask=24; is "...allowed for its own devices: reached, the internet still by the Wi-Fi" "$(to 192.168.50.1 1.1.1.1)" "rg wl "; off
: > $W/online.rg; u bound ip=10.0.0.5 mask=24 router=10.0.0.1 dns=10.0.0.1; is "23. a cable with internet: it takes over, its network too" "$(to 1.1.1.1 10.0.0.9)IPv6 off: $(v6)" "rg rg IPv6 off: 0"
grep -q 10.0.0.1 $W/resolv && [ ! -e $W/run/nettrial/rg ]; ok "...with its name server, no longer on trial" $?
u renew ip=10.0.0.5 mask=24 router=10.0.0.1 dns=10.0.0.1; is "...a renewal keeps it" "$(to 1.1.1.1) $(ip route | grep -c 'default.*rg')" "rg  1"; off
: > $W/online.rg; u bound ip=151.0.0.10 mask=1 router=151.0.0.1; is "24. with internet and half of it said to be here: used by its gateway alone" "$(to 1.1.1.1) $(ip route | grep -c '128.0.0.0/1')" "rg  0"; off
is "25. gone: the Wi-Fi again" "$(to 1.1.1.1 151.101.1.1)" "wl wl "
EVERY=1; u bound ip=10.0.0.5 mask=24 router=10.0.0.1; a=$(to 1.1.1.1); ip route del default dev wl; i=0; while [ $i -lt 40 ] && [ -e $W/run/nointernet/rg ]; do timeout 0.2 tail -f /dev/null; i=$((i+1)); done
is "26. the other connection goes: the one on trial is used" "$a$(to 1.1.1.1)" "wl rg "; off
u bound ip=10.0.0.5 mask=8 router=10.0.0.1; is "27. alone: used at once, a large office's 10.0.0.0/8 as it says" "$(to 1.1.1.1 10.200.0.9)" "rg rg "; off
u bound ip=130.10.0.5 mask=16 router=130.10.0.1; is "28. a university's public /16 as it says" "$(to 130.10.200.9) $(ip route | grep -c '130.10.0.0/16')" "rg  1"; off
u bound ip=192.168.0.5 mask=16 router=192.168.0.1; is "...192.168.0.0/16 too" "$(ip route | grep -c '192.168.0.0/16.*rg')" 1; off
ip route add default via 192.168.1.1 dev wl metric 600; u bound ip=192.168.1.1 mask=24 router=192.168.1.9; is "29. one that says it is the other connection's gateway: not used" "$(to 192.168.1.1 1.1.1.1)" "wl wl "; off
ip route del default dev wl; u deconfig; [ -z "$(ls $W/run/nettrial 2>/dev/null)" ] && [ "$(v6)" = 0 ]; ok "30. nothing of a trial is left" $?
# ---- the VPN's rules (rudolf-vpn.c rules(), its own code): only a private range goes round the tunnel
if command -v gcc >/dev/null; then printf '#define main vpn_main\n#include "%s/rudolf-vpn.c"\n#undef main\nint main(int c, char **v) { return c > 1 && !vpn_main ? 1 : rules(v[1][0] == 49, AF_INET) ? 1 : 0; }\n' "$HERE/../../sys" > $W/r.c
	gcc -O2 -w -o $W/rules $W/r.c 2>$W/cc; ok "31. the VPN helper's rules build" $? "$(head -3 $W/cc)"
	$IPR link add tun type veth peer name tunp; ip link set tun up; ip link set tunp up; ip addr add 10.99.0.2/32 dev tun; ip route add default via 192.168.1.1 dev wl metric 600; $IPR route add default dev tun table 52566
	ip addr add 151.0.0.10/16 dev rg; ip addr add 192.168.77.5/24 dev rg; is "32. before: a public range a network calls its own" "$(to 151.0.9.9)" "rg "
	$W/rules 1; is "33. the VPN on: it goes into the tunnel, as everything else" "$? $(to 151.0.9.9 1.1.1.1)" "0 tun tun "; is "...a printer at home does not" "$(to 192.168.77.9 192.168.1.20)" "rg wl "
	is "...nor what the tunnel itself sends to its server" "$($IPR route get 1.1.1.1 mark 0x52564e | grep -o 'dev [a-z]*' | head -1)" "dev wl"
	$W/rules 0; is "34. off: the rules are gone" "$? $($IPR rule | grep -c 3276[01]) $(to 1.1.1.1)" "0 0 wl "
fi
echo "$P passed, $F failed"; [ $F = 0 ]
