// 1.6.4 (docs/plan-1.6.4.md, track A2 item 17 and "Track NF"): the native File Explorer (rudolf-files) against the page's in Chromium, Chromium
// mode being the baseline. The same stand-in rudolfd for both (same_rd.py with DIR/filesrd: fixtures/files_rd.py, which answers home/tree and
// idbm/* as rudolfd does), the same account, whose files are on the disk and whose C:\ is in its home:
//   look     each view's window body compared (pxdiff.py, a pixel one pixel away matching, text anti-aliasing aside), under 2 % (FX_LIMIT):
//            light, dark, two accents, two scales
//   behave   the same folder in the same order for every order and direction, the same choice for the same clicks and keys, the sidebar, back,
//            forward, up, the orders kept where the page keeps them; nothing on the disk changed
//   big      a folder of 5,000 and of 20,000 files, a home of 238,334: how long, how much memory, only the folders opened asked for
//   odd      names made to break the drawing, a path or a request
//   refuse   a folder that is gone, one it cannot open, the account's folder locked, an answer cut short, a C:\ not in the home
//   memory   at idle with a folder open against the page's window (Chromium's renderer for it as an app window)
// Step 1: nothing opens rudolf-files yet.      node files164_t.js RUDOLF-FILES DIR OUT PORT DISPLAY [CASES]     (run by files164_t.sh)
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const [BIN, D, OUT, PORT, DSP, ONLY] = process.argv.slice(2), TOP = path.join(__dirname, '../../..');
const LIMIT = +(process.env.FX_LIMIT || 2), TOL = 32, BASE = 'http://127.0.0.1:' + PORT, ST = require('./same_state.js');
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw, H = path.join(D, 'dh', ST.ACCT), NOW = '2026-11-14T09:41:00Z';
const wait = ms => new Promise(r => setTimeout(r, ms)), only = k => !ONLY || ONLY.split(',').includes(k);
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true});
const env0 = () => { const e = Object.assign({}, process.env, {DISPLAY: DSP, RUI_BASE: BASE, LC_ALL: 'C.UTF-8', NO_AT_BRIDGE: '1', TZ: 'UTC'}); for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY']) delete e[k]; return e };
const sh = c => cp.execSync(c, {env: env0()}).toString(), xdo = a => sh('xdotool ' + a);
const calls = () => { try { return fs.readFileSync(path.join(D, 'calls'), 'utf8') } catch (e) { return '' } };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 15000)) { if (await f()) return true; await wait(60) } return false }
// ---- the account's folder on the disk
const VIRT = {Five: {files: 5000}, Twenty: {files: 20000}, Huge: {files: 238334, per: 500}};
const spec = (o, big) => fs.writeFileSync(path.join(D, 'filesrd'), JSON.stringify(Object.assign({discs: [], disks: [{name: 'sdb', model: 'USB Stick', removable: true, bytes: 16e9, partitions: [{name: 'sdb1', fs: 'vfat', label: 'STICK', bytes: 16e9}]}]}, big ? {virtual: VIRT} : {}, o || {})));
const ODD = ['<b>bold<img src=x> &amp; "q" \'s\'.txt', 'a'.repeat(200) + '.pdf', 'new\nline\tand\x07bell.txt', '\u202egnp.exe', '👨‍👩‍👧 family.jpg', 'e\u0301te\u0301.md', 'ALLCAPS.HTML', 'allcaps.html', 'C:\\USERS\\x.txt', '%s%n%x.txt', '日本語のファイル.txt', 'name with  two  spaces.txt', '.hidden', 'tab|pipe.csv', 'no ext', 'trailing.', '..dots', '&path=..%2f..%2fetc.txt'];
function disk() {
  fs.rmSync(path.join(D, 'dh'), {recursive: true, force: true}); fs.rmSync(path.join(D, 'idbm'), {recursive: true, force: true});
  const w = (f, b) => { fs.mkdirSync(path.dirname(path.join(H, f)), {recursive: true}); fs.writeFileSync(path.join(H, f), b) }, m = d => fs.mkdirSync(path.join(H, d), {recursive: true});
  for (const d of ['Desktop', 'Documents/Letters', 'Documents/Empty', 'Downloads', 'Music', 'Pictures/Holiday', 'Videos', 'Games', 'Drive C/PROGRAMS/TOOLS', '.config', 'Odd/' + 'x'.repeat(150) + ' folder', 'Shut.locked']) m(d);
  w('Documents/Notes.txt', 'hello\n'); w('Documents/budget.csv', 'a,b\n'); w('Documents/film.mp4', Buffer.alloc(2e6)); w('Documents/picture.png', Buffer.concat([Buffer.from([0x89, 80, 78, 71, 0]), Buffer.alloc(4995, 7)])); w('Documents/page.html', '<p>\n'); w('Documents/readme', 'x');
  w('Documents/archive.zip', Buffer.alloc(40000)); w('Documents/Letters/a.txt', 'k'); w('Documents/Letters/b.txt', 'k'); w('top.txt', 'hi\n'); w('Project/src/main.c', 'x'); w('Project/package.json', '{}\n'); w('Drive C/README.TXT', '1\n'); w('Drive C/.rudolf-cfold', '');
  w('Downloads/first.txt', '1'); w('Downloads/second.zip', '22'); for (const n of ODD) fs.writeFileSync(path.join(H, 'Odd', n), 'x'); fs.writeFileSync(Buffer.concat([Buffer.from(path.join(H, 'Odd') + '/bad'), Buffer.from([0xff, 0xfe]), Buffer.from('utf8.txt')]), 'x');
  fs.writeFileSync(path.join(D, 'diskhome'), '1'); spec();
}
const treeSum = () => sh(`cd '${H}' && find . -printf '%p %y %s %T@\\0' | sort -z | sha256sum`).split(' ')[0];
const FAV = ['C:\\USERS\\ANN\\DOCUMENTS\\Letters', 'C:\\USERS\\ANN\\DOCUMENTS\\Notes.txt', 'C:\\USERS\\ANN\\GONE'];
function state(set, more, acct) {
  ST.state(D, Object.assign({restore: false, darkui: true, dm: 'light', accent: '#2563eb'}, set), Object.assign({['bd95fav:' + ST.ACCT]: FAV, ['bd95xsort:' + ST.ACCT]: {}}, more || {}));
  const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1}, acct || {}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f + '.x', JSON.stringify(l)); fs.renameSync(f + '.x', f);
}
const lsv = k => { const v = JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data[k + ':' + ST.ACCT]; return v == null ? null : JSON.parse(v) };
// ---- the page's File Explorer (Chromium mode)
let BR; const errs = [];
/* (small: a browser that says it keeps nothing. The page's status line, a grid of three columns, puts "5000 item(s) · Storage: 152.0 KB of 10.0 GB
   used" on two lines, and its rows end 14 px higher; the native one has no such figure to show) */
