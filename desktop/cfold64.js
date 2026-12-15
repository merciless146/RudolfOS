/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 20, item 1): C:\ folded into the account's home =====
   Until now C:\ outside C:\USERS (README.TXT, PROGRAMS, WINDOWS, the emulators' EMUZIPS, Quake's data, whatever was saved at the top
   of C:) was one record for every account ("fs:system", in the browser's storage and rudolfd's mirror at /home/rudolf/.rudolf-idb),
   outside every account's encrypted folder: what one account saved there, every other account and Guest could read and change.
   For an account whose files are on the disk (home56.js) it becomes the account's own, a folder of its home: "Drive C"
   (/persist/accounts/<id>/Drive C, inside its fscrypt folder; ~/Drive C for its Linux apps, Debian and Wine).
   - The move, once per account, in the background after its first sign-in on this version, from the main desktop page only (not an
     app window of the native desktop): C:\'s files are written into a hidden folder of the home (.cfold), large files copied on
     the disk (home/copy, or home/adopt with keep=1: C:\'s record still names them for the accounts that have not moved yet), then
     everything is read back and compared (SHA-256 of each file, the size of large ones); only then is .cfold renamed "Drive C" and
     the account switched (USER.cfold). A move that is stopped (signed out, the computer off, the disk full) changes nothing: .cfold
     is written again from the start at the next sign-in. Nothing is deleted from C:\'s shared record (the other accounts, and
     the sign-in screen, still use it). A line in System health either way.
   - After it, C:\ for that account IS its Drive C: fs['C:'] is the home's own folder object, so every old C:\ path (favourites,
     recent files, settings, an app's last folder, a .lnk, C:\PROGRAMS\EMUZIPS, C:\PROGRAMS\QUAKE) opens the same file, now in the
     home; C:\USERS is still there (not enumerable, so the home is never walked into itself), and saving goes to the disk with the
     rest of the home (hdSync). "fs:system" is written from the shared record kept aside (FSSYSC, core25.js), never from this.
   - Guest: C:\ is a copy of the shared record, in memory only, gone at sign-out (Guest could change every account's C:\ until now).
   - Accounts whose files are not on the disk (no RUDOLFDATA, the browser-only version, live sessions) keep C:\ as it was. */
const CF={on:false,view:null,sys:null,moving:0,guest:false};
const CF_DIR='DRIVE C',CF_DISK='Drive C',CF_STAGE='.cfold',CF_MARK='.rudolf-cfold';
HD_TOP[CF_DIR]=CF_DISK;HD_TOPR[CF_DISK]=CF_DIR;   /* (the page's name and the disk's, as the home's other folders) */
/* C:\'s shared record without its account folders: name → value */
function cfShared(){const S=CF.sys||fs['C:'],o={};if(isDir(S))for(const k of Object.keys(S))if(k!='USERS')o[k]=S[k];return o}
/* fs['C:'] becomes VIEW (the account's Drive C, or Guest's copy); C:\USERS stays reachable through it */
function cfAttach(view,guest){if(!CF.sys)CF.sys=fs['C:'];
 Object.defineProperty(view,'USERS',{value:CF.sys.USERS,enumerable:false,writable:true,configurable:true});
 CF.view=view;CF.guest=!!guest;FSSYSC=CF.sys;fs['C:']=view;CF.on=true;try{ensureSysFolders()}catch(e){}}
function cfDetach(){if(!CF.on)return;const v=CF.view,d=v&&Object.getOwnPropertyDescriptor(v,'USERS');if(d&&!d.enumerable)delete v.USERS;
 fs['C:']=CF.sys;FSSYSC=null;CF.on=false;CF.view=null;CF.sys=null;CF.guest=false}
/* the home's Drive C replaced or gone (a Linux app deleted it, Restore, a rename in File Explorer): C:\ follows what the home has */
function cfCheck(){if(!CF.on||CF.guest||!HOME)return;const h=HOME[CF_DIR];if(h===CF.view)return;
 const old=CF.view,d=old&&Object.getOwnPropertyDescriptor(old,'USERS');if(d&&!d.enumerable)delete old.USERS;
 const nv=isDir(h)?h:(HOME[CF_DIR]={});const sys=CF.sys;CF.on=false;CF.sys=sys;cfAttach(nv)}
/* every folder and file of a tree: [{r,d}] and [{r,v}] (strings only, as the home keeps them) */
function cfList(o,pre,out){out=out||[];for(const k of Object.keys(o)){const v=o[k],r=pre?pre+'/'+k:k;if(isDir(v)){out.push({r,d:1});cfList(v,r,out)}else if(typeof v=='string')out.push({r,v})}return out}
const cfLog=m=>{try{logEvt('sys',m)}catch(e){}try{hlNote('account',m)}catch(e){}};
/* the move (see above); true once the account's C:\ is its own */
async function cfMove(a){const acct=uid(),q='acct='+encodeURIComponent(acct),home=HOME,t0=Date.now();
 if(CF.moving||a.cfold||!hdOn()||a!==USER)return false;CF.moving=1;
 const prog=t=>{try{notify('Moving C:\\ into your home',t,{quiet:true,toast:4000,tag:'cfold'})}catch(e){}};
 const P=HD_ROOT+acct+'/',enc=encodeURIComponent;let staged=false;
 try{await HD.chain;
  /* a "Drive C" already in the home: this move's own, finished on the disk but not switched (the page stopped just then), is
     used as it is; anything else of that name is the account's own folder, and the move waits until it is renamed */
  if(isDir(home[CF_DIR])){let ours=false;try{await rd('home/stat?'+q+'&path='+enc(CF_DISK+'/'+CF_MARK));ours=true}catch(e){}
   if(!ours)throw new Error('a folder named "'+CF_DISK+'" is already in your home: rename it, and C:\\ moves at your next sign-in');
   if(USER!==a||HOME!==home)return false;
   a.cfold=Date.now();saveUser();cfAttach(home[CF_DIR]);cfLog(`${a.n}'s C:\\ is in the home's ${CF_DISK} (a move finished earlier)`);return true}
  const src=cfShared(),all=cfList(src,''),dirs=all.filter(x=>x.d),files=all.filter(x=>!x.d);
  /* an earlier attempt's copy is this move's own: written again from the start */
  await rdPost('home/delete?'+q+'&path='+enc(CF_STAGE));staged=true;
  await rdPost('home/mkdir?'+q+'&path='+enc(CF_STAGE));
  for(const x of dirs)await rdPost('home/mkdir?'+q+'&path='+enc(CF_STAGE+'/'+x.r));
  const sums=new Map(),left=[],nv=new Map();let n=0,bytes=0,tp=Date.now();
  for(const x of files){const to=CF_STAGE+'/'+x.r;
   if(isDlRef(x.v)){const i=dlRefInfo(x.v);
    if(i&&i.p.startsWith(P)&&!i.p.slice(P.length).startsWith(CF_STAGE+'/')){await rdPost('home/copy?'+q+'&from='+enc(i.p.slice(P.length))+'&to='+enc(to)+'&replace=1');sums.set(x.r,{s:i.s});nv.set(x.r,dlMkRef(P+CF_DISK+'/'+x.r,i.s||0,i.av||'none'))}
    else if(i){try{await rdPost('home/adopt?'+q+'&from='+enc(i.p)+'&to='+enc(to)+'&keep=1');sums.set(x.r,{s:i.s});nv.set(x.r,dlMkRef(P+CF_DISK+'/'+x.r,i.s||0,i.av||'none'))}
     catch(e){if(/disk is full/.test(e.message))throw e;left.push(x.r)}}   /* (another account's download, or gone: not this account's to take) */
    else left.push(x.r)}
   else{const b=hdBytes(x.v);await rd('home/write?'+q+'&path='+enc(to)+'&mkdirs=1',{method:'POST',body:b});sums.set(x.r,{h:await hdSha(b),s:b.length});bytes+=b.length}
   if(++n%200==0||Date.now()-tp>5000){tp=Date.now();prog(n.toLocaleString()+' of '+files.length.toLocaleString()+' files…')}}
  await rd('home/write?'+q+'&path='+enc(CF_STAGE+'/'+CF_MARK),{method:'POST',body:new TextEncoder().encode(acct+' '+new Date().toISOString()+'\n')});
  /* read back and compared */
  const t=await rd('home/tree?'+q+'&path='+enc(CF_STAGE));if(t.more)throw new Error('too many files to check');
  const disk=new Map((t.items||[]).filter(i=>i.p.startsWith(CF_STAGE+'/')).map(i=>[i.p.slice(CF_STAGE.length+1),i])),bad=[];
  for(const[r,w]of sums){const i=disk.get(r);if(!i||i.d||(w.s!=null&&i.s!==w.s)){bad.push(r);continue}
   if(w.h){const back=await rd('home/read?'+q+'&path='+enc(CF_STAGE+'/'+r)).then(x=>x.arrayBuffer()).then(x=>new Uint8Array(x)).catch(()=>null);if(!back||await hdSha(back)!==w.h)bad.push(r)}}
  for(const x of dirs){const i=disk.get(x.r);if(!i||!i.d)bad.push(x.r)}
  if(bad.length)throw new Error(bad.length+' item(s) did not arrive as they were ('+bad.slice(0,3).join(', ')+')');
  if(USER!==a||HOME!==home)throw new Error('signed out during the move');
  await rdPost('home/rename?'+q+'&from='+enc(CF_STAGE)+'&to='+enc(CF_DISK));staged=false;
  /* the switch: C:\ as it is now (a change made during the move is written next, as any change), the written files its snapshot */
  a.cfold=Date.now();saveUser();
  const view=oaCopyCF(cfShared());
  for(const r of left){const parts=r.split('/');let o=view;for(const k of parts.slice(0,-1))o=o&&o[k];if(isDir(o)&&o[parts.at(-1)]===files.find(f=>f.r==r).v)delete o[parts.at(-1)]}
  for(const[r,v]of nv){const parts=r.split('/');let o=view;for(const k of parts.slice(0,-1))o=o&&o[k];if(isDir(o)&&isDlRef(o[parts.at(-1)]))o[parts.at(-1)]=v}
  for(const x of dirs)HD.snap.set(CF_DISK+'/'+x.r,{d:1});HD.snap.set(CF_DISK,{d:1});
  for(const x of files){const i=disk.get(x.r);if(!sums.has(x.r)||!i)continue;HD.snap.set(CF_DISK+'/'+x.r,{v:nv.get(x.r)||x.v,ver:i.v})}
  home[CF_DIR]=view;cfAttach(view);hdSync();
  try{EXPL.forEach(f=>f())}catch(e){}
  cfLog(`${a.n}'s C:\\ moved into the home's ${CF_DISK} (${files.length-left.length} files, ${dirs.length} folders, ${(bytes/1048576).toFixed(1)} MB, ${((Date.now()-t0)/1000).toFixed(1)} s)`+(left.length?`; ${left.length} large file(s) of another account's left in C:\\'s shared record: ${left.slice(0,3).join(', ')}`:''));
  notify('C:\\ is in your home now','Its files are in your home\'s '+CF_DISK+' folder, encrypted with your account\'s key and yours alone; C:\\ paths still open them. Linux apps see the same files.',{tag:'cfold',quiet:true});
  return true
 }catch(e){console.warn('C: move',e);
  if(staged)rdPost('home/delete?'+q+'&path='+enc(CF_STAGE)).catch(()=>{});   /* (only this move's own copy: C:\ itself is untouched) */
  cfLog(`${a.n}'s C:\\ could not be moved into the home: ${e.message}`);
  notify('C:\\ stays where it was','Moving it into your home did not work ('+e.message+'). Nothing was lost; it is tried again at your next sign-in.',{kind:'warn',tag:'cfold'});
  return false}finally{CF.moving=0}}
/* a copy of the tree's folders that shares the files' strings (as oneapp59.js's oaCopy) */
function oaCopyCF(v){if(isDir(v)){const o={};for(const k of Object.keys(v))o[k]=oaCopyCF(v[k]);return o}return v}
/* C:\'s shared record emptied (Part 20 item 1's last step): once every account (Guest aside) has its own C:\ in its home, the last
   of them for 7 days (as an account's old record: home56.js HD_KEEP, so an update that goes back still finds it), and each has been
   looked at by the vault's pass since its move (vault64.js "vdone:", so its games are in its home or pinned): back to what a new
   computer starts with (base_v24.html defaults), for the sign-in screen, Guest's copy and accounts made later. From the main page
   only. An account whose files are not on the disk still uses the record: then nothing happens. The games only it named
   are then deleted by the vault's clean-up. true when it was emptied now */
async function cfEmpty(){if(cfApp()||!CF.on||CF.guest||CF.moving||!CF.sys||!USER||!Array.isArray(ACCTS))return false;
 const all=ACCTS.filter(a=>a&&a.r!='guest').map(a=>rvAcctId(a)==uid()?USER:a);if(!all.length||!all.includes(USER))return false;
 let last=0;for(const a of all){if(!a.disk||!a.cfold)return false;last=Math.max(last,a.cfold)}
 if(Date.now()-last<HD_KEEP)return false;
 if((await rvGet('sav','cfempty'))>last)return false;   /* (done since: what the sign-in screen makes there is its own) */
 for(const a of all)if(!((await rvGet('sav',RVK.done+rvAcctId(a)))>a.cfold))return false;
 const C=CF.sys;if(!CF.on||!C)return false;const fresh=JSON.parse(JSON.stringify(defaults['C:'])),old={};for(const k of Object.keys(C))if(k!='USERS')old[k]=C[k];
 const n=cfList(old,'').filter(x=>!x.d).length;for(const k of Object.keys(old))delete C[k];Object.assign(C,fresh);fsSave();await rvPut('sav','cfempty',Date.now());
 cfLog(`C:\\'s old shared record was emptied (${n} files): every account has had its own C:\\ in its home for 7 days`);return true}
const cfApp=()=>typeof ONEAPP!='undefined'&&!!ONEAPP;
{const _hl=homeLoad;homeLoad=async function(){const r=await _hl.apply(this,arguments);
 try{cfDetach();const a=USER;
  if(a&&a.r=='guest'&&typeof RD!='undefined'&&RD){cfAttach(oaCopyCF(cfShared()),true)}   /* Guest: a throwaway copy */
  else if(a&&hdOn()){
   if(a.cfold){if(!isDir(HOME[CF_DIR]))HOME[CF_DIR]={};cfAttach(HOME[CF_DIR])}
   else if(!cfApp())setTimeout(()=>{if(USER===a&&hdOn()&&!a.cfold)cfMove(a)},2000)}
 }catch(e){console.warn('C: fold',e)}
 try{EXPL.forEach(f=>f())}catch(e){}return r}}
{const _hu=homeUnload;homeUnload=function(){try{cfDetach()}catch(e){}return _hu.apply(this,arguments)}}
{const _hs=homeSave;homeSave=function(){try{cfCheck()}catch(e){}return _hs.apply(this,arguments)}}
