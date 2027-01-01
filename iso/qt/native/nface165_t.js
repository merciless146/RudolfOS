// 1.6.5 Part 28: the account's picture on the native desktop (rudolf-native.c face_load): on the lock screen and at the head of the start menu, in the plain
// figure's place, from what Personalize keeps (bd95face:ID); changed while the shell runs, and taken away again. The real rudolf-native.
//   SAME_SCRIPT=nface165_t.js SAME_PORT=8879 SAME_DSP=:92 sh same_t.sh OUT "" [RUDOLF-NATIVE]
const fs = require('fs'), path = require('path'), cp = require('child_process'); const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2), K = 'personalize';
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js'), wait = ms => new Promise(r => setTimeout(r, ms)), IN = path.join(D, 'incoming'), TEV = path.join(D, 'teval');
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true}); let NP = null;
const nlines = k => { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }, nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2].map(Math.round) };
const mrow = k => { const l = nlines('mrow').find(x => x.split(' ')[1] == k); if (!l) return null; const a = l.split(' ').slice(2).map(Number); return [a[0] + 40, a[1] + a[3] / 2].map(Math.round) };
async function until(f, ms) { const t = Date.now(); let r; while (Date.now() - t < (ms || 20000)) { r = await f(); if (r) return r; await wait(150) } return r }
async function ev(app, js, ms) { const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith(app + ' ')) } catch (e) { return [] } }, n0 = got().length;
	const fd = fs.openSync(TEV, fs.constants.O_RDWR); fs.writeSync(fd, app + ' ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd); await until(() => got().length > n0, ms || 8000); const r = got()[n0]; return r == null ? null : r.slice(app.length + 1) }
const client = k => { const l = nlines('client').find(x => x.includes(' app=' + k + ' ')); if (!l) return null; const a = l.split(' '); return {x: +a[3], y: +a[4], w: +a[5], h: +a[6], line: l} };
async function menuOpen(k) { for (let i = 0; i < 3 && !client(k); i++) { if (nst('menu') != '1') { const h = nhit('start -'); if (h) xdo('mousemove ' + h.join(' ') + ' click 1') } await until(() => nst('menu') == '1' && nlines('mrow').length > 5, 6000);
	const r0 = (nlines('mrow')[0] || 'mrow x 0 0 0 0').split(' ').slice(2).map(Number); for (let j = 0; j < 40 && !mrow(k); j++) { xdo('mousemove ' + (r0[0] + 60) + ' ' + (r0[1] + 100) + ' click 5'); await wait(150) }
	const q = mrow(k); if (q) xdo('mousemove ' + q.join(' ') + ' click 1'); await until(() => client(k), 20000); if (nst('menu') == '1') xdo('key Escape') } return client(k) }

const LSF = path.join(D, 'ls.json'), set = v => { const o = JSON.parse(fs.readFileSync(LSF)), k = 'bd95face:' + ST.ACCT; if (v == null) delete o.data[k]; else o.data[k] = JSON.stringify(v); o.gen = (o.gen || 1) + 5; fs.writeFileSync(LSF + '.t', JSON.stringify(o)); fs.renameSync(LSF + '.t', LSF) };
const shot = n => { const f = path.join(OUT, n + '.png'); cp.execSync('import -window root ' + f, {env: env0}); return f }, diff = (a, b, box) => +cp.execSync(`python3 -c "from PIL import Image,ImageChops as C;import sys;b=tuple(map(int,sys.argv[3].split(',')));x=C.difference(Image.open(sys.argv[1]).convert('RGB').crop(b),Image.open(sys.argv[2]).convert('RGB').crop(b)).convert('L').point(lambda v:255 if v>24 else 0);print(sum(1 for v in x.getdata() if v))" ${a} ${b} ${box}`).toString(), at = (f, x, y) => cp.execSync(`python3 -c "from PIL import Image;import sys;print(*Image.open(sys.argv[1]).convert('RGB').getpixel((int(sys.argv[2]),int(sys.argv[3]))))" ${f} ${x} ${y}`).toString().trim().split(' ').map(Number);
const menu = async n => { const h = nhit('start -'); xdo('mousemove ' + h.join(' ') + ' click 1'); await until(() => nst('menu') == '1', 8000); await wait(700); const f = shot(n); xdo('key Escape'); await until(() => nst('menu') == '0', 6000); await wait(300); return f };
const lock = async n => { xdo('key super+l'); await until(() => nst('locked') == '1', 8000); await wait(1200); const f = shot(n); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => nst('locked') == '0', 10000); await wait(800); return f };
(async () => { try {
	ST.state(D, {}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} const lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
	NP = cp.spawn(BIN, ['--size=1920x1080', '--draw=soft', '--base=http://127.0.0.1:' + PORT], {env: Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'}), stdio: ['ignore', lg, lg], cwd: D});
	await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(4000);
	const m0 = await menu('menu-plain'), l0 = await lock('lock-plain'); set('p:fox'); await wait(6000); const m1 = await menu('menu-fox'), l1 = await lock('lock-fox');
	// (the box of the lock screen: 226.59 high under the time; its picture's middle 53.3 under its top: top = (1080 - 373.59) / 2 + 147)
	const cy = Math.round((1080 - 373.59) / 2 + 147 + 53.3), c = at(l1, 960, cy - 4), g = at(l1, 960 - 26, cy);
	ok('1. the fox on the lock screen, a circle in the figure\'s place', c[0] > 200 && c[1] > 80 && c[2] < 90 && g[1] > 90 && g[0] < 60, [c, g]);
	ok('2. ...and nothing else there has moved', diff(l0, l1, '760,500,1160,' + (cy - 36)) == 0 && diff(l0, l1, '760,' + (cy + 36) + ',1160,640') == 0, [diff(l0, l1, '760,500,1160,' + (cy - 36)), diff(l0, l1, '760,' + (cy + 36) + ',1160,640')]);
	const all = diff(m0, m1, '0,0,700,1030'); ok('3. at the head of the start menu: only its own place differs', all > 60 && all < 420, all);
	const jpg = cp.execSync(`python3 -c "from PIL import Image;import io,base64;b=io.BytesIO();Image.new('RGB',(256,256),(0,200,0)).save(b,'JPEG');print(base64.b64encode(b.getvalue()).decode())"`).toString().trim(); set('data:image/jpeg;base64,' + jpg); await wait(6000); const l2 = await lock('lock-own'), o = at(l2, 960, cy); ok('4. a picture of one\'s own', o[1] > 180 && o[0] < 40, o);
	for (const [v, n] of [['p:../../x', 'a name that is a path'], ['data:text/html;base64,AAAA', 'what is no picture'], [null, 'none again']]) { set(v); await wait(6000); const l = await lock('lock-x'); ok('5. ' + n + ': the plain figure, as before', diff(l0, l, '760,500,1160,640') == 0) }
	const log = fs.readFileSync(path.join(OUT, 'native.log'), 'utf8'); ok('6. the shell lives, with no complaint of GTK\'s', NP.exitCode === null && !/CRITICAL|Sanitizer/.test(log), log.split('\n').filter(x => /CRITICAL/.test(x)).slice(0, 3));
} catch (e) { ok('the test itself: ' + e.message, false, String(e.stack).slice(0, 500)) }
if (NP) { NP.kill(); await wait(500) } console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1) })();
