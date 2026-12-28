// 1.6.5 (desktop/winec165.js; the owner's ThinkPad, 2026-12-26): Wine's own C: drive in File Explorer, and where a Windows shortcut leads in
// its Properties; an administrator's places of the disk (the home's own hidden files, its locked ones too: hid165_t.js). The desktop page with a stand-in rudolfd whose fs/... answer as rudolfd's do (fsuser164_t.sh has the real ones).
//   node winec165_t.js [CHROME]   (build iso/www first; port 8693)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWWDIR || path.join(__dirname, '../../../iso/www'), PORT = 8693;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
const ROOT = '/home/acct1002/.wine/drive_c', TREE = {users: {rudolf: {StarportGE: {'Launcher.exe': 5, 'unins000.exe': 7, data: {'a.ogg': 9}}}}, windows: {}, 'Program Files': {}};
let WINE = true, ADMIN = true; const LOG = [], HOME = '/home/acct1002', DISK = '/persist', BOOT = '/live/media';
// what all=1 gives (rudolfd's answers: fsuser164_t.sh 36 to 41)
const ALL = {[DISK]: [['ai', 1], ['etc', 1, 'secret'], ['debian', 1]], [DISK + '/ai']: [['model.bin', 0], ['.hidden', 0], ['notes.txt', 0]], [BOOT]: [['bzImage', 0]]};
const at = p => p == ROOT ? TREE : p.startsWith(ROOT + '/') ? p.slice(ROOT.length + 1).split('/').reduce((o, k) => o && o[k], TREE) : undefined;
const srv = http.createServer((q, s) => { const U = new URL(q.url, 'http://x'), u = U.pathname, P = U.searchParams.get('path'); q.resume();
	const j = (v, c) => { s.writeHead(c || 200, {'content-type': 'application/json'}); s.end(JSON.stringify(v)) };
	if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"x",base:"",boot:"uefi",media:"disk",live:0,recovery:0}</script>')) }
	if (u == '/api/events/wait') return setTimeout(() => j({ok: true, events: []}), 20000);
	const all = U.searchParams.get('all'); if (u.startsWith('/api/fs/')) LOG.push(q.method + ' ' + u.slice(5) + (P ? ' ' + P : '') + (all ? ' all' : ''));
	if (all && u == '/api/fs/list') return ALL[P] ? j({ok: true, items: ALL[P].map(([name, dir, bad]) => Object.assign({name, dir: !!dir, size: 5, mtime: 1.7e12}, bad ? {bad, size: 0, mtime: 0} : {}))}) : j({ok: false, error: 'no such folder'}, 404);
	if (all && u == '/api/fs/read') { s.writeHead(200, {'content-type': 'application/octet-stream'}); return s.end('conf!') }
	if (u == '/api/fs/places') return j({ok: true, who: 'account', places: [{path: '/home/acct1002', kind: 'home', write: true}, ...(WINE ? [{path: ROOT, kind: 'wine', write: true}] : []), ...(ADMIN ? [{path: DISK, kind: 'disk', write: false}, {path: BOOT, kind: 'boot', write: false}] : [])], others: []});
	if (u == '/api/fs/list') { const o = at(P); return o && typeof o == 'object' ? j({ok: true, items: Object.keys(o).map(k => ({name: k, dir: typeof o[k] == 'object', size: +o[k] || 0, mtime: 1}))}) : j({ok: false, error: 'no such folder'}, 404) }
	if (u.startsWith('/api/')) return j({ok: true, items: [], disks: [], drives: [], apps: []});
	const f = path.join(WWW, path.normalize(u)); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200, {'content-type': /\.m?js$/.test(f) ? 'text/javascript' : 'application/octet-stream'}); return s.end(fs.readFileSync(f)) } s.writeHead(404); s.end() }).listen(PORT, '127.0.0.1');
