// 1.6.3 (Part 20 item 7's follow-up; the Oracle file check's red, 2026-12-03): a web page saved to C:, shown in Oracle from its own
// address (/sp/ID/, served by rudolfd's own code: host/fixtures/savedapi.c), keeps what Oracle's own pages have: a tel: link clicked
// asks how to call it (Oracle's tel: script goes with the page's copy; QEMU's 3c: "None" since item 7); its frame gets the 1.6.0 owner
// refresh on load (Rudolf's Chromium 158 left a fresh window's frame on "Opening PAGE.HTML…": QEMU's 3a); and anything else the
// page's own script posts to the desktop (go to an address, open an app) is not taken. The page on C: stays as it is.
// In Chromium, the desktop's page under its enforced policy.   node orasaved163_t.js [CHROME]   (build the page first)
const {chromium} = require('playwright'); const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const TOP = path.join(__dirname, '../../..'), WWW = path.join(TOP, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const PORT = 8618, O = 'http://127.0.0.1:' + PORT;
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'sp163-')), RUN = path.join(T, 'run'); fs.mkdirSync(RUN);
cp.execFileSync('gcc', ['-O1', '-w', ...(process.env.ZINC ? ['-I' + process.env.ZINC] : []), `-DRUN="${RUN}"`, `-DSP_ORIGINS="${O}"`, '-o', path.join(T, 'api'), path.join(TOP, 'iso/qt/host/fixtures/savedapi.c'), '-lz']);
const api = (...a) => cp.execFileSync(path.join(T, 'api'), a).toString('latin1');
fs.writeFileSync(path.join(RUN, 'home-session'), 'ann\n');
const hs = h => (/<meta name="rudolf-script-hashes" content="([^"]*)">/.exec(h) || [, ''])[1];
const POL = h => "script-src 'self' 'wasm-unsafe-eval' blob: " + hs(h) + "; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; " +
  "form-action 'self'; img-src 'self' data: blob: https: http:; media-src 'self' data: blob: https: http:; font-src 'self' data: blob:; worker-src 'self' blob:; report-uri /r";
