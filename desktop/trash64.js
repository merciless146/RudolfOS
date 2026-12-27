/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 20, item 5): a Trash for every drive (the page) =====
   rudolfd keeps the Trash other Linux desktops keep (freedesktop.org's: the home's ~/.local/share/Trash, a drive's .Trash-UID) and does
   all of it as the account's own user (rudolfd-trash.inc). The page asks and shows what it answers:
   - Delete on a drive, a share, the Games folder or any other place of This computer (files25.js's rDelete): GET fs/trash says whether
     the selection would go to a Trash. Yes: "Move to the Trash?", then POST fs/trash for each item, and Undo puts them back
     (POST fs/trash-restore). No (a network share, a phone, Guest, a drive this account may not write at its top, a full one): Delete
     is final, said with rudolfd's reason and asked once, then deleted as before (fs/delete). A read-only drive: nothing can be deleted,
     said, nothing asked. An item that could not go after all (another drive mounted inside the folder, the drive filled up meanwhile)
     is asked about once, with the same question, after the others went.
   - The Trash window (trashWin; base_v24.html's trash() opens it) lists C:\'s own items (the page's record, TR, unchanged) and, beside
     them, every Trash rudolfd has for this account (GET fs/trash-list), each under its drive's name; Restore and Delete forever for
     what is selected (Ctrl+A: everything), Empty Trash for all of it (POST fs/trash-empty). What a Linux app deleted from a place File
     Explorer never shows is counted, never named, and emptied with the rest. With nothing on any drive the window is C:\'s as before.
   - The desktop's Trash icon is full while any Trash holds something (trBadge); the list is read again at sign-in, when a drive comes
     or goes, after each change here, and when another page of the native desktop changed it (a BroadcastChannel).
   The web edition has no rudolfd: only C:\'s Trash, as before. ===== */
{const st=document.createElement('style');st.textContent=`.trh{display:flex;gap:8px;align-items:baseline;padding:8px 10px 4px;font-weight:600;border-bottom:1px solid #eef0f3}.trh small{font-weight:400;color:#6b7280}
.trnote{padding:6px 10px;color:#6b7280;font-size:12px;border-bottom:1px solid #eef0f3}html.dark .trh,html.dark .trnote{border-color:rgba(255,255,255,.08)}html.dark .trh small,html.dark .trnote{color:#9ca3af}`;document.head.appendChild(st)}
var TRD={trashes:[],items:[],cut:false,err:'',who:null,labels:{},seq:0};
function trdOn(){return typeof RD!='undefined'&&!!RD&&!!USER}
function trdMine(){return trdOn()&&TRD.who===USER.id}
/* the items in the drives' and the home's Trash (also those never named), and their size */
function trdN(){return trdMine()?TRD.trashes.reduce((a,t)=>a+(+t.items||0)+(+t.other||0),0):0}
function trdBytes(){return trdMine()?TRD.items.reduce((a,x)=>a+(+x.size||0),0):0}
function trAllN(){return(Array.isArray(TR)?TR.length:0)+trdN()}
/* a trash request: {status, j}; never throws */
async function trdReq(p,post){try{const r=await fetch('/api/'+p,{method:post?'POST':'GET',headers:{'X-Rudolf-Token':RD.token}});
  return{status:r.status,j:await r.json().catch(()=>({ok:false,error:'HTTP '+r.status}))}}catch(e){return{status:0,j:{ok:false,error:'Rudolf OS’s system service did not answer. Try again.'}}}}
function trdSay(t){t=String(t||'It could not be done.').trim();t=t[0].toUpperCase()+t.slice(1);return/[.!?]$/.test(t)?t:t+'.'}
/* what is in every Trash rudolfd has for this account, read again */
async function trdLoad(){const n=++TRD.seq;
 if(!trdOn()){Object.assign(TRD,{trashes:[],items:[],cut:false,err:'',who:null});try{trBadge();TRW.forEach(f=>f())}catch(e){}return TRD}
 const who=USER.id,r=await trdReq('fs/trash-list?hid=1');   /* (hid=1: the account's own hidden files named too, not the secret ones: 1.6.5 Part 18, item 1) */
  if(n!=TRD.seq)return TRD;
 if(r.j.ok)Object.assign(TRD,{trashes:Array.isArray(r.j.trashes)?r.j.trashes:[],items:(Array.isArray(r.j.items)?r.j.items:[]).slice().sort((a,b)=>(+b.deleted||0)-(+a.deleted||0)||String(a.path).localeCompare(String(b.path))),cut:!!r.j.truncated,err:'',who});
 else Object.assign(TRD,{err:trdSay(r.j.error),who});
 if(TRD.trashes.some(t=>t.kind!='home'&&!TRD.labels[t.top]))try{const d=await rd('disks');for(const dk of d.disks||[])for(const pt of dk.partitions||[])if(pt.mount)TRD.labels[pt.mount]=pt.label||pt.name}catch(e){}
 if(n==TRD.seq)try{trBadge();TRW.forEach(f=>f())}catch(e){}return TRD}
var TRDB=null;try{if(typeof BroadcastChannel=='function'){TRDB=new BroadcastChannel('rudolf-trash');TRDB.onmessage=()=>{if(trdOn())trdLoad()}}}catch(e){}
/* this page changed a Trash: read again here, and told to the native desktop's other pages */
async function trdChanged(){await trdLoad();try{TRDB&&TRDB.postMessage({t:'changed'})}catch(e){}}
function trdLabel(t){return t.kind=='home'?'Your home folder':TRD.labels[t.top]||String(t.top).split('/').pop()||t.top}
function trdName(x){return String(x.path||x.name).split('/').pop()||x.name}
/* the folder an item was in, in the drive's own words: its name, then the folders */
function trdFrom(x){const t=TRD.trashes.find(t=>t.top==x.trash)||{top:x.trash,kind:'drive'},p=String(x.path||'');
 const rel=p.startsWith(t.top+'/')?p.slice(t.top.length+1):p.replace(/^\//,'');return[trdLabel(t),...rel.split('/').slice(0,-1)].join('\\')}
/* would PATH go to a Trash: {trash:true}, {final:true,why} (asked first), {ro:true,why} (nothing can be deleted), {err} */
async function trdAsk(path){const r=await trdReq('fs/trash?path='+encodeURIComponent(path));
 if(!r.j.ok)return{err:trdSay(r.j.error)};if(r.j.trash)return{trash:true,top:r.j.top};if(!r.j.final)return{final:true,why:'Files on a drive do not go to the Trash.'};   /* (an answer that says neither: a rudolfd without a Trash, as before) */
 const why=trdSay(r.j.why);return/read only: nothing on it can be deleted/.test(why)?{ro:true,why}:{final:true,why}}
/* ITEMS ({name, dir}) of the folder DIR moved to its Trash, one by one: {ents (for Undo), final (no Trash after all), why, bad} */
async function trdPut(dir,items,hid){const o={ents:[],final:[],why:'',bad:[]};
 for(const i of items){const r=await trdReq('fs/trash?path='+encodeURIComponent(dir.replace(/\/$/,'')+'/'+i.name)+(hid?'&hid=1':''),1);
  if(r.j.ok)o.ents.push({trash:r.j.trash,name:r.j.name,path:r.j.path});else if(r.status==409&&r.j.final){o.final.push(i);o.why=o.why||trdSay(r.j.error)}else o.bad.push(i.name+': '+trdSay(r.j.error))}
 if(o.ents.length)trdChanged();return o}
/* one item of the list put back where it was: '' or why not */
async function trdRestore1(x){const r=await trdReq('fs/trash-restore?trash='+encodeURIComponent(x.trash)+'&name='+encodeURIComponent(x.name)+(/\/\./.test(String(x.path||''))?'&hid=1':''),1);if(r.j.ok&&/\/\./.test(String(x.path||'')))hidChanged([]);return r.j.ok?'':trdSay(r.j.error)}
/* Undo of a Move to the Trash: what was put back, and what was not */
async function trdUndo(ents){const bad=[];for(const e of ents){const w=await trdRestore1(e);if(w)bad.push(trdName(e)+': '+w)}await trdChanged();try{xfChanged()}catch(e){}return bad}
/* the Trash window: C:\'s items (TR) and every drive's (TRD); a row's key is c<index> or d<index> */
function trashWin(){const W=win('Trash','🗑️',580,380);let sel=new Set(),msg='';
 W.body.innerHTML=ttUi`<div class='menubar' style='gap:6px'><button class='rs'>Restore</button><button class='df'>Delete forever</button><button class='em'>Empty Trash</button></div><div class='tl' style='flex:1;overflow:auto;min-height:0' tabindex='0'></div><div class='stat sunk st'></div>`;
 const q=s=>W.body.querySelector(s),L=q('.tl'),st=q('.st'),fmt=n=>fmtB(n);
 const DI=()=>trdMine()?TRD.items:[],DT=()=>trdMine()?TRD.trashes.filter(t=>(+t.items||0)+(+t.other||0)>0):[];
 const keys=()=>[...TR.map((_,i)=>'c'+i),...DI().map((_,i)=>'d'+i)];
 function row(k,icon,name,from,size,title){const r=document.createElement('div');r.className='tr-row'+(sel.has(k)?' s':'');r.dataset.k=k;r.innerHTML=ttUi`<span>${icon}</span><b>${name}</b><i>${from}</i><em>${size}</em>`;if(title)r.title=title;
  r.onclick=e=>{if(e.ctrlKey||e.metaKey){sel.has(k)?sel.delete(k):sel.add(k)}else sel=new Set([k]);msg='';draw()};r.ondblclick=()=>{sel=new Set([k]);rest()};L.appendChild(r)}
 function head(t,n){const h=document.createElement('div');h.className='trh';h.innerHTML=ttUi`<span></span><small></small>`;h.firstChild.textContent=t;h.lastChild.textContent=n==1?'1 item':n+' items';L.appendChild(h)}
 function note(t){const d=document.createElement('div');d.className='trnote';d.textContent=t;L.appendChild(d)}
 function draw(){L.replaceChildren();const ks=new Set(keys()),ds=DI(),ts=DT();sel=new Set([...sel].filter(k=>ks.has(k)));
  if(!TR.length&&!ts.length){L.innerHTML=ttUi`<div style='text-align:center;color:#6b7280;padding:40px 10px'><div style='font-size:42px'>🗑️</div>The Trash is empty.</div>`}
  if(TR.length&&ts.length)head(cW('Rudolf OS (C:)','Your home'),TR.length);
  TR.forEach((it,i)=>row('c'+i,isDir(it.v)?'📁':fIcon(it.n,it.v),it.n,pShow(it.from)||'C:',isDir(it.v)&&folderStats(it.v).unread?'…':fmt(trSize(it.v))));   /* (…: a folder not read yet, still being moved there: home56.js) */
  for(const t of ts){head(trdLabel(t),(+t.items||0)+(+t.other||0));
   ds.forEach((x,i)=>{if(x.trash!=t.top)return;const n=trdName(x);row('d'+i,x.dir?'📁':fIcon(n.toUpperCase(),''),n,trdFrom(x),(x.partial?'≥ ':'')+fmt(+x.size||0),'Was '+x.path+(x.deleted?'\nDeleted '+new Date(x.deleted).toLocaleString():''))});
   if(+t.other)note(`And ${t.other==1?'1 item':t.other+' items'} a Linux app deleted from a place File Explorer does not show: Empty Trash deletes ${t.other==1?'it':'them'} too.`)}
  if(trdMine()&&TRD.cut)note('Only the first 5,000 items on the drives are listed.');
  if(trdOn()&&TRD.err)note('The drives’ Trash could not be read: '+TRD.err);
  const n=TR.length+ds.length+ts.reduce((a,t)=>a+(+t.other||0),0);
  st.textContent=msg||(n?n+' item(s)'+(sel.size?' · '+sel.size+' selected':'')+'  ·  Items stay here until you delete them forever.':'Nothing here.')}
 function dlg(html,ok){const o=document.createElement('div');o.className='dlg';o.innerHTML=ttUi`<div>${ttDoc(html)}<div style="text-align:right;margin-top:12px"></div></div>`;const r=o.lastChild.lastChild;[['Cancel'],['Delete',ok,1]].forEach(([t,f,p])=>{const b=document.createElement('button');b.textContent=t;b.style.marginLeft='6px';if(p){b.style.background='var(--ac)';b.style.color='#fff'}b.onclick=()=>{o.remove();f&&f()};r.appendChild(b)});W.body.appendChild(o);r.lastChild.focus()}
 const picked=()=>{const c=[],d=[];for(const k of sel){const i=+k.slice(1);if(k[0]=='c'&&TR[i])c.push(i);else if(k[0]=='d'&&DI()[i])d.push(DI()[i])}return{c,d}};
 const said=(bad,word)=>{msg=bad.length?`Not ${word}: `+bad.join('; '):'';if(bad.length)try{sfx('error')}catch(e){}};
 async function rest(){if(!sel.size){msg='Select something to restore first.';return draw()}const {c,d}=picked();sel=new Set();
  c.sort((a,b)=>b-a).forEach(i=>trRestore(i));const bad=[];for(const x of d){const w=await trdRestore1(x);if(w)bad.push('“'+trdName(x)+'”: '+w)}
  if(d.length){await trdChanged();try{xfChanged()}catch(e){}}said(bad,'restored');if(!bad.length)sfx('notify');draw()}
 async function purge(c,d){c.sort((a,b)=>b-a).forEach(i=>TR.splice(i,1));sel=new Set();if(c.length)trSave();const bad=[];
  for(const x of d){const r=await trdReq('fs/trash-empty?trash='+encodeURIComponent(x.trash)+'&name='+encodeURIComponent(x.name),1);if(!r.j.ok&&r.status!=404)bad.push('“'+trdName(x)+'”: '+trdSay(r.j.error))}
  if(d.length)await trdChanged();said(bad,'deleted');if(!bad.length)sfx(typeof SPRE=='object'&&SPRE.trash?'trash':'notify');draw()}
 async function emptyAll(){const had=trdN()>0;TR.length=0;sel=new Set();trSave();const bad=[];
  if(had){const r=await trdReq('fs/trash-empty',1);if(!r.j.ok)bad.push(trdSay(r.j.error));await trdChanged()}
  msg=bad.length?'Not all deleted: '+bad.join('; '):'';sfx(bad.length?'error':typeof SPRE=='object'&&SPRE.trash?'trash':'notify');draw()}
 q('.rs').onclick=rest;
 q('.df').onclick=()=>{if(!sel.size){msg='Select something first.';return draw()}const {c,d}=picked();dlg(`Permanently delete ${sel.size==1?'this item':sel.size+' items'}?<br><small>This cannot be undone.</small>`,()=>purge(c,d))};
 q('.em').onclick=()=>{const n=trAllN();if(!n){msg='The Trash is already empty.';return draw()}dlg(`Empty the Trash?<br><small>${n} item(s) will be deleted permanently.</small>`,emptyAll)};
 L.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()=='a'){e.preventDefault();sel=new Set(keys());msg='';draw()}else if(e.key=='Delete'&&sel.size){e.preventDefault();q('.df').click()}else if(e.key=='Enter'&&sel.size){e.preventDefault();rest()}});
 TRW.add(draw);const oc=W.onclose;W.onclose=()=>{TRW.delete(draw);oc&&oc()};draw();if(trdOn())trdLoad();return W}
/* read at sign-in, when a drive comes or goes, and when this page is shown again */
(function(){const o=window.__afterLogin;window.__afterLogin=()=>{o&&o();setTimeout(()=>{if(trdOn())trdLoad()},2500)}})();
if(typeof RD!='undefined'&&RD){addEventListener('rudolf-drive',()=>setTimeout(()=>{if(trdOn())trdLoad()},1200))}
