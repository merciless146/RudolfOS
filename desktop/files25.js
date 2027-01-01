/* ===== V25 File Explorer: places sidebar, tabs, split view, thumbnails, preview pane, search in contents,
   undo, properties, Open with / default apps, ZIP, disks and USB drives, folders on this computer ===== */
/* (1.6.4) a file kept on the disk (a "rudolfdisk:" reference) is text for the editors only when it is small enough to be read in first
   (home56.js hdFill); a large one is never handed to them: it opens read-only (dl27.js) */
const txtOk=v=>typeof v=='string'&&!v.startsWith('data:')&&!(typeof isDlRef=='function'&&isDlRef(v)&&!(typeof hdSmallRef=='function'&&hdSmallRef(v)!=null));
const OPENERS=[ /* key, label, icon, test(ext,value), open(path) */
 ['notepad','Notepad','🗒️',(e,v)=>txtOk(v),p=>notepad(p)],
 ['code','Code Editor','🧑‍💻',(e,v)=>txtOk(v),p=>launchWith('code',p)],
 ['wordpro','WordPro','📝',e=>e=='RDOC'||e=='DOC'||e=='DOCX'||e=='ODT'||e=='TXT'||e=='RTF',p=>wordpro(p)],   /* (1.6.3 Part 1: .RDOC and .DOCX too; 1.6.4 Part 24: .ODT and old .DOC; WordPro tells what it opens by its bytes) */
 ['paint','Paint','🎨',(e,v)=>/^data:image\/(png|jpe?g|gif|webp|bmp)/.test(v),p=>paint(p)],
 ['viewer','Image Viewer','🖼️',(e,v)=>/^data:image\//.test(v),p=>launchWith('viewer',p)],
 ['pdf','PDF Viewer','📕',(e,v)=>e=='PDF'||/^data:application\/pdf/.test(v),p=>launchWith('pdf',p)],
 ['media','Media Player','🎵',(e,v)=>/^data:(audio|video)\//.test(v),p=>media(p)],
 ['sheet','SpreadsheetPro','📊',e=>e=='CSV'||e=='TSV'||e=='RSHEET'||e=='XLSX'||e=='XLSM'||e=='ODS',p=>launchWith('sheet',p)],
 ['deck','PresentPro','📽️',e=>e=='RDECK'||e=='PPTX'||e=='ODP',p=>launchWith('deck',p)],
 ['archive','Archive Manager','📦',e=>e=='ZIP'||e=='TAR'||((e=='RAR'||e=='7Z')&&typeof RD!='undefined'&&!!RD)||typeof arcExt=='function'&&arcExt(e),p=>launchWith('archive',p)],   /* (1.6.4 Part 29: RAR and 7-Zip, where rudolfd is) */
 ['browser','Oracle Browser','\u{1F310}\uFE0F',e=>e=='HTM'||e=='HTML'||e=='SVG',p=>browser('file:///'+p.join('/'))],
 ['prompt','Rudolf Prompt (run)','⬛',e=>e=='LUA'||e=='BAT'||e=='WASM',null],
 ['fonts','Font Viewer','🔤',e=>/^(TTF|OTF|WOFF2?)$/.test(e),p=>launchWith('fonts',p)],
 ['emu','Emu','🦤',e=>/^(SFC|SMC|NDS|MD|GEN|SMD)$/.test(e),p=>window.emuOpenDrive&&emuOpenDrive(p)]];
function launchWith(k,p){LAUNCHING=k;try{return APPS[k]&&APPS[k].openFile?APPS[k].openFile(p):launch(k)}finally{LAUNCHING=null}}
const defK=()=>'bd95defapps:'+uid();
function openersFor(path){const v=node(path),e=ext(path.at(-1));return OPENERS.filter(o=>{try{return o[3](e,v)}catch(x){return false}})}
function openWith(path,always){const list=openersFor(path);const o=document.createElement('div');o.className='rmodal';
 o.innerHTML=ttUi`<div class='rmbox' role='dialog' aria-label='Open with'><h3>Open “<span></span>” with</h3><div class='owl'></div><label class='ck'><input type='checkbox' class='alw'> Always use this app for .${ext(path.at(-1))||'?'} files</label><div class='rmrow'><button class='c'>Cancel</button></div></div>`;
 o.querySelector('h3 span').textContent=pName(path);const l=o.querySelector('.owl');
 (list.length?list:OPENERS.slice(0,2)).forEach(x=>{const b=document.createElement('button');b.className='owb';b.textContent=x[2]+'  '+x[1];b.onclick=()=>{if(o.querySelector('.alw').checked){const d=ld(defK(),{});d[ext(path.at(-1))]=x[0];svj(defK(),d)}o.remove();x[4]?x[4](path):openPathDefault(path)};l.appendChild(b)});
 if(always)o.querySelector('.alw').checked=true;o.querySelector('.c').onclick=()=>o.remove();document.body.appendChild(o);l.querySelector('button').focus()}
let openPathDefault=openPath;
(function(){const o=openPath;openPathDefault=o;openPath=function(path){const v=node(path);if(v!=null&&!isDir(v)){const e=ext(path.at(-1));const d=ld(defK(),{})[e];const op=d&&OPENERS.find(x=>x[0]==d);if(op&&op[4]){try{recentAdd(path)}catch(x){}return op[4](path)}
  /* (1.6.4 Part 20, item 12) a document none of Rudolf OS's own apps reads: a Linux app that takes it (LibreOffice), else said */
  if(docNoReader(e,v))return docOpenElsewhere(path);
  if(e=='PDF'||/^data:application\/pdf/.test(v))return launchWith('pdf',path);if(/^data:image\/(gif|jpe?g|webp|svg|bmp)/.test(v)&&APPS.viewer)return launchWith('viewer',path);if(e=='ZIP'||((e=='RAR'||e=='7Z')&&typeof RD!='undefined'&&RD)||typeof arcExt=='function'&&arcExt(e))return launchWith('archive',path);   /* (1.6.5, track A2 item 9: every archive, arcfmt165.js) */if(e=='CSV'||e=='RSHEET'||e=='XLSX'||e=='XLSM'||e=='TSV'||e=='ODS')return launchWith('sheet',path);if(e=='RDECK'||e=='PPTX'||e=='ODP')return launchWith('deck',path);if(e=='RDOC'||e=='DOC'||e=='DOCX'||e=='ODT')return wordpro(path);if(e=='WASM')return window.wasiRun&&wasiRun(path);if(e=='RAPP')return window.rappInstall&&rappInstall(path)}
 return o.apply(this,arguments)}})();
/* ---------- (1.6.4 Part 20, item 12; updated by Part 24) the documents no app of Rudolf OS's own reads: Excel's and PowerPoint's old
   binary ones (.XLS, .PPT). WordPro now reads .DOCX, old .DOC and .ODT, SpreadsheetPro reads .ODS and PresentPro reads .ODP, so those
   are the default apps (openersFor/openPath below); "Open with LibreOffice" stays in OPENERS when LibreOffice is installed.
   A Linux app whose launcher takes the type (LibreOffice from the App Store's Linux apps) opens what stays unread; with none, what to
   do is said, by name, rather than Notepad showing the file's bytes. The PDF Viewer reads PDFs (apps25a.js). ---------- */
const DOC_NOAPP={XLS:'an Excel 97-2003 workbook',PPT:'a PowerPoint 97-2003 presentation'};
function docNoReader(e,v){if(typeof v!='string'||!DOC_NOAPP[e])return false;return true}
const docLxOpeners=e=>OPENERS.filter(o=>String(o[0]).startsWith('lx:')&&(()=>{try{return o[3](e,'')}catch(x){return false}})());
function docOpenElsewhere(path){const e=ext(path.at(-1)),lx=docLxOpeners(e);if(lx.length){try{recentAdd(path)}catch(x){}return lx[0][4](path)}
 const o=document.createElement('div');o.className='rmodal';
 o.innerHTML=ttUi`<div class='rmbox' role='dialog' aria-label='No app opens this file'><h3>No app on this computer opens “<span class='dnn'></span>”</h3><p class='dnw' style='margin:6px 0'></p><p class='dnh' style='margin:6px 0;color:#6b7280'></p><div class='rmrow'><button class='dng'>Get LibreOffice…</button><button class='c'>Close</button></div></div>`;
 o.querySelector('.dnn').textContent=path.at(-1);o.querySelector('.dnw').textContent=`It is ${DOC_NOAPP[e]||'a document'} (.${e}), and none of Rudolf OS's own apps reads that format yet. The file itself is kept as it is.`;
 const can=typeof lxStoreOpen=='function'&&typeof RD!='undefined'&&!!RD;
 o.querySelector('.dnh').textContent=can?'LibreOffice reads it (and Word, Excel and PowerPoint files too). It is in the App Store, under Linux apps: once it is installed, File Explorer opens these files with it.':'LibreOffice, on a computer that has it, reads it.';
 const g=o.querySelector('.dng');if(!can)g.remove();else g.onclick=()=>{o.remove();lxStoreOpen('org.libreoffice.LibreOffice')};
 o.querySelector('.c').onclick=()=>o.remove();o.onkeydown=ev=>{if(ev.key=='Escape')o.remove()};document.body.appendChild(o);o.querySelector('.c').focus();return o}
/* ---------- properties ---------- */
/* (1.6.4, the functions check of 2026-12-24, F2) a folder of the account's home not read yet (home56.js) looked empty here: "0 file(s), 0 B" for
   a full one. unread: how many folders in it are not read yet (what is in them is not in the numbers), unless they were counted on the disk in
   the last 10 minutes (hdCount), whose numbers are taken; more: one of those counts stopped at rudolfd's limit */
function folderStats(v){let files=0,dirs=0,bytes=0,unread=0,more=false;const lz=typeof hdUnread=='function';
 const w=n=>{if(lz&&hdUnread(n)){const c=hdCounted(n);if(c){files+=c.files;dirs+=c.dirs;bytes+=c.bytes;more=more||c.more;return}unread++}
  for(const k in n){if(isDir(n[k])){dirs++;w(n[k])}else{files++;bytes+=Math.max(0,sizeOf(n[k]))}}};w(v);return{files,dirs,bytes,unread,more}}
/* a folder nothing is known of: not read, not counted, nothing put in it here */
const hdPart=(v,st)=>st.unread>0&&typeof hdUnread=='function'&&hdUnread(v)&&!st.files&&!st.dirs;
/* the same in words: of a folder whole, of one read in part, of one not read at all */
function folderSaid(st,none){const n=`${fmtB(st.bytes)} in ${st.files} files and ${st.dirs} folders`;return st.unread?(st.files||st.dirs?'At least '+n+'; ':'')+none:st.more?'More than '+n:n}
function fileProps(path){const v=node(path);if(v==null)return;const W=win('Properties','ℹ️',RD?460:380,RD?440:360);const m=fileMeta(path)||{};const isD=isDir(v);const st=isD?folderStats(v):null;const prot=isProt(path)||!fsCanWrite(path);
 W.body.style.cssText='padding:14px;font-size:13px;overflow:auto';
 W.body.innerHTML=ttUi`<div style='display:flex;gap:12px;align-items:center'><div class='pi' style='font-size:40px'></div><div><b class='pn'></b><div style='color:#6b7280' class='pt'></div></div></div><table class='ptab'></table><div class='pact' style='margin-top:10px;display:flex;gap:6px;flex-wrap:wrap'></div>`;
 /* (1.6.1: by its class: "div div" was the outer box, whose text replaced the window's contents, and Properties stopped there) */
 W.body.querySelector('.pi').textContent=fIcon(path.at(-1),v);W.body.querySelector('.pn').textContent=pName(path);W.body.querySelector('.pt').textContent=fType(path.at(-1),v);
 const rows=[['Location',pShow(path.slice(0,-1))],['Size',isD?folderSaid(st,'counting…'):fmtB(sizeOf(v))],['Created',m.c?new Date(m.c).toLocaleString():'—'],['Modified',m.m?new Date(m.m).toLocaleString():'—'],['Owner',m.o||(path[1]=='USERS'?pUser(path[2]):'system')],['Access',prot?'Read only for you (system or another user)':'You can read and change it']];
 if(!isD){const d=ld(defK(),{})[ext(path.at(-1))];rows.push(['Opens with',d?(OPENERS.find(x=>x[0]==d)||[,d])[1]:'Rudolf OS default'])}
 const t=W.body.querySelector('.ptab');rows.forEach(([a,b])=>{const r=t.insertRow();const c1=r.insertCell(),c2=r.insertCell();c1.textContent=a;c2.textContent=b;
  if(a=='Size'&&isD&&st.unread)hdCount(path).then(s=>{if(c2.isConnected)c2.textContent=folderSaid(s,'the rest could not be read from the disk')})});   /* (F2: counted on the disk) */
 const act=W.body.querySelector('.pact');const btn=(l,f)=>{const b=document.createElement('button');b.textContent=l;b.onclick=f;act.appendChild(b)};
 if(!isD&&RD&&ext(path.at(-1))=='LNK'&&typeof wineLnkProps==='function')wineLnkProps(W,path,v,t,btn);   /* (1.6.5) where a Windows shortcut leads */
 if(!isD)btn('Change default app…',()=>openWith(path,true));btn(isFav(path)?'Remove from favourites':'Add to favourites',()=>{favToggle(path);W.close()});btn('Close',()=>W.close());
 if(RD)permTabs(W,Object.assign({name:path.at(-1),dir:isD,fpath:path},permOfC(path)))}   /* (1.6.4 Part 20, item 3: the Permissions tab, fsperm64.js; Part 23 item 8: Sharing, share164.js) */
/* ---------- ZIP helpers ---------- */
const MIMEX={PNG:'image/png',JPG:'image/jpeg',JPEG:'image/jpeg',GIF:'image/gif',WEBP:'image/webp',SVG:'image/svg+xml',BMP:'image/bmp',MP3:'audio/mpeg',OGG:'audio/ogg',WAV:'audio/wav',MP4:'video/mp4',WEBM:'video/webm',PDF:'application/pdf',ZIP:'application/zip',WASM:'application/wasm',TTF:'font/ttf',OTF:'font/otf',WOFF:'font/woff',WOFF2:'font/woff2'};
const TEXTE=/^(TXT|LUA|MD|CSV|JSON|HTML?|CSS|JS|BAT|CFG|INI|XML|LOG|RSHEET|RDECK|SVG|DOC)$/;
/* (1.6.4 Part 20, item 12: the HP desktop's report of 2026-12-19) a file of a text type that is not text -- Word 97-2003's .DOC above all, an OLE
   compound file under the name WordPro's own .DOC once had -- was kept as text read from its bytes, which changed them (every byte that is not
   UTF-8 became U+FFFD): the document was spoiled on the way in, from a share, a drive, a ZIP or a drop, and nothing could open it afterwards.
   A NUL in its first 4 KB means bytes: kept as they are (a data: URL) */
async function xNotBin(b){try{return !new Uint8Array(await b.slice(0,4096).arrayBuffer()).includes(0)}catch(e){return true}}
/* (1.6.4, track A2 item 1: the list in docs/plan-1.6.4.md) a file kept on the disk -- a "rudolfdisk:" reference: a download or a home
   file over 1.5 MB -- was left out of the ZIP without a word (Compress, Download, Archive Manager's New archive: a folder of BIG.ISO and
   SMALL.TXT became a ZIP of SMALL.TXT only), and Archive Manager's Add a file wrote the reference's text under the file's name; a game
   kept in the browser's storage (rudolfrom:) went in as its text too. Now every file's own bytes go in: a reference read through its
   /dlf/ link (as the viewers open it), a game from the storage, with the progress window and Cancel while files on the disk are read.
   Past what the page can hold (256 MB in all, as C: takes in: xfer61.js XF_C_MAX) it stops before anything is read or written and
   names the largest files; a file that cannot be read stops it too (never a ZIP with a file missing). */
const ZIP_PAGE_MAX=256*1048576;
const zipIsRef=v=>typeof isDlRef=='function'&&isDlRef(v);
const zipIsStub=v=>typeof isStub=='function'&&isStub(v);
function zipSizeOf(v){if(zipIsRef(v)){const i=dlRefInfo(v);return i?+i.s||0:0}if(typeof v!='string')return 0;
 if(v.startsWith('data:')){const c=v.indexOf(',');return Math.floor((v.length-c-1)*3/4)}return v.length}
function zipStopped(){const e=new Error('stopped: nothing was written.');e.stopped=true;return e}
/* one file's bytes for a ZIP (a Blob, or text); j: the progress window's job (its Cancel, its byte count) */
async function zipBytesOf(v,name,j){
 if(zipIsRef(v)){let u;try{u=await dlLink(v)}catch(e){throw new Error(name+' (kept on the disk) could not be read: '+(e.message||e))}
  let r;try{r=await fetch(u,j?{signal:j.ac.signal}:{})}catch(e){if(j&&j.cancel)throw zipStopped();throw new Error(name+' (kept on the disk) could not be read.')}
  if(!r.ok)throw new Error(name+' (kept on the disk) could not be read ('+r.status+(r.status==404?': it is not there any more':'')+').');
  if(!r.body||!r.body.getReader){const b=await r.blob();if(j)j.bytes+=b.size;return b}
  const rr=r.body.getReader(),parts=[];try{for(;;){if(j&&j.cancel)throw zipStopped();const {done,value}=await rr.read();if(done)break;parts.push(value);if(j){j.bytes+=value.length;j.set()}}}
  catch(e){if(e.stopped||j&&j.cancel)throw zipStopped();throw new Error(name+' (kept on the disk) could not be read.')}
  return new Blob(parts)}
 if(zipIsStub(v))return new Blob([await mmBytes(v)]);
 if(typeof v=='string'&&v.startsWith('data:'))return dataToBlob(v);
 return String(v)}
/* too large for the page: the message, naming the largest files */
function zipTooBig(files,total){const by=files.slice().sort((a,b)=>b.size-a.size),big=by.filter((f,i)=>!i||f.size>=1048576).slice(0,4);
 const e=new Error('these files come to '+fmtB(total)+', more than the '+fmtB(ZIP_PAGE_MAX)+' a ZIP made here can hold. The largest: '+big.map(f=>f.name+' ('+fmtB(f.size)+')').join(', ')+'. Nothing was written.');
 e.tooBig=big.map(f=>f.name);return e}
async function vfsToZip(paths){const z=new JSZip(),files=[];
 /* (track A2 item 7(a)) folders of the account's home not read yet: read whole first */
 if(typeof hdAll=='function')for(const p of paths)if(!await hdAll(p))throw new Error(p.at(-1)+' could not be read from the disk');
 const add=(p,v,pre)=>{if(isDir(v)){z.folder(pre+p.at(-1));for(const k in v)add([...p,k],v[k],pre+p.at(-1)+'/')}else files.push({zp:pre+p.at(-1),name:p.at(-1),v,size:zipSizeOf(v)})};
 paths.forEach(p=>add(p,node(p),''));
 const total=files.reduce((s,f)=>s+f.size,0);if(total>ZIP_PAGE_MAX)throw zipTooBig(files,total);
 const slow=files.filter(f=>zipIsRef(f.v)||zipIsStub(f.v));
 const j=slow.length&&typeof xfJob=='function'?xfJob('zip',paths.length):null;
 try{if(j){j.N=files.length;j.total=slow.reduce((s,f)=>s+f.size,0)}
  for(let i=0;i<files.length;i++){const f=files[i];if(j){if(j.cancel)throw zipStopped();j.set(f.name,i)}z.file(f.zp,await zipBytesOf(f.v,f.name,j))}
  if(j){if(j.cancel)throw zipStopped();j.set('Packing…',files.length-1)}
  const b=await z.generateAsync({type:'blob',compression:'DEFLATE'});
  if(j){if(j.cancel)throw zipStopped();j.finish(true)}return b}
 catch(e){if(j)j.finish(false,e.stopped?'Stopped: nothing was written':'Not compressed',e.stopped?null:[e.message]);throw e}}
async function blobToDataURL(b){return new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);fr.readAsDataURL(b)})}
/* (1.6.4, track A2 item 2) a ZIP bomb: a ZIP of 153 KB unpacked to 150 MB in the page (1.5 MB of it to more than a gigabyte, and on
   Chromium mode the page is the whole desktop). What a ZIP says it unpacks to is read from its directory before anything is
   inflated: past ZIP_UNPACK_MAX it is not unpacked in the page (File Explorer and Archive Manager send it to the disk, dlzip61.js
   dlzToDisk, which checks the free space and tests the archive as it unpacks it; without the disk it is refused). Each file is then
   inflated counting its real bytes, and stops (nothing kept) as soon as it holds more than its directory said: a directory that lies. */
