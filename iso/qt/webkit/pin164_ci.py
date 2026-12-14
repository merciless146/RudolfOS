# 1.6.4 (the owner's report of 2026-12-14, track P): Pin to taskbar / Unpin from taskbar on the Lite desktop: the real desktop page (iso/www)
# in rudolf-webkit on a virtual screen, the same steps as iso/qt/shell2/pin164_t.js takes in Chromium (the baseline; the steps are
# iso/qt/shell2/pin164_steps.js's): Settings unpinned from its taskbar button, then pinned again from its desktop icon's menu, its
# Properties, the Start menu, its window's taskbar button and File Explorer's Desktop folder; the menu and Properties agree each time;
# the pinned order kept; two accounts, each with its own list. The desktop icon's menu also read from the screen (it is drawn).
#   python3 pin164_ci.py ./rudolf-webkit
import os, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wkpage import Page, JS_HEAD, shot, px, Checks
BIN = sys.argv[1]
STEPS = re.search(r'String\.raw`(.*?)`;\nmodule\.exports', open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../shell2/pin164_steps.js'), encoding='utf-8').read(), re.S).group(1)
TEST = '<script>' + JS_HEAD + STEPS + r''';
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof deskApply=='function'&&typeof appProps=='function'&&typeof pinSet=='function'&&window.IDB&&IDB.db,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'});ACCTS.push({n:'bea',h:await pwMake('b1'),r:'user'});saveUser();
  await post('up',true);
  const r=await __pin164('ann','a1','bea','b1');await post('checks',r.checks);
  /* the desktop icon's menu on the screen: its rows' box, read back from a screenshot */
  const d=deskIconFor('settings'),b=d.getBoundingClientRect();d.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:b.left+10,clientY:b.top+10}));await wait(300);
  const m=document.querySelector('.ctx');const it=m&&[...m.querySelectorAll('.cmi')].find(x=>/^(Un)?[Pp]in /.test(x.querySelector('span').textContent));const q=it&&it.getBoundingClientRect(),mr=m&&m.getBoundingClientRect();
  await post('menu',{box:mr?[mr.left,mr.top,mr.width,mr.height]:null,row:q?[q.left,q.top,q.width,q.height]:null,label:it?it.querySelector('span').textContent:'',bg:m?getComputedStyle(m).backgroundColor:''});
  await post('shot1',true);await wait(1500);await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();</script>'''
P = Page(TEST, 8797, None); RES = P.res; p = P.run(BIN)
shots = {}; end = time.time() + 240
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and 'shot1' not in shots: time.sleep(0.5); shots['shot1'] = shot('pin164-lite-menu.png')
    time.sleep(0.3)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for n, c, d in RES.get('checks') or []: ok(n, c, d)
ok('the steps ran to the end (their 22 checks, as in Chromium)', len(RES.get('checks') or []) == 22, RES.get('error') or len(RES.get('checks') or []))
m = RES.get('menu') or {}; bx = m.get('box') or [0, 0, 0, 0]; rw = m.get('row') or [0, 0, 0, 0]
rgb = lambda s: tuple(int(float(x)) for x in re.findall(r'[\d.]+', s or '')[:3])
c = px(shots.get('shot1', ''), int(bx[0] + bx[2] - 12), int(rw[1] + rw[3] / 2)) if bx[2] and rw[2] else None
ok('the desktop icon\'s menu drawn with its Pin/Unpin row inside it, the menu\'s own face under the row (not the wallpaper)', bool(c) and m.get('label') in ('Pin to taskbar', 'Unpin from taskbar') and bx[1] <= rw[1] and rw[1] + rw[3] <= bx[1] + bx[3]
   and all(abs(x - y) <= 12 for x, y in zip(c, rgb(m.get('bg')))) and c != (0, 128, 128), {'px': c, 'menu': m})
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
