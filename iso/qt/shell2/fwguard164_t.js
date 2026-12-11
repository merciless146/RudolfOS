// 1.6.4 (docs/plan-1.6.4.md Part 13, item 3): Settings › Devices › Start-up and Recovery (desktop/fwguard164.js) with a stand-in
// rudolfd's GET fw/guard: Secure Boot on, off, in Setup Mode; Rudolf OS's key enrolled and gone; Recovery official and not; the
// drive's start-up files not revoked, one revoked (why), and "cannot tell" (never shown as safe); the lines of what the first start
// after a firmware update found; and "Check an update file…": POST fw/guard/check?kind=dbx|sbat (chosen by the file), its why shown.
//   node fwguard164_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const FWG = (o) => Object.assign({ok: true, uefi: true, secureboot: 'on', mok: true, firmware: {vendor: 'ASUS', version: '311', date: '01/01/2026', esrt: ''},
  recovery: 'official', guard: {ok: true, safe: true, lists: {}, files: [{name: 'shim.efi', revoked: false}, {name: 'recovery.efi', revoked: false}]}, update: null}, o || {});
const M = {fw: FWG(), checks: [], kinds: []};
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const bufs = [];
  q.on('data', d => bufs.push(d)); q.on('end', () => {
    const body = Buffer.concat(bufs); const J = (o, c) => { s.writeHead(c || 200, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 800);
    if (u == '/api/devices') return J({ok: true, drives: [], usb: [], inputs: []});
    if (u == '/api/devices/unsupported') return J({ok: true, devices: []});
    if (u == '/api/tb') return J({ok: true, present: false});
    if (u == '/api/print/usb') return J({ok: true, printers: []});
    if (u == '/api/print/jobs') return J({ok: true, jobs: [], queue: false});
    if (u == '/api/fw/guard') return J(M.fw);
    if (u == '/api/fw/guard/check' && q.method == 'POST') { const kind = new URLSearchParams(qs || '').get('kind'); M.kinds.push(kind); M.checks.push([kind, body.length]);
      if (body.includes('REVOKE')) return J({ok: true, kind: kind, allowed: false, why: 'This update would stop the computer from starting Rudolf OS: it revokes shim.efi. It is refused until a Rudolf OS update brings start-up files it does not revoke.', guard: null});
      return J({ok: true, kind: kind, allowed: true, why: 'Rudolf OS, its boot menu and Recovery would still start after this update: nothing they start through is in it.', guard: null}) }
    if (u == '/api/sys/status') return J({ok: true, persistent: true, booted: 'a', slots: {}, current: {version: '1.6.4'}, state: {good: 'a'}, url: 'https://x/stable', auto: true, checked: 0});
    if (u.startsWith('/api/')) return J({ok: true});
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(8681, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const p = await b.newPage({viewport: {width: 1280, height: 900}}); const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300)));
  await p.goto('http://127.0.0.1:8681/'); await p.waitForFunction(() => typeof devPanel == 'function' && typeof settings == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});USER=USER||ACCTS[0];USER.r='admin';return 1})()");
  const open = async () => { await q("(()=>{wins.slice().forEach(w=>w.close());settings('devs');return 1})()"); await wait(1200) };
  const sec = () => q("(()=>{const e=document.querySelector('.fwg');return e?{h:[...document.querySelectorAll('h4')].map(h=>h.textContent).filter(t=>t=='Start-up and Recovery').length,rows:[...e.querySelectorAll('tr')].map(r=>[r.cells[1].querySelector('b').textContent,r.cells[1].querySelector('small').textContent]),msgs:[...e.querySelectorAll('.msg')].map(m=>m.textContent),btn:[...e.querySelectorAll('button')].map(x=>x.textContent)}:null})()");
  const find = (r, n) => (r.rows.find(x => x[0] == n) || [])[1] || '';
  // 1. on, key enrolled, Recovery official, nothing revoked
  await open(); let s = await sec();
  ok('1. Settings › Devices › Start-up and Recovery: one section, its four lines and its button', s && s.h == 1 && s.rows.length == 4 && s.btn.join('|') == 'Check an update file…', s);
  ok('...Secure Boot on, Rudolf OS\'s key enrolled, Recovery the official one', find(s, 'Secure Boot') == 'on' && /enrolled/.test(find(s, 'Rudolf OS’s key')) && /^the official one/.test(find(s, 'Recovery')), s.rows);
  ok('...the start-up files not revoked by the firmware\'s lists now', find(s, 'Start-up files') == 'not revoked by the lists now', s.rows);
  // 2. off
  M.fw = FWG({secureboot: 'off'}); await open(); s = await sec();
  ok('2. Secure Boot off: said, with the way back (the firmware\'s setup)', find(s, 'Secure Boot') == 'off — turn it on in the firmware’s setup', s.rows);
  // 3. Setup Mode
  M.fw = FWG({secureboot: 'setup'}); await open(); s = await sec();
  ok('3. Setup Mode: said (no platform key, the firmware\'s setup turns it on again)', /in Setup Mode \(no platform key\)/.test(find(s, 'Secure Boot')), s.rows);
  // 4. the key gone
  M.fw = FWG({mok: false}); await open(); s = await sec();
  ok('4. Rudolf OS\'s key gone: said, then Prepare Secure Boot and MokManager in a line below', find(s, 'Rudolf OS’s key') == 'not enrolled' && s.msgs.includes('Rudolf OS’s key is not enrolled: Settings › Security › Prepare Secure Boot, then MokManager at the next start.'), [s.rows, s.msgs]);
  // 5. Recovery not the official one
  M.fw = FWG({recovery: 'other'}); await open(); s = await sec();
  ok('5. Recovery not the official one: said, then Put back the official start-up files in a line below', find(s, 'Recovery') == 'not the official one' && s.msgs.includes('Recovery on this drive is not the official one: Settings › Update and recovery › Put back the official start-up files.'), [s.rows, s.msgs]);
  // 6. a revoked file
  M.fw = FWG({guard: {ok: true, safe: false, lists: {}, files: [{name: 'shim.efi', revoked: true, why: ['its Authenticode SHA-256 is in the dbx']}, {name: 'recovery.efi', revoked: false}]}}); await open(); s = await sec();
  ok('6. A start-up file the firmware\'s lists revoke: "revoked", and below it which one and why', find(s, 'Start-up files') == 'revoked' && s.msgs.includes('shim.efi is revoked at the next start: its Authenticode SHA-256 is in the dbx'), [s.rows, s.msgs]);
  // 7. cannot tell: never shown as safe
  M.fw = FWG({guard: {ok: true, safe: false, lists: {}, files: [{name: 'shim.efi', revoked: false}]}}); await open(); s = await sec();
  ok('7. A list that cannot be read: "cannot tell", never "not revoked" (and never safe)', find(s, 'Start-up files') == 'cannot tell' && s.msgs.includes('The start-up files cannot be told apart from a revoked one: a list could not be read.'), [s.rows, s.msgs]);
  M.fw = FWG({guard: null}); await open(); s = await sec();
  ok('...and no answer from the check at all: "cannot tell" too', find(s, 'Start-up files') == 'cannot tell' && s.msgs.includes('The start-up files could not be checked: the check did not answer.'), [s.rows, s.msgs]);
  M.fw = FWG({uefi: false}); await open(); s = await sec();
  ok('...and a computer that did not start with UEFI: said, with no Secure Boot or revocation lists to read', s.rows.length == 1 && s.rows[0][0] == 'UEFI firmware' && /This computer did not start with UEFI firmware/.test(s.msgs.join(' ')), s);
  M.fw = FWG({secureboot: 'unknown', mok: null, recovery: 'unknown'}); await open(); s = await sec();
  ok('...and Secure Boot, the key and Recovery "cannot tell" when rudolfd does not know', find(s, 'Secure Boot') == 'cannot tell' && find(s, 'Rudolf OS’s key') == 'cannot tell' && find(s, 'Recovery') == 'cannot tell', s.rows);
  M.fw = FWG({mok: false, guard: {ok: true, safe: true, lists: {}, files: [{name: 'shim.efi', revoked: true}, {name: 'boot menu', revoked: true}]}}); await open(); s = await sec();
  ok('...and two revoked files: "2 revoked", one line each, with no why when rudolfd gives none', find(s, 'Start-up files') == '2 revoked' && s.msgs.includes('shim.efi is revoked at the next start.') && s.msgs.includes('boot menu is revoked at the next start.'), s.msgs);
  // 8. the first start after a firmware update
  M.fw = FWG({update: {at: 1765350000, from: 'ASUS 311 (01/01/2026)', to: 'ASUS 320 (02/02/2026)', lines: ['Put Rudolf OS\'s entry back in the firmware\'s boot order.', 'Secure Boot is still on.']}}); await open(); s = await sec();
  ok('8. After a firmware update: from which version to which, then each line of what that start found and did', s.msgs.some(m => /^After the firmware update: ASUS 311 \(01\/01\/2026\) → ASUS 320 \(02\/02\/2026\)$/.test(m)) && s.msgs.some(m => /^• Put Rudolf OS's entry back in the firmware's boot order\.$/.test(m)) && s.msgs.some(m => /^• Secure Boot is still on\.$/.test(m)), s.msgs);
  // 9. Check an update file…: kind by the file, the why shown
  M.fw = FWG(); await open(); s = await sec();
  ok('...its picker takes the update file names (.bin, .efiauth, .efiauth2, .dbx, .sbat, .txt)', await q("(()=>{const i=document.querySelector('.fwg .fwgf');return !!i&&i.type=='file'&&/\\.dbx/.test(i.accept)&&/\\.sbat/.test(i.accept)&&/\\.efiauth2/.test(i.accept)})()"));
  await p.setInputFiles('.fwg .fwgf', {name: 'DBXUpdate.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(6000, 3)}); await wait(900);
  let res = await q("(document.querySelector('.fwg .fwgr')||{}).textContent||''");
  ok('9. Check an update file…: a dbx list goes to fw/guard/check?kind=dbx, and rudolfd\'s why is shown with "Allowed"', M.kinds[0] == 'dbx' && M.checks[0][1] == 6000 && /^Allowed: Rudolf OS, its boot menu and Recovery would still start after this update: nothing they start through is in it\.$/.test(res), [M.kinds, res]);
  await p.setInputFiles('.fwg .fwgf', {name: 'SbatLevel_Variable.txt', mimeType: 'text/plain', buffer: Buffer.from('sbat,1,2026102600\nshim,4\n')}); await wait(900);
  ok('...an SBAT level (a .txt file): kind=sbat', M.kinds[1] == 'sbat' && M.checks[1][1] == 25, M.checks);
  await p.setInputFiles('.fwg .fwgf', {name: 'level.sbat', mimeType: 'text/plain', buffer: Buffer.from('sbat,1,2026102600\n')}); await wait(900);
  ok('...a .sbat file too: kind=sbat', M.kinds[2] == 'sbat', M.kinds);
  await p.setInputFiles('.fwg .fwgf', {name: 'revoking.bin', mimeType: 'application/octet-stream', buffer: Buffer.concat([Buffer.alloc(10, 1), Buffer.from('REVOKE')])}); await wait(900);
  res = await q("(document.querySelector('.fwg .fwgr')||{}).textContent||''");
  ok('...an update that revokes a start-up file: "Refused", and why', /^Refused: This update would stop the computer from starting Rudolf OS: it revokes shim\.efi\./.test(res), res);
  ok('10. no page errors', !errs.length, errs);
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
