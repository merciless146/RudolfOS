// 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 8): a folder of 20,000 items in File Explorer. Every row
// was made at once (desktop/files25.js draw): 3 to 5 s before the folder showed, the window frozen, and every arrow key sorted the whole
// folder again. Now only the rows in view are made (desktop/xbig165.js) and the sorted rows are kept until the next draw. The steps taken in
// the desktop page, the same in Chromium (xbig164_t.js), on Lite (iso/qt/webkit/xbig164_ci.py) and in File Explorer's window on Native
// (iso/qt/native/xbig164_t.js). A module: STEPS is the page's code, as a string.
//   await __xb164() -> {checks: [[name, ok, detail]...]}  (16 checks)
//   await __xb164show() -> the folder in the details view, scrolled to its end, its last file selected: the window's box, for a picture
// (no // comments in the page's code: Native's test gives it as one line)
const N = 20000;
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),N=${N},frame=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 const nm=i=>'FILE'+String(i).padStart(5,'0')+'.TXT';
 let X=null;
 const exp=async()=>{if(X&&X.el.isConnected)return X;X=typeof OA=='object'&&OA.main&&OA.main.app=='explorer'?OA.main:explorer(homePath());await wait(600);return X};
 const pane=()=>X.__ph.tabs()[0].panes[0],box=()=>X.body.querySelector('.xc'),stat=()=>X.body.querySelector('.stat').textContent;
 const rows=()=>[...X.body.querySelectorAll('.xc [data-k]')],names=()=>rows().map(r=>r.dataset.n);
 const seen=()=>{const b=box().getBoundingClientRect(),h=X.body.querySelector('.xc thead');const t=b.top+(h?h.getBoundingClientRect().height:0);return rows().filter(r=>{const q=r.getBoundingClientRect();return q.bottom>t+2&&q.top<b.bottom-2}).map(r=>r.dataset.n)};
 const row=n=>rows().find(r=>r.dataset.n==n);
 const key=(k,o)=>box().dispatchEvent(new KeyboardEvent('keydown',Object.assign({key:k,bubbles:true,cancelable:true},o||{})));
 const click=(n,o)=>{const r=row(n);if(!r)return false;r.dispatchEvent(new MouseEvent('click',Object.assign({bubbles:true},o||{})));return true};
 const scrollTo=async y=>{const b=box();b.scrollTop=y=='end'?b.scrollHeight:y;await frame();await frame();await wait(60)};
 const go=async(p,view)=>{const pn=pane();pn.path=p;pn.sel=new Set();if(view)pn.view=view;const t0=performance.now();X.__ph.draw();await frame();return performance.now()-t0};
 window.__xb164dir=()=>[...homePath('DOCUMENTS'),'XBIG164'];
 window.__xb164files=()=>{const d=node(homePath('DOCUMENTS'));if(!d.XBIG164||Object.keys(d.XBIG164).length!=N){const B={};for(let i=0;i<N;i++)B[nm(i)]='xbig164 '+i;d.XBIG164=B;
   d.XSMALL164={};for(let i=0;i<20;i++)d.XSMALL164[nm(i)]='small '+i;fsSave()}};
 window.__xb164win=()=>X;
 window.__xb164show=async()=>{await exp();__xb164files();await go(__xb164dir(),'list');await scrollTo('end');click(nm(N-1));await wait(300);const r=X.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)};
 window.__xb164=async function(){const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]);try{
  await exp();__xb164files();await wait(300);const big=__xb164dir();
  let t=await go(big,'list');let a={ms:Math.round(t),made:rows().length,first:names().slice(0,2),stat:stat()};
  ok('1. the details view: the first rows of 20,000 shown in under 500 ms (every row was made: 3 to 5 s), few rows made',t<500&&a.made>10&&a.made<400&&a.first.join()==nm(0)+','+nm(1),a);
  ok('2. the status line counts all of them: "20000 item(s)"',/^20000 item\(s\)/.test(stat()),stat());
  await scrollTo('end');a={seen:seen(),made:rows().length};
  ok('3. scrolled to its end: the last file is in view, and still only a few rows made',a.seen.includes(nm(N-1))&&a.made<400,{seen:a.seen.slice(-3),made:a.made});
  await scrollTo(box().scrollHeight/2);a={seen:seen()};const mid=a.seen.map(n=>+n.slice(4,9));
  ok('4. half way: the files there are in view, in order, none missing between them',mid.length>5&&mid.every((x,i)=>i==0||x==mid[i-1]+1)&&mid[0]>N/2-2000&&mid[0]<N/2+2000,a.seen.slice(0,3));
  await scrollTo(0);click(nm(3));await scrollTo('end');await scrollTo(0);a={s:!!row(nm(3))&&row(nm(3)).classList.contains('s'),stat:stat(),sel:[...pane().sel]};
  ok('5. a file selected, scrolled to the end and back: still selected, and the status line says 1 selected',a.s&&/· 1 selected/.test(a.stat)&&a.sel.length==1,a);
  let t1=performance.now();for(let i=0;i<30;i++)key('ArrowDown');const per=(performance.now()-t1)/30;await frame();a={sel:[...pane().sel].map(k=>k.split('/').pop()),seen:seen(),per:Math.round(per*10)/10};
  ok('6. Arrow Down 30 times: the 34th file selected and in view, each key under 50 ms (each sorted all 20,000 again)',a.sel.join()==nm(33)&&a.seen.includes(nm(33))&&per<50,a);
  await scrollTo('end');click(nm(N-1));await scrollTo(0);key('ArrowUp');await frame();a={sel:[...pane().sel].map(k=>k.split('/').pop()),seen:seen()};
  ok('7. the last file selected, scrolled away to the top, Arrow Up: the one before it selected and brought into view',a.sel.join()==nm(N-2)&&a.seen.includes(nm(N-2)),a);
  await scrollTo(box().scrollHeight*0.6);const before=seen()[2];pane().sel=new Set();EXPL.forEach(f=>f());await frame();await frame();a={before,after:seen()};
  ok('8. a redraw of the folder (another window changed something): it keeps its place',a.after.includes(before),a);
  await scrollTo(0);const k=[...big,nm(15000)].join('/');pane().sel=new Set([k]);pane().anchor=k;key('F2');await frame();const inp=X.body.querySelector('.xc input');a={inp:!!inp,val:inp&&inp.value,seen:seen().includes(nm(15000))};
  if(inp)inp.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await frame();
  ok('9. a file far down selected, F2 from the top: its row brought into view with its name to type (nothing happened before)',a.inp&&a.val==nm(15000)&&a.seen,a);
  ok('10. ...Escape: the name kept, nothing renamed',node([...big,nm(15000)])!=null&&Object.keys(node(big)).length==N,Object.keys(node(big)).length);
  t1=performance.now();X.body.querySelector('.xc th[data-s="name"]').click();await frame();t=performance.now()-t1;await scrollTo(0);a={ms:Math.round(t),first:names().slice(0,2)};
  ok('11. sorted by name the other way (the column\'s heading): under 500 ms, the last file first',t<500&&a.first.join()==nm(N-1)+','+nm(N-2),a);
  X.body.querySelector('.xc th[data-s="name"]').click();await frame();
  t=await go(big,'icons');a={ms:Math.round(t),made:rows().length,first:names().slice(0,2)};
  ok('12. the icon view: the first icons in under 500 ms, few made',t<500&&a.made>10&&a.made<1500&&a.first.join()==nm(0)+','+nm(1),a);
  await scrollTo('end');const lefts=[...new Set(rows().map(r=>Math.round(r.getBoundingClientRect().left)))].sort((x,y)=>x-y);const g=X.body.querySelector('.xc .xg'),cols=getComputedStyle(g).gridTemplateColumns.split(' ').length;
  const fi=+rows()[0].dataset.n.slice(4,9);a={seen:seen().slice(-2),lefts:lefts.length,cols,first:fi};
  ok('13. ...scrolled to its end: the last icon in view, the icons in their columns (the first one made at the start of a row)',a.seen.includes(nm(N-1))&&a.lefts==cols&&fi%cols==0,a);
  t=await go(big,'thumbs');await scrollTo('end');a={ms:Math.round(t),seen:seen().slice(-2),made:rows().length};
  ok('14. the thumbnails view: quick, and its end reached',t<500&&a.seen.includes(nm(N-1))&&a.made<1500,a);
  await go([...homePath('DOCUMENTS'),'XSMALL164'],'list');a={made:rows().length,sp:X.body.querySelectorAll('.xvsp').length};
  ok('15. a folder of 20 files: drawn as before, every row made, nothing standing in for rows',a.made==20&&a.sp==0,a);
  await go(big,'list');pane().sel=new Set();X.__ph.draw();await frame();
  ok('16. the files themselves untouched: 20,000, the first and the last as written',Object.keys(node(big)).length==N&&node([...big,nm(0)])=='xbig164 0'&&node([...big,nm(N-1)])=='xbig164 '+(N-1),Object.keys(node(big)).length);
 }catch(e){ok('the steps ran without an error',0,String(e&&e.stack||e))}return{checks:C}};
})();`;
module.exports = {STEPS, N};
