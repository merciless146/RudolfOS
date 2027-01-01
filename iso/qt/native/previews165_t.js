// 1.6.5 (docs/plan-1.6.5.md Part 24, item 1): every workspace's preview at once (Super+Shift+W), used the same way on Chromium mode and on Native,
// each step's outcome compared, and the pictures against Chromium's (the baseline, at most 2 % of a preview's points): the taskbar on all four sides,
// 100, 125 and 150 %, light and dark. Then what is Native's own: the keyboard and Escape, what lies over them, the lock screen, a full-screen window, what
// they cost. With PREVIEWS_COMP=1 (a rudolf-native built with -DCOMP_CORE=2) the same with the compositor on.
// Run by same_t.sh: SAME_SCRIPT=previews165_t.js SAME_PORT=8658 SAME_DSP=:88 sh same_t.sh OUT "" RUDOLF-NATIVE [PREVIEWS_ONLY=pics,steps,own]
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const MON = !!process.env.MON_SCRIPT, W = MON ? 3200 : 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT, LIMIT = +(process.env.SAME_LIMIT || 2), TOL = +(process.env.SAME_TOL || 32), COMP = !!process.env.PREVIEWS_COMP;
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw, ST = require('./same_state.js'), ACCT = ST.ACCT;
const PARTS = (process.env.PREVIEWS_ONLY || (MON ? 'mon' : 'pics,steps,own')).split(','), PINS = ['explorer', 'notepad', 'calc', 'settings'];
const XENV = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'});
const wait = ms => new Promise(r => setTimeout(r, ms)), xdo = a => cp.execSync('xdotool ' + a, {env: XENV}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + R.length + '. ' + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true});
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { if (await f()) return true; await wait(50) } return false }
const setup = (side, scale, dm, ws, kb) => ST.state(D, Object.assign({tb: side, scale, dm, restore: false}, COMP ? {compos: true} : {}), {['bd95pins:' + ACCT]: PINS, ['bd163ws:' + ACCT]: ws || {n: 6, closed: [], pri: []}, ...(kb ? {['bd95kb:' + ACCT]: kb} : {})});

