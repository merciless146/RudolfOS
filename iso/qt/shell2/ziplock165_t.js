// 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 10): a ZIP protected by a password, said as such, in
// Chromium (the baseline): the steps of ziplock165_steps.js (Lite takes the same: iso/qt/webkit/ziplock165_ci.py). The page alone, no
// rudolfd (the disk's side, dlzip.sh, is iso/qt/host/dlzip161_t.sh's).   node ziplock165_t.js [CHROME]  (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const {STEPS, COUNT} = require('./ziplock165_steps.js');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  const f = u == '/' ? 'index.html' : u.slice(1); const p = path.join(WWW, f);
  if (!p.startsWith(WWW) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': /\.html$/.test(p) ? 'text/html' : /\.js$/.test(p) ? 'text/javascript' : /\.wasm$/.test(p) ? 'application/wasm' : 'application/octet-stream'}); s.end(fs.readFileSync(p)) }).listen(8946, '127.0.0.1');

(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await (await b.newContext()).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:8946/'); await p.waitForFunction(() => typeof archiveApp == 'function' && typeof zipLocked == 'function' && typeof FSLOADED != 'undefined' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';
    if(!HOME){HOME={DOCUMENTS:{},DOWNLOADS:{}};fs['C:'].USERS[uname()]=HOME}if(!HOME.DOCUMENTS)HOME.DOCUMENTS={};window.elevate=async()=>true;window.notify=()=>{};return 1})()`);
  await q(STEPS);
  const r = await q(`__zl165(homePath('DOCUMENTS'))`);
  for (const [n, c, d] of r.checks) ok(n, c, d);
  ok(`the steps ran to their end (their ${COUNT} checks)`, r.checks.length == COUNT, r.checks.length);
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
