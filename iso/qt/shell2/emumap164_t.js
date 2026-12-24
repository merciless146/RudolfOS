// 1.6.4 (docs/plan-1.6.4.md Part 28, items 4b-4c; track C2): Emu's mapping and sticks, with made-up controllers given to the page
// through navigator.getGamepads (as Chromium gives them) and made-up NES programs (qt/emu/nesrom.js; never a game).
// A. every console's default gamepad mapping is the standard layout (pad164.js PAD_STD: A/B/X/Y in their places, the shoulders, the
//    triggers as L2/R2, Select and Start, the d-pad); padStick's round dead zone; padDz, the account's dead zone.
// B. a game's own controls: the Controls window opened from a game names each gamepad button by its place, offers "Use these controls
//    for this game only"; ticked, a remap goes to that game only (another game keeps the console's), and is used at once; unticked,
//    the console's again.
// C. the sticks reach the libretro core (lr_input's axes) through the dead zone: a stick at rest or a small tilt is nothing, a full
//    one is full, half-way past the dead zone is half; the dead zone changed in the Controls window applies at once; the left stick
//    is still the NES's d-pad.
//   node emumap164_t.js CORES-DIR [CHROME]   (CORES-DIR: fceumm.wasm, as rudolfos-library's apps/rudolf-emu/www; build
//   iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), CORES = process.argv[2], PORT = 8607;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const nesRom = require('../emu/nesrom.js'); const G = '/home/rudolf/Games';
const FILES = {[G + '/NES/Made Up P1.nes']: nesRom(), [G + '/NES/Made Up P2.nes']: nesRom(2)};
const it = (name, size, dir) => ({name, dir: !!dir, size, mtime: 1});
const DIRS = {[G + '/NES']: [it('Made Up P1.nes', 24592), it('Made Up P2.nes', 24592), it('Saves', 0, 1), it('States', 0, 1)]};
const api = (a, q) => { const sp = new URLSearchParams(q || '');
  if (a == 'fs/list') return {ok: true, items: DIRS[sp.get('path')] || []};
  if (a == 'games/info') return {ok: true, used: 1000, free: 5e10, persistent: true};
  if (a == 'disks') return {ok: true, disks: []};
  if (a == 'pkg/status') return {ok: true, installed: [{name: 'rudolf-emu', version: '1.2.1'}], available: [], sources: []};
  return {ok: true} };
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); q.resume(); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
    return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  const m = /^\/pkg\/rudolf-emu\/www\/(\w+\.wasm)$/.exec(u);
  if (m && fs.existsSync(path.join(CORES, m[1]))) { s.writeHead(200, {'content-type': 'application/wasm'}); return s.end(fs.readFileSync(path.join(CORES, m[1]))) }
  if (u == '/api/fs/read') { const f = FILES[new URLSearchParams(qs).get('path')]; if (!f) { s.writeHead(404, {'content-type': 'application/json'}); return s.end('{"ok":false,"error":"no such file"}') }
    s.writeHead(200, {'content-type': 'application/octet-stream'}); return s.end(f) }
  if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000);
    s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(api(u.slice(5), qs))) }
  s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[3] || undefined}); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof emuLibrary == 'function' && typeof fs != 'undefined' && fs['C:'], null, {timeout: 30000});
  await p.evaluate(() => { try { svj('bd95setup', 1); svj('bd95emutab', 'all'); svj('bd95emubl', false); svj('bd95emuplayers', {}); localStorage.removeItem('bd95paddz') } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); USER = USER || ACCTS[0]; wins.slice().forEach(w => w.close && w.close());
    elevate = async () => true;
    const id = (n, v, pr) => `${n} (STANDARD GAMEPAD Vendor: ${v} Product: ${pr})`;
    window.__kinds = {X: id('Xbox-style pad (test)', '045e', '028e')};
    window.__pads = [['X', 0]]; window.__press = {}; window.__axes = {};
    navigator.getGamepads = () => { const out = []; for (const [k, index] of window.__pads) out[index] = {index, id: window.__kinds[k], connected: true, mapping: 'standard', timestamp: 1,
      buttons: Array.from({length: 17}, (_, i) => ({pressed: (window.__press[k] || []).includes(i), value: (window.__press[k] || []).includes(i) ? 1 : 0})), axes: (window.__axes[k] || [0, 0, 0, 0]).slice()}; return out } });
  // ---- A
  const a = await p.evaluate(() => { const st = s => { localStorage.removeItem('bd95emuctl:' + s); const c = emuCtl(s); return c.btn.map(b => b + c.pad[b]).join(' ') };
    const r = {snes: st('snes'), ds: st('ds'), nes: st('nes'), md: st('md'), ps1: st('ps1'), std: JSON.stringify(PAD_STD)};
    const P = (x, y, d) => padStick(x, y, d).map(v => Math.round(v * 1000) / 1000).join(',');
    r.stick = [P(0, 0, .15), P(.1, .05, .15), P(1, 0, .15), P(.575, 0, .15), P(0, -.575, .15), P(-1, -1, .15), P(.1, 0, 0)];
    const dz = v => { if (v == null) localStorage.removeItem('bd95paddz'); else svj('bd95paddz', v); return padDz() };
    r.dz = [dz(null), dz(30), dz('x'), dz(90), dz(-5)]; localStorage.removeItem('bd95paddz');
    r.names = [0, 1, 3, 6, 9, 16, 21].map(padBName); return r });
  const dp = 'Up12 Down13 Left14 Right15';
  ok('A1. every console\'s default gamepad mapping is the standard layout: SNES and DS (Nintendo positions), NES, Genesis (A B C on the left, bottom, right), PlayStation (the triggers as L2/R2)',
    a.snes == dp + ' A1 B0 X3 Y2 L4 R5 Start9 Select8' && a.ds == a.snes && a.nes == dp + ' A1 B0 Start9 Select8' && a.md == dp + ' A2 B0 C1 X4 Y3 Z5 Start9 Mode8' &&
    a.ps1 == dp + ' Cross0 Circle1 Square2 Triangle3 L14 R15 L26 R27 L310 R311 Start9 Select8', a);
  ok('A2. the round dead zone: at rest and a small tilt are nothing; full is full; half-way past it is half; a corner reaches both edges; no dead zone: as it is',
    String(a.stick) == ['0,0', '0,0', '1,0', '0.5,0', '0,-0.5', '-1,-1', '0.1,0'].join(), a.stick);
  ok('A3. the account\'s dead zone: 15 % unless set; 30 % kept; nonsense 15 %; held to 0-50 %', String(a.dz) == '0.15,0.3,0.15,0.5,0', a.dz);
  ok('A4. each gamepad button named by its place (not a maker\'s letter)', String(a.names) == 'Bottom face button,Right face button,Top face button,Left trigger,Right middle button,Home button,Button 21', a.names);
  // ---- B
  await p.evaluate(() => emuLibrary()); await wait(1500);
  await p.evaluate(() => wins.filter(w => w.body.classList.contains('emulib')).at(-1).body.querySelector(".eltabs [data-t='nes']").click()); await wait(400);
  const play = async name => { await p.evaluate(n => [...wins.filter(w => w.body.classList.contains('emulib')).at(-1).body.querySelectorAll('.eltile')].find(t => t.title == n).click(), name);
    await p.waitForFunction(() => wins.some(w => w.emuApi), null, {timeout: 20000}).catch(() => {}); await wait(1200) };
  const close = () => p.evaluate(async () => { wins.filter(w => w.emuApi || w.body.classList.contains('emuctlw')).forEach(w => w.close()); await new Promise(r => setTimeout(r, 300)) });
  const hold = (press, axes) => p.evaluate(async ([press, axes]) => { const A = wins.find(w => w.emuApi).emuApi; window.__press = press ? {X: press} : {}; window.__axes = axes ? {X: axes} : {};
    await new Promise(r => setTimeout(r, 150)); for (let i = 0; i < 2; i++) A.step(true); const r = {ports: A.ports().join(' '), sticks: A.sticks()[0].join(' ')};
    window.__press = {}; window.__axes = {}; await new Promise(r => setTimeout(r, 120)); return r }, [press, axes]);
  const ctlWin = () => p.evaluate(async () => { wins.find(w => w.emuApi).body.querySelector('.ectl').click(); await new Promise(r => setTimeout(r, 300)); const W = wins.filter(w => w.body.classList.contains('emuctlw')).at(-1);
    const row = b => W.body.querySelector(`[data-p='${b}']`).textContent, g = W.body.querySelector('.ecgame');
    return {a: row('A'), b: row('B'), game: g ? [g.checked, g.parentNode.textContent.trim()] : null, dz: W.body.querySelector('.ecdzv') && W.body.querySelector('.ecdzv').textContent} });
  const A = 256;
  await play('Made Up P1.nes');
  const w1 = await ctlWin();
  ok('B1. the Controls window opened from a game: A is the right face button, B the bottom one; "Use these controls for this game only (Made Up P1)", off; the dead zone 15 %',
    w1.a == 'Right face button' && w1.b == 'Bottom face button' && w1.game && w1.game[0] === false && w1.game[1] == 'Use these controls for this game only (Made Up P1)' && w1.dz == '15 %', w1);
  const rem = await p.evaluate(async () => { const W = wins.filter(w => w.body.classList.contains('emuctlw')).at(-1), g = W.body.querySelector('.ecgame'); g.checked = true; g.onchange();
    W.body.querySelector("[data-p='A']").click(); window.__press = {X: [3]}; await new Promise(r => setTimeout(r, 300)); window.__press = {};
    const r = {row: W.body.querySelector("[data-p='A']").textContent, ticked: W.body.querySelector('.ecgame').checked, game: ld('bd95emuctl:nes:Made Up P1.nes', null), console: ld('bd95emuctl:nes', null)}; W.close(); return r });
  ok('B2. ticked, A remapped to the top face button: saved for this game only (the console\'s untouched)', rem.row == 'Top face button' && rem.ticked && rem.game && rem.game.pad && rem.game.pad.A == 3 && !(rem.console && rem.console.pad && rem.console.pad.A != null), rem);
  const g1 = [await hold([3]), await hold([1])];
  ok('B3. ...used at once: the top face button is A on port 0, the right one no longer', g1[0].ports == `${A} 0 0 0` && g1[1].ports == '0 0 0 0', g1);
  await close(); await play('Made Up P2.nes');
  const g2 = [await hold([1]), await hold([3])], w2 = await ctlWin();
  ok('B4. another game keeps the console\'s controls (the right face button is A) and its Controls window is not ticked', g2[0].ports == `${A} 0 0 0` && g2[1].ports == '0 0 0 0' && w2.a == 'Right face button' && w2.game && w2.game[0] === false && /Made Up P2/.test(w2.game[1]), {g2, w2});
  await close(); await play('Made Up P1.nes');
  const g3 = await hold([3]), w3 = await ctlWin();
  ok('B5. the first game again: its own controls (the top face button is A), ticked', g3.ports == `${A} 0 0 0` && w3.a == 'Top face button' && w3.game[0] === true, {g3, w3});
  const un = await p.evaluate(() => { const W = wins.filter(w => w.body.classList.contains('emuctlw')).at(-1), g = W.body.querySelector('.ecgame'); g.checked = false; g.onchange();
    const r = {row: W.body.querySelector("[data-p='A']").textContent, game: localStorage.getItem('bd95emuctl:nes:Made Up P1.nes')}; W.close(); return r });
  const g4 = [await hold([1]), await hold([3])];
  ok('B6. unticked: the game\'s own forgotten, the console\'s used again at once', un.row == 'Right face button' && un.game == null && g4[0].ports == `${A} 0 0 0` && g4[1].ports == '0 0 0 0', {un, g4});
  // ---- C
  const c = [await hold(null, [0.1, 0.05, 0, 0]), await hold(null, [1, 0, 0, -1]), await hold(null, [0.575, 0, 0, 0]), await hold(null, [0, 0, -0.1, 0.08])];
  ok('C1. the sticks reach the core (lr_input): a small tilt is nothing, full is full, half-way past the dead zone is half', c[0].sticks == '0 0 0 0' && c[1].sticks == '32767 0 0 -32767' && Math.abs(+c[2].sticks.split(' ')[0] - 16384) <= 1 && c[3].sticks == '0 0 0 0', c);
  const lft = await hold(null, [-1, 0, 0, 0]);
  ok('C2. ...and the left stick is still the NES\'s d-pad (Left on port 0)', lft.ports == '64 0 0 0' && lft.sticks.startsWith('-32767 '), lft);
  await p.evaluate(async () => { wins.find(w => w.emuApi).body.querySelector('.ectl').click(); await new Promise(r => setTimeout(r, 300)); const W = wins.filter(w => w.body.classList.contains('emuctlw')).at(-1), d = W.body.querySelector('.ecdz');
    d.value = '0'; d.dispatchEvent(new Event('input')); window.__dzt = W.body.querySelector('.ecdzv').textContent; W.close() });
  const c0 = await hold(null, [0.1, 0, 0, 0]);
  ok('C3. the dead zone set to 0 % in the Controls window: saved for every controller, and a small tilt reaches the game at once', await p.evaluate(() => ld('bd95paddz', null) === 0 && window.__dzt == '0 %') && c0.sticks == '3277 0 0 0', c0);
  await close();
  const sn = await p.evaluate(() => { const W = emuControls('snes'); const r = [!!W.body.querySelector('.ecdz'), !!W.body.querySelector('.ecgame')]; W.close(); const W2 = emuControls('ps1'); r.push(!!W2.body.querySelector('.ecdz')); W2.close(); return r });
  ok('C4. the dead zone is offered for the libretro consoles (PlayStation), not the SNES; the game-only choice only from a game', String(sn) == 'false,false,true', sn);
  ok('D. no page errors', !errs.length, errs);
  await b.close(); srv.close(); console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1)
})().catch(e => { console.log('FAIL', e.stack); process.exit(1) });