// a shortcut as Wine writes it: the header, an IDList, LinkInfo with a volume and the local path (one byte a letter), then the arguments
function lnk(p, o) { o = o || {}; const h = Buffer.alloc(76); h.writeUInt32LE(76, 0); Buffer.from('0114020000000000c000000000000046', 'hex').copy(h, 4); h.writeUInt32LE((o.noinfo ? 1 : 3) | 128, 20);
	const id = Buffer.concat([Buffer.from([6, 0, 4, 0, 31, 80, 0, 0])]), vol = Buffer.alloc(17); vol.writeUInt32LE(17, 0); vol.writeUInt32LE(3, 4); vol.writeUInt32LE(16, 12);
	const s = Buffer.from(p + '\0', 'latin1'), hs = o.uni ? 36 : 28, w = o.uni ? Buffer.from(o.uni + '\0', 'utf16le') : Buffer.alloc(0), li = Buffer.alloc(hs), n = hs + 17 + s.length + 1 + (w.length ? w.length + 2 : 0);
	li.writeUInt32LE(n, 0); li.writeUInt32LE(hs, 4); li.writeUInt32LE(1, 8); li.writeUInt32LE(hs, 12); li.writeUInt32LE(hs + 17, 16); li.writeUInt32LE(hs + 17 + s.length, 24);
	if (o.uni) { li.writeUInt32LE(hs + 17 + s.length + 1, 28); li.writeUInt32LE(n - 2, 32) }
	return 'data:application/octet-stream;base64,' + Buffer.concat([h, id, ...(o.noinfo ? [] : [li, vol, s, Buffer.from([0]), w, w.length ? Buffer.alloc(2) : Buffer.alloc(0)]), Buffer.from('\0\0\0\0')]).toString('base64') }
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
	const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1366, height: 768}}); p.setDefaultTimeout(15000); const errs = []; p.on('pageerror', e => errs.push(e.message));
	try {
		await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => typeof explorer == 'function' && typeof fileProps == 'function' && FSLOADED && fs['C:'], null, {timeout: 30000});
		await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); USER = USER || ACCTS[0]; wins.slice().forEach(w => w.close(true)); window.W1 = explorer() });
		const row = '.wineside[data-lab^="Wine"]'; await p.waitForSelector(row);
		const s1 = await p.evaluate(() => { const L = [...document.querySelectorAll('.xsi')].map(x => x.dataset.lab), i = L.findIndex(x => /Wine/.test(x)); return {L: L.slice(i - 2, i + 1), n: L.filter(x => /Wine/.test(x)).length, sec: document.querySelector('.wineside').parentNode.dataset.sec, side: [...document.querySelectorAll('.wineside')].map(x => x.dataset.lab)} });
		ok('1. This computer lists Wine\'s C: drive once, under Rudolf OS (C:) and Programs, then the disk and the start-up files; the home with its hidden files is no place of its own any more', s1.n == 1 && s1.side.join() == 'Wine’s C: drive,This disk,Start-up files' && s1.L[0] == 'Rudolf OS (C:)' && s1.L[1] == 'Programs' && s1.sec == 'This computer', s1);
		await p.click(row); await p.waitForFunction(() => [...document.querySelectorAll('.xc tr[data-k]')].some(x => x.dataset.k == 'R:users'));
		const names = () => p.evaluate(() => [...document.querySelectorAll('.xc tr[data-k]')].map(x => x.dataset.k.slice(2)));
		ok('2. opened: its folders, and the row marked as the one shown', (await names()).join() == 'Program Files,users,windows' && await p.evaluate(() => document.querySelector('.wineside').classList.contains('on')), await names());
		for (const d of ['users', 'rudolf', 'StarportGE']) { await p.dblclick(`.xc tr[data-k="R:${d}"]`); await wait(400) }
		ok('3. down to the program', (await names()).includes('Launcher.exe') && await p.evaluate(() => document.querySelectorAll('.wineside').length) == 3, await names());
		await p.screenshot({path: process.env.SHOT || '/tmp/winec165-1.png'});
		await p.evaluate(() => wins.slice().forEach(w => w.close(true)));
		const props = v => p.evaluate(v => { wins.slice().forEach(w => w.close(true)); let o = fs; homePath('DESKTOP').forEach(x => { if (!o[x]) o[x] = {}; o = o[x] }); o['Starport GE.lnk'] = v; fileProps(homePath('DESKTOP').concat('Starport GE.lnk')) }, v);
		const said = () => p.evaluate(() => { const c = document.querySelector('.lnkto'), r = c && c.closest('tr'); return c && {l: r.cells[0].textContent, t: c.innerText, i: r.rowIndex, b: [...document.querySelectorAll('.pact button')].map(x => x.textContent)} });
		await props(lnk('C:\\users\\rudolf\\STARPORTGE\\Launcher.exe')); await p.waitForFunction(() => [...document.querySelectorAll('.pact button')].some(x => x.textContent == 'Open its folder')); const a = await said();
		ok('4. Properties of its shortcut: "Leads to", the program, and that it is in Wine\'s C:', a.l == 'Leads to' && a.i == 1 && a.t.startsWith('C:\\users\\rudolf\\STARPORTGE\\Launcher.exe') && /in Wine’s C: drive/.test(a.t) && !/not there/.test(a.t), a);
		await wait(700); await p.screenshot({path: '/tmp/winec165-2.png'});
		await p.click('.pact button:has-text("Open its folder")'); await p.waitForFunction(() => [...document.querySelectorAll('.xc tr[data-k]')].some(x => x.dataset.k == 'R:Launcher.exe'));
		ok('5. "Open its folder": that folder in File Explorer, its name as it is on the disk', (await names()).join() == 'data,Launcher.exe,unins000.exe', await names());
		await props(lnk('C:\\users\\rudolf\\Gone\\Play.exe')); await p.waitForFunction(() => /not there any more/.test((document.querySelector('.lnkto') || {}).innerText || '')); const g = await said();
		ok('6. a program that is gone: said, with the nearest folder still there', g.b.includes('Open its folder'), g);
		await props(lnk('C:\\x.exe', {uni: 'C:\\Spiele\\Übung\\游戏.exe'})); await wait(400); ok('7. a path in other letters', (await said()).t.startsWith('C:\\Spiele\\Übung\\游戏.exe'), await said());
		const bad = []; const good = Buffer.from(lnk('C:\\a\\b.exe').split(',')[1], 'base64');
		for (let i = 0; i < 400; i++) { const z = Buffer.from(good.subarray(0, i % 3 ? good.length : i % good.length)); for (let k = 0; k < 4 && z.length; k++) z[(i * 31 + k * 17) % z.length] = (i * 7 + k * 91) & 255; bad.push('data:x;base64,' + z.toString('base64')) }
		const t0 = Date.now(), r8 = await p.evaluate(v => v.map(x => { const r = lnkTarget(x); return typeof r == 'string' && (r == '' || /^[a-z]:\\[^\x00-\x1f]*$/i.test(r)) }).every(Boolean), bad);
		await props('data:x;base64,AAAA'); const h1 = (await said()).t; await props(lnk('', {noinfo: 1})); const h2 = (await said()).t; await props('<b>text</b>'); const h3 = (await said()).t;
		ok('8. a broken shortcut, one that names no file, text called .lnk: said so, nothing thrown; 400 spoiled ones read safely', r8 && Date.now() - t0 < 5000 && [h1, h2, h3].every(x => x == 'The shortcut does not say'), [r8, h1, h2, h3]);
		const shown = () => p.evaluate(() => ({r: [...document.querySelectorAll('.xc tr[data-k]')].map(x => x.dataset.k.slice(2) + (/🔒/.test(x.cells[0].textContent) ? ' LOCK' : '')), bar: (document.querySelector('.disk165') || {}).textContent || '', b: [...document.querySelectorAll('.xrb button')].filter(x => x.offsetParent).map(x => x.className)}));
		const side = async l => { await p.click(`.wineside[data-lab="${l}"]`); await p.waitForSelector('.disk165'); await wait(300); return shown() };
		await p.evaluate(() => { wins.slice().forEach(w => w.close(true)); explorer() }); await p.waitForSelector('.wineside'); LOG.length = 0;
		const h = await side('This disk');
		ok('9. "This disk": everything, a lock on what is secret, a line saying what it is; nothing that changes anything', h.r.join() == 'ai,debian,etc LOCK' && /spare copies of the system/.test(h.bar) && /🔒/.test(h.bar) && h.b.join() == 'rup,rim', h);
		await p.screenshot({path: '/tmp/winec165-3.png'});
		await p.dblclick('.xc tr[data-k="R:etc"]'); await wait(300); await p.waitForSelector('.xc tr[data-k]', {timeout: 10000}).catch(() => 0);   // (the list is read and drawn again: on a busy machine later than 300 ms)
		const n9 = await shown(), say = await p.evaluate(() => document.body.innerText.includes('Hidden for security: passwords'));
		await p.dblclick('.xc tr[data-k="R:ai"]'); await wait(500); const c10 = await shown();
		ok('10. the secret one does not open, and says why; the other does', n9.r.join() == h.r.join() && say && c10.r.join() == '.hidden,model.bin,notes.txt', [n9.r, say, c10.r]);
		await p.click('.xc tr[data-k="R:notes.txt"]'); await p.click('.xrb .rim'); await p.waitForFunction(() => { const d = node(downloadsPath()); return d && Object.keys(d).some(k => /^notes\.txt$/i.test(k)) });
		ok('11. a file copied out of there, into Downloads', LOG.includes('GET fs/read ' + DISK + '/ai/notes.txt all'), LOG);
		const d2 = await side('Start-up files');
		ok('12. "Start-up files"', d2.r.join() == 'bzImage' && d2.b.join() == 'rup,rim', d2);
		ok('13. only looked at: nothing written, moved or deleted, and never followed (fs/watch)', !LOG.some(x => /^POST fs\/(write|delete|move|trash|mkdir|copy)/.test(x)), LOG);
		const q14 = await p.evaluate(a => a.map(disk165Q), ['fs/list?path=' + encodeURIComponent(ROOT), 'fs/list?path=%2Fmedia%2Fsdb1', 'fs/list?path=%2Fpersistent', 'fs/write?path=' + encodeURIComponent(HOME + '/x'), 'home/list?path=%2Fpersist', 'fs/list?path=' + encodeURIComponent(HOME), 'fs/read?path=' + encodeURIComponent(DISK + '/a&all=1'), 'fs/list?path=%E0%A4%A']);
		ok('14. every other request is as it was, one of the home\'s own folders too', q14.every((x, i) => i == 6 ? x.endsWith('&all=1') : !/all=1$/.test(x)), q14);
		ADMIN = false; WINE = false; await p.evaluate(() => { WINEC.uid = 0; wins.slice().forEach(w => w.close(true)); explorer() }); await wait(900); const s15 = await p.evaluate(() => [...document.querySelectorAll('.wineside')].map(x => x.dataset.lab));
		ok('15. a standard account without Wine: none of them', !s15.length, s15);
		WINE = false; await p.evaluate(() => { WINEC.p = null; wins.slice().forEach(w => w.close(true)); explorer() }); await wait(900);
		ok('16. an account without Wine: no such row', await p.evaluate(() => !document.querySelector('.wineside[data-lab^="Wine"]') && !!document.querySelector('.xsi')));
		WINE = true; await p.evaluate(() => { WINEC.p = null; wins.slice().forEach(w => w.close(true)); window.U0 = USER; USER = {n: 'Guest', r: 'guest'}; explorer() }); await wait(900);
		ok('17. none of them for Guest', await p.evaluate(() => { const r = !document.querySelector('.wineside'); USER = U0; return r }));
		ok('18. no error on the page', !errs.length, errs);
	} catch (e) { ok('all of it ran', false, String(e.stack || e)) }
	await b.close(); srv.close(); console.log(`${R.filter(Boolean).length}/${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1) })();
