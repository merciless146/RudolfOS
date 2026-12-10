// 1.6.4 (docs/plan-1.6.4.md Part 13, items 1 and 2): the page's half of USB devices held while the screen is locked
// (usbhold64.js): the lock screen tells rudolfd (POST usb/hold/lock) once; the unlock (the password; a finger's done)
// and a sign-in let the held devices in (POST usb/hold/unlock); a wrong password does not; nothing is asked of a page
// with no rudolfd. Then (4b, 10-21: the question's box, built by Claude in Freebuff's place, the owner 2026-12-07): the page
// says it can ask (usb/hold/asker?on=1), what the unlock let in is said once, and "A new keyboard was plugged in: allow it?"
// comes from rudolfd's usb event and GET usb/hold's "ask", answered Allow or Don't allow, gone when the keyboard is unplugged.
// A stand-in rudolfd that records the requests and hands out events.   node usbhold64_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8644;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const log = [], posts = () => log.filter(x => x.startsWith('POST')); let ASK = null; const EVQ = [], EVW = [];
const evPush = t => { EVQ.push(t); while (EVW.length) { const s = EVW.shift(); s.writeHead(200, {'content-type': 'application/json'}); s.end(JSON.stringify({ok: true, events: EVQ.splice(0).join('\n') + '\n'})) } };
const srv = http.createServer((q, s) => { const [u0] = q.url.split('?'); const u = decodeURIComponent(u0);
  let body = ''; q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html' || u == '/nord.html') { s.writeHead(200, {'content-type': 'text/html'});
      const h = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
      return s.end(u == '/nord.html' ? h : h.replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') { if (EVQ.length) { s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify({ok: true, events: EVQ.splice(0).join('\n') + '\n'})) }
        EVW.push(s); return setTimeout(() => { const i = EVW.indexOf(s); if (i >= 0) { EVW.splice(i, 1); s.writeHead(200); s.end('{"ok":true,"events":""}') } }, 20000) }
      const a = u.slice(5), qs = q.url.includes('?') ? '?' + q.url.split('?')[1] : ''; if (a.startsWith('usb/hold')) log.push(q.method + ' ' + a + qs);
      const J = {'content-type': 'application/json'};
      if (a == 'usb/hold' && q.method == 'GET') return s.writeHead(200, J), s.end(JSON.stringify({ok: true, locked: false, asker: true, keyboard: true, held: [], ask: ASK, kept: []}));
      if (/^usb\/hold\/(allow|deny)$/.test(a)) { const d = new URLSearchParams(qs.slice(1)).get('dev'); if (!ASK || ASK.dev != d) { s.writeHead(409, {'content-type': 'application/json'}); return s.end('{"ok":false,"error":"that device was not asked about"}') }
        ASK = null; s.writeHead(200, J); return s.end(JSON.stringify({ok: true, message: a.endsWith('allow') ? 'allowed' : 'not allowed'})) }
      s.writeHead(200, J); return s.end(JSON.stringify(a == 'usb/hold/unlock' ? {ok: true, in: ['Maker Stick (USB drive)'], asked: []} : a == 'info' ? {ok: true, live: 0} : {ok: true})) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof lockScreen == 'function' && typeof usbHoldPost == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x'}];USER=ACCTS[0];pwCheck=async(a,pw)=>a.n=='Ann'&&pw=='sesame';window.fidoGate=async()=>'none';return 1})()`);
  await wait(800);
  ok('10. once loaded, the page says it can ask about a new keyboard (POST usb/hold/asker?on=1), and looks for a question',
    log.includes('POST usb/hold/asker?on=1') && log.includes('GET usb/hold') && !(await q("!!document.querySelector('.usb64q')")), log);
  log.length = 0;
  await q('lockScreen()'); await wait(400);
  ok('1. the lock screen tells rudolfd once: POST usb/hold/lock', posts().join('|') == 'POST usb/hold/lock', log);
  await q('lockScreen()'); await wait(300);
  ok('2. locking again while locked asks nothing more', posts().join('|') == 'POST usb/hold/lock', log);
  await p.fill('#lockov .lkp', 'nope'); await p.keyboard.press('Enter'); await wait(500);
  ok('3. a wrong password lets nothing in', !log.includes('POST usb/hold/unlock') && await q("!!document.getElementById('lockov')"), log);
  await p.fill('#lockov .lkp', 'sesame'); await p.keyboard.press('Enter'); await wait(600);
  ok('4. the right password: unlocked, POST usb/hold/unlock', posts().join('|') == 'POST usb/hold/lock|POST usb/hold/unlock' && !(await q("!!document.getElementById('lockov')")), log);
  ok('4b. what the unlock let in is said once: "Plugged in while the screen was locked, now let in: Maker Stick (USB drive)."',
    await q("(document.body.innerText.match(/Plugged in while the screen was locked, now let in: Maker Stick \\(USB drive\\)\\./g)||[]).length==1"), await q("document.body.innerText.slice(-400)"));
  ok('5. the screen saver\'s own unlock hook still runs (chained, not replaced)', await q("typeof window.__lockDone=='function'&&/usbHoldUnlock/.test(String(window.__lockDone))"));
  // a finger (fprint63.js's done): the same __lockDone
  log.length = 0; await q('lockScreen()'); await wait(300); await q("window.__lockDone()"); await wait(300);
  ok('6. an unlock by another way (the hook every unlock calls) lets them in too', posts().join('|') == 'POST usb/hold/lock|POST usb/hold/unlock', log);
  await q("(()=>{const o=document.getElementById('lockov');o&&o.remove();LOCKED=false})()");
  log.length = 0; await q('window.__afterLogin&&__afterLogin()'); await wait(800);
  ok('7. a sign-in lets in anything left held', log.includes('POST usb/hold/unlock'), log);
  // ---- the question
  log.length = 0; ASK = {dev: '1-7', name: 'Evil <b>Corp</b> Keys & Co', id: '1234:5678:X', kind: 'Keyboard'}; evPush('usb {"a":"ask","dev":"1-7"}');
  await p.waitForSelector('.usb64q', {timeout: 6000}).catch(() => null);
  if (process.env.USBHOLD_SHOTS) { const hid = await q("(()=>{const h=[];for(const e of document.querySelectorAll('body *')){const c=getComputedStyle(e);if(!e.closest('.usb64q')&&c.position=='fixed'&&+c.zIndex>99990&&c.visibility!='hidden'){e.style.visibility='hidden';h.push(1)}}return h.length})()");
    await p.locator('.usb64q').screenshot({path: process.env.USBHOLD_SHOTS + '/page-usbq.png'}) }   // (USBHOLD_SHOTS=DIR: the box kept, to look at; the notifications above it hidden)
  const box = await q("(()=>{const b=document.querySelector('.usb64q');if(!b)return null;const r=b.getBoundingClientRect();return {t:b.innerText,x:innerWidth-r.right,y:innerHeight-r.bottom,w:r.width,b:[...b.querySelectorAll('button')].map(x=>x.textContent),bold:!!b.querySelector('b'),foc:b.contains(document.activeElement)}})()");
  ok('11. rudolfd\'s usb event "ask": the box, "A new keyboard was plugged in: allow it?" and the keyboard\'s name as text (no markup)',
    box && /A new keyboard was plugged in: allow it\?/.test(box.t) && box.t.includes('Evil <b>Corp</b> Keys & Co') && !box.bold && log.includes('GET usb/hold'), box);
  ok('12. ...at the bottom right, as Bluetooth\'s pairing box (16 px from the edge, 64 from the bottom, 340 px of text at most), Don\'t allow then Allow, without taking the keyboard\'s focus',
    box && Math.abs(box.x - 16) < 1 && Math.abs(box.y - 64) < 1 && box.w <= 374 && box.b.join('|') == "Don't allow|Allow" && !box.foc, box);
  await p.click('.usb64q button.pri'); await wait(500);
  ok('13. Allow: POST usb/hold/allow?dev=1-7, the box gone', log.includes('POST usb/hold/allow?dev=1-7') && !(await q("!!document.querySelector('.usb64q')")), log);
  log.length = 0; ASK = {dev: '3-1.4', name: 'Stick', id: 'a:b:', kind: 'Keyboard'}; evPush('usb {"a":"ask","dev":"3-1.4"}');
  await p.waitForSelector('.usb64q', {timeout: 6000}).catch(() => null);
  await p.click(".usb64q button:not(.pri)"); await wait(500);
  ok('14. Don\'t allow: POST usb/hold/deny?dev=3-1.4, the box gone', log.includes('POST usb/hold/deny?dev=3-1.4') && !(await q("!!document.querySelector('.usb64q')")), log);
  log.length = 0; ASK = {dev: '2-2', name: 'Gone soon', id: 'c:d:', kind: 'Keyboard'}; evPush('usb {"a":"ask","dev":"2-2"}');
  await p.waitForSelector('.usb64q', {timeout: 6000}).catch(() => null); const up = await q("!!document.querySelector('.usb64q')");
  ASK = null; await wait(3800);   // (unplugged: no event comes; rudolfd's "ask" is null)
  ok('15. a keyboard unplugged while asked about: the box goes by itself (GET usb/hold every 3 s while it is up)', up && !(await q("!!document.querySelector('.usb64q')")), log);
  log.length = 0; await wait(3500);
  ok('16. ...and with no box up, nothing is asked again and again', !log.includes('GET usb/hold'), log);
  ASK = {dev: '2-3', name: 'Another', id: 'e:f:', kind: 'Keyboard'}; evPush('usb {"a":"ask","dev":"2-3"}'); await p.waitForSelector('.usb64q', {timeout: 6000}).catch(() => null);
  ASK = {dev: '2-4', name: 'Second one', id: 'g:h:', kind: 'Keyboard'}; evPush('usb {"a":"denied","dev":"2-3"}'); await wait(800);
  const t17 = await q("(document.querySelector('.usb64q')||{}).innerText||''");
  ok('17. answered elsewhere: the next keyboard waiting is asked about (one question at a time)', t17.includes('Second one') && !t17.includes('Another'), t17);
  ASK = null; await p.click('.usb64q button.pri'); await wait(500);
  ok('18. an answer to a question rudolfd no longer asks (409): no error shown, the box gone', !(await q("!!document.querySelector('.usb64q')")) && !(await q("/was not taken|not asked/.test(document.body.innerText)")), log);
  log.length = 0; await q('window.__afterLogin&&__afterLogin()'); await wait(800);
  ok('19. a sign-in says again that the page can ask, then lets in what was held', log.indexOf('POST usb/hold/asker?on=1') >= 0 && log.indexOf('POST usb/hold/asker?on=1') < log.indexOf('POST usb/hold/unlock'), log);
  ok('20. the page never turns the question off (no asker?on=0)', !log.some(x => /asker\?on=0/.test(x)));
  ok('8. no page errors', !errs.length, errs);
  // a page with no rudolfd (the web demo): asks nothing
  const p2 = await b.newPage(); const e2 = []; p2.on('pageerror', e => e2.push(e.message));
  await p2.goto(`http://127.0.0.1:${PORT}/nord.html`); await p2.waitForFunction(() => typeof usbHoldPost == 'function', null, {timeout: 30000});
  log.length = 0;
  await p2.evaluate(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x'}];USER=ACCTS[0];lockScreen();return 1})()`);
  await wait(400);
  ok('9. without rudolfd nothing is asked, and the lock screen still comes', !log.length && await p2.evaluate("!!document.getElementById('lockov')"), [log, e2]);
  ok('21. ...and no keyboard question there', !(await p2.evaluate("!!document.querySelector('.usb64q')")));
  await b.close(); srv.close();
  console.log(`${R.filter(x => x).length}/${R.length}`); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
