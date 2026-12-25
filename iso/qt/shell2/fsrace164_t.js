// 1.6.3 (the owner's 2026-12-02 brief): two app windows on the native desktop saving at once must not lose a
// file. Each app window is a page of its own (oneapp59.js) and each saves a whole record 300 ms after a change: C: to "fs:system"
// and the account's home to "home:<id>". Two pages saving close together overwrote one another's new file, and a page reloaded
// while its change was still waiting for its save lost the change. Every case checks the file in storage, in both windows, and in
// a window opened afterwards; 11b–11d are a page closed with its home save still waiting (a new file, a deleted file, a deleted
// folder while another window adds a file inside it), which the other windows save for it.
// In Chromium, with a stand-in rudolfd.   node fsrace164_t.js [CHROME]   (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const PORT = +process.env.FSRACE164_PORT || 8674;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const T = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png'};
const M = {session: null};
const LS = "window.__rudolfLsFlush=()=>fetch('/api/lsync',{method:'POST',headers:{'X-Rudolf-Token':'t'},body:'{}'});";
const srv = http.createServer((q, s) => { const [u0] = q.url.split('?'); const u = decodeURIComponent(u0); q.on('data', () => {}); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
    return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};' + LS + '</script>')) }
  if (u.startsWith('/api/')) {
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000);
    if (u == '/api/desktop/session') { if (!M.session) { s.writeHead(404, {'content-type': 'application/json'}); return s.end('{"ok":false}') }
      s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(M.session)) }
    s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
  const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
