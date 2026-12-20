// 1.6.4 (docs/plan-1.6.4.md Part 21, item 12): Oracle's "Prefer video formats the graphics card can play" in the real shell.
// This test starts the real shell (iso/shell, built as an Isolated Web App with mkiwa.py), the real rudolf-launch --oracle
// (with its SystemInfo.getInfo -> rudolfGpu binding path) and real Chromium. A stand-in desktop page sends op av1 and op fp
// before opening each tab, as desktop/oravideo164.js and desktop/orafp64.js do.
//   R0.  rudolf-launch read Chromium's GPU information and gave an answer (the rudolfGpu path).
//   R1.  op av1 off + protection off: av01 untouched in the top page, its iframe and a new about:blank frame.
//   R2.  op av1 on + protection off: card without AV1 -> av01 blocked (the rudolfGpu answer 0 reached fp.js); card with AV1
//        -> untouched. The tab is opened at once, so the first-page GPU wait is exercised.
//   R3.  op av1 on + protection Standard: av01 blocked on every card, top/iframe/about:blank.
//   R4.  op av1 off again + protection Standard: av01 untouched (op av1 off reaches the shell).
//   R5.  no page errors.
//   node av1shell164_t.js [CHROME]   (ports 8648 test, 8647 stand-in desktop; starts Xvfb when DISPLAY is unset)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const F = require('./fp164_chromium.js');
const ROOT = path.resolve(__dirname, '../../..'), TPORT = 8648, DPORT = 8647;
const CHROME = process.argv[2] || chromium.executablePath();
const wait = ms => new Promise(r => setTimeout(r, ms));
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const READ = `<script>
window.readAv1 = async () => {
  const T = { av1: 'video/mp4; codecs="av01.0.05M.08"', vp9: 'video/mp4; codecs="vp09.00.10.08"', avc1: 'video/mp4; codecs="avc1.42E01E"' };
  const mk = t => ({type: 'file', video: {contentType: t, width: 1280, height: 720, bitrate: 2000000, framerate: 30}});
  const d = await navigator.mediaCapabilities.decodingInfo(mk(T.av1));
  const dv = await navigator.mediaCapabilities.decodingInfo(mk(T.vp9));
  const da = await navigator.mediaCapabilities.decodingInfo(mk(T.avc1));
  const H = (s) => { s = String(s); let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const x = s.charCodeAt(i); a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677) }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return [a >>> 0, b >>> 0] };
  const hex = (p) => p.map((x) => x.toString(16).padStart(8, '0')).join('');
  let markThrows = false; try { Function.prototype.toString.call(Symbol.for('rfp' + hex(H('tor|mark')))); } catch (e) { markThrows = true; }
  let blank = null; try { const f = document.createElement('iframe'); f.style.display = 'none'; document.body.appendChild(f);
    const w = f.contentWindow; if (w) blank = {ms: w.MediaSource.isTypeSupported(T.av1), cp: w.document.createElement('video').canPlayType(T.av1)}; f.remove(); } catch (e) { blank = null; }
  return {
    av1: {ms: MediaSource.isTypeSupported(T.av1), cp: document.createElement('video').canPlayType(T.av1), d: d.supported,
      keys: Object.keys(d).join(','), ks: d.keySystemAccess === null ? null : typeof d.keySystemAccess},
    vp9: {ms: MediaSource.isTypeSupported(T.vp9), cp: document.createElement('video').canPlayType(T.vp9), d: dv.supported},
    avc1: {ms: MediaSource.isTypeSupported(T.avc1), cp: document.createElement('video').canPlayType(T.avc1), d: da.supported},
    markThrows, blank,
    look: [MediaSource.isTypeSupported.toString(), Function.prototype.toString.call(MediaSource.isTypeSupported), Function.prototype.toString.toString()]
  };
};
</script>`;
const FRAME = `<!doctype html><meta charset="utf-8"><title>av1 frame</title>${READ}`;
const PAGE = `<!doctype html><meta charset="utf-8"><title>av1 shell</title><iframe id="f" src="/frame"></iframe>${READ}<script>
window.__err = null; addEventListener('error', e => { window.__err = String(e.message || e); });
addEventListener('load', async () => {
  const run = new URLSearchParams(location.search).get('run') || 'x', f = document.getElementById('f');
  try { if (f && !(f.contentWindow && f.contentWindow.readAv1)) await new Promise(r => { f.addEventListener('load', r, {once: true}); setTimeout(r, 3000); }); } catch (e) {}
  let out;
  try { out = {run, top: await window.readAv1(), child: f && f.contentWindow && f.contentWindow.readAv1 ? await f.contentWindow.readAv1() : null, err: window.__err}; }
  catch (e) { out = {run, err: String(e && e.stack || e)}; }
  await fetch('/report?run=' + encodeURIComponent(run), {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(out)});
});
</script>`;
const DESK = `<!doctype html><meta charset="utf-8"><title>desk</title><body style="background:#345">desk<script>
let started = 0, prev = '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const have = async run => { for (let i = 0; i < 300; i++) { try { if ((await (await fetch('/have?run=' + encodeURIComponent(run))).text()) == 'yes') return true } catch (e) {} await sleep(200) } return false };
const steps = [['off', [['av1', {on: false}], ['fp', {m: 'off'}]], 't1'], ['onoff', [['av1', {on: true}], ['fp', {m: 'off'}]], 't2'],
  ['onstd', [['fp', {m: 'std'}]], 't3'], ['offstd', [['av1', {on: false}]], 't4']];
addEventListener('message', async e => {
  const m = e.data; if (!m || m.rudolfShell != 'hello' || !e.source) return; const S = e.source;
  S.postMessage({rudolfShell: 'ready'}, '*'); if (started) return; started = 1;
  for (const [run, ops, tid] of steps) {
    if (run !== 'off' && !(await have(prev))) break;
    for (const [op, cfg] of ops) S.postMessage({rudolfShell: 'tab', op, cfg}, '*');
    S.postMessage({rudolfShell: 'tab', op: 'open', tid, url: 'http://127.0.0.1:${TPORT}/test?run=' + run, part: 'a1'}, '*');
    S.postMessage({rudolfShell: 'tab', op: 'place', tid, r: [10, 10, 1050, 730], vis: null, z: 0}, '*');
    prev = run;
  }
});
</script>`;
const reports = new Map();
const handler = (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  const send = (code, body, type = 'text/html; charset=utf-8') => { res.writeHead(code, {'content-type': type, 'cache-control': 'no-store'}); res.end(body) };
  if (u.pathname === '/') return send(200, DESK);
  if (u.pathname === '/test') return send(200, PAGE);
  if (u.pathname === '/frame') return send(200, FRAME);
  if (u.pathname === '/have') return send(200, reports.has(u.searchParams.get('run')) ? 'yes' : 'no', 'text/plain');
  if (u.pathname === '/report' && req.method === 'POST') {
    let b = ''; req.on('data', d => b += d); req.on('end', () => {
      try { reports.set(u.searchParams.get('run'), JSON.parse(b)); } catch (e) { reports.set(u.searchParams.get('run'), {err: 'bad report: ' + e}); }
      send(200, 'ok', 'text/plain');
    }); return;
  }
  send(404, 'no', 'text/plain');
};
const plain = x => !!x && x.av1 && x.av1.ms === true && x.av1.cp !== '' && x.av1.d === true && x.vp9 && x.vp9.ms === true && x.avc1 && x.avc1.ms === true
  && x.markThrows === true && x.blank && x.blank.ms === true && x.blank.cp !== ''
  && x.look && x.look[0] === 'function isTypeSupported() { [native code] }' && x.look[1] === 'function isTypeSupported() { [native code] }' && x.look[2] === 'function toString() { [native code] }';
