// 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): files by Bluetooth (desktop/btfiles64.js): the steps taken in the desktop page, the same in
// Chromium (btfiles164_t.js), on Lite (iso/qt/webkit/btfiles164_ci.py) and in File Explorer's window on Native (iso/qt/native/btfiles164_t.js),
// against the same stand-in for rudolfd's bt/files requests (iso/qt/host/fixtures/btfiles_rd.py). rudolfd's events are handed to the page's own
// dispatcher (evDispatch: what events/wait and Native's shell both call). The right-click menu's items are read where files25.js gives them
// to cmenu (Native's shell draws that menu itself), and the item chosen there. A module: STEPS is the page's code, as a string.
//   await __bt164() -> {checks: [[name, ok, detail]...]}  (16 steps)
//   await __bt164show() -> the transfers' window with a file sent, one under way, one offered and one received: its box, for a picture
// (no // comments in the page's code: Native's test gives it as one line)
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),D='/media/btstick',P1='AA:BB:CC:DD:EE:01';
 const T=async o=>(await(await fetch('/api/test/btfiles',o?{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify(o)}:{headers:{'X-Rudolf-Token':RD.token}})).json());
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 const ev=(id,dir,state)=>evDispatch('btfile '+JSON.stringify({id,dir,state}));
 const calls=async w=>(await T()).calls.filter(c=>c[1]==w);
 let X=null;const N=[];
 if(!window.__bt164n){window.__bt164n=1;const on=notify;notify=function(t,b,o){N.push(t+' | '+b);return on.apply(this,arguments)}}
 window.__bt164N=N;
 window.__bt164files=()=>T({reset:true,acct:typeof hdOn=='function'&&hdOn()?HD.acct:''});
 const exp=async()=>{if(X&&X.el.isConnected)return X;X=typeof OA=='object'&&OA.main&&OA.main.app=='explorer'?OA.main:explorer(homePath());X.openRemote({dev:'btstick',root:D,path:D,label:'STICK'});
  if(!await until(()=>X.body.querySelector('tr[data-k="R:a.txt"]'),10000)){X.openRemote({dev:'btstick',root:D,path:D,label:'STICK'});await until(()=>X.body.querySelector('tr[data-k="R:a.txt"]'),10000)}return X};
 window.__bt164win=()=>X;
 const menu=async names=>{await exp();await until(()=>names.every(n=>X.body.querySelector('tr[data-k="R:'+n+'"]')));const rs=names.map(n=>X.body.querySelector('tr[data-k="R:'+n+'"]'));rs[0].click();for(const r of rs.slice(1))r.dispatchEvent(new MouseEvent('click',{bubbles:true,ctrlKey:true}));
  const o=cmenu;let got=null;cmenu=function(x,y,items){got=items;cmenu=o;return document.createElement('div')};const b=rs[0].getBoundingClientRect();
  rs[0].dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:b.left+30,clientY:b.top+5}));cmenu=o;return(got||[]).find(i=>i&&i[0]=='Send to Bluetooth device…')};
 const sendW=()=>wins.find(w=>w.__btfs&&w.el.isConnected),trW=()=>wins.find(w=>w.__btf&&w.el.isConnected);
 const shut=()=>wins.filter(w=>(w.__btfs||w.__btf)&&w.el.isConnected).forEach(w=>w.close());
 const rowOf=id=>{const W=trW();return W&&W.body.querySelector('.btfx[data-id="'+id+'"]')},rowT=id=>{const r=rowOf(id);return r?r.querySelector('small').textContent:''},rowB=id=>{const r=rowOf(id);return r?[...r.querySelectorAll('button')].map(b=>b.textContent).join():''};
 const bmsg=()=>sendW()?sendW().body.querySelector('.bsm').textContent:'',devs=()=>sendW()?[...sendW().body.querySelectorAll('.bsdv')].map(l=>l.textContent+(l.querySelector('input').checked?'*':'')).join():'';
 const out=async()=>{const t=(await T()).transfers.find(t=>t.dir=='out');return t};
 window.__bt164show=async()=>{shut();await __bt164files();const now=Date.now();
  await T({offer:{id:'0000000a',name:'holiday.jpg',size:2400000,device:'Pixel 8',t:now-1000}});
  await T({offer:{id:'0000000b',name:'report.pdf',size:512000,device:'Pixel 8',t:now-2000}});await T({set:{'0000000b':{state:'done',done:512000,path:'/persist/accounts/x/Downloads/report.pdf'}}});
  await T({offer:{id:'0000000c',name:'song.mp3',size:4000000,device:'Galaxy S24',t:now-3000}});await T({set:{'0000000c':{dir:'out',state:'active',done:1000000,n:2,of:3}}});
  await btfLoad();const W=btfWin();await until(()=>rowOf('0000000c')&&rowOf('0000000a'));await wait(300);const r=W.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)};
 window.__bt164=async function(){const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]);try{
  shut();await __bt164files();await exp();await btfLoad();
  let it=await menu(['a.txt']);
  ok('1. a file of a drive: its right-click menu has Send to Bluetooth device…, offered',it&&it[2]===true&&it[3].icon=='🔵',it&&it.slice(2));
  it=await menu(['pics']);ok('2. a folder alone: the item there, not offered',it&&it[2]===false,it&&it[2]);
  it=await menu(['a.txt']);it[1]();let r=await until(()=>sendW()&&devs());
  ok('3. the window lists the paired devices that take files (GET bt/files/devices): Pixel 8, chosen as the only one; the headphones not',r&&devs()=='📱Pixel 8*'&&sendW().body.querySelector('.bsw').textContent=='“a.txt”'&&!sendW().body.querySelector('.bss').disabled,{devs:devs()});
  sendW().body.querySelector('.bss').click();r=await until(()=>!sendW()&&trW()&&(async()=>{const t=await out();return t&&rowOf(t.id)})());
  const s1=(await calls('bt/files/send'))[0],t1=await out();
  ok('4. Send: POST bt/files/send?mac= with the file\'s path a line; the window closes and the transfers\' window shows it connecting',r&&s1&&s1[2]=='mac='+encodeURIComponent(P1)&&s1[3]==D+'/a.txt'&&rowT(t1.id)=='To Pixel 8 · Connecting to Pixel 8…'&&rowB(t1.id)=='Stop',{s1,row:t1&&rowT(t1.id)});
  await T({set:{[t1.id]:{state:'waiting'}}});ev(t1.id,'out','waiting');r=await until(()=>rowT(t1.id)=='To Pixel 8 · Accept it on Pixel 8');
  ok('5. rudolfd\'s btfile event: read again; "Accept it on Pixel 8"',r,rowT(t1.id));
  await T({set:{[t1.id]:{state:'active',done:1024}}});ev(t1.id,'out','active');r=await until(()=>/^To Pixel 8 · Sending… 1\.0 KB of 2\.0 KB$/.test(rowT(t1.id))&&Math.abs(rowOf(t1.id).querySelector('progress').value-.5)<.01);
  await T({set:{[t1.id]:{done:2048}}});const r2=await until(()=>/2\.0 KB of 2\.0 KB/.test(rowT(t1.id)),4000);
  ok('6. under way: its progress, read again about once a second while the window is open (no event)',r&&r2,rowT(t1.id));
  const n0=N.length;await T({set:{[t1.id]:{state:'done'}}});ev(t1.id,'out','done');r=await until(()=>rowT(t1.id)=='To Pixel 8 · Sent'&&N.length>n0);
  ok('7. sent: the row says so, with no Stop; one notification',r&&rowB(t1.id)==''&&N.slice(n0).join()=='Sent by Bluetooth | a.txt sent to Pixel 8.',{row:rowT(t1.id),n:N.slice(n0)});
  ev(t1.id,'out','done');await wait(400);ok('8. the same event again: no second notification',N.length==n0+1,N.slice(n0));
  shut();await T({busy:true});it=await menu(['a.txt','b.jpg','pics']);it[1]();r=await until(()=>sendW()&&devs());const sw=sendW();
  ok('9. two files and a folder: "2 files", the folder said to be left out',it[2]===true&&sw.body.querySelector('.bsw').textContent=='2 files: a.txt, b.jpg'&&sw.body.querySelector('.bsn').textContent=='Folders are not sent: make a ZIP file of one to send it.',[sw.body.querySelector('.bsw').textContent,sw.body.querySelector('.bsn').textContent]);
  sw.body.querySelector('.bss').click();r=await until(()=>/^Three/.test(bmsg()));const s2=(await calls('bt/files/send')).pop();
  ok('10. three under way already: rudolfd\'s 429 said in its words, the window kept',r&&bmsg()=='Three transfers are under way: wait for one to end.'&&s2[3]==D+'/a.txt\n'+D+'/b.jpg'&&!!sendW(),{m:bmsg(),s2});
  await T({busy:false,gone:[D+'/b.jpg']});sw.body.querySelector('.bss').click();r=await until(()=>/not there/.test(bmsg()));
  ok('11. a file gone meanwhile: rudolfd\'s 404 said',r&&bmsg()=='A file is not there any more.',bmsg());
  await T({gone:[],locked:true});sw.body.querySelector('.bss').click();r=await until(()=>/locked/.test(bmsg()));
  ok('12. the screen locked: rudolfd\'s 423 said',r&&bmsg()=='The screen is locked.',bmsg());
  await T({locked:false,devices:[{mac:'AA:BB:CC:DD:EE:02',name:'Headphones',takes:false}]});shut();it=await menu(['a.txt']);it[1]();r=await until(()=>sendW()&&/No paired/.test(sendW().body.querySelector('.bsd').textContent));
  ok('13. no paired device takes files: said, with Settings › Bluetooth; Send not offered',r&&sendW().body.querySelector('.bsd').textContent=='No paired device takes files. Pair a phone in Settings › Bluetooth first.Settings › Bluetooth'&&sendW().body.querySelector('.bss').disabled,sendW()&&sendW().body.querySelector('.bsd').textContent);
  shut();await T({reset:true,acct:typeof hdOn=='function'&&hdOn()?HD.acct:''});await T({offer:{id:'00000001',name:'photo.jpg',size:2048,file:'x'.repeat(2048),device:'Pixel 8'}});
  ev('00000001','in','asking');btfWin();r=await until(()=>rowB('00000001')=='Don’t accept,Accept');const box=document.querySelector('.btf64q'),app=typeof ONEAPP!='undefined'&&!!ONEAPP;
  ok('14. a file offered: in the transfers\' window with Accept, and asked at the bottom right ("Accept “photo.jpg” (2.0 KB) from Pixel 8?"), by the page, or on the native desktop by its shell',r&&rowT('00000001')=='From Pixel 8 · Waiting for your answer'&&(app?!box:box&&box.children[1].textContent=='Accept “photo.jpg” (2.0 KB) from Pixel 8?'),{row:rowT('00000001'),box:box&&box.textContent,app});
  const n1=N.length;[...rowOf('00000001').querySelectorAll('button')].find(b=>b.textContent=='Accept').click();r=await until(async()=>(await calls('bt/files/answer')).length&&!document.querySelector('.btf64q')&&rowT('00000001')=='From Pixel 8 · Receiving… 0 B of 2.0 KB');
  const t2=(await T()).transfers[0];await T({set:{'00000001':{state:'done',done:2048,path:t2.path||'/persist/accounts/x/Downloads/photo.jpg'}}});ev('00000001','in','done');
  const r3=await until(()=>rowT('00000001')=='From Pixel 8 · Received: in Downloads'&&N.length>n1);
  ok('15. Accept (POST bt/files/answer?id=&ok=1): the box goes; received: Open and Show in folder, one notification',r&&r3&&(await calls('bt/files/answer'))[0][2]=='id=00000001&ok=1'&&rowB('00000001')=='Open,Show in folder'&&N.slice(n1).join()=='📥 Received by Bluetooth | photo.jpg from Pixel 8 is in Downloads.',{row:rowT('00000001'),b:rowB('00000001'),n:N.slice(n1)});
  const ex=NETC.dl.exe;NETC.dl.exe='block';await T({offer:{id:'00000002',name:'setup.exe',size:10,file:'MZ',device:'Pixel 8'}});ev('00000002','in','asking');await until(()=>rowB('00000002'));
  [...rowOf('00000002').querySelectorAll('button')].find(b=>b.textContent=='Accept').click();await until(async()=>(await calls('bt/files/answer')).length==2);
  const t3=(await T()).transfers.find(t=>t.id=='00000002'),n2=N.length;await T({set:{'00000002':{state:'done',done:10,path:t3.path||'/persist/accounts/x/Downloads/setup.exe'}}});ev('00000002','in','done');
  r=await until(async()=>N.length>n2+1&&(await calls('fs/delete')).length);
  NETC.dl.exe=ex;ok('16. a program file received: checked as a download is (Settings › Network › Downloads set to block program files): deleted (POST fs/delete), said',r&&(await calls('fs/delete'))[0][2]=='path='+encodeURIComponent(t3.path||'/persist/accounts/x/Downloads/setup.exe')&&N.slice(n2).some(x=>x=='Bluetooth file deleted | setup.exe from Pixel 8: Files of type .EXE can run programs on the computer and are not allowed.'),N.slice(n2));
  }catch(e){ok('the steps went on after '+C.length,0,String(e&&e.stack||e))}return{checks:C}}})();1`;
module.exports = {STEPS};
