/* ---------- 1.5.6: installing apps from files (the installation wizard) ----------
   Opening an installable file opens "Install <name>": what it is, what it needs, installing (with progress) and
   done (Open, Put on the desktop). Built type by type (docs/plan-1.5.6.md, 5a): .deb first, through Debian
   (rudolfd debian/debinfo and debian/deb, rudolf-debian deb). .ipa only explains. .exe, .msi, .AppImage, .bin and
   .apk follow in their own stages. */
const WZ_KINDS={DEB:'deb',IPA:'ipa',EXE:'exe',MSI:'exe',FLATPAKREF:'fpref',APPIMAGE:'appimage',BIN:'bin',RUN:'bin'};   /* (1.5.7: .AppImage, .bin, .run) */
/* where the file is: a file kept on the disk, or one in the account's folders; rudolfd turns an account path into
   the name Linux sees it under (the binds), or refuses one Linux cannot see */
function wzDiskPath(path){const v=node(path);
 if(typeof isDlRef=='function'&&isDlRef(v)){const i=dlRefInfo(v);return i?dlDiskPath(i):null}
 if(typeof hdOn=='function'&&hdOn()&&typeof v=='string'){const h=homePath();if(path.length>h.length+1&&h.every((x,i)=>String(path[i]).toUpperCase()==String(x).toUpperCase())){
  const rel=hdRel(path.slice(h.length)),top=rel.split('/')[0];
  if(['Documents','Pictures','Music','Videos','Downloads'].includes(top))return HD_ROOT+HD.acct+'/'+rel}}   /* rudolfd gives Linux's name for it (home_linux_path) */
 return null}
function wzWin(path,icon){const nm=path.at(-1);const W=win('Install '+nm,icon||'📦',520,420);W.body.classList.add('wz');
 W.body.innerHTML=ttUi`<div class='wzh'><span class='wzi'>${icon||'📦'}</span><div><b class='wzt'></b><div class='wzs'></div></div></div><div class='wzb'></div><div class='wzf'></div>`;
 W.body.querySelector('.wzt').textContent=nm;return W}
function wzFoot(W,btns){const f=W.body.querySelector('.wzf');f.replaceChildren();btns.forEach(([t,fn,main])=>{const b=document.createElement('button');b.textContent=t;if(main)b.className='wzmain';b.onclick=fn;f.appendChild(b)});return f}
function wzBody(W,html){const b=W.body.querySelector('.wzb');b.innerHTML=ttUi`${html}`;return b}   /* (html: a ttUi`…` of the caller's; a plain string would come out as text) */
function wzSub(W,t){W.body.querySelector('.wzs').textContent=t}
function installWizard(path){const e=ext(path.at(-1)),k=WZ_KINDS[e];if(k=='deb')return wzDeb(path);if(k=='ipa')return wzIpa(path);if(k=='exe')return wzExe(path);if(k=='fpref')return wzFpRef(path);if(k=='appimage'||k=='bin')return wzLinuxFile(path,k);return null}
/* a .flatpakref (an App Store link from Flathub's website, downloaded): its app's page in the App Store */
function wzFpRef(path){const v=node(path);const m=typeof v=='string'&&/^Name=([A-Za-z0-9_.-]+)\s*$/m.exec(v);
 if(m&&RD&&typeof lxStoreOpen=='function')return lxStoreOpen(m[1]);
 const W=wzWin(path,'🐧');wzSub(W,'A link to a Linux app on Flathub');wzBody(W,m?ttUi`<p>Linux apps are installed from the App Store on an installed Rudolf OS.</p>`:ttUi`<p>This file does not name an app.</p>`);wzFoot(W,[['Close',()=>W.close()]]);return W}

