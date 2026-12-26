# 1.6.5 (docs/plan-1.6.5.md Part 9, item 4): a live start's question (desktop/keep29.js) on the Lite desktop: the real desktop page (iso/www)
# in rudolf-webkit on a virtual screen, the same steps as iso/qt/shell2/liveinst165_t.js takes in Chromium (liveinst165_steps.js).
#   python3 liveinst165_ci.py ./rudolf-webkit
import os, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wkpage import Page, JS_HEAD, shot, Checks
BIN = sys.argv[1]
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../shell2/liveinst165_steps.js'), encoding='utf-8').read()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', SRC, re.S).group(1); N = int(re.search(r'N: (\d+)', SRC).group(1))
TEST = '<script>' + JS_HEAD.replace('live:0', 'live:1') + STEPS + r''';
addEventListener('load',async()=>{try{await until(()=>typeof besideDlg=='function'&&typeof fdeInstall=='function'&&document.querySelector('#oobe .nx'),40000);await post('up',true);
 const r=await __liveinst165();await post('checks',r.checks);
 kfOffer({possible:true,freeBytes:30e9},[{name:'nvme0n1',model:'Laptop SSD',bytes:512e9,used:true,win:true,beside:true}]);document.querySelector('.kfq input[value=disk]').click();await wait(300);await post('shot',true);await wait(4000);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}});</script>'''
P = Page(TEST, 8668, None); RES = P.res; p = P.run(BIN); end = time.time() + 300; shots = 0
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot' in RES and not shots: time.sleep(1.5); shot('liveinst165-lite.png'); shots = 1
    time.sleep(0.3)
ok = Checks()
ok('the page is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok(f'the steps ran to the end (their {N} checks, as in Chromium)', len(RES.get('checks') or []) == N, RES.get('error') or len(RES.get('checks') or []))
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
