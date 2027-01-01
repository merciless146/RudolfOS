/* ===== Rudolf OS 1.6.5: Windows programs run from where they are, and Uninstall for them and for Debian's apps (the owner's Asus, 2027-01-01:
   Starport's Uninstall.exe, opened in "Wine's C: drive", was copied into Downloads first, where .EXE is not allowed; and its Start menu row had no
   Uninstall) =====
   An .exe, .msi, .bat or .lnk in Wine's C: drive is run by Wine in its own folder (install56.js's window asks first). It is never copied out: an
   uninstaller takes the folder it is in for the program's, and would empty Downloads.
   Uninstall… on a Windows program runs the uninstaller in its folder; without one, Wine's own list of programs or its folder. On an app of
   Debian's: what goes with it is said (debian/uninfo), then removed (debian/undeb). Tests: iso/qt/shell2/uninst165_t.js, iso/qt/host/undeb165_t.sh ===== */
const WINRUN=/\.(exe|msi|bat|cmd|lnk)$/i,UNEXE=/^(un(inst(all(er)?)?|wise)[\w .-]*|unins\d+)\.exe$/i;
/* a file of Wine's C:, by the name Linux has for it; '' when it is not one */
function wineLx(p){const h=WINEC.home,c=WINEC.p;return c&&h&&p.startsWith(c+'/')&&c.startsWith(h+'/')?'/home/rudolf'+p.slice(h.length):''}
function wineRunFile(p,size){const f=wineLx(p);if(!f)return null;const nm=p.split('/').pop();if(UNEXE.test(nm))return wineUnRun(nm.replace(/\.exe$/i,''),p);return wzExe([nm],{file:f,size})}
/* the uninstaller at p of the program called name */
function wineUnRun(name,p,x){const W=wzWin([name],'🪟');W.setTitle?W.setTitle('Uninstall '+name):0;wzSub(W,'A Windows uninstaller');
 wzBody(W,ttUi`<p>${x?`${name} has its own uninstaller.`:'This removes the program it belongs to.'} It opens in its own window: answer its questions there.</p><table class='wztab'><tr><td>Runs</td><td style='overflow-wrap:anywhere'>${p.slice((WINEC.p||'').length+1)}</td></tr></table>`);
 wzFoot(W,[['Uninstall',()=>wineUnGo(W,name,p,x),1],['Cancel',()=>W.close()]]);return W}
async function wineUnGo(W,name,p,x){const wine=wzWine();if(!wine){wzBody(W,ttUi`<p>Wine is not installed, or its launcher was not found. Open Settings › Apps › Linux and check Wine.</p>`);wzFoot(W,[['Close',()=>W.close()]]);return}
 const b=wzBody(W,ttUi`<p class='wzstep'>The uninstaller is starting. Answer its questions in its own window.</p>`);wzFoot(W,[['Close',()=>W.close()]]);
 try{await lxApi('debian/launch?id='+encodeURIComponent(wine.deb)+'&file='+encodeURIComponent(wineLx(p)))}catch(e){b.querySelector('.wzstep').textContent=e.message;return}
 logEvt('sys',`Started the uninstaller of ${name} with Wine`);if(!x)return;
 const t0=Date.now();const poll=async()=>{if(!W.el.isConnected||Date.now()-t0>36e5)return;DEB.appsAt=0;DEB.st=null;const a=await debApps().catch(()=>null);
  if(a&&DEB.st&&!a.some(q=>q.id==x.deb)){try{lxRegister()}catch(e){}b.querySelector('.wzstep').textContent=name+' is uninstalled.';return}setTimeout(poll,4000)};setTimeout(poll,4000)}
/* Uninstall… of a Windows program in the Start menu: x its launcher (wdir: its folder in Wine's C:) */
async function wineUninstall(x){const root=await winePlace(),dir=root?root+(x.wdir?'/'+x.wdir:''):'';let L=[];
 if(x.wdir&&!/^windows(\/|$)/i.test(x.wdir))try{L=((await rd('fs/list?path='+encodeURIComponent(dir))).items||[]).filter(i=>!i.dir&&!i.bad&&UNEXE.test(i.name))}catch(e){}
 if(L.length)return wineUnRun(x.name,dir+'/'+L.sort((a,b)=>a.name.length-b.name.length)[0].name,x);
 const W=wzWin([x.name],'🪟');wzSub(W,'A Windows program');wzBody(W,ttUi`<p>${x.name} has no uninstaller in its folder. Wine’s own list may have it: choose the program there, then Remove.</p><p>If it is not in that list either, it is removed by deleting its folder.</p>`);
 wzFoot(W,[['Open Wine’s list',()=>{W.close();wineUnGo(wzWin([x.name],'🪟'),x.name,root+'/windows/system32/uninstaller.exe',x)},1],...(x.wdir?[['Show its folder',()=>{W.close();explorer().openRemote(wineRemote(root,dir))}]]:[]),['Cancel',()=>W.close()]]);return W}
/* …of an app of Debian's: its package, and what cannot stay without it */
async function debUninstall(x){const W=wzWin([x.name],'🐧');wzSub(W,'An app of Linux (Debian 13)');wzBody(W,ttUi`<p class='wzwait'>Looking up its package…</p>`);wzFoot(W,[['Close',()=>W.close()]]);
 let i;try{i=await lxApi('debian/uninfo?id='+encodeURIComponent(x.deb))}catch(e){wzBody(W,ttUi`<p>${e.message}</p>`);return W}
 if(!W.el.isConnected)return W;const also=i.also||[];
 wzBody(W,ttUi`<table class='wztab'><tr><td>Package</td><td>${i.package}</td></tr></table>${also.length?ttUi`<p class='wzerr'>${also.length==1?'This goes with it':'These go with it'}: ${also.join(', ')}</p>`:''}<p>It is removed for every account on this computer. Your files and its settings stay.</p>`);
 wzFoot(W,[['Uninstall',async()=>{if(!isAdmin()&&!await elevate('Uninstall '+x.name))return;
  const b=wzBody(W,ttUi`<p class='wzstep'>Uninstalling…</p><details><summary>Details</summary><pre class='wzlog'></pre></details>`),s=b.querySelector('.wzstep'),g=b.querySelector('.wzlog');wzFoot(W,[]);
  try{await lxApi('debian/undeb?id='+encodeURIComponent(x.deb)+'&also='+also.length)}catch(e){s.textContent=e.message;wzFoot(W,[['Close',()=>W.close()]]);return}
  const j=await lxJobWait(l=>{g.textContent+=l+'\n'});DEB.appsAt=0;await debApps().catch(()=>[]);try{lxRegister()}catch(e){}
  s.textContent=j.status==0?x.name+' is uninstalled.':x.name+' could not be uninstalled: '+((j.log||'').trim().split('\n').filter(l=>/^E:|rudolf-debian/.test(l)).pop()||(j.log||'').trim().split('\n').pop()||'');if(j.status==0)logEvt('sys',`Uninstalled ${x.name}`);wzFoot(W,[['Close',()=>W.close(),1]])},1],['Cancel',()=>W.close()]]);return W}
/* what Uninstall… does for a launcher of Debian's list; null: none (an AppImage kept in the menu, Wine itself) */
function lxUnFor(x){return!x.deb?()=>lxUninstall(x):x.wine?()=>wineUninstall(x):x.sys?()=>debUninstall(x):null}
