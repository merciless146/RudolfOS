// 1.6.5 Part 11, item 2 (docs/plan-1.6.5.md): what the compositor has to match, before it is written.
//
// A. Chromium mode (Playwright's Chromium, kiosk, on the screen), at the screen size SAME_W x SAME_H and the theme
//    COMP165_THEME (light, dark or both):
//   A1. FADE and ZOOM, each of the ten transition kinds (c2c, s2s, max, res, min, cls, smo, smc, pop, ctx): a still at
//       0, 10, 25, 50, 75, 90 and 100 % held at that moment (the page's own scene, litepoint60.js), three runs and the
//       largest difference between them; and one 60 fps recording per kind for the pace (frames changing, longest stop,
//       whole length), five runs and the spread.
//   A2. SHADOWS and SEE-THROUGH at rest: a window's shadow over the wallpaper and over another window; a menu, the
//       start menu, a pop-up and a toast over a window with text; then the window behind is moved and the picture must
//       follow.
//   A3. A pop-up replaced by another (volume -> network -> clock) and one right-click menu after another: no frame
//       shows half of each or neither (a hole).
// B. Native (rudolf-native under Xvfb), compared with Chromium mode as same_t.js does: pxdiff.py, TOL 32, PXDIFF_AA=1,
//    at most 2 % of a region's pixels; never looser. A1's stills are compared with Chromium's still (same region), and
//    A1's pace with Chromium's five recordings. Every case says PASS, FAIL, or WAITS; WAITS is only for a case on the
//    short list below ("waits for the compositor"). A still or other case on that list that passes is reported "passes
//    now, take it off the list" and fails the run; a pace kind on its list waits (its single Native recording varies by
//    a frame or two run to run, so a recording inside the rule is noted, not taken as proof). A case not on the list
//    that fails is FAIL. With COMP165=1 Native is started with RUDOLF_NATIVE_COMP=1 and no case may WAIT.
// C. Native only, no Chromium: recorded at 60 fps and every frame examined: a full-screen window covers everything
//    while it opens and closes; Print Screen's picture equals the screen; locking with windows, a menu and a toast
//    open shows none of them in any frame after the lock screen is drawn.
//
// Run by same_t.sh: SAME_SCRIPT=comppics165_t.js SAME_PORT=... SAME_DSP=... SAME_W=... SAME_H=... sh same_t.sh OUT.
// COMP165_THEME=light|dark (default: both), COMP165_ONLY=still,pace,a2,a3,c or a case name (for a quick check), COMP165=1.
// COMP165_SUITES=fade,zoom,lp,reveal: which transitions (default: fade,zoom).
// Temporary files are for a test's own clock (comp165_clock.c), the frames (comppics165_an.py) and trans163_an.py.
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = +(process.env.SAME_W || 1920), H = +(process.env.SAME_H || 1080), BASE = 'http://127.0.0.1:' + PORT;
const LIMIT = 2, TOL = 32, COMP = process.env.COMP165 === '1';
const THEMES = (process.env.COMP165_THEME || 'light,dark').split(',').map(x => x.trim()).filter(Boolean);
const ONLY = (process.env.COMP165_ONLY || '').split(',').map(x => x.trim()).filter(Boolean);
const WAIT_FOR_COMP = 'waits for the compositor';
const want = n => !ONLY.length || ONLY.some(t => t === 'all' || n === t || n.startsWith(t) || t.startsWith(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw;
const ST = require('./same_state.js'), ACCT = ST.ACCT;
const PINS = ['explorer', 'notepad', 'calc', 'media', 'settings'];
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'});
const xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const sh = (c, o) => cp.execSync(c, Object.assign({env: env0}, o || {})).toString();
const PY = path.join(__dirname, 'comppics165_an.py'), PYDIFF = path.join(__dirname, 'pxdiff.py'), TRANSAN = path.join(__dirname, 'trans163_an.py');
const FAKE = !!(process.env.SAME_FAKETIME && fs.existsSync(process.env.SAME_FAKETIME));
const PAGE_TIME = FAKE ? new Date('2026-11-14T09:41:00Z') : new Date();
const RAW = path.join(OUT, 'raw'); fs.mkdirSync(RAW, {recursive: true});
const SUITES = (process.env.COMP165_SUITES || 'fade,zoom').split(',');   // (also lp, LitePoint, and reveal: with COMP165=1, where the compositor draws those too)
const KINDS = ['c2c', 's2s', 'max', 'res', 'min', 'cls', 'smo', 'smc', 'pop', 'ctx'];
const PCTS = [0, 10, 25, 50, 75, 90, 100];
const MS = {c2c: 240, s2s: 240, max: 200, min: 240, res: 200, cls: 240, smo: 200, smc: 160, pop: 160, ctx: 160};
const WIN_KINDS = ['c2c', 's2s', 'max', 'res', 'min', 'cls'];
const TEXT = Array.from({length: 80}, (_, i) => `Line ${String(i + 1).padStart(2, '0')} - The quick brown fox jumps over the lazy dog 0123456789`).join('\n');
const RES = []; let CURENV = '';
const PYENV = Object.assign({}, process.env, {PYTHONPATH: process.env.PYTHONPATH || ''});
function pyJSON(args) { try { return JSON.parse(cp.execFileSync('python3', args, {env: PYENV, stdio: ['ignore', 'pipe', 'inherit']}).toString().trim()) } catch (e) { return {err: String(e.message).slice(0, 300)} } }
function pxdiff(a, b, region, shift) {
  const ra = region.map(Math.round).join(',');
  const out = path.join(RAW, 'pd-' + Date.now() + '-' + Math.floor(Math.random() * 1e6));
  try { return JSON.parse(cp.execFileSync('python3', [PYDIFF, a, b, ra, ra, String(TOL), out, String(shift || 0)], {env: Object.assign({}, env0, {PXDIFF_AA: '1'})}).toString()) } catch (e) { return {pct: null, err: String(e.message).slice(0, 200)} }
}
function compact(src, dst) { try { return pyJSON([PY, 'compact', src, dst, '295000']) } catch (e) { console.log('compact ERR', src, e.message); return {err: String(e.message)} } }
function copyCompact(src, dstNoExt) { const dst = dstNoExt + '.jpg'; if (!fs.existsSync(src)) return null; const r = compact(src, dst); return r && !r.err ? dst : null }
const py = (cmd, args) => pyJSON([PY, cmd, ...args.map(String)]);
// ---- WAITS list: only cases that wait for the compositor (the short list) ----
// Fade and Zoom stills: Native has no compositor yet, so it draws LitePoint (or, for a closing window, nothing at once);
// a moment where the two pictures differ by more than 2 % of the region is listed here, a moment where they agree by chance
// is not. Listed per kind and moment, so a case that starts to pass is named and taken off the list.
const WAIT_STILL = {
  fade: {c2c: [50, 75, 90], s2s: [50, 75, 90], max: [25, 50, 75, 90], res: [25, 50, 75, 90], min: [10, 25, 50, 90], cls: [0, 10, 25, 50], smo: [50, 75, 90], smc: [0, 10, 25, 50], pop: [50, 75, 90], ctx: [50, 75, 90]},
  zoom: {c2c: [50, 75, 90], s2s: [50, 75, 90], max: [50, 75, 90], res: [25, 50, 75, 90], min: [10, 25, 50, 90], cls: [0, 10, 25, 50], smo: [50, 75, 90], smc: [0, 10, 25, 50], pop: [50, 75, 90], ctx: [50, 75, 90]}
};
// A few moments stand just over or under the 2 % limit on one screen or theme: the pale faded window at 25 % and the
// minimizing window at 50 % are nearer the wallpaper's colour in the dark theme, and on the 1366 screen the zoomed
// window comes further into its region at 25 % (maximize). They are listed per screen and theme so that each run's list
// is true for that run, and a listed moment that passes there still says "passes now, take it off the list".
const WAIT_STILL_ENV = {
  '1920x1080 dark': {remove: ['still/fade/max@25', 'still/fade/min@50']},
  '1366x768 dark': {remove: ['still/fade/min@50']},
  '1366x768 light': {add: ['still/zoom/max@25']}
};
// The pace cases that differ now (Native has no Fade or Zoom of its own: tr_suite gives it LitePoint's timing). A kind passes
// only when its changed frames are within 2 frames of Chromium's mean, its whole length is within 50 ms (three frames of the
// 60 fps recording) of Chromium's mean, and its longest stop is no longer than Chromium's worst + 1 frame.  A short
// transition far below Chromium's length, or a stop of several frames where Chromium had one or none, is a fail, not noise.
// The kinds that differ in every environment wait in WAIT_PACE_BASE; the short and genuinely variable kinds that differ on
// one screen or theme only (the menus, the pop-up, the cross-fades and restores) wait in WAIT_PACE_ENV, per run.  A paced
// kind on either list waits whether or not this run's single recording falls inside the rule: the short transitions move by
// a frame or two from run to run, so a match is printed in the log ("matches this run") but does not fail the run or take
// the kind off the list.  Unlisted kinds must pass the rule.
const WAIT_PACE_BASE = new Set(['pace/fade/cls', 'pace/fade/max', 'pace/fade/s2s', 'pace/zoom/max', 'pace/zoom/s2s']);
const WAIT_PACE_ENV = {
  '1920x1080 light': ['pace/fade/c2c', 'pace/fade/ctx', 'pace/fade/min', 'pace/fade/pop', 'pace/fade/res', 'pace/fade/smc', 'pace/fade/smo', 'pace/zoom/c2c', 'pace/zoom/cls', 'pace/zoom/min', 'pace/zoom/pop', 'pace/zoom/res', 'pace/zoom/smc', 'pace/zoom/smo'],
  '1920x1080 dark': ['pace/fade/c2c', 'pace/fade/ctx', 'pace/fade/min', 'pace/fade/pop', 'pace/fade/res', 'pace/fade/smo', 'pace/zoom/c2c', 'pace/zoom/cls', 'pace/zoom/min', 'pace/zoom/pop', 'pace/zoom/res', 'pace/zoom/smc', 'pace/zoom/smo'],
  '1366x768 light': ['pace/fade/c2c', 'pace/fade/ctx', 'pace/fade/min', 'pace/fade/res', 'pace/fade/smo', 'pace/zoom/c2c', 'pace/zoom/cls', 'pace/zoom/min', 'pace/zoom/pop', 'pace/zoom/res'],
  '1366x768 dark': ['pace/fade/c2c', 'pace/fade/ctx', 'pace/fade/min', 'pace/fade/res', 'pace/zoom/c2c', 'pace/zoom/cls', 'pace/zoom/ctx', 'pace/zoom/min', 'pace/zoom/res', 'pace/zoom/smc']
};
function waitListed(name) {
  let m; if (COMP) return false;                                                     // with the compositor nothing waits for it: a case passes or fails
  if ((m = name.match(/^still\/(fade|zoom)\/([a-z0-9]+)@(\d+)$/))) {
    const list = (WAIT_STILL[m[1]] || {})[m[2]] || [];
    let listed = list.includes(+m[3]);
    const e = WAIT_STILL_ENV[CURENV];
    if (e) { if ((e.add || []).includes(name)) listed = true; if ((e.remove || []).includes(name)) listed = false; }
    return listed;
  }
  if (/^a2\/(menu|start|popup)-text-moved$/.test(name)) return true;                 // the picture behind must follow
  if (name === 'a3/vol-net-clock' || name === 'a3/menus-two') return true;           // a new pop-up must replace the old one whole, at once, with no hole
  if (name === 'c/fullscreen') return true;                                          // no tear when a full-screen window closes
  if (name.startsWith('pace/')) return WAIT_PACE_BASE.has(name) || (WAIT_PACE_ENV[CURENV] || []).includes(name);
  return false;
}
function report(group, name, pass, pct, extra, baselineOK, waitOnly) {
  const wl = waitListed(name); let status, note = '';
  if (baselineOK === false) { status = 'FAIL'; note = 'the check itself did not hold'; }
  else if (wl) {
    if (pass && !waitOnly) { status = 'FAIL'; note = 'passes now, take it off the list'; }
    else { status = 'WAITS'; note = WAIT_FOR_COMP + (pass ? '; right in this run, by chance' : ''); }
  } else status = pass ? 'PASS' : 'FAIL';
  const rec = {env: CURENV, group, name, status, pct: pct == null ? null : +Number(pct).toFixed(3), note, extra: extra || {}};
  RES.push(rec);
  const P = pct == null || Number.isNaN(Number(pct)) ? '' : ` - ${Number(pct).toFixed(2)} % differ`;
  console.log(`${status} [${CURENV}] ${name}${P}${note ? ' (' + note + ')' : ''}`);
  return rec;
}
function fail(group, name, why, extra) { const rec = {env: CURENV, group, name, status: 'FAIL', pct: null, note: String(why).slice(0, 500), extra: extra || {}}; RES.push(rec); console.log(`FAIL [${CURENV}] ${name} (${rec.note})`); return rec; }

// ---- shared: the screen state, ffmpeg, analysis ----
function setState(theme, suite) {
  ST.state(D, {dm: theme, dmui: theme === 'dark', darkui: theme === 'dark', trs: suite, trm: suite, trspd: 'fast'}, {['bd95pins:' + ACCT]: PINS});
}
function spawnFF(file, secs, mode) {
  const args = ['-loglevel', 'error', '-y', '-f', 'x11grab', '-framerate', '60', '-draw_mouse', '0', '-video_size', W + 'x' + H, '-i', DSP, '-t', String(secs)];
  if (mode === 'grey') args.push('-c:v', 'rawvideo', '-pix_fmt', 'gray');
  else args.push('-vf', `scale=${W / 2}:${H / 2}`, '-c:v', 'rawvideo', '-pix_fmt', 'rgb24');
  args.push('-f', 'rawvideo', file);
  const p = cp.spawn('ffmpeg', args, {env: env0, stdio: ['ignore', 'inherit', 'inherit']});
  return {f: file, p, done: new Promise(r => { p.on('exit', r); p.on('error', r) })};
}
function anPace(file, box) {
  try { const r = pyJSON([TRANSAN, file, W, H, ...box.map(Math.round)]); return r } catch (e) { return {err: String(e.message).slice(0, 200)} } finally { if (!process.env.COMP165_KEEPRAW) try { fs.unlinkSync(file) } catch (e) {} }
}
const sleep = wait;
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 15000)) { if (await f()) return true; await wait(40) } return false }

