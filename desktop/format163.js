/* ===================== 1.6.3 Part 16 (the owner, 2026-11-30): Format a USB stick — the dialogs and menus =====================
   Three places, the same in Chromium, Lite and Native (Native's File Explorer is this page too, in its own window; Native
   Settings draws the other two itself, settings_stor.c, with the same words):
   - File Explorer › sidebar › Drives: right-click a USB stick or memory card › Format…;
   - Settings › Storage and backup › Drives: Format… beside each removable drive;
   - Settings › Update and recovery › Make a Rudolf OS USB stick: Format… beside a stick that holds a Rudolf OS
     ("Make it an ordinary stick again", stick30.js's list).
   The Guest session is offered none of them (rudolfd refuses it anyway).
   rudolfd's requests (docs/api.md "Format a USB stick"; Claude's, PR #899): GET drives/format-info?dev= for what is on the
   drive and whether it may be formatted, then POST drives/format?dev=&fs=&label=&mode=quick|zero[&confirm=rescue], and the
   job "format" followed as stick30.js's stkJob follows Make a stick's. No password: any signed-in account may format a
   removable drive (the owner, 2026-12-02), a Rudolf OS stick after its own rescue question. rudolfd and its helper check
   every safety rule themselves; none of them is only hidden here. */
const FMT_KINDS=[['fat32','FAT32','every computer, camera and TV reads it; no file over 4 GB'],
 ['exfat','exFAT','large files; Windows, macOS and most TVs'],['ntfs','NTFS','Windows'],['ext4','ext4','Linux only']];
const fmtGuest=()=>!(typeof USER=='object'&&USER)||USER.r=='guest';
const fmtWait=ms=>new Promise(r=>setTimeout(r,ms));
/* rudolfd, keeping its answer whole: a refusal's `error` is the sentence to show, and 409 `"need":"rescue"` is its question */
async function fmtApi(p,method){if(!RD)throw new Error('This needs the installed Rudolf OS (bootable disc or USB).');
 const r=await fetch('/api/'+p,{method:method||'GET',headers:{'X-Rudolf-Token':RD.token}});let j=null;
 if((r.headers.get('content-type')||'').includes('json'))try{j=await r.json()}catch(e){}
 if(!r.ok||!j||!j.ok){const e=new Error((j&&j.error)||('HTTP '+r.status));e.status=r.status;e.need=j&&j.need;throw e}
 return j}
/* the job's log, as stick30.js's stkJob reads Make a stick's: every line but the last through onLine, the job at its end */
async function fmtJob(onLine){let seen=0;for(;;){await fmtWait(1000);let j;try{j=await fmtApi('job')}catch(e){continue}
 const ls=String(j.log||'').split('\n');for(;seen<ls.length-1;seen++)onLine(ls[seen]);if(!j.running&&j.status>=0)return j}}
/* a question with the person's own answer (the Rudolf OS stick's, and no other use): Yes, or nothing */
function fmtAsk(title,text,yes){return new Promise(res=>{const o=document.createElement('div');o.className='natdlg';o.style.zIndex=2000011;
 o.innerHTML=ttUi`<div class='natbox' role='dialog' aria-modal='true' aria-labelledby='fqat'><h3 id='fqat'></h3><p class='msg fqt'></p><div class='stbtn' style='justify-content:flex-end'><button class='c'>No</button><button class='pri y'>Yes, format it</button></div></div>`;
 o.querySelector('h3').textContent=title;o.querySelector('.fqt').textContent=text;const done=v=>{o.remove();res(v)};
 o.querySelector('.c').onclick=()=>done(false);o.querySelector('.y').onclick=()=>done(true);
 o.onkeydown=e=>{e.stopPropagation();if(e.key=='Escape')done(false)};document.body.appendChild(o);o.querySelector('.c').focus()})}
/* the dialog: what is on the drive, the kind, the name, Quick or Erase every byte, the name typed, Format; then the job's
   progress and what it made. opt: {label, disk, after} (after: the list to read again when a format ends) */
