# 1.6.5 (docs/plan-1.6.5.md Part 24, items 3 to 5): a taskbar tab dragged on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit
# on a virtual screen, a real pointer (xdotool): along the taskbar at each side and display scaling (WebKit measures a zoomed page its own way),
# off it as a square, over the desktop, onto a workspace's button, Escape. Chromium's checks: iso/qt/shell2/tabs165_t.js.
#   python3 tabs165_ci.py ./rudolf-webkit
import os, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE]
from wkpage import Page, JS_HEAD, shot, Checks
BIN = sys.argv[1]
TEST = '<script>' + JS_HEAD + r'''
(function(){window.__stage=0;addEventListener('keyup',e=>{if(e.key=='F9')window.__stage++},true);let N=0;
 /* the real pointer does these, in the screen's pixels: then F9 */
 const real=async a=>{const n=window.__stage;await post('do'+(N++),a);await until(()=>window.__stage>n,20000);await wait(60)};
 const R=e=>{const z=(S.scale||100)/100,B=document.getElementById('bar'),k=B.getBoundingClientRect().width/B.offsetWidth,r=e.getBoundingClientRect();return{l:r.left*z/k,t:r.top*z/k,r:r.right*z/k,b:r.bottom*z/k,cx:(r.left+r.right)/2*z/k,cy:(r.top+r.bottom)/2*z/k}};
 const order=()=>[...document.querySelectorAll('#tasks > button')].filter(b=>b.offsetWidth).map(b=>wins.find(o=>o.tb===b).name).join('');
 const clean=()=>!document.querySelector('.tbsq,.tbdrag,#bar .drag,.tbgone')&&![...document.querySelectorAll('#tasks > button')].some(b=>b.style.transform);
 addEventListener('load',async()=>{try{await until(()=>typeof wsAllOpen=='function'&&typeof ACCTS!='undefined'&&ACCTS.length&&window.IDB&&IDB.db,40000);
  try{svj('bd95setup',1)}catch(e){}const L=document.getElementById('login'),O=document.getElementById('oobe');if(O)O.remove();if(L)L.style.display='none';USER=USER||ACCTS[0];notify=()=>{};S.trs=S.trm='none';S.tablet='off';
  const fresh=()=>{wins.slice().forEach(w=>w.close());wsGo(1);window.T='ABC'.split('').map((t,i)=>{const W=win(t,'▢',360,240);W.name=t;W.el.style.left=100+i*40+'px';W.el.style.top=40+i*30+'px';return W})};
  await post('up',true);const bad=[];
  for(const side of ['bottom','top','left','right'])for(const sc of [100,125,150]){S.tb=side;S.scale=sc;applySet();fresh();tbRefresh();await wait(350);const col=side=='left'||side=='right';
   let a=R(T[0].tb),c=R(T[2].tb);await real([['move',a.cx,a.cy],['down'],['move',a.cx+6,a.cy+6],['move',c.cx+(col?0:8),c.cy+(col?4:0)]]);const d=R(T[0].tb),follow=Math.abs(col?d.cy-c.cy:d.cx-c.cx)<4*sc/100;await real([['up']]);const o=order(),cl=clean();
   a=R(T[1].tb);const x=700,y=250;await real([['move',a.cx,a.cy],['down'],['move',a.cx+(side=='left'?40:side=='right'?-40:0),a.cy+(side=='top'?40:side=='bottom'?-40:0)],['move',x,y]]);const q=document.querySelector('.tbsq'),s=q&&R(q);if(side=='bottom'&&sc==150)await real([['shot']]);await real([['up']]);
   const t=R(T[1].el.querySelector('.tb')),okk=o=='BCA'&&follow&&cl&&s&&Math.abs(s.cx-x)<=2&&Math.abs(s.cy-y)<=2&&Math.abs(t.cx-x)<=3&&Math.abs(t.cy-y)<=3&&clean()&&order()==o;if(!okk)bad.push([side,sc,o,follow,cl,s,t,order()])}
  await post('sides',{n:bad.length,bad:bad.slice(0,3)});
  S.tb='bottom';S.scale=100;applySet();fresh();tbRefresh();await wait(350);let a=R(T[0].tb);const at=()=>{const e=T[0].el.style;return[e.left,e.top,e.width,e.height,e.display].join()},css=at();await real([['move',a.cx,a.cy],['down'],['move',a.cx+10,a.cy],['move',600,300]]);const was=!!document.querySelector('.tbsq');await real([['key','Escape']]);const c1=clean();await real([['up']]);await post('esc',{was,c1,o:order(),same:at()==css,act:T[0].el.classList.contains('act')});
  const b=R(document.querySelector('#wsw > button[data-ws="2"]'));await real([['move',a.cx,a.cy],['down'],['move',a.cx+10,a.cy],['move',b.cx,b.cy]]);const pv=!!document.querySelector('.wsprev');await real([['up']]);await post('ws',{pv,ws:T[0].ws,min:!!T[0].min,o:order(),WS});
  await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
</script>'''
class Api:
    def __call__(s, a, q): return None
P = Page(TEST, 8659, Api()); RES = P.res; p = P.run(BIN)
xdo = lambda *a: subprocess.run(['xdotool'] + [str(x) for x in a], check=False)
def act(a):
    if a[0] == 'move': xdo('mousemove', round(a[1]), round(a[2]))
    elif a[0] == 'down': xdo('mousedown', 1)
    elif a[0] == 'up': xdo('mouseup', 1)
    elif a[0] == 'key': xdo('key', a[1])
    elif a[0] == 'shot': shot('tabs165-lite.png')
    time.sleep(.08)
end = time.time() + 200; i = 0
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    k = 'do%d' % i
    if k in RES:
        for a in RES[k]: act(a)
        time.sleep(.1); xdo('key', 'F9'); i += 1
    time.sleep(.03)
ok = Checks(); g = lambda k: RES.get(k) or {}
ok('1. the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or list(RES))
ok('2. the taskbar on each side, 100, 125 and 150 %: a tab goes with the real pointer and takes its place; off the taskbar it is a square under it; let go over the desktop, its window is there', g('sides').get('n') == 0, g('sides'))
ok('3. Escape puts it back; letting go is no click', g('esc') == {'was': True, 'c1': True, 'o': 'ABC', 'same': True, 'act': False}, g('esc'))
ok("4. on a workspace's button: its preview opens; the window goes there, open", g('ws') == {'pv': True, 'ws': 2, 'min': False, 'o': 'BC', 'WS': 1}, g('ws'))
ok('5. no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
