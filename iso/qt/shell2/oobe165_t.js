// 1.6.5 (docs/plan-1.6.5.md Part 9, item 2): the setup goes on after the first sign-in (desktop/oobe65.js), "Protect your account", in the real
// desktop page in Chromium: the steps of oobe165_steps.js (also on Lite: qt/webkit/oobe165_ci.py), then the restarts at each place, by
// keyboard alone, a live start, and with a rudolfd: a security key set up through the real rudolfd-fido.inc and libfido2 with a software
// key (host/fixtures/fidoapi.c, host/vfido.py, as fido161_t.sh; said when gcc or libfido2 is not there, an error with --all) and a
// stand-in fingerprint reader. With a second argument, pictures of the step in every language at 1366 x 768 and 1920 x 1080, larger
// text too, and nothing of it past the screen.   node oobe165_t.js [CHROME] [PICTURES] [--all]   (build the page first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ALL = process.argv.includes('--all'), AV = process.argv.slice(2).filter(a => a != '--all');
const WWW = path.join(__dirname, '../../../iso/www'), HOST = path.join(__dirname, '../host'), {STEPS, N} = require('./oobe165_steps.js'), PORT = 8661, OUT = AV[1], PW = 'mkptgxwa';
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + (typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
let RD = null, P = null, FP = null, KEYS = null, PLUG = ''; const asked = [];
// the real rudolfd's side of the keys: each request run by fidoapi on the page's own storage, as rudolfd's copy of it
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'oobe165-')); let vf = null;
function keysUp() { const b = cp.spawnSync('gcc', ['-O1', '-w', '-o', T + '/api', HOST + '/fixtures/fidoapi.c', '-lz']); if (b.status !== 0) return 'fidoapi.c: ' + String(b.stderr || b.error).slice(0, 300);
  for (const d of ['run', 'home', 'fido']) fs.mkdirSync(T + '/' + d); vf = cp.spawn('python3', [HOST + '/vfido.py', T + '/A', '--listen', 'unix:' + T + '/A.sock', '--ctl', T + '/A.ctl'], {stdio: 'ignore'}); KEYS = T + '/A.sock'; return '' }
