// games58.js (1.6.4; the owner, 2026-12-15: Rifthelm's mouse flight did not hide the pointer, and Flashpoint's battles never
// held the mouse, on the Chromium desktop): the game kit's "lock" and "unlock", answered by having the shell capture the pointer
// for the asking game (shellLock, as for Quake), and the shell's movement, buttons and wheel sent on to that game's frame.
// The desktop page with a stand-in rudolfd and a stand-in shell (SHELL; shellAsk answers the capture; the shell's relay is
// played by calling the handlers it was given, as shell26.js's listener does); a game's package frame (sandboxed, at
// /pkg/NAME/www/) that sends the game kit's messages, and, when a rudolfos-library checkout with the game kit 1.7.0 is next to
// this repository (or at RUDOLFOS_LIBRARY), the kit's own stand-in for requestPointerLock.
//   node gamelock164_t.js [CHROME]   (build iso/www/index.html first; port 8853)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), KIT = path.join(process.env.RUDOLFOS_LIBRARY || path.join(ROOT, '../rudolfos-library'), 'lib/gamekit/gamekit.js');
const KIT171 = fs.existsSync(KIT) && /RG\.wantKeys = /.test(fs.readFileSync(KIT, 'utf8'));
const KIT17 = fs.existsSync(KIT) && (/version: '(\d+)\.(\d+)/.exec(fs.readFileSync(KIT, 'utf8')) || []).slice(1).map(Number).reduce((a, n, i) => a + n * (i ? 1 : 100), 0) >= 107;
const PORT = 8853;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 400) : '')) };
/* the game's page: the kit's messages as RG sends them; what the desktop sends kept in GOT. Nine seconds after it loads (the
   desktop page's own activation from the test's calls long gone) it asks once with no click: EARLY. A press asks too. */
