// 1.6.4 Part 21 (the owner, 2026-12-15, track V): Transition speed on the native desktop against Chromium mode, the baseline: the same
// account's storage with no speed chosen, then Fast, Normal and Slow (bd95set:ACCT trspd, which rudolfd's desktop/settings gives the shell):
//  - the shell signed in with each: its length of every one of the eleven kinds is the page's lpMs();
//  - a window opened from its pin, minimized and brought back with its taskbar button, the start menu opened and closed and the desktop's
//    right-click menu take that long (the shell's own count, lpstat: ended at the first frame at or after the length);
//  - Reduce motion and None: no transition at any of the three speeds.
// Native Settings' own row is settings_t.js's (trspd-checklist: chosen there, followed by the shell at once).   Run by same_t.sh:
//   SAME_SCRIPT=trspd164_t.js SAME_PORT=8749 SAME_DSP=:95 sh same_t.sh OUT
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT;
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw, ST = require('./same_state.js'), ACCT = ST.ACCT;
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true});
const KINDS = ['c2c', 's2s', 'max', 'min', 'res', 'cls', 'smo', 'smc', 'pop', 'ctx', 'tbb'], MORE = {['bd95pins:' + ACCT]: ['explorer', 'notepad', 'calc']}, SETS = [['none chosen', {}], ['fast', {trspd: 'fast'}], ['normal', {trspd: 'normal'}], ['slow', {trspd: 'slow'}]];
/* ---- Chromium mode: the page's lengths, signed in with each */
async function standard() {
  const br = await chromium.launch(), o = {};
  for (const [n, set] of SETS) { ST.state(D, set, MORE); const ctx = await br.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const p = await ctx.newPage(); await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
    await wait(1000); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter');
    await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(1500);
    o[n] = await p.evaluate(K => ({spd: S.trspd, ms: Object.fromEntries(K.map(k => [k, lpMs(k)]))}), KINDS); await ctx.close() }
  await br.close(); return o;
}
/* ---- Native */
let NP = null;
const nlines = k => { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } };
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2] };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { if (await f()) return true; await wait(50) } return false }
const at = (q, b) => xdo('mousemove ' + q.map(Math.round).join(' ') + ' click ' + (b || 1));
const done = () => +(nst('lpdone') || 0), stat = () => nlines('lpstat').map(l => l.split(' ').slice(1));
async function native(set) {
  ST.state(D, set, MORE); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {}
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'});
  const lg = fs.openSync(path.join(OUT, 'native.log'), 'a'); NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return');
  if (!await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000)) throw new Error('Native: not signed in (signmsg: ' + nst('signmsg') + ')'); await wait(4000);
}
const lens = () => { const a = (nst('lpms') || '').split(' '); return {spd: a[0], ms: Object.fromEntries(a.slice(1).map(x => [x.split('=')[0], +x.split('=')[1]]))} };
const desk = [W / 2 + 300, H / 2], pin = () => nhit('pin notepad'), stop = async () => { if (NP) { const p = NP; NP = null; p.kill(); await wait(1500) } };
const open = async () => { at(pin()); await until(() => nlines('client').some(l => / app=notepad /.test(l)), 40000); await wait(5000) };
/* one transition: GO does it; its own count when it ended */
const one = async (kind, go) => { const n = done(); await go(); await until(() => done() > n && stat().some(a => a[0] == kind), 12000); await wait(700); const l = stat().filter(a => a[0] == kind).pop(); return l ? {ms: +l[2], gap: +l[3], n: +l[1]} : null };
async function checks(PG) {
  let i = 1;
  for (const [n, s] of SETS) { const want = s.trspd || 'fast'; await native(s); const L = lens(), bad = KINDS.filter(k => Math.abs(L.ms[k] - PG[n].ms[k]) > .001);
    ok(i++ + '. ' + n + ': the shell has ' + want + ', and its length of each of the eleven kinds is the page\'s (' + KINDS.map(k => k + ' ' + Math.round(PG[n].ms[k])).join(', ') + ' ms)', L.spd == want && PG[n].spd == want && KINDS.every(k => L.ms[k] > 0) && !bad.length, {bad, native: L, page: PG[n]});
    if (n == 'none chosen') { await stop(); continue }
    const M = {}; M.c2c = await one('c2c', open); M.min = await one('min', () => at(pin())); M['min<'] = await one('min<', () => at(pin()));
    M.smo = await one('smo', () => at(nhit('start -'))); M.smc = await one('smc', () => xdo('key Escape')); M.ctx = await one('ctx', () => at(desk, 3)); xdo('key Escape'); await wait(400);
    /* (ended at the first frame at or after its length: never before it, and no later than the frame it waited for; 3 ms for the shell's own rounding) */
    const off = Object.keys(M).filter(k => { const x = PG[n].ms[k.replace('<', '')], m = M[k]; return !(m && m.ms >= Math.floor(x) && m.ms <= x + Math.max(20, m.gap) + 3) });
    ok(i++ + '. ' + n + ', measured: ' + Object.keys(M).map(k => k + ' ' + (M[k] ? M[k].ms : '?')).join(', ') + ' ms', !off.length, {off, M, want: PG[n].ms}); await stop() }
  for (const [n, x] of [['Reduce motion', {rmotion: true}], ['None', {trs: 'none', trm: 'none'}]]) { const o = [];
    for (const s of ['fast', 'normal', 'slow']) { await native(Object.assign({trspd: s}, x)); const d0 = done(); let run = 0; const see = async ms => { const t = Date.now(); while (Date.now() - t < ms) { run += nlines('lp').length; await wait(20) } };
      await open(); await see(100); at(pin()); await see(700); at(pin()); await see(700); at(nhit('start -')); await see(700); xdo('key Escape'); await see(500); at(desk, 3); await see(500); xdo('key Escape'); await see(400); o.push([s, done() - d0, run, lens().spd == s]); await stop() }
    ok(i++ + '. ' + n + ': no transition at any of the three speeds', o.every(a => a[1] == 0 && a[2] == 0 && a[3]), o) }
}
(async () => {
  try { const PG = await standard(); fs.writeFileSync(path.join(OUT, 'trspd164.json'), JSON.stringify(PG, null, 1)); await checks(PG) } catch (e) { ok('the steps ran', 0, e.stack); if (NP) NP.kill() }
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) && R.length >= 9 ? 0 : 1);
})();
