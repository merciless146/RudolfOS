/* ===== Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 24, items 3, 4 and 5; the owner's handwritten notes, 2026-12-30): a taskbar tab, dragged =====
   All of a tab's dragging is here; ws163.js's drag (WSD) gives it the press, each move, the end and Escape, and finds the workspace's button or
   preview under the pointer, as for a window or an icon.
   - Along the taskbar, whichever side it is on: the tab goes with the pointer and the others make room. Its place changes only when it is let
     go there: on its way to somewhere else nothing has changed places.
   - 12 px past the taskbar's edge it is a square with the app's icon under the pointer (and how many windows, for a tab of several); its place
     closes. Back over the taskbar it is a tab again. Not in tablet mode, where a window has no other size than the screen's.
   - Let go: on a workspace's button or preview, its windows go there (ws163.js wsDrop); on another monitor's taskbar, into the workspace shown
     there, at that place; anywhere else, its window opens there at its normal size, the title bar under the pointer, whole on the screen.
   - Escape, the lock screen, the screen saver or signing out: the tab is back where it was.
   While it is dragged the tabs are only drawn elsewhere (transform), never moved in the page: a taskbar drawn again meanwhile loses nothing. */
const TBD={on:0,b:null,W:null,L:[],strip:null,bar:null,m:[],i:-1,j:-1,gap:3,ps:0,pe:0,grab:0,sq:null,key:'',sup:0,out:0};
const TAB_OFF=12;   /* px past the taskbar's edge */
const tabCol=()=>S.tb=='left'||S.tb=='right';
const tabRow=T=>[...T.children].filter(b=>b.tagName=='BUTTON'&&b.style.display!='none'&&b.offsetWidth);
/* the press: which tab, and the windows it stands for */
function tabTake(b,e){tabEnd();const W=b.__o||wins.find(o=>o.tb===b)||null,k=wsPx(),r=wsRect(b),col=tabCol();
 Object.assign(TBD,{b,W,L:!W?[]:b.classList.contains('grp')&&W.app?[W,...wins.filter(o=>o!==W&&o.app==W.app&&o.ws==W.ws)]:[W],strip:b.parentNode,bar:b.closest('#bar,.mbar'),grab:col?e.clientY/k-r.top:e.clientX/k-r.left,key:''});return W}
/* where each tab of its taskbar is, in the page's units along the taskbar (not where it is drawn now); again when one came or went */
function tabMeasure(){const T=TBD.strip,col=tabCol(),B=tabRow(T),key=B.map(b=>col?b.offsetTop+':'+b.offsetHeight:b.offsetLeft+':'+b.offsetWidth).join()+'|'+col;if(key==TBD.key)return;
 TBD.m.forEach(x=>{x.b.style.transform=''});TBD.key=key;const o=b=>b.offsetParent===T?0:col?T.offsetTop:T.offsetLeft;
 TBD.m=B.map(b=>({b,at:(col?b.offsetTop:b.offsetLeft)-o(b),w:col?b.offsetHeight:b.offsetWidth}));TBD.i=TBD.m.findIndex(x=>x.b===TBD.b);const a=TBD.m[0],c=TBD.m[1];TBD.gap=a&&c?c.at-a.at-a.w:3}
/* the place among M's tabs for a pointer at P (the one dragged, I, is not counted): past the middle of one, it is after it */
const tabPlaceAt=(m,i,p)=>m.reduce((n,x,k)=>n+(k!=i&&(k<i?p>=x.at+x.w/2:p>x.at+x.w/2)?1:0),0);
/* how far along the strip T the pointer is (what is scrolled out of sight counted) */
function tabAlong(T,x,y){const r=wsRect(T);return tabCol()?y-r.top+T.scrollTop:x-r.left+T.scrollLeft}
/* drawn: the others' room, the tab itself (HOME: in its own place, GONE: no place at all, else at POS with room at J) */
function tabDraw(how,j,pos){const col=tabCol(),{m,i,gap}=TBD,d=m[i]?m[i].w+gap:0;
 m.forEach((x,k)=>{let v=0;if(how=='gone'){if(k>i)v=-d}else if(how=='row'){if(k<i&&k>=j)v=d;else if(k>i&&k<=j)v=-d;else if(k==i)v=pos-x.at}v=Math.round(v*100)/100;const t=v?col?`translateY(${v}px)`:`translateX(${v}px)`:'';if(x.b.style.transform!=t)x.b.style.transform=t});
 TBD.b.classList.toggle('tbgone',how=='gone')}