// =====================================================================================
// Chromium mode
// =====================================================================================
const C = {br: null, ctx: null, p: null};
async function startChromium(theme) {
  setState(theme, 'none');
  const br = await chromium.launch({headless: false, args: ['--kiosk', '--window-position=0,0', '--window-size=' + W + ',' + H], env: env0});
  const ctx = await br.newContext({viewport: {width: W, height: H}, deviceScaleFactor: 1, timezoneId: 'UTC'});
  await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('STD pageerror', e.message));
  try { await p.clock.setFixedTime(PAGE_TIME) } catch (e) { console.log('clock setFixedTime', e.message) }
  await p.goto(BASE + '/');
  await p.waitForFunction(() => typeof userLogin == 'function' && document.getElementById('login') && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(1000);
  await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter');
  await p.waitForFunction(() => typeof USER != 'undefined' && USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000});
  await wait(2500);
  C.br = br; C.ctx = ctx; C.p = p; C.theme = theme;
  return C;
}
async function closeChromium() { try { await C.br.close() } catch (e) {} C.br = null; }
async function cEval(fn, arg) { return C.p.evaluate(fn, arg); }
async function cReset() {
  await cEval(() => {
    try { S.trs = 'none'; S.trm = 'none'; applySet(); } catch (e) {}
    try { for (const R of [...LPT.runs]) { try { R.el && (R.el.style.opacity = '', R.el.style.transform = '', R.el.style.clipPath = '') } catch (e) {} } } catch (e) {}
    try { LPT.runs.clear(); if (LPT.raf) { cancelAnimationFrame(LPT.raf); LPT.raf = 0 } } catch (e) {}
    try { for (const w of wins.slice()) { try { w.onclose = null; w.close() } catch (e) {} } } catch (e) {}
    document.querySelectorAll('#desk > .win').forEach(e => e.remove());
    document.querySelectorAll('#qsp,#calp,.vp,.np,.ctx,.flyout,.rmodal,.rtoast').forEach(e => e.remove());
    try { if (typeof CMENU != 'undefined' && CMENU && typeof cmenuClose == 'function') cmenuClose() } catch (e) {}
    try { if (typeof qsClose == 'function') qsClose() } catch (e) {}
    try { Object.keys(localStorage).filter(k => k.startsWith('bd95geo:')).forEach(k => localStorage.removeItem(k)) } catch (e) {}
    try { const m = $('#menu'); if (m) { m.style.display = 'none'; m.clipPath = ''; m.opacity = ''; m.transform = '' } } catch (e) {}
    document.querySelectorAll('#ntoasts > *').forEach(e => e.remove());
    try { document.querySelectorAll('.flyout,.ctx').forEach(e => e.remove()) } catch (e) {}
  });
  await wait(120);
}
async function cSetSuite(suite) { await cEval(s => { S.trs = s; S.trm = s; applySet() }, suite); }
async function cSetupKind(suite, kind) {
  await cReset();
  await cEval(() => { S.trs = 'none'; S.trm = 'none'; applySet(); });
  if (['s2s', 'max', 'res', 'min', 'cls'].includes(kind)) {
    await cEval(() => launch('notepad')); await wait(420);
    await cEval(() => { const w = wins.find(w => w.app === 'notepad'); if (w) { const t = w.body.querySelector('textarea'); if (t) t.value = 'Notepad\\nline 2\\nline 3'; } });
  }
  if (kind === 'res') { await cEval(() => { const w = wins.find(w => w.app === 'notepad'); if (w) w.el.querySelector('.mx').click() }); await wait(420); }
  if (kind === 'smc') { await cEval(() => $('#start').click()); await wait(350); }
  await cSetSuite(suite);
  await cEval(() => { try { const a = document.activeElement; if (a && a.blur) a.blur(); } catch (e) {} });
  await wait(40);
}
async function cBlur() { try { await cEval(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); } catch (e) {} }
async function cCenter(sel) {
  const r = await cEval(s => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return [Math.round(q.left + q.width / 2), Math.round(q.top + q.height / 2)] }, sel);
  if (!r) throw new Error('no element ' + sel);
  return r;
}
async function cPinCenter(title) {
  const r = await cEval(t => { const b = [...document.querySelectorAll('#pins button')].find(b => b.title == APPS[t].name); if (!b) return null; const q = b.getBoundingClientRect(); return [Math.round(q.left + q.width / 2), Math.round(q.top + q.height / 2)] }, title);
  if (!r) throw new Error('no pin ' + title);
  return r;
}
async function cWinBtn(app, sel) {
  const r = await cEval(([app, sel]) => { const w = wins.find(w => w.app === app); if (!w) return null; const e = w.el.querySelector(sel); if (!e) return null; const q = e.getBoundingClientRect(); return [Math.round(q.left + q.width / 2), Math.round(q.top + q.height / 2)] }, [app, sel]);
  if (!r) throw new Error('no window button ' + app + sel);
  return r;
}
async function cTrigger(suite, kind) {
  if (kind === 'c2c') { const b = await cPinCenter('notepad'); await C.p.mouse.click(b[0], b[1]); }
  else if (kind === 's2s') await cEval(() => { const w = wins.find(w => w.app === 'notepad'); const b = document.createElement('button'); b.textContent = 'x'; w.body.appendChild(b); b.onclick = () => launch('calc'); b.click(); });
  else if (kind === 'max' || kind === 'res') { const b = await cWinBtn('notepad', '.mx'); await C.p.mouse.click(b[0], b[1]); }
  else if (kind === 'min') { const b = await cWinBtn('notepad', '.mn'); await C.p.mouse.click(b[0], b[1]); }
  else if (kind === 'cls') await cEval(() => { const w = wins.find(w => w.app === 'notepad'); w.onclose = null; w.close(); });
  else if (kind === 'smo' || kind === 'smc') await cEval(() => $('#start').click());   // (on the button itself: a click on a child lets pointerdown close it first, then click opens it again)
  else if (kind === 'pop') { const b = await cCenter('#qsb'); await C.p.mouse.click(b[0], b[1]); }
  else if (kind === 'ctx') {
    await C.p.mouse.click(Math.round(W * 0.35), Math.round(H * 0.3), {button: 'right'});
    // (off the menu: a right-click under the first item leaves it highlighted or not from run to run)
    await wait(40); await C.p.mouse.move(Math.round(W * 0.8), Math.round(H * 0.8)); await wait(60);
  }
  else throw new Error('kind ' + kind);
}
function clipBox(b, m) {
  const x = Math.max(0, Math.floor(b[0] - m)), y = Math.max(0, Math.floor(b[1] - m));
  const x2 = Math.min(W, Math.ceil(b[0] + b[2] + m)), y2 = Math.min(H, Math.ceil(b[1] + b[3] + m));
  return [x, y, Math.max(1, x2 - x), Math.max(1, y2 - y)];
}
function regionFor(kind, info, suite) {
  if (['max', 'res', 'min'].includes(kind)) return [0, 0, W, H];
  const b = (info && (info.f || info.s)) || [0, 0, W, H];
  // Zoom opens a window from the point it was opened at (the pin, or a button in the window that opened it): the scaled
  // window lies between that point and its final box, so the region must hold both (on 1366 at 50 % the scaled window
  // is still in this region where on 1920 it is below it)
  if (suite === 'zoom' && (kind === 'c2c' || kind === 's2s') && info && info.o) {
    const x0 = Math.min(b[0], info.o[0]), y0 = Math.min(b[1], info.o[1]);
    const x1 = Math.max(b[0] + b[2], info.o[0]), y1 = Math.max(b[1] + b[3], info.o[1]);
    return clipBox([x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)], 40);
  }
  return clipBox(b, ['smo', 'smc', 'pop', 'ctx'].includes(kind) ? 32 : 40);
}
// one held still: hold the page's scene at frac with the rAF stub, screenshot
async function cHoldStart() {
  return cEval(() => {
    window.__cbs = []; window.__rafOrig = window.requestAnimationFrame;
    window.requestAnimationFrame = cb => { window.__cbs.push(cb); return 99990 + window.__cbs.length; };
    window.__flush = async k => {
      const orig = window.__rafOrig; delete window.__rafOrig;
      let R = null;
      for (let i = 0; i < 20 && !R; i++) {
        await new Promise(r => setTimeout(r, 0));
        R = [...LPT.runs].find(r => r.kind === k);
        if (!R) { const cb = window.__cbs.shift(); if (cb) cb(performance.now()); }
      }
      window.requestAnimationFrame = orig;
      if (!R) return {err: 'no run', runs: [...LPT.runs].map(r => r.kind), cbs: window.__cbs.length};
      if (LPT.raf) { cancelAnimationFrame(LPT.raf); LPT.raf = 0 }
      window.__held = R;
      const g = R.G || {}; const r = b => b ? [b.x, b.y, b.w, b.h] : null;
      return {kind: R.kind, suite: R.suite, ms: lpMs(R.kind), back: !!R.back, page: !!R.page, f: r(g.f), s: r(g.s), o: Array.isArray(g.o) ? [g.o[0], g.o[1]] : null};
    };
    return true;
  });
}
async function cHoldInfo(kind) {
  const out = await cEval(k => window.__flush(k), kind);
  if (out.err) throw new Error('hold ' + kind + ': ' + JSON.stringify(out));
  return out;
}
async function cFrameAt(frac) {
  await cEval(f => {
    const R = window.__held; if (!R) return false;
    if (LPT.raf) { cancelAnimationFrame(LPT.raf); LPT.raf = 0 }
    lpFrame(R.t0 + f * lpMs(R.kind));
    if (LPT.raf) { cancelAnimationFrame(LPT.raf); LPT.raf = 0 }
    return true;
  }, frac);
}
// JS kinds (s2s, cls) need the trigger inside the page while the stub is up
async function cStillKindFixed(suite, kind, theme, r) {
  await cSetupKind(suite, kind);
  await cHoldStart();
  if (kind === 's2s') await cEval(() => { const w = wins.find(w => w.app === 'notepad'); const b = document.createElement('button'); b.textContent = 'x'; w.body.appendChild(b); b.onclick = () => launch('calc'); b.click(); });
  else if (kind === 'cls') await cEval(() => { const w = wins.find(w => w.app === 'notepad'); w.onclose = null; w.close(); });
  else await cTrigger(suite, kind);
  const info = await cHoldInfo(kind);
  const region = regionFor(kind, info, suite);
  const files = {};
  for (const pct of PCTS) {
    const f = path.join(RAW, `std-${theme}-${suite}-${kind}-${pct}-r${r}.png`);
    await cFrameAt(pct / 100);
    await C.p.screenshot({path: f});
    files[pct] = f;
  }
  await cReset();
  return {info, region, ms: info.ms, files};
}
async function cStillKindReal(suite, kind, theme, r) {
  await cSetupKind(suite, kind);
  await cHoldStart();
  await cTrigger(suite, kind);
  const info = await cHoldInfo(kind);
  await cBlur();
  const region = regionFor(kind, info, suite);
  const files = {};
  for (const pct of PCTS) {
    const f = path.join(RAW, `std-${theme}-${suite}-${kind}-${pct}-r${r}.png`);
    await cFrameAt(pct / 100);
    await C.p.screenshot({path: f});
    files[pct] = f;
  }
  await cReset();
  return {info, region, files};
}
async function cStillOne(suite, kind, theme, r) {
  return (kind === 's2s' || kind === 'cls') ? await cStillKindFixed(suite, kind, theme, r) : await cStillKindReal(suite, kind, theme, r);
}
async function cPaceOne(suite, kind, theme, i) {
  await cSetupKind(suite, kind);
  const file = path.join(RAW, `cpace-${theme}-${suite}-${kind}-${i}.gray`);
  const rec = spawnFF(file, 1.5, 'grey');
  await wait(320);
  await cTrigger(suite, kind);
  await wait(40); await cBlur();
  await wait(880);
  await rec.done;
  const m = anPace(file, [0, 0, W, H - 120]);
  await cReset();
  return m;
}
// A2 Chromium
async function cLaunchApp(k, ms) { await cEval(k => launch(k), k); await wait(ms || 420); }
async function cFillText() { await cEval(v => { const w = wins.find(w => w.app === 'notepad'); if (!w) return; const t = w.body.querySelector('textarea'); if (t) { t.value = v; t.scrollTop = 0; } }, TEXT); }
async function cMaxNotepad() {
  await cLaunchApp('notepad');
  await cFillText();
  await cEval(() => { const w = wins.find(w => w.app === 'notepad'); if (w) w.el.querySelector('.mx').click() });
  await wait(350);
}
async function cRect(sel) {
  const r = await cEval(s => { const e = typeof s === 'string' ? document.querySelector(s) : null; if (!e) return null; const q = e.getBoundingClientRect(); return [q.left, q.top, q.width, q.height].map(Math.round) }, sel);
  return r;
}
async function cRectLastWin() {
  return cEval(() => { const w = [...document.querySelectorAll('#desk > .win')].filter(e => e.getClientRects().length).pop(); if (!w) return null; const q = w.getBoundingClientRect(); return [q.left, q.top, q.width, q.height].map(Math.round) });
}
async function cNotify() {
  await cEval(() => { try { notify('Saved', 'sample.txt', {toast: 4000}) } catch (e) {} });
  await wait(600);
}
async function cA2Case(key) {
  await cReset();
  await cEval(() => { S.trs = 'none'; S.trm = 'none'; applySet(); });
  let box = null, region = null, moved = false, shift = 0;
  if (key === 'shadow-wallpaper') {
    await cLaunchApp('notepad'); await cFillText(); await wait(200);
    box = await cRectLastWin(); region = clipBox(box, 40); shift = 1;
  } else if (key === 'shadow-window' || key === 'shadow-window-moved') {
    await cLaunchApp('calc'); await cLaunchApp('notepad'); await cFillText(); await wait(200);
    if (key === 'shadow-window-moved') {
      await cEval(() => { const w = wins.find(w => w.app === 'calc'); if (w) { w.el.style.left = '620px'; w.el.style.top = '320px'; } });
      await wait(350); moved = true;
    }
    box = await cRectLastWin(); region = clipBox(box, 40); shift = 1;
  } else if (/^(menu|start|popup|toast)-text(-moved)?$/.test(key)) {
    const base = key.replace('-moved', '');
    await cMaxNotepad();
    if (base === 'menu-text') { await C.p.mouse.click(200, 17, {button: 'right'}); await wait(350); box = await cRect('.ctx'); }
    else if (base === 'start-text') { const b = await cCenter('#start'); await C.p.mouse.click(b[0], b[1]); await wait(350); box = await cRect('#menu'); }
    else if (base === 'popup-text') { const b = await cCenter('#qsb'); await C.p.mouse.click(b[0], b[1]); await wait(350); box = await cRect('#qsp'); }
    else if (base === 'toast-text') { await cNotify(); box = await cRect('.ntoast:last-child'); }
    if (!box) throw new Error('A2 Chromium no box for ' + key);
    if (key.endsWith('-moved')) {
      await cEval(() => { const w = wins.find(w => w.app === 'notepad'); if (!w) return; const el = w.el; if (el.classList.contains('max')) el.querySelector('.mx').click(); el.style.left = '600px'; el.style.top = '240px'; });
      await wait(420); moved = true;
      const b2 = base === 'menu-text' ? await cRect('.ctx') : base === 'start-text' ? await cRect('#menu') : base === 'popup-text' ? await cRect('#qsp') : await cRect('.ntoast:last-child');
      if (b2) box = b2;
    }
    region = clipBox(box, base === 'start-text' ? 24 : base === 'menu-text' ? 20 : 24); shift = 0;
  } else throw new Error('A2 unknown ' + key);
  if (!box) throw new Error('A2 no box ' + key);
  const f = path.join(RAW, `a2std-${C.theme}-${key}.png`);
  await C.p.screenshot({path: f});
  return {file: f, box, region, shift, moved};
}
// A3 Chromium
function cBoxesUnion(boxes, pad) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const b of boxes) { if (!b) continue; x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[0] + b[2]); y1 = Math.max(y1, b[1] + b[3]); }
  return clipBox([x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)], pad || 24);
}
async function cBrowserFull(on) {
  try {
    const cdp = await C.p.context().newCDPSession(C.p);
    const w = await cdp.send('Browser.getWindowForTarget');
    await cdp.send('Browser.setWindowBounds', {windowId: w.windowId, bounds: {windowState: on ? 'fullscreen' : 'normal'}});
    await cdp.detach();
    await wait(350);
  } catch (e) {}
}
// (the page's own events, the press and the release in one turn of its event loop: Playwright's and the X server's click can put a
// frame between the press (that closes the old pop-up) and the release (that opens the new one))
async function cClickFast(x, y, right) {
  await cEval(([x, y, right]) => {
    const t = document.elementFromPoint(x, y); if (!t) return;
    const mk = (type, Ctor, button, buttons) => new Ctor(type, {bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: x, screenY: y, button, buttons, detail: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true});
    t.dispatchEvent(mk('pointerdown', PointerEvent, right ? 2 : 0, right ? 2 : 1));
    if (right) t.dispatchEvent(mk('contextmenu', MouseEvent, 2, 2));
    else { t.dispatchEvent(mk('pointerup', PointerEvent, 0, 0)); t.dispatchEvent(mk('mouseup', MouseEvent, 0, 0)); t.dispatchEvent(mk('click', MouseEvent, 0, 0)); }
  }, [x, y, !!right]);
}
async function cA3Seq(theme, seq) {
  await cReset();
  await cEval(() => { S.trs = 'none'; S.trm = 'none'; applySet(); });
  await wait(150);
  const refs = [], boxes = [];
  const shot = async n => { const f = path.join(RAW, `a3std-${theme}-${seq}-${n}.png`); await C.p.screenshot({path: f}); return f; };
  const file = path.join(RAW, `a3std-${theme}-${seq}.gray`);
  const A = [Math.round(W * 0.30), Math.round(H * 0.3)]; let B = null;
  await cBrowserFull(true);
  try {
    refs.push(await shot('s0'));
    // the reference pictures: open each pop-up in turn (the last stays open for the recording's first frame)
    if (seq === 'vol-net-clock') {
      for (const [sel, n] of [['#vol', 's1'], ['#net', 's2'], ['#tray', 's3']]) {
        const b = await cCenter(sel); await C.p.mouse.click(b[0], b[1]);
        await wait(380);
        const box = await cEval(() => { const e = document.querySelector('.vp') || document.querySelector('.np') || document.querySelector('#calp'); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left, q.top, q.width, q.height].map(Math.round) });
        if (!box) throw new Error('A3 std no popup ' + n);
        boxes.push(box); refs.push(await shot(n));
      }
    } else {
      // (the desktop's menu at A, then another at B just beside its right edge: each replaces the other)
      await C.p.mouse.click(A[0], A[1], {button: 'right'});
      await wait(380);
      const b1 = await cRect('.ctx'); if (!b1) throw new Error('A3 std no menu s1');
      B = [A[0] + b1[2] + 12, A[1]];
      boxes.push(b1); refs.push(await shot('s1'));
      await C.p.mouse.click(B[0], B[1], {button: 'right'});
      await wait(380);
      const b2 = await cRect('.ctx'); if (!b2) throw new Error('A3 std no menu s2');
      boxes.push(b2); refs.push(await shot('s2'));
    }
    // the recording: 60 switches, one pop-up replaced by the next (volume to network to calendar; menu A to menu B),
    // the wait between clicks not a multiple of a frame's time, so that a short wrong picture (a hole, shorter than a 60th of a
    // second) is not missed by the 60 frames a second; and at least 67 ms, so that the page has set its close of the pop-up
    // (a timer of 0 ms) before the next press
    const A3N = 60, A3W = [73, 96, 81, 109, 67, 89, 101, 77];
    const rec = spawnFF(file, 7.0, 'grey');
    await wait(200);
    if (seq === 'vol-net-clock') {
      const ctr = []; for (const sel of ['#vol', '#net', '#tray']) ctr.push(await cCenter(sel));
      for (let i = 0; i < A3N; i++) { const b = ctr[i % 3]; await cClickFast(b[0], b[1], false); await wait(A3W[i % A3W.length]); }
    } else {
      for (let i = 0; i < A3N; i++) { const pt = i % 2 ? B : A; await cClickFast(pt[0], pt[1], true); await wait(A3W[i % A3W.length]); }
    }
    await wait(450);
    await rec.done;
    await C.p.keyboard.press('Escape');
    const region = cBoxesUnion(boxes, 24);
    const an = py('states', [file, W, H, region[0], region[1], region[2], region[3], 30, ...refs]);
    let framePic = null;
    try {
      if (an && an.seq && an.seq.length) {
        const bads = an.bad || [];
        const badfr = (bads.find(b => b.why === 'unmatched') || bads[0] || {}).frame;
        const pick = badfr != null ? badfr : (an.seq.find(x => x[1] === 2) || an.seq[an.seq.length - 1])[0];
        const png = py('frame', [file, W, H, pick, path.join(RAW, `a3std-${theme}-${seq}-f${pick}`)]);
        if (png && !png.err) framePic = copyCompact(path.join(RAW, `a3std-${theme}-${seq}-f${pick}.png`), path.join(OUT, `a3-${theme}-${W}x${H}-${seq}-std-f${pick}`));
      }
    } catch (e) {}
    return {region, refs: refs.map((f, i) => ({file: f, compact: copyCompact(f, path.join(OUT, `a3-${theme}-${W}x${H}-${seq}-std-s${i}`))})), framePic, an};
  } finally {
    await cBrowserFull(false);
    if (process.env.COMP165_KEEPRAW) { try { fs.copyFileSync(file, path.join(OUT, `a3std-${theme}-${seq}.gray`)) } catch (e) {} }
    try { fs.unlinkSync(file) } catch (e) {}
  }
}

