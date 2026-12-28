// 1.6.5 (docs/plan-1.6.5.md Part 16, item 2; docs/plan-1.6.4.md, track A2 item 9): archives other than ZIP open in Archive Manager, in
// Chromium (the baseline): the steps of arcformats165_steps.js (Lite takes the same: iso/qt/webkit/arcformats165_ci.py), then a .TAR.GZ
// kept on the disk, read through its link (answered by this server), and one too large for the page. The page alone, no rudolfd.
//   node arcformats165_t.js [CHROME]  (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const {STEPS, COUNT, FX} = require('./arcformats165_steps.js');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  if (u == '/arclink/notes.tgz') { s.writeHead(200, {'content-type': 'application/gzip'}); return s.end(Buffer.from(FX.tgz, 'base64')) }
  const f = u == '/' ? 'index.html' : u.slice(1); const p = path.join(WWW, f);
  if (!p.startsWith(WWW) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': /\.html$/.test(p) ? 'text/html' : /\.js$/.test(p) ? 'text/javascript' : /\.wasm$/.test(p) ? 'application/wasm' : 'application/octet-stream'}); s.end(fs.readFileSync(p)) }).listen(8682, '127.0.0.1');

(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await (await b.newContext()).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:8682/'); await p.waitForFunction(() => typeof archiveApp == 'function' && typeof arcRead == 'function' && typeof FSLOADED != 'undefined' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';
    if(!HOME){HOME={DOCUMENTS:{},DOWNLOADS:{}};fs['C:'].USERS[uname()]=HOME}if(!HOME.DOCUMENTS)HOME.DOCUMENTS={};window.elevate=async()=>true;window.notify=()=>{};return 1})()`);
  await q(STEPS);
  const r = await q(`__arc165(homePath('DOCUMENTS'))`);
  for (const [n, c, d] of r.checks) ok(n, c, d);
  ok(`the steps ran to their end (their ${COUNT} checks)`, r.checks.length == COUNT, r.checks.length);

  // kept on the disk: a reference, opened from File Explorer (dl27.js dlOpen), read through its link
  const ref = await q(`(async()=>{wins.slice().forEach(w=>w.close());const D=node(homePath('DOCUMENTS'));D.ARC165_REF={'NOTES.TGZ':DLREF+JSON.stringify({p:'/home/rudolf/Downloads/notes.tgz',s:${Buffer.from(FX.tgz, 'base64').length}}),
      'HUGE.TAR.GZ':DLREF+JSON.stringify({p:'/home/rudolf/Downloads/huge.tar.gz',s:300*1048576})};fsSave();window.dlLink=async v=>'/arclink/notes.tgz';
    const one=async n=>{const before=new Set(wins);openPath([...homePath('DOCUMENTS'),'ARC165_REF',n]);let W=null;for(let i=0;i<200&&!W;i++){await new Promise(r=>setTimeout(r,50));W=wins.find(w=>!before.has(w)&&w.body&&w.body.querySelector('.al'))}
      if(!W)return {said:'(no Archive Manager)'};const st=W.body.querySelector('.stat');for(let i=0;i<200&&(!st.textContent||/^Reading/.test(st.textContent));i++)await new Promise(r=>setTimeout(r,50));
      const o={said:st.textContent,listed:[...W.body.querySelectorAll('.al tbody tr[data-i]')].map(r=>(r.dataset.dir?'📁 ':'📄 ')+r.dataset.path)};W.close();return o};
    return {a:await one('NOTES.TGZ'),b:await one('HUGE.TAR.GZ')}})()`);
  ok('25. a .TGZ kept on the disk: opened in Archive Manager from File Explorer, read through its link, listed', ref.a.listed && ref.a.listed.includes('📄 sub/b.txt') && /^3 file\(s\) in NOTES\.TGZ$/.test(ref.a.said), ref.a);
  ok('26. ...one too large for the page: said, not read', /^HUGE\.TAR\.GZ is 300(\.0+)? MB, more than the 64(\.0+)? MB Archive Manager can open here\.$/.test(ref.b.said), ref.b);
  ok('27. no page errors', !errs.length, errs);
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
