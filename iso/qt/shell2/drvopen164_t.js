// 1.6.4 (docs/plan-1.6.4.md Part 20, "Dual boot and other drives"; track DP): a drive inside this computer (Windows' on a dual-boot
// computer) opened after the administrator prompt, from every place that opens drives (desktop/drvmount64.js), in Chromium, the
// baseline: the desktop page as rudolfd serves it (iso/qt/native/same_rd.py, Trusted Types enforced by the page's own policy), signed in
// with a password, with a stand-in for rudolfd's disks and mount (iso/qt/host/fixtures/drives_rd.py). The steps (drvopen164_steps.js)
// are also Lite's and Native's; here also: rudolfd's event through events/wait, pictures (the sidebar with the shields, a read-only
// drive's banner, the prompt; light and dark).
//   node drvopen164_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), {STEPS, DP_N} = require('./drvopen164_steps.js'), PORT = +process.env.DRVOPEN_PORT || 8803, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'drvopen164-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
const T = async o => (await (await fetch(BASE + '/api/test/drives', o ? {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o)} : {headers: {'X-Rudolf-Token': 'tok160same'}})).json());
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 8000)) { let r = null; try { r = await f() } catch (e) {} if (r) return r; await wait(80) } return null }
(async () => {
  // the stand-in says only what rudolfd says
  const w = JSON.parse(cp.execFileSync('python3', ['-c', "import sys,json;sys.path.insert(0,sys.argv[1]);import drives_rd;print(json.dumps(drives_rd.WORDS))", FIX]).toString());
  const odd = Object.entries(w).flatMap(([f, l]) => { const t = fs.readFileSync(path.join(ROOT, 'iso/sys', f), 'utf8'); return l.filter(x => !t.includes(x)).map(x => f + ': ' + x) });
  ok('0. each of the stand-in\'s answers is rudolfd\'s own (rudolfd-fsuser.inc\'s mount and disks, rudolfd-desktop.inc\'s administrator check)', !odd.length, odd);
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); fs.writeFileSync(path.join(D, 'drives'), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  const signin = async (n, pw) => { const ctx = await b.newContext({viewport: {width: 1280, height: 800}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(n + ': ' + e.message + (process.env.DRVOPEN_DEBUG ? ' @ ' + String(e.stack).split('\n').slice(1, 3).join(' ') : ''))); if (process.env.DRVOPEN_DEBUG) { p.on('console', m => console.log('  page: ' + m.text().slice(0, 300))); p.on('crash', () => console.log('  page crashed')); p.on('close', () => console.log('  page closed')); p.addInitScript(() => { window.__dpdebug = 1 }) } await p.goto(BASE + '/');
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof drvOpen == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    if (n != 'Ann') { await p.evaluate(n => { const s = document.getElementById('lu'); s.value = n; s.dispatchEvent(new Event('change', {bubbles: true})); s.dispatchEvent(new Event('input', {bubbles: true})) }, n); await wait(300) }
    await p.focus('#lp'); await p.keyboard.type(pw); await p.keyboard.press('Enter');
    await p.waitForFunction(n => USER && USER.n == n && getComputedStyle(document.getElementById('login')).display == 'none', n, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS); return p };
  const pic = async (p, n, box) => { if (OUT) { fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, n + '.png'), clip: box && {x: Math.max(0, box[0] - 6), y: Math.max(0, box[1] - 6), width: box[2] + 12, height: box[3] + 12}}) } };
  try {
    const p = await signin('Ann', KEYS.Ann.pw), q = s => p.evaluate(s);
    const r = await q(`__dp164('Ann',${JSON.stringify(KEYS.Ann.pw)})`); for (const [n, c, d] of r.checks) ok(n, c, d);
    ok((DP_N + 1) + '. the steps ran to their end', r.checks.length == DP_N, r.checks.length);
    ok((DP_N + 2) + '. Trusted Types is enforced on this page', await q("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    // rudolfd's own event, through events/wait as the page hears it: a sign-out's "remove" closes the drive's pane
    await q("(()=>{wins.slice().forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());return 1})()");
    const bx = await q(`__dp164show('Ann',${JSON.stringify(KEYS.Ann.pw)})`); await pic(p, 'drives-readonly', bx);
    await q("(async()=>{__dp164win().xNetApi.home();return 1})()"); await q(`(async()=>{const X=__dp164win();X.xNetApi.side();let r=null;for(let i=0;i<100&&!(r=X.body.querySelector('.xsi[data-lab^="Windows ("]'));i++)await new Promise(r=>setTimeout(r,50));r.click();return 1})()`);
    await p.waitForSelector('.rmodal [aria-label="Administrator permission"] .ep'); await pic(p, 'drives-prompt');
    await p.fill('.rmodal [aria-label="Administrator permission"] .ep', KEYS.Ann.pw); await p.click('.rmodal [aria-label="Administrator permission"] .ey');
    const op = await until(() => q("__dp164win().body.querySelector('.ad').value=='/media/nvme0n1p3'"), 10000);
    await T({close: ['nvme0n1p3'], event: 'dev ' + JSON.stringify({a: 'remove', t: 'drive', dev: 'nvme0n1p3', label: 'Windows', internal: true})});
    ok((DP_N + 3) + '. rudolfd\'s "remove" at a sign-out (events/wait): the pane goes home and says the drive was closed', await until(() => q("__dp164win().body.querySelector('.ad').value!='/media/nvme0n1p3'&&/was closed/.test(__dp164win().body.querySelector('.stat').textContent)"), 10000) && op, [op, await q("[__dp164win().body.querySelector('.ad').value,__dp164win().body.querySelector('.stat').textContent]")]);
    await q("S.dm='dark';applySet();1"); await wait(500); await pic(p, 'drives-readonly-dark', await q(`__dp164show('Ann',${JSON.stringify(KEYS.Ann.pw)})`)); await q("S.dm='light';applySet();1");
    const kept = await q(`Object.entries(localStorage).filter(([k,v])=>(k+v).includes(${JSON.stringify(KEYS.Ann.pw)})).map(([k])=>k)`);
    ok((DP_N + 4) + '. after everything: the password in none of the page\'s storage', !kept.length, kept);
    await p.context().close();
    // a standard account: the prompt asks for an administrator's name and password, and the drive opens for him
    const s = await signin('Bob', KEYS.Bob.pw);
    await s.evaluate(`(async()=>{await __dp164files('Ann',${JSON.stringify(KEYS.Ann.pw)});const X=explorer(homePath());for(let i=0;i<80&&!X.body.querySelector('.xsi[data-lab^="Windows ("]');i++)await new Promise(r=>setTimeout(r,50));X.body.querySelector('.xsi[data-lab^="Windows ("]').click();window.__X=X;return 1})()`);
    await s.waitForSelector('.rmodal [aria-label="Administrator permission"] .ep'); const who = await s.evaluate("[...document.querySelectorAll('.rmodal .ea option')].map(o=>o.value).join()");
    await s.selectOption('.rmodal .ea', 'Ann'); await s.fill('.rmodal [aria-label="Administrator permission"] .ep', KEYS.Ann.pw); await s.click('.rmodal [aria-label="Administrator permission"] .ey');
    const bob = await until(() => s.evaluate("__X.body.querySelector('.ad').value=='/media/nvme0n1p3'"));
    const last = (await T()).calls.filter(c => c[1] == 'mount').at(-1);
    ok((DP_N + 5) + '. Bob, a standard account: the prompt offers the administrators (Ann); with her password the drive opens for him', bob && who == 'Ann' && JSON.parse(last[3]).n == 'Ann', {who, last});
    await s.context().close();
  } catch (e) { ok('the steps ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true}); const n = R.filter(Boolean).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})();
