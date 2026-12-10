/* ===== Rudolf OS 1.5.0: security (docs/plan-1.5.0.md) =====
   1. The firewall for incoming connections (rudolfd: GET/POST firewall; /usr/lib/rudolf/firewall). The desktop's URL
      rules for Oracle tabs, which were called "Firewall", are "Website blocking" from now on (they did not change).
   2. System health: the health log kept on the computer (rudolfd: GET health), in Settings and in the system report;
      the desktop adds its own events (POST health): ready after start-up, sign-in failures. */
window.__sec50=1;
const FW_TXT='Blocks connections that other computers start to this one. Programs on this computer can still reach the internet, and replies to them come in as usual.';
async function fwStatus(){if(!RD)return null;try{return window.FW50=await rd('firewall')}catch(e){return null}}
if(RD)setTimeout(()=>fwStatus(),6000);
function fwSection(c,W){
 /* the old URL rules: their real name */
 const stat=c.querySelector('.stat>div:first-child>b');if(stat&&stat.textContent.trim()=='Firewall')stat.textContent='Website blocking';
 const h=[...c.querySelectorAll('h4')].find(x=>x.textContent.trim()=='Firewall');if(h)h.textContent='Website blocking';
 const ck=c.querySelector('#fwo');if(ck&&ck.parentElement){const t=[...ck.parentElement.childNodes].find(n=>n.nodeType==3&&/firewall/i.test(n.textContent));if(t)t.textContent=' Turn on website blocking (in Oracle)';
  const l=ck.closest('.r2')&&ck.closest('.r2').querySelector('label');if(l&&l.textContent.trim()=='Firewall')l.textContent='Website blocking'}
 if(!RD)return;
 const box=document.createElement('div');box.className='fw50';
 box.innerHTML=ttUi`<h4 class='sh4'>Firewall</h4><p class='msg' style='margin:2px 0 8px'>${FW_TXT}</p><div class='r2'><label>Firewall</label><div><label class='ck'><input type='checkbox' class='fwn'${isAdmin()?'':' disabled'}> Block incoming connections</label> <span class='fws' style='color:#6b7280;font-size:12px'></span></div></div>`;
 const at=h||c.querySelector('h4');if(at)c.insertBefore(box,at);else c.appendChild(box);
 const cb=box.querySelector('.fwn'),st=box.querySelector('.fws');
 const draw=async()=>{const s=await fwStatus();if(!s){st.textContent='not available';cb.disabled=true;return}
  cb.checked=s.on;st.textContent=s.on?`On · ${s.blocked} incoming connection${s.blocked==1?'':'s'} blocked since start-up${s.remote?' · remote access allowed from the local network':''}`:'Off ⚠ other computers can reach programs that listen for connections'};
 cb.onchange=async()=>{const on=cb.checked;cb.checked=!on;
  if(!await elevate(on?'Turn on the firewall':'Turn off the firewall: other computers on the network can then reach programs that listen for connections.'))return;
  try{await rdPost('firewall?on='+(on?1:0));notify('Firewall',on?'The firewall is on.':'The firewall is off.',{kind:on?'info':'error'});logEvt('fw','Firewall (incoming connections) '+(on?'on':'off'))}catch(e){notify('Firewall',e.message||'It could not be changed.',{kind:'error'})}
  draw()};
 draw()}
if(typeof secPanelS=='function'){secPanelS=__after(secPanelS,function(c,W){try{fwSection(c,W)}catch(e){console.warn('fw50',e)}},"sec50.js");}

/* ---------- System health ---------- */
const HL_KIND={start:['🔌','Start-up'],recover:['♻️','Kept in Recovered'],ready:['✅','Ready'],fallback:['↩️','Update fallback'],memory:['🧠','Memory'],crash:['💥','Crash'],browser:['🔄','Desktop restart'],signin:['🔑','Sign-in'],disk:['💾','Storage'],heat:['🌡️','Heat'],firewall:['🛡️','Firewall'],remote:['🖥️','Remote access'],vault:['🔐','Encryption'],update:['⬆️','Update'],account:['👤','Accounts'],bluetooth:['🔵','Bluetooth'],hardware:['🧩','Hardware'],library:['📚','Rudolf OS Library'],security:['🔒','Security'],tor:['🧅','Tor'],modem:['📶','Mobile network'],extension:['🧩','System extensions'],boot:['🥾','Start-up files and firmware']};
const hlWhen=t=>{const d=new Date(t*1000);return sysDateStr(d)+' '+d.toLocaleTimeString(window.__a11y?LOC():[],{hour:'numeric',minute:'2-digit',timeZone:S.tz})};
async function hlGet(n){if(!RD)return null;try{const h=await rd('health?n='+(n||300));return h&&Array.isArray(h.events)?h:null}catch(e){return null}}
function hlNote(k,m){if(!RD)return;rdPost('health',JSON.stringify({k,m:String(m).slice(0,380)})).catch(()=>{})}
/* summary for the last 7 days */
function hlSummary(ev,now){const wk=ev.filter(e=>now-e.t<7*86400),cnt=k=>wk.filter(e=>e.k==k).length;
 const rd1=ev.find(e=>e.k=='ready'),sec=rd1&&/(\d+(?:\.\d+)?) s/.exec(rd1.m);
 return[['Last start-up',rd1?(sec?sec[1]+' s to the desktop':'')+' · '+hlWhen(rd1.t):'—'],['Start-ups this week',String(cnt('start'))],
  ['Crashes this week',String(cnt('crash')+cnt('browser'))],['Pages closed to free memory',String(cnt('memory'))],['Update fallbacks',String(cnt('fallback'))],['Failed sign-ins this week',String(cnt('signin'))]]}
