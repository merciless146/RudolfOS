#!/usr/bin/env node
/* Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 31): Oracle's own Chromium shows one bar. Oracle's windows in Chromium (encrypted
   pages on, Tor windows, Native's Oracle: rudolf-launch --oracle) had Chromium's own strip, with its ⋮ and "Uninstall Rudolf
   OS…", under Rudolf's title bar: the strip Chromium draws for an installed web app's window, which the profile's
   custom_chrome_frame false does not remove. The shell's manifest now asks for an unframed window (display_override "unframed",
   the plan's "borderless", by Chromium 158's name; Isolated Web Apps only) and rudolf-launch grants the shell's origin "window-management",
   which Chromium needs before it gives one, as it grants pointer-lock.
   rudolf-launch (built from iso/sys/rudolf-launch.c) with a real Chromium (Playwright's by default, CHROME otherwise) and the
   repository's own shell (iso/shell, signed here with a test key by mkiwa.py), as the session installs it; Chromium's DevTools
   port (8636 and up, for this test only) reads each window's page:
     1. an Oracle window (rudolf-launch --oracle, "open 800 600 40 40 app=browser", the profile's custom_chrome_frame false as
        Oracle's): no strip above the page: the window less the page is the frame's border alone, the same on every side
     2. the shell's permissions: window-management and pointer-lock granted; camera, microphone, geolocation, notifications and
        clipboard-read still asked (nothing else widens); a website in the shell's tab is not given window-management;
        the manifest's permissions policy and rudolf-launch's grants are exactly the known ones
     3. Chromium mode's desktop (rudolf-launch without --oracle, --kiosk --start-fullscreen): the shell in full screen, the same
        size as with the shell before this change (its manifest without display_override), the desktop page at its top
     (1.6.4 Part 21, item 7, step 3: in 1, the desktop page 28 px down, under the row where Chromium draws its own window buttons)
     node onebar163_t.js      (needs a display: xvfb-run -a -s "-screen 0 1280x800x24"; python3 with cryptography; gcc) */
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), cp = require('child_process');
const REPO = path.resolve(__dirname, '../../..'), PORT = +process.env.ONEBAR_PORT || 8636;
const T = fs.mkdtempSync(path.join(/\/snap\//.test(process.env.CHROME || '') ? os.homedir() : os.tmpdir(), 'onebar163-'));
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0, passes = 0; const ok = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && d !== undefined ? ' - ' + JSON.stringify(d).slice(0, 700) : '')); if (c) passes++; else fails++ };
const CHROME = process.env.CHROME || require('playwright').chromium.executablePath();
const LAUNCH = path.join(T, 'rudolf-launch'); cp.execFileSync('gcc', ['-O2', '-Wall', '-Werror', '-o', LAUNCH, path.join(REPO, 'iso/sys/rudolf-launch.c')]);
const MKIWA = path.join(REPO, 'iso/systools/mkiwa.py');
const MAN = JSON.parse(fs.readFileSync(path.join(REPO, 'iso/shell/.well-known/manifest.webmanifest'), 'utf8'));
/* the shell as the release builds it (a version set), and the shell before this change (no display_override) */
function bundle(name, edit) {
  const d = path.join(T, name); cp.execFileSync('cp', ['-a', path.join(REPO, 'iso/shell'), d]);
  const m = JSON.parse(JSON.stringify(MAN)); m.version = '1.0.0'; edit(m);
  fs.writeFileSync(path.join(d, '.well-known/manifest.webmanifest'), JSON.stringify(m));
  cp.execFileSync('python3', [MKIWA, 'build', d, d + '.swbn', KEY]); return d + '.swbn';
}
const KEY = path.join(T, 'test.key');
const ID = cp.execFileSync('python3', [MKIWA, 'key', KEY]).toString().trim().split(/\s/)[0];
const NOW = bundle('now', () => {}), BEFORE = bundle('before', m => { delete m.display_override });
const env = Object.assign({}, process.env, require('../host/fixtures/chromehome.js')(T));   /* (1.6.4: Chromium's own home, never the real one's Desktop) */
 for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY']) delete env[k];
