// 1.6.4 (docs/plan-1.6.4.md Part 28, items 1b-1c; track C2): game controllers on the native desktop as Chromium mode and Lite have
// them (iso/qt/host/pads164_engines.py, the same steps): signed in, File Explorer's window (a page of its own there, WebKitGTK's Gamepad
// API through libmanette) reads desktop/pad164.js's padList and padRead while made-up uhid pads (iso/qt/host/uhidpad164.py) come and go:
// two before the window, two more while it is open, each kind and player, each first button, one pulled out (a gap) and plugged back
// (its player again). Needs sudo (uhid) and udev making the test pads readable (the workflow's rule on GitHub's runner).
// Run by same_t.sh:   SAME_SCRIPT=pads164_t.js SAME_PORT=8612 SAME_DSP=:94 sh same_t.sh OUT
const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT;
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true});
const PADS = {X: ['045e', '028e', 'Xbox-style pad (test)', 'xbox'], P: ['054c', '0ce6', 'PlayStation-style pad (test)', 'playstation'],
  S: ['057e', '20ff', 'Switch-style pad (test)', 'switch'], G: ['1209', '0c2a', 'HID gamepad (test)', 'other']};
const procs = {};
const plug = async k => { const [v, p, n] = PADS[k]; procs[k] = cp.spawn('sudo', ['python3', path.join(__dirname, '../host/uhidpad164.py'), v, p, n], {stdio: 'ignore'}); await wait(1200) };
const unplug = async k => { const p = procs[k]; delete procs[k]; if (!p) return; cp.spawnSync('sudo', ['kill', '-TERM', String(p.pid)]); await new Promise(r => { if (p.exitCode != null) r(); else { p.on('exit', r); setTimeout(r, 8000) } }) };
let NP = null; const TEV = path.join(D, 'teval');
const nlines = k => { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } };
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2].map(Math.round) };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { const r = await f(); if (r) return r; await wait(300) } return null }
async function ev(js, ms) { const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith('explorer ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR); fs.writeSync(fd, 'explorer ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd); await until(() => got().length > n0, ms || 10000); const r = got()[n0]; return r == null ? null : r.slice(9) }
const client = () => { const l = nlines('client').find(x => / app=explorer /.test(x)); if (!l) return null; const a = l.split(' '); return {x: +a[3], y: +a[4], w: +a[5], h: +a[6]} };
/* the page's side, as pads164_engines.py's: padList and padRead every 0.3 s, each pad's first button kept once seen */
const READER = "(()=>{if(window.__p164)return 1;window.__p164={b0:{},l:[]};setInterval(()=>{const l=padList().map(e=>{const r=padRead(e);if(r.b[0])__p164.b0[e.name]=1;return{n:e.name,k:e.kind,p:e.player,s:e.standard,id:e.id,nb:r.b.length}});__p164.l=l},300);return 1})()";
let last = {l: [], b0: []};
/* (a page that did not answer within ev's 10 s gives null: the last answer is kept and it is asked again, until upto's own time is up) */
const read = async () => { const r = await ev("JSON.stringify({l:__p164.l,b0:Object.keys(__p164.b0)})"); try { last = JSON.parse(r) || last } catch (e) {} return last };
const pads = () => last.l, by = n => pads().find(x => x.n == n), names = () => pads().map(x => x.n).sort();
const upto = (f, ms) => until(async () => { await read(); return f() }, ms || 25000);
async function native() {
  ST.state(D, {}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} cp.execSync('mkfifo ' + TEV);
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEV, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'}), lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
  await plug('X'); await plug('P');
  NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(4000);
  for (let i = 0; i < 3 && !client(); i++) { const h = nhit('pin explorer'); if (h) xdo('mousemove ' + h.join(' ') + ' click 1'); await until(client, 20000) }
  ok('Native: File Explorer opens in a window of its own', !!client(), nlines('client'));
  const up = await until(async () => /^1$/.test(await ev("typeof padList=='function'&&typeof padRead=='function'?" + READER + ":0") || ''), 30000);
  ok('Native: the window\'s page reads the pads (padList, padRead)', !!up);
  const two = await upto(() => JSON.stringify(names()) == JSON.stringify([PADS.X[2], PADS.P[2]].sort()));
  ok('Native: 1. the two pads plugged in before the desktop are listed by their own names, with their kinds', two && by(PADS.X[2]).k == 'xbox' && by(PADS.P[2]).k == 'playstation', pads());
  await plug('S'); await plug('G');
  const four = await upto(() => pads().length == 4);
  ok('Native: 2. two more plugged in while it runs: four listed, players 1 to 4, each kind right', four && JSON.stringify(pads().map(x => x.p).sort()) == '[1,2,3,4]' && Object.values(PADS).every(([, , n, k]) => by(n) && by(n).k == k), pads());
  const pl = Object.fromEntries(pads().map(x => [x.n, x.p]));
  const b0 = await upto(() => Object.values(PADS).every(([, , n]) => last.b0.includes(n)), 15000);
  ok('Native: 3. each pad\'s first button read as the standard bottom button, 17 buttons each', b0 && pads().every(x => x.nb >= 17), [last.b0, pads()]);
  console.log('mappings: ' + JSON.stringify(pads().map(x => [x.n, x.s ? 'standard' : 'none', x.id])));
  await unplug('P');
  const gone = await upto(() => pads().length == 3);
  ok('Native: 4. the PlayStation-style pad pulled out: gone, the others keep their players (a gap)', gone && !by(PADS.P[2]) && pads().every(x => pl[x.n] == x.p), [pl, pads()]);
  await plug('P');
  const back = await upto(() => by(PADS.P[2]));
  ok('Native: 5. plugged back in: its player again (' + pl[PADS.P[2]] + ')', back && by(PADS.P[2]).p == pl[PADS.P[2]] && pads().length == 4, [pl, pads()]);
  // 1.6.5 (docs/plan-1.6.5.md Part 16, item 5): a controller with motors (uinputrum165.py), alone: this engine gives no rumble, and none is offered
  for (const k of Object.keys(procs)) await unplug(k);
  await upto(() => !pads().length); cp.spawnSync('sudo', ['modprobe', 'uinput']);
  procs.R = cp.spawn('sudo', ['python3', path.join(__dirname, '../host/uinputrum165.py'), 'Rumble pad (test)', path.join(OUT, 'rumble.log')], {stdio: 'ignore'});
  const r6 = await upto(() => by('Rumble pad (test)')); let va = null; try { va = JSON.parse(await ev("JSON.stringify(padList().map(e=>[e.name,String(e.pad.vibrationActuator),!!rumAct(e)]))")) } catch (e) {}
  console.log('MEASURED: Native with a controller that has motors: ' + JSON.stringify(va));
  ok('Native: 6. a controller with motors is listed and read as any other; this engine gives no rumble, and none is offered (rumAct)', r6 && va && va.length == 1 && va[0][2] === false, va);
  NP.kill();
}
(async () => {
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  for (const k of Object.keys(procs)) await unplug(k);
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
