#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 24, items 1, 5, 6 and 10; the owner, 2026-12-04: Oracle's "Connect to network" on the Vivobook,
# "an issue that needs to be prioritized"): rudolfd's check for a network that asks you to sign in first (rudolfd-netportal.inc,
# compiled from rudolfd.c: fixtures/netportal.c), in a network namespace of its own: a stand-in adapter (veth, 10.77.0.2,
# carrying the default route) and a stand-in network on 127.0.0.1:8650 (Firefox's check, the main one) and :8651 (Ubuntu's,
# its back-up: the owner, 2026-12-04 07:11 CST) that answers as told (online, a redirect to its terms page, another page, a
# stall), and a name the network's DNS gives a private address (/etc/hosts of the test's own):
#   1. the known answer: online; Ubuntu's back-up not asked
#   2. a redirect: sign-in needed, the page it was sent to kept
#   3. another page: sign-in needed, no page kept; 4. the check's name given a private address: sign-in, nothing even asked
#   5. Firefox's gives nothing: Ubuntu's asked (its empty 204: online); 6. neither answers: no internet
#   7. a redirect to file:, javascript:, this computer's own address, an address too long or with a quote: none kept
#   8. the request: GET, the plain user agent, no cookie, no identifier; made by a child that is "nobody", never root
#   9. the main loop: a network joined is checked within seconds; sign-in needed said (RUN/events, the health log) once;
#      the person signs in (the stand-in's button): POST check=1 says online, the event again
#  10. the sign-in window open (POST fast=1): re-checked every 10 s, not every 5 minutes
#  11. Settings › Privacy off (POST on=0): state off, nothing asked of the network; on again: checked at once
#  12. net/status and GET net/portal carry the state, as JSON
# Needs root (unshare: a private network and mount namespace), gcc, python3, ip.   sh netportal163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for x in gcc python3 ip unshare; do command -v $x >/dev/null || { echo "SKIP: needs $x"; exit 0; }; done
[ -z "$NP163_INNER" ] && exec env NP163_INNER=1 unshare -m -n --propagation private sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/np163.XXXXXX); chmod 755 $T; PIDS=""
cleanup() { for p in $PIDS; do kill $p 2>/dev/null; done; rm -rf $T; }
trap cleanup EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
w8() { i=0; while [ $i -lt ${2:-50} ]; do eval "$1" && return 0; timeout 0.2 tail -f /dev/null; i=$((i+1)); done; return 1; }
mount -t tmpfs none /run; mkdir -p /run/rudolf /persist; mount -t tmpfs none /persist; touch /run/rudolf/persistent
ip link set lo up; ip link add np0 type veth peer name np1 2>/dev/null || ip link add np0 type dummy 2>/dev/null || { echo "SKIP: no veth or dummy adapters here"; exit 0; }
ip link set np1 up 2>/dev/null
ip addr add 10.77.0.2/24 dev np0; ip link set np0 up; ip route add default via 10.77.0.1 dev np0
printf '127.0.0.1 localhost\n10.77.0.9 checkname.test\n' > $T/hosts; mount --bind $T/hosts /etc/hosts
gcc -O2 -w -o $T/t $HERE/fixtures/netportal.c -lz -lcrypto 2>$T/cc || gcc -O2 -w -o $T/t $HERE/fixtures/netportal.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build (rudolfd)"; exit 1; }
# the stand-in network: MODE in $T/mode (online, redirect, page, stall, bad:URL); every request logged with its headers
cat > $T/net.py <<'P'
import http.server, sys, time, json
T, port, kind = sys.argv[1], int(sys.argv[2]), sys.argv[3]
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        with open('%s/log%d' % (T, port), 'a') as f: f.write(json.dumps({'path': self.path, 'h': dict(self.headers)}) + '\n')
        m = open(T + '/mode').read().strip()
        if m == 'stall': time.sleep(3); m = 'online'
        if m == 'online':
            if kind == 'ff': self.send_response(200); self.send_header('Content-Type', 'text/plain'); self.end_headers(); self.wfile.write(b'success\n')
            else: self.send_response(204); self.end_headers()
        elif m == 'redirect': self.send_response(302); self.send_header('Location', 'http://10.77.0.2:8650/terms?from=check'); self.end_headers()
        elif m.startswith('bad:'): self.send_response(302); self.send_header('Location', m[4:]); self.end_headers()
        else: self.send_response(200); self.send_header('Content-Type', 'text/html'); self.end_headers(); self.wfile.write(b'<html>Welcome to the cafe</html>')
