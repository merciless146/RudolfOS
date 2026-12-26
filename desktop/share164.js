/* ===== 1.6.4 (docs/plan-1.6.4.md Part 23, item 8): sharing a folder on the network =====
   File Explorer's Properties › Sharing (files25.js's fileProps asks fsperm64.js's permTabs, which adds the tab from here),
   the shared-folder mark in File Explorer, the tray note and its flyout, Settings › Network › Sharing, and Help's
   "Sharing a folder" page. All the requests are rudolfd-smb.inc's; nothing here changes rudolfd, the smb helper, the
   firewall or the approval rules. An administrator is asked for each fresh request through the page's normal prompt
   (freshGrant, core25.js). The share password is kept only in a local variable while a request that carries it runs: it
   is written only in the POST body, never in a URL, a log, a message, the DOM after sending, or storage. */
const SHARE164={live:null,busy:false,trayKey:'',seq:0};
const SHK164=()=>'bd95share:'+uid();
function shareSaved164(){if(typeof USER=='undefined'||!USER)return{name:'',shares:[]};const v=ld(SHK164(),null);return v&&Array.isArray(v.shares)?{name:String(v.name||''),shares:v.shares}:{name:'',shares:[]}}
function shareSave164(o){if(typeof USER=='undefined'||!USER)return;svj(SHK164(),{name:String(o.name||''),shares:Array.isArray(o.shares)?o.shares:[]})}
function shareNorm164(p){return String(p||'').replace(/\\/g,'/').replace(/^\/+|\/+$/g,'').toLowerCase()}
function shareRel164(path){try{
 if(typeof USER=='undefined'||!USER||USER.r=='guest'||!Array.isArray(path))return '';
 const h=homePath();if(path.length<=h.length)return '';
 for(let i=0;i<h.length;i++)if(String(path[i]).toUpperCase()!=String(h[i]).toUpperCase())return '';
 const rest=path.slice(h.length).map(String);if(!rest.length||rest.some(x=>!x||x[0]=='.'))return '';
 /* (Claude's review of #1402: a name with a tab, a line break or another control character -- Linux allows them, an archive can
    make them -- would split share/serve's lines and add a share of its own: such a folder is not offered; nor \ % " which
    rudolfd refuses anyway, nor a path rudolfd would not take: over 400 characters) */
 if(rest.some(x=>/[\u0000-\u001f\u007f\\%"]/.test(x))||rest.join('/').length>400)return '';
 if(typeof isDir=='function'&&typeof node=='function'&&!isDir(node(path)))return '';
 return rest.join('/');
}catch(e){return ''}}
function share164Eligible(path){return typeof RD!=='undefined'&&!!RD&&path&&path[0]=='C:'&&String(path[1]||'').toUpperCase()=='USERS'&&!!shareRel164(path)}
function shareList164(){
 const sh=SHARE164.live;
 if(sh&&Array.isArray(sh.shares)&&sh.shares.length)return sh.shares;
 return shareSaved164().shares;
}
function shareOfPath164(path){const r=shareNorm164(shareRel164(path));if(!r)return null;return shareList164().find(s=>shareNorm164(s.path)==r)||null}
function shareMark164(path){
 /* (a window of the native desktop: its list asked for again when File Explorer draws, at most every 15 s) */
 if(SHARE164.tick&&Date.now()-(SHARE164.at||0)>15000){SHARE164.at=Date.now();setTimeout(()=>{SHARE164.tick().then(()=>{if(SHARE164.drawn!==JSON.stringify(shareList164())){SHARE164.drawn=JSON.stringify(shareList164());shareRefreshExplorers164()}}).catch(()=>{})},0)}
 return !!shareOfPath164(path)}
function shareBadge164(){const s=document.createElement('span');s.className='shmk';s.textContent='⇄';s.title='Shared on the network';s.setAttribute('aria-label','Shared on the network');return s}

/* ---------- rudolfd's share/* requests: the reply's JSON even when it is not ok (409 asks, public, errors) ---------- */
async function shReq164(path,opt){opt=opt||{};
 if(typeof RD=='undefined'||!RD)return{status:0,j:{ok:false,error:'This needs the installed Rudolf OS (bootable disc or USB).'}};
 const m=opt.method||(opt.body!=null?'POST':'GET'),h={'X-Rudolf-Token':RD.token},nm=String(path).split('?')[0];
 if(typeof FRESH!=='undefined'&&FRESH&&FRESH.n==nm&&m!='GET'){if(Date.now()-FRESH.t<115000)h['X-Rudolf-Fresh']=FRESH.g;FRESH=null}
 let r;
 try{r=await fetch('/api/'+path,{method:m,headers:h,body:opt.body})}catch(e){return{status:0,j:{ok:false,error:'Rudolf OS’s system service did not answer. Try again.'}}}
 if(r.status==403&&m!='GET'){
  const j0=await r.clone().json().catch(()=>null);
  if(j0&&j0.fresh){
   const g=await freshGrant(j0.fresh,j0.why);
   if(!g)return{status:403,j:{ok:false,error:'An administrator did not allow it.'},denied:true};
   h['X-Rudolf-Fresh']=g;try{r=await fetch('/api/'+path,{method:m,headers:h,body:opt.body})}catch(e){return{status:0,j:{ok:false,error:'Rudolf OS’s system service did not answer. Try again.'}}}
  }
 }
 const j=await r.json().catch(()=>({ok:false,error:'HTTP '+r.status}));
 return{status:r.status,j:j||{ok:false,error:'HTTP '+r.status}};
}
function shareSetLive164(j){
 if(!j||typeof j!='object')return;
 const old=SHARE164.live;
 SHARE164.live=Object.assign({},old||{},j);
 if(Array.isArray(j.shares)){
  const saved=shareSaved164();
  if(j.shares.length&&(j.running||j.paused))shareSave164({name:j.user||saved.name,shares:j.shares});
  else if(!j.shares.length&&!j.paused&&!j.running&&saved.shares.length)shareSave164({name:j.user||saved.name,shares:[]});
  else if(j.shares.length)shareSave164({name:j.user||saved.name,shares:j.shares});
 }
 shareTrayUpdate164();
}
async function shareSync164(){if(typeof RD=='undefined'||!RD||typeof USER=='undefined'||!USER||SHARE164.busy)return SHARE164.live;
 const r=await shReq164('share/served',{method:'GET'});
 if(r.status==200&&r.j&&!r.j.error)shareSetLive164(r.j);
 return SHARE164.live;
}
async function shareSyncSoon164(){try{await shareSync164()}catch(e){}}

/* ---------- the tray note and its flyout ---------- */
function shareCount164(st){return st&&Array.isArray(st.shares)?st.shares.length:0}
function sharePlural164(n){return n+' folder'+(n==1?'':'s')}
function shareTrayUpdate164(){
 if(typeof trayAdd!='function'||typeof USER=='undefined'||!USER){return}
 const st=SHARE164.live;
 const n=shareCount164(st),show=!!st&&n>0&&(st.running||st.paused);
 if(!show){if(SHARE164.trayKey){trayRemove('share');SHARE164.trayKey=''}return}
 const title='Sharing '+sharePlural164(n)+' on the network';
 if(SHARE164.trayKey!=title){SHARE164.trayKey=title;trayAdd('share',{icon:'⇄',title:title,onclick:()=>shareFlyout164()})}
}
function shareFlyout164(){
 if(typeof flyClose!='function')return;
 let p=document.getElementById('shpop');if(p){p.remove();return}
 const st=SHARE164.live||{};const n=shareCount164(st);
 p=document.createElement('div');p.id='shpop';p.className='flyout';p.setAttribute('role','dialog');p.setAttribute('aria-label','Sharing on the network');
 const mk=(t,c)=>{const e=document.createElement(c||'div');e.textContent=t;return e};
 const h=mk('Sharing '+sharePlural164(n)+' on the network','b');p.appendChild(h);
 if(st.computer)p.appendChild(mk('Computer name: '+st.computer,'div')).className='msg';
 if(st.paused){const w=mk('Paused while the screen is locked','div');w.className='shpause';p.appendChild(w)}
 const list=document.createElement('div');list.className='shfl';p.appendChild(list);
 (st.shares||[]).forEach(s=>{const d=document.createElement('div');d.className='shfi';
  const u=mk('\\\\'+(st.addr||'?')+'\\'+s.name);u.className='shunc';d.appendChild(u);
  const sub=mk(s.path+(s.guest?' · Anyone, read only':s.rw?' · Can change files':' · Read only'));sub.className='msg';d.appendChild(sub);list.appendChild(d)});
 const b=document.createElement('button');b.className='shstopt';b.textContent='Stop';b.onclick=async()=>{b.disabled=true;await shareStop164();p.remove()};p.appendChild(b);
 document.body.appendChild(p);if(typeof flyClose=='function')flyClose(p,TRAYX&&TRAYX.share);
}
async function shareStop164(){
 SHARE164.busy=true;let r;
 try{r=await shReq164('share/unserve',{method:'POST'})}finally{SHARE164.busy=false}
 if(r&&r.status==200&&r.j&&r.j.ok){shareSetLive164(r.j);shareRefreshExplorers164();if(typeof notify=='function')notify('Sharing stopped','The folders are no longer shared on the network.',{quiet:true})}
 else if(r&&r.j&&r.j.error&&typeof notify=='function')notify('Sharing',r.j.error,{kind:'error'});
 return r;
}
function shareRefreshExplorers164(){try{if(typeof wins!=='undefined')wins.forEach(w=>{if(w&&w.app=='explorer'&&typeof w.refresh=='function'){try{w.refresh()}catch(e){}}})}catch(e){}}
function shareExitFromNet164(){shareTrayUpdate164();shareRefreshExplorers164()}

/* ---------- validation ---------- */
const SHARE_BAD_LOGINS=['root','nobody','guest','admin','administrator','rudolf','rudolf-smb','daemon','bin','sys'];
function shareNameOk164(n){n=String(n==null?'':n);if(n.length<1||n.length>40)return false;if(n[0]==' '||n[n.length-1]==' ')return false;if(!/^[A-Za-z0-9 _-]+$/.test(n))return false;return !/^(global|homes|printers|print\$|ipc\$)$/i.test(n)}
function shareLoginOk164(n){n=String(n==null?'':n);return /^[a-z0-9._-]{1,32}$/.test(n)&&n[0]!='.'&&n[0]!='-'&&!SHARE_BAD_LOGINS.includes(n)}
function sharePwOk164(p){p=String(p==null?'':p);if(p.length<8||p.length>127)return false;for(let i=0;i<p.length;i++){const c=p.charCodeAt(i);if(c<0x20||c==0x7f)return false}return true}
function shareLabelOk164(s){s=String(s==null?'':s);if(s.length>40)return false;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);if(c<0x20||c==0x7f)return false}return true}
function shareHostOk164(s){return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,13}[A-Za-z0-9])?$/.test(String(s==null?'':s))}
function shareSanitize164(s){return String(s||'').replace(/[^A-Za-z0-9 _-]/g,'').replace(/^ +| +$/g,'').slice(0,40)}
function shareHint164(passwordSet){return passwordSet?'A share password is set. Leave the password empty to keep it, or set a new one here.':'Needed once before any share that is not a guest’s. 8 to 127 characters. It is never kept on this page.'}

