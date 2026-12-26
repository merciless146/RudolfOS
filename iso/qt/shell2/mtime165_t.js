// 1.6.5 (docs/plan-1.6.5.md Part 18, item 4b; docs/plan-1.6.4.md, track A2 items 19 and 18): true dates, and a small file drawn as a file.
// "Modified" was when the page first saw a file (core25.js metaScan, Date.now()), a folder had none, and a small file of the home kept as a
// reference until opened was drawn as 💽 "… · on the disk". For an account whose files are on the disk the disk's own date is used
// (desktop/mtime165.js: a file's version is "seconds.nanoseconds-size" of its last change; a folder's "m" from the listing). A stand-in
// rudolfd with a disk in memory, answering home/* in rudolfd-home.inc's form (home_entry_json's "m" and home_ver's "v"). Checked here:
//   1 to 3. a file read at sign-in, a file of a folder read when opened (a reference) and a folder: the disk's date, not the sign-in's
//   4. File Explorer's details view writes those dates; 5. sorting by Modified follows them; 6. the search's "Modified" filter too
//   7. a change of the page's own: the moment of the change, then (written) the disk's date of that write
//   8. a file a Linux app changed and a folder it added to: their new dates after the re-read
//   9. a folder renamed keeps its date (as on the disk)
//   10, 11. a small reference drawn by its name and type; a file over 1.5 MB still 💽 "· on the disk"
//   12. 20,000 files of a folder of the home sorted by Modified: the time it takes (MTIME_WWW=<another iso/www> runs the same against
//       another build, for the numbers before), under 500 ms
//   13. nobody signed in (as Guest and an account in the browser's storage): metaScan's own dates, unchanged
//   14. no page errors
//   node mtime165_t.js [CHROME]   (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.MTIME_WWW || path.join(__dirname, '../../../iso/www');
const PORT = +process.env.MTIME165_PORT || 8697;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const DISK = new Map(), KEYS = new Map(), OPEN = new Set(), CALLS = [];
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
  if (a == 'home/delete') { [...m.keys()].forEach(k => { if (under(k, rel)) m.delete(k) }); return [200, {ok: true}] }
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
  const m = DISK.get('u-joe');
  put(m, 'Documents/OLD.TXT', 'old notes', T('2020-03-04T10:00:00Z'));
  put(m, 'Documents/MID.TXT', 'middle notes', T('2021-01-15T08:30:00Z'));
  put(m, 'Documents/NEW.TXT', 'new notes', T('2022-07-01T12:00:00Z'));
  put(m, 'Documents/Sub/in.txt', 'in a sub-folder', T('2019-06-06T00:00:00Z')); m.get('Documents/Sub').mt = T('2019-05-05T09:00:00Z');
  put(m, 'Projects/a-small-file.txt', 'a small file of a folder read when opened', T('2017-01-01T00:00:00Z'));
  put(m, 'Projects/big.bin', Buffer.alloc(2 * 1048576, 1), T('2018-08-08T00:00:00Z'));
  put(m, 'Projects/LinuxDir/keep.txt', 'k', T('2018-01-01T00:00:00Z')); m.get('Projects/LinuxDir').mt = T('2018-01-02T00:00:00Z');
  m.get('Projects').mt = T('2018-02-02T02:00:00Z');
  const N = 20000; for (let i = 0; i < N; i++) put(m, 'Many/F' + String(i).padStart(5, '0') + '.txt', 'x' + i, T('2010-01-01T00:00:00Z') + ((i * 7919) % N) * 60000);
  m.get('Many').mt = T('2015-05-05T00:00:00Z');
  const signT = Date.now(); await wait(50);
  await q("IN('joe','j1')"); await q('SETTLE()');
  // the page saw every file just now: the dates must be the disk's, not this sign-in's
  const d1 = await q("JSON.stringify([MOD(D('DOCUMENTS','OLD.TXT')),MOD(D('DOCUMENTS','NEW.TXT')),typeof node(D('DOCUMENTS','OLD.TXT'))=='string'&&!isDlRef(node(D('DOCUMENTS','OLD.TXT')))])");
  ok('1. a file read at sign-in: Modified is the disk\'s (2020-03-04 10:00), not the moment the page first saw it', d1 == JSON.stringify(['2020-03-04T10:00:00.000Z', '2022-07-01T12:00:00.000Z', true]), {d1, signT});
  const d3 = await q("JSON.stringify([MOD(D('DOCUMENTS','Sub')),MOD(D('Projects')),MOD(D('Many'))])");
  ok('3. a folder: the disk\'s Modified, where it had none', d3 == JSON.stringify(['2019-05-05T09:00:00.000Z', '2018-02-02T02:00:00.000Z', '2015-05-05T00:00:00.000Z']), d3);
  // File Explorer opens Projects (read when opened: its small file comes as a reference)
  await q(`(async()=>{window.MX=explorer(D('Projects'));await new Promise(r=>setTimeout(r,600));const pn=MX.__ph.tabs()[0].panes[0];pn.view='list';MX.__ph.draw();for(let i=0;i<40&&hdUnread(node(D('Projects')));i++)await new Promise(r=>setTimeout(r,100));MX.__ph.draw();await new Promise(r=>setTimeout(r,300));return 1})()`);
  const d2 = await q("JSON.stringify([isDlRef(node(D('Projects','a-small-file.txt'))),MOD(D('Projects','a-small-file.txt')),MOD(D('Projects','LinuxDir')),MOD(D('Projects','big.bin'))])");
  ok('2. a small file of a folder read when it is opened (a reference until opened): the disk\'s Modified; its sub-folder\'s too', d2 == JSON.stringify([true, '2017-01-01T00:00:00.000Z', '2018-01-02T00:00:00.000Z', '2018-08-08T00:00:00.000Z']), d2);
  const rowOf = n => q(`(()=>{const r=[...MX.body.querySelectorAll('.xc [data-k]')].find(e=>e.dataset.n==${JSON.stringify(n)});if(!r)return null;return [...r.children].map(c=>c.textContent.trim())})()`);
  const ra = await rowOf('a-small-file.txt'), rb = await rowOf('big.bin'), rl = await rowOf('LinuxDir');
  const dt = s => new Date(T(s)).toLocaleDateString('en-US', {timeZone: 'UTC'});
  ok('4. File Explorer\'s details view: Modified of a file and a folder as on the disk', ra && rl && ra[1] == dt('2017-01-01T00:00:00Z') && rl[1] == dt('2018-01-02T00:00:00Z'), {ra, rl});
  ok('10. a small file kept as a reference until opened: drawn by its name and type, as a file read (not 💽 "… · on the disk")', ra && !/on the disk/.test(ra.join('|')) && !ra.join('').includes('💽') && /Text|TXT/i.test(ra[2]), ra);
  ok('11. ...a file over 1.5 MB, which opens read-only: still 💽 "· on the disk"', rb && /on the disk/.test(rb[2]) && rb.join('').includes('💽'), rb);
  // 5. sorting by Modified
  const ord = await q(`(async()=>{const pn=MX.__ph.tabs()[0].panes[0];pn.path=D('DOCUMENTS');MX.__ph.draw();await new Promise(r=>setTimeout(r,100));pn.sk='date';pn.sd=1;MX.__ph.draw();await new Promise(r=>setTimeout(r,300));
    return JSON.stringify([...MX.body.querySelectorAll('.xc [data-k]')].map(e=>e.dataset.n).filter(n=>/^(OLD|MID|NEW)\\.TXT$/.test(n)))})()`);
  ok('5. sorted by Modified: the disk\'s order (OLD 2020, MID 2021, NEW 2022), not the order the page saw them in', ord == JSON.stringify(['OLD.TXT', 'MID.TXT', 'NEW.TXT']), ord);
  // 6. the search's Modified filter ("this year"): none of these is from this year, so none is found; a file written now is
  await q(`(async()=>{HOME.DOCUMENTS['NOTE TODAY.TXT']='notes written today';fsSave();await SETTLE();return 1})()`);
  const srch = await q(`(async()=>{const pn=MX.__ph.tabs()[0].panes[0];pn.path=D('DOCUMENTS');pn.filt='notes';pn.deep=true;pn.dmod='year';pn.ds=null;MX.__ph.draw();
    for(let i=0;i<60&&!(pn.ds&&pn.ds.st=='done');i++)await new Promise(r=>setTimeout(r,100));const n=pn.ds?pn.ds.rows.map(r=>r.n).sort():[];pn.filt='';pn.deep=false;pn.dmod='';pn.ds=null;MX.__ph.draw();return JSON.stringify(n)})()`);
  ok('6. the search\'s "Modified: this year" filter follows the disk\'s dates: the file written today alone, not OLD, MID or NEW', srch == JSON.stringify(['NOTE TODAY.TXT']), srch);
  // 7. a change of the page's own: the moment of the change; once written, the disk's date of that write
  const t7 = Date.now();
  await q(`(()=>{HOME.DOCUMENTS['OLD.TXT']='old notes, changed';metaScan();fsSave();return 1})()`);
  const before = await q("fileMeta(D('DOCUMENTS','OLD.TXT')).m");
  await q('SETTLE()'); await wait(300);
  const after = await q("fileMeta(D('DOCUMENTS','OLD.TXT')).m"), dk = m.get('Documents/OLD.TXT');
  ok('7. a change of the page\'s own: dated when it was made, then by the disk\'s date of the write', before >= t7 - 5 && before <= Date.now() && dk && dk.b.toString() == 'old notes, changed' && after == dk.mt, {before, after, disk: dk && dk.mt, t7});
  // 8. a Linux app changes a file and adds one to a folder: the re-read brings their dates
  m.get('Documents/MID.TXT').b = Buffer.from('changed by a Linux app'); m.get('Documents/MID.TXT').mt = T('2023-03-03T03:03:00Z');
  put(m, 'Documents/Sub/added.txt', 'a Linux app\'s', T('2023-04-04T04:04:00Z')); m.get('Documents/Sub').mt = T('2023-04-04T04:04:00Z');
  await q('hdRefresh({})'); await wait(300);
  const d8 = await q("JSON.stringify([MOD(D('DOCUMENTS','MID.TXT')),node(D('DOCUMENTS','MID.TXT')),MOD(D('DOCUMENTS','Sub'))])");
  ok('8. a file a Linux app changed and a folder it added to: their new dates on the disk after the re-read', d8 == JSON.stringify(['2023-03-03T03:03:00.000Z', 'changed by a Linux app', '2023-04-04T04:04:00.000Z']), d8);
  // 9. a folder renamed: its date stays (rename(2) keeps it)
  await q(`(async()=>{const d=HOME.DOCUMENTS;d['Sub2']=d['Sub'];delete d['Sub'];fsSave();await SETTLE();return 1})()`);
  const d9 = await q("MOD(D('DOCUMENTS','Sub2'))");
  ok('9. a folder renamed keeps its date', d9 == '2023-04-04T04:04:00.000Z' && m.has('Documents/Sub2/added.txt'), {d9, disk: m.has('Documents/Sub2/added.txt')});
  // 12. 20,000 files sorted by Modified
  const big = await q(`(async()=>{const pn=MX.__ph.tabs()[0].panes[0];pn.path=D('Many');pn.sk='name';pn.sd=1;MX.__ph.draw();
    for(let i=0;i<100&&hdUnread(node(D('Many')));i++)await new Promise(r=>setTimeout(r,100));MX.__ph.draw();await new Promise(r=>setTimeout(r,300));
    const n=Object.keys(node(D('Many'))).length;const fr=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
    let t0=performance.now();pn.sk='name';pn.sd=-1;MX.__ph.draw();await fr();const tn=performance.now()-t0;
    t0=performance.now();pn.sk='date';pn.sd=1;MX.__ph.draw();await fr();const td=performance.now()-t0;
    const first=[...MX.body.querySelectorAll('.xc [data-k]')].slice(0,2).map(e=>e.dataset.n);
    t0=performance.now();pn.sd=-1;MX.__ph.draw();await fr();const td2=performance.now()-t0;
    const last=[...MX.body.querySelectorAll('.xc [data-k]')].slice(0,1).map(e=>e.dataset.n);
    return JSON.stringify({n,name:Math.round(tn),date:Math.round(td),dateBack:Math.round(td2),first,last})})()`);
  let NI = 0; for (let i = 0; i < N; i++) if ((i * 7919) % N == N - 1) NI = i; const NEWEST = 'F' + String(NI).padStart(5, '0') + '.txt';
  const bg = JSON.parse(big); console.log('  (20,000 files of the home: sorted by name ' + bg.name + ' ms, by Modified ' + bg.date + ' ms, the other way ' + bg.dateBack + ' ms)');
  ok('12. 20,000 files of the home sorted by Modified: the oldest on the disk first, under 500 ms', bg.n == N && bg.first[0] == 'F00000.txt' && bg.last[0] == NEWEST && bg.date < 500 && bg.dateBack < 500, bg);
  // 13. nobody signed in: metaScan's dates as they were
  await q("wins.slice().forEach(w=>w.close(true))"); await q('OUT()');
  const d13 = await q("JSON.stringify([fileMeta(['C:','NOBODY.TXT'])===META['/C:/NOBODY.TXT'],!!(fileMeta(['C:','NOBODY.TXT'])||{}).m])");
  ok('13. nobody signed in (Guest, an account in the browser\'s storage): a file of C: keeps metaScan\'s own date, the same record', d13 == '[true,true]', d13);
  ok('14. no page errors', !errs.length, errs);
  await b.close(); srv.close();
  const pass = R.filter(Boolean).length; console.log(`${pass}/${R.length} passed`); process.exit(pass == R.length ? 0 : 1)
})().catch(e => { console.error(e); process.exit(1) });