const ZIP_UNPACK_MAX=64*1048576;
/* (an empty file has no size there: JSZip keeps one its directory says holds 0 bytes as a promise of nothing, never as packed bytes. It counts
   as 0, and zipCapBytes still counts what comes out of it; before the review of #1432 one empty file had the whole ZIP refused) */
const zipDeclared=f=>{const d=f&&f._data;if(d&&typeof d.then=='function')return 0;const n=d&&d.uncompressedSize;return typeof n=='number'&&Number.isFinite(n)&&n>=0?n:-1};
function zipUnpackTotal(files){let t=0;for(const f of files){if(!f||f.dir)continue;const n=zipDeclared(f);if(n<0)return Infinity;t+=n}return t}
function zipBomb(msg,big){const e=new Error(msg);e.bomb=true;if(big!=null)e.big=big;return e}
const zipTooMuch=t=>`This ZIP unpacks to ${Number.isFinite(t)?fmtB(t):'an unknown size'}, more than ${fmtB(ZIP_UNPACK_MAX)}: that is unpacked on the disk, which is not available here. Nothing was extracted.`;
/* one file's bytes, never more than its directory says it holds */
function zipCapBytes(f){const lim=zipDeclared(f);return new Promise((res,rej)=>{
 if(lim<0)return rej(zipBomb(`${f.name}: its size cannot be read. Nothing was extracted.`));
 const out=[];let n=0,done=false,h;
 const stop=e=>{if(done)return;done=true;out.length=0;try{h&&h.pause()}catch(x){}rej(e)};
 try{h=f.internalStream('uint8array')}catch(e){return rej(e)}
 h.on('data',c=>{if(done)return;n+=c.length;if(n>lim)return stop(zipBomb(`${f.name} holds more than this ZIP says it does (${fmtB(lim)}): the archive is damaged or made to fill the disk. Nothing was extracted.`));out.push(c)})
  .on('error',e=>stop(e))
  .on('end',()=>{if(done)return;done=true;const b=new Uint8Array(n);let o=0;for(const x of out){b.set(x,o);o+=x.length}res(b)});
 h.resume()})}
/* (1.6.3 Part 26, item 2) the names it changed, [in the ZIP, on C:], kept in zipToVfs.changed for the message: a cut, a character a
   name on C: cannot hold, or a free name for a second file whose name differs only in case (it overwrote the first before).
   (1.6.4, track A2 item 2) dest is a new folder: nothing is put in it until every file is read (a ZIP that stops leaves it empty);
   past ZIP_UNPACK_MAX it throws before inflating anything, the error's .big the size the ZIP says. */
/* (1.6.4, track A2 item 4) one archive entry's place on C:, for every extraction in the page (zipToVfs, and Archive Manager's own,
   which kept an older copy of this and let README.TXT overwrite Readme.txt): its parts in C:'s rule; a file whose name is taken (two
   names differing only in case) gets C:'s free name; a folder whose name a file already has gets a free name too (it replaced that
   file before), remembered in dm so the rest of that folder follows it; `.` and `..` parts are dropped. Every change goes in ch, as
   [in the archive, on C:]. Returns [the folder, the name] for a file, [the folder, ''] for a folder, null for an empty name. */
/* (1.6.4, track A2 item 6) C:'s 60-letter rule keeps a name's type: a longer name is cut to its start, ~1 and its extension
   (NAME~1.TXT; a .TAR.GZ-style double one kept whole), where it was cut at the end before and became a typeless name that opened
   in nothing. With a folder d, the number is the first one free there, so two long names alike in their first letters stay two. */
const NAME_MAX=60;
function nameCut(N,d){N=String(N);if(N.length<=NAME_MAX)return N;const m=/((?:\.TAR)?\.[A-Z0-9_-]{1,10})$/i.exec(N),e=m&&m.index>0?m[1]:'';
 for(let i=1;i<1e5;i++){const t='~'+i,c=N.slice(0,NAME_MAX-e.length-t.length).replace(/[ .]+$/,'')+t+e;if(!d||!(c in d))return c}return N.slice(0,NAME_MAX)}
