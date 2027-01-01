// 1.6.0 (docs/plan-1.6.0.md Part 17): the window transitions, "Splitting–Merging LitePoint" (desktop/litepoint60.js).
// The page's scenes against the native desktop's (iso/sys/litepoint.h, built here as iso/qt/host/litepoint_dump.c); each
// transition on real windows (opening, minimizing and restoring, maximizing and restoring, closing) at its time; Reduce
// motion; Display Properties' row and its keys.   node litepoint60_t.js [CHROME]  (build the page first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const T = {'.js': 'text/javascript', '.html': 'text/html', '.wasm': 'application/wasm'};
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  const f = path.join(WWW, u == '/' ? 'index.html' : path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }).listen(8163, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  /* the native desktop's scenes */
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-')), bin = path.join(tmp, 'lpd');
  cp.execFileSync('gcc', ['-O2', '-Wall', '-Wno-misleading-indentation', '-o', bin, path.join(ROOT, 'iso/qt/host/litepoint_dump.c'), '-lm']);
  const GEO = [{f: {x: 100, y: 80, w: 420, h: 300}, s: {x: 0, y: 0, w: 1274, h: 748}, b: [262, 777]}, {f: {x: 640, y: 300, w: 180, h: 120}, s: {x: 0, y: 48, w: 1274, h: 700}, b: [40, 20]}];
  const KINDS = ['c2c', 's2s', 'max', 'min', 'res', 'cls', 'smo', 'smc', 'pop', 'ctx', 'tbb'], TS = []; for (let i = 0; i <= 80; i++) TS.push(i / 80); TS.push(.3, .52, .66, .7, .985, .999);
  /* (Part 17b: the taskbar on each side, a right-click menu from each corner; the first of each the bottom and top-left) */
  const lines = [], keys = []; for (const k of KINDS) for (const dir of ['min', 'smc', 'smo', 'pop', 'tbb'].includes(k) ? [0, 1, 2, 3] : [0]) for (const corner of k == 'ctx' ? [0, 1, 2, 3] : [0])
    for (const g of GEO) for (const t of TS) { const G = {f: g.f, s: g.s, b: g.b, dir, corner};
    lines.push([k, t, G.f.x, G.f.y, G.f.w, G.f.h, G.s.x, G.s.y, G.s.w, G.s.h, G.b[0], G.b[1], dir, corner].join(' ')); keys.push({k, t, G}) }
  const nat = cp.execFileSync(bin, {input: lines.join('\n') + '\n', maxBuffer: 1 << 28}).toString().trim().split('\n').map(l => JSON.parse(l));
  const natr = cp.execFileSync(bin, ['reveal'], {input: lines.join('\n') + '\n', maxBuffer: 1 << 28}).toString().trim().split('\n').map(l => JSON.parse(l));   /* (Part 34: Reveal, its native side) */
  const natd = (suite, ...a) => cp.execFileSync(bin, [suite, 'fast', ...a], {input: lines.join('\n') + '\n', maxBuffer: 1 << 28}).toString().trim().split('\n').map(l => JSON.parse(l)), natf = natd('fade'), natz = natd('zoom'), natzo = natd('zoom', 'from');   /* (1.6.5 Part 11: Fade and Zoom, drawn by the native desktop's compositor) */
  fs.rmSync(tmp, {recursive: true, force: true});

  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
  /* (what is there after a transition is looked at once its last frame was drawn: on a busy machine that is later than its 160 to 240 ms. One that is not over in 3 s is looked at as it is, and fails) */
  const over = async ms => { await wait(ms); try { await p.waitForFunction(() => !LPT.runs.size, null, {timeout: 3000}) } catch (e) {} };
  const errs = []; p.on('pageerror', e => { if (!/volUpd|debian/.test(e.stack || e.message || '')) errs.push(e.message) });
  await p.goto('http://127.0.0.1:8163/'); await p.waitForFunction(() => typeof lpScene == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db, null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');S.rmotion=false;applySet();wins.slice().forEach(w=>w.close());return 1})()`);
  await wait(600);

  /* 1. the same scenes on both desktops */
  const pg = await p.evaluate(K => K.map(({k, t, G}) => { const o = lpScene(k, t, G); return {ms: LP_MS[k], ...o} }), keys);
  const near = (a, b) => Math.abs(a - b) < .02, LP_TIMES_OK = true;
  const same = (a, b) => a.ms == b.ms && a.geo == b.geo && near(a.lit, b.lit) && (!a.clip == !b.clip) && (!a.clip || ['x', 'y', 'w', 'h'].every(k => near(a.clip[k], b.clip[k]))) &&
    a.L.length == b.L.length && a.L.every((l, i) => l.every((v, j) => near(v, b.L[i][j]))) && a.P.length == b.P.length && a.P.every((l, i) => l.every((v, j) => near(v, b.P[i][j])));
  const bad = []; pg.forEach((a, i) => { if (!same(a, nat[i])) bad.push({k: keys[i].k, t: keys[i].t, page: a, native: nat[i]}) });
  ok('1. the page and the native desktop draw the same: ' + pg.length + ' moments of the eleven transitions, two windows, the taskbar on each side, the menus\' corners', !bad.length, bad.slice(0, 2));
  const scd = (k, t, dir, corner = 0) => pg[keys.findIndex(x => x.k == k && x.t == t && x.G.dir == dir && x.G.corner == corner && x.G.f.x == GEO[0].f.x)];
  { const f = GEO[0].f, e = (a, b) => Math.abs(a - b) < .5, fl = d => scd('smo', .9, d).clip;
    ok('1b. (Part 17b) the start menu fills from the taskbar\'s side: up from a bar at the bottom, down from one at the top, right from one at the left, left from one at the right',
      e(fl(0).y + fl(0).h, f.y + f.h) && fl(0).h < f.h && e(fl(1).y, f.y) && fl(1).h < f.h && e(fl(2).x, f.x) && fl(2).w < f.w && e(fl(3).x + fl(3).w, f.x + f.w) && fl(3).w < f.w, [0, 1, 2, 3].map(fl));
    ok('1c. ...it rises from the start button first; its points meet at the side away from the taskbar (red spark)', scd('smo', .05, 0).L.length == 1 && near(scd('smo', .05, 0).L[0][0], GEO[0].b[0]) &&
      scd('smo', .7375, 0).P.some(x => near(x[1], f.y) && x[3] > .5) && scd('smo', .7375, 1).P.some(x => near(x[1], f.y + f.h) && x[3] > .5), [scd('smo', .7375, 0).P, scd('smo', .7375, 1).P]);
    ok('1d. ...closing, it clears toward the taskbar and one point drops into the start button', near(scd('smc', .2, 1).clip.y, f.y) && scd('smc', .95, 1).P.length == 1 && near(scd('smc', .95, 1).L[0][0], f.x + f.w / 2) && near(scd('smc', .95, 1).L[0][1], f.y), [scd('smc', .2, 1).clip, scd('smc', .95, 1)]);
    ok('1e. a right-click menu opens from its corner at the pointer (the spark there first)', [0, 1, 2, 3].every(c => { const P = scd('ctx', .025, 0, c).P[0], X = c == 1 || c == 2 ? f.x + f.w : f.x, Y = c >= 2 ? f.y + f.h : f.y; return near(P[0], X) && near(P[1], Y) }));
    ok('1f. a taskbar button: only its outline (never hidden), smaller lights', [0, 1, 2, 3].every(d => scd('tbb', .5, d).clip == null && scd('tbb', .5, d).P.every(x => x[2] <= .5 + 1e-9)) && LP_TIMES_OK);
    ok('1g. a window minimizing clears toward the taskbar too, wherever it is', near(scd('min', .2, 1).clip.y, f.y) && near(scd('min', .2, 2).clip.x, f.x) && near(scd('min', .2, 3).clip.x + scd('min', .2, 3).clip.w, f.x + f.w)) }
  ok('2. the times the owner chose (2026-11-19): open 240 ms (corner to corner and side to side); maximize and restore 200, minimize and close 240; start menu 200 opening, 160 folding; pop-ups and menus 160; taskbar buttons 120', JSON.stringify(await q('LP_MS')) == JSON.stringify({c2c: 240, s2s: 240, max: 200, min: 240, res: 200, cls: 240, smo: 200, smc: 160, pop: 160, ctx: 160, tbb: 120}) && nat.find((x, i) => keys[i].k == 's2s').ms == 240);
  const sc = (k, t, g = 0) => pg[keys.findIndex(x => x.k == k && x.t == t && x.G.f.x == GEO[g].f.x)];
  ok('3. opening: the window hidden while its frame is drawn, then filled out from the corner where the points met (red spark there)', sc('c2c', .5).clip.w == 0 && sc('c2c', .85).clip.w > 0 && sc('c2c', .85).clip.x > GEO[0].f.x && sc('c2c', 1).clip == null && sc('c2c', .7).P.some(x => x[3] > .5 && near(x[0], 520) && near(x[1], 380)), [sc('c2c', .5).clip, sc('c2c', .85).clip]);
  ok('4. side to side: the points from the middle of the left side, meeting in the middle of the right', sc('s2s', .025).P.some(x => near(x[0], 100) && near(x[1], 230)) && sc('s2s', .7).P.some(x => near(x[0], 520) && near(x[1], 230)));
  ok('5. minimize: the window cleared into the middle of its bottom edge, then a point drops into its taskbar button, which lights', sc('min', .3).clip.w < 1 && sc('min', .95).P.some(x => x[1] > 700) && sc('min', .95).lit > 0 && sc('min', 1).lit == 0);
  ok('6. maximize: as it was until the frame is drawn, then resized once and shown growing to the frame', sc('max', .5).geo == 'from' && sc('max', .75).geo == 'to' && sc('max', .75).clip.w < 1274 && sc('max', 1).clip == null);
  ok('7. restore: maximized until it settles, then shown shrinking into its corners; its size changed once, at the end', sc('res', .9).geo == 'from' && sc('res', .9).clip.w < 1274 && sc('res', 1).geo == 'to');
  ok('8. close: the contents shut into the middle line, the ends meet in the centre in a red spark', sc('cls', .2).clip.h < 300 && sc('cls', .2).clip.w == 420 && sc('cls', .9).P.some(x => near(x[0], 310) && near(x[1], 230) && x[3] > .9));

  /* real windows */
  const runs = () => q('[...LPT.runs].map(r=>r.kind+(r.back?"<":""))');
  await q("launch('notepad');1"); await wait(30); const r1 = await runs(), cp1 = await q("wins.at(-1).el.style.clipPath");
  await wait(330); const done1 = await q("({c:wins.at(-1).el.style.clipPath,n:LPT.n,cv:!!document.getElementById('lpcv')})");
  ok('9. a window opened from the start menu (launch): corner to corner, hidden at first, all of it shown after; the layer goes', r1.includes('c2c') && /inset/.test(cp1) && done1.c == '' && done1.n >= 1 && !done1.cv, [r1, cp1, done1]);
  await q("(()=>{const b=document.createElement('button');wins.at(-1).body.appendChild(b);b.onclick=()=>calc();b.click();return 1})()"); await wait(30);
  ok('10. a window opened by a click in another window: side to side', (await runs()).includes('s2s'), await runs()); await wait(350);
  const W0 = "wins.find(w=>w.app=='notepad')";
  await q(W0 + ".el.querySelector('.mn').click();1"); await wait(60); const m1 = await q(`({d:${W0}.el.style.display,min:${W0}.min,r:[...LPT.runs].map(r=>r.kind),pe:${W0}.el.style.pointerEvents})`);
  await wait(300); const m2 = await q(`${W0}.el.style.display`);
  ok('11. minimize: still on the screen (taking no clicks) while it goes, hidden after; minimized at once for the rest of the desktop', m1.d == 'flex' && m1.min && m1.r.includes('min') && m1.pe == 'none' && m2 == 'none', [m1, m2]);
  await q(W0 + ".focus();1"); await wait(30); const m3 = await runs(); await wait(300);
  ok('12. restoring it: the drop backward, and it is all there after', m3.includes('min<') && await q(`${W0}.el.style.display=='flex'&&${W0}.el.style.clipPath==''`), m3);
  const g0 = await q(`(()=>{const e=${W0}.el;return [e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]})()`);
  await q(W0 + ".el.querySelector('.mx').click();1"); await wait(40); const x1 = await q(`(()=>{const e=${W0}.el;return {w:e.offsetWidth,max:e.classList.contains('max'),r:[...LPT.runs].map(r=>r.kind)}})()`);
  await wait(300); const x2 = await q(`(()=>{const e=${W0}.el;return {w:e.offsetWidth,dw:$('#desk').clientWidth,c:e.style.clipPath}})()`);
  ok('13. maximize: its size as it was while the frame is drawn, the whole screen after (its size changed once)', x1.max && x1.r.includes('max') && x1.w == g0[2] && x2.w >= x2.dw - 10 && x2.c == '', [g0, x1, x2]);
  await q(W0 + ".el.querySelector('.mx').click();1"); await wait(40); const x3 = await q(`(()=>{const e=${W0}.el;return {w:e.offsetWidth,r:[...LPT.runs].map(r=>r.kind)}})()`);
  await wait(300); const x4 = await q(`(()=>{const e=${W0}.el;return [e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]})()`);
  ok('14. restore: maximized while the frame gathers, its own size and place after', x3.r.includes('res') && x3.w > g0[2] && JSON.stringify(x4) == JSON.stringify(g0), [x3, x4, g0]);
  const n0 = await q('wins.length'); await q(W0 + ".close();1"); await wait(40);
  const c1 = await q(`({n:wins.length,on:[...document.querySelectorAll('#desk > .win')].length,r:[...LPT.runs].map(r=>r.kind)})`); await wait(300);
  const c2 = await q("[...document.querySelectorAll('#desk > .win')].length");
  ok('15. close: gone at once (from the windows, the taskbar and the page), its frame folding away where it was', c1.n == n0 - 1 && c1.r.includes('cls') && c2 == c1.on, [n0, c1, c2]);
  /* Reduce motion */
  await q("S.rmotion=true;applySet();launch('notepad');1"); await wait(30); const rm1 = await q("({r:LPT.runs.size,c:wins.at(-1).el.style.clipPath})");
  await q("wins.at(-1).close();1"); const rm2 = await q("[...document.querySelectorAll('#desk > .win')].length");
  ok('16. Reduce motion: no transitions (opened and closed at once)', rm1.r == 0 && rm1.c == '' && rm2 == c2 - 0, [rm1, rm2, c2]);
  await q("S.rmotion=false;applySet();1");
  /* (Part 17b) the start menu, the taskbar's pop-ups, right-click menus, the taskbar's buttons */
  const pr = () => q('[...LPT.runs].filter(r=>r.page).map(r=>r.kind+":"+(r.G.dir|0))');
  await q("document.body.classList.remove('top','left','right');$('#start').click();1"); await wait(30); const sm1 = await pr(), smc1 = await q("$('#menu').style.clipPath");
  /* its 200 ms may take longer on a busy computer (GitHub, 2026-12-25): looked at when the transition says it is over, within 3 s */
  await wait(250); await p.waitForFunction(() => !LPT.runs.size, null, {timeout: 3000}).catch(() => 0); const sm2 = await q("({c:$('#menu').style.clipPath,d:getComputedStyle($('#menu')).display,pv:!!document.getElementById('lppv')})");
  ok('23. the start menu opens from the start button, upward with the taskbar at the bottom (hidden at first, all of it after; the layer goes)', sm1.includes('smo:0') && /inset/.test(smc1) && sm2.c == '' && sm2.d != 'none' && !sm2.pv, [sm1, smc1, sm2]);
  await q("$('#start').click();1"); await wait(30); const sm3 = await q("({d:getComputedStyle($('#menu')).display,r:[...LPT.runs].filter(r=>r.page).map(r=>r.kind)})");
  ok('24. ...closing: gone at once, its frame folding back into the start button', sm3.d == 'none' && sm3.r.includes('smc'), sm3); await wait(250);
  await q("document.body.classList.add('top');$('#start').click();1"); await wait(30); const sm4 = await pr(); await wait(250); await q("$('#start').click();document.body.classList.remove('top');1"); await wait(250);
  ok('25. with the taskbar at the top: downward (the same menu, where it was)', sm4.includes('smo:1'), sm4);
  await q("(()=>{const r=$('#tray').getBoundingClientRect();$('#tray').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:r.left+5,clientY:r.top+5}));$('#tray').click();return 1})()"); await wait(30);
  const fl = await q("({r:[...LPT.runs].filter(r=>r.page).map(r=>r.kind),c:($('#calp')||{style:{}}).style.clipPath})"); await wait(250);
  ok('26. a taskbar pop-up (the calendar) from above the button clicked, hidden at first', fl.r.includes('pop') && /inset/.test(fl.c), fl);
  await q("($('#calp')||{remove(){}}).remove();cmenu(300,200,[['One',()=>0],['Two',()=>0]]);1"); await wait(30);
  const cm = await q("({r:[...LPT.runs].filter(r=>r.page).map(r=>r.kind+':'+r.G.corner)})"); await wait(250); await q("cmenuClose();1");
  ok('27. a right-click menu opens from its corner at the pointer', cm.r.some(x => /^ctx:/.test(x)), cm);
  await q("launch('notepad');1"); await wait(300); await q("launch('calc');1"); await wait(300);
  await q("(()=>{const W=wins.find(w=>w.app=='notepad');W.tb.click();return 1})()"); await wait(20); const tbb = await q("[...LPT.runs].filter(r=>r.page).map(r=>r.kind)"); await wait(250);
  ok('28. a window\'s taskbar button, clicked to switch to it: its outline traced', tbb.includes('tbb'), tbb);
  await q("S.rmotion=true;applySet();$('#start').click();1"); await wait(20); const rmm = await q("({r:LPT.runs.size,c:$('#menu').style.clipPath})"); await q("$('#start').click();S.rmotion=false;applySet();1");
  ok('29. Reduce motion: none for menus either', rmm.r == 0 && rmm.c == '', rmm);
  /* Display Properties */
  await q("(()=>{personalize('colors');return 1})()"); await wait(800);
  const dp = await q("(()=>{const t=document.querySelector('#dlpac'),m=document.querySelector('#dlpacm'),r=document.querySelector('#dlpbr');return t&&m&&r?{on:t.checked,dis:m.disabled,opts:[...m.options].map(o=>o.textContent).join(),min:r.min,max:r.max,v:r.value,lab:t.parentElement.textContent.trim(),out:document.querySelector('#dlpbrv').textContent}:null})()");
  ok('17. Display Properties › Colours and theme: "The window transitions (LitePoint)" with Normal / Negative / Complementary, off (white) by default; the light from 0 to 100, at 100', dp && !dp.on && dp.dis && dp.opts == 'Normal,Negative,Complementary' && dp.min == '0' && dp.max == '100' && dp.v == '100' && /window transitions \(LitePoint\)/.test(dp.lab), dp);
  const white = await q('lpCols().core');
  await q("(()=>{const c=document.querySelector('#dlpac');c.checked=true;c.onchange({target:c});const s=document.querySelector('#dlpacm');s.value='comp';s.onchange({target:s});return 1})()"); await wait(100);
  const col = await q("({c:lpCols(),hex:acVariant(S.accent,'comp'),k:[S.lpac,S.lpacm]})");
  ok('18. ticked: the light is the accent colour (here Complementary), lifted to glow; white when not ticked', white == '#f2f7ff' && col.c.hex == col.hex && col.c.core != white && col.k[0] === true && col.k[1] == 'comp', [white, col]);
  await q("(()=>{const r=document.querySelector('#dlpbr');r.value='0';r.oninput({target:r});return 1})()"); await wait(50);
  const z = await q("({b:lpBr(),o:document.querySelector('#dlpbrv').textContent,k:S.lpbr})");
  await q("launch('notepad');1"); await wait(30); const z1 = await q("({r:[...LPT.runs].map(r=>r.kind)})"); await wait(330);
  ok('19. the light at 0: off (no light), the window still opens on the same timing', z.b == 0 && z.k === 0 && /Off/.test(z.o) && z1.r.includes('c2c'), [z, z1]);
  ok('20. its keys are Display Properties\' (kept with the account\'s settings)', await q("['lpac','lpacm','lpbr'].every(k=>DKEYS.includes(k)&&k in DEFS.disp)"));
  const idx = fs.readFileSync(path.join(ROOT, 'desktop/settings-index.json'), 'utf8');
  ok('21. the search in Settings finds it, and its two choices', /LitePoint/.test(idx) && /Window transitions/.test(idx) && /Menu transitions/.test(idx));
  /* (1.6.3 Part 18, step 2) Fade: its scenes at every kind, then real windows and menus with it chosen */
  const FD = await p.evaluate(() => { const g = {f: {x: 100, y: 80, w: 420, h: 300}, s: {x: 0, y: 0, w: 1274, h: 748}, b: [262, 777]}, o = {};
    for (const k of ['c2c', 's2s', 'max', 'min', 'res', 'cls', 'smo', 'smc', 'pop', 'ctx', 'tbb']) o[k] = [0, .25, .5, .75, 1].map(t => trScene(TR_FADE, k, t, {f: g.f, s: g.s, b: g.b, dir: 0, corner: 0}));
    return o });
  ok('30. Fade: a window opens by fading in and growing from 96 %, with no lines or points; closing is the reverse',
    FD.c2c[0].op == 0 && FD.c2c[4].op == 1 && FD.c2c[0].zoom == .96 && FD.c2c[4].zoom == 1 && FD.c2c.every((x, i, a) => !i || x.op >= a[i - 1].op) &&
    !FD.c2c[2].L.length && !FD.c2c[2].P.length && FD.cls[0].op == 1 && FD.cls[4].op == 0 && FD.cls[4].zoom == .96 && FD.s2s[0].op == 0 && FD.s2s[4].op == 1, [FD.c2c[0], FD.c2c[4], FD.cls[4]]);
  ok('31. Fade: minimizing fades it and shrinks it into its taskbar button (restoring backward); a taskbar button has no transition of its own',
    FD.min[4].op == 0 && FD.min[4].zoom <= .07 && JSON.stringify(FD.min[4].at) == JSON.stringify([262, 777]) && FD.tbb[2].op == 1 && !FD.tbb[2].L.length, [FD.min[4], FD.tbb[2]]);
  ok('32. Fade: maximizing and restoring cross-fade the old box and the new one (out, then in)',
    FD.max[1].geo == 'from' && FD.max[0].op == 1 && FD.max[1].op > 0 && FD.max[1].op < 1 && FD.max[2].geo == 'to' && FD.max[2].op == 0 && FD.max[4].op == 1 && FD.res[1].geo == 'from' && FD.res[3].op > 0, [FD.max[1], FD.max[2], FD.res[3]]);
  ok('33. Fade: the start menu, the taskbar\'s pop-ups and right-click menus fade in place (nothing clipped, no frames drawn)',
    FD.smo[0].op == 0 && FD.smo[4].op == 1 && FD.smo[2].clip == null && !FD.smo[2].L.length && FD.smc[4].op == 0 && FD.pop[1].op > 0 && FD.ctx[0].op == 0 && FD.ctx[4].op == 1, [FD.smo[2], FD.smc[4], FD.pop[1]]);
  await q("S.trs='fade';S.trm='fade';applySet();1");
  await q("launch('notepad');1"); await wait(60);
  const f1 = await q("(()=>{const e=wins.at(-1).el,s=getComputedStyle(e);return {op:+s.opacity,tr:s.transform,r:[...LPT.runs].map(x=>x.kind+':'+x.suite)}})()");
  await wait(340);
  const f2 = await q("(()=>{const e=wins.at(-1).el;return {op:e.style.opacity,tr:e.style.transform,c:e.style.clipPath}})()");
  ok('34. opened with Fade chosen: faded and grown at first, the whole window after (opacity and transform put back)',
    f1.op < 1 && /matrix/.test(f1.tr) && f1.r.includes('c2c:1') && f2.op == '' && f2.tr == '' && f2.c == '', [f1, f2]);
  const W1 = "wins.find(w=>w.app=='notepad')";
  await q(W1 + ".el.querySelector('.mn').click();1"); await wait(120);
  const f3 = await q(`(()=>{const e=${W1}.el,s=getComputedStyle(e);return {op:+s.opacity,tr:s.transform,o:s.transformOrigin,d:e.style.display}})()`);
  await wait(300);
  const f4 = await q(`${W1}.el.style.display`);
  ok('35. Fade minimizing: while it goes it is faded and shrunk toward its taskbar button, then hidden', f3.op < .9 && f3.op > 0 && /matrix/.test(f3.tr) && f3.d != 'none' && f4 == 'none', [f3, f4]);
  await q(W1 + ".focus();1"); await wait(120);
  const f5 = await q(`(()=>{const e=${W1}.el,s=getComputedStyle(e);return {op:+s.opacity,tr:s.transform,d:e.style.display}})()`);
  await wait(300);
  const f6 = await q(`(()=>{const e=${W1}.el;return {op:e.style.opacity,d:e.style.display,c:e.style.clipPath}})()`);
  ok('36. restoring it plays that backward: faded in from the button, whole after', f5.op > 0 && f5.op < 1 && f5.d == 'flex' && f6.op == '' && f6.d == 'flex' && f6.c == '', [f5, f6]);
  const n0f = await q("document.querySelectorAll('#desk > .win').length");
  await q(`(()=>{window.__c=${W1}.el;${W1}.close();return 1})()`); await wait(60);
  const f7 = await q("(()=>{const e=window.__c,s=e?getComputedStyle(e):null;return {op:s?+s.opacity:null,on:!!e&&e.isConnected,r:[...LPT.runs].map(x=>x.kind)}})()");
  await wait(300);
  const f8 = await q("({on:!!(window.__c&&window.__c.isConnected),n:document.querySelectorAll('#desk > .win').length})");
  ok('37. Fade closing: the window fades where it stood and is gone after its 240 ms', f7.on && f7.op < 1 && f7.r.includes('cls') && !f8.on && f8.n == n0f - 1, [f7, f8, n0f]);
  await q("$('#start').click();1"); await wait(40);
  const m1f = await q("(()=>{const m=$('#menu'),s=getComputedStyle(m);return {op:+s.opacity,r:[...LPT.runs].filter(x=>x.page).map(x=>x.kind+':'+x.suite)}})()");
  await wait(240);
  const m2f = await q("(()=>{const m=$('#menu');return {op:m.style.opacity,d:getComputedStyle(m).display}})()");
  ok('38. Fade: the start menu fades in place, all of it after (the menus\' own choice is the one used)', m1f.r.includes('smo:1') && m1f.op < 1 && m2f.op == '' && m2f.d != 'none', [m1f, m2f]);
  /* (1.6.3 Part 18) menus closing with Fade: kept on screen for it, not hidden first */
  await q("$('#start').click();1"); await wait(40);
  const mc1 = await q("(()=>{const m=$('#menu'),s=getComputedStyle(m);return {d:s.display,op:+s.opacity,r:[...LPT.runs].filter(x=>x.page).map(x=>x.kind+':'+x.suite)}})()");
  await wait(220);
  const mc2 = await q("(()=>{const m=$('#menu');return {d:getComputedStyle(m).display,op:m.style.opacity}})()");
  ok('38a. Fade: the start menu closing is kept on screen while it fades (not hidden first), and gone after its 160 ms',
    mc1.d != 'none' && mc1.op > 0 && mc1.op < 1 && mc1.r.includes('smc:1') && mc2.d == 'none' && mc2.op == '', [mc1, mc2]);
  await q("qsToggle();1"); await wait(250);
  await q("window.__q=$('#qsp');qsToggle();1"); await wait(40);
  /* (a busy machine: its first picture may come later than that; looked at picture by picture until the fade is under way, or it is gone) */
  await q("new Promise(r=>{const t=performance.now(),f=()=>{const p=window.__q;!p.isConnected||+getComputedStyle(p).opacity<1||performance.now()-t>1000?r(1):requestAnimationFrame(f)};f()})");
  const pc1 = await q("(()=>{const p=window.__q,s=getComputedStyle(p);return {on:p.isConnected,d:s.display,op:+s.opacity,id:p.id,ar:p.getAttribute('aria-hidden'),q:!!$('#qsp'),r:[...LPT.runs].filter(x=>x.page).map(x=>x.kind+':'+x.suite+(x.back?':back':''))}})()");
  await wait(220);
  const pc2 = await q("({on:!!(window.__q&&window.__q.isConnected),q:!!$('#qsp')})");
  ok('38b. Fade: a taskbar pop-up closing stays for its fade (the transition played backward), its id gone at once so a second press opens a new one, taken away after',
    pc1.on && pc1.d != 'none' && pc1.op > 0 && pc1.op < 1 && pc1.id == '' && pc1.ar == 'true' && pc1.r.some(x => /^pop:1:back$/.test(x)) && !pc1.q && !pc2.on && !pc2.q, [pc1, pc2]);
  await q("cmenu(300,200,[['One',()=>0],['Two',()=>0]]);1"); await wait(220);
  await q("window.__c2=document.querySelector('.ctx');cmenuClose();1"); await wait(40);
  const cc1 = await q("(()=>{const m=window.__c2,s=getComputedStyle(m);return {on:m.isConnected,op:+s.opacity,r:[...LPT.runs].filter(x=>x.page).map(x=>x.kind+':'+x.suite+(x.back?':back':''))}})()");
  await wait(220);
  const cc2 = await q("({on:!!(window.__c2&&window.__c2.isConnected),n:document.querySelectorAll('.ctx').length})");
  ok('38c. Fade: a right-click menu closing stays for its fade too, then goes',
    cc1.on && cc1.op > 0 && cc1.op < 1 && cc1.r.some(x => /^ctx:1:back$/.test(x)) && !cc2.on && cc2.n == 0, [cc1, cc2]);
  await q("S.trm='lp';S.trs='lp';applySet();$('#start').click();1"); await wait(240);
  await q("$('#start').click();1"); await wait(20);
  const lc = await q("({d:getComputedStyle($('#menu')).display,r:[...LPT.runs].filter(x=>x.page).map(x=>x.kind)})");
  await wait(240);
  ok('38d. LitePoint keeps hiding the menu at once, its frame folding into the start button', lc.d == 'none' && lc.r.includes('smc'), lc);
  /* Display Properties' two choices */
  await q("personalize('colors');1"); await wait(800);
  const TROWS = await q("(()=>{const a=document.querySelector('#dtrs'),b=document.querySelector('#dtrm'),r=document.querySelector('.lprow');return a&&b&&r?{a:[...a.options].map(o=>[o.value,o.textContent]),b:[...b.options].map(o=>o.value),v:[a.value,b.value],hid:getComputedStyle(r).display}:null})()");
  ok('39. Display Properties › Colours and theme: a suite for windows and one for menus, LitePoint, Fade, Zoom, Reveal and None, LitePoint by default',
    TROWS && JSON.stringify(TROWS.a) == JSON.stringify([['lp', 'LitePoint'], ['fade', 'Fade'], ['zoom', 'Zoom'], ['reveal', 'Reveal'], ['none', 'None']]) && TROWS.b.join() == 'lp,fade,zoom,reveal,none' && TROWS.v.join() == 'lp,lp' && TROWS.hid != 'none', TROWS);
  await q("(()=>{const a=document.querySelector('#dtrs');a.value='fade';a.onchange({target:a});return 1})()"); await wait(80);
  const TROWS2 = await q("({k:S.trs,hid:getComputedStyle(document.querySelector('.lprow')).display,br:getComputedStyle(document.querySelector('.lpbrrow')).display})");
  ok('40. choosing Fade keeps it with the account and puts LitePoint\'s own colour and light rows away', TROWS2.k == 'fade' && TROWS2.hid == 'none' && TROWS2.br == 'none', TROWS2);
  await q("(()=>{const a=document.querySelector('#dtrs');a.value='lp';a.onchange({target:a});return 1})()"); await wait(80);
  ok('41. ...and choosing LitePoint brings them back', await q("getComputedStyle(document.querySelector('.lprow')).display!='none' && S.trs=='lp'"));
  ok('42. the two choices\' keys are Display Properties\' too, kept with the account', await q("['trs','trm','lpac','lpacm','lpbr'].every(k=>DKEYS.includes(k)&&k in DEFS.disp)"));
  const nsrc = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolf-native.c'), 'utf8');
  ok('22. the native desktop uses the same scenes (litepoint.h), and reads the same keys', /#include "litepoint.h"/.test(nsrc) && /jbool\(s, "lpac"\)/.test(nsrc) && /"lpacm"/.test(nsrc) && /"lpbr"/.test(nsrc));
  const dsrc = fs.readFileSync(path.join(ROOT, 'iso/sys/apps/settings_disp.c'), 'utf8');
  ok('43. Native Settings lists the same choices, with Fade named as one that needs the desktop\'s compositor and None as one it draws', /dsel_cb\("dtrs"/.test(dsrc) && /dsel_cb\("dtrm"/.test(dsrc) && /"Fade" TR_WITH/.test(dsrc) && /#define TR_WITH " \(with the desktop's compositor\)"/.test(dsrc) && !/None \(with/.test(dsrc) && /"trs"/.test(dsrc) && /"trm"/.test(dsrc));
  /* (1.6.3 Part 18, step 2) Zoom: its scenes at every kind, then real windows and menus with it chosen */
  const ZM = await p.evaluate(() => { const g = {f: {x: 100, y: 80, w: 420, h: 300}, s: {x: 0, y: 0, w: 1274, h: 748}, b: [262, 777], o: [180, 650]}, o = {};
    for (const k of ['c2c', 's2s', 'max', 'min', 'res', 'cls', 'smo', 'smc', 'pop', 'ctx', 'tbb']) o[k] = [0, .25, .5, .75, 1].map(t => trScene(TR_ZOOM, k, t, {f: g.f, s: g.s, b: g.b, o: g.o, dir: 0, corner: 2}));
    return o });
  ok('44. Zoom: a window grows out of where it was opened (from 10 % about the thing clicked to all of it), with no fading and no lines',
    ZM.c2c[0].zoom == .1 && JSON.stringify(ZM.c2c[0].at) == JSON.stringify([180, 650]) && ZM.c2c[4].zoom == 1 && ZM.c2c[4].op == 1 && !ZM.c2c[2].L.length && !ZM.c2c[2].P.length && ZM.s2s[0].zoom == .1, [ZM.c2c[0], ZM.c2c[4]]);
  ok('45. Zoom: minimizing shrinks it into its taskbar button (restoring backward), closing into its own middle; a taskbar button has no transition of its own',
    ZM.min[0].zoom == 1 && ZM.min[4].zoom <= .07 && JSON.stringify(ZM.min[4].at) == JSON.stringify([262, 777]) && ZM.cls[0].zoom == 1 && ZM.cls[4].zoom <= .11 && ZM.tbb[2].zoom == null && !ZM.tbb[2].L.length, [ZM.min[4], ZM.cls[4]]);
  ok('46. Zoom: maximizing and restoring pull the window in to 90 % and grow the other box out of it (its size changed once, at the half-way point)',
    ZM.max[1].geo == 'from' && ZM.max[2].geo == 'to' && ZM.max[2].zoom > .85 && ZM.max[2].zoom < .95 && ZM.max[4].zoom == 1 && ZM.res[1].geo == 'from' && ZM.res[3].zoom > .9, [ZM.max[1], ZM.max[2], ZM.res[3]]);
  ok('47. Zoom: menus grow out of their button, a right-click menu out of its corner; the start menu shrinks back into its button',
    ZM.smo[0].zoom == .08 && JSON.stringify(ZM.smo[0].at) == JSON.stringify([262, 777]) && ZM.smo[4].zoom == 1 && ZM.smc[4].zoom <= .09 && ZM.pop[0].zoom == .08 &&
    JSON.stringify(ZM.ctx[0].at) == JSON.stringify([520, 380]) && ZM.ctx[4].zoom == 1, [ZM.smo[0], ZM.ctx[0], ZM.smc[4]]);
  await q("S.trs='zoom';S.trm='zoom';applySet();1");
  await q("launch('notepad');1"); await wait(60);
  const zo1 = await q("(()=>{const e=wins.at(-1).el,s=getComputedStyle(e);return {tr:s.transform,o:e.style.transformOrigin,op:e.style.opacity,r:[...LPT.runs].map(x=>x.kind+':'+x.suite)}})()");
  await wait(340);
  const zo2 = await q("(()=>{const e=wins.at(-1).el;return {tr:e.style.transform,op:e.style.opacity,c:e.style.clipPath}})()");
  ok('48. opened with Zoom chosen: drawn small and grown to all of it, no fading at all (its scale and origin put back after)',
    /matrix/.test(zo1.tr) && zo1.op == '' && !/%/.test(zo1.o) && zo1.r.includes('c2c:2') && zo2.tr == '' && zo2.op == '' && zo2.c == '', [zo1, zo2]);
  await q(`(()=>{const W=wins.find(w=>w.app=='notepad'),b=document.createElement('button');b.style.cssText='position:absolute;left:40px;top:50px;width:60px;height:20px';W.body.appendChild(b);b.onclick=()=>calc();
    const r=b.getBoundingClientRect(),D=$('#desk'),d=D.getBoundingClientRect(),k=D.clientWidth/(d.width||1);window.__exp=[(r.left+r.width/2-d.left)*k,(r.top+r.height/2-d.top)*k];b.click();b.remove();return 1})()`);
  await wait(50);
  const zo3 = await q("(()=>{const run=[...LPT.runs].at(-1);return {kind:run.kind,suite:run.suite,o:run.G.o,exp:window.__exp}})()");
  ok('49. ...its scale centred on the thing clicked (a button in the parent window), not on the new window\'s own middle',
    zo3.kind == 's2s' && zo3.suite == 2 && zo3.o && Math.abs(zo3.o[0] - zo3.exp[0]) < 1.5 && Math.abs(zo3.o[1] - zo3.exp[1]) < 1.5, zo3);
  await wait(300);
  const ZW = "wins.find(w=>w.app=='notepad')";
  await q(ZW + ".el.querySelector('.mn').click();1"); await wait(120);
  const zo4 = await q(`(()=>{const e=${ZW}.el,s=getComputedStyle(e);return {tr:s.transform,d:e.style.display}})()`);
  await wait(300);
  const zo5 = await q(`${ZW}.el.style.display`);
  ok('50. Zoom minimizing: scaled toward its taskbar button while it goes (no fading), then hidden', /matrix/.test(zo4.tr) && zo4.d != 'none' && zo5 == 'none', [zo4, zo5]);
  await q(ZW + ".focus();1"); await wait(120);
  const zo6 = await q(`(()=>{const e=${ZW}.el,s=getComputedStyle(e);return {tr:s.transform,d:e.style.display}})()`); await wait(300);
  const zo7 = await q(`(()=>{const e=${ZW}.el;return {tr:e.style.transform,d:e.style.display}})()`);
  ok('51. restoring it plays that backward: grown out of the button, whole after', /matrix/.test(zo6.tr) && zo6.d == 'flex' && zo7.tr == '' && zo7.d == 'flex', [zo6, zo7]);
  const g0z = await q(`(()=>{const e=${ZW}.el;return [e.offsetWidth,e.offsetHeight]})()`);
  await q(ZW + ".el.querySelector('.mx').click();1"); await wait(40);
  const zo8 = await q(`(()=>{const e=${ZW}.el;return {w:e.offsetWidth,max:e.classList.contains('max'),geo:[...LPT.runs].map(r=>r.geo)}})()`);
  await wait(300);
  const zo9 = await q(`(()=>{const e=${ZW}.el;return {w:e.offsetWidth,dw:$('#desk').clientWidth,tr:e.style.transform,c:e.style.clipPath}})()`);
  ok('52. Zoom maximizing: its size as it was while the window is pulled in, the whole screen after (its scale put back)',
    zo8.max && zo8.w == g0z[0] && zo8.geo.includes('from') && zo9.w >= zo9.dw - 10 && zo9.tr == '' && zo9.c == '', [g0z, zo8, zo9]);
  await q(ZW + ".el.querySelector('.mx').click();1"); await wait(40);
  const zoA = await q(`(()=>{const e=${ZW}.el;return {w:e.offsetWidth,geo:[...LPT.runs].map(r=>r.geo)}})()`);
  await wait(300);
  const zoB = await q(`(()=>{const e=${ZW}.el;return {w:e.offsetWidth,h:e.offsetHeight,tr:e.style.transform}})()`);
  ok('53. ...restoring: maximized while it gathers, its own size and place after', zoA.geo.includes('from') && zoA.w > g0z[0] && zoB.w == g0z[0] && zoB.h == g0z[1] && zoB.tr == '', [g0z, zoA, zoB]);
  const n0z = await q("document.querySelectorAll('#desk > .win').length");
  await q(`(()=>{window.__z=${ZW}.el;${ZW}.close();return 1})()`); await wait(60);
  const zoC = await q("(()=>{const e=window.__z,s=e?getComputedStyle(e):null;return {on:!!e&&e.isConnected,tr:s?s.transform:null,r:[...LPT.runs].map(x=>x.kind)}})()");
  await wait(300);
  const zoD = await q("({on:!!(window.__z&&window.__z.isConnected),n:document.querySelectorAll('#desk > .win').length})");
  ok('54. Zoom closing: the window shrinks where it stood and is gone after its 240 ms', zoC.on && /matrix/.test(zoC.tr) && zoC.r.includes('cls') && !zoD.on && zoD.n == n0z - 1, [zoC, zoD, n0z]);
  await q("$('#start').click();1"); await wait(40);
  const zm1 = await q("(()=>{const m=$('#menu'),s=getComputedStyle(m);return {tr:s.transform,o:s.transformOrigin,op:m.style.opacity,r:[...LPT.runs].filter(x=>x.page).map(x=>x.kind+':'+x.suite)}})()");
  await wait(240);
  const zm2 = await q("(()=>{const m=$('#menu');return {tr:m.style.transform,d:getComputedStyle(m).display}})()");
  ok('55. Zoom: the start menu grows out of the start button, all of it after (the menus\' own choice is the one used)',
    zm1.r.includes('smo:2') && /matrix/.test(zm1.tr) && zm1.op == '' && !/%/.test(zm1.o) && zm2.tr == '' && zm2.d != 'none', [zm1, zm2]);
  await q("$('#start').click();1"); await wait(40);
  const zm3 = await q("(()=>{const m=$('#menu'),s=getComputedStyle(m);return {d:s.display,tr:s.transform,r:[...LPT.runs].filter(x=>x.page).map(x=>x.kind+':'+x.suite)}})()");
  await wait(220);
  const zm4 = await q("({d:getComputedStyle($('#menu')).display,tr:$('#menu').style.transform})");
  ok('56. Zoom: the start menu closing is kept on screen while it shrinks into the start button, gone after its 160 ms',
    zm3.d != 'none' && /matrix/.test(zm3.tr) && zm3.r.includes('smc:2') && zm4.d == 'none' && zm4.tr == '', [zm3, zm4]);
  await q("qsToggle();1"); await wait(250);
  await q("window.__q2=$('#qsp');qsToggle();1"); await wait(40);
  const zp = await q("(()=>{const p=window.__q2,s=getComputedStyle(p);return {on:p.isConnected,op:p.style.opacity,tr:s.transform,r:[...LPT.runs].filter(x=>x.page).map(x=>x.kind+':'+x.suite+(x.back?':back':''))}})()");
  await over(200);
  ok('57. Zoom: a taskbar pop-up closing shrinks away (the transition played backward) and is taken away after',
    zp.on && /matrix/.test(zp.tr) && zp.r.some(x => /^pop:2:back$/.test(x)) && !(await q("!!(window.__q2&&window.__q2.isConnected)")), zp);
  await q("S.trs='lp';S.trm='lp';applySet();personalize('colors');1"); await wait(800);
  const zr = await q("(()=>{const a=document.querySelector('#dtrs'),b=document.querySelector('#dtrm');return a&&b?{a:[...a.options].map(o=>[o.value,o.textContent]),b:[...b.options].map(o=>o.value),v:[a.value,b.value]}:null})()");
  ok('58. Display Properties › Colours and theme: Zoom is the third suite for windows and for menus', zr && JSON.stringify(zr.a) == JSON.stringify([['lp', 'LitePoint'], ['fade', 'Fade'], ['zoom', 'Zoom'], ['reveal', 'Reveal'], ['none', 'None']]) && zr.b.join() == 'lp,fade,zoom,reveal,none' && zr.v.join() == 'lp,lp', zr);
  await q("(()=>{const a=document.querySelector('#dtrs'),b=document.querySelector('#dtrm');a.value='zoom';a.onchange({target:a});b.value='zoom';b.onchange({target:b});return 1})()"); await wait(80);
  const zr2 = await q("({k:[S.trs,S.trm],lp:getComputedStyle(document.querySelector('.lprow')).display,br:getComputedStyle(document.querySelector('.lpbrrow')).display})");
  ok('59. choosing Zoom keeps it with the account and puts LitePoint\'s own colour and light rows away', zr2.k.join() == 'zoom,zoom' && zr2.lp == 'none' && zr2.br == 'none', zr2);
  ok('60. Native Settings lists Zoom too, and says what it needs; the shell draws it and Fade with its compositor alone (1.6.5 Part 11)',
    /"Zoom" TR_WITH/.test(dsrc) && /#define TR_WITH " \(with the desktop's compositor\)"/.test(dsrc) && /strcmp\(v, "zoom"\)/.test(dsrc) && /if \(v && comp_mags\(\) && \(!strcmp\(v, "fade"\) \|\| !strcmp\(v, "zoom"\)\)\) return v\[0\] == 'f' \? TR_FADE : TR_ZOOM;/.test(nsrc));
  await q("S.trs='lp';S.trm='lp';applySet();1");
  /* (1.6.5 Part 11) Native's Fade and Zoom, the page's own at every kind, time and menu corner; Zoom once with the place a window was opened from and once without */
  { const pf = await p.evaluate(K => K.map(({k, t, G}) => [trScene(TR_FADE, k, t, G), trScene(TR_ZOOM, k, t, G), trScene(TR_ZOOM, k, t, {...G, o: G.b})]), keys), bad = [], mid = G => [G.f.x + G.f.w / 2, G.f.y + G.f.h / 2];
    pf.forEach((a, i) => [natf, natz, natzo].forEach((n, j) => { const x = a[j], y = n[i], at = x.at || mid(keys[i].G); if (!(near(x.op, y.op) && x.geo == y.geo && (x.zoom == null) == (y.zoom == null) && (x.zoom == null || (Math.abs(x.zoom - y.zoom) < 1e-5 && near(at[0], y.at[0]) && near(at[1], y.at[1]))) && !y.L.length && !y.P.length && !y.clip)) bad.push([j, keys[i], x, y]) }));
    ok('60b. Fade and Zoom: the page and litepoint.h the same at ' + 3 * pf.length + ' moments', !bad.length, bad.slice(0, 2)) }
  /* (Part 34) Native's Reveal: the page's clip scenes and litepoint.h's at every kind, time, taskbar side and menu corner */
  { const pgr = await p.evaluate(K => K.map(({k, t, G}) => { const o = trScene(TR_REVEAL, k, t, G); return {ms: LP_MS[k], ...o} }), keys);
    const badr = []; pgr.forEach((a, i) => { if (!same(a, natr[i])) badr.push({k: keys[i].k, t: keys[i].t, page: a, native: natr[i]}) });
    ok('22c. Reveal is drawn on the native desktop too: the page\'s scenes and litepoint.h\'s agree at ' + pgr.length + ' moments of the eleven transitions, two windows, the taskbar on each side, the menus\' corners', !badr.length, badr.slice(0, 2));
    const tbbb = pgr.map((a, i) => [a, natr[i]]).filter(([a], i) => keys[i].k == 'tbb');
    ok('22d. ...and a taskbar button has no transition in either (no clip, nothing drawn)', tbbb.length && tbbb.every(([a, n]) => !a.clip && !n.clip && !a.L.length && !n.L.length && !a.P.length && !n.P.length)); }
  /* (1.6.3 Part 18, step 2) Reveal: its scenes at every kind, then real windows and menus with it chosen */
  const RV = await p.evaluate(() => { const g = {f: {x: 100, y: 80, w: 420, h: 300}, s: {x: 0, y: 0, w: 1274, h: 748}, b: [262, 777]}, o = {};
    for (const k of ['c2c', 's2s', 'max', 'min', 'res', 'cls', 'smo', 'smc', 'pop', 'ctx', 'tbb']) o[k] = [0, .25, .5, .75, 1].map(t => trScene(TR_REVEAL, k, t, {f: g.f, s: g.s, b: g.b, dir: 0, corner: 2}));
    return o });
  const ctr = c => c ? [c.x + c.w / 2, c.y + c.h / 2] : null;
  ok('61. Reveal: a window is uncovered from its own middle outward by a widening clip -- nothing faded, no lines, no scale',
    RV.c2c[0].clip.w == 0 && near(ctr(RV.c2c[0].clip)[0], 310) && RV.c2c[2].clip.w > 0 && RV.c2c[2].clip.w < 420 && RV.c2c[4].clip.w == 420 &&
    RV.c2c.every(x => !x.L.length && !x.P.length && x.op == null && x.zoom == null), [RV.c2c[0].clip, RV.c2c[2].clip]);
  ok('62. ...and closing covers it back into that middle (no frame folded, no spark)',
    RV.cls[0].clip.w == 420 && RV.cls[2].clip.w > 0 && RV.cls[2].clip.w < 420 && RV.cls[4].clip.w == 0 && near(ctr(RV.cls[4].clip)[0], 310) && !RV.cls[2].L.length && !RV.cls[2].P.length, [RV.cls[2].clip, RV.cls[4].clip]);
  ok('63. Reveal: minimizing covers it into its taskbar button (the clip moves there as it shrinks), restoring backward',
    RV.min[0].clip.w == 420 && ctr(RV.min[2].clip)[1] > 230 && RV.min[4].clip.w == 0 && near(ctr(RV.min[4].clip)[0], 262) && near(ctr(RV.min[4].clip)[1], 777), [ctr(RV.min[2].clip), RV.min[4].clip]);
  ok('64. Reveal: maximizing covers the old box into its middle, changes its size once, then uncovers the new one from its middle',
    RV.max[1].geo == 'from' && RV.max[1].clip.w < 420 && near(ctr(RV.max[1].clip)[0], 310) && RV.max[2].geo == 'to' && RV.max[2].clip.w < 1274 && RV.max[4].clip.w == 1274 &&
    RV.res[1].geo == 'from' && RV.res[1].clip.w < 1274 && RV.res[3].geo == 'to' && RV.res[3].clip.w < 420 && near(ctr(RV.res[3].clip)[0], 310), [RV.max[1].clip, RV.max[2].clip, RV.res[3].clip]);
  ok('65. Reveal: the start menu, the taskbar\'s pop-ups and right-click menus are uncovered from their middle, covered back inward; a taskbar button has no transition of its own',
    RV.smo[0].clip.w == 0 && near(ctr(RV.smo[0].clip)[0], 310) && RV.smo[4].clip.w == 420 && RV.smc[4].clip.w == 0 && RV.pop[0].clip.w == 0 && RV.ctx[0].clip.w == 0 &&
    RV.tbb[2].clip == null && !RV.tbb[2].L.length, [RV.smo[0].clip, RV.tbb[2]]);
  await q("S.trs='reveal';S.trm='reveal';applySet();1");
  await q("launch('notepad');1");   /* (looked at once it runs: it starts with the next frame, which a busy computer can give later than any fixed time; 350 ms at most) */
  for (let i = 0; i < 35 && !await q("[...LPT.runs].some(x=>x.el===wins.at(-1).el)"); i++) await wait(10); await wait(30);
  const rv1 = await q("(()=>{const e=wins.at(-1).el,s=getComputedStyle(e);return {clip:s.clipPath,tr:s.transform,op:s.opacity,r:[...LPT.runs].map(x=>x.kind+':'+x.suite)}})()");
  await wait(300);
  const rv2 = await q("(()=>{const e=wins.at(-1).el;return {clip:e.style.clipPath,tr:e.style.transform,op:e.style.opacity}})()");
  ok('66. opened with Reveal chosen: a clip widening from its middle while it is on screen, all of it after (nothing scaled or faded)',
    /inset/.test(rv1.clip) && rv1.tr == 'none' && rv1.op == '1' && rv1.r.includes('c2c:3') && rv2.clip == '' && rv2.tr == '' && rv2.op == '', [rv1, rv2]);
  const RW = "wins.find(w=>w.app=='notepad')";
  await q(RW + ".el.querySelector('.mn').click();1"); await wait(80);
  const rv3 = await q(`(()=>{const e=${RW}.el,s=getComputedStyle(e);return {clip:s.clipPath,d:e.style.display,r:[...LPT.runs].map(r=>r.kind)}})()`);
  await over(280);
  const rv4 = await q(`${RW}.el.style.display`);
  ok('67. Reveal minimizing: its clip shrinks toward its taskbar button while it is still shown, then hidden', /inset/.test(rv3.clip) && rv3.d != 'none' && rv3.r.includes('min') && rv4 == 'none', [rv3, rv4]);
  await q(RW + ".focus();1"); await wait(80);
  const rv5 = await q(`(()=>{const e=${RW}.el,s=getComputedStyle(e);return {clip:s.clipPath,d:e.style.display,r:[...LPT.runs].map(r=>r.kind)}})()`); await over(280);
  const rv6 = await q(`(()=>{const e=${RW}.el;return {clip:e.style.clipPath,d:e.style.display}})()`);
  ok('68. restoring plays it backward: uncovered out of the button, whole after', /inset/.test(rv5.clip) && rv5.d == 'flex' && rv5.r.includes('min') && rv6.clip == '' && rv6.d == 'flex', [rv5, rv6]);
  const g0r = await q(`(()=>{const e=${RW}.el;return [e.offsetWidth,e.offsetHeight]})()`);
  await q(RW + ".el.querySelector('.mx').click();1"); await wait(40);
  const rv7 = await q(`(()=>{const e=${RW}.el;return {w:e.offsetWidth,max:e.classList.contains('max'),geo:[...LPT.runs].map(r=>r.geo),clip:getComputedStyle(e).clipPath}})()`);
  await over(280);
  const rv8 = await q(`(()=>{const e=${RW}.el;return {w:e.offsetWidth,dw:$('#desk').clientWidth,clip:e.style.clipPath}})()`);
  ok('69. Reveal maximizing: its size as it was while the old box is covered in, the whole screen after', rv7.max && rv7.w == g0r[0] && rv7.geo.includes('from') && /inset/.test(rv7.clip) && rv8.w >= rv8.dw - 10 && rv8.clip == '', [g0r, rv7, rv8]);
  await q(RW + ".el.querySelector('.mx').click();1"); await wait(40);
  const rv9 = await q(`(()=>{const e=${RW}.el;return {w:e.offsetWidth,geo:[...LPT.runs].map(r=>r.geo)}})()`); await over(280);
  const rvA = await q(`(()=>{const e=${RW}.el;return {w:e.offsetWidth,h:e.offsetHeight,clip:e.style.clipPath}})()`);
  ok('70. ...restoring: maximized while it is covered in, its own size and place after', rv9.geo.includes('from') && rv9.w > g0r[0] && rvA.w == g0r[0] && rvA.h == g0r[1] && rvA.clip == '', [g0r, rv9, rvA]);
  const n0r = await q("document.querySelectorAll('#desk > .win').length");
  await q(`(()=>{window.__r=${RW}.el;${RW}.close();return 1})()`); await wait(80);
  const rvB = await q("(()=>{const e=window.__r,s=e?getComputedStyle(e):null;return {on:!!e&&e.isConnected,clip:s?s.clipPath:null,r:[...LPT.runs].map(x=>x.kind)}})()");
  await over(280);
  const rvC = await q("({on:!!(window.__r&&window.__r.isConnected),n:document.querySelectorAll('#desk > .win').length})");
  ok('71. Reveal closing: the window is covered into its middle where it stood, then gone', rvB.on && /inset/.test(rvB.clip) && rvB.r.includes('cls') && !rvC.on && rvC.n == n0r - 1, [rvB, rvC, n0r]);
  await q("$('#start').click();1"); await wait(60);
  const rvM1 = await q("(()=>{const m=$('#menu'),s=getComputedStyle(m);return {clip:s.clipPath,tr:s.transform,r:[...LPT.runs].filter(x=>x.page).map(x=>x.kind+':'+x.suite)}})()");
  await wait(240);
  const rvM2 = await q("({clip:$('#menu').style.clipPath,d:getComputedStyle($('#menu')).display})");
  ok('72. Reveal: the start menu is uncovered from its middle (no scale, no fade), all of it after', /inset/.test(rvM1.clip) && rvM1.tr == 'none' && rvM1.r.includes('smo:3') && rvM2.clip == '' && rvM2.d != 'none', [rvM1, rvM2]);
  await q("$('#start').click();1"); await wait(60);
  const rvM3 = await q("(()=>{const m=$('#menu'),s=getComputedStyle(m);return {d:s.display,clip:s.clipPath,r:[...LPT.runs].filter(x=>x.page).map(x=>x.kind+':'+x.suite)}})()");
  await wait(220);
  const rvM4 = await q("({d:getComputedStyle($('#menu')).display,clip:$('#menu').style.clipPath})");
  ok('73. ...closing it is covered back into its middle, kept on screen until that has run, then hidden', rvM3.d != 'none' && /inset/.test(rvM3.clip) && rvM3.r.includes('smc:3') && rvM4.d == 'none' && rvM4.clip == '', [rvM3, rvM4]);
  await q("qsToggle();1"); await wait(250);
  await q("window.__rq=$('#qsp');qsToggle();1"); await wait(50);
  const rp = await q("(()=>{const p=window.__rq,s=getComputedStyle(p);return {on:p.isConnected,clip:s.clipPath,r:[...LPT.runs].filter(x=>x.page).map(x=>x.kind+':'+x.suite+(x.back?':back':''))}})()");
  await wait(220);
  const rp2 = await q("!!(window.__rq&&window.__rq.isConnected)");
  ok('74. Reveal: a taskbar pop-up closing is covered back into its middle, then taken away', rp.on && /inset/.test(rp.clip) && rp.r.some(x => /^pop:3:back$/.test(x)) && !rp2, [rp, rp2]);
  await q("cmenu(300,200,[['One',()=>0]]);1"); await wait(250);
  await q("window.__rc=document.querySelector('.ctx');cmenuClose();1"); await wait(50);
  const rc1 = await q("(()=>{const m=window.__rc,s=getComputedStyle(m);return {on:m.isConnected,clip:s.clipPath,r:[...LPT.runs].filter(x=>x.page).map(x=>x.kind+':'+x.suite+(x.back?':back':''))}})()");
  await wait(220);
  const rc2 = await q("({on:!!(window.__rc&&window.__rc.isConnected),n:document.querySelectorAll('.ctx').length})");
  ok('75. ...and so is a right-click menu, from its middle', rc1.on && /inset/.test(rc1.clip) && rc1.r.some(x => /^ctx:3:back$/.test(x)) && !rc2.on && rc2.n == 0, [rc1, rc2]);
  await q("S.trs='lp';S.trm='lp';applySet();personalize('colors');1"); await wait(800);
  const rr = await q("(()=>{const a=document.querySelector('#dtrs'),b=document.querySelector('#dtrm');return a&&b?{a:[...a.options].map(o=>[o.value,o.textContent]),b:[...b.options].map(o=>o.value),v:[a.value,b.value]}:null})()");
  ok('76. Display Properties › Colours and theme: Reveal is offered for windows and for menus', rr && JSON.stringify(rr.a) == JSON.stringify([['lp', 'LitePoint'], ['fade', 'Fade'], ['zoom', 'Zoom'], ['reveal', 'Reveal'], ['none', 'None']]) && rr.b.join() == 'lp,fade,zoom,reveal,none' && rr.v.join() == 'lp,lp', rr);
  await q("(()=>{const a=document.querySelector('#dtrs');a.value='reveal';a.onchange({target:a});return 1})()"); await wait(80);
  const rr2 = await q("({k:S.trs,lp:getComputedStyle(document.querySelector('.lprow')).display,br:getComputedStyle(document.querySelector('.lpbrrow')).display})");
  ok('77. choosing Reveal keeps it with the account and puts LitePoint\'s own colour and light rows away', rr2.k == 'reveal' && rr2.lp == 'none' && rr2.br == 'none', rr2);
  ok('78. Native Settings lists Reveal as a suite it draws (nothing beside it), and keeps it with the account',
    /strcmp\(v, "reveal"\)/.test(dsrc) && !/Reveal \(with/.test(dsrc) && /"trs", n\.trs/.test(nsrc) && /!strcmp\(v, "reveal"\) \? TR_REVEAL : TR_LP/.test(nsrc));
  await q("S.trs='lp';S.trm='lp';applySet();1");
  ok('22b. the native desktop draws LitePoint and Reveal itself, Fade and Zoom with its compositor (None needs no scene), and reads trs/trm', /enum \{ TR_LP, TR_REVEAL, TR_FADE, TR_ZOOM, TR_SUITES \}/.test(nsrc) && /lp_scene, lp_reveal_scene, lp_fade_scene, lp_zoom_scene/.test(nsrc) && /"trm", n\.trm/.test(nsrc));
  /* (1.6.3 Part 18) None: nothing at all, but still a choice beside the other four */
  const NONE = await p.evaluate(() => { const g = {f: {x: 100, y: 80, w: 420, h: 300}, s: {x: 0, y: 0, w: 1274, h: 748}, b: [262, 777]}, o = {};
    for (const k of ['c2c', 's2s', 'max', 'min', 'res', 'cls', 'smo', 'smc', 'pop', 'ctx', 'tbb']) o[k] = [0, .25, .5, .75, 1].map(t => trScene(TR_NONE, k, t, {f: g.f, s: g.s, b: g.b, dir: 0, corner: 0}));
    return o });
  ok('79. None: no transition at any moment -- nothing clipped, faded or scaled, no lines or points, the element where it will be',
    Object.values(NONE).every(a => a.every(x => x.clip == null && !x.L.length && !x.P.length && x.geo == 'to' && x.op == null && x.zoom == null && x.lit == 0)), NONE.c2c[2]);
  await q("S.trs='none';S.trm='none';applySet();1");
  await q("launch('notepad');1"); await wait(40);
  const nz1 = await q("(()=>{const e=wins.at(-1).el;return {r:LPT.runs.size,cv:!!document.getElementById('lpcv'),clip:e.style.clipPath,op:e.style.opacity,tr:e.style.transform,d:e.style.display}})()");
  ok('80. opened with None chosen: no run, no layer, nothing clipped or faded -- all of it at once', nz1.r == 0 && !nz1.cv && nz1.clip == '' && nz1.op == '' && nz1.tr == '' && nz1.d != 'none', nz1);
  const nzw = "wins.find(w=>w.app=='notepad')";
  await q(nzw + ".el.querySelector('.mn').click();1"); await wait(30);
  const nz2 = await q(`({d:${nzw}.el.style.display,min:${nzw}.min,r:LPT.runs.size,cv:!!document.getElementById('lpcv')})`);
  ok('81. minimizing with None: gone at once (no 240 ms of it clipped into its button)', nz2.d == 'none' && nz2.min && nz2.r == 0 && !nz2.cv, nz2);
  await q(nzw + ".focus();1"); await wait(30);
  const nz3 = await q(`({d:${nzw}.el.style.display,r:LPT.runs.size,clip:${nzw}.el.style.clipPath})`);
  ok('82. restoring it: back at once, whole', nz3.d == 'flex' && nz3.r == 0 && nz3.clip == '', nz3);
  const nzg = await q(`(()=>{const e=${nzw}.el;return [e.offsetWidth,e.offsetHeight]})()`);
  await q(nzw + ".el.querySelector('.mx').click();1"); await wait(30);
  const nz4 = await q(`(()=>{const e=${nzw}.el;return {w:e.offsetWidth,dw:$('#desk').clientWidth,r:LPT.runs.size,clip:e.style.clipPath}})()`);
  ok('83. maximizing with None: the whole screen at once, nothing covered in first', nz4.w >= nz4.dw - 10 && nz4.r == 0 && nz4.clip == '', [nzg, nz4]);
  await q(nzw + ".el.querySelector('.mx').click();1"); await wait(30);
  const nz5 = await q(`(()=>{const e=${nzw}.el;return {w:e.offsetWidth,h:e.offsetHeight,r:LPT.runs.size}})()`);
  ok('84. ...and restoring: its own size at once', nz5.w == nzg[0] && nz5.h == nzg[1] && nz5.r == 0, [nzg, nz5]);
  const nzn = await q("document.querySelectorAll('#desk > .win').length");
  await q(nzw + ".close();1"); await wait(30);
  const nz6 = await q("({n:document.querySelectorAll('#desk > .win').length,r:LPT.runs.size,cv:!!document.getElementById('lpcv')})");
  ok('85. closing with None: gone at once, no frame folding away after it', nz6.n == nzn - 1 && nz6.r == 0 && !nz6.cv, [nzn, nz6]);
  await q("$('#start').click();1"); await wait(40);
  const nz7 = await q("({d:getComputedStyle($('#menu')).display,clip:$('#menu').style.clipPath,r:LPT.runs.size})");
  ok('86. the start menu with None: there at once, nothing clipped', nz7.d != 'none' && nz7.clip == '' && nz7.r == 0, nz7);
  await q("$('#start').click();1"); await wait(30);
  const nz8 = await q("({d:getComputedStyle($('#menu')).display,r:LPT.runs.size,pv:!!document.getElementById('lppv')})");
  ok('87. ...and gone at once when it closes', nz8.d == 'none' && nz8.r == 0 && !nz8.pv, nz8);
  await q("cmenu(300,200,[['One',()=>0]]);1"); await wait(40);
  const nz9 = await q("({n:document.querySelectorAll('.ctx').length,clip:(document.querySelector('.ctx')||{style:{}}).style.clipPath,r:LPT.runs.size})");
  await q("cmenuClose();1"); await wait(30);
  const nzA = await q("({n:document.querySelectorAll('.ctx').length,r:LPT.runs.size})");
  ok('88. a right-click menu with None: opened and closed at once, nothing clipped', nz9.n == 1 && nz9.clip == '' && nz9.r == 0 && nzA.n == 0 && nzA.r == 0, [nz9, nzA]);
  await q("personalize('colors');1"); await wait(800);
  const nzr = await q("(()=>{const a=document.querySelector('#dtrs'),b=document.querySelector('#dtrm');return a&&b?{a:[...a.options].map(o=>[o.value,o.textContent]),b:[...b.options].map(o=>o.value),v:[a.value,b.value]}:null})()");
  ok('89. Display Properties › Colours and theme: None is offered for windows and for menus too', nzr && JSON.stringify(nzr.a) == JSON.stringify([['lp', 'LitePoint'], ['fade', 'Fade'], ['zoom', 'Zoom'], ['reveal', 'Reveal'], ['none', 'None']]) && nzr.b.join() == 'lp,fade,zoom,reveal,none' && nzr.v.join() == 'none,none', nzr);
  await q("(()=>{const a=document.querySelector('#dtrs');a.value='none';a.onchange({target:a});return 1})()"); await wait(80);
  const nzr2 = await q("({k:S.trs,lp:getComputedStyle(document.querySelector('.lprow')).display,br:getComputedStyle(document.querySelector('.lpbrrow')).display})");
  ok('90. choosing None keeps it with the account and puts LitePoint\'s own rows away', nzr2.k == 'none' && nzr2.lp == 'none' && nzr2.br == 'none', nzr2);
  ok('91. Native Settings lists None too, as a choice this desktop draws (nothing beside it), and says what Fade needs',
    !/None \(with/.test(dsrc) && /strcmp\(v, "none"\)/.test(dsrc) && /"Fade" TR_WITH/.test(dsrc) && /#define TR_WITH " \(with the desktop's compositor\)"/.test(dsrc));
  /* (1.6.3 Part 34, the native side) None drawn by the native desktop: the shell reads the two choices, takes the menus' kinds
     from trm and the rest from trs as the page's TR_MENUK does, and refuses every transition with none -- so a window and a menu
     are where they will be at once, as Chromium's are. */
  ok('92. the native desktop carries the two choices and draws None: it reads trs and trm, and refuses every transition when the kind\'s suite is none',
    /jstr\(s, "trs"/.test(nsrc) && /jstr\(s, "trm"/.test(nsrc) && /S\.trs/.test(nsrc) && /S\.trm/.test(nsrc)
    && /static int lp_no_suite\(int kind\)/.test(nsrc) && /LP_SMO \|\| kind == LP_SMC \|\| kind == LP_POP \|\| kind == LP_CTX \|\| kind == LP_TBB \? S\.trm : S\.trs/.test(nsrc)
    && /if \(lp_no_suite\(kind\)\) return 0;/.test(nsrc) && /snprintf\(n\.trs, sizeof n\.trs, "lp"\)/.test(nsrc) && /snprintf\(n\.trm, sizeof n\.trm, "lp"\)/.test(nsrc));
  { const rsrc = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd-desktop.inc'), 'utf8');
    ok('93. ...and rudolfd\'s desktop/settings gives the shell the two choices (its allowlist carries trs and trm, then only compos, 1.6.5)',
      /"trs", "trm", "compos", NULL \}/.test(rsrc)); }
  await q("S.trs='lp';S.trm='lp';applySet();1");

  /* (1.6.3 Part 18, item 3) the panel's short preview of the suites */
  const pvr = await q("(()=>{const b=document.querySelector('#dtrpv'),c=document.querySelector('#dtrpvc'),r=document.querySelector('.trpvrow');return b&&c?{btn:b.textContent.trim(),lab:r?r.querySelector('label').textContent:null,w:c.width,h:c.height,cw:c.getBoundingClientRect().width,blank:[...c.getContext('2d').getImageData(0,0,160,64).data].filter((v,i)=>i%4==3&&v>0).length}:null})()");
  ok('94. Display Properties › Colours and theme: a short preview under the two choices -- a Play button and an empty 160×64 stage', pvr && pvr.btn == 'Play' && pvr.lab == 'Preview' && pvr.w == 160 && pvr.h == 64 && pvr.cw == 160 && pvr.blank == 0, pvr);
  const alphaAt = (x, y) => q(`(()=>{const d=document.getElementById('dtrpvc').getContext('2d').getImageData(${x},${y},1,1).data;return d[3]})()`);
  const nonBlank = () => q("(()=>{const d=document.getElementById('dtrpvc').getContext('2d').getImageData(0,0,160,64).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>0)n++;return n})()");
  const waitPhase = async (k, lo) => { try { await p.waitForFunction(([k, lo]) => TRPV.on && TRPV.kind == k && TRPV.t >= lo, [k, lo], {timeout: 4000}); return true } catch (e) { return false } };
  await q("S.trs='fade';S.trm='lp';applySet();document.getElementById('dtrpv').click();1");
  const fdOK = await waitPhase('c2c', .5); const fdA = await alphaAt(66, 30), fdCorner = await alphaAt(18, 8);
  ok('95. pressed with Fade chosen: the small window fades in at once -- part-way through it is drawn at a part opacity, with nothing on the frame', fdOK && fdA > 20 && fdA < 240 && fdCorner == 0, [fdOK, fdA, fdCorner]);
  await p.waitForFunction(() => !TRPV.on, null, {timeout: 6000}); await wait(50);
  const restPix = await nonBlank();
  ok('96. ...and the stage is empty again when the short preview has run (open, minimize, restore, close, the start menu, its close)', restPix == 0, restPix);
  await q("S.trs='lp';S.trm='lp';applySet();document.getElementById('dtrpv').click();1");
  const lpOK = await waitPhase('c2c', .3); await wait(20);
  const lpIn = await alphaAt(66, 30), lpLine = await alphaAt(28, 8), lpNon = await nonBlank();
  ok('97. with LitePoint chosen: the frame is drawn while the window is still hidden (the light on its top edge, the middle empty)', lpOK && lpIn == 0 && lpLine > 40 && lpNon > 0, [lpOK, lpIn, lpLine, lpNon]);
  await p.waitForFunction(() => !TRPV.on, null, {timeout: 6000}); await wait(30);
  await q("S.trm='fade';S.trs='lp';applySet();document.getElementById('dtrpv').click();1");
  const smOK = await waitPhase('smo', .5); const smA = await alphaAt(120, 28);
  ok('98. the small start menu runs with the menus\' own choice (Fade here): part-way it is faded in place', smOK && smA > 20 && smA < 240, [smOK, smA]);
  await p.waitForFunction(() => !TRPV.on, null, {timeout: 6000}); await wait(30);
  const endA = await nonBlank();
  await q("document.getElementById('dtrpv').click();1"); const again = await waitPhase('c2c', 0);
  ok('99. ...and a second press runs it again from its start', again && await q('TRPV.on'), [again, await q('TRPV.on')]);
  await p.waitForFunction(() => !TRPV.on, null, {timeout: 6000});
  ok('100. the preview draws nothing at the end (the stage the native Settings compares with is empty)', endA == 0, endA);
  /* (Part 34, combined) the preview runs every suite chosen: Reveal uncovers the small window from its middle (its corner
     still empty part-way), None draws it whole at once (its corner drawn from the start) */
  await q("S.trs='reveal';S.trm='lp';applySet();document.getElementById('dtrpv').click();1");
  const rvpOK = await waitPhase('c2c', .3); const rvpMid = await alphaAt(66, 30), rvpCorner = await alphaAt(22, 12);
  ok('101. pressed with Reveal chosen: part-way the small window is uncovered from its middle, its corner still empty', rvpOK && rvpMid > 200 && rvpCorner == 0, [rvpOK, rvpMid, rvpCorner]);
  await p.waitForFunction(() => !TRPV.on, null, {timeout: 6000}); await wait(30);
  await q("S.trs='none';applySet();document.getElementById('dtrpv').click();1");
  const nnpOK = await waitPhase('c2c', 0); const nnpCorner = await alphaAt(22, 12);
  ok('102. ...and with None: the small window is there whole from the start (its corner drawn)', nnpOK && nnpCorner > 200, [nnpOK, nnpCorner]);
  await p.waitForFunction(() => !TRPV.on, null, {timeout: 6000}); await wait(30);
  ok('103. Native Settings\' preview draws the suites its desktop draws (Reveal, None) and LitePoint for Fade and Zoom', /lp_reveal_scene\(TRPV_K/.test(dsrc) && /trpv_suite\(/.test(dsrc));
  await q("S.trs='lp';S.trm='lp';applySet();1");

  ok('no page errors', !errs.length, errs);
  await b.close(); srv.close();
  const n = R.filter(x => x).length; console.log(`\n${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
