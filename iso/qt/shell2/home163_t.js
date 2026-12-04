// 1.6.3 (the owner's ThinkPad, 2026-12-03): signing in did nothing for minutes (Guest got in at once) because a Linux app had put
// three copies of a project in the account's folder (6,794 files) and the sign-in read every small file, one request each, before
// the desktop came up. Now it reads the first HD_EAGER (400): the desktop's own folders first; the rest are references to the disk.
// A stand-in rudolfd with a disk in memory (as home56_t.js).   node home163_t.js [CHROME]  (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const DISK = new Map(), KEYS = new Map(), OPEN = new Set(), CALLS = []; let VN = 1, SUP = true, SLOW = 0;
const ver = () => 'v' + (VN++);
const mk = a => { if (!DISK.has(a)) { const m = new Map(); ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', '.Trash', '.rudolf'].forEach(x => m.set(x, {d: 1})); DISK.set(a, m) } return DISK.get(a) };
const parents = (m, rel) => { const p = rel.split('/'); for (let i = 1; i < p.length; i++) { const k = p.slice(0, i).join('/'); if (!m.has(k)) m.set(k, {d: 1}) } };
const DLFILES = new Map();
function api(method, a, q, body) { const p = new URLSearchParams(q || ''); CALLS.push(method + ' ' + a + '?' + (q || ''));
  const acct = p.get('acct'), m = acct && DISK.get(acct);
  if (a == 'home') return [200, {ok: true, supported: SUP, accounts: [...DISK.keys()].map(id => ({id, unlocked: OPEN.has(id)})), session: ''}];
  if (a == 'home/unlock') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; const k = body.toString(); if (!/^[0-9a-f]{128}$/.test(k)) return [400, {ok: false, error: 'bad key'}];
    if (KEYS.has(acct) && KEYS.get(acct) != k) return [403, {ok: false, error: 'that key does not open this account\'s folder'}]; KEYS.set(acct, k); mk(acct); OPEN.add(acct); return [200, {ok: true}] }
  if (a == 'home/lock') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; OPEN.delete(acct); return [200, {ok: true}] }
  if (a == 'dl/incoming' || a == 'dl/quarantine' || a == 'dl/home') return [200, {ok: true, items: []}];
  if (a == 'events/wait') return [200, {ok: true, events: ''}];
  if (!a.startsWith('home/')) return [200, {ok: true}];
  if (!OPEN.has(acct)) return [423, {ok: false, error: 'the account\'s folder is locked'}];
  const rel = p.get('path') || '';
  if (a == 'home/tree') return [200, {ok: true, items: [...m].map(([k, x]) => x.d ? {p: k, d: 1, s: 0, m: 0, v: 'd'} : {p: k, d: 0, s: x.b.length, m: 0, v: x.v})}];
  if (a == 'home/read') { const x = m.get(rel); return x && !x.d ? [200, x.b] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/link') return m.has(rel) ? [200, {ok: true, url: '/dlf/' + Buffer.from(acct + ':' + rel).toString('hex').slice(0, 32).padEnd(32, '0')}] : [404, {ok: false, error: 'not found'}];
  if (a == 'home/write') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; const x = m.get(rel), base = p.get('base');
    if (base == 'new' && x) return [409, {ok: false, conflict: true, error: 'a file with that name already exists', v: x.v}];
    if (base && base != 'new' && x && x.v != base) return [409, {ok: false, conflict: true, error: 'the file was changed meanwhile', v: x.v}];
    parents(m, rel); const v = ver(); m.set(rel, {b: Buffer.from(body), v}); return [200, {ok: true, v}] }
  if (a == 'home/mkdir') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; parents(m, rel + '/x'); m.set(rel, {d: 1}); return [200, {ok: true}] }
  if (a == 'home/delete') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; [...m.keys()].forEach(k => { if (k == rel || k.startsWith(rel + '/')) m.delete(k) }); return [200, {ok: true}] }
  if (a == 'home/copy') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; const f = p.get('from'), t = p.get('to'); const x = m.get(f); if (!x) return [404, {ok: false, error: 'not found'}]; parents(m, t); m.set(t, {b: x.b, v: ver()}); return [200, {ok: true}] }
  if (a == 'home/adopt') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; const f = p.get('from'), t = p.get('to'); const b = DLFILES.get(f); if (!b) return [404, {ok: false, error: 'the download is not there'}]; DLFILES.delete(f); parents(m, t); const v = ver(); m.set(t, {b, v}); return [200, {ok: true, v}] }
  // 1.5.7: the recovery folder
  if (a == 'home/recovered') return [200, {ok: true, days: 7, items: REC}];
  if (a == 'home/restore') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; const i = REC.findIndex(x => x.id == p.get('id')); if (i < 0) return [404, {ok: false, error: 'it is no longer there'}]; const x = REC.splice(i, 1)[0]; parents(m, x.from); m.set(x.from, {b: Buffer.from('recovered'), v: ver()}); return [200, {ok: true, path: x.from}] }
  if (a == 'home/forget') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; const i = REC.findIndex(x => x.id == p.get('id')); if (i >= 0) REC.splice(i, 1); return [200, {ok: true}] }
  return [404, {ok: false, error: 'unknown'}] }
