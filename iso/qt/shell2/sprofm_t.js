// 1.6.5 (docs/plan-1.6.5.md Part 17, item 7): money (IPMT, XIRR, VDB and those with them) in the desktop page: typed, following a change, with a row
// put in, undone, their help, in .RSHEET and in an .xlsx both ways (sprofm_xlsx.py; LibreOffice works the saved file out anew). What each gives is
// spreng_ref_t.js's; limits, spreng_t.js's.
// node sprofm_t.js [CHROME]    (build iso/www/index.html first)
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const WWW = path.join(__dirname, '../../www'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'sprofm-')), SHOT = process.env.SHOTS;
let pass = 0; const bad = []; const ok = (n, c, d) => { if (c) { pass++; console.log('PASS ' + n) } else { bad.push(n); console.log('FAIL ' + n + (d !== undefined ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) } };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), {got, want});
const py = (...a) => cp.execFileSync('python3', [path.join(__dirname, 'sprofm_xlsx.py'), ...a], {encoding: 'utf8'});
const srv = http.createServer((q, s) => { const f = path.join(WWW, path.normalize(q.url == '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); fs.createReadStream(f).pipe(s) });
(async () => {
  await new Promise(r => srv.listen(8651, '127.0.0.1', r));
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1280, height: 760}}); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://127.0.0.1:8651/'); await p.waitForFunction(() => typeof sheetApp == 'function' && typeof launch == 'function', null, {timeout: 30000});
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
  // ---- 1. typed: a loan with its plan of payments, payments on dates typed as dates ----
  await fresh({A1: '6%', A2: 360, A3: 200000, B1: '=round(pmt(a1/12,a2,a3),2)', B2: '=round(ipmt(a1/12,1,a2,a3),2)', B3: '=round(ppmt(a1/12,1,a2,a3),2)', B4: '=round(cumipmt(a1/12,a2,a3,1,12,0),2)', B5: '=round(cumprinc(a1/12,a2,a3,1,12,0),2)', D1: '=round(ppmt(a1/12,sequence(3),a2,a3),2)',
    F1: -10000, F2: 2750, F3: 4250, F4: 3250, F5: 2750, G1: '1/1/2008', G2: '3/1/2008', G3: '10/30/2008', G4: '2/15/2009', G5: '4/1/2009', H1: '=round(xirr(f1:f5,g1:g5),6)', H2: '=round(xnpv(0.09,f1:f5,g1:g5),2)', H3: '=round(xirr(f1:f20,g1:g20),6)', J1: '=round(vdb(2400,300,120,6,18),2)', J2: '=dollarde(1.02,16)'});
  const one = async () => [await block('B1:B5'), await block('D1:D3'), await block('H1:H3'), await block('J1:J2')];
  eq('1. typed in small letters; empty rows below the dates are passed over', await one(), [['-1199.1', '-1000', '-199.1', '-11933.19', '-2456.02'], ['-199.1', '-200.1', '-201.1'], ['0.373363', '2086.65', '0.373363'], ['396.31', '1.125']]);
  if (SHOT) await p.screenshot({path: path.join(SHOT, 'sprofm.png')});
  await q(() => SP1.type('A1', '3%')); eq('...the rate changed: all follow', await text(['B1', 'B2', 'D1']), ['-843.21', '-500', '-343.21']); await q(() => SP1.undo()); eq('...undone', await text(['B1', 'D1']), ['-1199.1', '-199.1']);
  await q(() => { SP1.select('A3'); SP1.insRC('r', 1) }); eq('...a row put in inside the list of payments: nothing changes', [await f('H1'), await text(['H1', 'H2'])], ['=ROUND(XIRR(F1:F6,G1:G6),6)', ['0.373363', '2086.65']]); await q(() => SP1.undo());
  await fresh({A1: '=ROUND(IRR({-70000,12000,15000}),4)', A2: '=ROUND(RATE(12,-1000,1000),4)', A3: '=IRR({-100,10})', A4: '=IRR({100,200})'}); eq('...mended: no rate below -100 %, and one found where there is one', await text(['A1', 'A2', 'A3', 'A4']), ['-0.4435', '0.9998', '-0.9', '#NUM!']);
  // ---- 2. help and Insert's list ----
  await q(() => SP1.select('M20')); for (const [t, re] of [['=xir', /XIRR .*any dates/], ['=ipmt(', /IPMT\(rate, period, periods/], ['=cump', /CUMPRINC .*pay off/], ['=vdb(', /no_switch/], ['=dollarf', /DOLLARFR .*parts/]]) { await key(t); const h = await hint(); ok('2. while typing: ' + t, re.test(h), h); await esc2() }
  eq('...each has its help and its place in Insert\'s list, under Finance', await q(() => { const N = 'IPMT,PPMT,CUMIPMT,CUMPRINC,XNPV,XIRR,MIRR,EFFECT,NOMINAL,RRI,PDURATION,DB,DDB,SYD,VDB,DOLLARDE,DOLLARFR'.split(','); SP1.funcDlg(); const w = document.querySelector('.wp-dlg'), g = w.querySelector('.g'); g.value = 'Finance'; g.onchange(); const all = new Set([...w.querySelectorAll('.l option')].map(x => x.textContent)); w.close(); return N.filter(n => !all.has(n) || !(SPE.D[n] || '').startsWith(n + '(')) }), []);
  // ---- 3. .RSHEET ----
  await fresh({A1: '=PDURATION(0.025,2000,2200)', A2: '=XNPV(0,{5;7},{46000;46365})'}); eq('3. .RSHEET: kept', await q(() => { SP1.setBook(spFromJSON(spToJSON(SP1.book))); return [SP1.cell('A1').f, SP1.cell('A2').f, SP1.text('A2')] }), ['=PDURATION(0.025,2000,2200)', '=XNPV(0,{5;7},{46000;46365})', '12']);
  // ---- 4. .xlsx ----
  py('make', file('in.xlsx')); const A = JSON.parse(py('dump', file('in.xlsx'))), fs_ = Object.keys(A.cells).filter(a => A.cells[a].f); await open('in.xlsx');
  const now = () => p.evaluate(l => { SPE.recalc(SP1.book, null); return l.map(a => SP1.cell(a).val) }, fs_), first = await now(); eq('4. an Excel file with all of them, worked out anew: as in the file', [fs_.length, fs_.filter((a, i) => !near(A.cells[a].v, first[i], 1e-9)).map(a => [a, A.cells[a].f])], [19, []]);
  eq('...RRI and PDURATION without Excel\'s mark on the screen', [await f('E4'), await f('E5')], ['=RRI(96,10000,11000)', '=PDURATION(0.025,2000,2200)']);
  const B = await save('out.xlsx'); eq('...saved: every formula with its marks and every value as in the first file', Object.keys(A.cells).filter(a => { const x = A.cells[a], y = B.cells[a] || {}; return JSON.stringify(x.f) != JSON.stringify(y.f) || !near(x.v, y.v, 1e-9) }).map(a => [a, A.cells[a], B.cells[a]]), []); await open('out.xlsx'); eq('...opened again', await now(), first);
  eq('...LibreOffice works the saved file out anew and has the same values', JSON.parse(py('lo', file('out.xlsx'))), []);
  eq('no error in the page', errors, []);
  await b.close(); srv.close(); fs.rmSync(T, {recursive: true, force: true}); console.log(`${pass}/${pass + bad.length} passed`); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
