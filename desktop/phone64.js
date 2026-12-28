/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 20, item 6): phones and cameras in File Explorer (the page) =====
   rudolfd knows what is plugged in (GET phones, rudolfd-phone.inc) and opens a phone's files for the account signed in, as a folder of its
   own (/media/phone-NAME, rudolf-phonefs): then it is a drive like a USB stick for every request File Explorer makes. The page:
   - File Explorer's sidebar has Phones (files25.js's drawSide calls phSide): each phone or camera plugged in, by its name. A click opens
     it (POST phones/open) and shows its folder at once; while the phone asks its own question ("allow"), the window says to unlock the
     phone and choose Allow (or Trust), and the folder is read again when rudolfd says the answer came. "failed": rudolfd's reason, and
     a click tries again. ⏏ beside an open one, and the pane's own button, close it (POST phones/close): then it can be taken out; a file
     on it still open is said (409).
   - Held while the screen is locked (Part 13): rudolfd opens nothing then (423); the sidebar says it waits for the unlock.
   - What rudolfd says, it is told: never polled. Read again at a sign-in, an unlock, a USB device plugged in or out (rudolfd's usb
     events) and its phone events (phone {"a":"open|state|close|remove","dev"}); a phone that goes takes its windows to the home.
   - A phone's pane: read only when rudolfd says it cannot be written ("write":false, most cameras); at its top, where the storages
     are, nothing can be made; a large folder says it is being read; Delete there is final (fs/trash says so, trash64.js asks first);
     a phone tells only this computer's changes, so its folder is read again when the window is used (fswatch64.js, "remote").
   The web edition has no rudolfd: no Phones. ===== */
var PH={list:[],locked:false,seq:0,who:null};
function phOn(){return typeof RD!='undefined'&&!!RD&&!!USER}
/* a phone request: {status, j}; never throws */
async function phReq(p,post){try{const r=await fetch('/api/'+p,{method:post?'POST':'GET',headers:{'X-Rudolf-Token':RD.token}});
  return{status:r.status,j:await r.json().catch(()=>({ok:false,error:'HTTP '+r.status}))}}catch(e){return{status:0,j:{ok:false,error:'Rudolf OS’s system service did not answer. Try again.'}}}}
function phSay(t){t=String(t||'It could not be done.').trim();t=t[0].toUpperCase()+t.slice(1);return/[.!?]$/.test(t)?t:t+'.'}
function phIcon(p){return p.kind=='camera'?'📷':'📱'}
/* what is plugged in, read again; File Explorer's windows drawn again when it changed */
async function phLoad(){const n=++PH.seq;if(!phOn()){if(PH.list.length){PH.list=[];phRedraw()}return PH}
 /* (1.6.5: an account signed out while the answer was on its way: nothing taken; home56r_t.js 11's "reading 'id'" of nothing, now and then) */
 const r=await phReq('phones');if(n!=PH.seq||!r.j.ok||!phOn())return PH;const was=JSON.stringify([PH.list,PH.locked]);
 PH.list=Array.isArray(r.j.phones)?r.j.phones.filter(p=>p&&typeof p.dev=='string'):[];PH.locked=!!r.j.locked;PH.who=USER.id;
 /* (a phone no longer open, or no longer there: its panes go to the home) */
 phGone();if(JSON.stringify([PH.list,PH.locked])!=was)phRedraw();return PH}
function phRedraw(){try{EXPL.forEach(f=>f())}catch(e){}}
function phOf(dev){return PH.list.find(p=>p.dev==dev)}
/* a pane showing a phone that is closed or gone: the home, and why */
function phGone(){for(const W of wins){const A=W.__ph;if(!A)continue;let ch=0;
  for(const t of A.tabs())for(const pn of t.panes){const R=pn.remote;if(!R||!R.phone)continue;const p=phOf(R.phone);
   if(p&&p.state=='ready'&&p.path==R.root&&!!R.ro!==(p.write===false)){R.ro=p.write===false;ch=1;continue}   /* (written to once it is ready: rudolfd says so then) */
   if(!p||p.state=='closed'||(p.path&&p.path!=R.root)){pn.msg=p?`${R.label} was closed: it can be taken out.`:`${R.label} is no longer plugged in.`;pn.remote=null;pn.special=null;pn.path=A.home();ch=1}}
  if(ch)A.draw()}}
/* the pane of a phone that is open, for files25.js's openRemote */
function phRemote(p){return{dev:'phone:'+p.dev,phone:p.dev,root:p.path,path:p.path,label:p.name,ro:p.write===false}}
/* a click on a phone in the sidebar: opened (or tried again), then shown */
async function phOpen(dev,api){const p=phOf(dev);if(!p)return;
 if(p.state!='closed'&&p.state!='failed'&&p.path)return api.open(phRemote(p));
 api.say('Opening '+p.name+'…');const r=await phReq('phones/open?dev='+encodeURIComponent(dev),1);
 if(!r.j.ok){api.say(phSay(r.j.error),true);if(r.status==404||r.status==423)phLoad();return}
 const q=r.j.phone||{};const i=PH.list.findIndex(x=>x.dev==dev);if(i>=0)PH.list[i]=Object.assign({},PH.list[i],q);else PH.list.push(q);
 if(q.state=='failed'){api.say(phSay(q.why||'it could not be opened'),true);phRedraw();return}
 if(q.path)api.open(phRemote(Object.assign({},p,q)));else phRedraw()}
