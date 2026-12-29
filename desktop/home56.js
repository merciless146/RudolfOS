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
/* (1.6.5 Part 18, item 7) the home's own folders are DOCUMENTS here and Documents on the disk, so a folder or file called "Documents" put into the
   home was one with it there: written into it, over the files of the same names. hdTwin(d, name): the key a home folder d has that name's
   place on the disk by already, or null. uniq (base_v24.html) takes such a name for taken; hdTwins: before every save, for what did not ask */
function hdTwin(d,name){if(!Object.prototype.hasOwnProperty.call(HD_TOPR,name)||typeof hdOn!='function'||!hdOn())return null;const k=HD_TOPR[name];if(k===name||!d||!Object.prototype.hasOwnProperty.call(d,k))return null;
 if(d===HOME)return k;const U=fs['C:']&&fs['C:'].USERS;return U&&typeof AC_OTHERS=='object'&&[...AC_OTHERS.values()].some(x=>x.disk&&U[x.name]===d)?k:null}
function hdTwins(d){for(const n of Object.keys(HD_TOPR))if(Object.prototype.hasOwnProperty.call(d,n)&&hdTwin(d,n)!=null){const v=d[n];delete d[n];d[uniq(d,n)]=v}}
const hdRel=parts=>parts.map((x,i)=>i==0&&HD_TOP[x]?HD_TOP[x]:x).join('/');
/* (review of #1494) a name on the disk that the page's folders cannot hold: left out of the listing, as names starting with a dot are
   (never changed or deleted on the disk: what is not listed is not compared) */
const hdHid=x=>x.startsWith('.')||x==='__proto__';
/* (1.6.5 Part 18 item 4b) a folder from the disk keeps the disk's date (mtime165.js hdDm) */
const hdDmS=(o,i)=>typeof hdDm=='function'?hdDm(o,i):o;
/* 1.6.5 (the review of #1578): the page leaves out names with a dot and links, so a folder made anew from what the page knows is not the whole
   folder. SNAP.at: a folder's object -> its place on the disk, so that a folder with another name or in another place is found by its object and
   renamed on the disk, whole (hdSyncFor, 'mv'). HD.tdk: a folder in the Trash -> its place in .Trash, for the way back */
const hdAt=(snap,o,rel)=>{if(snap&&o&&typeof o=='object')(snap.at||(snap.at=new WeakMap())).set(o,rel);return o};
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
   cut short ("more") is never taken for files deleted (hdRefresh), and System health says once that the home has more than that
   (hdTooBig). Since the functions check of 2026-12-24 a folder the listing did not reach is "not read yet" and read when opened, the
   desktop's own ones too (until then those were called empty); only one folder of over 200,000 items is shown in part, and File Explorer
   says so there, with both numbers (HD.part, hdPartSaid). */
function hdTooBig(acct){if(HD.bigSaid===acct)return;HD.bigSaid=acct;
 try{hlNote('account','This account\'s folder has more than 200,000 files and folders, so it is not read at once: File Explorer reads each folder when you open it. A single folder with more than 200,000 items is shown in part, and says so there. What another program changes in a folder you already opened may show only after the next sign-in. Nothing is deleted.')}catch(e){}
 try{logEvt('sys','Home folder: more than 200,000 items; each folder is read when it is opened')}catch(e){}}
/* 1.6.4 (the owner's Vivobook, 2026-12-20: every File Explorer window took 6 s to open on the native desktop, where each window is a
   page that reads the account's folder before it shows, and that folder held a project folder of 238,334 files): the desktop's own
   folders and the files at the top first (part=first), the page shows; every other folder after (since track A2 item 7(a): each
   listed at the top and read when a window opens it, below). An administrator's one-time answer (adm) is good for one request: that
   tree comes whole, as before. */
/* a listing cut short: rudolfd walks depth first, a folder before what is in it, so only the folders on the way to the last entry it gave
   (that one too, if it is a folder) are not whole; every other folder it gave is. Those folders' paths */
function hdCutAt(items){const c=new Set(),L=items.length&&items[items.length-1].p;if(L){const q=L.split('/');for(let k=1;k<=q.length;k++)c.add(q.slice(0,k).join('/'))}return c}
/* folders shown in part (the folder's object -> {all: how many items it has on the disk, 0 not known}), and that in words, or '' */
HD.part=new WeakMap();
function hdPartSaid(o){const p=isDir(o)&&HD.part.get(o);if(!p)return'';const n=Object.keys(o).length;
 return'This folder is too large to be shown whole: '+(p.all>n?n.toLocaleString('en-US')+' of its '+p.all.toLocaleString('en-US')+' items are listed.':'only '+n.toLocaleString('en-US')+' of its items are listed.')+' The others are on the disk, unchanged.'}
async function hdLoadTree(acct,adm){acct=acct||HD.acct;const base='home/tree?acct='+encodeURIComponent(acct)+'&nodot=1'+(adm?'&t='+encodeURIComponent(adm):''),split=!adm&&acct===HD.acct;   /* (another account's always whole: "not read yet" is kept for the signed-in one alone) */
 const t=await rd(base+(split?'&part=first':''));const obj={},snap=new Map(),cut=t.more?hdCutAt(t.items||[]):null;if(t.more)hdTooBig(acct);
 const items=(t.items||[]).filter(i=>!i.p.split('/').some(hdHid));
 items.sort((a,b)=>a.p.length-b.p.length);
 const put=(parts,v)=>{let o=obj;for(const x of parts.slice(0,-1)){if(!isDir(o[x]))o[x]={};o=o[x]}o[parts.at(-1)]=v};
 for(const i of items)if(i.d){put(hdParts(i.p),hdDmS({},i));snap.set(i.p,{d:1})}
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
 /* (track A2 item 7(a)) every other folder at the top: listed (one level), each kept as "not read yet" until a window opens it */
 if(split){HD.lzo=new Map();
  /* (the functions check of 2026-12-24) the desktop's own folders hold more than one listing: those it did not reach whole are not read yet
     either (Downloads was shown as empty when Documents alone passed the limit) */
  if(cut)for(const i of items)if(i.d&&cut.has(i.p)){let o=obj;for(const x of hdParts(i.p))o=o[x];hdLzMark(o,i.p,snap)}
  try{const l=await rd('home/list?acct='+encodeURIComponent(acct)+'&nodot=1');if(l.more){hdTooBig(acct);HD.part.set(obj,{all:+l.total||0})}
   for(const i of l.items||[]){if(i.p.includes('/')||hdHid(i.p)||snap.has(i.p))continue;const nm=hdParts(i.p)[0];
    if(!i.d){if(cut&&!hdOwn(obj,nm)){const v=hdRef(i.p,i.s,acct);obj[nm]=v;snap.set(i.p,{v,ver:i.v})}continue}
    if(hdLzZone(i.p)?hdOwn(obj,nm):!cut)continue;
    obj[nm]=hdLzMark(hdDmS(isDir(obj[nm])?obj[nm]:{},i),i.p,snap)}
   /* (their own names read now, one level: the desktop, the apps and C:\ look into them without File Explorer) */
   if(cut)for(const r of HD_FIRST){const o=HD.lzo.get(r);if(!o)continue;const j=await rd('home/list?acct='+encodeURIComponent(acct)+'&nodot=1&path='+encodeURIComponent(r));
    hdLzFill(o,r,j.items||[],acct,false,snap);if(j.more)HD.part.set(o,{all:+j.total||0});else{HD.lz.delete(o);HD.lzo.delete(r);snap.set(r,{d:1})}}}
  catch(e){console.warn('home (the other folders)',e)}}   /* (not listed: the 15 s re-read adds them, as folders not read yet) */
 /* (another account's folder, read once: what the listing did not reach is said where it is missing) */
 else if(cut){const P=o=>HD.part.set(o,{all:0});P(obj);for(const i of items)if(i.d&&cut.has(i.p)){let o=obj;for(const x of hdParts(i.p))o=o[x];P(o)}
  HOMESUB.forEach(s=>{if(!snap.has(hdRel([s])))P(obj[s])})}
 for(const[r,x]of hdWalk(obj,[],new Map()))if(x.d)hdAt(snap,x.o,r);
 return {obj,snap}}
