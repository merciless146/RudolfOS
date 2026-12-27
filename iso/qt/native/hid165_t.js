// 1.6.5 (docs/plan-1.6.5.md Part 18, item 1): hidden files shown where they are, on the native desktop as Chromium mode has them: in File Explorer's
// window (a page of its own there) the steps Chromium and Lite take (iso/qt/shell2/hid165_steps.js), with the account's files on the disk
// (fixtures/hid_rd.py); real keys; then the home with its hidden files, and the question, as pictures, Native's against Chromium's (pxdiff.py,
// same_t.js's tolerance and limit), and what each says.
// Run by same_t.sh:   SAME_SCRIPT=hid165_t.js SAME_PORT=8808 SAME_DSP=:98 sh same_t.sh OUT
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT, LIMIT = +(process.env.SAME_LIMIT || 2), TOL = +(process.env.SAME_TOL || 32);
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js'), {STEPS, COUNT} = require('../shell2/hid165_steps.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true}); for (const f of ['diskhome', 'hid']) fs.writeFileSync(path.join(D, f), '1');
/* Ann's files on the disk, C: gone (core25.js CHOME) */
const state = () => { ST.state(D, {}, {}); const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1, chome: 1}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f, JSON.stringify(l)) };
const T = o => fetch(BASE + '/api/test/hid', {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o)});
const BOX = {}, TXT = {};
/* what is on the screen: the question, its buttons and which has the keyboard; the rows, the dimmed ones and the locks */
const SAYS = "(()=>{const b=__hid165q();return JSON.stringify([b.textContent,[...b.querySelectorAll('button')].map(x=>x.textContent+(x===document.activeElement?'*':''))])})()";
const ROWS = "(()=>JSON.stringify([...__hid165win().body.querySelectorAll('.xc tr[data-k]')].map(r=>[r.cells[0].textContent,r.classList.contains('xhid'),r.cells[2].textContent,r.cells[3].textContent])))()";
const RECT = s => "(()=>{const r=" + s + ".getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)})()", LIST = RECT("__hid165win().body.querySelector('.xc')"), ASK = RECT("__hid165q()"), BODY = RECT("__hid165win().body");
let NP = null, TEV = path.join(D, 'teval'), SIZE = null;
const nlines = k => { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } };
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2].map(Math.round) };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { const r = await f(); if (r) return r; await wait(200) } return null }
async function ev(js, ms) { const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith('explorer ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR); fs.writeSync(fd, 'explorer ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd); await until(() => got().length > n0, ms || 10000); const r = got()[n0]; return r == null ? null : r.slice(9) }
async function evp(js, ms) { await ev('(()=>{window.__r=null;(async()=>{try{window.__r=JSON.stringify(await ' + js + ')}catch(e){window.__r=JSON.stringify({err:String(e)+" "+String(e&&e.stack)})}if(window.__r==null)window.__r="1"})();return 1})()'); let r = null; await until(async () => { const x = await ev('window.__r'); if (x && x != 'null') r = x; return r }, ms || 60000); return r ? JSON.parse(r) : null }
const client = () => { const l = nlines('client').find(x => / app=explorer /.test(x)); if (!l) return null; const a = l.split(' '); return {x: +a[3], y: +a[4], w: +a[5], h: +a[6]} };
async function native() {
  await T({reset: true}); state(); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} cp.execSync('mkfifo ' + TEV);
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEV, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'}), lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
  NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(4000);
  for (let i = 0; i < 3 && !client(); i++) { const h = nhit('pin explorer'); if (h) xdo('mousemove ' + h.join(' ') + ' click 1'); await until(client, 20000) }
  ok('Native: File Explorer opens in a window of its own', !!client(), nlines('client')); await until(async () => /true/.test(await ev("String(typeof hidKit=='function'&&!!(OA.main&&OA.main.app=='explorer'))")), 20000); await wait(2500);
  await ev(STEPS); const r = await evp('__hid165()', 560000);
  for (const [n, c, d] of (r && r.checks) || []) ok('Native: ' + n, c, d); ok('Native: the steps ran to their end (' + COUNT + ' checks, as in Chromium)', r && r.checks && r.checks.length == COUNT, r && (r.err || r.checks.length));
  await until(() => { const c = client(); return c && c.w < W - 100 }, 8000); await wait(1000);
  await evp("__hid165show('home')"); xdo('mousemove ' + (W - 40) + ' ' + (H - 200)); await wait(900); const c = client(); cp.execSync('import -window root ' + path.join(OUT, 'hid.nat-home.png'), {env: env0});
  BOX.nat = {client: c, list: await evp(LIST), body: await evp(BODY)}; SIZE = BOX.nat.body; TXT.nat = [await ev(ROWS)];
  xdo('key Delete'); await until(async () => /open/.test(await ev("__hid165q()?'open':'none'")), 6000); await wait(700); cp.execSync('import -window root ' + path.join(OUT, 'hid.nat-ask.png'), {env: env0}); BOX.nat.ask = await evp(ASK); TXT.nat.push(await ev(SAYS));
  xdo('key Escape'); const gone = await until(async () => /none/.test(await ev("__hid165q()?'open':'none'")), 6000); await wait(400);
  xdo('type --delay 80 .to'); await wait(400); xdo('key F2'); await wait(900); xdo('type --delay 80 mine'); xdo('key Return'); const q2 = await until(async () => /mine/.test(await ev("__hid165q()?__hid165q().textContent:''")), 6000); await wait(700); const still = /mine/.test(await ev("__hid165q()?__hid165q().textContent:''")); xdo('key Return');
  const done = await until(async () => { const f = (await (await T({})).json()).files; return f['.mine'] == 'rc' && !('.toolrc' in f) }, 6000);
  ok('Native: a real Esc closes the question; by real keys .to, F2, a name, Enter; the question waits for an Enter of its own; renamed on the disk', gone && q2 && still && done, {gone, q2, still, done});
  NP.kill();
}
async function standard() {
  /* (the scroll bars drawn, as the desktop's Chromium draws them) */
  await T({reset: true}); state(); const br = await chromium.launch({ignoreDefaultArgs: ['--hide-scrollbars']}), ctx = await br.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(1000); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(3000);
  await p.evaluate(() => wins.slice().forEach(w => w.close())); await p.evaluate(STEPS); await p.evaluate("__hid165show('home')");
  /* (the window's contents the size Native's are: its frame is each desktop's own) */
  if (SIZE) await p.evaluate(([w, h]) => { const X = __hid165win(); X.el.style.left = '40px'; X.el.style.top = '30px';   /* (measured again: the window's style size leaves out its border) */
    for (let i = 0; i < 3; i++) { const b = X.body.getBoundingClientRect(), e = X.el.getBoundingClientRect(), sw = parseFloat(X.el.style.width) || e.width, sh = parseFloat(X.el.style.height) || e.height; X.el.style.width = (sw + w - b.width) + 'px'; X.el.style.height = (sh + h - b.height) + 'px' } return 1 }, [SIZE[2], SIZE[3]]);
  await wait(300); await p.evaluate("__hid165show('home')"); await p.mouse.move(W - 40, H - 200); await wait(800); await p.screenshot({path: path.join(OUT, 'hid.std-home.png')}); BOX.std = {list: await p.evaluate(LIST)}; TXT.std = [await p.evaluate(ROWS)];
  await p.keyboard.press('Delete'); await p.waitForFunction(() => __hid165q(), null, {timeout: 9000}); await wait(700); await p.screenshot({path: path.join(OUT, 'hid.std-ask.png')}); BOX.std.ask = await p.evaluate(ASK); TXT.std.push(await p.evaluate(SAYS));
  await br.close();
}
(async () => {
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  try { await standard() } catch (e) { ok('Chromium did the steps', 0, e.stack) }
  ok('both show the same rows: the names, which are dimmed, the locks, the types and sizes', TXT.std && TXT.nat && TXT.std[0] == TXT.nat[0] && /.ssh 🔒/.test(TXT.std[0]), {std: TXT.std, nat: TXT.nat});
  ok('the question says the same on both, the keyboard on Move to Trash', TXT.std && TXT.nat && TXT.std[1] == TXT.nat[1] && /Firefox/.test(TXT.std[1]) && /Move to Trash\*/.test(TXT.std[1]), {std: TXT.std, nat: TXT.nat});
  /* (Native's page starts below its frame's title bar, 1 and 35 pixels in, but takes the whole screen while a question dims it; the question's corners show each desktop's own ground) */
  for (const [w, k, m] of [['the list with its hidden files', 'home', 2], ['the question', 'ask', 12]]) { let d = null; const s = BOX.std && BOX.std[k == 'home' ? 'list' : 'ask'], n = BOX.nat && BOX.nat[k == 'home' ? 'list' : 'ask'];
    try { const i = ([x, y, w, h]) => [x + m, y + m, w - 2 * m, h - 2 * m].join(','), c = BOX.nat.client; d = JSON.parse(cp.execFileSync('python3', [path.join(__dirname, 'pxdiff.py'), path.join(OUT, `hid.std-${k}.png`), path.join(OUT, `hid.nat-${k}.png`), i(s), i(k == 'ask' ? n : [c.x + 1 + n[0], c.y + 35 + n[1], n[2], n[3]]), String(TOL), path.join(OUT, 'hid-' + k), '1'], {env: Object.assign({}, process.env, {PXDIFF_AA: '1'})}).toString()) } catch (e) { d = {err: String(e).slice(0, 300)} }
    ok(w + ', drawn as Chromium draws it (under ' + LIMIT + ' % of its pixels differing' + (d && d.pct !== undefined ? ': ' + d.pct : '') + ')', d && d.pct !== undefined && d.pct <= LIMIT, {d, s, n}) }
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
