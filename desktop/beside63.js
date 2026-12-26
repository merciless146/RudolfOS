/* ===== Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 12, item 3; the owner, 2026-11-29 and 2026-12-01: "Implement"): installing Rudolf OS
   beside the other systems on a drive, and removing it from one =====
   Settings › Update and recovery, on each internal drive with other systems on it: "Install beside…" (the plan, a dry run that
   writes nothing, shown whole; the size Rudolf OS takes, from 16 GB to the free area, the rest left free right after it to grow
   into later; then the install, as a job, its messages shown), and on a drive with Rudolf OS beside other systems "Remove Rudolf
   OS from this drive…". rudolfd's install/beside-plan, install/beside and install/beside-remove (the disk's name sent twice, and an
   administrator's name and password, checked by rudolfd); the drives helper runs install.sh beside as root. Native Settings opens
   the same windows in a page of one action ("storgo beside DISK", "storgo besiderm DISK"), so they look and work the same.
   1.6.4 (docs/plan-1.6.4.md Part 5, item 3; built by Claude in Freebuff's place): "Encrypt Rudolf OS's partition", off by default.
   Ticked, the passphrase twice (at least 8 characters, one line, Install here's wording), sent as encrypt=1 with {"k"} beside the
   administrator's {"n","p"}, never in the address, the fields cleared once sent; RUDOLFDATA alone is encrypted, RUDOLFBOOT stays
   unencrypted (the firmware reads it first; signed files only). When the job ends: the recovery key (install/recovery-key), typed
   back through install/recovery-test?disk=D&part=N, N the RUDOLFDATA partition the plan named (fde64.js's fdeKeySteps), then the
   last page. The window does not close while the job runs, and asks first with the key not checked. */
window.__beside63=1;
/* the drive's plan, from its own lines (beside.sh): its parts, the size Rudolf OS can take, whether it can be done */
function besideParse(t){const o={can:/\nThe plan can be done\./.test('\n'+t),max:0,min:16,parts:[]};const m=/can take from (\d+) GB to (\d+) GB of it/.exec(t);if(m){o.min=+m[1];o.max=+m[2]}
 String(t).split('\n').forEach(l=>{const p=/^part (\d+) (\d+) (\d+) (\S+) (RUDOLF\w+)$/.exec(l);if(p)o.parts.push({n:+p[1],name:p[5]})});return o}
