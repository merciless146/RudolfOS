/* ===== Linux apps from Flathub (Flatpak) =====
   App Store › Linux apps lists Flathub's catalogue (rudolfd apps/catalog); apps install system-wide on
   RUDOLFDATA (apps/install) and appear in the Start menu with their own icons. Their windows get taskbar
   buttons (rudolf-display lists them; apps/show, apps/close); a click anywhere else on the taskbar
   returns to the desktop. Documents, Pictures and Downloads are kept in step with real folders in the
   home folder so apps can open and save there, and Files' "Open with" lists the apps that handle a
   file type. Apps' file dialogs, links and notifications arrive through the Rudolf portal (portal/poll)
   and are answered with Rudolf's own dialogs. */
const LX={cat:null,inst:null,instAt:0,wins:[],mode:'desktop',shown:'',icons:new Map(),seen:new Set(),syncing:null};
const lxEsc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function lxApi(path,body){const r=await fetch('/api/'+path,{method:'POST',headers:{'X-Rudolf-Token':RD.token},body});const ct=r.headers.get('content-type')||'';
 if(ct.includes('json')){const j=await r.json();if(!j.ok)throw new Error(j.error||j.message||'Request failed');return j}if(!r.ok)throw new Error('HTTP '+r.status);return r}
/* 1.5.6: a request that fails is not kept: on the Vivobook Discord's and Steam's icons became the penguin for the
   whole session, the icon having been asked for once while it could not be had (start-up, sign-in); the icon is asked
   for again 3 s, 15 s, 1 min and 5 min later while it is on the screen, and at every new drawing */