async function signin(size, small) {
  const ctx = await BR.newContext({viewport: size || {width: 1280, height: 800}, deviceScaleFactor: 1, timezoneId: 'UTC'}); await ctx.clock.install({time: new Date(NOW)});
  await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort()); if (small) await ctx.addInitScript(() => { navigator.storage.estimate = () => Promise.resolve({usage: 0, quota: 0}) });
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + '/');
  await p.waitForFunction(() => typeof userLogin == 'function' && document.getElementById('login') && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await p.clock.runFor(1500); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter');
  await p.waitForFunction(() => typeof USER != 'undefined' && USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await tick(p, 14);
  await p.evaluate(() => { const W = window.XW = explorer(); W.el.style.left = '20px'; W.el.style.top = '5px' }); await tick(p, 4); return {ctx, p};
}
async function tick(p, n) { for (let i = 0; i < n; i++) { await p.clock.runFor(500); await wait(60) } }
const parts = w => w.split('\\').filter(Boolean);
async function pgGo(p, w) { await p.evaluate(a => XW.openPath(a), parts(w)); await tick(p, 3) }
const pgView = (p, v) => p.evaluate(v => { const s = XW.body.querySelector('.vw'); s.value = v; s.dispatchEvent(new Event('change')) }, v);
const pgRows = p => p.evaluate(() => [...XW.body.querySelectorAll('.xc tbody tr')].map(r => (r.classList.contains('s') ? '* ' : '') + [...r.cells].map(c => c.textContent.replace(/\s+/g, ' ')).join('|')));
async function pgShot(p, name) {
  await tick(p, 4); await p.evaluate(() => document.querySelectorAll('.ntoast,#ntoasts>*').forEach(e => e.remove())); await p.mouse.move(1279, 799); await wait(250);
  const b = await p.evaluate(() => { const r = XW.body.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round) }), f = path.join(OUT, name + '.page.png'); await p.screenshot({path: f}); return {f, b};
}
// ---- the native one
let NP = null; const SF = path.join(D, 'fxstate'), nst = () => { try { return fs.readFileSync(SF, 'utf8') } catch (e) { return '' } };
const line = k => (nst().split('\n').find(x => x.startsWith(k + ' ')) || '').slice(k.length + 1), lines = k => nst().split('\n').filter(x => x.startsWith(k + ' ')).map(x => x.slice(k.length + 1));
const hits = k => lines('hit').filter(x => x.startsWith(k + ' ')).map(x => { const a = x.split(' '); return {i: +a[1], r: a.slice(2, 6).map(Number), off: a[6] == '1', n: a.slice(7).join(' ')} }), hit = (k, n) => hits(k).find(h => typeof n == 'number' ? h.i == n : h.n == n);
function start(w) { try { fs.unlinkSync(SF) } catch (e) {} const q = NP = cp.spawn(BIN, w ? [w] : [], {env: Object.assign(env0(), {RUDOLF_FILES_STATE: SF}), stdio: ['ignore', 'pipe', 'pipe']}); q.log = ''; q.stdout.on('data', d => q.log += d); q.stderr.on('data', d => q.log += d) }
async function stop() { if (NP) { const q = NP; NP = null; q.kill(); await until(() => q.exitCode != null || q.signalCode != null, 3000) } }
const settled = w => until(() => line('busy') == '0' && (!w || line('path') == w), 20000);
async function open(w) { await stop(); xdo('mousemove 1279 799'); start(w); const g = await settled(w); await wait(700); return g }
const click = async (h, a) => { a = a || {}; xdo(`mousemove ${Math.round(h.r[0] + h.r[2] / 2)} ${Math.round(h.r[1] + h.r[3] / 2)}`); await wait(60); xdo(`${a.mod ? 'keydown ' + a.mod + ' ' : ''}click ${a.n ? '--repeat ' + a.n + ' --delay 60 ' : ''}${a.b || 1}${a.mod ? ' keyup ' + a.mod : ''}`); await wait(260) };
const key = async k => { xdo('key ' + k); await wait(260) };
async function shot(name) { xdo('mousemove 1279 799'); await wait(300); const f = path.join(OUT, name + '.native.png'); sh(`import -window root '${f}'`); return {f, b: line('rect body').split(' ').map(Number)} }
const LOOK = [];
function same(name, a, b) {
  const d = JSON.parse(cp.execFileSync('python3', [path.join(__dirname, 'pxdiff.py'), a.f, b.f, a.b.join(','), b.b.join(','), String(TOL), path.join(OUT, name), '1'], {env: Object.assign({}, process.env, {PXDIFF_AA: '1', PXDIFF_MAP: '1'})}).toString()); LOOK.push(name + ' ' + d.pct);
  ok(`look ${name}: ${d.pct} % of the window's pixels differ (page ${a.b.slice(2).join('x')}, native ${b.b.slice(2).join('x')})`, d.pct < LIMIT && Math.abs(a.b[2] - b.b[2]) < 2 && Math.abs(a.b[3] - b.b[3]) < 2, {box: d.box, map: d.map});
}
const HOME = 'C:\\USERS\\ANN', DOCS = HOME + '\\DOCUMENTS';

