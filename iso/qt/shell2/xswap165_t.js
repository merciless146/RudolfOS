// 1.6.5 (docs/plan-1.6.5.md Part 18, item 7, its second half): a name that is there already on a drive, a share and by Upload, in Chromium, the
// baseline: the desktop page as rudolfd serves it (iso/qt/native/same_rd.py, Trusted Types enforced), signed in with a password, the account's files
// and the drives real files, each request able to fail (iso/qt/host/fixtures/xsame_rd.py). The steps (xswap165_steps.js) are also Lite's
// (iso/qt/webkit/xswap165_ci.py) and Native's (iso/qt/native/xswap165_t.js). Here also: the page gone at each step, folders of 1,000 files merged,
// the keyboard alone, the pictures; and with XSAME_REAL the same steps against rudolfd's own code (iso/qt/host/xswap165_t.sh).
//   node xswap165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), {STEPS, COUNT} = require('./xswap165_steps.js'), PORT = +process.env.XSWAP_PORT || 8757, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3], REAL = !!process.env.XSAME_REAL;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 1200) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'xswap165-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
const onDisk = () => { const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1, chome: 1}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f, JSON.stringify(l)) };
const T = async o => (await fetch(BASE + '/api/test/xsame', {method: 'POST', body: JSON.stringify(o || {}), headers: {'X-Rudolf-Token': 'tok160same'}})).json();
const ST = '/media/stick', SH = '/run/rudolf/shares/1001/0123456789abcdef';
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
    const r = await p.evaluate(`__xw165(${REAL})`); for (const [n, c, d] of r.checks) ok(n, c, d);
    ok(`the steps ran to their end (${COUNT} checks)`, r.checks.length == COUNT, r.checks.length);
    ok('Trusted Types is enforced on this page', await p.evaluate("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    const all = t => [...Object.entries(t.drv), ...Object.entries(t.files)];
    // the keyboard alone, on a share: Enter keeps both, Shift+Tab twice and Enter replaces
    await p.evaluate("__xw165show('gone')"); const at = () => p.evaluate('document.activeElement.className'); const s1 = [await at()]; for (let i = 0; i < 2; i++) { await p.keyboard.press('Shift+Tab'); s1.push(await at()) } await p.keyboard.press('Enter'); await wait(200); const h = await p.evaluate("__xw165q()&&__xw165q().body.querySelector('h3').textContent"); await p.keyboard.press('Escape'); await wait(300); let t = await T();
    ok('by the keyboard alone, where the old file would be gone: Enter is on Keep both, Replace two steps back; Esc then does nothing at all', /rpk/.test(s1[0]) && /rpr/.test(s1[2]) && /b\.txt/.test(h || '') && t.drv[SH + '/In/a.txt'] == 'old a', {s1, h});
    if (OUT) { fs.mkdirSync(OUT, {recursive: true}); const shot = n => p.screenshot({path: path.join(OUT, n + '.png')});
      for (const [n, w, h2, dm, l] of [['1366-light', 1366, 768, 'light', 'en'], ['1366-dark-de', 1366, 768, 'dark', 'de'], ['1366-light-ru', 1366, 768, 'light', 'ru'], ['1920-light', 1920, 1080, 'light', 'en'], ['1920-dark', 1920, 1080, 'dark', 'en']]) { await p.setViewportSize({width: w, height: h2}); await p.evaluate(([dm, l]) => { S.dm = dm; S.lang = l; setLang(l); applySet() }, [dm, l]); await wait(300);
        for (const q of ['gone', 'long']) { await p.evaluate(`__xw165show('${q}')`); await shot(`xswap-${q}-${n}`); await p.evaluate('__xw165shut()') } await p.evaluate('__xw165bar()'); await shot('xswap-bar-' + n); await p.evaluate("(async()=>{const w=wins.find(w=>w.xfer);if(w)w.close();await new Promise(r=>setTimeout(r,3500))})()") }
      await p.setViewportSize({width: 1366, height: 768}); await p.evaluate(() => { S.dm = 'light'; S.lang = 'en'; setLang('en'); applySet() }) }
    // the page gone (reloaded) while each step is under way: the old file at its place, in the Trash, or beside it under a name that says so; the new one whole
    const lost = [], steps = [[ST, 'the copy', {w: 'fs/copy', do: 'slow', s: 1.5}], [ST, 'the check', {w: 'fs/hash', do: 'slow', s: 1.5}], [ST, 'the old one on its way to the Trash', {w: 'fs/trash', do: 'slow', s: 1.5}], [ST, 'the new one on its way to its name', {w: 'fs/move', has: `to=${ST}/In/a.txt`, do: 'slow', s: 1.5}], [ST, 'between the two', {w: 'fs/move', has: `to=${ST}/In/a.txt`, do: 'gone'}],
      [SH, 'the old one to its other name', {w: 'fs/move', has: '(old', do: 'slow', s: 1.5}], [SH, 'between the two', {w: 'fs/move', has: `to=${SH}/In/a.txt`, do: 'gone'}], [SH, 'the old one deleted', {w: 'fs/delete', has: '(old', do: 'slow', s: 1.5}]];
    for (const mode of ['copy', 'cut']) for (const [pl, n, f] of steps) { await p.evaluate(async ([pl, mode]) => { await __xw165show(pl == '/media/stick' ? 'trash' : 'gone'); __xw165q().close(); await new Promise(r => setTimeout(r, 200)); FC.op = mode; FC.r = {r: {dev: 'x', root: '/media/two', path: '/media/two/Out', label: 'TWO'}, items: (await rd('fs/list?path=/media/two/Out')).items.filter(i => i.name == 'a.txt')}; __xw165win().body.querySelector('.xc').dispatchEvent(new KeyboardEvent('keydown', {key: 'v', ctrlKey: true, bubbles: true, cancelable: true})) }, [pl, mode]);
      await p.waitForFunction(() => __xw165q(), null, {timeout: 9000}); await T({faults: [f], zero: 1}); await p.evaluate("__xw165q().body.querySelector('.rpr').click()"); for (let i = 0; i < 200; i++) { const l = (await T()).log; if (l.some(x => x.startsWith(f.w + ' ') && x.includes(f.has || ''))) break; await wait(20) }
      await p.reload(); await wait(1800); await T({faults: []}); t = await T(); const olds = all(t).filter(([k, v]) => v == 'old a' && k.startsWith(pl)).map(x => x[0]), news = all(t).filter(([k, v]) => v == 'new a' && (k.startsWith('/media/two/Out') || k.startsWith(pl + '/In'))), done = t.drv[pl + '/In/a.txt'] == 'new a';
      if (!((olds.some(k => k == pl + '/In/a.txt' || /\/\.Trash-1001\/files\/|\(old /.test(k)) || pl == SH && done) && news.length)) lost.push([mode, pl, n, olds, news]); await signin() }
    ok('the page gone in the middle of each step, on a stick and on a share: the old file at its place, in the Trash, or beside it as "a (old ...).txt", until the new one has the name; the new one whole, every time', !lost.length, lost);
    // a thousand files in both folders
    if (!REAL) { await p.evaluate("__xw165show('trash').then(()=>__xw165shut())"); const put = {}; for (let i = 0; i < 1000; i++) { put[`${ST}/In/Many/f${i}.txt`] = 'In' + i; put[`/media/two/Out/Many/f${i}.txt`] = 'Out' + i } await T({dput: put});
      const big = await p.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), un = async f => { for (let i = 0; i < 8000 && !f(); i++) await w(25) }, Q = __xw165q, X = __xw165win(), t0 = performance.now(); let msg = ''; const o = xfRun; xfRun = async (...a) => { const r = await o(...a); msg = r.msg; return r }; X.openRemote({dev: 'x', root: '/media/stick', path: '/media/stick/In', label: 'STICK'}); await w(400); FC.op = 'copy'; FC.r = {r: {dev: 'x', root: '/media/two', path: '/media/two/Out', label: 'TWO'}, items: [{name: 'Many', dir: true, size: 0, mtime: 0}]}; X.body.querySelector('.xc').dispatchEvent(new KeyboardEvent('keydown', {key: 'v', ctrlKey: true, bubbles: true, cancelable: true}));
        await un(Q); Q().body.querySelector('.rpr').click(); await un(() => Q() && /f\d+\.txt/.test(Q().body.querySelector('h3').textContent)); Q().body.querySelector('.rpqa input').click(); const t1 = performance.now(); Q().body.querySelector('.rpr').click(); await un(() => msg); return {ms: Math.round(performance.now() - t1), msg} });
      t = await T(); let good = 0, olds = 0; for (let i = 0; i < 1000; i++) if (t.drv[`${ST}/In/Many/f${i}.txt`] == 'Out' + i) good++; for (const [k, v] of all(t)) if (/\.Trash-1001/.test(k) && /^In\d+$/.test(v)) olds++;
      ok(`two folders of 1,000 files merged on a stick, all replaced (${(big.ms / 1000).toFixed(1)} s): each new one in place, each old one in the Trash`, good == 1000 && olds == 1000 && /1000 replaced/.test(big.msg), {good, olds, big}) }
    ok('no page errors', !errs.length, errs);
  } catch (e) { ok('the test ran', 0, e.stack) }
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true});
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