/* ---------- .ipa: cannot be installed ---------- */
function wzIpa(path){const W=wzWin(path,'📱');wzSub(W,'An app for iPhone and iPad');
 wzBody(W,ttUi`<p>This app cannot be installed. iPhone and iPad apps are made for Apple's own system and are locked to Apple's devices: nothing outside an iPhone, iPad or Mac can run them.</p><p>Many apps have a version for Linux in the App Store, or a web version that opens in Oracle.</p>`);
 wzFoot(W,[['Look in the App Store',()=>{W.close();launch('store')},1],['Close',()=>W.close()]]);return W}

/* ---------- .deb: a package for Debian ---------- */
async function wzDeb(path){const W=wzWin(path,'📦');wzSub(W,'A package for Linux (Debian)');
 if(!RD){wzBody(W,ttUi`<p>Packages can be installed only on an installed Rudolf OS (not in a web browser).</p>`);wzFoot(W,[['Close',()=>W.close()]]);return W}
 const file=wzDiskPath(path);
 if(!file){wzBody(W,ttUi`<p>Linux cannot reach this file where it is. Move it into Downloads or Documents, then open it again.</p>`);wzFoot(W,[['Close',()=>W.close()]]);return W}
 wzBody(W,ttUi`<p class="wzwait">Reading the package…</p>`);
 const st=await debStatus();
 if(!st||!st.installed){wzBody(W,ttUi`<p>Packages like this one are installed into Linux (Debian 13), which runs beside Rudolf OS. Linux is not set up on this computer yet: setting it up downloads about 120 MB.</p><p>Set it up, then open this file again.</p>`);
  wzFoot(W,[['Set up Linux…',()=>{W.close();terminalApp('linux')},1],['Close',()=>W.close()]]);return W}
 let info;try{info=await lxApi('debian/debinfo?file='+encodeURIComponent(file))}catch(e){wzBody(W,/cannot reach/.test(e.message)?ttUi`<p>${e.message}, then open it again.</p>`:ttUi`<p>This package cannot be read: ${e.message}</p><p>It may be damaged or incomplete; download it again.</p>`);wzFoot(W,[['Close',()=>W.close()]]);return W}
 const arch=info.arch||'',okArch=!arch||arch=='all'||arch=='amd64'||arch=='i386';
 const kb=+info.size||0,sz=kb?(kb>=1024?(kb/1024).toFixed(1)+' MB':kb+' KB'):'';
 wzSub(W,[info.package,info.version].filter(Boolean).join(' ')||'A package for Linux (Debian)');
 wzBody(W,ttUi`<p class='wzd'>${info.description||''}</p><table class='wztab'>
  ${info.maintainer?ttUi`<tr><td>From</td><td>${info.maintainer}</td></tr>`:''}
  ${sz?ttUi`<tr><td>Size once installed</td><td>${sz} (and what it needs)</td></tr>`:''}
  <tr><td>Installed into</td><td>Linux (Debian 13), for every account on this computer</td></tr></table>
  ${okArch?'':ttUi`<p class='wzerr'>This package is made for another kind of processor (${arch}) and cannot run on this computer.</p>`}
  <p class='wznote'>Installing gives the package's own installation scripts administrator rights inside Linux. Install packages only from sources you trust.</p>`);
 if(!okArch){wzFoot(W,[['Close',()=>W.close()]]);return W}
 wzFoot(W,[['Install',()=>wzDebRun(W,path,file,info),1],['Cancel',()=>W.close()]]);return W}
