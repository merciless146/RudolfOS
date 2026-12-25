/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): files by Bluetooth (the page) =====
   rudolfd sends and receives them (rudolfd-btfiles.inc: GET bt/files, bt/files/devices; POST bt/files/send, answer, cancel, receive; the
   events btfile {"id","dir","state"}). The page:
   - File Explorer's right-click menu (files25.js ctx and rCtx) has "Send to Bluetooth device…" for files of C:\ and of a drive: a window
     lists the paired devices that take files (GET bt/files/devices; none: "Pair a phone in Settings › Bluetooth"), and Send gives rudolfd
     the files' paths, a line each (POST bt/files/send?mac=; at most 32, no folders): then the transfers' window shows it. C:\'s files are
     where the account's home has them on the disk (fsperm64.js permOfC), written there first (hdSync); what is not on the disk is said.
   - A file offered by a paired device: "Accept NAME (SIZE) from DEVICE?" in a box at the bottom right, as Bluetooth's pairing question
     (bt51.js); Accept or Don't accept (POST bt/files/answer?id=&ok=1|0); too late (409) and locked (423) said in rudolfd's words. On the
     native desktop the shell asks it (rudolf-native.c, bfq_*), as it asks the pairing question, so its app windows never do.
   - The transfers' window ("Bluetooth transfers"): this sign-in's, the newest first, each with its state, its progress while it goes
     (read again about once a second while one is under way and the window is open), Stop (POST bt/files/cancel?id=), and for a file
     received Open and Show in folder; whether files are received, and why not, in rudolfd's terms; Settings › Bluetooth from there.
   - A file received is checked as a download is (dl27.js): the size limit, the file-type rules (a program file asks an administrator
     when Settings › Network › Downloads says to ask) and the antivirus (its first and last 4 MB); what fails is deleted and said.
   - Settings › Bluetooth: "Receive files from paired devices" (POST bt/files/receive?on=1|0; Guest: rudolfd's 403), with why nothing
     comes, and "Files sent and received…".
   - Read at rudolfd's btfile events, at a sign-in and when a window of its own opens; never polled otherwise. Notifications (sent,
     received, failed) come from the page that hears the event (on the native desktop the shell gives each event to one page); it tells
     the others to read the list again (a BroadcastChannel). No administrator prompt anywhere (rudolfd asks none), and nothing kept in
     the page's storage. The web edition has no rudolfd: no menu item, no box, no row. ===== */
var BTF={list:[],recv:null,locked:false,who:null,seq:0,seen:null,checked:new Set(),poll:0,ok:false};
const BTF_T0=Date.now(),BTFW=new Set();
function btfOn(){return typeof RD!='undefined'&&!!RD&&!!RD.token&&typeof USER!='undefined'&&!!USER}
function btfMine(){return btfOn()&&BTF.who===USER.id}
function btfApp(){return typeof ONEAPP!='undefined'&&!!ONEAPP}
/* a request: {status, j}; never throws */
async function btfReq(p,post,body){try{const r=await fetch('/api/'+p,{method:post?'POST':'GET',headers:{'X-Rudolf-Token':RD.token},body:body==null?undefined:body});
  return{status:r.status,j:await r.json().catch(()=>({ok:false,error:'HTTP '+r.status}))}}catch(e){return{status:0,j:{ok:false,error:'Rudolf OS’s system service did not answer. Try again.'}}}}
function btfSay(t){t=String(t||'It could not be done.').trim();t=t[0].toUpperCase()+t.slice(1);return/[.!?]$/.test(t)?t:t+'.'}
const btfDev=x=>String(x.device||x.mac||'the device'),btfName=x=>String(x.name||'a file'),btfSize=n=>+n>=0?fmtB(+n):'size not said';
const btfLive=x=>x.dir=='in'?x.state=='asking'||x.state=='active':x.state=='connecting'||x.state=='waiting'||x.state=='active';
/* what a transfer's line says */
function btfState(x){const of=+x.of>1?` (file ${+x.n||1} of ${+x.of})`:'',d=btfDev(x);
 if(x.dir=='in')return{asking:'Waiting for your answer',active:'Receiving… '+fmtB(+x.done||0)+(+x.size>=0?' of '+fmtB(+x.size):''),done:'Received: in Downloads',refused:'Not accepted',
  cancelled:'Stopped',failed:'Not received: '+btfSay(x.why||'it did not work')}[x.state]||x.state;
 return{connecting:'Connecting to '+d+'…',waiting:'Accept it on '+d+of,active:'Sending… '+fmtB(+x.done||0)+(+x.size>=0?' of '+fmtB(+x.size):'')+of,done:'Sent'+(+x.of>1?` (${+x.of} files)`:''),
  cancelled:'Stopped',failed:'Not sent: '+btfSay(x.why||'it did not work')}[x.state]||x.state}