/* ---------- Properties › Sharing ---------- */
function shAskNetwork164(netname){return new Promise(res=>{
 const o=document.createElement('div');o.className='rmodal';
 o.innerHTML=ttUi`<div class='rmbox' role='dialog' aria-label='Network'><h3>Sharing on this network</h3><p class='shq'></p><div class='rmrow'><button class='shyes pri'>Yes</button><button class='shno'>No</button></div></div>`;
 o.querySelector('.shq').textContent='Is '+netname+' a private network (your home or work), where the other computers are ones you trust?';
 /* (Claude's review of #1402: No marks the network public, kept until it is changed in Settings: said, so nobody answers No meaning "not now") */
 {const n=document.createElement('p');n.className='msg';n.textContent='No marks it public: folders are then never shared on it until you mark it private in Settings › Network › Sharing. Escape decides nothing.';o.querySelector('.shq').after(n)}
 let done=false;const fin=v=>{if(done)return;done=true;document.removeEventListener('keydown',key);o.remove();res(v)};
 const key=e=>{if(e.key=='Escape'){e.preventDefault();fin(null)}};
 o.querySelector('.shyes').onclick=()=>fin('private');o.querySelector('.shno').onclick=()=>fin('public');
 document.addEventListener('keydown',key);document.body.appendChild(o);o.querySelector('.shyes').focus();
})}
async function share164Pane(W,pane,o){
 const path=o.fpath;const live=()=>W.el.isConnected;
 const p0=document.createElement('p');p0.setAttribute('role','status');p0.textContent='Reading the sharing settings…';pane.replaceChildren(p0);
 let r;
 try{r=await shReq164('share/served',{method:'GET'})}catch(e){r={status:0,j:{ok:false,error:String(e&&e.message||e)}}}
 if(!live())return;
 if(r.status!=200||!r.j||r.j.error){const p=document.createElement('p');p.className='pmwhy';p.setAttribute('role','status');p.textContent=(r.j&&r.j.error)||'The sharing settings could not be read.';
  const b=document.createElement('button');b.textContent='Try again';b.onclick=()=>share164Pane(W,pane,o);pane.replaceChildren(p,b);return}
 shareSetLive164(r.j);render(r.j);
 function render(srv){
  pane.replaceChildren();
  const rel=shareRel164(path);const cur=(srv.shares||[]).find(s=>shareNorm164(s.path)==shareNorm164(rel))||null;
  const saved=shareSaved164();let passwordSet=!!srv.password;
  const defLogin=(()=>{const n=String((srv.user||saved.name||USER.n||'')).toLowerCase();return shareLoginOk164(n)?n:(shareLoginOk164(String(USER.n||'').toLowerCase())?String(USER.n).toLowerCase():'')})();
  const defName=cur?cur.name:(shareNameOk164(path.at(-1))?path.at(-1):shareSanitize164(path.at(-1)));
  const box=document.createElement('div');box.className='shpane';
  box.innerHTML=ttUi`<label class='ck'><input type='checkbox' class='shon'> Share this folder on the network</label>
   <div class='shfields'>
    <div class='r2'>
     <label for='shname'>Share name</label><input id='shname' maxlength='40' autocomplete='off'>
     <label for='shsign'>Sign-in name</label><input id='shsign' maxlength='32' autocomplete='off' spellcheck='false'>
     <label for='shpw'>Share password</label><div class='shpwrow'><input id='shpw' type='password' maxlength='127' autocomplete='new-password' spellcheck='false'><button type='button' class='shsetpw'>Set password</button></div>
    </div>
    <div class='msg shpwhint'></div>
    <label class='ck'><input type='checkbox' class='shrw'> Other computers can change files</label>
    <label class='ck'><input type='checkbox' class='shguest'> Anyone on the network can read it, without a password</label>
    <div class='shwarn' role='alert'></div>
    <div class='shmsg' role='status'></div>
    <div class='rmrow shbtns'><button class='shstart pri'>Start sharing</button><button class='shstop'>Stop sharing</button></div>
   </div>`;
  pane.appendChild(box);
  const q=s=>box.querySelector(s),on=q('.shon'),nm=q('#shname'),sg=q('#shsign'),pw=q('#shpw'),setpw=q('.shsetpw'),rw=q('.shrw'),guest=q('.shguest'),warn=q('.shwarn'),msg=q('.shmsg'),start=q('.shstart'),stop=q('.shstop'),hint=q('.shpwhint');
  on.checked=!!cur;nm.value=defName||'';sg.value=cur?(srv.user||saved.name||defLogin):(saved.name||defLogin);
  pw.value='';rw.checked=!!(cur&&cur.rw&&!cur.guest);guest.checked=!!(cur&&cur.guest);
  hint.textContent=shareHint164(passwordSet);stop.style.display=cur?'':'none';
  const say=(t,bad,withSet)=>{msg.replaceChildren();msg.classList.toggle('bad',!!bad);msg.textContent=t||'';if(withSet){msg.appendChild(document.createTextNode(' '));const b=document.createElement('button');b.type='button';b.className='lnk shgoset';b.textContent='Settings › Network › Sharing';b.onclick=()=>{try{settings('net')}catch(e){}};msg.appendChild(b)}};
  const status=()=>{if(!cur)return'This folder is not shared on the network.';if(srv.paused)return'Paused while the screen is locked.';return'Sharing this folder on the network as \\\\'+(srv.addr||'?')+'\\'+cur.name+'.'};
  const stat=document.createElement('p');stat.className='shstat';stat.setAttribute('role','status');stat.textContent=status();box.insertBefore(stat,box.firstChild.nextSibling);
  const syncGuest=()=>{if(guest.checked){rw.checked=false;rw.disabled=true;warn.textContent='Anyone on the network can read this folder without a password. Other computers cannot change files in it.'}else{rw.disabled=false;warn.textContent=''}};
  const syncOn=()=>{const v=on.checked;[nm,sg,pw,setpw,rw,guest,start].forEach(x=>{if(x!==rw||!guest.checked)x.disabled=!v});rw.disabled=!v||guest.checked;if(!v)stop.style.display=cur?'':'none'};
  on.onchange=()=>{syncOn();syncGuest();say('')};guest.onchange=()=>{syncGuest();say('')};
  syncOn();syncGuest();
  setpw.onclick=async()=>{
   let p=pw.value;
   if(!sharePwOk164(p)){say('A share password is 8 to 127 characters, with no control characters.',true);return}
   pw.value='';
   SHARE164.busy=true;let r2;
   try{r2=await shReq164('share/password',{method:'POST',body:p})}finally{p='';SHARE164.busy=false}
   if(!live())return;
   if(r2.status==200&&r2.j&&r2.j.ok){
    if(r2.j.password!==undefined){passwordSet=!!r2.j.password;shareSetLive164(Object.assign({},srv,{password:passwordSet}))}else passwordSet=true;
    hint.textContent=shareHint164(passwordSet);say('Share password set.');if(cur)shareSyncSoon164();
   }else say((r2.j&&r2.j.error)||'The share password could not be set.',true);
  };
  const sendServe=async(body)=>{SHARE164.busy=true;try{return await shReq164('share/serve',{method:'POST',body})}finally{SHARE164.busy=false}};
  start.onclick=async()=>{
   say('');
   if(!on.checked){say('Tick “Share this folder on the network” first.',true);return}
   const name=nm.value,signin=sg.value,g=guest.checked,rwv=g?false:rw.checked;
   if(!shareNameOk164(name)){say('A share name is 1 to 40 letters, digits, spaces, _ or -, not starting or ending with a space, and not global, homes, printers, print$ or ipc$.',true);nm.focus();return}
   if(!shareLoginOk164(signin)){say('A sign-in name is 1 to 32 lower-case letters, digits, . _ or -, not starting with . or -, and not a reserved name.',true);sg.focus();return}
   let p=pw.value;
   if(p){
    if(!sharePwOk164(p)){say('A share password is 8 to 127 characters, with no control characters.',true);pw.focus();return}
    if(passwordSet){say('A share password is already set. Press “Set password” to change it, or leave the field empty.',true);pw.focus();return}
   }
   if(!g&&!passwordSet&&!p){say('Enter a share password of 8 to 127 characters, or tick “Anyone on the network can read it, without a password”.',true);pw.focus();return}
   const rel=shareRel164(path);if(!rel){say('Only a folder inside your home folder (not the home folder itself, and not a hidden folder) can be shared.',true);return}
   const others=(srv.shares||[]).filter(s=>shareNorm164(s.path)!=shareNorm164(rel));
   if(others.length>=16){say('At most 16 folders can be shared at the same time.',true);return}
   const servePw=!passwordSet&&p?p:'';if(pw.value)pw.value='';
   const shareLines=[];
   others.forEach(s=>shareLines.push('share '+s.name+'\t'+s.path+'\t'+(s.rw?'1':'0')+'\t'+(s.guest?'1':'0')));
   shareLines.push('share '+name+'\t'+rel+'\t'+((rwv&&!g)?'1':'0')+'\t'+(g?'1':'0'));
   const bodyFor=nl=>{const L=['name '+signin];if(servePw)L.push('password '+servePw);L.push(...shareLines);if(nl)L.push('network '+nl);return L.join('\n')};
   let res=null;
   let body=bodyFor('');
   try{res=await sendServe(body);body='';
    if(res&&res.status==409&&res.j&&res.j.ask=='network'){
     const choice=await shAskNetwork164(String(res.j.network||'this network'));
     if(!choice){p='';say('Sharing was not started.');return}
     body=bodyFor(choice);res=await sendServe(body);body='';
    }
   }finally{p='';body=''}
   if(!live())return;
   if(res&&res.status==200&&res.j&&res.j.ok){
    shareSetLive164(res.j);render(res.j);shareRefreshExplorers164();
    const t=pane.querySelector('.shmsg');if(t)t.textContent='Sharing started.';
    if(typeof notify=='function')notify('Folder shared','This folder is shared on the network.',{quiet:true});
   }else if(res&&res.j&&res.j.public){
    shareExitFromNet164();say(String(res.j.error||'This network is marked public: folders are never shared on it. Mark it private in Settings if it is your home or work network.'),true,true);
   }else{
    say((res&&res.j&&res.j.error)||'Sharing could not start.',true);
   }
  };
  stop.onclick=async()=>{
   say('');stop.disabled=true;
   const r3=await shareStop164();
   if(!live())return;
   if(r3&&r3.status==200&&r3.j&&r3.j.ok){render(r3.j);shareRefreshExplorers164()}
   else{stop.disabled=false;say((r3&&r3.j&&r3.j.error)||'Sharing could not be stopped.',true)}
  };
 }
}

