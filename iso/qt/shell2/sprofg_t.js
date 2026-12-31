// 1.6.5 (docs/plan-1.6.5.md Part 17, item 9): SpreadsheetPro's functions shown where people look: every one in a group (desktop/spfn65.js), with its help under its own name, found by plain
// words; in the desktop page: Insert › Function…, the hints while typing, Notey. What Blitzen is given: blzlook164_t.js.
// node sprofg_t.js [CHROME]    (build iso/www/index.html first)
const {chromium} = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), SHOT = process.env.SHOTS, rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0; const bad = []; const ok = (n, c, d) => { if (c) { pass++; console.log('PASS ' + n) } else { bad.push(n); console.log('FAIL ' + n + (d !== undefined ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) } };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), {got, want});
// ---- 1. the list ----
const E = {}; vm.createContext(E); vm.runInContext(rd('desktop/spreng45.js') + rd('desktop/spfn65.js') + ';this.SPE=SPE;this.G=SP_GROUPS;this.OLD=SPFN_OLD;this.find=spfnFind;this.group=spfnGroup;this.say=spfnSay;this.SAY=SPFN_SAY', E);
const F = Object.keys(E.SPE.F), all = Object.values(E.G).flat();
eq(`1. each of the ${F.length} functions is in a group`, F.filter(n => !E.group(n)), []);
eq('...every name in a group, and in the words people say, is a function', [...all, ...E.SAY.flatMap(x => x[1])].filter(n => !E.SPE.F[n]), []);
eq('...no group has a name twice', Object.keys(E.G).filter(g => new Set(E.G[g]).size != E.G[g].length), []);
eq('...each has its help under its own name, with what it does after the brackets', F.filter(n => !E.SPE.D[n].startsWith(n + '(') || !/\): \S/.test(E.SPE.D[n])).map(n => E.SPE.D[n]), []);
// ---- 2. found by plain words: what is wanted among the first three ----
const WANT = [['monthly loan payment', 'PMT'], ['how do I add up a column', 'SUM'], ['count the rows where the name is Ann', 'COUNTIFS'], ['find a price in another table', 'XLOOKUP'], ['how many days are between two dates', 'DAYS'], ['join first and last name', 'TEXTJOIN'],
  ['turn miles into kilometres', 'CONVERT'], ['average', 'AVERAGE'], ['remove duplicates from a list', 'UNIQUE'], ['hide the #DIV/0! error', 'IFERROR'], ['what does VLOOKUP do', 'VLOOKUP'], ['how old is someone from their birthday', 'DATEDIF'], ['working days until the deadline', 'NETWORKDAYS'],
  ['round a price to cents', 'ROUND'], ['split a full name into two cells', 'TEXTSPLIT'], ['interest on a mortgage', 'IPMT'], ['sum if two conditions are met', 'SUMIFS'], ['largest number in a list', 'MAX'], ['yearly return of my savings', 'XIRR'], ['what is IF for', 'IF'], ['find', 'FIND'],
  ['random number between 1 and 6', 'RANDBETWEEN'], ['sort a list by date', 'SORT'], ['matrix inverse', 'MINVERSE'], ['roman numerals', 'ROMAN'], ['standard deviation', 'STDEV'], ['capital letters', 'UPPER'], ['last day of the month', 'EOMONTH'], ['running total', 'SCAN'], ['forecast next month', 'FORECAST.LINEAR'], ['NORMDIST', 'NORMDIST']];
