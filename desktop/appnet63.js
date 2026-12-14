/* ===== 1.6.3 (docs/plan-1.6.3.md Part 20, item 6): Settings › Privacy › Apps and the internet =====
   The .RAPP apps that asked to use the internet, and this account's answer to each (rudolfd's record, GET rapp/net: only the
   signed-in account's). Each one can be taken back (POST rapp/net/revoke) or allowed (POST rapp/net/allow); an app's window
   open now has its frame's policy from when it opened, so the change applies the next time it opens. Drawn as text (an app's
   name is never HTML). */
window.__appnet63=1;
async function appNetSection(box,said){
 box.innerHTML=ttUi`<h4 class='sh4'>Apps and the internet</h4><p class='msg'>Apps you install from .RAPP files reach nothing on the internet until you allow them. Each app asks once; a changed app asks again.</p>
<table class='tmt pkt'><thead><tr><th>App</th><th>Internet</th><th></th></tr></thead><tbody></tbody></table><p class='msg anm'></p>`;
 const tb=box.querySelector('tbody'),m=box.querySelector('.anm');m.textContent=said||'';
 const row=t=>{tb.replaceChildren();const r=tb.insertRow(),d=r.insertCell();d.colSpan=3;d.style.opacity='.6';d.textContent=t};
 let L=null;try{L=await rd('rapp/net')}catch(e){row('The choices could not be read: '+e.message);return}
 if(!L.signedIn){row('Sign in to an account to see its apps’ choices.');return}
 const items=L.items||[];if(!items.length){row('No app has asked yet.');return}
 tb.replaceChildren();items.forEach((it,i)=>{const r=tb.insertRow();r.dataset.key=it.key;r.insertCell().textContent=it.name||'An app';r.insertCell().textContent=it.allow?'Allowed':'Not allowed';
  const b=document.createElement('button');b.className='pkr anb';b.textContent=it.allow?'Take back':'Allow';b.title=it.allow?'It reaches nothing on the internet the next time it opens':'It may use the internet the next time it opens';
  b.onclick=async()=>{let t=it.allow?'Taken back.':'Allowed.';try{await rdPost('rapp/net/'+(it.allow?'revoke':'allow')+'?key='+encodeURIComponent(it.key)+'&name='+encodeURIComponent(it.name||''))}catch(e){t='Not changed: '+e.message}appNetSection(box,t)};
  r.insertCell().appendChild(b)})}
(function(){if(typeof privPanel!='function')return;const P0=privPanel;privPanel=function(c){P0(c);if(typeof RD=='undefined'||!RD)return;
 const box=document.createElement('div');box.className='an63';const kr=c.querySelector('.pkr60'),cam=c.querySelector('.pcam');(kr||cam)?(kr||cam).after(box):c.appendChild(box);appNetSection(box)}})();
