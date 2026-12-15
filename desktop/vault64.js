/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 20, item 1, step 2): the games kept in the browser's storage, into the home =====
   Games and other large files added to Emu, the Flash player or Quake (rvIngest) are kept in the browser's IndexedDB ("bd95vault",
   mirrored by rudolfd to /home/rudolf/.rudolf-idb), and C:\ names them "rudolfrom:ID:SIZE". That store is one for every account,
   outside every encrypted folder; a home kept on the disk (home56.js) had only the reference's text on the disk, so the game's bytes
   stayed outside it, and its Linux apps, Debian and Wine saw a 30-byte text file instead of the game.
   - Now every such reference in a home kept on the disk is written into the home as the file itself, by the home's own save
     (home56.js hdSyncFor, op "vault"; from the main desktop page only, not an app window of the native desktop, so two pages never
     write the same file): C:\ then names the file in the home (a "rudolfdisk:" reference to its own path, as large files always
     were), and the file on the disk is the game. That covers what C:\'s move into the home (cfold64.js) wrote, what the account's
     own folders held, and every game added from now on (written into the home at the next save). Missing from the browser's
     storage: left as it was. A line in System health.
   - At sign-in, the small files of the home not read yet (hdLoadTree reads the first 400) are looked at too: a file that is a
     reference's text becomes the reference again, and is written as the game.
   - A game's bytes are deleted from the browser's storage only when no account can still need them: nothing open here names it
     (C:\, C:\'s shared record, the Trash, the quarantine), no home on the disk keeps its reference's text ("vpin:ACCOUNT:ID",
     written before such a text is written), every account has signed in once on this version (its home looked at: "vdone:ACCOUNT"),
     and it is more than a day old (a game an app window has just added). Until 1.6.4 the clean-up deleted every entry the page
     did not see, 9 s after it started: before anyone signed in, so a game in an account's own folders (C:\USERS\NAME, encrypted,
     not open) lost its bytes at the next start.
   - Emu, the Flash player, Quake and the Lua bridge open a file kept on the disk as they open one from the browser's storage. */
const RVK={pin:'vpin:',done:'vdone:'},RVX={seen:new Map(),miss:new Set(),conv:new Map(),sweep:0,logged:new Set()};
const rvHere=()=>!(typeof ONEAPP!='undefined'&&ONEAPP);   /* (the main desktop page, not an app window of the native desktop) */
const rvAcctId=a=>a?(a.id||'u-'+String(a.n).toLowerCase()):'';
const rvPin=(acct,id)=>rvPut('sav',RVK.pin+acct+':'+id,Date.now()).catch(()=>{});
const rvUnpin=(acct,id)=>rvDel('sav',RVK.pin+acct+':'+id).catch(()=>{});
/* the references a tree holds: ID set */
function rvIdsIn(v,out){out=out||new Set();if(isDir(v)){for(const k in v)rvIdsIn(v[k],out)}else if(isStub(v))out.add(stubId(v));return out}
/* the home's save asks: write this reference as the game? */
function hdVaultDue(acct,r,v){return rvHere()&&isStub(v)&&!RVX.miss.has(stubId(v))&&!HD.vq.has(acct+'|'+r)}
async function hdVaultBytes(acct,id){let b=null;try{b=await rvGet('rom',id)}catch(e){}
 if(!b){RVX.miss.add(id);if(!RVX.logged.has(id)){RVX.logged.add(id);try{hlNote('account',`a game kept in the browser's storage (${id}) is not there any more: its reference stays in the home as it was`)}catch(e){}}return null}
 return new Uint8Array(b)}
function hdVaultDone(acct,id,rel,n){rvUnpin(acct,id);const c=RVX.conv.get(acct)||{n:0,b:0};c.n++;c.b+=n;RVX.conv.set(acct,c)}
/* the account's home looked at, once a sign-in, from the main page: the small files not read yet, every reference pinned, then
   the save writes them as files; the session's set kept, so a reference that leaves the home (deleted, or written as the game)
   is unpinned */
