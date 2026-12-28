/* 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 13): the archive window's small things. Archive
   Manager listed an archive as flat paths ("sub/two.txt"), in the archive's own order, with no sort, no filter, no Select all, no
   count of what is ticked; the page's window had Extract selected and Preview on with nothing ticked, Add took one file, New archive
   one file, nothing could be taken out of an archive, and neither window said how big the archive is packed and unpacked.
   Now both windows (the page's: apps25a.js archiveApp; the disk's: dlzip61.js dlZipWin) draw the same list here:
   - folders as a tree (▾ / ▸ fold them; a folder the archive only implies, "sub/" of "sub/two.txt", is drawn too), folders first;
   - sorted by Name or Size (a click on the column's heading, again for the other way), and a filter on the names;
   - Select all and Select none (of what the filter shows), a folder's tick ticking what is in it, and the ticked count and size;
   - Enter in the list extracts what is ticked; a double-click on a file previews it (on a folder: folds it).
   In the page's window: Add files… takes several files and folders at once (File Explorer's chooser), Remove takes the ticked files out
   of the ZIP after asking, New archive from files… takes several; both windows' titles say the packed and unpacked totals.
   Names in an archive are untrusted text: a name is only ever drawn with textContent (arcShown, arcone165.js), kept in data- attributes
   (set as attributes, never as markup), and a name the window cannot send is given no tick. Nothing here writes a file but Add and
   Remove, which write the ZIP that is open, in the page, as Add did (vfsWrite), after asking for any name already there and for Remove. */
window.__arctree165=1;
const ARCT_CAP=3000;   /* (rows drawn at most; an archive on the disk lists up to 20,000 entries: fold or filter to see the rest) */
/* the list: items are the archive's entries ({name, size, dir, csize}); o.ck the class of a file's tick; o.packed a Packed column;
   o.can(item) false: no tick (a name that cannot be sent). Gives {ticked(), redraw(), onChange, onEnter, onOpen} */