/* 1.6.4, track A2 item 7(a) (docs/plan-1.6.4.md; the owner's suggestion of 2026-12-21: "read folders as they are opened instead of the
   whole home"; the owner's Vivobook: a project folder of 238,334 files made every page hold 159 MB, and every save and 15 s re-read froze
   it 0.57 s). Until now every folder outside the desktop's own came at sign-in, whole (part=rest). Now such a folder is kept in C: as
   "not read yet" (HD.lz: the folder's object; HD.lzo: its place on the disk -> that object; the snapshot {d:1,u:1}: what is in it is not
   known) and read, one level, through rudolfd's home/list (no new request) when a window opens it (hdOpen: File Explorer, the chooser,
   the address bar, Recent); its sub-folders are kept "not read yet" in turn. What needs a folder whole (Copy, Compress, Download, search)
   reads it whole first (hdAll, home/tree of that folder). The desktop's own folders (rudolfd's HOME_FIRST) are read whole as before.
   A save never takes a folder not read yet for empty or deleted (hdSyncFor): what is in it is not in the snapshot, so nothing of it is
   compared; one moved or renamed in C: (the same folder, by its object) is moved on the disk (home/rename), whole; one replaced by
   another folder of the same name stands for the one on the disk; one taken out of C: (deleted, to the Trash or for good) goes to the
   account's .Trash on the disk, never deleted outright, and is read there whole, so the Trash's Restore brings back what was in it. The
   15 s re-read adds nothing below a folder not read yet, and a new folder outside the desktop's own as one not read yet. */
const hdOwn=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);   /* (a folder named "constructor" is a name like any) */
const HD_FIRST=new Set(['Desktop','Documents','Downloads','Music','Pictures','Videos','Games','Drive C','Programs']);   /* (rudolfd's HOME_FIRST) */
HD.tdk=new WeakMap();HD.lz=new WeakSet();HD.lzo=new Map();HD.lzTry=new WeakMap();HD.lzRun=new Map();
const hdLzZone=rel=>!HD_FIRST.has(rel.split('/')[0]);
function hdLzMark(o,rel,snap){HD.lz.add(o);HD.lzo.set(rel,o);(snap||HD.snap).set(rel,{d:1,u:1});return o}
const hdUnread=v=>isDir(v)&&HD.lz.has(v);
/* a C: path inside the signed-in account's home -> its parts below the home (null outside it) */
function hdHomeParts(path){if(!hdOn()||!Array.isArray(path)||path[0]!=='C:'||path[1]!=='USERS'||path.length<3)return null;return node(path.slice(0,3))===HOME?path.slice(3):null}
const hdCPath=parts=>homePath().concat(parts);
/* the first folder not read yet on the way to path (path itself included), or null. (One shown in part was read as far as rudolfd lists it: it
   stays "not read yet" for all else, so it is moved, renamed and put in the Trash whole, on the disk, and is never copied short) */
function hdNeeds(path){const h=hdHomeParts(path);if(!h||!HD.lzo.size)return null;let o=HOME;for(const x of h){if(!isDir(o))return null;o=o[x];if(o===undefined)return null;if(hdUnread(o)&&!HD.part.has(o))return o}return null}
/* a window's state for that folder: being read, or could not be read (said for 5 s; the next draw after tries again) */
function hdTried(o){const t=o&&HD.lzTry.get(o);if(!t)return null;if(t.err&&Date.now()-t.t>5000){HD.lzTry.delete(o);return null}return t}
/* what a listing of the disk brings into a folder: what the page has is kept (never replaced); folders below one level kept "not read
   yet" (deep: read whole, as far as the listing went); snap null: a folder out of C: (the Trash's), nothing recorded */
function hdLzFill(o,rel,items,acct,deep,snap){const at=new Map([[rel,o]]),P=rel?rel+'/':'';let n=0;
 const cutAt=deep==='cut'?hdCutAt(items):null,whole=r=>deep==='full'||deep==='cut'&&!cutAt.has(r);
 items=items.filter(i=>i.p.startsWith(P)&&i.p!==rel&&!i.p.slice(P.length).split('/').some(hdHid)).sort((a,b)=>a.p.length-b.p.length);
 for(const i of items){const k=i.p.lastIndexOf('/'),d=at.get(k<0?'':i.p.slice(0,k));if(!d)continue;const nm=k<0?hdParts(i.p)[0]:i.p.slice(k+1),cur=hdOwn(d,nm)?d[nm]:undefined;
  if(i.d){if(isDir(cur)){hdDmS(cur,i);if(!deep)continue;at.set(i.p,cur);if(HD.lz.has(cur)&&whole(i.p)){HD.lz.delete(cur);HD.part.delete(cur);HD.lzo.delete(i.p);if(snap)snap.set(i.p,{d:1})}continue}
   if(cur!==undefined||snap&&snap.has(i.p))continue;   /* (the page's own; or one the page has taken away, its deletion not written yet) */
   const c=hdAt(snap,hdDmS({},i),i.p);d[nm]=c;n++;
   if(deep)at.set(i.p,c);if(snap){if(whole(i.p))snap.set(i.p,{d:1});else hdLzMark(c,i.p,snap)}}
  else{if(cur!==undefined||snap&&snap.has(i.p))continue;const v=hdRef(i.p,i.s,acct);d[nm]=v;if(snap)snap.set(i.p,{v,ver:i.v});n++}}
 return n}
