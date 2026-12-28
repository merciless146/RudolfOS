/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 20, item 8): cloud storage in File Explorer, WebDAV and Nextcloud (the page) =====
   rudolfd keeps each account's clouds and opens them (rudolfd-cloud.inc: GET cloud; POST cloud/add, cloud/login and GET cloud/login?poll=,
   POST cloud/open, cloud/close, cloud/remove; the events cloud {"a":"open|state|close","id"}). An opened cloud is a folder of its own
   (/media/cloud-NAME, rudolf-davfs): then it is a drive like a USB stick for every request File Explorer makes. The page:
   - File Explorer's sidebar has Cloud (files25.js's drawSide calls clSide): each of the account's clouds by its name, and "Add a
     cloud…". A click opens it (POST cloud/open) and shows its folder at once, "Connecting to NAME…" until rudolfd says it is ready;
     "offline": NAME does not answer, rudolfd tries again; "failed": why (the password not right any more, the certificate, the name
     let in no more, the folder gone, the connection stopped), its window goes home. ⏏ beside an open one, and the pane's own button,
     close it (POST cloud/close; a file in it still open: rudolfd's 409 said). Its right-click menu: Open, Close, Remove… (asked first:
     POST cloud/remove; its files stay on the server).
   - Add a cloud: "Nextcloud" (its server's address: POST cloud/login, the sign-in page opened in Oracle, where the account's owner signs
     in to Nextcloud and grants access; the page asks rudolfd every 2 s while its own window waits, GET cloud/login?poll=; 410: start
     again) or "WebDAV folder" (its address, a name and a password: POST cloud/add, the name and password a line each in the body:
     rudolfd tries them first, then keeps the password in the account's keyring). The page keeps no password: the box is cleared once
     sent, and nothing of a cloud is kept in the page's storage.
   - Guest and nobody signed in at rudolfd: no clouds; the sidebar's Cloud says why (rudolfd's words).
   - Delete in a cloud is final (fs/trash says so, trash64.js asks first); a cloud tells only this computer's changes (fswatch64.js,
     "remote"); it has no permissions of its own (fsperm64.js says rudolfd's words).
   - Read at a sign-in and rudolfd's cloud events, never polled otherwise; on the native desktop the page that hears an event tells the
     others (a BroadcastChannel). The web edition has no rudolfd: no Cloud. ===== */
var CL={list:[],who:'',seq:0,uid:null,ok:false};
function clOn(){return typeof RD!='undefined'&&!!RD&&!!RD.token&&typeof USER!='undefined'&&!!USER}
function clMine(){return clOn()&&CL.uid===USER.id}
/* a cloud request: {status, j}; never throws. body: the WebDAV sign-in's two lines */
async function clReq(p,post,body){try{const r=await fetch('/api/'+p,{method:post?'POST':'GET',headers:{'X-Rudolf-Token':RD.token},body:body==null?undefined:body});
  return{status:r.status,j:await r.json().catch(()=>({ok:false,error:'HTTP '+r.status}))}}catch(e){return{status:0,j:{ok:false,error:'Rudolf OS’s system service did not answer. Try again.'}}}}
function clSay(t){t=String(t||'It could not be done.').trim();if(!/^[a-z0-9-]+\.[a-z0-9.-]+[ ’']/i.test(t))t=t[0].toUpperCase()+t.slice(1);   /* (a server's name, as rudolfd begins some, kept as it is) */
 return/[.!?]$/.test(t)?t:t+'.'}
function clHost(u){const m=/^https:\/\/([^/?#]+)/i.exec(String(u||''));return m?m[1].replace(/:443$/,'').toLowerCase():'the server'}
/* why a cloud failed or does not answer (its state's "why") */
function clWhy(c){const n=c.name;
 if(c.state=='offline')return`${n} does not answer: Rudolf OS tries again by itself.`;
 return{password:`The password for ${n} is not right any more: remove it and add it again.`,
  certificate:`${n}’s certificate is not one this computer trusts any more (out of date, for another name, or made by the server itself), so nothing was sent to it.`,
  denied:`${n} does not let this name in any more.`,notfound:`${n} has no folder at that address any more.`,stopped:`${n} stopped: open it again.`}[c.why]||`${n} could not be opened: try again.`}
/* the account's clouds, read again; File Explorer's windows drawn again when they changed */
async function clLoad(){const n=++CL.seq;if(!clOn()){if(CL.list.length||CL.who){CL.list=[];CL.who='';clRedraw()}return CL}
 const by=USER.id,r=await clReq('cloud');if(n!=CL.seq||!USER||USER.id!==by)return CL;   /* (signed out while it was asked) */
 if(!r.j.ok||!['account','guest','nobody'].includes(r.j.who)){CL.ok=false;return CL}   /* (an answer without "who": not rudolfd's cloud request (an older rudolfd, a test's stand-in): no Cloud) */
 const was=JSON.stringify([CL.list,CL.who]);CL.ok=true;CL.uid=USER.id;CL.who=r.j.who;
 CL.list=Array.isArray(r.j.clouds)?r.j.clouds.filter(c=>c&&/^[0-9a-f]{16}$/.test(c.id)&&typeof c.name=='string'):[];
 clGone();if(JSON.stringify([CL.list,CL.who])!=was)clRedraw();return CL}
function clRedraw(){try{EXPL.forEach(f=>f())}catch(e){}}
function clOf(id){return CL.list.find(c=>c.id==id)}
const clOpenNow=c=>!!c&&!!c.path&&['opening','ready','offline'].includes(c.state);
/* the pane of a cloud that is open, for files25.js's openRemote */
function clRemote(c){return{dev:'cloud:'+c.id,cloud:c.id,root:c.path,path:c.path,label:c.name,ro:c.state!='ready'||c.write===false,st:c.state}}
/* panes showing a cloud: closed, failed or removed: the home, and why; its state changed: drawn again */
function clGone(){for(const W of wins){const A=W.__ph;if(!A)continue;let ch=0;
  for(const t of A.tabs())for(const pn of t.panes){const R=pn.remote;if(!R||!R.cloud)continue;const c=clOf(R.cloud);
   if(c&&clOpenNow(c)&&c.path==R.root){const ro=c.state!='ready'||c.write===false;if(R.st!=c.state||R.ro!=ro){R.st=c.state;R.ro=ro;ch=1}continue}
   pn.msg=!c?`${R.label} was removed from this account.`:c.state=='failed'?clWhy(c):`${R.label} was closed.`;pn.msgBad=!!c&&c.state=='failed';pn.remote=null;pn.special=null;pn.path=A.home();ch=1}
  if(ch)A.draw()}}
/* a click on a cloud in the sidebar: opened, then shown at once */
async function clOpen(id,api){const c=clOf(id);if(!c)return;
 if(clOpenNow(c))return api.open(clRemote(c));
 api.say('Opening '+c.name+'…');const r=await clReq('cloud/open?id='+encodeURIComponent(id),1);
 if(!r.j.ok){api.say(clSay(r.j.error),true);if(r.status==404||r.status==403)clLoad();return}
 const q=r.j.cloud||{},i=CL.list.findIndex(x=>x.id==id),o=Object.assign({},c,q);if(i>=0)CL.list[i]=o;
 if(q.state=='failed'){api.say(clWhy(o),true);clRedraw();return}
 if(clOpenNow(o))api.open(clRemote(o));else clRedraw()}
/* closed: '' or why not */
async function clClose(id){const r=await clReq('cloud/close?id='+encodeURIComponent(id),1);await clLoad();return r.j.ok?'':clSay(r.j.error)}
/* a question in File Explorer's window (its own .dlg): yes or no */
function clAsk(body,head,text,yes){return new Promise(res=>{const o=document.createElement('div');o.className='dlg';o.innerHTML=ttUi`<div><b></b><div style='margin-top:6px'></div><div style="text-align:right;margin-top:12px"></div></div>`;
 const [h,t,r]=o.firstChild.children;h.textContent=head;t.textContent=text;
 [['Cancel',0],[yes,1]].forEach(([l,v])=>{const b=document.createElement('button');b.textContent=l;b.style.marginLeft='6px';if(v){b.style.background='var(--ac)';b.style.color='#fff'}b.onclick=()=>{o.remove();res(!!v)};r.appendChild(b)});
 body.appendChild(o);r.lastChild.focus()})}
async function clRemove(id,api){const c=clOf(id);if(!c)return;
 if(!await clAsk(api.body,`Remove ${c.name} from this account?`,`Its files stay on ${clHost(c.server)}. This computer forgets its sign-in`+(c.kind=='nextcloud'?' and gives Nextcloud back the app password it made for it.':'.'),'Remove'))return;
 const r=await clReq('cloud/remove?id='+encodeURIComponent(id),1);await clLoad();api.say(r.j.ok?c.name+' was removed.':'Not removed: '+clSay(r.j.error),!r.j.ok)}
/* files25.js's sidebar: the section Cloud. item(icon,label,on,act) makes a row; api {pn, open(remote), say, body} */
function clSide(sec,item,api){if(!clMine())return;
 if(CL.who!='account'){sec('Cloud');const d=item('☁️','Add a cloud…',false,()=>api.say(CL.who=='guest'?'Guest keeps no clouds: sign in to an account.':'Sign in to an account to use a cloud.',true));d.dataset.cloudadd=1;d.style.opacity='.6';return}
 sec('Cloud');
 for(const c of CL.list){const st=c.state,open=clOpenNow(c);
  const lab=c.name+(st=='opening'?' (connecting…)':st=='offline'?' (not answering)':st=='failed'?' (could not be opened)':'');
  const d=item('☁️',lab,!!(api.pn.remote&&api.pn.remote.cloud==c.id),()=>clOpen(c.id,api));d.dataset.cloud=c.id;if(st=='ready'&&c.path)d.xr=clRemote(c);   /* (xside165.js: its folders by ▸) */
  d.title=(c.kind=='nextcloud'?'Nextcloud':'WebDAV folder')+': '+c.user+' at '+clHost(c.server)+((st=='failed'||st=='offline')?'\n'+clWhy(c):'')+(c.total?'\n'+fmtB(c.free||0)+' free of '+fmtB(c.total):'');
  if(open){const ej=document.createElement('button');ej.className='xej';ej.textContent='⏏';ej.title='Close '+c.name;ej.setAttribute('aria-label',ej.title);ej.style.cssText='margin-left:auto;border:0;background:none;cursor:pointer;padding:0 4px';
   ej.onclick=async e=>{e.stopPropagation();const w=await clClose(c.id);api.say(w?'Not closed: '+w:c.name+' was closed.',!!w)};d.style.display='flex';d.appendChild(ej)}
  d.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();cmenu(e.clientX,e.clientY,[['Open',()=>clOpen(c.id,api),true,{icon:'📂'}],open?['Close',async()=>{const w=await clClose(c.id);api.say(w?'Not closed: '+w:c.name+' was closed.',!!w)},true,{icon:'⏏'}]:null,['Remove…',()=>clRemove(c.id,api),true,{icon:'🗑️'}]].filter(Boolean),{title:c.name})}}
 /* (1.6.5 Part 18, item 2: once there is one, Add a cloud… is in the ⋯ menu, the right-click menu and the heading's, xbar165.js) */
 if(!CL.list.length){const a=item('➕','Add a cloud…',false,()=>clAddWin());a.dataset.cloudadd=1}}
/* files25.js's pane of a cloud: while it connects or does not answer, that is said instead of its files (true: nothing more to draw) */
function clHold(pn,box){const R=pn.remote,c=clOf(R.cloud);if(!c||!clOpenNow(c)||c.state=='ready')return false;
 box.replaceChildren();pn.rItems=[];const e=document.createElement('div');e.className='xempty';e.textContent=c.state=='offline'?clWhy(c):`Connecting to ${c.name}…`;box.appendChild(e);return true}
/* files25.js's pane of a cloud: its own Close */
function clBar(pn,bar,box,api){const R=pn.remote,ej=bar.querySelector('.rej');
 if(ej){ej.style.display='';ej.textContent='⏏ Close';ej.onclick=async()=>{const w=await clClose(R.cloud);if(w)api.say('Not closed: '+w,true)}}
 return clOf(R.cloud)}
/* the window that adds a cloud */
function clAddWin(){if(!clOn())return null;const open=wins.find(w=>w.__cla&&w.el.isConnected);if(open){open.focus();return open}
 const W=win('Add a cloud','☁️',480,430);W.__cla=1;
 W.body.innerHTML=ttUi`<div class='cla' style='padding:14px 16px;font-size:13px;display:flex;flex-direction:column;gap:8px;height:100%;box-sizing:border-box;overflow:auto'>
<div style='display:flex;gap:14px'><label class='ck'><input type='radio' name='clak' value='nextcloud' checked> Nextcloud</label><label class='ck'><input type='radio' name='clak' value='webdav'> WebDAV folder</label></div>
<div class='clhelp' style='color:#6b7280;font-size:12px'></div>
<label class='clrow'><span class='cllab'>Server address</span><input class='clurl' type='url' spellcheck='false' autocomplete='off' style='width:100%;box-sizing:border-box'></label>
<label class='clrow cldav'><span>User name</span><input class='cluser' spellcheck='false' autocomplete='off' style='width:100%;box-sizing:border-box'></label>
<label class='clrow cldav'><span>Password</span><input class='clpw' type='password' autocomplete='off' style='width:100%;box-sizing:border-box'></label>
<label class='clrow'><span>Shown as (optional)</span><input class='clname' maxlength='60' spellcheck='false' autocomplete='off' style='width:100%;box-sizing:border-box'></label>
<div class='clmsg msg' style='min-height:34px'></div>
<div style='display:flex;justify-content:flex-end;gap:6px;margin-top:auto'><button class='clx'>Cancel</button><button class='clgo pri'></button></div></div>`;
 W.body.style.display='flex';W.body.style.flexDirection='column';
 const q=s=>W.body.querySelector(s),say=(t,bad)=>{const m=q('.clmsg');m.textContent=t||'';m.style.color=bad?'#b91c1c':''};let busy=false,poll=null;
 W.body.querySelectorAll('.clrow').forEach(l=>{l.style.cssText='display:flex;flex-direction:column;gap:3px'});
 const kind=()=>q('input[name=clak]:checked').value;
 const shape=()=>{const k=kind();W.body.querySelectorAll('.cldav').forEach(x=>x.style.display=k=='webdav'?'flex':'none');
  q('.cllab').textContent=k=='webdav'?'Folder address':'Server address';q('.clurl').placeholder=k=='webdav'?'https://cloud.example.org/remote.php/dav/files/NAME/':'https://cloud.example.org';
  q('.clhelp').textContent=k=='webdav'?'Any server’s WebDAV folder (ownCloud, a NAS box, a Nextcloud with a password of its own). Rudolf OS tries the name and password first, then keeps the password in this account’s keyring.':'Sign in to your Nextcloud in Oracle and grant access: Nextcloud gives this computer a password of its own, kept in this account’s keyring. Your own password is never given to Rudolf OS.';
  q('.clgo').textContent=k=='webdav'?'Add':'Sign in in Oracle…';say('')};
 W.body.querySelectorAll('input[name=clak]').forEach(r=>r.onchange=shape);shape();
 const stop=()=>{clearTimeout(poll);poll=null};
 q('.clx').onclick=()=>{stop();W.close()};const oc=W.onclose;W.onclose=()=>{stop();oc&&oc()};
 const done=c=>{stop();q('.clpw').value='';W.close();clLoad()};   /* (no notification: the notifications' list is kept in the page's storage, and nothing of a cloud is) */
 const lock=on=>{busy=on;W.body.querySelectorAll('input,.clgo').forEach(x=>x.disabled=on)};
 async function wait(P,name){if(!W.el.isConnected)return;const r=await clReq('cloud/login?poll='+P);if(!W.el.isConnected)return;
  if(r.j.ok&&r.j.done)return done(r.j.cloud);
  if(r.j.ok){poll=setTimeout(()=>wait(P,name),2000);return}
  stop();lock(false);q('.clgo').textContent='Start again';say(clSay(r.j.error),true)}
 q('.clgo').onclick=async()=>{if(busy)return;const k=kind(),u=q('.clurl').value.trim(),name=q('.clname').value.trim();
  if(!u){say(k=='webdav'?'Type the folder’s address first.':'Type the Nextcloud server’s address first.',true);q('.clurl').focus();return}
  const nm=name?'&name='+encodeURIComponent(name):'';lock(true);
  if(k=='webdav'){const user=q('.cluser').value,pw=q('.clpw').value;if(!user||!pw){lock(false);say('Type the user name and the password.',true);return}
   say('Trying the name and password on '+clHost(/^https?:\/\//i.test(u)?u:'https://'+u)+'…');
   const r=await clReq('cloud/add?kind=webdav&url='+encodeURIComponent(u)+nm,1,user+'\n'+pw);if(!W.el.isConnected)return;
   if(r.j.ok)return done(r.j.cloud);lock(false);say(clSay(r.j.error),true);if(r.j.why=='password')q('.clpw').select();return}
  say('Starting the sign-in…');const r=await clReq('cloud/login?url='+encodeURIComponent(u)+nm,1);if(!W.el.isConnected)return;
  if(!r.j.ok||typeof r.j.login!='string'||!/^[0-9a-f]{32}$/.test(String(r.j.poll))){lock(false);say(clSay(r.j.error),true);return}
  try{browser(r.j.login)}catch(e){}
  say('Sign in to '+clHost(r.j.login)+' in the Oracle window and choose Grant access. This window waits for it, and closes by itself once access is granted.');
  q('.clgo').textContent='Waiting…';poll=setTimeout(()=>wait(r.j.poll,name),2000)};
 setTimeout(()=>{try{q('.clurl').focus()}catch(e){}},50);return W}
/* rudolfd's events, a sign-in; on the native desktop the page that hears an event tells the others */
if(typeof RD!='undefined'&&RD){
 let bc=null;try{if(typeof BroadcastChannel=='function'){bc=new BroadcastChannel('rudolf-cloud');bc.onmessage=()=>{if(clOn())clLoad()}}}catch(e){}
 evOn(t=>{if(/^cloud /m.test(t)&&clOn()){clLoad();try{bc&&bc.postMessage({t:'cloud'})}catch(e){}}});
 (function(){const o=window.__afterLogin;window.__afterLogin=()=>{o&&o();CL.list=[];CL.who='';CL.uid=null;setTimeout(()=>{if(clOn())clLoad()},1600)}})();
 if(typeof USER!='undefined'&&USER)setTimeout(()=>{if(clOn())clLoad()},1600)}
