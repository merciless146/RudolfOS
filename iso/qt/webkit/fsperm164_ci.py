# 1.6.4 (docs/plan-1.6.4.md Part 20, item 3): File Explorer's Properties › Permissions on the Lite desktop: the real desktop page (iso/www) in
# rudolf-webkit on a virtual screen, the same steps as iso/qt/shell2/fsperm164_t.js takes in Chromium, the baseline (the steps are
# iso/qt/shell2/fsperm164_steps.js's), with the same stand-in for rudolfd's fs/perm (iso/qt/host/fixtures/fsperm_rd.py); then the tab read
# back from the screen.   python3 fsperm164_ci.py ./rudolf-webkit
import json, os, re, sys, time, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '../host/fixtures')]
from wkpage import Page, JS_HEAD, shot, px, Checks
from fsperm_rd import FsPerm
BIN = sys.argv[1]; FP = FsPerm()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', open(os.path.join(HERE, '../shell2/fsperm164_steps.js'), encoding='utf-8').read(), re.S).group(1)
class Api:
    def full(self, m, a, q, b):
        if a == 'fs/list' or a == 'fs/tree':
            d = (urllib.parse.parse_qs(q).get('path') or [''])[0]
            return 200, {'ok': True, 'items': [{'name' if a == 'fs/list' else 'p': p[len(d) + 1:], 'dir': bool(f.get('dir')), 'size': 0 if f.get('dir') else 2048, 'mtime': 1.75e12} for p, f in sorted(FP.S['files'].items()) if p.startswith(d + '/') and '/' not in p[len(d) + 1:]]}
        return FP.handle(m, a, q, b)
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&typeof permTabs=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});ACCTS.push({n:'Bob',h:await pwMake('b1'),r:'user',id:'uBobC3d4'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  __perm164def();const r=await __perm164('Ann','a1','Bob');await post('checks',r.checks);
  await __perm164files('Ann','Bob');const b=await __perm164show('mine.txt');const on=document.querySelector('.pmgrid input[aria-label="Owner: read"]').getBoundingClientRect(),off=document.querySelector('.pmgrid input[aria-label="Everyone: run"]').getBoundingClientRect();
  const P=document.querySelector('.pmpane');await post('box',{win:b,on:[on.left,on.top,on.width,on.height],off:[off.left,off.top,off.width,off.height],fit:P.scrollWidth<=P.clientWidth&&P.scrollHeight<=P.clientHeight});
  await post('shot1',true);await wait(1500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
function __perm164def(){''' + STEPS + '''}</script>'''
P = Page(TEST, 8798, Api()); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 240
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1: time.sleep(0.5); s1 = shot('fsperm164-lite.png')
    time.sleep(0.3)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their 23 checks, as in Chromium)', len(RES.get('checks') or []) == 23, RES.get('error') or len(RES.get('checks') or []))
b = RES.get('box') or {}
def mid(r, dx=0): return px(s1 or '', int(r[0] + r[2] / 2 + dx), int(r[1] + r[3] / 2)) if r else None
on, off = [mid(b.get(k), -4 if k == 'on' else 0) for k in ('on', 'off')]
ok('the tab on the screen: a ticked box in the accent blue, an empty one white; the page fits its window', bool(on and off) and on[2] > on[0] + 80 and min(off) > 235 and b.get('fit') is True, {'on': on, 'off': off, 'box': b})
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
