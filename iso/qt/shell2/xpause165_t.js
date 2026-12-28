// 1.6.5 (docs/plan-1.6.5.md Part 18, item 8): a long copy paused and gone on with, in Chromium, the baseline: the desktop page as rudolfd serves it
// (iso/qt/native/same_rd.py, Trusted Types enforced), signed in with a password, the account's files and the drives real files
// (iso/qt/host/fixtures/xsame_rd.py). The steps (xpause165_steps.js) are also Lite's (iso/qt/webkit/xpause165_ci.py) and Native's
// (iso/qt/native/xpause165_t.js). Here also: the window looked at in every language, light and dark; with XSAME_REAL the same steps against rudolfd's
// own code (iso/qt/host/xpause165_t.sh).
//   node xpause165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), {STEPS, COUNT} = require('./xpause165_steps.js'), PORT = +process.env.XPAUSE_PORT || 8781, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3], REAL = !!process.env.XSAME_REAL;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 1200) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'xpause165-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
const onDisk = () => { const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1, chome: 1}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f, JSON.stringify(l)) };
const T = async o => (await fetch(BASE + '/api/test/xsame', {method: 'POST', body: JSON.stringify(o || {}), headers: {'X-Rudolf-Token': 'tok160same'}})).json();
(async () => {
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); onDisk(); for (const f of ['diskhome', 'xsame']) fs.writeFileSync(path.join(D, f), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  await T({reset: true});
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: REAL ? ['--no-sandbox'] : []}), errs = [];
  try {
    const ctx = await b.newContext({viewport: {width: 1366, height: 768}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + '/');
    const signin = async () => { await p.waitForFunction(() => typeof userLogin == 'function' && typeof explorer == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
      await p.focus('#lp'); await p.keyboard.type(KEYS.Ann.pw); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && USER.n == 'Ann' && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
      await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS) };
    await signin();
    const r = await p.evaluate('__xp165()'); for (const [n, c, d] of r.checks) ok(n, c, d);
    ok(`the steps ran to their end (${COUNT} checks)`, r.checks.length == COUNT, r.checks.length);
    const bad = []; if (OUT) fs.mkdirSync(OUT, {recursive: true});
    for (const [n, w, h, dm, l] of [['1366-light', 1366, 768, 'light', 'en'], ['1366-dark-de', 1366, 768, 'dark', 'de'], ['1366-light-ru', 1366, 768, 'light', 'ru'], ['1366-light-es', 1366, 768, 'light', 'es'], ['1366-light-pt', 1366, 768, 'light', 'pt'], ['1366-light-fr', 1366, 768, 'light', 'fr'], ['1366-light-ja', 1366, 768, 'light', 'ja'], ['1366-light-ko', 1366, 768, 'light', 'ko'], ['1366-light-zh', 1366, 768, 'light', 'zh'], ['1920-dark', 1920, 1080, 'dark', 'en'], ['1920-light-de', 1920, 1080, 'light', 'de']]) {
      await p.setViewportSize({width: w, height: h}); await p.evaluate(([dm, l]) => { S.dm = dm; S.lang = l; setLang(l); applySet() }, [dm, l]); const f = await p.evaluate('__xp165show()'); if (!f.fits) bad.push([n, f]); if (OUT) await p.screenshot({path: path.join(OUT, `xpause-${n}.png`)}); await p.evaluate('__xp165shut()') }
    ok('the paused window holds its words in every language, at both sizes, light and dark', !bad.length, bad);
    ok('no page errors', !errs.length, errs);
  } catch (e) { ok('the test ran', 0, e.stack) }
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true});
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