/* a folder read (the home itself: rel '') read whole, in one request: what it has not got added, the folders not read yet in it read */
async function hdTreeAt(rel){const acct=HD.acct,gen=HD.gen;
 try{if(typeof fsDirty!='undefined'&&fsDirty)fsFlush();await HD.chain;if(gen!==HD.gen||!hdOn())return false;
  const o=rel?node(hdCPath(hdParts(rel))):HOME;if(!isDir(o)||HD.lz.has(o)||rel&&!(HD.snap.get(rel)||{}).d)return false;
  const j=await rd('home/tree?acct='+encodeURIComponent(acct)+'&nodot=1'+(rel?'&path='+encodeURIComponent(rel):''));
  if(gen!==HD.gen||HD.acct!==acct||(rel?node(hdCPath(hdParts(rel))):HOME)!==o)return false;if(j.more)hdTooBig(acct);
  hdLzFill(o,rel,j.items||[],acct,j.more?'cut':'full',HD.snap);
  return true}catch(e){console.warn('home (a folder read whole)',e);return false}}
/* one folder not read yet, read (one level, or whole): parts below the home; true when it is read */
function hdReadOne(parts,o,whole){const run=HD.lzRun.get(o);if(run)return whole?run.then(()=>HD.lz.has(o)?hdReadOne(parts,o,whole):true):run;
 const acct=HD.acct,gen=HD.gen;if(!HD.lzTry.has(o))HD.lzTry.set(o,{t:Date.now()});
 const pr=(async()=>{try{
   if(typeof fsDirty!='undefined'&&fsDirty)fsFlush();await HD.chain;   /* (a move or rename of it written first) */
   if(gen!==HD.gen||!hdOn())return false;if(!HD.lz.has(o))return true;
   const rel=hdRel(parts),s=HD.snap.get(rel);if(!s||!s.u||HD.lzo.get(rel)!==o||node(hdCPath(parts))!==o)throw new Error('it was moved or changed meanwhile');
   const aq='?acct='+encodeURIComponent(acct)+'&nodot=1&path='+encodeURIComponent(rel),j=await rd(whole?'home/tree'+aq:'home/list'+aq);   /* (each request written whole: winapi.py reads them) */
   if(gen!==HD.gen||HD.acct!==acct||!HD.lz.has(o))return !HD.lz.has(o);
   if(HD.lzo.get(rel)!==o){HD.lzTry.delete(o);return false}   /* (moved while it was read: read again where it is) */
   if(j.more)hdTooBig(acct);
   hdLzFill(o,rel,j.items||[],acct,whole?(j.more?'cut':'full'):false,HD.snap);
   HD.lzTry.delete(o);
   /* (read whole but cut short inside it: it stays "not read yet" for what lies past the cut; opened, it is read one level, as any) */
   if(whole&&j.more&&(j.items||[]).length)return false;
   if(j.more){HD.part.set(o,{all:+j.total||0});return true}   /* (more in this one folder than rudolfd lists: shown in part, which hdPartSaid says) */
   HD.part.delete(o);HD.lz.delete(o);HD.lzo.delete(rel);HD.snap.set(rel,{d:1});return true}
  catch(e){HD.lzTry.set(o,{t:Date.now(),err:e.message||String(e)});return false}
  finally{HD.lzRun.delete(o)}})();
 HD.lzRun.set(o,pr);return pr}
/* every folder not read yet on the way to path, and path itself, read (one level each): the path with its names as they are (a name
   typed in another case, as the address bar upper-cases a name it cannot find yet), or null if it is not there or could not be read */
async function hdReach(path){const h0=hdHomeParts(path);if(!h0)return node(path)!==undefined?path:null;
 const h=h0.slice();let o=HOME;
 for(let i=0;i<=h.length;i++){if(HD.lz.has(o)&&!HD.part.has(o)&&!await hdReadOne(h.slice(0,i),o))return null;if(i==h.length)break;if(!isDir(o))return null;
  let k=h[i];if(!Object.prototype.hasOwnProperty.call(o,k)){const U=k.toUpperCase();k=Object.keys(o).find(x=>x.toUpperCase()===U);if(k===undefined)return null;h[i]=k}o=o[k]}
 return path.slice(0,path.length-h0.length).concat(h)}
const hdOpen=async path=>!!(await hdReach(path));
/* a folder whole: every folder not read yet in it (path above the home: the whole home), each read through one home/tree; true when
   every one could be read */
async function hdAll(path){if(!hdOn()||!HD.lzo.size||!Array.isArray(path))return true;const h=hdHomeParts(path);let pre;
 if(h)pre=hdRel(h);else if(path[0]==='C:'&&(path.length==1||path.length==2&&path[1]==='USERS'))pre='';else return true;
 let good=true;
 /* (many folders not read yet in it -- a project's packages: the folder itself, whole, in one request) */
 const under=[...HD.lzo.keys()].filter(r=>!pre||r===pre||r.startsWith(pre+'/'));if(!under.length)return true;
 if(under.length>8&&!under.includes(pre))await hdTreeAt(pre);
 for(let round=0;round<20;round++){
  const L=[...HD.lzo.keys()].filter(r=>!pre||r===pre||r.startsWith(pre+'/')).sort((a,b)=>a.length-b.length),tops=[];
  for(const r of L)if(!tops.some(t=>r.startsWith(t+'/')))tops.push(r);
  if(!tops.length)return good;let k=0,fail=0;
  const work=async()=>{while(k<tops.length){const r=tops[k++],o=HD.lzo.get(r);if(!o)continue;if(!await hdReadOne(hdParts(r),o,true)&&HD.lzo.get(r)===o)fail++}};
  await Promise.all([work(),work(),work(),work()]);   /* (four at a time) */
  if(fail){good=false;if(fail==tops.length)return false}}
 return good}
/* 1.6.4 (the functions check of 2026-12-24, F2: Settings > Storage called full folders "0 file(s), 0 B") what is in the folders not read yet,
   counted on the disk (rudolfd's home/tree, one folder at a time) and not kept in the page: only the numbers are, for 10 minutes. A folder past
   rudolfd's 200,000 entries is counted on from where that stopped; more: one that could not be counted to its end even so. */