/* ---------- Settings › Network › Sharing ---------- */
(function(){
 const prev=typeof netPanelS=='function'?netPanelS:null;
 function shareSec164(c,W){
  const d=sp(c,`<h4 class='sh4'>Sharing</h4>
   <div class='r2'><label for='shstopon'>Stop sharing when</label><select id='shstopon'><option value='signout'>I sign out</option><option value='lock'>the screen locks</option></select></div>
   <div class='r2'><label>This network</label><div class='shnets'><span class='shnetn'></span><div class='rmrow'><button class='shpriv'>Private</button><button class='shpub'>Public</button><button class='shforget'>Forget</button></div></div></div>
   <div class='r2'><label for='shcomp'>Computer name</label><div class='shcrow'><input id='shcomp' maxlength='15' autocomplete='off' spellcheck='false' placeholder='Default'><button type='button' class='shcompdef'>Default</button><button type='button' class='shcompsave'>Save</button></div></div>
   <div class='r2'><label for='shmode'>Who may connect</label><select id='shmode'><option value='any'>Any computer on this network</option><option value='only'>Only these computers</option></select></div>
   <div class='shallow'></div>
   <div class='shadd'></div>
   <div class='shsetmsg' role='status'></div>`);
  const q=s=>d.querySelector(s),msg=q('.shsetmsg');
  const say=(t,bad)=>{msg.textContent=t||'';msg.classList.toggle('bad',!!bad)};
  const stop=q('#shstopon'),netn=q('.shnetn'),priv=q('.shpriv'),pub=q('.shpub'),forget=q('.shforget'),comp=q('#shcomp'),cdef=q('.shcompdef'),csave=q('.shcompsave'),mode=q('#shmode'),allowBox=q('.shallow'),addBox=q('.shadd');
  const load=async()=>{
   try{const r=await shReq164('share/stopon',{method:'GET'});if(!d.isConnected)return;if(r.status==200&&r.j&&!r.j.error)stop.value=r.j.stopon=='lock'?'lock':'signout';else if(r.j&&r.j.error)say(r.j.error,true)}catch(e){}
   try{const r=await shReq164('share/network',{method:'GET'});if(!d.isConnected)return;if(r.status==200&&r.j&&!r.j.error){
     const j=r.j;netn.textContent=j.connected?(j.name||j.iface||'Connected')+(j.profile?' · '+(j.profile=='private'?'Private':j.profile=='public'?'Public':'Not marked yet'):' · Not marked yet'):'Not connected';
     const can=!!j.connected;priv.disabled=pub.disabled=forget.disabled=!can;
    }else{netn.textContent='—';if(r.j&&r.j.error)say(r.j.error,true)}
   }catch(e){}
   try{const r=await shReq164('share/computer',{method:'GET'});if(!d.isConnected)return;if(r.status==200&&r.j&&!r.j.error){const j=r.j;comp.value=j.chosen?(j.computer||''):'';comp.placeholder='Default ('+(j.computer||'Rudolf-XXXX')+')';comp.dataset.def=j.computer||''}else if(r.j&&r.j.error)say(r.j.error,true)}catch(e){}
   await loadAllow();
  };
  let allowState=null;
  const loadAllow=async()=>{
   try{const r=await shReq164('share/allow',{method:'GET'});if(!d.isConnected)return;
    allowBox.replaceChildren();addBox.replaceChildren();
    if(r.status!=200||!r.j||!r.j.ok){allowState=null;mode.disabled=true;say((r.j&&r.j.error)||'The list of computers could not be read.',true);return}
    allowState=r.j;mode.disabled=false;mode.value=r.j.mode=='only'?'only':'any';
    const list=document.createElement('div');list.className='shlist';
    (r.j.computers||[]).forEach((cp,ix)=>{const row=document.createElement('div');row.className='r2';
     const lb=document.createElement('label');lb.textContent=ix===0?'Allowed computers':'';row.appendChild(lb);
     const ctl=document.createElement('div');ctl.className='shcrow shlrow';
     const t=document.createElement('span');t.textContent=(cp.label||'(no name)')+' — '+cp.mac;ctl.appendChild(t);
     const b=document.createElement('button');b.type='button';b.textContent='Remove';b.onclick=async()=>{say('');b.disabled=true;const r2=await shReq164('share/allow/remove?mac='+encodeURIComponent(cp.mac),{method:'POST'});if(!d.isConnected)return;if(r2.status==200&&r2.j&&r2.j.ok){allowState=r2.j;drawAllow()}else say((r2.j&&r2.j.error)||'The computer could not be removed.',true);b.disabled=false};
     ctl.appendChild(b);row.appendChild(ctl);list.appendChild(row)});
    allowBox.appendChild(list);
    if(!(r.j.computers||[]).length){const e=document.createElement('div');e.className='msg';e.textContent='No computers are listed yet.';allowBox.appendChild(e)}
    const seen=(r.j.seen||[]).filter(s=>!(r.j.computers||[]).some(x=>x.mac==s.mac));
    if(seen.length){
     const sel=document.createElement('select');sel.className='shseen';sel.setAttribute('aria-label','Computer seen on this network');
     seen.forEach(s=>{const o=document.createElement('option');o.value=s.mac;o.textContent=(s.ip||s.mac)+' — '+s.mac;sel.appendChild(o)});
     const name=document.createElement('input');name.className='shname';name.maxLength=40;name.placeholder='Name';name.autocomplete='off';
     const add=document.createElement('button');add.type='button';add.textContent='Add';add.className='shaddb';
     add.onclick=()=>{say('');const lab=name.value;if(!shareLabelOk164(lab)){say('A computer name is 40 characters at most, with no control characters.',true);name.focus();return}
      if(!sel.value){say('Choose a computer seen on this network.',true);return}
      (async()=>{add.disabled=true;const r2=await shReq164('share/allow/add',{method:'POST',body:sel.value+'\t'+lab});if(!d.isConnected)return;if(r2.status==200&&r2.j&&r2.j.ok){allowState=r2.j;name.value='';drawAllow()}else{say((r2.j&&r2.j.error)||'The computer could not be added.',true);add.disabled=false}})();
     };
     const row=document.createElement('div');row.className='r2';const lb=document.createElement('label');lb.textContent='Add a computer';row.appendChild(lb);
     const col=document.createElement('div');col.className='shaddcol';col.appendChild(sel);const ar=document.createElement('div');ar.className='shaddrow';ar.append(name,add);col.appendChild(ar);row.appendChild(col);addBox.appendChild(row);
    }else{
     const e=document.createElement('div');e.className='msg';e.textContent=(r.j.seen||[]).length?'Every computer seen on this network is already listed.':'No computers have been seen on this network yet.';addBox.appendChild(e);
    }
   }catch(e){if(d.isConnected)say(String(e&&e.message||e),true)}
  };
  const drawAllow=()=>{if(!allowState)return;const r={status:200,j:allowState};
   const tmp=document.createElement('div'); // reuse loader by refetching after actions instead
   loadAllow();
  };
  stop.onchange=async()=>{say('');const v=stop.value=='lock'?'lock':'signout';const r=await shReq164('share/stopon?v='+v,{method:'POST'});if(!d.isConnected)return;if(r.status==200&&r.j&&r.j.ok){say(stop.value=='lock'?'Sharing stops when the screen locks.':'Sharing stops when you sign out.');shareSyncSoon164()}else say((r.j&&r.j.error)||'That setting could not be saved.',true)};
  priv.onclick=async()=>{say('');const r=await shReq164('share/network?v=private',{method:'POST'});if(!d.isConnected)return;if(r.status==200&&r.j&&r.j.ok){say('This network is marked private.');load()}else say((r.j&&r.j.error)||'The network could not be marked private.',true)};
  pub.onclick=async()=>{say('');const r=await shReq164('share/network?v=public',{method:'POST'});if(!d.isConnected)return;if(r.status==200&&r.j&&r.j.ok){say('This network is marked public. Sharing on it stops.');shareSyncSoon164();load()}else say((r.j&&r.j.error)||'The network could not be marked public.',true)};
  forget.onclick=async()=>{say('');const r=await shReq164('share/network?v=forget',{method:'POST'});if(!d.isConnected)return;if(r.status==200&&r.j&&r.j.ok){say('The network’s mark was forgotten: you will be asked about it when you share.');shareSyncSoon164();load()}else say((r.j&&r.j.error)||'The network’s mark could not be forgotten.',true)};
  const setComp=async(v,label)=>{say('');const r=await shReq164('share/computer',{method:'POST',body:v});if(!d.isConnected)return;if(r.status==200&&r.j&&r.j.ok){comp.value=v?comp.value:'';comp.dataset.def=(r.j.computer||r.j.name||'');if(!v)comp.value='';say(label);shareSyncSoon164();const r2=await shReq164('share/computer',{method:'GET'});if(d.isConnected&&r2.status==200&&r2.j&&r2.j.computer){comp.value=r2.j.chosen?r2.j.computer:'';comp.placeholder='Default ('+r2.j.computer+')'}}else say((r.j&&r.j.error)||'The computer name could not be saved.',true)};
  cdef.onclick=()=>setComp('','Using the default computer name.');
  csave.onclick=()=>{const v=comp.value;if(!v){cdef.onclick();return}if(!shareHostOk164(v)){say('A computer name is 1 to 15 letters, digits and inner hyphens, not starting or ending with a hyphen.',true);comp.focus();return}setComp(v,'Computer name saved.')};
  mode.onchange=async()=>{say('');const only=mode.value=='only';const r=await shReq164('share/allow/'+(only?'only':'any'),{method:'POST'});if(!d.isConnected)return;if(r.status==200&&r.j&&r.j.ok){allowState=r.j;allowState.mode=only?'only':'any';say(only?'Only the computers in the list may connect.':'Any computer on this network may connect.');loadAllow()}else say((r.j&&r.j.error)||'The setting could not be saved.',true)};
  load();
 }
 if(prev&&typeof __after=='function')netPanelS=__after(prev,function(c,W){shareSec164(c,W)});
})();

