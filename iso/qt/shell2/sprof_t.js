// 1.6.5 (docs/plan-1.6.5.md Part 17, item 1): an Excel file is not spoiled by being opened and saved in SpreadsheetPro.
// Made-up .xlsx files as Excel writes them (sprof_xlsx.py) are opened in the desktop page, saved, opened again, and their
// XML compared: functions SpreadsheetPro lacks keep the value the file came with until what they read changes, the marks
// Excel needs (_xlfn., _xlws., _xlpm.) are written back, array formulas stay array formulas, names stay names.
// node sprof_t.js [CHROME]   (build iso/www/index.html first; with LibreOffice there, the saved file is read by it too)
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const WWW = path.join(__dirname, '../../www'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'sprof-')), SHOT = process.env.SHOTS;
let pass = 0; const bad = []; const ok = (n, c, d) => { if (c) { pass++; console.log('PASS ' + n) } else { bad.push(n); console.log('FAIL ' + n + (d !== undefined ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) } };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), {got, want});
const py = (...a) => cp.execFileSync('python3', [path.join(__dirname, 'sprof_xlsx.py'), ...a], {encoding: 'utf8'});
const srv = http.createServer((q, s) => { const f = path.join(WWW, path.normalize(q.url == '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); fs.createReadStream(f).pipe(s) });
(async () => {
  await new Promise(r => srv.listen(8612, '127.0.0.1', r));
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1280, height: 760}}); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://127.0.0.1:8612/'); await p.waitForFunction(() => typeof sheetApp == 'function' && typeof launch == 'function', null, {timeout: 30000});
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
  // ---- 1. opened: every cell shows what Excel saved ----
  py('make', file('in.xlsx')); const inn = JSON.parse(py('dump', file('in.xlsx'))); await open('in.xlsx');
  const shown = v => v === true ? 'TRUE' : v && v.e ? v.e : typeof v == 'number' ? String(+v.toPrecision(10)) : v; const cells = Object.keys(inn.cells);
  eq('1. every cell shows the value Excel saved', await text(cells), cells.map(a => shown(inn.cells[a].v)));
  eq('...the marked ones are those SpreadsheetPro cannot work out', await q(() => [...SP1.sheet.cells].filter(([, c]) => c.hd == 1).map(([k]) => SPE.a1(...spRC(k))).sort()), ['E13', 'E2', 'E3', 'N2', 'O2']);  /* LET and LAMBDA (E12, E20) are worked out here since item 4 */
  eq('...a mark inside a text is text', await q(() => SP1.cell('E7').f), '=TEXTJOIN("; ",TRUE,A2:A3)&" _xlfn.IFS("');
  const msg = a => p.evaluate(a => { SP1.select(a); return W.el.querySelector('.sp-st').textContent }, a);
  eq('...in plain words: a function', await msg('E2'), 'SpreadsheetPro does not have BAHTTEXT yet: this is the value the file came with.');
  eq('...in a result of several cells', await msg('N2'), 'SpreadsheetPro does not have TRIMRANGE yet: this is the value the file came with.');
  eq('...an array formula, and one that fills by itself, are worked out here (item 3)', [await msg('H2'), await msg('G2')], ['Ready', 'Ready']);
  eq('...a cell an array filled', [await msg('G3'), await msg('N3'), await msg('I3')], ['G2', 'N2', 'I2'].map(a => 'Part of the result of the formula in ' + a + '.')); eq('...an ordinary cell says nothing', await msg('E5'), 'Ready');
  { const at = await q(() => { SP1.select('A1'); const r = W.el.querySelector('.sp-sc').getBoundingClientRect(); return [r.left + SP1.Xc(4) + 20, r.top + SP1.Yr(1) + 8] }); await p.mouse.move(at[0], at[1]); await p.mouse.move(at[0] + 2, at[1]); await p.waitForFunction(() => W.el.querySelector('.sp-tip').style.display == 'block', null, {timeout: 5000}).catch(() => {});
    eq('...and on the mouse resting there', await q(() => { const t = W.el.querySelector('.sp-tip'); return [t.style.display, t.textContent] }), ['block', 'SpreadsheetPro does not have BAHTTEXT yet: this is the value the file came with.']);
    if (SHOT) await p.screenshot({path: path.join(SHOT, 'sprof-kept.png')}) }
  // ---- 2. saved: the XML ----
  const same = (n, o, but = {}) => { const d = []; for (const a of new Set([...Object.keys(inn.cells), ...Object.keys(o.cells)])) { const w = {...inn.cells[a], ...(but[a] || {})}, g = o.cells[a] || {}; for (const k of ['f', 't', 'ref', 'cm']) if ((w[k] || null) !== (g[k] || null)) d.push([a, k, w[k], g[k]]);
      const x = w.v, y = g.v; if (!(typeof x == 'number' && typeof y == 'number' ? Math.abs(x - y) < 1e-9 : JSON.stringify(x) === JSON.stringify(y))) d.push([a, 'v', x, y]) } eq(n, d, []) };
  /* J2: nothing matches, which Excel writes in the cell as #VALUE!. H4: a total needs no mark that it works through lists */
  const tbl = {B6: {f: 'SUBTOTAL(109,$B$2:$B$5)'}, E17: {f: '$B$6'}, J2: {v: {e: '#VALUE!'}}, H4: {t: null, ref: null, cm: null}}; let o = await save('out.xlsx');
  same('2. saved: every formula, mark, array and value as in the file (a table\'s names as plain references)', o, tbl);
  eq('...names: a number, a range, a formula', o.names, {RATE: '0.08', TOTAL: "'List'!$B$2:$B$5", TWICE: 'SUM(List!$B$2:$B$5)*2', '_xlnm._FilterDatabase': "'List'!$A$1:$C$5"});
  ok('...the part that says "fills by itself" is there', o.parts.includes('xl/metadata.xml'));
  await open('out.xlsx'); same('...opened again and saved again: the same', await save('out2.xlsx'), tbl);
  // ---- 3. .RSHEET keeps them too ----
  await q(() => SP1.setBook(spFromJSON(spToJSON(SP1.book)))); same('3. through .RSHEET and back to .xlsx: the same', await save('out3.xlsx'), tbl);
  // ---- 4. a change ----
  await open('in.xlsx'); await q(() => SP1.type('A20', '5'));
  eq('4. a change elsewhere: the readable ones keep their value', await text(['E2', 'E3', 'E19', 'G2', 'G3', 'H2', 'I3', 'K2']), ['22', '2.5', '15', 'Apples', 'Pears', '15', '14', '26']);
  await q(() => SP1.type('B2', '5')); const errs = await text(['E2', 'E3', 'E4', 'E19', 'O2', 'O3', 'H2', 'I2', 'I3', 'K2', 'G2', 'N2', 'B6', 'E11', 'E10']);
  eq('...a number they read changed: an error, never an old or a wrong value; what works here follows', errs, ['#NAME?', '#NAME?', '#NAME?', '16', '#NAME?', '#NAME?', '16', '10', '14', '28', 'Apples', 'Pears', '23', '2.9860788112', 'other']);
  eq('...and the words change', await msg('E2'), 'SpreadsheetPro does not have BAHTTEXT yet, and the value the file came with no longer applies. The formula is kept: Excel works it out when it opens the file.');
  o = await save('changed.xlsx'); eq('...the formulas are whole in the file', ['E2', 'E12', 'G2', 'H2', 'I2'].map(a => [o.cells[a].f, o.cells[a].ref || null]), ['E2', 'E12', 'G2', 'H2', 'I2'].map(a => [inn.cells[a].f, inn.cells[a].ref || null]));
  await q(() => SP1.undo()); eq('...undo brings the values back', await text(['E2', 'E3', 'E19', 'O2', 'O3', 'H2', 'I2', 'I3', 'K2']), ['22', '2.5', '15', '4', '7', '15', '8', '14', '26']);
  // ---- 5. rows inserted and sorted, cut, styled ----
  await q(() => { SP1.select('A1'); SP1.insRC('r', 1) }); eq('5. a row inserted above: formulas moved, values kept', [await text(['E3', 'E4', 'G3', 'H3', 'I4', 'K3']), await q(() => SP1.cell('E3').f)], [['22', '2.5', 'Apples', '15', '14', '26'], '=BAHTTEXT(B3:B6)']);
  o = await save('moved.xlsx'); eq('...the array\'s place moved with it', [o.cells.G3.ref, o.cells.I3.ref, o.cells.G3.f], ['G3:G5', 'I3:I5', '_xlfn._xlws.SORT(_xlfn.UNIQUE(A3:A6))']);
  await open('in.xlsx'); await q(() => { SP1.select('E2'); SP1.cut(); SP1.select('E30'); SP1.paste() }); eq('...cut and pasted: the value goes along', [await text(['E30', 'E2']), await q(() => SP1.cell('E30').f)], [['22', ''], '=BAHTTEXT(B2:B5)']);
  // ---- 6. the cells an array filled ----
  await open('in.xlsx'); await q(() => SP1.type('G3', 'mine')); eq('6. a filled cell cannot be typed over, and why is said', [await text(['G3']), await q(() => box() > 0)], [['Pears'], true]);
  await q(() => { [...wins].forEach(w => w !== W && w.close()); SP1.select('I2'); SP1.type('I2', '7') }); eq('...nor the formula of an array entered in Excel with Ctrl+Shift+Enter', [await q(() => SP1.cell('I2').f), await text(['I2', 'I3'])], ['=B2:B4*2', ['8', '14']]);
  await q(() => { [...wins].forEach(w => w !== W && w.close()); SP1.type('G2', 'x'); SP1.type('N2', 'y') }); eq('...one that fills by itself lets go of its cells', await text(['G2', 'G3', 'G4', 'N2', 'N3']), ['x', '', '', 'y', '']);
  await q(() => SP1.undo());
  await q(() => SP1.undo()); eq('...undo', await text(['G2', 'G3', 'G4', 'N2', 'N3']), ['Apples', 'Pears', 'Plums', 'Pears', 'Apples']);
  await q(() => SP1.type('H2', '=SUM(B2:B5*2)')); o = await save('typed.xlsx'); eq('...a formula typed over an array formula is one too', [o.cells.H2.t, o.cells.H2.f], ['array', 'SUM(B2:B5*2)']);
  // ---- 7. typed here ----
  await q(() => { SP1.setBook(spBookNew()); SP1.type('A1', '=unique(b1:b9)'); SP1.type('A2', '=let(x,2,x*3)&"unique("'); SP1.type('A3', '=xlookup(1,b1:b9,c1:c9,"")'); SP1.type('A4', '=#N/A'); SP1.type('A5', '=SUM(1,2)'); SP1.type('A6', '=map(b1:b2,lambda(a,a+a1))') }); o = await save('new.xlsx');
  eq('7. typed here: the marks Excel needs', ['A1', 'A2', 'A3', 'A5', 'A6'].map(a => [o.cells[a].f, o.cells[a].cm || null]), [['_xlfn.UNIQUE(B1:B9)', '1'], ['_xlfn.LET(_xlpm.X,2,_xlpm.X*3)&"unique("', null], ['_xlfn.XLOOKUP(1,B1:B9,C1:C9,"")', null], ['SUM(1,2)', null], ['_xlfn.MAP(B1:B2,_xlfn.LAMBDA(_xlpm.A,_xlpm.A+A1))', '1']]);
  // ---- 8. every function here, against XlsxWriter's list when it is installed ----
  { let L = null; try { L = JSON.parse(cp.execFileSync('python3', ['-c', "import json,xlsxwriter.worksheet as w;print(json.dumps({k.replace('\\\\','').rstrip('('):v for k,v in w.FUTURE_FUNCTIONS.items()}))"], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']})) } catch (e) { console.log('SKIP 8. XlsxWriter is not here') }
    /* XlsxWriter 3.3.5 has the other two web functions and forgot this one; LibreOffice knows it in a file with its mark alone */if (L) { L.ENCODEURL = 1; delete L.QUERYSTRING; const names = [...new Set([...Object.keys(L), ...await q(() => Object.keys(SPE.F))])]; const got = await p.evaluate(l => l.map(n => spXOut(n + '(1)')), names); eq(`8. the marks agree with XlsxWriter's for ${names.length} functions`, names.map((n, i) => [n, got[i]]).filter(([n, g]) => g != (L[n] === 2 ? '_xlfn._xlws.' : L[n] != null ? '_xlfn.' : '') + n + '(1)'), []) } }
  // ---- 9. a hostile file, and speed ----
  const hostile = await q(async () => { const mk = async (f, more) => { const z = new JSZip(); const b0 = spBookNew(); b0.sheets[0].cells.set(0, {f: '=1'}); const y = await JSZip.loadAsync(await (await spToXlsx(b0)).arrayBuffer()); let x = await y.file('xl/worksheets/sheet1.xml').async('string'); x = x.replace(/<c r="A1".*?<\/c>/, more || '<c r="A1"><f t="array" ref="A1:ZZ100000">' + f + '</f><v>1</v></c>'); y.file('xl/worksheets/sheet1.xml', x); return spFromXlsx(await y.generateAsync({type: 'uint8array'})) };
    const t = performance.now(), out = []; for (const f of ['BAHTTEXT(A1)', 'T[[[[[', 'T[' + "'".repeat(3000), 'LET(' + 'a,'.repeat(3000) + '1)', '('.repeat(3000), '"'.repeat(3001)]) { const bk = await mk(f); SPE.recalc(bk, null); out.push([bk.sheets[0].cells.size, spText(bk.sheets[0].cells.get(0))]); await spToXlsx(bk) }
    const ov = await mk('', '<c r="A1"><f t="array" ref="A1:B2">X(1)</f><v>1</v></c><c r="B1"><f t="array" ref="B1:B2">X(2)</f><v>&lt;img src=x onerror=alert(1)&gt;</v></c>'); return {out, ms: performance.now() - t, ov: [...ov.sheets[0].cells.values()].map(c => c.ar && c.ar.h * c.ar.w)} });
  ok('9. an array over the whole sheet, broken names and brackets: no hang, one cell each, the value kept', hostile.ms < 4000 && hostile.out.every(x => x[0] == 1 && x[1] == '1'), hostile); eq('...arrays that overlap are taken as single cells', hostile.ov.filter(Boolean)[0], 1);
  const sp = await q(() => { const mk = kp => { const s = spSheet('S', 1), b = {sheets: [s], names: {}}; for (let r = 0; r < 50000; r++) { s.cells.set(spK(r, 0), {v: r % 97}); s.cells.set(spK(r, 1), kp ? {f: '=BAHTTEXT(A1:A50000)+A' + (r + 1), kp: {v: 5}} : {f: '=A' + (r + 1) + '*2'}) } return b }; const run = b => { SPE.recalc(b, null); const t = performance.now(); SPE.calc(b); return Math.round(performance.now() - t) }; return [run(mk(0)), run(mk(1))] });
  console.log(`50,000 formulas worked out again: ordinary ${sp[0]} ms, all kept from a file ${sp[1]} ms`); ok('...50,000 kept values looked at within a second', sp[1] < 1000, sp);
  // ---- 10. a second reader ----
  let lo = null; try { lo = cp.execFileSync('soffice', ['--version'], {encoding: 'utf8'}).trim() } catch (e) { console.log('SKIP 10. LibreOffice is not here') }
  if (lo) { cp.execFileSync('soffice', ['-env:UserInstallation=file://' + T + '/lo', '--headless', '--convert-to', 'csv', '--outdir', file('csv'), file('in.xlsx'), file('out.xlsx')], {stdio: 'ignore', timeout: 120000}); const rd = n => fs.readFileSync(file('csv/' + n + '.csv'), 'utf8');
    eq(`10. ${lo.split(' ').slice(0, 2).join(' ')} shows the saved file as it shows the first`, rd('out').split('\n'), rd('in').split('\n')); ok('...with the totals and lookups worked out', /Pears,4,east,,22,/.test(rd('out')), rd('out').slice(0, 200)) }
  eq('no error in the page', errors, []); await b.close(); srv.close(); fs.rmSync(T, {recursive: true, force: true});
  console.log(`${pass}/${pass + bad.length} passed`); process.exit(bad.length ? 1 : 0)
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
