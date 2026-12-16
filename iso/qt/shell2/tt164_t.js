// 1.6.4 (docs/plan-1.6.4.md Part 1, items 1 and 3): Trusted Types, the page's one reviewed policy (desktop/tt64.js), ENFORCED.
// A. The desktop page served as rudolfd serves it: its one policy (CSP_SCRIPT, the page's hashes, CSP_REST and CSP_TT, read from
//    rudolfd.c's source), and once more with no header at all (the web edition): the page's own copy says the same. The page starts
//    with its three policies and nothing refused; a plain string at each kind of sink is refused, writes nothing and is reported; a
//    fourth policy is refused; the places converted in item 1 work.
// B. A page with Trusted Types ENFORCED and only tt64.js and sanitize59.js: what the policies make goes into the sinks, a plain string
//    is refused, no other policy can be made (a fourth, "default", or one of the three again); ttUi gives data back as text (in an
//    element and in an attribute), ttDoc cleans, ttUrl takes only the page's own a/, lib/ and blob:, ttParse reads anything inertly.
// C. The same page with no Trusted Types (Lite's and Native's WebKit): the same answers, as strings.
// Run in Chromium.   node tt164_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), DESK = path.join(ROOT, 'desktop');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const src = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd.c'), 'utf8');
const def = n => { const m = new RegExp('#define ' + n + ' ((?:"[^"]*"\\s*\\\\?\\s*)+)').exec(src); return m ? [...m[1].matchAll(/"([^"]*)"/g)].map(x => x[1]).join('') : '' };
const page = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const HS = (/<meta name="rudolf-script-hashes" content="([^"]*)">/.exec(page) || [, ''])[1];
const META = (/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(page.slice(0, 65536)) || [, ''])[1];
const TTP = def('CSP_TT');
const POL = def('CSP_SCRIPT') + ' ' + HS + '; ' + def('CSP_REST') + '; ' + TTP + '; report-uri /r';
const BOOT = '<head><script type="application/json" id="rudolfd-boot">{"token":"t","base":"","boot":"uefi","media":"disk","live":0,"recovery":0,"engine":"chromium"}</script>';
// B and C's page: tt64.js and sanitize59.js as files of their own (script-src 'self'), then the test's own script
const MINI = `<!doctype html><html><head><meta charset="utf-8"><script src="/t/tt64.js"></script><script src="/t/sanitize59.js"></script></head><body><div id=box></div></body></html>`;
const reps = [];
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0]; let b = '';
  q.on('data', d => b += d); q.on('end', () => {
    if (u == '/r') { try { reps.push(JSON.parse(b)['csp-report']) } catch (e) {} s.writeHead(204); return s.end() }
    if (u == '/') { s.writeHead(200, {'content-type': 'text/html', 'content-security-policy': POL}); return s.end(page.replace('<head>', BOOT)) }
    if (u == '/own') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(page.replace('<head>', BOOT)) }
    if (u == '/mini') { s.writeHead(200, {'content-type': 'text/html', 'content-security-policy': "script-src 'self' blob:; object-src 'none'; " + TTP + '; report-uri /r'}); return s.end(MINI) }
    if (u == '/mini-webkit') { s.writeHead(200, {'content-type': 'text/html', 'content-security-policy': "script-src 'self' blob:; object-src 'none'"}); return s.end(MINI) }
    if (u.startsWith('/t/')) { s.writeHead(200, {'content-type': 'text/javascript'}); return s.end(fs.readFileSync(path.join(DESK, path.basename(u)))) }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000); s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
    const f = path.join(WWW, u); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200, {'content-type': /\.js$/.test(f) ? 'text/javascript' : /\.html$/.test(f) ? 'text/html' : 'application/octet-stream'}); return s.end(fs.readFileSync(f)) }
    s.writeHead(404); s.end() }) }).listen(8641, '127.0.0.1');