/* closed, to be taken out: '' or why not */
async function phClose(dev){const r=await phReq('phones/close?dev='+encodeURIComponent(dev),1);await phLoad();return r.j.ok?'':phSay(r.j.error)}
/* what the window says of a phone being opened (its folder empty until then); '' when there is nothing to say */
function phHint(dev){const p=phOf(dev);if(!p)return'';
 if(p.state=='allow')return`Unlock ${p.name} and choose Allow (or Trust) on its screen: its files show here then.`;
 if(p.state=='opening')return`Opening ${p.name}…`;if(p.state=='failed')return phSay(p.why||'it could not be opened');return''}
/* files25.js's sidebar: the section Phones. item(icon,label,on,act) makes a row; api {pn, open(remote), say} */
function phSide(sec,item,api){if(!phOn()||PH.who!==USER.id||!PH.list.length)return;sec('Phones');
 for(const p of PH.list){const st=p.state,open=p.path&&st!='closed'&&st!='failed';
  const lab=p.name+(st=='allow'?' (allow on the phone)':st=='opening'?' (opening…)':st=='failed'?' (could not be opened)':'');
  const d=item(phIcon(p),lab,!!(api.pn.remote&&api.pn.remote.phone==p.dev),()=>phOpen(p.dev,api));d.dataset.phone=p.dev;if(open&&st=='ready')d.xr=phRemote(p);
  d.title=(p.kind=='camera'?'A camera':'A phone')+(p.how?' ('+p.how.toUpperCase()+')':'')+(st=='failed'&&p.why?': '+phSay(p.why):'')+(PH.locked&&!open?'\nIt opens once the screen is unlocked.':'')+(p.total?'\n'+fmtB(p.free||0)+' free of '+fmtB(p.total):'');
  if(open){const ej=document.createElement('button');ej.className='xej';ej.textContent='⏏';ej.title='Close '+p.name+' (safe to remove)';ej.setAttribute('aria-label',ej.title);ej.style.cssText='margin-left:auto;border:0;background:none;cursor:pointer;padding:0 4px';
   ej.onclick=async e=>{e.stopPropagation();const w=await phClose(p.dev);api.say(w?'Not closed: '+w:p.name+' can be taken out now.',!!w)};d.style.display='flex';d.appendChild(ej)}}}
/* files25.js's pane of a phone: its own Close, nothing made at its top, read only when rudolfd says so, and why it is empty */
function phBar(pn,bar,box,api){const R=pn.remote,p=phOf(R.phone),ej=bar.querySelector('.rej');
 if(ej){ej.style.display='';ej.textContent='⏏ Close (safe to remove)';ej.onclick=async()=>{const w=await phClose(R.phone);if(w)api.say('Not closed: '+w,true)}}
 if(R.path==R.root)['.rmk','.rpu'].forEach(c=>{const x=bar.querySelector(c);if(x)x.style.display='none'});
 const h=phHint(R.phone),e=box.querySelector('.xempty');if(h&&e)e.textContent=h;
 return p}
/* the events: a USB device in or out, a phone's own, a sign-in, an unlock */
if(typeof RD!='undefined'&&RD){
 /* (on the native desktop one page hears rudolfd's events, the one in front: it tells the others, a BroadcastChannel) */
 let bc=null;try{if(typeof BroadcastChannel=='function'){bc=new BroadcastChannel('rudolf-phone');bc.onmessage=()=>{if(phOn())phLoad()}}}catch(e){}
 const heard=()=>{if(phOn())phLoad();try{bc&&bc.postMessage({t:'phone'})}catch(e){}};
 evOn(t=>{if(/^phone /m.test(t))heard()});
 addEventListener('rudolf-usb',()=>setTimeout(heard,300));
 (function(){const o=window.__afterLogin;window.__afterLogin=()=>{o&&o();setTimeout(()=>{if(phOn())phLoad()},1500)}})();
 /* (the unlock: usbhold64.js's, which __lockDone calls, is followed; __lockDone itself is left as usbhold64.js made it) */
 if(typeof usbHoldUnlock=='function'){const _u=usbHoldUnlock;usbHoldUnlock=function(){const r=_u.apply(this,arguments);if(phOn())setTimeout(phLoad,800);return r}}
 if(typeof USER!='undefined'&&USER)setTimeout(()=>{if(phOn())phLoad()},1500)}
