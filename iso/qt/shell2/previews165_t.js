// 1.6.5 (docs/plan-1.6.5.md Part 24, items 1 and 2; the owner's handwritten notes, 2026-12-30): every workspace's preview at once
// (Super+Shift+W: a tap keeps them open, held for longer than 0.4 s they close when let go) and what a preview looks like (suspended:
// darkened, ⏸ in full white; closed: none, the button says so; priority: a border in the button's colour). In Chromium, the page as built.
//   node previews165_t.js [CHROME] [PICTURES]   (build iso/www first; WWWDIR=another page to run the same checks against, e.g. main's)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWWDIR || path.join(__dirname, '../../../iso/www'), OUT = process.argv[3], PORT = 8656;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0], f = path.join(WWW, path.normalize(u == '/' ? '/index.html' : u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, f.endsWith('.html') ? {'content-type': 'text/html'} : {}); s.end(fs.readFileSync(f)) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1366, height: 768}}), p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); const wait = ms => p.waitForTimeout(ms), q = (f, a) => p.evaluate(f, a);
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => typeof wswDraw == 'function' && typeof ACCTS != 'undefined' && ACCTS.length, null, {timeout: 30000});
  await q(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); if (o) o.style.display = 'none'; if (i == 'oobe' && o) o.remove() }); USER = USER || ACCTS[0]; notify = () => {}; tbRefresh() }); await wait(300);
  const down = async () => { await p.keyboard.down('Meta'); await p.keyboard.down('Shift'); await p.keyboard.down('W') }, up = async () => { await p.keyboard.up('W'); await p.keyboard.up('Shift'); await p.keyboard.up('Meta') };
  const tap = async () => { await down(); await wait(60); await up(); await wait(150) };
  const all = () => q(() => [...document.querySelectorAll('.wsall .wsprev')].map(e => { const r = e.getBoundingClientRect(); return {n: +e.querySelector('.wspvb').textContent, l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, lab: e.getAttribute('aria-label'), on: e.classList.contains('on'), f: document.activeElement === e, c: e.className} }));
  const rect = s => q(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return {l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2} }, s);
  const shot = async n => { if (OUT) { fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, n + '.png')}) } };
  const title = n => q(n => (document.querySelector('#wsw > button[data-ws="' + n + '"]') || {}).title || '', n);
  // the workspaces: Notepad in 1, two windows in 2, three workspaces more
  await q(() => { const W = notepad(); W.el.style.left = '120px'; W.el.style.top = '60px'; const t = W.el.querySelector('textarea'); if (t) t.value = 'one'; window.__N = W; wsGo(2); calc(); launch('explorer'); wsGo(1) }); await wait(700);

  // ---- a tap and a hold
  await tap(); let A = await all();
  ok('1. a tap of Super+Shift+W: a preview for each open workspace, in the buttons\' order, each with its number', A.map(x => x.n).join() == '1,2,3', A);
  if (!A.length) { ok('(the rest needs them)', false); await b.close(); srv.close(); process.exit(1) }
  await wait(700); ok('2. ...they stay', (await all()).length == 3);
  const bar = await rect('#bar'), bt = await rect('#wsw > button[data-ws="2"]');
  ok('3. ...in one row just above the taskbar, 6 px apart, none over another, whole on the screen, as near their buttons as fits', A.every(x => Math.abs(bar.t - x.b - 6) <= 1 && x.l >= 3 && x.r <= 1363) && Math.abs(A[1].l - A[0].r - 6) <= 1 && Math.abs(A[2].l - A[1].r - 6) <= 1 && A[0].w == 210 && Math.abs((A[0].l + A[2].r) / 2 - bt.cx) < 3, {A, bar, bt});
  ok('4. a screen reader hears each: its windows; the one shown is marked', A[0].lab == 'Workspace 1, 1 window' && A[1].lab == 'Workspace 2, 2 windows' && A[2].lab == 'Workspace 3, no windows' && A[0].on && !A[1].on && await q(() => document.querySelector('.wsall').getAttribute('role') == 'toolbar' && document.querySelector('.wsall .wsprev[aria-current=true]').textContent.includes('1')), A);
  await shot('1-tap');
  await tap(); ok('5. the next tap closes them', !(await all()).length);
  await down(); await wait(250); const h1 = (await all()).length; await wait(500); await up(); await wait(80);
  ok('6. held for longer than 0.4 s: there while held, closed when let go', h1 == 3 && !(await all()).length, h1);
  await p.keyboard.down('Meta'); await p.keyboard.down('Shift'); await p.keyboard.down('W'); for (let i = 0; i < 6; i++) { await wait(40); await p.keyboard.down('W') } const h2 = (await all()).length; await up(); await wait(100);
  ok('7. a key that repeats while held does not open and close them', h2 == 3 && (await all()).length == 3, h2); await tap();

  // ---- the keyboard inside them
  await q(() => __N.el.querySelector('textarea').focus()); await tap(); A = await all();
  ok('8. opened, the keyboard is on the preview of the workspace shown', A[0].f, A);
  await p.keyboard.press('ArrowRight'); const f1 = (await all()).findIndex(x => x.f); await p.keyboard.press('End'); const f2 = (await all()).findIndex(x => x.f); await p.keyboard.press('ArrowRight'); const f3 = (await all()).findIndex(x => x.f); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowUp'); const f4 = (await all()).findIndex(x => x.f);
  ok('9. the arrow keys go from one to the next, and round', [f1, f2, f3, f4].join() == '1,2,0,1', [f1, f2, f3, f4]);
  await p.keyboard.press('Shift+F10'); await wait(150); const m = await q(() => { const c = document.querySelector('.ctx'); if (!c) return null; const r = c.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return {t: c.querySelector('.cmh').textContent, top: c.contains(h), f: c.contains(document.activeElement)} });
  ok("10. the menu key: that workspace's menu, over the previews", m && m.t == 'Workspace 2' && m.top && m.f, m);
  await p.keyboard.press('Escape'); await wait(80); const e1 = await all(); ok('11. Escape closes the menu first; the previews stay, the keyboard back on them', e1.length == 3 && e1[1].f, e1);
  await p.keyboard.press('Enter'); await wait(150); ok('12. Enter shows it; opened by a tap, they stay', await q(() => WS) == 2 && (await all()).length == 3 && (await all())[1].on);
  await p.keyboard.press('Escape'); await wait(80); ok('13. Escape closes them, also with the keyboard in a window', !(await all()).length);
  await q(() => { wsGo(1); __N.focus(); __N.el.querySelector('textarea').focus() }); await tap(); await p.keyboard.press('Escape'); ok('14. ...and the keyboard goes back to where it was', await q(() => document.activeElement === __N.el.querySelector('textarea')));

  // ---- the mouse
  await tap(); A = await all(); await p.mouse.click(A[2].l + 60, A[2].t + 50); await wait(150); ok('15. a click shows that workspace; they stay', await q(() => WS) == 3 && (await all()).length == 3);
  await p.mouse.move(A[1].l + 60, A[1].t + 50); await wait(400); ok('16. pointed at, the tooltip says its memory', /^Workspace 2 · [\d.]+ (B|KB|MB|GB)$/.test(await q(() => document.querySelectorAll('.wsall .wsprev')[1].title)), await q(() => document.querySelectorAll('.wsall .wsprev')[1].title));
  await p.mouse.click(A[1].l + 60, A[1].t + 50, {button: 'right'}); await wait(120); ok("17. a right-click: its menu; they stay", await q(() => (document.querySelector('.ctx .cmh') || {}).textContent) == 'Workspace 2' && (await all()).length == 3); await p.keyboard.press('Escape');
  await p.hover('#wsw > button[data-ws="2"]'); await wait(450); ok('18. a button pointed at lights its preview; no other one comes', await q(() => document.querySelectorAll('.wsprev').length == 3 && document.querySelectorAll('.wsprev')[1].classList.contains('hi')));
  await p.mouse.move(600, 200); await q(() => wsGo(1)); await wait(200);
  // dropped on
  const tb = await q(() => { const r = __N.el.querySelector('.tb').getBoundingClientRect(); return {x: r.left + 80, y: r.top + r.height / 2} }); await p.mouse.move(tb.x, tb.y); await p.mouse.down(); await p.mouse.move(tb.x + 40, tb.y + 40, {steps: 4}); await p.mouse.move(A[2].l + 80, A[2].t + 50, {steps: 8}); await wait(100);
  const hi = (await all()).map(x => / hi\b/.test(' ' + x.c)); await p.mouse.up(); await wait(250);
  ok('19. a window let go on one moves into that workspace; the one under the pointer is lit meanwhile', hi.join() == 'false,false,true' && await q(() => __N.ws == 3 && WS == 1) && (await all())[2].lab == 'Workspace 3, 1 window' && await q(() => document.querySelectorAll('.wsall .wsprev')[2].querySelectorAll('.win').length == 1), {hi, A: await all()});

  // ---- drawn again only where something changed
  const cost = await q(async () => { let n = 0; const o = wsWinCopy; wsWinCopy = function () { n++; return o.apply(this, arguments) }; const w = ms => new Promise(r => setTimeout(r, ms)); wsAllSync(); await w(50); n = 0; for (let i = 0; i < 5; i++) { wsAllSync(); await w(20) } const idle = n; n = 0; __N.el.querySelector('textarea').value = 'two'; wsAllSync(); const typed = n; await w(30); n = 0; __N.el.querySelector('.tb .t').textContent = 'Other'; await w(30); wsAllSync(); const titled = n; wsWinCopy = o; const c = document.querySelectorAll('.wsall .wsprev')[2]; return {idle, typed, titled, t: c.querySelector('textarea').value, h: c.querySelector('.tb .t').textContent} });
  ok('20. nothing changed: no window is copied again; one that was typed in or changed: that one only, and it shows', cost.idle == 0 && cost.typed == 1 && cost.titled == 1 && cost.t == 'two' && cost.h == 'Other', cost);
  const radio = await q(() => { const W = win('Radios', '▢', 300, 200); W.body.innerHTML = ttUi`<input type='radio' name='rr' value='1'><input type='radio' name='rr' value='2'>`; const r = W.body.querySelectorAll('input'); r[1].checked = true; wsAllSync(); const v = [r[0].checked, r[1].checked], pc = document.querySelectorAll('.wsall .wsprev')[0].querySelectorAll('input[type=radio]'); const c = [...pc].map(x => x.checked); W.close(); return {v, c} });
  ok("21. a preview takes nothing from the window it copies (a chosen radio button stays chosen)", radio.v.join() == 'false,true' && radio.c.join() == 'false,true', radio);

  // ---- six, on small screens, on each side, at each scaling
  await q(() => { wsAdd(0); wsAdd(0); wsAdd(0); wsGo(1) }); await wait(200); A = await all();
  ok('22. a workspace opened while they are open gets one too', A.length == 6, A.length);
  const fits = []; const look = async (w, h, side, sc) => { await p.setViewportSize({width: w, height: h}); await q(([s, z]) => { S.tb = s; S.scale = z; applySet(); tbRefresh() }, [side, sc]); await wait(350); const a = await all(), br = await rect('#bar'); const g = 6 * sc / 100;
    const col = side == 'left' || side == 'right', wv = Math.max(...a.map(x => x.w)) - Math.min(...a.map(x => x.w)), in_ = a.every(x => x.l >= 0 && x.t >= 0 && x.r <= w + .5 && x.b <= h + .5), apart = a.every((x, i) => !i || Math.abs((col ? x.t - a[i - 1].b : x.l - a[i - 1].r) - g) <= 1.6);
    const by = a.every(x => Math.abs((side == 'bottom' ? br.t - x.b : side == 'top' ? x.t - br.b : side == 'left' ? x.l - br.r : br.l - x.r) - g) <= 2.1); if (!(a.length == 6 && wv < 1 && in_ && apart && by)) fits.push({w, h, side, sc, wv, in_, apart, by, a: a.map(x => [x.l, x.t, x.r, x.b].map(Math.round)), br}); await shot(`2-six-${w}-${side}-${sc}`); return a[0].w * 100 / sc };
  let full, small; for (const side of ['bottom', 'top', 'left', 'right']) for (const [w, h] of [[1920, 1080], [1366, 768], [1024, 768]]) for (const sc of [100, 125, 150]) { const pw = await look(w, h, side, sc); if (side == 'bottom' && w == 1366 && sc == 100) full = pw; if (side == 'bottom' && w == 1024 && sc == 100) small = pw }
  ok('23. six at three screen sizes, the taskbar on each side, 100, 125 and 150 %: one row or column beside it, all of one size, 6 px apart, never cut off', !fits.length, fits.slice(0, 2));
  ok('24. ...210 px wide where they fit (1366), all smaller together where not (1024)', full == 210 && small < 180 && small > 120, {full, small});
  await p.setViewportSize({width: 1366, height: 768}); await q(() => { S.tb = 'bottom'; S.scale = 100; applySet(); tbRefresh() }); await wait(300);
  const one = []; for (const sc of [100, 125, 150]) for (const side of ['bottom', 'top', 'left', 'right']) { await q(() => wsAllEnd()); await q(([s, z]) => { S.tb = s; S.scale = z; applySet(); tbRefresh() }, [side, sc]); await wait(250); await p.mouse.move(683, 384); await wait(300); await p.hover('#wsw > button[data-ws="2"]'); await wait(450); const v = await rect('.wsprev'), r = await rect('#wsw > button[data-ws="2"]'), br = await rect('#bar');
    if (!v || v.l < 0 || v.t < 0 || v.r > 1366.5 || v.b > 768.5 || (side == 'bottom' && v.b > br.t) || (side == 'top' && v.t < br.b) || (side == 'left' && v.l < br.r) || (side == 'right' && v.r > br.l)) one.push({sc, side, v, r, br}) }
  ok('25. the single preview beside its button at 125 and 150 % too (it was drawn off the screen)', !one.length, one.slice(0, 2)); await q(() => { S.tb = 'bottom'; S.scale = 100; applySet(); tbRefresh() }); await p.mouse.move(683, 300); await wait(400);

  // ---- what they look like
  await q(() => { wsSusp[2] = {wins: [], before: 1e6, after: 5e5}; WSX.pri = [3]; WSX.closed = [5]; S.wspri = '#ff2020'; applySet(); tbRefresh() }); await wait(200); await tap(); A = await all();
  ok('26. a closed workspace has none; its button says "Workspace 5 (closed)"', A.map(x => x.n).join() == '1,2,3,4,6' && await title(5) == 'Workspace 5 (closed)' && !await title(4), {A: A.map(x => x.n), t: await title(5)});
  ok('27. the words say it: suspended, priority', A[1].lab == 'Workspace 2, 2 windows, suspended' && A[2].lab == 'Workspace 3, 1 window, priority', A.map(x => x.lab));
  const px = async (x, y) => { const s = (await p.screenshot({clip: {x: Math.round(x), y: Math.round(y), width: 1, height: 1}})).toString('base64'); return q(async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3) }, s) };
  await q(() => { document.body.style.background = '#80a0c0'; wsAllPlace() }); const lit = await px(A[4].r - 12, A[4].t + 12), dark = await px(A[1].r - 12, A[1].t + 12), bars = await px(A[1].l + 105 - 10, A[1].t + A[1].h / 2), pri = await px(A[2].l + 100, A[2].t + 1);
  ok('28. suspended: black at 55 % over its picture, ⏸ in full white', lit.join() == '128,160,192' && dark.every((v, i) => Math.abs(v - lit[i] * .45) <= 3) && bars.join() == '255,255,255', {lit, dark, bars});
  const bw = await q(() => { const g = getComputedStyle(document.querySelectorAll('.wsall .wsprev')[2]); return [g.borderTopWidth, g.borderTopColor, document.querySelectorAll('.wsall .wsprev')[2].offsetWidth] });
  await q(() => { S.wspri = '#2563eb'; applySet() }); const blue = await q(() => getComputedStyle(document.querySelectorAll('.wsall .wsprev')[2]).borderTopColor);
  ok("29. priority: a border of 3 px, bright red, and the button's colour when another is chosen; as large as the others", bw.join() == '3px,rgb(255, 32, 32),210' && pri.join() == '255,32,32' && blue == 'rgb(37, 99, 235)', {bw, pri, blue});
  await q(() => { S.wspri = '#ff2020'; document.body.style.background = ''; S.dm = 'light'; applySet(); themeApply(); wsAllPlace() }); await wait(150); await shot('3-look-light'); await q(() => { S.dm = 'dark'; applySet(); themeApply() }); await wait(200); await shot('3-look-dark'); await tap();
  await p.hover('#wsw > button[data-ws="5"]'); await wait(450); ok('30. pointed at, a closed one shows no preview', !await q(() => document.querySelectorAll('.wsprev').length)); await p.hover('#wsw > button[data-ws="2"]'); await wait(450); ok('31. ...a suspended one its own, darkened the same', await q(() => { const e = document.querySelector('.wsprev'); return !!e && e.classList.contains('wss') && !!e.querySelector('.wspvz') && getComputedStyle(e.querySelector('.wspvp')).opacity == '1' })); await p.mouse.move(683, 300); await wait(400);
  // a window onto a closed workspace's button: opened, and there
  await q(() => { wsGo(1); const W = notepad(); W.el.style.left = '100px'; W.el.style.top = '80px'; window.__C = W }); await wait(300); { const r = await q(() => { const r = __C.el.querySelector('.tb').getBoundingClientRect(); return {x: r.left + 80, y: r.top + r.height / 2} }), b5 = await rect('#wsw > button[data-ws="5"]'); await p.mouse.move(r.x, r.y); await p.mouse.down(); await p.mouse.move(r.x + 40, r.y + 30, {steps: 3}); await p.mouse.move(b5.cx, b5.cy, {steps: 8}); await wait(80); const lit5 = await q(() => document.querySelector('#wsw > button[data-ws="5"]').classList.contains('wsdrop') && !document.querySelector('.wsprev')); await p.mouse.up(); await wait(250);
    ok("32. a window let go on a closed workspace's button (lit meanwhile): it opens and has it; the one shown stays", lit5 && await q(() => __C.ws == 5 && wsIsOpen(5) && WS == 1 && !document.querySelector('.wsdrop')), {lit5}) }

  // ---- never over the lock screen; nothing over a full-screen game
  await q(() => { window.__seen = []; const o = document.body.appendChild.bind(document.body); document.body.appendChild = e => { if (e.id == 'lockov' || e.id == 'saver') __seen.push([e.id, document.querySelectorAll('.wsprev,.wsall').length]); return o(e) } });
  await tap(); const n0 = (await all()).length; await q(() => lockScreen()); const l0 = await q(() => document.querySelectorAll('.wsprev,.wsall').length); await tap(); await q(() => { wsAllKey(); wsPrevShow(document.querySelector('#wsw > button[data-ws="1"]'), 1, 0) });
  ok('33. locked: gone before the lock screen is drawn; the keys, and a preview on its way, do nothing there', n0 == 6 && l0 == 0 && await q(() => JSON.stringify(__seen) == '[["lockov",0]]' && !document.querySelector('.wsprev,.wsall')), {n0, l0, s: await q(() => __seen)});
  await q(() => { document.getElementById('lockov').remove(); LOCKED = false }); await p.mouse.move(400, 300); await p.hover('#wsw > button[data-ws="1"]'); await q(() => lockScreen()); await wait(500); ok('34. ...nor the one a pointer on a button was about to open', !await q(() => document.querySelector('.wsprev'))); await q(() => { document.getElementById('lockov').remove(); LOCKED = false }); await p.mouse.move(400, 300);
  await tap(); await q(() => { __seen.length = 0; saverStart() }); ok('35. the screen saver: the same', await q(() => JSON.stringify(__seen) == '[["saver",0]]' && !document.querySelector('.wsprev,.wsall')), await q(() => __seen)); await q(() => { SAVER && SAVER.stop && SAVER.stop(false); SAVER = null; const s = document.getElementById('saver'); s && s.remove() }); await wait(700);
  await q(() => { GAME_FS.add('t1') }); await tap(); const g1 = (await all()).length; await q(() => GAME_FS.clear()); await tap(); const g2 = (await all()).length; await q(() => GAME_FS.add('t1')); await wait(1700); const g3 = (await all()).length; await q(() => GAME_FS.clear());
  ok('36. over a full-screen game the keys do nothing, and one that starts closes them', g1 == 0 && g2 == 6 && g3 == 0, {g1, g2, g3});
  await tap(); await q(() => { const o = document.createElement('div'); o.className = 'rmodal'; o.id = '__q'; o.innerHTML = ttUi`<div class='rmbox'>?</div>`; document.body.appendChild(o) }); const over = await q(() => { const r = document.querySelector('.wsall .wsprev').getBoundingClientRect(); return !!document.elementFromPoint(r.left + 50, r.top + 50).closest('.rmodal') }); await q(() => document.getElementById('__q').remove()); ok("37. a question of the desktop's lies over them", over); await tap();

  // ---- what lies over the page (Oracle's real tabs, a Linux app's window) is put behind only where and while they lie over it
  const cov = await q(() => { const W = win('Tab', '🌐', 900, 640); W.el.style.left = '300px'; W.el.style.top = '60px'; const d = document.createElement('div'); d.style.cssText = 'position:absolute;inset:0;background:#fff'; W.body.appendChild(d); W.focus(); const F = {W}, area = c => c && c.vis ? c.vis.reduce((a, v) => a + v[2] * v[3], 0) : c ? c.r[2] * c.r[3] : 0;
    const c0 = area(rtCover(d)), x0 = xfCovered(F); wsAllOpen(); const c1 = area(rtCover(d)), x1 = xfCovered(F), R = d.getBoundingClientRect(); let want = 0; document.querySelectorAll('.wsall .wsprev').forEach(e => { const r = e.getBoundingClientRect(), w = Math.min(r.right, R.right) - Math.max(r.left, R.left), h = Math.min(r.bottom, R.bottom) - Math.max(r.top, R.top); if (w > 0 && h > 0) want += w * h }); wsAllEnd(); const c2 = area(rtCover(d)), x2 = xfCovered(F); W.close(); return {c0, cut: c0 - c1, want, c2, x: [x0, x1, x2]} });
  ok("37b. Oracle's real tabs are cut out under the previews only, and whole again when they close; a Linux app's window waits behind the page", cov.want > 10000 && Math.abs(cov.cut - cov.want) < cov.want * .02 && cov.c2 == cov.c0 && cov.x.join() == 'false,true,false', cov);

  // ---- the shortcut
  const sc = await q(() => { const i = SHORT.findIndex(x => x.id == 'wspv'), s = SHORT[i]; return s && {l: s.label, g: s.group, d: s.def, prev: SHORT[i - 1].id, clash: SHORT.filter(x => x !== s && kbN(x.def) == kbN(s.def)).length} });
  ok('38. in Settings › Keyboard: "Show the workspace previews", in Workspaces after its others, its keys nobody else\'s', sc && sc.l == 'Show the workspace previews' && sc.g == 'Workspaces' && sc.d == 'Meta+Shift+W' && sc.prev == 'wsmr' && !sc.clash, sc);
  await q(() => { window.__k = []; SHORT.find(x => x.id == 'emoji').fn = () => __k.push('emoji'); SHORT.find(x => x.id == 'shotsel').fn = () => __k.push('shotsel'); svj(kbK(), {emoji: 'Shift+Meta+W'}) }); await tap(); const own = await q(() => __k.slice()), none = !(await all()).length; await q(() => svj(kbK(), {wspv: 'F8'})); await p.keyboard.press('F8'); await wait(100); const f8 = (await all()).length; await p.keyboard.press('F8'); await q(() => svj(kbK(), {}));
  ok('39. an account that gave Super+Shift+W to something else keeps its own; other keys can be chosen for the previews', own.join() == 'emoji' && none && f8 == 6, {own, none, f8});
  await q(() => { __k.length = 0 }); await p.keyboard.down('Meta'); await p.keyboard.down('Shift'); await p.keyboard.press('S'); await p.keyboard.up('Shift'); await p.keyboard.up('Meta'); ok('40. Super+Shift+S (a screenshot of an area) works too: it never did in Chromium mode', (await q(() => __k)).join() == 'shotsel', await q(() => __k));

  // ---- signing out
  await tap(); await q(() => showLogin()); ok('41. signed out: gone', !await q(() => document.querySelector('.wsprev,.wsall')) && await q(() => WSQ.size == 0)); await q(() => { document.getElementById('login').style.display = 'none'; document.querySelectorAll('.rmodal').forEach(x => x.remove()) });   // (Notepad asks about its text)

  // ---- several monitors: each taskbar its own
  await p.setViewportSize({width: 2560, height: 768}); await q(() => { USER = USER || ACCTS[0]; WSX.closed = []; WSX.pri = []; delete wsSusp[2]; monSet([{name: 'A', x: 0, y: 0, w: 1366, h: 768, main: 1, ws: 1}, {name: 'B', x: 1366, y: 0, w: 1194, h: 768, ws: 2}], 'A+B'); tbRefresh() }); await wait(700); await tap(); A = await all(); const m2 = A.slice(A.length / 2);
  if (!A.length) A.push({}); ok('42. two monitors: each taskbar shows them for itself, on its own monitor, the workspace it shows marked', A.length == 12 && A.slice(0, 6).every(x => x.r <= 1366) && m2.every(x => x.l >= 1366 && x.r <= 2560) && A[0].on && !A[1].on && m2[1].on && !m2[0].on, A.map(x => [x.n, Math.round(x.l), Math.round(x.r), x.on])); await shot('4-two-monitors');
  await p.mouse.click(m2[3].l + 50, m2[3].t + 40); await wait(200); ok('43. ...a click on the second shows it there', await q(() => MONS.map(m => m.ws).join()) == '1,4', await q(() => MONS.map(m => m.ws)));
  ok('44. no page errors', !errs.length, errs);
  const n = R.filter(x => x).length; console.log(`${n}/${R.length} passed`); await b.close(); srv.close(); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2) });
