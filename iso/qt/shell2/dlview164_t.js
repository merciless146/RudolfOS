// 1.6.4 Part 21, item 9 (home56.js hdRefresh, hdTreeSettled, hdDlCheck): a download kept on the disk that the page did not show.
// The owner's test on r2026121907: Oracle downloaded a picture; it was in the account's Downloads on the disk, but File Explorer's
// C:\USERS\JOHN\DOWNLOADS said "This folder is empty" and Oracle "There is no file at file:///C:/USERS/JOHN/DOWNLOADS/...".
// The cause: the 15 s re-read of the home read the disk's tree while the download's own save (home/adopt for a kept one,
// home/write for a small one) was still on its way, took the new file for one deleted on the disk and removed it from the page;
// the save then landed and put it in the snapshot, so no later re-read brought a kept one back. A disk account (C:\ folded into its
// home, as cfold164_t.js), a stand-in rudolfd answering as dl/* and home/* do (rudolfd.c, rudolfd-home.inc), downloads taken in
// by dlPoll; the slow requests stand for a large home's tree and a busy disk. Also: the System health line if it happens again,
// a deletion still waiting to be saved and a Linux app's deletion both still honoured, and the native desktop's two pages (Oracle's
// page takes the download in, File Explorer's page shows it).
//   node dlview164_t.js [CHROME]   (build iso/www first; fails on main at checks 4 to 7 and 9 to 11)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const PORT = +process.env.DLVIEW164_PORT || 8691;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const DISK = new Map(), KEYS = new Map(), OPEN = new Set(), CALLS = [], HEALTH = [], DLF = new Map(); let VN = 1, SLOW = null, SLOWTREE = 0, TREECUT = '';
const DL = '/home/rudolf/Downloads';
const ver = () => 'v' + (VN++);
const mk = a => { if (!DISK.has(a)) { const m = new Map(); ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', '.Trash', '.rudolf'].forEach(x => m.set(x, {d: 1})); DISK.set(a, m) } return DISK.get(a) };
const parents = (m, rel) => { const p = rel.split('/'); for (let i = 1; i < p.length; i++) { const k = p.slice(0, i).join('/'); if (!m.has(k)) m.set(k, {d: 1}) } };
const under = (k, rel) => k == rel || k.startsWith(rel + '/');
const dirOf = (from, acct) => from == 'incoming' ? DL + '/.incoming' : from == 'quarantine' ? DL + '/.quarantine' : from == 'root' ? DL : acct ? DL + '/.accounts/' + acct : DL;
const ls = d => [...DLF].filter(([p]) => p.startsWith(d + '/') && !p.slice(d.length + 1).includes('/')).map(([p, v]) => ({name: p.slice(d.length + 1), size: v.length, mtime: 1, partial: /\.crdownload$/.test(p)}));
const uniq = (d, n) => { let p = d + '/' + n, i = 2; while (DLF.has(p)) { const m = /^(.*?)(\.[^.]*)?$/.exec(n); p = d + '/' + m[1] + ' (' + i++ + ')' + (m[2] || '') } return p };
function api(method, a, q, body) { const p = new URLSearchParams(q || ''); CALLS.push(method + ' ' + a + '?' + (q || ''));
  if (a == 'health') { if (method == 'POST') { try { HEALTH.push(JSON.parse(body.toString())) } catch (e) {} } return [200, {ok: true, events: []}] }
  const acct = p.get('acct'), m = acct && DISK.get(acct);
  if (a == 'home') return [200, {ok: true, supported: true, accounts: [...DISK.keys()].map(id => ({id, unlocked: OPEN.has(id)})), session: '', downloadsBound: false}];
  if (a == 'dl/incoming') return [200, {ok: true, items: ls(DL + '/.incoming')}];
  if (a == 'dl/quarantine') return [200, {ok: true, items: ls(DL + '/.quarantine')}];
  if (a == 'dl/home') return [200, {ok: true, items: ls(dirOf('home', acct))}];
  if (a == 'dl/space') return [200, {ok: true, free: 50e9, total: 100e9}];
  if (a == 'dl/read') { const b = DLF.get(dirOf(p.get('from'), acct) + '/' + p.get('name')); if (!b) return [404, {ok: false, error: 'the file is not there any more'}];
    let off = +(p.get('off') || 0), len = +(p.get('len') || 8 << 20); if (off < 0) off = Math.max(0, b.length + off); return [200, b.subarray(off, Math.min(b.length, off + len))] }
  if (a == 'dl/file') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; const n = p.get('name'), to = p.get('to'), from = p.get('from') || (to == 'release' ? 'quarantine' : 'incoming');
    const src = dirOf(from, acct) + '/' + n; if (!DLF.has(src)) return [404, {ok: false, error: 'the file is not there any more'}];
    const mv = dst => { DLF.set(dst, DLF.get(src)); DLF.delete(src); return [200, {ok: true, path: dst, name: dst.split('/').pop(), size: DLF.get(dst).length}] };
    if (to == 'del') { DLF.delete(src); return [200, {ok: true}] }
    if (to == 'keep' || to == 'release' || to == 'acct') return mv(uniq(dirOf('home', acct), n));
    if (to == 'quar') return mv(uniq(DL + '/.quarantine', n));
    return [400, {ok: false, error: 'to?'}] }
  if (a == 'dl/clear') return [200, {ok: true}];
  if (a == 'home/unlock') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; const k = body.toString(); if (!/^[0-9a-f]{128}$/.test(k)) return [400, {ok: false, error: 'bad key'}];
    if (KEYS.has(acct) && KEYS.get(acct) != k) return [403, {ok: false, error: 'wrong key'}]; const made = !DISK.has(acct); KEYS.set(acct, k); mk(acct); OPEN.add(acct); return [200, {ok: true, message: made ? 'made' : 'unlocked'}] }
  if (a == 'home/lock') { OPEN.delete(acct); return [200, {ok: true}] }
  if (!a.startsWith('home/')) return [200, {ok: true}];
  if (!OPEN.has(acct)) return [423, {ok: false, error: 'the account\'s folder is locked'}];
  const rel = p.get('path') || '';
  if (a == 'home/tree' || a == 'home/list') { const items = [...m].filter(([k]) => !rel || k.startsWith(rel + '/')).filter(([k]) => a == 'home/tree' || !k.slice(rel ? rel.length + 1 : 0).includes('/'));
    /* (1.6.4: TREECUT, a listing cut short at its limit as rudolfd's is: what is under it left out, more: true) */
    const cut = TREECUT && a == 'home/tree' ? items.filter(([k]) => !k.startsWith(TREECUT)) : items;
    return [200, {ok: true, items: cut.map(([k, x]) => x.d ? {p: k, d: 1, s: 0, m: 0, v: 'd'} : {p: k, d: 0, s: x.b.length, m: 0, v: x.v}), more: cut.length < items.length}] }
  if (a == 'home/read') { const x = m.get(rel); return x && !x.d ? [200, x.b] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/stat') { const x = m.get(rel); return x ? [200, {ok: true, item: {p: rel, d: x.d ? 1 : 0}}] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/link') return m.has(rel) ? [200, {ok: true, url: '/dlf/00'}] : [404, {ok: false, error: 'not found'}];
  if (method != 'POST') return [400, {ok: false, error: 'use POST'}];
  if (a == 'home/write') { const x = m.get(rel), base = p.get('base');
    if (base == 'new' && x) return [409, {ok: false, conflict: true, error: 'a file with that name already exists', v: x.v}];
    if (base && base != 'new' && x && x.v != base) return [409, {ok: false, conflict: true, error: 'the file was changed meanwhile', v: x.v}];
    parents(m, rel); const v = ver(); m.set(rel, {b: Buffer.from(body), v}); return [200, {ok: true, v}] }
  if (a == 'home/mkdir') { parents(m, rel + '/x'); m.set(rel, {d: 1}); return [200, {ok: true}] }
  if (a == 'home/delete') { [...m.keys()].forEach(k => { if (under(k, rel)) m.delete(k) }); return [200, {ok: true}] }
  if (a == 'home/rename' || a == 'home/copy') { const f = p.get('from'), t = p.get('to'); if (!m.has(f)) return [404, {ok: false, error: 'not found'}];
    if (m.has(t) && p.get('replace') != '1') return [409, {ok: false, error: 'something with that name is already there'}];
    [...m.keys()].forEach(k => { if (under(k, t)) m.delete(k) }); parents(m, t);
    for (const [k, x] of [...m]) if (under(k, f)) { m.set(t + k.slice(f.length), x.d ? {d: 1} : {b: x.b, v: a == 'home/copy' ? ver() : x.v}); if (a == 'home/rename') m.delete(k) }
    return [200, {ok: true}] }
  if (a == 'home/adopt') { const f = p.get('from'), t = p.get('to'); const own = DL + '/.accounts/' + acct.toLowerCase() + '/';
    if (!f.startsWith(own) && !/^\/home\/rudolf\/Downloads\/[^/]+$/.test(f)) return [400, {ok: false, error: 'bad path'}]; const b = DLF.get(f); if (!b) return [404, {ok: false, error: 'the download is not there'}];
    if (p.get('keep') != '1') DLF.delete(f); parents(m, t); const v = ver(); m.set(t, {b, v}); return [200, {ok: true, v}] }
  return [404, {ok: false, error: 'unknown'}] }
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const ch = [];
  q.on('data', c => ch.push(c)); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
    if (u.startsWith('/api/')) { const a = u.slice(5);
      const go = () => { const [st, b] = api(q.method, a, qs, Buffer.concat(ch));
        if (Buffer.isBuffer(b)) { s.writeHead(st, {'content-type': 'application/octet-stream'}); return s.end(b) }
        s.writeHead(st, {'content-type': 'application/json'}); s.end(JSON.stringify(b)) };
      // a slow request (the disk busy): answered later, as rudolfd answers a large home's tree or a write while the disk is busy
      if (SLOW && SLOW.test(a)) return setTimeout(go, 1500);
      if (SLOWTREE && a == 'home/tree') { const [st, b] = api(q.method, a, qs, Buffer.concat(ch)); return setTimeout(() => { s.writeHead(st, {'content-type': 'application/json'}); s.end(JSON.stringify(b)) }, SLOWTREE) }
      return go() }
    const f = path.join(WWW, path.normalize(u)); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200); return s.end(fs.readFileSync(f)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
const jpeg = n => { const b = Buffer.alloc(n, 0x41); b[0] = 0xff; b[1] = 0xd8; b[2] = 0xff; b[3] = 0xe0; b[n - 2] = 0xff; b[n - 1] = 0xd9; return b };
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext(); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
    const q = s => p.evaluate(s);
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof cfMove == 'function' && typeof dlPoll == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db && FSLOADED, null, {timeout: 30000});
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;
    window.SETTLE=async()=>{fsFlush();await new Promise(r=>setTimeout(r,150));await HD.chain;await new Promise(r=>setTimeout(r,50));await HD.chain};
    window.DLS_=()=>{const d=node(downloadsPath());return isDir(d)?Object.keys(d).sort():null};
    ACCTS.length=0;ACCTS.push({n:'john',h:await pwMake('j1'),r:'admin',id:'uJohnAb12'});saveUser();
    const a=ACCTS[0];USER=a;await userLogin(a,'j1');return 1})()`);
  for (let i = 0; i < 40 && !(await q('!!(USER&&USER.cfold&&CF.on)')); i++) await wait(250);
  await q('SETTLE()');
  ok('0. a disk account signed in, its C:\\ folded into its home, downloads taken in', await q('!!(USER&&USER.cfold&&CF.on)&&hdOn()&&dlReady()'));
  const A = 'uJohnAb12', d = () => DISK.get(A);
  const fileOk = async nm => q(`(()=>{const u='file:///C:/USERS/'+uname()+'/DOWNLOADS/${nm}';const p=resolve(decodeURIComponent(u.slice(8)).split('/').join(String.fromCharCode(92)),['C:']),n=node(p);return typeof n=='string'})()`);
  // Oracle itself, given the link: the page it shows (a picture, or "kept on the disk" for a large one), never "There is no file"
  const oracle = async nm => { await q(`(()=>{wins.slice().forEach(w=>w.close());browser('file:///C:/USERS/'+uname()+'/DOWNLOADS/${nm}');return 1})()`);
    for (let i = 0; i < 40; i++) { await wait(250); try { const h = await p.evaluateHandle(() => { const ws = wins.filter(w => w.body && w.body.querySelector('.otabs')); return [...ws.pop().body.querySelectorAll('.fh iframe')].find(f => f.style.display == 'block') });
      const f = await h.asElement().contentFrame(); if (!f) continue; const r = await f.evaluate(() => ({t: document.body ? document.body.innerText : '', img: !!document.querySelector('img')})); if (r.t || r.img) { await q('wins.slice().forEach(w=>w.close())'); return r } } catch (e) {} }
    await q('wins.slice().forEach(w=>w.close())'); return {t: 'nothing shown'} };
  const opens = r => !/There is no file/.test(r.t) && (r.img || /kept on the disk/.test(r.t));
  async function trial(name, size, opts) { opts = opts || {}; const NM = name.toUpperCase();
    DLF.set(DL + '/.incoming/' + name, jpeg(size));
    if (opts.race) { SLOWTREE = 1200; q('hdRefresh()'); await wait(100); SLOW = opts.race }
    await q('dlPoll()'); for (let i = 0; i < 40; i++) { await wait(250); if (await q(`DLS.some(r=>r.n==${JSON.stringify(NM)}&&r.st!='check'&&r.st!='wait')`)) break }
    await q('SETTLE()'); await wait(1600); SLOW = null; SLOWTREE = 0; await q('SETTLE()');
    const rec = await q(`(DLS.filter(r=>r.n==${JSON.stringify(NM)}).pop()||{}).st`);
    const at0 = ((await q('DLS_()')) || []).includes(NM);
    const reads = []; for (let k = 0; k < 3; k++) { await q('hdRefresh()'); await wait(400); reads.push(((await q('DLS_()')) || []).includes(NM)) }
    const x = d().get('Downloads/' + NM);
    return {rec, disk: !!(x && x.b.length == size), at0, reads: reads.every(Boolean), link: await fileOk(NM), oracle: await oracle(NM), ref: await q(`isDlRef(node(downloadsPath().concat(${JSON.stringify(NM)})))`)} }
  const fine = r => r.rec == 'saved' && r.disk && r.at0 && r.reads && r.link && opens(r.oracle);
  // the two ways a download is taken in, with no re-read in its way (as before)
  const r1 = await trial('anders-jilden-cYrMQA7a3Wc-unsplash.jpg', 801 * 1024);
  ok('1. a picture of 801 KB (the owner\'s): in Downloads on the disk and in the page at once, still there after three re-reads, and Oracle opens its file:/// link', fine(r1) && !r1.ref, r1);
  const r2 = await trial('big-picture-one.jpg', 2 * 1048576);
  ok('2. a picture of 2 MB, kept on the disk (dl/file to=keep, then home/adopt): the same', fine(r2) && r2.ref, r2);
  ok('3. ...the kept one moved out of the downloads store into the home (nothing left in .incoming or the account\'s store folder)', ![...DLF.keys()].some(k => /BIG-PICTURE-ONE|big-picture-one/.test(k)), [...DLF.keys()]);
  // the owner's case: the 15 s re-read in flight while the download's own save is on its way
  const r3 = await trial('kept-while-reread.jpg', 2 * 1048576, {race: /^home\/adopt/});
  ok('4. a kept download whose home/adopt lands while a re-read of the tree is in flight: in Downloads at once (failed on main: removed from the page)', r3.disk && r3.at0, r3);
  ok('5. ...and still there after every later re-read (failed on main: gone for good, the file only on the disk)', r3.reads, r3);
  ok('6. ...and Oracle opens file:///C:/USERS/<NAME>/DOWNLOADS/<file> (failed on main: "There is no file at")', r3.link && opens(r3.oracle), r3.oracle);
  const r4 = await trial('small-while-reread.jpg', 801 * 1024, {race: /^home\/write/});
  ok('7. a small download whose home/write lands while a re-read is in flight: in Downloads at once and after (failed on main: gone until the next re-read)', fine(r4), r4);
  ok('8. ...no System health line for these (nothing was lost)', !HEALTH.some(h => /Downloads on the disk/.test(h.m)), HEALTH);
  // step 3: if it happens again (the page's Downloads lost a file the snapshot says it has: what main left behind)
  await q(`(()=>{const D=node(downloadsPath());delete D['BIG-PICTURE-ONE.JPG'];delete D['ANDERS-JILDEN-CYRMQA7A3WC-UNSPLASH.JPG'];return 1})()`);
  const rr = await q('HD.rr'); await q('hdRefresh()'); await wait(500);
  const back = await q(`(()=>{const D=node(downloadsPath());return isDlRef(D['BIG-PICTURE-ONE.JPG'])&&typeof D['ANDERS-JILDEN-CYRMQA7A3WC-UNSPLASH.JPG']=='string'})()`);
  const hl = HEALTH.filter(h => /Downloads on the disk/.test(h.m));
  ok('9. files on the disk\'s Downloads that the page\'s Downloads lost are taken from the disk again at the next re-read', back && d().has('Downloads/BIG-PICTURE-ONE.JPG'), await q('DLS_()'));
  ok('10. ...said once in System health: the counts and which re-read since sign-in', hl.length == 1 && hl[0].k == 'account' && /had 2 file\(s\)/.test(hl[0].m) && /the disk 4, the page 2/.test(hl[0].m) && new RegExp('re-read ' + (rr + 1) + ' since sign-in').test(hl[0].m) && /BIG-PICTURE-ONE\.JPG/.test(hl[0].m), hl);
  await q(`(()=>{delete node(downloadsPath())['SMALL-WHILE-REREAD.JPG'];return 1})()`); await q('hdRefresh()'); await wait(500);
  ok('11. ...and only once (another time in the same session: taken back, no second line)', HEALTH.filter(h => /Downloads on the disk/.test(h.m)).length == 1 && (await q('DLS_()')).includes('SMALL-WHILE-REREAD.JPG'));
  // a deletion the person made, still waiting to be saved (fsSave's 300 ms), is not undone by a re-read
  await q(`(()=>{delete node(downloadsPath())['SMALL-WHILE-REREAD.JPG'];fsSave();hdRefresh();return 1})()`); await wait(600); await q('SETTLE()'); await q('hdRefresh()'); await wait(400);
  ok('12. a deletion in Downloads waiting to be saved is not undone: gone from the page and from the disk', !(await q('DLS_()')).includes('SMALL-WHILE-REREAD.JPG') && !d().has('Downloads/SMALL-WHILE-REREAD.JPG'), [await q('DLS_()'), [...d().keys()]]);
  // a Linux app deleting a file in Downloads: still taken away from the page
  d().delete('Downloads/ANDERS-JILDEN-CYRMQA7A3WC-UNSPLASH.JPG'); await q('hdRefresh()'); await wait(400);
  ok('13. a file a Linux app deleted from ~/Downloads is still taken away from the page', !(await q('DLS_()')).includes('ANDERS-JILDEN-CYRMQA7A3WC-UNSPLASH.JPG'));
  // a re-read that keeps meeting saves: its tree is not used (read again, three times at most), so nothing is taken away wrongly
  const n0 = CALLS.length; SLOWTREE = 300;
  await q(`(async()=>{const D=node(downloadsPath());const pr=hdRefresh();for(let i=0;i<6;i++){await new Promise(r=>setTimeout(r,120));D['NOTE'+i+'.TXT']='n'+i;fsSave();fsFlush()}await pr;return 1})()`); SLOWTREE = 0; await q('SETTLE()'); await q('hdRefresh()'); await wait(400);
  const notes = await q(`Object.keys(node(downloadsPath())).filter(k=>/^NOTE/.test(k)).length`);
  ok('14. a re-read during a run of saves reads the tree again (at most three times) and loses none of them', notes == 6 && [0, 1, 2, 3, 4, 5].every(i => d().has('Downloads/NOTE' + i + '.TXT')) && CALLS.slice(n0).filter(c => /home\/tree/.test(c)).length >= 2, {notes, disk: [...d().keys()].filter(k => /NOTE/.test(k)), trees: CALLS.slice(n0).filter(c => /home\/tree/.test(c)).length});
  // 1.6.4 (the owner's ThinkPad, 2026-12-19): rudolfd's walk cut short at its limit (more: true) before Downloads: nothing taken away
  { const n1 = CALLS.length; await q('hdRefresh()'); await wait(400); const tr = CALLS.slice(n1).filter(c => /home\/tree/.test(c));
    ok('14b. the page\'s re-read asks rudolfd to leave out hidden names (nodot=1)', tr.length > 0 && tr.every(c => /nodot=1/.test(c)), tr) }
  const before = (await q('DLS_()')).slice().sort(); const h0 = HEALTH.length;
  TREECUT = 'Downloads/'; await q('hdRefresh()'); await wait(500); await q('hdRefresh()'); await wait(500); await q('SETTLE()'); TREECUT = '';
  const after = (await q('DLS_()')).slice().sort();
  ok('14c. a listing cut short (more: true) without Downloads\' files: none taken away from the page\'s Downloads, none deleted on the disk', JSON.stringify(before) == JSON.stringify(after) && before.length > 0 && before.every(n => [...d().keys()].some(k => k.toUpperCase() == ('Downloads/' + n).toUpperCase())), {before, after, disk: [...d().keys()].filter(k => k.startsWith('Downloads/'))});
  ok('14d. ...said once in System health: the folder is too large to show in full, nothing deleted', HEALTH.slice(h0).filter(h => /more than 200,000/.test(h.m)).length == 1, HEALTH.slice(h0));
  ok('15. no page error', !errs.length, errs);
  // the native desktop: Oracle's window is a page of its own (oneapp59.js: only it takes downloads in), File Explorer's another
  await q('(()=>{userLogout();USER=null;return 1})()'); await wait(400);
  const HELP = `(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;
    window.SETTLE=async()=>{fsFlush();await new Promise(r=>setTimeout(r,150));await HD.chain;await new Promise(r=>setTimeout(r,50));await HD.chain};
    window.DLS_=()=>{const d=node(downloadsPath());return isDir(d)?Object.keys(d).sort():null};
    const a=ACCTS.find(x=>x.n=='john');USER=a;await userLogin(a,'j1');await new Promise(r=>setTimeout(r,2600));return 1})()`;
  const po = await ctx.newPage(), pe = await ctx.newPage(); const errs2 = []; [po, pe].forEach(x => x.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs2.push(e.message) }));
  await po.goto(`http://127.0.0.1:${PORT}/#app=browser`); await pe.goto(`http://127.0.0.1:${PORT}/#app=explorer`);
  for (const x of [po, pe]) { await x.waitForFunction(() => typeof dlPoll == 'function' && FSLOADED && IDB && IDB.db, null, {timeout: 30000}); await x.evaluate(HELP) }
  DLF.set(DL + '/.incoming/native-kept.jpg', jpeg(2 * 1048576));
  SLOWTREE = 1200; pe.evaluate('hdRefresh()'); po.evaluate('hdRefresh()'); await wait(100); SLOW = /^home\/adopt/;
  await po.evaluate('dlPoll()'); for (let i = 0; i < 40; i++) { await wait(250); if (await po.evaluate(`DLS.some(r=>r.n=='NATIVE-KEPT.JPG'&&r.st=='saved')`)) break }
  await po.evaluate('SETTLE()'); await wait(1600); SLOW = null; SLOWTREE = 0;
  for (let k = 0; k < 2; k++) { await po.evaluate('hdRefresh()'); await pe.evaluate('hdRefresh()'); await wait(400) }
  const inO = (await po.evaluate('DLS_()') || []).includes('NATIVE-KEPT.JPG'), inE = (await pe.evaluate('DLS_()') || []).includes('NATIVE-KEPT.JPG');
  ok('16. the native desktop\'s windows: Oracle\'s page took the download in with a re-read in flight; it is in Downloads there and in File Explorer\'s page after its re-read', d().has('Downloads/NATIVE-KEPT.JPG') && inO && inE, {disk: d().has('Downloads/NATIVE-KEPT.JPG'), inO, inE});
  ok('17. ...no page error in them', !errs2.length, errs2);
  await b.close(); srv.close();
  const pass = R.filter(Boolean).length; console.log(`${pass}/${R.length} passed`); process.exit(pass == R.length ? 0 : 1)
})().catch(e => { console.error(e); process.exit(1) });
