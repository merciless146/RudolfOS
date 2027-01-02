# 1.6.5 (docs/plan-1.6.5.md Part 24, item 6): windows as tiles on the Lite desktop: the real desktop page (iso/www) in rudolf-webkit on a virtual
# screen, a real pointer (xdotool): a window to an edge and a corner at each of the taskbar's sides and each display scaling (WebKit measures a zoomed
# page its own way), its old size back, a maximized one, Escape, a taskbar tab's square. Chromium's checks: iso/qt/shell2/tile165_t.js.
#   python3 tile165_ci.py ./rudolf-webkit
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
  await post('up',true);const bad=[],near=(a,b,e)=>Math.abs(a-b)<=(e||1.6);
  /* the desktop without the taskbar; the title bar's middle; a tile's place */
  const area=()=>{const d=R(document.getElementById('desk')),b=R(document.getElementById('bar'));return{l:d.l,t:d.t,r:d.r,b:S.tb=='bottom'?Math.min(d.b,b.t):d.b}};
  const want=(A,z)=>{const mx=(A.l+A.r)/2,my=(A.t+A.b)/2;return{l:z.includes('r')?mx:A.l,r:z.includes('l')?mx:A.r,t:z.includes('b')?my:A.t,b:z.includes('t')?my:A.b}};
  const at=(A,z)=>[z.includes('l')?A.l+2:z.includes('r')?A.r-3:(A.l+A.r)/2,z.includes('t')?A.t+2:z.includes('b')?A.b-3:(A.t+A.b)/2];
  const is=(e,w)=>{const g=R(e);return near(g.l,w.l)&&near(g.t,w.t)&&near(g.r,w.r)&&near(g.b,w.b)};
  for(const side of ['bottom','top','left','right'])for(const sc of [100,125,150]){S.tb=side;S.scale=sc;applySet();fresh();tbRefresh();await wait(350);const A=area();
   for(const z of ['l','tr','b']){const b=R(T[2].el.querySelector('.tb')),[x,y]=at(A,z);await real([['move',b.cx,b.cy],['down'],['move',b.cx+15,b.cy+8],['move',x,y]]);await wait(260);const o=document.querySelector('.tlout'),oo=o&&is(o,want(A,z));if(side=='bottom'&&sc==150&&z=='tr')await real([['shot']]);await real([['up']]);
    const g=R(T[2].el),okk=oo&&(T[2].tile||{}).z==z&&is(T[2].el,want(A,z))&&!document.querySelector('.tlout');if(!okk)bad.push([side,sc,z,oo,T[2].tile&&T[2].tile.z,g,want(A,z)])}}
  await post('sides',{n:bad.length,bad:bad.slice(0,3)});
  S.tb='bottom';S.scale=125;applySet();fresh();tbRefresh();await wait(350);let w0=[T[2].el.offsetWidth,T[2].el.offsetHeight].join(),b=R(T[2].el.querySelector('.tb')),A=area();const size=()=>[T[2].el.offsetWidth,T[2].el.offsetHeight].join();
  await real([['move',b.cx,b.cy],['down'],['move',b.cx+15,b.cy+8],['move',A.l+2,300],['up']]);const t1=T[2].tile&&T[2].tile.z;b=R(T[2].el.querySelector('.tb'));await real([['move',b.cx,b.cy],['down'],['move',b.cx+15,b.cy+12],['move',600,300]]);const c=R(T[2].el.querySelector('.tb')),s1=size();await real([['up']]);await post('back',{t1,same:s1==w0&&size()==w0,under:near(c.cx,600,4)&&near(c.cy,300,4),tile:!!T[2].tile});
  maxToggle(T[2]);await wait(60);b=R(T[2].el.querySelector('.tb'));await real([['move',b.cx,b.cy],['down'],['move',b.cx+15,b.cy+12],['move',600,300]]);const c2=R(T[2].el.querySelector('.tb')),s2=size(),mx=T[2].el.classList.contains('max');await real([['up']]);await post('max',{mx,same:s2==w0,under:near(c2.cx,600,4)&&near(c2.cy,300,4)});
  const at4=()=>{const e=T[2].el.style;return[e.left,e.top,e.width,e.height].join()},css=at4();b=R(T[2].el.querySelector('.tb'));await real([['move',b.cx,b.cy],['down'],['move',b.cx+15,b.cy+8],['move',A.l+2,300]]);await wait(260);const was=!!document.querySelector('.tlout');await real([['key','Escape']]);const gone=!document.querySelector('.tlout');await real([['move',A.r-3,400],['up']]);await post('esc',{was,gone,same:at4()==css,tile:!!T[2].tile});
  let a=R(T[1].tb);await real([['move',a.cx,a.cy],['down'],['move',a.cx,a.cy-60],['move',A.r-3,A.t+2]]);await wait(260);const o=document.querySelector('.tlout'),oo=!!o&&is(o,want(A,'tr'));await real([['up']]);await post('square',{oo,z:T[1].tile&&T[1].tile.z,is:is(T[1].el,want(A,'tr')),clean:clean()});
  await post('done',true)}catch(e){post('error',String(e&&e.stack||e))}})})();
</script>'''
class Api:
    def __call__(s, a, q): return None
P = Page(TEST, 8662, Api()); RES = P.res; p = P.run(BIN)
xdo = lambda *a: subprocess.run(['xdotool'] + [str(x) for x in a], check=False)
def act(a):
    if a[0] == 'move': xdo('mousemove', round(a[1]), round(a[2]))
    elif a[0] == 'down': xdo('mousedown', 1)
    elif a[0] == 'up': xdo('mouseup', 1)
    elif a[0] == 'key': xdo('key', a[1])
    elif a[0] == 'shot': shot('tile165-lite.png')
    time.sleep(.08)
end = time.time() + 300; i = 0
while time.time() < end and 'done' not in RES and 'error' not in RES and p.poll() is None:
    k = 'do%d' % i
    if k in RES:
        for a in RES[k]: act(a)
        time.sleep(.1); xdo('key', 'F9'); i += 1
    time.sleep(.03)
ok = Checks(); g = lambda k: RES.get(k) or {}
ok('1. the desktop is up in WebKit', RES.get('up') is True, RES.get('error') or list(RES))
ok('2. the taskbar on each side, 100, 125 and 150 %: a window dragged by a real pointer to an edge or a corner: the outline, then that half or quarter', g('sides').get('n') == 0, g('sides'))
ok('3. dragged again it has its old size, under the pointer', g('back') == {'t1': 'l', 'same': True, 'under': True, 'tile': False}, g('back'))
ok('4. a maximized window dragged by its title bar: its own size, under the pointer', g('max') == {'mx': False, 'same': True, 'under': True}, g('max'))
ok('5. Escape: the outline gone, the window where it was, the drag over', g('esc') == {'was': True, 'gone': True, 'same': True, 'tile': False}, g('esc'))
ok("6. a taskbar tab's square at a corner: the outline, then that quarter", g('square') == {'oo': True, 'z': 'tr', 'is': True, 'clean': True}, g('square'))
ok('7. no page errors', not P.errors and 'error' not in RES, P.errors or RES.get('error'))
P.stop(); sys.exit(ok.end())
