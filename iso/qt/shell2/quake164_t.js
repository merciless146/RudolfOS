// 1.6.4, track Q: Quake Engine gets its free game data (LibreQuake, the Library's rudolf-quake package) and plays it, every
// step a person takes, in Chromium mode (the baseline): no data; Get free game data (asked first; Not now; a failed download said
// plainly; the download, file by file); Play, drawn and going on; the mouse captured by a click, the game's menu with Esc, a new
// game, sound, the keyboard and the mouse; the mouse let go and captured again by the next click (it could not: with no GPU
// canvas, null == gcv held when it was let go, so the status said "captured" for ever and a click never asked again); a saved
// game written and loaded; the window maximized, made smaller and full screen (the game as large as each allows, 4:3: it stayed
// 640x480 in the middle); closed, signed out and in again (kept in the home, nothing downloaded again); a second account;
// Import ZIP of a release's layout; Add data; 🗂 Add mod folder (the folder chooser, the mod kept as a game of its own: Add data put a
// mod's files flat into ID1, its PAK0.PAK over LibreQuake's) and the mod played; Import ZIP of a map pack (its maps went into ID1's top, never
// found by "map"); files already in ID1 replaced only when the person says so (Import ZIP, Add data, Get free game data and Add mod
// folder wrote over LibreQuake's PAK0.PAK, or the person's own, without asking). Lite and Native take the steps of quake164_steps.js (iso/qt/webkit/quake164_ci.py,
// iso/qt/native/quake164_t.js). The desktop page with a stand-in rudolfd answering as the real one does (rpk's status, the
// install job, the account's home on a disk in memory, the installed package served at /pkg/rudolf-quake/www/ from the Library's
// real files).
//   node quake164_t.js [CHROME]   (build iso/www first; the Library's files are read from a rudolfos-library checkout next to
//   this repository, ../rudolfos-library/apps/rudolf-quake/www, or QUAKE164_LIB)
const {chromium} = require('playwright'); const {STEPS} = require('./quake164_steps.js'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www');
const LIBQ = process.env.QUAKE164_LIB || path.join(ROOT, '../rudolfos-library/apps/rudolf-quake/www');
const PORT = +process.env.QUAKE164_PORT || 8641;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const LIB = 'https://merciless146.github.io/rudolfos-library';
const AV = {'rudolf-quake': {name: 'rudolf-quake', version: '1.0.0', kind: 'addon', size: 21090376, title: 'Quake', summary: 'The classic first-person shooter', icon: '🎯', license: 'GPL-2.0-or-later (engine), BSD-3-Clause (LibreQuake data)', source: LIB, library: true, installed: null}};
const M = {inst: {}, calls: [], job: {running: false, status: 0, log: ''}, fail: false, served: {}};
const status = () => ({ok: true, persistent: true, sources: [{loc: LIB, type: 'web', ok: true, library: true, count: 1, serial: 202612200000, checked: Math.floor(Date.now() / 1000)}],
  installed: Object.values(M.inst), available: Object.values(AV).map(a => ({...a, installed: M.inst[a.name] ? M.inst[a.name].version : null}))});
// the account's home (rudolfd's home/*), a disk in memory
const FSH = new Map();   // the computer's files: path -> bytes
const DISK = new Map(), KEYS = new Map(), OPEN = new Set(); let VN = 1; const ver = () => 'v' + (VN++);
const mk = a => { if (!DISK.has(a)) { const m = new Map(); ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', '.Trash', '.rudolf'].forEach(x => m.set(x, {d: 1})); DISK.set(a, m) } return DISK.get(a) };
const parents = (m, rel) => { const p = rel.split('/'); for (let i = 1; i < p.length; i++) { const k = p.slice(0, i).join('/'); if (!m.has(k)) m.set(k, {d: 1}) } };
const under = (k, rel) => k == rel || k.startsWith(rel + '/');
function api(method, a, q, body) { const p = new URLSearchParams(q || ''); M.calls.push(a + (q ? '?' + q : ''));
  const n = p.get('name');
  if (a == 'pkg/status') return [200, status()];
  if (a == 'pkg/install') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; if (M.fail) { M.job = {running: false, status: 1, log: 'rpk: could not download rudolf-quake'}; return [200, {ok: true}] }
    const x = AV[n]; M.inst[n] = {name: n, version: x.version, kind: x.kind, title: x.title, summary: x.summary, icon: x.icon, license: x.license, signed: 'library', mounted: true, update: null}; M.job = {running: false, status: 0, log: 'Installed ' + n}; return [200, {ok: true}] }
  if (a == 'job') return [200, {ok: true, ...M.job}];
  if (a == 'net') return [200, {ok: true, interfaces: [{name: 'eth0', state: 'up', ip: '10.0.2.15', default: true}]}];
  const acct = p.get('acct'), m = acct && DISK.get(acct);
  if (a == 'home') return [200, {ok: true, supported: true, accounts: [...DISK.keys()].map(id => ({id, unlocked: OPEN.has(id)})), session: ''}];
  if (a == 'home/unlock') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; const k = body.toString(); if (!/^[0-9a-f]{128}$/.test(k)) return [400, {ok: false, error: 'bad key'}];
    if (KEYS.has(acct) && KEYS.get(acct) != k) return [403, {ok: false, error: 'wrong key'}]; KEYS.set(acct, k); mk(acct); OPEN.add(acct); return [200, {ok: true}] }
  if (a == 'home/lock') { OPEN.delete(acct); return [200, {ok: true}] }
  if (a == 'dl/incoming' || a == 'dl/quarantine' || a == 'dl/home') return [200, {ok: true, items: []}];
  // the computer's own folders (rudolfd's fs/list and fs/read, as the account's user): a mod's folder in Downloads, for picker26.js's folder chooser
  if (a == 'fs/list') { const d = p.get('path'), pre = d.replace(/\/$/, '') + '/', seen = new Map();
    if (!/^\/home\/rudolf\/[A-Za-z]/.test(d)) return [404, {ok: false, error: 'no such folder'}];
    for (const [k, b] of FSH) if (k.startsWith(pre)) { const r = k.slice(pre.length).split('/'); if (!seen.has(r[0])) seen.set(r[0], r.length > 1 ? {name: r[0], dir: true, size: 0, mtime: 0} : {name: r[0], dir: false, size: b.length, mtime: 1766300000000}) }
    return [200, {ok: true, items: [...seen.values()]}] }
  if (a == 'fs/read') { const b = FSH.get(p.get('path')); M.calls.push('read ' + p.get('path')); return b ? [200, b] : [404, {ok: false, error: 'no such file'}] }
  if (!a.startsWith('home/')) return [200, {ok: true}];
  if (!OPEN.has(acct)) return [423, {ok: false, error: 'the account\'s folder is locked'}];
  const rel = p.get('path') || '';
  if (a == 'home/tree' || a == 'home/list') { const items = [...m].filter(([k]) => !rel || k.startsWith(rel + '/')).filter(([k]) => a == 'home/tree' || !k.slice(rel ? rel.length + 1 : 0).includes('/'));
    return [200, {ok: true, items: items.map(([k, x]) => x.d ? {p: k, d: 1, s: 0, m: 0, v: 'd'} : {p: k, d: 0, s: x.b.length, m: 0, v: x.v}), more: false}] }
  if (a == 'home/read') { const x = m.get(rel); return x && !x.d ? [200, x.b] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/stat') { const x = m.get(rel); return x ? [200, {ok: true, item: {p: rel, d: x.d ? 1 : 0}}] : [404, {ok: false, error: 'not found'}] }
  if (method != 'POST') return [400, {ok: false, error: 'use POST'}];
  if (a == 'home/write') { const x = m.get(rel), base = p.get('base'), part = p.get('part') == '1', fin = p.get('final') == '1';
    const nm = rel.split('/').pop(), tmp = rel.slice(0, rel.length - nm.length) + '.' + nm + '.rudolf-part';
    if (!part && base == 'new' && x) return [409, {ok: false, conflict: true, error: 'a file with that name already exists', v: x.v}];
    if (!part && base && base != 'new' && x && x.v != base) return [409, {ok: false, conflict: true, error: 'the file was changed meanwhile', v: x.v}];
    parents(m, rel);
    if (part) { const t = m.get(tmp); m.set(tmp, {b: Buffer.concat([t ? t.b : Buffer.alloc(0), body]), v: 'part'}); return [200, {ok: true, v: 'part'}] }
    let b = Buffer.from(body); if (fin) { const t = m.get(tmp); b = Buffer.concat([t ? t.b : Buffer.alloc(0), body]); m.delete(tmp) }
    const v = ver(); m.set(rel, {b, v}); return [200, {ok: true, v}] }
  if (a == 'home/mkdir') { parents(m, rel + '/x'); m.set(rel, {d: 1}); return [200, {ok: true}] }
  if (a == 'home/delete') { [...m.keys()].forEach(k => { if (under(k, rel)) m.delete(k) }); return [200, {ok: true}] }
  if (a == 'home/rename' || a == 'home/copy') { const f = p.get('from'), t = p.get('to'); if (!m.has(f)) return [404, {ok: false, error: 'not found'}];
    if (m.has(t) && p.get('replace') != '1') return [409, {ok: false, error: 'something with that name is already there'}];
    [...m.keys()].forEach(k => { if (under(k, t)) m.delete(k) }); parents(m, t);
    for (const [k, x] of [...m]) if (under(k, f)) { m.set(t + k.slice(f.length), x.d ? {d: 1} : {b: x.b, v: a == 'home/copy' ? ver() : x.v}); if (a == 'home/rename') m.delete(k) }
    return [200, {ok: true}] }
  return [404, {ok: false, error: 'unknown'}] }
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const ch = [];
  q.on('data', c => ch.push(c)); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200, {'content-type': 'application/json'}); s.end('{"ok":true,"events":[]}') }, 20000);
    if (u.startsWith('/api/')) { const [st, b] = api(q.method, u.slice(5), qs, Buffer.concat(ch));
      if (Buffer.isBuffer(b)) { s.writeHead(st, {'content-type': 'application/octet-stream'}); return s.end(b) }
      s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(b)) }
    // an installed package's files at /pkg/<name>/www/ (rudolfd: only while it is installed and mounted)
    const m = u.match(/^\/pkg\/rudolf-quake\/www\/([a-z0-9._-]+)$/);
    if (m) { const f = path.join(LIBQ, m[1]); if (M.inst['rudolf-quake'] && fs.existsSync(f)) { M.served[m[1]] = (M.served[m[1]] || 0) + 1; s.writeHead(200, {'content-type': m[1].endsWith('.json') ? 'application/json' : 'text/plain', 'access-control-allow-origin': '*'}); return fs.createReadStream(f).pipe(s) } s.writeHead(404); return s.end() }
    const f = path.join(WWW, path.normalize(u)); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200, {'content-type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'}); return s.end(fs.readFileSync(f)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1280, height: 860}}); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  const q = s => p.evaluate(s);
  await p.addInitScript(() => { window.__snd = {start: 0, peak: 0}; const st = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function () { window.__snd.start++; try { const d = this.buffer.getChannelData(0); for (let i = 0; i < d.length; i += 7) window.__snd.peak = Math.max(window.__snd.peak, Math.abs(d[i])) } catch (e) {} return st.apply(this, arguments) } });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof quakeApp == 'function' && typeof libNeed == 'function' && fs['C:'] && typeof FSLOADED != 'undefined' && FSLOADED, null, {timeout: 30000});
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});localStorage.setItem('bd95lib52',JSON.stringify({done:1}));
    window.IN=async(n,pw)=>{const a=ACCTS.find(x=>x.n==n);if(USER)userLogout();USER=a;await userLogin(a,pw);return true};
    ACCTS.length=0;ACCTS.push({n:'joe',h:await pwMake('j1'),r:'admin',id:'u-joe'},{n:'ann',h:await pwMake('a1'),r:'user',id:'u-ann'});saveUser();await IN('joe','j1');await new Promise(r=>setTimeout(r,1500));wins.slice().forEach(w=>w.close());return 1})()`);
  const dlgBtn = async re => { await p.waitForSelector('.natdlg', {timeout: 8000}).catch(() => {}); return p.evaluate(re => { const d = document.querySelector('.natdlg'); if (!d) return null; const t = d.innerText; [...d.querySelectorAll('button')].find(x => new RegExp(re).test(x.textContent)).click(); return t }, re) };
  const say = () => q("QAPP.W.body.querySelector('.qkst').textContent");
  const S = () => q("(()=>{const s=QAPP.Q.state();return {...s,map:QAPP.Q.mapname()}})()");
  const pix = () => q("(()=>{const c=QAPP.W.body.querySelector('.qcv');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let h=0,nz=0;for(let i=0;i<d.length;i+=40){h=(h*31+d[i]+d[i+1]*7+d[i+2]*13)>>>0;if(d[i]|d[i+1]|d[i+2])nz++}return {h,nz,n:d.length/40}})()");
  const box = () => q("(()=>{const c=[...QAPP.W.body.querySelectorAll('.qcv,.qgpu')].find(x=>x.style.display!='none');const r=c.getBoundingClientRect(),g=QAPP.W.body.querySelector('.qstage').getBoundingClientRect(),k=Math.min(r.width/c.width,r.height/c.height);return {cw:Math.round(c.width*k),ch:Math.round(c.height*k),sw:Math.round(g.width),sh:Math.round(g.height),fs:!!document.fullscreenElement}})()");
  const fills = x => Math.abs(x.cw / x.ch - 4 / 3) < 0.02 && (x.cw >= x.sw - 8 || x.ch >= x.sh - 8);   // the picture as large as the screen allows, 4:3
  const getFree = async () => { await q("QAPP.W.say('');QAPP.W.body.querySelector('.qfree').click()"); const d = await dlgBtn('Download'); const says = []; const t0 = Date.now();
    while (Date.now() - t0 < 180000) { const s = await say(); if (says.at(-1) != s) says.push(s); if (!/Downloading|ready|Starting/.test(s) && (/Installed|not|could|damaged|cannot/i.test(s))) break; await wait(150) } return {d, says} };
  const installs = () => M.calls.filter(c => c == 'pkg/install?name=rudolf-quake').length;
  // 1. no data
  await q('quakeApp()'); await wait(500);
  const t1 = await q("QAPP.W.body.innerText.replace(/\\s+/g,' ')");
  ok('1. Quake Engine opens with no data: says so, Play is off, Get free game data is there', /No game data yet/.test(t1) && await q("QAPP.W.body.querySelector('.qp').disabled") && /Get free game data/.test(t1), t1);
  // 2. refused, then a failed download: said plainly, nothing installed
  await q("QAPP.W.body.querySelector('.qfree').click()"); const d2 = await dlgBtn('Not now'); await wait(800);
  ok('2. Get free game data asks first (the Library, the size); Not now downloads nothing and says where to get it', /Rudolf OS Library \(21 MB\)/.test(d2 || '') && installs() == 0 && /App Store › Rudolf OS Library/.test(await say()), [d2, await say()]);
  M.fail = true; const r3 = await getFree(); M.fail = false;
  ok('3. a download that fails is said plainly, and the button works again', installs() == 1 && /not downloaded/.test(r3.says.at(-1)) && !await q("QAPP.W.body.querySelector('.qfree').disabled") && !await q('qGames().length'), r3.says);
  // 4. the download
  const r4 = await getFree();
  ok('4. Download: rpk installs the Library package (its signature checked by rpk), progress file by file, then Installed', installs() == 2 && r4.says.some(s => /Downloading free game data… 1\/5 \(PAK0\.PAK\)/.test(s)) && /Installed LibreQuake demo data\. Press Play/.test(r4.says.at(-1)), r4.says);
  const files = await q("JSON.stringify(Object.keys(node(QROOT).ID1||{}).sort())");
  ok('5. the manifest\'s files are in C:\\PROGRAMS\\QUAKE\\ID1, and Play is on', files == JSON.stringify(['LIBREQUAKE-COPYING.TXT', 'LIBREQUAKE-CREDITS.TXT', 'PAK0.PAK', 'PAK1.PAK', 'PAK2.PAK']) && !await q("QAPP.W.body.querySelector('.qp').disabled"), files);
  // 6. Play
  await q("QAPP.W.body.querySelector('.qp').click()"); await wait(5000);
  const s6 = await S(), p6a = await pix(); await wait(600); const s6b = await S();
  ok('6. Play: the engine starts with the free data and draws (not blank, frames going on), at full speed', s6.cls >= 1 && !s6.dead && p6a.nz > p6a.n / 3 && s6b.frames > s6.frames + 10 && await q('QAPP.W.fps') >= 20, {s6, s6b, p6a, fps: await q('QAPP.W.fps')});
  // 7. the mouse captured by a click; the menu with Esc; a new game
  await p.click('.qcv'); await wait(300);
  ok('7. a click on the screen captures the mouse', /mouse captured/.test(await say()) && await q("document.pointerLockElement==QAPP.W.body.querySelector('.qcv')"), await say());
  await p.keyboard.press('Escape'); await wait(400); const k7 = (await S()).keyDest;
  await p.keyboard.press('Enter'); await wait(300); await p.keyboard.press('Enter'); await wait(4000);
  const s8 = await S();
  ok('8. Esc opens the game\'s menu; Single Player › New Game loads the first level', k7 == 3 && s8.server == 1 && s8.cls == 2 && s8.health == 100 && s8.map.length > 0, {k7, s8});
  const snd = await q('window.__snd');
  ok('9. sound plays (the mixer\'s buffers, not silent)', snd.start > 50 && snd.peak > 0.01, snd);
  const a10 = await pix(); await p.keyboard.down('ArrowLeft'); await wait(700); await p.keyboard.up('ArrowLeft'); const b10 = await pix();
  await p.mouse.move(640, 300); await p.mouse.move(700, 300, {steps: 5}); await wait(300); const c10 = await pix();
  ok('10. the keyboard turns the player and the mouse looks around (the picture changes)', a10.h != b10.h && b10.h != c10.h, {a10, b10, c10});
  await q('document.exitPointerLock()'); await wait(1500);
  const l11 = await q("String(document.pointerLockElement&&document.pointerLockElement.className)");
  ok('11. the mouse released (Esc in a browser): the status says so (it said "captured" for ever: null == the absent GPU canvas)', l11 == 'null' && /click the screen to capture the mouse/.test(await say()), [await say(), l11]);
  await p.click('.qcv'); await wait(600);
  ok('12. ...and a click on the screen captures it again (it could not)', await q("document.pointerLockElement==QAPP.W.body.querySelector('.qcv')") && /mouse captured/.test(await say()), await say());
  await q('document.exitPointerLock()'); await wait(1200);
  // save and load
  await q("QAPP.Q.cmd('save quake164')"); await wait(1500);
  const sav = await q("(()=>{const v=node(QROOT).ID1['QUAKE164.SAV'];return typeof v=='string'?v.slice(0,40):String(v)})()");
  await q("QAPP.Q.cmd('map start')"); await wait(2500); await q("QAPP.Q.cmd('load quake164')"); await wait(2500); const s12 = await S();
  ok('13. a saved game is written to C:\\PROGRAMS\\QUAKE\\ID1 and loads again', /^5\n/.test(sav) && s12.server == 1 && s12.health == 100 && /\nload|loading/i.test(await q('QAPP.W.log')), {sav, s12});
  // the window maximized, made smaller and full screen: the picture as large as the screen allows, 4:3 (it stayed 640x480 in the
  // middle of a maximized window or a full screen: the canvas could shrink, max-width/max-height 100%, but never grow)
  const b13 = await box(); await q("QAPP.W.el.querySelector('.mx').click()"); await wait(800); const m13 = await box(), s13 = await S();
  ok('13a. the window maximized: the game grows with it (4:3, as large as the screen allows) and goes on', fills(m13) && m13.cw > b13.cw + 200 && !s13.dead && await q('QAPP.W.running()'), {b13, m13});
  await q("QAPP.W.el.querySelector('.mx').click()"); await wait(300); await q("QAPP.W.el.style.width='480px';QAPP.W.el.style.height='420px'"); await wait(800); const r13 = await box();
  ok('13b. the window made smaller: the game shrinks with it, whole, 4:3', fills(r13) && r13.cw < b13.cw && r13.cw <= r13.sw && r13.ch <= r13.sh, r13);
  await q("QAPP.W.el.style.width='720px';QAPP.W.el.style.height='560px'"); await wait(300);
  await p.click('.qfs'); await wait(1200); const f13 = await box(), vw = await q('[innerWidth,innerHeight]');
  ok('13c. full screen (⛶): the game fills the screen (4:3, as large as it allows)', f13.fs && fills(f13) && f13.sw >= vw[0] - 8 && f13.sh >= vw[1] - 8, {f13, vw});
  await q('document.exitFullscreen()'); await wait(800); const e13 = await box();
  ok('13d. out of full screen: back in the window, the game fitting it', !e13.fs && fills(e13) && Math.abs(e13.cw - b13.cw) <= 8, {e13, b13});
  ok('14. still running after all that', (await S()).dead === false && await q('QAPP.W.running()'));
  // closed, signed out, in again: the data is there, not downloaded again
  await q("QAPP.W.close()"); await wait(300);
  await q("(async()=>{fsFlush();await new Promise(r=>setTimeout(r,800));await HD.chain;userLogout();USER=null;await new Promise(r=>setTimeout(r,500));await IN('joe','j1');await new Promise(r=>setTimeout(r,2500));return 1})()");
  const dj = DISK.get('u-joe') || new Map(), pk = dj.get('Programs/QUAKE/ID1/PAK0.PAK');   // (1.6.5: an account on the disk has no C: drive; its Programs is a folder of its home)
  ok('15. the game data is kept in joe\'s home (its Programs), as the files themselves', pk && pk.b.length == 13341173 && pk.b.slice(0, 4).toString() == 'PACK' && dj.has('Programs/QUAKE/ID1/QUAKE164.SAV'), [...dj.keys()].filter(k => /QUAKE/.test(k)));
  await q('quakeApp()'); await wait(500); const n17 = installs(), sv17 = Object.values(M.served).reduce((a, b) => a + b, 0);
  await q("QAPP.W.body.querySelector('.qp').click()"); await wait(5000); await q("QAPP.Q.cmd('load quake164')"); await wait(2500); const s17 = await S();
  ok('16. opened again: Play at once with the data kept, the saved game loads, nothing downloaded again', /Quake \(ID1\)/.test(await q("QAPP.W.body.querySelector('.qg').selectedOptions[0].textContent")) && s17.server == 1 && installs() == n17 && Object.values(M.served).reduce((a, b) => a + b, 0) == sv17, {s17, n17});
  await q("QAPP.W.close()");
  // a second account: the package is already on the computer, so no second download from the Library
  await q("(async()=>{fsFlush();await new Promise(r=>setTimeout(r,800));await HD.chain;userLogout();USER=null;await new Promise(r=>setTimeout(r,500));await IN('ann','a1');await new Promise(r=>setTimeout(r,2500));wins.slice().forEach(w=>w.close());return 1})()");
  await q('quakeApp()'); await wait(500); const n18 = installs();
  const g18 = await q('qGames().length'); await q("QAPP.W.say('');QAPP.W.body.querySelector('.qfree').click()"); const s18 = []; const t18 = Date.now();
  while (Date.now() - t18 < 120000) { const s = await say(); if (s18.at(-1) != s) s18.push(s); if (/Installed|not|could/.test(s) && !/Downloading/.test(s)) break; await wait(150) }
  const dlg18 = await q("!!document.querySelector('.natdlg')");
  await q("QAPP.W.body.querySelector('.qp').click()"); await wait(5000); const s19 = await S();
  ok('17. a second account: no data of joe\'s; Get free game data asks nothing more and uses the package already there', g18 == 0 && installs() == n18 && !dlg18 && /Installed/.test(s18.at(-1)) && !s19.dead && s19.cls >= 1 && !(DISK.get('u-ann') || new Map()).has('Drive C/PROGRAMS/QUAKE/ID1/QUAKE164.SAV'), {g18, s18, s19});
  await q("QAPP.W.stop()");
  // Import ZIP: a release's layout (its game folder with its PAK files), made-up test files
  const z19 = await q(`(async()=>{const z=new JSZip();const pak=new Uint8Array(64);pak.set([80,65,67,75,12,0,0,0,0,0,0,0]);z.file('librequake-test/lq1/pak0.pak',pak);z.file('librequake-test/lq1/maps/test.bsp',new Uint8Array([29,0,0,0]));z.file('librequake-test/README.txt','a test');
    const u=await z.generateAsync({type:'uint8array'});const r=await qImportZip(u,()=>{});QAPP.W.body.querySelector('.qg')&&0;return {r,games:qGames(),lq:Object.keys(node(QROOT).LQ1||{}).sort(),maps:Object.keys((node(QROOT).LQ1||{}).MAPS||{})}})()`);
  ok('18. Import ZIP of a release: its game folder kept (LQ1, a mod in the Game list), with its maps', z19.r.n >= 2 && z19.games.includes('lq1') && z19.lq.includes('PAK0.PAK') && z19.maps.includes('TEST.BSP'), z19);
  // Add data: a map file goes into the chosen game's MAPS
  await q("(()=>{const s=QAPP.W.body.querySelector('.qg');QAPP.W.stop();return 1})()");
  await p.evaluate(() => { const s = QAPP.W.body.querySelector('.qg'); s.value = 'id1'; s.dispatchEvent(new Event('change')) });
  await p.setInputFiles('.qf', [{name: 'e9m9.bsp', mimeType: 'application/octet-stream', buffer: Buffer.from([29, 0, 0, 0, 1, 2, 3])}]); await wait(800);
  ok('19. Add data: a map added goes into ID1\\MAPS and is said', await q("!!(node(QROOT).ID1.MAPS||{})['E9M9.BSP']") && /1 file\(s\) added/.test(await say()), await say());
  // Add mod folder: a mod's folder (made up from LibreQuake's start map: its own PAK0.PAK holding maps/q164.bsp, a loose MAPS\Q164B.BSP,
  // a README and a program that is not game data) chosen in the system's folder chooser, kept as a game of its own and played. Add data
  // put the files chosen into the game chosen (ID1) and flat: the mod's PAK0.PAK took the place of LibreQuake's, its MAPS folder lost.
  await p.evaluate(STEPS); const mf = await q('__q164modfiles()');
  const MOD = '/home/rudolf/Downloads/LQMOD'; FSH.set(MOD + '/PAK0.PAK', Buffer.from(mf.pak, 'base64')); FSH.set(MOD + '/MAPS/Q164B.BSP', Buffer.from(mf.bsp, 'base64'));
  FSH.set(MOD + '/README.TXT', Buffer.from('LQMOD: a made-up test mod\n')); FSH.set(MOD + '/SETUP.EXE', Buffer.from([77, 90, 0, 0])); FSH.set('/home/rudolf/Downloads/notes.txt', Buffer.from('x'));
  await q("QAPP.W.say('')"); await p.click('.qmod'); await p.waitForSelector('.rfpick .pkr', {timeout: 8000}).catch(() => {});
  const rows = await q("[...document.querySelectorAll('.rfpick .pkr')].map(r=>r.textContent.trim())");
  await p.click('.rfpick .pkr >> text=LQMOD'); await p.click('.rfpick .rfok'); const t20 = Date.now(); while (Date.now() - t20 < 30000 && !/^Added|no Quake|too /.test(await say())) await wait(150);
  const m20 = await q('__q164modstate()');
  ok('20. 🗂 Add mod folder: the folder chooser lists folders only; the mod is kept as C:\\PROGRAMS\\QUAKE\\LQMOD, its folders in place, chosen in the Game list, said', JSON.stringify(rows) == JSON.stringify(['📁 LQMOD']) &&
    JSON.stringify(m20.mod) == JSON.stringify(['MAPS', 'PAK0.PAK', 'README.TXT']) && m20.maps.includes('Q164B.BSP') && m20.games.includes('lqmod') && m20.chosen == 'lqmod' && /Added 3 file\(s\) as the mod LQMOD/.test(m20.say), {rows, m20});
  ok('21. ...LibreQuake\'s own PAK0.PAK untouched, and a program in the folder is not read', m20.pak0 == mf.pak0 && m20.modpak == Buffer.from(mf.pak, 'base64').length && !M.calls.some(c => /SETUP\.EXE/.test(c)), {m20, pak0: mf.pak0});
  const g22 = await q('__q164modplay()');
  ok('22. Play with the mod: -game lqmod, its map in its own PAK0.PAK and its loose map in MAPS\\ both load and draw', g22.start && g22.game == 'lqmod' && g22.q164.ok && g22.q164b.ok && g22.q164.nz > g22.q164.n / 3 && g22.alive, g22);
  await q("(()=>{const s=QAPP.W.body.querySelector('.qg');s.value='id1';s.dispatchEvent(new Event('change'));return 1})()");
  // Import ZIP of a map pack: maps/q164m.bsp below the pack's own folder and q164n.bsp alone, a README, no PAK or PROGS.DAT (made up from
  // LibreQuake's start map). Both maps landed in ID1's top, where "map q164m" is never found.
  const g23 = await q('__q164pack()');
  ok('23. Import ZIP of a map pack: its maps go into ID1\\MAPS (not ID1\'s top), said; LibreQuake\'s PAK0.PAK untouched', g23 && /^Imported 3 file\(s\)/.test(g23.say) && g23.maps.includes('Q164M.BSP') && g23.maps.includes('Q164N.BSP') && !g23.top.length && g23.pak0, g23);
  ok('24. ...and both maps load and draw in Quake (ID1)', g23 && g23.start && g23.game == 'id1' && g23.q164m && g23.q164m.ok && g23.q164n && g23.q164n.ok && g23.q164m.nz > g23.q164m.n / 3 && g23.alive, g23);
  // files already in ID1 replaced only when the person says so (made-up files): Import ZIP, Add data, Get free game data and Add mod
  // folder each wrote over LibreQuake's PAK0.PAK (or a PAK1.PAK of the person's own) without asking
  const g25 = await q('__q164replace()'), C = x => x && /already in Home\/Programs\/QUAKE\/ID1, with other contents/.test(x.asked || '') && /Nothing was added: the files already in Home\/Programs\/QUAKE\/ID1 are kept/.test(x.say) && x.kept && !x.left;
  ok('25. Import ZIP with id1/pak0.pak: asks before replacing PAK0.PAK; Cancel adds nothing (not even the rest)', C(g25.zip) && /Replace PAK0\.PAK\?/.test(g25.zip.asked) && g25.zip.txt, g25.zip);
  ok('26. Add data of a PAK0.PAK: asks; Cancel keeps LibreQuake\'s', C(g25.add), g25.add);
  ok('27. Get free game data over a PAK1.PAK of the person\'s own (another size): asks; Cancel keeps theirs', C(g25.free) && /PAK1\.PAK/.test(g25.free.asked) && g25.free.p0 && g25.free.back, g25.free);
  ok('28. Add mod folder of a folder holding ID1\\PAK0.PAK: asks; Cancel adds nothing', C(g25.mod) && !g25.mod.games.includes('q164x'), g25.mod);
  ok('29. the same file added again asks nothing; a changed one asks, and Replace replaces it', !g25.same.asked && /1 file\(s\) added/.test(g25.same.say) && /Replace MAPS\\Q164R\.BSP\?/.test(g25.map.asked || '') && g25.map.len == 8 && g25.end, {same: g25.same, map: g25.map});
  ok('30. no page error', !errs.length, errs);
  await b.close(); srv.close();
  const pass = R.filter(Boolean).length; console.log(`${pass}/${R.length} passed`); process.exit(pass == R.length ? 0 : 1)
})().catch(e => { console.error(e); process.exit(1) });
