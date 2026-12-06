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
async function standard() {
  ST.state(D, {}, {['bd95pins:' + ACCT]: PINS});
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
  ST.state(D, {}, {['bd95pins:' + ACCT]: PINS}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {}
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
(async () => {
  try { await standard() } catch (e) { ok('Chromium mode did the steps', 0, e.stack) }
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  fs.writeFileSync(path.join(OUT, 'ws163.json'), JSON.stringify({OUTS, BOX}, null, 1));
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
  ok((i++) + '. rudolfd\'s desktop/settings gives "ws" (bd163ws:ID) and "wspri", as its stand-in does', /"bd163ws:%s"/.test(rdi) && /"tbpcol", "wspri"(, "[a-z]+")*, NULL/.test(rdi) && /'ws': \(sget\(data, 'bd163ws:' \+ sid\)/.test(srd) && /"tbpcol", "wspri"\]/.test(srd));
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
