// 1.6.4 (the owner, 2026-12-22: "Widgets should follow the same grid rules that icons do, and be able to be re-sized to certain
// parameters relative to the grid"): desktop/widgrid64.js in the real page (Chromium), used with the mouse. Widgets from before moved
// once to the grid; dropped into cells, at the nearest free place; icons and widgets never over one another; the corner resizes a cell
// at a time between each kind's limits; another screen size and icon size; Arrange icons by name; a new widget; what is kept.
//   node widgrid64_t.js [CHROME] [PICTURES' FOLDER]   (build iso/www first; port 8659)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWWDIR || path.join(__dirname, '../../../iso/www'), PORT = 8659, PICS = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const T = {'.js': 'text/javascript', '.html': 'text/html', '.wasm': 'application/wasm', '.json': 'application/json'};
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.on('data', () => {}); q.on('end', () => {
  const f = path.join(WWW, u == '/' ? 'index.html' : path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 760}});
  const errs = []; p.on('pageerror', e => { if (!/volUpd|debian/.test(e.stack || e.message || '')) errs.push(e.message) });
  await p.goto(`http://127.0.0.1:${PORT}/`);
  await p.waitForFunction(() => typeof wgLay == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db, null, {timeout: 30000});
  const q = s => p.evaluate(s), pic = async n => { if (PICS) { fs.mkdirSync(PICS, {recursive: true}); await p.screenshot({path: path.join(PICS, n + '.png')}) } };
  const OLD = [{t: 'clock', x: 1000, y: 33, txt: ''}, {t: 'note', x: 700, y: 210, txt: 'Milk'}, {t: 'mon', x: 20, y: 20, txt: ''}];
  const login = list => q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    if(!ACCTS.some(a=>a.id=='uA')){ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin',id:'uA'});saveUser()}${list ? `localStorage.setItem('bd95widgets:uA',${JSON.stringify(JSON.stringify(list))});` : ''}
    USER=ACCTS[0];await userLogin(USER,'a1');return 1})()`).then(() => wait(1200));
  // (everything on the desktop as it is: the widgets' and the icons' cells from their places on the screen, and any two that meet)
  const look = () => q(`(()=>{const g=gridInfo(),D=DESK.getBoundingClientRect(),box=e=>{const r=e.getBoundingClientRect();return[r.left-D.left,r.top-D.top,r.width,r.height]};
    const W=[...DESK.querySelectorAll(':scope>.wgt')].map(e=>{const[x,y,w,h]=box(e);return{t:e._wg.t,x,y,W:w,H:h,c:(x-8)/g.w,r:(y-8)/g.h,w:(w+8)/g.w,h:(h+8)/g.h}});
    const I=IC.map(d=>({n:d.dataset.n,c:(d.offsetLeft-8)/g.w,r:(d.offsetTop-8)/g.h}));const used={},over=[];const add=(k,n)=>{used[k]?over.push([k,used[k],n]):used[k]=n};
    W.forEach((w,i)=>{for(let x=0;x<w.w;x++)for(let y=0;y<w.h;y++)add((w.c+x)+','+(w.r+y),w.t+i)});I.forEach(i=>add(i.c+','+i.r,i.n));
    const whole=v=>Math.abs(v-Math.round(v))<1e-6;return{g,W,I,over,grid:W.every(w=>[w.c,w.r,w.w,w.h].every(whole))&&I.every(i=>whole(i.c)&&whole(i.r)),in:W.every(w=>w.c>=0&&w.r>=0&&w.c+w.w<=g.nc&&w.r+w.h<=g.nr)}})()`);
  const kept = () => q("JSON.parse(localStorage.getItem('bd95widgets:uA')||'[]')");
  const at = async (i, sel) => q(`(()=>{const r=DESK.querySelectorAll(':scope>.wgt')[${i}].querySelector('${sel}').getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`);
  const drag = async (a, dx, dy) => { await p.mouse.move(a[0], a[1]); await p.mouse.down(); for (let k = 1; k <= 6; k++) await p.mouse.move(a[0] + dx * k / 6, a[1] + dy * k / 6); await p.mouse.up(); await wait(250) };
  const good = L => L.grid && L.in && !L.over.length;

  // 1. widgets kept by a Rudolf OS before 1.6.4 (places in pixels)
  await login(OLD); let L = await look(), K = await kept(); await pic('1-from-before');
  ok('1. widgets from before: each on the grid, whole cells, on the screen, none over an icon or another widget', L.W.length == 3 && good(L), L);
  ok('1b. ...near where they were (the nearest free place), the note\'s words kept, the cells kept from now on', Math.abs(L.W[0].x - 1000) <= L.g.w && L.W[0].r == 0 && Math.abs(L.W[1].x - 700) <= L.g.w && K[1].txt == 'Milk' && K.every(w => w.c >= 0 && w.w >= 2 && w.x >= 8), {L: L.W, K});
  ok('1c. ...the icons where they were', JSON.stringify(await q("cells")) == JSON.stringify(await q("JSON.parse(localStorage.getItem('bd95cells'))")) && L.I.every(i => i.c <= 2), L.I);
  // 2. dragged: it lands in the cell under its corner
  await drag(await at(0, '.wgh span'), -(L.g.w + 20), L.g.h * 5 + 15); let M = await look();
  ok('2. dragged by its header, dropped off the grid: into the nearest cell, saved', good(M) && M.W[0].c == L.W[0].c - 1 && M.W[0].r == 5 && (await kept())[0].c == M.W[0].c, {was: L.W[0], now: M.W[0]});
  // 3. onto the icons: beside them, the icons stay
  const icons = JSON.stringify(M.I); let h = await at(0, '.wgh span'); await drag(h, 40 - h[0], 40 - h[1]); L = await look();
  ok('3. dropped on icons: at the nearest free place; the icons stay where they are', good(L) && JSON.stringify(L.I) == icons, L);
  // 4. onto another widget
  h = await at(0, '.wgh span'); let n = await at(1, '.wgh span'); await drag(h, n[0] - h[0], n[1] - h[1]); M = await look();
  ok('4. dropped on another widget: beside it; the other stays', good(M) && M.W[1].c == L.W[1].c && M.W[1].r == L.W[1].r, M);
  // 5. an icon onto a widget
  const ib = await q("(()=>{const r=IC[0].getBoundingClientRect();return[r.left+30,r.top+25]})()"); n = await at(1, '.wgh span'); await drag(ib, n[0] - ib[0], n[1] + 40 - ib[1]); L = await look();
  ok('5. an icon dropped on a widget: at the nearest free cell, the widget stays', good(L) && L.W[1].c == M.W[1].c && (L.I[0].c != M.I[0].c || L.I[0].r != M.I[0].r), {was: M.I[0], now: L.I[0], over: L.over});
  // 6. resized a cell at a time, between the limits
  await login([{t: 'clock', c: 6, r: 1, w: 3, h: 2, x: 0, y: 0, txt: ''}]); L = await look(); const g = L.g, big0 = await q("DESK.querySelector('.wgbig').getBoundingClientRect().height");
  await drag(await at(0, '.wgr'), g.w * 1.2, g.h * .9); M = await look(); const big1 = await q("DESK.querySelector('.wgbig').getBoundingClientRect().height");
  ok('6. the corner dragged: whole cells (3 x 2 to 4 x 3), its place the same, saved; the time bigger', good(M) && M.W[0].w == 4 && M.W[0].h == 3 && M.W[0].c == 6 && M.W[0].r == 1 && (await kept())[0].w == 4 && big1 > big0 * 1.2, {W: M.W[0], big0, big1});
  await drag(await at(0, '.wgr'), 900, 700); L = await look(); await drag(await at(0, '.wgr'), -900, -700); M = await look();
  ok('6b. ...no bigger than its most (5 x 4), no smaller than its least (2 x 2)', L.W[0].w == 5 && L.W[0].h == 4 && M.W[0].w == 2 && M.W[0].h == 2 && good(L) && good(M), [L.W[0], M.W[0]]);
  // 7. grown over icons: they make way; not over a widget
  await login([{t: 'note', c: 4, r: 0, w: 2, h: 2, x: 0, y: 0, txt: 'x'}, {t: 'clock', c: 8, r: 0, w: 2, h: 2, x: 0, y: 0, txt: ''}]);
  await q("cells[IC[1].dataset.n]=[6,0];layIcons();1"); await drag(await at(0, '.wgr'), g.w * 6, g.h); L = await look();
  ok('7. grown over an icon: the icon makes way; up to the next widget and no further', good(L) && L.W[0].w == 4 && L.W[0].h == 3 && L.W[1].c == 8 && !(L.I[1].c == 6 && L.I[1].r == 0), {W: L.W, i: L.I[1], over: L.over});
  // 8. each kind at its least, as added, and at its most: nothing cut off
  const cut = []; for (const t of ['clock', 'cal', 'note', 'mon', 'weather']) { const K2 = await q(`WGS['${t}']`); for (const s of ['mn', 'df', 'mx']) {
    await q(`(()=>{WG.length=0;WG.push({t:'${t}',c:4,r:0,w:${K2[s][0]},h:${K2[s][1]},txt:'A note with a few words in it'});wgDraw();return 1})()`); await wait(120);
    const o = await q("(()=>{const e=DESK.querySelector('.wgt'),B=e.querySelector('.wgb').getBoundingClientRect(),I=e.querySelector('.wgi'),r=I.getBoundingClientRect();return{over:r.height>B.height+1.5||r.width>B.width+1.5||I.scrollWidth>I.clientWidth+1,B:[B.width,B.height],r:[r.width,r.height],z:I.style.zoom}})()");
    if (o.over) cut.push([t, s, o]); await pic('8-' + t + '-' + s) } }
  ok('8. every kind at its least, as added and at its most: all of it shown', !cut.length, cut);
  // 9. a smaller screen, and back
  await login([{t: 'clock', c: 11, r: 5, w: 4, h: 3, x: 0, y: 0, txt: ''}, {t: 'cal', c: 8, r: 5, w: 3, h: 3, x: 0, y: 0, txt: ''}]); L = await look();
  await p.setViewportSize({width: 900, height: 560}); await wait(400); M = await look(); const K9 = await kept(); await p.setViewportSize({width: 1280, height: 760}); await wait(400); const N = await look();
  ok('9. a smaller screen: kept on it, none over another; a bigger one again: back in their own places', good(L) && good(M) && good(N) && JSON.stringify(N.W) == JSON.stringify(L.W) && K9[0].c == 11, {L: L.W, M: M.W, N: N.W});
  // 10. the icons' size
  await q("S.is=150;applySet();1"); await wait(300); L = await look(); await q("S.is=70;applySet();1"); await wait(300); M = await look(); await pic('10-small-icons'); await q("S.is=100;applySet();1"); await wait(300);
  ok('10. bigger and smaller icons: the widgets follow the grid; never smaller than their kind\'s least room', good(L) && good(M) && L.W[1].W > N.W[1].W && M.W.every(w => w.W >= 150 && w.H >= 150), {big: L.W, small: M.W});
  // 11. Arrange icons by name goes around the widgets; a new widget goes to a free place at the right
  await login([{t: 'note', c: 0, r: 1, w: 3, h: 2, x: 0, y: 0, txt: ''}]); await q("arrangeIcons();1"); await wait(200); L = await look();
  ok('11. Arrange icons by name: down the columns, around the widget', good(L) && L.W[0].c == 0 && L.W[0].r == 1, L);
  await q("wgAdd('cal');1"); await q("wgAdd('clock');1"); await wait(300); M = await look(); await pic('11-added');
  ok('12. new widgets: in the top right corner, the next beside it, as they are made (3 x 3, 3 x 2), saved', good(M) && M.W[1].c + 3 == M.g.nc && M.W[1].r == 0 && M.W[1].h == 3 && M.W[2].h == 2 && (await kept()).length == 3, M.W);
  // 13. the ✕, a plain click on the header, the note typed in
  await p.click('#desk > .wgt:nth-last-child(1) .wgh button').catch(() => {}); await wait(200); ok('13. the ✕ removes it', (await kept()).length == 2, await kept());
  const k0 = JSON.stringify(await kept()); h = await at(0, '.wgh span'); await p.mouse.click(h[0], h[1]); await wait(200); ok('14. a click on the header moves nothing', JSON.stringify(await kept()) == k0);
  await p.click('#desk > .wgt-note textarea'); await p.keyboard.type('Hello'); await wait(800); ok('15. the note takes words, kept', (await kept())[0].txt == 'Hello', await kept());
  // 16. signed in again: all as it was
  L = await look(); await q("userLogout();1"); await wait(300); await login(); M = await look(); ok('16. signed in again: the same places and sizes', good(M) && JSON.stringify(M.W) == JSON.stringify(L.W), {L: L.W, M: M.W});
  ok('17. no page errors', !errs.length, errs);
  await b.close(); srv.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('FAIL the test itself - ' + e.stack); process.exit(1) });
