/* ===================== USB sticks: make one, back up to one, restore from one (1.2.5) =====================
   Settings › Update and recovery (Make a stick; 1.6.3) and Storage and backup (Back up to a USB stick):
   - Make a Rudolf OS USB stick: rudolfd's mkstick (mkstick.sh) writes this Rudolf OS (or a downloaded image) to
     a USB stick or memory card, reads it back to check it, adds RUDOLFDATA, and copies the installed updates and,
     if asked, this session's files and settings. An administrator confirms by typing the stick's size.
   - Back up to a USB stick: the same backup as "Back up everything…", written into RUDOLF-BACKUP on a plugged-in
     drive with a .sha256 file beside it.
   First start: "Restore from a backup" finds those backups on plugged-in drives and refuses a damaged one. */
const STK={BDIR:'RUDOLF-BACKUP'};
const stkGB=b=>(b/1e9).toFixed(1)+' GB';
/* the whole drive Rudolf OS started from ('/dev/sdb1' -> 'sdb') */
const stkDisk=dev=>{const m=String(dev||'').replace(/^\/dev\//,'');return /^(nvme\d+n\d+|mmcblk\d+)p\d+$/.test(m)?m.replace(/p\d+$/,''):/^(sd|vd)[a-z]+\d+$/.test(m)?m.replace(/\d+$/,''):m};
/* drives a stick can be made on: USB sticks and memory cards of 1.8 GB or more, not the one Rudolf OS runs from */
function stkTargets(disks,info){const own=stkDisk(info&&info.mediaDev);return (disks||[]).filter(k=>k.removable&&k.bytes>=1.8e9&&k.name!=own)}
/* partitions a backup can be written to (or read from): on removable drives, a file system other than Rudolf OS's own
   (not a Rudolf OS stick's image, boot partition or RUDOLFDATA) */
function stkBackupParts(disks,info){const own=stkDisk(info&&info.mediaDev),out=[];(disks||[]).filter(k=>k.removable&&k.name!=own).forEach(k=>k.partitions.forEach(p=>{if(p.fs&&!['iso9660','swap'].includes(p.fs)&&!['RUDOLFDATA','RUDOLF EFI'].includes(p.label))out.push({disk:k,part:p})}));return out}
async function stkJob(pre,onLine){let seen=0;for(;;){await new Promise(r=>setTimeout(r,1000));let j;try{j=await rd('job')}catch(e){continue}const ls=(j.log||'').split('\n');pre.textContent=j.log||'';pre.scrollTop=pre.scrollHeight;if(onLine)for(;seen<ls.length-1;seen++)onLine(ls[seen]);if(!j.running&&j.status>=0)return j}}
/* 1.5.8: one line on what a plugged-in Rudolf OS stick holds (rudolfd stick/info, mkstick.sh --info) */
function stkInfoText(j){if(!j||!j.rudolf||!j.info)return'';const i=j.info,v=x=>x&&x.version?'Rudolf OS '+x.version:'Rudolf OS';
 if(!i.bootonly)return`On it: a whole disc image (${v(i.image)})${i.system?`, updated to ${v(i.system)}`:''}. It starts on its own.`;
 if(i.system&&i.rescue)return`On it: a full rescue stick, ${v(i.system)}, with its rescue system (${v(i.rescue)}).`;
 if(i.system)return`On it: ${v(i.system)}, without a rescue system (made before 1.5.8). Make it again to add one.`;
 if(i.rescue)return`On it: only its rescue system (${v(i.rescue)}) can start. Make it again.`;
 return`On it: boot files only (${v(i.image)}), with no system: it cannot start on its own. Make it again.`}
/* the confirmation: the administrator types the size shown, so the wrong drive is not erased by a slip */
function stkConfirm(k){return new Promise(res=>{const o=document.createElement('div');o.className='natdlg';const sz=stkGB(k.bytes);
 o.innerHTML=ttUi`<div class='natbox' role='dialog' aria-modal='true' aria-labelledby='stkt'><h3 id='stkt'>Erase this drive?</h3><p class='stkd'></p><p class='stke'></p><p>To go on, type its size: <b>${sz}</b></p><input class='stki' autocomplete='off' style='width:120px'><div class='stbtn' style='justify-content:flex-end'><button class='c'>Cancel</button><button class='pri g' disabled>Erase and make the stick</button></div></div>`;
 o.querySelector('.stkd').textContent=`${k.name} — ${k.model||'USB drive'} — ${sz}`;const pl=(k.partitions||[]).filter(p=>p.fs).map(p=>p.label?`“${p.label}” (${p.fs})`:p.fs);o.querySelector('.stke').textContent=pl.length?`Everything on it is erased: ${pl.join(', ')}, with its files and name. If it is open in File Explorer, Rudolf OS closes it first.`:'Everything on it is erased.';const i=o.querySelector('.stki'),g=o.querySelector('.g');
 i.oninput=()=>g.disabled=i.value.trim().replace(/\s+/g,' ').toUpperCase()!=sz.toUpperCase();const done=v=>{o.remove();res(v)};o.querySelector('.c').onclick=()=>done(false);g.onclick=()=>done(true);
 o.onkeydown=e=>{e.stopPropagation();if(e.key=='Escape')done(false);if(e.key=='Enter'&&!g.disabled)done(true)};document.body.appendChild(o);i.focus()})}
/* 1.2.7: a downloaded image still in parts is listed as such (install.sh joins it), with the expected SHA-256 from its
   .sha256: a file that small stays in the browser's storage, in the account's Downloads, where rudolfd cannot read it */
function imgLabel(x){return x.parts?`${x.name} (${x.parts} parts, not joined yet)`:x.name}
function imgSha(path){const b=String(path||'').split('/').pop();if(!b)return'';const D=node(downloadsPath())||{};
 const k=Object.keys(D).find(n=>n.toUpperCase()==(b+'.sha256').toUpperCase());let v=k?D[k]:'';if(typeof v!='string'||isDlRefSafe(v))return'';
 if(v.startsWith('data:'))try{v=atob(v.split(',')[1])}catch(e){return''}
 const lines=v.split(/\r?\n/),m=lines.map(l=>/^([0-9a-fA-F]{64})\s+\*?(\S+)/.exec(l)).filter(Boolean);
 const hit=m.find(x=>x[2].toUpperCase()==b.toUpperCase())||(m.length==1?m[0]:null);return hit?hit[1].toLowerCase():''}
const isDlRefSafe=v=>typeof isDlRef=='function'&&isDlRef(v);
/* 1.2.7: the drive Rudolf OS started from has boot files from before Secure Boot (rudolfd info.bootSecure 0) */
const STK_BOOTOLD='This computer started from a disc made before Rudolf OS supported Secure Boot (1.2.2). A stick made from it will not start with Secure Boot on: choose a downloaded image instead.';
/* (1.6.3, the owner, 2026-11-29: "the function's presence in backup settings is redundant and should just be combined with its
   section that already exists in update and recovery settings") MODE 'make': Make a Rudolf OS USB stick, in Update and recovery,
   before Recovery; MODE 'backup': Back up to a USB stick alone, in Storage and backup › Backup */
async function stkSection(c,mode){if(!RD)return;const box=document.createElement('div');box.className='stk30';c.appendChild(box);
 let info={},disks=[],imgs=[],ust={};try{info=await rd('info');disks=(await rd('disks')).disks||[]}catch(e){}try{ust=await rd('sys/status')}catch(e){}   /* (1.6.0, Part 16: the update address) */try{imgs=((await rd('install/images'+(typeof dlAcct=='function'&&USER?'?acct='+encodeURIComponent(dlAcct()):''))).images||[]).filter(x=>!x.boot)}catch(e){}
 const adm=isAdmin(),tg=stkTargets(disks,info),bp=stkBackupParts(disks,info);
 box.innerHTML=ttUi`<h4 class='sh4'>Make a Rudolf OS USB stick</h4><p class='msg'>Puts Rudolf OS on a USB stick or memory card (1.8 GB or more) that starts on any computer and keeps its files. Everything on that drive is erased.</p><p class='msg'>It is also a <b>rescue stick</b> for this computer: start from it and choose <b>Recovery mode</b> in its menu to start this computer's own Rudolf OS with safe settings (the Chromium desktop engine, no shell, safe graphics); a normal start runs the stick's own Rudolf OS. The stick gets the boot files of this Rudolf OS, downloaded when this drive's are older (Help › Starting from a USB stick).</p><p class='msg'>Each stick is a <b>full rescue stick</b>: this computer's system is copied onto it and kept a second time as its <b>rescue system</b>, which the stick's own updates never change, so it can always start. The stick's size is checked before anything is erased, and a stick that could not be finished is cleared, never left half-made.</p>
 <div class='r2'><label>Rudolf OS to put on it</label><select class='stks'>${ust&&ust.url&&info.persistent!==false?ttUi`<option value='@address'>The latest from the update address (${String(ust.url).replace(/^https:\/\//,'')})</option>`:''}<option value=''>This Rudolf OS ${RVER}${info.updateInstalled?' (with its updates)':''}</option>${imgs.map(x=>ttUi`<option value='${x.path}'>${imgLabel(x)} (Downloads)</option>`)}</select></div><p class='msg stkw'></p><p class='msg stkbo' hidden></p>
 <label class='ck'><input type='checkbox' class='stkf'> Also copy my files and settings (Linux apps are not copied)</label><div class='stkl'></div><div class='stkp' hidden><progress max='100' value='0' style='width:100%'></progress><div class='msg stkpt'></div></div><p class='msg stkok' hidden></p><pre class='jl stkj' hidden></pre>
 <div class='stkbg'><p class='msg'><b>Back up to a USB stick</b>: the same backup, written straight to a plugged-in drive (in its ${STK.BDIR} folder, with a checksum). Use it before reinstalling or when moving to a new computer: a new Rudolf OS finds it and offers to restore it when it first starts.</p><div class='stkb'></div><div class='msg stkbm'></div>
 <p class='msg'><b>A Rudolf OS stick with your files</b>: <a href='#' class='lnk stkgo'>Update and recovery › Make a Rudolf OS USB stick</a>, with “Also copy my files and settings”. Use it to take Rudolf OS itself, with your files, to another computer.</p></div>`;
 /* 1.4.4: the backup ways together in Storage › Backup */
 {const g=box.querySelector('.stkbg'),a=c.querySelector('.sti3');
  if(mode=='backup'){if(g&&a)a.after(g);box.remove();const k=g&&g.querySelector('.stkgo');if(k)k.onclick=e=>{e.preventDefault();stkOpenMake()}}
  else{if(g)g.remove();const r=[...c.querySelectorAll('h4')].find(x=>/^Recovery/.test(x.textContent.trim()));if(r)r.before(box)}}
 const q=s=>box.querySelector(s)||c.querySelector('.stkbg '+s),L=q('.stkl'),pre=q('.stkj');
 const bo=()=>{const e=q('.stkbo');e.hidden=!(info.bootSecure===0&&!q('.stks').value);e.textContent=STK_BOOTOLD};q('.stks').addEventListener('change',bo);bo();
 /* (1.6.3 Part 8, item 5: what each choice puts on the stick, in plain words; a stick too small for it refused before anything is written) */
 const img=()=>imgs.find(x=>x.path==q('.stks').value)||null;
 const what=()=>{q('.stkw').textContent=stkWhat(q('.stks').value,img(),info)};q('.stks').addEventListener('change',what);what();
 const rows=[];const fit=()=>rows.forEach(({k,b,m})=>{const t=stkTooSmall(k,img());b.disabled=!adm||!!t;m.textContent=t;m.hidden=!t});q('.stks').addEventListener('change',fit);
 if(!tg.length)L.innerHTML=ttUi`<p class='msg'>Plug in a USB stick or memory card of 1.8 GB or more (not the one Rudolf OS runs from), then open this page again.</p>`;
 tg.forEach(k=>{const r=document.createElement('div');r.className='acr';r.innerHTML=ttUi`<span style='flex:1'></span><button>Make the stick…</button>`;r.firstChild.textContent=`🔌 ${k.name} — ${k.model||'USB drive'} — ${stkGB(k.bytes)}${k.partitions.some(p=>p.fs=='iso9660')?' (an older Rudolf OS stick)':''}`;
  /* 1.5.8: what an older Rudolf OS stick holds: a full rescue stick, or boot files only (which cannot start alone) */
  if(k.partitions.some(p=>p.fs=='iso9660'))rd('stick/info?disk='+encodeURIComponent(k.name)).then(j=>{const t=stkInfoText(j);if(t){const m=document.createElement('div');m.className='msg stkinfo';m.textContent=t;r.after(m)}}).catch(()=>{});
  const b=r.lastChild;b.disabled=!adm;{const m=document.createElement('div');m.className='msg stksm';m.hidden=true;rows.push({k,b,m})}
  /* (1.6.3 Part 16: a stick that holds a Rudolf OS made an ordinary stick again; the Guest session is not offered it) */
  if(k.partitions.some(p=>p.fs=='iso9660')&&typeof fmtDlg=='function'&&!fmtGuest()){const f=document.createElement('button');f.className='ffm';f.textContent='Format…';f.title='Make it an ordinary stick again';f.onclick=()=>fmtDlg(k.name,{label:k.model||k.name,disk:k});r.appendChild(f)}
  b.onclick=async()=>{if(stkTooSmall(k,img()))return;
   /* 1.6.0 (plan-1.6.1 Part 16, moved to 1.6.0): the update address's release: checked first (as Settings' Check this
      address), and another person's build said so before anything is erased */
   if(q('.stks').value=='@address'){pre.hidden=false;pre.textContent='Checking '+ust.url+' …';let ck=null;try{ck=await rdPost('sys/urlcheck?url='+encodeURIComponent(ust.url))}catch(e){pre.textContent=e.message;return}
    pre.textContent=(ck.lines||[]).map(([lv,t])=>(lv=='ok'?'✅ ':lv=='warn'?'⚠️ ':'❌ ')+t).join('\n');
    if(!ck.good&&ck.key!='other'){notify('Make a stick','The update address is not set up properly (see the lines above), so no stick is made from it.',{kind:'error'});return}
    if((ck.lines||[]).some(([lv,t])=>/no boot image/.test(t))){notify('Make a stick','That release has no boot image, so a stick cannot be made from it.',{kind:'error'});return}
    if(ck.key=='other'&&!await elevate(`This is another build of Rudolf OS (Rudolf OS ${ck.version}, key ${ck.fpr}), from ${ust.url}. The stick will get its updates from there, not from this computer's. With Secure Boot on it starts only where its maker's Secure Boot key is trusted. Its Recovery mode is the official Rudolf OS. Make the stick with it?`))return}
   if(!await elevate(`Make a Rudolf OS USB stick on ${k.name} (${k.model||''}, ${stkGB(k.bytes)}). Everything on it is erased.`,{fresh:'mkstick'}))return;if(!await stkConfirm(k))return;
   L.querySelectorAll('button').forEach(x=>x.disabled=true);pre.hidden=false;pre.textContent='';const P=stkProgress(q('.stkp'),q('.stkok'));
   try{await rdPost(`mkstick?disk=${k.name}&confirm=${k.name}&image=${encodeURIComponent(q('.stks').value)}&files=${q('.stkf').checked?1:0}${imgSha(q('.stks').value)?'&sha='+imgSha(q('.stks').value):''}`)}catch(e){pre.textContent=e.message;L.querySelectorAll('button').forEach(x=>x.disabled=!adm);return}
   const j=await stkJob(pre,P.line);const ok=j.status==0;P.end(j);
   notify(ok?'The Rudolf OS USB stick is ready':'The stick could not be made',ok?`${k.name} can be removed. Start a computer from it with its boot menu (Esc or F8 on ASUS, often F12); Recovery mode on it starts this computer's Rudolf OS with safe settings.${/Warning: the stick gets this drive/.test(j.log||'')?' (Its boot files are older than this system: connect to the internet and make it again for Recovery mode.)':''}`:((j.log||'').trim().split('\n').pop()||'See Settings › Storage and backup.'),{kind:ok?'info':'error'});
   if(ok)r.firstChild.textContent+=' — ready';L.querySelectorAll('button').forEach(x=>x.disabled=!adm);fit()};L.appendChild(r);r.after(rows[rows.length-1].m)});fit();
 if(!adm&&tg.length){const m=document.createElement('p');m.className='msg';m.textContent='An administrator can make a stick.';L.append(m)}
 const B=q('.stkb');if(B&&!bp.length)B.innerHTML=ttUi`<p class='msg'>Plug in a USB stick or drive to back up to.</p>`;
 if(B)bp.forEach(({disk,part})=>{const r=document.createElement('div');r.className='acr';r.innerHTML=ttUi`<span style='flex:1'></span><button>Back up here</button>`;
  r.firstChild.textContent=`🔌 ${part.label||part.name} — ${disk.model||'USB drive'} — ${stkGB(part.bytes)} (${part.fs})`;r.lastChild.onclick=async e=>{e.target.disabled=true;const m=q('.stkbm');m.textContent='Making the backup…';
   try{const n=await stkBackupTo(part,t=>m.textContent=t);m.textContent=`Backed up to ${part.label||part.name}: ${STK.BDIR}/${n}. You can remove the drive.`;notify('Backup saved',`${part.label||part.name}: ${STK.BDIR}/${n}`)}catch(x){m.textContent='The backup could not be saved: '+x.message}e.target.disabled=false};B.appendChild(r)})}
/* (1.6.3 Part 8, item 5) what a choice puts on the stick, in plain words */
function stkWhat(v,im,info){if(v=='@address')return'The newest Rudolf OS from the update address, downloaded first and checked against its signature; then the same as below.';
 if(!v)return'This Rudolf OS as it is on this computer'+(info&&info.updateInstalled?', with its updates':'')+': the stick starts on its own on any computer and keeps its own files.';
 if(im&&/-boot\.iso$/i.test(im.name||''))return'Boot files only ('+im.name+'): the start-up files come from that image, and Rudolf OS itself from this computer.';
 return'A whole disc image ('+(im?im.name:v.split('/').pop())+'): everything on the stick comes from that file.'}
/* a stick too small for the chosen image: why, or '' (the image and room for RUDOLFDATA; this Rudolf OS: mkstick.sh checks it before writing) */
function stkTooSmall(k,im){if(!k)return'';if(k.bytes<1.8e9)return'Too small: Rudolf OS needs a stick of at least 1.8 GB. Nothing is written.';
 if(im&&im.bytes&&k.bytes<im.bytes+256e6)return`Too small for ${im.name}: it needs about ${stkGB(im.bytes+256e6)}. Nothing is written.`;return''}
/* the job's steps as a bar and the time left (mkstick.sh's and install.sh's lines), then what was checked and that the stick can be removed */
const STK_STEPS=[[/^Getting the latest/,2,'Downloading the latest Rudolf OS'],[/^Step 1\/5/,5,'Writing Rudolf OS to the stick'],[/^Step 2\/5/,45,'Checking what was written'],[/^The copy matches/,70,'Checked: the copy matches'],
 [/^Step 3\/5/,72,'Making its partitions'],[/^Step [45]\/5/,78,'Making its partitions'],
 /* (1.6.3, the Dell: the system's copy is the longest step on a slow stick, minutes at 78 % with nothing said) */[/^Copying the installed system|^Copying this Rudolf OS's installed updates/,80,'Copying its system: the longest step (several minutes on a slow stick)'],[/^Checking the installed system/,84,'Checking its system'],[/^Copying the official recovery system|^The stick's Recovery mode/,86,'Adding the official recovery system'],[/^Checking the new stick/,88,'Checking the new stick'],[/^Copying your files/,92,'Copying your files and settings'],[/^Done:/,100,'Done']];
function stkProgress(box,okEl){const bar=box.querySelector('progress'),t=box.querySelector('.stkpt'),t0=Date.now();let p=0,lab='Starting…',chk=false;box.hidden=false;okEl.hidden=true;bar.value=0;t.textContent=lab;
 const show=()=>{bar.value=p;const s=(Date.now()-t0)/1000;let left='';if(p>=5&&p<100&&s>=10){const r=Math.max(1,Math.round(s*(100-p)/p/60));left=` · about ${r} minute${r==1?'':'s'} left`}t.textContent=`${lab} (${p} %)${left}`};
 const iv=setInterval(()=>{if(box.isConnected)show();else clearInterval(iv)},5000);
 return{line:l=>{for(const[re,v,w]of STK_STEPS)if(re.test(l)&&v>=p){p=v;lab=w;if(v==70)chk=true}show()},
  end:j=>{clearInterval(iv);const ok=j&&j.status==0;if(ok){p=100;lab='Done';show()}okEl.hidden=false;
   okEl.textContent=ok?`✅ ${chk?'Checked: what is on the stick matches. ':''}It is safe to remove the stick now.`:'❌ The stick could not be made (see the messages below). A stick that was being written is cleared, so it is never left half-made.'}}}
/* Update and recovery, scrolled to Make a Rudolf OS USB stick (from Backup's line, and Secure Boot's "Make a USB stick…") */
function stkOpenMake(){settings('upd');let n=0;const go=()=>{const h=document.querySelector('.stk30 h4');if(h){h.scrollIntoView({block:'start'});return}if(++n<40)setTimeout(go,150)};setTimeout(go,150)}
if(typeof updPanel=='function'){updPanel=__after(updPanel,function(c){try{stkSection(c,'make')}catch(e){}},"stick30.js");}
/* mount (unless already mounted), write the backup and its checksum, unmount again if we mounted it */
/* (1.6.4 Part 20, track DP: through drvmount64.js; a look for backups (ask false) never asks for an administrator) */
async function stkMount(part,ask){if(part.mount&&!(part.internal&&part.mine===false))return{path:part.mount,mine:false};return{path:await drvOpen(part,{ask:ask!==false}),mine:true}}
async function stkUnmount(part,m){if(m&&m.mine)try{await rdPost('umount?dev='+part.name)}catch(e){}}
async function stkSha(blob){const h=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('')}
async function stkBackupTo(part,say){const blob=await backupBlob();if(blob.size>500e6)throw new Error('the backup is larger than 500 MB; use “Back up everything…” and copy the file');
 const d=new Date(),p=n=>String(n).padStart(2,'0'),name=`rudolf-backup-${d.getFullYear()}${p(d.getMonth()+1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.zip`;
 say&&say('Checking it…');const sum=await stkSha(blob);const m=await stkMount(part);const dir=m.path+'/'+STK.BDIR;
 try{say&&say(`Writing ${fmtB(blob.size)}…`);await rdPost('fs/mkdir?path='+encodeURIComponent(dir)).catch(()=>{});
  await rd('fs/write?path='+encodeURIComponent(dir+'/'+name),{method:'POST',body:blob});await rd('fs/write?path='+encodeURIComponent(dir+'/'+name+'.sha256'),{method:'POST',body:`${sum}  ${name}\n`});
  /* read it back from the drive and compare */
  const back=await (await fetch('/api/fs/read?path='+encodeURIComponent(dir+'/'+name),{headers:{'X-Rudolf-Token':RD.token}})).blob();if(await stkSha(back)!=sum)throw new Error('the copy on the drive does not match: the drive may be failing')}
 finally{await stkUnmount(part,m)}return name}
/* backups on plugged-in drives: [{part, disk, name, path, sum}] (mounting what is needed; unmounted again after) */
async function stkFindBackups(){if(!RD)return[];let info={},disks=[];try{info=await rd('info');disks=(await rd('disks')).disks||[]}catch(e){return[]}const out=[];
 for(const {disk,part} of stkBackupParts(disks,info)){let m;try{m=await stkMount(part,false)}catch(e){continue}
  try{const l=await rd('fs/list?path='+encodeURIComponent(m.path+'/'+STK.BDIR));(l.items||[]).filter(x=>!x.dir&&/^rudolf-backup-.*\.zip$/i.test(x.name)).forEach(x=>out.push({disk,part,name:x.name,size:x.size,mtime:x.mtime,path:m.path+'/'+STK.BDIR+'/'+x.name,m}))}catch(e){}
  if(!out.some(o=>o.part===part))await stkUnmount(part,m)}
 return out.sort((a,b)=>b.mtime-a.mtime)}
async function stkReadBackup(b){const h={headers:{'X-Rudolf-Token':RD.token}};const blob=await (await fetch('/api/fs/read?path='+encodeURIComponent(b.path),h)).blob();
 let want='';try{const r=await fetch('/api/fs/read?path='+encodeURIComponent(b.path+'.sha256'),h);if(r.ok)want=(await r.text()).trim().split(/\s+/)[0]}catch(e){}
 if(!want)throw new Error('its checksum file is missing, so it cannot be checked');if(await stkSha(blob)!=want.toLowerCase())throw new Error('it is damaged (its checksum does not match)');return blob}
/* the first-start screen: Restore from a backup */
function stkRestoreDlg(){return new Promise(async res=>{const o=document.createElement('div');o.className='natdlg';o.style.zIndex=2000010;
 o.innerHTML=ttUi`<div class='natbox' role='dialog' aria-modal='true' aria-labelledby='strt'><h3 id='strt'>Restore from a backup</h3><div class='strl'><p class='msg'>Looking on plugged-in drives…</p></div><div class='msg strm'></div><div class='stbtn' style='justify-content:flex-end'><button class='c'>Cancel</button></div></div>`;
 document.body.appendChild(o);const L=o.querySelector('.strl'),M=o.querySelector('.strm');let found=[];const close=v=>{found.forEach(b=>stkUnmount(b.part,b.m));o.remove();res(v)};o.querySelector('.c').onclick=()=>close(false);
 const draw=async()=>{L.innerHTML=ttUi`<p class='msg'>Looking on plugged-in drives…</p>`;found=await stkFindBackups();
  if(!found.length){L.innerHTML=ttUi`<p class='msg'>No backup was found. Plug in the drive with the ${STK.BDIR} folder, then look again.</p><button class='again'>Look again</button>`;L.querySelector('.again').onclick=draw;return}
  L.replaceChildren();found.forEach(b=>{const r=document.createElement('div');r.className='acr';r.innerHTML=ttUi`<span style='flex:1'></span><button class='pri'>Restore</button>`;r.firstChild.textContent=`${b.name} — ${fmtB(b.size)} — on ${b.part.label||b.part.name}`;
   r.lastChild.onclick=async()=>{L.querySelectorAll('button').forEach(x=>x.disabled=true);M.textContent='Checking the backup…';
    try{const blob=await stkReadBackup(b);M.textContent='Restoring…';await restoreAll(blob,true);close(true)}catch(e){M.textContent='This backup cannot be restored: '+e.message;L.querySelectorAll('button').forEach(x=>x.disabled=false)}};L.appendChild(r)})};
 draw()})}
if(typeof storPanel=='function'){storPanel=__after(storPanel,function(c){try{stkSection(c,'backup')}catch(e){}},"stick30.js");}
{const _fr=firstRun;firstRun=function(){const r=_fr.apply(this,arguments);const o=document.getElementById('oobe');if(o&&RD&&!o.querySelector('.oorest')){const b=document.createElement('button');b.className='oorest';b.textContent='Restore from a backup on a USB stick…';
 b.style.cssText='position:absolute;left:50%;bottom:18px;transform:translateX(-50%)';b.onclick=()=>stkRestoreDlg();o.appendChild(b)}return r}}
/* ===== 1.2.8: new boot files, keeping the drive's files =====
   Settings › Security › Secure Boot › Get new boot files… (the drive Rudolf OS runs from: bootfiles.sh stage, written
   by the start-up at the next start) and Install here › Replace the boot files only… (another drive, from a stick:
   bootfiles.sh write). The image is a downloaded Rudolf OS boot image (rudolf-os-X.Y.Z-boot.iso, which fits in front of
   RUDOLFDATA on every drive Install here made) or a whole disc image that fits. */
const BF_RELEASES='https://github.com/merciless146/RudolfOS/releases';
/* a job's log in BOX until it ends: resolves with its status */
function bfJob(box){box.style.display='block';return new Promise(res=>{const iv=setInterval(async()=>{let j;try{j=await rd('job')}catch(e){return}box.textContent=j.log||'';box.scrollTop=box.scrollHeight;if(!j.running&&j.status>=0){clearInterval(iv);res(j.status)}},1000)})}
/* the images in Downloads, boot images first */
async function bfImages(){let im=[];try{im=(await rd('install/images'+(typeof dlAcct=='function'&&USER?'?acct='+encodeURIComponent(dlAcct()):''))).images||[]}catch(e){}return im.sort((a,b)=>(b.boot?1:0)-(a.boot?1:0))}
async function bootFilesDlg(done){
 const inf=await rd('info').catch(()=>({}));const o=document.createElement('div');o.className='rmodal bfdlg';
 o.innerHTML=ttUi`<div class='rmbox' role='dialog' aria-label='New boot files' style='max-width:560px'><h3>New boot files for this drive</h3><div class='bfb'></div><pre class='bfl' style='display:none;max-height:180px;overflow:auto;font-size:11px;background:#111;color:#ddd;padding:6px;white-space:pre-wrap'></pre><div class='rmrow bfr'></div></div>`;
 document.body.appendChild(o);const B=o.querySelector('.bfb'),R=o.querySelector('.bfr'),L=o.querySelector('.bfl');
 const btn=(l,f,pri)=>{const b=document.createElement('button');b.textContent=l;if(pri)b.className='pri';b.onclick=f;R.appendChild(b);return b};const close=()=>{o.remove();done&&done()};
 const ready=()=>{B.innerHTML=ttUi`<p>The new boot files are written the next time the computer starts, before anything else (about a minute). Keep it plugged in to power, and do not switch it off while it says <b>Writing the new boot files</b>.</p><p>Then prepare Secure Boot here and turn it on in the firmware settings.</p>`;R.replaceChildren();btn('Later',close);btn('Restart now',()=>{close();sbRestart()},1)};
 if(inf.bootFiles&&inf.bootFiles.pending)return ready();
 const im=await bfImages();
 B.innerHTML=ttUi`<p>Rudolf OS can replace this drive's boot files with newer ones that start with Secure Boot on. Your files, settings and apps stay as they are: only the area in front of them is written.</p>
<ol style='margin:4px 0 8px 18px;padding:0'><li>In Oracle, open the Rudolf OS releases and download <b>rudolf-os-X.Y.Z-boot.iso</b> and its <b>.sha256</b> from the newest disc release.</li><li>Choose it here.</li></ol>
<div class='r2'><label>Image</label><select class='bfs'></select></div><p class='msg bfm'></p>`;
 const sel=B.querySelector('.bfs'),M=B.querySelector('.bfm');
 if(!im.length){sel.innerHTML=ttUi`<option value="">No image in Downloads yet</option>`;sel.disabled=true}
 else im.forEach(x=>{const op=document.createElement('option');op.value=x.path;op.textContent=imgLabel(x)+' ('+fmtB(x.bytes)+')';sel.appendChild(op)});
 const note=()=>{const v=sel.value,x=im.find(y=>y.path==v);M.textContent=!x?'':(x.boot?'A boot image: the system keeps coming from the installed update.':'A whole disc image: it is used only if it fits in front of your files (the boot image always does).')+(imgSha(v)?' Its .sha256 is in Downloads and is checked.':' No .sha256 was found in Downloads: its signature is still checked.')};sel.onchange=note;note();
 if(inf.bootFiles&&inf.bootFiles.result){const p=document.createElement('p');p.className='msg';p.textContent='Last time: '+inf.bootFiles.result;B.appendChild(p)}
 btn('Cancel',close);btn('Open the releases in Oracle',()=>{close();try{browser(typeof ORIGIN=='object'?'https://github.com/'+ORIGIN.repo+'/releases':BF_RELEASES)}catch(e){}});
 const go=btn('Prepare the new boot files',async()=>{if(!sel.value)return;if(!await elevate('Replace this drive\'s boot files at the next start (your files are kept)',{fresh:'bootfiles'}))return;
  R.replaceChildren();try{await rdPost('bootfiles?image='+encodeURIComponent(sel.value)+(imgSha(sel.value)?'&sha='+imgSha(sel.value):''))}catch(e){M.textContent=e.message;btn('Close',close);return}
  const st=await bfJob(L);if(st==0)ready();else{M.textContent='Nothing was changed: see the messages above.';btn('Close',close,1)}},1);go.disabled=!im.length}