function healthPanel(c,W){
 c.innerHTML=ttUi`<h3>System health</h3><p class='msg' style='margin:0 0 10px'>What happened on this computer: start-ups, crashes, memory, updates, sign-in failures, the firewall and remote access. It is kept on this computer only and is never sent anywhere. Power and battery is here too, below the summary. <b>Report a problem</b> includes the latest events, after you have read the report.</p>
<div class='hls r2'></div><h4 class='sh4 hlev'>Events</h4><div class='rmrow' style='justify-content:flex-start;gap:6px;margin-bottom:6px'><select class='hlk'><option value=''>All events</option></select><button class='hlr'>Refresh</button><button class='hlp'>Report a problem…</button><button class='hlw' hidden>⚡ What's wrong with this computer?</button><button class='hst'>Run the self-test</button><button class='hss'>Last starts</button></div><div class='hll' style='font-size:13px'></div>`;
 const sel=c.querySelector('.hlk');for(const k in HL_KIND){const o=document.createElement('option');o.value=k;o.textContent=HL_KIND[k][0]+' '+HL_KIND[k][1];sel.appendChild(o)}
 const L=c.querySelector('.hll'),Sm=c.querySelector('.hls');
 c.querySelector('.hlp').onclick=()=>{if(typeof sysReportDialog=='function')sysReportDialog()};
 /* 1.5.7: rudolf-selftest (only reads): its lines, failures first */
 c.querySelector('.hst').hidden=!RD;c.querySelector('.hst').onclick=()=>selftestShow();
 /* 1.5.8: the last 4 starts, from the logs kept for each (also one whose desktop never came up) */
 c.querySelector('.hss').hidden=!RD;c.querySelector('.hss').onclick=()=>startsShow();
 /* 1.5.7: Blitzen reads the logs and explains (blitzdiag57.js) */
 if(typeof bzCan=='function'&&bzCan()){const w=c.querySelector('.hlw');w.hidden=false;w.onclick=()=>bzWhy("What's wrong with this computer?",{all:1})}
 const draw=async()=>{L.textContent='Loading…';const h=await hlGet(500);
  if(!h){L.innerHTML=ttUi`<i style="color:#6b7280">The health log is kept by the installed Rudolf OS (bootable disc or USB).</i>`;Sm.replaceChildren();return}
  Sm.replaceChildren();hlSummary(h.events,h.now).forEach(([a,b])=>{const l=document.createElement('label');l.textContent=a;const v=document.createElement('div');v.textContent=b;Sm.append(l,v)});
  const ev=h.events.filter(e=>!sel.value||e.k==sel.value);L.replaceChildren();
  if(!ev.length){L.innerHTML=ttUi`<i style="color:#6b7280">Nothing recorded.</i>`;return}
  ev.slice(0,300).forEach(e=>{const r=document.createElement('div');r.className='acr';r.style.cssText='display:flex;gap:8px;align-items:baseline;padding:3px 0;border-bottom:1px solid rgba(128,128,128,.15)';
   const k=HL_KIND[e.k]||['•',e.k];r.innerHTML=ttUi`<span style='min-width:1.4em'></span><span style='min-width:150px;color:#6b7280;font-size:12px'></span><span></span>`;
   r.children[0].textContent=k[0];r.children[0].title=k[1];r.children[1].textContent=hlWhen(e.t);r.children[2].textContent=e.m;
   if(typeof bzCan=='function'&&bzCan()&&(['crash','browser','memory','fallback','signin'].includes(e.k)||bzIsError(e.m)))bzWhyBtn(r,{t:k[1]+': '+e.m,b:'',k:'error'},{when:e.t*1000});L.appendChild(r)})};
 sel.onchange=draw;c.querySelector('.hlr').onclick=draw;draw();
 /* 1.5.6: Power and battery (power31.js), moved here from System Settings */
 if(typeof pwrPanel=='function')try{pwrPanel(c,W)}catch(e){console.warn(e)}
 /* 1.5.9 (plan 15.4): the development link, on or off, since when, its last command (devlink40.js) */
 if(typeof devlHealthRow=='function')try{devlHealthRow(c)}catch(e){console.warn(e)}
 /* 1.5.9 (plan 15.3): each account's own Linux user; an account whose files could not all be given to it is named */
 if(RD)try{hlUsersRow(c)}catch(e){console.warn(e)}}
