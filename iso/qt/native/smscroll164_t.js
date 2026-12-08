// 1.6.4 (the HP desktop's report, 2026-12-08: "the scroll bars on the start menu don't work, and don't slide at all"): the start
// menu's scrollbar on Native was only drawn. Pressed on Chromium mode's page (the reference: #menu's own scrollbar) and on Native
// at the same places: the down arrow, the track below the thumb, and the thumb dragged; each moves the list the same, and the
// menu stays open. The wheel too.   Run by same_t.sh with SAME_SCRIPT=smscroll164_t.js:
//   SAME_SCRIPT=smscroll164_t.js SAME_PORT=8746 SAME_DSP=:93 sh same_t.sh OUT
//   (node smscroll164_t.js RUDOLF-NATIVE DIR OUT PORT DISPLAY)
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT;
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw;
const ST = require('./same_state.js'), ACCT = ST.ACCT;
const wait = ms => new Promise(r => setTimeout(r, ms));
const xdo = a => cp.execSync('xdotool ' + a, {env: Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'})}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
fs.mkdirSync(OUT, {recursive: true});
const OUTS = {std: {}, nat: {}};
// the places, from the menu's box [x, y, w, h]: the scrollbar's middle (15 px wide, 1 px inside the edge)
const sbx = b => b[0] + b[2] - 1 - 7.5;
async function standard() {
  ST.state(D, {}, {});
  const br = await chromium.launch({ignoreDefaultArgs: ['--hide-scrollbars']}); const ctx = await br.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'});
  await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + '/');
  await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(1000); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter');
  await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
  const open = async () => { await p.evaluate(() => { const m = document.getElementById('menu'); if (m.style.display != 'flex') startToggle(); m.scrollTop = 0 }); await wait(400) };
  const box = () => p.evaluate(() => { const r = document.getElementById('menu').getBoundingClientRect(); return [r.left, r.top, r.width, r.height] });
  const st = () => p.evaluate(() => { const m = document.getElementById('menu'); return [Math.round(m.scrollTop), m.scrollHeight - m.clientHeight, m.style.display == 'flex' ? 1 : 0] });
  await open(); const b = await box(); OUTS.std.most = (await st())[1];
  await p.mouse.click(sbx(b), b[1] + b[3] - 8); await wait(300); OUTS.std.arrow = await st();
  await open(); await p.mouse.click(sbx(b), b[1] + b[3] - 40); await wait(300); OUTS.std.track = await st();
  await open(); await p.mouse.move(sbx(b), b[1] + 24); await p.mouse.down(); await p.mouse.move(sbx(b), b[1] + 124, {steps: 10}); await p.mouse.up(); await wait(300); OUTS.std.drag = await st();
  await open(); await p.mouse.move(b[0] + 80, b[1] + 150); await p.mouse.wheel(0, 100); await wait(400); OUTS.std.wheel = await st();
  await br.close();
}
let NP = null;
function nlines(k) { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2] };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { if (await f()) return true; await wait(200) } return false }
async function native() {
  ST.state(D, {}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {}
  const env = Object.assign({}, process.env, {DISPLAY: DSP, HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'});
  const lg = fs.openSync(path.join(OUT, 'native.log'), 'a'); NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return');
  await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(2500);
  const st = () => { const s = (nst('mscroll') || '-1 -1').split(' ').map(Number); return [s[0], s[1], nst('menu') == '1' ? 1 : 0] };
  const open = async () => { if (nst('menu') == '1') { xdo('key Escape'); await until(() => nst('menu') != '1', 3000); await wait(600) }   /* (the menu folds back into its button first) */
    const s = nhit('start -'); xdo('mousemove ' + s.map(Math.round).join(' ') + ' click 1'); await until(() => nst('menu') == '1' && nlines('mbox').length, 6000); await wait(400) };
  const box = () => nst('mbox').split(' ').map(Number);
  const at = (x, y) => Math.round(x) + ' ' + Math.round(y);
  await open(); const b = box(); OUTS.nat.most = st()[1];
  xdo('mousemove ' + at(sbx(b), b[1] + b[3] - 8) + ' click 1'); await wait(400); OUTS.nat.arrow = st();
  await open(); xdo('mousemove ' + at(sbx(b), b[1] + b[3] - 40) + ' click 1'); await wait(400); OUTS.nat.track = st();
  await open(); xdo('mousemove ' + at(sbx(b), b[1] + 24) + ' mousedown 1'); for (let i = 1; i <= 10; i++) { xdo('mousemove ' + at(sbx(b), b[1] + 24 + i * 10)); await wait(30) } xdo('mouseup 1'); await wait(400); OUTS.nat.drag = st();
  await open(); OUTS.nat.wheel0 = st(); xdo('mousemove ' + at(b[0] + 80, b[1] + 150) + ' click 5'); await wait(400); OUTS.nat.wheel = st();
  NP.kill();
}
(async () => {
  try { await standard() } catch (e) { ok('Chromium mode did the steps', 0, e.stack) }
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  fs.writeFileSync(path.join(OUT, 'smscroll.json'), JSON.stringify(OUTS, null, 1)); const s = OUTS.std, n = OUTS.nat;
  ok('the list is longer than the menu on both (the scrollbar shows)', s.most > 0 && n.most > 0, OUTS);
  ok('1. the down arrow moves the list 40 px on both, the menu open', s.arrow && n.arrow && s.arrow[0] == 40 && n.arrow[0] == 40 && s.arrow[2] && n.arrow[2], OUTS);
  ok('2. the track below the thumb pages down, the same on both (within 8 px)', s.track && n.track && s.track[0] > 100 && Math.abs(s.track[0] - n.track[0]) <= 8 && n.track[2], OUTS);
  ok('3. the thumb dragged 100 px moves the list, the same on both (within 10%)', s.drag && n.drag && s.drag[0] > 100 && Math.abs(s.drag[0] - n.drag[0]) <= .1 * s.drag[0] && n.drag[2], OUTS);
  ok('4. the wheel still scrolls on Native', n.wheel && n.wheel[0] > 0, OUTS);
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
