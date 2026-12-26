// 1.6.4, track A2 item 15 (docs/plan-1.6.4.md, "Archive Manager and File Explorer: fixes and refinements"; the owner, 2026-12-22: "For
// item 15, yes, it should keep the case"): a file of the account's home on the disk renamed or made in File Explorer was written in
// capitals (startRename upper-cased; NEW FOLDER), so package.json renamed to package2.json was PACKAGE2.JSON to every Linux app. Now a
// name in the account's home on the disk keeps the case typed: renaming (File Explorer's and the desktop's), New folder, New file, the
// batch rename, the names out of an archive (Extract here and Archive Manager's Extract), a copy's free name, Compress's, uploads;
// and a name differing from another only in case is a name of its own, as on the disk. C: elsewhere and an account kept in the
// browser's storage keep C:'s capitals. Driven as a person would: the buttons, the context menu, F2, the rename fields.
//   A. an account kept in the browser's storage (the page alone): capitals as before
//   B. an account whose home is on the disk: a stand-in rudolfd with a disk in memory (xundo164_t.js's, answering home/* as
//      rudolfd-home.inc does): the names written to the disk exactly as typed
//   node xcase164_t.js [CHROME]   (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));

// a small ZIP (stored, no compression): two files and a folder
function crc32(b) { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)) } return ~c >>> 0 }
function zip(files) { const loc = [], cen = []; let off = 0;
  for (const [n, s] of Object.entries(files)) { const nb = Buffer.from(n), d = Buffer.from(s), c = crc32(d);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(c, 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(nb.length, 26);
    const e = Buffer.alloc(46); e.writeUInt32LE(0x02014b50, 0); e.writeUInt16LE(20, 4); e.writeUInt16LE(20, 6); e.writeUInt32LE(c, 16); e.writeUInt32LE(d.length, 20); e.writeUInt32LE(d.length, 24); e.writeUInt16LE(nb.length, 28); e.writeUInt32LE(off, 42);
    loc.push(h, nb, d); cen.push(e, nb); off += 30 + nb.length + d.length }
  const cd = Buffer.concat(cen), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(cen.length / 2, 8); end.writeUInt16LE(cen.length / 2, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...loc, cd, end]) }
const ZIP64 = zip({'one.txt': 'first', 'sub/two.txt': 'second', 'Readme.txt': 'mixed', 'README.TXT': 'upper'}).toString('base64');