function arcPlace(stage,raw,dir,ch,dm,keep){const rp=String(raw).split("/").filter(x=>x&&x!='.'&&x!='..');if(!rp.length)return null;
 let d=stage,key='';const up=x=>keep?caseSafe(x):x.toUpperCase(),cn=x=>nameCut(up(x).replace(/[\\:*?"<>|]/g,'_'),d);
 for(let i=0;i<(dir?rp.length:rp.length-1);i++){key+='/'+rp[i];let p=dm[key];
  if(p==null){p=cn(rp[i]);if(p in d&&!isDir(d[p]))p=nameCut(uniq(d,p),d);if(p!==up(rp[i]))ch.push([rp[i],p]);dm[key]=p}
  if(!isDir(d[p]))d[p]={};d=d[p]}
 if(dir)return[d,''];let last=cn(rp.at(-1));if(last in d)last=nameCut(uniq(d,last),d);if(last!==up(rp.at(-1)))ch.push([rp.at(-1),last]);return[d,last]}
async function zipToVfs(zipData,dest,keep){const z=await JSZip.loadAsync(typeof zipData=='string'?dataToBlob(zipData):zipData);let n=0;const ch=zipToVfs.changed=[];
 const all=Object.values(z.files),tot=zipUnpackTotal(all);if(tot>ZIP_UNPACK_MAX)throw zipBomb(zipTooMuch(tot),tot);
 const stage={},dm={};
 for(const name of Object.keys(z.files)){const f=z.files[name];const at=arcPlace(stage,name,f.dir,ch,dm,keep);if(!at||f.dir)continue;const[d,last]=at,e=ext(last);
  {const b=new Blob([await zipCapBytes(f)]);d[last]=TEXTE.test(e)&&e!='SVG'&&await xNotBin(b)?await b.text():await blobToDataURL(new Blob([b],{type:MIMEX[e]||'application/octet-stream'}))}n++}
 Object.assign(dest,stage);fsSave();return n}
/* ---------- the File Explorer window ---------- */
/* 1.5.6: the order of each folder is remembered, for each account (bd95xsort:<id>: path -> [key, direction]); a folder
   never sorted takes the account's default (bd95xsortdef:<id>, View › "Use this order for all folders"), and Downloads
   opens newest first. "Folders first" can be switched off (bd95xfold:<id>). Every view sorts, not only Details. */
const XSORTS=[['name','Name'],['date','Date modified'],['type','Type'],['size','Size']];
const xsortK=()=>'bd95xsort:'+uid();
function xsortGet(path){const m=ld(xsortK(),{}),r=m[path.join('\\')];if(r)return{k:r[0],d:r[1]};
 if(USER&&typeof downloadsPath=='function'&&pkey(path)==pkey(downloadsPath()))return{k:'date',d:-1};const df=ld('bd95xsortdef:'+uid(),null);return df?{k:df[0],d:df[1]}:{k:'name',d:1}}
function xsortSet(path,k,d){if(!USER)return;const m=ld(xsortK(),{});m[path.join('\\')]=[k,d];svj(xsortK(),m)}
const xfoldFirst=()=>ld('bd95xfold:'+uid(),true)!==false;
function explorer(start,opt){const W=win('File Explorer','📁',900,560);W.app='explorer';
 /* (1.6.3 Part 22: File Explorer is the one file chooser -- xpick63.js's bar, and nothing that changes files; opt.pick) */
 const PICK=opt&&opt.pick?opt:null;
 const mkPane=p=>({path:Array.isArray(p)&&isDir(node(p))?pCanon(p).slice():(USER?homePath():['C:']),back:[],fwd:[],sel:new Set(),anchor:null,view:S.xview||'list',filt:'',deep:false,sk:'name',sd:1,remote:p&&p.remote?p.remote:null,special:null});
 let tabs=[{panes:[mkPane(start)],act:0}],ti=0,undo=[],preview=!!S.xprev;
 const T=()=>tabs[ti],P=()=>T().panes[T().act];
 W.body.style.background='var(--wbg,#fff)';W.body.classList.add('xp25');
 W.body.innerHTML=ttUi`<div class='xtabs' role='tablist'></div><div class='xb'><button class='bk' title='Back (Alt+Left)' aria-label='Back'>◀</button><button class='fw' title='Forward (Alt+Right)' aria-label='Forward'>▶</button><button class='up' title='Up one level (Backspace)' aria-label='Up'>⬆</button><input class='ad' aria-label='Address' spellcheck='false'><input class='sr' type='search' placeholder='Search this folder' aria-label='Search'><label class='ck' title='This folder and its subfolders, ${cW('the rest of C:','the rest of your home')}, inside files, and plugged-in drives (by name)'><input type='checkbox' class='deep'> Everywhere</label><select class='dty' aria-label='Type' title='Type'><option value=''>Any type</option><option value='doc'>Documents</option><option value='pic'>Pictures</option><option value='music'>Music</option><option value='video'>Videos</option><option value='arch'>Archives</option><option value='prog'>Programs</option></select><select class='dmo' aria-label='Modified' title='Modified'><option value=''>Any time</option><option value='today'>Today</option><option value='week'>This week</option><option value='month'>This month</option><option value='year'>This year</option></select></div>
<div class='xb xcmd' role='toolbar' aria-label='Commands'><button class='nf'>📁 New folder</button><button class='nt'>📄 New file</button><button class='cu' title='Ctrl+X'>✂ Cut</button><button class='cp' title='Ctrl+C'>⧉ Copy</button><button class='ps' title='Ctrl+V'>📋 Paste</button><button class='rn' title='F2'>✏ Rename</button><button class='dl' title='Delete'>🗑 Delete</button><button class='un' title='Ctrl+Z'>↶ Undo</button><button class='zp'>📦 Compress</button><button class='ul'>⬆ Upload</button><button class='dn'>⬇ Download</button><span style='flex:1'></span><select class='so' aria-label='Sort by' title='Sort by'>${XSORTS.map(([k,l])=>ttUi`<option value='${k}'>⇅ ${l}</option>`)}</select><button class='sod' aria-label='Sort direction'></button><select class='vw' aria-label='View'><option value='list'>☰ Details</option><option value='icons'>▦ Icons</option><option value='thumbs'>🖼 Thumbnails</option></select><button class='pv' title='Preview pane (Alt+P)' aria-pressed='false'>👁 Preview</button><button class='spl' title='Split view (F3)'>◫ Split</button><input type='file' class='fi' multiple style='display:none'></div>
<div class='xmain'><nav class='xside' aria-label='Places'></nav><div class='xpanes'></div><aside class='xprev' aria-label='Preview'></aside></div><div class='stat' role='status'></div>`;
 const q=s=>W.body.querySelector(s),side=q('.xside'),panesEl=q('.xpanes'),prevEl=q('.xprev'),stat=q('.stat'),ad=q('.ad');
 let sayN=0;   /* (counts the messages: the item count's storage figure, asked for before one, never replaces it) */
 /* (1.6.5 Part 18, item 4: a line said is kept 5 s from a redraw nobody asked for, a live update's or another window's: the same folder, the
    same choice. The count was put over it at once, now that it waits for no storage figure) */
 let said=null;const sayAt=()=>{const pn=P(),a=[...pn.sel];return[pkey(pn.path||[]),pn.special||'',pn.filt||'',pn.deep?1:0,a.length,a[a.length-1]||''].join('|')};
 const say=(t,bad)=>{sayN++;said={at:Date.now(),k:sayAt()};stat.textContent=t;stat.style.color=bad?'#b91c1c':'';if(bad)sfx('error')};
 /* (1.6.5 Part 18, item 5: the keyboard, xkeys165.js) */
 const XK=xkKit(W,{q,P,T,pick:PICK,say,ti:()=>ti,panes:()=>panesEl,rows:pn=>rowsFor(pn),name:r=>rName(r),row:(pn,k)=>xRowEl(pn,k),links:pn=>deskLinks(pn).length,mark:pn=>pn.remote?rMark(pn):markSel(),
  step:(...a)=>GR.step(...a),held:f=>GR.held(f),tab:d=>{ti=(ti+d+tabs.length)%tabs.length;draw()},newTab:()=>newTab(),closeTab:()=>closeTab(ti),folder:()=>{const pn=P();if(pn.special||pn.remote&&(pn.remote.ro||!pn.rItems))return say(T_('A new folder cannot be made here.'),true);create(1)},hid:()=>HK.toggle()});
 /* (1.6.5 Part 18, item 1: hidden files where they are, hid165.js) */
 const HK=hidKit(W,{P,say,pick:PICK,tabs:()=>tabs,ti:()=>ti,draw,go,openRemote,paths:pn=>selPaths(pn),mark:()=>markSel(),row:(pn,k)=>pn.remote?panesEl.querySelector(`tr[data-k="${CSS.escape(k)}"]`):xRowEl(pn,k),undo:o=>undo.push(o),back:()=>XK.back(),props:(pn,i)=>rProps(pn,i),bring:(pn,l)=>remoteImport(pn,l)});
 /* (1.6.5 Part 18, item 5 a: the address as buttons, xpath165.js) */
 const XP=xpKit(W,{q,P,go,openRemote,say,list:()=>XK.list(),hid:()=>!PICK&&hidCan()&&hidOn()});
 /* (1.6.5 Part 18, item 3: the toolbar, xbar165.js) */
 const XB=xbKit(W,{q,P,say,pick:PICK,undo,split:()=>T().panes.length>1,cur:pn=>rCur(pn),hidden:pn=>HK.picked(pn),hidItem:()=>HK.item(),down:()=>doDown(),export:()=>hostExport(),import:()=>hostImport(),list:()=>XK.list(),group:(x,y)=>GR.item(x,y)});
 /* (1.6.5 Part 18, item 2: the sidebar's sections, its tree and its favourites, xside165.js) */
 const XS=xsKit(W,{q,P,say,pick:PICK,go,openRemote,newTab:p=>newTab(p),inside:x=>XP.inside(x),hid:()=>!PICK&&hidCan()&&hidOn(),drop:(p,e)=>dropTo(p,xCopy(e),e),cloud:()=>XB.cloudRow()});
 /* (1.6.5 Part 18, item 6: the list in groups, xgroup165.js; the icons' size and the thumbnails, xsize165.js) */
 const GR=grKit(W,{q,P,pick:PICK,draw,rows:pn=>rowsFor(pn),box:pn=>panesEl.children[T().panes.indexOf(pn)]||null,links:pn=>deskLinks(pn).length,list:()=>XK.list()}),XZ=xzKit(W,{q,P,panes:()=>panesEl,list:()=>XK.list()});
 /* 1.6.4 (Part 18, item 2): a disc going in or coming out redraws the places (devices26.js passes the events on) */
 const dvLive=()=>{if(!W.el.isConnected){removeEventListener('rudolf-drive',dvLive);return}drawSide()};addEventListener('rudolf-drive',dvLive);
 const dirOfP=pn=>pn.remote?null:node(pn.path);
 const canWrite=pth=>!isProt(pth)&&fsCanWrite(pth);
 async function needWrite(pth){if(fsCanWrite(pth)&&!isProt(pth))return true;if(!fsCanWrite(pth)){say('That folder belongs to another account.',true);return false}return elevate('Change files in the system folder '+pShow(pth))}
 function go(pn,p,rec){p=pCanon(p);if(CHOME&&p.length==2&&!(typeof isAdmin=='function'&&isAdmin()))p=homePath();   /* (1.6.5: no C: drive; C:\X is X in the home) */
  const n=node(p);if(!isDir(n)){
   /* (track A2 item 7(a)) a path into a folder not read yet (the address bar, a shortcut): the folders on the way read first */
   if(typeof hdNeeds=='function'&&hdNeeds(p)){say('Reading…');hdReach(p).then(p2=>{if(!W.el.isConnected)return;if(p2&&isDir(node(p2)))go(pn,p2,rec);else say('That folder does not exist.',true)});return true}
   say('That folder does not exist.',true);return false}
  if(PICK&&PICK.outside&&typeof xpickAllowed=='function'&&!pn.remote){const g=xpickAllowed(p,false);if(!g.ok){say(g.why,true);return false}}
  if(rec!==false&&(pn.remote||pn.special||pkey(p)!=pkey(pn.path))){pn.back.push(pn.remote?{remote:pn.remote}:pn.special?{special:pn.special}:pn.path);pn.fwd=[]}pn.path=p.slice();pn.remote=null;pn.special=null;pn.sel=new Set();pn.anchor=null;pn.filt='';draw();return true}
 /* ---- sidebar ---- */
 /* 1.6.4 (Part 20, item 9): the places open besides C: and the drives, each as its pane opens it (phone64.js, shares62.js, cloud64.js) */
 function xReach(){const o=[];
  if(typeof PH=='object'&&typeof phOn=='function'&&phOn()&&PH.who===USER.id)for(const p of PH.list)if(p.state=='ready'&&p.path)o.push(phRemote(p));
  if(typeof NET=='object')for(const x of NET.open||[])if(x&&x.path){const lab='\\\\'+x.server+'\\'+x.share;o.push({dev:'share:'+x.id,root:x.path,path:x.path,label:lab,share:{id:x.id,server:x.server,share:x.share,encrypted:x.encrypted}})}
  if(typeof CL=='object'&&typeof clMine=='function'&&clMine())for(const c of CL.list)if(c.state=='ready'&&c.path)o.push(clRemote(c));
  return o}
 const XREACH_PICK='A file on a drive, a phone, a share or a cloud cannot be chosen here yet: copy it to your own folders first.';
 /* 1.6.4 (docs/plan-1.6.4.md Part 20, item 9): one sidebar, its sections always in this order, as other file managers have it: Home,
    Favourites, This computer (the Trash in it, 1.6.5), Drives, Phones, Network, Cloud. A section is made only when something is put in it (a section
    with nothing in it is not shown: no favourites, no phone plugged in, the web edition's places). sec(t) makes the section t in its
    place, or goes back to it; item() puts a row in the section last named, or in the box it is given (the drives and discs, which
    come later). A chooser (1.6.3 Part 22) has the same sections. */
 const XSIDE=['Home','Favourites','This computer','Drives','Phones','Network adapters','Network','Cloud'];
 function drawSide(){const xh=XK.hold();side.replaceChildren();const G={};let cur=side;
  const sec=t=>{if(!G[t]){const g=document.createElement('div');g.className='xsg';g.dataset.sec=t;const h=document.createElement('div');h.className='xsh';h.textContent=t;g.appendChild(h);
    const i=XSIDE.indexOf(t),next=i<0?null:[...side.children].find(c=>{const j=XSIDE.indexOf(c.dataset.sec);return j<0||j>i});side.insertBefore(g,next||null);G[t]=g}cur=G[t]};
  const item=(icon,label,on,act,drop,to)=>{const d=document.createElement('div');d.className='xsi'+(on?' on':'');d.tabIndex=0;d.setAttribute('role','link');d.innerHTML=ttUi`<i></i><span></span>`;d.querySelector('i').textContent=icon;d.querySelector('span').textContent=label;d.dataset.lab=label;d.onclick=()=>{if(d.dataset.no)return;act()};d.onkeydown=e=>{if(e.key=='Enter'&&!d.dataset.no)act()};
   if(drop){d.ondragover=e=>{if(!xDragOk(e))return;e.preventDefault();xDropFx(e);d.classList.add('dt')};d.ondragleave=()=>d.classList.remove('dt');d.ondrop=e=>{e.preventDefault();d.classList.remove('dt');drop(e)}}(to||cur).appendChild(d);return d};
  const pn=P();const at=p=>!pn.remote&&!pn.special&&pkey(pn.path)==pkey(p);
  if(USER){sec('Home');XS.to(item('🏠',USER.n,at(homePath()),()=>go(pn,homePath())),homePath());[['🖥️','Desktop','DESKTOP'],['📄','Documents','DOCUMENTS'],['🖼️','Pictures','PICTURES'],['🎵','Music','MUSIC'],['🎬','Videos','VIDEOS'],['⬇️','Downloads','DOWNLOADS']].forEach(([i,l,s])=>{const p=s=='DOWNLOADS'?downloadsPath():homePath(s);if(isDir(node(p))){const d=XS.to(item(i,l,at(p),()=>go(pn,p),e=>dropTo(p,xCopy(e))),p);if(typeof shareMark164=='function'&&shareMark164(p))d.querySelector('i').appendChild(shareBadge164())}});
   item('🕘','Recent',pn.special=='recent',()=>{pn.back.push(pn.path);pn.special='recent';pn.remote=null;draw()});const fv=favAll();if(fv.length||!PICK){sec('Favourites');if(!fv.length)XS.hint(cur);fv.forEach(f=>{const p=f.p;
    /* 1.5.6: files too (opened in their app), and a favourite whose item is gone, greyed with "Remove from favourites" */
    const d=f.dir?XS.to(item('⭐',pName(p),at(p),()=>go(pn,p),e=>dropTo(p,xCopy(e))),p):item(f.ok?fIcon(p.at(-1),node(p)):'⭐',pName(p),false,()=>{if(f.ok)openPath(p);else say('“'+pName(p)+'” is not there any more: it was deleted or moved outside File Explorer.',true)});
    if(f.dir&&f.ok&&typeof shareMark164=='function'&&shareMark164(p))d.querySelector('i').appendChild(shareBadge164());
    d.title=pShow(p)+(f.ok?'':' (not there any more)');if(!f.ok){d.classList.add('xgone');d.style.opacity='.5'}
    d.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();cmenu(e.clientX,e.clientY,[f.ok?['Open',()=>f.dir?go(pn,p):openPath(p),true,{icon:'↗'}]:null,f.ok&&!f.dir?['Open file location',()=>{go(pn,p.slice(0,-1));pn.sel=new Set([pkey(p)]);draw()},true,{icon:'📂'}]:null,['Remove from favourites',()=>favToggle(p),true,{icon:'☆'}]],{title:pName(p)})}})}}
  sec('This computer');
  /* (1.6.5: with no C: drive, the drive and its Programs are gone from here: Programs is a folder of the home. Other accounts' folders, which
     were C:\USERS, have a row of their own while one is open to this account) */
  if(!CHOME){XS.to(item('💽','Rudolf OS (C:)',at(['C:']),()=>go(pn,['C:']),e=>dropTo(['C:'],xCopy(e))),['C:']);XS.to(item('📦','Programs',at(['C:','PROGRAMS']),()=>go(pn,['C:','PROGRAMS'])),['C:','PROGRAMS'])}
  else{XS.to(item('📦','Programs',at(pCanon(['C:','PROGRAMS'])),()=>go(pn,['C:','PROGRAMS'])),pCanon(['C:','PROGRAMS']));try{if(Object.keys(fs['C:'].USERS||{}).some(k=>k!=uname()&&isDir(fs['C:'].USERS[k])&&Object.keys(fs['C:'].USERS[k]).length))XS.to(item('👥','Other accounts',at(['C:','USERS']),()=>go(pn,['C:','USERS'])),['C:','USERS'])}catch(e){}}
  if(RD&&!PICK&&typeof wineSide==='function')wineSide(G['This computer'],(ic,l,on,act)=>item(ic,l,on,act),pn,r=>openRemote(pn,r)),winePlace().then(()=>{if(W.el.isConnected)XS.dress()});   /* (1.6.5) Wine's own C: drive (winec165.js) */
  if(RD){const ibox=document.createElement('div');G['This computer'].appendChild(ibox);   /* (1.6.4 Part 20, track DP: the drives inside this computer, Windows' included, below C: with a shield: drvmount64.js) */
  sec('Drives');const box=document.createElement('div'),dbox=document.createElement('div');G.Drives.appendChild(box);{const g={dev:'games',root:'/home/rudolf/Games',path:'/home/rudolf/Games',label:'Games'};XS.to(item('🎮','Games (Emu library)',pn.remote&&pn.remote.dev=='games',()=>openRemote(pn,Object.assign({},g))),null,g)}rd('disks').then(r=>{r.disks.forEach(dk=>{/* (1.6.0, the Vivobook 2026-11-17: as devplug does, only the disk Rudolf OS runs from is left out, a partition of it in use outside /media; another Rudolf OS stick shows, its start-up parts not, its RUDOLFDATA read-only) */const own=typeof drvParts=='function'?drvParts(dk):null;   /* (1.6.4 Part 20, track DO: of Rudolf OS's own disk only Windows' partition beside it, drvmount64.js) */
     if(own===null&&(/^dm-/.test(dk.name)||dk.partitions.some(x=>x.mount&&!/^\/media\//.test(x.mount))))return;(own||dk.partitions).filter(x=>x.fs&&!/^(swap|iso9660|crypto_LUKS|LVM2_member|linux_raid_member)$/.test(x.fs)&&x.label!='RUDOLF EFI'&&!/^RUDOLF_BOOT/.test(x.label||'')).forEach(pt=>{const lab=(pt.label=='RUDOLFDATA'?'Rudolf OS data (another Rudolf OS, read-only)':(pt.label||pt.name))+' ('+fmtB(pt.bytes)+')';const inside=!!pt.internal&&!dk.removable,st=typeof drvState=='function'?drvState(pt):'';
     const d=item(dk.removable?'🔌':'💽',lab+(st=='other'?' — open for another sign-in':''),pn.remote&&pn.remote.dev==pt.name,async()=>{try{const m=typeof drvOpen=='function'?await drvOpen(pt,{title:lab}):(pt.mount||(await rdPost('mount?dev='+pt.name),pt.mount='/media/'+pt.name));
       openRemote(pn,{dev:pt.name,root:m,path:m,label:lab,internal:inside,ro:!!pt.readonly,why:pt.readonly&&typeof drvWhy=='function'?drvWhy(pt):''})}catch(e){say(e.message,!e.cancelled);W.__statHold=Date.now()+6000}},null,inside?ibox:box);if(dk.model)d.title=dk.model;
     if(pt.mount)XS.to(d,null,{dev:pt.name,root:pt.mount,path:pt.mount,label:lab,internal:inside,ro:!!pt.readonly,why:pt.readonly&&typeof drvWhy=='function'?drvWhy(pt):''});   /* (one that is open: ▸ opens nothing that asks for a password) */
     if(st&&typeof drvMark=='function')drvMark(d,pt);   /* (1.6.4 Part 20, track DP: 🛡️ a prompt will come; open for another sign-in; Guest never asked) */
     if(dk.removable&&pt.mount){const ej=document.createElement('button');ej.className='xej';ej.textContent='⏏';ej.title='Eject '+(pt.label||pt.name)+' (safe to remove)';ej.setAttribute('aria-label',ej.title);ej.style.cssText='margin-left:auto;border:0;background:none;cursor:pointer;padding:0 4px';ej.onclick=async e=>{e.stopPropagation();try{await rdPost('eject?dev='+dk.name);say((pt.label||pt.name)+' can be removed now.')}catch(er){say(er.message,true)}};d.style.display='flex';d.appendChild(ej)}
     /* (1.6.3 Part 16: Format… on a USB stick or memory card, beside Open; the Guest session is not offered it) */
     if(dk.removable&&typeof fmtDlg=='function'&&!fmtGuest())d.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();cmenu(e.clientX,e.clientY,[['Open',d.onclick,true,{icon:'📂'}],['Format…',()=>fmtDlg(dk.name,{label:pt.label||pt.name,disk:dk}),true,{icon:'🧹'}]],{title:pt.label||pt.name})};
     if(PICK)d.dataset.drv=pt.name;   /* (1.6.3 Part 22: a chooser greys the drives too, until one can be handed over) */
     (inside?ibox:box).appendChild(d)})})}).then(()=>{if(PICK&&typeof xpickSide=='function')xpickSide(side,W);XS.dress()}).catch(()=>{});G.Drives.appendChild(dbox)
   /* 1.6.4 (docs/plan-1.6.4.md Part 18, item 2): the DVD and CD drives, the disc in each by its name and kind, and ⏏ Eject (a
      button and the menu). A disc with files opens read-only, as a USB stick's pane does; with no disc, the Media Player's Disc
      view says what can be played. rudolfd's reason is shown when no drive is seen at all (the HP desktop's report). */
   const discWord=k=>({'dvd-video':'DVD-Video',audio:'audio CD',data:'data disc',blank:'blank disc',unknown:'a disc Rudolf OS cannot read'})[k]||'';
   rd('discs').then(j=>{const drs=(j.drives||[]).filter(x=>/^sr\d{1,2}$/.test(String(x.dev||'')));
     if(!drs.length){if(j.why&&G.Drives.isConnected)XS.why(G.Drives,j.why);return}
     drs.forEach(dr=>{const k=String(dr.kind||'none'),w=discWord(k),files=(k=='data'||k=='dvd-video')&&!!dr.path;
      const lab=k=='none'?'Disc drive ('+dr.dev+')':(dr.label?dr.label+' — ':'')+w+' ('+dr.dev+')';
      const act=()=>{if(files)openRemote(pn,{dev:dr.dev,root:dr.path,path:dr.path,label:lab,ro:true});
        else if(typeof mediaDisc=='function')mediaDisc(dr.dev);
        else say(k=='none'?'There is no disc in '+dr.dev+'.':'“'+(dr.label||dr.dev)+'” has no files to open here.',true)};
      const d=item('💿',lab,pn.remote&&pn.remote.dev==dr.dev,act,null,dbox);if(PICK)d.dataset.drv=dr.dev;if(files)XS.to(d,null,{dev:dr.dev,root:dr.path,path:dr.path,label:lab,ro:true});
      d.title=(dr.model||'Disc drive')+(dr.usb?' (USB)':'')+(dr.boot?' — the disc Rudolf OS started from':k=='none'?' — no disc in it':'');
      if(dr.boot)return;   /* (the disc Rudolf OS started from is never ejected: devplug refuses it) */
      const ej=document.createElement('button');ej.className='xej';ej.textContent='⏏';ej.title='Eject the disc from '+(dr.model||dr.dev);ej.setAttribute('aria-label',ej.title);ej.style.cssText='margin-left:auto;border:0;background:none;cursor:pointer;padding:0 4px';
      const eject=async()=>{try{await rdPost('eject?dev='+dr.dev);say('The disc is coming out of '+(dr.model||dr.dev)+'.');W.__statHold=Date.now()+4000;setTimeout(()=>{if(W.el.isConnected)drawSide()},1500)}catch(er){say(er.message,true)}};
      ej.onclick=e=>{e.stopPropagation();eject()};
      d.style.display='flex';d.appendChild(ej);
      d.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();cmenu(e.clientX,e.clientY,[['Open',act,true,{icon:'📂'}],['Eject',eject,true,{icon:'⏏'}]],{title:lab})}
     })
   }).then(()=>{if(PICK&&typeof xpickSide=='function')xpickSide(side,W);XS.dress()}).catch(()=>{})}
  if(RD&&typeof phSide=='function')phSide(sec,item,{pn,open:r=>openRemote(pn,r),say:(t,bad)=>{say(t,bad);W.__statHold=Date.now()+6000;const R=P().remote;if(R)W.__rHold={at:R.path,t:W.__statHold}}});   /* 1.6.4 (Part 20, item 6): Phones, the phones and cameras plugged in (phone64.js) */
  if(RD&&!PICK&&typeof naSide=='function')naSide(sec,item);   /* 1.6.5 (Part 22): the USB network adapters, allowed or not (netadapt165.js) */
  if(RD&&typeof clSide=='function')clSide(sec,item,{pn,body:W.body,open:r=>openRemote(pn,r),say:(t,bad)=>{say(t,bad);W.__statHold=Date.now()+6000;const R=P().remote;if(R)W.__rHold={at:R.path,t:W.__statHold}}});   /* 1.6.4 (Part 20, item 8): Cloud, the account's clouds and Add a cloud… (cloud64.js) */
  if(window.xNetSide)xNetSide(sec,item,pn,W.xNetApi);   /* 1.6.2 (Part 35): Network and the open shares (shares62.js) */
  sec('This computer');item('🗑️','Trash',false,()=>trash(),e=>{const it=FC.drag||[],hr=FC.dragR;if(hr&&hr.r&&hr.r.hid&&hr.items.length){FC.drag=FC.dragR=null;return HK.dropTrash(hr)}FC.drag=null;if(it.length){trashPut(it);EXPL.forEach(f=>f())}});   /* (1.6.4 Part 20, item 9: the Trash, every drive's; 1.6.5 Part 18, item 2: This computer's last row. The folder import and export are in the ⋯ menu, xbar165.js) */
  for(const [t,g] of Object.entries(G))if(t!='Drives'&&!g.querySelector('.xsi,.xsn'))g.remove();   /* (the drives come later; Games is always there) */
  /* (a chooser: the phones, the shares and the clouds, as the drives, are greyed for a website or an app: none can be handed over yet) */
  if(PICK){for(const t of ['Phones','Network','Cloud'])if(G[t])G[t].querySelectorAll('.xsi').forEach(d=>{if(!d.dataset.drv)d.dataset.drv=t});if(typeof xpickSide=='function')xpickSide(side,W)}XS.dress();xh()}
 /* ---- panes ---- */
 function names(pn){const d=dirOfP(pn)||{};let k=Object.keys(d);if(d===fs['C:']&&typeof FSSYSC!='undefined'&&FSSYSC&&isDir(d.USERS)&&!k.includes('USERS'))k.push('USERS');   /* (1.6.4 Part 20: an account's own C:\ still shows C:\USERS, cfold64.js) */
 if(pn.filt&&!pn.deep)k=k.filter(n=>n.toLowerCase().includes(pn.filt.toLowerCase()));
  if(PICK&&PICK.match&&!pn.deep)k=k.filter(n=>isDir(d[n])||PICK.match(n));   /* (1.6.3 Part 22: the chooser's type list) */const key=n=>pn.sk=='name'?n.toLowerCase():pn.sk=='type'?fType(n,d[n]):pn.sk=='date'?((fileMeta([...pn.path,n])||{}).m||0):sizeOf(d[n]);
  const ff=xfoldFirst();   /* (1.6.5, track A2 item 8: each name's sort key and kind worked out once, not at every comparison) */
  const K=new Map(),D=new Map();for(const n of k){K.set(n,key(n));D.set(n,isDir(d[n]))}
  k.sort((a,b)=>{const da=D.get(a),db=D.get(b);if(ff&&da!=db)return da?-1:1;const x=K.get(a),y=K.get(b);return(x<y?-1:x>y?1:0)*pn.sd||(a<b?-1:a>b?1:0)});return k}
 /* 1.5.6: the folder's own order when the pane comes to it; a change is kept for that folder */
 function sortSync(pn){if(pn.remote||pn.special)return;const k=pkey(pn.path);if(pn.sortAt===k)return;const r=xsortGet(pn.path);pn.sk=r.k;pn.sd=r.d;pn.sortAt=k}
 function sortTo(pn,k,d){pn.sk=k;pn.sd=d;if(!pn.remote&&!pn.special){xsortSet(pn.path,k,d);pn.sortAt=pkey(pn.path)}draw()}
 /* 1.5.6 (1.5.5's plan item 6): "Everywhere" searches this folder and below first, then the rest of C: (not other
    accounts' folders), then the plugged-in drives (file names, through rudolfd: 3 folder levels, 2,000 entries each).
    Filters: type and when modified. Results stream in while it looks, 1,000 at a time ("Show more"), and it can be
    stopped. pn.ds: {key, rows, st: 'run'|'stop'|'done', lim, more} */
 function deepSearch(pn){const fk=[pn.filt,pn.dtype||'',pn.dmod||'',pkey(pn.path),hidOn()?1:0].join('\u0001');if(pn.ds&&pn.ds.key==fk)return pn.ds.rows;
  if(pn.ds){if(pn.ds.key!=fk)pn.dsLim=0;pn.ds.st='stop'}const ds=pn.ds={key:fk,rows:[],st:'run',lim:pn.dsLim||1000,more:false,drives:[]};xSearchRun(pn,ds);return ds.rows}
 async function xSearchRun(pn,ds){const q2=pn.filt.toLowerCase(),pass=xFilter(pn),seen=new Set();let n=0,last=Date.now();
  const add=r=>{if(ds.rows.length>=ds.lim){ds.more=true;return false}ds.rows.push(r);return true};
  const tick=async()=>{if(++n%400==0){await new Promise(r=>setTimeout(r,0));if(Date.now()-last>300){last=Date.now();if(pn.ds===ds)redrawSearch()}}return ds.st=='run'&&pn.ds===ds&&W.el.isConnected};
  const walk=async(nd,p,dp)=>{if(dp>12||!isDir(nd))return true;for(const k in nd){if(!await tick())return false;const v=nd[k],pp=[...p,k],key=pkey(pp);
    if(p.length==2&&p[1]=='USERS'&&!fsCanWrite(pp))continue;   /* other accounts' folders */
    if(!seen.has(key)&&(k.toLowerCase().includes(q2)||(typeof v=='string'&&v.length<400000&&!v.startsWith('data:')&&!v.startsWith('rudolf')&&v.toLowerCase().includes(q2)))&&pass(pp,v,(fileMeta(pp)||{}).m)){seen.add(key);if(!add({p:pp,n:k,v,sub:pShow(p)}))return false}
    if(isDir(v)){if(seen.has('d:'+key))continue;seen.add('d:'+key);if(!await walk(v,pp,dp+1))return false}}return true};
  /* (track A2 item 7(a)) the folders not read yet where it looks: read whole first (home56.js hdAll) */
  if(typeof hdAll=='function'&&!await hdAll(pn.path))ds.part=1;
  let go=await walk(node(pn.path),pn.path,0);
  if(go&&pn.path.length>1&&typeof hdAll=='function'&&ds.st=='run'&&pn.ds===ds&&!await hdAll(['C:']))ds.part=1;
  if(go&&pn.path.length>1){seen.add('d:'+pkey(pn.path));go=await walk(node(['C:']),['C:'],0)}
  if(go&&ds.st=='run')await HK.search(pn,ds,add,pass);
  if(go&&RD&&ds.st=='run'){let dk=[];try{dk=(await rd('disks')).disks||[]}catch(e){}
   for(const d of dk){const own=typeof drvParts=='function'?drvParts(d):null;if(own===null&&d.partitions.some(x=>x.label=='RUDOLFDATA'||x.fs=='iso9660'))continue;   /* (track DO: Windows' on Rudolf OS's own disk, once open) */
    for(const pt of (own||d.partitions).filter(x=>x.mount&&x.fs!='swap')){if(ds.st!='run'||pn.ds!==ds)break;const lab=pt.label||pt.name;let j=null;
     try{j=await rd('fs/search?path='+encodeURIComponent(pt.mount)+'&q='+encodeURIComponent(pn.filt))}catch(e){continue}
     if(j.truncated)ds.drives.push(lab);
     for(const it of j.items||[]){const nm=it.p.split('/').pop();if(!pass(null,it.dir?{}:'',it.mtime,nm))continue;
      if(!add({p:['\u2301'+pt.name,...it.p.split('/')],n:nm,v:it.dir?{}:'',sub:lab+' › '+(it.p.split('/').slice(0,-1).join('\\')||'(top)'),drive:{dev:pt.name,root:pt.mount,label:lab,rel:it.p,dir:it.dir},size:it.size,mtime:it.mtime}))break}}}}
  /* 1.6.4 (Part 20, item 9): then every other place that is open: the phones and cameras open, the shares connected, the clouds
     ready (each through rudolfd's fs/search, as the drives: 3 folder levels, 2,000 entries); one that is closed is not opened for it */
  if(go&&RD&&ds.st=='run')for(const r of xReach()){if(ds.st!='run'||pn.ds!==ds)break;let j=null;
   try{j=await rd('fs/search?path='+encodeURIComponent(r.root)+'&q='+encodeURIComponent(pn.filt))}catch(e){continue}
   if(j.truncated)ds.drives.push(r.label);
   for(const it of j.items||[]){const nm=it.p.split('/').pop();if(!pass(null,it.dir?{}:'',it.mtime,nm))continue;
    if(!add({p:['\u2301'+r.dev,...it.p.split('/')],n:nm,v:it.dir?{}:'',sub:r.label+' › '+(it.p.split('/').slice(0,-1).join('\\')||'(top)'),drive:{dev:r.dev,root:r.root,label:r.label,rel:it.p,dir:it.dir,rem:r},size:it.size,mtime:it.mtime}))break}}
  if(ds.st=='run')ds.st='done';if(pn.ds===ds)redrawSearch()}
 /* the filters: type (by extension) and when it was last changed */
 const XTYPES={doc:/^(TXT|DOC|DOCX|ODT|PDF|RTF|MD|CSV|XLSX?|ODS|PPTX?|ODP|RSHEET|RDECK|HTML?|EPUB|JSON|XML)$/,pic:/^(PNG|JPE?G|GIF|WEBP|BMP|SVG|HEIC|TIFF?|ICO|AVIF)$/,music:/^(MP3|OGG|WAV|FLAC|M4A|AAC|OPUS|MIDI?)$/,
  video:/^(MP4|WEBM|MKV|MOV|AVI|M4V|OGV)$/,arch:/^(ZIP|7Z|RAR|TAR|GZ|TGZ|XZ|BZ2|ISO)$/,prog:/^(EXE|MSI|DEB|RPM|APPIMAGE|BIN|RUN|SH|APK|IPA|FLATPAKREF|JAR|BAT|LUA)$/};
 function xFilter(pn){const ty=pn.dtype||'',md=pn.dmod||'';const now=new Date(),day=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime();
  const since={today:day,week:day-6*864e5,month:day-29*864e5,year:day-364*864e5}[md]||0;
  return(p,v,m,name)=>{if(ty){if(isDir(v))return false;const e=(name||p.at(-1)).split('.').pop().toUpperCase();if(!XTYPES[ty]||!XTYPES[ty].test(e))return false}if(since&&!(m>=since))return false;return true}}
 /* while searching: the result list again (throttled), and the line above it */
 let srchT=0;function redrawSearch(){clearTimeout(srchT);srchT=setTimeout(()=>{if(!W.el.isConnected)return;const pn=P();if(!(pn.filt&&pn.deep))return;
  const f=document.activeElement,xh=XK.hold();xvKeep();panesEl.replaceChildren();T().panes.forEach((pp,i)=>panesEl.appendChild(drawPane(pp,i)));updStat();if(f&&f.isConnected&&f!==document.body)f.focus();xh()},50)}
 function rowsFor(pn){if(pn.special=='recent')return recentList().filter(p=>!(PICK&&PICK.match)||isDir(node(p))||PICK.match(p.at(-1)))/* (1.6.4: the chooser's type list here too) */.map(p=>({p,n:p.at(-1),v:node(p),sub:pShow(p.slice(0,-1))}));
  if(pn.filt&&pn.deep)return deepSearch(pn).slice();const d=dirOfP(pn);
  /* (1.6.5, track A2 item 8) the folder's sorted rows kept until the next draw or a change of its order: every arrow key sorted 20,000
     names again. A name added or taken away meanwhile (another window) is seen by the count; everything else that changes a folder draws */
  const c=pn.rc,ck=[rowGen,pkey(pn.path),pn.sk,pn.sd,pn.filt||'',xfoldFirst()?1:0,PICK?1:0,HK.v(pn),GR.v(pn)].join('|'),cn=d?Object.keys(d).length:-1;
  if(c&&c.d===d&&c.k===ck&&c.n===cn)return c.rows.slice();
  const rows=GR.order(pn,HK.mix(pn,names(pn).map(n=>({p:[...pn.path,n],n,v:d[n]}))));pn.rc={d,k:ck,n:cn,rows};return rows.slice()}
 let rowGen=0;
 /* (1.6.5 Part 18, item 10) a change from elsewhere (the home read again a moment after a save, another window) while a name is being typed: drawn when the
    typing ends, which always draws; it took the field away, and what was typed with it */
 let naming=null;const drawX=()=>{if(naming&&naming.isConnected&&document.activeElement===naming)return;draw()};
 function draw(){const xh=XK.hold();rowGen++;if(window.fwLostC)T().panes.forEach(fwLostC);const gm=!P().remote&&P().msg;if(gm){P().msg=null;W.__statHold=Date.now()+6000}   /* (1.6.4 Part 20, item 4: a folder of C:\ no longer there: the one above it, and why, fswatch64.js) */
  const tb=q('.xtabs');tb.replaceChildren();tabs.forEach((t,i)=>{const pn=t.panes[t.act];const b=document.createElement('div');b.className='xtab'+(i==ti?' on':'');b.setAttribute('role','tab');b.setAttribute('aria-selected',i==ti);b.tabIndex=0;b.innerHTML=ttUi`<span></span><button aria-label="Close tab">✕</button>`;
   b.querySelector('span').textContent=pn.remote?pn.remote.label:pn.special=='network'?'Network':pn.special=='recent'?'Recent':pName(pn.path,'C:');b.onclick=()=>{ti=i;draw()};b.onauxclick=e=>{if(e.button==1)closeTab(i)};b.querySelector('button').onclick=e=>{e.stopPropagation();closeTab(i)};tb.appendChild(b)});
  const nb=document.createElement('button');nb.className='xtnew';nb.textContent='+';nb.title='New tab (Ctrl+T)';nb.setAttribute('aria-label','New tab');nb.onclick=()=>newTab();tb.appendChild(nb);
  const pn=P();XP.at(pn.remote?(pn.remote.hid?HK.where(pn):pn.remote.share?pn.remote.label+pn.remote.path.slice(pn.remote.root.length).replace(/\//g,'\\'):pn.remote.path):pn.special=='network'?'Network':pn.special=='recent'?'Recent files':pShowD(pn.path));  W.setTitle(PICK?PICK.title:'File Explorer - '+ad.xat);q('.sr').value=pn.filt;q('.deep').checked=pn.deep;q('.dty').value=pn.dtype||'';q('.dmo').value=pn.dmod||'';q('.dty').hidden=q('.dmo').hidden=!pn.deep;q('.vw').value=pn.view;sortSync(pn);q('.so').value=pn.sk;const sod=q('.sod');sod.textContent=pn.sd>0?'↑':'↓';sod.title=pn.sd>0?'Ascending (A to Z, oldest, smallest first): click for descending':'Descending (Z to A, newest, largest first): click for ascending';q('.so').disabled=sod.disabled=!!(pn.remote||pn.special);q('.pv').setAttribute('aria-pressed',preview);
  prevEl.style.display=preview?'':'none';drawSide();xvKeep();panesEl.replaceChildren();T().panes.forEach((pp,i)=>panesEl.appendChild(drawPane(pp,i)));panesEl.classList.toggle('split',T().panes.length>1);updPrev();updStat();GR.sync();XZ.sync();XB.sync();
  /* (1.6.3 Part 22: the chooser's bar follows every draw -- its chosen names, and whether Open is offered) */
  if(W.__xpk&&W.__xpk.sync)W.__xpk.sync();
  xh();if(gm)say(gm);if(window.fwKick)fwKick()}   /* (1.6.4 Part 20, item 4: why a folder of C:\ went up a level; the folders watched again, fswatch64.js) */
 const rName=r=>r.drive?r.n:pName(r.p);   /* (1.6.5 Part 18, item 4: the home's own folders by the disk's names, Documents, not DOCUMENTS) */
 function drawPane(pn,idx){const box=document.createElement('div');box.className='xc'+(T().panes.length>1&&idx==T().act?' act':'');box.tabIndex=0;box.setAttribute('role','grid');box.setAttribute('aria-label','Files');XK.box(box,pn);
  box.onfocus=()=>{if(T().act!=idx){T().act=idx;draw();panesEl.children[idx]&&panesEl.children[idx].focus()}};
  /* 1.6.1: pressed on an empty spot and dragged: the selection box (the mouse only; Ctrl or Shift adds to the selection) */
  box.onpointerdown=e=>{if(T().act!=idx){T().act=idx;draw();const nb=panesEl.children[idx];nb&&nb.focus();return}
   if(!xEmptySpot(e.target,box))return;
   const cur=()=>{const b=panesEl.children[T().panes.indexOf(pn)];return b&&b.isConnected?b:box};
   if(xfMarquee(box,e,{box:cur,items:()=>cur().querySelectorAll('[data-k]'),get:()=>pn.sel,keep:e.ctrlKey||e.metaKey||e.shiftKey,
     set:S=>{pn.sel=S;if(pn.remote)rMark(pn,cur());else markSel()},end:()=>{const f=[...cur().querySelectorAll('[data-k]')].find(x=>pn.sel.has(x.dataset.k));if(f)pn.anchor=f.dataset.k}})){e.preventDefault();box.focus({preventScroll:true})}};
  HK.need(pn);
  if(pn.special=='network'&&window.xNetPane){xNetPane(pn,box,W.xNetApi);return box}   /* 1.6.2 (Part 35): network shares (shares62.js) */
  if(pn.remote){drawRemote(pn,box);return box}
  /* 1.6.4, track A2 item 7(a): a folder of the account's home not read yet (outside the desktop's own folders) is read as it is opened
     (home56.js hdOpen); meanwhile, or if it could not be read, the pane says so */
  const lz=!pn.special&&typeof hdNeeds=='function'?hdNeeds(pn.path):null;
  if(lz){const t=hdTried(lz),e=document.createElement('div');e.className='xempty';e.setAttribute('role','status');
   e.textContent=t&&t.err?'This folder could not be read from the disk ('+t.err+'). It is tried again in a moment.':'Reading this folder…';box.appendChild(e);
   if(!t)hdOpen(pn.path).finally(()=>{if(W.el.isConnected)draw()});return box}
  if(pn.special=='recent'&&typeof hdOpen=='function'&&!W.__lzRec){W.__lzRec=1;   /* (files opened before in folders not read yet: those folders read, once a window) */
   const L=ld(RECK(),[]).map(k=>k.split('\\')).filter(p=>node(p)==null&&hdNeeds(p));if(L.length)(async()=>{for(const p of L)await hdOpen(p.slice(0,-1));if(W.el.isConnected)draw()})()}
  sortSync(pn);const rows=rowsFor(pn);
  if(pn.filt&&pn.deep&&pn.ds){const ds=pn.ds,b=document.createElement('div');b.className='xsrch';b.setAttribute('role','status');b.style.cssText='display:flex;gap:8px;align-items:center;padding:4px 8px;font-size:12px;border-bottom:1px solid #0001';
   const t=document.createElement('span');t.style.flex='1';const n=ds.rows.length,f=n+' found';
   t.textContent=ds.st=='run'?'Searching… '+f:ds.st=='stop'?'Stopped: '+f:(n?f:'Nothing found')+(ds.more?' (the first '+ds.lim.toLocaleString()+')':'')+(ds.drives.length?' · on '+ds.drives.join(', ')+' only the first 2,000 files and 3 folder levels were looked at':'')+(ds.part?' · some folders are too large, or could not be read, to be searched whole':'')+(ds.hidpart?' · '+T_('not all hidden files were looked at'):'');b.appendChild(t);
   const btn=(l,f2)=>{const x=document.createElement('button');x.textContent=l;x.onclick=e=>{e.stopPropagation();f2()};b.appendChild(x)};
   if(ds.st=='run')btn('Stop',()=>{ds.st='stop';draw()});else if(ds.st=='stop')btn('Search again',()=>{pn.ds=null;draw()});
   if(ds.st=='done'&&ds.more)btn('Show more',()=>{pn.dsLim=ds.lim+1000;pn.ds=null;draw()});box.appendChild(b)}const showSub=pn.special=='recent'||(pn.filt&&pn.deep);const lnks=deskLinks(pn),its=GR.mix(pn,rows,lnks.length);   /* (its: the rows, with their groups' headings among them) */
  if(PICK){box.ondrop=null;box.ondragover=null}   /* (a chooser never moves or takes files) */
  if(pn.view=='list'){const t=document.createElement('table');const ar=k=>pn.sk==k?(pn.sd>0?' ▴':' ▾'):'';t.innerHTML=ttUi`<thead><tr><th data-s='name'>Name${ar('name')}</th><th data-s='date'>Modified${ar('date')}</th><th data-s='type'>Type${ar('type')}</th><th data-s='size' style='text-align:right'>Size${ar('size')}</th></tr></thead><tbody></tbody>`;const tbd=t.querySelector('tbody');
   const lnT=lnks.map(l=>{const tr=document.createElement('tr');tr.className='xlnk';tr.innerHTML=ttUi`<td></td><td></td><td>Shortcut</td><td></td>`;tr.firstChild.append(lnkIcon(l),' '+l.name);lnkWire(tr,l);return tr});
   const mkR=r=>{const tr=document.createElement('tr');tr.dataset.n=r.n;tr.dataset.k=pkey(r.p);if(FC.op=='cut'&&FC.items.some(i=>pkey(i)==pkey(r.p)))tr.classList.add('cut');tr.draggable=!PICK;
    const dr=r.drive||r.hid,m=dr?{m:r.mtime}:fileMeta(r.p);tr.innerHTML=ttUi`<td></td><td>${m&&m.m?new Date(m.m).toLocaleDateString():''}</td><td>${fType(r.n,r.v)}</td><td style='text-align:right'>${dr?(dr.dir?'':fmtB(r.size)):isDir(r.v)?(typeof hdUnread=='function'&&hdUnread(r.v)?'':Object.keys(r.v).length+' item(s)'):fmtB(sizeOf(r.v))}</td>`;const shm=isDir(r.v)&&r.p&&typeof shareMark164=='function'&&shareMark164(r.p);tr.firstChild.textContent=fIcon(r.n,r.v)+(shm?'':' ');if(shm){tr.firstChild.appendChild(shareBadge164());tr.firstChild.append(' ')}tr.firstChild.append(rName(r));if(showSub){const s=document.createElement('small');s.textContent='  '+r.sub;s.style.opacity=.6;tr.firstChild.appendChild(s)}wire(pn,tr,r);return tr};
   /* (1.6.5, track A2 item 8: a folder of thousands: only the rows in view are made, xbig165.js) */
   const mk=r=>r.gh?GR.head(pn,r.gh,1):mkR(r);if(xvBig(its))box.__xv=xvList({box,host:tbd,n:lnT.length+its.length,make:i=>i<lnT.length?lnT[i]:mk(its[i-lnT.length]),keys:[...lnT.map(()=>null),...its.map(r=>r.gh?null:pkey(r.p))],heads:its.heads,spacer:()=>xvSpacer(1),mem:xvMem(pn)});
   else{pn.xvm=null;lnT.forEach(tr=>tbd.appendChild(tr));its.forEach(r=>tbd.appendChild(mk(r)))}
   t.querySelectorAll('th').forEach(h=>h.onclick=()=>{if(pn.sk==h.dataset.s)sortTo(pn,pn.sk,-pn.sd);else sortTo(pn,h.dataset.s,h.dataset.s=='date'||h.dataset.s=='size'?-1:1)});box.appendChild(t);
   xlCols(t,['name','date','type','size'],k=>k=='name'?rows.map(rName):k=='type'?rows.map(r=>fType(r.n,r.v)):null)}   /* (1.6.5 Part 18, item 4: the columns' edges dragged, xlist165.js) */
  else{const g=document.createElement('div');g.className='xg'+(pn.view=='thumbs'?' thumbs':'');const lnC=lnks.map(l=>{const c=document.createElement('div');c.className='xlnk';c.appendChild(lnkIcon(l));c.append(l.name);c.title=l.name+' — shortcut on the desktop';lnkWire(c,l);return c});const mkC=r=>{const c=document.createElement('div');c.dataset.n=r.n;c.dataset.k=pkey(r.p);c.draggable=!PICK;
    if(pn.view=='thumbs'&&typeof r.v=='string'&&/^data:image\//.test(r.v))c.appendChild(XZ.thumb(box,r.v));else{const b=document.createElement('b');b.textContent=fIcon(r.n,r.v);c.appendChild(b);if(isDir(r.v)&&r.p&&typeof shareMark164=='function'&&shareMark164(r.p))c.appendChild(shareBadge164())}c.append(rName(r));c.title=rName(r)+(r.sub?' — '+r.sub:'');wire(pn,c,r);return c};
   const mk=r=>r.gh?GR.head(pn,r.gh):mkC(r);if(xvBig(its))box.__xv=xvList({box,host:g,grid:1,n:lnC.length+its.length,make:i=>i<lnC.length?lnC[i]:mk(its[i-lnC.length]),keys:[...lnC.map(()=>null),...its.map(r=>r.gh?null:pkey(r.p))],heads:its.heads,z:XZ.size(),spacer:()=>xvSpacer(0),mem:xvMem(pn)});
   else{pn.xvm=null;lnC.forEach(c=>g.appendChild(c));its.forEach(r=>g.appendChild(mk(r)))}box.appendChild(g)}
  /* (the functions check of 2026-12-24) more in this folder than rudolfd lists at once: said above its files, with both numbers */
  const part=!pn.special&&!(pn.filt&&pn.deep)&&typeof hdPartSaid=='function'?hdPartSaid(node(pn.path)):'';
  HK.bar(pn,box);
  if(part){const b=document.createElement('div');b.className='xpart';b.setAttribute('role','status');b.style.cssText='padding:6px 8px;font-size:12px;border-bottom:1px solid #0001';b.textContent='⚠️ '+part;box.prepend(b)}
  if(!its.length&&!lnks.length&&!part){const e=document.createElement('div');e.className='xempty';e.textContent=pn.filt?'No matches.':pn.special=='recent'?'Files you open show up here.':'This folder is empty.';box.appendChild(e)}
  box.onclick=e=>{if(box.__mq)return;if(e.target===box||e.target.classList.contains('xg')||e.target.classList.contains('xempty')){pn.sel=new Set();markSel()}};
  box.oncontextmenu=e=>{if(e.target.closest('[data-k]'))return;e.preventDefault();pn.sel=new Set();markSel();ctx(e.clientX,e.clientY,false)};
  /* dropped on the list (not on a folder in it): into the folder this pane shows; 1.6.1: from a drive too, highlighted while over */
  const into=()=>!pn.special&&!(pn.filt&&pn.deep);
  box.ondragover=e=>{e.preventDefault();if(!into()||!xDragOk(e)){try{e.dataTransfer.dropEffect='none'}catch(x){}return}xDropFx(e);if(!e.target.closest('[data-dir]'))box.classList.add('xdt')};
  box.ondragleave=e=>{if(!box.contains(e.relatedTarget))box.classList.remove('xdt')};
  box.ondrop=e=>{e.preventDefault();box.classList.remove('xdt');if(e.dataTransfer.files&&e.dataTransfer.files.length&&!FC.drag&&!FC.dragR)return uploadFiles([...e.dataTransfer.files]);if(!into()){FC.drag=FC.dragR=null;return}
   const rr=FC.dragR,it=FC.drag;FC.drag=null;FC.dragR=null;if(rr&&rr.items&&rr.items.length)return xferR(rr,{s:'C',p:pn.path},xMode(e,rr));if(it&&it.length&&pkey(it[0].slice(0,-1))!=pkey(pn.path))xfer(it,pn.path,xCopy(e)?'copy':'cut')};
  box.onkeydown=e=>keys(e,pn);box.__menuAt=()=>taMenuAt(pn,box);return box}
 function markSel(){const pn=P();panesEl.querySelectorAll('.xc.act [data-k],.xpanes:not(.split) [data-k]').forEach(r=>XK.state(pn,r,r.dataset.k));updPrev();updStat();XB.sync();
  if(W.__xpk&&W.__xpk.sync)W.__xpk.sync()}   /* (1.6.3 Part 22: a chooser's Open follows the selection) */
 /* (1.6.5, track A2 item 8) a pane drawn in part (xbig165.js): its place kept across a redraw of the same folder; a row brought into view
    before it is used (the arrow keys, a name to type) */
 function xvBig(rows){const b=typeof xvList=='function'&&rows.length>XV_MIN;return b}
 function xvMem(pn){const k=[pkey(pn.path||[]),pn.view,pn.filt||'',pn.deep?1:0,pn.special||''].join('|');if(!pn.xvm||pn.xvm.k!==k)pn.xvm={k};return pn.xvm}
 function xvKeep(){for(const b of panesEl.children)if(b.__xv)b.__xv.keep()}
 function xRowEl(pn,k){const bx=panesEl.children[T().panes.indexOf(pn)];if(bx&&bx.__xv)bx.__xv.showKey(k);return(bx||panesEl).querySelector(`[data-k="${CSS.escape(k)}"]`)||panesEl.querySelector(`[data-k="${CSS.escape(k)}"]`)}
 function selPaths(pn){pn=pn||P();return[...pn.sel].map(k=>k.split('/')).filter(p=>node(p)!=null)}
 /* the Desktop folder also lists the desktop's app shortcuts (My Computer, Notepad...), which are not files:
   shown first, opened like on the desktop; they cannot be renamed, moved or deleted from here */
function deskLinks(pn){if(!USER||pn.special||pn.remote||(pn.filt&&pn.deep)||pkey(pn.path)!=pkey(homePath('DESKTOP')))return [];
 return [...DESK.querySelectorAll(':scope > .ic:not(.fic)')].filter(e=>e.style.display!='none').map(el=>({el,ib:el.querySelector('b'),icon:(el.querySelector('b')||{}).textContent||'🔗',name:((el.querySelector('span')||{}).textContent||'').trim()})).filter(l=>l.name&&(!pn.filt||l.name.toLowerCase().includes(pn.filt.toLowerCase())))}
function lnkIcon(l){const b=l.ib?l.ib.cloneNode(true):document.createElement('b');if(!l.ib)b.textContent=l.icon;b.querySelectorAll('[id]').forEach(x=>x.removeAttribute('id'));return b}
function lnkOpen(l){const el=l.el;if(!el.isConnected||!el.onclick)return;if(window.__mouse&&S.msingle)el.onclick({});else{el.onclick({});el.onclick({})}el.classList.remove('sel')}
function lnkWire(c,l){c.tabIndex=0;c.setAttribute('role',c.tagName=='TR'?'row':'option');
 c.onclick=e=>{e.stopPropagation();c.parentNode.querySelectorAll('.xlnk.s').forEach(x=>x.classList.remove('s'));c.classList.add('s');if(window.__mouse&&S.msingle)lnkOpen(l)};
 c.ondblclick=e=>{e.stopPropagation();lnkOpen(l)};c.onkeydown=e=>{if(e.key=='Enter'){e.stopPropagation();lnkOpen(l)}};
 c.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();cmenu(e.clientX,e.clientY,[['Open',()=>lnkOpen(l),true,{icon:'↗'}],
  /* 1.5.5: an app shortcut can be taken off the desktop from here too */
  typeof deskRemove=='function'&&deskRemovable(l.el)?['Remove from desktop',()=>{deskRemove(l.el)},true,{icon:'➖'}]:null,
  /* 1.6.4: and pinned to the taskbar or taken off it, as from its desktop icon (desk54.js deskPinItem) */
  typeof deskPinItem=='function'?deskPinItem(deskAppOf(l.el)):null],{title:l.name})}}
function wire(pn,el,r){const k=pkey(r.p);XK.dress(pn,el,k);
  /* 1.5.6: a result on a plugged-in drive opens its folder on the drive (the drive's own view opens its files) */
  if(r.drive){const d=r.drive,dir=d.dir?d.rel:d.rel.split('/').slice(0,-1).join('/'),to=()=>d.go?d.go(pn):openRemote(pn,Object.assign({},d.rem||{dev:d.dev,root:d.root,label:d.label},{path:d.root+(dir?'/'+dir:'')}));
   if(d.dev=='hid')el.classList.add('xhid');el.onclick=e=>{e.stopPropagation();pn.sel=new Set([k]);pn.anchor=k;markSel()};el.ondblclick=e=>{e.stopPropagation();to()};el.draggable=false;
   el.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();cmenu(e.clientX,e.clientY,[[d.dir?'Open':d.dev=='hid'?T_('Open its folder'):'Open its folder on the drive',to,true,{icon:'📂'}]],{title:r.n})};return}
  el.onclick=e=>{e.stopPropagation();const all=rowsFor(pn).map(x=>pkey(x.p));if(e.shiftKey&&pn.anchor&&all.includes(pn.anchor)){const a=all.indexOf(pn.anchor),b=all.indexOf(k);pn.sel=new Set(all.slice(Math.min(a,b),Math.max(a,b)+1))}else if(e.ctrlKey||e.metaKey){pn.sel.has(k)?pn.sel.delete(k):pn.sel.add(k);pn.anchor=k}else{pn.sel=new Set([k]);pn.anchor=k}markSel()};
  el.ondblclick=e=>{e.stopPropagation();openIt(pn,r.p)};
  el.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();if(!pn.sel.has(k)){pn.sel=new Set([k]);pn.anchor=k;markSel()}ctx(e.clientX,e.clientY,true)};
  el.ondragstart=e=>{if(!pn.sel.has(k)){pn.sel=new Set([k]);pn.anchor=k;markSel()}e.dataTransfer.setData('text/plain','bd95');e.dataTransfer.effectAllowed='copyMove';FC.dragR=null;FC.drag=selPaths(pn);HK.drag(pn)};
  el.ondragend=()=>{setTimeout(()=>{FC.drag=FC.dragR=null},100)};if(r.hid)return HK.row(pn,el,r);
  if(isDir(r.v)){el.dataset.dir=1;el.ondragover=e=>{if(!xDragOk(e)||(FC.drag||[]).some(p=>pkey(p)==k))return;e.preventDefault();xDropFx(e);el.classList.add('dt');const b=el.closest('.xc');b&&b.classList.remove('xdt')};el.ondragleave=()=>el.classList.remove('dt');el.ondrop=e=>{e.preventDefault();e.stopPropagation();el.classList.remove('dt');dropTo(r.p,xCopy(e),e)}}}
 function openIt(pn,p){if(PICK&&!isDir(node(p)))return xpickEnter(W,p);if(isDir(node(p)))go(pn,p);else openPath(p)}
 /* 1.6.1: what is dragged (from this window or another, C: or a drive) put into a C: folder; a folder dropped on itself: nothing */
 function dropTo(dest,copy,e){const items=FC.drag||[],rr=FC.dragR;FC.drag=null;FC.dragR=null;if(rr&&rr.items&&rr.items.length)return xferR(rr,{s:'C',p:dest},xMode(e||{ctrlKey:copy},rr));
  if(items.length&&!items.some(i=>pkey(i)==pkey(dest)))xfer(items,dest,copy?'copy':'cut')}
 /* within C:. 1.6.1: a file kept on the disk (a large download) is copied as a file of its own on the disk (xfRefCopy), not as
    its reference; a copy that takes more than half a second shows the progress window */
 async function xfer(items,dest,mode){let dd=node(dest);if(!isDir(dd))return say('Destination not found.',true);if(!await needWrite(dest))return;
  if(await rpXfer(items,dest,mode,{say,W,undo:o=>undo.push(o),mark:undoMark})){P().sel=new Set();return}   /* (1.6.5 Part 18, item 7: a name is there already: asked, xsame165.js) */
  let ok=0;const op={t:mode=='cut'?'move':'copy',items:[]};
  const j=xfJob(mode=='cut'?'move':'copy',items.length,{route:'To '+pName(dest,'C:')}),bad=[];let n=0;
  j.before=async()=>{if(ok)fsSave()};
  for(const it of items){j.set(pName(it),n++,items.length);if(await j.gate()){dd=node(dest);if(!isDir(dd)){bad.push(T_('its folder is not there any more'));break}}if(j.cancel)break;   /* (1.6.5 Part 18, item 8: paused between two) */
   /* (track A2 item 7(a)) a folder not read yet is read whole before it is copied (a move takes it as it is: rudolfd moves it whole) */
   if(mode!='cut'&&typeof hdAll=='function'&&!await hdAll(it)){bad.push(pName(it)+': it could not be read from the disk');continue}
   const src=node(it);if(src==null)continue;if(isDir(src)&&under(it,dest)){j.finish(true);return say('A folder cannot be moved or copied into itself.',true)}const par=dirOf(it);
   if(mode=='cut'){if(isProt(it)||!fsCanWrite(it)){say('System items cannot be moved.',true);continue}if(pkey(it.slice(0,-1))==pkey(dest))continue;const nm=uniq(dd,it.at(-1));dd[nm]=src;delete par[it.at(-1)];op.items.push({from:it,to:[...dest,nm]});favMoved(it,[...dest,nm]);ok++}
   else{const nm=uniq(dd,it.at(-1));let v;try{v=xHasRef(src)?await j.busy(()=>xCopyVal(src,nm)):clone(src)}catch(e){bad.push(pName(it)+': '+e.message);continue}dd[nm]=v;op.items.push({to:[...dest,nm]});ok++}}
  const msg=`${ok} item(s) ${mode=='cut'?'moved':'copied'}.`+(bad.length?` Not copied: ${bad.join('; ')}`:'');
  if(ok){if(op.t=='copy')op.items.forEach(m=>m.mark=undoMark(m.to));undo.push(op);fsSave();if(!bad.length)sfx('notify')}if(ok||bad.length)say(msg,!!bad.length);j.finish(!bad.length,msg,bad);if(mode=='cut'){FC.op=null;FC.items=[];FC.r=null;fcPut()}P().sel=new Set();EXPL.forEach(f=>f())}
 const xHasRef=v=>isDlRef(v)||isDir(v)&&Object.values(v).some(xHasRef);
 async function xCopyVal(v,nm){if(isDlRef(v)){try{return await xfRefCopy(v,nm)}catch(e){throw new Error(nm+' is kept on the disk and could not be copied ('+e.message+')')}}
  if(isDir(v)){const o={};for(const k in v)o[k]=await xCopyVal(v[k],k);return o}return clone(v)}
 /* 1.6.1: a drive's files too (FC.r: the place and its items), into any File Explorer window (on the native desktop too: fcPut) */
 const rClip=(op,pn)=>{const c=rCur(pn);if(!c.length)return say('Select files on the drive first.',true);if(op=='cut'&&pn.remote.ro&&!pn.remote.hid)return say(pn.remote.label+' is read-only: its files can be copied, not cut.',true);
  FC.op=op;FC.items=[];FC.r={r:rInfo(pn.remote),items:c.map(i=>({name:i.name,dir:!!i.dir,size:i.size||0,mtime:i.mtime||0}))};fcPut();EXPL.forEach(f=>f());say(c.length+' item(s) '+(op=='cut'?'cut':'copied')+' — open a folder and press Paste.')};
 const doCut=()=>{if(HK.run('cut'))return;if(P().remote)return rClip('cut',P());const s=selPaths();if(!s.length)return say('Select something first.',true);FC.op='cut';FC.items=s;FC.r=null;fcPut();EXPL.forEach(f=>f());say(s.length+' item(s) cut — open a folder and press Paste.')};
 const doCopy=()=>{if(HK.run('copy'))return;if(P().remote)return rClip('copy',P());const s=selPaths();if(!s.length)return say('Select something first.',true);FC.op='copy';FC.items=s;FC.r=null;fcPut();EXPL.forEach(f=>f());say(s.length+' item(s) copied — open a folder and press Paste.');
  try{const txt=s.map(p=>node(p)).filter(v=>typeof v=='string'&&!v.startsWith('data:'));if(s.length==1&&txt.length==1&&txt[0].length<100000)navigator.clipboard.writeText(txt[0]).catch(()=>{})}catch(e){}};
 const doPaste=()=>{const pn=P();fcTake();if(pn.remote)return remoteUpload(pn);if(FC.op&&FC.r&&FC.r.items.length)return xferR(FC.r,{s:'C',p:pn.path},FC.op);if(!FC.op||!FC.items.length)return say('The clipboard is empty.',true);xfer(FC.items.filter(i=>node(i)!=null),pn.path,FC.op)};
 async function doDelete(){if(HK.run('trash'))return;const s=selPaths();if(!s.length)return say('Select something first.',true);if(s.some(p=>isProt(p)&&p.length<=2))return say('System folders cannot be deleted.',true);if(s.some(p=>!canWrite(p.slice(0,-1)))&&!await needWrite(s[0].slice(0,-1)))return;
  dlg(`Move ${s.length==1?'“'+esc2(pName(s[0]))+'”':s.length+' items'} to the Trash?<br><small>You can restore it from the Trash, or press Undo.</small>`,[['Cancel'],['Move to Trash',()=>{const before=TR.length;const r=trashPut(s);if(r<0){say('The Trash is full. Empty it first.',true);return}undo.push({t:'trash',ents:TR.slice(before)});P().sel=new Set();sfx('notify');EXPL.forEach(f=>f())},1]])}
 function doUndo(){const op=undo.pop();if(!op)return say('Nothing to undo.',true);
  if(op.t=='move')op.items.slice().reverse().forEach(m=>{const v=node(m.to);if(v==null)return;const fromD=node(m.from.slice(0,-1));if(!isDir(fromD))return;const back=uniq(fromD,m.from.at(-1));fromD[back]=v;favMoved(m.to,[...m.from.slice(0,-1),back]);delete dirOf(m.to)[m.to.at(-1)]});
  else if(op.t=='hid')return HK.undo(op);else if(op.t=='copy'||op.t=='create')return undoToTrash(op);
  else if(op.t=='rp'||op.t=='rr')return(op.t=='rr'?rrUndo:rpUndo)(op,{say,same:undoSame,again:()=>{undo.push(op);say(T_('Nothing was undone.'))},sure:c=>new Promise(r=>dlg(esc2(xlT('{n} of the new files changed since they were copied. Put the old ones back anyway? The new ones go to the Trash.',{n:c.length})),[[T_('Cancel'),()=>r(false)],[T_('Put the old ones back'),()=>r(true),1]]))});   /* (1.6.5 Part 18, item 7) */
  else if(op.t=='brename')brUndo(op.items);else if(op.t=='rename'){const d=node(op.dir);if(d&&op.nv in d){const v=d[op.nv];delete d[op.nv];d[op.old]=v;favMoved([...op.dir,op.nv],[...op.dir,op.old])}}
  else if(op.t=='trash')op.ents.forEach(e=>{const i=TR.indexOf(e);if(i>=0)trRestore(i)});
  else if(op.t=='rtrash'){trdUndo(op.ents).then(bad=>say(bad.length?'Not put back: '+bad.join('; '):'Undone.',!!bad.length));return}   /* (1.6.4 Part 20, item 5: a drive's items back from its Trash, trash64.js) */
  fsSave();EXPL.forEach(f=>f());say('Undone.')}
 /* (1.6.4, track A2 item 5) Undo of what Copy, New folder or file, Compress or Extract here made: it was deleted outright, whatever had
    happened to it since (a folder extracted, then filled by another window or a Linux app, gone with a Ctrl+Z). Now it goes to the Trash,
    said so, and is asked first when it changed since it was made. What it was is kept as its values (C:'s strings, shared, not copied);
    a folder of more than UNDO_MARK_MAX items is not kept, and always asked. A file kept on the disk is its size (the home's save points
    a copy's reference at the copy itself afterwards: the same file). */
 const UNDO_DIR={},UNDO_MARK_MAX=100000,undoVal=v=>isDlRef(v)?'\0ref '+((dlRefInfo(v)||{}).s||0):v;
 function undoMark(p){const v=node(p);if(v==null)return null;const m=new Map();
  const walk=(o,pre)=>{if(m.size>UNDO_MARK_MAX)return;if(isDir(o)){m.set(pre,UNDO_DIR);for(const[k,x]of Object.entries(o))walk(x,pre+'/'+k)}else m.set(pre,undoVal(o))};
  walk(v,'');return m.size>UNDO_MARK_MAX?null:m}
 /* (1.6.5 Part 18, item 10: a small file's reference gives way to its text when the home is read again, seconds after it was copied, and a large
    file's text to its reference: not a change. One of each is compared by its size) */
 const undoSz=v=>typeof v!='string'?-1:v.startsWith('\0ref ')?+v.slice(5):hdBytes(v).length,undoRef=v=>typeof v=='string'&&v.startsWith('\0ref '),undoEq=(a,b)=>a===b||undoRef(a)!=undoRef(b)&&undoSz(a)===undoSz(b);
 function undoSame(p,mark){if(!mark)return false;const now=undoMark(p);if(!now||now.size!=mark.size)return false;for(const[k,x]of mark)if(!now.has(k)||!undoEq(x,now.get(k)))return false;return true}
 const undoNew=paths=>({t:'create',items:paths.map(to=>({to,mark:undoMark(to)}))});
 function undoToTrash(op){const here=op.items.filter(m=>node(m.to)!=null);
  if(!here.length){EXPL.forEach(f=>f());return say('Nothing to undo: '+(op.items.length==1?'“'+pName(op.items[0].to)+'” is':'what it made is')+' no longer there.',true)}
  const changed=here.filter(m=>!undoSame(m.to,m.mark)),what=here.length==1?'“'+pName(here[0].to)+'”':here.length+' items';
  const go=()=>{const r=trashPut(here.map(m=>m.to));if(r<0){undo.push(op);return say('The Trash is full, so nothing was undone. Empty it first.',true)}
   P().sel=new Set();EXPL.forEach(f=>f());say('Moved to the Trash: '+what+'. You can restore '+(here.length==1?'it':'them')+' from the Trash.')};
  if(!changed.length)return go();
  dlg(`${changed.length==1?'“'+esc2(pName(changed[0].to))+'” has':changed.length+' items have'} changed since ${changed.length==1?'it':'they'} ${changed.length==1?'was':'were'} ${op.t=='copy'?'copied':'made'}.<br>Move ${esc2(what)} to the Trash anyway?<br><small>Nothing is deleted: you can restore it from the Trash.</small>`,
   [['Cancel',()=>{undo.push(op);say('Nothing was undone.')}],['Move to Trash',go,1]])}
 function dlg(html,btns){const o=document.createElement('div');o.className='dlg';o.innerHTML=ttUi`<div>${ttDoc(html)}<div style="text-align:right;margin-top:12px"></div></div>`;const r=o.lastChild.lastChild;btns.forEach(([t,f,pri])=>{const b=document.createElement('button');b.textContent=t;b.style.marginLeft='6px';if(pri){b.style.background='var(--ac)';b.style.color='#fff'}b.onclick=()=>{o.remove();f&&f();XK.back()};r.appendChild(b)});W.body.appendChild(o);r.lastChild.focus();return o}
 async function create(dirFlag){const pn=P();if(pn.special||pn.remote){if(pn.remote&&dirFlag)return remoteMkdir(pn);return}if(!await needWrite(pn.path))return;const d=node(pn.path),kc=caseKept(pn.path),n=uniq(d,dirFlag?(kc?'New folder':'NEW FOLDER'):(kc?'New file.txt':'NEW FILE.TXT'));made(pn,pn.path,n,dirFlag?{}:'')}
 /* (1.6.5 Part 18, item 10: also what New… makes, newtpl165.js, which may come when the pane is elsewhere) */
 function made(pn,dir,n,v){const p=[...dir,n],on=W.el.isConnected&&P()===pn&&!pn.special&&!pn.remote&&pkey(pn.path)==pkey(dir);node(dir)[n]=v;fsSave();undo.push(undoNew([p]));if(on)pn.sel=new Set([pkey(p)]);EXPL.forEach(f=>f());if(on)startRename(p);else say(xlT('“{a}” was made in {b}.',{a:pName(p),b:pShow(dir)}))}
 const NT=ntKit(W,{P,create,made,say,go,needWrite,copy:async(v,nm)=>xCopyVal(v,nm)});
 function startRename(p){const row=xRowEl(P(),pkey(p));if(!row)return;const n=p.at(-1),shown=pName(p),pn=P();const cell=row.tagName=='TR'?row.firstChild:row;const inp=document.createElement('input');inp.value=shown;inp.style.cssText='width:calc(100% - 8px);box-sizing:border-box';cell.textContent='';cell.appendChild(inp);
  naming=inp;inp.focus();inp.setSelectionRange(0,shown.lastIndexOf('.')>0?shown.lastIndexOf('.'):shown.length);let done=0;
  const fin=async ok=>{if(done)return;done=1;naming=null;let err='';if(ok&&!Object.prototype.hasOwnProperty.call(dirOf(p)||{},n))err=T_('It is not there any more.');else if(ok){const nv=caseName(p.slice(0,-1),inp.value.trim()),d=dirOf(p);if(nv!=n&&nv!=shown){if(isProt(p)||!fsCanWrite(p))err='System items cannot be renamed.';else if(!validName(nv))err='Names cannot be empty or contain \\ / : * ? " < > |';else if(nv in d||xlTwin(p.slice(0,-1),nv))err='An item with that name already exists.';else if(window.__sys&&!isDir(d[n])&&secNameBlocked(nv))err=secNameBlocked(nv);else{const ent=Object.entries(d);Object.keys(d).forEach(k=>delete d[k]);ent.forEach(([k,v])=>d[k==n?nv:k]=v);fsSave();undo.push({t:'rename',dir:p.slice(0,-1),old:n,nv});favMoved(p,[...p.slice(0,-1),nv]);pn.sel=new Set([pkey([...p.slice(0,-1),nv])]);EXPL.forEach(f=>f());return}}}draw();if(err)say(err,true)};
  inp.onkeydown=e=>{e.stopPropagation();if(e.key=='Enter')fin(1);else if(e.key=='Escape')fin(0)};inp.onblur=()=>fin(1);inp.onclick=e=>e.stopPropagation();inp.ondblclick=e=>e.stopPropagation()}
 /* 1.5.6: several items: the batch rename window (rename56.js), undone in one go */
 const doRename=async()=>{if(HK.run('rename'))return;const s=selPaths();if(!s.length)return say('Select something to rename.',true);if(s.length==1)return startRename(s[0]);
  if(s.some(p=>isProt(p)||!fsCanWrite(p)))return say('System items cannot be renamed.',true);
  brWindow(s,d=>{if(!d.length)return;undo.push({t:'brename',items:d});P().sel=new Set();EXPL.forEach(f=>f());sfx('notify');say(d.length+' item(s) renamed. Undo (Ctrl+Z) puts the names back.')})};
 async function doZip(){if(HK.run('zip'))return;const s=selPaths();if(!s.length)return say('Select files or folders to compress.',true);const pn=P();if(!await needWrite(pn.path))return;say('Compressing…');try{const b=await vfsToZip(s);const d=node(pn.path);const kc=caseKept(pn.path),nm=uniq(d,(s.length==1?s[0].at(-1).replace(/\.[^.]*$/,''):kc?'Archive':'ARCHIVE')+(kc?'.zip':'.ZIP'));d[nm]=await blobToDataURL(new Blob([b],{type:'application/zip'}));fsSave();undo.push(undoNew([[...pn.path,nm]]));EXPL.forEach(f=>f());say('Created '+nm+' ('+fmtB(b.size)+').')}catch(e){say(e.stopped?'Compressing stopped: nothing was written.':'Could not compress: '+e.message,true)}}
 async function doUnzip(p){const pn=P();if(!await needWrite(pn.path))return;
  /* 1.6.1: a ZIP kept on the disk (larger than 1.5 MB, in Downloads): unpacked there, with a progress window (dlzip61.js) */
  if(typeof dlZipExtract=='function'&&isDlRef(node(p)))return dlZipExtract(p);
  /* 1.6.3 (plan Part 10, item 1): a ZIP in the page larger than 1.5 MB goes to the disk first, then the same (dlzip61.js dlzToDisk) */
  if(typeof dlzToDisk=='function'&&await dlzToDisk(p))return dlZipExtract(p);
  /* (1.6.4, track A2 item 2) one that unpacks to more than ZIP_UNPACK_MAX goes to the disk too (or is refused); one whose files hold
     more than it says stops with nothing kept, its folder taken away again */
  say('Extracting…');const d=node(p.slice(0,-1));const nm=uniq(d,p.at(-1).replace(/\.ZIP$/i,''));d[nm]={};
  try{const n=await zipToVfs(node(p),d[nm],caseKept(p.slice(0,-1)));undo.push(undoNew([[...p.slice(0,-1),nm]]));EXPL.forEach(f=>f());say(`Extracted ${n} file(s) to ${nm}.${typeof dlzSaid=='function'?dlzSaid(zipToVfs.changed||[]):''}`)}
  catch(e){if(isDir(d[nm])&&!Object.keys(d[nm]).length){delete d[nm];fsSave()}EXPL.forEach(f=>f());
   if(e.big!=null&&typeof dlzToDisk=='function'&&await dlzToDisk(p,true))return dlZipExtract(p);
   say(e.bomb?e.message:typeof zipLocked=='function'&&(await zipLocked(node(p))||{}).say||'This ZIP file could not be read.',true)}}
 async function doDown(){if(HK.run('down'))return;const s=selPaths();if(!s.length)return say('Select a file to download.',true);if(s.length==1&&!isDir(node(s[0])))return saveOut(s[0].at(-1),node(s[0]),'',{ask:1});let b;try{b=await vfsToZip(s)}catch(e){return say(e.stopped?'Stopped: nothing was downloaded.':'Could not make the ZIP to download: '+e.message,true)}saveOut((s.length==1?s[0].at(-1):'files')+'.zip',b)}
 async function doShare(){const s=selPaths().filter(p=>!isDir(node(p)));if(!s.length)return say('Send a copy to… sends files, not folders: select a file (or Compress to ZIP a folder first).',true);const files=s.map(p=>new File([dataToBlob(node(p))],p.at(-1).toLowerCase()));
  try{if(navigator.canShare&&navigator.canShare({files})){await navigator.share({files,title:s[0].at(-1)});return}}catch(e){if(e.name=='AbortError')return}
  cmenu(innerWidth/2-100,innerHeight/3,[['Copy to my Desktop',()=>{const d=node(homePath('DESKTOP'));s.forEach(p=>d[uniq(d,p.at(-1))]=clone(node(p)));fsSave();EXPL.forEach(f=>f());say('Copied to the Desktop.')}],['Download / save to this device',()=>doDown()],['Send by e-mail…',()=>{const t=s.map(p=>mlText(node(p))).filter(Boolean).join('\n\n');emailCompose({subject:s.map(p=>p.at(-1)).join(', ').slice(0,120),body:t,files:s.map(p=>[p.at(-1),node(p)])})}],['Open with…',()=>openWith(s[0])]],{title:'Send a copy to'})}
 async function doDeskCopy(){const s=selPaths(),d=node(homePath('DESKTOP'));if(!s.length||!isDir(d))return;
  if(typeof hdAll=='function')for(const p of s)if(!await hdAll(p))return say(pName(p)+' could not be read from the disk.',true);s.forEach(p=>d[uniq(d,p.at(-1))]=clone(node(p)));fsSave();EXPL.forEach(f=>f());say(s.length==1?`Copied ${pName(s[0])} to the desktop.`:`Copied ${s.length} items to the desktop.`)}
 function ctx(x,y,onItem){if(PICK)return xpickCtx(x,y,W);fcTake();if(onItem&&HK.ctx(x,y))return;if(P().remote)return rCtx(x,y,onItem);const s=selPaths(),one=s.length==1?s[0]:null,v=one&&node(one),isFile=one&&!isDir(v),pn=P();
  const items=onItem?[['Open',()=>openIt(pn,one),!!one,{icon:'↗',key:'Enter'}],['Open with…',()=>openWith(one),!!isFile],['Open in new tab',()=>newTab(one),!!(one&&isDir(v))],one?taRow(pn,one):null,['Edit in Notepad',()=>notepad(one),!!(isFile&&typeof v=='string'&&!v.startsWith('data:'))],'-',['Cut',doCut,true,{key:'Ctrl+X'}],['Copy',doCopy,true,{key:'Ctrl+C'}],['Paste',doPaste,!!FC.op,{key:'Ctrl+V'}],'-',[s.length>1?'Rename '+s.length+' items…':'Rename',doRename,s.length>0,{key:'F2'}],['Move to Trash',doDelete,true,{key:'Del'}],'-',
   ['Compress to ZIP',doZip],['Extract here',()=>doUnzip(one),!!(isFile&&ext(one.at(-1))=='ZIP')],XB.outRow(),XB.exportRow(),/* (1.6.4 Part 20, item 12: the HP desktop's report of 2026-12-19: "Share…" read as sharing on the network, which Rudolf OS does not do.
     It sends a copy of the selected files to an app, the desktop, a download or an e-mail; a folder is not sent: the label says both) */
   s.some(p=>!isDir(node(p)))?['Send a copy to…',doShare,true,{icon:'📤'}]:['Send a copy to… (files only, not folders)',doShare,false,{icon:'📤'}],
   /* 1.6.4 Part 20, item 7: files by Bluetooth (btfiles64.js) */
   typeof btfSendItem=='function'?btfSendItem(s.filter(p=>!isDir(node(p))).map(p=>({c:p})),s.length):null,
   /* 1.5.5: a copy on the desktop (files and folders on the desktop live in the Desktop folder) */
   USER&&!pn.special&&!pn.remote&&pkey(pn.path)!=pkey(homePath('DESKTOP'))?['Copy to desktop',doDeskCopy,s.length>0,{icon:'🖥️'}]:null,[one&&isFav(one)?'Remove from favourites':'Add to favourites',()=>favToggle(one),!!one,{icon:'⭐'}],'-',['Properties',()=>fileProps(one),!!one,{key:'Alt+Enter'}]]
   :[['New folder',()=>create(1),!pn.special],['New file',()=>create(0),!pn.special&&!pn.remote],NT.item(x,y),taRow(pn),'-',['Paste',doPaste,!!FC.op||!!pn.remote,{key:'Ctrl+V'}],XB.inRow(),XB.importRow(),XB.cloudRow(),USER&&pkey(pn.path)==pkey(homePath('DESKTOP'))&&typeof deskIconsDlg=='function'?['Desktop icons…',deskIconsDlg,true,{icon:'🖥️'}]:null,['Undo',doUndo,undo.length>0,{key:'Ctrl+Z'}],'-',['View as details',()=>{pn.view='list';draw()},true,{check:pn.view=='list'}],['View as icons',()=>{pn.view='icons';draw()},true,{check:pn.view=='icons'}],['View as thumbnails',()=>{pn.view='thumbs';draw()},true,{check:pn.view=='thumbs'}],pn.view=='list'?xlcItem():null,HK.item(),'-',
   ...XSORTS.map(([k,l])=>['Sort by '+l.toLowerCase(),()=>sortTo(pn,k,k==pn.sk?pn.sd:(k=='date'||k=='size'?-1:1)),!pn.special&&!pn.remote,{check:pn.sk==k}]),GR.item(x,y),
   [pn.sd>0?'Descending order':'Ascending order',()=>sortTo(pn,pn.sk,-pn.sd),!pn.special&&!pn.remote],
   ['Folders first',()=>{svj('bd95xfold:'+uid(),!xfoldFirst());draw()},true,{check:xfoldFirst()}],
   ['Use this order for all folders',()=>{svj('bd95xsortdef:'+uid(),[pn.sk,pn.sd,GR.key(pn)]);say('Folders you have not sorted yourself use this order now (Downloads still opens newest first unless you sort it).')},!!USER&&!pn.special&&!pn.remote],'-',['Refresh',()=>{HK.stale();XS.stale();draw()},true,{key:'F5'}],['Find duplicates…',()=>dupWindow(pn.path),!!USER&&!pn.special&&!pn.remote,{icon:'🧬'}],['Folder properties',()=>fileProps(pn.path),!pn.special&&!pn.remote]];
  cmenu(x,y,items,{title:onItem?(s.length>1?s.length+' items':one?pName(one):''):(pn.remote?pn.remote.label:pShow(pn.path))})}
 function keys(e,pn){if(PICK){const r=xpickKeys(e,W);if(r!==false)return}if(e.target.tagName=='INPUT')return;if(XK.keys(e,pn)){e.preventDefault();return}const k=e.key,c=e.ctrlKey||e.metaKey;   /* (1.6.5: moving, choosing and the window's own keys: xkeys165.js) */
  if(k=='Enter'&&HK.enter(pn,e.altKey));else if(k=='Enter'&&e.altKey){const s=selPaths();s[0]&&fileProps(s[0])}else if(k=='Enter'){const s=selPaths();if(s.length==1)openIt(pn,s[0])}else if(k=='Delete')doDelete();else if(k=='F2')doRename();else if(k=='F5'){HK.stale();XS.stale();draw()}
  else if(k=='Backspace')q('.up').click();
  else if(c&&k.toLowerCase()=='c')doCopy();else if(c&&k.toLowerCase()=='x')doCut();else if(c&&k.toLowerCase()=='v')doPaste();else if(c&&k.toLowerCase()=='z')doUndo();
  else if(c&&k.toLowerCase()=='a'){e.preventDefault();pn.sel=new Set(rowsFor(pn).map(r=>pkey(r.p)));markSel()}   /* (1.6.1: not drawn again, so the list keeps the keys) */
  else return;e.preventDefault()}
 /* ---- tabs and split view ---- */
 function newTab(p){tabs.push({panes:[mkPane(p||P().path)],act:0});ti=tabs.length-1;draw()}
 function closeTab(i){if(tabs.length==1)return W.close();tabs.splice(i,1);ti=Math.min(ti,tabs.length-1);draw()}
 function toggleSplit(){const t=T();if(t.panes.length>1){t.panes.length=1;t.act=0}else{t.panes.push(mkPane(P().path));t.act=1}draw()}
 /* ---- preview pane ---- */
 function updPrev(){if(!preview){prevEl.replaceChildren();return}const s=selPaths();prevEl.replaceChildren();if(s.length!=1){prevEl.innerHTML=ttUi`<div class='xempty'>${s.length?s.length+' items selected':'Select a file to preview it.'}</div>`;return}
  const p=s[0],v=node(p);const h=document.createElement('div');h.className='xph';h.textContent=fIcon(p.at(-1),v)+' '+pName(p);prevEl.appendChild(h);
  if(isDir(v)){const st=folderStats(v);const d=document.createElement('div');const n=`${st.files} files, ${st.dirs} folders, ${fmtB(st.bytes)}`;d.textContent=hdPart(v,st)?'Not opened yet, so not counted. Properties counts it.':st.unread?'At least '+n+': some folders in it were not opened yet.':st.more?'More than '+n:n;prevEl.appendChild(d);return}
  if(typeof v=='string'&&/^data:image\//.test(v)){const im=document.createElement('img');im.src=v;im.alt=p.at(-1);prevEl.appendChild(im)}
  else if(typeof v=='string'&&/^data:audio\//.test(v)){const a=document.createElement('audio');a.controls=true;a.src=v;prevEl.appendChild(a)}
  else if(typeof v=='string'&&/^data:video\//.test(v)){const a=document.createElement('video');a.controls=true;a.src=v;a.style.maxWidth='100%';prevEl.appendChild(a)}
  else if(typeof v=='string'&&!v.startsWith('data:')&&!v.startsWith('rudolfrom:')&&!v.startsWith('rudolfdisk:')){const pre=document.createElement('pre');pre.textContent=v.slice(0,4000)+(v.length>4000?'\n…':'');prevEl.appendChild(pre)}
  else{const d=document.createElement('div');d.textContent=fType(p.at(-1),v);prevEl.appendChild(d)}
  const m=fileMeta(p);const inf=document.createElement('div');inf.className='xpinf';inf.textContent=`${fmtB(sizeOf(v))}${m&&m.m?' · modified '+new Date(m.m).toLocaleString():''}`;prevEl.appendChild(inf)}
 function updStat(){const pn=P();if(pn.remote)return;if(W.__statHold&&Date.now()<W.__statHold)return;   /* (a line just said, Eject's, is kept a moment: the redraw its event brings does not overwrite it) */
 if(!pn.special&&typeof hdNeeds=='function'&&hdNeeds(pn.path)){say('This folder is not read yet.');said=null;return}   /* (F2: "0 item(s)" before) */
 if(said){const left=5000-(Date.now()-said.at);if(left>0&&said.k===sayAt()){clearTimeout(W.__sayT);W.__sayT=setTimeout(()=>{if(W.el.isConnected)updStat()},left+20);return}}
 const n=rowsFor(pn).length+GR.hidden(pn),all=!pn.special&&!(pn.filt&&pn.deep)&&typeof HD=='object'&&(HD.part.get(node(pn.path))||{}).all||0;/* (1.6.5 Part 18, item 4: with the free space of the disk the folder is on, xlist165.js; Recent and a search are of several places) */
  const put=()=>{const t=xlLine({n,m:all,sel:pn.sel.size,v:pn.special||(pn.filt&&pn.deep)?null:xlHome(again)});if(stat.textContent!==t||stat.style.color)say(t);said=null},again=()=>{if(k==sayN&&W.el.isConnected)updStat()};let k=sayN;put();k=sayN}
 /* ---- uploads ---- */
 async function uploadFiles(fl){const pn=P();if(pn.remote)return remoteUploadFiles(pn,fl);if(pn.special)return;if(!await needWrite(pn.path))return;let ok=0;const d=node(pn.path);
  const up=await rrUpAsk(fl,pn.path,{say,W,undo:o=>undo.push(o)});if(!up)return;   /* (1.6.5 Part 18, item 7: what is there already, asked first: xswap165.js) */
  for(const f of fl){if(up.skip.has(f))continue;const mmb=window.__mm&&mmBin(f.name);if(f.size>64*1048576&&!mmb){say(f.name+' is larger than 64 MB and was skipped.',true);continue}const nm=nameCut(caseName(pn.path,f.name).replace(/[\\\/:*?"<>|]/g,'_'),d);
   if(mmb&&f.size>1048576&&window.__rv){const rr=await rvIngest(f,nm);if(rr.ok){d[uniq(d,nm)]=rr.stub;ok++}else say(rr.msg,true);continue}
   const bin=!/^text\/|json|xml|javascript/.test(f.type)&&!/\.(txt|lua|md|csv|json|html?|css|js|bat|cfg|ini|log|rsheet|rdeck|xml)$/i.test(f.name);
   const val=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result);bin?fr.readAsDataURL(f):fr.readAsText(f)});
   {const g=window.__sys&&secIngress(nm,val,'upload');if(g&&!g.ok){say(g.msg,true);continue}}if(window.__mm){const mi=await mmIngress(nm,val);if(mi){say(mi,true);continue}}d[uniq(d,nm)]=val;ok++}
  if(ok)fsSave();const ur=await rrUpDo(up);if(ok||ur.n)sfx('notify');if(ok||ur.msg)say([ok?ok+' file(s) uploaded.':'',ur.msg].filter(Boolean).join(' '),!!ur.bad);EXPL.forEach(f=>f())}
 q('.fi').onchange=e=>{const fl=[...e.target.files];e.target.value='';uploadFiles(fl)};
 /* ---- drives (bootable build) ---- */
 function openRemote(pn,r){pn.back.push(pn.remote?{remote:pn.remote}:pn.path);pn.remote=r;pn.special=null;pn.sel=new Set();draw()}
 async function drawRemote(pn,box){box.innerHTML=ttUi`<div class='xempty'>Loading…</div>`;if(pn.remote.cloud&&typeof clHold=='function'&&clHold(pn,box)){if(pn.msg){say(pn.msg,pn.msgBad);pn.msg=null}else say(pn.remote.label);return}   /* 1.6.4 (Part 20, item 8): a cloud connecting or not answering says so (cloud64.js) */if(pn.remote.phone)box.firstChild.textContent='Reading the phone… a large folder can take a while.';try{const pre=pn.pre;pn.pre=null;const r=pre&&pre.items?pre:await rd('fs/list?path='+encodeURIComponent(pn.remote.path));   /* (pre: read by fswatch64.js's live update, drawn at once) */const items=r.items.sort((a,b)=>(b.dir-a.dir)||a.name.localeCompare(b.name));box.replaceChildren();pn.rItems=items;pn.rSpace={at:pn.remote.path,v:xlSpace(r)};
   const bar=document.createElement('div');bar.className='xrb';bar.innerHTML=ttUi`<button class='rup'>⬆ Up</button><button class='rim'>⬇ Copy selected into Rudolf OS</button><button class='rpu'>⬆ Copy Rudolf OS clipboard here</button><button class='rmk'>📁 New folder</button><button class='rdl'>🗑 Delete</button><button class='rxc'>📋 Copy to another drive…</button><button class='rej'>⏏ Safely remove</button>`;box.appendChild(bar);
   const t=document.createElement('table');t.innerHTML=ttUi`<thead><tr><th>Name</th><th>Modified</th><th style="text-align:right">Size</th></tr></thead><tbody></tbody>`;const tb=t.querySelector('tbody');
   const ro=!!pn.remote.ro,here=pn.remote.path,cutHere=FC.op=='cut'&&FC.r&&FC.r.r&&FC.r.r.path==here?new Set(FC.r.items.map(i=>i.name)):null;
   items.forEach(it=>{const tr=document.createElement('tr');tr.dataset.k='R:'+it.name;XK.dress(pn,tr,tr.dataset.k);if(cutHere&&cutHere.has(it.name))tr.classList.add('cut');tr.innerHTML=ttUi`<td></td><td>${it.bad?'':new Date(it.mtime).toLocaleDateString()}</td><td style='text-align:right'>${it.dir||it.bad?'':fmtB(it.size)}</td>`;tr.firstChild.textContent=(it.dir?'📁 ':fIcon(it.name,'')+' ')+it.name+(it.bad=='secret'?' 🔒':it.bad=='link'?' — a link (not followed)':it.bad?' — can’t be read here (online-only OneDrive file, or damaged)':'');if(it.bad){tr.style.opacity='.6';tr.title=it.bad=='secret'?DISK165_SECRET:it.bad=='link'?'A Windows link to another place: it is not opened or copied.':'Linux cannot read this one. A OneDrive file kept online only is like this: its contents are in the Microsoft account (onedrive.live.com), not on this drive.'}
    /* 1.6.1: as C:'s rows: a click selects it, Ctrl+click adds or takes away, Shift+click the rows between; dragged (the selection) into
       another window or folder; a right-click menu */
    tr.onclick=e=>{e.stopPropagation();const k=tr.dataset.k,all=items.map(i=>'R:'+i.name);
     if(e.shiftKey&&pn.anchor&&all.includes(pn.anchor)){const a=all.indexOf(pn.anchor),b=all.indexOf(k);pn.sel=new Set(all.slice(Math.min(a,b),Math.max(a,b)+1))}
     else if(e.ctrlKey||e.metaKey){pn.sel.has(k)?pn.sel.delete(k):pn.sel.add(k);pn.anchor=k}else{pn.sel=new Set([k]);pn.anchor=k}rMark(pn,box)};
    tr.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();if(!pn.sel.has(tr.dataset.k)){pn.sel=new Set([tr.dataset.k]);pn.anchor=tr.dataset.k;rMark(pn,box)}rCtx(e.clientX,e.clientY,true)};
    if(!it.bad){tr.draggable=true;tr.ondragstart=e=>{if(!pn.sel.has(tr.dataset.k)){pn.sel=new Set([tr.dataset.k]);pn.anchor=tr.dataset.k;rMark(pn,box)}
      e.dataTransfer.setData('text/plain','bd95');if(ro&&!pn.remote.hid)e.dataTransfer.setData('text/x-rudolf-ro','1');e.dataTransfer.effectAllowed='copyMove';FC.drag=null;FC.dragR={r:rInfo(pn.remote),items:rCur(pn).map(i=>({name:i.name,dir:!!i.dir,size:i.size||0,mtime:i.mtime||0,to:pn.remote.hid&&i.to?hidTo(i):undefined}))}};
     tr.ondragend=()=>{setTimeout(()=>{FC.dragR=null},100)}}
    if(it.dir&&!it.bad&&!ro){tr.dataset.dir=1;const to={s:'R',path:here+'/'+it.name,remote:pn.remote};
     tr.ondragover=e=>{if(!xDragOk(e)||(FC.dragR&&FC.dragR.r&&FC.dragR.r.path==here&&FC.dragR.items.some(i=>i.name==it.name)))return;e.preventDefault();xDropFx(e);tr.classList.add('dt');box.classList.remove('xdt')};
     tr.ondragleave=()=>tr.classList.remove('dt');tr.ondrop=e=>{e.preventDefault();e.stopPropagation();tr.classList.remove('dt');rDrop(e,to,pn)}}
    tr.ondblclick=async()=>{if(it.bad){say(tr.title,true);W.__rHold={at:here,t:Date.now()+6000};return}if(it.dir){pn.remote=Object.assign({},pn.remote,{path:pn.remote.path+'/'+it.name});pn.sel=new Set();draw()}else{if(PICK){say(XREACH_PICK,true);return}if(window.emuOpenReal&&/\.(nes|sfc|smc|nds|z64|n64|v64|gdi|cdi|chd|md|gen|smd|cue|pbp)$/i.test(it.name)){emuOpenReal(pn.remote.path+'/'+it.name);return}if(pn.remote.dev=='wine'&&WINRUN.test(it.name)&&wineRunFile(pn.remote.path+'/'+it.name,it.size))return;const p=await remoteImport(pn,[pn.remote.hid?HK.as(it):it],1);p[0]&&openPath(p[0])}};tb.appendChild(tr)});box.appendChild(t);xlCols(t,['name','date','size']);
   if(!items.length){const e=document.createElement('div');e.className='xempty';e.textContent='This folder is empty.';box.appendChild(e)}
   const cur=()=>rCur(pn);
   bar.querySelector('.rup').onclick=()=>{if(HK.up(pn)||pn.remote.path==pn.remote.root)return;pn.remote.path=pn.remote.path.replace(/\/[^/]+$/,'');draw()};
   if(pn.remote.ro)['.rpu','.rmk','.rdl','.rxc','.rej'].forEach(c=>{const x=bar.querySelector(c);if(x)x.style.display='none'});   /* an app's folder: to look at only */
   /* (1.6.4 Part 20, track DP: a drive opened read only says why above its files, and can still be copied from and closed; a drive
      inside this computer is closed, not removed) */
   if(pn.remote.why){bar.after(typeof drvBanner=='function'?drvBanner(pn.remote.why):document.createTextNode(pn.remote.why));['.rxc','.rej'].forEach(c=>{const x=bar.querySelector(c);if(x)x.style.display=''})}
   if(pn.remote.all||pn.remote.dev=='wine'){bar.querySelector('.rej').style.display='none';if(pn.remote.all&&typeof disk165Bar==='function')disk165Bar(pn,bar)}   /* (1.6.5) not a drive to take out */
   if(pn.remote.hid)HK.bar(pn,box,bar);
   if(pn.remote.internal)bar.querySelector('.rej').textContent='⏏ Close';
   bar.querySelector('.rim').onclick=()=>remoteImport(pn,cur());bar.querySelector('.rxc').onclick=()=>{if(typeof driveCopyDlg=='function')driveCopyDlg(pn.remote,cur())};   /* (1.6.0: drivecopy60.js) */bar.querySelector('.rpu').onclick=()=>remoteUpload(pn);bar.querySelector('.rmk').onclick=()=>remoteMkdir(pn);
   bar.querySelector('.rdl').onclick=()=>rDelete(pn);
   bar.querySelector('.rej').onclick=async()=>{try{await rdPost('umount?dev='+pn.remote.dev);pn.msg=pn.remote.internal?'“'+pn.remote.label+'” is closed.':'You can now remove the drive.';go(pn,homePath())}catch(e){say(e.message,true)}};
   if(pn.remote.share&&window.xNetRemoteBar)xNetRemoteBar(pn,bar,W.xNetApi);
   if(pn.remote.cloud&&typeof clBar=='function')clBar(pn,bar,box,{say:(t,bad)=>{say(t,bad);W.__rHold={at:here,t:Date.now()+6000}}});   /* 1.6.4 (Part 20, item 8): a cloud's Close (cloud64.js) */
   if(pn.remote.phone&&typeof phBar=='function')phBar(pn,bar,box,{say:(t,bad)=>{say(t,bad);W.__rHold={at:here,t:Date.now()+6000}}});   /* 1.6.4 (Part 20, item 6): a phone's Close, its top, why it is empty (phone64.js) */   /* 1.6.2 (Part 35): a share's Disconnect */
   /* the list itself: a click on an empty spot clears the selection; dropped on (not on a folder): into this folder */
   box.onclick=e=>{if(box.__mq)return;if(!e.target.closest('tr[data-k],.xrb,thead')){pn.sel=new Set();rMark(pn,box)}};
   box.oncontextmenu=e=>{if(e.target.closest('tr[data-k]')||e.target.closest('.xrb'))return;e.preventDefault();pn.sel=new Set();rMark(pn,box);rCtx(e.clientX,e.clientY,false)};
   box.ondragover=e=>{e.preventDefault();if(ro||!xDragOk(e)){try{e.dataTransfer.dropEffect='none'}catch(x){}return}xDropFx(e);if(!e.target.closest('[data-dir]'))box.classList.add('xdt')};
   box.ondragleave=e=>{if(!box.contains(e.relatedTarget))box.classList.remove('xdt')};
   box.ondrop=e=>{e.preventDefault();box.classList.remove('xdt');if(ro){FC.drag=FC.dragR=null;return say(pn.remote.label+' is read-only: nothing can be put there.',true)}
    if(e.dataTransfer.files&&e.dataTransfer.files.length&&!FC.drag&&!FC.dragR)return remoteUploadFiles(pn,[...e.dataTransfer.files]);rDrop(e,{s:'R',path:here,remote:pn.remote},pn)};
   box.onkeydown=e=>rKeys(e,pn);box.__menuAt=()=>taMenuAt(pn,box);XK.sync(pn);pn.rBad=null;XB.sync();
   if(pn.msg){say(pn.msg,pn.msgBad);pn.msg=null;W.__rHold={at:here,t:Date.now()+6000}}else if(!(W.__rHold&&W.__rHold.at==here&&Date.now()<W.__rHold.t))rStat(pn)}catch(e){   /* (a line just said is kept a moment: the folder read again meanwhile, a live update's, does not overwrite it) */pn.rBad=pn.remote&&pn.remote.path;XB.sync();box.replaceChildren();const d=document.createElement('div');d.className='xempty';d.textContent='Could not read the drive: '+e.message;box.appendChild(d)}}
 /* 1.6.1: a drive's pane, as C:'s: its selection, menu, keys, Delete, Properties */
 const rInfo=r=>({dev:r.dev,root:r.root,path:r.path,label:r.label,ro:!!r.ro&&!r.hid,hid:r.hid});
 const rCur=pn=>(pn.rItems||[]).filter(i=>pn.sel.has('R:'+i.name)&&!i.bad);
 const rStat=pn=>say(xlLine({n:(pn.rItems||[]).length,on:pn.remote.label,sel:pn.sel.size,v:xlRemote(pn)}));
 function rMark(pn,box){(box||panesEl.children[T().panes.indexOf(pn)]||panesEl).querySelectorAll('tr[data-k]').forEach(x=>XK.state(pn,x,x.dataset.k));rStat(pn);XB.sync()}
 const rHere=pn=>({s:'R',path:pn.remote.path,remote:pn.remote});
 const xcx=(extra)=>Object.assign({say,needWrite,W,undo:o=>undo.push(o),back:()=>XK.back(),result:res=>{tabs.forEach(t=>t.panes.forEach(p=>{if(p.remote&&res.msg){p.msg=res.msg;p.msgBad=!res.ok}}))}},extra||{});
 /* what came from a drive (rr: {r: the place, items}) into dest (C: or a drive) */
 async function xferR(rr,dest,mode){
  /* (hidden files' own, hid165.js: what was selected with them first onto a drive, after their question within the home) */
  const t=(rr.tree||[]).filter(p=>node(p)!=null&&!(dest.s=='C'&&(pkey(p)==pkey(dest.p)||pkey(p.slice(0,-1))==pkey(dest.p))));if(t.length&&dest.s!='C')await xferCR(t,dest,'copy');
  const srcs=rr.items.map(i=>({s:'R',base:rr.r.path,name:i.name,dir:!!i.dir,size:i.size||0,mtime:i.mtime||0,to:i.to}));
  return xfRun(srcs,dest,mode,xcx({srcR:rr.r,fromLabel:rr.r.label||rr.r.path})).then(async r=>{P().sel=new Set();if(t.length&&dest.s=='C'&&!r.stopped)await xfer(t,dest.p,mode);return r})}
 /* C: items onto a drive */
 function xferCR(paths,dest,mode){const srcs=paths.filter(p=>node(p)!=null).map(p=>({s:'C',p}));if(!srcs.length)return say('The clipboard is empty.',true);
  return xfRun(srcs,dest,mode,xcx({fromLabel:pName(paths[0].slice(0,-1),'C:'),label:dest.remote&&dest.path==dest.remote.root?dest.remote.label:undefined}))}
 function rDrop(e,dest,pn){const rr=FC.dragR,it=FC.drag;FC.drag=null;FC.dragR=null;
  if(rr&&rr.items&&rr.items.length)return xferR(rr,dest,xMode(e,rr));if(it&&it.length)return xferCR(it,dest,xCopy(e)?'copy':'cut')}
 function rCtx(x,y,onItem){if(onItem&&HK.ctx(x,y))return;const pn=P(),c=rCur(pn),one=c.length==1?c[0]:null,ro=!!pn.remote.ro,clip=!!(FC.op&&((FC.r&&FC.r.items.length)||(FC.items&&FC.items.length)));
  const items=onItem?[['Open',()=>{const tr=panesEl.querySelector(`tr[data-k="${CSS.escape('R:'+one.name)}"]`);tr&&tr.ondblclick()},!!one,{icon:'↗',key:'Enter'}],one?taRow(pn,one):null,'-',
    ['Cut',doCut,!ro&&c.length>0,{key:'Ctrl+X'}],['Copy',doCopy,c.length>0,{key:'Ctrl+C'}],['Paste',doPaste,!ro&&clip,{key:'Ctrl+V'}],'-',['Delete',()=>rDelete(pn),!ro&&c.length>0,{key:'Del'}],'-',
    ['Copy into Rudolf OS',()=>remoteImport(pn,c),c.length>0,{icon:'⬇'}],ro?null:['Copy to another drive…',()=>{if(typeof driveCopyDlg=='function')driveCopyDlg(pn.remote,c)},c.length>0,{icon:'📋'}],
    typeof btfSendItem=='function'?btfSendItem(c.filter(i=>!i.dir).map(i=>({path:pn.remote.path.replace(/\/$/,'')+'/'+i.name})),c.length):null,'-',['Properties',()=>rProps(pn,one),!!one,{key:'Alt+Enter'}]]
   :[['Paste',doPaste,!ro&&clip,{key:'Ctrl+V'}],['New folder',()=>remoteMkdir(pn),!ro],taRow(pn),'-',['Refresh',()=>{XS.stale();draw()},true,{key:'F5'}],xlcItem(),['Properties',()=>rProps(pn,null),true]];
  cmenu(x,y,items,{title:onItem?(c.length>1?c.length+' items':(one||{}).name||''):pn.remote.label})}
 function rKeys(e,pn){if(e.target.tagName=='INPUT')return;if(XK.keys(e,pn)){e.preventDefault();return}const k=e.key,cm=e.ctrlKey||e.metaKey,items=(pn.rItems||[]).filter(i=>!i.bad);
  if(cm&&k.toLowerCase()=='a'){pn.sel=new Set(items.map(i=>'R:'+i.name));rMark(pn)}else if(cm&&k.toLowerCase()=='c')doCopy();else if(cm&&k.toLowerCase()=='x')doCut();else if(cm&&k.toLowerCase()=='v')doPaste();else if(cm&&k.toLowerCase()=='z')doUndo();   /* (1.6.4 Part 20, item 5: a Move to the Trash undone here too) */
  else if(k=='Delete')rDelete(pn);else if(k=='F2'&&pn.remote.hid)doRename();else if(k=='F5'){XS.stale();draw()}else if(k=='Enter'&&e.altKey){const c=rCur(pn);c.length==1&&rProps(pn,c[0])}else if(k=='Enter'){const c=rCur(pn);if(c.length==1){const tr=panesEl.querySelector(`tr[data-k="${CSS.escape('R:'+c[0].name)}"]`);tr&&tr.ondblclick()}}
  else if(k=='Backspace'){q('.up').click()}
  else return;e.preventDefault()}
 /* Delete on a drive (1.6.4 Part 20, item 5): to its Trash, or the home's, as rudolfd says (trash64.js), with Undo; where there is none (a
    network share, a phone, Guest...) Delete is final: said with rudolfd's reason and asked once, then deleted, folders with everything in them */
 function rDelete(pn){if(HK.run('trash'))return;const c=rCur(pn);if(!c.length)return say('Select files on the drive first.',true);if(pn.remote.ro)return say(pn.remote.label+' is read-only.',true);
  const what=c.length==1?'“'+esc2(c[0].name)+'”':c.length+' items',R=pn.remote,here=R.path;
  if(typeof trdAsk!='function')return rDeleteFinal(pn,c,'Files on a drive do not go to the Trash.');
  const tell=t=>{say(t,true);W.__rHold={at:here,t:Date.now()+6000}};   /* (kept a moment: a redraw then does not overwrite it) */
  trdAsk(here.replace(/\/$/,'')+'/'+c[0].name).then(a=>{if(pn.remote!==R)return;if(a.err)return tell(a.err);if(a.ro)return tell(a.why);if(!a.trash)return rDeleteFinal(pn,c,a.why);
   dlg(`Move ${what} to the Trash?<br><small>You can restore it from the Trash, or press Undo.</small>`,[['Cancel'],['Move to Trash',async()=>{
    const r=await trdPut(here,c);if(r.ents.length)undo.push({t:'rtrash',ents:r.ents});pn.sel=new Set();
    const n=r.ents.length;pn.msg=r.bad.length?'Not moved to the Trash: '+r.bad.join('; '):`Moved ${n} item${n==1?'':'s'} to the Trash.`;pn.msgBad=!!r.bad.length;if(!n&&!r.bad.length)pn.msg=null;if(n)sfx('notify');xfChanged();
    if(r.final.length)rDeleteFinal(pn,r.final,r.why)},1]])})}
 function rDeleteFinal(pn,c,why){
  dlg(`Delete ${c.length==1?'“'+esc2(c[0].name)+'”':c.length+' items'} from ${esc2(pn.remote.label)} for good?<br><small>${esc2(why)} This cannot be undone.</small>`,[['Cancel'],['Delete for good',async()=>{
   const j=xfJob('delete',c.length,{route:pn.remote.label});const bad=[];let n=0;j.N=c.length;
   for(const i of c){if(j.cancel)break;j.set(i.name,n++);try{await xfRDeleteTree(pn.remote.path+'/'+i.name,!!i.dir)}catch(e){bad.push(i.name+': '+e.message)}}
   const msg=bad.length?'Not deleted: '+bad.join('; '):`Deleted ${n} item${n==1?'':'s'} from ${pn.remote.label}.`;j.finish(!bad.length,msg,bad);pn.sel=new Set();pn.msg=msg;pn.msgBad=!!bad.length;xfChanged()},1]])}
 async function rProps(pn,it){const W=win('Properties','ℹ️',RD?460:380,RD?440:300);W.body.style.cssText='padding:14px;font-size:13px;overflow:auto';const p=it?pn.remote.path+'/'+it.name:pn.remote.path;
  W.body.innerHTML=ttUi`<div style='display:flex;gap:12px;align-items:center'><div class='pi' style='font-size:40px'></div><div><b class='pn'></b><div style='color:#6b7280' class='pt'></div></div></div><table class='ptab'></table><div style='margin-top:10px;text-align:right'><button>Close</button></div>`;
  W.body.querySelector('.pi').textContent=!it||it.dir?'📁':fIcon(it.name,'');W.body.querySelector('.pn').textContent=it?it.name:(pn.remote.path.split('/').pop()||pn.remote.label);W.body.querySelector('.pt').textContent=!it||it.dir?'Folder':fType(it.name.toUpperCase(),'');
  W.body.querySelector('button').onclick=()=>W.close();const t=W.body.querySelector('.ptab');
  if(RD&&!pn.remote.hid)permTabs(W,{path:p,name:it?it.name:p.split('/').pop()||pn.remote.label,dir:!it||!!it.dir,grant:pn.remote.grant});   /* (1.6.4 Part 20, item 3: fsperm64.js) */
  const row=(a,b)=>{const r=t.insertRow();r.insertCell().textContent=a;const c=r.insertCell();c.textContent=b;return c};
  row('Location',it?pn.remote.path:xfRParent(pn.remote.path));if(it&&it.to)row(T_('Leads to'),hidLead(it));row('On',pn.remote.label);const sz=row('Size',it&&!it.dir?fmtB(it.size):'Counting…');if(it&&it.mtime)row('Modified',new Date(it.mtime).toLocaleString());row('Access',pn.remote.ro&&!pn.remote.hid?'Read only':'You can read and change it');
  if(!it||it.dir){try{const tr=await rd('fs/tree?path='+encodeURIComponent(p),{method:'POST'});const f=(tr.items||[]).filter(x=>!x.dir),d=(tr.items||[]).length-f.length;sz.textContent=(tr.items||[]).length>=20000?'More than '+fmtB(f.reduce((a,x)=>a+(x.size||0),0)):`${fmtB(f.reduce((a,x)=>a+(x.size||0),0))} in ${f.length} files and ${d} folders`}catch(e){sz.textContent='—'}}}
 /* copy from a drive into Downloads: files, and (1.2.7) folders with everything in them (rudolfd's fs/tree). The whole
    copy is counted first: more than 5,000 files, or more than fits in this browser's storage, is refused before
    anything is copied; files over 256 MB are left out and listed; Cancel keeps what was copied so far.
    1.6.1: done by xfRun (xfer61.js), with the progress window; the status line keeps its line and its Cancel. */
 async function remoteImport(pn,list,open){if(!list||!list.length){say('Select files on the drive first.',true);return[]}const DP=downloadsPath();
  const cx=document.createElement('button');cx.textContent='Cancel';cx.className='rcx';let job=null;cx.onclick=()=>{if(job){job.cancel=true;try{job.ac.abort()}catch(e){}}};
  if(list.length>1||list.some(i=>i.dir))stat.after(cx);
  const srcs=list.map(i=>({s:'R',base:pn.remote.path,name:i.name,dir:!!i.dir,size:i.size||0,mtime:i.mtime||0,as:i.as,to:pn.remote.hid&&i.to?hidTo(i):undefined}));
  try{const r=await xfRun(srcs,{s:'C',p:DP},'copy',xcx({open,srcR:rInfo(pn.remote),fromLabel:pn.remote.label,label:DP.length>1?'Downloads':DP[0],onJob:j=>{job=j}}));return r.out}
  finally{cx.remove()}}
 /* 1.6.1: Paste (and "Copy Rudolf OS clipboard here") on a drive: what was cut or copied, in C: or on a drive, folders too */
 async function remoteUpload(pn){fcTake();if(pn.remote.hid&&FC.op=='cut'&&FC.r&&FC.r.r&&FC.r.r.hid&&FC.r.items.length)return xferR(FC.r,rHere(pn),'cut');if(pn.remote.ro)return say(pn.remote.label+' is read-only: nothing can be put there.',true);
  if(FC.op&&FC.r&&FC.r.items.length)return xferR(FC.r,rHere(pn),FC.op);if(!FC.items.length)return say('Copy files in Rudolf OS first, then paste them here.',true);
  return xferCR(FC.items,rHere(pn),FC.op=='cut'?'cut':'copy')}
 /* (1.6.5 Part 18, item 7: a transfer as any other: what is there already is asked about (fs/write went over it), the progress window, in pieces) */
 function remoteUploadFiles(pn,fl){return xfRun(fl.map(f=>({s:'F',file:f,name:f.name})),rHere(pn),'copy',xcx())}
 async function remoteMkdir(pn){const n='New folder '+new Date().toLocaleTimeString().replace(/:/g,'.');try{await rdPost('fs/mkdir?path='+encodeURIComponent(pn.remote.path+'/'+n));draw()}catch(e){say(e.message,true)}}
 /* ---- folders on this device (File System Access API) ---- */
 async function hostImport(){const pn=P();if(pn.special||pn.remote||!await needWrite(pn.path))return;try{const h=await showDirectoryPicker();const dest=node(pn.path);const kc=caseKept(pn.path),nm=uniq(dest,nameCut(kc?h.name:h.name.toUpperCase(),dest));dest[nm]={};let n=0;
   const walk=async(dh,d)=>{for await(const [name,e] of dh.entries()){const N=nameCut((kc?name:name.toUpperCase()).replace(/[\\:*?"<>|]/g,'_'),d);if(e.kind=='directory'){d[N]={};await walk(e,d[N])}else{const f=await e.getFile();if(f.size>64*1048576)continue;const E=ext(N);d[N]=TEXTE.test(E)&&E!='SVG'&&await xNotBin(f)?await f.text():await blobToDataURL(f);n++}}};
   say('Importing…');await walk(h,dest[nm]);fsSave();EXPL.forEach(f=>f());say(`Imported ${n} file(s) into ${nm}.`)}catch(e){if(e.name!='AbortError')say(window.showDirectoryPicker&&showDirectoryPicker.rf&&e.message||'Folder access is not allowed here.',true)}}   /* (1.6.4: picker26.js's stand-in says why) */
 async function hostExport(){if(HK.run('export'))return;const s=selPaths();if(!s.length)return say('Select what to export first.',true);try{const h=await showDirectoryPicker({mode:'readwrite'});let n=0;const there=await xbNames(h);   /* (1.6.5 Part 18, item 3: never over what is there, which was gone without a word; the names as they are) */
   const put=async(dh,p,v,s)=>{const as=xbFree(s,isDir(v)||caseKept(p.slice(0,-1))?pName(p):p.at(-1).toLowerCase(),isDir(v));if(isDir(v)){const sub=await dh.getDirectoryHandle(as,{create:true}),in_=new Set();for(const k in v)await put(sub,[...p,k],v[k],in_)}else{const fh=await dh.getFileHandle(as,{create:true});const w=await fh.createWritable();await w.write(dataToBlob(v));await w.close();n++}};
   for(const p of s){if(typeof hdAll=='function'&&!await hdAll(p))throw new Error(p.at(-1)+' could not be read from the disk');await put(h,p,node(p),there)}say(xlT('Copied to “{a}”: {n}',{a:h.name,n}))}catch(e){if(e.name!='AbortError')say(window.showDirectoryPicker&&showDirectoryPicker.rf&&e.message||'Folder access is not allowed here.',true)}}   /* (1.6.4: picker26.js's stand-in says why) */
 /* ---- wiring ---- */
 q('.bk').onclick=()=>{const pn=P();if(!pn.back.length)return;const b=pn.back.pop();pn.fwd.push(pn.remote?{remote:pn.remote}:pn.special?{special:pn.special}:pn.path);if(b.remote){pn.remote=b.remote;pn.special=null}else if(b.special){pn.special=b.special;pn.remote=null}else{pn.path=b;pn.remote=null;pn.special=null}pn.sel=new Set();draw()};
 q('.fw').onclick=()=>{const pn=P();if(!pn.fwd.length)return;const f=pn.fwd.pop();pn.back.push(pn.remote?{remote:pn.remote}:pn.special?{special:pn.special}:pn.path);if(f.remote){pn.remote=f.remote}else if(f.special){pn.special=f.special}else{pn.path=f;pn.remote=null;pn.special=null}pn.sel=new Set();draw()};
 q('.up').onclick=()=>{const pn=P();if(HK.up(pn))return;if(pn.remote){if(pn.remote.path!=pn.remote.root){pn.remote.path=pn.remote.path.replace(/\/[^/]+$/,'');draw()}return}if(pn.special){go(pn,pn.path);return}const u=pUp(pn.path);if(pkey(u)!=pkey(pn.path))go(pn,u)};
 q('.nf').onclick=()=>create(1);q('.nt').onclick=()=>create(0);q('.cu').onclick=doCut;q('.cp').onclick=doCopy;q('.ps').onclick=doPaste;q('.rn').onclick=doRename;q('.dl').onclick=doDelete;q('.un').onclick=doUndo;q('.zp').onclick=doZip;q('.ul').onclick=()=>q('.fi').click();q('.dn').onclick=doDown;
 q('.so').onchange=e=>{const pn=P(),k=e.target.value;sortTo(pn,k,k=='date'||k=='size'?-1:1)};q('.sod').onclick=()=>{const pn=P();sortTo(pn,pn.sk,-pn.sd)};
 q('.vw').onchange=e=>{P().view=e.target.value;S.xview=e.target.value;draw()};q('.pv').onclick=()=>{preview=!preview;S.xprev=preview;draw()};q('.spl').onclick=toggleSplit;
 ad.onkeydown=e=>{if(e.key=='Enter'){const v=ad.value.trim();XP.went();
  /* 1.5.6: a folder of this computer typed as an address (as an app's Properties shows it), when Rudolf OS can show it */
  if(window.xNetAddr&&xNetAddr(v,W.xNetApi))return;   /* 1.6.2 (Part 35): \\server\share, smb://server/share */
  if(RD&&v.startsWith('/')){const pth=v.replace(/\/+$/,'')||'/';openRemote(P(),{dev:'path',root:pth,path:pth,label:pth.split('/').pop()||'/',ro:!/^\/media\//.test(pth)});return}
  if(HK.addr(v))return;
  const p=resolve(v||(CHOME?'Home':'C:\\'),fsTop());if(!go(P(),p)){ad.value=pShow(P().path);XP.stay()}}};
 let srT=0;q('.sr').oninput=e=>{clearTimeout(srT);P().filt=e.target.value;   /* (1.6.4: kept at once, only the drawing waits: a redraw meanwhile, a drive plugged in, wiped what was typed) */
  srT=setTimeout(()=>{draw();q('.sr').focus()},200)};q('.deep').onchange=e=>{P().deep=e.target.checked;draw()};q('.dty').onchange=e=>{P().dtype=e.target.value;draw()};q('.dmo').onchange=e=>{P().dmod=e.target.value;draw()};
 EXPL.add(drawX);W.refresh=draw;W.openRemote=r=>openRemote(P(),r);
 W.__ph={tabs:()=>tabs,draw,home:()=>USER?homePath():['C:']};   /* (1.6.4 Part 20, item 6: a phone closed or gone takes its panes home, phone64.js) */
 if(window.fwWindow)fwWindow(W,{tabs:()=>tabs,ti:()=>ti,panes:()=>panesEl,draw,home:()=>USER?homePath():['C:']});   /* (1.6.4 Part 20, item 4: live updates, fswatch64.js) */
 /* (1.6.3 Part 16: Format… closes this window first when a drive it shows is formatted: a file open here would refuse the format) */
 (window.XFDEV||(window.XFDEV=new Map())).set(W,dev=>tabs.some(t=>t.panes.some(p=>p.remote&&(p.remote.dev==dev||(typeof stkDisk=='function'&&stkDisk(p.remote.dev)==dev)))));
 W.xNetApi={openRemote:(r,m)=>{const pn=P();if(m){pn.msg=m.t;pn.msgBad=!!m.bad}openRemote(pn,r)},network:()=>{const pn=P();pn.back.push(pn.remote?{remote:pn.remote}:pn.special?{special:pn.special}:pn.path);pn.fwd=[];pn.special='network';pn.remote=null;pn.sel=new Set();draw()},say,redraw:()=>draw(),side:()=>drawSide(),home:()=>go(P(),USER?homePath():['C:'])};   /* 1.6.2 (Part 35) */   /* 1.5.6: an app's folder from its Properties */const onDrive=e=>{const v=e.detail||{};if(v.a!='add')tabs.forEach(t=>t.panes.forEach(pn=>{if(pn.remote&&pn.remote.dev==v.dev){pn.remote=null;pn.path=USER?homePath():['C:'];
   if(v.a=='remove'&&v.internal)pn.msg='“'+(v.label||v.dev)+'” was closed (a sign-out or another sign-in): it opens again after an administrator’s password.'}}));draw()};   /* (1.6.4 Part 20, track DP: devplug's "remove" for a drive inside this computer, said in its panes) */
 addEventListener('rudolf-drive',onDrive);
 W.onclose=()=>{EXPL.delete(drawX);if(window.fwKick)setTimeout(()=>fwKick(),0);if(window.XFDEV)window.XFDEV.delete(W);removeEventListener('rudolf-drive',onDrive);if(W.__xpk&&!W.__xpk.done){W.__xpk.done=true;W.__xpk.res&&W.__xpk.res(null)}};
 /* (1.6.3 Part 22: the chooser's bar, and what it needs of this window. Its own answers: choose, cancel, New folder, look) */
 if(PICK){W.__pick={go,pn:P,draw,create,selPaths,markSel,props:p=>fileProps(p),rows:()=>rowsFor(P())};
  if(typeof xpickMount=='function')xpickMount(W,PICK)}
 W.openPath=p=>{go(P(),p)};W.curPath=()=>P().path.slice();
 draw();setTimeout(()=>{const c=panesEl.querySelector('.xc');c&&c.focus()},30);return W}
/* (1.6.3 Part 16: the File Explorer windows showing a drive, closed before it is formatted: a file open on it would refuse the format) */
window.xfCloseDev=dev=>{let n=0;const m=window.XFDEV;if(!m)return 0;for(const [W,has] of [...m]){try{if(has(dev)){W.close();n++}}catch(e){}}return n};
