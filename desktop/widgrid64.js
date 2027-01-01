/* Rudolf OS 1.6.4 (the owner, 2026-12-22: "Widgets should follow the same grid rules that icons do, and be able to be re-sized to
   certain parameters relative to the grid"). The desktop's widgets on the icons' grid (gridInfo: a cell is 84 x 86 at 100 %, the
   icons' size setting scales it):
   - a widget takes whole cells, 8 px less at its right and bottom; it follows the pointer while it is dragged by its header and
     lands in the cell under its corner, or the nearest place where all of it fits (freeCell's order), as an icon does. An icon
     never goes under a widget, nor a widget over an icon: only when no free place is left do icons make way (layIcons moves them
     to the nearest free cells);
   - its corner (.wgr) resizes it a cell at a time, between its kind's least and most (WGS, cells at 100 %; with smaller icons as
     many cells as give the same room). Icons in the way move aside; another widget is not grown over. What it shows grows and
     shrinks with it (wgFit: the kind's own width, bw, at zoom 1);
   - a smaller screen: kept on it, as icons are; its own place and size are kept and come back with the bigger one;
   - bd95widgets:ID holds {t, c, r, w, h, x, y, txt}: the cell, the size in cells, and the place in pixels, which a Rudolf OS
     before 1.6.4 reads. A widget from one of those (no c) goes once to the free place nearest to where it was.
   Native draws the same from the same numbers: rudolf-native.c wg_lay, WGL. */
const WGS={clock:{mn:[2,2],df:[3,2],mx:[5,4],bw:172},cal:{mn:[3,3],df:[3,3],mx:[6,6],bw:196},note:{mn:[2,2],df:[3,2],mx:[8,8],bw:0},
 mon:{mn:[3,2],df:[3,2],mx:[6,4],bw:190},weather:{mn:[3,2],df:[3,2],mx:[6,4],bw:180}};
const WGE=new Map();   /* (each widget's place now, {c,r,w,h} in cells: as kept, or what this screen allows) */
/* the least and most cells of a kind on this grid */
function wgLim(t,g){const K=WGS[t]||WGS.note,a=(n,b,c,m)=>Math.max(1,Math.min(m,Math.ceil(n*b/c-.001)));const mn=[a(K.mn[0],84,g.w,g.nc),a(K.mn[1],86,g.h,g.nr)];
 return{mn,mx:[Math.max(mn[0],a(K.mx[0],84,g.w,g.nc)),Math.max(mn[1],a(K.mx[1],86,g.h,g.nr))]}}
const wgSpan=(e,f)=>{for(let x=e.c;x<e.c+e.w;x++)for(let y=e.r;y<e.r+e.h;y++)if(f(x+','+y))return true;return false};
/* the nearest place to C R where W x H cells are all free, in freeCell's order; null: none */
function freeBlock(c,r,w,h,used,nc,nr){for(let k=0;k<nc+nr;k++)for(let a=-k;a<=k;a++)for(let b=-k;b<=k;b++){if(Math.max(Math.abs(a),Math.abs(b))!=k)continue;
 const x=c+a,y=r+b;if(x>=0&&y>=0&&x+w<=nc&&y+h<=nr&&!wgSpan({c:x,r:y,w,h},s=>used.has(s)))return[x,y]}return null}
/* every widget's cells (but SKIP's) */
function wgCells(skip){const o=[];try{WG.forEach(w=>{const e=w!==skip&&WGE.get(w);if(e)wgSpan(e,s=>{o.push(s)})})}catch(e){}return o}
const wgIcons=()=>{const u=new Set();(IC||[]).forEach(d=>{const p=cells[d.dataset.n];if(p)u.add(p+'')});return u};
const wgCl=(v,a,b)=>Math.max(a,Math.min(b,v));
/* the places on this screen, and each widget drawn there (FORCE: its size too, though unchanged) */
function wgLay(force){let W;try{W=WG}catch(e){return}if(!W.length){WGE.clear();return}const g=gridInfo(),used=new Set();let moved=false;WGE.clear();
 const put=(w,also)=>{const L=wgLim(w.t,g),K=WGS[w.t]||WGS.note,cw=wgCl(+w.w||K.df[0],L.mn[0],L.mx[0]),ch=wgCl(+w.h||K.df[1],L.mn[1],L.mx[1]);
  const c=wgCl(w.c==null?Math.round(((+w.x||0)-8)/g.w):+w.c||0,0,g.nc-cw),r=wgCl(w.c==null?Math.round(((+w.y||0)-8)/g.h):+w.r||0,0,g.nr-ch);
  const f=also&&freeBlock(c,r,cw,ch,new Set([...used,...also]),g.nc,g.nr)||freeBlock(c,r,cw,ch,used,g.nc,g.nr)||[c,r],e={c:f[0],r:f[1],w:cw,h:ch};
  WGE.set(w,e);wgSpan(e,s=>{used.add(s)});return e};
 W.forEach(w=>{if(w.c!=null)put(w)});
 W.forEach(w=>{if(w.c==null){const e=put(w,wgIcons());w.c=e.c;w.r=e.r;w.w=e.w;w.h=e.h;moved=true}});
 DESK.querySelectorAll(':scope > .wgt').forEach(el=>wgShow(el,force));if(moved&&typeof ONEAPP!='undefined'&&!ONEAPP)wgSave()}