// ================================================================== the looks
const MODES = {light: {}, dark: {dm: 'dark'}, 'light-green': {accent: '#16a34a'}, 'dark-pink-125': {dm: 'dark', accent: '#db2777', scale: 125}, 'light-125': {scale: 125}};
async function look() {
  for (const mode of Object.keys(MODES)) {
    const all = mode == 'light', set = MODES[mode], V = [['docs', DOCS, 'list'], ['icons', DOCS, 'icons'], ['chosen', DOCS, 'list'], ['iconschosen', DOCS, 'icons'], ['home', HOME, 'list'], ['c', 'C:', 'list'], ['empty', DOCS + '\\Empty', 'list'], ['odd', HOME + '\\Odd', 'list'], ['oddicons', HOME + '\\Odd', 'icons']].filter(v => all || ['docs', 'chosen', 'icons', 'home'].includes(v[0]));
    state(set); spec(); const {ctx, p} = await signin(set.scale ? {width: 1280, height: 800} : null), P = {};
    for (const [n, w, v] of V) { await pgView(p, v); await pgGo(p, w); if (/chosen/.test(n)) await p.evaluate(() => { const r = [...XW.body.querySelectorAll('.xc [data-k]')], c = (i, o) => r[i].dispatchEvent(new MouseEvent('click', Object.assign({bubbles: true}, o))); c(2, {}); c(4, {ctrlKey: true}); c(5, {ctrlKey: true}) });
      await p.evaluate(e => { const s = XW.body.querySelector('.xside'); s.scrollTop = e ? s.scrollHeight : 0 }, n == 'home'); P[n] = await pgShot(p, mode + '-' + n) }
    if (all) for (const [n, w, v] of [['5000', HOME + '\\Five', 'list'], ['5000end', HOME + '\\Five', 'list'], ['5000icons', HOME + '\\Five', 'icons']]) {
      if (n == '5000') { await ctx.close(); spec({virtual: {Five: VIRT.Five}}); state(set); Object.assign(P, {ctx2: await signin(null, true)}) } const q = P.ctx2.p; await pgView(q, v); await pgGo(q, w);
      if (n == '5000end') await q.evaluate(() => { const c = XW.body.querySelector('.xc'); c.scrollTop = c.scrollHeight }); P[n] = await pgShot(q, mode + '-' + n); V.push([n, w, v]) }
    await (P.ctx2 ? P.ctx2.ctx : ctx).close(); let big = 0;
    for (const [n, w, v] of V) { if (/^5000/.test(n) && !big) big = 1; spec(big ? {virtual: {Five: VIRT.Five}} : {}); state(Object.assign({xview: v}, set)); await open(w); if (!line('path')) { ok(`look ${mode}-${n}: drawn`, false, NP && NP.log); continue }
      if (/chosen/.test(n)) { await click(hit('row', 2)); await click(hit('row', 4), {mod: 'ctrl'}); await click(hit('row', 5), {mod: 'ctrl'}) }
      if (n == 'home') { const s = hit('side', 1); xdo(`mousemove ${s.r[0] + 20} ${s.r[1] + 5} click --repeat 8 --delay 20 5`); await wait(300) }
      if (n == '5000end') { const s = hits('pane')[0]; xdo(`mousemove ${s.r[0] + 100} ${s.r[1] + 100}`); const b = hits('bar')[0]; await click({r: [b.r[0] + 7, b.r[1] + b.r[3] - 20, 1, 1]}); for (let i = 0; i < 400 && hits('row').every(h => h.n != 'file004999.txt'); i++) { xdo('click 5'); if (i % 20 == 19) await wait(150) } }
      same(mode + '-' + n, P[n], await shot(mode + '-' + n)); await stop() }
  }
}

