// 1.6.5 (docs/plan-1.6.5.md Part 17, item 8, its first half): more of maths, matrices, units and number systems in the desktop page: typed, following a change, filling
// their cells, undone, their help, in .RSHEET and in an .xlsx both ways (sprofn_xlsx.py; LibreOffice works the saved file out anew). What each gives is
// spreng_ref_t.js's; limits, spreng_t.js's.
// node sprofn_t.js [CHROME]    (build iso/www/index.html first)
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const WWW = path.join(__dirname, '../../www'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'sprofn-')), SHOT = process.env.SHOTS;
let pass = 0; const bad = []; const ok = (n, c, d) => { if (c) { pass++; console.log('PASS ' + n) } else { bad.push(n); console.log('FAIL ' + n + (d !== undefined ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) } };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), {got, want});
const py = (...a) => cp.execFileSync('python3', [path.join(__dirname, 'sprofn_xlsx.py'), ...a], {encoding: 'utf8'});
const srv = http.createServer((q, s) => { const f = path.join(WWW, path.normalize(q.url == '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); fs.createReadStream(f).pipe(s) });
(async () => {
  await new Promise(r => srv.listen(8652, '127.0.0.1', r));
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1280, height: 760}}); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://127.0.0.1:8652/'); await p.waitForFunction(() => typeof sheetApp == 'function' && typeof launch == 'function', null, {timeout: 30000});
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
  const near = (a, b, e = 1e-12) => typeof a == 'number' && typeof b == 'number' ? Math.abs(a - b) <= e * Math.max(1, Math.abs(a)) : JSON.stringify(a) == JSON.stringify(b);
  // ---- 1. typed ----
  await fresh({A1: 5, B1: '=convert(a1,"mi","km")', B2: '=convert(68,"F","C")', B3: '=dec2bin(a1,8)', B4: '=roman(1999)', B5: '=arabic("mcmxcix")', B6: '=combin(49,6)', B7: '=base(255,16)', B8: '=hex2dec("ff")', B9: '=encodeurl("a b&c")', C1: '=bitand(13,25)', C2: '=ceiling.math(-5.5,2,-1)', C3: '=ceiling(2.5,-2)',
    E1: 2, F1: 1, E2: 1, F2: 3, G1: 3, G2: 5, H1: '=mmult(minverse(e1:f2),g1:g2)', J1: '=mdeterm(e1:f2)', L1: '=munit(3)', P1: '=sumxmy2(e1:e2,f1:f2)'});
  const all = async () => [await block('B1:B9'), await block('C1:C3'), await block('H1:H2'), await text(['J1', 'P1']), await block('L1:N3')];
  const W1 = [['8.04672', '20', '00000101', 'MCMXCIX', '1999', '13983816', 'FF', '255', 'a%20b%26c'], ['9', '-6', '#NUM!'], ['0.8', '1.4'], ['5', '5'], ['1|0|0', '0|1|0', '0|0|1']];
  eq('1. typed in small letters; two equations solved by a matrix', await all(), W1); if (SHOT) await p.screenshot({path: path.join(SHOT, 'sprofn.png')});
  await q(() => { SP1.type('A1', '10'); SP1.type('E1', '4') }); eq('...changed: all follow', [await text(['B1', 'B3', 'J1']), await block('H1:H2')], [['16.09344', '00001010', '11'], ['0.36363636364', '1.5454545455']]); await q(() => { SP1.undo(); SP1.undo() }); eq('...undone', await all(), W1);
  await q(() => { SP1.select('A2'); SP1.insRC('r', 1) }); eq('...a row put in between the two equations: an empty cell is no number', [await f('H1'), await text(['H1'])], ['=MMULT(MINVERSE(E1:F3),G1:G3)', ['#VALUE!']]); await q(() => SP1.undo()); eq('...undone again', await all(), W1);
  // ---- 2. help and Insert's list ----
  await q(() => SP1.select('M20')); for (const [t, re] of [['=conv', /CONVERT .*one unit to another/], ['=convert(', /CONVERT\(number, from, to\)/], ['=mmul', /MMULT .*product of two matrices/], ['=bin2d', /BIN2DEC .*binary/], ['=dec2hex(', /places/], ['=combina(', /more than once/]]) { await key(t); const h = await hint(); ok('2. while typing: ' + t, re.test(h), h); await esc2() }
  eq('...each has its help and its place in Insert\'s list', await q(() => { const N = 'SINH,COSH,TANH,ASINH,ACOSH,ATANH,SEC,CSC,COT,SECH,CSCH,COTH,ACOT,ACOTH,SQRTPI,COMBIN,COMBINA,PERMUT,PERMUTATIONA,FACTDOUBLE,MULTINOMIAL,SERIESSUM,SUMX2MY2,SUMX2PY2,SUMXMY2,CEILING.MATH,FLOOR.MATH,CEILING.PRECISE,ISO.CEILING,FLOOR.PRECISE,MMULT,MINVERSE,MDETERM,MUNIT,CONVERT,BASE,DECIMAL,BIN2DEC,BIN2OCT,BIN2HEX,OCT2DEC,OCT2BIN,OCT2HEX,HEX2DEC,HEX2BIN,HEX2OCT,DEC2BIN,DEC2OCT,DEC2HEX,BITAND,BITOR,BITXOR,BITLSHIFT,BITRSHIFT,ROMAN,ARABIC,ERF,ERF.PRECISE,ERFC,ERFC.PRECISE,ENCODEURL'.split(','); SP1.funcDlg(); const w = document.querySelector('.wp-dlg'), g = w.querySelector('.g'), all = new Set(), lost = []; for (const o of g.options) if (o.value != '*') { g.value = o.value; g.onchange(); for (const x of w.querySelectorAll('.l option')) { all.add(x.textContent); if (!SPE.F[x.textContent]) lost.push(x.textContent) } } w.close(); return [N.length, N.filter(n => !all.has(n) || !(SPE.D[n] || '').startsWith(n + '(')), lost] }), [61, [], []]);
  // ---- 3. .RSHEET ----
  await fresh({A1: '=BIN2DEC(101)', A2: '=MUNIT(2)', D1: '=SUMX2MY2({3,4},{1,2})'}); eq('3. .RSHEET: kept', await q(() => { SP1.setBook(spFromJSON(spToJSON(SP1.book))); return [SP1.cell('A1').f, SP1.cell('A2').f, SP1.text('A1'), SP1.text('B3'), SP1.text('D1')] }), ['=BIN2DEC(101)', '=MUNIT(2)', '5', '1', '20']);
  // ---- 4. .xlsx ----
  py('make', file('in.xlsx')); const A = JSON.parse(py('dump', file('in.xlsx'))), fs_ = Object.keys(A.cells).filter(a => A.cells[a].f); await open('in.xlsx');
  const now = () => p.evaluate(l => { SPE.recalc(SP1.book, null); return l.map(a => SP1.cell(a).val) }, fs_), first = await now(); eq('4. an Excel file with them, worked out anew: as in the file', [fs_.length, fs_.filter((a, i) => !near(A.cells[a].v, first[i], 1e-9)).map(a => [a, A.cells[a], first[fs_.indexOf(a)]])], [31, []]);
  eq('...without Excel\'s marks on the screen', [await f('D2'), await f('D3'), await f('E2')], ['=BASE(255,16)', '=BITAND(13,25)', '=COMBIN(49,6)']);
  const B = await save('out.xlsx'); eq('...saved: every formula with its marks and every value as in the first file', Object.keys(A.cells).filter(a => { const x = A.cells[a], y = B.cells[a] || {}; return JSON.stringify(x.f) != JSON.stringify(y.f) || !near(x.v, y.v, 1e-9) }).map(a => [a, A.cells[a], B.cells[a]]), []); await open('out.xlsx'); eq('...opened again', await now(), first);
  eq('...LibreOffice works the saved file out anew and has the same values', JSON.parse(py('lo', file('out.xlsx'))), []);
  eq('no error in the page', errors, []);
  await b.close(); srv.close(); fs.rmSync(T, {recursive: true, force: true}); console.log(`${pass}/${pass + bad.length} passed`); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