function lxIcon(id,icon){const k=id+'|'+(icon||'');if(!LX.icons.has(k))LX.icons.set(k,lxApi('apps/icon?id='+encodeURIComponent(id)+(icon?'&icon='+encodeURIComponent(icon):'')).then(r=>r.blob()).then(b=>{if(!b.size||!/^image\//.test(b.type))throw new Error('not an image');return URL.createObjectURL(b)}).catch(()=>{LX.icons.delete(k);return null}));return LX.icons.get(k)}
const LX_ICON_RETRY=[3000,15000,60000,300000];
function lxImg(el,id,icon){const go=n=>lxIcon(id,icon).then(u=>{if(!el.isConnected&&n)return;if(u){el.textContent='';const i=new Image();i.className='lxapp';i.src=u;i.alt='';el.appendChild(i);return}
 if(n<LX_ICON_RETRY.length)setTimeout(()=>{if(el.isConnected)go(n+1)},LX_ICON_RETRY[n])});go(0)}
/* 1.3.0: a job that crashed says so (rudolfd job.crashed), instead of a guess about the cause */
function jobCrashText(j){if(!j||!j.crashed)return'';const c=(j.crashes||[])[0];return`${c&&c.program?c.program:'A part of Rudolf OS'} stopped unexpectedly${c&&c.where?' (in '+c.where+')':''}. That is a bug in Rudolf OS, not a problem with this computer or its connection. Task Manager › System › Report a problem… sends the details.`}
let lxJobWait=onLine=>new Promise(res=>{let seen=0;const iv=setInterval(async()=>{let j;try{j=await rd('job')}catch(e){return}const ls=(j.log||'').split('\n');if(onLine)for(;seen<ls.length-1;seen++)onLine(ls[seen]);if(!j.running&&j.status>=0){clearInterval(iv);res(j)}},900)});
/* ---------- installed apps: Start menu, search, launching ---------- */
const LXK='bd95lx';
/* (1.6.2 Part 14, the owner's Vivobook on 2026-11-22: a native window's page asked for the list four times in its first 3 s, each a
   `flatpak list` on rudolfd's side, and its own requests waited behind them) a list being asked for is shared; force 2 (after sign-in,
   when the encrypted folder has just opened) asks anew */
async function lxInstalled(force){if(!RD)return[];if(!force&&LX.inst&&Date.now()-LX.instAt<20000)return LX.inst;
 if(LX.instP&&force!==2)return LX.instP;const p=lxInstalled0();LX.instP=p;try{return await p}finally{if(LX.instP===p)LX.instP=null}}
async function lxInstalled0(){
 try{const j=await lxApi('apps/installed');LX.inst=j.apps||[];LX.instAt=Date.now();LX.ok=1;svj(LXK,LX.inst.map(a=>({id:a.id,name:a.name,launchers:a.launchers})));lxRegister();try{deskApply()}catch(e){}lxRedraw()}
 /* 1.5.6: not to be had (the encrypted folder not open yet): the list saved last time, not an empty one */
 catch(e){if(!LX.inst){LX.inst=ld(LXK,[]);lxRegister()}}return LX.inst}
/* 1.5.6: the apps' list again once signed in: with Encrypt my data the apps are in the encrypted folder, which opens
   at sign-in, and the list asked for at start-up could not be had. Every 3 s until it comes, for at most 90 s; the
   desktop's app icons and the Start menu are then drawn again (their pictures too) */
function lxRedraw(){document.querySelectorAll('#desk > .ic[data-app^="lx:"] > b').forEach(b=>{if(b.querySelector('img'))return;const a=APPS[b.parentElement.dataset.app];if(a&&a.img)try{a.img(b)}catch(e){}})}
async function lxAfterSignIn(){LX.ok=0;for(let i=0;i<30&&!LX.ok;i++){await lxInstalled(i?true:2);if(LX.ok)break;await new Promise(r=>setTimeout(r,3000))}
 /* and Debian's apps (Wine programs such as Starport GE), also in the encrypted folder: its status asked again */
 if(typeof debApps=='function')for(let i=0;i<30;i++){DEB.st=null;DEB.appsAt=0;await debApps();if(DEB.st){lxRegister();try{deskApply()}catch(e){}lxRedraw();break}await new Promise(r=>setTimeout(r,3000))}}
(function(){const o=userLogin;userLogin=async function(){const r=await o.apply(this,arguments);if(RD)setTimeout(lxAfterSignIn,1500);return r}})();
function lxLaunchers(){const l=LX.inst||ld(LXK,[]);const out=[];l.forEach(a=>(a.launchers&&a.launchers.length?a.launchers:[{desktop:a.id,name:a.name,icon:a.id,mime:'',wmclass:'',cats:''}]).forEach(x=>out.push({...x,app:a.id})));return out}
function lxRegister(){Object.keys(APPS).filter(k=>k.startsWith('lx:')).forEach(k=>delete APPS[k]);
 /* (1.6.3) menu:false: a launcher kept out of the menus (Wine's "Windows Program Loader": Open with only) is in no Start
    menu list, search or apps list (shell25.js startSearch, apps25a.js, apps25b.js, desk54.js, a11y25.js), and the native
    desktop is told so in its catalogue (oneapp59.js) */
 lxLaunchers().forEach(x=>regApp('lx:'+x.desktop,{name:x.name,icon:'🐧',img:el=>lxImg(el,x.app,x.icon),lxUninstall:x.deb?null:()=>lxUninstall(x),lxApp:x.app,menu:x.menu!==false,kw:'linux app '+(x.comment||'')+' '+(x.cats||'').replace(/;/g,' '),open:()=>lxRun(x),re:/^\u0000/}));
 try{startMenuApps()}catch(e){}try{pinDraw()}catch(e){}lxOpeners()}
/* 1.5.6: Uninstall from the Start menu's right-click menu (a Flathub app; as the App Store's Installed list does) */
async function lxUninstall(x){const a=(LX.inst||[]).find(i=>i.id==x.app);const n=a?a.name:x.name;if(!await elevate('Uninstall '+n))return;
 try{await lxApi('apps/uninstall?id='+encodeURIComponent(x.app))}catch(e){notify(n,e.message,{kind:'error'});return}
 notify('Uninstalling '+n+'…','It goes from the Start menu when it is done.');const j=await lxJobWait();await lxInstalled(true);
 notify(n,j.status==0?n+' was uninstalled.':'Uninstalling did not finish: the App Store\'s Installed list says more.',j.status==0?{}:{kind:'error'})}
/* 1.6.3 (docs/plan-1.6.3.md Part 14, item 5; the owner, 2026-11-30): "It opens above the desktop" is said on Chromium and Lite only.
   On Native an app's window is an ordinary window beside the desktop's own, so the notice would be redundant and untrue there. */
function lxAbove(){return !(typeof RD!='undefined'&&RD&&RD.engine=='native')}
async function lxRun(x,file){if(!RD)return;try{await lxApi('apps/run?id='+encodeURIComponent(x.app)+'&desktop='+encodeURIComponent(x.desktop)+(file?'&file='+encodeURIComponent(file):''));
 if(!lxRun.told&&lxAbove()){lxRun.told=1;notify('Starting '+x.name+'…','It opens above the desktop in a moment. Click the desktop part of the taskbar (or press Super+Esc) to come back; its taskbar button brings it back.')}}catch(e){notify(x.name,e.message,{kind:'error'})}}
{const _sma=startMenuApps;startMenuApps=function(){_sma();const ul=$('#menu ul');if(!ul)return;ul.querySelectorAll('li.lxv').forEach(x=>x.remove());
 const ls=lxLaunchers().filter(x=>x.menu!==false).sort((a,b)=>a.name.localeCompare(b.name));if(!ls.length)return;const before=ul.querySelector('li[data-a=settings]')||ul.querySelector('li[data-a=run]');
 ls.forEach(x=>{const li=document.createElement('li');li.className='lxv';li.dataset.v25='lx:'+x.desktop;li.tabIndex=0;   /* 1.5.6: data-v25: its right-click menu (apps25a) */li.title=x.comment||x.name;li.innerHTML=ttUi`<span class='lxmi'>🐧</span> ${x.name}`;lxImg(li.querySelector('.lxmi'),x.app,x.icon);
  li.onclick=e=>{e.stopPropagation();$('#menu').style.display='none';lxRun(x)};li.onkeydown=e=>{if(e.key=='Enter')li.click()};ul.insertBefore(li,before)})}}
/* ---------- Open with: apps whose launcher declares the file type ---------- */
const LX_MIME={txt:'text/plain',md:'text/markdown',csv:'text/csv',htm:'text/html',html:'text/html',xml:'application/xml',json:'application/json',js:'text/javascript',py:'text/x-python',c:'text/x-csrc',h:'text/x-chdr',sh:'application/x-shellscript',
 doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',odt:'application/vnd.oasis.opendocument.text',rtf:'application/rtf',
 xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',ods:'application/vnd.oasis.opendocument.spreadsheet',
 ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',odp:'application/vnd.oasis.opendocument.presentation',pdf:'application/pdf',
 png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',bmp:'image/bmp',webp:'image/webp',svg:'image/svg+xml',tif:'image/tiff',tiff:'image/tiff',xcf:'image/x-xcf',ico:'image/vnd.microsoft.icon',
 exe:'application/x-ms-dos-executable',msi:'application/x-msi',lnk:'application/x-ms-shortcut',bat:'application/x-bat',
 mp3:'audio/mpeg',wav:'audio/x-wav',ogg:'audio/ogg',flac:'audio/flac',m4a:'audio/mp4',mp4:'video/mp4',mkv:'video/x-matroska',webm:'video/webm',avi:'video/x-msvideo',mov:'video/quicktime',zip:'application/zip'};
/* (1.4.8) other names the same file types go by in launchers */
const LX_MIME_ALIAS={'application/x-ms-dos-executable':['application/x-msdownload','application/vnd.microsoft.portable-executable','application/x-dosexec','application/x-msdos-program']};
function lxHandles(x,e){const m=LX_MIME[String(e||'').toLowerCase()];if(!m||!x.mime)return false;const ms=[m,...(LX_MIME_ALIAS[m]||[])];return x.mime.split(';').some(t=>t&&ms.some(m=>t==m||(t.endsWith('/*')&&m.startsWith(t.slice(0,-1)))))}
function lxOpeners(){if(typeof OPENERS=='undefined')return;for(let i=OPENERS.length;i--;)if(String(OPENERS[i][0]).startsWith('lx:'))OPENERS.splice(i,1);
 lxLaunchers().filter(x=>x.mime).forEach(x=>OPENERS.push(['lx:'+x.desktop,x.name+' (Linux app)','🐧',e=>lxHandles(x,e),p=>lxOpenFile(x,p)]))}
async function lxOpenFile(x,path){const real=lxRealPath(path);
 if(real){await lxSync();lxRun(x,real);return}
 /* outside the shared folders: a copy in Downloads, which the app can reach */
 try{const name=path.at(-1),v=node(path);await lxApi('fs/write?path='+encodeURIComponent('/home/rudolf/Downloads/'+name),dataToBlob(v));
  notify('Opened a copy',name+' was copied to Downloads so '+x.name+' can open it.');lxRun(x,'/home/rudolf/Downloads/'+name)}catch(e){notify(x.name,e.message,{kind:'error'})}}
/* ---------- the folders shared with apps ---------- */
/* (1.6.3 Part 22, item 5: Desktop, Music and Videos too, as rudolfd binds them for Linux apps) */
const LX_SHARED=[['DOCUMENTS','Documents'],['PICTURES','Pictures'],['DOWNLOADS','Downloads'],['DESKTOP','Desktop'],['MUSIC','Music'],['VIDEOS','Videos']];
function lxRealPath(path){if(!USER)return null;for(const[k,r]of LX_SHARED){const h=homePath(k);if(path.length>h.length&&h.every((x,i)=>String(path[i]).toUpperCase()==String(x).toUpperCase()))return'/home/rudolf/'+r+'/'+path.slice(h.length).join('/')}return null}
function lxDeskPath(real){if(!USER)return null;for(const[k,r]of LX_SHARED){const pre='/home/rudolf/'+r;if(real==pre)return homePath(k);if(real.startsWith(pre+'/'))return[...homePath(k),...real.slice(pre.length+1).split('/')]}return null}
const LX_TEXT=/\.(txt|md|csv|json|xml|html?|js|css|py|c|h|sh|ini|log|svg)$/i;
function lxHash(v){let h=0x811c9dc5;const s=typeof v=='string'?v:JSON.stringify(v);for(let i=0;i<s.length;i+=s.length>2e6?7:1){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(36)+':'+s.length}
function lxOwner(){const o=ld('bd95lxowner',null);if(!o&&USER){svj('bd95lxowner',uid());return uid()}return o}
/* two-way sync of one shared folder: changes on one side since the last sync are copied to the other;
   a file changed on both sides keeps the app's version and saves the desktop's as "(conflict)" */
async function lxSyncFolder(key,real){const base='/home/rudolf/'+real,dk=homePath(key);let root=node(dk);if(!isDir(root))return 0;
 const SK='bd95lxsync:'+uid(),st=ld(SK,{});let n=0;
 const tr0=await lxApi('fs/tree?path='+encodeURIComponent(base));if(tr0.more)return 0;   /* (1.6.5: not everything is in the list: what is missing from it was not deleted) */
 const tree=tr0.items;const dk2=window.__dl27?Object.assign({},ld(DLRK,{}),ld(DLRKA(),{})):{},R=new Map(tree.filter(i=>!String(i.p).split('/').some(x=>x.startsWith('.'))&&!(base+'/'+i.p in dk2)).map(i=>[real+'/'+i.p,i]));
 const D=new Map();(function walk(o,rel){Object.keys(o).forEach(k=>{const p=rel?rel+'/'+k:k,v=o[k];if(typeof v=='string'&&v.startsWith('rudolfdisk:'))return;D.set(real+'/'+p,{dir:isDir(v),v});if(isDir(v))walk(v,p)})})(root,'');
 const dset=(p,v)=>{const parts=p.split('/').slice(1),name=parts.pop();let o=root;for(const s of parts){if(!isDir(o[s]))o[s]={};o=o[s]}o[name]=v};
 const ddel=p=>{const parts=p.split('/').slice(1),name=parts.pop();let o=root;for(const s of parts){o=o[s];if(!isDir(o))return}delete o[name]};
 const rpath=p=>'/home/rudolf/'+p;
 const push=async(p,v)=>{const j=await lxApi('fs/write?path='+encodeURIComponent(rpath(p)),dataToBlob(v));st[p]={h:lxHash(v),m:j.mtime,s:j.size};n++};
 const pull=async(p,r)=>{if(r.size>20e6)return;const b=await(await lxApi('fs/read?path='+encodeURIComponent(rpath(p)))).blob();const v=LX_TEXT.test(p)&&r.size<4e6?await b.text():await blobToDataURL(b);dset(p,v);st[p]={h:lxHash(v),m:r.mtime,s:r.size};n++};
 const keys=[...new Set([...R.keys(),...D.keys()])].sort();
 for(const p of keys){const d=D.get(p),r=R.get(p),s=st[p];
  try{if(d&&d.dir||r&&r.dir){if(d&&d.dir&&!r){if(s){ddel(p);delete st[p];n++}else{await lxApi('fs/mkdir?path='+encodeURIComponent(rpath(p)));st[p]={dir:1}}}
    else if(r&&r.dir&&!d){if(s){/* folder removed on the desktop: removed once empty, below */}else{dset(p,{});st[p]={dir:1};n++}}else if(d&&r)st[p]={dir:1};continue}
   if(d&&r){const dc=!s||s.h!==lxHash(d.v),rc=!s||s.m!==r.mtime||s.s!==r.size;
    if(!s){const size=dataToBlob(d.v).size;if(size==r.size){st[p]={h:lxHash(d.v),m:r.mtime,s:r.size}}else{const c=p.replace(/(\.[^./]*)?$/,' (conflict)$1');dset(c,d.v);await pull(p,r)}}
    else if(dc&&!rc)await push(p,d.v);else if(rc&&!dc)await pull(p,r);
    else if(dc&&rc){const c=p.replace(/(\.[^./]*)?$/,' (conflict)$1');dset(c,d.v);await pull(p,r)}}
   else if(d){if(s){ddel(p);delete st[p];n++}else await push(p,d.v)}
   else if(r){if(s){await lxApi('fs/delete?path='+encodeURIComponent(rpath(p))).catch(()=>{});delete st[p];n++}else await pull(p,r)}
   else delete st[p]}catch(e){console.warn('Linux apps sync',p,e)}}
 /* folders deleted on the desktop: remove them on disk once their files are gone (deepest first) */
 for(const p of keys.filter(p=>R.get(p)&&R.get(p).dir&&!D.get(p)&&st[p]).sort((a,b)=>b.length-a.length)){try{await lxApi('fs/delete?path='+encodeURIComponent(rpath(p)));delete st[p]}catch(e){}}
 svj(SK,st);if(n){fsSave();try{EXPL.forEach(f=>f())}catch(e){}}return n}
/* 1.5.6: with the account's files on the disk, Linux apps see the folders themselves (binds): nothing is copied, not
   even Downloads when it could not be bound. The two-way sync takes a file missing on the Linux side for one an app
   deleted, so it must never run while the Linux side can change under it (on the Vivobook, when Downloads went from
   the account's own folder back to the shared one, two downloads were deleted). Its record is dropped too. */
function lxSyncOffHd(){if(!(typeof hdOn=='function'&&hdOn()))return false;try{localStorage.removeItem('bd95lxsync:'+uid())}catch(e){}return true}
function lxSync(){if(!RD||!USER||LX.syncing)return LX.syncing||Promise.resolve(0);if(lxSyncOffHd())return Promise.resolve(0);if(!(LX.inst||ld(LXK,[])).length&&!(typeof DEB!='undefined'&&DEB.st&&DEB.st.installed))return Promise.resolve(0);
 if(lxOwner()!=uid())return Promise.resolve(0);
 LX.syncing=(async()=>{let n=0;for(const[k,r]of LX_SHARED){if(lxSyncOffHd())break;try{n+=await lxSyncFolder(k,r)}catch(e){}}return n})().finally(()=>LX.syncing=null);return LX.syncing}
{const _fs=fsSave;fsSave=function(){const r=_fs.apply(this,arguments);if(RD&&!lxSync.busy){clearTimeout(lxSync.t);lxSync.t=setTimeout(()=>{lxSync.busy=1;lxSync().finally(()=>lxSync.busy=0)},2500)}return r}}
/* ---------- taskbar buttons for app windows ---------- */
function lxAppFor(w){const c=(w.class||'').toLowerCase(),i=(w.instance||'').toLowerCase();const ls=lxLaunchers();
 return ls.find(x=>x.wmclass&&(x.wmclass.toLowerCase()==c||x.wmclass.toLowerCase()==i))||ls.find(x=>x.desktop.toLowerCase()==c||x.app.toLowerCase()==c)||
  ls.find(x=>{const last=x.app.split('.').pop().toLowerCase();return last.length>2&&(c.startsWith(last)||i.startsWith(last))})||null}
function lxTaskbar(){const T=$('#tasks');if(!T)return;T.querySelectorAll('.lxtb').forEach(b=>{if(!LX.wins.some(w=>w.win==b.dataset.win))b.remove()});
 LX.wins.filter(w=>!w.web).forEach(w=>{let b=T.querySelector(`.lxtb[data-win="${w.win}"]`);const a=lxAppFor(w),label=w.title||(a&&a.name)||w.class||'Linux app';
  if(!b){b=document.createElement('button');b.className='lxtb';b.dataset.win=w.win;b.innerHTML=ttUi`<span class='lxti'>🐧</span><span class='lxtt'></span>`;if(a)lxImg(b.querySelector('.lxti'),a.app,a.icon);
   b.onclick=e=>{e.stopPropagation();const cur=LX.wins.find(x=>x.win==b.dataset.win);lxApi(cur&&cur.shown?'apps/desktop':'apps/show?win='+b.dataset.win).then(lxWinPoll).catch(()=>{})};
   b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();cmenu(e.clientX,e.clientY,[['Show',()=>lxApi('apps/show?win='+b.dataset.win)],['Close window',()=>lxApi('apps/close?win='+b.dataset.win)],typeof fqXItem=='function'?fqXItem(b.dataset.win,a?a.name:label):null],{title:label})};T.appendChild(b)}
  b.querySelector('.lxtt').textContent=label;b.title=label;b.classList.toggle('on',!!w.shown);b.setAttribute('aria-pressed',w.shown?'true':'false')})}
async function lxWinPoll(){try{const j=await lxApi('apps/windows');const was=LX.mode;LX.wins=j.windows||[];LX.mode=j.mode||'desktop';const sh=LX.wins.find(w=>w.shown);if(sh)LX.shown=sh.win;lxTaskbar();if(typeof gameModeTick=='function')gameModeTick();
  if(was.startsWith('win')&&LX.mode=='desktop')lxSync()}catch(e){}}
/* a click on the visible part of the desktop (the taskbar) while an app is in front brings the desktop back. (1.5.9: not in a
   one-app page, a Tor window's on Standard: that page is itself the app window in front, so every click on its bookmarks bar,
   address box or buttons brought the desktop back (the Vivobook, 2026-11-14)) */
/* (1.6.2 Part 29: nor a click on Rudolf's frame of an app window, xframe62.js: that shows the app) */
addEventListener('pointerdown',e=>{if(RD&&!(typeof ONEAPP!='undefined'&&ONEAPP)&&LX.mode.startsWith('win')&&!e.target.closest('.lxtb')&&!e.target.closest('.xfr')&&!(TRAYX.web&&TRAYX.web.contains(e.target))){LX.mode='desktop';lxApi('apps/desktop').then(lxWinPoll).catch(()=>{})}},true);
/* ---------- the portal: file dialogs, links, notifications from apps ---------- */
/* (1.6.0, the owner's Vivobook: Sober's keyring prompt never came on Native) only the desktop's own page collects them (Standard's): a
   page of one app (each app's window on Native, a Tor window on Standard) never does, as it may be behind an app, closing, or one of
   several that would each draw the same dialog. On Native the shell collects them and hands each to its portal page (oneapp59.js) */
async function lxPortalPoll(){if(typeof ONEAPP!='undefined'&&ONEAPP)return;let j;try{j=await lxApi('portal/poll')}catch(e){return}
 for(const q of j.requests||[]){if(LX.seen.has(q.id))continue;LX.seen.add(q.id);lxPortal(q.id,q.req).catch(e=>console.warn('portal',e))}}
function lxAppName(id){const a=(LX.inst||[]).find(x=>x.id==id);return a?a.name:(id?id.split('.').pop():'A Linux app')}
async function lxAnswer(id,obj,back){await lxApi('portal/answer?id='+encodeURIComponent(id)+(back?'&back='+back:''),JSON.stringify(obj)).catch(()=>{})}
/* (1.6.3 Part 22, item 3: a website's file chooser in Oracle, asked by rudolf-launch, says which site asks: r.site) */
async function lxPortal(id,r){const name=r.from=='oracle'&&r.site?String(r.site).slice(0,200):lxAppName(r.app),back=LX.shown;
 if(r.kind=='notify'){notify(r.title||name,r.body||'',{urgent:!!r.urgent,app:r.app?'lx:'+String(r.app):'sys',ic:r.icon?String(r.icon):''});await lxAnswer(id,{});return}
 if(r.kind=='url'){await lxAnswer(id,{response:0});const u=String(r.uri||'');
  if(/^mailto:/i.test(u)){await lxApi('apps/desktop');emailCompose({to:decodeURIComponent(u.slice(7).split('?')[0])})}
  else if(/^https?:/i.test(u)){if(webWants(u))webOpen(u);else{await lxApi('apps/desktop');browser(u)}}
  else if(/^file:/i.test(u)){const p=lxDeskPath(decodeURIComponent(u.replace(/^file:\/\//,'')));if(p){await lxApi('apps/desktop');openPathDefault(p)}}
  /* 1.6.0: another app's own scheme (discord://, steam://...): to that app, after asking (links60.js); none: said so */
  else if(typeof lkLinkOk=='function'&&lkLinkOk(u)){await lxApi('apps/desktop');if(!await lkOpen(u,{from:name}))notify(name,'It asked to open a '+lkScheme(u)+': link, which no app on this computer opens.')}return}
 if(r.kind=='openfile'||r.kind=='folder'){await lxAnswer(id,{response:0});const p=r.path&&lxDeskPath(r.path);if(p){await lxApi('apps/desktop');r.kind=='folder'?explorer(p):openPathDefault(p)}else notify(name,'It asked to open '+(r.path||'a file')+', which is outside your shared folders.');return}
 if(r.kind=='open'||r.kind=='save'){await lxApi('apps/desktop');await lxSync().catch(()=>{});
  /* (1.6.3 Part 22: a request withdrawn while its chooser is open closes it, and is left unanswered, as the old dialog did) */
  const wd=setInterval(async()=>{let k=null;try{k=await lxApi('portal/poll')}catch(e){return}
   if(!(k.requests||[]).some(q=>q.id==id)){clearInterval(wd);if(typeof xpickAbort=='function')xpickAbort(id);   /* (only this request's chooser) */
    const b=[...document.querySelectorAll('.xpk')].find(x=>x.dataset.pick==String(id));if(b){const W=wins.find(x=>x.el&&x.el.contains(b));W&&W.close()}}},1200);
  const res=await lxFileDialog(r,name,id);clearInterval(wd);
  if(!res&&!await lxAsked(id))return;
  await lxAnswer(id,res?{response:0,uris:res}:{response:1},back);setTimeout(lxWinPoll,300)}}
/* (does the portal still hold that request? asked after a chooser answers nothing: if it is gone, the app withdrew it) */
async function lxAsked(id){try{return((await lxApi('portal/poll')).requests||[]).some(q=>q.id==id)}catch(e){return true}}
/* 1.6.3 (docs/plan-1.6.3.md Part 22, item 2): a Linux app's, a Lite page's and Oracle's file chooser is File Explorer
   (xpick63.js explorerPick), asked with the places a real file can be handed over from; the answer is what it was -- file://
   URIs of /home/rudolf/... paths -- and a chosen file with no real path there is refused, never handed over. */
/* (the title is File Explorer's own window title, drawn with textContent: r.title goes as it is; id is the portal's request,
   so this chooser alone can be withdrawn) */
async function lxFileDialog(r,name,id){
 const save=r.kind=='save',types=lxPickTypes(r.patterns);
 const res=await explorerPick({mode:save?'save':'open',multiple:!!r.multiple&&!save,types,name:r.name,title:r.title||(save?'Save':'Open'),who:name||'a Linux app',outside:true,pick:id,start:lxPickStart(r)});
 if(!res||!res.length)return null;
 await lxSync().catch(()=>{});
 const out=[];for(const p of res){const real=lxRealPath(p);if(!real){notify('That file cannot be handed over',p.at(-1)+' is not in a folder a Linux app can be given files from ('+LX_SHARED.map(x=>x[1]).join(', ')+') as they are on disk. Nothing was handed over.',{kind:'error'});return null}out.push('file://'+real.split('/').map(encodeURIComponent).join('/'))}
 return out}
/* the patterns a Linux app sends ('*.png') as explorerPick's types */
function lxPickTypes(pats){const e=[];(pats||[]).forEach(p=>{String(p).split(/[;\s]+/).forEach(x=>{const m=/^\*\.([A-Za-z0-9]{1,5})$/.exec(x);if(m&&m[1]!='*')e.push(m[1].toUpperCase())})});
 return e.length?[['Files',[...new Set(e)]]]:[]}
function lxPickStart(r){const m=/^\/home\/rudolf\/(Documents|Pictures|Downloads|Desktop|Music|Videos)/.exec(r.folder||'');return m&&typeof homePath=='function'?homePath(m[1].toUpperCase()):null}
/* 1.6.1 (the Vivobook, 2026-11-17): on the Lite desktop a page's file picker (<input type=file>: a game's "Load from a
   file", a site's upload in Oracle) is this dialog, asked for by rudolf-webkit, which hands WebKit the files chosen.
   WebKit's own went through the portal, whose dialog is drawn in this very page while GTK held the window for it: the
   desktop froze and only the power button got out. (Its downloads, "Save to a file", now go to Downloads unasked.) */
const FC_EXT={'application/json':['*.json'],'text/plain':['*.txt'],'text/csv':['*.csv'],'text/html':['*.html','*.htm'],'application/pdf':['*.pdf'],'application/zip':['*.zip'],
 'image/png':['*.png'],'image/jpeg':['*.jpg','*.jpeg'],'image/gif':['*.gif'],'image/webp':['*.webp'],'image/svg+xml':['*.svg'],'audio/mpeg':['*.mp3'],'audio/midi':['*.mid','*.midi'],'audio/x-midi':['*.mid','*.midi'],'audio/mid':['*.mid','*.midi'],'audio/wav':['*.wav'],'audio/x-wav':['*.wav'],'audio/vnd.wave':['*.wav'],'audio/ogg':['*.ogg'],'audio/flac':['*.flac'],'video/mp4':['*.mp4']};
const fcPatterns=accept=>[...new Set((accept||[]).flatMap(t=>FC_EXT[t]||(/^image\//.test(t)?['*.png','*.jpg','*.jpeg','*.gif','*.webp']:/^audio\//.test(t)?['*.mp3','*.ogg','*.wav','*.flac']:/^video\//.test(t)?['*.mp4','*.webm','*.mkv']:[])))];
async function fcAsk(m,who){let res=null;try{await lxSync().catch(()=>{});res=await lxFileDialog({kind:'open',multiple:!!m.multiple,patterns:fcPatterns(m.accept),title:'Open'},who)}catch(x){console.warn('file chooser',x)}
 return(res||[]).map(u=>{try{return decodeURIComponent(String(u).replace(/^file:\/\//,''))}catch(x){return''}}).filter(p=>p.startsWith('/home/rudolf/'))}
addEventListener('message',async e=>{const m=e.data;if(!m||m.rudolfShell!='filechooser'||typeof SHELL_ORIGIN=='undefined'||e.origin!==SHELL_ORIGIN)return;
 shellSend({rudolfShell:'filechooser',fid:m.fid,paths:await fcAsk(m,m.desk?'Rudolf OS':'Oracle')})});
/* (1.6.5; the owner's Asus, 2027-01-01) the same on the native desktop: rudolf-native asks the page of the window whose app wants a file (native-files.inc).
   Before, GTK's own white dialog came, which showed the desktop user's home and not the account's */
window.__nativeFiles=async m=>{const w=typeof wins!='undefined'&&wins.length?wins[wins.length-1]:null,t=w&&w.el&&w.el.querySelector('.t'),who=t&&t.textContent.replace(/\p{Extended_Pictographic}|\ufe0f/gu,'').trim().slice(0,60)||'this app';oaPost({op:'files',fid:m.fid,paths:USER?await fcAsk(m,who):[]})};
/* ---------- App Store › Linux apps ---------- */
const LX_CATS=[['','All'],['Office','Office'],['Graphics','Graphics'],['AudioVideo','Audio & video'],['Game','Games'],['Development','Programming'],['Education','Education'],['Network','Internet'],['Utility','Tools'],['Science','Science'],['System','System']];
/* 1.3.0: the game genres Flathub uses (freedesktop categories); an app with any of them is a game, also when it does not
   list "Game" itself */
const LX_GENRES=[['ActionGame','Action'],['AdventureGame','Adventure'],['ArcadeGame','Arcade'],['BoardGame','Board'],['BlocksGame','Blocks and falling pieces'],['CardGame','Card'],['KidsGame','For children'],['LogicGame','Logic and puzzles'],['RolePlaying','Role-playing'],['Shooter','Shooters'],['Simulation','Simulation'],['SportsGame','Sports'],['StrategyGame','Strategy'],['Emulator','Emulators']];
const lxIsGame=a=>(a.cats||[]).some(c=>c=='Game'||LX_GENRES.some(([g])=>g==c));
const LX_PICKS=['org.libreoffice.LibreOffice','org.gimp.GIMP','org.inkscape.Inkscape','org.videolan.VLC','org.mozilla.firefox','com.visualstudio.code','org.kde.krita','org.audacityteam.Audacity','com.obsproject.Studio','org.blender.Blender'];
function lxPerms(p){const out=[];if(!p)return out;const has=(k,v)=>(p[k]||'').split(';').includes(v);
 if(has('shared','network'))out.push(['Uses the internet',0]);if(has('sockets','pulseaudio'))out.push(['Plays and records sound',0]);if(has('sockets','cups'))out.push(['Prints',0]);
 if(has('devices','all'))out.push(['Uses all devices (USB, cameras, game controllers)',1]);else if(has('devices','dri'))out.push(['Uses the graphics card',0]);
 (p.filesystems||'').split(';').filter(Boolean).forEach(f=>{const ro=f.endsWith(':ro'),b=f.replace(/:(ro|rw|create)$/,'');const t={host:'All files on this computer','host-os':'System files (read)','host-etc':'System settings files (read)',home:'Everything in your home folder',
  'xdg-documents':'Your Documents','xdg-download':'Your Downloads','xdg-pictures':'Your Pictures','xdg-music':'Your Music','xdg-videos':'Your Videos','xdg-desktop':'Your Desktop folder'}[b]||('The folder '+b);
  if(!b.startsWith('xdg-run')&&!b.startsWith('xdg-config')&&!b.startsWith('xdg-cache')&&!b.startsWith('xdg-data'))out.push([(ro?'Reads ':'Reads and changes ')+t.charAt(0).toLowerCase()+t.slice(1),b=='host'||b=='home'?1:0])});
 return out}
async function flatStoreTab(B){B.replaceChildren();const msg=t=>{B.innerHTML=ttUi`<p class='msg' style='padding:6px'>${t}</p>`};
 if(!RD)return msg('Linux apps run when Rudolf OS is started from its disc, USB drive or hard disk.');
 let s; try{s=await lxApi('apps/status')}catch(e){return msg(e.message)}
 if(!s.flatpak)return msg('This Rudolf OS build cannot run Linux apps.');
 if(!s.persistent)return msg('Linux apps need Rudolf OS installed on this computer, or a USB drive with a RUDOLFDATA partition (Settings › Update and recovery › Install): they need somewhere to be kept.');
 let cat;try{cat=(await lxApi('apps/catalog')).apps||[]}catch(e){cat=null}
 if(!cat){B.innerHTML=ttUi`<div class='lxempty'><p>Thousands of Linux desktop apps, such as LibreOffice, GIMP and VLC, are available from Flathub. First Rudolf OS downloads Flathub's app list (about 10 MB).</p><button class='pri lxdl'>Download the app list</button><pre class='jl' hidden></pre></div>`;
  B.querySelector('.lxdl').onclick=async e=>{e.target.disabled=true;const pre=B.querySelector('pre');pre.hidden=false;if(typeof netGate=='function')await netGate(t=>pre.textContent=t);try{await lxApi('apps/refresh')}catch(er){pre.textContent=er.message;e.target.disabled=false;return}
   const j=await lxJobWait(l=>{pre.textContent+=l+'\n'});if(j.status==0)flatStoreTab(B);else{pre.textContent+=j.crashed?'\n'+jobCrashText(j):/O_TMPFILE|No space left|Read-only file system/.test(pre.textContent)?'\nThat did not work: Linux apps could not be stored on this computer\'s data partition. Settings › Apps › Linux › Check says why.':'\nThat did not work. Is this computer connected to the internet (Settings › Network)?';e.target.disabled=false}};return}
 LX.cat=cat;await lxInstalled();const inst=new Set((LX.inst||[]).map(a=>a.id));
 B.innerHTML=ttUi`<div class='lxbar'><input type='search' class='lxq' placeholder='Search Linux apps' aria-label='Search Linux apps'><select class='lxc' aria-label='Category'>${LX_CATS.map(([k,n])=>ttUi`<option value='${k}'>${n}</option>`)}</select><label class='ck'><input type='checkbox' class='lxv' checked> Verified only</label></div><div class='lxlist'></div><p class='msg lxfoot'></p>`;
 const L=B.querySelector('.lxlist'),Q=B.querySelector('.lxq'),C=B.querySelector('.lxc'),V=B.querySelector('.lxv');let limit=60;
 const io=new IntersectionObserver(es=>es.forEach(en=>{if(en.isIntersecting){const el=en.target;io.unobserve(el);lxImg(el,el.dataset.id)}}),{root:B});
 function draw(){const q=Q.value.trim().toLowerCase(),c=C.value;let l=cat.filter(a=>(!V.checked||a.verified||inst.has(a.id))&&(!c||(c=='Game'?lxIsGame(a):(a.cats||[]).includes(c)))&&(!q||(a.name+' '+a.summary+' '+a.id+' '+(a.dev||'')).toLowerCase().includes(q)));
  const pick=a=>{const i=LX_PICKS.indexOf(a.id);return i<0?99:i};l.sort((a,b)=>(q||c?0:pick(a)-pick(b))||(b.verified-a.verified)||a.name.localeCompare(b.name));
  L.replaceChildren();l.slice(0,limit).forEach(a=>{const d=document.createElement('div');d.className='stc lxrow';d.tabIndex=0;
   d.innerHTML=ttUi`<div class='sti lxi' data-id='${a.id}'>🐧</div><div style='flex:1;min-width:0'><b>${a.name}</b>${a.verified?ttUi` <span class='lxver' title='Verified by Flathub: published by the app's own developer'>✔ verified</span>`:''}${inst.has(a.id)?ttUi` <span class='natbadge'>Installed</span>`:''}<div class='std'>${a.summary}</div></div>`;
   d.onclick=d.onkeydown=e=>{if(e.type=='keydown'&&e.key!='Enter')return;flatAppPage(B,a,()=>flatStoreTab(B))};L.appendChild(d);io.observe(d.querySelector('.lxi'))});
  B.querySelector('.lxfoot').textContent=l.length>limit?`Showing ${limit} of ${l.length}. Search to find more.`:`${l.length} app${l.length==1?'':'s'}. From Flathub; apps run in a sandbox.`;
  if(l.length>limit){const m=document.createElement('button');m.textContent='Show more';m.onclick=()=>{limit+=60;draw()};L.appendChild(m)}}
 let t;Q.oninput=()=>{clearTimeout(t);t=setTimeout(()=>{limit=60;draw()},200)};C.onchange=V.onchange=()=>{limit=60;draw()};draw();Q.focus()}
async function flatAppPage(B,a,back,backLabel){B.innerHTML=ttUi`<button class='lxback'>‹ ${backLabel||'All Linux apps'}</button><div class='lxhead'><div class='sti lxbig'>🐧</div><div><h3>${a.name}</h3><div class='msg'>${a.dev||''}${a.verified?ttUi` · <span class=lxver>✔ verified</span>`:' · not verified'}</div><div class='lxact'></div></div></div><div class='lxshots'></div><p class='lxsum'><b>${a.summary}</b></p><div class='lxdesc msg'>Loading details…</div><div class='lxfacts msg'></div>`;
 B.querySelector('.lxback').onclick=back;lxImg(B.querySelector('.lxbig'),a.id);const act=B.querySelector('.lxact');
 const btn=(l,f,pri)=>{const b=document.createElement('button');b.textContent=l;if(pri)b.className='pri';b.onclick=f;act.appendChild(b);return b};
 let info=null;
 async function buttons(){act.replaceChildren();await lxInstalled(true);const ia=(LX.inst||[]).find(x=>x.id==a.id);
  if(ia){btn('Open',()=>{const x=lxLaunchers().find(l=>l.app==a.id);if(x)lxRun(x)},1);btn('Uninstall',async()=>{if(!await elevate('Uninstall '+a.name))return;job('uninstall')});{const sm=document.createElement('span');sm.className='msg';sm.textContent=' Installed'+(ia.version?', version '+ia.version:'')+(ia.size?' · '+ia.size:'');act.append(sm)}}
  else btn('Get',async()=>{if(await flatConsent(a,info)&&await elevate('Install '+a.name+' from Flathub'))job('install')},1)}
 async function job(what){act.innerHTML=ttUi`<pre class='jl'></pre>`;const pre=act.querySelector('pre');try{await lxApi('apps/'+what+'?id='+encodeURIComponent(a.id))}catch(e){pre.textContent=e.message;setTimeout(buttons,3000);return}
  const j=await lxJobWait(l=>{pre.textContent+=l+'\n';pre.scrollTop=pre.scrollHeight});await lxInstalled(true);
  notify(a.name,j.status==0?(what=='install'?'Installed. It is in the Start menu.':'Uninstalled.'):j.crashed?jobCrashText(j):'That did not finish: '+((j.log||'').trim().split('\n').pop()||'error')+(what=='install'?'. Press Get to continue the download.':''),{kind:j.status==0?'info':'error',action:j.status==0&&what=='install'?()=>{const x=lxLaunchers().find(l=>l.app==a.id);x&&lxRun(x)}:undefined});buttons()}
 buttons();
 try{info=await lxApi('apps/info?id='+encodeURIComponent(a.id))}catch(e){B.querySelector('.lxdesc').textContent=e.message;return}
 if(!B.isConnected)return;B.querySelector('.lxdesc').textContent=info.description||'';
 const sh=B.querySelector('.lxshots');(info.screenshots||[]).slice(0,4).forEach(u=>{const i=new Image();i.loading='lazy';i.alt='Screenshot of '+a.name;i.src=u;i.onerror=()=>i.remove();sh.appendChild(i)});
 const facts=[info.version&&'Version '+info.version,info.license&&'Licence '+info.license,info.download&&'Download '+info.download+(info.runtimeInstalled===false&&info.runtime?' plus the '+info.runtime.split('/')[0]+' runtime if not already here':''),info.installedSize&&'Uses '+info.installedSize+' on disk',info.homepage&&ttUi`<a href='#' class='lxhp'>Website</a>`].filter(Boolean);
 B.querySelector('.lxfacts').innerHTML=ttUi`${facts.map((f,i)=>i?ttUi` · ${f}`:ttUi`${f}`)}${lxPerms(info.permissions).length?ttUi`<h4 class='sh4'>This app can</h4><ul class='lxperm'>${lxPerms(info.permissions).map(([t,w])=>ttUi`<li${w?' class=warn':''}>${t}</li>`)}</ul>`:''}`;
 const hp=B.querySelector('.lxhp');hp&&(hp.onclick=e=>{e.preventDefault();browser(info.homepage)})}
function flatConsent(a,info){return new Promise(res=>{const o=document.createElement('div');o.className='rmodal';const per=lxPerms(info&&info.permissions);
 o.innerHTML=ttUi`<div class='rmbox' role='dialog' aria-label='Get app'><h3>Get ${a.name}?</h3><p class='msg'>From Flathub${a.verified?', published by its developer (verified)':ttUi`, <b>not verified</b>: published by someone other than the app\'s developer`}. ${info&&info.download?'Download about '+info.download+(info.runtimeInstalled===false?' plus shared parts it needs':'')+'.':''}</p>
 ${per.length?ttUi`<p><b>It will be able to:</b></p><ul class='lxperm'>${per.map(([t,w])=>ttUi`<li${w?' class=warn':''}>${t}</li>`)}</ul>`:''}<p class='msg'>Linux apps run in a sandbox; files you want to use with them go in Documents, Pictures or Downloads.</p><div class='rmrow'><button class='c'>Cancel</button><button class='ok pri'>Get</button></div></div>`;
 document.body.appendChild(o);const end=v=>{o.remove();res(v)};o.querySelector('.c').onclick=()=>end(false);o.querySelector('.ok').onclick=()=>end(true);o.querySelector('.ok').focus()})}
/* App Store › Installed: Linux apps, sizes, updates and settings */
async function flatInstalledCards(B){if(!RD)return;let s;try{s=await lxApi('apps/status')}catch(e){return}if(!s.flatpak||!s.persistent)return;const l=await lxInstalled(true);
 const box=document.createElement('div');box.className='lxinst';B.appendChild(box);
 box.innerHTML=ttUi`<h4 class='sh4'>Linux apps</h4>${l.length?'':ttUi`<p class='msg'>None yet. Find them under Linux apps.</p>`}<div class='lxil'></div><div class='rmrow' style='justify-content:flex-start'><button class='lxup'>Update Linux apps now</button></div>
 <label class='ck'><input type='checkbox' class='lxau'${s.auto?' checked':''}> Update Linux apps automatically (once a day)</label><br><label class='ck'><input type='checkbox' class='lxun'${s.unverified?' checked':''}> Allow apps not verified by Flathub</label><pre class='jl' hidden></pre>`;
 const L=box.querySelector('.lxil'); l.forEach(a=>{const d=document.createElement('div');d.className='stc';d.innerHTML=ttUi`<div class='sti'>🐧</div><div style='flex:1;min-width:0'><b>${a.name}</b> <span class='natbadge'>Linux app</span><div class='std'>${[a.version&&'Version '+a.version,a.size].filter(Boolean).join(' · ')}</div></div><div class='stbtn'><button class='pri o'>Open</button><button class='u'>Uninstall</button></div>`;
  lxImg(d.querySelector('.sti'),a.id);d.querySelector('.o').onclick=()=>{const x=lxLaunchers().find(z=>z.app==a.id);x&&lxRun(x)};
  d.querySelector('.u').onclick=async()=>{if(!await elevate('Uninstall '+a.name))return;const pre=box.querySelector('pre');pre.hidden=false;pre.textContent='';try{await lxApi('apps/uninstall?id='+encodeURIComponent(a.id))}catch(e){pre.textContent=e.message;return}await lxJobWait(t=>pre.textContent+=t+'\n');await lxInstalled(true);box.remove();flatInstalledCards(B)};L.appendChild(d)});
 box.querySelector('.lxup').onclick=async e=>{const pre=box.querySelector('pre');pre.hidden=false;pre.textContent='';e.target.disabled=true;try{await lxApi('apps/update')}catch(er){pre.textContent=er.message;e.target.disabled=false;return}const j=await lxJobWait(t=>{pre.textContent+=t+'\n'});e.target.disabled=false;svj('bd95lxupd',Date.now());notify('Linux apps',j.status==0?'Up to date.':'Updating did not finish.')};
 const set=async(k,v,el)=>{if(!await elevate(k=='auto'?'Change automatic updates of Linux apps':'Change which Linux apps can be installed')){el.checked=!v;return}try{await lxApi('apps/settings?'+k+'='+(v?1:0))}catch(e){el.checked=!v;notify('Linux apps',e.message,{kind:'error'})}};
 box.querySelector('.lxau').onchange=e=>set('auto',e.target.checked,e.target);box.querySelector('.lxun').onchange=e=>set('unverified',e.target.checked,e.target)}
/* daily automatic updates of Linux apps (after the security check has had its turn) */
async function lxAutoUpdate(){if(!RD||!USER||window.LOCKED||(typeof gameMode=='function'&&gameMode())||(typeof netMetered=='function'&&netMetered()))return;   /* (1.5.8: not on a metered connection) */
 if(Date.now()-ld('bd95lxupd',0)<20*3600e3)return;let s;try{s=await lxApi('apps/status')}catch(e){return}
 if(!s.flatpak||!s.persistent||!s.auto)return;if(!(await lxInstalled()).length)return;try{const j=await rd('job');if(j.running)return}catch(e){return}
 try{await lxApi('apps/update')}catch(e){return}svj('bd95lxupd',Date.now());const j=await lxJobWait();if(j.status==0&&/Updating|Installing/i.test(j.log||''))notify('Linux apps updated','Your Linux apps have the latest versions.')}
if(RD){lxRegister();setTimeout(()=>lxInstalled(true),4000);setInterval(lxWinPoll,1500);setInterval(lxPortalPoll,1000);setTimeout(lxSync,9000);setInterval(()=>{if(LX.wins.some(w=>!w.web))lxSync()},20000);setTimeout(lxAutoUpdate,15*60e3);setInterval(lxAutoUpdate,3*3600e3)}

/* ---------- 1.5.6: "Install" links from Flathub's website ----------
   flathub.org's Install button opens flatpak+https://dl.flathub.org/repo/appstream/<id>.flatpakref (or appstream://<id>),
   which a browser cannot open (ERR_UNKNOWN_URL_SCHEME). Oracle gives such links, and downloaded .flatpakref files, to
   the App Store, which opens that app's page. */
function lxStoreLinkId(u){u=String(u||'');let m=/^appstream:\/*([A-Za-z0-9_.-]+?)(\.desktop)?$/.exec(u);if(m)return m[1];
 m=/^flatpak\+https?:\/\/[^?#]*\/([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+){2,})\.flatpakref(?:[?#].*)?$/i.exec(u);return m?m[1]:null}
async function lxStoreOpen(id){const W=appStore();const b=W.body.querySelector(".tmtabs button[data-t='linux']");if(!b)return W;b.click();
 const B=W.body.querySelector('.stb');
 /* the Linux apps tab draws itself first (it may download the app list); then the app's page */
 for(let i=0;i<100&&W.el.isConnected&&!B.querySelector('.lxfoot,.lxempty');i++)await new Promise(r=>setTimeout(r,100));
 const a=(LX.cat||[]).find(x=>x.id==id);
 if(a)flatAppPage(B,a,()=>flatStoreTab(B));
 else{const q=B.querySelector('.lxq');if(q){q.value=id.split('.').pop();q.dispatchEvent(new Event('input'))}}
 return W}
