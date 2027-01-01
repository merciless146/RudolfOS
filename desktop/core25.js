/* ===== V25 core: rudolfd link, storage, accounts, encryption, lock screen, elevation, guest, parental controls, backup ===== */
window.__v25=1;
const RVER='1.6.5',RVERDATE='2026-12-25';
/* (owner, 2026-12-02) Settings' header shows the build that runs: "1.6.3 beta · r2026120202", or "1.6.3 · r…" on the
   stable channel, from sys/status (the running slot's serial and the channel), the same line on every engine. Until it
   is known (a browser, or a stand-in rudolfd in the tests) the planned date shows, as before. */
let RELB='';
async function relBuild(){if(!RD)return'';if(RELB)return RELB;try{const s=await sysuStatus(),c=s&&s.current;if(c&&c.serial)RELB=(s.beta?' beta · ':' · ')+'r'+c.serial}catch(e){}return RELB}
async function relHead(c){const b=await relBuild(),el=c&&c.querySelector?c.querySelector('.updrel'):null;if(el&&b&&el.isConnected)el.textContent=b}
/* 1.5.6: versions compared part by part as numbers (1.10.0 is newer than 1.9.9; 2.0 is 2.0.0): -1, 0 or 1 */
function verCmp(a,b){const p=v=>String(v||'').trim().replace(/^v/i,'').split(/[.-]/).map(x=>parseInt(x,10)||0);const x=p(a),y=p(b);
 for(let i=0;i<Math.max(x.length,y.length);i++){const d=(x[i]||0)-(y[i]||0);if(d)return d<0?-1:1}return 0}
/* ---------- rudolfd (only present on the bootable build) ---------- */
const RD=window.RUDOLFD||null;
async function rd(path,opt){opt=opt||{};if(!RD)throw new Error('This needs the installed Rudolf OS (bootable disc or USB).');
 const m=opt.method||(opt.body!=null?'POST':'GET'),h={'X-Rudolf-Token':RD.token},nm=String(path).split('?')[0];
 /* 1.6.4 (docs/plan-1.6.4.md Part 12): a request that reaches the system carries the administrator's one-time permission for it
    (elevate(reason,{fresh:NAME}) asked rudolfd for it); without one rudolfd answers 403 with "fresh", and the administrator is
    asked here, once, and the request sent again with the answer (rudolfd-fresh.inc) */
 if(FRESH&&FRESH.n==nm&&m!='GET'){if(Date.now()-FRESH.t<115000)h['X-Rudolf-Fresh']=FRESH.g;FRESH=null}
 let r=await fetch('/api/'+path,{method:m,headers:h,body:opt.body});
 if(r.status==403&&m!='GET'&&!opt.noFresh){const j=await r.clone().json().catch(()=>null);
  if(j&&j.fresh){const g=await freshGrant(j.fresh,j.why);if(!g)throw new Error('An administrator did not allow it.');h['X-Rudolf-Fresh']=g;r=await fetch('/api/'+path,{method:m,headers:h,body:opt.body})}}
 const ct=r.headers.get('content-type')||'';if(ct.includes('json')){const j=await r.json();if(!j.ok)throw Object.assign(new Error(j.error||'Request failed'),{status:r.status});return j}
 if(!r.ok)throw Object.assign(new Error('HTTP '+r.status),{status:r.status});return r}
const rdPost=(p,body)=>rd(p,{method:'POST',body});
/* 1.6.4 (Part 12): the administrator's one-time permission for the request NAME (Settings › Security › Ask again before system
   changes): the prompt, always with the password (never a recent approval), then rudolfd's permission, which it checks itself and
   takes back after one request or 2 minutes. '' when rudolfd gives none (the switch off), null when nobody allowed it */
let FRESH=null;
async function freshGrant(name,reason){const cr=await elevate(reason||'Allow this change to the system',{cred:true});if(!cr)return null;
 const j=await rd('fresh/grant?for='+encodeURIComponent(name),{method:'POST',body:JSON.stringify({n:cr.n,p:cr.p}),noFresh:1});return j.grant||''}
/* elevate(reason,{fresh:NAME}): the prompt for a request on rudolfd's list; its permission kept for that request (rd sends it) */
async function freshElevate(name,reason){let on=false,sw=null;try{sw=await rd('fresh/switch');on=sw.on===true}catch(e){}   /* (an older rudolfd: as before) */
 /* (1.6.5) a backup's accounts, whose passwords nobody can measure: rudolfd's permission for exactly that, also with the switch off */
 if(name=='accounts/restore'){if(sw&&sw.pwmin)on=true;else name='accounts/change'}
 if(!on)return elevate(reason);
 try{const g=await freshGrant(name,reason);if(g==null)return false;FRESH=g?{n:name,g,t:Date.now()}:null;return true}
 catch(e){notify('Administrator permission',e.message,{kind:'error'});return false}}
/* 1.6.4 (Part 12, step 2): the accounts' record. rudolfd keeps a change to it (an account made or removed, an administrator made, another
   account's password) only with "accounts/change", an administrator's, and an account's own new password with "accounts/own" (its own
   current password) or that (rudolfd-fresh.inc fresh_acct). The permission is asked for with the password the change already has
   (User Settings' Apply: freshAcct), or the prompt (elevate(reason,{fresh:'accounts/change'})), and kept in FRESH until the storage
   copy sends the changed record (base_v24.html's first script takes it: __rudolfLsGrant). A record rudolfd held is asked about here,
   once, and sent again; not allowed, the record rudolfd kept is put back (__rudolfLsUndo). */
async function freshAcct(name,n,pw){if(!RD)return true;let on=false;try{on=(await rd('fresh/switch')).on===true}catch(e){}if(!on)return true;
 try{const j=await rd('fresh/grant?for='+encodeURIComponent(name),{method:'POST',body:JSON.stringify({n,p:pw}),noFresh:1});FRESH=j.grant?{n:name,g:j.grant,t:Date.now()}:null;return true}
 catch(e){return e.message||'rudolfd did not allow it'}}
