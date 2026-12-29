// 1.6.4 (docs/plan-1.6.4.md Part 20, item 4): live updates in File Explorer (desktop/fswatch64.js): the steps taken in the desktop page, the
// same in Chromium (fswatch164_t.js), on Lite (iso/qt/webkit/fswatch164_ci.py) and in File Explorer's window on Native
// (iso/qt/native/fswatch164_t.js), against the same stand-in for rudolfd's fs/watch (iso/qt/host/fixtures/fswatch_rd.py), which tells the
// streams what changed as rudolfd does when a Linux app changes a file. A module: STEPS is the page's code, as a string.
//   await __fw164() -> {checks: [[name, ok, detail]...]}  (13 steps; the 14th, the window closed, is the caller's: on Native that ends the page)
//   await __fw164show() -> the window, with what step 5 shows ("sub" deleted): its box, for a picture
// (no // comments in the page's code: Native's test gives it as one line)
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),D='/media/st2',SH='/media/share';
 const T=async o=>(await(await fetch('/api/test/fswatch',o?{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify(o)}:{headers:{'X-Rudolf-Token':RD.token}})).json());
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 let X=null;
 const rows=()=>[...X.body.querySelectorAll('.xc tr[data-k^="R:"]')].map(r=>r.dataset.k.slice(2)).sort().join();
 const has=n=>rows().split(',').includes(n),stat=()=>X.body.querySelector('.stat').textContent,ad=()=>X.body.querySelector('.ad').value;
 const live=async()=>{const t=await T();return t.open.map(i=>t.calls[i])};
 const streamWith=async(ps,no)=>until(async()=>{const o=await live();return o.length==1&&ps.every(p=>o[0].folders.includes(p))&&!(no||[]).some(p=>o[0].folders.includes(p))?o[0]:null});
 const use=async()=>{await wait(2100);X.body.querySelector('.stat').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))};
 window.__fw164files=()=>T({slots:3,deny:[],remote:[SH],fail:null,put:{[D]:{dir:1},[D+'/a.txt']:{size:10},[D+'/sub']:{dir:1},[D+'/sub/b.txt']:{size:5},[SH]:{dir:1},[SH+'/s.txt']:{size:3}}});
 const exp=async()=>{if(X&&X.el.isConnected)return X;X=typeof OA=='object'&&OA.main&&OA.main.app=='explorer'?OA.main:explorer(homePath());X.openRemote({dev:'st2',root:D,path:D,label:'STICK2'});
  await until(()=>X.body.querySelector('tr[data-k="R:a.txt"]'));return X};
 window.__fw164win=()=>X;
 window.__fw164=async function(){const C=[],ok=(n,c,d)=>(window.__fwlog&&console.log("STEP",n,c,JSON.stringify(d)),C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]));
  await __fw164files();await exp();let s=await streamWith([D]);const desk=typeof fwDesk=='function'?fwDesk():'';
  ok('1. File Explorer at a drive: one stream for the page, with the drive\'s folder'+(desk?' and the desktop\'s':''),s&&(!desk||s.folders[0]==desk),{s,desk});
  (await until(()=>X.body.querySelector('tr[data-k="R:a.txt"]'))).click();let loading=0;const mo=new MutationObserver(()=>{if(/Loading…/.test(X.body.textContent))loading=1});mo.observe(X.body,{subtree:true,childList:true,characterData:true});
  await T({put:{[D+'/new.txt']:{size:7}}});let r=await until(()=>has('new.txt'),3000);mo.disconnect();
  ok('2. a file a Linux app saves on the drive shows at once, without "Loading…", the selection kept',r&&!loading&&X.body.querySelector('tr[data-k="R:a.txt"]').classList.contains('s')&&rows()=='a.txt,new.txt,sub',{rows:rows(),loading});
  const n0=(await T()).calls.length;X.body.querySelector('.stat').dispatchEvent(new KeyboardEvent('keydown',{key:'t',ctrlKey:true,bubbles:true}));X.openRemote({dev:'st2',root:D,path:D+'/sub',label:'STICK2'});
  await until(()=>has('b.txt'));s=await streamWith([D,D+'/sub']);let t=await T();const old=t.calls.slice(0,n0).filter(c=>c.status==200).at(-1);
  ok('3. a second tab: the new stream asked for first, the old one closed after it; one stream for both tabs\' folders',s&&old&&old.closed&&old.closed>=s.open&&t.open.length==1&&X.body.querySelectorAll('.xtab').length==2,{s,old,open:t.open});
  await T({put:{[D+'/sub/c.txt']:{size:1}}});r=await until(()=>has('c.txt'),3000);ok('4. ...a file made in the tab in view shows at once',r&&rows()=='b.txt,c.txt',rows());
  await T({del:[D+'/sub']});r=await until(()=>ad()==D&&has('a.txt'),3000);
  ok('5. the folder in view deleted: the window goes up a level and says why',r&&!has('sub')&&stat()=='“sub” was deleted: this is the folder it was in.',{ad:ad(),rows:rows(),stat:stat()});
  await T({put:{[D+'/m']:{dir:1}}});await until(()=>has('m'));X.openRemote({dev:'st2',root:D,path:D+'/m',label:'STICK2'});await streamWith([D+'/m']);await T({move:[D+'/m',D+'/m2']});r=await until(()=>ad()==D&&has('m2'),3000);
  ok('6. moved or renamed: up a level, said so, the new name there',r&&!has('m')&&stat()=='“m” was moved or renamed: this is the folder it was in.',{ad:ad(),rows:rows(),stat:stat()});
  await streamWith([D],[D+'/m']);let n1=(await T()).calls.length;await T({send:{end:'again'}});r=await until(async()=>{const t=await T();return t.calls.length>n1&&t.open.length==1&&t.calls.at(-1).status==200},3000);
  ok('7. "end":"again" (an hour is over): asked again at once, for the same folders',r&&JSON.stringify((await T()).calls.at(-1).folders)==JSON.stringify((await T()).calls[n1-1].folders),{c:(await T()).calls.slice(n1-2).map(c=>[c.status,c.folders.length,c.open,c.closed,c.how]),fw:typeof FW=='object'?[[...FW.st.values()].map(s=>[s.key,s.ready]),[...FW.nx.values()].map(s=>s.key),[...FW.off]]:null});
  n1=(await T()).calls.length;const t0=Date.now();await T({drop:'all'});r=await until(async()=>{const t=await T();return t.calls.length>n1&&t.open.length==1},6000);const took=Date.now()-t0;
  ok('8. the answer ends without an end line (rudolfd started again): asked again after a pause',r&&took>1500,{took});
  await T({slots:1});n1=(await T()).calls.length;X.openRemote({dev:'st2',root:D,path:D+'/m2',label:'STICK2'});s=await streamWith([D+'/m2']);t=await T();
  ok('9. the computer\'s streams all taken, one by this page: its old one given up first, then the new one had',s&&t.calls.slice(n1).map(c=>c.status).join()=='429,200'&&t.open.length==1,t.calls.slice(n1-1).map(c=>[c.status,c.folders.length,c.open,c.closed,c.how]));
  await T({slots:0});n1=(await T()).calls.length;X.body.querySelector('.up').click();r=await until(async()=>{const t=await T();return t.calls.length>=n1+2&&!t.open.length},4000);
  await T({put:{[D+'/late.txt']:{size:2}}});await wait(900);const before=has('late.txt');await use();r=await until(()=>has('late.txt'),3000);
  ok('10. no stream to be had (429): nothing live; the folder read again when the window is used',!before&&r&&(await T()).calls.slice(n1).every(c=>c.status==429),{before,rows:rows(),c:(await T()).calls.slice(n1).map(c=>c.status)});
  await T({slots:3});X.openRemote({dev:'share',root:SH,path:SH,label:'SHARE',share:1});s=await streamWith([SH]);t=await T();
  const rl=s&&t.lines[s.id]&&t.lines[s.id][0];ok('11. the folders changed again: asked again and had; a share said to be "remote"',s&&rl&&rl.ready&&rl.folders.some(f=>f.path==SH&&f.remote===true),rl);
  await until(()=>X.body.querySelector('tr[data-k="R:s.txt"]'));await T({quiet:1,put:{[SH+'/t.txt']:{size:4}}});await wait(900);const b2=has('t.txt');await use();r=await until(()=>has('t.txt'),3000);
  ok('12. a share: another computer\'s change (rudolfd cannot see it) shown when the window is used',!b2&&r,{b2,rows:rows()});
  X.body.querySelectorAll('.xtab')[0].click();await until(()=>ad()==D);await streamWith([D,SH]);await T({unmount:D});r=await until(()=>!/^\/media/.test(ad()),3000);
  ok('13. the drive removed: the window at the home, saying the drive is no longer there',r&&stat()=='STICK2 is no longer there.'&&!X.body.querySelector('tr[data-k^="R:"]'),{ad:ad(),stat:stat()});
  return{checks:C}};
 window.__fw164show=async()=>{await __fw164files();await exp();X.openRemote({dev:'st2',root:D,path:D+'/sub',label:'STICK2'});await until(()=>has('b.txt'));await streamWith([D+'/sub']);await T({del:[D+'/sub']});await until(()=>ad()==D&&/deleted/.test(stat()));
  await wait(300);const r=X.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)}})();1`;
module.exports = {STEPS};