const SITE = PORT + 3; const srv = http.createServer((q, s) => { s.writeHead(200, {'Content-Type': 'text/html'}); s.end('<!doctype html><title>Site</title>a website') }).listen(SITE, '127.0.0.1');
function chromeArgs(prof, swbn, port) {
  const p = path.join(T, prof); fs.mkdirSync(path.join(p, 'Default'), {recursive: true});
  fs.writeFileSync(path.join(p, 'Default/Preferences'), JSON.stringify({browser: {custom_chrome_frame: false}}));   /* (as Oracle's profile) */
  return [CHROME, '--user-data-dir=' + p, '--password-store=basic', '--enable-features=IsolatedWebApps,IsolatedWebAppDevMode', '--install-isolated-web-app-from-file=' + swbn,
    '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=' + port].concat(process.getuid && process.getuid() == 0 || !/\/snap\//.test(CHROME) ? ['--no-sandbox'] : []);
}
async function cdp(url) {
  const ws = new WebSocket(url); let n = 0; const p = {}; ws.onmessage = m => { const d = JSON.parse(m.data); if (p[d.id]) { p[d.id](d); delete p[d.id] } };
  await Promise.race([new Promise((r, j) => { ws.onopen = r; ws.onerror = j }), wait(15000).then(() => { throw new Error('DevTools did not answer') })]);
  const call = (method, params = {}) => Promise.race([new Promise(r => { p[++n] = r; ws.send(JSON.stringify({id: n, method, params})) }), wait(20000).then(() => ({error: 'no answer: ' + method}))]); call.close = () => ws.close(); return call;
}
async function targets(port) { try { return await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() } catch (e) { return [] } }
async function find(port, pred, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const t = (await targets(port)).find(pred); if (t) return t; await wait(400) } return null }
const SIZES = 'JSON.stringify({iw:innerWidth,ih:innerHeight,ow:outerWidth,oh:outerHeight})';
/* the page's sizes once they stop changing, its display mode, and the permissions the shell's origin has */
async function measure(t) {
  const c = await cdp(t.webSocketDebuggerUrl); let last = '', same = 0;
  for (let i = 0; i < 50 && same < 6; i++) { await wait(400); const v = ((await c('Runtime.evaluate', {expression: SIZES, returnByValue: true})).result || {}).result; const s = v && v.value; if (s && s == last) same++; else { same = 0; last = s } }
  const r = await c('Runtime.evaluate', {awaitPromise: true, returnByValue: true, expression: `(async()=>{const q=async n=>{try{return (await navigator.permissions.query({name:n})).state}catch(e){return 'error:'+e.name}};
    const o={}; for (const n of ['window-management','pointer-lock','camera','microphone','geolocation','notifications','clipboard-read']) o[n]=await q(n);
    return JSON.stringify({url:location.href,sizes:${SIZES},deskTop:(()=>{const d=document.getElementById('desk');return d?Math.round(d.getBoundingClientRect().top):null})(),fullscreen:matchMedia('(display-mode: fullscreen)').matches,standalone:matchMedia('(display-mode: standalone)').matches,perms:o})})()`});
  c.close(); const v = r.result && r.result.result && r.result.result.value; return v ? Object.assign(JSON.parse(v), {sizes: JSON.parse(JSON.parse(v).sizes)}) : {error: r};
}
const isShell = t => t.url.startsWith(`isolated-app://${ID}/`) && (t.type == 'page' || t.type == 'app');   /* (Chromium names an app's window "app" or "page") */
function stop(p) { return new Promise(r => { if (p.exitCode != null) return r(); p.on('exit', r); p.kill('SIGTERM'); setTimeout(() => { try { p.kill('SIGKILL') } catch (e) {} }, 5000) }) }
(async () => {
  /* ---- 2 (static): the manifest's permissions policy and rudolf-launch's grants */
  ok(JSON.stringify(Object.keys(MAN.permissions_policy).sort()) == JSON.stringify(['autoplay', 'camera', 'clipboard-read', 'clipboard-write', 'controlled-frame', 'cross-origin-isolated', 'display-capture', 'fullscreen', 'geolocation', 'gamepad', 'microphone'].sort()),
    "2. the shell's permissions policy is the one it had: nothing added to it", Object.keys(MAN.permissions_policy));
  const src = fs.readFileSync(path.join(REPO, 'iso/sys/rudolf-launch.c'), 'utf8'); const grants = [...src.matchAll(/permission\\":\{\\"name\\":\\"([a-z-]+)\\"\},\\"setting\\":\\"(\w+)/g)].map(m => m[1] + '=' + m[2]).sort();
  ok(JSON.stringify(grants) == JSON.stringify(['pointer-lock=granted', 'window-management=granted']), '2. rudolf-launch grants the shell pointer-lock and window-management, nothing else', grants);
  ok(Array.isArray(MAN.display_override) && MAN.display_override[0] == 'unframed' && MAN.display == 'standalone', "1. the shell's manifest asks for an unframed window (standalone where a Chromium has none)", MAN.display_override);
  /* ---- 1, 2: an Oracle window */
  const ctl = path.join(T, 'ctl'); cp.execFileSync('mkfifo', [ctl]);
  const o = cp.spawn(LAUNCH, ['--oracle', ctl, ID, ...chromeArgs('oracle', NOW, PORT)], {env, stdio: ['ignore', 'pipe', 'pipe']}); let err = ''; o.stderr.on('data', d => err += d); o.stdout.on('data', () => {});
  const keep = fs.openSync(ctl, fs.constants.O_RDWR);   /* (held open: rudolf-launch reads it as rudolf-native writes it) */
  await wait(3000); fs.writeSync(keep, 'open 800 600 40 40 app=browser\n');
  const st = await find(PORT, isShell, 40000);
  const m = st ? await measure(st) : {error: 'no window of the shell', err: err.slice(-600)};
  const s = m.sizes || {}, dh = s.oh - s.ih, dw = s.ow - s.iw;
  ok(st && s.ow > 0 && dh == dw && dh < 20, `1. an Oracle window has no Chromium strip above the page: window ${s.ow}x${s.oh}, page ${s.iw}x${s.ih} (the frame's border alone, ${dw} px across and ${dh} px down)`, m);
  /* (1.6.4 Part 21, item 7, step 3) Chromium still draws its own ─ □ ✕ over the unframed window's top right: the desktop page starts
     28 px down there, the band the native desktop cuts away with Chromium's edge (rudolf-native's oracle_client) */
  ok(m.deskTop === 28, `1. ...and the desktop page starts 28 px down in it, under the row of Chromium's own window buttons (${m.deskTop})`, m);
  ok(m.perms && m.perms['window-management'] == 'granted' && m.perms['pointer-lock'] == 'granted', "2. the shell's origin has window-management and pointer-lock", m.perms);
  ok(m.perms && ['camera', 'microphone', 'geolocation', 'notifications', 'clipboard-read'].every(n => m.perms[n] == 'prompt'), '2. ...and its other permissions are still asked, as before', m.perms);
  /* a website's page in the same Chromium: not given window-management */
  let site = {};
  try {   /* (a tab as the shell makes one: a <controlledframe> ("webview") in the shell's page, on the website) */
    const c0 = await cdp(st.webSocketDebuggerUrl);
    site.set = ((await c0('Runtime.evaluate', {returnByValue: true, expression: `(()=>{const f=document.createElement('controlledframe'); f.setAttribute('partition','persist:web-test'); f.src='http://127.0.0.1:${SITE}/'; document.body.appendChild(f); return 'added'})()`})).result || {}).result; c0.close();
    const t = await find(PORT, t => t.url.startsWith(`http://127.0.0.1:${SITE}/`) && t.type == 'webview', 20000);
    if (!t) site = {set: site.set, error: 'no page of the site', targets: (await targets(PORT)).map(x => x.type + ' ' + x.url)};
    if (t) { const c = await cdp(t.webSocketDebuggerUrl); await wait(800); const r = await c('Runtime.evaluate', {awaitPromise: true, returnByValue: true, expression: `navigator.permissions.query({name:'window-management'}).then(x=>x.state)`}); c.close(); site = {state: r.result && r.result.result && r.result.result.value} }
  } catch (e) { site = {error: String(e && (e.message || e.type) || e)} }
  ok(site.state && site.state != 'granted', `2. a website in Oracle's tab is not given window-management (the shell's origin alone: ${site.state})`, site);
  fs.closeSync(keep); await stop(o);
  /* ---- 3: Chromium mode's desktop, now and before: the shell in full screen, the same size */
  async function desktop(name, swbn, port) {
    const d = cp.spawn(LAUNCH, [ID, ...chromeArgs(name, swbn, port), '--kiosk', '--start-fullscreen'], {env, stdio: ['ignore', 'pipe', 'pipe']}); let e = ''; d.stdout.on('data', () => {}); d.stderr.on('data', x => e += x);
    const t = await find(port, isShell, 40000); const r = t ? await measure(t) : {error: 'no shell window', targets: (await targets(port)).map(x => x.type + ' ' + x.url), exit: d.exitCode, err: e.slice(-500)}; await stop(d); return r;
  }
  const now = await desktop('desk-now', NOW, PORT + 1), before = await desktop('desk-before', BEFORE, PORT + 2);
  ok(now.fullscreen && before.fullscreen, "3. Chromium mode's desktop: the shell in full screen, as before", {now, before});
  ok(now.deskTop === 0 && before.deskTop === 0, `3. ...the desktop page at its top, as before (${now.deskTop})`, {now: now.deskTop, before: before.deskTop});
  ok(now.sizes && before.sizes && JSON.stringify(now.sizes) == JSON.stringify(before.sizes), `3. ...the same size as before this change (${now.sizes && now.sizes.iw}x${now.sizes && now.sizes.ih})`, {now: now.sizes, before: before.sizes});
  srv.close(); try { fs.rmSync(T, {recursive: true, force: true}) } catch (e) {}
  console.log(`${passes}/${passes + fails} passed`); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1) });
