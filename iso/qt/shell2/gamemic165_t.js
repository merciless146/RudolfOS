// gamemic165.js (1.6.5; the Library's docs/plan-flashpoint-stage-d.md, Part D11, item 6): the microphone for a Library game that was allowed
// it, on the Chromium desktop. The desktop page (its own policy enforced) with a stand-in rudolfd; games opened as they are (pkgOpen: the
// sandboxed frame), with the Library's own game kit and voice.js (gamemic165_game.js); Chromium's stand-in microphone (a beep a second).
//   node gamemic165_t.js [CHROME]   (build iso/www/index.html first; needs rudolfos-library beside this repository or at RUDOLFOS_LIBRARY; port 8872)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../www'), GM = require('./gamemic165_game.js'), PORT = 8872;
if (!GM.has) { console.log('SKIP: no rudolfos-library checkout with the game kit 1.10.0 (RG.mic)'); process.exit(0) }
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.on('data', () => {}); q.on('end', () => {
	if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
		return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>' + GM.inject)) }
	if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200, {'content-type': 'application/json'}); s.end('{"ok":true,"events":[]}') }, 20000);
		s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(u == '/api/pkg/status' ? GM.status : {ok: true})) }
	const f = GM.files(u); if (f) { const h = {'content-type': f.type, 'access-control-allow-origin': '*'}; if (/html/.test(f.type)) h['content-security-policy'] = GM.sandbox; s.writeHead(200, h); return s.end(f.body) }
	const p = path.join(WWW, path.normalize(u)); if (p.startsWith(WWW) && fs.existsSync(p) && fs.statSync(p).isFile()) { s.writeHead(200, {'content-type': /\.m?js$/.test(p) ? 'text/javascript' : /\.css$/.test(p) ? 'text/css' : /\.html$/.test(p) ? 'text/html' : 'application/octet-stream', 'access-control-allow-origin': '*'}); return fs.createReadStream(p).pipe(s) }
	s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
	const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']});
	const p = await b.newPage({viewport: {width: 1280, height: 800}}); p.setDefaultTimeout(10000); const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
	const g = (n, c, ...a) => p.evaluate(([n, c, a]) => window.g(n, c, ...a), [n, c, a]), RH = 'rudolf-rifthelm';
	const until = async (f, ms) => { const t = Date.now(); let r; while (Date.now() - t < (ms || 5000)) { r = await f(); if (r) return r; await wait(50) } return r };
	const live = () => p.evaluate(() => LIVE()), opened = () => p.evaluate(() => TR.length), title = () => p.evaluate(() => RW.el.querySelector('.t').textContent);
	const press = async n => { const box = await (await p.evaluateHandle(n => gfr(n), n)).asElement().boundingBox(); await p.mouse.click(box.x + 60, box.y + 60) };
	const askAt = async (n, k) => { await g(n, 'arm', k); await press(n) }, res = (n, k, ms) => until(() => g(n, 'res', k), ms);
	const box = () => p.evaluate(() => { const o = document.querySelector('.rmodal'); return o && {text: o.innerText, foc: document.activeElement && document.activeElement.className} });
	const choice = () => p.evaluate(() => ld(PERMK(), {}));
	try {
		await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => window.__gamemic165 && typeof gameMicOp == 'function' && typeof pkgOpen == 'function', null, {timeout: 30000});
		await p.evaluate(async () => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); USER = USER || ACCTS[0]; wins.slice().forEach(w => w.close()); window.RW = await pkgOpen('rudolf-rifthelm'); RW.el.style.left = '20px'; RW.el.style.top = '20px' });
		await until(async () => (await g(RH, 'state')).can, 8000);
		const s0 = await g(RH, 'state'), own = await g(RH, 'own'), al = await p.evaluate(() => gfr('rudolf-rifthelm').getAttribute('allow'));
		ok('1. the hello offers the microphone to the Library game that says it uses one; its frame is given none, and cannot open one itself', s0.can === true && !/microphone/.test(al) && /^(NotAllowed|Security)Error$/.test(own) && await opened() == 0, {s0, own, al});
		/* (the test's own calls count as a click for some seconds: nothing is called meanwhile) */
		await wait(12500); const early = await res(RH, 'early');
		ok('2. asked with no click or key: refused, no question, nothing opened', early && early.error == 'no click' && !await box() && await opened() == 0, early);

		await askAt(RH, 'a'); const q1 = await until(box); const at1 = await opened();
		ok('3. a click: the desktop asks "Rifthelm wants to use the microphone", with Don\'t allow under the keyboard, and opens nothing yet', q1 && /Rifthelm wants to use the microphone/.test(q1.text) && q1.foc == 'n' && at1 == 0, q1);
		await p.click('.rmodal .n'); const r1 = await res(RH, 'a'); await askAt(RH, 'b'); const r2 = await res(RH, 'b');
		ok('4. Don\'t allow: refused, kept under the package\'s name, and not asked again; nothing opened', r1.error == 'refused' && r2.error == 'refused' && !await box() && (await choice())['pkg:rudolf-rifthelm|microphone'] == 'deny' && await opened() == 0, {r1, r2, c: await choice()});

		/* Settings › Privacy as it is */
		await p.evaluate(() => { window.PRW = win('Choices', '🔒', 480, 480); PRW.el.style.left = '790px'; PRW.el.style.top = '30px'; PRW.body.style.overflow = 'auto'; privPanel(PRW.body) });
		const row = () => p.evaluate(() => [...document.querySelectorAll('.ppm tbody tr')].map(r => r.cells[0].textContent + '|' + r.cells[1].textContent + '|' + (r.querySelector('select') || {}).value));
		const rows = await row(); await p.selectOption('.ppm tbody select', 'allow');
		await askAt(RH, 'c'); const r3 = await res(RH, 'c', 8000); await wait(500); const s3 = await g(RH, 'state');
		ok('5. Settings lists it by the game\'s name; Allow there, and the next click opens it without a question', rows.join() == 'Rifthelm|use the microphone|deny' && r3 && r3.ok && !await box() && await live() == 1 && s3.open && s3.active, {rows, r3, s3});
		ok('6. ...the window\'s title shows it is open; not a sound is handed over while nobody talks', /^Rifthelm 🎙️$/u.test(await title()) && s3.n === 0, {t: await title(), s3});
		await g(RH, 'press'); await g(RH, 'talk', true); await wait(3000); await g(RH, 'talk', false); await g(RH, 'release'); await wait(150); const s4 = await g(RH, 'state'); await wait(500); const s5 = await g(RH, 'state'), hz = (s4.n - 1) * 960 / s4.ms;
		ok(`7. while the key is held: 20 ms pieces, whole, at ${hz.toFixed(1)} thousand samples a second (${s4.n} in ${(s4.ms / 1000).toFixed(1)} s, loudest ${(+s4.top).toFixed(2)}), and voice.js makes its Opus pieces of them (${s4.pk})`, s4.n >= 130 && Math.abs(hz - 48) < 2.5 && s4.bad == 0 && s4.top > .02 && Math.abs(s4.pk - s4.n / 3) <= 2, s4);
		ok('8. the key let go: no more comes, by any way', s5.n == s4.n && s5.raw === 0, {s4: s4.n, s5});

		await p.evaluate(() => { GMIC.IDLE = 1200 }); await until(async () => !await live()); const s6 = await g(RH, 'state');
		ok('9. nothing said for a while: closed (its track stopped), the title as it was, the game told', !s6.open && s6.active && s6.ev.at(-1).why == 'idle' && await title() == 'Rifthelm', {s6, t: await title()});
		await g(RH, 'zero'); await g(RH, 'talk', true); await until(async () => (await g(RH, 'state')).n > 10); const s7 = await g(RH, 'state');
		ok('10. ...and the next word opens it again, without a question', s7.n > 10 && s7.open && await live() == 1 && !await box(), s7);
		await p.evaluate(() => { RW.el.style.display = 'none' }); await until(async () => !await live(), 1500); const l8 = await live(); await g(RH, 'zero'); const t8 = await g(RH, 'talk', true); await wait(700); const s8 = await g(RH, 'state');
		ok('11. the window minimised: closed; and talking does not open it from there', l8 == 0 && await live() == 0 && s8.n == 0 && !s8.talking && s8.ev.at(-1).why == 'away', {l8, t8, s8});
		await p.evaluate(() => { RW.focus() }); await g(RH, 'talk', true); await until(live); await wait(300);
		const lk = await p.evaluate(() => { const n = LIVE(); lockScreen(); return [n, LIVE()] }); await wait(150); await g(RH, 'zero'); await g(RH, 'talk', true); await wait(700); const s9 = await g(RH, 'state'), l9 = await live();
		ok('12. the computer locked: closed at that moment; nothing opens it while it is locked', lk.join() == '1,0' && l9 == 0 && s9.n == 0, {lk, l9, s9});
		await p.evaluate(() => { const o = document.getElementById('lockov'); o && o.remove(); LOCKED = false }); await g(RH, 'talk', true); await until(live); await wait(300);
		/* the same while it is still being opened: the track is there, the rest not yet */
		await p.evaluate(() => gameMicShut([...GMIC.S.values()][0], 'idle')); await wait(150);
		const mid = await p.evaluate(async () => { const o = AudioWorklet.prototype.addModule, s = [...GMIC.S.values()][0]; let at = null; AudioWorklet.prototype.addModule = async function (u) { at = LIVE(); lockScreen(); at = [at, LIVE()]; await new Promise(r => setTimeout(r, 300)); return o.call(this, u) }; const why = await gameMicOpen(s); AudioWorklet.prototype.addModule = o; const r = {at, why, live: LIVE(), st: !!s.st, pend: !!s.pend}; const l = document.getElementById('lockov'); l && l.remove(); LOCKED = false; return r });
		ok('12b. locked while the microphone is still being opened: its track stops at that moment, and nothing comes of the opening', String(mid.at) == '1,0' && mid.why == 'away' && mid.live == 0 && !mid.st && !mid.pend, mid);
		await g(RH, 'talk', true); await until(live); await wait(300);
		const sv = await p.evaluate(async () => { const n = LIVE(); SAVER = {t: Date.now(), stop() {}}; await new Promise(r => setTimeout(r, 400)); const l = LIVE(); SAVER = null; return [n, l] });
		ok('13. the screen saver: closed', sv.join() == '1,0', sv);

		await g(RH, 'zero'); await g(RH, 'talk', true); await until(async () => (await g(RH, 'state')).n > 5);
		await p.evaluate(() => privPanel(PRW.body)); await p.selectOption('.ppm tbody select', 'deny'); await until(async () => !await live(), 1500); const l10 = await live(); await wait(100); const n10 = (await g(RH, 'state')).n; await g(RH, 'talk', true); await wait(500); const s10 = await g(RH, 'state');
		await askAt(RH, 'd'); const r10 = await res(RH, 'd');
		ok('14. taken back in Settings while talking: closed and over, the game told; it gets no more, and asking again is refused', l10 == 0 && !s10.active && n10 > 5 && s10.n == n10 && s10.ev.at(-1).why == 'refused' && r10.error == 'refused' && await live() == 0, {l10, n10, s10, r10});
		await p.selectOption('.ppm tbody select', 'allow'); await askAt(RH, 'e'); await res(RH, 'e', 8000); const a11 = await live(); await p.evaluate(() => document.querySelector('.pr').click()); await until(async () => !await live(), 1500);
		ok('15. "Forget all choices" does the same', a11 == 1 && await live() == 0 && !(await g(RH, 'state')).active, a11);

		await askAt(RH, 'f'); await until(box); await p.uncheck('.rmodal .rem'); await p.click('.rmodal .y'); const r12 = await res(RH, 'f', 8000), l12 = await live(); await wait(600); const l12b = await live(), c12 = await choice(); await g(RH, 'off'); await until(async () => !await live()); await askAt(RH, 'f2'); const q12 = await until(box); await p.click('.rmodal .n'); await res(RH, 'f2');
		ok('16. allowed without "Remember": this time only; nothing kept, and the next time asks again', r12 && r12.ok && l12 == 1 && l12b == 1 && !!q12 && Object.keys(c12).length == 0, {r12, l12, l12b, q12, c12});
		await p.evaluate(() => svj(PERMK(), {'pkg:rudolf-rifthelm|microphone': 'allow'}));

		await p.evaluate(async () => { const o = pkgBoxGrants; window.OW = await pkgOpen('rudolf-other'); OW.el.style.left = '640px'; OW.el.style.top = '420px'; pkgBoxGrants = async () => ['saves']; window.DW = await pkgOpen('dev-game'); pkgBoxGrants = o; DW.el.style.left = '40px'; DW.el.style.top = '460px' }); await wait(1500);
		const o1 = await g('rudolf-other', 'state'), o2 = await g('rudolf-other', 'ask', {op: 'mic', on: true}), d1 = await g('dev-game', 'state'), d2 = await g('dev-game', 'ask', {op: 'mic', on: true});
		ok('17. a Library game that does not say it uses a microphone, and an outside developer\'s app that does, are not offered it and are refused', !o1.can && !d1.can && o2 && o2.error == 'not here' && !o2.port && d2 && d2.error == 'not here' && !d2.port && !await box() && await live() == 0, {o1, o2, d1, d2});
		await p.evaluate(() => { RW.focus() }); await askAt(RH, 'g'); await res(RH, 'g', 8000); await g(RH, 'zero'); await g('rudolf-other', 'zero'); await g(RH, 'talk', true); await wait(800);
		const s13 = await g(RH, 'state'), st = await g('rudolf-other', 'ask', {op: 'mic', on: false}); await wait(200); const o3 = await g('rudolf-other', 'state');
		ok('18. another game hears nothing of it, and cannot close it', s13.n > 15 && o3.n === 0 && o3.raw === 0 && await live() == 1, {o3, s13, st});
		await p.evaluate(() => { OW.close(); DW.close(); RW.focus() });

		await g(RH, 'go', 'index.html?again'); await until(async () => !await live(), 3000); await until(async () => (await g(RH, 'state')).can, 8000); const s14 = await g(RH, 'state');
		ok('19. the frame loads another page: closed, and the new page has nothing of it', await live() == 0 && !s14.active && s14.n === 0, s14);
		await p.evaluate(() => svj(PERMK(), {})); await askAt(RH, 'h'); await until(box); await g(RH, 'go', 'index.html?third'); await wait(1200); const n15 = await opened(); await p.click('.rmodal .y'); await wait(1200);
		ok('20. ...the same when it goes while the question is up: Allow then opens nothing', await opened() == n15 && await live() == 0 && !(await g(RH, 'state')).active, {n15, n: await opened()});

		await p.evaluate(() => { FAIL = 'NotFoundError' }); await askAt(RH, 'i'); const r16 = await res(RH, 'i', 8000); await p.evaluate(() => { FAIL = null }); await askAt(RH, 'j'); const r16b = await res(RH, 'j', 8000);
		ok('21. no microphone: said so, and nothing is left behind; with one again it opens', r16 && r16.error == 'no microphone' && r16b && r16b.ok && await live() == 1, {r16, r16b});
		await g(RH, 'talk', true); await wait(300); const cut = await p.evaluate(async () => { const s = [...GMIC.S.values()][0], t = s.st.getAudioTracks()[0]; t.onended(); await new Promise(r => setTimeout(r, 100)); return LIVE() }), s17 = await g(RH, 'state');
		ok('22. a microphone that goes away: closed, the game told', cut == 0 && s17.ev.at(-1).why == 'gone', {cut, s17});
		await g(RH, 'off'); await p.evaluate(() => svj(PERMK(), {})); await g(RH, 'arm', 'k'); await p.evaluate(() => gfr('rudolf-rifthelm').requestFullscreen()); await wait(1600); const ps = await p.evaluate(() => [!!document.fullscreenElement, GAME_FRAMES.get(gfr('rudolf-rifthelm')).paused]); await p.mouse.click(300, 300); await until(box); await wait(500);
		const fs1 = await p.evaluate(() => { const y = document.querySelector('.rmodal .y'), r = y.getBoundingClientRect(); return {full: !!document.fullscreenElement, top: document.elementFromPoint(r.x + 5, r.y + 5) === y} }); await p.screenshot({path: process.env.SHOT || '/tmp/gamemic165.png'}); await p.click('.rmodal .y'); const r17 = await res(RH, 'k', 8000);
		ok('23a. a game in full screen is not taken for one out of sight (it was told to pause)', ps[0] === true && ps[1] === false, ps);
		ok('23. asked by a game in full screen: it leaves full screen, so the question is seen and can be answered', !fs1.full && fs1.top && r17 && r17.ok, {fs1, r17});
		if (process.env.SHOT) await p.screenshot({path: process.env.SHOT.replace('.png', '-open.png')});
		const l18 = await live(); await p.evaluate(() => RW.close()); await until(async () => !await live(), 1500);
		ok('24. the game closed: closed', l18 == 1 && await live() == 0 && await p.evaluate(() => GMIC.S.size === 0 && !GMIC.iv), l18);

		const nm = await p.evaluate(() => { const r = {}, base = {id: 'user.x.y', html: '<b>x</b>', permissions: ['microphone']}; for (const n of ['pkg:rudolf-rifthelm', ' PKG:rudolf-rifthelm', 'Rifthelm']) try { r[n] = rappValidate(Object.assign({}, base, {name: n})).name } catch (e) { r[n] = 'refused' } r.kept = Object.keys(ld(PERMK(), {})).join(); return r });
		ok('25. an app (.RAPP) cannot take the game\'s permission by its name', nm['pkg:rudolf-rifthelm'] == 'refused' && nm[' PKG:rudolf-rifthelm'] == 'refused' && nm.Rifthelm == 'Rifthelm' && nm.kept == 'pkg:rudolf-rifthelm|microphone', nm);
		ok('26. no errors in the page', errs.length == 0, errs);
	} catch (e) { R.push(false); console.log('FAIL (threw) ' + (e.stack || e)) }
	finally { await b.close(); srv.close(); srv.closeAllConnections() }
	const n = R.filter(Boolean).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})();
