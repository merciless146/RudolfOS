// 1.6.3 (docs/plan-1.6.3.md Part 20, item 3d): the second wall. The desktop page served as rudolfd serves it now: its strict
// Content-Security-Policy ENFORCED (rudolfd.c's CSP_SCRIPT and CSP_REST, read from its source, with the page's own hashes), the
// page's own copy (its <meta http-equiv>, made by build19.py) saying the same, its values as rudolfd's JSON. Then safeHtml, the
// first wall, deliberately WEAKENED in this test only (it gives back what it is given), and documents carrying scripts, inline
// handlers, javascript: links, srcdoc frames and another site's script shown in the page and opened in WordPro: none of them
// runs, and what was stopped is reported. Also refused: eval in each form, an inline script element the page's own code would
// add, and a javascript: address. Run in Chromium.   node csp163d_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const src = fs.readFileSync(path.join(__dirname, '../../sys/rudolfd.c'), 'utf8');
const def = n => { const m = new RegExp('#define ' + n + ' ((?:"[^"]*"\\s*\\\\?\\s*)+)').exec(src); return m ? [...m[1].matchAll(/"([^"]*)"/g)].map(x => x[1]).join('') : '' };
// (1.6.4 Part 1, item 3: Trusted Types, the third wall, taken out here, so what this test asks is the second wall's alone: without
// it a plain string reaches the sinks again, as from a place the third wall missed; tt164_t.js and ttframe164_t.js are the third's)
const BUILT = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8'), page = BUILT.replace('; ' + def('CSP_TT') + '">', '">');
const HS = (/<meta name="rudolf-script-hashes" content="([^"]*)">/.exec(page) || [, ''])[1];
const META = (/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(BUILT.slice(0, 65536)) || [, ''])[1];
// (as rudolfd's serve_index sends it: CSP_SCRIPT, the page's hashes, CSP_REST, the reports to csp/report; 'report-sample' only so the
// test can say which script was stopped)
const POL = def('CSP_SCRIPT').replace("script-src ", "script-src 'report-sample' ") + ' ' + HS + '; ' + def('CSP_REST') + '; report-uri /r';
const BOOT = '<head><script type="application/json" id="rudolfd-boot">{"token":"t","base":"","boot":"uefi","media":"disk","live":0,"recovery":0,"engine":"chromium"}</script>';
const reps = [], other = [];
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0]; let b = '';
  q.on('data', d => b += d); q.on('end', () => {
    if (u == '/r') { try { reps.push(JSON.parse(b)['csp-report']) } catch (e) {} s.writeHead(204); return s.end() }
    if (u == '/') { s.writeHead(200, {'content-type': 'text/html', 'content-security-policy': POL}); return s.end(page.replace('<head>', BOOT)) }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000); s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
    const f = path.join(WWW, u); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200, {'content-type': /\.js$/.test(f) ? 'text/javascript' : /\.html$/.test(f) ? 'text/html' : 'application/octet-stream'}); return s.end(fs.readFileSync(f)) }
    s.writeHead(404); s.end() }) }).listen(8617, '127.0.0.1');
// another site (another port is another origin): its script must not load into the page
const osrv = http.createServer((q, s) => { other.push(q.url); s.writeHead(200, {'content-type': 'text/javascript', 'access-control-allow-origin': '*'}); s.end("top.__pwn('other-site')") }).listen(8618, '127.0.0.1');
const rp = () => reps.splice(0).map(r => [r['effective-directive'], r['blocked-uri'], (r['script-sample'] || '').slice(0, 40)]);
const c = id => `top.__pwn('${id}')`;
const DOC = [`<h1>A document</h1><p>text</p>`, `<script>${c('script')}</script>`, `<img src=x onerror="${c('img-onerror')}">`, `<svg onload="${c('svg-onload')}"></svg>`,
  `<div onmouseover="${c('mouseover')}" id=mo style="width:50px;height:20px">hover</div>`, `<a id=jl href="javascript:${c('js-link')}">link</a>`,
  `<iframe srcdoc="<script>${c('srcdoc')}</script>"></iframe>`, `<script src="http://127.0.0.1:8618/x.js"></script>`,
  `<body onload="${c('body-onload')}">`, `<details open ontoggle="${c('ontoggle')}"><summary>s</summary></details>`, `<form action="javascript:${c('form')}"><button id=fb>go</button></form>`].join('');
