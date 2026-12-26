# 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 8): a folder of 20,000 items in File Explorer on the Lite
# desktop: the real desktop page (iso/www) in rudolf-webkit on a virtual screen, the same steps as iso/qt/shell2/xbig164_t.js takes in
# Chromium, the baseline (the steps are iso/qt/shell2/xbig164_steps.js's): only the rows in view made (desktop/xbig165.js); then the
# folder at its end, its last file selected, read back from the screen.   python3 xbig164_ci.py ./rudolf-webkit
import os, re, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, shot, px, Checks
BIN = sys.argv[1]
SRC = open(os.path.join(HERE, '../shell2/xbig164_steps.js'), encoding='utf-8').read()
N = int(re.search(r'const N = (\d+);', SRC).group(1))
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', SRC, re.S).group(1).replace('${N}', str(N))
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&typeof xvList=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  __xb164def();const r=await __xb164();await post('checks',r.checks);
  wins.slice().forEach(w=>w.close());await __xb164show();const X=__xb164win(),sel=X.body.querySelector('.xc tr.s'),q=sel&&sel.getBoundingClientRect(),b=X.body.querySelector('.xc').getBoundingClientRect();
  await post('box',{sel:q?[q.left,q.top,q.width,q.height]:null,name:sel&&sel.dataset.n,pane:[b.left,b.top,b.width,b.height]});
  await post('shot1',true);await wait(1500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
function __xb164def(){''' + STEPS + '''}</script>'''
P = Page(TEST, 8727, None); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 300
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1: time.sleep(0.5); s1 = shot('xbig164-lite.png')
    time.sleep(0.3)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their 16 checks, as in Chromium)', len(RES.get('checks') or []) == 16, RES.get('error') or len(RES.get('checks') or []))
b = RES.get('box') or {}
# (the folder at its end on the screen: the last file's row selected, inside the pane, drawn in the selection's colour behind its dark or light words)
def drawn(r, pane):
    if not (r and s1 and pane): return None
    if r[1] < pane[1] or r[1] + r[3] > pane[1] + pane[3] + 1: return None
    v = [sum(px(s1, int(r[0] + x), int(r[1] + r[3] / 2))[:3]) for x in range(2, int(min(r[2], 400)), 1)]; return max(v) - min(v)
c = drawn(b.get('sel'), b.get('pane'))
ok('17. the folder at its end on the screen: its last file\'s row selected, inside the pane, its words drawn', b.get('name') == 'FILE%05d.TXT' % (N - 1) and c is not None and c > 100, {'box': b, 'contrast': c})
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
