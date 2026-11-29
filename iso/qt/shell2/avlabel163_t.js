// 1.6.3 (the owner, 2026-11-29: "Ensure that Linux programs are relabelled correctly"): the antivirus names a program by what it
// is -- a Windows program (MZ) "Win.Executable.Header", a Linux program (ELF: an AppImage, a .bin) "Linux.Executable.Header", a
// script (#!) "Script.Header" -- where every one used to be "Win.Executable.Header". The finding itself is unchanged: each is
// still held for the person. The page's avScan, a large download's scan (dlScanBig, with a stand-in rudolfd) and the Quake
// mod check (qAvBlock).   node avlabel163_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 400) : '')) };
const FILES = {'App.AppImage': Buffer.concat([Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0, 0x41, 0x49, 2]), Buffer.alloc(3000)]), 'setup.exe': Buffer.concat([Buffer.from('MZ\x90\0'), Buffer.alloc(3000)])};
const srv = http.createServer((q, s) => { const [u, qs] = q.url.split('?'); q.on('data', () => {}); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
  if (u == '/api/dl/read') { const p = new URLSearchParams(qs), b = FILES[p.get('name')] || Buffer.alloc(0); s.writeHead(200, {'content-type': 'application/octet-stream'}); return s.end(b) }
  if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true,"items":[]}') }
  s.writeHead(404); s.end() }) }).listen(8612, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8612/'); await p.waitForFunction(() => typeof avScan == 'function' && typeof dlScanBig == 'function' && typeof qAvBlock == 'function', null, {timeout: 30000});
  const r = await p.evaluate(async () => ({
    win: avScan('SETUP.EXE', 'MZ\x90\0' + 'x'.repeat(100), true), elf: avScan('APP.APPIMAGE', '\x7fELF\x02\x01\x01' + 'x'.repeat(100), true),
    sh: avScan('INSTALL.SH', '#!/bin/sh\necho hi\n', true),
    bigElf: await dlScanBig('App.AppImage', 'incoming', 3011, 'APP.APPIMAGE', false), bigWin: await dlScanBig('setup.exe', 'incoming', 3004, 'SETUP.EXE', false),
    qElf: qAvBlock('mod.dat', new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 2])), qWin: qAvBlock('mod.dat', new Uint8Array([77, 90, 0]))}));
  ok('1. a Windows program: Win.Executable.Header, as before', r.win.includes('Win.Executable.Header') && r.bigWin.includes('Win.Executable.Header'), r);
  ok('2. a Linux program (ELF, an AppImage): Linux.Executable.Header, never Win.', r.elf.includes('Linux.Executable.Header') && !r.elf.includes('Win.Executable.Header'), r.elf);
  ok('3. ...in a large download\'s scan too (dlScanBig: the AppImage Freebuff was held under the Windows name)', r.bigElf.includes('Linux.Executable.Header') && !r.bigElf.some(x => /^Win\./.test(x)), r.bigElf);
  ok('4. a script (#!): Script.Header', r.sh.includes('Script.Header') && !r.sh.includes('Win.Executable.Header'), r.sh);
  ok('5. a game mod that is a program: Linux.Executable.Disguised for ELF, Win.Executable.Disguised for MZ', r.qElf == 'Linux.Executable.Disguised' && r.qWin == 'Win.Executable.Disguised', [r.qElf, r.qWin]);
  ok('6. no page error', !errs.length, errs);
  await b.close(); srv.close(); const n = R.filter(x => x).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) });
