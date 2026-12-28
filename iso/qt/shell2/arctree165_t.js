// 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 13): the archive window's small things (a tree, sort,
// filter, Select all/none, the ticked count, Enter, Add and New of several, Remove, the totals in the title), in Chromium (the baseline):
// the steps of arctree165_steps.js (Lite takes the same: iso/qt/webkit/arctree165_ci.py). rudolfd is the steps' stand-in, in the page;
// this server only serves the page and answers the rest of /api/ with ok.   node arctree165_t.js [CHROME]  (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const {STEPS, COUNT} = require('./arctree165_steps.js');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200, {'content-type': 'application/json'}); s.end('{"ok":true,"events":""}') }, 20000);
  if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
  const f = u == '/' ? 'index.html' : u.slice(1); const p = path.join(WWW, f);
  if (!p.startsWith(WWW) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': /\.html$/.test(p) ? 'text/html' : /\.js$/.test(p) ? 'text/javascript' : /\.wasm$/.test(p) ? 'application/wasm' : 'application/octet-stream'}); s.end(fs.readFileSync(p)) }).listen(8954, '127.0.0.1');

(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext(); const p = await ctx.newPage();
  await p.addInitScript(() => { window.RUDOLFD = {token: 't', base: '', boot: 'uefi', media: 'disk', live: 0, recovery: 0} });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:8954/'); await p.waitForFunction(() => typeof dlZipWin == 'function' && typeof arcTree == 'function' && typeof FSLOADED != 'undefined' && FSLOADED && IDB && IDB.db, null, {timeout: 30000});
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());
    ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await new Promise(r=>setTimeout(r,1500));
    wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());window.elevate=async()=>true;
    if(!node(homePath('DOCUMENTS')))node(homePath())['DOCUMENTS']={};return 1})()`);
  await q(STEPS);
  const r = await q(`__at165(homePath('DOCUMENTS'))`);
  for (const [n, c, d] of r.checks) ok(n, c, d);
  ok(`the steps ran to their end (their ${COUNT} checks)`, r.checks.length == COUNT, r.checks.length);
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
