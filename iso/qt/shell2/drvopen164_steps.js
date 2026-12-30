// 1.6.4 (docs/plan-1.6.4.md Part 20, "Dual boot and other drives"; track DP): opening a drive inside this computer (desktop/drvmount64.js)
// from every place that opens drives: the steps taken in the desktop page, the same in Chromium (drvopen164_t.js), on Lite
// (iso/qt/webkit/drvopen164_ci.py) and in File Explorer's window on Native (iso/qt/native/drvopen164_t.js), against the same stand-in for
// rudolfd's disks and mount (iso/qt/host/fixtures/drives_rd.py). rudolfd's events are handed to the page's own dispatcher (evDispatch).
// A module: STEPS is the page's code, as a string.
//   await __dp164(ADMIN, PASSWORD) -> {checks: [[name, ok, detail]...]}  (DP_N checks)
//   (23 to 28, track DO: Windows and Rudolf OS on one disk, Install beside's dual boot: of Rudolf OS's own disk, rudolfd's "system",
//    only the partition devplug would open, "opens", in every place; the rest refused with devplug's words, never asked)
//   await __dp164show(ADMIN, PASSWORD) -> File Explorer with the drives inside the computer and a read-only one open: its box, for a picture
// (no // comments in the page's code: Native's test gives it as one line)
const DP_N = 29;
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),W3='nvme0n1p3',W4='nvme0n1p4',SP='nvme1n1p1',ST='sdb1';
 const FAST='Windows did not shut down fully: turn off Fast Startup in Windows to save here';
 const T=async o=>(await(await fetch('/api/test/drives',o?{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify(o)}:{headers:{'X-Rudolf-Token':RD.token}})).json());
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 window.__dp164files=(n,pw)=>T({reset:true,disks:[{name:'nvme0n1',removable:false,model:'Laptop disk',bytes:256060514304,partitions:[{name:W3,fs:'ntfs',label:'Windows',bytes:128849018880},{name:W4,fs:'ntfs',label:'Data',bytes:53687091200}]},
   {name:'nvme1n1',removable:false,model:'Second disk',bytes:512110190592,partitions:[{name:SP,fs:'exfat',label:'Spare',bytes:512110190592}]},
   {name:'sdb',removable:true,model:'Test stick',bytes:8589934592,partitions:[{name:ST,fs:'vfat',label:'STICK',bytes:8589934592}]}],
  internal:[W3,W4,SP],readonly:{[W4]:FAST},admin:[n,pw],who:'account',
  files:{[W3]:[{name:'Users',dir:true,size:0,mtime:1.75e12},{name:'pagefile.sys',dir:false,size:4096,mtime:1.75e12}],[W4]:[{name:'Backup',dir:true,size:0,mtime:1.75e12}],[ST]:[{name:'photo.jpg',dir:false,size:2048,mtime:1.75e12}],[SP]:[{name:'Games',dir:true,size:0,mtime:1.75e12}]}});
 const O1='nvme0n1p1',O3='nvme0n1p3',O8='nvme0n1p8',MINT="this partition belongs to another Linux system on this computer: its files can be opened and copied from here, and nothing in it is changed",OWNW="this is Rudolf OS's own disk";
 window.__dp164one=(n,pw,legacy)=>T({reset:true,disks:[{name:'nvme0n1',removable:false,model:'Laptop disk',bytes:256060514304,...(legacy?{}:{system:true}),partitions:[{name:O1,fs:'vfat',label:'SYSTEM',bytes:104857600},{name:'nvme0n1p2',fs:'',label:'',bytes:16777216},
    {name:O3,fs:'ntfs',label:'Windows',bytes:128849018880,...(legacy?{}:{opens:true})},{name:'nvme0n1p4',fs:'ntfs',label:'Recovery',bytes:734003200},{name:'nvme0n1p5',fs:'vfat',label:'RUDOLFBOOT',bytes:268435456},
    {name:'nvme0n1p6',fs:'iso9660',label:'RUDOLF',bytes:4294967296},{name:'nvme0n1p7',fs:'ext4',label:'RUDOLFDATA',bytes:64424509440,mount:'/persist'},{name:O8,fs:'ext4',label:'Mint',bytes:34359738368,...(legacy?{}:{opens:true})}]},
   {name:'sdb',removable:true,model:'Test stick',bytes:8589934592,partitions:[{name:ST,fs:'vfat',label:'STICK',bytes:8589934592}]}],
  internal:[O1,'nvme0n1p2',O3,'nvme0n1p4','nvme0n1p5','nvme0n1p6','nvme0n1p7',O8],readonly:{[O8]:MINT},admin:[n,pw],who:'account',files:{[O3]:[{name:'Users',dir:true,size:0,mtime:1.75e12}],[O8]:[{name:'home',dir:true,size:0,mtime:1.75e12}],[ST]:[{name:'photo.jpg',dir:false,size:2048,mtime:1.75e12}]}});
 const OTHER=/^(SYSTEM|Recovery|RUDOLFBOOT|RUDOLF|RUDOLFDATA|nvme0n1p2) \(|Rudolf OS data/;
 let X=null;
 const grp=t=>X.body.querySelector('.xside .xsg[data-sec="'+t+'"]');
 const rowsOf=t=>{const g=grp(t);return g?[...g.querySelectorAll('.xsi')]:[]};
 const row=l=>rowsOf('This computer').concat(rowsOf('Drives')).find(d=>(d.dataset.lab||'').startsWith(l+' ('));
 const stat=()=>X.body.querySelector('.stat').textContent,ad=()=>X.body.querySelector('.ad').value;
 const pr=()=>{const b=document.querySelector('.rmodal [role=alertdialog][aria-label="Administrator permission"]');return b&&b.isConnected?b:null};
 const type=(i,t)=>{i.focus();i.setSelectionRange(0,i.value.length);i.dispatchEvent(new InputEvent('beforeinput',{inputType:'insertText',data:t}));i.value=t;i.dispatchEvent(new InputEvent('input',{inputType:'insertText',data:t}))};
 const answer=async(n,pw)=>{const b=await until(pr);if(!b)return false;const s=b.querySelector('.ea');if(s&&[...s.options].some(o=>o.value==n))s.value=n;type(b.querySelector('.ep'),pw);b.querySelector('.ey').click();return true};
 const cancel=async()=>{const b=await until(pr);if(b)b.querySelector('.en').click();return!!b};
 const mounts=async()=>(await T()).calls.filter(c=>c[1]=='mount');
 const side=async()=>{X.xNetApi.side();await until(()=>row('Windows')&&row('Spare'))};
 const exp=async()=>{if(X&&X.el.isConnected)return X;X=typeof OA=='object'&&OA.main&&OA.main.app=='explorer'?OA.main:explorer(homePath());await until(()=>row('Windows')&&row('STICK'));return X};
 const inPage=t=>{const w=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);for(let n=w.nextNode();n;n=w.nextNode()){if(n.nodeType==3){if(n.parentNode&&n.parentNode.nodeName=='SCRIPT')continue;if(n.nodeValue.includes(t))return true}else if([...n.attributes].some(a=>a.value.includes(t)))return true}return false};
 const home=()=>X.xNetApi.home();
 /* (Close's button is waited for: File Explorer says "Loading…" in the bar's place for a moment each time it reads the drive again, by
    itself too, and a press just then found no button: 13/15 on GitHub, 2026-12-25) */
 const eject=async()=>{const b=await until(()=>X.body.querySelector('.xrb .rej'));if(!b)throw new Error('no Close button on the open drive');b.click()};
 const tap=async l=>{const r=await until(()=>row(l));if(!r)throw new Error('no row '+l+' in the sidebar');r.click();return r};
 window.__dp164win=()=>X;
 window.__dp164show=async(n,pw)=>{try{cmenuClose()}catch(e){}await __dp164files(n,pw);await exp();home();await side();await tap('Data');await answer(n,pw);
  await until(()=>ad()=='/media/'+W4&&X.body.querySelector('.drvro'));await side();await wait(400);const r=X.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)};
 window.__dp164=async function(N,PW){const C=window.__dp164C=[],ok=(n,c,d)=>{C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]);if(window.__dpdebug)console.log('DP '+(c?'PASS ':'FAIL ')+n+(c?'':' '+C.at(-1)[2]))};try{
  await __dp164files(N,PW);evDispatch('');await exp();home();await side();
  const tc=rowsOf('This computer').filter(d=>d.dataset.lab!='Trash').map(d=>d.dataset.lab+'|'+(d.dataset.drvstate||'')+'|'+!!d.querySelector('.drvshield')),dr=rowsOf('Drives').map(d=>d.dataset.lab+'|'+(d.dataset.drvstate||'')+'|'+!!d.querySelector('.drvshield'));
  ok('1. This computer: C:, Programs, then the drives inside the computer, each with the shield (an administrator is asked); Drives: the USB stick, no shield, none of the internal ones',
   tc.length==5&&/^Rudolf OS \(C:\)\|/.test(tc[0])&&/^Windows \(.+\)\|ask\|true$/.test(tc[2])&&/^Data \(.+\)\|ask\|true$/.test(tc[3])&&/^Spare \(.+\)\|ask\|true$/.test(tc[4])&&dr.some(x=>/^STICK \(.+\)\|\|false$/.test(x))&&!dr.some(x=>/^(Windows|Data|Spare) /.test(x))&&/administrator’s password is asked/.test(row('Windows').title),{tc,dr});
  const wl=(await until(()=>row('Windows'))).dataset.lab;await tap('Windows');let b=await until(pr);
  let m=await mounts();
  ok('2. Windows opened: rudolfd asked (mount?dev= alone, nothing in its body), it says an administrator is needed, the prompt opens titled with the drive',b&&b.querySelector('.rmr').textContent=='Open '+wl+' — an administrator’s password is needed'&&m.length==1&&m[0][2]=='dev='+W3&&m[0][3]=='',{m,r:b&&b.querySelector('.rmr').textContent});
  await cancel();await until(()=>/not opened/.test(stat()));m=await mounts();
  ok('3. the prompt cancelled: said, nothing more asked of rudolfd, still at home',stat()=='“'+wl+'” was not opened: an administrator did not allow it.'&&m.length==1&&!/^\/media/.test(ad()),{s:stat(),m,ad:ad()});
  await tap('Windows');b=await until(pr);type(b.querySelector('.ep'),'not-'+PW);b.querySelector('.ey').click();await until(()=>pr()&&pr().querySelector('.rmmsg').textContent);
  const w1=pr()&&pr().querySelector('.rmmsg').textContent;m=await mounts();
  ok('4. a wrong password: said in the prompt, which stays; nothing sent to rudolfd with it',w1=='Wrong password.'&&m.length==2&&m[1][3]=='',{w1,m});
  await answer(N,PW);await until(()=>ad()=='/media/'+W3&&X.body.querySelector('.xc tr[data-k="R:Users"]'));m=await mounts();
  /* (its row waited for: File Explorer says "Loading…" in the list's place for a moment each time it reads the drive again, by itself too) */
  const u5=!!(await until(()=>X.body.querySelector('.xc tr[data-k="R:Users"]')));
  ok('5. the right password: sent once more with the administrator\'s name and password in the body (not the address), the drive open, its files shown',ad()=='/media/'+W3&&u5&&m.length==3&&m[2][2]=='dev='+W3&&JSON.parse(m[2][3]).n==N&&JSON.parse(m[2][3]).p=='***',{ad:ad(),m});
  await side();
  ok('6. ...its row has no shield now (open for this sign-in); the pane\'s button closes it rather than removing it',!row('Windows').dataset.drvstate&&!row('Windows').querySelector('.drvshield')&&X.body.querySelector('.xrb .rej').textContent=='⏏ Close',{st:row('Windows').dataset.drvstate,b:X.body.querySelector('.xrb .rej').textContent});
  const all=(await T()).calls.map(c=>c[2]).join(' '),ls=Object.entries(localStorage).filter(([k,v])=>(k+v).includes(PW)).map(([k])=>k),ins=[...document.querySelectorAll('input')].filter(i=>i.value==PW).length;
  ok('7. the password in no address, not in the page\'s storage or its log, not left in the page after the request',!all.includes(PW)&&!ls.length&&!ins&&!inPage(PW)&&!pr(),{ls,ins,q:all.includes(PW)});
  await eject();await until(()=>/is closed/.test(stat()));
  ok('8. Close: rudolfd unmounts it (umount?dev=), said, home again',stat()=='“'+wl+'” is closed.'&&(await T()).calls.some(c=>c[1]=='umount'&&c[2]=='dev='+W3)&&!/^\/media/.test(ad()),stat());
  await T({admin:[N,'something else']});await side();await tap('Windows');await answer(N,PW);b=await until(()=>{const p=pr();return p&&/^Wrong password\. Open /.test(p.querySelector('.rmr').textContent)&&p});
  ok('9. rudolfd refuses the password (its own check): asked again, its reason in the prompt',!!b,pr()&&pr().querySelector('.rmr').textContent);
  await cancel();await until(()=>/not opened/.test(stat()));
  await T({admin:[N,PW],fails:3});await tap('Windows');await answer(N,PW);await until(()=>/^Not opened: too many/.test(stat()));
  ok('10. 429, locked out for a while: said plainly, no prompt again',stat()=='Not opened: too many failed attempts. Please wait 30 seconds and try again. The drive stays closed until then.'&&!pr(),{s:stat(),p:!!pr()});
  await T({fails:0});home();await side();await tap('Data');await answer(N,PW);await until(()=>ad()=='/media/'+W4&&X.body.querySelector('.drvro'));
  const bn=X.body.querySelector('.drvro'),vis=c=>{const e=X.body.querySelector('.xrb '+c);return!!e&&e.style.display!='none'};
  ok('11. Windows not shut down fully: opened read only, a banner says why and what to do; nothing offered that writes; copying from it and closing still there',bn&&bn.textContent=='🔒 Windows was not shut down fully: start Windows and choose Shut down, or turn off Fast Startup, to write here.'&&!vis('.rmk')&&!vis('.rdl')&&!vis('.rpu')&&vis('.rxc')&&vis('.rej')&&bn.getAttribute('role')=='status',{b:bn&&bn.textContent,mk:vis('.rmk'),dl:vis('.rdl'),xc:vis('.rxc')});
  home();await side();await tap('Windows');await answer(N,PW);await until(()=>ad()=='/media/'+W3);await T({close:[W3]});
  const n0=document.querySelectorAll('.toast').length;evDispatch('dev '+JSON.stringify({a:'remove',t:'drive',dev:W3,label:'Windows',bytes:128849018880,fs:'ntfs',path:'/media/'+W3,model:'Laptop disk',readonly:false,internal:true,owner:1001,sess:'1.2'}));
  await until(()=>/was closed/.test(stat()));const tz=[...document.querySelectorAll('.toast')].map(t=>t.textContent).join('|');
  ok('12. a sign-out closed it (devplug\'s "remove", internal): its pane goes home and says so; no "was removed, eject next time" notice',!/^\/media/.test(ad())&&stat()=='“Windows” was closed (a sign-out or another sign-in): it opens again after an administrator’s password.'&&!/Windows was removed/.test(tz),{ad:ad(),s:stat(),tz});
  await T({other:[W4]});await side();m=(await mounts()).length;const od=await tap('Data');await wait(300);
  ok('13. open for another sign-in: said on its row, greyed; clicked, said why, nothing asked',/— open for another sign-in$/.test(od.dataset.lab)&&od.classList.contains('drvoff')&&od.dataset.drvstate=='other'&&/another sign-in/.test(stat())&&(await mounts()).length==m&&!pr(),{l:od.dataset.lab,s:stat()});
  await T({close:[W4]});const e0=elevate;let asked=0;elevate=function(){asked++;return e0.apply(this,arguments)};
  try{const r0=USER.r;USER.r='guest';await side();const g=await until(()=>row('Spare'));const gs=[g.dataset.drvstate,!!g.querySelector('.drvshield'),g.title];g.click();await until(()=>/Guest/.test(stat()));USER.r=r0;
   ok('14. the Guest session: no shield, its row says why; clicked, said: Guest is never offered the prompt',gs[0]=='guest'&&!gs[1]&&gs[2]=='Guest cannot open a drive inside this computer.'&&stat()=='Guest cannot open a drive inside this computer.'&&!asked&&!pr(),{gs,s:stat(),asked});
   /* (14's words taken away first: they are the same, so nothing was waited for, and a request answered late was no longer Guest's: a prompt nobody expected, each answer
      from there on went to the one before it, and the last waited for ever) */
   await T({who:'guest'});await side();X.body.querySelector('.stat').textContent='';await tap('Spare');await until(()=>/Guest/.test(stat()));
   ok('15. ...and rudolfd\'s own answer for Guest (403, no "prompt"): said, no prompt',stat()=='Guest cannot open a drive inside this computer.'&&!asked&&!pr(),{s:stat(),asked})}finally{elevate=e0}
  await T({who:'account'});home();
  explorerPick({mode:'open',who:'Drive test'});const K=await until(()=>wins.find(w=>w!==X&&w.el.isConnected&&w.body.querySelector('.xpk')&&w.body.querySelector('.xsg[data-sec="This computer"] .xsi[data-lab^="Spare ("]')));
  const kr=K&&K.body.querySelector('.xsg[data-sec="This computer"] .xsi[data-lab^="Spare ("]');let kok=!!(kr&&kr.querySelector('.drvshield'));if(kr){kr.click();await answer(N,PW);kok=kok&&!!(await until(()=>K.body.querySelector('.ad').value=='/media/'+SP&&K.body.querySelector('.xc tr[data-k="R:Games"]')))}
  ok('16. File Explorer as a chooser: the same shield, the same prompt, the drive opened',kok,K&&K.body.querySelector('.ad').value);if(K)K.body.querySelector('.xpk-c').click();
  await T({close:[SP]});const nl=(await T()).calls.length;const rfi=document.createElement('input');rfi.type='file';rfPick(rfi,{});const pb=await until(()=>[...document.querySelectorAll('.rfpick .rfplaces button')].find(x=>/Spare/.test(x.textContent)));
  const psh=!!(pb&&pb.querySelector('.drvshield'));if(pb)pb.click();await answer(N,PW);const pl=await until(async()=>!pr()&&(await T()).calls.slice(nl).some(c=>c[1]=='fs/list'&&decodeURIComponent(c[2])=='path=/media/'+SP));
  ok('17. Rudolf\'s picker (a website\'s file chooser): its place for the drive has the shield; the prompt, then the drive\'s files',psh&&pl&&!pr(),{psh,pl,p:pr()&&pr().querySelector('.rmr').textContent,mm:pr()&&pr().querySelector('.rmmsg').textContent,st:document.querySelector('.rfpick .rfmsg')&&document.querySelector('.rfpick .rfmsg').textContent,n:(await mounts()).slice(-3)});
  const pk=document.querySelector('.rfpick');if(pk)pk.querySelector('.rfcancel').click();
  await T({close:[SP]});const EW=await emuAddGames(()=>{});const eb=await until(()=>[...EW.body.querySelectorAll('.eaplaces button')].find(x=>/Spare/.test(x.textContent)));
  const esh=!!(eb&&eb.querySelector('.drvshield'));if(eb)eb.click();await answer(N,PW);const el=await until(()=>EW.body.querySelector('.eapath').textContent=='/media/'+SP);
  ok('18. Emu\'s Add games: its place for the drive has the shield; the prompt, then the drive',esh&&!!el,{esh,p:EW.body.querySelector('.eapath').textContent});EW.close();
  await T({close:[SP]});await rdPost('mount?dev='+ST);driveCopyDlg({dev:ST,root:'/media/'+ST,path:'/media/'+ST,label:'STICK'},[{name:'photo.jpg'}]);
  const dc=await until(()=>{const s=document.querySelector('.dcdlg .dcto');return s&&[...s.options].find(o=>/Spare/.test(o.textContent))&&s});
  let dcok=false;if(dc){const o=[...dc.options].find(o=>/Spare/.test(o.textContent));dcok=/🛡️$/.test(o.textContent);dc.value=o.value;dc.dispatchEvent(new Event('change'));document.querySelector('.dcdlg .dcgo').click();await answer(N,PW);
   dcok=dcok&&!!(await until(async()=>(await T()).calls.some(c=>c[1]=='fs/xcopy'&&c[3].includes('\n/media/'+SP+'/photo.jpg (copied ')),10000))}
  ok('19. Copy to another drive onto a drive inside the computer: marked with the shield; the prompt, then the copy onto it',dcok,(await T()).calls.filter(c=>/xcopy|mount/.test(c[1])).slice(-3));
  await until(()=>!document.querySelector('.dcdlg .dcx')||!document.querySelector('.dcdlg .dcx').disabled,8000);const dd=document.querySelector('.dcdlg');if(dd)dd.remove();
  await T({close:[SP]});window.__dpbr=null;bringStep({name:'nvme0n1',model:'Laptop disk',bytes:256060514304}).then(v=>window.__dpbr=v);
  const bt=await until(()=>{const s=document.querySelector('.brdlg .brto');return s&&[...s.options].find(o=>/Spare/.test(o.textContent))&&s},10000);
  let brok=false;if(bt){const o=[...bt.options].find(o=>/Spare/.test(o.textContent));brok=/🛡️$/.test(o.textContent);bt.value=o.value;bt.dispatchEvent(new Event('change'));await wait(200);document.querySelector('.brdlg .brgo').click();await answer(N,PW);
   brok=brok&&!!(await until(async()=>(await T()).calls.some(c=>c[1]=='bring/copy'&&c[3].includes('\n/media/'+SP+'/Rudolf OS - Bring your files/')),10000))}
  ok('20. Bring your files onto a drive inside the computer: marked with the shield; the prompt, then the copy onto it',brok,(await T()).calls.filter(c=>/bring|mount/.test(c[1])).slice(-4));
  const bd=document.querySelector('.brdlg');if(bd)bd.remove();
  await T({close:[SP]});m=(await mounts()).length;let s1='';try{await stkMount({name:SP,internal:true,mount:''},false)}catch(e){s1=e.message}
  ok('21. the stick\'s look for backups never asks: an internal drive left closed, no prompt',/opens after an administrator’s password/.test(s1)&&!pr()&&(await mounts()).length==m+1&&(await mounts()).at(-1)[3]=='',{s1,p:!!pr()});
  const sp=stkMount({name:SP,internal:true,mount:''});await answer(N,PW);const sm=await sp.catch(e=>({err:e.message}));
  ok('22. the stick\'s backup onto a drive chosen: the prompt, then the drive',sm&&sm.path=='/media/'+SP&&sm.mine===true,sm);
  await __dp164one(N,PW);home();X.xNetApi.side();await until(()=>row('Windows')&&row('STICK'));await wait(300);
  const tc1=rowsOf('This computer').filter(d=>d.dataset.lab!='Trash').map(d=>d.dataset.lab+'|'+(d.dataset.drvstate||'')+'|'+!!d.querySelector('.drvshield')),dr1=rowsOf('Drives').map(d=>d.dataset.lab);
  const wr=row('Windows');let fm=false;if(wr){wr.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:40,clientY:40}));await wait(150);fm=[...document.querySelectorAll('.ctx')].some(c=>/Format/.test(c.textContent));try{cmenuClose()}catch(e){}document.querySelectorAll('.ctx').forEach(c=>c.remove())}
  ok('23. Windows and Rudolf OS on one disk (rudolfd\'s "system"): This computer lists Windows\' partition and another Linux system\'s with the shield, and nothing else of that disk (its EFI system partition, MSR, Windows Recovery, RUDOLFBOOT, RUDOLFMEDIA, RUDOLFDATA) anywhere; no Eject, no Format on it',
   tc1.length==4&&/^Windows \(.+\)\|ask\|true$/.test(tc1[2])&&/^Mint \(.+\)\|ask\|true$/.test(tc1[3])&&!tc1.concat(dr1).some(x=>OTHER.test(x))&&dr1.some(x=>/^STICK /.test(x))&&!!wr&&!wr.querySelector('.xej')&&!fm,{tc1,dr1,fm});
  await tap('Windows');await answer(N,PW);await until(()=>ad()=='/media/'+O3&&X.body.querySelector('.xc tr[data-k="R:Users"]'));m=await mounts();
  ok('24. ...Windows\' partition opens after the administrator prompt, its files shown; the pane\'s button closes it (no eject)',ad()=='/media/'+O3&&m.at(-1)[2]=='dev='+O3&&JSON.parse(m.at(-1)[3]).n==N&&X.body.querySelector('.xrb .rej').textContent=='⏏ Close',{ad:ad(),m:m.slice(-2)});
  await eject();await until(()=>/is closed/.test(stat()));
  await tap('Mint');await answer(N,PW);await until(()=>ad()=='/media/'+O8&&X.body.querySelector('.drvro'));
  const mb=X.body.querySelector('.drvro'),mw=['.rpu','.rmk','.rdl'].filter(c=>{const x=X.body.querySelector('.xrb '+c);return x&&x.style.display!='none'});
  ok('24b. another Linux system\'s partition: opened after the prompt, read only, the banner says why, nothing that writes offered',ad()=='/media/'+O8&&!!mb&&/belongs to another Linux system/.test(mb.textContent)&&!mw.length,{ad:ad(),b:mb&&mb.textContent,mw});
  await eject();await until(()=>/is closed/.test(stat()));
  const dt=(await dcTargets(ST)).map(t=>t.dev),bt1=(await brTargets('nvme0n1')).map(t=>t.dev);
  ok('25. Copy to another drive offers Windows\' partition of that disk and nothing else of it (not the other Linux system\'s, which takes no copy); Bring your files from that disk never offers it as a target',dt.length==1&&dt[0]==O3&&!bt1.some(d=>/^nvme0n1/.test(d)),{dt,bt1});
  const nl2=(await T()).calls.length;const rfj=document.createElement('input');rfj.type='file';rfPick(rfj,{});await until(()=>[...document.querySelectorAll('.rfpick .rfplaces button')].some(x=>/Windows/.test(x.textContent)));
  const pp=[...document.querySelectorAll('.rfpick .rfplaces button')].map(x=>x.textContent);const pk2=document.querySelector('.rfpick');if(pk2)pk2.querySelector('.rfcancel').click();
  const EW2=await emuAddGames(()=>{});await until(()=>[...EW2.body.querySelectorAll('.eaplaces button')].some(x=>/Windows/.test(x.textContent)));const ep=[...EW2.body.querySelectorAll('.eaplaces button')].map(x=>x.textContent);EW2.close();
  const one=a=>a.filter(x=>/Windows/.test(x)).length==1&&!a.some(x=>/(SYSTEM|Recovery|RUDOLFBOOT|RUDOLFDATA|RUDOLF\b)/.test(x));
  ok('26. Rudolf\'s picker and Emu\'s places: Windows\' partition of that disk, nothing else of it',one(pp)&&one(ep)&&(await T()).calls.length>=nl2,{pp,ep});
  let ow='';m=(await mounts()).length;try{await drvOpen({name:O1,internal:true,mount:''},{title:'SYSTEM'})}catch(e){ow=e.message}
  ok('27. the EFI system partition of that disk asked for all the same (as a crafted page would): refused with devplug\'s words, no prompt',ow==drvSay(OWNW)&&!pr()&&(await mounts()).length==m+1,{ow,p:!!pr()});
  await __dp164one(N,PW,1);X.xNetApi.side();await until(()=>row('STICK')&&!row('Windows'));await wait(300);const tl=rowsOf('This computer').concat(rowsOf('Drives')).map(d=>d.dataset.lab);
  ok('28. an older rudolfd (no "system", "opens"): Rudolf OS\'s own disk left out whole, as before',!tl.some(x=>/^Windows \(|^SYSTEM|^Recovery|^RUDOLF/.test(x))&&tl.some(x=>/^STICK /.test(x))&&drvParts({name:'nvme0n1',partitions:[{name:O3,fs:'ntfs'},{name:'nvme0n1p7',mount:'/persist'}]}).length==0,tl);
 }catch(e){ok('the steps ran',0,String(e)+' | '+String(e&&e.stack||''))}return{checks:C}};
})();`;
module.exports = {STEPS, DP_N};
