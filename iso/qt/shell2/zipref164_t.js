// 1.6.4, track A2 item 1 (docs/plan-1.6.4.md, "Archive Manager and File Explorer: fixes and refinements"): a file kept on the disk
// (a "rudolfdisk:" reference: a download or a home file over 1.5 MB) goes into a ZIP with its own bytes, read through its /dlf/ link.
// Before, File Explorer's Compress and Download and Archive Manager's New archive left it out without a word (files25.js vfsToZip), and
// Archive Manager's Add a file wrote the reference's text under the file's name. Each ZIP is read back byte for byte. Past what the
// page can hold (256 MB in all) it stops before reading or writing anything and names the file; a file that cannot be read stops it
// with nothing written; Cancel in the progress window stops it with nothing written. A stand-in rudolfd (dl/link and the /dlf/ links
// only); made-up files.   node zipref164_t.js [CHROME]  (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const T = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html'};
const ACC = '/home/rudolf/Downloads/.accounts/u1/';
// the files kept on the disk: 3 MB of made-up bytes (every byte value), 2 MB more, and one that is not there
const big = Buffer.alloc(3 * 1048576); for (let i = 0; i < big.length; i++) big[i] = (i * 7 + (i >> 9)) & 255;
const mid = Buffer.alloc(2 * 1048576); for (let i = 0; i < mid.length; i++) mid[i] = (i * 13 + 5) & 255;
const DISK = new Map([[ACC + 'big.iso', big], [ACC + 'mid.bin', mid]]), M = {reads: 0, slow: 0};
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  q.on('data', () => 0); q.on('end', async () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"usb",live:0,recovery:0};</script>')) }
    if (u == '/api/dl/link') { const p = new URLSearchParams(qs).get('path'); s.writeHead(200, {'content-type': 'application/json'});
      return s.end(JSON.stringify(p.startsWith(ACC) ? {ok: true, url: '/dlf/' + encodeURIComponent(p.slice(ACC.length))} : {ok: false, error: 'not an account file'})) }
    if (u.startsWith('/dlf/')) { const f = ACC + u.slice(5); M.reads++; (M.names = M.names || []).push(u.slice(5));
      if (!DISK.has(f)) { s.writeHead(404); return s.end() }
      const b = DISK.get(f); s.writeHead(200, {'content-type': 'application/octet-stream', 'content-length': b.length});
      if (!M.slow) return s.end(b);
      for (let i = 0; i < b.length && !s.destroyed; i += 65536) { s.write(b.subarray(i, i + 65536)); await new Promise(r => setTimeout(r, M.slow)) } return s.end() }
    if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true,"items":[]}') }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(8616, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await (await b.newContext()).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:8616/'); await p.waitForFunction(() => typeof explorer == 'function' && typeof vfsToZip == 'function' && typeof dlMkRef == 'function' && typeof JSZip != 'undefined' && typeof FSLOADED != 'undefined' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';
    if(!HOME){HOME={DOCUMENTS:{},DOWNLOADS:{}};fs['C:'].USERS[uname()]=HOME}if(!HOME.DOCUMENTS)HOME.DOCUMENTS={};window.elevate=async()=>true;
    HOME.DOCUMENTS.T={'BIG.ISO':dlMkRef('${ACC}big.iso',${big.length},'full'),'SMALL.TXT':'small text',SUB:{'MID.BIN':dlMkRef('${ACC}mid.bin',${mid.length},'full')}};
    HOME.DOCUMENTS.HUGE={'HUGE.IMG':dlMkRef('${ACC}huge.img',300*1048576,'full'),'A.TXT':'a'};
    HOME.DOCUMENTS.GONE={'LOST.ISO':dlMkRef('${ACC}lost.iso',2*1048576,'full'),'B.TXT':'b'};
    window.__dir=homePath('DOCUMENTS');return 1})()`);
  // reads a ZIP (a Blob, or a C: data: URL) back: {name: base64 of its bytes}
  await q(`window.__unzip=async b=>{if(typeof b=='string')b=dataToBlob(b);const z=await JSZip.loadAsync(b),o={};for(const f of Object.values(z.files))if(!f.dir){const u=await f.async('uint8array');let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));o[f.name]=btoa(s)}return o};1`);
  const B64 = {big: big.toString('base64'), mid: mid.toString('base64'), small: Buffer.from('small text').toString('base64')};
  const same = (o, k, v) => o && o[k] === v;

  // 1. the shared code: a folder with two files kept on the disk
  let r = await q(`(async()=>{const b=await vfsToZip([[...__dir,'T']]);return __unzip(b)})()`);
  ok('1. vfsToZip: a folder with files kept on the disk: every file in the ZIP with its own bytes (T/BIG.ISO, T/SUB/MID.BIN), the small one too',
    same(r, 'T/BIG.ISO', B64.big) && same(r, 'T/SUB/MID.BIN', B64.mid) && same(r, 'T/SMALL.TXT', B64.small) && Object.keys(r).length == 3, Object.keys(r || {}));
  ok('2. ...and no reference text in it', !Object.values(r).some(v => Buffer.from(v, 'base64').toString('latin1').includes('rudolfdisk:')));

  // 2. File Explorer's Compress (the toolbar), on the folder
  await q(`wins.slice().forEach(w=>w.close());explorer(__dir);1`); await wait(1200);
  const sel = async k => q(`(()=>{const W=wins.find(w=>w.app=='explorer');const e=W.body.querySelector('[data-k="'+CSS.escape(${JSON.stringify('')}+[...__dir,${JSON.stringify(k)}].join('/'))+'"]');if(!e)return false;e.click();return true})()`);
  const stat = () => q(`wins.find(w=>w.app=='explorer').body.querySelector('.stat').textContent`);
  ok('3. File Explorer shows the folder', await sel('T'));
  await q(`wins.find(w=>w.app=='explorer').body.querySelector('.zp').click();1`);
  await p.waitForFunction(() => /Created|Could not/.test(wins.find(w => w.app == 'explorer').body.querySelector('.stat').textContent), null, {timeout: 30000}).catch(() => 0);
  r = await q(`(async()=>{const v=node([...__dir,'T.ZIP']);return v?__unzip(v):null})()`);
  ok('4. Compress: T.ZIP holds BIG.ISO and MID.BIN byte for byte, and SMALL.TXT', r && same(r, 'T/BIG.ISO', B64.big) && same(r, 'T/SUB/MID.BIN', B64.mid) && same(r, 'T/SMALL.TXT', B64.small), [await stat(), Object.keys(r || {})]);

  // 3. File Explorer's Download (two items: a ZIP)
  await q(`window.__saved=null;saveOut=async(n,d)=>{window.__saved={n,d};return true};1`);
  await sel('T'); await p.keyboard.down('Control'); await sel('HUGE'); await p.keyboard.up('Control');
  // HUGE is too large: Download says so, nothing saved
  await q(`wins.find(w=>w.app=='explorer').body.querySelector('.dn').click();1`); await wait(800);
  let s = await stat(), sv = await q(`!!window.__saved`);
  ok('5. Download of more than 256 MB in all: said, naming the file, nothing saved and the large file not read', !sv && /The largest: HUGE\.IMG \(300(\.00)? MB\)\. Nothing was written/.test(s) && /Nothing was written/.test(s), [s, sv]);
  // (2026-12-23: the storage figure a click asked for, answered after the message, wrote the item count over it)
  await q(`window.__si=storageInfo;storageInfo=async()=>{const r=await __si();await new Promise(k=>setTimeout(k,600));return r};1`);
  await sel('T'); await sel('HUGE');
  await q(`wins.find(w=>w.app=='explorer').body.querySelector('.dn').click();1`); await wait(900);
  s = await stat(); ok('5b. ...and the message stays when the storage figure comes after it', /The largest: HUGE\.IMG/.test(s), s);
  await sel('T'); await wait(900); s = await stat(); await q(`storageInfo=window.__si;1`);
  ok('5c. ...while a new selection shows the item count again', /^\d+ items · 1 selected/.test(s), s);
  await sel('T'); await q(`wins.find(w=>w.app=='explorer').body.querySelector('.dn').click();1`);
  await p.waitForFunction(() => window.__saved, null, {timeout: 30000}).catch(() => 0);
  r = await q(`(async()=>{const s=window.__saved;return s?{n:s.n,z:await __unzip(s.d)}:null})()`);
  ok('6. Download of a folder: the ZIP saved holds the files kept on the disk byte for byte', r && /\.zip$/i.test(r.n) && same(r.z, 'T/BIG.ISO', B64.big) && same(r.z, 'T/SUB/MID.BIN', B64.mid), r && [r.n, Object.keys(r.z)]);

  // 4. a file that is not there any more: nothing written, the file named
  const before = await q(`Object.keys(node(__dir)).length`);
  await sel('GONE'); await q(`wins.find(w=>w.app=='explorer').body.querySelector('.zp').click();1`);
  await p.waitForFunction(() => /Created|Could not/.test(wins.find(w => w.app == 'explorer').body.querySelector('.stat').textContent) && !/Created T/.test(wins.find(w => w.app == 'explorer').body.querySelector('.stat').textContent), null, {timeout: 30000}).catch(() => 0);
  s = await stat();
  ok('7. a file kept on the disk that cannot be read: "Could not compress", the file named, no GONE.ZIP written', /Could not compress: LOST\.ISO \(kept on the disk\) could not be read/.test(s) && !(await q(`!!node([...__dir,'GONE.ZIP'])`)) && (await q(`Object.keys(node(__dir)).length`)) == before, s);

  // 5. Cancel in the progress window: nothing written
  await q(`wins.filter(w=>w.app=='xfer').forEach(w=>w.close());1`);
  M.slow = 60; await sel('T'); await q(`wins.find(w=>w.app=='explorer').body.querySelector('.zp').click();1`);
  await p.waitForFunction(() => wins.some(w => w.app == 'xfer' && w.el.isConnected), null, {timeout: 15000}).catch(() => 0);
  const ttl = await q(`(()=>{const W=wins.find(w=>w.app=='xfer');return W?W.body.querySelector('.xft').textContent:''})()`);
  ok('8. reading files kept on the disk shows the progress window: "Compressing 1 item"', ttl == 'Compressing 1 item', ttl);
  await wait(400); await q(`(()=>{const W=wins.find(w=>w.app=='xfer');W.body.querySelector('.xfx').click();return 1})()`);
  await p.waitForFunction(() => /stopped|Created/i.test(wins.find(w => w.app == 'explorer').body.querySelector('.stat').textContent), null, {timeout: 30000}).catch(() => 0);
  M.slow = 0; s = await stat();
  ok('9. Cancel: "Compressing stopped: nothing was written.", no T (2).ZIP', /Compressing stopped: nothing was written\./.test(s) && !(await q(`Object.keys(node(__dir)).some(k=>/^T \\(2\\)|^T - /.test(k))`)), [s, await q(`Object.keys(node(__dir))`)]);

  // 6. Archive Manager: New archive from files… (BIG.ISO alone), then Add a file… (MID.BIN)
  await q(`wins.slice().forEach(w=>w.close());window.__pick=null;pickVfsFile=async()=>window.__pick;arcPickMany=async()=>window.__pick?[window.__pick]:null;window.__AM=archiveApp();1`);
  await q(`window.__pick=[...__dir,'T','BIG.ISO'];__AM.body.querySelector('.nw').click();1`);
  await p.waitForFunction(() => /file\(s\) in BIG\.ZIP|Not made/.test(__AM.body.querySelector('.stat').textContent), null, {timeout: 30000}).catch(() => 0);
  r = await q(`(async()=>{const v=node([...__dir,'T','BIG.ZIP']);return v?__unzip(v):null})()`);
  ok('10. Archive Manager, New archive of a file kept on the disk: BIG.ZIP holds BIG.ISO byte for byte (it was an empty ZIP)', r && same(r, 'BIG.ISO', B64.big) && Object.keys(r).length == 1, [await q(`__AM.body.querySelector('.stat').textContent`), Object.keys(r || {})]);
  await q(`window.__pick=[...__dir,'T','SUB','MID.BIN'];__AM.body.querySelector('.ad').click();1`);
  await p.waitForFunction(() => /2 file\(s\) in BIG\.ZIP|Not added/.test(__AM.body.querySelector('.stat').textContent), null, {timeout: 30000}).catch(() => 0);
  r = await q(`(async()=>{const v=node([...__dir,'T','BIG.ZIP']);return v?__unzip(v):null})()`);
  ok('11. Add a file… of a file kept on the disk: MID.BIN in the ZIP byte for byte, not its reference\'s text', r && same(r, 'MID.BIN', B64.mid) && same(r, 'BIG.ISO', B64.big), [await q(`__AM.body.querySelector('.stat').textContent`), Object.keys(r || {})]);
  await q(`window.__pick=[...__dir,'HUGE','HUGE.IMG'];__AM.body.querySelector('.ad').click();1`); await wait(600);
  s = await q(`__AM.body.querySelector('.stat').textContent`);
  r = await q(`(async()=>{const v=node([...__dir,'T','BIG.ZIP']);return v?Object.keys(await __unzip(v)).sort():null})()`);
  ok('12. Add a file… past 256 MB: "Not added", the file named, the ZIP as it was', /^Not added: .*The largest: HUGE\.IMG \(300(\.00)? MB\)\./.test(s) && r && r.join() == 'BIG.ISO,MID.BIN', [s, r]);
  ok('13. the large file was never read (no /dlf/ request for it)', !(M.names || []).includes('huge.img'), M.names);
  ok('14. no page errors', !errs.length, errs);
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
