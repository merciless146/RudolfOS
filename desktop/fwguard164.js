/* ===== 1.6.4 (docs/plan-1.6.4.md Part 13, item 3): Settings › Devices › Start-up and Recovery =====
   A firmware update can stop Recovery (and the normal start) from starting: a Secure Boot revocation (the UEFI dbx, shim's
   SBAT level) that revokes the shim, the boot menu or the kernel bundle, or a firmware (BIOS) update that resets Secure Boot's
   keys, shim's list (MokList) or the boot entries. rudolfd's GET fw/guard says where this computer stands: Secure Boot
   on/off/setup, Rudolf OS's key enrolled, Recovery official, and the drive's start-up files against the firmware's own lists
   now (rudolf-sbguard: "cannot tell" is never shown as safe); its `update` says what the first start after a firmware update
   found and did. "Check an update file…" sends the file to POST fw/guard/check?kind=dbx|sbat (chosen by the file: .sbat or
   .txt is shim's SBAT level, anything else a dbx list) and shows rudolfd's why: allowed, or refused and why. Drawn as text. */
window.__fwguard164=1;
const FW_KIND=f=>/\.(sbat|txt)$/i.test(String(f.name||''))?'sbat':'dbx';
function fwGuardSec(){return ttUi`<h4 style='margin:12px 0 4px'>Start-up and Recovery</h4><div class='fwg'><div class='msg'>Reading the firmware's lists…</div></div>`}
async function fwGuardLoad(box){
  const el=box.querySelector('.fwg');if(!el)return;
  let g=null;try{g=await rd('fw/guard')}catch(e){el.textContent='';const p=document.createElement('div');p.className='msg';p.textContent='The start-up check could not be read: '+e.message;el.appendChild(p);return}
  if(!el.isConnected)return;el.textContent='';
  const rows=[],notes=[],add=(ic,name,small,warn)=>rows.push(ttUi`<tr><td style='width:28px'>${ic}</td><td><b>${name}</b><br><small${warn?ttUi` style="color:#b45309"`:''}>${small}</small></td><td></td></tr>`);
  if(!g.uefi){add('🖥️','UEFI firmware','this computer started without it',0);
    notes.push('This computer did not start with UEFI firmware, so it has no Secure Boot and no revocation lists to read.')}
  else{
    const sb=g.secureboot;
    add('🔒','Secure Boot',sb=='on'?'on':sb=='off'?'off — turn it on in the firmware’s setup':sb=='setup'?'in Setup Mode (no platform key)':'cannot tell',sb!='on');
    add('🔑','Rudolf OS’s key',g.mok===true?'enrolled (shim’s list)':g.mok===false?'not enrolled':'cannot tell',g.mok!==true);
    if(g.mok===false)notes.push('Rudolf OS’s key is not enrolled: Settings › Security › Prepare Secure Boot, then MokManager at the next start.');
    const rv=g.recovery;
    add('♻️','Recovery',rv=='official'?'the official one':rv=='other'||rv=='missing'?'not the official one':'cannot tell',rv!='official');
    if(rv!='official')notes.push(rv=='other'||rv=='missing'?'Recovery on this drive is not the official one: Settings › Update and recovery › Put back the official start-up files.':'Recovery: cannot tell whether it is the official one.');
    const gd=g.guard,rev=[];
    if(gd&&gd.files)for(const f of gd.files){if(!f||!f.revoked)continue;const w=Array.isArray(f.why)?f.why.join('; '):f.why;rev.push(devEsc(f.name||'A start-up file')+' is revoked at the next start'+(w?': '+devEsc(w):'.'))}
    if(!gd){add('🧾','Start-up files','cannot tell',1);notes.push('The start-up files could not be checked: the check did not answer.')}
    else if(rev.length){add('🧾','Start-up files',rev.length==1?'revoked':rev.length+' revoked',1);rev.forEach(n=>notes.push(n))}
    else if(gd.ok!==true||gd.safe!==true){add('🧾','Start-up files','cannot tell',1);notes.push('The start-up files cannot be told apart from a revoked one: a list could not be read.')}
    else add('🧾','Start-up files','not revoked by the lists now',0);
  }
  el.innerHTML=ttUi`<table class='dvt' style='width:100%;border-collapse:collapse'>${rows}</table>`;
  {const p=document.createElement('div');p.className='msg';p.style.margin='0 0 4px';p.textContent='The start-up files are shim, MokManager, the boot menu, rudolf.efi and recovery.efi. A revocation that lists one of them is applied by the firmware at the next start, so it is found here first.';el.appendChild(p)}
  notes.forEach(n=>{const p=document.createElement('div');p.className='msg';p.textContent=n;el.appendChild(p)});
  const u=g.update;
  if(u){const d=document.createElement('div');d.className='msg';d.style.marginTop='6px';d.innerHTML=ttUi`<b>After the firmware update:</b> ${u.from||'unknown'} → ${u.to||'unknown'}`;el.appendChild(d);
    (u.lines||[]).forEach(l=>{const p=document.createElement('div');p.className='msg';p.textContent='• '+l;el.appendChild(p)})}
  const b=document.createElement('button');b.className='fwgc';b.textContent='Check an update file…';el.appendChild(b);
  const fi=document.createElement('input');fi.type='file';fi.className='fwgf';fi.accept='.bin,.efiauth,.efiauth2,.dbx,.sbat,.txt';fi.style.display='none';el.appendChild(fi);
  const res=document.createElement('div');res.className='msg fwgr';res.style.marginTop='6px';res.style.marginBottom='6px';el.appendChild(res);
  b.onclick=()=>fi.click();
  fi.onchange=async()=>{const f=fi.files&&fi.files[0];fi.value='';if(!f)return;res.textContent='Checking '+f.name+'…';
    try{const j=await rd('fw/guard/check?kind='+FW_KIND(f),{method:'POST',body:f});res.textContent=(j.allowed===true?'Allowed: ':'Refused: ')+(j.why||'')}
    catch(e){res.textContent='Refused: '+e.message}};
}