function hlUsersRow(c){const d=document.createElement('div');d.className='hl59u r2';d.style.marginTop='6px';d.innerHTML=ttUi`<label>Accounts' Linux users</label><div class='hl59ut'>…</div>`;
 const at=c.querySelector(':scope > .hlev');if(at)at.before(d);else c.appendChild(d);
 rd('accounts/users').then(u=>{if(!u||!u.on||!Array.isArray(u.users)){d.remove();return}
  const nm=id=>{const a=(typeof ACCTS!='undefined'?ACCTS:[]).find(x=>x.id==id);return a?a.n:id},bad=u.moveFailed;
  d.querySelector('.hl59ut').textContent=bad?`The files of ${nm(bad)} could not all be given to its own Linux user: they stay readable to the account, and it is tried again at the next start (see the events).`:`Each account's Linux apps run as its own Linux user (${u.users.length} account${u.users.length==1?'':'s'}), so one account's apps cannot read another's files.`;
  if(bad)d.querySelector('.hl59ut').style.color='#b91c1c'}).catch(()=>d.remove())}
/* lines for the system report (account names and addresses are scrubbed by srScrub like the rest) */
async function hlReportLines(n){const h=await hlGet(n||50);if(!h||!h.events)return[];return h.events.map(e=>`${new Date(e.t*1000).toISOString().replace(/\.\d+Z$/,'Z')} ${(HL_KIND[e.k]||['',e.k])[1]}: ${e.m}`)}
/* the desktop is up: how long the start took (uptime when the desktop page first came up after start-up) */
/* (1.6.0) not on Native: its pages load only once someone has signed in, so the time would include the sign-in screen's wait (197 s on the
   owner's Vivobook); the native shell says it when its own sign-in screen shows (rudolf-native.c ready_note) */
(function(){if(!RD||RD.engine=='native')return;setTimeout(async()=>{try{if(sessionStorage.getItem('hl50ready'))return;sessionStorage.setItem('hl50ready','1')}catch(e){}
 const h=await hlGet(5);if(!h||!Array.isArray(h.events))return;const last=h.events.find(e=>e.k=='start'),rdy=h.events.find(e=>e.k=='ready');
 if(last&&(!rdy||rdy.t<last.t)&&h.uptime<900)hlNote('ready',`the desktop was ready ${h.readyAt>0?Math.round(h.readyAt):h.uptime} s after start-up${h.beforeKernel>0?` (${Math.round((h.readyAt>0?h.readyAt:h.uptime)+h.beforeKernel)} s from power-on)`:''}`)},4000)})();   /* (1.6.1: the first heartbeat's uptime, readyAt, not this moment's, 4 s or more later) */
/* 1.5.7 (plan stage 5): the self-test's result in a window: failures first, then what passed and what was skipped */
/* 1.5.8: System health › Last starts: when, which system, whether the desktop came up (and how soon), with which engine,
   how often the browser was started again, what was given up, and what the start-up said */
/* 1.6.1 (plan Part 12): the start-up's steps ("UPTIME STEP" lines) as how long each took: "  4.2 s  devices (udev)   (at 5.6 s)" */
/* (1.6.1: "fw S ..." first, the time before the kernel's clock (rudolfd-boottime.inc), then "t0" (a handover's first stage), the
   steps, and with fw the whole from power-on) */
function startSteps(t){let prev=0,fw=null,t0=null,o=[],last='';for(const l of String(t).split('\n')){const m=/^(t0 |fw )?([0-9.]+) (.*)$/.exec(l);if(!m)continue;const u=+m[2];
 if(m[1]=='fw '){fw=[u,m[3]];continue}if(m[1]){t0=[u,m[3]];continue}o.push(`${(u-prev).toFixed(1).padStart(5)} s  ${m[3]}   (at ${u.toFixed(1)} s)`);prev=u;last=m[3]}
 const h=[];if(fw)h.push(`${fw[0].toFixed(1).padStart(5)} s  ${fw[1]}`);if(t0)h.push(`${t0[0].toFixed(1).padStart(5)} s  ${t0[1]}`);
 if(fw&&o.length)o.push(`${(fw[0]+(t0?t0[0]:0)+prev).toFixed(1).padStart(5)} s  from power-on to ${last=='the desktop answered'?"the desktop's answer":'the last step'}`);return h.concat(o).join('\n')}