window.__rudolfLsGrant=()=>{if(!FRESH||!/^accounts\//.test(FRESH.n))return'';const g=Date.now()-FRESH.t<115000?FRESH.g:'';FRESH=null;return g};
let LSHELD=false;
window.__rudolfLsHeld=async j=>{if(LSHELD)return;LSHELD=true;
 try{if(!j.short){const g=await freshGrant(j.fresh=='accounts/own'?'accounts/change':j.fresh,j.why);   /* (an own password not asked for where it was changed: an administrator's) */
  if(g!=null){FRESH=g?{n:'accounts/change',g,t:Date.now()}:null;await window.__rudolfLsAgain();return}}}catch(e){}
 finally{LSHELD=false}
 /* not allowed (or, 1.6.5, "short": a new password rudolfd has not measured, which no permission lets in): the record rudolfd kept is put back here too (the accounts as they were), so later saves do not send the change again */
 try{const v=JSON.parse(window.__rudolfLsUndo()||'null'),id=USER&&USER.id;
  if(v&&Array.isArray(v.accts)){ACCTS=v.accts.filter(a=>a&&a.n&&a.h).map(a=>({...a,n:String(a.n),h:a.h,r:a.r==='admin'?'admin':'user'}));
   if(USER&&USER.r!='guest')USER=ACCTS.find(a=>id?a.id==id:a.n==USER.n)||USER;try{userUI()}catch(e){}}}catch(e){}
 notify('Accounts',j.short?'The change to the accounts was not kept. '+PW_SHORT:'The change to the accounts was not kept: an administrator did not allow it ('+String(j.why||'')+').',{kind:'error'})};
/* events from rudolfd: the power button, drives, (1.4.4) the volume and brightness keys, the charger, Wi-Fi. events/wait
   answers as soon as there is something (up to 25 s); without it (an older rudolfd), every 2.5 s as before
   (1.6.0) On the native desktop the shell hears them and gives a page what is the page's (oneapp59.js __oaEv): a page asking
   is told so (native) and stops.
   (1.6.4 Part 19, item 6) every answer may also say the sound chip did not answer at this start ("sound": sndchip164.js). */
const EVH=[];function evOn(f){EVH.push(f)}
function evDispatch(t){t=t||'';if(/^power \d/m.test(t))A.off&&A.off();if(typeof devEvents=='function')devEvents(t);for(const f of EVH){try{f(t)}catch(x){console.warn(x)}}}
if(RD){const hb=()=>rdPost('heartbeat').catch(()=>{});hb();setInterval(hb,8000);
 (async()=>{let wait=true;const nap=ms=>new Promise(r=>setTimeout(r,ms));
  if(RD.engine=='native'&&/(^|[#&])app=/.test(String(location.hash||'')))return;   /* (an app's window on the native desktop: the shell hears them) */
  for(;;){try{const t0=Date.now(),e=await rd(wait?'events/wait':'events');if(e.sound&&typeof sndChipSeen=='function')sndChipSeen(e.sound);if(e.native)break;evDispatch(e.events);if(!wait||!e.events&&Date.now()-t0<500)await nap(wait?1000:2500)}catch(x){if(wait&&/unknown API|404/i.test(x.message||''))wait=false;await nap(2500)}}})()}
/* ---------- notifications used by every V25 module (the shell adds a centre on top) ---------- */
function notify(title,body,opt){opt=opt||{};try{if(window.__notifCentre)return __notifCentre.add(title,body,opt)}catch(e){}
 const d=document.createElement('div');d.className='rtoast';d.textContent=title+(body?' — '+body:'');document.body.appendChild(d);setTimeout(()=>d.remove(),4000)}
/* ---------- IndexedDB key/value store ---------- */
var IDB={db:null};
IDB.open=new Promise(res=>{try{const q=indexedDB.open('rudolfos',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>{IDB.db=q.result;res(true)};q.onerror=()=>res(false);q.onblocked=()=>res(false)}catch(e){res(false)}});
/* ---------- the databases, mirrored in rudolfd (Rudolf OS 1.2) ----------
   Files (drive C:), game ROMs and saves live in IndexedDB. The desktop runs in the shell (Oracle's real tabs) or as
   a plain page, and the two have separate storage, so every write also goes to rudolfd's mirror (/api/idbm/), one
   record per key. At start a desktop whose copy is older than the mirror loads the mirror first; the first desktop
   to use the mirror copies everything into it and then tells rudolfd the shell may be used. The generation this
   copy has seen is kept in the database itself (IDBM_GEN), not in localStorage, which rudolfd shares between them. */
const IDBM_STORES=[['rudolfos','kv'],['bd95vault','rom'],['bd95vault','sav']],IDBM_GEN='__idbm_gen';
const IDBM={on:false,queue:new Map(),busy:false,gen:0};
function idbmName(db,st,key){/* FNV-1a, 64 bits, of the record's place: the file name in the mirror */
 let h=0xcbf29ce484222325n;const b=new TextEncoder().encode(db+'\0'+st+'\0'+JSON.stringify(key));
 for(const c of b){h^=BigInt(c);h=(h*0x100000001b3n)&0xffffffffffffffffn}return h.toString(16).padStart(16,'0')}
/* values -> JSON: binary data becomes base64 (copied at once, so later changes do not leak in) */
function idbmEnc(v,jobs){if(v===null||typeof v!='object')return v;
 const bin=(tag,u8,extra)=>{const o=Object.assign({$:tag,b:''},extra);jobs.push([o,new Blob([u8])]);return o};
 if(v instanceof ArrayBuffer)return bin('ab',new Uint8Array(v));
 if(ArrayBuffer.isView(v))return bin('ta',new Uint8Array(v.buffer,v.byteOffset,v.byteLength),{t:v.constructor.name});
 if(v instanceof Blob){const o={$:'blob',t:v.type,n:v.name||null,b:''};jobs.push([o,v]);return o}
 if(v instanceof Date)return{$:'d',v:+v};
 if(v instanceof Map)return{$:'map',v:[...v].map(([a,b])=>[idbmEnc(a,jobs),idbmEnc(b,jobs)])};
 if(v instanceof Set)return{$:'set',v:[...v].map(x=>idbmEnc(x,jobs))};
 if(Array.isArray(v))return v.map(x=>idbmEnc(x,jobs));
 const o={};for(const k of Object.keys(v))o[k]=idbmEnc(v[k],jobs);return'$'in v?{$:'o',v:o}:o}
const idbmB64=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).replace(/^data:[^,]*,/,''));r.onerror=()=>rej(r.error);r.readAsDataURL(blob)});
async function idbmJSON(db,st,key,v){const jobs=[],enc=idbmEnc(v,jobs);for(const[o,b]of jobs)o.b=await idbmB64(b);return JSON.stringify({db,store:st,key,v:enc})}
async function idbmDec(v){if(v===null||typeof v!='object')return v;if(Array.isArray(v)){const a=[];for(const x of v)a.push(await idbmDec(x));return a}
 const bytes=async b=>new Uint8Array(await (await fetch('data:application/octet-stream;base64,'+b)).arrayBuffer());
 switch(v.$){case'ab':return(await bytes(v.b)).buffer;case'ta':{const u=await bytes(v.b),C=self[v.t]||Uint8Array;return new C(u.buffer,0,u.byteLength/(C.BYTES_PER_ELEMENT||1))}
  case'blob':{const u=await bytes(v.b);return v.n?new File([u],v.n,{type:v.t}):new Blob([u],{type:v.t})}case'd':return new Date(v.v);
  case'map':{const m=new Map();for(const[a,b]of v.v)m.set(await idbmDec(a),await idbmDec(b));return m}case'set':{const t=new Set();for(const x of v.v)t.add(await idbmDec(x));return t}
  case'o':v=v.v}const o={};for(const k of Object.keys(v))o[k]=await idbmDec(v[k]);return o}
/* writes go out one at a time; several writes to the same record send only the newest */
function idbmQueue(db,st,key,v,del){if(!IDBM.on||(db=='rudolfos'&&key===IDBM_GEN))return;IDBM.queue.set(idbmName(db,st,key),{db,st,key,v,del});idbmPump()}
async function idbmPump(){if(IDBM.busy)return;IDBM.busy=true;try{while(IDBM.queue.size){const[f,r]=IDBM.queue.entries().next().value;IDBM.queue.delete(f);
 try{const body=r.del?'':await idbmJSON(r.db,r.st,r.key,r.v);const j=await rdPost('idbm/'+(r.del?'del':'put')+'?f='+f,body);if(j&&j.gen)idbmSetGen(j.gen)}catch(e){console.warn('mirror',e)}}}finally{IDBM.busy=false}}
function idbmRaw(db,st,mode,fn){return new Promise((res,rej)=>{const q=indexedDB.open(db,1);q.onupgradeneeded=()=>{for(const[d,s]of IDBM_STORES)if(d==db&&!q.result.objectStoreNames.contains(s))q.result.createObjectStore(s)};
 q.onsuccess=()=>{const t=q.result.transaction(st,mode);let out;t.oncomplete=()=>{q.result.close();res(out)};t.onerror=t.onabort=()=>{q.result.close();rej(t.error)};out=fn(t.objectStore(st))};q.onerror=()=>rej(q.error)})}
function idbmSetGen(g){IDBM.gen=g;if(IDB.db)try{IDB.db.transaction('kv','readwrite').objectStore('kv').put(g,IDBM_GEN)}catch(e){}}
async function idbmSync(){
 const meta=await rd('idbm/meta');
 const local=await new Promise(r=>{try{const t=IDB.db.transaction('kv').objectStore('kv').get(IDBM_GEN);t.onsuccess=()=>r(+t.result||0);t.onerror=()=>r(0)}catch(e){r(0)}});
 if(meta.gen>local){/* the mirror is newer (the other storage was used last): load it */
  const list=await rd('idbm/list');document.documentElement.classList.add('idbm-loading');
  for(const[db,st]of IDBM_STORES)await idbmRaw(db,st,'readwrite',s=>s.clear());
  for(const f of list.items){try{const r=await (await fetch('/api/idbm/get?f='+f,{headers:{'X-Rudolf-Token':RD.token}})).json();const v=await idbmDec(r.v);await idbmRaw(r.db,r.store,'readwrite',s=>s.put(v,r.key))}catch(e){console.warn('mirror load',f,e)}}
  IDBM.gen=list.gen;await new Promise(r=>{const t=IDB.db.transaction('kv','readwrite');t.objectStore('kv').put(list.gen,IDBM_GEN);t.oncomplete=r;t.onerror=r});
  document.documentElement.classList.remove('idbm-loading');
 }else if(!meta.ready){/* first use of the mirror: copy everything into it */
  for(const[db,st]of IDBM_STORES){const keys=await idbmRaw(db,st,'readonly',s=>s.getAllKeys()).then(r=>r.result||[]).catch(()=>[]);
   for(const k of keys){if(db=='rudolfos'&&k===IDBM_GEN)continue;const v=await idbmRaw(db,st,'readonly',s=>s.get(k)).then(r=>r.result);
    const j=await rdPost('idbm/put?f='+idbmName(db,st,k),await idbmJSON(db,st,k,v));if(j&&j.gen)IDBM.gen=j.gen}}
  if(IDBM.gen)idbmSetGen(IDBM.gen);await rdPost('idbm/ready');IDBM.justCopied=true;
 }else IDBM.gen=local;
 IDBM.on=true}
IDB.ready=IDB.open.then(ok=>ok&&RD?idbmSync().catch(e=>{console.warn('mirror',e);IDBM.on=true}).then(()=>ok):ok);
function kvGet(k){return IDB.ready.then(()=>IDB.db?new Promise(r=>{try{const t=IDB.db.transaction('kv').objectStore('kv').get(k);t.onsuccess=()=>r(t.result);t.onerror=()=>r(undefined)}catch(e){r(undefined)}}):undefined)}
function kvPutNow(k,v){/* synchronous structured clone at call time; completes in the background */
 if(!IDB.db)return Promise.resolve(false);return new Promise(r=>{try{const tx=IDB.db.transaction('kv','readwrite');tx.objectStore('kv').put(v,k);idbmQueue('rudolfos','kv',k,v);tx.oncomplete=()=>r(true);tx.onerror=tx.onabort=()=>{storageFull();r(false)}}catch(e){storageFull();r(false)}})}
const kvSet=(k,v)=>IDB.ready.then(()=>kvPutNow(k,v));
function kvDel(k){return IDB.ready.then(()=>IDB.db&&new Promise(r=>{try{const tx=IDB.db.transaction('kv','readwrite');tx.objectStore('kv').delete(k);idbmQueue('rudolfos','kv',k,null,true);tx.oncomplete=()=>r(true);tx.onerror=()=>r(false)}catch(e){r(false)}}))}
let lastFullWarn=0;function storageFull(){if(Date.now()-lastFullWarn<20000)return;lastFullWarn=Date.now();notify('Storage is full','Some changes could not be saved. Delete large files or empty the Trash.',{kind:'error'})}
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist().catch(()=>{})}catch(e){}
async function storageInfo(){let e={};try{e=await navigator.storage.estimate()}catch(x){}return{used:e.usage||0,quota:e.quota||0}}
/* ---------- file system persistence ---------- */
var FSLOADED=false,HOME=null,KEY=null,fsTimer=0,fsDirty=false,homeChain=Promise.resolve(),HOMEBAD=false;   /* (HOMEBAD: the last save of the home was not stored: 1.6.5, xsame165.js rpWritten) */
const HOMESUB=['DESKTOP','DOCUMENTS','PICTURES','MUSIC','VIDEOS','DOWNLOADS'];
/* where downloads are: 1.5.5, each account's own C:\USERS\<name>\DOWNLOADS, encrypted with its home folder (1.2.7 to
   1.5.4: C:\DOWNLOADS, one folder for every account). Oracle saves there, and files over 1.5 MB stay on the disk in the
   account's own folder with their reference here (dl27.js). Files' "Downloads", dropped files and copies from a drive
   use it too. Nobody signed in: C:. */
const downloadsPath=()=>{if(!USER)return['C:'];const h=node(homePath());if(isDir(h)&&!isDir(h.DOWNLOADS))h.DOWNLOADS={};return homePath('DOWNLOADS')};
const uname=()=>USER?String(USER.n).toUpperCase().replace(/[\\\/:*?"<>|]/g,'_').slice(0,40):'';
const uid=()=>USER?(USER.id||'u-'+String(USER.n).toLowerCase()):'nobody';
const homePath=sub=>USER?['C:','USERS',uname(),...(sub?[sub]:[])]:['C:'];
/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 0; the owner, 2026-12-26: "C": no C: drive). For an account whose files are on the disk and
   whose Drive C has been taken up into its home (cfold64.js, USER.chome), CHOME is true: there is no drive any more, only the home.
   Inside the page a path is still an array that begins ['C:','USERS',NAME] (every app's saved paths, favourites and recent files keep
   working), but nothing shows it so: pShow writes "Home/Documents/A.txt", and resolve (base_v24.html) reads that, "~/…" and every old
   "C:\…" form. An old path outside C:\USERS (C:\PROGRAMS\X) names the same thing in the home (pCanon). Guest, an account kept in the
   browser's storage and the browser-only version keep C: as it was: it is all the storage they have. */
var CHOME=false;
const fsTop=()=>CHOME&&USER?homePath():['C:'];
const pCanon=a=>CHOME&&USER&&Array.isArray(a)&&a[0]==='C:'&&a[1]!=='USERS'?[...homePath(),...a.slice(1)]:a;
function pShow(a){if(!Array.isArray(a))return String(a==null?'':a);
 if(!CHOME||!USER||a[0]!=='C:')return a.join('\\');
 let r,h='Home';if(a[1]==='USERS'){if(a.length<3)return'Users';if(a[2]!==uname())h='Users/'+pUser(a[2]);r=a.slice(3)}else r=a.slice(1);
 const T=typeof HD_TOP=='object'&&HD_TOP?HD_TOP:{};return[h,...r.map((x,i)=>i==0&&T[x]?T[x]:x)].join('/')}
/* (1.6.5 Part 18, item 4: an account's folder in Users by the account's own name, "Ann", not C:'s capitals; a name C: had to change is left) */
function pUser(k){try{const a=ACCTS.find(x=>acUname(x)===k);return a&&String(a.n).toUpperCase()===k?String(a.n):k}catch(e){return k}}
/* (the folder above: with no drive, never above the home, nor above Users for another account's) */
function pUp(a){if(!Array.isArray(a))return a;if(!CHOME||!USER||a[0]!=='C:')return a.length>1?a.slice(0,-1):a;
 a=pCanon(a);const fl=a[1]==='USERS'&&a[2]===uname()?3:2;return a.length>fl?a.slice(0,-1):a.length<=2?homePath():a}
/* (words on the screen that name the drive: the old ones where there still is one) */
const cW=(old,now)=>CHOME?now:old;
const cP=(...parts)=>CHOME?pShow(pCanon(['C:',...parts])):'C:\\'+parts.join('\\');
/* (a folder's path as an address bar writes it: C:'s root with its "\") */
const pShowD=a=>pShow(a)+(!CHOME&&Array.isArray(a)&&a.length==1?'\\':'');
/* (a folder's own name for a label: the home is "Home", its six folders as the disk names them) */
function pName(a,none){if(!Array.isArray(a)||!a.length)return none||'';const k=a[a.length-1];if(!CHOME||!USER||a[0]!=='C:')return k;
 if(a.length==1||(a.length==3&&a[1]==='USERS'&&a[2]===uname()))return'Home';if(a.length==2&&a[1]==='USERS')return'Users';
 const T=typeof HD_TOP=='object'&&HD_TOP?HD_TOP:{};return a.length==3&&a[1]==='USERS'?pUser(k):(a.length==4&&a[1]==='USERS'&&T[k])||(a.length==2&&T[k])||k}
/* (1.6.4, track A2 item 15; the owner, 2026-12-22: "it should keep the case") a name made or renamed in the account's home kept on the
   disk keeps the case typed, as every Linux app then sees it (package.json renamed stayed package2.json, not PACKAGE2.JSON); C:'s own
   folders and an account kept in the browser's storage keep C:'s capitals. dir: the folder's path on C:. (1.6.5 Part 18, item 4: a path of
   before, C:\X, is X in the home; and another account's folder on the disk, open to an administrator, keeps the names typed too.) */
function caseKept(dir){try{if(typeof hdOn!='function'||!hdOn()||!Array.isArray(dir))return false;dir=pCanon(dir);const h=homePath();if(dir.length>=h.length&&h.every((x,i)=>x===dir[i]))return true;
 return dir[0]==='C:'&&dir[1]==='USERS'&&dir.length>2&&[...AC_OTHERS.values()].some(x=>x.disk&&x.name===dir[2])}catch(e){return false}}
/* (review of #1494) one name must never keep its case: "__proto__". Every folder of C: is a plain object, and that name leads to the
   object all of them share, so a ZIP's folder "__proto__" unpacked as written put its files into every folder of the page at once.
   In capitals, as C: always made it, it is an ordinary name. */
const caseSafe=s=>s==='__proto__'?'__PROTO__':s;
const caseName=(dir,s)=>caseKept(dir)?caseSafe(String(s)):String(s).toUpperCase();
function ensureSysFolders(){const C=fs['C:']||(fs['C:']={});if(!isDir(C.USERS))C.USERS={};if(!CHOME&&!isDir(C.WINDOWS))C.WINDOWS={};if(!isDir(C.PROGRAMS))C.PROGRAMS={}}
const FSREADY=(async()=>{await IDB.ready;if(!IDB.db){FSLOADED=true;return}
 const sys=await kvGet('fs:system');
 if(sys&&sys['C:']){fs=sys}
 else{ensureSysFolders();kvPutNow('fs:system',fs)} /* first start of V25: migrate the old localStorage drive */
 ensureSysFolders();FSLOADED=true;
 try{localStorage.removeItem('blockdos95')}catch(e){}
 const m=await kvGet('meta');if(m)META=m;metaScan(true);EXPL.forEach(f=>f())})();
function fsSave(){fsDirty=true;clearTimeout(fsTimer);fsTimer=setTimeout(fsFlush,300);return true}
/* (1.6.4 Part 20, item 1, cfold64.js) while an account's own C:\ is shown (its home's Drive C), C:'s shared record is kept aside
   here: "fs:system" is written from it, never from what the account sees, so nothing of the account's reaches the shared record */
var FSSYSC=null;
const fsSysRoot=()=>FSSYSC?Object.assign({},fs,{'C:':FSSYSC}):fs;
function fsFlush(){if(!fsDirty)return;fsDirty=false;
 if(!IDB||!IDB.db||!FSLOADED){if(FSSYSC)return;try{localStorage.setItem('blockdos95',JSON.stringify(fs))}catch(e){storageFull()}return}
 const R=fsSysRoot(),C=R['C:'],U=C.USERS,stub={};if(isDir(U))for(const k in U)stub[k]={};
 C.USERS=stub;try{kvPutNow('fs:system',R)}catch(e){storageFull()}finally{C.USERS=U}
 homeSave();try{acSaveOthers()}catch(e){}metaScan()}
addEventListener('pagehide',()=>{fsFlush()});
/* homes: one encrypted record per account (AES-GCM, key from the password via PBKDF2) */
function homeSave(){if(!USER||!HOME||USER.r=='guest'||!IDB.db)return;
 const U=fs['C:'].USERS;if(U[uname()]!==HOME){for(const k in U)if(U[k]===HOME)delete U[k];U[uname()]=HOME}
 const json=JSON.stringify(HOME),id=uid(),key=KEY,fk=!!FKRAW;
 homeChain=homeChain.then(async()=>{try{if(key){const iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(json));if(await kvPutNow('home:'+id,fk?{v:1,k:'f',iv,ct}:{v:1,iv,ct})===false)throw new Error('not stored')}else if(await kvPutNow('home:'+id,{v:1,plain:json})===false)throw new Error('not stored');HOMEBAD=false}catch(e){HOMEBAD=true;console.warn('home save',e)}})}
function defaultHome(){const h={};HOMESUB.forEach(s=>h[s]={});h.DOCUMENTS['WELCOME.TXT']='Welcome to your Rudolf OS home folder.\n\n'+(typeof acWelcomeText=='function'&&USER?acWelcomeText(USER):'Files you keep here are stored encrypted.\n');return h}
async function homeLoad(pw){const id=uid();let obj=null;
 if(USER.r=='guest'){obj=defaultHome()}
 else{const rec=await kvGet('home:'+id);
  if(rec&&rec.ct&&KEY){try{obj=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:rec.iv},rec.k=='f'?KEY:(PKEY||KEY),rec.ct)))}catch(e){notify('Your home folder could not be decrypted','It was kept unchanged; a new empty home is used for this session.',{kind:'error'});obj=defaultHome();HOMELOCKED=true}}
  else if(rec&&rec.plain){try{obj=JSON.parse(rec.plain)}catch(e){}}
  if(!obj){obj=defaultHome();const old=fs['C:'].USERS[uname()];if(isDir(old)&&Object.keys(old).length)obj=old}}
 HOMESUB.forEach(s=>{if(!isDir(obj[s]))obj[s]={}});
 HOME=obj;fs['C:'].USERS[uname()]=HOME;if(!HOMELOCKED)homeSave()}
