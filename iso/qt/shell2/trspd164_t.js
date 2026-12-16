// 1.6.4 Part 21 (the owner, 2026-12-15): "Can speeds be selected by users for window transitions, with the current speed being the 'fast'
// option?" -- "I'd prefer the speeds to be 1x (current/'fast'), 0.85x ('normal'), and 0.65 ('slow')". Display Properties › Transition
// speed on the desktop page: Fast is today's lengths exactly and the default; Normal and Slow give every kind LP_MS / 0.85 and / 0.65, on
// real windows and menus and in the preview; Reduce motion, the battery saver and None still draw nothing; each account its own, kept
// across a reload; Search finds it; the native desktop's lengths (iso/sys/litepoint.h's lp_ms) are the page's for every kind and speed.
// The steps are trspd164_steps.js's, also run on Lite (iso/qt/webkit/trspd164_ci.py).   node trspd164_t.js [CHROME]  (build the page first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), {STEPS} = require('./trspd164_steps.js');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  if (u.startsWith('/a/')) { const f = path.join(WWW, path.normalize(u)); if (f.startsWith(WWW) && fs.existsSync(f)) { s.writeHead(200, {'content-type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'}); return s.end(fs.readFileSync(f)) } }
  s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }).listen(8668, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
  const errs = []; p.on('pageerror', e => { if (!/volUpd|debian/.test(e.stack || e.message || '')) errs.push(e.message) }); const q = s => p.evaluate(s);
  const up = async () => { await p.goto('http://127.0.0.1:8668/'); await p.waitForFunction(() => typeof lpMs == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db, null, {timeout: 30000});
    await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});return 1})()") };
  try {
    await up();
    await q("(async()=>{ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'});ACCTS.push({n:'bea',h:await pwMake('b1'),r:'user'});saveUser();return 1})()");
    await q(STEPS + ';1');
    const r = await q("__trspd164('ann','a1','bea','b1')");
    for (const [n, c, d] of r.checks) ok(n, c, d);
    ok('15. the steps ran to their end', r.checks.length == 14, r.checks.length);
    /* a reload: the account's own again */
    await up(); await q("(async()=>{await userLogin(ACCTS.find(x=>x.n=='ann'),'a1');return 1})()"); await wait(800);
    const a1 = await q('[S.trspd,lpMs("c2c")]'); await q("(async()=>{userLogout();await userLogin(ACCTS.find(x=>x.n=='bea'),'b1');return 1})()"); await wait(800); const b1 = await q('[S.trspd,lpMs("c2c")]');
    ok('16. after a reload: Slow for the account that chose it, Fast for the other', a1[0] == 'slow' && Math.round(a1[1]) == 369 && b1[0] == 'fast' && b1[1] == 240, [a1, b1]);
    /* the native desktop's lengths */
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lps-')), bin = path.join(tmp, 'lpd'), KINDS = Object.keys(r.lens.fast), nat = {};
    cp.execFileSync('gcc', ['-O2', '-Wall', '-Wno-misleading-indentation', '-o', bin, path.join(ROOT, 'iso/qt/host/litepoint_dump.c'), '-lm']);
    for (const s of ['fast', 'normal', 'slow']) { const o = cp.execFileSync(bin, ['lp', s], {input: KINDS.map(k => k + ' 0.5 100 80 420 300 0 0 1274 748 262 777 0 0').join('\n') + '\n'}).toString().trim().split('\n').map(x => JSON.parse(x).ms); nat[s] = Object.fromEntries(KINDS.map((k, i) => [k, o[i]])) }
    fs.rmSync(tmp, {recursive: true, force: true});
    ok('17. the native desktop\'s lengths (litepoint.h lp_ms) are the page\'s for all eleven kinds at the three speeds', ['fast', 'normal', 'slow'].every(s => KINDS.length == 11 && KINDS.every(k => Math.abs(nat[s][k] - r.lens[s][k]) < 1e-9)), {nat, page: r.lens});
    const rdi = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd-desktop.inc'), 'utf8');
    ok('18. rudolfd gives the native shell the speed, and Reduce motion', /"trspd", "rmotion"/.test(rdi));
    /* Search in Settings */
    await q('settings();1'); await wait(900);
    const S3 = []; for (const t of ['transition speed', 'animation speed', 'slow animations']) { await p.fill('.ssbar .ssq', t); await wait(200); S3.push(await q("[...document.querySelectorAll('.ssbar .ssr')].map(x=>x.textContent).slice(0,4)")) }
    ok('19. Search in Settings: "transition speed", "animation speed" and "slow animations" each find the setting itself, first', S3.every(x => x[0] && /^Transition speed/.test(x[0])), S3);
    await p.keyboard.press('Enter'); await wait(1500);
    ok('20. ...and Enter opens Display Properties at it', await q("SW.sec=='disp'&&document.activeElement&&document.activeElement.id=='dtrspd'"), await q("[SW.sec,document.activeElement&&document.activeElement.id]"));
    if (process.argv[3]) { fs.mkdirSync(process.argv[3], {recursive: true}); await wait(2800); await p.screenshot({path: path.join(process.argv[3], 'trspd164-row.png')}) }
  } catch (e) { ok('the steps ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
