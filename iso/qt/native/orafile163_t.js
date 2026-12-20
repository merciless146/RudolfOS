#!/usr/bin/env node
/* Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 22, item 3): a website's file chooser in Oracle is the desktop's own dialog, never
   Chromium's. rudolf-launch (built from iso/sys/rudolf-launch.c) with a real Chromium and a shell of its own (an Isolated Web App
   made here with a test key, mkiwa.py) whose page holds a tab as the shell does (a <controlledframe>) on a stand-in site
   (site.test, 127.0.0.1:8740) with an <input type=file> filling the page, clicked as a person clicks it (xdotool). The desktop's
   side is played here: the question rudolf-launch leaves in the portal's folder is read, and an answer written as rudolfd writes
   it. The account's folders are a folder of the test's (RUDOLF_FC_HOME), the portal's too (RUDOLF_PORTAL_DIR).
     1. accept="image/*" multiple: the question names the site, opens in Pictures, offers the pictures' types, several files;
        two files chosen (one with a space in its name): the site gets both, whole
     2. files outside the account's folders refused: "..", a link out of Pictures, a hidden folder (Downloads/.quarantine), a
        file elsewhere, a folder for a file: the site gets nothing, and the person is told (a notification)
     3. Cancel: the site gets nothing; clicked again, asked again
     4. the page leaves while its question is open: the question is withdrawn
     5. accept=".txt", one file: its type only, no folder chosen for it; a file from Documents
     6. a folder input (webkitdirectory): not asked (Chromium is never able to list a folder handed to it inside a tab): said
     7. the desktop's own page (RUDOLF_FC_DESK) is never intercepted: no question for it
     8. the desktop's Chromium (rudolf-launch without --oracle, the shell in its window): the same question, the same answer
   Both ways rudolf-launch runs; nothing left in the portal's folder when it exits.
     node orafile163_t.js [RUDOLF-LAUNCH]      (needs a display and xdotool: xvfb-run; CHROME: Playwright's Chromium by default) */
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), cp = require('child_process');
const REPO = path.resolve(__dirname, '../../..'), PORT = +process.env.ORAFILE_PORT || 8740, DPORT = PORT + 1;
const T = fs.mkdtempSync(path.join(/\/snap\//.test(process.env.CHROME || '') ? os.homedir() : os.tmpdir(), 'orafile163-'));   /* (the snap reads the home folder, not /tmp) */
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (!c && d !== undefined ? ' - ' + JSON.stringify(d).slice(0, 700) : '')); if (!c) fails++ };
const CHROME = process.env.CHROME || require('playwright').chromium.executablePath();
let LAUNCH = process.argv[2];
if (!LAUNCH) { LAUNCH = path.join(T, 'rudolf-launch'); cp.execFileSync('gcc', ['-O2', '-Wall', '-Werror', '-o', LAUNCH, path.join(REPO, 'iso/sys/rudolf-launch.c')]) }
/* the account's folders, and things that must never be handed over */
const HOME = path.join(T, 'home'), PORTAL = path.join(T, 'portal');
for (const d of ['Desktop', 'Documents', 'Downloads/.quarantine', 'Music', 'Pictures', 'Videos', 'Documents/proj/sub']) fs.mkdirSync(path.join(HOME, d), {recursive: true});
for (const d of ['req', 'resp']) fs.mkdirSync(path.join(PORTAL, d), {recursive: true});
fs.writeFileSync(path.join(HOME, 'Pictures/a.png'), 'PNG-A'.repeat(100)); fs.writeFileSync(path.join(HOME, 'Pictures/b c.jpg'), 'JPG-B'.repeat(7));
fs.writeFileSync(path.join(HOME, 'Documents/n.txt'), 'a note'); fs.writeFileSync(path.join(HOME, 'Documents/proj/x.txt'), 'x'); fs.writeFileSync(path.join(HOME, 'Documents/proj/sub/y.txt'), 'yy');
fs.writeFileSync(path.join(HOME, 'Downloads/.quarantine/bad.png'), 'quarantined'); fs.writeFileSync(path.join(T, 'secret.txt'), 'secret');
fs.symlinkSync(path.join(T, 'secret.txt'), path.join(HOME, 'Pictures/link.png'));
const uri = p => 'file://' + p.split('/').map(encodeURIComponent).join('/');
/* the stand-in site: an input filling the page; what it is given is sent back here */
const GOT = []; let LOADS = [];
const page = (attrs, leave) => `<!doctype html><title>Pick</title><input id=f type=file ${attrs} style="position:fixed;left:0;top:0;width:100vw;height:100vh;opacity:.5">
<script>f.onclick=()=>{fetch('/clicked',{method:'POST'});${leave ? "setTimeout(()=>location='/left',1500)" : ''}};
f.onchange=async()=>{const a=[];for(const x of f.files)a.push({n:x.name,s:x.size,r:x.webkitRelativePath,t:(await x.text()).slice(0,12)});fetch('/got',{method:'POST',body:JSON.stringify(a)})}</script>`;
const PAGES = {'/img': page('accept="image/*" multiple'), '/txt': page('accept=".txt"'), '/leave': page('accept="image/*"', 1), '/dir': page('webkitdirectory'), '/left': '<title>Left</title>left'};
let CLICKS = 0;
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0]; let b = ''; q.on('data', d => b += d); q.on('end', () => {
  if (u == '/got') { try { GOT.push(JSON.parse(b)) } catch (e) { GOT.push(['bad']) } s.end('ok'); return }
  if (u == '/clicked') { CLICKS++; s.end('ok'); return }
  LOADS.push(u); const h = PAGES[u]; s.writeHead(h ? 200 : 404, {'Content-Type': 'text/html'}); s.end(h || 'no') }) }).listen(PORT, '127.0.0.1');
