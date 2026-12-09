// 1.6.4 (docs/plan-1.6.4.md Part 13, items 1 and 2): the page's half of USB devices held while the screen is locked
// (usbhold64.js): the lock screen tells rudolfd (POST usb/hold/lock) once; the unlock (the password; a finger's done)
// and a sign-in let the held devices in (POST usb/hold/unlock); a wrong password does not; nothing is asked of a page
// with no rudolfd. A stand-in rudolfd that records the requests.   node usbhold64_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8644;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const log = [];
const srv = http.createServer((q, s) => { const [u0] = q.url.split('?'); const u = decodeURIComponent(u0);
  let body = ''; q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html' || u == '/nord.html') { s.writeHead(200, {'content-type': 'text/html'});
      const h = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
      return s.end(u == '/nord.html' ? h : h.replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
      const a = u.slice(5); if (a.startsWith('usb/hold')) log.push(q.method + ' ' + a);
      s.writeHead(200, {'content-type': 'application/json'});
      return s.end(JSON.stringify(a == 'usb/hold/unlock' ? {ok: true, in: ['Maker Stick (USB drive)'], asked: []} : a == 'info' ? {ok: true, live: 0} : {ok: true})) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof lockScreen == 'function' && typeof usbHoldPost == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x'}];USER=ACCTS[0];pwCheck=async(a,pw)=>a.n=='Ann'&&pw=='sesame';window.fidoGate=async()=>'none';return 1})()`);
  await wait(800); log.length = 0;
  await q('lockScreen()'); await wait(400);
  ok('1. the lock screen tells rudolfd once: POST usb/hold/lock', log.join('|') == 'POST usb/hold/lock', log);
  await q('lockScreen()'); await wait(300);
  ok('2. locking again while locked asks nothing more', log.join('|') == 'POST usb/hold/lock', log);
  await p.fill('#lockov .lkp', 'nope'); await p.keyboard.press('Enter'); await wait(500);
  ok('3. a wrong password lets nothing in', !log.includes('POST usb/hold/unlock') && await q("!!document.getElementById('lockov')"), log);
  await p.fill('#lockov .lkp', 'sesame'); await p.keyboard.press('Enter'); await wait(600);
  ok('4. the right password: unlocked, POST usb/hold/unlock', log.join('|') == 'POST usb/hold/lock|POST usb/hold/unlock' && !(await q("!!document.getElementById('lockov')")), log);
  ok('5. the screen saver\'s own unlock hook still runs (chained, not replaced)', await q("typeof window.__lockDone=='function'&&/usbHoldPost/.test(String(window.__lockDone))"));
  // a finger (fprint63.js's done): the same __lockDone
  log.length = 0; await q('lockScreen()'); await wait(300); await q("window.__lockDone()"); await wait(300);
  ok('6. an unlock by another way (the hook every unlock calls) lets them in too', log.join('|') == 'POST usb/hold/lock|POST usb/hold/unlock', log);
  await q("(()=>{const o=document.getElementById('lockov');o&&o.remove();LOCKED=false})()");
  log.length = 0; await q('window.__afterLogin&&__afterLogin()'); await wait(800);
  ok('7. a sign-in lets in anything left held', log.includes('POST usb/hold/unlock'), log);
  ok('8. no page errors', !errs.length, errs);
  // a page with no rudolfd (the web demo): asks nothing
  const p2 = await b.newPage(); const e2 = []; p2.on('pageerror', e => e2.push(e.message));
  await p2.goto(`http://127.0.0.1:${PORT}/nord.html`); await p2.waitForFunction(() => typeof usbHoldPost == 'function', null, {timeout: 30000});
  log.length = 0;
  await p2.evaluate(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x'}];USER=ACCTS[0];lockScreen();return 1})()`);
  await wait(400);
  ok('9. without rudolfd nothing is asked, and the lock screen still comes', !log.length && await p2.evaluate("!!document.getElementById('lockov')"), [log, e2]);
  await b.close(); srv.close();
  console.log(`${R.filter(x => x).length}/${R.length}`); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
