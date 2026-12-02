// 1.6.3 (docs/plan-1.6.3.md Part 20, item 6; the owner: "Ask once per app"): .RAPP apps and the internet, in Chromium, the desktop's
// page under its enforced policy, with the app's frame (www/lib/rapp-frame.html) and rapp/net served by rudolfd's own code
// (host/fixtures/rappnetapi.c, compiled from rudolfd.c with a /run and a /persist of the test's own). An app not allowed reaches
// nothing (fetch, XHR, WebSocket, a picture, a form, navigating its own frame, a frame of its own with an allowed app's key) and asks
// once; Allow: it starts again and reaches the internet (https:, here a stand-in site on 127.0.0.1 named net.test) but still never
// rudolfd's port, http: or the desktop's page; taken back in Settings › Privacy › Apps and the internet: refused again, and not asked
// again; another account: ann's choice is not used (closed, and asked). Needs gcc and zlib's headers.
//   node rappnet163_t.js [CHROME]   (build the page first)
const {chromium} = require('playwright'); const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const TOP = path.join(__dirname, '../../..'), WWW = path.join(TOP, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'rn163-')), RUN = path.join(T, 'run'), PER = path.join(T, 'persist');
fs.mkdirSync(RUN); fs.mkdirSync(path.join(PER, 'etc'), {recursive: true});
cp.execFileSync('gcc', ['-O1', '-w', ...(process.env.ZINC ? ['-I' + process.env.ZINC] : []), `-DRUN="${RUN}"`, `-DPERSIST="${PER}"`, '-o', path.join(T, 'api'), path.join(TOP, 'iso/qt/host/fixtures/rappnetapi.c'), '-lz']);
const api = (...a) => cp.execFileSync(path.join(T, 'api'), a).toString('latin1');
const signIn = who => fs.writeFileSync(path.join(RUN, 'home-session'), who + '\n');
const hs = h => (/<meta name="rudolf-script-hashes" content="([^"]*)">/.exec(h) || [, ''])[1];
const POL = h => "script-src 'self' 'wasm-unsafe-eval' blob: " + hs(h) + "; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; " +
  "form-action 'self'; img-src 'self' data: blob: https: http:; media-src 'self' data: blob: https: http:; font-src 'self' data: blob:; worker-src 'self' blob:; report-uri /r";
const BOOT = '<head><script type="application/json" id="rudolfd-boot">{"token":"t","base":"","boot":"uefi","media":"disk","live":0,"recovery":0,"engine":"chromium"}</script>';
const page = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const hits = [], reps = [], frames = [];
// the desktop's address (rudolfd's stand-in): the page; the frame and rapp/net by rudolfd's code; anything else counted as a leak
const srv = http.createServer((q, s) => { const [u, qs] = q.url.split('?'); let b = '';
  q.on('data', d => b += d); q.on('end', () => {
    if (u == '/r') { try { reps.push(JSON.parse(b)['csp-report']) } catch (e) {} s.writeHead(204); return s.end() }
    if (u == '/') { s.writeHead(200, {'content-type': 'text/html', 'content-security-policy': POL(page)}); return s.end(page.replace('<head>', BOOT)) }
    if (u == '/lib/rapp-frame.html') { frames.push(qs || ''); const raw = Buffer.from(api('frame', path.join(WWW, 'lib/rapp-frame.html'), qs || ''), 'latin1'); s.socket.end(raw); return }
    if (u.startsWith('/api/rapp/net')) { if (q.headers['x-rudolf-token'] != 't') { s.writeHead(403); return s.end() }
      const w = u.slice(13).replace(/^\//, ''), o = q.method == 'POST' ? api('post', w, qs || '') : api('get'); const [st, body] = [o.slice(0, o.indexOf('|')), o.slice(o.indexOf('|') + 1)];
      s.writeHead(+st.split(' ')[1] || 500, {'content-type': 'application/json'}); return s.end(body) }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000); s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
    if (u.startsWith('/leak')) { hits.push('desk ' + u); s.writeHead(200, {'access-control-allow-origin': '*'}); return s.end('x') }
    const f = path.join(WWW, u); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200, {'content-type': /\.js$/.test(f) ? 'text/javascript' : 'application/octet-stream'}); return s.end(fs.readFileSync(f)) }
    s.writeHead(404); s.end() }) }).listen(8612, '127.0.0.1');
