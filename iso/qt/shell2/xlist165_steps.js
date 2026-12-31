// 1.6.5 (docs/plan-1.6.5.md Part 18, item 4; docs/plan-1.6.4.md, track A2 item 20): File Explorer's status line (the free space of the disk the
// open folder is on, one line, the window's whole width), names as they are on the disk, and the columns sized by their edges
// (desktop/xlist165.js). The steps taken in the desktop page, the same in Chromium (xlist165_t.js), on Lite (iso/qt/webkit/xlist165_ci.py) and in
// File Explorer's window on Native (iso/qt/native/xlist165_t.js), against one stand-in (iso/qt/host/fixtures/xlist_rd.py). A module: STEPS is
// the page's code, as a string.
//   await __xl165() -> {checks: [[name, ok, detail]...]}  (28 checks)
//   await __xl165show() -> Documents in the details view, a file chosen, its columns sized: the window's box, for a picture
// (no // comments in the page's code: Native's test gives it as one line)
const N = 20000;
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),frame=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0))),GB=1073741824,N=${N};
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 const T=async o=>(await(await fetch('/api/test/xlist',o?{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify(o)}:{headers:{'X-Rudolf-Token':RD.token}})).json());
 let X=null;
 const exp=async()=>{if(X&&X.el.isConnected)return X;X=typeof OA=='object'&&OA.main&&OA.main.app=='explorer'?OA.main:explorer(homePath());await wait(600);return X};
 const Q=s=>X.body.querySelector(s),pane=()=>X.__ph.tabs()[0].panes[0],stat=()=>Q('.stat').textContent,rows=()=>[...X.body.querySelectorAll('.xc [data-k]')],row=n=>rows().find(r=>r.dataset.n==n);
 const words=r=>(r.tagName=='TR'?r.cells[0]:r).textContent.replace(/^[^A-Za-z]+/,'').trim();
 const key=(k,o)=>Q('.xc').dispatchEvent(new KeyboardEvent('keydown',Object.assign({key:k,bubbles:true,cancelable:true},o||{})));
 const click=n=>row(n).dispatchEvent(new MouseEvent('click',{bubbles:true}));
 const F0=typeof XLF=='object'?XLF:{at:1,v:null},fresh=async()=>{F0.at=0;X.__ph.draw();await until(()=>F0.at>0,2000);await frame()};
 const go=async p=>{X.openPath(p);await until(()=>!/not read yet|Reading/.test(stat())&&pkey(pane().path)==pkey(p));await wait(250)};
 const dlg=()=>{const d=Q('.dlg');const t=d?d.textContent:'';if(d)d.remove();return t};
 const th=i=>Q('.xc thead').rows[0].cells[i],ws=()=>[...Q('.xc thead').rows[0].cells].map(c=>c.offsetWidth);
 const drag=async(i,dx)=>{const h=th(i).querySelector('.xcolh');if(!h)return;const r=h.getBoundingClientRect(),y=r.top+5,x=r.left+3,z=th(i).getBoundingClientRect().width/th(i).offsetWidth;const ev=(t,cx)=>h.dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:7,button:0,clientX:cx,clientY:y}));
  ev('pointerdown',x);ev('pointermove',x+dx*z/2);ev('pointermove',x+dx*z);ev('pointerup',x+dx*z);h.dispatchEvent(new MouseEvent('click',{bubbles:true}));await wait(120)};
 const fit0=()=>{const h=th(0).querySelector('.xcolh');if(h)h.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}))};
 const kept=()=>ld('bd95xcol:'+uid(),null);
 const DR='/media/sdb1',DV='/media/sr0',WS='/media/cloud-x',it=[{name:'photo.jpg',dir:false,size:2048,mtime:1.75e12},{name:'Trip',dir:true,size:0,mtime:1.75e12}];
 window.__xl165win=()=>X;
 window.__xl165files=()=>T({reset:true,drives:{[DR]:{items:it,free:3*GB,total:8*GB},[DR+'/Trip']:{items:[],free:3*GB,total:8*GB},[DV]:{items:it,free:0,total:4*GB},[WS]:{items:it}}});
 window.__xl165show=async()=>{await exp();svj('bd95xcol:'+uid(),{name:380,date:110,type:170,size:90});pane().view='list';await go(homePath('DOCUMENTS'));await fresh();click('Notes.txt');await wait(200);const r=X.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)};
 window.__xl165=async function(){const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,800)]);let a,b;try{
  try{localStorage.removeItem('bd95xcol:'+uid())}catch(e){}
  await exp();await go(homePath());await fresh();
  a=stat();b=Object.keys(node(homePath())).length;
  ok('1. the home: how many items, and the free space of the disk it is on (174 GB of 238 GB), not what the browser keeps',a==b+' items · 174.0 GB free of 238.0 GB',a);
  /* (only what File Explorer asks counts: the page asks too, once, some 8 s after it starts, whether the disk is nearly full (dl27.js dlSpaceCheck), which fell in here now and then) */
  let own=0;const xh=xlHome;xlHome=function(t){const r=rd;rd=(p,...a)=>{if(p=='dl/space')own++;return r(p,...a)};try{return xh(t)}finally{rd=r}};
  for(let i=0;i<10;i++)X.__ph.draw();for(let i=0;i<8;i++)key('ArrowDown');await go(homePath('DOCUMENTS'));await go(homePath());a=own;
  ok('2. ...asked for rarely: ten draws, eight arrow keys and two folders within 20 seconds ask nothing more',a===0,a);
  F0.at=0;for(let i=0;i<10;i++)X.__ph.draw();await wait(500);a=own;xlHome=xh;ok('3. ...and once it is old, once, however many draws',a===1,a);
  await T({late:2,space:{free:100*GB,total:238*GB}});F0.at=0;F0.v=null;let t0=performance.now();X.__ph.draw();a={ms:performance.now()-t0,s:stat(),n:rows().length};await until(()=>/100\.0 GB/.test(stat()),6000);a.after=stat();
  ok('4. an answer that takes two seconds holds nothing up: the folder and its count at once, the free space when it comes',a.ms<500&&a.s==b+' items'&&a.n==b&&/ 100\.0 GB free of 238\.0 GB$/.test(a.after),a);
  await T({late:0,space:null});await fresh();a=stat();ok('5. a figure that is not known is left out, never guessed (rudolfd could not say)',a==b+' items',a);
  await T({space:{free:174*GB,total:238*GB}});await fresh();
  click('Projects');await wait(80);a=stat();ok('6. an item chosen: said between the two',a==b+' items · 1 selected · 174.0 GB free of 238.0 GB',a);
  const line=()=>{const s=Q('.stat'),r=document.createRange();r.selectNodeContents(s);return{h:s.getBoundingClientRect().height,lines:new Set([...r.getClientRects()].map(q=>Math.round(q.top))).size,w:s.getBoundingClientRect().width/X.body.getBoundingClientRect().width,d:getComputedStyle(s).display}};
  a=line();ok('7. on one line, the window\'s whole width its own (it was a third of it, and wrapped)',a.lines==1&&a.w>.98&&a.d=='block',a);
  X.openRemote({dev:'sdb1',root:DR,path:DR,label:'STICK'});await until(()=>/STICK/.test(stat()));a=stat();
  ok('8. a USB stick: its own free space, not the disk\'s',a=='2 items — STICK · 3.0 GB free of 8.0 GB',a);
  X.openRemote({dev:'cloud',root:WS,path:WS,label:'Cloudy'});await until(()=>/Cloudy/.test(stat()));a=stat();ok('9. a place that does not say how much room it has: its items alone',a=='2 items — Cloudy',a);
  X.openRemote({dev:'sr0',root:DV,path:DV,label:'PHOTOS',ro:true});await until(()=>/PHOTOS/.test(stat()));a=stat();ok('10. a disc, which is always full: its items alone',a=='2 items — PHOTOS',a);
  await go(homePath('DOCUMENTS'));recentAdd([...homePath('DOCUMENTS'),'Notes.txt']);[...X.body.querySelectorAll('.xsi')].find(e=>e.dataset.lab=='Recent').click();await wait(300);a=stat();
  ok('11. Recent, whose files are in several places: no disk\'s figures',a=='1 item'||/^\d+ items$/.test(a),a);
  await go(homePath());
  a=rows().map(words);ok('12. the home\'s own folders by their names on the disk: Desktop, Documents, Programs, not DESKTOP',['Desktop','Documents','Downloads','Music','Pictures','Programs','Videos'].every(n=>a.includes(n))&&!a.some(n=>/^[A-Z]{4,}$/.test(n)),a);
  pane().view='icons';X.__ph.draw();await frame();a=rows().map(r=>[words(r),r.title]);ok('13. ...in the icon view and its hover text too',a.some(x=>x[0]=='Documents'&&x[1]=='Documents'),a);pane().view='list';X.__ph.draw();
  click('DOCUMENTS');key('Delete');await wait(80);a=dlg();ok('14. ...in the question before Delete',/Move “Documents” to the Trash/.test(a),a);
  fileProps(homePath('DOCUMENTS'));await wait(200);{const W=wins.at(-1);a=W.body.querySelector('.pn').textContent;W.close()}ok('15. ...in Properties',a=='Documents',a);
  const keys0=Object.keys(node(homePath())).join();key('F2');await frame();let inp=Q('.xc input');a={v:inp&&inp.value};if(inp)inp.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await wait(150);
  ok('16. F2 on Documents: "Documents" to type over; left as it is, nothing is renamed',a.v=='Documents'&&Object.keys(node(homePath())).join()==keys0,a);
  click('notes at the top.txt');key('F2');await frame();inp=Q('.xc input');if(inp){inp.value='Documents';inp.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))}await wait(200);a={s:stat(),k:Object.keys(node(homePath())).join()==keys0};
  ok('17. another item cannot be given the name Documents has on the disk',/already exists/.test(a.s)&&a.k,a);
  a=[pShow(homePath('DOCUMENTS')),pShow(['C:','USERS','BOB','DOCUMENTS','x.txt']),pName(['C:','USERS','BOB']),RS(pShow(['C:','USERS','BOB'])),caseKept(['C:','PROGRAMS']),caseKept(['C:','USERS','BOB','DOCUMENTS'])];
  ok('18. another account\'s folder by the account\'s own name (Users/Bob/Documents), and what is shown leads there when typed; a new name keeps its letters in Programs too, however the path is written',JSON.stringify(a)==JSON.stringify(['Home/Documents','Users/Bob/Documents/x.txt','Bob','C:/USERS/BOB',true,false]),a);
  {const q=saveVfsDlg('Report.txt'),o=[...document.querySelectorAll('.rmodal')].at(-1);o.querySelector('.ok').click();a=await Promise.race([q,wait(1500).then(()=>{o.remove();return null})])}
  ok('19. an app\'s Save as keeps the letters typed (Report.txt was REPORT.TXT)',a&&a.at(-1)=='Report.txt'&&pShow(a)=='Home/Documents/Report.txt',a);
  await go(homePath('DOCUMENTS'));a={none:!Q('.xc table').classList.contains('xcolw')&&!Q('.xc colgroup'),w:ws(),sort:pane().sk+pane().sd};
  ok('20. no column sized yet: the columns as they were',a.none&&a.w.length==4,a);
  const w0=ws();await drag(0,-90);b=ws();a={w0,w1:b,kept:kept(),sort:pane().sk+pane().sd};
  ok('21. the Name column\'s edge dragged 90 to the left: that column 90 narrower, the others as wide as they were; the folder not sorted by it',Math.abs(b[0]-(w0[0]-90))<=1&&[1,2,3].every(i=>Math.abs(b[i]-w0[i])<=1)&&a.sort=='name1'&&a.kept&&Math.abs(a.kept.name-b[0])<=1,a);
  await drag(2,60);b=ws();await go(homePath());a=ws();ok('22. ...another column, and kept in every folder',Math.abs(b[2]-(w0[2]+60))<=1&&JSON.stringify(a)==JSON.stringify(b),{a,b});
  X.openRemote({dev:'sdb1',root:DR,path:DR,label:'STICK'});await until(()=>/STICK/.test(stat()));a=ws();ok('23. ...and on a drive, whose columns are Name, Modified and Size',a.length==3&&Math.abs(a[0]-b[0])<=1&&Math.abs(a[1]-b[1])<=1&&Math.abs(a[2]-b[3])<=1,{a,b});
  await go(homePath('DOCUMENTS'));await drag(0,-4000);a=ws();const cut=()=>{const c=row(Object.keys(node(homePath('DOCUMENTS'))).find(n=>/^A letter/.test(n))).cells[0],r=document.createRange();r.selectNodeContents(c);return r.getBoundingClientRect().right-c.getBoundingClientRect().right};const c0=cut();
  fit0();await wait(150);b=ws();
  ok('24. dragged as far as it goes a column stays wide enough to take hold of; a double click fits it to its longest name',a[0]>=44&&a[0]<60&&c0>50&&cut()<=0&&b[0]<700,{a,b,c0,c1:cut()});
  {const d=node(homePath('DOCUMENTS')),B={};for(let i=0;i<N;i++)B['F'+String(i).padStart(5,'0')+'.TXT']='x';B['ZZ the longest name of them all, far below what is in view.txt']='x';d.XL165=B;
   t0=performance.now();X.openPath([...homePath('DOCUMENTS'),'XL165']);await frame();const ms=performance.now()-t0;await wait(300);a={s:stat(),ms:Math.round(ms)};t0=performance.now();fit0();await frame();a.fit=Math.round(performance.now()-t0);
   Q('.xc').scrollTop=1e9;await frame();await frame();await wait(80);const r=row('ZZ the longest name of them all, far below what is in view.txt'),g=document.createRange();g.selectNodeContents(r.cells[0]);a.cut=g.getBoundingClientRect().right-r.cells[0].getBoundingClientRect().right;
   ok('25. a folder of 20,001 items: opened in under 500 ms, all counted; fitted to its longest name, which is far below, in under 500 ms',a.ms<500&&a.fit<500&&/^20001 items/.test(a.s)&&a.cut<=0,a);await go(homePath('DOCUMENTS'));delete d.XL165;X.__ph.draw()}
  {const m=typeof xlcItem=='function'&&xlcItem();if(m)m[1]()}await wait(80);b=ws();a={kept:kept(),item:typeof xlcItem=='function'?xlcItem():0,cls:Q('.xc table').className};ok('26. Standard column widths (the right-click menu, once a column was sized): as they were',a.kept===null&&a.item===null&&!/xcolw/.test(a.cls)&&b.every((x,i)=>Math.abs(x-w0[i])<=1),{a,b,w0});
  {const was=S.lang,bad=[],seen={};click('Notes.txt');const w1=X.el.style.width;for(const l of ['es','pt','fr','de','ru','zh','ja','ko']){S.lang=l;setLang(l);X.__ph.draw();await wait(60);const s=stat(),q=line();seen[l]=s;if(/\b(items?|free|of|selected)\b/.test(s)||/[{}]/.test(s)||q.lines!=1)bad.push([l,s,q.lines])}
   S.lang=was;setLang(was||'en');X.el.style.width=w1;X.__ph.draw();await wait(60);ok('27. in every language of the desktop: its own words, still one line',!bad.length&&new Set(Object.values(seen)).size>=7,{bad,seen})}
  a=stat();ok('28. ...and back in English',/^\d+ items · 1 selected · 174\.0 GB free of 238\.0 GB$/.test(a),a);
 }catch(e){ok('the steps ran without an error',0,String(e&&e.stack||e))}return{checks:C}};
 const RS=s=>resolve(s,['C:']).join('/');
})();`;
module.exports = {STEPS, N, COUNT: 28};