/* what the person reads: the plan without the lines meant for install.sh */
const besideText=t=>String(t||'').split('\n').filter(l=>!/^(part|table) /.test(l)).join('\n').trim();
/* (1.6.4 Part 5, item 3: the words of the encryption's choice; the passphrase's as Install here's, fde64.js) */
const BS_ENC_WHAT="Rudolf OS's own partition (RUDOLFDATA: its system, settings and every account's folder) is encrypted with LUKS2. Its passphrase is asked at every start of Rudolf OS; the other systems start as before and are not touched.";
const BS_ENC_BOOT="RUDOLFBOOT, the start-up partition, stays unencrypted: the firmware reads it before anything is unlocked. It holds only signed files and the public certificate, never a key.";
/* a job's messages into PRE until it ends; its status */
function besideJob(pre){return new Promise(res=>{pre.style.display='block';const iv=setInterval(async()=>{try{const j=await rd('job');pre.textContent=j.log||'';pre.scrollTop=pre.scrollHeight;if(!j.running&&j.status>=0){clearInterval(iv);res(j)}}catch(e){}},1000)})}
async function besideDlg(name){
 const W=win('Install beside the other systems','💽',600,typeof FDE_MIN=='number'?640:560);const b=W.body;b.style.padding='14px';
 const h=document.createElement('p');h.textContent=`Rudolf OS goes into the free space on ${name}, in partitions of its own. The other systems' partitions are never written: room is made in them first, with their own tools (Windows: Disk Management › Shrink Volume).`;
 const pre=document.createElement('pre');pre.className='bsplan';pre.style.cssText='white-space:pre-wrap;font-size:12px;max-height:260px;overflow:auto;background:var(--bg2,#0001);padding:8px;border-radius:6px';pre.textContent='Reading the drive…';
 const row=document.createElement('div');row.className='r2 bssz';row.style.display='none';
 const lb=document.createElement('label');lb.textContent='Space for Rudolf OS';const sw=document.createElement('div');
 const inp=document.createElement('input');inp.type='number';inp.className='bssize';inp.step='1';inp.style.width='7em';inp.setAttribute('aria-label','Space for Rudolf OS, in GB');
 const gb=document.createElement('span');gb.textContent=' GB ';const ag=document.createElement('button');ag.className='bsagain';ag.textContent='Show the plan with this size';
 const note=document.createElement('div');note.className='msg';note.textContent="Make all the room you want in Windows first. Rudolf OS can grow later only into free space left right after it; space you free in Windows later lands before it and cannot be used.";
 sw.append(inp,gb,ag,note);row.append(lb,sw);
 const jl=document.createElement('pre');jl.className='bsjob';jl.style.cssText='display:none;white-space:pre-wrap;font-size:12px;max-height:200px;overflow:auto';
 const bar=document.createElement('div');bar.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:12px';
 const cancel=document.createElement('button');cancel.textContent='Close';cancel.onclick=()=>W.close();
 const go=document.createElement('button');go.className='bsgo pri';go.textContent='Install beside…';go.disabled=true;bar.append(cancel,go);
 /* (1.6.4 Part 5, item 3) the encryption's choice */
 const ec=document.createElement('div');ec.className='bsencrow';ec.style.cssText='display:none;flex:none;margin-top:6px';pre.style.minHeight='5.5em';
 const el=document.createElement('label');el.className='ck';const eb=document.createElement('input');eb.type='checkbox';eb.className='bsenc';el.append(eb," Encrypt Rudolf OS's partition");
 const ew=document.createElement('div');ew.className='msg bsencw';ew.textContent=BS_ENC_WHAT+' '+(typeof FDE_COST=='string'?FDE_COST:'');
 const eboot=document.createElement('div');eboot.className='msg bsencboot';eboot.style.margin='6px 0';eboot.textContent=BS_ENC_BOOT;
 const ef=document.createElement('div');ef.className='bsencf';ef.style.display='none';
 const mkf=(lbl,cls)=>{const r=document.createElement('div');r.className='r2';const l=document.createElement('label');l.textContent=lbl;const d=document.createElement('div');const i=document.createElement('input');i.type='password';i.className=cls;i.autocomplete='off';i.spellcheck=false;i.setAttribute('aria-label',lbl);i.style.width='16em';d.append(i);r.append(l,d);return [r,i]};
 const [er1,ep1]=mkf('Passphrase','bsp1'),[er2,ep2]=mkf('Again','bsp2');
 const BMIN=typeof FDE_MIN=='number'?FDE_MIN:8;
 const ent=document.createElement('div');ent.className='msg';ent.textContent=`At least ${BMIN} characters. A sentence of a few words is easy to remember and hard to guess.`;
 const em=document.createElement('div');em.className='msg bsm';em.style.color='#dc2626';
 ef.prepend(eboot);ef.append(er1,er2,ent);ec.append(el,ew,ef,em);
 const wipe=()=>{ep1.value='';ep2.value=''};
 eb.onchange=()=>{ef.style.display=eb.checked?'':'none';em.textContent='';if(!eb.checked)wipe();else setTimeout(()=>{try{ep1.focus()}catch(e){}},30)};
 if(typeof FDE_MIN=='number')ec.style.display='block';   /* (an older page without fde64.js: the plain install only) */
 const lv=document.createElement('p');lv.className='bslive';lv.hidden=true;lv.style.cssText='flex:none;font-weight:600;margin:8px 0';lv.textContent='This start of Rudolf OS keeps nothing, so it has no room to download what is installed. First choose Keep my files on this drive in Settings › Storage and backup, restart from the stick, then come back here.';
 b.append(h,pre,row,lv,ec,jl,bar);
 const S={stage:'ask',checked:false};
 W.onclose=()=>{wipe();if(W._ok)return;
  if(S.stage=='job'){notify('Install beside','The installation is running. This window shows the recovery key when it ends.',{kind:'error'});return false}
  if((S.stage=='key'||S.stage=='type')&&!S.checked){sdlg(W,'The recovery key is not checked',"Without it, a forgotten passphrase means nobody can read Rudolf OS's files on "+name+". It can be shown again until this computer restarts.",[['Keep it open'],['Close anyway',()=>{W._ok=1;W.close()},1]]);return false}};
 let plan=null;
 const read=async size=>{go.disabled=true;pre.textContent='Reading the drive…';try{const r=await rd(`install/beside-plan?disk=${encodeURIComponent(name)}`+(size?'&size='+size:''));
  plan=besideParse(r.plan||'');pre.textContent=besideText(r.plan)||'The drive could not be read.';
  if(plan.max>=plan.min){row.style.display='';inp.min=plan.min;inp.max=plan.max;if(!size)inp.value=plan.max}
  /* (1.6.5) a live start has no files of its own to download the release into (besideinst.sh, 15): said here, not after the passwords */
  let live=false;try{live=!!(await rd('info')).live}catch(e){}
  lv.hidden=!live;go.disabled=!r.can||live}catch(e){pre.textContent=e.message}};
 ag.onclick=()=>{const v=Math.floor(+inp.value);if(!(v>=plan.min&&v<=plan.max))return notify('Install beside',`Choose from ${plan.min} to ${plan.max} GB.`,{kind:'error'});read(v)};
 go.onclick=()=>{const v=Math.floor(+inp.value)||0,size=plan&&v&&v<plan.max?v:0,enc=eb.checked;em.textContent='';
  /* (1.6.4 Part 5, item 3) the passphrase checked here first, as Install here's */
  if(enc){const a=ep1.value;
   if(a.length<BMIN){em.textContent=`The passphrase is too short: at least ${BMIN} characters.`;return ep1.focus()}
   if(/[\r\n]/.test(a)){em.textContent='The passphrase is one line.';return ep1.focus()}
   if(a!==ep2.value){em.textContent='The two passphrases are not the same.';ep2.value='';return ep2.focus()}}
  const dp=plan&&plan.parts.find(x=>x.name=='RUDOLFDATA'),pn=dp?dp.n:0;
  sdlg(W,`Install Rudolf OS beside the other systems on ${name}${enc?', encrypted':''}?`,`Rudolf OS's partitions are added in the free space${size?` (${size} GB, the rest left free)`:''}, and Rudolf OS starts first.${enc?" Its own partition is encrypted: its passphrase is asked at every start of Rudolf OS.":''} Nothing of the other systems is written. Back them up first; with BitLocker, note its recovery key. Keep the computer on power while it installs.`,[['Cancel'],['Install beside',async()=>{
   if(enc&&(ep1.value.length<BMIN||ep1.value!==ep2.value)){em.textContent='Type the passphrase twice.';return}
   const cr=await elevate(`Install Rudolf OS beside the other systems on ${name}`,{cred:true});if(!cr)return;
   go.disabled=true;ag.disabled=true;inp.disabled=true;eb.disabled=ep1.disabled=ep2.disabled=true;
   const body={n:cr.n||'',p:cr.p||''};if(enc)body.k=ep1.value;
   try{await rd(`install/beside?disk=${encodeURIComponent(name)}&confirm=${encodeURIComponent(name)}`+(size?'&size='+size:'')+(enc?'&encrypt=1':''),{method:'POST',body:JSON.stringify(body)});
    body.k='';body.p='';wipe();if(enc)S.stage='job';
    const j=await besideJob(jl);const ok=j.status==0;
    if(enc){if(!ok){S.stage='failed';W._ok=1}else{
     notify('Rudolf OS is installed beside the other systems','Write down the recovery key shown, then restart.',{kind:'info'});
     return fdeKeySteps(b,S,`install/recovery-test?disk=${encodeURIComponent(name)}&part=${pn}`,fdeT("Rudolf OS is beside the other systems on {d}, its partition encrypted. Write this key down now and keep it somewhere other than this computer: it opens Rudolf OS's partition if the passphrase is forgotten.",name),()=>besideDone(W,b,S,name))}}
    notify(ok?'Rudolf OS is installed beside the other systems':'Rudolf OS was not installed',ok?'Remove the USB stick and restart: Rudolf OS starts first.':((j.log||'').trim().split('\n').pop()||''),{kind:ok?'info':'error'});
    if(ok)sdlg(W,'Rudolf OS is installed',`Remove the USB stick, then restart the computer. Rudolf OS starts first; the other systems stay in the firmware's boot menu and in Settings › Update and recovery › Restart into.`,[['Later'],['Restart now',()=>{try{fsFlush()}catch(e){}setTimeout(()=>rdPost('power?action=reboot').catch(()=>{}),800)},1]])}
   catch(e){body.k='';body.p='';wipe();S.stage='ask';go.disabled=ag.disabled=inp.disabled=false;eb.disabled=ep1.disabled=ep2.disabled=false;if(enc)em.textContent=e.message;notify('Install beside',e.message,{kind:'error'})}},1]])};
 read(0);return W}
