// 1.6.5 (desktop/gamemic165.js, rudolf-native.c mic_away; the Library's docs/plan-flashpoint-stage-d.md, Part D11, item 6): the microphone for a
// Library game that was allowed it, on the Native desktop: the game opened from the Start menu in a window of its own (the real
// rudolf-native), a person's clicks and keys (xdotool), and a PulseAudio of its own whose microphone is a 440 Hz tone (tonemic165.sh). What is Native's own
// here: its lock screen, minimised windows and Settings are not the game's page, so each must still close the microphone. The other steps
// are iso/qt/shell2/gamemic165_t.js's (Chromium, the baseline).
// Run by same_t.sh:   SAME_SCRIPT=gamemic165_t.js SAME_PORT=8876 SAME_DSP=:92 sh same_t.sh OUT   (needs rudolfos-library beside this
// repository or at RUDOLFOS_LIBRARY, pulseaudio, gstreamer1.0-pulseaudio and -plugins-good)
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), GM = require('../shell2/gamemic165_game.js');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2), GK = 'pkg:rudolf-rifthelm', H = "'rudolf-rifthelm'";
if (!GM.has) { console.log('SKIP: no rudolfos-library checkout with the game kit 1.10.0 (RG.mic)'); process.exit(0) }
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js'), wait = ms => new Promise(r => setTimeout(r, ms));
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'gamemic-')), PULSE = {XDG_RUNTIME_DIR: T, PULSE_SERVER: 'unix:' + T + '/pulse.sock'};
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true}); let NP = null, PA = null; const TEV = path.join(D, 'teval');
const nlines = k => { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } };
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2].map(Math.round) };
const mrow = k => { const l = nlines('mrow').find(x => x.split(' ')[1] == k); if (!l) return null; const a = l.split(' ').slice(2).map(Number); return [a[0] + 40, a[1] + a[3] / 2].map(Math.round) };
async function until(f, ms) { const t = Date.now(); let r; while (Date.now() - t < (ms || 20000)) { r = await f(); if (r) return r; await wait(150) } return r }
async function ev(app, js, ms) { const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith(app + ' ')) } catch (e) { return [] } }, n0 = got().length;
	const fd = fs.openSync(TEV, fs.constants.O_RDWR); fs.writeSync(fd, app + ' ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd); await until(() => got().length > n0, ms || 8000); const r = got()[n0]; return r == null ? null : r.slice(app.length + 1) }
/* (what a promise gives: kept in the page, then read) */
let NQ = 0; async function evp(js, ms) { const v = '__r' + (++NQ); await ev(GK, '(()=>{(async()=>{let x;try{x=await ' + js + '}catch(e){x={err:String(e)}}window.' + v + '=JSON.stringify([x])})();return 1})()'); let r = null; await until(async () => { const x = await ev(GK, 'String(window.' + v + ')'); if (x && x[0] == '[') r = x; return r }, ms || 15000); return r ? JSON.parse(r)[0] : null }
const g = (c, ...a) => evp('g(' + [H, JSON.stringify(c), ...a.map(x => JSON.stringify(x))].join(',') + ')'), S = () => g('state'), live = async () => +await ev(GK, 'LIVE()');
const client = k => { const l = nlines('client').find(x => x.includes(' app=' + k + ' ')); if (!l) return null; const a = l.split(' '); return {x: +a[3], y: +a[4], w: +a[5], h: +a[6], line: l} };
async function menuOpen(k) { for (let i = 0; i < 3 && !client(k); i++) { if (nst('menu') != '1') { const h = nhit('start -'); if (h) xdo('mousemove ' + h.join(' ') + ' click 1') } await until(() => nst('menu') == '1' && nlines('mrow').length > 5, 6000);
	const r0 = (nlines('mrow')[0] || 'mrow x 0 0 0 0').split(' ').slice(2).map(Number); for (let j = 0; j < 40 && !mrow(k); j++) { xdo('mousemove ' + (r0[0] + 60) + ' ' + (r0[1] + 100) + ' click 5'); await wait(150) }
	const q = mrow(k); if (q) xdo('mousemove ' + q.join(' ') + ' click 1'); await until(() => client(k), 20000); if (nst('menu') == '1') xdo('key Escape') } return client(k) }
const pass = async () => { xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return') };
(async () => {
	try {
		PA = cp.spawn('sh', [path.join(__dirname, '../webkit/tonemic165.sh'), T], {detached: true, stdio: 'ignore'}); await until(() => fs.existsSync(T + '/ready'), 20000);
		fs.writeFileSync(path.join(D, 'gamemic'), JSON.stringify({page: GM.page, status: GM.status, kit: path.join(process.env.RUDOLFOS_LIBRARY || path.join(__dirname, '../../../../rudolfos-library'), 'lib/gamekit/gamekit.js'), voice: path.join(process.env.RUDOLFOS_LIBRARY || path.join(__dirname, '../../../../rudolfos-library'), 'apps/rudolf-rifthelm/www/voice.js')}));
		ST.state(D, {}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} cp.execSync('mkfifo ' + TEV);
		const lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
		NP = cp.spawn(BIN, ['--size=1920x1080', '--draw=soft', '--base=http://127.0.0.1:' + PORT], {env: Object.assign({}, env0, PULSE, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEV, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'}), stdio: ['ignore', lg, lg], cwd: D});
		await until(() => nst('signin') == '1', 40000); await wait(2000); await pass(); await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(4000);
		const c = await menuOpen(GK); await until(async () => await ev(GK, "String(!!document.querySelector('iframe[data-mic]')&&typeof gameMicOp)") == 'function', 30000); await ev(GK, '(()=>{' + GM.js + ';return 1})()'); await until(async () => ((await S()) || {}).can, 15000);
		const s1 = await S(), own = await g('own');
		ok('1. Native: the game opens from the Start menu in a window of its own; the hello offers the microphone, and its frame can open none itself', c && s1 && s1.can === true && own && own != 'opened' && await live() == 0, {c, s1, own, log: nlines('client')});
		await wait(13000); const e = await g('res', 'early');
		ok('2. Native: asked with no click or key: refused, no question', e && e.error == 'no click' && await ev(GK, "String(!!document.querySelector('.rmodal'))") == 'false', e);
		const click = () => { const c = client(GK); xdo('mousemove ' + (c.x + 200) + ' ' + (c.y + 200) + ' click 1') };
		await g('arm', 'a'); click(); await until(async () => await ev(GK, "String(!!document.querySelector('.rmodal'))") == 'true', 6000); await wait(300);
		const q = await ev(GK, "document.querySelector('.rmodal').innerText.replace(/\\s+/g,' ')+' | '+document.activeElement.className"), n3 = await live(); cp.execSync('import -window root ' + path.join(OUT, 'gamemic-ask.png'), {env: env0});
		ok('3. Native: a click: the desktop asks, with Don\'t allow under the keyboard; nothing opened yet', /Rifthelm wants to use the microphone/.test(q || '') && / \| n$/.test(q || '') && n3 == 0, {q, n3});
		await ev(GK, "document.querySelector('.rmodal .y').click()"); const r4 = await until(() => g('res', 'a'), 12000); await wait(600); const s4 = await S(), t4 = await ev(GK, "document.querySelector('.win .t').textContent"); cp.execSync('import -window root ' + path.join(OUT, 'gamemic-open.png'), {env: env0});
		ok('4. Native: allowed: open, the title says so, and nothing is handed over while nobody talks', r4 && r4.ok && await live() == 1 && s4.open && s4.n === 0 && /🎙️$/u.test(t4 || ''), {r4, s4, t4});
		await g('press'); await g('talk', true); await wait(3000); await g('talk', false); await g('release'); await wait(200); const s5 = await S(); await wait(500); const s5b = await S(), hz = (s5.n - 1) * 960 / s5.ms;
		ok(`5. Native: while talking: 20 ms pieces, whole, at ${hz.toFixed(1)} thousand samples a second (${s5.n}, loudest ${(+s5.top).toFixed(2)}); voice.js makes its Opus pieces of them (${s5.pk}); none after`, s5.n >= 120 && Math.abs(hz - 48) < 3 && s5.bad == 0 && s5.top > .02 && Math.abs(s5.pk - s5.n / 3) <= 3 && s5b.n == s5.n && s5b.raw == 0, {s5, s5b});
		await g('talk', true); const l6 = await live(); xdo('key super+l'); await until(() => nst('locked') == '1', 8000); await until(async () => !await live(), 2000); const l6b = await live(); await wait(150); await g('zero'); await g('talk', true); await wait(900); const s6 = await S(), l6c = await live();
		ok('6. Native: the computer locked (the shell\'s own lock screen): closed, and nothing opens it while it is locked', l6 == 1 && nst('locked') == '1' && l6b == 0 && l6c == 0 && s6.n === 0 && s6.ev.at(-1).why == 'away', {l6, l6b, l6c, s6, lk: nst('locked')});
		await pass(); await until(() => nst('locked') == '0', 15000); await wait(1500); await g('talk', true); await until(async () => (await S()).n > 5, 8000); const s7 = await S();
		ok('7. Native: unlocked: the next word opens it again', nst('locked') == '0' && s7.n > 5 && await live() == 1, s7);
		xdo('key super+d'); await until(async () => !await live(), 4000); await wait(200); const l8 = await live(); await g('zero'); await g('talk', true); await wait(900); const s8 = await S();
		ok('8. Native: the window minimised: closed, and talking does not open it from there', l8 == 0 && await live() == 0 && s8.n === 0, {l8, s8, c: client(GK)});
		{ const b = nhit('win ' + client(GK).line.split(' ')[1]); if (b) xdo('mousemove ' + b.join(' ') + ' click 1') } await until(() => / min=0 /.test((client(GK) || {}).line || ''), 5000); await wait(800);
		await g('talk', true); await until(async () => (await S()).n > 5, 8000); const l9 = await live(), m9 = (client(GK) || {}).line;
		ok('8b. Native: the window back: the next word opens it again', l9 == 1 && / min=0 /.test(m9), {l9, m9, hits: nlines('hit').filter(x => /rift|win/i.test(x))});
		const w2 = nhit('ws 2'), w1 = nhit('ws 1'); if (w2) xdo('mousemove ' + w2.join(' ') + ' click 1'); await until(async () => !await live(), 4000); const lw = await live(); await g('zero'); await g('talk', true); await wait(700); const lw2 = await live(); if (w1) xdo('mousemove ' + w1.join(' ') + ' click 1'); await wait(1200); await g('talk', true); await until(async () => (await S()).n > 5, 8000); const lw3 = await live();
		ok('8c. Native: another workspace shown: closed; back on its own, the next word opens it', !!w2 && lw == 0 && lw2 == 0 && lw3 == 1, {w1, w2, lw, lw2, lw3, hits: nlines('hit').map(x => x.slice(0, 20))});
		const st = await menuOpen('settings'); await wait(3000); const c9 = await ev('settings', "(()=>{const a=ld(PERMK(),{}),was=JSON.stringify(a);a['pkg:rudolf-rifthelm|microphone']='deny';svj(PERMK(),a);return was})()"); await until(async () => !await live(), 4000); await wait(300); const s9 = await S(), l9b = await live();
		ok('9. Native: the choice taken back in Settings, another window and process: closed and over in the game\'s', l9 == 1 && st && /"pkg:rudolf-rifthelm\|microphone":"allow"/.test(c9 || '') && l9b == 0 && s9 && s9.active === false, {l9, st: !!st, c9, l9b, s9});
	} catch (e) { ok('Native did the steps', 0, e.stack) }
	if (NP) NP.kill(); if (PA) try { process.kill(-PA.pid) } catch (e) {} fs.rmSync(T, {recursive: true, force: true});
	console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
