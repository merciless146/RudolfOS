// 1.6.4, track A2 item 7(a) (docs/plan-1.6.4.md, "Archive Manager and File Explorer: fixes and refinements"; the owner's suggestion of
// 2026-12-21: "read folders as they are opened instead of the whole home"). The owner's account held a project folder of 238,334 files:
// every page (on the native desktop, every File Explorer window) loaded and kept all of it, 159 MB, and every save compared all of it
// (0.7 s, the page frozen 0.57 s). Now a folder outside the desktop's own is kept "not read yet" and read when a window opens it. A
// stand-in rudolfd with the account's folder in memory, answering home/* as rudolfd-home.inc does (home/tree with part, path, nodot,
// the desktop's folders first and its 200,000-entry limit; home/list one level; home/rename and home/copy of whole folders):
//   1. signed in with 238,334 files in Freebuff-local: the home there at once, Freebuff-local a folder not read yet; nothing of it in the
//      page (a few dozen entries in the snapshot, the page's heap small); no part=rest
//   2. File Explorer opens it: "Reading this folder…", then its rows (one level: its sub-folders not read yet in turn)
//   3. the address bar: a folder three levels into it typed: the folders on the way read, the folder shown; a folder past the first
//      200,000 entries of the home shown with its files
//   4. none of that wrote or deleted anything on the disk
//   5. a save with all of that: under 100 ms (it compared every file of the home before)
//   6. the 15 s re-read: nothing added below a folder not read yet; a folder a Linux app made at the top comes as one not read yet; a file
//      a Linux app put in a folder read comes in
//   6b to 6e (1.6.5, item 7(c)): the re-read reads only the folders read (no walk of the whole home), takes away a file deleted in one,
//      leaves out a folder fs/watch tells about, and reads that one alone when it changes
//   7. a folder not read yet renamed in File Explorer: one home/rename on the disk, everything in it still there under the new name;
//      nothing deleted, nothing copied file by file
//   8. a folder read whose sub-folder is not read yet, cut and pasted into another: everything on the disk under the new place
//   9. a folder not read yet deleted (Move to Trash): moved to the home's .Trash on the disk, whole (no home/delete); the Trash's Restore
//      brings every file back where it was
//   10. Copy and Paste of a folder not read yet: read whole first; the copy on the disk has every file
//   11. Compress of a folder not read yet: the ZIP holds every file
//   12. search in the home: finds a file in a folder not read yet
//   13. Recent: a file opened before in a folder not read yet is listed (that folder read)
//   14. the chooser (Open… of an app): a folder not read yet opened in it shows its files
//   16 to 19. a folder not read yet copied and moved to a USB drive, copied by the desktop's own paste, and by the Terminal's cp: every file
//   20, 21. one the page lost track of is never deleted outright; another account's folder read leaves the signed-in one's known
//   15. no page errors
//   node homelazy164_t.js [CHROME]   (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));