async function startsShow(){const W=appWin('starts','Last starts','🕓',640,460);W.body.style.cssText='overflow:auto;padding:10px;background:var(--wbg,#fff)';
 W.body.innerHTML=ttUi`<p class='msg'>Loading…</p>`;let j;try{j=await rd('system/starts')}catch(e){W.body.innerHTML=ttUi`<p class='msg warn'>${e.message}</p>`;return W}
 const L=j.starts||[];if(!L.length){W.body.innerHTML=ttUi`<p class='msg'>No start has been recorded yet: they are kept from this version on.</p>`;return W}
 const eng=e=>e=='webkit'?'Lite (WebKit)':e=='native'?'Native':e=='chromium'?'Chromium':'';   /* (1.6.0: and Native, which showed as "()") */
 W.body.innerHTML=ttUi`<p class='msg'>The last ${L.length} starts of this computer, newest first. Their logs are in <code>/persist/var/log/starts</code> (0 is this start).</p>${L.map(s=>{
  const t=s.time&&!isNaN(Date.parse(s.time))?new Date(s.time).toLocaleString():s.time||'?';
  const ok=s.desktopUp!=null,now=s.n==0;
  const head=ok?`✅ The desktop came up after ${s.desktopUp} s${s.engine?' ('+eng(s.engine)+')':''}`:now?'⏳ The desktop has not answered yet':'❌ The desktop never came up';
  return ttUi`<div class='sysucard ${ok?'ok':now?'':'warn'}' style='margin:6px 0'><div><b>${t}</b> · ${head}</div><div class='msg'>${s.recovery?'Recovery mode · ':''}${s.slot&&s.slot!='disc'?'system slot '+s.slot.toUpperCase():'the drive\'s own system'}${s.release?' · release '+s.release:''}${s.exits>1?' · the browser started '+s.exits+' times':''}</div>${s.gaveUp?ttUi`<div class='msg warn'>${String(s.gaveUp).split('\n').map((l,i)=>i?ttUi`<br>${l}`:ttUi`${l}`)}</div>`:''}${s.startup?ttUi`<details><summary class='msg'>What the start-up said</summary><pre style='white-space:pre-wrap;font-size:12px'>${s.startup}</pre></details>`:''}${s.steps?ttUi`<details><summary class='msg'>Where the time went</summary><pre style='white-space:pre-wrap;font-size:12px'>${startSteps(s.steps)}</pre></details>`:''}</div>`})}`;
 return W}
async function selftestShow(){const W=appWin('selftest','Self-test','🩺',620,460);W.body.style.cssText='overflow:auto;padding:10px;background:var(--wbg,#fff)';
 W.body.innerHTML=ttUi`<p class='msg'>Checking… (this only reads; nothing is changed)</p>`;let j;
 try{j=await rd('selftest')}catch(e){W.body.replaceChildren();const m=document.createElement('p');m.className='msg';m.textContent='The self-test did not run: '+e.message;W.body.appendChild(m);return W}
 const lines=String(j.text||'').split('\n').filter(Boolean),sum=lines.filter(l=>!/^(PASS|FAIL|SKIP) /.test(l)).join(' ');
 const rows=lines.filter(l=>/^(PASS|FAIL|SKIP) /.test(l)).map(l=>{const m=/^(\w+) (\S+) - (.*)$/.exec(l)||[l,l.slice(0,4),l.slice(5),''];return {k:m[1],n:m[2],d:m[3]}});
 const ord={FAIL:0,PASS:1,SKIP:2};rows.sort((a,b)=>ord[a.k]-ord[b.k]);
 W.body.innerHTML=ttUi`<p class='msg stsum'></p><table class='tmt'><thead><tr><th></th><th>Check</th><th>Result</th></tr></thead><tbody></tbody></table><div class='rmrow' style='justify-content:flex-start;margin-top:8px'><button class='stc'>Copy the result</button><button class='str'>Run again</button></div>`;
 W.body.querySelector('.stsum').textContent=sum;const tb=W.body.querySelector('tbody');
 rows.forEach(r=>{const tr=tb.insertRow();tr.className='st-'+r.k.toLowerCase();tr.insertCell().textContent=r.k=='PASS'?'✅':r.k=='FAIL'?'❌':'➖';tr.insertCell().textContent=r.n;tr.insertCell().textContent=r.d;if(r.k=='FAIL'){tr.style.color='#b91c1c';if(typeof bzWhyBtn=='function')bzWhyBtn(tr.cells[2],{t:'Self-test: '+r.n+' failed',b:r.d,k:'error'})}});
 W.body.querySelector('.stc').onclick=async()=>{try{await navigator.clipboard.writeText(j.text);notify('Self-test result copied','')}catch(e){}};
 W.body.querySelector('.str').onclick=()=>{W.close();selftestShow()};return W}