/* why nothing is received (rudolfd's receive.why) */
function btfRecvSay(r){if(!r)return'';if(r.on)return'Files from paired devices are received: each one is asked about first, then put in Downloads.';
 return{off:'Receiving files is turned off (Settings › Bluetooth).',bluetooth:'Nothing is received: Bluetooth is off, or this computer has none.',device:'Nothing is received: no paired device sends files.',
  locked:'Nothing is received while the screen is locked.',nobody:'Guest receives no files by Bluetooth.',start:'Nothing is received: receiving could not be started.',folder:'Nothing is received: there is no Downloads folder to put files in.'}[r.why]||'Nothing is received.'}
/* the list read again; heard: this page heard rudolfd's event (it notifies and checks what came) */
async function btfLoad(heard){const n=++BTF.seq;if(!btfOn()){if(BTF.list.length){BTF.list=[];btfDraw()}return BTF}
 const by=USER.id,r=await btfReq('bt/files');if(n!=BTF.seq||!USER||USER.id!==by)return BTF;   /* (signed out while it was asked: not this account's any more) */
 if(!r.j.ok){BTF.ok=false;btfDraw();return BTF}
 const was=BTF.seen,me=USER.id;BTF.ok=true;BTF.who=me;BTF.list=Array.isArray(r.j.transfers)?r.j.transfers.filter(x=>x&&typeof x.id=='string'):[];BTF.locked=!!r.j.locked;BTF.recv=r.j.receive||null;
 BTF.seen=new Map(BTF.list.map(x=>[x.id,x.state]));
 if(heard)for(const x of BTF.list){if(was&&was.get(x.id)===x.state||+x.t<BTF_T0-60000)continue;btfTell(x);if(x.dir=='in'&&x.state=='done')btfCheck(x)}
 btfDraw();btfTick();return BTF}
/* while one is under way and a window shows it: read again about once a second, for its progress */
function btfTick(){clearTimeout(BTF.poll);if(BTFW.size&&BTF.list.some(btfLive))BTF.poll=setTimeout(()=>{if(btfOn())btfLoad()},1000)}
function btfDraw(){BTFW.forEach(f=>{try{f()}catch(e){}});btfAsk()}
/* the notifications: what ended, said once (by the page that heard it) */
function btfTell(x){const d=btfDev(x),act={action:()=>btfWin()};
 if(x.dir=='in'){if(x.state=='done')notify('📥 Received by Bluetooth',btfName(x)+' from '+d+' is in Downloads.',{action:()=>btfShow(x)});
  else if(x.state=='failed')notify('Not received by Bluetooth',btfName(x)+' from '+d+': '+btfSay(x.why||'it did not work'),Object.assign({kind:'error'},act))}
 else if(x.state=='done')notify('Sent by Bluetooth',(+x.of>1?x.of+' files':btfName(x))+' sent to '+d+'.',act);
 else if(x.state=='failed')notify('Not sent by Bluetooth',(+x.of>1?x.of+' files':btfName(x))+' to '+d+': '+btfSay(x.why||'it did not work'),Object.assign({kind:'error'},act))}
/* a received file in C:\ (the account's home on the disk): its path there, or null */
function btfCPath(x){const p=String(x.path||''),h=typeof fwHomeRoot=='function'?fwHomeRoot():'';if(!h||!p.startsWith(h+'/')||typeof hdParts!='function')return null;
 return homePath().concat(hdParts(p.slice(h.length+1)))}
