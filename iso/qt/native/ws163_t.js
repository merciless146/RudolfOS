// 1.6.3 (docs/plan-1.6.3.md Part 29, items 1, 3 and 4; "Rudolf OS on the native desktop should appear and function exactly as it does
// in Chromium mode"): the taskbar's workspace buttons used the same way on both engines, each step's outcome compared, and the buttons'
// pictures compared against Chromium's (the baseline): + twice (4, 5), workspace 5's menu, Close workspace there, priority on 2, 1 and 3
// (bright red), a fourth's menu (three have it: take it from one), the − (closes the highest-numbered), closing the workspace shown
// (back to the one shown before; its button faded and dashed), a click on it (open again), and the account's copy (bd163ws:ID) kept.
// Item 5 (1.6.3 Part 29): workspace 2 suspended from its menu (its button faded, s; its priority gone; the view stays on 1), its menu
// then (Restore workspace), and Restore (shown, priority not back); the faded button's picture against Chromium's.
// Run by same_t.sh with SAME_SCRIPT=ws163_t.js.   node ws163_t.js RUDOLF-NATIVE DIR OUT PORT DISPLAY
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT, LIMIT = +(process.env.SAME_LIMIT || 2), TOL = +(process.env.SAME_TOL || 32);
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw;
const ST = require('./same_state.js'), ACCT = ST.ACCT;
const wait = ms => new Promise(r => setTimeout(r, ms));
const xdo = a => cp.execSync('xdotool ' + a, {env: Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'})}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
fs.mkdirSync(OUT, {recursive: true});
const PINS = ['explorer', 'notepad', 'calc', 'settings'], OUTS = {std: {}, nat: {}}, BOX = {std: {}, nat: {}};
const STEPS = ['start', 'plus', 'plus2', 'menu5', 'close5', 'pri2', 'pri1', 'pri3', 'menu4', 'take1', 'minus', 'go2', 'go3', 'close3', 'open3', 'go1', 'susp2', 'menu2s', 'rest2'];
const PICS = ['pri3', 'take1', 'close3', 'susp2'];
async function run(e) {
  const O = {};
  for (const s of STEPS) {
    if (s == 'plus' || s == 'plus2') await e.click('+');
    else if (s == 'menu5') { O['menu5:rows'] = await e.rows('5'); }
    else if (s == 'close5') await e.row('5', 'Close workspace');
    else if (/^pri\d$/.test(s)) await e.row(s[3], 'Set workspace priority…');
    else if (s == 'menu4') { O['menu4:rows'] = await e.rows('4', 'Set workspace priority…') }
    else if (s == 'take1') await e.row('4', 'Set workspace priority…', 'Take priority from workspace 1');
    else if (s == 'minus') await e.click('-');
    else if (s == 'go2') await e.click('2');
    else if (s == 'go3') await e.click('3');
    else if (s == 'close3') await e.row('3', 'Close workspace');
    else if (s == 'open3') await e.click('3');
    else if (s == 'go1') await e.click('1');
    else if (s == 'susp2') await e.row('2', 'Suspend workspace');
    else if (s == 'menu2s') { O['menu2s:rows'] = await e.rows('2') }
    else if (s == 'rest2') await e.row('2', 'Restore workspace');
    await wait(/close|minus/.test(s) ? 2600 : s == 'susp2' ? 4800 : 900);   /* (susp2: its notification gone from over the menus first) */ O[s] = await e.report();
    if (PICS.includes(s)) await e.pic(s);
  }
  O.kept = await e.kept();
  return O;
}
// (restore: false: the apps from last time are not opened. The half before could save its Notepad once this half's state was written, and Chromium then had two: 49 to 57)
async function standard() {
  ST.state(D, {restore: false}, {['bd95pins:' + ACCT]: PINS});
  const br = await chromium.launch(); const ctx = await br.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'});
  await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + '/');
  await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(1000); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter');
  await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(3000);
  const at = l => p.evaluate(l => { const b = [...document.querySelectorAll('#wsw > button')].find(b => (b.classList.contains('wsminus') ? '-' : b.classList.contains('wsplus') ? '+' : b.textContent) == l); if (!b) return null; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, l);
  const menuRows = () => p.evaluate(() => [...document.querySelectorAll('.ctx .cmi')].map(r => (r.classList.contains('dis') ? '~' : '') + (r.getAttribute('aria-checked') == 'true' ? '✓' : '') + r.querySelector('span').textContent).join('|'));
  const pickRow = async l => { const q = await p.evaluate(l => { const e = [...document.querySelectorAll('.ctx .cmi')].find(x => x.querySelector('span').textContent == l); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + 40, r.top + r.height / 2] }, l); if (q) await p.mouse.click(q[0], q[1]); else await p.keyboard.press('Escape'); await wait(500) };
  const e = {
    click: async l => { const q = await at(l); if (q) await p.mouse.click(q[0], q[1]); await p.mouse.move(W / 2, H / 3); await wait(300) },
    rows: async (l, then) => { const q = await at(l); await p.mouse.click(q[0], q[1], {button: 'right'}); await wait(400); if (then) await pickRow(then); const r = await menuRows(); await p.keyboard.press('Escape'); await wait(300); return r },
    row: async (l, a, b) => { const q = await at(l); await p.mouse.click(q[0], q[1], {button: 'right'}); await wait(400); await pickRow(a); if (b) await pickRow(b); await p.mouse.move(W / 2, H / 3); await wait(300) },
    report: () => p.evaluate(() => 'wsb ' + [...document.querySelectorAll('#wsw > button')].filter(b => b.textContent != '▦').map(b => (b.classList.contains('wsplus') ? '+' : b.classList.contains('wsminus') ? '-' : b.textContent) + (b.disabled ? '!' : '') + (b.classList.contains('on') ? '*' : '') + (b.classList.contains('wsc') ? 'c' : '') + (b.classList.contains('wspri') ? 'p' : '') + (b.classList.contains('wss') ? 's' : '')).join(',') + ' · ws ' + WS),
    pic: async s => { const r = await p.evaluate(() => { const r = document.getElementById('wsw').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round) }); BOX.std[s] = r; await p.screenshot({path: path.join(OUT, 'ws163-' + s + '.std.png')}) },
    kept: () => p.evaluate(() => JSON.stringify(ld('bd163ws:' + uid(), {})))
  };
  OUTS.std = await run(e); await br.close();
}
let NP = null; const O_HOLD = {};
function nlines(k) { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhitr = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; return l.split(' ').slice(3).map(Number) };
const nhit = k => { const a = nhitr(k); return a ? [a[0] + a[2] / 2, a[1] + a[3] / 2] : null };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { if (await f()) return true; await wait(200) } return false }
async function native() {
  ST.state(D, {restore: false}, {['bd95pins:' + ACCT]: PINS}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {}
  fs.writeFileSync(path.join(D, 'wm-native'), '');   /* (as rudolfd on the native desktop: its pages' events are the shell's, so a page has no request always going: Notepad may rest) */
  const env = Object.assign({}, process.env, {DISPLAY: DSP, HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'});
  const lg = fs.openSync(path.join(OUT, 'native.log'), 'a'); NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return');
  await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(2500);
  const click = (q, b) => { if (q) xdo('mousemove ' + q.map(Math.round).join(' ') + ' click ' + (b || 1)) };
  const rows = () => { const ic = {}; nlines('cmicon').forEach(l => { const a = l.split(' '); ic[a[1]] = a[2] }); return nlines('cmitem').map((l, i) => { const b = l.split(' '); return (b[3] == '1' ? '~' : '') + (ic[i] == '✓' ? '✓' : '') + l.slice(l.indexOf('|') + 1) }).join('|') };
  const pickRow = async l => { await until(() => nlines('cmitem').length, 8000); await wait(200); const x = nlines('cmitem').find(y => y.endsWith('|' + l)); if (x) { const b = x.split(' '); xdo('mousemove ' + b[1] + ' ' + b[2] + ' click 1') } else xdo('key Escape'); await wait(700) };
  const e = {
    click: async l => { click(nhit('ws ' + l)); xdo('mousemove ' + W / 2 + ' ' + H / 3); await wait(500) },
    rows: async (l, then) => { click(nhit('ws ' + l), 3); if (then) await pickRow(then); await until(() => nlines('cmitem').length, 8000); await wait(300); const r = rows(); xdo('key Escape'); await wait(400); return r },
    row: async (l, a, b) => { click(nhit('ws ' + l), 3); await pickRow(a); if (b) await pickRow(b); xdo('mousemove ' + W / 2 + ' ' + H / 3); await wait(400) },
    report: async () => 'wsb ' + (nst('wsb') || '') + ' · ws ' + nst('ws'),
    pic: async s => { const hs = nlines('hit').filter(x => x.startsWith('hit ws ')).map(x => x.split(' ').slice(3).map(Number)); const x0 = Math.min(...hs.map(a => a[0])), y0 = Math.min(...hs.map(a => a[1])), x1 = Math.max(...hs.map(a => a[0] + a[2])), y1 = Math.max(...hs.map(a => a[1] + a[3]));
      BOX.nat[s] = [x0, y0, x1 - x0, y1 - y0]; cp.execSync('import -window root ' + path.join(OUT, 'ws163-' + s + '.nat.png'), {env: Object.assign({}, process.env, {DISPLAY: DSP})}) },
    kept: async () => { await wait(2500); try { const L = JSON.parse(fs.readFileSync(path.join(D, 'ls.json'), 'utf8')); const d = L.data || L; const v = d['bd163ws:' + ACCT]; return JSON.stringify(typeof v == 'string' ? JSON.parse(v) : v || {}) } catch (x) { return 'unread: ' + x.message } }
  };
  OUTS.nat = await run(e);
  // (item 5, the native shell's own part) a Linux window in workspace 2: suspending 2 sends rudolfd's apps/hold with it as I; Restore, apps/release
  // and Notepad there (a Rudolf window that can rest: it rests at once, its page closed, and wakes when the workspace is shown again)
  const XW = cp.spawn(path.join(D, 'xwin'), [], {env: Object.assign({}, process.env, {DISPLAY: DSP}), stdio: 'ignore'}); await wait(2500);
  click(nhit('pin notepad')); await until(() => nlines('rest').some(l => l.startsWith('rest notepad ')), 20000); await wait(4000);
  await e.click('1'); await e.row('2', 'Suspend workspace'); await until(() => nlines('rest').some(l => l.startsWith('rest notepad 1 ')), 15000); await wait(1000);
  O_HOLD.rest = nlines('rest').filter(l => l.startsWith('rest notepad')).join(';');
  let hb = ''; try { hb = fs.readFileSync(path.join(D, 'apps-hold'), 'utf8') } catch (x) {}
  O_HOLD.hold = hb; O_HOLD.wsb = nst('wsb'); await wait(2500); await e.row('2', 'Restore workspace'); await wait(1500);
  try { O_HOLD.after = fs.readFileSync(path.join(D, 'apps-hold'), 'utf8') } catch (x) {} O_HOLD.wsb2 = nst('wsb') + ' · ws ' + nst('ws'); XW.kill();
  await until(() => nlines('rest').some(l => l.startsWith('rest notepad 0 ')), 15000); O_HOLD.rest2 = nlines('rest').filter(l => l.startsWith('rest notepad')).join(';');
  NP.kill();
}
// ---- 1.6.3 Part 29, items 6 and 7 on Native (step 1c): the preview and dragging, done on both engines and compared, Chromium the baseline.
// For each taskbar position (bottom, top, left, right) workspace 2's preview from hovering its button: its box against Chromium's (2 px),
// centred on the button, beside the taskbar, and its picture against Chromium's (the 2 % limit). At the bottom, with Notepad open in
// workspace 1: workspace 1's preview (its window's real picture) and its tooltip's memory; workspace 2's ("No windows"); a click in it
// (workspace 2 shown); a right-click in workspace 3's (its button's menu); Notepad dragged by its title bar onto workspace 2's button
// and Esc (nothing moves); dragged again and let go inside the preview (centred there, workspace 1 still shown); Calc minimised, its
// taskbar button dragged onto workspace 3's button (still minimised there); a desktop icon dragged onto workspace 2's button (shown
// only there, at the next free place); workspace 3 suspended: its preview (darkened, with ⏸) and its tooltip; workspace 2 with priority
// (its preview's border); workspace 3 closed (no preview).
const PSIDES = (process.env.WS163_SIDES || 'bottom,top,left,right').split(',');
const PREV = {std: {}, nat: {}}, PBOX = {std: {}, nat: {}};
async function prevRun(e, side) {
  const O = {}, K = side + ':';
  if (side == 'bottom') {
    await e.open('notepad'); await e.home();
    await e.hover(1); O[K + 'p1'] = await e.prev(); await e.pic('p1', O[K + 'p1']); await wait(1800); O[K + 'mem1'] = (await e.prev() || {}).mem;
  }
  await e.hover(2); O[K + 'p2'] = await e.prev(); await e.pic(side + '-p2', O[K + 'p2']); O[K + 'b2'] = await e.btn(2); O[K + 'bar'] = await e.bar();
  O[K + 'mem2'] = (O[K + 'p2'] || {}).mem;
  if (side != 'bottom') return O;
  await e.clickPrev(); await wait(900); O.clickprev = await e.report(); await e.home(); await e.wsClick(1); await wait(900);
  await e.hover(3); O.rclick = await e.rclickPrev(); await wait(500); O.afterR = await e.report();
  // Notepad dragged onto workspace 2's button, Esc
  O.before = await e.report();
  await e.dragWin('notepad', 2, 'esc'); await wait(900); O.esc = await e.report();
  await e.dragWin('notepad', 2, 'prev'); await wait(1200); O.dragwin = await e.report();
  await e.open('calc'); await e.minimise('calc'); await wait(900); await e.dragMin('calc', 3); await wait(1200); O.dragmin = await e.report();
  O.nr = await e.rows0(); O.icon = await e.dragIcon(2); await wait(1200); O.dragicon = await e.report(); O.icons1 = await e.icons();
  await e.wsClick(2); await wait(1200); O.icons2 = await e.icons(); await e.wsClick(1); await wait(3600);   // ("Workspace 1"'s pop-up gone from over the menu first)
  await e.suspend(3); await wait(4800); await e.hover(3); O.p3s = await e.prev(); await e.pic('p3s', O.p3s); O.mem3s = (O.p3s || {}).mem; await e.home();
  // (1.6.5 Part 24, item 2: priority, a border in the button's colour; a closed workspace, no preview)
  await e.suspend(2, 'Set workspace priority'); await wait(3600); await e.hover(2); O.p2pri = await e.prev(); await e.pic('p2pri', O.p2pri); await e.home();
  await e.suspend(3, 'Close workspace'); await wait(3600); await e.hover(3); O.p3c = (await e.prev()) ? 'a preview' : 'none'; await e.home();
  O.kept = await e.keptIc();
  return O;
}
async function prevStd(side) {
  ST.state(D, {tb: side, restore: false}, {['bd95pins:' + ACCT]: PINS});
  const br = await chromium.launch(); const ctx = await br.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'});
  await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + '/');
  await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(1000); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter');
  await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(3000);
  const ctr = r => r && [r[0] + r[2] / 2, r[1] + r[3] / 2];
  const btn = n => p.evaluate(n => { const b = document.querySelector('#wsw > button[data-ws="' + n + '"]'); if (!b) return null; const r = b.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round) }, n);
  const winOfApp = k => p.evaluate(k => { const W = wins.find(o => o.app == k); if (!W) return null; const t = W.el.querySelector('.tb').getBoundingClientRect(); const d = document.getElementById('desk').getBoundingClientRect(), r = W.el.getBoundingClientRect();
    return {tb: [t.left + 120, t.top + t.height / 2], x: Math.round(r.left - d.left), y: Math.round(r.top - d.top), ws: W.ws, min: !!W.min} }, k);
  const e = {
    open: async k => { await p.evaluate(k => launch(k), k); await wait(1500) },
    home: async () => { await p.mouse.move(W / 2, H / 3); await wait(700) },
    hover: async n => { const q = ctr(await btn(n)); await p.mouse.move(q[0] - 3, q[1]); await p.mouse.move(q[0], q[1]); await wait(800) },
    btn, bar: () => p.evaluate(() => { const r = document.getElementById('bar').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round) }),
    prev: () => p.evaluate(() => { const el = document.querySelector('.wsprev'); if (!el || typeof WSP == 'undefined' || !WSP) return null; const r = el.getBoundingClientRect(); return {n: WSP.n, r: [r.left, r.top, r.width, r.height].map(Math.round), mem: el.dataset.mem || el.title || ''} }),
    pic: async (s, pv) => { if (!pv) return; PBOX.std[s] = pv.r; await p.screenshot({path: path.join(OUT, 'ws163p-' + s + '.std.png')}) },
    clickPrev: async () => { const v = await e.prev(); if (v) await p.mouse.click(v.r[0] + v.r[2] / 2, v.r[1] + v.r[3] / 2) },
    rclickPrev: async () => { const v = await e.prev(); if (!v) return 'no preview'; await p.mouse.click(v.r[0] + v.r[2] / 2, v.r[1] + v.r[3] / 2, {button: 'right'}); await wait(500);
      const r = await p.evaluate(() => [...document.querySelectorAll('.ctx .cmi')].filter(r => r.offsetParent).map(r => (r.classList.contains('dis') ? '~' : '') + r.querySelector('span').textContent).join('|')); await p.keyboard.press('Escape'); await wait(300); return r },
    wsClick: async n => { const q = ctr(await btn(n)); await p.mouse.click(q[0], q[1]); await p.mouse.move(W / 2, H / 3) },
    report: () => p.evaluate(() => 'ws ' + WS + ' · prev ' + (document.querySelector('.wsprev') ? 'up' : '-') + ' · ' + wins.filter(o => ['notepad', 'calc'].includes(o.app)).sort((a, b) => a.app < b.app ? -1 : 1).map(o => o.app + ':' + o.ws + (o.min ? 'm' : '') + '@' + Math.round(parseFloat(o.el.style.left) || 0) + ',' + Math.round(parseFloat(o.el.style.top) || 0)).join(' ')
      + ' · last ' + ([...document.querySelectorAll('#tasks > button')].map(b => (wins.find(o => o.tb === b) || {})).filter(o => o.ws == 3).map(o => o.app).pop() || '-')),
    dragWin: async (k, n, how) => { const w = await winOfApp(k), b = ctr(await btn(n)); await p.mouse.move(w.tb[0], w.tb[1]); await p.mouse.down(); await p.mouse.move(w.tb[0] + 30, w.tb[1] + 30, {steps: 5});
      await p.mouse.move(b[0], b[1], {steps: 12}); await wait(900); const pv = await e.prev(); PREV.std['drag:' + how] = pv ? pv.n : 0;
      if (how == 'esc') { await p.keyboard.press('Escape'); await wait(300); await p.mouse.up() }
      else { await p.mouse.move(pv.r[0] + pv.r[2] / 2, pv.r[1] + pv.r[3] / 2); await wait(100); await p.mouse.up() } await e.home() },   /* (straight in: the page's preview goes 400 ms after the pointer is outside it and its button, judged by :hover, which a dragged window's captured pointer never gives it) */
    minimise: async k => { const q = await p.evaluate(k => { const W = wins.find(o => o.app == k); const r = W.tb.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, k); await p.mouse.click(q[0], q[1]); await wait(600) },
    dragMin: async (k, n) => { const q = await p.evaluate(k => { const W = wins.find(o => o.app == k); const r = W.tb.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, k), b = ctr(await btn(n));
      await p.mouse.move(q[0], q[1]); await p.mouse.down(); await p.mouse.move(q[0] + 20, q[1] - 5, {steps: 4}); await p.mouse.move(b[0], b[1], {steps: 12}); await wait(900); PREV.std['drag:min'] = ((await e.prev()) || {}).n || 0; await p.mouse.up(); await e.home() },
    dragIcon: async n => { const ic = await p.evaluate(() => { const d = [...document.querySelectorAll('#desk > .ic')].filter(x => x.offsetParent && !x.classList.contains('tr')).sort((a, b) => a.offsetLeft - b.offsetLeft || a.offsetTop - b.offsetTop)[0]; const r = d.getBoundingClientRect(); return {n: d.dataset.n, q: [r.left + r.width / 2, r.top + 20]} }), b = ctr(await btn(n));
      await p.mouse.move(ic.q[0], ic.q[1]); await p.mouse.down(); await p.mouse.move(ic.q[0] + 30, ic.q[1] + 30, {steps: 5}); await p.mouse.move(b[0], b[1], {steps: 14}); await wait(900); PREV.std['drag:icon'] = ((await e.prev()) || {}).n || 0; await p.mouse.up(); await e.home(); return ic.n },
    rows0: () => p.evaluate(() => gridInfo().nr),
    icons: () => p.evaluate(() => [...document.querySelectorAll('#desk > .ic')].filter(x => x.offsetParent && !x.classList.contains('wsoff')).map(x => x.dataset.n + '@' + (cells[x.dataset.n] || []).join(',')).sort().join('|')),
    suspend: async (n, what = 'Suspend workspace') => { const q = ctr(await btn(n)); await p.mouse.click(q[0], q[1], {button: 'right'}); await wait(400);
      const it = await p.evaluate(what => { const x = [...document.querySelectorAll('.ctx .cmi')].filter(r => r.offsetParent).reverse().find(r => r.querySelector('span').textContent.startsWith(what)); if (!x) return null; const r = x.getBoundingClientRect(); return [r.left + 40, r.top + r.height / 2] }, what); if (it) await p.mouse.click(it[0], it[1]); else await p.keyboard.press('Escape'); await e.home() },
    keptIc: () => p.evaluate(() => JSON.stringify(ld('bd163wsic:' + uid(), {})))
  };
  const O = await prevRun(e, side); await br.close(); return O;
}
async function prevNat(side) {
  ST.state(D, {tb: side, restore: false}, {['bd95pins:' + ACCT]: PINS}); try { fs.unlinkSync(path.join(D, 'session')) } catch (x) {}
  fs.writeFileSync(path.join(D, 'wm-native'), '');
  const env = Object.assign({}, process.env, {DISPLAY: DSP, HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'});
  const lg = fs.openSync(path.join(OUT, 'native.log'), 'a'); NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return');
  await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(2500);
  const ctr = r => r && [r[0] + r[2] / 2, r[1] + r[3] / 2], mv = q => xdo('mousemove ' + q.map(Math.round).join(' '));
  const clients = () => nlines('client').filter(l => !/ app=- /.test(l) && !/ app=do-/.test(l)).map(l => { const a = l.split(' '); const ws = (nlines('clientws').find(x => x.split(' ')[1] == a[1]) || '').split(' ');
    return {w: a[1], app: (l.match(/ app=(\S+)/) || [])[1], x: +a[3], y: +a[4], min: +(l.match(/min=(\d)/) || [])[1], ws: +ws[2], off: +ws[3]} });
  const dorg = () => side == 'left' ? (e.barR()[2] + 4) : 0, dtop = () => side == 'top' ? e.barR()[3] : 0;
  const prevL = () => { const v = nst('wsprev'); if (!v || v == '-') return null; const m = v.match(/^(\d+) (\d+) (-?\d+) (-?\d+) (\d+) (\d+)\|(.*)$/); return m ? {n: +m[1], r: [+m[3], +m[4], +m[5], +m[6]], mem: m[7]} : null };
  const e = {
    barR: () => { const hs = nlines('hit').map(x => x.split(' ').slice(3).map(Number)); const x0 = Math.min(...hs.map(a => a[0])), y0 = Math.min(...hs.map(a => a[1])), x1 = Math.max(...hs.map(a => a[0] + a[2])), y1 = Math.max(...hs.map(a => a[1] + a[3]));
      return side == 'left' ? [0, 0, x1 + 3, H] : side == 'right' ? [x0 - 3, 0, W - x0 + 3, H] : side == 'top' ? [0, 0, W, 46] : [0, H - 46, W, 46] },
    open: async k => { const n0 = clients().length; mv(nhit('pin ' + k)); xdo('click 1'); await until(() => clients().length > n0, 30000); await wait(2500) },
    home: async () => { mv([W / 2, H / 3]); await wait(700) },
    hover: async n => { const q = nhit('ws ' + n); mv([q[0] - 3, q[1]]); await wait(60); mv(q); await wait(800) },
    btn: async n => nhitr('ws ' + n), bar: async () => e.barR(),
    prev: async () => prevL(),
    pic: async (s, pv) => { if (!pv) return; PBOX.nat[s] = pv.r; cp.execSync('import -window root ' + path.join(OUT, 'ws163p-' + s + '.nat.png'), {env: Object.assign({}, process.env, {DISPLAY: DSP})}) },
    clickPrev: async () => { const v = prevL(); if (v) { mv(ctr(v.r)); await wait(150); xdo('click 1') } },
    rclickPrev: async () => { const v = prevL(); if (!v) return 'no preview'; mv(ctr(v.r)); await wait(150); xdo('click 3'); await until(() => nlines('cmitem').length, 8000); await wait(300);
      const r = nlines('cmitem').map(l => { const b = l.split(' '); return (b[3] == '1' ? '~' : '') + l.slice(l.indexOf('|') + 1) }).join('|'); xdo('key Escape'); await wait(400); return r },
    wsClick: async n => { mv(nhit('ws ' + n)); xdo('click 1'); mv([W / 2, H / 3]) },
    report: async () => { const C = clients().filter(c => ['notepad', 'calc'].includes(c.app)).sort((a, b) => a.app < b.app ? -1 : 1); const l3 = clients().filter(c => c.ws == 3).map(c => c.app).pop();
      return 'ws ' + nst('ws') + ' · prev ' + (prevL() ? 'up' : '-') + ' · ' + C.map(c => c.app + ':' + c.ws + (c.min ? 'm' : '') + '@' + (c.x - dorg()) + ',' + (c.y - dtop())).join(' ') + ' · last ' + (l3 || '-') },
    dragWin: async (k, n, how) => { const c = clients().find(x => x.app == k); const t = [c.x + 120, c.y + 17], b = nhit('ws ' + n);
      mv(t); await wait(150); xdo('mousedown 1'); await wait(100); for (let i = 1; i <= 4; i++) { mv([t[0] + i * 8, t[1] + i * 8]); await wait(40) }
      for (let i = 1; i <= 12; i++) { mv([t[0] + 32 + (b[0] - t[0] - 32) * i / 12, t[1] + 32 + (b[1] - t[1] - 32) * i / 12]); await wait(40) } await wait(900);
      const pv = prevL(); PREV.nat['drag:' + how] = pv ? pv.n : 0;
      if (how == 'esc') { xdo('key Escape'); await wait(300); xdo('mouseup 1') }
      else if (pv) { mv(ctr(pv.r)); await wait(100); xdo('mouseup 1') } else xdo('mouseup 1');
      await e.home() },
    minimise: async k => { const c = clients().find(x => x.app == k); mv(nhit('win ' + c.w)); xdo('click 1'); await wait(600) },
    dragMin: async (k, n) => { const c = clients().find(x => x.app == k); const q = nhit('win ' + c.w), b = nhit('ws ' + n);
      mv(q); await wait(150); xdo('mousedown 1'); await wait(100); for (let i = 1; i <= 4; i++) { mv([q[0] + i * 5, q[1] - i]); await wait(40) }
      for (let i = 1; i <= 12; i++) { mv([q[0] + 20 + (b[0] - q[0] - 20) * i / 12, q[1] - 4 + (b[1] - q[1] + 4) * i / 12]); await wait(40) } await wait(900); PREV.nat['drag:min'] = (prevL() || {}).n || 0; xdo('mouseup 1'); await e.home() },
    dragIcon: async n => { const L = nlines('dicon').map(l => { const a = l.split(' '); return {c: +a[1], r: +a[2], x: +a[3], y: +a[4], w: +a[5], n: l.slice(l.indexOf('|') + 1).split('|')[1], kind: l.split('|')[1]} }).filter(d => d.kind != 'trash').sort((a, b) => a.x - b.x || a.y - b.y);
      const d = L[0], q = [d.x + d.w / 2, d.y + 20], b = nhit('ws ' + n);
      mv(q); await wait(150); xdo('mousedown 1'); await wait(100); for (let i = 1; i <= 5; i++) { mv([q[0] + i * 6, q[1] + i * 6]); await wait(40) }
      for (let i = 1; i <= 14; i++) { mv([q[0] + 30 + (b[0] - q[0] - 30) * i / 14, q[1] + 30 + (b[1] - q[1] - 30) * i / 14]); await wait(40) } await wait(900); PREV.nat['drag:icon'] = (prevL() || {}).n || 0; xdo('mouseup 1'); await e.home();
      const di = (nlines('diws')[0] || '').split(' '); return di.slice(2).join(' ') || d.n },
    rows0: async () => 0,
    icons: async () => nlines('dicell').map(l => { const a = l.split(' '); return a.slice(3).join(' ') + '@' + a[1] + ',' + a[2] }).sort().join('|'),
    suspend: async (n, what = 'Suspend workspace') => { mv(nhit('ws ' + n)); xdo('click 3'); await until(() => nlines('cmitem').length, 8000); await wait(300); const l = nlines('cmitem').find(x => x.includes('|' + what)); if (l) { const b = l.split(' '); xdo('mousemove ' + b[1] + ' ' + b[2] + ' click 1') } else xdo('key Escape'); await e.home() },
    keptIc: async () => { await wait(1500); try { const L = JSON.parse(fs.readFileSync(path.join(D, 'ls.json'), 'utf8')); const d = L.data || L; const v = d['bd163wsic:' + ACCT]; return JSON.stringify(typeof v == 'string' ? JSON.parse(v) : v || {}) } catch (x) { return 'unread: ' + x.message } }
  };
  try { return await prevRun(e, side) } finally { NP.kill(); await wait(1500) }
}
async function prevAll() {
  for (const s of PSIDES) { try { PREV.std[s] = await prevStd(s) } catch (x) { ok('Chromium mode: the preview with the taskbar at the ' + s, 0, x.stack) }
    try { PREV.nat[s] = await prevNat(s) } catch (x) { ok('Native: the preview with the taskbar at the ' + s, 0, x.stack); if (NP) NP.kill() } }
}
function prevCheck(i) {
  const near = (a, b, t) => a && b && a.every((v, k) => Math.abs(v - b[k]) <= (t || 2));
  for (const s of PSIDES) { const A = PREV.std[s] || {}, B = PREV.nat[s] || {}, K = s + ':';
    const pa = A[K + 'p2'], pb = B[K + 'p2'], ba = A[K + 'b2'], bb = B[K + 'b2'], bar = A[K + 'bar'];
    ok((i++) + '. ' + s + ': hovering workspace 2 shows its preview where Chromium does (' + JSON.stringify(pa && pa.r) + ')', pa && pb && pa.n == 2 && pb.n == 2 && near(pa.r, pb.r), {std: pa, nat: pb});
    // (beside the taskbar, 6 px off, centred on the button: both engines)
    const placed = (p, b, br) => { if (!p || !b || !br) return false; const [x, y, w, h] = p.r, cxb = b[0] + b[2] / 2, cyb = b[1] + b[3] / 2;
      if (s == 'bottom') return Math.abs(x + w / 2 - cxb) <= 1 && y + h + 6 == br[1]; if (s == 'top') return Math.abs(x + w / 2 - cxb) <= 1 && y == br[1] + br[3] + 6;
      if (s == 'left') return Math.abs(y + h / 2 - cyb) <= 1 && x == br[0] + br[2] + 6; return Math.abs(y + h / 2 - cyb) <= 1 && x + w + 6 == br[0] };
    ok((i++) + '. ' + s + ': the preview 6 px from the taskbar and centred on its button, on both engines', placed(pa, ba, bar) && placed(pb, bb, B[K + 'bar']), {pa, ba, bar, pb, bb, nbar: B[K + 'bar']});
    ok((i++) + '. ' + s + ": workspace 2's tooltip: " + A[K + 'mem2'], A[K + 'mem2'] == 'Workspace 2 · no windows' && B[K + 'mem2'] == A[K + 'mem2'], {std: A[K + 'mem2'], nat: B[K + 'mem2']});
    i = prevPic(i, s + '-p2', s + ": workspace 2's preview drawn as on Chromium") }
  const A = PREV.std.bottom || {}, B = PREV.nat.bottom || {};
  if (!PSIDES.includes('bottom')) return i;
  i = prevPic(i, 'p1', "workspace 1's preview (Notepad's window, its real picture) drawn as on Chromium");
  const mm = t => { const m = /^Workspace 1 · ([\d.]+) (KB|MB)$/.exec(t || ''); return m ? +m[1] * (m[2] == 'MB' ? 1024 : 1) : null };
  const m1a = A['bottom:mem1'], m1b = B['bottom:mem1'];
  ok((i++) + ". workspace 1's tooltip says its windows' memory (" + m1a + ' / ' + m1b + ')', mm(m1a) && mm(m1b) && Math.abs(mm(m1a) - mm(m1b)) <= .75 * Math.max(mm(m1a), mm(m1b)), {std: m1a, nat: m1b});
  for (const s of ['clickprev', 'rclick', 'afterR', 'before', 'esc', 'dragwin', 'dragmin', 'dragicon'])   // (the windows' places within 2 px)
    ok((i++) + '. ' + s + ': ' + A[s], A[s] !== undefined && (A[s] == B[s] || (/drag|esc|before/.test(s) && posNear(A[s], B[s]))), {std: A[s], nat: B[s]});
  ok((i++) + '. a click in workspace 2\'s preview shows it there', /^ws 2 · prev -/.test(B.clickprev || ''), B.clickprev);
  ok((i++) + ". a right-click in workspace 3's preview gives its button's menu", /^Set workspace priority…\|Set workspace to…\|Suspend workspace\|Close workspace$/.test(B.rclick || ''), B.rclick);
  ok((i++) + '. Esc while dragging Notepad: nothing moved', B.esc == B.before && /notepad:1@/.test(B.esc || '') && PREV.nat['drag:esc'] == 2, {esc: B.esc, before: B.before, prev: PREV.nat['drag:esc']});
  ok((i++) + '. Notepad let go inside workspace 2\'s preview: there, centred; workspace 1 still shown', /^ws 1 .* notepad:2@/.test(B.dragwin || '') && PREV.nat['drag:prev'] == 2, {nat: B.dragwin, prev: PREV.nat['drag:prev']});
  ok((i++) + ". Calc's taskbar button (minimised) let go on workspace 3's button: still minimised there, its button last; workspace 1 shown", /^ws 1 · .*calc:3m@.* · last calc$/.test(B.dragmin || '') && PREV.nat['drag:min'] == 3, {nat: B.dragmin, prev: PREV.nat['drag:min']});
  /* (the next free place among workspace 2's icons and those in every one, the columns top to bottom, as the plan's item 7 says: the
     page's own drop leaves the icon without a place of its own (ws163.js wsDrop lays the icons through the wrapped layIcons, which
     leaves out an icon of a workspace not shown), so the place is checked against the rule, the rest against Chromium's) */
  const used = new Set((A.icons1 || '').split('|').map(x => x.slice(x.lastIndexOf('@') + 1))); let want = '';
  for (let c = 0; !want && c < 30; c++) for (let r = 0; !want && r < (A.nr || 1); r++) if (!used.has(c + ',' + r)) want = c + ',' + r;
  ok((i++) + '. the icon ' + A.icon + ' let go on workspace 2\'s button: shown only there, at the next free place (' + want + ')', A.icon == B.icon && A.icons1 == B.icons1 && !(B.icons1 || '').includes(A.icon + '@')
    && (A.icons2 || '').replace(A.icon + '@', A.icon + '@' + want) == B.icons2 && PREV.nat['drag:icon'] == 2, {std: [A.icon, A.icons1, A.icons2], nat: [B.icon, B.icons1, B.icons2], want, prev: PREV.nat['drag:icon']});
  ok((i++) + '. the icons\' workspaces kept for the account (bd163wsic): ' + A.kept, A.kept == B.kept && A.kept != '{}', {std: A.kept, nat: B.kept});
  ok((i++) + ". suspended workspace 3's tooltip: " + A.mem3s, /^Workspace 3 · suspended/.test(A.mem3s || '') && /^Workspace 3 · suspended/.test(B.mem3s || ''), {std: A.mem3s, nat: B.mem3s});
  i = prevPic(i, 'p3s', "suspended workspace 3's preview (darkened, with ⏸) drawn as on Chromium");
  i = prevPic(i, 'p2pri', "priority workspace 2's preview (a red border) drawn as on Chromium");
  ok((i++) + '. a closed workspace\'s button shows no preview', A.p3c == 'none' && B.p3c == 'none', {std: A.p3c, nat: B.p3c});
  return i;
}
// (a window's place: within 2 px on both engines)
function posNear(a, b) { if (!a || !b) return false; const re = /(\w+):(\d+m?)@(-?\d+),(-?\d+)/g, A = [...a.matchAll(re)], B = [...b.matchAll(re)];
  if (a.replace(re, '') != b.replace(re, '') || A.length != B.length) return false; return A.every((m, k) => m[1] == B[k][1] && m[2] == B[k][2] && Math.abs(m[3] - B[k][3]) <= 2 && Math.abs(m[4] - B[k][4]) <= 2) }
function prevPic(i, s, what) {
  const a = PBOX.std[s], b = PBOX.nat[s]; if (!a || !b) { ok((i++) + '. ' + what, 0, {a, b}); return i }
  let r = null; try { r = JSON.parse(cp.execSync(['python3', path.join(__dirname, 'pxdiff.py'), path.join(OUT, 'ws163p-' + s + '.std.png'), path.join(OUT, 'ws163p-' + s + '.nat.png'), a.join(','), b.join(','), TOL, path.join(OUT, 'ws163p-' + s + '-cmp'), 1].join(' '), {env: Object.assign({}, process.env, {PXDIFF_AA: '1'})}).toString()) } catch (x) { r = {err: String(x.message).slice(0, 200)} }
  ok((i++) + '. ' + what + ' (' + (r && r.pct) + ' % differ, at most ' + LIMIT + ')', r && r.pct <= LIMIT, {r, a, b}); return i;
}
(async () => {
  const ONLY = process.env.WS163_ONLY || '';   // ("prev": the preview's and the drags' part alone, while working on it)
  if (ONLY == 'prev') { await prevAll(); fs.writeFileSync(path.join(OUT, 'ws163p.json'), JSON.stringify({PREV, PBOX}, null, 1)); prevCheck(1); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1) }
  try { await standard() } catch (e) { ok('Chromium mode did the steps', 0, e.stack) }
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  await prevAll();
  fs.writeFileSync(path.join(OUT, 'ws163.json'), JSON.stringify({OUTS, BOX, PREV, PBOX}, null, 1));
  let i = 1; for (const s of STEPS.concat(['menu5:rows', 'menu4:rows', 'menu2s:rows', 'kept'])) ok((i++) + '. ' + s + ': ' + OUTS.std[s], OUTS.std[s] !== undefined && OUTS.std[s] == OUTS.nat[s], {std: OUTS.std[s], nat: OUTS.nat[s]});
  // the buttons' pictures against Chromium's (the baseline): the row from the − or 1 to ▦
  for (const s of PICS) { const a = BOX.std[s], b = BOX.nat[s]; if (!a || !b) { ok((i++) + '. ' + s + ': the buttons drawn as on Chromium', 0, {a, b}); continue }
    // (the native row's hits end at ▦; the page's #wsw has its 4 px margins outside its box: both cut from the first button)
    /* (1.6.3, the pre-beta sweep 2026-12-05: like every other picture comparison of an engine against Chromium in this
       repository -- ui_t.js, taskmgr_t.js, settings_t.js -- the buttons are compared with pxdiff.py's anti-aliasing rule: a
       differing pixel that is an anti-aliased one in either picture (a glyph's or a rounded corner's edge) does not count.
       Without it the digits' and the buttons' 1 px edges counted as faults: pri3 2.576 %, take1 2.788 %, close3 2.397 % on
       GitHub's runner, 1.152 %, 1.364 % and 1.116 % with it, at the same 2 % limit and the same one-pixel shift.) */
    let r = null; try { r = JSON.parse(cp.execSync(['python3', path.join(__dirname, 'pxdiff.py'), path.join(OUT, 'ws163-' + s + '.std.png'), path.join(OUT, 'ws163-' + s + '.nat.png'), a.join(','), b.join(','), TOL, path.join(OUT, 'ws163-' + s + '-cmp'), 1].join(' '), {env: Object.assign({}, process.env, {PXDIFF_AA: '1'})}).toString()) } catch (x) { r = {err: String(x.message).slice(0, 200)} }
    ok((i++) + '. ' + s + ': the buttons drawn as on Chromium (' + (r && r.pct) + ' % differ, at most ' + LIMIT + ')', r && r.pct <= LIMIT, {r, a, b}) }
  ok((i++) + ". the shell's apps/hold for workspace 2 with its Linux window as I (class TestGame, instance testgame), the button faded", /^apps\/hold\?ws=2\n(.*\n)*I\t[0-9a-f]+\tTestGame\ttestgame\n/m.test(O_HOLD.hold || '') && /2s/.test(O_HOLD.wsb || ''), O_HOLD);
  ok((i++) + '. Restore: apps/release for workspace 2, and it is shown', /apps\/release\?ws=2/.test(O_HOLD.after || '') && /^1,2\*,/.test(O_HOLD.wsb2 || ''), O_HOLD);
  ok((i++) + '. Notepad in the suspended workspace rests at once (its page closed); it wakes when the workspace is shown again', /^rest notepad 1 /.test(O_HOLD.rest || '') && /^rest notepad 0 /.test(O_HOLD.rest2 || ''), O_HOLD);
  // rudolfd gives the native shell the account's copy and the colour, as its stand-in here does (rudolfd-desktop.inc, same_rd.py)
  const rdi = fs.readFileSync(path.join(__dirname, '../../sys/rudolfd-desktop.inc'), 'utf8'), srd = fs.readFileSync(path.join(__dirname, 'same_rd.py'), 'utf8');
  ok((i++) + '. rudolfd\'s desktop/settings gives "ws" (bd163ws:ID) and "wspri", as its stand-in does', /"bd163ws:%s"/.test(rdi) && /"tbpcol", "wspri"(, "[a-z]+")*, NULL/.test(rdi) && /'ws': \(sget\(data, 'bd163ws:' \+ sid\)/.test(srd) && /"tbpcol", "wspri"(, "[a-z]+")*\]/.test(srd));
  i = prevCheck(i);   // (1.6.3 Part 29 step 1c: the preview and dragging)
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
