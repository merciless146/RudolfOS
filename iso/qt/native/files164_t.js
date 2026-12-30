// 1.6.4 (docs/plan-1.6.4.md, track A2 item 17 and "Track NF"): the native File Explorer (rudolf-files) against the page's in Chromium, Chromium
// mode being the baseline. The same stand-in rudolfd for both (same_rd.py with DIR/filesrd: fixtures/files_rd.py, which answers home/tree and
// idbm/* as rudolfd does), the same account, whose files are on the disk and whose C:\ has been taken up into its home (1.6.5: there is no C: drive; its paths inside are C:\USERS\NAME\... still):
//   look     each view's window body compared (pxdiff.py, a pixel one pixel away matching, text anti-aliasing aside), under 2 % (FX_LIMIT):
//            light, dark, two accents, two scales
//   behave   the same folder in the same order for every order and direction, the same choice for the same clicks and keys, the sidebar, back,
//            forward, up, the orders kept where the page keeps them; nothing on the disk changed
//   big      a folder of 5,000 and of 20,000 files, a home of 238,334: how long, how much memory, only the folders opened asked for
//            rudolfd; how much is in the folders in view asked for after them
//   recent   Recent, a file opened, a favourite's menu: what is asked of the shell on the socket it gives this program
//   desktop  the desktop's app shortcuts in the Desktop folder: listed, chosen, opened, their menu, as the page's; what a wrong picture or line does
//   vision   Color vision while it is open: followed, its menus too, high contrast's contrast left to a screen that has it
//   side     (1.6.5 Part 18) the sidebar's sections folded, a folder opened under its place; the address's buttons and lists; the toolbar as the window
//            grows narrower; the icons' size: each as the page's, kept where the page keeps it; an account that has a C:\ still
//   shell    the real native shell (FX_NATIVE, with WebKitGTK): started by it, a file opened in its app, the page's at a folder; what it refuses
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
const ODD = ['<b>bold<img src=x> &amp; "q" \'s\'.txt', 'a'.repeat(200) + '.pdf', 'new\nline\tand\x07bell.txt', '\u202egnp.exe', '👨‍👩‍👧 family.jpg', 'e\u0301te\u0301.md', 'ALLCAPS.HTML', 'allcaps.html', 'C:\\USERS\\x.txt', '%s%n%x.txt', '日本語のファイル.txt', 'name with  two  spaces.txt', '.hidden', 'tab|pipe.csv', 'no ext', 'trailing.', '..dots', '&path=..%2f..%2fetc.txt', '__proto__'];
function disk() {
  fs.rmSync(path.join(D, 'dh'), {recursive: true, force: true}); fs.rmSync(path.join(D, 'idbm'), {recursive: true, force: true});
  const w = (f, b) => { fs.mkdirSync(path.dirname(path.join(H, f)), {recursive: true}); fs.writeFileSync(path.join(H, f), b) }, m = d => fs.mkdirSync(path.join(H, d), {recursive: true});
  for (const d of ['Desktop', 'Documents/Letters', 'Documents/Empty', 'Downloads', 'Music', 'Pictures/Holiday', 'Videos', 'Games', 'Programs/TOOLS', '.config', 'Odd/' + 'x'.repeat(150) + ' folder', 'Shut.locked']) m(d);
  w('Documents/Notes.txt', 'hello\n'); w('Documents/budget.csv', 'a,b\n'); w('Documents/film.mp4', Buffer.alloc(2e6)); w('Documents/picture.png', Buffer.concat([Buffer.from([0x89, 80, 78, 71, 0]), Buffer.alloc(4995, 7)])); w('Documents/page.html', '<p>\n'); w('Documents/readme', 'x');
  w('Documents/archive.zip', Buffer.alloc(40000)); w('Documents/Letters/a.txt', 'k'); w('Documents/Letters/b.txt', 'k'); w('top.txt', 'hi\n'); w('Project/src/main.c', 'x'); w('Project/src/a.txt', 'four'); w('Project/package.json', '{}\n'); w('README.TXT', '1\n');
  w('Desktop/Plan.txt', 'p'); m('Desktop/Work'); w('Downloads/first.txt', '1'); w('Downloads/second.zip', '22'); for (const n of ODD) fs.writeFileSync(path.join(H, 'Odd', n), 'x'); fs.writeFileSync(Buffer.concat([Buffer.from(path.join(H, 'Odd') + '/bad'), Buffer.from([0xff, 0xfe]), Buffer.from('utf8.txt')]), 'x');
  fs.writeFileSync(path.join(D, 'diskhome'), '1'); spec();
}
const treeSum = () => sh(`cd '${H}' && find . -printf '%p %y %s %T@\\0' | sort -z | sha256sum`).split(' ')[0];
function DOCSW(n) { return 'C:\\USERS\\ANN\\DOCUMENTS\\' + n }
const FAV = ['C:\\USERS\\ANN\\DOCUMENTS\\Letters', 'C:\\USERS\\ANN\\DOCUMENTS\\Notes.txt', 'C:\\USERS\\ANN\\GONE'];
const REC = [DOCSW('Notes.txt'), DOCSW('Letters\\a.txt'), 'C:\\USERS\\ANN\\GONE.TXT', 'C:\\USERS\\ANN\\Project\\src\\a.txt', 'C:\\USERS\\BOB\\x.txt', DOCSW('film.mp4'), 'C:\\README.TXT', 'C:\\USERS\\ANN\\top.txt'];
function state(set, more, acct) {
  ST.state(D, Object.assign({restore: false, darkui: true, dm: 'light', accent: '#2563eb'}, set), Object.assign({['bd95fav:' + ST.ACCT]: FAV, ['bd95recent:' + ST.ACCT]: REC, ['bd95xsort:' + ST.ACCT]: {}}, more || {}));
  const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1, chome: 1}, acct || {}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f + '.x', JSON.stringify(l)); fs.renameSync(f + '.x', f);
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
const pgRecent = async p => { await p.evaluate(() => [...XW.body.querySelectorAll('.xsi')].find(e => e.dataset.lab == 'Recent').click()); await tick(p, 3) };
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
function start(w) { try { fs.unlinkSync(SF) } catch (e) {} const q = NP = cp.spawn(BIN, w ? [w] : [], {env: Object.assign(env0(), {RUDOLF_FILES_STATE: SF, RUI_SHELL_FD: '3'}), stdio: ['ignore', 'pipe', 'pipe', 'pipe']}); q.log = ''; q.asks = ''; if (SENDS) q.stdio[3].write(SENDS); q.stdio[3].on('data', d => q.asks += d); q.stdio[3].on('error', () => {}); q.stdout.on('data', d => q.log += d); q.stderr.on('data', d => q.log += d) }
async function stop() { if (NP) { const q = NP; NP = null; q.kill(); await until(() => q.exitCode != null || q.signalCode != null, 3000) } }
/* the desktop's shortcuts as the native shell sends them (rudolf-native.c fx_desk), from what the page last gave rudolfd (desktop/apps) */
const catalogue = () => { try { return JSON.parse(fs.readFileSync(path.join(D, 'apps.json'))) } catch (e) { return null } };
function deskLine(f, gamma) {
  const a = catalogue(); if (!a) return ''; const L = a.desk.filter(d => !d.fp).filter(f || (() => true)), pics = {};
  const icons = L.map(d => { const o = {c: d.cell, n: d.n, e: d.icon, rm: d.kind == 'trash' ? 0 : 1}; if (d.k && /^(app|computer)$/.test(d.kind)) o.k = d.k; if (d.ic && a.icons[d.ic]) { o.p = d.ic; pics[d.ic] = a.icons[d.ic].split(',')[1] } return o });
  return 'desk ' + JSON.stringify({gamma: gamma ? 1 : 0, icons, pics}) + '\n';
}
let SENDS = null; const tell = l => NP.stdio[3].write(l);
const settled = w => until(() => line('busy') == '0' && (!w || line('path') == w), 20000);
async function open(w) { await stop(); xdo('mousemove 1279 799'); start(w); const g = await settled(w); await until(() => line('sided') == '1', 8000); await wait(700); return g }
const click = async (h, a) => { if (!h) throw new Error('nothing to press there: ' + (NP ? NP.exitCode + ' ' + NP.signalCode + ' ' + NP.log : '')); a = a || {}; xdo(`mousemove ${Math.round(h.r[0] + h.r[2] / 2)} ${Math.round(h.r[1] + h.r[3] / 2)}`); await wait(60); xdo(`${a.mod ? 'keydown ' + a.mod + ' ' : ''}click ${a.n ? '--repeat ' + a.n + ' --delay 60 ' : ''}${a.b || 1}${a.mod ? ' keyup ' + a.mod : ''}`); await wait(260) };
const asked = () => NP.asks.split('\n').filter(Boolean);   /* (what it asked of the shell, on its socket) */
const key = async k => { xdo('key ' + k); await wait(260) };
async function shot(name) { xdo('mousemove 1279 799'); await wait(300); const f = path.join(OUT, name + '.native.png'); sh(`import -window root '${f}'`); return {f, b: line('rect body').split(' ').map(Number)} }
/* the page's window in another shape: the folders under Ann and Project open; two sections folded; narrower; other sizes of icons. '': as before */
async function pgShape(p, n) {
  const go = f => p.evaluate(f), W = SHAPES.narrow;
  if (n == 'tree') for (const w of ['Ann', 'Project']) { await p.evaluate(w => [...XW.body.querySelectorAll('.xsi')].find(e => e.dataset.lab == w).querySelector('.xtw').click(), w); await tick(p, 3) }
  if (n == 'folded') await go(() => ['Favourites', 'Drives'].forEach(t => XW.body.querySelector(`.xsg[data-sec="${t}"]>.xsh`).click()));
  if (n == 'narrow') await p.evaluate(W => { XW.pw = XW.el.style.width; XW.el.style.width = W + 'px'; XW.el.style.width = 2 * W - XW.body.offsetWidth + 'px' }, W);
  if (/icons$/.test(n)) await p.evaluate(v => { const r = XW.body.querySelector('.xzs'); r.value = v; r.dispatchEvent(new Event('input')) }, n == 'bigicons' ? 5 : 0);
  if (!n) await go(() => { if (XW.pw != null) { XW.el.style.width = XW.pw; XW.pw = null } const r = XW.body.querySelector('.xzs'); if (r) { r.value = 2; r.dispatchEvent(new Event('input')) } XW.body.querySelectorAll('.xside .xsh[aria-expanded=false]').forEach(h => h.click()); let t; while ((t = [...XW.body.querySelectorAll('.xsi[aria-expanded=true]>.xtw')].pop())) t.click() });
  await tick(p, 2);
}
const LOOK = [];
function same(name, a, b) {
  const d = JSON.parse(cp.execFileSync('python3', [path.join(__dirname, 'pxdiff.py'), a.f, b.f, a.b.join(','), b.b.join(','), String(TOL), path.join(OUT, name), '1'], {env: Object.assign({}, process.env, {PXDIFF_AA: '1', PXDIFF_MAP: '1'})}).toString()); LOOK.push(name + ' ' + d.pct);
  ok(`look ${name}: ${d.pct} % of the window's pixels differ (page ${a.b.slice(2).join('x')}, native ${b.b.slice(2).join('x')})`, d.pct < LIMIT && Math.abs(a.b[2] - b.b[2]) < 2 && Math.abs(a.b[3] - b.b[3]) < 2, {box: d.box, map: d.map});
}
const HOME = 'C:\\USERS\\ANN', DOCS = HOME + '\\DOCUMENTS', PROG = HOME + '\\PROGRAMS';

