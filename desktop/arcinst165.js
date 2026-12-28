/* 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 12; 1.6.3 Part 26, item 4): install from the archive.
   An archive that holds an installer (a .RAPP, .DEB, .EXE or .MSI installer, .AppImage, .bin, .run, .APK, .flatpakref) showed it as one
   file among the others: to install it, the person had to find it in the list, extract it, find it again in File Explorer and open it.
   Now both of Archive Manager's windows (the page's: apps25a.js archiveApp; the disk's: dlzip61.js dlZipWin) name what installs above the
   list, with Install…, which hands the file to what already exists, with the prompts it has there:
   - a .RAPP is read from the archive (at most 8 MB) and given to rappInstall, which checks it and asks for an administrator; nothing is
     written. When that app is installed already, the bar names it as an update of it (with both versions), or as the same version;
   - any other kind is extracted alone (the window's own Extract selected: the page's arcPlace, or rudolfd's dl/unzip with that one name,
     checked by the antivirus as every extraction is) into a folder named after the archive, beside it, then opened with the installation
     wizard (install56.js installWizard: its own description, its questions, its administrator prompt). A file the antivirus kept back,
     or one an extraction did not put in place, is never opened.
   - an install.sh, or a Linux program's launcher (a .desktop file), is named but not run: Rudolf OS has no way yet to run an install
     script by itself (rudolfd runs .bin and .run files only); the bar says to extract it and run it in Linux's Terminal.
   A Windows program that is not an installer by its name (setup, install, …) is not named, unless it is the archive's only one: a
   program's archive holds many .exe files that are not installers.
   Names in an archive are untrusted text: a name is drawn only with textContent (arcShown), and goes to rudolfd only as Extract selected
   sends it (one line of a request's body, checked there). Nothing here writes a file but through those two extractions. */
window.__arcinst165=1;
const ARCI_SHOW=4,ARCI_MAX=8*1048576;
const ARCI_KIND={RAPP:'An app for Rudolf OS',DEB:'A package for Linux (Debian)',EXE:'A Windows installer',MSI:'A Windows installer package',
 APPIMAGE:'A Linux program (AppImage)',BIN:'A Linux program or installer',RUN:'A Linux program or installer',APK:'An Android app',FLATPAKREF:'A link to a Linux app on Flathub'};
const arciBase=n=>String(n).split('/').filter(Boolean).pop()||'';
/* the installers among an archive's entries ({name, size, dir}), shallowest first: [{x, name, base, k, label, run}] (run false: named only) */
function arcInstFind(items,can){const out=[],exes=(items||[]).filter(x=>x&&!x.dir&&ext(arciBase(x.name))=='EXE');
 for(const x of items||[]){if(!x||x.dir)continue;const b=arciBase(x.name),E=ext(b);if(!b)continue;let k=null,label='',run=true;
  if(E=='EXE'){const inst=typeof WZ_INSTALLER!='undefined'&&WZ_INSTALLER.test(b);if(!inst&&exes.length!=1)continue;k=E;label=inst?ARCI_KIND.EXE:'A Windows program'}
  else if(ARCI_KIND[E]){k=E;label=ARCI_KIND[E]}
  else if(/^install\.sh$/i.test(b)){k='SH';label='An install script for Linux';run=false}
  else if(E=='DESKTOP'){k='DESKTOP';label="A Linux program's launcher";run=false}
  if(!k)continue;if(run&&can&&!can(x))run=false;
  out.push({x,name:String(x.name),base:b,k,label,run})}
 const depth=s=>s.name.split('/').filter(Boolean).length;
 return out.sort((a,b)=>depth(a)-depth(b)||(a.name<b.name?-1:a.name>b.name?1:0))}
