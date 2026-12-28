// 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b, step 3): "Use my own ID" (desktop/ownid165.js) in Chromium, the baseline: the desktop page as
// rudolfd serves it (same_rd.py, Trusted Types enforced), a stand-in for rudolfd's oauth requests (iso/qt/host/fixtures/oauth_rd.py), the steps
// Lite and Native take too (ownid165_steps.js), and pictures at 1366 x 768 and 1920 x 1080 in the longest languages, light and dark.
//   node ownid165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), {STEPS} = require('./ownid165_steps.js'), PORT = +process.env.OWN_PORT || 8841, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 1200) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms)), D = fs.mkdtempSync(path.join(os.tmpdir(), 'ownid165-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
(async () => {
  const inc = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd-oauth.inc'), 'utf8'), src = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolf-oauth.c'), 'utf8'), page = fs.readFileSync(path.join(ROOT, 'desktop/ownid165.js'), 'utf8');
  const w = JSON.parse(cp.execFileSync('python3', ['-c', "import sys,json;sys.path.insert(0,sys.argv[1]);import oauth_rd;print(json.dumps([[k,v[0],v[1]] for k,v in oauth_rd.WHY.items()]))", FIX]).toString()), odd = w.filter(([k, c, t]) => !inc.includes(`{ "${k}", ${c}, "${t}" }`));
  ok('0. the stand-in\'s answers are rudolfd-oauth.inc\'s, word for word; the guide\'s return addresses are rudolf-oauth\'s', w.length > 5 && !odd.length && ['microsoft', 'dropbox'].every(s => src.includes(`{ "${s}", "localhost:905",`) && page.includes(`'http://localhost:905/signin/${s}'`)) && src.includes('{ "google", "127.0.0.1:905",'), odd);
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); fs.writeFileSync(path.join(D, 'oauth'), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'}); for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  try {
    const ctx = await b.newContext({viewport: {width: 1366, height: 768}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + '/');
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof own165 == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    await p.focus('#lp'); await p.keyboard.type(KEYS.Ann.pw); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS);
    const r = await p.evaluate('__own165t()'); for (const [n, c, d] of r.checks) ok(n, c, d); ok('13. the steps ran to their end', r.checks.length == 12, r.checks.length);
    ok('14. only Connected services (signin165.js) opens this window, and nothing offers that yet (signin165_t.js)', !fs.readdirSync(path.join(ROOT, 'desktop')).filter(f => /\.(js|html)$/.test(f) && f != 'ownid165.js' && f != 'signin165.js').some(f => /__ownid165|\bown165\(/.test(fs.readFileSync(path.join(ROOT, 'desktop', f), 'utf8'))));
    if (OUT) { fs.mkdirSync(OUT, {recursive: true});
      for (const [W, H] of [[1366, 768], [1920, 1080]]) { await p.setViewportSize({width: W, height: H}); for (const [s, l] of [['google', 'en'], ['google', 'de'], ['microsoft', 'fr'], ['microsoft', 'ru'], ['dropbox', 'de'], ['dropbox', 'ja']]) { await p.evaluate(`__own165pic('${s}','${l}')`); await p.screenshot({path: path.join(OUT, `ownid-${W}-${s}-${l}.png`)}) } }
      for (const m of ['light', 'dark']) { await p.evaluate(`S.dm='${m}';applySet();1`); await wait(400); await p.evaluate("__own165pic('google','de')"); await p.screenshot({path: path.join(OUT, 'ownid-' + m + '.png')}) } }
  } catch (e) { ok('the steps ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true}); const n = R.filter(Boolean).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})();
