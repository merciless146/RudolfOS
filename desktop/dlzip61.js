/* ===== 1.6.1 (the owner, 2026-11-20): ZIP files kept on the disk =====
   "Archive Manager would list what's inside a large ZIP without loading it into memory, and Extract here would unpack it next to
   the ZIP, with a progress window, using the same unpacking Add games… already uses."
   A download larger than 1.5 MB stays on the disk, in the account's folder (/home/rudolf/Downloads/.accounts/<id>/), and Downloads
   holds a reference to it (dl27.js). Archive Manager and Extract here read an archive into the page, so for such a ZIP they said
   "Archive Manager opens archives up to 1.5 MB". Now:
   - opening it (dl27.js dlOpen, File Explorer's Open with › Archive Manager, Archive Manager given its path): a window lists what is
     inside (rudolfd dl/zip: names, sizes, folders; at most 20,000 entries), with Extract here;
   - Extract here (that window's, or File Explorer's): rudolfd dl/unzip unpacks it as the desktop user (dlzip.sh) and moves each file
     flat into the account's folder; a progress window shows the file, n of N and the bytes, with Cancel. Then a folder named after
     the ZIP, beside it (dlUniq), holds its sub-folders as in the ZIP, each file a reference to its file on the disk (dlRefsAdd),
     checked by the antivirus as dlAdopt checks a file found in the folder (blocked or quarantined ones are said); then the files are
     saved, File Explorer drawn again and a notification says where they are.
   While it runs (and until its references are saved) rudolfd's dl/home says "unzip", so dlAdopt does not take the files in as
   downloads of their own, in any page (the native desktop's Explorer window is a page of its own, Oracle's another). The same on
   Standard, Native and Lite: it is the page's own code. ===== */
window.__dlzip61=1;
const DLZ={run:null};
/* the account's folder (acct) and the file's name on the disk for a reference to a ZIP kept on the disk, or null; 1.6.3 Part 10,
   item 1: a ZIP at any other path the account may read says just where it is (p), and is listed and extracted there */
/* 1.6.4 (docs/plan-1.6.4.md Part 29): a RAR or a 7-Zip archive the same way: rudolfd's dlzip.sh hands it to rudolf-unarc, the confined
   reader; the page never reads one, so even a small one goes to the disk first (dlzToDisk) */
const DLZ_EXT=/^(ZIP|RAR|7Z)$/,dlzArc=p=>Array.isArray(p)&&/^(RAR|7Z)$/.test(ext(p.at(-1)));
/* a small RAR or 7-Zip kept in the page, in a home that is on the disk (home56.js): the file is there too, in one of the folders
   Linux apps see, so it is named where it is and nothing is moved (a larger one is a reference to that same place already) */
function dlzHomeFile(path){const v=node(path);if(typeof v!='string'||isDlRef(v)||!dlzArc(path)||typeof hdOn!='function'||!hdOn())return null;
 const hp=homePath(),rest=path.slice(hp.length);if(rest.length<2||!hp.every((x,k)=>path[k]==x)||!HD_TOP[rest[0]]||rest[0]=='DOWNLOADS')return null;   /* (Downloads has its own store: dlzToDisk) */
 const rel=hdRel(rest),s=HD.snap.get(rel);if(!s||s.d||s.v!==v||!s.ver)return null;   /* (written, and as the page has it) */
 return {p:HD_ROOT+HD.acct+'/'+rel,s:hdBytes(v).length}}
function dlzOf(path){const v=node(path),i=(isDlRef(v)&&dlRefInfo(v))||dlzHomeFile(path);if(!i||!DLZ_EXT.test(ext(path.at(-1))))return null;
 const p=String(i.p||''),m=/^\/home\/rudolf\/Downloads\/\.accounts\/([a-z0-9-]{1,64})\/([^/]+)$/.exec(p);
 if(m)return {i,acct:m[1],name:m[2]};return p.charAt(0)=='/'&&/\.(zip|rar|7z)$/i.test(p)?{i,p}:null}
