/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 6 b): the size of File Explorer's icons and thumbnails.
   - A slider at the right of the status line, in those two views only; Ctrl+wheel, Ctrl+plus, Ctrl+minus, and Ctrl+0 for the size as it was before there
     was a choice. One size for both views, kept for the account (bd95xico:<id>: percent), in every window of File Explorer at once.
   - The list stays where it is looked at while the size changes. Nothing is drawn anew for it: the size is a number the page's own styles read.
   - A thumbnail is the picture read once and kept at the size it is shown at (XZ_MAX pixels of them at most, the longest unused let go first), not the whole
     picture for every one of them; made when it comes into view, two at a time. One smaller than its place is shown as large as it is, not blown up.
   xzKit(W, A) -> what files25.js calls. Tests: iso/qt/shell2/xgroup165_t.js (with item 6 a's), iso/qt/webkit/xgroup165_ci.py, iso/qt/native/xgroup165_t.js. */
`Icon size|Tamaño de los iconos|Tamanho dos ícones|Taille des icônes|Symbolgröße|Размер значков|图标大小|アイコンのサイズ|아이콘 크기
Icon size (Ctrl+wheel, Ctrl+plus, Ctrl+minus; Ctrl+0: the usual size)|Tamaño de los iconos (Ctrl+rueda, Ctrl+más, Ctrl+menos; Ctrl+0: el tamaño habitual)|Tamanho dos ícones (Ctrl+roda, Ctrl+mais, Ctrl+menos; Ctrl+0: o tamanho habitual)|Taille des icônes (Ctrl+molette, Ctrl+plus, Ctrl+moins ; Ctrl+0 : taille habituelle)|Symbolgröße (Strg+Mausrad, Strg+Plus, Strg+Minus; Strg+0: übliche Größe)|Размер значков (Ctrl+колесо, Ctrl+плюс, Ctrl+минус; Ctrl+0 — обычный размер)|图标大小（Ctrl+滚轮、Ctrl+加号、Ctrl+减号；Ctrl+0：常用大小）|アイコンのサイズ（Ctrl+ホイール、Ctrl+プラス、Ctrl+マイナス、Ctrl+0 で標準）|아이콘 크기(Ctrl+휠, Ctrl+더하기, Ctrl+빼기, Ctrl+0: 기본 크기)`.split('\n').forEach(r=>{const c=r.split('|');['es','pt','fr','de','ru','zh','ja','ko'].forEach((l,i)=>{const d=I18N[l]=I18N[l]||{};if(!(c[0] in d))d[c[0]]=c[i+1]})});
{const st=document.createElement('style');st.textContent=`.xp25>.xzw{position:relative;flex:none;height:0;z-index:1}.xp25.xzon>.stat{padding-right:140px}html body .win .body.xp25 .xzs{position:absolute;right:8px;top:4px;width:120px;height:14px;min-height:0;margin:0;padding:0;border:0;background:none;accent-color:var(--ac)}.xp25 .xzw[hidden]{display:none}
/* (the usual size is the one styles25.css has by itself) */.xp25.xz .xg{grid-template-columns:repeat(auto-fill,minmax(var(--xzc),1fr))}.xp25.xz .xg.thumbs{grid-template-columns:repeat(auto-fill,minmax(var(--xzt),1fr))}.xp25.xz .xg b{font-size:var(--xzi)}.xp25.xz .xg:not(.thumbs)>div{width:calc(var(--xzc) - 8px)}
/* (a thumbnail was 84 pixels wide in a column of 130, higher than wide: it has its column's width) */.xp25 .xg.thumbs>div{width:calc(var(--xzt,130px) - 8px)}
.xp25 .xg.thumbs canvas{display:block;width:100%;height:var(--xzh,96px);object-fit:cover;border-radius:4px;margin-bottom:4px;background:#e5e7eb}`;document.head.appendChild(st)}
const XZ=[60,80,100,125,160,200,250,300],XZ_MAX=24e6,XZW=new Set(),xzK=()=>'bd95xico:'+uid();
const xzGet=()=>{const n=+ld(xzK(),100);return XZ.includes(n)?n:100};
/* ---------- the thumbnails: a picture (its data: address, as it is kept) -> it as a canvas of w x h, the least recently used first */
const XZC=new Map(),XZQ=[];let xzN=0,xzRun=0;
function xzKeep(src,c){const o=XZC.get(src);if(o){XZC.delete(src);xzN-=o.width*o.height}XZC.set(src,c);xzN+=c.width*c.height;for(const[k,x]of XZC){if(xzN<=XZ_MAX||XZC.size<2)break;XZC.delete(k);xzN-=x.width*x.height}}
/* the size cv has on the screen, in the screen's own pixels, and those of one of the page's */
const xzWant=cv=>{const w=cv.clientWidth,h=cv.clientHeight,z=(cv.offsetWidth?cv.getBoundingClientRect().width/cv.offsetWidth||1:1)*(window.devicePixelRatio||1);return{w:Math.round(w*z),h:Math.round(h*z),z}};
/* from what is kept, at once (scaled when it was made for another size); true: it is of this size */
function xzPut(cv,s){const c=XZC.get(cv.xsrc);if(!c)return false;XZC.delete(cv.xsrc);XZC.set(cv.xsrc,c);const same=c.width==s.w&&c.height==s.h;if(same&&cv.xat===c)return true;
 cv.width=s.w;cv.height=s.h;const g=cv.getContext('2d'),k=Math.max(s.w/c.width,s.h/c.height);g.drawImage(c,(s.w-c.width*k)/2,(s.h-c.height*k)/2,c.width*k,c.height*k);cv.xat=c;return same}
function xzAsk(cv){if(!cv.isConnected||!cv.xin)return;const s=xzWant(cv);if(!s.w||!s.h||xzPut(cv,s))return;if(!XZQ.includes(cv))XZQ.push(cv);while(xzRun<2&&XZQ.length)xzOne()}
async function xzOne(){xzRun++;try{const cv=XZQ.shift();if(!cv.isConnected||!cv.xin)return;const s=xzWant(cv);if(!s.w||!s.h||xzPut(cv,s))return;const im=new Image();im.src=cv.xsrc;await im.decode();
  /* (a drawing has no size of its own to be blown up from) */
  const nw=im.naturalWidth||s.w,nh=im.naturalHeight||s.h,fill=Math.max(s.w/nw,s.h/nh),k=/^data:image\/svg/.test(cv.xsrc)?fill:Math.min(s.z,fill),c=document.createElement('canvas');c.width=s.w;c.height=s.h;
  const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(im,(s.w-nw*k)/2,(s.h-nh*k)/2,nw*k,nh*k);xzKeep(cv.xsrc,c);xzPut(cv,s)}catch(e){}/* (not a picture this page can read: its place stays empty, as before) */finally{xzRun--;if(XZQ.length)xzOne()}}
/* a folder's pictures: which of them are in view (io, one for each pane), and those whose size changes (ro) */
let XZR=null;const xzRo=()=>XZR||(XZR=typeof ResizeObserver=='function'?new ResizeObserver(L=>{for(const e of L){if(e.target.isConnected)xzAsk(e.target);else XZR.unobserve(e.target)}}):{observe(){},unobserve(){}});
const xzSeen=box=>box.__xio||(box.__xio=new IntersectionObserver(L=>{for(const e of L){const c=e.target;if(!c.isConnected){box.__xio.unobserve(c);continue}c.xin=e.isIntersecting;if(c.xin){xzRo().observe(c);xzAsk(c)}else xzRo().unobserve(c)}},{root:box,rootMargin:'200px 0px'}));
function xzThumb(box,src){const c=document.createElement('canvas');c.width=c.height=1;c.xsrc=src;c.setAttribute('aria-hidden','true');const k=XZC.get(src);if(k)xzPut(c,{w:k.width,h:k.height});/* (known already, by a redraw: there at once, not a moment later) */xzSeen(box).observe(c);return c}
/* ---------- the size */
function xzKit(W,A){const {q,P}=A,stat=q('.stat'),r=document.createElement('input'),box=document.createElement('div');let now=0,acc=0;
 r.type='range';r.className='xzs';r.min=0;r.max=XZ.length-1;r.step=1;box.className='xzw';box.hidden=true;box.appendChild(r);   /* (over the status line's right end, not in it: that line is one text, read out when it changes) */
 const here=()=>{const pn=P();return!pn.remote&&pn.special!='network'&&pn.view!='list'};
 function put(n){const s=W.body.style,f=n/100,v=(k,x)=>s.setProperty(k,Math.round(x)+'px');W.body.classList.toggle('xz',n!=100);v('--xzi',30*f);v('--xzc',Math.max(80,62+30*f));v('--xzt',Math.max(90,130*f));v('--xzh',96*f);now=n}
 /* another size: every pane's list with what was at its top still there */
 function take(){const n=xzGet();if(n===now)return;const L=[...A.panes().children].map(b=>{if(b.__xv)return b.__xv.sizing();const g=b.querySelector('.xg');if(!g||!b.scrollTop)return null;const t=b.getBoundingClientRect().top,e=[...g.children].find(x=>x.getBoundingClientRect().bottom>t+1);if(!e)return null;const o=e.getBoundingClientRect(),d=(t-o.top)/(o.height||1);
   return()=>{const x=e.getBoundingClientRect(),z=b.offsetHeight?b.getBoundingClientRect().height/b.offsetHeight||1:1;b.scrollTop+=(x.top+d*x.height-b.getBoundingClientRect().top)/z}});put(n);sync();for(const f of L)if(f)f(n)}
 function set(i){const n=XZ[Math.max(0,Math.min(XZ.length-1,i))];if(n===xzGet())return;if(USER)svj(xzK(),n);for(const f of [...XZW])f()}
 const by=d=>set(XZ.indexOf(xzGet())+d);
 function sync(){const on=here(),n=xzGet(),i=XZ.indexOf(n);if(!on&&document.activeElement===r)A.list();/* (it had the keyboard: the list has it, not nothing) */box.hidden=!on;W.body.classList.toggle('xzon',on);if(!on)return;if(box.nextSibling!==stat)stat.before(box);const t=T_('Icon size (Ctrl+wheel, Ctrl+plus, Ctrl+minus; Ctrl+0: the usual size)');if(+r.value!==i)r.value=i;if(r.title!==t){r.removeAttribute('data-i18n-title');r.title=t}r.setAttribute('aria-label',T_('Icon size'));r.setAttribute('aria-valuetext',n+' %')}
 r.oninput=()=>set(+r.value);r.onkeydown=e=>{if(e.key=='Escape'){e.preventDefault();e.stopPropagation();A.list()}};
 W.el.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.altKey||e.defaultPrevented||!here()||e.target.closest('.dlg'))return;const k=e.key;
  if(k=='+'||k=='=')by(1);else if(k=='-'||k=='_')by(-1);else if(k=='0'||e.code=='Digit0')set(XZ.indexOf(100));else return;e.preventDefault()});
 /* (a wheel's notch is a step; a touchpad's pinch, which comes as many small ones, adds up to one) */
 A.panes().addEventListener('wheel',e=>{if(!(e.ctrlKey||e.metaKey)||!here())return;e.preventDefault();const d=e.deltaY*(e.deltaMode?40:1);if(acc*d<0)acc=0;acc+=d;if(Math.abs(acc)<40)return;const s=acc<0?1:-1;acc=0;by(s)},{passive:false});
 const self=()=>{if(W.el.isConnected)take();else gone()},other=e=>{if(!W.el.isConnected)return gone();if(e.key==xzK())take()},gone=()=>{XZW.delete(self);removeEventListener('storage',other)};
 XZW.add(self);addEventListener('storage',other);put(xzGet());
 return{sync:()=>{take();sync()},size:()=>now,thumb:xzThumb}}
