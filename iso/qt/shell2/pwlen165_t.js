// 1.6.5 (docs/plan-1.6.5.md Part 9, item 1): a new password is at least 8 characters, in the real desktop page in Chromium: the steps of
// pwlen165_steps.js (the setup, accounts with a shorter password as before, User Settings, a reset; also on Lite: qt/webkit/
// pwlen165_ci.py), then with a stand-in rudolfd: the setup asks it and goes by its answer, and one that does not answer never
// stops it; the setup's step by keyboard alone; Debian's password. With a second argument, pictures of the step in every language at
// 1366 x 768 and 1920 x 1080, and nothing of it past the screen.   node pwlen165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), {STEPS} = require('./pwlen165_steps.js'), PORT = 8659, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + (typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
let RD = false, ANSWER = 'ok'; const asked = [];
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); let b = ''; q.on('data', d => b += d); q.on('end', () => {
  if (u.startsWith('/a/')) { const f = path.join(WWW, path.normalize(u)); if (f.startsWith(WWW) && fs.existsSync(f)) { s.writeHead(200, {'content-type': u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); return s.end(fs.readFileSync(f)) } s.writeHead(404); return s.end() }
  if (u.startsWith('/api/')) { const J = (c, j) => { s.writeHead(c, {'content-type': 'application/json'}); s.end(JSON.stringify(j)) };
    if (u == '/api/events/wait') return setTimeout(() => J(200, {ok: true, events: ''}), 15000);
    if (u == '/api/accounts/newpw') { asked.push(JSON.parse(b)); return ANSWER == 'ok' ? J(200, {ok: true, message: 'measured'}) : ANSWER == 'no' ? J(400, {ok: false, error: 'Use a password of at least 8 characters.'}) : ANSWER == 'old' ? J(404, {ok: false, error: 'unknown API'}) : q.socket.destroy() }
    if (u == '/api/debian/status') return J(200, {ok: true, installed: true, persist: true, version: '13', size: 1, free: 1, running: false});
    if (u == '/api/info') return J(200, {ok: true, live: 0}); return J(200, {ok: true}) }
  let h = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8'); if (RD) h = h.replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>');
  s.writeHead(200, {'content-type': 'text/html'}); s.end(h) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  const fresh = async (vp) => { const c = await b.newContext({viewport: vp || {width: 1366, height: 768}}), p = await c.newPage(); p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) }); await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForSelector('#oobe .nx', {timeout: 30000}); await wait(300); return {c, p} };
  try {
    { const {c, p} = await fresh(); await p.evaluate(STEPS); const r = await p.evaluate('__pwlen165()'); for (const [n, x, d] of r.checks) ok(n, x, d); ok('the steps ran to the end', r.checks.length == 24, r.checks.length); await c.close() }
    // the setup's step by keyboard alone, from its first page to the sign-in screen
    { const {c, p} = await fresh(); const k = x => p.keyboard.press(x), at = () => p.evaluate(() => { const e = document.activeElement; return e.className || e.id || e.tagName }), h = () => p.textContent('#oobe h2');
      const to = async cls => { for (let i = 0; i < 12; i++) { if ((await at()).split(' ').includes(cls)) return true; await k('Tab') } return false };
      const w = [await to('nx')]; await k('Enter'); await wait(200); w.push(await to('nx')); await k('Enter'); await wait(300); w.push(await at() == 'nm'); await p.keyboard.type('Ann'); await k('Tab'); w.push(await at() == 'p1'); await p.keyboard.type('seven77'); await k('Tab'); w.push(await at() == 'p2'); await p.keyboard.type('seven77'); await k('Enter'); await wait(300);
      w.push(/at least 8/.test(await p.textContent('#oobe .err'))); await k('Shift+Tab'); w.push(await at() == 'p1'); await k('End'); await p.keyboard.type('8'); await k('Tab'); await k('End'); await p.keyboard.type('8'); await k('Enter'); await wait(900); w.push(await h() == 'Privacy');
      w.push(await to('nx')); await k('Enter'); await wait(200); w.push(await to('nx')); await k('Enter'); await wait(1200);
      ok('25. the whole setup by keyboard alone, 7 mended to 8 on the way', w.every(Boolean) && await p.evaluate(async () => !document.getElementById('oobe') && await pwCheck(ACCTS[0], 'seven778')), w); await c.close() }
    // with rudolfd: it measures the password too, before the setup's last step
    RD = true; const steps = async (p, pw) => { await p.click('#oobe .nx'); await wait(150); await p.click('#oobe .nx'); await wait(250); await p.click('#oobe .nm'); await p.keyboard.type('Ann'); await p.click('#oobe .p1'); await p.keyboard.type(pw); await p.click('#oobe .p2'); await p.keyboard.type(pw); await p.click('#oobe .nx'); await wait(1200) };
    { asked.length = 0; const {c, p} = await fresh(); await steps(p, 'eight888'); const h = await p.textContent('#oobe h2'); await p.click('#oobe .nx'); await wait(150); await p.click('#oobe .nx'); await wait(900);
      const a = await p.evaluate(() => ACCTS[0].h); ok('26. rudolfd shown the password beside the very hash the account gets, once', h == 'Privacy' && asked.length == 1 && asked[0].p == 'eight888' && asked[0].h == a && !asked[0].own, [h, asked.length]); await c.close() }
    { ANSWER = 'no'; const {c, p} = await fresh(); await steps(p, 'eight888'); ok('27. ...refused by it: said, and the setup stays at that step', await p.textContent('#oobe h2') == 'Create your account' && /at least 8/.test(await p.textContent('#oobe .err')) && await p.evaluate(() => !document.querySelector('#oobe .nx').disabled)); await c.close() }
    for (const [a, w] of [['gone', 'one that does not answer'], ['old', 'a rudolfd from before the rule']]) { ANSWER = a; const {c, p} = await fresh(); await steps(p, 'eight888'); await p.click('#oobe .nx'); await wait(150); await p.click('#oobe .nx'); await wait(1500);
      ok(`28. ...${w}: the setup ends with the account made all the same (nobody is left without a way in)`, await p.evaluate(async () => !document.getElementById('oobe') && ACCTS[0].n == 'Ann' && await pwCheck(ACCTS[0], 'eight888'))); await c.close() }
    { ANSWER = 'gone'; const {c, p} = await fresh(); const r = await p.evaluate(async () => { ['oobe', 'login'].forEach(i => document.getElementById(i).remove()); ACCTS[0].h = await pwMake('abcd'); USER = ACCTS[0]; const o = {op: 'abcd', nn: '', p1: 'eight888', p2: 'eight888', cn: '', cp1: '', cp2: '', cr: 'user', pr: new Map(), pdel: new Set()}, a = await usrApplyCore(o); return [a, await pwCheck(USER, 'abcd')] });
      ok('29. a later change that rudolfd could not measure: nothing changed, said', !r[0].ok && /Nothing was changed/.test(r[0].m) && r[1], r); ANSWER = 'ok';
      const old = await p.evaluate(async () => { ACCTS[0].h = await hsh('wxyz'); return pwCheck(ACCTS[0], 'wxyz') }); ok('30. an account in the oldest form still signs in, measured as its own', old === true && asked.slice(-1)[0].own == 'admin', asked.slice(-1)); await c.close() }
    RD = false;
    if (OUT) { fs.mkdirSync(OUT, {recursive: true}); const over = [];
      for (const [w, h] of [[1366, 768], [1920, 1080]]) { const {c, p} = await fresh({width: w, height: h}); await p.click('#oobe .nx'); await wait(150); await p.click('#oobe .nx'); await wait(250); await p.click('#oobe .nm'); await p.keyboard.type('Annelise');
        for (const big of [false, true]) { await p.evaluate(b => { S.scale = b ? 125 : 100; S.touch = b; a11yApply(); applySet() }, big); for (const l of await p.evaluate('LANGS.map(x=>x[0])')) { await p.evaluate(l => { S.lang = l; a11yApply() }, l); await p.click('#oobe .p1'); await p.keyboard.press('Control+a'); await p.keyboard.type('abcdefgh'); await wait(150);
          const f = path.join(OUT, `account-${w}-${big ? 'large-' : ''}${l}.png`); await p.screenshot({path: f}); const x = await p.evaluate(() => { const B = document.querySelector('#oobe .oobox'), r = B.getBoundingClientRect(), k = [...B.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display != 'inline' && e.tagName != 'INPUT').map(e => e.className || e.tagName); return {t: r.top, b: innerHeight - r.bottom, k} }); if (x.t < 0 || x.b < 0 || x.k.length) over.push([w, big, l, x]) } }
        await c.close() }
      ok('31. the step in all nine languages at 1366 x 768 and 1920 x 1080, larger text too: nothing past the screen or its box', !over.length, over) }
  } catch (e) { ok('the check ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs); await b.close(); srv.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
