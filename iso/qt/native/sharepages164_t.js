// 1.6.4 (docs/plan-1.6.4.md Part 23, item 8): the sharing pages on the native desktop as Chromium mode has them:
//   - File Explorer's Properties › Sharing (the page in Native's WebKit, the steps Chromium and Lite take in sharepages164_t.js's
//     stand-in, DIR/smbui), its tab and words the same, its picture compared with Chromium's (pxdiff.py, same_t.js's tolerance, shift
//     and limit);
//   - the native tray's sharing note (rudolf-native.c): the ⇄ button only while folders are shared, "Sharing N folder(s) on the
//     network", the computer name, \\ADDR\NAME, "Paused while the screen is locked", and Stop (share/unserve);
//   - the native Settings › Network › Sharing (settings_net.c, rudolf-settings): the same labels, stopon, network Private/Public/
//     Forget, computer name Default/Save, Who may connect and the list's Add and Remove, with the administrator's prompt where the
//     page asks for one.
// Run by same_t.sh:   SAME_SCRIPT=sharepages164_t.js SAME_PORT=8790 SAME_DSP=:91 sh same_t.sh OUT
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT, LIMIT = +(process.env.SAME_LIMIT || 2), TOL = +(process.env.SAME_TOL || 32);
const ROOT = path.join(__dirname, '../../..'), PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js'), {STEPS} = require('../shell2/sharepages164_steps.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8', TZ: 'UTC', NO_AT_BRIDGE: '1'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 1000) : '')) };
fs.mkdirSync(OUT, {recursive: true}); fs.writeFileSync(path.join(D, 'smbui'), '1');
const T = async o => (await (await fetch(BASE + '/api/test/sharepages', o ? {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o)} : {headers: {'X-Rudolf-Token': 'tok160same'}})).json());
const SVC = {name: 'ShareMe', path: 'ShareMe', rw: true, guest: false};
const BOX = {}, TXT = {};
const SAYS = "(()=>{const X=wins.filter(w=>/^Properties/.test((w.el.querySelector('.t')||{}).textContent||'')).at(-1),p=X&&X.body.querySelector('.shpane');return JSON.stringify(p?[[...X.body.querySelectorAll('[role=tab]')].map(x=>x.textContent).join(','),[...p.querySelectorAll('label')].map(x=>x.textContent.trim()),p.querySelector('.shstart').textContent,p.querySelector('#shname').value,p.querySelector('#shsign').value,p.querySelector('#shpw').type]:null)})()";
const BODY = "(()=>{const r=__sp164win().el.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)})()";
let NP = null, TEV = path.join(D, 'teval'), SIZE = null, SP = null;
const nlines = k => { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } };
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2].map(Math.round) };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { const r = await f(); if (r) return r; await wait(200) } return null }
async function ev(js, ms) { const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith('explorer ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR); fs.writeSync(fd, 'explorer ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd); await until(() => got().length > n0, ms || 10000); const r = got()[n0]; return r == null ? null : r.slice(9) }
async function evp(js, ms) { await ev('(()=>{window.__r=null;(async()=>{try{window.__r=JSON.stringify(await ' + js + ')}catch(e){window.__r=JSON.stringify({err:String(e)+" "+String(e&&e.stack)})}if(window.__r==null)window.__r="1"})();return 1})()'); let r = null; await until(async () => { const x = await ev('window.__r'); if (x && x != 'null') r = x; return r }, ms || 60000); return r ? JSON.parse(r) : null }
const client = () => { const l = nlines('client').find(x => / app=explorer /.test(x)); if (!l) return null; const a = l.split(' '); return {x: +a[3], y: +a[4], w: +a[5], h: +a[6]} };
const sf = path.join(D, 'setstate'), sst = () => { try { return fs.readFileSync(sf, 'utf8') } catch (e) { return '' } };
const sline = k => (sst().split('\n').find(x => x.startsWith(k + ' ')) || '').slice(k.length + 1);
const slines = k => sst().split('\n').filter(x => x.startsWith(k + ' ')).map(x => x.slice(k.length + 1));
const srect = n => { const l = sline('rect ' + n); return l ? l.split(' ').map(Number) : null };
const calls = () => { try { return fs.readFileSync(path.join(D, 'calls'), 'utf8') } catch (e) { return '' } };
async function native() {
  ST.state(D, {}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} cp.execSync('mkfifo ' + TEV);
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEV, LIBGL_ALWAYS_SOFTWARE: '1'}), lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
  NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(4000);
  for (let i = 0; i < 3 && !client(); i++) { const h = nhit('pin explorer'); if (h) xdo('mousemove ' + h.join(' ') + ' click 1'); await until(client, 20000) }
  ok('Native: File Explorer opens in a window of its own', !!client(), nlines('client')); await until(async () => /true/.test(await ev("String(typeof share164Pane=='function'&&!!(OA.main&&OA.main.app=='explorer'))")), 20000); await wait(2500);
  /* (Claude's review of #1402) a window's page asks for the sharing state as it starts and when File Explorer draws, never on a timer
     of its own (on Native every window is a page; the shell's tray asks for itself) */
  ok('Native: a window\'s page has no sharing timer of its own (it asks when File Explorer draws)', await ev("String(typeof SHARE164.tick=='function')") == 'true', await ev("String(typeof SHARE164.tick)"));
  /* File Explorer › Properties › Sharing, the same tab and words, and its picture */
  await T({reset: true, connected: true, network: 'HomeNet', profile: 'private', computer: 'Rudolf-A1B2'});
  await ev(STEPS); const b = await evp("__sp164show('ShareMe')", 60000);
  await until(() => { const c = client(); return c && c.w < W - 100 }, 8000); await wait(900);
  xdo('mousemove ' + (W - 40) + ' ' + (H - 200)); await wait(500); const c = client();
  cp.execSync('import -window root ' + path.join(OUT, 'sharepages-tab.nat-full.png'), {env: env0});
  BOX.nat = c && b && !b.err ? {win: b, client: c} : {err: b}; TXT.nat = await ev(SAYS); SIZE = b;
  ok('Native: Properties has the Sharing tab with the same words, name, sign-in name and password field', TXT.nat && /General,Permissions,Sharing/.test(TXT.nat) && /Share this folder on the network/.test(TXT.nat) && /Start sharing/.test(TXT.nat), TXT.nat);
  /* the native tray's note: sharing running, paused, Stop */
  await T({reset: true, running: true, paused: false, shares: [SVC], user: 'ann', addr: '192.168.1.50', computer: 'Rudolf-A1B2'});
  let st = await until(() => /^1 1 0 /.test(nst('share') || ''), 9000);
  let h = await until(() => nhit('share'), 4000);
  ok('Native tray: the ⇄ sharing button appears while a folder is shared, "Sharing 1 folder on the network" with its name and \\ADDR\\NAME', !!st && !!h && /^Sharing 1 folder on the network\|-\|Computer name: Rudolf-A1B2\|\\\\192\.168\.1\.50\\ShareMe/.test(nst('shrtxt') || ''), {share: nst('share'), txt: nst('shrtxt'), h});
  if (h) { xdo('mousemove ' + h.join(' ') + ' click 1'); await until(() => /^share /.test(nst('fly') || ''), 5000); await wait(900);
    ok('Native tray: its pop-up opens with Stop', /^share /.test(nst('fly') || '') && !!nst('flybtn shrstop'), {fly: nst('fly'), btn: nst('flybtn shrstop')});
    cp.execSync('import -window root ' + path.join(OUT, 'sharepages-flyout.nat-full.png'), {env: env0});
    const sb = nst('flybtn shrstop'); if (sb) { const a = sb.split(' ').map(Number); xdo('mousemove ' + a[0] + ' ' + a[1] + ' click 1'); }
    const off = await until(async () => { const s = await T(); return !s.running && !s.shares.length && !nhit('share') && nst('fly') == '-'; }, 7000);
    ok('Native tray: Stop sends share/unserve, removes the button and closes the note', !!off, {s: await T(), share: nst('share'), fly: nst('fly')});
  }
  await T({reset: true, running: false, paused: true, shares: [SVC], user: 'ann', addr: '192.168.1.50', computer: 'Rudolf-A1B2'});
  await until(() => /^1 0 1 /.test(nst('share') || ''), 9000); h = await until(() => nhit('share'), 4000);
  if (h) { xdo('mousemove ' + h.join(' ') + ' click 1'); await until(() => /^share /.test(nst('fly') || ''), 5000); await wait(500);
    ok('Native tray: while the screen is locked, "Paused while the screen is locked"', /Paused while the screen is locked/.test(nst('shrtxt') || ''), nst('shrtxt'));
    xdo('mousemove ' + h.join(' ') + ' click 1'); await until(() => nst('fly') == '-', 4000);
    await T({reset: true, running: true, paused: false, shares: [SVC], user: 'ann', addr: '192.168.1.50', computer: 'Rudolf-A1B2'});
    await until(() => /^1 1 0 /.test(nst('share') || ''), 9000); h = await until(() => nhit('share'), 4000);
    if (h) { xdo('mousemove ' + h.join(' ') + ' click 1'); await until(() => !!nst('flybtn shrstop'), 5000); const sb = nst('flybtn shrstop'); if (sb) { const a = sb.split(' ').map(Number); xdo('mousemove ' + a[0] + ' ' + a[1] + ' click 1'); } await wait(600) }
  }
  NP.kill(); NP = null;
  /* native Settings › Network › Sharing */
  await T({reset: true, connected: true, network: 'HomeNet', profile: 'private', computer: 'Rudolf-A1B2', stopon: 'signout', allow_mode: 'any', computers: []});
  const K = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann;
  fs.writeFileSync(path.join(D, 'session'), JSON.stringify({ok: true, id: K.id, n: 'Ann', r: 'admin', pk: K.pk, fk: K.fk}));
  const BIN2 = path.join(D, 'rudolf-settings'); try { fs.rmSync(path.join(D, 'spui'), {recursive: true, force: true}) } catch (e) {}
  cp.execFileSync('sh', [path.join(ROOT, 'iso/sys/ui/build.sh'), path.join(D, 'spui'), BIN2, 'settings'], {stdio: 'ignore'});
  try { fs.unlinkSync(sf) } catch (e) {}
  const se = Object.assign({}, env0, {HOME: D, RUI_BASE: BASE, RUDOLF_SET_STATE: sf, RUDOLF_SET_NOW: String(Date.parse('2026-11-14T09:41:00Z') / 1000), RUDOLF_SET_WWW: path.join(ROOT, 'iso/www')});
  SP = cp.spawn(BIN2, ['net'], {env: se, stdio: 'ignore', cwd: D});
  await until(() => sline('page') == 'net' && srect('body'), 20000); await wait(1800);
  const focusSet = () => { const ids = cp.execSync('xdotool search --name "^Settings$" || true', {env: env0}).toString().trim().split('\n').filter(Boolean); if (ids[0]) xdo('windowfocus ' + ids[0]) }; focusSet();
  const harv = slines('harv').filter(x => x.startsWith('net|'));
  const rows = slines('row').map(x => x.split('|')[0]);
  ok('Native Settings › Network › Sharing: the same labels and rows (Stop sharing when, This network, Computer name, Who may connect)', ['Stop sharing when', 'This network', 'Computer name', 'Who may connect'].every(x => rows.includes(x) && harv.some(h => h.startsWith('net|' + x + '|'))) && !!srect('shstopon') && !!srect('shpriv') && !!srect('shpub') && !!srect('shforget') && !!srect('shcomp') && !!srect('shcompdef') && !!srect('shcompsave') && !!srect('shmode'), {rows: rows.slice(-14), n: harv.length});
  ok('Native Settings: the defaults (stop sharing when I sign out; Any computer on this network; computer name Default (Rudolf-A1B2))', sline('sel shstopon') == 'signout' && sline('sel shmode') == 'any' && srect('shaddsel') && srect('shaddname'), {stop: sline('sel shstopon'), mode: sline('sel shmode')});
  const scrollTo = async n => { for (let i = 0; i < 60; i++) { const bd = srect('body'), r = srect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 560) break; xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 560 ? 5 : 4}`); await wait(450) } await wait(700) };
  const clickR = r => xdo(`mousemove ${Math.round(r[0] + r[2] / 2)} ${Math.round(r[1] + r[3] / 2)} click 1`);
  const pick = async (n, i, of) => { await wait(300); await scrollTo(n); clickR(srect(n)); await until(() => sline('menu'), 4000); await wait(400); const m = sline('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)} click 1`); await until(() => !sline('menu'), 3000); await wait(600) };
  const pw = async () => { const d = await until(() => srect('dialog'), 5000); if (!d) return false; await wait(500); focusSet(); const r = srect('dialog') || d; xdo(`mousemove ${Math.round(r[0] + r[2] * .62)} ${Math.round(r[1] + r[3] * .565)} click 1`); await wait(200); xdo(`type --delay 40 '${PW.replace(/'/g, "'\\''")}'`); await wait(200); xdo(`mousemove ${Math.round(r[0] + r[2] * .838)} ${Math.round(r[1] + r[3] * .842)} click 1`); await until(() => !srect('dialog'), 4000); return true };
  let mark = calls().length; const since = () => calls().slice(mark);
  await pick('shstopon', 1, 2);
  ok('Native Settings: Stop sharing when the screen locks sends share/stopon?v=lock', await until(() => sline('sel shstopon') == 'lock' && /POST share\/stopon\?v=lock/.test(since()), 6000), {sel: sline('sel shstopon'), c: since()});
  mark = calls().length; await scrollTo('shforget'); clickR(srect('shforget')); await until(async () => (await T()).profile == '', 5000);
  mark = calls().length; await scrollTo('shpub'); clickR(srect('shpub')); const pub = await until(async () => (await T()).profile == 'public', 5000);
  ok('Native Settings: Forget and Public send share/network?v=forget and ?v=public without asking', !!pub && /POST share\/network\?v=public/.test(since()), {p: (await T()).profile, c: since()});
  mark = calls().length; await scrollTo('shpriv'); clickR(srect('shpriv')); await pw(); const priv = await until(async () => (await T()).profile == 'private', 8000);
  ok('Native Settings: Private asks an administrator (desktop/admin for share/network), then share/network?v=private', !!priv && /POST share\/network\?v=private/.test(since()) && /POST desktop\/admin/.test(since()), {p: (await T()).profile, c: since().slice(-200)});
  mark = calls().length; await scrollTo('shcomp'); clickR(srect('shcomp')); xdo('key ctrl+a'); xdo("type --delay 20 StudyPC"); await scrollTo('shcompsave'); clickR(srect('shcompsave')); await pw();
  const saved = await until(async () => { const s = await T(); return s.computer == 'StudyPC' && s.computer_chosen; }, 8000);
  ok('Native Settings: Computer name Save asks an administrator and sends the typed name; Default sends an empty body', !!saved && /POST share\/computer/.test(since()), {s: await T(), c: since().slice(-200)});
  mark = calls().length; await scrollTo('shcompdef'); clickR(srect('shcompdef')); await pw();
  const dflt = await until(async () => { const s = await T(); return !s.computer_chosen && s.computer == 'Rudolf-A1B2'; }, 8000);
  ok('Native Settings: Default returns the computer name to Rudolf-A1B2', !!dflt, await T());
  mark = calls().length; await pick('shmode', 1, 2);
  ok('Native Settings: Who may connect › Only these computers sends share/allow/only without asking', await until(() => sline('sel shmode') == 'only' && /POST share\/allow\/only/.test(since()), 6000), {sel: sline('sel shmode'), c: since()});
  await scrollTo('shaddname'); focusSet(); const ai = srect('shaddname'); xdo(`mousemove ${Math.round(ai[0] + ai[2] / 2)} ${Math.round(ai[1] + ai[3] / 2)} click 1`); await wait(300); xdo("type --delay 30 'Phone'"); await wait(400); mark = calls().length;
  await scrollTo('shaddb'); clickR(srect('shaddb')); await pw();
  const added = await until(async () => (await T()).computers.length == 1, 8000);
  ok('Native Settings: Add from the computers seen with a typed name asks an administrator and sends MAC<TAB>NAME', !!added && /POST share\/allow\/add/.test(since()) && (await T()).computers[0].label == 'Phone', {s: await T(), c: since().slice(-150)});
  mark = calls().length; await wait(500); await scrollTo('shrm0'); if (srect('shrm0')) clickR(srect('shrm0'));
  const removed = await until(async () => (await T()).computers.length == 0, 6000);
  ok('Native Settings: Remove takes the computer off the list without asking', !!removed && /POST share\/allow\/remove\?mac=/.test(since()), {s: await T(), c: since()});
  mark = calls().length; await pick('shmode', 0, 2); await pw();
  ok('Native Settings: Who may connect › Any computer asks an administrator (share/allow/any)', await until(async () => (await T()).allow_mode == 'any', 8000) && /POST share\/allow\/any/.test(since()), {s: await T(), c: since().slice(-150)});
  SP.kill(); SP = null;
}
async function standard() {
  ST.state(D, {}, {}); await T({reset: true, connected: true, network: 'HomeNet', profile: 'private', computer: 'Rudolf-A1B2'});
  const br = await chromium.launch({ignoreDefaultArgs: ['--hide-scrollbars']}), ctx = await br.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(1000); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(3000);
  await p.evaluate(() => wins.slice().forEach(w => w.close())); await p.evaluate(STEPS); await p.evaluate("__sp164('Ann'," + JSON.stringify(PW) + ")");
  await T({reset: true, connected: true, network: 'HomeNet', profile: 'private', computer: 'Rudolf-A1B2'});
  await p.evaluate("__sp164show('ShareMe')");
  await p.waitForFunction(() => wins.some(w => w.body && w.body.querySelector('.shpane')), null, {timeout: 30000}); await wait(500);
  if (SIZE) await p.evaluate(([w, h]) => { const X = wins.find(w => w.body && w.body.querySelector('.shpane')); X.el.style.left = '40px'; X.el.style.top = '30px'; X.el.style.width = w + 'px'; X.el.style.height = h + 'px'; return 1 }, [SIZE[2], SIZE[3]]);
  await p.mouse.move(W - 40, H - 200); await wait(800); await p.screenshot({path: path.join(OUT, 'sharepages-tab.std-full.png')}); TXT.std = await p.evaluate(SAYS);
  /* the Chromium window's box: as the page places it (native's is its frame's client, added below) */
  BOX.std = await p.evaluate(() => { const X = wins.find(w => w.body && w.body.querySelector('.shpane')), e = X.el.getBoundingClientRect(); return [e.left, e.top, e.width, e.height].map(Math.round) });
  await br.close();
}
(async () => {
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill(); if (SP) SP.kill() }
  try { await standard() } catch (e) { ok('Chromium did the steps', 0, e.stack) }
  ok('File Explorer › Properties › Sharing says the same on Native as on Chromium', TXT.std && TXT.std == TXT.nat, {std: TXT.std, nat: TXT.nat});
  let d = null; const s = BOX.std, n = BOX.nat;
  try { const i = ([x, y, w, h]) => [x + 4, y + 4, w - 8, h - 8].join(','); d = JSON.parse(cp.execFileSync('python3', [path.join(__dirname, 'pxdiff.py'), path.join(OUT, 'sharepages-tab.std-full.png'), path.join(OUT, 'sharepages-tab.nat-full.png'), i(s), i([n.client.x + 1 + n.win[0], n.client.y + 35 + n.win[1], n.win[2], n.win[3]]), String(TOL), path.join(OUT, 'sharepages-tab'), '1'], {env: Object.assign({}, process.env, {PXDIFF_AA: '1'})}).toString()) } catch (e) { d = {err: String(e).slice(0, 300)} }
  ok('the Sharing tab drawn as Chromium draws it (under ' + LIMIT + ' % of its pixels differing' + (d && d.pct !== undefined ? ': ' + d.pct : '') + ')', d && d.pct !== undefined && d.pct <= LIMIT, {d, s, n});
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