async function wzDebRun(W,path,file,info){const name=info.package||path.at(-1);
 if(!isAdmin()&&!await elevate('Install '+name+' (a Linux package)'))return;
 const before=new Set((await debApps().catch(()=>[])||[]).map(a=>a.id));
 const b=wzBody(W,ttUi`<p class='wzstep'>Starting…</p><div class='wzbar'><i></i></div><details><summary>Details</summary><pre class='wzlog'></pre></details>`);
 wzFoot(W,[]);const step=b.querySelector('.wzstep'),bar=b.querySelector('.wzbar i'),log=b.querySelector('.wzlog');
 try{await lxApi('debian/deb?file='+encodeURIComponent(file))}catch(e){step.textContent=e.message;wzFoot(W,[['Close',()=>W.close()]]);return}
 let n=0;const j=await lxJobWait(l=>{log.textContent+=l+'\n';let m;
  if((m=/^step (.*)/.exec(l))){step.textContent=m[1]+'…';n=Math.max(n,m[1]=='Installing'?30:m[1]=='Adding what it recommends'?70:5)}
  else if(/^(Get|Unpacking|Setting up|Selecting|Preparing)/.test(l)){n=Math.min(95,n+3);step.textContent=l.replace(/\s*\.\.\.$/,'').slice(0,90)}
  bar.style.width=n+'%';if(typeof winProgress=='function')winProgress(W,n,'install')});
 if(typeof winProgress=='function')winProgress(W,null,'install');   /* (1.6.1 Part 25: on its minimized window's taskbar button too) */
 if(j.status!=0){bar.style.width='100%';bar.style.background='#c0392b';
  const last=(j.log||'').trim().split('\n').filter(l=>/^E:|error|rudolf-debian/i.test(l)).slice(-2).join(' ')||(j.log||'').trim().split('\n').pop()||'';
  step.textContent=(j.crashed&&typeof jobCrashText=='function'?jobCrashText(j):name+' could not be installed: '+last);wzFoot(W,[['Close',()=>W.close()]]);return}
 bar.style.width='100%';DEB.appsAt=0;const after=await debApps().catch(()=>[])||[];
 const fresh=after.filter(a=>!before.has(a.id)&&a.menu!==false);
 step.textContent=name+' is installed.';
 const box=document.createElement('div');box.className='wzapps';
 if(!fresh.length)box.innerHTML=ttUi`<p>It has no app for the Start menu (a tool for the Terminal, or a part other apps use).</p>`;
 else{box.innerHTML=ttUi`<p>${fresh.length==1?'Its app is':'Its apps are'} in the Start menu:</p>`;
  try{lxRegister()}catch(e){}
  fresh.forEach(a=>{const k=APPS['lx:deb-'+a.id]?'lx:deb-'+a.id:null;const r=document.createElement('div');r.className='wzapp';
   r.innerHTML=ttUi`<span>🐧</span><b></b><button class='o'>Open</button><button class='d'>Put on the desktop</button>`;r.querySelector('b').textContent=a.name;
   if(k&&APPS[k].img)APPS[k].img(r.querySelector('span'));
   r.querySelector('.o').onclick=()=>{k?launch(k):lxRun({deb:a.id,name:a.name})};r.querySelector('.d').onclick=e=>{if(k&&deskAdd(k)){e.target.disabled=true;e.target.textContent='On the desktop'}};
   if(!k)r.querySelector('.d').remove();box.appendChild(r)})}
 b.insertBefore(box,b.querySelector('details'));logEvt('sys',`Installed ${name} from ${path.at(-1)}`);
 wzFoot(W,[['Close',()=>W.close(),1]]);return true}

/* ---------- .exe and .msi: Windows programs, with Wine (in Debian) ----------
   An installer (an .msi, or a name with setup/install) is run and watched: the programs it adds to the Start menu are
   offered when they appear. Any other .exe is a program itself: run it, or keep it in Programs. */
