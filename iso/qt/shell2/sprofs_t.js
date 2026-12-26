// 1.6.5 (docs/plan-1.6.5.md Part 17, item 2): totals of the rows in view (SUBTOTAL, AGGREGATE, Σ in a filtered list) and
// formulas that follow rows and columns put in or taken out, in the desktop page. The functions' results are
// spreng_ref_t.js's; here is what the window does with them, and a list in an .xlsx both ways (sprofs_xlsx.py).
// node sprofs_t.js [CHROME]   (build iso/www/index.html first; with LibreOffice there, the saved file is read by it too)
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const WWW = path.join(__dirname, '../../www'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'sprofs-')), SHOT = process.env.SHOTS;
let pass = 0; const bad = []; const ok = (n, c, d) => { if (c) { pass++; console.log('PASS ' + n) } else { bad.push(n); console.log('FAIL ' + n + (d !== undefined ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) } };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), {got, want});
const py = (...a) => cp.execFileSync('python3', [path.join(__dirname, 'sprofs_xlsx.py'), ...a], {encoding: 'utf8'});
const srv = http.createServer((q, s) => { const f = path.join(WWW, path.normalize(q.url == '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); fs.createReadStream(f).pipe(s) });
(async () => {
  await new Promise(r => srv.listen(8614, '127.0.0.1', r));
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1280, height: 760}}); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://127.0.0.1:8614/'); await p.waitForFunction(() => typeof sheetApp == 'function' && typeof launch == 'function', null, {timeout: 30000});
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
  const f = a => p.evaluate(a => (SP1.cell(a) || {}).f, a), st = () => q(() => W.el.querySelector('.sp-st').textContent), agg = () => q(() => W.el.querySelector('.sp-agg').textContent);
  const list = () => q(() => { SP1.setBook(spBookNew()); [['Item', 'Qty'], ['Pears', 4], ['Apples', 7], ['Pears', 2], ['Plums', 9]].forEach((r, i) => r.forEach((v, j) => SP1.type('AB'[j] + (i + 1), String(v)))); SP1.select('A1'); SP1.toggleFilter() });
  const sum = async (a, r) => { await p.evaluate(a => { SP1.select(a); SP1.key('=', {altKey: true}) }, a); const t = await q(() => SP1.editor().value); await q(() => { SP1.editor().dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true})) }); return t };
  // ---- 1. Σ and the filter ----
  await list(); eq('1. Σ under a list with nothing filtered out: SUM', await sum('B6'), '=SUM(B2:B5)');
  await list(); await q(() => SP1.filter(0, ['Pears'])); eq('...with rows filtered out: SUBTOTAL', await sum('B6'), '=SUBTOTAL(9,B2:B5)'); eq('...the rows in view', await text(['B6']), ['6']);
  await q(() => { SP1.type('D1', '=B6*2'); SP1.type('D2', '=SUM(B2:B5)'); SP1.type('D3', '=AGGREGATE(4,5,B2:B5)'); SP1.filter(0, ['Apples', 'Plums']) }); eq('...another choice: it follows, and what uses it', await text(['B6', 'D1', 'D2', 'D3']), ['16', '32', '22', '9']);
  await q(() => SP1.undo()); eq('...undo', await text(['B6', 'D1', 'D3']), ['6', '12', '4']); await q(() => SP1.redo()); eq('...redo', await text(['B6', 'D1']), ['16', '32']);
  await q(() => SP1.type('A3', 'Pears')); eq('...a value changed so that its row goes out of view', await text(['B6', 'D1']), ['9', '18']);
  await q(() => SP1.select('B2:B5')); ok('...the line below shows the same rows\' sum', /Sum: 9\b/.test(await agg()), await agg());
  await q(() => { SP1.select('B2:B6'); SP1.key('=', {altKey: true}) }); eq('...Σ on a selection', await f('B7'), '=SUBTOTAL(9,B2:B6)'); eq('...which does not count the total in it twice', await text(['B7']), ['9']);
  await q(() => { SP1.toggleFilter() }); eq('...no filter: all rows', await text(['B6', 'B7']), ['22', '22']);
  if (SHOT) { await list(); await q(() => SP1.filter(0, ['Pears'])); await sum('B6'); await q(() => SP1.select('B6')); await p.waitForTimeout(300); await p.screenshot({path: path.join(SHOT, 'sprofs-subtotal.png')}) }
  // ---- 2. rows hidden by hand; a total inside the list's block ----
  await list(); await q(() => { SP1.type('D1', '=SUBTOTAL(9,B2:B5)'); SP1.type('D2', '=SUBTOTAL(109,B2:B5)'); SP1.select('A3:B3'); SP1.hideRC('r', true) }); eq('2. a row hidden by hand: 9 counts it, 109 does not', await text(['D1', 'D2']), ['22', '15']);
  await q(() => { SP1.select('A2:B4'); SP1.hideRC('r', false) }); eq('...shown again', await text(['D1', 'D2']), ['22', '22']);
  await q(() => { SP1.setBook(spBookNew()); [['Item', 'Qty'], ['b', 4], ['a', 7], ['b', 2], ['Total', '=SUBTOTAL(9,B2:B4)']].forEach((r, i) => r.forEach((v, j) => SP1.type('AB'[j] + (i + 1), String(v)))); SP1.select('A1'); SP1.toggleFilter(); SP1.filter(0, ['b']) });
  eq('...a row of totals in the block the filter took stays in view', [await text(['B5']), await q(() => Object.keys(SP1.sheet._fh))], [['6'], ['2']]);
  eq('...and is not among the values to choose', await q(() => { SP1.filterPop(0); const w = wins.at(-1), t = [...w.el.querySelectorAll('.sp-fl label')].map(l => l.textContent.trim()); return t }), ['a', 'b']);
  await q(() => { const w = wins.at(-1); w.el.querySelector('.sa').click() }); eq('...nor sorted into the list', await text(['A2', 'A3', 'A4', 'A5', 'B5']), ['a', 'b', 'b', 'Total', '6']);
  // ---- 3. rows and columns put in and taken out ----
  const nums = () => q(() => { SP1.setBook(spBookNew()); for (let i = 1; i <= 9; i++) SP1.type('B' + i, String(i)); SP1.type('D1', '=SUM(B1:B9)'); SP1.type('D12', '=SUM(B1:B9)+SUM(B:B)+COUNT($B$9:$B$1)'); SP1.addSheet(); SP1.type('A1', '=SUM(Sheet1!B1:B9)'); SP1.showSheet(0); });
  const row = (a, d, ax = 'r') => p.evaluate(([a, d, ax]) => { SP1.select(a); SP1.insRC(ax, d) }, [a, d, ax]);
  const other = () => q(() => SP1.book.sheets[1].cells.get(0).f + ' ' + SP1.book.sheets[1].cells.get(0).val);
  await nums(); await row('A9', -1); eq('3. the last row of a sum taken out: shorter, not #REF!', [await f('D1'), await text(['D1']), await f('D11'), await other()], ['=SUM(B1:B8)', ['36'], '=SUM(B1:B8)+SUM(B:B)+COUNT($B$8:$B$1)', '=SUM(SHEET1!B1:B8) 36']);
  await nums(); await row('A1', -1); eq('...the first row', [await f('D11'), await text(['D11']), await other()], ['=SUM(B1:B8)+SUM(B:B)+COUNT($B$8:$B$1)', ['96'], '=SUM(SHEET1!B1:B8) 44']); await q(() => SP1.undo()); eq('...undo', [await f('D12'), await text(['D1']), await other()], ['=SUM(B1:B9)+SUM(B:B)+COUNT($B$9:$B$1)', ['45'], '=SUM(SHEET1!B1:B9) 45']);
  await row('A2:A8', -1); eq('...the middle', [await f('D1'), await text(['D1'])], ['=SUM(B1:B2)', ['10']]); await q(() => SP1.undo());
  await row('A5', 1); eq('...a row put in the middle: longer', await f('D1'), '=SUM(B1:B10)'); await q(() => SP1.undo());
  await row('A1:A10', -1); eq('...all of it: #REF!', [await f('D2'), await text(['D2'])], ['=SUM(#REF!)+SUM(B:B)+COUNT(#REF!)', ['#REF!']]);
  await nums(); await row('A1', 1, 'c'); eq('...a column put in before it: whole columns move too (a wrong sum on 1.6.4, without a word)', [await f('E12'), await text(['E12'])], ['=SUM(C1:C9)+SUM(C:C)+COUNT($C$9:$C$1)', ['99']]);
  await nums(); await q(() => { SP1.select('B1'); SP1.insCells(true, 1) }); eq('...cells moved down: the sum goes with them', await f('D1'), '=SUM(B2:B10)');
  await q(() => { SP1.setBook(spBookNew()); SP1.type('A1', '1'); SP1.type('B1', '2'); SP1.type('D1', '=SUM(A1:B1)'); SP1.select('A1'); SP1.insCells(true, 1) }); eq('...of half a range: it stays where it was, as in Excel', await f('D1'), '=SUM(A1:B1)');
  await list(); await q(() => { SP1.filter(0, ['Pears']); SP1.cf({r0: 0, r1: SPR - 1, c0: 0, c1: 0, t: 'dup'}) }); await row('A1', 1, 'c'); eq('...the filter\'s choice stays with its column', await q(() => [Object.keys(SP1.sheet.filter.cr), Object.keys(SP1.sheet._fh)]), [['1'], ['2', '4']]);
  await row('A3', 1); eq('...a colour rule for a whole column stays when a row is put in', await q(() => SP1.sheet.cf.map(R => [R.r0, R.r1, R.c0])), [[0, 99999, 1]]);
  await q(() => { SP1.setBook(spBookNew()); SP1.type('A1', '1'); SP1.type('B1', '2'); SP1.type('A3', '=SUM(A:A)-A3*0+SUM($A:A)') ; SP1.type('E1', '=SUM(A:A)'); SP1.fill('E1:E1', 'E1:F1', 'right') }); eq('...copied to the right, a whole column moves', await f('F1'), '=SUM(B:B)');
  // ---- 4. the names while typing, and Insert's list ----
  const NEW = 'SUBTOTAL,AGGREGATE,LOOKUP,XMATCH,ISNONTEXT,ISFORMULA,FORMULATEXT,TIMEVALUE,YEARFRAC,DAYS360,ISOWEEKNUM,NUMBERVALUE,UNICHAR,UNICODE,RANK.AVG,NETWORKDAYS.INTL,WORKDAY.INTL'.split(',');
  await q(() => { SP1.setBook(spBookNew()); SP1.select('A1') }); await q(() => W.el.querySelector('.sp-sc').focus()); await p.keyboard.type('=subt'); ok('4. typing a name: SUBTOTAL with its help', /SUBTOTAL.*filter leaves in view/.test(await q(() => W.el.querySelector('.sp-hint').textContent))); await p.keyboard.press('Tab'); ok('...inside its brackets too', /^SUBTOTAL\(what, range1/.test(await q(() => W.el.querySelector('.sp-hint').textContent))); await p.keyboard.press('Escape');
  const groups = await q(() => { SP1.funcDlg(); const w = wins.at(-1).el, g = w.querySelector('.g'), all = []; for (const o of g.options) { if (o.value == '*') continue; g.value = o.value; g.onchange(); all.push(...[...w.querySelectorAll('.l option')].map(x => x.textContent)) } wins.at(-1).close(); return all });
  eq('...each new function is in a group of Insert\'s list', NEW.filter(n => !groups.includes(n)), []); eq('...and every name in a group is a function', await p.evaluate(g => g.filter(n => !SPE.F[n]), groups), []);
  // ---- 5. an .xlsx with a filter and totals ----
  py('make', file('in.xlsx')); await open('in.xlsx'); const at = ['B8', 'B9', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6'], want = ['6', '6', '2', '4', '23', '101', '1', '13'];
  eq('5. a file from Excel with a filter: worked out here, the same values', [await text(at), await q(() => [...SP1.sheet.cells.values()].filter(c => c.hd).length)], [want, 0]);
  fs.writeFileSync(file('out.xlsx'), Buffer.from(await q(() => saveB64()), 'base64')); const raw = JSON.parse(py('raw', file('in.xlsx'))), out = JSON.parse(py('raw', file('out.xlsx'))); eq('...saved: the formulas and Excel\'s marks as they were', out, raw);
  await open('out.xlsx'); eq('...opened again', await text(at), want); await q(() => SP1.setBook(spFromJSON(spToJSON(SP1.book)))); eq('...through .RSHEET', await text(at), want);
  let lo = null; try { lo = cp.execFileSync('soffice', ['--version'], {encoding: 'utf8'}).trim() } catch (e) { console.log('SKIP LibreOffice is not here') }
  if (lo) { const a = JSON.parse(py('lo', file('in.xlsx'))), c = JSON.parse(py('lo', file('out.xlsx'))); eq('...LibreOffice works out the same from the saved file', c, a); eq('...and what SpreadsheetPro shows', c.map(String), want) }
  // ---- 6. a large list ----
  const ms = await q(() => { const s = spSheet('Big', 1), b = {sheets: [s], names: {}, nid: 2, active: 0}; for (let r = 0; r < 50000; r++) { s.cells.set(spK(r, 0), {v: r ? 'k' + r % 5 : 'Key'}); s.cells.set(spK(r, 1), r ? {v: r % 97} : {v: 'N'}); s.cells.set(spK(r, 2), r ? {f: '=B' + (r + 1) + '*2'} : {v: 'Twice'}) } s.cells.set(spK(0, 4), {f: '=SUBTOTAL(9,C2:C50000)'}); SP1.setBook(b); SP1.select('A1'); SP1.toggleFilter(); const t = performance.now(); SP1.filter(0, ['k1']); const a = performance.now(); SP1.type('B2', '1000'); const z = performance.now(); return [Math.round(a - t), Math.round(z - a), SP1.value('E1')] });
  let w = 0; for (let r = 1; r < 50000; r++) if (r % 5 == 1) w += 2 * (r == 1 ? 1000 : r % 97); console.log(`50,000 rows: a filter chosen ${ms[0]} ms, one value changed ${ms[1]} ms`); ok('6. 50,000 rows: the filtered total is right, within 3 s', ms[2] === w && ms[0] < 3000 && ms[1] < 3000, [ms, w]);
  eq('no errors on the page', errors, []);
  console.log(`${pass}/${pass + bad.length} passed`); await b.close(); srv.close(); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message, e.stack); process.exit(1) });