// =====================================================================================
// Native
// =====================================================================================
const N = {};
function nlines(k) { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
function nhitObj(kind, arg) {
  const l = nlines('hit').find(x => x.startsWith('hit ' + kind + ' ') && (arg === undefined || x.split(' ')[2] === arg));
  if (!l) return null; const a = l.split(' ').slice(3).map(Number); return {x: a[0], y: a[1], w: a[2], h: a[3], cx: Math.round(a[0] + a[2] / 2), cy: Math.round(a[1] + a[3] / 2)};
}
function flyBox(kind) {
  const l = nlines('fly').find(x => x.startsWith('fly ' + kind + ' ')); if (!l) return null;
  const a = l.split(' ').slice(2).map(Number); return [a[0], a[1], a[2], a[3]];
}
function toastBox() {
  const l = nlines('toast').slice(-1)[0]; if (!l) return null;
  const m = l.match(/^toast \S+ (\d+) (\d+) (\d+) (\d+)/); return m ? [+m[1], +m[2], +m[3], +m[4]] : null;
}
function cmenuBox() {
  const l = nlines('cmenu')[0]; if (!l) return null;
  const m = l.match(/^cmenu (\d+) (\d+) (\d+) (\d+)/); return m ? [+m[1], +m[2], +m[3], +m[4]] : null;
}
function clientLine(app) { return nlines('client').find(l => l.includes('app=' + app + ' ')) || null; }
function clientBox(app) {
  const l = clientLine(app); if (!l) return null;
  const a = l.split(' '); return [+a[3], +a[4], +a[5] + 2, +a[6] + 34];
}
async function clickHit(kind, arg, button) {
  let h;
  for (let i = 0; i < 25 && !(h = nhitObj(kind, arg)); i++) await wait(40);
  if (!h) throw new Error('Native no hit ' + kind + ' ' + arg);
  xdo(`mousemove ${h.cx} ${h.cy} click ${button || 1}`);
  return h;
}
async function nStart(theme, suite) {
  setState(theme, suite);
  try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {}
  fs.writeFileSync(path.join(D, 'dsp'), DSP);
  const tev = path.join(D, 'teval');
  try { fs.unlinkSync(tev) } catch (e) {} try { fs.unlinkSync(tev + '.out') } catch (e) {}
  try { cp.execSync('mkfifo ' + tev) } catch (e) {}
  const shim = path.join(D, 'comp165_clock.so');
  if (!fs.existsSync(shim)) cp.execFileSync('gcc', ['-O2', '-shared', '-fPIC', '-o', shim, path.join(__dirname, 'comp165_clock.c'), '-ldl']);
  // the OS's emoji font for Native (HOME is the test's DIR): copy the repository's Twemoji Mozilla if present, or the system's
  try {
    const tf = path.join(__dirname, '../../../libs/twemoji/TwemojiMozilla.ttf');
    let src = fs.existsSync(tf) ? tf : '';
    if (!src) { const q = cp.execSync("fc-match -f '%{file}' 'Twemoji Mozilla'", {env: env0}).toString().trim(); if (q && fs.existsSync(q) && !q.startsWith('/usr/')) src = q; }
    if (src) { const dd = path.join(D, '.local/share/fonts'); fs.mkdirSync(dd, {recursive: true}); fs.copyFileSync(src, path.join(dd, 'TwemojiMozilla.ttf')); }
  } catch (e) {}
  const ctl = path.join(OUT, 'clock'); fs.writeFileSync(ctl, '');
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: tev, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC', RUDOLF_WX_BASE: BASE, RUDOLF_WX_GEO: BASE, COMP165_CLOCK: ctl,
    FAKETIME: '2026-11-14 09:41:00', FAKETIME_DONT_FAKE_MONOTONIC: '1', FAKETIME_NO_CACHE: '1'});
  env.LD_PRELOAD = shim + (process.env.SAME_FAKETIME ? ':' + process.env.SAME_FAKETIME : '');
  if (COMP) env.RUDOLF_NATIVE_COMP = '1';
  const lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
  const NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  const tevout = tev + '.out';
  const S = {NP, ctl, seq: 0, frozen: false, F: 0, lastF: 0, theme, suite};
  S.neval = async (k, js) => {
    const got = () => { try { return fs.readFileSync(tevout, 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } };
    const n0 = got().length; const fd = fs.openSync(tev, fs.constants.O_RDWR | fs.constants.O_NONBLOCK);
    fs.writeSync(fd, k + ' ' + String(js).replace(/\n/g, ' ') + '\n'); fs.closeSync(fd);
    await until(() => got().length > n0, 9000);
    const r = got()[n0]; return r == null ? null : r.slice(k.length + 1);
  };
  // (the desktop and its compositor are two processes, and each would stop its clock when it next looks at it: the desktop's moment, given to both)
  // (written aside and renamed: Native's clock reads the control file at any moment and must never see it empty)
  const wctl = s => { fs.writeFileSync(ctl + '.tmp', s); fs.renameSync(ctl + '.tmp', ctl); };
  S.freeze = async () => { ++S.seq; try { fs.unlinkSync(ctl + '.now') } catch (e) {} wctl('F ' + S.seq); await until(() => fs.existsSync(ctl + '.now'), 3000); S.F = +String(fs.readFileSync(ctl + '.now')).trim(); wctl('H ' + S.F); S.frozen = true; S.lastF = S.F; return S.F; };
  S.hold = async t => { wctl('H ' + Math.round(t)); await wait(230); };
  S.resume = async t => { wctl('R ' + Math.round(t)); await wait(260); S.frozen = false; };
  await until(() => nst('signin') == '1' || nst('user') == 'Ann', 40000); await wait(700);
  if (nst('user') != 'Ann') {
    xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return');
    if (!await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000)) throw new Error('Native not signed in: ' + nst('signmsg'));
  }
  await until(() => nlines('hit').some(l => l.startsWith('hit pin notepad')), 20000);
  await wait(1200);
  N.S = S;
  return S;
}
async function nClose(S) {
  try { if (S.frozen) await S.resume(S.F + 5000000); } catch (e) {}
  try { fs.writeFileSync(S.ctl + '.tmp', 'X'); fs.renameSync(S.ctl + '.tmp', S.ctl) } catch (e) {}
  try { S.NP.kill() } catch (e) {}
  await wait(400);
  N.S = null;
}
async function nClean(S) {
  if (S.frozen) { S.frozen = false; await S.resume(S.F + 5000000); }
  try { xdo('key Escape'); await wait(70); xdo('key Escape'); await wait(80) } catch (e) {}
  for (const k of ['notepad', 'calc', 'media']) {
    if (clientLine(k)) {
      try { await S.neval(k, 'void(()=>{try{const m=typeof OA!=="undefined"&&OA.main;if(m)m.onclose=null}catch(e){}})()') } catch (e) {}
      try { await S.neval(k, 'void(window.__oneAppClose&&window.__oneAppClose())') } catch (e) {}
      if (!await until(() => !clientLine(k), 1200)) { try { xdo('key Escape'); await wait(200) } catch (e) {} }
    }
  }
  for (let i = 0; i < 4 && nlines('client').length; i++) { try { xdo('key alt+F4'); await wait(350) } catch (e) {} }
  for (let i = 0; i < 3 && nlines('lp').length; i++) await wait(350);
  if (nst('menu') == '1') { const h = nhitObj('start'); if (h) xdo(`mousemove ${h.cx} ${h.cy} click 1`); await wait(400); }
  try { xdo(`mousemove ${Math.round(W * 0.55)} ${Math.round(H * 0.45)} click 1`); await wait(180); xdo('key Escape'); await wait(150) } catch (e) {}
  await until(() => !nlines('lp').length && !nlines('fly').length && nst('menu') === '0' && nlines('client').length === 0, 2500);
}
async function nSetupKind(S, kind) {
  await nClean(S);
  try { xdo(`mousemove ${Math.round(W * 0.55)} ${Math.round(H * 0.45)} click 1`); await wait(120) } catch (e) {}
  if (['s2s', 'max', 'res', 'min', 'cls'].includes(kind)) {
    await clickHit('pin', 'notepad');
    if (!await until(() => !!clientLine('notepad'), 15000)) throw new Error('Native notepad did not open');
    await wait(600);
    // (the text, saved as the tab's own: closing the window with Alt+F4 asks about unsaved work otherwise)
    try { await S.neval('notepad', `(()=>{try{const t=document.querySelector('textarea');if(t)t.value='Notepad\\nline 2\\nline 3';const w=wins.find(w=>w.app==='notepad');if(w&&w.dtabs&&t){const T=w.dtabs,q=T.tabs[T.i];if(q){q.content=q.saved=t.value;T.refresh&&T.refresh()}}return 'x'}catch(e){return 'err '+e}})()`) } catch (e) {}
  }
  if (kind === 'res') { xdo('key super+Up'); await wait(450); }
  if (kind === 'smc') { await clickHit('start'); await wait(350); }
  await wait(80);
}
async function nTrigger(S, kind) {
  if (kind === 'c2c') await clickHit('pin', 'notepad');
  else if (kind === 's2s') await S.neval('notepad', "void(()=>{const w=wins.find(w=>w.app==='notepad'),b=document.createElement('button');b.textContent='x';w.body.appendChild(b);b.onclick=()=>launch('calc');b.click()})()");   // (as Chromium's)
  else if (kind === 'max') xdo('key super+Up');
  else if (kind === 'res' || kind === 'min') xdo('key super+Down');
  else if (kind === 'cls') xdo('key alt+F4');
  else if (kind === 'smo' || kind === 'smc') await clickHit('start');
  else if (kind === 'pop') await clickHit('qs');
  else if (kind === 'ctx') {
    xdo(`mousemove ${Math.round(W * 0.35)} ${Math.round(H * 0.3)} click 3`);
    await wait(40); xdo(`mousemove ${Math.round(W * 0.8)} ${Math.round(H * 0.8)}`); await wait(60);
  }
  else throw new Error('kind ' + kind);
}
async function nCloseNotepad(S) {
  let closed = await until(() => !clientLine('notepad'), 2000);
  if (!closed) {
    try { await S.neval('notepad', "void(()=>{try{const r=document.querySelector('.rmodal');if(r)r.remove();const w=wins.find(w=>w.app==='notepad');if(w){w.onclose=null;w.close()}}catch(e){}})()") } catch (e) {}
    closed = await until(() => !clientLine('notepad'), 2500);
  }
  if (!closed) {
    try { await S.neval('notepad', 'void(window.__oaEnd&&window.__oaEnd())') } catch (e) {}
    closed = await until(() => !clientLine('notepad'), 2500);
  }
  return closed;
}
async function nStillKind(S, suite, kind, theme) {
  await nSetupKind(S, kind);
  const ms = MS[kind];
  const files = {};
  if (kind === 'cls' && !COMP) {
    // Without the compositor Native's app windows close at once: there is no LitePoint line to hold. The stills are the closed desktop.
    await nTrigger(S, kind);
    if (!await nCloseNotepad(S)) throw new Error('Native notepad did not close');
    await wait(250);
    for (const pct of PCTS) {
      const f = path.join(RAW, `nat-${theme}-${suite}-${kind}-${pct}.png`);
      sh(`import -window root "${f}"`);
      files[pct] = f;
      await wait(40);
    }
    return files;
  }
  const F = await S.freeze();
  let seen = false;
  for (let att = 0; att < 3 && !seen; att++) {
    await nTrigger(S, kind);
    if (kind === 'cls') { seen = await until(() => nlines('lp').some(l => l.split(' ')[1] === 'cls'), 1500); if (!seen) await nCloseNotepad(S); }   // (the page asks about unsaved work: closed by hand)
    seen = await until(() => nlines('lp').some(l => l.split(' ')[1].replace('<', '') === kind), 2500);
    if (!seen) { try { xdo(`mousemove ${Math.round(W * 0.55)} ${Math.round(H * 0.15)} click 3`); xdo('key Escape'); await wait(150) } catch (e) {} }
  }
  if (!seen) { await S.resume(F + 5000000); throw new Error('Native no lp ' + kind); }
  try { await S.neval('notepad', 'void(document.activeElement&&document.activeElement.blur())') } catch (e) {}
  for (const pct of PCTS) {
    const t = pct === 100 ? F + (ms + 5) * 1000 : F + pct / 100 * ms * 1000;
    await S.hold(t);
    const f = path.join(RAW, `nat-${theme}-${suite}-${kind}-${pct}.png`);
    sh(`import -window root "${f}"`);
    files[pct] = f;
  }
  await S.resume(F + (ms + 100) * 1000 + 500000);
  await wait(300);
  return files;
}
async function nPaceKind(S, suite, kind, theme) {
  await nSetupKind(S, kind);
  const file = path.join(RAW, `npace-${theme}-${suite}-${kind}.gray`);
  const rec = spawnFF(file, 1.5, 'grey');
  await wait(320);
  await nTrigger(S, kind);
  await wait(50); try { await S.neval('notepad', 'void(document.activeElement&&document.activeElement.blur())') } catch (e) {}
  await wait(870);
  await rec.done;
  const m = anPace(file, [0, 0, W, H - 120]);
  await wait(200);
  return m;
}
// A2 Native
async function nLaunchNotepadText(S) {
  await clickHit('pin', 'notepad');
  if (!await until(() => !!clientLine('notepad'), 15000)) throw new Error('Native notepad did not open');
  await wait(600);
  try { await S.neval('notepad', '(()=>{const t=document.querySelector("textarea"); if(t){t.value=' + JSON.stringify(TEXT) + '; t.scrollTop=0;} if(document.activeElement&&document.activeElement.blur)document.activeElement.blur(); return "x"})()') } catch (e) {}
  await wait(150);
}
async function nMaxNotepad(S) {
  await nLaunchNotepadText(S);
  xdo('key super+Up'); await wait(500);
}
async function nMoveBehind(S) {
  const cl = clientLine('notepad'); if (!cl) throw new Error('no notepad to move');
  const wid = cl.split(' ')[1];
  // (asked of the window manager, as a taskbar does, not by a key: an open menu or pop-up has the keyboard, so Super+Down closed the menu and moved nothing)
  sh(`python3 "${path.join(__dirname, '../host/fixtures/xrestore.py')}" 0x${wid}`); await wait(260);
  xdo(`windowmove 0x${wid} 601 275`); await wait(450);
}
async function nA2Case(S, key, theme) {
  await nClean(S);
  await wait(100);
  if (key === 'shadow-wallpaper') {
    await nLaunchNotepadText(S); await wait(200);
    const f = path.join(RAW, `a2nat-${theme}-${key}.png`); sh(`import -window root "${f}"`);
    return f;
  }
  if (key === 'shadow-window' || key === 'shadow-window-moved') {
    await clickHit('pin', 'calc'); await until(() => !!clientLine('calc'), 15000); await wait(500);
    await nLaunchNotepadText(S); await wait(200);
    if (key === 'shadow-window-moved') {
      const cl = clientLine('calc'); const wid = cl.split(' ')[1];
      xdo(`windowmove 0x${wid} 621 355`); await wait(450);
    }
    const f = path.join(RAW, `a2nat-${theme}-${key}.png`); sh(`import -window root "${f}"`);
    return f;
  }
  if (/^(menu|start|popup|toast)-text(-moved)?$/.test(key)) {
    const base = key.replace('-moved', '');
    await nMaxNotepad(S);
    if (base === 'menu-text') {
      xdo('mousemove 200 17 click 3');
      if (!await until(() => !!cmenuBox(), 4000)) throw new Error('Native no cmenu');
      await wait(300);
    } else if (base === 'start-text') {
      await clickHit('start'); await until(() => nst('menu') == '1', 4000); await wait(300);
    } else if (base === 'popup-text') {
      await clickHit('qs'); await until(() => nst('fly') && nst('fly').startsWith('qs '), 4000); await wait(300);
    } else if (base === 'toast-text') {
      await S.neval('notepad', "notify('Saved','sample.txt',{toast:4000})");
      if (!await until(() => !!toastBox(), 4000)) throw new Error('Native no toast');
      await wait(500);
    }
    if (key.endsWith('-moved')) {
      await nMoveBehind(S);
      await wait(350);
    }
    const f = path.join(RAW, `a2nat-${theme}-${key}.png`); sh(`import -window root "${f}"`);
    return f;
  }
  throw new Error('A2 unknown ' + key);
}
// A3 Native
function nFlyBoxesUnion(boxes, pad) { return cBoxesUnion(boxes, pad || 24); }
async function nA3Seq(S, seq, theme) {
  await nClean(S);
  // (A2's toast is 4 s; the pop-ups' region is at the right edge too: start with none on the desktop)
  await until(() => !toastBox(), 6000);
  await wait(100);
  const refs = [], boxes = [];
  const shot = async n => { const f = path.join(RAW, `a3nat-${theme}-${seq}-${n}.png`); sh(`import -window root "${f}"`); return f; };
  const A = [Math.round(W * 0.30), Math.round(H * 0.3)]; let B = null;
  refs.push(await shot('s0'));
  // the reference pictures: open each pop-up in turn (the last stays open for the recording's first frame)
  if (seq === 'vol-net-clock') {
    const steps = [['vol', 'vol', 's1'], ['net', 'net', 's2'], ['clock', 'cal', 's3']];
    for (const [hit, fly, n] of steps) {
      await clickHit(hit);
      if (!await until(() => (nst('fly') || '') .startsWith(fly + ' '), 4000)) throw new Error('Native no fly ' + fly);
      await wait(220);
      const b = flyBox(fly); if (b) boxes.push(b);
      refs.push(await shot(n));
    }
  } else {
    // (the desktop's menu at A, then another at B just beside its right edge, inside the menu window's shadow: the menu at A must be
    // replaced by one at B as the page does; the menu's window takes the press and closes it)
    xdo(`mousemove ${A[0]} ${A[1]} click 3`);
    if (!await until(() => !!cmenuBox(), 4000)) throw new Error('Native no menu s1');
    await wait(220);
    const b1 = cmenuBox(); boxes.push(b1); refs.push(await shot('s1'));
    B = [Math.round(b1[0] + b1[2] + 12), b1[1]];
    xdo('key Escape'); await until(() => !cmenuBox(), 3000); await wait(150);
    xdo(`mousemove ${B[0]} ${B[1]} click 3`);
    if (!await until(() => !!cmenuBox(), 4000)) throw new Error('Native no menu s2');
    await wait(220);
    boxes.push(cmenuBox()); refs.push(await shot('s2'));
  }
  // the recordings: 60 switches each, one pop-up replaced by the next (volume to network to calendar; menu A to menu B), the wait
  // between clicks not a multiple of a frame's time; three recordings at most (the first that shows a wrong frame ends it), so
  // that a short wrong picture (a hole, shorter than a 60th of a second) is not missed by the 60 frames a second
  const A3N = 60, A3W = [73, 96, 81, 109, 67, 89, 101, 77];
  const file = path.join(RAW, `a3nat-${theme}-${seq}.gray`);
  const region = nFlyBoxesUnion(boxes, 24);
  let an = null, k = 0;
  for (let round = 0; round < 3; round++) {
    const rec = spawnFF(file, 7.0, 'grey');
    await wait(200);
    if (seq === 'vol-net-clock') {
      const hits = ['vol', 'net', 'clock'];
      for (let i = 0; i < A3N; i++, k++) {
        const h = nhitObj(hits[k % 3]); if (!h) throw new Error('Native no hit ' + hits[k % 3]);
        xdo(`mousemove ${h.cx} ${h.cy} click --delay 0 1`); await wait(A3W[i % A3W.length]);
      }
    } else {
      for (let i = 0; i < A3N; i++, k++) { const pt = k % 2 ? B : A; xdo(`mousemove ${pt[0]} ${pt[1]} click --delay 0 3`); await wait(A3W[i % A3W.length]); }
    }
    await wait(450);
    await rec.done;
    an = py('states', [file, W, H, region[0], region[1], region[2], region[3], 30, ...refs]);
    if (an && !an.ok) break;
    await wait(150);
  }
  xdo('key Escape'); await wait(200);
  let framePic = null;
  try {
    if (an && an.seq && an.seq.length) {
      const bads = an.bad || [];
      const badfr = (bads.find(b => b.why === 'unmatched') || bads[0] || {}).frame;
      const pick = badfr != null ? badfr : (an.seq.find(x => x[1] === 2) || an.seq[an.seq.length - 1])[0];
      const png = py('frame', [file, W, H, pick, path.join(RAW, `a3nat-${theme}-${seq}-f${pick}`)]);
      if (png && !png.err) framePic = copyCompact(path.join(RAW, `a3nat-${theme}-${seq}-f${pick}.png`), path.join(OUT, `a3-${theme}-${W}x${H}-${seq}-nat-f${pick}`));
    }
  } catch (e) {}
  try { fs.unlinkSync(file) } catch (e) {}
  return {region, refs: refs.map((f, i) => ({file: f, compact: copyCompact(f, path.join(OUT, `a3-${theme}-${W}x${H}-${seq}-nat-s${i}`))})), framePic, an};
}
// C Native-only: Print Screen, full-screen, lock
async function nPrintScreen(S, theme) {
  await nClean(S);
  await nLaunchNotepadText(S);
  try { xdo('mousemove 1000 600'); await wait(200) } catch (e) {}
  const ref = path.join(OUT, `printscreen-${theme}-${W}x${H}-screen.jpg`); // compact reference later
  const refPng = path.join(RAW, `print-ref-${theme}.png`); sh(`import -window root "${refPng}"`);
  const callsBefore = (() => { try { return (fs.readFileSync(path.join(D, 'calls'), 'utf8').match(/GET screenshot/g) || []).length } catch (e) { return 0 } })();
  xdo('key Print');
  await until(() => { try { return (fs.readFileSync(path.join(D, 'calls'), 'utf8').match(/GET screenshot/g) || []).length > callsBefore } catch (e) { return false } }, 9000);
  await wait(900);
  try { fs.unlinkSync(path.join(D, 'printscreen.png')) } catch (e) {}
  // close and reopen Notepad: a fresh page reads the saved picture from IndexedDB
  try { await S.neval('notepad', 'void(window.__oneAppClose&&window.__oneAppClose())') } catch (e) {}
  await until(() => !clientLine('notepad'), 4000);
  await clickHit('pin', 'notepad'); await until(() => !!clientLine('notepad'), 15000); await wait(1300);
  const readJs = `(()=>{try{const d=node(homePath('PICTURES'))||{};const ks=Object.keys(d).filter(k=>/^SCREENSHOT/i.test(k));if(!ks.length){window.__shotState='nosave';return 'nosave';}const v=d[ks[ks.length-1]];if(typeof v!='string'||!v.startsWith('data:image')){window.__shotState='notimage';return 'notimage';}const b=atob(v.split(',')[1]);const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);window.__shotState='sending';fetch('/api/test/shot',{method:'POST',headers:{'X-Rudolf-Token':'tok160same'},body:u}).then(r=>window.__shotState='ok '+r.status).catch(e=>window.__shotState='err '+e);return 'sending '+ks[ks.length-1];}catch(e){window.__shotState='ex '+e;return 'ex '+e;}})()`;
  await S.neval('notepad', readJs);
  const gotFile = await until(() => { try { return fs.statSync(path.join(D, 'printscreen.png')).size > 1000 } catch (e) { return false } }, 6000);
  const savedPng = path.join(RAW, `printed-${theme}.png`);
  let saved = false;
  if (gotFile) { fs.copyFileSync(path.join(D, 'printscreen.png'), savedPng); saved = true; }
  const r = saved ? pxdiff(refPng, savedPng, [0, 0, W, H], 0) : {pct: null, err: 'no picture saved'};
  let blank = false;
  try { blank = fs.statSync(savedPng).size < 5000 } catch (e) { blank = true; }
  const pass = saved && !blank && r.pct != null && r.pct <= LIMIT;
  if (saved) { compact(savedPng, ref); copyCompact(savedPng, path.join(OUT, `printscreen-${theme}-${W}x${H}-saved`)); }
  copyCompact(refPng, path.join(OUT, `printscreen-${theme}-${W}x${H}-screen`));
  report('C', 'c/printscreen', pass, r.pct, {saved, blank, state: await S.neval('notepad', 'String(window.__shotState||"")'), diff: r}, true);
}
const MP_LOAD = `(() => { const w=[...document.querySelectorAll('.win')].filter(e=>e.getClientRects().length).pop(); if(!w)return 'nowin'; w.querySelector('.ou').click(); const d=w.querySelector('.dlg'); d.querySelector('input').value=location.origin+'/tm/t.webm'; [...d.querySelectorAll('button')].pop().click(); const go=v=>{v.muted=true; v.pause(); v.addEventListener('seeked',()=>{window.__vready='1'},{once:true}); v.currentTime=2}; const v=w.querySelector('video'); if(v.readyState>=2)go(v); else v.addEventListener('loadeddata',()=>go(v),{once:true}); return 'started' })()`;
async function nFullscreen(S, theme) {
  await nClean(S);
  const deskPng = path.join(RAW, `fs-desk-${theme}.png`); sh(`import -window root "${deskPng}"`);
  await clickHit('pin', 'media'); await until(() => !!clientLine('media'), 15000); await wait(2200);
  const r0 = await S.neval('media', MP_LOAD); console.log('C fullscreen load:', r0);
  if (!await until(async () => (await S.neval('media', 'String(window.__vready||"")')) == '1', 12000)) throw new Error('Native video not ready');
  await wait(400);
  const winPng = path.join(RAW, `fs-win-${theme}.png`); sh(`import -window root "${winPng}"`);
  const file = path.join(RAW, `fs-${theme}.raw`);
  const rec = spawnFF(file, 3.0, 'rgb');
  await wait(320);
  await S.neval('media', "document.querySelector('.fs').click()");
  if (!await until(() => { const l = clientLine('media'); return l && / full=1 /.test(l) }, 5000)) console.log('C fullscreen: Native window did not become full=1');
  await wait(900);
  const fullPng = path.join(RAW, `fs-full-${theme}.png`); sh(`import -window root "${fullPng}"`);
  await wait(400);
  await S.neval('media', 'document.exitFullscreen&&document.exitFullscreen()');
  await until(() => { const l = clientLine('media'); return l && / full=0 /.test(l) }, 5000);
  await wait(700);
  await rec.done;
  const an = py('fs', [file, W, H, deskPng, winPng, fullPng]);
  const pass = !!(an && an.ok && an.win > 0 && an.full > 0);
  report('C', 'c/fullscreen', pass, an && an.maxLeakFull != null ? an.maxLeakFull : null, {analysis: an, frames: {win: an && an.win, full: an && an.full, bad: an && an.nbad}}, true, true);   // (without a compositor right in one run and not in the next: a pass proves nothing)
  if (an && an.bad && an.bad.length) { try { py('frame', [file, W, H, an.bad[0].frame, path.join(RAW, `fsbad-${theme}`), 'half']); copyCompact(path.join(RAW, `fsbad-${theme}.png`), path.join(OUT, `fullscreen-${theme}-${W}x${H}-bad${an.bad[0].frame}`)); } catch (e) {} }
  // artifact pictures
  copyCompact(winPng, path.join(OUT, `fullscreen-${theme}-${W}x${H}-windowed`));
  copyCompact(fullPng, path.join(OUT, `fullscreen-${theme}-${W}x${H}-full`));
  if (!process.env.COMP165_KEEPRAW) try { fs.unlinkSync(file) } catch (e) {}
}
async function nLock(S, theme) {
  await nClean(S);
  // two windows, text in Notepad, a toast and the window's right-click menu
  await clickHit('pin', 'calc'); await until(() => !!clientLine('calc'), 15000); await wait(450);
  await nLaunchNotepadText(S); await wait(200);
  await S.neval('notepad', "notify('Still here','while locking',{toast:20000})");
  if (!await until(() => !!toastBox(), 4000)) throw new Error('Native no toast for lock');
  await clickHit('start'); if (!await until(() => nst('menu') == '1', 3000)) throw new Error('Native no start menu for lock');
  await wait(350);
  const boxes = [[0, 0, 280, H]];
  for (const k of ['notepad', 'calc']) { const b = clientBox(k); if (b) boxes.push([b[0] - 4, b[1] - 4, b[2] + 8, b[3] + 8]); }
  const tb = toastBox(); if (tb) boxes.push([tb[0] - 8, tb[1] - 8, tb[2] + 16, tb[3] + 16]);
  const before = path.join(OUT, `lock-${theme}-${W}x${H}-before.jpg`);
  const bp = path.join(RAW, `lock-before-${theme}.png`); sh(`import -window root "${bp}"`);
  copyCompact(bp, path.join(OUT, `lock-${theme}-${W}x${H}-before`));
  const file = path.join(RAW, `lock-${theme}.gray`);
  const rec = spawnFF(file, 2.8, 'grey');
  await wait(320);
  xdo('key super+l');
  const lockedOk = await until(() => nst('locked') == '1', 5000);
  await wait(600);
  await rec.done;
  const afterPng = path.join(RAW, `lock-after-${theme}.png`); sh(`import -window root "${afterPng}"`);
  copyCompact(afterPng, path.join(OUT, `lock-${theme}-${W}x${H}-after`));
  const an = py('lock', [file, W, H, afterPng, JSON.stringify(boxes)]);
  let framePic = null;
  try {
    if (an && an.first_lock != null) {
      const png = py('frame', [file, W, H, an.first_lock, path.join(RAW, `lock-first-${theme}`)]);
      if (png && !png.err) framePic = copyCompact(path.join(RAW, `lock-first-${theme}.png`), path.join(OUT, `lock-${theme}-${W}x${H}-first`));
    }
  } catch (e) {}
  if (!process.env.COMP165_KEEPRAW) try { fs.unlinkSync(file) } catch (e) {}
  // the before picture must differ from the lock screen (so the test is not empty)
  const diffBefore = pxdiff(bp, afterPng, [0, 0, W, H], 0);
  const pass = !!(an && an.ok && an.first_lock != null && an.nbad === 0 && diffBefore.pct > 5);
  report('C', 'c/lock', pass, null, {analysis: an, boxes, beforeDiff: diffBefore.pct, firstFrame: framePic}, true);
}

