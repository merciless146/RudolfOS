// 1.6.4, track Q: Quake Engine on the native desktop as in Chromium mode (iso/qt/shell2/quake164_t.js, the baseline): its window from the
// Start menu, then in that window (a page of its own there) the steps of iso/qt/shell2/quake164_steps.js: Get free game data from the
// Library's rudolf-quake package (same_rd.py's stand-in: rpk's status, the install job, the package's real files at /pkg/rudolf-quake/www/,
// DIR/quake), Play and the first level drawn; then a person's clicks and keys (xdotool): a click on the game's screen captures the mouse,
// Esc lets it go and the status says so, the next click captures it again (it could not: null == the absent GPU canvas), the keyboard
// turns the player; the window maximized (the game as large as it allows, 4:3), full screen (⛶) and out by Esc; 🗂 Add mod folder (a
// made-up mod kept as a game of its own) and the mod played.
// Run by same_t.sh:   SAME_SCRIPT=quake164_t.js SAME_PORT=8643 SAME_DSP=:91 sh same_t.sh OUT   (QUAKE164_LIB: the package's files; else
// ../rudolfos-library/apps/rudolf-quake/www beside this repository)
const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT;
const LIBQ = process.env.QUAKE164_LIB || path.join(__dirname, '../../../../rudolfos-library/apps/rudolf-quake/www');
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js'), {STEPS} = require('../shell2/quake164_steps.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true}); fs.writeFileSync(path.join(D, 'quake'), LIBQ); try { fs.unlinkSync(path.join(D, 'quake-inst')) } catch (e) {}
let NP = null; const TEV = path.join(D, 'teval');
const nlines = k => { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } };
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2].map(Math.round) };
const mrow = k => { const l = nlines('mrow').find(x => x.split(' ')[1] == k); if (!l) return null; const a = l.split(' ').slice(2).map(Number); return [a[0] + 40, a[1] + a[3] / 2].map(Math.round) };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { const r = await f(); if (r) return r; await wait(200) } return null }
async function ev(js, ms) { const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith('quake ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR); fs.writeSync(fd, 'quake ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd); await until(() => got().length > n0, ms || 10000); const r = got()[n0]; return r == null ? null : r.slice(6) }
/* (what a promise gives: kept in the page, then read) */
async function evp(js, ms) { await ev('(()=>{window.__r=null;(async()=>{try{window.__r=JSON.stringify(await ' + js + ')}catch(e){window.__r=JSON.stringify({err:String(e)+" "+String(e&&e.stack)})}if(window.__r==null)window.__r="1"})();return 1})()'); let r = null; await until(async () => { const x = await ev('window.__r'); if (x && x != 'null') r = x; return r }, ms || 60000); return r ? JSON.parse(r) : null }
const client = () => { const l = nlines('client').find(x => / app=quake /.test(x)); if (!l) return null; const a = l.split(' '); return {x: +a[3], y: +a[4], w: +a[5], h: +a[6]} };
async function menuRow(k) { if (nst('menu') != '1') { const h = nhit('start -'); if (h) xdo('mousemove ' + h.join(' ') + ' click 1') } await until(() => nst('menu') == '1' && nlines('mrow').length > 5, 6000);
  const r0 = (nlines('mrow')[0] || 'mrow x 0 0 0 0').split(' ').slice(2).map(Number); for (let i = 0; i < 40 && !mrow(k); i++) { xdo('mousemove ' + (r0[0] + 60) + ' ' + (r0[1] + 100) + ' click 5'); await wait(150) } return mrow(k) }
