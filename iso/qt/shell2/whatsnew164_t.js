// 1.6.4 stable: What's new shows whole sentences and the short list for people. Each entry was cut at its first line in the CHANGELOG, and
// the update's own words ("Summary:") too. Checked: the CHANGELOG as the release reads it (ci_release.sh's and rudolf-release3.yml's awk),
// and the desktop page's list (devices26.js), in Chromium.
//   node whatsnew164_t.js [CHROME] [PICTURE.png]     (port 8620; build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), CL = path.join(ROOT, 'CHANGELOG.md');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const VER = fs.readFileSync(path.join(ROOT, 'iso/VERSION'), 'utf8').trim();
const awkOf = (f, re) => { const m = re.exec(fs.readFileSync(path.join(ROOT, f), 'utf8')); if (!m) throw Error('no awk in ' + f); return m[1] };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(WWW, path.normalize(u == '/' ? '/index.html' : u));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, f.endsWith('.html') ? {'content-type': 'text/html'} : {}); fs.createReadStream(f).pipe(s) }).listen(8620, '127.0.0.1');
(async () => {
  const sum = cp.execFileSync('awk', ['-v', 'v=' + VER, awkOf('iso/systools/ci_release.sh', /SUM=\$\(awk -v v="\$\(cat VERSION\)" '([^']+)'/), CL], {encoding: 'utf8'}).trim();
  ok("1. the update's own words are a whole sentence and fit the release list's 290 characters", /[.]$/.test(sum) && (VER + ': ' + sum).length <= 290, sum);
  const notes = cp.execFileSync('awk', ['-v', 'v=' + VER, awkOf('.github/workflows/rudolf-release3.yml', /echo "## What's new"; awk -v v="[^\n]*?" '([^']+)'/), CL], {encoding: 'utf8', maxBuffer: 1e8}).trim().split('\n');
  ok("2. the release's page: the short list, each entry whole, none of the full log", notes.length > 5 && notes.length < 60 && notes.every(l => /^- .*[.]$/.test(l)), [notes.length, notes.filter(l => !/[.]$/.test(l))]);
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  const p = await (await b.newContext({viewport: {width: 1100, height: 900}})).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack.slice(0, 300)));
  await p.goto('http://127.0.0.1:8620/'); await p.waitForFunction(() => typeof changesHtml == 'function' && typeof whatsNew == 'function', null, {timeout: 30000});
  const v = await p.evaluate(ver => { const all = changesParse(), m = all.find(x => x.ver == ver); return {n: m.items.length, sum: m.summary, date: m.date, old: all.slice(1).filter(x => /^1\.6\.\d+$/.test(x.ver)).map(x => [x.ver, x.date, x.summary, x.items.length, x.items[0].length])} }, VER);
  ok('3. the page has the same list and the same words', v.n == notes.length && v.sum == sum, v);
  ok('4. no released version still says "in progress" (the newest may: it is the betas\')', v.old.length > 3 && v.old.every(o => !/progress/i.test(o[1]) && !/^In progress/.test(o[2])), v);
  const h = await p.evaluate(ver => { const d = document.createElement('div'); d.innerHTML = changesHtml([ver]); return {li: d.querySelectorAll('li').length, stars: /\*\*/.test(d.textContent), b: d.querySelectorAll('li b').length} }, VER);
  ok('5. drawn: an entry a line, its bold words bold, no asterisks shown', h.li == notes.length && !h.stars && h.b >= h.li, h);
  const w = await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = changesHtml(['1.6.3']); const l = [...d.querySelectorAll('li')].map(x => x.textContent); return l.find(x => /workspace preview and dragging/.test(x)) || '' });
  ok('6. an older entry over several lines is whole', w.length > 200, w);
  const x = await p.evaluate(() => { const d = document.createElement('div'); d.innerHTML = ttUi`<p>${changesInline('a **<img src=x onerror=1>** `<b>c</b>` d')}</p>`; return {img: d.querySelectorAll('img').length, t: d.textContent} });
  ok('7. markup in an entry is shown as text', x.img == 0 && x.t == 'a <img src=x onerror=1> <b>c</b> d', x);
  if (process.argv[3]) { await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); wins.slice().forEach(w => w.close()); USER = USER || ACCTS[0]; whatsNew() }); await p.waitForTimeout(700); await p.screenshot({path: process.argv[3]}) }
  ok('8. no error in the page', !errs.length, errs);
  await b.close(); srv.close(); srv.closeAllConnections && srv.closeAllConnections(); console.log(`${R.filter(Boolean).length}/${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('ERROR', e.stack); process.exit(1) });
