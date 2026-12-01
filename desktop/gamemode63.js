/* ===== Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 14; the owner, 2026-11-30: "Let's make that idea I mentioned earlier part of
   Game Mode"): game mode frees the computer for the game =====
   - Item 1 is root's (/usr/lib/rudolf/gamemode): while a Linux game is full screen on Chromium or Lite, the desktop's memory is
     compressed into zram after 30 s, down to a floor it keeps. Here: "In game mode, free memory for the game" (gamesleep59.js's
     S.gmsleep) covers it too (game/set?reclaim=), and Settings › System health › Memory says how much was freed.
   - Item 2: urgent notifications are shown at once in game mode: game51.js lets through errors and anything marked urgent (the
     battery running low, sndrs60.js; a Linux app's call coming in or alarm ringing, rudolf-portal's "urgent"; Clock's alarms are
     errors already).
   - Item 3: what is open is saved when game mode starts. Oracle's tabs are kept already (orasession61.js: written a second after
     a change, offered back after the desktop ended unexpectedly), so is SpreadsheetPro's and PresentPro's recovery copy (once a
     minute: here, at once too). New: the open windows (each app and its place; no titles, no contents), kept per account while
     game mode lasts and removed when it ends. If the desktop is restarted during a game (the memory guard, the session's
     watchdog), the next sign-in says so and offers to open them again.
   - Item 5 (linux26.js lxAbove): "It opens above the desktop" is said on Chromium and Lite only. ===== */
window.__gamemode63=1;
const GM63={on:false,key:()=>'gm63open:'+(typeof uid=='function'?uid():'x')};
/* item 1: the setting, kept by root as well */
function gm63Reclaim(on){if(typeof RD!='undefined'&&RD)return rdPost('game/set?reclaim='+(on?1:0)).catch(()=>{})}
setTimeout(()=>{try{if(typeof RD!='undefined'&&RD&&(typeof gm61Main!='function'||gm61Main())&&S.gmsleep===false)gm63Reclaim(false)}catch(e){}},4500);
const gm63MiB=b=>Math.round((+b||0)/1048576);
{healthPanel=__after(healthPanel,function(c,W){try{const ck=c.querySelector('#gsl59ck');if(!ck)return;
 ck.addEventListener('change',e=>gm63Reclaim(e.target.checked));
 const m=ck.parentElement&&ck.parentElement.parentElement&&ck.parentElement.parentElement.querySelector('.msg');
 if(m&&!m.querySelector('.gm63m')){const s=document.createElement('span');s.className='gm63m';
  s.textContent=' Behind a Linux game on Chromium and Lite, the desktop’s own memory is compressed too after 30 seconds (nothing is closed; it comes back as you use the desktop).';
  m.appendChild(s);const n=document.createElement('div');n.className='msg gm63n';m.after(n);
  const say=()=>{const st=typeof GM61!='undefined'&&GM61.st;n.textContent=st&&st.on&&st.freed>0?`Freed for this game so far: ${gm63MiB(st.freed)} MiB of the desktop’s memory.`:''};
  say();const iv=setInterval(()=>{if(!n.isConnected){clearInterval(iv);return}say()},3000)}}catch(e){console.warn(e)}},"gamemode63.js")}
/* item 3: what is open, saved when game mode starts */
function gm63Wins(){const L=[];try{for(const W of (typeof wins!='undefined'?wins:[])){if(!W||!W.app||!W.el||!W.el.isConnected)continue;
  if(/^(oracle|browser)$/.test(W.app))continue;   /* (Oracle keeps its own session: orasession61.js) */
  if(typeof APPS!='undefined'&&!APPS[W.app])continue;const e=W.el;
  L.push({app:String(W.app).slice(0,60),l:parseInt(e.style.left)||0,t:parseInt(e.style.top)||0,w:e.offsetWidth|0,h:e.offsetHeight|0,min:!!W.min,max:e.classList.contains('max')})}}catch(e){}
 return L.slice(0,30)}
async function gm63Save(){try{for(const f of (window.__offTicks||[]))try{await f()}catch(e){}}catch(e){}
 if(typeof USER=='undefined'||!USER||USER.r=='guest'||typeof kvSet!='function')return;
 const L=gm63Wins();try{if(L.length)await kvSet(GM63.key(),{v:1,at:Date.now(),wins:L});else await kvDel(GM63.key())}catch(e){}}
async function gm63Ended(){try{if(typeof kvDel=='function'&&typeof USER!='undefined'&&USER)await kvDel(GM63.key())}catch(e){}}
/* (Standard's and Lite's own page only: on Native the apps are windows of their own, and the desktop does not give way) */
const gm63Here=()=>{try{return (typeof gm61Main!='function'||gm61Main())&&!(typeof RD!='undefined'&&RD&&RD.engine=='native')}catch(e){return false}};
setInterval(()=>{if(!gm63Here())return;let on=false;try{on=typeof gameMode=='function'&&gameMode()}catch(e){}
 if(on&&!GM63.on)gm63Save();else if(!on&&GM63.on)gm63Ended();GM63.on=on},1000);
/* after a sign-in: the desktop was restarted while a game was in front (the list is still there): offer the windows back */
async function gm63Offer(){if(!gm63Here())return;if(typeof kvGet!='function'||typeof USER=='undefined'||!USER)return;let o;try{o=await kvGet(GM63.key())}catch(e){return}
 if(!o||!Array.isArray(o.wins)||!o.wins.length){return}try{await kvDel(GM63.key())}catch(e){}
 if(Date.now()-(+o.at||0)>12*3600e3)return;
 const L=o.wins.filter(x=>x&&typeof APPS!='undefined'&&APPS[x.app]);if(!L.length)return;
 const names=[...new Set(L.map(x=>APPS[x.app].name||x.app))];
 notify('The desktop restarted during a game',`${names.length==1?names[0]+' was':names.slice(0,-1).join(', ')+' and '+names.at(-1)+' were'} open. Click to open ${L.length==1?'it':'them'} again where ${L.length==1?'it was':'they were'}.`,
  {toast:20000,action:()=>{for(const x of L){try{const W=launch(x.app);const w=W&&W.el?W:(typeof wins!='undefined'?wins[wins.length-1]:null);
   if(w&&w.el&&w.app==x.app){const e=w.el;e.style.left=Math.max(0,x.l)+'px';e.style.top=Math.max(0,x.t)+'px';if(x.w>120)e.style.width=x.w+'px';if(x.h>80)e.style.height=x.h+'px'}}catch(e){}}}})}
(function(){const o=window.__afterLogin;window.__afterLogin=()=>{o&&o();setTimeout(()=>{gm63Offer().catch(()=>{})},3000)}})();
