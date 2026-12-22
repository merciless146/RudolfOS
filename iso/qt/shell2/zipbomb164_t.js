// 1.6.4, track A2 item 2 (docs/plan-1.6.4.md, "Archive Manager and File Explorer: fixes and refinements"): a ZIP bomb in the page.
// A ZIP up to 1.5 MB is unpacked in the page (File Explorer's Extract here, files25.js zipToVfs; Archive Manager's Extract, apps25a.js),
// and nothing bounded what it unpacked to: 153 KB gave 150 MB and a heap of 670 MB; on Chromium mode the page is the whole desktop.
// Now what a ZIP says it unpacks to is read from its directory first: past 64 MB it goes to the disk (dlzip61.js dlzToDisk: rudolfd's
// dl/put, then the disk's own extraction, which checks the free space), or without the disk it is refused, nothing written; and each
// file is inflated counting its real bytes, stopping with nothing kept when it holds more than the directory says (a directory that
// lies). Made-up ZIPs, written here byte by byte; a stand-in rudolfd (dl/put only) for the second half.
//   node zipbomb164_t.js [CHROME]  (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const T = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html'};
const ACC = '/home/rudolf/Downloads/.accounts/u1/';

// a ZIP written by hand, so that its directory can say what it likes: [name, the real bytes, the size it claims (or the real one)]
function mkZip(files) {
  const loc = [], cen = []; let off = 0;
  for (const [name, data, claim] of files) {
    const nb = Buffer.from(name, 'utf8'), comp = zlib.deflateRawSync(data, {level: 9}), crc = zlib.crc32(data) >>> 0, usz = claim == null ? data.length : claim;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(8, 8);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(usz, 22); h.writeUInt16LE(nb.length, 26);
    loc.push(h, nb, comp);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x800, 8); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(usz, 24); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(off, 42);
    cen.push(c, nb); off += 30 + nb.length + comp.length }
  const cd = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10);
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...loc, cd, e]) }
const MB = 1048576;
const BOMB = mkZip([['zeros.bin', Buffer.alloc(150 * MB)], ['note.txt', Buffer.from('hello')]]);           // 150 MB from ~150 KB
const LIAR = mkZip([['ok.txt', Buffer.from('fine')], ['small.bin', Buffer.alloc(40 * MB), 1000]]);         // says 1000 bytes, holds 40 MB
const FINE = mkZip([['docs/a.txt', Buffer.from('aaaa')], ['b.txt', Buffer.from('bb')], ['pic.bin', Buffer.alloc(3 * MB, 7)]]);
const EDGE = mkZip([['exact.bin', Buffer.alloc(64 * MB - 10)], ['x.txt', Buffer.from('0123456789')]]);  // exactly the limit: in the page

const EMPTY = mkZip([['a.txt', Buffer.from('aaa')], ['empty.txt', Buffer.alloc(0)]]);                      // an empty file among them
const LIAR0 = mkZip([['ok.txt', Buffer.from('fine')], ['none.bin', Buffer.alloc(40 * MB), 0]]);          // says 0 bytes, holds 40 MB

const DISK = new Map(), CALLS = [];
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const body = [];
  q.on('data', c => body.push(c)); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
      return s.end(/(^|&)rd=1/.test(qs || '') ? html.replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"usb",live:0,recovery:0};</script>') : html) }
    if (u == '/api/dl/put') { const p = new URLSearchParams(qs), b = Buffer.concat(body); CALLS.push('POST dl/put?' + qs); const f = ACC + p.get('name'); DISK.set(f, b);
      s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify({ok: true, path: f, name: p.get('name'), size: b.length})) }
    if (u.startsWith('/api/')) { CALLS.push(u.slice(5)); s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true,"items":[]}') }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(8617, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));

