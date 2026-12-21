# 1.6.4 (docs/plan-1.6.4.md Part 23, item 8): the sharing pages (desktop/share164.js: File Explorer Properties › Sharing, the shared-folder
# mark, the tray note, Settings › Network › Sharing and Help) on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on a
# virtual screen, the same steps as iso/qt/shell2/sharepages164_t.js takes in Chromium, the baseline (the steps are
# iso/qt/shell2/sharepages164_steps.js's), with the same stand-in for rudolfd's share/* requests (iso/qt/host/fixtures/smbui_rd.py).
#   python3 sharepages164_ci.py ./rudolf-webkit [OUTDIR]
import http.server, json, os, re, subprocess, sys, tempfile, threading, time, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '../host/fixtures')]
from wkpage import JS_HEAD, shot, px, Checks, base_api, CT
from smbui_rd import SharePages
BIN = sys.argv[1]; OUT = sys.argv[2] if len(sys.argv) > 2 else None
WWW = os.path.normpath(os.path.join(HERE, '../../www'))
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', open(os.path.join(HERE, '../shell2/sharepages164_steps.js'), encoding='utf-8').read(), re.S).group(1)
SP = SharePages(); FRESH = {}; LOCK = threading.Lock(); URLS = []
class Api:
    def full(self, m, a, q, b, hdrs):
        if a in ('desktop/admin', 'fresh/grant') and m == 'POST':
            try: o = json.loads(b or b'{}')
            except ValueError: o = {}
            for_ = o.get('for') or (urllib.parse.parse_qs(q).get('for') or [''])[0]
            if o.get('n') != 'Ann' or o.get('p') != 'a1': return 403, {'ok': False, 'error': 'Wrong password.'}
            if not for_: return 200, {'ok': True, 'message': 'allowed'}
            g = os.urandom(16).hex()
            with LOCK: FRESH[g] = for_
            return 200, {'ok': True, 'message': 'allowed', 'grant': g, 'for': for_, 'ttl': 120}
        if a == 'test/sharepages': return SP.test(m, b)
        if a.startswith('share/'):
            need = None
            if m != 'GET':
                if a in ('share/serve', 'share/password', 'share/allow/add', 'share/allow/any', 'share/computer'): need = a
                elif a == 'share/network' and re.search(r'(?:^|&)v=private(?:&|$)', q): need = 'share/network'
                if need:
                    g = hdrs.get('X-Rudolf-Fresh')
                    with LOCK: was = FRESH.pop(g, None) if g else None
                    if was != need: return 403, {'ok': False, 'error': 'An administrator must allow this first.', 'fresh': need, 'why': 'Allow sharing a folder on the network'}
            c, o = SP.handle(m, a, q, b)
            return (c if c is not None else 200), o
        return None
class S(http.server.ThreadingHTTPServer):
    daemon_threads = True
    def handle_error(self, *a): pass
RES = {}; ERR = []
# (one script tag for the page's code; the second is a separate script element as the page's own modules are)
TEST = '<script>' + JS_HEAD + '</script><script>' + STEPS + r'''</script><script>
(function(){
 addEventListener('load',async()=>{try{
  await until(()=>typeof explorer=='function'&&typeof share164Pane=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  const r=await __sp164('Ann','a1');await post('checks',r.checks);
  await post('log', JSON.stringify(Object.entries(localStorage))+' '+location.href+' '+document.body.textContent);
  try{const bx=await __sp164show('ShareMe');await post('box',bx)}catch(e){}
  await post('shot',true);await wait(1200);await post('done',true)
 }catch(e){post('error',String(e&&e.message||e)+' '+String(e&&e.stack||''))}})})();
</script>'''
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, body, ctype='application/json'):
        b = body.encode() if isinstance(body, str) else body
        self.send_response(code); self.send_header('content-type', ctype); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def route(self):
        u, _, q = self.path.partition('?'); u = urllib.parse.unquote(u)
        URLS.append(self.path)
        if u in ('/', '/index.html'):
            return self.send(200, open(os.path.join(WWW, 'index.html'), encoding='utf-8').read().replace('<head>', '<head>' + TEST, 1), 'text/html; charset=utf-8')
        if u.startswith('/api/'):
            a = u[5:]
            if a == 'events/wait': time.sleep(1.5); a = 'events'
            x = Api().full(self.command, a, q, getattr(self, 'sent', b''), self.headers)
            if x is not None: return self.send(x[0], json.dumps(x[1]))
            return self.send(200, json.dumps(base_api(a, q)))
        if u == '/result' and self.command == 'POST':
            m = json.loads(getattr(self, 'sent', b'{}')); RES[m['k']] = m['v']
            if m['k'] == 'pageerror': ERR.append(m['v'])
            return self.send(200, '{"ok":true}')
        f = os.path.normpath(os.path.join(WWW, u.lstrip('/')))
        if f.startswith(WWW) and os.path.isfile(f): return self.send(200, open(f, 'rb').read(), CT.get(os.path.splitext(f)[1], 'application/octet-stream'))
        self.send(404, 'not found', 'text/plain')
    def do_GET(self): self.route()
    def do_POST(self):
        n = int(self.headers.get('content-length') or 0); self.sent = self.rfile.read(n); self.route()
PORT = 8799
srv = S(('127.0.0.1', PORT), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
home = tempfile.mkdtemp(prefix='wkpage-')
p = subprocess.Popen([BIN, '--size=1280x800', '--draw=soft', 'http://127.0.0.1:%d/' % PORT], env=dict(os.environ, HOME=home),
                     stdout=open(os.path.join(home, 'wk.log'), 'w'), stderr=subprocess.STDOUT)
s1 = None; end = time.time() + 240
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot' in RES and not s1:
        time.sleep(0.4)
        if OUT: os.makedirs(OUT, exist_ok=True); s1 = shot(os.path.join(OUT, 'sharepages164-lite.png'))
        else: s1 = shot(os.path.join(tempfile.gettempdir(), 'sharepages164-lite.png'))
    time.sleep(0.2)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
SECRETS = ['correct horse battery', 'PublicPass123', 'NewPass12345']
log2 = RES.get('log') or ''
calls = json.dumps(SP.calls)
urls = '\n'.join(URLS)
ok('the steps ran to the end (their 26 checks, as in Chromium)', len(RES.get('checks') or []) == 26, RES.get('error') or len(RES.get('checks') or []))
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the share passwords are never in a URL, the stand-in\'s request log, the page or storage', not any(x in urls or x in calls or x in log2 for x in SECRETS), [x for x in SECRETS if x in urls or x in calls or x in log2])
b = RES.get('box') or {}
def colours(r):
    if not s1 or not r: return 0
    s = set()
    for yy in range(int(r[1]) + 6, int(r[1] + r[3]) - 6, max(4, int(r[3]) // 20)):
        for xx in range(int(r[0]) + 6, int(r[0] + r[2]) - 6, 12):
            v = px(s1, xx, yy)
            if v: s.add(v[:3])
    return len(s)
c = colours(b)
ok('the Sharing tab is drawn on the screen (its picture has the boxes and words, not one flat colour)', c >= 3, {'box': b, 'colours': c})
ok('no page errors', not ERR and 'error' not in RES, ERR or RES.get('error'))
try: p.terminate(); p.wait(5)
except Exception: p.kill()
srv.shutdown(); sys.exit(ok.end())
