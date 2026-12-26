/* 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 8): a folder of thousands of items in File Explorer.
   Every row was made at once: 20,000 rows took seconds to show and froze the window. Above XV_MIN items only the rows in view, and a few
   screens around them, are made; two spacers stand for the rest, so the scroll bar is the whole folder's and the folder scrolls to its end.
   The details view's rows are one height; the icon views' rows are measured from those made (their names can wrap). A redraw of the same
   folder keeps its place (mem). Nothing here reads or writes a file: it only decides which of the rows File Explorer made are in the page.
   xvList({box, host, n, make(i), keys, grid, spacer(), mem}) -> {show(i), showKey(k), update(force), inBox(x1,y1,x2,y2), keep(), range()}
     box: the pane that scrolls; host: the tbody or the grid the rows go in; make(i): the element of position i (made by File Explorer, as
     before); keys[i]: its data-k (null for a desktop shortcut); spacer(): an empty element that stands for rows not made */
const XV_MIN=400;
function xvSpacer(tr){if(tr){const t=document.createElement('tr');t.className='xvsp';t.setAttribute('aria-hidden','true');t.style.pointerEvents='none';
  const d=document.createElement('td');d.colSpan=4;d.style.cssText='padding:0;border:0;height:0';t.appendChild(d);return t}
 const i=document.createElement('i');i.className='xvsp';i.setAttribute('aria-hidden','true');i.style.cssText='display:none;grid-column:1/-1;pointer-events:none';return i}
