/* ===== Rudolf OS 1.5.6: your home folder on the disk (docs/plan-1.5.6.md, stage 2) =====
   For an account that keeps its files on the disk (USER.disk: in stage 2, accounts whose first sign-in is on 1.5.6 on
   a computer with RUDOLFDATA), C:\USERS\<name> is a view of /persist/accounts/<id>, kept by rudolfd (home/*,
   rudolfd-home.inc) and encrypted with the account's own key:
   - at sign-in the key (64 bytes made from the account's file key with HKDF) opens the folder; the tree is read, files
     up to 1.5 MB are loaded (text as text, the rest as data: URLs, as C: keeps them), larger ones become references
     ("rudolfdisk:" with a path in the account's folder) that the viewers open through a /dlf/ link, as large downloads;
   - saving (fsSave → homeSave) compares the home with what was last written and writes only what changed: new or
     changed files, new folders, files moved or copied in C: (references are copied on the disk), and deletions;
   - a write that finds the file changed by another program meanwhile keeps both (the desktop's copy beside it);
   - every 15 s the tree is read again, so files Linux apps save show up;
   - at sign-out, once everything is written, the folder is locked again.
   The apps keep using C: as before (node(), d[name]=value, fsSave()). Other accounts, the guest, the browser-only
   version and live sessions keep the storage they had. */
const HD={acct:null,snap:new Map(),chain:Promise.resolve(),poll:0,busy:0,gen:0,vq:new Set()};
/* (1.6.4 Part 20, item 1) what is kept in the page rather than as a reference: up to 1.5 MB; in Games (Emu's library, the account's own
   folder since then) up to 64 KB, its notes and saves, not its games: Emu reads them from the disk */
