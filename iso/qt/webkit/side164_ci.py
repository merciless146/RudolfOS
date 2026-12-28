# 1.6.4 (docs/plan-1.6.4.md Part 20, item 9): File Explorer's one sidebar on the Lite desktop: the real desktop page (iso/www) in
# rudolf-webkit on a virtual screen, the same steps as iso/qt/shell2/side164_t.js takes in Chromium, the baseline (the steps are
# iso/qt/shell2/side164_steps.js's), with the same stand-in for everything the sidebar asks of rudolfd (iso/qt/host/fixtures/side_rd.py);
# then the sidebar scrolled to its end, read back from the screen.   python3 side164_ci.py ./rudolf-webkit
import json, os, re, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '../host/fixtures')]
from wkpage import Page, JS_HEAD, shot, px, Checks
from side_rd import Places
BIN = sys.argv[1]; TS = Places()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', open(os.path.join(HERE, '../shell2/side164_steps.js'), encoding='utf-8').read(), re.S).group(1)
class Api:
    def full(self, m, a, q, b):
        if a == 'test/side': return TS.test(m, b)
        return TS.handle(m, a, q, b)
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&typeof clSide=='function'&&typeof phSide=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  __sd164def();const r=await __sd164();await post('checks',r.checks);
  wins.slice().forEach(w=>w.close());await __sd164show();const X=__sd164win(),s=X.body.querySelector('.xside');s.scrollTop=s.scrollHeight;await wait(400);
  const t=[...X.body.querySelectorAll('.xsg[data-sec="Cloud"] .xsi')].pop().querySelector('span'),tr=t.getBoundingClientRect();
  await post('box',{last:[tr.left,tr.top,tr.width,tr.height],heads:[...X.body.querySelectorAll('.xside .xsh')].map(h=>h.textContent)});
  await post('shot1',true);await wait(1500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
function __sd164def(){''' + STEPS + '''}</script>'''
P = Page(TEST, 8781, Api()); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 240
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1: time.sleep(0.5); s1 = shot('side164-lite.png')
    time.sleep(0.3)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their 15 checks, as in Chromium)', len(RES.get('checks') or []) == 15, RES.get('error') or len(RES.get('checks') or []))
b = RES.get('box') or {}
# (the sidebar at its end: its last row, a cloud's, drawn, its word standing out from the ground; the sections in the same order)
def contrast(r):
    if not (r and s1): return None
    v = [sum(px(s1, int(r[0] + x), int(r[1] + r[3] / 2))[:3]) for x in range(0, int(r[2]), 1)]; return max(v) - min(v)
c = contrast(b.get('last'))
ok('15. the sidebar at its end on the screen: the sections in their order, Cloud last, its last row\'s word drawn', (b.get('heads') or []) == ['Home', 'Favourites', 'This computer', 'Drives', 'Phones', 'Network', 'Cloud'] and c is not None and c > 100, {'box': b, 'contrast': c})
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