// B's disk: acct → Map(rel → {d} | {b, v}); the calls made
const DISK = new Map(), KEYS = new Map(), OPEN = new Set(), CALLS = []; let VN = 1;
const ver = () => 'v' + (VN++);
const mk = a => { if (!DISK.has(a)) { const m = new Map(); ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', '.Trash', '.rudolf'].forEach(x => m.set(x, {d: 1})); DISK.set(a, m) } return DISK.get(a) };
const parents = (m, rel) => { const p = rel.split('/'); for (let i = 1; i < p.length; i++) { const k = p.slice(0, i).join('/'); if (!m.has(k)) m.set(k, {d: 1}) } };
function api(method, a, q, body) { const p = new URLSearchParams(q || ''); CALLS.push(method + ' ' + a + '?' + (q || ''));
  const acct = p.get('acct'), m = acct && DISK.get(acct), post = () => method == 'POST';
  if (a == 'home') return [200, {ok: true, supported: true, accounts: [...DISK.keys()].map(id => ({id, unlocked: OPEN.has(id)})), session: ''}];
  if (a == 'home/unlock') { if (!post()) return [400, {ok: false, error: 'use POST'}]; const k = body.toString(); if (!/^[0-9a-f]{128}$/.test(k)) return [400, {ok: false, error: 'bad key'}];
    if (KEYS.has(acct) && KEYS.get(acct) != k) return [403, {ok: false, error: 'that key does not open this account\'s folder'}]; KEYS.set(acct, k); mk(acct); OPEN.add(acct); return [200, {ok: true}] }
  if (a == 'home/lock') { if (!post()) return [400, {ok: false, error: 'use POST'}]; OPEN.delete(acct); return [200, {ok: true}] }
  if (a == 'dl/incoming' || a == 'dl/quarantine' || a == 'dl/home') return [200, {ok: true, items: []}];
  if (a == 'events/wait') return [200, {ok: true, events: ''}];
  if (!a.startsWith('home/')) return [200, {ok: true}];
  if (!OPEN.has(acct)) return [423, {ok: false, error: 'the account\'s folder is locked'}];
  const rel = p.get('path') || '';
  if (a == 'home/tree') return [200, {ok: true, items: [...m].filter(([k]) => !p.get('part') || p.get('part') == 'first').map(([k, x]) => x.d ? {p: k, d: 1, s: 0, m: 0, v: 'd'} : {p: k, d: 0, s: x.b.length, m: 0, v: x.v})}];
  if (a == 'home/read') { const x = m.get(rel); return x && !x.d ? [200, x.b] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/link') return m.has(rel) ? [200, {ok: true, url: '/dlf/' + Buffer.from(acct + ':' + rel).toString('hex').slice(0, 32).padEnd(32, '0')}] : [404, {ok: false, error: 'not found'}];
  if (a == 'home/write') { if (!post()) return [400, {ok: false, error: 'use POST'}]; const x = m.get(rel), base = p.get('base');
    if (base == 'new' && x) return [409, {ok: false, conflict: true, error: 'a file with that name already exists', v: x.v}];
    if (base && base != 'new' && x && x.v != base) return [409, {ok: false, conflict: true, error: 'the file was changed meanwhile', v: x.v}];
    parents(m, rel); const v = ver(); m.set(rel, {b: Buffer.from(body), v}); return [200, {ok: true, v}] }
  if (a == 'home/mkdir') { if (!post()) return [400, {ok: false, error: 'use POST'}]; parents(m, rel + '/x'); m.set(rel, {d: 1}); return [200, {ok: true}] }
  if (a == 'home/delete') { if (!post()) return [400, {ok: false, error: 'use POST'}]; [...m.keys()].forEach(k => { if (k == rel || k.startsWith(rel + '/')) m.delete(k) }); return [200, {ok: true}] }
  if (a == 'home/copy') { if (!post()) return [400, {ok: false, error: 'use POST'}]; const f = p.get('from'), t = p.get('to'); const x = m.get(f); if (!x) return [404, {ok: false, error: 'not found'}]; parents(m, t); m.set(t, {b: x.b, v: ver()}); return [200, {ok: true}] }
  if (a == 'home/rename') { if (!post()) return [400, {ok: false, error: 'use POST'}]; const f = p.get('from'), t = p.get('to'); if (!m.has(f)) return [404, {ok: false, error: 'not found'}];
    if (m.has(t) && !p.get('replace')) return [409, {ok: false, error: 'already exists'}]; parents(m, t);
    [...m.keys()].filter(k => k == f || k.startsWith(f + '/')).forEach(k => { const x = m.get(k); m.delete(k); m.set(t + k.slice(f.length), x) }); return [200, {ok: true}] }
  if (a == 'home/recovered') return [200, {ok: true, days: 7, items: []}];
  return [404, {ok: false, error: 'unknown'}] }
const PORT = 8695;
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const ch = [];
  q.on('data', c => ch.push(c)); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8')) }
    if (u == '/disk.html') { s.writeHead(200, {'content-type': 'text/html'});   /* B: the page as rudolfd serves it */
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
    if (u.startsWith('/api/')) { const [st, b] = api(q.method, u.slice(5), qs, Buffer.concat(ch));
      if (Buffer.isBuffer(b)) { s.writeHead(st, {'content-type': 'application/octet-stream'}); return s.end(b) }
      s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(b)) }
    const p = path.join(WWW, u.slice(1));
    if (!p.startsWith(WWW) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': /\.html$/.test(p) ? 'text/html' : /\.js$/.test(p) ? 'text/javascript' : /\.wasm$/.test(p) ? 'application/wasm' : 'application/octet-stream'}); s.end(fs.readFileSync(p)) }) }).listen(PORT, '127.0.0.1');

(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const errs = [];
  async function page(url) { const p = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage(); p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
    await p.goto('http://127.0.0.1:' + PORT + url); return p }
  // the window's helpers, in the page
  const HELP = `(()=>{window.uuX=()=>wins.find(w=>w.app=='explorer');window.uuXS=()=>uuX().body.querySelector('.stat').textContent;
    window.uuXK=n=>uuX().body.querySelector('[data-k="'+CSS.escape([...__dir,n].join('/'))+'"]');
    window.uuXKEY=(k,o)=>uuX().body.querySelector('.xc').dispatchEvent(new KeyboardEvent('keydown',Object.assign({key:k,bubbles:true,cancelable:true},o||{})));
    window.uuXUNDO=()=>{uuX().body.querySelector('.un').click()};
    window.uuXDLG=()=>{const d=uuX().body.querySelector('.dlg');return d?d.textContent:null};
    window.uuXBTN=t=>{const d=uuX().body.querySelector('.dlg');const b=d&&[...d.querySelectorAll('button')].find(x=>x.textContent==t);if(!b)return false;b.click();return true};
    window.uuXSEL=(...ns)=>{ns.forEach((n,i)=>{const e=uuXK(n);e.dispatchEvent(new MouseEvent('click',{bubbles:true,ctrlKey:i>0}))})};
    window.uuXMENU=async(n,item)=>{const e=uuXK(n);const r=e.getBoundingClientRect();e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.x+5,clientY:r.y+5}));
      await new Promise(r=>setTimeout(r,80));const m=[...document.querySelectorAll('.ctx *')].find(x=>x.children.length<=3&&x.textContent.trim().startsWith(item));if(!m)return false;m.click();return true};
    window.uuTRN=()=>TR.map(e=>e.n);window.uuuntil=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||8000)){let r;try{r=f()}catch(e){}if(r)return r;await new Promise(r=>setTimeout(r,50))}return null};
    return 1})()`;  // the rename field: the item's own (F2) or the desktop's dialog; a name typed, then Enter
  const TYPE = `window.uuTYPE=async(v,sel)=>{const i=await uuuntil(()=>document.querySelector(sel||'.win input:not([type])')||null);if(!i)return false;i.value=v;i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return true};
    window.uuREN=async(n,v)=>{await new Promise(r=>setTimeout(r,300));await uuuntil(()=>uuXK(n)&&!uuX().body.querySelector('[data-k] input'));uuXSEL(n);uuX().body.querySelector('.rn').click();const i=await uuuntil(()=>uuX().body.querySelector('[data-k] input'));if(!i)return false;i.value=v;i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));const said=uuXS();await new Promise(r=>setTimeout(r,120));return said};1`;

  /* ===== A. the page alone: C:'s capitals, as before ===== */
  let p = await page('/'); let q = s => p.evaluate(s), r;
  await p.waitForFunction(() => typeof explorer == 'function' && typeof FSLOADED != 'undefined' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';
    if(!HOME){HOME={DOCUMENTS:{},DOWNLOADS:{}};fs['C:'].USERS[uname()]=HOME}window.elevate=async()=>true;window.notify=()=>{};
    HOME.DOCUMENTS={'U':{'A.TXT':'alpha'}};fsSave();window.__dir=[...homePath('DOCUMENTS'),'U'];explorer(__dir);return 1})()`);
  await q(HELP); await q(TYPE); await wait(600);
  r = await q(`(async()=>{const k=typeof caseKept=='function'&&caseKept(__dir);await uuREN('A.TXT','mixed.txt');uuX().body.querySelector('.nf').click();await new Promise(r=>setTimeout(r,200));
    const i=uuX().body.querySelector('[data-k] input');i&&i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await new Promise(r=>setTimeout(r,120));return {k,names:Object.keys(node(__dir)).sort(),copy:uniq({'B.TXT':1},'B.TXT')}})()`);
  ok('1. in the browser\'s storage: a rename typed in lower case is written in capitals, New folder is NEW FOLDER, a copy\'s free name " - COPY" (C:\'s rule, unchanged)',
    !r.k && JSON.stringify(r.names) == '["MIXED.TXT","NEW FOLDER"]' && r.copy == 'B - COPY.TXT', r);
  await p.context().close();

  /* ===== B. a home on the disk ===== */
  p = await page('/disk.html'); q = s => p.evaluate(s);
  await p.waitForFunction(() => typeof hdSync == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db && FSLOADED, null, {timeout: 30000});
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;window.notify=()=>{};window.elevate=async()=>true;
    window.SETTLE=async()=>{fsFlush();await new Promise(r=>setTimeout(r,100));await HD.chain;await new Promise(r=>setTimeout(r,50));await HD.chain};
    ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'user',id:'u-ann'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');return 1})()`);
  await q(`SETTLE()`);
  const m = DISK.get('u-ann'), has = k => m.has(k), keys = re => [...m.keys()].filter(k => re.test(k)).sort();
  m.set('Documents/package.json', {b: Buffer.from('{"name":"x"}'), v: 'v1'}); m.set('Documents/notes.txt', {b: Buffer.from('notes'), v: 'v2'}); m.set('Documents/readme.md', {b: Buffer.from('# hi'), v: 'v3'});
  m.set('Documents/arc.zip', {b: Buffer.from(ZIP64, 'base64'), v: 'v4'}); m.set('Documents/pic1.jpg', {b: Buffer.from('j1'), v: 'v5'}); m.set('Documents/pic2.jpg', {b: Buffer.from('j2'), v: 'v6'});
  await q(`(async()=>{await hdRefresh();await SETTLE();wins.slice().forEach(w=>w.close());window.__dir=homePath('DOCUMENTS');explorer(__dir);await new Promise(r=>setTimeout(r,500));return 1})()`); await q(HELP); await q(TYPE);
  ok('2. the account\'s home on the disk keeps the case typed; C:\'s own folders do not', await q(`typeof caseKept=='function'&&caseKept(__dir)&&caseKept(homePath())&&!caseKept(['C:','WINDOWS'])&&!caseKept(['C:','USERS'])`));

  r = await q(`(async()=>{const o=await uuREN('package.json','package2.json');await SETTLE();return {o,said:uuXS(),c:Object.keys(node(__dir)).filter(k=>/package/i.test(k))}})()`);
  ok('3. package.json renamed package2.json: written to the disk as typed (it was PACKAGE2.JSON), the old name gone', r.o && has('Documents/package2.json') && !has('Documents/package.json') && !keys(/PACKAGE/).length &&
    m.get('Documents/package2.json').b.toString() == '{"name":"x"}' && JSON.stringify(r.c) == '["package2.json"]', {r, k: keys(/^Documents\//)});

  r = await q(`(async()=>{const a={said:await uuREN('notes.txt','readme.md'),still:'notes.txt' in node(__dir)};await uuREN('notes.txt','README.md');await SETTLE();a.after=Object.keys(node(__dir)).filter(k=>/readme|notes/i.test(k)).sort();return a})()`);
  ok('4. "already exists" follows the disk\'s rule: readme.md taken; README.md, differing only in case, is a name of its own and both stay', /already exists/.test(r.said) && r.still &&
    has('Documents/README.md') && has('Documents/readme.md') && !has('Documents/notes.txt') && m.get('Documents/README.md').b.toString() == 'notes' && m.get('Documents/readme.md').b.toString() == '# hi', {r, k: keys(/^Documents\//)});

  r = await q(`(async()=>{uuX().body.querySelector('.nf').click();const i=await uuuntil(()=>uuX().body.querySelector('[data-k] input'));const def=i&&i.value;
    i.value='My Projects';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await new Promise(r=>setTimeout(r,150));
    uuX().body.querySelector('.nt').click();const j=await uuuntil(()=>uuX().body.querySelector('[data-k] input'));const def2=j&&j.value;
    j.value='todo.md';j.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await new Promise(r=>setTimeout(r,150));await SETTLE();return {def,def2}})()`);
  ok('5. New folder and New file: "New folder" and "New file.txt" offered (not NEW FOLDER), the names typed written as typed', r.def == 'New folder' && r.def2 == 'New file.txt' &&
    has('Documents/My Projects') && m.get('Documents/My Projects').d && has('Documents/todo.md') && !keys(/^Documents\/(NEW|MY PROJECTS|TODO)/).length, {r, k: keys(/^Documents\//)});

  r = await q(`(async()=>{uuXSEL('pic1.jpg','pic2.jpg');uuX().body.querySelector('.rn').click();await new Promise(r=>setTimeout(r,200));const P=document.querySelector('.bpat');P.value='Holiday ###';P.dispatchEvent(new Event('input'));
    const nv=[...document.querySelectorAll('.brt tbody tr')].map(t=>t.cells[1].textContent);document.querySelector('.ba').click();await new Promise(r=>setTimeout(r,150));await SETTLE();
    uuXSEL('Holiday 001.jpg','Holiday 002.jpg');uuX().body.querySelector('.rn').click();await new Promise(r=>setTimeout(r,200));document.querySelector('input[name=brm][value=replace]').click();
    const F=document.querySelector('.bf'),R=document.querySelector('.br');F.value='HOLIDAY';R.value='Trip';F.dispatchEvent(new Event('input'));R.dispatchEvent(new Event('input'));
    const nv2=[...document.querySelectorAll('.brt tbody tr')].map(t=>t.cells[1].textContent);document.querySelector('.ba').click();await new Promise(r=>setTimeout(r,150));await SETTLE();return {nv,nv2}})()`);
  ok('6. the batch rename: "Holiday ###" gives Holiday 001.jpg, 002.jpg as typed; Find HOLIDAY (either case) Replace Trip gives Trip 001.jpg, on the disk',
    JSON.stringify(r.nv) == '["Holiday 001.jpg","Holiday 002.jpg"]' && JSON.stringify(r.nv2) == '["Trip 001.jpg","Trip 002.jpg"]' && has('Documents/Trip 001.jpg') && has('Documents/Trip 002.jpg') &&
    m.get('Documents/Trip 002.jpg').b.toString() == 'j2' && !keys(/^Documents\/(pic|Holiday|HOLIDAY)/).length, {r, k: keys(/^Documents\//)});

  r = await q(`(async()=>{const o=await uuXMENU('arc.zip','Extract here');const said=await uuuntil(()=>/Extracted/.test(uuXS())&&uuXS());await SETTLE();return {o,said}})()`);
  ok('7. Extract here: the archive\'s names on the disk as they are in it (one.txt, sub/two.txt), Readme.txt and README.TXT both kept, each its own', r.o && /Extracted 4 file/.test(r.said) &&
    has('Documents/arc/one.txt') && has('Documents/arc/sub/two.txt') && m.get('Documents/arc/Readme.txt').b.toString() == 'mixed' && m.get('Documents/arc/README.TXT').b.toString() == 'upper' &&
    !keys(/^Documents\/arc\/(ONE|SUB)/).length, {r, k: keys(/^Documents\/arc/)});

  r = await q(`(async()=>{node(__dir)['pack.zip']=node([...__dir,'arc.zip']);fsSave();await SETTLE();archiveApp([...__dir,'pack.zip']);const W=await uuuntil(()=>wins.find(w=>w.app=='archive'&&w.body.querySelector('.ex')));await new Promise(r=>setTimeout(r,400));
    W.body.querySelector('.ex').click();await uuuntil(()=>/Extracted/.test(W.body.textContent));await SETTLE();W.close();return {}})()`);
  ok('8. Archive Manager\'s Extract all: the same names, as in the archive, under pack', has('Documents/pack/one.txt') && has('Documents/pack/sub/two.txt') && has('Documents/pack/Readme.txt') && has('Documents/pack/README.TXT'), keys(/^Documents\/pack/));

  r = await q(`(async()=>{wins.slice().forEach(w=>w.close());explorer(__dir);await new Promise(r=>setTimeout(r,400));uuXSEL('package2.json');uuX().body.querySelector('.cp').click();uuX().body.querySelector('.ps').click();
    await uuuntil(()=>'package2 - Copy.json' in node(__dir));await SETTLE();uuXSEL('todo.md','package2.json');uuX().body.querySelector('.zp').click();const said=await uuuntil(()=>/Created/.test(uuXS())&&uuXS());await SETTLE();return {said}})()`);
  ok('9. a copy\'s free name "package2 - Copy.json" (not " - COPY"), Compress of two items "Archive.zip", both on the disk', has('Documents/package2 - Copy.json') && has('Documents/Archive.zip') && /Archive\.zip/.test(r.said), {r, k: keys(/^Documents\//)});

  await p.setInputFiles('.win .fi', [{name: 'Summer Photo.JPG', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 1, 2])}, {name: 'list.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b')}]);
  await q(`(async()=>{await uuuntil(()=>/uploaded/.test(uuXS()));await SETTLE();return 1})()`);
  ok('10. uploads keep their names: Summer Photo.JPG and list.csv', has('Documents/Summer Photo.JPG') && has('Documents/list.csv') && m.get('Documents/list.csv').b.toString() == 'a,b', keys(/^Documents\//));

  r = await q(`(async()=>{const said=await uuREN('list.csv','List.csv');await SETTLE();return {said,c:Object.keys(node(__dir)).filter(k=>/^list/i.test(k))}})()`);
  ok('10b. a rename of the case alone (list.csv to List.csv): done, on the disk too', has('Documents/List.csv') && !has('Documents/list.csv') && m.get('Documents/List.csv').b.toString() == 'a,b' && JSON.stringify(r.c) == '["List.csv"]', {r, k: keys(/^Documents\//)});
  r = await q(`[resolve('C:\\\\USERS\\\\ANN\\\\Documents\\\\PACKAGE2.JSON',['C:']).join('/'),resolve('summer photo.jpg',__dir).at(-1),resolve('windows',['C:']).join('/'),resolve('Nothing Here.txt',__dir).at(-1),resolve('constructor',__dir).at(-1)]`);
  ok('10c. a path typed in any case finds the name as it is (Native\'s rename answers and the Prompt go through resolve): package2.json, Summer Photo.JPG; a name not there in capitals, as before (one at C:\\ is in the home since 1.6.5)',
    JSON.stringify(r) == JSON.stringify(['C:/USERS/ANN/DOCUMENTS/package2.json', 'Summer Photo.JPG', 'C:/USERS/ANN/WINDOWS', 'NOTHING HERE.TXT', 'CONSTRUCTOR']), r);   // (1.6.5: no C: drive: a name at C:\ is one in the home, chome165_t.js)

  r = await q(`(async()=>{wins.slice().forEach(w=>w.close());deskNew(1);await new Promise(r=>setTimeout(r,150));const i=await uuuntil(()=>document.querySelector('.rmodal .rn'));const def=i&&i.value;
    i.value='Work Stuff';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await new Promise(r=>setTimeout(r,100));
    deskNew(0);await new Promise(r=>setTimeout(r,150));const j=await uuuntil(()=>document.querySelector('.rmodal .rn'));const def2=j&&j.value;j.value='shopping';j.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
    await new Promise(r=>setTimeout(r,100));await SETTLE();return {def,def2}})()`);
  ok('11. the desktop\'s New folder and New text document: "New folder" and "New text document.txt" offered, written as typed (Work Stuff; shopping gets .txt)', r.def == 'New folder' && r.def2 == 'New text document.txt' &&
    has('Desktop/Work Stuff') && has('Desktop/shopping.txt') && !keys(/^Desktop\/(NEW|WORK|SHOPPING)/).length, {r, k: keys(/^Desktop\//)});

  ok('12. nothing written in capitals that was typed otherwise: no upper-case copy of any name made here', !keys(/^(Documents|Desktop)\/(PACKAGE|README\.MD|MY PROJECTS|TODO|TRIP|ARC\/|PACK\/|SUMMER|LIST|WORK|SHOPPING)/).length, [...m.keys()]);
  // (review of #1494) "__proto__" as a folder in an archive, a name typed, a name from a drive: never the object every folder shares
  r = await q(`(()=>{const st={},at=arcPlace(st,'__proto__/p164.txt',false,[],{},true);if(at)at[0][at[1]]='x';const leak=({})['p164.txt'];delete Object.prototype['p164.txt'];
    return {leak:leak===undefined?null:leak,keys:Object.keys(st),nm:caseName(homePath('DOCUMENTS'),'__proto__'),xf:xfCName('__proto__',true),other:caseName(homePath('DOCUMENTS'),'__Proto__'),hid:[hdHid('__proto__'),hdHid('proto'),hdHid('.x')]}})()`);
  ok('14. a ZIP\'s folder named __proto__ lands in a folder of its own (__PROTO__), and nothing reaches every other folder; typed or from a drive the same', r.leak === null && r.keys.join() == '__PROTO__' && r.nm == '__PROTO__' && r.xf == '__PROTO__' && r.other == '__Proto__' && r.hid.join() == 'true,false,true', r);
  ok('13. no page errors', !errs.length, errs);
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