const blocked = x => !!x && x.av1 && x.av1.ms === false && x.av1.cp === '' && x.av1.d === false
  && x.av1.keys === 'powerEfficient,smooth,supported,keySystemAccess' && x.av1.ks === null && x.vp9 && x.vp9.ms === true && x.avc1 && x.avc1.ms === true
  && x.markThrows === true && x.blank && x.blank.ms === false && x.blank.cp === ''
  && x.look && x.look[0] === 'function isTypeSupported() { [native code] }' && x.look[1] === 'function isTypeSupported() { [native code] }' && x.look[2] === 'function toString() { [native code] }';
(async () => {
  let xvfb = null, s1 = null, s2 = null, T = null, p = null;
  try {
    if (!process.env.DISPLAY) {
      const d = ':' + (160 + Math.floor(Math.random() * 40));
      xvfb = cp.spawn('Xvfb', [d, '-screen', '0', '1280x800x24', '-nolisten', 'tcp'], {stdio: 'ignore'});
      process.env.DISPLAY = d; await wait(800);
    }
    s1 = http.createServer(handler).listen(TPORT, '127.0.0.1');
    s2 = http.createServer(handler).listen(DPORT, '127.0.0.1');
    T = fs.mkdtempSync(path.join(os.tmpdir(), 'av1shell-'));
    const app = path.join(T, 'shell'); cp.execFileSync('cp', ['-a', path.join(ROOT, 'iso/shell'), app]);
    const sj = path.join(app, 'shell.js'); fs.writeFileSync(sj, fs.readFileSync(sj, 'utf8').replace(/http:\/\/127\.0\.0\.1:8080/g, 'http://127.0.0.1:' + DPORT));
    const key = path.join(T, 'test.key');
    const id = cp.execFileSync('python3', [path.join(ROOT, 'iso/systools/mkiwa.py'), 'key', key]).toString().trim().split(/\s/)[0];
    const swbn = path.join(T, 'shell.swbn'); cp.execFileSync('python3', [path.join(ROOT, 'iso/systools/mkiwa.py'), 'build', app, swbn, key]);
    const LAUNCH = path.join(T, 'rudolf-launch'); cp.execFileSync('gcc', ['-O2', '-w', '-o', LAUNCH, path.join(ROOT, 'iso/sys/rudolf-launch.c')]);
    const prof = path.join(T, 'profile'); fs.mkdirSync(prof);
    const env0 = Object.assign({}, process.env, require('../host/fixtures/chromehome.js')(T));
    for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'no_proxy', 'NO_PROXY']) delete env0[k];
    const args = [CHROME, '--user-data-dir=' + prof, ...F.ORACLE.map(a => a.startsWith('--enable-features=') ? a + ',IsolatedWebAppDevMode' : a),
      ...F.GL, '--install-isolated-web-app-from-file=' + swbn, ...F.EXTRA, '--disable-accelerated-video-decode', '--no-sandbox'];
    const ctl = path.join(T, 'ctl'); cp.execFileSync('mkfifo', [ctl]);
    p = cp.spawn(LAUNCH, ['--oracle', ctl, id, ...args], {env: Object.assign({}, env0, {RUDOLF_LAUNCH_DEBUG: '1'}), stdio: ['ignore', 'ignore', 'pipe']});
    let err = ''; p.stderr.on('data', d => err += d);
    const line = 'open 1280 800 0 0 app=browser\n'; let sent = false;
    for (let i = 0; i < 100 && !sent; i++) { try { const fd = fs.openSync(ctl, fs.constants.O_WRONLY | fs.constants.O_NONBLOCK); fs.writeSync(fd, line); fs.closeSync(fd); sent = true } catch (e) { await wait(200) } }
    const t0 = Date.now(); while (Date.now() - t0 < 90000 && !['off', 'onoff', 'onstd', 'offstd'].every(r => reports.has(r))) await wait(300);
    if (p.exitCode === null) { p.kill('SIGTERM'); await new Promise(r => { p.on('exit', r); setTimeout(r, 15000) }); }
    await wait(500);
    const gpuLine = /launch: GPU AV1 decoder: (yes|no)/.exec(err), gpuNo = !!gpuLine && gpuLine[1] === 'no';
    ok('R0. real rudolf-launch read Chromium\'s GPU information and gave an answer (the rudolfGpu path)', !!gpuLine, err.split('\n').filter(l => !/dbus|Fontconfig/i.test(l)).slice(-12).join('\n'));
    const off = reports.get('off'), onoff = reports.get('onoff'), onstd = reports.get('onstd'), offstd = reports.get('offstd');
    ok('R1. real shell, op av1 off + protection off: av01 untouched in top, iframe and about:blank', !!off && !off.err && plain(off.top) && plain(off.child), off);
    ok('R2. real shell, op av1 on + protection off: ' + (gpuNo ? 'card without AV1 -> av01 blocked (rudolfGpu answer 0 reached fp.js)' : 'card with AV1 -> av01 untouched'),
      !!onoff && !onoff.err && (gpuNo ? blocked(onoff.top) && blocked(onoff.child) : plain(onoff.top) && plain(onoff.child)), onoff);
    ok('R3. real shell, op av1 on + protection Standard: av01 blocked on every card, top/iframe/about:blank', !!onstd && !onstd.err && blocked(onstd.top) && blocked(onstd.child), onstd);
    ok('R4. real shell, op av1 off again + protection Standard: av01 untouched (op av1 off reaches the shell)', !!offstd && !offstd.err && plain(offstd.top) && plain(offstd.child), offstd);
    ok('R5. no page errors in the real shell tabs', [off, onoff, onstd, offstd].every(r => r && !r.err), [off, onoff, onstd, offstd].map(r => r && r.err));
    const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`);
    process.exitCode = n == R.length ? 0 : 1;
  } catch (e) {
    console.error('FAIL', e && e.stack || e); process.exitCode = 1;
  } finally {
    try { if (p && p.exitCode === null) p.kill('SIGTERM') } catch (e) {}
    try { if (s1) s1.close() } catch (e) {}
    try { if (s2) s2.close() } catch (e) {}
    try { if (xvfb) xvfb.kill('SIGTERM') } catch (e) {}
    try { if (T) fs.rmSync(T, {recursive: true, force: true}) } catch (e) {}
  }
})();