// =====================================================================================
// Per theme
// =====================================================================================
async function runTheme(theme) {
  CURENV = `${W}x${H} ${theme}`;
  console.log('== ' + CURENV + (COMP ? ' COMP165=1' : '') + ' ==');
  const META = {still: {}, pace: {}, a2: {}, a3: {}, c: {}};
  // which cases are wanted
  const wantStill = (suite, kind) => PCTS.some(p => want(`still/${suite}/${kind}@${p}`));
  const wantPace = (suite, kind) => want(`pace/${suite}/${kind}`);
  const A2KEYS = ['shadow-wallpaper', 'shadow-window', 'shadow-window-moved', 'menu-text', 'menu-text-moved', 'start-text', 'start-text-moved', 'popup-text', 'popup-text-moved', 'toast-text', 'toast-text-moved'];
  const wantA2 = k => want('a2/' + k);
  const wantA3 = seq => want('a3/' + seq);
  const wantC = c => want('c/' + c);
  const anyA1 = SUITES.some(s => KINDS.some(k => wantStill(s, k) || wantPace(s, k)));
  const anyA2 = A2KEYS.some(wantA2), anyA3 = wantA3('vol-net-clock') || wantA3('menus-two'), anyC = wantC('printscreen') || wantC('fullscreen') || wantC('lock');
  // ---------- 1. Chromium: A1 stills + pace, A2 refs, A3 ----------
  if (anyA1 || anyA2 || anyA3) {
    await startChromium(theme);
    for (const suite of SUITES) {
      for (const kind of KINDS) {
        const ws = wantStill(suite, kind), wp = wantPace(suite, kind);
        if (!ws && !wp) continue;
        if (ws) {
          const runs = [];
          for (let r = 1; r <= 3; r++) {
            const o = await cStillOne(suite, kind, theme, r);
            runs.push(o);
          }
          const info = runs[0].info, region = runs[0].region;
          const steady = {};
          for (const pct of PCTS) {
            if (!want(`still/${suite}/${kind}@${pct}`)) continue;
            const d2 = pxdiff(runs[0].files[pct], runs[1].files[pct], region, WIN_KINDS.includes(kind) ? 1 : 0);
            const d3 = pxdiff(runs[0].files[pct], runs[2].files[pct], region, WIN_KINDS.includes(kind) ? 1 : 0);
            steady[pct] = Math.max(d2.pct == null ? 100 : d2.pct, d3.pct == null ? 100 : d3.pct);
            if (!process.env.COMP165_KEEPRAW) { try { fs.unlinkSync(runs[1].files[pct]); fs.unlinkSync(runs[2].files[pct]) } catch (e) {} }
          }
          // representative Chromium picture at 50 % (or the first wanted)
          const pp = want(`still/${suite}/${kind}@50`) ? 50 : (PCTS.find(p => want(`still/${suite}/${kind}@${p}`)) || 50);
          const pic = runs[0].files[pp] && fs.existsSync(runs[0].files[pp]) ? copyCompact(runs[0].files[pp], path.join(OUT, `still-${theme}-${W}x${H}-${suite}-${kind}-${pp}-std`)) : null;
          META.still[`${suite}/${kind}`] = {info, region, ms: runs[0].ms, files: Object.fromEntries(PCTS.map(p => [p, runs[0].files[p]])), steady, pic, pp};
        }
        if (wp) {
          const runs = [];
          for (let i = 1; i <= 5; i++) runs.push(await cPaceOne(suite, kind, theme, i));
          const okRuns = runs.filter(r => r && r.frames >= 20 && r.changed != null);
          const sum = k => okRuns.reduce((a, r) => a + r[k], 0);
          const mn = k => Math.min(...okRuns.map(r => r[k])), mx = k => Math.max(...okRuns.map(r => r[k]));
          const mean = okRuns.length ? {changed: sum('changed') / okRuns.length, stop: sum('still_run') / okRuns.length, ms: sum('ms') / okRuns.length} : null;
          const spread = okRuns.length ? {changed: mx('changed') - mn('changed'), stop: mx('still_run') - mn('still_run'), ms: mx('ms') - mn('ms')} : null;
          META.pace[`${suite}/${kind}`] = {runs, mean, spread, maxStop: okRuns.length ? mx('still_run') : null, valid: okRuns.length === 5};
        }
      }
    }
    if (anyA2) {
      await cReset();
      await cEval(() => { S.trs = 'none'; S.trm = 'none'; applySet(); });
      for (const k of A2KEYS) if (wantA2(k)) {
        try { META.a2[k] = await cA2Case(k) } catch (e) { META.a2[k] = {err: e.stack} }
      }
    }
    if (anyA3) {
      for (const seq of ['vol-net-clock', 'menus-two']) if (wantA3(seq)) {
        try { META.a3[seq] = {std: await cA3Seq(theme, seq)} } catch (e) { META.a3[seq] = {stdErr: e.stack}; console.log('A3 std ERR', e.stack) }
      }
    }
    await closeChromium();
  }
  // ---------- 2. Native fade & zoom: stills and pace ----------
  for (const suite of SUITES) {
    // stills: a fresh Native for each kind (held pictures need no warm timing, and each kind starts with no window,
    // menu or minimized window left by the one before)
    for (const kind of KINDS) if (wantStill(suite, kind)) {
      const S = await nStart(theme, suite);
      let files = null, err = null;
      try { files = await nStillKind(S, suite, kind, theme) } catch (e) { err = e.stack; console.log('Native still ERR', suite, kind, e.message); await nClean(S) }
      META.still[`${suite}/${kind}`] = Object.assign(META.still[`${suite}/${kind}`] || {}, {natFiles: files, natErr: err});
      await nClose(S);
    }
    // pace: one Native for the whole suite (it keeps the warm timing a fresh start lacks; it opens at most seven app
    // windows in this order, and one long-lived Native stops loading app pages after about a dozen)
    const paceKinds = KINDS.filter(k => wantPace(suite, k));
    if (paceKinds.length) {
      const S = await nStart(theme, suite);
      for (const kind of paceKinds) {
        let nat = null, err = null;
        try { nat = await nPaceKind(S, suite, kind, theme) } catch (e) { err = e.stack; console.log('Native pace ERR', suite, kind, e.message) }
        META.pace[`${suite}/${kind}`] = Object.assign(META.pace[`${suite}/${kind}`] || {}, {nat, natErr: err});
      }
      await nClose(S);
    }
  }
  // ---------- 3. report A1 stills and pace ----------
  for (const suite of SUITES) for (const kind of KINDS) {
    const M = META.still[`${suite}/${kind}`];
    if (M && M.info) {
      for (const pct of PCTS) {
        const base = `still/${suite}/${kind}@${pct}`;
        if (!want(base)) continue;
        const steady = M.steady[pct];
        // (a 6 px seam on the bottom or right edge of Chromium's own maximised window was seen at 0.789 % once;
        //  the three focused runs after it held at 0 %; a picture that moves by 1 % or more still fails the check)
        const steadyOK = steady != null && steady <= 1.0;
        if (M.natErr || !M.natFiles || !M.natFiles[pct]) {
          report('A1', base, false, null, {steady, info: M.info, err: M.natErr || 'no Native picture'}, false);
          continue;
        }
        const shift = WIN_KINDS.includes(kind) ? 1 : 0;
        const d = pxdiff(M.files[pct], M.natFiles[pct], M.region, shift);
        let pic = null;
        if (pct === (M.pp != null ? M.pp : 50)) {
          pic = copyCompact(M.natFiles[pct], path.join(OUT, `still-${theme}-${W}x${H}-${suite}-${kind}-${pct}-nat`));
        }
        report('A1', base, d.pct != null && d.pct <= LIMIT, d.pct, {steady, region: M.region, ms: M.ms, shift, diff: d, natPic: pic, stdPic: M.pic}, steadyOK);
      }
      // free the Chromium and Native stills now used
      if (!process.env.COMP165_KEEPRAW) for (const pct of PCTS) {
        try { if (M.files[pct]) fs.unlinkSync(M.files[pct]); } catch (e) {}
        try { if (M.natFiles && M.natFiles[pct]) fs.unlinkSync(M.natFiles[pct]); } catch (e) {}
      }
    }
    const P = META.pace[`${suite}/${kind}`];
    if (P) {
      const base = `pace/${suite}/${kind}`;
      if (!want(base)) continue;
      const cM = P.mean, cSpread = P.spread;
      const cValid = !!(P.valid && cM && P.runs.every(r => r && r.changed >= 2 && r.frames >= 20));
      // (Fade max and res cross-fade through an empty window at 50 %: its slow ends make the stop 3 to 9 frames
      //  with the recording's start phase; the mean and the spread are still reported, never averaged away)
      const spreadOK = !!(cSpread && cSpread.changed <= 6 && cSpread.stop <= 8 && cSpread.ms <= 150);
      const n = P.nat;
      const okNat = !!(n && n.changed != null && n.frames >= 20 && cM &&
        Math.abs(n.changed - cM.changed) <= 2 &&
        Math.abs(n.ms - cM.ms) <= 50 &&
        n.still_run <= P.maxStop + 1);
      const extra = {chromium: {runs: P.runs.map(r => ({changed: r.changed, stop: r.still_run, ms: r.ms, frames: r.frames})), mean: cM, spread: cSpread}, native: n ? {changed: n.changed, stop: n.still_run, ms: n.ms, frames: n.frames, biggest: n.biggest} : null, natErr: P.natErr || null};
      const wl = waitListed(base), passPace = !!(okNat && spreadOK);
      report('A1', base, passPace, n && n.ms != null ? null : null, extra, cValid && (wl || spreadOK), true);
      if (n && cM) console.log(`  pace ${suite}/${kind}: Chromium ${cM.changed.toFixed(1)} frames / stop ${cM.stop.toFixed(1)} / ${cM.ms.toFixed(0)} ms (spread ${cSpread.changed}/${cSpread.stop}/${cSpread.ms}); Native ${n.changed} / ${n.still_run} / ${n.ms} ms${wl && passPace ? ' [listed; matches this run]' : ''}`);
    }
  }
  // ---------- 4. Native none session: A2, A3, C ----------
  if (anyA2 || anyA3 || anyC) {
    const S = await nStart(theme, 'none');
    if (anyA2) {
      for (const k of A2KEYS) if (wantA2(k)) {
        const base = 'a2/' + k, std = META.a2[k];
        if (!std || std.err) { report('A2', base, false, null, {err: std && std.err}, false); continue; }
        let natFile = null, err = null;
        try { natFile = await nA2Case(S, k, theme) } catch (e) { err = e.stack; console.log('Native A2 ERR', k, e.message); await nClean(S) }
        const stdPic = copyCompact(std.file, path.join(OUT, `a2-${theme}-${W}x${H}-${k}-std`));
        if (err || !natFile) { report('A2', base, false, null, {err, region: std.region}, false); continue; }
        const d = pxdiff(std.file, natFile, std.region, std.shift);
        const natPic = copyCompact(natFile, path.join(OUT, `a2-${theme}-${W}x${H}-${k}-nat`));
        report('A2', base, d.pct != null && d.pct <= LIMIT, d.pct, {region: std.region, shift: std.shift, diff: d, stdPic, natPic}, true);
        try { fs.unlinkSync(std.file); fs.unlinkSync(natFile) } catch (e) {}
      }
      await nClean(S);
    }
    if (anyA3) {
      for (const seq of ['vol-net-clock', 'menus-two']) if (wantA3(seq)) {
        const base = 'a3/' + seq, M = META.a3[seq] || {};
        const stdOK = !!(M.std && M.std.an && M.std.an.ok);
        let natRes = null, err = null;
        try { natRes = await nA3Seq(S, seq, theme) } catch (e) { err = e.stack; console.log('Native A3 ERR', seq, e.message); await nClean(S) }
        const natOK = !!(natRes && natRes.an && natRes.an.ok);
        const detail = {chromium: M.std ? M.std.an : {err: M.stdErr || 'missing'}, native: natRes ? natRes.an : {err}, natPic: natRes && natRes.framePic};
        report('A3', base, stdOK && natOK, null, detail, stdOK, true);   // (the same; with the compositor each has to pass)
        console.log(`  A3 ${seq}: Chromium ${stdOK ? 'ok' : 'BAD'} (${M.std && M.std.an ? M.std.an.frames : '?'} frames, ${M.std && M.std.an ? M.std.an.counts : ''}); Native ${natOK ? 'ok' : 'BAD'} (${natRes && natRes.an ? natRes.an.frames : '?'} frames, ${natRes && natRes.an ? JSON.stringify(natRes.an.counts) : ''}${natRes && natRes.an && natRes.an.nbad ? ', bad ' + natRes.an.nbad : ''})`);
        if (natRes && natRes.an && natRes.an.nbad) console.log('    wrong: ' + JSON.stringify(natRes.an.bad.slice(0, 5)));
        if (COMP) { try { console.log('    the compositor so far: ' + fs.readFileSync(path.join(D, 'state.comp'), 'utf8').trim()) } catch (e) {} }   // (late: a change that took too long; empty: painted before a window had drawn)
      }
      await nClean(S);
    }
    if (wantC('printscreen')) { try { await nPrintScreen(S, theme) } catch (e) { fail('C', 'c/printscreen', e.stack); await nClean(S); } }
    if (wantC('fullscreen')) { try { await nFullscreen(S, theme) } catch (e) { fail('C', 'c/fullscreen', e.stack); await nClean(S); } }
    if (wantC('lock')) { try { await nLock(S, theme) } catch (e) { fail('C', 'c/lock', e.stack); } }
    await nClose(S);
  }
  // save theme's per-theme metadata (small, no pictures raw)
  fs.writeFileSync(path.join(OUT, `theme-${W}x${H}-${theme}.json`), JSON.stringify(META, (k, v) => (typeof v === 'string' && v.length > 2000 ? v.slice(0, 2000) + '…' : v), 1));
}