(async () => {
  ok('0. rudolfd\'s policy has no \'unsafe-inline\' or \'unsafe-eval\', and the page\'s own copy says the same (with its hashes)',
    def('CSP_SCRIPT') && !/'unsafe-inline'|'unsafe-eval'/.test(def('CSP_SCRIPT') + def('CSP_REST')) && /^script-src 'self' 'wasm-unsafe-eval' blob: 'sha256-/.test(META) && !/'unsafe-inline'|'unsafe-eval'/.test(META)
    && META.includes(HS) && def('CSP_REST').split(';').map(x => x.trim()).filter(x => !/^frame-ancestors/.test(x)).every(x => META.includes(x)) && META.endsWith('; ' + def('CSP_TT')) && page.length == BUILT.length - def('CSP_TT').length - 2, {META: META.slice(0, 200)});
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e.message)));
  await p.goto('http://127.0.0.1:8617/');
  const up = await p.waitForFunction(() => typeof safeHtml == 'function' && typeof wordpro == 'function' && window.RUDOLFD && RUDOLFD.token == 't', null, {timeout: 30000}).then(() => 1, () => 0);
  await p.waitForTimeout(800);
  ok('1. the page starts under the enforced policy, nothing reported', up && !reps.length, rp());
  await p.evaluate(() => { window.__hit = []; window.__pwn = id => window.__hit.push(id);
    try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); ACCTS = [{n: 'Ann', r: 'admin', h: 'x'}]; USER = ACCTS[0] });
  // the first wall taken down, in this test only
  const weak = await p.evaluate(() => { window.safeHtml = h => String(h); window.safeClean = r => r; return safeHtml(`<img src=x onerror="top.__pwn('w')"><script>1</script>`) });
  ok('2. safeHtml weakened (the test\'s own: it now lets scripts and handlers through)', /onerror=/.test(weak) && /<script>/.test(weak), weak);
  // a document shown in the page (docShow: WordLite, viewers) with everything in it
  await p.evaluate(h => { const d = document.createElement('div'); d.id = 'wall'; document.body.appendChild(d); docShow(d, h) }, DOC); await p.waitForTimeout(600);
  const there = await p.evaluate(() => { const d = document.getElementById('wall'); return {scripts: d.querySelectorAll('script').length, handlers: [...d.querySelectorAll('*')].filter(e => [...e.attributes].some(a => /^on/i.test(a.name))).length} });
  ok('3. the weakened sanitizer let the document\'s scripts and handlers into the page (' + there.scripts + ' scripts, ' + there.handlers + ' handlers)', there.scripts >= 2 && there.handlers >= 4, there);
  await p.hover('#mo').catch(() => {}); await p.click('#jl').catch(() => {}); await p.click('#fb').catch(() => {}); await p.waitForTimeout(800);
  let hit = await p.evaluate(() => window.__hit.splice(0));
  ok('4. ...yet nothing of it ran: no script, handler (error, load, hover, toggle), javascript: link or form, srcdoc frame', !hit.length, hit);
  // (innerHTML never runs a <script>, with or without a policy: a gap that inserts a document as a fragment would, so that too)
  await p.evaluate(h => { const d = document.createElement('div'); d.id = 'wall2'; document.body.appendChild(d); d.appendChild(document.createRange().createContextualFragment(safeHtml(h))) }, DOC.replace(/id=(mo|jl|fb)/g, 'id=$1-2'));
  await p.waitForTimeout(800); hit = hit.concat(await p.evaluate(() => window.__hit.splice(0)));
  ok('5. ...nor of the same inserted as a fragment (where a <script> would run): no script ran, another site\'s script never loaded', !hit.length && !other.length, {hit, other});
  const r1 = rp(); const dirs = new Set(r1.map(x => x[0]));
  ok('6. ...and the policy reported what it stopped (inline scripts, handlers, the other site\'s script)', dirs.has('script-src-elem') && dirs.has('script-src-attr') && r1.some(x => /8618/.test(x[1])), r1);
  // WordPro, opening a file with the same document
  await p.evaluate(h => { node(['C:']).wall = {}; node(['C:', 'wall'])['W.DOC'] = h; fsSave(); wordpro(['C:', 'wall', 'W.DOC']) }, DOC); await p.waitForTimeout(1500);
  hit = await p.evaluate(() => window.__hit.splice(0));
  const wp = await p.evaluate(() => !!document.querySelector('.win .wp-ed, .win [contenteditable]'));
  ok('7. WordPro opening the document with the weakened sanitizer: it opens, nothing runs', wp && !hit.length, {wp, hit});
  rp();
  // eval in each form, an inline script element made by the page's code, a javascript: address: refused (each tried later, outside the test's own evaluation)
  await p.evaluate(() => { setTimeout(() => {
    try { eval("top.__pwn('eval')") } catch (e) { window.__hit.push('x-eval:' + e.name) }
    try { new Function("top.__pwn('Function')")() } catch (e) { window.__hit.push('x-Function:' + e.name) }
    try { setTimeout("top.__pwn('setTimeout-string')", 0) } catch (e) { window.__hit.push('x-setTimeout:' + e.name) }
    const s = document.createElement('script'); s.textContent = "top.__pwn('script-element')"; document.body.appendChild(s);
    const f = document.createElement('iframe'); f.src = "javascript:top.__pwn('js-frame')"; document.body.appendChild(f);
    const d = document.createElement('div'); d.innerHTML = `<img src=x onerror="top.__pwn('innerHTML')">`; document.body.appendChild(d) }, 50) });
  await p.waitForTimeout(800);
  hit = await p.evaluate(() => window.__hit.splice(0));
  ok('8. eval, Function, setTimeout with a string, an added inline script, a javascript: frame, an innerHTML handler: none runs (eval and Function throw)',
    hit.length == 2 && hit.includes('x-eval:EvalError') && hit.includes('x-Function:EvalError'), hit);
  const r2 = rp();
  ok('9. ...each reported', r2.some(x => x[0] == 'script-src' && /eval/.test(x[1])) && r2.some(x => x[0] == 'script-src-elem') && r2.some(x => x[0] == 'script-src-attr'), r2);
  // the page still works: its own code, Luau's WebAssembly allowed
  const wasm = await p.evaluate(() => WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0])).then(() => 'ok', e => e.name));
  ok('10. WebAssembly still compiles (\'wasm-unsafe-eval\', for Luau)', wasm == 'ok', wasm);
  ok('11. no page errors from the page\'s own code', !errs.filter(e => !/__pwn|EvalError|Content Security Policy/.test(e)).length, errs);
  await b.close(); srv.close(); osrv.close();
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1) });
