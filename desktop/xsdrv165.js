/* 1.6.5 (docs/plan-1.6.5.md Part 18, item 7, the second half): a name that is there already, where a drive takes part: between the home and a
   drive, a network share, a phone or a cloud, between two of those, and Upload. What is asked is xsame165.js's (rpAsk); this is what is done.
   rpDrive(srcs, dest, move, cx) gives null when no name is there already, and xfRun (xfer61.js) or the Upload goes on exactly as before. Else
   every file of the transfer goes through here:
   - nothing is written over anything. A new file is whole and compared (SHA-256; an uploaded one read back) before the old one is touched:
     on a drive under a name of its own beside it, "a (new k3x9).txt"; in a home on the disk in .Trash/new-STAMP (xsame165.js rpDisk does the rest).
   - on a drive (rdSwap): the folder is read again (the old one is still what the question showed); the old one goes to the drive's own Trash
     (fs/trash), or, where rudolfd says there is none, gets a name of its own, "a (old k3x9).txt"; the new one is renamed to the name; if it cannot be,
     the old one is put back. Without a Trash the old one is deleted last of all, and the question had said it would be gone for good.
   - the source is looked at once more in between: gone with the old one, the two were one file (a link, another path to the same folder): put back.
   - a copy is done file by file, and one that is stopped keeps what it did. A move first brings everything across, then changes the names, and only
     then removes the originals, each one whose new file is in place: stopped or failed before that, what came across is taken away and nothing
     was moved. A folder it emptied goes by rmdir, which refuses one with anything left in it (hidden files, what was skipped).
   - no request of rudolfd's is new; fs/move and fs/trash-restore refuse a name that is taken.
   Undo (rpdUndo) takes the new files back (to the Trash of their place, or where a move brought them from), then the old ones out of the Trash. */
const rdQ=encodeURIComponent,rdStampS=()=>rpStamp().slice(-5);
/* is PATH there: true, false, or null when that is not known (asked three times when nothing answers; fs/trash's GET looks and changes nothing) */
async function rdThere(p){for(let k=0;k<3;k++){const r=await trdReq('fs/trash?path='+rdQ(p));if(r.status)return r.status==200?true:r.status==404?false:null;await new Promise(z=>setTimeout(z,400))}return null}
/* A renamed to B on one drive (never over anything): true once it is so, also when only the answer was lost. Throws, .unsure when it is not known */
async function rdMv(a,b){try{await rdPost('fs/move?from='+rdQ(a)+'&to='+rdQ(b));return true}
 catch(e){if(!rpNoAns(e))throw e;const x=await rdThere(a),y=await rdThere(b);if(x===false&&y===true)return true;throw Object.assign(new Error('the system did not answer'),{unsure:x===null||y===null})}}
const rdDel=async p=>{try{await rdPost('fs/delete?path='+rdQ(p));return true}catch(e){return rpNoAns(e)?await rdThere(p)===false:e.status==404}};
const rdOther=e=>/another drive/i.test(e&&e.message||'');
/* a name of its own beside NAME, short enough for every drive */
function rdBeside(name,w){const m=/^(.*?)(\.[^.]{1,12})?$/.exec(name);let b=m[1];const E=new TextEncoder();while(E.encode(b).length>150)b=[...b].slice(0,-1).join('');return b+' ('+w+' '+rdStampS()+')'+(m[2]||'')}
/* a drive's folder read again, once a moment: name -> entry; null: it cannot be read */
function rdLooks(){const M=new Map();return async dir=>{const h=M.get(dir);if(h&&Date.now()-h.t<1500)return h.m;const l=await xfRList(dir),m=l&&new Map(l.map(i=>[i.name,i]));M.set(dir,{t:Date.now(),m});return m}}
/* the old file away, the new one (x.tmp, whole and compared) to its name x.name in x.dir. x.ok, or x.why and what became of the old one */
async function rdSwap(x,look){const O=xfRJoin(x.dir,x.name),m=await look(x.dir),i=m&&m.get(x.name);
 if(!i||i.bad||i.dir||i.size!==x.di.size||Math.abs((i.mtime||0)-x.di.m)>2000){x.why=m?'one of the two changed meanwhile':'the system did not answer';return}
 let back;
 if(x.way=='trash'){const r=await trdReq('fs/trash?path='+rdQ(O),1);let e=r.j.ok?r.j:null;
  if(!r.status){const t=await rdThere(O);if(t!==false){x.why='the system did not answer';x.unsure=t===null;return}
   const l=await trdReq('fs/trash-list');e=(l.j.items||[]).filter(k=>k.path==O).sort((a,b)=>b.deleted-a.deleted)[0];if(!e){x.why='the system did not answer';x.unsure=true;return}}
  if(!e){x.why=r.j.final?'the Trash could not be written':trdSay(r.j.error);return}   /* (no Trash for it after all: the question had said there is one, so it stays) */
  x.ent={trash:e.trash,name:e.name,path:e.path||O};back=()=>trdRestore1(x.ent)}
 else{x.old=rdBeside(x.name,'old');const P=xfRJoin(x.dir,x.old);try{await rdMv(O,P)}catch(e){x.why=e.message;x.unsure=!!e.unsure;if(!e.unsure)x.old='';return}back=()=>rdMv(P,O).then(()=>'',e=>e.message||'?')}
 try{if(x.still&&await x.still()===false)throw new Error('it is the same file');await rdMv(xfRJoin(x.dir,x.tmp),O)}
 catch(e){x.why=e.message;if(e.unsure&&await rdThere(O)!==false){x.unsure=true;return}if(await back())x.stuck=true;else{x.ent=null;x.old=''}return}
 x.ok=true;if(x.old){if(await rdDel(xfRJoin(x.dir,x.old)))x.old='';else x.left=true}}
