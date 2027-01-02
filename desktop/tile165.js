/* ===== Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 24, item 6; the owner's handwritten notes, 2026-12-30): windows as tiles =====
   A window dragged by its title bar, or a taskbar tab's square (tabdrag165.js), let go at an edge of the screen fills the half along that edge; at a
   corner, that quarter. ws163.js's drag (WSD) says where the pointer is and when it is let go; the place is the pointer's, never the window's.
   - The edge: the last 8 px of the desktop without its taskbar; a corner: within 80 px of the edge's end. Workspaces' buttons and previews come first.
   - An outline shows the place once the pointer has been there for 0.15 s. Where two monitors meet, 0.4 s, and nothing is a tile before the outline is
     there, so a window can be dragged across; at the screen's own edge letting go is enough.
   - W.tile {z: l r t b tl tr bl br, pre: the size and place of before, css: what was set}. Halves and quarters meet on a whole pixel of the screen at every
     scaling. Laid out again when the desktop's size, its scaling, the taskbar or the monitor changes (tilesFit). Maximized and restored, it is the tile again.
   - Dragged by its title bar a tile, and a maximized window, gets its own size back under the pointer. Escape makes it what it was. Its edges pulled:
     an ordinary window of that size (tileFree).
   - Off with "Tile windows at the screen's edges" unticked (S.tiles), in tablet mode and in a page that is one app's window. */
const TILE={z:'',k:0,on:0,inn:0,t:0,el:null,was:null,dead:0};
const TILE_EDGE=8,TILE_CORNER=80,TILE_MS=150,TILE_MS2=400;   /* (px of the page; ms) */
const TILE_NAMES={l:'left half',r:'right half',t:'top half',b:'bottom half',tl:'top left quarter',tr:'top right quarter',bl:'bottom left quarter',br:'bottom right quarter'};
Object.assign(DEFS.disp,{tiles:DEFS.disp.tiles??true});if(!DKEYS.includes('tiles'))DKEYS.push('tiles');if(S.tiles===undefined)S.tiles=true;if(SC&&SC.tiles===undefined)SC.tiles=S.tiles;
const tileFixed=()=>document.documentElement.classList.contains('tablet')||document.documentElement.classList.contains('oneapp');
/* (a game or a window in full screen is no tile) */
const tileCan=W=>!!W&&wins.includes(W)&&!tileFixed()&&!/\b(xffull|rudolf-fs|emubl)\b/.test(W.el.className);
/* monitor K's desktop without the taskbar: where it is (ox, oy: where a window at left 0, top 0 is there), in the page's units */
function tileArea(k){const D=$('#desk'),B=$('#bar'),r=wsRect(D),side=S.tb||'bottom',b=MON_ON&&k>0?monBox(k):{x:0,y:0};
 /* (#desk goes a few px under a taskbar at the bottom) */
 const q=B&&B.offsetWidth?wsRect(B):null,under=q&&side=='bottom'?Math.max(0,Math.min(40,r.bottom-q.top)):0,d=MON_ON&&k>0?monDesk(k):{w:r.width,h:r.height};
 return{x:r.left+b.x,y:r.top+b.y,w:d.w,h:d.h-under}}
/* the place Z of it, in a window's own left and top; its edges and the middle on whole pixels of the screen */
function tileRect(z,k){const A=tileArea(k),u=(devicePixelRatio||1)*wsPx(),R=v=>Math.round(v*u),x0=R(A.x),x2=R(A.x+A.w),y0=R(A.y),y2=R(A.y+A.h),xm=Math.round((x0+x2)/2),ym=Math.round((y0+y2)/2);
 const l=z.includes('r')?xm:x0,r=z.includes('l')?xm:x2,t=z.includes('b')?ym:y0,b=z.includes('t')?ym:y2;return{x:l/u-A.x,y:t/u-A.y,w:(r-l)/u,h:(b-t)/u,ax:A.x,ay:A.y}}
const tileMonOf=W=>Math.max(0,MON_ON?monOfWs(W.ws):0);
/* W put in its place (a maximized one when it is restored) */
function tileFit(W){const T=W.tile,el=W.el;if(!T||el.classList.contains('max')||tileFixed())return;const R=tileRect(T.z,tileMonOf(W));if(!(R.w>0&&R.h>0))return;
 const c=getComputedStyle(el),n=a=>parseFloat(c[a])||0,bb=c.boxSizing=='border-box',f=v=>Math.round(v*1000)/1000+'px';
 const s=[f(R.x),f(R.y),f(R.w-(bb?0:n('borderLeftWidth')+n('borderRightWidth'))),f(R.h-(bb?0:n('borderTopWidth')+n('borderBottomWidth')))];
 if(T.css==s.join()&&el.style.width==T.at[2]&&el.style.left==T.at[0]&&el.style.top==T.at[1]&&el.style.height==T.at[3])return;
 [el.style.left,el.style.top,el.style.width,el.style.height]=s;T.css=s.join();T.at=tileNow(W)}