const REC = [];
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const ch = [];
  q.on('data', c => ch.push(c)); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
    if (u.startsWith('/api/') && SLOW && u == '/api/home/read') return setTimeout(() => { const [st, b] = api(q.method, u.slice(5), qs, Buffer.concat(ch)); s.writeHead(st, {'content-type': 'application/octet-stream'}); s.end(b) }, SLOW);
    if (u.startsWith('/api/')) { const [st, b] = api(q.method, u.slice(5), qs, Buffer.concat(ch));
      if (Buffer.isBuffer(b)) { s.writeHead(st, {'content-type': 'application/octet-stream'}); return s.end(b) }
      s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(b)) }
    s.writeHead(404); s.end() }) }).listen(8964, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:8964/'); await p.waitForFunction(() => typeof hdSync == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db && FSLOADED, null, {timeout: 30000});
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;
    ACCTS.length=0;ACCTS.push({n:'john',h:await pwMake('j1'),r:'admin',id:'u-john'});saveUser();
    USER=ACCTS[0];await userLogin(ACCTS[0],'j1');await new Promise(r=>setTimeout(r,500));userLogout();USER=null;return 1})()`);
  // the account's folder as the owner's: a few files of its own, and three copies of a project a Linux app checked out (3 x 1,500 files)
  const m = DISK.get('u-john'); ok('0. the account keeps its files on the disk', !!m && await q("ACCTS[0].disk==1"));
  const put = (rel, t) => { parents(m, rel); m.set(rel, {b: Buffer.from(t), v: ver()}) };
  put('Documents/LETTER.TXT', 'dear'); put('Desktop/NOTE.TXT', 'on the desktop');
  for (const c of ['wt-a', 'wt-b', 'RudolfOS']) for (let i = 0; i < 1500; i++) put(`Freebuff-local/${c}/src/d${i % 30}/f${i}.js`, 'x' + i);
  const n0 = CALLS.length, t0 = Date.now();
  await q("(async()=>{USER=ACCTS[0];await userLogin(ACCTS[0],'j1');return 1})()"); const secs = (Date.now() - t0) / 1000;
  const reads = CALLS.slice(n0).filter(c => /home\/read/.test(c)).length;
  ok('1. signing in reads at most 400 small files, not all 4,503 (the owner\'s sign-in waited for every one)', reads > 0 && reads <= 400, {reads, secs});
  ok('2. ...the desktop\'s own folders first: Documents and Desktop are their text', await q("HOME.DOCUMENTS['LETTER.TXT']=='dear'&&HOME.DESKTOP['NOTE.TXT']=='on the desktop'"), await q("JSON.stringify([HOME.DOCUMENTS,HOME.DESKTOP]).slice(0,300)"));
  const rf = await q("(()=>{const o=fs['C:'].USERS[uname()];let n=0,r=0;const w=x=>{for(const k in x){const v=x[k];if(isDir(v))w(v);else{n++;if(isDlRef(v))r++}}};w(o);return {n,r}})()");
  ok('3. ...every file is still there (with the welcome file); the ones not read are references to the disk, opened when used', rf.n == 4503 && rf.r == 4503 - reads, rf);
  const before = CALLS.length; await q("(async()=>{fsFlush();await new Promise(r=>setTimeout(r,300));await HD.chain})()");
  ok('4. ...and nothing is written back for them (a reference is not a change)', !CALLS.slice(before).some(c => /^POST home\/write/.test(c)), CALLS.slice(before).filter(c => /write/.test(c)).slice(0, 5));
  // 5. the sign-in screen while a slow sign-in runs (each file read 40 ms): it says so, and Guest or a second click does nothing
  await q("(()=>{userLogout();if(!LG.isConnected)document.body.appendChild(LG);showLogin();return 1})()"); SLOW = 40; const g0 = CALLS.length;
  await q("(()=>{lu.value='john';LP.clear();return 1})()"); await p.click('#lp'); await p.keyboard.type('j1');
  await q("document.getElementById('lg').click()"); await wait(400);
  const mid = await q("({msg:le.textContent,lg:document.getElementById('lg').disabled,gu:document.getElementById('lgguest').disabled})");
  await q("document.getElementById('lgguest').click()"); await q("document.getElementById('lg').click()");
  await p.waitForFunction(() => getComputedStyle(LG).display == 'none', null, {timeout: 60000}); SLOW = 0; await wait(500);
  ok('5. while a sign-in runs, the screen says "Signing in…" and its buttons wait', mid.msg == 'Signing in…' && mid.lg && mid.gu, mid);
  ok('...Guest clicked meanwhile does not sign in over it: the account is signed in, never Guest', await q("USER&&USER.n=='john'&&SESSION&&SESSION.user.n=='john'") && !CALLS.slice(g0).some(c => /home\/guest/.test(c)), await q("USER&&USER.n"));
  ok('no page errors', !errs.length, errs);
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) });
