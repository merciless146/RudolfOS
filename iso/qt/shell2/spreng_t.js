// SpreadsheetPro's formula engine (desktop/spreng45.js) in node: parsing, functions, errors, cycles, formats, speed.
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../../../desktop/spreng45.js'), 'utf8');
const ctx = {}; vm.createContext(ctx); vm.runInContext(src + ';this.SPE=SPE', ctx); const SPE = ctx.SPE;
let pass = 0, fail = 0;
const ok = (n, c, d) => { if (c) pass++; else { fail++; console.log('FAIL ' + n + (d !== undefined ? ' - ' + JSON.stringify(d) : '')) } };
function book(cells, more) {
  const mk = (name, id, cs) => { const s = { name, id, cells: new Map() }; for (const [a, v] of Object.entries(cs || {})) { const p = SPE.parseA1(a); s.cells.set(p.r * SPE.MAXC + p.c, typeof v == 'string' && v[0] == '=' ? { f: v } : { v }) } return s };
  const b = { sheets: [mk('Sheet1', 1, cells)], names: {} };
  if (more) for (const [n, cs] of Object.entries(more)) b.sheets.push(mk(n, b.sheets.length + 1, cs));
  return b;
}
const val = (b, a, sh = 0) => { SPE.calc(b); const p = SPE.parseA1(a); const c = b.sheets[sh].cells.get(p.r * SPE.MAXC + p.c); return c && (c.f != null ? c.val : c.v) };
const ev = (f, cells, more) => SPE.evalIn(book(cells, more), 0, f);
const eq = (n, got, want) => ok(n, typeof want == 'number' && typeof got == 'number' ? Math.abs(got - want) < 1e-9 * Math.max(1, Math.abs(want)) : JSON.stringify(got) === JSON.stringify(want), { got, want });
const err = (n, got, e) => ok(n, got && got.e === e, { got, want: e });
// names
eq('colName 0', SPE.colName(0), 'A'); eq('colName 25', SPE.colName(25), 'Z'); eq('colName 26', SPE.colName(26), 'AA'); eq('colName 701', SPE.colName(701), 'ZZ');
eq('colNum AA', SPE.colNum('AA'), 26); eq('parseA1 $B$3', SPE.parseA1('$B$3'), { r: 2, c: 1 }); eq('parseA1 out', SPE.parseA1('AAA1'), null);
// arithmetic and precedence
eq('1+2*3', ev('1+2*3'), 7); eq('(1+2)*3', ev('(1+2)*3'), 9); eq('-2^2 (Excel: 4)', ev('-2^2'), 4); eq('2^3^2 left to right, as Excel', ev('2^3^2'), 64);
eq('10%', ev('10%'), 0.1); eq('&', ev('"a"&1&TRUE'), 'a1TRUE'); eq('= text no case', ev('"abc"="ABC"'), true); eq('1<"a"', ev('1<"a"'), true);
err('1/0', ev('1/0'), '#DIV/0!'); err('"x"+1', ev('"x"+1'), '#VALUE!'); err('unknown fn', ev('FOO(1)'), '#NAME?'); err('bad syntax', ev('1+'), '#VALUE!');
eq('"3"+4 text number', ev('"3"+4'), 7); eq('string escape', ev('"a""b"'), 'a"b');
// references
const c1 = { A1: 1, A2: 2, A3: 3, A4: 'x', A5: true, B1: '=A1*10', B2: '=B1+A2', C1: '=SUM(A1:A5)' };
eq('ref', val(book(c1), 'B1'), 10); eq('chain', val(book(c1), 'B2'), 12); eq('SUM skips text and bool in ranges', val(book(c1), 'C1'), 6);
eq('SUM args convert', ev('SUM(1,"2",TRUE)'), 4);
eq('other sheet', ev("Data!A1+'My Sheet'!B2", {}, { Data: { A1: 5 }, 'My Sheet': { B2: 7 } }), 12);
eq('whole column', ev('SUM(A:A)', { A1: 1, A99999: 2 }), 3); eq('whole row', ev('SUM(2:2)', { B2: 4, ZZ2: 6 }), 10);
err('missing sheet', ev('Nope!A1'), '#REF!');
// cycles
{ const b = book({ A1: '=B1', B1: '=A1', C1: '=A1+1', D1: '=5' }); SPE.calc(b); err('cycle A1', val(b, 'A1'), '#CIRCULAR!'); err('cycle spreads', val(b, 'C1'), '#CIRCULAR!'); eq('others fine', val(b, 'D1'), 5) }
{ const b = book({ A1: '=A1+1' }); err('self ref', val(b, 'A1'), '#CIRCULAR!') }
// maths
eq('ROUND', ev('ROUND(2.345,2)'), 2.35); eq('ROUND neg', ev('ROUND(-2.5,0)'), -3); eq('ROUND tens', ev('ROUND(1234,-2)'), 1200);
eq('ROUNDUP', ev('ROUNDUP(1.21,1)'), 1.3); eq('ROUNDDOWN', ev('ROUNDDOWN(-1.29,1)'), -1.2); eq('INT neg', ev('INT(-1.5)'), -2);
eq('MOD neg', ev('MOD(-3,2)'), 1); err('MOD 0', ev('MOD(1,0)'), '#DIV/0!'); err('SQRT neg', ev('SQRT(-1)'), '#NUM!');
eq('POWER', ev('POWER(2,10)'), 1024); eq('ABS', ev('ABS(-3)'), 3); eq('PRODUCT', ev('PRODUCT(2,3,4)'), 24); eq('FACT', ev('FACT(5)'), 120);
eq('GCD', ev('GCD(12,18)'), 6); eq('LCM', ev('LCM(4,6)'), 12); eq('CEILING', ev('CEILING(2.1,0.5)'), 2.5); eq('FLOOR', ev('FLOOR(2.9,1)'), 2);
eq('SUMPRODUCT', ev('SUMPRODUCT(A1:A3,B1:B3)', { A1: 1, A2: 2, A3: 3, B1: 4, B2: 5, B3: 6 }), 32);
{ const r = ev('RAND()'); ok('RAND 0..1', r >= 0 && r < 1, r); const k = ev('RANDBETWEEN(3,5)'); ok('RANDBETWEEN', k >= 3 && k <= 5 && Number.isInteger(k), k) }
// statistics
const st = { A1: 2, A2: 4, A3: 4, A4: 4, A5: 5, A6: 5, A7: 7, A8: 9, A9: 'x' };
eq('AVERAGE', ev('AVERAGE(A1:A9)', st), 5); eq('MEDIAN', ev('MEDIAN(A1:A8)', st), 4.5); eq('MODE', ev('MODE(A1:A8)', st), 4);
eq('STDEVP', ev('STDEVP(A1:A8)', st), 2); eq('VAR', ev('VAR(A1:A8)', st), 32 / 7); eq('MIN/MAX', ev('MAX(A1:A9)-MIN(A1:A9)', st), 7);
eq('COUNT', ev('COUNT(A1:A9)', st), 8); eq('COUNTA', ev('COUNTA(A1:A10)', st), 9); eq('COUNTBLANK', ev('COUNTBLANK(A1:A10)', st), 1);
eq('LARGE', ev('LARGE(A1:A8,2)', st), 7); eq('SMALL', ev('SMALL(A1:A8,1)', st), 2); eq('RANK', ev('RANK(7,A1:A8)', st), 2);
eq('PERCENTILE', ev('PERCENTILE(A1:A8,0.5)', st), 4.5); eq('QUARTILE', ev('QUARTILE(A1:A8,4)', st), 9);
err('AVERAGE empty', ev('AVERAGE(B1:B3)'), '#DIV/0!');
const sales = { A1: 'east', A2: 'west', A3: 'east', A4: 'north', B1: 10, B2: 20, B3: 30, B4: 40, C1: 'a', C2: 'b', C3: 'b', C4: 'a' };
eq('COUNTIF text', ev('COUNTIF(A1:A4,"east")', sales), 2); eq('COUNTIF >', ev('COUNTIF(B1:B4,">15")', sales), 3); eq('COUNTIF wild', ev('COUNTIF(A1:A4,"*st")', sales), 3);
eq('COUNTIF <>', ev('COUNTIF(A1:A4,"<>east")', sales), 2); eq('SUMIF', ev('SUMIF(A1:A4,"east",B1:B4)', sales), 40); eq('SUMIF self', ev('SUMIF(B1:B4,">=30")', sales), 70);
eq('SUMIFS', ev('SUMIFS(B1:B4,A1:A4,"east",C1:C4,"b")', sales), 30); eq('COUNTIFS', ev('COUNTIFS(A1:A4,"east",B1:B4,"<20")', sales), 1);
eq('AVERAGEIF', ev('AVERAGEIF(A1:A4,"east",B1:B4)', sales), 20); eq('MAXIFS', ev('MAXIFS(B1:B4,C1:C4,"a")', sales), 40); eq('MINIFS', ev('MINIFS(B1:B4,C1:C4,"b")', sales), 20);
eq('CORREL', ev('CORREL(A1:A3,B1:B3)', { A1: 1, A2: 2, A3: 3, B1: 2, B2: 4, B3: 6 }), 1);
// logic: lazy
eq('IF', ev('IF(1>2,"y","n")'), 'n'); eq('IF lazy (no #DIV/0!)', ev('IF(TRUE,1,1/0)'), 1); eq('IF no else', ev('IF(FALSE,1)'), false);
eq('IFERROR', ev('IFERROR(1/0,"oops")'), 'oops'); eq('IFERROR ok', ev('IFERROR(5,"oops")'), 5); eq('IFERROR on ref', ev('IFERROR(A1,0)', { A1: '=1/0' }), 0);
eq('IFNA', ev('IFNA(NA(),1)'), 1); err('IFNA other', ev('IFNA(1/0,1)'), '#DIV/0!');
eq('IFS', ev('IFS(1>2,"a",2>1,"b")'), 'b'); err('IFS none', ev('IFS(FALSE,1)'), '#N/A');
eq('AND/OR/NOT/XOR', [ev('AND(TRUE,1)'), ev('OR(FALSE,0)'), ev('NOT(0)'), ev('XOR(TRUE,TRUE,TRUE)')], [true, false, true, true]);
eq('SWITCH', ev('SWITCH(2,1,"one",2,"two","other")'), 'two'); eq('SWITCH default', ev('SWITCH(9,1,"one","other")'), 'other');
eq('CHOOSE', ev('CHOOSE(2,"a","b","c")'), 'b'); eq('IS*', [ev('ISBLANK(A1)'), ev('ISNUMBER(1)'), ev('ISTEXT("a")'), ev('ISERROR(1/0)'), ev('ISNA(NA())'), ev('ISEVEN(4)')], [true, true, true, true, true, true]);
// lookup
const tb = { A1: 'apple', B1: 1.5, C1: 'red', A2: 'banana', B2: 0.5, C2: 'yellow', A3: 'cherry', B3: 3, C3: 'red', E1: 0, F1: 'F', E2: 60, F2: 'D', E3: 70, F3: 'C', E4: 80, F4: 'B', E5: 90, F5: 'A' };
eq('VLOOKUP exact', ev('VLOOKUP("banana",A1:C3,3,FALSE)', tb), 'yellow'); err('VLOOKUP missing', ev('VLOOKUP("kiwi",A1:C3,2,FALSE)', tb), '#N/A');
eq('VLOOKUP approx grades', ev('VLOOKUP(85,E1:F5,2)', tb), 'B'); eq('VLOOKUP approx top', ev('VLOOKUP(100,E1:F5,2,TRUE)', tb), 'A');
eq('VLOOKUP wildcard', ev('VLOOKUP("ch*",A1:C3,2,FALSE)', tb), 3); eq('VLOOKUP no case', ev('VLOOKUP("APPLE",A1:B3,2,0)', tb), 1.5);
eq('HLOOKUP', ev('HLOOKUP("b",A1:C2,2,FALSE)', { A1: 'a', B1: 'b', C1: 'c', A2: 1, B2: 2, C2: 3 }), 2);
eq('MATCH exact', ev('MATCH("cherry",A1:A3,0)', tb), 3); eq('MATCH approx', ev('MATCH(75,E1:E5)', tb), 3);
eq('INDEX', ev('INDEX(A1:C3,2,3)', tb), 'yellow'); eq('INDEX/MATCH', ev('INDEX(B1:B3,MATCH("cherry",A1:A3,0))', tb), 3); eq('INDEX 1-row', ev('INDEX(A1:C1,2)', tb), 1.5);
eq('SUM(INDEX col)', ev('SUM(INDEX(A1:C3,0,2))', tb), 5);
eq('XLOOKUP', ev('XLOOKUP("cherry",A1:A3,C1:C3)', tb), 'red'); eq('XLOOKUP not found', ev('XLOOKUP("kiwi",A1:A3,C1:C3,"none")', tb), 'none');
eq('XLOOKUP last', ev('XLOOKUP("red",C1:C3,A1:A3,,0,-1)', tb), 'cherry'); eq('XLOOKUP next smaller', ev('XLOOKUP(65,E1:E5,F1:F5,,-1)', tb), 'D');
eq('OFFSET', ev('SUM(OFFSET(A1,1,1,2,1))', tb), 3.5); eq('INDIRECT', ev('INDIRECT("B"&3)', tb), 3); eq('ROW/COLUMN', [ev('ROW(C7)'), ev('COLUMN(C7)'), ev('ROWS(A1:B4)'), ev('COLUMNS(A1:B4)')], [7, 3, 4, 2]);
eq('ADDRESS', ev('ADDRESS(2,28)'), '$AB$2'); eq('array const', ev('SUM({1,2;3,4})'), 10);
// text
eq('LEFT/RIGHT/MID', [ev('LEFT("hello",2)'), ev('RIGHT("hello",3)'), ev('MID("hello",2,3)'), ev('LEFT("hi")')], ['he', 'llo', 'ell', 'h']);
eq('LEN/UPPER/LOWER/PROPER', [ev('LEN("abc")'), ev('UPPER("ab")'), ev('LOWER("AB")'), ev('PROPER("hello wORLD")')], [3, 'AB', 'ab', 'Hello World']);
eq('TRIM', ev('TRIM("  a   b ")'), 'a b'); eq('FIND', ev('FIND("l","hello")'), 3); err('FIND none', ev('FIND("z","hello")'), '#VALUE!'); eq('SEARCH', ev('SEARCH("L*O","hello")'), 3);
eq('SUBSTITUTE', ev('SUBSTITUTE("a-b-c","-","+")'), 'a+b+c'); eq('SUBSTITUTE nth', ev('SUBSTITUTE("a-b-c","-","+",2)'), 'a-b+c'); eq('REPLACE', ev('REPLACE("abcdef",2,3,"X")'), 'aXef');
eq('CONCAT range', ev('CONCAT(A1:A2,"!")', { A1: 'x', A2: 'y' }), 'xy!'); eq('TEXTJOIN', ev('TEXTJOIN(", ",TRUE,A1:A3)', { A1: 'x', A3: 'z' }), 'x, z');
eq('REPT', ev('REPT("ab",3)'), 'ababab'); eq('VALUE', ev('VALUE("1,234.5")'), 1234.5); eq('EXACT', ev('EXACT("a","A")'), false);
eq('TEXT number', ev('TEXT(1234.567,"#,##0.00")'), '1,234.57'); eq('TEXT pct', ev('TEXT(0.256,"0.0%")'), '25.6%'); eq('TEXT date', ev('TEXT(DATE(2026,11,1),"yyyy-mm-dd")'), '2026-11-01');
eq('TEXT long date', ev('TEXT(DATE(2026,11,1),"dddd, mmmm d, yyyy")'), 'Sunday, November 1, 2026'); eq('TEXT time', ev('TEXT(TIME(14,5,0),"h:mm AM/PM")'), '2:05 PM');
eq('number & text', ev('1/4&""'), '0.25'); eq('FIXED', ev('FIXED(1234.5,1)'), '1,234.5'); eq('DOLLAR', ev('DOLLAR(1234.5)'), '$1,234.50');
// dates
eq('DATE serial (Excel 46327)', ev('DATE(2026,11,1)'), 46327); eq('YEAR/MONTH/DAY', [ev('YEAR(46327)'), ev('MONTH(46327)'), ev('DAY(46327)')], [2026, 11, 1]);
eq('DATE month overflow', ev('DATE(2026,13,1)'), ev('DATE(2027,1,1)')); eq('WEEKDAY', ev('WEEKDAY(DATE(2026,11,1))'), 1); eq('WEEKDAY 2', ev('WEEKDAY(DATE(2026,11,1),2)'), 7);
eq('EDATE end of month', ev('EDATE(DATE(2026,1,31),1)'), ev('DATE(2026,2,28)')); eq('EOMONTH', ev('EOMONTH(DATE(2024,2,10),0)'), ev('DATE(2024,2,29)'));
eq('DATEDIF Y', ev('DATEDIF(DATE(2000,5,10),DATE(2026,5,9),"Y")'), 25); eq('DATEDIF M', ev('DATEDIF(DATE(2026,1,15),DATE(2026,3,14),"M")'), 1); eq('DATEDIF D', ev('DATEDIF(DATE(2026,1,1),DATE(2026,3,1),"D")'), 59);
eq('NETWORKDAYS', ev('NETWORKDAYS(DATE(2026,11,2),DATE(2026,11,13))'), 10); eq('WORKDAY', ev('WORKDAY(DATE(2026,11,6),1)'), ev('DATE(2026,11,9)'));
eq('date text in maths', ev('"2026-11-02"-DATE(2026,11,1)'), 1); eq('TIME/HOUR/MINUTE', [ev('HOUR(TIME(13,45,10))'), ev('MINUTE(TIME(13,45,10))'), ev('SECOND(TIME(13,45,10))')], [13, 45, 10]);
ok('TODAY', Math.abs(ev('TODAY()') - (Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4 - Date.UTC(1899, 11, 30)) / 864e5))) <= 1);
// finance (values from Excel)
eq('PMT', ev('ROUND(PMT(0.05/12,360,200000),2)'), -1073.64); eq('FV', ev('ROUND(FV(0.06/12,10,-200,-500,1),2)'), 2581.40);
eq('PV', ev('ROUND(PV(0.08/12,240,500),2)'), -59777.15); eq('NPER', ev('ROUND(NPER(0.01,-100,1000),4)'), 10.5886);
eq('NPV', ev('ROUND(NPV(0.1,-10000,3000,4200,6800),2)'), 1188.44); eq('IRR', ev('ROUND(IRR({-70000,12000,15000,18000,21000,26000}),4)'), 0.0866);
eq('RATE', ev('ROUND(RATE(48,-200,8000),6)'), 0.007701);
// formats
const F = SPE.fmtValue;
eq('fmt General', [F(0.1 + 0.2), F(1e20), F(1 / 3)], ['0.3', '1E+20', '0.333333333333'.slice(0, 13)]);
eq('fmt #,##0.00', F(1234567.891, '#,##0.00'), '1,234,567.89'); eq('fmt neg section', F(-5, '0.00;(0.00)'), '(5.00)'); eq('fmt currency', F(-1234.5, '$#,##0.00'), '-$1,234.50');
eq('fmt 0%', F(0.123, '0%'), '12%'); eq('fmt text @', F('x', '"Name: "@'), 'Name: x'); eq('fmt sci', F(12345, '0.00E+00'), '1.23E+04'); eq('fmt 0.0#', [F(1.5, '0.0#'), F(1.234, '0.0#')], ['1.5', '1.23']);
eq('fmt date m/d/yyyy', F(46327, 'm/d/yyyy'), '11/1/2026'); eq('fmt mmm', F(46327, 'd mmm yy'), '1 Nov 26'); eq('fmt h:mm', F(0.5 + 1 / 1440, 'h:mm'), '12:01');
eq('fmt error', F({ e: '#N/A' }), '#N/A'); eq('fmt bool', F(true), 'TRUE');
// copying formulas
eq('copy relative', SPE.copyFormula('=A1+$B$1+B$2+$C3', 2, 1), '=B3+$B$1+C$2+$C5'); eq('copy sheet ref', SPE.copyFormula("=Data!A1*'My S'!B2", 1, 0), "=Data!A2*'My S'!B3");
eq('copy off the sheet', SPE.copyFormula('=A1', -1, 0), '=#REF!'); eq('copy leaves functions and strings', SPE.copyFormula('=LOG10(A1)&"A1"', 1, 0), '=LOG10(A2)&"A1"'.replace('"A2"', '"A1"'));
// 1.6.5: a row put into Sheet2 above its row 1 moves both ends of Sheet2!A1:A9, not the first alone (a sum then left a row out),
// nothing in a text, and nothing in another workbook's sheet of the same name
{ const mv = f => SPE.shiftFormula(f, (r, c, ar, ac, sh) => (sh || 'Home').toUpperCase() == 'SHEET2' ? [r + 1, c] : [r, c]);
  eq('shift: both ends of a range on another sheet', mv('=SUM(Sheet2!A1:A9)+A1:A9'), '=SUM(Sheet2!A2:A10)+A1:A9'); eq('...in quotes, with $', mv("=SUM('Sheet2'!$A$1:$A$9,B1)"), "=SUM('Sheet2'!$A$2:$A$10,B1)");
  eq('...a text is left alone', mv('="Sheet2 is Sheet2!A1, ""see A1"""&Sheet2!A1'), '="Sheet2 is Sheet2!A1, ""see A1"""&Sheet2!A2'); eq('...copying too', SPE.copyFormula('="Room B2 "&B2', 1, 0), '="Room B2 "&B3');
  eq('...another workbook\'s sheet of that name', mv('=[1]Sheet2!A1+Sheet2!A1'), '=[1]Sheet2!A1+Sheet2!A2'); eq('...a name with quotes in it', SPE.shiftFormula("='It''s \"x\"'!A1:A2", (r, c, a, b, sh) => sh == 'It\'s "x"' ? [r + 1, c] : [r, c]), "='It''s \"x\"'!A2:A3"); }