/* everything new in a home on the disk written there: a function that says so of a path (elsewhere: always) */
async function rpWritten(paths){fsSave();if(typeof hdOn!='function'||!hdOn())return()=>true;await rpSettle();const ok=new Set();
 for(const p of paths){const h=hdHomeParts(rpC(p)),s=h&&HD.snap.get(hdRel(h));if(!h||s&&!s.d&&s.v===node(p)&&node(p)!=null)ok.add(p)}return p=>ok.has(p)}
/* ---------- what is to be done: the source's folders, the names there ---------- */
function rdTreeC(p){const o=node(p),r={cp:p,dirs:[],files:[]};for(const k of Object.keys(o)){const v=o[k],q=[...p,k];if(isDir(v))r.dirs.push([k,rdTreeC(q)]);else r.files.push({name:k,v,cp:q,size:Math.max(0,sizeOf(v)),mtime:(fileMeta(q)||{}).m||0})}return r}
async function rdTreeR(path){const t=await xfTree(path),root={path,dirs:[],files:[]},M=new Map([['',root]]);
 const at=p=>{let r=M.get(p);if(r)return r;const i=p.lastIndexOf('/');r={path:path+'/'+p,dirs:[],files:[]};at(i<0?'':p.slice(0,i)).dirs.push([p.slice(i+1),r]);M.set(p,r);return r};
 for(const e of t.items||[]){if(e.dir){at(e.p);continue}const i=e.p.lastIndexOf('/');at(i<0?'':e.p.slice(0,i)).files.push({name:e.p.slice(i+1),src:path+'/'+e.p,size:e.size,mtime:e.mtime})}return root}
