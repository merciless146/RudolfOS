// 1.6.4 (docs/plan-1.6.4.md Part 12, item 2): Settings › Security › "Ask again before system changes" (desktop/fresh64.js), the page's
// row on Standard and Lite. A stand-in rudolfd that answers fresh/switch and fresh/grant as rudolfd-fresh.inc does: the switch's off
// is refused without a one-time permission for "fresh/switch" itself; on needs nothing.   node fresh164row_t.js [CHROME]
// (port 8772)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8772;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
let SW = true, OLD = false; const grants = {}, log = [];
const api = (a, qs, m, body, hd) => {
  const Q = new URLSearchParams(qs);
  if (a == 'fresh/switch' && OLD) return [404, {ok: false, error: 'unknown API'}];
  if (a == 'fresh/switch' && m == 'GET') return [200, {ok: true, on: SW}];
  if (a == 'fresh/grant' && m == 'POST') { const f = Q.get('for'); let b = {}; try { b = JSON.parse(body) } catch (e) {}
    log.push('grant ' + f + ' ' + (b.n || '') + ' ' + (b.p ? 'pw' : 'nopw'));
    if (f != 'fresh/switch') return [400, {ok: false, error: 'for: a request that asks again before system changes'}];
    if (b.n != 'Ann' || b.p != 'sesame') return [403, {ok: false, error: 'Wrong password.'}];
    const g = crypto.randomBytes(32).toString('hex'); grants[g] = f; return [200, {ok: true, grant: g, for: f, ttl: 120}] }
  if (a == 'fresh/switch' && m == 'POST') { const on = (Q.get('on') || '')[0] == '1', g = hd['x-rudolf-fresh'], was = g && grants[g]; if (g) delete grants[g];
    log.push('switch on=' + Q.get('on') + (g ? ' with ' + (was || 'unknown') : ' without'));
    if (!on && SW && was != 'fresh/switch') return [403, {ok: false, error: 'An administrator must allow this first.', fresh: 'fresh/switch', why: 'Stop asking again before system changes'}];
    SW = on; return [200, {ok: true, message: on ? 'on' : 'off'}] }
  if (a == 'info') return [200, {ok: true, live: 0}];
  if (a == 'secureboot/status') return [200, {ok: true, efi: true, on: true, lockdown: 'none [integrity] confidentiality'}];
  return [200, {ok: true}] };
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  let body = ''; q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
      const [st, j] = api(u.slice(5), qs || '', q.method, body, q.headers); s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(j)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = [], tt = []; p.on('pageerror', e => { if (/fresh|secPanel|elevate/.test((e.stack || '') + e.message)) errs.push(e.message) });
  p.on('console', m => { if (/TrustedHTML|Trusted Type/i.test(m.text())) tt.push(m.text()) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof freshRow == 'function' && typeof settings == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  const as = who => q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x'},{n:'Ben',r:'user',h:'y'}];USER=ACCTS[${who == 'Ben' ? 1 : 0}];pwCheck=async(a,pw)=>a.n=='Ann'&&pw=='sesame';return 1})()`);
  const open = async () => { await q("(()=>{if(window.SW&&SW.el&&document.body.contains(SW.el)){SW._ok=1;SW.close()}settings('sec');return 1})()"); await p.waitForSelector('.fresh64 .frsw', {timeout: 8000}); await wait(600) };
  const row = () => q("(()=>{const b=document.querySelector('.fresh64'),c=b&&b.querySelector('.frsw');return b&&{h:b.querySelector('h4').textContent,l:b.querySelector('.r2>label').textContent,ck:c.parentElement.textContent.trim(),on:c.checked,dis:c.disabled,line:b.querySelector('.frs').textContent,afterSb:!!(b.previousElementSibling&&b.previousElementSibling.classList.contains('sb28'))}})()");
  const prompt = () => q("document.querySelector('.rmodal .rmr')?.textContent||''");
  const modal = () => q("!!document.querySelector('.rmodal')");
  const answer = async pw => { await p.waitForSelector('.rmodal .ep', {timeout: 8000}); await p.type('.rmodal .ep', pw); await p.keyboard.press('Enter') };
  const until = async (f, ms) => { for (let i = 0; i < ms / 100; i++) { if (await f()) return true; await wait(100) } return false };

  // 1. the row, for an administrator, with the switch on
  await as('Ann'); await open(); let r = await row();
  ok('1. Security Settings has the row after Secure Boot: "System changes", Ask again, "Ask again before system changes", ticked', r && r.h == 'System changes' && r.l == 'Ask again' && r.ck == 'Ask again before system changes' && r.on && !r.dis && r.afterSb, r);
  ok('2. ...with a short line under it saying what it does', r && /each ask for an administrator's password again/.test(r.line) && /checks the answer itself/.test(r.line), r && r.line);
  const lay = await q("(()=>{const b=document.querySelector('.fresh64'),c=b.querySelector('label.ck').getBoundingClientRect(),s=b.querySelector('.frs').getBoundingClientRect();return {ck:c.bottom,s:s.top}})()");
  ok('3. ...the line under the switch (as the firewall\'s)', lay.s >= lay.ck - 1, lay);
  // 2. off: the administrator, for this very request, even right after another approval; then the request with its permission
  log.length = 0; await q('window.__elevTrust=Date.now()'); await p.click('.fresh64 .frsw'); await until(modal, 3000);
  const t4 = await prompt(); r = await row();
  ok('4. unticked: the administrator asked first ("Stop asking again before system changes"), even right after another approval; nothing sent yet, still ticked', /Stop asking again before system changes/.test(t4) && log.length == 0 && r.on, [t4, log, r]);
  await answer('sesame'); await until(async () => !(await row()).on, 4000); r = await row();
  ok('5. ...the password: rudolfd\'s permission for fresh/switch, sent with fresh/switch?on=0 only', log.join('|') == 'grant fresh/switch Ann pw|switch on=0 with fresh/switch' && !SW, log);
  ok('6. ...the box unticked, the line says it is off', !r.on && /^Off ⚠/.test(r.line) && !(await modal()), r);
  // 3. on again: nothing asked
  log.length = 0; await p.click('.fresh64 .frsw'); await until(async () => (await row()).on, 4000); r = await row();
  ok('7. ticked again: no prompt, fresh/switch?on=1 sent without a permission, the box ticked', SW && r.on && log.join('|') == 'switch on=1 without' && !(await modal()), [log, r]);
  // 4. off cancelled, or a wrong password: nothing sent, still on
  log.length = 0; await p.click('.fresh64 .frsw'); await until(modal, 3000); await q("document.querySelector('.rmodal .en').click()"); await wait(500); r = await row();
  ok('8. the prompt cancelled: nothing sent, still on', SW && r.on && log.length == 0, [log, r]);
  log.length = 0; await p.click('.fresh64 .frsw'); await until(modal, 3000); await answer('nope'); await wait(500);
  const m9 = await q("document.querySelector('.rmodal .rmmsg')?.textContent||''"); await q("document.querySelector('.rmodal .en').click()"); await wait(400); r = await row();
  ok('9. a wrong password: said in the prompt, nothing sent to rudolfd, still on', /Wrong password/.test(m9) && log.length == 0 && SW && r.on, [m9, log, r]);
  // 5. a script that sends the request itself is refused by rudolfd (here: its stand-in, as rudolfd-fresh.inc): the page asks
  log.length = 0; await q("(()=>{window.__fr=null;rdPost('fresh/switch?on=0').then(j=>window.__fr='done',e=>window.__fr='refused');return 1})()"); await until(modal, 3000);
  const t10 = await prompt(); await q("document.querySelector('.rmodal .en').click()"); await until(() => q('window.__fr'), 3000);
  ok('10. fresh/switch?on=0 sent with no permission: refused, the administrator asked (rudolfd\'s words), still on when cancelled', /Stop asking again before system changes/.test(t10) && (await q('window.__fr')) == 'refused' && SW && log[0] == 'switch on=0 without', [t10, log]);
  // 6. a standard account: seen, not changeable
  await as('Ben'); await open(); r = await row(); log.length = 0;
  await q("(()=>{const c=document.querySelector('.fresh64 .frsw');c.disabled=false;c.click();return 1})()"); await wait(700);
  ok('11. a standard account: the row shown, ticked and greyed; even a click forced on it changes nothing (no prompt, nothing sent)', r.on && r.dis && log.length == 0 && !(await modal()) && SW, [r, log]);
  // 7. an older rudolfd: not available
  await as('Ann'); OLD = true; await open(); r = await row(); OLD = false;
  ok('12. an older rudolfd (no fresh/switch): "not available", greyed', r.dis && r.line == 'not available', r);
  // 8. Search in Settings finds it
  await open(); const hits = await q("(()=>{const L=ssAll(SW.SEC);return ssMatch(L,'ask again').map(e=>e.k+'|'+(e.t||e.n||''))})()").catch(e => 'ERR ' + e.message);
  ok('13. Search in Settings: "ask again" finds it on Security Settings', Array.isArray(hits) && hits.some(h => /^sec\|/.test(h) && /Ask again/i.test(h)), hits);
  ok('14. no page errors, no Trusted Types reports', errs.length == 0 && tt.length == 0, [errs, tt]);
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
