// 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b, step 4): "Connected services" (desktop/signin165.js) in Chromium, the baseline: the desktop page as
// rudolfd serves it (same_rd.py, Trusted Types enforced), a stand-in for rudolfd's oauth requests (iso/qt/host/fixtures/oauth_rd.py), the steps
// Lite and Native take too (signin165_steps.js); Settings' row, there only when something uses a sign-in; the word said when an account is removed;
// and pictures at 1366 x 768 and 1920 x 1080 in the longest languages, light and dark.
//   node signin165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), {STEPS} = require('./signin165_steps.js'), PORT = +process.env.OAS_PORT || 8847, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 1200) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms)), D = fs.mkdtempSync(path.join(os.tmpdir(), 'signin165-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
(async () => {
  const src = read('iso/sys/rudolf-oauth.c'), keep = read('iso/sys/rudolfd-oauth-keep.inc'), page = read('desktop/signin165.js');
  /* every reason rudolf-oauth and its keeper give is in the page's list, or is one it says in general */
  const listed = (/ENDED=\{([\s\S]*?)\};/.exec(page) || [])[1] || '', general = ['norenew', 'who', 'again', 'service', 'proto', 'stopped', 'signedout', 'gone', 'noaddress'];
  const why = (/"E" WHY\s+WHY one of ([\s\S]*?)\n \*\n/.exec(src) || [])[1].replace(/\([^)]*\)|\n \*/g, ' ').split(/[\s,]+/).filter(Boolean).concat(['late', 'signedout', 'keyring', 'stopped']);
  ok('0. every reason a sign-in ends for has its words, or is one of those said in general; nothing in the source offers a sign-in yet', why.length > 15 && why.every(w => new RegExp('\\b' + w + ':').test(listed) || general.includes(w)) && /\n#define OAUTH_OFFER ""\n/.test(read('iso/sys/rudolfd-oauth.inc')) && /strcpy\(s->why, "late"\)/.test(keep), why);
  const js = fs.readdirSync(path.join(ROOT, 'desktop')).filter(f => /\.(js|html)$/.test(f) && f != 'signin165.js'), who = js.filter(f => /signins165\(/.test(read('desktop/' + f)));
  ok('0a. only Settings opens the window: its row, and on Native the page of one action (oneapp59.js)', who.join() == 'oneapp59.js', who);
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); fs.writeFileSync(path.join(D, 'oauth'), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'}); for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  try {
    const ctx = await b.newContext({viewport: {width: 1366, height: 768}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + '/');
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof signins165 == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    await p.focus('#lp'); await p.keyboard.type(KEYS.Ann.pw); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS);
    const r = await p.evaluate('__oas165t()'); for (const [n, c, d] of r.checks) ok(n, c, d); ok('15. the steps ran to their end', r.checks.length == 14, r.checks.length);
    const T = o => p.evaluate(o => fetch('/api/test/oauth', {method: 'POST', headers: {'X-Rudolf-Token': RD.token}, body: JSON.stringify(o)}).then(r => r.json()), o);
    const row = async offer => { await T({reset: true, offer}); await p.evaluate(() => { wins.slice().forEach(w => w.close()); settings('usr') }); await wait(1500); return p.evaluate(() => [...document.querySelectorAll('.oassec')].map(e => e.previousElementSibling.className + '|' + e.textContent)) };
    const r0 = await row([]), r1 = await row(['files']); await p.click('.oasb'); await wait(500);
    ok('16. Settings › User Settings: no row while nothing uses a sign-in; with something that does, one row, and its button opens the window', !r0.length && r1.length == 1 && /rksec\|Connected services/.test(r1[0]) && await p.evaluate(() => wins.some(w => w.__oas165)), [r0, r1]);
    if (OUT) { fs.mkdirSync(OUT, {recursive: true}); await p.evaluate(() => { wins.filter(w => w.__oas165).forEach(w => w.close()); document.querySelector('.oassec').scrollIntoView({block: 'center'}) }); await wait(300); await p.screenshot({path: path.join(OUT, 'settings-row.png')}) }
    /* an account removed */
    const rm = async offer => { await T({reset: true, offer}); return p.evaluate(async pw => { ACCTS.push({n: 'Zed', h: 'x', r: 'user', id: 'uZed'}); const z = ACCTS[ACCTS.length - 1], f = freshAcct; freshAcct = async () => true; try { return (await usrApplyCore({op: pw, nn: '', p1: '', p2: '', cn: '', cp1: '', cp2: '', cr: 'user', pr: new Map(), pdel: new Set([z])})).m } finally { freshAcct = f } }, KEYS.Ann.pw) };
    const m0 = await rm([]), m1 = await rm(['files']);
    ok('17. an account removed: where its owner takes the app\'s permission back is said, only when something here uses a sign-in', /^Saved\. Account removed\.$/.test(m0) && /Account removed\. Services that account was connected to still list the app/.test(m1), [m0, m1]);
    if (OUT) { await p.evaluate(() => wins.slice().forEach(w => w.close()));
      for (const [W, H] of [[1366, 768], [1920, 1080]]) { await p.setViewportSize({width: W, height: H}); for (const [v, l] of [['list', 'en'], ['list', 'de'], ['list', 'fr'], ['wait', 'ru'], ['ask', 'de'], ['ask', 'ja'], ['fail', 'fr']]) { await p.evaluate(`__oas165pic('${v}','${l}')`); await p.screenshot({path: path.join(OUT, `signins-${W}-${v}-${l}.png`)}) } }
      for (const m of ['light', 'dark']) { await p.evaluate(`S.dm='${m}';applySet();1`); await wait(400); for (const v of ['list', 'ask']) { await p.evaluate(`__oas165pic('${v}','de')`); await p.screenshot({path: path.join(OUT, `signins-${m}-${v}.png`)}) } } }
    /* the native desktop's page of one action, as its Settings' row asks for it ("storgo signins") */
    fs.writeFileSync(path.join(D, 'session'), JSON.stringify({ok: true, id: KEYS.Ann.id, n: 'Ann', r: 'admin', pk: KEYS.Ann.pk, fk: KEYS.Ann.fk}));
    const p2 = await ctx.newPage(); await p2.goto(BASE + '/index.html#app=do-storgo&w=signins'); const up = await p2.waitForFunction(() => typeof wins != 'undefined' && wins.some(w => w.__oas165 && w.el.isConnected) && OA.main && OA.main.__oas165 && 1, null, {timeout: 30000}).then(() => 1, () => 0);
    ok('18. #app=do-storgo&w=signins, what the native Settings asks for: a page whose own window is this one', up, await p2.evaluate(() => [document.title, wins.length]));
  } catch (e) { ok('the steps ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true}); const n = R.filter(Boolean).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})();
