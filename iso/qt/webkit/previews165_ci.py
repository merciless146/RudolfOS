# 1.6.5 (docs/plan-1.6.5.md Part 24, items 1 and 2): every workspace's preview at once on the Lite desktop: the real desktop page (iso/www) in
# rudolf-webkit on a virtual screen, a real keyboard (xdotool) for the tap, the hold, the arrows and Escape, and the places at each taskbar side
# and display scaling (WebKit measures a zoomed page its own way). Chromium's checks: iso/qt/shell2/previews165_t.js.
#   python3 previews165_ci.py ./rudolf-webkit
import os, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, shot, px, Checks
BIN = sys.argv[1]
TEST = '<script>' + JS_HEAD + r'''
(function(){const st=()=>({n:document.querySelectorAll('.wsall .wsprev').length,f:[...document.querySelectorAll('.wsall .wsprev')].indexOf(document.activeElement),ws:WS,any:document.querySelectorAll('.wsprev').length});
 window.__stage=0;addEventListener('keyup',e=>{if(e.key=='F9')window.__stage++},true);
 const next=async()=>{const n=window.__stage;await until(()=>window.__stage>n,20000)};
 addEventListener('load',async()=>{try{await until(()=>typeof wsAllOpen=='function'&&typeof ACCTS!='undefined'&&ACCTS.length&&window.IDB&&IDB.db,40000);
  try{svj('bd95setup',1)}catch(e){}const L=document.getElementById('login'),O=document.getElementById('oobe');if(O)O.remove();if(L)L.style.display='none';USER=USER||ACCTS[0];notify=()=>{};wins.slice().forEach(w=>w.close());
  wsGo(1);notepad();wsGo(2);calc();wsAdd(0);wsAdd(0);wsAdd(0);wsGo(1);tbRefresh();await wait(900);
  const bad=[];let six=0;for(const side of ['bottom','top','left','right'])for(const sc of [100,125,150]){S.tb=side;S.scale=sc;applySet();tbRefresh();await wait(350);wsAllOpen();await wait(60);
   const z=sc/100,B=document.getElementById('bar'),k=B.getBoundingClientRect().width/B.offsetWidth,R=e=>{const r=e.getBoundingClientRect();return[r.left,r.top,r.right,r.bottom].map(v=>v*z/k)},b=R(B),C=[...document.querySelectorAll('.wsall .wsprev')].map(R),col=side=='left'||side=='right';six=C.length;
   const okk=C.length==6&&C.every((c,i)=>c[0]>=0&&c[1]>=0&&c[2]<=1280.6&&c[3]<=800.6&&(!i||Math.abs((col?c[1]-C[i-1][3]:c[0]-C[i-1][2])-6*z)<=1.6)&&Math.abs((side=='bottom'?b[1]-c[3]:side=='top'?c[1]-b[3]:side=='left'?c[0]-b[2]:b[0]-c[2])-6*z)<=2.1);if(!okk)bad.push([side,sc,k,b,C]);wsAllEnd()}
  await post('places',{bad:bad.slice(0,2),n:bad.length,six});S.tb='bottom';S.scale=100;applySet();tbRefresh();await wait(400);window.__saw=0;
  await post('up',true);
  await next();await post('tap',st());await next();await post('arrow',st());await next();await post('esc',st());window.__saw=0;await next();await post('held',Object.assign(st(),{saw:window.__saw}));
  await next();await post('super',{menu:document.getElementById('menu').style.display});document.getElementById('menu').style.display='none';await next();await post('super2',{min:wins.filter(o=>o.ws==1&&o.min).length});
  wsSusp[2]={wins:[],before:1,after:1};WSX.pri=[3];WSX.closed=[4];document.body.style.background='#80a0c0';tbRefresh();await wait(300);wsAllOpen();await wait(300);
  const c=[...document.querySelectorAll('.wsall .wsprev')].map(e=>{const r=e.getBoundingClientRect();return[r.left,r.top,r.width,r.height]});await post('look',c);await next();
  lockScreen();await post('lock',Object.assign(st(),{lk:!!document.getElementById('lockov')}));await next();await post('locked',st());await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
setInterval(()=>{if(document.querySelectorAll('.wsall .wsprev').length)window.__saw=1},30);
</script>'''
class Api:
    def __call__(s, a, q): return None
P = Page(TEST, 8658, Api()); RES = P.res; p = P.run(BIN)
xdo = lambda *a: subprocess.run(['xdotool'] + [str(x) for x in a], check=False)
def hold():
    for k in ('Super_L', 'Shift_L', 'w'): xdo('keydown', k)
    time.sleep(1)
    for k in ('w', 'Shift_L', 'Super_L'): xdo('keyup', k)
pic = {}
DO = [('up', lambda: xdo('key', 'super+shift+w')), ('tap', lambda: xdo('key', 'Right')), ('arrow', lambda: xdo('key', 'Escape')), ('esc', hold), ('held', lambda: xdo('key', 'Super_L')), ('super', lambda: xdo('key', 'super+d')), ('look', lambda: pic.update(f=shot('previews165-lite.png'))), ('lock', lambda: xdo('key', 'super+shift+w'))]
end = time.time() + 150; i = 0
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    if i < len(DO) and DO[i][0] in RES: time.sleep(.5); DO[i][1](); time.sleep(.4); xdo('key', 'F9'); i += 1
    time.sleep(.2)
ok = Checks(); g = lambda k: RES.get(k) or {}
ok('1. the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
ok('2. six previews, the taskbar on each side, 100, 125 and 150 %: one row or column beside it, 6 px apart, never cut off', g('places').get('n') == 0 and g('places').get('six') == 6, g('places'))
ok('3. a tap of the real keys Super+Shift+W: open, and they stay, the keyboard on the one shown', g('tap').get('n') == 6 and g('tap').get('f') == 0, g('tap'))
ok('4. the arrow key goes to the next', g('arrow').get('f') == 1, g('arrow'))
ok('5. Escape closes them', g('esc').get('n') == 0 and 'esc' in RES, g('esc'))
ok('6. held for a second: there while held, closed when let go', g('held').get('saw') == 1 and g('held').get('n') == 0, g('held'))
C = RES.get('look') or []; f = pic.get('f'); at = lambda i, dx, dy: px(f, int(C[i][0] + dx), int(C[i][1] + dy)) if f and len(C) == 5 else None
# (its corner opposite its windows)
lit, dark, bar, red = at(4, 198, 12), at(1, 198, 12), at(1, C[1][2] / 2 - 10, C[1][3] / 2) if len(C) == 5 else None, at(2, 60, 1)
ok('7. suspended: its picture at 45 %, the bars white; priority: a red border; a closed workspace has none', bool(lit and dark and bar and red) and lit[:3] == (128, 160, 192) and all(abs(d - l * .45) <= 4 for d, l in zip(dark[:3], lit[:3])) and bar[:3] == (255, 255, 255) and red[:3] == (255, 32, 32), [len(C), lit, dark, bar, red])
ok('8. locked: gone, and the keys do nothing there', g('lock').get('lk') is True and g('lock').get('any') == 0 and g('locked').get('any') == 0 and 'locked' in RES, [g('lock'), g('locked')])
ok('9. the Super key by itself opens the Start menu, and Super+D shows the desktop: the shortcuts with Super never worked on this engine', g('super').get('menu') == 'flex' and g('super2').get('min') == 1, [g('super'), g('super2')])
ok('10. no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
