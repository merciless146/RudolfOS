/* 1.6.5 (docs/plan-1.6.5.md Part 20; the owner, 2026-12-28): a network adapter plugged in by USB (a dongle, a dock's, a phone's tethering, a modem)
   carries nothing before an administrator says it may (rudolfd: rudolfd-netadapt.inc, /usr/lib/rudolf/netplug). usbhold64.js's box asks once; here:
   - File Explorer's sidebar has Network adapters: each USB one that is plugged in, allowed or not, and a wired connection that is there without
     internet. A click, or its right-click menu, opens its details;
   - the details (naWin): what the device says it is, and the boxes "May use the network" and "May be used for its own devices without internet".
     An administrator allows either (elevate, checked by rudolfd: net/adapter/allow and net/adapter/local); they show what rudolfd says, never the click.
   What a device says of itself is text (textContent), never HTML. The web edition has no rudolfd: none of this. */
const NA={list:[],seq:0,skip:''};
const naOn=()=>typeof RD!='undefined'&&!!RD&&!!USER;
const naName=a=>a.name||(a.kind=='phone'||a.kind=='iphone'?'Phone':a.kind=='usbmodem'?'USB modem':a.usb?'USB network adapter':'Wired network')+(a.name?'':' ('+a.if+')');
const NA_KIND={usb:'Network adapter (USB)',phone:'Phone sharing its connection (USB)',iphone:'iPhone sharing its connection (USB)',usbmodem:'Mobile data modem (USB)',ethernet:'Built-in network port'};
const naState=a=>a.held?a.allowed=='new'?'Waiting: not used until it is allowed':'Not allowed: not used':a.internet===false?a.local?'No internet: used for its own devices only':'No internet: not used':'In use, or ready to be';
/* read again; File Explorer's windows and the details drawn again when something changed */
async function naLoad(){const n=++NA.seq;if(!naOn())return NA.list;let l=null;try{const r=await rd('net/adapters');l=Array.isArray(r.adapters)?r.adapters.filter(a=>a&&typeof a.dev=='string'):null}catch(e){}
 if(n!=NA.seq||!l)return NA.list;const was=JSON.stringify(NA.list);NA.list=l;if(JSON.stringify(l)!=was){try{EXPL.forEach(f=>f())}catch(e){}wins.forEach(w=>{if(w.__na)try{w.__na()}catch(e){}})}return l}
/* an answer: {ok, msg}. allow and local need an administrator, asked here and checked by rudolfd */
async function naSet(a,w){const nm=naName(a);
 if((w=='allow'||w=='local')&&!await elevate(w=='allow'?`Let “${nm}” use the network. Only if you plugged it in yourself: such a device can read or change what is not encrypted.`:`Use “${nm}” for its own devices, though it has no internet.`,{fresh:'net/adapter/'+w}))return{ok:false,msg:''};
 try{await rdPost('net/adapter/'+w+'?dev='+encodeURIComponent(a.dev));await naLoad();return{ok:true,msg:''}}catch(e){await naLoad();return{ok:false,msg:e.message||'That did not work.'}}}
