# 1.6.4 (the owner, 2026-12-22: the widgets on the icons' grid, resized by whole cells): desktop/widgrid64.js on the Lite desktop: the
# real page (iso/www) in rudolf-webkit on a virtual screen, used with the real mouse (xdotool): dragged onto the icons, resized by its
# corner to its most and its least; and each kind at its least, as added and at its most, all of it shown (WebKit's own zoom).
#   python3 widgrid164_ci.py ./rudolf-webkit     (DISPLAY set, 1280x800; xdotool)
import os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wkpage import Page, JS_HEAD, shot, Checks
BIN = sys.argv[1]
TEST = '<script>' + JS_HEAD + r'''
const look=()=>{const g=gridInfo(),D=DESK.getBoundingClientRect();const W=[...DESK.querySelectorAll(':scope>.wgt')].map(e=>{const r=e.getBoundingClientRect();return{t:e._wg.t,X:r.left,Y:r.top,W:r.width,H:r.height,c:(r.left-D.left-8)/g.w,r:(r.top-D.top-8)/g.h,w:(r.width+8)/g.w,h:(r.height+8)/g.h}});
 const I=IC.map(d=>[(d.offsetLeft-8)/g.w,(d.offsetTop-8)/g.h]),used={};let over=0;const add=k=>{if(used[k])over++;used[k]=1};
 W.forEach(w=>{for(let x=0;x<Math.round(w.w);x++)for(let y=0;y<Math.round(w.h);y++)add(Math.round(w.c+x)+','+Math.round(w.r+y))});I.forEach(i=>add(i.join(',')));
 return{W,I:I.map(String),over,on:W.every(w=>[w.c,w.r,w.w,w.h].every(v=>Math.abs(v-Math.round(v))<.01)),kept:JSON.parse(localStorage.getItem(WGK())||'[]')}};
addEventListener('load',async()=>{try{await until(()=>typeof wgLay=='function'&&typeof deskApply=='function'&&window.IDB&&IDB.db,40000);
 try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
 ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin',id:'uA'});saveUser();localStorage.setItem('bd95widgets:uA',JSON.stringify([{t:'clock',x:700,y:200,txt:''}]));
 USER=ACCTS[0];await userLogin(USER,'a1');await wait(2000);
 const cut=[];for(const t of['clock','cal','note','mon','weather'])for(const s of['mn','df','mx']){const K=WGS[t];WG=[{t,c:4,r:0,w:K[s][0],h:K[s][1],txt:'A note'}];wgDraw();await wait(150);
  const e=DESK.querySelector('.wgt'),B=e.querySelector('.wgb').getBoundingClientRect(),r=e.querySelector('.wgi').getBoundingClientRect();if(r.height>B.height+1.5||r.width>B.width+1.5||r.height<8)cut.push([t,s,B.width,B.height,r.width,r.height])}
 await post('cut',cut);WG=[{t:'cal',c:9,r:4,w:5,h:4},{t:'clock',x:700,y:200,txt:''}];wgDraw();await wait(300);let n=0;setInterval(()=>post('look',Object.assign(look(),{n:++n})),250);await post('up',true)}catch(e){post('error',String(e&&e.stack||e))}});</script>'''
P = Page(TEST, 8798, None); RES = P.res; p = P.run(BIN)
end = time.time() + 90
while time.time() < end and 'look' not in RES and 'error' not in RES and p.poll() is None: time.sleep(.3)
ok = Checks(); ok('the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or RES)
if 'look' not in RES: P.stop(); sys.exit(1)
def now():
    n = RES['look']['n']; t = time.time() + 10
    while RES['look']['n'] < n + 2 and time.time() < t: time.sleep(.1)
    return RES['look']
def x(*a): subprocess.run(['xdotool'] + [str(int(round(v))) if not isinstance(v, str) else v for v in a])
def drag(a, b):
    x('mousemove', *a); x('mousedown', '1'); time.sleep(.1)
    for k in range(1, 9): x('mousemove', a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8); time.sleep(.05)
    time.sleep(.2); x('mouseup', '1'); time.sleep(.4)
whole = lambda L: L['on'] and not L['over']
ok('every kind at its least, as added and at its most: all of it shown', RES.get('cut') == [], RES.get('cut'))
L = now(); C = L['W'][1]; shot('widgrid164-lite-1.png')
ok('a widget from before 1.6.4 moved to the grid', whole(L) and L['kept'][1]['c'] == round(C['c']), L)
drag((C['X'] + 60, C['Y'] + 12), (90, 40)); M = now(); D = M['W'][1]
ok('dragged onto the icons: beside them, the icons where they were, saved', whole(M) and M['I'] == L['I'] and D['c'] < C['c'] and M['kept'][1]['c'] == round(D['c']), M)
drag((D['X'] + D['W'] - 5, D['Y'] + D['H'] - 5), (D['X'] + D['W'] + 80, D['Y'] + D['H'] + 70)); N = now(); E = N['W'][1]
ok('its corner dragged: a cell more each way (3 x 2 to 4 x 3), saved', whole(N) and (round(E['w']), round(E['h'])) == (4, 3) and N['kept'][1]['w'] == 4, N)
shot('widgrid164-lite-2.png')
drag((E['X'] + E['W'] - 5, E['Y'] + E['H'] - 5), (1270, 740)); N = now(); E = N['W'][1]
ok('...no bigger than its most (5 x 4)', whole(N) and (round(E['w']), round(E['h'])) == (5, 4), N)
drag((E['X'] + E['W'] - 5, E['Y'] + E['H'] - 5), (E['X'] + 20, E['Y'] + 20)); N = now(); E = N['W'][1]
ok('...no smaller than its least (2 x 2)', whole(N) and (round(E['w']), round(E['h'])) == (2, 2), N)
ok('no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
