// 1.6.4 (the owner's report of 2026-12-14, track P: "if items are removed from the taskbar then they cannot be placed back onto it"):
// Pin to taskbar / Unpin from taskbar on Native where Chromium mode's page has it, used the same way on both engines and each step's
// outcome compared, as tbbeh_t.js does: Settings unpinned from its pinned button, pinned again from its desktop icon's menu (the item
// after Remove from desktop), unpinned there, pinned again from the start menu item's right-click menu, then unpinned and pinned from
// its window's taskbar button. Each step: the menu's rows (Chromium's the baseline) and the account's pinned list after it; the desktop
// icon's menu also as a picture, Native's against Chromium's (pxdiff.py, same_t.js's tolerance and limit).
// Run by same_t.sh:   SAME_SCRIPT=pin164_t.js SAME_PORT=8747 SAME_DSP=:94 sh same_t.sh OUT
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT, LIMIT = +(process.env.SAME_LIMIT || 2), TOL = +(process.env.SAME_TOL || 32);
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw;
const ST = require('./same_state.js'), ACCT = ST.ACCT;
const wait = ms => new Promise(r => setTimeout(r, ms));
const xdo = a => cp.execSync('xdotool ' + a, {env: Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'})}).toString();
const sh = c => cp.execSync(c, {env: Object.assign({}, process.env, {DISPLAY: DSP})});
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true});
const K = 'settings', PINS = ['explorer', 'notepad', 'calc', 'settings', 'browser'], MORE = {['bd95pins:' + ACCT]: PINS, ['bd95deskhide:' + ACCT]: [], ['bd95deskadd:' + ACCT]: [K]}, OUTS = {std: {}, nat: {}};
// the steps, as [what, where (pin:K, desk:K, start:K, win:K, open:K), the row's words]; after each the engine reports the pinned list
const STEPS = [['unpin', 'pin:' + K, 'Unpin from taskbar'], ['deskpin', 'desk:' + K, 'Pin to taskbar'], ['deskunpin', 'desk:' + K, 'Unpin from taskbar'],
  ['startpin', 'start:' + K, 'Pin to taskbar'], ['open', 'open:' + K, ''], ['winunpin', 'win:' + K, 'Unpin from taskbar'], ['winpin', 'win:' + K, 'Pin to taskbar']];