/* each move of the pointer; TO: a workspace's button or preview is under it. False: the tab is no more (its window closed) */
function tabMove(e,to){const T=TBD.strip;if(!T)return false;const k=wsPx(),x=e.clientX/k,y=e.clientY/k,col=tabCol();
 if(!TBD.b.isConnected||TBD.W&&!wins.includes(TBD.W)||TBD.b.style.display=='none'){tabEnd();return false}
 if(!TBD.on){TBD.on=1;TBD.b.classList.add('drag');T.classList.add('tbdrag')}
 tabMeasure();const R=wsRect(TBD.bar),off=Math.max(R.left-x,x-R.right,R.top-y,y-R.bottom);TBD.out=off>(TBD.out?0:TAB_OFF)?1:0;
 if(TBD.out&&TBD.W&&!document.documentElement.classList.contains('tablet')){tabSquare(x,y);tabDraw('gone');TBD.j=-1;return true}
 tabSquare();TBD.j=-1;if(to||TBD.out){tabDraw('home');return true}
 /* (a taskbar at a side with more tabs than fit: near its end they scroll) */
 if(col&&T.scrollHeight>T.clientHeight+1){const r=wsRect(T);if(y<r.top+14)T.scrollTop-=10;else if(y>r.bottom-14)T.scrollTop+=10}
 const p=tabAlong(T,x,y),m=TBD.m,i=TBD.i,z=m[m.length-1],a=m[0].at,w=m[i].w;TBD.j=tabPlaceAt(m,i,p);tabDraw('row',TBD.j,Math.max(a,Math.min(z.at+z.w-w,p-TBD.grab)));return true}
/* the square under the pointer (none without a place) */
function tabSquare(x,y){if(x===undefined){if(TBD.sq){TBD.sq.remove();TBD.sq=null}return}
 let q=TBD.sq;if(!q){q=TBD.sq=document.createElement('div');q.className='tbsq';q.setAttribute('aria-hidden','true');const B=TBD.bar,s=Math.max(32,Math.min(64,tabCol()?TBD.b.offsetHeight+8:B.offsetHeight));q.style.width=q.style.height=s+'px';q.__s=s;
  const im=TBD.b.querySelector('img,svg');if(im){const c=im.cloneNode(true);c.removeAttribute('id');q.appendChild(c)}else{const t=document.createElement('span');t.textContent=tabIc((TBD.b.querySelector('.lxti')||TBD.b).textContent);q.appendChild(t)}
  if(TBD.L.length>1){const n=document.createElement('b');n.textContent=TBD.L.length;q.appendChild(n)}document.body.appendChild(q)}
 /* (with several monitors the page's body is the main one's place) */
 const o=MON_ON?wsRect(document.body):{left:0,top:0};q.style.left=Math.round(x-o.left-q.__s/2)+'px';q.style.top=Math.round(y-o.top-q.__s/2)+'px'}
/* nothing is dragged any more: every tab drawn in its place */
function tabEnd(){if(!TBD.strip)return;const was=TBD.on;tabSquare();TBD.m.forEach(x=>{x.b.style.transform=''});TBD.b.classList.remove('drag','tbgone');TBD.strip.classList.remove('tbdrag');
 Object.assign(TBD,{on:0,b:null,W:null,L:[],strip:null,bar:null,m:[],i:-1,j:-1,key:'',out:0});if(was||MON_ON)tbRefresh()}
