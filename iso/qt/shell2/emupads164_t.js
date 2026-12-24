// 1.6.4 (docs/plan-1.6.4.md Part 28, item 4a; track C2): up to four players in Emu (desktop/emu26.js), with made-up controllers given
// to the page through navigator.getGamepads (as Chromium, WebKitGTK and pad164.js give them) and made-up NES programs
// (qt/emu/nesrom.js: one watches player 1's A, one player 2's; never a game).
// A. emuAssign alone: the automatic places by the controllers' numbers in order; a controller keeps its place in a game; one that
//    goes keeps its place empty and gets it back; a chosen controller; "Nobody"; past the console's players.
// B. the page: the NES's four ports each get their own controller's buttons (lr_input 0-3: emuApi.ports()); the keyboard is
//    player 1; player 2's controller turns the player-2 program green (the core's own port 1), player 1's does not; player 1's
//    controller lost mid-game: its place stays empty (the keyboard still plays as 1), player 2 keeps 2, and it returns to 1;
//    one person with controller 2 alone is player 1; the Controls window's Players table (four rows for the NES, two for the
//    SNES, none for the DS), a controller chosen for player 1 and the keyboard as player 2, saved and used by the game at once.
//   node emupads164_t.js CORES-DIR [CHROME]   (CORES-DIR: fceumm.wasm, as rudolfos-library's apps/rudolf-emu/www or
//   iso/src/emu-out after mkemu.sh nes; build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');
const WWW = path.join(__dirname, '../../../iso/www'), CORES = process.argv[2], PORT = 8606;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
// ---- A: emuAssign alone (taken from emu26.js as it is)
{
  const E = fs.readFileSync(path.join(__dirname, '../../../desktop/emu26.js'), 'utf8');
  const f = E.slice(E.indexOf('function emuAssign('), E.indexOf('\nconst EMU_BTN='));
  const sb = {}; vm.createContext(sb); vm.runInContext(f + '\nthis.emuAssign=emuAssign;', sb);
  const as = (list, p, n, mem) => sb.emuAssign(list, {kb: 1, p: p || ['auto', 'auto', 'auto', 'auto']}, n, mem).map(e => e ? e.name : '-').join(' ');
  const e = (index, name, player) => ({index, id: name + ' (test)', name, player});
  const X = e(0, 'X', 1), P = e(1, 'P', 2), S = e(2, 'S', 3), G = e(3, 'G', 4);
  ok('A1. automatic: the controllers by their numbers', as([X, P, S, G], null, 4) == 'X P S G', as([X, P, S, G], null, 4));
  ok('A2. controller 2 alone is player 1; controllers 1 and 3 are players 1 and 2', as([P], null, 4) == 'P - - -' && as([X, S], null, 2) == 'X S', [as([P], null, 4), as([X, S], null, 2)]);
  ok('A3. a two-player console: controllers 3 and 4 have no place while 1 and 2 are there', as([X, P, S, G], null, 2) == 'X P');
  const mem = {}; as([X, P], null, 4, mem);
  ok('A4. in a game: player 1\'s controller goes: its place stays empty, player 2 keeps 2', as([P], null, 4, mem) == '- P - -', as([P], null, 4, mem));
  ok('A5. ...a new controller takes player 3, not the place kept for player 1', as([P, S], null, 4, mem) == '- P S -', as([P, S], null, 4, mem));
  const X2 = Object.assign({}, X, {index: 5});
  ok('A6. ...player 1\'s comes back (the same id, another index): player 1 again, the others stay', as([X2, P, S].sort((a, b) => a.player - b.player), null, 4, mem) == 'X P S -', as([X2, P, S], null, 4, mem));
  const m2 = {}; as([P], null, 4, m2);
  ok('A7. in a game a controller keeps its place when one with a lower number arrives', as([X, P], null, 4, m2) == 'P X - -', as([X, P], null, 4, m2));
  ok('A8. chosen: player 1 is P, the rest automatic', as([X, P, S], [P.id, 'auto', 'auto', 'auto'], 4) == 'P X S -', as([X, P, S], [P.id, 'auto', 'auto', 'auto'], 4));
  ok('A9. "Nobody" for player 2: its place stays empty; a chosen controller not connected: empty', as([X, P], ['auto', 'none', 'auto', 'auto'], 4) == 'X - P -' && as([X], ['Z (test)', 'auto', 'auto', 'auto'], 2) == '- X', [as([X, P], ['auto', 'none', 'auto', 'auto'], 4), as([X], ['Z (test)', 'auto', 'auto', 'auto'], 2)]);
}
// ---- B: the page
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
    /* made-up controllers as Chromium gives them; __press[k]: the standard buttons pad k holds */
    const id = (n, v, pr) => `${n} (STANDARD GAMEPAD Vendor: ${v} Product: ${pr})`;
    window.__kinds = {X: id('Xbox-style pad (test)', '045e', '028e'), P: id('PlayStation-style pad (test)', '054c', '0ce6'), S: id('Switch-style pad (test)', '057e', '2009'), O: id('Generic pad (test)', '1209', '0c2a')};
    window.__pads = []; window.__press = {};
    window.__set = list => { window.__pads = list.map(([k, index]) => ({k, index})) };
    navigator.getGamepads = () => { const out = []; for (const d of window.__pads) out[d.index] = {index: d.index, id: window.__kinds[d.k], connected: true, mapping: 'standard', timestamp: 1,
      buttons: Array.from({length: 17}, (_, i) => ({pressed: (window.__press[d.k] || []).includes(i), value: (window.__press[d.k] || []).includes(i) ? 1 : 0})), axes: [0, 0, 0, 0]}; return out } });
  // one person with controller 2 alone: before a game, X and P (1 and 2), then X unplugged: P stays 2 on the desktop
  await p.evaluate(() => { __set([['X', 0], ['P', 1]]); padList(); __set([['P', 1]]); window.__lone = padList().map(e => e.player) });
  await p.evaluate(() => emuLibrary()); await wait(1500);
  await p.evaluate(() => wins.filter(w => w.body.classList.contains('emulib')).at(-1).body.querySelector(".eltabs [data-t='nes']").click()); await wait(400);
  const play = async name => { await p.evaluate(n => [...wins.filter(w => w.body.classList.contains('emulib')).at(-1).body.querySelectorAll('.eltile')].find(t => t.title == n).click(), name);
    await p.waitForFunction(() => wins.some(w => w.emuApi), null, {timeout: 20000}).catch(() => {}); await wait(1200) };
  const close = () => p.evaluate(async () => { wins.filter(w => w.emuApi).forEach(w => w.close()); await new Promise(r => setTimeout(r, 300)) });
  /* hold pad k's buttons (or the keyboard's code), let the game take a few frames, read the four ports and the picture's middle */
  const hold = (press, code) => p.evaluate(async ([press, code]) => { const W = wins.find(w => w.emuApi), A = W.emuApi; window.__press = press || {};
    if (code) W.body.dispatchEvent(new KeyboardEvent('keydown', {code, bubbles: true}));
    await new Promise(r => setTimeout(r, 150)); for (let i = 0; i < 3; i++) A.step(true); const ports = A.ports(), c = A.canvas, px = [...c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data];
    if (code) W.body.dispatchEvent(new KeyboardEvent('keyup', {code, bubbles: true})); window.__press = {}; await new Promise(r => setTimeout(r, 120)); return {ports: ports.join(' '), px} }, [press, code]);
  const isRed = c => c[0] > 150 && c[1] < 90, isGreen = c => c[1] > 150 && c[0] < 150, A = 256;
  await play('Made Up P1.nes');
  const lone = await hold({P: [1]}); const pl0 = await p.evaluate(() => wins.find(w => w.emuApi).emuApi.players());
  ok('B1. one person with controller 2 alone (its number on the desktop 2): player 1 in the game, its A on port 0, the picture green', String(await p.evaluate(() => window.__lone)) == '2' && lone.ports == `${A} 0 0 0` && isGreen(lone.px) && pl0[0] && /PlayStation/.test(pl0[0]), {lone, pl0});
  await close(); await p.evaluate(() => __set([]));
  await play('Made Up P1.nes');
  const kb = await hold(null, 'KeyX');
  ok('B2. the NES has four ports; no controller: the keyboard is player 1 (X is A on port 0), the others empty', kb.ports == `${A} 0 0 0` && isGreen(kb.px), kb);
  await p.evaluate(() => __set([['X', 0], ['P', 1], ['S', 2], ['O', 3]]));
  const four = [];
  for (const k of ['X', 'P', 'S', 'O']) four.push((await hold({[k]: [1]})).ports);
  ok('B3. four controllers: each one\'s A reaches its own port (players 1-4 by their numbers)', four.join(' | ') == [`${A} 0 0 0`, `0 ${A} 0 0`, `0 0 ${A} 0`, `0 0 0 ${A}`].join(' | '), four);
  const all = await hold({X: [0], P: [8], S: [9], O: [12]});
  ok('B4. ...all at once, each its own button: B, Select, Start, Up (RetroPad bits 0, 2, 3, 4)', all.ports == '1 4 8 16', all);
  ok('B5. ...player 1\'s A turns the player-1 program green, the others\' do not', isGreen((await hold({X: [1]})).px) && isRed((await hold({P: [1], S: [1], O: [1]})).px));
  // player 1's controller lost mid-game
  await p.evaluate(() => __set([['P', 1], ['S', 2]]));
  const lost = [await hold({P: [1]})]; const lp = await p.evaluate(() => { const A = wins.find(w => w.emuApi).emuApi; return [!!A.lost(), A.paused()] });
  await hold(null, 'KeyZ'); lost.push(await hold(null, 'KeyX'));   /* (item 4f: the game paused; a key goes on with the keyboard) */
  ok('B6. player 1\'s controller lost: the game pauses (item 4f), player 2 keeps port 1, player 1\'s place stays empty; a key goes on and the keyboard plays as player 1', String(lp) == 'true,true' && lost[0].ports == `0 ${A} 0 0` && lost[1].ports == `${A} 0 0 0`, {lp, lost});
  await p.evaluate(() => __set([['X', 4], ['P', 1], ['S', 2]]));
  const back = await hold({X: [1]});
  ok('B7. ...it returns (another index): player 1 again', back.ports == `${A} 0 0 0`, back);
  await close();
  // player 2's program: the core's own port 1
  await p.evaluate(() => __set([['X', 0], ['P', 1]]));
  await play('Made Up P2.nes');
  const p2 = [await hold({X: [1]}), await hold({P: [1]})];
  ok('B8. the player-2 program: player 1\'s A leaves it red, player 2\'s controller turns it green (the core reads port 1)', isRed(p2[0].px) && isGreen(p2[1].px) && p2[1].ports == `0 ${A} 0 0`, p2);
  // the Controls window
  const ctlw = await p.evaluate(async () => { const rows = s => { const W = emuControls(s); const n = W.body.querySelectorAll('select[data-pl]').length, kb = !!W.body.querySelector('.eckb'); W.close(); return [n, kb] };
    const out = {nes: rows('nes'), snes: rows('snes'), ds: rows('ds')};
    const W = emuControls('nes', () => { const G = wins.find(w => w.emuApi); G && G.emuApi && 0 }); const sel = W.body.querySelectorAll('select[data-pl]');
    out.opts = [...sel[0].options].map(o => o.textContent); out.auto = sel[1].options[0].textContent;
    sel[0].value = __kinds.P; sel[0].onchange(); const kb = W.body.querySelector('.eckb'); kb.value = '2'; kb.onchange();
    out.saved = ld('bd95emuplayers', null); out.after = W.body.querySelector('select[data-pl]').value == __kinds.P; W.close(); return out });
  ok('B9. the Controls window\'s Players: four for the NES, two for the SNES, none for the DS; each controller by its name and kind in words, "Automatic" (with who it is now), "Nobody"',
    String(ctlw.nes) == '4,true' && String(ctlw.snes) == '2,true' && String(ctlw.ds) == '0,false' && ctlw.opts[0] == 'Automatic: Xbox-style pad (test) · Xbox-style controller' &&
    ctlw.opts.includes('PlayStation-style pad (test) · PlayStation-style controller') && ctlw.opts.at(-1) == 'Nobody' && ctlw.auto == 'Automatic: PlayStation-style pad (test) · PlayStation-style controller', ctlw);
  ok('B10. ...player 1 = the PlayStation-style pad and the keyboard as player 2: saved (one choice for every console)', ctlw.saved && ctlw.saved.kb == 2 && ctlw.saved.p[0] == await p.evaluate(() => __kinds.P) && ctlw.after, ctlw);
  await close(); await play('Made Up P1.nes');
  const ch = [await hold({P: [1]}), await hold({X: [1]}), await hold(null, 'KeyX')];
  ok('B11. a game started after: the PlayStation-style pad is player 1, the Xbox-style one (automatic) player 2, the keyboard player 2', ch[0].ports == `${A} 0 0 0` && isGreen(ch[0].px) && ch[1].ports == `0 ${A} 0 0` && ch[2].ports == `0 ${A} 0 0`, ch);
  // the choice applies at once in a running game (the Controls window's change)
  await p.evaluate(() => { const G = wins.find(w => w.emuApi); G.body.querySelector('.ectl').click() }); await wait(300);
  await p.evaluate(() => { const W = wins.filter(w => w.body.classList.contains('emuctlw')).at(-1), s = W.body.querySelector('select[data-pl]'); s.value = __kinds.X; s.onchange(); const kb = W.body.querySelector('.eckb'); kb.value = '1'; kb.onchange(); W.close() });
  const now = [await hold({X: [1]}), await hold({P: [1]}), await hold(null, 'KeyX')];
  ok('B12. ...changed in the game\'s Controls window (player 1 the Xbox-style pad, the keyboard player 1): at once; the PlayStation-style pad takes player 2', now[0].ports == `${A} 0 0 0` && now[1].ports == `0 ${A} 0 0` && now[2].ports == `${A} 0 0 0`, now);
  await close();
  ok('B13. no page errors', !errs.length, errs);
  await b.close(); srv.close(); console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1)
})().catch(e => { console.log('FAIL', e.stack); process.exit(1) });