const WZ_INSTALLER=/(setup|install|installer|_inst)\b|\binst\b/i;
const wzWine=()=>typeof lxLaunchers=='function'&&lxLaunchers().find(x=>x.deb&&/application\/x-(ms-dos-executable|msdownload|msi)/.test(x.mime||''));
function wzSize(path){const v=node(path);if(typeof isDlRef=='function'&&isDlRef(v)){const i=dlRefInfo(v);return i&&i.s||0}return typeof v=='string'?(/^data:/.test(v)?Math.round((v.length-v.indexOf(',')-1)*3/4):v.length):0}
async function wzExe(path,own){const nm=path.at(-1),e=ext(nm),msi=e=='MSI',inst=msi||WZ_INSTALLER.test(nm);const W=wzWin(path,'🪟');
 wzSub(W,msi?'A Windows installer package':inst?'A Windows installer':'A Windows program');
 if(!RD){wzBody(W,ttUi`<p>Windows programs run with Wine on an installed Rudolf OS (not in a web browser).</p>`);wzFoot(W,[['Close',()=>W.close()]]);return W}
 const file=own?own.file:wzDiskPath(path);   /* (own: a file of Wine's C: drive, uninst165.js) */
 if(!file){wzBody(W,ttUi`<p>Linux cannot reach this file where it is. Move it into Downloads or Documents, then open it again.</p>`);wzFoot(W,[['Close',()=>W.close()]]);return W}
 wzBody(W,ttUi`<p class="wzwait">Checking for Wine…</p>`);
 const st=await debStatus();
 if(!st||!st.installed){wzBody(W,ttUi`<p>Windows programs run with Wine, inside Linux (Debian 13). Linux is not set up on this computer yet: setting it up downloads about 120 MB, and Wine about 1 GB more.</p>`);
  wzFoot(W,[['Set up Linux…',()=>{W.close();terminalApp('linux')},1],['Close',()=>W.close()]]);return W}
 if(!(DEB.apps||[]).length)await debApps();
 if(!st.wine&&(st.winehalf||!wzWine())){const b=wzBody(W,ttUi`<p>${st.winehalf?'Windows programs run with Wine, whose installation was cut off before it was finished. Install Wine finishes it (a few minutes).':'Windows programs run with Wine, which is not installed yet (a download of about 1 GB, a few minutes).'}</p><p class='wzstep'></p>`);
  wzFoot(W,[['Install Wine',async()=>{wzFoot(W,[]);const ok=typeof debInstallWine=='function'&&await debInstallWine(b.querySelector('.wzstep'));if(ok){DEB.appsAt=0;await debApps();W.close();wzExe(path,own)}else wzFoot(W,[['Close',()=>W.close()]])},1],['Cancel',()=>W.close()]]);return W}
 const sz=own?own.size:wzSize(path);
 wzBody(W,ttUi`<table class='wztab'>${sz?ttUi`<tr><td>Size</td><td>${fmtB(sz)}</td></tr>`:''}<tr><td>Runs with</td><td>Wine, inside Linux (Debian 13)</td></tr></table>
  <p>${inst?'Installing runs its own setup window: answer its questions there. The programs it installs appear here and in the Start menu.':'This looks like a program rather than an installer: it can run from where it is.'}</p>
  <p class='wznote'>Windows programs run with your account's rights inside Linux. Run programs only from sources you trust; some Windows programs do not work with Wine.</p>`);
 const btns=inst?[['Install',()=>wzExeRun(W,path,file,true),1],['Run it without installing',()=>wzExeRun(W,path,file,false)],['Cancel',()=>W.close()]]
  :[['Run',()=>wzExeRun(W,path,file,false),1],['Install it (it is an installer)',()=>wzExeRun(W,path,file,true)],['Cancel',()=>W.close()]];
 wzFoot(W,btns);return W}
