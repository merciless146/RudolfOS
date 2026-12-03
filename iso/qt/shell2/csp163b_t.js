// 1.6.3 (docs/plan-1.6.3.md Part 20, item 3b): the desktop page and Oracle's own pages without 'unsafe-inline'. The page is
// served with an ENFORCED policy that runs no inline script but those the page lists by hash (its <meta name=
// "rudolf-script-hashes">, made by build19.py), its values given as rudolfd gives them now (JSON data, never a script): the page
// starts, each inline script's hash as the browser computes it is on the list, and Oracle's own pages (start page, bookmarks,
// history, search, safety, a media page, the downloads page) run and answer their links and buttons (data-u, data-act) with
// nothing reported. Run in Chromium.   node csp163b_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const html = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const HS = (/<meta name="rudolf-script-hashes" content="([^"]*)">/.exec(html) || [, ''])[1];
const POL = "script-src 'self' 'wasm-unsafe-eval' blob: " + HS + "; object-src 'none'; base-uri 'self'; report-uri /r";
const reps = [];
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0]; let b = '';
  q.on('data', d => b += d); q.on('end', () => {
    if (u == '/r') { try { reps.push(JSON.parse(b)['csp-report']) } catch (e) {} s.writeHead(204); return s.end() }
    if (u == '/') { s.writeHead(200, {'content-type': 'text/html', 'content-security-policy': POL});
      return s.end(html.replace('<head>', '<head><script type="application/json" id="rudolfd-boot">{"token":"t","base":"","boot":"uefi","media":"disk","live":0,"recovery":0,"engine":"chromium"}</script>')) }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000); s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
    const f = path.join(WWW, u); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200); return s.end(fs.readFileSync(f)) }
    s.writeHead(404); s.end() }) }).listen(8608, '127.0.0.1');
const rp = () => reps.splice(0).map(r => [r['effective-directive'], r['blocked-uri'], r['line-number'], (r['script-sample'] || '').slice(0, 50)]);
(async () => {
  ok('0. the page lists its own inline scripts by hash', /'sha256-/.test(HS), HS.slice(0, 80));
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage();
  await p.goto('http://127.0.0.1:8608/');
  const up = await p.waitForFunction(() => typeof startSearch == 'function' && window.RUDOLFD && RUDOLFD.token == 't' && typeof window.__rdlog == 'function', null, {timeout: 30000}).then(() => 1, () => 0);
  ok('1. the page starts under the policy (its values from rudolfd\'s JSON, its error reporter on)', up);
  const mine = await p.evaluate(async () => { const out = []; for (const sc of document.querySelectorAll('script:not([src])')) { const t = (sc.type || '').toLowerCase(); if (t && t != 'text/javascript' && t != 'module') continue;
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sc.textContent)); out.push("'sha256-" + btoa(String.fromCharCode(...new Uint8Array(d))) + "'") } return out });
  const miss = mine.filter(h => !HS.split(' ').includes(h));
  ok('2. every inline script of the page, hashed by the browser, is on the list (' + mine.length + ')', mine.length > 0 && !miss.length, miss);
  await p.waitForTimeout(800); ok('3. nothing reported while the page starts', !reps.length, rp());
  await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); ACCTS = [{n: 'Ann', r: 'admin', h: 'x'}]; USER = ACCTS[0] });
  // Oracle's own pages
  const pages = ['about:home', 'about:bookmarks', 'about:history', 'about:search?q=rudolf', 'about:safety', 'about:oracle', 'about:downloads', 'about:files?p=C:'];
  await p.evaluate(() => browser('about:home')); await p.waitForTimeout(1500);
  for (const u of pages) {
    await p.evaluate(u => { const W = [...document.querySelectorAll('.win.oracle')].pop(); const a = W.querySelector('input.ad,input[type=text]'); a.value = u; a.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true})) }, u); await p.waitForTimeout(1300) }
  ok('4. Oracle\'s own pages (' + pages.join(', ') + '): nothing reported (their scripts are fixed texts, listed by hash)', !reps.length, rp());
  // a page's link and button: go.js answers data-u and data-act
  const fr = () => p.frames().find(f => f.parentFrame() && /about:srcdoc/.test(f.url()));
  await p.evaluate(() => { const W = [...document.querySelectorAll('.win.oracle')].pop(); const a = W.querySelector('input.ad,input[type=text]'); a.value = 'about:files?p=C:'; a.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true})) }); await p.waitForTimeout(1200);
  const before = await p.evaluate(() => [...document.querySelectorAll('.win.oracle')].pop().querySelector('input.ad,input[type=text]').value);
  // (the frame shown in the last Oracle window: p.frames() also lists other tabs' and windows' frames)
  const fe = await p.evaluateHandle(() => { const W = [...document.querySelectorAll('.win.oracle')].pop(); return [...W.querySelectorAll('iframe')].find(f => f.offsetParent !== null && f.getClientRects().length) || null });
  const f = (fe.asElement() && await fe.asElement().contentFrame()) || fr(); let clicked = false;
  // (a real click, as a person's: it moves the focus into the page. A script's a.click() leaves it in the address bar the test
  //  typed into, and Oracle never overwrites the address bar while it has the focus, so where it went would not be shown)
  if (f) { const d = f.locator('a[data-u^="about:files"]'), a = (await d.count() ? d : f.locator('a[data-u]')).first(); clicked = await a.click({timeout: 5000}).then(() => true, () => false) }
  await p.waitForTimeout(1200);
  const after = await p.evaluate(() => [...document.querySelectorAll('.win.oracle')].pop().querySelector('input.ad,input[type=text]').value);
  ok('5. a link of Oracle\'s own page (data-u) goes where it says', clicked && after != before, {clicked, before, after});
  ok('6. ...nothing reported', !reps.length, rp());
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