/* a .RAPP's package, read from its bytes: the object rappInstall takes, or an Error */
function arciRapp(bytes){try{const o=JSON.parse(new TextDecoder().decode(bytes));return typeof rappValidate=='function'?rappValidate(o):o}catch(e){return e instanceof Error?e:new Error(String(e))}}
/* the one file an extraction of one file put under at (a page path): its path, or null */
function arciLeaf(at){const v=node(at);if(v==null)return null;if(!isDir(v))return at;const found=[];
 (function w(o,p){for(const[k,c]of Object.entries(o)){if(found.length>1)return;if(isDir(c))w(c,[...p,k]);else found.push([...p,k])}})(v,at);return found.length==1?found[0]:null}
/* a file extracted on the disk outside the page's files (rudolfd's dest): the wizard is told its name there (install56.js wzDiskPath) */
const ARCI_DISK=new Map(),arciKey=p=>p.join('\u0000');
if(typeof wzDiskPath=='function'){const _wd=wzDiskPath;wzDiskPath=function(path){const f=Array.isArray(path)&&ARCI_DISK.get(arciKey(path));return f||_wd.apply(this,arguments)}}
/* the bar above the list. o.get(x, len): the first len bytes of an entry (a Uint8Array); o.extract(x): the page path of the one file
   extracted, {disk, path} for one extracted on the disk outside the page's files, or a sentence saying why not */
function arcInstBar(W,list,items,o){let bar=W.body.querySelector('.arcinst');if(bar)bar.remove();
 const L=arcInstFind(items,o.can);if(!L.length)return null;
 bar=document.createElement('div');bar.className='arcinst';bar.setAttribute('role','region');bar.setAttribute('aria-label','Installers in this archive');
 bar.style.cssText='padding:6px 8px;border-bottom:1px solid var(--bd,#d1d5db);background:var(--wbg2,#f3f6fb);display:flex;flex-direction:column;gap:4px';
 const say=document.createElement('div');say.className='arcinsts';say.style.cssText='font-size:12px;color:#6b7280';say.setAttribute('aria-live','polite');
 const head=document.createElement('b');head.className='arcinsth';head.textContent=L.length==1?'This archive holds an installer:':'This archive holds installers:';bar.appendChild(head);
 L.slice(0,ARCI_SHOW).forEach(s=>{const r=document.createElement('div');r.className='arcinsr';r.dataset.path=s.name;r.style.cssText='display:flex;align-items:center;gap:8px';
  r.innerHTML=ttUi`<span class='arcinsn' style='flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'></span><span class='arcinsk' style='color:#6b7280;font-size:12px'></span>`;
  r.querySelector('.arcinsn').textContent='📦 '+arcShown(s.name);r.querySelector('.arcinsn').title=arcShown(s.name);r.querySelector('.arcinsk').textContent=s.label;
  if(s.run){const b=document.createElement('button');b.className='arcinsb';b.textContent='Install…';b.onclick=()=>arcInstGo(s,o,say,b);r.appendChild(b)}
  else{const n=document.createElement('span');n.className='arcinsno';n.style.cssText='font-size:12px';
   n.textContent=s.k=='SH'||s.k=='DESKTOP'?'Extract it, then run it in Linux’s Terminal: Rudolf OS does not run install scripts by itself.':'Its name cannot be sent to be extracted.';r.appendChild(n)}
  bar.appendChild(r);
  if(s.k=='RAPP'&&s.run)arciRappSay(s,o,r)});
 if(L.length>ARCI_SHOW){const m=document.createElement('div');m.className='arcinsm';m.style.cssText='font-size:12px;color:#6b7280';m.textContent=`and ${(L.length-ARCI_SHOW).toLocaleString()} more: tick them in the list to extract them.`;bar.appendChild(m)}
 bar.appendChild(say);list.parentNode.insertBefore(bar,list);return bar}