async function btfFind(x){const c=btfCPath(x);if(!c)return null;if(node(c)==null&&typeof hdRefresh=='function'){try{await HD.chain;await hdRefresh()}catch(e){}}return node(c)==null?null:c}
async function btfOpen(x){const c=await btfFind(x);if(c)return openPath(c);notify('Bluetooth',btfName(x)+' is not in Downloads any more.',{kind:'error'})}
async function btfShow(x){const c=await btfFind(x);explorer(c?c.slice(0,-1):(typeof downloadsPath=='function'?downloadsPath():homePath()))}
/* a received file checked as a download is (dl27.js): the size limit, the file-type rules, the antivirus; what fails is deleted */
async function btfCheck(x){if(BTF.checked.has(x.id)||!x.path)return;BTF.checked.add(x.id);
 const nm=String(x.name||'').toUpperCase(),e=ext(nm),size=+x.size||0;let why='';
 const del=async w=>{const r=await btfReq('fs/delete?path='+encodeURIComponent(x.path),1);try{logEvt('av',`Blocked ${nm} (Bluetooth, from ${btfDev(x)}): ${w}`)}catch(e){}
  notify('Bluetooth file deleted',btfName(x)+' from '+btfDev(x)+': '+w+(r.j.ok||r.status==404?'':' It could not be deleted: '+btfSay(r.j.error)),{kind:'error'});try{fwHome&&fwHome()}catch(e){}};
 if(typeof dlMax=='function'&&size>dlMax())return del('it is larger than '+fmtB(dlMax())+', the limit set in Settings ▸ Network ▸ Downloads.');
 if(typeof HIGHRISK!='undefined'&&HIGHRISK.has(e)){
  if(!(window.__net&&NETC.dl&&NETC.dl.exe=='ask'))return del(typeGate(nm)||'Program files are blocked in Settings ▸ Network ▸ Downloads.');
  let ok=false;try{ok=await elevate(`${nm} is a program file sent by Bluetooth from ${btfDev(x)}. Allow it to be kept in Downloads? Rudolf OS can store it but cannot run it.`)}catch(e){}
  if(!ok)return del('An administrator did not approve this program file.')}
 else{const tg=typeof typeGate=='function'?typeGate(nm):'';if(tg)return del(tg)}
 if(!(typeof SECC=='object'&&SECC.av&&SECC.av.on))return;
 const part=4*1048576,rd1=async(a,b)=>{const r=await fetch('/api/fs/read?path='+encodeURIComponent(x.path),{headers:{'X-Rudolf-Token':RD.token,Range:`bytes=${a}-${b}`}});if(!r.ok&&r.status!=206)throw new Error('HTTP '+r.status);return new TextDecoder('latin1').decode(new Uint8Array(await r.arrayBuffer()))};
 let parts;try{parts=[await rd1(0,Math.min(size,part*2)-1)];if(size>part*2)parts.push(await rd1(size-part,size-1))}catch(e){return}
 const hits=[];try{avScan(nm,'',true).forEach(h=>hits.push(h))}catch(e){}
 if(!HIGHRISK.has(e)&&/^(MZ|\x7fELF)/.test(parts[0]))hits.push(avExecName(parts[0]));
 for(const s of parts){if(/EICAR-STANDARD-ANTIVIRUS-TEST-FILE/.test(s))hits.push('EICAR-Test-File');try{SIGS.forEach(([n,r])=>{if(r.test(s))hits.push(n)})}catch(e){}}
 if(hits.length)return del('the antivirus found '+[...new Set(hits)].join(', ')+'.')}
