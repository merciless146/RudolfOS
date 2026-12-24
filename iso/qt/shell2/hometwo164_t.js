// 1.6.4 (the owner's Vivobook, 2026-12-20: every File Explorer window took 6 s to open on the native desktop, each window being a page that
// reads the account's folder before it shows, and that folder held a project folder of 238,334 files): home56.js reads the desktop's own
// folders and the top's files first (home/tree part=first); since track A2 item 7(a) every other folder is listed at the top (home/list)
// and kept "not read yet" until it is opened (it came whole after, part=rest, before). A stand-in rudolfd with a disk in memory:
//   1. signed in: the desktop's folders and the top's files are there; the project folder is there as a folder not read yet (none of its
//      files), and no part=rest was asked for
//   2. opened (hdOpen, as File Explorer does): its 500 files are there (as references, read from the disk when opened); nothing written
//      because of it (no write, mkdir, delete, copy or move)
//   3. a folder put by the page in place of one not read yet: what the page put in it written, what the disk has in it added when opened
//   4. a file of it opened: read from the disk
//   5. an edit after: one write, of that file only (nothing else written, nothing deleted)
//   6. signed out, another account signed in: none of it in that account's tree
//   node hometwo164_t.js [CHROME]   (build iso/www first)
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
      if (Buffer.isBuffer(b)) { s.writeHead(st, {'content-type': 'application/octet-stream'}); return s.end(b) }
      s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(b)) }
    s.writeHead(404); s.end() }) }).listen(8663, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:8663/'); await p.waitForFunction(() => typeof hdSync == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db && FSLOADED, null, {timeout: 30000});
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;
    window.IN=async(n,pw)=>{const a=ACCTS.find(x=>x.n==n);if(USER)userLogout();USER=a;await userLogin(a,pw);return true};
    window.SETTLE=async()=>{fsFlush();await new Promise(r=>setTimeout(r,100));await HD.chain;await new Promise(r=>setTimeout(r,50));await HD.chain};
    ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'user',id:'u-ann'});ACCTS.push({n:'bob',h:await pwMake('b1'),r:'user',id:'u-bob'});saveUser();return 1})()`);
  /* ann's folder on the disk: her own folders, a file at the top, a project folder of 500 files, another with a sub-folder */
  await q("IN('ann','a1')"); await q("SETTLE()"); await q("userLogout()");
  const m = DISK.get('u-ann'); m.set('Documents/A.TXT', {b: Buffer.from('a'), v: 'va'}); m.set('top.txt', {b: Buffer.from('top'), v: 'vt'});
  m.set('Project', {d: 1}); for (let i = 0; i < 500; i++) m.set('Project/f' + i + '.txt', {b: Buffer.from('f' + i), v: 'vf' + i});
  m.set('Shared', {d: 1}); m.set('Shared/sub', {d: 1}); m.set('Shared/sub/deep.txt', {b: Buffer.from('deep'), v: 'vd'});
  let n0 = CALLS.length;
  await q("IN('ann','a1')");
  const early = await q("JSON.stringify({a:HOME&&HOME.DOCUMENTS&&HOME.DOCUMENTS['A.TXT']!=null,top:HOME&&HOME['top.txt']!=null,proj:hdUnread(HOME.Project),n:Object.keys(HOME.Project||{}).length})");
  const c1 = CALLS.slice(n0).filter(c => /home\/(tree|list)/.test(c));
  ok('1. signed in: the desktop\'s folders and the top\'s files are there; the project folder is one not read yet; no part=rest', early == JSON.stringify({a: true, top: true, proj: true, n: 0}) && c1.some(c => /part=first/.test(c)) && c1.some(c => /home\/list/.test(c)) && !c1.some(c => /part=rest/.test(c)), {early, c1});
  /* 3. meanwhile, a folder put in place of one not read yet, with a file of the page's own in it */
  await q("(()=>{HOME.Shared={'MINE.TXT':'mine'};fsSave()})()"); await q("SETTLE()");
  await q("hdOpen(homePath().concat(['Project']))"); await q("hdOpen(homePath().concat(['Shared','sub']))"); await q("SETTLE()");
  const after = await q("JSON.stringify({n:HOME.Project?Object.keys(HOME.Project).length:0,ref:typeof HOME.Project?.['f7.txt']=='string'&&isDlRef(HOME.Project['f7.txt']),deep:!!(HOME.Shared&&HOME.Shared.sub&&HOME.Shared.sub['deep.txt']!=null),mine:HOME.Shared&&HOME.Shared['MINE.TXT']})");
  const w = CALLS.slice(n0).filter(c => /^POST home\/(write|mkdir|delete|copy|move|trash|rename)/.test(c) && !/path=\.cfold/.test(c));   /* (cfold64.js's own folder, made at every sign-in, aside) */
  ok('2. opened: the project folder\'s 500 files are there, as references; nothing written because of it', /"n":500/.test(after) && /"ref":true/.test(after) && !w.some(c => /Project/.test(c)) && w.every(c => /Shared/.test(c)), {after, w});
  ok('3. a folder put in place of one not read yet: the page\'s own file written and kept, the disk\'s sub-folder added when opened, nothing deleted', /"deep":true/.test(after) && /"mine":"mine"/.test(after) && m.has('Shared/MINE.TXT') && m.has('Shared/sub/deep.txt') && !w.some(c => /delete|rename/.test(c)), {after, w, keys: [...m.keys()].filter(k => /Shared/.test(k))});
  const got = await q("(async()=>{const u=await dlLink(HOME.Project['f7.txt']);return String(u||'')})()").catch(e => 'ERR ' + e.message);
  const rd = CALLS.slice(n0).some(c => /home\/(read|link)\?acct=u-ann&path=Project%2Ff7\.txt/.test(c));
  ok('4. a file of it opened: from the disk (its link asked of rudolfd for that path)', rd && /^\/dlf\//.test(got), {got, calls: CALLS.slice(-6)});
  n0 = CALLS.length; await q("(()=>{HOME.Project['f3.txt']='changed';fsSave()})()"); await q("SETTLE()");
  const w5 = CALLS.slice(n0).filter(c => /^POST home\//.test(c));
  ok('5. an edit after: one write, of that file only; nothing else written or deleted', w5.length == 1 && /path=Project%2Ff3\.txt/.test(w5[0]) && m.get('Project/f3.txt').b.toString() == 'changed' && m.size > 500, w5);
  /* 6. signed out, bob signed in */
  await q("userLogout()"); await q("IN('bob','b1')"); await wait(1000);
  const bob = await q("JSON.stringify({proj:HOME&&HOME.Project!=null,who:uname()})");
  ok('6. signed out, another account signed in: none of it in that account\'s tree', /"proj":false/.test(bob), bob);
  ok('no page errors', errs.length == 0, errs);
  await b.close(); srv.close();
  const n = R.filter(x => x).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
