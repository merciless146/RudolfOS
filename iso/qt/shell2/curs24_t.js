// 1.6.4 (docs/plan-1.6.4.md Part 24): the page's cursors: the pointer styles, the loading cursors and their frames, the
// coloured tip in each mode following the accent, the Settings rows and their Preview, and what an old account keeps.
// A stand-in rudolfd; the page as the build makes it (iso/www/index.html), so the same file the desktop runs.
//   node curs24_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), IDX = path.join(__dirname, '../../../desktop/settings-index.json');
const CH = process.argv.slice(2).find(a => !a.startsWith('--'));
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const srv = http.createServer((q, s) => { const [u0] = q.url.split('?'); const u = decodeURIComponent(u0);
  q.on('data', () => {}); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000);
      s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
    s.writeHead(404); s.end() }) }).listen(8285, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: CH || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  await p.goto('http://127.0.0.1:8285/'); await p.waitForFunction(() => typeof ssAttach == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x'}];USER=ACCTS[0];return 1})()`);
  await wait(400);
  ok('1. an old account keeps Classic and Hourglass, black, and the red tip',
     await q("DEFS.acc.cpst=='classic'&&DEFS.acc.cwait=='hourglass'&&DEFS.acc.ccol=='black'&&DEFS.acc.ctip=='red'&&DEFS.acc.ctipm=='normal'&&DEFS.acc.csize=='system'"));
  ok('2. its keys are the account settings page\'s (saved per account)',
     await q("['csize','ccol','cpst','cwait','ctip','ctipm'].every(k=>AKEYS.includes(k))"));
  const all = await q("(()=>{S.csize='system';S.ccol='black';S.cpst='classic';S.cwait='hourglass';S.ctip='red';S.ctipm='normal';curApply();return [document.documentElement.classList.contains('ccur'),document.documentElement.style.getPropertyValue('--cur')]})()");
  ok('3. all of them the system\'s: no cursor of the page\'s, as before', all[0] === false && all[1] === '', all);
  const cus = await q("(()=>{S.csize=24;S.ccol='tip';S.cpst='slim';S.cwait='ring';curApply();const v=document.documentElement.style.getPropertyValue('--cur');return [document.documentElement.classList.contains('ccur'),/^url\\(\"data:image\\/svg\\+xml,/.test(v),/auto$/.test(v)]})()");
  ok('4. a style chosen: the page\'s own cursor from the shapes, at once', cus[0] && cus[1] && cus[2], cus);
  await q("S.csize=24;S.ccol='tip';S.cpst='rounded';S.cwait='dots';curApply();personalize();"); await wait(600);
  await q("PSW.show('ptr',1)"); await wait(1200);
  const shapes = await q("(()=>{S.cpst='classic';const a=curUrl('arrow',24,'black',0);S.cpst='slim';const s=curUrl('arrow',24,'black',0);S.cpst='rounded';const r=curUrl('arrow',24,'black',0);S.cpst='outline';const o=curUrl('arrow',24,'black',0);S.cpst='slim';curApply();return {n:new Set([a,s,r,o]).size,a:decodeURIComponent(a),o:decodeURIComponent(o),shape:__cur.shape('arrow'),frames:__cur.frames('arrow')}})()");
  ok('5. Classic, Slim, Rounded and Outline are four shapes, the chosen one drawn', shapes.n === 4 && shapes.shape === 'slim' && shapes.frames === 1, shapes.n);
  ok('6. Outline is the arrow\'s outline only, with no filled body', /fill="none"/.test(shapes.o) && !/fill="#111"/.test(shapes.o), shapes.o.slice(0, 300));
  const load = await q("(()=>{const out={};for(const k of ['hourglass','ring','dots','prog']){S.cwait=k;out[k]=[__cur.frames('wait'),__cur.shape('wait'),curUrl('wait',24,'black',0),curUrl('wait',24,'black',1)]}S.cwait='ring';return out})()");
  ok('7. Hourglass, Spinning ring, Pulsing dots and Arrow + spinner; 8, 8 and 12 frames for the moving ones',
     load.ring[0] === 8 && load.dots[0] === 12 && load.prog[0] === 8 && load.hourglass[0] === 1 &&
     load.ring[2] !== load.ring[3] && load.dots[2] !== load.dots[3] && load.prog[2] !== load.prog[3], JSON.stringify(Object.fromEntries(Object.entries(load).map(([k, v]) => [k, v[0]]))));
  const tips = await q(`(()=>{S.ccol='tip';S.csize=24;S.accent='#2563eb';S.ctip='red';const red=__cur.tip();S.ctip='theme';
    const out={red};for(const m of ['normal','negative','comp']){S.ctipm=m;out[m]=__cur.tip()}
    S.ctipm='negative';const before=decodeURIComponent(curUrl('arrow',24,'tip',0));
    S.accent='#16a34a';curApply();const after=decodeURIComponent(curUrl('arrow',24,'tip',0));
    out.follows=before!==after;out.shapeTip=/fill="#f7dfab"/.test(before)||/fill="%23f7dfab"/.test(before);return out})()`);
  ok('8. the tip: bright red by default', tips.red === '#ff2020', tips.red);
  ok('9. Theme colour: the accent itself, Negative pale, Complementary the opposite hue',
     tips.normal === '#2563eb' && tips.negative === '#f7dfab' && tips.comp === '#ebad25', tips);
  ok('10. changing the accent changes the tip at once', tips.follows === true, tips);
  // the animated loading cursor's frames: a timer that runs only while the page shows it
  const an = await q("(()=>{S.csize=24;S.ccol='tip';S.cwait='ring';S.cpst='slim';curApply();curShow('wait');return [__cur.timer(),__cur.frame()]})()");
  await wait(260);
  const an2 = await q("(()=>[__cur.timer(),__cur.frame(),document.documentElement.style.getPropertyValue('--cur')])()");
  const an3 = await q("(()=>{document.documentElement.classList.remove('ccur');return 1})()"); await wait(200);
  const an4 = await q("(()=>[__cur.timer()])()");
  ok('11. the busy frames swap about 15 times a second while it is shown', an[0] === true && an2[1] !== an[1] && an2[1] > 0, [an, an2]);
  ok('12. and the timer stops when the page stops showing it', an3 === 1 && an4[0] === false, an4);
  const restore = await q("(()=>{curApply();return document.documentElement.classList.contains('ccur')})()");
  ok('13. shown again: the cursor is back', restore === true);
  // Settings › Accessibility › Mouse and pointer: the rows, and the Preview's eight tiles, the moving ones moving
  const rows = await q(`(()=>{const b=document.querySelector('.mouseset');if(!b)return null;const s=id=>{const e=b.querySelector('#'+id);return e?[...e.options].map(o=>[o.value,o.textContent]):null};
    const pv=b.querySelector('.curprev');const tiles=pv?[...pv.querySelectorAll('span')]:[];
    return {cpst:s('cpst'),cwait:s('cwait'),ctip:s('ctip'),ctipm:s('ctipm'),ccol:s('ccol'),ctipmOff:b.querySelector('#ctipm').disabled,
      tiles:tiles.length,ks:tiles.map(t=>t.dataset.k),bg:tiles.map(t=>t.style.background.slice(0,40)),frame:pv&&pv.dataset.fr}})()`);
  ok('14. Settings has Pointer style, Loading cursor, the coloured tip and its mode', rows && rows.cpst && rows.cpst.length === 4 && rows.cwait.length === 4 && rows.ctip.length === 2 && rows.ctipm.length === 3, rows && JSON.stringify(rows).slice(0, 400));
  ok('15. its words are the plan\'s', rows && rows.cpst.map(x => x[1]).join() === 'Classic,Slim,Rounded,Outline' && rows.cwait.map(x => x[1]).join() === 'Hourglass,Spinning ring,Pulsing dots,Arrow + small spinner' && rows.ccol.some(x => x[0] === 'tip'), rows && rows.cpst.map(x => x[1]));
  ok('16. the Preview shows them all: four pointers and four loading cursors', rows && rows.tiles === 8 && rows.ks.join() === 'arrow,slim,rounded,outline,wait,ring,dots,prog', rows && rows.ks);
  /* (the frame goes round, 0 to 11: looked at once it was 0 one time in 12; now it has to change) */
  let moves = false; for (let i = 0; i < 30 && !moves; i++) { await wait(50); moves = await q("document.querySelector('.mouseset .curprev').dataset.fr") !== (rows && rows.frame) }
  ok('17. and they are drawn from the shapes, coloured, the moving ones moving', rows && rows.bg.every(x => /^url\("data:image\/svg\+xml/.test(x)) && moves, rows && [rows.frame, rows.bg]);
  ok('18. "Tip\'s theme mode" is for the theme colour only', rows && rows.ctipmOff === true, rows && rows.ctipmOff);
  const sel = await q("(()=>{const b=document.querySelector('.mouseset'),s=b.querySelector('#cpst');s.value='outline';s.dispatchEvent(new Event('change'));return [S.cpst,b.querySelector('.curprev').dataset.g]})()");
  ok('19. choosing a style sets it and the Preview follows', sel[0] === 'outline' && /outline/.test(sel[1]), sel);
  const tipOff = await q("(()=>{const b=document.querySelector('.mouseset'),s=b.querySelector('#ctip');s.value='red';s.dispatchEvent(new Event('change'));return b.querySelector('#ctipm').disabled})()");
  ok('20. the mode is off (and grey) while the tip is the plain red', tipOff === true, tipOff);
  // Settings' search: the index the build puts in the page has the new rows
  const idx = fs.existsSync(IDX) ? fs.readFileSync(IDX, 'utf8') : '';
  ok('21. Settings search finds the new rows', idx.includes('Pointer style') && idx.includes('Loading cursor') && idx.includes('Tip colour'), idx.length);
  console.log(R.every(Boolean) ? 'ALL PASS (' + R.length + ')' : 'FAILED ' + R.filter(x => !x).length + ' of ' + R.length);
  await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