// names
{ const b = book({ A1: 3, A2: 4, B1: '=SUM(Nums)*Rate' }); b.names = { NUMS: { ref: 'A1:A2', sheet: 'Sheet1' }, RATE: { ref: 'A1', sheet: 'Sheet1' } }; eq('named ranges', val(b, 'B1'), 21) }
// no eval/Function in the engine
ok('no eval or Function', !/\beval\s*\(|new Function|\bFunction\s*\(/.test(src));
eq('descriptions for every function', Object.keys(SPE.F).filter(k => !SPE.D[k]), []);
ok('at least 150 functions', Object.keys(SPE.F).length >= 150, Object.keys(SPE.F).length);
// speed: 100,000 rows, each with a formula
{
  const s = { name: 'Big', id: 1, cells: new Map() }, b = { sheets: [s], names: {} };
  for (let r = 0; r < 100000; r++) { s.cells.set(r * SPE.MAXC, { v: r % 97 }); s.cells.set(r * SPE.MAXC + 1, { f: r ? '=B' + r + '+A' + (r + 1) + '*2' : '=A1*2' }); s.cells.set(r * SPE.MAXC + 2, { f: '=IF(A' + (r + 1) + '>50,"hi","lo")' }) }
  s.cells.set(3, { f: '=SUM(A1:A100000)' }); s.cells.set(4, { f: '=VLOOKUP(96,A1:B100000,2,FALSE)' });
  const m0 = process.memoryUsage().heapUsed; let t = Date.now(); SPE.calc(b); const t1 = Date.now() - t;
  t = Date.now(); SPE.calc(b); const t2 = Date.now() - t; const mem = (process.memoryUsage().heapUsed - m0) / 1048576;
  console.log(`100k rows: first ${t1} ms (parse + calc), recalc ${t2} ms, ${mem.toFixed(0)} MB more`);
  ok('100k rows recalculated within 1 s', t2 < 1000, t2); const last = s.cells.get(99999 * SPE.MAXC + 1).val; ok('...deep chain right (no stack overflow)', typeof last == 'number' && last > 0, last);
  eq('...SUM', s.cells.get(3).val, Array.from({ length: 100000 }, (_, i) => i % 97).reduce((a, b) => a + b, 0));
}
// 1.6.5 (plan-1.6.5 Part 17, item 2): copying moves A:B and 1:3 as well; a list off the sheet is #REF! as a whole
eq('copy whole columns and rows', SPE.copyFormula('=SUM(B:B)+SUM($B:C)+SUM(2:$3)+Data!D:D', 1, 1), '=SUM(C:C)+SUM($B:D)+SUM(3:$3)+Data!E:E'); eq('copy a range off the sheet', SPE.copyFormula('=SUM(A1:A3)', -1, 0), '=SUM(#REF!)');
eq('copy leaves texts, names and functions', SPE.copyFormula('="A:A 1:3"&LOG10(A1:LOG10(2))&Tax_1', 1, 1), '="A:A 1:3"&LOG10(B2:LOG10(2))&Tax_1');
// ranges as one thing (o.rg), here: row 1 (the first) taken out
{ const cut = g => { const p = r => r == 0 ? null : r - 1; const a = g.r0 == 0 ? 0 : g.r0 - 1, b = g.r1 - 1; return b < a ? null : { ...g, r0: a, r1: b } }, mv = f => SPE.shiftFormula(f, (r, c) => r == 0 ? null : [r - 1, c], { rg: (g, s) => s ? g : g.r1 == SPE.MAXR - 1 && g.r0 == 0 ? g : cut(g) });
  eq('range shorter, not #REF!', mv('=SUM(A1:A9)+SUM($B$9:$B$1)+A1+A2+Data!A1:A9'), '=SUM(A1:A8)+SUM($B$8:$B$1)+#REF!+A1+Data!A1:A9'); eq('...gone with its only row', mv('=SUM(A1:C1)+SUM(1:1)+SUM(1:3)+SUM(A:A)'), '=SUM(#REF!)+SUM(#REF!)+SUM(1:2)+SUM(A:A)'); }
err('a sheet before #REF! is that error', ev('SUM(Sheet1!#REF!)+1'), '#REF!');
// totals of the rows in view: worked out again when only the rows in view change (recalc's third argument)
{ const b = book({ A1: 1, A2: 2, A3: 4, B1: '=SUBTOTAL(9,A1:A3)', B2: '=B1*10', B3: '=SUM(A1:A3)', C1: '=SUBTOTAL(109,A1:A3)', C2: '=SUBTOTAL(9,B1:B2,A1:A3)' }), s = b.sheets[0], v = () => ['B1', 'B2', 'B3', 'C1', 'C2'].map(a => { const p = SPE.parseA1(a); return s.cells.get(p.r * SPE.MAXC + p.c).val });
  SPE.recalc(b, null); eq('SUBTOTAL, nothing hidden; a total is not counted twice', v(), [7, 70, 7, 7, 77]); s._fh = { 1: 1 }; SPE.recalc(b, [], true); eq('...a row filtered out', v(), [5, 50, 7, 5, 5]); s.hid = { 0: 1 }; s.rh = { 2: 0 }; SPE.recalc(b, [], true); eq('...one hidden by hand and one of no height: 109 only', v().slice(0, 4), [5, 50, 7, 0]); }
// one value taken where many are given: never a number of the wrong row inside SUMPRODUCT
{ const b = book({ A1: 'x', A2: 'y', A3: 'x', B1: 1, B2: 2, B3: 4, D2: '=SUMPRODUCT((A1:A3="x")*B1:B3)', D3: '=SUMPRODUCT(CHOOSE(1,A1:A3)*1)', D1: '=SUMPRODUCT(N(B1:B3))' }); eq('SUMPRODUCT beside its list', val(b, 'D2'), 5); err('...text times 1', val(b, 'D3'), '#VALUE!'); err('...a function that takes one value', val(b, 'D1'), '#VALUE!') }
// ---- results that fill several cells (plan-1.6.5 Part 17, item 3): where they lie, what is in their way, what follows them ----
{ const at = a => { const p = SPE.parseA1(a); return p.r * SPE.MAXC + p.c }, K = k => SPE.a1(Math.floor(k / SPE.MAXC), k % SPE.MAXC);
  const view = s => Object.fromEntries([...s.cells].sort((a, b) => a[0] - b[0]).map(([k, x]) => { const v = x.f != null ? x.val : x.v; return [K(k), v && v.e || v] }));
  const make = o => { const b = book(o); SPE.recalc(b, null); return [b, b.sheets[0], (a, c) => { const p = SPE.parseA1(a); if (c) b.sheets[0].cells.set(at(a), c); else b.sheets[0].cells.delete(at(a)); b.sheets[0].fk = null; SPE.recalc(b, c && c.f != null ? null : [[b.sheets[0], p.r, p.c]]) }] };
  let [b, s, put] = make({ Z1: 3, A1: '=SEQUENCE(Z1)', B1: '=SUM(A1#)', B2: '=A4', B3: '=SUM(A:A)', B4: '=A1#*10', C1: '=ROWS(A1#)' });
  eq('spill: laid out, and what reads it before it was there', view(s), { A1: 1, B1: 6, C1: 3, Z1: 3, A2: 2, B2: null, A3: 3, B3: 6, B4: 10, B5: 20, B6: 30 });
  put('Z1', { v: 5 }); eq('...longer: all that reads it follows', view(s), { A1: 1, B1: 15, C1: 5, Z1: 5, A2: 2, B2: 4, A3: 3, B3: 15, A4: 4, B4: 10, A5: 5, B5: 20, B6: 30, B7: 40, B8: 50 });
  put('Z1', { v: 2 }); eq('...shorter: the cells are given back', view(s), { A1: 1, B1: 3, C1: 2, Z1: 2, A2: 2, B2: null, B3: 3, B4: 10, B5: 20 });
  put('A5', { v: 'x' }); put('Z1', { v: 5 }); eq('...something in the way: #SPILL!, and nothing is covered', view(s), { A1: '#SPILL!', B1: '#SPILL!', C1: '#SPILL!', Z1: 5, B2: null, B3: '#SPILL!', B4: '#SPILL!', A5: 'x' });
  eq('...what it says', [s.cells.get(0).sw.why, s.cells.get(0).sw.H], [{ k: 'cell', r: 4, c: 0 }, 5]); put('A5', null); eq('...taken away: it fills again', [view(s).A5, view(s).B1, view(s).B8], [5, 15, 50]);
  [b, s, put] = make({ A1: '=SEQUENCE(3)', D1: 'q' }); s.cells.set(at('A2'), { ...s.cells.get(at('A2')), st: { b: 1 } }); SPE.recalc(b, [[s, 1, 0]]); eq('...a filled cell\'s own look stays with it', [s.cells.get(at('A2')).v, s.cells.get(at('A2')).st], [2, { b: 1 }]);
  put('A1', { v: 9 }); eq('...the formula replaced: the look stays, the values go', [...s.cells].map(([k, x]) => [K(k), x.v, !!x.st, !!x.sp]), [['A1', 9, false, false], ['D1', 'q', false, false], ['A2', null, true, false]]);
  eq('two results that meet: the first keeps its place', view(make({ A1: '=SEQUENCE(3)', C1: '=SEQUENCE(1,3)', D1: null, A2: '=SEQUENCE(1,2)' })[1]).A1, '#SPILL!'); eq('...', view(make({ A1: '=SEQUENCE(3,3)', B5: '=SEQUENCE(2)', C2: null })[1]).C3, 9);
  [b, s, put] = make({ A1: '=SEQUENCE(1,Y1)', C3: '=SEQUENCE(1,1)', C1: null, Y1: 2, B2: '=TRANSPOSE(SEQUENCE(Y2))', Y2: 1, B4: '=SEQUENCE(Y2,1)' }); eq('...one that grows into another is the one that has no room', (put('Y2', { v: 3 }), [view(s).B2, view(s).C2, view(s).D2, view(s).B4, view(s).B6]), [1, 2, 3, 1, 3]);
  eq('#SPILL! at the edge of the sheet', [ev('SUM(ZZ1#)', { ZZ1: '=SEQUENCE(1,2)' }), ev('A99999#', { A99999: '=SEQUENCE(3)' }), ev('B2#', { B2: '=A:A*2' })].map(v => v.e), ['#SPILL!', '#SPILL!', '#SPILL!']); eq('a whole column in row 1 fills the used rows', view(make({ A1: 1, A2: 2, B1: '=A:A*2' })[1]), { A1: 1, B1: 2, A2: 2, B2: 4 });
  { const s2 = book({ A1: '=SEQUENCE(3)' }); s2.sheets[0].merges = [{ r0: 1, r1: 1, c0: 0, c1: 1 }]; SPE.recalc(s2, null); eq('...merged cells', [view(s2.sheets[0]).A1, s2.sheets[0].cells.get(0).sw.why.k], ['#SPILL!', 'merge']) }
  // what depends on where its own result lies
  eq('a result that depends on the cells it fills is circular', [make({ A1: '=SEQUENCE(COUNT(A2:A9)+2)' }), make({ A1: '=SEQUENCE(B1)', B1: '=COUNT(A:A)+1' })].map(x => view(x[1]).A1), ['#CIRCULAR!', '#CIRCULAR!']);
  eq('...two that wait for each other: an end, and one of them says so', Object.values(view(make({ A1: '=SEQUENCE(COUNT(C1:C9)+1)', C1: '=SEQUENCE(COUNT(A1:A9)+1)' })[1])).includes('#CIRCULAR!'), true);
  [b, s, put] = make({ A1: '=SEQUENCE(Z1)', Z1: 3 }); put('A1', { f: '=SUM(A2:A9)+COUNT(B1:B3)' }); eq('...a formula put over one that filled the cells it reads is not', view(s), { A1: 0, Z1: 3 });
  { const o = {}; for (let i = 0; i < 30; i++) o[SPE.a1(0, i * 2)] = i < 29 ? `=SEQUENCE(COUNT(${SPE.a1(0, i * 2 + 2)}:${SPE.a1(99, i * 2 + 2)})+1)` : '=SEQUENCE(2)'; const v = view(make(o)[1]); eq('a chain of 30 results, each as long as the next one says, worked out from the wrong end', [v.A1, v.A31, v.A32], [1, 31, undefined]) }
  // array formulas from a file: always as many cells as they were entered in
  { const ar = { h: 3, w: 2, dy: 0 }, m = book({ A1: 1, A2: 2, B9: '=SUM(D1:E3)' }), t = m.sheets[0]; t.cells.set(at('D1'), { f: '=A1:A2*10', ar }); for (const a of ['E1', 'D2', 'E2', 'D3', 'E3']) t.cells.set(at(a), { v: 77, of: ar }); SPE.recalc(m, null); eq('an array formula entered with Ctrl+Shift+Enter: repeated across, #N/A past its end', ['D1', 'E1', 'D2', 'E2', 'D3', 'E3', 'B9'].map(a => view(t)[a]), [10, 10, 20, 20, '#N/A', '#N/A', '#N/A']);
    t.cells.set(at('A2'), { v: 5 }); SPE.recalc(m, [[t, 1, 0]]); eq('...and follows', view(t).E2, 50) }
  // @, and formulas from before
  { const nm = { TOTAL: { ref: '$A$1:$A$9' } }, sg = f => SPE.single(f, nm);
    eq('a formula from before: @ where it took one value of a list, and nowhere else', ['=A1:A3*2', '=SUM(A1:A3*2)', '=SUM(A1:A3)', '=SUMPRODUCT((A1:A3="x")*B1:B3)', '=IF(A1:A3>1,B1:B3,"")', '=VLOOKUP(A:A,D1:E9,2,0)', '=INDEX(A1:B9,0,2)', '=INDEX(A1:A9,3)', '=TOTAL*2', '=SUM(TOTAL)', '=SUM(IF(A1>1,B1:B3))', '=ROW(A1:A3)', "='My S'!A1:A3&\"A1:A3\"", '=SUM(A1*{1,2})', '=FILTER(A1:A3,B1:B3>1)', '=OFFSET(A1,1,0)+1', '=1+', '=A1:A3'].map(sg),
      ['=@A1:A3*2', '=SUM(@A1:A3*2)', '=SUM(A1:A3)', '=SUMPRODUCT((A1:A3="x")*B1:B3)', '=IF(@A1:A3>1,@B1:B3,"")', '=VLOOKUP(@A:A,D1:E9,2,0)', '=@INDEX(A1:B9,0,2)', '=INDEX(A1:A9,3)', '=@TOTAL*2', '=SUM(TOTAL)', '=SUM(IF(A1>1,B1:B3))', '=@ROW(A1:A3)', "=@'My S'!A1:A3&\"A1:A3\"", '=SUM(A1*{1,2})', '=FILTER(A1:A3,B1:B3>1)', '=@OFFSET(A1,1,0)+1', '=1+', '=@A1:A3']);
    const c = { A1: 10, A2: 20, A3: 30, B1: '=@A1:A3', B2: '=@A1:A3+1', B3: '=SUM(@A1:A3,1)', B4: '=@A1:A3', C1: '=@A2' }; eq('...which gives the value of its own row', ['B1', 'B2', 'B3', 'B4', 'C1'].map(a => { const v = val(book(c), a); return v && v.e || v }), [10, 21, 31, '#VALUE!', 20]);
    for (const f of ['@A1:A3*2', 'SUM(@A1#,B1#)', '@INDEX(A1:A3,0)', '@(A1:A3*2)', "'a b'!C1#", '"@ A1#"&@TOTAL']) eq('to a file and back: ' + f, SPE.fromFile(SPE.toFile(f, true)), f); eq('...in a file', [SPE.toFile('SUM(@A1#,"@")', true), SPE.toFile('@A1:A3*2', false)], ['SUM(SINGLE(ANCHORARRAY(A1)),"@")', 'A1:A3*2']) }
  eq('which formulas work through lists', ['=A1:A3*2', '=SUM(A1:A3*2)', '=SUM(A1:A3)', '=SORT(A1:A3)', '=@A1:A3', '=SUMPRODUCT((A1:A3>1)*1)', '=A1', '=XLOOKUP(1,A1:A3,B1:B3)'].map(f => SPE.isMany({ f })), [true, true, false, true, false, false, false, false]);
  eq('A1# moves when copied', SPE.copyFormula('=SUM(A1#)+$B$2#', 1, 1), '=SUM(B2#)+$B$2#'); }
// speed and size of results
{ const s = { name: 'S', id: 1, cells: new Map() }, b = { sheets: [s], names: {} }; for (let r = 0; r < 50000; r++) { s.cells.set(r * SPE.MAXC, { v: r * 7919 % 50000 }); s.cells.set(r * SPE.MAXC + 1, { v: 'k' + r % 500 }) }
  s.cells.set(3, { f: '=SORT(A1:B50000,1,-1)' }); s.cells.set(6, { f: '=UNIQUE(B1:B50000)' }); s.cells.set(8, { f: '=FILTER(A1:B50000,A1:A50000>25000)' }); s.cells.set(11, { f: '=SUM(D1#)+ROWS(G1#)+ROWS(I1#)' }); let t = Date.now(); SPE.recalc(b, null); const t1 = Date.now() - t; s.cells.get(0).v = 60000; t = Date.now(); SPE.recalc(b, [[s, 0, 0]]); const t2 = Date.now() - t;
  console.log(`50,000 rows sorted, made unique and filtered: first ${t1} ms, after a change ${t2} ms`); ok('large results within 3 s', t1 < 3000 && t2 < 3000, [t1, t2]); eq('...right', [s.cells.get(3).val, s.cells.get(11).val], [60000, 50000 * 49999 / 2 + 60000 + 500 + 25000]) }
// hostile formulas: an answer or an error within a second each, never a window that hangs
{ const big = {}; for (let i = 1; i <= 20000; i++) { big['A' + i] = i % 7; big['B' + i] = 'k' + i } big.C1 = 'a'.repeat(32000); big.ZZ99999 = 1;
  const b = book(big); let worst = 0, name = '';
  for (const f of ['SUMPRODUCT(1/COUNTIF(B1:B20000,B1:B20000))', 'SUMPRODUCT(A1:A20000*TRANSPOSE(A1:A20000))', 'SUMPRODUCT((A:ZZ=1)*1)', 'SUMPRODUCT(ROW(1:99999)*COLUMN(A:ZZ))', 'COUNTIF(C1,"*a*a*a*a*a*a*a*a*a*a*b")', 'SEARCH("*a*a*a*a*a*a*a*a*a*b",C1)', 'MATCH("*a*a*a*a*a*a*b",C1:C1,0)', 'WORKDAY(1,1E+15)', 'WORKDAY(46000,-1E+300)', 'WORKDAY.INTL(1,2900000,"1111110")', 'NETWORKDAYS(0,2958465)', 'NETWORKDAYS.INTL(1,1E+300)', 'FACT(1E+300)', 'YEARFRAC(0,2958465,1)', 'AGGREGATE(14,6,1/(A1:ZZ99999=2),1)', 'LOOKUP(2,1/(A:A<>""),A:A)', 'SUBTOTAL(9,A:ZZ,A:ZZ,1:99999)',
    'SUMPRODUCT(' + 'ABS('.repeat(400) + 'A1:A20000' + ')'.repeat(401), '('.repeat(20000) + '1' + ')'.repeat(20000), 'SUBSTITUTE(REPT("a",32767),"a",REPT("b",9),1E+9)', 'SUMPRODUCT(LARGE(A1:A20000,ROW(1:20000)))', 'SEQUENCE(1E+9,1E+9)', 'SEQUENCE(100000,702)', 'RANDARRAY(99999,700)', 'A1:A20000*TRANSPOSE(A1:A20000)', 'SORT(A:ZZ,SEQUENCE(1,700),-1)', 'UNIQUE(A1:ZZ99999)', 'FILTER(A:ZZ,A:A=1)', 'COUNTIF(B1:B20000,B1:B20000&"*")', 'SORTBY(A:A,B:B,1,A:A,-1)', 'TRANSPOSE(A:ZZ)', 'IF(A1:A20000>TRANSPOSE(A1:A20000),1,0)', 'XLOOKUP(B1:B20000&"x",B1:B20000,A1:A20000,"-")', '@'.repeat(5000) + 'A1', 'A1' + '#'.repeat(5000), 'SEQUENCE('.repeat(300) + '2' + ')'.repeat(300), 'A1:ZZ99999&"x"']) { const t = Date.now(); let v; try { v = SPE.evalIn(b, 0, f) } catch (e) { ok('hostile: ' + f.slice(0, 60), false, String(e)); continue } const d = Date.now() - t; if (d > worst) { worst = d; name = f.slice(0, 60) } ok('hostile: ' + f.slice(0, 60), v !== undefined && d < 4000, d); if (process.env.SLOW) console.log(d, 'ms', f.slice(0, 60), JSON.stringify(v).slice(0,40)) }
  /* in a cell of the sheet, not only asked for: results in each other's way, and ones that never settle */
  { const o = { A1: 1 }; for (let i = 0; i < 300; i++) o[SPE.a1(2, i * 2)] = `=SEQUENCE(COUNT(${SPE.a1(2, (i * 2 + 2) % 600)}:${SPE.a1(400, (i * 2 + 2) % 600)})+${i % 3})`; for (let i = 0; i < 200; i++) o[SPE.a1(500 + i, i)] = '=SEQUENCE(400,400)'; o.B1 = '=RANDARRAY(1,1,1,9,TRUE)'; o.D1 = '=SEQUENCE(B1)*SUM(D2:D9)'; const h = book(o), t = Date.now(); SPE.recalc(h, null); SPE.recalc(h, [[h.sheets[0], 0, 0]]); const d = Date.now() - t; ok('hostile: 500 results that hang on one another or lie across each other', d < 8000, d); if (process.env.SLOW) console.log(d, 'ms, 500 results') }
  console.log(`hostile formulas: the slowest ${worst} ms (${name})`); }
// LET, LAMBDA and those with them (1.6.5, Part 17 item 4): what each gives is spreng_ref_t.js's; here names of the workbook, limits, files, what a change reaches
{ const N = { FIB: 'LAMBDA(N,IF(N<2,N,FIB(N-1)+FIB(N-2)))', UPTO: 'LAMBDA(N,IF(N<1,0,N+UPTO(N-1)))', EVER: 'LAMBDA(N,EVER(N+1))', BOTH: 'LAMBDA(N,IFERROR(BOTH(N+1)+BOTH(N+2),BOTH(N+3)))', TAX: '0.2', GROSS: 'LAMBDA(X,X*(1+TAX))', HEAVY: 'LAMBDA(N,IF(N<=0,0,IFERROR(SUM(1,IF(TRUE,ROUND(ABS(LET(Q,1,MAX(0,HEAVY(N-1)))),0))),0)))' };
  const nb = cells => { const b = book(cells); for (const [n, ref] of Object.entries(N)) b.names[n] = { ref, sheet: 'Sheet1', raw: 1 }; return b }, nv = (f, c) => SPE.evalIn(nb(c || {}), 0, f);
  eq('a LAMBDA kept under a name', [nv('GROSS(100)'), nv('FIB(15)'), nv('UPTO(390)')], [120, 610, 76245]); eq('...given to MAP by its name', SPE.evalIn(nb({ A1: 10, A2: 20 }), 0, 'MAP(A1:A2,GROSS)', true), [[12], [24]]);
  eq('one that never ends', ['EVER(1)', 'UPTO(5000)', 'FIB(60)', 'BOTH(1)'].map(f => nv(f).e), Array(4).fill('#NUM!')); eq('one no function has', [nv('NONE(1)').e, nv('TAX(1)').e], ['#NAME?', '#VALUE!']);
  const why = f => { try { SPE.parse(f); return '' } catch (e) { return e.why || '-' } };
  ok('a formula that cannot be read says why', /X1 is a cell/.test(why('LET(X1,5,X1)')) && /TAX24 is a cell in Excel/.test(why('LET(TAX24,1,TAX24)')) && /given twice/.test(why('LET(X,1,X,2,X)')) && /given twice/.test(why('LAMBDA(X,X,X)')) && /ends with what it works out/.test(why('LET(X,1)')) && /no point/.test(why('LAMBDA(A.B,1)')), ['LET(X1,5,X1)', 'LET(X,1)'].map(why)); eq('...a good one does not', why('LET(X,1,LAMBDA(A,[B],A+B)(X))'), '');
  eq('Excel’s marks for the names', ['LET(X,A1,F,LAMBDA(A,[B],A+X),F(X)+@X)', 'MAP(A1:A3,SUM)', 'LET(A,"a, a",A&"a")', 'LET(SUM,SUM(A1:A2),SUM(SUM,1))'].map(f => SPE.toFile(f, true)), ['LET(_xlpm.X,A1,_xlpm.F,LAMBDA(_xlpm.A,_xlop.B,_xlpm.A+_xlpm.X),_xlpm.F(_xlpm.X)+SINGLE(_xlpm.X))', 'MAP(A1:A3,_xleta.SUM)', 'LET(_xlpm.A,"a, a",_xlpm.A&"a")', 'LET(_xlpm.SUM,SUM(A1:A2),SUM(_xlpm.SUM,1))']);
  eq('the names in a formula being typed', [SPE.localsIn('=LET(TAX,1,F,LAMBDA(A,[B],'), SPE.localsIn('=LET(TAX,1,"x'), SPE.localsIn('=SUM(TAX,1')], [['B', 'A', 'F', 'TAX'], ['TAX'], []]);
  eq('works through a list?', ['LET(X,A1:A3,X*2)', 'LET(X,A1:A3,SUM(X))', 'LET(X,A1,X*2)', 'BYROW(A1:B2,SUM)', 'GROSS(1)'].map(f => SPE.isMany({ f: '=' + f }, nb({}).names)), [true, false, false, true, true]);
  eq('a name in LET is no cell when formulas are copied and rows put in', [SPE.copyFormula('=LET(ab,A1,größe,B2,ab*größe)', 1, 0), SPE.copyFormula('=LET(ÖA,A1,ÖA*2)', 1, 1)], ['=LET(ab,A2,größe,B3,ab*größe)', '=LET(ÖA,B2,ÖA*2)']);
  const b = nb({ A1: 1, A2: 2, A3: 3, B1: '=LET(X,A1:A3,SUM(MAP(X,LAMBDA(V,V*10))))', C1: '=SCAN(0,A1:A3,LAMBDA(A,X,A+X))', D1: '=SUM(C1#)' }), s = b.sheets[0]; SPE.recalc(b, null); const at = a => { const p = SPE.parseA1(a); return s.cells.get(p.r * SPE.MAXC + p.c) }; at('A2').v = 5; SPE.recalc(b, [[s, 1, 0]]); eq('a change reaches them', [at('B1').val, at('C3').v, at('D1').val], [90, 9, 16]);
  eq('no limit is met by ordinary lists', [nv('SUM(MAP(SEQUENCE(100000),LAMBDA(X,X*2+1)))'), nv('REDUCE(0,SEQUENCE(200000),LAMBDA(A,B,A+B))'), nv('LET(A,SEQUENCE(5000),SUM(MAP(A,LAMBDA(I,INDEX(A,I)))))'), nv('SUM(MAP(SEQUENCE(9999),LAMBDA(I,SUM(A:A))))', { A1: 1, A99999: 2 })], [10000200000, 20000100000, 12502500, 29997]);
  let worst = 0, name = ''; for (const f of ['FIB(60)', 'BOTH(1)', 'EVER(1)', 'HEAVY(399)', 'REDUCE("a",SEQUENCE(100),LAMBDA(A,B,A&A))', 'LET(A,REPT("a",30000),B,SUBSTITUTE(A,"a",A),LEN(B))', 'REDUCE("",SEQUENCE(99999),LAMBDA(A,B,CONCAT(A,A,"xy")))', 'LET(A,SEQUENCE(500000),SUM(MAP(SEQUENCE(100000),LAMBDA(I,SUM(A)))))', 'MAP(SEQUENCE(100000),LAMBDA(I,WORKDAY(1,1000000)))', 'MAP(SEQUENCE(100000),LAMBDA(I,LEN(UPPER(REPT("a",32767)))))', 'MAP(SEQUENCE(1000),LAMBDA(I,SEARCH(REPT("a",16000)&"b",REPT("a",32000))))', 'MAP(SEQUENCE(99999),LAMBDA(I,COUNTIF(A1:A3,REPT("*a",16000))))',
    'REDUCE(SEQUENCE(1000,500),SEQUENCE(100000),LAMBDA(A,B,A+1))', 'MAP(SEQUENCE(100000),LAMBDA(I,MEDIAN(SEQUENCE(1000))))', 'MAKEARRAY(100000,700,LAMBDA(R,C,R*C))', 'MAKEARRAY(1E+300,1,LAMBDA(R,C,R))', 'MAP(SEQUENCE(1000),LAMBDA(I,REDUCE(0,SEQUENCE(1000),LAMBDA(A,B,A+SIN(B)))))', 'MAP(A:ZZ,LAMBDA(X,X))', 'REDUCE(LAMBDA(X,X),SEQUENCE(5000),LAMBDA(F,I,LAMBDA(X,F(X)+1)))(0)', 'LET(Y,LAMBDA(F,F(F)),Y(Y))', 'LET(A,1,'.repeat(900) + 'A' + ')'.repeat(900), 'LAMBDA(X,'.repeat(900) + 'X' + ')'.repeat(900), 'LAMBDA(X,X)' + '(1)'.repeat(5000), 'MAP(SEQUENCE(99999),LAMBDA(I,SUBTOTAL(9,A1:A99999)))', 'MAP(SEQUENCE(200),LAMBDA(I,SUM(FORMULATEXT(A1:D99999))))']) {
    const t = Date.now(); let v; try { v = nv(f, { A1: 1, D99999: 2 }) } catch (e) { ok('hostile: ' + f.slice(0, 60), false, String(e)); continue } const d = Date.now() - t; if (d > worst) { worst = d; name = f.slice(0, 60) } ok('hostile: ' + f.slice(0, 60), v !== undefined && d < 5000, d); if (process.env.SLOW) console.log(d, 'ms', f.slice(0, 60), JSON.stringify(v).slice(0, 40)) }
  console.log(`hostile LET and LAMBDA: the slowest ${worst} ms (${name})`) }
// trends, statistics, distributions and tests (1.6.5, Part 17 item 6): what each gives is spreng_ref_t.js's; here limits, what a change reaches, @
{ const o = { B1: 1, ZZ99999: 1 }; for (let i = 1; i <= 20000; i++) { o['C' + i] = i * 1.5; o['D' + i] = (i * 7919) % 1000 } const b = book(o); let worst = 0, name = '';
  for (const f of ['LINEST(D1:D20000,C1:C20000,TRUE,TRUE)', 'LINEST(D1:D20000,C1:C20000^SEQUENCE(1,200))', 'LINEST(D1:D9000,C1:C9000^SEQUENCE(1,30))', 'LINEST(D1:D700,HSTACK(C1:C700,RANDARRAY(700,500)))', 'LINEST(A:A,B:B)', 'SLOPE(D:D,C:C)', 'SLOPE(A:ZZ,A:ZZ)', 'TREND(D1:D20000,C1:C20000,C:C)', 'TREND(D1:D20000,C1:C20000,C1:C20000*2)', 'GROWTH(D1:D20000+1,,SEQUENCE(99999))', 'FREQUENCY(D1:D20000,D1:D20000)', 'FREQUENCY(A:ZZ,A:ZZ)', 'MODE.MULT(D1:D20000)', 'PERCENTRANK(D1:D20000,D1:D20000)', 'TRIMMEAN(D1:D20000,C1:C20000/99999)', 'T.TEST(A:ZZ,A:ZZ,2,3)',
    'POISSON.DIST(1E9,1E9,TRUE)', 'POISSON.DIST(1E300,1E300,TRUE)', 'POISSON.DIST(1E8,1E8,TRUE)', 'BINOM.DIST(5E14,1E15,0.5,TRUE)', 'BINOM.DIST(1E300,1E301,0.1,TRUE)', 'T.INV(1E-300,1)', 'T.INV.2T(1E-308,1E300)', 'T.INV.2T(1E-5,1E15)', 'T.DIST(1E300,1E300,TRUE)', 'NORM.S.INV(5E-324)', 'NORM.INV(C1:C20000/30001,0,1)', 'T.INV(C1:C20000/30001,D1:D20000+1)', 'POISSON.DIST(C1:C20000*1E3,3E7,TRUE)', 'MAP(SEQUENCE(99999),LAMBDA(I,T.INV(0.3,I)))', 'MAP(SEQUENCE(9999),LAMBDA(I,SLOPE(D1:D20000,C1:C20000)))', 'MAP(SEQUENCE(9999),LAMBDA(I,POISSON.DIST(9E7,9E7,TRUE)))', 'BYROW(D1:D20000,LAMBDA(R,INDEX(LINEST(D1:D9000,C1:C9000^{1,2,3}),1)))', 'CHISQ.TEST(D1:D20000,C1:C20000)']) {
    const t = Date.now(); let v; try { v = SPE.evalIn(b, 0, f) } catch (e) { ok('hostile: ' + f.slice(0, 60), false, String(e)); continue } const d = Date.now() - t; if (d > worst) { worst = d; name = f.slice(0, 60) } ok('hostile: ' + f.slice(0, 60), v !== undefined && !(typeof v == 'number' && !isFinite(v)) && d < 5000, d); if (process.env.SLOW) console.log(d, 'ms', f.slice(0, 60), JSON.stringify(v).slice(0, 40)) }
  console.log(`hostile trends and chances: the slowest ${worst} ms (${name})`);
  eq('what Excel always had is one value in a file from before', ['=LINEST(A1:A3,B1:B3)', '=INDEX(LINEST(A1:A3,B1:B3),1)', '=SUM(FREQUENCY(A1:A3,B1:B3))', '=TREND(A1:A3,B1:B3)*2', '=NORM.S.DIST(A1:A3,TRUE)'].map(f => SPE.single(f, {})), ['=@LINEST(A1:A3,B1:B3)', '=INDEX(LINEST(A1:A3,B1:B3),1)', '=SUM(FREQUENCY(A1:A3,B1:B3))', '=@TREND(A1:A3,B1:B3)*2', '=NORM.S.DIST(@A1:A3,TRUE)']);
  const e = book({ A1: 1, A2: 2, A3: 3, B1: 2, B2: 4, B3: 6, D1: '=LINEST(B1:B3,A1:A3)', D3: '=TREND(B1:B3,A1:A3,{4;5})', F1: '=SUM(D3#)' }), s = e.sheets[0], at = a => { const p = SPE.parseA1(a), x = s.cells.get(p.r * SPE.MAXC + p.c); return x ? x.f ? x.val : x.v : null }; SPE.recalc(e, null); const w1 = ['D1', 'E1', 'D3', 'D4', 'F1'].map(at); s.cells.set(2 * SPE.MAXC + 1, { v: 9 }); SPE.recalc(e, [[s, 2, 1]]); eq('a change reaches them', [w1, ['D1', 'E1', 'D3', 'D4', 'F1'].map(a => +at(a).toFixed(9))], [[2, 0, 8, 10, 18], [3.5, -2, 12, 15.5, 27.5]]) }
// money (1.6.5, Part 17 item 7): what each gives is spreng_ref_t.js's; here limits, a loan that ends at nothing, what a change reaches
{ const o = { A1: -5000, C1: -1e7, D1: 30000 }; for (let i = 2; i <= 20000; i++) { o['C' + i] = ((i - 1) * 7919) % 1000; o['D' + i] = 29999 + i } const b = book(o); let worst = 0, name = '';
  for (const f of ['IRR(C1:C20000)', 'IRR(C1:C20000,C1:C20000)', 'IRR(C1:C20000*(-1)^SEQUENCE(20000))', 'IRR(A:ZZ)', 'XIRR(C1:C20000,D1:D20000)', 'XIRR(C:C,D:D)', 'XIRR(A:ZZ,A:ZZ)', 'XIRR(C1:C20000,D1:D20000,D1:D20000)', 'XNPV(C1:C20000/2000,C1:C20000,D1:D20000)', 'MIRR(C1:C20000,D1:D20000/1E6,0.1)', 'RATE(1E300,-1,1)', 'RATE(1E-300,-1,1)', 'RATE(D1:D20000,-1,1000)', 'RATE(360,-1E300,1E300)', 'RATE(5,1E-300,-1E300)', 'CUMIPMT(0.1,1E300,1E300,1,1E299,0)', 'CUMIPMT(0.1,1E15,100,1,1E14,1)', 'IPMT(1E-300,1E15,1E16,5)', 'IPMT(1E300,2,3,5)', 'PMT(1E-320,5,100)', 'VDB(1E9,0,1E300,0,1E6,0.5)', 'VDB(1E9,0,1E300,0,1E300)', 'VDB(1E9,1,1E6,0,1E6,1E-9)', 'MAP(SEQUENCE(99999),LAMBDA(I,VDB(1E9,1,1E5,0,1E5,1E-9)))', 'VDB(1E9,1,D1:D20000,0,30000,0.001)', 'DDB(100,1,1E300,1E299)', 'DB(100,1,1E300,1E299)', 'SYD(1,2,1E300,1E299)', 'EFFECT(1E300,1E300)', 'EFFECT(0.05,1E300)', 'NOMINAL(1E300,1E300)', 'DOLLARDE(1E300,1E300)', 'DOLLARDE(1.5,1E308)', 'MAP(SEQUENCE(99999),LAMBDA(I,IRR(C1:C20000)))', 'MAP(SEQUENCE(9999),LAMBDA(I,RATE(I,-1,I*9)))', 'MAP(SEQUENCE(9999),LAMBDA(I,XIRR(C1:C9000,D1:D9000)))', 'NPER(1E-300,1,1E300)', 'IRR({-1,1E300,-1E300,1E300})', 'XIRR({-1;1E-300},{0;2958465})']) {
    const t = Date.now(); let v; try { v = SPE.evalIn(b, 0, f) } catch (e) { ok('hostile: ' + f.slice(0, 60), false, String(e)); continue } const d = Date.now() - t; if (d > worst) { worst = d; name = f.slice(0, 60) } ok('hostile: ' + f.slice(0, 60), v !== undefined && !(typeof v == 'number' && !isFinite(v)) && d < 5000, d); if (process.env.SLOW) console.log(d, 'ms', f.slice(0, 60), JSON.stringify(v).slice(0, 40)) }
  console.log(`hostile money: the slowest ${worst} ms (${name})`);
  const e = book({ A1: 0.06, A2: 360, A3: 200000, B1: '=PMT(A1/12,A2,A3)', B2: '=SUM(PPMT(A1/12,SEQUENCE(A2),A2,A3))+A3', B3: '=SUM(IPMT(A1/12,SEQUENCE(A2),A2,A3))-CUMIPMT(A1/12,A2,A3,1,A2,0)', B4: '=XNPV(XIRR(D1:D3,E1:E3),D1:D3,E1:E3)', D1: -900, D2: 400, D3: 700, E1: 46000, E2: 46100, E3: 46900 }), s = e.sheets[0], at = a => { const p = SPE.parseA1(a), x = s.cells.get(p.r * SPE.MAXC + p.c); return +x.val.toFixed(5) + 0 }; SPE.recalc(e, null); const all = () => ['B1', 'B2', 'B3', 'B4'].map(at), w1 = all(); s.cells.set(0, { v: 0.03 }); SPE.recalc(e, [[s, 0, 0]]); eq('a loan is paid off to nothing, before a change and after it', [w1, all()], [[-1199.10105, 0, 0, 0], [-843.20807, 0, 0, 0]]) }
// more of maths, matrices, units and number systems (1.6.5, Part 17 item 8, first half): what each gives is spreng_ref_t.js's; here limits, and what a change reaches
{ const o = {}; for (let r = 1; r <= 300; r++) for (let c = 0; c < 300; c++) o[SPE.a1(r - 1, c)] = ((r * 7919 + c * 104729) % 997) / 7 + (r == c + 1 ? 900 : 0); for (let i = 301; i <= 20000; i++) o['A' + i] = i % 50; const b = book(o); let worst = 0, name = '';
  for (const f of ['MDETERM(A1:KN300)', 'MINVERSE(A1:KN300)', 'MMULT(A1:KN300,A1:KN300)', 'MMULT(A1:A20000,TRANSPOSE(A1:A20000))', 'MMULT(A:A,1:1)', 'MDETERM(A:ZZ)', 'MINVERSE(A1:ZZ702)', 'MUNIT(1E300)', 'MUNIT(707)', 'MDETERM(MUNIT(464))', 'MINVERSE(MUNIT(464)*1E300)', 'MAP(SEQUENCE(9999),LAMBDA(I,MDETERM(A1:KN300)))', 'MAP(SEQUENCE(99999),LAMBDA(I,SUM(MUNIT(700))))', 'COMBIN(1E300,5E299)', 'COMBIN(1E15,1E15-1)', 'COMBINA(1E300,1E300)', 'PERMUT(1E300,1E300)', 'PERMUTATIONA(1E300,1E300)', 'MULTINOMIAL(A1:A20000)', 'MULTINOMIAL(A:ZZ)', 'MULTINOMIAL(1E300,1E300)', 'MAP(SEQUENCE(99999),LAMBDA(I,COMBIN(1029,514)))', 'MAP(SEQUENCE(99999),LAMBDA(I,MULTINOMIAL(500,500)))', 'FACTDOUBLE(1E300)', 'SERIESSUM(1.0001,1,1,A1:A20000)', 'SERIESSUM(0.5,1E300,1E300,A:ZZ)', 'SUMXMY2(A:ZZ,A:ZZ)', 'SUMX2PY2(A1:A20000,A1:A20000)', 'MAP(SEQUENCE(99999),LAMBDA(I,SUMX2MY2(A1:A20000,A1:A20000)))', 'CEILING(1E308,1E-300)', 'FLOOR.MATH(-1E308,1E308,1)', 'CEILING(1E-300,1E300)',
    'BASE(9007199254740991,2,255)', 'BASE(1E300,36)', 'DECIMAL(REPT("Z",255),36)', 'DECIMAL(REPT("9",32767),10)', 'DEC2HEX(1E300)', 'HEX2DEC(REPT("F",32767))', 'BITLSHIFT(1,1E300)', 'BITRSHIFT(281474976710655,-53)', 'ROMAN(1E300)', 'ARABIC(REPT("M",32767))', 'ERF(-1E300,1E300)', 'ERFC(1E-300)', 'ENCODEURL(REPT("%",32767))', 'ENCODEURL(LEFT("😀",1))', 'MAP(SEQUENCE(99999),LAMBDA(I,LEN(ENCODEURL(REPT("%",9000)))))', 'CONVERT(1E300,"Ym","ym")', 'CONVERT(1E-300,"ym^3","Yly3")', 'CONVERT(1,REPT("k",32767),"m")', 'CONVERT(1,"__proto__","m")', 'CONVERT(1,"hasOwnPropertym","m")', 'CONVERT(A1:A20000,"mi","km")', 'SEC(1E300)', 'SINH(-1E300)', 'MAP(SEQUENCE(99999),LAMBDA(I,ERF(I/9999)))']) {
    const t = Date.now(); let v; try { v = SPE.evalIn(b, 0, f) } catch (e) { ok('hostile: ' + f.slice(0, 60), false, String(e)); continue } const d = Date.now() - t; if (d > worst) { worst = d; name = f.slice(0, 60) } ok('hostile: ' + f.slice(0, 60), v !== undefined && !(typeof v == 'number' && !isFinite(v)) && d < 5000, d); if (process.env.SLOW) console.log(d, 'ms', f.slice(0, 60), JSON.stringify(v).slice(0, 40)) }
  console.log(`hostile maths and units: the slowest ${worst} ms (${name})`);
  eq('a matrix of 300 by 300 times its inverse', SPE.evalIn(b, 0, 'ROUND(SUM(ABS(MMULT(A1:KN300,MINVERSE(A1:KN300))-MUNIT(300))),6)'), 0);
  eq('what Excel always had is one value in a file from before', ['=MMULT(A1:B2,C1:D2)', '=INDEX(MINVERSE(A1:B2),1,2)', '=SUM(MMULT(A1:B2,C1:D2))', '=MDETERM(A1:B2)', '=COMBIN(A1:A3,2)', '=SERIESSUM(A1,1,2,B1:B3)', '=SUMXMY2(A1:A3,B1:B3)'].map(f => SPE.single(f, {})), ['=@MMULT(A1:B2,C1:D2)', '=INDEX(MINVERSE(A1:B2),1,2)', '=SUM(MMULT(A1:B2,C1:D2))', '=MDETERM(A1:B2)', '=COMBIN(@A1:A3,2)', '=SERIESSUM(A1,1,2,B1:B3)', '=SUMXMY2(A1:A3,B1:B3)']);
  const e = book({ A1: 2, B1: 0, A2: 0, B2: 4, D1: '=MINVERSE(A1:B2)', G1: '=SUM(D1#)', H1: '=CONVERT(A1,"km","m")' }), s = e.sheets[0], at = a => { const p = SPE.parseA1(a), x = s.cells.get(p.r * SPE.MAXC + p.c); return x ? x.f ? x.val : x.v : null }; SPE.recalc(e, null); const all = () => ['D1', 'E2', 'G1', 'H1'].map(at), w1 = all(); s.cells.set(0, { v: 5 }); SPE.recalc(e, [[s, 0, 0]]); const w2 = all(); s.cells.set(0, { v: 0 }); SPE.recalc(e, [[s, 0, 0]]); eq('a change reaches an inverse, and one that is gone gives its cells back', [w1, w2, all()], [[.5, .25, .75, 2000], [.2, .25, .45, 5000], [SPE.E.num, null, SPE.E.num, 0]]) }
// lists taken apart and put together (1.6.5, Part 17 item 5): what each gives is spreng_ref_t.js's; here limits, what a change reaches, files
{ const o = { A1: 'a,b;c', B1: 1, B2: 2, B3: 3, C1: ('a,'.repeat(16000)), C2: (';'.repeat(16000) + 'a,'.repeat(8000)), ZZ99999: 1 }; for (let i = 1; i <= 20000; i++) o['D' + i] = 'k' + i + '-' + i; const b = book(o); let worst = 0, name = '';
  for (const f of ['TEXTSPLIT(C1,",")', 'TEXTSPLIT(C2,",",";")', 'SUM(LEN(TEXTSPLIT(C1,",",,TRUE)))', 'TEXTSPLIT(C1,D1:D20000)', 'TEXTSPLIT(C1,UNICHAR(ROW(100:999)))', 'TEXTBEFORE(D1:D20000,"-")', 'TEXTAFTER(C1,",",-15999)', 'TEXTBEFORE(D1:D20000,D1:D900)', 'TEXTBEFORE(REPT("a",32767),REPT("a",16000)&"b")', 'VSTACK(A:ZZ,A:ZZ)', 'HSTACK(A:ZZ,1:99999)', 'VSTACK(A:A,B:B,C:C)', 'TOCOL(A:ZZ)', 'TOCOL(A:ZZ,1)', 'TOROW(D1:D20000)', 'WRAPROWS(SEQUENCE(100000),1)', 'WRAPCOLS(D1:D20000,3)', 'WRAPROWS(A1:B1,1E+300)', 'EXPAND(A1,100000,702)', 'EXPAND(A1,1E+300)', 'CHOOSECOLS(D1:D20000,SEQUENCE(20000)^0)', 'CHOOSEROWS(A:ZZ,SEQUENCE(9999))', 'TAKE(A:ZZ,1E+300)', 'DROP(A:ZZ,1)&""', 'REDUCE("",SEQUENCE(5000),LAMBDA(A,X,VSTACK(A,X)))', 'REDUCE(1,SEQUENCE(60),LAMBDA(A,X,VSTACK(A,A)))', 'MAP(SEQUENCE(99999),LAMBDA(I,TEXTBEFORE(C1,"b")))', 'MAP(D1:D20000,LAMBDA(X,COLUMNS(TEXTSPLIT(C1,","))))', 'BYROW(D1:D20000,LAMBDA(R,SUM(TAKE(A:ZZ,-9))))', 'VSTACK('.repeat(300) + '1' + ')'.repeat(300)]) {
    const t = Date.now(); let v; try { v = SPE.evalIn(b, 0, f) } catch (e) { ok('hostile: ' + f.slice(0, 60), false, String(e)); continue } const d = Date.now() - t; if (d > worst) { worst = d; name = f.slice(0, 60) } ok('hostile: ' + f.slice(0, 60), v !== undefined && d < 5000, d); if (process.env.SLOW) console.log(d, 'ms', f.slice(0, 60), JSON.stringify(v).slice(0, 40)) }
  console.log(`hostile lists put together: the slowest ${worst} ms (${name})`);
  eq('works through a list?', ['TEXTBEFORE(A1,"-")', 'TEXTBEFORE(A1,{"-",","})', 'TEXTBEFORE(A1:A3,"-")', 'TAKE(A1:A9,2)', 'SUM(TAKE(A1:A9,2))', 'VSTACK(A1,A2)', 'TEXTSPLIT(A1,",")'].map(f => SPE.isMany({ f: '=' + f })), [false, false, true, true, true, true, true]);
  eq('a formula from before: only what took one value of a list gets @', ['=VSTACK(A1:A3,B1:B3)', '=TEXTBEFORE(A1:A3,"-")'].map(f => SPE.single(f, {})), ['=VSTACK(A1:A3,B1:B3)', '=TEXTBEFORE(@A1:A3,"-")']);
  const e = book({ A1: 'a,b;c', B1: 1, B2: 2, D1: '=TEXTSPLIT(A1,",",";",,,"")', G1: '=VSTACK(B1:B2,COUNTA(D1#))' }), s = e.sheets[0], at = a => { const p = SPE.parseA1(a), x = s.cells.get(p.r * SPE.MAXC + p.c); return x ? x.f ? x.val : x.v : null }; SPE.recalc(e, null); const w1 = ['D1', 'E1', 'D2', 'E2', 'G3'].map(at); s.cells.set(0, { v: 'p;q;r' }); SPE.recalc(e, [[s, 0, 0]]); eq('a change reaches them, and cells no longer filled are given back', [w1, ['D1', 'E1', 'D2', 'D3', 'G3'].map(at)], [['a', 'b', 'c', '', 4], ['p', null, 'q', 'r', 3]]) }
// a column where each row reads the one below it (a balance with the newest on top): as long as it likes; #VALUE! from about 1,000 rows on until 1.6.5
{ const up = (n, last) => { const s = { name: 'S', id: 1, cells: new Map() }; for (let i = 0; i < n; i++) s.cells.set(i * SPE.MAXC, i < n - 1 ? { f: `=A${i + 2}+1` } : last); return [{ sheets: [s], names: {} }, s] };
  for (const n of [700, 1500, 2000, 4321, 100000]) { const [b, s] = up(n, { v: 1 }), t = Date.now(); SPE.recalc(b, null); const all = [...s.cells.values()].every((c, i) => (c.f ? c.val : c.v) === n - i); ok(`each row reads the one below: ${n} rows`, all && Date.now() - t < 5000, [s.cells.get(0).val, Date.now() - t]); if (n == 4321) { s.cells.get((n - 1) * SPE.MAXC).v = 11; SPE.recalc(b, [[s, n - 1, 0]]); eq('...and follow a change', s.cells.get(0).val, n + 10) } }
  for (const n of [3, 700, 5000, 20000]) { const [b, s] = up(n, { f: '=A1+1' }), t = Date.now(); SPE.recalc(b, null); ok(`a ring of ${n} is circular`, [...s.cells.values()].every(c => c.val && c.val.e == '#CIRCULAR!') && Date.now() - t < 3000, Date.now() - t) }
  const [b, s] = up(3000, { v: 1 }); s.cells.set(1, { f: '=DOWN(390)' }); b.names.DOWN = { ref: 'LAMBDA(N,IF(N<1,A1,LET(Z,N,DOWN(N-1)+1)))', sheet: 'S', raw: 1 }; const m = new Map([...s.cells].sort((x, y) => (y[0] == 1) - (x[0] == 1))); s.cells = m; SPE.recalc(b, null); eq('a deep LAMBDA that reads such a column', [s.cells.get(1).val, s.cells.get(0).val], [3390, 3000]) }
// speed: 50,000 formulas of the kinds touched
{ const s = { name: 'Big', id: 1, cells: new Map() }, b = { sheets: [s], names: {} }; for (let r = 0; r < 50000; r++) { s.cells.set(r * SPE.MAXC, { v: r % 97 }); s.cells.set(r * SPE.MAXC + 1, { f: `=IF(A${r + 1}>50,A${r + 1}*2-1,-A${r + 1}%)+MATCH(3,A1:A9,0)` }) }
  SPE.calc(b); const ts = [1, 2, 3, 4, 5].map(() => { const t = performance.now(); SPE.calc(b); return performance.now() - t }).sort((a, b) => a - b); console.log(`50,000 formulas again: ${ts[2].toFixed(0)} ms`); }
// recalculating only what a change reaches
{
  const b = book({ A1: 1, A2: 2, B1: '=A1*2', B2: '=SUM(A1:A2)', C1: '=B1+1', D1: '=RAND()', E1: '=A2*5' }); SPE.recalc(b, null);
  const cell = a => { const p = SPE.parseA1(a); return b.sheets[0].cells.get(p.r * SPE.MAXC + p.c) };
  const d0 = cell('D1').val, e0g = cell('E1')._g; cell('A1').v = 10; SPE.recalc(b, [[b.sheets[0], 0, 0]]);
  eq('recalc: dependents', [cell('B1').val, cell('B2').val, cell('C1').val], [20, 12, 21]); ok('recalc: volatile again', cell('D1').val !== d0);
  eq('recalc: others kept', cell('E1').val, 10);
  const s = { name: 'Big', id: 9, cells: new Map() }, bb = { sheets: [s], names: {} };
  for (let r = 0; r < 100000; r++) { s.cells.set(r * SPE.MAXC, { v: r % 97 }); s.cells.set(r * SPE.MAXC + 1, { f: '=A' + (r + 1) + '*2' }) }
  s.cells.set(2, { f: '=SUM(B1:B100000)' }); SPE.recalc(bb, null); s.cells.get(500 * SPE.MAXC).v = 1000; let t = Date.now(); SPE.recalc(bb, [[s, 500, 0]]); t = Date.now() - t;
  console.log(`one change in 100k rows: ${t} ms`); ok('one change in 100k rows: within 100 ms', t < 100, t); eq('...the total follows', s.cells.get(2).val, (Array.from({ length: 100000 }, (_, i) => i % 97).reduce((a, b) => a + b, 0) - 500 % 97 + 1000) * 2);
}
console.log(`${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
