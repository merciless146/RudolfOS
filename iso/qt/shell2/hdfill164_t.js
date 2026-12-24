// 1.6.4 (the owner's father, the HP desktop, 2026-12-21: Notepad showed a 49-byte wwwRoot/index.html as `rudolfdisk:{"p":…,"s":49,…}`;
// a Save there would have written that line over the page). A small file the sign-in did not read (past HD_EAGER, or in a folder read
// after, or made by a Linux app since) is kept as a reference; the editors were handed the reference as the file's text. A stand-in
// rudolfd with the account's folder in memory (as hometwo164_t.js):
//   1. a small file kept as a reference (wwwRoot/index.html, past the first part of the folder): it is one before anything opens it
//   2. Notepad opens it (notepad(), the editors' own Open, doctabs59.js): its real text, never the reference; nothing written
//   3. Open with's Notepad (File Explorer's openers) on another: its real text
//   4. File Explorer's Open (openPath) on a small .TXT reference: Notepad with its real text
//   5. an edit saved in Notepad: one write, of that file, with the new text on the disk
//   6. a large file (2 MB) stays a reference: no editor is offered for it, and Notepad says so rather than showing the reference
//   7. no page errors
//   node hdfill164_t.js [CHROME]   (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
// the disk: acct → Map(rel → {d} | {b: Buffer, v}); keys; calls
const DISK = new Map(), KEYS = new Map(), OPEN = new Set(), CALLS = []; let VN = 1, SUP = true;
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
  if (a == 'home/tree') { const part = p.get('part'), FIRST = ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', 'Games'], top = k => k.split('/')[0];
    const keep = ([k, x]) => !part ? true : part == 'first' ? (FIRST.includes(top(k)) || (!k.includes('/') && !x.d)) : (!FIRST.includes(top(k)) && (k.includes('/') || x.d));
    const below = ([k]) => !rel || k.startsWith(rel + '/');
    return [200, {ok: true, items: [...m].filter(keep).filter(below).map(([k, x]) => x.d ? {p: k, d: 1, s: 0, m: 0, v: 'd'} : {p: k, d: 0, s: x.b.length, m: 0, v: x.v})}] }
  /* (track A2 item 7(a)) one level, as rudolfd's home/list (nodot: names starting with a dot left out) */
  if (a == 'home/list') { if (rel && !(m.get(rel) || {}).d) return [404, {ok: false, error: 'no such folder'}]; const nd = p.get('nodot') == '1';
    return [200, {ok: true, more: false, items: [...m].filter(([k]) => { const i = k.lastIndexOf('/'); return (i < 0 ? '' : k.slice(0, i)) == rel && !(nd && k.slice(i + 1).startsWith('.')) }).map(([k, x]) => x.d ? {p: k, d: 1, s: 0, m: 0, v: 'd'} : {p: k, d: 0, s: x.b.length, m: 0, v: x.v})}] }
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
    if (u.startsWith('/api/')) { const [st, b] = api(q.method, u.slice(5), qs, Buffer.concat(ch));
      if (u == '/api/home/tree' && /part=rest/.test(qs || '') && RESTWAIT) return setTimeout(() => { s.writeHead(st, {'content-type': 'application/json'}); s.end(JSON.stringify(b)) }, RESTWAIT);
      if (Buffer.isBuffer(b)) { s.writeHead(st, {'content-type': 'application/octet-stream'}); return s.end(b) }
      s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(b)) }
    s.writeHead(404); s.end() }) }).listen(8669, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
let RESTWAIT = 0;
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:8669/'); await p.waitForFunction(() => typeof hdSync == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db && FSLOADED, null, {timeout: 30000});
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;
    window.IN=async(n,pw)=>{const a=ACCTS.find(x=>x.n==n);if(USER)userLogout();USER=a;await userLogin(a,pw);return true};
    window.SETTLE=async()=>{fsFlush();await new Promise(r=>setTimeout(r,100));await HD.chain;await new Promise(r=>setTimeout(r,50));await HD.chain};
    window.PP=f=>homePath().concat(['wwwRoot',f]);
    window.NP=()=>{const W=wins.find(w=>w.body&&w.body.querySelector('textarea')&&w.body.querySelector('.rn'));return W?W.body.querySelector('textarea').value:null};
    window.NPST=()=>{const W=wins.find(w=>w.body&&w.body.querySelector('textarea')&&w.body.querySelector('.rn'));return W?(W.body.querySelector('.stat')||{}).textContent||'':null};
    window.NPCLOSE=()=>{wins.filter(w=>w.body&&w.body.querySelector('.rn')).forEach(w=>{w.onclose=null;w.close()})};
    ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'user',id:'u-ann'});saveUser();return 1})()`);
  RESTWAIT = 0; await q("IN('ann','a1')"); await q("SETTLE()"); await q("userLogout()");
  const m = DISK.get('u-ann'), PAGE = '<html><body><h1>Hello from the HP desktop</h1></body></html>';
  m.set('wwwRoot', {d: 1}); m.set('wwwRoot/index.html', {b: Buffer.from(PAGE), v: 'vi'}); m.set('wwwRoot/about.html', {b: Buffer.from('<p>about</p>'), v: 'va'});
  m.set('wwwRoot/notes.txt', {b: Buffer.from('plain notes'), v: 'vn'}); m.set('wwwRoot/big.txt', {b: Buffer.alloc(2 * 1048576, 65), v: 'vb'});
  await q("IN('ann','a1')"); await wait(1500); await q("SETTLE()");
  await q("hdOpen(PP('x').slice(0,-1))");   /* (track A2 item 7(a): a folder outside the desktop's own is read as it is opened) */
  const P = f => `PP('${f}')`;
  const ref0 = await q(`JSON.stringify(['index.html','about.html','notes.txt','big.txt'].map(f=>{const v=node(PP(f));return typeof v=='string'&&isDlRef(v)}))`);
  ok('1. a small file of a folder read as it is opened is kept as a reference before anything opens it (the HP desktop\'s case)', ref0 == '[true,true,true,true]', ref0);
  let n0 = CALLS.length;
  await q(`notepad(${P('index.html')})`); await p.waitForFunction(() => { const v = NP(); return v != null && v != '' }, null, {timeout: 8000}).catch(() => {});
  const t2 = await q('NP()'), w2 = CALLS.slice(n0).filter(c => /^POST home\/(write|delete|copy|move)/.test(c) && !/\.cfold/.test(c));
  ok('2. Notepad opens it: its real text, never the reference; nothing written', t2 == PAGE && w2.length == 0, {t2: String(t2).slice(0, 120), w2});
  await q('NPCLOSE()');
  await q(`OPENERS.find(o=>o[0]=='notepad')[4](${P('about.html')})`); await p.waitForFunction(() => NP() === '<p>about</p>', null, {timeout: 8000}).catch(() => {});
  const t3 = await q('NP()');
  ok('3. Open with\'s Notepad on another: its real text', t3 == '<p>about</p>', String(t3).slice(0, 120));
  await q('NPCLOSE()');
  await q(`openPath(${P('notes.txt')})`); await p.waitForFunction(() => NP() === 'plain notes', null, {timeout: 8000}).catch(() => {});
  const t4 = await q('NP()');
  ok('4. File Explorer\'s Open on a small .txt kept on the disk: Notepad with its real text', t4 == 'plain notes', String(t4).slice(0, 120));
  n0 = CALLS.length;
  await q("(()=>{const W=wins.find(w=>w.body&&w.body.querySelector('.rn'));const ta=W.body.querySelector('textarea');ta.value='plain notes, edited';ta.dispatchEvent(new Event('input'));W.body.querySelector('.sv').click();return 1})()");
  await wait(600); await q('SETTLE()');
  const w5 = CALLS.slice(n0).filter(c => /^POST home\//.test(c) && !/\.cfold/.test(c));   /* (cfold64.js's own folder, made at every sign-in, aside) */
  ok('5. an edit saved in Notepad: one write, of that file, the new text on the disk', w5.length == 1 && /path=wwwRoot%2Fnotes\.txt/.test(w5[0]) && m.get('wwwRoot/notes.txt').b.toString() == 'plain notes, edited', {w5, disk: m.get('wwwRoot/notes.txt').b.toString()});
  await q('NPCLOSE()');
  const ops = await q(`JSON.stringify(openersFor(${P('big.txt')}).map(o=>o[0]))`);
  await q(`notepad(${P('big.txt')})`); await wait(800);
  const t6 = await q('NP()'), s6 = await q('NPST()'), still = await q(`isDlRef(node(${P('big.txt')}))`);
  ok('6. a large file stays a reference: no editor offered for it, and Notepad says so rather than showing the reference', !/notepad|code/.test(ops) && !/rudolfdisk/.test(t6 || '') && /too large/.test(s6 || '') && still === true, {ops, t6: String(t6).slice(0, 80), s6, still});
  ok('7. no page errors', errs.length == 0, errs);
  await b.close(); srv.close();
  const n = R.filter(x => x).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
