// 1.6.4 (docs/plan-1.6.4.md Part 20, item 6): phones and cameras in File Explorer (desktop/phone64.js): the steps taken in the desktop page,
// the same in Chromium (phone164_t.js), on Lite (iso/qt/webkit/phone164_ci.py) and in File Explorer's window on Native
// (iso/qt/native/phone164_t.js), against the same stand-in for rudolfd's phones requests (iso/qt/host/fixtures/phone_rd.py). rudolfd's
// events are handed to the page's own dispatcher (evDispatch: what events/wait and Native's shell both call). A module: STEPS is the page's
// code, as a string.
//   await __ph164() -> {checks: [[name, ok, detail]...]}  (14 steps)
//   await __ph164show() -> File Explorer at a phone that asks its own question first: its box, for a picture
// (no // comments in the page's code: Native's test gives it as one line)
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),PX='/media/phone-Pixel-8',CA='/media/phone-Canon-EOS',S=PX+'/Internal shared storage';
 const T=async o=>(await(await fetch('/api/test/phone',o?{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify(o)}:{headers:{'X-Rudolf-Token':RD.token}})).json());
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 let X=null;
 window.__ph164files=()=>T({reset:true,signed:true,locked:false,busy:[],full:false,
  phones:[{dev:'001-005',name:'Pixel 8',kind:'phone',how:'mtp',ask:1,total:128e9,free:40e9},{dev:'001-006',name:'Canon EOS',kind:'camera',how:'ptp',write:false,storages:['SD']}],
  files:{[S]:{dir:1},[S+'/DCIM']:{dir:1},[S+'/DCIM/a.jpg']:{size:3e6},[S+'/notes.txt']:{size:40},[CA+'/SD']:{dir:1},[CA+'/SD/IMG_1.JPG']:{size:5e6}}});
 const ev=o=>evDispatch('phone '+JSON.stringify(o));
 const side=()=>[...X.body.querySelectorAll('.xsi[data-phone]')].map(d=>d.querySelector('i').textContent+d.dataset.lab+(d.querySelector('.xej')?'⏏':''));
 const sideOf=dev=>X.body.querySelector('.xsi[data-phone="'+dev+'"]');
 const ready=()=>!!X.body.querySelector('.xc table')&&!/Reading the phone|Loading…/.test(X.body.querySelector('.xc').textContent);
 const rows=()=>[...X.body.querySelectorAll('.xc tr[data-k^="R:"]')].map(r=>r.dataset.k.slice(2)).sort().join();
 const empty=()=>(X.body.querySelector('.xc .xempty')||{}).textContent||'',stat=()=>X.body.querySelector('.stat').textContent,ad=()=>X.body.querySelector('.ad').value;
 const btn=c=>{const b=X.body.querySelector('.xrb '+c);return!!b&&b.style.display!='none'};
 const calls=async w=>(await T()).calls.filter(c=>c[1]==w);
 const exp=async()=>{if(X&&X.el.isConnected)return X;X=typeof OA=='object'&&OA.main&&OA.main.app=='explorer'?OA.main:explorer(homePath());await phLoad();await until(()=>sideOf('001-005'));return X};
 window.__ph164win=()=>X;
 window.__ph164show=async()=>{await __ph164files();await phLoad();await exp();sideOf('001-005').click();await until(()=>ad()==PX&&ready()&&/Allow/.test(empty()));await wait(300);
  const r=X.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)};
 window.__ph164=async function(){const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]);try{
  await __ph164files();await exp();let s=side();
  ok('1. File Explorer\'s sidebar has Phones: the phone and the camera plugged in, by name; nothing opened by itself',s.join('|')=='📱Pixel 8|📷Canon EOS'&&[...X.body.querySelectorAll('.xsh')].some(h=>h.textContent=='Phones')&&!(await calls('phones/open')).length,s);
  sideOf('001-005').click();let r=await until(()=>ad()==PX&&ready()&&/Allow/.test(empty()));
  ok('2. a click opens it (POST phones/open) and shows its folder at once; the phone asks first: the window says to unlock it and choose Allow',r&&(await calls('phones/open')).length==1&&empty()=='Unlock Pixel 8 and choose Allow (or Trust) on its screen: its files show here then.'&&side()[0]=='📱Pixel 8 (allow on the phone)⏏',{ad:ad(),empty:empty(),side:side()});
  await T({set:{'001-005':{state:'ready'}}});ev({a:'state',dev:'001-005'});r=await until(()=>ready()&&rows()=='Internal shared storage');
  ok('3. the phone allows it (rudolfd\'s event): its storages listed, the sidebar\'s name plain, with ⏏',r&&side()[0]=='📱Pixel 8⏏',{rows:rows(),side:side()});
  ok('4. at its top, where the storages are, nothing is made: New folder and Copy here not offered; Close (safe to remove) is',!btn('.rmk')&&!btn('.rpu')&&btn('.rej')&&X.body.querySelector('.xrb .rej').textContent=='⏏ Close (safe to remove)');
  await until(()=>ready()&&X.body.querySelector('tr[data-k="R:Internal shared storage"]'));X.body.querySelector('tr[data-k="R:Internal shared storage"]').ondblclick();r=await until(()=>ready()&&rows()=='DCIM,notes.txt');
  ok('5. inside a storage: its files, and New folder offered',r&&btn('.rmk')&&btn('.rdl'),rows());
  await until(()=>ready()&&X.body.querySelector('tr[data-k="R:notes.txt"]'));X.body.querySelector('tr[data-k="R:notes.txt"]').click();X.body.querySelector('.xrb .rdl').click();const q=await until(()=>(X.body.querySelector('.dlg')||{}).textContent);
  ok('6. Delete on a phone: final, said with rudolfd\'s reason, asked first',q=='Delete “notes.txt” from Pixel 8 for good?A phone has no Trash: what is deleted is gone for good. This cannot be undone.CancelDelete for good',q);
  [...X.body.querySelectorAll('.dlg button')].find(b=>b.textContent=='Cancel').click();
  sideOf('001-006').click();r=await until(()=>ad()==CA&&ready()&&rows()=='SD');
  ok('7. the camera (it cannot be written): opened at once, read only (no Delete, no New folder), Close offered',r&&!btn('.rdl')&&!btn('.rmk')&&btn('.rej'),{rows:rows()});
  await T({busy:['001-006']});await until(()=>ready()&&X.body.querySelector('.xrb .rej'));X.body.querySelector('.xrb .rej').click();r=await until(()=>/^Not closed/.test(stat()));
  ok('8. Close while a file on it is open: rudolfd\'s 409 said, still open',r&&stat()=='Not closed: A file on it is still open.'&&ad()==CA,stat());
  await T({busy:[]});await until(()=>ready()&&X.body.querySelector('.xrb .rej'));X.body.querySelector('.xrb .rej').click();r=await until(()=>ad()!=CA&&/was closed/.test(stat()));
  ok('9. ...closed: the window goes to the home and says it can be taken out; no ⏏ in the sidebar',r&&stat()=='Canon EOS was closed: it can be taken out.'&&side()[1]=='📷Canon EOS',{stat:stat(),side:side()});
  await T({phones:[{dev:'001-005',name:'Pixel 8',kind:'phone',how:'mtp'},{dev:'001-006',name:'Canon EOS',kind:'camera',how:'ptp',fail:'the camera did not answer: unplug it and plug it in again'}]});
  sideOf('001-006').click();r=await until(()=>/did not answer/.test(stat()));
  ok('10. one that cannot be opened: rudolfd\'s reason said, the sidebar says so; a click tries again',r&&stat()=='The camera did not answer: unplug it and plug it in again.'&&(await until(()=>side()[1]=='📷Canon EOS (could not be opened)')),{stat:stat(),side:side()});
  sideOf('001-006').click();await until(async()=>(await calls('phones/open')).length==4);ok('11. ...tried again',(await calls('phones/open')).length==4);
  await T({locked:true});await phLoad();sideOf('001-006').click();r=await until(()=>/locked/.test(stat()));
  ok('12. the screen locked (a phone held, Part 13): not opened, rudolfd\'s reason said; the sidebar says it opens after the unlock',r&&stat()=='The screen is locked.'&&/opens once the screen is unlocked/.test(sideOf('001-006').title),{stat:stat(),title:sideOf('001-006').title});
  await T({locked:false,full:true});sideOf('001-006').click();r=await until(()=>/Too many/.test(stat()));
  ok('13. four open already: rudolfd\'s reason said',r&&stat()=='Too many phones are open: close one first.',stat());
  await T({full:false});sideOf('001-005').click();await until(()=>ad().startsWith(PX));await T({unplug:['001-005']});ev({a:'remove',dev:'001-005'});
  r=await until(()=>!ad().startsWith(PX)&&/no longer plugged in/.test(stat()));
  ok('14. the phone taken out while open: its window goes to the home and says so; gone from the sidebar',r&&stat()=='Pixel 8 is no longer plugged in.'&&side().join()=='📷Canon EOS (could not be opened)',{stat:stat(),side:side(),ad:ad()});
  }catch(e){ok('the steps went on after '+C.length,0,String(e&&e.stack||e))}return{checks:C}}})();1`;
module.exports = {STEPS};
