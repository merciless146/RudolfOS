/* ===================== Boot menu and Windows (1.2.5) =====================
   Settings › Update and recovery › Boot menu: which entry of the UEFI boot menu starts when nobody chooses, and
   how long the menu waits. rudolfd stores both in the firmware (systemd-boot's LoaderEntryDefault and
   LoaderConfigTimeout), so the disc or stick is not changed. "Restart into Windows" asks the firmware to start
   its Windows Boot Manager once (BootNext): Windows on another drive cannot be started from Rudolf OS's own menu. */
const BOOT_TITLES={'rudolf-start.conf':'Start Rudolf OS','rudolf-recovery.conf':'Recovery mode','rudolf-check.conf':'Check this disc or USB drive','rudolf-ram.conf':'Start from memory','rudolf-debug.conf':'Debug start','rudolf-noext.conf':'Start without system extensions','auto-windows':'Windows Boot Manager'};
const bootTitle=id=>BOOT_TITLES[id]||id.replace(/\.conf$/,'');
/* the entries worth offering as the default (not the firmware-setup or reboot items systemd-boot adds) */
const bootChoices=m=>(m.entries||[]).filter(e=>/^rudolf-.*\.conf$/.test(e)&&!['rudolf-debug.conf','rudolf-start.conf'].includes(e)||e=='auto-windows');   // Start Rudolf OS is "As on the disc"
function bootRestart(){try{fsFlush()}catch(e){}rdPost('power?action=reboot').catch(()=>{})}
async function bootSection(c){if(!RD)return;const box=document.createElement('div');box.className='boot30';c.appendChild(box);
 const draw=async()=>{let m;try{m=await rd('bootmenu')}catch(e){box.replaceChildren();return}
  box.innerHTML=ttUi`<h4 class='sh4'>Boot menu</h4><div class='bmb'></div>`;const b=box.querySelector('.bmb'),adm=isAdmin();
  if(!m.uefi){b.innerHTML=ttUi`<p class='msg'>This computer started in BIOS (legacy) mode. To start Windows, choose <b>Boot from hard disk</b> in the Rudolf Boot menu.</p>`;return}
  if(!m.loader){b.innerHTML=ttUi`<p class='msg'>Rudolf OS was not started from its own boot menu, so there is nothing to set here.</p>`;return}
  const ch=bootChoices(m),def=m.default||'',to=m.timeout||'';
  b.innerHTML=ttUi`<div class='r2'><label>Starts by default</label><select class='bmd'><option value=''>As on the disc (${bootTitle('rudolf-start.conf')})</option>${ch.map(e=>ttUi`<option value='${e}'>${bootTitle(e)}</option>`)}</select></div>
  <div class='r2'><label>Wait before starting</label><select class='bmt'><option value=''>As on the disc (4 seconds)</option>${[2,3,4,5,6,8,10].map(n=>ttUi`<option value='${n}'>${n} seconds</option>`)}</select></div>
  <div class='rmrow' style='justify-content:flex-start'><button class='bms'>Save</button><span class='msg bmm'></span></div>
  <p class='msg'>These choices are kept in this computer's firmware, not on the disc or stick. They apply to every Rudolf OS disc or stick started on this computer. ${m.selected?'This time Rudolf OS started with “'+bootTitle(m.selected)+'”.':''}</p><div class='bmw'></div>`;
  const sd=b.querySelector('.bmd'),st=b.querySelector('.bmt'),sv=b.querySelector('.bms');sd.value=ch.includes(def)?def:'';st.value=/^(2|3|4|5|6|8|10)$/.test(to)?to:'';
  [sd,st,sv].forEach(x=>x.disabled=!adm);
  sv.onclick=async()=>{if(!await elevate('Change the boot menu: what starts by default and how long it waits.',{fresh:'bootmenu/set'}))return;
   try{await rdPost('bootmenu/set?default='+encodeURIComponent(sd.value)+'&timeout='+encodeURIComponent(st.value));b.querySelector('.bmm').textContent=' Saved. It applies from the next start.'}catch(e){b.querySelector('.bmm').textContent=' '+e.message}};
  const wb=b.querySelector('.bmw'),sy=bootSystems(m);
  /* 1.6.3 (plan Part 12): every other system the firmware can start, on any drive -- Windows, a Linux, another */
  if(sy.length){wb.innerHTML=ttUi`<h4 class='sh4'>Other systems on this computer</h4><p class='msg'>Restart into one of them once; the next start after that comes back to Rudolf OS. Secure Boot stays as it is: the computer's own firmware checks each system it starts.</p><div class='rmrow' style='justify-content:flex-start;flex-wrap:wrap'></div>`;
   const row=wb.querySelector('.rmrow');sy.forEach(w=>{const x=document.createElement('button');x.textContent=bootNextLabel(w,sy);x.disabled=!adm;x.onclick=()=>bootNext(w);row.appendChild(x)})}
  else wb.innerHTML=ttUi`<p class='msg'>No other system was found in this computer's start-up list.</p>`;
  if(!adm){const p=document.createElement('p');p.className='msg';p.textContent='An administrator can change this.';b.appendChild(p)}};
 draw()}
{updPanel=__after(updPanel,function(c){try{bootSection(c)}catch(e){}},"boot30.js");}
/* 1.6.3 (plan Part 12): the systems, from rudolfd's list (every one), or its Windows list from a rudolfd before it */
function bootSystems(m){if(!m||!m.uefi)return[];if(Array.isArray(m.systems))return m.systems;return (m.windows||[]).map(w=>({n:w.n,title:w.title,kind:'windows'}))}
const bootName=w=>w.kind=='windows'&&/^Windows Boot Manager$/i.test(w.title)?'Windows':String(w.title||'').replace(/^./,c=>c.toUpperCase());
function bootNextLabel(w,all,icon){const nm=bootName(w),twice=all.filter(x=>bootName(x)==nm).length>1;return (icon?(w.kind=='windows'?'⊞ ':'↻ '):'')+'Restart into '+nm+(twice?' ('+w.n+')':'')}
async function bootNext(w){const nm=bootName(w);
 if(!await elevate('Restart into '+nm+': the computer starts '+w.title+' once, then Rudolf OS again as before.'))return false;
 try{await rdPost(w.kind=='windows'?'bootmenu/windows?n='+w.n:'bootmenu/next?n='+w.n)}catch(e){notify('Restart into '+nm,e.message,{kind:'error'});return false}
 notify('Restarting into '+nm,'The next start goes to '+w.title+'.');setTimeout(bootRestart,1200);return true}
/* the power menu: "Restart into ..." the first other system in the firmware's order (Settings lists all of them) */
async function bootWindowsList(){if(!RD)return[];try{return bootSystems(await rd('bootmenu'))}catch(e){return[]}}
{const _sd=shutdownDlg;shutdownDlg=function(){const r=_sd.apply(this,arguments);const o=[...document.querySelectorAll('.rmodal')].at(-1);
 bootWindowsList().then(l=>{if(!l.length||!o||!o.isConnected)return;const rb=o.querySelector("[data-a='reboot']");if(!rb)return;
  const w=l[0],nm=bootName(w),b=document.createElement('button');b.className='bmwin';b.textContent=bootNextLabel(w,[w],1);b.onclick=async e=>{e.stopPropagation();if(!SESSION)window.__elevTrust=0;   /* (1.6.5: at the sign-in screen always asked: a permission given before signing out counts no more) */
   if(!await elevate('Restart into '+nm+': the computer starts '+w.title+' once.'))return;
   try{await rdPost(w.kind=='windows'?'bootmenu/windows?n='+w.n:'bootmenu/next?n='+w.n)}catch(x){o.querySelector('.rmmsg').textContent=x.message;return}rb.click()};rb.after(b)});return r}}
