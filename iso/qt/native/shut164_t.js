// 1.6.4 (the owner's ThinkPad, 2026-12-20): "The shut-down sound plays when turning off or restarting the PC in Native but the
// shut-down/restarting screen doesn't display as it does in Chromium." The native shell now draws the page's shutting-down screen
// (lock58.js shutScreen): compared here with Chromium's (the baseline) -- the background, the logo, "Shutting down…" and what is
// being done -- for Shut down and for Restart, and the power is asked for only after the chime, with the screen up.
// Run by same_t.sh:   SAME_SCRIPT=shut164_t.js SAME_PORT=8747 SAME_DSP=:94 sh same_t.sh OUT
const fs = require('fs'), path = require('path'), cp = require('child_process'), {chromium} = require('playwright');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT, LIMIT = 2, TOL = 32;
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw;
const ST = require('./same_state.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'});
const xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
fs.mkdirSync(OUT, {recursive: true});
let NP = null, TEV = null;
function nlines(k) { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { if (await f()) return true; await wait(50) } return false }
function TEVAL() { if (!TEV) { TEV = path.join(D, 'teval'); try { fs.unlinkSync(TEV) } catch (e) {} cp.execSync('mkfifo ' + TEV) } return TEV }
async function neval(k, js) {
  const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR | fs.constants.O_NONBLOCK); fs.writeSync(fd, k + ' ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd);
  await until(() => got().length > n0, 8000); const r = got()[n0]; return r == null ? null : r.slice(k.length + 1);
}
const calls = () => { try { return fs.readFileSync(path.join(D, 'calls'), 'utf8') } catch (e) { return '' } };
const diff = (n, a, b, r) => { try { return JSON.parse(cp.execFileSync('python3', [path.join(__dirname, 'pxdiff.py'), a, b, r.join(','), r.join(','), String(TOL), path.join(OUT, n)], {env: Object.assign({}, process.env, {PXDIFF_AA: '1'})}).toString()) } catch (e) { return {pct: 100, err: String(e.message).slice(0, 300)} } };
/* Chromium's screen, the baseline: the page's own shutScreen at the native screen's size, its dots stopped empty */
async function std(a, msg, nd) {
  const b = await chromium.launch(); const p = await (await b.newContext({viewport: {width: W, height: H}, deviceScaleFactor: 1})).newPage();
  await p.goto(BASE + '/'); await p.waitForFunction(() => typeof shutScreen == 'function' && document.querySelector('#login .rlogo'), null, {timeout: 60000});
  const rect = await p.evaluate(([a, msg, nd]) => { const o = shutScreen(a); shutScreenSay(msg); clearInterval(o.__iv); o.querySelector('.shutd').textContent = '•••'.slice(0, nd);
    const u = ['img', '.shutt', '.shutm', '.shutd'].map(s => o.querySelector(s).getBoundingClientRect()); const t = Math.floor(Math.min(...u.map(r => r.top))) - 4, bt = Math.ceil(Math.max(...u.map(r => r.bottom))) + 4;
    return [0, t, innerWidth, bt - t] }, [a, msg, nd]);
  await wait(600); const f = path.join(OUT, 'shut-' + a + '.std.png'); await p.screenshot({path: f}); await b.close(); return {f, rect};
}
async function nat(a) {
  ST.state(D, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} try { fs.unlinkSync(path.join(D, 'calls')) } catch (e) {}
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEVAL(), LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'});
  const lg = fs.openSync(path.join(OUT, 'native-' + a + '.log'), 'a'); NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return');
  await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(5000);
  const t0 = Date.now(); await neval('do-svc', `(()=>{oaPost({op:'pwr',a:'${a}'});return 1})()`);
  const up = await until(() => nlines('shutscreen').length > 0, 5000), tUp = Date.now() - t0;
  const first = (nst('shutscreen') || '').split('|').slice(0, 2).join('|');
  await until(() => /Closing apps/.test(nst('shutscreen') || ''), 3000);
  const before = !calls().includes('power?action=' + a);   /* (looked at as the words show, before the pictures: on a slow runner those outlasted the chime, and the power had been asked for by then) */
  await wait(450);
  /* (a picture taken between two of the dots' steps, their number given to Chromium's: a step is 350 ms, and on a slow runner a picture took longer
     than that eight times in a row. So the desktop is held still for it, once a step has just been drawn) */
  const f = path.join(OUT, 'shut-' + a + '.nat.png'), dots = () => (nst('shutscreen') || '').split('|')[2]; let nd = -1;
  for (let k = 0; k < 8 && nd < 0; k++) { const w = dots(); await until(() => dots() !== w, 2000); await wait(120); NP.kill('SIGSTOP');
    const d0 = dots(); cp.execSync('import -window root ' + f, {env: env0}); const d1 = dots(); NP.kill('SIGCONT'); if (d0 != null && d0 === d1) nd = +d0 }
  const st = (nst('shutscreen') || '').split('|').slice(0, 2).join('|');
  await until(() => calls().includes('power?action=' + a), 8000);
  const still = nlines('shutscreen').length > 0;
  NP.kill(); NP = null; await wait(800);
  return {f, nd, up, tUp, first, st, before, after: calls().includes('power?action=' + a), still};
}
async function main() {
  for (const [a, title, msg] of [['poweroff', 'Shutting down…', 'Closing apps and turning off…'], ['reboot', 'Restarting…', 'Closing apps and restarting…']]) {
    const n = await nat(a), s = await std(a, msg, Math.max(0, n.nd));
    ok(a + ': 0. the native picture was taken between two of the dots\' steps (' + n.nd + ' dots)', n.nd >= 0, n);
    ok(a + ': 1. the native shell puts up its shutting-down screen at once (within a second of the request)', n.up && n.tUp < 1500, n);
    ok(a + ': 2. ...first "' + title + '|Saving your files…", then "' + msg + '", as the page says them', n.first === title + '|Saving your files…' && n.st === title + '|' + msg, {first: n.first, st: n.st});
    ok(a + ': 3. ...the power is asked for only after that, with the screen still up (the chime plays under it)', n.before && n.after && n.still, n);
    const r1 = diff('shut-' + a + '.middle', s.f, n.f, s.rect);
    ok(a + ': 4. the logo, the title and what is being done match Chromium\'s (' + (r1.pct != null ? r1.pct.toFixed(2) : '?') + ' % differ, at most ' + LIMIT + ' %)', r1.pct <= LIMIT, r1);
    const r2 = diff('shut-' + a + '.top', s.f, n.f, [0, 0, W, s.rect[1]]);
    ok(a + ': 5. the background above them (the gradient) matches Chromium\'s (' + (r2.pct != null ? r2.pct.toFixed(2) : '?') + ' %)', r2.pct <= LIMIT, r2);
  }
}
(async () => {
  try { await main() } catch (e) { ok('the steps ran', 0, e.stack); if (NP) NP.kill() }
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
