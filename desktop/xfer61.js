/* ===== Rudolf OS 1.6.1 (the owner, 2026-11-20, with a photo of two File Explorer windows side by side: Downloads and the
   Games (Emu library) drive): "Users should be able to move files by click-dragging items from one file explorer window to a
   different window showing a different location within it. They should also be able to use the mouse to click-drag a
   selection box over items ... A pop-up window should appear that shows file transfer progress." (docs/plan-1.6.1.md Part 22)
   - xfRun: every transfer between C: (the account's files) and rudolfd's places (a drive, the Games folder, a folder of this
     computer), and between two of those. A move across stores is a copy that is checked (sizes; and SHA-256 where rudolfd
     has it: fs/hash, home/hash), then the originals are removed only once everything arrived; a move that is cancelled or
     fails leaves the originals untouched (what was copied of it is removed again) and says what was and was not moved.
     It keeps remoteImport's limits for what C: takes in (5,000 files, the storage left, files over 256 MB left out, the
     antivirus and the file-type rules) and the drives' (a read-only folder takes nothing, its files are copied, not moved).
   - xfJob: the progress window ("Moving 3 items", the file, n of N, bytes, a bar, the time left, Cancel): across stores at
     once, within C: only when it takes more than half a second; it closes itself a moment after a success and stays with
     the details after a failure. Each transfer has its own.
   - xfMarquee: the selection box over a file list, with the mouse (touch and keys unchanged).
   - On the native desktop each window is a page of its own (oneapp59.js): the clipboard (Cut, Copy) is kept where the other
     windows read it, and a page that changed a drive's folder tells the others, which draw it again. ===== */
const XF_PIECE=8*1048576,XF_C_MAX=256*1048576,XF_C_FILES=5000;
const xfB=b=>typeof fmtB=='function'?fmtB(b):b+' B';
const xfLeft=s=>s<60?'About '+Math.max(1,Math.round(s))+' s left':s<3600?'About '+Math.round(s/60)+' min left':'About '+(s/3600).toFixed(1)+' hours left';
/* ---------- the progress window ---------- */
function xfJob(kind,n,opt){opt=opt||{};const j={kind,n,cancel:false,end:false,i:0,N:0,bytes:0,total:0,name:'',t0:Date.now(),W:null,ac:new AbortController(),onCancel:null};
 const word=kind=='move'?'Moving':kind=='delete'?'Deleting':kind=='zip'?'Compressing':'Copying';   /* (zip: files25.js vfsToZip, track A2 item 1) */
 j.title=`${word} ${n} item${n==1?'':'s'}`;j.draw=()=>{};xpJob(j).pausable=kind=='copy'||kind=='move';   /* (1.6.5 Part 18, item 8: Pause, xpause165.js) */
 j.show=()=>{if(j.W||typeof win!='function')return;const W=j.W=win(j.title,'📦',400,236);W.app='xfer';W.xfer=j;
  /* at the bottom right of the screen (the desktop, or this window's page on the native desktop), several stacked upwards */
  /* (1.6.4 Part 20, item 11, the HP desktop's report of 2026-12-19: on the native desktop #desk is the screen's size, not this window's
     page, so the window was put outside the page and never seen: a folder dragged from a share that could not be copied "did nothing".
     There it is this page's own corner) */
  try{const zf=parseFloat(document.documentElement.style.zoom)||1,dk=typeof ONEAPP!='undefined'&&ONEAPP?null:document.getElementById('desk'),bw=(dk&&dk.clientWidth)||innerWidth/zf,bh=(dk&&dk.clientHeight)||innerHeight/zf,
   k=wins.filter(o=>o.xfer&&o!==W&&o.el.isConnected).length;W.el.style.left=Math.max(0,bw-412)+'px';W.el.style.top=Math.max(0,bh-248-k*244)+'px'}catch(e){}
  W.body.classList.add('xfw');W.body.style.cssText='padding:12px 14px;font-size:13px;display:flex;flex-direction:column;gap:5px;background:var(--wbg,#fff)';
  W.body.innerHTML=ttUi`<b class='xft' role='status' aria-live='polite'></b><div class='xfr' style='color:#6b7280;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'></div><div class='xfn' style='white-space:nowrap;overflow:hidden;text-overflow:ellipsis'></div><progress class='xfbar' max='1000' value='0' style='width:100%'></progress><div style='display:flex;gap:8px'><span class='xfc'></span><span class='xfb' style='flex:1;text-align:center'></span><span class='xfe'></span></div><div class='xfh' hidden></div><pre class='xfd' hidden style='margin:0;max-height:90px;overflow:auto;white-space:pre-wrap;font:11px monospace'></pre><div style='text-align:right;margin-top:auto;display:flex;gap:8px;justify-content:flex-end'><button class='xfp' hidden></button><button class='xfx'>Cancel</button></div>`;
  W.body.querySelector('.xft').textContent=j.title;W.body.querySelector('.xfr').textContent=opt.route||'';
  W.body.querySelector('.xfp').onclick=()=>j.pause(!j.paused);
  W.body.querySelector('.xfx').onclick=()=>{if(j.end)return W.close();j.cancel=true;try{j.ac.abort()}catch(e){}W.body.querySelector('.xfx').disabled=true;W.body.querySelector('.xfn').textContent='Stopping…';j.onCancel&&j.onCancel()};
  W.onclose=()=>{clearInterval(j.ti);if(!j.end){j.cancel=true;try{j.ac.abort()}catch(e){}}};j.ti=setInterval(()=>{if(j.end||!W.el.isConnected)clearInterval(j.ti);else j.draw()},500);j.draw()};
 let dt=0;j.draw=()=>{const W=j.W;if(!W||!W.el.isConnected)return;const q=s=>W.body.querySelector(s);
  /* (1.6.4 Part 20, item 12: the HP desktop's report of 2026-12-19, a folder from a network share copied "a long time with no progress bar or
     indication that it's being copied") while a folder is still being counted -- one request that can take a while on a share -- the seconds
     go by, so the window is seen to be working before the first file */
  const el0=(Date.now()-j.t0)/1000;
  if(!j.end){q('.xfn').textContent=j.cancel?'Stopping…':j.name;q('.xfc').textContent=j.N?`${Math.min(j.i+1,j.N).toLocaleString()} of ${j.N.toLocaleString()}`:'Counting…'+(el0>=2?' '+Math.floor(el0)+' s':'');
   q('.xfb').textContent=j.total?`${xfB(j.bytes)} of ${xfB(j.total)}`:'';q('.xfbar').value=j.total?Math.round(j.bytes/j.total*1000):j.N?Math.round(j.i/j.N*1000):0;
   const el=(Date.now()-j.bt)/1000,by=j.bytes-j.bb;q('.xfe').textContent=!j.still&&el>1.5&&by>0&&j.total>j.bytes?xfLeft((j.total-j.bytes)/(by/el)):''}xpDraw(j,W)};
 j.set=(name,i,N)=>{if(name!=null)j.name=name;if(i!=null)j.i=i;if(N!=null)j.N=N;const t=Date.now();if(t-dt>80){dt=t;j.draw()}};
 j.finish=(ok,msg,details)=>{j.end=true;j.paused=j.still=false;clearTimeout(j.tm);clearInterval(j.ti);if(!j.W){if(ok)return;j.show()}const W=j.W;if(!W||!W.el.isConnected)return;const q=s=>W.body.querySelector(s);xpDraw(j,W);
  q('.xft').textContent=msg||j.title;q('.xfn').textContent='';q('.xfe').textContent='';if(ok){q('.xfbar').value=1000;q('.xfc').textContent=j.N?`${j.N.toLocaleString()} of ${j.N.toLocaleString()}`:'';q('.xfb').textContent=j.total?xfB(j.total):''}
  if(details&&details.length){const d=q('.xfd');d.hidden=false;d.textContent=details.join('\n')}
  const x=q('.xfx');x.disabled=false;x.textContent='Close';W.setTitle(ok?j.title.replace(/^\w+/,w=>({Moving:'Moved',Copying:'Copied',Deleting:'Deleted',Compressing:'Compressed'})[w]||w):'Not done: '+j.title.toLowerCase());
  if(ok)setTimeout(()=>{if(W.el.isConnected)W.close()},1500)};
 if(opt.now)j.show();else j.tm=setTimeout(()=>{if(!j.end)j.show()},500);
 return j}
