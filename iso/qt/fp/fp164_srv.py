# 1.6.4 Part 17, item 1 (docs/plan-1.6.4.md): the fingerprint test's own server. It serves fptest164.html on every 127.0.0.x (each
# address is a site of its own: its own registrable domain, and a secure context as every loopback address is) and keeps each posted
# answer as OUT/RUN.json. With --socks PORT it is also a stand-in for Tor's SOCKS5 proxy on 127.0.0.1:PORT (CONNECT only, to
# 127.0.0.x only: a Tor window's Chromium reaches the test sites through it, as it reaches sites through Tor). With --desk PORT it
# serves a stand-in desktop page for rudolf-webkit (fp164_lite.py) on 127.0.0.1:PORT. Nothing here reaches outside this computer.
#   python3 fp164_srv.py PORT OUT [--socks PORT] [--desk PORT DESKFILE]
import http.server, json, os, re, socket, struct, sys, threading
HERE = os.path.dirname(os.path.abspath(__file__)); PAGE = os.path.join(HERE, 'fptest164.html')
PORT = int(sys.argv[1]); OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True); A = sys.argv[3:]
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, body, ctype='text/html; charset=utf-8', extra=()):
        b = body if isinstance(body, bytes) else body.encode()
        self.send_response(code); self.send_header('content-type', ctype); self.send_header('cache-control', 'no-store')
        for k, v in extra: self.send_header(k, v)
        self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        p = self.path.split('?')[0]
        if p == '/fp/have':
            m = re.search(r'[?&]run=([A-Za-z0-9_.-]{1,80})', self.path)
            return self.send(200, 'yes' if m and os.path.exists(os.path.join(OUT, m.group(1) + '.json')) else 'no', 'text/plain')
        if self.server.desk is not None: return self.send(200, open(self.server.desk, 'rb').read())
        if p == '/' and re.search(r'[?&]hop=2(&|$)', self.path):   # (a redirect to the other site: the tab's first page commits in a process its start did not choose)
            q = re.sub(r'[?&]hop=2(?=&|$)', '', self.path.split('?', 1)[1] if '?' in self.path else '').lstrip('&')
            return self.send(302, b'', 'text/plain', extra=(('location', 'http://127.0.0.2:%d/?%s' % (self.server.server_address[1], q)),))
        if p in ('/', '/fptest164.html'):
            if re.search(r'[?&]csp=1(&|$)', self.path):   # (1.6.4 Part 17: a page with a strict policy of its own (Trusted Types too), a report-only one, and a cookie)
                return self.send(200, open(PAGE, 'rb').read().replace(b'<script>', b'<script nonce="fp164">'), extra=CSP)
            return self.send(200, open(PAGE, 'rb').read())
        if p == '/fp/ping': return self.send(200, 'ok', 'text/plain')
        self.send(404, 'not found', 'text/plain')
    def do_POST(self):
        n = int(self.headers.get('content-length') or 0); body = self.rfile.read(min(n, 4 << 20))
        m = re.search(r'[?&]run=([A-Za-z0-9_.-]{1,80})', self.path)
        if self.path.startswith('/fp/result') and m:
            try: d = json.loads(body)
            except Exception: return self.send(400, 'bad', 'text/plain')
            open(os.path.join(OUT, m.group(1) + '.json'), 'w').write(json.dumps(d, indent=1))
            return self.send(200, '{"ok":true}', 'application/json')
        if self.path.startswith('/fp/csp'):
            open(os.path.join(OUT, 'csp-reports.log'), 'a').write(body.decode('utf-8', 'replace') + '\n'); return self.send(204, b'', 'text/plain')
        if self.path.startswith('/fp/log'):
            open(os.path.join(OUT, 'desk.log'), 'a').write(body.decode('utf-8', 'replace') + '\n'); return self.send(200, 'ok', 'text/plain')
        self.send(404, 'not found', 'text/plain')
CSP = (('content-security-policy', "default-src 'self'; script-src 'nonce-fp164' 'strict-dynamic'; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; require-trusted-types-for 'script'; trusted-types default"),
       ('content-security-policy-report-only', "script-src 'nonce-fp164'; worker-src blob:; report-uri /fp/csp"),
       ('set-cookie', 'fp164c=1; Path=/; SameSite=Lax'))
class S(http.server.ThreadingHTTPServer):
    daemon_threads = True; allow_reuse_address = True; desk = None
    def handle_error(self, *a): pass
def serve(addr, port, desk=None):
    s = S((addr, port), H); s.desk = desk; threading.Thread(target=s.serve_forever, daemon=True).start(); return s
def pipe(a, b):
    try:
        while True:
            d = a.recv(65536)
            if not d: break
            b.sendall(d)
    except Exception: pass
    for x in (a, b):
        try: x.shutdown(socket.SHUT_RDWR)
        except Exception: pass
def socks_client(c):
    try:
        h = c.recv(2); c.recv(h[1]); c.sendall(b'\x05\x00')
        v, cmd, _, at = c.recv(4)
        if at == 1: host = socket.inet_ntoa(c.recv(4))
        elif at == 3: host = c.recv(c.recv(1)[0]).decode()
        else: host = socket.inet_ntop(socket.AF_INET6, c.recv(16))
        port = struct.unpack('>H', c.recv(2))[0]
        if cmd != 1 or not re.fullmatch(r'127\.0\.0\.\d{1,3}', host):   # (CONNECT to a test site only: nothing else is passed)
            c.sendall(b'\x05\x02\x00\x01' + bytes(6)); c.close(); return
        open(os.path.join(OUT, 'socks.log'), 'a').write('%s:%d\n' % (host, port))
        u = socket.create_connection((host, port), 5); c.sendall(b'\x05\x00\x00\x01' + bytes(6))
        threading.Thread(target=pipe, args=(u, c), daemon=True).start(); pipe(c, u)
    except Exception:
        try: c.close()
        except Exception: pass
def socks(port):
    l = socket.socket(); l.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); l.bind(('127.0.0.1', port)); l.listen(64)
    def loop():
        while True:
            c, _ = l.accept(); threading.Thread(target=socks_client, args=(c,), daemon=True).start()
    threading.Thread(target=loop, daemon=True).start()
serve('0.0.0.0', PORT)
if '--socks' in A: socks(int(A[A.index('--socks') + 1]))
if '--desk' in A: i = A.index('--desk'); serve('127.0.0.1', int(A[i + 1]), A[i + 2])
print('ready', flush=True)
threading.Event().wait()
