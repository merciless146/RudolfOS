/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 12, item 2): Settings › Security › "Ask again before system changes" =====
   The switch of rudolfd's fresh confirmation (iso/sys/rudolfd-fresh.inc): on, every request on rudolfd's list (installing and
   erasing, keys, Secure Boot, updates and rollbacks, the development link, this switch) needs an administrator's answer to the
   prompt for that request, which rudolfd checks itself. The owner (2026-12-06): "B should include an enable/disable option that can
   be toggled in the security settings."
   - GET fresh/switch {"on"}: the box's state (an older rudolfd, or none: "not available", the box greyed);
   - off: the administrator's prompt for this very request (elevate(reason,{fresh:'fresh/switch'}): a one-time permission rudolfd
     gives for it, never a recent approval), then POST fresh/switch?on=0, so a script in the page cannot turn it off quietly;
   - on: POST fresh/switch?on=1, which needs nothing (it only makes the computer stricter);
   - only an administrator can change it (the box greyed for others, as every row of Security Settings).
   Its row is placed after Secure Boot's (this file follows sb28.js); the native Settings draws the same (settings_sec.c fresh_sec).
   Test: iso/qt/shell2/fresh164row_t.js; native: iso/qt/native/settings_t.js S9-S13. ===== */
window.__fresh64=1;
const FRESH_ON_TXT='Installing, erasing a drive, keys, Secure Boot, updates and the development link each ask for an administrator\'s password again, even right after another change, and Rudolf OS checks the answer itself.';
const FRESH_OFF_TXT='Off ⚠ a recent administrator\'s approval is enough for a system change, as before.';
async function freshState(){if(!RD)return null;try{const j=await rd('fresh/switch');return typeof j.on=='boolean'?j:null}catch(e){return null}}
function freshRow(c){
 if(!RD)return;
 const box=document.createElement('div');box.className='fresh64';
 box.innerHTML=ttUi`<h4 class='sh4'>System changes</h4><div class='r2'><label>Ask again</label><div><label class='ck'><input type='checkbox' class='frsw'> Ask again before system changes</label><div class='msg frs'></div></div></div>`;
 const sb=c.querySelector('.sb28');if(sb&&sb.nextSibling)c.insertBefore(box,sb.nextSibling);else c.appendChild(box);
 const cb=box.querySelector('.frsw'),st=box.querySelector('.frs');cb.disabled=true;
 const draw=async()=>{const s=await freshState();if(!s){st.textContent='not available';cb.disabled=true;cb.checked=false;return}
  cb.checked=s.on;cb.disabled=!isAdmin();st.textContent=s.on?FRESH_ON_TXT:FRESH_OFF_TXT};
 cb.onchange=async()=>{const on=cb.checked;cb.checked=!on;if(!isAdmin())return;
  if(!on&&!await elevate('Stop asking again before system changes',{fresh:'fresh/switch'}))return;
  try{await rdPost('fresh/switch?on='+(on?1:0));
   notify('Security',on?'System changes ask for an administrator again.':'System changes no longer ask again.',{kind:on?'info':'error'});
   try{logEvt('sys',`${USER.n} turned ${on?'on':'off'} asking again before system changes`)}catch(e){}}
  catch(e){notify('Security',e.message||'It could not be changed.',{kind:'error'})}
  draw()};
 draw()}
if(typeof secPanelS=='function'){secPanelS=__after(secPanelS,function(c,W){try{freshRow(c)}catch(e){console.warn('fresh64',e)}},"fresh64.js");}