/* (1.6.4 Part 5, item 3) the encrypted install's last page, once the recovery key has been typed back */
function besideDone(W,b,S,name){S.stage='done';W._ok=1;
 const h=document.createElement('h3');h.textContent='Rudolf OS is installed';h.style.margin='0 0 8px';
 const s=document.createElement('p');s.className='fdeok';s.textContent="✓ The recovery key opens Rudolf OS's partition.";
 const s2=document.createElement('p');s2.textContent=`Remove the USB stick, then restart the computer. Rudolf OS starts first and asks for its passphrase; the other systems stay in the firmware's boot menu and in Settings › Update and recovery › Restart into.`;
 const s3=document.createElement('p');s3.className='msg bsencboot';s3.textContent=BS_ENC_BOOT;
 const bb=document.createElement('div');bb.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:12px';
 const l=document.createElement('button');l.textContent='Later';l.onclick=()=>W.close();
 const r=document.createElement('button');r.className='pri';r.textContent='Restart now';r.onclick=()=>{try{fsFlush()}catch(e){}setTimeout(()=>rdPost('power?action=reboot').catch(()=>{}),800)};
 bb.append(l,r);b.replaceChildren(h,s,s2,s3,bb)}
async function besideRmDlg(name){
 const W=win('Remove Rudolf OS from this drive','💽',560,420);const b=W.body;b.style.padding='14px';
 const p=document.createElement('p');p.textContent=`Rudolf OS's own partitions on ${name} (its start-up files, its boot image, and RUDOLFDATA with its system, settings and files) are erased and taken out of the partition table. The other systems' partitions are not written. The space is left unallocated: Windows can make a new volume of it in Disk Management; Extend Volume reaches it only when nothing lies between, and on most computers Windows' recovery partition does.`;
 const jl=document.createElement('pre');jl.className='bsjob';jl.style.cssText='display:none;white-space:pre-wrap;font-size:12px;max-height:200px;overflow:auto';
 const bar=document.createElement('div');bar.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:12px';
 const cancel=document.createElement('button');cancel.textContent='Close';cancel.onclick=()=>W.close();
 const go=document.createElement('button');go.className='bsrm';go.textContent='Remove Rudolf OS…';bar.append(cancel,go);b.append(p,jl,bar);
 go.onclick=()=>sdlg(W,`Erase Rudolf OS from ${name}?`,'Everything Rudolf OS keeps on this drive is erased, and cannot be brought back. Copy your files elsewhere first.',[['Cancel'],['Erase Rudolf OS',async()=>{
  const cr=await elevate(`Remove Rudolf OS from ${name}`,{cred:true});if(!cr)return;go.disabled=true;
  try{await rd(`install/beside-remove?disk=${encodeURIComponent(name)}&confirm=${encodeURIComponent(name)}`,{method:'POST',body:JSON.stringify({n:cr.n||'',p:cr.p||''})});
   const j=await besideJob(jl);notify(j.status==0?'Rudolf OS was removed':'Rudolf OS was not removed',((j.log||'').trim().split('\n').pop()||''),{kind:j.status==0?'info':'error'})}
  catch(e){notify('Remove Rudolf OS',e.message,{kind:'error'})}},1]]);
 return W}
