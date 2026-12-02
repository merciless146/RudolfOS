/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 9, item 1; the owner, 2026-12-01: "can this value be changed later?"):
   making Rudolf OS's own partition larger, from Settings › Storage and backup =====
   One row in The Trash's own block, before Backup: "Rudolf OS's partition: X GB" and "Make Rudolf OS larger…", which only
   works where grow.sh's plan can be done. The window shows the plan (its machine lines kept out), a whole number of GB from 1
   to all the free space right after the partition (all of it by default), and why space freed in Windows later cannot be
   used. rudolfd's install/grow-plan (GET; grow.sh plan, writing nothing) and install/grow?size=GB|max (POST, an
   administrator's name and password, always) start the job named "grow", whose messages the window follows; a grow that
   stopped between its steps (exit 8 or 9) is finished at the next start, not a failure. Native Settings opens the same window
   in a page of one action ("storgo grow"), so they look and work the same. */
window.__grow64=1;
/* grow.sh's plan: part N FIRST LAST MIB, after MIB, other FIRST LAST MIB and table H:E are the page's; the rest is the words */
function growParse(t){
 const o={text:String(t||''),part:null,after:0,others:[]};
 String(t||'').split('\n').forEach(l=>{let m;
  if((m=/^part \d+ (\d+) (\d+) (\d+)$/.exec(l)))o.part={first:+m[1],last:+m[2],mib:+m[3]};
  else if((m=/^after (\d+)$/.exec(l)))o.after=+m[1];
  else if(/^other /.test(l))o.others.push(l)});
 return o}
const growWords=t=>String(t||'').split('\n').filter(l=>!/^(part|after|other|table) /.test(l)).join('\n').trim();
/* (only the reason, when the row above already says the size) */
function growWhy(t){const w=growWords(t).split('\n').map(x=>x.trim()).filter(Boolean);return (w.length>1?w.slice(1):w).join('\n')}
/* (grow.sh's gb: whole GB from 10 up, one decimal below it) */
function growGb(mib){const v=mib/1024;return v>=10?Math.round(v)+' GB':v.toFixed(1)+' GB'}
/* a job's messages into PRE until it ends; its status (beside63.js's besideJob) */
function growJob(pre){return new Promise(res=>{pre.style.display='block';const iv=setInterval(async()=>{try{const j=await rd('job');pre.textContent=j.log||'';pre.scrollTop=pre.scrollHeight;if(!j.running&&j.status>=0){clearInterval(iv);res(j)}}catch(e){}},1000)})}
const growLast=l=>{const a=String(l||'').trim().split('\n').map(x=>x.trim()).filter(Boolean);return a.length?a[a.length-1]:'See the messages in Settings.'};
async function growDlg(plan){
 const W=win('Make Rudolf OS larger','💾',600,560),b=W.body;b.style.padding='14px';
 const h=document.createElement('p');h.textContent="Rudolf OS's partition is made larger into the free space right after it, while Rudolf OS runs. Only its own partition is changed.";
 const pre=document.createElement('pre');pre.className='grplan';pre.style.cssText='white-space:pre-wrap;font-size:12px;max-height:260px;overflow:auto;background:var(--bg2,#0001);padding:8px;border-radius:6px';pre.textContent=growWords(plan.text)||'The partition could not be read.';
 const row=document.createElement('div');row.className='r2 grsz';row.style.display='none';
 const lb=document.createElement('label');lb.textContent='Larger by';const sw=document.createElement('div');
 const inp=document.createElement('input');inp.type='number';inp.className='grsize';inp.step='1';inp.style.width='7em';inp.setAttribute('aria-label','Make Rudolf OS larger by, in GB');
 const gb=document.createElement('span');gb.textContent=' GB, from the free space right after it';
 sw.append(inp,gb);row.append(lb,sw);
 const note=document.createElement('div');note.className='msg';note.textContent='Only free space right after Rudolf OS\'s partition can be used. Space freed in Windows later lands before it and cannot be used.';
 const jl=document.createElement('pre');jl.className='grjob';jl.style.cssText='display:none;white-space:pre-wrap;font-size:12px;max-height:200px;overflow:auto';
 const bar=document.createElement('div');bar.style.cssText='display:flex;gap:8px;justify-content:flex-end;margin-top:12px';
 const cancel=document.createElement('button');cancel.textContent='Close';cancel.onclick=()=>W.close();
 const go=document.createElement('button');go.className='grgo pri';go.textContent='Make it larger…';go.disabled=true;bar.append(cancel,go);
 b.append(h,pre,row,note,jl,bar);
 const max=Math.floor((plan.after||0)/1024);
 if(plan.part&&max>=1){row.style.display='';inp.min=1;inp.max=max;inp.value=max;go.disabled=false}
 const done=(j,v)=>{const nb=(plan.part?plan.part.mib:0)+(v>=max?(plan.after||0):v*1024);
  if(j.status==0)notify('Rudolf OS is larger',`Rudolf OS's partition is now ${growGb(nb)}.`,{kind:'info'});
  else if(j.status==8||j.status==9)notify('Rudolf OS is larger at the next start',`The next start finishes it: Rudolf OS's partition will be ${growGb(nb)}.`,{kind:'info'});
  else notify('Rudolf OS was not made larger',growLast(j.log),{kind:'error'});
  growRefresh()};
 go.onclick=()=>{const v=Math.floor(+inp.value);
  if(!(v>=1&&v<=max))return notify('Make Rudolf OS larger',`Choose from 1 to ${max} GB.`,{kind:'error'});
  const size=v>=max?'max':String(v);
  sdlg(W,`Make Rudolf OS larger by ${v} GB?`,'Rudolf OS keeps running; your files are not touched. Keep the computer on power until it finishes.',[['Cancel'],['Make it larger',async()=>{
   const cr=await elevate(`Make Rudolf OS larger by ${v} GB`,{cred:true});if(!cr)return;
   go.disabled=true;inp.disabled=true;
   try{await rd(`install/grow?size=${size}`,{method:'POST',body:JSON.stringify({n:cr.n||'',p:cr.p||''})});
    const j=await growJob(jl);done(j,v)}
   catch(e){notify('Rudolf OS was not made larger',e.message,{kind:'error'});go.disabled=false;inp.disabled=false}},1]])};
 return W}
