# 1.6.4 (F4 of the owner's functions check, 2026-12-24): the development link's banner on the Lite desktop: the real desktop page (iso/www)
# in rudolf-webkit on a virtual screen, as iso/qt/shell2/dlban164_t.js checks it in Chromium (the baseline): a maximised window starts
# below the banner while the link is on, its three buttons the ones pressed there, and goes back when it ends; the banner and the title
# bar below it also read from the screen.   python3 dlban164_ci.py ./rudolf-webkit
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wkpage import Page, JS_HEAD, shot, px, Checks
BIN = sys.argv[1]
TEST = '<script>' + JS_HEAD + r''';
(function(){
 addEventListener('load',async()=>{try{await until(()=>typeof devlBanner=='function'&&typeof fitWins=='function'&&window.IDB&&IDB.db,40000);
  try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
  if(!ACCTS.length)ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'});USER=ACCTS[0];S.trs=S.trm='none';S.accent='#2563eb';
  const on={on:true,repo:'owner/rudolf-devlink',secondsLeft:3600,status:{}},hit=e=>{const r=e.getBoundingClientRect(),at=y=>{const h=document.elementFromPoint((r.left+r.right)/2,y);return !!h&&(h===e||e.contains(h))};return at(r.top+2)&&at((r.top+r.bottom)/2)&&at(r.bottom-2)};
  const look=W=>{const r=W.el.getBoundingClientRect(),t=W.el.querySelector('.tb').getBoundingClientRect(),b=document.getElementById('devlinkBanner'),q=b&&b.getBoundingClientRect(),k=document.getElementById('bar').getBoundingClientRect();
   return{win:[r.left,r.top,r.right,r.bottom],tb:[t.left,t.top,t.right,t.bottom],btn:['.mn','.mx','.cl'].map(s=>hit(W.el.querySelector('.tb '+s))),ban:q?[q.left,q.top,q.right,q.bottom]:null,end:!!b&&hit(b.querySelector('.dle')),bar:[k.left,k.top,k.right,k.bottom]}};
  await post('up',true);
  for(const side of['bottom','top','left','right']){devlBanner({on:false});S.tb=side;applySet();await wait(300);wins.slice().forEach(w=>w.close());browser();const W=wins[wins.length-1];W.el.querySelector('.mx').click();await wait(300);
   const a=look(W);devlBanner(on);await wait(300);const b=look(W);if(side=='bottom'){await post('shot1',b);await wait(2000)}
   devlBanner({on:false});await wait(300);const c=look(W);await post(side,{a,b,c})}
  await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();</script>'''
P = Page(TEST, 8797, None); RES = P.res; p = P.run(BIN)
s1 = ''; end = time.time() + 180
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if 'shot1' in RES and not s1: time.sleep(0.4); s1 = shot('dlban164-lite.png')
    time.sleep(0.1)
ok = Checks()
ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
for side in ('bottom', 'top', 'left', 'right'):
    r = RES.get(side) or {}; a, b, c = (r.get(k) or {} for k in 'abc'); n = b.get('ban') or [0, 0, 0, 0]
    ok('taskbar %s: Oracle, maximised, starts below the banner, its buttons whole and pressable, End now too' % side, n[3] >= 25 and b['tb'][1] >= n[3] - .6 and all(b['btn']) and b['end'], r)
    ok('taskbar %s: ...on the screen and beside the taskbar, and as it was once the link ends' % side, bool(b) and b['win'][3] <= 801 and (b['win'][3] <= b['bar'][1] + 1 or b['win'][1] >= b['bar'][3] - 1 or b['win'][0] >= b['bar'][2] - 1 or b['win'][2] <= b['bar'][0] + 1) and not c['ban'] and c['win'] == a['win'], r)
g = RES.get('shot1') or {}
if g and s1:
    red, blue = px(s1, 600, 2), px(s1, 600, int(g['tb'][1]) + 5)
    ok('on the screen: the banner red at the top, Rudolf\'s title bar below it', red and blue and red[0] > 150 and red[2] < 60 and not (blue[0] > 150 and blue[2] < 60), [red, blue])
else: ok('on the screen: the banner red at the top, Rudolf\'s title bar below it', False, 'no picture')
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
