// 1.6.4 (docs/plan-1.6.4.md Part 20, item 3): File Explorer's Properties › Permissions on the native desktop as Chromium mode has it: in File
// Explorer's window (a page of its own there) the steps Chromium and Lite take (iso/qt/shell2/fsperm164_steps.js), with the same stand-in for
// rudolfd's fs/perm (same_rd.py's, DIR/fsperm), the administrator's prompt over the whole screen; then the Permissions tab of three files as
// a picture, Native's against Chromium's (pxdiff.py, same_t.js's tolerance, shift and limit).
// Run by same_t.sh:   SAME_SCRIPT=fsperm164_t.js SAME_PORT=8748 SAME_DSP=:95 sh same_t.sh OUT
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT, LIMIT = +(process.env.SAME_LIMIT || 2), TOL = +(process.env.SAME_TOL || 32);
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js'), {STEPS} = require('../shell2/fsperm164_steps.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true}); fs.writeFileSync(path.join(D, 'fsperm'), '1');
const FILES = ['mine.txt', 'folder', 'fat.txt'], BOX = {std: {}, nat: {}}, TXT = {std: {}, nat: {}};
const SAYS = "(()=>{const p=[...document.querySelectorAll('.pmpane')].at(-1);return JSON.stringify([[...p.querySelectorAll('select')].map(s=>s.selectedOptions[0].textContent+' of '+[...s.options].map(o=>o.textContent).join('|')).join(', '),[...p.querySelectorAll('.pmwhy,tr,.apnote,.pmmsg,button')].map(e=>e.querySelector('select')?e.cells[0].textContent:e.textContent).join(' / '),[...p.querySelectorAll('input')].map(c=>+c.checked).join('')])})()";
/* another owner chosen, Apply: the administrator's prompt, and where its box is (its password field not focused: no caret) */
const PROMPT = "(()=>{const s=document.querySelector('.pmo');s.value='acct1002';s.dispatchEvent(new Event('change'));document.querySelector('.pma').click();setTimeout(()=>{const e=document.querySelector('.rmodal .ep');e&&e.blur()},700);return 1})()",
  PBOX = "(()=>{const b=document.querySelector('.rmodal .rmbox');if(!b)return null;const r=b.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)})()";
