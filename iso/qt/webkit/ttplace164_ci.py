# 1.6.4 (docs/plan-1.6.4.md Part 1, item 5): one approved place on the Lite desktop: the real page in rudolf-webkit on a virtual screen, served by
# rudolfd's own code (host/fixtures/ttplaceapi.c), as shell2/ttplace164_t.js in Chromium. WebKitGTK 2.52 enforces Trusted Types and
# counts columns its own way, so its refusal is approved as it reports it: refused and listed; approved (an administrator's permission);
# after a page load that one place works, every other is refused; the release that converted it drops the approval. Also as the
# native desktop's apps' page (/?oa=ID, a page of its own).
#   python3 ttplace164_ci.py ./rudolf-webkit
import http.server, json, os, shutil, subprocess, sys, tempfile, threading, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wkpage import Checks
BIN = os.path.abspath(sys.argv[1]); HERE = os.path.dirname(os.path.abspath(__file__)); FX = os.path.join(HERE, '../host/fixtures'); PORT, BACK = 8774, 8775
T = tempfile.mkdtemp(prefix='ttp164-'); ok = Checks(); GOT = []
subprocess.run([sys.executable, os.path.join(HERE, '../shell2/ttplace164_rel.py'), T + '/rel'], check=True)
for d in ('run', 'persist/etc', 'persist/var/log'): os.makedirs(os.path.join(T, d))
open(T + '/run/persistent', 'w').close()
subprocess.run(['gcc', '-O1', '-w', '-DWWW="%s/www"' % T, '-DPERSIST="%s/persist"' % T, '-DRUN="%s/run"' % T, '-o', T + '/api', FX + '/ttplaceapi.c', '-lz'] + (['-I' + os.environ['ZINC']] if os.environ.get('ZINC') else []), check=True)
subprocess.run(['node', FX + '/deskls.js', T + '/ls.json', T + '/keys.json'], check=True); PW = json.load(open(T + '/keys.json'))['Ann']['pw']
LIST = T + '/persist/etc/rudolf/tt-approved'
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self): GOT.append(json.loads(self.rfile.read(int(self.headers.get('content-length') or 0)))); self.send_response(204); self.end_headers()
threading.Thread(target=http.server.ThreadingHTTPServer(('127.0.0.1', BACK), H).serve_forever, daemon=True).start()
SP = [None]
def serve(rel):
    if SP[0]: SP[0].kill(); SP[0].wait()
    if os.path.islink(T + '/www'): os.unlink(T + '/www')
    os.symlink(os.path.join(T, 'rel', rel, 'www'), T + '/www')
    SP[0] = subprocess.Popen([T + '/api', 'serve', str(PORT), T + '/ls.json'], stdout=subprocess.PIPE); SP[0].stdout.readline()
def api(p, post=None, fresh=None):
    q = urllib.request.Request('http://127.0.0.1:%d/api/%s' % (PORT, p), data=post, method='POST' if post is not None else 'GET', headers={'X-Rudolf-Token': 'a' * 32, **({'X-Rudolf-Fresh': fresh} if fresh else {})})
    try: return json.load(urllib.request.urlopen(q, timeout=20))
    except urllib.error.HTTPError as e: return dict(json.load(e), code=e.code)
def run(q=''):
    """the page opened in rudolf-webkit: what its ttProbe found"""
    GOT.clear(); home = tempfile.mkdtemp(dir=T); p = subprocess.Popen([BIN, '--size=1280x800', '--draw=soft', 'http://127.0.0.1:%d/%s#ttp=%d' % (PORT, q, BACK)], env=dict(os.environ, HOME=home), stdout=open(home + '/wk.log', 'w'), stderr=subprocess.STDOUT)
    end = time.time() + 60
    while time.time() < end and not GOT and p.poll() is None: time.sleep(0.3)
    time.sleep(1); p.terminate()
    try: p.wait(5)
    except Exception: p.kill()
    return GOT[0] if GOT else {}
strict = lambda o: bool(o) and all(str(o.get(k)).endswith('Error') for k in ('other', 'adj', 'own line', 'script', 'src', 'default', 'evil')) and not o.get('pwn')
def put(l, file='-'):
    """ttPut's place in the list: the line after "function ttPut(" in that file"""
    s = open(T + '/www/' + ('index.html' if file == '-' else 'a/' + file), encoding='utf-8').read().split('\n')
    return next((x for x in l['refused'] if x['file'] == file and 1 < x['line'] <= len(s) and s[x['line'] - 2].startswith('function ttPut(')), None)
def approve(i): return api('tt/approve?id=' + i, b'', api('fresh/grant?for=tt/approve', json.dumps({'n': 'Ann', 'p': PW}).encode()).get('grant'))
try:
    serve('one'); o = run()
    if o.get('on') is False: print('SKIP: this WebKit has no Trusted Types'); sys.exit(0)
    ok('1. nothing approved: the place is refused as every other, and any new policy', o.get('put') == 'TypeError' and strict(o) and o.get('let') == 0, o)
    l = api('tt/places'); x = put(l)
    ok("2. WebKit's refusal reaches rudolfd and is listed, approvable, with the page's own code", bool(x) and x['can'] and 'el[k]=h' in x['code'], l)
    ok('3. approving with no permission: refused', api('tt/approve?id=' + x['id'], b'').get('code') == 403 and not os.path.exists(LIST))
    r = approve(x['id']); o = run()
    ok('4. approved by an administrator, the page opened again: that place works, also from inside forEach', r.get('ok') and o.get('put') == 'went in' and o.get('html') == '<b class="ttp">put</b>' and o.get('again') == 'went in' and o.get('let') == 1, [r, o])
    ok('5. ...every other is still refused, a script never, no new policy ("default" too)', strict(o) and not o.get('data'), o)
    oa = next(f for f in os.listdir(T + '/www/a') if f.endswith('.html')); o = run('?oa=' + oa[:16])
    ok("6. an app's window of the native desktop (the apps' page): the same code is approved there too, the rest refused", o.get('put') == 'went in' and strict(o), o)
    api('tt/remove?id=' + x['id'], b''); o = run('?oa=' + oa[:16]); l = api('tt/places')
    ok("7. the approval removed: refused there again; the apps' page's report is of the same place, listed once", o.get('put') == 'TypeError' and strict(o) and sum(y['id'] == x['id'] for y in l['refused']) == 1, [o, l['refused'][:4]])
    r = approve(x['id']); was = os.path.exists(LIST); serve('moved'); o = run()
    ok('8. a release where the code moved: still approved', r.get('ok') and was and o.get('put') == 'went in' and strict(o), [r, o])
    serve('converted'); gone = not os.path.exists(LIST); o = run()
    ok('9. the release that converted it: the approval dropped, the page strict again', gone and o.get('put') == 'went in' and strict(o) and o.get('let') == 0, o)
finally:
    if SP[0]: SP[0].kill()
    if not os.environ.get('KEEP'): shutil.rmtree(T, ignore_errors=True)
sys.exit(ok.end())
