// 1.6.5 (docs/plan-1.6.5.md Part 16, item 5; desktop/rumble165.js): rumble in Emu, in Chromium, with made-up controllers given to the page through
// navigator.getGamepads and a made-up core (qt/emu/rumblecore.c, never a game) in the PlayStation core's place: it asks for rumble by each
// player's buttons. Each controller's vibrationActuator writes down what it is asked. Which player's controller rumbles, how strongly and until
// when; what stops it (pause, the menu, the page hidden, the lock screen, a minimised window, a controller that goes, the switch, Close); the
// Controls window's switch (each account's own) and "Try rumble", in nine languages; a controller without an actuator, and a core
// built before rumble, play as before. Pictures of the window to OUT.
//   node emurumble165_t.js CORE-DIR [OUT] [CHROME]   (CORE-DIR: rumblecore.sh's OUT; build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), CORES = process.argv[2], OUT = process.argv[3], PORT = 8616;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const G = '/home/rudolf/Games/PS1/Made Up'; let old = false;
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); q.resume(); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
    return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  if (u == '/pkg/rudolf-emu/www/pcsx.wasm') { s.writeHead(200, {'content-type': 'application/wasm'}); return s.end(fs.readFileSync(path.join(CORES, old ? 'old/pcsx.wasm' : 'pcsx.wasm'))) }
  if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000);
  if (u == '/api/fs/read') { s.writeHead(404, {'content-type': 'application/json'}); return s.end('{"ok":false}') }
  if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); const a = u.slice(5);
    return s.end(JSON.stringify(a == 'fs/list' ? {ok: true, items: new URLSearchParams(qs).get('path') == G ? [{name: 'made up.exe', dir: false, size: 4096, mtime: 1}] : []} : {ok: true})) }
  s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[4] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof emuPlay == 'function' && typeof fs != 'undefined' && fs['C:'], null, {timeout: 30000});
  await p.evaluate(() => { try { svj('bd95setup', 1); svj('bd95emubl', false); svj('bd95emuplayers', {}) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); USER = USER || ACCTS[0]; wins.slice().forEach(w => w.close && w.close()); elevate = async () => true;
    /* X and P can rumble, N cannot (no actuator), T only its triggers; __log: [ms, pad, 'play'|'reset', strong, weak, duration] */
    window.__log = []; const act = (k, effects) => ({type: 'dual-rumble', effects, playEffect(t, o) { __log.push([performance.now(), k, 'play', o.strongMagnitude, o.weakMagnitude, o.duration, t]); return window.__refuse ? Promise.reject(new Error('no')) : Promise.resolve('complete') },
      reset() { __log.push([performance.now(), k, 'reset']); return Promise.resolve('complete') }});
    const id = (n, v, pr) => `${n} (STANDARD GAMEPAD Vendor: ${v} Product: ${pr})`;
    window.__kinds = {X: id('Xbox-style pad (test)', '045e', '028e'), P: id('PlayStation-style pad (test)', '054c', '0ce6'), N: id('Generic pad (test)', '1209', '0c2a'), T: id('Trigger pad (test)', '1209', '0c2b')};
    const acts = {X: act('X', ['dual-rumble', 'trigger-rumble']), P: act('P', ['dual-rumble']), N: null, T: act('T', ['trigger-rumble'])};
    window.__pads = []; window.__press = {}; window.__set = list => { window.__pads = list.map(([k, index]) => ({k, index})) };
    navigator.getGamepads = () => { const out = []; for (const d of window.__pads) out[d.index] = {index: d.index, id: window.__kinds[d.k], connected: true, mapping: 'standard', timestamp: 1, vibrationActuator: acts[d.k],
      buttons: Array.from({length: 17}, (_, i) => ({pressed: (window.__press[d.k] || []).includes(i), value: (window.__press[d.k] || []).includes(i) ? 1 : 0})), axes: [0, 0, 0, 0]}; return out } });
  const has = await p.evaluate(() => typeof rumGame == 'function'); if (!has) { ok('this page has rumble (rumble165.js)', 0); process.exit(1) }
  const play = async () => { await p.evaluate(() => { emuPlay({sys: 'ps1', name: 'made up.exe', real: '/home/rudolf/Games/PS1/Made Up/made up.exe', title: 'Made Up'}) });
    await p.waitForFunction(() => wins.some(w => w.emuApi), null, {timeout: 20000}).catch(() => {}); await wait(600) };
  const press = (o, ms) => p.evaluate(async ([o, ms]) => { __press = o; await new Promise(r => setTimeout(r, ms)) }, [o, ms || 250]);
  const clear = () => p.evaluate(() => { __log.length = 0 }), log = () => p.evaluate(() => __log.slice());
  const plays = (l, k) => l.filter(e => e[1] == k && e[2] == 'play'), on = (l, k) => { const a = l.filter(e => e[1] == k); return a.length && a.at(-1)[2] == 'play' };
  /* what a stop must do: the last word to the pad is reset, and nothing after it for 0.5 s */
  const stopped = async k => { await wait(150); const l = await log(), last = l.filter(e => e[1] == k).at(-1); await clear(); await wait(500); const after = plays(await log(), k); return !!last && last[2] == 'reset' && !after.length };
  const going = async k => { await clear(); await wait(500); return plays(await log(), k).length > 0 };
  /* button 0 is Cross (the core's B), 1 Circle (A), 2 Square (Y: on until X), 3 Triangle (X), 4 L1 (L), 5 R1 (R) */
  await p.evaluate(() => __set([['X', 0], ['P', 1]])); await play();
  ok('1. the game runs; nothing is asked of a controller while the game asks for nothing', await p.evaluate(() => { const W = wins.find(w => w.emuApi); return !!W && W.emuApi.frames() > 10 && !__log.length }));
  await press({X: [0]}, 1000); let l = await log(); const X = plays(l, 'X'), gaps = X.slice(1).map((e, i) => e[0] - X[i][0]);
  ok('2. player 1\'s game asks for the strong motor at 40000 of 65535: player 1\'s controller plays it, the weak one still; player 2\'s does nothing', X.length && X.every(e => Math.abs(e[3] - 40000 / 65535) < .001 && e[4] === 0 && e[6] == 'dual-rumble') && !l.some(e => e[1] == 'P'), l);
  ok('3. ...asked again while it goes on, before the piece before it ends (each 0.4 s), never stopped between', X.length >= 3 && X.every(e => e[5] == 400) && gaps.every(g => g < 390) && X.length < 9 && !l.some(e => e[2] == 'reset'), {n: X.length, gaps});
  await p.evaluate(() => { __press = {} }); ok('4. ...the game stops asking: stopped at once', await stopped('X'));
  await clear(); await press({P: [1]}, 300); l = await log();
  ok('5. player 2\'s game asks for the weak motor in full: player 2\'s controller alone', plays(l, 'P').length && plays(l, 'P').every(e => e[3] === 0 && e[4] === 1) && !l.some(e => e[1] == 'X'), l);
  await press({}, 200); await clear(); await press({X: [4]}, 300); await press({}, 200); l = (await log()).filter(e => e[1] == 'X');
  ok('6. a knock of a single frame is felt (one short piece, then stopped)', plays(l, 'X').length == 1 && l.at(-1)[2] == 'reset' && l.at(-1)[0] - l[0][0] >= 45 && l.at(-1)[0] - l[0][0] < 250, l);
  await clear(); await press({X: [5]}, 1000); l = (await log()).filter(e => e[1] == 'X');
  ok('7. a motor switched on and off every frame is one rumble, not thirty a second', plays(l, 'X').length >= 2 && plays(l, 'X').length < 12 && l.filter(e => e[2] == 'reset').length < 3, l.length);
  await press({}, 200);
  // what stops it: the game keeps asking (Square latches it)
  const latch = async () => { await press({X: [2]}, 150); await press({}, 50) };
  await latch(); ok('8. a game that goes on asking: it goes on', await going('X'));
  await p.evaluate(() => wins.find(w => w.emuApi).body.querySelector('.epp').click()); ok('9. paused: stopped', await stopped('X'));
  await p.evaluate(() => wins.find(w => w.emuApi).body.querySelector('.epp').click()); ok('10. ...and goes on with the game', await going('X'));
  await p.evaluate(() => wins.find(w => w.emuApi).emuApi.menu()); ok('11. Emu\'s menu open: stopped', await stopped('X')); await p.evaluate(() => wins.find(w => w.emuApi).emuApi.menu());
  ok('12. ...and goes on after it', await going('X'));
  await p.evaluate(() => { window.__hid = true; Object.defineProperty(document, 'hidden', {get: () => window.__hid, configurable: true}); document.dispatchEvent(new Event('visibilitychange')); window.__at = __log.at(-1) });
  ok('13. the page hidden: stopped in the same moment, and not begun again', await p.evaluate(() => __at[2] == 'reset') && await stopped('X'));
  await p.evaluate(() => { window.__hid = false; document.dispatchEvent(new Event('visibilitychange')) }); const g13 = await going('X');
  await p.evaluate(() => lockScreen('test')); ok('14. the screen locked (the game runs on behind it): stopped; it had gone on once the page was seen again', g13 && await stopped('X') && await p.evaluate(() => LOCKED));
  await p.evaluate(() => { document.getElementById('lockov').remove(); LOCKED = false }); const g14 = await going('X');
  await p.evaluate(() => { wins.find(w => w.emuApi).el.style.display = 'none' }); ok('15. the game\'s window out of sight (minimised, or on another workspace): stopped', g14 && await stopped('X')); await p.evaluate(() => { wins.find(w => w.emuApi).el.style.display = '' });
  const g15 = await going('X');
  await p.evaluate(() => { __set([['P', 1]]) }); ok('16. player 1\'s controller pulled out: stopped, and player 2\'s does not take it over', g15 && await stopped('X') && !plays(await log(), 'P').length);
  await p.evaluate(() => { __set([['X', 0], ['P', 1]]) }); await wait(300);
  ok('17. ...back again: it goes on with the game', await going('X'));
  await p.evaluate(() => { const A = wins.find(w => w.emuApi).emuApi; A.x.lr_reset() }); ok('18. the game reset: stopped', await stopped('X'));
  await latch(); const st = await p.evaluate(() => { const x = wins.find(w => w.emuApi).emuApi.x, a = x.lr_rumble(0) >>> 0, n = x.lr_state_save(), s = x.lr_state_load(n), b = x.lr_rumble(0) >>> 0; return [a, s, b, x.lr_rumble(1), x.lr_rumble(-1), x.lr_rumble(4), x.lr_rumble(9)] });
  ok('19. the core\'s side: player 1\'s motors in one number; a loaded state starts with both still; a port that is not there is nothing', String(st) == [0xffff0000, 1, 0, 0, 0, 0, 0].join(), st);
  // the Controls window
  const ctl = () => p.evaluate(() => { wins.find(w => w.emuApi).body.querySelector('.ectl').click(); const W = wins.at(-1); window.__C = W; return {sw: !!W.body.querySelector('.ecrumon') && W.body.querySelector('.ecrumon').checked, tries: [...W.body.querySelectorAll('[data-rum]')].map(b => b.closest('.r2').querySelector('label').textContent), t: W.body.querySelector('.ecrum') && W.body.querySelector('.ecrum').innerText} });
  await p.evaluate(() => __set([['X', 0], ['P', 1], ['N', 2], ['T', 3]])); await wait(200); let c = await ctl();
  ok('20. Controls: Rumble, on by default; "Try rumble" for the two controllers that can, none for the one without an actuator or with its triggers\' alone', c.sw === true && c.tries.join() == 'Xbox-style pad (test),PlayStation-style pad (test)' && !/No connected|updated/.test(c.t), c);
  await p.evaluate(() => { __C.body.querySelector('.ecrumon').click() }); const off = await stopped('X');
  const saved = await p.evaluate(() => [ld('bd95emurumble:' + uid(), null), rumOn(), (() => { const u = USER; USER = {n: 'Somebody Else', r: 'user', id: 'x1'}; const v = rumOn(); USER = u; return v })()]);
  await latch(); await clear(); await wait(400); const quiet = !(await log()).length;
  ok('21. ...switched off: the game\'s rumble stops and none begins; kept for this account, another account\'s is its own', off && quiet && String(saved) == 'false,false,true', {off, quiet, saved});
  await clear(); await p.evaluate(() => [...__C.body.querySelectorAll('[data-rum]')][1].click()); await wait(200); l = await log();
  ok('22. ...Try rumble: that controller, both motors, for 0.6 s (also with the switch off)', l.length == 1 && l[0][1] == 'P' && l[0][3] === 1 && l[0][4] === 1 && l[0][5] == 600, l);
  /* (pressed again and locked in one step: on a busy computer the 0.6 s of the press above could be over before the lock came) */
  const at = await p.evaluate(() => { [...__C.body.querySelectorAll('[data-rum]')][1].click(); const a = __log.at(-1)[2]; lockScreen('test'); return a + ' ' + __log.at(-1)[2] }), tl = at == 'play reset' && await stopped('P'); await p.evaluate(() => { document.getElementById('lockov').remove(); LOCKED = false });
  ok('23. ...and the lock screen stops that too, in the same moment', tl, at);
  await p.evaluate(() => [...__C.body.querySelectorAll('[data-rum]')][1].click()); const sv = await p.evaluate(() => { const a = __log.at(-1)[2]; saverStart(); const b = __log.at(-1)[2], on = !!SAVER; saverStop(); return [a, on, b] });
  ok('23b. ...and so does the screen saver', String(sv) == 'play,true,reset', sv); await wait(300);
  await p.evaluate(() => { __C.body.querySelector('.ecrumon').click() }); ok('24. ...switched on again: the game\'s rumble goes on', await going('X'));
  if (OUT) { fs.mkdirSync(OUT, {recursive: true}); await p.evaluate(() => { __C.el.style.zIndex = 99999; __C.body.scrollTop = 1e6 }); await wait(300); await (await p.evaluateHandle(() => __C.el)).asElement().screenshot({path: path.join(OUT, 'emurumble-controls.png')}) }
  await p.evaluate(() => { __C.close(); __set([['N', 0]]) }); await wait(300); await p.evaluate(() => { const A = wins.find(w => w.emuApi).emuApi; if (A.lost()) { const W = wins.find(w => w.emuApi); W.body.querySelector("[data-a='kb']").click() } });
  await clear(); const f0 = await p.evaluate(() => wins.find(w => w.emuApi).emuApi.frames()); await press({N: [0]}, 400); const f1 = await p.evaluate(() => [wins.find(w => w.emuApi).emuApi.frames(), wins.find(w => w.emuApi).emuApi.ports()]); c = await ctl();
  ok('25. a controller that cannot rumble: the game plays on with it, and Controls says that none here can', f1[0] > f0 + 5 && !(await log()).length && !c.tries.length && /No connected controller can rumble here/.test(c.t), {f0, f1, c});
  await p.evaluate(() => { __C.close(); __refuse = true; __set([['X', 0]]) }); await press({}, 100); await press({X: [0]}, 300); ok('26. an engine that refuses the effect: the game plays on, with no error', !errs.length && plays(await log(), 'X').length, errs); await p.evaluate(() => { __refuse = false });
  await latch(); const g26 = await going('X'); await p.evaluate(() => wins.find(w => w.emuApi).close()); ok('27. the game closed: stopped', g26 && await stopped('X'));
  // words
  const langs = await p.evaluate(() => { const W = ['Rumble', 'The controller rumbles when a game asks for it.', 'Try rumble', 'No connected controller can rumble here.', 'Games rumble once “Emu” is updated in the App Store.']; return ['es', 'pt', 'fr', 'de', 'ru', 'zh', 'ja', 'ko'].filter(l => !W.every(w => I18N[l][w] && I18N[l][w] != w)) });
  ok('28. its words are in all nine languages', !langs.length, langs);
  const other = await p.evaluate(() => ['snes', 'nes', 'md', 'ds'].map(s => { const W = emuControls(s), r = !!W.body.querySelector('.ecrum'); W.close(); return r }));
  ok('29. no Rumble in the Controls of consoles whose games never ask for it', String(other) == 'false,false,false,false', other);
  // a core built before rumble
  old = true; await p.evaluate(() => { for (const k in EMU_MOD) delete EMU_MOD[k] }); await play(); await clear(); await press({X: [0]}, 400);
  const o1 = await p.evaluate(() => { const A = wins.find(w => w.emuApi).emuApi; return {none: typeof A.x.lr_rumble == 'undefined', f: A.frames(), ports: A.ports()} }), ol = await log(); c = await ctl();
  ok('30. a core built before rumble: plays as before with the same controller, nothing rumbles, and Controls says what is missing', o1.none && o1.f > 20 && o1.ports[0] == 1 && !ol.length && /updated in the App Store/.test(c.t), {o1, ol, c});
  ok('31. no page errors', !errs.length, errs);
  await b.close(); srv.close(); console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1)
})().catch(e => { console.log('FAIL', e.stack); process.exit(1) });