/* "Accept NAME (SIZE) from DEVICE?" at the bottom right (on the native desktop the shell asks it) */
let BTFQ=null;
function btfAsk(){if(btfApp())return;const x=btfMine()&&!BTF.locked?BTF.list.filter(t=>t.dir=='in'&&t.state=='asking').pop():null;let b=document.querySelector('.btf64q');
 if(!x){if(b&&!b.dataset.said)b.remove();BTFQ=null;return}
 if(BTFQ===x.id&&b)return;BTFQ=x.id;if(!b){b=document.createElement('div');b.className='btf64q';b.setAttribute('role','alertdialog');document.body.appendChild(b)}
 delete b.dataset.said;b.style.cssText='position:fixed;right:16px;bottom:64px;z-index:99990;max-width:340px;background:#fff;color:#111827;border:1px solid #d1d5db;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.25);padding:14px 16px;font-size:14px';
 const el=(t,css,tx)=>{const e=document.createElement(t);if(css)e.style.cssText=css;if(tx!=null)e.textContent=tx;return e};
 const q=`Accept “${btfName(x)}” (${btfSize(x.size)}) from ${btfDev(x)}?`,h=el('div','font-weight:600;margin-bottom:6px','📥 A file by Bluetooth'),t=el('div','',q),
  why=el('div','font-size:12px;color:#4b5563;margin:6px 0 10px','It goes to Downloads. Choose Accept only if you are expecting it.'),bb=el('div','display:flex;gap:8px;justify-content:flex-end');
 b.setAttribute('aria-label',q);
 const btn=(l,ok,pri)=>{const y=el('button','',l);if(pri)y.className='pri';y.dataset.a=ok?'yes':'no';
  y.onclick=async()=>{bb.querySelectorAll('button').forEach(z=>z.disabled=true);const r=await btfReq('bt/files/answer?id='+encodeURIComponent(x.id)+'&ok='+(ok?1:0),1);
   if(!r.j.ok){t.textContent=btfSay(r.j.error);why.remove();b.dataset.said=1;bb.replaceChildren();const o=el('button','','OK');o.onclick=()=>{b.remove();BTFQ=null;btfAsk()};bb.appendChild(o)}
   else{b.remove();BTFQ=null}btfLoad()};bb.appendChild(y)};
 btn('Don’t accept',0);btn('Accept',1,1);b.replaceChildren(h,t,why,bb)}
/* the transfers' window */
function btfWin(){if(!btfOn())return null;const open=wins.find(w=>w.__btf&&w.el.isConnected);if(open){open.focus();return open}
 const W=win('Bluetooth transfers','🔵',560,360);W.__btf=1;
 W.body.innerHTML=ttUi`<div class='btfr' style='display:flex;gap:8px;align-items:center;padding:8px 10px;border-bottom:1px solid var(--bd,#d1d5db)'><span class='btfrs' style='flex:1;font-size:12px'></span><button class='btfset'>Settings…</button></div><div class='btfl' style='flex:1;overflow:auto;min-height:0;padding:4px 0'></div><div class='stat sunk st'></div>`;
 W.body.style.display='flex';W.body.style.flexDirection='column';
 const q=s=>W.body.querySelector(s),L=q('.btfl'),st=q('.st');let msg='';
 q('.btfset').onclick=()=>settings('bt');
 function row(x){const r=document.createElement('div');r.className='btfx';r.dataset.id=x.id;r.style.cssText='display:flex;gap:10px;align-items:center;padding:6px 10px;border-bottom:1px solid var(--bd,#e5e7eb)';
  r.innerHTML=ttUi`<span style='font-size:20px'></span><span style='flex:1;min-width:0'><b style='display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'></b><small style='color:#6b7280'></small><progress max='1' style='display:block;width:100%;height:8px;margin-top:3px'></progress></span>`;
  const [ic,tx]=r.children,[nb,sm,pg]=tx.children;ic.textContent=x.dir=='in'?'⬇':'⬆';nb.textContent=btfName(x)+(x.dir=='out'&&+x.of>1&&x.state!='active'?' and '+(x.of-1)+' more':'');
  sm.textContent=(x.dir=='in'?'From ':'To ')+btfDev(x)+' · '+btfState(x);
  if(x.state=='active'&&+x.size>0){pg.value=Math.min(1,(+x.done||0)/+x.size)}else if(x.state=='active'||x.state=='connecting'||x.state=='waiting')pg.removeAttribute('value');else pg.remove();
  const b=(l,f,pri)=>{const y=document.createElement('button');y.textContent=l;if(pri)y.className='pri';y.onclick=async()=>{y.disabled=true;try{await f()}finally{y.disabled=false}};r.appendChild(y)};
  if(x.dir=='in'&&x.state=='asking'){b('Don’t accept',()=>ans(x,0));b('Accept',()=>ans(x,1),1)}
  else if(btfLive(x))b('Stop',async()=>{const z=await btfReq('bt/files/cancel?id='+encodeURIComponent(x.id),1);msg=z.j.ok?'':'Not stopped: '+btfSay(z.j.error);await btfLoad()});
  if(x.dir=='in'&&x.state=='done'&&x.path){b('Open',()=>btfOpen(x));b('Show in folder',()=>btfShow(x))}
  L.appendChild(r)}
 async function ans(x,ok){const z=await btfReq('bt/files/answer?id='+encodeURIComponent(x.id)+'&ok='+(ok?1:0),1);msg=z.j.ok?'':btfSay(z.j.error);await btfLoad()}
 function draw(){if(!W.el.isConnected)return;L.replaceChildren();q('.btfrs').textContent=BTF.ok?btfRecvSay(BTF.recv):'';
  const xs=btfMine()?BTF.list:[];
  if(!xs.length){const e=document.createElement('div');e.className='btfe';e.style.cssText='text-align:center;color:#6b7280;padding:40px 10px';e.textContent=BTF.ok?'Nothing sent or received since you signed in. To send a file, right-click it in File Explorer and choose Send to Bluetooth device….':'Bluetooth transfers could not be read.';L.appendChild(e)}
  xs.forEach(row);const n=xs.filter(btfLive).length;st.textContent=msg||(n?n+' under way':xs.length?xs.length+' since you signed in':'')}
 BTFW.add(draw);const oc=W.onclose;W.onclose=()=>{BTFW.delete(draw);oc&&oc()};draw();btfLoad();return W}