// the disk: acct → Map(rel → {d} | {b, v}); the calls made
const USB = new Map(), DISK = new Map(), KEYS = new Map(), OPEN = new Set(), CALLS = []; let VN = 1;
const ver = () => 'v' + (VN++);
const FIRST = ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', 'Games', 'Drive C'], LIM = 200000;
const mk = a => { if (!DISK.has(a)) { const m = new Map(); ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', '.Trash', '.rudolf'].forEach(x => m.set(x, {d: 1})); DISK.set(a, m) } return DISK.get(a) };
const parents = (m, rel) => { const p = rel.split('/'); for (let i = 1; i < p.length; i++) { const k = p.slice(0, i).join('/'); if (!m.has(k)) m.set(k, {d: 1}) } };
const ent = (k, x) => x.d ? {p: k, d: 1, s: 0, m: 0, v: 'd'} : {p: k, d: 0, s: x.b.length, m: 0, v: x.v};
// rudolfd's walk order: the desktop's folders first (at the top), then depth first, a folder before what is in it
const order = keys => { const top = k => { const t = k.split('/')[0], i = FIRST.indexOf(t); return i < 0 ? 99 : i };
  return keys.map(k => [top(k), k.replace(/\//g, '\u0000'), k]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).map(x => x[2]) };
const ORD = new Map();   /* (acct → the walk's order, made again when the disk changes) */
function walkOrder(acct, m) { let o = ORD.get(acct); if (!o || o.n !== m.size || o.dirty) { o = {n: m.size, keys: order([...m.keys()])}; ORD.set(acct, o) } return o.keys }
function api(method, a, q, body) { const p = new URLSearchParams(q || ''); CALLS.push(method + ' ' + a + '?' + (q || ''));
  const acct = p.get('acct'), m = acct && DISK.get(acct), post = () => method == 'POST';
  if (a == 'home') return [200, {ok: true, supported: true, accounts: [...DISK.keys()].map(id => ({id, unlocked: OPEN.has(id)})), session: ''}];
  if (a == 'home/unlock') { if (!post()) return [400, {ok: false, error: 'use POST'}]; const k = body.toString(); if (!/^[0-9a-f]{128}$/.test(k)) return [400, {ok: false, error: 'bad key'}];
    if (KEYS.has(acct) && KEYS.get(acct) != k) return [403, {ok: false, error: 'that key does not open this account\'s folder'}]; KEYS.set(acct, k); mk(acct); OPEN.add(acct); return [200, {ok: true}] }
  if (a == 'home/lock') { if (!post()) return [400, {ok: false, error: 'use POST'}]; OPEN.delete(acct); return [200, {ok: true}] }
  if (a == 'dl/incoming' || a == 'dl/quarantine' || a == 'dl/home') return [200, {ok: true, items: []}];
  if (a == 'events/wait') return [200, {ok: true, events: ''}];
  /* a USB drive (fs/*: rudolfd's own requests for a drive's files), for 16 to 18 */
  if (a.startsWith('fs/')) { const f = p.get('path'); if (a == 'fs/list') return [200, {ok: true, items: [...USB.keys()].filter(k => k.slice(0, k.lastIndexOf('/')) == f).map(k => ({name: k.split('/').pop(), dir: USB.get(k) === 1, size: USB.get(k) === 1 ? 0 : USB.get(k).length}))}];
    if (a == 'fs/mkdir') { USB.set(f, 1); return [200, {ok: true}] }
    if (a == 'fs/write') { const at = +(p.get('off') || p.get('at') || 0), was = USB.get(f); USB.set(f, at && Buffer.isBuffer(was) ? Buffer.concat([was.slice(0, at), body]) : Buffer.from(body)); return [200, {ok: true, size: USB.get(f).length, mtime: 0}] }
    if (a == 'fs/hash') { const b = USB.get(f); return Buffer.isBuffer(b) ? [200, {ok: true, sha256: require('crypto').createHash('sha256').update(b).digest('hex')}] : [404, {ok: false, error: 'not found'}] }
    return [200, {ok: true, items: []}] }
  if (!a.startsWith('home/')) return [200, {ok: true}];
  if (!OPEN.has(acct)) return [423, {ok: false, error: 'the account\'s folder is locked'}];
  const rel = p.get('path') || '', nd = p.get('nodot') == '1';
  if (rel.split('/').some(x => x == '..' || x == '.') || rel.startsWith('/')) return [400, {ok: false, error: 'bad path'}];
  if (post() && !/^home\/(stat|read|link)$/.test(a)) { const o = ORD.get(acct); if (o) o.dirty = 1 }
  if (a == 'home/tree' || a == 'home/list') { const part = p.get('part');
    if (part && (rel || a != 'home/tree' || !/^(first|rest)$/.test(part))) return [400, {ok: false, error: 'part is first or rest, of the whole folder\'s tree'}];
    if (rel && !(m.get(rel) || {}).d) return [404, {ok: false, error: 'no such folder'}];
    const P = rel ? rel + '/' : '', items = []; let more = false;
    for (const k of walkOrder(acct, m)) { if (P && !k.startsWith(P)) continue; const r = k.slice(P.length), sub = r.split('/');
      if (a == 'home/list' && sub.length > 1) continue;
      if (nd && sub.some(x => x.startsWith('.'))) continue;
      if (part) { const t = k.split('/')[0], f = FIRST.includes(t), x = m.get(k); if (part == 'first' ? !(f || (!k.includes('/') && !x.d)) : (f || (!k.includes('/') && !x.d))) continue }
      if (items.length >= LIM) { more = true; break } items.push(ent(k, m.get(k))) }
    return [200, {ok: true, items, more}] }
  if (a == 'home/stat') { const x = m.get(rel); return x ? [200, {ok: true, item: ent(rel, x)}] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/read') { const x = m.get(rel); return x && !x.d ? [200, x.b] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/link') return m.has(rel) ? [200, {ok: true, url: '/dlf/' + Buffer.from(acct + '\n' + rel).toString('hex')}] : [404, {ok: false, error: 'not found'}];
  if (a == 'home/write') { if (!post()) return [400, {ok: false, error: 'use POST'}]; const x = m.get(rel), base = p.get('base');
    if (x && x.d) return [400, {ok: false, error: 'that is a folder'}];
    if (base == 'new' && x) return [409, {ok: false, conflict: true, error: 'a file with that name already exists', v: x.v}];
    if (base && base != 'new' && x && x.v != base) return [409, {ok: false, conflict: true, error: 'the file was changed meanwhile', v: x.v}];
    parents(m, rel); const v = ver(); m.set(rel, {b: Buffer.from(body), v}); return [200, {ok: true, v}] }
  if (a == 'home/mkdir') { if (!post()) return [400, {ok: false, error: 'use POST'}]; parents(m, rel + '/x'); m.set(rel, {d: 1}); return [200, {ok: true}] }
  if (a == 'home/delete') { if (!post()) return [400, {ok: false, error: 'use POST'}]; [...m.keys()].forEach(k => { if (k == rel || k.startsWith(rel + '/')) m.delete(k) }); return [200, {ok: true}] }
  if (a == 'home/copy' || a == 'home/rename') { if (!post()) return [400, {ok: false, error: 'use POST'}]; const f = p.get('from'), t = p.get('to');
    if (!m.has(f)) return [404, {ok: false, error: 'not found'}]; if (m.has(t) && !p.get('replace')) return [409, {ok: false, error: 'already exists'}];
    if (t == f || t.startsWith(f + '/')) return [400, {ok: false, error: 'into itself'}]; parents(m, t);
    for (const k of [...m.keys()].filter(k => k == f || k.startsWith(f + '/'))) { const x = m.get(k); if (a == 'home/rename') m.delete(k); m.set(t + k.slice(f.length), x.d ? {d: 1} : {b: x.b, v: a == 'home/copy' ? ver() : x.v}) }
    return [200, {ok: true}] }
  if (a == 'home/recovered') return [200, {ok: true, days: 7, items: []}];
  return [404, {ok: false, error: 'unknown'}] }
const PORT = 8792;
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const ch = [];
  q.on('data', c => ch.push(c)); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
    if (u.startsWith('/dlf/')) { const [ac, rl] = Buffer.from(u.slice(5), 'hex').toString().split('\n'); const x = DISK.get(ac) && DISK.get(ac).get(rl);   /* (the file's bytes, as rudolfd's /dlf/ link) */
      if (!x || x.d) { s.writeHead(404); return s.end() } s.writeHead(200, {'content-type': 'application/octet-stream'}); return s.end(x.b) }
    if (u.startsWith('/api/')) { const [st, b] = api(q.method, u.slice(5), qs, Buffer.concat(ch));
      if (Buffer.isBuffer(b)) { s.writeHead(st, {'content-type': 'application/octet-stream'}); return s.end(b) }
      s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(b)) }
    const p = path.join(WWW, u.slice(1));
    if (!p.startsWith(WWW) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': /\.html$/.test(p) ? 'text/html' : /\.js$/.test(p) ? 'text/javascript' : /\.wasm$/.test(p) ? 'application/wasm' : 'application/octet-stream'}); s.end(fs.readFileSync(p)) }) }).listen(PORT, '127.0.0.1');

(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const errs = []; const p = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage();
  p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:' + PORT + '/');
  await p.waitForFunction(() => typeof hdSync == 'function' && typeof explorer == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db && FSLOADED, null, {timeout: 30000});
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;window.notify=()=>{};
    window.SETTLE=async()=>{fsFlush();await new Promise(r=>setTimeout(r,100));await HD.chain;await new Promise(r=>setTimeout(r,50));await HD.chain};
    window.uuX=()=>wins.filter(w=>w.app=='explorer').at(-1);window.uuXS=()=>uuX().body.querySelector('.stat').textContent;
    window.uuXK=n=>uuX().body.querySelector('[data-k="'+CSS.escape([...P().path,n].join('/'))+'"]');
    window.P=()=>{const W=uuX();return W.__pn?W.__pn():null};
    window.uuXDIR=()=>uuX().body.querySelector('.ad').value;
    window.uuXROWS=()=>[...uuX().body.querySelectorAll('.xc [data-k]')].map(e=>e.dataset.k.split('/').pop()).sort();
    window.uuXEMPTY=()=>{const e=uuX().body.querySelector('.xc .xempty');return e?e.textContent:''};
    window.uuXBTN=t=>{const d=uuX().body.querySelector('.dlg');const b=d&&[...d.querySelectorAll('button')].find(x=>x.textContent==t);if(!b)return false;b.click();return true};
    window.uuuntil=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||10000)){let r;try{r=f()}catch(e){}if(r)return r;await new Promise(r=>setTimeout(r,40))}return null};
    window.uuOPEN=async p=>{wins.filter(w=>w.app=='explorer').forEach(w=>w.close());explorer(p);await new Promise(r=>setTimeout(r,300))};
    window.uuSEL=n=>{const e=[...uuX().body.querySelectorAll('.xc [data-k]')].find(x=>x.dataset.k.split('/').pop()==n);e.dispatchEvent(new MouseEvent('click',{bubbles:true}));return !!e};
    window.uuDBL=n=>{const e=[...uuX().body.querySelectorAll('.xc [data-k]')].find(x=>x.dataset.k.split('/').pop()==n);e.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));return !!e};
    ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'user',id:'u-ann'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');return 1})()`);
  await q('SETTLE()'); await q('userLogout()');

  /* the disk: Freebuff-local with 238,334 files (2,383 packages of 100 files, 34 at its top); Projects (read, with a sub-folder not read
     yet); Keep, Copyme, Zipme, Trashme small folders; a file in Documents */
  const m = DISK.get('u-ann'); m.set('Freebuff-local', {d: 1}); m.set('Freebuff-local/node_modules', {d: 1});
  for (let i = 0; i < 33; i++) m.set('Freebuff-local/top' + i + '.txt', {b: Buffer.from('t' + i), v: 'vt' + i});
  for (let i = 0; i < 2383; i++) { const d = 'Freebuff-local/node_modules/p' + String(i).padStart(4, '0'); m.set(d, {d: 1}); for (let j = 0; j < 100; j++) m.set(d + '/f' + j + '.js', {b: Buffer.from('x'), v: 'v' + i + '.' + j}) }
  m.set('Freebuff-local/node_modules/p2382/deep', {d: 1}); m.set('Freebuff-local/node_modules/p2382/deep/last.txt', {b: Buffer.from('the last one'), v: 'vlast'});
  const big = [...m.keys()].filter(k => k.startsWith('Freebuff-local/') && !m.get(k).d).length;
  m.set('Projects', {d: 1}); m.set('Projects/a.txt', {b: Buffer.from('a'), v: 'va'}); m.set('Projects/big', {d: 1});
  for (let i = 0; i < 3; i++) m.set('Projects/big/b' + i + '.txt', {b: Buffer.from('b' + i), v: 'vb' + i}); m.set('Projects/big/inner', {d: 1}); m.set('Projects/big/inner/x.txt', {b: Buffer.from('xx'), v: 'vx'});
  m.set('Keep', {d: 1}); m.set('Keep/k.txt', {b: Buffer.from('k'), v: 'vk'}); m.set('Keep/sub', {d: 1}); m.set('Keep/sub/s.txt', {b: Buffer.from('s'), v: 'vs'});
  m.set('Copyme', {d: 1}); m.set('Copyme/c1.txt', {b: Buffer.from('c1'), v: 'vc1'}); m.set('Copyme/in', {d: 1}); m.set('Copyme/in/c2.txt', {b: Buffer.from('c2'), v: 'vc2'});
  m.set('Zipme', {d: 1}); m.set('Zipme/z1.txt', {b: Buffer.from('zip one'), v: 'vz1'}); m.set('Zipme/in', {d: 1}); m.set('Zipme/in/z2.txt', {b: Buffer.from('zip two'), v: 'vz2'});
  for (const n of ['Usbcopy', 'Usbmove', 'Deskcopy', 'Doscopy', 'Unknown']) { m.set(n, {d: 1}); m.set(n + '/one.txt', {b: Buffer.from('one ' + n), v: 'v1' + n}); m.set(n + '/in', {d: 1}); m.set(n + '/in/two.txt', {b: Buffer.from('two ' + n), v: 'v2' + n}) }
  m.set('Trashme', {d: 1}); m.set('Trashme/t1.txt', {b: Buffer.from('t1'), v: 'vtt1'}); m.set('Trashme/in', {d: 1}); m.set('Trashme/in/t2.txt', {b: Buffer.from('t2'), v: 'vtt2'});
  m.set('Searchme', {d: 1}); m.set('Searchme/deep', {d: 1}); m.set('Searchme/deep/needle-zq.txt', {b: Buffer.from('n'), v: 'vn'});
  m.set('Recent', {d: 1}); m.set('Recent/sub', {d: 1}); m.set('Recent/sub/opened.txt', {b: Buffer.from('opened before'), v: 'vo'});
  m.set('Documents/doc.txt', {b: Buffer.from('doc'), v: 'vd'});
  const disk0 = new Set(m.keys());

  // 1. sign-in
  let n0 = CALLS.length;
  const t1 = await q(`(async()=>{try{localStorage.setItem(RECK(),JSON.stringify([[...homePath(),'Recent','sub','opened.txt'].join('\\\\')]))}catch(e){}
    const t=performance.now();USER=ACCTS[0];await userLogin(USER,'a1');return {ms:Math.round(performance.now()-t)}})()`);
  await q('SETTLE()');
  const cdp = await p.context().newCDPSession(p); await cdp.send('HeapProfiler.collectGarbage'); const heap = (await cdp.send('Runtime.getHeapUsage')).usedSize;
  let r = await q(`JSON.stringify({un:hdUnread(HOME['Freebuff-local']),n:Object.keys(HOME['Freebuff-local']).length,snap:HD.snap.size,doc:HOME.DOCUMENTS['doc.txt']!=null})`);
  let c = CALLS.slice(n0).filter(x => /home\/(tree|list)/.test(x));
  ok(`1. signed in (${t1.ms} ms) with ${big.toLocaleString()} files in Freebuff-local: it is a folder not read yet, nothing of it in the page (heap ${(heap / 1048576).toFixed(1)} MB); no part=rest`,
    big == 238334 && /"un":true,"n":0/.test(r) && JSON.parse(r).snap < 100 && /"doc":true/.test(r) && heap < 60 * 1048576 && c.some(x => /part=first/.test(x)) && !c.some(x => /part=rest/.test(x)) && !c.some(x => /home\/tree/.test(x) && !/part=first/.test(x)), {r, c, heap});

  // 2. File Explorer opens it
  await q(`uuOPEN(homePath())`);
  r = await q(`(async()=>{const W=uuX();W.__pn=null;uuDBL('Freebuff-local');const reading=uuXEMPTY();await uuuntil(()=>uuXROWS().includes('node_modules'));
    return {reading,dir:uuXDIR(),rows:uuXROWS().length,nm:hdUnread(HOME['Freebuff-local'].node_modules),fl:hdUnread(HOME['Freebuff-local'])}})()`);
  ok('2. File Explorer opens it: "Reading this folder…", then its 34 rows; node_modules is one not read yet in turn', r.reading == 'Reading this folder…' && /Freebuff-local$/.test(r.dir) && r.rows == 34 && r.nm && !r.fl, r);

  // 3. the address bar, three levels in; a folder past the first 200,000 entries
  r = await q(`(async()=>{const ad=uuX().body.querySelector('.ad');ad.value=[...homePath(),'Freebuff-local','node_modules','p2382','deep'].join('\\\\');ad.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    await uuuntil(()=>uuXROWS().includes('last.txt'));const nm=HOME['Freebuff-local'].node_modules;return {dir:uuXDIR(),rows:uuXROWS(),pk:Object.keys(nm).length,other:hdUnread(nm.p0000),last:typeof nm.p2382.deep['last.txt']}})()`);
  ok('3. the address bar: a folder three levels in shown, the folders on the way read (node_modules\'s 2,383 packages, each not read yet); past the first 200,000 entries of the home', /p2382\\deep$/.test(r.dir) && JSON.stringify(r.rows) == '["last.txt"]' && r.pk == 2383 && r.other && r.last == 'string', r);

  // 4. nothing written
  await q('SETTLE()'); let w = CALLS.slice(n0).filter(x => /^POST home\/(write|mkdir|delete|copy|rename)/.test(x) && !/\.cfold/.test(x)
    && !/^POST home\/delete\?acct=u-ann&path=Drive%20C(%2F(AUTOEXEC\.BAT|README\.TXT))?$/.test(x));   // (the old Drive C taken up may have begun: 5b; Rudolf OS's own two unchanged files go then, and the folder)
  ok('4. none of that wrote, moved or deleted anything on the disk', !w.length, w);

  // 5. a save
  r = await q(`(()=>{HOME.DOCUMENTS['new.txt']='new';const t=performance.now();hdSync();return Math.round((performance.now()-t)*10)/10})()`); await q('SETTLE()');
  ok(`5. a save with ${big.toLocaleString()} files on the disk: ${r} ms (every file of the home compared before: 0.7 s), the new file written`, r < 100 && m.has('Documents/new.txt'), r);

  // (the desktop takes the old Drive C up into the home by itself, some seconds after the sign-in (cfold64.js cfUp): waited for here, or on a slow
  // runner its own requests -- Drive C listed, Programs made -- fall among those counted below)
  r = await q(`(async()=>{const t=performance.now(),d=await uuuntil(()=>USER.chome&&!CF.moving&&!HD.busy,90000);await SETTLE();return {done:!!d,ms:Math.round(performance.now()-t)}})()`);
  ok('5b. the old Drive C is taken up into the home before the rest is counted', r.done, r);

  // 6. the 15 s re-read
  /* (a top folder after the first 200,000 entries of the home's walk is not in the re-read's tree at all: item 7(c) re-reads the folders
     read by themselves; this one comes before Freebuff-local) */
  m.set('Applemade', {d: 1}); m.set('Applemade/l.txt', {b: Buffer.from('l'), v: 'vl'}); m.set('Freebuff-local/node_modules/p0001/added.js', {b: Buffer.from('a'), v: 'vadd'});
  m.set('Freebuff-local/new-from-linux.txt', {b: Buffer.from('nl'), v: 'vnl'});
  r = await q(`(async()=>{await uuuntil(()=>!HD.busy,30000);await hdRefresh();await uuuntil(()=>!HD.busy,30000);await hdRefresh();const F=HOME['Freebuff-local'];return {lm:hdUnread(HOME.Applemade),lmn:Object.keys(HOME.Applemade||{}).length,p1:Object.keys(F.node_modules.p0001).length,nl:typeof F['new-from-linux.txt'],snap:HD.snap.size}})()`);
  ok('6. the 15 s re-read: nothing added below a folder not read yet; a new folder at the top comes as one not read yet; a new file in a folder read comes in', r.lm && r.lmn == 0 && r.p1 == 0 && r.nl == 'string' && r.snap < 3000, r);

  // 6b to 6e (1.6.5 Part 16 item 2, track A2 item 7(c)): the 15 s re-read reads the folders read, by themselves, never the whole home
  n0 = CALLS.length;
  r = await q(`(async()=>{await uuuntil(()=>!HD.busy,30000);let gap=0,last=performance.now();const iv=setInterval(()=>{const t=performance.now();gap=Math.max(gap,t-last);last=t},5);
    const t=performance.now();await hdRefresh({tick:1});const ms=performance.now()-t;clearInterval(iv);return {ms:Math.round(ms),gap:Math.round(gap)}})()`);
  c = CALLS.slice(n0).filter(x => /home\/(tree|list)/.test(x));
  const whole = c.filter(x => /^GET home\/tree\?/.test(x) && !/&path=/.test(x)), below = c.filter(x => /path=Freebuff-local%2Fnode_modules%2Fp0/.test(x));
  ok(`6b. the 15 s re-read: no walk of the whole home (${c.length} requests, each a folder read: ${r.ms} ms, the page's longest pause ${r.gap} ms; it was 0.8 s and 0.57 s)`,
    c.length > 0 && !whole.length && !below.length && c.some(x => /home\/list\?acct=u-ann&nodot=1$/.test(x)) && c.some(x => /home\/list\?.*path=Freebuff-local%2Fnode_modules$/.test(x)) && r.gap < 100, {r, c});
  m.delete('Freebuff-local/top0.txt'); m.set('Freebuff-local/node_modules/p0002/f0.js', {b: Buffer.from('changed'), v: 'vchg'});
  r = await q(`(async()=>{await uuuntil(()=>!HD.busy,30000);await hdRefresh({tick:1});const F=HOME['Freebuff-local'];return {top0:typeof F['top0.txt'],top1:typeof F['top1.txt'],p2:hdUnread(F.node_modules.p0002),n:Object.keys(F.node_modules.p0002).length}})()`);
  ok('6c. ...a file a Linux app deleted in a folder read goes from the page; a folder not read yet stays so, nothing of it read', r.top0 == 'undefined' && r.top1 == 'string' && r.p2 && r.n == 0 && m.has('Freebuff-local/top1.txt'), r);
  /* a folder told of by fs/watch (Documents, as when a window shows it): left out of the 15 s re-read; read alone when it changes */
  m.set('Documents/watched.txt', {b: Buffer.from('w'), v: 'vw'}); n0 = CALLS.length;
  r = await q(`(async()=>{fwStop('');const w=fwWant().get('')||[];FW.st.set('',{g:'',key:w.join('\\n'),a:w,ctl:new AbortController(),live:new Set([HD_ROOT+HD.acct+'/Documents']),remote:new Set(),ready:1,t:Date.now()});await uuuntil(()=>!HD.busy,30000);await hdRefresh({tick:1});return {w:typeof HOME.DOCUMENTS['watched.txt']}})()`);
  c = CALLS.slice(n0).filter(x => /home\/(tree|list)/.test(x));
  ok('6d. ...a folder fs/watch tells about is left out of the 15 s re-read', r.w == 'undefined' && c.length && !c.some(x => /path=Documents(&|$)/.test(x)), {r, c});
  n0 = CALLS.length;
  r = await q(`(async()=>{fwChanged('',HD_ROOT+HD.acct+'/Documents');const ok=await uuuntil(()=>typeof HOME.DOCUMENTS['watched.txt']=='string',5000);fwStop('');return {ok:!!ok}})()`);
  c = CALLS.slice(n0).filter(x => /home\/(tree|list)/.test(x) && !/path=\./.test(x));   /* (not C:'s own fold nor the Trash's, which come late on a slow runner) */
  ok('6e. ...and when it tells that the folder changed, that folder alone is read (one level), and the file comes in', r.ok && c.length == 1 && /^GET home\/list\?acct=u-ann&nodot=1&path=Documents$/.test(c[0]), {r, c});

  // 7. a folder not read yet renamed in File Explorer
  n0 = CALLS.length;
  r = await q(`(async()=>{await uuOPEN(homePath());uuSEL('Keep');uuX().body.querySelector('.rn').click();await new Promise(r=>setTimeout(r,200));const i=uuX().body.querySelector('.xc input');if(!i)return {noinput:1};
    i.value='Kept';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await new Promise(r=>setTimeout(r,200));await SETTLE();return {un:hdUnread(HOME.Kept),old:HOME.Keep!==undefined}})()`);
  w = CALLS.slice(n0).filter(x => /^POST home\/(write|mkdir|delete|copy|rename)/.test(x) && !/\.cfold/.test(x));   /* (as 4: not C:'s own fold at the sign-in nor the event log, which come late on a slow runner) */
  ok('7. a folder not read yet renamed in File Explorer: one home/rename on the disk, all of it under the new name, nothing deleted or copied', r.un && !r.old && w.length == 1 && /home\/rename\?acct=u-ann&from=Keep&to=Kept$/.test(w[0]) && m.get('Kept/sub/s.txt').b.toString() == 's' && m.has('Kept/k.txt') && !m.has('Keep'), {r, w});
  r = await q(`(async()=>{await hdOpen([...homePath(),'Kept','sub']);return Object.keys(HOME.Kept.sub)})()`);
  ok('7b. ...opened after: read from its new place', JSON.stringify(r) == '["s.txt"]', r);

  // 8. a folder read (Projects) whose sub-folder is not read yet, cut and pasted into Documents
  n0 = CALLS.length;
  r = await q(`(async()=>{await hdOpen([...homePath(),'Projects']);await uuOPEN(homePath());uuSEL('Projects');uuX().body.querySelector('.cu').click();await uuOPEN(homePath('DOCUMENTS'));
    uuX().body.querySelector('.ps').click();await uuuntil(()=>/moved/.test(uuXS()));await SETTLE();return {said:uuXS(),un:hdUnread(HOME.DOCUMENTS.Projects&&HOME.DOCUMENTS.Projects.big)}})()`);
  w = CALLS.slice(n0).filter(x => /^POST home\//.test(x));
  ok('8. a folder read with a sub-folder not read yet, cut and pasted: everything on the disk in the new place, nothing left behind, no file of the sub-folder written', r.un && ['Documents/Projects/a.txt', 'Documents/Projects/big/b0.txt', 'Documents/Projects/big/b2.txt', 'Documents/Projects/big/inner/x.txt'].every(k => m.has(k)) && m.get('Documents/Projects/big/inner/x.txt').b.toString() == 'xx' && ![...m.keys()].some(k => k.startsWith('Projects')) && !w.some(x => /write.*big/.test(x)), {r, w, keys: [...m.keys()].filter(k => /Projects/.test(k))});

  // 9. a folder not read yet deleted, then restored from the Trash
  n0 = CALLS.length;
  r = await q(`(async()=>{TR.length=0;trSave();await uuOPEN(homePath());uuSEL('Trashme');uuX().body.querySelector('.dl').click();await new Promise(r=>setTimeout(r,100));uuXBTN('Move to Trash');await SETTLE();
    await new Promise(r=>setTimeout(r,300));await HD.chain;const e=TR.find(x=>x.n=='Trashme');return {tr:!!e,keys:e?Object.keys(e.v).sort():null}})()`);
  w = CALLS.slice(n0).filter(x => /^POST home\//.test(x)); const inTr = [...m.keys()].filter(k => /^\.Trash\/[^/]+\/Trashme\//.test(k));
  ok('9. a folder not read yet moved to the Trash: on the disk moved whole to the home\'s .Trash (no home/delete); the Trash lists what is in it', r.tr && JSON.stringify(r.keys) == '["in","t1.txt"]' && !m.has('Trashme') && inTr.length == 3 && !w.some(x => /home\/delete/.test(x)), {r, w, inTr});
  await wait(3500);   /* (the Trash's clean-up, 3 s after it is saved: it must keep it) */
  r = await q(`(async()=>{await HD.chain;trRestore(TR.findIndex(e=>e.n=='Trashme'));await SETTLE();await SETTLE();return Object.keys(HOME.Trashme||{}).sort()})()`);
  ok('9b. ...the Trash\'s clean-up kept it, and Restore brings every file back where it was on the disk', JSON.stringify(r) == '["in","t1.txt"]' && m.get('Trashme/t1.txt') && m.get('Trashme/t1.txt').b.toString() == 't1' && m.get('Trashme/in/t2.txt') && m.get('Trashme/in/t2.txt').b.toString() == 't2', {r, keys: [...m.keys()].filter(k => /Trashme/.test(k))});

  // 10. Copy and Paste of a folder not read yet
  r = await q(`(async()=>{await uuOPEN(homePath());uuSEL('Copyme');uuX().body.querySelector('.cp').click();await uuOPEN(homePath('DOCUMENTS'));uuX().body.querySelector('.ps').click();
    await uuuntil(()=>/copied|Not copied/.test(uuXS()));await SETTLE();return {said:uuXS(),src:hdUnread(HOME.Copyme)}})()`);
  ok('10. Copy and Paste of a folder not read yet: read whole first; the copy on the disk has every file; the original kept', m.get('Documents/Copyme/c1.txt') && m.get('Documents/Copyme/in/c2.txt') && m.get('Documents/Copyme/in/c2.txt').b.toString() == 'c2' && m.has('Copyme/in/c2.txt'), {r, keys: [...m.keys()].filter(k => /Copyme/.test(k))});

  // 11. Compress of a folder not read yet
  r = await q(`(async()=>{await uuOPEN(homePath());uuSEL('Zipme');uuX().body.querySelector('.zp').click();await uuuntil(()=>/Created|Could not/.test(uuXS()));
    const v=HOME['Zipme.zip']||HOME['ZIPME.ZIP'];if(!v)return {said:uuXS()};const z=await JSZip.loadAsync(dataToBlob(v));const o={};for(const n of Object.keys(z.files))if(!z.files[n].dir)o[n]=await z.files[n].async('string');return {said:uuXS(),o}})()`);
  ok('11. Compress of a folder not read yet: the ZIP holds every file', r.o && r.o['Zipme/z1.txt'] == 'zip one' && r.o['Zipme/in/z2.txt'] == 'zip two', r);

  // 16 to 19: every other way a folder is copied (found in the review of 2026-12-24: each took a folder not read yet for an empty one)
  const cx = '{say:()=>{},label:"USB"}';
  r = await q(`(async()=>{const un=hdUnread(HOME.Usbcopy);const r=await xfRun([{s:'C',p:homePath('Usbcopy'),dir:true}],{s:'R',path:'/usb'},'copy',${cx});await SETTLE();return {un,done:r&&r.done}})()`);
  ok('16. a folder not read yet copied to a USB drive: every file arrives; the original stays', r.un && ['one', 'two'].every((x, i) => String(USB.get('/usb/usbcopy/' + ['one.txt', 'in/two.txt'][i])) == x + ' Usbcopy') && m.has('Usbcopy/in/two.txt'), {r, usb: [...USB.keys()]});
  r = await q(`(async()=>{const un=hdUnread(HOME.Usbmove);const r=await xfRun([{s:'C',p:homePath('Usbmove'),dir:true}],{s:'R',path:'/usb'},'cut',${cx});await SETTLE();return {un,done:r&&r.done,left:!!HOME.Usbmove}})()`);
  ok('17. ...moved to a USB drive: every file is there before the original goes', r.un && !r.left && String(USB.get('/usb/usbmove/one.txt')) == 'one Usbmove' && String(USB.get('/usb/usbmove/in/two.txt')) == 'two Usbmove', {r, usb: [...USB.keys()]});
  r = await q(`(async()=>{const un=hdUnread(HOME.Deskcopy);await dkXferC([homePath('Deskcopy')],homePath('DOCUMENTS'),'copy',null);await SETTLE();return {un}})()`);
  ok('18. ...copied with the desktop\'s own paste or drop: the copy on the disk has every file', r.un && m.get('Documents/Deskcopy/in/two.txt') && m.get('Documents/Deskcopy/in/two.txt').b.toString() == 'two Deskcopy', {r, k: [...m.keys()].filter(k => /Deskcopy/.test(k))});
  r = await q(`(async()=>{const un=hdUnread(HOME.Doscopy);const o=[];try{await sh('cp '+homePath('Doscopy').join('\\\\')+' '+homePath('DOCUMENTS').join('\\\\'),{print:x=>o.push(x),cwd:['C:']})}catch(e){o.push(e.message)}await SETTLE();return {un,o,left:Object.keys(HOME.DOCUMENTS.Doscopy||{})}})()`);
  ok('19. ...copied in the Terminal (cp): the copy has every file', r.un && m.get('Documents/Doscopy/in/two.txt') && m.get('Documents/Doscopy/in/two.txt').b.toString() == 'two Doscopy', {r, k: [...m.keys()].filter(k => /Doscopy/.test(k))});
  // 20. a folder not read yet whose object is not known any more is never deleted outright; another account's folder opened leaves the signed-in one's as they are
  n0 = CALLS.length; r = await q(`(async()=>{const un=hdUnread(HOME.Unknown);HD.lzo.delete('Unknown');delete HOME.Unknown;fsSave();await SETTLE();return {un}})()`);
  /* (the Trash's own clean-up, 3 s after a save, takes what earlier steps left there: not this folder's) */
  ok('20. a folder not read yet that the page lost track of: moved to the .Trash, never home/delete', r.un && !CALLS.slice(n0).some(c => /home\/delete/.test(c) && (/Unknown/.test(c) || !/path=\.Trash%2F/.test(c))) && [...m.keys()].some(k => /^\.Trash\/.*Unknown\/in\/two\.txt$/.test(k)), CALLS.slice(n0).filter(c => /^POST/.test(c)));
  mk('u-bob').set('Bobs', {d: 1}); m.has('x'); DISK.get('u-bob').set('Bobs/b.txt', {b: Buffer.from('b'), v: 'vb'}); OPEN.add('u-bob');
  r = await q(`(async()=>{const n=HD.lzo.size,a=[...HD.lzo.keys()].join();const t=await hdLoadTree('u-bob');return {n,same:a===[...HD.lzo.keys()].join(),bob:Object.keys(t.obj.Bobs||{})}})()`);
  ok('21. another account\'s folder read (an administrator): whole, and the signed-in account\'s folders not read yet stay known', r.n > 0 && r.same && JSON.stringify(r.bob) == '["b.txt"]', r);

  // 12. search
  r = await q(`(async()=>{await uuOPEN(homePath());const W=uuX();const sr=W.body.querySelector('.sr'),dp=W.body.querySelector('.deep');dp.checked=true;dp.dispatchEvent(new Event('change',{bubbles:true}));
    sr.value='needle-zq';sr.dispatchEvent(new Event('input',{bubbles:true}));await uuuntil(()=>uuXROWS().includes('needle-zq.txt'),90000);return {rows:uuXROWS(),st:(W.body.querySelector('.xsrch')||{}).textContent}})()`);
  ok('12. search in the home: finds a file in a folder not read yet', r.rows.includes('needle-zq.txt'), r);

  // 13. Recent
  r = await q(`(async()=>{wins.filter(w=>w.app=='explorer').forEach(w=>w.close());explorer(homePath());await new Promise(r=>setTimeout(r,300));
    const rc=[...uuX().body.querySelectorAll('.xside *')].find(x=>x.children.length<=2&&/^\\W*Recent$/.test(x.textContent.trim()));if(rc)rc.click();await uuuntil(()=>uuXROWS().includes('opened.txt'));return {rc:!!rc,rows:uuXROWS()}})()`);
  ok('13. Recent: a file opened before in a folder not read yet is listed (that folder read)', r.rows.includes('opened.txt'), r);

  // 14. the chooser
  r = await q(`(async()=>{wins.filter(w=>w.app=='explorer').forEach(w=>w.close());explorerPick({title:'Open',who:'Notepad'});
    await new Promise(r=>setTimeout(r,400));const W=uuX();if(!W)return {none:1};const ad=W.body.querySelector('.ad');ad.value=homePath().join('\\\\');ad.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    await uuuntil(()=>uuXROWS().includes('Applemade'));uuDBL('Applemade');await uuuntil(()=>uuXROWS().includes('l.txt'));return {rows:uuXROWS(),title:W.title||''}})()`);
  ok('14. the chooser: a folder not read yet opened in it shows its files', r.rows && r.rows.includes('l.txt'), r);

  // 15
  const lost = [...disk0].filter(k => !m.has(k) && !/^(Keep|Projects|Trashme|Usbmove|Unknown)(\/|$)/.test(k) && k != 'Freebuff-local/top0.txt');   /* (top0: deleted by the test, 6c) */
  ok('15. nothing on the disk lost by any of it (besides what was moved), and no page errors', !lost.length && !errs.length, {lost: lost.slice(0, 5), errs});
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
