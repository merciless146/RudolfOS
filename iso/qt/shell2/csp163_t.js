// 1.6.3 (docs/plan-1.6.3.md Part 20, item 3c): the desktop page without eval. The page's code holds no eval and no Function
// (the bundled JSZip's setImmediate fallback, the first Calculator's and the Start menu's quick sum, the developer console's
// JavaScript were the uses); the Calculator and the Start menu's quick sum still give their answers from calcEval's own
// parser; the developer console says why JavaScript no longer runs and still runs Lua. Run with a policy that forbids eval
// (as item 3d will enforce), so a new eval fails here.   node csp163_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const evals = [];
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0];
  q.on('data', () => {}); q.on('end', () => {
    if (u == '/r') { evals.push(1); s.writeHead(204); return s.end() }
    if (u == '/') { s.writeHead(200, {'content-type': 'text/html', 'content-security-policy': "script-src 'self' 'unsafe-inline' blob: 'wasm-unsafe-eval'; report-uri /r"});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000); s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
    const f = path.join(WWW, u); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200); return s.end(fs.readFileSync(f)) }
    s.writeHead(404); s.end() }) }).listen(8606, '127.0.0.1');
(async () => {
  const page = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8') + fs.readdirSync(path.join(WWW, 'a')).filter(f => /\.(js|html)$/.test(f)).map(f => fs.readFileSync(path.join(WWW, 'a', f), 'utf8')).join('\n');
  const found = [...page.matchAll(/(?<![\w.$'"])(eval\s*\(|new\s+Function\s*\(|(?<![\w$])Function\s*\(\s*['"`])/g)].map(m => page.slice(Math.max(0, m.index - 60), m.index + 40).replace(/\s+/g, ' '));
  ok('1. the built page and its files hold no eval( and no Function("…") / new Function(', !found.length, found);
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage();
  await p.goto('http://127.0.0.1:8606/'); await p.waitForFunction(() => typeof calcEval == 'function' && typeof startSearch == 'function', null, {timeout: 30000});
  await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); ACCTS = [{n: 'Ann', r: 'admin', h: 'x'}]; USER = ACCTS[0] });
  const s = await p.evaluate(() => startSearch('2+3*4').filter(x => x.g == 'Calculator').map(x => x.t));
  ok('2. the Start menu\'s quick sum: 2+3*4 = 14', s.length == 1 && s[0] == '2+3*4 = 14', s);
  const c = await p.evaluate(() => [calcEval('2^10'), calcEval('(1+2)*3!'), calcEval('sqrt(16)+ln(e)')]);
  ok('3. the Calculator\'s parser: 2^10, (1+2)*3!, sqrt(16)+ln(e)', c[0] == 1024 && c[1] == 18 && Math.abs(c[2] - 5) < 1e-9, c);
  const w = await p.evaluate(() => { calc(); const W = [...document.querySelectorAll('.win')].pop(); const B = [...W.querySelectorAll('button')], by = t => B.find(x => x.textContent.trim() == t);
    ['7', '×', '6', '='].forEach(t => { const x = by(t) || by(t == '×' ? '*' : t); x && x.click() }); return W.textContent });
  ok('4. the Calculator window: 7 × 6 = 42', /42/.test(w), w.slice(0, 200));
  await p.waitForTimeout(500);
  ok('5. no eval was attempted under the policy that forbids it (its reports: 0)', evals.length == 0, evals.length);
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
