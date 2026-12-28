/* 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 8): a folder of thousands of items in File Explorer.
   Every row was made at once: 20,000 rows took seconds to show and froze the window. Above XV_MIN items only the rows in view, and a few
   screens around them, are made; two spacers stand for the rest, so the scroll bar is the whole folder's and the folder scrolls to its end.
   The details view's rows are one height; the icon views' rows are measured from those made (their names can wrap). A redraw of the same
   folder keeps its place (mem). Nothing here reads or writes a file: it only decides which of the rows File Explorer made are in the page.
   xvList({box, host, n, make(i), keys, grid, spacer(), mem, heads, z}) -> {show(i), showKey(k), update(force), inBox(x1,y1,x2,y2), keep(), range(), sizing()}
     box: the pane that scrolls; host: the tbody or the grid the rows go in; make(i): the element of position i (made by File Explorer, as
     before); keys[i]: its data-k (null for a desktop shortcut); spacer(): an empty element that stands for rows not made;
     heads (Part 18, item 6): the positions that are a group's heading, in their order (null: none): a line of its own at whatever width, of its own
     height; z: the size of the icons (another one since: what was measured is measured again); sizing(): before the size changes, the function it
     gives after: what was in view stays there */
const XV_MIN=400;
function xvSpacer(tr){if(tr){const t=document.createElement('tr');t.className='xvsp';t.setAttribute('aria-hidden','true');t.style.pointerEvents='none';
  const d=document.createElement('td');d.colSpan=4;d.style.cssText='padding:0;border:0;height:0';t.appendChild(d);return t}
 const i=document.createElement('i');i.className='xvsp';i.setAttribute('aria-hidden','true');i.style.cssText='display:none;grid-column:1/-1;pointer-events:none';return i}
