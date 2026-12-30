// 1.4.5: SpreadsheetPro's formula engine against more than 500 results worked out with Excel's rules (spreng_ref.py).
// node spreng_ref_t.js [LIST.json]   (python3 spreng_ref.py makes spreng_ref.json)
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../../../desktop/spreng45.js'), 'utf8') + ';this.SPE=SPE', ctx); const SPE = ctx.SPE;
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'spreng_ref.json'), 'utf8')); let pass = 0; const bad = [];
/* from item 8 on (1.6.5) small numbers are compared by their own size: a prefix or a unit wrong by 1000 is no small difference */const ITEM8 = 12419;
for (const [n, [f, want, cells, view]] of cases.entries()) {
  const s = {name: 'Sheet1', id: 1, cells: new Map()}; for (const [a, v] of Object.entries(cells)) { const p = SPE.parseA1(a); s.cells.set(p.r * SPE.MAXC + p.c, typeof v == 'string' && v[0] == '=' ? {f: v} : {v}) }
  if (view) { s._fh = {}; s.hid = {}; view.f.forEach(r => s._fh[r - 1] = 1); view.h.forEach(r => s.hid[r - 1] = 1) }
  const eq = (got, want) => typeof want == 'number' && typeof got == 'number' ? Math.abs(got - want) <= 1e-9 * (n < ITEM8 ? Math.max(1, Math.abs(want)) : Math.abs(want) || 1e-3) : want && want.e ? !!got && got.e === want.e : got === want;
  /* {m: rows}: a result of several cells; any other is one value, and one cell */
  const rows = SPE.evalIn({sheets: [s], names: {}}, 0, f, true), m = want && want.m || [[want]], got = want && want.m ? rows : rows[0][0];
  const same = rows.length == m.length && rows.every((r, i) => r.length == m[i].length && r.every((v, j) => eq(v, m[i][j])));
  if (same) pass++; else bad.push([f, want, got]) }
bad.slice(0, 30).forEach(b => console.log('FAIL', JSON.stringify(b)));
console.log(`${pass}/${cases.length} passed`); process.exit(bad.length ? 1 : 0);