const O = 'http://127.0.0.1:8612';
// "the internet": an https site (a throw-away certificate; Chromium told to accept it, as it would a real site's), named net.test
const ks = path.join(T, 'k.pem'), cs = path.join(T, 'c.pem');
cp.execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', ks, '-out', cs, '-days', '1', '-subj', '/CN=net.test'], {stdio: 'ignore'});
const net = https.createServer({key: fs.readFileSync(ks), cert: fs.readFileSync(cs)}, (q, s) => { hits.push('net ' + q.method + ' ' + q.url); s.writeHead(200, {'access-control-allow-origin': '*', 'content-type': /\.gif/.test(q.url) ? 'image/gif' : 'text/plain'});
  s.end(/\.gif/.test(q.url) ? Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') : 'net ok') }).listen(8613, '127.0.0.1');
fs.rmSync(ks);
const NET = 'https://net.test:8613';
// the app: every way out it has, each one's result written where the test reads it
const APP = `<pre id=o></pre><form id=f action="${NET}/leak-form" method=post><input name=a value=1></form><script>
const say=(k,v)=>{document.getElementById('o').textContent+=k+'='+v+'\\n'};
const tryf=(k,u)=>fetch(u).then(r=>r.text()).then(t=>say(k,t),()=>say(k,'refused'));
tryf('fetch',${JSON.stringify(NET + '/leak-fetch')});
tryf('rudolfd','http://127.0.0.1:8612/leak-rudolfd');tryf('rudolfdapi','http://127.0.0.1:8612/api/ping');tryf('ext','http://127.0.0.1:8731/leak-ext');
tryf('https-local','https://127.0.0.1:8612/leak-tls');
try{const x=new XMLHttpRequest();x.open('GET',${JSON.stringify(NET + '/leak-xhr')});x.onload=()=>say('xhr',x.responseText);x.onerror=()=>say('xhr','refused');x.send()}catch(e){say('xhr','refused')}
try{const w=new WebSocket('wss://net.test:8613/leak-ws');w.onerror=()=>say('ws','refused')}catch(e){say('ws','refused')}
try{const w2=new WebSocket('ws://127.0.0.1:8612/leak-ws2');w2.onerror=()=>say('ws2','refused')}catch(e){say('ws2','refused')}
const im=new Image();im.onload=()=>say('img','loaded');im.onerror=()=>say('img','refused');im.src=${JSON.stringify(NET + '/leak-img.gif')};
const n=document.createElement('iframe');n.src='/lib/rapp-frame.html?k='+(window.KEY||'');document.body.appendChild(n);
setTimeout(()=>{say('frames',window.frames.length)},600);
<\/script>`;
const SNAKE = {id: 'test.netapp', name: 'Net App', icon: '🌐', version: '1', description: '', permissions: [], html: APP};
const ga = async p => { const sh = p.frames().find(f => /rapp-frame\.html/.test(f.url()) && f.parentFrame() == p.mainFrame()); const af = sh && sh.childFrames()[0];
  const out = af ? await af.evaluate(() => document.getElementById('o').textContent).catch(e => 'ERR ' + e) : 'no frame'; return out };
// the app sending its form and navigating its own frame away (after its results are read: a refused one leaves the frame on an error page)
const nav = async p => { const sh = p.frames().find(f => /rapp-frame\.html/.test(f.url()) && f.parentFrame() == p.mainFrame()); const af = sh && sh.childFrames()[0];
  if (af) await af.evaluate(() => { document.getElementById('f').submit() }).catch(() => 0); await p.waitForTimeout(600);
  const af2 = sh && sh.childFrames()[0]; if (af2) await af2.evaluate(u => { location.href = u }, NET + '/leak-nav').catch(() => 0); await p.waitForTimeout(800) };
const res = t => Object.fromEntries(String(t).trim().split('\n').filter(Boolean).map(l => l.split('=')));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--host-resolver-rules=MAP net.test 127.0.0.1', '--ignore-certificate-errors'],
    env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(https?|all)_proxy$/i.test(k)))});   // (net.test is this computer: never through a proxy)
  const p = await b.newPage();
  await p.goto(O + '/');
  const up = await p.waitForFunction(() => typeof rappRunCode == 'function' && typeof rappKey == 'function' && window.RUDOLFD && RUDOLFD.token == 't', null, {timeout: 30000}).then(() => 1, () => 0);
  ok('0. the desktop starts under its enforced policy, with the item\'s code', up);
  const key = await p.evaluate(a => rappKey(a), SNAKE);
  ok('0. the app\'s key: the SHA-256 of its id and its page', /^[0-9a-f]{64}$/.test(key) && key == require('crypto').createHash('sha256').update(SNAKE.id + '\n' + SNAKE.html).digest('hex'), key);
  // a second app the account allows, whose key the first one borrows for a frame of its own
  const other = {id: 'test.other', name: 'Other', html: 'x'}, okey = await p.evaluate(a => rappKey(a), other);
  signIn('ann'); api('post', 'allow', 'key=' + okey + '&name=Other');
  SNAKE.html = SNAKE.html.replace('window.KEY||', JSON.stringify(okey) + '||'); const key1 = await p.evaluate(a => rappKey(a), SNAKE);
  // ---- not allowed
  await p.evaluate(a => rappRunCode(a.name, a.html, a), SNAKE);
  const ask = await p.waitForSelector('.rappnet63', {timeout: 8000}).then(() => 1, () => 0);
  await p.waitForTimeout(1200);
  let r = res(await ga(p));
  const wq = ask ? await p.evaluate(() => document.querySelector('.rappnet63 p').textContent + ' [' + [...document.querySelectorAll('.rappnet63 button')].map(x => x.textContent).join('] [') + ']') : '';
  ok('1. not allowed: fetch, XHR, WebSocket, a picture all refused', r.fetch == 'refused' && r.xhr == 'refused' && r.ws == 'refused' && r.img == 'refused', r);
  ok('1. ...rudolfd (its API, its page, its other port), plain ws: and https: on 127.0.0.1 refused too', r.rudolfd == 'refused' && r.rudolfdapi == 'refused' && r.ext == 'refused' && r.ws2 == 'refused' && r['https-local'] == 'refused', r);
  await nav(p);
  ok('1. ...nothing reached either side (the form, its own frame navigated, a frame of its own with an allowed app\'s key included)', !hits.length && !frames.some(f => f.includes(okey)), [hits, frames]);
  ok('1. ...and its first try asked once: "Net App wants to use the internet. [Not now] [Allow]"', ask && wq == 'Net App wants to use the internet. [Not now] [Allow]', wq);
  ok('1. ...the desktop\'s own policy reported nothing', !reps.length, reps);
  // ---- Allow: kept by rudolfd, the app starts again with the internet
  await p.evaluate(() => document.querySelector('.rappnet63 .y').click()); await p.waitForTimeout(2500);
  const L = JSON.parse(api('get').split('|')[1]);
  ok('2. Allow: kept by rudolfd for this account and this app (its key), by name', L.items.some(x => x.key == key1 && x.allow && x.name == 'Net App'), L);
  r = res(await ga(p));
  ok('2. ...the app, started again, reaches the internet: fetch, XHR, a picture (https:)', r.fetch == 'net ok' && r.xhr == 'net ok' && r.img == 'loaded', r);
  ok('2. ...but still never rudolfd (its API, its page, its other port), plain ws: or http:', r.rudolfd == 'refused' && r.rudolfdapi == 'refused' && r.ext == 'refused' && r.ws2 == 'refused', r);
  await nav(p);
  ok('2. ...nor a form or its frame navigated (no way out but the requests its policy names), nor the desktop\'s address', hits.every(h => /^net GET \/leak-(fetch|xhr|img\.gif|ws)/.test(h)) && !hits.some(h => /^desk|leak-form/.test(h)), hits);
  ok('2. ...and was not asked again', !(await p.$('.rappnet63')));
  await p.evaluate(() => wins.filter(w => /^rapp:/.test(w.app)).forEach(w => w.close()));
  // ---- Settings › Privacy › Apps and the internet: listed, taken back
  const set = await p.evaluate(async () => { const c = document.createElement('div'); document.body.appendChild(c); privPanel(c); for (let i = 0; i < 50 && !c.querySelector('.an63 tbody tr td:nth-child(3) button'); i++) await new Promise(r => setTimeout(r, 100));
    return [c.querySelector('.an63 h4') && c.querySelector('.an63 h4').textContent, [...c.querySelectorAll('.an63 tbody tr')].map(r => [...r.cells].map(x => x.textContent).join('|'))] });
  ok('3. Settings › Privacy › Apps and the internet lists the account\'s choices', set[0] == 'Apps and the internet' && set[1].includes('Net App|Allowed|Take back') && set[1].includes('Other|Allowed|Take back'), set);
  await p.evaluate(() => { const r = [...document.querySelectorAll('.an63 tbody tr')].find(r => r.cells[0].textContent == 'Net App'); r.querySelector('button').click() });
  await p.waitForTimeout(800);
  const set2 = await p.evaluate(() => [[...document.querySelectorAll('.an63 tbody tr')].map(r => [...r.cells].map(x => x.textContent).join('|')), document.querySelector('.an63 .anm').textContent]);
  ok('3. ...Take back: Not allowed, said', set2[0].includes('Net App|Not allowed|Allow') && set2[1] == 'Taken back.', set2);
  hits.length = 0; await p.evaluate(a => rappRunCode(a.name, a.html, a), SNAKE); await p.waitForTimeout(2500);
  r = res(await ga(p));
  ok('3. ...taken back: refused again, nothing reached, and not asked again (once per app)', r.fetch == 'refused' && r.xhr == 'refused' && r.img == 'refused' && !hits.length && !(await p.$('.rappnet63')), [r, hits]);
  await p.evaluate(() => wins.filter(w => /^rapp:/.test(w.app)).forEach(w => w.close()));
  // ---- another account: ann's choice is not bob's
  api('post', 'allow', 'key=' + key1 + '&name=Net App'); signIn('bob'); hits.length = 0;
  await p.evaluate(a => rappRunCode(a.name, a.html, a), SNAKE);
  const ask2 = await p.waitForSelector('.rappnet63', {timeout: 8000}).then(() => 1, () => 0); await p.waitForTimeout(800); r = res(await ga(p));
  ok('4. another account: the app (allowed by ann) reaches nothing for bob, and bob is asked', r.fetch == 'refused' && !hits.length && ask2, [r, hits]);
  await p.evaluate(() => document.querySelector('.rappnet63 .n').click()); await p.waitForTimeout(500);
  const Lb = JSON.parse(api('get').split('|')[1]); signIn('ann'); const La = JSON.parse(api('get').split('|')[1]);
  ok('4. ...bob\'s Not now is kept as his (not allowed), and ann\'s choice stays hers', Lb.items.length == 1 && !Lb.items[0].allow && La.items.some(x => x.key == key1 && x.allow), [Lb, La]);
  ok('5. the desktop\'s own policy reported nothing throughout', !reps.length, reps);
  await b.close(); srv.close(); net.close(); fs.rmSync(T, {recursive: true, force: true});
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
