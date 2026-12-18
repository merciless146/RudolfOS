# 1.6.4 (docs/plan-1.6.4.md Part 20, item 5): a Trash for every drive on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on
# a virtual screen, the same steps as iso/qt/shell2/trash164_t.js takes in Chromium, the baseline (the steps are
# iso/qt/shell2/trash164_steps.js's), with the same stand-in for rudolfd's Trash requests (iso/qt/host/fixtures/trash_rd.py); then the Trash
# window with every drive's items, read back from the screen.   python3 trash164_ci.py ./rudolf-webkit
import json, os, re, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '../host/fixtures')]
from wkpage import Page, JS_HEAD, shot, px, Checks
from trash_rd import Trash
BIN = sys.argv[1]; TS = Trash()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', open(os.path.join(HERE, '../shell2/trash164_steps.js'), encoding='utf-8').read(), re.S).group(1)
class Api:
    def full(self, m, a, q, b):
        if a == 'test/trash': return TS.test(m, b)
        if a in ('fs/trash', 'fs/trash-list', 'fs/trash-restore', 'fs/trash-empty', 'fs/list', 'fs/tree', 'fs/delete') or a == 'disks' and TS.S['labels']: return TS.handle(m, a, q, b)
        return None
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&typeof trashWin=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  __tr164def();const r=await __tr164();await post('checks',r.checks);
  wins.slice().forEach(w=>w.close());const b=await __tr164show();const W=__tr164win(),h=[...W.body.querySelectorAll('.tl>.trh')].map(x=>{const r=x.getBoundingClientRect();return[r.left,r.top,r.width,r.height]});
  await post('box',{win:b,heads:h,names:[...W.body.querySelectorAll('.tl>.trh span')].map(x=>x.textContent)});
  await post('shot1',true);await wait(1500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
function __tr164def(){''' + STEPS + '''}</script>'''
P = Page(TEST, 8793, Api()); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 240
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1: time.sleep(0.5); s1 = shot('trash164-lite.png')
    time.sleep(0.3)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their 18 checks, as in Chromium)', len(RES.get('checks') or []) == 18, RES.get('error') or len(RES.get('checks') or []))
b = RES.get('box') or {}
# (each heading drawn: its words stand out from the window's ground, along a line through its left part, in a light or a dark look)
def dark(r):
    if not (r and s1): return None
    v = [sum(px(s1, int(r[0] + x), int(r[1] + r[3] / 2))[:3]) for x in range(10, 80, 2)]; return max(v) - min(v)
d = [dark(r) for r in b.get('heads') or []]
ok('19. the Trash window on the screen: C:\'s heading, the home\'s and each drive\'s, each drawn', b.get('names') == ['Rudolf OS (C:)', 'Your home folder', 'CARD'] and len(d) == 3 and all(x is not None and x > 200 for x in d), {'box': b, 'dark': d})
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
