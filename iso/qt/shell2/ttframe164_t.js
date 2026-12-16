// 1.6.4 (docs/plan-1.6.4.md Part 1, item 4): frames of their own under Trusted Types, enforced (as rudolfd serves the page since item 3).
// A. tt64.js alone: ttFrame fills only a sandboxed frame with an origin of its own (no sandbox, allow-same-origin, a way out of the
//    frame, another element: refused, nothing written), ttInert only an element of a parsed, inert document, ttModule only runs a file
//    of the page's own a/ it read itself; the same on WebKit.
// B. the frames' own policy (frames63/frame-tt.js): a script of a frame the desktop drew is refused a plain string as the page is; ftShow
//    shows HTML that came as text with nothing in it that runs or loads a page.
// C. the desktop page with the strict policy and Trusted Types both enforced: Oracle's start page, its Dark pages, a page on C:, the
//    Wikipedia, map, web search and Extensions pages with their own scripts (the sites stood in), reader mode (an article short enough
//    for Readability's second look, and one with <noscript> pictures), the memory note, the sign-in note, the PDF viewer (its worker a
//    real one): every page drawn, nothing refused, nothing reported, nothing of a page run.
//    And the native desktop's apps' page, so enforced: a module left out of it is read and run through ttModule.
// D. htmlsinks.py: nothing left to convert; a frame's script, or build19.py, handing a sink a plain string fails it.
//   node ttframe164_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), DESK = path.join(ROOT, 'desktop'), PORT = 8656;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const src = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd.c'), 'utf8');
const def = n => { const m = new RegExp('#define ' + n + ' ((?:"[^"]*"\\s*\\\\?\\s*)+)').exec(src); return m ? [...m[1].matchAll(/"([^"]*)"/g)].map(x => x[1]).join('') : '' };
const page = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8'), HS = (/<meta name="rudolf-script-hashes" content="([^"]*)">/.exec(page) || [, ''])[1];
const TTP = def('CSP_TT'), POL = def('CSP_SCRIPT') + ' ' + HS + '; ' + def('CSP_REST') + '; ' + TTP + '; report-uri /r';
const BOOT = '<head><script type="application/json" id="rudolfd-boot">{"token":"t","base":"","boot":"uefi","media":"disk","live":0,"recovery":0,"engine":"chromium"}</script>';
const MINI = '<!doctype html><html><head><meta charset="utf-8"><script src="/t/tt64.js"></script><script src="/t/sanitize59.js"></script></head><body><div id=box></div></body></html>';
// B's frame: frame-tt.js and the test's own script as files (script-src 'self' does not name this origin in a frame of no origin: the port does)
const FTEST = `var r={};try{document.getElementById('d').innerHTML='<b>x</b>';r.plain='went in'}catch(e){r.plain=e.name}
try{window.trustedTypes&&trustedTypes.createPolicy('evil',{createHTML:function(s){return s}});r.other='made'}catch(e){r.other=e.name}
ftShow(document.getElementById('d'),'<h1 class="t">T &amp; <i>U</i></h1><p style="color:red">one</p><script>window.__pwn=1</'+'script><img src="/none.png" onerror="window.__pwn=2"><a id=j href=" java\\nscript:window.__pwn=3">j</a><a id=k href="/wiki/K">k</a><iframe src="/none"></iframe><base href="https://example.com/"><noscript><img src=/ns.png></noscript><svg><foreignObject><p>f</p></foreignObject></svg>');
ftShow(document.getElementById('e'),'');
setTimeout(function(){var d=document.getElementById('d');r.h1=d.querySelector('h1.t').innerHTML;r.p=d.querySelector('p').style.color;r.bad=d.querySelectorAll('script,iframe,base,noscript,foreignObject,[onerror],#j[href]').length;r.k=d.querySelector('#k').getAttribute('href');r.e=document.getElementById('e').childNodes.length;r.pwn=window.__pwn||0;parent.postMessage({ftest:r},'*')},300)`;
const MOD = 'window.__mod=(window.__mod||0)+1', MODH = "'sha256-" + require('crypto').createHash('sha256').update(MOD).digest('base64') + "'";
const oaf = fs.readdirSync(path.join(WWW, 'a')).find(f => f.endsWith('.html')), oapage = fs.readFileSync(path.join(WWW, 'a', oaf), 'utf8'), OHS = (/<meta name="rudolf-script-hashes" content="([^"]*)">/.exec(oapage) || [, ''])[1];
const reps = [];
const PDF = (() => { const o = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', '<</Length 42>>\nstream\nBT /F1 18 Tf 20 100 Td (Reindeer) Tj ET    \nendstream', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let s = '%PDF-1.4\n'; const at = o.map((x, i) => { const n = s.length; s += (i + 1) + ' 0 obj\n' + x + '\nendobj\n'; return n }); const x = s.length;
  return s + 'xref\n0 6\n0000000000 65535 f \n' + at.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n' + x + '\n%%EOF' })();
const PARA = 'Reindeer are well adapted to the cold: their fur traps air, their noses warm the air they breathe, and their hooves change with the seasons. ';
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); let b = '';
  const send = (t, x, h) => { s.writeHead(200, Object.assign({'content-type': t}, h || {})); s.end(x) };
  q.on('data', d => b += d); q.on('end', () => {
    if (u == '/r') { try { reps.push(JSON.parse(b)['csp-report']) } catch (e) {} s.writeHead(204); return s.end() }
    if (u == '/' && /[?&]oa=/.test(q.url)) return send('text/html', oapage.replace('<head>', BOOT), {'content-security-policy': POL.replace(HS, OHS)});
    if (u == '/a/mod.js') return send('text/javascript', MOD);
    if (u == '/a/away.js') { s.writeHead(302, {location: '/t/tt64.js'}); return s.end() }
    if (u == '/') return send('text/html', page.replace('<head>', BOOT), {'content-security-policy': POL});
    if (u == '/mini') return send('text/html', MINI, {'content-security-policy': `script-src 'self' ${MODH} http://127.0.0.1:${PORT}; ` + TTP + '; report-uri /r'});
    if (u == '/mini-webkit') return send('text/html', MINI, {'content-security-policy': `script-src 'self' ${MODH} http://127.0.0.1:${PORT}`});
    if (u == '/t/ftest.js') return send('text/javascript', FTEST);
    if (u.startsWith('/t/')) return send('text/javascript', fs.readFileSync(path.join(DESK, u.slice(3))));
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => send('application/json', '{"ok":true,"events":[]}'), 20000);
      if (u == '/api/memory') return send('application/json', '{"ok":true,"now":10,"events":[{"time":5}],"critical":false}'); return send('application/json', '{"ok":true}') }
    const f = path.join(WWW, path.normalize(u)); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) return send(/\.m?js$/.test(f) ? 'text/javascript' : /\.html$/.test(f) ? 'text/html' : 'application/octet-stream', fs.readFileSync(f));
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const A = async () => { const o = {}, t = f => { try { return f() } catch (e) { return 'threw: ' + e.name } };
  const mk = (sb, put = true) => { const f = document.createElement('iframe'); if (sb != null) f.setAttribute('sandbox', sb); if (put) document.body.appendChild(f); return f };
  const H = `<!doctype html><p id=p>own page</p><div id=d></div><div id=e>old</div><script src="${location.origin}/t/frames63/frame-tt.js"></script><script src="${location.origin}/t/ftest.js"></script>`;
  const f = mk('allow-scripts'); const got = new Promise(r => { addEventListener('message', e => { if (e.source === f.contentWindow && e.data && e.data.ftest) r({r: e.data.ftest, origin: e.origin}) }); setTimeout(() => r(null), 6000) });
  o.ok = t(() => ttFrame(f, H)); o.frame = await got; o.reach = t(() => f.contentWindow.document.title) ;
  o.refused = [null, 'allow-scripts allow-same-origin', 'ALLOW-SAME-ORIGIN', 'allow-scripts allow-top-navigation', 'allow-top-navigation-by-user-activation', 'allow-scripts allow-popups allow-popups-to-escape-sandbox'].map(sb => { const x = mk(sb), r = t(() => ttFrame(x, H)); return r + '|' + x.hasAttribute('srcdoc') });
  o.notFrame = [document.createElement('div'), null, {getAttribute: () => 'allow-scripts', isConnected: true}].map(x => t(() => ttFrame(x, H)));
  const g = mk('allow-scripts', false); o.gone = t(() => ttFrame(g, H)) + '|' + g.hasAttribute('srcdoc');
  o.plain = t(() => { f.srcdoc = 'x'; return 'went in' }); o.attr = t(() => { f.setAttribute('srcdoc', 'x'); return 'went in' });
  const d = ttParse('<body><div id=a>a</div>'), a = d.getElementById('a'); ttInert(a, '<b>b</b><img src=x onerror="window.__pwn=9">'); o.inert = a.querySelector('b').textContent;
  const box = document.getElementById('box'); o.inertPage = [box, document.createElement('div'), null].map(x => t(() => ttInert(x, '<b>b</b>'))); o.boxEmpty = !box.firstChild;
  const run = t(() => ttModule('a/mod.js')); o.mod0 = window.__mod || 0; run(); run(); o.mod = window.__mod;
  o.modBad = ['t/tt64.js', '/a/../t/tt64.js', 'https://example.com/a/x.js', 'data:text/javascript,1', URL.createObjectURL(new Blob(['1'])), '/a/d.html', '/a/b/c.js', 'window.__pwn=8'].map(x => t(() => ttModule(x)));
  o.modGone = [t(() => ttModule('a/none.js')), t(() => ttModule('a/away.js'))]; o.text = t(() => { const s = document.createElement('script'); s.textContent = 'window.__pwn=7'; document.head.appendChild(s); return 'went in' });
  await new Promise(r => setTimeout(r, 200)); o.pwn = window.__pwn || 0; return o };