// ================================================================== the behaviour
async function behave() {
  spec(); state({}); const {ctx, p} = await signin(); 
  await open(); ok('1. it opens at the account\'s home, its title and address as the page\'s', line('path') == HOME && line('title') == 'File Explorer - ' + HOME, [line('path'), line('title'), NP.log]);
  await pgGo(p, HOME); { const a = await pgRows(p), b = lines('ent'); ok('2. the home: the same rows as the page\'s (names, dates, kinds, how much is in each)', a.length > 9 && JSON.stringify(a) == JSON.stringify(b), {page: a, native: b}) }
  { const a = await p.evaluate(() => [...XW.body.querySelectorAll('.xsi')].map(e => e.dataset.lab)), want = hits('side').map(h => h.n); const s = hit('side', 1); xdo(`mousemove ${s.r[0] + 20} ${s.r[1] + 5} click --repeat 8 --delay 20 5`); await wait(400); for (const h of hits('side')) if (!want.includes(h.n)) want.push(h.n);
    ok('3. the sidebar: the page\'s places in the page\'s order', JSON.stringify(a) == JSON.stringify(want), {page: a, native: want}); xdo(`click --repeat 8 --delay 20 4`); await wait(300) }
  { const o = []; for (const [n, w] of [['Desktop', 'DESKTOP'], ['Documents', 'DOCUMENTS'], ['Pictures', 'PICTURES'], ['Music', 'MUSIC'], ['Videos', 'VIDEOS'], ['Downloads', 'DOWNLOADS']]) { await click(hit('side', n)); await settled(HOME + '\\' + w); o.push(line('path')) } await click(hit('side', 'Rudolf OS (C:)')); await settled('C:'); o.push(line('path')); await click(hit('side', 'Programs')); await settled('C:\\PROGRAMS'); o.push(line('path')); await click(hit('side', 'Letters')); await settled(DOCS + '\\Letters'); o.push(line('path'));
    ok('4. each place opens: Home\'s six folders, C:, Programs, a favourite folder', o.join() == [...['DESKTOP', 'DOCUMENTS', 'PICTURES', 'MUSIC', 'VIDEOS', 'DOWNLOADS'].map(x => HOME + '\\' + x), 'C:', 'C:\\PROGRAMS', DOCS + '\\Letters'].join(), o) }
  { const o = [], go = async (f, w) => { await f(); await settled(w); o.push(line('path') == w) }; await go(() => click(hit('nav', 'bk')), 'C:\\PROGRAMS'); await go(() => click(hit('nav', 'bk')), 'C:'); await go(() => click(hit('nav', 'fw')), 'C:\\PROGRAMS'); await go(() => click(hit('nav', 'up')), 'C:'); await go(() => key('alt+Left'), 'C:\\PROGRAMS'); await go(() => key('alt+Right'), 'C:'); await go(() => click(hits('row').find(h => h.n == 'USERS'), {n: 2}), 'C:\\USERS'); await go(() => click(hit('row', 0), {n: 2}), HOME); await go(() => click(hits('row').find(h => h.n == 'DOCUMENTS'), {n: 2}), DOCS); await go(() => key('BackSpace'), HOME);
    ok('5. Back, Forward, Up, Alt+Left, Alt+Right, Backspace and a double click: where the page goes', o.every(Boolean), o) }
  await pgGo(p, 'C:'); await click(hit('side', 'Rudolf OS (C:)')); await settled('C:'); { const a = (await pgRows(p)).map(x => x.split('|')[0]), b = lines('ent').map(x => x.split('|')[0]); ok('6. C:\\, the home\'s own Drive C: what the page shows in it, C:\\USERS too', b.includes('📁 USERS') && b.every(x => a.includes(x)), {page: a, native: b}) }
  // ---- the orders
  await pgGo(p, DOCS); await click(hit('side', 'Documents')); await settled(DOCS); const bad = [];
  for (const [i, k] of [[1, 'date'], [2, 'type'], [3, 'size'], [0, 'name'], [0, 'name'], [3, 'size'], [3, 'size']]) { await p.evaluate(k => XW.body.querySelector(`.xc th[data-s=${k}]`).click(), k); await tick(p, 1); await click(hit('th', i)); const a = await pgRows(p), b = lines('ent'); const h = await p.evaluate(() => [XW.body.querySelector('.so').value, XW.body.querySelector('.sod').textContent == '↑' ? 1 : -1].join(' ')); if (JSON.stringify(a) != JSON.stringify(b) || h != line('sort')) bad.push({k, page: a, native: b, h, sort: line('sort')}) }
  ok('7. a press on each heading, and again: the same order as the page\'s every time, folders first', !bad.length, bad[0]);
  await wait(300); { await p.evaluate(() => { if (window.lsSyncNow) lsSyncNow() }); await tick(p, 4); const v = lsv('bd95xsort'); ok('8. ...and kept where the page keeps it (bd95xsort: this folder\'s, the others\' left)', v && JSON.stringify(v[DOCS]) == JSON.stringify(['size', 1]), v) }
  await ctx.close();
  state({}, {['bd95xsort:' + ST.ACCT]: {[DOCS]: ['type', -1], [HOME]: ['name', -1]}, ['bd95xsortdef:' + ST.ACCT]: ['size', -1], ['bd95xfold:' + ST.ACCT]: false}); await open(DOCS); const s1 = line('sort'), e1 = lines('ent').map(x => x.split('|')[2]);
  await click(hit('side', 'Downloads')); await settled(HOME + '\\DOWNLOADS'); const s2 = line('sort'); await click(hit('side', 'Letters')); await settled(DOCS + '\\Letters'); const s3 = line('sort'); await click(hit('cmd', 'sod')); const s4 = line('sort'), v4 = lsv('bd95xsort');
  ok('9. a folder\'s own order, Downloads newest first, the account\'s own order for the rest, folders not first when that is off; the direction\'s button', s1 == 'type -1' && e1.indexOf('Folder') > 0 && s2 == 'date -1' && s3 == 'size -1' && s4 == 'size 1' && JSON.stringify(v4[DOCS]) == '["type",-1]' && JSON.stringify(v4[HOME]) == '["name",-1]' && JSON.stringify(v4[DOCS + '\\Letters']) == '["size",1]', {s1, e1, s2, s3, s4, v4});
  { await click(hit('sort', 0)); await until(() => line('menu'), 3000); const m = line('menu'); xdo('key Down Return'); await until(() => line('sort') == 'name 1', 3000); const a = line('sort'); await click(hit('view', 0)); await until(() => line('menu') && line('view') == 'list', 3000); xdo('key Down Down Return'); await until(() => line('view') == 'icons', 3000); ok('10. the orders\' and views\' lists: Name, then Icons', !!m && a == 'name 1' && line('view') == 'icons', [m, a, line('view')]) }
  // ---- choosing
  state({}); const {ctx: c2, p: p2} = await signin(); await pgGo(p2, DOCS); await open(DOCS); const no = [];
  const pc = (i, o) => p2.evaluate(([i, o]) => XW.body.querySelectorAll('.xc tbody tr')[i].dispatchEvent(new MouseEvent('click', Object.assign({bubbles: true}, o))), [i, o]), chk = async n => { const a = await pgRows(p2), b = lines('ent'); if (JSON.stringify(a) != JSON.stringify(b)) no.push({n, page: a.filter(x => x[0] == '*'), native: b.filter(x => x[0] == '*')}) };
  for (const [i, m] of [[2, ''], [5, 'shift'], [3, 'ctrl'], [7, 'ctrl'], [1, 'shift'], [4, '']]) { await pc(i, {shiftKey: m == 'shift', ctrlKey: m == 'ctrl'}); await click(hit('row', i), m ? {mod: m} : {}); await chk('click ' + i + ' ' + m) }
  await p2.focus('.xp25 .xc'); for (const [k, x] of [['ArrowDown', 'Down'], ['ArrowDown', 'Down'], ['ArrowUp', 'Up'], ['Control+a', 'ctrl+a'], ['ArrowUp', 'Up']]) { await p2.keyboard.press(k); await key(x); await chk(k) }
  ok('11. a click, Ctrl, Shift, the arrows and Ctrl+A choose what they choose in the page', !no.length, no);
  { const pn = hits('pane')[0], n0 = line('sel'); await click({r: [pn.r[0] + 300, pn.r[1] + pn.r[3] - 20, 2, 2]}); ok('12. a click on an empty place chooses nothing', n0 == '1' && line('sel') == '0', [n0, line('sel')]) }
  await c2.close(); await wait(500); const sum = treeSum(), c0 = calls().length;   /* (the page gone: from here the native one alone) */
  { const f = hits('row').find(h => h.n == 'Notes.txt'); await click(f, {n: 2}); ok('13. a file: the page\'s File Explorer asked for at this folder, as it does not open files itself yet', lines('act').includes('open explorer C:\\USERS\\ANN\\DOCUMENTS') && /page's File Explorer/.test(line('say')), lines('act')) }
  { const s = hit('side', 1); xdo(`mousemove ${s.r[0] + 20} ${s.r[1] + 5} click --repeat 8 --delay 20 5`); await wait(300); await click(hit('side', 'STICK (14.9 GB)')); ok('14. a USB drive: the page\'s File Explorer asked for at it', lines('act').includes('open explorer-drive sdb1'), [lines('act'), hits('side').map(h => h.n)]) }
  { const c1 = calls().length, off = hits('cmd').filter(h => h.off); for (const h of off) await click(h); ok('15. the commands that are not native yet cannot be pressed, and nothing is asked', off.length == 14 && !/POST/.test(calls().slice(c1)), [off.length, calls().slice(c1)]) }
  { await key('F5'); await settled(DOCS); ok('16. F5 reads the folder again', line('path') == DOCS) }
  { const q = NP; await key('ctrl+w'); ok('17. Ctrl+W closes the window (its one tab)', await until(() => q.exitCode === 0, 4000), q.exitCode) }
  await open(DOCS); await click(hit('row', 1)); await key('Down'); await key('F5'); await settled(DOCS); await click(hit('th', 3)); await stop();
  { const w = calls().slice(c0).split('\n').filter(x => /^POST/.test(x)); ok('18. no file made, changed, moved or deleted by any of it, and nothing sent but the order kept', treeSum() == sum && w.length == 1 && w[0].startsWith('POST lsync'), w) }
}

// ================================================================== very large folders
async function big() {
  spec({}, true); state({}); const c0 = calls().length; const T = {};
  for (const [n, w, cnt] of [['5,000', HOME + '\\Five', 5000], ['20,000', HOME + '\\Twenty', 20000]]) {
    await open(w); const [ms, dr] = line('ms').split(' ').map(Number); T[n] = [ms, dr]; await click(hit('row', 3)); const pn = hits('pane')[0]; xdo(`mousemove ${pn.r[0] + 200} ${pn.r[1] + 200}`);
    const b = hits('bar')[0]; xdo(`mousemove ${b.r[0] + 7} ${b.r[1] + 22} mousedown 1`); await wait(80); xdo(`mousemove ${b.r[0] + 7} ${b.r[1] + b.r[3] + 60}`); await wait(200); xdo('mouseup 1'); await wait(400); const last = hits('row').some(h => h.i == cnt - 1), sel = line('sel'), d2 = +line('ms').split(' ')[1]; xdo(`mousemove ${pn.r[0] + 200} ${pn.r[1] + 200}`); await key('Down'); await wait(200);
    ok(`big ${n}: opened in ${ms} ms, drawn in ${Math.max(dr, d2)} ms at most; its end in view with the bar, the choice kept, the next arrow back at it`, line('count') == String(cnt) && ms < 1500 && Math.max(dr, d2) < 120 && last && sel == '1' && hits('row').some(h => h.i == 4), {count: line('count'), ms, dr, d2, last, sel, rows: hits('row').slice(0, 3)});
  }
  state({xview: 'icons'}); await open(HOME + '\\Twenty'); { const pid = NP.pid, cpu = () => +fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(' ')[13]; ok('big 20,000 as icons: opened', line('count') == '20000' && +line('ms').split(' ')[0] < 2000, line('ms')); await until(async () => { const a = cpu(); await wait(700); return cpu() - a < 3 }, 40000); const a = cpu(); await wait(1500); ok('...and idle once it is measured (no work while nothing changes)', cpu() - a < 5, cpu() - a) }
  state({}); await open(HOME); { const g = k => +((fs.readFileSync(`/proc/${NP.pid}/status`, 'utf8').match(new RegExp(k + ':\\s+(\\d+)')) || [])[1]) / 1024; await wait(1500); const m = g('RssAnon'); T.home = [+line('ms').split(' ')[0], m];
    ok(`big a home of 263,334 files: opened in ${T.home[0]} ms, said to be cut short, ${m.toFixed(1)} MB held after it (its answers given back)`, line('more') == '1' && T.home[0] < 6000 && m < 40, [line('count'), line('more'), T.home]) }
  { const c1 = calls().length; await open(DOCS); await wait(500); const t = calls().slice(c1).split('\n').filter(x => /home\/tree/.test(x) && !/part=/.test(x)); ok('big ...a folder in it asks for that folder alone', t.length == 1 && /path=Documents$/.test(t[0]), t) }
  await stop(); spec();
}

// ================================================================== names, refusals
async function odd() {
  spec(); state({}); await open(HOME + '\\Odd'); const e = lines('ent');
  ok('odd every name is one line of plain text: no markup, no control character, nothing that starts with a dot', line('count') == String(ODD.length - 2 + 2) && e.some(x => x.includes('<b>bold<img src=x> &amp; "q"')) && e.some(x => x.includes('new line and bell.txt')) && !e.some(x => x.includes('.hidden') || x.includes('..dots')) && e.some(x => /bad\uFFFD+utf8/.test(x)), e);
  const c1 = calls().length; await click(hit('row', 0), {n: 2}); await settled(HOME + '\\Odd\\' + 'x'.repeat(150) + ' folder'); ok('odd a folder with a very long name opens', line('path').endsWith(' folder') && /path=Odd%2Fx{150}%20folder$/m.test(calls().slice(c1)), calls().slice(c1));
  { const a = calls().length; await open('C:\\USERS\\ANN\\Odd\\&path=..\\..\\..\\etc'); const t = calls().slice(a).split('\n').filter(x => /home\/tree/.test(x) && !/part=/.test(x)); ok('odd a path with .. and & in it: the .. dropped, the & escaped, one folder asked for', t.length == 1 && /&path=Odd%2F%26path%3D\.\.?%2Fetc$|&path=Odd%2F%26path%3D%2Fetc$|&path=Odd%2F%26path%3D\.\.%2Fetc$/.test(t[0]), t) }
  await open('C:\\USERS\\BOB'); ok('odd another account\'s folder is not asked for', /another account/.test(line('say')) && !/BOB/.test(calls().split('home/tree').slice(-3).join()), line('say')); await stop();
}
async function refuse() {
  state({}); spec(); await open(DOCS); await stop(); await open(HOME + '\\NOTHERE'); ok('refuse a folder that is gone: the page\'s words', line('say') == 'That folder does not exist.', line('say'));
  await open(HOME); await click(hits('row').find(h => h.n == 'Shut.locked'), {n: 2}); await until(() => line('say'), 5000); ok('refuse a folder it cannot open: said, the one before stays', line('say') == 'That folder does not exist.' && line('path') == HOME, [line('say'), line('path')]);
  spec({locked: true}); await key('F5'); await until(() => /locked/.test(line('say')), 5000); ok('refuse the account\'s folder locked: rudolfd\'s reason, nothing new shown', /the account's folder is locked/.test(line('say')) && line('path') == HOME, line('say'));
  await open(HOME); ok('...and opened while it is locked: nothing of it shown', line('count') == '-1' && /locked/.test(line('say')), [line('count'), line('say')]);
  spec({cut: true}); await open(DOCS); ok('refuse an answer cut short: not taken for the folder', /could not be read/.test(line('say')) && line('count') == '-1', [line('say'), line('count')]);
  spec(); fs.renameSync(path.join(H, 'Drive C/.rudolf-cfold'), path.join(D, 'mark')); await open(HOME); await click(hit('side', 'Rudolf OS (C:)')); await until(() => lines('act').some(x => /explorer C:/.test(x)), 5000); fs.renameSync(path.join(D, 'mark'), path.join(H, 'Drive C/.rudolf-cfold'));
  ok('refuse a C:\\ that is not in the home yet: the page\'s File Explorer asked for at C:\\', lines('act').includes('open explorer C:\\') && line('path') == HOME, [lines('act'), line('say')]); await stop();
}

// ================================================================== the memory
const mem = pid => { const s = fs.readFileSync(`/proc/${pid}/status`, 'utf8'), g = k => +((s.match(new RegExp(k + ':\\s+(\\d+)')) || [])[1]) / 1024; let pss = null; try { pss = +((fs.readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8').match(/^Pss:\s+(\d+)/m) || [])[1]) / 1024 } catch (e) {} return {anon: g('RssAnon'), pss} };
async function memory() {
  spec(); state({}); await open(DOCS); await wait(2500); const n = mem(NP.pid); await stop(); const ctx = await BR.newContext({viewport: {width: 900, height: 526}}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(), was = new Set(sh('pgrep -f "type=renderer" || true').split('\n')); await p.goto(BASE + '/#app=explorer'); await wait(9000); let w = null;
  for (const pid of sh('pgrep -f "type=renderer" || true').split('\n').filter(Boolean)) { try { const m = mem(pid); if (!w || m.anon > w.anon) w = m } catch (e) {} } const shown = await p.evaluate(() => !!document.querySelector('.xp25 .xc')); await ctx.close(); void was;
  const f = x => x == null ? 'n/a' : x.toFixed(1), res = `native ${f(n.anon)} MB RssAnon, ${f(n.pss)} MB PSS; the page's window (Chromium's renderer, #app=explorer${shown ? '' : ', at its sign-in'}) ${w ? f(w.anon) : 'n/a'} MB RssAnon, ${w ? f(w.pss) : 'n/a'} MB PSS`;
  fs.writeFileSync(path.join(OUT, 'memory.txt'), res + '\n'); console.log('memory: ' + res); ok('memory with a folder open: 40 MB of its own at most, and under half the page\'s', w && n.anon < 40 && n.anon < w.anon / 2, res);
}

(async () => {
  BR = await chromium.launch({ignoreDefaultArgs: ['--hide-scrollbars'], args: ['--font-render-hinting=none']}); disk();
  { const W = cp.execFileSync('python3', ['-c', 'import sys, json; sys.path.insert(0, sys.argv[1]); import files_rd; print(json.dumps(files_rd.WORDS))', path.join(TOP, 'iso/qt/host/fixtures')]).toString(), miss = []; for (const [f, l] of Object.entries(JSON.parse(W))) { const s = fs.readFileSync(path.join(TOP, 'iso/sys', f), 'utf8'); for (const x of l) if (!s.includes(x)) miss.push(f + ': ' + x) } ok('0. the stand-in\'s answers are rudolfd\'s own words still', !miss.length, miss) }
  /* what the program may ask: every request in its source and librudolf-ui's is on rudolfd's list for native apps, and it writes only the orders */
  { const L = fs.readFileSync(path.join(TOP, 'iso/sys/rudolfd-winapi.h'), 'utf8').match(/WINAPI_APPS\[\] = \{([\s\S]*?)NULL/)[1], s = fs.readFileSync(path.join(TOP, 'iso/sys/apps/files.c'), 'utf8'), q = [...new Set([...s.matchAll(/"\/api\/([a-z/0-9-]+)/g)].map(m => m[1]))], no = q.filter(x => !L.includes('"' + x + '"')), post = [...s.matchAll(/(?:rui_post|rui_http\("POST",)\s*\(?"([^"]*)"/g)].map(m => m[1]);
    ok(`0b. rudolf-files asks only for what a native app may ask already (${q.join(', ')}), and posts only the orders kept (lsync)`, q.length > 4 && !no.length && post.join() == '/api/lsync', {no, post}) }
  if (only('look')) await look(); if (only('behave')) await behave(); if (only('big')) await big(); if (only('odd')) await odd(); if (only('refuse')) await refuse(); if (only('memory')) await memory();
  await stop(); await BR.close(); if (LOOK.length) fs.writeFileSync(path.join(OUT, 'look.txt'), LOOK.join('\n') + '\n');
  { const e = errs.filter(x => !/volUpd|Failed to fetch/.test(x)); if (e.length) console.log('(the page\'s own errors: ' + [...new Set(e)].slice(0, 4).join(' / ') + ')') }
  console.log(`${R.filter(Boolean).length}/${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(async e => { console.log('FAIL the test itself: ' + (e.stack || e)); try { await stop() } catch (x) {} process.exit(1) });