// ================================================================== the looks
/* (fewer views where only the colours change: the Desktop with its shortcuts, which has all of them) */
const FEW = {'light-tint': {wtint: true, accent: '#16a34a'}, 'dark-tint': {dm: 'dark', wtint: true, accent: '#db2777'}, 'light-contrast': {cb: 'contrast'}, 'dark-contrast': {dm: 'dark', cb: 'contrast'}, 'light-gray': {cb: 'gray'}, 'light-protan': {cb: 'protan'}, 'dark-tritan': {dm: 'dark', cb: 'tritan'},
  'dark-line': {dm: 'dark', icons: 'line'}, 'light-line': {icons: 'line'}, 'light-emoji': {icons: 'emoji'}, 'dark-emoji-125': {dm: 'dark', icons: 'emoji', scale: 125}};
const MODES = Object.assign({light: {}, dark: {dm: 'dark'}, 'light-green': {accent: '#16a34a'}, 'dark-pink-125': {dm: 'dark', accent: '#db2777', scale: 125}, 'light-125': {scale: 125}}, FEW);
const SHAPES = {tree: 1, folded: 1, narrow: 640, bigicons: 1, smallicons: 1};
async function look() {
  for (const mode of Object.keys(MODES)) {
    const all = mode == 'light', set = MODES[mode], V = [['docs', DOCS, 'list'], ['icons', DOCS, 'icons'], ['chosen', DOCS, 'list'], ['iconschosen', DOCS, 'icons'], ['home', HOME, 'list'], ['empty', DOCS + '\\Empty', 'list'], ['odd', HOME + '\\Odd', 'list'], ['oddicons', HOME + '\\Odd', 'icons'], ['recent', 'Recent files', 'list'], ['recenticons', 'Recent files', 'icons'], ['desktop', HOME + '\\DESKTOP', 'list'], ['desktopicons', HOME + '\\DESKTOP', 'icons'], ['desktopchosen', HOME + '\\DESKTOP', 'icons'], ['tree', HOME + '\\Project\\src', 'list'], ['folded', DOCS, 'list'], ['narrow', DOCS, 'icons'], ['bigicons', DOCS, 'icons'], ['smallicons', DOCS, 'icons']].filter(v => FEW[mode] ? /^desktop(icons|chosen)?$/.test(v[0]) || (/tint|contrast/.test(mode) && v[0] == 'chosen') : all || ['docs', 'chosen', 'icons', 'home', 'recent', 'desktop', 'desktopicons', ...(set.dm || set.scale ? ['tree', 'narrow'] : [])].includes(v[0]));
    if (process.env.FX_MODES && !process.env.FX_MODES.split(',').includes(mode)) continue; try { fs.unlinkSync(path.join(D, 'apps.json')) } catch (e) {}
    state(set); spec(); const {ctx, p} = await signin(set.scale ? {width: 1280, height: 800} : null), P = {};
    for (const [n, w, v] of V) { await pgView(p, v); if (/^recent/.test(n)) await pgRecent(p); else await pgGo(p, w); if (n == 'desktopchosen') await p.evaluate(() => { XW.body.querySelectorAll('.xlnk')[2].click(); XW.body.querySelector('.xc [data-k]').click(); XW.body.querySelector('.xc').blur() }); else if (/chosen/.test(n)) await p.evaluate(() => { const r = [...XW.body.querySelectorAll('.xc [data-k]')], c = (i, o) => r[i].dispatchEvent(new MouseEvent('click', Object.assign({bubbles: true}, o))); c(2, {}); c(4, {ctrlKey: true}); c(5, {ctrlKey: true}) });
      await p.evaluate(e => { const s = XW.body.querySelector('.xside'); s.scrollTop = e ? s.scrollHeight : 0 }, n == 'home'); if (SHAPES[n]) await pgShape(p, n, set.scale); P[n] = await pgShot(p, mode + '-' + n); if (SHAPES[n]) await pgShape(p, '', set.scale) }
    ok(`look ${mode}: the page gave the desktop's shortcuts and their pictures`, await until(async () => { await tick(p, 1); return !!catalogue() }, 30000)); SENDS = deskLine();
    if (all) for (const [n, w, v] of [['5000', HOME + '\\Five', 'list'], ['5000end', HOME + '\\Five', 'list'], ['5000icons', HOME + '\\Five', 'icons']]) {
      if (n == '5000') { await ctx.close(); spec({virtual: {Five: VIRT.Five}}); state(set); Object.assign(P, {ctx2: await signin(null, true)}) } const q = P.ctx2.p; await pgView(q, v); await pgGo(q, w);
      if (n == '5000end') await q.evaluate(() => { const c = XW.body.querySelector('.xc'); c.scrollTop = c.scrollHeight }); P[n] = await pgShot(q, mode + '-' + n); V.push([n, w, v]) }
    await (P.ctx2 ? P.ctx2.ctx : ctx).close(); let big = 0;
    for (const [n, w, v] of V) { if (/^5000/.test(n) && !big) big = 1; spec(big ? {virtual: {Five: VIRT.Five}} : {}); state(Object.assign({xview: v}, set), n == 'folded' ? {['bd95xside:' + ST.ACCT]: ['Favourites', 'Drives']} : /icons$/.test(n) && SHAPES[n] ? {['bd95xico:' + ST.ACCT]: n == 'bigicons' ? 200 : 60} : null); await open(/^recent/.test(n) ? DOCS : w); if (/^recent/.test(n)) { await click(hit('side', 'Recent')); await settled(w); await wait(400) } if (!line('path')) { ok(`look ${mode}-${n}: drawn`, false, NP && NP.log); continue }
      if (/^desktop/.test(n)) await until(() => hits('link').length > 5, 5000); if (n == 'desktopchosen') { await click(hit('link', 2)); await click(hit('row', 0)) } else if (/chosen/.test(n)) { await click(hit('row', 2)); await click(hit('row', 4), {mod: 'ctrl'}); await click(hit('row', 5), {mod: 'ctrl'}) }
      if (n == 'home') { const s = hit('side', 1); xdo(`mousemove ${s.r[0] + 20} ${s.r[1] + 5} click --repeat 8 --delay 20 5`); await wait(300) }
      if (n == '5000end') { const s = hits('pane')[0]; xdo(`mousemove ${s.r[0] + 100} ${s.r[1] + 100}`); const b = hits('bar')[0]; await click({r: [b.r[0] + 7, b.r[1] + b.r[3] - 20, 1, 1]}); for (let i = 0; i < 400 && hits('row').every(h => h.n != 'file004999.txt'); i++) { xdo('click 5'); if (i % 20 == 19) await wait(150) } }
      if (n == 'tree') for (const w of ['Ann', 'Project']) { await click(hit('tw', w)); await until(() => hits('side').some(h => h.n == (w == 'Ann' ? 'Project' : 'src')), 5000) } if (n == 'narrow') { sh(`xdotool search --name 'File Explorer - ' windowsize --sync ${Math.round(SHAPES.narrow * (set.scale || 100) / 100)} ${Math.round(526 * (set.scale || 100) / 100)}`); await wait(500) }
      same(mode + '-' + n, P[n], await shot(mode + '-' + n)); await stop() } SENDS = null;
  }
}

