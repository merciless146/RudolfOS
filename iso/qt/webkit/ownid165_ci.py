# 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b, step 3): "Use my own ID" (desktop/ownid165.js) on the Lite desktop: the real desktop page
# (iso/www) in rudolf-webkit on a virtual screen, the steps iso/qt/shell2/ownid165_t.js takes in Chromium, the baseline (ownid165_steps.js),
# with the same stand-in for rudolfd (iso/qt/host/fixtures/oauth_rd.py); then its window as a picture.   python3 ownid165_ci.py ./rudolf-webkit
import os, re, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '../host/fixtures')]
from wkpage import Page, JS_HEAD, shot, px, Checks
from oauth_rd import OAuth
BIN = sys.argv[1]; TS = OAuth()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', open(os.path.join(HERE, '../shell2/ownid165_steps.js'), encoding='utf-8').read(), re.S).group(1)
class Api:
    def full(self, m, a, q, b):
        if a == 'test/oauth': return TS.test(m, b)
        return TS.handle(m, a, q, b) if a == 'oauth' or a.startswith('oauth/') else None
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof own165=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  __own165def();const r=await __own165t();await post('checks',r.checks);
  await __own165pic('google','de');const e=wins.find(w=>w.__own165).body.querySelector('li'),er=e.getBoundingClientRect();await post('box',{hint:[er.left,er.top,er.width,er.height],text:e.textContent});
  await post('shot1',true);await wait(1500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
function __own165def(){''' + STEPS + '''}</script>'''
P = Page(TEST, 8843, Api()); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 240
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1: time.sleep(0.5); s1 = shot('ownid165-lite.png')
    time.sleep(0.3)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their 12 checks, as in Chromium)', len(RES.get('checks') or []) == 12, RES.get('error') or len(RES.get('checks') or []))
b = RES.get('box') or {}
def contrast(r):
    if not (r and s1): return None
    v = [sum(px(s1, int(r[0] + x), int(r[1] + 9))[:3]) for x in range(4, int(r[2] * .7))]; return max(v) - min(v)
c = contrast(b.get('hint'))
ok("13. the guide in German: its words drawn on the screen", (b.get('text') or '').startswith('\u00d6ffnen Sie die Seite von Google') and c is not None and c > 100, {'box': b, 'contrast': c})
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