function wgShow(el,force){const e=WGE.get(el._wg);if(!e||el._on)return;const g=gridInfo(),W=e.w*g.w-8,H=e.h*g.h-8;el.style.left=8+e.c*g.w+'px';el.style.top=8+e.r*g.h+'px';
 if(force||el._W!=W||el._H!=H){el._W=W;el._H=H;el.style.width=W+'px';el.style.height=H+'px';el.style.setProperty('--wgh',el.querySelector('.wgh').offsetHeight+4+'px');wgFit(el)}}
/* what it shows at the size that fits: as wide as its kind's own width, or as high as there is room; .6 to 3 times */
function wgFit(el){const w=el._wg,i=el.querySelector('.wgi'),K=w&&WGS[w.t];if(!K||!K.bw||!el._W)return;const iw=el._W-24,ih=el._H-12-(parseFloat(el.style.getPropertyValue('--wgh'))||29);
 i.style.zoom=1;i.style.width=K.bw+'px';const n=i.offsetHeight||1,k=Math.round(wgCl(Math.min(iw/K.bw,ih/n),.6,3)*100)/100;i.style.width=iw/k+'px';i.style.zoom=k}
/* as kept: the cells and the size, and the place in pixels (before 1.6.4) */
const wgOut=()=>{const g=gridInfo();return WG.map(w=>{const e=WGE.get(w)||w,K=WGS[w.t]||WGS.note;return{t:w.t,c:w.c??0,r:w.r??0,w:w.w||K.df[0],h:w.h||K.df[1],x:8+(e.c||0)*g.w,y:8+(e.r||0)*g.h,txt:w.txt||''}})};
/* a new one: the free place nearest to the top right corner */
function wgAdd(t){const g=gridInfo(),L=wgLim(t,g),K=WGS[t],w=wgCl(K.df[0],L.mn[0],L.mx[0]),h=wgCl(K.df[1],L.mn[1],L.mx[1]),wg=new Set(wgCells()),c=Math.max(0,g.nc-w),f=freeBlock(c,0,w,h,new Set([...wg,...wgIcons()]),g.nc,g.nr)||freeBlock(c,0,w,h,wg,g.nc,g.nr)||[c,0];
 WG.push({t,c:f[0],r:f[1],w,h,txt:''});wgLay();wgSave();wgDraw()}
/* dragged by its header, resized by its corner */
function wgHold(el,w){const h=el.querySelector('.wgh'),z=el.querySelector('.wgr');let sx,sy,ox,oy,on=0,mv=0,e0;
 h.onpointerdown=e=>{if(e.target.tagName=='BUTTON'||e.button!==0)return;on=1;mv=0;sx=e.clientX;sy=e.clientY;ox=el.offsetLeft;oy=el.offsetTop;h.setPointerCapture(e.pointerId)};
 h.onpointermove=e=>{if(!on)return;const q=dragZ(),dx=(e.clientX-sx)/q,dy=(e.clientY-sy)/q;if(!mv&&Math.hypot(dx,dy)<5)return;mv=1;el._on=1;el.style.zIndex=6;el.style.left=ox+dx+'px';el.style.top=oy+dy+'px'};
 h.onpointerup=h.onpointercancel=()=>{if(!on)return;on=0;el._on=0;el.style.zIndex='';if(!mv)return;const g=gridInfo(),E=WGE.get(w);if(!E)return;
  const c=wgCl(Math.round((el.offsetLeft-8)/g.w),0,g.nc-E.w),r=wgCl(Math.round((el.offsetTop-8)/g.h),0,g.nr-E.h),wg=new Set(wgCells(w)),f=freeBlock(c,r,E.w,E.h,new Set([...wg,...wgIcons()]),g.nc,g.nr)||freeBlock(c,r,E.w,E.h,wg,g.nc,g.nr);
  if(f){w.c=f[0];w.r=f[1]}layIcons();wgSave()};
 z.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();on=0;e0={...WGE.get(w)};sx=e.clientX;sy=e.clientY;z._on=1;z.setPointerCapture(e.pointerId)};
 z.onpointermove=e=>{if(!z._on)return;const g=gridInfo(),L=wgLim(w.t,g),E=WGE.get(w),wg=new Set(wgCells(w));
  const q=dragZ(),W=wgCl(e0.w+Math.round((e.clientX-sx)/q/g.w),L.mn[0],Math.min(L.mx[0],g.nc-E.c)),H=wgCl(e0.h+Math.round((e.clientY-sy)/q/g.h),L.mn[1],Math.min(L.mx[1],g.nr-E.r));
  /* (another widget in the way: the way that is free) */
  for(const[a,b]of[[W,H],[W,E.h],[E.w,H]])if(!wgSpan({c:E.c,r:E.r,w:a,h:b},s=>wg.has(s))){if(a!=E.w||b!=E.h){w.c=E.c;w.r=E.r;w.w=a;w.h=b;layIcons()}break}};
 z.onpointerup=z.onpointercancel=()=>{if(!z._on)return;z._on=0;const E=WGE.get(w);if(E&&(E.w!=e0.w||E.h!=e0.h))wgSave()}}
