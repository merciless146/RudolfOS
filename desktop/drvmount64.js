/* ===== 1.6.4 (docs/plan-1.6.4.md Part 20, "Dual boot and other drives"; track DP): opening a drive inside this computer.
   rudolfd's POST mount?dev=X answers an internal partition (Windows' on a dual-boot computer, another internal disk) with 403
   {"prompt":"admin","internal":true} until the body carries an administrator's {"n","p"}; 429 (with "prompt") after too many wrong
   passwords; Guest and nobody 403 without "prompt" (never asked). GET disks gives each partition "internal" (a prompt will come),
   from devplug's record "readonly" and "why" (Windows not shut down fully: opened read only) and "mine" (false: open for another
   sign-in). Every caller of mount?dev= opens a drive here: File Explorer's sidebar, Rudolf's picker, Emu's places, Copy to another
   drive, Bring your files, the USB stick's backups. The password is only ever in the request's body: never in an address, the log,
   the page's storage, or kept after the request (elevate's answer is dropped as soon as it is sent). ===== */
/* 1.6.4 (Part 20, "Windows on Rudolf OS's own disk"; track DO): the partitions of a disk (as GET disks has it) that the places
   list. Rudolf OS's own disk (rudolfd's "system"): only those devplug would open ("opens": Windows' beside it, Install beside's
   dual boot), each a drive inside this computer (the shield; an administrator's password), never the rest of it (its start-up
   partitions, RUDOLFDATA, the EFI system partition, MSR, Windows Recovery) and never the disk itself (no Format, no Eject); null:
   another disk, for the caller's own rules. An older rudolfd (no "system"): its own disk, a partition of it in use outside /media,
   left out as before */
function drvParts(dk){if(!dk)return[];if(dk.system)return(dk.partitions||[]).filter(p=>p&&p.opens===true&&p.fs&&p.name);
 if(/^dm-/.test(dk.name||'')||(dk.partitions||[]).some(x=>x.mount&&!/^\/media\//.test(x.mount)))return[];return null}
const drvGuest=()=>!(typeof USER=='object'&&USER)||USER.r=='guest';
/* the drive's name as the places show it: its label, else the partition's name */
const drvName=pt=>(pt&&(pt.label||pt.name))||'the drive';
/* (rudolfd's words for "Windows did not shut down fully" said as what to do about it) */
function drvWhy(pt){const w=String(pt&&pt.why||'').trim();if(!w)return pt&&pt.readonly?'This drive is opened read only: nothing can be saved on it.':'';
 if(/Fast Startup|shut down fully/i.test(w))return'Windows was not shut down fully: start Windows and choose Shut down, or turn off Fast Startup, to write here.';
 return w[0].toUpperCase()+w.slice(1)+(/[.!?]$/.test(w)?'':'.')}
/* what the places say of it, in a word: '' (opens as any drive), 'ask' (an administrator's password first), 'other' (open for
   another sign-in), 'guest' (never in the Guest session) */
function drvState(pt){if(!pt||!pt.internal)return'';if(pt.mount&&pt.mine===false)return'other';if(pt.mount)return'';return drvGuest()?'guest':'ask'}
const DRV_TIP={ask:'A drive inside this computer: an administrator’s password is asked to open it.',other:'Open for another sign-in: it can be opened here once that sign-in has ended.',guest:'Guest cannot open a drive inside this computer.'};
/* one request: {status, j} */
async function drvPost(dev,body,ro){try{const r=await fetch('/api/mount?dev='+encodeURIComponent(dev)+(ro?'&ro=1':''),{method:'POST',headers:{'X-Rudolf-Token':RD.token},body});
  return{status:r.status,j:await r.json().catch(()=>({ok:false,error:'HTTP '+r.status}))}}catch(e){return{status:0,j:{ok:false,error:'Rudolf OS’s system service did not answer. Try again.'}}}}
const drvSay=t=>{t=String(t||'It could not be opened.').trim();t=t[0].toUpperCase()+t.slice(1);return/[.!?]$/.test(t)?t:t+'.'};
/* opens the partition PT ({name, mount, internal, mine}, as GET disks has it, or just {name}) and answers its folder (/media/NAME).
   opt.title: the drive's name as the caller shows it (the prompt's title says it); opt.ask false: never ask (a look for backups),
   an internal drive that is closed is then refused; (1.6.5) opt.ro: opened to copy from it only; opt.say: the prompt's own words, a
   row of the translations. Throws an Error with rudolfd's reason, or "an administrator did not allow it" */
async function drvOpen(pt,opt){opt=opt||{};if(!RD)throw new Error('This needs the installed Rudolf OS (bootable disc or USB).');
 const dev=pt&&pt.name,name=opt.title||drvName(pt);if(!dev)throw new Error('No drive was given.');
 if(pt.mount&&!(pt.internal&&pt.mine===false))return pt.mount;
 if(pt.internal&&pt.mount&&pt.mine===false)throw new Error('“'+name+'” is open for another sign-in: it can be opened here once that sign-in has ended.');
 let r=await drvPost(dev,undefined,opt.ro);
 if(!r.j.ok&&r.j.prompt=='admin'&&(r.status==403||r.status==429)){
  if(opt.ask===false)throw new Error('“'+name+'” is a drive inside this computer: it opens after an administrator’s password.');
  if(drvGuest())throw new Error('Guest cannot open a drive inside this computer.');
  let why='';
  for(let i=0;i<5&&!r.j.ok&&r.j.prompt=='admin';i++){
   if(r.status==429)throw new Error('Not opened: '+drvSay(r.j.error).replace(/^./,c=>c.toLowerCase())+' The drive stays closed until then.');
   const base='Open '+name+' — an administrator’s password is needed';
   let cr=await elevate(opt.say?(why?T_(drvSay(why))+' ':'')+T_(opt.say):why?drvSay(why)+' '+base:base,{cred:1});
   if(!cr)throw Object.assign(new Error('“'+name+'” was not opened: an administrator did not allow it.'),{cancelled:1});
   const body=JSON.stringify({n:cr.n,p:cr.p});cr.p='';cr=null;
   r=await drvPost(dev,body,opt.ro);why=r.j.ok?'':r.j.error}}
 if(!r.j.ok)throw new Error(drvSay(r.j.error));
 pt.mount='/media/'+dev;if(pt.internal)pt.mine=true;
 /* (read only and why come from devplug's record of the drive, made as it was mounted: asked again) */
 try{const d=await rd('disks');for(const k of d.disks||[])for(const x of k.partitions||[])if(x.name==dev){['readonly','why','mine','internal','opens'].forEach(f=>{if(f in x)pt[f]=x[f]});if(x.mount)pt.mount=x.mount}}catch(e){}
 return pt.mount}
/* the shield on a drive's row (a prompt will come), or the reason it cannot be opened here */
function drvMark(el,pt){const s=drvState(pt);if(!s)return el;el.dataset.drvstate=s;el.title=DRV_TIP[s];
 if(s=='ask'){const i=document.createElement('b');i.className='drvshield';i.textContent='🛡️';i.setAttribute('aria-label','an administrator’s password is asked');el.appendChild(i)}
 else el.classList.add('drvoff');return el}
/* a read-only drive's banner (why it is read only), above its files in File Explorer */
function drvBanner(why){const b=document.createElement('div');b.className='drvro';b.setAttribute('role','status');b.textContent='🔒 '+why;return b}
