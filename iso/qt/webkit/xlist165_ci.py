# 1.6.5 (docs/plan-1.6.5.md Part 18, item 4): File Explorer's status line, names as they are on the disk and the columns' widths on the Lite
# desktop: the real desktop page (iso/www) in rudolf-webkit on a virtual screen, the same steps as iso/qt/shell2/xlist165_t.js takes in
# Chromium, the baseline (xlist165_steps.js), against the same stand-in rudolfd (iso/qt/native/same_rd.py, asked for everything under /api/:
# the account's files on the disk, fixtures/xlist_rd.py); then a column's edge dragged with a real mouse, and the line read back from the screen.
#   python3 xlist165_ci.py ./rudolf-webkit
import json, os, re, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, shot, px, Checks
BIN = sys.argv[1]; PORT = 8729
SRC = open(os.path.join(HERE, '../shell2/xlist165_steps.js'), encoding='utf-8').read()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', SRC, re.S).group(1).replace('${N}', re.search(r'const N = (\d+);', SRC).group(1)); COUNT = int(re.search(r'COUNT: (\d+)', SRC).group(1))
D = tempfile.mkdtemp(prefix='xlist165-')
for f in ('diskhome', 'xlist'): open(os.path.join(D, f), 'w').write('1')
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
        """what the page's files and the status line ask of rudolfd: the stand-in's own answer, as it is"""
        if not re.match(r'(home$|home/|dl/space|test/xlist|fs/)', w): return None
        c, t, body = ask(m, w, q, b)
        def raw(h): h.send(c, body, t or 'application/json')
        return 'stream', raw
for i in range(60):
    try: ask('POST', 'test/xlist', '', b'{"reset":true}'); break
    except Exception: time.sleep(0.25)
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push(Object.assign({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'}),{n:'Bob',h:await pwMake('b1'),r:'user',id:'uBobC3d4'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');
  await until(()=>typeof hdOn=='function'&&hdOn(),30000);await until(()=>USER.chome&&CHOME,60000);await wait(1500);await __xl165def();await __xl165files();
  Object.keys(HOME).forEach(k=>delete HOME[k]);await homeLoad();if(!CHOME)chAttach();await wait(300);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  const r=await __xl165();await post('checks',r.checks);
  await __xl165show();const X=__xl165win(),h=X.body.querySelector('.xc thead').rows[0].cells[0].getBoundingClientRect(),s=X.body.querySelector('.stat').getBoundingClientRect();
  await post('edge',[h.right,h.top+h.height/2,h.width]);await post('stat',[s.left,s.top,s.width,s.height]);await post('shot1',true);
  await until(()=>window.__done||Math.abs(X.body.querySelector('.xc thead').rows[0].cells[0].getBoundingClientRect().width-h.width)>60,15000).catch(()=>{});await wait(400);
  await post('after',{w:X.body.querySelector('.xc thead').rows[0].cells[0].getBoundingClientRect().width,sort:X.__ph.tabs()[0].panes[0].sk+X.__ph.tabs()[0].panes[0].sd,sel:X.__ph.tabs()[0].panes[0].sel.size});await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
async function __xl165def(){''' + STEPS + '''}</script>'''
P = Page(TEST, PORT, Api()); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 240
xdo = lambda *a: subprocess.run(['xdotool'] + [str(x) for x in a], check=False)
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1:
        time.sleep(0.5); s1 = shot('xlist165-lite.png'); x, y, w = RES['edge']
        xdo('mousemove', int(x - 3), int(y)); time.sleep(.1); xdo('mousedown', 1)
        for i in range(1, 6): xdo('mousemove', int(x - 3 - 20 * i), int(y + 8 * i)); time.sleep(.06)
        xdo('mouseup', 1)
    time.sleep(0.2)
ok = Checks()
ok('the desktop is up in WebKit, the account\'s files on the disk', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their %d checks, as in Chromium)' % COUNT, len(RES.get('checks') or []) == COUNT, RES.get('error') or len(RES.get('checks') or []))
def drawn(r):
    if not (r and s1): return None
    v = [sum(px(s1, int(r[0] + x), int(r[1] + 4 + y))[:3]) for x in range(8, 160, 2) for y in range(2, 14, 3)]; return max(v) - min(v)
c = drawn(RES.get('stat')); ok('29. the status line on the screen: its words drawn at the window\'s left', c is not None and c > 100, c)
a, e = RES.get('after') or {}, RES.get('edge') or [0, 0, 0]
ok('30. with a real mouse: the edge between Name and Modified dragged 100 to the left, the column follows, nothing sorted, the choice kept', abs(a.get('w', 0) - (e[2] - 100)) <= 3 and a.get('sort') == 'name1' and a.get('sel') == 1, (a, e))
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); RD.terminate(); shutil.rmtree(D, ignore_errors=True); sys.exit(ok.end())
