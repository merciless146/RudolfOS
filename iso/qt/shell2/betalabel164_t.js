// 1.6.4 (the owner, 2026-12-17: "the start button should read as 'X.X.Xb' as compared to 'X.X.X' when it's a non-promoted beta
// build"): the Start button shows the running release's own version (rudolfd's sys/status), "b" after it while that release is
// not a published stable one; the native desktop takes the same text from the page's catalogue. rudolfd stood in.
//   node betalabel164_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 300) : '')) };
let STATUS = null, CAT = [];
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0]; const body = []; q.on('data', c => body.push(c)); q.on('end', () => {
  const J = o => { s.writeHead(200, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(f)) } }
  if (u == '/api/events/wait') return setTimeout(() => J({ok: true, events: ''}), 20000);
  if (u == '/api/sys/status') return STATUS ? J(STATUS) : (s.writeHead(500), s.end());
  if (u == '/api/desktop/apps') { try { CAT.push(JSON.parse(Buffer.concat(body).toString()).ver) } catch (e) {} return J({ok: true}) }
  if (u.startsWith('/api/')) return J({ok: true});
  s.writeHead(404); s.end() }) }).listen(8643, '127.0.0.1');
const st = (version, runningStable, beta) => ({ok: true, current: {serial: 2026121715, version}, runningStable, beta, signer: 'official'});
async function label(b, status) {
  STATUS = status; const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8643/'); await p.waitForFunction(() => typeof osverDraw == 'function', null, {timeout: 30000});
  await p.waitForTimeout(2500);
  const t = await p.evaluate(() => (document.querySelector('#start .stv') || {}).textContent);
  const sh = await p.evaluate(() => typeof rverShown == 'function' ? rverShown() : null);
  const rv = await p.evaluate(() => RVER);
  await p.close(); return {t, sh, rv, errs};
}
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  let o = await label(b, st('1.6.4.261217', false, true));
  ok('1. a beta (not a published stable release): "Rudolf OS 1.6.4b", the running release\'s three numbers', o.t == 'Rudolf OS 1.6.4b', o);
  o = await label(b, st('1.6.4', true, false));
  ok('2. a promoted (stable) release: "Rudolf OS 1.6.4", no b', o.t == 'Rudolf OS 1.6.4', o);
  o = await label(b, st('1.6.4', true, true));
  ok('3. stable, though the computer gets beta versions: no b (it is the release that counts)', o.t == 'Rudolf OS 1.6.4', o);
  o = await label(b, st('1.6.4', null, true));
  ok('4. no stable list kept yet, on the beta channel: b', o.t == 'Rudolf OS 1.6.4b', o);
  o = await label(b, st('1.6.4', null, false));
  ok('5. no stable list kept yet, not on the beta channel: no b', o.t == 'Rudolf OS 1.6.4', o);
  o = await label(b, null);
  ok('6. rudolfd not answering: the page\'s own version (RVER), as before', o.t == 'Rudolf OS ' + o.rv && !o.errs.length, o);
  o = await label(b, st('a test build', false, true));
  ok('7. a version with no numbers: the page\'s own, as before', o.t == 'Rudolf OS ' + o.rv, o);
  ok('8. no page errors', !o.errs.length, o.errs);
  // the native desktop: its Start button prints the catalogue's "ver" (rudolf-native.c), which the page now sends as shown
  const one = fs.readFileSync(path.join(__dirname, '../../../desktop/oneapp59.js'), 'utf8'), nat = fs.readFileSync(path.join(__dirname, '../../sys/rudolf-native.c'), 'utf8');
  ok('9. the native desktop gets the same text: the catalogue sends rverShown(), and a change of it sends the catalogue again',
    /ver:typeof rverShown=='function'\?String\(rverShown\(\)\)/.test(one) && /df,typeof rverShown=='function'\?rverShown\(\):''\]/.test(one) && /jstr\(v, "ver", VER, sizeof VER\)/.test(nat) && /"Rudolf OS%s%s", VER\[0\] \? " " : "", VER\)/.test(nat));
  await b.close(); srv.close();
  const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
