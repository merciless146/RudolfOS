// 1.6.5 (docs/plan-1.6.5.md Part 18, item 2): File Explorer's sidebar on the native desktop as Chromium mode has it: in File Explorer's window (a page of
// its own there) the steps Chromium and Lite take (iso/qt/shell2/xside165_steps.js), then a real mouse and keyboard (xdotool), a menu of more than 24
// lines whole (the shell left out what was past them), and the sidebar as a picture, Native's against Chromium's (pxdiff.py, same_t.js's tolerance and limit).
// Run by same_t.sh:   SAME_SCRIPT=xside165_t.js SAME_PORT=8818 SAME_DSP=:103 sh same_t.sh OUT
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT, LIMIT = +(process.env.SAME_LIMIT || 2), TOL = +(process.env.SAME_TOL || 32);
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js'), {STEPS, COUNT} = require('../shell2/xside165_steps.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true}); for (const f of ['diskhome', 'hid']) fs.writeFileSync(path.join(D, f), '1');
/* Ann's files on the disk, C: gone (core25.js CHOME) */
const state = () => { ST.state(D, {}, {}); const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1, chome: 1}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f, JSON.stringify(l)) };
const T = o => fetch(BASE + '/api/test/hid', {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o)});
const BOX = {}, TXT = {};
/* what the sidebar shows: each heading and row, open or not, marked or not */
const SAYS = "(()=>JSON.stringify([...__xs165win().body.querySelectorAll('.xside .xsh,.xside .xsi,.xside .xsn')].filter(e=>e.offsetHeight).map(e=>[(e.classList.contains('xsh')?'# ':'')+e.textContent,e.getAttribute('aria-expanded'),e.getAttribute('aria-level'),e.classList.contains('on')])))()";
const PANE = "(()=>{const a=__xs165win().body.querySelector('.xside').getBoundingClientRect();return [a.left,a.top,a.width,a.height].map(Math.round)})()";
const BODY = "(()=>{const r=__xs165win().body.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)})()";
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
  ok('Native: File Explorer opens in a window of its own', !!client(), nlines('client')); await until(async () => /true/.test(await ev("String(typeof xsKit=='function'&&!!(OA.main&&OA.main.app=='explorer'))")), 20000); await wait(2500);
  await ev(STEPS); const r = await evp('__xs165()', 240000);
  console.log('ms: ' + JSON.stringify(r && r.ms)); for (const [n, c, d] of (r && r.checks) || []) ok('Native: ' + n, c, d); ok('Native: the steps ran to their end (' + COUNT + ' checks, as in Chromium)', r && r.checks && r.checks.length == COUNT, r && (r.err || r.checks.length));
  await until(() => { const c = client(); return c && c.w < W - 100 }, 8000); await wait(1000);
  /* a real mouse and keyboard, in the window as the desktop gives it them */
  await evp("__xs165show('plain')"); const st = () => evp("(()=>{const X=__xs165win(),a=document.activeElement;return{a:a.dataset.lab||a.className,at:X.body.querySelector('.ad').value,s:X.body.querySelector('.stat').textContent,rows:[...X.body.querySelectorAll('.xside .xsi')].filter(d=>d.offsetHeight).map(d=>d.dataset.lab)}})()");
  const pt = async js => { const r = await evp('(()=>{const e=' + js + ',r=e.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()'), c = client(); return [c.x + 1 + r[0], c.y + 35 + r[1]].map(Math.round) }, click = async (x, y, b) => { xdo('mousemove ' + x + ' ' + y); await wait(200); xdo('click ' + (b || 1)); await wait(700) };
  const row = l => "[...__xs165win().body.querySelectorAll('.xside .xsi')].find(d=>d.dataset.lab=='" + l + "')";
  let k = await pt(row('Documents') + ".querySelector('.xtw')"); await click(...k); let k1 = await st(); ok('Native: a real mouse: \u25b8 opens Documents\' folders, and the window stays where it is', k1 && k1.rows.includes('Taxes') && !/Documents$/.test(k1.at), k1);
  k = await pt(row('Taxes')); await click(...k); k1 = await st(); for (const x of ['F6', 'Right', 'Right', 'Return']) { xdo('key ' + x); await wait(400) } const k2 = await st(); ok('Native: ...a click goes there; a real keyboard: F6, Right, Right and Enter go in', k1 && /Taxes$/.test(k1.at) && k2 && /2025$/.test(k2.at), [k1, k2]);
  await evp("__xs165show('plain')"); k = await pt("__xs165win().body.querySelector('.xc [data-n=\"Projects\"] td')"); const f = await pt("__xs165win().body.querySelector('.xside .xsn')"); xdo('mousemove ' + k.join(' ')); await wait(200); xdo('mousedown 1'); for (let i = 1; i <= 12; i++) { xdo('mousemove ' + k.map((v, j) => Math.round(v + (f[j] - v) * i / 12)).join(' ')); await wait(60) } await wait(300); xdo('mouseup 1'); await wait(900); k1 = await st(); ok('Native: ...a real drag of a folder to Favourites: it is one', k1 && /Added to Favourites: Projects/.test(k1.s) && k1.rows.includes('Projects'), k1);
  /* the menu of an empty place: its last row, past 24 lines, is there (Folder properties) */
  await evp("__xs165show('plain')"); k = await pt("__xs165win().body.querySelector('.xc')"); await click(k[0], k[1] + 60, 3); cp.execSync('import -window root ' + path.join(OUT, 'xside.menu.png'), {env: env0}); const nw = () => evp("(()=>document.querySelectorAll('.win').length)()"), n0 = await nw(); xdo('key Up'); await wait(200); xdo('key Return'); await wait(1200); const n1 = await nw(); ok('Native: the menu of an empty place has every row: its last, Folder properties, opens them', n1 > n0 || nlines('client').some(l => /Properties|props/i.test(l)), {n0, n1, c: nlines('client')}); await evp("(()=>{wins.filter(w=>w!==__xs165win()).forEach(w=>w.close());return 1})()"); await wait(400);
  await evp("__xs165show('tree')"); xdo('mousemove ' + (W - 40) + ' ' + (H - 200)); await wait(900); const c = client(); cp.execSync('import -window root ' + path.join(OUT, 'xside.nat-full.png'), {env: env0});
  BOX.nat = {pane: await evp(PANE), body: await evp(BODY), client: c}; TXT.nat = await ev(SAYS); SIZE = BOX.nat.body;
  NP.kill();
}
async function standard() {
  /* (the scroll bars drawn, as the desktop's Chromium draws them) */
  await T({reset: true}); state(); const br = await chromium.launch({ignoreDefaultArgs: ['--hide-scrollbars']}), ctx = await br.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(1000); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(3000);
  await p.evaluate(() => wins.slice().forEach(w => w.close())); await p.evaluate(STEPS); await p.evaluate('__xs165()');   /* (the same steps first: the same files, the same order) */
  /* (the window's contents the size Native's are: its frame is each desktop's own) */
  if (SIZE) await p.evaluate(([w, h]) => { const X = __xs165win(); X.el.style.left = '40px'; X.el.style.top = '30px';   /* (measured again: the window's style size leaves out its border) */
    for (let i = 0; i < 3; i++) { const b = X.body.getBoundingClientRect(), e = X.el.getBoundingClientRect(), sw = parseFloat(X.el.style.width) || e.width, sh = parseFloat(X.el.style.height) || e.height; X.el.style.width = (sw + w - b.width) + 'px'; X.el.style.height = (sh + h - b.height) + 'px' } return 1 }, [SIZE[2], SIZE[3]]);
  await wait(300); await p.evaluate("__xs165show('tree')"); await p.mouse.move(W - 40, H - 200); await wait(800); await p.screenshot({path: path.join(OUT, 'xside.std-full.png')}); BOX.std = await p.evaluate(PANE); TXT.std = await p.evaluate(SAYS);
  await br.close();
}
(async () => {
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  try { await standard() } catch (e) { ok('Chromium did the steps', 0, e.stack) }
  ok('the sidebar says the same on both: its headings and rows, which are open, which is marked', TXT.std && TXT.std == TXT.nat && /Taxes/.test(TXT.std), {std: TXT.std, nat: TXT.nat});
  /* (Native's page starts below its frame's title bar, 1 and 35 pixels in) */
  for (const [what, name, s, n] of [['the sidebar, folders open in it and a section folded', 'xside', BOX.std, BOX.nat]]) { let d = null;
    try { d = JSON.parse(cp.execFileSync('python3', [path.join(__dirname, 'pxdiff.py'), path.join(OUT, name + '.std-full.png'), path.join(OUT, name + '.nat-full.png'), s.join(','), [n.client.x + 1 + n.pane[0], n.client.y + 35 + n.pane[1], n.pane[2], n.pane[3]].join(','), String(TOL), path.join(OUT, name), '1'], {env: Object.assign({}, process.env, {PXDIFF_AA: '1'})}).toString()) } catch (e) { d = {err: String(e).slice(0, 300)} }
    ok(what + ', drawn as Chromium draws it (under ' + LIMIT + ' % of its pixels differing' + (d && d.pct !== undefined ? ': ' + d.pct : '') + ')', d && d.pct !== undefined && d.pct <= LIMIT, {d, s, n}) }
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