/* the details. OPT.ask: the administrator is asked at once (the native desktop's question: "Use it…") */
function naWin(dev,opt){const W=win('Network adapter','🔌',430,470);W.body.style.cssText='padding:14px;font-size:13px;overflow:auto';let busy=false,said='';
 const el=(t,css,tx)=>{const e=document.createElement(t);if(css)e.style.cssText=css;if(tx!=null)e.textContent=tx;return e};
 const box=(id,label,on,note,act)=>{const l=el('label','display:flex;gap:8px;align-items:flex-start;margin-top:12px'),c=el('input'),s=el('span');c.type='checkbox';c.id=id;c.checked=on;c.disabled=busy;s.append(el('b','font-weight:600',label),el('div','font-size:12px;color:#6b7280;margin-top:2px',note));l.append(c,s);
  c.onchange=async()=>{const want=c.checked;c.checked=!want;if(busy)return;busy=true;draw();const r=await act(want);busy=false;said=r.msg;if(W.el.isConnected)draw()};return l};
 const draw=()=>{const a=NA.list.find(x=>x.dev==dev);W.body.replaceChildren();
  if(!a){W.body.append(el('div','','This adapter is not plugged in any more.'));return}
  const h=el('div','display:flex;gap:12px;align-items:center');h.append(el('div','font-size:36px',a.kind=='phone'||a.kind=='iphone'?'📱':'🔌'));const t=el('div');t.append(el('b','',naName(a)),el('div','color:#6b7280',NA_KIND[a.kind]||'Network adapter'));h.append(t);W.body.append(h);
  const tb=el('table');tb.className='ptab';const id=String(a.id).split(':');for(const[k,v]of[['State',naState(a)],['Made by',a.maker],['Vendor and product',a.usb?id[0]+':'+id[1]:''],['Serial number',a.usb?id[2]:''],['Hardware address',a.mac],['Name in the system',a.if]]){if(!v)continue;const r=tb.insertRow();r.insertCell().textContent=k;r.insertCell().textContent=v}W.body.append(tb);
  if(a.usb)W.body.append(box('naAllow','May use the network',a.allowed=='yes','Kept for this device. Without it, no network traffic goes through it; the rest of the device, such as a phone’s photos, still works.',on=>naSet(a,on?'allow':'deny')));
  if(!a.usb||a.allowed=='yes')W.body.append(box('naLocal','May be used for its own devices without internet',!!a.local,'For a cable straight to a printer or a storage box, beside your other connection.',on=>naSet(a,on?'local':'nolocal')));
  W.body.append(el('div','font-size:12px;color:#6b7280;margin-top:12px','An administrator must approve turning either on. The device says itself what it is: allow only one you know.'));
  if(said){const m=el('div','margin-top:10px;color:#b91c1c',said);m.setAttribute('role','alert');W.body.append(m)}
  const f=el('div','margin-top:14px;text-align:right'),b=el('button','','Close');b.onclick=()=>W.close();f.append(b);W.body.append(f)};
 W.__na=draw;draw();naLoad().then(async()=>{if(!W.el.isConnected)return;draw();const a=NA.list.find(x=>x.dev==dev);if(opt&&opt.ask&&a&&a.allowed!='yes'){busy=true;draw();const r=await naSet(a,'allow');busy=false;said=r.msg;if(W.el.isConnected)draw()}});return W}
/* File Explorer's sidebar (files25.js drawSide): the USB ones, and a wired one there without internet */
function naSide(sec,item){if(!naOn())return;const L=NA.list.filter(a=>a.usb||a.internet===false);if(!L.length)return;sec('Network adapters');
 for(const a of L){const nm=naName(a),off=a.held||a.internet===false&&!a.local,d=item(a.kind=='phone'||a.kind=='iphone'?'📶':'🔌',nm+(a.held?a.allowed=='new'?' (waiting)':' (not allowed)':a.internet===false?' (no internet)':''),false,()=>naWin(a.dev));d.dataset.adapter=a.dev;d.title=nm+'\n'+naState(a);if(off)d.style.opacity='.65';
  d.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();cmenu(e.clientX,e.clientY,[['Details and permissions…',()=>naWin(a.dev),true,{icon:'ℹ️'}],a.usb?'-':null,a.usb?a.allowed=='yes'?['Stop using it for the network',()=>naSet(a,'deny').then(naTell),true,{icon:'⛔'}]:['Allow it to use the network…',()=>naSet(a,'allow').then(naTell),true,{icon:'🛡️'}]:null],{title:nm})}}}
const naTell=r=>{if(r.msg)notify('Network adapters',r.msg,{kind:'error'})};
if(typeof RD!='undefined'&&RD){
 let bc=null;try{if(typeof BroadcastChannel=='function'){bc=new BroadcastChannel('rudolf-netadapt');bc.onmessage=()=>naLoad()}}catch(e){}
 const heard=()=>{setTimeout(naLoad,300);try{bc&&bc.postMessage({t:'net'})}catch(e){}};   /* (on the native desktop one page hears rudolfd's events: it tells the others) */
 evOn(t=>{if(/^usb \{.*"net":true/m.test(t)||/^dev \{.*"t":"net"/m.test(t))heard()});
 (function(){const o=window.__afterLogin;window.__afterLogin=()=>{o&&o();setTimeout(naLoad,1500)}})();
 if(typeof USER!='undefined'&&USER)setTimeout(naLoad,1500)}
