// 1.6.5 (docs/plan-1.6.5.md Part 17, item 8, its second half): lists asked like a database, and what a cell, a sheet and the workbook are, in the desktop page: typed, following a change and a
// save, rows put in, undone, their help, in .RSHEET and in an .xlsx both ways (sprofd_xlsx.py; LibreOffice works the saved file out anew). What each gives is spreng_ref_t.js's;
// limits, spreng_t.js's.
// node sprofd_t.js [CHROME]    (build iso/www/index.html first)
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const WWW = path.join(__dirname, '../../www'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'sprofd-')), SHOT = process.env.SHOTS;
let pass = 0; const bad = []; const ok = (n, c, d) => { if (c) { pass++; console.log('PASS ' + n) } else { bad.push(n); console.log('FAIL ' + n + (d !== undefined ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) } };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), {got, want});
const py = (...a) => cp.execFileSync('python3', [path.join(__dirname, 'sprofd_xlsx.py'), ...a], {encoding: 'utf8'});
const srv = http.createServer((q, s) => { const f = path.join(WWW, path.normalize(q.url == '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); fs.createReadStream(f).pipe(s) });
(async () => {
  await new Promise(r => srv.listen(8653, '127.0.0.1', r));
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1280, height: 760}}); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://127.0.0.1:8653/'); await p.waitForFunction(() => typeof sheetApp == 'function' && typeof launch == 'function', null, {timeout: 30000});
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
  const LIST = {A5: 'Who', B5: 'Paid', C5: 'Day', A6: 'Ann', B6: 10, C6: '2024-01-05', A7: 'Bo', B7: 25, C7: '2024-02-10', A8: 'Anna', B8: 40, C8: '2024-03-01', A9: 'Ann', B9: 5, C9: '2023-12-20'};
  await fresh({...LIST, A1: 'who', B1: 'Day', C1: 'Bigger', A2: 'Ann', B2: '>=1/1/2024', E1: '=dsum(a5:c9,"Paid",a1:b2)', E2: '=dcount(a5:c9,,a1:b2)', E3: '=dget(a5:c9,"Paid",a1:b2)', E4: '=daverage(a5:c9,2,c1:c2)', E5: '=countif(c6:c9,">1/31/2024")', E6: '=sum((b6:b7,b9))', E7: '=areas((b6:b7,b9))', C2: '=B6>AVERAGE($B$6:$B$9)'});
  const all = () => text(['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7']), W1 = ['50', '2', '#NUM!', '32.5', '2', '40', '2'];
  eq('1. typed in small letters: a text\'s beginning, a day, a formula as conditions', await all(), W1); if (SHOT) await p.screenshot({path: path.join(SHOT, 'sprofd.png')});
  await q(() => SP1.type('A2', '="=Ann"')); eq('...that text alone', await all(), ['10', '1', '10', '32.5', '2', '40', '2']); await q(() => SP1.undo()); eq('...undone', await all(), W1);
  await q(() => SP1.type('B9', '105')); eq('...a number of the list changed: the condition\'s mean follows', await all(), ['50', '2', '#NUM!', '105', '2', '140', '2']); await q(() => SP1.undo());
  await q(() => { SP1.select('A7'); SP1.insRC('r', 1) }); eq('...a row put into the list: every reference moves', [await f('E1'), await f('E6'), await f('E8'), await all()], ['=DSUM(A5:C10,"Paid",A1:B2)', '=SUM((B6:B8,B10))', '=AREAS((B6:B8,B10))', ['50', '2', '#NUM!', '32.5', '2', '40', '']]); await q(() => SP1.undo()); eq('...undone again', await all(), W1);
  // ---- 2. the file, its sheets ----
  await fresh({A1: '=CELL("filename",A1)', A2: '=INFO("directory")', A3: '=SHEET()', A4: '=SHEETS()', A5: '=CELL("width",B1)', A6: '=INFO("osversion")', B9: 'x'}); eq('2. not saved yet: no file', await text(['A1', 'A2', 'A3', 'A4']), ['', '', '1', '1']); ok('...the system by its name', /^Rudolf OS \d/.test((await text(['A6']))[0])); eq('...a column\'s width, and that it is the usual one', await block('A5:B5'), ['11|TRUE']);
  await q(() => { SP1.addSheet(); SP1.renameSheet(1, "Ann's data"); SP1.type('C3', 'there'); SP1.showSheet(0); SP1.type('A7', '=CELL("address",\'Ann\'\'s data\'!C3)'); SP1.type('A8', '=HYPERLINK("#"&A7,"go")') }); eq('...a sheet more', await text(['A4', 'A7']), ['2', "'Ann''s data'!$C$3"]);
  const saved = await q(async () => { const D = homePath('DOCUMENTS'); saveVfsDlg = async () => [...D, 'WHERE.RSHEET']; await SP1.doSave(true); const own = SP1.file.at(-1) == 'WHERE.RSHEET' && !SP1.dirty; const t = pShow([...D, 'WHERE.RSHEET']), n = t.length - 12; return [own, SP1.text('A1') == t.slice(0, n) + '[WHERE.RSHEET]' + SP1.book.sheets[0].name, SP1.text('A2') == t.slice(0, n), SP1.text('A7')] }); eq('...saved: its name and folder are there at once', saved, [true, true, true, "'[WHERE.RSHEET]Ann''s data'!$C$3"]);
  await q(() => { const p = SPE.parseA1('A8'); return SP1.linkOpen(p.r, p.c) }); eq('...a link made with CELL("address") leads there', await q(() => [SP1.sheet.name, SP1.sel.r, SP1.sel.c]), ["Ann's data", 2, 2]);
  await q(async () => { await SP1.loadPath([...homePath('DOCUMENTS'), 'WHERE.RSHEET']); SP1.showSheet(0) }); ok('...and once it is opened again', /\[WHERE\.RSHEET\]/.test((await text(['A1']))[0]));
  await q(() => { window.realWrite = vfsWrite; vfsWrite = () => { throw Error('full') }; saveVfsDlg = async () => [...homePath('DOCUMENTS'), 'OTHER.RSHEET']; return SP1.doSave(true) }); ok('...a save that fails leaves the old name', /\[WHERE\.RSHEET\]/.test((await text(['A1']))[0]) && await q(() => { vfsWrite = realWrite; document.querySelectorAll('.wp-dlg').forEach(d => d.close()); return SP1.file.at(-1) == 'WHERE.RSHEET' }));
  // ---- 3. help and Insert's list ----
  await q(() => { SP1.setBook(spBookNew()); SP1.select('M20') }); for (const [t, re] of [['=dsu', /DSUM .*meet the conditions/], ['=dget(', /DGET\(list, field, conditions\)/], ['=dcount(', /\[field\]/], ['=cell(', /"address"/], ['=info(', /"directory"/], ['=sheet', /SHEETS .*how many sheets/], ['=isref(', /a cell or a range/]]) { await key(t); const h = await hint(); ok('3. while typing: ' + t, re.test(h), h); await esc2() }
  eq('...each has its help and its place in Insert\'s list', await q(() => { const N = 'DSUM,DAVERAGE,DCOUNT,DCOUNTA,DGET,DMAX,DMIN,DPRODUCT,DSTDEV,DSTDEVP,DVAR,DVARP,CELL,INFO,SHEET,SHEETS,AREAS,ISREF'.split(','); SP1.funcDlg(); const w = document.querySelector('.wp-dlg'), g = w.querySelector('.g'), all = new Set(), lost = []; for (const o of g.options) if (o.value != '*') { g.value = o.value; g.onchange(); for (const x of w.querySelectorAll('.l option')) { all.add(x.textContent); if (!SPE.F[x.textContent]) lost.push(x.textContent) } } w.close(); return [N.length, N.filter(n => !all.has(n) || !(SPE.D[n] || '').startsWith(n + '(')), lost] }), [18, [], []]);
  // ---- 4. .RSHEET, also one from before that kept Excel's value ----
  await fresh({...LIST, A1: 'Who', A2: 'Ann', E1: '=DSUM(A5:C9,2,A1:A2)', E2: '=AREAS((A1,B2:C3))', E3: '=CELL("width",A1)'}); eq('4. .RSHEET: kept', await q(() => { SP1.setBook(spFromJSON(spToJSON(SP1.book))); return ['E1', 'E2', 'E3', 'F3'].map(a => [SP1.cell(a).f || null, SP1.text(a)]) }), [['=DSUM(A5:C9,2,A1:A2)', '55'], ['=AREAS((A1,B2:C3))', '2'], ['=CELL("width",A1)', '11'], [null, 'TRUE']]);
  // ---- 5. .xlsx ----
  py('make', file('in.xlsx')); const A = JSON.parse(py('dump', file('in.xlsx'))), fs_ = Object.keys(A.cells).filter(a => A.cells[a].f); await open('in.xlsx');
  const now = () => p.evaluate(l => { SPE.recalc(SP1.book, null); return l.map(a => SP1.cell(a).val) }, fs_), first = await now(); eq('5. an Excel file with them, worked out anew: as in the file', [fs_.length, fs_.filter((a, i) => !near(A.cells[a].v, first[i], 1e-9)).map(a => [a, A.cells[a], first[fs_.indexOf(a)]])], [27, []]);
  eq('...without Excel\'s marks on the screen', [await f('H3'), await f('H5')], ['=SHEET("Other data")', '=SHEETS()']);
  const B = await save('out.xlsx'); eq('...saved: every formula with its marks and every value as in the first file', Object.keys(A.cells).filter(a => { const x = A.cells[a], y = B.cells[a] || {}; return JSON.stringify(x.f) != JSON.stringify(y.f) || !near(x.v, y.v, 1e-9) }).map(a => [a, A.cells[a], B.cells[a]]), []); await open('out.xlsx'); eq('...opened again', await now(), first);
  eq('...LibreOffice works the saved file out anew and has the same values (its INFO("numfile") counts files, Microsoft\'s page sheets)', JSON.parse(py('lo', file('out.xlsx'))), [['H13', 2, 1]]);
  eq('no error in the page', errors, []);
  await b.close(); srv.close(); fs.rmSync(T, {recursive: true, force: true}); console.log(`${pass}/${pass + bad.length} passed`); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