const tt = () => reps.filter(r => /trusted-types/.test(r['effective-directive'] || r['violated-directive'] || ''));
const brief = r => [r['effective-directive'], (r['script-sample'] || '').slice(0, 50), String(r['source-file'] || '').split('/').pop() + ':' + r['line-number']];
// the questions B and C ask, the same on both
const PROBE = async () => {
  const out = {}, X = '<img src=x onerror="window.__pwn=1">"\'&<b>';
  const t = (f) => { try { return f() } catch (e) { return 'threw: ' + e.name } };
  const box = document.getElementById('box');
  out.on = TT.on;
  // ttUi: data in an element and in an attribute come out as text; a nested ttUi and an array of them stay HTML
  box.innerHTML = ttUi`<p id=a title="${X}">${X}</p>`;
  const a = box.querySelector('#a'); out.uiText = a && a.textContent === X && a.title === X && !box.querySelector('img,b') && box.children.length == 1;
  box.innerHTML = ttUi`<ul>${['x<i>', 'y'].map(v => ttUi`<li>${v}</li>`)}</ul>`;
  out.uiList = box.querySelectorAll('li').length == 2 && box.querySelector('li').textContent == 'x<i>' && !box.querySelector('i');
  box.innerHTML = ttUi`<ul>${['<li>a</li>', '<li>b</li>'].join('')}</ul>`;   // (a list joined first: a plain string, so text)
  out.uiJoined = box.querySelectorAll('li').length == 0 && box.textContent == '<li>a</li><li>b</li>';
  out.uiCall = t(() => ttUi('<b>' + X + '</b>'));
  out.uiForged = t(() => ttUi(['<b onclick=x>'], 1));
  // ttDoc: through safeHtml
  box.innerHTML = ttDoc(X + '<script>window.__pwn=2</script><a href="javascript:alert(1)">l</a><p>ok</p>');
  out.doc = !box.querySelector('script') && !box.querySelector('[onerror]') && !box.querySelector('a[href]') && box.querySelector('img') && box.textContent.includes('ok');
  docShow(box, '<style>p{color:red;position:fixed}</style><p>d</p><img src="https://example.com/x.png">');
  out.docShow = !!box.dataset.rdoc && !box.querySelector('img[src]') && !!box.querySelector('img[data-rdoc-src]');
  // safeHtml itself (ttParse inside) and ttParse of XML
  out.safe = safeHtml('<p onclick=x>p</p><script>1</script>') == '<p>p</p>';
  out.xml = t(() => ttParse('<a><b c="1"/></a>', 'application/xml').documentElement.firstChild.getAttribute('c'));
  out.parseRuns = (ttParse('<img src=x onerror="window.__pwn=3"><script>window.__pwn=4</script>'), await new Promise(r => setTimeout(r, 200)), window.__pwn || 0);
  // ttUrl: only the page's own scripts
  const U = ['/a/abc.js', 'a/abc.js', '/lib/xterm.js', 'lib/fengari-web.js', 'rudolf-sw.js', URL.createObjectURL(new Blob(['1'], {type: 'text/javascript'})),
    'https://example.com/a/x.js', '//example.com/lib/x.js', '/api/x.js', '/a/', '/a/../api/x', '/a/%2e%2e/api', 'javascript:alert(1)', 'data:text/javascript,1',
    'blob:https://example.com/0f8c2a', 'http://127.0.0.1:8642/a/x.js', '/www/x.js', '/a\\..\\x'];
  out.url = U.map(u => { const r = t(() => String(ttUrl(u))); return /^threw/.test(r) ? 0 : 1 }).join('');
  // a worker from a blob this page made, through ttUrl
  out.worker = await new Promise(res => { try { const w = new Worker(ttUrl(URL.createObjectURL(new Blob(['postMessage(6*7)'], {type: 'text/javascript'})))); w.onmessage = e => { w.terminate(); res(e.data) }; w.onerror = () => res('error') } catch (e) { res('threw: ' + e.name) } });
  // and what Trusted Types refuses (B) or lets by (C): a plain string, a fourth policy, "default", one of the three again
  out.plain = t(() => { box.innerHTML = '<b>plain</b>'; return 'went in' });
  out.empty = t(() => { box.innerHTML = ''; return 'went in' });
  out.plainUrl = t(() => { const s = document.createElement('script'); s.src = '/a/x.js'; return 'went in' });
  out.fourth = window.trustedTypes ? t(() => { trustedTypes.createPolicy('evil', {createHTML: s => s}); return 'made' }) : 'none';
  out.dflt = window.trustedTypes ? t(() => { trustedTypes.createPolicy('default', {createHTML: s => s}); return 'made' }) : 'none';
  out.again = window.trustedTypes ? t(() => { trustedTypes.createPolicy('rudolf-ui', {createHTML: s => s}); return 'made' }) : 'none';
  out.pwn = window.__pwn || 0;
  return out };
