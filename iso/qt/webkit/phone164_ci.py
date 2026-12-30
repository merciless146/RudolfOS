# 1.6.4 (docs/plan-1.6.4.md Part 20, item 6): phones and cameras in File Explorer on the Lite desktop: the real desktop page (iso/www) in
# rudolf-webkit on a virtual screen, the same steps as iso/qt/shell2/phone164_t.js takes in Chromium, the baseline (the steps are
# iso/qt/shell2/phone164_steps.js's), with the same stand-in for rudolfd's phones requests (iso/qt/host/fixtures/phone_rd.py); then the
# window of a phone that asks first, read back from the screen.   python3 phone164_ci.py ./rudolf-webkit
import json, os, re, sys, time, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '../host/fixtures')]
from wkpage import Page, JS_HEAD, shot, px, Checks
from phone_rd import Phones
BIN = sys.argv[1]; TS = Phones()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', open(os.path.join(HERE, '../shell2/phone164_steps.js'), encoding='utf-8').read(), re.S).group(1)
class Api:
    def full(self, m, a, q, b):
        if a == 'test/phone': return TS.test(m, b)
        if a in ('phones', 'phones/open', 'phones/close') or a in ('fs/list', 'fs/tree', 'fs/trash', 'fs/delete') and TS.top_of((urllib.parse.parse_qs(q).get('path') or [''])[0]): return TS.handle(m, a, q, b)
        return None
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&typeof phSide=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  __ph164def();const r=await __ph164();await post('checks',r.checks);
  wins.slice().forEach(w=>w.close());const b=await __ph164show();const X=__ph164win(),e=X.body.querySelector('.xc .xempty'),er=e.getBoundingClientRect();
  await post('box',{win:b,hint:[er.left,er.top,er.width,er.height],text:e.textContent});
  await post('shot1',true);await wait(1500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
function __ph164def(){''' + STEPS + '''}</script>'''
P = Page(TEST, 8792, Api()); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 240
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1: time.sleep(0.5); s1 = shot('phone164-lite.png')
    time.sleep(0.3)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their 14 checks, as in Chromium)', len(RES.get('checks') or []) == 14, RES.get('error') or len(RES.get('checks') or []))
b = RES.get('box') or {}
# (the window's line saying what to do on the phone: drawn, its words standing out from the ground)
def contrast(r):
    if not (r and s1): return None
    v = [sum(px(s1, int(r[0] + x), int(r[1] + r[3] / 2))[:3]) for x in range(int(r[2] * .2), int(r[2] * .8), 3)]; return max(v) - min(v)
c = contrast(b.get('hint'))
# (a busy machine may paint the window later than half a second after it opened: it stays open, and is looked at again until it is there, 10 s at most)
end = time.time() + 10
while 'done' in RES and (c is None or c <= 150) and time.time() < end and p.poll() is None: time.sleep(0.4); s1 = shot('phone164-lite.png'); c = contrast(b.get('hint'))
ok('15. the window of a phone that asks first says, on the screen, to choose Allow on it', b.get('text') == 'Unlock Pixel 8 and choose Allow (or Trust) on its screen: its files show here then.' and c is not None and c > 150, {'box': b, 'contrast': c})
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