// ================================================================== the behaviour
async function behave() {
  spec(); state({}); const {ctx, p} = await signin(); 
  await open(); ok('1. it opens at the account\'s home, its title and address as the page\'s', line('path') == HOME && line('title') == 'File Explorer - Home', [line('path'), line('title'), NP.log]);
  await pgGo(p, HOME); { const a = await pgRows(p), b = lines('ent'); ok('2. the home: the same rows as the page\'s (names, dates, kinds, how much is in each)', a.length > 9 && JSON.stringify(a) == JSON.stringify(b), {page: a, native: b}) }
  { const a = await p.evaluate(() => [...XW.body.querySelectorAll('.xsi')].map(e => e.dataset.lab)), want = hits('side').map(h => h.n); const s = hit('side', 1); xdo(`mousemove ${s.r[0] + 20} ${s.r[1] + 5} click --repeat 8 --delay 20 5`); await wait(400); for (const h of hits('side')) if (!want.includes(h.n)) want.push(h.n);
    ok('3. the sidebar: the page\'s places in the page\'s order', JSON.stringify(a) == JSON.stringify(want), {page: a, native: want}); xdo(`click --repeat 8 --delay 20 4`); await wait(300) }
  { const o = []; for (const [n, w] of [['Desktop', 'DESKTOP'], ['Documents', 'DOCUMENTS'], ['Pictures', 'PICTURES'], ['Music', 'MUSIC'], ['Videos', 'VIDEOS'], ['Downloads', 'DOWNLOADS']]) { await click(hit('side', n)); await settled(HOME + '\\' + w); o.push(line('path')) } await click(hit('side', 'Programs')); await settled(PROG); o.push(line('path')); await click(hit('side', 'Letters')); await settled(DOCS + '\\Letters'); o.push(line('path'));
    ok('4. each place opens: Home\'s six folders, Programs, a favourite folder; no C:', o.join() == [...['DESKTOP', 'DOCUMENTS', 'PICTURES', 'MUSIC', 'VIDEOS', 'DOWNLOADS'].map(x => HOME + '\\' + x), PROG, DOCS + '\\Letters'].join() && !hits('side').some(h => /C:/.test(h.n)), o) }
  { const o = [], go = async (f, w) => { await f(); await settled(w); o.push(line('path') == w) }; const DL = HOME + '\\DOWNLOADS'; await go(() => click(hit('nav', 'bk')), PROG); await go(() => click(hit('nav', 'bk')), DL); await go(() => click(hit('nav', 'fw')), PROG); await go(() => click(hit('nav', 'up')), HOME); await go(() => key('alt+Left'), PROG); await go(() => key('alt+Right'), HOME); await go(() => key('BackSpace'), HOME); await go(() => click(hits('row').find(h => h.n == 'Documents'), {n: 2}), DOCS); await go(() => key('BackSpace'), HOME);
    ok('5. Back, Forward, Up, Alt+Left, Alt+Right, Backspace and a double click: where the page goes, never above the home', o.every(Boolean), o) }
  /* (a path of before, C:\X, is X in the home, as in the page) */
  { const o = []; for (const [w, to] of [['C:\\PROGRAMS\\TOOLS', PROG + '\\TOOLS'], ['C:\\', HOME], ['C:\\USERS', HOME]]) { await open(w); await settled(to); o.push([line('path') == to, line('at')]) } await pgGo(p, 'C:\\PROGRAMS\\TOOLS'); const a = await p.evaluate(() => XW.body.querySelector('.ad').value); ok('6. an old path, C:\\PROGRAMS\\TOOLS, C:\\ and C:\\USERS: in the home, its address as the page writes it', o.every(x => x[0]) && a == o[0][1] && o[1][1] == 'Home', [a, o]); await open(HOME) }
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
  { const f = hits('row').find(h => h.n == 'Notes.txt'); await click(f, {n: 2}); await click(hits('row').find(h => h.n == 'page.html')); await key('Return'); ok('13. a file, by a double click and by Enter: the shell asked to open it, by its whole path', asked().join() == ['openfile ' + DOCS + '\\Notes.txt', 'openfile ' + DOCS + '\\page.html'].join() && !line('say'), [asked(), line('say')]) }
  { const s = hit('side', 1); xdo(`mousemove ${s.r[0] + 20} ${s.r[1] + 5} click --repeat 8 --delay 20 5`); await wait(300); await click(hit('side', 'STICK (14.9 GB)')); ok('14. a USB drive: the page\'s File Explorer asked for at it', asked().includes('drive sdb1'), [asked(), hits('side').map(h => h.n)]) }
  { const c1 = calls().length, off = hits('cmd').filter(h => h.off); for (const h of off) await click(h); ok('15. the commands that are not native yet cannot be pressed, and nothing is asked', off.length == 12 && !/POST/.test(calls().slice(c1)), [off.length, calls().slice(c1)]) }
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
    ok(`big a home with 263,334 files in it: opened in ${T.home[0]} ms, all of its own names there, ${m.toFixed(1)} MB held after it (its answers given back)`, line('more') == '0' && line('count') == String(fs.readdirSync(H).filter(n => !n.startsWith('.')).length + 3) && T.home[0] < 1000 && m < 40, [line('count'), line('more'), T.home]) }
  { const c1 = calls().length; await open(DOCS); await wait(500); const t = calls().slice(c1).split('\n').filter(x => /home\//.test(x)); ok('big ...a folder in it asks for that folder, how much is in its own two, its favourites, and once for each place whether there are folders in it; never for a tree', [...new Set(t.filter(x => /home\/list/.test(x)).map(x => x.split('path=')[1]))].sort().join() == 'Desktop,Documents,Documents%2FEmpty,Documents%2FLetters,Downloads,Drive%20C,Music,Pictures,Programs,Videos' && t.length == 15 && t.filter(x => /home\/stat/.test(x)).length == 3 && !/home\/tree/.test(calls().slice(c0)), t) }
  { await open(HOME + '\\Huge'); const g = await until(() => lines('ent').length == 60 && lines('ent').every(x => /\|Folder\|$/.test(x)), 8000), rows = hits('row').length; const e = lines('ent'); xdo('key ctrl+a'); ok('big a folder of 477 folders: opened; how much is in each said by neither (track A2 item 7(a): the page reads a folder outside the desktop\'s own only when it is opened)', line('count') == '477' && +line('ms').split(' ')[0] < 1000 && g && e.length == 60 && rows > 5, [line('count'), line('ms'), e.slice(0, 3)]) }
  spec({virtual: {Flat: {files: 200500}}}); await open(HOME + '\\Flat');
  ok('big a folder of 200,500 files: the 200,000 that rudolfd lists, and the page\'s words for it with both numbers (home56.js hdPartSaid)', line('count') == '200000' && line('more') == '200500' && line('part') == 'This folder is too large to be shown whole: 200,000 of its 200,500 items are listed. The others are on the disk, unchanged.', [line('count'), line('more'), line('part'), line('ms')]);
  await stop(); spec();
}

// ================================================================== names, refusals
async function odd() {
  spec(); state({}); await open(HOME + '\\Odd'); const e = lines('ent');
  ok('odd every name is one line of plain text: no markup, no control character, nothing that starts with a dot', line('count') == String(ODD.length - 3 + 2) && !e.some(x => x.includes('__proto__')) && e.some(x => x.includes('<b>bold<img src=x> &amp; "q"')) && e.some(x => x.includes('new line and bell.txt')) && !e.some(x => x.includes('.hidden') || x.includes('..dots')) && e.some(x => /bad\uFFFD+utf8/.test(x)), e);
  const c1 = calls().length; await click(hit('row', 0), {n: 2}); await settled(HOME + '\\Odd\\' + 'x'.repeat(150) + ' folder'); ok('odd a folder with a very long name opens', line('path').endsWith(' folder') && /home\/list.*path=Odd%2Fx{150}%20folder$/m.test(calls().slice(c1)), calls().slice(c1));
  { const a = calls().length; await open('C:\\USERS\\ANN\\Odd\\&path=..\\..\\..\\etc'); const t = calls().slice(a).split('\n').filter(x => /home\/list.*path=Odd|\.\.%2F\.\./.test(x)); ok('odd a path with .. and & in it: the .. dropped, the & escaped, one folder asked for', t.length == 1 && /&path=Odd%2F%26path%3D\.\.?%2Fetc$|&path=Odd%2F%26path%3D%2Fetc$|&path=Odd%2F%26path%3D\.\.%2Fetc$/.test(t[0]), t) }
  await open('C:\\USERS\\BOB'); ok('odd another account\'s folder is not asked for', /another account/.test(line('say')) && !/BOB/i.test(calls().split('\n').filter(x => /home\//.test(x)).join()), line('say')); await stop();
}
async function refuse() {
  state({}); spec(); await open(DOCS); await stop(); await open(HOME + '\\NOTHERE'); ok('refuse a folder that is gone: the page\'s words', line('say') == 'That folder does not exist.', line('say'));
  await open(HOME); await click(hits('row').find(h => h.n == 'Shut.locked'), {n: 2}); await until(() => line('say'), 5000); ok('refuse a folder it cannot open: said, the one before stays', line('say') == 'That folder does not exist.' && line('path') == HOME, [line('say'), line('path')]);
  spec({locked: true}); await key('F5'); await until(() => /locked/.test(line('say')), 5000); ok('refuse the account\'s folder locked: rudolfd\'s reason, nothing new shown', /the account's folder is locked/.test(line('say')) && line('path') == HOME, line('say'));
  await open(HOME); ok('...and opened while it is locked: nothing of it shown', line('count') == '-1' && /locked/.test(line('say')), [line('count'), line('say')]);
  spec({cut: true}); await open(DOCS); ok('refuse an answer cut short: not taken for the folder', /could not be read/.test(line('say')) && line('count') == '-1', [line('say'), line('count')]);
  /* an account whose files the desktop page keeps in the browser: only the page can read them */
  spec(); fs.renameSync(H, H + '.x'); fs.mkdirSync(path.join(D, 'dh'), {recursive: true}); await open(); await until(() => asked().length, 5000); fs.renameSync(H + '.x', H); ok('refuse no folder of the account\'s on the disk: the page\'s File Explorer asked for', asked().join() == 'page ' + HOME && line('count') == '-1', [asked(), line('say')]); await stop();
}

// ================================================================== Recent, a file opened, a favourite's menu
async function recent() {
  spec(); state({}); const {ctx, p} = await signin(); await pgGo(p, DOCS); await pgRecent(p); const pg = await p.evaluate(() => ({rows: [...XW.body.querySelectorAll('.xc tbody tr')].map(r => [...r.cells].map(c => c.textContent.replace(/\s+/g, ' ')).join('|')), t: XW.el.querySelector('.tb span,.tt,.title') ? 1 : 0, ad: XW.body.querySelector('.ad').value, tab: XW.body.querySelector('.xtab.on span').textContent, off: XW.body.querySelector('.so').disabled && XW.body.querySelector('.sod').disabled, on: XW.body.querySelector('.xsi.on').dataset.lab}));
  /* (is the View list's choice kept? S.xview is set and nothing saves it: a File Explorer of the next start has the saved one) */
  await pgView(p, 'icons'); await tick(p, 6); await p.evaluate(() => { if (window.lsSyncNow) lsSyncNow() }); await tick(p, 4); const kept = (lsv('bd95set') || {}).xview; await ctx.close();
  await open(DOCS); await click(hit('side', 'Recent')); await settled('Recent files'); const sum = treeSum(), c0 = calls().length;
  { const b = lines('ent').map(x => { const [n, d, ...r] = x.split('|'); return [n, d, ...r].join('|') }), a = pg.rows; const subs = ['Home/Documents', 'Home/Documents/Letters', 'Home/Project/src', 'Home/Documents', 'Home', 'Home']; ok('recent 1. the page\'s rows, newest first: what is gone and another account\'s left out, two of one name each in its folder', a.length == 6 && JSON.stringify(a) == JSON.stringify(b.map((x, i) => x.replace('|', ' ' + subs[i] + '|'))), {page: a, native: b, subs}) }
  ok('recent 2. its title, address, tab and place as the page\'s; the order\'s list and arrow cannot be pressed', pg.ad == 'Recent files' && line('title') == 'File Explorer - Recent files' && pg.tab == 'Recent' && pg.on == 'Recent' && pg.off && hit('sort', 0).off && hit('cmd', 'sod').off, [pg, line('title')]);
  await click(hits('row')[1]); await key('Down'); ok('recent 3. two of one name are two: the arrow chooses the one below', line('sel') == '1' && lines('ent').findIndex(x => x.startsWith('* ')) == 2, lines('ent'));
  await click(hits('row')[2], {n: 2}); ok('recent 4. a double click: that file\'s own path', asked().join() == 'openfile C:\\USERS\\ANN\\Project\\src\\a.txt', asked());
  await click(hit('nav', 'up')); await settled(DOCS); const a = line('path'); await click(hit('nav', 'bk')); await settled('Recent files'); const b = line('path'); await click(hit('nav', 'bk')); await settled(DOCS); ok('recent 5. Up goes to the folder it was opened from, Back to Recent and before it', a == DOCS && b == 'Recent files' && line('path') == DOCS, [a, b, line('path')]);
  ok('recent 6. the page itself keeps no view for the next start (S.xview is never saved), so there is none for the native one to keep', kept === undefined, kept);
  // ---- the favourites
  const menu = async (n, keys) => { await click(hit('side', n), {b: 3}); const m = await until(() => line('menu'), 3000); await wait(150); if (n == 'Notes.txt' && keys[0] == 'Escape') await shot('favourite-menu'); xdo('key --delay 60 ' + keys.join(' ')); await until(() => !line('menu'), 3000); await wait(300); return m };
  await click(hit('side', 'Notes.txt')); ok('favourite 1. a file: opened, by a click as in the page', asked().at(-1) == 'openfile ' + DOCS + '\\Notes.txt', asked());
  await click(hit('side', 'GONE')); ok('favourite 2. one that is gone: the page\'s words, nothing asked', /^“GONE” is not there any more: it was deleted or moved outside File Explorer\.$/.test(line('say')) && asked().length == 2, line('say'));
  const m0 = await menu('Notes.txt', ['Escape']); const n0 = asked().length; await menu('Notes.txt', ['Down', 'Return']); const n1 = asked().length; await click(hit('side', 'Letters')); await settled(DOCS + '\\Letters');
  await menu('Notes.txt', ['Down', 'Down', 'Return']); await settled(DOCS); await wait(200); const e = lines('ent').find(x => x.startsWith('* ')) || ''; ok('favourite 3. its menu: Open, then Open file location (its folder, the file chosen in it)', m0 && n0 == 2 && n1 == 3 && line('path') == DOCS && /Notes\.txt/.test(e) && line('sel') == '1', [m0, n0, n1, line('path'), e]);
  await menu('GONE', ['Down', 'Return']); await until(() => !hit('side', 'GONE'), 5000); ok('favourite 4. Remove from favourites: that one alone gone from the account\'s list, and from the sidebar', JSON.stringify(lsv('bd95fav')) == JSON.stringify(FAV.slice(0, 2)) && !hit('side', 'GONE') && !!hit('side', 'Letters'), lsv('bd95fav'));
  { const w = calls().slice(c0).split('\n').filter(x => /^POST/.test(x)); ok('favourite 5. nothing on the disk changed by any of it, and one thing sent: the list', treeSum() == sum && w.length == 1 && w[0].startsWith('POST lsync'), w) }
  // ---- what cannot be asked
  await open(HOME + '\\Odd'); for (const n of ['C:\\USERS\\x.txt', 'new line and bell.txt']) { const h = hits('row').find(x => x.n == n); if (h) await click(h, {n: 2}) } ok('odd a name the page\'s paths cannot hold (a backslash, a line break) is not sent to the shell: said', !asked().length && /name cannot be opened from here/.test(line('say')), [asked(), line('say')]);
  { const l = ODD.find(x => x.startsWith('日')), pn = hits('pane')[0]; xdo(`mousemove ${pn.r[0] + 200} ${pn.r[1] + 200} click --repeat 6 --delay 30 5`); await until(() => hits('row').some(x => x.n == l), 3000); await click(hits('row').find(x => x.n == l), {n: 2}); ok('odd ...a Japanese one is, whole', asked().join() == 'openfile ' + HOME + '\\Odd\\' + l, asked()) }
  await stop();
}
// ================================================================== the desktop's shortcuts in the Desktop folder
async function desktop() {
  spec(); try { fs.unlinkSync(path.join(D, 'apps.json')) } catch (e) {} state({}, {['bd95pins:' + ST.ACCT]: ['explorer', 'notepad']}); const {ctx, p} = await signin(), DK = HOME + '\\DESKTOP'; await pgGo(p, DK); await until(async () => { await tick(p, 1); return !!catalogue() }, 30000); SENDS = deskLine();
  const pg = () => p.evaluate(() => ({l: [...XW.body.querySelectorAll('.xlnk')].map(e => (e.classList.contains('s') ? '* ' : '') + (e.cells ? e.cells[0] : e).textContent.trim()), r: [...XW.body.querySelectorAll('.xc [data-k]')].map(e => (e.classList.contains('s') ? '* ' : '') + e.dataset.n)}));
  const nt = () => ({l: lines('lnk').map(x => x.split('|')[0]), r: lines('ent').map(x => x.split('|')[0].replace(/^(\* )?\S+ /, '$1'))}), eq = (a, b) => JSON.stringify(a) == JSON.stringify(b), sum = treeSum(), c0 = calls().length;
  await open(DK); await until(() => lines('lnk').length, 5000); { const a = await pg(), b = nt(); ok('desktop 1. the desktop\'s shortcuts first, in the page\'s order, each with its picture; not counted as items', a.l.length > 10 && eq(a, b) && lines('lnk').every(x => x.endsWith('|1')) && line('count') == '2', [a, b, line('count')]) }
  { const bad = [], step = async (n, f, g) => { await p.evaluate(f); await g(); const a = await pg(), b = nt(); if (!eq(a, b)) bad.push([n, a, b]) }, L = i => click(hit('link', i)), th = i => click(hit('th', i));
    await step('a shortcut', () => XW.body.querySelectorAll('.xlnk')[1].click(), () => L(1)); await step('another', () => XW.body.querySelectorAll('.xlnk')[3].click(), () => L(3));
    { const pn = hits('pane')[0]; xdo(`mousemove ${pn.r[0] + 200} ${pn.r[1] + 200} click --repeat 9 --delay 30 5`); await wait(300) }
    await step('a file too', () => XW.body.querySelector('.xc [data-k]').click(), () => click(hit('row', 0))); await step('the order changed', () => XW.body.querySelector('.xc th[data-s=size]').click(), () => th(3)); await step('...and back', () => XW.body.querySelector('.xc th[data-s=name]').click(), () => th(0));
    ok('desktop 2. a shortcut chosen, another, a file beside it, and what another order leaves chosen: as the page\'s; the shortcuts never sorted', !bad.length, bad) }
  { const pn = hits('pane')[0]; xdo(`mousemove ${pn.r[0] + 200} ${pn.r[1] + 200} click --repeat 9 --delay 30 4`); await wait(300); await click(hit('link', 'Notepad'), {n: 2}); const a = asked().join(); await click(hit('link', 'Calculator')); await key('Return'); const b = asked().slice(1).join(); await click(hit('link', 'Notepad')); await key('ctrl+a'); const s = line('sel');
    ok('desktop 3. a double click and Enter: the shell asked to open it as from the desktop; Ctrl+A chooses the files alone', a == 'deskopen Notepad' && b == 'deskopen Calculator' && s == '2', [asked(), s]) }
  { const menu = async (n, keys) => { await click(hit('link', n), {b: 3}); const m = await until(() => line('menu'), 3000); await wait(150); if (keys[0] == 'Escape') await shot('shortcut-menu'); xdo('key --delay 60 ' + keys.join(' ')); await until(() => !line('menu'), 3000); await wait(250); return m }, n0 = asked().length;
    const pm = await p.evaluate(() => [...XW.body.querySelectorAll('.xlnk')].map(x => { x.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: 90, clientY: 90})); const r = [...document.querySelectorAll('.ctx .cmi')].map(e => e.querySelector('span').textContent.trim()); document.querySelectorAll('.ctx').forEach(c => c.remove()); return [x.cells[0].textContent.trim(), r.join('|')] })), of = n => (pm.find(x => x[0] == n) || [])[1];
    await menu('Notepad', ['Escape']); await menu('Notepad', ['Down', 'Return']); await menu('Paint', ['Down', 'Down', 'Return']); await menu('Notepad', ['Down', 'Down', 'Down', 'Return']); await menu('Terminal', ['Down', 'Down', 'Down', 'Return']); await menu('Programs', ['Down', 'Down', 'Return']); { const pn = hits('pane')[0]; xdo(`mousemove ${pn.r[0] + 200} ${pn.r[1] + 200} click --repeat 9 --delay 30 5`); await wait(300) } await menu('Trash', ['Down', 'Return']);
    ok('desktop 4. its menu, as the page\'s: Open, Remove from desktop, Pin to or Unpin from taskbar; Programs has no pin, the Trash only Open', of('Notepad') == 'Open|Remove from desktop|Unpin from taskbar' && of('Terminal') == 'Open|Remove from desktop|Pin to taskbar' && of('Programs') == 'Open|Remove from desktop' && of('Trash') == 'Open' && asked().slice(n0).join() == 'deskopen Notepad,deskremove Paint,deskpin0 Notepad,deskpin1 Terminal,deskremove Programs,deskopen Trash', [pm, asked().slice(n0)]) }
  await ctx.close(); { const n = lines('lnk').length; tell(deskLine(d => d.n != 'Paint')); await until(() => lines('lnk').length == n - 1, 4000); ok('desktop 5. one taken off the desktop goes from the folder at once', lines('lnk').length == n - 1 && !lines('lnk').some(x => /Paint/.test(x)), lines('lnk')) }
  await click(hit('side', 'Documents')); await settled(DOCS); const no = lines('lnk').length; await open(HOME); ok('desktop 6. in no other folder', no == 0 && lines('lnk').length == 0, no);
  state({msingle: true}); await open(DK); await until(() => lines('lnk').length, 5000); await click(hit('link', 'Notepad')); ok('desktop 7. "Open files and folders with a single click": one click opens it', asked().join() == 'deskopen Notepad', asked());
  { tell('desk {"icons":[{"c":"A","n":"<b>x</b>\\nq\\u0007","e":"","p":"p"},{"c":"B\\nopenfile C:\\\\x","n":"two","e":"🧮","p":"q"},{"n":"no place"},7],"pics":{"p":"bm90IGEgcG5n","q":42}}\n'); await until(() => lines('lnk').length == 2, 4000); const a = lines('lnk'); tell('desk {"icons":[{"c"\n'); tell('desk\n'); tell('desk {"gamma":0}\n'); tell('hello ' + 'x'.repeat(9000) + '\n'); await wait(400); const n0 = asked().length; await click(hit('link', 'two')); await wait(300);
    ok('desktop 8. a name with markup or a line break is one plain line, what is no PNG is no picture, a broken line changes nothing, a place\'s name with a line break sends nothing', a.length == 2 && a[0].startsWith('<b>x</b> q') && a.every(x => x.endsWith('|0')) && lines('lnk').length == 2 && asked().length == n0 && NP.exitCode == null, [a, asked(), lines('lnk')]) }
  await stop(); { const w = calls().slice(c0).split('\n').filter(x => /^POST (?!lsync|desktop\/|idbm|web\/)/.test(x)); ok('desktop 9. nothing on the disk changed by any of it', treeSum() == sum, w) } SENDS = null;
}
// ================================================================== Color vision
async function vision() {
  const px = (f, x, y) => sh(`convert '${f}' -format '%[fx:round(255*p{${x},${y}}.r)],%[fx:round(255*p{${x},${y}}.g)],%[fx:round(255*p{${x},${y}}.b)]' info:`).trim().split(',').map(Number), sat = c => { const [r, g, b] = c, l = .213 * r + .715 * g + .072 * b; return c.map(v => Math.max(0, Math.min(255, Math.round(l + 1.2 * (v - l))))) }, con = c => c.map(v => Math.max(0, Math.min(255, Math.round(((v / 255 - .5) * 1.35 + .5) * 255)))), near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 2), AC = [37, 99, 235];
  const at = () => { const h = hits('row').find(x => x.n == 'Notes.txt'); return [Math.round(h.r[0] + h.r[2] - 30), Math.round(h.r[1] + 3)] }, pick = async () => { await click(hits('row').find(x => x.n == 'Notes.txt')) };
  spec(); state({cb: 'contrast'}); try { fs.unlinkSync(path.join(D, 'apps.json')) } catch (e) {} fs.writeFileSync(path.join(D, 'apps.json'), JSON.stringify({desk: [], icons: {}})); const got = [];
  for (const g of [false, true]) { SENDS = deskLine(null, g); await open(DOCS); await pick(); const q = await shot('contrast-' + g); got.push(px(q.f, ...at())) } ok('vision 1. high contrast: contrast and saturation, or the saturation alone when the native screen has the contrast (its gamma)', near(got[0], sat(con(AC))) && near(got[1], sat(AC)), [got, sat(con(AC)), sat(AC)]);
  state({}); await until(() => false, 4500); { const q = await shot('contrast-off'); ok('vision 2. switched off while it is open: the plain colours at once', near(px(q.f, ...at()), AC), px(q.f, ...at())) }
  state({cb: 'gray'}); await until(() => false, 4500); await click(hit('side', 'Letters'), {b: 3}); await until(() => line('menu'), 3000); await wait(300); { const q = await shot('gray-menu'), m = line('menu').split(' ').map(Number), col = (x, y, w, h) => +sh(`convert '${q.f}' -crop ${w}x${h}+${x}+${y} +repage -fx 'max(max(abs(r-g),abs(g-b)),abs(r-b))' -format '%[fx:maxima]' info:`); const a = col(...q.b), b = col(...m); ok('vision 3. grey: the whole window and its menu', a < .012 && b < .012 && m[2] > 50, [a, b, m]) } await key('Escape'); await stop(); SENDS = null; fs.unlinkSync(path.join(D, 'apps.json'));
}
// ================================================================== the real native shell
async function side() {
  const LS = k => lsv('bd95' + k), rows = () => [...lines('hit').filter(x => /^(sec|side) /.test(x))].map(x => x.split(' ').slice(7).join(' '));
  spec(); state({}); const {ctx, p} = await signin(); await pgGo(p, DOCS); await open(DOCS); await until(() => hit('tw', 'Documents'), 5000); const sum = treeSum(), at0 = path.join(D, 'at0'); sh(`touch -r '${H}' '${at0}'`);
  const pr = () => p.evaluate(() => [...XW.body.querySelectorAll('.xside .xsh,.xside .xsi')].filter(e => e.offsetParent).map(e => (e.getAttribute('aria-expanded') == 'true' ? '-' : e.getAttribute('aria-expanded') == 'false' ? '+' : ' ') + (e.dataset.lab || e.textContent.toUpperCase())));
  /* the whole sidebar as the state file has it: each row's ▸ too. It is scrolled through, as only what is seen is there */
  const nr = async () => { const L = [], h0 = hits('pane')[0], see = () => { for (const x of lines('hit')) { const a = x.split(' '), k = a[0], i = +a[1], n = a.slice(7).join(' '); if (k == 'sec' || k == 'side') L[i] = [k == 'sec' ? 'S' : (L[i] || [' '])[0], n]; if (k == 'tw' && L[i]) L[i][0] = 't' } }; xdo(`mousemove ${h0.r[0] - 60} ${h0.r[1] + 60} click --repeat 20 --delay 10 4`); await wait(300); see(); for (let k = 0; k < 6; k++) { xdo('click 5'); await wait(200); see() } xdo('click --repeat 20 --delay 10 4'); await wait(300); return L.filter(Boolean) };
  const flat = l => l.map(x => x.replace(/^[-+ ]/, '')), can = l => l.filter(x => /^[-+]/.test(x)).map(x => x.slice(1)).filter(x => x != 'Games (Emu library)'), ncan = l => l.filter(x => x[0] != ' ').map(x => x[1]);
  { const a = await pr(), b = await nr(); ok('side 1. the sections and places, and which have a ▸, as the page\'s', JSON.stringify(flat(a)) == JSON.stringify(b.map(x => x[1])) && JSON.stringify(can(a)) == JSON.stringify(ncan(b)), {page: a, native: b}) }
  const tw = async w => { await p.evaluate(w => [...XW.body.querySelectorAll('.xsi')].find(e => e.dataset.lab == w).querySelector('.xtw').click(), w); await tick(p, 2); await click(hit('tw', w)); await wait(500) };
  await tw('Documents'); { const a = await pr(), b = await nr(); ok('side 2. ▸ beside Documents: its folders under it, in the page\'s order; those with none have no ▸', flat(a).includes('Empty') && JSON.stringify(flat(a)) == JSON.stringify(b.map(x => x[1])) && JSON.stringify(can(a)) == JSON.stringify(ncan(b)), {page: a, native: b}) }
  { const h = hits('side').filter(x => x.n == 'Letters')[0]; await click(h); await settled(DOCS + '\\Letters'); ok('side 3. a folder under a place opens', line('path') == DOCS + '\\Letters' && line('at') == 'Home/Documents/Letters', [line('path'), line('at')]) }
  await click(hit('tw', 'Documents')); await wait(300); ok('side 4. pressed again: closed', !hits('side').some(x => x.n == 'Empty'), rows());
  // ---- the address
  await click(hits('crumb').find(x => x.n == 'Documents')); await settled(DOCS); const a1 = line('path'); await click(hits('crumb').find(x => x.n == 'Home')); await settled(HOME); ok('side 6. the address: a folder\'s name on the way goes there', a1 == DOCS && line('path') == HOME, [a1, line('path')]);
  await open(HOME + '\\Project\\src'); await click(hits('chev').find(x => x.n == 'Home')); const m = await until(() => line('menu'), 4000); await wait(200); await shot('crumb-menu'); xdo('key --delay 60 Down Down Return'); await settled(DOCS); ok('side 7. a › lists the folders there; one chosen opens', m && line('path') == DOCS, [m, line('path')]);
  { const deep = HOME + '\\Deep' + '\\a folder with a long name'.repeat(5); fs.mkdirSync(path.join(H, 'Deep' + '/a folder with a long name'.repeat(5)), {recursive: true}); await open(deep); const d = hits('dots').length, last = hits('crumb').at(-1), b = line('rect body').split(' ').map(Number); await click(hits('dots')[0]); const mm = await until(() => line('menu'), 3000); xdo('key --delay 60 Up Down Return'); await settled(HOME); ok('side 8. where the whole way has no room: "…" for the first ones, the last name there; its menu goes to them', d == 1 && last && last.r[0] + last.r[2] < b[0] + 580 && mm && line('path') == HOME, [d, last, mm, line('path')]); fs.rmSync(path.join(H, 'Deep'), {recursive: true}) }
  // ---- the toolbar
  await open(DOCS); { const o = [], win = sh(`xdotool search --name 'File Explorer - '`).trim().split('\n').pop(); for (const w of [1240, 900, 760, 640, 520, 440]) { for (let q = 0; q < 8 && +line('rect body').split(' ')[2] != w; q++) { sh(`xdotool windowsize ${win} ${w} ${526 + q % 2}`); await until(() => +line('rect body').split(' ')[2] == w, 700) } await wait(300); await p.evaluate(W => { XW.el.style.left = '0px'; XW.el.style.width = W + 'px'; XW.el.style.width = 2 * W - XW.body.offsetWidth + 'px' }, w); await tick(p, 2);
      const a = await p.evaluate(() => { const b = XW.body.querySelector('.xcmd'); return {st: [...b.children].filter(x => x.classList.contains('stow')).map(x => [...x.classList].find(c => !/^(stow|now)$/.test(c))).sort().join(' '), h: b.offsetHeight} }), names = line('stowed').trim().split(/\s+/).filter(Boolean), nb = names.concat(names.includes('so') ? ['sod'] : []).filter((x, i, l) => l.indexOf(x) == i).sort().join(' '), hs = hits('cmd').concat(hits('sort'), hits('view'), hits('more')), over = hs.some(h => h.r[0] + h.r[2] > line('rect body').split(' ')[0] * 1 + w); o.push([w, a.st, nb, over]) }
    ok('side 9. the toolbar at six widths: what goes into the ⋯ menu is what goes there in the page, and nothing is cut off', o.every(x => x[1] == x[2] && !x[3]) && o.some(x => x[1]), o);
    await click(hits('more')[0]); const mm = await until(() => line('menu'), 3000); await wait(200); await shot('more-menu'); await key('Escape'); ok('side 10. ...and the ⋯ menu opens', mm, line('menu')) }
  // ---- the icons' size
  await ctx.close();
  state({xview: 'icons'}); await open(DOCS); await until(() => hit('row', 0) && hits('size').length, 5000); const w0 = hit('row', 0).r[2]; await key('ctrl+plus'); await wait(200); const w1 = hit('row', 0).r[2], k1 = LS('xico'); await key('ctrl+minus'); await key('ctrl+minus'); await wait(200); const w2 = hit('row', 0).r[2], k2 = LS('xico'); await key('ctrl+0'); await wait(200); const w3 = hit('row', 0).r[2];
  { const z = hits('size')[0]; await click({r: [z.r[0] + z.r[2] - 9, z.r[1] + z.r[3] / 2, 1, 1]}) } await wait(200); const k4 = LS('xico'), pn = hits('pane')[0]; xdo(`mousemove ${pn.r[0] + 200} ${pn.r[1] + 200} keydown ctrl click 5 keyup ctrl`); await wait(300); ok('side 11. the icons larger and smaller: Ctrl with +, - and 0, the slider, Ctrl and the wheel; kept where the page keeps it (bd95xico)', w1 > w0 && w2 < w0 && w3 == w0 && k1 == 125 && k2 == 80 && k4 == 300 && LS('xico') == 250, [w0, w1, w2, w3, k1, k2, k4, LS('xico')]);
  /* (with the page closed, as the icons' size: in Chromium mode it sends its whole copy of the account's records, over another program's; on the native desktop only what it changed) */
  await open(DOCS); await until(() => hits('sec').length > 2, 4000);
  await click(hits('sec')[1]); await until(() => (LS('xside') || []).length, 4000); const s1 = LS('xside'), g1 = hits('side').some(x => x.n == 'Notes.txt'); await click(hits('sec')[1]); await until(() => (LS('xside') || [1]).length == 0, 4000); await wait(300); ok('side 5. a section folds by its heading and is kept where the page keeps it (bd95xside); pressed again, open', JSON.stringify(s1) == '["Favourites"]' && !g1 && JSON.stringify(LS('xside')) == '[]' && hits('side').some(x => x.n == 'Notes.txt'), [s1, g1, LS('xside')]);
  // ---- an account that has a C:\ still (1.6.4's, not taken up into the home yet)
  await stop(); fs.mkdirSync(path.join(H, 'Drive C/PROGRAMS/OLD'), {recursive: true}); fs.writeFileSync(path.join(H, 'Drive C/.rudolf-cfold'), ''); state({}); await open('C:\\'); await until(() => hit('side', 'Rudolf OS (C:)'), 5000); { const e = lines('ent').map(x => x.split('|')[0]); ok('side 12. an account whose C:\\ is a folder of its own still: C:\\ and its place are there, as before', line('path') == 'C:' && line('at') == 'C:\\' && e.includes('📁 USERS') && e.includes('📁 PROGRAMS') && !!hit('side', 'Rudolf OS (C:)'), [line('path'), line('at'), e]) } await stop(); fs.rmSync(path.join(H, 'Drive C'), {recursive: true});
  { fs.mkdirSync(path.join(H, 'Drive C'), {recursive: true}); fs.writeFileSync(path.join(H, 'Drive C/.rudolf-cfold'), ''); fs.writeFileSync(path.join(H, 'Drive C/.app'), ''); await open('C:\\'); ok('side 13. ...and one whose Drive C holds hidden files alone has none', line('path') == HOME && !hit('side', 'Rudolf OS (C:)'), line('path')); await stop(); fs.rmSync(path.join(H, 'Drive C'), {recursive: true}) }
  sh(`touch -r '${at0}' '${H}'`); ok('side 14. nothing on the disk changed by any of it', treeSum() == sum);
}
async function shell() {
  const NAT = process.env.FX_NATIVE; if (!NAT) { console.log('SKIP shell: no rudolf-native (FX_NATIVE)'); return }
  { /* what it takes for a path, tried on the function itself */
    const s = fs.readFileSync(path.join(TOP, 'iso/sys/rudolf-native.c'), 'utf8'), f = (s.match(/static int fx_path_ok\(const char \*p\)[\s\S]*?\n\}\n/) || [''])[0], good = ['C:\\', 'C:\\a', 'C:\\USERS\\ANN\\a b.txt', 'C:\\..dots', 'C:\\日本.txt', 'C:\\a&b=c#d%2f'], no = ['', 'C:', 'c:\\a', '/etc/passwd', 'C:\\a/b', 'C:\\..', 'C:\\..\\x', 'C:\\a\\..\\b', 'C:\\.\\a', 'C:\\a\\\\b', 'C:\\a\\', 'C:\\\\a', 'C:\\a\x01', 'C:\\a\x7f', 'D:\\a', 'C:\\' + 'x'.repeat(5000)];
    const c = path.join(D, 'fxp.c'); fs.writeFileSync(c, '#include <glib.h>\n#include <string.h>\n#include <stdio.h>\n' + f + 'int main(int n, char **v) { for (int i = 1; i < n; i++) putchar(fx_path_ok(v[i]) ? 49 : 48); putchar(fx_path_ok("C:\\\\a\\xff") ? 49 : 48); return 0; }\n'); sh(`gcc -o '${c}.x' '${c}' $(pkg-config --cflags --libs glib-2.0)`);
    const o = cp.execFileSync(c + '.x', [...good, ...no]).toString(); ok('shell 1. the shell takes C:\\ paths of whole names only: no "..", no "/", no control character, no bytes that are no writing', o == '1'.repeat(good.length) + '0'.repeat(no.length + 1), o) }
  spec(); state({dm: 'light'}, {['bd95recent:' + ST.ACCT]: REC.slice(1)}); const sf = path.join(D, 'session'), ses = fs.readFileSync(sf); fs.writeFileSync(sf, JSON.stringify(Object.assign(JSON.parse(ses), {pk: KEYS.Ann.pk, fk: KEYS.Ann.fk})));   /* (the desktop's pages sign in with the session's keys, as on the computer; rudolf-files never asks for them) */
  const SN = path.join(D, 'natstate'), bin = path.join(D, 'bin'); fs.mkdirSync(bin, {recursive: true}); fs.copyFileSync(BIN, path.join(bin, 'rudolf-files')); fs.chmodSync(path.join(bin, 'rudolf-files'), 0o755); try { fs.unlinkSync(SF) } catch (e) {}
  const nl = k => { try { return fs.readFileSync(SN, 'utf8').split('\n').filter(x => x.startsWith(k)) } catch (e) { return [] } }, was = fs.existsSync(path.join(D, 'engine')); fs.writeFileSync(path.join(D, 'engine'), 'native');
  const run = async (on, what) => { const lg = fs.openSync(path.join(OUT, `shell-${on}.log`), 'w'), e = Object.assign(env0(), {RUDOLF_NATIVE_STATE: SN, RUDOLF_NATIVE_APPS_DIR: bin, RUDOLF_FILES_STATE: SF, XDG_CACHE_HOME: path.join(D, 'xc'), XDG_DATA_HOME: path.join(D, 'xd'), HOME: D}); if (on) e.RUDOLF_NATIVE_FILES = '1'; delete e.RUI_BASE; try { fs.unlinkSync(SN) } catch (x) {}
    const sp = cp.spawn(NAT, ['--size=1280x800', '--draw=soft', '--base=' + BASE], {env: e, stdio: ['ignore', lg, lg], cwd: D});
    try { await until(() => nl('signin').includes('signin 1'), 40000); await wait(1500); xdo(`type --delay 40 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return'); await until(() => nl('user').includes('user Ann'), 30000); await wait(3000); await what(() => fs.readFileSync(path.join(OUT, `shell-${on}.log`), 'utf8')) } finally { sp.kill(); await until(() => sp.exitCode != null || sp.signalCode != null, 5000) } };
  const apps = () => nl('client').map(x => (x.match(/ app=(\S+)/) || [])[1]).filter(Boolean);
  await run(0, async lg => { await until(() => nl('dicon').some(x => /Programs$/.test(x)), 30000); { const a = (nl('dicon').find(x => /Programs$/.test(x)) || '').split(' ').map(Number); xdo(`mousemove ${a[3] + 42} ${a[4] + 30} click --repeat 2 --delay 80 1`); await until(() => nl('client').some(x => /Home\/Programs/.test(x)), 40000); ok('shell 2a. the desktop\'s Programs icon opens the home\'s Programs in the page\'s File Explorer (it opened the home)', nl('client').some(x => /Home\/Programs/.test(x)), nl('client')); xdo('key alt+F4'); await until(() => !apps().includes('explorer'), 8000) }
    xdo('key super+e'); await until(() => apps().includes('explorer'), 40000); ok('shell 2. nothing opens rudolf-files yet: File Explorer is the page\'s on the native desktop', apps().includes('explorer') && !/native File Explorer/.test(lg()) && !fs.existsSync(SF), [apps(), lg().split('\n').slice(-4)]) });
  await run(1, async lg => { xdo('key super+e'); await until(() => line('path') == HOME && hits('side').length, 20000); ok('shell 3. with the tests\' switch it is started, with the account\'s home open', /native File Explorer/.test(lg()) && line('path') == HOME, [line('path'), lg().split('\n').slice(-4)]); await wait(1500);
    await click(hit('side', 'Documents')); await settled(DOCS); await wait(500); await click(hits('row').find(h => h.n == 'Notes.txt'), {n: 2}); const g = await until(() => nl('client').some(x => /Notes\.txt/i.test(x)), 40000); await wait(800); await shot('shell-notepad'); ok('shell 4. a double click on a .txt: its app has it open, by the page\'s own openPath', g, nl('client'));
    ok('shell 5. ...and it is among the account\'s recent files', await until(() => (lsv('bd95recent') || [])[0] == DOCS + '\\Notes.txt', 8000), lsv('bd95recent')) });
  await run(1, async lg => { xdo('key super+e'); await until(() => line('path') == HOME && hits('side').length, 20000); await wait(1500); await click(hit('side', 'Desktop')); await settled(HOME + '\\DESKTOP'); await until(() => lines('lnk').some(x => x.endsWith('|1')), 15000); const di = () => nl('dicon').map(x => x.split(' ').slice(7).join(' ').split('|')[0]), L = lines('lnk').map(x => x.split('|'));
    ok('shell 6. the Desktop folder lists what the shell has on the desktop but files, in the page\'s order, with their pictures', L.length > 10 && L.every(x => x[2] == '1') && L[0][0] == 'My Computer' && !L.some(x => /Plan|Work/.test(x[0])), [L, di()]); await shot('shell-desktop');
    await click(hit('link', 'Paint'), {b: 3}); await until(() => line('menu'), 3000); await wait(200); xdo('key --delay 60 Down Down Return'); const gone = await until(() => lines('lnk').length == L.length - 1, 40000); ok('shell 7. Remove from desktop: gone from the desktop, from the folder and from the account\'s list, by the page', gone && !lines('lnk').some(x => /Paint/.test(x)) && await until(() => (lsv('bd95deskhide') || []).includes('Paint'), 10000) && !nl('dicon').some(x => /Paint/.test(x)), [lines('lnk').length, L.length, lsv('bd95deskhide'), nl('dicon')]);
    /* (a second window writes the same file for the tests, and either may be the last to: the shell's own list of windows is asked. It is closed again before the first is used) */
    const link = {}; for (const n of ['Programs', 'Notepad']) link[n] = hit('link', n); await click(link.Programs, {n: 2}); ok('shell 8. Programs opens the home\'s Programs in a window of its own, as the page\'s icon does', await until(() => nl('client').some(x => /Home\/Programs$/.test(x)), 15000), nl('client')); await wait(800); await key('ctrl+w'); await wait(800);
    await click(link.Notepad, {n: 2}); ok('shell 9. a double click on Notepad: a Notepad window', await until(() => apps().includes('notepad'), 40000), apps()) });
  fs.writeFileSync(sf, ses); if (!was) fs.rmSync(path.join(D, 'engine'), {force: true}); try { sh("pkill -f '^" + bin + "/rudolf-files' || true") } catch (e) {}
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
  { const L = fs.readFileSync(path.join(TOP, 'iso/sys/rudolfd-winapi.h'), 'utf8').match(/WINAPI_FILES\[\] = \{([\s\S]*?)NULL/)[1], s = fs.readFileSync(path.join(TOP, 'iso/sys/apps/files.c'), 'utf8'), q = [...new Set([...s.matchAll(/"\/api\/([a-z/0-9-]+)/g)].map(m => m[1]))], no = q.filter(x => !L.includes('"' + x + '"')), post = [...s.matchAll(/(?:rui_post|rui_http\("POST",)\s*\(?"([^"]*)"/g)].map(m => m[1]);
    ok(`0b. rudolf-files asks only for what is on its own list (${q.join(', ')}), and posts only the orders kept (lsync)`, q.length > 4 && !no.length && post.join() == '/api/lsync', {no, post}) }
  if (only('look')) await look(); if (only('behave')) await behave(); if (only('big')) await big(); if (only('recent')) await recent(); if (only('odd')) await odd(); if (only('refuse')) await refuse(); if (only('desktop')) await desktop(); if (only('vision')) await vision(); if (only('side')) await side(); if (only('shell')) await shell(); if (only('memory')) await memory();
  await stop(); await BR.close(); if (LOOK.length) fs.writeFileSync(path.join(OUT, 'look.txt'), LOOK.join('\n') + '\n');
  { const e = errs.filter(x => !/volUpd|Failed to fetch/.test(x)); if (e.length) console.log('(the page\'s own errors: ' + [...new Set(e)].slice(0, 4).join(' / ') + ')') }
  console.log(`${R.filter(Boolean).length}/${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(async e => { console.log('FAIL the test itself: ' + (e.stack || e)); try { await stop() } catch (x) {} process.exit(1) });
