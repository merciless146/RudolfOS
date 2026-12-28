// 1.6.5 (docs/plan-1.6.5.md Part 17, item 5): lists taken apart and put together (TEXTSPLIT, VSTACK, TAKE and those with them) in the
// desktop page: typed, following a change, with rows put in, undone, their help, in .RSHEET and in an .xlsx both ways
// (sprofp_xlsx.py; LibreOffice opens the saved file). What each gives is spreng_ref_t.js's; limits, spreng_t.js's.
// node sprofp_t.js [CHROME]    (build iso/www/index.html first)
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const WWW = path.join(__dirname, '../../www'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'sprofp-')), SHOT = process.env.SHOTS;
let pass = 0; const bad = []; const ok = (n, c, d) => { if (c) { pass++; console.log('PASS ' + n) } else { bad.push(n); console.log('FAIL ' + n + (d !== undefined ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) } };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), {got, want});
const py = (...a) => cp.execFileSync('python3', [path.join(__dirname, 'sprofp_xlsx.py'), ...a], {encoding: 'utf8'});
const srv = http.createServer((q, s) => { const f = path.join(WWW, path.normalize(q.url == '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); fs.createReadStream(f).pipe(s) });
(async () => {
  await new Promise(r => srv.listen(8628, '127.0.0.1', r));
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1280, height: 760}}); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://127.0.0.1:8628/'); await p.waitForFunction(() => typeof sheetApp == 'function' && typeof launch == 'function', null, {timeout: 30000});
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
  const LIST = {A1: 'Name', B1: 'Qty', A2: 'Ada Lovelace', B2: 4, A3: 'Alan Turing', B3: 7, A4: 'Grace Hopper', B4: 2};
  // ---- 1. typed ----
  await fresh({...LIST, C2: '=textbefore(a2," ")', C3: '=textafter(a3," ",-1)', C4: '=textbefore(a4,"@",,,,"none")', E1: '=textsplit(a2," ")', E3: '=take(sort(a2:b4,2,-1),2)', E6: '=drop(a1:b4,1)', H1: '=vstack(b2:b4,b2:b4*10)', J1: '=hstack(a2:a4,choosecols(a2:b4,2))', M1: '=wraprows(b2:b4,2,"")', M4: '=expand(b2,2,2,"-")', M7: '=torow(a1:b3)', M9: '=chooserows(b2:b4,-1,1)'});
  eq('1. typed in small letters', [await text(['C2', 'C3', 'C4']), await block('E1:F1'), await block('E3:F4'), await block('E6:F8'), await block('H1:H6'), await block('J1:K3'), await block('M1:N2'), await block('M4:N5'), await block('M7:R7'), await block('M9:M10')],
    [['Ada', 'Turing', 'none'], ['Ada|Lovelace'], ['Alan Turing|7', 'Ada Lovelace|4'], ['Ada Lovelace|4', 'Alan Turing|7', 'Grace Hopper|2'], ['4', '7', '2', '40', '70', '20'], ['Ada Lovelace|4', 'Alan Turing|7', 'Grace Hopper|2'], ['4|7', '2|'], ['4|-', '-|-'], ['Name|Qty|Ada Lovelace|4|Alan Turing|7'], ['2', '4']]);
  if (SHOT) await p.screenshot({path: path.join(SHOT, 'sprofp.png')});
  await q(() => { SP1.type('A2', 'Ada King Noel'); SP1.type('B4', '9') }); eq('...the cells changed: all follow, and a longer text fills more cells', [await block('E1:G1'), await block('E3:F4'), await text(['H3', 'H6', 'M9'])], [['Ada|King|Noel'], ['Grace Hopper|9', 'Alan Turing|7'], ['9', '90', '9']]);
  await q(() => { SP1.undo(); SP1.undo() }); eq('...undone', [await block('E1:G1'), await text(['H6'])], [['Ada|Lovelace|'], ['20']]);
  await q(() => { SP1.select('A3'); SP1.insRC('r', 1) }); await q(() => { SP1.type('A3', 'Kurt Friedrich'); SP1.type('B3', '1') }); eq('...a row put in inside the list: it is in the results', [await f('H1'), await block('H1:H9')], ['=VSTACK(B2:B5,B2:B5*10)', ['4', '1', '7', '2', '40', '10', '70', '20', '']]); await q(() => { SP1.undo(); SP1.undo(); SP1.undo() });
  await q(() => SP1.type('F1', '')); eq('...something in the way of a split text', [await f('E1'), await q(() => { document.querySelectorAll('.wp-dlg').forEach(d => d.close()); SP1.type('T2', 'mine'); SP1.type('S1', '=TEXTSPLIT("a;b",,";")'); SP1.type('S2', ''); SP1.type('T1', '=TEXTSPLIT("a;b",,";")'); return [SP1.text('S2'), SP1.text('T1')] })], ['=TEXTSPLIT(A2," ")', ['b', '#SPILL!']]);
  await q(() => { document.querySelectorAll('.wp-dlg').forEach(d => d.close()); SP1.type('V1', '=TEXTSPLIT("<img src=x onerror=alert(1)>;b",";")'); SP1.select('V1') }); eq('...a piece of text is text, never markup', [await text(['V1']), await q(() => W.el.querySelectorAll('img[src=x]').length)], [['<img src=x onerror=alert(1)>'], 0]);
  await fresh({...LIST, D1: '=TAKE(A2:B4,1)', D3: '=COUNTIF(TAKE(B2:B4,2),">5")', D4: '=SUM(D1#)', D5: '=TAKE(B2:B4,1)', D6: '=SUM(D5#)'}); eq('...TAKE gives a range: COUNTIF works on it, and D5# where it is one cell', await text(['D3', 'D4', 'D6']), ['1', '4', '4']);
  // ---- 2. help and Insert's list ----
  await q(() => SP1.select('M20')); for (const [t, re] of [['=textsp', /TEXTSPLIT .*cut at each mark/], ['=textbefore(', /which: 2 the second, -1 the last/], ['=vst', /VSTACK .*below each other/], ['=wrapr', /WRAPROWS .*laid out in rows/]]) { await key(t); const h = await hint(); ok('2. while typing: ' + t, re.test(h), h); await esc2() }
  eq('...each has its help and a place in Insert\'s list', await q(() => { const N = 'TAKE,DROP,CHOOSECOLS,CHOOSEROWS,VSTACK,HSTACK,TOCOL,TOROW,WRAPROWS,WRAPCOLS,EXPAND,TEXTSPLIT,TEXTBEFORE,TEXTAFTER'.split(','); SP1.funcDlg(); const w = document.querySelector('.wp-dlg'), g = w.querySelector('.g'), all = new Set(); for (const o of [...g.options]) if (o.value != '*') { g.value = o.value; g.onchange(); [...w.querySelectorAll('.l option')].forEach(x => all.add(x.textContent)) } w.close(); return N.filter(n => !all.has(n) || !(SPE.D[n] || '').startsWith(n + '(')) }), []);
  // ---- 3. .RSHEET ----
  await fresh({...LIST, D1: '=VSTACK(A2:A3,"x")', E1: '=TEXTSPLIT(A2," ")', D6: '=TEXTBEFORE(A2:A4," ")'}); eq('3. .RSHEET: kept', await q(() => { SP1.setBook(spFromJSON(spToJSON(SP1.book))); return ['D1', 'D3', 'F1', 'D6', 'D8'].map(a => SP1.text(a)).concat(SP1.cell('D1').f, SP1.cell('D6').f, !!(SP1.cell('D3') || {}).f) }), ['Ada Lovelace', 'x', 'Lovelace', 'Ada', 'Grace', '=VSTACK(A2:A3,"x")', '=TEXTBEFORE(A2:A4," ")', false]);
  // ---- 4. .xlsx ----
  py('make', file('in.xlsx')); const A = JSON.parse(py('dump', file('in.xlsx'))); await open('in.xlsx'); const shown = ['C2:C3', 'E2:F2', 'E4:F5', 'E7:E8', 'H2:H7', 'J2:K4', 'J6:J8', 'M2:M4', 'O2:Q2', 'O4:P5', 'O7:P8', 'S2:T3'], all = async () => { const o = []; for (const r of shown) o.push(await block(r)); return o };
  const first = await all(); eq('4. an Excel file with them: worked out', first, [['Ada', 'Turing'], ['Ada|Lovelace'], ['Alan Turing|7', 'Ada Lovelace|4'], ['Alan Turing', 'Grace Hopper'], ['4', '7', '2', '40', '70', '20'], ['4|4', '7|7', '2|2'], ['2', '4', '7'], ['4', '7', '2'], ['4|7|2'], ['4|7', '2|'], ['4|2', '7|0'], ['4|-', '-|-']]);
  eq('...the formulas read as in Excel', await p.evaluate(l => l.map(a => SP1.cell(a).f), ['C2', 'C3', 'E4', 'O7']), ['=TEXTBEFORE(A2," ")', '=TEXTAFTER(A3,{" ",","},-1)', '=TAKE(SORT(A2:B4,2,-1),2)', '=WRAPCOLS(B2:B4,2,0)']);
  const B = await save('out.xlsx'), diff = Object.keys(A.cells).filter(a => JSON.stringify([A.cells[a].f, A.cells[a].v]) != JSON.stringify([(B.cells[a] || {}).f, (B.cells[a] || {}).v])); eq('...saved: every formula with its marks and every value as in the first file', diff.map(a => [a, A.cells[a], B.cells[a]]), []); await open('out.xlsx'); eq('...opened again', await all(), first);
  await q(() => SP1.type('B2', '5')); eq('...and it goes on working', await text(['F5', 'H2', 'H5', 'M2', 'S2']), ['5', '5', '50', '5', '5']);
  cp.execFileSync('soffice', ['-env:UserInstallation=file://' + path.join(T, 'prof'), '--headless', '--convert-to', 'ods', '--outdir', path.join(T, 'lo'), file('out.xlsx')], {stdio: 'ignore', timeout: 180000}); ok('...LibreOffice opens the saved file', fs.existsSync(path.join(T, 'lo/out.ods')));
  eq('no error in the page', errors, []);
  await b.close(); srv.close(); fs.rmSync(T, {recursive: true, force: true}); console.log(`${pass}/${pass + bad.length} passed`); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