HD.cnt=new WeakMap();   /* (folder object -> {files,dirs,bytes,more,t}, or {err,t}) */
function hdCounted(o){const c=HD.cnt.get(o);return c&&!c.err&&Date.now()-c.t<(c.files?6e5:3e4)?c:null}   /* (an empty one: for half a minute only, something may be put in it) */
async function hdCountAt(rel,depth){const acct=HD.acct,gen=HD.gen,q='acct='+encodeURIComponent(acct)+'&nodot=1&path='+encodeURIComponent(rel);
 const same=()=>{if(gen!==HD.gen||acct!==HD.acct)throw new Error('signed out')},sum=(l,all)=>{const r={files:0,dirs:0,bytes:0,more:false};for(const i of l)if(i.d){if(all)r.dirs++}else{r.files++;r.bytes+=+i.s||0}return r};
 const j=await rd('home/tree?'+q);same();const T=j.items||[],r=sum(T,true);if(!j.more||!T.length){r.more=!!j.more;return r}
 /* (cut short: rudolfd walks depth first, so what it did not reach is beside the folders on the way to its last entry, or in that one) */
 if(depth>=12){r.more=true;return r}
 const seen=new Set(T.map(i=>i.p)),L=T[T.length-1],up=[rel];let at=rel;for(const x of L.p.slice(rel.length+1).split('/')){at+='/'+x;if(at!==L.p||L.d)up.push(at)}
 for(const f of up){const l=await rd('home/list?acct='+encodeURIComponent(acct)+'&nodot=1&path='+encodeURIComponent(f));same();if(l.more)r.more=true;
  for(const i of l.items||[]){if(seen.has(i.p))continue;if(!i.d){r.files++;r.bytes+=+i.s||0;continue}
   const c=await hdCountAt(i.p,depth+1);r.files+=c.files;r.dirs+=c.dirs+1;r.bytes+=c.bytes;r.more=r.more||c.more}}
 return r}
/* a folder's numbers with the folders not read yet in it counted (each: called after each one); unread above 0: some could not be */
async function hdCount(path,each){const v=node(path);if(!isDir(v))return null;const st=folderStats(v),h=hdHomeParts(path);if(!st.unread)return st;
 if(hdOn()&&HD.lzo.size&&(h||path.length<3)){
  if(typeof fsDirty!='undefined'&&fsDirty)fsFlush();await HD.chain;   /* (a move or rename of it written first) */
  const pre=h?hdRel(h):'',L=[...HD.lzo].filter(([r])=>!pre||r===pre||r.startsWith(pre+'/'));
  for(const[r,o]of L){if(hdCounted(o)||HD.lzo.get(r)!==o)continue;
   try{HD.cnt.set(o,Object.assign(await hdCountAt(r,0),{t:Date.now()}))}catch(e){HD.cnt.set(o,{err:1,t:Date.now()})}
   if(each)each()}}
 return folderStats(v)}
/* one line of Settings > Storage's "Your home folder": [files, size], in words (the native page shows the same words) */
function hdRow(v){if(!isDir(v))return['1 file(s)',fmtB(sizeOf(v))];const st=folderStats(v),e=HD.cnt.get(v);
 if(hdPart(v,st))return[e&&e.err&&Date.now()-e.t<6e4?'Could not be counted':'Not counted yet','—'];
 const p=st.unread?'at least ':st.more?'more than ':'';return[p+st.files+' file(s)',p+fmtB(st.bytes)]}
/* the counts kept for another page (the native desktop's hidden page is not always the same one): by place on the disk */
function hdCntOut(){const o={};for(const[r,f]of HD.lzo){const c=hdCounted(f);if(c)o[r]=c}return o}
function hdCntIn(o){if(o&&typeof o=='object')for(const[r,f]of HD.lzo)if(!HD.cnt.get(f)&&hdOwn(o,r)&&o[r])HD.cnt.set(f,o[r])}
/* the Terminal's Command Prompt: a command about a folder not read yet reads it first (DIR said "0 file(s)", RD took a full folder for an empty
   one and removed it). The paths a line names, those read on the way; null when there is nothing to read. only: the folder a name is in, not
   what the name itself holds (REN, MD, mv, rm: moved or removed whole, as they are). A small file kept as a reference is filled in, so TYPE and cat show its text */
function hdToRead(args,cwd,only){if(!hdOn())return null;const L=['.',...args].map((x,i)=>{const p=resolve(String(x),cwd);return only&&i?p.slice(0,-1):p}).filter(p=>hdNeeds(p)||!only&&hdSmallRef(node(p))!=null);
 return L.length?(async()=>{for(const p of L){if(hdNeeds(p)){await hdReach(p);if(hdNeeds(p))return false}if(!only)await hdFill(p)}return true})():null}
function hdTermReady(line,cwd){const[c,...a]=String(line).trim().split(/\s+/),U=c.toUpperCase();if(/^(|HELP|VER|CLS|ECHO|DATE|TIME|BLOCKLUA|EXPLORER|EXIT)$/.test(U))return null;return hdToRead(a.filter(x=>x[0]!='-'),cwd,/^(REN|MD)$/.test(U))}
/* everything in the home now: rel → value (folders: {d:1}) */
function hdWalk(o,parts,out){for(const k in o){const v=o[k],p=parts.concat(k),rel=hdRel(p);if(isDir(v)){out.set(rel,{d:1,o:v});hdWalk(v,p,out)}else if(typeof v=='string')out.set(rel,{v,o,k})}return out}
/* (track A2 item 7(a)) a folder moved on the disk: the references in what the page has of it point to where it went (the snapshot's too) */
function hdRepoint(acct,o,from,to,snap){const P=HD_ROOT+acct+'/',a=P+from;
 const fix=v=>{const i=typeof v=='string'&&isDlRef(v)&&dlRefInfo(v);return i&&i.p.startsWith(a+'/')?dlMkRef(P+to+i.p.slice(a.length),i.s,i.av):v};
 const walk=d=>{for(const k in d){const v=d[k];if(isDir(v))walk(v);else{const nv=fix(v);if(nv!==v)d[k]=nv}}};walk(o);
 for(const[k,x]of snap)if((k===to||k.startsWith(to+'/'))&&x.v){const nv=fix(x.v);if(nv!==x.v)x.v=nv}}