/* ---------- Help ---------- */
(function(){
 if(typeof HELP=='undefined'||!Array.isArray(HELP))return;
 const fi=HELP.findIndex(h=>h[0]=='files');
 if(fi>=0){const old=HELP[fi][2];HELP[fi][2]=()=>old().replace('(files only: Rudolf OS does not share folders with other computers on the network)','(files only)').replace('and <b>Properties</b>.','and <b>Properties</b>.').replace('</ul>',` <li>Share a folder inside your home folder on the network in <b>Properties › Sharing</b>: <button data-help='sharing'>Sharing a folder</button>.</li></ul>`)}
 const page=()=>`<p>You can let other computers on your home network open a folder inside your own home folder ${cW('(C:\\USERS\\your name)','(Home in File Explorer)')}. In <b>File Explorer</b>, right-click the folder and choose <b>Properties</b> › <b>Sharing</b>.</p>
 <h3>What is shared</h3><ul><li>Only a folder inside your home folder can be shared: not the home folder itself, not a hidden folder, and not a drive or another computer's folder.</li><li>Other computers see it by its <b>share name</b> (1 to 40 letters, digits, spaces, _ or -).</li><li>A shared folder is read-only unless you tick <b>Other computers can change files</b>.</li><li>Your <b>sign-in name</b> is 1 to 32 lower-case letters, digits, . _ or - (not a reserved name such as admin or root).</li><li>A shared folder carries a small ⇄ mark. The tray shows “Sharing N folders on the network”; click it to see the computer name and each address (\\\\ADDR\\NAME), or press <b>Stop</b>.</li></ul>
 <h3>Guest shares</h3><p>Tick <b>Anyone on the network can read it, without a password</b> to let anyone open and read the folder without signing in. A guest share is always read-only: <b>Other computers can change files</b> is turned off and cannot be changed. Only tick it on a network you trust.</p>
 <h3>The share password</h3><p>Other computers sign in with your sign-in name and the <b>share password</b>, not your Rudolf OS password. The share password is 8 to 127 characters. It is sent once, only in the request's body, and is never kept on this page, in storage or in a web address. <b>Start sharing</b> asks an administrator to approve each time; sharing never starts by itself when you sign in.</p>
 <h3>Private and public networks</h3><p>The first time you share on a network, Rudolf OS asks whether it is private (your home or work) or public. On a public network (a café, an airport) folders are never shared. You can mark a network Private or Public, or <b>Forget</b> the mark, in <span class='lnk' data-set='net'>Settings → Network › Sharing</span>.</p>
 <h3>Only these computers</h3><p>By default any computer on this private network may connect. In <span class='lnk' data-set='net'>Settings → Network › Sharing</span>, under <b>Who may connect</b>, choose <b>Only these computers</b>; the list has <b>Remove</b> for each computer, and <b>Add</b> takes an address seen on the network with a name you type. You can also set the computer's network name (<b>Computer name</b>, with <b>Default</b>).</p>
 <h3>When it stops</h3><p>Sharing always stops when you sign out. Choose whether it also stops when the screen locks (the default is when you sign out). If it stops when the screen locks, the tray says <b>Paused while the screen is locked</b>, and sharing starts again when you unlock the screen. It also stops if the computer leaves that private network, or the network is marked public. <b>Stop</b> in the tray's sharing note (or <b>Stop sharing</b>) stops it at once.</p>`;
 const hi=HELP.findIndex(h=>h[0]=='sharing');
 if(hi>=0)HELP[hi]=['sharing','Sharing a folder',page];else HELP.splice(fi>=0?fi+1:HELP.length,0,['sharing','Sharing a folder',page]);
})();

/* ---------- start: the tray follows the signed-in account; never starts sharing by itself ---------- */
(function(){
 if(typeof RD=='undefined'||!RD)return;
 let lastUser='';
 const tick=async()=>{
  try{const u=typeof USER!=='undefined'&&USER?uid():'';if(!u)return;if(u!=lastUser){lastUser=u;SHARE164.live=null;SHARE164.trayKey=''}await shareSync164()}
  catch(e){}
 };
 /* (Claude's review of #1402) only the desktop's own page asks every few seconds (its tray shows the note); on the native desktop
    each window is a page of its own and the shell's tray asks for itself (rudolf-native.c shr_load), so a window asks once as it
    starts and when File Explorer draws (shareMark164's list kept 15 s), never on a timer of its own */
 const oneWin=typeof ONEAPP!='undefined'&&!!ONEAPP;
 setTimeout(tick,60);if(!oneWin)setInterval(tick,5000);else SHARE164.tick=tick;
 if(typeof window!='undefined')window.addEventListener('rudolf:signin',()=>setTimeout(tick,100));
})();
