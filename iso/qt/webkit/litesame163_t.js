// 1.6.3: the Lite desktop (rudolf-webkit, WebKitGTK) against Chromium, picture by picture. Chromium is the baseline (AGENTS.md: "Chromium
// is the baseline for every visual comparison among the three engines"): the same page, the same storage (same_rd.py, same_state.js),
// the same screen size and time, drawn by Chromium (Playwright) and by Lite (rudolf-webkit --draw=mixed, as the session starts it on a
// computer with a graphics card) under Xvfb; each part cut out of both screenshots where Chromium's page has it and compared with
// pxdiff.py as Native's tests compare (settings_t.js: PXDIFF_AA=1, a pixel one pixel away matching, TOL 32): a part fails over 2 % of
// its pixels differing (LITE_LIMIT; never raised to make a part pass: a difference is fixed in Lite). Light and dark: the sign-in
// screen, the desktop, the Start menu, File Explorer, Notepad, a dialog over it (Close anyway?) and the Save dialog, Settings' pages (at
// their top and scrolled to their end) and the lock screen. The pictures (each part from both and the difference) are kept in OUT.
//   node litesame163_t.js RUDOLF-WEBKIT DIR OUT PORT DISPLAY [CASES]        (run by litesame163_t.sh, which starts same_rd.py and Xvfb)
//   (1.6.4: LITE_NOINET=refused|nodns|noroute|timeout adds the cases of a network connected with no internet: noinet-bar, noinet-fly, noinet-set)
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP, ONLY] = process.argv.slice(2);
const W = 1280, H = 800, LIMIT = +(process.env.LITE_LIMIT || 2), TOL = +(process.env.LITE_TOL || 32), BASE = 'http://127.0.0.1:' + PORT;
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('../native/same_state.js');
const NOW = '2026-11-14T09:41:00Z', DRV = fs.readFileSync(path.join(__dirname, 'litesame163_drv.js'), 'utf8');
const wait = ms => new Promise(r => setTimeout(r, ms));
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true});
const env0 = () => { const e = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8', NO_AT_BRIDGE: '1', TZ: 'UTC'}); for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'all_proxy', 'ALL_PROXY']) delete e[k]; return e };
const sh = c => cp.execSync(c, {env: env0()}).toString();
const MODES = {light: {dm: 'light'}, dark: {dm: 'dark', darkui: true}};
const PAGES = (process.env.LITE_PAGES || 'sys,disp,vol,mouse,net,apps,stor,sec,usr,about').split(',');
// ---- the cases: the steps (litesame163_drv.js) taken after the last case's windows are closed, and the parts compared
const CASES = [{n: 'signin', signin: 1, parts: ['screen', 'signbox']}, {n: 'desk', steps: [], parts: ['screen', 'bar', 'icons']},
  {n: 'start', steps: [['start']], parts: ['menu']}, {n: 'explorer', steps: [['launch', 'explorer']], parts: ['win']},
  {n: 'notepad', steps: [['launch', 'notepad']], parts: ['win']}, {n: 'dialog', steps: [['launch', 'notepad'], ['ask']], parts: ['dlg']},
  {n: 'save', steps: [['launch', 'notepad'], ['save']], parts: ['dlg']}];
for (const k of PAGES) { CASES.push({n: 'set-' + k, steps: [['settings', k]], parts: ['win']}); CASES.push({n: 'set-' + k + '-end', steps: [['settings', k], ['end']], parts: ['win']}) }
/* 1.6.4 (plan-1.6.4 Part 16): LITE_NOINET=REASON: rudolfd says connected, no internet (DIR/net's "portal": "none" with that reason): the
   icon's amber mark, the network pop-up with the reason and Check again, Settings › Network's line (noinet64.js) */
const NOINET = process.env.LITE_NOINET ? {ok: true, gateway: '192.168.43.1', dns: '192.168.43.1', wifiTools: false, interfaces: [{name: 'wlan0', ip: '192.168.43.7/24', state: 'up', wireless: true, virtual: false, default: true, ssid: 'Phone', rssi: -55, rx: 0, tx: 0}], portal: {state: 'none', url: '', since: 1, network: 'wlan0 192.168.43.7', why: process.env.LITE_NOINET}} : null;
/* 1.6.4 (track M): LITE_WIFI=1 adds the network pop-up with its Wi-Fi part (settings_rd.json's Wi-Fi: the network in use, the networks in range,
   the saved ones), as long as the page makes it: at most 75 % of the screen's height and scrolled (net31Pop, wifi26.js wifiPanel) */
if (process.env.LITE_WIFI && !NOINET) CASES.push({n: 'wifi-fly', steps: [['netpop']], parts: ['fly']});
if (NOINET) CASES.push({n: 'noinet-bar', steps: [], parts: ['bar']}, {n: 'noinet-fly', steps: [['netpop']], parts: ['fly']}, {n: 'noinet-set', steps: [['settings', 'net']], parts: ['win']});
CASES.push({n: 'lock', steps: [['lock']], parts: ['screen']});   /* (last: the page stays locked; its box comes at a key or click) */
const only = c => !ONLY || ONLY.split(',').some(o => c.n == o || c.n.startsWith(o + '-'));
// ---- Chromium (the reference)
async function chrome(BR, mode, cases) {
  const ctx = await BR.newContext({viewport: {width: W, height: H}, deviceScaleFactor: 1, timezoneId: 'UTC'});
  await ctx.clock.install({time: new Date(NOW)}); await ctx.addInitScript({content: DRV});
  await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => /generate_204/.test(r.request().url()) ? r.fulfill({status: 204, body: ''}) : r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const run = (op, a) => p.evaluate(([op, a]) => window.__ltRun(op, a), [op, a]);
  const tick = async n => { for (let i = 0; i < n; i++) { await p.clock.runFor(400); await wait(150) } };
  const out = {};
  await p.goto(BASE + '/'); await p.waitForFunction(() => window.__ltRun && window.__ltRun('ready'), null, {timeout: 60000}); await tick(4);
  for (const c of cases) {
    if (c.signin) { await p.mouse.move(W - 3, 3); await tick(2); out[c.n] = {f: path.join(OUT, `${mode}-${c.n}.chromium.png`), r: await run('rects')}; await p.screenshot({path: out[c.n].f}); continue }
    if (!(await run('signed'))) { await run('focus', '#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter');
      await p.waitForFunction(() => window.__ltRun('signed'), null, {timeout: 60000}); await tick(12) }
    await run('clean'); await tick(3);
    for (const s of c.steps) { await run(s[0], s[1]); await tick(5) }
    await run('toasts', c.n == 'start' ? 1 : 0); await p.mouse.move(W - 3, 3); await tick(3);
    out[c.n] = {f: path.join(OUT, `${mode}-${c.n}.chromium.png`), r: await run('rects'), b: {}}; for (const k of c.parts) if (k != 'screen') out[c.n].b[k] = await run('boxes', k);
    await p.screenshot({path: out[c.n].f});
  }
  await ctx.close(); return {out, errs};
}
// ---- Lite: rudolf-webkit under Xvfb, driven through the stand-in (litesame163_drv.js's steps)
let LN = 0;
const lres = () => { try { return fs.readFileSync(path.join(D, 'ltres'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) } catch (e) { return [] } };
async function lrun(op, a, ms) {
  const n = ++LN; fs.writeFileSync(path.join(D, 'ltcmd.t'), JSON.stringify({n, op, arg: a === undefined ? null : a})); fs.renameSync(path.join(D, 'ltcmd.t'), path.join(D, 'ltcmd'));
  const t = Date.now(); while (Date.now() - t < (ms || 20000)) { const r = lres().find(x => x.n == n); if (r) return r.v; await wait(60) } return undefined;
}
async function luntil(op, ms) { const t = Date.now(); while (Date.now() - t < ms) { if (await lrun(op, undefined, 5000)) return true; await wait(300) } return false }
async function lite(mode, cases) {
  const home = fs.mkdtempSync(path.join(D, 'wkhome-')); try { fs.unlinkSync(path.join(D, 'ltres')) } catch (e) {}
  const FT = process.env.LITE_FAKETIME || '';
  const e = Object.assign(env0(), {HOME: home, LIBGL_ALWAYS_SOFTWARE: '1'}, FT ? {LD_PRELOAD: FT, FAKETIME: '@2026-11-14 09:41:00', FAKETIME_DONT_FAKE_MONOTONIC: '1', FAKETIME_NO_CACHE: '1'} : {});
  const lg = fs.openSync(path.join(OUT, `${mode}-lite.log`), 'w');
  const P = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=' + (process.env.LITE_DRAW || 'mixed'), BASE + '/'], {env: e, stdio: ['ignore', lg, lg]});
  const out = {}; let why = '';
  try {
    if (!(await luntil('ready', 60000))) { why = 'the sign-in page never came'; return {out, why} }
    await wait(2500);
    for (const c of cases) {
      if (c.signin) { sh(`xdotool mousemove ${W - 3} 3`); await wait(800); out[c.n] = {f: path.join(OUT, `${mode}-${c.n}.lite.png`), r: await lrun('rects')}; sh(`import -window root ${out[c.n].f}`); continue }
      if (!(await lrun('signed'))) { await lrun('focus', '#lp'); sh(`xdotool type --delay 40 '${PW}'`); sh('xdotool key Return');
        if (!(await luntil('signed', 60000))) { why = 'the sign-in never reached the desktop'; return {out, why} } await wait(5000) }
      await lrun('clean'); await wait(1200);
      for (const s of c.steps) { await lrun(s[0], s[1]); await wait(2000) }
      /* 1.6.3 (the sweep's run of 2026-12-06: the Volume part scrolled to its end was not scrolled at all -- 10 %, its heading
         still in the window). A settings page fills itself in a moment after it opens (Volume's sound card, microphones and
         apps), and this scrolled it once, against a page shorter than its window: the scroll was lost when the content
         arrived. Scrolled again now that it has, until the scroll stops moving (at its end, or at the top of a short page). */
      if (c.steps.some(s => s[0] == 'end')) {
        let prev = null;
        for (let i = 0; i < 6; i++) { const v = await lrun('end'); if (v === prev && v != null) break; prev = v; await wait(900) }
      }
      await lrun('toasts', c.n == 'start' ? 1 : 0); sh(`xdotool mousemove ${W - 3} 3`); await wait(1200);
      const rr = await lrun('rects');
      /* 1.6.3 (the sweep's run of 2026-12-06: the Volume page's part was the desktop's, the window not yet painted when the
         fixed wait was over — a loaded runner paints a window later than a fast one). The part's own pixels are taken
         again until two shots 400 ms apart agree (or 5 s pass), so a slow first paint is waited for, not photographed. */
      { const k0 = c.parts.find(p => p != 'screen'), pr = k0 && rr && rr[k0], f0 = path.join(OUT, '.settle.png');
        let prev = '';
        for (let i = 0; i < 12; i++) {
          sh(`import -window root ${f0}`);
          const sig = sh(`convert ${f0} ${pr ? `-crop ${pr[2]}x${pr[3]}+${pr[0]}+${pr[1]} +repage` : ''} -format '%#' info:`);
          if (i && sig == prev) break;
          prev = sig; await wait(400);
        } }
      out[c.n] = {f: path.join(OUT, `${mode}-${c.n}.lite.png`), r: rr, b: {}}; for (const k of c.parts) if (k != 'screen') out[c.n].b[k] = await lrun('boxes', k);
      sh(`import -window root ${out[c.n].f}`);
    }
  } finally { P.kill(); await wait(800); try { P.kill('SIGKILL') } catch (e) {} }
  return {out, why};
}
/* (where the two pages' layouts part: the first elements of the part placed or sized differently, relative to the part) */
function apart(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || !a.length || !b.length) return '';
  const o = (l, i) => [l[i][1] - l[0][1], l[i][2] - l[0][2], l[i][3], l[i][4]], d = [];
  for (let i = 0; i < Math.min(a.length, b.length) && d.length < 4; i++) {
    if (a[i][0] != b[i][0]) { d.push(`element ${i}: ${a[i][0]} in Chromium, ${b[i][0]} in Lite`); break }
    const x = o(a, i), y = o(b, i); if (x.some((v, j) => Math.abs(v - y[j]) > 1)) d.push(`${a[i][0]} at ${x.join(',')} in Chromium, ${y.join(',')} in Lite`);
  }
  if (!d.length && a.length != b.length) d.push(`${a.length} elements shown in Chromium, ${b.length} in Lite`);
  return d.length ? '; first apart: ' + d.join(' | ') : '';
}
function cmp(name, a, b, r) {
  const o = path.join(OUT, name);
  return JSON.parse(cp.execFileSync('python3', [path.join(__dirname, '../native/pxdiff.py'), a, b, r.join(','), r.join(','), String(TOL), o, '1'], {env: Object.assign({}, process.env, {PXDIFF_AA: '1', PXDIFF_MAP: '1'})}).toString());
}
(async () => {
  const BR = await chromium.launch({ignoreDefaultArgs: ['--hide-scrollbars']});
  fs.writeFileSync(path.join(D, 'tm'), fs.readFileSync(path.join(__dirname, '../native/settings_rd.json')));   /* (Settings' pages' answers) */
  if (NOINET) fs.writeFileSync(path.join(D, 'net'), JSON.stringify(NOINET));
  for (const mode of Object.keys(MODES)) {
    if (!(process.env.LITE_MODES || 'light,dark').split(',').includes(mode)) continue;
    const cases = CASES.filter(c => c.signin || only(c));
    ST.state(D, Object.assign({restore: false}, MODES[mode]), {});
    fs.writeFileSync(path.join(D, 'lite'), '');
    const C = await chrome(BR, mode, cases);
    ST.state(D, Object.assign({restore: false}, MODES[mode]), {});
    const L = await lite(mode, cases);
    if (L.why) ok(`${mode}: Lite's page`, false, L.why + ' (' + path.join(OUT, mode + '-lite.log') + ')');
    for (const c of cases) {
      const s = C.out[c.n], l = L.out[c.n]; if (!s) { ok(`${mode} ${c.n}: Chromium's picture`, false, 'none'); continue } if (!l) { if (!L.why) ok(`${mode} ${c.n}: Lite's picture`, false, 'none'); continue }
      for (const part of c.parts) {
        const r = part == 'screen' ? [0, 0, W, H] : s.r && s.r[part];
        if (!r) { ok(`${mode} ${c.n} ${part}: in Chromium's page`, false, 'not shown there'); continue }
        const lr = part == 'screen' ? r : l.r && l.r[part];
        const d = cmp(`${mode}-${c.n}-${part}`, s.f, l.f, r);
        ok(`${mode} ${c.n} ${part}: Lite as Chromium (${d.pct} % of ${d.w}x${d.h} differ; limit ${LIMIT} %)`, d.pct <= LIMIT,
          `${d.pct} %${apart(s.b && s.b[part], l.b && l.b[part])}; Chromium at ${JSON.stringify(r)}, Lite at ${JSON.stringify(lr)}; ${path.join(OUT, mode + '-' + c.n + '-' + part + '.diff.png')}`);
      }
    }
    ok(`${mode}: no page error in Chromium`, !C.errs.length, C.errs.slice(0, 3));
  }
  await BR.close();
  const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL the test itself - ' + (e && e.stack || e)); process.exit(1) });