let MENU = {std: null, nat: null};
async function standard() {
  ST.state(D, {}, MORE);
  const br = await chromium.launch(); const ctx = await br.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'});
  await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + '/');
  await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(1000); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter');
  await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(3000);
  const at = r => p.evaluate(([r, K]) => { const [k, a] = r.split(':'); let e = null;
    if (k == 'pin' || k == 'open') e = document.querySelector('#pins button.pin[data-k="' + a + '"]'); if (k == 'desk') e = deskIconFor(a);
    if (k == 'win') e = [...document.querySelectorAll('#tasks button')].find(b => { const W = winOf(b); return W && W.app == a });
    if (k == 'start') e = document.querySelector('#menu li[data-a="' + a + '"]');
    if (!e) return null; const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2] }, [r, K]);
  for (const [n, m, row] of STEPS) {
    if (m.startsWith('start:')) { const s = await p.evaluate(() => { const q = document.getElementById('start').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2] }); await p.mouse.click(s[0], s[1]); await wait(800);
      /* (the item scrolled to with the wheel, as a person does, until it is in the menu's view) */
      for (let j = 0; j < 40; j++) { const v = await p.evaluate(a => { const li = document.querySelector('#menu li[data-a="' + a + '"]'), M = document.getElementById('menu').getBoundingClientRect(), r = li.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return {in: !!e && li.contains(e) && r.top >= M.top && r.bottom <= M.bottom, c: [M.left + M.width / 2, M.top + M.height / 2]} }, m.split(':')[1]); if (v.in) break; await p.mouse.move(v.c[0], v.c[1]); await p.mouse.wheel(0, 100); await wait(150) } }
    const q = await at(m); if (!q) { OUTS.std[n] = {err: 'no ' + m}; continue }
    if (m.startsWith('open:')) { await p.mouse.click(q[0], q[1]); await wait(3000); OUTS.std[n] = {pins: await p.evaluate(() => pinList())}; continue }
    await p.mouse.click(q[0], q[1], {button: 'right'}); await wait(500);
    OUTS.std[n + ':menu'] = await p.evaluate(() => [...document.querySelectorAll('.ctx .cmi')].map(e => (e.classList.contains('dis') ? '-' : '') + e.querySelector('i').textContent + e.querySelector('span').textContent).join('|'));
    if (n == 'deskpin') { const f = path.join(OUT, 'deskmenu-full.std.png'); await p.mouse.move(W / 2, H - 200); await wait(300); await p.screenshot({path: f});
      MENU.std = [f, await p.evaluate(() => { const r = document.querySelector('.ctx').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round) })] }
    const it = await p.evaluate(l => { const e = [...document.querySelectorAll('.ctx .cmi')].find(x => x.querySelector('span').textContent == l); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + 40, r.top + r.height / 2] }, row);
    if (it) await p.mouse.click(it[0], it[1]); else await p.keyboard.press('Escape'); await wait(2500);
    if (m.startsWith('start:')) await p.keyboard.press('Escape');
    OUTS.std[n] = {pins: await p.evaluate(() => pinList())} }
  await br.close();
}
let NP = null, RELOAD = null;
function nlines(k) { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2] };
const ndesk = k => { const l = nlines('dicon').find(x => x.split(' ').slice(7).join(' ').split('|')[0] == k); if (!l) return null; const a = l.split(' ').map(Number); return [a[3] + a[5] / 2, a[4] + 24] };
const nrow = k => { const l = nlines('mrow').find(x => x.split(' ')[1] == k); if (!l) return null; const a = l.split(' ').map(Number); return [a[2] + a[4] / 2, a[3] + a[5] / 2] };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { if (await f()) return true; await wait(200) } return false }
async function native() {
  ST.state(D, {}, MORE); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {}
  const env = Object.assign({}, process.env, {DISPLAY: DSP, HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'});
  const lg = fs.openSync(path.join(OUT, 'native.log'), 'a'); NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return');
  await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await until(() => ndesk(K), 30000); await wait(4000);
  const pins = async () => { const s = await (await fetch(BASE + '/api/desktop/settings', {headers: {'X-Rudolf-Token': 'tok160same'}})).json(); return s.pins };
  const SEEN = new Set();
  for (const [n, m, row] of STEPS) {
    const [k, a] = m.split(':'); let q = null;
    if (k == 'start') { for (let t = 0; t < 3 && !nlines('mrow').length; t++) { if (nst('menu') == '1') { xdo('key Escape'); await wait(1500) }   /* (its rows come with the catalogue: opened again until they are there) */
        xdo('mousemove ' + nhit('start -').map(Math.round).join(' ') + ' click 1'); await until(() => nlines('mrow').length, 12000) } await wait(800);
      if (!nlines('mrow').length) fs.copyFileSync(path.join(D, 'state'), path.join(OUT, 'state.nostart.txt'));
      for (let j = 0; j < 40 && !nrow(a) && nlines('mrow').length; j++) { const f = nlines('mrow')[0].split(' ').map(Number); xdo('mousemove ' + (f[2] + f[4] / 2) + ' ' + (f[3] + 200) + ' click 5'); await wait(250); nlines('mrow').forEach(x => SEEN.add(x.split(' ')[1])) } await wait(300); q = nrow(a) }
    if (k == 'pin' || k == 'open') q = nhit('pin ' + a); if (k == 'desk') q = ndesk(a);
    if (k == 'win') { const cl = nlines('client').find(x => new RegExp(' app=' + a + ' ').test(x)); if (cl) q = nhit('win ' + cl.split(' ')[1]) }
    /* (what the shell had on the screen then, said in the log: it failed on GitHub alone, on 2026-12-25) */
    if (!q) { OUTS.nat[n] = {err: 'no ' + m}; if (k == 'start') console.log('note ' + m + ': menu ' + nst('menu') + '; rows seen: ' + [...SEEN].join(' ') + '; now: ' + nlines('mrow').slice(0, 40).map(x => x.slice(0, 70)).join(' / ')); continue }
    if (k == 'open') { xdo('mousemove ' + q.map(Math.round).join(' ') + ' click 1'); await until(() => nlines('client').some(l => new RegExp(' app=' + a + ' ').test(l)), 30000); await wait(4000); OUTS.nat[n] = {pins: await pins()}; continue }
    xdo('mousemove ' + q.map(Math.round).join(' ') + ' click 3'); await until(() => nlines('cmitem').length, 8000); await wait(300);
    const ics = nlines('cmicon').map(l => l.split(' ')); OUTS.nat[n + ':menu'] = nlines('cmitem').map((l, j) => { const b = l.split(' '), ic = ics.find(x => x[1] == String(j)); return (b[3] == '1' ? '-' : '') + (ic ? ic.slice(2).join(' ') : '') + l.slice(l.lastIndexOf('|') + 1) }).join('|');
    if (n == 'deskpin') { xdo('mousemove ' + W / 2 + ' ' + (H - 200)); await wait(500); const f = path.join(OUT, 'deskmenu-full.nat.png'); sh('import -window root ' + f); const c = (nst('cmenu') || '').split(' ').slice(0, 4).map(Number); MENU.nat = [f, c] }
    const l = row && nlines('cmitem').find(x => x.endsWith('|' + row)); if (l) { const b = l.split(' '); xdo('mousemove ' + b[1] + ' ' + b[2] + ' click 1') } else xdo('key Escape');
    await wait(4000); if (k == 'start') { xdo('key Escape'); await wait(500) }
    OUTS.nat[n] = {pins: await pins()} }
  /* (2026-12-25: cases 4 to 7 failed now and then: the catalogue given again while the start menu was open left its rows without places until
     the next drawing) the settings' number raised, on which the shell reads the catalogue again, twice, with the menu open */
  if (nst('menu') == '1') { xdo('key Escape'); await wait(1000) } xdo('mousemove ' + nhit('start -').map(Math.round).join(' ') + ' click 1'); await until(() => nlines('mrow').length, 12000); const had = nlines('mrow').length; let none = 0, n = 0;
  for (let z = 0; z < 2; z++) { const f = path.join(D, 'ls.json'), L = JSON.parse(fs.readFileSync(f)); L.gen = (+L.gen || 0) + 1; fs.writeFileSync(f + '.n', JSON.stringify(L)); fs.renameSync(f + '.n', f); for (let y = 0; y < 200; y++, n++) { await wait(20); if (nst('menu') == '1' && !nlines('mrow').length) none++ } }
  RELOAD = {had, none, n, menu: nst('menu')};
  NP.kill();
}
(async () => {
  try { await standard() } catch (e) { ok('Standard did the steps', 0, e.stack) }
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  fs.writeFileSync(path.join(OUT, 'pin164.json'), JSON.stringify({OUTS, MENU}, null, 1));
  const strip = m => String(m || '').split('|').map(x => x.replace(/^(-?)[^A-Za-z]*/, '$1')).join('|');
  let i = 1; for (const [n, m, row] of STEPS) {
    const pinsOk = JSON.stringify(OUTS.std[n]) == JSON.stringify(OUTS.nat[n]) && OUTS.std[n] && OUTS.std[n].pins && OUTS.std[n].pins.includes(K) == /^(Pin|$)/.test(row || '');
    ok((i++) + '. ' + n + ' (' + m + (row ? ' › ' + row : '') + '): the menu\'s rows and the pinned list after it (Chromium: ' + JSON.stringify(OUTS.std[n]) + ')',
      pinsOk && (m.startsWith('open:') || (OUTS.std[n + ':menu'] && strip(OUTS.std[n + ':menu']) == strip(OUTS.nat[n + ':menu']) && OUTS.std[n + ':menu'].includes(row))),
      {std: [OUTS.std[n + ':menu'], OUTS.std[n]], nat: [OUTS.nat[n + ':menu'], OUTS.nat[n]]}) }
  ok(i++ + '. the desktop icon\'s menu has Pin to taskbar right after Remove from desktop, on both', ['std', 'nat'].every(e => /Remove from desktop\|Pin to taskbar\|/.test(strip(OUTS[e]['deskpin:menu']))), [OUTS.std['deskpin:menu'], OUTS.nat['deskpin:menu']]);
  let d = null; try { if (MENU.std && MENU.nat) d = JSON.parse(cp.execFileSync('python3', [path.join(__dirname, 'pxdiff.py'), MENU.std[0], MENU.nat[0], MENU.std[1].join(','), MENU.nat[1].join(','), String(TOL), path.join(OUT, 'deskmenu'), '0'], {env: Object.assign({}, process.env, {PXDIFF_AA: '1'})}).toString()) } catch (e) { d = {err: String(e)} }
  ok(i++ + '. the desktop icon\'s menu drawn as Chromium draws it (under ' + LIMIT + ' % of its pixels differing)', d && d.pct !== undefined && d.pct <= LIMIT, {d, std: MENU.std, nat: MENU.nat});
  ok('10. the start menu keeps its rows when the catalogue is given again while it is open', RELOAD && RELOAD.had > 0 && RELOAD.menu == '1' && !RELOAD.none, RELOAD);
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