/* the desktop's own page, at its own address: its chooser is its own */
const dsrv = http.createServer((q, s) => { LOADS.push('desk' + q.url); s.writeHead(200, {'Content-Type': 'text/html'}); s.end(page('accept="image/*"')) }).listen(DPORT, '127.0.0.1');
const reqs = () => fs.readdirSync(path.join(PORTAL, 'req')).filter(f => f.endsWith('.json'));
const readReq = f => { try { return JSON.parse(fs.readFileSync(path.join(PORTAL, 'req', f), 'utf8')) } catch (e) { return null } };
async function until(fn, ms) { const t = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t > ms) return null; await wait(150) } }
/* the question for a file dialog (not a notification), once one is there */
const question = ms => until(() => { const f = reqs().find(f => (readReq(f) || {}).kind == 'open'); return f ? {id: f.slice(0, -5), r: readReq(f)} : null }, ms);
/* as rudolfd answers: the answer for the asker, then the question taken away */
function answer(id, obj) { const f = path.join(PORTAL, 'resp', id + '.json'); fs.writeFileSync(f + '.tmp', JSON.stringify(obj)); fs.renameSync(f + '.tmp', f); try { fs.unlinkSync(path.join(PORTAL, 'req', id + '.json')) } catch (e) {} }
const click = (x, y) => cp.execFileSync('xdotool', ['mousemove', String(x), String(y), 'click', '1']);
(async () => {
  const app = path.join(T, 'app'); fs.mkdirSync(path.join(app, '.well-known'), {recursive: true});
  fs.copyFileSync(path.join(REPO, 'iso/shell/icon.png'), path.join(app, 'icon.png'));
  fs.writeFileSync(path.join(app, '.well-known/manifest.webmanifest'), JSON.stringify({name: 'File chooser test', short_name: 'Files', version: '1.0.0',
    start_url: '/', display: 'standalone', icons: [{src: '/icon.png', sizes: '256x256', type: 'image/png'}],
    permissions_policy: {'controlled-frame': ['self'], 'cross-origin-isolated': ['self']}}));
  /* the tab as the shell makes it: a controlledframe filling the window, at the address the window's #... names */
  fs.writeFileSync(path.join(app, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Tab</title><style>html,body{margin:0;height:100%}controlledframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style><body><script src="/tab.js"></script></body>`);
  fs.writeFileSync(path.join(app, 'tab.js'), `const h=decodeURIComponent(location.hash.slice(1)),f=document.createElement('controlledframe');f.setAttribute('partition','persist:web-a1');f.src=h.startsWith('desk')?'http://127.0.0.1:${DPORT}/':'http://site.test:${PORT}/'+(h||'img');document.body.appendChild(f);`);
  const key = path.join(T, 'test.key'), swbn = path.join(T, 'app.swbn');
  const id = cp.execFileSync('python3', [path.join(REPO, 'iso/systools/mkiwa.py'), 'key', key]).toString().trim().split(/\s/)[0];
  cp.execFileSync('python3', [path.join(REPO, 'iso/systools/mkiwa.py'), 'build', app, swbn, key]);
  const env = Object.assign({}, process.env, require('../host/fixtures/chromehome.js')(T), {RUDOLF_TABMEM_DIR: T, RUDOLF_PORTAL_DIR: PORTAL, RUDOLF_FC_HOME: HOME, RUDOLF_FC_DESK: `http://127.0.0.1:${DPORT}`}, process.env.DBG ? {RUDOLF_LAUNCH_DEBUG: '1'} : {});
  for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY']) delete env[k];
  const chromeArgs = prof => [CHROME, '--user-data-dir=' + path.join(T, prof), '--password-store=basic', '--enable-features=IsolatedWebApps,IsolatedWebAppDevMode',
    '--install-isolated-web-app-from-file=' + swbn, '--no-first-run', '--no-default-browser-check', `--host-resolver-rules=MAP *.test 127.0.0.1`]
    .concat(process.getuid && process.getuid() == 0 || !/\/snap\//.test(CHROME) ? ['--no-sandbox'] : []);
  const ctl = path.join(T, 'ctl'); cp.execFileSync('mkfifo', [ctl]);
  const p = cp.spawn(LAUNCH, ['--oracle', ctl, id, ...chromeArgs('oracle')], {env, stdio: ['ignore', 'pipe', 'pipe']}); let err = ''; p.stderr.on('data', d => err += d); p.stdout.on('data', () => {});
  await wait(2500);
  /* one window at a time, at 0,0, 1000 x 700: its page loaded, then clicked in its middle */
  async function open(hash, expect) {
    LOADS = []; const fd = fs.openSync(ctl, fs.constants.O_WRONLY | fs.constants.O_NONBLOCK); fs.writeSync(fd, `open 1000 700 0 0 ${hash}\n`); fs.closeSync(fd);
    const got = await until(() => LOADS.includes(expect), 40000); await wait(2000); return !!got }
  const clickIt = async () => { const c = CLICKS; for (let i = 0; i < 3 && CLICKS == c; i++) { click(500, 380); await until(() => CLICKS > c, 3000) } return CLICKS > c };
  // 1
  ok(await open('img', '/img'), '1. the tab loaded the stand-in site', LOADS);
  ok(await clickIt(), '1. the input was clicked');
  let q = await question(10000);
  ok(q, '1. the click asked the desktop (a question in the portal\'s folder), not Chromium\'s own dialog', reqs());
  if (q) {
    const r = q.r;
    ok(r.from == 'oracle' && r.site == `site.test:${PORT}` && r.kind == 'open' && r.multiple === true && r.directory === false, '1. the question: from Oracle, the site named, open, several files', r);
    ok(r.folder == path.join(HOME, 'Pictures') && ['*.png', '*.jpg', '*.webp', '*.heic'].every(x => r.patterns.includes(x)) && r.title == 'Choose files to upload', '1. ...opens in Pictures, offers the pictures\' types', r);
    ok((fs.statSync(path.join(PORTAL, 'req', q.id + '.json')).mode & 0o777) == 0o600, '1. ...readable by its owner only');
    answer(q.id, {response: 0, uris: [uri(path.join(HOME, 'Pictures/a.png')), uri(path.join(HOME, 'Pictures/b c.jpg'))]});
    const g = await until(() => GOT.length && GOT.shift(), 8000);
    ok(g && g.length == 2 && g[0].n == 'a.png' && g[0].s == 500 && g[0].t == 'PNG-APNG-APN' && g[1].n == 'b c.jpg' && g[1].s == 35, '1. the site got both files, whole', g);
  }
  // 2: refused
  ok(await clickIt(), '2. clicked again');
  q = await question(10000);
  if (q) {
    answer(q.id, {response: 0, uris: [uri(path.join(HOME, 'Pictures/a.png')), 'file://' + path.join(HOME, 'Pictures/../../secret.txt'), uri(path.join(HOME, 'Pictures/link.png')),
      uri(path.join(HOME, 'Downloads/.quarantine/bad.png')), uri(path.join(T, 'secret.txt')), uri(path.join(HOME, 'Documents/proj'))]});
    const g = await until(() => GOT.length && GOT.shift(), 4000);
    ok(!g, '2. any file outside the account\'s folders ("..", a link out, a hidden folder, elsewhere, a folder for a file): nothing given to the site, not even the good one', g);
    const n = await until(() => reqs().map(readReq).find(r => r && r.kind == 'notify'), 4000);
    ok(n && n.title == 'Not uploaded' && /own folders/.test(n.body), '2. ...and the person is told', n);
    for (const f of reqs()) if ((readReq(f) || {}).kind == 'notify') fs.unlinkSync(path.join(PORTAL, 'req', f));
    for (const [bad, why] of [['file://' + path.join(HOME, 'Pictures/../../secret.txt'), '..'], [uri(path.join(HOME, 'Pictures/link.png')), 'a link'], [uri(path.join(HOME, 'Downloads/.quarantine/bad.png')), 'a hidden folder'], [uri(path.join(T, 'secret.txt')), 'elsewhere'], ['file://' + path.join(HOME, 'Pictures') + '//a.png', 'an empty part'], [uri(path.join(HOME, 'Pictures/a.png')) + '%00x', 'a NUL'], ['http://x/a.png', 'not a file']]) {
      await clickIt(); const q2 = await question(10000); if (!q2) { ok(false, '2. asked again for ' + why); continue }
      answer(q2.id, {response: 0, uris: [bad]}); const g2 = await until(() => GOT.length && GOT.shift(), 2500);
      ok(!g2, '2. refused alone: ' + why, g2); for (const f of reqs()) if ((readReq(f) || {}).kind == 'notify') fs.unlinkSync(path.join(PORTAL, 'req', f));
    }
  } else ok(false, '2. asked again');
  // 3: cancel
  ok(await clickIt(), '3. clicked');
  q = await question(10000);
  if (q) { answer(q.id, {response: 1}); ok(!(await until(() => GOT.length && GOT.shift(), 2500)), '3. Cancel: nothing given to the site');
    ok(await clickIt() && !!(await question(10000)), '3. clicked again: asked again'); const q3 = await question(1000); if (q3) answer(q3.id, {response: 1}) }
  else ok(false, '3. asked');
  // 4: the page leaves while its question is open
  ok(await open('leave', '/leave'), '4. a second window loaded a page that leaves after its click');
  ok(await clickIt(), '4. clicked');
  q = await question(10000);
  ok(q, '4. asked', reqs());
  if (q) ok(await until(() => LOADS.includes('/left') && !fs.existsSync(path.join(PORTAL, 'req', q.id + '.json')), 8000), '4. the page left: its question withdrawn', reqs());
  // 5: .txt
  ok(await open('txt', '/txt'), '5. a window with accept=".txt"');
  ok(await clickIt(), '5. clicked');
  q = await question(10000);
  if (q) { ok(q.r.multiple === false && JSON.stringify(q.r.patterns) == '["*.txt"]' && q.r.folder == '' && q.r.title == 'Choose a file to upload', '5. its type only, one file, no folder chosen for it', q.r);
    answer(q.id, {response: 0, uris: [uri(path.join(HOME, 'Documents/n.txt'))]}); const g = await until(() => GOT.length && GOT.shift(), 8000);
    ok(g && g.length == 1 && g[0].n == 'n.txt' && g[0].t == 'a note', '5. the site got the note', g) }
  else ok(false, '5. asked');
  // 6: a folder
  ok(await open('dir', '/dir'), '6. a window with a folder input (webkitdirectory)');
  ok(await clickIt(), '6. clicked');
  q = await question(4000);
  ok(!q, '6. no folder asked for: Chromium cannot be given one inside a tab', q && q.r);
  const n6 = await until(() => reqs().map(readReq).find(r => r && r.kind == 'notify'), 4000);
  ok(n6 && n6.title == "Folders can't be uploaded here" && /choose those instead/.test(n6.body), '6. ...the person is told so', n6);
  for (const f of reqs()) fs.unlinkSync(path.join(PORTAL, 'req', f));
  // 7: the desktop's own page
  ok(await open('desk', 'desk/'), '7. a window with the desktop\'s own page');
  await clickIt(); await wait(3000);
  ok(!reqs().some(f => (readReq(f) || {}).kind == 'open'), '7. its chooser is never taken (no question for it)', reqs().map(readReq));
  cp.spawnSync('xdotool', ['key', 'Escape']);
  p.kill('SIGTERM'); await new Promise(r => { p.on('exit', r); setTimeout(r, 15000) }); await wait(500);
  ok(reqs().length == 0, 'Oracle\'s own Chromium: nothing left in the portal\'s folder when it exits', reqs());
  if (fails) console.log(err.split('\n').filter(l => /rudolf-launch/.test(l)).slice(-15).join('\n'));
  if (process.env.DBG && process.env.DBG.startsWith('/')) fs.writeFileSync(process.env.DBG, err);
  // 8: the desktop's Chromium (no --oracle: the shell opened fullscreen; its page at its default, /img)
  {
    const f0 = fails;
    const p2 = cp.spawn(LAUNCH, [id, ...chromeArgs('kiosk')], {env, stdio: ['ignore', 'ignore', 'pipe']}); let e2 = ''; p2.stderr.on('data', d => e2 += d);
    LOADS = []; ok(await until(() => LOADS.includes('/img'), 40000), '8. the desktop\'s Chromium: the shell\'s tab loaded'); await wait(2500);
    const c = CLICKS; for (let i = 0; i < 3 && CLICKS == c; i++) { click(400, 300); await until(() => CLICKS > c, 3000) }
    q = await question(10000);
    ok(q && q.r.site == `site.test:${PORT}` && q.r.multiple === true, '8. the desktop\'s Chromium: the same question', q && q.r);
    if (q) { answer(q.id, {response: 0, uris: [uri(path.join(HOME, 'Pictures/a.png'))]}); const g = await until(() => GOT.length && GOT.shift(), 8000);
      ok(g && g.length == 1 && g[0].n == 'a.png', '8. the desktop\'s Chromium: the site got the file', g) }
    p2.kill('SIGTERM'); await new Promise(r => { p2.on('exit', r); setTimeout(r, 15000) });
    if (fails > f0) console.log(e2.split('\n').filter(l => /rudolf-launch/.test(l)).slice(-15).join('\n'));
  }
  /* (Chromium's own processes, started here, gone before the test's folder is) */
  await until(() => { try { return !cp.execFileSync('ps', ['-eo', 'args']).toString().split('\n').some(l => l.includes('--user-data-dir=' + T)) } catch (e) { return true } }, 15000);
  srv.close(); dsrv.close(); fs.rmSync(T, {recursive: true, force: true});
  console.log(fails ? `FAIL ${fails}` : 'PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e.stack || e)); try { fs.rmSync(T, {recursive: true, force: true}) } catch (x) {} process.exit(1) });
