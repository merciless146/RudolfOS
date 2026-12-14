/* ===== 1.2.4: keep files on the USB stick Rudolf OS runs from =====
   A stick written from the disc image (Rufus, Etcher) runs live: nothing is kept. rudolfd (GET keepfiles,
   POST keepfiles: keepfiles.sh) adds the RUDOLFDATA partition in the free space after the image while Rudolf OS
   runs; the live session's files move onto it at the next restart. Offered once after signing in on such a
   stick, and always in Settings > Storage and backup. */
window.__keep29=1;
async function kfStatus(){if(!RD)return null;try{return await rd('keepfiles')}catch(e){return null}}
function kfRestart(){try{fsFlush()}catch(e){}rdPost('power?action=reboot').catch(()=>{})}
async function kfMake(W,done){
 if(!await elevate('Keep files on this drive: Rudolf OS adds a RUDOLFDATA partition in its free space.',{fresh:'keepfiles'}))return;
 const o=document.createElement('div');o.className='rmodal';
 o.innerHTML=ttUi`<div class='rmbox' role='alertdialog' aria-label='Keep files on this drive' style='max-width:540px'><h3>💾 Keeping your files on this drive</h3><pre class='kfl' style='max-height:180px;overflow:auto;white-space:pre-wrap;background:rgba(0,0,0,.25);padding:8px;font-size:12px'>Starting…</pre><div class='rmrow'><button class='c' disabled>Close</button><button class='pri rs' disabled>Restart now</button></div></div>`;
 document.body.appendChild(o);const L=o.querySelector('.kfl');
 o.querySelector('.c').onclick=()=>o.remove();o.querySelector('.rs').onclick=()=>{o.remove();kfRestart()};
 try{await rdPost('keepfiles')}catch(e){L.textContent=e.message||'Could not start.';o.querySelector('.c').disabled=false;return}
 for(;;){await new Promise(r=>setTimeout(r,700));let j;try{j=await rd('job')}catch(e){continue}
  L.textContent=(j.log||'').trim()||'Working…';L.scrollTop=L.scrollHeight;
  if(!j.running){o.querySelector('.c').disabled=false;if(j.status==0){o.querySelector('.rs').disabled=false;o.querySelector('.rs').focus();
    notify('Your files will be kept','Restart Rudolf OS to finish: everything you made in this session moves onto the drive.',{action:kfRestart})}
   done&&done();return}}}
/* (1.6.3) the one question a live start asks: install Rudolf OS on this computer, keep the files on the stick, or not now.
   Either choice is offered only when it can be done (the computer has a disk of its own; the stick has free space). */
function kfOffer(s,inst){
 const keep=!!(s&&s.possible),o=document.createElement('div');o.className='rmodal';
 o.innerHTML=ttUi`<div class='rmbox' role='alertdialog' aria-label='Rudolf OS is running from this drive' style='max-width:520px'><h3>${inst?'💽 Rudolf OS is running from a USB stick':'💾 Keep your files on this USB stick?'}</h3>
<p>Rudolf OS is running <b>live</b>: your files, settings and apps are lost when you shut down.</p>
${inst?ttUi`<p><b>Install it on this computer</b> to use it every day without the stick (the computer's disk is erased first; Settings › Update and recovery says which disk and asks again).</p>`:''}
${keep?ttUi`<p class='kfk'><b>Keep my files on this stick</b>: the <b></b> of free space after Rudolf OS keeps everything, and lets you install apps such as Roblox (Sober). Rudolf OS itself is not changed.</p>`:''}
<p class='msg'>You can also do this later in Settings › ${inst?'Update and recovery, or ':''}Storage and backup.</p>
<div class='rmrow'><button class='c'>Not now</button>${keep?ttUi`<button class='${inst?'':'pri '}ok'>Keep my files…</button>`:''}${inst?ttUi`<button class='pri in'>Install on this computer…</button>`:''}</div></div>`;
 if(keep)o.querySelector('.kfk b+b').textContent=fmtB(s.freeBytes);
 o.querySelector('.c').onclick=()=>{o.remove();try{localStorage.setItem('rudolf.kfAsked','1')}catch(e){}};
 if(keep)o.querySelector('.ok').onclick=()=>{o.remove();kfMake(null)};
 if(inst)o.querySelector('.in').onclick=()=>{o.remove();kfInstall()};
 document.body.appendChild(o);o.querySelector(inst?'.in':'.ok').focus()}
/* Settings › Update and recovery, scrolled to Install Rudolf OS on this computer */
function kfInstall(){settings('upd');let n=0;const go=()=>{const h=[...document.querySelectorAll('.updx h4')].find(x=>/^Install Rudolf OS/.test(x.textContent));if(h){h.scrollIntoView({block:'start'});return}if(++n<40)setTimeout(go,150)};setTimeout(go,150)}
/* a live start (not an installed one) on a computer with a disk of its own (4 GB or more, not the drive it started from) */
async function kfCanInstall(){if(!RD)return false;try{const i=await rd('info');if(!i.live||i.recovery)return false;const sd=typeof instStartDisk=='function'?instStartDisk(i):'';
 const d=await rd('disks');return (d.disks||[]).some(k=>!k.removable&&k.bytes>4e9&&k.name!=sd)}catch(e){return false}}
/* once per start, after signing in, when the drive can keep files or Rudolf OS can be installed, and nobody said "Not now" */
(function kfTick(){if(!RD)return;if(typeof USER=='undefined'||!USER||window.LOCKED){setTimeout(kfTick,4000);return}
 let asked=false;try{asked=!!localStorage.getItem('rudolf.kfAsked')}catch(e){}
 if(asked||!isAdmin())return;
 setTimeout(async()=>{const s=await kfStatus(),inst=await kfCanInstall();if(s&&s.possible||inst)kfOffer(s,inst)},6000)})();
async function kfSection(c){
 if(!RD)return;const box=document.createElement('div');box.className='kf29';c.appendChild(box);
 const draw=async()=>{const s=await kfStatus();if(!box.isConnected||!s)return;
  if(!s.possible&&!s.pending&&/already keeps/.test(s.reason||'')){box.replaceChildren();return}
  box.innerHTML=ttUi`<h4 class='sh4'>Keep files on this drive</h4><p class='msg kft'></p><div class='rmrow' style='justify-content:flex-start'></div>`;
  const t=box.querySelector('.kft'),row=box.querySelector('.rmrow');
  if(s.pending){t.textContent='Ready: restart Rudolf OS to finish. Everything you made in this session moves onto the drive.';const b=document.createElement('button');b.className='pri';b.textContent='Restart now';b.onclick=kfRestart;row.appendChild(b);return}
  if(s.possible){t.textContent=`Rudolf OS is running live. This drive has ${fmtB(s.freeBytes)} of free space after Rudolf OS: use it to keep your files, settings and apps. Rudolf OS itself is not changed.`;
   const b=document.createElement('button');b.className='pri';b.textContent='Keep my files on this drive…';b.disabled=!isAdmin();b.onclick=()=>kfMake(null,draw);row.appendChild(b);return}
  t.textContent='Your files cannot be kept on this drive: '+(s.reason||'unknown reason')+'.'};
 draw()}
if(typeof storPanel=='function'){storPanel=__after(storPanel,function(c){try{kfSection(c)}catch(e){}},"keep29.js");}
