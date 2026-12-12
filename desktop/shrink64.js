/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 5, item 2; the owner, 2026-12-01: "can this value be changed later?"): making
   Rudolf OS's own partition smaller, from Recovery mode only =====
   ext4 cannot be made smaller while it is mounted, so the running system only asks, and the start-up does it: in Recovery mode
   (rudolfd's boot record says recovery), Settings › Storage and backup gets, under Make Rudolf OS larger…, "Make Rudolf OS
   smaller…". Its window says what its files use and the size it may have (from shrink.sh's plan: at least 16 GB, and what the
   files use plus 2 GB, smaller than it is now), and warns first, in red, to back up: a power cut while it is made smaller can
   lose files. Asked (an administrator's name and password, always; rudolfd's install/shrink?size=GB, refused outside Recovery
   mode), the request waits for the next start, which must be in Recovery mode again: its start-up checks the file system, makes
   it smaller and then the partition's end, and restarts; a normal start drops the request (iso/initramfs/init). A request waiting
   is shown with Cancel the request (install/shrink-cancel, an administrator's). Outside Recovery mode nothing of this is shown: the
   page of every engine is the same there (Recovery mode always runs this Chromium desktop, never Lite or Native), and the result
   reaches System health at the next start (shrink.sh report). */
window.__shrink64=1;
/* shrink.sh's plan: part N FIRST LAST MIB, used MIB, min GB, max GB, recovery 0|1, pending GB and result WORDS are the page's */
function shrinkParse(t){
 const o={text:String(t||''),part:null,used:0,min:0,max:0,recovery:false,pending:0,result:''};
 String(t||'').split('\n').forEach(l=>{let m;
  if((m=/^part \d+ (\d+) (\d+) (\d+)$/.exec(l)))o.part={first:+m[1],last:+m[2],mib:+m[3]};
  else if((m=/^used (\d+)$/.exec(l)))o.used=+m[1];
  else if((m=/^min (\d+)$/.exec(l)))o.min=+m[1];
  else if((m=/^max (\d+)$/.exec(l)))o.max=+m[1];
  else if((m=/^recovery ([01])$/.exec(l)))o.recovery=m[1]=='1';
  else if((m=/^pending (\d+)$/.exec(l)))o.pending=+m[1];
  else if((m=/^result (.*)$/.exec(l)))o.result=m[1]});
 return o}
const shrinkWords=t=>String(t||'').split('\n').filter(l=>!/^(part|used|min|max|recovery|pending|result) /.test(l)).join('\n').trim();
const SHRINK_WARN="Back up your files first. Rudolf OS's partition is made smaller at the next start, before Recovery mode's desktop starts: its files are moved inside it, which can take a long time, and if the power is cut while it runs, files can be lost. Keep the computer on power.";
async function shrinkDlg(plan){
 const W=win('Make Rudolf OS smaller','💾',600,600),b=W.body;b.style.padding='14px';
 const warn=document.createElement('div');warn.className='msg shwarn';warn.setAttribute('role','alert');warn.style.cssText='color:#dc2626;font-weight:600;margin-bottom:8px';warn.textContent=SHRINK_WARN;
 const pre=document.createElement('pre');pre.className='shplan';pre.style.cssText='white-space:pre-wrap;font-size:12px;max-height:220px;overflow:auto;background:var(--bg2,#0001);padding:8px;border-radius:6px';pre.textContent=shrinkWords(plan.text)||'The partition could not be read.';
 const row=document.createElement('div');row.className='r2 shsz';
 const lb=document.createElement('label');lb.textContent='New size';const sw=document.createElement('div');
 const inp=document.createElement('input');inp.type='number';inp.className='shsize';inp.step='1';inp.style.width='7em';inp.setAttribute('aria-label',"Rudolf OS's partition's new size, in GB");
 inp.min=plan.min;inp.max=plan.max;inp.value=plan.max;
 const gb=document.createElement('span');gb.textContent=` GB (from ${plan.min} to ${plan.max} GB)`;
 sw.append(inp,gb);row.append(lb,sw);
 const note=document.createElement('div');note.className='msg';note.textContent="Only Rudolf OS's own partition is changed. The space freed lands right after it; Windows' Extend Volume can use it only when nothing lies between.";
 const res=document.createElement('div');res.className='msg shres';
 const bar=document.createElement('div');bar.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:12px';
 const cancel=document.createElement('button');cancel.textContent='Close';cancel.onclick=()=>W.close();
 const go=document.createElement('button');go.className='shgo pri';go.textContent='Make it smaller at the next start…';bar.append(cancel,go);
 b.append(warn,pre,row,note,res,bar);
 go.onclick=()=>{const v=Math.floor(+inp.value);
  if(!(v>=plan.min&&v<=plan.max))return notify('Make Rudolf OS smaller',`Choose from ${plan.min} to ${plan.max} GB.`,{kind:'error'});
  sdlg(W,`Make Rudolf OS's partition ${v} GB at the next start?`,SHRINK_WARN+' Then restart, and choose Recovery mode in the start-up menu again: a normal start drops the request.',[['Cancel'],['I have a backup: ask for it',async()=>{
   const cr=await elevate(`Make Rudolf OS smaller (${v} GB)`,{cred:true});if(!cr)return;
   go.disabled=true;inp.disabled=true;const body={n:cr.n||'',p:cr.p||''};
   try{const j=await rd(`install/shrink?size=${v}`,{method:'POST',body:JSON.stringify(body)});body.p='';
    const w=shrinkWords(j&&j.words||'').split('\n').filter(x=>!/^asked /.test(x)).join('\n');
    res.textContent=w;
    if(j&&j.ok){notify('Rudolf OS is made smaller at the next start',`Restart, and choose Recovery mode in the start-up menu: Rudolf OS's partition is then made ${v} GB before its desktop starts.`,{kind:'info'});go.textContent='Asked';shrinkRefresh()}
    else{notify('Rudolf OS will not be made smaller',w.split('\n').pop()||'See Settings.',{kind:'error'});go.disabled=false;inp.disabled=false}}
   catch(e){body.p='';notify('Rudolf OS will not be made smaller',e.message,{kind:'error'});go.disabled=false;inp.disabled=false}},1]])};
 return W}
async function shrinkCancel(){
 const cr=await elevate('Cancel making Rudolf OS smaller',{cred:true});if(!cr)return;
 const body={n:cr.n||'',p:cr.p||''};
 try{const j=await rd('install/shrink-cancel',{method:'POST',body:JSON.stringify(body)});body.p='';
  notify(j&&j.ok?'Rudolf OS will not be made smaller':'The request was not cancelled',shrinkWords(j&&j.words||'').split('\n').filter(x=>x!='cancelled').join(' ')||'',{kind:j&&j.ok?'info':'error'});shrinkRefresh()}
 catch(e){body.p='';notify('The request was not cancelled',e.message,{kind:'error'})}}
/* the row on the page: Recovery mode only */
async function shrinkPaint(box){
 if(!box||!box.isConnected)return;
 let r=null;try{r=await rd('install/shrink-plan')}catch(e){box.replaceChildren();return}
 if(!box||!box.isConnected)return;box.replaceChildren();
 if(!r||!r.recovery)return;
 const plan=shrinkParse(r.plan||'');
 if(!plan.part)return;
 const row=document.createElement('div');row.className='acr sh64r';
 const t=document.createElement('span');t.textContent=`Its files use ${growGb(plan.used)}`;
 const go=document.createElement('button');go.className='sh64go';go.textContent='Make Rudolf OS smaller…';go.disabled=!r.can||!!plan.pending;go.onclick=()=>shrinkDlg(plan);
 row.append(t,go);box.appendChild(row);
 if(plan.pending){const m=document.createElement('div');m.className='acr sh64p';const s=document.createElement('span');s.textContent=`To be made ${plan.pending} GB at the next start, in Recovery mode.`;
  const c=document.createElement('button');c.className='sh64c';c.textContent='Cancel the request…';c.onclick=()=>shrinkCancel();m.append(s,c);box.appendChild(m)}
 else if(!r.can){const m=document.createElement('div');m.className='msg shwhy';const w=shrinkWords(r.plan).split('\n').map(x=>x.trim()).filter(Boolean);m.textContent=w.length?w[w.length-1]:'';box.appendChild(m)}}
async function shrinkRefresh(){const box=document.querySelector('.sc > .sh64');if(box)await shrinkPaint(box)}
/* (Storage and backup: right after grow64.js's row, in Recovery mode only) */
if(typeof storPanel=='function')storPanel=__after(storPanel,function(c){
 if(typeof RD=='undefined'||!RD||!(window.RUDOLFD&&RUDOLFD.recovery))return;
 const box=document.createElement('div');box.className='sh64';
 const g=c.querySelector(':scope > .gr64'),bk=[...c.querySelectorAll('h4.sh4')].find(h=>/^Backup$/.test(h.textContent));
 if(g)g.after(box);else if(bk)c.insertBefore(box,bk);else c.appendChild(box);
 shrinkPaint(box)},'shrink64.js');