async function rvPass(a){if(!rvHere()||!a||a.r=='guest'||!HOME||HOMELOCKED)return;
 const acct=rvAcctId(a),home=HOME,disk=typeof hdOn=='function'&&hdOn();
 try{
  if(disk){await HD.chain;const all=hdWalk(home,[],new Map());let n=0;
   for(const[r,x]of all){if(x.d||n>=2000)continue;const i=isDlRef(x.v)&&dlRefInfo(x.v);if(!i||!(i.s>0&&i.s<=96)||hdRefRel(x.v,acct)!==r)continue;n++;
    let t='';try{t=new TextDecoder().decode(await hdRead(r,acct))}catch(e){continue}
    if(USER!==a||HOME!==home)return;
    if(isStub(t)&&x.o[x.k]===x.v){x.o[x.k]=t;const s=HD.snap.get(r);HD.snap.set(r,{v:t,ver:s&&s.ver})}}}
  const ids=rvIdsIn(home);for(const id of ids)await rvPin(acct,id);
  RVX.seen.set(acct,ids);
  await rvPut('sav',RVK.done+acct,Date.now());
  if(disk){hdSync();await HD.chain;await HD.chain}
  const c=RVX.conv.get(acct);if(c&&c.n){RVX.conv.delete(acct);try{hlNote('account',`${c.n} game file(s) (${(c.b/1048576).toFixed(1)} MB) moved from the browser's storage into ${a.n}'s home`)}catch(e){}}
  try{await cfEmpty()}catch(e){console.warn('C: shared record',e)}   /* (item 1's last step: cfold64.js) */
  rvSweepSoon()
 }catch(e){console.warn('vault pass',e)}}
/* at each save from the main page: pins follow what the home names now */
function rvTrack(){if(!rvHere()||!USER||USER.r=='guest'||!HOME||HOMELOCKED)return;const acct=rvAcctId(USER),old=RVX.seen.get(acct);if(!old)return;
 const now=rvIdsIn(HOME);let ch=0;for(const id of now)if(!old.has(id)){rvPin(acct,id);ch=1}for(const id of old)if(!now.has(id)){rvUnpin(acct,id);ch=1}
 RVX.seen.set(acct,now);if(ch)rvSweepSoon()}
/* what this page has open that names the vault: C:\ (and its shared record, folded away: cfold64.js), the other drives, the Trash,
   the quarantine */
function rvMemRefs(){const keep=new Set();rvIdsIn(fs,keep);
 try{if(typeof CF!='undefined'&&CF.on&&CF.sys){rvIdsIn(CF.sys,keep);if(CF.sys.USERS)rvIdsIn(CF.sys.USERS,keep)}}catch(e){}
 try{TR.forEach(e=>rvIdsIn(e.v,keep))}catch(e){}try{QUAR.forEach(e=>rvIdsIn(e.data,keep))}catch(e){}return keep}
const rvAge=k=>{const t=parseInt(String(k).slice(1,9),36);return t>1e12&&t<Date.now()+864e5?Date.now()-t:-1};
async function rvSweep(){if(!rvHere())return 0;
 const accts=(typeof ACCTS!='undefined'&&Array.isArray(ACCTS)?ACCTS:[]).filter(a=>a&&a.r!='guest');if(USER&&USER.r!='guest'&&!accts.includes(USER))accts.push(USER);
 if(!accts.length)return 0;   /* (no account known yet: a home this page cannot see may name anything) */
 const sk=new Set((await rvKeys('sav')).map(String));
 for(const a of accts)if(!sk.has(RVK.done+rvAcctId(a)))return 0;   /* (an account not looked at on this version yet) */
 const pinned=new Set([...sk].filter(k=>k.startsWith(RVK.pin)).map(k=>k.slice(k.lastIndexOf(':')+1))),keep=rvMemRefs();let n=0;
 for(const k of await rvKeys('rom')){const age=rvAge(k);if(keep.has(String(k))||pinned.has(String(k))||age<864e5)continue;await rvDel('rom',k);n++}
 if(n)try{hlNote('account',`${n} game file(s) no account names any more deleted from the browser's storage`)}catch(e){}
 return n}
function rvSweepSoon(){clearTimeout(RVX.sweep);RVX.sweep=setTimeout(()=>rvSweep().catch(()=>{}),5000)}
setTimeout(()=>rvSweep().catch(()=>{}),9000);   /* (replaces the clean-up of 9 s after the start) */
{const _hl=homeLoad;homeLoad=async function(){const r=await _hl.apply(this,arguments);const a=USER;
 try{if(a&&a.r!='guest')setTimeout(()=>{if(USER===a)rvPass(a)},300)}catch(e){}return r}}
{const _hs=homeSave;homeSave=function(){const r=_hs.apply(this,arguments);try{rvTrack()}catch(e){}return r}}
{const _hu=homeUnload;homeUnload=function(){try{if(USER)RVX.seen.delete(rvAcctId(USER))}catch(e){}return _hu.apply(this,arguments)}}   /* (the next sign-in looks again) */
/* a file named by C:\ as the game: in the browser's storage, a data: URL, or kept on the disk */
const mmData=n=>typeof n=='string'&&(n.startsWith('data:')||isStub(n)||isDlRef(n));
async function mmRefBytes(n){const rel=typeof hdOn=='function'&&hdOn()?hdRefRel(n):null;
 if(rel!=null)return await hdRead(rel);
 const r=await fetch(await dlLink(n));if(!r.ok)throw new Error('This file kept on the disk could not be read.');return new Uint8Array(await r.arrayBuffer())}