async function boot(b, rd) {
  const p = await (await b.newContext()).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:8617/' + (rd ? '?rd=1' : '')); await p.waitForFunction(() => typeof explorer == 'function' && typeof zipToVfs == 'function' && typeof archiveApp == 'function' && typeof JSZip != 'undefined' && typeof FSLOADED != 'undefined' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';
    if(!HOME){HOME={DOCUMENTS:{},DOWNLOADS:{}};fs['C:'].USERS[uname()]=HOME}if(!HOME.DOCUMENTS)HOME.DOCUMENTS={};window.elevate=async()=>true;window.__dir=homePath('DOCUMENTS');return 1})()`);
  const put = async (name, buf) => q(`(()=>{node(__dir)[${JSON.stringify(name)}]='data:application/zip;base64,${buf.toString('base64')}';fsSave();return 1})()`);
  for (const [n, z] of [['BOMB.ZIP', BOMB], ['LIAR.ZIP', LIAR], ['FINE.ZIP', FINE]]) await put(n, z);
  return {p, q, errs, put} }
// Extract here on a row of File Explorer's, by its menu, as a person would
async function extractHere(q, name) {
  await q(`(()=>{wins.slice().forEach(W=>{try{W.close()}catch(e){}});const W=explorer(__dir);const st=W.body.querySelector('.stat');W.__said=[];new MutationObserver(()=>W.__said.push(st.textContent)).observe(st,{childList:true,characterData:true,subtree:true});return 1})()`); await wait(900);
  return q(`(()=>{const k=pkey([...__dir,${JSON.stringify(name)}]),row=[...document.querySelectorAll('[data-k]')].find(r=>r.dataset.k==k);if(!row)return 'no row';row.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:300,clientY:300}));const it=[...document.querySelectorAll('.cmi')].find(x=>/^Extract here/.test(x.textContent));if(!it)return 'no item';it.click();return 'ok'})()`) }
// what File Explorer's status line said (every text it showed since the window opened: a redraw puts the item count back)
const xstat = q => q(`(()=>{const W=wins.find(w=>w.app=='explorer');return W?(W.__said||[]).join(' | '):''})()`);
const astat = q => q(`(()=>{const W=wins.filter(w=>w.app=='archive').at(-1);return W&&W.body.querySelector('.stat')?W.body.querySelector('.stat').textContent:''})()`);
const keys = q => q(`Object.keys(node(__dir)).sort()`);
const heap = q => q(`performance.memory?performance.memory.usedJSHeapSize:0`);

(async () => {
  console.log(`BOMB.ZIP ${BOMB.length} bytes (150 MB unpacked), LIAR.ZIP ${LIAR.length} bytes (says 1000 bytes, holds 40 MB)`);
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--enable-precise-memory-info', '--js-flags=--expose-gc']});

  // ---- the page alone (no rudolfd): refused, nothing written ----
  let {p, q, errs, put} = await boot(b, false);
  const h0 = await heap(q);
  let r = await q(`(async()=>{const d={};try{await zipToVfs(node([...__dir,'BOMB.ZIP']),d);return {ok:1}}catch(e){return {big:e.big,bomb:!!e.bomb,m:e.message,d:Object.keys(d).length}}})()`);
  ok('1. zipToVfs: a ZIP that says it unpacks to 150 MB: refused before anything is inflated, its size given, the folder left empty', r.bomb && r.big == 150 * MB + 5 && r.d === 0 && /^This ZIP unpacks to 150(\.\d+)? MB, more than 64(\.\d+)? MB/.test(r.m), r);
  r = await q(`(async()=>{const d={};try{await zipToVfs(node([...__dir,'LIAR.ZIP']),d);return {ok:1,k:Object.keys(d)}}catch(e){return {bomb:!!e.bomb,m:e.message,d:Object.keys(d).length}}})()`);
  ok('2. zipToVfs: a ZIP whose directory lies (1000 bytes said, 40 MB inside): stopped as it inflates, nothing kept (not even ok.txt)', r.bomb && r.d === 0 && /^small\.bin holds more than this ZIP says it does \(1000 B\)/.test(r.m), r);
  await q(`window.gc&&gc();1`); const h1 = await heap(q);
  ok('3. ...and the page\'s heap stays small (grew under 48 MB; it was 670 MB for the 150 MB one)', !h0 || h1 - h0 < 48 * MB, {h0, h1});
  r = await q(`(async()=>{const d={};const n=await zipToVfs(node([...__dir,'FINE.ZIP']),d);return {n,k:Object.keys(d).sort(),a:d.DOCS&&d.DOCS['A.TXT'],pic:String(d['PIC.BIN']||'').length}})()`);
  ok('4. a ZIP that tells the truth: unpacked as before (3 files, text as text, 3 MB as a file)', r.n == 3 && r.k.join() == 'B.TXT,DOCS,PIC.BIN' && r.a == 'aaaa' && r.pic > 4 * MB, r);
  await put('EDGE.ZIP', EDGE);
  r = await q(`(async()=>{const d={};try{const n=await zipToVfs(node([...__dir,'EDGE.ZIP']),d);return {n}}catch(e){return {m:e.message}}})()`);
  ok('5. exactly 64 MB unpacked: still the page\'s', r.n == 2, r);
  await q(`(()=>{delete node(__dir)['EDGE.ZIP'];fsSave();return 1})()`); await q(`window.gc&&gc();1`);

  const k0 = await keys(q);
  let m = await extractHere(q, 'BOMB.ZIP'); await wait(1500); let s = await xstat(q);
  ok('6. File Explorer\'s Extract here on the bomb, no disk: said ("unpacks to 150 MB … Nothing was extracted"), no folder made', m == 'ok' && /This ZIP unpacks to 150(\.\d+)? MB, more than 64(\.\d+)? MB: that is unpacked on the disk, which is not available here\. Nothing was extracted\./.test(s) && JSON.stringify(await keys(q)) == JSON.stringify(k0), {m, s, k: await keys(q)});
  m = await extractHere(q, 'LIAR.ZIP'); await wait(2500); s = await xstat(q);
  ok('7. Extract here on the lying one: "holds more than this ZIP says", the folder it began taken away again', m == 'ok' && /small\.bin holds more than this ZIP says it does/.test(s) && JSON.stringify(await keys(q)) == JSON.stringify(k0), {m, s, k: await keys(q)});
  m = await extractHere(q, 'FINE.ZIP'); await wait(1500); s = await xstat(q);
  ok('8. Extract here on a good one: extracted as before (FINE beside it)', m == 'ok' && /(^| \| )Extracted 3 file\(s\) to FINE\./.test(s) && (await keys(q)).includes('FINE'), {s});
  await q(`(()=>{delete node(__dir).FINE;fsSave();return 1})()`);

  await q(`wins.slice().forEach(W=>{try{W.close()}catch(e){}});archiveApp([...__dir,'BOMB.ZIP']);1`); await wait(1000);
  const list = await q(`(()=>{const W=wins.filter(w=>w.app=='archive').at(-1);return W.body.querySelector('.al').textContent})()`);
  ok('9. Archive Manager lists the bomb as it is (zeros.bin, 150 MB), inflating nothing', /zeros\.bin/.test(list) && /150(\.0+)? MB/.test(list), list.slice(0, 200));
  await q(`wins.filter(w=>w.app=='archive').at(-1).body.querySelector('.ex').click();1`); await wait(1500); s = await astat(q);
  ok('10. Archive Manager\'s Extract all on it, no disk: said, nothing written', /This ZIP unpacks to 150(\.\d+)? MB.*Nothing was extracted\./.test(s) && JSON.stringify(await keys(q)) == JSON.stringify(k0), {s, k: await keys(q)});
  await q(`(()=>{const W=wins.filter(w=>w.app=='archive').at(-1);W.body.querySelector('input[data-i="1"]').click();W.body.querySelector('.es').click();return 1})()`); await wait(1200); s = await astat(q);
  ok('11. ...Extract selected of the small file in it only (note.txt): that is fine, extracted', /^Extracted 1 file\(s\) to BOMB\./.test(s) && (await q(`node([...__dir,'BOMB','NOTE.TXT'])`)) == 'hello', {s});
  await q(`(()=>{delete node(__dir).BOMB;fsSave();return 1})()`);
  await q(`wins.slice().forEach(W=>{try{W.close()}catch(e){}});archiveApp([...__dir,'LIAR.ZIP']);1`); await wait(1000);
  await q(`wins.filter(w=>w.app=='archive').at(-1).body.querySelector('.ex').click();1`); await wait(2500); s = await astat(q);
  ok('12. Archive Manager on the lying one: stopped, said, no folder (not even ok.txt)', /small\.bin holds more than this ZIP says it does/.test(s) && JSON.stringify(await keys(q)) == JSON.stringify(k0), {s, k: await keys(q)});
  await q(`wins.slice().forEach(W=>{try{W.close()}catch(e){}});archiveApp([...__dir,'FINE.ZIP']);1`); await wait(1000);
  await q(`wins.filter(w=>w.app=='archive').at(-1).body.querySelector('.ex').click();1`); await wait(1500); s = await astat(q);
  r = await q(`(()=>{const d=node([...__dir,'FINE']);return d?{k:Object.keys(d).sort(),a:d.DOCS&&d.DOCS['A.TXT']}:null})()`);
  ok('13. Archive Manager on a good one: extracted as before', /^Extracted 3 file\(s\) to FINE\./.test(s) && r && r.k.join() == 'B.TXT,DOCS,PIC.BIN' && r.a == 'aaaa', {s, r});
  await q(`window.gc&&gc();1`); const h2 = await heap(q);
  ok('14. the heap after all of it is still small (under 96 MB more than at the start)', !h0 || h2 - h0 < 96 * MB, {h0, h2});
  // (the review of #1432) an empty file has no size JSZip gives: it is 0 bytes, not "unknown", which had the whole ZIP refused
  await put('EMPTY.ZIP', EMPTY); await put('LIAR0.ZIP', LIAR0);
  r = await q(`(async()=>{const D=node(__dir),o={};for(const [k,z] of [['e','EMPTY.ZIP'],['l','LIAR0.ZIP']]){const t={};try{o[k]=await zipToVfs(D[z],t)}catch(e){o[k]=e.message}o[k+'k']=Object.keys(t).sort().join()}
    const f={'ONE.TXT':'1','BLANK.TXT':''};D.F0=f;const t={};try{o.own=await zipToVfs(await vfsToZip([[...__dir,'F0']]),t)}catch(e){o.own=e.message}delete D.F0;return o})()`);
  ok('14b. a ZIP with an empty file in it: extracted, the empty file too; so is one Rudolf OS made itself', r.e === 2 && r.ek == 'A.TXT,EMPTY.TXT' && r.own === 2, r);
  const lz = await q(`(async()=>{const t={};try{await zipToVfs(node(__dir)['LIAR0.ZIP'],t);return String(t['NONE.BIN']||'').length}catch(e){return 0}})()`);
  ok('14c. a directory that says 0 bytes for a file of 40 MB: the 40 MB never kept (an empty file at most)', lz < 100, {r, lz});
  await q(`wins.slice().forEach(W=>{try{W.close()}catch(e){}});archiveApp([...__dir,'EMPTY.ZIP']);1`); await wait(1000);
  await q(`wins.filter(w=>w.app=='archive').at(-1).body.querySelector('.ex').click();1`); await wait(1500); s = await astat(q);
  ok('14d. Archive Manager on the one with an empty file: extracted', /^Extracted 2 file\(s\) to EMPTY\./.test(s), {s});
  ok('15. no page errors (the page alone)', !errs.length, errs);
  await p.context().close();

  // ---- with rudolfd (the stand-in's dl/put): the bomb goes to the disk ----
  ({p, q, errs, put} = await boot(b, true));
  await q(`window.__ex=[];window.__win=[];dlZipExtract=async(p)=>{__ex.push(p.join('/'));return 1};dlZipWin=async(p)=>{__win.push(p.join('/'));return null};1`);
  CALLS.length = 0; m = await extractHere(q, 'BOMB.ZIP'); await wait(2000);
  r = await q(`(()=>{const v=node([...__dir,'BOMB.ZIP']);return {ref:isDlRef(v)?dlRefInfo(v).p:String(v).slice(0,20),ex:__ex.slice(),k:Object.keys(node(__dir)).sort()}})()`);
  ok('16. with the disk: Extract here sends the 150 KB bomb to the account\'s Downloads (dl/put) though it is under 1.5 MB, then extracts it there', m == 'ok' && CALLS.some(c => /^POST dl\/put\?acct=.*&name=bomb\.zip$/.test(c)) && DISK.get(ACC + 'bomb.zip') && DISK.get(ACC + 'bomb.zip').equals(BOMB) && r.ref == ACC + 'bomb.zip' && r.ex.length == 1 && /BOMB\.ZIP$/.test(r.ex[0]) && !r.k.includes('BOMB'), {calls: CALLS, r});
  CALLS.length = 0; m = await extractHere(q, 'FINE.ZIP'); await wait(1500);
  ok('17. ...a small good one stays the page\'s (no dl/put)', !CALLS.some(c => c.includes('dl/put')) && (await keys(q)).includes('FINE') && /Extracted 3 file/.test(await xstat(q)), {CALLS, s: await xstat(q)});
  await put('BOMB2.ZIP', BOMB);
  CALLS.length = 0; await q(`wins.slice().forEach(W=>{try{W.close()}catch(e){}});__ex.length=0;archiveApp([...__dir,'BOMB2.ZIP']);1`); await wait(1000);
  ok('18. Archive Manager opens the small bomb in the page (under 1.5 MB, no dl/put yet)', !CALLS.some(c => c.includes('dl/put')) && await q(`wins.some(w=>w.app=='archive')`), CALLS);
  await q(`wins.filter(w=>w.app=='archive').at(-1).body.querySelector('.ex').click();1`); await wait(2000);
  r = await q(`(()=>{const v=node([...__dir,'BOMB2.ZIP']);return {ref:isDlRef(v)?dlRefInfo(v).p:'',ex:__ex.slice(),win:__win.slice(),open:wins.filter(w=>w.app=='archive').length,k:Object.keys(node(__dir)).sort()}})()`);
  ok('19. ...its Extract all: the ZIP to the disk (dl/put), the page\'s window closed, opened and extracted on the disk', CALLS.some(c => /name=bomb2\.zip$/.test(c)) && r.ref == ACC + 'bomb2.zip' && r.win.length == 1 && r.ex.length == 1 && r.open == 0 && !r.k.includes('BOMB2'), r);
  ok('20. no page errors (with rudolfd)', !errs.length, errs);
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