/* File Explorer's right-click menu: one item (files25.js ctx with C:\'s paths, rCtx with a drive's); none on the web edition */
function btfSendItem(files,n){if(!btfOn())return null;return['Send to Bluetooth device…',()=>btfSendDlg(files,n),files.length>0,{icon:'🔵'}]}
/* the window that sends them. files: [{c: C:\ path} | {path: on the disk}], n: how many were selected (folders too) */
async function btfSendDlg(files,n){const W=win('Send by Bluetooth','🔵',440,340);W.__btfs=1;
 W.body.innerHTML=ttUi`<div style='padding:14px;font-size:13px;display:flex;flex-direction:column;gap:8px;height:100%;box-sizing:border-box'><div class='bsw'></div><div class='bsn' style='color:#6b7280;font-size:12px'></div><b>Send to</b><div class='bsd' style='flex:1;overflow:auto;min-height:0;border:1px solid var(--bd,#d1d5db);border-radius:6px;padding:4px'></div><div class='bsm msg' style='min-height:17px'></div><div style='display:flex;justify-content:flex-end;gap:6px'><button class='bsc'>Cancel</button><button class='pri bss' disabled>Send</button></div></div>`;
 const q=s=>W.body.querySelector(s),say=(t,bad)=>{const m=q('.bsm');m.textContent=t;m.style.color=bad?'#b91c1c':''};let mac='';
 q('.bsc').onclick=()=>W.close();
 /* (C:\'s files: where the account's home has them on the disk, written there first) */
 const paths=[],bad=[];if(files.some(f=>f.c)&&typeof hdSync=='function'){try{await hdSync()}catch(e){}}
 for(const f of files){if(f.path){paths.push(f.path);continue}const o=typeof permOfC=='function'?permOfC(f.c):{why:'It is not on the disk.'};if(o.path)paths.push(o.path);else bad.push(f.c.at(-1)+': '+o.why)}
 const names=files.map(f=>(f.c?f.c.at(-1):String(f.path).split('/').pop()));
 q('.bsw').textContent=files.length==1?'“'+names[0]+'”':files.length+' files: '+names.slice(0,4).join(', ')+(files.length>4?', …':'');
 q('.bsn').textContent=[n>files.length?'Folders are not sent: make a ZIP file of one to send it.':'',...bad].filter(Boolean).join(' ');
 const many=paths.length>32;if(many)say('At most 32 files are sent at a time.',1);
 const r=await btfReq('bt/files/devices');if(!W.el.isConnected)return W;const D=q('.bsd');
 const devs=r.j.ok&&Array.isArray(r.j.devices)?r.j.devices.filter(d=>d&&d.takes&&typeof d.mac=='string'):[];
 if(!r.j.ok){D.textContent=btfSay(r.j.error)}
 else if(!devs.length){D.textContent='No paired device takes files. Pair a phone in Settings › Bluetooth first.';const b=document.createElement('button');b.textContent='Settings › Bluetooth';b.style.cssText='display:block;margin-top:8px';b.onclick=()=>settings('bt');D.appendChild(b)}
 devs.forEach((d,i)=>{const l=document.createElement('label');l.className='bsdv';l.style.cssText='display:flex;gap:8px;align-items:center;padding:5px 6px;cursor:pointer';l.dataset.mac=d.mac;
  l.innerHTML=ttUi`<input type='radio' name='bsdv'><span style='font-size:18px'>📱</span><span></span>`;l.lastChild.textContent=typeof btName=='function'?btName(d):(d.name||d.mac);
  const i0=l.querySelector('input');i0.onchange=()=>{mac=d.mac;q('.bss').disabled=many||!paths.length};if(i==0&&devs.length==1){i0.checked=true;mac=d.mac}D.appendChild(l)});
 q('.bss').disabled=!mac||many||!paths.length;
 q('.bss').onclick=async()=>{if(!mac)return;q('.bss').disabled=true;say('Sending…');const s=await btfReq('bt/files/send?mac='+encodeURIComponent(mac),1,paths.join('\n'));
  if(!W.el.isConnected)return;if(!s.j.ok){say(btfSay(s.j.error),1);q('.bss').disabled=false;return}W.close();btfWin()};
 return W}
