// 1.6.4 (docs/plan-1.6.4.md Part 8, item 2): the page's half of a new file key (desktop/rekey64.js, with acct50.js's copies for the
// administrators) run as the page runs it: both files in one context with Node's WebCrypto (the browser's), the page's storage copy
// in LSFILE (rudolfd's lsync copy: saveUser writes it, as the page's copy reaches rudolfd), the page's database ("kv") in a JSON file,
// and every /api/ request answered by rudolfd's own code (fixtures/rekeyapi.c, as FIX names it, one process per request as rudolfd).
//   node rekeypage.js make LS KEYS KV              Ann (an administrator), Bob and Cat: their files on the disk; Bob's and Cat's
//                                                  copies for Ann; Bob's "home:" record from before the move to the disk
//   node rekeypage.js keys LS NAME PW              {"fk","home"}: the account's file key from its password's copy, its folder's key
//   node rekeypage.js admin LS ADMIN PW TARGET     {"fk","home"}: TARGET's, from ADMIN's copy (null when there is none)
//   node rekeypage.js rekey LS KV NAME PW [FKHEX]  rkMake as NAME signed in (FKHEX: its key when the password has no copy)
//   node rekeypage.js kvopen KV ID FKHEX           the "home:" record opened with that file key
//   node rekeypage.js restore LS BACKUP-LS          a backup's accounts put back as restoreAll does (rkRestoreKeep)
//   node rekeypage.js heal LS NAME PW              the sign-in's step (homeLoad): {"fk": the key the page then has, "changed"}
const {webcrypto} = require('crypto'), fs = require('fs'), vm = require('vm'), cp = require('child_process'), path = require('path'), os = require('os');
const DESK = path.join(__dirname, '../../../../desktop');
const hex = u => Buffer.from(u).toString('hex'), unhex = h => new Uint8Array(Buffer.from(h, 'hex'));
const [cmd, ...A] = process.argv.slice(2);
function kvLoad(f) { if (!f || !fs.existsSync(f)) return {}; const o = JSON.parse(fs.readFileSync(f)); for (const k in o) { const v = o[k]; if (v && v.iv) { v.iv = unhex(v.iv); v.ct = unhex(v.ct).buffer } } return o }
function kvSave(f, o) { const out = {}; for (const k in o) { const v = o[k]; out[k] = v && v.iv ? {...v, iv: hex(new Uint8Array(v.iv)), ct: hex(new Uint8Array(v.ct))} : v } fs.writeFileSync(f, JSON.stringify(out)) }
function page(ls, kvf) {
  const L = ls ? JSON.parse(fs.readFileSync(ls)) : {data: {bd95user: JSON.stringify({accts: []})}};
  const KV = kvLoad(kvf), log = [];
  const ctx = {crypto: webcrypto, TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, JSON, Promise, setTimeout, console, btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary')};
  ctx.window = ctx; ctx.RD = {token: 'test'}; ctx.ACCTS = JSON.parse(L.data.bd95user).accts; ctx.USER = null;
  ctx.saveUser = () => { L.data.bd95user = JSON.stringify({accts: ctx.ACCTS}); L.gen = (L.gen || 0) + 1; if (ls) fs.writeFileSync(ls, JSON.stringify(L)) };
  ctx.kvGet = async k => KV[k]; ctx.kvPutNow = async (k, v) => { KV[k] = v; if (kvf) kvSave(kvf, KV) }; ctx.kvDel = async k => { delete KV[k]; if (kvf) kvSave(kvf, KV) };
  ctx.logEvt = (k, t) => log.push(t); ctx.notify = (t, b) => log.push('notify: ' + t); ctx.EXPL = []; ctx.__log = log;
  ctx.homeLoad = async function () { ctx.__homeLoaded = 1 };
  ctx.fetch = async (url, o) => {
    const spec = (o.method || 'GET') + ' ' + url.replace(/^\/api\//, ''); let arg = spec;
    if (o.body != null) { const bf = path.join(os.tmpdir(), 'rekeypage-' + process.pid + '-' + Math.random().toString(36).slice(2)); fs.writeFileSync(bf, o.body); arg = spec + ' <' + bf; }
    const fix = process.env.FIX.split(' '); let out = '';
    try { out = cp.execFileSync(fix[0], [...fix.slice(1), arg], {env: process.env, timeout: 120000}).toString() } finally { if (arg !== spec) fs.unlinkSync(arg.split(' <')[1]) }
    const line = out.trim().split('\n').pop(), st = +((line.match(/^HTTP\/1\.1 (\d+)/) || [])[1] || 500), body = line.slice(line.indexOf('|') + 1);
    if (process.env.REKEY_TRACE) fs.appendFileSync(process.env.REKEY_TRACE, spec + ' -> ' + st + ' ' + body + '\n');
    return {status: st, ok: st < 300, json: async () => JSON.parse(body)};
  };
  vm.createContext(ctx);
  const pre = `const b64e=u=>btoa(String.fromCharCode(...new Uint8Array(u))),b64d=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));const PBK_IT=210000;
   async function pbkBits(pw,salt,bits){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);return crypto.subtle.deriveBits({name:'PBKDF2',salt:b64d(salt),iterations:PBK_IT,hash:'SHA-256'},k,bits)}
   async function pwMake(pw){const s=b64e(crypto.getRandomValues(new Uint8Array(16)));return'p2$'+s+'$'+b64e(await pbkBits(pw,s,256))}
   async function deriveKey(pw,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt:b64d(salt),iterations:PBK_IT,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
   const uid=()=>USER?(USER.id||'u-'+String(USER.n).toLowerCase()):'nobody';var KEY=null;
   async function hdKeyHex(raw,id){const k=await crypto.subtle.importKey('raw',raw,'HKDF',false,['deriveBits']);const b=await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-512',salt:new TextEncoder().encode('rudolf-os home folder'),info:new TextEncoder().encode(id)},k,512);return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}`;
  vm.runInContext(pre, ctx); vm.runInContext(fs.readFileSync(path.join(DESK, 'acct50.js'), 'utf8'), ctx); vm.runInContext(fs.readFileSync(path.join(DESK, 'rekey64.js'), 'utf8'), ctx);
  return {ctx, run: s => vm.runInContext(s, ctx), L, KV};
}
(async () => {
  if (cmd === 'make') {
    const [ls, keysf, kvf] = A, P = page(null, null), K = {};
    const accts = await P.run(`(async()=>{const out=[];for(const [n,pw,r,id] of [['Ann','pw-ann ü','admin','uAnnA1b2'],['Bob','bob-pass','user','uBobC3d4'],['Cat','cat-pass','user','uCatE5f6']]){
      const a={n,h:await pwMake(pw),r,id,ks:b64e(crypto.getRandomValues(new Uint8Array(16))),disk:1,last:1000};const pk=await deriveKey(pw,a.ks),raw=crypto.getRandomValues(new Uint8Array(32));a.fk=await acEnc(pk,raw);
      if(r=='admin'){const kp=await crypto.subtle.generateKey(ECP,true,['deriveBits']);a.pub=await crypto.subtle.exportKey('jwk',kp.publicKey);a.priv=await acEnc(pk,new Uint8Array(await crypto.subtle.exportKey('pkcs8',kp.privateKey)))}
      out.push([a,raw])}
     ACCTS=out.map(x=>x[0]);for(const [a,raw] of out)await acWrapAll(a,raw);
     const bob=out[1];const key=await acFkKey(bob[1]);const iv=crypto.getRandomValues(new Uint8Array(12));
     await kvPutNow('home:uBobC3d4',{v:1,k:'f',iv,ct:await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify({DOCUMENTS:{'OLD.TXT':'from before the disk'}})))});
     return out.map(([a,raw])=>[a.n,[...raw]])})()`);
    for (const [n, raw] of accts) K[n] = {fk: hex(raw)};
    const L = {gen: 1, data: {bd95user: JSON.stringify({accts: P.ctx.ACCTS}), bd95setup: '1'}};
    fs.writeFileSync(ls, JSON.stringify(L)); fs.writeFileSync(keysf, JSON.stringify(K)); kvSave(kvf, P.KV); return;
  }
  if (cmd === 'keys' || cmd === 'admin') {
    const [ls, name, pw, target] = A, P = page(ls, null); P.ctx.__a = [name, pw, target];
    const r = await P.run(`(async()=>{const [n,pw,t]=__a;const a=ACCTS.find(x=>x.n==n);const pk=await deriveKey(pw,a.ks);
      if(!t){if(!a.fk)return null;const f=await acDec(pk,a.fk);return {fk:[...f],home:await hdKeyHex(f,a.id)}}
      const priv=await crypto.subtle.importKey('pkcs8',await acDec(pk,a.priv),ECP,false,['deriveBits']);const o=ACCTS.find(x=>x.n==t);
      if(!o.ak||!o.ak[a.id])return null;const f=await acUnwrap(priv,o.ak[a.id]);return {fk:[...f],home:await hdKeyHex(f,o.id)}})()`);
    console.log(JSON.stringify(r ? {fk: hex(r.fk), home: r.home} : null)); return;
  }
  if (cmd === 'rekey' || cmd === 'heal') {
    const [ls, kvf, name, pw, fkhex] = cmd === 'rekey' ? A : [A[0], null, A[1], A[2], A[3]], P = page(ls, kvf); P.ctx.__a = [name, pw, fkhex || ''];
    const r = await P.run(`(async()=>{const [n,pw,fh]=__a;USER=ACCTS.find(x=>x.n==n);PKEY=await deriveKey(pw,USER.ks);
      FKRAW=fh?new Uint8Array(fh.match(/../g).map(x=>parseInt(x,16))):USER.fk?await acDec(PKEY,USER.fk):null;KEY=FKRAW?await acFkKey(FKRAW):null;
      if(${cmd === 'heal'}){const was=JSON.stringify(USER.fk);await homeLoad();return {fk:FKRAW?[...FKRAW].map(x=>x.toString(16).padStart(2,'0')).join(''):null,changed:JSON.stringify(USER.fk)!==was,loaded:!!__homeLoaded,log:__log}}
      const res=await rkMake(pw,{touch(){__log.push('touch')}});return {...res,log:__log}})()`);
    console.log(JSON.stringify(r)); return;
  }
  if (cmd === 'restore') {   // restore CUR-LS BACKUP-LS: rkRestoreKeep's record written into CUR-LS; {"kept"}
    const [ls, bakf] = A, P = page(ls, null), bak = JSON.parse(fs.readFileSync(bakf)); P.ctx.__a = [P.L.data.bd95user, bak.data.bd95user];
    const r = P.run('rkRestoreKeep(__a[0],__a[1])'); P.L.data.bd95user = r.user; fs.writeFileSync(ls, JSON.stringify(P.L));
    console.log(JSON.stringify({kept: r.kept, skip: r.skip})); return;
  }
  if (cmd === 'kvopen') {
    const [kvf, id, fkh] = A, KV = kvLoad(kvf), rec = KV['home:' + id]; if (!rec) { console.log('none'); return }
    try { const k = await webcrypto.subtle.importKey('raw', unhex(fkh), {name: 'AES-GCM'}, false, ['decrypt']); console.log(new TextDecoder().decode(await webcrypto.subtle.decrypt({name: 'AES-GCM', iv: rec.iv}, k, rec.ct))) } catch (e) { console.log('does not open') }
    return;
  }
  console.error('usage: see the top of this file'); process.exit(2);
})().catch(e => { console.error(e); process.exit(1) });
