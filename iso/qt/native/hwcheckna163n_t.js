// 1.6.3, fault N34 (the owner's Vivobook, 2026-11-29, beta 1.6.3.261129, Native): Task Manager's "Check this computer" (#app=do-hwcheck,
// hwcheck30.js's dialog in a window of its own) closed by itself a few seconds into step 3, Network, with nothing in native-desktop.log.
// The one-app page closed a page with no window of its own 15 s after it opened (oneapp59.js). Here in rudolf-native (WebKitGTK), the check
// taken to its Network step must still be open at 22 s; native-desktop.log has each step and request (op "log"), and the window's close
// with its reason.   SAME_SCRIPT=hwcheckna163n_t.js sh same_t.sh OUT '' [RUDOLF-NATIVE]     (same_t.sh starts same_rd.py and Xvfb)
const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT;
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw;
const ST = require('./same_state.js'), ACCT = ST.ACCT;
const wait = ms => new Promise(r => setTimeout(r, ms));
const xdo = a => cp.execSync('xdotool ' + a, {env: Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'})});
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(d).slice(0, 400) : '')) };
fs.mkdirSync(OUT, {recursive: true});
const SF = path.join(D, 'state'), NLOG = path.join(OUT, 'native.log');
const stx = () => { try { return fs.readFileSync(SF, 'utf8') } catch (e) { return '' } };
const nst = k => { const l = stx().split('\n').find(x => x.startsWith(k + ' ')); return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = stx().split('\n').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [Math.round(a[0] + a[2] / 2), Math.round(a[1] + a[3] / 2)] };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await wait(100) } return false }
let TEV = path.join(D, 'teval'); try { fs.unlinkSync(TEV) } catch (e) {} cp.execSync('mkfifo ' + TEV);
async function neval(k, js) {
  const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR | fs.constants.O_NONBLOCK); fs.writeSync(fd, k + ' ' + js + '\n'); fs.closeSync(fd);
  await until(() => got().length > n0, 8000); const r = got()[n0]; return r == null ? null : r.slice(k.length + 1);
}
(async () => {
  ST.state(D, {}, {['bd95pins:' + ACCT]: ['explorer', 'taskmgr']});
  const env = Object.assign({}, process.env, {DISPLAY: DSP, HOME: D, RUDOLF_NATIVE_STATE: SF, RUDOLF_NATIVE_TEST_EVAL: TEV, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC', RUDOLF_WX_BASE: BASE, RUDOLF_WX_GEO: BASE});
  for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'all_proxy', 'ALL_PROXY']) delete env[k];
  const lg = fs.openSync(NLOG, 'w'), NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  const log = () => { try { return fs.readFileSync(NLOG, 'utf8') } catch (e) { return '' } };
  const hw = js => neval('do-hwcheck', js), says = () => log().split('\n').filter(l => /do-hwcheck's page/.test(l));
  try {
    await until(() => nst('signin') == '1', 40000); await wait(2000);
    xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return');
    ok('signed in', await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000));
    ok('the hidden page is ready', await until(() => /^svc ready/m.test(stx()), 40000));
    await wait(2000);
    // Check this computer, opened as Task Manager's Hardware opens it ("open do-hwcheck": its own page)
    await neval('do-svc', "(oaPost({op:'open',app:'do-hwcheck'}),'asked')"); const t0 = Date.now();
    ok('1. the check opens in a window of its own (its dialog)', await until(async () => (await hw("String(!!document.querySelector('.natdlg.hwc'))")) == 'true', 20000));
    // (on through Sound and Microphone, as a person would: "Yes, I heard both" or "Next", whichever the step shows)
    await until(async () => /Step 3 of/.test(await hw("document.querySelector('.hwc .hwcn').textContent") || '') ||
      (await hw("(([...document.querySelectorAll('.hwc .hwcbt button')].find(b=>/^(Yes, I heard both|Next)$/.test(b.textContent))||{click(){}}).click(),'0')"), false), 15000);
    const at3 = await hw("document.querySelector('.hwc .hwcn').textContent");
    ok('2. at step 3, Network, within 15 s', /Step 3 of/.test(at3 || '') && Date.now() - t0 < 15000, [at3, Date.now() - t0]);
    while (Date.now() - t0 < 22000) await wait(250);
    const st = await hw("JSON.stringify({dlg:!!document.querySelector('body>.natdlg.hwc'),closed:!!document.getElementById('oaclosed'),net:(document.querySelector('.hwc .hwnl')||{}).textContent})");
    console.log('22 s after opening: ' + st + '\n' + says().join('\n'));
    ok('3. 22 s after it opened, its window is still there with the check in it', st && st != 'NO WINDOW' && JSON.parse(st).dlg && !JSON.parse(st).closed && !says().some(l => /closed its window/.test(l)), [st, says()]);
    ok('4. native-desktop.log has the Network step\'s requests and how they ended', says().some(l => /says: hwcheck: step 3: net$/.test(l)) && says().some(l => /says: hwcheck: net: asking system$/.test(l)) &&
      says().some(l => /says: hwcheck: net: (wifi\/scan|speedtest)|says: hwcheck: net: \d+ wired/.test(l)), says());
    await hw("[...document.querySelectorAll('.hwc .hwcbt button')].find(b=>b.textContent=='Stop').click(),'1'");
    ok('5. Stop: the window closes, its reason in the log', await until(() => says().some(l => /closed its window: its dialog closed$/.test(l)), 10000) &&
      says().some(l => /says: hwcheck: closed at step \d+ \(Stop\)$/.test(l)) && await until(async () => (await hw("'x'")) == 'NO WINDOW', 8000), says());
  } catch (e) { ok('ran', false, e.stack) }
  NP.kill(); await wait(500);
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})();
