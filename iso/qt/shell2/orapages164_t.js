// 1.6.4: Oracle's own pages show no program text. Since 1.6.3 a page's script is one of frames63's (hashed) and what is given beside it is
// written as it is: Downloads showed "function act(a,v){parent.postMessage..." at its end, and the page of a download just started showed
// its script too, which never ran, so it never went on to Downloads. The desktop page in Chromium.   node orapages164_t.js [CHROME]   (port 8612)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../www'), PORT = 8612, T = {'.js': 'text/javascript', '.html': 'text/html', '.wasm': 'application/wasm'};
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 400) : '')) };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(WWW, path.normalize(u == '/' ? '/index.html' : u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() } s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage();
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof browser == 'function' && typeof dlStart == 'function', null, {timeout: 30000});
  await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); USER = USER || ACCTS[0]; dlStart = (o => function (u) { window.__dl = u })(dlStart); __net = 1 });
  const text = async u => { await p.evaluate(u => { closeAll(); browser(u) }, u); await p.waitForTimeout(900); let t = ''; for (const f of p.frames().slice(1)) t += await f.evaluate(() => document.body ? document.body.innerText : '').catch(() => ''); return t };
  const CODE = /function\s*\w*\s*\(|=>|setTimeout|postMessage/;
  for (const [u, want] of [['about:home', /Oracle/], ['about:downloads', /Downloads/], ['about:bookmarks', /ookmarks/], ['about:history', /istory/], ['about:safety', /./], ['https://example.com/a-file.zip', /download has started/]]) { const t = await text(u); ok(`${u}: its own words, no program text`, want.test(t) && !CODE.test(t), t.slice(-300)) }
  await p.frames().at(-1).click('text=Show it in Downloads').catch(() => 0); await p.waitForTimeout(700); let t = ''; for (const f of p.frames().slice(1)) t += await f.evaluate(() => document.body.innerText).catch(() => '');
  ok('a download just started: its link shows Downloads', /Every download is checked/.test(t), t.slice(0, 200));
  console.log(`${R.filter(Boolean).length}/${R.length} passed`); await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1) });
