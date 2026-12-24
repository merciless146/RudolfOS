// 1.6.4 (docs/plan-1.6.4.md Part 28, items 4e-4g; track C2): Emu by controller, with made-up controllers given to the page through
// navigator.getGamepads (as Chromium gives them) and made-up NES programs (qt/emu/nesrom.js; never a game).
// A. the menu by controller: Home opens it, paused, the first entry marked and the controller's hint shown; the d-pad moves; the
//    bottom face button selects (save state), the game goes on and the button that closed the menu does not reach the game until it
//    is let go; Home again closes it; the right face button goes back.
// B. Select and Start held together (nothing else) for 0.3 s open it, and while held they do not reach the game; with A and B too (a
//    game's soft reset) they do, and no menu.
// C. the slot (left and right on its row; the save and load entries follow), an empty slot said, fast forward on and off, quit.
// D. hot-plug: player 2's controller lost is said in the toolbar (no pause); a newcomer's place said; player 1's lost pauses the game
//    with the message, and its return (same controller, another index) goes on; a key goes on with the keyboard.
// E. the on-screen pad (a touch screen): hidden while a controller is connected, also one only the system knows (PAD_SYS, as rudolfd's
//    events give it before a press), shown again when the last one goes.
//   node emumenu164_t.js CORES-DIR [CHROME]   (CORES-DIR: fceumm.wasm, as rudolfos-library's apps/rudolf-emu/www; build
//   iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), CORES = process.argv[2], PORT = 8608;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const nesRom = require('../emu/nesrom.js'); const G = '/home/rudolf/Games';
const FILES = {[G + '/NES/Made Up P1.nes']: nesRom(), [G + '/NES/Made Up P2.nes']: nesRom(2)};
const it = (name, size, dir) => ({name, dir: !!dir, size, mtime: 1});
const DIRS = {[G + '/NES']: [it('Made Up P1.nes', 24592), it('Made Up P2.nes', 24592), it('Saves', 0, 1), it('States', 0, 1)]};
const api = (a, q) => { const sp = new URLSearchParams(q || '');
  if (a == 'fs/list') return {ok: true, items: DIRS[sp.get('path')] || []};
  if (a == 'games/info') return {ok: true, used: 1000, free: 5e10, persistent: true};
  if (a == 'disks') return {ok: true, disks: []};
  if (a == 'pkg/status') return {ok: true, installed: [{name: 'rudolf-emu', version: '1.2.0'}], available: [], sources: []};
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
  await p.evaluate(() => { try { svj('bd95setup', 1); svj('bd95emutab', 'all'); svj('bd95emubl', false); svj('bd95emuplayers', {}) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); USER = USER || ACCTS[0]; wins.slice().forEach(w => w.close && w.close());
    elevate = async () => true;
    const id = (n, v, pr) => `${n} (STANDARD GAMEPAD Vendor: ${v} Product: ${pr})`;
    window.__kinds = {X: id('Xbox-style pad (test)', '045e', '028e'), P: id('PlayStation-style pad (test)', '054c', '0ce6'), S: id('Switch-style pad (test)', '057e', '2009')};
    window.__pads = []; window.__press = {};
    window.__set = list => { window.__pads = list.map(([k, index]) => ({k, index})) };
    navigator.getGamepads = () => { const out = []; for (const d of window.__pads) out[d.index] = {index: d.index, id: window.__kinds[d.k], connected: true, mapping: 'standard', timestamp: 1,
      buttons: Array.from({length: 17}, (_, i) => ({pressed: (window.__press[d.k] || []).includes(i), value: (window.__press[d.k] || []).includes(i) ? 1 : 0})), axes: [0, 0, 0, 0]}; return out } });
  await p.evaluate(() => emuLibrary()); await wait(1500);
  await p.evaluate(() => wins.filter(w => w.body.classList.contains('emulib')).at(-1).body.querySelector(".eltabs [data-t='nes']").click()); await wait(400);
  const play = async name => { await p.evaluate(n => [...wins.filter(w => w.body.classList.contains('emulib')).at(-1).body.querySelectorAll('.eltile')].find(t => t.title == n).click(), name);
    await p.waitForFunction(() => wins.some(w => w.emuApi), null, {timeout: 20000}).catch(() => {}); await wait(1200) };
  /* press (pad k's buttons), let the page's own frames see it, and read what Emu shows */
  const st = () => p.evaluate(() => { const W = wins.find(w => w.emuApi); if (!W) return {gone: true}; const A = W.emuApi, m = W.body.querySelector('.emumenu');
    return {open: A.menuOpen(), paused: A.paused(), sel: A.menuSel(), lost: !!A.lost(), hint: !!m.querySelector('.emumbox p'), text: m.hidden ? '' : m.textContent, msg: W.body.querySelector('.emsg').textContent, ports: A.ports().join(' '), slot: W.body.querySelector('.eslot').value, pad: A.padShown()} });
  const press = async (pr, ms) => { await p.evaluate(pr => { window.__press = pr }, pr); await wait(ms || 150); const r = await st(); return r };
  const free = async () => { await p.evaluate(() => { window.__press = {} }); await wait(150) };
  const tap = async (k, btns) => { await press({[k]: btns}); await free(); return st() };
  const step = () => p.evaluate(() => { const A = wins.find(w => w.emuApi).emuApi; for (let i = 0; i < 2; i++) A.step(true); return A.ports().join(' ') });
  const A = 256;
  await p.evaluate(() => __set([['X', 0], ['P', 1]]));
  await play('Made Up P1.nes');
  // ---- A
  const a1 = await tap('X', [16]);
  ok('A1. Home opens the menu, paused, its first entry (Resume) marked, the controller\'s hint shown', a1.open && a1.paused && a1.sel == 'res' && a1.hint && /Save state 1/.test(a1.text) && /Fast forward: off/.test(a1.text) && /Close the game/.test(a1.text), a1);
  const a2 = await tap('P', [13]);
  ok('A2. the d-pad (any player\'s) moves down to Save state', a2.sel == 'ss' && a2.open, a2);
  const a3 = await press({X: [0]}); await wait(300); const a3p = await step(); await free(); const a3q = await step(); await wait(200);
  ok('A3. the bottom face button selects: state 1 saved, the menu closed and the game on; the held button does not reach the game until let go', !a3.open && !a3.paused && /State 1 saved/.test(a3.msg) && a3p == '0 0 0 0' && a3q == '0 0 0 0', {a3, a3p, a3q});
  const a3b = await press({X: [0]}); const a3r = await step(); await free();
  ok('A4. ...pressed again after letting go: it reaches the game (B on port 0)', a3r == '1 0 0 0', a3r);
  await tap('X', [16]); const a5 = await tap('X', [16]);
  ok('A5. Home again closes the menu and the game goes on', !a5.open && !a5.paused, a5);
  await tap('X', [16]); const a6 = await tap('X', [1]);
  ok('A6. the right face button goes back', !a6.open && !a6.paused, a6);
  // ---- B
  const b1 = await press({X: [8, 9]}, 100); const b1p = await step(); await wait(350); const b2 = await st(); await free();
  ok('B1. Select and Start held together: not reaching the game (port 0 empty), and after 0.3 s the menu opens (no hint wanted from the mouse: the controller\'s shown)', !b1.open && b1p == '0 0 0 0' && b2.open && b2.paused && b2.hint, {b1, b1p, b2});
  await tap('X', [1]);
  const b3 = await press({X: [0, 1, 8, 9]}, 450); const b3p = await step(); await free();
  ok('B2. Select, Start, A and B together (a game\'s soft reset): all reach the game, no menu', !b3.open && b3p == String(1 + 4 + 8 + 256) + ' 0 0 0', {b3, b3p});
  const b4 = await press({P: [9]}, 100); const b4p = await step(); await free();
  ok('B3. Start alone still reaches the game (player 2\'s, port 1)', !b4.open && b4p == '0 8 0 0', {b4, b4p});
  // ---- C
  await tap('X', [16]); await tap('X', [13]); await tap('X', [13]); const c1 = await tap('X', [13]);
  ok('C1. down to the slot entry', c1.sel == 'slot' && /Slot ◀ 1 ▶/.test(c1.text), c1);
  const c2 = await tap('X', [15]); const c3 = await tap('X', [14]); await tap('X', [14]); const c4 = await st();
  ok('C2. right: slot 2 (the toolbar\'s slot too, the save and load entries follow); left twice: slot 9, round', c2.slot == '2' && /Save state 2/.test(c2.text) && /Load state 2/.test(c2.text) && c3.slot == '1' && c4.slot == '9' && c4.open, {c2, c3, c4});
  await tap('X', [12]); const c5 = await tap('X', [0]);
  ok('C3. Load state 9 (empty): said, the menu closed', !c5.open && /Slot 9 is empty/.test(c5.msg), c5);
  await tap('X', [16]); for (let i = 0; i < 4; i++) await tap('X', [13]); const c6 = await st(); const c7 = await tap('X', [0]); const ff = await p.evaluate(() => wins.find(w => w.emuApi).emuApi);
  await tap('X', [16]); const c8 = await st(); for (let i = 0; i < 4; i++) await tap('X', [13]); const c9 = await tap('X', [0]);
  ok('C4. fast forward: on from the menu (said), the menu then says "on"; off again', c6.sel == 'ff' && /Fast forward on/.test(c7.msg) && /Fast forward: on/.test(c8.text) && /Fast forward off/.test(c9.msg), {c6, c7, c8, c9});
  // ---- D
  await p.evaluate(() => __set([['X', 0]])); await wait(250); const d1 = await st();
  ok('D1. player 2\'s controller unplugged: said in the toolbar, the game goes on', /Player 2's controller was disconnected/.test(d1.msg) && !d1.paused && !d1.lost, d1);
  await p.evaluate(() => __set([['X', 0], ['S', 2]])); await wait(250); const d2 = await st();
  ok('D2. a newcomer takes the first place not kept for one that went (player 3: player 2\'s is kept for its return, item 4a), said', /Player 3: Switch-style pad \(test\)/.test(d2.msg), d2);
  await p.evaluate(() => __set([['S', 2]])); await wait(250); const d3 = await st();
  const d3h = await tap('X', [16]);
  ok('D3. player 1\'s controller unplugged: paused, "Player 1\'s controller was disconnected: reconnect it, or press a key"; another player\'s Home does not open the menu over it', d3.lost && d3.paused && /Player 1's controller was disconnected/.test(d3.text) && /press a key to go on with the keyboard/.test(d3.text) && d3h.lost && !/Resume/.test(d3h.text), {d3, d3h});
  await p.evaluate(() => __set([['S', 2], ['X', 5]])); await wait(250); const d4 = await st(); const d4p = await press({X: [1]}); const d4q = await step(); await free();
  ok('D4. it comes back (another index): player 1 again, the game goes on, said', !d4.lost && !d4.paused && !d4.open && /Player 1's controller is back/.test(d4.msg) && d4q == `${A} 0 0 0`, {d4, d4q});
  await p.evaluate(() => __set([['S', 2]])); await wait(250); const d5 = await st();
  await p.evaluate(() => { const W = wins.find(w => w.emuApi); W.body.dispatchEvent(new KeyboardEvent('keydown', {code: 'KeyZ', bubbles: true})); W.body.dispatchEvent(new KeyboardEvent('keyup', {code: 'KeyZ', bubbles: true})) }); await wait(150); const d6 = await st();
  ok('D5. lost again; a key goes on with the keyboard', d5.lost && !d6.lost && !d6.paused && !d6.open && /keyboard/.test(d6.msg), {d5, d6});
  // ---- E
  await p.evaluate(() => { const W = wins.find(w => w.emuApi); W.body.querySelector('.emust').dispatchEvent(new Event('touchstart')) }); await wait(200); const e1 = await st();
  ok('E1. a touch with a controller connected: the on-screen pad stays hidden', !e1.pad, e1);
  await p.evaluate(() => __set([])); await wait(250); const e2 = await st();
  ok('E2. the last controller gone: the on-screen pad shown again (a touch screen)', e2.pad, e2);
  await p.evaluate(() => { PAD_SYS = [{id: 'event9', player: 1, name: 'Wireless pad (test)', kind: 'other'}] }); await wait(250); const e3 = await st();
  await p.evaluate(() => { PAD_SYS = [] }); await wait(250); const e4 = await st();
  ok('E3. a controller only the system has seen (no press yet): hidden; gone: shown', !e3.pad && e4.pad, {e3, e4});
  // quit
  await p.evaluate(() => __set([['X', 0]])); await wait(200); await tap('X', [16]); await tap('X', [12]); const q1 = await tap('X', [0]);
  ok('C5. up from Resume reaches Close the game (round); selected, the game closes', q1.gone === true, q1);
  ok('F. no page errors', !errs.length, errs);
  await b.close(); srv.close(); console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1)
})().catch(e => { console.log('FAIL', e.stack); process.exit(1) });