function arcTree(W,box,items,o){o=o||{};const T={onChange:o.onChange||null,onEnter:o.onEnter||null,onOpen:o.onOpen||null};
 const can=x=>!o.can||o.can(x);
 /* the tree: a folder {dir, path, name, i (its entry, or -1 when only implied), kids: Map}; a file {path, name, i, size, csize} */
 const root={dir:true,path:'',name:'',i:-1,kids:new Map(),size:0};
 const folder=(d,nm)=>{const k='d:'+nm;let f=d.kids.get(k);if(!f){f={dir:true,path:(d.path?d.path+'/':'')+nm,name:nm,i:-1,kids:new Map(),size:0,up:d};d.kids.set(k,f)}return f};
 items.forEach((x,i)=>{if(!x)return;const ps=String(x.name).split('/').filter(Boolean);if(!ps.length)return;let d=root;
  for(const p of ps.slice(0,-1))d=folder(d,p);
  if(x.dir){const f=folder(d,ps.at(-1));f.i=i;return}
  d.kids.set('f:'+ps.at(-1)+'\0'+i,{dir:false,path:ps.join('/'),name:ps.at(-1),i,size:+x.size||0,csize:+x.csize||0,up:d,x})});
 const files=[];(function sum(d){let s=0;for(const k of d.kids.values()){if(k.dir)s+=sum(k);else{s+=k.size;files.push(k)}}d.size=s;return s})(root);
 const under=d=>{const r=[];(function w(n){for(const k of n.kids.values())k.dir?w(k):r.push(k)})(d);return r};
 const tickable=f=>can(f.x);
 const S={open:new Set(),on:new Set(),sort:'name',rev:false,filt:''};
 /* folders open when every row can be drawn; a bigger archive opens folded, one level */
 if(items.length<=ARCT_CAP)(function op(d){for(const k of d.kids.values())if(k.dir){S.open.add(k.path);op(k)}})(root);
 box.replaceChildren();
 const bar=document.createElement('div');bar.className='arctb';bar.style.cssText='display:flex;gap:4px;flex-wrap:wrap;align-items:center;padding:4px 6px;border-bottom:1px solid var(--bd);position:sticky;top:0;z-index:1;background:var(--wbg,#fff)';
 bar.innerHTML=ttUi`<input class='arctf' type='search' placeholder='Filter the names' aria-label='Filter the names' style='flex:0 1 200px;min-width:90px'><button class='arcsa'>Select all</button><button class='arcsn'>Select none</button><span class='arctn' style='margin-left:auto;align-self:center;white-space:nowrap'></span>`;
 const wrap=document.createElement('div');wrap.className='arctw';wrap.tabIndex=-1;
 box.append(bar,wrap);
 const fi=bar.querySelector('.arctf'),cnt=bar.querySelector('.arctn');
 const cmp=(a,b)=>{if(a.dir!=b.dir)return a.dir?-1:1;let c=S.sort=='size'?a.size-b.size:0;
  if(!c)c=a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'})||(a.name<b.name?-1:a.name>b.name?1:0)||(a.i-b.i);return S.rev?-c:c};
 /* what the filter keeps: a file whose name holds it, a folder whose name holds it or that holds such a file */
 const keep=new Map();
 const match=n=>{if(!S.filt)return true;if(keep.has(n))return keep.get(n);let r=n.name.toLowerCase().includes(S.filt);
  if(n.dir&&!r)for(const k of n.kids.values())if(match(k)){r=true;break}
  keep.set(n,r);return r};
 /* the ticks drawn read back first (a tick set without its change event counts too), then the folders' state from them */
 function pull(){
  wrap.querySelectorAll('tbody tr[data-f]').forEach(r=>{const c=r.querySelector('input[type=checkbox]');if(!c)return;const f=FBY.get(r);if(!f)return;c.checked?S.on.add(f):S.on.delete(f)});
  wrap.querySelectorAll('tbody tr[data-d]').forEach(r=>{const c=r.querySelector('input.arcfk'),d=DBY.get(r);if(c&&d&&c.checked&&!c.indeterminate)under(d).filter(tickable).forEach(f=>S.on.add(f))})}
 function marks(){wrap.querySelectorAll('tbody tr[data-f]').forEach(r=>{const c=r.querySelector('input[type=checkbox]'),f=FBY.get(r);if(c&&f)c.checked=S.on.has(f)});
  wrap.querySelectorAll('tbody tr[data-d]').forEach(r=>{const c=r.querySelector('input.arcfk'),d=DBY.get(r);if(!c||!d)return;const u=under(d).filter(tickable),k=u.filter(f=>S.on.has(f)).length;
   c.checked=!!u.length&&k==u.length;c.indeterminate=k>0&&k<u.length;c.disabled=!u.length});
  const t=[...S.on],sz=t.reduce((s,f)=>s+f.size,0),all=files.filter(tickable).length;
  cnt.textContent=t.length?`${t.length.toLocaleString()} of ${all.toLocaleString()} file(s) ticked · ${fmtB(sz)}`:`${all.toLocaleString()} file(s) · none ticked`}
 let FBY=new Map(),DBY=new Map();
 function draw(){pull();keep.clear();FBY=new Map();DBY=new Map();
  const t=document.createElement('table'),ar=k=>S.sort==k?(S.rev?' ▼':' ▲'):'';
  if(o.packed)t.innerHTML=ttUi`<thead><tr><th></th><th class='arcsn-h' role='button' tabindex='0'>Name</th><th class='arcss-h' role='button' tabindex='0' style="text-align:right">Size</th><th style="text-align:right">Packed</th></tr></thead><tbody></tbody>`;
  else t.innerHTML=ttUi`<thead><tr><th></th><th class='arcsn-h' role='button' tabindex='0'>Name</th><th class='arcss-h' role='button' tabindex='0' style="text-align:right">Size</th></tr></thead><tbody></tbody>`;
  t.querySelector('.arcsn-h').textContent='Name'+ar('name');t.querySelector('.arcss-h').textContent='Size'+ar('size');
  t.querySelector('.arcsn-h').setAttribute('aria-sort',S.sort=='name'?(S.rev?'descending':'ascending'):'none');
  t.querySelector('.arcss-h').setAttribute('aria-sort',S.sort=='size'?(S.rev?'descending':'ascending'):'none');
  const tb=t.querySelector('tbody');let n=0,left=0;
  const row=(k,depth)=>{if(n>=ARCT_CAP){left++;return}n++;const r=tb.insertRow(),c0=r.insertCell(),c1=r.insertCell(),c2=r.insertCell();c2.style.textAlign='right';
   r.dataset.path=arcShown(k.path);if(k.i>=0)r.dataset.i=k.i;c1.style.paddingLeft=(4+depth*16)+'px';
   if(k.dir){r.dataset.d='1';r.dataset.dir='1';DBY.set(r,k);const open=S.filt?true:S.open.has(k.path);
    const tg=document.createElement('span');tg.className='arctg';tg.setAttribute('role','button');tg.setAttribute('aria-expanded',String(open));tg.setAttribute('aria-label',(open?'Fold ':'Open ')+arcShown(k.name));
    tg.textContent=open?'▾ ':'▸ ';tg.style.cursor='pointer';tg.onclick=e=>{e.stopPropagation();fold(k)};
    const nm=document.createElement('span');nm.textContent='📁 '+arcShown(k.name);c1.append(tg,nm);
    const ck=document.createElement('input');ck.type='checkbox';ck.className='arcfk';ck.setAttribute('aria-label','Select everything in '+arcShown(k.path));c0.appendChild(ck);
    r.ondblclick=e=>{if(e.target==ck)return;fold(k)}}
   else{r.dataset.f='1';FBY.set(r,k);c1.textContent='📄 '+arcShown(k.name);c2.textContent=fmtB(k.size);
    if(tickable(k)){const ck=document.createElement('input');ck.type='checkbox';ck.className=o.ck||'arck';ck.dataset.i=k.i;ck.setAttribute('aria-label','Select '+arcShown(k.x.name));c0.appendChild(ck)}
    r.ondblclick=e=>{if(e.target.tagName=='INPUT')return;T.onOpen&&T.onOpen(k.x,k.i)}}
   if(o.packed){const c3=r.insertCell();c3.style.textAlign='right';c3.textContent=k.csize?fmtB(k.csize):''}};
  (function walk(d,depth){for(const k of [...d.kids.values()].filter(match).sort(cmp)){row(k,depth);if(k.dir&&(S.filt||S.open.has(k.path)))walk(k,depth+1)}})(root,0);
  if(left){const r=tb.insertRow(),c=r.insertCell();c.colSpan=o.packed?4:3;c.className='arctmore';c.style.color='#6b7280';
   c.textContent=`${left.toLocaleString()} more not drawn: fold folders or filter the names to see them.`}
  if(S.filt&&!n){const r=tb.insertRow(),c=r.insertCell();c.colSpan=o.packed?4:3;c.className='arctnone';c.style.color='#6b7280';c.textContent='No name holds “'+S.filt+'”.'}
  wrap.replaceChildren(t);
  const sortBy=k=>{if(S.sort==k)S.rev=!S.rev;else{S.sort=k;S.rev=false}draw()};
  t.querySelector('.arcsn-h').onclick=()=>sortBy('name');t.querySelector('.arcss-h').onclick=()=>sortBy('size');
  t.querySelectorAll('thead [role=button]').forEach(h=>h.onkeydown=e=>{if(e.key=='Enter'||e.key==' '){e.preventDefault();e.stopPropagation();h.click()}});
  marks()}
 function fold(d){pull();S.open.has(d.path)?S.open.delete(d.path):S.open.add(d.path);if(!S.filt)draw()}
 wrap.addEventListener('change',e=>{const c=e.target;if(!c||c.type!='checkbox')return;const r=c.closest('tr');
  if(c.classList.contains('arcfk')){const d=DBY.get(r);if(d)under(d).filter(tickable).forEach(f=>c.checked?S.on.add(f):S.on.delete(f))}
  else{const f=FBY.get(r);if(f)c.checked?S.on.add(f):S.on.delete(f)}
  marks();T.onChange&&T.onChange()});
 /* the files the filter shows, ticked or not */
 const shown=()=>files.filter(f=>tickable(f)&&(!S.filt||f.name.toLowerCase().includes(S.filt)));
 bar.querySelector('.arcsa').onclick=()=>{pull();shown().forEach(f=>S.on.add(f));marks();T.onChange&&T.onChange()};
 bar.querySelector('.arcsn').onclick=()=>{pull();(S.filt?shown():[...S.on]).forEach(f=>S.on.delete(f));wrap.querySelectorAll('tbody input[type=checkbox]').forEach(c=>{if(!S.filt)c.checked=false});marks();T.onChange&&T.onChange()};
 fi.oninput=()=>{const v=fi.value.trim().toLowerCase();if(v==S.filt)return;S.filt=v;draw()};
 fi.onkeydown=e=>{if(e.key=='Escape'&&fi.value){e.stopPropagation();fi.value='';fi.oninput()}};
 /* Enter in the list (not in the filter, not on a button or a heading): extract what is ticked */
 wrap.addEventListener('keydown',e=>{if(e.key!='Enter'||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey)return;const t=e.target;if(t&&(t.tagName=='BUTTON'||t.getAttribute&&t.getAttribute('role')=='button'))return;
  e.preventDefault();e.stopPropagation();pull();T.onEnter&&T.onEnter()});
 /* the files ticked (their entries, in the archive's own order) and their indexes */
 T.ticked=()=>{pull();return files.filter(f=>S.on.has(f)).sort((a,b)=>a.i-b.i).map(f=>f.x)};
 T.tickedIdx=()=>{pull();return files.filter(f=>S.on.has(f)).sort((a,b)=>a.i-b.i).map(f=>f.i)};
 /* the entries Remove takes: the files ticked, and the folders (their entries) all of whose files are ticked. Never an empty folder, nor one with
    an empty folder in it: nobody ticked that (it has no tick), and a folder taken out of a ZIP takes what is in it along */
 const hollow=d=>[...d.kids.values()].some(k=>k.dir&&(!under(k).length||hollow(k)));
 T.removing=()=>{pull();const out=new Set(files.filter(f=>S.on.has(f)).map(f=>f.i));
  (function w(d){for(const k of d.kids.values())if(k.dir){w(k);const u=under(k);if(k.i>=0&&u.length&&!hollow(k)&&u.every(f=>S.on.has(f)))out.add(k.i)}})(root);return [...out].sort((a,b)=>a-b)};
 T.files=files.length;T.bytes=root.size;T.redraw=draw;
 draw();return T}
/* the totals in the window's title: "Archive Manager - NAME (1.2 MB packed, 4.5 MB unpacked)" */
function arcTitle(W,name,packed,unpacked){W.setTitle('Archive Manager - '+name+(packed>0||unpacked>0?` (${packed>0?fmtB(packed)+' packed, ':''}${fmtB(unpacked||0)} unpacked)`:''))}
/* several files and folders chosen at once (File Explorer's chooser; the page's one-file chooser where that is not there) */
async function arcPickMany(title){if(typeof explorerPick=='function'){const r=await explorerPick({mode:'open',multiple:true,title,who:'Archive Manager'});return r&&r.length?r:null}
 const p=await pickVfsFile(title);return p?[p]:null}
/* Add files…: several files and folders into the ZIP open in the page (zip, at cur). A name already there (or differing only in case) is
   asked about once for all: Replace, Keep both (C:'s free name) or Cancel, which adds nothing; the old files go only once the new ones are
   known to fit (track A2 item 4). Says what it did with say(text); answers true when the ZIP was written. */
async function arcZipAdd(zip,cur,paths,entries,say){
 if(typeof hdAll=='function')for(const p of paths)if(!await hdAll(p)){say('Not added: '+p.at(-1)+' could not be read from the disk.');return false}
 const add=[],seenDir=[];const walk=(p,v,pre)=>{if(isDir(v)){seenDir.push(pre+p.at(-1)+'/');for(const k in v)walk([...p,k],v[k],pre+p.at(-1)+'/')}else add.push({zp:pre+p.at(-1),name:p.at(-1),v,size:zipSizeOf(v)})};
 for(const p of paths){const v=node(p);if(v===undefined)continue;walk(p,v,'')}
 if(!add.length&&!seenDir.length){say('Nothing was added.');return false}
 const have=Object.keys(zip.files).filter(k=>!zip.files[k].dir),up=new Map(have.map(k=>[k.toUpperCase(),k]));
 const tw=add.filter(f=>up.has(f.zp.toUpperCase()));let rm=[];
 if(tw.length){const msg=tw.length==1?`${cur.at(-1)} already holds a file named ${up.get(tw[0].zp.toUpperCase())}. What should happen to it?`:`${cur.at(-1)} already holds ${tw.length} of these names. What should happen to them?`;
  const a=await dlzAsk(tw.length,{vfs:cur},msg);if(!a){say('Nothing was added.');return false}
  if(a=='replace')rm=tw.map(f=>up.get(f.zp.toUpperCase()));
  else{const taken=Object.fromEntries([...up.keys()].map(k=>[k,1]));add.forEach(f=>{taken[f.zp.toUpperCase()]=1});
   for(const f of tw){const i=f.zp.lastIndexOf('/'),dir=i>=0?f.zp.slice(0,i+1):'',fr=uniq(Object.fromEntries(Object.keys(taken).filter(k=>k.startsWith(dir.toUpperCase())&&!k.slice(dir.length).includes('/')).map(k=>[k.slice(dir.length),1])),f.zp.slice(dir.length).toUpperCase());
    f.zp=dir+fr;taken[f.zp.toUpperCase()]=1}}}
 const sz=add.reduce((s,f)=>s+f.size,0)+entries.reduce((t,e)=>t+(e.size||0),0);
 if(sz>ZIP_PAGE_MAX){say('Not added: '+zipTooBig(add.map(f=>({name:f.name,size:f.size})),sz).message);return false}
 const slow=add.filter(f=>zipIsRef(f.v)||zipIsStub(f.v)),j=slow.length&&typeof xfJob=='function'?xfJob('zip',add.length):null;
 say(add.length==1?'Adding '+add[0].name+'…':`Adding ${add.length.toLocaleString()} files…`);
 /* (read every file first: one that cannot be read leaves the ZIP as it was) */
 const got=[];
 try{if(j){j.N=add.length;j.total=slow.reduce((s,f)=>s+f.size,0)}
  for(let i=0;i<add.length;i++){const f=add[i];if(j){if(j.cancel)throw zipStopped();j.set(f.name,i)}got.push([f.zp,await zipBytesOf(f.v,f.name,j)])}
  if(j&&j.cancel)throw zipStopped();
  rm.forEach(k=>zip.remove(k));seenDir.forEach(d=>zip.folder(d.replace(/\/$/,'')));got.forEach(([k,b])=>zip.file(k,b));
  const b=await zip.generateAsync({type:'blob',compression:'DEFLATE'});if(j)j.finish(true);
  vfsWrite(cur,await blobToDataURL(new Blob([b],{type:'application/zip'})));return true}
 catch(e){if(j)j.finish(false,e.stopped?'Stopped: nothing was added':'Not added',e.stopped?null:[e.message]);say(e.stopped?'Stopped: nothing was added.':'Not added: '+e.message);return false}}
/* Remove: the entries chosen taken out of the ZIP open in the page, after asking (they are not kept anywhere else) */
function arcAskRemove(name,n){return new Promise(res=>{const W=win('Remove from the archive','📦',470,190);let done=false;
 W.body.innerHTML=ttUi`<p class='msg'></p><div style='display:flex;gap:6px;justify-content:flex-end'><button class='arcrmy pri'>Remove</button><button class='arcrmn'>Cancel</button></div>`;
 W.body.querySelector('.msg').textContent=`Take ${n==1?'this file':n.toLocaleString()+' files'} out of ${name}? ${n==1?'It is':'They are'} not kept anywhere else: extract ${n==1?'it':'them'} first to keep ${n==1?'it':'them'}.`;
 const fin=v=>{if(done)return;done=true;W.onclose=null;try{W.close()}catch(e){}res(v)};
 W.body.querySelector('.arcrmy').onclick=()=>fin(true);W.body.querySelector('.arcrmn').onclick=()=>fin(false);W.onclose=()=>{if(!done){done=true;res(false)}};
 setTimeout(()=>{try{W.body.querySelector('.arcrmn').focus()}catch(e){}},0)})}
async function arcZipRemove(zip,cur,names,say){if(!names.length){say('Tick the files to remove.');return false}
 const nf=names.filter(k=>zip.files[k]&&!zip.files[k].dir).length||names.length;
 if(!await arcAskRemove(cur.at(-1),nf)){say('Nothing was removed.');return false}
 try{names.forEach(k=>{if(zip.files[k])zip.remove(k)});const b=await zip.generateAsync({type:'blob',compression:'DEFLATE'});
  vfsWrite(cur,await blobToDataURL(new Blob([b],{type:'application/zip'})));return true}
 catch(e){say('Not removed: '+(e&&e.message||'the archive could not be written.'));return false}}
