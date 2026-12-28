// 1.6.4 (the owner, 2026-12-14): File Explorer's "Import a folder…" and "Export selection to a folder…" showed only Chromium's
// "Access to local files on your machine is disabled by your administrator": they asked the browser's folder chooser, which
// Rudolf OS's policy (AllowFileSelectionDialogs false) refuses. picker26.js now stands in for it on Rudolf OS (rfPick's folder
// mode; the folder's handle reads and writes through rudolfd's fs/list, fs/read, fs/write and fs/mkdir). rudolfd stood in, with
// a small file system of its own.   node dirpick164_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 400) : '')) };
// the stand-in disk: path -> {dir} or {data: Buffer}
let FS = {}; const CALLS = [];
const reset = () => { FS = {'/home/rudolf/Downloads': {dir: 1}, '/home/rudolf/Documents': {dir: 1}, '/home/rudolf/Pictures': {dir: 1},
  '/home/rudolf/Downloads/trip': {dir: 1}, '/home/rudolf/Downloads/trip/notes.txt': {data: Buffer.from('hello from the disk')},
  '/home/rudolf/Downloads/trip/day1': {dir: 1}, '/home/rudolf/Downloads/trip/day1/plan.txt': {data: Buffer.from('walk')},
  '/home/rudolf/Downloads/out': {dir: 1}, '/home/rudolf/Downloads/loose.txt': {data: Buffer.from('x')}}; CALLS.length = 0 };
