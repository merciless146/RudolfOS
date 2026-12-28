# 1.6.5 (docs/plan-1.6.5.md Part 18, item 8): a long copy paused and gone on with, on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit
# on a virtual screen, the same steps as iso/qt/shell2/xpause165_t.js takes in Chromium, the baseline (xpause165_steps.js), against the same stand-in
# rudolfd (iso/qt/native/same_rd.py, fixtures/xsame_rd.py).   python3 xpause165_ci.py ./rudolf-webkit
import json, os, re, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, shot, Checks
BIN = sys.argv[1]; PORT = 8747
SRC = open(os.path.join(HERE, '../shell2/xpause165_steps.js'), encoding='utf-8').read()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', SRC, re.S).group(1); COUNT = int(re.search(r'COUNT: (\d+)', SRC).group(1))
D = tempfile.mkdtemp(prefix='xpause165-')
for f in ('diskhome', 'xsame'): open(os.path.join(D, f), 'w').write('1')
open(os.path.join(D, 'ls.json'), 'w').write('{"gen":1,"data":{}}'); open(os.path.join(D, 'keys.json'), 'w').write('{}')
RD = subprocess.Popen(['python3', os.path.join(HERE, '../native/same_rd.py'), str(PORT + 1), D], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def ask(m, w, q, b, head={}):
    r = urllib.request.Request('http://127.0.0.1:%d/api/%s%s' % (PORT + 1, w, '?' + q if q else ''), data=b if m == 'POST' else None, method=m, headers=dict(head, **{'X-Rudolf-Token': 'tok160same'}))
    try:
        with urllib.request.urlopen(r, timeout=30) as a: return a.status, a.headers.get('content-type') or '', a.read()
    except urllib.error.HTTPError as e: return e.code, e.headers.get('content-type') or '', e.read()
class Api:
    def __call__(s, a, q): return None
    def full(s, m, w, q, b):
        """what the page's files ask of rudolfd: the stand-in's own answer, as it is; none where it gives none (a connection closed)"""
        if not re.match(r'(home$|home/|dl/space|test/xsame|fs/)', w): return None
        try: c, t, body = ask(m, w, q, b)
        except Exception:
            def gone(h): h.close_connection = True; h.connection.shutdown(2)
            return 'stream', gone
        def raw(h):
            g = re.match(r'bytes=(\d+)-$', h.headers.get('Range') or '') if c == 200 and re.match(r'(fs/read|test/xsame-file)$', w) else None   # (gone on from where a pause stopped, as rudolfd answers it)
            if not g:
                if len(body) < 4 << 20: return h.send(c, body, t or 'application/json')
                h.send_response(c); h.send_header('content-type', t); h.send_header('content-length', str(len(body))); h.end_headers()
                for k in range(0, len(body), 1 << 20): h.wfile.write(body[k:k + (1 << 20)]); time.sleep(0.02)   # (a MB at a time, as the stand-in's own "drip")
                return
            a0 = int(g.group(1)); h.send_response(206); h.send_header('content-type', t); h.send_header('content-length', str(len(body) - a0)); h.send_header('content-range', 'bytes %d-%d/%d' % (a0, len(body) - 1, len(body))); h.end_headers(); h.wfile.write(body[a0:])
        return 'stream', raw
for i in range(60):
    try: ask('POST', 'test/xsame', '', b'{"reset":true}'); break
    except Exception: time.sleep(0.25)
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push(Object.assign({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'}),{n:'Bob',h:await pwMake('b1'),r:'user',id:'uBobC3d4'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');
  await until(()=>typeof hdOn=='function'&&hdOn(),30000);await until(()=>USER.chome&&CHOME,60000);await wait(1500);await __xp165def();
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  const r=await __xp165();await post('checks',r.checks);
  const f=await __xp165show();await post('fits',f);await post('shot1',true);await wait(1500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
async function __xp165def(){''' + STEPS + '''}</script>'''
P = Page(TEST, PORT, Api()); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 700
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1:
        time.sleep(0.4); s1 = shot('xpause165-lite.png')
    time.sleep(0.2)
ok = Checks()
ok('the desktop is up in WebKit, the account\'s files on the disk', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their %d checks, as in Chromium)' % COUNT, len(RES.get('checks') or []) == COUNT, RES.get('error') or len(RES.get('checks') or []))
ok('the paused window holds its words', (RES.get('fits') or {}).get('fits') is True, RES.get('fits'))
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); RD.terminate(); shutil.rmtree(D, ignore_errors=True); sys.exit(ok.end())