/* (Native Settings' "storgo grow": the same window, its plan read first) */
async function growOpen(){
 let r=null;try{r=await rd('install/grow-plan')}catch(e){return notify('Make Rudolf OS larger',e.message,{kind:'error'})}
 growDlg(growParse(r&&r.plan||''))}
/* the row on the page, read again after a grow */
async function growPaint(box){
 if(!box||!box.isConnected)return;
 let r=null;try{r=await rd('install/grow-plan')}catch(e){box.innerHTML='';return}
 if(!box||!box.isConnected)return;
 const plan=growParse(r&&r.plan||'');box.innerHTML='';
 if(!plan.part){const m=document.createElement('div');m.className='msg grwhy';m.textContent=growWords(r&&r.plan||'')||'Rudolf OS\'s partition could not be read.';box.appendChild(m);return}
 const row=document.createElement('div');row.className='acr gr64r';
 const t=document.createElement('span');t.textContent=`Rudolf OS's partition: ${growGb(plan.part.mib)}`;
 const go=document.createElement('button');go.className='gr64go';go.textContent='Make Rudolf OS larger…';go.disabled=!r.can;go.onclick=()=>growDlg(plan);
 row.append(t,go);box.appendChild(row);
 if(!r.can){const m=document.createElement('div');m.className='msg grwhy';m.textContent=growWhy(r.plan);box.appendChild(m)}}
async function growRefresh(){const box=document.querySelector('.sc > .gr64');if(box)await growPaint(box)}
/* (Storage and backup: before Backup, after storage56.js's On this computer's disk and The Trash) */
if(typeof storPanel=='function')storPanel=__after(storPanel,function(c){
 if(typeof RD=='undefined'||!RD)return;
 const box=document.createElement('div');box.className='gr64';
 const bk=[...c.querySelectorAll('h4.sh4')].find(h=>/^Backup$/.test(h.textContent));
 if(bk)c.insertBefore(box,bk);else c.appendChild(box);
 growPaint(box)},'grow64.js');