(async () => {
  ok('0. rudolfd.c\'s CSP_TT: require-trusted-types-for \'script\', and only the three policies (no default, no \'allow-duplicates\')',
    TTP == "require-trusted-types-for 'script'; trusted-types rudolf-doc rudolf-ui rudolf-url", TTP);
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  // ---- A. the desktop page, Trusted Types enforced
  ok('0b. the page\'s own copy of the policy has it too, and rudolfd.c sends it in its one enforced policy (no report-only header left)',
    META.endsWith('; ' + TTP) && /"Content-Security-Policy: " CSP_SCRIPT "%s; " CSP_REST "; " CSP_TT "%s; report-uri/.test(src) && !/"Content-Security-Policy-Report-Only/.test(src), META.slice(-200));
  const SINKS = () => { const o = {}, T = '<b id=ttx>plain</b>', t = (n, f) => { try { f(); o[n] = 'went in' } catch (e) { o[n] = e.name } };
    const d = document.createElement('div'); document.body.appendChild(d);
    t('innerHTML', () => { d.innerHTML = T }); t('empty', () => { d.innerHTML = '' }); t('outerHTML', () => { const x = document.createElement('i'); d.appendChild(x); x.outerHTML = T });
    t('insertAdjacentHTML', () => d.insertAdjacentHTML('beforeend', T)); t('parseFromString', () => new DOMParser().parseFromString(T, 'text/html'));
    t('srcdoc', () => { const f = document.createElement('iframe'); f.srcdoc = T }); t('setAttribute srcdoc', () => document.createElement('iframe').setAttribute('srcdoc', T));
    t('fragment', () => document.createRange().createContextualFragment(T)); t('document.write', () => document.write(T));
    t('insertHTML', () => { d.contentEditable = 'true'; d.focus(); document.execCommand('insertHTML', false, T) });
    t('script src', () => { document.createElement('script').src = '/a/x.js' }); t('script text', () => { document.createElement('script').textContent = 'window.__pwn=1' });
    t('worker', () => new Worker('/a/x.js')); t('handler', () => d.setAttribute('onclick', 'window.__pwn=1'));
    t('a fourth policy', () => trustedTypes.createPolicy('evil', {createHTML: s => s})); t('a default policy', () => trustedTypes.createPolicy('default', {createHTML: s => s}));
    t('one of the three again', () => trustedTypes.createPolicy('rudolf-ui', {createHTML: s => s}));
    o.left = document.querySelectorAll('#ttx').length; d.innerHTML = ttUi`<i>made by ttUi</i>`; o.ui = d.textContent; d.remove(); o.pwn = window.__pwn || 0; return o };
  const desk = async url => { const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message))); reps.length = 0;
    await p.goto('http://127.0.0.1:8641' + url);
    const up = await p.waitForFunction(() => typeof safeHtml == 'function' && typeof wordpro == 'function' && window.RUDOLFD && RUDOLFD.token == 't', null, {timeout: 30000}).then(() => 1, () => 0);
    await p.waitForTimeout(800); return {p, errs, up, a0: await p.evaluate(() => ({on: TT.on, why: TT.why}))} };
  const refused = o => Object.entries(o).filter(([k, v]) => !['left', 'ui', 'pwn'].includes(k) && !/Error$/.test(v)).map(([k]) => k);
  const {p, errs, up, a0} = await desk('/');
  ok('1. the desktop page starts with Trusted Types enforced: its three policies made (TT.on), none refused', up && a0.on && !a0.why, a0);
  ok('2. ...and nothing the page does as it starts is refused or reported', !tt().length && !errs.some(e => /TrustedHTML|Trusted Type/i.test(e)), {r: tt().map(brief).slice(0, 5), errs: errs.slice(0, 3)});
  reps.length = 0;
  const a3 = await p.evaluate(SINKS); await p.waitForTimeout(600);
  ok('3. a plain string is refused at every sink (innerHTML, an empty one too, outerHTML, insertAdjacentHTML, parseFromString, srcdoc, a fragment, document.write, insertHTML, a script\'s address and text, a worker, a handler), and so is a fourth policy; nothing of it is in the page, nothing ran; ttUi\'s still goes in',
    !refused(a3).length && a3.left === 0 && !a3.pwn && a3.ui == 'made by ttUi', {in: refused(a3), a3});
  const k = tt(), smp = k.find(r => r['effective-directive'] == 'require-trusted-types-for');
  ok('4. ...each reported as refused (enforced), the sink named before a "|" (what rudolfd keeps of it)', k.some(r => r['effective-directive'] == 'trusted-types') && k.every(r => r.disposition == 'enforce') && k.some(r => /^Element innerHTML\|/.test(r['script-sample'] || '')) && k.filter(r => r['effective-directive'] == 'require-trusted-types-for').length >= 10, {n: k.length, smp, r: k.map(brief)});
  { const w = await desk('/own'), o = await w.p.evaluate(SINKS); await w.p.close();
    ok('4b. with no header (the web edition), the page\'s own copy alone refuses the same; the page starts clean', w.up && w.a0.on && !w.errs.some(e => /Trusted/i.test(e)) && !refused(o).length && o.left === 0 && !o.pwn && o.ui == 'made by ttUi', {a0: w.a0, errs: w.errs.slice(0, 3), in: refused(o)}) }
  // the places converted in item 1: they work, and none of them is reported
  reps.length = 0;
  const a5 = await p.evaluate(async () => { const o = {};
    const box = document.createElement('div'); document.body.appendChild(box); docShow(box, '<p>doc</p>'); o.doc = box.textContent;
    o.luau = await new Promise(res => { try { const w = luauWorker(); w.terminate(); res('ok') } catch (e) { res(String(e)) } });
    try { await lazyApp('sheet'); o.lazy = 'ok' } catch (e) { o.lazy = String(e) }
    return o });
  await p.waitForTimeout(600);
  const conv = tt().filter(r => /HTMLScriptElement src|Worker constructor/.test(r['script-sample'] || '') || /sanitize59|docShow/.test(r['script-sample'] || ''));
  ok('5. the places converted here report nothing: docShow (ttDoc, and safeHtml\'s parse through ttParse), Luau\'s worker and a lazy app\'s script (ttUrl)',
    a5.doc == 'doc' && a5.luau == 'ok' && a5.lazy == 'ok' && !conv.length && !tt().some(r => /^(TrustedHTML|DOMParser)/.test(r['script-sample'] || '') && /parseFromString/.test(r['script-sample'] || '')), {a5, r: tt().map(brief).slice(0, 8)});
  await p.close();
  // ---- B. Trusted Types enforced (tt64.js and sanitize59.js alone)
  reps.length = 0;
  const q = await b.newPage(); const qe = []; q.on('pageerror', e => qe.push(String(e.message)));
  await q.goto('http://127.0.0.1:8641/mini'); await q.waitForFunction(() => typeof TT == 'object' && typeof safeHtml == 'function');
  const B = await q.evaluate(PROBE);
  ok('6. enforced: the three policies made (TT.on)', B.on === true, B);
  ok('7. ttUi: data comes out as text, in an element and in a quoted attribute (& < > " \' escaped); nothing of it runs', B.uiText && !B.pwn, B);
  ok('8. ttUi: a nested ttUi and an array of them stay HTML; a list joined first is a plain string, so text', B.uiList && B.uiJoined, B);
  ok('9. ttUi refuses being called with a string, and with an array that is not a template\'s', /^threw: TypeError/.test(B.uiCall) && /^threw: TypeError/.test(B.uiForged), B);
  ok('10. ttDoc is safeHtml: no script, no handler, no javascript: link; docShow\'s document mode holds its internet pictures', B.doc && B.docShow, B);
  ok('11. safeHtml works enforced (its parse through ttParse); ttParse reads XML too, and nothing it parses runs', B.safe && B.xml == '1' && !B.parseRuns, B);
  ok('12. ttUrl: the page\'s a/, lib/, rudolf-sw.js and a blob: it made; never another site, /api/, a/ itself, dot segments, javascript:, data:, another origin\'s blob:, another port, another folder', B.url == '111111' + '000000000000', B.url);
  ok('13. a worker from a blob the page made starts through ttUrl', B.worker === 42, B.worker);
  ok('14. enforced: a plain string at innerHTML (an empty one too) and at a script\'s src is refused', /^threw: TypeError/.test(B.plain) && /^threw/.test(B.plainUrl) && /^threw|went in/.test(B.empty), B);
  ok('15. enforced: no fourth policy, no "default", none of the three made again', /^threw/.test(B.fourth) && /^threw/.test(B.dflt) && /^threw/.test(B.again), B);
  ok('16. nothing ran, no error in the page', !B.pwn && !qe.length, qe);
  await q.close();
  // ---- C. no Trusted Types (WebKit): the same answers
  const w = await b.newPage(); const we = []; w.on('pageerror', e => we.push(String(e.message)));
  await w.addInitScript(() => { try { delete window.trustedTypes; Object.defineProperty(window, 'trustedTypes', {value: undefined, configurable: true}) } catch (e) {} });
  await w.goto('http://127.0.0.1:8641/mini-webkit'); await w.waitForFunction(() => typeof TT == 'object' && typeof safeHtml == 'function');
  const C = await w.evaluate(PROBE);
  ok('17. without Trusted Types (Lite, Native): ttUi, ttDoc, ttParse and safeHtml give the same answers, as strings', C.on === false && C.uiText && C.uiList && C.uiJoined && C.doc && C.docShow && C.safe && C.xml == '1' && !C.parseRuns, C);
  ok('18. ...ttUi still refuses a string, ttUrl the same addresses', /^threw: TypeError/.test(C.uiCall) && /^threw: TypeError/.test(C.uiForged) && C.url == B.url && C.worker === 42, C);
  ok('19. ...nothing ran, no error', !C.pwn && !we.length, we);
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