eq(`2. ${WANT.length} questions in plain words: the function wanted among the first three`, WANT.filter(([q, n]) => !E.find(q, 3).includes(n)).map(([q]) => [q, E.find(q, 4)]), []);
eq('...nothing for words that fit nothing, no words, and marks', [E.find('zzz qqq', 3), E.find('', 3), E.find(null, 3), E.find('<>()[]*+?\\', 3)], [[], [], [], []]);
{ const t = Date.now(); E.find('(((a+)+)+ loan '.repeat(20000), 6); E.find('a'.repeat(300000), 6); E.find('#'.repeat(300000), 6); const ms = Date.now() - t; ok(`...300,000 characters answered in ${ms} ms (under 1,000)`, ms < 1000) }
{ const w = [...WANT.map(x => x[0]), 'zzz', 'sum '.repeat(500), 'database list conditions records'].map(q => E.say(q).split(/\s+/).length); ok(`...what Blitzen is given: at most ${Math.max(...w)} words (200 a piece)`, Math.max(...w) <= 200, w) }
// ---- 3. the program for Native: before it takes over it gives these results ----
{ const m = /NATIVE_APPS\[\] = \{([^}]*)\}/.exec(rd('iso/sys/rudolf-native.c')), on = !!m && /"sheet(s|pro)?"/.test(m[1]); ok('3. Native opens the page\'s SpreadsheetPro, until its own program passes the worked-out list (iso/qt/native/sheetpro_ref_t.sh)', !!m && (!on || fs.existsSync(path.join(ROOT, 'iso/qt/native/sheetpro_ref_t.sh'))), m && m[1]) }
const srv = http.createServer((q, s) => { const f = path.join(WWW, path.normalize(q.url == '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); fs.createReadStream(f).pipe(s) });
(async () => {
  await new Promise(r => srv.listen(8654, '127.0.0.1', r));
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1280, height: 760}}); const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.goto('http://127.0.0.1:8654/'); await p.waitForFunction(() => typeof sheetApp == 'function' && typeof launch == 'function', null, {timeout: 30000});
  await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); wins.slice().forEach(w => w.close()); USER = USER || ACCTS[0]; USER.r = 'admin'; sheetApp() });
  await p.waitForFunction(() => wins.at(-1) && wins.at(-1).sp, null, {timeout: 20000});
  await p.evaluate(() => { window.W = wins.at(-1); const x = W.el.querySelector('.mx'); x && x.click(); window.SP1 = W.sp; SP1.select('B2') });
  await p.waitForFunction(() => W.el.querySelector('.sp-sc').getBoundingClientRect().width > innerWidth - 20, null, {timeout: 10000});
  const q = f => p.evaluate(f), key = async t => { await q(() => W.el.querySelector('.sp-sc').focus()); await p.keyboard.type(t) }, esc = async () => { await p.keyboard.press('Escape'); await q(() => SP1.select('B2')) };
  const hint = () => q(() => { const h = W.el.querySelector('.sp-hint'); if (h.style.display == 'none') return null; const on = h.querySelector('.sp-hi.on'); return {n: [...h.querySelectorAll('.sp-hi')].map(e => e.dataset.n), on: on && on.dataset.n, foot: (h.querySelector('.sp-hk') || {}).textContent || '', text: h.textContent} });
  // ---- 4. the hints while typing ----
  await key('=c'); let h = await hint(); const C = F.filter(n => n[0] == 'C').length;
  ok(`4. "=c": eight at a time of ${C}, with the chosen one's group`, h && h.n.length == 8 && h.on == h.n[0] && h.foot.includes(`1 of ${C}`) && h.foot.includes(E.group(h.on)), h);
  for (let i = 0; i < 12; i++) await p.keyboard.press('ArrowDown'); h = await hint(); if (SHOT) await p.screenshot({path: path.join(SHOT, 'sprofg-hint.png')});
  ok('...twelve down: the thirteenth, in view', h && h.n.length == 8 && h.n.includes(h.on) && h.foot.includes(`13 of ${C}`), h);
  await p.keyboard.press('Tab'); eq('...Tab puts it in', await q(() => W.el.querySelector('.sp-ed').value), '=' + h.on + '('); await esc();
  await key('=c'); for (let i = 0; i < 2; i++) await p.keyboard.press('ArrowUp'); h = await hint(); ok('...up from the first: the last ones, the older names', h && h.foot.includes(`${C - 1} of ${C}`) && h.n.includes(h.on) && h.foot.includes(E.OLD), h); await esc();
  const seen = []; for (const t of ['=log1', '=log10', '=atan2', '=days36', '=days360', '=sumx2']) { await key(t); h = await hint(); seen.push(h && h.n[0]); await esc() } eq('...names that look like a cell while typed (LOG10, ATAN2, DAYS360)', seen, ['LOG10', 'LOG10', 'ATAN2', 'DAYS360', 'DAYS360', 'SUMX2MY2']);
  await key('=b2'); eq('...none for a cell', await hint(), null); await esc();
  await key('=sumif('); h = await hint(); ok('...inside its brackets: what each is for', h && /SUMIF\(range, criteria, sum_range\): adds up/.test(h.text), h); await esc();
  await key('=concatenate('); h = await hint(); ok('...an older name under that name', h && h.text.startsWith('CONCATENATE('), h); await esc();
  await key('=norm'); h = await hint(); ok('...today\'s names before the older ones', h && h.n[0] == 'NORM.DIST' && h.n.indexOf('NORMDIST') > h.n.indexOf('NORM.S.INV'), h); await esc();
  // ---- 5. Insert › Function… ----
  await q(() => { SP1.funcDlg(); window.D = [...document.querySelectorAll('.wp-dlg')].at(-1); window.L = () => [...D.querySelectorAll('.l option')].map(o => o.textContent); window.find = t => { const s = D.querySelector('.s'); s.value = t; s.dispatchEvent(new Event('input', {bubbles: true})); return L() } });
  const byG = await q(() => { const g = D.querySelector('.g'), o = {}; for (const x of g.options) { g.value = x.value; g.dispatchEvent(new Event('change')); o[x.value] = L() } g.selectedIndex = 0; g.dispatchEvent(new Event('change')); return o });
  eq('5. the groups, each with its functions, and all', [Object.keys(byG).slice(0, -1), Object.keys(E.G).filter(g => JSON.stringify(byG[g]) != JSON.stringify([...E.G[g]].sort())), byG['*'].length], [Object.keys(E.G), [], F.length]);
  let r = await q(() => [find('monthly loan payment')[0], D.querySelector('.dd').textContent]); ok('...searched for in plain words: the best first, with its help and group', r[0] == 'PMT' && /PMT\(rate.*Finance$/.test(r[1]), r); if (SHOT) await p.screenshot({path: path.join(SHOT, 'sprofg-dlg.png')});
  r = await q(() => [find('LOOK'), find('smallest').length, find('zzzz'), D.querySelector('.dd').textContent, find('<img src=x onerror=alert(1)>').length, D.querySelectorAll('img').length, find('').length]);
  ok('...a part of a name; nothing found says so; marks are words; emptied, the group again', ['XLOOKUP', 'VLOOKUP', 'HLOOKUP', 'LOOKUP'].every(n => r[0].includes(n)) && r[1] > 2 && !r[2].length && /No function fits/.test(r[3]) && !r[5] && r[6] == E.G.Maths.length, r);
  await q(() => { find('monthly loan payment'); D.querySelector('.l').dispatchEvent(new MouseEvent('dblclick', {bubbles: true})) }); eq('...a double click puts it in the cell', await q(() => W.el.querySelector('.sp-ed').value), '=PMT('); await esc();
  // ---- 6. Notey ----
  const notey = t => p.evaluate(async t => { let i = null; for (let k = 0; k < 5 && !i; k++) { W.notey.ask(); await new Promise(r => setTimeout(r, 150)); i = W.el.querySelector('.wn-q') } /* (his greeting may take the place of the box) */ if (!i) return ['no question box: ' + W.el.querySelector('.wn-bub').textContent];
    i.value = t; i.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter'})); return [...W.el.querySelectorAll('.wn-res .wn-fi')].map(e => e.textContent) }, t);
  r = await notey('how old is someone from a birthday?'); ok('6. Notey, asked in plain words, names the function', r.some(t => t.startsWith('DATEDIF:') && t.includes('Use it')), r);
  r = await notey('which functions are there?'); ok('...and says which groups there are', r.some(t => t.includes(`has all ${F.length} by group`) && t.includes('Trends') && t.includes('Finance')), r);
  eq('no error in the page', errors, []);
  await b.close(); srv.close(); console.log(`${pass}/${pass + bad.length} passed`); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1) });
