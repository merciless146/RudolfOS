// 1.6.5 (the review of #1578; docs/plan-1.6.5.md Part 18, item 7): a folder of the home that was opened, then renamed, moved, merged by a move or
// put in the Trash, keeps what File Explorer does not show (names with a dot: .git, .env; links). The page made such a folder anew from what it
// knows and took the old one away; now the folder is found by its object and renamed on the disk, whole (desktop/home56.js hdAt, 'mv').
// A stand-in rudolfd with a disk in memory, as mtime165_t.js. Checked: each way, each with a change in the same save, a refused rename, the
// Trash and back (also after signing in again), and random changes: after each save the page and the disk are the same and no hidden file is gone.
//   node hidkeep165_t.js [CHROME]   (build iso/www first; HK_ROUNDS, HK_SEED: the random changes)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.HIDKEEP_WWW || path.join(__dirname, '../../../iso/www');
const PORT = +process.env.HIDKEEP165_PORT || 8698;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const DISK = new Map(), KEYS = new Map(), OPEN = new Set(), CALLS = [], FAIL = {n: 0};
const T = s => Date.parse(s);
// rudolfd-home.inc home_ver: "%lld.%09ld-%lld" of st_mtim and st_size; home_entry_json's "m": mtime in ms (0 size for a folder)
const ver = (mt, size) => Math.floor(mt / 1000) + '.' + String((mt % 1000) * 1e6 + 123).padStart(9, '0') + '-' + size;
const mk = a => { if (!DISK.has(a)) { const m = new Map(), t = T('2016-01-01T00:00:00Z'); ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', '.Trash', '.rudolf'].forEach(x => m.set(x, {d: 1, mt: t})); DISK.set(a, m) } return DISK.get(a) };
const parents = (m, rel, mt) => { const p = rel.split('/'); for (let i = 1; i < p.length; i++) { const k = p.slice(0, i).join('/'); if (!m.has(k)) m.set(k, {d: 1, mt}); else if (i == p.length - 1 && mt) m.get(k).mt = mt } };
const put = (m, rel, b, mt) => { parents(m, rel, 0); m.set(rel, {b: Buffer.from(b), mt}) };
const under = (k, rel) => k == rel || k.startsWith(rel + '/');
const ent = (k, x) => x.d ? {p: k, d: 1, s: 0, m: x.mt, v: ver(x.mt, 0)} : {p: k, d: 0, s: x.b.length, m: x.mt, v: ver(x.mt, x.b.length)};
function api(method, a, q, body) { const p = new URLSearchParams(q || ''); CALLS.push(method + ' ' + a + '?' + (q || ''));
  const acct = p.get('acct'), m = acct && DISK.get(acct);
  if (a == 'home') return [200, {ok: true, supported: true, accounts: [...DISK.keys()].map(id => ({id, unlocked: OPEN.has(id)})), session: ''}];
  if (a == 'home/unlock') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; const k = body.toString(); if (!/^[0-9a-f]{128}$/.test(k)) return [400, {ok: false, error: 'bad key'}];
    if (KEYS.has(acct) && KEYS.get(acct) != k) return [403, {ok: false, error: 'wrong key'}]; const made = !DISK.has(acct); KEYS.set(acct, k); mk(acct); OPEN.add(acct); return [200, {ok: true, message: made ? 'made' : 'unlocked'}] }
  if (a == 'home/lock') { OPEN.delete(acct); return [200, {ok: true}] }
  if (a == 'dl/incoming' || a == 'dl/quarantine' || a == 'dl/home') return [200, {ok: true, items: []}];
  if (!a.startsWith('home/')) return [200, {ok: true}];
  if (!OPEN.has(acct)) return [423, {ok: false, error: 'the account\'s folder is locked'}];
  const rel = p.get('path') || '', nodot = p.get('nodot') == '1';
  if (a == 'home/tree' || a == 'home/list') { const items = [...m].filter(([k]) => !rel || k.startsWith(rel + '/')).filter(([k]) => a == 'home/tree' || !k.slice(rel ? rel.length + 1 : 0).includes('/'))
      .filter(([k]) => !nodot || !k.split('/').some(x => x.startsWith('.')));
    return [200, {ok: true, items: items.map(([k, x]) => ent(k, x)), more: false, total: items.length}] }
  if (a == 'home/read') { const x = m.get(rel); return x && !x.d ? [200, x.b] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/stat') { const x = m.get(rel); return x ? [200, {ok: true, item: ent(rel, x)}] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/link') return m.has(rel) ? [200, {ok: true, url: '/dlf/00'}] : [404, {ok: false, error: 'not found'}];
  if (method != 'POST') return [400, {ok: false, error: 'use POST'}];
  const now = Date.now();
  if (a == 'home/write') { const x = m.get(rel), base = p.get('base');
    if (base == 'new' && x) return [409, {ok: false, conflict: true, error: 'a file with that name already exists', v: ent(rel, x).v}];
    if (base && base != 'new' && x && ent(rel, x).v != base) return [409, {ok: false, conflict: true, error: 'the file was changed meanwhile', v: ent(rel, x).v}];
    parents(m, rel, x ? 0 : now); m.set(rel, {b: Buffer.from(body), mt: now}); return [200, {ok: true, v: ent(rel, m.get(rel)).v}] }
  if (a == 'home/mkdir') { parents(m, rel + '/x', now); m.set(rel, {d: 1, mt: now}); return [200, {ok: true}] }
  if (a == 'home/delete') { const rc = p.get('recover'); [...m.keys()].forEach(k => { if (under(k, rel)) { const x = m.get(k); m.delete(k); if (rc) m.set('.Recovered/1/' + k, x) } }); return [200, {ok: true}] }
  if (a == 'home/rename' && FAIL.n > 0) { FAIL.n--; return [500, {ok: false, error: 'the disk said no'}] }
  if (a == 'home/rename' || a == 'home/copy') { const f = p.get('from'), t = p.get('to'); if (!m.has(f)) return [404, {ok: false, error: 'not found'}];
    if (m.has(t) && p.get('replace') != '1') return [409, {ok: false, error: 'something with that name is already there'}];
    [...m.keys()].forEach(k => { if (under(k, t)) m.delete(k) }); parents(m, t, now);
    for (const [k, x] of [...m]) if (under(k, f)) { m.set(t + k.slice(f.length), a == 'home/copy' ? Object.assign({}, x, {mt: now}) : x); if (a == 'home/rename') m.delete(k) }   /* (a rename keeps each entry's mtime, as rename(2)) */
    return [200, {ok: true}] }
  return [404, {ok: false, error: 'unknown'}] }
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const ch = [];
  q.on('data', c => ch.push(c)); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
    if (u.startsWith('/api/')) { const [st, b] = api(q.method, u.slice(5), qs, Buffer.concat(ch));
      if (Buffer.isBuffer(b)) { s.writeHead(st, {'content-type': 'application/octet-stream'}); return s.end(b) }
      s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(b)) }
    const f = path.join(WWW, path.normalize(u)); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200); return s.end(fs.readFileSync(f)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1280, height: 800}, timezoneId: 'UTC', locale: 'en-US'}); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  const q = s => p.evaluate(s);
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof fileMeta == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db && FSLOADED, null, {timeout: 30000});
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;
    window.IN=async(n,pw)=>{const a=ACCTS.find(x=>x.n==n);if(USER)userLogout();USER=a;await userLogin(a,pw);for(let i=0;i<80&&!(hdOn()&&!(typeof CF=='object'&&CF.moving));i++)await new Promise(r=>setTimeout(r,250));await new Promise(r=>setTimeout(r,1500));return hdOn()};
    window.OUT=async()=>{if(USER){userLogout();USER=null}await new Promise(r=>setTimeout(r,200));await HD.chain;return 1};
    window.SETTLE=async()=>{fsFlush();await new Promise(r=>setTimeout(r,150));await HD.chain;await new Promise(r=>setTimeout(r,50));await HD.chain};
    window.MOD=p=>{const m=fileMeta(p);return m&&m.m?new Date(m.m).toISOString():null};
    window.D=(...a)=>homePath().concat(a);
    ACCTS.length=0;ACCTS.push({n:'joe',h:await pwMake('j1'),r:'admin',id:'u-joe'});saveUser();
    fs['C:']['NOBODY.TXT']='a file of C: itself';fsSave();fsFlush();metaScan();return 1})()`);
  // the first sign-in makes the home on the disk; then the disk is given files of known dates, and the next sign-in reads them
  ok('0. the account\'s files are on the disk', await q("IN('joe','j1')"), await q('JSON.stringify({u:!!USER,disk:USER&&USER.disk,acct:HD.acct})'));
  await q('SETTLE()'); await q('OUT()');
  const m = DISK.get('u-joe'), t = T('2020-01-01T00:00:00Z'), has = (...l) => l.every(k => m.has(k)), none = (...l) => l.every(k => !m.has(k)), txt = k => m.has(k) ? m.get(k).b.toString() : null;
  const mkp = n => { put(m, n + '/main.txt', 'code ' + n, t); put(m, n + '/sub/a.txt', 'a ' + n, t); put(m, n + '/.git/config', '[core]', t); put(m, n + '/.env', 'S=' + n, t); put(m, n + '/sub/.hid', 'h ' + n, t) };
  const all = (n, l) => ['main.txt', 'sub/a.txt', '.git/config', '.env', 'sub/.hid'].every(f => has(n + '/' + f)) && !(l && [...m.keys()].some(k => under(k, l)));
  const NM = ['Ren', 'Mov', 'In/Mer', 'Two', 'Del', 'Tra', 'Tra2', 'Emp', 'Sub', 'Swap', 'Fail', 'Cas', 'Nest']; NM.forEach(mkp); put(m, 'Dst/x.txt', 'x', t); put(m, 'Dst2/Mer/other.txt', 'o', t); put(m, 'In2/Cln/c.txt', 'c', t); put(m, 'In2/Cln/d/e.txt', 'e', t); put(m, 'Dst2/Cln/o.txt', 'o', t); put(m, 'Dst2/Cln/d/o.txt', 'o', t);
  for (const n of ['Un/k']) mkp(n);
  const openAll = () => q(`(async()=>{for(const n of ${JSON.stringify([...NM, 'Dst', 'Dst2', 'In', 'In2', 'In2/Cln', 'Dst2/Mer', 'Dst2/Cln', 'Un'])}){const p=n.split('/');for(let i=1;i<=p.length;i++)await hdOpen(D(...p.slice(0,i)));if(isDir(node(D(...p,'sub'))))await hdOpen(D(...p,'sub'))}return 1})()`);
  await q("IN('joe','j1')"); await q('SETTLE()'); await openAll();
  const go = async js => { CALLS.length = 0; await q(`(()=>{const H=node(D()),mv=(a,b)=>{const A=a.split('/'),B=b.split('/'),s=node(D(...A.slice(0,-1))),d=node(D(...B.slice(0,-1)));d[B.at(-1)]=s[A.at(-1)];delete s[A.at(-1)]};${js};fsSave();return 1})()`); await q('SETTLE()') };
  const calls = () => CALLS.filter(c => /^POST home\/(delete|rename|write|copy|mkdir)/.test(c) && !/\.cfold|Drive%20C/.test(c)).join(' ; ');
  await go("mv('Ren','Ren2')"); ok('1. an opened folder renamed: its hidden files with it, in one rename on the disk', all('Ren2', 'Ren') && calls() == 'POST home/rename?acct=u-joe&from=Ren&to=Ren2', calls());
  await go("mv('Mov','Dst/Mov')"); ok('2. moved into another folder: the same', all('Dst/Mov', 'Mov') && !/delete|write|copy/.test(calls()), calls());
  await go("node(D('Ren2'))['main.txt']='changed'"); ok('3. a file of the renamed folder changed afterwards is written in its new place, once', txt('Ren2/main.txt') == 'changed' && ![...m.keys()].some(k => /desktop copy/.test(k)) && !has('Ren'), calls());
  await go("mv('Two','New/Two2'.replace('New/',''));node(D('Two2'))['main.txt']='new text';node(D('Two2'))['extra.txt']='x'"); ok('4. renamed, and a file in it changed and one made, in the same save', all('Two2', 'Two') && txt('Two2/main.txt') == 'new text' && has('Two2/extra.txt'), calls());
  await go("mv('Del','Del2');delete node(D('Del2'))['main.txt'];delete node(D('Del2'))['sub']"); ok('5. renamed, and a file and a folder taken out of it in the same save: they are gone, the rest is there', has('Del2/.env', 'Del2/.git/config') && none('Del2/main.txt', 'Del2/sub', 'Del'), calls());
  await go("H['Mk']={};H['Mk']['in']={};mv('Sub','Mk/in/Sub')"); ok('6. moved into folders made in the same save', all('Mk/in/Sub', 'Sub'), calls());
  await go("mv('Swap','Swap2');H['Swap']={'fresh.txt':'f'}"); ok('7. another folder made with its old name in the same save: no hidden file is gone', has('Swap/fresh.txt', 'Swap2/main.txt', 'Swap2/sub/a.txt') && [...m.keys()].filter(k => /Swap2?\/.*\.env$/.test(k)).length == 1, [...m.keys()].filter(k => /Swap/.test(k)));
  await go("mv('Cas','cas')"); ok('8. the same name in other letters', all('cas', 'Cas'), calls());
  await go("mv('Nest','Nest2');mv('Nest2/sub','Nest2/sub2')"); ok('9. renamed, and a folder in it renamed too, in the same save: its own hidden file is there', has('Nest2/.env', 'Nest2/main.txt', 'Nest2/sub2/a.txt', 'Nest2/sub2/.hid') && none('Nest', 'Nest2/sub'), [...m.keys()].filter(k => /Nest/.test(k)));
  await go("mv('Un/k','Un/k2');mv('Un','Un2')"); ok('10. a folder not opened in a renamed one', all('Un2/k2', 'Un'), [...m.keys()].filter(k => /Un/.test(k)));
  FAIL.n = 1; await go("mv('Fail','Fail2')"); await q('SETTLE()'); await go("H['z.txt']='z'"); const F = [...m.keys()].filter(k => /^(\.Recovered\/\d+\/)?Fail2?\//.test(k));
  ok('11. the disk refuses the rename: nothing is gone, and the next save has the folder in its new place', has('Fail2/main.txt', 'Fail2/sub/a.txt') && F.some(k => /\.env$/.test(k)) && F.some(k => /\.hid$/.test(k)), F);
  mkp('Old1'); mkp('Old2'); await q('(()=>{HD.poll=0;return hdRefresh()})()'); await q("(async()=>{for(const n of ['Old1','Old2']){await hdOpen(D(n));await hdOpen(D(n,'sub'))}return 1})()");
  await go("trashPut([D('Old1')]);mv('Old2','Old1')"); ok('11b. one put in the Trash and another given its name, in the same save: the new one whole, the old one whole in .Trash', all('Old1', 'Old2') && txt('Old1/main.txt') == 'code Old2' && [...m].some(([k, x]) => /^\.Trash\/[^/]+\/Old1\/\.env$/.test(k) && x.b.toString() == 'S=Old1'), [...m.keys()].filter(k => /Old/.test(k)));
  await go("mv('Old1/sub','Up');mv('Old1','Up/In')"); ok('11c. a folder taken out of another and that one put into it, in the same save', has('Up/a.txt', 'Up/.hid', 'Up/In/.env', 'Up/In/main.txt') && none('Old1'), [...m.keys()].filter(k => /Old1|Up/.test(k)));
  // a merge by a move (xsame165.js)
  const merge = async a => { const r = await q(`(async()=>{const p=rpXfer([D(...${JSON.stringify(a)})],D('Dst2'),'cut',{say:x=>{window.SAID=x}});for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,100));const b=[...document.querySelectorAll('.rpq .rpr')].pop();if(b){b.click();break}}await p;return window.SAID})()`); await q('SETTLE()'); return r };
  if (await q("typeof rpXfer=='function'")) {   // (1.6.5's: 1.6.4, which this is the repair of, merges no folders)
  let s = await merge(['In', 'Mer']); ok('12. merged by a move: the hidden files stay in the old folder, and it is said', has('Dst2/Mer/main.txt', 'Dst2/Mer/other.txt', 'In/Mer/.env', 'In/Mer/.git/config') && /Hidden files were not moved.*Mer/.test(s), s);
  s = await merge(['In2', 'Cln']); ok('13. with nothing hidden in it: the old folder is gone, as before, one inside it too', has('Dst2/Cln/c.txt', 'Dst2/Cln/d/e.txt', 'Dst2/Cln/o.txt') && none('In2/Cln', 'In2/Cln/d') && !/Hidden/.test(s), s);
  }
  // the Trash
  const tr = async n => { await q(`(()=>{trashPut([D(${n.split('/').map(x => JSON.stringify(x)).join(',')})]);return 1})()`); await q('SETTLE()') }, rest = async n => { await q(`(()=>{trRestore(TR.findIndex(e=>e.n=='${n}'));return 1})()`); await q('SETTLE()') };
  const inTr = n => [...m.keys()].filter(k => k.startsWith('.Trash/') && k.split('/')[2] == n);
  await tr('Tra'); ok('14. put in the Trash: the whole folder is in .Trash, its hidden files too', none('Tra') && inTr('Tra').some(k => /\.env$/.test(k)) && inTr('Tra').some(k => /\.git\/config$/.test(k)), inTr('Tra'));
  await wait(3600); await q('SETTLE()'); ok('15. the clean-up leaves it there while the Trash holds it', inTr('Tra').some(k => /\.env$/.test(k)));
  await rest('Tra'); ok('16. put back: whole', all('Tra') && !inTr('Tra').length && txt('Tra/main.txt') == 'code Tra', [...m.keys()].filter(k => /Tra/.test(k)));
  await tr('Tra'); await tr('Tra2'); await tr('Emp'); await q('OUT()'); await wait(300); await q("IN('joe','j1')"); await q('SETTLE()'); await rest('Tra'); ok('17. put back after signing out and in: whole', all('Tra'), [...m.keys()].filter(k => /Tra\//.test(k)));
  await q("(()=>{const h=node(D());const i=TR.findIndex(e=>e.n=='Tra2');trRestore(i);h['Tra9']=h['Tra2'];delete h['Tra2'];h['Tra9']['main.txt']='edited';fsSave();return 1})()"); await q('SETTLE()'); ok('18. put back, renamed and a file in it changed at once: whole, with the change', all('Tra9', 'Tra2') && txt('Tra9/main.txt') == 'edited', [...m.keys()].filter(k => /Tra[29]/.test(k)));
  await q("(()=>{TR.length=0;trSave();return 1})()"); await wait(3600); await q('SETTLE()'); ok('19. the Trash emptied: nothing of it is left in .Trash', !inTr('Emp').length && none('Emp'), inTr('Emp'));
  await wait(300); await q('SETTLE()'); await q('(()=>{HD.poll=0;return hdRefresh()})()'); await q('SETTLE()'); ok('20. the page read again from the disk: nothing comes back, nothing goes', await q("['Ren2','Two2','Tra','Tra9','cas'].every(n=>isDir(node(D(n))))&&!['Ren','Two','Mov','Tra2','Emp','Del'].some(n=>node(D(n)))"));
  // random changes: after each save the disk (without names with a dot) and the page are the same, and every hidden file is somewhere outside .Recovered
  let seed = +process.env.HK_SEED || (Date.now() % 1e9); const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n }, S0 = seed, ROUNDS = +process.env.HK_ROUNDS || 150;
  [...m.keys()].filter(k => !/^\.|^(Desktop|Documents|Downloads|Music|Pictures|Videos)(\/|$)/.test(k)).forEach(k => m.delete(k)); await q('OUT()'); await q('(()=>{TR.length=0;return 1})()');
  for (let i = 0; i < 6; i++) { put(m, `R${i}/f.txt`, 'f' + i, t); put(m, `R${i}/s/g.txt`, 'g' + i, t); put(m, `R${i}/.h${i}`, 'x', t); put(m, `R${i}/s/.k${i}`, 'x', t) }
  await q("IN('joe','j1')"); await q('SETTLE()'); await q("(()=>{TR.length=0;trSave();return 1})()");
  let bad = null, did = [];
  for (let n = 0; n < ROUNDS && !bad; n++) {
    const dirs = [...m].filter(([k, x]) => x.d && /^(R|N)\d/.test(k) && !k.split('/').some(x => x[0] == '.')).map(([k]) => k), pick = () => dirs[rnd(dirs.length)], a = pick(), b2 = pick(), op = rnd(8), nm = 'N' + n; if (!a) break;
    let js = ''; if (op < 2) js = `mv(${JSON.stringify(a)},${JSON.stringify([...a.split('/').slice(0, -1), nm].join('/'))})`; else if (op < 4 && b2 != a && !b2.startsWith(a + '/')) js = `mv(${JSON.stringify(a)},${JSON.stringify(b2 + '/' + nm)})`; else if (op == 4) js = `node(D(...${JSON.stringify(a.split('/'))}))['w${n}.txt']='w'`;
    else if (op == 5) js = `trashPut([D(...${JSON.stringify(a.split('/'))})])`; else if (op == 6) js = 'if(TR.length)trRestore(TR.length-1)'; else js = `mv(${JSON.stringify(a)},${JSON.stringify([...a.split('/').slice(0, -1), nm].join('/'))});node(D(...${JSON.stringify([...a.split('/').slice(0, -1), nm])}))['w${n}.txt']='w'`;
    did.push(js); if (rnd(2)) await q(`(async()=>{for(const p of ${JSON.stringify([a, b2])}){const s=p.split('/');for(let i=1;i<=s.length;i++)await hdOpen(D(...s.slice(0,i)))}return 1})()`);
    await go(js); if (rnd(6) == 0) { await q('(()=>{HD.poll=0;return hdRefresh()})()'); await q('SETTLE()') }
    if (rnd(25) == 0) { await q('OUT()'); await q("IN('joe','j1')"); await q('SETTLE()'); did.push('signed in again') }
    const lost = []; for (let i = 0; i < 6; i++) for (const h of ['.h' + i, '.k' + i]) if (![...m.keys()].some(k => !k.startsWith('.Recovered') && k.endsWith('/' + h))) lost.push(h);
    const pg = new Set(await q("(()=>{const out=[];const w=(o,p)=>{for(const k in o){const r=p?p+'/'+k:k;out.push(r+(isDir(o[k])?'/':''));if(isDir(o[k])&&!hdUnread(o[k]))w(o[k],r);if(isDir(o[k])&&hdUnread(o[k]))out.push('?'+r)}};const h=node(D());for(const k in h)if(/^(R|N)\\d/.test(k)){out.push(k+'/');if(hdUnread(h[k]))out.push('?'+k);else w(h[k],k)}return out})()"));
    const un = [...pg].filter(x => x[0] == '?').map(x => x.slice(1)), dk = [...m].filter(([k]) => /^(R|N)\d/.test(k) && !k.split('/').some(x => x[0] == '.') && !un.some(u => k.startsWith(u + '/'))).map(([k, x]) => k + (x.d ? '/' : ''));
    const d1 = dk.filter(k => !pg.has(k)), d2 = [...pg].filter(k => k[0] != '?' && !m.has(k.replace(/\/$/, '')));
    if (lost.length || d1.length || d2.length) bad = {n, lost, diskOnly: d1, pageOnly: d2, did: did.slice(-4), calls: calls()} }
  ok(`21. ${ROUNDS} random changes (seed ${S0}): the page and the disk the same after each, no hidden file gone`, !bad, bad);
  ok('22. no page errors', !errs.length, errs);
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); await b.close(); srv.close(); process.exit(R.every(x => x) ? 0 : 1)
})();