const rdSaid=w=>/SHA-256/.test(w)?'it arrived changed':/incomplete|not whole/.test(w)?'it did not arrive whole':/drive (is )?full/.test(w)?'the disk is full':w;
/* srcs, dest: xfRun's (srcs also {s:'F', file}: one from outside); move: the originals go. cx: xfRun's, and dLabel */
async function rpDrive(srcs,dest,move,cx){const say=cx.say||(()=>{}),C=dest.s=='C',srcR=cx.srcR;
 /* (opening a drive's file copies it first, as ever; hidden files have names of their own there, hid165.js; Native's hidden page cannot ask) */
 if(cx.keep||srcR&&srcR.hid||typeof ONEAPP!='undefined'&&ONEAPP&&!OA.main)return null;
 const none=(m,bad)=>{say(m,bad);return{out:[],done:0,ok:false,stopped:true,msg:m}},who=USER,F0=srcs[0].s=='F',RR=!C&&srcs[0].s=='R';
 if(C&&!await rpRead(dest.p))return none(pName(dest.p)+': '+T_('it could not be read from the disk'),true);
 const kc=C&&caseKept(dest.p),full=n=>(kc?caseSafe(String(n)):String(n).toUpperCase()).replace(/[\\\/:*?"<>|]/g,'_');
 const want=(n,e)=>C?(e.v===undefined&&e.file?nameCut(full(n),{}):xfCName(n,kc)):e.cp?xfRName(n):n;
 /* a folder there: find(name, entry): what has that name (a drive's: in any case, the exact one first); free(name): a name nothing has */
 const table=async loc=>{if(C){if(!await rpRead(loc))throw new Error(pName(loc)+': '+T_('it could not be read from the disk'));const o=node(loc),N=Object.assign(Object.create(null),Object.fromEntries(Object.keys(o).map(k=>[k,1])));
   return{loc,find:n=>{const k=rpKey(loc,full(n));return rpOwn(o,k)?{name:k}:null},free:n=>{const k=rpFree(loc,N,n);N[k]=1;return k}}}
  const l=await xfRList(loc);if(!l)throw new Error(loc.split('/').pop()+': '+T_('it could not be read from the disk'));const M=new Map(),low=new Set();for(const i of l){const k=i.name.toLowerCase();low.add(k);const a=M.get(k);a?a.push(i):M.set(k,[i])}
  return{loc,find:(n,w)=>{const a=M.get(w.toLowerCase());return a?a.find(i=>i.name===n)||a.find(i=>i.name===w)||a[0]:null},free:n=>xfFree(low,n)}};
 const fresh=loc=>{if(C){const N=Object.create(null);return{loc,find:()=>null,free:n=>{const k=uniq(N,n);N[k]=1;return k}}}const low=new Set();return{loc,find:()=>null,free:n=>xfFree(low,n)}};
 const sub=(loc,n)=>C?[...loc,n]:xfRJoin(loc,n);
 let T;try{T=await table(C?dest.p:dest.path)}catch(e){return C?none(e.message,true):null}
 const E=srcs.map(s=>s.s=='C'?{name:s.p.at(-1),cp:s.p,v:node(s.p),dir:isDir(node(s.p)),size:Math.max(0,sizeOf(node(s.p))),mtime:(fileMeta(s.p)||{}).m||0}:s.s=='F'?{name:s.file.name,file:s.file,size:s.file.size,mtime:s.file.lastModified||0}:
  {name:s.as||s.name,src:xfRJoin(s.base,s.name),dir:!!s.dir,size:s.size||0,mtime:s.mtime||0}).filter(e=>!e.cp||e.v!=null);
 {const used=new Set();if(!E.some(e=>{const h=T.find(e.name,want(e.name,e));return h&&!used.has(h.name)&&used.add(h.name)}))return null}
 /* 1. what is asked. WAY: what becomes of an old file on this drive, as rudolfd says it */
 let WAY=null,stop='';const P={W:[],D:[],F:[],ask:[],S:[]},left=new Set();let skipped=0;
 const load=async e=>{if(e.cp){if(typeof hdAll=='function'&&!await hdAll(e.cp))throw new Error(pName(e.cp)+': '+T_('it could not be read from the disk'));return rdTreeC(e.cp)}return rdTreeR(e.src)};
 const plainDir=async(e,T,t)=>{if(RR&&move){P.W.push({e,T,name:T.free(want(e.name,e)),from:e.src});return}addTree(e.tree||await load(e),T,T.free(want(e.name,e)),1)};
 const addTree=(t,T,n,top)=>{const loc=sub(T.loc,n),U=fresh(loc);P.D.push({loc,at:T.loc,name:n,t,top});P.S.push(t);for(const f of t.files)P.F.push(Object.assign({},f,{T:U,to:U.free(want(f.name,f))}));for(const[k,d]of t.dirs)addTree(d,U,U.free(want(k,{cp:d.cp})))};
 const plain=async(e,T)=>e.dir?plainDir(e,T):P.F.push(Object.assign({},e,{T,to:T.free(want(e.name,e)),top:1}));
 const pair=async(e,T,h)=>{const d=sub(T.loc,h.name),dv=C?node(d):null,dd=C?isDir(dv):!!h.dir,x={e,T,h,d,k:e.dir&&dd?'dir':!e.dir&&!dd?'file':'mix',no:'',inn:C?pName(T.loc,'C:'):T.loc==dest.path?cx.dLabel:T.loc.split('/').pop()};
  if(!C&&!WAY){const a=await trdAsk(d);WAY=a.trash?'trash':a.final?'final':'no'}
  x.way=C?isProt(d)||!fsCanWrite(rpC(d))?'no':typeof hdOn=='function'&&hdOn()?hdHomeParts(rpC(d))?'disk':'no':'mem':WAY;
  if(x.k=='mix')x.no='A file cannot replace a folder, nor a folder a file.';else if(x.way=='no'||h.bad)x.no='What is there cannot be replaced from this account.';
  else if(x.k=='dir'&&(C&&rpPart(d)||e.cp&&rpPart(e.cp)))x.no='This folder is too large to be merged here.';else if(x.k=='dir'&&RR&&((d+'/').startsWith(e.src+'/')||(e.src+'/').startsWith(d+'/')))x.no='One of these folders is inside the other.';
  x.g=x.k+(x.no?'!':'');x.si=e.cp?rpInfo(e.cp):{n:e.name,key:e.name,t:e.src||e.name,v:null,dir:!!e.dir,m:e.mtime,size:e.size,cnt:null};
  x.di=C?rpInfo(d):{n:h.name,key:h.name,t:d,v:null,dir:!!h.dir,m:h.mtime||0,size:h.size||0,cnt:null};if(C&&x.k=='file')x.dw=rpLook(d);
  x.alike=async()=>x.k=='file'&&x.si.size===x.di.size&&x.si.size<=64*1048576&&(await rpSettle(),(a=>!!a[0]&&a[0]===a[1])(await Promise.all([rdHashOf(e),C?rdHashOf({cp:d,v:dv}):xfRHash(d)])));return x};
 const level=async(L,T,top)=>{const used=new Set(),dirs=[];for(const e of L){const h=T.find(e.name,want(e.name,e));if(!h||used.has(h.name)){await plain(e,T);continue}used.add(h.name);const x=await pair(e,T,h);if(x.k=='dir'&&(top||!x.no))dirs.push(x);else P.ask.push(x)}return dirs};
 const merge=async x=>{const t=x.e.tree||await load(x.e),U=await table(x.d);P.S.push(t);x.t=t;for(const y of await level([...t.dirs.map(([k,d])=>({name:k,cp:d.cp,src:d.path,dir:true,tree:d,size:0,mtime:0})),...t.files],U))await merge(y)};
 const Q={move,W:cx.W,undo:!!cx.undo};let DD;
 try{DD=await level(E,T,1);if(DD.length&&!await rpAsk(DD,Q))return none(T_('Nothing was copied or moved.'));
  for(const x of DD){if(x.a=='rep'){say(T_('Reading the folders…'));await merge(x)}}
  if(P.ask.length&&!await rpAsk(P.ask,Q))return none(T_('Nothing was copied or moved.'));
  if(USER!==who)return none('');
  for(const x of[...DD,...P.ask]){if(x.a=='skip'){skipped++;left.add(x.e.cp?x.e.cp.join('/'):x.e.src)}else if(x.a=='both')await plain(x.e,x.T);else if(x.k=='file')P.F.push(Object.assign({},x.e,{rep:true,T:x.T,to:x.h.name,way:x.way,di:x.di,dw:x.dw,d:x.d}))}}
 catch(e){return none(e.message,true)}
 /* 2. the limits of the home */
 const bad=[],nm=f=>f.rep||C?f.to:f.name,err=(f,w)=>{f.why=w;bad.push(nm(f)+': '+T_(w))};
 if(C){const M=F0?64:256;for(const f of P.F)if(f.size>M*1048576){f.gone=1;bad.push(f.name+': '+xlT('it is larger than {n} MB',{n:M}))}
  const w=await xfFit(P.F.filter(f=>!f.gone),true);if(w)return none(w,true)}
 /* 3. across, one after the other */
 const J=xfJob(move?'move':'copy',srcs.length,{now:true,route:`${cx.fromLabel||''}${cx.fromLabel?' → ':'To '}${cx.dLabel}`});try{cx.onJob&&cx.onJob(J)}catch(e){}
 const t0=Date.now(),look=rdLooks(),made=[],reps=[],op={t:'rpd',C,move,rep:[],plain:[],mk:[],rm:[]},stamp='.Trash/new-'+rpStamp(),acct=typeof HD=='object'?HD.acct:null;let n=0,put=0,swapped=0,fail='',same=null,hot=[],hotB=0,tmpd=false,full_=false;
 const count=()=>{const L=P.F.filter(f=>!f.gone);J.N=L.length;J.total=L.reduce((a,f)=>a+f.size,0);J.set(null,n)};count();
 const still=f=>async()=>f.src!=null?rdThere(f.src):f.cp&&acct&&hdHomeParts(rpC(f.cp))?rpThere(acct,hdRel(hdHomeParts(rpC(f.cp)))):true;
 const done=f=>{f.ok=true;if(f.rep){swapped++;op.rep.push({from:f.src!=null?{r:f.src}:f.cp?{c:f.cp}:null,to:f.d,ent:f.ent,way:f.way,size:f.size,mtime:f.mtime,ren:f.ren,w:C?rpLook(f.d):null})}else put++};
 /* the ones that wait for the home's save, some at a time (their values need not stay in memory) */
 const flush=async()=>{const L=hot;hot=[];hotB=0;const dk=L.filter(f=>f.way=='disk');for(const f of L)Object.assign(f,{why:''});
  if(dk.length)try{const r=await rpDisk(dk,false,{get cancel(){return move?false:J.cancel},set(){},bytes:0,i:0});full_=full_||r.full}catch(e){dk.forEach(f=>{if(!f.ok&&!f.why)f.why=e.message})}
  for(const f of L)if(f.way!='disk')await rpMem(f,false);
  for(const f of L){if(f.ok)done(f);else if(f.why&&f.why!='stopped')err(f,f.why)}};
 const across=async f=>{const b0=J.bytes,onB=k=>{J.bytes+=k;J.set()};J.set(nm(f),n);f.d=sub(f.T.loc,f.to);let half='';
  try{
   if(C){const nmc=f.to,r=f.file?{blob:f.file}:await xfIntoC(f.src,f.size,nmc,J,onB,f.rep?2:move?1:0,false);if(f.file){r.val=await xfCVal(f.file,nmc);await xfLetIn(nmc,r.val,false);onB(f.size)}
    if(J.cancel)throw new Error('stopped');
    if(!f.rep){const D=node(f.T.loc);if(!isDir(D))throw new Error('its folder is not there any more');const k=rpFree(f.T.loc,D,f.to);f.to=k;f.d=[...f.T.loc,k];D[k]=r.val;if(f.mtime>0&&typeof META=='object')META['/'+f.d.join('/')]={c:Date.now(),m:f.mtime,o:typeof uname=='function'?uname():''};made.push({c:f.d,v:r.val});done(f)}
    else{f.still=still(f);f.ext={v:r.val};
     if(f.way=='disk'){/* (whole beside, in .Trash/new-STAMP, and compared there) */const b=new Uint8Array(await r.blob.arrayBuffer());f.tmp=stamp+'/'+reps.length;tmpd=true;await hdWriteBytes('acct='+rdQ(acct),f.tmp,b);
      if(await rpHash(f.tmp,acct)!==await xfSha(b))throw new Error('it arrived changed');if(b.length>HD_SMALL)f.ext.v=hdRef(hdRel(hdHomeParts(rpC(f.d))),b.length,acct)}
     reps.push(f);if(!move){hot.push(f);hotB+=f.size;if(hot.length>=32||hotB>64*1048576)await flush()}}}
   else{const name=f.rep?f.tmp=rdBeside(f.to,'new'):f.to,to=xfRJoin(f.T.loc,name);
    /* a move within one drive is a rename: never copied */
    if(move&&RR&&same!==false)try{await rdMv(f.src,to);same=true;f.ren=true;made.push({back:[to,f.src]});onB(f.size)}catch(e){if(!rdOther(e))throw e;same=false}
    if(!f.ren){await xfOntoR(f,to,J,onB,()=>{half=to},f.rep?2:move||f.file?1:0);half='';made.push({r:to})}
    if(!f.rep)done(f);else{f.dir=f.T.loc;f.name=f.to;if(!f.ren)f.still=still(f);reps.push(f);if(!move){await rdSwap(f,look);after(f)}}}
   n++;J.i=n}
  catch(e){if(half)await rdDel(half);J.bytes=b0+f.size;if(J.cancel||e.name=='AbortError')return'stop';
   const w=rdSaid(e.message);if(move){fail=nm(f)+': '+T_(w);return'fail'}err(f,w);if(e.status==507||/is full/.test(w))full_=true}};
 /* (a new one that did not take the name is not left behind; the old one says where it is) */
 const after=f=>{if(f.ok)return done(f);const p=xfRJoin(f.dir,f.tmp);f.why=f.why||'the system did not answer';
  bad.push(f.to+': '+T_(f.why)+(f.stuck||f.unsure?' ('+(f.old?xlT('the old file is named {w} now',{w:f.old}):T_(f.unsure?'the old file is where it was, or in the Trash':'the old file is in the Trash'))+')':''));
  f.undo_=f.ren?rdMv(p,f.src).catch(()=>{}):f.unsure?null:rdDel(p);return f.undo_};
 try{
  for(const w of P.W){if(J.cancel)break;const to=xfRJoin(w.T.loc,w.name);J.set(w.e.name);
   if(same!==false)try{await rdMv(w.from,to);same=true;made.push({back:[to,w.from]});op.plain.push({from:{r:w.from},to,whole:1});put++;continue}catch(e){if(!rdOther(e))throw e;same=false}
   addTree(w.e.tree||await load(w.e),w.T,w.name,1)}
  if(P.W.length)count();
  for(const d of P.D){if(J.cancel)break;if(C){const D=node(d.at);if(!isDir(D))throw new Error('its folder is not there any more');if(!rpOwn(D,d.name))D[d.name]={}}else await rdPost('fs/mkdir?path='+rdQ(d.loc));made.push(C?{c:d.loc,dir:1}:{r:d.loc,dir:1});op.mk.push(d.loc)}
 }catch(e){fail=T_(rdSaid(e.message))}
 if(!fail)for(const f of P.F){if(f.gone)continue;if(J.cancel||full_&&C)break;const r=await across(f);if(r)break}
 let msg='';const plus=t=>{if(t)msg+=(msg?' ':'')+t};
 /* 4. a move: stopped or failed so far, all of it is taken away again; else the names, then the originals */
 if(move&&(J.cancel||fail)){
  if(tmpd)await rpRm(acct,stamp);
  for(const m of made.reverse())try{if(m.back)await rdMv(m.back[0],m.back[1]);else if(m.r)await rdDel(m.r);else{const D=dirOf(m.c),k=m.c.at(-1);if(isDir(D)&&(m.dir?isDir(D[k])&&!Object.keys(D[k]).length:D[k]===m.v))delete D[k]}}catch(e){bad.push((m.back?m.back[0]:'').split('/').pop()+': '+T_(e.message))}
  if(C)fsSave();plus(T_('Nothing was moved. The originals are where they were.'));if(fail)plus(xlT('Not done: {w}',{w:fail}));put=swapped=0;op.rep=[];op.plain=[]}
 else{if(C)await flush();
  if(move){const wr=C?await rpWritten(P.F.filter(f=>f.ok&&!f.rep).map(f=>f.d)):()=>true;
   if(C){hot=reps;await flush()}else for(const f of reps){J.set(f.to);await rdSwap(f,look);await after(f)}
   for(const f of P.F){if(!f.ok){left.add(f.cp?f.cp.join('/'):f.src);continue}if(f.ren)continue;
    if(C&&!f.rep&&!wr(f.d)){left.add(f.src);bad.push(f.to+': '+T_('it is not saved on the disk yet'));continue}
    if(f.cp){const D=dirOf(f.cp),k=f.cp.at(-1);if(isDir(D)&&D[k]===f.v){delete D[k]}else left.add(f.cp.join('/'))}
    else if(!await rdDel(f.src)){left.add(f.src);bad.push(f.name+': '+T_('the original could not be removed'))}}
   if(E[0].cp){fsSave();await rpSettle()}
   const hid=[];for(const t of P.S.slice().sort((a,b)=>(b.cp?b.cp.length:b.path.length)-(a.cp?a.cp.length:a.path.length))){const me=t.cp?t.cp.join('/'):t.path,has=[...left].some(k=>k.startsWith(me+'/'));if(has)continue;
    if(t.cp){const v=node(t.cp),D=dirOf(t.cp);if(!isDir(v)||Object.keys(v).length||typeof hdUnread=='function'&&hdUnread(v)||!await rpBare(t.cp)){hid.push(pName(t.cp));left.add(me);continue}delete D[t.cp.at(-1)];op.rm.push({c:t.cp});fsSave();await rpSettle()}
    else if(await rdDel(t.path))op.rm.push({r:t.path});else{hid.push(me.split('/').pop());left.add(me)}}
   if(hid.length)plus(xlT('Hidden files were not moved. They are still in the old folder: {w}',{w:hid.slice(0,3).join(', ')+(hid.length>3?'…':'')}))}
  else if(C&&put)fsSave();
  if(tmpd)await rpRm(acct,stamp)}
 for(const f of P.F)if(f.ok&&!f.rep)op.plain.push({from:f.src!=null?{r:f.src}:f.cp?{c:f.cp}:null,to:f.d,top:f.top,size:f.size,mtime:f.mtime,ren:f.ren,mark:C&&f.top&&cx.mark?cx.mark(f.d):undefined});
 for(const d of P.D)if(d.top)op.plain.push({to:d.loc,dir:1,top:1,mark:C&&cx.mark?cx.mark(d.loc):undefined});
 if(!C&&WAY=='trash'&&reps.length)trdChanged();
 /* 5. said */
 const m=[],lo=reps.filter(f=>f.left).map(f=>f.old);if(put)m.push(xlT(move?'{n} moved':'{n} copied',{n:put}));if(swapped)m.push(xlT(!C&&WAY=='final'?'{n} replaced, the old ones are gone for good':'{n} replaced, the old ones are in the Trash',{n:swapped}));if(skipped)m.push(xlT('{n} skipped',{n:skipped}));
 const more=msg;msg=m.length?m.join(' · ')+'.':'';plus(more);if(J.cancel&&!move)plus(T_('Stopped. What was not reached is as it was.'));if(!move&&fail)bad.push(fail);
 if(bad.length)plus(xlT('Not done: {w}',{w:bad.slice(0,3).join('; ')+(bad.length>3?'…':'')}));if(lo.length)plus(xlT('The old file is still there: {w}',{w:lo.slice(0,3).join(', ')}));
 if(!msg)msg=T_('Nothing was copied or moved.');const ok=!J.cancel&&!fail&&!bad.length;
 if((op.rep.length||op.plain.length)&&cx.undo&&WAY!='final'&&WAY!='no')cx.undo(op);
 if(move&&FC.op=='cut'&&!J.cancel&&!fail){FC.op=null;FC.items=[];FC.r=null;fcPut()}
 const res={out:C?op.plain.filter(x=>x.top&&!x.whole).map(x=>x.to):[],done:put+swapped,failed:[],ok,stopped:!!J.cancel,msg};try{cx.result&&cx.result(res)}catch(e){}
 xfChanged();J.finish(ok,msg,[...bad,...lo]);say(msg,!ok);if(ok)try{sfx('notify')}catch(e){}
 if(Date.now()-t0>4000&&typeof notify=='function'&&!(J.W&&J.W.el.isConnected&&!ok))try{notify(T_(J.cancel?'Stopped':move?'Moved':'Copied'),msg,{quiet:true})}catch(e){}
 return res}
/* the SHA-256 of a source: a drive's file, one of the page's, one from outside; null: not known */
async function rdHashOf(f){try{if(f.src!=null)return await xfRHash(f.src);if(f.file)return await xfSha(await f.file.arrayBuffer());const r=isDlRef(f.v)?hdRefRel(f.v):null;if(r!=null)return await rpHash(r);return isDlRef(f.v)?null:await xfSha(await xfCBytes(f.v))}catch(e){return null}}
/* ---------- Upload (files25.js): files from outside into the folder DEST. null: no name is there already. Else {rest}: those still to be uploaded as ever ---------- */
async function rpUpload(files,dest,cx){const L=[],rest=[];for(const f of files)(dest.s=='C'&&window.__rv&&window.__mm&&f.size>1048576&&mmBin(f.name)?rest:L).push(f);   /* (a game goes into the games' own store) */
 if(!L.length)return null;const r=await rpDrive(L.map(file=>({s:'F',file})),dest,false,Object.assign({dLabel:dest.s=='C'?pName(dest.p,'C:'):dest.path.split('/').pop()},cx));return r&&{rest:r.stopped?[]:rest}}
/* ---------- Undo ---------- */
/* cx: xsame165.js rpUndo's. A copy: the new ones to the Trash of their place; a move: back to where they came from, each compared before it goes; then
   the old ones out of the Trash to their places. What cannot be done is said, and leaves both files where they are */
async function rpdUndo(op,cx){const say=cx.say,bad=[],left=[],C=op.C,pn=x=>C?pName(x.to):x.to.split('/').pop();await rpSettle();
 let L=[];if(!C&&op.rep.length){const r=await trdReq('fs/trash-list');if(!r.j.ok){cx.again();return say(trdSay(r.j.error),true)}L=r.j.items||[]}
 const has=e=>e&&(C?TR.some(t=>trKey(t)==trKey(e)):L.some(i=>i.trash==e.trash&&i.name==e.name)),R=op.rep.filter(x=>{if(has(x.ent))return true;left.push(pn(x));return false});
 /* changed since? (a copy only: what a move brought goes back as it is now) */
 if(!op.move){const look=rdLooks(),ch=[];for(const x of[...R,...op.plain.filter(x=>x.top)]){if(C){if(node(x.to)!=null&&(x.ent?!rpStill(x.to,x.w):cx.same&&!cx.same(x.to,x.mark)))ch.push(x);continue}
   if(x.dir)continue;const m=await look(xfRParent(x.to)),i=m&&m.get(x.to.split('/').pop());if(i&&(i.size!==x.size||x.mtime>0&&Math.abs(i.mtime-x.mtime)>2000))ch.push(x)}
  if(ch.length&&!await cx.sure(ch.map(x=>x.to))){cx.again();return}}
 const J={ac:new AbortController(),cancel:false,bytes:0,set(){}},mk=p=>{let d=fs;for(const k of p){if(!isDir(d))return null;if(!rpOwn(d,k))d[k]={};d=d[k]}return isDir(d)?d:null};
 if(op.move)for(const d of op.rm.slice().reverse()){if(d.c)mk(d.c);else await rdPost('fs/mkdir?path='+rdQ(d.r)).catch(()=>{})}
 /* one file back to its source: whole and compared there first, then taken from here */
 const home=async x=>{const f=x.from;
  if(f.r){if(await rdThere(f.r)!==false)return'its old place is taken';
   if(!C)try{await rdMv(x.to,f.r);return''}catch(e){if(!rdOther(e))return rdSaid(e.message)}
   try{const v=C?node(x.to):null;if(C&&typeof v!='string')return'it is not there any more';let size=x.size;if(!C){const m=await xfRList(xfRParent(x.to)),i=m&&m.find(i=>i.name==x.to.split('/').pop());if(!i)return'it is not there any more';size=i.size}else size=Math.max(0,sizeOf(v));
    let half=false;try{await xfOntoR(C?{v,size,mtime:(fileMeta(x.to)||{}).m||0}:{src:x.to,size,mtime:x.mtime},f.r,J,()=>{},()=>{half=true},2)}catch(e){if(half)await rdDel(f.r);throw e}
    if(C){const D=dirOf(x.to);if(D[x.to.at(-1)]===v)delete D[x.to.at(-1)];fsSave();await rpSettle()}else if(!await rdDel(x.to))return'the original could not be removed';return''}catch(e){return rdSaid(e.message)}}
  const D=mk(f.c.slice(0,-1)),k=f.c.at(-1);if(!D||rpOwn(D,k))return'its old place is taken';
  try{const m=await xfRList(xfRParent(x.to)),i=m&&m.find(i=>i.name==x.to.split('/').pop());if(!i)return'it is not there any more';const{val}=await xfIntoC(x.to,i.size,k,J,()=>{},2,false);D[k]=val;const wr=await rpWritten([f.c]);if(typeof hdOn=='function'&&hdOn()&&!(HD.snap.get(hdRel(hdHomeParts(rpC(f.c))))||{}).v)return'it is not saved on the disk yet';return await rdDel(x.to)?'':'the original could not be removed'}catch(e){return rdSaid(e.message)}};
 let k=0;for(const x of R){let w='',ne=null;const e=C?TR.find(t=>trKey(t)==trKey(x.ent)):x.ent;
  if(op.move){if(C?node(x.to)!=null:await rdThere(x.to)!==false)w=await home(x);if(!w)w=C?x.way=='disk'?await rpBackDisk({to:x.to},e,false):await rpBackMem({to:x.to},e,false):await trdRestore1(e)}
  else if(C)w=x.way=='disk'?await rpBackDisk(x,e,false):await rpBackMem(x,e,false);
  else{if(await rdThere(x.to)){const r=await trdReq('fs/trash?path='+rdQ(x.to),1);if(r.j.ok)ne=r.j;else w=trdSay(r.j.error)}if(!w){w=await trdRestore1(e);if(w&&ne)await trdRestore1(ne)}}
  if(w)bad.push(pn(x)+': '+T_(w));else k++}
 if(op.move){for(const x of op.plain.slice().reverse()){if(!x.from)continue;const w=x.whole?await rdMv(x.to,x.from.r).then(()=>'',e=>rdSaid(e.message)):await home(x);if(w)bad.push(pn(x)+': '+T_(w))}
  for(const d of op.mk.slice().reverse()){if(!C)await rdDel(d);else{const v=node(d);if(isDir(v)&&!Object.keys(v).length){fsSave();await rpSettle();if(await rpBare(d))delete dirOf(d)[d.at(-1)]}}}}
 else{const Pn=op.plain.filter(x=>x.top);if(C){const p=Pn.filter(x=>node(x.to)!=null).map(x=>x.to);if(p.length)trashPut(p)}else for(const x of Pn){const r=await trdReq('fs/trash?path='+rdQ(x.to),1);if(!r.j.ok&&r.status!=404)bad.push(pn(x)+': '+trdSay(r.j.error))}}
 fsSave();if(C)trSave();else trdChanged();
 let msg=k?T_('Undone. The old files are back.'):left.length||bad.length?'':T_('Undone.');if(left.length)msg+=(msg?' ':'')+xlT('Not undone, the old one is not in the Trash any more: {w}',{w:left.slice(0,3).join(', ')});if(bad.length)msg+=(msg?' ':'')+xlT('Not done: {w}',{w:bad.slice(0,3).join('; ')});
 try{cx.result&&cx.result({msg,ok:!(left.length||bad.length)})}catch(e){}xfChanged();say(msg,!!(left.length||bad.length))}
