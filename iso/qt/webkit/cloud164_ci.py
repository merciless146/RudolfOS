# 1.6.4 (docs/plan-1.6.4.md Part 20, item 8): cloud storage in File Explorer on the Lite desktop: the real desktop page (iso/www) in
# rudolf-webkit on a virtual screen, the same steps as iso/qt/shell2/cloud164_t.js takes in Chromium, the baseline (the steps are
# iso/qt/shell2/cloud164_steps.js's), with the same stand-in for rudolfd's cloud requests (iso/qt/host/fixtures/cloud_rd.py); then the
# Add a cloud window, read back from the screen.   python3 cloud164_ci.py ./rudolf-webkit
import json, os, re, sys, time, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '../host/fixtures')]
from wkpage import Page, JS_HEAD, shot, px, Checks
from cloud_rd import Clouds
BIN = sys.argv[1]; TS = Clouds()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', open(os.path.join(HERE, '../shell2/cloud164_steps.js'), encoding='utf-8').read(), re.S).group(1)
class Api:
    def full(self, m, a, q, b):
        if a == 'test/cloud': return TS.test(m, b)
        if a == 'cloud' or a.startswith('cloud/') or a in ('fs/list', 'fs/tree', 'fs/trash', 'fs/delete') and TS.top_of((urllib.parse.parse_qs(q).get('path') or [''])[0]): return TS.handle(m, a, q, b)
        return None
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&typeof clSide=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  __cl164def();const r=await __cl164();await post('checks',r.checks);
  wins.slice().forEach(w=>w.close());const b=await __cl164add();const A=wins.find(w=>w.__cla),e=A.body.querySelector('.clhelp'),er=e.getBoundingClientRect();
  await post('box',{win:b,hint:[er.left,er.top,er.width,er.height],text:e.textContent,go:A.body.querySelector('.clgo').textContent});
  await post('shot1',true);await wait(1500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
function __cl164def(){''' + STEPS + '''}</script>'''
P = Page(TEST, 8779, Api()); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 240
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1: time.sleep(0.5); s1 = shot('cloud164-lite.png')
    time.sleep(0.3)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their 18 checks, as in Chromium)', len(RES.get('checks') or []) == 18, RES.get('error') or len(RES.get('checks') or []))
b = RES.get('box') or {}
# (the window's line saying what a WebDAV folder is: drawn, its words standing out from the ground)
def contrast(r):
    if not (r and s1): return None
    v = [sum(px(s1, int(r[0] + x), int(r[1] + r[3] / 2))[:3]) for x in range(int(r[2] * .2), int(r[2] * .8), 3)]; return max(v) - min(v)
c = contrast(b.get('hint'))
ok('19. the Add a cloud window, a WebDAV folder chosen: its words drawn on the screen, and Add', (b.get('text') or '').startswith('Any server’s WebDAV folder') and b.get('go') == 'Add' and c is not None and c > 100, {'box': b, 'contrast': c})
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
