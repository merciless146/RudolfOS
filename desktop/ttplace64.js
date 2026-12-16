/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 1, item 5): Settings › Security › "Refused by the page's HTML check" =====
   Trusted Types (tt64.js) refuses HTML that did not go through one of the page's policies. A place a release missed throws and draws
   nothing until the next release converts it; the owner (2026-12-07): "approve one place": an administrator may let that ONE place
   through. Only here, never a question at the moment of a refusal (a script that got in could provoke one, hoping for a yes).
   - GET tt/places (iso/sys/rudolfd-ttplace.inc): the places refused since the computer started, each once, with the line of the
     page's own code as rudolfd reads it in its files (never what was written), and the approved ones with who approved them and when;
   - Approve this place…: the administrator's prompt, always with the password, whose permission rudolfd checks itself for this one
     request (tt/approve, also while "Ask again before system changes" is off); a place rudolfd cannot vouch for has its reason instead;
   - Remove: tt/remove, which needs nothing (it only makes the page stricter).
   Both count when the page loads again (the restart). The list is rudolfd's: nothing of it is kept in the page. A standard account
   sees the list, its buttons greyed. The native Settings draws the same (settings_sec.c ttp_sec).
   Test: iso/qt/shell2/ttplace164_t.js; native: iso/qt/native/settings_t.js TP1-TP5. ===== */
window.__ttplace64=1;
const TTP_TXT='Rudolf OS lets HTML into its own windows only through its checks, and refuses the rest. If part of a window is missing because of that, an administrator can approve the one place below that was refused, until an update puts it right. An approved place is not protected by this check.';
async function ttpState(){if(!RD)return null;try{const j=await rd('tt/places');return Array.isArray(j.refused)&&Array.isArray(j.approved)?j:null}catch(e){return null}}
const ttpWhere=p=>(p.file=='-'?'The desktop':/\.html$/.test(p.file)?"An app's window":p.file)+', line '+p.line+(p.sink&&p.sink!='-'?' ('+p.sink+')':'');
const ttpDay=t=>{const d=new Date(t*1000),z=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate())};
async function ttpApprove(p){if(!isAdmin())return false;
 try{const g=await freshGrant('tt/approve',`Approve one place the page's HTML check refused: ${ttpWhere(p)}. This check no longer protects that place.`);if(g==null)return false;
  if(g)FRESH={n:'tt/approve',g,t:Date.now()};
  await rdPost('tt/approve?id='+encodeURIComponent(p.id));
  notify('Security','The place is approved. It counts once the computer has restarted.',{kind:'info'});
  try{logEvt('sys',`${USER.n} approved one place the page's HTML check refused`)}catch(e){}return true}
 catch(e){notify('Security',e.message||'It could not be approved.',{kind:'error'});return false}}
async function ttpRemove(p){if(!isAdmin())return false;
 try{await rdPost('tt/remove?id='+encodeURIComponent(p.id));
  notify('Security','The approval is removed. The place is refused again once the computer has restarted.',{kind:'info'});
  try{logEvt('sys',`${USER.n} removed the approval of one place of the page's HTML check`)}catch(e){}return true}
 catch(e){notify('Security',e.message||'It could not be removed.',{kind:'error'});return false}}
function ttpRows(c){
 if(!RD)return;
 const box=document.createElement('div');box.className='ttp64';
 const fr=c.querySelector('.fresh64');if(fr&&fr.nextSibling)c.insertBefore(box,fr.nextSibling);else c.appendChild(box);
 const draw=async()=>{const s=await ttpState();if(!s){box.replaceChildren();return}   /* (an older rudolfd: no section) */
  const adm=isAdmin();
  const item=(p,line,b)=>ttUi`<div class='ttpi' style='margin:0 0 10px'><div style='font-size:13px;line-height:15px'>${line}</div><div class='msg ttpc' style='color:#6b7280;font:11px monospace;line-height:14px;min-height:0;word-break:break-all;margin:2px 0 4px'>${p.code||''}</div>${b}</div>`;
  box.innerHTML=ttUi`<h4 class='sh4'>Refused by the page's HTML check</h4><p class='msg' style='margin:2px 0 8px'>${TTP_TXT}</p><div class='ttpr'>${s.refused.length?s.refused.map(p=>item(p,ttpWhere(p),p.can?ttUi`<button class='ttpa'>Approve this place…</button>`:ttUi`<div class='ttpw' style='font-size:13px;line-height:15px'>${p.why||'It cannot be approved.'}</div>`)):ttUi`<div class='ttpn' style='font-size:13px;line-height:15px;margin-bottom:10px'>Nothing was refused since the computer started.</div>`}</div>${s.more>0?ttUi`<div style='font-size:13px;line-height:15px;margin-bottom:10px'>${'and '+s.more+' more'}</div>`:''}${s.approved.length?ttUi`<div class='ttph' style='font-size:13px;line-height:15px;font-weight:600;margin:0 0 6px'>Approved places</div><div class='ttpo'>${s.approved.map(p=>item(p,ttpWhere(p)+': approved by '+p.who+', '+ttpDay(p.when),ttUi`<button class='ttpx'>Remove</button>`))}</div>`:''}`;
  const can=s.refused.filter(p=>p.can);
  box.querySelectorAll('.ttpa').forEach((b,i)=>{b.disabled=!adm;b.onclick=async()=>{b.disabled=true;await ttpApprove(can[i]);draw()}});
  box.querySelectorAll('.ttpx').forEach((b,i)=>{b.disabled=!adm;b.onclick=async()=>{b.disabled=true;await ttpRemove(s.approved[i]);draw()}})};
 draw()}
if(typeof secPanelS=='function'){secPanelS=__after(secPanelS,function(c,W){try{ttpRows(c)}catch(e){console.warn('ttplace64',e)}},"ttplace64.js");}
/* the system report's lines (tm26.js): each approval is also reported, so the place is converted in the next release */
async function ttpReportLines(){const s=await ttpState();if(!s)return[];
 return [...s.refused.map(p=>'refused: '+ttpWhere(p)+': '+p.code),...(s.more>0?['and '+s.more+' more refused']:[]),...s.approved.map(p=>'approved '+ttpDay(p.when)+': '+ttpWhere(p)+': '+p.code)]}