let HOMELOCKED=false;
function homeUnload(){if(!HOME)return;if(!HOMELOCKED)homeSave();const U=fs['C:'].USERS;for(const k in U)if(U[k]===HOME)U[k]={};HOME=null;KEY=null;HOMELOCKED=false;try{acClose()}catch(e){}EXPL.forEach(f=>f())}
/* ---------- passwords: per-user salt + PBKDF2 (legacy SHA-256 hashes are upgraded at the next sign-in) ---------- */
const b64e=u=>btoa(String.fromCharCode(...new Uint8Array(u))),b64d=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const PBK_IT=210000;
async function pbkBits(pw,salt,bits){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);return crypto.subtle.deriveBits({name:'PBKDF2',salt:b64d(salt),iterations:PBK_IT,hash:'SHA-256'},k,bits)}
async function pwMake(pw){const s=b64e(crypto.getRandomValues(new Uint8Array(16)));return'p2$'+s+'$'+b64e(await pbkBits(pw,s,256))}
async function pwCheck(a,pw){if(!a||pw==null)return false;if(a.r=='guest')return true;
 if(String(a.h).startsWith('p2$')){const[,s,h]=a.h.split('$');try{return b64e(await pbkBits(pw,s,256))===h}catch(e){return false}}
 if(await hsh(pw)===a.h){const m=await pwNew(pw,a.n);if(m.e)return true;await freshAcct('accounts/own',a.n,pw);a.h=m.h;saveUser();return true}return false}   /* (1.6.4 Part 12: its own permission, from the older password) */