function xvList(o){const box=o.box,host=o.host,P=o.n,grid=!!o.grid,mem=o.mem||{},OV=6,OV2=30;
 let A=0,B=0,els=[],cols=mem.cols||1,pitch=mem.pitch||(grid?100:25),meas=!!mem.pitch,raf=0,idx=null;
 const top=o.spacer(),bot=o.spacer();host.append(top,bot);
 const R=()=>Math.ceil(P/cols);
 const gap=()=>grid?parseFloat(getComputedStyle(host).rowGap)||0:0,padTop=()=>grid?parseFloat(getComputedStyle(host).paddingTop)||0:0;
 const setH=(sp,rows)=>{const h=Math.max(0,rows*pitch-(grid&&rows?gap():0));if(grid){sp.style.display=rows?'block':'none';sp.style.height=h+'px'}else sp.firstChild.style.height=h+'px'};
 const heights=()=>{setH(top,A/cols);setH(bot,R()-Math.ceil(B/cols))};
 function render(a,b){for(const e of els)e.remove();els=[];const f=document.createDocumentFragment();for(let i=a;i<b;i++){const e=o.make(i);els.push(e);f.appendChild(e)}host.insertBefore(f,bot);A=a;B=b;heights()}
 /* the rows' place: where the box's view is, in rows from the first */
 function view(){const bt=box.getBoundingClientRect(),ht=host.getBoundingClientRect(),y0=bt.top-(ht.top+padTop());return [y0,y0+box.clientHeight]}
 function want(o1){const [y0,y1]=view();const r0=Math.max(0,Math.floor(y0/pitch)-o1),r1=Math.min(R(),Math.ceil(y1/pitch)+o1);return [r0*cols,Math.min(P,r1*cols)]}
 function measure(){if(!els.length)return;const g=gap(),f=els[0].getBoundingClientRect(),l=els[els.length-1].getBoundingClientRect(),n=Math.ceil(B/cols)-A/cols;
  const p=n>0?(l.bottom-f.top+g)/n:0;if(!(p>4))return;const t0=top.getBoundingClientRect().height;pitch=p;mem.pitch=p;meas=true;heights();
  const d=top.getBoundingClientRect().height-t0;if(d)box.scrollTop+=d}   /* (the rows made stay where they were seen) */
 function update(force){if(!host.isConnected)return;if(host.querySelector('input'))return;   /* (a name being typed: left as it is) */
  if(grid){const c=getComputedStyle(host).gridTemplateColumns.split(' ').filter(Boolean).length||1;if(c!==cols){const first=A;cols=c;mem.cols=c;meas=false;const a=Math.floor(first/c)*c;render(a,Math.min(P,a+(OV2*2)*c));force=true}}
  if(!meas){measure();force=true}
  const [a,b]=want(OV);if(!force&&a>=A&&b<=B)return;const [a2,b2]=want(OV2);if(a2!==A||b2!==B)render(a2,b2);if(!meas)measure()}
 function sched(){mem.top=box.scrollTop;if(raf)return;raf=requestAnimationFrame(()=>{raf=0;update()})}
 /* a position brought into view (the arrow keys, a new name to type): its element */
 function show(i){if(!(i>=0&&i<P))return null;if(i<A||i>=B||!host.isConnected){if(!host.isConnected){const a=Math.max(0,Math.floor(i/cols)-OV2)*cols;render(a,Math.min(P,a+OV2*2*cols));return els[i-A]}
   const bt=box.getBoundingClientRect(),ht=host.getBoundingClientRect(),row=Math.floor(i/cols);box.scrollTop+=ht.top+padTop()+row*pitch-bt.top-box.clientHeight/2;mem.top=box.scrollTop;update(true);
   if(i<A||i>=B){const a=Math.max(0,row-OV2)*cols;render(a,Math.min(P,a+OV2*2*cols))}}
  return els[i-A]||null}
 function showKey(k){if(!idx){idx=new Map();(o.keys||[]).forEach((x,i)=>{if(x!=null)idx.set(x,i)})}const i=idx.get(k);return i==null?null:show(i)}
 /* the keys of the rows NOT made that a box of the pane's content touches (x1..y2 as xfMarquee has them): the selection box passes rows that
    are taken out of the page behind it, and looked at the rows in the page alone, so those it had passed were no longer selected */
 function inBox(x1,y1,x2,y2){const out=[];if(!P||!host.isConnected)return out;const bt=box.getBoundingClientRect(),ht=host.getBoundingClientRect(),cs=getComputedStyle(host);
  const y0=ht.top+padTop()-bt.top-box.clientTop+box.scrollTop,x0=ht.left+(grid?parseFloat(cs.paddingLeft)||0:0)-bt.left-box.clientLeft+box.scrollLeft,g=gap(),cg=grid?parseFloat(cs.columnGap)||0:0;
  const w=grid?cs.gridTemplateColumns.split(' ').map(parseFloat).filter(x=>x>=0):[ht.width],cc=[];let x=x0;for(let c=0;c<cols;c++){const cw=w[c]||w[0]||0;if(x<x2&&x+cw>x1)cc.push(c);x+=cw+cg}
  const r0=Math.max(0,Math.floor((y1-y0)/pitch)),r1=Math.min(R()-1,Math.floor((y2-y0)/pitch));
  for(let r=r0;r<=r1;r++){const t=y0+r*pitch;if(!(t<y2&&t+pitch-g>y1))continue;for(const c of cc){const i=r*cols+c;if(i<P&&(i<A||i>=B)&&o.keys[i]!=null)out.push(o.keys[i])}}
  return out}
 /* first made: the rows of the place kept, or the first; the rest once the pane is in the window */
 {const r=Math.max(0,Math.floor((mem.top||0)/pitch)-OV2),a=Math.min(r,Math.max(0,R()-1))*cols;render(a,Math.min(P,a+OV2*2*cols))}
 box.addEventListener('scroll',sched,{passive:true});
 queueMicrotask(()=>{if(!host.isConnected)return;if(mem.top)box.scrollTop=mem.top;update(true)});
 if(typeof ResizeObserver=='function'){const ro=new ResizeObserver(()=>{if(!box.isConnected){ro.disconnect();return}update()});ro.observe(box)}
 return {show,showKey,update,inBox,keep:()=>{if(box.isConnected)mem.top=box.scrollTop},range:()=>[A,B,P]}}
