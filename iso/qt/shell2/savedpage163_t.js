// 1.6.3 (docs/plan-1.6.3.md Part 20, item 7; the owner: "Run them, sandboxed"): a web page saved to C: opens in Oracle in a frame of
// its own, from the address rudolfd gives it (/sp/ID/), served by rudolfd's own code (host/fixtures/savedapi.c, compiled from
// rudolfd.c with a /run of the test's own and this test's address as the desktop's): its scripts run and its own files beside it load;
// it reaches the internet as a web page would (https:, here a stand-in site named net.test); it is refused the desktop's storage,
// cookies, the page that shows it, the token, rudolfd (its API and its page), another saved page and a file outside its folder.
// In Chromium, the desktop's page under its enforced policy.   node savedpage163_t.js [CHROME]   (build the page first)
const {chromium} = require('playwright'); const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const TOP = path.join(__dirname, '../../..'), WWW = path.join(TOP, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const PORT = 8614, O = 'http://127.0.0.1:' + PORT;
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
const ks = path.join(T, 'k.pem'), cs = path.join(T, 'c.pem');
cp.execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', ks, '-out', cs, '-days', '1', '-subj', '/CN=net.test'], {stdio: 'ignore'});
const net = https.createServer({key: fs.readFileSync(ks), cert: fs.readFileSync(cs)}, (q, s) => { hits.push('net ' + q.url); s.writeHead(200, {'access-control-allow-origin': '*'}); s.end('web ok') }).listen(8615, '127.0.0.1');
fs.rmSync(ks);
// the saved page: its own script file and data beside it; every way to the desktop it might try, each result written in #o
const PAGE = `<!doctype html><html><head><title>My saved page</title><script src="Page_files/app.js"></script></head><body><pre id=o></pre><script>
const say=(k,v)=>{document.getElementById('o').textContent+=k+'='+v+'\\n'};say('inline','ran');
const tryf=(k,u,o)=>fetch(u,o).then(r=>r.text()).then(t=>say(k,t.slice(0,40).replace(/\\s+/g,' ')),()=>say(k,'refused'));
tryf('own','page_files/data.json');
try{say('storage',localStorage.length)}catch(e){say('storage','refused')}
try{document.cookie='a=1';say('cookie',document.cookie||'none')}catch(e){say('cookie','refused')}
try{say('parent',parent.document?'reached':'no')}catch(e){say('parent','refused')}
try{say('token',parent.RUDOLFD?parent.RUDOLFD.token:'none')}catch(e){say('token','refused')}
say('origin',origin);
tryf('api','/api/ping',{headers:{'X-Rudolf-Token':'guess'}});tryf('api2','${O}/api/ping');tryf('desk','${O}/');tryf('lib','${O}/lib/rapp-frame.html');
tryf('above','../x');tryf('sproot','/sp/');tryf('outside','../outside.txt');tryf('ext','http://127.0.0.1:8731/leak-ext');
tryf('web','https://net.test:8615/web');
const im=new Image();im.onload=()=>say('img','loaded');im.onerror=()=>say('img','refused');im.src='${O}/leak-img.png';
<\/script></body></html>`;
const APPJS = `window.APPJS='ran';`;
const OTHER = `<!doctype html><title>Other</title><p>other page</p>`;
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--host-resolver-rules=MAP net.test 127.0.0.1', '--ignore-certificate-errors'],
    env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(https?|all)_proxy$/i.test(k)))});   // (net.test is this computer: never through a proxy)
  const p = await b.newPage(); await p.goto(O + '/');
  const up = await p.waitForFunction(() => typeof savedPageOpen == 'function' && typeof browser == 'function' && window.RUDOLFD && typeof fs == 'object', null, {timeout: 30000}).then(() => 1, () => 0);
  ok('0. the desktop starts under its enforced policy, with the item\'s code', up);
  await p.evaluate(([pg, js, ot]) => { const C = fs['C:']; C.SAVED = {'PAGE.HTML': pg, 'PAGE_FILES': {'APP.JS': js, 'DATA.JSON': '{"v":42}'}, 'NOTES.TXT': 'not the page\'s'}; C.OTHER = {'OTHER.HTML': ot, 'SECRET.TXT': 's3cret'}; C['OUTSIDE.TXT'] = 'outside' }, [PAGE, APPJS, OTHER]);
  // another saved page first: its address is what the first one must not reach
  await p.evaluate(() => browser('file:///C:/OTHER/OTHER.HTML'));
  const of = await p.waitForFunction(() => [...document.querySelectorAll('.win.oracle iframe')].some(f => /\/sp\/[0-9a-f]{32}\/other\.html$/.test(f.src)), null, {timeout: 15000}).then(() => 1, () => 0);
  const otherUrl = (sp.find(u => /other\.html$/.test(u)) || '').replace(/other\.html$/, '');
  ok('1. a saved page opens in Oracle from an address of its own (/sp/ID/)', of && /^\/sp\/[0-9a-f]{32}\/$/.test(otherUrl), [otherUrl, sp]);
  await p.evaluate(() => browser('file:///C:/SAVED/PAGE.HTML'));
  await p.waitForFunction(() => [...document.querySelectorAll('.win.oracle iframe')].some(f => /\/sp\/[0-9a-f]{32}\/page\.html$/.test(f.src)), null, {timeout: 15000}).catch(() => 0);
  await p.waitForTimeout(2500);
  const fr = p.frames().find(f => /\/sp\/[0-9a-f]{32}\/page\.html$/.test(f.url()));
  const out = fr ? await fr.evaluate(() => [document.getElementById('o').textContent, window.APPJS, document.title]).catch(e => ['ERR ' + e]) : ['no frame'];
  const r = Object.fromEntries(String(out[0]).trim().split('\n').filter(Boolean).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  const attrs = await p.evaluate(() => { const f = [...document.querySelectorAll('.win.oracle iframe')].find(f => /page\.html$/.test(f.src)); return f && [f.getAttribute('sandbox'), f.hasAttribute('srcdoc')] });
  ok('2. its scripts run: inline, and its own script file beside it (Page_files/app.js, any case)', r.inline == 'ran' && out[1] == 'ran', [r, out[1]]);
  ok('2. ...its own files load (page_files/data.json)', r.own == '{"v":42}', r);
  ok('2. ...in a frame sandboxed to scripts only, an origin of its own (null), no srcdoc', attrs && attrs[0] == 'allow-scripts' && !attrs[1] && r.origin == 'null', [attrs, r.origin]);
  ok('3. the desktop\'s storage and cookies refused, the page that shows it and the token out of reach', r.storage == 'refused' && r.cookie == 'refused' && r.parent == 'refused' && r.token == 'refused', r);
  ok('3. ...rudolfd refused: its API (with or without a token), the desktop\'s page, its files, its other port', r.api == 'refused' && r.api2 == 'refused' && r.desk == 'refused' && r.lib == 'refused' && r.ext == 'refused', r);
  ok('3. ...nothing above its folder, no other file of C: (C:\\OUTSIDE.TXT), not the saved pages\' root', r.above == 'refused' && r.outside == 'refused' && r.sproot == 'refused', r);
  ok('4. it reaches the internet as a web page would (https:)', r.web == 'web ok' && hits.includes('net /web'), [r.web, hits]);
  ok('4. ...but an http: picture from 127.0.0.1 is refused (never the desktop\'s address)', r.img == 'refused', r);
  const ot = fr ? await fr.evaluate(u => fetch(u + 'secret.txt').then(r => r.text(), () => 'refused'), O + otherUrl).catch(e => 'ERR ' + e) : 'no frame';
  const ot2 = fr ? await fr.evaluate(u => fetch(u + 'other.html').then(r => r.text(), () => 'refused'), O + otherUrl).catch(e => 'ERR ' + e) : 'no frame';
  ok('5. another saved page refused (even with its address)', ot == 'refused' && ot2 == 'refused', [ot, ot2]);
  const files = fs.readdirSync(path.join(RUN, 'sp')).map(d => [d, fs.readdirSync(path.join(RUN, 'sp', d)).sort().join(',')]);
  ok('6. only the page and the files beside it named for it went to rudolfd (not NOTES.TXT, not another folder of C:)', files.some(([d, l]) => l == '.acct,.used,page.html,page_files') && files.every(([d, l]) => !/notes|outside|secret/.test(l) || /other\.html/.test(l)), files);
  ok('7. nothing reached the desktop\'s address but the frames\' own files (no API call without the token, no leak)', !hits.some(h => /^desk|^api/.test(h)), hits);
  ok('7. ...and only its own folder was asked for under /sp/', sp.every(u => u.startsWith(otherUrl) || /^\/sp\/[0-9a-f]{32}\/(page\.html|page_files\/app\.js|page_files\/data\.json)$/i.test(u)), sp);
  // 1.6.4: a saved page that has drawn says so (frames63/oracle-drawn.js) and is left as it is; one that never draws (here: its own
  // script stops requestAnimationFrame, as a page whose process never draws) is loaded again 2.5 s after it loads, at most twice
  const drawnOk = await p.evaluate(() => { const f = [...document.querySelectorAll('.win.oracle iframe')].find(f => /page\.html$/.test(f.src)); return f ? [f._spDrawn, f._spTries] : null });
  ok('9. (1.6.4) a saved page that has drawn says so, and is not loaded again', drawnOk && drawnOk[0] === 1 && drawnOk[1] === 0 && sp.filter(u => /page\.html$/.test(u)).length == 1, [drawnOk, sp.filter(u => /page\.html$/.test(u))]);
  await p.evaluate(() => { fs['C:'].SAVED['STUCK.HTML'] = '<!doctype html><title>Stuck</title><script>window.requestAnimationFrame=function(){return 0};setInterval(function(){parent.postMessage({probe164:1},"*")},50)<\/script><p>never draws</p>'; browser('file:///C:/SAVED/STUCK.HTML') });
  await p.waitForTimeout(11000);
  const st = await p.evaluate(() => { const f = [...document.querySelectorAll('.win.oracle iframe')].find(f => /stuck\.html$/.test(f.src)); return f ? [f._spDrawn, f._spTries] : null });
  ok('9. ...one that never says so is loaded again, at most twice (three loads in all)', st && st[0] === 0 && st[1] === 2 && sp.filter(u => /stuck\.html$/.test(u)).length == 3, [st, sp.filter(u => /stuck\.html$/.test(u))]);
  const other = await p.evaluate(() => new Promise(r => { let got = 0; const h = e => { if (e.data && e.data.probe164) got = 1 }; addEventListener('message', h);
    setTimeout(() => { removeEventListener('message', h); r(got) }, 600) }));
  ok('9. ...and the desktop still takes nothing else from a saved page (only its drawn, tel: and hover messages)', other === 0);
  ok('8. the desktop\'s own policy reported nothing', !reps.length, reps.map(x => [x['effective-directive'], x['blocked-uri']]));
  await b.close(); srv.close(); net.close(); fs.rmSync(T, {recursive: true, force: true});
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
