// 1.6.4, track A2 item 5 (docs/plan-1.6.4.md, "Archive Manager and File Explorer: fixes and refinements"): File Explorer's Undo of what
// Copy, New folder, Compress or Extract here made deleted it outright, not to the Trash, whatever had happened to it since: a folder
// extracted, then filled by another window or a Linux app, was gone with a Ctrl+Z. Now Undo puts it in the Trash, says so, and asks first
// when it changed since it was made (Cancel keeps it and the Undo). Driven as a person would: the buttons, the context menu, Ctrl+Z.
//   A. an account kept in the browser's storage (the page alone)
//   B. an account whose home is on the disk: a stand-in rudolfd with a disk in memory, answering home/* as rudolfd-home.inc does (the
//      requests of hometwo164_t.js, with home/rename): what Undo takes away goes to the Trash there too and comes back from it
//   node xundo164_t.js [CHROME]   (build iso/www first)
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
const ZIP64 = zip({'one.txt': 'first', 'sub/two.txt': 'second'}).toString('base64');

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
const PORT = 8791;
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
    return 1})()`;

  /* ===== A. the page alone ===== */
  let p = await page('/'); let q = s => p.evaluate(s);
  await p.waitForFunction(() => typeof explorer == 'function' && typeof trashPut == 'function' && typeof FSLOADED != 'undefined' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';
    if(!HOME){HOME={DOCUMENTS:{},DOWNLOADS:{}};fs['C:'].USERS[uname()]=HOME}window.elevate=async()=>true;window.notify=()=>{};
    HOME.DOCUMENTS={'U':{'A.TXT':'alpha','B.TXT':'beta','ARC.ZIP':'data:application/zip;base64,${ZIP64}'},'DEST':{}};TR.length=0;trSave();fsSave();
    window.__dir=[...homePath('DOCUMENTS'),'U'];explorer(__dir);return 1})()`);
  await q(HELP); await wait(600);

  // 1. New folder, its name kept (Escape), then Ctrl+Z: to the Trash, said, no question
  await q(`uuX().body.querySelector('.nf').click()`); await wait(250);
  await q(`(()=>{const i=uuX().body.querySelector('input');i&&i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return 1})()`); await wait(150);
  let r = await q(`(()=>{const had='NEW FOLDER' in node(__dir);uuXKEY('z',{ctrlKey:true});return {had,still:'NEW FOLDER' in node(__dir),tr:uuTRN(),dlg:uuXDLG(),said:uuXS()}})()`);
  ok('1. New folder, then Ctrl+Z: the folder is in the Trash (it was deleted outright), said so, no question', r.had && !r.still && JSON.stringify(r.tr) == '["NEW FOLDER"]' && !r.dlg && /^Moved to the Trash: “NEW FOLDER”\. You can restore it from the Trash\.$/.test(r.said), r);

  // 2-5. Extract here, then a file put in the folder by another window: Ctrl+Z asks; Cancel keeps it and the Undo; Move to Trash keeps both files there
  r = await q(`(async()=>{TR.length=0;trSave();const o=await uuXMENU('ARC.ZIP','Extract here');await uuuntil(()=>/Extracted/.test(uuXS()));return {o,said:uuXS(),ex:node([...__dir,'ARC'])&&Object.keys(node([...__dir,'ARC'])).sort()}})()`);
  ok('2. Extract here from the context menu: the folder ARC', r.o && JSON.stringify(r.ex) == '["ONE.TXT","SUB"]', r);
  r = await q(`(async()=>{node([...__dir,'ARC'])['MINE.TXT']='written by another window';fsSave();EXPL.forEach(f=>f());uuXUNDO();await new Promise(r=>setTimeout(r,100));
    return {dlg:uuXDLG(),still:'ARC' in node(__dir),tr:uuTRN()}})()`);
  ok('3. ...a file added to it since, then Undo: asked first ("has changed since it was made"), nothing taken yet', r.dlg && /^“ARC” has changed since it was made\.Move “ARC” to the Trash anyway\?Nothing is deleted: you can restore it from the Trash\.CancelMove to Trash$/.test(r.dlg) && r.still && !r.tr.length, r);
  r = await q(`(async()=>{uuXBTN('Cancel');await new Promise(r=>setTimeout(r,50));const a={said:uuXS(),still:'ARC' in node(__dir)&&node([...__dir,'ARC'])['MINE.TXT']!=null,tr:uuTRN()};
    uuXKEY('z',{ctrlKey:true});await new Promise(r=>setTimeout(r,100));a.again=uuXDLG();return a})()`);
  ok('4. ...Cancel: the folder kept with the added file, "Nothing was undone.", and the Undo still there (Ctrl+Z asks again)', r.said == 'Nothing was undone.' && r.still && !r.tr.length && /has changed since it was made/.test(r.again || ''), r);
  r = await q(`(async()=>{uuXBTN('Move to Trash');await new Promise(r=>setTimeout(r,50));const e=TR.find(x=>x.n=='ARC');const a={said:uuXS(),still:'ARC' in node(__dir),inTr:e?Object.keys(e.v).sort():null};
    trRestore(TR.indexOf(e));a.back=node([...__dir,'ARC'])&&Object.keys(node([...__dir,'ARC'])).sort();a.mine=node([...__dir,'ARC','MINE.TXT']);return a})()`);
  ok('5. ...Move to Trash: in the Trash whole (the added file too), said; restored from the Trash, everything is back', !r.still && JSON.stringify(r.inTr) == '["MINE.TXT","ONE.TXT","SUB"]' && /^Moved to the Trash: “ARC”/.test(r.said) && JSON.stringify(r.back) == '["MINE.TXT","ONE.TXT","SUB"]' && r.mine == 'written by another window', r);

  // 6. Copy two files, Paste into DEST, Ctrl+Z there: both copies in the Trash, the originals untouched, no question
  r = await q(`(async()=>{TR.length=0;trSave();uuXSEL('A.TXT','B.TXT');uuX().body.querySelector('.cp').click();__dir=[...homePath('DOCUMENTS'),'DEST'];
    uuX().body.querySelector('.xaddr input, .addr input, input.ad')?0:0;wins.slice().forEach(w=>w.close());explorer(__dir);await new Promise(r=>setTimeout(r,500));
    uuX().body.querySelector('.ps').click();await uuuntil(()=>/copied/.test(uuXS()));const made=Object.keys(node(__dir)).sort();uuXKEY('z',{ctrlKey:true});await new Promise(r=>setTimeout(r,100));
    return {made,left:Object.keys(node(__dir)),tr:uuTRN().sort(),dlg:uuXDLG(),said:uuXS(),orig:node([...homePath('DOCUMENTS'),'U','A.TXT'])+'|'+node([...homePath('DOCUMENTS'),'U','B.TXT'])}})()`);
  ok('6. Copy two files and Paste, then Ctrl+Z: both copies in the Trash, the originals untouched, "Moved to the Trash: 2 items"', JSON.stringify(r.made) == '["A.TXT","B.TXT"]' && !r.left.length && JSON.stringify(r.tr) == '["A.TXT","B.TXT"]' && !r.dlg && /^Moved to the Trash: 2 items\. You can restore them from the Trash\.$/.test(r.said) && r.orig == 'alpha|beta', r);

  // 7. A copy edited since (Notepad saved it): asked ("since it was copied")
  r = await q(`(async()=>{TR.length=0;trSave();FC.op='copy';FC.items=[[...homePath('DOCUMENTS'),'U','A.TXT']];fcPut&&fcPut();uuX().body.querySelector('.ps').click();await uuuntil(()=>'A.TXT' in node(__dir));
    node(__dir)['A.TXT']='edited in Notepad';fsSave();uuXUNDO();await new Promise(r=>setTimeout(r,100));const a={dlg:uuXDLG()};uuXBTN('Move to Trash');a.tr=TR.map(e=>e.n+'='+e.v);return a})()`);
  ok('7. a copy edited since, then Undo: asked ("“A.TXT” has changed since it was copied"); then in the Trash with the edit', /^“A\.TXT” has changed since it was copied\./.test(r.dlg || '') && JSON.stringify(r.tr) == '["A.TXT=edited in Notepad"]', r);

  // 8. Compress, then Ctrl+Z: the ZIP in the Trash
  r = await q(`(async()=>{TR.length=0;trSave();__dir=[...homePath('DOCUMENTS'),'U'];wins.slice().forEach(w=>w.close());explorer(__dir);await new Promise(r=>setTimeout(r,500));
    uuXSEL('B.TXT');uuX().body.querySelector('.zp').click();await uuuntil(()=>/Created/.test(uuXS()));const made='B.ZIP' in node(__dir);uuXKEY('z',{ctrlKey:true});await new Promise(r=>setTimeout(r,100));
    return {made,still:'B.ZIP' in node(__dir),tr:uuTRN(),dlg:uuXDLG(),said:uuXS()}})()`);
  ok('8. Compress, then Ctrl+Z: the new ZIP in the Trash, said', r.made && !r.still && JSON.stringify(r.tr) == '["B.ZIP"]' && !r.dlg && /^Moved to the Trash: “B\.ZIP”/.test(r.said), r);

  // 9. Made, then deleted elsewhere and another thing of that name made: asked, not taken silently; gone altogether: said, nothing touched
  r = await q(`(async()=>{TR.length=0;trSave();uuX().body.querySelector('.nf').click();await new Promise(r=>setTimeout(r,200));const i=uuX().body.querySelector('input');i&&i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    await new Promise(r=>setTimeout(r,100));node(__dir)['NEW FOLDER']={'THEIRS.TXT':'another window made this'};fsSave();uuXUNDO();await new Promise(r=>setTimeout(r,100));const a={dlg:uuXDLG()};uuXBTN('Cancel');
    delete node(__dir)['NEW FOLDER'];fsSave();uuXUNDO();await new Promise(r=>setTimeout(r,100));a.said=uuXS();a.dlg2=uuXDLG();a.tr=uuTRN();a.files=Object.keys(node(__dir)).sort();return a})()`);
  ok('9. a folder of that name made by another window in its place: asked; once gone altogether: "Nothing to undo: … no longer there", nothing else touched', /^“NEW FOLDER” has changed since it was made/.test(r.dlg || '') && /^Nothing to undo: “NEW FOLDER” is no longer there\.$/.test(r.said) && !r.dlg2 && !r.tr.length && JSON.stringify(r.files) == '["A.TXT","ARC","ARC.ZIP","B.TXT"]', r);

  // 10. The Trash cannot take it (its record cannot be saved: trashPut's -1): nothing undone, said, the item and the Undo kept
  r = await q(`(async()=>{TR.length=0;trSave();uuX().body.querySelector('.nt').click();await new Promise(r=>setTimeout(r,200));const i=uuX().body.querySelector('input');i&&i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    await new Promise(r=>setTimeout(r,100));const ts=trSave;trSave=()=>false;
    uuXKEY('z',{ctrlKey:true});await new Promise(r=>setTimeout(r,100));const a={said:uuXS(),still:'NEW FILE.TXT' in node(__dir),tr:uuTRN()};trSave=ts;
    uuXKEY('z',{ctrlKey:true});await new Promise(r=>setTimeout(r,100));a.then=uuTRN();a.gone=!('NEW FILE.TXT' in node(__dir));return a})()`);
  ok('10. the Trash cannot be saved: "The Trash is full, so nothing was undone", the file kept; with room again, Ctrl+Z puts it in the Trash', r.said == 'The Trash is full, so nothing was undone. Empty it first.' && r.still && !r.tr.length && JSON.stringify(r.then) == '["NEW FILE.TXT"]' && r.gone, r);
  await p.context().close();

  /* ===== B. a home on the disk ===== */
  p = await page('/disk.html'); q = s => p.evaluate(s);
  await p.waitForFunction(() => typeof hdSync == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db && FSLOADED, null, {timeout: 30000});
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;window.notify=()=>{};
    window.SETTLE=async()=>{fsFlush();await new Promise(r=>setTimeout(r,100));await HD.chain;await new Promise(r=>setTimeout(r,50));await HD.chain};
    ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'user',id:'u-ann'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');return 1})()`);
  await q(`SETTLE()`);
  const m = DISK.get('u-ann'), dk = re => [...m.keys()].find(k => re.test(k));   /* (the names' case on the disk: item 15's) */ m.set('Documents/arc.zip', {b: Buffer.from(ZIP64, 'base64'), v: 'vz'}); m.set('Documents/big.bin', {b: Buffer.alloc(2 * 1048576, 7), v: 'vb'});
  /* (1.6.5: this account's C:\ is taken up into its home 2 s after it is signed in, with requests of its own; on a slow computer they came in among those of an Undo, which are counted below: over before anything is done) */
  await p.waitForFunction(() => USER && USER.chome && CHOME, null, {timeout: 60000}).catch(() => console.log('(the C: drive was not taken up)')); await q(`SETTLE()`);
  await q(`(async()=>{await hdRefresh();await SETTLE();wins.slice().forEach(w=>w.close());window.__dir=homePath('DOCUMENTS');explorer(__dir);await new Promise(r=>setTimeout(r,500));return 1})()`); await q(HELP);
  r = await q(`(async()=>{const o=await uuXMENU('arc.zip','Extract here');await uuuntil(()=>/Extracted/.test(uuXS()));await SETTLE();return {o,said:uuXS()}})()`);
  ok('11. on the disk: Extract here writes the folder to the account\'s home', r.o && !!dk(/^Documents\/arc\/one\.txt$/i) && !!dk(/^Documents\/arc\/sub\/two\.txt$/i), {r, keys: [...m.keys()]});
  let n0 = CALLS.length;
  r = await q(`(async()=>{uuXKEY('z',{ctrlKey:true});await new Promise(r=>setTimeout(r,100));const a={dlg:uuXDLG(),said:uuXS(),tr:uuTRN()};await SETTLE();return a})()`);
  let w = CALLS.slice(n0).filter(c => /^POST home\//.test(c));
  ok('12. ...Ctrl+Z: no question (unchanged), in the Trash; on the disk it goes to .Trash whole (1.6.5: its hidden files with it)', !r.dlg && /^Moved to the Trash: “arc”/.test(r.said) && JSON.stringify(r.tr) == '["arc"]' && !dk(/^Documents\/arc\//i) && w.length == 1 && /^POST home\/rename\?acct=u-ann&from=Documents%2Farc&to=\.Trash%2F[^%]+%2Farc$/.test(w[0]), {r, w});
  await q(`(async()=>{trRestore(TR.findIndex(e=>e.n=='arc'));await SETTLE();return 1})()`);
  ok('13. ...restored from the Trash: written back to the disk, byte for byte', dk(/^Documents\/arc\/one\.txt$/i) && m.get(dk(/^Documents\/arc\/one\.txt$/i)).b.toString() == 'first' && m.get(dk(/^Documents\/arc\/sub\/two\.txt$/i)).b.toString() == 'second', [...m.keys()]);
  // a large file (kept on the disk as a reference): copied in the home, then Ctrl+Z: moved to the home's .Trash, not deleted
  r = await q(`(async()=>{TR.length=0;trSave();uuXSEL('big.bin');uuX().body.querySelector('.cp').click();__dir=[...homePath('DOCUMENTS'),'arc'];wins.slice().forEach(w=>w.close());explorer(__dir);
    await new Promise(r=>setTimeout(r,500));uuX().body.querySelector('.ps').click();await uuuntil(()=>/copied/.test(uuXS()));await SETTLE();return {said:uuXS()}})()`);
  const copied = m.has('Documents/arc/big.bin'); n0 = CALLS.length;
  r = await q(`(async()=>{uuXKEY('z',{ctrlKey:true});await new Promise(r=>setTimeout(r,100));const a={dlg:uuXDLG(),said:uuXS(),tr:uuTRN()};await SETTLE();return a})()`);
  w = CALLS.slice(n0).filter(c => /^POST home\//.test(c)); const inTrash = [...m.keys()].filter(k => /^\.Trash\/.+\/big\.bin$/.test(k));
  ok('14. a large file copied on the disk, then Ctrl+Z: no question (its reference re-pointed by the save is the same file), moved to the home\'s .Trash, not deleted; the original kept',
    copied && !r.dlg && /^Moved to the Trash: “big\.bin”/.test(r.said) && !m.has('Documents/arc/big.bin') && inTrash.length == 1 && m.get(inTrash[0]).b.length == 2 * 1048576 && m.has('Documents/big.bin') && !w.some(c => /home\/delete/.test(c)), {r, w, inTrash, copied});

  ok('15. no page errors', !errs.length, errs);
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
