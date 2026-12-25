/* ===== Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 9, item 2 and the frame of the items after it): the setup goes on after the first sign-in =====
   The first half of the setup (a11y25.js firstRun) makes the account and ends at the sign-in screen, as before. What comes next needs
   the account signed in: its keys are open only then, and Settings' own code (otp60.js, fido61.js, fprint63.js) works on the account
   signed in, so the steps here open that code and hold no second copy of it, and no administrator's prompt or request is added or
   gone round. Each step can be skipped, and is one entry of OO65.
   - The place is kept as "bd95oobe2" = {id, step}: the account's id and the step's name, nothing else (never a password, a code or a
     key). A restart comes back to the sign-in screen, and to that step after it. Native does not start before it is gone
     (/usr/lib/rudolf/session native_setup_done), so the page that shows it is there; nor does the browser start again for the shell
     (shell26.js shellOffer). Another account signing in ends it; Guest does not.
   - Not on a live start: what is set up there is gone when it is switched off. When its files are moved to the stick, or kept by an
     installation, the setup of that start has its own.
   Item 2, "Protect your account": an authenticator app's codes, a security key, a fingerprint; the last two only when the computer
   has what they need (a key plugged in, a reader rudolfd can use and the account's files open), looked at again every few seconds, so
   one plugged in now appears. Tests: iso/qt/shell2/oobe165_t.js (oobe165_steps.js, also on Lite: qt/webkit/oobe165_ci.py),
   iso/qt/host/setupnative63_t.sh. ===== */
window.__oobe65=1;
const OO65K='bd95oobe2';
const oo65Live=()=>!!(typeof RD!='undefined'&&RD&&RD.live);
const oo65Steps=()=>oo65Live()?0:OO65.length;
const oo65Owe=id=>{if(oo65Steps())svj(OO65K,{id:String(id),step:OO65[0].k})};
const oo65Kept=()=>{const k=ld(OO65K,null);return k&&typeof k=='object'&&typeof k.id=='string'?k:null};
const oo65Done=()=>{try{localStorage.removeItem(OO65K)}catch(e){}};

/* ---- item 2: the ways to protect the account that this computer can use now, each {k, icon, name, text, on, label, go} ---- */
async function oo65Ways(a){const W=[{k:'app',icon:'📱',name:'Authenticator app',text:'A code from an app on your phone, asked for after your password. Write down the setup key you are shown: with it, a new phone can take over if you lose this one.',
  on:!!a.otp,label:a.otp?'':'Set up…',go:()=>otpSetup(a)}];let ask=false;
 if(typeof RD=='undefined'||!RD)return{W,ask};
 let k={},f={};try{[k,f]=await Promise.all([fidoReq('desktop/keys?acct='+encodeURIComponent(a.id||'')).catch(()=>({})),fpStatus(a.id)])}catch(e){}
 const keys=k.ok&&!k.bad&&Array.isArray(k.keys)?k.keys:null;
 if(keys&&k.lib){if(k.devs>0||keys.length)W.push({k:'key',icon:'🔑',name:'Security key',text:'A small key you plug in and touch after you type your password.',on:keys.length>0,label:keys.length>=5||!(k.devs>0)?'':keys.length?'Add another…':'Set up…',go:()=>fidoAdd(k)});else ask=true}
 const got=(f.fingers||[]).length,can=!!(f.ok&&f.helper&&(f.readers||[]).length&&f.disk&&f.open);
 if(can&&(got||!(keys&&keys.length)))W.push({k:'fp',icon:'☝️',name:'Fingerprint',text:keys&&keys.length?'While the account has a security key, a finger is not asked for.':'Your finger unlocks the screen and answers administrator prompts. Your password always works too.',on:got>0,label:got>=FP_FINGERS.length?'':got?'Add another…':'Set up…',go:()=>fpEnroll(a)});
 return{W,ask}}
function oo65Protect(box,X){box.innerHTML=ttUi`<p>Besides your password, you can use any of these. You can also add them later in Settings → User Settings.</p><div class='oow'></div><p class='msg ooask' role='status' hidden>If you have a security key, plug it in now.</p>`;
 const L=box.querySelector('.oow'),rows=new Map();let busy=false,seen='';
 const row=w=>{const r=document.createElement('div');r.className='oowr';r.dataset.k=w.k;r.innerHTML=ttUi`<span class='oowi' aria-hidden='true'></span><div class='oowt'><b id='${'oow-'+w.k}'></b><p class='msg' id='${'oowm-'+w.k}'></p></div><span class='oows'></span><button class='oowb'></button>`;
  r.querySelector('.oowi').textContent=w.icon;const b=r.querySelector('button');b.setAttribute('aria-describedby',`oow-${w.k} oowm-${w.k}`);
  b.onclick=async()=>{if(busy)return;busy=true;try{await rows.get(w.k).w.go()}catch(e){notify(w.name,e.message||'',{kind:'error'})}busy=false;if(!X.here())return;await look();const n=rows.get(w.k);if(X.here()&&!document.querySelector('.rmodal'))(n&&!n.b.hidden?n.b:X.next).focus()};
  rows.set(w.k,{r,b,w});L.appendChild(r)};
 const put=(el,t)=>{if(el.dataset.t!==t){el.dataset.t=t;el.textContent=t}};   /* (the page's translation changes the text itself: the English is kept beside it) */
 const look=async()=>{const{W,ask}=await oo65Ways(X.acct);if(!X.here())return;const now=JSON.stringify([W.map(w=>[w.k,w.on,w.label,w.text]),ask]);
  for(const w of W){if(!rows.has(w.k))row(w);const o=rows.get(w.k);o.w=w;o.r.hidden=false;put(o.r.querySelector('b'),w.name);put(o.r.querySelector('.msg'),w.text);put(o.r.querySelector('.oows'),w.on?'On':'');put(o.b,w.label||'Set up…');o.b.hidden=!w.label}
  for(const [k,o] of rows)if(!W.some(w=>w.k==k)){if(o.r.contains(document.activeElement))X.next.focus();o.r.hidden=true}
  box.querySelector('.ooask').hidden=!ask;X.took(W.some(w=>w.on));if(seen&&seen!=now){const p=JSON.parse(seen)[0].map(x=>x[0]),n=W.find(w=>!p.includes(w.k));if(n)announce(T_(n.name)+'. '+T_(n.text))}seen=now};
 X.every(2500,()=>{if(!busy&&!document.hidden&&!document.querySelector('.rmodal'))return look()});return look()}