/* write what changed since the snapshot (the comparison is made now; the writes follow in order) */
function hdSync(){if(!hdOn())return HD.chain;return hdSyncFor(HD.acct,HOME,HD.snap)}
/* stage 4: any account's home (the signed-in one, or one an administrator has open) */
function hdSyncFor(acct,home,old){hdTwins(home);const now=hdWalk(home,[],new Map());
 const ops=[];
 /* (track A2 item 7(a)) folders not read yet, found by their object: still in place; moved or renamed (moved on the disk, whole, before
    anything is written into where it went); another folder in its place (that one stands for the disk's); out of C: (to the .Trash) */
 const lzMv=[],lzTo=[],lzSkip=[];
 /* what went away: a folder the person put in the Trash goes to .Trash whole, whatever is in it (1.6.5; its place there: dk), and so does what
    holds large files (references), so the Trash can give it back, or a folder not read yet (that one is read there; un: one whose object is not
    known: never deleted outright either). The rest is deleted: small files are kept in the Trash's own record; anything else is kept in .Recovered */
 const inR=(k,r)=>k===r||k.startsWith(r+'/'),objs=new Set();for(const x of now.values())if(x.d)objs.add(x.o);
 const goOp=r=>{const isD=!!old.get(r).d,L=[...old].filter(([k])=>inR(k,r)),un=L.filter(([,x])=>x.u);
  const lz=acct===HD.acct?un.map(([k])=>({r:k,o:HD.lzo.get(k)})).filter(x=>x.o&&!objs.has(x.o)):[];
  const te=acct===HD.acct&&isD&&old.at&&Array.isArray(TR)?TR.find(e=>e&&isDir(e.v)&&old.at.get(e.v)===r):null;
  if(!te&&!un.length&&!L.some(([,x])=>!x.d&&hdRefRel(x.v,acct)!=null))return{t:'del',r,d:isD,rec:!isD&&hdTrashed(r,old.get(r))?'':'the desktop, without going to the Trash'};
  const stamp=Date.now().toString(36)+Math.random().toString(36).slice(2,6);if(te){const to='.Trash/'+stamp+'/'+r.split('/').pop();HD.tdk.set(te.v,{to,was:r});hdAt(old,te.v,to)}
  return{t:'trash',r,stamp,lz:lz.length?lz:null,te}};
 const goSnap=op=>{for(const k of[...old.keys()])if(inR(k,op.r))old.delete(k);if(op.lz)op.lz.forEach(x=>{if(HD.lzo.get(x.r)===x.o)HD.lzo.delete(x.r)})};
 /* (1.6.5) folders with another name or in another place now, or put back from the Trash, the outermost first, each found by its object (hdAt)
    and renamed on the disk, whole, with what the page does not show; a folder that is new is made in its turn. The snapshot follows at once,
    so what is below compares with the disk as it will be then. Not when another folder has its old place: then what the page knows of
    it is written anew, as before, and the old one stays */
 if(old.at){const at=o=>old.at.get(o),put=(f,to)=>{const P=f+'/';for(const[k,x]of[...old])if(inR(k,f)){old.delete(k);old.set(to+k.slice(f.length),x)}
   if(acct===HD.acct)for(const[k,x]of[...HD.lzo])if(inR(k,f)){HD.lzo.delete(k);HD.lzo.set(to+k.slice(f.length),x)}
   const mv=o=>{const a=at(o);if(a!==undefined&&inR(a,f))hdAt(old,o,to+a.slice(f.length))};objs.forEach(mv);if(Array.isArray(TR))TR.forEach(e=>{if(e&&isDir(e.v))mv(e.v)})};
  const cand=[...now].filter(([r,x])=>x.d&&(!old.has(r)||at(x.o)!==undefined&&at(x.o)!==r)).sort((a,b)=>a[0].length-b[0].length);
  const par=r=>r.slice(0,Math.max(0,r.lastIndexOf('/')));
  for(const[r,x]of cand){const f=at(x.o),w=f!==undefined&&f!==r?old.get(f):null,tr=acct===HD.acct?HD.tdk.get(x.o):null,P=par(r);if(P&&!(old.get(P)||{}).d)continue;
   const can=w&&w.d&&!now.has(f)&&!inR(r,f)&&(!w.u||acct===HD.acct&&HD.lzo.get(f)===x.o);
   if(old.has(r)){   /* (another folder had this name: it went, nothing of it is anywhere else) */
    if(!can&&!tr||[...objs].some(o=>o!==x.o&&at(o)!==undefined&&inR(at(o),r)))continue;const g=goOp(r);g.done=1;ops.push(g);goSnap(g)}
   if(can){ops.push({t:w.u?'lzmv':'mv',r,from:f,o:x.o,done:1});put(f,r);continue}
   if(tr){ops.push({t:'mv',r,from:tr.to,o:x.o,was:tr.was,done:1});HD.tdk.delete(x.o);
    /* (a reference is there already; a small file's text is written over what is there; what is new in it is made) */
    for(const[k,y]of now)if(inR(k,r)&&!old.has(k)){if(y.d){const a=at(y.o);if(k===r||a!==undefined&&inR(a,tr.to))old.set(k,{d:1})}
     else{const a=hdRefRel(y.v,acct);if(a==null)old.set(k,{v:null,ver:null});else if(inR(a,tr.to)||inR(a,tr.was))old.set(k,{v:y.v,ver:null})}}
    continue}
   if(!old.has(r)&&!(HD.lz.has(x.o)&&HD.lzo.size)){ops.push({t:'mkdir',r,done:1});old.set(r,{d:1})}}}
 if(acct===HD.acct&&HD.lzo.size){const where=new Map();for(const[r,x]of now)if(x.d&&HD.lz.has(x.o)){const a=where.get(x.o);if(a)a.push(r);else where.set(x.o,[r])}
  for(const[r]of[...old].filter(x=>x[1].u).sort((a,b)=>a[0].length-b[0].length)){const o=HD.lzo.get(r),at=(o&&where.get(o))||[];if(!o||at.includes(r))continue;const n=now.get(r);
   if(lzMv.some(m=>r.startsWith(m.from+'/')&&at.includes(m.r+r.slice(m.from.length))))continue;   /* (in a folder that is moved whole: it goes with it) */
   if(at.length&&!old.has(at[0])){lzMv.push({t:'lzmv',r:at[0],from:r,o,again:!!(n&&n.d)});lzTo.push(at[0]);lzSkip.push(r);continue}
   if(n&&n.d){if(!HD.lz.has(n.o)){HD.lz.add(n.o);HD.lzo.set(r,n.o)}continue}
   }}   /* (gone: goOp) */
 /* (a folder not read yet can hold what the page knows of it already, one shown in part above all: what is as it was goes with the folder, and was
    copied again from its old place, which was no longer there) */
 const lzWas=r=>{for(const m of lzMv)if(r.startsWith(m.r+'/')){const x=old.get(m.from+r.slice(m.r.length));if(x)return x}};
 const lzIn=(r,L)=>L.some(p=>r===p||r.startsWith(p+'/'));
 /* folders first (by depth), then files, then what went away (deepest first; a folder's files go with it) */
 const mk=[...now.keys()].filter(r=>now.get(r).d&&!old.has(r)&&!lzTo.includes(r)&&!(lzWas(r)||{}).d).sort((a,b)=>a.length-b.length);
 mk.filter(r=>!lzIn(r,lzTo)).forEach(r=>ops.push({t:'mkdir',r}));ops.push(...lzMv);mk.filter(r=>lzIn(r,lzTo)).forEach(r=>ops.push({t:'mkdir',r}));
 for(const[r,x]of now){if(x.d)continue;const o=old.get(r)||lzWas(r);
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
 const gone=[...old.keys()].filter(r=>!now.has(r)&&!lzIn(r,lzSkip)).sort((a,b)=>b.length-a.length).filter((r,i,a)=>!a.some(p=>p!==r&&r.startsWith(p+'/')));
 gone.forEach(r=>ops.push(goOp(r)));
 for(const[r,x]of now)if(x.d)hdAt(old,x.o,r);
 if(!ops.length)return HD.chain;
 /* the snapshot takes the new state at once, so the next comparison does not repeat these; a failed write is put back */
 for(const op of ops){if(op.done)continue;if(op.t=='mkdir')old.set(op.r,{d:1});
  else if(op.t=='lzmv'){const P=op.from+'/';for(const[k,x]of[...old])if(k===op.from||k.startsWith(P)){old.delete(k);old.set(op.r+k.slice(op.from.length),x)}
   for(const[k,x]of[...HD.lzo])if(k.startsWith(P)){HD.lzo.delete(k);HD.lzo.set(op.r+k.slice(op.from.length),x)}
   HD.lzo.delete(op.from);HD.lzo.set(op.r,op.o)}
  else if(op.t=='del'||op.t=='trash')goSnap(op);
  else old.set(op.r,{v:op.x.v,ver:null})}
 const q='acct='+encodeURIComponent(acct);
 HD.chain=HD.chain.then(async()=>{let failed=0;
  for(const op of ops){   /* (written even after sign-out: the account and its changes were taken when compared) */
   try{
    if(op.t=='mkdir')await rdPost('home/mkdir?'+q+'&path='+encodeURIComponent(op.r));
    else if(op.t=='del')await rdPost('home/delete?'+q+'&path='+encodeURIComponent(op.r)+(op.rec?'&recover='+encodeURIComponent(op.rec):''));
    else if(op.t=='trash'){const to='.Trash/'+op.stamp+'/'+op.r.split('/').pop();await rdPost('home/rename?'+q+'&from='+encodeURIComponent(op.r)+'&to='+encodeURIComponent(to));hdTrashRepoint(acct,op.r,to);if(op.te){op.te.dk=to;try{if(Array.isArray(TR)&&TR.includes(op.te))trSave()}catch(e){}}
     /* (track A2 item 7(a)) a folder not read yet, read whole where it went: its files are references into the .Trash, so the Trash's
        Restore moves them back and its clean-up keeps them while the Trash holds it */
     if(op.lz){for(const x of op.lz){const tr=to+x.r.slice(op.r.length);try{const t=await rd('home/tree?'+q+'&nodot=1&path='+encodeURIComponent(tr));hdLzFill(x.o,tr,t.items||[],acct,'full',null)}catch(e){console.warn('home (a folder not read yet, in the Trash)',e)}HD.lz.delete(x.o)}
      try{if(Array.isArray(TR))trSave()}catch(e){}try{fsSave()}catch(e){}}}   /* (put back meanwhile: the next save moves its files back) */
    else if(op.t=='mv'){await rdPost('home/rename?'+q+'&from='+encodeURIComponent(op.from)+'&to='+encodeURIComponent(op.r));hdRepoint(acct,op.o,op.from,op.r,old);
     if(op.was&&op.was!==op.r)hdRepoint(acct,op.o,op.was,op.r,old)}   /* (put back before it was in .Trash; its own folder there, empty now, goes with the next clean-up) */
    else if(op.t=='lzmv'){await rdPost('home/rename?'+q+'&from='+encodeURIComponent(op.from)+'&to='+encodeURIComponent(op.r));
     hdRepoint(acct,op.o,op.from,op.r,old);
     if(op.again){await rdPost('home/mkdir?'+q+'&path='+encodeURIComponent(op.from));old.set(op.from,{d:1})}}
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
   }catch(e){failed++;console.warn('home',op.t,op.r,e);if(op.t!='del'&&op.t!='trash')old.delete(op.r);
    /* (a folder not read yet that could not be moved: still where it was on the disk, which the next re-read shows; where it went in
       C: it is a folder of its own, made at the next save) */
    if(op.t=='mv'){[...old.keys()].forEach(k=>{if(k.startsWith(op.r+'/'))old.delete(k)});for(const[k,o]of[...HD.lzo])if(k.startsWith(op.r+'/')){HD.lz.delete(o);HD.lzo.delete(k)}}   /* (made anew at the next save, as before) */
    if(op.t=='lzmv'){[...old.keys()].forEach(k=>{if(k.startsWith(op.r+'/'))old.delete(k)});HD.lz.delete(op.o);if(HD.lzo.get(op.r)===op.o)HD.lzo.delete(op.r)}}}
  if(failed){HD.fails=(HD.fails||0)+1;if(HD.fails==1||HD.fails%20==0)notify('Some files were not saved',failed+' change(s) could not be written to the disk; they are tried again at the next save.',{kind:'error'});fsSave()}else HD.fails=0});
 return HD.chain}
/* files other programs changed, made or deleted (a Linux app on the same folders) */
/* (1.6.4 Part 21, item 9: the owner's test on r2026121907: a picture Oracle downloaded was in the account's Downloads on the disk,
   File Explorer's Downloads was empty and Oracle's file:/// link said there was no file) the tree was read while a save of the page's
   own was still on its way: a file just kept in Downloads was not in that tree, so this took it for one a Linux app had deleted and
   removed it from the page; the save then landed and put it back in the snapshot, so no later re-read brought it back (dlview164_t.js).
   A tree is used only if no save was queued while it was read: else it is read again (three times at most, then at the next re-read) */
/* (1.6.5 Part 16 item 2, track A2 item 7(c)) the home is read again by the folders the page has read, never the whole home: rudolfd walked
   all of it every 15 s in every page (238,334 files: 0.8 s, the page frozen 0.57 s), to throw away what is below folders not read yet.
   hdRfPlan: which requests. A read folder with nothing "not read yet" below it is read whole (home/tree of it, one request: a home read
   whole, as after a search of all of it, is the one tree of the home, as before); one with folders not read yet below it is listed one
   level (home/list) and its read sub-folders planned in turn. What a request covers is all that may be taken for deleted: a listing
   says only what is in that one folder, a tree all below it, and one cut short ("more") nothing. The 15 s re-read (tick) leaves out
   a folder that fs/watch is telling about now (fswatch64.js's fwLive: inotify, one level), which reads it when it changes (only); any
   other call (a restore, another window's save, Bluetooth's received file) reads every folder read, watched or not */
function hdRfPlan(o){const out=[],lzRel=[...HD.lzo.keys()],watched=r=>!!(o.tick&&typeof fwLive=='function')&&fwLive({grant:'',path:HD_ROOT+HD.acct+(r?'/'+r:'')});
 const lzBelow=r=>lzRel.some(k=>r?k.startsWith(r+'/'):true);
 if(o.only){for(const r of new Set(o.only)){const v=r?node(hdCPath(hdParts(r))):HOME;if(isDir(v)&&!HD.lz.has(v))out.push({r,t:0})}return out}
 const visit=(r,v)=>{if(!lzBelow(r)&&!HD.part.has(v)&&!watched(r)){out.push({r,t:1});return}
  if(!watched(r))out.push({r,t:0});
  for(const k in v){const c=v[k];if(!isDir(c)||HD.lz.has(c))continue;const cr=r?r+'/'+k:hdRel([k]);if(hdHid(k))continue;visit(cr,c)}};
 visit('',HOME);return out}
/* the requests of a plan, four at a time; a set read while a save of the page's own was on its way is read again (three times at most):
   (1.6.4 Part 21, item 9: the owner's test on r2026121907: a file just kept in Downloads was not in a tree read meanwhile, so it was
   taken for one a Linux app had deleted; dlview164_t.js) */
async function hdRfRead(plan,gen){for(let k=0;k<3;k++){await HD.chain;const c0=HD.chain,res=new Array(plan.length);let i=0,bad=0;
  const one=async()=>{while(i<plan.length&&!bad){const j=i++,x=plan[j];
    try{res[j]=await rd((x.t?'home/tree?':'home/list?')+hdQ()+'&nodot=1'+(x.r?'&path='+encodeURIComponent(x.r):''))}catch(e){res[j]=null}}};
  await Promise.all([one(),one(),one(),one()]);if(gen!==HD.gen||!hdOn())return null;if(HD.chain===c0){res.chain=c0;return res}}return null}
async function hdRefresh(o){o=o||{};if(!hdOn()||HD.busy)return;HD.busy=1;const gen=HD.gen;
 try{const plan=hdRfPlan(o);if(!plan.length)return;const got=await hdRfRead(plan,gen);if(!got)return;
  if(HD.rrg!==gen){HD.rrg=gen;HD.rr=0;HD.dlSaid=0}HD.rr++;
  /* disk: every entry the requests gave, with the listing it came from; cover: what may be taken for deleted (a listing cut short, or a
     request that failed, covers nothing) */
  const disk=new Map(),trees=[],lists=new Set(),cut=new Set();let more=0;
  plan.forEach((x,j)=>{const t=got[j];if(!t)return;if(t.more){more=1;if(x.t)hdCutAt(t.items||[]).forEach(c=>cut.add(c))}
   for(const i of t.items||[]){if(i.p.split('/').some(hdHid))continue;if(!x.t&&i.d&&!disk.has(i.p))disk.set(i.p,Object.assign({},i,{one:1}));else disk.set(i.p,i)}
   if(!t.more){if(x.t)trees.push(x.r);else lists.add(x.r)}});
  const under=(r,T)=>T===''||r.startsWith(T+'/'),covers=r=>{const k=r.lastIndexOf('/');return lists.has(k<0?'':r.slice(0,k))||trees.some(T=>under(r,T))};
  const now=hdWalk(HOME,[],new Map());let ch=0;hdDlCheck(disk,now);
  /* (track A2 item 7(a)) nothing below a folder not read yet (it is read when opened); a new folder outside the desktop's own, or one a
     listing found (what is in it not known), comes as one not read yet. What changed is found first, then taken in order of depth */
  const lzm=new Map(),lzUnder=r=>{const k=r.lastIndexOf('/');if(k<0)return false;const pr=r.slice(0,k);let v=lzm.get(pr);if(v===undefined){const ps=HD.snap.get(pr);v=!!(ps&&ps.u)||lzUnder(pr);lzm.set(pr,v)}return v};
  /* (1.6.5 Part 18, item 10) looked at again just before it is changed: what was renamed, deleted or written here while the files were being read from the
     disk is left to the next save; the old name came back, or the disk's text went over what was typed */
  const still=(r,n)=>{let c=HOME;for(const x of hdParts(r))c=isDir(c)&&hdOwn(c,x)?c[x]:undefined;return c===(n?n.d?n.o:n.v:undefined)};
  const cand=[];for(const[r,i]of disk){if(HD.lzo.size&&lzUnder(r))continue;const s=HD.snap.get(r);if(i.d?!s:!(s&&s.ver===i.v))cand.push([r,i])}
  cand.sort((a,b)=>a[0].length-b[0].length);
  for(const[r,i]of cand){lzm.clear();if(lzUnder(r))continue;const s=HD.snap.get(r);
   if(i.d){if(!s){const parts=hdParts(r);let o=HOME;for(const x of parts.slice(0,-1)){if(!isDir(o[x]))o[x]={};o=o[x]}const nm=parts.at(-1);
     if(!hdOwn(o,nm)&&(i.one||hdLzZone(r)||cut.has(r)))o[nm]=hdAt(HD.snap,hdLzMark(hdDmS({},i),r),r);else{if(!isDir(o[nm]))o[nm]={};hdAt(HD.snap,hdDmS(o[nm],i),r);HD.snap.set(r,{d:1})}ch++}continue}
   const n=now.get(r);if(s&&(!n||n.v!==s.v))continue;   /* changed here too (or renamed or deleted, not saved yet: 1.6.5 Part 18, item 10): the next save decides */
   const parts=hdParts(r);let v;if(hdLarge(i))v=hdRef(r,i.s);else{try{v=hdValue(parts.at(-1),await hdRead(r))}catch(e){continue}}
   if(!still(r,n))continue;
   let o=HOME;for(const x of parts.slice(0,-1)){if(!isDir(o[x]))o[x]={};o=o[x]}o[parts.at(-1)]=v;HD.snap.set(r,{v,ver:i.v});ch++}
  /* (1.6.5 Part 18 item 4b) a folder's Modified: its date on the disk now, from the listing (mtime165.js) */
  for(const[r,i]of disk)if(i.d){const n=now.get(r);if(n&&n.d)hdDmS(n.o,i)}
  /* (1.6.4: a listing cut short says nothing about what it left out: nothing is taken for deleted) */
  if(more)hdTooBig(HD.acct);
  /* (1.6.5 Part 18, item 10) nor does one older than a save of the page's own: what changed is read above, which takes a while, and a file written
     in that while was taken for deleted: gone from File Explorer until the next re-read, and a move into the home then said it could not be saved */
  if(HD.chain===got.chain)for(const[r,s]of[...HD.snap]){if(disk.has(r)||!covers(r))continue;const n=now.get(r);if(!n)continue;if(!s.d&&n.v!==s.v||!still(r,n))continue;
   const parts=hdParts(r);let o=HOME;for(const x of parts.slice(0,-1)){o=o&&o[x]}if(o&&isDir(o)){delete o[parts.at(-1)];ch++}[...HD.snap.keys()].forEach(k=>{if(k===r||k.startsWith(r+'/')){HD.snap.delete(k);HD.lzo.delete(k)}})}
  if(ch){try{EXPL.forEach(f=>f())}catch(e){}}
 }catch(e){}finally{HD.busy=0}}
setInterval(()=>{if(hdOn()&&document.visibilityState!='hidden')hdRefresh({tick:1})},15000);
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
 setTimeout(hdTrashSweep,5000);hdBinds();
 /* a new account's folder: the welcome file, as a home in C: had */
 if(![...HD.snap.values()].some(x=>!x.d))HOME.DOCUMENTS['WELCOME.TXT']=defaultHome().DOCUMENTS['WELCOME.TXT'];
 hdSync()}}
{const _hs=homeSave;homeSave=function(){if(USER&&USER.disk&&RD){if(hdOn())hdSync();return}return _hs.apply(this,arguments)}}
{const _hu=homeUnload;homeUnload=function(){const was=hdOn()?HD.acct:null;if(was)hdSync();const r=_hu.apply(this,arguments);
 if(was){HD.gen++;const q='acct='+encodeURIComponent(was);const c=HD.chain;HD.acct=null;HD.snap=new Map();HD.lzo=new Map();HD.chain=c.then(()=>rdPost('home/lock?'+q)).catch(e=>console.warn('home lock',e))}return r}}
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
 try{if(typeof fsDirty!='undefined'&&fsDirty)fsFlush();await HD.chain;const l=await rd('home/list?acct='+encodeURIComponent(acct)+'&path=.Trash');const used=new Set();
  const look=v=>{if(typeof v=='string'&&isDlRef(v)){const m=/\/\.Trash\/([^/]+)\//.exec((dlRefInfo(v)||{}).p||'');if(m)used.add(m[1])}else if(isDir(v))for(const k in v)look(v[k])};
  /* (1.6.5 Part 18 item 7: the stored record too, read after the listing: another window of the native desktop may have put it there; and a
     copy on its way to replace a file, xsame165.js, is left alone for a day) */
  const kept=await kvGet('trash:'+acct),young=s=>/^new-/.test(s)&&Date.now()-parseInt(s.slice(4,12),36)<864e5;if(Array.isArray(kept))kept.forEach(e=>look(e&&e.v));
  const dk=e=>{const m=/^\.Trash\/([^/]+)\//.exec(e&&e.dk||'');if(m)used.add(m[1])};if(Array.isArray(kept))kept.forEach(dk);(TR||[]).forEach(dk);   /* (a folder there whole, its hidden files too) */
  (TR||[]).forEach(e=>look(e.v));look(HOME);
  for(const i of l.items||[]){const st=i.p.split('/').pop();if(i.d&&!used.has(st)&&!young(st))await rdPost('home/delete?acct='+encodeURIComponent(acct)+'&path='+encodeURIComponent(i.p)+'&recover='+encodeURIComponent("the Trash's clean-up")).catch(()=>{})}}catch(e){}}
/* (1.6.5) a folder put back: its place in .Trash known to the next save, and each folder's in it */
{const _tr=trRestore;trRestore=function(i){const e=TR[i],d=e&&isDir(e.v)&&hdOn()?HD.tdk.get(e.v)||(e.dk?{to:e.dk,was:e.dk}:null):null;
 if(d){HD.tdk.set(e.v,d);const w=(o,r)=>{hdAt(HD.snap,o,r);for(const k in o)if(isDir(o[k]))w(o[k],r+'/'+k)};w(e.v,d.to)}
 const r=_tr.apply(this,arguments);if(d&&typeof fsDirty!='undefined'&&fsDirty)fsFlush();return r}}
{const _ts=trSave;trSave=function(){const r=_ts.apply(this,arguments);if(hdOn()){clearTimeout(HD.sw);HD.sw=setTimeout(hdTrashSweep,3000)}return r}}
/* backup: the signed-in account's home goes into the backup as the record a backup always had (encrypted with the
   file key), so "Back up everything" and a restore on another computer keep working; large files are not in it, as
   large downloads never were */
{const _bb=backupBlob;backupBlob=async function(){if(hdOn()&&KEY){await HD.chain;
  /* (F2) a folder not read yet went in as an empty one, which a restore then made; it is left out, and what is not in the backup is said */
  let un=0,refs=0;const json=JSON.stringify(HOME,(k,v)=>{if(hdUnread(v)){un++;if(!Object.keys(v).length)return undefined}if(typeof v=='string'&&isDlRef(v))refs++;return v});
  if(un||refs)try{notify('Some files are not in this backup',[un?`${un} folder(s) of your home folder that were not opened since you signed in`:'',refs?`${refs} file(s) kept only on the disk`:''].filter(Boolean).join(', and ')+'. Copy those to a drive in File Explorer as well.',{kind:'warn'})}catch(e){}
  const iv=crypto.getRandomValues(new Uint8Array(12));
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
