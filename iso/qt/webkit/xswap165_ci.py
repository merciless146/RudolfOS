# 1.6.5 (docs/plan-1.6.5.md Part 18, item 7, its second half): a name that is there already on a drive, a share and by Upload, on the Lite desktop:
# the real desktop page (iso/www) in rudolf-webkit on a virtual screen, the same steps as iso/qt/shell2/xswap165_t.js takes in Chromium, the
# baseline (xswap165_steps.js), against the same stand-in rudolfd (iso/qt/native/same_rd.py, fixtures/xsame_rd.py); then real keys and a real mouse.
#   python3 xswap165_ci.py ./rudolf-webkit
import json, os, re, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, shot, px, Checks
BIN = sys.argv[1]; PORT = 8737
SRC = open(os.path.join(HERE, '../shell2/xswap165_steps.js'), encoding='utf-8').read()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', SRC, re.S).group(1); COUNT = int(re.search(r'COUNT: (\d+)', SRC).group(1))
D = tempfile.mkdtemp(prefix='xswap165-')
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
        def raw(h): h.send(c, body, t or 'application/json')
        return 'stream', raw
for i in range(60):
    try: ask('POST', 'test/xsame', '', b'{"reset":true}'); break
    except Exception: time.sleep(0.25)
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push(Object.assign({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'}),{n:'Bob',h:await pwMake('b1'),r:'user',id:'uBobC3d4'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');
  await until(()=>typeof hdOn=='function'&&hdOn(),30000);await until(()=>USER.chome&&CHOME,60000);await wait(1500);await __xw165def();
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  const r=await __xw165();await post('checks',r.checks);
  await __xw165show('trash');const b=__xw165q().body.querySelector('.rpr').getBoundingClientRect();await post('btn',[b.left,b.top,b.width,b.height]);await post('shot1',true);
  const drv=async()=>(await(await fetch('/api/test/xsame',{headers:{'X-Rudolf-Token':RD.token}})).json()).drv;let d={};for(let i=0;i<60;i++){d=await drv();if(d['/media/stick/In/b.txt']=='new b')break;await wait(250)}await wait(500);
  await post('after',{a:d['/media/stick/In/a.txt'],b:d['/media/stick/In/b.txt'],q:!!__xw165q(),tr:Object.keys(d).filter(k=>/Trash-1001.files/.test(k)).length});await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
async function __xw165def(){''' + STEPS + '''}</script>'''
P = Page(TEST, PORT, Api()); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 700
xdo = lambda *a: subprocess.run(['xdotool'] + [str(x) for x in a], check=False)
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1:
        # (the question: a.txt, then b.txt; the box ticked by the keyboard, both replaced by a real click)
        time.sleep(0.5); s1 = shot('xswap165-lite.png'); x, y, w, h = RES['btn']
        xdo('key', 'shift+Tab'); time.sleep(.2); xdo('key', 'space'); time.sleep(.2); xdo('mousemove', int(x + w / 2), int(y + h / 2)); time.sleep(.1); xdo('click', 1)
    time.sleep(0.2)
ok = Checks()
ok('the desktop is up in WebKit, the account\'s files on the disk', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their %d checks, as in Chromium)' % COUNT, len(RES.get('checks') or []) == COUNT, RES.get('error') or len(RES.get('checks') or []))
a = RES.get('after') or {}
ok('with real keys and a real mouse: "Do this for all 2" ticked by Shift+Tab and Space, Replace clicked: both replaced, no second question', a.get('a') == 'new a' and a.get('b') == 'new b' and not a.get('q') and a.get('tr') == 2, a)
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); RD.terminate(); shutil.rmtree(D, ignore_errors=True); sys.exit(ok.end())
