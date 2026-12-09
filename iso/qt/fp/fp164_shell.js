// 1.6.4 Part 17, item 2 (docs/plan-1.6.4.md): what the fingerprint test page (fptest164.html) gives in Oracle's real tabs: the shell's
// <controlledframe>s, which are not Chromium's own tabs (Playwright's pages, fp164_chromium.js) and read some of the profile's settings
// themselves. A shell of its own (an Isolated Web App made here with a throwaway test key, mkiwa.py) holds four tabs as the shell makes them
// (shell.js makeTab's partitions): an account's ("persist:web-a1") and a private window's (in memory, "web-priv-…"), each on two sites
// (127.0.0.1 and 127.0.0.2). Chromium is started by rudolf-launch, as the session starts it, with Oracle's flags (fp164_chromium.js's
// ORACLE, the session's oracle_chrome), the account's profile kept between two sessions (two starts). The answers are posted to the server
// as shell-MODE-sN-SITE.json (MODE normal or private), for fp164_report.py.
//   node fp164_shell.js PORT OUT [CHROME] [RUDOLF-LAUNCH]   (DISPLAY set; Xvfb; FP_FEATURES and FP_CHROME_FLAGS as fp164_chromium.js)
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const F = require('./fp164_chromium.js');
const [PORT, OUT] = [+process.argv[2], process.argv[3]];
const CHROME = process.argv[4] && process.argv[4] != '-' ? process.argv[4] : require('playwright').chromium.executablePath();
const REPO = path.resolve(__dirname, '../../..'), wait = ms => new Promise(r => setTimeout(r, ms));
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'fp164shell-'));
let LAUNCH = process.argv[5];
if (!LAUNCH) { LAUNCH = path.join(T, 'rudolf-launch'); cp.execFileSync('gcc', ['-O2', '-w', '-o', LAUNCH, path.join(REPO, 'iso/sys/rudolf-launch.c')]) }
const app = path.join(T, 'app'); fs.mkdirSync(path.join(app, '.well-known'), {recursive: true});
fs.copyFileSync(path.join(REPO, 'iso/shell/icon.png'), path.join(app, 'icon.png'));
fs.writeFileSync(path.join(app, 'index.html'), '<!doctype html><meta charset="utf-8"><title>Tabs</title><style>controlledframe{position:absolute;inset:0;width:100%;height:100%;border:0}</style><body><script src="/tabs.js"></script></body>');
fs.writeFileSync(path.join(app, '.well-known/manifest.webmanifest'), JSON.stringify({name: 'Fingerprint tabs', short_name: 'Tabs', version: '1.0.0',
  start_url: '/', display: 'standalone', icons: [{src: '/icon.png', sizes: '256x256', type: 'image/png'}],
  permissions_policy: {'controlled-frame': ['self'], 'cross-origin-isolated': ['self'], camera: ['self'], microphone: ['self']}}));
// (each start posts as session "X", renamed here once it has answered: the bundle is installed once and kept, as the shell is)
fs.writeFileSync(path.join(app, 'tabs.js'), `[['normal','persist:web-a1'],['private','web-priv-fp164']].forEach(([m,part])=>['a','b'].forEach((k,i)=>{
 const f=document.createElement('controlledframe');f.setAttribute('partition',part);f.style.visibility=(m=='private'&&k=='b')?'visible':'hidden';
 document.body.appendChild(f);f.src='http://127.0.0.'+(i+1)+':${PORT}/?post=shell-'+m+'-sX-'+k}));`);
const key = path.join(T, 'test.key');
const id = cp.execFileSync('python3', [path.join(REPO, 'iso/systools/mkiwa.py'), 'key', key]).toString().trim().split(/\s/)[0];
const env = Object.assign({}, process.env); for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'no_proxy', 'NO_PROXY']) delete env[k];
const runs = s => ['normal', 'private'].flatMap(m => ['a', 'b'].map(k => `shell-${m}-s${s}-${k}`)), has = r => fs.existsSync(path.join(OUT, r + '.json'));
(async () => {
  for (const s of [1, 2]) {
    const swbn = path.join(T, 'app.swbn'); if (!fs.existsSync(swbn)) cp.execFileSync('python3', [path.join(REPO, 'iso/systools/mkiwa.py'), 'build', app, swbn, key]);
    const args = [CHROME, '--user-data-dir=' + path.join(OUT, 'profile-shell'), ...F.ORACLE.map(a => a.startsWith('--enable-features=') ? a + ',IsolatedWebAppDevMode' : a),
      ...F.GL, '--install-isolated-web-app-from-file=' + swbn, ...F.EXTRA].concat(process.getuid && process.getuid() == 0 || !/\/snap\//.test(CHROME) ? ['--no-sandbox'] : []);
    for (const r of [...runs(s), ...runs('X')]) try { fs.unlinkSync(path.join(OUT, r + '.json')) } catch (e) {}
    const p = cp.spawn(LAUNCH, [id, ...args], {env, stdio: ['ignore', 'ignore', 'pipe']}); let err = ''; p.stderr.on('data', d => err += d);
    const t0 = Date.now(); while (Date.now() - t0 < 60000 && !runs('X').every(has)) await wait(300);
    runs('X').forEach((r, i) => { if (has(r)) fs.renameSync(path.join(OUT, r + '.json'), path.join(OUT, runs(s)[i] + '.json')); console.log((has(runs(s)[i]) ? 'got ' : 'MISSING ') + runs(s)[i]) });
    if (!runs(s).every(has)) console.log(err.split('\n').filter(l => !/dbus|Fontconfig/i.test(l)).slice(-12).join('\n'));
    p.kill('SIGTERM'); await new Promise(r => { p.on('exit', r); setTimeout(r, 15000) }); await wait(800);
  }
  fs.rmSync(T, {recursive: true, force: true});
})().catch(e => { console.error('FAIL', e); try { fs.rmSync(T, {recursive: true, force: true}) } catch (x) {} process.exit(1) });