async function pwFind(n,pw){const a=ACCTS.find(x=>x.n.toLowerCase()==String(n).toLowerCase());return a&&await pwCheck(a,pw)?a:null}
async function deriveKey(pw,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt:b64d(salt),iterations:PBK_IT,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function homeRekey(pw){if(!USER||USER.r=='guest')return;
 /* 1.5.0: with a file key only its wrapping changes (acct50.js) */
 if(FKRAW)await acRekey(USER,pw);else{USER.ks=b64e(crypto.getRandomValues(new Uint8Array(16)));KEY=PKEY=await deriveKey(pw,USER.ks)}saveUser();homeSave()}
/* ---------- per-user settings, trash and icon positions ---------- */
const cellKey=()=>USER?'bd95cells:'+uid():'bd95cells';
function persistS(){try{const v=JSON.stringify(SC||S);localStorage.setItem('bd95set',v);if(USER)localStorage.setItem('bd95set:'+uid(),v)}catch(e){}}
function trSave(){if(USER&&IDB&&IDB.db&&USER.r!='guest')kvPutNow('trash:'+uid(),TR);else if(!USER){try{localStorage.setItem('bd95trash',JSON.stringify(TR))}catch(e){}}trBadge();TRW.forEach(f=>f());return true}
/* ---------- sign-in / sign-out ---------- */
let SESSION=null;
async function userLogin(a,pw,keys){await FSREADY;   /* (1.5.9, plan Part 12: keys {pk,fk} in place of the password: the native session's, oneapp59.js) */
 if(a.r=='guest'&&typeof RD!='undefined'&&RD){try{await rdPost('home/guest')}catch(e){}}   /* (1.6.3 security review: rudolfd knows Guest is signed in, so no other account's files can be named) */
 if(!a.id){a.id='u'+b64e(crypto.getRandomValues(new Uint8Array(6))).replace(/[^a-z0-9]/gi,'');saveUser()}
 if(a.r!='guest'){if(!a.ks){a.ks=b64e(crypto.getRandomValues(new Uint8Array(16)));saveUser()}PKEY=keys&&keys.pk?await crypto.subtle.importKey('raw',keys.pk,{name:'AES-GCM'},false,['encrypt','decrypt']):keys&&keys.fk?null:await deriveKey(pw,a.ks);KEY=PKEY;FKRAW=null;
  /* 1.5.0 (acct50.js): the home folder's own file key, unlocked with the password */
  if(keys&&keys.fk){FKRAW=keys.fk;KEY=await acFkKey(FKRAW)}
  else if(a.fk){try{FKRAW=await acDec(PKEY,a.fk);KEY=await acFkKey(FKRAW)}catch(e){FKRAW=null}}}
 USER=a;
 /* settings */
 const us=ld('bd95set:'+uid(),null);if(us){if(us.trspd===undefined)S.trspd='fast';for(const k in us)S[k]=us[k];const icm=typeof icKindMig=='function'&&icKindMig(S);SC=cln(S);if(icm)persistS()}else persistS();   /* (trspd, 1.6.4: an account that never chose a transition speed has Fast, not the last account's; litepoint60.js. icKindMig, 1.6.4:
    the Line (wireframe) style chosen before is Line icons, kept at once: a11y25.js) */
 try{applySet()}catch(e){}try{a11yApply()}catch(e){}
 /* trash */
 let t=a.r=='guest'?[]:await kvGet('trash:'+uid());if(!Array.isArray(t)){t=a.r=='admin'&&!ld('bd95trash:migrated',0)?TR:[];try{localStorage.setItem('bd95trash:migrated','1');localStorage.removeItem('bd95trash')}catch(e){}}
 TR=t;if(typeof trBase=='function')trBase();trBadge();   /* (trBase: what the stored record held, xsame165.js) */
 /* icons */
 const c=ld(cellKey(),null);if(c){cells=c;try{layIcons()}catch(e){}}
 await homeLoad(pw);
 if(a.r!='guest'&&!HOMELOCKED){try{await acctKeys(a,pw)}catch(e){console.warn('acct50',e)}}
 try{metaScan(true)}catch(e){}
 a.last=Date.now();if(a.r!='guest')saveUser();
 SESSION={start:Date.now(),user:a};
 logEvt('sys',`${a.n} signed in`);
 parentalStart();
 setTimeout(()=>{try{window.__sessionRestore&&__sessionRestore()}catch(e){}},400);
 setTimeout(()=>{try{window.__afterLogin&&__afterLogin()}catch(e){}},600)}
function userLogout(){if(!USER)return;try{sfx('logout')}catch(e){}   /* (1.6.0: Sign out & lock's sound) */
 try{window.__sessionSave&&__sessionSave()}catch(e){}
 fsFlush();homeUnload();parentalStop();
 try{window.__oraSave&&__oraSave()}catch(e){}   /* (1.6.0 Part 21: Oracle's tabs, for "the tabs from last time") */
 if(USER.r=='guest'&&typeof RD!='undefined'&&RD)rdPost('home/guest?end=1').catch(()=>{});   /* (live only; installed: until an account signs in) */
 if(USER.r=='guest'){if(window.__rtGuest){try{rtClear('priv-g'+window.__rtGuest)}catch(e){}window.__rtGuest=null}   /* (1.6.0 Part 21: Guest's websites gone at sign-out) */
  try{localStorage.removeItem('bd95set:guest');localStorage.removeItem('bd95cells:guest')}catch(e){}TR=[];
  for(const k in fs['C:'].USERS)if(k=='GUEST')delete fs['C:'].USERS[k];fsSave()}
 logEvt('sys',`${USER.n} signed out`);SESSION=null}
(function(){const lo=A.logoff,of=A.off;A.logoff=()=>{userLogout();lo()};A.off=()=>{if(RD){shutdownDlg();return}userLogout();of()}})();
/* Guest sign-in button on the login screen */
const SYSK='bd95sys',SYSD={guest:true,ssmin:10,lockss:true,lockmin:0,suspmin:0};let SYSC=Object.assign({},SYSD,ld(SYSK,{}));
/* 1.6.5 (docs/plan-1.6.5.md Part 16, item 8): on Native every app's window is a page with its own SYSC, read when it opened, and a save
   wrote the whole of it: a window's older copy put back what another had changed since (who must use two-step sign-in, the guest
   account, the lock screen's look). A save now writes only what this window changed, onto the kept settings read again, and a window
   takes the others' changes as they are saved (the storage it shares). Standard's one page saves as before. */
let SYS0=JSON.parse(JSON.stringify(SYSC));
/* 1.4.4: the screen saver is switched on and off by itself; a saved "Off" (0 minutes) from before stays off */
const sysMig=c=>{if(c.sson===undefined){c.sson=c.ssmin>0;if(!c.ssmin)c.ssmin=10;c.ssstyle=c.ssstyle||'stars';if(c.sstime===undefined)c.sstime=true}};sysMig(SYSC);
const sysTake=n=>{const m=Object.assign({},SYSD,n&&typeof n=='object'&&!Array.isArray(n)?n:{});sysMig(m);for(const k of Object.keys(SYSC))if(!(k in m))delete SYSC[k];Object.assign(SYSC,m)};
const sysSave=()=>{let cur=null;try{cur=JSON.parse(localStorage.getItem(SYSK)||'null')}catch(e){}const n=cur&&typeof cur=='object'&&!Array.isArray(cur)?cur:JSON.parse(JSON.stringify(SYSC));   /* (none kept, or not readable: this window's own, as before) */
 for(const k of new Set([...Object.keys(SYSC),...Object.keys(SYS0)]))if(JSON.stringify(SYSC[k])!==JSON.stringify(SYS0[k])){if(SYSC[k]===undefined)delete n[k];else n[k]=JSON.parse(JSON.stringify(SYSC[k]))}
 sysTake(n);SYS0=JSON.parse(JSON.stringify(SYSC));svj(SYSK,SYSC)};
addEventListener('storage',e=>{if(e.key!==SYSK||e.storageArea!==localStorage)return;try{sysTake(e.newValue?JSON.parse(e.newValue):{});SYS0=JSON.parse(JSON.stringify(SYSC))}catch(x){}});
(function(){const box=$('#lg')&&$('#lg').parentElement;if(!box)return;const b=document.createElement('button');b.id='lgguest';b.textContent='Guest';b.title='Sign in as a guest. Nothing is kept after you sign out.';b.style.marginLeft='6px';$('#lg').after(b);
 const upd=()=>{b.style.display=SYSC.guest?'':'none'};upd();window.__guestUpd=upd;
 b.onclick=async()=>{if(typeof SIGNING!='undefined'&&SIGNING)return;const g={n:'Guest',r:'guest',id:'guest',h:''};USER=g;await userLogin(g,null);LG.style.display='none';le.textContent='';LP.clear();sfx('login');userUI()}})();
/* Power button on the login screen (1.2.7): shut down, restart or sleep without signing in, as on other systems.
   The login screen never has a session behind it (Switch user signs out first), so nothing is left unsaved. */
(function(){const L=$('#login');if(!L||!RD)return;const b=document.createElement('button');b.id='lgpower';b.type='button';b.textContent='⏻';
 b.title='Shut down, restart or sleep';b.setAttribute('aria-label','Power: shut down, restart or sleep');
 b.style.cssText='position:absolute;right:22px;bottom:22px;width:48px;height:48px;border-radius:50%;padding:0;margin:0;font-size:22px;line-height:48px;background:#ffffff1f;border:1px solid #ffffff40';
 b.onmouseenter=()=>b.style.background='#ffffff33';b.onmouseleave=()=>b.style.background='#ffffff1f';
 b.onclick=e=>{e.stopPropagation();shutdownDlg()};L.appendChild(b)})();
/* ---------- shutdown dialog (power button, Start → Shut down) ---------- */
function shutdownDlg(){const o=document.createElement('div');o.className='rmodal';o.innerHTML=ttUi`<div class='rmbox' role='dialog' aria-label='Power'><h3>Power</h3><p>What do you want the computer to do?</p><div class='rmrow'><button data-a='poweroff'>⏻ Shut down</button><button data-a='reboot'>↻ Restart</button><button data-a='suspend'>☾ Sleep</button>${SESSION?ttUi`<button data-a='lock'>🔒 Lock</button><button data-a='logoff'>🚪 Sign out</button>`:''}<button data-a='x'>Cancel</button></div><div class='rmmsg'></div></div>`;document.body.appendChild(o);
 o.querySelector('button').focus();o.onclick=async e=>{const a=e.target.dataset&&e.target.dataset.a;if(!a)return;if(a=='x'){o.remove();if(!SESSION)showLogin();return}
  /* 1.5.6: the power button and Start › Shut down no longer sign out before asking: Cancel goes back to the desktop
     as it was (on the Vivobook the power button, pressed to get out of a stuck game, left the person signed out).
     Shut down and Restart sign out once chosen; Sleep keeps the session, behind the lock screen. */
  /* 1.6.3 (power63.js): Sign out here too, and unsaved work asked about before signing out, shutting down or restarting:
     Cancel in a window's question leaves everything as it was */
  /* (1.6.3, the owner 2026-12-06: "lock screen" in the power menu) Lock keeps everything as it is, behind the lock screen */
  if(a=='lock'){o.remove();lockScreen();return}
  if(a=='logoff'){o.remove();A.logoff();return}
  if(SESSION&&(a=='poweroff'||a=='reboot')&&typeof closeAllAsk=='function'){o.style.visibility='hidden';const k=await closeAllAsk();o.style.visibility='';if(!k){o.remove();return}}
  if(SESSION&&(a=='poweroff'||a=='reboot'))try{userLogout()}catch(x){}
  if(SESSION&&a=='suspend')try{lockScreen()}catch(x){}
  /* 1.4.5: saving gets 3 seconds in all, so a step that stalls cannot keep the computer on; each step's time goes
     to the shutdown log (About › For developers) */
  const say=t=>{o.querySelector('.rmmsg').textContent=t;if(window.shutScreenSay)shutScreenSay(t)},T0=Date.now(),end=T0+3000,tl=[],mark=k=>tl.push(k+'='+(Date.now()-T0));
  /* 1.5.8 (lock58.js): the shutting-down screen at once, and the tone played to the end before the power goes */
  let toneEnd=0;if(a!='suspend'&&window.shutScreen){shutScreen(a);sfx('shutdown');toneEnd=T0+Math.min(3000,sfxLen('shutdown')*1000+150)}
  const lim=p=>Promise.race([Promise.resolve(p).catch(()=>{}),new Promise(r=>setTimeout(r,Math.max(0,end-Date.now())))]);
  o.querySelectorAll('button').forEach(b=>b.disabled=true);
  say(a=='suspend'?'Going to sleep…':'Saving your files…');await lim((async()=>{try{fsFlush()}catch(x){}await homeChain})());mark('files');
  try{window.__sessionSave&&__sessionSave()}catch(x){}mark('session');await lim(window.__rudolfLsFlush&&__rudolfLsFlush());mark('storage');
  if(a!='suspend')say(a=='reboot'?'Closing apps and restarting…':'Closing apps and turning off…');if(!toneEnd)sfx('shutdown');
  if(toneEnd>Date.now())await new Promise(r=>setTimeout(r,toneEnd-Date.now()));mark('tone');
  const go=async force=>{try{await rdPost('power?action='+a+(a=='suspend'?'':'&t='+tl.join(','))+(force?'&force=1':''));return true}catch(x){
   /* 1.5.3: rudolfd refuses while a job that must not be cut off runs (a USB stick, an install, boot files, an update):
      it says which, and the person can wait, or go on anyway */
   if(window.shutScreenGone)shutScreenGone();
   if(/^busy: /.test(x.message||'')){say(x.message.slice(6));o.querySelectorAll('button').forEach(b=>b.disabled=false);
    const lb={poweroff:'Shut down',reboot:'Restart',suspend:'Sleep'}[a]+' anyway';let fb=o.querySelector('.rmforce');
    if(!fb){fb=document.createElement('button');fb.className='rmforce';o.querySelector('.rmrow').appendChild(fb)}fb.textContent=lb;fb.dataset.a=a;fb.dataset.f=a;fb.style.color='#b91c1c'}
   else{say(x.message);o.querySelectorAll('button').forEach(b=>b.disabled=false)}return false}};
  if(!(await go(e.target.dataset.f==a))){return}if(a=='suspend'){o.remove();if(!SESSION)showLogin()}}}
/* ---------- administrator permission (UAC / polkit style) ---------- */
/* (1.5.9, plan 15.4: elevate(reason,{cred:1}) answers {n,p}, the administrator and the password, for rudolfd to check
   itself, and never trusts a recent approval) */
function elevate(reason,opt){if(opt&&opt.fresh&&RD)return freshElevate(opt.fresh,reason);const cred=opt&&opt.cred;return new Promise(res=>{if(!cred&&window.__elevTrust&&isAdmin()&&Date.now()-__elevTrust<120000)return res(true);
 const admins=ACCTS.filter(a=>a.r=='admin');const o=document.createElement('div');o.className='rmodal';
 o.innerHTML=ttUi`<div class='rmbox' role='alertdialog' aria-label='Administrator permission'><h3>🛡️ Administrator permission</h3><p class='rmr'></p><div class='r2'><label>Account</label><select class='ea'></select><label>Password</label><input class='ep' autocomplete='off'></div><div class='rmmsg'></div><div class='rmrow'><button class='en'>Cancel</button><button class='ey pri'>Allow</button></div></div>`;
 o.querySelector('.rmr').textContent=reason;const sel=o.querySelector('.ea');admins.forEach(a=>{const op=document.createElement('option');op.textContent=a.n;op.value=a.n;sel.appendChild(op)});if(isAdmin()&&admins.some(a=>a.n==USER.n))sel.value=USER.n;   /* (1.6.5: at the sign-in screen USER may be nobody of the list: the box was empty, and every password wrong) */
 const P=maskInput(o.querySelector('.ep'));document.body.appendChild(o);setTimeout(()=>o.querySelector('.ep').focus(),30);
 const done=v=>{o.remove();res(v)};o.querySelector('.en').onclick=()=>done(false);
 const ok=async()=>{const a=admins.find(x=>x.n==sel.value);if(a&&await pwCheck(a,P.get())){logEvt('sys',`${a.n} approved: ${reason}`);if(window.__lockPw)try{__lockPw(a,P.get())}catch(e){}if(cred)return done({n:a.n,p:P.get()});if(isAdmin()&&a===USER)window.__elevTrust=Date.now();done(true)}else{o.querySelector('.rmmsg').textContent='Wrong password.';P.clear();sfx('error')}};
 o.querySelector('.ey').onclick=ok;o.querySelector('.ep').addEventListener('keydown',e=>{if(e.key=='Enter')ok();if(e.key=='Escape')done(false)});
 /* (1.6.3 Part 2: an administrator's finger, fprint63.js: allow(a,t) as a right password, "fp:"+t in place of it for rudolfd) */
 if(window.__elevOpened)try{__elevOpened(o,{sel,cred,allow:(a,t)=>{if(!document.body.contains(o))return;logEvt('sys',`${a.n} approved with a fingerprint: ${reason}`);if(cred)return done({n:a.n,p:'fp:'+t});if(isAdmin()&&a===USER)window.__elevTrust=Date.now();done(true)}})}catch(e){}})}
/* ---------- lock screen, screensaver, idle, sleep ---------- */
let LOCKED=false,lastInput=Date.now(),SAVER=null,UNLOCKED_AT=0;
/* 1.5.7: other modules read window.LOCKED (updates, Keep, Linux apps' updates), which a "let" does not make: it was
   always undefined, so they went on behind the lock screen */
try{Object.defineProperty(window,'LOCKED',{get:()=>LOCKED,configurable:true})}catch(e){}
/* (1.5.8: a pointermove that did not move is not input: Chromium sends them when what is under a resting pointer
   changes (the clock, a widget, a page), which kept the screen saver from ever starting on the Vivobook) */
['pointermove','pointerdown','keydown','wheel','touchstart'].forEach(ev=>addEventListener(ev,e=>{if(e.type=='pointermove'&&!e.movementX&&!e.movementY)return;lastInput=Date.now();if(SAVER&&Date.now()-SAVER.t>600)saverStop()},{capture:true,passive:true}));
function lockScreen(reason,adminOnly){if(!USER||LOCKED)return;try{sfx('logout')}catch(e){}   /* (1.6.0) */

 /* 1.5.7: never a second lock screen over the first (the HP desktop showed two after its screen had locked) */
 if(document.getElementById('lockov')){LOCKED=true;return}
 LOCKED=true;$('#menu').style.display='none';
 const o=document.createElement('div');o.id='lockov';o.setAttribute('role','dialog');o.setAttribute('aria-label','Locked');
 o.innerHTML=ttUi`<div class='lkclock'></div><div class='lkdate'></div><div class='lkbox'><div class='lkav'>👤</div><div class='lkn'></div><div class='lkr'></div><input class='lkp' aria-label='Password' placeholder='Password'><div class='lkm'></div><div class='rmrow'><button class='lks'>Switch user</button><button class='lku pri'>Unlock</button></div></div>`;
 faceIn(o.querySelector('.lkav'),uid(),60);o.querySelector('.lkn').textContent=USER.n;o.querySelector('.lkr').textContent=reason||'';const P=maskInput(o.querySelector('.lkp'));if(USER.r=='guest'&&!adminOnly)o.querySelector('.lkp').style.display='none';
 const tick=()=>{const c=clockParts();o.querySelector('.lkclock').textContent=c.time;o.querySelector('.lkdate').textContent=c.longNoYear};tick();const iv=setInterval(tick,1000);
 document.body.appendChild(o);setTimeout(()=>o.querySelector('.lkp').focus(),50);
 const un=async()=>{let ok=false;if(adminOnly)ok=await elevate(reason||'Unlock this account');else{const pw=P.get();ok=USER.r=='guest'||(await pwCheck(USER,pw)&&await(async()=>{const g=typeof fidoGate=='function'?await fidoGate(USER,pw,'Unlock'):'none';return g=='ok'||(g=='none'&&(!USER.otp||typeof otpCheck!='function'||await otpCheck(USER,pw)))})())}   /* (1.6.0: the second step again: otp60.js; 1.6.1: a security key, fido61.js) */
  if(ok){if(!adminOnly&&window.__lockPw)try{__lockPw(USER,P.get())}catch(e){}clearInterval(iv);o.remove();LOCKED=false;lastInput=UNLOCKED_AT=Date.now();if(window.__lockDone)__lockDone();sfx('login');if(adminOnly&&window.__parentalExtend)__parentalExtend()}else{o.querySelector('.lkm').textContent='Wrong password.';P.clear();sfx('error')}};
 o.querySelector('.lku').onclick=un;o.querySelector('.lkp').addEventListener('keydown',e=>{e.stopPropagation();if(e.key=='Enter')un()});
 o.querySelector('.lks').onclick=()=>{clearInterval(iv);o.remove();LOCKED=false;A.logoff()};
 o.addEventListener('keydown',e=>{if(e.key!='Tab')e.stopPropagation()});
 /* (1.6.3 Part 2: a finger, fprint63.js: done() unlocks as a right password and second step do) */
 if(window.__lockOpened)try{__lockOpened(o,{adminOnly,done:()=>{if(!document.body.contains(o))return;clearInterval(iv);o.remove();LOCKED=false;lastInput=UNLOCKED_AT=Date.now();if(window.__lockDone)__lockDone();sfx('login')}})}catch(e){}}
/* the screen saver (1.4.4: eight styles drawn by the processor, saver31.js); the time without input comes from
   rudolf-display on installed Rudolf OS (every key and pointer movement, also in games and Linux apps) */
function saverStart(preview){if(SAVER||!USER||LOCKED&&!preview)return;SAVER=ssRun({preview:!!preview})}
function saverStop(){if(!SAVER)return;const s=SAVER;SAVER=null;const lock=!s.preview&&SYSC.lockss&&Date.now()-s.t>3000;s.stop(lock);if(lock)lockScreen()}
async function mediaOther(){try{return (await rd('media')).playing>0}catch(e){return false}}
/* 1.5.7: the idle checks, safe against what put a second lock screen on the HP desktop and started the screen saver
   at the wrong time on the Vivobook:
   - a check waits for rudolfd (idle, media); one that took long (rudolfd busy, the computer asleep in between)
     acted afterwards on its old numbers, after the person had come back and unlocked: now a check that saw input,
     an unlock or a sleep while it waited decides nothing, and only one check runs at a time (4 s at most each);
   - after a sleep the page's clock has run on (Date.now() counts the sleep), and the key that woke the computer
     often reaches nobody: waking counts as input, so the saver and the lock do not start again at once;
   - for a minute after an unlock, nothing locks by itself (Lock, Meta+L and the time limit still do) */
const idleWait=(p,v)=>Promise.race([Promise.resolve(p).catch(()=>v),new Promise(r=>setTimeout(()=>r(v),4000))]);
/* the system's count of real input (keys, mouse, touch, controllers) when there is one; the page's own otherwise */
async function idleNow(){let m=Date.now()-lastInput;if(RD){const j=await idleWait(rd('idle'),null);if(j&&j.idle!=null)m=j.idle}return m}
/* asleep: the wall clock (Date.now) ran on while the page's own clock (performance.now, which stops while the computer
   sleeps) did not; a page whose timers were only slowed down sees both move together */
let idleBusy=false,idleTick=Date.now(),idlePerf=performance.now();
function idleWoke(){const t=Date.now(),p=performance.now(),slept=(t-idleTick)-(p-idlePerf)>30000;idleTick=t;idlePerf=p;if(slept)lastInput=t;return slept}
async function idleCheck(){if(idleWoke()||!USER||idleBusy)return;idleBusy=true;const t0=lastInput,u0=UNLOCKED_AT,l0=LOCKED;
 try{const ms=await idleNow();
  const busy=(window.__mediaPlaying&&__mediaPlaying())||(RD&&await idleWait(mediaOther(),false));   /* (1.4.4) also a video in Oracle's real tabs or a Linux app */
  if(idleWoke()||!USER||lastInput!==t0||UNLOCKED_AT!==u0||LOCKED!==l0)return;
  const idle=ms/60000,fresh=Date.now()-UNLOCKED_AT<60000;
  /* 1.5.9: a saver whose picture something else took away no longer counts as running; only a full-screen element that
     is really on the screen holds the saver off (a game's window minimised while full screen kept it off for good: the
     Vivobook, 2026-11-13); and why the saver waits is written to the page log (/run/rudolf/page.log) */
  if(SAVER&&SAVER.c&&!SAVER.c.isConnected){const s=SAVER;SAVER=null;try{s.stop(false)}catch(e){}idleNote('a screen saver whose picture was gone was ended')}
  const fsEl=document.fullscreenElement,fsOn=!!(fsEl&&fsEl.isConnected&&fsEl.getClientRects().length);
  if(SYSC.sson&&SYSC.ssmin>0&&idle>=SYSC.ssmin&&!SAVER){const why=LOCKED?'':fresh?'':fsOn?'something is full screen ('+idleWhat(fsEl)+')':document.pointerLockElement?'a game has the pointer ('+idleWhat(document.pointerLockElement)+')':busy?(typeof INH60!='undefined'&&INH60.idle?'an app asked to keep the screen on ('+inhWho()+')':'sound is playing or a microphone is in use'):'';
   if(LOCKED||fresh){}else if(why)idleNote('the screen saver waits: '+why+', idle '+Math.round(idle)+' min');else{idleLast='';saverStart()}}
  const held=typeof INH60!='undefined'?INH60:{idle:0,sleep:0};   /* (1.6.0, plan Part 11: what the apps asked to keep on) */
  if(SYSC.lockmin>0&&idle>=SYSC.lockmin&&!LOCKED&&!fresh&&!held.idle){saverStop();lockScreen()}
  const sm=RD&&PWR&&PWR.now&&PWR.now.sleep!=null?PWR.now.sleep:SYSC.suspmin;   /* (1.4.4) Power and battery's, for the power source in use */
  if(RD&&sm>0&&idle>=sm&&!busy&&!held.idle&&!held.sleep&&!fresh){lastInput=Date.now();saverStop();lockScreen();rdPost('power?action=suspend').catch(()=>{})}}
 finally{idleBusy=false}}
/* what holds the saver off, said once each time it changes */
let idleLast='';function idleNote(m){if(m==idleLast)return;idleLast=m;try{window.__rdlog&&__rdlog('idle: '+m)}catch(e){}}
function idleWhat(el){try{const w=el.closest&&el.closest('.win');return (el.tagName||'').toLowerCase()+(el.id?'#'+el.id:'')+(w?' in “'+((w.querySelector('.tb .t')||{}).textContent||'a window')+'”':'')}catch(e){return 'an element'}}
setInterval(idleCheck,15000);
/* ---------- parental controls: allowed apps and a daily time limit ---------- */
const APPCAT=[['browser','Oracle Browser',/^Oracle/],['explorer','File Explorer',/^File Explorer|^Exploring/],['notepad','Notepad',/Notepad/],['prompt','Rudolf Prompt',/^Rudolf Prompt/],['blocklua','BlockLua Builder',/^BlockLua/],['calc','Calculator',/^Calculator/],['wordlite','WordLite',/^WordLite/],['wordpro','WordPro',/^WordPro/],['paint','Paint',/^Paint/],['boards','Board Games',/^Board Games|^Checkers|^Chess/],['poker','Card Games',/^Card Games/],['galaxy','WOS Galaxy Map',/^WOS Galaxy Map/],['media','Media Player',/^Media Player/],['gameboy','Emu',/^Emu|Emu$|Game Boy|GBA|\.GBA?C?\b/i],['flash','Flash Player',/Flash/],['quake','Quake Engine',/^Quake/],['gpulab','GPU Lab',/^GPU Lab/],['settings','Settings',/^Settings|^Display Properties/]];
let parentT=0;
function parentalStart(){parentalStop();const pc=USER&&USER.pc;if(!pc||USER.r=='admin')return;const day=new Date().toDateString();const k='bd95ptime:'+uid();let u=ld(k,{d:day,m:0});if(u.d!=day)u={d:day,m:0};
 parentT=setInterval(()=>{if(LOCKED||!USER)return;u.m+=0.25;svj(k,u);if(pc.mins>0&&u.m>=pc.mins&&!LOCKED){closeAll();lockScreen('Your time for today is used up. An administrator can allow more time.',true)}},15000);
 window.__parentalExtend=()=>{u.m=Math.max(0,(pc.mins||0)-30);svj(k,u);notify('30 more minutes allowed','')}}
function parentalStop(){clearInterval(parentT);parentT=0}
function appAllowed(title){const pc=USER&&USER.pc;if(!pc||!pc.block||USER.r=='admin')return true;const e=APPCAT.find(x=>x[2].test(title));return!(e&&pc.block.includes(e[0]))}
(function(){const _w=win;win=function(title,...r){const W=_w(title,...r);if(!appAllowed(String(title))){setTimeout(()=>{W.onclose=null;W.close()},0);notify('Not allowed',`An administrator has turned off “${title}” for this account.`,{kind:'error'})}return W}})();
/* ---------- file metadata (created / modified / owner), recent files, favourites ---------- */
var META={},PREV=new Map(),metaT=0;
function metaWalk(n,p,out){for(const k in n){const v=n[k],pk=p+'/'+k;if(isDir(v))metaWalk(v,pk,out);else out.set(pk,v)}}
function metaScan(first){const cur=new Map();metaWalk(fs,'',cur);if(FSSYSC&&isDir(FSSYSC.USERS))metaWalk(FSSYSC.USERS,'/C:/USERS',cur);   /* (1.6.4 Part 20: C:\USERS is not listed in an account's own C:\, cfold64.js) */
 const now=Date.now(),own=USER?USER.n:'system';let ch=false;
 cur.forEach((v,k)=>{const m=META[k];if(!m){META[k]={c:first?now:now,m:now,o:first?'system':own};ch=true}else if(!first&&PREV.has(k)&&PREV.get(k)!==v){m.m=now;ch=true}});
 if(!first&&PREV.size)for(const k in META)if(!cur.has(k)&&k.startsWith('/C:/USERS/'+uname()+'/')){}
 PREV=cur;if(ch){clearTimeout(metaT);metaT=setTimeout(()=>kvSet('meta',META),1500)}}
const fileMeta=path=>{const e=META['/'+path.join('/')]||null;return typeof dskMeta=='function'?dskMeta(path,e):e};   /* (1.6.5 Part 18 item 4b, track A2 item 19: the disk's own date where it is known, mtime165.js) */
const RECK=()=>'bd95recent:'+uid(),FAVK=()=>'bd95fav:'+uid();
function recentAdd(path){if(!USER)return;const k=path.join('\\');let r=ld(RECK(),[]).filter(x=>x!=k);r.unshift(k);svj(RECK(),r.slice(0,30))}
const recentList=()=>ld(RECK(),[]).map(k=>k.split('\\')).filter(p=>node(p)!=null);
/* 1.5.6: favourite files too. favAll: every favourite, folders first, with whether it is still there (a favourite whose
   file was deleted stays, greyed, until it is removed); favMoved: a rename or move in File Explorer takes its
   favourites along (the item itself, and everything inside a folder) */
const favAll=()=>ld(FAVK(),[]).map(k=>{const p=k.split('\\'),v=node(p);return{p,ok:v!=null,dir:isDir(v)}}).sort((a,b)=>(b.dir-a.dir));
const isFav=path=>ld(FAVK(),[]).includes(path.join('\\'));
function favMoved(from,to){if(!USER)return;const a=from.join('\\'),b=to.join('\\');let ch=0;
 const f=ld(FAVK(),[]).map(k=>{if(k==a){ch=1;return b}if(k.startsWith(a+'\\')){ch=1;return b+k.slice(a.length)}return k});if(ch)svj(FAVK(),[...new Set(f)])}
function favToggle(path){const k=path.join('\\');let f=ld(FAVK(),[]);f=f.includes(k)?f.filter(x=>x!=k):[...f,k];svj(FAVK(),f);EXPL.forEach(x=>x())}
(function(){const o=openPath;openPath=function(path){try{if(!isDir(node(path)))recentAdd(path)}catch(e){}return o.apply(this,arguments)}})();
/* write permission: system folders need an administrator, other homes are private */
function fsCanWrite(path){if(path.length>=3&&path[1]=='USERS'&&path[2]!=uname())return false;return true}
/* ---------- saving a file out of Rudolf OS (downloads) ---------- */
const DLOK=/\.(gif|png|jpe?g|webp|mp4|webm|txt|json|md|docx|pptx|epub|csv|ttf|html|svg|pdf|xlsx|zip)$/i;
let DLCAP=null;(async()=>{try{if(window.claude&&claude.use)DLCAP=await claude.use('downloads')}catch(e){}})();
function dataToBlob(v,type){if(v instanceof Blob)return v;if(typeof v=='string'&&v.startsWith('data:')){const i=v.indexOf(','),meta=v.slice(5,i),b=meta.includes('base64')?Uint8Array.from(atob(v.slice(i+1)),c=>c.charCodeAt(0)):new TextEncoder().encode(decodeURIComponent(v.slice(i+1)));return new Blob([b],{type:meta.split(';')[0]})}return new Blob([v],{type:type||'text/plain'})}
async function saveOut(name,data,type,o){let blob=dataToBlob(data,type),fn=name.toLowerCase();
 if(typeof svwOn=='function'&&svwOn()&&blob.size<=XF_C_MAX)return appSave({name:name===name.toUpperCase()?fn:name,blob,who:svwWho(),ask:!!(o&&o.ask)});   /* (1.6.5: appsave165.js, where a person expects it) */
 if(DLCAP&&!DLOK.test(fn)){const z=new JSZip();z.file(fn,blob);blob=await z.generateAsync({type:'blob'});fn=fn+'.zip'}
 if(DLCAP){try{await DLCAP.save({filename:fn,data:blob});notify('Saved',fn);return true}catch(e){if(e&&e.code=='declined')return false;if(!/unavailable|not_granted|capability/.test(e&&e.code||''))notify('Download failed',e&&e.message||'',{kind:'error'});}}
 try{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fn;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  if(RD)notify('Downloaded',fn+' is in the Downloads folder of this computer.');return true}catch(e){notify('Download is not available here','',{kind:'error'});return false}}
/* ---------- backup and restore of the whole system ---------- */
/* the backup as a zip (1.2.5: also written to a USB stick, stick30.js) */
async function backupBlob(){fsFlush();await homeChain;const keys={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^bd95|^blockdos/.test(k))keys[k]=localStorage.getItem(k)}
 const recs={};await IDB.ready;if(IDB.db)await new Promise(r=>{const tx=IDB.db.transaction('kv');const st=tx.objectStore('kv');const q=st.openCursor();q.onsuccess=()=>{const c=q.result;if(!c)return r();recs[c.key]=c.value;c.continue()};q.onerror=()=>r()});
 const z=new JSZip();z.file('rudolf-backup.json',JSON.stringify({rudolf:RVER,date:new Date().toISOString(),ls:keys},null,0));
 const enc=v=>JSON.stringify(v,(k,x)=>typeof x=='string'&&x.startsWith('rudolfdisk:')&&k!='v'&&k!='data'?undefined:x instanceof ArrayBuffer?{__b:b64e(x)}:ArrayBuffer.isView(x)?{__u:b64e(x.buffer.slice(x.byteOffset,x.byteOffset+x.byteLength))}:x);
 for(const k in recs)z.file('db/'+encodeURIComponent(k)+'.json',enc(recs[k]));
 return z.generateAsync({type:'blob',compression:'DEFLATE'})}