const tileNow=W=>{const s=W.el.style;return[s.left,s.top,s.width,s.height]};
const tilePut=(W,a)=>{const s=W.el.style;[s.left,s.top,s.width,s.height]=a};
const tilesAny=()=>wins.some(W=>W.tile);
function tilesFit(){for(const W of wins)if(W.tile)tileFit(W)}
/* an ordinary window of the size it has */
function tileFree(W){if(W&&W.tile){W.tile=null;W.el.classList.remove('tiled')}}
/* its size and place of before, its title bar within reach */
function tileBack(W){const T=W&&W.tile;if(!T)return;tileFree(W);if(typeof lpStop=='function')lpStop(W.el);tilePut(W,T.pre);
 const d=wsDeskSize(W.ws),l=parseFloat(T.pre[0])||0,t=parseFloat(T.pre[1])||0,w=parseFloat(T.pre[2])||200;W.el.style.left=Math.max(60-w,Math.min(l,d.w-60))+'px';W.el.style.top=Math.max(0,Math.min(t,d.h-40))+'px'}
/* W at Z of monitor K; PRE: the size and place it goes back to */
function tileSet(W,z,k,pre){if(!tileCan(W))return;const el=W.el;
 if(MON_ON&&MONS[k]&&MONS[k].ws!=W.ws)wsMove(W,MONS[k].ws);
 if(el.classList.contains('max'))maxToggle(W);if(typeof lpStop=='function')lpStop(el);
 if(!pre)pre=W.tile?W.tile.pre:tileNow(W);W.tile={z,pre,css:'',at:[]};el.classList.add('tiled');W.focus();tileFit(W)}
/* ---- a window that fills its place, dragged by its title bar (base_v24.html's win, once the pointer has gone 8 px from PX, PY) */
const tileMay=W=>tileCan(W)&&(W.el.classList.contains('max')||!!W.tile);
function tileLoose(W,px,py,e){const el=W.el,k=wsPx(),r=wsRect(el),max=el.classList.contains('max'),fx=Math.max(0,Math.min(1,(px/k-r.left)/(r.width||1))),dy=py/k-r.top;
 TILE.was={W,max,tile:W.tile?{z:W.tile.z,pre:W.tile.pre}:null,norm:null};
 if(max)maxToggle(W);if(typeof lpStop=='function')lpStop(el);const n=W.tile?W.tile.pre:tileNow(W);tileFree(W);tilePut(W,['0px','0px',n[2],n[3]]);TILE.was.norm=n;
 const o=wsRect(el);el.style.left=e.clientX/k-o.left-fx*o.width+'px';el.style.top=Math.max(0,e.clientY/k-o.top-dy)+'px'}
/* Escape: what it was; the drag is over */
function tileEsc(d){tileHide();TILE.dead=1;const w=TILE.was;TILE.was=null;try{d.W.el.querySelector('.tb').releasePointerCapture(d.id)}catch(e){}
 if(!w||w.W!==d.W||!wins.includes(w.W))return;const W=w.W;tilePut(W,w.norm);if(w.tile){W.tile={...w.tile,css:'',at:[]};W.el.classList.add('tiled');tileFit(W)}
 if(w.max){maxToggle(W);if(typeof lpStop=='function')lpStop(W.el)}}
/* ---- where the pointer is: '' or the place, its monitor, and whether another monitor lies beyond that edge */
function tileAt(e){const q=wsPx(),x=e.clientX/q,y=e.clientY/q;let k=0;
 if(MON_ON){const o=wsRect(document.body);k=MONS.findIndex((m,i)=>{const b=monBox(i);return x-o.left>=b.x&&x-o.left<b.x+b.w&&y-o.top>=b.y&&y-o.top<b.y+b.h});if(k<0)return null}
 const A=tileArea(k),l=x-A.x,r=A.x+A.w-x,t=y-A.y,b=A.y+A.h-y,E=TILE_EDGE,C=TILE_CORNER;if(l<-3||r<-3||t<-3||b<-3)return null;   /* (3: what #desk leaves between itself and the taskbar) */
 const L=l<E,Rr=r<=E,T=t<E,B=b<=E;if(!(L||Rr||T||B))return null;
 const z=(T?'t':B?'b':t<C?'t':b<C?'b':'')+(L?'l':Rr?'r':l<C?'l':r<C?'r':'');let inn=0;
 if(MON_ON){const o=wsRect(document.body),m=monBox(k),X=x-o.left,Y=y-o.top,at=(a,c)=>MONS.some((_,i)=>{const n=monBox(i);return i!=k&&a>=n.x&&a<n.x+n.w&&c>=n.y&&c<n.y+n.h});
  inn=L&&at(m.x-2,Y)||Rr&&at(m.x+m.w+2,Y)||T&&at(X,m.y-2)||B&&at(X,m.y+m.h+2)?1:0}
 return{z,k,inn}}
