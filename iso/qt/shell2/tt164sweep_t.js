// 1.6.4 (docs/plan-1.6.4.md Part 1, item 3): the desktop page as rudolfd serves it, Trusted Types enforced, opened everywhere: every Settings
// page, every app, a document, a page in a frame of its own, a PDF, Luau, Lua, a lazy app (tt164_steps.js; iso/qt/webkit/tt164_ci.py takes
// the same steps on Lite's WebKit). Nothing is refused, and no page error names Trusted Types.
//   node tt164sweep_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), PORT = 8657, STEPS = require('./tt164_steps.js');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 1200) : '')) };
const src = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd.c'), 'utf8');
const def = n => { const m = new RegExp('#define ' + n + ' ((?:"[^"]*"\\s*\\\\?\\s*)+)').exec(src); return m ? [...m[1].matchAll(/"([^"]*)"/g)].map(x => x[1]).join('') : '' };
const page = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8'), HS = (/<meta name="rudolf-script-hashes" content="([^"]*)">/.exec(page) || [, ''])[1];
const H = "'sha256-" + require('crypto').createHash('sha256').update(STEPS).digest('base64') + "'";   // (the test's own script, by hash)
const POL = def('CSP_SCRIPT') + ' ' + HS + ' ' + H + '; ' + def('CSP_REST') + '; ' + def('CSP_TT');
const BOOT = '<head><script type="application/json" id="rudolfd-boot">{"token":"t","base":"","boot":"uefi","media":"disk","live":0,"recovery":0,"engine":"chromium"}</script><script>' + STEPS + '</script>';
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); const send = (t, x, h) => { s.writeHead(200, Object.assign({'content-type': t}, h || {})); s.end(x) };
  if (u == '/') return send('text/html', page.replace('<head>', () => BOOT), {'content-security-policy': POL});
  if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => send('application/json', '{"ok":true,"events":""}'), 20000); return send('application/json', '{"ok":true}') }
  const f = path.join(WWW, path.normalize(u)); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) return send(/\.m?js$/.test(f) ? 'text/javascript' : /\.html$/.test(f) ? 'text/html' : /\.wasm$/.test(f) ? 'application/wasm' : 'application/octet-stream', fs.readFileSync(f));
  s.writeHead(404); s.end() }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage();
  await p.route(u => !u.href.startsWith(`http://127.0.0.1:${PORT}/`) && /^https?:/.test(u.href), r => r.abort());
  const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 300)));
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof lazyApp == 'function' && typeof APPS == 'object' && typeof SETPAGES == 'object' && window.RUDOLFD, null, {timeout: 30000}); await p.waitForTimeout(1000);
  await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }) });
  const o = await p.evaluate(() => __tt164(__TTPDF)).catch(e => ({err: String(e)}));
  require('./tt164_check.js')(ok, o, errs);
  await b.close(); srv.close(); console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('FAIL ran - ' + e.stack); process.exit(1) });
