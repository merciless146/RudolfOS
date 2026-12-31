/* ===== Rudolf OS 1.6.1 (docs/plan-1.6.1.md Part 19): Settings › Display › Graphics driver =====
   "Open (NVK)" (nouveau and Mesa's NVK, the default) or "NVIDIA's driver" (its open kernel modules and its own OpenGL
   and Vulkan libraries, the signed system extension nvidia-driver). Shown only on a computer with an NVIDIA card; NVIDIA's
   driver offered only for GeForce 16 and newer (rudolfd's gpu/driver says why not). Changing it needs an administrator's
   password (rudolfd checks it) and takes effect at the next start. When NVIDIA's driver could not be used, the computer
   switched back to the open driver by itself: a notification says so once, at the next sign-in. Standard and Native
   alike (the page draws Settings in both). Drawn as text. */
window.__gpudrv61=1;
async function gdStatus(){try{return await rd('gpu/driver')}catch(e){return null}}
function gdNow(s){return s.inUse=='nvidia'?`NVIDIA's driver${s.version?' '+s.version:''}`:'the open driver (NVK)'}
/* 1.6.5 (the owner's Asus, 2026-12-31: a GeForce card on the open driver, a game drawn with stretched triangles, and three places to go to
   for NVIDIA's own) one button: the driver downloaded, installed and chosen for the next start (rudolfd's gpu/driver/install, a job whose
   lines are shown), then Restart now. The choice is shown once the driver is there. With Steam installed the open one is not called the
   recommended one, and one notification after the sign-in says that NVIDIA's can be had (gpu/driver: "steam", "offerSteam"). */
const GD_NAME="NVIDIA's driver",GD_OPEN='Open (NVK): nouveau and Mesa';let GD_LOG='',GD_RUN=false;
function gdSize(s){const n=s.offer&&+s.offer.size;return n>0?` (${Math.round(n/1048576)} MB)`:''}
/* the job's lines as people read them: without the program's own (indented) and the "step", "done" and "error" words before them */
function gdLines(t){return String(t||'').split('\n').filter(l=>/^(step|done|error|offline)\b/.test(l)).map(l=>l.replace(/^(done|error|offline): /,'').replace(/^step (\d\/\d) /,'$1  ').replace(/ \(\d+ bytes\)$/,'').replace(/^(\d\/\d  )?(.)/,(m,a,b)=>(a||'')+b.toUpperCase())+'.').join('\n')}
const gdReboot=()=>{try{fsFlush()}catch(e){}rdPost('power?action=reboot').catch(e=>notify('Restart',e.message,{kind:'error'}))};
function gdFill(d,s){
 d.innerHTML=ttUi`<h4 class='sh4'>Graphics driver</h4><div class='r2'><label for='gdsel'>NVIDIA card</label><div><select id='gdsel'><option value='open'></option><option value='nvidia'></option></select>
   <div class='msg gdn'></div><div class='msg gdw'></div><div class='rmrow gdb' style='justify-content:flex-start'><button class='gdi'></button><button class='gdr'>Restart now</button><button class='gdt'>NVIDIA's licence</button></div>
   <div class='msg gdo' style='white-space:pre-line' hidden></div><div class='msg gdl' style='white-space:pre-wrap' hidden></div>
   <div class='msg'>Changes take effect when Rudolf OS restarts. If NVIDIA's driver cannot be used, Rudolf OS goes back to the open driver by itself and says so. Recovery mode always uses the open driver. NVIDIA's driver comes with NVIDIA's own licence: Rudolf OS passes its files on unmodified, as its section 1.d allows, and it may be used only on GeForce and Titan cards (its 2.8).</div></div></div>`;
 const q=x=>d.querySelector(x),sel=q('#gdsel'),X=s.extension||{},there=!!(X.installed||s.offer&&s.offer.installed),get=s.offered&&!there,o=sel.options;
 o[0].textContent=GD_OPEN+(s.steam&&s.offered?'':' (recommended)');o[1].textContent=GD_NAME;sel.value=s.choice=='nvidia'?'nvidia':'open';o[1].disabled=(!s.offered||!there)&&s.choice!='nvidia';sel.disabled=GD_RUN||o[1].disabled&&s.choice=='open';
 q('.gdn').textContent=`${s.name||s.card}: now using ${gdNow(s)}.`+(s.choice!=s.inUse?` At the next start: ${s.choice=='nvidia'?GD_NAME:'the open driver'}.`:'');
 q('.gdw').textContent=s.fellBack?`Switched back to the open driver on ${new Date(s.fellBack.at).toLocaleString()}: ${s.fellBack.why}.`:!s.offered?`NVIDIA's driver is not offered here: ${s.why}.`:
  there&&X.state&&X.state!='in-use'&&X.state!='next'?`The NVIDIA driver extension is not in use (${X.state}).`:s.steam&&s.inUse!='nvidia'&&s.choice!='nvidia'?"Steam is installed. If games look wrong, run slowly or do not start, try NVIDIA's driver.":'';
 const i=q('.gdi'),r=q('.gdr'),l=q('.gdt');i.textContent=GD_RUN?'Working…':`Get NVIDIA's driver${gdSize(s)} and use it`;i.style.display=get?'':'none';i.disabled=GD_RUN;
 r.style.display=s.choice!=s.inUse&&(there||s.choice=='open')&&!GD_RUN?'':'none';l.style.display=X.installed?'':'none';if(!get&&!X.installed&&r.style.display)q('.gdb').style.display='none';
 q('.gdo').textContent=GD_LOG;q('.gdo').hidden=!GD_LOG;
 r.onclick=async()=>{if(await docAsk('Restart Rudolf OS now? Save your work first.','Restart now','Later'))gdReboot()};
 l.onclick=async()=>{const b=q('.gdl');if(!b.hidden){b.hidden=true;return}try{const x=await rd('gpu/driver/licence');b.textContent=typeof x=='string'?x:await x.text()}catch(e){b.textContent=e.message}b.hidden=false};
 i.onclick=async()=>{const cr=await elevate("Download NVIDIA's graphics driver and use it from the next start",{cred:1});if(!cr)return;
  try{await rd('gpu/driver/install',{method:'POST',body:JSON.stringify({n:cr.n,p:cr.p})})}catch(e){GD_LOG=e.message;gdFill(d,s);return}GD_LOG='';gdFollow(d,s)};
 sel.onchange=async()=>{const to=sel.value,cr=await elevate(to=='nvidia'?"Use NVIDIA's graphics driver from the next start":'Use the open graphics driver from the next start',{cred:1});
  if(!cr){gdFill(d,s);return}
  try{s=await rd('gpu/driver/set?to='+to,{method:'POST',body:JSON.stringify({n:cr.n,p:cr.p})});GD_LOG='';notify('Graphics driver',`${to=='nvidia'?GD_NAME:'The open driver'} is used from the next start.`,{action:gdReboot})}
  catch(e){notify('Graphics driver',e.message,{kind:'error'})}gdFill(d,s)}}