http.server.HTTPServer(('127.0.0.1', port), H).serve_forever()
P
echo online > $T/mode
python3 -I $T/net.py $T 8650 ff & PIDS="$PIDS $!"; python3 -I $T/net.py $T 8651 ub & PIDS="$PIDS $!"
w8 'python3 -c "import socket;socket.create_connection((\"127.0.0.1\",8651),1);socket.create_connection((\"127.0.0.1\",8650),1)" 2>/dev/null' 50
FF='http://127.0.0.1:8650/success.txt|success'; UB='http://127.0.0.1:8651/|204'; DEAD='http://127.0.0.1:8659/success.txt|success'
export RUDOLFD_NETCHECK="$FF;$UB"
chk() { $T/t check 2>$T/child; }
st() { python3 -c 'import json,sys; d=json.loads(sys.stdin.read()); print(d["state"]+"|"+d["url"])' 2>&1; }
o=$(chk); ok "1. the known answer (Firefox's \"success\"): online; Ubuntu's back-up not asked" "$([ "$(echo "$o" | st)" = "online|" ] && echo 1)$([ ! -s $T/log8651 ] && echo 1)$(has "$o" '"network":"np0 10.77.0.2"')" "$o"
echo redirect > $T/mode; o=$(chk)
ok "2. a redirect: sign-in needed, the page it was sent to kept" "$([ "$(echo "$o" | st)" = "signin|http://10.77.0.2:8650/terms?from=check" ] && echo 1)" "$o"
echo page > $T/mode; o=$(chk)
ok "3. another page (the network's own): sign-in needed, no page kept (the sign-in window opens the check's address)" "$([ "$(echo "$o" | st)" = "signin|" ] && echo 1)" "$o"
n0=$(wc -l < $T/log8650); o=$(RUDOLFD_NETCHECK='http://checkname.test:8650/success.txt|success' chk)
ok "4. the check's name given a private address by the network's DNS: sign-in needed, nothing asked of it" "$([ "$(echo "$o" | st)" = "signin|" ] && echo 1)$([ "$(wc -l < $T/log8650)" = "$n0" ] && echo 1)" "$o"
echo online > $T/mode; o=$(RUDOLFD_NETCHECK="$DEAD;$UB" chk)
ok "5. Firefox's gives nothing: Ubuntu's back-up asked, its empty 204: online" "$([ "$(echo "$o" | st)" = "online|" ] && echo 1)$([ -s $T/log8651 ] && echo 1)" "$o"
o=$(RUDOLFD_NETCHECK="$DEAD;http://127.0.0.1:8658/|204" chk)
ok "6. neither answers: no internet" "$([ "$(echo "$o" | st)" = "none|" ] && echo 1)" "$o"
r=""; for b in 'file:///etc/passwd' 'javascript:alert(1)' 'http://127.0.0.1:8650/x' 'http://localhost/x' "http://10.77.0.2/$(head -c 1100 /dev/zero | tr '\0' a)" 'http://10.77.0.2/"x' 'http://10.77.0.2/a b'; do
	echo "bad:$b" > $T/mode; o=$(chk); r="$r$([ "$(echo "$o" | st)" = "signin|" ] && echo 1 || echo "0($b)")"; done