reset();
const parent = p => p.replace(/\/[^/]+$/, '');
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const qp = new URLSearchParams(qs || '');
  const body = []; q.on('data', c => body.push(c)); q.on('end', () => {
    const J = (o, st) => { s.writeHead(st || 200, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(f)) } }
    if (u == '/api/events/wait') return setTimeout(() => J({ok: true, events: ''}), 20000);
    const p = qp.get('path');
    if (u.startsWith('/api/fs/')) CALLS.push(u.slice(8) + ' ' + p + (qp.get('part') != null ? ' part=' + qp.get('part') + (qp.get('final') ? ' final' : '') : ''));
    if (u == '/api/fs/list') { if (!FS[p] || !FS[p].dir) return J({ok: false, error: 'not found'}, 404);
      return J({ok: true, items: Object.keys(FS).filter(k => parent(k) == p).map(k => ({name: k.split('/').pop(), dir: !!FS[k].dir, size: FS[k].data ? FS[k].data.length : 0, mtime: 1}))}) }
    if (u == '/api/fs/read') { if (!FS[p] || !FS[p].data) return J({ok: false}, 404); s.writeHead(200); return s.end(FS[p].data) }
    if (u == '/api/fs/mkdir') { if (!FS[parent(p)]) return J({ok: false}, 404); FS[p] = {dir: 1}; return J({ok: true}) }
    if (u == '/api/fs/write') { if (/\/ro\//.test(p)) return J({ok: false, error: 'This place is read only.'}, 403); if (!FS[parent(p)]) return J({ok: false, error: 'no folder'}, 404);
      const b = Buffer.concat(body); const part = qp.get('part');
      if (part == null || part == '0') FS[p] = {data: b}; else FS[p] = {data: Buffer.concat([FS[p].data, b])}; return J({ok: true, size: FS[p].data.length}) }
    if (u == '/api/disks') return J({ok: true, disks: []});
    if (u.startsWith('/api/')) return J({ok: true});
    s.writeHead(404); s.end() }) }).listen(8641, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function open(b, lite) {
  const p = await b.newPage({viewport: {width: 1280, height: 800}}); const errs = []; p.on('pageerror', e => errs.push(e.message));
  let chooser = 0; p.on('filechooser', () => chooser++);
  // Lite (WebKit) has no showDirectoryPicker of its own: taken away before the page's scripts
  if (lite) await p.addInitScript(() => { delete window.showDirectoryPicker; try { delete Window.prototype.showDirectoryPicker } catch (e) {} });
  await p.goto('http://127.0.0.1:8641/'); await p.waitForFunction(() => typeof rfPick == 'function' && typeof explorer == 'function', null, {timeout: 30000});
  await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }) });
  return {p, errs, chooser: () => chooser};
}
// File Explorer at C:\TEST (a folder of the page's own), with one file in it
async function explorerAt(p) {
  await p.evaluate(() => { const c = node(['C:']); c.TEST = {'HELLO.TXT': 'hello from C', 'SUB': {'DEEP.TXT': 'deep'}}; fsSave(); explorer(['C:', 'TEST']) });
  await p.waitForSelector('.win .xb'); await wait(300);
}
/* (1.6.5 Part 18, item 2: out of the sidebar, into the ⋯ menu; the export is Copy out to… there) */
const EXPORT = 'Copy out to…', IMPORT = 'Import a folder…';
const more = async p => { await p.locator('.win .xmore').last().click(); await p.waitForSelector('.ctx.cmenu') };
const has = async (p, t) => { await more(p); const n = await p.locator('.ctx.cmenu .cmi', {hasText: t}).count(); await p.keyboard.press('Escape'); return n > 0 };
const pick = async (p, t) => { await more(p); await p.locator('.ctx.cmenu .cmi', {hasText: t}).click() };
async function choose(p, folder, how) {
  await p.waitForSelector('.rfpick .rfplaces button'); await p.locator('.rfpick .rfplaces button', {hasText: 'Downloads'}).click();
  await p.waitForSelector('.rfpick .pkr'); if (how == 'cancel') return p.locator('.rfpick .rfcancel').click();
  await p.locator('.rfpick .pkr', {hasText: folder}).click(); await p.locator('.rfpick .rfok').click(); await wait(800);
}
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  // ---- Chromium
  let {p, errs, chooser} = await open(b);
  ok('1. on Rudolf OS the folder chooser is Rudolf\'s own (not Chromium\'s, which the policy refuses)', await p.evaluate(() => !!(window.showDirectoryPicker && showDirectoryPicker.rf)));
  await explorerAt(p);
  ok('2. File Explorer offers the folder import and the export, in its ⋯ menu', await has(p, IMPORT) && await has(p, EXPORT));
  await pick(p, IMPORT);
  await p.waitForSelector('.rfpick');
  const t3 = await p.evaluate(() => ({h: document.querySelector('.rfpick h3').textContent, ok: document.querySelector('.rfpick .rfok').textContent}));
  ok('3. Import opens Rudolf\'s picker in folder mode ("Choose a folder", "Choose this folder")', t3.h == 'Choose a folder' && t3.ok == 'Choose this folder', t3);
  await p.locator('.rfpick .rfplaces button', {hasText: 'Downloads'}).click(); await p.waitForSelector('.rfpick .pkr');
  const rows = await p.locator('.rfpick .pkr').allTextContents();
  ok('4. only folders are listed (no loose.txt)', rows.some(r => /trip/.test(r)) && rows.some(r => /out/.test(r)) && !rows.some(r => /loose/.test(r)), rows);
  await p.locator('.rfpick .pkr', {hasText: 'trip'}).click(); await p.locator('.rfpick .rfok').click();
  await p.waitForFunction(() => { const t = node(['C:', 'TEST', 'TRIP']); return t && t['NOTES.TXT'] && t.DAY1 && t.DAY1['PLAN.TXT'] }, null, {timeout: 8000}).catch(() => {});
  const imp = await p.evaluate(() => { const t = node(['C:', 'TEST', 'TRIP']) || {}; return {n: t['NOTES.TXT'], d: (t.DAY1 || {})['PLAN.TXT']} });
  ok('5. Import copies the folder, its files and its sub-folders into C:\\TEST\\TRIP', imp.n == 'hello from the disk' && imp.d == 'walk', imp);
  ok('6. what was read was inside the folder chosen only', CALLS.filter(c => /^read /.test(c)).every(c => /^read \/home\/rudolf\/Downloads\/trip\//.test(c)) && CALLS.some(c => /^read .*plan\.txt/.test(c)), CALLS);
  // export: select HELLO.TXT and SUB
  CALLS.length = 0;
  const sel = await p.evaluate(() => { const rows = [...document.querySelectorAll('.win')].pop().querySelectorAll('[data-n]'); return [...rows].map(r => r.dataset.n) });
  for (const n of ['HELLO.TXT', 'SUB']) await p.locator(`.win [data-n="${n}"]`).last().click({modifiers: n == 'SUB' ? ['Control'] : []});
  await pick(p, EXPORT);
  await choose(p, 'out');
  await wait(500);
  ok('7. Export writes the selection into the folder chosen (a file and a folder with its file)', FS['/home/rudolf/Downloads/out/hello.txt'] && FS['/home/rudolf/Downloads/out/hello.txt'].data.toString() == 'hello from C' &&
    FS['/home/rudolf/Downloads/out/SUB'] && FS['/home/rudolf/Downloads/out/SUB'].dir && FS['/home/rudolf/Downloads/out/SUB/deep.txt'] && FS['/home/rudolf/Downloads/out/SUB/deep.txt'].data.toString() == 'deep', {sel, calls: CALLS, keys: Object.keys(FS)});
  ok('8. everything written was inside the folder chosen', CALLS.filter(c => /^(write|mkdir) /.test(c)).length >= 3 && CALLS.filter(c => /^(write|mkdir) /.test(c)).every(c => /^(write|mkdir) \/home\/rudolf\/Downloads\/out\//.test(c)), CALLS);
  // cancel
  const before = JSON.stringify(Object.keys(FS)); CALLS.length = 0;
  await pick(p, IMPORT); await choose(p, null, 'cancel'); await wait(400);
  const msg9 = await p.evaluate(() => [...document.querySelectorAll('.win')].pop().textContent);
  ok('9. Cancel: the picker closes, nothing is read or written, no error is said', !await p.locator('.rfpick').count() && JSON.stringify(Object.keys(FS)) == before && !CALLS.some(c => /^(read|write|mkdir) /.test(c)) && !/not allowed/.test(msg9));
  // the handle itself
  const h = await p.evaluate(async () => {
    const r = {}; const d = rfDirHandle('/home/rudolf/Downloads/out', 'out');
    for (const x of ['..', '.', 'a/b', '']) { try { await d.getFileHandle(x, {create: true}); r[x] = 'allowed' } catch (e) { r[x] = e.name } }
    try { await d.getFileHandle('missing.txt'); r.missing = 'found' } catch (e) { r.missing = e.name }
    try { await d.getFileHandle('SUB'); r.kind = 'file' } catch (e) { r.kind = e.name }
    const big = new Uint8Array(9 * 1048576 + 5); big[big.length - 1] = 7;
    const fh = await d.getFileHandle('big.bin', {create: true}); const w = await fh.createWritable(); await w.write(new Blob([big])); await w.close();
    r.back = (await (await d.getFileHandle('big.bin')).getFile()).size;
    return r });
  ok('10. a name with "/", "." or ".." is refused before anything is asked', ['..', '.', 'a/b', ''].every(x => h[x] == 'TypeError'), h);
  ok('11. a missing file is NotFoundError; a folder asked for as a file is TypeMismatchError', h.missing == 'NotFoundError' && h.kind == 'TypeMismatchError', h);
  ok('12. a file over 8 MB is written in pieces, and reads back whole', CALLS.filter(c => /^write .*big\.bin part=/.test(c)).length == 2 && CALLS.some(c => /big\.bin part=8388608 final/.test(c)) && h.back == 9 * 1048576 + 5, {calls: CALLS.filter(c => /big/.test(c)), h});
  // a place rudolfd refuses: the reason is said
  FS['/home/rudolf/Downloads/ro'] = {dir: 1};
  CALLS.length = 0; await p.evaluate(() => { window.__said = []; const st = [...document.querySelectorAll('.win .stat')].pop();
    new MutationObserver(() => window.__said.push(st.textContent)).observe(st, {childList: true, characterData: true, subtree: true}) });
  await pick(p, EXPORT); await choose(p, 'ro'); await wait(600);
  const say13 = await p.evaluate(() => (window.__said || []).join(' | '));
  ok('13. a folder rudolfd will not write to: File Explorer says rudolfd\'s reason', /read only/.test(say13), {said: say13.slice(-300), calls: CALLS});
  ok('14. Chromium\'s own chooser never opened', chooser() == 0);
  ok('15. no page errors (Chromium)', !errs.length, errs);
  await p.close();
  // ---- Lite: no showDirectoryPicker of the browser's
  ({p, errs, chooser} = await open(b, true));
  ok('16. Lite (no chooser of the browser\'s): Rudolf\'s stands in, so File Explorer offers the two items as on Chromium', await p.evaluate(() => !!(window.showDirectoryPicker && showDirectoryPicker.rf)) && (await explorerAt(p), await has(p, IMPORT)));
  reset(); await pick(p, IMPORT); await choose(p, 'trip');
  ok('17. Lite: Import works the same', await p.evaluate(() => { const t = node(['C:', 'TEST', 'TRIP']) || {}; return t['NOTES.TXT'] == 'hello from the disk' }));
  ok('18. no page errors (Lite)', !errs.length, errs);
  await p.close();
  // ---- the native desktop's windows keep the native shell's chooser
  const one = fs.readFileSync(path.join(__dirname, '../../../desktop/oneapp59.js'), 'utf8');
  ok('19. Native: the shell\'s folder dialog still takes over from Rudolf\'s stand-in in its windows', /if\(ONEAPP&&oaNative\(\)&&\(!window\.showDirectoryPicker\|\|window\.showDirectoryPicker\.rf\)\)/.test(one));
  ok('20. the policy stays: AllowFileSelectionDialogs false', JSON.parse(fs.readFileSync(path.join(__dirname, '../../sys/root/etc/chromium/policies/managed/rudolf.json'), 'utf8')).AllowFileSelectionDialogs === false);
  await b.close(); srv.close();
  const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