const URL0 = 'http://127.0.0.1:' + PORT + '/';
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 900, height: 600}});
  const errs = []; const watch = p => { p.on('pageerror', e => { if (/\boa[A-Z]|oneapp|ONEAPP|userLogin|fsFlush|homeSave/.test(e.stack || '')) errs.push(e.message) });
    /* (a merge that could not be written would only warn: say so as an error here) */
    p.on('console', m => { if (m.type() == 'warning' && /one-app|home save/.test(m.text())) errs.push(m.text()) }) };
  let p = await ctx.newPage(); watch(p); await p.goto(URL0);
  await p.waitForFunction(() => typeof oaOpen == 'function' && typeof acctNew == 'function', null, {timeout: 30000});
  const acct = await p.evaluate(`(async()=>{svj('bd95setup',1);['oobe'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    const a=await acctNew('Ann','pw-one','admin');ACCTS=[a];window.__sys=1;saveUser();USER=a;await userLogin(a,'pw-one');
    fsSave();fsFlush();await new Promise(r=>setTimeout(r,800));
    const hex=u=>[...new Uint8Array(u)].map(x=>x.toString(16).padStart(2,'0')).join('');
    return {id:a.id,pk:hex(await pbkBits('pw-one',a.ks,256)),fk:hex(FKRAW)}})()`);
  await p.close();
  M.session = {ok: true, id: acct.id, n: 'Ann', r: 'admin', pk: acct.pk, fk: acct.fk};
  const open = async (hash, init) => { const pg = await ctx.newPage(); watch(pg); if (init) await pg.addInitScript(init);
    await pg.goto(URL0 + hash); await pg.waitForSelector('.win.oamain', {timeout: 30000}); await wait(1500); return pg };
  const A = await open('#app=notepad'), B = await open('#app=explorer');
  const q = (pg, s) => pg.evaluate(s);
  const write = (pg, pth, v) => pg.evaluate(`vfsWrite(${JSON.stringify(pth)},${JSON.stringify(v)})`);
  const del = (pg, pth) => pg.evaluate(`(()=>{const P=${JSON.stringify(pth)},d=node(P.slice(0,-1));if(!d)return false;delete d[P[P.length-1]];fsSave();EXPL.forEach(f=>f());return true})()`);
  const flush = pg => pg.evaluate('fsFlush()');
  const sysKeys = pg => pg.evaluate(`kvGet('fs:system').then(s=>s&&s['C:']?Object.keys(s['C:']):[])`);
  const homeOf = pg => pg.evaluate(`(async()=>{const r=await kvGet('home:'+uid());if(!r)return null;
    const j=r.ct?new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv},r.k=='f'?KEY:(PKEY||KEY),r.ct)):r.plain;return JSON.parse(j)})()`);
  const storedC = async n => (await sysKeys(A)).includes(n);
  const storedH = async (sub, n) => { const h = await homeOf(A); return !!(h && h[sub] && h[sub][n]) };
  const view = (pg, pth) => pg.evaluate(`node(${JSON.stringify(pth)})!=null`);
  const fresh = async pth => { const pg = await open('#app=calc'); const r = await view(pg, pth); await pg.close(); return r };
  const H = n => ['C:', 'USERS', 'ANN', 'DOCUMENTS', n];
  // one file: in storage, in both windows, in a window opened afterwards
  const kept = async (label, pth, st) => { const r = {stored: await st(), a: await view(A, pth), b: await view(B, pth), fresh: await fresh(pth)};
    ok(label, r.stored && r.a && r.b && r.fresh, r); return r.stored && r.a && r.b && r.fresh };
  const gone = async (label, pth, st) => { const r = {stored: await st(), a: await view(A, pth), b: await view(B, pth), fresh: await fresh(pth)};
    ok(label, !r.stored && !r.a && !r.b && !r.fresh, r); return !r.stored && !r.a && !r.b && !r.fresh };
  const sys = n => () => storedC(n), sysH = n => () => storedH('DOCUMENTS', n);

  // 0. control: writes 3 s apart, both kept
  await write(A, ['C:', 'CTRL_A.TXT'], 'a'); await wait(3000); await write(B, ['C:', 'CTRL_B.TXT'], 'b'); await wait(3000);
  await kept('0. control: C:\\ writes 3 s apart -- both kept', ['C:', 'CTRL_B.TXT'], sys('CTRL_B.TXT'));
  await kept('0b. ...and the first one too', ['C:', 'CTRL_A.TXT'], sys('CTRL_A.TXT'));
  // 1. C:\ writes in both windows at the same moment
  await Promise.all([write(A, ['C:', 'SAME_A.TXT'], 'a'), write(B, ['C:', 'SAME_B.TXT'], 'b')]); await wait(3500);
  await kept('1. C:\\ writes in both windows at the same moment: both kept', ['C:', 'SAME_A.TXT'], sys('SAME_A.TXT'));
  await kept('1b. ...the other window\'s too', ['C:', 'SAME_B.TXT'], sys('SAME_B.TXT'));
  // 2. C:\: B writes, A writes and saves 100 ms later
  await write(B, ['C:', 'PEND_B.TXT'], 'b'); await wait(100); await write(A, ['C:', 'PEND_A.TXT'], 'a'); await flush(A); await wait(3500);
  await kept('2. C:\\: B writes, A writes and saves 100 ms later: both kept', ['C:', 'PEND_B.TXT'], sys('PEND_B.TXT'));
  await kept('2b. ...A\'s own too', ['C:', 'PEND_A.TXT'], sys('PEND_A.TXT'));
  // 3. Documents at the same moment
  await Promise.all([write(A, H('HSAME_A.TXT'), 'a'), write(B, H('HSAME_B.TXT'), 'b')]); await wait(3500);
  await kept('3. Documents at the same moment: both kept', H('HSAME_A.TXT'), sysH('HSAME_A.TXT'));
  await kept('3b. ...the other window\'s too', H('HSAME_B.TXT'), sysH('HSAME_B.TXT'));
  // 4. Documents: B pending when A saves
  await write(B, H('HPEND_B.TXT'), 'b'); await wait(100); await write(A, H('HPEND_A.TXT'), 'a'); await flush(A); await wait(3500);
  await kept('4. Documents: B pending when A saves: both kept', H('HPEND_B.TXT'), sysH('HPEND_B.TXT'));
  await kept('4b. ...A\'s own too', H('HPEND_A.TXT'), sysH('HPEND_A.TXT'));
  // 5. the gap sweep, C:\ and Documents
  for (const g of [0, 50, 150, 300, 450, 700, 1000]) {
    const a = 'G' + g + '_A.TXT', bb = 'G' + g + '_B.TXT', ha = 'HG' + g + '_A.TXT', hb = 'HG' + g + '_B.TXT';
    await write(A, ['C:', a], 'a'); await wait(g); await write(B, ['C:', bb], 'b'); await wait(3500);
    const c1 = await storedC(a), c2 = await storedC(bb);
    await write(A, H(ha), 'a'); await wait(g); await write(B, H(hb), 'b'); await wait(3500);
    const d1 = await storedH('DOCUMENTS', ha), d2 = await storedH('DOCUMENTS', hb);
    ok('5. gap ' + g + ' ms: C:\\ keeps both, Documents keeps both', c1 && c2 && d1 && d2, {c: [c1, c2], d: [d1, d2]});
  }
  // 6. the same file edited in both windows at once: the one saving last wins, the other window shows it, no error
  await write(A, ['C:', 'BOTH.TXT'], 'one'); await wait(1200);
  await Promise.all([write(A, ['C:', 'BOTH.TXT'], 'from A'), write(B, ['C:', 'BOTH.TXT'], 'from B')]); await wait(3500);
  const bothA = await q(A, `node(['C:','BOTH.TXT'])`), bothB = await q(B, `node(['C:','BOTH.TXT'])`), bothS = await q(A, `kvGet('fs:system').then(s=>s['C:']['BOTH.TXT'])`);
  ok('6. the same file edited in both windows at once: one of the two wins everywhere, no error', bothS == bothA && bothS == bothB && (bothS == 'from A' || bothS == 'from B'), {stored: bothS, a: bothA, b: bothB});
  // 7. a file deleted in A while B leaves it alone: deleted everywhere
  await write(A, ['C:', 'DEL.TXT'], 'x'); await wait(1500);
  await del(A, ['C:', 'DEL.TXT']); await wait(3500);
  await gone('7. a file deleted in A while B leaves it alone: deleted everywhere', ['C:', 'DEL.TXT'], sys('DEL.TXT'));
  // 8. a file deleted in A while B edits it: kept, with B's edit
  await write(A, ['C:', 'EDIT.TXT'], 'before'); await wait(1500);
  await del(A, ['C:', 'EDIT.TXT']); await write(B, ['C:', 'EDIT.TXT'], 'edited by B'); await wait(3500);
  const ed = await q(A, `kvGet('fs:system').then(s=>s['C:']['EDIT.TXT'])`);
  await kept('8. a file deleted in A while B edits it: kept, with B\'s edit', ['C:', 'EDIT.TXT'], async () => ed === 'edited by B');
  // 8b. the same with B's save in storage before A's (now and then the order in 8, which then failed): A shows B's edit too, and A's next
  // save does not delete it (A took the stored files for its own without showing them, so the edit looked deleted here)
  await write(A, ['C:', 'EDIT2.TXT'], 'before'); await wait(1500);
  await write(B, ['C:', 'EDIT2.TXT'], 'edited by B'); await q(A, `(()=>{const d=node(['C:']);delete d['EDIT2.TXT'];return 1})()`);
  await flush(B);
  await q(A, `(async()=>{for(let i=0;i<200;i++){const s=await kvGet('fs:system');if(s['C:']['EDIT2.TXT']==='edited by B')break;await new Promise(r=>setTimeout(r,5))}fsSave();fsFlush();return 1})()`); await wait(2500);
  await write(A, ['C:', 'AFTER8.TXT'], 'x'); await wait(3500);
  const ed2 = await q(A, `kvGet('fs:system').then(s=>s['C:']['EDIT2.TXT'])`);
  await kept('8b. ...B\'s save in storage first: A shows it, and A\'s next save does not delete it', ['C:', 'EDIT2.TXT'], async () => ed2 === 'edited by B');
  // 9. a folder made in A, a file added to another folder in B: both kept
  await write(A, ['C:', 'NEWFOLDER'], {}); await write(B, ['C:', 'FOLDERB'], {}); await wait(200);
  await write(B, ['C:', 'FOLDERB', 'IN_B.TXT'], 'b'); await wait(3500);
  const f1 = await q(A, `isDir(node(['C:','NEWFOLDER']))`), f2 = await q(A, `node(['C:','FOLDERB','IN_B.TXT'])`);
  ok('9. a folder made in A while B adds a file in another folder: both kept', f1 && f2 == 'b', {folderA: f1, fileB: f2});
  // 10. without navigator.locks: still read-merge-write. A change still waiting (100 ms) is kept; a write at the very same instant
  // can still land between another page's read and its write, which no lockless code can prevent - the row reports which happened
  // (both engines here have navigator.locks: hasLocks says so)
  const NL = "try{Object.defineProperty(navigator,'locks',{value:undefined,configurable:true})}catch(e){}";
  const A2 = await open('#app=notepad', NL), B2 = await open('#app=explorer', NL);
  const hasLocks = await q(A2, '!!!navigator.locks');
  const w2 = (pg, pth, v) => pg.evaluate(`vfsWrite(${JSON.stringify(pth)},${JSON.stringify(v)})`);
  await Promise.all([w2(A2, ['C:', 'NOLOCK_A.TXT'], 'a'), w2(B2, ['C:', 'NOLOCK_B.TXT'], 'b')]); await wait(3500);
  const n1 = (await sysKeys(A)).includes('NOLOCK_A.TXT'), n2 = (await sysKeys(A)).includes('NOLOCK_B.TXT');
  await w2(B2, ['C:', 'NOLP_B.TXT'], 'b'); await wait(100); await w2(A2, ['C:', 'NOLP_A.TXT'], 'a'); await A2.evaluate('fsFlush()'); await wait(3500);
  const n3 = (await sysKeys(A)).includes('NOLP_A.TXT'), n4 = (await sysKeys(A)).includes('NOLP_B.TXT');
  ok('10. without navigator.locks: a change still waiting is kept, in the window and in storage', n3 && n4, {locks: hasLocks, sameInstant: [n1, n2], pend: [n3, n4]});
  if (!(n1 && n2)) console.log('note 10. without a lock the same instant lost one of the two: ' + JSON.stringify([n1, n2]));
  await A2.close(); await B2.close();
  // 11. a page closed right after a write: its write is kept
  const C1 = await open('#app=notepad');
  await C1.evaluate(`vfsWrite(['C:','CLOSED.TXT'],'c')`); await C1.close(); await wait(2500);
  ok('11. a page closed right after a write: its write is kept', await storedC('CLOSED.TXT') && await fresh(['C:', 'CLOSED.TXT']),
    {stored: await storedC('CLOSED.TXT'), a: await view(A, ['C:', 'CLOSED.TXT']), b: await view(B, ['C:', 'CLOSED.TXT'])});
  // 11b. a page closed with a home change still pending: the home is encrypted, and encrypting cannot finish once the page is
  // torn down, so the other windows (which hold the key) take it, merge it and save it
  const C2 = await open('#app=notepad');
  await C2.evaluate(`vfsWrite(${JSON.stringify(['C:', 'USERS', 'ANN', 'DOCUMENTS', 'CLOSED_H.TXT'])},'h')`);
  /* what it hands over is the change, not the folder: one path here (a 20 MB home would still be one path, not a copy) */
  const hp = await C2.evaluate(`oaDiff(OAH.base||{},HOME,[]).length`);
  ok('11b. ...and only what changed is handed over, not the home', hp === 1, {paths: hp});
  await C2.close(); await wait(3500);
  const h1 = await storedH('DOCUMENTS', 'CLOSED_H.TXT'), h2 = await view(A, H('CLOSED_H.TXT')), h3 = await view(B, H('CLOSED_H.TXT')), h4 = await fresh(H('CLOSED_H.TXT'));
  ok('11b. a page closed with a home change still pending: the change is kept', h1 && h2 && h3 && h4, {stored: h1, a: h2, b: h3, fresh: h4});
  // 11c. a page closed right after deleting a home file: the deletion is handed over and kept
  await write(A, H('GONE_H.TXT'), 'g'); await wait(3000);
  const C3 = await open('#app=notepad');
  await del(C3, H('GONE_H.TXT'));
  const dp3 = await C3.evaluate(`oaDiff(OAH.base||{},HOME,[]).length`);
  await C3.close(); await wait(3500);
  ok('11c. ...and only that deletion is handed over', dp3 === 1, {paths: dp3});
  await gone('11c. a page closed right after deleting a home file: the file is gone everywhere', H('GONE_H.TXT'), sysH('GONE_H.TXT'));
  // 11d. a page closed after deleting a home folder, while another window adds a file inside it: the folder's files go one by
  // one (that is what the close hands over), and the file the other window added is kept
  const FD = n => ['C:', 'USERS', 'ANN', 'DOCUMENTS', 'FOLD', n];
  const homeAt = async p => { let o = await homeOf(A); for (const k of p.slice(3)) { if (!o || typeof o != 'object') return undefined; o = o[k] } return o };
  await write(A, ['C:', 'USERS', 'ANN', 'DOCUMENTS', 'FOLD'], {}); await wait(300);
  await write(A, FD('OLD.TXT'), 'o'); await wait(3000);
  const C4 = await open('#app=notepad');
  await del(C4, ['C:', 'USERS', 'ANN', 'DOCUMENTS', 'FOLD']);
  await write(B, FD('NEW.TXT'), 'n');
  const dp4 = await C4.evaluate(`oaDiff(OAH.base||{},HOME,[]).length`);
  await C4.close(); await wait(4000);
  ok('11d. ...and only the folder\'s own file is handed over', dp4 === 1, {paths: dp4});
  const o1 = await homeAt(FD('OLD.TXT')), n1b = await homeAt(FD('NEW.TXT'));
  const o2 = await view(A, FD('OLD.TXT')), o3 = await view(B, FD('OLD.TXT')), o4 = await fresh(FD('OLD.TXT'));
  const keepA = await view(A, FD('NEW.TXT')), keepB = await view(B, FD('NEW.TXT')), keepFresh = await fresh(FD('NEW.TXT'));
  ok('11d. a folder deleted in a page that closes, while another window adds a file inside it',
    o1 === undefined && !o2 && !o3 && !o4 && n1b === 'n' && keepA && keepB && keepFresh,
    {storedOld: o1, old: [o2, o3, o4], storedNew: n1b, new: [keepA, keepB, keepFresh]});
  // 12. one page (no #app=, the Standard desktop): saving still works
  const P1 = await ctx.newPage(); watch(P1); await P1.goto(URL0); await wait(1500);
  await P1.fill('#lu', 'Ann'); await P1.click('#lp'); await P1.keyboard.type('pw-one'); await P1.keyboard.press('Enter');
  let plainIn = true; try { await P1.waitForFunction(() => typeof USER != 'undefined' && USER && USER.n == 'Ann', null, {timeout: 20000}) } catch (e) { plainIn = false }
  await P1.evaluate(`vfsWrite(['C:','STANDARD.TXT'],'s')`); await wait(2500);
  ok('12. one page (no #app=, the Standard desktop): saving still works', plainIn && (await sysKeys(P1)).includes('STANDARD.TXT') && await P1.evaluate(`node(['C:','STANDARD.TXT'])`) == 's', {signedIn: plainIn});
  await P1.close();
  ok('13. no page error', !errs.length, errs);
  await b.close(); srv.close();
  const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error('ERROR', e); process.exit(2) });
