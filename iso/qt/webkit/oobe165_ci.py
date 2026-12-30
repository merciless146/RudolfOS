# 1.6.5 (docs/plan-1.6.5.md Part 9, items 5, 6, 11, 2, 7, 8, 9, 3 and 10): the setup goes on after the first sign-in (desktop/oobe65.js) on the Lite desktop: the real desktop
# page (iso/www) in rudolf-webkit on a virtual screen, the same steps as iso/qt/shell2/oobe165_t.js takes in Chromium (oobe165_steps.js).
# The page's stand-in rudolfd says yes to all it is asked and names no key and no reader.   python3 oobe165_ci.py ./rudolf-webkit
import os, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wkpage import Page, JS_HEAD, shot, Checks
BIN = sys.argv[1]
SRC = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../shell2/oobe165_steps.js'), encoding='utf-8').read()
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', SRC, re.S).group(1); N = int(re.search(r'N: (\d+)', SRC).group(1))
TEST = '<script>' + JS_HEAD + STEPS + r''';
addEventListener('load',async()=>{try{await until(()=>document.querySelector('#oobe .nx'),40000);await post('up',true);
 const r=await __oobe165();await post('checks',r.checks);
 oo65Owe(USER.id);oo65Show(USER,'net');await wait(1500);await post('net',true);await wait(4000);oo65Show(USER,'time');await post('time',true);await wait(4000);oo65Show(USER,'sound');await post('sound',true);await wait(4000);oo65Show(USER,'protect');await until(()=>document.querySelector('.oowr'),9000);await post('step',true);await wait(4000);oo65Show(USER,'updates');await until(()=>!document.querySelector('.ooup').hidden,9000);await post('upd',true);await wait(4000);oo65Show(USER,'privacy');await post('priv',true);await wait(4000);OO65F.low=true;oo65Show(USER,'engine');await post('eng',true);await wait(4000);OO65F.low=false;oo65Show(USER,'daily');await post('daily',true);await wait(4000);OO65F.win=[{k:'nvme0n1p3',kind:'win',t:'Windows · Samsung SSD · 353.9 GB',pt:{}},{k:'sda1',kind:'lock',t:'WDC · 838.2 GB'}];oo65Show(USER,'bring');await post('bring',true);await wait(3500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}});</script>'''
P = Page(TEST, 8662, None); RES = P.res; p = P.run(BIN); end = time.time() + 300; shots = 0
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    for k, (seen, name) in enumerate([('net', '-net'), ('time', '-time'), ('sound', '-sound'), ('step', ''), ('upd', '-updates'), ('priv', '-privacy'), ('eng', '-engine'), ('daily', '-daily'), ('bring', '-bring')]):
        if seen in RES and shots == k: time.sleep(1.5); shot(f'oobe165-lite{name}.png'); shots = k + 1
    time.sleep(0.3)
ok = Checks()
ok('the setup is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok(f'the steps ran to the end (their {N} checks, as in Chromium)', len(RES.get('checks') or []) == N, RES.get('error') or len(RES.get('checks') or []))
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
