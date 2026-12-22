# 1.6.4 (docs/plan-1.6.4.md Part 20, "Dual boot and other drives"; track DP): a drive inside this computer opened after the administrator
# prompt on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on a virtual screen, the same steps as
# iso/qt/shell2/drvopen164_t.js takes in Chromium, the baseline (the steps are iso/qt/shell2/drvopen164_steps.js's), with the same
# stand-in for rudolfd's disks and mount (iso/qt/host/fixtures/drives_rd.py); then a read-only drive's banner, read back from the screen.
#   python3 drvopen164_ci.py ./rudolf-webkit
import json, os, re, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '../host/fixtures')]
from wkpage import Page, JS_HEAD, shot, px, Checks
from drives_rd import Drives
BIN = sys.argv[1]; TS = Drives()
SRC = open(os.path.join(HERE, '../shell2/drvopen164_steps.js'), encoding='utf-8').read()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', SRC, re.S).group(1); N = int(re.search(r'const DP_N = (\d+);', SRC).group(1))
class Api:
    def full(self, m, a, q, b):
        if a == 'test/drives': return TS.test(m, b)
        return TS.handle(m, a, q, b)
TEST = '<script>' + JS_HEAD + r'''
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof explorer=='function'&&typeof drvOpen=='function'&&window.IDB&&IDB.db&&FSLOADED,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('drv-Pw-164x'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'drv-Pw-164x');await wait(1500);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await post('up',true);
  __dp164def();const r=await __dp164('Ann','drv-Pw-164x');await post('checks',r.checks);
  wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());await __dp164show('Ann','drv-Pw-164x');await wait(600);
  const X=__dp164win(),b=X.body.querySelector('.drvro'),br=b.getBoundingClientRect(),sh=X.body.querySelector('.drvshield'),sr=sh?sh.getBoundingClientRect():null;
  await post('box',{banner:[br.left,br.top,br.width,br.height],text:b.textContent,shield:sr?[sr.left,sr.top,sr.width,sr.height]:null});
  await post('shot1',true);await wait(1500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
function __dp164def(){''' + STEPS + '''}</script>'''
P = Page(TEST, 8804, Api()); RES = P.res; p = P.run(BIN)
s1 = None; end = time.time() + 300
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1: time.sleep(0.5); s1 = shot('drvopen164-lite.png')
    time.sleep(0.3)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their %d checks, as in Chromium)' % N, len(RES.get('checks') or []) == N, RES.get('error') or len(RES.get('checks') or []))
b = RES.get('box') or {}
# (the read-only drive's banner on the screen: its words drawn, standing out from its ground; the shield drawn on the rows still closed)
def contrast(r):
    if not (r and s1): return None
    v = [sum(px(s1, int(r[0] + x), int(r[1] + r[3] / 2))[:3]) for x in range(0, int(r[2]), 1)]; return max(v) - min(v)
c = contrast(b.get('banner')); cs = contrast(b.get('shield'))
ok('%d. the read-only banner on the screen, its words drawn; the shields drawn' % (N + 1), b.get('text') == '🔒 Windows was not shut down fully: start Windows and choose Shut down, or turn off Fast Startup, to write here.' and c is not None and c > 100 and cs is not None and cs > 60, {'box': b, 'contrast': c, 'shield': cs})
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