/* let go at e, not on a workspace's button or preview */
function tabLet(e){const k=wsPx(),x=e.clientX/k,y=e.clientY/k,{W,L,i,j,m,sq,b}=TBD,own=TBD.bar,nodes=W?L.map(o=>o.tb):[b],rest=m.filter((_,q)=>q!=i).map(q=>q.b);tabEnd();
 if(!sq){if(j>=0&&j!=i)tabPut(nodes,rest,j);return}
 const other=[...document.querySelectorAll('#bar,.mbar')].find(q=>{const r=wsRect(q);return q!==own&&r.width&&x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom});
 if(other){const T=other.querySelector('#tasks,[id^=mtasks]'),B=tabRow(T),col=tabCol(),o=q=>q.offsetParent===T?0:col?T.offsetTop:T.offsetLeft,to=tabPlaceAt(B.map(q=>({at:(col?q.offsetTop:q.offsetLeft)-o(q),w:col?q.offsetHeight:q.offsetWidth})),-1,tabAlong(T,x,y)),n=MONS[wsBarK(other)].ws;
  L.forEach(w=>wsMove(w,n));tabPut(nodes,B,to);return}
 const V=MRU.find(o=>L.includes(o))||W,at=tileTake(e,V);if(at)tileSet(V,at.z,at.k);else tabLand(V,x,y)}   /* (at an edge or a corner: tile165.js) */
/* NODES put at place J among the tabs REST (another monitor's taskbar follows the main one's order: mon61.js) */
function tabPut(nodes,rest,j){const at=b=>b&&(b.__o?b.__o.tb:b),next=at(rest[j]),prev=at(rest[j-1]);if(next)next.before(...nodes);else if(prev)prev.after(...nodes);tbRefresh()}
/* W opens at x, y at its normal size, its title bar under the pointer, whole on the screen; on another monitor, in the workspace shown there.
   (of a tab of several windows: the one used last) */
function tabLand(W,x,y){if(!W||!wins.includes(W))return;const el=W.el;
 if(MON_ON){const k=MONS.findIndex((m,k)=>{const b=monBox(k),o=wsRect(document.body);return x-o.left>=b.x&&x-o.left<b.x+b.w&&y-o.top>=b.y&&y-o.top<b.y+b.h});if(k>=0&&MONS[k].ws!=W.ws)wsMove(W,MONS[k].ws)}
 if(el.classList.contains('max'))maxToggle(W);tileBack(W);if(typeof lpStop=='function')lpStop(el);
 el.style.display='flex';const d=wsDeskSize(W.ws);if(el.offsetWidth>d.w-8)el.style.width=Math.max(200,d.w-8)+'px';if(el.offsetHeight>d.h-8)el.style.height=Math.max(120,d.h-8)+'px';
 el.style.left=el.style.top='0px';const r=wsRect(el),w=el.offsetWidth,h=el.offsetHeight,t=el.querySelector('.tb'),th=t?t.offsetTop+t.offsetHeight/2:16;
 el.style.left=Math.round(Math.max(0,Math.min(d.w-w,x-r.left-w/2)))+'px';el.style.top=Math.round(Math.max(0,Math.min(d.h-h,y-r.top-th)))+'px';W.focus()}
/* the click that ends a drag is none */
addEventListener('click',e=>{if(TBD.sup&&performance.now()-TBD.sup<50&&e.detail){e.stopImmediatePropagation();e.preventDefault()}TBD.sup=0},true);
/* (a finger drags a tab too; where a taskbar at a side has more tabs than fit, a finger along it still scrolls them) */
tbRefreshNow=__after(tbRefreshNow,function(){document.querySelectorAll('#tasks,.mbar [id^=mtasks]').forEach(T=>T.classList.toggle('tbmore',tabCol()&&T.scrollHeight>T.clientHeight+1))},'tabdrag165.js');
{const st=document.createElement('style');st.id='tabdrag165';st.textContent=`
#tasks button{touch-action:none}#tasks.tbmore button{touch-action:pan-y}
#tasks button.drag{position:relative;z-index:2}#tasks button.tbgone{visibility:hidden}
.tbsq{position:fixed;z-index:1000003;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border-radius:8px;background:#1f2937;color:#e5e7eb;border:1px solid var(--ac,#2563eb);box-shadow:0 6px 18px #0008;cursor:grabbing;font-size:22px;line-height:1;user-select:none}
.tbsq img,.tbsq svg{width:60%;height:60%;object-fit:contain}
.tbsq b{position:absolute;right:2px;top:2px;min-width:15px;box-sizing:border-box;padding:0 4px;border-radius:8px;background:var(--ac,#2563eb);color:#fff;font:600 10px/15px system-ui,sans-serif;text-align:center}`;document.head.appendChild(st)}