/* the app windows on the screen now (rudolf-display's list, through rudolfd), as hex ids */
async function wzWins(){try{return((await rdPost('apps/windows')).windows||[]).map(w=>w.win)}catch(e){return[]}}
async function wzExeRun(W,path,file,inst){const wine=wzWine();
 if(!wine){wzBody(W,ttUi`<p>Wine is installed, but its launcher was not found. Open Settings › Apps › Linux and check Wine.</p>`);wzFoot(W,[['Close',()=>W.close()]]);return}
 const before=new Set((await debApps().catch(()=>[])||[]).map(a=>a.id)),wbefore=new Set(await wzWins());
 /* (1.6.5; the owner's Asus, 2026-12-31: Wine ended at once, and this window said "starting" for good) what rudolf-debian says of a program that did not start */
 let bad=null,ended=null;const bc=inst&&typeof BroadcastChannel=='function'?new BroadcastChannel('rudolf-lxfail'):null;if(bc)bc.onmessage=e=>{const m=e.data||{};if(W.el.isConnected&&String(m.app)==String(wine.desktop).replace(/^deb-/,'')){ended=m;if(bad)bad()}else if(!W.el.isConnected)bc.close()};
 try{await lxRun(wine,file)}catch(e){wzBody(W,ttUi`<p>${e.message}</p>`);wzFoot(W,[['Close',()=>W.close()]]);return}
 if(!inst){logEvt('sys',`Ran ${path.at(-1)} with Wine`);W.close();return}
 const b=wzBody(W,ttUi`<p class='wzstep'>The installer is starting (this can take a minute the first time Wine runs). Answer its questions in its own window.</p><div class='wzbar wzbusy'><i></i></div><div class='wzapps'></div>`);
 /* 1.5.6: its window can be brought to the front, and it can be stopped (Starport's installer on the Vivobook: its
    wizard was hidden, and the person had no way to answer it or end it) */
 const note=t=>{let p=b.querySelector('.wznote');if(!p){p=document.createElement('p');p.className='msg wznote';b.appendChild(p)}p.textContent=t};
 const mine=async()=>(await wzWins()).filter(w=>!wbefore.has(w));
 wzFoot(W,[['Show the installer',async()=>{const ws=await mine();if(!ws.length){note('Its window has not appeared yet. Wine can take a minute the first time.');return}try{await rdPost('apps/show?win='+ws.at(-1))}catch(e){note(e.message)}}],
  ['Stop the installer',async()=>{const ws=await mine();if(!ws.length){note('It has no window open: it is not running, or has not started yet.');return}
   note('Asking it to stop…');for(const w of ws)await rdPost('apps/close?win='+w).catch(()=>{});await new Promise(r=>setTimeout(r,4000));
   const left=(await mine()).filter(w=>ws.includes(w));for(const w of left)await rdPost('apps/kill?win='+w).catch(()=>{});
   note(left.length?'The installer was stopped.':'The installer closed.');logEvt('sys',`Stopped the installer ${path.at(-1)}`)}],
  ['Done',()=>W.close(),1]]);
 const box=b.querySelector('.wzapps'),seen=new Set();let n=0;
 bad=()=>{if(n)return;const z=b.querySelector('.wzbar');z&&z.remove();b.querySelector('.wzstep').textContent='The installer did not start: it ended at once.'+(ended.line?' Its last words: '+ended.line:'');wzFoot(W,[['Close',()=>W.close(),1]])};if(ended)bad();
 const poll=async()=>{if(!W.el.isConnected)return;DEB.appsAt=0;const after=await debApps().catch(()=>[])||[];try{lxRegister()}catch(e){}
  after.filter(a=>!before.has(a.id)&&!seen.has(a.id)&&a.menu!==false).forEach(a=>{seen.add(a.id);n++;const k=APPS['lx:deb-'+a.id]?'lx:deb-'+a.id:null;const r=document.createElement('div');r.className='wzapp';
   r.innerHTML=ttUi`<span>🪟</span><b></b><button class='o'>Open</button><button class='d'>Put on the desktop</button>`;r.querySelector('b').textContent=a.name;if(k&&APPS[k].img)APPS[k].img(r.querySelector('span'));
   r.querySelector('.o').onclick=()=>{k?launch(k):lxRun({deb:a.id,name:a.name})};r.querySelector('.d').onclick=e=>{if(k&&deskAdd(k)){e.target.disabled=true;e.target.textContent='On the desktop'}};if(!k)r.querySelector('.d').remove();box.appendChild(r)});
  if(n){b.querySelector('.wzstep').textContent=(n==1?'It installed this program':'It installed these programs')+' (they are in the Start menu too):';{const z=b.querySelector('.wzbar');z&&z.remove()}}
  setTimeout(poll,5000)};
 setTimeout(poll,5000);logEvt('sys',`Started the installer ${path.at(-1)} with Wine`)}

