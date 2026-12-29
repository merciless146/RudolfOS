// 1.6.5 (docs/plan-1.6.5.md Part 18, item 9): Open in Terminal on the native desktop as Chromium mode has it: in File Explorer's window (a page of its own
// there) the steps Chromium and Lite take (iso/qt/shell2/termat165_steps.js), against the same stand-in (fixtures/hid_rd.py, term_rd.py). There the Terminal
// is another window, so also: the folder comes whole to it (a path of nearly 4,000 bytes too), into the Terminal that is open or a new one, with the
// keyboard; the Command Prompt where there is no Debian; by real keys; the menu's rows the same as Chromium's.
// Run by same_t.sh:   SAME_SCRIPT=termat165_t.js SAME_PORT=8822 SAME_DSP=:108 sh same_t.sh OUT
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT;
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js'), {STEPS, COUNT} = require('../shell2/termat165_steps.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true}); for (const f of ['diskhome', 'hid', 'term']) fs.writeFileSync(path.join(D, f), '1');
const state = () => { ST.state(D, {}, {}); const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1, chome: 1}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f, JSON.stringify(l)) };
const post = (w, o) => fetch(BASE + '/api/test/' + w, {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o || {})}).then(r => r.json());
const ROWS = n => `JSON.stringify((()=>{const was=cmenu;let L=[];cmenu=(x,y,i)=>{L=i.filter(Boolean).map(i=>i=='-'?'-':[i[0],i[2]!==false,i[3]&&i[3].icon||'',i[3]&&i[3].key||''].join('|'))};try{const X=__ta165x(),e=${n ? "[...X.body.querySelectorAll('.xc [data-k]')].find(e=>/Taxes$/.test(e.dataset.k))" : "X.body.querySelector('.xc')"};e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:300,clientY:300}))}finally{cmenu=was}return L})())`;
const TERM = "JSON.stringify((()=>{const u=OA.main&&OA.main.term;if(!u)return null;const c=u.cur();return{tabs:u.tabs().length,kind:c&&c.kind,cwd:c&&c.P?c.P.cwd.join('/'):'',pr:c&&c.P?c.box.querySelector('.pr').textContent:'',has:document.hasFocus()&&OA.main.el.contains(document.activeElement)}})())";
const TXT = {}; let NP = null, TEV = path.join(D, 'teval');
const nlines = k => { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } };
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2].map(Math.round) };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { const r = await f(); if (r) return r; await wait(200) } return null }
async function ev(js, ms, app) { app = app || 'explorer'; const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith(app + ' ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR); fs.writeSync(fd, app + ' ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd); await until(() => got().length > n0, ms || 10000); const r = got()[n0]; return r == null ? null : r.slice(app.length + 1) }
async function evp(js, ms) { await ev('(()=>{window.__r=null;(async()=>{try{window.__r=JSON.stringify(await ' + js + ')}catch(e){window.__r=JSON.stringify({err:String(e)+" "+String(e&&e.stack)})}if(window.__r==null)window.__r="1"})();return 1})()'); let r = null; await until(async () => { const x = await ev('window.__r'); if (x && x != 'null') r = x; return r }, ms || 60000); return r ? JSON.parse(r) : null }
const clients = app => nlines('client').filter(x => x.includes(' app=' + app + ' ')).map(l => { const a = l.split(' '); return {x: +a[3], y: +a[4], w: +a[5], h: +a[6], l} }), client = () => clients('explorer')[0];
const term = async () => { const r = await ev(TERM, 6000, 'terminal'); return r && r[0] == '{' ? JSON.parse(r) : null };
const shot = n => cp.execSync('import -window root ' + path.join(OUT, n), {env: env0});
const shut = async () => { await ev("(OA.main.__force=1,OA.main.close(),1)", 3000, 'terminal'); await until(() => !clients('terminal').length, 10000); await wait(500) };
async function native() {
  await post('hid', {reset: true}); await post('term', {installed: true, zero: true}); state(); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} cp.execSync('mkfifo ' + TEV);
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEV, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'}), lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
  NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(4000);
  for (let i = 0; i < 3 && !client(); i++) { const h = nhit('pin explorer'); if (h) xdo('mousemove ' + h.join(' ') + ' click 1'); await until(client, 20000) }
  ok('Native: File Explorer opens in a window of its own', !!client(), nlines('client')); await until(async () => /true/.test(await ev("String(typeof termAt=='function'&&!!(OA.main&&OA.main.app=='explorer'))")), 20000); await wait(2500);
  await ev(STEPS); const r = await evp('__ta165()', 400000);
  for (const [n, c, d] of (r && r.checks) || []) ok('Native: ' + n, c, d); ok('Native: the steps ran to their end (' + COUNT + ' checks, as in Chromium)', r && r.checks && r.checks.length == COUNT, r && (r.err || r.checks.length));
  const o = (await post('term')).opened.length, t = await term(); ok('Native: one Terminal window for all of them, a tab for each (' + o + ')', clients('terminal').length == 1 && t && t.tabs == o && t.kind == 'linux', {o, t, c: clients('terminal')}); await shut();
  // the longest there may be, to a new Terminal window
  const L = '/persist/accounts/uAnnA1b2' + ('/' + 'é日'.repeat(40)).repeat(19); await post('term', {zero: true}); await ev('(termAt(' + JSON.stringify({d: L}) + '),1)'); let g = await until(async () => { const x = (await post('term')).opened; return x.length && x }, 25000);
  ok('Native: a folder whose path has ' + Buffer.byteLength(L) + ' bytes, whole, in a new Terminal window', g && g.length == 1 && g[0] === L, g && [g.length, Buffer.byteLength(g[0] || '')]); await until(async () => { const t = await term(); return t && t.tabs }, 10000); await shut();
  // no Debian: the Command Prompt, new, then a tab more
  await post('term', {installed: false, zero: true}); await ev('(debStatus(),1)'); await evp("__ta165go(homePath('DOCUMENTS'))"); await ev("(__ta165row('$(reboot)')[1](),1)"); const c1 = await until(async () => { const t = await term(); return t && /reboot/.test(t.cwd) && t }, 25000), n1 = clients('terminal').length;
  await ev("(__ta165row()[1](),1)"); const c2 = await until(async () => { const t = await term(); return t && t.tabs == 2 && /DOCUMENTS$/.test(t.cwd) && t }, 15000); ok('Native: no Debian: the Command Prompt in that folder, in a new window; the next one a tab more in it; Linux is not asked', c1 && c1.kind == 'cmd' && c1.tabs == 1 && /\$\(reboot\)>$/.test(c1.pr) && n1 == 1 && c2 && clients('terminal').length == 1 && !(await post('term')).opened.length, {c1, n1, c2, now: await term()}); await shut();
  // real keys, and the menu as the shell draws it
  await post('term', {installed: true, zero: true}); await ev('(debStatus(),1)'); await evp('__ta165show()'); TXT.nat = [await ev(ROWS(1)), await ev(ROWS(0))]; await evp('__ta165show()'); const c = client(); xdo('mousemove ' + (c.x + c.w - 60) + ' ' + (c.y + 12) + ' click 1'); await wait(500); await ev("(__ta165x().body.querySelector('.xc').focus(),1)"); await wait(300);
  xdo('key shift+F10'); await wait(1200); shot('termat.nat-menu.png'); /* (the shell's menu opens with no row lit, Chromium's by keyboard with the first: one Down more) */ for (let i = 0; i < 3; i++) { xdo('key Down'); await wait(250) } shot('termat.nat-menu2.png'); xdo('key Return'); g = await until(async () => { const x = (await post('term')).opened; return x.length && x }, 20000); await wait(1500); const f = await term(); shot('termat.nat-term.png');
  ok('Native: by real keys alone: Shift+F10 opens the selected folder\'s menu, the arrows, Enter; the Terminal in that folder has the keyboard', g && g.length == 1 && /\/Documents\/Taxes$/.test(g[0]) && f && f.has, {g, f});
  NP.kill();
}
async function standard() {
  await post('hid', {reset: true}); await post('term', {installed: true}); state(); const br = await chromium.launch(), ctx = await br.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(1000); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(3000);
  await p.evaluate(() => wins.slice().forEach(w => w.close())); await p.evaluate(STEPS); await p.evaluate('debStatus()'); await p.evaluate('__ta165show()'); TXT.std = [await p.evaluate(ROWS(1)), await p.evaluate(ROWS(0))]; await br.close();
}
(async () => {
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  try { await standard() } catch (e) { ok('Chromium did the steps', 0, e.stack) }
  ok('the menus have the same rows on both: of a folder, and of the empty part', TXT.std && TXT.nat && TXT.std[0] == TXT.nat[0] && TXT.std[1] == TXT.nat[1] && /Open in Terminal\|true/.test(TXT.std[0]) && /Open in Terminal\|true/.test(TXT.std[1]), TXT);
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