const checkA = (o, tt, n) => {
  ok(n + '1. ttFrame: a sandboxed frame shows the page, scripts and all; its origin is its own ("null"), the desktop\'s page out of reach', o.ok === true && o.frame && o.frame.origin == 'null' && /^threw/.test(o.reach), o);
  ok(n + '2. ...a frame with no sandbox, with allow-same-origin (any case), with a way out (top navigation, windows outside the sandbox): refused, nothing written', o.refused.every(x => x == 'threw: TypeError|false'), o.refused);
  ok(n + '3. ...not an iframe: refused; a frame no longer in the page: left alone', o.notFrame.every(x => x == 'threw: TypeError') && o.gone == 'false|false', o);
  ok(n + '4. ttInert: into a parsed document; never an element of this page, in it or not; nothing ran', o.inert == 'b' && o.inertPage.every(x => x == 'threw: TypeError') && o.boxEmpty && !o.pwn, o);
  ok(n + '4. ttModule: a module of the page\'s own a/, run when asked and once; another folder, another site, data:, blob:, a page, code itself: refused; one missing or sent elsewhere: null; a script given text does not run', o.mod0 === 0 && o.mod === 1 && o.modBad.every(x => x == 'threw: TypeError') && o.modGone.every(x => x === null) && (tt ? /^threw/ : /in$/).test(o.text), o);
  const r = o.frame && o.frame.r || {};
  ok(n + (tt ? '5. the frame\'s own scripts: a plain string refused, no other policy made' : '5. (no Trusted Types: nothing refused in the frame)'), tt ? r.plain == 'TypeError' && r.other == 'TypeError' : r.plain == 'went in', r);
  ok(n + '6. ftShow (frame-tt.js): text, tags and styles kept; no script, handler, javascript: link, frame, <base>, <noscript> or foreignObject; nothing ran; an empty string empties', r.h1 == 'T &amp; <i>U</i>' && r.p == 'red' && r.bad === 0 && r.k == '/wiki/K' && r.e === 0 && r.pwn === 0, r) };
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  for (const [n, u] of [['A', '/mini'], ['W', '/mini-webkit']]) { const p = await b.newPage();
    if (n == 'W') await p.addInitScript(() => { try { Object.defineProperty(window, 'trustedTypes', {value: undefined, configurable: true}) } catch (e) {} });
    await p.goto(`http://127.0.0.1:${PORT}${u}`); await p.waitForFunction(() => typeof TT == 'object' && typeof safeHtml == 'function'); const o = await p.evaluate(A); checkA(o, n == 'A', n);
    if (n == 'A') ok('A7. srcdoc given a plain string, as a property or an attribute, is refused', /^threw/.test(o.plain) && /^threw/.test(o.attr), o); await p.close() }
  // ---- C. the desktop, everything enforced
  reps.length = 0;
  const ctx = await b.newContext({viewport: {width: 1280, height: 800}}); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 300)));
  const cors = {'access-control-allow-origin': '*', 'content-type': 'application/json'};
  await ctx.route(/^https:\/\//, r => { const u = new URL(r.request().url()), g = k => u.searchParams.get(k), js = x => r.fulfill({status: 200, headers: cors, body: JSON.stringify(x)});
    if (u.host == 'en.wikipedia.org' && g('action') == 'parse') return g('page') == 'Nothing' ? js({error: {code: 'missingtitle'}}) : js({parse: {title: 'Reindeer', displaytitle: '<i>Reindeer</i>', text: '<div class="mw-parser-output"><style>.x{color:red}</style><p>The <b>reindeer</b> is a deer. <a href="/wiki/Deer">Deer</a></p><img src="//upload.wikimedia.org/a.png" onerror="parent.postMessage({evil:1},\'*\')"><script>parent.postMessage({evil:2},"*")</script><h2 id="Herds">Herds</h2></div>'}});
    if (u.host == 'en.wikipedia.org' && g('list') == 'search') return js({query: {search: [{title: 'Deer & <co>', snippet: 'a <span class="searchmatch">deer</span> <img src=x onerror=1>', wordcount: 12}]}});
    if (u.host == 'nominatim.openstreetmap.org') return js(u.pathname == '/search' ? [{name: 'Oslo <b>', display_name: 'Oslo <b>, Norway', lat: '59.9', lon: '10.7'}] : {display_name: 'A <i>road</i>'});
    return r.abort() });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof browser == 'function' && typeof memShow == 'function' && typeof pdfViewer == 'function' && window.RUDOLFD, null, {timeout: 30000}); const q = (f, a) => p.evaluate(f, a), wait = n => p.waitForTimeout(n);
  await q(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); wins.slice().forEach(w => w.close()); USER = USER || ACCTS[0]; USER.r = 'admin'; window.__net = false; window.__sys = false; window.__evil = []; addEventListener('message', e => { if (e.data && e.data.evil) __evil.push(e.data.evil) }) });
  const fr = p.frameLocator('.win.oracle.act .fh iframe[srcdoc]'), txt = async (s = 'body') => await fr.locator(s).first().innerText({timeout: 6000}).catch(e => 'none: ' + String(e.message).slice(0, 120));
  const go = async u => { await q(u => { wins.slice().forEach(w => w.close()); browser(u) }, u); await wait(700) };
  const clean = () => reps.filter(r => /trusted-types/.test(r['effective-directive'] || '')).map(r => [r['effective-directive'], r['script-sample'], r['document-uri'], r['line-number']]);
  ok('C0. the desktop starts with Trusted Types enforced: its policies made, nothing refused', await q(() => TT.on && !TT.why && (() => { try { document.createElement('div').innerHTML = '<b>x</b>'; return 0 } catch (e) { return 1 } })() == 1) && !errs.length, errs); await wait(400); reps.length = 0;   // (its own refusal, just made, reported)
  await go('about:home'); ok('C1. Oracle\'s start page', /Wikipedia/.test(await txt()) && await fr.locator('#b').count() == 1, await txt());
  await q(() => { document.documentElement.classList.remove('dark'); webDarkSet(true) }); await wait(400); const dk = await fr.locator('html').getAttribute('data-oracle-home').catch(() => ''); await q(() => webDarkSet(false)); await wait(400);
  ok('C2. ...drawn again for Dark pages, and back', dk == 'dark' && await fr.locator('html').getAttribute('data-oracle-home') == 'light', dk);
  await go('https://en.wikipedia.org/wiki/Reindeer'); ok('C3. a Wikipedia article: its title\'s markup, text and https pictures; its script and handler gone', await txt('h1.t i') == 'Reindeer' && /is a deer/.test(await txt('.mw-body')) && await fr.locator('img').getAttribute('src') == 'https://upload.wikimedia.org/a.png' && await fr.locator('.mw-body script,.mw-body [onerror]').count() == 0, await txt('#c'));
  await fr.locator('a[href="/wiki/Deer"]').click(); await wait(500); ok('C4. ...a link in it opens in Oracle', await q(() => wins.find(w => w.app == 'browser').body.querySelector('.ad').value) == 'https://en.wikipedia.org/wiki/Deer');
  await go('https://en.wikipedia.org/wiki/Nothing'); ok('C5. ...no such page: the titles near it, as text', await txt('#c p a') == 'Deer & <co>', await txt('#c'));
  await go('https://en.wikipedia.org/w/index.php?search=deer'); ok('C6. ...its search, the words found marked', await txt('.sr b') == 'Deer & <co>' && await txt('.sr .m') == 'deer' && await fr.locator('.sr img').count() == 0, await txt('#c'));
  await go('https://en.wikipedia.org/'); ok('C7. ...its start, with topics', await fr.locator('.topics a').count() == 12);
  await go('https://www.openstreetmap.org/search?query=oslo'); await wait(400); ok('C8. the map: a place found and shown, what the service says as text; the credit links', await txt('#rs .r b') == 'Oslo <b>' && await txt('#in b') == 'Oslo <b>, Norway' && await fr.locator('#in .bt button').count() == 3 && await txt('#at') == '© OpenStreetMap contributors' && await fr.locator('#at a[data-act=ext]').count() == 1, [await txt('#rs'), await txt('#in'), await txt('#at')]);
  await fr.locator('#ly').selectOption('topo'); await wait(200); ok('C9. ...another layer, its own credit', /OpenTopoMap/.test(await txt('#at')) && await fr.locator('#at a').count() == 0, await txt('#at'));
  await q(() => { netSearch = async () => ({ok: true, src: 'test', items: [{t: 'Title <b>', u: 'https://example.com/', s: 'text'}]}) }); await go('about:search?q=deer'); ok('C10. the web search page', /Title <b>/.test(await txt('#wr')), await txt('#wr'));
  await q(() => { window.__sys = true }); await go('about:extensions');   /* (the system's page: secPage) */
  const x0 = await txt('#ox button[data-v]'); await fr.locator('#ox button[data-v=on],#ox button[data-v=off]').first().click(); await wait(400); const x1 = await txt('#ox button[data-v]');
  ok('C11. Extensions: turned off, its page drawn again', /Turn (on|off)/.test(x0) && /Turn (on|off)/.test(x1) && x0 != x1, [x0, x1]); await fr.locator('#ox button[data-v=on],#ox button[data-v=off]').first().click().catch(() => {}); await wait(200); await q(() => { window.__sys = false });
  const art = (n, m = '') => `<!doctype html><html><head><title>The herd</title></head><body><nav><a href="/">Home</a></nav><article><h1>The herd</h1>${Array.from({length: n}, (_, i) => `<p>${i}. ${PARA}</p>`).join('')}${m}</article></body></html>`;
  await q(([a, c]) => { fs['C:']['SHORT.HTM'] = a; fs['C:']['PICS.HTM'] = c; fsSave() }, [art(2), art(6, '<p>Seen: <img src="data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA="><noscript><img src="http://127.0.0.1:' + PORT + '/real.png"></noscript></p>')]);
  await go('file:///C:/SHORT.HTM'); ok('C12. a page kept on C:', /The herd/.test(await txt()), await txt());
  const rd = await q(async ([a, c]) => { const s = await oraArticle(a, 'file:///C:/SHORT.HTM'), x = await oraArticle(c, 'file:///C:/PICS.HTM'); return {s: s && s.html.length, pic: x && /real\.png/.test(x.html)} }, [art(2), art(6, '<p>Seen: <img src="data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA="><noscript><img src="http://127.0.0.1:' + PORT + '/real.png"></noscript></p>')]).catch(e => String(e));
  ok('C13. reader mode reads an article too short at first (Readability looks again at the page as it was) and takes a <noscript> picture', rd.s > 200 && rd.pic, rd);
  await go('file:///C:/PICS.HTM'); await q(() => ORA_RD_TABS && wins.find(w => w.app == 'browser').body.querySelector('.ord').click()); await wait(1200); ok('C14. ...and shows it in its frame', await txt('#t') == 'The herd' && await fr.locator('article p').count() > 5, await txt());
  await q(() => { const t = {h: ['https://example.com/'], i: 0, title: 'Example', real: true, fr: wins.find(w => w.app == 'browser').body.querySelector('.fh iframe')}; window.__mr = 0; memShow(t, {T: () => t, sync() {}, reload() { window.__mr++ }, st: {}}) }); await wait(700);
  const mt = await txt('h2'); await fr.locator('#r').click(); await wait(200); ok('C15. the note of a page closed for memory, its Reload', /used too much memory/.test(mt) && await q(() => __mr) == 1, mt);
  await q(p => { wins.slice().forEach(w => w.close()); fs['C:']['T.PDF'] = 'data:application/pdf;base64,' + btoa(p); fsSave(); pdfViewer(['C:', 'T.PDF']) }, PDF); await wait(2500);
  ok('C16. a PDF opens, read by its worker (a real one, its address through ttUrl)', p.workers().some(w => /pdf\.worker/.test(w.url())) && await q(() => { const c = document.querySelector('.win .pds canvas'); return c && /Reindeer/.test(c.getAttribute('aria-label') || '') }), [p.workers().map(w => w.url()), await q(() => (document.querySelector('.win .pds') || {}).outerHTML || '')]);
  await wait(500); const ev = await q(() => __evil);
  ok('C17. nothing refused or reported by Trusted Types in any of it, in the page or its frames; no error; nothing of a page ran', !clean().length && !errs.some(e => /Trusted/i.test(e)) && !errs.length && !ev.length, {r: clean().slice(0, 6), errs: errs.slice(0, 4), ev});
  const p2 = await ctx.newPage(), e2 = []; p2.on('pageerror', e => e2.push(String(e.message).slice(0, 300))); reps.length = 0;
  await p2.goto(`http://127.0.0.1:${PORT}/?oa=1`); await p2.waitForFunction(() => typeof __oam == 'function' && typeof wpToMd == 'function', null, {timeout: 30000});
  const md = await p2.evaluate(() => { const was = (window.__oaLazy || []).length; let r; try { r = wpCsv('a,b\n1,2') } catch (e) { r = String(e) } return {was, r: JSON.stringify(r), read: window.__oaLazy} }); await p2.waitForTimeout(300);
  ok('C18. the apps\' page (the native desktop\'s): a module left out is read and run when first used (ttModule), nothing refused', /"a"/.test(md.r) && (md.read || []).some(x => /^wp25\.js/.test(x)) && !e2.length && !clean().length, {md, e2, r: clean().slice(0, 3)});
  await b.close(); srv.close();
  // ---- D. the list
  const HK = path.join(ROOT, 'iso/systools/htmlsinks.py'), py = (f, ...a) => cp.spawnSync('python3', [f, ...a], {encoding: 'utf8'});
  ok('D1. htmlsinks.py --tt: nothing left to convert', /^Trusted Types: 0 places to convert/m.test(py(HK, '--tt').stdout), py(HK, '--tt').stdout.split('\n').filter(l => !/ 0 to convert/.test(l)).join(';'));
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'ttf164-')); fs.mkdirSync(path.join(T, 'iso/systools'), {recursive: true}); fs.cpSync(DESK, path.join(T, 'desktop'), {recursive: true});
  for (const f of ['htmlsinks.py', 'htmlsinks.json']) fs.copyFileSync(path.join(ROOT, 'iso/systools', f), path.join(T, 'iso/systools', f));
  const H2 = path.join(T, 'iso/systools/htmlsinks.py'), add = (f, s) => { const x = path.join(T, 'desktop', f), o = fs.readFileSync(x, 'utf8'); fs.writeFileSync(x, o + s); const r = py(H2); fs.writeFileSync(x, o); return r.status + ' ' + r.stdout };
  const d0 = py(H2), d2 = add('frames63/oracle-go.js', "\ndocument.body.innerHTML='<b>'+x;"), d3 = add('frames63/oracle-go.js', "\ntrustedTypes.createPolicy('rudolf-ui',{});"), d4 = add('build19.py', "\nrep('a','f.srcdoc=html;')\n"), d6 = add('oapage61.py', "\nX='''const s=document.createElement('script');s.textContent=x.responseText;'''\n"), d5 = add('mem47.js', "\nfr.srcdoc=memNote(u,t);");
  ok('D2. the check passes as it is; a plain string at a sink in a frame\'s script, a policy there, one put in by build19.py or the apps\' page\'s loader, or a plain srcdoc in the page: each fails it', d0.status === 0 && /^1 .*oracle-go\.js/s.test(d2) && /^1 .*makes a Trusted Types policy/s.test(d3) && /^1 .*build19\.py/s.test(d4) && /^1 .*mem47\.js/s.test(d5) && /^1 .*oapage61\.py/s.test(d6), [d6, d0.stdout, d2, d3, d4, d5]);
  fs.rmSync(T, {recursive: true});
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
