# 1.6.4 Part 21 (the owner, 2026-12-15, track V): Transition speed on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on a
# virtual screen, the same steps as iso/qt/shell2/trspd164_t.js takes in Chromium (the baseline; the steps are iso/qt/shell2/trspd164_steps.js's):
# Fast by default and today's lengths exactly; LP_MS / 0.85 and / 0.65 for every kind, on real windows and menus and in the preview; nothing
# drawn with Reduce motion, the battery saver or None; each account its own.   python3 trspd164_ci.py ./rudolf-webkit
import os, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wkpage import Page, JS_HEAD, shot, Checks
BIN = sys.argv[1]
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../shell2/trspd164_steps.js'), encoding='utf-8').read(), re.S).group(1)
TEST = '<script>' + JS_HEAD + STEPS + r''';
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof lpMs=='function'&&typeof pwrSaverApply=='function'&&window.IDB&&IDB.db,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'});ACCTS.push({n:'bea',h:await pwMake('b1'),r:'user'});saveUser();
  await post('up',true);
  const r=await __trspd164('ann','a1','bea','b1');await post('checks',r.checks);
  personalize('colors');await wait(900);document.querySelector('#dtrspd').scrollIntoView({block:'center'});await wait(400);await post('row',true);await wait(1500);
  await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();</script>'''
P = Page(TEST, 8798, None); RES = P.res; p = P.run(BIN)
shots = {}; end = time.time() + 300
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'row' in RES and 'row' not in shots: time.sleep(0.5); shots['row'] = shot('trspd164-lite-row.png')
    time.sleep(0.3)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their 14 checks, as in Chromium)', len(RES.get('checks') or []) == 14, RES.get('error') or len(RES.get('checks') or []))
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