function fmtDlg(dev,opt){return new Promise(async res=>{
 opt=opt||{};const o=document.createElement('div');o.className='natdlg';o.style.zIndex=2000010;
 o.innerHTML=ttUi`<div class='natbox fdlg' role='dialog' aria-modal='true' aria-labelledby='fmtt' style='max-width:540px'>
 <h3 id='fmtt'>Format this drive?</h3>
 <p class='msg fsum'>Looking at the drive…</p>
 <p class='msg fwhy' hidden></p>
 <div class='fkinds' hidden></div>
 <div class='r2 fnamer' hidden><label>Name</label><input class='fname' autocomplete='off' spellcheck='false' value='USB STICK'></div>
 <div class='fmodes' hidden></div>
 <p class='msg fconfp' hidden>To go on, type its name: <b class='fconfn'></b></p>
 <input class='fconf' autocomplete='off' spellcheck='false' aria-label='The name, typed again' hidden>
 <progress class='fbar' max='100' value='0' style='width:100%' hidden></progress>
 <p class='msg fmsg' hidden></p>
 <div class='stbtn' style='justify-content:flex-end'><button class='c'>Close</button><button class='pri fgo' disabled>Format</button></div></div>`;
 const q=s=>o.querySelector(s),F=q('.fgo'),C=q('.c'),bar=q('.fbar'),msg=q('.fmsg');
 const close=v=>{o.remove();res(v)};let info=null,kind='',mode='quick',locked=false;
 C.onclick=()=>{if(!locked)close(false)};
 document.body.appendChild(o);
 try{info=await fmtApi('drives/format-info?dev='+encodeURIComponent(dev))}
 catch(e){q('.fsum').hidden=true;q('.fwhy').hidden=false;q('.fwhy').textContent=e.message;C.focus();return}
 const st=info.stick||{},running=info.busy?String(info.busy):'';
 /* what is on it now: size, model, its partitions with their names, kinds and sizes, and what it holds */
 const parts=(st.parts||[]);
 const pl=parts.length?parts.map(p=>`${p.dev||'?'}${p.label?` “${p.label}”`:''} (${p.fs?String(p.fs).toUpperCase():'no file system'}) ${fmtB(p.bytes||0)}`).join(', '):'';
 const sum=[`${fmtB(st.bytes||0)}${st.model?' · '+st.model:''}`];
 sum.push(pl?`On it: ${pl}.`:'On it: nothing; the whole drive is empty.');
 if(st.rudolf)sum.push('This is a Rudolf OS stick.');
 if(st.image)sum.push('This is a disc image written by another program.');
 q('.fsum').textContent=sum.join(' ');
 if(info.can===false){q('.fsum').hidden=true;q('.fwhy').hidden=false;q('.fwhy').textContent=info.why||'This drive may not be formatted.';F.hidden=true;C.focus();return}
 if(fmtGuest()){q('.fwhy').hidden=false;q('.fwhy').textContent='The Guest session may not format a drive.';F.hidden=true;return}
 if(running){q('.fwhy').hidden=false;q('.fwhy').textContent=`Wait until Rudolf OS has finished “${running}”.`}
 /* the kinds this Rudolf OS can make, the one this drive's size suggests first, each with its one line */
 const ks=(st.kinds||[]).filter(k=>FMT_KINDS.some(x=>x[0]==k));
 if(!ks.length){q('.fwhy').hidden=false;q('.fwhy').textContent='Rudolf OS has no way to make a file system here: format this drive on another computer.';return}
 kind=ks.includes(st.suggest)?st.suggest:ks[0];
 const kbox=q('.fkinds');kbox.hidden=false;kbox.innerHTML=ttUi`<b>Kind</b>`;
 ks.forEach(k=>{const [,l,what]=FMT_KINDS.find(x=>x[0]==k);const r=document.createElement('label');r.className='ck fk';
  r.innerHTML=ttUi`<input type='radio' name='fmtkind' value='${k}'${k==kind?ttUi` checked`:''}> ${l}<small class='msg'> — ${what}</small>`;kbox.appendChild(r)});
 kbox.querySelectorAll('input').forEach(i=>i.onchange=()=>{if(i.checked){kind=i.value;nameRules()}});
 /* the name: its default, the kind's limit (labelMax), FAT32's in capitals as typed */
 const N=q('.fname'),CONF=q('.fconf');q('.fnamer').hidden=false;
 const lim=()=>+(st.labelMax&&st.labelMax[kind])||11;
 const nameRules=()=>{N.maxLength=lim();q('.fconfn').textContent=N.value.trim()||'USB STICK';check()};
 N.oninput=()=>{if(kind=='fat32'){const v=N.value.toUpperCase(),p=N.selectionStart;if(v!=N.value){N.value=v;try{N.setSelectionRange(p,p)}catch(e){}}}nameRules()};
 /* Quick (a new partition table and an empty file system) or Erase every byte (for a stick being given away: slow) */
 const mbox=q('.fmodes');mbox.hidden=false;
 mbox.innerHTML=ttUi`<label class='ck fm'><input type='radio' name='fmtmode' value='quick' checked> Quick<small class='msg'> — a new partition table and an empty file system</small></label>
<label class='ck fm'><input type='radio' name='fmtmode' value='zero'> Erase every byte<small class='msg'> — for a stick being given away: slow</small></label>`;
 mbox.querySelectorAll('input').forEach(i=>i.onchange=()=>{if(i.checked)mode=i.value});
 q('.fconfp').hidden=false;CONF.hidden=false;
 const check=()=>{const want=(N.value.trim()||'USB STICK').toUpperCase();F.disabled=locked||!!running||CONF.value.trim().toUpperCase()!=want};CONF.oninput=check;
 nameRules();CONF.focus();
 const openExplorer=(part,label)=>{try{if(window.devOpenDrive)devOpenDrive({dev:part,path:'/media/'+part,label,bytes:st.bytes})}catch(e){}};
 /* the job: PROGRESS drives the bar and the time left; READY's partition is opened when it is done */
 let ready='';const t0=Date.now();bar.hidden=false;
 const line=l=>{const P=/^PROGRESS (\d+) (\d+) (\d+)$/.exec(l);
  if(P){const done=+P[1],tot=+P[2],sec=+P[3];const pct=tot?Math.min(99,Math.floor(done/tot*100)):0;bar.value=pct;
   /* PROGRESS's third number is what has already gone by (format.sh's date - T0), not what is left: the time left is
      that share of the bytes still to write, so 30 s for the first tenth of the stick reads as about 4 minutes left */
   const left=sec>0&&done>0?Math.round(sec*(tot-done)/done):0;
   const ls=left>=120?` · about ${Math.round(left/60)} minutes left`:left>0?` · about ${left} seconds left`:'';
   msg.textContent=`Erasing every byte: ${pct} % (${fmtB(done)} of ${fmtB(tot)})${ls}`;return}
  const R=/^READY (\S+)$/.exec(l);if(R){ready=R[1];return}
  const S=/^Step (\d)\/3/.exec(l);if(S){bar.value=Math.max(+bar.value,20*+S[1]);msg.textContent=['Making the partition table','Making the file system','Checking what was made'][+S[1]-1]||l}};
 /* Format: the page's own File Explorer windows on that drive are closed first (a file open there would refuse it);
    a Rudolf OS stick's question is its own, answered by the person, and only then is confirm=rescue sent */
 const send=async(said)=>{const u=`drives/format?dev=${encodeURIComponent(dev)}&fs=${encodeURIComponent(kind)}&label=${encodeURIComponent(N.value.trim()||'USB STICK')}&mode=${mode}${said?'&confirm=rescue':''}`;
  try{return await fmtApi(u,'POST')}catch(e){if(e.need=='rescue'&&!said){
    if(!await fmtAsk('Format this stick?',e.message))return null;return send(true)}throw e}};
 F.onclick=async()=>{if(F.disabled||locked)return;locked=true;F.disabled=true;C.disabled=true;
  /* the drive is read once more, just before it is erased: another stick under the same name is not the one the person
     checked (its size, model or partitions would differ), so nothing is sent */
  try{const now=await fmtApi('drives/format-info?dev='+encodeURIComponent(dev));const a=now.stick||{},b=info.stick||{};
   const sig=x=>JSON.stringify([x.bytes,x.model||'',(x.parts||[]).map(p=>[p.dev,p.bytes,p.label||'',p.fs||''])]);
   if(sig(a)!=sig(b)){msg.hidden=false;msg.textContent='The drive changed while this was open: close this and choose it again. Nothing was changed.';locked=false;C.disabled=false;return}}catch(e){}
  if(typeof window.xfCloseDev=='function')try{window.xfCloseDev(dev)}catch(e){}
  q('.fsum').hidden=q('.fkinds').hidden=q('.fmodes').hidden=q('.fnamer').hidden=q('.fconfp').hidden=true;CONF.hidden=true;q('.fwhy').hidden=true;
  bar.hidden=false;bar.value=0;msg.hidden=false;msg.textContent='Starting…';
  let j=null;try{j=await send(false)}catch(e){msg.textContent='Nothing was changed: '+e.message;locked=false;C.disabled=false;return}
  if(!j){msg.textContent='Nothing was changed.';locked=false;C.disabled=false;return}
  j=await fmtJob(line);const last=String(j.log||'').trim().split('\n').pop()||'';const st2=+j.status;
  if(st2==0){bar.value=100;msg.textContent='✅ '+(last||'The drive is ready.');
   const at=ready||(parts[0]&&parts[0].dev)||'',lbl=N.value.trim()||'USB STICK';
   try{notify('The drive is formatted',last||'It is ready to use.',{kind:'info'})}catch(e){}
   if(at)openExplorer(at,lbl);C.disabled=false;C.hidden=true;F.hidden=true;
   if(opt.after)try{opt.after()}catch(e){}
   const b=document.createElement('button');b.className='pri d';b.textContent='Done';b.onclick=()=>close(true);o.querySelector('.stbtn').appendChild(b);b.focus();return}
  /* format.sh's own fail() already ends with "format it again.": say it once */
  msg.textContent='❌ '+(last||'The drive could not be formatted.')+(st2>=10&&st2<=13&&!/format it again\.$/i.test(last)?' Format it again.':'');
  try{notify('The drive could not be formatted',last||'See the message here.',{kind:'error'})}catch(e){}
  locked=false;C.disabled=false;F.disabled=false;check();if(opt.after)try{opt.after()}catch(e){}};
})}
/* ---- Settings › Storage and backup › Drives (storage56.js has none yet: this page's own section, before Backup) ---- */
function fmtStorSection(c){const box=document.createElement('div');box.className='f16';
 box.innerHTML=ttUi`<h4 class='sh4'>Drives</h4><p class='msg'>USB sticks and memory cards plugged into this computer. Formatting one erases everything on it and makes it an ordinary empty drive, which any computer, camera or TV can use.</p><div class='f16l'><p class='msg'>Looking for drives…</p></div>`;
 const L=box.querySelector('.f16l');
 const fill=async()=>{let disks=[],info={};try{info=await rd('info');disks=(await rd('disks')).disks||[]}catch(e){}
  if(fmtGuest()){L.replaceChildren();box.hidden=true;return}
  const own=typeof stkDisk=='function'?stkDisk(info&&info.mediaDev):'';const tg=(disks||[]).filter(k=>k.removable&&k.name!=own);
  L.replaceChildren();
  if(!tg.length){L.innerHTML=ttUi`<p class='msg'>Plug in a USB stick or memory card, then open this page again.</p>`;return}
  tg.forEach(k=>{const r=document.createElement('div');r.className='acr';r.innerHTML=ttUi`<span style='flex:1'></span><button class='ffm'>Format…</button>`;

   const lab=k.partitions.map(p=>p.label).filter(Boolean)[0]||'';r.firstChild.textContent=`🔌 ${k.name} — ${k.model||'USB drive'} — ${stkGB(k.bytes)}${lab?' — “'+lab+'”':''}${k.partitions.some(p=>p.fs=='iso9660')?' (a Rudolf OS stick)':''}`;
   r.lastChild.onclick=()=>fmtDlg(k.name,{label:lab,disk:k,after:fill});L.appendChild(r)})};
 fill();
 const bk=[...c.querySelectorAll('h4.sh4')].find(h=>/^Backup/.test(h.textContent.trim()));
 if(bk)c.insertBefore(box,bk);else c.appendChild(box);
 return box}
if(typeof storPanel=='function'){storPanel=__after(storPanel,function(c){try{fmtStorSection(c)}catch(e){}},"format163.js");}