/* ---------- rudolfd's places ---------- */
const xfRJoin=(a,b)=>a.replace(/\/+$/,'')+'/'+b;
const xfRParent=p=>p.replace(/\/[^/]+$/,'')||'/';
async function xfRList(path){try{return (await rd('fs/list?path='+encodeURIComponent(path))).items||[]}catch(e){return null}}
async function xfRHash(path){try{return (await rd('fs/hash?path='+encodeURIComponent(path))).sha256||null}catch(e){return null}}
async function xfSha(buf){try{const h=await crypto.subtle.digest('SHA-256',buf);return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('')}catch(e){return null}}
/* a name not yet in the folder (any case, as FAT and NTFS see names): "name (2).ext" */
function xfRUniq(taken,name){const low=new Set([...taken].map(x=>String(x).toLowerCase()));if(!low.has(name.toLowerCase()))return name;
 const m=/^(.*?)(\.[^.]*)?$/.exec(name);for(let i=2;;i++){const c=m[1]+' ('+i+')'+(m[2]||'');if(!low.has(c.toLowerCase()))return c}}
/* a C: name as a file on a drive: what Linux and the drives read (lower case, as remoteUpload wrote them) */
const xfRName=n=>String(n).toLowerCase().replace(/[\\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/^\.+/,'_')||'file';
const xfCName=(n,keep)=>(keep?caseSafe(String(n)):String(n).toUpperCase()).replace(/[\\\/:*?"<>|]/g,'_').slice(0,60)||'FILE';
/* the bytes of a C: value (text, data: URL, a game kept in the browser's storage); null: a file kept on the disk */
async function xfCBytes(v){if(typeof isDlRef=='function'&&isDlRef(v))return null;if(typeof isStub=='function'&&isStub(v))return await mmBytes(v);
 return new Uint8Array(await dataToBlob(v).arrayBuffer())}
/* reading through rudolfd with a signal; the bytes counted as they come (into C:, so 256 MB at most). Paused, the request ends; the rest is asked for from
   where it stopped (size: what the whole file has) */
async function xfOpen(url,j,off,size,tok){const h=tok&&RD&&RD.token?{'X-Rudolf-Token':RD.token}:{};if(off)h.Range='bytes='+off+'-';const r=await fetch(typeof url=='function'?await url():url,{headers:h,signal:j.ac.signal});
 if(off&&r.status==200)throw new Error(T_('it changed while the transfer was paused'));   /* (shorter than that now) */
 if(!r.ok||off&&r.status!=206){let m='HTTP '+r.status;try{const x=await r.json();m=x.error||m}catch(e){}throw new Error(m)}
 if(off){const t=/\/(\d+)$/.exec(r.headers.get('content-range')||'');if(t&&+t[1]!==size)throw new Error(T_('it changed while the transfer was paused'))}return r}
async function xfFetch(url,j,onBytes,size){const r=await xfOpen(url,j,0,size,true);
 if(!r.body||!r.body.getReader){const b=await r.blob();onBytes(b.size);return b}
 let rd2=r.body.getReader(),n=0;const parts=[],type=r.headers.get('content-type')||'';for(;;){const {done,value}=await rd2.read();if(done)break;parts.push(value);n+=value.length;onBytes(value.length);
  if(j.paused&&n<size){rd2.cancel().catch(()=>{});await j.gate();if(j.cancel)throw new Error('stopped');rd2=(await xfOpen(url,j,n,size,true)).body.getReader()}}return new Blob(parts,{type})}
/* a file written onto a drive: in one go up to 8 MB, else in pieces (fs/write part=, final=1). made(): called just before PATH is there. fs/write goes over a file:
   once the transfer was paused (item 8), whether the name is still free is looked at just before */
async function xfRWrite(path,src,size,mtime,j,onBytes,tok,made){const free=async()=>{if(j.held)await xpFree(path);if(made)made()};const q='fs/write?path='+encodeURIComponent(path)+(mtime>0?'&mtime='+Math.round(mtime):'');
 if(src instanceof Uint8Array&&src.length<=XF_PIECE){await free();const r=await rd(q,{method:'POST',body:src});onBytes(src.length);return r.size!=null?r.size:src.length}
 let off=0,last=null;const put=async(b,fin)=>{if(j.cancel)throw new Error('stopped');if(fin)await free();last=await rd(q+'&part='+off+(fin?'&final=1':''),{method:'POST',body:b});off+=b.length;onBytes(b.length)};
 /* (1.6.4 Part 20, item 12) what a stopped or failed write left of its pieces (rudolfd's NAME.rudolf-tmp) is taken away again */
 try{
 if(src instanceof Blob){/* (1.6.5 Part 18, item 7: Upload onto a drive, a file from outside) */for(let i=0;i<src.size||i==0;i+=XF_PIECE){await j.gate();await put(new Uint8Array(await src.slice(i,i+XF_PIECE).arrayBuffer()),i+XF_PIECE>=src.size);if(!src.size)break}}
 else if(src instanceof Uint8Array){for(let i=0;i<src.length||i==0;i+=XF_PIECE){const b=src.subarray(i,i+XF_PIECE);await j.gate();await put(b,i+XF_PIECE>=src.length);if(!src.length)break}}
 else{/* a stream (a file kept on the disk, read through its /dlf/ link; or, tok, a file of a drive or share read through rudolfd) */let rr=(await xfOpen(src,j,0,size,tok).catch(e=>{throw e.name=='AbortError'||tok?e:new Error('the file kept on the disk could not be read ('+e.message+')')})).body.getReader();
  let buf=[],bl=0;for(;;){const {done,value}=await rr.read();if(value){buf.push(value);bl+=value.length}
   if(bl>=XF_PIECE||done){const b=new Uint8Array(bl);let o=0;buf.forEach(x=>{b.set(x,o);o+=x.length});buf=[];bl=0;await put(b,done)}if(done)break;
   /* paused after this piece: the reading ends, and goes on from here */
   if(j.paused&&!bl){rr.cancel().catch(()=>{});await j.gate();if(j.cancel)throw new Error('stopped');if(off>=size){await put(new Uint8Array(0),true);break}rr=(await xfOpen(src,j,off,size,tok)).body.getReader()}}}
 }catch(e){if(off>0)try{await rdPost('fs/delete?path='+encodeURIComponent(path+'.rudolf-tmp'))}catch(x){}throw e}
 return last&&last.size!=null?last.size:off}
/* every file and folder below a drive's folder; one with more than rudolfd lists at once is refused, never copied in part without a word (1.6.5; it: a move
   from drive to drive, refused only when it is not a rename: it.more) */
async function xfTree(path,it){const t=await rd('fs/tree?path='+encodeURIComponent(path),{method:'POST'});if(t.more){const e=Object.assign(new Error(xlT('{n}: it has more than 20,000 files and folders. Copy the folders in it one after the other.',{n:path.split('/').pop()})),{said:1});if(!it)throw e;it.more=e}return t.items||[]}
/* a text read from a drive, or null when it is not UTF-8: kept as its bytes then (Notepad reads those: doctabs59.js docText). A byte order mark in
   front stays, so the file on the disk is the same to the byte; xfMarks takes it out of what the page holds once it is written, as a sign-in reads
   it. (1.6.5: such a file moved from a drive was changed for good, its original deleted) */
async function xfText(blob){try{return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await blob.arrayBuffer())}catch(e){return null}}
async function xfMarks(P){await rpSettle();for(const p of P){const v=node(p),d=dirOf(p);if(typeof v!='string'||v.charCodeAt(0)!=0xFEFF)continue;const h=typeof hdOn=='function'&&hdOn()?hdHomeParts(rpC(p)):null,s=h&&HD.snap.get(hdRel(h));if(h&&!(s&&s.v===v))continue;d[p.at(-1)]=v.slice(1);if(s)s.v=d[p.at(-1)]}}
/* had: what was copied of it (fs/tree's list): only that goes; a file put there since, or not listed, stays, and its folder with it */
async function xfRDeleteTree(path,isDir,had){if(isDir){let t=had?{items:had}:null;if(!t)try{t=await rd('fs/tree?path='+encodeURIComponent(path),{method:'POST'})}catch(e){}
  const it=(t&&t.items)||[];for(const f of it.filter(x=>!x.dir))await rdPost('fs/delete?path='+encodeURIComponent(xfRJoin(path,f.p)));
  for(const d of it.filter(x=>x.dir).sort((a,b)=>b.p.length-a.p.length))await rdPost('fs/delete?path='+encodeURIComponent(xfRJoin(path,d.p)))}
 await rdPost('fs/delete?path='+encodeURIComponent(path))}
/* ---------- the native desktop: the other windows' pages ---------- */
const XFB=typeof BroadcastChannel=='function'?new BroadcastChannel('rudolf-xfer'):null;
if(XFB)XFB.onmessage=e=>{const m=e.data||{};if(m.t=='changed')try{EXPL.forEach(f=>f())}catch(x){}};
function xfChanged(){try{EXPL.forEach(f=>f())}catch(e){}if(typeof ONEAPP!='undefined'&&ONEAPP&&XFB)try{XFB.postMessage({t:'changed'})}catch(e){}}
/* Cut and Copy: one clipboard for every window (the pages of the native desktop share their storage) */
const xfFcK=()=>'bd95fc:'+(typeof uid=='function'&&USER?uid():'');
function fcPut(){if(!(typeof ONEAPP!='undefined'&&ONEAPP))return;try{FC.t=Date.now();localStorage.setItem(xfFcK(),JSON.stringify({op:FC.op,items:FC.items||[],r:FC.r||null,t:FC.t}))}catch(e){}
 /* (1.6.1 Part 28) the native shell's desktop shows Paste while there is something to paste */
 try{if(typeof oaNative=='function'&&oaNative())oaPost({op:'fc',n:String(FC.op?(FC.r&&FC.r.items?FC.r.items.length:(FC.items||[]).length):0)})}catch(e){}}
function fcTake(){if(!(typeof ONEAPP!='undefined'&&ONEAPP))return;try{const o=JSON.parse(localStorage.getItem(xfFcK())||'null');if(o&&(o.t||0)>(FC.t||0)){FC.op=o.op;FC.items=o.items||[];FC.r=o.r||null;FC.t=o.t}}catch(e){}}
/* one file f ({src} on a drive, {v} a value of the account's files, {file} from outside: Upload) written to TO, a path of a drive, and its
   size checked. hash: 0 not asked, 1 its SHA-256 compared where both are known (a move, as ever), 2 it must be (a file that replaces another:
   xswap165.js). made(): called before the first byte. rudolfd's fs/write goes over a file: TO is a name nothing has */
async function xfToR(f,to,j,onB,hash,made){made=made||(()=>{});const h0=j.held,dif=async()=>{if(j.held!=h0)await rrRm(to);throw new Error('it arrived changed (its SHA-256 differs)')},non=()=>{if(hash>1)throw new Error('it could not be checked')};
 if(f.src){let sz=null;
  if(f.size>XF_PIECE){/* (1.6.4 Part 20, item 12) drive to drive, a large file (from a network share, say): read and written in
    pieces through rudolfd's fs/read and fs/write, as a file from C: is, so its bytes are counted as they go and Cancel stops it mid-file;
    rudolfd's own fs/copy answers only once the whole file is copied */
   sz=await xfRWrite(to,'/api/fs/read?path='+encodeURIComponent(f.src),f.size,f.mtime,j,onB,true,made)}
  else{/* drive to drive: rudolfd copies it */sz=(await rdPost('fs/copy?from='+encodeURIComponent(f.src)+'&to='+encodeURIComponent(to))).size;made()}
  if(sz!=null&&sz!==f.size)throw new Error('it arrived incomplete ('+xfB(sz)+' of '+xfB(f.size)+')');
  if(hash||j.held!=h0/* (paused in the middle of it: compared, a copy too) */){const g=()=>Promise.all([xfRHash(f.src),xfRHash(to)]),[a,b]=await(f.size>XF_PIECE?j.busy(g):g());if(!a||!b)non();else if(a!==b)await dif()}if(f.size<=XF_PIECE)onB(f.size);return}
 let bytes=f.file||await xfCBytes(f.v),sz;
 if(bytes==null)/* a file kept on the disk: read through its link, written in pieces */sz=await xfRWrite(to,()=>dlLink(f.v),f.size,f.mtime,j,onB,false,made);
 else sz=await xfRWrite(to,bytes,f.size,f.mtime,j,onB,false,made);
 const want=bytes?(f.file?f.file.size:bytes.length):f.size;if(sz!==want)throw new Error('it arrived incomplete ('+xfB(sz)+' of '+xfB(want)+')');
 if(hash||j.held!=h0)await(f.size>XF_PIECE?j.busy:g=>g())(async()=>{let a=null;if(f.file)a=f.size<=XF_C_MAX?await xfSha(await f.file.arrayBuffer()):null;else if(bytes)a=await xfSha(bytes);else if(typeof hdRefRel=='function'&&hdRefRel(f.v)!=null){try{a=(await rd('home/hash?acct='+encodeURIComponent(HD.acct)+'&path='+encodeURIComponent(hdRefRel(f.v)))).sha256}catch(e){}}
  const b=a&&await xfRHash(to);if(!a||!b)non();else if(a!==b)await dif()})}
/* one file f ({src, size} on a drive, or {file}) read, as a value of the account's files under the name NM: checked by its size, its SHA-256 (hash,
   as above), the antivirus and the file-type rules */
async function xfToVal(f,nm,j,onB,hash){const h0=j.held,blob=f.file||await xfFetch('/api/fs/read?path='+encodeURIComponent(f.src),j,onB,f.size);if(j.held!=h0)hash=hash||1;
 if(blob.size!==f.size)throw new Error('it arrived incomplete ('+xfB(blob.size)+' of '+xfB(f.size)+')');
 if(hash&&f.src){const h=await xfRHash(f.src),mine=h&&await xfSha(await blob.arrayBuffer());if(!h||!mine){if(hash>1)throw new Error('it could not be checked')}else if(mine!==h)throw new Error('it arrived changed (its SHA-256 differs)')}
 const e=ext(nm);let val=TEXTE.test(e)&&e!='SVG'&&blob.size<4*1048576&&await xNotBin(blob)?hash>1?await blob.text():await xfText(blob):null;
 /* (a text that is not UTF-8, or starts with a byte order mark, comes back from text() changed: one that replaces another is kept to the byte, as
    its bytes, so that Undo knows it again; the others: xfText) */
 if(val!=null&&hash>1&&(await xfSha(new TextEncoder().encode(val)))!==(await xfSha(await blob.arrayBuffer())))val=null;
 if(val==null)val=await blobToDataURL(new Blob([blob],{type:MIMEX[e]||blob.type||'application/octet-stream'}));
 if(window.__sys&&typeof secIngress=='function'){/* (1.6.5 Part 18, item 1: a hidden file of the account's own home (f.own) is in it already: the antivirus looks, the rule of what types may come in does not apply) */const g=f.own?dlAvOnly(nm,val):secIngress(nm,val,'upload');if(!g.ok)throw new Error(g.msg)}
 if(window.__mm&&typeof mmIngress=='function'){const mi=await mmIngress(nm,val);if(mi)throw new Error(mi)}
 return val}
/* ---------- the transfer ----------
   src: {s:'C', p:[C: path]}, {s:'F', file, name} (from outside: Upload, onto a drive) or {s:'R', base:'/folder', name, dir, size, mtime}, all from one place (srcR: that place, for R);
   dest: {s:'C', p:[C: path]} or {s:'R', path:'/folder', remote}; mode 'copy' or 'cut'.
   cx: the File Explorer's {say, needWrite, label, W, undo(op)}. A name that is there already is asked about first (rrAsk, xswap165.js). Returns {out: the C: paths made at the top, done, failed}. */
async function xfRun(srcs,dest,mode,cx){cx=cx||{};
 if(cx.srcR&&cx.srcR.hid){if(mode=='cut')return hidXfer(srcs,dest,cx);if(hidLinks(srcs,dest)){(cx.say||(()=>{}))('A folder cannot be moved or copied into itself.',true);return{out:[],done:0,failed:[]}}if(dest.s=='C')await hidFree(srcs,dest.p);else hidOutTo(srcs,cx)}   /* (1.6.5 Part 18, item 1: hidden files of the home, hid165.js: moved by a rename, after its question) */
 const say=cx.say||(()=>{}),move=mode=='cut';
 const srcR=cx.srcR||null,roSrc=!!(srcR&&srcR.ro);const res={out:[],done:0,failed:[]};
 if(!srcs.length)return res;
 if(dest.s=='R'&&dest.remote&&dest.remote.ro){say((dest.remote.label||dest.path)+' is read-only: nothing can be put there.',true);return res}
 const dLabel=cx.label||(dest.s=='C'?pName(dest.p,'C:'):(dest.path.split('/').pop()||dest.path));
 /* the same place: nothing to do */
 srcs=srcs.filter(s=>s.s=='C'?!(dest.s=='C'&&pkey(s.p.slice(0,-1))==pkey(dest.p))&&!(dest.s=='C'&&pkey(s.p)==pkey(dest.p)):s.s=='F'||!(dest.s=='R'&&(s.base==dest.path||xfRJoin(s.base,s.name)==dest.path)));
 if(!srcs.length)return res;
 for(const s of srcs){if(s.dir&&s.s=='R'&&dest.s=='R'&&(dest.path+'/').startsWith(xfRJoin(s.base,s.name)+'/'))return say('A folder cannot be moved or copied into itself.',true),res;
  if(s.s=='C'&&dest.s=='C'&&isDir(node(s.p))&&under(s.p,dest.p))return say('A folder cannot be moved or copied into itself.',true),res}
 if(dest.s=='C'){const dd=node(dest.p);if(!isDir(dd))return say('Destination not found.',true),res;if(cx.needWrite&&!await cx.needWrite(dest.p))return res}
 if(move&&srcs.some(s=>s.s=='C'&&(isProt(s.p)||!fsCanWrite(s.p))))return say('System items cannot be moved.',true),res;
 const kindMove=move&&!roSrc;
 /* (1.6.5 Part 18, item 7) what is there already, asked before anything is written: plain: what goes into a free name (it: {s, to: its folder});
    q.reps: the files that take the place of an old one, after the others (rrDo); null: no name is there already */
 const q=typeof rrAsk=='function'?await rrAsk(srcs,dest,kindMove,cx):null;if(q&&q.cancel)return res;
 const top0=dest.s=='R'?dest.path:dest.p,plain=q?q.plain:srcs.map(s=>({s,to:top0})),reps=q?q.reps:[];
 const j=xfJob(kindMove?'move':'copy',srcs.length,{now:true,route:`${cx.fromLabel||''}${cx.fromLabel?' → ':'To '}${dLabel}`});
 j.onStill=v=>say(v?xlT('Paused: {w}',{w:j.title}):j.title+'…');const fc=FC.items,fr=FC.r;   /* (1.6.5 Part 18, item 8: paused; what is cut or copied meanwhile stays on the clipboard) */
 try{cx.onJob&&cx.onJob(j)}catch(e){}
 const details=[],skip=[];
 /* 1. what there is: folders and files below each item (names below the destination; the top names made unique) */
 const jobs=[],tk=new Map(),names=async to=>{const k=dest.s=='R'?to:pkey(to);let t=tk.get(k);if(!t){if(dest.s=='R'){const l=await xfRList(to);if(!l)throw new Error('could not read '+dLabel);t=new Set(l.map(x=>x.name))}else t=new Set(Object.keys(node(to)));tk.set(k,t)}return t};const kc=dest.s=='C'&&caseKept(dest.p);   /* (track A2 item 15: names kept as they were, into a home on the disk) */
 try{await names(top0);
  for(const {s,to} of plain){if(j.cancel)break;const taken=await names(to);
   const top=dest.s=='R'?xfRUniq(taken,s.s=='C'?xfRName(s.p.at(-1)):s.as||s.name):uniq(Object.fromEntries([...taken].map(k=>[k,1])),s.s=='C'?s.p.at(-1):xfCName(s.as||s.name,kc));taken.add(top);
   const item={s,to,top,files:[],dirs:[]};jobs.push(item);
   if(s.s=='C'){/* (1.6.4, track A2 item 7(a)) a folder not read yet is read whole before it goes to a drive: it went empty, and a move then took the original away */
    if(typeof hdAll=='function'&&!await hdAll(s.p))throw new Error(s.p.at(-1)+' could not be read from the disk');
    const v=node(s.p);if(v==null)continue;
    if(isDir(v)){item.dir=true;/* (1.6.5: "A.txt" and "a.txt" of one folder were both written as "a.txt" on the drive, the second over the first) */
     const walk=(o,parts,cp)=>{const low=new Set();for(const k in o){let nm=k;if(dest.s=='R'){nm=xfRName(k);if(low.has(nm))nm=xfRUniq(low,nm);low.add(nm)}const x=o[k],np=[...parts,nm];if(isDir(x)){item.dirs.push(np);walk(x,np,[...cp,k])}else item.files.push({cp:[...cp,k],parts:np,v:x,size:Math.max(0,sizeOf(x)),mtime:(fileMeta([...cp,k])||{}).m||0})}};walk(v,[],s.p)}
    else item.files.push({cp:s.p,parts:[],v,size:Math.max(0,sizeOf(v)),mtime:(fileMeta(s.p)||{}).m||0})}
   else if(s.s=='F')item.files.push({file:s.file,rel:s.name,parts:[],size:s.file.size,mtime:s.file.lastModified||0});
   else{const base=xfRJoin(s.base,s.name),low=new Set();if(s.dir){item.dir=true;j.set('Counting what is in '+s.name+'…');say('Counting what is in '+s.name+'…');
     const tr=item.had=await xfTree(base,kindMove&&dest.s=='R'?item:null);
     for(const e of tr){const ps=e.p.split('/'),np=dest.s=='C'?ps.map(x=>xfCName(x,kc)):srcR&&srcR.hid?ps.map(hidOut):ps;if(e.dir)item.dirs.push(np);else{const l=np.join('/').toLowerCase();item.files.push({src:xfRJoin(base,e.p),rel:s.name+'/'+e.p,parts:np,size:e.size,mtime:e.mtime,twin:low.has(l)});low.add(l)}}}
    else item.files.push({src:base,rel:s.name,parts:[],size:s.size||0,mtime:s.mtime||0})}}}
 catch(e){j.finish(false,e.said?'Nothing was copied or moved.':'Could not read the drive',[e.message]);say((e.said?'':'Could not read the drive: ')+e.message,true);return res}
 /* 2. the limits of where it goes */
 let all=[...jobs.flatMap(x=>x.files),...reps.map(x=>x.f)];
 if(dest.s=='C'){const big=all.filter(f=>f.size>XF_C_MAX);big.forEach(f=>{f.skip=1;skip.push((f.rel||f.parts.join('/'))+' (over 256 MB)')});all=all.filter(f=>!f.skip);
  if(all.length>XF_C_FILES){const m=`That is ${all.length} files: copy at most 5,000 at a time (a folder further down, say).`;j.finish(false,'Too many files',[m]);say(m,true);return res}
  const total=all.reduce((a,f)=>a+f.size,0);if(srcs.some(s=>s.dir)||total>16*1048576){const si=await storageInfo();if(si.quota&&total*1.4>(si.quota*0.9-si.used)){const m=`That is ${xfB(total)}: it does not fit in this computer's Rudolf OS storage (${xfB(Math.max(0,si.quota*0.9-si.used))} free). Copy a smaller folder, or keep it on the drive.`;j.finish(false,'It does not fit',[m]);say(m,true);return res}}}
 j.N=all.length;j.total=all.reduce((a,f)=>a+f.size,0);j.set(null,0);
 j.before=()=>xpBefore(jobs,dest.s=='C');const mine=[];   /* (item 8: before it waits; the names this transfer writes to: xpClaim) */
 /* 3. on the same drive, a move is a rename (instant); onto another drive it is copied */
 const made=[];   /* for a move that stops: what to take away again ({s, p|path, dir}) */
 let stopped=false,fail=null,done=0;const t0=Date.now();
 const remoteMove=kindMove&&dest.s=='R';
 try{
  for(const it of jobs){await j.gate();if(j.cancel){stopped=true;break}const s=it.s;
   /* (1.6.5: the name was free when the folder was listed; taken since, by another window's transfer, say: beside it, never over it) */
   if(dest.s=='R'&&typeof rrThere=='function')for(let k=0;k<50;k++){const c=await xpClaim(xfRJoin(it.to,it.top));if(c&&await rrThere(xfRJoin(it.to,it.top),1)!==true){mine.push(c);break}if(c)c();const t=await names(it.to);t.add(it.top);it.top=xfRUniq(t,it.top)}
   it.on=true;
   if(remoteMove&&s.s=='R'){try{await rdPost('fs/move?from='+encodeURIComponent(xfRJoin(s.base,s.name))+'&to='+encodeURIComponent(xfRJoin(it.to,it.top)));it.renamed=true;
     for(const f of it.files){j.bytes+=f.size;j.set(f.rel||it.top,++done-1)}continue}catch(e){if(!/another drive|409/.test(e.message))throw e}}
   if(it.more)throw it.more;
   /* folders first */
   if(dest.s=='C'){const D=node(it.to);if(!isDir(D))throw new Error('its folder is not there any more');let root=D;if(it.dir){it.top=uniq(D,it.top);D[it.top]={};root=D[it.top];made.push({s:'C',p:[...it.to,it.top]});if(it.to===dest.p)res.out.push([...dest.p,it.top])}
    it.cdir=root;for(const parts of it.dirs){let o=root;for(const x of parts){if(!isDir(o[x]))o[x]={};o=o[x]}}}
   else{if(it.dir){await rdPost('fs/mkdir?path='+encodeURIComponent(xfRJoin(it.to,it.top)));made.push({s:'R',path:xfRJoin(it.to,it.top),dir:true})}
    for(const parts of it.dirs.slice().sort((a,b)=>a.length-b.length))await rdPost('fs/mkdir?path='+encodeURIComponent(xfRJoin(it.to,[it.top,...parts].join('/'))))}
   for(const f of it.files){if(f.skip)continue;if(it.dir)await j.gate();if(j.cancel){stopped=true;break}
    const label=f.rel||[it.top,...f.parts].join('/');j.set(f.parts.at(-1)||it.top,done);say(j.N>1?`${kindMove?'Moving':'Copying'} ${done+1} of ${j.N} files (${xfB(j.bytes)})…`:(kindMove?'Moving ':'Copying ')+(f.parts.at(-1)||it.top)+'…');
    const b0=j.bytes;const onB=n=>{j.bytes+=n;j.set()};
    try{
     if(dest.s=='C'){/* into C: (from a drive): read, checked by the antivirus, kept as C: keeps files */
      const nm0=f.parts.length?f.parts.at(-1):it.top;f.own=!!(srcR&&srcR.hid&&hidUnder(f.src));const val=await xfToVal(f,nm0,j,onB,kindMove?1:0);
      let par=it.cdir;/* (paused meanwhile: the folder as the page has it now, not as it was) */if(j.held){par=node(it.dir?[...it.to,it.top]:it.to)}for(const x of f.parts.slice(0,-1))par=isDir(par)?par[x]:null;if(!isDir(par))throw new Error(T_('its folder is not there any more'));const nm=uniq(par,nm0);
      par[nm]=val;f.at=[...it.to,...(it.dir?[it.top,...f.parts.slice(0,-1),nm]:[nm])];if(!it.dir){made.push({s:'C',p:[...it.to,nm]});if(it.to===dest.p)res.out.push([...dest.p,nm])}
      if(f.mtime>0&&typeof META=='object'){const P=[...it.to,...(it.dir?[it.top,...f.parts.slice(0,-1),nm]:[nm])];META['/'+P.join('/')]={c:Date.now(),m:f.mtime,o:typeof uname=='function'?uname():''}}}
     else{let to=xfRJoin(it.to,[it.top,...f.parts].join('/'));
      /* (1.6.5: two names of one folder that differ only in case, onto a drive that sees no difference: the second beside the first) */
      if(f.twin&&typeof rrThere=='function')for(let k=2;k<50&&await rrThere(to,1)===true;k++)to=xfRJoin(it.to,[it.top,...f.parts.slice(0,-1),f.parts.at(-1).replace(/^(.*?)(\.[^.]*)?$/,(m,b,e)=>b+' ('+k+')'+(e||''))].join('/'));
      await xfToR(f,to,j,onB,kindMove?1:0,()=>{made.push({s:'R',path:to});f.out=to;f.z=Date.now()});f.z=Date.now()}
     done++;res.done++}
    catch(e){if(j.cancel||e.name=='AbortError'){stopped=true;break}
     j.bytes=b0+f.size;const why=/permission|denied|403/i.test(e.message)?'could not be read':String(e.message).replace(/\.+$/,'');
     if(kindMove){fail={label,why};break}
     if(dest.s=='C'&&!/antivirus|not allowed|blocked|quarantin/i.test(why))skip.push(label+' (could not be read)');else skip.push(label+' ('+why+')');details.push(label+': '+why)}}
   if(stopped||fail)break}}
 catch(e){if(j.cancel||e.name=='AbortError')stopped=true;else fail={label:'',why:e.message}}
 mine.forEach(c=>c());j.one++;j.draw();   /* (from here on nothing is left to be paused, but what replaces an old file: rrDo) */
 /* (1.6.5 Part 18, item 7) into the home: the originals go only once the new files are written where the home is kept. They went at once, while the
    new ones were in the page's memory alone: with the disk full, or the page gone, the file was nowhere */
 let wr=()=>true;if(kindMove&&dest.s=='C'&&!stopped&&!fail){wr=await rpWritten(jobs.flatMap(x=>x.files).filter(f=>f.at).map(f=>f.at));if(j.cancel)stopped=true}
 /* 4. a move: the originals go only now that everything arrived; one that stopped takes away what it made */
 const total=all.length-reps.length,sum0=jobs.flatMap(x=>x.files).reduce((a,f)=>a+f.size,0);let msg='',ok=true;
 if(kindMove&&(stopped||fail)){ok=false;
  const stay=j.held?await xpBack(jobs,dest):[];if(stay.length)details.push(xlT('Changed or added while the transfer was paused, so it was left there: {w}',{w:stay.join(', ')}));
  if(!j.held)for(const m of made.slice().reverse()){try{if(m.s=='C'){const d=node(m.p.slice(0,-1));if(d)delete d[m.p.at(-1)]}else await xfRDeleteTree(m.path,m.dir)}catch(e){}}
  for(const it of jobs)if(it.renamed){/* (renamed on the same drive: put back) */try{await rdPost('fs/move?from='+encodeURIComponent(xfRJoin(it.to,it.top))+'&to='+encodeURIComponent(xfRJoin(it.s.base,it.s.name)))}catch(e){details.push(it.s.name+' stayed in '+dLabel+': it could not be put back ('+e.message+')')}}
  res.out=[];
  msg=stopped?`Stopped: nothing was moved. The originals are where they were${done?` (the ${done} file${done==1?'':'s'} already copied ${done==1?'was':'were'} taken away again)`:''}.`
   :`Not moved: ${fail.label?fail.label+' ':''}${fail.why}. Nothing was moved: the originals are where they were.`;
  if(stay.length)msg+=' '+details.at(-1);
  details.unshift(stopped?'Not moved: '+jobs.map(x=>x.s.s=='C'?x.s.p.at(-1):x.s.name).join(', '):'Not moved: '+jobs.map(x=>x.s.s=='C'?x.s.p.at(-1):x.s.name).join(', ')+' ('+fail.why+')')}
 else if(kindMove){const gone=[],kept=[],unw=[],chg=[];
  for(const it of jobs){if(it.renamed){gone.push(it);continue}const s=it.s;if(it.files.some(f=>f.at&&!wr(f.at))){unw.push(s.name||s.p.at(-1));continue}if(it.files.some(f=>f.skip)){kept.push(s);continue}
   if(j.held&&!await xpStill(it)){chg.push(s.name||s.p.at(-1));continue}
   try{if(s.s=='C'){const d=dirOf(s.p);if(d)delete d[s.p.at(-1)];try{favMoved(s.p,dest.s=='C'?[...it.to,it.top]:s.p)}catch(e){}}else await xfRDeleteTree(xfRJoin(s.base,s.name),!!s.dir,it.had);gone.push(it)}
   catch(e){kept.push(s);details.push((s.s=='C'?s.p.at(-1):s.name)+': copied, but the original could not be removed ('+e.message+')')}}
  if(jobs.length)msg=`Moved ${gone.length} item${gone.length==1?'':'s'}${sum0?' ('+xfB(sum0)+')':''} to ${dLabel}.`;
  if(unw.length){msg=(gone.length?msg+' ':'')+xlT('The new files could not be saved yet, so the originals were kept: {w}',{w:unw.slice(0,3).join(', ')+(unw.length>3?'…':'')});ok=false}
  if(chg.length){msg=(gone.length||unw.length?msg+' ':'')+xlT('Changed while the transfer was paused, so the original was kept: {w}',{w:chg.slice(0,3).join(', ')+(chg.length>3?'…':'')});ok=false}
  if(kept.length){msg+=` ${kept.length} stayed where they were${skip.length?' (files over 256 MB do not go into Rudolf OS: leave them on the drive)':''}.`;ok=false}}
 else{msg=stopped?`Stopped: ${done} of ${total} files copied.`:total>1?`Copied ${done} files (${xfB(j.bytes)}) into ${dLabel}.`:done?`Copied ${(jobs[0]&&jobs[0].top)||''} into ${dLabel}.`:'';
  if(roSrc&&move)msg=(msg?msg+' ':'')+`${srcR.label||'That folder'} is read-only, so the files were copied, not moved.`;if(stopped)ok=false}
 if(skip.length){msg=(msg?msg+' ':'')+`Left out ${skip.length}: ${skip.slice(0,3).join(', ')}${skip.length>3?'…':''}`;ok=false;details.push(...skip.map(x=>'Left out: '+x))}
 if(fail&&!kindMove)ok=false;
 /* 5. (1.6.5 Part 18, item 7) the files that take the place of an old one, now that the others are done with; none once it was stopped */
 if(q){if(jobs.some(x=>x.s.s=='C')&&kindMove)fsSave();j.one--;j.draw();const w=await rrDo(q,{dest,move:kindMove,j,cx,stop:stopped||!!fail,did:done});if(w.msg)msg=(msg?msg+' ':'')+w.msg;details.push(...w.details);if(!w.ok)ok=false;if(w.stopped)stopped=true;res.done+=w.n}
 if(dest.s=='C'||srcs.some(x=>x.s=='C'))fsSave();
 if(dest.s=='C'){const m=jobs.flatMap(x=>x.files).filter(f=>f.at&&String(node(f.at)||'').charCodeAt(0)==0xFEFF).map(f=>f.at);if(m.length)await xfMarks(m)}
 if(move&&FC.op=='cut'&&(!j.held||FC.items===fc&&FC.r===fr)){FC.op=null;FC.items=[];FC.r=null;fcPut()}
 if(cx.note&&ok&&done)msg+=(msg?' ':'')+cx.note;
 res.msg=msg;res.ok=ok&&!stopped;res.stopped=stopped;
 try{cx.result&&cx.result(res)}catch(e){}
 xfChanged();j.finish(res.ok,msg,details);if(msg)say(msg,!res.ok);
 if(res.ok&&typeof sfx=='function')try{sfx('notify')}catch(e){}
 if(Date.now()-t0>4000&&typeof notify=='function'&&!(j.W&&j.W.el.isConnected&&!res.ok))try{notify(stopped?'Stopped':kindMove?'Moved':'Copied',msg,{quiet:true})}catch(e){}
 return res}
/* ---------- a file kept on the disk (a large download), copied within C: (dl27.js): a file of its own on the disk ----------
   (the Vivobook, 2026-11-20: a 692 MB download copied with Copy and Paste became a 99-byte "- COPY" that was not on the disk:
   the reference was copied, not the file). The account's own large downloads are copied by rudolfd (dl/file to=copy); one
   in a home folder kept on the disk is copied by home56.js (home/copy) when the folder is saved; any other is refused. */
function xfRefKind(v){const i=typeof dlRefInfo=='function'&&dlRefInfo(v);if(!i)return'bad';
 if(typeof hdRefRel=='function'&&typeof hdOn=='function'&&hdOn()&&hdRefRel(v)!=null)return'home';
 if(typeof DLADIR=='function'&&String(i.p).startsWith(DLADIR())&&String(i.p).slice(DLADIR().length).indexOf('/')<0)return'acct';
 return'other'}
async function xfRefCopy(v,newName){const k=xfRefKind(v),i=dlRefInfo(v);if(k=='home')return clone(v);
 if(k!='acct')throw new Error('this file is kept on the disk where Rudolf OS cannot copy it');
 const r=await rdPost('dl/file?name='+encodeURIComponent(dlBase(i.p))+'&from=home&to=copy&as='+encodeURIComponent(newName)+DLAQ());
 dlRefsAdd(r.path);return dlMkRef(r.path,r.size!=null?r.size:i.s,i.av)}
/* ---------- the selection box ----------
   box: the scrolling list; e: the pointerdown on an empty spot; o: {items() the elements with data-k, get() the selection
   (a Set), set(Set), keep: Ctrl or Shift held (add to the selection)} */
function xfMarquee(box0,e,o){if(e.button!==0||e.pointerType&&e.pointerType!='mouse')return false;let box=box0;
 /* (the list drawn again meanwhile, a file saved by another window, say: the box goes on in the new one, at the same scroll) */
 const live=()=>{const nb=o.box&&o.box();if(nb&&nb!==box&&nb.isConnected&&!box.isConnected){nb.scrollTop=box.scrollTop;box=nb;if(getComputedStyle(box).position=='static')box.style.position='relative';if(m)box.appendChild(m);box.__mq=1}return box};
 const br0=box.getBoundingClientRect();if(e.clientX-br0.left>=box.clientLeft+box.clientWidth||e.clientY-br0.top>=box.clientTop+box.clientHeight)return false;   /* (its scroll bars) */
 const pos=ev=>{const r=box.getBoundingClientRect();return{x:ev.clientX-r.left-box.clientLeft+box.scrollLeft,y:ev.clientY-r.top-box.clientTop+box.scrollTop}};
 const a=pos(e),base=o.keep?new Set(o.get()):new Set();let m=null,last=e,tm=0,started=false;
 if(getComputedStyle(box).position=='static')box.style.position='relative';
 const hits=()=>{live();const b=pos(last),x1=Math.min(a.x,b.x),x2=Math.max(a.x,b.x),y1=Math.min(a.y,b.y),y2=Math.max(a.y,b.y);
  m.style.cssText=`position:absolute;left:${x1}px;top:${y1}px;width:${x2-x1}px;height:${y2-y1}px;border:1px solid var(--ac,#2563eb);background:rgba(37,99,235,.16);pointer-events:none;z-index:5;box-sizing:border-box`;
  const r=box.getBoundingClientRect(),S=new Set(base);
  for(const el of o.items()){const q=el.getBoundingClientRect(),ex=q.left-r.left-box.clientLeft+box.scrollLeft,ey=q.top-r.top-box.clientTop+box.scrollTop;
   if(ex<x2&&ex+q.width>x1&&ey<y2&&ey+q.height>y1)S.add(el.dataset.k)}
  if(box.__xv&&box.__xv.inBox)for(const k of box.__xv.inBox(x1,y1,x2,y2))S.add(k);   /* (1.6.5: a folder of thousands: the rows it passed that are not in the page now, xbig165.js) */
  const cur=o.get();if(S.size!=cur.size||[...S].some(k=>!cur.has(k)))o.set(S)};
 const scroll=()=>{live();const r=box.getBoundingClientRect(),y=last.clientY,edge=24;let d=0;if(y<r.top+edge)d=-Math.ceil((r.top+edge-y)/3);else if(y>r.bottom-edge)d=Math.ceil((y-r.bottom+edge)/3);
  if(d){const s0=box.scrollTop;box.scrollTop+=Math.max(-40,Math.min(40,d));if(box.scrollTop!=s0)hits()}};
 const mv=ev=>{if(!(ev.buttons&1))return;/* (a move from before the press, delivered late) */last=ev;if(!started){if(Math.abs(ev.clientX-e.clientX)<4&&Math.abs(ev.clientY-e.clientY)<4)return;started=true;m=document.createElement('div');m.className='xmarq';box.appendChild(m);box.__mq=1;document.body.style.userSelect='none';try{getSelection().removeAllRanges()}catch(x){}tm=setInterval(scroll,30)}
  ev.preventDefault();hits()};
 const up=ev=>{document.removeEventListener('pointermove',mv,true);document.removeEventListener('pointerup',up,true);document.removeEventListener('pointercancel',up,true);clearInterval(tm);document.body.style.userSelect='';
  /* the click that ends the box does not clear the selection: the list ignores clicks until the next press */
  if(m){live();m.remove();const b=box,clr=()=>{b.__mq=0;box0.__mq=0;document.removeEventListener('pointerdown',clr,true)};document.addEventListener('pointerdown',clr,true);setTimeout(clr,1500);o.end&&o.end()}};
 document.addEventListener('pointermove',mv,true);document.addEventListener('pointerup',up,true);document.addEventListener('pointercancel',up,true);
 return true}
/* ---------- dragging: what a list takes, and the pointer it shows ---------- */
/* an empty spot of a list: not an item, its header, a drive's buttons, the search line */
function xEmptySpot(t,box){if(!t||!box.contains(t))return false;if(t.closest('[data-k],.xlnk,thead,th,.xrb,.xsrch,button,input,select,textarea,a,label'))return false;return true}
/* something File Explorer can take: its own items (this window's or another's), a drive's, files from outside */
const xDragOk=e=>!!(FC.drag||FC.dragR||(e&&e.dataTransfer&&[...e.dataTransfer.types].includes('Files')));
/* the pointer: move, or copy with Ctrl (and always from a read-only folder; files from outside are copied) */
/* Ctrl held: WebKit (Lite and Native) gives a drop no modifier keys (GitHub's WebKit check, real input): the keys are
   followed here, and the drag's own action (copy, when the system's drag took Ctrl) is taken too */
const XFK={ctrl:false,fx:''};
addEventListener('keydown',e=>{if(e.key=='Control')XFK.ctrl=true},true);addEventListener('keyup',e=>{if(e.key=='Control')XFK.ctrl=false},true);addEventListener('blur',()=>{XFK.ctrl=false});
['dragover','drag'].forEach(t=>document.addEventListener(t,e=>{if(e.ctrlKey)XFK.ctrl=true},true));document.addEventListener('dragend',()=>{XFK.fx=''},true);
function xCopy(e){if(!e)return false;let os=false;try{os=e.type=='drop'&&XFK.fx=='move'&&e.dataTransfer&&e.dataTransfer.dropEffect=='copy'}catch(x){}return !!(e.ctrlKey||XFK.ctrl||os)}
function xMode(e,rr){return xCopy(e)||rr&&rr.r&&rr.r.ro?'copy':'cut'}
function xDropFx(e){try{const dt=e.dataTransfer,ext=!FC.drag&&!FC.dragR;dt.dropEffect=ext||e.ctrlKey||XFK.ctrl||(FC.dragR&&FC.dragR.r&&FC.dragR.r.ro)||[...dt.types].includes('text/x-rudolf-ro')?'copy':'move';XFK.fx=dt.dropEffect}catch(x){}}
/* the targets' highlight goes when the drag ends, wherever it ends */
['dragend','drop'].forEach(t=>document.addEventListener(t,()=>setTimeout(()=>document.querySelectorAll('.xp25 .xdt,.xp25 .dt').forEach(x=>x.classList.remove('xdt','dt')),0)));
