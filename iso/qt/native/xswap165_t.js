// 1.6.5 (docs/plan-1.6.5.md Part 18, item 7, its second half): a name that is there already on a drive, a share and by Upload, on the native desktop
// as Chromium mode has it: in File Explorer's window (a page of its own there) the steps Chromium and Lite take (iso/qt/shell2/xswap165_steps.js),
// against the same stand-in drives (fixtures/xsame_rd.py); real keys; then the question where there is no Trash as a picture, Native's against
// Chromium's (pxdiff.py, same_t.js's tolerance and limit), and what each says.
// Run by same_t.sh:   SAME_SCRIPT=xswap165_t.js SAME_PORT=8807 SAME_DSP=:97 sh same_t.sh OUT
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT, LIMIT = +(process.env.SAME_LIMIT || 2), TOL = +(process.env.SAME_TOL || 32);
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js'), {STEPS, COUNT} = require('../shell2/xswap165_steps.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true}); for (const f of ['diskhome', 'xsame']) fs.writeFileSync(path.join(D, f), '1');
/* Ann's files on the disk, C: gone (core25.js CHOME) */
const state = () => { ST.state(D, {}, {}); const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1, chome: 1}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f, JSON.stringify(l)) };
const T = o => fetch(BASE + '/api/test/xsame', {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o)});
const BOX = {}, TXT = {};
/* what the question says: its heading, the two files, what happens, its answers and which has the keyboard */
const SAYS = "(()=>{const b=__xw165q().body;return JSON.stringify([b.querySelector('h3').textContent,[...b.querySelectorAll('.rpqc')].map(c=>c.textContent),b.querySelector('.rpqm').textContent,b.querySelector('.rpqa').textContent,[...b.querySelectorAll('.rpqb button')].filter(x=>!x.hidden).map(x=>x.textContent+(x===document.activeElement?'*':''))])})()";
const PANE = "(()=>{const r=__xw165q().body.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)})()";
const BODY = "(()=>{const r=__xw165win().body.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)})()";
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
  ok('Native: File Explorer opens in a window of its own', !!client(), nlines('client')); await until(async () => /true/.test(await ev("String(typeof rrAsk=='function'&&!!(OA.main&&OA.main.app=='explorer'))")), 20000); await wait(2500);
  await ev(STEPS); const r = await evp('__xw165()', 900000);
  for (const [n, c, d] of (r && r.checks) || []) ok('Native: ' + n, c, d); ok('Native: the steps ran to their end (' + COUNT + ' checks, as in Chromium)', r && r.checks && r.checks.length == COUNT, r && (r.err || r.checks.length));
  await until(() => { const c = client(); return c && c.w < W - 100 }, 8000); await wait(1000);
  const b = await evp("__xw165show('gone')"); xdo('mousemove ' + (W - 40) + ' ' + (H - 200)); await wait(900); const c = client(); cp.execSync('import -window root ' + path.join(OUT, 'xswap.nat-full.png'), {env: env0});
  BOX.nat = c && b && !b.err ? {pane: await evp(PANE), body: await evp(BODY), client: c} : {err: b}; TXT.nat = await ev(SAYS); SIZE = BOX.nat.body;
  xdo('key Return'); const nx = await until(async () => { const h = await ev("(()=>{const q=__xw165q();return q?q.body.querySelector('h3').textContent:''})()"); return /b.txt/.test(h) && h }, 6000); xdo('key Escape'); const gone = await until(async () => /none/.test(await ev("__xw165q()?'open':'none'")), 6000);
  ok('Native: a real Enter answers it and the next one comes, a real Esc closes it', nx && gone, {nx, gone});
  NP.kill();
}
async function standard() {
  /* (the scroll bars drawn, as the desktop's Chromium draws them) */
  await T({reset: true}); state(); const br = await chromium.launch({ignoreDefaultArgs: ['--hide-scrollbars']}), ctx = await br.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(1000); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(3000);
  await p.evaluate(() => wins.slice().forEach(w => w.close())); await p.evaluate(STEPS); await p.evaluate("__xw165show('gone').then(()=>__xw165shut())");
  /* (the window's contents the size Native's are: its frame is each desktop's own) */
  if (SIZE) await p.evaluate(([w, h]) => { const X = __xw165win(); X.el.style.left = '40px'; X.el.style.top = '30px';   /* (measured again: the window's style size leaves out its border) */
    for (let i = 0; i < 3; i++) { const b = X.body.getBoundingClientRect(), e = X.el.getBoundingClientRect(), sw = parseFloat(X.el.style.width) || e.width, sh = parseFloat(X.el.style.height) || e.height; X.el.style.width = (sw + w - b.width) + 'px'; X.el.style.height = (sh + h - b.height) + 'px' } return 1 }, [SIZE[2], SIZE[3]]);
  await wait(300); await p.evaluate("__xw165show('gone')"); await p.mouse.move(W - 40, H - 200); await wait(800); await p.screenshot({path: path.join(OUT, 'xswap.std-full.png')}); BOX.std = await p.evaluate(PANE); TXT.std = await p.evaluate(SAYS);
  await br.close();
}
(async () => {
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  try { await standard() } catch (e) { ok('Chromium did the steps', 0, e.stack) }
  ok('the question says the same on both: its heading, both files with their sizes and dates, the answers, the keyboard on Keep both', TXT.std && TXT.std == TXT.nat && /“a.txt” is already in In/.test(TXT.std) && /Keep both\*/.test(TXT.std), {std: TXT.std, nat: TXT.nat});
  let d = null; const s = BOX.std, n = BOX.nat;
  /* (what is in the question's window; Native's page starts below its frame's title bar, 1 and 35 pixels in) */
  try { const i = ([x, y, w, h]) => [x + 4, y + 4, w - 8, h - 8].join(','); d = JSON.parse(cp.execFileSync('python3', [path.join(__dirname, 'pxdiff.py'), path.join(OUT, 'xswap.std-full.png'), path.join(OUT, 'xswap.nat-full.png'), i(s), i([n.client.x + 1 + n.pane[0], n.client.y + 35 + n.pane[1], n.pane[2], n.pane[3]]), String(TOL), path.join(OUT, 'xswap'), '1'], {env: Object.assign({}, process.env, {PXDIFF_AA: '1'})}).toString()) } catch (e) { d = {err: String(e).slice(0, 300)} }
  ok('the question, drawn as Chromium draws it (under ' + LIMIT + ' % of its pixels differing' + (d && d.pct !== undefined ? ': ' + d.pct : '') + ')', d && d.pct !== undefined && d.pct <= LIMIT, {d, s, n});
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
