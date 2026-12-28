// 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 12; 1.6.3 Part 26, item 4): install from the archive.
// An archive that held an installer showed it as one file among the others: Archive Manager named nothing and offered no Install…. Now
// (desktop/arcinst165.js) both windows name the installers above the list, with Install…: a .RAPP read from the archive and given to
// rappInstall (an update named as one), any other kind extracted alone and opened with the installation wizard, an install script named
// but not run, a file the antivirus kept back never opened. The steps taken in the desktop page, the same in Chromium (arcinst165_t.js)
// and on Lite (iso/qt/webkit/arcinst165_ci.py). rudolfd is a stand-in here, in the page (rd replaced), for the disk's window. A module:
// STEPS is the page's code, as a string (no // comments in the page's code).
//   await __ai165(dir) -> {checks: [[name, ok, detail]...]}  (COUNT checks). The page must have been loaded with window.RUDOLFD set.
const COUNT = 19;
const STEPS = String.raw`(function(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||10000)){let r=null;try{r=await f()}catch(e){}if(r)return r;await wait(40)}return null};
 const closeAll=()=>wins.slice().forEach(w=>{try{w.close()}catch(e){}});
 const HOSTILE='<img src=x onerror="window.__ai165x=1">.deb';
 const bar=W=>W.body.querySelector('.arcinst');
 const rows=W=>[...W.body.querySelectorAll('.arcinst .arcinsr')];
 const rowOf=(W,p)=>rows(W).find(r=>r.dataset.path==p);
 const kind=(W,p)=>{const r=rowOf(W,p);return r?r.querySelector('.arcinsk').textContent:null};
 const said=W=>{const s=W.body.querySelector('.arcinsts');return s?s.textContent:''};
 const txt=v=>typeof v=='string'&&/^data:/.test(v)?atob(v.slice(v.indexOf(',')+1)):v;
 const flat=(o,pre)=>{const r={};for(const[k,v]of Object.entries(o||{})){if(isDir(v))Object.assign(r,flat(v,pre+k+'/'));else r[(pre+k).toUpperCase()]=v}return r};
 const openPage=async at=>{const W=await archiveApp(at),st=W.body.querySelector('.stat');await until(()=>st.textContent&&!/^Reading/.test(st.textContent)&&W.body.querySelector('.arctw table'),8000);return W};
 const mkZip=async(D,nm,files)=>{const z=new JSZip();for(const[k,v]of Object.entries(files))v==null?z.folder(k):z.file(k,v);D[nm]='data:application/zip;base64,'+await z.generateAsync({type:'base64'});fsSave()};
 const APP=v=>JSON.stringify({id:'test.hello',name:'Hello',icon:'👋',version:v,html:'<p>hi</p>',permissions:[]});
 const S={bodies:[],wz:[],ri:[]};
 const DISK=()=>[{name:'Setup/',size:0,dir:true},{name:'Setup/install-me.run',size:40,dir:false},{name:'bad'+String.fromCharCode(10)+'name.deb',size:2,dir:false},{name:'notes.txt',size:5,dir:false},{name:'DISK.RAPP',size:APP('3.0').length,dir:false}];
 const stub=async(p,o)=>{o=o||{};const post=(o.method||(o.body!=null?'POST':'GET'))=='POST',a=String(p).split('?')[0];
  if(a=='dl/zip'&&/[?&]entry=/.test(p)){const b=new TextEncoder().encode(APP('3.0'));return {arrayBuffer:async()=>b.buffer}}
  if(a=='dl/zip'){const it=DISK();return {ok:true,items:it,more:false,total:it.length,bytes:it.reduce((s,x)=>s+x.size,0)}}
  if(a=='dl/unzip'){S.bodies.push(o.body===undefined?null:o.body);return {ok:true,message:'started'}}
  if(a=='job')return {ok:true,name:'dl-unzip',running:false,status:0,log:'done'};
  if(a=='dl/unzipped'){if(post)return {ok:true};return {ok:true,running:false,acct:'',dest:'/persist/accounts/uAnnA1b2/Documents/BIG',dirs:['Setup'],files:[{path:'Setup/install-me.run',disk:'Setup/install-me.run',size:40}],end:'done 1 0',skipped:0,links:0}}
  if(a=='dl/file'){S.del=p;return {ok:true}}
  return {ok:true}};
 window.__ai165=async function(base){const C=[],ok=(n,c,d)=>C.push([n,!!c,c?'':JSON.stringify(d===undefined?null:d).slice(0,700)]);try{
  closeAll();SECC.av.on=false;const NT=[];window.notify=(t,b)=>{NT.push(t+': '+b)};const D=node(base);window.elevate=async()=>true;
  const realWz=window.installWizard;window.installWizard=p=>{S.wz.push({p:[...p],v:node(p),disk:wzDiskPath(p)});return {}};
  try{const all=rappList();delete all['test.hello'];svj(RAPPK,all);delete APPS['rapp:test.hello']}catch(e){}
  await mkZip(D,'KIT.ZIP',{'MY.RAPP':APP('1.0'),'app/setup.exe':'MZsetup','tools/a.exe':'MZa','tools/b.exe':'MZb','pkg/tool.deb':'!<arch>deb','install.sh':'#!/bin/sh\necho hi','readme.txt':'read me'});
  const at=[...base,'KIT.ZIP'];let W=await openPage(at);
  await until(()=>kind(W,'MY.RAPP')&&/Hello/.test(kind(W,'MY.RAPP')),4000);
  const ps=rows(W).map(r=>r.dataset.path);
  ok('1. the page\'s window names the installers above the list, shallowest first; a .exe not named as an installer, of several, and other files are not named',
   bar(W)&&bar(W).nextElementSibling==W.body.querySelector('.al')&&W.body.querySelector('.arcinsth').textContent=='This archive holds installers:'&&ps.join('|')=='MY.RAPP|install.sh|app/setup.exe|pkg/tool.deb',ps);
  ok('2. each with what it is: an app package by its own name and version, a Windows installer, a Debian package',
   kind(W,'MY.RAPP')=='Hello 1.0, an app for Rudolf OS'&&kind(W,'app/setup.exe')=='A Windows installer'&&kind(W,'pkg/tool.deb')=='A package for Linux (Debian)',[kind(W,'MY.RAPP'),kind(W,'app/setup.exe'),kind(W,'pkg/tool.deb')]);
  const sh=rowOf(W,'install.sh');
  ok('3. install.sh is named with no Install… (Rudolf OS does not run install scripts by itself), and says what to do',sh&&!sh.querySelector('.arcinsb')&&sh.querySelector('.arcinsno').textContent=='Extract it, then run it in Linux’s Terminal: Rudolf OS does not run install scripts by itself.',sh&&sh.textContent);
  const keys0=Object.keys(D).sort().join('|');
  rowOf(W,'MY.RAPP').querySelector('.arcinsb').click();await until(()=>/installed/.test(said(W)),6000);
  ok('4. Install… on the .RAPP: installed from the archive (in the Start menu), nothing extracted',rappList()['test.hello']&&rappList()['test.hello'].version=='1.0'&&APPS['rapp:test.hello']&&said(W)=='Hello is installed: it is in the Start menu.'&&Object.keys(D).sort().join('|')==keys0,[said(W),Object.keys(D)]);
  rowOf(W,'pkg/tool.deb').querySelector('.arcinsb').click();await until(()=>S.wz.length,6000);
  const out=Object.keys(D).find(k=>/^KIT( \(\d\))?$/.test(k)&&isDir(D[k])),ff=out?flat(D[out],''):{};
  ok('5. Install… on the .deb: it alone is extracted, beside the archive in a folder named after it, its own folder kept',out&&Object.keys(ff).join('|')=='PKG/TOOL.DEB'&&txt(ff['PKG/TOOL.DEB'])=='!<arch>deb',[out,Object.keys(ff)]);
  ok('6. ...and opened with the installation wizard, at the file extracted',S.wz.length==1&&S.wz[0].p.join('/')==[...base,out,'PKG','TOOL.DEB'].join('/')&&txt(S.wz[0].v)=='!<arch>deb'&&/is extracted to /.test(said(W)),[S.wz,said(W)]);
  closeAll();if(out)delete D[out];fsSave();
  await mkZip(D,'KIT2.ZIP',{'hello-2.rapp':APP('2.0'),'docs/x.txt':'x'});W=await openPage([...base,'KIT2.ZIP']);
  await until(()=>/update/.test(kind(W,'hello-2.rapp')||''),4000);
  ok('7. a .RAPP of an app installed already, in another version: named as its update, with both versions',kind(W,'hello-2.rapp')=='An update of Hello (installed: 1.0; this one: 2.0)'&&W.body.querySelector('.arcinsth').textContent=='This archive holds an installer:',kind(W,'hello-2.rapp'));
  closeAll();await mkZip(D,'KIT3.ZIP',{'same.rapp':APP('1.0'),'broken.rapp':'{not json','solo/game.exe':'MZgame',['x/'+HOSTILE]:'d'});W=await openPage([...base,'KIT3.ZIP']);
  await until(()=>/installed already/.test(kind(W,'same.rapp')||'')&&/Not an app/.test(kind(W,'broken.rapp')||''),4000);
  ok('8. ...in the same version: named as installed already',kind(W,'same.rapp')=='Hello, installed already (the same version 1.0)',kind(W,'same.rapp'));
  ok('9. a .RAPP that is not a package: said, and its Install… off',/^Not an app package: /.test(kind(W,'broken.rapp'))&&rowOf(W,'broken.rapp').querySelector('.arcinsb').disabled,kind(W,'broken.rapp'));
  ok('10. an archive\'s only .exe is named, as a Windows program; a name that is markup stays text',kind(W,'solo/game.exe')=='A Windows program'&&rowOf(W,'x/'+HOSTILE)&&rowOf(W,'x/'+HOSTILE).querySelector('.arcinsn').textContent=='📦 x/'+HOSTILE&&!bar(W).querySelector('img')&&!window.__ai165x,rows(W).map(r=>r.dataset.path));
  closeAll();const six={};['a.deb','b.deb','c.run','d.bin','e.AppImage','f.msi'].forEach(n=>six[n]='z');six['g.txt']='g';await mkZip(D,'SIX.ZIP',six);W=await openPage([...base,'SIX.ZIP']);
  const more=W.body.querySelector('.arcinsm');
  ok('11. six installers: four named, the rest counted',rows(W).length==4&&more&&more.textContent=='and 2 more: tick them in the list to extract them.'&&kind(W,'f.msi')==null,[rows(W).length,more&&more.textContent]);
  closeAll();await mkZip(D,'NONE.ZIP',{'a.txt':'a','b/c.png':'c'});W=await openPage([...base,'NONE.ZIP']);
  ok('12. an archive with no installer: no bar',!bar(W),bar(W)&&bar(W).textContent);
  closeAll();
  window.rd=stub;D['BIG.ZIP']=dlMkRef('/persist/accounts/uAnnA1b2/Documents/BIG.ZIP',5000000,'full');fsSave();const p=[...base,'BIG.ZIP'];
  const before=new Set(wins);openPath(p);W=await until(()=>wins.find(w=>!before.has(w)&&w.body&&w.body.querySelector('.dlzl .arctw table')),8000);
  await until(()=>W&&/this one: 3\.0/.test(kind(W,'DISK.RAPP')||''),4000);
  ok('13. the disk\'s window: the same bar above its list; a name that cannot be sent is named with no Install…',W&&bar(W)&&bar(W).nextElementSibling==W.body.querySelector('.dlzl')&&rowOf(W,'Setup/install-me.run').querySelector('.arcinsb')&&!rowOf(W,'bad\nname.deb').querySelector('.arcinsb')&&rowOf(W,'bad\nname.deb').querySelector('.arcinsno').textContent=='Its name cannot be sent to be extracted.',W&&rows(W).map(r=>r.textContent));
  window.rappInstall=async o=>{S.ri.push(o);return true};
  rowOf(W,'DISK.RAPP').querySelector('.arcinsb').click();await until(()=>S.ri.length,4000);
  ok('14. ...a .RAPP on the disk: read from the archive by rudolfd (its first bytes) and given to rappInstall, nothing extracted',S.ri.length==1&&S.ri[0].id=='test.hello'&&S.ri[0].version=='3.0'&&!S.bodies.length,[S.ri,S.bodies]);
  S.wz.length=0;rowOf(W,'Setup/install-me.run').querySelector('.arcinsb').click();await until(()=>S.wz.length,8000);
  ok('15. ...Install… on a .run: rudolfd is asked to extract exactly that one name',S.bodies[0]=='Setup/install-me.run',S.bodies);
  ok('16. ...and the wizard is opened at it, told its name on the disk where rudolfd put it',S.wz.length==1&&S.wz[0].disk=='/persist/accounts/uAnnA1b2/Documents/BIG/Setup/install-me.run'&&S.wz[0].p.at(-1)=='install-me.run',S.wz);
  await until(()=>!DLZ.run,6000);await wait(200);
  SECC.av.on=true;SECC.av.act='delete';const realScan=window.dlScanBig;window.dlScanBig=async()=>['Test.Not-A-Virus'];S.wz.length=0;S.del=null;
  const W2=W.el.isConnected?W:null;
  if(W2){rowOf(W2,'Setup/install-me.run').querySelector('.arcinsb').click();await until(()=>/not put in place/.test(said(W2)),8000)}
  ok('17. ...one the antivirus deletes is never opened, and that is said',W2&&!S.wz.length&&/^dl\/file\?path=.*install-me\.run&to=del$/.test(String(S.del))&&said(W2)=='install-me.run was not put in place (the antivirus may have kept it back), so it is not installed.',[S.wz,S.del,W2&&said(W2)]);
  window.dlScanBig=realScan;SECC.av.on=false;await until(()=>!DLZ.run,6000);
  ok('18. the wizard\'s own name for a file is unchanged for any other path',wzDiskPath([...base,'nothing.deb'])==null);
  window.installWizard=realWz;
  ok('19. no page element was made from a name',!window.__ai165x);
  closeAll();
 }catch(e){ok('the steps ran without an error',false,String(e&&e.stack||e))}return {checks:C}};
})()`;
module.exports = {STEPS, COUNT};
