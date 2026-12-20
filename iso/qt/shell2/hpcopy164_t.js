// 1.6.4 (docs/plan-1.6.4.md Part 20, item 12): the HP desktop's second report of 2026-12-19 (Rudolf OS 1.6.3): a folder from a network share
// "you can copy a folder but it takes a long time with no progress bar or indication that it's being copied". In Chromium, Standard's page (the
// baseline; Native's own run, with real keys and mouse: iso/qt/native/hpcopy164_t.js). A stand-in rudolfd whose share is a real folder of this
// test's, read SLOWLY: fs/tree answers after 3 s (a big folder being counted over the network) and fs/read gives 256 KB every 100 ms (about
// 2.5 MB/s), so a copy takes long enough to be watched.
//   1. the share's folder copied (Ctrl+C) into Documents (Ctrl+V): its window at once, inside the page, "Copying 1 item", while the folder is
//      counted "Counting… N s" with the seconds going by;
//   2. while the large file comes: its name, "n of 3", the bytes done of the whole ("x MB of y MB"), growing, the bar moving, the time left;
//   3. Cancel: it stops mid-file, says so ("Stopped: k of 3 files copied."), stays open with Close, its title "Not done: …";
//   4. again, faster: "Copied 3 files (…) into Documents.", every file there whole;
//   5. drive to drive (the same folder copied to another folder of the share): the large file's bytes counted DURING it (it was one fs/copy
//      that said nothing until it ended), the copy whole and its time kept, fs/copy not used for it;
//   6. Cancel during that large file: stopped mid-file, nothing of it left behind (no NAME.rudolf-tmp, no half file);
//   7. a copy that fails: the window stays and says what failed.
//   node hpcopy164_t.js      (build iso/www first; port 8665, or HPCOPY_PORT)
const pw = require('playwright'); const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = +process.env.HPCOPY_PORT || 8665;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const SP = '/run/rudolf/shares/1001/0123456789abcdef', REAL = fs.mkdtempSync(path.join(os.tmpdir(), 'hpcopy164-')), HOL = path.join(REAL, 'Documents', 'Holiday 2025');
const BIG = crypto.randomBytes(12 * 1048576 + 12345), SMALL = crypto.randomBytes(300000);
fs.mkdirSync(path.join(HOL, 'notes'), {recursive: true}); fs.writeFileSync(path.join(HOL, 'beach.mov'), BIG); fs.writeFileSync(path.join(HOL, 'sun.jpg'), SMALL); fs.writeFileSync(path.join(HOL, 'notes', 'trip.txt'), 'a trip');
fs.utimesSync(path.join(HOL, 'beach.mov'), new Date('2025-07-04T12:00:00Z'), new Date('2025-07-04T12:00:00Z'));
fs.mkdirSync(path.join(REAL, 'Documents', 'Backup')); fs.mkdirSync(path.join(REAL, 'Documents', 'Locked one')); fs.writeFileSync(path.join(REAL, 'Documents', 'Locked one', 'x.txt'), 'x');
const real = p => p && (p == SP || p.startsWith(SP + '/')) && !p.includes('/..') ? REAL + p.slice(SP.length) : null; const calls = [];
let RATE = 256 * 1024, TREE_MS = 3000, OPEN = false;   /* bytes per 100 ms; how long fs/tree takes */
const MIME = f => /\.m?js$/.test(f) ? 'text/javascript' : /\.css$/.test(f) ? 'text/css' : /\.html$/.test(f) ? 'text/html' : 'application/octet-stream';
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const sp = new URLSearchParams(qs || ''); const bs = [];
  q.on('data', d => bs.push(d)); q.on('end', () => { const body = Buffer.concat(bs); const J = (x, st) => { s.writeHead(st || 200, {'content-type': 'application/json'}); s.end(JSON.stringify(x)) };
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (!u.startsWith('/api/')) { const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() } s.writeHead(200, {'content-type': MIME(f)}); return fs.createReadStream(f).pipe(s) }
    const a = u.slice(5); calls.push(q.method + ' ' + a + (qs ? '?' + qs : ''));
    if (q.headers['x-rudolf-token'] != 't' && a != 'events/wait') return J({ok: false, error: 'token'}, 401);
    if (a == 'events/wait') return setTimeout(() => J({ok: true, events: []}), 20000);
    if (a == 'disks') return J({ok: true, disks: []});
    if (a == 'shares/found') return J({ok: true, servers: []});
    if (a == 'shares/open' && q.method == 'GET') return J({ok: true, uid: 1001, shares: OPEN ? [{id: '0123456789abcdef', server: 'DADDIO-MINT.local', share: "John's Stuff", user: 'john', ver: '3', encrypted: true, guest: false, ip: '', path: SP}] : []});
    if (a == 'shares/open') { OPEN = true; return J({ok: true, id: '0123456789abcdef', path: SP, server: sp.get('server'), share: sp.get('share'), ip: '', ver: '3', encrypted: true, kept: false, already: false}) }
    if (a == 'fs/copy' || a == 'fs/move') { const A = real(sp.get('from')), T = real(sp.get('to')); if (!A || !T) return J({ok: false, error: 'not a place this account can reach'}, 403);
      if (fs.existsSync(T)) return J({ok: false, error: 'something with that name is already there'}, 409);
      if (a == 'fs/move') { fs.renameSync(A, T); return J({ok: true, message: 'moved'}) }
      /* (rudolfd's fs/copy: one answer once the whole file is there, as slow as the share) */
      const n = fs.statSync(A).size; return setTimeout(() => { fs.copyFileSync(A, T); J({ok: true, message: 'copied', size: n}) }, Math.round(n / RATE * 100)) }
    const P = sp.get('path'), F = real(P);
    if (/^fs\//.test(a) && !F) return J({ok: false, error: 'not a place this account can reach'}, 403);
    try {
      if ((a == 'fs/list' || a == 'fs/tree') && /Locked one/.test(F)) return J({ok: false, error: 'this account may not open that folder'}, 403);
      if (a == 'fs/list') return fs.statSync(F).isDirectory() ? J({ok: true, items: fs.readdirSync(F).filter(n => !n.startsWith('.')).map(n => { const st = fs.statSync(path.join(F, n)); return {name: n, dir: st.isDirectory(), size: st.isDirectory() ? 0 : st.size, mtime: Math.round(st.mtimeMs)} })}) : J({ok: false, error: 'no such folder'}, 404);
      if (a == 'fs/tree') { const out = []; const walk = (d, rel) => fs.readdirSync(d).forEach(n => { const f = path.join(d, n), st = fs.statSync(f), p = rel ? rel + '/' + n : n; out.push({p, dir: st.isDirectory(), size: st.isDirectory() ? 0 : st.size, mtime: Math.round(st.mtimeMs)}); if (st.isDirectory()) walk(f, p) }); walk(F, ''); return setTimeout(() => J({ok: true, items: out}), TREE_MS) }
      if (a == 'fs/read') { const b = fs.readFileSync(F); s.writeHead(200, {'content-type': 'application/octet-stream', 'content-length': b.length}); let o = 0;
        const go = () => { if (s.destroyed) return; if (o >= b.length) return s.end(); s.write(b.subarray(o, o + RATE)); o += RATE; setTimeout(go, 100) }; s.on('close', () => { o = b.length + 1 }); return go() }
      if (a == 'fs/hash') return J({ok: true, sha256: crypto.createHash('sha256').update(fs.readFileSync(F)).digest('hex')});
      if (a == 'fs/mkdir') { fs.mkdirSync(F, {recursive: true}); return J({ok: true, message: 'created'}) }
      if (a == 'fs/write') { /* (rudolfd's: NAME.rudolf-tmp, pieces at part=OFFSET, put in place with final=1 or a whole write) */
        const T = F + '.rudolf-tmp', pt = sp.get('part'), fin = sp.get('final') == '1', off = pt ? +pt : 0;
        if (pt && off && (!fs.existsSync(T) || fs.statSync(T).size != off)) return J({ok: false, error: 'a piece is missing: start again'}, 409);
        if (pt && off) fs.appendFileSync(T, body); else fs.writeFileSync(T, body);
        if (pt && !fin) return J({ok: true, message: 'piece', size: off + body.length});
        fs.renameSync(T, F); const mt = +sp.get('mtime'); if (mt > 0) fs.utimesSync(F, new Date(mt), new Date(mt)); return J({ok: true, message: 'saved', size: fs.statSync(F).size, mtime: Math.round(fs.statSync(F).mtimeMs)}) }
      if (a == 'fs/delete') { fs.statSync(F).isDirectory() ? fs.rmdirSync(F) : fs.unlinkSync(F); return J({ok: true, message: 'deleted'}) }
    } catch (e) { return J({ok: false, error: 'not found'}, 404) }
    if (/^fs\//.test(a)) return J({ok: false, error: 'not in this test'}, 404);
    if (a == 'home') return J({ok: true, supported: false, accounts: []});
    if (/^sys\//.test(a)) return J({ok: false, error: 'not in this test'}, 404);
    return J({ok: true, message: 'done'}) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(pg, js, ms) { const t = Date.now() + (ms || 8000); for (;;) { let v; try { v = await pg.evaluate(js) } catch (e) { v = null } if (v || Date.now() > t) return v; await wait(100) } }
const ADDR = v => `(()=>{const a=[...document.querySelectorAll('.xp25 .ad')].pop();a.value=${JSON.stringify(v)};a.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));return 1})()`;
/* the transfer window: its texts, its bar, where it is */
const XW = `(()=>{const w=wins.filter(x=>x.xfer&&x.el.isConnected).pop();if(!w)return null;const q=s=>(w.body.querySelector(s)||{}),r=w.el.getBoundingClientRect();
  return {title:w.el.querySelector('.t')?w.el.querySelector('.t').textContent:'',t:q('.xft').textContent,n:q('.xfn').textContent,c:q('.xfc').textContent,b:q('.xfb').textContent,e:q('.xfe').textContent,bar:q('.xfbar').value,x:q('.xfx').textContent,xd:!!q('.xfx').disabled,d:q('.xfd').hidden===false?q('.xfd').textContent:'',bytes:w.xfer.bytes,total:w.xfer.total,
   r:[r.left,r.top,r.right,r.bottom].map(Math.round),vw:innerWidth,vh:innerHeight}})()`;
const sel = (p, name) => p.evaluate(`(()=>{const t=[...document.querySelectorAll('.xp25 tr[data-k]')].find(t=>t.offsetParent&&t.textContent.includes(${JSON.stringify(name)}));if(!t)return 0;t.scrollIntoView({block:'center'});const r=t.getBoundingClientRect();return [r.x+40,r.y+r.height/2]})()`);
async function pick(p, name) { let at = 0; for (let i = 0; i < 50 && !(at = await sel(p, name)); i++) await wait(100); if (!at) return false; await wait(600);
  return p.evaluate(`(()=>{const t=[...document.querySelectorAll('.xp25 tr[data-k]')].find(t=>t.offsetParent&&t.textContent.includes(${JSON.stringify(name)}));if(!t)return false;t.click();return true})()`) }
/* the toolbar's Copy and Paste, clicked with the mouse */
const tb = async (p, c) => { await wait(300); const at = await p.evaluate(`(()=>{const b=[...document.querySelectorAll('.xp25 button.${c}')].find(b=>b.offsetParent);if(!b)return 0;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); if (at) await p.mouse.click(at[0], at[1]); return !!at };
/* (the address typed: the share's sign-in box each time, as it asks; signed in again) */
const goShare = async (p, sub) => { await p.evaluate(ADDR("\\\\DADDIO-MINT.local\\John's Stuff\\Documents" + (sub ? '\\' + sub : '')));
  if (await until(p, `!!document.querySelector('.rmodal input[type=password]')`, 1500)) { await p.fill('.rmodal input[autocomplete=username]', 'john'); await p.fill('.rmodal input[type=password]', 'share-pw'); await p.evaluate(`[...document.querySelector('.rmodal').querySelectorAll('button')].pop().click()`) }
  return until(p, `(()=>{const v=[...document.querySelectorAll('.xp25 .ad')].pop().value;return /${sub || 'Documents'}$/.test(v)&&document.querySelectorAll('.xp25 tr[data-k]').length>0})()`, 8000) };
const goDocs = async p => { await p.evaluate(`(()=>{const a=[...document.querySelectorAll('.xp25 .ad')].pop();a.value=homePath('DOCUMENTS').join('\\\\');a.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));return 1})()`); await wait(500) };
const inPage = w => w && w.r[0] >= 0 && w.r[1] >= 0 && w.r[2] <= w.vw && w.r[3] <= w.vh;
const clickX = async p => { const at = await p.evaluate(`(()=>{const w=wins.filter(x=>x.xfer&&x.el.isConnected).pop();const b=w&&w.body.querySelector('.xfx');if(!b)return 0;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); if (at) await p.mouse.click(at[0], at[1]); return !!at };
const MB = s => { const m = /([\d.,]+)\s*(B|KB|MB|GB)/.exec(s || ''); return m ? parseFloat(m[1].replace(',', '')) * {B: 1, KB: 1024, MB: 1048576, GB: 1073741824}[m[2]] : -1 };
(async () => {
  const errs = []; const b = await pw.chromium.launch(); const p = await (await b.newContext({viewport: {width: 1400, height: 900}})).newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => typeof acctNew == 'function' && typeof explorer == 'function' && typeof xfRun == 'function', null, {timeout: 30000});
  await p.evaluate(`(async()=>{svj('bd95setup',1);['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});const a=await acctNew('Ann','pw-one','admin');ACCTS=[a];saveUser();USER=a;await userLogin(a,'pw-one');fsSave();await new Promise(r=>setTimeout(r,800))})()`);
  await p.evaluate(`(()=>{wins.slice().forEach(w=>w.close());const W=explorer();W.el.style.cssText='left:20px;top:20px;width:900px;height:600px';window.WA=W;return 1})()`); await wait(800);
  /* (signed in to the share once, as he did) */
  await p.evaluate(ADDR("\\\\DADDIO-MINT.local\\John's Stuff\\Documents")); await until(p, `!!document.querySelector('.rmodal input[type=password]')`, 8000);
  await p.fill('.rmodal input[autocomplete=username]', 'john'); await p.fill('.rmodal input[type=password]', 'share-pw'); await p.evaluate(`[...document.querySelector('.rmodal').querySelectorAll('button')].pop().click()`);
  await until(p, `!document.querySelector('.rmodal')&&document.querySelectorAll('.xp25 tr[data-k]').length>2`, 8000); await goShare(p);
  // 1. counted, the seconds going by
  await pick(p, 'Holiday 2025'); await tb(p, 'cp'); await goDocs(p); await tb(p, 'ps');
  const w0 = await until(p, `(()=>{const w=${XW};return w&&w.t?w:null})()`, 1200);
  const w1 = await until(p, `(()=>{const w=${XW};return w&&/^Counting… [2-9] s$/.test(w.c)?w:null})()`, 3500);
  ok('1. the share\'s folder pasted into Documents: its window at once, inside the page, "Copying 1 item"; while it is counted the seconds go by', w0 && inPage(w0) && /^Copying 1 item$/.test(w0.t) && w1 && /Counting what is in Holiday 2025/.test(w1.n), [w0, w1]);
  // 2. the large file coming
  const a1 = await until(p, `(()=>{const w=${XW};return w&&w.bytes>2*1048576&&/beach\\.mov/i.test(w.n)?w:null})()`, 12000); await wait(700);
  const a2 = await p.evaluate(XW);
  ok('2. while the large file comes: its name, "n of 3", the bytes done of the whole, growing, the bar moving, the time left', a1 && a2 && /of 3$/.test(a1.c) && / of 12\.\d+ MB$/.test(a1.b) && MB(a2.b) > MB(a1.b) && a2.bar > a1.bar && a1.bar > 0 && /left/.test(a2.e), [a1, a2]);
  // 3. Cancel
  await clickX(p); const c1 = await until(p, `(()=>{const w=${XW};return w&&/^Stopped/.test(w.t)?w:null})()`, 5000); await wait(2000); const c2 = await p.evaluate(XW);
  ok('3. Cancel: it stops mid-file and says so, and stays open with Close, "Not done: …"', c1 && /^Stopped: \d of 3 files copied\.$/.test(c1.t) && c2 && c2.x == 'Close' && !c2.xd && /^Not done/.test(c2.title) && c1.bytes < BIG.length, [c1, c2]);
  await clickX(p); await wait(300);
  // 4. to the end
  RATE = 4 * 1048576; TREE_MS = 300; await goShare(p); await pick(p, 'Holiday 2025'); await tb(p, 'cp'); await goDocs(p);
  await p.evaluate(`(()=>{const d=node(homePath('DOCUMENTS'));Object.keys(d).forEach(k=>delete d[k]);fsSave();EXPL.forEach(f=>f());return 1})()`); await wait(300); await tb(p, 'ps');
  const e1 = await until(p, `(()=>{const w=${XW};return w&&/^Copied/.test(w.t)?w:null})()`, 20000);
  const got = await p.evaluate(`(async()=>{const h=node(homePath('DOCUMENTS'))['HOLIDAY 2025'];if(!h)return null;const b=async v=>new Uint8Array(await dataToBlob(v).arrayBuffer());const big=await b(h['BEACH.MOV']),sm=await b(h['SUN.JPG']);return {big:big.length,sm:sm.length,t:h.NOTES&&h.NOTES['TRIP.TXT'],big0:big[0],big1:big[big.length-1]}})()`);
  ok('4. to the end: "Copied 3 files (…) into Documents.", every file there whole', e1 && /^Copied 3 files \(12\.\d+ MB\) into Documents\.$/i.test(e1.t) && got && got.big == BIG.length && got.sm == SMALL.length && got.t == 'a trip' && got.big0 == BIG[0] && got.big1 == BIG[BIG.length - 1], [e1, got]);
  // 5. drive to drive: the same folder into Backup, on the share
  RATE = 256 * 1024; await wait(1800); await goShare(p); await pick(p, 'Holiday 2025'); await tb(p, 'cp'); await goShare(p, 'Backup'); const n0 = calls.length; await tb(p, 'ps');
  const m1 = await until(p, `(()=>{const w=${XW};return w&&/beach\\.mov/i.test(w.n)&&w.bytes>1048576&&w.bytes<${BIG.length}?w:null})()`, 15000); await wait(1200); const m2 = await p.evaluate(XW);
  const mend = await until(p, `(()=>{const w=${XW};return w&&/^Copied/.test(w.t)?w:null})()`, 30000), DST = path.join(REAL, 'Documents', 'Backup', 'Holiday 2025');
  const same = fs.existsSync(path.join(DST, 'beach.mov')) && Buffer.compare(fs.readFileSync(path.join(DST, 'beach.mov')), BIG) == 0 && Buffer.compare(fs.readFileSync(path.join(DST, 'sun.jpg')), SMALL) == 0 && fs.readFileSync(path.join(DST, 'notes', 'trip.txt'), 'utf8') == 'a trip';
  const mt = fs.existsSync(path.join(DST, 'beach.mov')) ? fs.statSync(path.join(DST, 'beach.mov')).mtime.toISOString() : '';
  const bigCopy = calls.slice(n0).filter(c => /fs\/copy/.test(c) && /beach/.test(c)), small = calls.slice(n0).filter(c => /fs\/copy/.test(c) && /sun\.jpg/.test(c));
  ok('5. drive to drive: the large file\'s bytes counted while it comes (not only once it is there), the copy whole, its time kept; fs/copy for the small ones only', m1 && m2 && m2.bytes > m1.bytes && m1.bytes < BIG.length && same && mt == '2025-07-04T12:00:00.000Z' && !bigCopy.length && small.length == 1 && mend, [m1, m2, same, mt, bigCopy, small, mend && mend.t]);
  // 6. Cancel during that large file
  await clickX(p); await wait(300); fs.rmSync(DST, {recursive: true, force: true}); RATE = 256 * 1024; await goShare(p); await pick(p, 'Holiday 2025'); await tb(p, 'cp'); await goShare(p, 'Backup'); await tb(p, 'ps');
  await until(p, `(()=>{const w=${XW};return w&&/beach\\.mov/i.test(w.n)&&w.bytes>2*1048576?w:null})()`, 15000); await clickX(p);
  const s1 = await until(p, `(()=>{const w=${XW};return w&&/^Stopped/.test(w.t)?w:null})()`, 5000); await wait(800);
  const left = fs.existsSync(DST) ? fs.readdirSync(DST) : [];
  ok('6. Cancel during the large file, drive to drive: stopped mid-file, nothing of it left behind (no half file, no NAME.rudolf-tmp)', s1 && /^Stopped/.test(s1.t) && !left.some(n => /beach/.test(n)), [s1, left]);
  await clickX(p); await wait(300);
  // 7. a folder the share will not open
  await goShare(p); await pick(p, 'Locked one'); await tb(p, 'cp'); await goDocs(p); await tb(p, 'ps');
  const f1 = await until(p, `(()=>{const w=${XW};return w&&/Could not read/.test(w.t)?w:null})()`, 8000); await wait(2000); const f2 = await p.evaluate(XW);
  ok('7. a copy that fails: the window stays, inside the page, and says what failed', f1 && f2 && inPage(f2) && /may not open that folder/.test(f2.d) && f2.x == 'Close', [f1, f2]);
  ok('no page error', !errs.length, errs);
  await b.close(); srv.close(); fs.rmSync(REAL, {recursive: true, force: true}); const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); fs.rmSync(REAL, {recursive: true, force: true}); process.exit(1) });
