// 1.6.3 (the security review of 2026-11-29): Guest's sign-in tells rudolfd (POST home/guest) before anything of Guest's runs, so
// rudolfd refuses any other account's files while Guest is signed in; Guest's sign-out sends end=1 (taken back on the live system
// only). An account's sign-in does not send it. A stand-in rudolfd records the requests.   node guestsess163_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) };
const CALLS = [];
const srv = http.createServer((q, s) => { const u = q.url; q.on('data', () => {}); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
    return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  if (u.startsWith('/api/events/wait')) return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
  if (u.startsWith('/api/')) { CALLS.push(q.method + ' ' + u.slice(5)); s.writeHead(200, {'content-type': 'application/json'});
    return s.end(u.startsWith('/api/home?') || u == '/api/home' ? '{"ok":true,"supported":false,"accounts":[],"session":""}' : '{"ok":true,"items":[]}') }
  s.writeHead(404); s.end() }) }).listen(8611, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  await p.goto('http://127.0.0.1:8611/'); await p.waitForFunction(() => typeof userLogin == 'function' && typeof FSREADY != 'undefined' && document.getElementById('lgguest'), null, {timeout: 30000});
  await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} const o = document.getElementById('oobe'); o && o.remove() });
  CALLS.length = 0;
  await p.evaluate(() => document.getElementById('lgguest').click());
  await p.waitForFunction(() => typeof USER != 'undefined' && USER && USER.r == 'guest', null, {timeout: 15000}); await wait(800);
  const gi = CALLS.findIndex(c => c == 'POST home/guest');
  ok('1. Guest signs in: rudolfd is told (POST home/guest)', gi >= 0, CALLS);
  const firstAcct = CALLS.findIndex(c => /[?&]acct=/.test(c));
  ok('2. ...before any request of Guest\'s names an account', gi >= 0 && (firstAcct < 0 || gi < firstAcct), CALLS.slice(0, 12));
  CALLS.length = 0; await p.evaluate(() => userLogout()); await wait(800);
  ok('3. Guest signs out: end=1 is sent', CALLS.includes('POST home/guest?end=1'), CALLS);
  CALLS.length = 0;
  await p.evaluate(async () => { const a = ACCTS.find(x => x.r != 'guest'); await userLogin(a, null) }); await wait(800);
  ok('4. an account\'s sign-in does not claim to be Guest', !CALLS.some(c => c.startsWith('POST home/guest')), CALLS);
  ok('5. no page errors', !errs.length, errs);
  await b.close(); srv.close(); const n = R.filter(x => x).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) });