ok "7. a redirect to file:, javascript:, this computer's own address (127.0.0.1, localhost), an address too long, one with a quote or a space: sign-in needed, none kept" "$r" "$r"
echo stall > $T/mode; ( chk > $T/o8 ) & A=$!; w8 'grep -q child $T/child' 25; cp=$(sed -n 's/child //p' $T/child); timeout 1 tail -f /dev/null
u=$(awk '/^Uid:/{print $2}' /proc/$cp/status 2>/dev/null); g=$(awk '/^Groups:/{print $2}' /proc/$cp/status 2>/dev/null); wait $A
h=$(tail -1 $T/log8650)
ok "8. the request: GET of the check's path, \"Rudolf OS network check\", no cookie, nothing that names this computer or its person; made by a child that is not root (uid $u, no groups)" "$(has "$h" '"path": "/success.txt"')$(has "$h" '"User-Agent": "Rudolf OS network check"')$(has "$h" '"Connection": "close"')$(! echo "$h" | grep -qi 'cookie\|authorization\|x-' && echo 1)$([ -n "$u" ] && [ "$u" != 0 ] && echo 1)$([ -z "$g" ] && echo 1)" "$h uid=$u groups=$g"
# ---- 9-11: the main loop
rm -f /run/rudolf/netportal.json /run/rudolf/events; echo redirect > $T/mode; : > $T/log8650
$T/t tick 40 & L=$!; PIDS="$PIDS $L"
w8 'grep -q "netportal signin" /run/rudolf/events 2>/dev/null' 40
o=$($T/t 'GET net/portal')
ok "9a. a network joined: checked within seconds, sign-in needed said to the desktop (RUN/events) and in the health log" "$(grep -c 'netportal signin' /run/rudolf/events 2>/dev/null)$(has "$o" '"state":"signin"')$(grep -q 'asks you to sign in first' /persist/var/log/health.log && echo 1)" "$o / $(cat /run/rudolf/events 2>/dev/null)"
echo online > $T/mode; c=$(wc -l < $T/log8650); timeout 3 tail -f /dev/null
ok "9b. ...and not asked again at once (every 5 minutes while waiting)" "$([ "$(wc -l < $T/log8650)" = "$c" ] && echo 1)" "$c $(wc -l < $T/log8650)"
o=$($T/t 'POST net/portal?check=1'); w8 'grep -q "netportal online" /run/rudolf/events' 15
ok "9c. the person signed in, POST check=1: online, said once" "$(has "$o" '200')$([ "$(grep -c 'netportal online' /run/rudolf/events)" = 1 ] && echo 1)$([ "$(grep -c 'netportal signin' /run/rudolf/events)" = 1 ] && echo 1)" "$o / $(cat /run/rudolf/events)"
echo redirect > $T/mode; $T/t 'POST net/portal?check=1' >/dev/null; w8 '[ "$(grep -c "netportal signin" /run/rudolf/events)" = 2 ]' 15
$T/t 'POST net/portal?fast=1' >/dev/null; timeout 1 tail -f /dev/null; c=$(wc -l < $T/log8650); timeout 12 tail -f /dev/null
ok "10. the sign-in window open (POST fast=1): asked again within 10 s" "$([ "$(wc -l < $T/log8650)" -gt "$c" ] && echo 1)" "$c $(wc -l < $T/log8650)"
$T/t 'POST net/portal?on=0' >/dev/null; w8 'grep -q "netportal off" /run/rudolf/events' 10; rm -f /run/rudolf/netportal-fast; c=$(wc -l < $T/log8650); timeout 4 tail -f /dev/null
o=$($T/t 'GET net/portal')
ok "11a. Settings › Privacy off: state off, said; nothing asked of the network" "$(has "$o" '"check":false')$(has "$o" '"state":"off"')$([ "$(wc -l < $T/log8650)" = "$c" ] && echo 1)" "$o"
echo online > $T/mode; $T/t 'POST net/portal?on=1' >/dev/null; w8 'grep -q "netportal online" /run/rudolf/events && [ "$(grep -c "netportal online" /run/rudolf/events)" = 2 ]' 15
o=$($T/t 'GET net/portal')
ok "11b. on again: checked at once (online)" "$(has "$o" '"check":true')$(has "$o" '"state":"online"')" "$o"
kill $L 2>/dev/null
o=$($T/t 'GET net' | cut -d'|' -f2-); p=$($T/t 'GET net/portal' | cut -d'|' -f2-)
ok "12. net/status and GET net/portal carry the state, as JSON" "$(echo "$o" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(1 if d["portal"]["state"]=="online" else 0)' 2>&1)$(echo "$p" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(1 if d["portal"]["state"]=="online" and d["ok"] else 0)' 2>&1)" "$o / $p"
echo "$((N-F))/$N passed"; [ $F = 0 ]
