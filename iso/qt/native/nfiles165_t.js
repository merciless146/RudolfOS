// 1.6.5 (iso/sys/native-files.inc, linux26.js __nativeFiles; the owner's Asus, 2027-01-01): what an App Store app saves and opens on the
// Native desktop. Sequencer's song went into the home of the user the desktop runs as, which no account sees, and its "Open" was GTK's own
// white dialog, showing that home. The real rudolf-native; a stand-in app in its sandboxed frame; clicks by xdotool.
// Run by same_t.sh:   SAME_SCRIPT=nfiles165_t.js SAME_PORT=8877 SAME_DSP=:91 sh same_t.sh OUT "" [RUDOLF-NATIVE]   (the Open part needs a /home/rudolf that can be written)
const fs = require('fs'), path = require('path'), cp = require('child_process'); const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2), K = 'pkg:rudolf-emberreach';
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
const ls = d => { try { return fs.readdirSync(d) } catch (e) { return [] } }, says = () => ev(K, 'String(window.SAYS||"")'), tops = () => cp.execSync('xwininfo -root -tree', {env: env0}).toString().split('\n').filter(x => /"(Select|Open|File)[^"]*Files?"|GtkFileChooser|Open File/i.test(x));
/* the app: its upper half saves a song of 300,000 bytes, its lower half opens one and tells the desktop what it got */
const APP = `<!doctype html><title>Ember Reach</title><style>html,body{margin:0;height:100%}button,label{display:block;width:100%;height:50vh;font:20px sans-serif;box-sizing:border-box}</style><button id=s>Save</button><label>Open<input id=f type=file accept=".mid,.mp3,audio/midi,audio/mpeg" style="opacity:0"></label>
<script>s.onclick=()=>{const b=new Uint8Array(300000).map((x,i)=>i*7&255),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([b],{type:'audio/mpeg'}));a.download='First-steps.mp3';document.body.append(a);a.click()};
f.onchange=async()=>{const x=f.files[0];parent.postMessage({nf:x?x.name+' '+x.size+' '+new Uint8Array(await x.arrayBuffer())[1]:'none'},'*')};f.oncancel=()=>parent.postMessage({nf:'cancelled'},'*')</script>`;
(async () => { let mine = null;
	try {
		for (const f of ['progs', 'progs-page']) fs.writeFileSync(path.join(D, f), f == 'progs' ? '1' : APP); ST.state(D, {}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} cp.execSync('mkfifo ' + TEV); const lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
		NP = cp.spawn(BIN, ['--size=1920x1080', '--draw=soft', '--base=http://127.0.0.1:' + PORT], {env: Object.assign({}, env0, {HOME: D, XDG_DOWNLOAD_DIR: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_INCOMING: IN, RUDOLF_NATIVE_TEST_EVAL: TEV, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'}), stdio: ['ignore', lg, lg], cwd: D});
		await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(4000);
		const c = await menuOpen(K); await until(async () => await ev(K, "String(!!document.querySelector('iframe'))") == 'true', 30000); await wait(1500); await ev(K, "(()=>{addEventListener('message',e=>{if(e.data&&e.data.nf)window.SAYS=e.data.nf});return 1})()");
		const press = at => { const c = client(K); xdo('mousemove ' + Math.round(c.x + c.w / 2) + ' ' + Math.round(c.y + c.h * at) + ' click 1') }, before = ls(D);
		press(.3); await until(() => ls(IN).includes('app~First-steps.mp3'), 10000); const f = path.join(IN, 'app~First-steps.mp3'), b = fs.existsSync(f) ? fs.readFileSync(f) : Buffer.alloc(0);
		ok('1. a download the desktop\'s own script did not see (appsave165.js): where every download goes, whole, marked as an app\'s', c && b.length == 300000 && b[1] == 7, {c, in: ls(IN), n: b.length});
		ok('2. ...nothing of it in the home of the user the desktop runs as, and no piece left behind', !ls(D).some(x => /first-steps/i.test(x)) && !ls(IN).some(x => /crdownload/.test(x)), {d: ls(D).filter(x => !before.includes(x)), in: ls(IN)});
		press(.3); await until(() => ls(IN).length > 1, 10000); await wait(300); ok('3. saved again: beside the first one, which stays', ls(IN).sort().join() == 'app~1-First-steps.mp3,app~First-steps.mp3', ls(IN));

		press(.75); await until(() => client('explorer'), 25000); await wait(3000); const ex = client('explorer'), q = await ev('explorer', "document.body.innerText.replace(/\\s+/g,' ').slice(0,3000)"); cp.execSync('import -window root ' + path.join(OUT, 'nfiles-open.png'), {env: env0});
		ok('4. Open: File Explorer asks, for the app by its name, and no dialog of GTK\'s is there', ex && / Open for Ember Reach$/.test(ex.line) && /Cancel/.test(q || '') && !tops().length, {ex, q: (q || '').slice(0, 300), t: tops()});
		const pick = js => ev('explorer', js); await pick("(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()=='Cancel');b&&b.click();return String(!!b)})()"); await until(() => !client('explorer'), 10000); await wait(700); const s5 = await says();
		ok('5. Cancel: it closes, and the app got nothing', !client('explorer') && (s5 == '' || s5 == 'cancelled'), s5);

		let can = true; try { fs.mkdirSync('/home/rudolf/Music', {recursive: true}); mine = '/home/rudolf/Music/NFILES165.MP3'; fs.writeFileSync(mine, Buffer.from([1, 77, 3])) } catch (e) { can = false; mine = null }
		if (!can) console.log('SKIP 6 to 8: /home/rudolf cannot be written here');
		else {
			await ev(K, "(()=>{vfsWrite([...homePath('MUSIC'),'NFILES165.MP3'],'abc');vfsWrite([...homePath('MUSIC'),'NOTES.TXT'],'abc');return 1})()"); await ev(K, "(()=>{window.SAYS='';window.__rudolfLsFlush&&__rudolfLsFlush();return 1})()"); await wait(2500);
			press(.75); await until(() => client('explorer'), 25000); await wait(3500); const n = await pick("document.body.innerText"), sel = await pick("(()=>{const r=[...document.querySelectorAll('.xp25 tr,.xp25 .gi')].find(r=>/NFILES165/.test(r.textContent));if(!r)return 'none';r.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));r.click();return 'row'})()"); await wait(400);
			cp.execSync('import -window root ' + path.join(OUT, 'nfiles-pick.png'), {env: env0}); await pick("(()=>{const b=[...document.querySelectorAll('button')].filter(b=>b.textContent.trim()=='Open').at(-1);b&&b.click();return String(!!b)})()"); await until(async () => await says(), 12000); const s6 = await says();
			ok('6. a song chosen in the account\'s Music: the app gets that very file', s6 == 'NFILES165.MP3 3 77', {s6, sel, n: (n || '').slice(0, 400)});
			ok('7. ...only the kinds the app asked for were offered', !/NOTES\.TXT/.test(n || ''), (n || '').slice(0, 600));
			/* an answer no File Explorer gave: a path outside, one with .., a hidden one, a stale number */
			await ev(K, "(()=>{window.SAYS='';window.__nativeFiles=async m=>{window.FID=m.fid;return 1};return 1})()"); press(.75); await until(async () => +await ev(K, 'String(window.FID||0)') > 0, 8000);
			await ev(K, "(()=>{oaPost({op:'files',fid:window.FID-1,paths:['/home/rudolf/Music/NFILES165.MP3']});oaPost({op:'files',fid:window.FID,paths:['/etc/passwd','/home/rudolf/../../etc/passwd','/home/rudolf/.rudolf-ls.json']});return 1})()"); await wait(1500); const s8 = await says();
			ok('8. an answer with files outside the account\'s folders, or for another question: nothing is handed over', s8 == '' || s8 == 'cancelled', s8);
		}
		/* as rudolfd sends a package's page (pkgserve165_t.js): with the desktop's own script, so the song is asked about and no download starts */
		const PS = ((fs.readFileSync(path.join(__dirname, '../../sys/rudolfd.c'), 'utf8').match(/static const char PS\[\] = "(.*?)";/) || [])[1] || '').replace(/\\"/g, '"'); fs.writeFileSync(path.join(D, 'progs-page'), APP.replace('<title>', '<head>' + PS + '<title>'));
		await ev(K, "(()=>{const f=document.querySelector('iframe');f.src=f.src+'?2';return 1})()"); await wait(2500); const in0 = ls(IN).length; press(.3); await until(() => client('explorer'), 25000); await wait(3000); const sx = client('explorer'), sq = await ev('explorer', "(()=>{const b=document.querySelector('.xpk');return b?b.closest('.win').querySelector('.ad').value+' | '+b.querySelector('.xpk-nm').value:''})()"); cp.execSync('import -window root ' + path.join(OUT, 'nfiles-save.png'), {env: env0});
		ok('10. a song saved by the app: File Explorer asks where, for the app by its name, in Music', sx && / for Ember Reach$/.test(sx.line) && /\\MUSIC \| First-steps\.mp3/i.test(sq || ''), {sx, sq});
		await ev('explorer', "(()=>{document.querySelector('.xpk-ok').click();return 1})()"); const there = await until(async () => await ev(K, "String(Object.keys(node(homePath('MUSIC'))).some(k=>/^first-steps\\.mp3$/i.test(k)))") == 'true', 12000);
		ok('11. Save: the song is in Music, and no download was made of it', there && ls(IN).length == in0, {there, in: ls(IN)});
		await ev(K, "(()=>{svj(svwK(),2);return 1})()"); press(.3); ok('12. "Save it in the folder that fits": at once, beside the first one', await until(async () => await ev(K, "String(Object.keys(node(homePath('MUSIC'))).some(k=>/^first-steps \\(2\\)\\.mp3$/i.test(k)))") == 'true', 12000) && !client('explorer'));
		const log = fs.readFileSync(path.join(OUT, 'native.log'), 'utf8'); ok('9. the shell lives, with no complaint of GTK\'s', NP.exitCode === null && !/CRITICAL|Sanitizer/.test(log), log.split('\n').filter(x => /CRITICAL|Sanitizer/.test(x)).slice(0, 4));
	} catch (e) { ok('the test itself: ' + e.message, false, String(e.stack).slice(0, 500)) }
	if (mine) try { fs.unlinkSync(mine) } catch (e) {} if (NP) { NP.kill(); await wait(500) } console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1) })();