(async () => {
  for (const theme of THEMES) await runTheme(theme);
  // final checks: no picture over 300 KB, no raw recordings left
  if (!process.env.COMP165_KEEPRAW) try { fs.rmSync(RAW, {recursive: true, force: true}) } catch (e) {}
  const pics = [];
  (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); const s = fs.statSync(p); if (s.isDirectory()) walk(p); else if (/\.(png|jpe?g|webp|bmp|gif)$/i.test(f)) pics.push({p, size: s.size}); } })(OUT);
  const big = pics.filter(x => x.size > 300000);
  for (const b of big) console.log('PICTURE OVER 300 KB:', b.p, b.size);
  if (big.length) RES.push({env: CURENV, group: 'artifact', name: 'artifacts/pictures-under-300-kb', status: 'FAIL', note: big.map(x => `${path.basename(x.p)} ${x.size}`).join(', ')});
  else RES.push({env: CURENV, group: 'artifact', name: 'artifacts/pictures-under-300-kb', status: 'PASS', note: `${pics.length} pictures`});
  const out = {env: {W, H, themes: THEMES, comp: COMP, fakeClock: FAKE}, cases: RES};
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(out, null, 1));
  const count = s => RES.filter(x => x.status === s).length;
  console.log(`\n== RESULT: ${count('PASS')} PASS, ${count('FAIL')} FAIL, ${count('WAITS')} WAITS ==`);
  const waits = RES.filter(x => x.status === 'WAITS');
  if (waits.length) { console.log('WAITS (' + WAIT_FOR_COMP + '):'); for (const w of waits) console.log('  [' + w.env + '] ' + w.name); }
  const stale = RES.filter(x => x.status === 'FAIL' && /passes now, take it off the list/.test(x.note));
  if (stale.length) console.log('FAIL (passes now, take it off the list): ' + stale.map(x => x.name).join(', '));
  process.exit(count('FAIL') ? 1 : 0);
})().catch(e => {
  console.log('FAIL (test error) ' + e.stack);
  try { fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify({cases: RES, error: e.stack}, null, 1)); } catch (x) {}
  try { if (N.S) N.S.NP.kill() } catch (x) {}
  try { if (C.br) C.br.close() } catch (x) {}
  process.exit(1);
});