const dlzQ=z=>z.acct?'name='+encodeURIComponent(z.name)+'&acct='+encodeURIComponent(z.acct):'path='+encodeURIComponent(z.p);
const dlzC=s=>String(s).toUpperCase().replace(/[\\\/:*?"<>|]/g,'_').slice(0,60)||'_';
const dlzWait=ms=>new Promise(r=>setTimeout(r,ms));
/* 1.6.3 Part 26, item 2: what an extraction changed, said after it -- the names given another one ([in the ZIP, as it is now]: a
   free name, a cut, a character a name on C: cannot hold; C:'s capitals are its own rule, not a change), the names left out and
   the links left out (rudolfd's dl/unzipped "skipped" and "links") */
function dlzSaid(ch,r){const k=ch.length,sk=+(r&&r.skipped)||0,lk=+(r&&r.links)||0,pl=(n,a,b)=>n==1?a:b;let t='';
 if(k)t+=` ${k.toLocaleString()} ${pl(k,'name was','names were')} changed: ${ch.slice(0,3).map(([a,b])=>a+' → '+b).join(', ')}${k>3?'…':''}.`;
 if(sk)t+=` ${sk.toLocaleString()} ${pl(sk,'name was','names were')} left out (no free name, a new line or a tab in ${pl(sk,'it','them')}, or a name that could not be read).`;
 if(lk)t+=` ${lk.toLocaleString()} ${pl(lk,'link was','links were')} left out: only files and folders are extracted.`;
 return t}
/* on the disk: where a file's name in the ZIP and its name there first differ, once per name */
function dlzDiskChanged(files){const ch=[],seen=new Set();
 for(const f of files){if(!f.disk)continue;const a=String(f.path||'').split('/'),b=String(f.disk).split('/');
  for(let i=0;i<Math.min(a.length,b.length);i++)if(a[i]!==b[i]){const key=a.slice(0,i+1).join('/');if(!seen.has(key)){seen.add(key);ch.push([a[i],b[i]])}break}}
 return ch}
/* the window: what is inside (the first 3,000 rows drawn; all are extracted) */
async function dlZipWin(path){const nm=path.at(-1),z=dlzOf(path);
 if(!z)return dlInfo(path,'Archive Manager opens archives up to 1.5 MB, and larger ones kept on the disk (in your home, on a drive, or in /tmp).'+(isDlRef(node(path))?' This one is not on the disk yet.':''));
 const W=appWin('archive','Archive Manager - '+nm,'📦',640,440);W.body.style.cssText='display:flex;flex-direction:column';
 W.body.innerHTML=ttUi`<div class='xb'><button class='dlzo'>Open…</button><button class='dlzx' disabled>Extract here</button><button class='dlzt' disabled>Extract to…</button><button class='dlzes' disabled>Extract selected</button><button class='dlzpv' disabled>Preview</button></div><div class='al dlzl' style='flex:1;overflow:auto;background:var(--wbg,#fff)'></div><div class='stat dlzs'>Reading the archive…</div>`;
 const q=s=>W.body.querySelector(s),list=q('.dlzl'),stat=q('.dlzs'),bx=q('.dlzx'),tx=q('.dlzt');
 bx.onclick=()=>dlZipExtract(path);
 tx.onclick=()=>dlZipTo(path);
 q('.dlzo').onclick=()=>arcOpenAnother(W);   /* (1.6.5, track A2 item 11: one window, arcone165.js) */
 let j;try{j=await rd('dl/zip?'+dlzQ(z))}catch(e){stat.textContent=/not a ZIP|^This archive |^This is one part /.test(e.message)?e.message:'This archive could not be read ('+e.message+').';return W}
 const items=j.items||[],files=items.filter(x=>!x.dir);
 /* (1.6.5, track A2 item 13) a tree, sorted, filtered, ticks counted (arctree165.js; up to 3,000 rows drawn, the rest folded or filtered
    into view); the totals in the title */
 const T=arcTree(W,list,items,{ck:'dlzck',can:x=>dlzNameOk(x.name)});arcTitle(W,nm,+(z.i&&z.i.s)||0,j.bytes||0);
 const nf=j.more?j.total-items.filter(x=>x.dir).length:files.length;
 stat.textContent=`${nf.toLocaleString()} file(s), ${fmtB(j.bytes||0)} unpacked, in ${nm}`+(j.more?` (the first ${items.length.toLocaleString()} of ${j.total.toLocaleString()} entries are listed; Extract here unpacks them all)`:'');
 /* 1.6.3 Part 26, item 6: a damaged archive is named as damaged before anything is written, and not offered for extraction (rudolfd
    tests archives up to 128 MB as it lists them; a larger one is tested as it is extracted, which then stops and keeps nothing) */
 if(j.damaged!=null){const k=+j.damaged||0,w=String(j.damagedNames||'');
  stat.textContent=`This archive is damaged: ${k?k.toLocaleString()+' file(s) in it fail their checksum'+(w?' ('+w+')':''):'it could not be read to its end'}. It cannot be extracted; download it again.`;
  stat.style.color='#b91c1c';dlzOneWin(W,path,z,items,false,T);return W}
 bx.disabled=tx.disabled=false;dlzOneWin(W,path,z,items,true,T);if(typeof arcInstDisk=='function')arcInstDisk(W,list,path,z,items);return W}   /* (track A2 item 12: install from the archive, arcinst165.js) */   /* (1.6.5, track A2 item 11: ticks, Extract selected, Preview) */
/* Extract here */
/* (1.6.5, track A2 item 11) names: Extract selected -- only those files of it, sent as the request's body, one a line */
async function dlZipExtract(path,into,same,names){const nm=path.at(-1),z=dlzOf(path),parent=path.slice(0,-1),acct=!!(z&&z.acct);
 const no=t=>notify(into?'Extract to…':'Extract here',t,{kind:'error'});
 if(!z)return no(nm+' is not a ZIP kept on the disk, so it cannot be extracted.');
 if(acct&&z.acct!=dlAcct())return no(nm+' is kept with the downloads from before 1.5.5, which every account shares: copy it into your own Downloads first.');
 if(acct&&!into&&(!isDir(node(parent))||!fsCanWrite(parent)))return no('Files cannot be extracted into '+pShow(parent)+'.');
 if(into&&into.vfs&&(!isDir(node(into.vfs))||!fsCanWrite(into.vfs)))return no('Files cannot be extracted into '+pShow(into.vfs)+'.');
 if(into&&into.disk&&!into.disk.startsWith('/'))return no('That folder is not on the disk.');
 if(DLZ.run)return no('Another archive is being extracted. Try again when it has finished.');
 /* 1.6.4 (docs/plan-1.6.4.md Part 5, item 1): a folder on the disk goes to rudolfd as a line of the request (dest=), with what
    happens to a name already there; a folder in the account's own files needs nothing but the flat move, which is the same job */
 const dq=into&&into.disk?'&dest='+encodeURIComponent(into.disk)+(same?'&same='+same:''):'';
 const nb=Array.isArray(names)&&names.length?names.join('\n'):undefined;
 try{await rdPost('dl/unzip?'+dlzQ(z)+dq,nb)}catch(e){return no(/busy|another task/i.test(e.message)?'Rudolf OS is busy with another task. Try again in a moment.':nm+' could not be extracted: '+e.message)}
 DLZ.run={path};DLN.ing=(DLN.ing||0)+1;
 const W=win('Extracting '+nm,'📦',480,210);
 W.body.innerHTML=ttUi`<p class='msg dlzn'>Starting…</p><div class='dsbar'><i style='width:3%'></i></div><p class='msg dlzb' style='color:#6b7280'></p><div style='text-align:right'><button class='dlzc'>Cancel</button></div>`;
 const note=W.body.querySelector('.dlzn'),bar=W.body.querySelector('.dsbar i'),sub=W.body.querySelector('.dlzb'),cb=W.body.querySelector('.dlzc');
 const show=(t,s,pct)=>{note.textContent=t;sub.textContent=s||'';if(pct!=null){bar.style.width=Math.max(3,Math.min(100,pct))+'%';if(typeof winProgress=='function')winProgress(W,pct>=100?null:pct,'zip')}};   /* (1.6.1 Part 25: and on its minimized window's taskbar button) */
 let stop=false,tot=0,bytes=0;
 cb.onclick=async()=>{if(stop)return;stop=true;cb.disabled=true;show('Stopping…','');try{await rdPost('dl/unzip?stop=1')}catch(e){}};
 try{
  /* the job: its log's last lines (the log is only its end; the whole result is read afterwards) */
  for(let k=0;;k++){await dlzWait(k?700:300);let j;try{j=await rd('job')}catch(e){continue}
   const ls=(j.log||'').split('\n');let pr=null,fl=null;
   for(let i=ls.length-1;i>=0&&(!pr||!fl||!tot);i--){const l=ls[i];let m;
    if(!pr&&(m=/^progress (\d+) (\d+) (.*)$/.exec(l)))pr=m;else if(!fl&&/^file /.test(l))fl=l.slice(5).split('\t');else if(!tot&&(m=/^total (\d+) (\d+)$/.exec(l))){tot=+m[1];bytes=+m[2]}}
   if(!stop){if(fl)show('Putting the files in place: '+fl[0].split('/').pop(),fmtB(bytes)+' unpacked',85);
    else if(pr)show('Unpacking '+pr[3].split('/').pop(),`${(+pr[1]).toLocaleString()} of ${(+pr[2]).toLocaleString()} files · about ${fmtB(bytes*pr[1]/Math.max(1,+pr[2]))} of ${fmtB(bytes)}`,3+pr[1]/Math.max(1,+pr[2])*77)}
   if(j.name!='dl-unzip'||!j.running&&j.status>=0)break}
  cb.disabled=true;
  let r;try{r=await rd('dl/unzipped')}catch(e){r={files:[],dirs:[],end:'error '+e.message}}
  const end=String(r.end||''),files=r.files||[],dirs=r.dirs||[],dest=String(r.dest||'');
  if(/^error /.test(end)||!end&&!files.length){show('Not extracted',end.slice(6)||'The extraction stopped unexpectedly.',100);no(nm+' was not extracted: '+(end.slice(6)||'the extraction stopped unexpectedly.'));return}
  if(!files.length&&!dirs.length){show(/^stopped/.test(end)?'Stopped':'Nothing to extract',/^stopped/.test(end)?'Nothing was extracted.':nm+' holds no files.',100);if(!/^stopped/.test(end))notify('Extract here',nm+' holds no files.');setTimeout(()=>{try{W.close()}catch(e){}},1500);return}
  /* 1.6.3 Part 10, item 1: a ZIP at a path is unpacked into a folder beside itself, on the disk, not into the page's own folders
     (rudolfd says where with dest), so each file is checked by the antivirus at its path there, quarantined or deleted through
     rudolfd too, and there is no reference to make */
  if(dest){const base=dest.replace(/\/+$/,'')+'/',blocked=[],quar=[],unchecked=[],okd=[];let done=0;   /* (okd: put in place, for Install…: track A2 item 12) */
   for(const f of files){const rel=String(f.disk||f.path||'');if(!rel)continue;const NM=rel.split('/').pop();let av='off';
    done++;if(done%20==1||done==files.length)show(SECC.av.on?'Checking the files with the antivirus':'Done',`${done.toLocaleString()} of ${files.length.toLocaleString()} files`,85+done/files.length*15);
    if(SECC.av.on){let th;try{th=await dlScanBig(base+rel,'path',f.size,NM,false)}catch(e){unchecked.push(NM);continue}
     av=f.size>DL_AVPART*2?'part':'full';
     if(th.length){const qm=SECC.av.act=='quarantine';logEvt('av',`${qm?'Quarantined':'Blocked'} ${NM} (extracted from ${nm}): ${th.join(', ')}`);
      try{if(qm){const q=await rdPost('dl/file?path='+encodeURIComponent(base+rel)+'&to=quar');QUAR.push({id:Date.now()+Math.random(),n:NM,from:[...parent],th,t:Date.now(),data:dlMkRef(q.path,f.size,av),src:'download'});saveQ();quar.push(NM)}
       else{await rdPost('dl/file?path='+encodeURIComponent(base+rel)+'&to=del');blocked.push(NM)}}catch(e){unchecked.push(NM)}
      continue}}okd.push(rel)}
   const stopped=/^stopped/.test(end),n=Math.max(0,files.length-quar.length-blocked.length);
   const bad=(quar.length?` The antivirus quarantined ${quar.length}: ${quar.slice(0,3).join(', ')}${quar.length>3?'…':''}.`:'')+(blocked.length?` The antivirus blocked and deleted ${blocked.length}: ${blocked.slice(0,3).join(', ')}${blocked.length>3?'…':''}.`:'')+
    (unchecked.length?` ${unchecked.length} could not be checked and ${unchecked.length==1?'is':'are'} left as ${unchecked.length==1?'it is':'they are'}.`:'');
   const said=dlzSaid(dlzDiskChanged(files),r);
   show(stopped?'Stopped':'Extracted',`${n.toLocaleString()} file(s) in ${dest}.${said}${bad}`,100);
   notify(stopped?'Extraction stopped':'Extracted',`${stopped?'Stopped: ':''}${n.toLocaleString()} file(s) from ${nm} are in ${dest}.${said}${bad}`,{kind:quar.length||blocked.length?'error':''});
   setTimeout(()=>{try{W.close()}catch(e){}},quar.length||blocked.length?0:1500);return {dest:base,ok:okd}}
  /* the folder beside the ZIP, its sub-folders as in the ZIP */
  /* 1.6.4 Part 5, item 1: into the folder the person chose, or (as before) a new folder beside the ZIP */
  const dst=into&&into.vfs?into.vfs:null,P=node(dst||parent);if(!isDir(P)){no('The folder of '+nm+' is not there any more.');return}
  const fn=dst?null:dlUniq(P,dlzC(nm.replace(/\.ZIP$/i,''))),root=dst?P:{},dm=new Map([['',root]]),rep=same=='replace';
  const CH=[];   /* (1.6.3 Part 26, item 2) */
  const dirFor=parts=>{let d=root,key='';for(const p of parts){key=key?key+'/'+p:p;if(dm.has(key)){d=dm.get(key);continue}let c=dlzC(p);if(!isDir(d[c])){if(c in d&&!rep)c=dlUniq(d,c);d[c]={}}if(c!==String(p).toUpperCase())CH.push([p,c]);d=d[c];dm.set(key,d)}return d};
  dirs.forEach(x=>dirFor(String(x).split('/').filter(Boolean)));
  const base=DLADIR(),blocked=[],quar=[],unchecked=[];let n=0,done=0;
  for(const f of files){const parts=String(f.path).split('/').filter(Boolean);if(!parts.length)continue;const d=dirFor(parts.slice(0,-1)),NM=dlzC(parts.at(-1));let av='off';
   done++;if(done%20==1||done==files.length)show(SECC.av.on?'Checking the files with the antivirus':'Making the folder',`${done.toLocaleString()} of ${files.length.toLocaleString()} files`,85+done/files.length*15);
   if(SECC.av.on){let th;try{th=await dlScanBig(f.disk,'home',f.size,NM,false)}catch(e){unchecked.push(NM);continue}
    av=f.size>DL_AVPART*2?'part':'full';
    if(th.length){const qm=SECC.av.act=='quarantine';logEvt('av',`${qm?'Quarantined':'Blocked'} ${NM} (extracted from ${nm}): ${th.join(', ')}`);
     try{if(qm){const q=await rdPost('dl/file?name='+encodeURIComponent(f.disk)+'&from=home&to=quar'+DLAQ());QUAR.push({id:Date.now()+Math.random(),n:NM,from:[...parent,fn,...parts.slice(0,-1).map(dlzC)],th,t:Date.now(),data:dlMkRef(q.path,f.size,av),src:'download'});saveQ();quar.push(NM)}
      else{await rdPost('dl/file?name='+encodeURIComponent(f.disk)+'&from=home&to=del'+DLAQ());blocked.push(NM)}}catch(e){unchecked.push(NM)}
     continue}}
   const n2=rep&&NM in d?NM:dlUniq(d,NM);d[n2]=dlMkRef(base+f.disk,f.size,av);dlRefsAdd(base+f.disk);n++;if(n2!==String(parts.at(-1)).toUpperCase())CH.push([parts.at(-1),n2])}
  if(fn)P[fn]=root;fsSave();try{EXPL.forEach(x=>x())}catch(e){}
  const where=pShow((dst||[...parent,fn])),stopped=/^stopped/.test(end);
  const bad=(quar.length?` The antivirus quarantined ${quar.length}: ${quar.slice(0,3).join(', ')}${quar.length>3?'…':''}.`:'')+(blocked.length?` The antivirus blocked and deleted ${blocked.length}: ${blocked.slice(0,3).join(', ')}${blocked.length>3?'…':''}.`:'')+
   (unchecked.length?` ${unchecked.length} could not be checked and ${unchecked.length==1?'is':'are'} left in Downloads, to be checked again.`:'');
  const said=dlzSaid(CH,r);
  show(stopped?'Stopped':'Extracted',`${n.toLocaleString()} file(s) in ${where}.${said}${bad}`,100);
  notify(stopped?'Extraction stopped':'Extracted',`${stopped?'Stopped: ':''}${n.toLocaleString()} file(s) from ${nm} are in ${where}.${said}${bad}`,{kind:quar.length||blocked.length?'error':'',action:()=>explorer(dst||[...parent,fn])});
  if(!bad)setTimeout(()=>{try{W.close()}catch(e){}},1500);return {at:dst||[...parent,fn]}}
 catch(e){console.warn('extract',e);show('Not extracted',e&&e.message||'',100);no(nm+' was not extracted: '+(e&&e.message||'it stopped unexpectedly.'))}
 finally{DLZ.run=null;if(typeof winProgress=='function')winProgress(W,null,'zip');
  /* the references saved (on the native desktop: in rudolfd's copy, which Oracle's page reads), then the result taken, so dl/home no
     longer says "unzip" and dlAdopt looks at the folder again (a file left unreferenced is then taken in as before) */
  try{if(typeof oaDrained=='function')await oaDrained()}catch(e){}
  try{await rdPost('dl/unzipped')}catch(e){}
  DLN.ing=Math.max(0,(DLN.ing||0)-1)}}
/* 1.6.4 (docs/plan-1.6.4.md Part 5, item 1): Extract to… -- the folder to put the ZIP's files in, chosen in your files or on a
   drive, and the question when a name is already there: Replace, Keep both, or Cancel, which extracts nothing. A folder of your
   files takes the ZIP's own folder again, updated in place rather than a second "Game (2)"; a folder on a drive is unpacked by
   rudolfd straight into it (dest=). */
async function dlZipTo(path){const nm=path.at(-1),z=dlzOf(path),acct=!!(z&&z.acct);
 const no=t=>notify('Extract to…',t,{kind:'error'});
 if(!z)return no(nm+' is not a ZIP kept on the disk, so it cannot be extracted.');
 if(acct&&z.acct!=dlAcct())return no(nm+' is kept with the downloads from before 1.5.5, which every account shares: copy it into your own Downloads first.');
 const into=await dlzPick(path.slice(0,-1),acct);
 if(!into)return null;
 const c=await dlzClash(z,into);
 let same='keep';
 if(c.length){const a=await dlzAsk(c.length,into);if(!a)return null;same=a}
 return dlZipExtract(path,into,same)}
/* the ZIP's own top-level names, as dl/zip answers them (a folder ends in /) */
async function dlzTops(z){try{const j=await rd('dl/zip?'+dlzQ(z));
 return [...new Set((j.items||[]).map(x=>String(x.name).replace(/\/+$/,'').split('/')[0]).filter(Boolean))]}catch(e){return []}}
/* the names of that ZIP already in the folder, as that folder holds them: in your files as the page names them, on a drive as the
   disk does */
async function dlzClash(z,into){const t=await dlzTops(z);
 if(into.disk){let n=[];try{const r=await rd('fs/list?path='+encodeURIComponent(into.disk));n=(r.items||[]).map(x=>String(x.name))}catch(e){return []}
  return t.filter(x=>n.includes(x))}
 const d=node(into.vfs)||{},m=t.map(dlzC);return [...new Set(m.filter(x=>x in d))]}
/* the question: Replace, Keep both, or Cancel (which extracts nothing) */
/* (track A2 item 4) msg: Archive Manager's Add asks with its own sentence */
function dlzAsk(n,into,msg){const where=into.disk||pShow(into.vfs);
 return new Promise(res=>{const W=win('Names already there','📦',490,200);let done=false;
  W.body.innerHTML=ttUi`<p class='msg'></p><div style='display:flex;gap:6px;justify-content:flex-end'><button class='dlzr pri'>Replace</button><button class='dlzk'>Keep both</button><button class='dlzc'>Cancel</button></div>`;
  W.body.querySelector('.msg').textContent=msg||`${n==1?'One name':n+' names'} from this ZIP ${n==1?'is':'are'} already in ${where}. What should happen to ${n==1?'it':'them'}?`;
  const fin=v=>{if(done)return;done=true;W.onclose=null;try{W.close()}catch(e){}res(v)};
  W.body.querySelector('.dlzr').onclick=()=>fin('replace');W.body.querySelector('.dlzk').onclick=()=>fin('keep');
  W.body.querySelector('.dlzc').onclick=()=>fin(null);W.onclose=()=>{if(!done){done=true;res(null)}}})}
/* the folder to extract into: the account's own files (for a ZIP of its Downloads), or a drive's, read through fs/list as File
   Explorer reads it */
function dlzPick(start,acct){return new Promise(res=>{
 const W=win('Extract to…','📦',560,440);W.body.style.cssText='display:flex;flex-direction:column';
 W.body.innerHTML=ttUi`<div class='xb'><select class='dlzpl' style='flex:0 0 auto' aria-label='Where'></select><button class='dlzu' title='Up one level' aria-label='Up'>⬆</button><input class='dlzpa' readonly style='flex:1'></div>${acct?'':ttUi`<p class='msg dlzpn' style='margin:4px 0'>A ZIP outside your Downloads folder is unpacked where it is: choose a folder on a drive.</p>`}<div class='dlzpli' style='flex:1;overflow:auto;border:1px solid var(--bd);background:var(--wbg,#fff);min-height:120px'></div><div class='xb' style='justify-content:flex-end'><button class='dlzpc'>Cancel</button><button class='dlzpo pri'>Choose this folder</button></div>`;
 const sel=W.body.querySelector('.dlzpl'),up=W.body.querySelector('.dlzu'),pb=W.body.querySelector('.dlzpa'),list=W.body.querySelector('.dlzpli');
 let at=acct&&isDir(node(start))?start:(USER?homePath():['C:']),drv=null,done=false;
 const fin=v=>{if(done)return;done=true;W.onclose=null;try{W.close()}catch(e){}res(v)};
 async function draw(){pb.value=drv?drv.path:pShow(at);list.replaceChildren();let rows=[];
  if(drv){let r;try{r=await rd('fs/list?path='+encodeURIComponent(drv.path))}catch(e){const m=document.createElement('div');m.className='msg';m.style.padding='8px';m.textContent=e.message;list.textContent='';list.appendChild(m);return}
   rows=(r.items||[]).filter(x=>x.dir).map(x=>x.name)}
  else{const d=node(at)||{};rows=Object.keys(d).filter(k=>isDir(d[k])).sort()}
  if(!rows.length)list.innerHTML=ttUi`<div class='msg' style='padding:8px'>No folders here.</div>`;
  rows.forEach(n=>{const r=document.createElement('div');r.className='pkr';r.tabIndex=0;r.textContent='📁 '+n;
   r.ondblclick=r.onkeydown=e=>{if(e.type=='keydown'&&e.key!='Enter')return;if(drv)drv={path:drv.path.replace(/\/+$/,'')+'/'+n,label:drv.label};else at=[...at,n];draw()};
   list.appendChild(r)})}
 if(acct){const o=document.createElement('option');o.value='vfs';o.textContent='Your files';sel.appendChild(o)}
 sel.appendChild(new Option(acct?'A drive…':'Choose a drive…',''));
 if(RD)rd('disks').then(r=>{(r.disks||[]).forEach(dk=>(dk.partitions||[]).filter(pt=>pt.mount&&pt.mount.startsWith('/')).forEach(pt=>{
  const lab=pt.label=='RUDOLFDATA'?'Rudolf OS data (read-only)':(pt.label||pt.name);sel.appendChild(new Option('💽 '+lab+' ('+fmtB(pt.bytes)+')','d|'+pt.mount))}))}).catch(()=>{});
 sel.value=acct?'vfs':'';
 sel.onchange=()=>{const v=sel.value;if(v=='vfs'){drv=null;at=acct&&isDir(node(start))?start:(USER?homePath():['C:'])}else if(v.indexOf('d|')==0)drv={path:v.slice(2),label:sel.selectedOptions[0].textContent};draw()};
 up.onclick=()=>{if(drv){const p=drv.path.replace(/\/+$/,''),i=p.lastIndexOf('/');drv={path:i>0?p.slice(0,i):'/',label:drv.label}}else if(at.length>1)at=at.slice(0,-1);draw()};
 W.body.querySelector('.dlzpo').onclick=()=>{if(drv)return fin({disk:drv.path});if(!acct){sel.focus();return}fin({vfs:at})};
 W.body.querySelector('.dlzpc').onclick=()=>fin(null);W.onclose=()=>{if(!done){done=true;res(null)}};draw()})}
const dlzIs=path=>Array.isArray(path)&&DLZ_EXT.test(ext(path.at(-1)))&&(isDlRef(node(path))||!!dlzHomeFile(path));
/* File Explorer's Open with: Archive Manager for such a ZIP too (dl27.js lists only the built-in viewer and Linux apps); as Archive
   Manager, so on the native desktop it is a window of its own (launchWith, oneapp59.js) */
{const _of=openersFor;openersFor=function(path){const l=_of.apply(this,arguments);if(!dlzIs(path))return l;const k=l.findIndex(o=>o&&o[0]=='disk');
 l.splice(k+1,0,['archive','Archive Manager','📦',()=>true,p=>launchWith('archive',p)]);return l}}
/* Archive Manager given such a ZIP (dl27.js dlOpen, Open with, a default app, another window's request) */
/* 1.6.3 (docs/plan-1.6.3.md Part 10, item 1, its last step): a ZIP in the account's own files -- in the page, never on the disk --
   larger than a download kept in the page may be (DL_SMALL, 1.5 MB) goes to the disk first: rudolfd's dl/put writes it as a new file
   in the account's Downloads folder, its node becomes a reference to that file (as a large download's is) and the page's storage is
   freed; then it is listed and extracted on the disk like any other (20,000 entries, the progress window, Cancel, the antivirus, no
   size limit). A smaller one stays the page's, read as before; so does any one when rudolfd is not there or refuses. Says true when
   the ZIP is now on the disk. */
async function dlzToDisk(path,big){
 if(!Array.isArray(path)||!DLZ_EXT.test(ext(path.at(-1)))||typeof RD=='undefined'||!RD||!USER)return false;
 const par=path.slice(0,-1),d=node(par),nm=path.at(-1),v=d&&d[nm];
 if(!isDir(d)||typeof v!='string'||!v.startsWith('data:')||!fsCanWrite(par))return false;
 let b;try{b=dataToBlob(v)}catch(e){return false}
 if(b.size<=DL_SMALL&&!big&&!dlzArc(path))return false;   /* (a RAR or a 7-Zip of any size: only the disk's reader opens it) */   /* (1.6.4, track A2 item 2: big, one that unpacks to more than the page may hold) */
 let r;try{r=await rdPost('dl/put?acct='+encodeURIComponent(dlAcct())+'&name='+encodeURIComponent(nm.toLowerCase()),b)}catch(e){console.warn('dl/put',e);return false}
 if(!r||typeof r.path!='string')return false;
 if(node(par)!==d||d[nm]!==v)return false;   /* (changed meanwhile: the disk's copy is left for dlAdopt, the page's stays) */
 d[nm]=dlMkRef(r.path,r.size,'full');dlRefsAdd(r.path);fsSave();if(typeof EXPL!='undefined')EXPL.forEach(f=>{try{f()}catch(e){}});
 return true}
const DLZ_NO='Rudolf OS opens RAR and 7-Zip archives that are in your own files or on a drive, on an installed Rudolf OS.';
{const _aa=archiveApp;archiveApp=function(path){if(dlzIs(path))return dlZipWin(path);
 if(Array.isArray(path)&&DLZ_EXT.test(ext(path.at(-1)))&&typeof RD!='undefined'&&RD){const a=arguments,me=this;
  /* (a RAR or 7-Zip just saved into a home on the disk: once it is written, it is opened where it is) */
  if(dlzArc(path)&&typeof hdOn=='function'&&hdOn())return Promise.resolve(typeof hdSync=='function'?hdSync():0).catch(()=>{}).then(()=>dlzIs(path)?dlZipWin(path):dlzToDisk(path).then(ok=>ok?dlZipWin(path):dlInfo(path,DLZ_NO)));
  return dlzToDisk(path).then(ok=>ok?dlZipWin(path):dlzArc(path)?dlInfo(path,DLZ_NO):_aa.apply(me,a))}
 if(dlzArc(path))return dlInfo(path,DLZ_NO);
 return _aa.apply(this,arguments)}}
