/* ===== Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 12, item 3; the owner, 2026-11-29 and 2026-12-01: "Implement"): installing Rudolf OS
   beside the other systems on a drive, and removing it from one =====
   Settings › Update and recovery, on each internal drive with other systems on it: "Install beside…" (the plan, a dry run that
   writes nothing, shown whole; the size Rudolf OS takes, from 16 GB to the free area, the rest left free right after it to grow
   into later; then the install, as a job, its messages shown), and on a drive with Rudolf OS beside other systems "Remove Rudolf
   OS from this drive…". rudolfd's install/beside-plan, install/beside and install/beside-remove (the disk's name sent twice, and an
   administrator's name and password, checked by rudolfd); the drives helper runs install.sh beside as root. Native Settings opens
   the same windows in a page of one action ("storgo beside DISK", "storgo besiderm DISK"), so they look and work the same. */
window.__beside63=1;
/* the drive's plan, from its own lines (beside.sh): its parts, the size Rudolf OS can take, whether it can be done */
function besideParse(t){const o={can:/\nThe plan can be done\./.test('\n'+t),max:0,min:16,parts:[]};const m=/can take from (\d+) GB to (\d+) GB of it/.exec(t);if(m){o.min=+m[1];o.max=+m[2]}
 String(t).split('\n').forEach(l=>{const p=/^part (\d+) (\d+) (\d+) (\S+) (RUDOLF\w+)$/.exec(l);if(p)o.parts.push({n:+p[1],name:p[5]})});return o}
/* what the person reads: the plan without the lines meant for install.sh */
const besideText=t=>String(t||'').split('\n').filter(l=>!/^(part|table) /.test(l)).join('\n').trim();
/* a job's messages into PRE until it ends; its status */
function besideJob(pre){return new Promise(res=>{pre.style.display='block';const iv=setInterval(async()=>{try{const j=await rd('job');pre.textContent=j.log||'';pre.scrollTop=pre.scrollHeight;if(!j.running&&j.status>=0){clearInterval(iv);res(j)}}catch(e){}},1000)})}
async function besideDlg(name){
 const W=win('Install beside the other systems','💽',600,560);const b=W.body;b.style.padding='14px';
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
 b.append(h,pre,row,jl,bar);
 let plan=null;
 const read=async size=>{go.disabled=true;pre.textContent='Reading the drive…';try{const r=await rd(`install/beside-plan?disk=${encodeURIComponent(name)}`+(size?'&size='+size:''));
  plan=besideParse(r.plan||'');pre.textContent=besideText(r.plan)||'The drive could not be read.';
  if(plan.max>=plan.min){row.style.display='';inp.min=plan.min;inp.max=plan.max;if(!size)inp.value=plan.max}
  go.disabled=!r.can}catch(e){pre.textContent=e.message}};
 ag.onclick=()=>{const v=Math.floor(+inp.value);if(!(v>=plan.min&&v<=plan.max))return notify('Install beside',`Choose from ${plan.min} to ${plan.max} GB.`,{kind:'error'});read(v)};
 go.onclick=()=>{const v=Math.floor(+inp.value)||0,size=plan&&v&&v<plan.max?v:0;
  sdlg(W,`Install Rudolf OS beside the other systems on ${name}?`,`Rudolf OS's partitions are added in the free space${size?` (${size} GB, the rest left free)`:''}, and Rudolf OS starts first. Nothing of the other systems is written. Back them up first; with BitLocker, note its recovery key. Keep the computer on power while it installs.`,[['Cancel'],['Install beside',async()=>{
   const cr=await elevate(`Install Rudolf OS beside the other systems on ${name}`,{cred:true});if(!cr)return;
   go.disabled=true;ag.disabled=true;inp.disabled=true;
   try{await rd(`install/beside?disk=${encodeURIComponent(name)}&confirm=${encodeURIComponent(name)}`+(size?'&size='+size:''),{method:'POST',body:JSON.stringify({n:cr.n||'',p:cr.p||''})});
    const j=await besideJob(jl);const ok=j.status==0;
    notify(ok?'Rudolf OS is installed beside the other systems':'Rudolf OS was not installed',ok?'Remove the USB stick and restart: Rudolf OS starts first.':((j.log||'').trim().split('\n').pop()||''),{kind:ok?'info':'error'});
    if(ok)sdlg(W,'Rudolf OS is installed',`Remove the USB stick, then restart the computer. Rudolf OS starts first; the other systems stay in the firmware's boot menu and in Settings › Update and recovery › Restart into.`,[['Later'],['Restart now',()=>{try{fsFlush()}catch(e){}setTimeout(()=>rdPost('power?action=reboot').catch(()=>{}),800)},1]])}
   catch(e){notify('Install beside',e.message,{kind:'error'})}},1]])};
 read(0);return W}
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
