/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 8, item 2): a new file key, the page's half =====
   rudolfd makes the new key and moves the account's folders under it (iso/sys/rudolfd-rekey.inc says how, and what a stop at any
   step leaves); the page keeps the account's copies of it that only the page makes:
   - the password's copy (a.fk): rudolfd seals it with the password's key ("pb"), the page checks that it opens and keeps it;
   - the administrators' copies (a.ak: ECDH to each administrator's public key, acct50.js acWrapAll): the old ones are taken away
     before the change is kept, and made again for the new key after it (and, should the page stop in between, at the account's
     next sign-in: acctKeys makes the copies that are missing);
   - the "home:" record of C:'s files kept 7 days after a move to the disk (sealed with the file key itself): sealed again.
   The security keys' copy is rudolfd's (sealed with the keys' secret). The files move at the next sign-in, before anything of
   the account runs: the caller signs out after rkMake answers ok.
   Settings' row ("User Settings › Sign-in options › Make a new file key…") and its dialog are Freebuff's: they call rkInfo for
   what to say first (the space it needs) and rkMake with the password. */
window.__rekey64=1;
const rkBytes=h=>new Uint8Array(String(h||'').match(/../g).map(x=>parseInt(x,16)));
const rkSame=(a,b)=>a&&b&&a.length==b.length&&a.every((x,i)=>x===b[i]);
async function rkReq(path,body){if(!RD)throw new Error('This needs the installed Rudolf OS.');
 const r=await fetch('/api/'+path,{method:body?'POST':'GET',headers:{'X-Rudolf-Token':RD.token},body:body?JSON.stringify(body):undefined});
 let j={};try{j=await r.json()}catch(e){}j.status=r.status;return j}
const rkQ=()=>'acct='+encodeURIComponent(uid());
async function rkFlush(){try{if(window.__rudolfLsFlush)await window.__rudolfLsFlush()}catch(e){}}
/* what to say before asking: {state:'none'|'new'|'committed', bytes, need, free} (need: the free space it takes), or null */
async function rkInfo(){if(typeof RD=='undefined'||!RD||!USER||USER.r=='guest'||!USER.disk)return null;try{const j=await rkReq('home/rekey?'+rkQ());return j.ok?j:null}catch(e){return null}}
/* "Make a new file key…": PW, the account's own password; OPT.touch() is called when one of its security keys must be touched.
   {ok:true}: the change is kept, and the caller signs out (the files move at the next sign-in); otherwise {ok:false,error,need?} */
async function rkMake(pw,opt){opt=opt||{};
 if(!USER||USER.r=='guest')return{ok:false,error:'Guest has no file key.'};
 if(!USER.disk)return{ok:false,error:'Your files are not on the disk yet: sign out and in again first.'};
 if(!PKEY||!FKRAW)return{ok:false,error:'Your account\'s key is not open: sign out and in again first.'};
 const a=USER,q=rkQ();
 let r=await rkReq('home/rekey?'+q,{n:a.n,p:pw});
 if(r.status==401&&r.need=='key'){try{opt.touch&&opt.touch()}catch(e){}r=await rkReq('home/rekey?'+q,{n:a.n,p:pw,k:true})}
 if(!r.ok)return{ok:false,error:r.error||'The new file key was not made.',need:r.need};
 const nf=rkBytes(r.fk);r.fk=null;
 const undo=async(why)=>{try{await rkReq('home/rekey/cancel?'+q,{})}catch(e){}return{ok:false,error:why}};
 if(nf.length!=32||rkSame(nf,FKRAW))return undo('The new file key was not made (its answer was not one).');
 /* the password's copy: it must open to the new key with this session's password key */
 if(r.pb){let back=null;try{back=await acDec(PKEY,r.pb)}catch(e){}if(!rkSame(back,nf))return undo('The new key\'s copy for your password did not open: nothing was changed.')}
 else if(a.fk)return undo('The new key\'s copy for your password is missing: nothing was changed.');
 const was={fk:a.fk,ak:a.ak};
 if(r.pb)a.fk=r.pb;delete a.ak;saveUser();await rkFlush();
 /* kept: rudolfd checks that the account's record (its copy of the page's storage) has the new box */
 let c=null;for(let i=0;i<5;i++){c=await rkReq('home/rekey/commit?'+q,{});if(c.ok||c.status!=409||!r.pb)break;await new Promise(k=>setTimeout(k,700));await rkFlush()}
 if(!c||!c.ok){const u=await undo((c&&c.error)||'The new file key was not kept: nothing was changed.');if(was.fk)a.fk=was.fk;else delete a.fk;if(was.ak)a.ak=was.ak;saveUser();await rkFlush();return u}
 /* from here the new key is the account's: the administrators' copies, and the page's record sealed with the old key */
 try{await acWrapAll(a,nf)}catch(e){console.warn('rekey64 copies',e)}
 try{const rec=await kvGet('home:'+uid());if(rec&&rec.ct&&rec.k=='f'){const nk=await acFkKey(nf);let pt=null;try{pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:rec.iv},KEY,rec.ct)}catch(e){}
  if(pt){const iv=crypto.getRandomValues(new Uint8Array(12));await kvPutNow('home:'+uid(),{v:1,k:'f',iv,ct:await crypto.subtle.encrypt({name:'AES-GCM',iv},nk,pt)})}else await kvDel('home:'+uid())}}catch(e){console.warn('rekey64 record',e)}
 saveUser();await rkFlush();
 try{logEvt('sys',`${a.n} made a new file key (the files move under it at the next sign-in)`)}catch(e){}
 return{ok:true}}
/* the sign-in: a change kept and the account's record from before it (a copy put back): the new key's box from rudolfd; and a word
   that the files are being moved */
if(typeof homeLoad=='function'){const _rk=homeLoad;homeLoad=async function(){const a=USER;
 if(typeof RD!='undefined'&&RD&&a&&a.r!='guest'&&a.disk&&PKEY){let j=null;try{j=await rkReq('home/rekey?'+rkQ())}catch(e){}
  if(j&&j.ok&&j.state=='committed'){
   if(j.pb&&JSON.stringify(a.fk)!==JSON.stringify(j.pb)){try{const nf=await acDec(PKEY,j.pb);if(nf.length==32){a.fk=j.pb;FKRAW=nf;KEY=await acFkKey(nf);saveUser()}}catch(e){}}
   try{notify('Moving your files under your new file key','This can take a few minutes. Nothing is lost if it is stopped: it is finished at your next sign-in.',{quiet:true,toast:6000,tag:'rekey64'})}catch(e){}}}
 return _rk.apply(this,arguments)}}
