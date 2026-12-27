// 1.6.5 (docs/plan-1.6.5.md Part 18, item 7 j): copies and moves that lost files, in Chromium, the baseline: the desktop page as rudolfd serves it
// (iso/qt/native/same_rd.py, Trusted Types enforced), signed in with a password, the account's files and the drives real files, each request able to
// fail (iso/qt/host/fixtures/xsame_rd.py). The steps (xlost165_steps.js) are also Lite's (iso/qt/webkit/xlost165_ci.py) and Native's
// (iso/qt/native/xlost165_t.js). Here also: the page gone while a file is moved into the home, and pictures of what is said; with XSAME_REAL the same
// steps against rudolfd's own code (iso/qt/host/xlost165_t.sh).
//   node xlost165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), {STEPS, COUNT} = require('./xlost165_steps.js'), PORT = +process.env.XLOST_PORT || 8761, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3], REAL = !!process.env.XSAME_REAL;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 1200) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'xlost165-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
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
    const r = await p.evaluate('__xl165()'); for (const [n, c, d] of r.checks) ok(n, c, d);
    ok(`the steps ran to their end (${COUNT} checks)`, r.checks.length == COUNT, r.checks.length);
    // a file with a byte order mark (Notepad on Windows writes them) opens as text here, after a copy from a drive
    const nt = []; for (const by of [[0xEF, 0xBB, 0xBF, 0x48, 0x65, 0x6C, 0x6C, 0x6F], [0x48, 0x65, 0x6C, 0x6C, 0x6F, 0x20, 0x63, 0x61, 0x66, 0xE9]]) nt.push(await p.evaluate(async by => { const w = ms => new Promise(r => setTimeout(r, ms)); const nm = 'mark' + by.length + '.txt'; await rd('fs/write?path=/media/stick/Out/' + nm, {method: 'POST', body: new Uint8Array(by)}); await xfRun([{s: 'R', base: '/media/stick/Out', name: nm, size: by.length}], {s: 'C', p: downloadsPath()}, 'copy', {}); const n0 = new Set(wins); const at = nm, v = node([...downloadsPath(), at]); openPath([...downloadsPath(), at]); await w(1200); const W = wins.find(x => !n0.has(x) && !x.xfer); const t = W ? [...W.body.querySelectorAll('textarea,[contenteditable]')].map(e => e.value || e.textContent).join('|') || W.body.textContent : ''; if (W) W.close(); return [t.slice(0, 400), v.slice(0, 40)] }, by));
    ok('a text with a byte order mark, and one in an older encoding, copied from a drive, open in Notepad as their text', nt[0][0] == 'Hello' && nt[0][1] == 'Hello' && nt[1][0] == 'Hello café', nt);
    // the page gone (reloaded, as with the power off) while the new file is on its way to the disk: never nowhere
    const lost = []; for (const [n, f] of [['while it is written', {w: 'home/write', has: 'one.txt', do: 'slow', s: 2}], ['written, no answer', {w: 'home/write', has: 'one.txt', do: 'gone', times: 99}], ['while the original is deleted', {w: 'fs/delete', has: 'one.txt', do: 'slow', s: 2}]]) {
      await p.evaluate('__xl165shut()'); await T({dput: {'/media/stick/Mv/one.txt': 'the only one'}, faults: [f], zero: 1});
      await p.evaluate(() => { xfRun([{s: 'R', base: '/media/stick/Mv', name: 'one.txt', size: 12}], {s: 'C', p: downloadsPath()}, 'cut', {}) }); for (let i = 0; i < 300; i++) { if ((await T()).log.some(x => x.startsWith(f.w + ' ') && x.includes('one.txt'))) break; await wait(20) }
      await p.reload(); await wait(2500); const t = await T({faults: []}); if (t.drv['/media/stick/Mv/one.txt'] != 'the only one' && t.files['Downloads/one.txt'] != 'the only one') lost.push(n); await signin() }
    ok('the page gone at each step of a move from a drive into the home: the file is on the drive or in the home, every time', !lost.length, lost);
    if (OUT) { fs.mkdirSync(OUT, {recursive: true}); for (const [n, w, h, dm, l] of [['1366-light', 1366, 768, 'light', 'en'], ['1366-dark-de', 1366, 768, 'dark', 'de'], ['1366-light-ru', 1366, 768, 'light', 'ru'], ['1920-dark', 1920, 1080, 'dark', 'en']]) { await p.setViewportSize({width: w, height: h}); await p.evaluate(([dm, l]) => { S.dm = dm; S.lang = l; setLang(l); applySet() }, [dm, l]); await p.evaluate('__xl165show()'); await p.screenshot({path: path.join(OUT, `xlost-${n}.png`)}); await p.evaluate('__xl165shut()') } }
    ok('no page errors', !errs.length, errs);
    // (#1602 with #1603) an account kept in the browser's storage: a file replaced by a move from a drive; the save of the home fails, then works
    if (!REAL) { const D2 = fs.mkdtempSync(path.join(os.tmpdir(), 'xlost165m-')); cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D2, 'ls.json'), path.join(D2, 'keys.json')]); const K2 = JSON.parse(fs.readFileSync(path.join(D2, 'keys.json')));
      require('../native/same_state.js').state(D2, {}, {}); fs.writeFileSync(path.join(D2, 'xsame'), '1'); const B2 = 'http://127.0.0.1:' + (PORT + 1), srv2 = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT + 1), D2], {stdio: 'ignore'});
      try { for (let i = 0; i < 80; i++) { try { await fetch(B2 + '/'); break } catch (e) { await wait(250) } }
        const T2 = async o => (await fetch(B2 + '/api/test/xsame', {method: 'POST', body: JSON.stringify(o || {}), headers: {'X-Rudolf-Token': 'tok160same'}})).json(); await T2({reset: true}); await T2({dput: {'/media/stick/Mv/one.txt': 'the new one'}});
        const c2 = await b.newContext({viewport: {width: 1366, height: 768}}); await c2.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort()); const q = await c2.newPage(); await q.goto(B2 + '/');
        await q.waitForFunction(() => typeof userLogin == 'function' && typeof explorer == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
        await q.focus('#lp'); await q.keyboard.type(K2.Ann.pw); await q.keyboard.press('Enter'); await q.waitForFunction(() => USER && USER.n == 'Ann' && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
        const mv = full => q.evaluate(async full => { const w = ms => new Promise(r => setTimeout(r, ms)), dl = downloadsPath(), k = kvPutNow; if (typeof hdOn == 'function' && hdOn()) return ['on the disk']; node(dl)['one.txt'] = 'the old one'; fsSave(); await w(900); await homeChain;
          if (full) kvPutNow = (n, v) => String(n).startsWith('home:') ? Promise.resolve(false) : k(n, v);
          try { const l = (await rd('fs/list?path=/media/stick/Mv')).items.filter(i => i.name == 'one.txt'), t = xfRun(l.map(i => ({s: 'R', base: '/media/stick/Mv', name: i.name, size: i.size, mtime: i.mtime})), {s: 'C', p: dl}, 'cut', {undo: () => {}});
            for (let i = 0; i < 200; i++) { const a = wins.find(x => x.el.isConnected && x.body.classList.contains('rpq')); if (a) { a.body.querySelector('.rpr').click(); break } await w(25) }
            const r = await t; return [r.msg, node(dl)['one.txt']] } finally { kvPutNow = k } }, full);
        const m1 = await mv(true), d1 = (await T2()).drv['/media/stick/Mv/one.txt'], m2 = await mv(false), d2 = (await T2()).drv['/media/stick/Mv/one.txt'];
        ok('an account in the browser\'s storage, a file replaced by a move from a drive: while the home cannot be saved the original stays, and that is said', d1 == 'the new one' && /originals were kept/.test(m1[0]), [m1, d1]);
        ok('...and once it is saved the original goes, the new one is there', d2 === undefined && m2[1] == 'the new one' && /replaced/.test(m2[0]), [m2, d2]) }
      finally { srv2.kill(); fs.rmSync(D2, {recursive: true, force: true}) } }
  } catch (e) { ok('the test ran', 0, e.stack) }
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true});
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
