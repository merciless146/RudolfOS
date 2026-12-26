// 1.6.5 (docs/plan-1.6.5.md Part 16, item 8; the owner, 2026-12-26: "it should show only when real tabs have failed"): Settings > Oracle's
// "Try real tabs again". Its row is marked hidden by signin26.js unless rudolfd says the real tabs failed, but styles25.css's
// .rmrow{display:flex} beat the mark, so it was always drawn. In the real page in Chromium, a stand-in rudolfd saying each state;
// "Restart the desktop now" stays as it was (always drawn, on Native too).   node sishy165_t.js [CHROME]   (build the page first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8667;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 500) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms)); let ST = {}; const posts = [];
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]), J = j => { s.writeHead(200, {'content-type': 'application/json'}); s.end(JSON.stringify(j)) };
  if (u.startsWith('/a/')) { const f = path.join(WWW, path.normalize(u)); if (f.startsWith(WWW) && fs.existsSync(f)) { s.writeHead(200, {'content-type': u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); return s.end(fs.readFileSync(f)) } s.writeHead(404); return s.end() }
  if (u == '/api/events/wait') return setTimeout(() => J({ok: true, events: ''}), 15000);
  if (u == '/api/shell') { if (q.method == 'POST') { posts.push(q.url); return J({ok: true}) } return J(Object.assign({ok: true}, ST)) }
  if (u.startsWith('/api/')) return J({ok: true, live: 0});
  s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage(), errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  try {
    await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction('typeof signinPanel=="function"', null, {timeout: 30000}); await wait(500);
    const seen = async st => { ST = st; await p.evaluate(() => { document.querySelectorAll('.sishtest').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'sishtest'; d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#fff;overflow:auto'; document.body.appendChild(d); signinPanel(d) }); await wait(400);
      return p.evaluate(() => ['.sishtry', '.sishgo'].map(s => document.querySelector('.sishtest ' + s).getClientRects().length > 0)) };
    const ON = {on: true, installed: true, ready: true, failed: false, active: false}; let r;
    r = await seen(Object.assign({}, ON, {active: true})); ok('1. real tabs running: no "Try real tabs again"', !r[0], r); ok('2. ..."Restart the desktop now" drawn as before', r[1], r);
    r = await seen(ON); ok('3. ready for the next start: none', !r[0], r);
    r = await seen(Object.assign({}, ON, {on: false, failed: true})); ok('4. failed, but turned off: none', !r[0], r);
    r = await seen(Object.assign({}, ON, {failed: true})); ok('5. failed: it is there', r[0], r);
    await p.click('.sishtest .sishtry'); await wait(300); r = await p.evaluate(() => [document.querySelector('.sishtest .sishtry').getClientRects().length > 0, document.querySelector('.sishtest .sishm').textContent]);
    ok('6. pressed: asked once (shell?on=1), said, and gone again', !r[0] && /tried once more/.test(r[1]) && posts.length == 1 && /on=1/.test(posts[0]), [r, posts]);
  } catch (e) { ok('the check ran', 0, e.stack) }
  ok('7. no page errors', !errs.length, errs); await b.close(); srv.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