async function standard() {
  ST.state(D, {}, {}); const br = await chromium.launch(), ctx = await br.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(1000); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(3000);
  await p.evaluate(() => wins.slice().forEach(w => w.close())); await p.evaluate(STEPS); await p.evaluate("__perm164files('Ann','Bob')");
  for (const f of FILES) { BOX.std[f] = await p.evaluate("__perm164show('" + f + "')"); await p.mouse.move(W - 40, H - 200); await wait(600); await p.screenshot({path: path.join(OUT, f + '.std-full.png')}); TXT.std[f] = await p.evaluate(SAYS) }
  await p.evaluate("__perm164show('mine.txt')"); await p.evaluate(PROMPT); await wait(1200); BOX.std.prompt = await p.evaluate(PBOX); await p.screenshot({path: path.join(OUT, 'prompt.std-full.png')});
  await br.close();
}
let NP = null, TEV = path.join(D, 'teval');
const nlines = k => { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } };
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2].map(Math.round) };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { const r = await f(); if (r) return r; await wait(200) } return null }
async function ev(js, ms) { const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith('explorer ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR); fs.writeSync(fd, 'explorer ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd); await until(() => got().length > n0, ms || 10000); const r = got()[n0]; return r == null ? null : r.slice(9) }
/* (what a promise gives: kept in the page, then read) */
async function evp(js, ms) { await ev('(()=>{window.__r=null;(async()=>{try{window.__r=JSON.stringify(await ' + js + ')}catch(e){window.__r=JSON.stringify({err:String(e)+" "+String(e&&e.stack)})}if(window.__r==null)window.__r="1"})();return 1})()'); let r = null; await until(async () => { const x = await ev('window.__r'); if (x && x != 'null') r = x; return r }, ms || 60000); return r ? JSON.parse(r) : null }
const client = () => { const l = nlines('client').find(x => / app=explorer /.test(x)); if (!l) return null; const a = l.split(' '); return {x: +a[3], y: +a[4], w: +a[5], h: +a[6]} };
async function native() {
  ST.state(D, {}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} cp.execSync('mkfifo ' + TEV);
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEV, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'}), lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
  NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(4000);
  for (let i = 0; i < 3 && !client(); i++) { const h = nhit('pin explorer'); if (h) xdo('mousemove ' + h.join(' ') + ' click 1'); await until(client, 20000) }
  ok('Native: File Explorer opens in a window of its own', !!client(), nlines('client')); await until(async () => /true/.test(await ev("String(typeof permTabs=='function'&&!!(OA.main&&OA.main.app=='explorer'))")), 20000); await wait(2500);
  await ev(STEPS); const r = await evp('__perm164(' + JSON.stringify('Ann') + ',' + JSON.stringify(PW) + ",'Bob')", 120000);
  for (const [n, c, d] of (r && r.checks) || []) ok('Native: ' + n, c, d); ok('Native: the steps ran to their end (23 checks, as in Chromium)', r && r.checks && r.checks.length == 23, r && (r.err || r.checks.length));
  await until(() => { const c = client(); return c && c.w < W - 100 }, 8000); await wait(1000);
  /* its row's menu, which the shell draws: Properties there, with the mouse */
  const rr = JSON.parse(await ev("(()=>{const r=OA.main.body.querySelector('tr[data-k=\"R:mine.txt\"]').getBoundingClientRect();return JSON.stringify([r.left+60,r.top+r.height/2].map(Math.round))})()")), cw = client();
  xdo('mousemove ' + (cw.x + 1 + rr[0]) + ' ' + (cw.y + 35 + rr[1]) + ' click 3'); const row = await until(() => nlines('cmitem').find(x => x.endsWith('|Properties')), 8000); if (row) { await wait(300); xdo('mousemove ' + row.split(' ').slice(1, 3).join(' ') + ' click 1') }
  const tabs = await until(async () => { const t = await ev("[...document.querySelectorAll('.apw [role=tab]')].map(b=>b.textContent).join()"); return /Perm/.test(t || '') ? t : null }, 8000); ok('Native: Properties from the right-click menu the shell draws: General, Permissions', row && tabs == 'General,Permissions', {row, tabs});
  await evp("__perm164files('Ann','Bob')"); for (const f of FILES) { const b = await evp("__perm164show('" + f + "')"); xdo('mousemove ' + (W - 40) + ' ' + (H - 200)); await wait(900); const c = client(), z = path.join(OUT, f + '.nat-full.png'); cp.execSync('import -window root ' + z, {env: env0}); BOX.nat[f] = b && !b.err && c ? {win: b, client: c} : {err: b}; TXT.nat[f] = await ev(SAYS) }
  /* the administrator's prompt, over the whole screen as on Chromium's desktop (the shell makes the page cover it while a dialog is open) */
  await evp("__perm164show('mine.txt')"); await ev(PROMPT); await until(() => { const c = client(); return c && c.w >= W - 4 }, 10000); await wait(1500);
  cp.execSync('import -window root ' + path.join(OUT, 'prompt.nat-full.png'), {env: env0}); const pb = await evp(PBOX), vw = await ev('innerWidth+" "+innerHeight'); BOX.nat.prompt = {win: pb, client: {x: -1, y: -35}};
  ok('Native: the administrator\'s prompt is over the whole screen, in its middle', vw == W + ' ' + H && Array.isArray(pb) && Math.abs(pb[0] + pb[2] / 2 - W / 2) < 3 && Math.abs(pb[1] + pb[3] / 2 - H / 2) < 3, {pb, vw});
  NP.kill();
}
(async () => {
  try { await standard() } catch (e) { ok('Chromium did the steps', 0, e.stack) }
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  for (const f of [...FILES, 'prompt']) { if (f != 'prompt') ok('the tab of ' + f + ' says the same on both', TXT.std[f] && TXT.std[f] == TXT.nat[f], {std: TXT.std[f], nat: TXT.nat[f]}); const s = BOX.std[f], n = BOX.nat[f]; let d = null;
    /* (the Properties window inside its border: what is behind its corners is each desktop's own; Native's page starts below its frame's title bar, 1 and 35 pixels in) */
    try { const i = ([x, y, w, h]) => [x + 4, y + 4, w - 8, h - 8].join(','); d = JSON.parse(cp.execFileSync('python3', [path.join(__dirname, 'pxdiff.py'), path.join(OUT, f + '.std-full.png'), path.join(OUT, f + '.nat-full.png'), i(s), i([n.client.x + 1 + n.win[0], n.client.y + 35 + n.win[1], n.win[2], n.win[3]]), String(TOL), path.join(OUT, f), '1'], {env: Object.assign({}, process.env, {PXDIFF_AA: '1'})}).toString()) } catch (e) { d = {err: String(e).slice(0, 300)} }
    ok((f == 'prompt' ? 'the administrator\'s prompt' : 'the tab of ' + f) + ' drawn as Chromium draws it (under ' + LIMIT + ' % of its pixels differing' + (d && d.pct !== undefined ? ': ' + d.pct : '') + ')', d && d.pct !== undefined && d.pct <= LIMIT, {d, s, n}) }
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