function tileHide(){clearTimeout(TILE.t);TILE.t=0;TILE.z='';TILE.on=0;if(TILE.el){TILE.el.remove();TILE.el=null}}
function tileShow(W){const R=tileRect(TILE.z,TILE.k);let o=TILE.el;if(!o){o=TILE.el=document.createElement('div');o.className='tlout';o.setAttribute('aria-hidden','true')}
 /* over every other window, under the one dragged (a square lies over all of it) */
 const own=W&&!TBD.sq?W.el:null,D=$('#desk');if(own)own.before(o);else D.appendChild(o);o.style.zIndex=own?getComputedStyle(own).zIndex:99990;
 const A0=MON_ON?tileArea(0):{x:R.ax,y:R.ay};o.style.left=R.x+R.ax-A0.x+'px';o.style.top=R.y+R.ay-A0.y+'px';o.style.width=R.w+'px';o.style.height=R.h+'px';o.dataset.z=TILE.z;TILE.on=1}
/* each move of a drag of W; OFF: it is over a workspace's button or preview, or still a tab on the taskbar */
function tileMove(e,W,off){if(TILE.dead||S.tiles===false||!tileCan(W))return;const a=off?null:tileAt(e);if(!a){if(TILE.z)tileHide();return}
 if(a.z==TILE.z&&a.k==TILE.k&&a.inn==TILE.inn)return;const had=TILE.on&&!a.inn&&a.k==TILE.k;if(!had)tileHide();
 clearTimeout(TILE.t);Object.assign(TILE,{z:a.z,k:a.k,inn:a.inn});if(had){tileShow(W);return}
 TILE.t=setTimeout(()=>{if(TILE.z&&!TILE.dead)tileShow(W)},a.inn?TILE_MS2:TILE_MS)}
/* let go at e: the place, or null */
function tileTake(e,W){const a=TILE.dead||S.tiles===false||!tileCan(W)?null:tileAt(e),on=TILE.on&&a&&a.z==TILE.z&&a.k==TILE.k;tileHide();return a&&(on||!a.inn)?a:null}
/* let go: W (its place at the press X0, Y0) becomes a tile there. False: it is not at an edge */
function tileDrop(e,W,x0,y0){const a=tileTake(e,W),w=TILE.was;TILE.was=null;if(!a)return false;const n=tileNow(W);tileSet(W,a.z,a.k,w&&w.W===W&&w.norm?w.norm:[x0,y0,n[2],n[3]]);return true}
/* nothing of it is left, and letting go does nothing (the lock screen, the screen saver, signing out) */
function tileGone(){tileHide();TILE.dead=1}
addEventListener('pointerdown',()=>{tileHide();TILE.was=null;TILE.dead=0},true);
document.addEventListener('pointercancel',()=>tileHide(),true);
/* ---- each window (shell25.js's win): restored from maximized it is the tile again, as the desktop is now */
function tileHook(W){const mx=W.el.querySelector('.mx');if(!mx)return;const o=mx.onclick;mx.onclick=function(){const r=o&&o.apply(this,arguments);if(W.tile)tileFit(W);return r}}
/* laid out again: the desktop's size, its scaling, the taskbar, another monitor or workspace */
new ResizeObserver(()=>{if(tilesAny())tilesFit()}).observe($('#desk'));
tbRefreshNow=__after(tbRefreshNow,function(){if(tilesAny())tilesFit()},'tile165.js');
{const st=document.createElement('style');st.id='tile165';st.textContent=`
.tlout{position:absolute;box-sizing:border-box;border:2px solid var(--ac,#2563eb);border-radius:8px;background:color-mix(in srgb,var(--ac,#2563eb) 26%,transparent);box-shadow:inset 0 0 0 1px #fff9}`;document.head.appendChild(st)}
