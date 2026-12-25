// 1.6.4 (docs/plan-1.6.4.md Part 20, item 9): File Explorer's one sidebar (desktop/files25.js drawSide): the steps taken in the desktop
// page, the same in Chromium (side164_t.js), on Lite (iso/qt/webkit/side164_ci.py) and in File Explorer's window on Native
// (iso/qt/native/side164_t.js), against the same stand-in for everything the sidebar asks of rudolfd at once (phones, clouds, drives,
// discs, open shares, fs/search: iso/qt/host/fixtures/side_rd.py). rudolfd's events are handed to the page's own dispatcher (evDispatch:
// what events/wait and Native's shell both call). A module: STEPS is the page's code, as a string.
//   await __sd164() -> {checks: [[name, ok, detail]...]}  (15 checks)
//   await __sd164show() -> File Explorer with every section filled: its box, for a picture
// (no // comments in the page's code: Native's test gives it as one line)
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),PX='/media/phone-Pixel-8',HC='/media/cloud-Home-cloud',NAS='/media/cloud-NAS',SH='/run/rudolf/shares/1001/5f3c2b1a0e9d8c7b',ST='/media/sdb1',ID1='a1b2c3d4e5f60718',ID2='0f1e2d3c4b5a6978';
 const ORDER=['Home','Favourites','This computer','Drives','Phones','Network','Cloud','Trash'];
 const T=async o=>(await(await fetch('/api/test/side',o?{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify(o)}:{headers:{'X-Rudolf-Token':RD.token}})).json());
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 const PHONES=[{dev:'001-005',name:'Pixel 8',kind:'phone',how:'mtp'},{dev:'001-006',name:'Canon EOS',kind:'camera',how:'ptp',write:false,storages:['SD']}];
 window.__sd164files=()=>{const dd=node(homePath('DOCUMENTS'));if(dd&&dd['ZQSIDE-C.TXT']==null)dd['ZQSIDE-C.TXT']='side164';return T({reset:true,
  disks:[{name:'sdb',removable:true,model:'Test stick',partitions:[{name:'sdb1',label:'STICK',mount:ST,fs:'vfat',bytes:8589934592}]}],
  discs:[{dev:'sr0',model:'DVD-RW drive',usb:false,media:'dvd',kind:'data',label:'PHOTOS',fs:'iso9660',path:'/media/sr0'}],
  shares:[{id:'5f3c2b1a0e9d8c7b',server:'nas164.local',share:'docs',user:'ann',ver:'3.0',encrypted:true,guest:false,ip:'192.168.64.2',path:SH}],
  search:{[ST]:[{p:'zqside-stick.txt',dir:false,size:10,mtime:1.75e12}],[PX]:[{p:'Internal shared storage',dir:true,size:0,mtime:1.75e12},{p:'Internal shared storage/Documents',dir:true,size:0,mtime:1.75e12},{p:'Internal shared storage/Documents/zqside-phone.pdf',dir:false,size:2048,mtime:1.75e12}],
   [SH]:[{p:'team',dir:true,size:0,mtime:1.75e12},{p:'team/zqside-share.odt',dir:false,size:4096,mtime:1.75e12}],[HC]:[{p:'zqside-cloud.txt',dir:false,size:40,mtime:1.75e12}],[NAS]:[{p:'zqside-nas.txt',dir:false,size:40,mtime:1.75e12}]},
  phone:{reset:true,signed:true,locked:false,busy:[],full:false,phones:PHONES,set:{'001-005':{state:'ready'}},files:{[PX+'/notes.txt']:{size:40},[PX+'/Internal shared storage']:{dir:1},[PX+'/Internal shared storage/Documents']:{dir:1},[PX+'/Internal shared storage/Documents/zqside-phone.pdf']:{size:2048}}},
  cloud:{reset:true,who:'account',busy:[],full:false,clouds:[{id:ID1,kind:'nextcloud',name:'Home cloud',server:'https://cloud.example.org/',url:'https://cloud.example.org/remote.php/dav/files/ann/',user:'ann'},
   {id:ID2,kind:'webdav',name:'NAS',server:'https://nas.example.net/dav/',url:'https://nas.example.net/dav/',user:'ann'}],set:{[ID1]:{state:'ready'}}}})};
 const reload=async()=>{await phLoad();await clLoad();await netOpenList();EXPL.forEach(f=>f())};
 let X=null;
 const heads=W=>[...(W||X).body.querySelectorAll('.xside .xsh')].map(h=>h.textContent);
 const rowsOf=(t,W)=>{const g=(W||X).body.querySelector('.xside .xsg[data-sec="'+t+'"]');return g?[...g.querySelectorAll('.xsi')].map(d=>d.dataset.lab):null};
 const grp=t=>X.body.querySelector('.xside .xsg[data-sec="'+t+'"]');
 const inOrder=h=>{const k=h.filter(x=>ORDER.includes(x));return k.every((x,i)=>i==0||ORDER.indexOf(k[i-1])<ORDER.indexOf(x))&&h.slice(0,k.length).join()==k.join()};
 const stat=()=>X.body.querySelector('.stat').textContent,ad=()=>X.body.querySelector('.ad').value;
 const calls=async w=>(await T()).calls.filter(c=>c[1]==w);
 const exp=async()=>{if(X&&X.el.isConnected)return X;X=typeof OA=='object'&&OA.main&&OA.main.app=='explorer'?OA.main:explorer(homePath());await reload();await until(()=>grp('Phones')&&grp('Cloud')&&rowsOf('Drives').length>=3);return X};
 const search=async q=>{X.xNetApi.home();await until(()=>{const rw=[...X.body.querySelectorAll('.xc tr[data-k]')];return rw.length&&!rw.every(r=>(r.dataset.n||'').toLowerCase().includes(q.toLowerCase()))},5000);await wait(150);   /* (the home view first: an earlier search's results, still drawn, would satisfy the wait below at once) */const d=X.body.querySelector('.deep');if(!d.checked){d.checked=true;d.onchange({target:d})}const s=X.body.querySelector('.sr');s.value=q;s.oninput({target:s});
  return until(()=>{const b=X.body.querySelector('.xsrch');const rw=[...X.body.querySelectorAll('.xc tr[data-k]')];return b&&!/Looking|Searching|Stop/.test(b.textContent)&&rw.length>=5&&rw.every(r=>(r.dataset.n||'').toLowerCase().includes(q.toLowerCase()))},15000)};   /* (results only: the home view's own folders, also 5 and more, satisfied it before the search began on GitHub's slower runner) */
 const res=()=>[...X.body.querySelectorAll('.xc tr[data-k]')].map(r=>({n:r.dataset.n,sub:((r.querySelector('small')||{}).textContent||'').trim()}));
 const dbl=n=>{const r=[...X.body.querySelectorAll('.xc tr[data-k]')].find(r=>r.dataset.n==n);if(!r)throw new Error('no row '+n+' among ['+[...X.body.querySelectorAll('.xc tr[data-k]')].map(r=>r.dataset.n).join(',')+'] at '+X.body.querySelector('.ad').value+' ('+X.body.querySelector('.stat').textContent+')');r.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));return!!r};
 window.__sd164win=()=>X;
 window.__sd164show=async()=>{try{cmenuClose()}catch(e){}await __sd164files();const k=homePath('DOCUMENTS');if(!isFav(k))favToggle(k);await exp();await reload();X.xNetApi.home();
  await until(()=>grp('Phones')&&rowsOf('Drives').length>=3&&rowsOf('Network').length>=2);await wait(400);const r=X.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)};
 window.__sd164=async function(){const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]);try{
  await __sd164files();const fk=homePath('DOCUMENTS');if(!isFav(fk))favToggle(fk);await exp();await reload();
  let h=await until(()=>{const v=heads();return v.slice(0,8).join()==ORDER.join()&&v});
  ok('1. one sidebar, its sections in order: Home, Favourites, This computer, Drives, Phones, Network, Cloud, Trash',h&&inOrder(h),heads());
  const tc=rowsOf('This computer'),tr=rowsOf('Trash');
  ok('2. This computer: C: and Programs; the Trash a section of its own, the last of the eight, its one row',tc.join()=='Rudolf OS (C:),Programs'&&tr.join()=='Trash'&&heads().indexOf('Trash')==7,{tc,tr});
  const dr=await until(()=>{const r=rowsOf('Drives');return r.length>=3&&r});
  ok('3. Drives: the USB stick, Games and the disc in its drive, all in Drives (the disc no longer after Network)',dr&&dr.join('|')=='STICK (8.0 GB)|Games (Emu library)|PHOTOS — data disc (sr0)'&&!grp('Network').querySelector('.xsi[data-lab^="PHOTOS"]'),dr);
  ok('4. Phones, Network, Cloud: each its own rows, in their sections',rowsOf('Phones').join('|')=='Pixel 8|Canon EOS'&&rowsOf('Network').join('|')=='Network|\\\\nas164.local\\docs'&&rowsOf('Cloud').join('|')=='Home cloud|NAS|Add a cloud…',[rowsOf('Phones'),rowsOf('Network'),rowsOf('Cloud')]);
  const t0=trash;let hit=0;trash=function(){hit++};grp('Trash').querySelector('.xsi').click();trash=t0;
  ok('5. the Trash row opens the Trash (every drive\'s) and takes what is dropped on it',hit==1&&typeof grp('Trash').querySelector('.xsi').ondrop=='function',hit);
  favToggle(fk);await T({phone:{unplug:['001-005','001-006']}});evDispatch('phone {"a":"remove","dev":"001-005"}');
  h=await until(()=>{const v=heads();return!v.includes('Phones')&&!v.includes('Favourites')&&v});
  ok('6. nothing in a section, no section: no favourites and no phone plugged in, neither Favourites nor Phones (not just empty headings)',h&&inOrder(h)&&!grp('Phones')&&!grp('Favourites')&&h.slice(0,6).join()=='Home,This computer,Drives,Network,Cloud,Trash',heads());
  await T({phone:{phones:PHONES,set:{'001-005':{state:'ready'}}}});evDispatch('phone {"a":"open","dev":"001-005"}');
  h=await until(()=>{const v=heads();return v.includes('Phones')&&v});
  ok('7. a phone plugged in (rudolfd\'s event): Phones comes back in its place, between Drives and Network',h&&inOrder(h)&&h.indexOf('Phones')==h.indexOf('Drives')+1&&h.indexOf('Network')==h.indexOf('Phones')+1,heads());
  let r=await search('zqside');const rs=res(),names=rs.map(x=>x.n).sort().join(),asked=(await calls('fs/search')).map(c=>decodeURIComponent((c[2].match(/path=([^&]*)/)||[])[1]||''));
  ok('8. Everywhere finds what is reachable: C:\'s, the stick\'s, the open phone\'s, the open share\'s and the ready cloud\'s',r&&names=='ZQSIDE-C.TXT,zqside-cloud.txt,zqside-phone.pdf,zqside-share.odt,zqside-stick.txt',{names,asked});
  ok('9. ...said where each is; a closed cloud or phone is neither opened nor searched',rs.some(x=>x.n=='zqside-phone.pdf'&&x.sub=='Pixel 8 › Internal shared storage\\Documents')&&rs.some(x=>x.n=='zqside-share.odt'&&x.sub=='\\\\nas164.local\\docs › team')&&rs.some(x=>x.n=='zqside-cloud.txt'&&x.sub=='Home cloud › (top)')&&!asked.includes(NAS)&&!asked.some(p=>/Canon/.test(p))&&!(await calls('cloud/open')).length&&!(await calls('phones/open')).length,{rs,asked});
  const rej=()=>(X.body.querySelector('.xrb .rej')||{}).textContent;dbl('zqside-phone.pdf');r=await until(()=>ad()==PX+'/Internal shared storage/Documents'&&rej());
  ok('10. a result on the phone opens its folder there, as the phone\'s own pane (its Close)',r&&rej()=='⏏ Close (safe to remove)',{ad:ad(),rej:rej()});
  /* (8, 9 and 14 failed now and then on GitHub: a redraw within the 0.2 s after a key -- a drive's or a phone's event -- put the old, empty words back) */
  {X.xNetApi.home();await wait(300);const s=X.body.querySelector('.sr');s.value='zqtyped';s.oninput({target:s});EXPL.forEach(f=>f());const at=s.value;await wait(400);const now=s.value;s.value='';s.oninput({target:s});await wait(300);
   ok('9b. a redraw just after a key: the words typed stay in the search box and are searched',at=='zqtyped'&&now=='zqtyped',{at,now})}
  await search('zqside');dbl('zqside-cloud.txt');r=await until(()=>ad()==HC&&rej());
  ok('11. a result in the cloud opens the cloud\'s pane (its Close), a result on the share the share\'s',r&&rej()=='⏏ Close'&&(await search('zqside'),dbl('zqside-share.odt'),await until(()=>ad()=='\\\\nas164.local\\docs\\team'&&/Disconnect/.test(rej()))),{ad:ad(),rej:rej()});
  X.xNetApi.home();
  explorerPick({mode:'open',who:'Side test'});const K=await until(()=>wins.find(w=>w!==X&&w.el.isConnected&&w.body.querySelector('.xpk')&&w.body.querySelector('.xsg[data-sec="Cloud"]')&&w.body.querySelector('.xsg[data-sec="Phones"]')));
  const kh=K&&heads(K),kno=K&&[...K.body.querySelectorAll('.xsi[data-no]')].map(d=>d.dataset.lab);
  const xh=heads().filter(x=>ORDER.includes(x));
  ok('12. a chooser has the same sidebar: the same sections in the same order, Phones and Cloud included, nothing greyed for the page',K&&kh.slice(0,xh.length).join()==xh.join()&&xh.join()==ORDER.filter(x=>x!='Favourites').join()&&!kno.length&&rowsOf('Phones',K).join('|')=='Pixel 8|Canon EOS',{kh,kno});
  K.body.querySelector('.xsi[data-phone="001-005"]').click();await until(()=>K.body.querySelector('.ad').value==PX&&K.body.querySelector('.xc tr[data-k="R:notes.txt"]'));
  K.body.querySelector('.xc tr[data-k="R:notes.txt"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  const ks=await until(()=>{const t=K.body.querySelector('.stat').textContent;return /cannot be chosen here yet/.test(t)&&t},5000)||K.body.querySelector('.stat').textContent;   /* (a fixed 300 ms was too short on GitHub's slower runner, Lite)*/
  ok('12b. ...a file on the phone in a chooser: said it cannot be chosen yet, nothing chosen or opened',ks=='A file on a drive, a phone, a share or a cloud cannot be chosen here yet: copy it to your own folders first.'&&K.el.isConnected,ks);
  K.body.querySelector('.xpk-c').click();
  explorerPick({mode:'open',who:'A website',outside:true});const O=await until(()=>wins.find(w=>w!==X&&w.el.isConnected&&w.body.querySelector('.xpk')&&w.body.querySelector('.xsg[data-sec="Cloud"] .xsi[data-no]')&&w.body.querySelector('.xsg[data-sec="Phones"] .xsi[data-no]')));
  const g=t=>O?[...O.body.querySelectorAll('.xsg[data-sec="'+t+'"] .xsi')].map(d=>!!d.dataset.no&&/A drive cannot be handed over yet/.test(d.title)):[];
  ok('13. a website\'s chooser: the phones, the shares and the clouds greyed with the reason, as the drives; the account\'s own folders not',O&&[...g('Phones'),...g('Network'),...g('Cloud'),...g('Drives')].every(Boolean)&&!O.body.querySelector('.xsi[data-lab="Documents"]').dataset.no,{p:g('Phones'),n:g('Network'),c:g('Cloud')});
  if(O)O.body.querySelector('.xpk-c').click();
 }catch(e){ok('the steps ran',0,String(e)+' | '+String(e&&e.stack||''))}return{checks:C}};
})();`;
module.exports = {STEPS};