async function backupAll(){const blob=await backupBlob();const d=new Date();
 return saveOut(`rudolf-backup-${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}.zip`,blob)}
async function restoreAll(file,firstStart){if(!firstStart&&!await elevate('Restore a backup. Everything on this Rudolf OS is replaced by the backup.',{fresh:'accounts/restore'}))return false;   /* (1.6.4 Part 12: the backup's accounts; 1.6.5: whatever length their passwords are) */
 const z=await JSZip.loadAsync(file);const m=z.file('rudolf-backup.json');if(!m)throw new Error('This is not a Rudolf OS backup.');const meta=JSON.parse(await m.async('string'));
 const dec=s=>JSON.parse(s,(k,x)=>x&&x.__b?b64d(x.__b).buffer:x&&x.__u?b64d(x.__u):x);
 /* (1.6.4 Part 8: an account on the disk keeps its current sign-in and file key: rekey64.js) */
 let rk={kept:[],skip:[]};if(typeof rkRestoreKeep=='function'&&meta.ls&&meta.ls.bd95user){rk=rkRestoreKeep(localStorage.getItem('bd95user'),meta.ls.bd95user);meta.ls.bd95user=rk.user}
 await IDB.ready;for(const f of Object.keys(z.files).filter(n=>n.startsWith('db/')&&n.endsWith('.json'))){const key=decodeURIComponent(f.slice(3,-5));if(rk.skip.some(id=>key==='home:'+id))continue;await kvSet(key,dec(await z.file(f).async('string')))}
 Object.keys(localStorage).filter(k=>/^bd95|^blockdos/.test(k)).forEach(k=>localStorage.removeItem(k));for(const k in meta.ls)localStorage.setItem(k,meta.ls[k]);
 notify('Backup restored',rk.kept.length?`Rudolf OS restarts now. ${rk.kept.join(', ')} kept the password and file key they have now: their files on the disk are under that key, and the backup's older one would not open them.`:'Rudolf OS restarts now.');setTimeout(()=>location.reload(),1500);return true}
