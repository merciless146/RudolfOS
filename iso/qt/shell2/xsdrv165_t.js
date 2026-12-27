// 1.6.5 (docs/plan-1.6.5.md Part 18, item 7): a name that is there already where a drive takes part, and Upload, in Chromium, the baseline: the
// desktop page as rudolfd serves it (iso/qt/native/same_rd.py, Trusted Types enforced), the drives and the account's home real files, each request able
// to fail (iso/qt/host/fixtures/xsdrv_rd.py, xsame_rd.py). The steps (xsdrv165_steps.js) are also Lite's (iso/qt/webkit/xsdrv165_ci.py) and Native's
// (iso/qt/native/xsdrv165_t.js); here also: the keyboard alone, the page gone at each step (reloaded and signed in again), folders of 2,000 files
// merged, pictures, and with SPEED=1 how long 5,000 small files and one of 2 GB take.
//   node xsdrv165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), {STEPS, COUNT} = require('./xsdrv165_steps.js'), PORT = +process.env.XSDRV_PORT || 8757, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 1400) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'xsdrv165-')), DR = path.join(D, 'dr');
const FIX = path.join(ROOT, 'iso/qt/host/fixtures');
const onDisk = () => { const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1, chome: 1}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f, JSON.stringify(l)) };
const T = async o => (await fetch(BASE + '/api/test/xsame', {method: 'POST', body: JSON.stringify(o || {}), headers: {'X-Rudolf-Token': 'tok160same'}})).json();
(async () => {
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); onDisk(); for (const f of ['diskhome', 'xsame']) fs.writeFileSync(path.join(D, f), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  await T({reset: true});
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  try {
    /* (Playwright's look at every request slows a large write tenfold: not while the time is taken) */ const ctx = await b.newContext({viewport: {width: 1366, height: 768}, timezoneId: 'UTC'}); if (!process.env.SPEED) await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const signin = async p => { await p.waitForFunction(() => typeof userLogin == 'function' && typeof explorer == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
      await p.focus('#lp'); await p.keyboard.type(KEYS.Ann.pw); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && USER.n == 'Ann' && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
      await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS) };
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + '/'); await signin(p);
    // a paste done from here: FROM (a drive's folder), its items' names, into TO
    const paste = (from, names, op, to) => p.evaluate(async ([from, names, op, to]) => { const X = __xd165win(), w = ms => new Promise(r => setTimeout(r, ms)), l = (await rd('fs/list?path=' + from)).items, root = to.split('/').slice(0, 3).join('/'); X.openRemote({dev: 'x', root, path: to, label: 'STICK'}); await w(600);
      FC.op = op; FC.items = []; FC.r = {r: {dev: 'y', root: from.split('/').slice(0, 3).join('/'), path: from, label: 'OTHER'}, items: names.map(n => l.find(i => i.name == n))}; X.body.querySelector('.stat').textContent = ''; X.body.querySelector('.xc').dispatchEvent(new KeyboardEvent('keydown', {key: 'v', ctrlKey: true, bubbles: true, cancelable: true})) }, [from, names, op, to]);
    if (process.env.SPEED) {
      await p.evaluate("(async()=>{explorer(homePath())})()"); await p.evaluate("window.__xd165win=()=>wins.find(w=>w.__ph)");
      for (const [n, mk] of [['5,000 small files', () => { fs.mkdirSync(DR + '/other/Many', {recursive: true}); for (let i = 0; i < 5000; i++) fs.writeFileSync(DR + '/other/Many/f' + i + '.txt', 'x' + i) }], ['one of 2 GB', () => { fs.mkdirSync(DR + '/other/Film'); cp.execSync(`head -c 2147483648 /dev/zero > ${DR}/other/Film/film.bin`) }]].filter(([n]) => process.env.SPEED == '1' || n.includes(process.env.SPEED))) { mk(); const d = /small/.test(n) ? 'Many' : 'Film';
        for (let k = 0; k < 3; k++) { fs.rmSync(DR + '/stick/' + d, {recursive: true, force: true}); await paste('/media/other', [d], 'copy', '/media/stick'); const t0 = Date.now(); await p.waitForFunction(() => /^Copied/.test(__xd165win().body.querySelector('.stat').textContent), null, {timeout: 600000, polling: 50}); console.log('SPEED ' + n + ': ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s') } fs.rmSync(DR + '/other/' + d, {recursive: true}) ; fs.rmSync(DR + '/stick/' + d, {recursive: true}) }
      throw new Error('SPEED only') }
    const r = await p.evaluate('__xd165()'); for (const [n, c, d] of r.checks) ok(n, c, d);
    ok(`the steps ran to their end (${COUNT} checks)`, r.checks.length == COUNT, r.checks.length);
    ok('Trusted Types is enforced on this page', await p.evaluate("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    // the keyboard alone: where the old file would be gone for good Enter is Keep both; Shift+Tab, Shift+Tab, Enter is Replace
    await p.evaluate("__xd165show('final')"); const at = () => p.evaluate("document.activeElement.className"); const seq = [await at()]; await p.keyboard.press('Shift+Tab'); seq.push(await at()); await p.keyboard.press('Shift+Tab'); seq.push(await at()); await p.keyboard.press('Enter'); await p.waitForFunction(() => __xd165q() && /big.pdf/.test(__xd165q().body.querySelector('h3').textContent), null, {timeout: 9000}).catch(() => {}); await p.keyboard.press('Enter'); await wait(300); await p.keyboard.press('Enter'); await p.waitForFunction(() => /replaced/.test(__xd165win().body.querySelector('.stat').textContent), null, {timeout: 20000}).catch(() => {}); const f1 = (await T()).drives;
    ok('by the keyboard alone: the first replaced (two steps back from Keep both), the other two kept twice by Enter', /rpk/.test(seq[0]) && /rps/.test(seq[1]) && /rpr/.test(seq[2]) && f1['/media/share/Box/a.txt'] == 'new a' && f1['/media/share/Box/big.pdf'].startsWith('O') && !!f1['/media/share/Box/big (2).pdf'] && !!f1['/media/share/Box/new (2).txt'], {seq, f1: Object.keys(f1)});
    const shot = async n => { if (!OUT) return; fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, n + '.png')}) };
    if (OUT) { for (const w of ['trash', 'final', 'dir', 'job']) { await p.evaluate(`__xd165show('${w}')`); await shot('xsdrv-' + w); await p.evaluate('__xd165shut()') }
      for (const l of ['de', 'ru']) { await p.evaluate(`S.lang='${l}';setLang('${l}')`); await p.evaluate("__xd165show('final')"); await shot('xsdrv-final-' + l); await p.evaluate('__xd165shut()') }
      await p.evaluate("S.lang='en';setLang('en');S.dm='dark';applySet()"); await p.evaluate("__xd165show('final')"); await wait(400); await shot('xsdrv-dark'); await p.evaluate('__xd165shut()'); await p.setViewportSize({width: 1920, height: 1080}); await p.evaluate("S.dm='light';applySet()"); await p.evaluate("__xd165show('final')"); await wait(400); await shot('xsdrv-1920'); await p.evaluate('__xd165shut()'); await p.setViewportSize({width: 1366, height: 768}); await wait(300) }
    // the page gone (reloaded) while each step is under way: the old file is at its place, in the Trash, or (no Trash) under its other name; the new one is whole
    const lost = [];
    for (const dr of ['stick', 'share']) for (const mode of ['copy', 'cut']) { const at = `/media/${dr}/Box/a.txt`, old = dr == 'stick' ? {w: 'fs/trash', do: 'slow', s: 2} : {w: 'fs/move', has: 'from=' + at, do: 'slow', s: 2};
      for (const [n, f] of [['the copy', {w: 'fs/copy', do: 'slow', s: 2}], ['the check', {w: 'fs/hash', do: 'slow', s: 2}], ['the old one on its way', old], ['the new one on its way to its name', {w: 'fs/move', has: 'to=' + at, do: 'slow', s: 2}], ['between the two', {w: 'fs/move', has: 'to=' + at, do: 'gone'}], ['the original on its way out', {w: 'fs/delete', has: '/Src/', do: 'slow', s: 2}]]) { if (mode == 'copy' && /original/.test(n)) continue;
        await p.evaluate("__xd165show('trash').then(()=>__xd165shut())"); await T({reset: true}); await paste('/media/other/Src', ['a.txt'], mode, `/media/${dr}/Box`); await p.waitForFunction(() => __xd165q(), null, {timeout: 9000});
        await T({faults: [f], zero: 1}); await p.evaluate("__xd165q().body.querySelector('.rpr').click()"); for (let i = 0; i < 150; i++) { const l = (await T()).log; if (l.some(x => x.includes(f.w + ' ') && !/^GET fs.trash/.test(x) && x.includes(f.has || ''))) break; await wait(20) }
        await p.reload(); await wait(2300); await T({faults: []}); await signin(p); const s = await T(), v = Object.entries(s.drives), O = v.some(([k, x]) => k.startsWith(`/media/${dr}/Box/`) && x == 'old a') || s.dtrash.some(x => x.endsWith('=old a')), N = v.some(([, x]) => x == 'new a');
        if (!N || !O && !(dr == 'share' && s.drives[at] == 'new a')) lost.push([dr, mode, n, v.filter(([, x]) => /^(old|new) a$/.test(x)), s.dtrash]) } }
    ok('the page gone in the middle of each step, on a stick and on a share, copied and moved: the old file is there, in the Trash or beside it, the new one whole, every time', !lost.length, lost);
    // thousands of files in both folders
    await p.evaluate("__xd165show('trash').then(()=>__xd165shut())"); for (const s of ['other', 'stick']) { fs.mkdirSync(path.join(DR, s, 'Many')); for (let i = 0; i < 2000; i++) fs.writeFileSync(path.join(DR, s, 'Many', 'f' + i + '.txt'), s + i) }
    await paste('/media/other', ['Many'], 'copy', '/media/stick'); await p.waitForFunction(() => __xd165q(), null, {timeout: 9000}); const t0 = Date.now(); await p.evaluate("__xd165q().body.querySelector('.rpr').click()"); await p.waitForFunction(() => __xd165q() && /f\d+/.test(__xd165q().body.querySelector('h3').textContent), null, {timeout: 20000}); const nq = await p.evaluate("(()=>{const w=__xd165q().body;w.querySelector('.rpqa input').click();const t=w.querySelector('.rpqa').textContent;w.querySelector('.rpr').click();return t})()"); await p.waitForFunction(() => /replaced/.test(__xd165win().body.querySelector('.stat').textContent), null, {timeout: 240000}); const ms = Date.now() - t0;
    let right = 0; for (let i = 0; i < 2000; i++) if (fs.readFileSync(path.join(DR, 'stick/Many/f' + i + '.txt'), 'utf8') == 'other' + i) right++; const s2 = await T(), olds = s2.dtrash.filter(x => /=stick\d+$/.test(x)).length;
    ok(`two folders of 2,000 files merged, all replaced (${(ms / 1000).toFixed(1)} s): each new one in place, each old one in the Trash`, right == 2000 && olds == 2000 && /2000/.test(nq) && fs.readdirSync(path.join(DR, 'stick/Many')).length == 2000, {right, olds, nq});
    ok('no page errors', !errs.length, errs);
  } catch (e) { if (!/SPEED only/.test(e.message)) ok('the test ran', 0, e.stack) }
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true});
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