/* a .RAPP's row: an update of an app already installed is named as one */
async function arciRappSay(s,o,r){const k=r.querySelector('.arcinsk');if((+s.x.size||0)>ARCI_MAX)return;let b;try{b=await o.get(s.x,ARCI_MAX)}catch(e){return}
 const a=arciRapp(b);if(a instanceof Error){k.textContent='Not an app package: '+a.message;const bt=r.querySelector('.arcinsb');if(bt)bt.disabled=true;return}
 const was=typeof rappList=='function'&&rappList()[a.id];
 k.textContent=was?(String(was.version||'')===String(a.version||'')?`${a.name}, installed already (the same version${a.version?' '+a.version:''})`:`An update of ${a.name} (installed: ${was.version||'no version'}; this one: ${a.version||'no version'})`):`${a.name}${a.version?' '+a.version:''}, an app for Rudolf OS`;
 s.app=a;s.update=!!was}
async function arcInstGo(s,o,say,b){if(b.disabled)return;b.disabled=true;say.textContent='';
 try{
  if(s.k=='RAPP'){if((+s.x.size||0)>ARCI_MAX)return say.textContent=`${arcShown(s.base)} is too large to be an app package.`;
   let a=s.app;if(!a){let bytes;try{bytes=await o.get(s.x,ARCI_MAX)}catch(e){return say.textContent=(e&&e.message)||'It could not be read from the archive.'}a=arciRapp(bytes)}
   if(a instanceof Error)return say.textContent=arcShown(s.base)+' is not an app package: '+a.message;
   const done=typeof rappInstall=='function'&&await rappInstall(a);say.textContent=done?`${a.name} is installed: it is in the Start menu.`:`${a.name} was not installed.`;return}
  say.textContent=`Extracting ${arcShown(s.base)}…`;
  const r=await o.extract(s.x);
  if(typeof r=='string'||!r)return say.textContent=r||`${arcShown(s.base)} was not extracted, so it cannot be installed.`;
  let path=r;
  if(!Array.isArray(r)&&!r.disk)return say.textContent=`${arcShown(s.base)} is too large to extract in this window: Archive Manager has opened the archive on the disk, where Install… works too.`;
  if(r.disk){path=r.path;ARCI_DISK.set(arciKey(path),r.disk)}
  else{path=Array.isArray(r)?arciLeaf(r):null;if(!path)return say.textContent=`${arcShown(s.base)} was not put in place (the antivirus may have kept it back), so it is not installed.`;
   if(typeof hdOn=='function'&&hdOn()&&typeof hdSync=='function'){try{await hdSync()}catch(e){}}}   /* (on the disk before the wizard asks rudolfd about it) */
  say.textContent=`${arcShown(s.base)} is extracted to ${pShow(path.slice(0,-1))}.`;
  const w=typeof installWizard=='function'?installWizard(path):null;if(!w)openPath(path);
  logEvt('sys',`Opened the installer ${arcShown(s.base)} from an archive`)}
 finally{b.disabled=false}}
/* the disk's window (dlzip61.js dlZipWin): an entry's first bytes from rudolfd (arcone165.js dlzPeek), one file extracted by Extract
   selected (dlZipExtract with its one name): into the page's files (at: the folder made) or on the disk (dest: rudolfd's folder, ok: the
   files the antivirus let through) */
function arcInstDisk(W,list,path,z,items){const parent=path.slice(0,-1);
 return arcInstBar(W,list,items,{can:x=>dlzNameOk(x.name),get:(x,n)=>dlzPeek(z,x.name,n),extract:async x=>{const r=await dlZipExtract(path,null,null,[x.name]);
  if(!r||typeof r!='object')return `${arcShown(arciBase(x.name))} was not extracted, so it cannot be installed.`;
  if(r.at)return r.at;
  const rel=(r.ok||[]).find(f=>arciBase(f)==arciBase(x.name))||(r.ok||[]).length==1&&r.ok[0];
  if(!rel)return `${arcShown(arciBase(x.name))} was not put in place (the antivirus may have kept it back), so it is not installed.`;
  const dir=String(r.dest).replace(/\/+$/,'').split('/').pop();return {disk:r.dest+rel,path:[...parent,dir,...String(rel).split('/').filter(Boolean)]}}})}