/* the buttons, on Update and recovery's list of drives (settings25.js draws it, then this adds to each row) */
if(typeof updPanel=='function')updPanel=__after(updPanel,function(c){if(typeof RD=='undefined'||!RD)return;const box=c.querySelector('.dsk');if(!box)return;
 let disks=null,info=null,busy=false;
 const add=async()=>{if(busy||!box.isConnected)return;busy=true;try{if(!disks){disks=(await rd('disks')).disks||[];info=await rd('info')}const sd=typeof instStartDisk=='function'?instStartDisk(info):'';
  box.querySelectorAll(':scope > .acr').forEach(r=>{if(r.dataset.bs63)return;const t=r.firstChild&&r.firstChild.textContent||'';const k=disks.find(x=>t.includes(' '+x.name+' — '));if(!k)return;r.dataset.bs63='1';
   if(k.removable||k.name==sd)return;
   const mine=k.partitions.some(x=>x.label=='RUDOLFBOOT')&&k.partitions.some(x=>x.label=='RUDOLFDATA');
   const others=k.partitions.some(x=>!/^RUDOLF/.test(x.label||''));
   if(mine){const x=document.createElement('button');x.className='bsrm63';x.textContent='Remove Rudolf OS from this drive…';x.onclick=async()=>{if(await elevate(`Remove Rudolf OS from ${k.name}`))besideRmDlg(k.name)};r.insertBefore(x,r.lastChild)}
   else if(others){const x=document.createElement('button');x.className='bs63';x.textContent='Install beside…';x.title='Rudolf OS in the free space beside the systems already on this drive';x.onclick=async()=>{if(await elevate(`Install Rudolf OS beside the other systems on ${k.name}`))besideDlg(k.name)};r.insertBefore(x,r.lastChild)}})}catch(e){}busy=false};
 new MutationObserver(add).observe(box,{childList:true})},'beside63.js');