const keysApi = async (m, what, body) => { const ls = await P.evaluate(() => { const d = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); d[k] = localStorage.getItem(k) } return d });
  fs.writeFileSync(T + '/ls.json', JSON.stringify({data: ls})); fs.writeFileSync(T + '/b', body || '');
  return new Promise(res => cp.execFile(T + '/api', [T + '/ls.json', T + '/home', T + '/run', `${m} ${what}` + (m == 'POST' ? ` <${T}/b` : '')], {env: {...process.env, RUDOLFD_FIDO_DIR: T + '/fido', RUDOLFD_FIDO_SOCKS: PLUG}}, (e, o) => { const i = String(o).indexOf('|'); res([+(String(o).split(' ')[1]) || 500, String(o).slice(i + 1).trim() || '{}']) })) };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); let b = ''; q.on('data', d => b += d); q.on('end', async () => {
  if (u.startsWith('/a/')) { const f = path.join(WWW, path.normalize(u)); if (f.startsWith(WWW) && fs.existsSync(f)) { s.writeHead(200, {'content-type': u.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); return s.end(fs.readFileSync(f)) } s.writeHead(404); return s.end() }
  if (u.startsWith('/api/')) { const J = (c, j) => { s.writeHead(c, {'content-type': 'application/json'}); s.end(typeof j == 'string' ? j : JSON.stringify(j)) }; asked.push(q.method + ' ' + u.slice(5));
    if (u == '/api/events/wait') return setTimeout(() => J(200, {ok: true, events: ''}), 15000);
    if (u.startsWith('/api/desktop/keys') && KEYS) { try { const [c, t] = await keysApi(q.method, q.url.slice(13), b); return J(c, t) } catch (e) { return J(500, {ok: false, error: e.message}) } }
    if (u == '/api/fp/status' && FP) return J(200, {ok: true, helper: true, readers: FP.reader ? [{name: 'Synaptics Sensors'}] : [], unsupported: [], disk: true, open: FP.open, fingers: FP.fingers, ready: FP.fingers.length > 0, why: ''});
    if (u == '/api/fp/progress') return J(200, {ok: true, stage: 2, of: 5, msg: ''});
    if (u == '/api/fp/enroll' && FP) { const j = JSON.parse(b); FP.got = j; if (j.p != PW) return J(403, {ok: false, error: 'Wrong password.'}); FP.fingers.push(j.finger); return setTimeout(() => J(200, {ok: true, finger: j.finger}), 700) }
    if (u == '/api/shell') return J(200, {ok: true, id: 'x', on: true, ready: true, installed: true});
    if (u == '/api/info') return J(200, {ok: true, live: !!(RD && RD.live)}); return J(200, {ok: true}) }
  let h = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8'); if (RD) h = h.replace('<head>', `<head><script>window.RUDOLFD=${JSON.stringify(Object.assign({token: 't', base: '', boot: 'uefi', media: 'disk', live: 0, recovery: 0}, RD))};</script>`);
  s.writeHead(200, {'content-type': 'text/html'}); s.end(h) }) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: AV[0] || undefined}), errs = [];
  const fresh = async vp => { const c = await b.newContext({viewport: vp || {width: 1366, height: 768}}), p = await c.newPage(); P = p; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message + ' ' + String(e.stack).split('\n').slice(1, 4).join(' < ')) }); await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForSelector('#oobe .nx', {timeout: 30000}); await wait(300); return {c, p} };
  const h2 = p => p.evaluate(() => (document.querySelector('#oobe h2') || {}).textContent || ''), nx = async p => { await p.click('#oobe .nx'); await wait(200) };
  const make = async p => { await nx(p); await nx(p); await p.click('#oobe .nm'); await p.keyboard.type('Ann'); await p.click('#oobe .p1'); await p.keyboard.type(PW); await p.click('#oobe .p2'); await p.keyboard.type(PW); await p.click('#oobe .nx'); await p.waitForFunction(() => (document.querySelector('#oobe h2') || {}).textContent == 'Privacy'); await nx(p); await nx(p); await p.waitForFunction(() => !document.getElementById('oobe')) };
  const sign = async p => { await p.waitForFunction(() => getComputedStyle(document.getElementById('login')).display != 'none' && typeof userLogin == 'function'); await p.fill('#lu', 'Ann'); await p.click('#lp'); await p.keyboard.type(PW); await p.click('#lg'); await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 30000}); await wait(300) };
  const rows = p => p.evaluate(() => [...document.querySelectorAll('#oobe .oowr')].filter(r => !r.hidden).map(r => [r.dataset.k, r.querySelector('.oows').textContent, r.querySelector('button').hidden ? '' : r.querySelector('button').textContent].join(':')).join());
  const kept = p => p.evaluate(() => localStorage.getItem('bd95oobe2'));
  try {
    { const {c, p} = await fresh(); await p.evaluate(STEPS); const r = await p.evaluate('__oobe165()'); for (const [n, x, d] of r.checks) ok(n, x, d); ok(`the steps ran to the end (${N})`, r.checks.length == N, r.checks.length); await c.close() }
    // restarted (the page loaded again) at the sign-in screen and at the step
    { const {c, p} = await fresh(); await make(p); await p.reload(); await wait(2500); const w = [!await p.evaluate(() => !!document.getElementById('oobe'))]; await sign(p); w.push(await h2(p) == 'Protect your account'); await p.reload(); await wait(2500); w.push(!await p.evaluate(() => !!document.getElementById('oobe'))); await sign(p); w.push(await h2(p) == 'Protect your account'); await nx(p); await p.reload(); await wait(2000); await sign(p); w.push(await h2(p) == '' && await kept(p) == null);
      ok('26. a restart before the first sign-in and one in the step both come back to it after signing in; once skipped it is over', w.every(Boolean), w); await c.close() }
    // by keyboard alone
    { const {c, p} = await fresh(); await make(p); await sign(p); await p.waitForSelector('.oowb'); const k = x => p.keyboard.press(x), at = () => p.evaluate(() => document.activeElement.className), w = [];
      await k('Tab'); w.push(await at() == 'oowb'); await k('Enter'); await p.waitForSelector('.otpset'); await wait(100); w.push(/otpc/.test(await at())); const sec = await p.textContent('.otpset .otpk'); const code = await p.evaluate(async s => { const A = OTP_B32; let b = 0, v = 0, o = []; for (const c of s.replace(/\s/g, '')) { v = v << 5 | A.indexOf(c); b += 5; if (b >= 8) { o.push(v >>> (b - 8) & 255); b -= 8 } v &= 65535 } return otpCode(new Uint8Array(o), Math.floor(Date.now() / 30000)) }, sec);
      await p.keyboard.type(code); await k('Tab'); await p.keyboard.type(PW); await k('Tab'); await k('Tab'); await k('Enter'); await p.waitForFunction(() => !document.querySelector('.otpset')); await wait(400); w.push(/nx/.test(await at()) && await rows(p) == 'app:On:'); await k('Enter'); await wait(200); w.push(await h2(p) == '' && await kept(p) == null);
      ok('27. the step taken by keyboard alone: set up, on, finished', w.every(Boolean), w); await c.close() }
    // a live start: no steps after the sign-in, the first half as it was
    RD = {live: 1, media: 'usb'};
    { const {c, p} = await fresh(); const a = await p.textContent('#oobe .oostep'); await nx(p); await nx(p); await p.click('#oobe .nm'); await p.keyboard.type('Ann'); await p.click('#oobe .p1'); await p.keyboard.type(PW); await p.click('#oobe .p2'); await p.keyboard.type(PW); await p.click('#oobe .nx'); await p.waitForFunction(() => (document.querySelector('#oobe h2') || {}).textContent == 'Privacy'); await nx(p);
      const l = [await h2(p), await p.textContent('#oobe .nx'), await p.textContent('#oobe .oob')]; await nx(p); await wait(500); await sign(p); ok('28. a live start: five steps, All set, Finish, and nothing after the sign-in', a == 'Step 1 of 5' && l[0] == 'All set' && l[1] == 'Finish' && !/optional/.test(l[2]) && await h2(p) == '' && await kept(p) == null, [a, l]); await c.close() }
    // with a rudolfd: a key and a reader
    RD = {}; const why = keysUp(); if (why && !ALL) console.log('SKIP the security key through rudolfd: ' + why); else ok('29. rudolfd\'s own keys code and a software key are up', !why, why);
    { FP = {reader: false, open: false, fingers: []}; const {c, p} = await fresh(); await make(p); await sign(p); await p.waitForSelector('.oowr'); await wait(600);
      if (KEYS) { ok('30. no key plugged in and no reader: the app alone, and one line that a key can be plugged in now', await rows(p) == 'app::Set up…' && await p.isVisible('.ooask'), await rows(p));
        PLUG = KEYS; await p.waitForFunction(() => document.querySelector('.oowr[data-k=key]'), null, {timeout: 9000}).catch(() => {}); ok('31. a key plugged in now appears by itself, the line gone', await rows(p) == 'app::Set up…,key::Set up…' && !await p.isVisible('.ooask'), await rows(p)) }
      FP.reader = true; await wait(3000); ok('32. a reader whose account\'s files are not open yet is not offered', !/fp/.test(await rows(p)), await rows(p));
      FP.open = true; await p.waitForSelector('.oowr[data-k=fp]', {timeout: 9000}).catch(() => {}); ok('33. ...once they are, it is', /fp::Set up…/.test(await rows(p)), await rows(p));
      const st = p.evaluate(() => shellOffer()); await st; await wait(900); ok('34. the browser is not started again for the shell while the setup is on', !asked.some(x => /shell\/switch/.test(x)), asked.filter(x => /shell/.test(x)));
      await p.click('.oowr[data-k=fp] button'); await p.fill('.fidoask .fpw', PW); await p.click('.fidoask .y'); await p.waitForSelector('.fpdlg'); await p.click('.fpdlg .y'); await p.waitForFunction(() => !document.querySelector('.fpdlg'), null, {timeout: 9000}); await wait(500);
      ok('35. a fingerprint added by Settings\' own code, the account\'s own password asked and no administrator\'s prompt', /fp:On:Add another…/.test(await rows(p)) && FP.got.n == 'Ann' && FP.got.p == PW && FP.got.acct == await p.evaluate(() => USER.id) && await p.textContent('#oobe .nx') == 'Finish', [await rows(p), !!FP.got]);
      if (KEYS) { const add = async pw => { await p.click('.oowr[data-k=key] button'); await p.fill('.fidoask .fpw', pw); await p.click('.fidoask .y') };
        await add('not this one'); await p.waitForFunction(() => /Wrong|password/i.test((document.querySelector('#ntoasts') || {}).textContent || ''), null, {timeout: 9000}).catch(() => {}); await wait(300);
        const z = await p.evaluate(() => { const n = document.querySelector('#ntoasts'); return [n.textContent, +getComputedStyle(n).zIndex > +getComputedStyle(document.querySelector('#oobe')).zIndex] }); ok('36. a wrong password: rudolfd refuses, said over the setup, no key added', /password/i.test(z[0]) && z[1] && /key::Set up…/.test(await rows(p)), z);
        await add(PW); await p.waitForFunction(() => { const r = document.querySelector('.oowr[data-k=key] .oows'); return r && r.textContent == 'On' }, null, {timeout: 40000}).catch(() => {});
        ok('37. a security key added through rudolfd and touched: on; the account\'s box kept; a finger then said not to be asked for', /key:On:Add another…/.test(await rows(p)) && await p.evaluate(() => !!USER.fks && USER.fido.n == 1) && /not asked for/.test(await p.textContent('.oowr[data-k=fp] .msg')), [await rows(p), await p.evaluate(() => USER.fido)]);
        PLUG = ''; await wait(3200); ok('38. the key pulled out: still said to be on, none to add', /key:On:($|,)/.test(await rows(p)), await rows(p)); PLUG = KEYS }
      await nx(p); ok('39. Finish: over, nothing owed', await h2(p) == '' && await kept(p) == null);
      if (KEYS) { await p.reload(); await wait(2000); await p.fill('#lu', 'Ann'); await p.click('#lp'); await p.keyboard.type(PW); await p.click('#lg'); await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 40000}).catch(() => {}); ok('40. the next sign-in goes through the key, by rudolfd', asked.filter(x => x == 'POST desktop/keys/signin').length >= 2 && await p.evaluate(() => !!USER && !document.getElementById('oobe'))) }
      await c.close() }
    { KEYS = null; FP = null; RD = {engine: 'native'}; const {c, p} = await fresh(); await make(p); await sign(p); ok('41. on Native\'s pages it never shows, and nothing is left owed', await h2(p) == '' && await kept(p) == null, await kept(p)); await c.close() }
    if (OUT) { RD = {}; fs.mkdirSync(OUT, {recursive: true}); const over = [];
      for (const [w, h] of [[1366, 768], [1920, 1080]]) { FP = {reader: true, open: true, fingers: ['right-index']}; const {c, p} = await fresh({width: w, height: h}); await p.route('**/api/desktop/keys*', r => r.fulfill({json: {ok: true, lib: true, devs: 1, keys: []}})); await make(p); await sign(p); await p.waitForSelector('.oowr[data-k=fp]'); await wait(700);
        for (const big of [false, true]) { await p.evaluate(b => { S.scale = b ? 125 : 100; S.touch = b; a11yApply(); applySet() }, big); for (const l of await p.evaluate('LANGS.map(x=>x[0])')) { await p.evaluate(l => { S.lang = l; a11yApply(); oo65Show(USER, 'protect') }, l); await p.waitForSelector('.oowr[data-k=fp]'); await wait(250); await p.screenshot({path: path.join(OUT, `protect-${w}-${big ? 'large-' : ''}${l}.png`)});
          const x = await p.evaluate(() => { const B = document.querySelector('#oobe .oobox'), r = B.getBoundingClientRect(), k = [...B.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display != 'inline').map(e => e.className || e.tagName); return {t: r.top, b: innerHeight - r.bottom, k} }); if (x.t < 0 || x.b < 0 || x.k.length) over.push([w, big, l, x]) } }
        await c.close() }
      ok('42. the step with everything it can offer, in all nine languages at 1366 x 768 and 1920 x 1080, larger text too: nothing past the screen or its box', !over.length, over) }
  } catch (e) { ok('the check ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs); await b.close(); srv.close(); srv.closeAllConnections && srv.closeAllConnections(); if (vf) vf.kill(); fs.rmSync(T, {recursive: true, force: true}); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