// ---- Chromium mode
let BR = null;
async function std(side, scale, dm, ws) {
  setup(side, scale, dm, ws); if (!BR) BR = await chromium.launch(); const ctx = await BR.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(800); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
  const q = (f, a) => p.evaluate(f, a), K = {Return: 'Enter', Left: 'ArrowLeft', Right: 'ArrowRight', Up: 'ArrowUp', Down: 'ArrowDown', Menu: 'ContextMenu'};
  const btn = n => q(n => { const r = document.querySelector('#wsw > button[data-ws="' + n + '"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, n);
  return {p, end: () => ctx.close(), btn, open: async k => { await q(k => launch(k), k); await wait(1500) }, go: async n => { const b = await btn(n); await p.mouse.click(b[0], b[1]); await p.mouse.move(W / 2, H / 3); await wait(1800) },
    move: (x, y) => p.mouse.move(x, y), click: (x, y, b) => p.mouse.click(x, y, b == 3 ? {button: 'right'} : {}), mdown: () => p.mouse.down(), mup: () => p.mouse.up(),
    down: async () => { for (const k of ['Meta', 'Shift', 'W']) await p.keyboard.down(k) }, up: async () => { for (const k of ['W', 'Shift', 'Meta']) await p.keyboard.up(k) }, key: k => p.keyboard.press(K[k] || k),
    all: () => q(() => [...document.querySelectorAll('.wsall .wsprev')].map(e => { const r = e.getBoundingClientRect(); return {n: +e.querySelector('.wspvb').textContent, r: [r.left, r.top, r.width, r.height], on: e.classList.contains('on'), foc: e === document.activeElement, hi: e.classList.contains('hi'), lab: e.getAttribute('aria-label'), mem: e.dataset.mem || ''} })),
    ws: () => q(() => WS), menu: () => q(() => { const c = document.querySelector('.ctx'); return c ? c.querySelector('.cmh').textContent + '|' + [...c.querySelectorAll('.cmi')].map(r => (r.classList.contains('dis') ? '~' : '') + r.querySelector('span').textContent).join('|') : '' }),
    wins: () => q(() => wins.filter(o => ['notepad', 'calc'].includes(o.app)).map(o => o.app + ':' + o.ws + (o.min ? 'm' : '')).sort().join(' ')), bar: k => q(k => { const o = wins.find(o => o.app == k), r = o.el.querySelector('.tb').getBoundingClientRect(); return [r.left + 120, r.top + r.height / 2] }, k),
    text: () => q(() => { const o = wins.find(o => o.app == 'notepad'); return o ? o.el.querySelector('textarea').value : '' }), tip: n => q(n => document.querySelector('#wsw > button[data-ws="' + n + '"]').title, n), single: () => q(() => document.querySelectorAll('.wsprev').length - document.querySelectorAll('.wsall .wsprev').length),
    lit: n => q(n => document.querySelector('#wsw > button[data-ws="' + n + '"]').classList.contains('wsdrop'), n), shot: s => p.screenshot({path: path.join(OUT, s + '.std.png')})};
}
// ---- Native
const lines = k => { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }, st = k => { const l = lines(k)[0]; return l ? l.slice(k.length + 1) : null };
const hit = k => { const l = lines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2] };
let NP = null;
async function nat(side, scale, dm, ws, kb) {
  setup(side, scale, dm, ws, kb); for (const f of ['session', 'state']) try { fs.unlinkSync(path.join(D, f)) } catch (e) {} fs.writeFileSync(path.join(D, 'wm-native'), '');
  const env = Object.assign({}, process.env, {DISPLAY: DSP, HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'}, MON ? {RUDOLF_MON_RUN: path.join(D, 'monitors')} : {}), lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
  NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D}); xdo('mousemove ' + W / 2 + ' ' + H / 3);
  await until(() => st('signin') == '1', 40000); await wait(1500); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => st('user') == 'Ann' && st('signin') == '0', 30000); if (COMP) await until(() => st('compositor') == '1 ok', 30000); await wait(2500);
  const cl = () => lines('client').filter(l => / app=(notepad|calc) /.test(l)).map(l => { const a = l.split(' '), c = (lines('clientws').find(x => x.split(' ')[1] == a[1]) || '').split(' '); return {w: a[1], app: l.match(/ app=(\S+)/)[1], x: +a[3], y: +a[4], min: +l.match(/min=(\d)/)[1], ws: +c[2]} });
  const mv = (x, y) => xdo('mousemove ' + Math.round(x) + ' ' + Math.round(y));
  return {cl, end: async () => { const n = NP; NP = null; n.kill(); await wait(1000) }, btn: async n => hit('ws ' + n), open: async k => { const n0 = cl().length, q = hit('pin ' + k); mv(...q); xdo('click 1'); await until(() => cl().length > n0, 30000); await wait(2500) },
    go: async n => { mv(...hit('ws ' + n)); xdo('click 1'); mv(W / 2, H / 3); await wait(1800) }, move: async (x, y) => mv(x, y), click: async (x, y, b) => { mv(x, y); await wait(60); xdo('click ' + (b || 1)) }, mdown: async () => xdo('mousedown 1'), mup: async () => xdo('mouseup 1'),
    down: async () => xdo('keydown super keydown shift keydown w'), up: async () => xdo('keyup w keyup shift keyup super'), key: async k => xdo('key ' + k.replace('Shift+', 'shift+')),
    all: async () => lines('wsprv').map(l => { const [a, lab, mem] = l.split('|'), b = a.split(' '); return {n: +b[1], k: +b[2], r: b.slice(3, 7).map(Number), on: b[7] == 'on=1', foc: b[8] == 'foc=1', hi: b[9] == 'hi=1', live: b[10] == 'live=1', lab, mem} }),
    ws: async () => +st('ws'), menu: async () => { const m = lines('cmitem'); return m.length ? (st('cm') || '').replace(/^.*\|/, '') + '|' + m.map(l => (l.split(' ')[3] == '1' ? '~' : '') + l.slice(l.indexOf('|') + 1)).join('|') : '' },
    wins: async () => cl().map(c => c.app + ':' + c.ws + (c.min ? 'm' : '')).sort().join(' '), bar: async k => { const c = cl().find(x => x.app == k); return [c.x + 120, c.y + 17] },
    tip: async () => st('wstip') || '', single: async () => /^\d/.test(st('wsprev') || '') ? 1 : 0, shot: async s => cp.execSync('import -silent -window root ' + path.join(OUT, s + '.nat.png'), {env: XENV})};
}
// (a slow computer: the previews are on the screen some time before the keyboard is theirs, and only then is a tap over; waited for, at most 3 s more)
const tap = async e => { const n = (await e.all()).length; await e.down(); await wait(60); await e.up(); await wait(600); await until(async () => { const A = await e.all(); return n ? !A.length : A.some(x => x.foc) }, 3000) };
const same = (a, b, s) => { const o = {pct: 0, by: []}; for (let i = 0; i < a.length; i++) { const f = x => x.r.map(Math.round).join(','); let r; try { r = JSON.parse(cp.execSync(['python3', path.join(__dirname, 'pxdiff.py'), path.join(OUT, s + '.std.png'), path.join(OUT, s + '.nat.png'), f(a[i]), f(b[i]), TOL, path.join(OUT, s + '-' + a[i].n + '-cmp'), 1].join(' '), {env: Object.assign({}, process.env, {PXDIFF_AA: '1'})}).toString()).pct } catch (x) { r = 100 } o.by.push(r); o.pct = Math.max(o.pct, r) } return o };
const near = (a, b) => a.length == b.length && a.every((x, i) => x.n == b[i].n && x.r.every((v, k) => Math.abs(v - b[i].r[k]) <= 2)), say = A => A.map(x => x.n + (x.on ? '*' : '') + (x.foc ? 'k' : '') + (x.hi ? 'h' : '')).join(',');

// (both windows in the workspace shown: on Native a window of another workspace is a title bar and an empty page, in the single preview too since 1.6.3 (ws_prev_pic); docs/plan-1.6.5.md Part 24 has it as left to do)
async function pics() {
  const C = [['bottom', 100, 'light'], ['top', 100, 'dark'], ['left', 100, 'light'], ['right', 100, 'dark'], ['bottom', 125, 'dark'], ['left', 125, 'light'], ['bottom', 150, 'light'], ['right', 150, 'dark']];
  for (const [side, sc, dm] of C) { const s = `row-${side}-${sc}-${dm}`, A = {};
    for (const [w, mk] of [['std', std], ['nat', nat]]) { const e = await mk(side, sc, dm, {n: 6, closed: [5], pri: [3]}); try { await e.open('notepad'); await e.open('calc'); await e.move(W / 2, H / 3); await wait(700); await tap(e); await e.move(W / 2, H / 3); await wait(900); A[w] = await e.all(); await e.shot(s) } finally { await e.end() } }
    const g = 6 * sc / 100; ok(`${side}, ${sc} %, ${dm}: a preview for each open workspace where Chromium has it, 5 is closed (${say(A.nat)})`, A.nat.length == 5 && near(A.std, A.nat), A);
    if (A.std.length != A.nat.length) continue; const r = same(A.std, A.nat, s); ok(`...drawn as on Chromium: their numbers, the windows, the border of 3's priority, the ring (at most ${r.pct} % differ: ${r.by.join(', ')})`, r.pct <= LIMIT, r) }
}
async function steps() {
  const O = {};
  for (const [w, mk] of [['std', std], ['nat', nat]]) { const o = O[w] = [], e = await mk('bottom', 100, 'light', {n: 4, closed: [3], pri: []}), say_ = async (n, x) => o.push([n, x !== undefined ? x : say(await e.all()) + ' ws' + await e.ws()]); let A;
    try { await e.open('notepad'); await e.open('calc'); await e.move(W / 2, 40); await wait(500);
      await tap(e); await say_('a tap opens them, the keyboard on the workspace shown'); A = await e.all(); await say_('their words', A.map(x => x.lab).join(' | ')); await wait(800); await say_('they stay'); await tap(e); await say_('the next tap closes them');
      await e.down(); await wait(900); await say_('held: there'); await e.up(); await wait(300); await say_('let go after 0.4 s: closed'); await tap(e);
      for (const k of ['Right', 'End', 'Right', 'Left', 'Up', 'Home']) { await e.key(k); await wait(120); await say_('the key ' + k) }
      await e.key('Right'); await e.key('Menu'); await wait(700); await say_("the menu key: that workspace's menu", (await e.menu()).replace(/^[^|]*\|/, '')); await e.key('Escape'); await wait(500); await say_('Escape closes the menu first', (await e.menu() ? 'menu ' : '') + say(await e.all()));
      await e.key('Return'); await wait(900); await say_('Enter shows it; they stay, the keyboard with them'); A = await e.all(); await e.click(A[0].r[0] + 90, A[0].r[1] + 70); await wait(900); await say_('a click shows workspace 1; they stay');
      await e.move(A[1].r[0] + 90, A[1].r[1] + 70); await wait(1500); await say_("pointed at: its tooltip's memory", ((await e.all())[1] || {}).mem); await e.click(A[2].r[0] + 90, A[2].r[1] + 70, 3); await wait(700); await say_("a right-click: 4's menu; they stay", (await e.menu()).replace(/^[^|]*\|/, '') + ' ' + (await e.all()).length); await e.key('Escape'); await wait(400);
      const b2 = await e.btn(2), b3 = await e.btn(3); await e.move(b2[0] - 2, b2[1]); await e.move(b2[0], b2[1]); await wait(700); await say_('a button pointed at lights its preview, and no other comes', say(await e.all()) + ' ' + await e.single()); await e.move(W / 2, 40); await wait(500);
      const drag = async (k, x, y, esc) => { const t = await e.bar(k); await e.move(t[0], t[1]); await e.mdown(); for (let i = 1; i <= 8; i++) { await e.move(t[0] + (x - t[0]) * i / 8, t[1] + (y - t[1]) * i / 8); await wait(40) } await wait(250); const s = say(await e.all()); if (esc) { await e.key('Escape'); await wait(200) } await e.mup(); await wait(900); return s };
      await say_('a window dragged over 2, Escape', await drag('calc', A[1].r[0] + 90, A[1].r[1] + 70, 1) + ' > ' + await e.wins() + ' ' + (await e.all()).length); await say_('...let go on 2: it is there', await drag('calc', A[1].r[0] + 90, A[1].r[1] + 70) + ' > ' + await e.wins() + ' ws' + await e.ws()); await say_('...their words now', (await e.all()).map(x => x.lab).join(' | '));
      await e.key('Escape'); await wait(400); await say_('Escape closes them'); await e.move(b3[0] - 2, b3[1]); await e.move(b3[0], b3[1]); await wait(700); await say_('a closed workspace: no preview, a tooltip', await e.single() + ' ' + await e.tip(3)); await e.move(W / 2, 40); await wait(500);
      await say_("a window let go on the closed one's button: it opens and has it", await drag('notepad', b3[0], b3[1]) + ' > ' + await e.wins() + ' ws' + await e.ws()); await tap(e); await say_('...and it has a preview now');
    } catch (x) { o.push(['did not end: ' + x.stack, '']) } finally { await e.end() } }
  const n = Math.max(O.std.length, O.nat.length); for (let i = 0; i < n; i++) { const a = O.std[i] || [], b = O.nat[i] || [], mem = /memory/.test(a[0]); ok((a[0] || b[0]) + ': ' + a[1], a[0] == b[0] && (mem ? [a[1], b[1]].every(x => /^Workspace 2 · /.test(x)) : a[1] == b[1]), {std: a[1], nat: b[1]}) }
}
async function own() {
  const e = await nat('bottom', 100, 'light', {n: 6, closed: [], pri: []}), n = async () => (await e.all()).length, foc = () => { try { return xdo('getwindowfocus getwindowname').trim() } catch (x) { return '' } }, top = () => cp.execSync('xwininfo -root -tree', {env: XENV}).toString().split('\n').map(l => (l.match(/^     0x[0-9a-f]+ "([^"]*)"/) || [])[1]).filter(Boolean);
  try {
    await e.open('notepad'); const c = e.cl()[0]; await e.click(c.x + 200, c.y + 200); await wait(400); const f0 = foc(); await tap(e); const f1 = foc(); await e.key('Escape'); await wait(400); ok('opened, the keyboard is theirs; Escape gives it back to the window that had it', /Workspace previews/.test(f1) && foc() == f0 && !await n(), {f0, f1, f2: foc()});
    await tap(e); await e.click(c.x + 200, c.y + 200); await wait(400); const A = await e.all(); xdo('type --delay 30 abc'); await wait(300); ok('a click into the window: it has the keyboard, they stay, none has the ring', foc() == f0 && A.length == 6 && !A.some(x => x.foc), {f: foc(), A: say(A)});
    await e.key('Escape'); await wait(400); ok('...and Escape closes them all the same', !await n()); xdo('key Escape'); await wait(200);
    await tap(e); xdo('mousemove 23 ' + (H - 20) + ' click 1'); await wait(900); const m1 = st('menu'); xdo('key Escape'); await wait(500); ok('the start menu over them: Escape closes it first, they stay', m1 == '1' && st('menu') == '0' && await n() == 6, {m1, m: st('menu'), n: await n()}); await tap(e); if (await n()) await tap(e);
    // what they cost: a picture is made again only where something changed
    await e.go(3); await tap(e); await wait(3500); const d0 = +st('wsall').match(/drawn=(\d+)/)[1]; await wait(3200); const d1 = +st('wsall').match(/drawn=(\d+)/)[1]; ok('six open for 3 s, nothing changes: no picture is made again (the workspace shown has no window)', d1 == d0, {d0, d1});
    await tap(e); await e.go(1); await tap(e); await wait(2000); const d2 = +st('wsall').match(/drawn=(\d+)/)[1]; await wait(6000); const d3 = +st('wsall').match(/drawn=(\d+)/)[1]; ok(COMP ? 'with a window in the one shown: none either, the compositor paints it' : "with a window in the one shown: that workspace's alone, once in 1.5 s, as the single preview's", COMP ? d3 == d2 : d3 - d2 >= 3 && d3 - d2 <= 5, {d2, d3});
    // never over the lock screen
    await wait(300); xdo('key super+l'); await until(() => st('locked') == '1'); const T = top(), a = await n(); ok('locked with them open: gone', !a && !T.slice(0, T.indexOf('Sign in')).some(x => /previews?$/.test(x)), {a, T: T.slice(0, 8)}); await wait(600); await e.shot('lock-with'); await tap(e); await tap(e); await e.down(); await wait(700); const h = await n(); await e.up(); ok('...the keys do nothing there, tapped or held', !h && !await n() && st('wsall').startsWith('0'), st('wsall'));
    await wait(300); xdo('key ' + 'BackSpace '.repeat(24)); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); if (!await until(() => st('locked') == '0')) console.log('still locked: ' + st('signfields') + ' ' + st('signmsg')); await wait(1200); ok('unlocked: they do not come back by themselves; the keys work again', !await n() && (await tap(e), await n() == 6), await n());
    await e.down(); await wait(80); await e.up(); await wait(400); await e.down(); await wait(700); const n1 = await n(); xdo('key --clearmodifiers super+l'); await until(() => st('locked') == '1', 3000); if (st('locked') != '1') { await e.up(); xdo('key super+l'); await until(() => st('locked') == '1') } const n2 = await n(); await e.up(); await wait(300); ok('locked while the keys are held: gone too', n1 == 6 && !n2 && !await n(), {n1, n2});
    xdo('key ' + 'BackSpace '.repeat(24)); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => st('locked') == '0'); await wait(1200);
    // over a full-screen window: nothing
    const X = cp.spawn(path.join(D, 'xwin'), [], {env: XENV, stdio: 'ignore'}); await wait(2000); const id = lines('client').map(l => l.split(' ')).find(l => / app=- /.test(l.join(' ')) ); await tap(e); const g0 = await n(); if (id) cp.execSync(`xprop -id 0x${id[1].replace(/^0x/, '')} -f _NET_WM_STATE 32a -remove _NET_WM_STATE`, {env: XENV}); const fs_ = on => cp.execSync(`python3 -c "
import ctypes,sys
X=ctypes.CDLL('libX11.so.6'); X.XOpenDisplay.restype=ctypes.c_void_p; d=ctypes.c_void_p(X.XOpenDisplay(None)); X.XInternAtom.restype=ctypes.c_ulong; X.XDefaultRootWindow.restype=ctypes.c_ulong
class CM(ctypes.Structure): _fields_=[('type',ctypes.c_int),('serial',ctypes.c_ulong),('send',ctypes.c_int),('dpy',ctypes.c_void_p),('window',ctypes.c_ulong),('mt',ctypes.c_ulong),('format',ctypes.c_int),('l',ctypes.c_long*5),('pad',ctypes.c_long*12)]
e=CM(); e.type=33; e.window=0x${id[1].replace(/^0x/, '')}; e.mt=X.XInternAtom(d,b'_NET_WM_STATE',0); e.format=32; e.l[0]=${on}; e.l[1]=X.XInternAtom(d,b'_NET_WM_STATE_FULLSCREEN',0)
X.XSendEvent(d,ctypes.c_ulong(X.XDefaultRootWindow(d)),0,ctypes.c_long(0x180000),ctypes.byref(e)); X.XSync(d,0)"`, {env: XENV});
    if (id) { fs_(1); await wait(900); const g1 = await n(); await tap(e); const g2 = await n(); fs_(0); await wait(700); await tap(e); const g3 = await n(); ok('a window that becomes full screen closes them; over it the keys do nothing; afterwards they work', g0 == 6 && !g1 && !g2 && g3 == 6, {g0, g1, g2, g3}); if (g3) await tap(e) } else ok('a Linux window for the full screen', 0, lines('client')); X.kill(); await wait(500);
    ok('no complaint in its log', !/CRITICAL|Gtk-WARNING|X Window System error/.test(fs.readFileSync(path.join(OUT, 'native.log'), 'utf8')), fs.readFileSync(path.join(OUT, 'native.log'), 'utf8').split('\n').filter(l => /CRITICAL|WARNING|error/.test(l)).slice(0, 3));
  } finally { await e.end() }
  // an account's own keys, written in another order than the shortcuts' table has them: they are the shortcut's it gave them to
  // (the pages told they are Native's, DIR/engine, so each sends only its own changes, as on a real computer. Told they were Chromium's, they sent their whole
  // storage: when the Help window of the first run had been ended before its last save, the second run's pages took their old copy for the newer one
  // and wrote the first run's keys over its own, about every second time on GitHub)
  fs.writeFileSync(path.join(D, 'engine'), 'native');
  for (const [kb, w, k] of [[{help: 'Shift+Meta+W'}, 0, 0], [{wspv: 'F8'}, 0, 6]]) { const e = await nat('bottom', 100, 'light', null, kb); try { await e.move(900, 300); await tap(e); await wait(400); const a = (await e.all()).length; let b = a, c = 0; const t0 = Date.now(), seen = [];
    if (kb.wspv) { xdo('key F8'); await until(async () => { const x = (await e.all()).length + ' ' + st('wsall'); if (x != (seen[seen.length - 1] || '').replace(/^\d+: /, '')) seen.push(Date.now() - t0 + ': ' + x); return x[0] == '6' }, 3000); await wait(500); b = (await e.all()).length; xdo('key F8'); await until(async () => !(await e.all()).length, 3000); c = (await e.all()).length }   // (a key by itself: its release is not told of as Super's is, and the second press was once taken for its repeat)
    ok(kb.help ? 'an account that gave Super+Shift+W to something else keeps its own' : '...and other keys can be chosen for them: F8 opens them, and closes them', a == w && b == k && !c, {a, b, c, seen, keys: JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data['bd95kb:' + ACCT], open: lines('app')}) } finally { await e.end() } }
}
// two monitors (monbeh_t.sh with MON_SCRIPT=previews165_t.js: Xorg's dummy driver): each taskbar its own
async function mon() {
  const A = {}, B = {}, C = {}; for (const [w, mk] of [['std', std], ['nat', nat]]) { const e = await mk('bottom', 100, 'light', {n: 4, closed: [], pri: []}); try { await e.move(900, 300); await wait(1500); await tap(e); await e.move(900, 300); await wait(400); A[w] = await e.all(); await e.shot('two-monitors'); const c = A[w][7]; if (c) { await e.click(c.r[0] + 90, c.r[1] + 60); await wait(900) } B[w] = await e.all(); await e.key('Right'); await wait(200); C[w] = say(await e.all()); await e.shot('two-monitors-4'); if (w == 'nat') { xdo('key super+l'); await until(() => st('locked') == '1'); ok('two monitors: locked, gone from both', !(await e.all()).length) } } finally { await e.end() } }
  ok('two monitors: each taskbar shows them for itself, where Chromium does; the workspace it shows marked: ' + say(A.std), A.nat.length == 8 && near(A.std, A.nat) && say(A.std) == say(A.nat), {std: say(A.std), nat: say(A.nat), A}); ok('...a click on 4 at the second monitor shows it there: ' + say(B.std), say(B.std) == say(B.nat), {std: say(B.std), nat: say(B.nat)}); ok('...the arrows go on from the last to the first: ' + C.std, C.std == C.nat, C);
  if (A.std.length == A.nat.length) { const r = same(A.std, A.nat, 'two-monitors'); ok(`...drawn as on Chromium (at most ${r.pct} % differ)`, r.pct <= LIMIT, r) }
}
(async () => {
  for (const p of PARTS) try { await {pics, steps, own, mon}[p]() } catch (x) { ok(p + ' ended', 0, x.stack); if (NP) { NP.kill(); await wait(800) } }
  if (BR) await BR.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