const GAME = `<!doctype html><meta charset=utf-8><style>html,body{margin:0;height:100%}</style><body><script>window.R={};window.GOT=[];let id=0;
addEventListener('message',e=>{if(e.source!==parent||!e.data||e.data.rudolfGame!==1)return;if(e.data.op==='reply')R[e.data.id]=e.data;else if(e.data.op=='mouse'||e.data.op=='lockchange'||e.data.op=='key')GOT.push(e.data)});
window.ask=(op,o)=>new Promise(res=>{const i=++id;parent.postMessage(Object.assign({rudolfGame:1,op,id:i,game:'flashpoint'},o||{}),'*');const t=setInterval(()=>{if(R[i]){clearInterval(t);res(R[i])}},20);setTimeout(()=>{clearInterval(t);res(R[i]||null)},4000)});
window.PRESS=null;document.addEventListener('mousedown',e=>{if(e.isTrusted&&window.RAW!==false)PRESS=ask('lock')});
setTimeout(()=>{window.EARLY=ask('lock')},9000);
</script>${KIT17 ? '<script src="gamekit.js"></script>' : ''}`;
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
	q.on('data', () => {}); q.on('end', () => {
		if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
			return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"tok64",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
		if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200, {'content-type': 'application/json'}); s.end('{"ok":true,"events":[]}') }, 20000);
			s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
		const m = u.match(/^\/pkg\/rudolf-rifthelm\/www\/(index\.html|gamekit\.js)$/);
		if (m) { if (m[1] == 'gamekit.js') { s.writeHead(200, {'content-type': 'text/javascript'}); return fs.createReadStream(KIT).pipe(s) }
			s.writeHead(200, {'content-type': 'text/html'}); return s.end(GAME) }
		s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
	const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
	const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
	try {
		await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => window.__games58 && typeof gameLock == 'function' && typeof shellLock == 'function', null, {timeout: 30000});
		/* the stand-in shell: shellAsk('lock') answers as the shell would (window.GRANT), the messages sent to it kept */
		await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); USER = USER || ACCTS[0]; wins.slice().forEach(w => w.close());
			window.SENT = []; window.ASKS = []; window.GRANT = true; SHELL = {postMessage: m => SENT.push(m)}; shellAsk = async (op) => { ASKS.push(op); return {ok: GRANT} };
			/* the game's window, then another window on top of it (the game's not the active one) */
			const W = win('Rifthelm', '🚀', 520, 420); window.GW = W; const f = document.createElement('iframe'); f.id = 'gf'; f.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals allow-downloads allow-pointer-lock'); f.style.cssText = 'width:100%;height:100%;border:0';
			f.src = '/pkg/rudolf-rifthelm/www/index.html'; W.body.appendChild(f); W.el.style.left = '40px'; W.el.style.top = '40px';
			window.OW = win('Notes', '📝', 300, 200); OW.el.style.left = '700px'; OW.el.style.top = '400px' });
		await wait(1200);
		const g = p.frames().find(f => f.url().includes('/pkg/rudolf-rifthelm/www/index.html'));
		const h = await g.evaluate(() => ask('hello'));   /* (the test's call counts as a click for five seconds: EARLY waits longer) */
		ok('1. inside the shell, the hello says the desktop can capture the mouse for a game (lock: true)', h && h.ok && h.lock === true, h);
		/* a lock asked with no click anywhere for five seconds */
		await g.waitForFunction(() => window.EARLY, null, {timeout: 12000}); const e0 = await g.evaluate(() => EARLY);
		const a0 = await p.evaluate(() => ASKS.slice());
		ok('2. asked with no click or key: refused, and the shell is not asked', e0 && !e0.ok && e0.error == 'no click' && a0.length == 0, {e0, a0});
		/* a click in the game: its window was not the active one */
		const box = await (await p.$('#gf')).boundingBox(); await p.mouse.click(box.x + 100, box.y + 100); await g.waitForFunction(() => window.PRESS); const r1 = await g.evaluate(() => PRESS);
		const s1 = await p.evaluate(() => ({asks: ASKS.slice(), act: GW.el.classList.contains('act'), mine: !!(GAME_LOCK && SHELL_PTR === GAME_LOCK.h)}));
		ok('3. a click in the game: the shell captures the pointer for it (shellLock), its window is made the active one', r1 && r1.ok && s1.asks.join() == 'lock' && s1.act && s1.mine, {r1, s1});
		await p.evaluate(() => { SHELL_PTR.move(7, -3); SHELL_PTR.button(0, true); SHELL_PTR.button(0, false); SHELL_PTR.wheel(-120) }); await wait(150);
		const got = await g.evaluate(() => GOT.splice(0));
		ok('4. the shell\'s movement, buttons and wheel reach the game\'s frame', JSON.stringify(got.map(m => [m.k, m.dx, m.dy, m.b, m.down, m.dy])) == JSON.stringify([['move', 7, -3, undefined, undefined, -3], ['button', undefined, undefined, 0, true, undefined], ['button', undefined, undefined, 0, false, undefined], ['wheel', undefined, -120, undefined, undefined, -120]]), got);
		/* (the owner's readout of 2026-12-19) the keyboard taken from the game's frame, as a captured right-click took it: a
		   button relayed gives it back */
		await p.evaluate(() => { const b = document.createElement('input'); b.id = 'thief'; document.body.appendChild(b); b.focus() }); const lost = await p.evaluate(() => document.activeElement && document.activeElement.id);
		await p.evaluate(() => { SHELL_PTR.button(2, true) }); await wait(150); const back = await p.evaluate(() => document.activeElement && document.activeElement.id);
		await p.evaluate(() => { SHELL_PTR.button(2, false); document.getElementById('thief').remove() }); await g.evaluate(() => GOT.splice(0));
		ok('4b. a button relayed while the keyboard is elsewhere gives it back to the game\'s frame', lost == 'thief' && back == 'gf', {lost, back});
		const u = await g.evaluate(() => ask('unlock')); await wait(100);
		const s2 = await p.evaluate(() => ({sent: SENT.filter(m => m && m.rudolfShell == 'unlock').length, lock: GAME_LOCK}));
		const got2 = await g.evaluate(() => GOT.splice(0));
		ok('5. unlock: the shell lets the pointer go, the game is told', u && u.ok && s2.sent == 1 && s2.lock === null && JSON.stringify(got2) == '[{"rudolfGame":1,"op":"lockchange","locked":false}]', {u, s2, got2});
		/* the shell ends it (Esc): its lockchange, as shell26.js passes it on */
		const relock = async () => { await p.mouse.click(box.x + 100, box.y + 100); await g.waitForFunction(() => window.PRESS); const r = await g.evaluate(() => PRESS); await g.evaluate(() => { PRESS = null; GOT.length = 0 }); return r };
		const r6 = await relock();
		await p.evaluate(() => { SHELL_PTR.change(false); SHELL_PTR = null }); await wait(100);
		const got6 = await g.evaluate(() => GOT.splice(0)); const l6 = await p.evaluate(() => GAME_LOCK);
		ok('6. Esc (the shell\'s lockchange): the game is told, once', r6 && r6.ok && l6 === null && got6.length == 1 && got6[0].op == 'lockchange' && got6[0].locked === false, {r6, got6});
		/* another capture takes over (Quake's) */
		await relock(); await p.evaluate(() => { SHELL_PTR = {move() {}} }); await wait(300);
		const got7 = await g.evaluate(() => GOT.splice(0)); const s7 = await p.evaluate(() => ({lock: GAME_LOCK, unl: SENT.filter(m => m && m.rudolfShell == 'unlock').length}));
		ok('7. another capture (Quake\'s): the game is told it no longer has the mouse, and Quake\'s is left alone', s7.lock === null && s7.unl == 1 && got7.length == 1 && got7[0].locked === false, {got7, s7});
		await p.evaluate(() => { SHELL_PTR = null });
		/* the window minimised */
		/* (minimising is animated: the window is hidden a moment after the click) */
		await relock(); await p.evaluate(() => GW.el.querySelector('.mn').click()); await p.waitForFunction(() => GAME_LOCK === null, null, {timeout: 3000}).catch(() => {}); await wait(150);
		const got8 = await g.evaluate(() => GOT.splice(0)); const s8 = await p.evaluate(() => ({lock: GAME_LOCK, unl: SENT.filter(m => m && m.rudolfShell == 'unlock').length}));
		ok('8. the game\'s window minimised: the shell lets the pointer go, the game is told', s8.lock === null && s8.unl == 2 && got8.length == 1 && got8[0].locked === false, {got8, s8});
		const r9 = await g.evaluate(() => ask('lock'));
		ok('9. ...and while it is hidden, a lock is refused', r9 && !r9.ok && r9.error == 'not shown', r9);
		await p.evaluate(() => GW.focus()); await wait(400);
		/* the shell refuses */
		await p.evaluate(() => { GRANT = false });
		const r10 = await relock(); const l10 = await p.evaluate(() => GAME_LOCK);
		ok('10. the shell refuses: the game is told so, nothing kept', r10 && !r10.ok && r10.error == 'refused' && l10 === null, {r10, l10});
		await p.evaluate(() => { GRANT = true });
		if (KIT17) {
			/* the game kit 1.7.0: requestPointerLock in the game, the events made by the kit */
			await g.evaluate(async () => { window.RAW = false; await RG.init('rifthelm'); window.KEV = []; document.body.addEventListener('mousedown', e => { if (e.isTrusted && document.pointerLockElement !== document.body) document.body.requestPointerLock().catch(() => {}) });
				document.body.addEventListener('mousemove', e => { if (!e.isTrusted) KEV.push(['mm', e.movementX, e.movementY]) }); document.addEventListener('pointerlockchange', () => KEV.push(['ch', document.pointerLockElement === document.body])) });
			await p.mouse.click(box.x + 100, box.y + 100); await wait(300);
			await p.evaluate(() => SHELL_PTR && SHELL_PTR.move(11, 4)); await wait(150);
			await p.evaluate(() => { SHELL_PTR.change(false); SHELL_PTR = null }); await wait(150);
			const k = await g.evaluate(() => ({v: RG.version, ev: KEV.slice(), el: document.pointerLockElement}));
			ok('11. through the game kit 1.7.0: requestPointerLock in a click captures the mouse, the shell\'s movement arrives as mousemove, Esc ends it', JSON.stringify(k.ev) == '[["ch",true],["mm",11,4],["ch",false]]' && k.el === null, k);
		} else console.log('SKIP 11. the game kit 1.7.0 (rudolfos-library) is not next to this repository');
		/* ---- (the owner's third report, 2026-12-21) a game's keys sent on, wherever the keyboard went ---- */
		const KD = async () => { await p.keyboard.down('KeyW'); await wait(60); await p.keyboard.up('KeyW'); await wait(120) };
		const keysGot = () => g.evaluate(() => GOT.splice(0).filter(m => m.op == 'key').map(m => (m.down ? 'd' : 'u') + m.code));
		const active = () => p.evaluate(() => { const a = document.activeElement; return a ? a.id || a.tagName : null });
		await p.evaluate(() => { GW.focus(); document.activeElement && document.activeElement.blur() }); await g.evaluate(() => { GOT.splice(0); parent.postMessage({rudolfGame: 1, op: 'keys', on: true, game: 'flashpoint'}, '*') }); await wait(150);
		const a14 = await active(); await KD(); const k14 = await keysGot(), b14 = await active();
		ok('14. a game that asked for its keys: a key pressed while the keyboard is on the desktop page is sent on to it, and the keyboard goes back to its frame', a14 == 'BODY' && k14.join() == 'dKeyW' && b14 == 'gf', {a14, k14, b14});
		/* never from a text box, another window, or while locked */
		await p.evaluate(() => { const b = document.createElement('input'); b.id = 'thief'; document.body.appendChild(b); b.focus() }); await KD(); const k15a = await keysGot(); await p.evaluate(() => document.getElementById('thief').remove());
		await p.evaluate(() => { OW.focus(); document.activeElement && document.activeElement.blur() }); await KD(); const k15b = await keysGot();
		await p.evaluate(() => { GW.focus(); document.activeElement && document.activeElement.blur(); LOCKED = true }); await KD(); const k15c = await keysGot(); await p.evaluate(() => { LOCKED = false });
		ok('15. never while the keyboard is in a text box, while another window is the active one, or while the computer is locked', k15a.length == 0 && k15b.length == 0 && k15c.length == 0, {k15a, k15b, k15c});
		/* the game no longer wants them */
		await g.evaluate(() => parent.postMessage({rudolfGame: 1, op: 'keys', on: false, game: 'flashpoint'}, '*')); await wait(150); await p.evaluate(() => { document.activeElement && document.activeElement.blur() }); await KD(); const k16 = await keysGot();
		ok('16. told the game no longer wants its keys: none are sent', k16.length == 0, k16);
		/* the mouse captured for the game: its keys are sent on without asking, the shell's own too */
		await g.evaluate(() => { window.RAW = true; window.PRESS = null }); await p.mouse.click(box.x + 100, box.y + 100); await g.waitForFunction(() => window.PRESS); await g.evaluate(() => PRESS); await wait(100);
		await p.evaluate(() => { document.activeElement && document.activeElement.blur() }); await g.evaluate(() => GOT.splice(0)); await KD(); const k17a = await keysGot();
		await p.evaluate(() => { document.activeElement && document.activeElement.blur(); SHELL_PTR.key({down: true, code: 'KeyA', key: 'a'}); SHELL_PTR.key({down: false, code: 'KeyA', key: 'a'}) }); await wait(150); const k17b = await keysGot(), b17 = await active();
		ok('17. while the mouse is captured for the game: a key on the desktop page, and one the shell sends on (mk), both reach it; the keyboard goes back to its frame', k17a.join() == 'dKeyW' && k17b.join() == 'dKeyA,uKeyA' && b17 == 'gf', {k17a, k17b, b17});
		await g.evaluate(() => ask('unlock')); await wait(100);
		if (KIT171) {
			/* the game kit 1.7.1: RG.wantKeys asks, and a key sent on is a keydown in the game's own document */
			await g.evaluate(() => { window.KK = []; addEventListener('keydown', e => KK.push([e.code, e.isTrusted, !!e.relayed])); RG.wantKeys(true) }); await wait(150);
			await p.evaluate(() => { GW.focus(); document.activeElement && document.activeElement.blur() }); await p.keyboard.down('KeyD'); await wait(150); await p.keyboard.up('KeyD'); await wait(100);
			const k18 = await g.evaluate(() => { const k = KK.slice(); RG.wantKeys(false); return k });
			ok('18. through the game kit 1.7.1: RG.wantKeys(true), then a key on the desktop page is a keydown in the game (marked as sent on)', JSON.stringify(k18) == '[["KeyD",false,true]]', k18);
		} else console.log('SKIP 18. the game kit 1.7.1 (rudolfos-library) is not next to this repository');
		/* (the owner, 2026-12-23) a capture let go and asked for again at once: the shell's word that the first ended comes after the
		   second was asked for. This window plays the shell, so its messages go through shell26.js's own listener */
		const late = await p.evaluate(async () => {
			const S0 = SHELL, A0 = shellAsk, o = {}, say = m => dispatchEvent(new MessageEvent('message', {data: m, source: window})), sent = [], S1 = shellSend; SHELL = window; shellSend = m => sent.push(m.rudolfShell);
			let answer; shellAsk = () => new Promise(r => { answer = r }); const h = {ch: [], mv: 0, move() { this.mv++ }, change(l) { this.ch.push(l) }};
			const q = shellLock(h); say({rudolfShell: 'lockchange', locked: false}); o.kept = SHELL_PTR === h && h.ch.length == 0; say({rudolfShell: 'lockchange', locked: true}); answer({ok: true}); o.got = await q; say({rudolfShell: 'mm', dx: 4, dy: 1}); o.mv = h.mv;
			say({rudolfShell: 'lockchange', locked: false}); o.ended = SHELL_PTR === null && h.ch.join() == 'true,false';
			const q2 = shellLock(h); answer({ok: false}); o.refused = await q2 === false && SHELL_PTR === null;
			sent.length = 0; say({rudolfShell: 'mm', dx: 4, dy: 1}); say({rudolfShell: 'mm', dx: 4, dy: 1}); o.freed = sent.join(); SHELL = S0; shellAsk = A0; shellSend = S1; return o });
		ok('19. let go and asked for again at once: the first capture\'s end, coming late, does not end the second; a real end does', late.kept && late.got === true && late.mv == 1 && late.ended, late);
		ok('20. a refused capture leaves no holder, and movement that comes while nobody holds the pointer has the shell let it go, once', late.refused && late.freed == 'unlock', late);
		/* outside the shell (the Native desktop's page, or a browser): no lock */
		await p.evaluate(() => { SHELL = null });
		const h12 = await g.evaluate(() => ask('hello')); const r12 = await g.evaluate(() => ask('lock'));
		ok('12. outside the shell: the hello says lock: false, and a lock is refused', h12 && h12.lock === false && r12 && !r12.ok && r12.error == 'not here', {h12, r12});
		ok('13. no errors in the page', errs.length == 0, errs);
	} catch (e) { R.push(false); console.log('FAIL (threw) ' + (e.stack || e)) }
	await b.close(); srv.close();
	const n = R.filter(x => x).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})();
