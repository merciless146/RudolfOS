// 1.6.5 (docs/plan-1.6.5.md Part 9, item 4): the steps of the check of a live start's question (desktop/keep29.js kfOffer): installing onto a
// disk, encrypted or not, beside Windows, or keeping the files on the stick. Run in the real desktop page by liveinst165_t.js in Chromium
// (the baseline) and by iso/qt/webkit/liveinst165_ci.py on Lite. rudolfd is stood in for inside the page (the requests are recorded as the
// page makes them); that the same requests really install is iso/qt/sb/liveinst165_q.py's. __liveinst165() answers {checks: [[name, ok, seen]]}
const STEPS = String.raw`
window.__li={};
window.__liveinst165=async()=>{
 const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?'':d).slice(0,700)]),wait=ms=>new Promise(r=>setTimeout(r,ms));
 const until=async(f,ms=9000)=>{for(let t=0;t<ms;t+=50){let v=null;try{v=f()}catch(e){}if(v)return v;await wait(50)}return null};
 const $q=s=>document.querySelector(s),$a=s=>[...document.querySelectorAll(s)];
 const G=1e9,p=(name,bytes,fs,label)=>({name,bytes,fs:fs||'',label:label||'',mount:''});
 const STICK={name:'sdb',bytes:32*G,removable:true,model:'SanDisk',partitions:[Object.assign(p('sdb1',9e8,'iso9660','RUDOLF_OS'),{mount:'/live/media'})]};
 const BLANK={name:'nvme0n1',bytes:512*G,removable:false,model:'Laptop SSD',partitions:[]};
 const WIN=(c,re)=>({name:'nvme0n1',bytes:512*G,removable:false,model:'Laptop SSD',partitions:[p('nvme0n1p1',1e8,'vfat','SYSTEM'),p('nvme0n1p2',16e6),p('nvme0n1p3',400*G,c),...(re?[p('nvme0n1p4',8e8,re)]:[])]});
 const SECOND={name:'sda',bytes:2000*G,removable:false,model:'Big disk',partitions:[p('sda1',2000*G,'ext4','data')]};
 const KEY='QWERT-YUIOP-ASDFG-HJKLZ-12345-67890',PASS='four words of mine';
 const M=window.__li.M={live:true,keep:true,boot:'uefi',disks:[STICK,BLANK],found:false,job:null},sent=window.__li.sent=[],asked=[];let allow=true;
 const PLAN='Drive: nvme0n1\npart 5 1 2 esp RUDOLFBOOT\npart 6 3 4 linux RUDOLFMEDIA\npart 7 5 6 linux RUDOLFDATA\nRudolf OS can take from 16 GB to 80 GB of it; it takes all of it.\nThe plan can be done. Nothing was written.';
 const _rd=rd;rd=async(u,o)=>{const a=String(u).split('?')[0],post=!!(o&&o.method=='POST'),no=t=>{throw new Error(t)};
  if(post&&!/^(home|acct|idbm|ls|desktop|health|log|keyboard|heartbeat|web\/|accounts|mem|page)/.test(a))sent.push([u,o.body==null?'':String(o.body)]);
  if(a=='info')return{ok:true,live:M.live,persistent:false,media:'usb',mediaDev:'/dev/sdb1',boot:M.boot,bootSecure:1,recovery:false};
  if(a=='disks')return{ok:true,disks:M.disks};
  if(a=='keepfiles'&&!post)return M.keep?{ok:true,possible:true,disk:'sdb',freeBytes:M.free||30*G}:{ok:true,possible:false,reason:'no free space'};
  if(a=='keepfiles'){M.job={name:'keepfiles',log:'done',running:false,status:M.keepfail?5:0};return{ok:true}}
  if(a=='check'||a=='install/images')return{ok:true,images:[]};
  if(a=='bring/scan'){M.job={name:'bring-scan',log:'',running:false,status:0};return{ok:true}}
  if(a=='bring/result')return{ok:true,found:M.found,systems:[],locked:[],total:0};
  if(a=='install/beside-plan')return{ok:true,can:true,plan:PLAN};
  if(a=='install'||a=='install/beside'){M.job={name:'install',log:'installed',running:false,status:0};return{ok:true}}
  if(a=='install/recovery-key')return{ok:true,key:KEY};
  if(a=='install/recovery-test')return JSON.parse(o.body).k==KEY?{ok:true}:no('that key does not open it');
  if(a=='job')return M.job||{name:'',log:'',running:false,status:0};
  return _rd(u,o)};
 const _el=elevate;elevate=async(r,o)=>{asked.push([r,o&&(o.fresh||(o.cred?'cred':''))||'']);return allow?(o&&o.cred?{n:USER.n,p:'its password'}:true):null};
 ['oobe','login'].forEach(i=>{const e=document.getElementById(i);if(e)i=='oobe'?e.remove():e.style.display='none'});svj('bd95setup',1);USER=USER||ACCTS[0];USER.r='admin';
 const O=s=>$q('.kfq '+s),clean=async()=>{$a('.rmodal').forEach(e=>e.remove());wins.slice().forEach(w=>{w._ok=1;w.close()});await wait(60);$a('.rmodal').forEach(e=>e.remove());sent.length=asked.length=0;allow=true;M.job=null;try{localStorage.removeItem('rudolf.kfAsked');localStorage.removeItem('rudolf.kfBeside')}catch(e){}};
 const ask=window.__li.ask=async m=>{await clean();Object.assign(M,m||{});kfOffer(await kfStatus(),await kfDisks());await wait(60)};
 const ways=()=>$a('.kfq input[name=kfw]').map(r=>r.value+(r.checked?'*':'')).join(),pick=v=>O('input[value='+v+']').click(),vis=e=>!!(e&&e.offsetParent),go=()=>O('.ok').click(),box=()=>$q('.sdlg');
 const btn=(b,t)=>[...b.querySelectorAll('button')].find(x=>x.textContent==t);
 window.__li.clean=clean;

 /* ---- what is offered ---- */
 await ask({keep:false});ok('1. one empty disk, a full stick: installing alone, chosen beforehand, its disk named, not encrypted, Continue ready, the keyboard on it',ways()=='disk*'&&!O('.ok').disabled&&/Laptop SSD.*nvme0n1/.test(O('.kfdn').textContent)&&!O('.kfen').checked&&document.activeElement==O('input[value=disk]')&&!vis(O('.kfw')),[ways(),O('.rmbox').textContent]);
 await ask({keep:true});ok('2. with room on the stick: keeping the files too, nothing chosen beforehand, Continue waits',ways()=='disk,keep'&&O('.ok').disabled&&/27\.9 GB/.test(O('.kfs').textContent),[ways()]);
 pick('disk');ok('3. what encryption protects and costs is said once installing is chosen',vis(O('.kfen'))&&vis(O('#kfqe'))&&O('#kfqe').textContent==FDE_WHAT+' '+FDE_COST&&!O('.ok').disabled);
 pick('keep');ok('4. ...and not beside another choice',!vis(O('.kfen'))&&ways()=='disk,keep*');
 await ask({disks:[STICK,WIN('ntfs')]});ok('5. Windows on the disk: beside Windows is offered, nothing chosen beforehand',ways()=='disk,beside,keep'&&O('.ok').disabled&&!vis(O('.kfw')),ways());
 pick('disk');ok('6. choosing to erase its disk says that Windows goes too',vis(O('.kfw'))&&/Windows is on this disk/.test(O('.kfw').textContent));
 const kind=async m=>{Object.assign(M,{live:true,boot:'uefi'},m);return(await kfDisks()).map(k=>k.name+(k.used?'u':'')+(k.win?'w':'')+(k.beside?'b':'')).join()};
 ok('7. Windows locked with BitLocker (its partition of no known kind, its recovery one NTFS) is Windows too',await kind({disks:[WIN('','ntfs')]})=='nvme0n1uwb');
 ok('8. a small NTFS partition alone, a Mac\'s, a Linux: in use, not Windows',await kind({disks:[WIN('ext4','ntfs'),WIN(''),WIN('ext4')]})=='nvme0n1u,nvme0n1u,nvme0n1u',await kind({disks:[WIN('ext4','ntfs'),WIN(''),WIN('ext4')]}));
 ok('9. started the old way (BIOS), or no FAT start-up partition: beside is not offered, and Windows is still said to be there',await kind({boot:'bios',disks:[WIN('ntfs')]})=='nvme0n1uw'&&await kind({disks:[Object.assign(WIN('ntfs'),{partitions:[p('nvme0n1p1',400*G,'ntfs')]})]})=='nvme0n1uw');
 ok('10. never the drive it started from or a stick; nothing on an installed system or in Recovery',await kind({disks:[STICK,Object.assign({},BLANK,{name:'sdb'}),Object.assign({},BLANK,{removable:true})]})==''&&await kind({live:false,disks:[BLANK]})=='');
 M.live=true;ok('11. nothing was asked of rudolfd by showing any of it, and no administrator prompt',!sent.length&&!asked.length,[sent,asked]);

 /* ---- not now ---- */
 await ask({disks:[STICK,WIN('ntfs')]});O('.c').click();await wait(100);const n1=localStorage.getItem('rudolf.kfAsked');
 await ask();(document.activeElement).dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));await wait(100);
 ok('12. Not now, or Escape: gone, remembered for this start, nothing done',n1=='1'&&localStorage.getItem('rudolf.kfAsked')=='1'&&!$q('.kfq')&&!sent.length&&!asked.length&&!wins.length,[n1,sent,asked]);

 /* ---- onto the disk ---- */
 await ask({disks:[STICK,BLANK]});pick('disk');allow=false;go();await until(()=>asked.length);await wait(300);
 ok('13. Install, the administrator refused: Update and recovery is open, its own prompt was asked for a new installation, nothing sent',asked.length==1&&asked[0][1]=='install'&&/nvme0n1/.test(asked[0][0])&&/EVERYTHING/.test(asked[0][0])&&!sent.length&&!!$q('.updx')&&!$q('.kfq'),[asked,sent]);
 await ask();pick('disk');go();await until(box);const er=box()?box().textContent:'';
 ok('14. allowed: Bring your files looks at the disk first, then "Erase?"; nothing installed yet',/Erase nvme0n1\?/.test(er)&&sent.map(x=>x[0]).join()=='bring/scan?disk=nvme0n1',[er,sent]);
 btn(box(),'Cancel').click();await wait(200);ok('15. Cancel there: nothing installed',!sent.some(x=>/^install/.test(x[0])),sent);
 await ask();pick('disk');go();await until(box);btn(box(),'Erase and install').click();await until(()=>sent.some(x=>/^install/.test(x[0])));await wait(200);
 ok('16. Erase and install: that disk, not encrypted, by Update and recovery\'s own request, once',sent.filter(x=>/^install/.test(x[0])).map(x=>x[0]).join()=='install?disk=nvme0n1&confirm=nvme0n1'&&asked.length==1,sent);
 await wait(1300);

 /* ---- encrypted ---- */
 await ask();pick('disk');O('.kfen').click();go();const W=()=>$q('.fde64w');await until(W);await wait(100);
 ok('17. Encrypt the whole disk: the encrypted installation\'s own window; nothing sent',!!W()&&/nvme0n1 \(Laptop SSD/.test(W().textContent)&&!sent.length,[sent]);
 const F=(a,b)=>{W().querySelector('.fdep1').value=a;W().querySelector('.fdep2').value=b;W().querySelector('.fdego').click()},say=()=>W().querySelector('.fdem').textContent;
 F('1234567','1234567');const s1=say();F(PASS,PASS+'x');const s2=say();ok('18. a passphrase of 7, and two that differ, are refused before any prompt',/too short/.test(s1)&&/not the same/.test(s2)&&!asked.length&&!sent.length,[s1,s2]);
 F(PASS,PASS);await until(()=>W().querySelector('.fdekey'));const I=sent.filter(x=>/^install\?/.test(x[0]));
 ok('19. installed encrypted: the administrator asked, the passphrase in the body and never in the address',asked.length==1&&asked[0][1]=='install'&&I.length==1&&I[0][0]=='install?disk=nvme0n1&confirm=nvme0n1&encrypt=1'&&JSON.parse(I[0][1]).k==PASS,[asked,I]);
 ok('20. the recovery key is shown',W().querySelector('.fdekey').textContent==KEY);
 W().querySelector('.fdenext').click();await until(()=>W().querySelector('.fderk'));const K=v=>{W().querySelector('.fderk').value=v;W().querySelector('.fdecheck').click()};
 K('not that');await until(say);const s3=say(),shown=W().textContent.includes(KEY);K(KEY);await until(()=>W().querySelector('.fdeok'));
 ok('21. typed back: a wrong one is refused, the right one ends it; the key is not beside the box',/not the recovery key/.test(s3)&&!shown&&!!W().querySelector('.fdeok'),[s3,shown]);
 ok('22. neither the passphrase nor the key is kept by the page',!JSON.stringify(localStorage).includes(PASS)&&!JSON.stringify(localStorage).includes(KEY));

 /* ---- the box is the question's: a tick left in Settings does not encrypt, and the reverse ---- */
 await ask();settings('upd');await until(()=>$q('.fdeck')&&$q('.insth'));$q('.fdeck').checked=true;pick('disk');go();await until(()=>box()||W());await wait(200);
 ok('23. a tick left in Settings does not encrypt what was chosen without',!!box()&&!W());

 /* ---- which disk ---- */
 await ask({disks:[STICK,WIN('ntfs'),SECOND]});pick('disk');const o0=O('.kfds').value,w0=vis(O('.kfw'));O('.kfds').value='sda';O('.kfds').dispatchEvent(new Event('change',{bubbles:true}));const w1=vis(O('.kfw'));go();await until(()=>asked.length);await until(box);
 ok('24. two disks: the one chosen is the one asked about, and the word about Windows follows it',o0=='nvme0n1'&&w0&&!w1&&/ sda /.test(asked[0][0])&&/Erase sda\?/.test(box().textContent),[o0,w0,w1,asked]);
 await ask({disks:[STICK,BLANK]});pick('disk');M.disks=[STICK,SECOND];go();await until(()=>$q('.insth'));await wait(1500);
 ok('25. a disk that is gone meanwhile: no other one is taken for it',!asked.length&&!sent.length&&!box(),[asked,sent]);
 await ask({disks:[STICK,BLANK]});pick('disk');go();wins.slice().forEach(w=>w.close());await wait(1500);ok('26. Settings closed before its list is drawn: nothing goes on',!asked.length&&!sent.length,[asked,sent]);

 /* ---- beside Windows: two steps, as Install beside downloads the release into files a live start does not have ---- */
 const mark=()=>localStorage.getItem('rudolf.kfBeside');
 await ask({keep:false,disks:[STICK,WIN('ntfs')]});const w2=ways();M.free=2*G;await ask({keep:true});ok('27. beside Windows is not offered when the stick cannot keep the files, or has no room for the download',w2=='disk'&&ways()=='disk,keep',[w2,ways()]);delete M.free;
 await ask({disks:[STICK,WIN('','ntfs'),SECOND]});pick('beside');ok('28. that it takes two steps is said',/two steps/.test(O('#kfqb2').textContent)&&/17 GB/.test(O('#kfqb').textContent));
 allow=false;go();await until(()=>asked.length);await wait(300);const r1=[asked.map(x=>x[1]).join(),sent.length,mark()];
 await ask();M.keepfail=true;pick('beside');go();await until(()=>sent.length);await wait(1500);const r2=[sent.map(x=>x[0]).join(),mark()];delete M.keepfail;
 ok('29. its first step is the stick\'s own prompt and request; refused or failed, nothing is remembered',r1.join()=='keepfiles,0,'&&r2.join()=='keepfiles,',[r1,r2]);
 await ask();pick('beside');go();await until(mark);ok('30. the stick keeps the files: Restart now is offered, and the second step is remembered, nothing else of it',mark()=='1'&&!!btn($q('.rmodal'),'Restart now')&&!btn($q('.rmodal'),'Restart now').disabled&&sent.map(x=>x[0]).join()=='keepfiles',[mark(),sent]);
 M.live=false;const two=async m=>{await clean();localStorage.setItem('rudolf.kfBeside','1');Object.assign(M,m||{});kfBeside(await kfDisks(true));await wait(60)};
 await two({disks:[STICK,WIN('','ntfs'),SECOND]});ok('31. the next start asks for the second step, with the disk Windows is on; nothing sent',/beside Windows now/.test(O('h3').textContent)&&/nvme0n1/.test(O('.kfdn').textContent)&&document.activeElement==O('.ok')&&!sent.length&&!asked.length);
 O('.c').click();const m1=mark();await two({disks:[STICK,SECOND,Object.assign(WIN('ntfs'),{system:true})]});ok('32. Not now ends it; no disk with Windows, or only the one this Rudolf OS is on: it does not ask',m1==null&&!$q('.kfq'));
 await two({disks:[STICK,WIN('','ntfs'),SECOND]});allow=false;go();await until(()=>asked.length);await wait(300);
 ok('33. Continue, the administrator refused: no plan is read, nothing sent',asked.length==1&&/beside the other systems on nvme0n1/.test(asked[0][0])&&!$q('.bsplan')&&!sent.length&&mark()==null,[asked,sent]);
 await two();go();await until(()=>$q('.bsgo')&&!$q('.bsgo').disabled);
 ok('34. allowed: Install beside\'s own window with its plan, encryption off; nothing sent',!!$q('.bsgo')&&!$q('.bsgo').disabled&&/can be done/.test($q('.bsplan').textContent)&&!$q('.bsenc').checked&&$q('.bslive').hidden&&!sent.length,sent);
 $q('.bsgo').click();await until(box);const bt=box().textContent;btn(box(),'Install beside').click();await until(()=>sent.length);
 ok('35. its own question and administrator, then its own request, once',/beside the other systems on nvme0n1/.test(bt)&&sent.length==1&&sent[0][0]=='install/beside?disk=nvme0n1&confirm=nvme0n1'&&asked.at(-1)[1]=='cred'&&!('k' in JSON.parse(sent[0][1])),[bt,sent,asked]);
 await wait(1300);M.live=true;await clean();besideDlg('nvme0n1');await until(()=>$q('.bslive')&&!$q('.bslive').hidden);ok('36. from Settings on a live start: the plan is shown, and that the stick has to keep its files first; it cannot be started',!!$q('.bslive')&&!$q('.bslive').hidden&&$q('.bsgo').disabled);

 /* ---- on the stick ---- */
 await ask();pick('keep');go();await until(()=>sent.length);ok('37. keep my files on this stick: as before, its own administrator prompt and request',asked.length==1&&asked[0][1]=='keepfiles'&&sent.map(x=>x[0]).join()=='keepfiles',[asked,sent]);
 await ask({disks:[STICK]});ok('38. no disk to install onto: the stick alone, as before',!$q('.kfq input')&&/Keep your files on this USB stick/.test(O('h3').textContent)&&document.activeElement==O('.ok'));

 /* ---- words ---- */
 const bad=[],texts=r=>{const w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT),o=[];let n;while(n=w.nextNode()){const e=n.parentElement;if(n.nodeValue.trim()&&!e.closest('.oown,.fdekey,option,.titlebar'))o.push(n.nodeValue.trim())}return o};
 const inAll=async(what,sel,open)=>{await open();const en=texts($q(sel));for(const [l] of LANGS.filter(x=>x[0]!='en')){S.lang=l;a11yApply();await open();await wait(60);const t=texts($q(sel));if(t.length!=en.length)bad.push([what,l,t.length,en.length]);t.forEach((x,i)=>{if(x==en[i]&&/\p{L}/u.test(x)&&!(x=='Passphrase'&&l=='de'))bad.push([what,l,x])})}S.lang='en';a11yApply();await wait(60);return en.length};
 const c1=await inAll('question','.kfq .rmbox',async()=>{await ask({keep:true,disks:[STICK,WIN('ntfs'),SECOND]});pick('disk')}),c2=await inAll('stick','.kfq .rmbox',()=>ask({disks:[STICK]}));M.live=false;const c3=await inAll('second','.kfq .rmbox',()=>two({disks:[STICK,WIN('ntfs')]}));M.live=true;
 ok('39. every word of the question in each of the '+LANGS.length+' languages',!bad.length&&c1>=15&&c2>=6&&c3>=8,[c1,c2,c3,bad]);bad.length=0;
 M.disks=[STICK,BLANK];await inAll('window','.fde64w',async()=>{await clean();await fdeInstall('nvme0n1','');F('short','short')});
 await inAll('key','.fde64w',async()=>{await clean();await fdeInstall('nvme0n1','');F(PASS,PASS);await until(()=>W().querySelector('.fdekey'))});
 await inAll('typed','.fde64w',async()=>{await clean();await fdeInstall('nvme0n1','');F(PASS,PASS);await until(()=>W().querySelector('.fdekey'));W().querySelector('.fdenext').click();await until(()=>W().querySelector('.fderk'));K('no');await until(say)});
 await inAll('done','.fde64w',async()=>{await clean();await fdeInstall('nvme0n1','');F(PASS,PASS);await until(()=>W().querySelector('.fdekey'));W().querySelector('.fdenext').click();await until(()=>W().querySelector('.fderk'));K(KEY);await until(()=>W().querySelector('.fdeok'))});
 ok('40. ...and of the encrypted installation: the passphrase, the recovery key, typing it back, the end',!bad.length,bad);
 await ask({keep:true,disks:[STICK,WIN('ntfs'),SECOND]});
 ok('41. every box has its name, every way its explanation, and the question its own',$a('.kfq input,.kfq select').every(e=>e.closest('label')||O('label[for='+e.id+']'))&&$a('.kfq [aria-describedby]').every(e=>e.getAttribute('aria-describedby').split(' ').every(i=>O('#'+i)))&&O('#'+O('.rmbox').getAttribute('aria-labelledby')).textContent.length>10);
 await clean();rd=_rd;elevate=_el;return{checks:C}}`;
module.exports = {STEPS, N: 41};
