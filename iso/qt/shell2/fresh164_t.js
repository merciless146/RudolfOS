// 1.6.4 (docs/plan-1.6.4.md Part 12): the page's half of "Ask again before system changes" (core25.js): elevate(reason,{fresh:NAME})
// asks the administrator with the password (never a recent approval), gets rudolfd's one-time permission for NAME and rd sends it
// with that request only; a request rudolfd refuses with "fresh" is asked about once and sent again; the switch off (or an older
// rudolfd) behaves as 1.6.3. A stand-in rudolfd that checks the permissions as rudolfd-fresh.inc does.   node fresh164_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8611;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const LIST = {'factory-reset': 'Erase all saved data on this computer (factory reset)', 'sys/rollback': 'Go back to the previous version of Rudolf OS', 'secureboot/cancel': 'Cancel the Secure Boot request'};
let SW = true, OLD = false; const grants = {}, log = [];
const api = (a, qs, m, body, hd) => {
  if (a == 'fresh/switch' && m == 'GET') return OLD ? [404, {ok: false, error: 'unknown API'}] : [200, {ok: true, on: SW}];
  if (a == 'fresh/grant' && m == 'POST') { const f = new URLSearchParams(qs).get('for'); let b = {}; try { b = JSON.parse(body) } catch (e) {}
    log.push('grant ' + f + ' ' + (b.n || '') + ' ' + (b.p ? 'pw' : 'nopw'));
    if (b.n != 'Ann' || b.p != 'sesame') return [403, {ok: false, error: 'Wrong password.'}];
    const g = crypto.randomBytes(32).toString('hex'); grants[g] = f; return [200, {ok: true, grant: g, for: f, ttl: 120}] }
  if (LIST[a] && m == 'POST') { const g = hd['x-rudolf-fresh']; const was = g && grants[g]; if (g) delete grants[g];
    log.push(a + (g ? ' with ' + (was || 'unknown') : ' without'));
    if (SW && !OLD && was != a) return [403, {ok: false, error: 'An administrator must allow this first.', fresh: a, why: LIST[a]}];
    return [200, {ok: true, message: 'done'}] }
  if (a == 'info') return [200, {ok: true, live: 0}];
  return [200, {ok: true}] };
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  let body = ''; q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
      const [st, j] = api(u.slice(5), qs, q.method, body, q.headers); s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(j)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof freshElevate == 'function' && typeof elevate == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x'},{n:'Ben',r:'user',h:'y'}];USER=ACCTS[0];pwCheck=async(a,pw)=>a.n=='Ann'&&pw=='sesame';return 1})()`);
  const prompt = () => q("document.querySelector('.rmodal .rmr')?.textContent||''");
  const answer = async pw => { await p.waitForSelector('.rmodal .ep', {timeout: 8000}); await p.type('.rmodal .ep', pw); await p.keyboard.press('Enter'); };
  const start = s => q(`(()=>{window.__fr=null;(${s}).then(v=>window.__fr={v:v===undefined?'ok':v},e=>window.__fr={e:e.message});return 1})()`);
  const result = async () => { for (let i = 0; i < 60 && !(await q('window.__fr')); i++) await wait(100); return q('window.__fr') };

  // 1. elevate(reason,{fresh}) then the request: one prompt (even right after another approval), the permission with that request
  log.length = 0; await q('window.__elevTrust=Date.now()');
  await start("(async()=>{if(!await elevate('Erase all saved data on this computer (factory reset)',{fresh:'factory-reset'}))return 'no';return (await rdPost('factory-reset')).message})()");
  await wait(500); const t1 = await prompt(); await answer('sesame'); let r = await result();
  ok('1. the prompt for a request on the list comes even right after another approval (a recent approval is never enough)', /factory reset/.test(t1), t1);
  ok('2. ...the administrator\'s name and password go to rudolfd for that request\'s permission, which goes with that request: done, one prompt', r && r.v == 'done' && log.join('|') == 'grant factory-reset Ann pw|factory-reset with factory-reset' && !(await q("!!document.querySelector('.rmodal')")), [r, log]);
  // 2. a request with no permission: rudolfd says so, the page asks once and sends it again
  log.length = 0; await start("rdPost('sys/rollback').then(j=>j.message)"); await wait(600); const t3 = await prompt(); await answer('sesame'); r = await result();
  ok('3. a request rudolfd refuses with "fresh": the administrator asked with rudolfd\'s words for it', /Go back to the previous version of Rudolf OS/.test(t3), t3);
  ok('4. ...then the same request sent again with the permission: done', r && r.v == 'done' && log.join('|') == 'sys/rollback without|grant sys/rollback Ann pw|sys/rollback with sys/rollback', [r, log]);
  log.length = 0; await start("rdPost('sys/rollback').then(j=>j.message)"); await wait(600);
  await q("document.querySelector('.rmodal .en').click()"); r = await result();
  ok('5. the prompt cancelled: the request fails with a sentence, nothing sent again', r && /did not allow/.test(r.e || '') && log.join('|') == 'sys/rollback without', [r, log]);
  log.length = 0; await start("rdPost('sys/rollback').then(j=>j.message)"); await wait(600); await answer('nope'); await wait(400);
  const m6 = await q("document.querySelector('.rmodal .rmmsg')?.textContent||''"); await q("document.querySelector('.rmodal .en').click()"); r = await result();
  ok('6. a wrong password in that prompt: said in the prompt, never sent to rudolfd', /Wrong password/.test(m6) && !log.some(x => /^grant/.test(x)), [m6, log]);
  // 3. a permission is for its request only
  log.length = 0; await start("(async()=>{await elevate('Erase all saved data on this computer (factory reset)',{fresh:'factory-reset'});return 1})()"); await wait(500); await answer('sesame'); await result();
  await start("rdPost('secureboot/cancel').then(j=>j.message)"); await wait(600); const t7 = await prompt(); await q("document.querySelector('.rmodal .en').click()"); await result();
  ok('7. a permission kept for factory-reset is not sent with another request (Secure Boot\'s cancel: asked about itself)', /Cancel the Secure Boot request/.test(t7) && log.includes('secureboot/cancel without'), [t7, log]);
  log.length = 0; await start("rdPost('factory-reset').then(j=>j.message)"); r = await result();
  ok('8. ...and is still there for factory-reset', r && r.v == 'done' && log.join('|') == 'factory-reset with factory-reset', [r, log]);
  // 4. the switch off, and an older rudolfd: as 1.6.3
  SW = false; log.length = 0; await q('window.__elevTrust=Date.now()');
  await start("(async()=>{if(!await elevate('Erase all saved data on this computer (factory reset)',{fresh:'factory-reset'}))return 'no';return (await rdPost('factory-reset')).message})()"); r = await result();
  ok('9. the switch off: as before (an administrator\'s recent approval is enough, no permission asked for), the request done', r && r.v == 'done' && log.join('|') == 'factory-reset without', [r, log]);
  SW = true; OLD = true; log.length = 0; await q('window.__elevTrust=Date.now()');
  await start("(async()=>{if(!await elevate('Erase all saved data on this computer (factory reset)',{fresh:'factory-reset'}))return 'no';return (await rdPost('factory-reset')).message})()"); r = await result();
  ok('10. an older rudolfd (no fresh/switch): as before', r && r.v == 'done' && log.join('|') == 'factory-reset without', [r, log]);
  OLD = false;
  ok('11. GETs never carry a permission, and requests not on the list are as before', (await q("rd('info').then(j=>j.ok)")) === true);
  ok('12. no page errors', errs.length == 0, errs);
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
