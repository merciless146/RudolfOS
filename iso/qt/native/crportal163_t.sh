#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 24, items 9 and 10): Chromium's own check for a network that asks you to sign in first
# (its "Connect to network" page: a certificate error makes it ask connectivitycheck.gstatic.com/generate_204) is turned off
# by Rudolf OS's policy (AlternateErrorPagesEnabled false, in iso/sys/root/etc/chromium/policies/managed/rudolf.json), so
# Google is not asked and rudolfd's own check (rudolfd-netportal.inc) is the only one. Measured with a real Chromium
# (Playwright's) in a network namespace of its own, behind a stand-in SOCKS proxy as Oracle's Tor windows are (their
# --proxy-server), a page with a certificate error opened:
#   1. without the policy: Chromium's check is made, and through the proxy (for a Tor window: through Tor), never
#      straight from this computer (a listener on the check's name, resolved by the test's /etc/hosts, hears nothing)
#   2. with Rudolf OS's policy: no check at all, through the proxy or straight
# Needs root (unshare), python3, openssl, node with Playwright's Chromium.   sh crportal163_t.sh [CHROME]
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for x in python3 openssl node unshare ip; do command -v $x >/dev/null || { echo "SKIP: needs $x"; exit 0; }; done
HERE=$(cd "$(dirname "$0")" && pwd); POL=$HERE/../../sys/root/etc/chromium/policies/managed/rudolf.json
[ -z "$CRP163_INNER" ] && exec env CRP163_INNER=1 NODE_PATH="${NODE_PATH:-$(npm root -g 2>/dev/null)}" unshare -m -n --propagation private sh "$0" "$@"
T=$(mktemp -d /tmp/crp163.XXXXXX); PIDS=""; trap 'for p in $PIDS; do kill $p 2>/dev/null; done; rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
ip link set lo up; ip addr add 127.0.0.2/8 dev lo 2>/dev/null
printf '127.0.0.1 localhost\n127.0.0.2 www.gstatic.com connectivitycheck.gstatic.com clients3.google.com\n' > $T/hosts; mount --bind $T/hosts /etc/hosts
cd $T && openssl req -x509 -newkey rsa:2048 -nodes -keyout k.pem -out c.pem -days 2 -subj /CN=bad.test 2>/dev/null || { echo "FAIL openssl"; exit 1; }
# the stand-in: a SOCKS5 proxy on 8611 (every name asked logged; 443 to a TLS server whose certificate is wrong for any name, 80
# answered 204), and a listener on 127.0.0.2:80 for a check made straight from this computer
cat > srv.py <<'P'
import socket, threading, ssl, sys, struct
LOG = open(sys.argv[1], 'a', buffering=1)
def listen(addr):
    s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(addr); s.listen(50); return s
def h204(c, tag):
    try:
        d = c.recv(4096); host = d.split(b'Host: ')[1].split(b'\r\n')[0].decode() if b'Host: ' in d else ''
        LOG.write('%s %s %s\n' % (tag, host, d.split(b'\r\n')[0].decode(errors='replace'))); c.sendall(b'HTTP/1.1 204 No Content\r\nContent-Length: 0\r\n\r\n')
    except Exception: pass
    c.close()
def tls():
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); ctx.load_cert_chain('c.pem', 'k.pem'); s = listen(('127.0.0.1', 8612))
    while True:
        c, _ = s.accept()
        def h(c):
            try: x = ctx.wrap_socket(c, server_side=True); x.recv(4096); x.close()
            except Exception: pass
        threading.Thread(target=h, args=(c,), daemon=True).start()
def direct():
    s = listen(('127.0.0.2', 80))
    while True: c, _ = s.accept(); threading.Thread(target=h204, args=(c, 'DIRECT'), daemon=True).start()
def pipe(a, b):
    try:
        while True:
            x = a.recv(65536)
            if not x: break
            b.sendall(x)
    except Exception: pass
def socks():
    s = listen(('127.0.0.1', 8611))
    while True:
        c, _ = s.accept()
        def h(c):
            try:
                c.recv(262); c.sendall(b'\x05\x00'); r = c.recv(4)
                host = c.recv(c.recv(1)[0]).decode() if r[3] == 3 else socket.inet_ntoa(c.recv(4)) if r[3] == 1 else '?'
                port = struct.unpack('>H', c.recv(2))[0]; LOG.write('PROXY %s:%d\n' % (host, port)); c.sendall(b'\x05\x00\x00\x01' + b'\0' * 6)
                if port == 443: u = socket.create_connection(('127.0.0.1', 8612)); threading.Thread(target=pipe, args=(u, c), daemon=True).start(); pipe(c, u)
                else: h204(c, 'PROXYHTTP')
            except Exception: pass
        threading.Thread(target=h, args=(c,), daemon=True).start()
threading.Thread(target=tls, daemon=True).start(); threading.Thread(target=direct, daemon=True).start(); socks()
P
cat > run.js <<'J'
const {chromium} = require('playwright');
(async () => { const c = await chromium.launchPersistentContext(process.argv[2], {headless: false, ignoreDefaultArgs: true, executablePath: process.argv[3] || undefined,
    args: ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox', '--proxy-server=socks5://127.0.0.1:8611', 'about:blank']});
  const p = c.pages()[0] || await c.newPage(); await p.goto('https://bad.test/').catch(() => {});
  await new Promise(r => setTimeout(r, 12000)); await c.close() })().catch(e => { console.log('ERR ' + e); process.exit(1) });
J
python3 -I srv.py log & PIDS="$PIDS $!"; timeout 1 tail -f /dev/null
check() { : > log; rm -rf ud; mkdir ud; timeout 90 node run.js $T/ud "$1" >run.out 2>&1; grep -E 'gstatic|generate_204|DIRECT' log; }   # (the portal check's name, or anything straight; Chromium's component updater, clients2.google.com, is another matter)
o=$(check "$1"); a=$(cat log)
ok "1. without the policy: Chromium's own check is made (the measure's control), through the proxy (a Tor window's: through Tor), never straight from this computer" "$(echo "$o" | grep -q 'PROXYHTTP connectivitycheck.gstatic.com GET /generate_204' && ! echo "$o" | grep -q DIRECT && echo 1)" "$a $(cat run.out)"
for d in /etc/chromium /etc/opt/chrome /etc/opt/chrome_for_testing; do mkdir -p $d 2>/dev/null; mount -t tmpfs none $d && mkdir -p $d/policies/managed && cp "$POL" $d/policies/managed/rudolf.json; done
o=$(check "$1"); a=$(cat log)
ok "2. with Rudolf OS's policy (AlternateErrorPagesEnabled false): no check at all, through the proxy or straight (the page itself still asked)" "$([ -z "$o" ] && grep -q 'PROXY bad.test:443' log && echo 1)" "$a $(cat run.out)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
