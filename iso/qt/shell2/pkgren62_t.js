// pkgren62.js (1.6.2): a renamed Library package (Ember Reach became Rifthelm, the owner 2026-12-05). rpk swaps the
// packages (iso/qt/host/pkgrename62_t.sh); here the desktop: a game's save kept under the old package (and its old game
// id) is moved to the new package the first time its game loads; only the Library's own package that names the old
// one in its PKGINFO, never a developer's app or another package; pins and desktop icons follow; the App Store shows
// the old package's update as its new name. The desktop page with a stand-in rudolfd.
//   node pkgren62_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../www'), PORT = 8687;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 300) : '')) };
const LIB = 'https://merciless146.github.io/rudolfos-library';
const pk = (name, o) => Object.assign({name, version: '1.0', kind: 'webapp', title: name, summary: 's', icon: '🎮', license: 'MIT', entry: 'www/index.html', mounted: true, signed: 'library'}, o);
const M = {inst: {
	'rudolf-new': pk('rudolf-new', {title: 'Rifthelm', version: '0.9.0', replaces: 'rudolf-old'}),
	'rudolf-other': pk('rudolf-other', {title: 'Other'}),
	'alex-thief': pk('alex-thief', {signed: 'developer', replaces: 'rudolf-gone'}),
	'rudolf-left': pk('rudolf-left', {title: 'Ember Reach', version: '0.8.2', update: '0.9.0', renamed: 'rudolf-new', renamedTitle: 'Rifthelm'})}};
const status = () => ({ok: true, persistent: true, keys: 1, sources: [{loc: LIB, type: 'web', ok: true, library: true, count: 1}], installed: Object.values(M.inst), available: []});
const api = a => a == 'pkg/status' ? status() : a == 'job' ? {ok: true, running: false, status: 0, log: ''} : a == 'system' ? {ok: true} : {ok: true};
/* a package's page: asks the desktop for its save (game id and old ids from the query) and shows what it got */
const GAME = `<!doctype html><script>const q=new URLSearchParams(location.search);addEventListener('message',e=>{if(e.data&&e.data.op=='reply')document.title='got:'+JSON.stringify(e.data.data)});
parent.postMessage({rudolfGame:1,op:'load',id:1,game:q.get('g'),formerly:q.get('f')?q.get('f').split(','):undefined},'*')</script>`;
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
	q.on('data', () => {}); q.on('end', () => {
		if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
			return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
		if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200, {'content-type': 'application/json'}); s.end('{"ok":true,"events":[]}') }, 20000);
			s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(api(u.slice(5)))) }
		if (/^\/pkg\/[a-z0-9-]+\/www\/g\.html$/.test(u)) { s.writeHead(200, {'content-type': 'text/html'}); return s.end(GAME) }
		s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
	const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
	const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
	try {
		await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => window.__pkgren62 && window.__games58 && typeof fs != 'undefined' && fs['C:'], null, {timeout: 30000});
		await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); USER = USER || ACCTS[0]; wins.slice().forEach(w => w.close()) });
		/* saves under the old names, a pin and a desktop icon of the old package */
		await p.evaluate(async () => {
			await kvSet(gameKey('rudolf-old', 'ember-reach'), {pilot: 'Vega'}); await kvSet(gameKey('rudolf-old', 'ember-reach-2'), {pilot: 'Orin'});
			await kvSet(gameKey('rudolf-gone', 'loot'), {gold: 9}); await kvSet(gameKey('rudolf-new', 'other-game'), {x: 1}); await kvSet(gameKey('rudolf-old', 'side'), {y: 2});
			svj(pinsK(), ['explorer', 'pkg:rudolf-old', 'settings']); svj(DESKADD(), ['pkg:rudolf-old']); svj(cellKey(), Object.assign(ld(cellKey(), {}), {'app:pkg:rudolf-old': [3, 4]}));
			await pkgStatus(true) });
		const frame = async (pkg, g, f, dev) => { await p.evaluate(([pkg, g, f, dev]) => { const x = document.createElement('iframe'); x.id = 'f' + Math.random().toString(36).slice(2); x.className = 'tf'; if (dev) { x.dataset.dev = '1'; x.dataset.grants = 'saves' }
			x.src = '/pkg/' + pkg + '/www/g.html?g=' + g + (f ? '&f=' + f : ''); document.body.appendChild(x) }, [pkg, g, f, dev]);
			await wait(900); return p.evaluate(() => { const fs = [...document.querySelectorAll('iframe.tf')]; const x = fs[fs.length - 1]; try { return x.contentDocument.title } catch (e) { return 'cross' } }) };
		const has = (pkg, g) => p.evaluate(async ([pkg, g]) => (await kvGet(gameKey(pkg, g))) !== undefined, [pkg, g]);
		let t = await frame('rudolf-new', 'rifthelm', 'ember-reach');
		ok('1. the renamed game\'s first load gets the save it had under the old package and old game id', t == 'got:{"pilot":"Vega"}', t);
		ok('2. ...moved: now under the new package and game id, gone from the old', await has('rudolf-new', 'rifthelm') && !(await has('rudolf-old', 'ember-reach')));
		t = await frame('rudolf-new', 'rifthelm-2', 'ember-reach-2');
		ok('3. each save slot moves with its own id', t == 'got:{"pilot":"Orin"}', t);
		t = await frame('rudolf-new', 'rifthelm', 'ember-reach');
		ok('4. the next load reads the new place (the same save)', t == 'got:{"pilot":"Vega"}', t);
		t = await frame('rudolf-other', 'side');
		ok('5. another Library package does not get the old package\'s saves', t == 'got:null' && await has('rudolf-old', 'side'), t);
		t = await frame('alex-thief', 'loot');
		ok('6. a developer\'s package that says it replaces one gets nothing of it', t == 'got:null' && await has('rudolf-gone', 'loot'), t);
		t = await frame('rudolf-new', 'side', '', true);
		ok('7. a developer\'s app frame (devmode) never reads another package\'s saves, even under a renaming package\'s name', t == 'got:null' && await has('rudolf-old', 'side'), t);
		t = await frame('rudolf-new', 'fresh', 'nothing-here');
		ok('8. nothing anywhere: an empty save, as before', t == 'got:null', t);
		const apps = await p.evaluate(() => ({pins: ld(pinsK(), []), desk: ld(DESKADD(), []), cell: ld(cellKey(), {})['app:pkg:rudolf-new'], old: ld(cellKey(), {})['app:pkg:rudolf-old']}));
		ok('9. the taskbar pin and the desktop icon follow the new name, where they stood', JSON.stringify(apps.pins) == JSON.stringify(['explorer', 'pkg:rudolf-new', 'settings']) && JSON.stringify(apps.desk) == '["pkg:rudolf-new"]' && JSON.stringify(apps.cell) == '[3,4]' && !apps.old, apps);
		const pinShown = await p.evaluate(() => [...document.querySelectorAll('#pins .pin, .pin')].some(x => x.dataset.k == 'pkg:rudolf-new'));
		ok('10. ...and the pin is on the taskbar', pinShown);
		await p.evaluate(() => pkgApp()); await wait(1500);
		const row = await p.evaluate(() => { const r = [...document.querySelectorAll('.pkrow')].find(x => /Ember Reach/.test(x.textContent)); return r ? r.innerText : null });
		ok('11. Packages shows the old package\'s update as its new name', row && /0\.8\.2 → Rifthelm 0\.9\.0/.test(row) && /Update/.test(row), row);
		ok('12. no errors', !errs.length, errs);
	} catch (e) { ok('error', false, e.stack) }
	await b.close(); srv.close();
	console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