/* opening one of these files starts the wizard (before File Explorer's own openers and dl27's for files on the disk) */
{const _op=openPath;openPath=function(path){try{if(WZ_KINDS[ext(path.at(-1))]&&!isDir(node(path))){installWizard(path);return}}catch(e){console.warn('install',e)}return _op.apply(this,arguments)}}
/* ---------- 1.5.7 (plan stage 9): .AppImage, .bin and .run: Linux programs that need no installing ----------
   They run in Linux (Debian), from where they are, as the person (rudolf-debian runfile: an AppImage is run extracted,
   as Debian has no FUSE; a .bin or .run is a program, or an installer script). "Keep it in the Start menu" adds a
   launcher of the person's own (rudolf-debian keepfile), which the Start menu lists as Debian's programs. */
async function wzLinuxFile(path,k){const nm=path.at(-1),ai=k=='appimage';const W=wzWin(path,'🐧');
 wzSub(W,ai?'A Linux program (AppImage): it runs without installing':/\.run$/i.test(nm)?'A Linux program or installer (.run)':'A Linux program or installer (.bin)');
 if(!RD){wzBody(W,ttUi`<p>Linux programs run on an installed Rudolf OS (not in a web browser).</p>`);wzFoot(W,[['Close',()=>W.close()]]);return W}
 const file=wzDiskPath(path);
 if(!file){wzBody(W,ttUi`<p>Linux cannot reach this file where it is. Move it into Downloads or Documents, then open it again.</p>`);wzFoot(W,[['Close',()=>W.close()]]);return W}
 wzBody(W,ttUi`<p class="wzwait">Checking for Linux…</p>`);
 const st=await debStatus();
 if(!st||!st.installed){wzBody(W,ttUi`<p>${ai?'AppImages':'Linux programs'} run inside Linux (Debian 13), which is not set up on this computer yet: setting it up downloads about 120 MB.</p>`);
  wzFoot(W,[['Set up Linux…',()=>{W.close();terminalApp('linux')},1],['Close',()=>W.close()]]);return W}
 const sz=wzSize(path),title=String(file).split('/').pop().replace(/\.(AppImage|bin|run)$/i,'').replace(/[-_]+/g,' ').replace(/\s*(x86[_ ]64|amd64|linux)\s*/ig,' ').trim()||nm;
 wzBody(W,ttUi`<table class='wztab'>${sz?ttUi`<tr><td>Size</td><td>${fmtB(sz)}</td></tr>`:''}<tr><td>Runs with</td><td>Linux (Debian 13), from where it is</td></tr></table>
  <p>${ai?'An AppImage holds the program and what it needs in one file: nothing is installed. It opens in its own window (the first start takes a moment while it unpacks).':'This is a Linux program, or an installer that asks its own questions. It runs in its own window.'}</p>
  <p class='wznote'>Linux programs run with your account's rights inside Linux. Run programs only from sources you trust.</p><p class='wzstep'></p>`);
 const step=t=>{const e=W.body.querySelector('.wzstep');if(e)e.textContent=t};
 const run=async()=>{try{await lxApi('debian/runfile?kind='+k+'&file='+encodeURIComponent(file));logEvt('sys',`Ran ${nm} in Linux`);step('Starting '+nm+'…'+(typeof lxAbove!='function'||lxAbove()?' It opens above the desktop in a moment.':''));setTimeout(()=>W.el.isConnected&&W.close(),4000)}catch(e){step(e.message)}};
 const keep=async()=>{try{await lxApi('debian/keepfile?file='+encodeURIComponent(file)+'&name='+encodeURIComponent(title));logEvt('sys',`Put ${nm} in the Start menu`);
   DEB.appsAt=0;await debApps().catch(()=>{});try{lxRegister()}catch(e){}step(title+' is in the Start menu now. A copy is kept with your apps, so the file in Downloads can be moved or removed.')}catch(e){step(e.message)}};
 wzFoot(W,[['Run',run,1],['Keep it in the Start menu',keep],['Cancel',()=>W.close()]]);return W}