const hdLarge=i=>i.s>HD_SMALL||(i.s>65536&&/^Games\//.test(i.p));
const HD_SMALL=1.5*1048576,HD_ROOT='/persist/accounts/',HD_EAGER=400;   /* (small files read at sign-in, hdLoadTree) */
/* the six folders: C:'s names and the disk's (Linux apps see the disk's) */
const HD_TOP={DESKTOP:'Desktop',DOCUMENTS:'Documents',PICTURES:'Pictures',MUSIC:'Music',VIDEOS:'Videos',DOWNLOADS:'Downloads'};
const HD_TOPR=Object.fromEntries(Object.entries(HD_TOP).map(([a,b])=>[b,a]));
const hdOn=()=>!!(HD.acct&&USER&&USER.disk&&HOME&&!HOMELOCKED&&uid()==HD.acct);
const hdQ=()=>'acct='+encodeURIComponent(HD.acct);
/* C:'s path inside the home (["DOCUMENTS","A.TXT"]) ↔ the disk's ("Documents/A.TXT") */
const hdRel=parts=>parts.map((x,i)=>i==0&&HD_TOP[x]?HD_TOP[x]:x).join('/');
/* (review of #1494) a name on the disk that the page's folders cannot hold: left out of the listing, as names starting with a dot are
   (never changed or deleted on the disk: what is not listed is not compared) */
const hdHid=x=>x.startsWith('.')||x==='__proto__';
const hdParts=rel=>rel.split('/').map((x,i)=>i==0&&HD_TOPR[x]?HD_TOPR[x]:x);
async function hdKeyHex(raw,id){const k=await crypto.subtle.importKey('raw',raw||FKRAW,'HKDF',false,['deriveBits']);
 const b=await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-512',salt:new TextEncoder().encode('rudolf-os home folder'),info:new TextEncoder().encode(id||uid())},k,512);
 return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function hdSupported(){try{return !!(await rd('home')).supported}catch(e){return false}}
/* the bytes of a value from C: */
function hdBytes(v){const m=/^data:[^,]*;base64,/.exec(v);if(m){const b=atob(v.slice(m[0].length));const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}return new TextEncoder().encode(v)}
/* a file from the disk as C: keeps it: text, or a data: URL */
function hdValue(name,u8){if(!u8.includes(0))try{return new TextDecoder('utf-8',{fatal:true}).decode(u8)}catch(e){}
 const mt=(typeof MIMEX!='undefined'&&MIMEX[ext(name)])||'application/octet-stream';let s='';for(let i=0;i<u8.length;i+=32768)s+=String.fromCharCode.apply(null,u8.subarray(i,i+32768));return 'data:'+mt+';base64,'+btoa(s)}
const hdRef=(rel,s,acct)=>dlMkRef(HD_ROOT+(acct||HD.acct)+'/'+rel,s,'none');
const hdRefRel=(v,acct)=>{const i=isDlRef(v)&&dlRefInfo(v);const P=HD_ROOT+(acct||HD.acct)+'/';return i&&i.p.startsWith(P)?i.p.slice(P.length):null};
async function hdRead(rel,acct){const r=await rd('home/read?acct='+encodeURIComponent(acct||HD.acct)+'&path='+encodeURIComponent(rel));return new Uint8Array(await r.arrayBuffer())}
/* (1.6.4 Part 20, item 1) a file's bytes written into the home: in one request up to 32 MB, else in pieces into the folder's
   hidden ".NAME.rudolf-part" (rudolfd: part=1, then final=1, which checks base and renames it into place); a piece left by a
   write that was stopped is deleted first. A name over 200 bytes (rudolfd's piece file would be cut) is written in one request */
const HD_PIECE=32*1048576;
async function hdWriteBytes(q,rel,b,base){const w=(x,body)=>rd('home/write?'+q+'&path='+encodeURIComponent(rel)+'&mkdirs=1'+x,{method:'POST',body});
 const nm=rel.split('/').pop();
 if(b.length<=HD_PIECE||new TextEncoder().encode(nm).length>200)return await w(base?'&base='+encodeURIComponent(base):'',b);
 const tmp=rel.slice(0,rel.length-nm.length)+'.'+nm+'.rudolf-part';
 try{await rdPost('home/delete?'+q+'&path='+encodeURIComponent(tmp))}catch(e){}
 for(let i=0;i+HD_PIECE<b.length;i+=HD_PIECE)await w('&part=1',b.subarray(i,i+HD_PIECE));
 return await w('&final=1'+(base?'&base='+encodeURIComponent(base):''),b.subarray(Math.floor((b.length-1)/HD_PIECE)*HD_PIECE))}
/* the home from the disk's tree: folders, small files loaded, large ones as references; versions into the snapshot */
/* 1.6.4 (the owner's ThinkPad, 2026-12-19: downloads "saved to Downloads" never in File Explorer or Oracle, nor Documents, Games or
   the Desktop's files): rudolfd's walk stops at 200,000 entries, and a project folder of 225,165 files came before them. rudolfd now
   walks the desktop's own folders first and, asked with nodot=1, leaves out what starts with a dot (dropped here anyway); a listing
   cut short ("more") is never taken for files deleted (hdRefresh), and System health says once that the home is too large to show
   in full (hdTooBig). */
function hdTooBig(acct){if(HD.bigSaid===acct)return;HD.bigSaid=acct;
 try{hlNote('account','This account\'s folder has more than 200,000 files and folders, so File Explorer shows only part of the largest folders in it (the desktop\'s own folders, Downloads among them, are always shown). Nothing is deleted.')}catch(e){}
 try{logEvt('sys','Home folder: more than 200,000 items; the listing is cut short (the desktop\'s own folders shown first)')}catch(e){}}
/* 1.6.4 (the owner's Vivobook, 2026-12-20: every File Explorer window took 6 s to open on the native desktop, where each window is a
   page that reads the account's folder before it shows, and that folder held a project folder of 238,334 files): the desktop's own
   folders and the files at the top first (part=first), the page shows; every other folder after (part=rest, hdLoadRest), added in
   one go when it comes. An administrator's one-time answer (adm) is good for one request: that tree comes whole, as before. */
async function hdLoadTree(acct,adm){acct=acct||HD.acct;const base='home/tree?acct='+encodeURIComponent(acct)+'&nodot=1'+(adm?'&t='+encodeURIComponent(adm):''),split=!adm;
 const t=await rd(base+(split?'&part=first':''));const obj={},snap=new Map();if(t.more)hdTooBig(acct);
 const items=(t.items||[]).filter(i=>!i.p.split('/').some(hdHid));
 items.sort((a,b)=>a.p.length-b.p.length);
 const put=(parts,v)=>{let o=obj;for(const x of parts.slice(0,-1)){if(!isDir(o[x]))o[x]={};o=o[x]}o[parts.at(-1)]=v};
 for(const i of items)if(i.d){put(hdParts(i.p),{});snap.set(i.p,{d:1})}
 /* (1.6.3, the owner's ThinkPad, 2026-12-03: the sign-in did nothing for minutes and Guest got in: a Linux app had put three
    copies of a project in the account's folder (6,794 files), and every small file was read here, one request each, before
    the desktop came up. Now the first HD_EAGER small files are read -- the desktop's own folders first, then the shallowest --
    and the rest are references, opened from the disk when used, as large files always were) */
 const files=items.filter(i=>!i.d);let k=0,eager=0;
 const top=i=>HD_TOPR[i.p.split('/')[0]]?0:1;files.sort((a,b)=>top(a)-top(b)||a.p.length-b.p.length);
 const work=async()=>{while(k<files.length){const i=files[k++];const parts=hdParts(i.p);let v;
  if(hdLarge(i)||eager>=HD_EAGER)v=hdRef(i.p,i.s,acct);else{eager++;try{v=hdValue(parts.at(-1),await hdRead(i.p,acct))}catch(e){v=hdRef(i.p,i.s,acct)}}
  put(parts,v);snap.set(i.p,{v,ver:i.v})}};
 await Promise.all([work(),work(),work(),work()]);
 HOMESUB.forEach(s=>{if(!isDir(obj[s]))obj[s]={}});
 return {obj,snap,rest:split?{acct,base}:null}}
/* the rest of the account's folder, once the page shows: what it lists that the tree has not got goes into the tree and the snapshot
   together, in one go (so hdSync never sees a difference, and no folder is ever half there to be renamed or copied), as references
   read from the disk when opened; a folder the page made meanwhile with the same name gets what was in it on the disk; nothing the
   page has is replaced; a folder deleted meanwhile is not brought back. Then the open windows draw again. */
async function hdLoadRest(r,gen){let t;try{t=await rd(r.base+'&part=rest')}catch(e){console.warn('home (the rest of the folder)',e);return}
 if(HD.gen!==gen||!HOME||HD.acct!==r.acct)return;if(t.more)hdTooBig(r.acct);
 const home=HOME,snap=HD.snap,items=(t.items||[]).filter(i=>!i.p.split('/').some(hdHid)).sort((a,b)=>a.p.length-b.p.length);let n=0;
 for(const i of items){if(snap.has(i.p))continue;const parts=hdParts(i.p),nm=parts.at(-1);let o=home,ok=true;
  for(const x of parts.slice(0,-1)){if(!isDir(o[x])){ok=false;break}o=o[x]}
  if(!ok)continue;
  if(i.d){if(!isDir(o[nm])){if(o[nm]!==undefined)continue;o[nm]={}}snap.set(i.p,{d:1})}
  else{if(o[nm]!==undefined)continue;const v=hdRef(i.p,i.s,r.acct);o[nm]=v;snap.set(i.p,{v,ver:i.v})}n++}
 if(n)try{EXPL.forEach(f=>f())}catch(e){}}
/* everything in the home now: rel → value (folders: {d:1}) */
function hdWalk(o,parts,out){for(const k in o){const v=o[k],p=parts.concat(k),rel=hdRel(p);if(isDir(v)){out.set(rel,{d:1,o:v});hdWalk(v,p,out)}else if(typeof v=='string')out.set(rel,{v,o,k})}return out}
/* write what changed since the snapshot (the comparison is made now; the writes follow in order) */
function hdSync(){if(!hdOn())return HD.chain;return hdSyncFor(HD.acct,HOME,HD.snap)}
/* stage 4: any account's home (the signed-in one, or one an administrator has open) */
function hdSyncFor(acct,home,old){const now=hdWalk(home,[],new Map());
 const ops=[];
 /* folders first (by depth), then files, then what went away (deepest first; a folder's files go with it) */
 [...now.keys()].filter(r=>now.get(r).d&&!old.has(r)).sort((a,b)=>a.length-b.length).forEach(r=>ops.push({t:'mkdir',r}));
 for(const[r,x]of now){if(x.d)continue;const o=old.get(r);
  /* (1.6.4 Part 20, item 1: a game kept in the browser's storage, "rudolfrom:", is written into the home as the file itself,
     even one already on the disk as that reference's text: vault64.js) */
  const vd=typeof hdVaultDue=='function'&&hdVaultDue(acct,r,x.v);
  if(o&&!o.d&&o.v===x.v&&!vd)continue;
  const src=hdRefRel(x.v,acct);
  /* (stage 4: back from the Trash: moved, not copied) */
  if(src!=null){if(src===r){old.set(r,{v:x.v,ver:o&&o.ver});continue}ops.push({t:src.startsWith('.Trash/')?'move':'copy',r,from:src,x})}
  else if(isDlRef(x.v))ops.push({t:'adopt',r,x});
  else if(vd){HD.vq.add(acct+'|'+r);ops.push({t:'vault',r,x,base:o&&!o.d?o.ver:'new'})}
  else ops.push({t:'write',r,x,base:o&&!o.d?o.ver:'new'})}
 const gone=[...old.keys()].filter(r=>!now.has(r)).sort((a,b)=>b.length-a.length).filter((r,i,a)=>!a.some(p=>p!==r&&r.startsWith(p+'/')));
 /* stage 4: what goes holding large files (references) goes to the account's .Trash on the disk, so the Trash can
    still give it back; the rest is deleted (small files are kept in the Trash's own record, as before) */
 gone.forEach(r=>{const refs=[...old].some(([k,x])=>(k===r||k.startsWith(r+'/'))&&!x.d&&hdRefRel(x.v,acct)!=null);
  ops.push(refs?{t:'trash',r,stamp:Date.now().toString(36)+Math.random().toString(36).slice(2,6)}:{t:'del',r,d:!!old.get(r).d,rec:hdTrashed(r,old.get(r))?'':'the desktop, without going to the Trash'})});
 if(!ops.length)return HD.chain;
 /* the snapshot takes the new state at once, so the next comparison does not repeat these; a failed write is put back */
 for(const op of ops){if(op.t=='mkdir')old.set(op.r,{d:1});else if(op.t=='del'||op.t=='trash'){[...old.keys()].forEach(k=>{if(k===op.r||k.startsWith(op.r+'/'))old.delete(k)})}else old.set(op.r,{v:op.x.v,ver:null})}
 const q='acct='+encodeURIComponent(acct);
 HD.chain=HD.chain.then(async()=>{let failed=0;
  for(const op of ops){   /* (written even after sign-out: the account and its changes were taken when compared) */
   try{
    if(op.t=='mkdir')await rdPost('home/mkdir?'+q+'&path='+encodeURIComponent(op.r));
    else if(op.t=='del')await rdPost('home/delete?'+q+'&path='+encodeURIComponent(op.r)+(op.rec?'&recover='+encodeURIComponent(op.rec):''));
    else if(op.t=='trash'){const to='.Trash/'+op.stamp+'/'+op.r.split('/').pop();await rdPost('home/rename?'+q+'&from='+encodeURIComponent(op.r)+'&to='+encodeURIComponent(to));hdTrashRepoint(acct,op.r,to)}
    else if(op.t=='move'){await rdPost('home/rename?'+q+'&from='+encodeURIComponent(op.from)+'&to='+encodeURIComponent(op.r)+'&replace=1');
     const nv=dlMkRef(HD_ROOT+acct+'/'+op.r,(dlRefInfo(op.x.v)||{}).s||0,'none');if(op.x.o[op.x.k]===op.x.v)op.x.o[op.x.k]=nv;old.set(op.r,{v:nv,ver:null})}
    else if(op.t=='copy'){await rdPost('home/copy?'+q+'&from='+encodeURIComponent(op.from)+'&to='+encodeURIComponent(op.r)+'&replace=1');
     const nv=dlMkRef(HD_ROOT+acct+'/'+op.r,(dlRefInfo(op.x.v)||{}).s||0,'none');if(op.x.o[op.x.k]===op.x.v)op.x.o[op.x.k]=nv;old.set(op.r,{v:nv,ver:null})}
    else if(op.t=='adopt'){const i=dlRefInfo(op.x.v);const j=await rdPost('home/adopt?'+q+'&from='+encodeURIComponent(i.p)+'&to='+encodeURIComponent(op.r));
     const nv=dlMkRef(HD_ROOT+acct+'/'+op.r,i.s||0,i.av||'none');if(op.x.o[op.x.k]===op.x.v)op.x.o[op.x.k]=nv;old.set(op.r,{v:nv,ver:j.v||null})}
    else{
     /* (1.6.4 Part 20, item 1) a game in the browser's storage: its bytes, the file itself (missing there: its reference's text, as before) */
     let b=null,vid=null;
     if(op.t=='vault'){HD.vq.delete(acct+'|'+op.r);if(op.x.o[op.x.k]!==op.x.v)continue;   /* (changed meanwhile: the next save writes what it is now) */
      vid=stubId(op.x.v);b=await hdVaultBytes(acct,vid)}
     if(!b){b=hdBytes(op.x.v);vid=null;if(typeof isStub=='function'&&isStub(op.x.v)&&typeof rvPin=='function')await rvPin(acct,stubId(op.x.v))}   /* (its text on the disk: the vault keeps the game: vault64.js) */
     let j,alt=null;
     try{j=await hdWriteBytes(q,op.r,b,op.base)}
     catch(e){if(!/changed meanwhile|already exists/.test(e.message))throw e;
      /* another program changed it: keep both */
      const nm=op.r.split('/').pop(),dot=nm.lastIndexOf('.');alt=op.r.slice(0,op.r.length-nm.length)+(dot>0?nm.slice(0,dot)+' (desktop copy)'+nm.slice(dot):nm+' (desktop copy)');
      j=await hdWriteBytes(q,alt,b,null);
      notify('Two versions of '+nm,'Another program changed it while it was open here. Both are kept: the desktop\'s is "'+alt.split('/').pop()+'".',{kind:'warn'});
      old.delete(op.r);HD.poll=0}
     if(vid&&!alt){const nv=hdRef(op.r,b.length,acct);if(op.x.o[op.x.k]===op.x.v)op.x.o[op.x.k]=nv;old.set(op.r,{v:nv,ver:j.v});hdVaultDone(acct,vid,op.r,b.length)}
     else{const s=old.get(op.r);if(s&&s.v===op.x.v)s.ver=j.v}}
   }catch(e){failed++;console.warn('home',op.t,op.r,e);if(op.t!='del'&&op.t!='trash')old.delete(op.r)}}
  if(failed){HD.fails=(HD.fails||0)+1;if(HD.fails==1||HD.fails%20==0)notify('Some files were not saved',failed+' change(s) could not be written to the disk; they are tried again at the next save.',{kind:'error'});fsSave()}else HD.fails=0});
 return HD.chain}
/* files other programs changed, made or deleted (a Linux app on the same folders) */
/* (1.6.4 Part 21, item 9: the owner's test on r2026121907: a picture Oracle downloaded was in the account's Downloads on the disk,
   File Explorer's Downloads was empty and Oracle's file:/// link said there was no file) the tree was read while a save of the page's
   own was still on its way: a file just kept in Downloads was not in that tree, so this took it for one a Linux app had deleted and
   removed it from the page; the save then landed and put it back in the snapshot, so no later re-read brought it back (dlview164_t.js).
   A tree is used only if no save was queued while it was read: else it is read again (three times at most, then at the next re-read) */
async function hdTreeSettled(gen){for(let k=0;k<3;k++){await HD.chain;const c0=HD.chain;const t=await rd('home/tree?'+hdQ()+'&nodot=1');
  if(gen!==HD.gen||!hdOn())return null;if(HD.chain===c0)return t}return null}
async function hdRefresh(){if(!hdOn()||HD.busy)return;HD.busy=1;const gen=HD.gen;
 try{const t=await hdTreeSettled(gen);if(!t)return;
  if(HD.rrg!==gen){HD.rrg=gen;HD.rr=0;HD.dlSaid=0}HD.rr++;
  const disk=new Map((t.items||[]).filter(i=>!i.p.split('/').some(hdHid)).map(i=>[i.p,i]));const now=hdWalk(HOME,[],new Map());let ch=0;
  hdDlCheck(disk,now);
  for(const[r,i]of disk){const s=HD.snap.get(r);if(i.d){if(!s){const parts=hdParts(r);let o=HOME;for(const x of parts){if(!isDir(o[x]))o[x]={};o=o[x]}HD.snap.set(r,{d:1});ch++}continue}
   if(s&&s.ver===i.v)continue;const n=now.get(r);if(s&&n&&n.v!==s.v)continue;   /* changed here too: the next save decides */
   const parts=hdParts(r);let v;if(hdLarge(i))v=hdRef(r,i.s);else{try{v=hdValue(parts.at(-1),await hdRead(r))}catch(e){continue}}
   let o=HOME;for(const x of parts.slice(0,-1)){if(!isDir(o[x]))o[x]={};o=o[x]}o[parts.at(-1)]=v;HD.snap.set(r,{v,ver:i.v});ch++}
  /* (1.6.4: a listing cut short says nothing about what it left out: nothing is taken for deleted) */
  if(t.more)hdTooBig(HD.acct);
  if(!t.more)for(const[r,s]of[...HD.snap]){if(disk.has(r))continue;const n=now.get(r);if(!n)continue;if(!s.d&&n.v!==s.v)continue;
   const parts=hdParts(r);let o=HOME;for(const x of parts.slice(0,-1)){o=o&&o[x]}if(o&&isDir(o)){delete o[parts.at(-1)];ch++}[...HD.snap.keys()].forEach(k=>{if(k===r||k.startsWith(r+'/'))HD.snap.delete(k)})}
  if(ch){try{EXPL.forEach(f=>f())}catch(e){}}
 }catch(e){}finally{HD.busy=0}}
setInterval(()=>{if(hdOn()&&document.visibilityState!='hidden')hdRefresh()},15000);
/* (Part 21, item 9, step 3) if it happens again: files in Downloads on the disk that the page's Downloads does not have, while the
   snapshot says the page has them as they are (so no re-read would bring them back) and nothing of the page's is waiting to be
   saved (a deletion not yet written is not this): taken from the disk again, and said once in System health with the counts and
   which re-read since sign-in found it */
function hdDlCheck(disk,now){if(typeof fsDirty!='undefined'&&fsDirty)return 0;const lost=[];let dn=0;
 for(const[r,i]of disk){if(i.d||!r.startsWith('Downloads/'))continue;dn++;const s=HD.snap.get(r);if(s&&!s.d&&s.ver===i.v&&!now.has(r)){HD.snap.delete(r);lost.push(r)}}
 if(lost.length&&HD.dlSaid!==HD.gen){HD.dlSaid=HD.gen;const pn=[...now.keys()].filter(r=>r.startsWith('Downloads/')&&!now.get(r).d).length;
  try{hlNote('account',`Downloads on the disk had ${lost.length} file(s) the page's Downloads did not (the disk ${dn}, the page ${pn}) at re-read ${HD.rr} since sign-in; taken from the disk again: ${lost.slice(0,3).map(r=>r.split('/').pop()).join(', ')}${lost.length>3?'…':''}`)}catch(e){}
  try{logEvt('sys',`Downloads: ${lost.length} file(s) on the disk were missing from the page's Downloads (re-read ${HD.rr}); taken from the disk again`)}catch(e){}}
}
/* sign-in: which accounts keep their files on the disk, and opening the folder */
/* stage 3: an account from before 1.5.6 moves its home to the disk, once, in the background after signing in:
   1. its folder is opened (without the Linux binds yet);
   2. every folder and file is written (small ones) or moved in (large downloads), replacing what an earlier attempt
      left;
   3. everything is read back and compared (SHA-256 of each file; the size of moved downloads);
   4. only then does the account switch (USER.disk), taking what was written as the snapshot, so changes made during
      the move are written next; the Linux binds follow.
   The old record in the browser's storage is kept: if 1.5.6 does not start, the update goes back to 1.5.5, which still
   has it. It is deleted once the account has been on the disk for 7 days. A move that fails changes nothing and is
   tried again at the next sign-in. */
const HD_KEEP=7*864e5;
const hdSha=async u8=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',u8))].map(x=>x.toString(16).padStart(2,'0')).join('');
async function hdMove(a){const acct=uid(),q='acct='+encodeURIComponent(acct),home=HOME;if(!home||HOMELOCKED)return;
 const prog=(t)=>{try{notify('Moving your files to the disk',t,{quiet:true,toast:4000,tag:'hdmove'})}catch(e){}};
 try{
  if(!FKRAW){FKRAW=crypto.getRandomValues(new Uint8Array(32));a.fk=await acEnc(PKEY,FKRAW);KEY=await acFkKey(FKRAW);saveUser();homeSave()}
  const key=await hdKeyHex();await rd('home/unlock?'+q,{method:'POST',body:key});
  const all=hdWalk(home,[],new Map()),dirs=[...all].filter(([,x])=>x.d).map(([r])=>r).sort((x,y)=>x.length-y.length),files=[...all].filter(([,x])=>!x.d);
  for(const r of dirs)await rdPost('home/mkdir?'+q+'&path='+encodeURIComponent(r));
  const snap=new Map(dirs.map(r=>[r,{d:1}])),sums=new Map();let n=0,t0=Date.now(),bytes=0;
  for(const[r,x]of files){
   if(isDlRef(x.v)){const i=dlRefInfo(x.v);
    if(i&&i.p.startsWith(HD_ROOT+acct+'/')){snap.set(r,{v:x.v,ver:null});sums.set(r,{s:i.s,own:x})}
    else if(i){const j=await rdPost('home/adopt?'+q+'&from='+encodeURIComponent(i.p)+'&to='+encodeURIComponent(r));const nv=dlMkRef(HD_ROOT+acct+'/'+r,i.s||0,i.av||'none');if(x.o[x.k]===x.v)x.o[x.k]=nv;snap.set(r,{v:nv,ver:j.v||null});sums.set(r,{s:i.s})}}
   else{const b=hdBytes(x.v);const j=await rd('home/write?'+q+'&path='+encodeURIComponent(r)+'&mkdirs=1',{method:'POST',body:b});snap.set(r,{v:x.v,ver:j.v});sums.set(r,{h:await hdSha(b),s:b.length});bytes+=b.length}
   if(++n%200==0||Date.now()-t0>5000){t0=Date.now();prog(n.toLocaleString()+' of '+files.length.toLocaleString()+' files…')}}
  /* read back and compare */
  const t=await rd('home/tree?'+q),disk=new Map((t.items||[]).map(i=>[i.p,i]));const bad=[];
  /* a large file already in the account's folder that is not there: a backup restored after the folder was removed
     (large files are not in backups); it is left out, not a reason for the move to fail (QEMU t156) */
  const gone=[];
  for(const[r,w]of sums){const i=disk.get(r);if(!i&&w.own){gone.push(r);continue}if(!i||i.d||(w.s!=null&&i.s!==w.s)){bad.push(r);continue}
   if(w.h){const back=await rd('home/read?'+q+'&path='+encodeURIComponent(r)).then(x=>x.arrayBuffer()).then(x=>new Uint8Array(x)).catch(()=>null);if(!back||await hdSha(back)!==w.h)bad.push(r)}}
  for(const r of dirs){const i=disk.get(r);if(!i||!i.d)bad.push(r)}
  if(bad.length)throw new Error(bad.length+' item(s) did not arrive as they were ('+bad.slice(0,3).join(', ')+')');
  if(USER!==a||HOME!==home)return;   /* signed out meanwhile: done again next time */
  for(const r of gone){const x=sums.get(r).own;if(x.o[x.k]===x.v)delete x.o[x.k];snap.delete(r)}
  if(gone.length)logEvt('sys',`${a.n}'s move to the disk: ${gone.length} large file(s) were not there (not in the backup): ${gone.slice(0,3).join(', ')}`);
  /* switch: what was written is the snapshot; the Linux binds */
  a.disk=1;a.oldHome=Date.now();saveUser();
  HD.gen++;HD.acct=acct;HD.snap=snap;
  for(const[r,i]of disk){const s=snap.get(r);if(s&&!s.d&&s.ver==null&&!i.d)s.ver=i.v}
  await rd('home/unlock?'+q+'&session=1',{method:'POST',body:key}).catch(e=>console.warn('home binds',e));
  hdSync();hdBinds();
  logEvt('sys',`${a.n}'s files moved to the disk (${files.length} files, ${dirs.length} folders)`);
  notify('Your files are on the disk','They are kept as files now, encrypted with your account\'s key; Linux apps see your Documents, Pictures, Music and Videos. A copy stays in the old place for 7 days.',{tag:'hdmove'});
 }catch(e){console.warn('home move',e);logEvt('sys',`${a.n}'s files could not be moved to the disk: ${e.message}`);
  /* the folder was unlocked for the move: it is locked again (it stayed readable after sign-out in QEMU t156) */
  rdPost('home/lock?'+q).catch(()=>{});
  notify('Your files stay where they were','Moving them to the disk did not work ('+e.message+'). Nothing was lost; it is tried again at your next sign-in.',{kind:'warn',tag:'hdmove'})}}
{const _hl=homeLoad;homeLoad=async function(pw){
 const a=USER;
 if(RD&&a&&a.r!='guest'&&!a.disk&&!a.fk&&!(await kvGet('home:'+uid()))&&await hdSupported()){a.disk=1;saveUser()}   /* stage 2: new accounts */
 if(RD&&a&&a.r!='guest'&&!a.disk){const r=await _hl.apply(this,arguments);   /* stage 3: accounts from before 1.5.6 */
  if(HOME&&!HOMELOCKED&&await hdSupported())setTimeout(()=>{if(USER===a&&!HD.moving){HD.moving=1;hdMove(a).finally(()=>{HD.moving=0})}},1500);
  return r}
 if(!(RD&&a&&a.r!='guest'&&a.disk))return _hl.apply(this,arguments);
 /* 7 days on the disk: the old record goes */
 if(a.oldHome&&Date.now()-a.oldHome>HD_KEEP){try{await kvDel('home:'+uid())}catch(e){}delete a.oldHome;saveUser()}
 if(!FKRAW){FKRAW=crypto.getRandomValues(new Uint8Array(32));a.fk=await acEnc(PKEY,FKRAW);KEY=await acFkKey(FKRAW);saveUser()}
 HD.gen++;HD.acct=uid();
 let loaded=null,made=false;
 try{made=(await rd('home/unlock?'+hdQ()+'&session=1',{method:'POST',body:await hdKeyHex()})).message=='made';loaded=await hdLoadTree()}
 catch(e){HD.acct=null;notify('Your files could not be opened',e.message+' Nothing was changed; a new empty home is used for this session.',{kind:'error'});HOMELOCKED=true;HOME=defaultHome();fs['C:'].USERS[uname()]=HOME;return}
 /* stage 4: a folder made just now for an account that has a record (a backup restored here, or this account on another
    computer): the record's files are moved in, as for an account from before 1.5.6 */
 if(made&&await kvGet('home:'+uid())){HD.acct=null;a.disk=0;saveUser();const r=await _hl.apply(this,arguments);
  if(HOME&&!HOMELOCKED)setTimeout(()=>{if(USER===a&&!HD.moving){HD.moving=1;hdMove(a).finally(()=>{HD.moving=0})}},1500);return r}
 HD.snap=loaded.snap;HOME=loaded.obj;fs['C:'].USERS[uname()]=HOME;
 if(loaded.rest){const g=HD.gen;setTimeout(()=>hdLoadRest(loaded.rest,g),30)}   /* (1.6.4: every other folder, after the page shows) */
 setTimeout(hdTrashSweep,5000);hdBinds();
 /* a new account's folder: the welcome file, as a home in C: had */
 if(![...HD.snap.values()].some(x=>!x.d))HOME.DOCUMENTS['WELCOME.TXT']=defaultHome().DOCUMENTS['WELCOME.TXT'];
 hdSync()}}
{const _hs=homeSave;homeSave=function(){if(USER&&USER.disk&&RD){if(hdOn())hdSync();return}return _hs.apply(this,arguments)}}
{const _hu=homeUnload;homeUnload=function(){const was=hdOn()?HD.acct:null;if(was)hdSync();const r=_hu.apply(this,arguments);
 if(was){HD.gen++;const q='acct='+encodeURIComponent(was);const c=HD.chain;HD.acct=null;HD.snap=new Map();HD.chain=c.then(()=>rdPost('home/lock?'+q)).catch(e=>console.warn('home lock',e))}return r}}
/* large files in the home open through a /dlf/ link, as large downloads (dl27.js) */
{const _dl=dlLink;dlLink=async function(v){const i=dlRefInfo(v);if(i&&i.p.startsWith(HD_ROOT)){const rest=i.p.slice(HD_ROOT.length),sl=rest.indexOf('/');
  const j=await rd('home/link?acct='+encodeURIComponent(rest.slice(0,sl))+'&path='+encodeURIComponent(rest.slice(sl+1)));return j.url}return _dl.apply(this,arguments)}}

/* ---------- stage 4 ---------- */
/* the Trash's entries for what went to .Trash/<stamp>/ point there now (so Restore finds the files) */
function hdTrashRepoint(acct,from,to){const P=HD_ROOT+acct+'/',a=P+from;let ch=0;
 const fix=v=>{if(typeof v=='string'&&isDlRef(v)){const i=dlRefInfo(v);if(i&&(i.p===a||i.p.startsWith(a+'/'))){ch++;return dlMkRef(P+to+i.p.slice(a.length),i.s,i.av)}return v}
  if(isDir(v)){for(const k in v)v[k]=fix(v[k])}return v};
 if(acct===HD.acct&&Array.isArray(TR)){TR.forEach(e=>{e.v=fix(e.v)});if(ch)try{trSave()}catch(e){}}}
/* .Trash/<stamp> folders nothing points at any more (emptied from the Trash) are deleted */
async function hdTrashSweep(){if(!hdOn())return;const acct=HD.acct;
 try{await HD.chain;const l=await rd('home/list?acct='+encodeURIComponent(acct)+'&path=.Trash');const used=new Set();
  const look=v=>{if(typeof v=='string'&&isDlRef(v)){const m=/\/\.Trash\/([^/]+)\//.exec((dlRefInfo(v)||{}).p||'');if(m)used.add(m[1])}else if(isDir(v))for(const k in v)look(v[k])};
  (TR||[]).forEach(e=>look(e.v));look(HOME);
  for(const i of l.items||[]){const st=i.p.split('/').pop();if(i.d&&!used.has(st))await rdPost('home/delete?acct='+encodeURIComponent(acct)+'&path='+encodeURIComponent(i.p)+'&recover='+encodeURIComponent("the Trash's clean-up")).catch(()=>{})}}catch(e){}}
{const _ts=trSave;trSave=function(){const r=_ts.apply(this,arguments);if(hdOn()){clearTimeout(HD.sw);HD.sw=setTimeout(hdTrashSweep,3000)}return r}}
/* backup: the signed-in account's home goes into the backup as the record a backup always had (encrypted with the
   file key), so "Back up everything" and a restore on another computer keep working; large files are not in it, as
   large downloads never were */
{const _bb=backupBlob;backupBlob=async function(){if(hdOn()&&KEY){await HD.chain;const json=JSON.stringify(HOME);const iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},KEY,new TextEncoder().encode(json));await kvPutNow('home:'+uid(),{v:1,k:'f',iv,ct});
  /* (the record is the backup's copy; a newer one than the move's, which is fine: the disk is what is used) */}
  return _bb.apply(this,arguments)}}
/* administrators: another account's home on the disk, opened with its file key (unwrapped by acct50.js). 1.6.3 Part 25: rudolfd
   answers another account's folder only with an administrator's permission (home/admit: the administrator's own password, checked
   by rudolfd, gives a one-time answer for that account, sent once as t=; it lasts until the folder is locked or the session ends).
   The password is the one just typed at this sign-in (acctKeys, below), held only while acctKeys runs; an administrator who signed
   in without one (a finger) does not see the other accounts' folders on the disk this time. */
{const _ak=acctKeys;acctKeys=async function(a,pw){HD.adm=a&&a.r=='admin'&&pw?{n:a.n,p:pw}:null;try{return await _ak.apply(this,arguments)}finally{HD.adm=null}}}
{const _oh=acOpenHome;acOpenHome=async function(o,f){if(!(RD&&o&&o.disk&&o.id))return _oh.apply(this,arguments);
 try{if(!HD.adm)throw new Error('no administrator password at this sign-in');
  const ad=await rdPost('home/admit?acct='+encodeURIComponent(o.id),JSON.stringify(HD.adm));
  await rd('home/unlock?acct='+encodeURIComponent(o.id),{method:'POST',body:await hdKeyHex(f,o.id)});const t=await hdLoadTree(o.id,ad&&ad.t);
  const nm=acUname(o);fs['C:'].USERS[nm]=t.obj;AC_OTHERS.set(o.id,{a:o,key:await acFkKey(f),name:nm,disk:1,snap:t.snap})}catch(e){console.warn('home (other)',e)}}}
{const _so=acSaveOthers;acSaveOthers=function(){const keep=[];for(const[id,x]of AC_OTHERS)if(x.disk){keep.push([id,x]);AC_OTHERS.delete(id)}
 try{_so.apply(this,arguments)}finally{keep.forEach(([id,x])=>AC_OTHERS.set(id,x))}
 for(const[id,x]of keep){const obj=fs['C:'].USERS[x.name];if(isDir(obj))hdSyncFor(id,obj,x.snap)}}}
{const _ac=acClose;acClose=function(){const locks=[];for(const[id,x]of AC_OTHERS)if(x.disk){const obj=fs['C:'].USERS[x.name];if(isDir(obj))hdSyncFor(id,obj,x.snap);locks.push(id)}
 const r=_ac.apply(this,arguments);if(locks.length){const me=HD.acct;HD.chain=HD.chain.then(async()=>{for(const id of locks)if(id!==me)await rdPost('home/lock?acct='+encodeURIComponent(id)).catch(()=>{})})}return r}}

/* ---------- 1.5.6: Downloads among the binds for Linux apps ----------
   rudolfd binds the account's Downloads at /home/rudolf/Downloads like Documents, once the downloads store (Chromium's
   .incoming, .quarantine, the files Linux apps saved before) has its own bind (GET home: downloadsBound). Until 1.5.6
   linux26's lxSync kept a copy of the Linux owner's C: Downloads at the top of the store; rudolfd tidies it. */
const hdDlLog=m=>{try{window.__rdlog&&window.__rdlog('downloads: '+m)}catch(e){}};   /* kept in /run/rudolf/page.log */
async function hdBinds(){HD.dlb=false;if(!hdOn())return;
 try{const j=await rd('home');HD.dlb=!!(j.downloadsBound&&j.session==HD.acct);if(!HD.dlb)hdDlLog('not bound: '+JSON.stringify({session:j.session,me:HD.acct,bound:j.downloadsBound}))}catch(e){hdDlLog('home: '+e.message)}
}
/* (the top of the store is tidied by rudolfd when Downloads is bound: dl_store_tidy in rudolfd-home.inc; File Explorer
   shows what moved in at the next refresh) */
/* 1.5.7: the Event Viewer's events are kept in the account's folder too (.rudolf/events.log, by rudolfd's home
   append), so they outlast the desktop; events from before sign-in wait (up to 200) until the folder is open */
const EVQ=[];let evT=0,evBusy=0;
function evLine(k,m){return new Date().toISOString()+' '+k+' '+String(m).replace(/\s+/g,' ').slice(0,500)}
function evKick(ms){if(!evT)evT=setTimeout(evFlush,ms||3000)}
async function evFlush(){evT=0;if(!EVQ.length||evBusy)return;if(!hdOn()){evKick(15000);return}
 evBusy=1;const n=EVQ.length,b=EVQ.slice(0,n).join('\n')+'\n';
 try{await rd('home/append?'+hdQ()+'&path='+encodeURIComponent('.rudolf/events.log'),{method:'POST',body:b});EVQ.splice(0,n)}
 catch(e){evKick(60000)}finally{evBusy=0;if(EVQ.length)evKick()}}
if(typeof logEvt=='function'){const _le=logEvt;logEvt=function(k,m){_le(k,m);if(!m)return;EVQ.push(evLine(k,m));if(EVQ.length>200)EVQ.splice(0,EVQ.length-200);evKick()}}
/* 1.5.7 (plan stage 4): a deletion the person asked for is one whose item is in the Trash (same name, same contents);
   any other (the item gone from the desktop's files some other way) is kept in .Recovered for 7 days by rudolfd */
function hdTrashed(r,o){const n=r.split('/').pop();if(!Array.isArray(TR))return false;
 return TR.some(e=>e&&e.n===n&&(o&&o.d?isDir(e.v):typeof e.v=='string'&&o&&e.v===o.v))}
/* the Trash window: "Recovered automatically", what background tasks deleted, with Restore and Delete now */
async function recList(){if(!hdOn())return null;try{return await rd('home/recovered?'+hdQ())}catch(e){return null}}
function recPanel(W){if(!W||!W.body||W.body.querySelector('.recp'))return;const box=document.createElement('div');box.className='recp';box.hidden=true;
 box.style.cssText='border-top:1px solid rgba(128,128,128,.3);max-height:40%;overflow:auto;padding:4px 6px';
 const st=W.body.querySelector('.st');W.body.insertBefore(box,st||null);
 const draw=async()=>{const j=await recList();const it=(j&&j.items)||[];box.hidden=!it.length;if(!it.length){box.replaceChildren();return}
  box.innerHTML=ttUi`<b>Recovered automatically</b> <small style='color:#6b7280'>deleted by Rudolf OS, not by you; kept ${j.days||7} days</small>${it.map((x,i)=>ttUi`<div class='tr-row rec' data-i='${i}' style='display:flex;gap:8px;align-items:center'><span>${x.d?'📁':'📄'}</span><b>${x.name}</b><i style='flex:1'>${x.from.split('/').slice(0,-1).join('\\')||'Home'}</i><em>${fmtB(x.s)}</em><small title='${x.why}'>${new Date(x.at*1000).toLocaleString()}</small><button class='rr'>Restore</button><button class='rf'>Delete now</button></div>`)}`;
  box.querySelectorAll('.tr-row.rec').forEach(r=>{const x=it[+r.dataset.i];r.title='Deleted by '+x.why;
   r.querySelector('.rr').onclick=async()=>{try{const o=await rdPost('home/restore?'+hdQ()+'&id='+encodeURIComponent(x.id));notify('Restored',x.name+' is back in '+(o&&o.path||x.from));await hdRefresh()}catch(e){notify('Not restored',e.message,{kind:'error'})}draw()};
   r.querySelector('.rf').onclick=async()=>{if(!await recAsk('Delete '+x.name+' now? It cannot be brought back.'))return;try{await rdPost('home/forget?'+hdQ()+'&id='+encodeURIComponent(x.id))}catch(e){notify('Not deleted',e.message,{kind:'error'})}draw()}})};
 W.recDraw=draw;draw()}
{const _tr=trash;trash=function(){const r=_tr.apply(this,arguments);try{recPanel(wins.filter(w=>w.body&&w.body.querySelector('.tl')&&w.body.querySelector('.em')).at(-1))}catch(e){}return r};A.trash=trash}
function recAsk(msg){return new Promise(res=>{const o=document.createElement('div');o.className='rmodal';o.innerHTML=ttUi`<div class='rmbox' role='alertdialog'><p></p><div class='rmrow'><button class='no'>Cancel</button><button class='ok pri'>Delete now</button></div></div>`;
 o.querySelector('p').textContent=msg;const done=v=>{o.remove();res(v)};o.querySelector('.no').onclick=()=>done(false);o.querySelector('.ok').onclick=()=>done(true);document.body.appendChild(o);o.querySelector('.no').focus()})}

/* 1.6.4 (the owner's father, the HP desktop, 2026-12-21: Notepad showed a 49-byte index.html as `rudolfdisk:{"p":…,"s":49,…}`, and a
   Save there would have written that line over the page). A small file past the first HD_EAGER read at sign-in -- or one a Linux app
   made since -- is kept as a reference like a large one; the editors were handed the reference as if it were the file's text. Now a
   small reference in the account's folder is read from the disk and put in its place (the snapshot too, at the version it had, so
   nothing is written back and the 15 s re-read leaves it) before any app opens it: File Explorer's Open, Open with and default apps,
   launchWith, and the editors' own Open (doctabs59.js). Large files stay references and open read-only as before (dl27.js dlOpen). */
function hdSmallRef(v){const r=typeof v=='string'&&hdOn()?hdRefRel(v):null;if(r==null)return null;const i=dlRefInfo(v);return i&&!hdLarge({p:r,s:+i.s||0})?r:null}
const HD_FILLING=new Map();
function hdFill(path){const v=node(path),r=hdSmallRef(v);if(r==null)return Promise.resolve(false);const key=HD.acct+'|'+r;
 if(HD_FILLING.has(key))return HD_FILLING.get(key);
 const acct=HD.acct,gen=HD.gen,p=(async()=>{let val;try{val=hdValue(path.at(-1),await hdRead(r,acct))}catch(e){return false}
  if(HD.gen!==gen||HD.acct!==acct)return false;const d=dirOf(path);if(!isDir(d)||d[path.at(-1)]!==v)return false;   /* (moved or changed meanwhile: left alone) */
  d[path.at(-1)]=val;const s=HD.snap.get(r);HD.snap.set(r,{v:val,ver:s?s.ver:undefined});return true})().finally(()=>HD_FILLING.delete(key));
 HD_FILLING.set(key,p);return p}
const hdFillThen=(path,f)=>{try{if(path&&hdSmallRef(node(path))!=null)return hdFill(path).then(()=>f())}catch(e){}return f()};
{const _op=openPath;openPath=function(path){const a=arguments,t=this;return hdFillThen(path,()=>_op.apply(t,a))}}
{const _lw=launchWith;launchWith=function(k,p){const a=arguments,t=this;return hdFillThen(p,()=>_lw.apply(t,a))}}
OPENERS.forEach(o=>{if(typeof o[4]=='function'){const f=o[4];o[4]=p=>hdFillThen(p,()=>f(p))}});
