/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 4, items 1 and 3, and Part 5, item 4): the pages of full-disk encryption =====
   Built by Claude in Freebuff's place (the owner, 2026-12-07), on rudolfd's requests of Part 4, step 2 (iso/sys/rudolfd-fde.inc):
   - Update and recovery › Install Rudolf OS on this computer: "Encrypt the whole disk", off by default, with what it protects and
     what it costs under it. Ticked, a drive's "Install here…" opens this file's window instead of the plain one: the drive's
     erasing said, the passphrase twice (8 characters at least), the administrator (elevate(…,{fresh:'install'}), as every
     install), Bring your files' offer, then POST install?…&encrypt=1 with {"k"} in the body (never in the address). When the job
     ends: the recovery key (POST install/recovery-key) shown, "write it down, keep it off this computer", then typed back
     (POST install/recovery-test?disk=) before the last page; "Show it again" until then (rudolfd keeps it in memory until it has
     been typed back once, or the computer restarts). The window does not close while the job runs, and asks before it closes with
     the key not checked.
   - Security Settings › Drive encryption (Part 5, item 4's one place, after Data encryption): what is encrypted and with what
     (GET crypt/status): Rudolf OS's partition, on or off; each account's folder (its own key, always); on, "Change the
     passphrase…" (POST crypt/passphrase {"k","new"}, through the fresh prompt: an administrator's) and "Check the recovery key…"
     (POST crypt/test-recovery {"k"}; nothing changed). An administrator's buttons, greyed for a standard account.
     (Part 4, item 5) Under them, "Unlock with the TPM and a PIN" (crypt/status's "tpm"): Set a PIN… / Change the PIN… / Set the PIN
     again… (POST crypt/tpm-pin {"k","pin"}) and Stop using the PIN… (POST crypt/tpm-off {"k"}), each through the fresh prompt.
   The keys are cleared from their fields once sent. Native Settings draws the same rows (settings_upd.c, settings_sec.c fde_sec)
   and opens these same windows in a page of one action ("storgo fdeinst DISK [IMAGE]", "storgo fdepass", "storgo fderec", "storgo
   fdepin set|change|again", "storgo fdepinoff").
   Tests: iso/qt/shell2/fde164pg_t.js, iso/qt/shell2/tpmpin164pg_t.js (and iso/qt/webkit/tpmpin164_ci.py on Lite); native: iso/qt/native/settings_t.js. ===== */
window.__fde64=1;
const FDE_WHAT="Everything Rudolf OS keeps on the disk is encrypted: its saved data, settings, logs, caches and temporary files, and every account's folder, which keeps its own key as well.";
const FDE_COST="It costs a passphrase at every start, before anything else. If both the passphrase and the recovery key are lost, nobody can read the files again.";
const FDE_MIN=8;
/* (an element with its class and text) */
function fdeEl(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
/* (a password field in an .r2 row) */
function fdeField(lbl,cls,type){const r=fdeEl('div','r2'),l=fdeEl('label',null,lbl),d=fdeEl('div'),i=fdeEl('input',cls);i.type=type||'password';i.autocomplete='off';i.spellcheck=false;i.setAttribute('aria-label',lbl);i.style.width='16em';d.append(i);r.append(l,d);return [r,i]}
const fdeBar=()=>{const b=fdeEl('div','fdebar');b.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:12px';return b};
const fdeBtn=(t,cls,f)=>{const b=fdeEl('button',cls,t);b.onclick=f;return b};
const fdeWipe=(...ii)=>ii.forEach(i=>{if(i)i.value=''});
const fdeKeyNorm=k=>String(k||'').trim();

/* ---------- Update and recovery: the choice ---------- */
function fdeInstRow(c){
 const x=c.querySelector('.updx')||c,h=[...x.querySelectorAll('h4.sh4')].find(e=>e.textContent=='Install Rudolf OS on this computer');
 if(!h||x.querySelector('.fde64i'))return;const p=h.nextElementSibling&&h.nextElementSibling.tagName=='P'?h.nextElementSibling:h;
 const box=fdeEl('div','fde64i');
 box.innerHTML=ttUi`<div class='r2'><label>Encryption</label><div><label class='ck'><input type='checkbox' class='fdeck'> Encrypt the whole disk</label><div class='msg fdew'></div></div></div>`;
 box.querySelector('.fdew').textContent=FDE_WHAT+' '+FDE_COST;
 p.after(box)}
/* (settings25.js's Install here…: the encrypted install instead of the plain one) */
const fdeWanted=q=>{try{const b=q('.fdeck');return !!(b&&b.checked)}catch(e){return false}};

/* ---------- the encrypted install's window ---------- */
async function fdeInstall(name,img,onDone){
 if(!RD||!/^[a-z0-9]{2,16}$/.test(String(name||'')))return null;
 let k=null;try{k=((await rd('disks')).disks||[]).find(d=>d.name==name)}catch(e){}
 if(!k)return notify('Install here',`${name} is not plugged in.`,{kind:'error'}),null;
 const W=win('Install Rudolf OS, encrypted','💽',580,560),b=W.body;b.style.padding='14px';b.classList.add('fde64w');
 const S={stage:'ask',checked:false};
 W.onclose=()=>{if(W._ok)return;
  if(S.stage=='job'){notify('Install Rudolf OS, encrypted','The installation is running. This window shows the recovery key when it ends.',{kind:'error'});return false}
  if((S.stage=='key'||S.stage=='type')&&!S.checked){sdlg(W,'The recovery key is not checked',"Without it, a forgotten passphrase means nobody can read the files on "+name+". It can be shown again until this computer restarts.",[['Keep it open'],['Close anyway',()=>{W._ok=1;W.close()},1]]);return false}};
 const jl=fdeEl('pre','fdejob');jl.style.cssText='display:none;white-space:pre-wrap;word-break:break-word;font-size:12px;max-height:180px;overflow:auto;background:#0f172a;color:#e2e8f0;padding:8px;border-radius:6px';
 /* 1. the drive, what it costs, the passphrase twice */
 const t=fdeEl('p','fdeerase');t.append(fdeEl('b',null,`All partitions and files on ${name} (${k.model||'disk'}, ${fmtB(k.bytes)}) will be destroyed and replaced by Rudolf OS, encrypted.`));
 const w1=fdeEl('p','msg',FDE_WHAT),w2=fdeEl('p','msg',FDE_COST);
 const [r1,p1]=fdeField('Passphrase','fdep1'),[r2,p2]=fdeField('Again','fdep2');
 const nt=fdeEl('div','msg',`At least ${FDE_MIN} characters. A sentence of a few words is easy to remember and hard to guess.`);
 const m=fdeEl('div','msg fdem');m.style.color='#dc2626';
 const bar=fdeBar(),cancel=fdeBtn('Cancel',null,()=>W.close()),go=fdeBtn('Erase and install, encrypted','pri fdego',null);bar.append(cancel,go);
 b.append(t,w1,w2,r1,r2,nt,m,jl,bar);setTimeout(()=>{try{p1.focus()}catch(e){}},50);
 [p1,p2].forEach(i=>i.addEventListener('keydown',e=>{if(e.key=='Enter')go.click()}));
 go.onclick=async()=>{m.textContent='';const a=p1.value,a2=p2.value;
  if(a.length<FDE_MIN){m.textContent=`The passphrase is too short: at least ${FDE_MIN} characters.`;return p1.focus()}
  if(/[\r\n]/.test(a)){m.textContent='The passphrase is one line.';return p1.focus()}
  if(a!==a2){m.textContent='The two passphrases are not the same.';p2.value='';return p2.focus()}
  if(!await elevate(`Install Rudolf OS on ${name} (${k.model||''}, ${fmtB(k.bytes)}). EVERYTHING on this disk will be erased.`,{fresh:'install'}))return;
  if(typeof bringStep=='function'&&!await bringStep(k))return;
  const sha=img&&typeof imgSha=='function'?imgSha(img):'';
  go.disabled=true;cancel.disabled=true;p1.disabled=p2.disabled=true;S.stage='job';
  try{await rd(`install?disk=${name}&confirm=${name}&encrypt=1`+(img?'&image='+encodeURIComponent(img)+(sha?'&sha='+sha:''):''),{method:'POST',body:JSON.stringify({k:a})})}
  catch(e){fdeWipe(p1,p2);S.stage='ask';go.disabled=cancel.disabled=p1.disabled=p2.disabled=false;m.textContent=e.message;notify('Installation failed',e.message,{kind:'error'});return}
  fdeWipe(p1,p2);
  const j=await new Promise(res=>{jl.style.display='block';const iv=setInterval(async()=>{try{const j=await rd('job');jl.textContent=j.log||'';jl.scrollTop=jl.scrollHeight;if(!j.running&&j.status>=0){clearInterval(iv);res(j)}}catch(e){}},1000)});
  if(j.status!=0){S.stage='failed';const why=typeof instLast=='function'?instLast(j.log):'See the messages above.';m.textContent=why;cancel.textContent='Close';cancel.disabled=false;go.remove();
   notify('Installation failed',why,{kind:'error'});return}
  const warn=(/^STARTUP-WARNING: (.*)$/m.exec(j.log||'')||[])[1]||'';
  showKey(warn)};
 /* 2. the recovery key, shown, and 3. typed back once, checked against the new disk's own keyslot (fdeKeySteps, below) */
 const page=(...els)=>{b.replaceChildren(...els)};
 const showKey=warn=>fdeKeySteps(b,S,`install/recovery-test?disk=${name}`,`Rudolf OS is on ${name}, encrypted. Write this key down now and keep it somewhere other than this computer: it opens the disk if the passphrase is forgotten.`,()=>done(warn));
 /* 4. the last page: as the plain install's */
 function done(warn){S.stage='done';W._ok=1;
  const h=fdeEl('h3',null,warn?'Installed, but not ready to start everywhere':'Rudolf OS is installed');h.style.margin='0 0 8px';
  const s=fdeEl('p','fdeok','✓ The recovery key opens the disk.');
  const s2=fdeEl('p',null,warn||`Remove the disc or USB drive, then restart the computer to start Rudolf OS from ${name}. Its passphrase is asked at every start.`);
  const bb=fdeBar();
  if(warn){bb.append(fdeBtn('Close',null,()=>W.close()));notify('Rudolf OS is installed, with a warning','Its start-up files are older than its system: see Update and recovery.',{kind:'error'})}
  else{bb.append(fdeBtn('Later',null,()=>W.close()),fdeBtn('Restart now','pri',()=>{try{fsFlush()}catch(e){}setTimeout(()=>rdPost('power?action=reboot').catch(()=>{}),800)}));notify('Rudolf OS is installed','Remove the disc or USB drive, then restart.',{kind:'info'})}
  page(h,s,s2,bb);try{onDone&&onDone(!!warn)}catch(e){}}
 return W}

/* The recovery key of an encrypted install, shown in the install's window (B, its body), then typed back once (POST TEST with
   {"k"}, against the new drive's own keyslot), with "Show it again" until then: Install here's (above) and Install beside's
   (beside63.js, 1.6.4 Part 5, item 3). S.stage is "key" or "type" until it is checked (S.checked), so the window can ask before it
   closes; LAST draws the last page. The key is never kept by the page: the field is cleared once sent. */
async function fdeKeySteps(b,S,test,intro,last){
 const page=(...els)=>{b.replaceChildren(...els)};
 async function showKey(){S.stage='key';let key='';
  try{key=(await rd('install/recovery-key',{method:'POST'})).key||''}catch(e){key=''}
  const h=fdeEl('h3',null,'Your recovery key');h.style.margin='0 0 8px';
  const s=fdeEl('p',null,intro);
  const kd=fdeEl('div','fdekey',key||'The recovery key could not be read.');kd.style.cssText='font:600 18px/1.6 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.04em;padding:10px 12px;margin:6px 0 10px;border:1px solid var(--bd,#cbd5e1);border-radius:6px;user-select:all;word-break:break-all';
  const s2=fdeEl('p','msg','If both the passphrase and this key are lost, nobody can read the files again. Do not keep it in a file on this computer.');
  const bb=fdeBar(),nx=fdeBtn('I have written it down','pri fdenext',()=>typeKey());if(!key)nx.disabled=true;bb.append(nx);
  page(h,s,kd,s2,bb);key='';setTimeout(()=>{try{nx.focus()}catch(e){}},50)}
 function typeKey(){S.stage='type';
  const h=fdeEl('h3',null,'Check the recovery key');h.style.margin='0 0 8px';
  const s=fdeEl('p',null,'Type the recovery key you wrote down, to check it before you restart.');
  const [r,i]=fdeField('Recovery key','fderk','text');i.style.width='100%';i.style.fontFamily='ui-monospace,Menlo,Consolas,monospace';
  const em=fdeEl('div','msg fdem');em.style.color='#dc2626';
  const bb=fdeBar(),again=fdeBtn('Show it again','fdeagain',()=>{fdeWipe(i);showKey()}),ck=fdeBtn('Check','pri fdecheck',null);bb.append(again,ck);
  i.addEventListener('keydown',e=>{if(e.key=='Enter')ck.click()});
  ck.onclick=async()=>{em.textContent='';const v=fdeKeyNorm(i.value);if(!v){em.textContent='Type the recovery key.';return i.focus()}
   ck.disabled=again.disabled=true;
   try{await rd(test,{method:'POST',body:JSON.stringify({k:v})});fdeWipe(i);S.checked=true;last()}
   catch(e){ck.disabled=again.disabled=false;em.textContent=/does not open/i.test(e.message)?'That is not the recovery key shown: check what you wrote down, or show it again.':e.message;i.focus()}};
  page(h,s,r,em,bb);setTimeout(()=>{try{i.focus()}catch(e){}},50)}
 return showKey()}

/* ---------- Security Settings › Drive encryption ---------- */
async function fdeState(){if(!RD)return null;try{const j=await rd('crypt/status');return typeof j.encrypted=='boolean'?j:null}catch(e){return null}}
function fdeSecRow(c){
 if(!RD||c.querySelector('.fde64'))return;
 const box=fdeEl('div','fde64');
 box.innerHTML=ttUi`<h4 class='sh4'>Drive encryption</h4><p class='msg fdet' style='margin:2px 0 6px'></p><div class='fdel' style='font-size:13px;margin-bottom:6px'></div><div class='rmrow' style='justify-content:flex-start;gap:6px'></div>`;
 const v=c.querySelector('.v50'),fw=c.querySelector('.fw50'),at=v||fw;if(at&&at.nextSibling)c.insertBefore(box,at.nextSibling);else c.appendChild(box);
 const t=box.querySelector('.fdet'),ll=box.querySelector('.fdel'),row=box.querySelector('.rmrow');
 const line=(s,grey)=>{const d=fdeEl('div',null,s);if(grey)d.style.color='#6b7280';ll.appendChild(d)};
 const draw=async()=>{row.replaceChildren();ll.replaceChildren();const s=await fdeState();{const o=box.querySelector('.fdetpm');if(o)o.remove()}
  if(!s){t.textContent='Not available.';return}
  if(s.encrypted){t.textContent="On: Rudolf OS's partition is encrypted. Its passphrase is asked at every start; the recovery key opens it too.";
   line(`🔒 Rudolf OS's partition${s.part?' ('+s.part+')':''}: encrypted (LUKS2)`);line("🔒 Each account's folder: encrypted with its own password's key as well");
   line('Not encrypted: the start-up files, which are signed and checked instead.',1);
   const adm=isAdmin(),b1=fdeBtn('Change the passphrase…','fdepass',()=>fdePassDlg()),b2=fdeBtn('Check the recovery key…','fderec',()=>fdeRecDlg());b1.disabled=b2.disabled=!adm;row.append(b1,b2);
   if(!adm)row.append(fdeEl('span','msg',' An administrator can change these.'));
   fdeTpmRows(box,s.tpm,adm)}
  else{t.textContent="Off: Rudolf OS's partition is not encrypted. Each account's folder is still encrypted with its own password's key.";
   line("○ Rudolf OS's partition: not encrypted");line("🔒 Each account's folder: encrypted with its own password's key");
   line('The whole disk can be encrypted only when Rudolf OS is installed: Update and recovery › Install Rudolf OS on this computer, with Encrypt the whole disk.',1)}};
 box.__draw=draw;draw()}
/* (1.6.4 Part 4, item 5: the TPM with a PIN; built by Claude in Freebuff's place on rudolfd's crypt/status "tpm", crypt/tpm-pin and
   crypt/tpm-off) Under the passphrase's buttons, when crypt/status's tpm says a chip answers (or a PIN is set): what it does, its state
   and its buttons. An administrator's buttons, greyed for a standard account. */
const FDE_PIN=/^[0-9]{6,12}$/;
function fdeTpmRows(box,t,adm){
 const old=box.querySelector('.fdetpm');if(old)old.remove();
 if(!t||typeof t!='object'||!(t.chip||t.pin))return;
 const d=fdeEl('div','fdetpm');d.style.marginTop='12px';
 const h=fdeEl('div','fdetpmh','Unlock with the TPM and a PIN');h.style.cssText='font-size:13px;font-weight:600';
 const ll=fdeEl('div','fdetpml');ll.style.cssText='font-size:13px';
 const line=(s,grey)=>{const e=fdeEl('div',null,s);if(grey)e.style.color='#6b7280';ll.appendChild(e)};
 const row=fdeEl('div','rmrow fdetpmb');row.style.cssText='justify-content:flex-start;gap:6px';
 const btn=(l,cls,f)=>{const b=fdeBtn(l,cls,f);b.disabled=!adm;row.append(b)};
 const st=String(t.state||'none');
 if(!t.pin){line('Off: the passphrase is asked at every start.');
  line("On, the TPM opens the disk at start-up with a PIN of 6 to 12 digits, while Secure Boot's settings and keys stay as they were when the PIN was set. The passphrase and the recovery key still open it.",1);
  btn('Set a PIN…','fdepin',()=>fdePinDlg('set'))}
 else if(st=='changed'){line('Secure Boot changed since the PIN was set: the PIN is not used until it is set again. The passphrase opens the disk meanwhile.');
  btn('Set the PIN again…','fdepin',()=>fdePinDlg('again'));btn('Stop using the PIN…','fdepinoff',()=>fdePinOffDlg())}
 else if(st=='locked'){line('The TPM is not taking PINs for a while, after too many wrong ones. The passphrase opens the disk meanwhile.');
  btn('Stop using the PIN…','fdepinoff',()=>fdePinOffDlg())}
 else if(st=='nochip'||!t.chip){line('The TPM does not answer, so the PIN cannot be used. The passphrase opens the disk.');
  btn('Stop using the PIN…','fdepinoff',()=>fdePinOffDlg())}
 else{line('On: the PIN is asked at every start. The passphrase and the recovery key still open the disk.');
  if(typeof t.left=='number'&&t.left>=0)line(`Wrong PINs the TPM still takes before it stops for a while: ${t.left}.`,1);
  btn('Change the PIN…','fdepin',()=>fdePinDlg('change'));btn('Stop using the PIN…','fdepinoff',()=>fdePinOffDlg())}
 d.append(h,ll,row);box.appendChild(d)}
const fdeRedraw=()=>document.querySelectorAll('.fde64').forEach(b=>{try{b.__draw&&b.__draw()}catch(e){}});
/* Set a PIN… / Set the PIN again… / Change the PIN… (the current passphrase or the recovery key, the PIN twice) */
function fdePinDlg(mode){
 if(!RD||!isAdmin())return notify('Drive encryption','An administrator can set the PIN.',{kind:'error'}),null;
 const ti=mode=='again'?'Set the PIN again':mode=='change'?'Change the PIN':'Set a PIN';
 const W=win(ti,'🔢',480,420),b=W.body;b.style.padding='14px';b.classList.add('fde64n');
 const s=fdeEl('p',null,mode=='again'?"Secure Boot changed since the PIN was set. Setting it again seals it to Secure Boot as it is now: the TPM opens the disk with the PIN only while that stays the same.":"The TPM opens Rudolf OS's partition at start-up with this PIN, only while Secure Boot's settings and keys stay as they are now. The passphrase and the recovery key still open it.");
 const [r0,c0]=fdeField('Passphrase or recovery key','fdecur'),[r1,n1]=fdeField('PIN','fdepin1'),[r2,n2]=fdeField('Again','fdepin2');
 [n1,n2].forEach(i=>{i.inputMode='numeric';i.maxLength=12});
 const nt=fdeEl('div','msg','6 to 12 digits. After a few wrong PINs the TPM stops taking them for a while.'),m=fdeEl('div','msg fdem');m.style.color='#dc2626';
 const bar=fdeBar(),cl=fdeBtn('Close',null,()=>W.close()),go=fdeBtn(mode=='set'?'Set the PIN':mode=='again'?'Set it again':'Change','pri fdego',null);bar.append(cl,go);
 b.append(s,r0,r1,r2,nt,m,bar);W.onclose=()=>{fdeWipe(c0,n1,n2)};setTimeout(()=>{try{c0.focus()}catch(e){}},50);
 [c0,n1,n2].forEach(i=>i.addEventListener('keydown',e=>{if(e.key=='Enter')go.click()}));
 go.onclick=async()=>{m.textContent='';const cur=fdeKeyNorm(c0.value),a=n1.value;
  if(!cur){m.textContent='Type the current passphrase, or the recovery key.';return c0.focus()}
  if(!FDE_PIN.test(a)){m.textContent='A PIN is 6 to 12 digits.';return n1.focus()}
  if(a!==n2.value){m.textContent='The two PINs are not the same.';n2.value='';return n2.focus()}
  if(!await elevate("Unlock Rudolf OS's encrypted drive with the TPM and a PIN",{fresh:'crypt/tpm-pin'}))return;
  go.disabled=true;m.style.color='';m.textContent='Sealing the PIN in the TPM…';
  try{await rd('crypt/tpm-pin',{method:'POST',body:JSON.stringify({k:cur,pin:a})});fdeWipe(c0,n1,n2);
   notify('Drive encryption','The PIN is set: it is asked at every start. The passphrase and the recovery key still open the disk.',{kind:'info'});try{logEvt('sys',`${USER.n} set the TPM's PIN of Rudolf OS's encrypted drive`)}catch(e){}W.close();fdeRedraw()}
  catch(e){go.disabled=false;m.style.color='#dc2626';fdeWipe(c0);m.textContent=/does not open/i.test(e.message)?'That passphrase or recovery key does not open the disk. Nothing was changed.':e.message;c0.focus()}};
 return W}
/* Stop using the PIN… (the passphrase or the recovery key) */
function fdePinOffDlg(){
 if(!RD||!isAdmin())return notify('Drive encryption','An administrator can stop using the PIN.',{kind:'error'}),null;
 const W=win('Stop using the PIN','🔢',480,300),b=W.body;b.style.padding='14px';b.classList.add('fde64o');
 const s=fdeEl('p',null,"The PIN is taken out of Rudolf OS's partition: the passphrase is asked at every start again. The recovery key still opens it.");
 const [r0,c0]=fdeField('Passphrase or recovery key','fdecur');
 const m=fdeEl('div','msg fdem');m.style.color='#dc2626';
 const bar=fdeBar(),cl=fdeBtn('Close',null,()=>W.close()),go=fdeBtn('Stop using the PIN','pri fdego',null);bar.append(cl,go);
 b.append(s,r0,m,bar);W.onclose=()=>{fdeWipe(c0)};setTimeout(()=>{try{c0.focus()}catch(e){}},50);
 c0.addEventListener('keydown',e=>{if(e.key=='Enter')go.click()});
 go.onclick=async()=>{m.textContent='';const cur=fdeKeyNorm(c0.value);
  if(!cur){m.textContent='Type the passphrase, or the recovery key.';return c0.focus()}
  if(!await elevate("Stop unlocking Rudolf OS's encrypted drive with the TPM and a PIN",{fresh:'crypt/tpm-off'}))return;
  go.disabled=true;
  try{await rd('crypt/tpm-off',{method:'POST',body:JSON.stringify({k:cur})});fdeWipe(c0);
   notify('Drive encryption','The PIN is no longer used: the passphrase is asked at every start.',{kind:'info'});try{logEvt('sys',`${USER.n} stopped using the TPM's PIN of Rudolf OS's encrypted drive`)}catch(e){}W.close();fdeRedraw()}
  catch(e){go.disabled=false;fdeWipe(c0);m.textContent=/does not open/i.test(e.message)?'That passphrase or recovery key does not open the disk. Nothing was changed.':e.message;c0.focus()}};
 return W}
/* Change the passphrase… (the current passphrase or the recovery key, the new one twice) */
function fdePassDlg(){
 if(!RD||!isAdmin())return notify('Drive encryption','An administrator can change the passphrase.',{kind:'error'}),null;
 const W=win('Change the passphrase','🔒',480,380),b=W.body;b.style.padding='14px';b.classList.add('fde64p');
 const s=fdeEl('p',null,"The passphrase asked at every start, before Rudolf OS starts. The recovery key is kept: it still opens the disk.");
 const [r0,c0]=fdeField('Passphrase or recovery key','fdecur'),[r1,n1]=fdeField('New passphrase','fden1'),[r2,n2]=fdeField('Again','fden2');
 const nt=fdeEl('div','msg',`At least ${FDE_MIN} characters.`),m=fdeEl('div','msg fdem');m.style.color='#dc2626';
 const bar=fdeBar(),cl=fdeBtn('Close',null,()=>W.close()),go=fdeBtn('Change','pri fdego',null);bar.append(cl,go);
 b.append(s,r0,r1,r2,nt,m,bar);W.onclose=()=>{fdeWipe(c0,n1,n2)};setTimeout(()=>{try{c0.focus()}catch(e){}},50);
 [c0,n1,n2].forEach(i=>i.addEventListener('keydown',e=>{if(e.key=='Enter')go.click()}));
 go.onclick=async()=>{m.textContent='';const cur=fdeKeyNorm(c0.value),a=n1.value;
  if(!cur){m.textContent='Type the current passphrase, or the recovery key.';return c0.focus()}
  if(a.length<FDE_MIN){m.textContent=`The new passphrase is too short: at least ${FDE_MIN} characters.`;return n1.focus()}
  if(/[\r\n]/.test(a)){m.textContent='The passphrase is one line.';return n1.focus()}
  if(a!==n2.value){m.textContent='The two new passphrases are not the same.';n2.value='';return n2.focus()}
  if(!await elevate("Change the passphrase of Rudolf OS's encrypted drive",{fresh:'crypt/passphrase'}))return;
  go.disabled=true;
  try{await rd('crypt/passphrase',{method:'POST',body:JSON.stringify({k:cur,new:a})});fdeWipe(c0,n1,n2);
   notify('Drive encryption','The passphrase is changed. The recovery key still opens the disk.',{kind:'info'});try{logEvt('sys',`${USER.n} changed the passphrase of Rudolf OS's encrypted drive`)}catch(e){}W.close()}
  catch(e){go.disabled=false;fdeWipe(c0);m.textContent=/does not open/i.test(e.message)?'That passphrase or recovery key does not open the disk. Nothing was changed.':e.message;c0.focus()}};
 return W}
/* Check the recovery key… (nothing changed) */
function fdeRecDlg(){
 if(!RD||!isAdmin())return notify('Drive encryption','An administrator can check the recovery key.',{kind:'error'}),null;
 const W=win('Check the recovery key','🔑',480,280),b=W.body;b.style.padding='14px';b.classList.add('fde64r');
 const s=fdeEl('p',null,"Type the recovery key you wrote down. Nothing is changed: this only checks that it opens Rudolf OS's partition.");
 const [r,i]=fdeField('Recovery key','fderk','text');i.style.width='100%';i.style.fontFamily='ui-monospace,Menlo,Consolas,monospace';
 const m=fdeEl('div','msg fdem'),bar=fdeBar(),cl=fdeBtn('Close',null,()=>W.close()),go=fdeBtn('Check','pri fdego',null);bar.append(cl,go);
 b.append(s,r,m,bar);W.onclose=()=>{fdeWipe(i)};setTimeout(()=>{try{i.focus()}catch(e){}},50);
 i.addEventListener('keydown',e=>{if(e.key=='Enter')go.click()});
 go.onclick=async()=>{m.textContent='';m.style.color='#dc2626';const v=fdeKeyNorm(i.value);if(!v){m.textContent='Type the recovery key.';return i.focus()}
  go.disabled=true;
  try{await rd('crypt/test-recovery',{method:'POST',body:JSON.stringify({k:v})});fdeWipe(i);m.style.color='#16a34a';m.textContent="✓ It opens Rudolf OS's partition. Keep it where it is, away from this computer."}
  catch(e){m.textContent=/does not open/i.test(e.message)?'✗ That key does not open it. Check what you wrote down.':e.message}
  go.disabled=false};
 return W}

if(typeof updPanel=='function')updPanel=__after(updPanel,function(c){if(typeof RD=='undefined'||!RD)return;try{fdeInstRow(c)}catch(e){console.warn('fde64',e)}},'fde64.js');
if(typeof secPanelS=='function')secPanelS=__after(secPanelS,function(c,W){try{fdeSecRow(c)}catch(e){console.warn('fde64',e)}},'fde64.js');
