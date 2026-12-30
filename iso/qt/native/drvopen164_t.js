// 1.6.4 (docs/plan-1.6.4.md Part 20, "Dual boot and other drives"; track DP): a drive inside this computer opened after the administrator
// prompt on the native desktop as Chromium mode has it: in File Explorer's window (a page of its own there) the steps Chromium and Lite take
// (iso/qt/shell2/drvopen164_steps.js: the sidebar's shields, the prompt, a wrong password, 429, read only and why, open for another sign-in,
// Guest, a sign-out's "remove", and every other place that opens drives), with the same stand-in for rudolfd's disks and mount (same_rd.py's,
// DIR/drives: fixtures/drives_rd.py); then the window with a read-only drive open (its banner) and the drives inside the computer in its
// sidebar, as a picture, Native's against Chromium's (pxdiff.py, same_t.js's tolerance, shift and limit), and what each says.
// Run by same_t.sh:   SAME_SCRIPT=drvopen164_t.js SAME_PORT=8805 SAME_DSP=:90 sh same_t.sh OUT
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT, LIMIT = +(process.env.SAME_LIMIT || 2), TOL = +(process.env.SAME_TOL || 32);
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js'), {STEPS, DP_N} = require('../shell2/drvopen164_steps.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true}); fs.writeFileSync(path.join(D, 'drives'), '1');
const BOX = {}, TXT = {};
/* what the window shows: its address, its sidebar's sections and rows with their shields, the read-only banner, the bar's buttons shown */
const SAYS = "(()=>{const X=__dp164win();return JSON.stringify([X.body.querySelector('.ad').value,[...X.body.querySelectorAll('.xside .xsh,.xside .xsi')].map(r=>r.textContent.trim()+(r.dataset.drvstate?'['+r.dataset.drvstate+']':'')).join(' / '),(X.body.querySelector('.drvro')||{}).textContent,[...X.body.querySelectorAll('.xrb button')].filter(b=>b.style.display!='none').map(b=>b.textContent).join('|')])})()";
const BODY = "(()=>{const r=__dp164win().body.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)})()";
const END = "(async()=>{const s=__dp164win().body.querySelector('.xside');s.scrollTop=0;await new Promise(r=>setTimeout(r,400));return 1})()";
/* (no answer in 240 s, now and then on GitHub, on any branch: which check was the last one done, and what the window shows) */
const HUNG = "JSON.stringify({done:(window.__dp164C||[]).map(c=>c[0].split(/[ .:]/)[0]+(c[1]?'':'!')).join(' '),stat:(__dp164win().body.querySelector('.stat')||{}).textContent,ad:(__dp164win().body.querySelector('.ad')||{}).value,open:[...document.querySelectorAll('.rmodal,.rfpick,.dcdlg,.brdlg,.win')].map(e=>e.className+': '+e.textContent.slice(0,90)),hidden:document.hidden})";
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
  ST.state(D, {}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} cp.execSync('mkfifo ' + TEV);
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEV, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'}), lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
  NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(4000);
  for (let i = 0; i < 3 && !client(); i++) { const h = nhit('pin explorer'); if (h) xdo('mousemove ' + h.join(' ') + ' click 1'); await until(client, 20000) }
  ok('Native: File Explorer opens in a window of its own', !!client(), nlines('client')); await until(async () => /true/.test(await ev("String(typeof drvOpen=='function'&&!!(OA.main&&OA.main.app=='explorer'))")), 20000); await wait(2500);
  await ev(STEPS); const r = await evp('__dp164(' + JSON.stringify('Ann') + ',' + JSON.stringify(PW) + ')', 240000);
  for (const [n, c, d] of (r && r.checks) || []) ok('Native: ' + n, c, d); ok('Native: the steps ran to their end (' + DP_N + ' checks, as in Chromium)', r && r.checks && r.checks.length == DP_N, r ? r.err || r.checks.length : {hung: await ev(HUNG)});
  await until(() => { const c = client(); return c && c.w < W - 100 }, 8000); await wait(1000);
  await evp("(async()=>{wins.filter(w=>w!==__dp164win()).forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());return 1})()"); const b = await evp('__dp164show(' + JSON.stringify('Ann') + ',' + JSON.stringify(PW) + ')', 60000); await evp(END); xdo('mousemove ' + (W - 40) + ' ' + (H - 200)); await wait(900); const c = client(); cp.execSync('import -window root ' + path.join(OUT, 'drives.nat-full.png'), {env: env0});
  BOX.nat = c && b && !b.err ? {body: await evp(BODY), client: c} : {err: b}; TXT.nat = await ev(SAYS); SIZE = BOX.nat.body;
  NP.kill();
}
async function standard() {
  /* (the scroll bars drawn, as the desktop's Chromium draws them) */
  ST.state(D, {}, {}); const br = await chromium.launch({ignoreDefaultArgs: ['--hide-scrollbars']}), ctx = await br.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(1000); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(3000);
  await p.evaluate(() => wins.slice().forEach(w => w.close())); await p.evaluate(STEPS); await p.evaluate('__dp164(' + JSON.stringify('Ann') + ',' + JSON.stringify(PW) + ')'); await p.evaluate("(()=>{wins.filter(w=>w!==__dp164win()).forEach(w=>w.close());document.querySelectorAll('.rmodal').forEach(x=>x.remove());return 1})()"); await p.evaluate('__dp164show(' + JSON.stringify('Ann') + ',' + JSON.stringify(PW) + ')');   /* (the same steps first: the same tabs, the same files) */
  /* (the window's contents the size Native's are: its frame is each desktop's own) */
  if (SIZE) await p.evaluate(([w, h]) => { const X = __dp164win(), b = X.body.getBoundingClientRect(), e = X.el.getBoundingClientRect(); X.el.style.left = '40px'; X.el.style.top = '30px'; X.el.style.width = (e.width + w - b.width) + 'px'; X.el.style.height = (e.height + h - b.height) + 'px'; return 1 }, [SIZE[2], SIZE[3]]);
  await p.evaluate(END); await p.mouse.move(W - 40, H - 200); await wait(800); await p.screenshot({path: path.join(OUT, 'drives.std-full.png')}); BOX.std = await p.evaluate(BODY); TXT.std = await p.evaluate(SAYS);
  await br.close();
}
(async () => {
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  try { await standard() } catch (e) { ok('Chromium did the steps', 0, e.stack) }
  ok('the window says the same on both (its address, its sidebar\'s rows and their shields, the read-only banner, the bar\'s buttons)', TXT.std && TXT.std == TXT.nat, {std: TXT.std, nat: TXT.nat});
  let d = null; const s = BOX.std, n = BOX.nat;
  /* (the window's contents inside its border; Native's page starts below its frame's title bar, 1 and 35 pixels in) */
  try { const i = ([x, y, w, h]) => [x + 4, y + 4, w - 8, h - 8].join(','); d = JSON.parse(cp.execFileSync('python3', [path.join(__dirname, 'pxdiff.py'), path.join(OUT, 'drives.std-full.png'), path.join(OUT, 'drives.nat-full.png'), i(s), i([n.client.x + 1 + n.body[0], n.client.y + 35 + n.body[1], n.body[2], n.body[3]]), String(TOL), path.join(OUT, 'drives'), '1'], {env: Object.assign({}, process.env, {PXDIFF_AA: '1'})}).toString()) } catch (e) { d = {err: String(e).slice(0, 300)} }
  ok('the window with a read-only drive open (its banner) and the shields in its sidebar, drawn as Chromium draws it (under ' + LIMIT + ' % of its pixels differing' + (d && d.pct !== undefined ? ': ' + d.pct : '') + ')', d && d.pct !== undefined && d.pct <= LIMIT, {d, s, n});
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