/* Settings › Bluetooth: Receive files from paired devices, and the transfers' window */
function btfSettings(c){if(!btfOn())return;const r2=c.querySelector('.r2');if(!r2)return;const box=document.createElement('div');box.className='r2 btfrow';box.style.display='none';
 box.innerHTML=ttUi`<label>Receive files</label><div><label class='ck'><input type='checkbox' class='btfon'> Receive files from paired devices</label><div class='btfwhy' style='color:#6b7280;font-size:12px;margin-top:2px'></div><button class='btflist' style='margin-top:6px'>Files sent and received…</button></div>`;
 r2.after(box);const cb=box.querySelector('.btfon'),why=box.querySelector('.btfwhy');
 const draw=()=>{if(!box.isConnected){BTFW.delete(draw);return}if(!BTF.ok||!btfMine()){box.style.display='none';return}box.style.display='';const v=BTF.recv||{};
  cb.checked=!!v.on||(v.why&&v.why!='off'&&v.why!='nobody');cb.disabled=v.why=='nobody';why.textContent=btfRecvSay(v)};
 cb.onchange=async()=>{cb.disabled=true;const z=await btfReq('bt/files/receive?on='+(cb.checked?1:0),1);if(!z.j.ok){why.textContent=btfSay(z.j.error);cb.checked=!cb.checked}cb.disabled=false;await btfLoad();if(!z.j.ok)why.textContent=btfSay(z.j.error)};
 box.querySelector('.btflist').onclick=()=>btfWin();BTFW.add(draw);draw();btfLoad()}
if(typeof btPanel=='function'){const _bp=btPanel;btPanel=function(c,W){const r=_bp.apply(this,arguments);try{btfSettings(c)}catch(e){console.warn(e)}return r}}
/* rudolfd's events, a sign-in; on the native desktop the page that hears an event tells the others */
if(typeof RD!='undefined'&&RD){
 let bc=null;try{if(typeof BroadcastChannel=='function'){bc=new BroadcastChannel('rudolf-btfiles');bc.onmessage=()=>{if(btfOn())btfLoad()}}}catch(e){}
 evOn(t=>{if(/^btfile /m.test(t)&&btfOn()){btfLoad(true);try{bc&&bc.postMessage({t:'btfile'})}catch(e){}}});
 (function(){const o=window.__afterLogin;window.__afterLogin=()=>{o&&o();BTF.seen=null;BTF.list=[];BTF.recv=null;setTimeout(()=>{if(btfOn())btfLoad()},1800)}})();
 if(typeof USER!='undefined'&&USER)setTimeout(()=>{if(btfOn())btfLoad()},1800)}
