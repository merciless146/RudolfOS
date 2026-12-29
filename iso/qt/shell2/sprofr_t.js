// 1.6.5 (docs/plan-1.6.5.md Part 17, item 6): trends, statistics, distributions and tests (TREND, LINEST, FREQUENCY, NORM.DIST, T.TEST and
// those with them) in the desktop page: typed, following a change, with rows put in, undone, their help, in .RSHEET and in an .xlsx both ways
// (sprofr_xlsx.py; LibreOffice works the saved file out anew). What each gives is spreng_ref_t.js's; limits, spreng_t.js's.
// node sprofr_t.js [CHROME]    (build iso/www/index.html first)
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const WWW = path.join(__dirname, '../../www'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'sprofr-')), SHOT = process.env.SHOTS;
let pass = 0; const bad = []; const ok = (n, c, d) => { if (c) { pass++; console.log('PASS ' + n) } else { bad.push(n); console.log('FAIL ' + n + (d !== undefined ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) } };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), {got, want});
const py = (...a) => cp.execFileSync('python3', [path.join(__dirname, 'sprofr_xlsx.py'), ...a], {encoding: 'utf8'});
const srv = http.createServer((q, s) => { const f = path.join(WWW, path.normalize(q.url == '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); fs.createReadStream(f).pipe(s) });
(async () => {
  await new Promise(r => srv.listen(8629, '127.0.0.1', r));
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1280, height: 760}}); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://127.0.0.1:8629/'); await p.waitForFunction(() => typeof sheetApp == 'function' && typeof launch == 'function', null, {timeout: 30000});
  await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); wins.slice().forEach(w => w.close()); USER = USER || ACCTS[0]; USER.r = 'admin'; let n = fs; for (const x of homePath()) { if (!n[x]) n[x] = {}; n = n[x] } launch('sheet') });
  await p.waitForFunction(() => typeof spFromXlsx == 'function' && wins.at(-1) && wins.at(-1).sp, null, {timeout: 20000});
  await p.evaluate(() => { window.W = wins.at(-1); const x = W.el.querySelector('.mx'); x && x.click(); window.SP1 = W.sp;
    window.openB64 = async d => { SP1.setBook(await spFromXlsx(Uint8Array.from(atob(d), c => c.charCodeAt(0)))); return 1 };
    window.saveB64 = async bk => { const a = new Uint8Array(await (await spToXlsx(bk || SP1.book)).arrayBuffer()); let s = ''; for (const x of a) s += String.fromCharCode(x); return btoa(s) };
    window.box = () => { const w = [...document.querySelectorAll('.win')].map(e => e.textContent).filter(t => /Part of a result/.test(t)); return w.length } });
  /* the window takes its full size a moment after the click: a mouse placed before that rests on another cell after it */
  await p.waitForFunction(() => W.el.querySelector('.sp-sc').getBoundingClientRect().width > innerWidth - 20, null, {timeout: 10000});
  const q = f => p.evaluate(f), text = l => p.evaluate(l => l.map(a => SP1.text(a)), l);
  const file = n => path.join(T, n), open = n => p.evaluate(d => openB64(d), fs.readFileSync(file(n)).toString('base64'));
  const save = async n => { fs.writeFileSync(file(n), Buffer.from(await q(() => saveB64()), 'base64')); return JSON.parse(py('dump', file(n))) };
  const f = a => p.evaluate(a => (SP1.cell(a) || {}).f || null, a), st = () => q(() => W.el.querySelector('.sp-st').textContent);
  const fresh = cells => p.evaluate(c => { document.querySelectorAll('.wp-dlg').forEach(d => d.close()); SP1.setBook(spBookNew()); for (const [a, v] of Object.entries(c)) SP1.type(a, String(v)) }, cells);
  /* the cells of a block, row by row */
  const block = r => p.evaluate(r => { const g = spParseRange(r), o = []; for (let y = g.r0; y <= g.r1; y++) { const w = []; for (let x = g.c0; x <= g.c1; x++) w.push(SP1.text(SPE.a1(y, x))); o.push(w.join('|')) } return o }, r);
  const key = async t => { await p.evaluate(() => W.el.querySelector('.sp-sc').focus()); await p.keyboard.type(t) }, hint = () => q(() => { const h = W.el.querySelector('.sp-hint'); return h.style.display == 'none' ? '' : h.textContent }), esc2 = async () => { await p.keyboard.press('Escape'); await p.keyboard.press('Escape') };
  const LIST = {A1: 'Month', B1: 'Sales', A2: 1, B2: 10, A3: 2, B3: 14, A4: 3, B4: 15, A5: 4, B5: 21};
  // ---- 1. typed ----
  await fresh({...LIST, D1: '=trend(b2:b5,a2:a5,{5;6})', D4: '=round(linest(b2:b5,a2:a5,true,true),4)', G1: '=frequency(b2:b5,{12;15})', G5: '=mode.mult({3,1,3,1})', H1: '=forecast.linear(5,b2:b5,a2:a5)', H2: '=slope(b2:b5,a2:a5)', H3: '=round(norm.dist(12,10,2,true),6)', H4: '=round(t.test(a2:a5,b2:b5,2,3),6)', H5: '=percentrank(b2:b5,15)', H6: '=round(norm.s.inv({0.025;0.975}),6)'});
  const one = async () => [await block('D1:D2'), await block('D4:E8'), await block('G1:G3'), await block('G5:G6'), await block('H1:H7')];
  eq('1. typed in small letters', await one(), [['23.5', '26.9'], ['3.4|6.5', '0.6481|1.7748', '0.9323|1.4491', '27.5238|2', '57.8|4.2'], ['1', '2', '1'], ['3', '1'], ['23.5', '3.4', '0.841345', '0.008957', '0.666', '-1.959964', '1.959964']]);
  if (SHOT) await p.screenshot({path: path.join(SHOT, 'sprofr.png')});
  await q(() => SP1.type('B5', '17')); eq('...a cell changed: all follow', [await block('D1:D2'), await text(['H1', 'H2', 'G3'])], [['19.5', '21.7'], ['19.5', '2.2', '1']]);
  await q(() => SP1.undo()); eq('...undone', await text(['D1', 'H2']), ['23.5', '3.4']);
  await q(() => { SP1.select('A4'); SP1.insRC('r', 1) }); eq('...a row put in inside the list: the ranges grow; an empty place is passed over by SLOPE and an error for TREND, as in Excel', [await f('H2'), await text(['H2', 'D1'])], ['=slope(b2:b6,a2:a6)'.toUpperCase(), ['3.4', '#VALUE!']]);
  await q(() => { SP1.type('A4', '2.5'); SP1.type('B4', '14.95') }); eq('...filled in', await text(['H2', 'D1']), ['3.4', '23.49']); await q(() => { SP1.undo(); SP1.undo(); SP1.undo() }); eq('...all undone', await text(['D1', 'H2']), ['23.5', '3.4']);
  await q(() => { SP1.type('K2', 'mine'); SP1.type('J1', '=LINEST(B2:B5,A2:A5,TRUE,TRUE)') }); eq('...something in the way of the five rows', await text(['J1', 'K2']), ['#SPILL!', 'mine']);
  await fresh({A1: 16, A2: 7, A3: 7, A4: 16, A5: 20, A6: 20, B1: '=MODE(A1:A6)', B2: '=CORREL(A1:A3,C1:C3)', C1: 1, C2: '=1/0', C3: 3, D1: '=""', D2: 6, B3: '=AVERAGEA(D1:D2)'}); eq('...mended: MODE gives the first of equals, CORREL does not pass over an error, AVERAGEA counts an empty text as 0', await text(['B1', 'B2', 'B3']), ['16', '#DIV/0!', '3']);
  // ---- 2. help and Insert's list ----
  await q(() => SP1.select('M20')); for (const [t, re] of [['=tre', /TREND .*straight line through the points/], ['=linest(', /five rows/], ['=normdist(', /NORMDIST\(x, mean/], ['=t.test(', /kind 1: pairs/], ['=freq', /FREQUENCY .*up to each limit/]]) { await key(t); const h = await hint(); ok('2. while typing: ' + t, re.test(h), h); await esc2() }
  eq('...each has its help, and each but the older names a place in Insert\'s list', await q(() => { const N = 'FORECAST.LINEAR,TREND,GROWTH,LINEST,LOGEST,SLOPE,INTERCEPT,RSQ,STEYX,CORREL,PEARSON,COVARIANCE.P,COVARIANCE.S,FREQUENCY,MODE.MULT,GEOMEAN,HARMEAN,TRIMMEAN,AVEDEV,DEVSQ,SKEW,SKEW.P,KURT,STANDARDIZE,PERCENTRANK,PERCENTRANK.EXC,PERCENTILE.EXC,QUARTILE.EXC,STDEVA,STDEVPA,VARA,VARPA,NORM.DIST,NORM.INV,NORM.S.DIST,NORM.S.INV,T.DIST,T.DIST.RT,T.DIST.2T,T.INV,T.INV.2T,BINOM.DIST,POISSON.DIST,EXPON.DIST,CHISQ.TEST,F.TEST,T.TEST,Z.TEST,CONFIDENCE.NORM,CONFIDENCE.T'.split(','), OLD = 'FORECAST,COVAR,PERCENTRANK.INC,NORMDIST,NORMINV,NORMSDIST,NORMSINV,TDIST,TINV,BINOMDIST,POISSON,EXPONDIST,CHITEST,FTEST,TTEST,ZTEST,CONFIDENCE'.split(','); SP1.funcDlg(); const w = document.querySelector('.wp-dlg'), g = w.querySelector('.g'), all = new Set(); for (const o of [...g.options]) if (o.value != '*') { g.value = o.value; g.onchange(); [...w.querySelectorAll('.l option')].forEach(x => all.add(x.textContent)) } w.close(); return N.filter(n => !all.has(n)).concat([...N, ...OLD].filter(n => !(SPE.D[n] || '').startsWith(n + '('))) }), []);
  // ---- 3. .RSHEET ----
  await fresh({...LIST, D1: '=TREND(B2:B5,A2:A5)', E1: '=NORMDIST(1,0,1,TRUE)'}); eq('3. .RSHEET: kept', await q(() => { SP1.setBook(spFromJSON(spToJSON(SP1.book))); return ['D1', 'D4'].map(a => SP1.text(a)).concat(SP1.cell('D1').f, SP1.cell('E1').f, !!(SP1.cell('D2') || {}).f) }), ['9.9', '20.1', '=TREND(B2:B5,A2:A5)', '=NORMDIST(1,0,1,TRUE)', false]);
  // ---- 4. .xlsx ----
  py('make', file('in.xlsx')); const A = JSON.parse(py('dump', file('in.xlsx'))); await open('in.xlsx'); const all = async () => [await block('D2:D3'), await block('E2:F6'), await block('H2:H4'), await block('J2:J12')];
  const first = await all(); eq('4. an Excel file with them (its older array formulas too): worked out', first.map(b => b.map(r => r.split('|').map(x => x[0] == '#' ? x : String(+(+x).toFixed(4))).join('|'))), [['23.5', '26.9'], ['3.4|6.5', '0.6481|1.7748', '0.9323|1.4491', '27.5238|2', '57.8|4.2'], ['1', '2', '1'], ['23.5', '0.8413', '0.8413', '2.7764', '0.009', '0.666', '3.4', '0.375', '0.8013', '23.5', '14.4914']]);
  eq('...the formulas read as in Excel; one that gave its first value alone goes on doing so', await p.evaluate(l => l.map(a => SP1.cell(a).f), ['D2', 'E2', 'J2', 'J3', 'J4', 'J8']), ['=TREND(B2:B5,A2:A5,{5;6})', '=LINEST(B2:B5,A2:A5,TRUE,TRUE)', '=FORECAST.LINEAR(5,B2:B5,A2:A5)', '=NORM.S.DIST(1,TRUE)', '=NORMSDIST(1)', '=@LINEST(B2:B5,A2:A5)']);
  const near = (a, b) => typeof a == 'number' && typeof b == 'number' ? Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a)) : JSON.stringify(a) == JSON.stringify(b);
  const B = await save('out.xlsx'), diff = Object.keys(A.cells).filter(a => { const x = A.cells[a], y = B.cells[a] || {}; return JSON.stringify(x.f) != JSON.stringify(y.f) || !near(x.v, y.v) }); eq('...saved: every formula with its marks and every value as in the first file', diff.map(a => [a, A.cells[a], B.cells[a]]), []); await open('out.xlsx'); eq('...opened again', await all(), first);
  eq('...LibreOffice works the saved file out anew and has the same values', JSON.parse(py('lo', file('out.xlsx'))), []);
  await q(() => SP1.type('B5', '17')); eq('...and it goes on working', await text(['D2', 'J2', 'H4']), ['19.5', '19.5', '1']);
  eq('no error in the page', errors, []);
  await b.close(); srv.close(); fs.rmSync(T, {recursive: true, force: true}); console.log(`${pass}/${pass + bad.length} passed`); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