function xvList(o){const box=o.box,host=o.host,P=o.n,grid=!!o.grid,mem=o.mem||{},OV=6,OV2=30;
 let A=0,B=0,els=[],cols=mem.cols||1,raf=0,idx=null;if(mem.z!==o.z){mem.pitch=0;mem.z=o.z}
 let pitch=mem.pitch||(grid?100:25),meas=!!mem.pitch,hp=mem.hp||30;
 /* the lines: line r's first position, the line a position is in, where a line begins and which one is at y (from the first line's top). Without
    headings a sum; with them a list of the lines (LN) and of their tops (LT), made again when the columns or the heights change */
 const HD=o.heads&&o.heads.length?o.heads:null;let LN=[],LH=[],LT=[0];
 const tops=()=>{LT=new Float64Array(LN.length+1);for(let r=0;r<LN.length;r++)LT[r+1]=LT[r]+(LH[r]?hp:pitch)};
 const lines=()=>{if(!HD)return;LN=[];LH=[];let i=0;for(const x of [...HD,P]){for(;i<x;i+=cols){LN.push(i);LH.push(0)}if(x<P){LN.push(x);LH.push(1)}i=x+1}tops()};
 const last=(L,n,v)=>{let a=0,b=n-1;while(a<b){const m=(a+b+1)>>1;if(L[m]<=v)a=m;else b=m-1}return a};
 const R=()=>HD?LN.length:Math.ceil(P/cols),first=r=>HD?r<LN.length?LN[r]:P:Math.min(P,r*cols),lineOf=i=>HD?last(LN,LN.length,i):Math.floor(i/cols),yOf=r=>HD?LT[r]:r*pitch,rAt=y=>HD?last(LT,LN.length,y):Math.floor(y/pitch);
 const lineTo=()=>B>=P?R():lineOf(B),some=a=>first(Math.min(R(),lineOf(a)+OV2*2));   /* (the line after the last made; the end of a few screens from a) */
 lines();
 const top=o.spacer(),bot=o.spacer();host.append(top,bot);
 const gap=()=>grid?parseFloat(getComputedStyle(host).rowGap)||0:0,padTop=()=>grid?parseFloat(getComputedStyle(host).paddingTop)||0:0;
 const setH=(sp,y)=>{const h=Math.max(0,y-(grid&&y?gap():0));if(grid){sp.style.display=y?'block':'none';sp.style.height=h+'px'}else sp.firstChild.style.height=h+'px'};
 const heights=()=>{setH(top,A?yOf(lineOf(A)):0);setH(bot,yOf(R())-yOf(lineTo()))};
 /* the rows a to b in the page: those there already stay as they are (one may have the keyboard: a group's heading), the others go; what had the
    keyboard and goes gives it to the list */
 function render(a,b){const k0=Math.max(a,A),k1=Math.min(b,B),keep=k0<k1?els.slice(k0-A,k1-A):[],go=k0<k1?[...els.slice(0,k0-A),...els.slice(k1-A)]:els,f=document.activeElement,mk=(i,n)=>{const g=document.createDocumentFragment(),l=[];for(;i<n;i++){const e=o.make(i);l.push(e);g.appendChild(e)}return[g,l]};
  const lost=f&&f!==document.body&&go.some(e=>e.contains(f));for(const e of go)e.remove();
  if(keep.length){const[g0,l0]=mk(a,k0),[g1,l1]=mk(k1,b);host.insertBefore(g0,keep[0]);host.insertBefore(g1,bot);els=[...l0,...keep,...l1]}else{const[g,l]=mk(a,b);host.insertBefore(g,bot);els=l}
  A=a;B=b;heights();if(lost)box.focus({preventScroll:true})}
 /* the rows' place: where the box's view is, in rows from the first */
 function view(){const bt=box.getBoundingClientRect(),ht=host.getBoundingClientRect(),y0=bt.top-(ht.top+padTop());return [y0,y0+box.clientHeight]}
 function want(o1){const [y0,y1]=view();const r0=Math.max(0,rAt(y0)-o1),r1=Math.min(R(),(HD?rAt(y1)+1:Math.ceil(y1/pitch))+o1);return [first(r0),first(Math.max(0,r1))]}
 function measure(){if(!els.length)return;const g=gap(),f=els[0].getBoundingClientRect(),l=els[els.length-1].getBoundingClientRect(),r0=lineOf(A),r1=lineTo();let n=r1-r0,t=l.bottom-f.top+g;
  if(HD){let k=0,e=null;for(let r=r0;r<r1;r++)if(LH[r]){k++;e=e||els[LN[r]-A]}if(e){hp=mem.hp=e.getBoundingClientRect().height+g;n-=k;t-=k*hp}}
  let p=n>0?t/n:0;if(!(p>4)){if(!HD||n>0)return;p=pitch}const t0=top.getBoundingClientRect().height;pitch=p;mem.pitch=p;meas=true;if(HD)tops();heights();
  const d=top.getBoundingClientRect().height-t0;if(d)box.scrollTop+=d}   /* (the rows made stay where they were seen) */
 const colsNow=()=>grid?getComputedStyle(host).gridTemplateColumns.split(' ').filter(Boolean).length||1:1;
 function update(force){if(!host.isConnected)return;if(host.querySelector('input'))return;   /* (a name being typed: left as it is) */
  if(grid){const c=colsNow();if(c!==cols){const was=A;cols=c;mem.cols=c;meas=false;lines();const a=first(lineOf(was));render(a,some(a));force=true}}
  if(!meas){measure();force=true}
  const [a,b]=want(OV);if(!force&&a>=A&&b<=B)return;const [a2,b2]=want(OV2);if(a2!==A||b2!==B)render(a2,b2);if(!meas)measure()}
 function sched(){mem.top=box.scrollTop;if(raf)return;raf=requestAnimationFrame(()=>{raf=0;update()})}
 /* the icons are to be of another size: the line at the top now, and how far it is past; then, with the new size, that line there again */
 function sizing(){if(!host.isConnected||host.querySelector('input'))return()=>{};const y=view()[0],r=y>0?rAt(y):-1,i=r<0?-1:first(r),d=r<0?0:(y-yOf(r))/((HD&&LH[r]?hp:pitch)||1);
  return z=>{if(!host.isConnected)return;mem.z=z;cols=mem.cols=colsNow();meas=false;lines();const a=first(Math.max(0,lineOf(Math.max(0,i))-OV2));render(a,some(a));measure();
   if(i>=0){const q=lineOf(i);box.scrollTop+=yOf(q)+d*(yOf(q+1)-yOf(q))-view()[0]}mem.top=box.scrollTop;update(true)}}
 /* a position brought into view (the arrow keys, a new name to type): its element */
 function show(i){if(!(i>=0&&i<P))return null;if(i<A||i>=B||!host.isConnected){if(!host.isConnected){const a=first(Math.max(0,lineOf(i)-OV2));render(a,some(a));return els[i-A]}
   const bt=box.getBoundingClientRect(),ht=host.getBoundingClientRect(),row=lineOf(i);box.scrollTop+=ht.top+padTop()+yOf(row)-bt.top-box.clientHeight/2;mem.top=box.scrollTop;update(true);
   if(i<A||i>=B){const a=first(Math.max(0,row-OV2));render(a,some(a))}}
  return els[i-A]||null}
 function showKey(k){if(!idx){idx=new Map();(o.keys||[]).forEach((x,i)=>{if(x!=null)idx.set(x,i)})}const i=idx.get(k);return i==null?null:show(i)}
 /* the keys of the rows NOT made that a box of the pane's content touches (x1..y2 as xfMarquee has them): the selection box passes rows that
    are taken out of the page behind it, and looked at the rows in the page alone, so those it had passed were no longer selected */
 function inBox(x1,y1,x2,y2){const out=[];if(!P||!host.isConnected)return out;const bt=box.getBoundingClientRect(),ht=host.getBoundingClientRect(),cs=getComputedStyle(host);
  const y0=ht.top+padTop()-bt.top-box.clientTop+box.scrollTop,x0=ht.left+(grid?parseFloat(cs.paddingLeft)||0:0)-bt.left-box.clientLeft+box.scrollLeft,g=gap(),cg=grid?parseFloat(cs.columnGap)||0:0;
  const w=grid?cs.gridTemplateColumns.split(' ').map(parseFloat).filter(x=>x>=0):[ht.width],cc=[];let x=x0;for(let c=0;c<cols;c++){const cw=w[c]||w[0]||0;if(x<x2&&x+cw>x1)cc.push(c);x+=cw+cg}
  const r0=Math.max(0,rAt(y1-y0)),r1=Math.min(R()-1,rAt(y2-y0));
  for(let r=r0;r<=r1;r++){const t=y0+yOf(r);if(!(t<y2&&y0+yOf(r+1)-g>y1))continue;for(const c of cc){const i=first(r)+c;if(i<first(r+1)&&(i<A||i>=B)&&o.keys[i]!=null)out.push(o.keys[i])}}
  return out}
 /* first made: the rows of the place kept, or the first; the rest once the pane is in the window */
 {const r=Math.max(0,rAt(mem.top||0)-OV2),a=first(Math.min(r,Math.max(0,R()-1)));render(a,some(a))}
 box.addEventListener('scroll',sched,{passive:true});
 queueMicrotask(()=>{if(!host.isConnected)return;if(mem.top)box.scrollTop=mem.top;update(true)});
 if(typeof ResizeObserver=='function'){const ro=new ResizeObserver(()=>{if(!box.isConnected){ro.disconnect();return}update()});ro.observe(box)}
 return {show,showKey,update,inBox,keep:()=>{if(box.isConnected)mem.top=box.scrollTop},range:()=>[A,B,P],sizing}}