const BOOT = '<head><script type="application/json" id="rudolfd-boot">{"token":"SECRET-TOKEN","base":"","boot":"uefi","media":"disk","live":0,"recovery":0,"engine":"chromium"}</script>';
const page = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const hits = [], reps = [], sp = [];
const srv = http.createServer((q, s) => { const [u, qs] = q.url.split('?'); const ch = [];
  q.on('data', d => ch.push(d)); q.on('end', () => { const b = Buffer.concat(ch);
    if (u == '/r') { try { reps.push(JSON.parse(b)['csp-report']) } catch (e) {} s.writeHead(204); return s.end() }
    if (u == '/') { if (q.headers['sec-fetch-dest'] != 'document' || q.headers['sec-fetch-site'] == 'cross-site') hits.push('desk page ' + (q.headers.origin || '')); s.writeHead(200, {'content-type': 'text/html', 'content-security-policy': POL(page)}); return s.end(page.replace('<head>', BOOT)) }
    if (u.startsWith('/sp/')) { sp.push(u); s.socket.end(Buffer.from(api('serve', u), 'latin1')); return }
    if (u.startsWith('/api/oracle/saved/')) { if (q.headers['x-rudolf-token'] != 'SECRET-TOKEN') { s.writeHead(403); return s.end() }
      const f = path.join(T, 'body'); fs.writeFileSync(f, b); const o = api('post', u.slice(18), qs || '', f);
      s.writeHead(+o.slice(0, o.indexOf('|')).split(' ')[1] || 500, {'content-type': 'application/json'}); return s.end(o.slice(o.indexOf('|') + 1)) }
    if (u.startsWith('/api/')) { if (q.headers['x-rudolf-token'] != 'SECRET-TOKEN') { hits.push('api without the token ' + u); s.writeHead(403); return s.end('{"ok":false}') }
      if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000); s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
    if (u.startsWith('/leak')) { hits.push('desk ' + u); s.writeHead(200, {'access-control-allow-origin': '*'}); return s.end('x') }
    const f = path.join(WWW, u); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200, {'content-type': /\.js$/.test(f) ? 'text/javascript' : /\.html$/.test(f) ? 'text/html' : 'application/octet-stream'}); return s.end(fs.readFileSync(f)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
// the saved page: a tel: link, and its own script trying the desktop's messages once it has loaded
const PAGE = `<!doctype html><html><head><title>Call me</title></head><body style="font:16px Arial;margin:0"><a id="c" href="tel:5551234567" style="display:block;padding:120px 20px;font-size:28px;background:#fef3c7">Call this number</a>
<script>setTimeout(()=>{parent.postMessage({go:'about:oracle'},'*');parent.postMessage({act:'app',v:'media'},'*');parent.postMessage({act:'ext',v:'https://example.com/'},'*');document.title='sent'},1200)<\/script></body></html>`;
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  const p = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  await p.goto(O + '/');
  const up = await p.waitForFunction(() => typeof savedPageOpen == 'function' && typeof browser == 'function' && typeof telOpen == 'function' && window.RUDOLFD && typeof fs == 'object', null, {timeout: 60000}).then(() => 1, () => 0);
  ok('0. the desktop starts under its enforced policy, with the item\'s code', up);
  await p.evaluate(pg => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); wins.slice().forEach(w => w.close()); USER = USER || ACCTS[0];
    S.telApp = ''; fs['C:'].CALLS = {'CALL-ME.HTML': pg}; window.__ext = []; window.open = u => { __ext.push(String(u)); return null } }, PAGE);
  // a fresh window, as File Explorer's double-click opens one; the frame's owner refreshes counted while it shows the saved page
  await p.evaluate(() => { wins.slice().forEach(w => w.close()); openPath(['C:', 'CALLS', 'CALL-ME.HTML']); const W = wins.filter(w => w.body && w.body.querySelector('.otabs')).pop();
    const f = [...W.body.querySelectorAll('.fh iframe')].find(f => f.style.display == 'block'); window.__mw = 0;
    new MutationObserver(m => m.forEach(x => { if (x.attributeName == 'marginwidth' && /^\/sp\//.test(f.getAttribute('src') || '')) __mw++ })).observe(f, {attributes: true}) });
  const at = await p.waitForFunction(() => [...document.querySelectorAll('.win iframe')].some(f => /^\/sp\/[0-9a-f]{32}\/call-me\.html$/.test(f.getAttribute('src') || '')), null, {timeout: 15000}).then(() => 1, () => 0);
  // (the frame is not looked into: Rudolf's Chromium 158 and Playwright lose track of it now and then while it is drawn; its load is
  // seen by the owner refreshes, the page's script has 1.2 s to post, the link is clicked with the pointer, as in QEMU's check)
  await p.waitForFunction(() => __mw >= 2, null, {timeout: 15000}).catch(() => 0); await p.waitForTimeout(2500);
  const box = await (await p.evaluateHandle(() => [...document.querySelectorAll('.win iframe')].find(f => /^\/sp\//.test(f.getAttribute('src') || '')))).asElement()?.boundingBox();
  ok('1. the saved page opens in Oracle from its own address (/sp/ID/call-me.html)', at && box && sp.some(u => /^\/sp\/[0-9a-f]{32}\/call-me\.html$/.test(u)), sp);
  ok('2. its frame gets the owner refresh on load, as Oracle\'s srcdoc pages do (Chromium 158\'s blank frame)', await p.evaluate(() => __mw) >= 2, await p.evaluate(() => __mw));
  const after = await p.evaluate(() => { const W = wins.filter(w => w.body && w.body.querySelector('.otabs')).pop(); return {ad: W.body.querySelector('.ad').value, media: wins.some(w => w.tb && w.tb.title == 'Media Player'), ext: __ext} });
  ok('3. the page\'s own script posting to the desktop is not taken: no address change, no app opened, nothing opened outside', /CALL-ME\.HTML$/i.test(after.ad) && !after.media && !after.ext.length, after);
  if (box) await p.mouse.click(box.x + 140, box.y + 60);
  let dlg = null; for (let i = 0; i < 20 && !dlg; i++) { dlg = await p.evaluate(() => { const d = document.querySelector('.rmodal [aria-label="Call a phone number"]'); return d ? d.innerText.slice(0, 400) : null }); if (!dlg) await p.waitForTimeout(250) }
  ok('4. its tel: link clicked: the desktop asks how to call it (5551234567)', dlg && /5551234567/.test(dlg) && /Copy the number/.test(dlg), dlg);
  await p.evaluate(() => document.querySelectorAll('.rmodal').forEach(o => o.remove()));
  const onC = await p.evaluate(() => fs['C:'].CALLS['CALL-ME.HTML']);
  ok('5. the page on C: is unchanged (Oracle\'s scripts are only in the copy shown)', onC == PAGE, onC.slice(-200));
  const files = fs.readdirSync(path.join(RUN, 'sp')).map(d => path.join(RUN, 'sp', d, 'call-me.html')).filter(f => fs.existsSync(f));
  ok('6. ...and the copy rudolfd serves is the page with Oracle\'s two scripts after it', files.length == 1 && fs.readFileSync(files[0], 'utf8').startsWith(PAGE) && /tel:/.test(fs.readFileSync(files[0], 'utf8').slice(PAGE.length)), files);
  ok('7. the desktop\'s own policy reported nothing, no page errors', !reps.length && !errs.length, [reps.map(x => [x['effective-directive'], x['blocked-uri']]), errs]);
  await b.close(); srv.close(); fs.rmSync(T, {recursive: true, force: true});
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