/* the download, followed while the page is open; opened again meanwhile, it is found again (its job's name) */
async function gdFollow(d,s){GD_RUN=true;gdFill(d,s);let fails=0;
 for(;;){await new Promise(r=>setTimeout(r,700));if(!d.isConnected){GD_RUN=false;return}let j;try{j=await rd('job');fails=0}catch(e){if(++fails<20)continue;j={log:'error: '+e.message}}
  GD_LOG=gdLines(j.log);const o=d.querySelector('.gdo');if(o){o.textContent=GD_LOG;o.hidden=!GD_LOG}if(!j.running)break}
 GD_RUN=false;gdFill(d,await gdStatus()||s)}
(function(){dispPanelS=__after(dispPanelS,function(c,W){if(!RD)return;
 gdStatus().then(async s=>{if(!s||!s.card||!c.isConnected)return;   /* (no NVIDIA card: nothing to choose) */
  const d=sp(c,''),g=c.querySelector('#dgp'),gs=g&&g.closest('.sp25');if(gs)gs.after(d);let j=null;   /* (right under the graphics card's own row) */
  if(s.offered)try{j=await rd('job')}catch(e){}
  if(j&&j.running&&j.name=='nvidia-driver'){GD_LOG=gdLines(j.log);gdFollow(d,s)}
  /* (it ended while Settings was closed: how, not the step it was at then) */
  else{if(GD_LOG&&j&&j.name=='nvidia-driver'){GD_LOG=gdLines(j.log);s=await gdStatus()||s}gdFill(d,s)}})},"gpudrv61.js");})();
/* after a start that switched back by itself: one notification once someone is signed in (rudolfd forgets the note once
   it was shown); by the desktop page on Standard, by the service page on Native (not by every app window) */
const gdMine=()=>!(typeof ONEAPP!='undefined'&&ONEAPP)||(typeof OA_SVC!='undefined'&&OA_SVC);
let GD_NOTED=false;const gdNote=setInterval(async()=>{if(GD_NOTED||!RD||typeof USER=='undefined'||!USER||window.LOCKED)return;if(!gdMine()){clearInterval(gdNote);return}GD_NOTED=true;clearInterval(gdNote);
 const s=await gdStatus();if(!s)return;
 if(!s.fellBack){if(s.offerSteam&&USER.r=='admin'){notify('Graphics driver',"Steam is installed, and this computer's NVIDIA card can use NVIDIA's own driver. Some games look wrong or do not start with the open one. Settings › Display › Graphics driver has it.",{kind:'info',action:()=>{try{settings('disp')}catch(e){}}});
  try{await rdPost('gpu/driver/offered')}catch(e){}}return}
 notify('Graphics driver',`NVIDIA's driver could not be used (${s.fellBack.why}), so Rudolf OS went back to the open driver. Settings › Display › Graphics driver has the choice.`,{kind:'info',action:()=>{try{settings('disp')}catch(e){}}});
 try{await rdPost('gpu/driver/ack')}catch(e){}},5000);