/* the steps, in order: {k: its name, kept; t: its heading; draw(box, X)}. X: acct, next (the button), here() (still on the screen),
   took(yes) (something is set up: the button goes on instead of Skip), every(ms, f) (until the page is left) */
const OO65=[{k:'protect',t:'Protect your account',draw:oo65Protect}];

let OO65UI=null;
function oo65Close(){if(OO65UI){OO65UI.end();OO65UI.o.remove();OO65UI=null}}
function oo65Show(a,from){oo65Close();const o=document.createElement('div');o.id='oobe';o.className='oo65';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-labelledby','oo65t');
 let i=Math.max(0,OO65.findIndex(s=>s.k==from)),timers=[],turn=0;const end=()=>{turn++;timers.forEach(clearInterval);timers=[]};
 const draw=()=>{end();const s=OO65[i],me=turn,last=i==OO65.length-1;svj(OO65K,{id:a.id,step:s.k});
  o.innerHTML=ttUi`<div class='oobox'><div class='oostep'></div><h2 id='oo65t' tabindex='-1'></h2><div class='oob'></div><div class='rmrow'>${i?ttUi`<button class='bk'>Back</button>`:''}<button class='nx pri'>Skip</button></div></div>`;
  const q=x=>o.querySelector(x),n=q('.nx');q('.oostep').textContent=ooStepText(5+i+1,5+OO65.length);q('h2').textContent=s.t;
  if(q('.bk'))q('.bk').onclick=()=>{i--;draw()};
  n.onclick=()=>{if(last){oo65Done();oo65Close();return}i++;draw()};
  const X={acct:a,next:n,here:()=>turn==me&&document.body.contains(o),took:y=>{const t=!y?'Skip':last?'Finish':'Next';if(n.dataset.t!=t){n.dataset.t=t;n.textContent=t}},every:(ms,f)=>timers.push(setInterval(()=>{Promise.resolve(f()).catch(()=>{})},ms))};
  Promise.resolve(s.draw(q('.oob'),X)).catch(e=>console.warn('oobe65',e));
  if(!document.querySelector('.rmodal,#lockov'))q('h2').focus()};
 /* (the keys stay in the setup: Tab goes round its own controls, Enter is a button's own) */
 o.addEventListener('keydown',e=>{e.stopPropagation();if(e.key!='Tab')return;const f=[...o.querySelectorAll('button,input,select,a[href]')].filter(x=>!x.disabled&&x.offsetParent);if(!f.length)return;
  const c=f.indexOf(document.activeElement),d=e.shiftKey?-1:1;if(c<0?e.shiftKey:e.shiftKey?c==0:c==f.length-1){e.preventDefault();(d<0?f[f.length-1]:f[0]).focus()}});
 OO65UI={o,end,a};document.body.appendChild(o);draw()}
/* (a click beside the box, or a dialog closed, leaves the focus on the page: the next Tab comes back to the setup) */
addEventListener('keydown',e=>{if(!OO65UI||e.key!='Tab'||document.querySelector('.rmodal,#lockov')||OO65UI.o.contains(document.activeElement))return;const h=OO65UI.o.querySelector('h2');if(h)h.focus()},true);

/* the first sign-in, and any after it while the setup is not over */
function oo65After(){try{const k=oo65Kept();if(!k){if(localStorage.getItem(OO65K)!=null)oo65Done();return}
  if(!USER||USER.r=='guest'||oo65Live()||(typeof ONEAPP!='undefined'&&ONEAPP))return;
  if(typeof RD!='undefined'&&RD&&RD.engine=='native'||USER.id!=k.id)return oo65Done();
  oo65Show(USER,k.step)}catch(e){console.warn('oobe65',e)}}
{const _ul=userLogin;userLogin=async function(){const r=await _ul.apply(this,arguments);oo65After();return r}}
{const _uo=userLogout;userLogout=function(){oo65Close();return _uo.apply(this,arguments)}}