async function native() {
  ST.state(D, {}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} cp.execSync('mkfifo ' + TEV);
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEV, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'}), lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
  NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(4000);
  for (let i = 0; i < 3 && !client(); i++) { const q = await menuRow('quake'); if (q) xdo('mousemove ' + q.join(' ') + ' click 1'); await until(client, 20000); if (nst('menu') == '1') xdo('key Escape') }
  ok('Native: Quake Engine opens from the Start menu in a window of its own', !!client(), {client: nlines('client'), mrow: nlines('mrow').slice(0, 3)});
  await until(async () => /true/.test(await ev("String(typeof quakeApp=='function'&&!!(QAPP.W&&wins.includes(QAPP.W)))")), 30000); await wait(2000);
  await ev(STEPS);
  const t1 = await ev("QAPP.W.body.innerText.replace(/\\s+/g,' ')");
  ok('Native: with no data it says so, and Get free game data is there', /No game data yet/.test(t1 || '') && /Get free game data/.test(t1 || ''), t1);
  const f = await evp('__q164free()', 300000);
  ok('Native: Get free game data asks first, rpk installs the Library package, progress then Installed', f && /Rudolf OS Library/.test(f.asked || '') && fs.existsSync(path.join(D, 'quake-inst')) && f.says.some(s => /Downloading free game data/.test(s)) && /Installed LibreQuake demo data/.test(f.says.at(-1)), f);
  ok('Native: the manifest\'s files are in C:\\PROGRAMS\\QUAKE\\ID1, Play on', f && JSON.stringify(f.files) == JSON.stringify(['LIBREQUAKE-COPYING.TXT', 'LIBREQUAKE-CREDITS.TXT', 'PAK0.PAK', 'PAK1.PAK', 'PAK2.PAK']) && f.play, f);
  const g = await evp('__q164play()', 90000);
  ok('Native: Play: the engine starts, the first level loads and is drawn (not blank), at a playable speed', g && g.start && g.level && g.level.health > 0 && g.nz > g.n / 3 && g.fps >= 15, g);
  /* a person's clicks and keys, on the game's screen (the page starts 1 and 35 pixels into the window's frame) */
  const b = await evp('__q164box()'), c = client(); const at = b && c ? [c.x + 1 + b[0] + Math.round(b[2] / 2), c.y + 35 + b[1] + Math.round(b[3] / 2)] : null;
  const lock = async () => { await wait(1500); return evp('__q164lock()') };
  if (at) xdo('mousemove ' + at.join(' ') + ' click 1'); const l1 = await lock();
  ok('Native: a click on the game\'s screen captures the mouse, and says so', l1 && l1.lock && /mouse captured/.test(l1.say), {l1, b, c});
  xdo('key Escape'); const l2 = await lock();
  ok('Native: Esc lets it go, and the status says so (it said "captured" for ever)', l2 && !l2.lock && /click the screen to capture the mouse/.test(l2.say), l2);
  ok('Native: ...and that Esc is not the game\'s too: its menu stays closed, as in Chromium (it opened, so the keys then moved the menu, not the player)', l2 && l2.menu === false, l2);
  if (at) xdo('mousemove ' + at.join(' ') + ' click 1'); const l3 = await lock();
  ok('Native: ...and the next click captures it again (it could not)', l3 && l3.lock && /mouse captured/.test(l3.say), l3);
  const scr = n => { if (!b || !c) return null; const f = path.join(OUT, 'quake.nat-' + n + '.png'); cp.execSync('import -window root -crop ' + b[2] + 'x' + b[3] + '+' + (c.x + 1 + b[0]) + '+' + (c.y + 35 + b[1]) + ' +repage ' + f, {env: env0}); return require('crypto').createHash('md5').update(cp.execSync('convert ' + f + ' rgb:-')).digest('hex') };
  const s1 = scr('turn0'), p1 = await evp('__q164pix()'); xdo('keydown Left'); await wait(800); xdo('keyup Left'); await wait(400); const p2 = await evp('__q164pix()'), s2 = scr('turn1');
  ok('Native: the keyboard turns the player (the picture changes)', p1 && p2 && p1.h != p2.h, [p1, p2]);
  /* (what the screen shows, not only the page's canvas: with no graphics card (--draw=soft) WebKitGTK stopped putting the page on the
     screen once the pointer was locked, so the game froze there while its canvas went on) */
  ok('Native: ...and the screen shows it: the window is still drawn while the mouse is captured', s1 && s2 && s1 != s2, [s1, s2]);
  xdo('key Escape'); await wait(900); xdo('key Escape'); const l4 = await lock();
  ok('Native: with the mouse free, Esc is the game\'s: its menu opens', l4 && !l4.lock && l4.menu === true, l4); xdo('key Escape'); await wait(600);
  /* the window maximized (a double-click on its title bar), then full screen (a click on ⛶) and out by Esc: the game as large as
     the window or the screen allows, 4:3 (it stayed 640x480 in the middle) */
  const f0 = await evp('__q164fit()'), c0 = client();
  if (c0) xdo('mousemove ' + (c0.x + Math.round(c0.w / 2) - 120) + ' ' + (c0.y + 18) + ' click --repeat 2 --delay 120 1');
  await until(() => { const c = client(); return c && c0 && c.w > c0.w + 300 }, 8000); await wait(1500); const f1 = await evp('__q164fit()'), c1 = client();
  ok('Native: the window maximized: the game grows with it (4:3, as large as the window allows) and goes on', f1 && f1.fills && f0 && f1.cw > f0.cw + 200 && f1.run, {f0, f1, c0, c1});
  const fb = await evp('__q164fsb()'); if (fb && c1) xdo('mousemove ' + (c1.x + 1 + fb[0] + Math.round(fb[2] / 2)) + ' ' + (c1.y + 35 + fb[1] + Math.round(fb[3] / 2)) + ' click 1');
  await wait(2500); const f2 = await evp('__q164fit()');
  cp.execSync('import -window root ' + path.join(OUT, 'quake.nat-fs.png'), {env: env0});
  ok('Native: full screen (a click on ⛶): the game fills the screen, 4:3, as large as it allows', f2 && f2.fs && f2.fills && f2.page[0] >= W - 8 && f2.sw >= f2.page[0] - 8 && f1 && f2.cw > f1.cw, {f2, fb, c1});
  xdo('key Escape'); await wait(2000); const f3 = await evp('__q164fit()');
  ok('Native: Esc leaves full screen: the game fits the window again, and goes on', f3 && !f3.fs && f3.fills && f1 && Math.abs(f3.cw - f1.cw) <= 8 && f3.run, f3);
  cp.execSync('import -window root ' + path.join(OUT, 'quake.nat-full.png'), {env: env0});
  /* 🗂 Add mod folder: a made-up mod (LibreQuake's start map in a PAK0.PAK of its own and loose in MAPS) kept as a game of its own, and played */
  const mf = await evp('__q164modfiles()', 60000), ma = await evp('__q164modadd()', 60000), ms = await evp('__q164modstate()', 30000);
  ok('Native: 🗂 Add mod folder: the mod kept as C:\\PROGRAMS\\QUAKE\\LQMOD, its folders in place, chosen in the Game list; LibreQuake\'s PAK0.PAK untouched', ms && mf && JSON.stringify(ms.mod) == JSON.stringify(['MAPS', 'PAK0.PAK', 'README.TXT']) && ms.maps.includes('Q164B.BSP') && ms.chosen == 'lqmod' && ms.pak0 == mf.pak0 && /Added 3 file\(s\) as the mod LQMOD/.test(ms.say), {ma, ms, pak0: mf && mf.pak0});
  const mp = await evp('__q164modplay()', 120000);
  ok('Native: Play with the mod: its map in its own PAK0.PAK and its loose map in MAPS\\ both load and draw', mp && mp.start && mp.game == 'lqmod' && mp.q164.ok && mp.q164b.ok && mp.q164.nz > mp.q164.n / 3, mp);
  const pk = await evp('__q164pack()', 120000);
  ok('Native: Import ZIP of a map pack: its maps go into ID1\\MAPS (they went into ID1\'s top), and both load and draw', pk && /^Imported 3 file\(s\)/.test(pk.say) && pk.maps.includes('Q164M.BSP') && pk.maps.includes('Q164N.BSP') && !pk.top.length && pk.pak0 && pk.start && pk.game == 'id1' && pk.q164m.ok && pk.q164n.ok && pk.q164m.nz > pk.q164m.n / 3, pk);
  /* files already in ID1 replaced only when the person says so (Import ZIP, Add data, Get free game data, Add mod folder wrote over them) */
  const rp = await evp('__q164replace()', 240000), RC = x => x && /already in C:\\PROGRAMS\\QUAKE\\ID1, with other contents/.test(x.asked || '') && /Nothing was added/.test(x.say) && x.kept && !x.left;
  ok('Native: a PAK0.PAK by Import ZIP, Add data or Add mod folder, and Get free game data over a PAK1.PAK of the person\'s own, each asks first; Cancel keeps the file there', rp && RC(rp.zip) && rp.zip.txt && RC(rp.add) && RC(rp.free) && RC(rp.mod), rp);
  ok('Native: the same file again asks nothing; a changed one asks, and Replace replaces it', rp && rp.same && !rp.same.asked && /Replace MAPS\\Q164R\.BSP\?/.test((rp.map || {}).asked || '') && rp.map.len == 8 && rp.end, rp && {same: rp.same, map: rp.map});
  xdo('key Escape'); NP.kill();
}
(async () => {
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
