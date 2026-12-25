// 1.6.4 (docs/plan-1.6.4.md Part 21, item 7; task FC-O, 2026-12-24; not F6, which is on Native): one set of window buttons on Oracle's own
// windows in Chromium mode. Run by orabtn164_t.sh (Xvfb, rudolf-display and a private /run).
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process');
const T = process.env.OB_T, OUT = process.env.OB_OUT, REPO = path.resolve(__dirname, '../../..'), WWW = path.join(REPO, 'iso/www'), PORT = 8604;
const [SW, SH] = (process.env.OB_SCREEN || '1920x1080').split('x').map(Number), DPR = +process.env.OB_DPR || 1;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const sh = c => { try { return cp.execSync(c, {stdio: ['ignore', 'pipe', 'ignore']}).toString() } catch (e) { return (e.stdout || '').toString() } };
const rf = f => { try { return fs.readFileSync(f, 'utf8') } catch (e) { return '' } };
const J = {'content-type': 'application/json'}, MT = {'.js': 'text/javascript', '.html': 'text/html', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml'};
let LINK = false;   /* (the development link) */
// ---- the stand-in rudolfd: apps/* and web/strut as rudolfd.c answers them, from and to rudolf-display's own files
const srv = http.createServer((rq, s) => { const [u0, qs] = rq.url.split('?'); const u = decodeURIComponent(u0), q = new URLSearchParams(qs || ''); rq.on('data', () => {}); rq.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(rf(path.join(WWW, 'index.html')).replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};window.__rudolfLsFlush=()=>Promise.resolve();</script>')) }
  if (u.startsWith('/api/')) { const a = u.slice(5), put = o => { s.writeHead(200, J); s.end(JSON.stringify(o)) };
    if (a == 'events/wait') return setTimeout(() => put({ok: true, events: []}), 20000);
    if (a == 'devlink') return put({ok: true, available: true, on: LINK, repo: 'owner/rudolf-devlink', secondsLeft: 3600});
    if (/^(orawin|torwin)\/session$/.test(a)) return put({ok: true, id: 'ann', n: 'Ann', r: 'admin', fk: ''});
    if (a == 'apps/windows') { const m = rf('/run/rudolf/wm').replace(/\n.*/s, ''), sm = /^win ([0-9a-f]+)/.exec(m), shown = sm ? parseInt(sm[1], 16) : 0;
      return put({ok: true, mode: m || 'desktop', windows: rf('/run/rudolf/windows').split('\n').filter(Boolean).map(l => { const f = l.split('\t'); return f.length < 5 ? null : {win: f[0], web: f[1] == '1', shown: parseInt(f[0], 16) == shown, fullscreen: !!(+f[4] & 1), ownbar: !!(+f[4] & 2), class: f[2], instance: f[3], title: f.slice(5).join('\t')} }).filter(Boolean)}) }
    if (a == 'apps/show') { const g = ['x', 'y', 'w', 'h'].map(k => q.get(k)), w = parseInt(q.get('win'), 16).toString(16); fs.writeFileSync('/run/rudolf/wm', g.every(v => /^-?\d+$/.test(v || '')) ? `win ${w} ${g.join(' ')}${q.get('max') == '1' ? ' max' : ''}\n` : `win ${w}\n`); return put({ok: true}) }
    if (a == 'apps/close') { fs.writeFileSync('/run/rudolf/wmcmd', `close ${parseInt(q.get('win'), 16).toString(16)}\n`); return put({ok: true}) }
    if (a == 'apps/desktop') { fs.writeFileSync('/run/rudolf/wm', 'desktop'); return put({ok: true}) }
    if (a == 'web/strut') { fs.writeFileSync('/run/rudolf/strut', `${q.get('side') == 'top' ? 'top' : 'bottom'} ${+q.get('size') || 0}${+q.get('frame') ? ' frame ' + +q.get('frame') : ''}${+q.get('bar') ? ' bar ' + +q.get('bar') : ''}\n`); fs.writeFileSync('/run/rudolf/wm', rf('/run/rudolf/wm') || 'desktop\n'); return put({ok: true}) }
    return put({ok: true}) }
  const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': MT[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
// ---- the X side
const xgeo = id => { const o = sh(`xwininfo -id 0x${id}`); const g = k => +((new RegExp(k + ':\\s+(-?\\d+)')).exec(o) || [])[1]; return o ? [g('Absolute upper-left X'), g('Absolute upper-left Y'), g('Width'), g('Height')] : null };
const xd = c => sh('xdotool ' + c), shot = n => sh(`import -window root ${OUT}/${n}.png`);
// ---- Rudolf's shell as the release builds it, its desktop page this test's
const MKIWA = path.join(REPO, 'iso/systools/mkiwa.py'), KEY = path.join(T, 'test.key'), CHROME = chromium.executablePath();
const ID = cp.execFileSync('python3', [MKIWA, 'key', KEY]).toString().trim().split(/\s/)[0], SB = path.join(T, 'shell');
cp.execFileSync('cp', ['-a', path.join(REPO, 'iso/shell'), SB]);
{ const m = JSON.parse(rf(SB + '/.well-known/manifest.webmanifest')); m.version = '1.0.0'; fs.writeFileSync(SB + '/.well-known/manifest.webmanifest', JSON.stringify(m)); const j = rf(SB + '/shell.js'); fs.writeFileSync(SB + '/shell.js', j.replaceAll('127.0.0.1:8080', '127.0.0.1:' + PORT)) }
cp.execFileSync('python3', [MKIWA, 'build', SB, SB + '.swbn', KEY]);
const env = Object.assign({}, process.env, require('./fixtures/chromehome.js')(T)); for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY']) delete env[k];
function oracle(cls, port, hash) {
  const p = path.join(T, cls), ctl = p + '.ctl'; fs.mkdirSync(p + '/Default', {recursive: true}); cp.execFileSync('mkfifo', [ctl]);
  fs.writeFileSync(p + '/Default/Preferences', JSON.stringify({browser: {custom_chrome_frame: false}}));   /* (as rudolfd's torwin and orawin set it) */
  const k = cp.spawn(path.join(T, 'launch'), ['--oracle', ctl, ID, CHROME, '--class=' + cls, '--user-data-dir=' + p, '--password-store=basic', '--enable-features=IsolatedWebApps,IsolatedWebAppDevMode', '--install-isolated-web-app-from-file=' + SB + '.swbn',
    '--no-first-run', '--no-default-browser-check', '--no-sandbox', '--test-type', '--disable-gpu', '--force-device-scale-factor=' + DPR, '--remote-debugging-port=' + port], {env, stdio: ['ignore', fs.openSync(p + '.log', 'w'), fs.openSync(p + '.err', 'w')]});
  const fd = fs.openSync(ctl, fs.constants.O_RDWR); setTimeout(() => fs.writeSync(fd, `open 0 0 0 0 ${hash}\n`), 3000); return k;
}
(async () => {
  const ctx = await chromium.launchPersistentContext(path.join(T, 'desk'), {headless: false, viewport: null, ignoreDefaultArgs: ['--enable-automation'], env,
    args: ['--class=RudolfDesktop', '--kiosk', '--test-type', '--disable-infobars', '--no-first-run', '--force-device-scale-factor=' + DPR, '--window-position=0,0', `--window-size=${SW},${SH}`, '--disable-gpu']});
  const p = ctx.pages()[0] || await ctx.newPage(); p.on('pageerror', e => console.log('page error: ' + e.message));
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof xfSync == 'function' && typeof lxWinPoll == 'function', null, {timeout: 60000});
  const q = (f, a) => p.evaluate(f, a);
  await q(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); ACCTS = [{n: 'Ann', r: 'admin', h: 'x', id: 'ann'}]; USER = ACCTS[0]; S.accent = '#2563eb'; S.dm = 'light'; themeApply(); applySet(); try { userUI() } catch (e) {} webStrut.last = null; webStrut() });
  const KIDS = [], close = (a, c, t) => a && c && a.length == c.length && a.every((v, k) => Math.abs(v - c[k]) <= (t || 0));
  /* the shell's own page (the window's target): run something in it */
  const cdp = async (port, expr, more) => { const t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(x => x.url.startsWith(`isolated-app://${ID}/`) && (x.type == 'page' || x.type == 'app')); if (!t) throw new Error('no window of the shell');
    const ws = new WebSocket(t.webSocketDebuggerUrl), P = {}; let n = 0; ws.onmessage = m => { const d = JSON.parse(m.data); if (P[d.id]) P[d.id](d) }; await new Promise((r, j) => { ws.onopen = r; ws.onerror = j });
    const call = (method, params) => new Promise(r => { P[++n] = r; ws.send(JSON.stringify({id: n, method, params: params || {}})) });
    try { if (more) return await more(call); const r = await call('Runtime.evaluate', {expression: expr, returnByValue: true}); return r.result && r.result.result && r.result.result.value } finally { ws.close() } };
  /* the frame, and what is on the screen in its inside: the page's part of the window magenta, the shell's band above it green (paint()):
     any other colour is Chromium's (its buttons, its edges) */
  const paint = port => cdp(port, `(()=>{document.getElementById('desk').style.visibility='hidden';const s=document.getElementById('starting');if(s)s.style.display='none';for(const e of[document.documentElement,document.body])e.style.background='linear-gradient(#0f0 28px,#f0f 28px)';return 1})()`);
  const frame = id => q(id => { const F = XF.map.get(id); if (!F) return null; const c = s => { const r = F.W.el.querySelector('.tb ' + s).getBoundingClientRect(), k = devicePixelRatio; return [Math.round((r.left + r.width / 2) * k), Math.round((r.top + r.height / 2) * k)] }, t = F.W.el.querySelector('.tb').getBoundingClientRect(); return {in: xfRect(F), tb: [t.left, t.top, t.width, t.height], mn: c('.mn'), mx: c('.mx'), cl: c('.cl'), dots: !!F.W.el.querySelector('.tbdots'), cls: F.W.el.className, min: F.W.min} }, id);
  const colours = (f, r) => sh(`convert ${OUT}/${f}.png -crop ${r[2]}x${r[3]}+${Math.max(0, r[0])}+${r[1]} +repage -depth 8 -unique-colors txt:- | tail -n +2 | grep -o '#[0-9A-F]\\{6\\}' | sort -u | head -5`).trim().split('\n').join(' ');
  /* (the app's window where the frame's inside is, the cut counted: waited for, a busy computer may take a moment) */
  const settled = async id => { for (let k = 0; k < 40; k++) { const f = await frame(id), g = xgeo(id); if (f && g && g[0] + g[2] >= f.in[0] + f.in[2] && Math.abs(g[1] + g[3] - f.in[1] - f.in[3]) <= 4 && Math.abs(g[3] - f.in[3] - 32) <= 4 && Math.abs(g[2] - f.in[2]) <= 8) return; await wait(150) } };
  const look = async (cls, port, id, name, n) => { await paint(port); await settled(id); const f = await frame(id); xd(`mousemove ${f.in[0] + (f.in[2] >> 1)} ${f.in[1] + (f.in[3] >> 1)}`); await wait(1200);   /* (the pointer off the title bar: its buttons' tooltips) */
    shot(`${cls}-${n}`); const s = JSON.parse(await cdp(port, 'JSON.stringify([innerWidth, innerHeight, document.getElementById("desk").getBoundingClientRect().top])')), t = colours(`${cls}-${n}`, [f.tb[0] + f.tb[2] - 160, f.tb[1] + 2, 150, 8]);
    const c = colours(`${cls}-${n}`, f.in); ok(`${cls}, ${name}: the frame's inside is the page and nothing else (no buttons, band or edge of Chromium's)`, c == '#FF00FF', [c, f.in, xgeo(id)]);
    ok(`${cls}, ${name}: ...the whole page is in it, and Rudolf's title bar above it is whole`, close([s[0], s[1] - s[2]], [f.in[2] / DPR, f.in[3] / DPR], 1) && !/FF00FF|00FF00/.test(t), [s, f.in, t]); return f };
  for (const [cls, port, hash] of [['RudolfOracle', 8605, 'app=browser&enc=1'], ['RudolfTor', 8606, 'app=browser&tor=1']]) {
    const kid = oracle(cls, port, hash); KIDS.push(kid);
    const id = await p.waitForFunction(c => { const w = (LX.wins || []).find(x => x.class == c); return w && XF.map.get(w.win) && w.win }, cls, {timeout: 60000}).then(h => h.jsonValue()).catch(() => '');
    ok(`${cls}: its window is framed by the desktop page`, !!id); if (!id) continue;
    await wait(6000); shot(cls + '-0'); await paint(port); await wait(500);
    let f = await look(cls, port, id, 'maximized', 1);
    ok(`${cls}: one set of buttons, _ □ ✕, and no ⋮ for a bar of its own`, !f.dots && !/xffull/.test(f.cls), f);
    xd(`mousemove ${f.mx[0]} ${f.mx[1]} click 1`); await wait(1800); f = await look(cls, port, id, 'restored by its □', 2);
    ok(`${cls}: ...its □ did restore it`, !/\bmax\b/.test(f.cls), f.cls);
    const x = f.tb[0] + 150, y = f.tb[1] + 12; xd(`mousemove ${x} ${y} mousedown 1`); for (let k = 1; k <= 8; k++) { xd(`mousemove ${x + k * 30} ${y + k * 20}`); await wait(60) } xd('mouseup 1'); await wait(1200);
    const f2 = await look(cls, port, id, 'dragged by its title bar', 3); ok(`${cls}: ...it moved`, f2.in[0] - f.in[0] == 240 && f2.in[1] - f.in[1] == 160, [f.in, f2.in]);
    await q(id => { const e = XF.map.get(id).W.el; e.style.width = '1000px'; e.style.height = '700px' }, id); await wait(1200); f = await look(cls, port, id, 'sized', 4);
    /* a website's full screen, as rudolf-launch does it (Browser.setWindowBounds): the whole screen, nothing cut; and back */
    const bounds = st => cdp(port, '', async c => { const w = (await c('Browser.getWindowForTarget')).result; await c('Browser.setWindowBounds', {windowId: w.windowId, bounds: {windowState: st}}) });
    await bounds('fullscreen'); await wait(8000);   /* (Chromium's own "To exit full screen" goes after some seconds) */
    shot(cls + '-5'); const g = xgeo(id), c5 = colours(cls + '-5', [0, 0, SW, SH]);
    ok(`${cls}, full screen: the whole screen, nothing cut away and no buttons`, close(g, [0, 0, SW, SH]) && /^#00FF00 #FF00FF$/.test(c5), [g, c5]);
    await bounds('normal'); await wait(2500); f = await look(cls, port, id, 'back from full screen', 6);
    xd(`mousemove ${f.mn[0]} ${f.mn[1]} click 1`); await wait(900); ok(`${cls}: its _ minimizes it`, (await frame(id)).min); await q(id => XF.map.get(id).W.focus(), id); await wait(1200); f = await look(cls, port, id, 'back from the taskbar', 7);
    /* (F4) the development link's banner: the maximized frame and the app start below it */
    LINK = true; await q(() => devlPoll()); f = await look(cls, port, id, 'the development link\'s banner comes', 80); ok(`${cls}: ...it came down with the desktop`, f.tb[1] >= 26, f.tb); xd(`mousemove ${f.mx[0]} ${f.mx[1]} click 1`); await wait(1800); f = await look(cls, port, id, 'maximized below the development link\'s banner', 8);
    ok(`${cls}: ...below the banner`, /\bmax\b/.test(f.cls) && f.tb[1] >= 26, f); LINK = false; await q(() => devlPoll()); await wait(1200); f = await look(cls, port, id, 'the link ended', 9); ok(`${cls}: ...at the desktop's top again`, f.tb[1] < 3, f.tb);
    xd(`mousemove ${f.cl[0]} ${f.cl[1]} click 1`); let gone = false; for (let k = 0; k < 40 && !gone; k++) { await wait(250); gone = !(await frame(id)) } ok(`${cls}: its ✕ closes it`, gone);
  }
  KIDS.forEach(k => { try { k.kill() } catch (e) {} }); await ctx.close(); await wait(1500);
  /* ---- the desktop itself as the session starts it: the shell in full screen, without Chromium's buttons */
  { const d = path.join(T, 'desk2'), k = cp.spawn(path.join(T, 'launch'), [ID, CHROME, '--class=RudolfDesktop', '--kiosk', '--start-fullscreen', '--user-data-dir=' + d, '--password-store=basic', '--enable-features=IsolatedWebApps,IsolatedWebAppDevMode', '--install-isolated-web-app-from-file=' + SB + '.swbn', '--no-first-run', '--no-default-browser-check', '--no-sandbox', '--test-type', '--disable-infobars', '--disable-gpu', '--force-device-scale-factor=' + DPR, '--remote-debugging-port=8607'], {env, stdio: 'ignore'}); KIDS.push(k);
    let up = false; for (let i = 0; i < 80 && !up; i++) { await wait(500); up = await paint(8607).catch(() => false) } await wait(4000); shot('desktop'); await paint(8607).catch(() => 0); await wait(600); shot('desktop-painted');
    const c = colours('desktop-painted', [0, 0, SW, SH]); ok('Chromium mode\'s desktop: the shell fills the screen, no window buttons of Chromium\'s over it (nor over a maximized Oracle)', c == '#00FF00 #FF00FF', c); k.kill() }
  console.log(`${R.filter(Boolean).length}/${R.length} passed`); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1) });
