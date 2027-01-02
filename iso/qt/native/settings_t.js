// 1.6.2 (docs/plan-1.6.2.md Part 39): the native Settings (rudolf-settings) against the web one. The same rudolfd stand-in (same_rd.py with
// DIR/tm: settings_rd.json, the answers each page asks for) for the page's Settings in Chromium (Chromium mode, signed in) and the native
// one under Xvfb:
//   - look: each native page's window body screenshot-compared (pxdiff.py, a pixel one pixel away matching, text anti-aliasing aside):
//     at its top and scrolled to its end, under 2 % (SET_LIMIT), light and dark, the blue accent and two others;
//   - Search in Settings: what each native page shows that the search finds (the page's ssHarvest, read from the page) the same; the
//     same results, in the same order, for the same words typed;
//   - the checklist (settings_checklist.txt, made from settings25.js, setsearch59.js, the pages' modules and their tests): each item done
//     on the native one with the pointer and the keyboard (xdotool) and checked by what it shows (its state file), what it asked of
//     rudolfd (the stand-in's calls) and what it saved (the page's storage, ls.json), against what the page saves for the same steps;
//   - the memory at idle with a page open (RssAnon and PSS) against the web one's (Chromium's renderer for the page as an app window,
//     #app=settings, as Part 38 measured on the host).
// node settings_t.js RUDOLF-SETTINGS DIR OUT PORT DISPLAY [CASES]        (run by settings_t.sh; SET_NOINET=REASON: the network connected, no internet)
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP, ONLY] = process.argv.slice(2);
const LIMIT = +(process.env.SET_LIMIT || 2), TOL = +(process.env.SET_TOL || 32), BASE = 'http://127.0.0.1:' + PORT;
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw, ST = require('./same_state.js');
const NOW = '2026-11-14T09:41:00Z', NOWS = String(Date.parse(NOW) / 1000);
const wait = ms => new Promise(r => setTimeout(r, ms));
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true});
const only = k => !ONLY || ONLY.split(',').includes(k);
/* (Settings' pages; 1.6.4 Part 22: Personalize's, bg to ptr, too, SET_PAGES=ps: native-apps-check.yml's own job for them, the checklist's steps
   on them in this one) */
const PAGES = (process.env.SET_PAGES == 'ps' ? 'bg,lock,face,text,tb,title,colors,night,ssv,snd,ptr' : process.env.SET_PAGES || 'sys,kbd,mouse,upd,about,vol,mm,acc,disp,bt,remote,mob,net,web,notif,devs,apps,stor,priv,sec,health,usr,dev').split(',');
const calls = () => { try { return fs.readFileSync(path.join(D, 'calls'), 'utf8') } catch (e) { return '' } };
const env0 = () => { const e = Object.assign({}, process.env, {DISPLAY: DSP, RUI_BASE: BASE, LC_ALL: 'C.UTF-8', NO_AT_BRIDGE: '1', TZ: 'UTC'}); for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY']) delete e[k]; return e };
const sh = c => cp.execSync(c, {env: env0()}).toString();
const px = (a, b, ra, rb, out) => JSON.parse(cp.execSync(`python3 ${path.join(__dirname, 'pxdiff.py')} ${a} ${b} ${ra.join(',')} ${rb.join(',')} ${TOL} ${out} 1`, {env: Object.assign({}, process.env, {PXDIFF_MAP: '1', PXDIFF_AA: '1'})}).toString());
const MODES = {light: {dm: 'light', darkui: true, accent: '#2563eb'}, dark: {dm: 'dark', darkui: true, accent: '#2563eb'}, 'light-green': {dm: 'light', darkui: true, accent: '#16a34a'}, 'dark-pink': {dm: 'dark', darkui: true, accent: '#db2777'},
  'light-mono13': {dm: 'light', darkui: true, accent: '#2563eb', ff: 'DejaVu Sans Mono', fs: 13}, 'light-mono': {dm: 'light', darkui: true, accent: '#2563eb', ff: 'DejaVu Sans Mono', fs: 14}, 'light-wide': {dm: 'light', darkui: true, accent: '#2563eb', ff: 'DejaVu Sans', fs: 20}, 'light-runik': {dm: 'light', darkui: true, accent: '#2563eb', ff: 'Runik', fs: 13}};
const MORE = {};
// (the pages compared with what only a saved setting shows: Oracle › Fingerprinting's sites set to Off, each with Remove; 1.6.4 Part 17;
//  Part 21, item 12: the preferred video formats switch on)
const LOOKSET = {ofp: {m: 'strict', off: ['example.com', 'example.co.uk']}, oav1: true};
/* (1.6.5 Part 16 item 8: the font modes are run when named in CASES's list or SET_FONTS=1, not in the default run of the four colours) */
const FONTMODES = new Set(['light-mono13', 'light-mono', 'light-wide', 'light-runik']);
let BR, GPU = '';
// ---- the page's Settings (Chromium mode)
// (1.6.4, docs/plan-1.6.4.md Part 22: Personalize's pages, personalize64.js's PS_SEC: the page's personalize(k) and PSW; the native one, the
//  same program started as rudolf-personalize, a link to it, as the release has it)
const PSK = ['bg', 'lock', 'face', 'text', 'tb', 'title', 'colors', 'night', 'ssv', 'snd', 'ptr'], isPs = k => PSK.includes(k);
const BINP = path.join(path.dirname(path.resolve(D)), 'rudolf-personalize');
try { fs.unlinkSync(BINP) } catch (e) {} fs.symlinkSync(path.resolve(BIN), BINP);
/* (the page's window at a page of Settings or Personalize, at the place the native one is compared at: window.__W) */
async function pgOpen(p, k) {
  await p.evaluate(([k, ps]) => { document.querySelectorAll('.ntoast,#ntoasts>*').forEach(e => e.remove()); const O = ps ? SW : PSW; if (O && wins.includes(O)) { O._ok = 1; O.close() }   /* (the other app's window closed; this one's kept, shown at the page) */
    { const o = ps ? PSW : SW, n = o && wins.includes(o) && o.body.querySelector('.sn'); if (n) n.scrollTop = 0 }   /* (1.6.5: the sidebar scrolls by itself now: from its top, as in the native window, started anew for each page) */
    (ps ? personalize : settings)(k); const W = window.__W = ps ? PSW : SW; W.el.style.left = '120px'; W.el.style.top = '60px' }, [k, isPs(k)]);
}
async function signin(mode) {
  ST.state(D, Object.assign({restore: false}, MODES[mode], LOOKSET), MORE);
  const ctx = await BR.newContext({viewport: {width: 1280, height: 800}, deviceScaleFactor: 1, timezoneId: 'UTC'});
  await ctx.clock.install({time: new Date(NOW)});
  await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => /generate_204/.test(r.request().url()) ? r.fulfill({status: 204, body: ''}) : r.abort());
  const p = await ctx.newPage();
  await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && document.getElementById('login') && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await p.clock.runFor(1500); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter');
  await p.waitForFunction(() => typeof USER != 'undefined' && USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000});
  for (let i = 0; i < 12; i++) { await p.clock.runFor(500); await wait(100) }
  // (1.6.4, F2: a folder of the home not opened yet, for Storage and backup: "Not counted yet" and the button that counts it, on both)
  if (PAGES.includes('stor')) await p.evaluate(() => { const o = {}; HOME['Old project'] = o; HD.lz.add(o) });
  return {ctx, p};
}
let SECLOG = null;
async function pageShots(mode, pages) {
  const {ctx, p} = await signin(mode); const out = {};
  try { const l = await p.evaluate(() => localStorage.getItem('bd95seclog')); SECLOG = l ? JSON.parse(l) : null } catch (e) {}
  for (const k of pages) {
    await pgOpen(p, k);
    for (let i = 0; i < 6; i++) { await p.clock.runFor(500); await wait(200) }
    if (!GPU) GPU = await p.evaluate(() => { try { const g = document.createElement('canvas').getContext('webgl'), d = g && g.getExtension('WEBGL_debug_renderer_info'); return d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : g ? 'WebGL available' : 'none' } catch (e) { return '' } });
    await p.evaluate(() => document.querySelectorAll('.ntoast,#ntoasts>*').forEach(e => e.remove())); await p.mouse.move(5, 5); await wait(400);
    const b = await p.evaluate(() => { const r = __W.body.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] });
    for (const at of ['top', 'end']) {
      if (at == 'end') { await p.evaluate(() => { const c = __W.body.querySelector('.sc'); c.scrollTop = c.scrollHeight }); await wait(300) }
      const f = path.join(OUT, `${mode}-${k}-${at}.page.png`); await p.screenshot({path: f}); out[k + '-' + at] = {f, b};
    }
    out[k + '-harv'] = await p.evaluate(k => (typeof SSLIVE == 'object' && SSLIVE[k] || []).map(x => x.join('|')), k);
  }
  await ctx.close(); return out;
}
// ---- the native one
let NP = null; const SF = path.join(D, 'setstate');
const nst = () => { try { return fs.readFileSync(SF, 'utf8') } catch (e) { return '' } };
const line = k => (nst().split('\n').find(x => x.startsWith(k + ' ')) || '').slice(k.length + 1);
const lines = k => nst().split('\n').filter(x => x.startsWith(k + ' ')).map(x => x.slice(k.length + 1));
const rect = n => { const l = line('rect ' + n); return l ? l.split(' ').map(Number) : null };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 15000)) { if (await f()) return true; await wait(100) } return false }
function natStart(page, extra) { try { fs.unlinkSync(SF) } catch (e) {} const e = Object.assign(env0(), {RUDOLF_SET_STATE: SF, RUDOLF_SET_NOW: NOWS, RUDOLF_SET_GPU: GPU, RUDOLF_SET_WWW: path.join(__dirname, '../../www')}, extra || {});
  const q = NP = cp.spawn(isPs(page) ? BINP : BIN, page ? [page] : [], {env: e, stdio: ['ignore', 'pipe', 'pipe']}); q.log = ''; q.stdout.on('data', d => q.log += d); q.stderr.on('data', d => q.log += d) }
function natStop() { if (NP) { NP.kill(); NP = null } }
const xdo = a => sh('xdotool ' + a);
const click = (r, btn) => { xdo(`mousemove ${Math.round(r[0] + r[2] / 2)} ${Math.round(r[1] + r[3] / 2)} click ${btn || 1}`) };
async function natShots(mode, pages) {
  ST.state(D, Object.assign({restore: false}, MODES[mode], LOOKSET), Object.assign({}, MORE, SECLOG ? {bd95seclog: SECLOG} : {})); const out = {};   // (the security log as the page's own sign-in left it)
  for (const k of pages) {
    natStart(k); await until(() => rect('body') && line('page') == k, 20000); await wait(1500); xdo('mousemove 5 5'); await wait(400);
    for (const at of ['top', 'end']) {
      if (at == 'end') { const pg = rect('page'); xdo(`mousemove ${pg[0] + 300} ${Math.min(pg[1] + 200, 600)}`); for (let i = 0; i < 60; i++) xdo('click 5'); xdo('mousemove 5 5'); await wait(800) }
      const f = path.join(OUT, `${mode}-${k}-${at}.nat.png`); sh(`import -window root ${f}`); out[k + '-' + at] = {f, b: rect('body')};
    }
    /* (a view in the middle of a long page: the native one scrolled a few steps, the page then at the same place: pageMid) */
    { const bd = rect('body'); xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300}`); for (let i = 0; i < 60; i++) xdo('click 4'); for (let i = 0; i < 6; i++) xdo('click 5'); xdo('mousemove 5 5'); await wait(800);
      const f = path.join(OUT, `${mode}-${k}-mid.nat.png`); sh(`import -window root ${f}`); out[k + '-mid'] = {f, b: rect('body'), y: +line('scroll')} }
    /* (1.6.3: a long page, Display's ~3,500 px, seen at more places on its way down: 5 steps of the wheel each) */
    for (const at of MIDS[k] || []) { const bd = rect('body'); xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300}`); for (let i = 0; i < 5; i++) xdo('click 5'); xdo('mousemove 5 5'); await wait(800);
      const f = path.join(OUT, `${mode}-${k}-${at}.nat.png`); sh(`import -window root ${f}`); out[k + '-' + at] = {f, b: rect('body'), y: +line('scroll')} }
    try { fs.copyFileSync(SF, path.join(OUT, `${mode}-${k}.state`)) } catch (e) {}   /* (what the native page showed: its parts' places, for comparing) */
    out[k + '-harv'] = lines('harv').filter(x => x.startsWith(k + '|')).map(x => x.split('|').slice(1, 3).join('|') + (x.endsWith('|1') ? '|1' : ''));
    natStop(); await wait(300);
  }
  return out;
}
// ---- Search in Settings: the same results for the same words (the page's ssMatch over its pages, with System and About harvested as shown)
const MIDS = {disp: ['mid2'], bg: ['mid2'], colors: ['mid2'], ptr: ['mid2'], mob: ['mid2', 'mid3'], net: ['mid2', 'mid3', 'mid4', 'mid5'], web: ['mid2', 'mid3'], devs: ['mid2'], apps: ['mid2', 'mid3', 'mid4', 'mid5', 'mid6', 'mid7'], stor: ['mid2', 'mid3', 'mid4', 'mid5'], priv: ['mid2'], sec: ['mid2', 'mid3', 'mid4', 'mid5', 'mid6'], health: ['mid2', 'mid3', 'mid4'], usr: ['mid2']};
const QUERIES = ['time zone', 'sound', 'date', 'wifi', 'dark', 'idle', 'about', 'desktop page', 'lang', 'xyzzy', 'transition speed', 'animation speed', 'slow animations', 'wallpaper', 'cursor', 'taskbar position', 'line icons'];   /* (line icons: 1.6.4, the kinds of icons, found by their heading) */
/* (1.6.4 Part 22: Personalize's own search, over its own pages only) */
const PS_QUERIES = ['dark', 'sound', 'cursor', 'taskbar', 'lock', 'transition speed', 'wifi', 'xyzzy', 'line icons'];
async function pageSearch() {
  const {ctx, p} = await signin('light');
  await p.evaluate(() => { settings('sys') }); for (let i = 0; i < 6; i++) { await p.clock.runFor(500); await wait(150) }
  await p.evaluate(() => { SW.show('about', 1) }); for (let i = 0; i < 6; i++) { await p.clock.runFor(500); await wait(150) }
  const r = {}; for (const q of QUERIES) r[q] = await p.evaluate(q => ssMatch(ssAll(SW.SEC), q).map(e => e.k + '|' + e.t + '|' + e.p), q);
  await p.evaluate(() => { personalize('bg') }); for (let i = 0; i < 6; i++) { await p.clock.runFor(500); await wait(150) }
  const rp = {}; for (const q of PS_QUERIES) rp[q] = await p.evaluate(q => ssMatch(ssAll(PSW.SEC, 'Personalize'), q).map(e => e.k + '|' + e.t + '|' + e.p), q);
  await p.evaluate(() => { PSW._ok = 1; PSW.close() });
  /* (what the page saves for the checklist's steps: Clock analog, 24-hour, the date format, applied) */
  await p.evaluate(() => { SW.show('sys', 1) }); await p.clock.runFor(1000);
  await p.evaluate(() => { const c = SW.body.querySelector('.sc'); const ck = c.querySelector('#ck'); ck.value = 'analog'; ck.dispatchEvent(new Event('change', {bubbles: true}));
    const h = c.querySelector('#h24'); h.checked = true; h.dispatchEvent(new Event('change', {bubbles: true})); const f = c.querySelector('#sdf'); f.value = 'dmy'; f.dispatchEvent(new Event('change', {bubbles: true})); secCommit('sys') });
  await p.clock.runFor(1500); await wait(800);
  const ls = JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data; const saved = JSON.parse(ls['bd95set:' + ST.ACCT] || '{}');
  const rver = await p.evaluate(() => RVER);   /* (the version being built, as the page's About shows it: core25.js's RVER) */
  await ctx.close(); return {r, rp, saved, rver};
}
const stored = () => { const d = JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data; return {acct: JSON.parse(d['bd95set:' + ST.ACCT] || '{}'), all: JSON.parse(d.bd95set || '{}')} };
// (the window's close box, as a window manager asks: WM_DELETE_WINDOW; there is no window manager under the test's Xvfb)
function wmClose() {
  const w = sh("xdotool search --name '^Settings$' | tail -1").trim(); if (!w) return;
  cp.execFileSync('python3', ['-c', `
import ctypes, sys
X = ctypes.cdll.LoadLibrary('libX11.so.6'); X.XOpenDisplay.restype = ctypes.c_void_p; X.XInternAtom.restype = ctypes.c_ulong
d = X.XOpenDisplay(None); w = int(sys.argv[1])
class E(ctypes.Structure): _fields_ = [('type', ctypes.c_int), ('serial', ctypes.c_ulong), ('send_event', ctypes.c_int), ('display', ctypes.c_void_p), ('window', ctypes.c_ulong), ('message_type', ctypes.c_ulong), ('format', ctypes.c_int), ('l', ctypes.c_long * 5)]
e = E(); e.type = 33; e.window = w; e.message_type = X.XInternAtom(ctypes.c_void_p(d), b'WM_PROTOCOLS', 0); e.format = 32; e.l[0] = X.XInternAtom(ctypes.c_void_p(d), b'WM_DELETE_WINDOW', 0)
buf = (ctypes.c_char * 192)(); ctypes.memmove(buf, ctypes.byref(e), ctypes.sizeof(e))
X.XSendEvent(ctypes.c_void_p(d), ctypes.c_ulong(w), 0, 0, buf); X.XFlush(ctypes.c_void_p(d))`, w], {env: env0()});
}
async function checklist(P) {
  ST.state(D, MODES.light, MORE); const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark);
  const focusWin = () => {};   /* (no window manager under the test's Xvfb: X's focus follows the pointer, which is over the window; set by hand, GTK's keys were left unread) */
  natStart('about'); await until(() => rect('body') && line('page') == 'about', 20000); await wait(1200); focusWin();
  ok('1. it opens at the page asked (rudolf-settings about), the search box above the sidebar of the 23 pages (1.6.3 Part 15: Developer)', line('page') == 'about' && rect('search') && nst().split('\n').filter(x => x.startsWith('rect side-')).length == 23, nst().slice(0, 300));
  click(rect('side-sys')); await until(() => line('page') == 'sys', 5000);
  ok('2. a page chosen in the sidebar is shown (System)', line('page') == 'sys', line('page'));
  /* (1.6.5: the wheel past a page's end moved the sidebar and the page up over empty space, as the page's did: setscroll165_t.js) */
  { const wheel = (r, n, b) => { sh(`xdotool mousemove ${Math.round(r[0] + 60)} ${Math.round(r[1] + 60)}`); xdo(`click --repeat ${n} --delay 12 ${b}`) }, B = rect('body'), sc = () => +line('scroll'), at = () => { const s = rect('side'); return [B[0] + s[2], B[1] + 60] };
    click(rect('side-kbd')); await until(() => line('page') == 'kbd', 5000); await wait(600); wheel([B[0], B[1] + 60], 30, 4); await wait(400); const y0 = rect('side')[1]; wheel(at(), 60, 5); await wait(700); const e1 = sc(), y1 = rect('side')[1]; wheel(at(), 25, 5); await wait(700); const e2 = sc(), y2 = rect('side')[1];
    const pg = rect('page'), end = pg[1] + pg[3]; wheel([B[0], B[1] + 60], 30, 5); await wait(700); const y3 = rect('side')[1], e3 = sc(); wheel([B[0], B[1] + 60], 30, 4); wheel(at(), 80, 4); await wait(700);
    ok('2b. the wheel past the end of a page moves nothing else; over the sidebar it scrolls the sidebar alone', e1 > 100 && e1 == e2 && y0 == y1 && y1 == y2 && y3 < y0 && e3 == e2 && Math.abs(end - (B[1] + B[3])) < 40 && rect('side')[1] == y0 && sc() == 0, {e1, e2, e3, y0, y1, y2, y3, end, B});
    click(rect('side-sys')); await until(() => line('page') == 'sys', 5000) }
  { const got = []; for (const q of QUERIES) { click(rect('search')); focusWin(); xdo('key ctrl+a BackSpace'); xdo(`type --delay 15 '${q}'`); await until(() => line('q') == q, 4000); await wait(500); got.push([q, lines('r')]) } fs.writeFileSync(path.join(OUT, 'search.json'), JSON.stringify({native: got, page: P.r}, null, 1));
    const bad = got.filter(([q, r]) => JSON.stringify(r) != JSON.stringify(P.r[q]));
    ok(`4. Search in Settings: the same results in the same order as the page's for ${QUERIES.length} searches`, !bad.length, bad.map(([q, r]) => ({q, native: r.slice(0, 6), page: P.r[q].slice(0, 6)}))) }
  { click(rect('search')); xdo('key ctrl+a BackSpace'); xdo("type --delay 15 'time zone'"); await until(() => line('q') == 'time zone', 4000); await wait(400); xdo('key Down Return'); await until(() => line('hit') != '', 5000);
    ok('5. ...Enter opens the result: System, its Time zone row lit and its control focused', line('page') == 'sys' && line('hit') == 'Time zone' && line('focus') == 'tz', [line('page'), line('hit'), line('focus')]) }
  /* (1.6.4 Part 22: what moved is found from Settings and opened in Personalize, at its page, as the page's ssOpen on the native desktop) */
  { click(rect('search')); xdo('key ctrl+a BackSpace'); xdo("type --delay 15 'night light'"); await until(() => line('q') == 'night light', 4000); await wait(400); const r0 = lines('r')[0] || ''; xdo('key Return'); await until(() => /act open personalize night/.test(nst()), 4000);
    ok('5b. ..."night light": Personalize › Night light first, and Enter asks for Personalize at that page (open personalize night); Settings stays at System', /^night\|Night light\|Personalize$/.test(r0) && /act open personalize night/.test(nst()) && line('page') == 'sys', [r0, lines('act').slice(-2), line('page')]) }
  { click(rect('search')); xdo("type --delay 15 'x'"); await until(() => +line('res') >= 0, 3000); xdo('key Escape'); await until(() => line('res') == '-1', 3000); const a = line('res') == '-1'; xdo('key Escape'); await until(() => line('q') == '', 3000);
    ok('6. ...Escape closes the list, then empties the box', a && line('q') == '') }
  { natStop(); await wait(300); natStart('bg'); await until(() => rect('body') && line('page') == 'bg', 20000); await wait(1200); const got = [];
    const sides = nst().split('\n').filter(x => x.startsWith('rect side-')).map(x => x.split(' ')[1].slice(5));
    for (const q of PS_QUERIES) { click(rect('search')); xdo('key ctrl+a BackSpace'); xdo(`type --delay 15 '${q}'`); await until(() => line('q') == q, 4000); await wait(500); got.push([q, lines('r')]) }
    const bad = got.filter(([q, r]) => JSON.stringify(r) != JSON.stringify(P.rp[q]));
    ok(`4b. Personalize (rudolf-personalize): its own window, its eleven pages in the sidebar (${sides.join(', ')}), and its own search: the same results in the same order as the page's Personalize for ${PS_QUERIES.length} searches`,
      sides.join() == 'bg,lock,face,text,tb,title,colors,night,ssv,snd,ptr' && !bad.length, {sides, bad: bad.map(([q, r]) => ({q, native: r.slice(0, 6), page: P.rp[q].slice(0, 6)}))});
    natStop(); await wait(300); natStart('sys'); await until(() => rect('body') && line('page') == 'sys', 20000); await wait(1200) }
  { click(rect('side-sys')); await until(() => line('page') == 'sys', 4000); await wait(500); focusWin(); xdo('key Up Up Return'); await until(() => line('page') == 'bt', 4000); ok('3. the keyboard: Up, Up and Enter in the sidebar show Bluetooth (native since 1.6.3 PR 6)', line('page') == 'bt' && line('native') == '1', [line('page'), line('focus'), line('sidefoc'), nst().split('\n').filter(x => /^act/.test(x)).join(' / '), NP && NP.log.slice(-300)]) }
  click(rect('side-sys')); await until(() => line('page') == 'sys', 4000); await wait(800);
  /* System: the working copy, Apply, Revert, Reset */
  mark = c0();
  { click(rect('ck')); await until(() => line('menu'), 3000); xdo('key Escape'); await wait(300); xdo('key Down'); await until(() => /set ck analog/.test(nst()), 3000);
    click(rect('h24')); await until(() => /set h24 1/.test(nst()), 3000); click(rect('sdf')); await wait(400); xdo('key Escape'); await wait(200); xdo('key Down Down'); await until(() => /set df dmy/.test(nst()), 3000);
    ok('7. Clock Analog, 24-hour, Date format DD/MM/YYYY: unapplied (● Unapplied changes, Apply and Revert on), nothing saved yet', line('dirty') == '1' && /Unapplied/.test(line('foot')) && line('footen') == '1 1' && !/POST lsync/.test(since()), [line('dirty'), line('foot'), line('footen'), since().slice(-200)]) }
  { click(rect('side-acc')); await until(() => rect('dialog'), 3000); ok('8. another page asked for with unapplied changes: the page\'s Unapplied changes (Keep editing, Revert, Apply)', !!rect('dialog') && /ask guard/.test(nst())); xdo('key Escape'); await until(() => !rect('dialog'), 3000) }
  { click(rect('apply')); await until(() => rect('dialog'), 3000); xdo('key Return'); await until(() => /POST lsync/.test(since()), 4000); await wait(400); const s = stored();
    const want = {ck: P.saved.ck, h24: P.saved.h24, df: P.saved.df};
    ok('9. Apply, confirmed: saved as the page saves the same steps (bd95set:ACCT and bd95set: ck, h24, df)', s.acct.ck == want.ck && s.acct.h24 === want.h24 && s.acct.df == want.df && s.all.ck == want.ck && /Settings applied/.test(line('foot')), {native: s.acct, page: want}) }
  { mark = c0(); click(rect('ck')); await wait(300); xdo('key Escape'); await wait(200); xdo('key Up'); await until(() => line('dirty') == '1', 3000); click(rect('revert')); await until(() => rect('dialog'), 3000); xdo('key Return'); await until(() => line('dirty') == '0', 4000);
    ok('10. Revert: back to the saved settings, nothing saved', line('dirty') == '0' && !/POST lsync/.test(since()) && /Changes reverted/.test(line('foot')), [line('dirty'), line('foot')]) }
  { mark = c0(); click(rect('reset')); await until(() => rect('dialog'), 3000); xdo('key Return'); await until(() => /POST lsync/.test(since()), 4000); await wait(400); const s = stored().acct;
    ok('11. Reset to defaults: digital, 12-hour, YYYY/MM/DD, today, this computer\'s time zone, sharing the language: saved', s.ck == 'digital' && s.h24 === false && s.df == 'ymd' && s.doff === 0 && s.tz == 'UTC' && s.shareLang === true, s) }
  { click(rect('sdn')); await wait(300); { const r = rect('sdt'); xdo(`mousemove ${r[0] + 30} ${r[1] + 10} click 1`) } await wait(200); xdo('key Up'); await until(() => /set doff 86400000/.test(nst()), 3000); ok('12. the date (an administrator): one day on moves the desktop\'s date a day (doff)', /set doff 86400000/.test(nst()), nst().split('\n').filter(x => /doff/.test(x)).slice(-3));
    click(rect('sdn')); await until(() => /set doff 0\b/.test(nst()), 3000); ok('13. ...Use current date: back to today', line('dirty') == '0' || /set doff 0/.test(nst())) }
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 40; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 550) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 550 ? 5 : 4}`); await wait(450) } await wait(300) };
  { mark = c0(); await scrollTo('nts'); click(rect('nts')); await until(() => /POST time\/sync/.test(since()), 4000); ok('14. Set the clock from the internet: rudolfd asked (time/sync)', /POST time\/sync/.test(since())) }
  { mark = c0(); await scrollTo('eng57'); click(rect('eng57')); await wait(300); xdo('key Escape'); await wait(200); xdo('key Up'); await until(() => rect('dialog'), 3000);
    ok('15. Desktop engine: the administrator\'s permission first', /ask engine native/.test(nst()) && !!rect('dialog'));
    xdo('type --delay 30 wrongpw'); xdo('key Return'); await until(() => /POST desktop\/admin/.test(since()), 4000); await wait(500); ok('16. ...a wrong password refused, nothing changed', !/desktop\/engine\?engine/.test(since()));
    xdo(`type --delay 30 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return'); await until(() => /desktop\/engine\?engine=native/.test(since()), 5000); ok('17. ...the right one: desktop/engine?engine=native', /POST desktop\/engine\?engine=native/.test(since()), since().slice(-300)) }
  { mark = c0(); await scrollTo('ir61'); click(rect('ir61')); await until(() => /POST lsync/.test(since()), 4000); await wait(300); const s = stored().acct;
    ok('18. Idle windows: saved at once (idlerest, idlemin), as rest61.js saves them', s.idlerest === true && s.idlemin === 10, s) }
  { click(rect('ck')); await wait(300); xdo('key Escape'); await wait(200); await scrollTo('ck'); click(rect('ck')); await wait(300); xdo('key Escape'); xdo('key Down'); await until(() => line('dirty') == '1', 3000);
    wmClose(); await until(() => /ask close/.test(nst()), 4000);
    ok('19. closing with unapplied changes asks (Keep editing, Discard, Apply)', /ask close/.test(nst()) && NP && NP.exitCode === null) }
  natStop();
  /* About */
  mark = c0(); natStart('about'); await until(() => rect('body') && line('page') == 'about', 20000); await wait(1000); focusWin();
  ok('20. About: the rows from info and sys/status', /GET info/.test(since()) && /GET sys\/status/.test(since()));
  { click(rect('licences')); await until(() => /open help licences/.test(nst()), 3000); ok('21. Licences: the shell opens Help at its Licences', /act open help licences/.test(nst())) }
  { const cp = rect('licences'); xdo(`mousemove ${cp[0] + 230} ${cp[1] + 10} click 1`); await until(() => fs.existsSync(SF + '.copy'), 3000); const t = fs.existsSync(SF + '.copy') ? fs.readFileSync(SF + '.copy', 'utf8') : '';
    ok(`22. Copy details: "Rudolf OS ${P.rver}" (the page's RVER) and each row, as the page copies them`, new RegExp('^Rudolf OS ' + String(P.rver).replace(/\./g, '\\.') + '\n').test(t) && /\nComputer: ASUSTeK COMPUTER INC\. Vivobook 15\nProcessor: 13th Gen/.test(t) && /\nLanguage: en$/.test(t), t.slice(0, 200)) }
  // (Part 15) the desktop page from a file moved to the Developer page: case 23 is checked there
  natStop(); natStart('dev'); await until(() => rect('body') && line('page') == 'dev', 20000); await wait(1500);
  { await scrollTo('updfile'); mark = c0(); const u = rect('updfile'); xdo(`mousemove ${u[0] + u[2] + 60} ${u[1] + 10} click 1`); await until(() => rect('dialog'), 3000); xdo(`type --delay 30 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return'); await until(() => /POST rollback/.test(since()), 5000);
    ok('23. Roll back to the previous page: the administrator\'s permission, then rollback', /POST desktop\/admin/.test(since()) && /POST rollback/.test(since()), since().slice(-200)) }
  natStop();
}
// ---- the checklist of Update and recovery (settings25.js updPanel, sysupd25.js, sysext60.js, startup60.js, bring62.js, boot30.js)
async function checkUpd() {
  ST.state(D, MODES.light, MORE); const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark);
  /* (the keys go where the pointer is: there is no window manager under the test's Xvfb) */
  const pw = () => { const d = rect('dialog'); if (d) xdo(`mousemove ${d[0] + 5} ${d[1] + 5}`); xdo(`type --delay 30 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return') };
  /* (a wheel step at a time, the state read again after each: its places follow the scrolling) */
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 40; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 550) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 550 ? 5 : 4}`); await wait(450) } await wait(300) };
  const after = async (n, dx) => { await scrollTo(n); const r = rect(n); xdo(`mousemove ${Math.round(r[0] + r[2] + (dx || 0))} ${Math.round(r[1] + r[3] / 2)} click 1`) };
  natStart('upd'); await until(() => rect('body') && line('page') == 'upd', 20000); await wait(1500);
  ok('U1. Update and recovery: what rudolfd says (sys/status, sysext/status, info, disks, check, bootmenu)', ['GET sys/status', 'GET sysext/status', 'GET info', 'GET disks', 'GET check', 'GET bootmenu'].every(x => since().includes(x)), since().slice(0, 400));
  ok('U1b. (N38) no "The update in slot … did not start" for state.failed "" (rudolf-update\'s none), as sysupd25.js tests it', /^act upd card warn=none$/m.test(nst()), nst().split('\n').filter(x => /^act upd/.test(x)));
  { mark = c0(); await wait(800); await scrollTo('bmd');
    /* (the menu closed with Escape over it, then the drop-down, focused, takes the arrow keys as the page's select does) */
    const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
      xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };   /* (the row chosen with the pointer) */
    await pick('bmd', 1, 5); await pick('bmt', 1, 8);
    await scrollTo('bms'); click(rect('bms')); await until(() => rect('dialog'), 3000); pw(); await until(() => /bootmenu\/set/.test(since()), 5000);
    ok('U13. Boot menu: Recovery mode, 2 seconds, Save: the administrator\'s permission, bootmenu/set', /POST bootmenu\/set\?default=rudolf-recovery\.conf&timeout=2/.test(since()), [since().slice(-300), nst().split('\n').filter(x => /^rect (bm|dialog)|^menu|^sel|^scroll|^act select/.test(x))]) }
  { const bd = rect('body'); xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300}`); for (let i = 0; i < 80; i++) xdo('click 4'); await wait(600) }
  { mark = c0(); click(rect('wnl')); await wait(300); const r = rect('wnl'); xdo(`mousemove ${r[0] + 245} ${r[1] + 7} click 1`); await until(() => /open help new/.test(nst()), 3000); ok("U2. What's new: the shell opens Help at What's new", /act open help new/.test(nst())) }
  { mark = c0(); click(rect('ucheck')); await until(() => /job done/.test(nst()), 6000); ok('U3. Check now: sys/check, then rudolfd\'s job followed to its end', /POST sys\/check/.test(since()) && /GET job/.test(since()) && /job done 0/.test(nst()), since().slice(-300)) }
  { mark = c0(); await scrollTo('uauto'); click(rect('uauto')); await until(() => rect('dialog'), 3000); pw(); await until(() => /sys\/set\?k=auto/.test(since()), 5000);
    ok('U4. Download security updates automatically, off: the administrator\'s permission, then sys/set?k=auto&v=0', /POST desktop\/admin/.test(since()) && /POST sys\/set\?k=auto&v=0/.test(since()), since().slice(-300)) }
  { mark = c0(); await wait(800); await scrollTo('ubeta'); click(rect('ubeta')); await until(() => rect('dialog'), 3000); pw(); await until(() => /sys\/beta\?on=1/.test(since()), 5000);
    ok('U5. Get beta versions: the administrator\'s name and password, then sys/beta?on=1 (they go to rudolfd with it)', /POST sys\/beta\?on=1/.test(since()), since().slice(-300)) }
  { mark = c0(); await wait(1500); await after('ucheck', 50); await until(() => rect('dialog'), 3000); pw(); await until(() => /sys\/rollback/.test(since()), 5000);
    ok('U6. Roll back system…: the administrator\'s permission, then sys/rollback', /POST sys\/rollback/.test(since()), since().slice(-300)) }
  { mark = c0(); await wait(800); await scrollTo('uadv'); click(rect('uadv')); await until(() => rect('uurl'), 3000); click(rect('uchk')); await until(() => /sys\/urlcheck/.test(since()), 4000);
    ok('U7. Update address: the field with the address, Check this address (sys/urlcheck)', !!rect('uurl') && /POST sys\/urlcheck\?url=https%3A%2F%2Fmerciless146/.test(since()), since().slice(-200)) }
  { mark = c0(); await scrollTo('sxremove0'); click(rect('sxremove0')); await until(() => rect('dialog'), 3000); xdo('key Return'); await until(() => rect('dialog') && /ask sysext remove/.test(nst()), 3000); pw();
    await until(() => /POST sysext\/remove/.test(since()), 5000); await until(() => /job done/.test(nst().split('\n').slice(-3).join('\n')), 4000);
    ok('U8. System extensions › Remove: asked, the administrator\'s name and password, sysext/remove?name=…, the job followed', /POST sysext\/remove\?name=rudolf-ext-hplip/.test(since()), since().slice(-300)) }
  { mark = c0(); await wait(2000); await scrollTo('sxi'); await wait(500); click(rect('sxi')); await until(() => line('menu'), 3000); const m = line('menu').split(' ').map(Number); xdo(`mousemove ${m[0] + 40} ${m[1] + m[3] - 14} click 1`); await until(() => rect('dialog'), 3000); pw();
    await until(() => /sysext\/install/.test(since()), 5000); ok('U9. Install…: the extensions not installed yet, one chosen, sysext/install?name=…', /POST sysext\/install\?name=rudolf-ext-rtl8821/.test(since()), [since().slice(-300), nst().split('\n').filter(x => /^act|^rect (sxi|dialog)|^menu/.test(x)).slice(-8)]) }
  { mark = c0(); await wait(1500); await scrollTo('install0'); click(rect('install0')); await until(() => rect('dialog'), 3000); pw(); await until(() => /ask Erase nvme0n1/.test(nst()), 4000); await wait(300); xdo('key Return'); await until(() => /POST install\?/.test(since()), 4000);
    ok('U10. Install here…: the administrator\'s permission, Erase nvme0n1?, then install?disk=nvme0n1&confirm=nvme0n1', /POST install\?disk=nvme0n1&confirm=nvme0n1/.test(since()), since().slice(-300)) }
  { await until(() => /ask Rudolf OS is installed/.test(nst()), 4000); const d = rect('dialog'); if (d) { xdo(`mousemove ${d[0] + 5} ${d[1] + 5}`); xdo('key Escape') } }   /* (Later: the installation's own question after it) */
  { mark = c0(); await wait(1500); await scrollTo('factory'); click(rect('factory')); await until(() => rect('dialog'), 3000); pw(); await until(() => /ask Factory reset/.test(nst()), 4000); await wait(300); xdo('key Return'); await until(() => /factory-reset/.test(since()), 4000);
    ok('U11. Factory reset…: the administrator\'s permission, asked again, then factory-reset', /POST factory-reset/.test(since()), [since().slice(-200), nst().split('\n').filter(x => /^act|^rect (factory|dialog)/.test(x)).slice(-6)]) }
  { mark = c0(); await wait(800); await scrollTo('supck'); click(rect('supck')); await until(() => rect('dialog'), 3000); pw(); await until(() => /startup-check/.test(since()), 5000);
    ok('U12. Check this drive\'s start-up…: the administrator\'s name and password, sys/startup-check', /POST sys\/startup-check/.test(since())) }
  /* Bring in files (bring62.js brSection, brImport, brScan): Ann's files on the disk, a copy found on a drive, two files brought in, one of them EICAR's */
  { const L = JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))), u = JSON.parse(L.data.bd95user); u.accts.forEach(a => { if (a.id == 'uAnnA1b2') a.disk = 1 }); L.data.bd95user = JSON.stringify(u); L.gen++;
    fs.writeFileSync(path.join(D, 'ls.json'), JSON.stringify(L)); const H = path.join(D, 'home'); fs.mkdirSync(path.join(H, '.rudolf'), {recursive: true}); fs.mkdirSync(path.join(H, 'Documents'), {recursive: true});
    fs.writeFileSync(path.join(H, 'Documents/notes.txt'), 'hello from the old computer\n'); fs.writeFileSync(path.join(H, 'Documents/eicar.txt'), 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
    fs.writeFileSync(path.join(H, '.rudolf/bring-imported.txt'), 'Documents/notes.txt\nDocuments/eicar.txt\n');
    const T = JSON.parse(JSON.stringify(SETD)); T['bring/found'] = {ok: true, sets: [{dir: '/media/sdb1/Rudolf OS - Bring your files/Old computer 2026-11-20 10.00', made: '2026-11-20T10:00:00Z', system: 'windows', drive: 1, last: true, people: [{name: 'Ann', dir: 'Ann', bytes: 2100, files: 2}]}]};
    T.job = {ok: true, running: false, status: 0, log: 'PROGRESS 2 2 2100 2100\nBrought in 2 files.\n'}; fs.writeFileSync(path.join(D, 'tm'), JSON.stringify(T));
    mark = c0(); await wait(800); await scrollTo('brlook'); click(rect('brlook')); await until(() => rect('brin0'), 4000); await scrollTo('brin0'); click(rect('brin0'));
    await until(() => /Your files from the old computer are here/.test(nst()), 8000); const c = since(), l = JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data;
    ok('U14. Bring in files: Look on the drives (bring/found), Bring them in (bring/import), the job, the antivirus over what came in: EICAR\'s file deleted (home/delete) and written to the security log, the set marked brought in',
      /POST bring\/import\?acct=uAnnA1b2&dir=%2Fmedia%2Fsdb1%2FRudolf%20OS%20-%20Bring%20your%20files%2FOld%20computer%202026-11-20%2010\.00&person=Ann/.test(c) && /POST home\/delete\?acct=uAnnA1b2&path=Documents%2Feicar\.txt/.test(c) && !/delete\?.*notes/.test(c)
      && fs.existsSync(path.join(H, 'Documents/notes.txt')) && !fs.existsSync(path.join(H, 'Documents/eicar.txt')) && /Blocked EICAR\.TXT.*EICAR-Test-File/.test(l.bd95seclog || '') && /Old computer 2026-11-20 10\.00\|2026-11-20T10:00:00Z\|Ann/.test(l['bd95bring:uAnnA1b2'] || ''),
      [c.slice(-600), l.bd95seclog, l['bd95bring:uAnnA1b2'], nst().split('\n').filter(x => /^act/.test(x)).slice(-6)]) }
  /* Before an installation (bringStep): Windows found on the disk, Ann's Documents kept on a USB drive, then the installation goes on */
  { const T = JSON.parse(JSON.stringify(SETD)); T['bring/result'] = {ok: true, found: true, total: 1048576, systems: [{name: 'Windows 11', part: 'nvme0n1p3', state: 'hibernated', people: [{id: 'p1', name: 'Ann', bytes: 1048576, folders: [{k: 'Documents', bytes: 1048576, files: 3}]}]}], locked: []};
    T.disks.disks = T.disks.disks.filter(k => k.name != 'sdb'); T.disks.disks.push({name: 'sdb', model: 'USB DISK', bytes: 32e9, removable: true, partitions: [{name: 'sdb1', fs: 'exfat', label: 'KEEP', mount: '', bytes: 32e9}]}); T.job = {ok: true, running: false, status: 0, log: 'PROGRESS 3 3 1048576 1048576\nCopied 3 files.\n'};
    fs.writeFileSync(path.join(D, 'tm'), JSON.stringify(T)); mark = c0(); await wait(800);
    await scrollTo('install0'); click(rect('install0')); await until(() => rect('dialog'), 3000); pw(); await until(() => rect('bsgo') && /bringstep .* has another system/.test(nst()), 6000); await wait(500);
    sh(`import -window root ${path.join(OUT, 'bringstep.png')}`); const g = rect('bsgo'); const keep = !!rect('bskeep') && !!rect('bsf0') && !!rect('bsto'); xdo(`mousemove ${g[0] + 10} ${g[1] + 8} click 1`); await until(() => /Copied and checked/.test(nst()), 6000); await wait(400);
    const g2 = rect('bsgo'); xdo(`mousemove ${g2[0] + 10} ${g2[1] + 8} click 1`); await until(() => /ask Erase nvme0n1/.test(nst()), 4000); await wait(300); xdo('key Return'); await until(() => /POST install\?/.test(since()), 4000);
    const c = since(); ok('U15. Install here… on a disk with Windows (bringStep): the disk looked at (bring/scan, bring/result), Keep them, the USB drive mounted (mount?dev=sdb1), bring/copy, its job, Continue to install, then Erase nvme0n1? and install',
      keep && /POST bring\/scan\?disk=nvme0n1/.test(c) && /GET bring\/result\?disk=nvme0n1/.test(c) && /POST mount\?dev=sdb1/.test(c) && /POST bring\/copy/.test(c) && /POST install\?disk=nvme0n1&confirm=nvme0n1/.test(c) && !/bring\/decide/.test(c),
      [c.slice(-500), keep, nst().split('\n').filter(x => /^act|^rect bs/.test(x)).slice(-10)]);
    await until(() => /ask Rudolf OS is installed/.test(nst()), 4000); const d = rect('dialog'); if (d) { xdo(`mousemove ${d[0] + 5} ${d[1] + 5}`); xdo('key Escape') } fs.writeFileSync(path.join(D, 'tm'), JSON.stringify(SETD)) }
  /* (1.6.4 Part 20, track DP) the same, kept on a drive inside this computer (another internal disk): rudolfd answers mount?dev= with 403
     "prompt":"admin" (iso/qt/host/fixtures/drives_rd.py, DIR/drives), the administrator's prompt asks (rui_elevate_cred), the drive is
     opened with the name and password in the body, then the copy; the password in no address */
  { await wait(1500); for (let i = 0; i < 4 && rect('dialog'); i++) { const d = rect('dialog'); xdo(`mousemove ${d[0] + 5} ${d[1] + 5}`); xdo('key Escape'); await wait(700) }
    const T = JSON.parse(JSON.stringify(SETD)); T['bring/result'] = {ok: true, found: true, total: 1048576, systems: [{name: 'Windows 11', part: 'nvme0n1p3', state: 'off', people: [{id: 'p1', name: 'Ann', bytes: 1048576, folders: [{k: 'Documents', bytes: 1048576, files: 3}]}]}], locked: []};
    T.disks.disks = T.disks.disks.filter(k => k.name != 'sdb'); T.disks.disks.push({name: 'nvme1n1', model: 'Second disk', bytes: 512e9, removable: false, partitions: [{name: 'nvme1n1p1', fs: 'exfat', label: 'SPARE', mount: '', bytes: 512e9}]});
    /* (1.6.4 Part 20, track DO) and a third disk that is Rudolf OS's own ("system"), Windows beside it: of it only the partition devplug would open ("opens") */
    T.disks.disks.push({name: 'nvme2n1', model: 'Own disk', bytes: 256e9, removable: false, system: true, partitions: [{name: 'nvme2n1p1', fs: 'vfat', label: 'SYSTEM', mount: '', bytes: 1e8}, {name: 'nvme2n1p3', fs: 'ntfs', label: 'Windows', mount: '', bytes: 128e9, opens: true}, {name: 'nvme2n1p4', fs: 'ntfs', label: 'Recovery', mount: '', bytes: 7e8}, {name: 'nvme2n1p5', fs: 'vfat', label: 'RUDOLFBOOT', mount: '', bytes: 2e8}, {name: 'nvme2n1p7', fs: 'ext4', label: 'RUDOLFDATA', mount: '/persist', bytes: 6e10}, {name: 'nvme2n1p8', fs: 'ext4', label: 'Mint', mount: '', bytes: 3e10, opens: true}]}); T.job = {ok: true, running: false, status: 0, log: 'PROGRESS 3 3 1048576 1048576\nCopied 3 files.\n'};
    fs.writeFileSync(path.join(D, 'tm'), JSON.stringify(T)); fs.writeFileSync(path.join(D, 'drives'), '1');
    const TD = async o => (await (await fetch(BASE + '/api/test/drives', o ? {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o)} : {headers: {'X-Rudolf-Token': 'tok160same'}})).json());
    await TD({reset: true, disks: T.disks.disks, internal: ['nvme1n1p1'], admin: ['Ann', PW]}); mark = c0(); await wait(800);
    await scrollTo('install0'); click(rect('install0')); await until(() => rect('dialog'), 3000); pw(); await until(() => rect('bsgo') && /bringstep .* has another system/.test(nst()), 6000); await wait(500);
    await wait(1500); sh(`import -window root ${path.join(OUT, 'bringstep-internal.png')}`); const g = rect('bsgo'); xdo(`mousemove ${g[0] + 10} ${g[1] + 8} click 1`); const asked = await until(() => /elevate|Open SPARE/.test(nst()) && rect('dialog'), 6000); await wait(500);
    if (asked) sh(`import -window root ${path.join(OUT, 'bringstep-internal-prompt.png')}`); pw(); await until(() => /Copied and checked/.test(nst()), 8000); await wait(400);
    const mt = (await TD()).calls.filter(c => c[1] == 'mount'), c = since();
    ok('U15b. ...kept on a drive inside this computer: rudolfd asks for an administrator (403 "prompt"), the native prompt asks, the drive opened with the name and password in the body only, then bring/copy onto it',
      !!asked && mt.length == 2 && mt[0][3] == '' && JSON.parse(mt[1][3]).n == 'Ann' && JSON.parse(mt[1][3]).p == '***' && /POST bring\/copy/.test(c) && !c.includes(PW), [mt, c.slice(-400), nst().split('\n').filter(x => /^act|^note|^rect bs/.test(x)).slice(-8)]);
    const tg = (nst().split('\n').filter(x => /^act bringstep targets/.test(x)).pop() || '').replace(/^act bringstep targets ?/, '').split(' ').filter(Boolean);
    ok('U15c. ...the drives offered (track DO): of Rudolf OS\'s own disk ("system") only Windows\' partition ("opens"), never its EFI system partition, Windows Recovery, RUDOLFBOOT or RUDOLFDATA, nor another Linux system\'s (it opens read only); never the disk being installed onto',
      tg.includes('nvme1n1p1') && tg.includes('nvme2n1p3') && !tg.some(x => /^nvme2n1p[14578]$|^nvme0n1/.test(x)), [tg, nst().split('\n').filter(x => /targets/.test(x)).slice(-3)]);
    const g2 = rect('bsgo'); if (g2) { xdo(`mousemove ${g2[0] + 10} ${g2[1] + 8} click 1`); await until(() => /ask Erase nvme0n1/.test(nst()), 4000); await wait(300); xdo('key Escape') }
    for (let i = 0; i < 4 && rect('dialog'); i++) { const d = rect('dialog'); xdo(`mousemove ${d[0] + 5} ${d[1] + 5}`); xdo('key Escape'); await wait(700) }
    fs.unlinkSync(path.join(D, 'drives')); fs.writeFileSync(path.join(D, 'tm'), JSON.stringify(SETD)) }
  /* (1.6.4 Part 4, items 1 and 3) Encrypt the whole disk ticked: Install here… opens the page's own window (fde64.js fdeInstall) in a page of one
     action, which asks for the passphrase, the administrator and the rest; nothing asked or sent here */
  { await wait(1500); for (let i = 0; i < 4 && rect('dialog'); i++) { const d = rect('dialog'); xdo(`mousemove ${d[0] + 5} ${d[1] + 5}`); xdo('key Escape'); await wait(700) }   /* (U15's last question, if it came late) */
    mark = c0(); await scrollTo('fdeck'); click(rect('fdeck')); await until(() => /fdeck 1/.test(nst()), 3000); const a0 = lines('act').length;
    await scrollTo('install0'); click(rect('install0')); await until(() => /storgo fdeinst nvme0n1/.test(nst()), 4000); await wait(500); const c = since();
    ok('U16. Encrypt the whole disk ticked, Install here…: the page\'s encrypted install opened (storgo fdeinst nvme0n1), no prompt here, nothing sent to rudolfd',
      /storgo fdeinst nvme0n1$/m.test(nst()) && !rect('dialog') && !lines('act').slice(a0).some(x => /^(elevate|ask )/.test(x)) && !/POST (install|desktop\/admin)/.test(c), [c.slice(-300), lines('act').slice(a0), nst().split('\n').filter(x => /fde|^rect (install0|dialog)/.test(x))]);
    await scrollTo('fdeck'); click(rect('fdeck')); await until(() => /fdeck 0/.test(nst()), 3000) }
  natStop();
}
// ---- the checklist of Keyboard (settings25.js kbdPanel) and Mouse and touchpad (devices26.js mousePanel, settings31.js): what each saves
async function checkKbdMouse() {
  ST.state(D, MODES.light, MORE); const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark);
  const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data, SET = () => JSON.parse(LS()['bd95set:uAnnA1b2'] || '{}');
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 60; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 550) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 550 ? 5 : 4}`); await wait(450) } await wait(300) };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  const over = () => { const b = rect('body'); xdo(`mousemove ${b[0] + 400} ${b[1] + 20}`) };
  natStart('kbd'); await until(() => rect('body') && line('page') == 'kbd', 20000); await wait(1500);
  { await pick('kbla', 2, 16); click(rect('kbadd')); await until(() => /"de"/.test(LS()['bd95kbl:uAnnA1b2'] || ''), 4000);
    ok('K1. Add a layout: Deutsch chosen, Add: the account\'s layouts ["us","de"] (bd95kbl:ACCT)', LS()['bd95kbl:uAnnA1b2'] == '["us","de"]', LS()['bd95kbl:uAnnA1b2']) }
  { await until(() => rect('kbup1'), 3000); await wait(500); /* (the page built again after Add: its buttons placed) */ click(rect('kbup1')); await until(() => LS()['bd95kbl:uAnnA1b2'] == '["de","us"]', 4000); const a = LS()['bd95kbl:uAnnA1b2'];
    await until(() => rect('kbrm1'), 3000); await wait(300); click(rect('kbrm0')); await until(() => LS()['bd95kbl:uAnnA1b2'] == '["us"]', 4000);
    ok('K2. ▲ moves Deutsch first (["de","us"]), Remove takes it away (["us"])', a == '["de","us"]' && LS()['bd95kbl:uAnnA1b2'] == '["us"]', [a, LS()['bd95kbl:uAnnA1b2']]) }
  { await wait(500); await pick('kbime', 1, 4); await until(() => SET().ime == 'ja', 4000); await scrollTo('kbch'); click(rect('kbch')); await until(() => SET().cliphist === false, 4000);
    ok('K3. Input method Japanese, Clipboard history off: saved at once (ime "ja", cliphist false in bd95set:ACCT)', SET().ime == 'ja' && SET().cliphist === false, SET()) }
  { await scrollTo('kbc0'); click(rect('kbc0')); await until(() => /kbcap 1 files/.test(nst()), 3000); over(); xdo('key ctrl+alt+k'); await until(() => /Ctrl\+Alt\+K/.test(LS()['bd95kb:uAnnA1b2'] || ''), 4000);
    const m1 = LS()['bd95kb:uAnnA1b2']; await until(() => rect('kbd0'), 3000); await wait(300); click(rect('kbd0')); await until(() => LS()['bd95kb:uAnnA1b2'] == '{}', 4000);
    ok('K4. Change, then Ctrl+Alt+K: Open File Explorer\'s keys (bd95kb:ACCT {"files":"Ctrl+Alt+K"}; the shell asked for every key meanwhile: kbcap 1, then 0); Default: {}', m1 == '{"files":"Ctrl+Alt+K"}' && /act kbcap 0/.test(nst()) && LS()['bd95kb:uAnnA1b2'] == '{}', [m1, LS()['bd95kb:uAnnA1b2']]) }
  { await wait(400); await scrollTo('kbc1'); click(rect('kbc1')); await until(() => /kbcap 1 desktop/.test(nst()), 3000); over(); xdo('key ctrl+Escape'); await until(() => /Ctrl\+Escape/.test(LS()['bd95kb:uAnnA1b2'] || ''), 4000);
    const m = LS()['bd95kb:uAnnA1b2']; await until(() => /notify Shortcut moved/.test(nst()), 3000);
    ok('K5. Ctrl+Escape, Open the Start menu\'s, for Show the desktop: it moves ({"desktop":"Ctrl+Escape","start":""}) and "Shortcut moved" is said', m == '{"desktop":"Ctrl+Escape","start":""}' && /notify Shortcut moved/.test(nst()), m) }
  { await wait(400); await scrollTo('kbc2'); click(rect('kbc2')); await until(() => /kbcap 1 run/.test(nst()), 3000); over(); xdo('key e'); await wait(400); const refused = /kbcap refused E/.test(nst()); xdo('key Escape'); await wait(800);
    ok('K6. Change, E alone: "Use Ctrl, Alt or Super"; Esc cancels and saves nothing (the page\'s own Esc fixed in 1.6.2 to do the same)', refused && !/"run"/.test(LS()['bd95kb:uAnnA1b2']) && /act kbcap 0/.test(nst().split('\n').slice(-6).join('\n')), [LS()['bd95kb:uAnnA1b2'], nst().split('\n').filter(x => /^act kb/.test(x)).slice(-4)]) }
  { await scrollTo('kbr'); click(rect('kbr')); await until(() => LS()['bd95kb:uAnnA1b2'] == '{}', 4000); ok('K7. Reset all shortcuts: {}', LS()['bd95kb:uAnnA1b2'] == '{}') }
  natStop();
  natStart('ptr'); await until(() => rect('body') && line('page') == 'ptr', 20000); await wait(1500);   /* (1.6.4 Part 22: Personalize › Pointer and touch) */
  { mark = c0(); const r = rect('ptsp'); xdo(`mousemove ${Math.round(r[0] + r[2] * (8 + 204 * (1.5 - 0.3) / 2.7) / 220)} ${Math.round(r[1] + r[3] / 2)} click 1`); await until(() => /POST pointer/.test(since()), 4000); await wait(300);
    const st = SET(); ok('M1. Pointer speed 1.5: saved (ptr.speed 1.5, msens 6) and sent (pointer?speed=1.5&accel=1&tap=1&natural=0&typing=1)', st.ptr && st.ptr.speed == 1.5 && st.msens == 6 && /POST pointer\?speed=1\.5&accel=1&tap=1&natural=0&typing=1/.test(since()), [st, since().slice(-200)]) }
  { mark = c0(); click(rect('pttap')); await until(() => /tap=0/.test(since()), 4000); ok('M2. Tap to click off: pointer?…&tap=0, ptr.tap false', /POST pointer\?speed=1\.5&accel=1&tap=0/.test(since()) && SET().ptr.tap === false, since().slice(-200)) }
  { await scrollTo('mpb'); await pick('mpb', 1, 2); await until(() => SET().mhand == 'left', 4000); ok('M3. Primary button: Right button (left-handed): mhand "left"', SET().mhand == 'left') }
  { await scrollTo('mpd'); click(rect('mpd')); await wait(300); xdo('key Right'); await until(() => SET().mdbl == 600, 4000); const d = rect('dbltest'); xdo(`mousemove ${d[0] + 20} ${d[1] + 10} click --repeat 2 --delay 80 1`); await until(() => /dbltest 1/.test(nst()), 3000);
    ok('M4. Double-click speed: a click at its middle (550), then →: mdbl 600; the folder opens on a double-click', SET().mdbl == 600 && /dbltest 1/.test(nst()), [SET().mdbl, nst().split('\n').filter(x => /^act (persistS mdbl|dbltest)/.test(x))]) }
  { await scrollTo('mpo'); click(rect('mpo')); await until(() => SET().msingle === true, 4000); ok('M5. Open files and folders with a single click: msingle true', SET().msingle === true) }
  { mark = c0(); await scrollTo('ptdef'); click(rect('ptdef')); await until(() => SET().mhand == 'right' && SET().msingle === false, 4000); const st = SET();
    ok('M6. Restore defaults: ptr {speed 1, accel 1, tap, no natural, typing}, msens 5, mhand right, mdbl 450, mscroll 5, msingle false; sent to rudolfd', JSON.stringify(st.ptr) == '{"speed":1,"accel":1,"tap":true,"natural":false,"typing":true}' && st.msens == 5 && st.mdbl == 450 && st.mscroll == 5 && /POST pointer\?speed=1&accel=1&tap=1&natural=0&typing=1/.test(since()), st) }
  natStop();
}

// ---- 1.6.3 Part 3: Volume Controls, Accessibility, Multimedia Settings (their checklists: V, A, MM), each step checked by what the native one
// shows, asks of rudolfd and saves, as the page's code does it (base_v24.html volPanelS/secReset, osd31.js, sndrs60.js, settings25.js,
// mictest59.js, call59.js; accPanelS and its modules, tts25.js; mmPanelS)
async function checkVolAccMm() {
  ST.state(D, MODES.light, MORE); const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark);
  const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data, SET = () => JSON.parse(LS()['bd95set:uAnnA1b2'] || '{}');
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 80; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 520) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 520 ? 5 : 4}`); await wait(350) } await wait(300) };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  const confirm = async b => { click(rect(b)); await until(() => rect('dialog'), 3000); xdo('key Return'); await wait(900) };
  const notes = re => nst().split('\n').filter(x => re.test(x));
  natStart('snd', {RUDOLF_SET_NOSOUND: '1'}); await until(() => rect('body') && line('page') == 'snd', 20000); await wait(1500);   /* (1.6.4 Part 22: Personalize › Sounds) */
  { await scrollTo('sndv-startup'); { const r = rect('sndv-startup'); xdo(`mousemove ${Math.round(r[0] + 8 + .7 * (r[2] - 16))} ${Math.round(r[1] + r[3] / 2)} click 1`) } await wait(300); xdo('key Left'); xdo('key Left'); await until(() => line('dirty') == '1', 3000); await wait(400);
    const sf = notes(/^act sfx startup/); ok('V1. Startup chime\'s slider, two steps left: 68%, unapplied; let go, the sound tried at the working copy\'s volume (the shell: sfx startup 0.4760 0)', line('dirty') == '1' && sf.length && /sfx startup 0\.4760 0$/.test(sf[sf.length - 1]), sf) }
  { await pick('sndp-error', 2, 6); await until(() => /snd error p 2/.test(nst()), 3000); click(rect('sndt-click'));  await wait(400);
    ok('V2. Errors: Triple beep (p 2), heard at once even if off (forced); ▶ on Button clicks plays it (sfx click 0.2800 0)', /act sfx error 0\.4900 2/.test(nst()) && /act sfx click 0\.2800 0/.test(nst()), notes(/^act sfx/)) }
  { await scrollTo('rsall'); await pick('rsall', 3, 6); await until(() => /snd scheme Retro/.test(nst()), 3000);
    ok('V4. Use one style everywhere: Retro: "Retro for 18 of 18 categories. Press Apply to keep it." and the startup chime tried', /snd scheme Retro 18/.test(nst()) && /act sfx startup .* 3$/.test(notes(/^act sfx startup/).slice(-1)[0] || ''), notes(/scheme|sfx startup/)) }
  { await confirm('apply'); await until(() => SET().snd && SET().snd.startup, 4000); const s = SET().snd;
    ok('V5. Apply: snd saved as the page saves it (startup 68 % Retro boot, error Triple beep… p 2 by Retro: the scheme\'s Triple beep, click Typewriter)', s && s.startup.vol == 68 && s.startup.p == 3 && s.error.p == 2 && s.click.p == 2 && s.master.vol == 70 && s.logout.p == 1, s) }
  { await confirm('reset'); await until(() => SET().snd && SET().snd.startup.vol == 70, 4000); const s = SET().snd;
    ok('V6. Reset to defaults: every category on, its own volume, Classic (p 0), the master volume kept; saved at once', s.startup.vol == 70 && s.startup.p == 0 && s.click.vol == 40 && s.error.p == 0 && s.master.on === true && line('dirty') == '0', s) }
  natStop();
  natStart('vol', {RUDOLF_SET_NOSOUND: '1'}); await until(() => rect('body') && line('page') == 'vol', 20000); await wait(1500);
  { mark = c0(); await scrollTo('sysmute'); const r = rect('sysmute'); xdo(`mousemove ${r[0] + 10} ${r[1] + r[3] / 2} click 1`); await until(() => /volume\?muted=1/.test(since()), 3000);
    click(rect('sysvol')); xdo('key Right'); await until(() => /volume\?set=/.test(since()), 3000);
    ok('V3. System volume: Mute (volume?muted=1), then the slider (volume?set=N), at once, as osd31.js', /POST volume\?muted=1/.test(since()) && /POST volume\?set=\d+/.test(since()), since().slice(-300)) }
  { mark = c0(); await scrollTo('card'); await pick('card', 1, 2); await until(() => /POST audio\?card=1/.test(since()), 3000);
    await scrollTo('mtsel'); await pick('mtsel', 1, 2); await until(() => /audio\/mic\?name=/.test(since()), 3000);
    await scrollTo('echo'); click(rect('echo')); await until(() => /sound\/echo\?on=1/.test(since()), 3000);
    ok('V7. Sound card 1 (audio?card=1), the headset microphone (audio/mic?name=…HiFi__Headset__source), echo cancelling on (sound/echo?on=1)', /POST audio\?card=1/.test(since()) && /POST audio\/mic\?name=alsa_input\.pci-0000_04_00\.6\.HiFi__Headset__source/.test(since()) && /POST sound\/echo\?on=1/.test(since()) && /Chosen: Headset Microphone \(for every app\)/.test(nst()), since()) }
  { await scrollTo('mix-system'); click(rect('mix-system')); xdo('key Home'); await until(() => /"system":0/.test(LS()['bd95mix:uAnnA1b2'] || ''), 3000);
    ok('V8. App volume: system at 0 %: bd95mix:ACCT {"system":0}, at once (mixSet)', LS()['bd95mix:uAnnA1b2'] == '{"system":0}', LS()['bd95mix:uAnnA1b2']) }
  { await scrollTo('pslink-snd'); click(rect('pslink-snd')); await until(() => /act open personalize snd/.test(nst()), 3000);
    ok('V9. Volume Controls\' link "The desktop’s sounds are in Personalize ›": Personalize asked for at its Sounds (the shell: open personalize snd); no sounds\' rows left here', /act open personalize snd/.test(nst()) && !rect('sndv-startup') && !rect('rsall'), lines('act').slice(-2)) }
  natStop();
  natStart('acc', {RUDOLF_SET_NOSOUND: '1'}); await until(() => rect('body') && line('page') == 'acc', 20000); await wait(1500);
  { await scrollTo('rmotion'); click(rect('rmotion')); await scrollTo('slowk'); await pick('slowk', 2, 5); await until(() => line('dirty') == '1', 3000);
    await confirm('apply'); await until(() => SET().slowk == 500, 4000); const s = SET();
    ok('A1. Reduce motion, Slow keys 500 ms, Apply: rmotion true, slowk 500 (bd95set:ACCT), "Settings applied."; no pointer rows here (Personalize\'s)', s.rmotion === true && s.slowk === 500 && /Settings applied/.test(line('foot')) && !rect('csize'), s) }
  { mark = c0(); await scrollTo('atp'); click(rect('atp')); await until(() => /say\?/.test(since()), 3000); await scrollTo('tts-ja'); click(rect('tts-ja')); await until(() => (since().match(/say\?/g) || []).length > 1, 3000);
    const u8 = decodeURIComponent(since()); ok('A2. Speak a sample (say?lang=en-us&text=Hello!…), Japanese\'s ▶ (say?lang=ja, its sample in kana)', /POST say\?lang=en-us&text=Hello!/.test(u8) && /POST say\?lang=ja&text=こんにちは。これはおんせいよみあげのこえです。/.test(u8), u8.slice(-400)) }
  { await confirm('reset'); await until(() => SET().slowk === 0, 4000); const s = SET();
    ok('A3. Reset to defaults: Accessibility\'s DEFS.acc kept at once (rmotion false, slowk 0, lang "en"), "Defaults restored."; the pointer\'s kept (Personalize\'s)', s.rmotion === false && s.slowk === 0 && s.lang == 'en' && /Defaults restored/.test(line('foot')) && !('csize' in s), s) }
  { await scrollTo('pslink-ptr'); click(rect('pslink-ptr')); await until(() => /act open personalize ptr/.test(nst()), 3000);
    ok('A4. The link "The pointer’s size, colour, style and helpers are in Personalize ›" asks for Personalize at Pointer and touch', /act open personalize ptr/.test(nst()), lines('act').slice(-2)) }
  natStop();
  /* (1.6.4 Part 22: the pointer, Personalize › Pointer and touch, with its own Apply) */
  natStart('ptr', {RUDOLF_SET_NOSOUND: '1'}); await until(() => rect('body') && line('page') == 'ptr', 20000); await wait(1500);
  { await scrollTo('csize'); await pick('csize', 3, 6); await until(() => line('dirty') == '1', 3000); await scrollTo('apply'); await confirm('apply'); await until(() => SET().csize === 48, 4000); const s = SET();
    ok('A5. Personalize › Pointer and touch: Cursor size Large, Apply: csize 48 (bd95set:ACCT), the same key as Accessibility had; Accessibility\'s kept as they were', s.csize === 48 && s.slowk === 0 && line('dirty') == '0', s) }
  { await scrollTo('csize'); await pick('csize', 4, 6); await until(() => line('dirty') == '1', 3000); await confirm('reset'); await until(() => SET().csize == 'system', 4000); const s = SET();
    ok('A6. ...Reset to defaults: the pointer\'s ("system") and the mouse\'s (mhand right, mdbl 450) back, Accessibility\'s not touched, "Defaults restored."', s.csize == 'system' && s.mhand == 'right' && s.mdbl == 450 && s.slowk === 0 && /Defaults restored/.test(line('foot')), s) }
  natStop();
  natStart('mm', {RUDOLF_SET_NOSOUND: '1', RUDOLF_SET_RUFFLE: 'ok'}); await until(() => rect('body') && line('page') == 'mm', 20000); await wait(1500);
  { click(rect('inst-ruffle')); await until(() => line('dirty') == '1', 3000); await confirm('apply'); await until(() => /"ruffle":\{"inst":true/.test(LS().bd95mm || ''), 4000);
    const m = JSON.parse(LS().bd95mm || '{}'), lg = JSON.parse(LS().bd95seclog || '{}');
    ok('MM1. Ruffle Installed (and so enabled), Apply: bd95mm {plug:{ruffle:{inst:true,en:true}…}, set:{…}}, the security log "Ann installed plugin ruffle"', m.plug && m.plug.ruffle.inst && m.plug.ruffle.en && !m.plug.gb.inst && m.set.rufQ == 'high' && lg.sys && lg.sys.some(e => e.m == 'Ann installed plugin ruffle'), [m, lg.sys]) }
  { await scrollTo('rufUrl'); click(rect('rufUrl')); xdo("type --delay 20 'http://example.com'"); await until(() => line('dirty') == '1', 3000); await confirm('apply');
    ok('MM2. A runtime address that is not https://: refused ("must start with https://"), nothing saved', /mmm The runtime address must start with https:\/\//.test(nst()) && JSON.parse(LS().bd95mm).set.rufUrl == '', notes(/mmm/)) }
  { await confirm('revert'); await scrollTo('mmchk'); click(rect('mmchk')); await until(() => /mmm Ruffle downloaded and ready/.test(nst()), 4000);
    ok('MM3. Revert ("Changes reverted."), then Check Ruffle download: "Ruffle downloaded and ready."', /mmm Ruffle downloaded and ready/.test(nst()) && /footer Changes reverted/.test(nst()), notes(/mmm|footer/)) }
  { await scrollTo('gbPal'); await pick('gbPal', 3, 4); await until(() => line('dirty') == '1', 3000); await confirm('reset'); await wait(300);
    ok('MM4. Palette Amber, then Reset to defaults: the preferences back, unapplied until Apply ("Preferences reset. Apply to keep them."), nothing saved', /footer Preferences reset/.test(nst()) && line('dirty') == '0' && JSON.parse(LS().bd95mm).set.gbPal == 'green', notes(/footer|mm gbPal/)) }
  { mark = c0(); await scrollTo('mmf1'); click(rect('mmf1')); click(rect('mmp1')); await wait(400);
    ok('MM5. INSTALLERS folder and Emu: asked of the native shell (open explorer C:\\PROGRAMS\\INSTALLERS, open gameboy)', /act open explorer C:\\PROGRAMS\\INSTALLERS/.test(nst()) && /act open gameboy/.test(nst()), notes(/act open/)) }
  natStop();
}

// ---- 1.6.3 Part 3, PR 4's known differences closed: Volume Controls' working copy heard at once (the window's _RUDOLF_PREV, read by the
// native shell), the Output device's list (the sound server's outputs: a stand-in pactl), Accessibility's switches started when ticked
// (Visual sound alerts' flash asked of the shell, the screen reader's words, live captions and voice control said unavailable at once)
const xprev = () => {   /* (the Settings or Personalize window's _RUDOLF_PREV, its whole settings object, or null) */
  let ids = []; try { ids = sh('xdotool search --classname rudolf-settings || true; xdotool search --classname rudolf-personalize || true').trim().split('\n').filter(Boolean) } catch (e) {}
  for (const id of ids) { try { const o = cp.execSync(`python3 -c "${XPROP_PY}" ${id}`, {env: env0()}).toString(); if (o) return JSON.parse(o) } catch (e) {} } return null };
const XPROP_PY = "import ctypes,sys;X=ctypes.cdll.LoadLibrary('libX11.so.6');X.XOpenDisplay.restype=ctypes.c_void_p;X.XInternAtom.restype=ctypes.c_ulong;d=ctypes.c_void_p(X.XOpenDisplay(None));" +
  "a=X.XInternAtom(d,b'_RUDOLF_PREV',0);t,f,n,af,p=ctypes.c_ulong(),ctypes.c_int(),ctypes.c_ulong(),ctypes.c_ulong(),ctypes.c_void_p();" +
  "X.XGetWindowProperty(d,ctypes.c_ulong(int(sys.argv[1])),ctypes.c_ulong(a),0,1<<18,0,0,ctypes.byref(t),ctypes.byref(f),ctypes.byref(n),ctypes.byref(af),ctypes.byref(p));" +
  "sys.stdout.write(ctypes.string_at(p,n.value).decode() if p.value else '')";
async function checkSoundGaps() {
  ST.state(D, MODES.light, MORE); const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data, SET = () => JSON.parse(LS()['bd95set:uAnnA1b2'] || '{}');
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 80; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 520) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 520 ? 5 : 4}`); await wait(350) } await wait(300) };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  const confirm = async b => { click(rect(b)); await until(() => rect('dialog'), 3000); xdo('key Return'); await wait(900) };
  const W = path.join(D, 'fwins-snd.json'), FL = path.join(D, 'fshell-snd.log'); try { fs.unlinkSync(FL) } catch (e) {} fs.writeFileSync(W, '[]');
  const FLG = () => { try { return fs.readFileSync(FL, 'utf8') } catch (e) { return '' } };
  /* (a stand-in pactl: two outputs, as "pactl list sinks" lists them) */
  const bin = path.join(D, 'sndbin'); fs.mkdirSync(bin, {recursive: true}); fs.writeFileSync(path.join(bin, 'pactl'), "#!/bin/sh\n[ \"$1 $2\" = 'list sinks' ] || exit 1\nprintf 'Sink #0\\n\\tState: RUNNING\\n\\tName: alsa_output.pci-0000_00_1f.3.analog-stereo\\n\\tDescription: Built-in Audio Analog Stereo\\n\\tDriver: module-alsa-card.c\\n\\nSink #1\\n\\tState: SUSPENDED\\n\\tName: alsa_output.usb-Logitech_USB_Headset-00.analog-stereo\\n\\tDescription: USB Headset Analog Stereo\\n'\n", {mode: 0o755});
  const fsh = cp.spawn('python3', [path.join(__dirname, 'fakeshell.py'), DSP, W, FL], {stdio: 'ignore'});
  try {
    await until(() => /ready/.test(FLG()), 5000);
    natStart('snd', {RUDOLF_SET_NOSOUND: '1', PATH: bin + ':' + process.env.PATH}); await until(() => rect('body') && line('page') == 'snd', 20000); await wait(1500);   /* (1.6.4 Part 22: Personalize › Sounds) */
    { await scrollTo('snd-click'); const r = rect('snd-click'); xdo(`mousemove ${r[0] + 10} ${r[1] + r[3] / 2} click 1`); await until(() => { const p = xprev(); return p && p.snd && p.snd.click.on === false }, 4000); const p = xprev();
      ok('SG1. Personalize › Sounds: Button clicks unticked: the working copy given to the native shell at once (the window\'s _RUDOLF_PREV: the whole settings, snd.click off), nothing saved yet',
        p && p.snd.click.on === false && p.snd.startup.on === true && p.dm == 'light' && !(SET().snd && SET().snd.click && SET().snd.click.on === false), [p && p.snd, SET().snd]) }
    { await confirm('revert'); await until(() => !xprev(), 4000);
      ok('SG2. ...Revert: the working copy is over (_RUDOLF_PREV deleted: the shell plays the saved sounds again)', !xprev() && /act preview end/.test(nst()), nst().split('\n').filter(x => /preview/.test(x))) }
    { await scrollTo('snd-click'); const r = rect('snd-click'); xdo(`mousemove ${r[0] + 10} ${r[1] + r[3] / 2} click 1`); await until(() => xprev(), 4000); const had = !!xprev(); await until(() => line('dirty') == '1', 3000); await wait(2800);   /* (the footer's "Changes reverted." first: 2.5 s) */
      await confirm('apply'); await until(() => SET().snd && SET().snd.click.on === false, 4000); await until(() => !xprev(), 3000);
      ok('SG3. ...unticked again, then Apply: saved (snd.click.on false) and the working copy over (the shell reads the saved one)', had && (SET().snd || {}).click && SET().snd.click.on === false && !xprev(), [had, SET().snd, nst().split('\n').filter(x => /act|foot|dirty/.test(x)).slice(-12)]) }
    natStop(); await wait(300); natStart('vol', {RUDOLF_SET_NOSOUND: '1', PATH: bin + ':' + process.env.PATH}); await until(() => rect('body') && line('page') == 'vol', 20000); await wait(1500);
    { await scrollTo('sink'); const n = /act sinks 2/.test(nst()); await pick('sink', 2, 3); await until(() => /^sink /m.test(FLG()), 3000);
      ok('SG4. Output device: System default and the sound server\'s two outputs (pactl list sinks: "Built-in Audio Analog Stereo", "USB Headset Analog Stereo"); the headset chosen: the shell asked to play the desktop\'s sounds there ("sink NAME")',
        n && /^sink alsa_output\.usb-Logitech_USB_Headset-00\.analog-stereo$/m.test(FLG()), [nst().split('\n').filter(x => /sinks/.test(x)), FLG()]) }
    natStop(); await wait(300);
    natStart('acc', {RUDOLF_SET_NOSOUND: '1'}); await until(() => rect('body') && line('page') == 'acc', 20000); await wait(1500);
    { await scrollTo('vc'); click(rect('vc')); await until(() => /^vflash notify$/m.test(FLG()) && xprev(), 4000); const p = xprev();
      ok('SG5. Accessibility: Visual sound alerts ticked: the screen flashes at once (the shell asked "vflash notify", a11ySound(\'notify\')) and the shell has the working copy (vc true)', /^vflash notify$/m.test(FLG()) && p && p.vc === true && SET().vc !== true, [FLG(), p && p.vc]) }
    { await scrollTo('sr'); click(rect('sr')); await until(() => /act say en-us Screen reader on/.test(nst()), 3000); await wait(400); const p = xprev();
      ok('SG6. Screen reader ticked: "Screen reader on" said at once (__srApply\'s announce, rudolfd\'s say), the shell\'s switch from the working copy (sr true)', /act say en-us Screen reader on/.test(nst()) && p && p.sr === true, [nst().split('\n').filter(x => /say/.test(x)), p && p.sr]) }
    { await scrollTo('livecap'); click(rect('livecap')); await until(() => /act notify Live captions are not available \| This browser has no speech recognition\./.test(nst()), 3000);
      await scrollTo('voice'); click(rect('voice')); await until(() => /act notify Voice control is not available/.test(nst()), 3000); await wait(400); const p = xprev();
      ok('SG7. Live captions and Voice control ticked: said at once that there is no speech recognition (liveCaptions(true), voiceControl(true) where there is none), each switch off in the working copy',
        /act notify Live captions are not available/.test(nst()) && /act notify Voice control is not available \| This browser has no speech recognition\./.test(nst()) && p && p.livecap === false && p.voice === false, [nst().split('\n').filter(x => /notify/.test(x)), p && [p.livecap, p.voice]]) }
    { await confirm('revert'); await until(() => !xprev(), 4000); ok('SG8. ...Revert: the working copy is over (_RUDOLF_PREV deleted)', !xprev() && SET().vc !== true, SET().vc) }
  } finally { fsh.kill(); natStop(); await wait(300) }
  await checkSoundShell();
}
/* (the native shell itself, when settings_t.sh could build it: SET_NATIVE) the working copy reaches the desktop's own sounds, the output
   chosen is the shell's, the flash is drawn; closing Settings puts back the saved sounds */
async function checkSoundShell() {
  const NAT = process.env.SET_NATIVE; if (!NAT) { console.log('SKIP SG9-SG12: no rudolf-native (SET_NATIVE)'); return }
  ST.state(D, Object.assign({restore: false}, MODES.light), MORE); const apps = path.join(D, 'apps'); fs.mkdirSync(apps, {recursive: true});
  for (const n of ['rudolf-settings', 'rudolf-personalize']) { try { fs.unlinkSync(path.join(apps, n)) } catch (e) {} fs.symlinkSync(path.resolve(BIN), path.join(apps, n)) } try { fs.unlinkSync(SF) } catch (e) {}
  const NS = path.join(D, 'nstate'), nl = k => { try { return fs.readFileSync(NS, 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } };
  const snd = () => nl('snd')[0] || '', sv = () => snd().split(' ');
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 80; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 520) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 520 ? 5 : 4}`); await wait(350) } await wait(300) };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  const wins = c => sh(`xdotool search --classname ${c} || true`).trim().split('\n').filter(Boolean);
  const close = async () => { for (const c of ['rudolf-settings', 'rudolf-personalize']) for (const w of wins(c)) { try { sh(`xdotool windowclose ${w}`) } catch (x) {} } await wait(1500) };
  const open = async pg => { try { fs.unlinkSync(SF) } catch (x) {} xdo('key super+i'); await until(() => rect('body') && line('page'), 25000); await wait(1500);
    if (line('page') != pg) { click(rect('side-' + pg)); await until(() => line('page') == pg, 8000) } await wait(1200) };
  const e = Object.assign(env0(), {PATH: path.join(D, 'sndbin') + ':' + process.env.PATH, HOME: D, RUDOLF_NATIVE_STATE: NS, RUDOLF_NATIVE_APPS_DIR: apps, RUDOLF_SET_STATE: SF, RUDOLF_SET_NOSOUND: '1', LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'});
  const lg = fs.openSync(path.join(OUT, 'native-shell-snd.log'), 'w'); const sp = cp.spawn(NAT, ['--size=1280x800', '--draw=soft', '--base=' + BASE], {env: e, stdio: ['ignore', lg, lg], cwd: D});
  try {
    await until(() => nl('signin').includes('signin 1'), 40000); await wait(1500); xdo(`type --delay 40 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return');
    await until(() => nl('user').includes('user Ann'), 30000); await wait(2500);
    await open('vol'); const s0 = sv();
    { await scrollTo('sink'); await pick('sink', 1, 3); await until(() => /sink=alsa_output\.pci-0000_00_1f\.3\.analog-stereo /.test(snd()), 5000);
      ok('SG10. The native shell: Settings\' Output device "Built-in Audio Analog Stereo": the shell plays the desktop\'s sounds there (its sink, kept on the root for Settings)', /sink=alsa_output\.pci-0000_00_1f\.3\.analog-stereo /.test(snd()) && /alsa_output/.test(sh('xprop -root _RUDOLF_SINK || true')), snd()) }
    /* (1.6.4 Part 22: the desktop's sounds are Personalize's: opened from Volume Controls' link, Settings then closed so only Personalize writes the state) */
    { await scrollTo('pslink-snd'); click(rect('pslink-snd')); await until(() => wins('rudolf-personalize').length, 15000); for (const w of wins('rudolf-settings')) { try { sh(`xdotool windowclose ${w}`) } catch (x) {} }
      await wait(1200); try { fs.unlinkSync(SF) } catch (x) {} await until(() => rect('body') && line('page') == 'snd', 15000); await wait(1200);
      await scrollTo('snd-click'); const r = rect('snd-click'); xdo(`mousemove ${r[0] + 10} ${r[1] + r[3] / 2} click 1`); await until(() => sv()[3] == '0' && /prevn=1/.test(snd()), 6000);
      ok('SG9. ...Personalize opened from Volume Controls\' link at Sounds; Button clicks unticked, not applied: the desktop\'s own sounds go without it at once (the shell\'s button clicks off, from _RUDOLF_PREV)', s0[3] == '1' && sv()[3] == '0', [s0.join(' '), snd(), line('page')]) }
    { await close(); await until(() => sv()[3] == '1' && /prevn=0/.test(snd()), 8000);
      ok('SG11. ...Personalize closed without Apply: the saved sounds again (button clicks on); the output kept for the session', sv()[3] == '1' && /prevn=0/.test(snd()) && /sink=alsa_output/.test(snd()), snd()) }
    { await open('acc'); await scrollTo('vc'); click(rect('vc')); await until(() => /vflash=1 vc=1 prevn=1/.test(snd()), 6000);
      ok('SG12. Accessibility\'s Visual sound alerts ticked: the shell flashes the screen with its caption at once, and takes vc from the working copy', /vflash=1 vc=1 prevn=1/.test(snd()), [snd(), line('page')]);
      await close() }
  } finally { sp.kill(); await wait(500) }
}

// ---- 1.6.3 Part 3, PR 5: Display Properties' checklist (D): what the native one saves and asks, as dispPanelS and its modules do
async function checkDisp() {
  ST.state(D, MODES.light, MORE); const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark);
  const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data, SET = () => JSON.parse(LS()['bd95set:uAnnA1b2'] || '{}'), SYS = () => JSON.parse(LS().bd95sys || '{}');
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 120; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 520) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 520 ? 5 : 4}`); await wait(250) } await wait(300) };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  const confirm = async b => { click(rect(b)); await until(() => rect('dialog'), 3000); xdo('key Return'); await wait(900) };
  cp.execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\nImage.new("RGB", (3000, 1500), (200, 80, 40)).save(sys.argv[1])', path.join(D, 'wall.png')]);
  const go = async (k, e) => { natStop(); await wait(300); natStart(k, Object.assign({RUDOLF_SET_NOSOUND: '1'}, e || {})); await until(() => rect('body') && line('page') == k, 20000); await wait(1500) };
  /* (1.6.4 Part 22: the background and the colours are Personalize's pages, each with its own Apply) */
  await go('bg', {RUDOLF_SET_PICK: path.join(D, 'wall.png')});
  { click(rect('dyn-stag')); await until(() => line('dirty') == '1', 3000); await confirm('apply'); await until(() => SET().dyn == 'stag', 4000); await go('colors');
    await scrollTo('acsw'); const a = rect('acsw'); xdo(`mousemove ${Math.round(a[0] + 5 * 24.7 + 10)} ${Math.round(a[1] + 10)} click 1`); await wait(400);
    await confirm('apply'); await until(() => SET().accent == '#16a34a', 4000); const st = SET();
    ok('D1. Personalize: Moonlit Stag chosen (Background), Apply; Green from the swatches (Colours and theme), Apply: dyn "stag", accent "#16a34a" (bd95set:ACCT), as the page saves them', st.dyn == 'stag' && st.accent == '#16a34a', st) }
  await go('bg', {RUDOLF_SET_PICK: path.join(D, 'wall.png')});
  { mark = c0();
    await scrollTo('wpc'); click(rect('wpc')); await until(() => /POST idbm\/put/.test(since()), 6000); await wait(500); await confirm('apply'); await until(() => SET().wpimg, 4000); const st = SET();
    ok('D7. Picture, From this computer…: kept as the page keeps it (idbm/put of rudolfos/kv "wp:ID"), then Apply: wpimg ID, wpname "wall.png", dyn ""; bd95wpids:ACCT', /POST idbm\/put\?f=[0-9a-f]{16}/.test(since()) && st.wpimg && st.wpname == 'wall.png' && st.dyn === '' && (LS()['bd95wpids:uAnnA1b2'] || '').includes(st.wpimg), [st.wpimg, st.wpname, st.dyn, nst().split('\n').filter(x => /wpm|idbm|play|POST/.test(x)), since().slice(-300)]) }
  await go('lock');
  { await scrollTo('lkck'); await pick('lkck', 1, 3); await until(() => (SYS().lk || {}).clock == 'small', 3000);
    ok('D2. Lock and sign-in screen\'s Clock: Small, kept at once for everyone (bd95sys.lk.clock), the rest of bd95sys kept', (SYS().lk || {}).clock == 'small' && SYS().lk.dim === 30, SYS()) }
  await go('disp');
  { await scrollTo('ssmin'); await pick('ssmin', 0, 10); await until(() => SYS().ssmin === 1, 3000);
    ok('D3. Screen saver\'s Start after: 1 minute, kept at once (bd95sys.ssmin 1)', SYS().ssmin === 1, SYS()) }
  { await scrollTo('dtab'); await pick('dtab', 1, 3); await until(() => SET().tablet == 'on', 3000);
    ok('D4. Tablet mode On: kept at once (persistS: tablet "on"), not left to Apply', SET().tablet == 'on' && line('dirty') == '0', [SET().tablet, line('dirty')]) }
  { mark = c0(); await scrollTo('dres'); await pick('dres', 2, 5); await scrollTo('dsap'); click(rect('dsap')); await until(() => rect('dialog'), 3000); xdo('key Return'); await until(() => /POST screen\?/.test(since()), 4000);
    ok('D5. Resolution 1366×768, Apply, Change (confirmed): screen?res=1366x768&fps=60', /POST screen\?res=1366x768&fps=60/.test(since()), since()) }
  { mark = c0(); await scrollTo('dgp'); await pick('dgp', 2, 4); await until(() => /POST display\?mode=full/.test(since()), 4000);
    ok('D6. Graphics card: Use it for games and the desktop (display?mode=full)', /POST display\?mode=full/.test(since()), since()) }
  { const L = ['bg', 'lock', 'text', 'tb', 'title', 'colors', 'night', 'ssv'].filter(k => rect('pslink-' + k)); await scrollNat('pslink-tb'); click(rect('pslink-tb')); await until(() => /act open personalize tb/.test(nst()), 3000);
    ok('D8. Display Properties\' links: a row for each section that moved (Background … The screen saver’s look), and "Taskbar is in Personalize ›" asks for Personalize at Taskbar', L.length == 8 && /act open personalize tb/.test(nst()) && !rect('dyn-stag') && !rect('lkck'), [L, lines('act').slice(-2)]) }
  natStop();
}
/* (1.6.3 Part 3, PR 5's known differences closed, native-settings-gaps): Display's previews drawn as the page draws them -- the icon style
   preview's eight icons (icSvg) and the title bar styles' own looks (twApply), each cut out of the page's window and the native one and
   compared as the pages are (pxdiff, under 2 %), for every icon style and title bar style, the three colours, dark, and the icons matched
   to the wallpaper (its colours, and a picture) */
const DG = [{icstyle: 'rudolf', twstyle: 'standard', twacm: 'normal'}, {icstyle: 'flat', twstyle: 'wire', twacm: 'negative'}, {icstyle: 'circle', twstyle: 'mono', twacm: 'comp'},
  {icstyle: 'outline', twstyle: 'candy', twacm: 'normal'}, {icstyle: 'glyph', twstyle: 'retro', twacm: 'negative'}, {icstyle: 'glass', twstyle: 'standard', twacm: 'comp'},
  {icstyle: 'retro', twstyle: 'wire', twacm: 'normal'}, {icstyle: 'sticker', twstyle: 'candy', twacm: 'comp', accent: '#fde047'},
  {dm: 'dark', icstyle: 'rudolf', twstyle: 'retro', twacm: 'normal', icdyn: true}, {dm: 'dark', icstyle: 'flat', twstyle: 'mono', twacm: 'negative', icdyn: true, dyn: 'stag'},
  {dm: 'dark', icstyle: 'circle', twstyle: 'wire', twacm: 'comp', icdyn: true, bs: 'gradient', b1: '#f5f5dc', b2: '#fde68a'},
  /* (1.6.4, the owner 2026-12-21: Line icons, a kind of their own: the title bars' preview draws their ⚙️ and 📝; Icon style and its
     preview are not shown with them) */
  {icons: 'line', twstyle: 'standard', twacm: 'normal', parts: ['twprev']}, {dm: 'dark', icons: 'line', twstyle: 'candy', twacm: 'comp', icdyn: true, parts: ['twprev']}];
/* (1.6.4, the owner 2026-12-21: "Line/wireframe icons need to be set as a separate category next to Rudolf and Emoji icons") Personalize ›
   Text and icons with Line icons and with Emoji: the native page against the page's (pxdiff, under 2 %, as every page), and its rows,
   in their order, the page's (Search's harvest: Icons, then Icon colours; Icon style and its preview only with Rudolf icons, which
   the light mode's own comparison of this page shows) */
async function checkIcKinds() {
  for (const [nm, icons] of [['icons-line', 'line'], ['icons-emoji', 'emoji']]) {
    MODES[nm] = Object.assign({}, MODES.light, {icons, icstyle: 'rudolf'});
    try {
      const P = await pageShots(nm, ['text']), N = await natShots(nm, ['text']);
      for (const at of ['top', 'end']) { const key = 'text-' + at;
        if (!P[key] || !N[key] || !N[key].b) { ok(`${nm} ${key}: drawn by both`, false); continue }
        const d = px(P[key].f, N[key].f, P[key].b, N[key].b, path.join(OUT, `${nm}-${key}`));
        ok(`${nm} text (${at}): ${d.pct}% of the window's pixels differ (page ${P[key].b.slice(2).join('x')}, native ${N[key].b.slice(2).join('x')})`, d.pct < LIMIT, {box: d.box, map: d.map}) }
      const a = P['text-harv'] || [], b = N['text-harv'] || [], ic = a.filter(x => /\|Icons$|^Icons\|/.test(x));
      ok(`${nm}: Text and icons' rows on the native page are the page's, in its order; Icons then Icon colours, no Icon style`, JSON.stringify(a) == JSON.stringify(b) && !a.some(x => x.startsWith('Icon style|')) && a.indexOf('Icons||1') >= 0 && a.indexOf('Icons||1') < a.indexOf('Icon colours|Icons'), {page: a, native: b, ic});
    } finally { delete MODES[nm] }
  }
  /* (the kind chosen on the native page: Icon style goes and comes back as the page's does, the working copy kept; Apply keeps it) */
  ST.state(D, MODES.light, MORE); const SET = () => { try { return JSON.parse(JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data['bd95set:' + ST.ACCT] || '{}') } catch (e) { return {} } };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  try {
    natStart('text'); await until(() => rect('body') && line('page') == 'text', 20000); await wait(1500); await scrollNat('dic');
    const a = !!rect('dis') && !!rect('icprev'); await pick('dic', 1, 3); await until(() => !rect('dis'), 4000); await wait(600);
    const b = !rect('dis') && !rect('icprev') && !!rect('dic') && line('dirty') == '1'; await pick('dic', 0, 3); await until(() => rect('dis'), 4000); await wait(600);
    const c = !!rect('dis') && !!rect('icprev'); await scrollNat('dic'); await pick('dic', 1, 3); await until(() => !rect('dis'), 4000); await wait(600);
    click(rect('apply')); await until(() => rect('dialog'), 3000); xdo('key Return'); await until(() => SET().icons == 'line', 5000);
    ok('IK1. Native: Icons › Line icons hides Icon style and its preview at once, Rudolf icons shows them again, and Apply keeps Line icons (icons line, the style left as it was)', a && b && c && SET().icons == 'line' && (SET().icstyle || 'rudolf') == 'rudolf', {a, b, c, set: [SET().icons, SET().icstyle]});
  } finally { natStop(); await wait(300) }
}
/* (1.6.3 Part 18, item 3) the transitions' own preview in the panel: Play draws into its stage on both sides, and the
   stage is empty again when the short sequence (open, minimize, restore, close, the start menu, its close) has run */
async function checkDispTrpv() {
  MODES.trpv = MODES.light;
  const {ctx, p} = await signin('trpv');
  await pgOpen(p, 'colors');
  for (let k = 0; k < 6; k++) { await p.clock.runFor(500); await wait(200) }
  await p.evaluate(() => document.querySelector('.trpvrow').scrollIntoView({block: 'center'})); await p.clock.runFor(300); await wait(400); await p.mouse.move(5, 5);
  const box = await p.evaluate(() => { const r = document.getElementById('dtrpvc').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] });
  const shot = async n => { const f = path.join(OUT, `trpv.page.${n}.png`); await p.screenshot({path: f}); return f };
  const rest = await shot('rest');
  const inked = () => p.evaluate(() => { const d = document.getElementById('dtrpvc').getContext('2d').getImageData(0, 0, 160, 64).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n });
  await p.click('#dtrpv'); let most = 0, at = null;
  for (let i = 0; i < 24; i++) { await p.clock.runFor(40); await wait(30); const n = await inked(); if (n > most) { most = n; at = await p.evaluate(() => ({kind: TRPV.kind, t: TRPV.t})) } }
  await p.clock.runFor(4000); await wait(200);
  const end = await shot('end');
  await ctx.close(); delete MODES.trpv;
  const d2 = px(rest, end, box, box, path.join(OUT, 'trpv-page-end'));
  ok(`G1. the transitions' preview: Play draws into the stage on the page (up to ${most} of its 10,240 pixels inked while it runs), and it is empty again after ${(2.1).toFixed(1)} s (${d2.pct}% differ from the empty stage)`, most > 500 && d2.pct < 2, {box, most, at, left: d2.pct});
  ST.state(D, MODES.light, MORE); natStart('colors'); await until(() => rect('body') && line('page') == 'colors', 20000); await wait(1500);
  try {
    const bd = rect('body');
    for (let k = 0; k < 120; k++) { const r = rect('dtrpvc'); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 520) break; xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 520 ? 5 : 4}`); await wait(150) }
    xdo('mousemove 5 5'); await wait(600);
    const nr = rect('dtrpvc');
    const nshot = async n => { const f = path.join(OUT, `trpv.nat.${n}.png`); sh(`import -window root ${f}`); return f };
    const nrest = await nshot('rest');
    click(rect('dtrpv')); await wait(300);
    const nmid = await nshot('mid');
    await wait(2600);
    const nend = await nshot('end');
    const e1 = px(nrest, nmid, nr, nr, path.join(OUT, 'trpv-nat-mid')), e2 = px(nrest, nend, nr, nr, path.join(OUT, 'trpv-nat-end'));
    ok(`G2. ...and the native Settings draws it too (${e1.pct}% of the stage's pixels change), empty again after its 2.1 s (${e2.pct}%)`, e1.pct > 5 && e2.pct < 2, {native: nr, changed: e1.pct, left: e2.pct});
  } finally { natStop(); await wait(300) }
}
/* (1.6.4 Part 21, the owner, 2026-12-15) Transition speed: the row where the page has it, the same choices in the same order, drawn the
   same with each chosen; the preview at the speed chosen; saved as the page saves it; and, in the native shell, followed at once and kept
   when applied */
async function checkTrspd() {
  MODES.trspd = MODES.light; const {ctx, p} = await signin('trspd'); delete MODES.trspd; const P = {};
  await pgOpen(p, 'colors');
  for (let k = 0; k < 6; k++) { await p.clock.runFor(500); await wait(200) }
  P.row = await p.evaluate(() => { const s = document.getElementById('dtrspd'), L = SSLIVE.colors.map(x => x[0]), i = L.indexOf('Transition speed'); return {near: L.slice(i - 2, i + 2), o: [...s.options].map(o => o.value), v: s.value} });
  await p.evaluate(() => document.querySelector('#dtrspd').scrollIntoView({block: 'center'})); await p.clock.runFor(300);
  for (const v of P.row.o) { await p.evaluate(v => { const s = document.getElementById('dtrspd'); s.value = v; s.dispatchEvent(new Event('change', {bubbles: true})) }, v); await p.clock.runFor(500); await wait(300); await p.mouse.move(5, 5);
    const f = path.join(OUT, `trspd-${v}.page.png`); await p.screenshot({path: f}); P[v] = {f, b: await p.evaluate(() => { const r = document.getElementById('dtrspd').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] })} }
  await ctx.close();
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 120; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 480) break; xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 480 ? 5 : 4}`); await wait(200) } await wait(300) };
  const pick = async i => { click(rect('dtrspd')); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / 3;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300); xdo('mousemove 5 5'); await wait(300) };
  const saved = () => JSON.parse(JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data['bd95set:' + ST.ACCT] || '{}').trspd;
  ST.state(D, MODES.light, MORE); natStart('colors', {RUDOLF_SET_NOSOUND: '1'}); await until(() => rect('body') && line('page') == 'colors', 20000); await wait(1500);
  try {
    const L = lines('harv').filter(x => x.startsWith('colors|')).map(x => x.split('|')[1]), i = L.indexOf('Transition speed'), near = L.slice(i - 2, i + 2);
    ok('TS1. Transition speed: the row after Menu transitions and before Preview, as on the page, Fast chosen when nothing was', i > 1 && JSON.stringify(near) == JSON.stringify(P.row.near) && near.join() == 'Window transitions,Menu transitions,Transition speed,Preview' && line('sel dtrspd') == 'fast' && P.row.v == 'fast', {near, page: P.row, sel: line('sel dtrspd')});
    await scrollTo('dtrspd'); const got = [], pct = [];
    const play = async () => { await scrollTo('dtrpvc'); const r = rect('dtrpvc'), shot = n => { const f = path.join(OUT, `trspd-${n}.nat.png`); sh(`import -window root ${f}`); return f }; xdo('mousemove 5 5'); await wait(200); const a = shot('rest'), t = Date.now(); click(rect('dtrpv')); await wait(Math.max(0, 2430 - (Date.now() - t))); const b = shot('mid'); await wait(1500); const c = shot('end');
      const x = [px(a, b, r, r, path.join(OUT, 'trspd-mid')).pct, px(a, c, r, r, path.join(OUT, 'trspd-end')).pct]; await scrollTo('dtrspd'); return x };
    const pv = {}; for (const [j, v] of P.row.o.entries()) { await pick(j); got.push(line('sel dtrspd')); const f = path.join(OUT, `trspd-${v}.nat.png`); sh(`import -window root ${f}`); pct.push(px(P[v].f, f, P[v].b, rect('dtrspd'), path.join(OUT, 'trspd-' + v)).pct); if (v != 'normal') pv[v] = await play() }
    ok(`TS2. ...the same choices in the same order (${got.join(', ')}), drawn as the page draws each (${pct.join(', ')} % of the drop-down's pixels differ)`, JSON.stringify(got) == JSON.stringify(P.row.o) && pct.every(x => x < LIMIT), {got, page: P.row.o, pct, b: rect('dtrspd'), pb: P.fast.b});
    ok(`TS3. ...the preview plays at the speed chosen: 2.4 s after Play it has ended at Fast (2.1 s in all) and still runs at Slow (2.8 s), then the stage is empty (${JSON.stringify(pv)} % of it drawn)`, pv.fast[0] < 2 && pv.fast[1] < 2 && pv.slow[0] > 5 && pv.slow[1] < 2, pv);
    click(rect('apply')); await until(() => rect('dialog'), 3000); xdo('key Return'); await until(() => saved() == 'slow', 4000);
    ok('TS4. ...Slow, Apply: trspd "slow" (bd95set:ACCT), as the page saves it', saved() == 'slow', saved());
  } finally { natStop(); await wait(300) }
  /* in the native shell */
  const NAT = process.env.SET_NATIVE; if (!NAT) { console.log('SKIP TS5-TS6: no rudolf-native (SET_NATIVE)'); return }
  ST.state(D, Object.assign({restore: false}, MODES.light), MORE); const apps = path.join(D, 'apps'); fs.mkdirSync(apps, {recursive: true}); for (const n of ['rudolf-settings', 'rudolf-personalize']) { try { fs.unlinkSync(path.join(apps, n)) } catch (e) {} fs.symlinkSync(path.resolve(BIN), path.join(apps, n)) } try { fs.unlinkSync(SF) } catch (e) {}
  const NS = path.join(D, 'nstate'), nl = k => { try { return fs.readFileSync(NS, 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }, ms = () => (nl('lpms')[0] || '').split(' ').slice(1, 3).join(' ');
  const e = Object.assign(env0(), {HOME: D, RUDOLF_NATIVE_STATE: NS, RUDOLF_NATIVE_APPS_DIR: apps, RUDOLF_SET_STATE: SF, RUDOLF_SET_NOSOUND: '1', LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'});
  const lg = fs.openSync(path.join(OUT, 'native-shell-trspd.log'), 'w'), sp = cp.spawn(NAT, ['--size=1280x800', '--draw=soft', '--base=' + BASE], {env: e, stdio: ['ignore', lg, lg], cwd: D});
  /* (1.6.4 Part 22: Personalize opened as a person would from Settings: Super+I, Display Properties, its link "Colours and theme are in
     Personalize ›"; the shell starts rudolf-personalize at Colours and theme; Settings then closed, so only Personalize writes the state) */
  const wins = c => sh(`xdotool search --classname ${c} || true`).trim().split('\n').filter(Boolean);
  const close = async () => { for (const c of ['rudolf-settings', 'rudolf-personalize']) for (const w of wins(c)) { try { sh(`xdotool windowclose ${w}`) } catch (x) {} } await wait(1500) };
  const open = async () => { try { fs.unlinkSync(SF) } catch (x) {} xdo('key super+i'); await until(() => rect('body') && line('page'), 25000); await wait(1500); if (line('page') != 'disp') { click(rect('side-disp')); await until(() => line('page') == 'disp', 8000) } await wait(1200);
    await scrollTo('pslink-colors'); click(rect('pslink-colors')); await until(() => wins('rudolf-personalize').length, 15000); for (const w of wins('rudolf-settings')) { try { sh(`xdotool windowclose ${w}`) } catch (x) {} }
    await wait(1200); try { fs.unlinkSync(SF) } catch (x) {} await until(() => rect('body') && line('page') == 'colors', 15000); await wait(1200); await scrollTo('dtrspd') };
  try {
    await until(() => nl('signin').includes('signin 1'), 40000); await wait(1500); xdo(`type --delay 40 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return'); await until(() => nl('user').includes('user Ann'), 30000); await wait(2500);
    const a = ms(); await open(); await pick(2); await until(() => /^slow/.test(ms()), 5000); const b = ms(); await close(); await until(() => /^fast/.test(ms()), 8000); const c = ms();
    ok('TS5. The native shell: Personalize opened from Settings\' link; Slow chosen, not applied: its transitions take it at once (c2c 369 ms); Personalize closed without Apply: Fast again', a == 'fast c2c=240.000' && b == 'slow c2c=369.231' && c == a, [a, b, c]);
    await open(); await pick(1); click(rect('apply')); await until(() => rect('dialog'), 3000); xdo('key Return'); await until(() => saved() == 'normal', 5000); await close(); await wait(6000);
    ok('TS6. ...Normal applied: kept when Personalize has closed (c2c 282 ms)', ms() == 'normal c2c=282.353' && saved() == 'normal', [ms(), saved()]);
  } finally { sp.kill(); await wait(500) }
}
async function checkDispPrev() {
  for (let i = 0; i < DG.length; i++) { const set = Object.assign({}, DG[i].dm == 'dark' ? MODES.dark : MODES.light, DG[i]), nm = `G${i + 1}`; if (process.env.SET_DG && !process.env.SET_DG.split(',').includes(String(i + 1))) continue;
    MODES[nm] = set; const {ctx, p} = await signin(nm); const P = {}, PG = {twprev: 'title', icprev: 'text'};   /* (1.6.4 Part 22: Personalize's Title bars and Text and icons) */
    for (const n of DG[i].parts || ['twprev', 'icprev']) { await pgOpen(p, PG[n]); for (let k = 0; k < 6; k++) { await p.clock.runFor(500); await wait(200) } await p.mouse.move(5, 5);
      await p.evaluate(n => __W.body.querySelector('.' + n).scrollIntoView({block: 'center'}), n); await p.clock.runFor(300); await wait(400);
      const f = path.join(OUT, `dg-${nm}-${n}.page.png`); await p.screenshot({path: f}); P[n] = {f, b: await p.evaluate(n => { const r = __W.body.querySelector('.' + n).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }, n)} }
    await ctx.close(); delete MODES[nm];
    try {
      for (const n of DG[i].parts || ['twprev', 'icprev']) { natStop(); await wait(300); ST.state(D, set, MORE); natStart(PG[n]); await until(() => rect('body') && line('page') == PG[n], 20000); await wait(1500); const bd = rect('body'); for (let k = 0; k < 120; k++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 520) break; xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 520 ? 5 : 4}`); await wait(150) }
        xdo('mousemove 5 5'); await wait(600); const f = path.join(OUT, `dg-${nm}-${n}.nat.png`); sh(`import -window root ${f}`);
        const d = px(P[n].f, f, P[n].b, rect(n), path.join(OUT, `dg-${nm}-${n}`));
        ok(`${nm}. ${n == 'twprev' ? `Title bars' preview, ${set.twstyle} in ${set.twacm}${set.icons == 'line' ? ', Line icons' : ''}` : `Icon style preview's eight icons, ${set.icstyle}`}${set.icdyn ? ' (matched to the wallpaper' + (set.dyn ? ', ' + set.dyn : '') + ')' : ''}${set.dm == 'dark' ? ', dark' : ''}: ${d.pct}% of its pixels differ from the page's`, d.pct < LIMIT, {page: P[n].b, native: rect(n), box: d.box}) }
    } finally { natStop(); await wait(300) }
  }
}
/* (the same, for what covers the whole screen: the page's Settings opened at Display in the state SET (and MORE's storage), F(p) done on it,
   the whole screen taken) */
const sysBase = () => { try { return JSON.parse(JSON.parse(fs.readFileSync(path.join(D, 'ls.base.json'))).data.bd95sys || '{}') } catch (e) { return {} } };
async function pageDisp(set, more, F, f, k) {
  const keep = Object.assign({}, MORE); Object.assign(MORE, more || {}); MODES._dg = set; const {ctx, p} = await signin('_dg'); delete MODES._dg;
  try {
    await pgOpen(p, k || 'disp');
    for (let k = 0; k < 6; k++) { await p.clock.runFor(500); await wait(200) } await p.mouse.move(5, 5); const r = await F(p); await wait(300); if (f) await p.screenshot({path: f}); return r;
  } finally { await ctx.close(); for (const k in MORE) delete MORE[k]; Object.assign(MORE, keep) }
}
const scrollNat = async n => { const bd = rect('body'); for (let k = 0; k < 120; k++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 520) break; xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 520 ? 5 : 4}`); await wait(150) } xdo('mousemove 5 5'); await wait(500) };
const acts = () => lines('act').join('\n');
/* the lock screen's Preview: the page's overlay and the native one, the whole screen compared (under 2 %), for the desktop's background (a
   dynamic one; its colours with a gradient, blurred), a colour, and a picture of its own; the clock large, small and none; the three places;
   the account shown and not; then a key (or a click) closes it */
const LKG = [{set: {dyn: 'stag'}, lk: {bg: 'desktop', blur: 0, dim: 30, clock: 'large', pos: 'center', user: true}},
  {set: {bs: 'gradient', b1: '#0f766e', b2: '#7c3aed'}, lk: {bg: 'desktop', blur: 6, dim: 10, clock: 'small', pos: 'left', user: true}},
  {set: {dm: 'dark'}, lk: {bg: 'color', color: '#7c2d12', blur: 0, dim: 50, clock: 'off', pos: 'bottom', user: false}},
  {set: {}, lk: {bg: 'picture', blur: 3, dim: 0, clock: 'large', pos: 'bottom', user: true}, pic: true}];
async function checkLockPrev() {
  let pic = null; if (LKG.some(x => x.pic)) { const f = path.join(D, 'lkpic.jpg');
    cp.execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\nim = Image.new("RGB", (480, 270))\nfor y in range(270):\n  for x in range(480): im.putpixel((x, y), (x // 2, y, 120 + (x + y) % 100))\nim.save(sys.argv[1], quality=90)', f]);
    pic = 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64') }
  for (let i = 0; i < LKG.length; i++) { const G = LKG[i], nm = `L${i + 1}`, set = Object.assign({}, G.set.dm == 'dark' ? MODES.dark : MODES.light, G.set), more = {bd95sys: Object.assign(sysBase(), {lk: Object.assign({color: '#1e3a8a'}, G.lk)})};
    if (G.pic) more.bd95lkpic = pic;
    const fp = path.join(OUT, `lk-${nm}.page.png`); await pageDisp(set, more, async p => { await p.evaluate(() => __W.body.querySelector('.lkprev').click()); await p.clock.runFor(400) }, fp, 'lock');
    ST.state(D, set, Object.assign({}, MORE, more)); natStart('lock', {RUDOLF_SET_NOSOUND: '1'}); await until(() => rect('body') && line('page') == 'lock', 20000); await wait(1500);
    try {
      await scrollNat('lkprev'); click(rect('lkprev')); await until(() => /lock preview \d+x\d+/.test(acts()), 4000); xdo('mousemove 1275 795'); await wait(1200); const fn = path.join(OUT, `lk-${nm}.nat.png`); sh(`import -window root ${fn}`);
      const d = px(fp, fn, [0, 0, 1280, 800], [0, 0, 1280, 800], path.join(OUT, `lk-${nm}`));
      ok(`${nm}. Lock and sign-in screen's Preview (${G.lk.bg}${G.set.dyn ? ' ' + G.set.dyn : G.set.bs ? ' ' + G.set.bs : ''}, blur ${G.lk.blur}, darken ${G.lk.dim}, clock ${G.lk.clock}, ${G.lk.pos}, account ${G.lk.user ? 'shown' : 'hidden'}${G.set.dm == 'dark' ? ', dark' : ''}): the whole screen as the page's overlay, ${d.pct}% of its pixels differ`, d.pct < LIMIT, {box: d.box, acts: lines('act').slice(-3)});
      if (i == 0) { xdo('mousemove 600 400'); await wait(500); const still = !/lock preview closed/.test(acts()); xdo('key Escape'); const closed = await until(() => /lock preview closed/.test(acts()), 3000);
        ok(`${nm}b. ...the pointer moving leaves it; a key closes it (and the screen shows Settings again)`, still && closed, lines('act').slice(-3)) }
      else if (i == 1) { click([600, 400, 1, 1]); ok(`${nm}b. ...a click closes it`, await until(() => /lock preview closed/.test(acts()), 3000), lines('act').slice(-3)) }
    } finally { natStop(); await wait(300) }
  }
}
/* the screen saver's preview and Preview: moving (two pictures of its box 0.6 s apart differ), each change of the style or of "Show the time" starting
   it again in that style; Preview fills the screen in the style chosen (the page's own Preview's colours: the mean of the screen within 12 of
   the page's), and the pointer moving ends it */
async function checkSaver() {
  const set = MODES.light, mean = f => JSON.parse(cp.execFileSync('python3', ['-c', 'import sys, json\nfrom PIL import Image, ImageStat\nprint(json.dumps(ImageStat.Stat(Image.open(sys.argv[1]).convert("RGB")).mean))', f]).toString());
  const fp = path.join(OUT, 'ss-bubbles.page.png'); await pageDisp(set, {}, async p => { await p.evaluate(() => { const s = __W.body.querySelector('#ssst'); s.value = 'bubbles'; s.dispatchEvent(new Event('change')); __W.body.querySelector('.ssprev').click() }); for (let k = 0; k < 4; k++) { await p.clock.runFor(250); await wait(100) } }, fp, 'ssv');
  ST.state(D, set, MORE); natStart('ssv', {RUDOLF_SET_NOSOUND: '1'}); await until(() => rect('body') && line('page') == 'ssv', 20000); await wait(1500);
  try {
    await scrollNat('sspc'); const r = rect('sspc'), a = path.join(OUT, 'ss-a.nat.png'), b = path.join(OUT, 'ss-b.nat.png'); sh(`import -window root -crop ${r[2]}x${r[3]}+${r[0]}+${r[1]} ${a}`); await wait(600); sh(`import -window root -crop ${r[2]}x${r[3]}+${r[0]}+${r[1]} ${b}`);
    const d = px(a, b, [0, 0, r[2], r[3]], [0, 0, r[2], r[3]], path.join(OUT, 'ss-move'));
    ok(`S1. Screen saver: its preview moves (Starfield, the time shown: ${d.pct}% of the box changed in 0.6 s)`, /saver 0 240x135 time 1/.test(acts()) && d.pct > 0, [d.pct, lines('act').filter(x => /saver/.test(x))]);
    { const k = rect('ssst'); click(k); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / 8; xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + 5.5 * rh)}`); await wait(200); xdo('click 1'); await until(() => /saver 5 240x135/.test(acts()), 3000);
      ok('S2. ...Style Bubbles: the preview starts again in it, kept at once (bd95sys.ssstyle)', /saver 5 240x135 time 1/.test(acts()) && JSON.parse(JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data.bd95sys || '{}').ssstyle == 'bubbles', lines('act').slice(-4)) }
    { await scrollNat('ssprev'); click(rect('ssprev')); await until(() => /saver 5 1280x800/.test(acts()), 3000); await wait(1500); const f = path.join(OUT, 'ss-bubbles.nat.png'); sh(`import -window root ${f}`); const A = mean(fp), B = mean(f);
      ok(`S3. ...Preview: Bubbles over the whole screen (1280x800), as the page's Preview (the screen's mean colour ${B.map(Math.round)} against the page's ${A.map(Math.round)})`, /saver 5 1280x800 time 1/.test(acts()) && A.every((v, i) => Math.abs(v - B[i]) < 12), lines('act').slice(-3));
      xdo('mousemove 300 300'); await wait(200); xdo('mousemove 320 330'); ok('S4. ...the pointer moving ends it', await until(() => /saver ended/.test(acts()), 3000), lines('act').slice(-3)) }
    { await scrollNat('sstime'); click(rect('sstime')); ok('S5. ..."Show the time" unticked: the preview starts again without it', await until(() => /saver 5 240x135 time 0/.test(acts()), 3000), lines('act').slice(-3)) }
  } finally { natStop(); await wait(300) }
}
/* Displays' arrangement (mon61.js monUi) with three monitors (the stand-in's DIR/monitors, as rudolf-display writes /run/rudolf/monitors):
   the section cut out of the page's window and the native one and compared (under 2 %); then a workspace chosen (the other display that
   showed it takes the first's) and Keep this arrangement (screen/arrange?set=NAME=WS,...), and Make main (the second display first) */
const MON3 = {key: 'DUMMY0+DUMMY1+HDMI-1', monitors: [{name: 'DUMMY1', x: 1280, y: 0, w: 1024, h: 768, ws: 2, main: false}, {name: 'DUMMY0', x: 0, y: 0, w: 1280, h: 800, ws: 1, main: true},
  {name: 'HDMI-1', x: 2304, y: 0, w: 1920, h: 1080, ws: 3, main: false}]};
async function checkMonitors() {
  const fm = path.join(D, 'monitors'), set = MODES.light, mons = () => JSON.parse(fs.readFileSync(fm, 'utf8')).monitors;
  const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark);
  fs.writeFileSync(fm, JSON.stringify(MON3));
  try {
    const fp = path.join(OUT, 'mon-M1.page.png'); const pb = await pageDisp(set, {}, async p => { await p.evaluate(() => __W.body.querySelector('#dmons').scrollIntoView({block: 'center'})); await p.clock.runFor(300); await wait(400);
      return p.evaluate(() => { const r = __W.body.querySelector('#dmons').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }) }, fp);
    ST.state(D, set, MORE); natStart('disp'); await until(() => rect('body') && line('page') == 'disp', 20000); await wait(1500);
    try {
      await scrollNat('dmonsave'); await scrollNat('dmons'); await wait(300); const fn = path.join(OUT, 'mon-M1.nat.png'); sh(`import -window root ${fn}`); const a = rect('dmons');
      const d = px(fp, fn, pb, [a[0], a[1], pb[2], pb[3]], path.join(OUT, 'mon-M1'));
      ok(`M1. Displays with three monitors (DUMMY0 the main one, DUMMY1, HDMI-1): their picture, a row each, Keep this arrangement, as the page's: ${d.pct}% of its pixels differ`, d.pct < LIMIT && !!rect('dmon2') && !!rect('dmonpic') && !!rect('dmonl2'), {page: pb, native: a, box: d.box});
      { mark = c0(); const k = rect('dmon0'); click(k); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / 3; xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + 1.5 * rh)}`); await wait(200); xdo('click 1');
        await until(() => /dmon 2 1 3/.test(acts()), 3000); await scrollNat('dmonsave'); click(rect('dmonsave')); await until(() => /POST screen\/arrange/.test(since()), 4000); await wait(400); const L = mons();
        ok('M2. ...Workspace 2 on the main display (the display that showed it takes Workspace 1), Keep this arrangement: screen/arrange?set=DUMMY0=2,DUMMY1=1,HDMI-1=3, "Kept for these displays."',
          /POST screen\/arrange\?set=DUMMY0%3D2%2CDUMMY1%3D1%2CHDMI-1%3D3/.test(since()) && /dmonm Kept for these displays\./.test(acts()) && L[0].name == 'DUMMY0' && L[0].ws == 2 && L[1].ws == 1, [since(), L.map(x => x.name + '=' + x.ws)]) }
      { await wait(2000); await until(() => rect('dmonl1'), 4000); mark = c0(); await scrollNat('dmonl1'); click(rect('dmonl1')); await until(() => /POST screen\/arrange/.test(since()), 4000); await wait(400); const L = mons();
        ok('M3. ...Make main on the second display: DUMMY1 first (screen/arrange?set=DUMMY1=1,DUMMY0=2,HDMI-1=3), the main one', /POST screen\/arrange\?set=DUMMY1%3D1%2CDUMMY0%3D2%2CHDMI-1%3D3/.test(since()) && L[0].name == 'DUMMY1' && L[0].main && !L[1].main, [since(), L.map(x => x.name + '=' + x.ws)]) }
    } finally { natStop(); await wait(300) }
  } finally { try { fs.unlinkSync(fm) } catch (e) {} }
}
/* Picture's Choose from my files… (wallpaper31.js wpFromFiles, apps25a.js pickVfsFile): an account whose files are on the disk (the stand-in's
   home/*, DIR/dh/ACCOUNT) chooses from them in "Choose a picture for the desktop": Documents first, ⬆ to the home, its folders as C: names
   them, only pictures (no hidden files), Enter opening one (a double-click too, not driven here); the picture then kept as From this computer… keeps it. An account
   whose files are in the page's own storage is told so */
async function checkPick() {
  const H = path.join(D, 'dh', 'uAnnA1b2'), SET = () => JSON.parse(JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data['bd95set:uAnnA1b2'] || '{}');
  for (const d of ['Documents', 'Pictures/Holiday']) fs.mkdirSync(path.join(H, d), {recursive: true});
  fs.writeFileSync(path.join(H, 'Documents/notes.txt'), 'hello\n'); fs.writeFileSync(path.join(H, 'Pictures/readme.txt'), 'x');
  cp.execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\nImage.new("RGB", (64, 36), (234, 88, 12)).save(sys.argv[1])\nImage.new("RGB", (8, 8)).save(sys.argv[2])', path.join(H, 'Pictures/sunset.png'), path.join(H, 'Pictures/.hidden.png')]);
  const pick = () => lines('act').filter(x => /^pick /.test(x)).pop() || '';
  try {
    { ST.state(D, MODES.light, MORE); natStart('bg'); await until(() => rect('body') && line('page') == 'bg', 20000); await wait(1500);
      try { await scrollNat('wpf'); click(rect('wpf')); const said = await until(() => /wpm Your files are in the desktop's own storage/.test(acts()), 3000);
        ok('P1. Choose from my files…, an account whose files are in the page\'s own storage: told so (only the desktop opens it), no window', said && !rect('pklist'), lines('act').slice(-2)) } finally { natStop(); await wait(300) } }
    fs.writeFileSync(path.join(D, 'diskhome'), '1');
    const base = JSON.parse(JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data.bd95user), user = Object.assign({}, base, {accts: base.accts.map(a => a.id == 'uAnnA1b2' ? Object.assign({}, a, {disk: 1}) : a)});
    ST.state(D, MODES.light, Object.assign({}, MORE, {bd95user: user})); natStart('bg'); await until(() => rect('body') && line('page') == 'bg', 20000); await wait(1500);
    try {
      await scrollNat('wpf'); click(rect('wpf')); await until(() => rect('pklist') && /^pick /.test(pick()), 4000); await wait(500); const p0 = pick();
      click(rect('pkup')); await until(() => /^pick C:\\USERS\\ANN rows/.test(pick()), 3000); const p1 = pick();
      ok('P2. ...an account whose files are on the disk: "Choose a picture for the desktop" from C:\\USERS\\ANN\\DOCUMENTS (no pictures there), ⬆ to C:\\USERS\\ANN: DOCUMENTS, PICTURES',
        p0 == 'pick C:\\USERS\\ANN\\DOCUMENTS rows ' && p1 == 'pick C:\\USERS\\ANN rows DOCUMENTS|PICTURES', [p0, p1]);
      xdo('key Down'); await wait(200); xdo('key Return'); await until(() => /PICTURES rows/.test(pick()), 3000); const p2 = pick();
      ok('P3. ...Enter on PICTURES: its folder first, then its pictures (not readme.txt, not .hidden.png)', p2 == 'pick C:\\USERS\\ANN\\PICTURES rows Holiday|sunset.png', p2);
      const r = rect('pklist'); xdo('key Down'); await wait(200);
      xdo('key Return'); await until(() => /GET home\/read/.test(acts()), 3000); await wait(800);
      ok('P4. ...sunset.png opened: read through home/read, the window closed, the picture kept (idbm/put) and shown as the Picture', /GET home\/read\?acct=uAnnA1b2&path=Pictures%2Fsunset\.png 200/.test(acts()) && !rect('pklist') && /POST idbm\/put/.test(acts()), [r, lines('act').slice(-4)]);
      click(rect('apply')); await until(() => rect('dialog'), 3000); xdo('key Return'); await until(() => SET().wpimg, 4000); const st = SET();
      ok('P5. ...Apply: wpimg its ID, wpname "sunset.png", no dynamic background', !!st.wpimg && st.wpname == 'sunset.png' && !st.dyn, [st.wpimg, st.wpname, st.dyn]);
      { await scrollNat('wpf'); click(rect('wpf')); await until(() => rect('pklist'), 4000); await wait(400); click(rect('pkc')); ok('P6. ...Cancel closes it', await until(() => !rect('pklist'), 3000) && /pick cancelled/.test(acts()), lines('act').slice(-2)) }
    } finally { natStop(); await wait(300) }
    // (1.6.5 Part 28: Personalize › Account picture, settings_face.c: one of ours at once, one of the account's own files, the plain one again)
    const F = () => JSON.parse(JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data['bd95face:uAnnA1b2'] || '""');
    natStart('face'); await until(() => rect('body') && line('page') == 'face', 20000); await wait(1500);
    try {
      click(rect('fc_fox')); ok('P7. Account picture: the fox, kept at once as the page keeps it', await until(() => F() == 'p:fox', 4000), F()); await wait(500);
      await scrollNat('fco'); click(rect('fco')); await until(() => rect('pklist') && /^pick /.test(pick()), 4000); await wait(400); click(rect('pkup')); await wait(400); xdo('key Down'); await wait(200); xdo('key Return'); await wait(600); xdo('key Down'); await wait(200); xdo('key Return'); await until(() => /^data:/.test(F()), 5000); const v = F();
      const c = v.startsWith('data:image/jpeg;base64,') ? cp.execFileSync('python3', ['-c', 'import sys,io,base64\nfrom PIL import Image\ni=Image.open(io.BytesIO(base64.b64decode(sys.argv[1]))).convert("RGB");print(i.size,i.getpixel((128,128)))', v.split(',')[1]]).toString().trim() : '';
      ok('P8. ...a picture of the account\'s own files: 256 points, a JPEG', /^\(256, 256\) \(23[0-9], (8|9)[0-9], [0-2]?[0-9]\)$/.test(c) && v.length < 60000, [c, v.slice(0, 30), lines('act').slice(-4)]); await wait(500);
      click(rect('fc_plain')); ok('P9. ...the plain one again: nothing kept', await until(() => F() == '', 4000), F());
    } finally { natStop(); await wait(300) }
  } finally { for (const f of ['diskhome']) try { fs.unlinkSync(path.join(D, f)) } catch (e) {} fs.rmSync(H, {recursive: true, force: true}) }
}
// ---- Bluetooth (bt51.js btPanel; the stand-in's bt/* keep the status in DIR/bt.json): each device's buttons, Search, found, the pairing question, Off
async function checkBt() {
  ST.state(D, MODES.light, MORE); for (const f of ['bt.json', 'btask']) try { fs.unlinkSync(path.join(D, f)) } catch (e) {}
  const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark); const acts = () => lines('act').join('\n');
  const press = async (n, re) => { mark = c0(); await until(() => rect(n), 4000); click(rect(n)); await until(() => re.test(since()), 6000); await wait(900) };
  natStart('bt'); await until(() => rect('body') && line('page') == 'bt', 20000); await wait(1500);
  await press('btm1.0', /POST bt\/connect\?mac=AA:BB:CC:DD:EE:02/); await until(() => /btmsg Headphones "Pro" is connected\./.test(acts()), 3000);
  ok('B1. Headphones "Pro": Connect (bt/connect?mac=), "… is connected.", its row then offers Disconnect', /POST bt\/connect\?mac=AA:BB:CC:DD:EE:02/.test(since()) && /btmsg Headphones "Pro" is connected\./.test(acts()) && /bt adapter 2 2/.test(acts()), since());
  await press('btm0.1', /POST bt\/remove\?mac=AA:BB:CC:DD:EE:01/); await until(() => /bt adapter 1 2/.test(lines('act').pop() || ''), 3000);
  ok('B2. Game controller: Forget (bt/remove?mac=), "… is forgotten. Pair it again to use it.", one device left paired', /btmsg Game controller is forgotten\. Pair it again to use it\./.test(acts()) && /bt adapter 1 2/.test(acts()), since());
  await press('btn0.0', /POST bt\/pair\?mac=AA:BB:CC:DD:EE:04/); await until(() => /btmsg Keyboard K3 is paired and connected\./.test(acts()), 3000);
  ok('B3. Keyboard K3 (the nearest first): Pair (bt/pair?mac=), "Pairing with …" then "… is paired and connected."', /btmsg Pairing with Keyboard K3… keep it in pairing mode/.test(acts()) && /btmsg Keyboard K3 is paired and connected\./.test(acts()), since());
  await press('btf', /POST bt\/scan\?s=15/);
  ok('B4. Search for devices: bt/scan?s=15', /POST bt\/scan\?s=15/.test(since()), since());
  await press('btv', /POST bt\/visible/);
  ok('B5. Let this computer be found: bt/visible', /POST bt\/visible/.test(since()), since());
  mark = c0(); fs.writeFileSync(path.join(D, 'btask'), JSON.stringify({t: 1764063600, kind: 'confirm', name: 'Phone', code: '482913'}));
  await wait(4500); const asked = /ask bt/.test(acts()) || !!rect('dialog');
  ok('B6. A phone\'s pairing question (bt/ask) is the native shell\'s now (rudolf-native.c tick_btask; same_t.sh nprompts163_t.js), not asked a second time by Settings', !asked && !/GET bt\/ask/.test(since()), [asked, since()]);
  await wait(500); await press('bto', /POST bt\/power\?on=0/);
  ok('B7. Bluetooth Off: bt/power?on=0', /POST bt\/power\?on=0/.test(since()), since());
  natStop(); for (const f of ['bt.json', 'btask']) try { fs.unlinkSync(path.join(D, f)) } catch (e) {}
}
// ---- Remote access (remote50.js remotePanel; the stand-in keeps the state in DIR/remote.json, rudolf-remote's accounts in DIR/remote-accounts)
async function checkRemote() {
  ST.state(D, MODES.light, MORE); for (const f of ['remote.json', 'remote-accounts', 'health']) try { fs.unlinkSync(path.join(D, f)) } catch (e) {}
  const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark); const rdf = f => { try { return fs.readFileSync(path.join(D, f), 'utf8') } catch (e) { return '' } };
  const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data;
  const pw = () => { const d = rect('dialog'); if (d) xdo(`mousemove ${d[0] + 5} ${d[1] + 5}`); xdo(`type --delay 30 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return') };
  const bottom = async () => { const bd = rect('body'); xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300}`); for (let i = 0; i < 30; i++) xdo('click 5'); xdo('mousemove 5 5'); await wait(600) };
  natStart('remote'); await until(() => rect('body') && line('page') == 'remote', 20000); await wait(1500);
  { await bottom(); mark = c0(); click(rect('rmu1')); await until(() => rect('dialog'), 3000); pw(); await until(() => /POST health/.test(since()), 5000); await wait(500);
    const u = JSON.parse(LS().bd95user || '{}'), bob = (u.accts || []).find(a => a.n == 'Bob') || {}, ra = rdf('remote-accounts');
    ok('R1. Bob\'s unattended access, with the administrator\'s permission: bd95user\'s Bob.ru true (the rest kept), rudolf-remote\'s accounts "Bob\\tHASH\\tuser\\t1", a note in System health', bob.ru === true && bob.h && /^Bob\t[^\t]+\tuser\t1$/m.test(ra) && /^Ann\t[^\t]+\tadmin\t0$/m.test(ra) && /unattended access turned on for an account/.test(rdf('health')), {bob: Object.keys(bob), ra: ra.replace(/\t[^\t]{20,}\t/g, '\tHASH\t'), h: rdf('health')}) }
  { mark = c0(); await until(() => rect('rme'), 3000); click(rect('rme')); await until(() => /POST remote\/end/.test(since()), 3000); await until(() => !rect('rme'), 4000);
    ok('R2. End the session: remote/end, then "Nobody."', /POST remote\/end/.test(since()) && !rect('rme'), since()) }
  { mark = c0(); const bd = rect('body'); xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300}`); for (let i = 0; i < 30; i++) xdo('click 4'); await wait(600); click(rect('rmo')); await until(() => rect('dialog'), 3000); pw(); await until(() => /POST remote\?on=0/.test(since()), 5000); await wait(600);
    const log = (JSON.parse(LS().bd95seclog || '{}').sys || []).map(e => e.m);
    ok('R3. Remote access off, with the administrator\'s permission: remote?on=0, "Remote access off" in the security log', /POST remote\?on=0/.test(since()) && log.includes('Remote access off') && /remote off/.test(lines('act').join('\n')), [since(), log.slice(-2)]) }
  natStop(); for (const f of ['remote.json', 'remote-accounts', 'health']) try { fs.unlinkSync(path.join(D, f)) } catch (e) {}
}
// ---- Mobile network (mobile60.js mobPanelS; the stand-in's modems: 0 connected with its SIM's settings, 1 locked with its PIN)
async function checkMob() {
  ST.state(D, MODES.light, MORE); try { fs.unlinkSync(path.join(D, 'mobpin')) } catch (e) {}
  const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark); const acts = () => lines('act').join('\n');
  const pw = () => { const d = rect('dialog'); if (d) xdo(`mousemove ${d[0] + 5} ${d[1] + 5}`); xdo(`type --delay 30 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return') };
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 60; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 520) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 520 ? 5 : 4}`); await wait(250) } await wait(300) };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  const set = re => until(() => re.test(since()), 4000);
  natStart('mob'); await until(() => rect('body') && line('page') == 'mob', 20000); await wait(1500);
  { mark = c0(); await scrollTo('mobroam0'); click(rect('mobroam0')); await set(/POST mobile\/settings\?id=0&k=roaming&v=1/);
    ok('M1. Use mobile data when roaming: mobile/settings?id=0&k=roaming&v=1', /POST mobile\/settings\?id=0&k=roaming&v=1/.test(since()), since()) }
  { mark = c0(); await scrollTo('moblim0'); click(rect('moblim0')); xdo('key ctrl+a'); xdo('type 2000'); xdo('key Return'); await set(/k=limit&v=2000/);
    /* (28 days: the menu is not all on the screen; the select's own Down key, as Chromium's, picks the next) */
    await scrollTo('mobsd0'); click(rect('mobsd0')); await until(() => line('menu'), 3000); xdo('key Escape'); await until(() => !line('menu'), 3000); xdo('key Down'); await set(/k=startday&v=2/);
    ok('M2. Monthly limit 2000 (Enter) and the month starting on day 2: k=limit&v=2000, k=startday&v=2', /POST mobile\/settings\?id=0&k=limit&v=2000/.test(since()) && /k=startday&v=2/.test(since()), since()) }
  { mark = c0(); await scrollTo('mobmode0'); await pick('mobmode0', 2, 4); await set(/k=mode&v=4g/);
    ok('M3. Network type 4G (LTE) only: k=mode&v=4g', /POST mobile\/settings\?id=0&k=mode&v=4g/.test(since()), since()) }
  { mark = c0(); await scrollTo('mobcust0'); click(rect('mobcust0')); await until(() => rect('mobapn0'), 3000); click(rect('mobapn0')); xdo('type Inet.Example'); await scrollTo('mobsave0'); click(rect('mobsave0')); await set(/k=apnuser/);
    ok('M4. Typed in: the APN Inet.Example (its capitals kept), Save: k=apn&v=Inet.Example, then k=apnuser', /POST mobile\/settings\?id=0&k=apn&v=Inet\.Example/.test(since()) && /k=apnuser&v=/.test(since()), since()) }
  { mark = c0(); await scrollTo('mobauto0'); click(rect('mobauto0')); await set(/k=apn&v=(&|$)/m);
    ok('M5. Automatic again: k=apn&v= (empty)', /POST mobile\/settings\?id=0&k=apn&v=( |$)/m.test(since()), since()) }
  { mark = c0(); await scrollTo('mobpin1'); click(rect('mobpin1')); xdo('type 123'); click(rect('mobpinb1')); await until(() => /mobmsg A PIN is 4 to 8 digits\./.test(acts()), 3000);
    const short = /mobmsg A PIN is 4 to 8 digits\./.test(acts()) && !/mobile\/pin/.test(since());
    click(rect('mobpin1')); xdo('key ctrl+a'); xdo('type 1234'); click(rect('mobpinb1')); await until(() => rect('dialog'), 3000); pw(); await set(/POST mobile\/pin\?id=1/); await wait(500);
    let b = {}; try { b = JSON.parse(fs.readFileSync(path.join(D, 'mobpin'), 'utf8')) } catch (e) {}
    ok('M6. The SIM\'s PIN: 123 refused ("A PIN is 4 to 8 digits."), 1234 with the administrator\'s name and password: mobile/pin?id=1 {n, p, pin}', short && /POST mobile\/pin\?id=1/.test(since()) && b.n == 'Ann' && b.p == PW && b.pin == '1234', [short, since(), Object.keys(b)]) }
  { mark = c0(); await scrollTo('mobcb0'); click(rect('mobcb0')); await set(/POST mobile\/connect\?id=0&on=0/);
    ok('M7. Disconnect: mobile/connect?id=0&on=0', /POST mobile\/connect\?id=0&on=0/.test(since()), since()) }
  natStop(); try { fs.unlinkSync(path.join(D, 'mobpin')) } catch (e) {} try { fs.unlinkSync(path.join(D, 'mobile')) } catch (e) {}
}
// ---- Network Settings (settings25.js, wifi26.js, settings31.js, mobile58.js, hotspot59.js, vpn62.js; the stand-in keeps each body in DIR/body-NAME)
async function checkNet() {
  ST.state(D, MODES.light, MORE); const B = n => { try { return fs.readFileSync(path.join(D, 'body-' + n), 'utf8') } catch (e) { return null } };
  for (const f of fs.readdirSync(D)) if (/^body-|^wifijob$/.test(f)) fs.unlinkSync(path.join(D, f));
  const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark); const acts = () => lines('act').join('\n'); const dbg = () => lines('act').slice(-12);
  const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data;
  const pw = () => { const d = rect('dialog'); if (d) xdo(`mousemove ${d[0] + 5} ${d[1] + 5}`); xdo(`type --delay 30 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return') };
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 90; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 500) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 500 ? 5 : 4}`); await wait(200) } await wait(300) };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  let FOC = []; const typeIn = async (n, t) => { await scrollTo(n); click(rect(n)); await wait(300); FOC.push(n + ':' + line('focus') + ':' + JSON.stringify(rect(n))); xdo('key ctrl+a'); xdo(`type --delay 20 '${t}'`); await wait(200) };
  natStart('net'); await until(() => rect('body') && line('page') == 'net', 20000); await wait(2000);
  { mark = c0(); await scrollTo('wfc1'); click(rect('wfc1')); await until(() => B('wifi_connect') != null, 4000); await until(() => /POST \/api\/job|GET job/.test(since()) && !/wifijob/.test(''), 3000); await wait(1500);
    ok('N1. Cafe Guest (open, saved): Connect: wifi/connect "Cafe Guest\\n\\nsaved", then rudolfd\'s job followed', B('wifi_connect') == 'Cafe Guest\n\nsaved' && /GET job/.test(since()), [B('wifi_connect'), since().slice(-300)]) }
  { mark = c0(); await scrollTo('wfc2'); click(rect('wfc2')); await until(() => rect('wfp'), 3000); click(rect('wfp')); xdo('type abc'); FOC.push('wfgo:' + JSON.stringify(rect('wfgo')) + JSON.stringify(rect('wfp'))); click(rect('wfgo')); await until(() => /wfe A Wi-Fi password has 8 to 63 characters\./.test(acts()), 3000);
    const short = /wfe A Wi-Fi password has 8 to 63 characters\./.test(acts()); click(rect('wfp')); xdo('key ctrl+a'); xdo('type longpassword1'); xdo('key Return'); await until(() => B('wifi_connect') && B('wifi_connect').startsWith('Neighbour'), 4000); await wait(1500);
    ok('N2. Neighbour 5G (WPA2/WPA3, not saved): its password asked; "abc" refused (8 to 63 characters); then wifi/connect "Neighbour 5G\\nlongpassword1\\npsk"', short && B('wifi_connect') == 'Neighbour 5G\nlongpassword1\npsk', [[short, B('wifi_connect')], FOC]) }
  { await scrollTo('wfmt0'); click(rect('wfmt0')); await until(() => (LS().bd95metered || '').includes('Home'), 3000);
    ok('N3. Saved network Home: Metered: bd95metered ["Home"], as appSetMetered keeps it', LS().bd95metered == '["Home"]', [LS().bd95metered, dbg()]) }
  { await scrollTo('wff1'); click(rect('wff1')); await wait(400); click(rect('wff1')); await until(() => B('wifi_forget') != null, 3000);
    ok('N4. Cafe Guest: Forget, tapped twice ("Tap again to forget"): wifi/forget "Cafe Guest"', B('wifi_forget') == 'Cafe Guest' && /forget sure Cafe Guest/.test(acts()), [[B('wifi_forget')], dbg()]) }
  { mark = c0(); await typeIn('nad', '192.168.1.50/24'); await typeIn('ngw', '192.168.1.1'); await typeIn('ndn', '1.1.1.1'); await scrollTo('nst'); click(rect('nst')); await until(() => /net\/static/.test(since()), 3000);
    ok('N5. Manual address 192.168.1.50/24, gateway, DNS, Apply: net/static?if=wlan0&addr=192.168.1.50%2F24&gw=192.168.1.1&dns=1.1.1.1', /POST net\/static\?if=wlan0&addr=192\.168\.1\.50%2F24&gw=192\.168\.1\.1&dns=1\.1\.1\.1/.test(since()), [since(), dbg()]) }
  { mark = c0(); await typeIn('npx', 'proxy.example:3128'); click(rect('npa')); await until(() => /POST proxy/.test(since()), 3000);
    ok('N6. Proxy proxy.example:3128, Save proxy: proxy?server=proxy.example%3A3128', /POST proxy\?server=proxy\.example%3A3128/.test(since()), [since(), FOC, rect('body')]) }
  { await scrollTo('prov'); await pick('prov', 1, 3); await scrollTo('n'); await pick('n', 2, 3); click(rect('apply')); await until(() => rect('dialog'), 3000); xdo('key Return'); await until(() => /"prov":"ddg"/.test(LS().bd95net || ''), 3000);
    const nc = JSON.parse(LS().bd95net || '{}'), log = (JSON.parse(LS().bd95seclog || '{}').sys || []).map(e => e.m);
    ok('N7. Web search DuckDuckGo, 20 results, Apply (the footer): bd95net.search {prov ddg, n 20}, the rest as it was; "Ann changed network settings" in the security log', nc.search && nc.search.prov == 'ddg' && nc.search.n === 20 && nc.dl && nc.dl.max === 4096 && Array.isArray(nc.conns) && log.includes('Ann changed network settings'), [[nc, log.slice(-2)], dbg()]) }
  { mark = c0(); await scrollTo('mtrsel'); await pick('mtrsel', 1, 3); await until(() => /net\/metered\?/.test(since()), 3000);
    ok('N8. This network: Metered: net/metered?if=wlan0&v=on', /POST net\/metered\?if=wlan0&v=on/.test(since()), [since(), dbg()]) }
  { mark = c0(); await scrollTo('hst'); click(rect('hst')); await until(() => rect('dialog'), 3000); pw(); await until(() => B('net_hotspot') != null, 4000);
    ok('N9. Share this connection, Turn on, with the administrator\'s permission: net/hotspot "Rudolf-Home\\n\\n2.4" (the saved password kept)', B('net_hotspot') == 'Rudolf-Home\n\n2.4', B('net_hotspot')) }
  { mark = c0(); await scrollTo('vpnb0'); click(rect('vpnb0')); await until(() => /vpn\/on/.test(since()), 3000);
    await scrollTo('vpnk0'); const k = rect('vpnk0'); xdo(`mousemove ${k[0] + 10} ${k[1] + 9} click 1`); await until(() => rect('dialog'), 3000); pw(); await until(() => B('vpn_set') != null, 4000); let b = {}; try { b = JSON.parse(B('vpn_set')) || {} } catch (e) {}
    ok('N10. VPN Home router: Connect (anyone may): vpn/on?id=v1; its kill switch with the administrator\'s name and password: vpn/set {n, p, id v1, kill true}', /POST vpn\/on\?id=v1/.test(since()) && b.n == 'Ann' && b.p == PW && b.id == 'v1' && b.kill === true, [since(), Object.keys(b), JSON.stringify(rect('vpnk0')), dbg()]) }
  natStop(); for (const f of fs.readdirSync(D)) if (/^body-|^wifijob$/.test(f)) fs.unlinkSync(path.join(D, f));
}
// ---- Oracle (signin26.js signinPanel, settings31.js, orasleep63.js)
/* (1.6.3 Part 3, PR 6's known difference closed: the network page's requests off the window's thread. rudolfd's answers held 6 s by the
   stand-in (DIR/slownet), as a Wi-Fi scan takes 2-15 s on real hardware: the window shows the page and answers the keyboard meanwhile) */
async function checkNetAsync() {
  ST.state(D, MODES.light, MORE); const SL = path.join(D, 'slownet'); fs.writeFileSync(SL, '6');
  try {
    const t0 = Date.now(); natStart('net'); const up = await until(() => rect('body') && line('page') == 'net', 20000); const shown = Date.now() - t0;
    ok(`NA1. the network page is drawn while rudolfd's answers take 6 s (in ${shown} ms)`, up && shown < 4000 && !rect('wfc1'), shown);
    click(rect('search')); xdo("type --delay 15 'wifi'"); const t1 = Date.now(); const typed = await until(() => line('q') == 'wifi', 3000); const took = Date.now() - t1;
    ok(`NA2. the window answers the keyboard meanwhile (Search in Settings had "wifi" in ${took} ms, the scan not yet answered)`, typed && took < 2500 && !rect('wfc1'), [took, !!rect('wfc1')]);
    xdo('key ctrl+a BackSpace Escape'); await wait(300);
    const came = await until(() => rect('wfc1') && /POST \/api\/wifi\/scan 200/.test(lines('act').join('\n') + nst()), 20000);
    ok('NA3. the Wi-Fi networks drawn once the scan answers, the page still Network', came && line('page') == 'net', lines('act').slice(-6));
  } finally { try { fs.unlinkSync(SL) } catch (e) {} natStop(); await wait(300) }
}
/* (1.6.3 Part 3, PR 6's known differences closed: Why does the Wi-Fi drop? handed to Blitzen with its question; Add a VPN… in one dialog, as the page's vpnAdd: the file (or its text pasted), its name, an
   OpenVPN file's login shown when the file asks for it, what is wrong said in the dialog; then the administrator's name and password) */
async function checkVpnAdd() {
  ST.state(D, MODES.light, MORE); const B = n => { try { return fs.readFileSync(path.join(D, 'body-' + n), 'utf8') } catch (e) { return null } };
  for (const f of fs.readdirSync(D)) if (/^body-/.test(f)) fs.unlinkSync(path.join(D, f));
  const acts = () => lines('act').join('\n'), F = path.join(D, 'Work office.ovpn');
  fs.writeFileSync(F, 'client\ndev tun\nremote vpn.example.org 1194\nauth-user-pass\n');
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 90; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 500) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 500 ? 5 : 4}`); await wait(200) } await wait(300) };
  natStart('net', {RUDOLF_SET_PICK: F}); await until(() => rect('body') && line('page') == 'net', 20000); await wait(2000);
  try {
    await scrollTo('wfwhy'); click(rect('wfwhy')); const why = await until(() => /storgo wfwhy/.test(acts()), 3000);
    ok('NW1. Why does the Wi-Fi drop?: Blitzen asked the question with the Wi-Fi\'s lines, as the page asks it (storgo wfwhy: bzWhy in a page of one action)', why && !/open blitzen/.test(acts()), lines('act').slice(-2));
    await scrollTo('vpna'); click(rect('vpna')); const dlg = await until(() => /ask vpn dialog/.test(acts()) && rect('vpnf'), 4000); await wait(400);
    ok('NV1. Add a VPN…: one dialog with the file, the name and the pasted text\'s place (nothing asked of the file chooser or of small dialogs first)', dlg && rect('vpnn') && rect('vpnpd') && !/ask text/.test(acts()), lines('act').slice(-3));
    click(rect('vpny')); const e1 = await until(() => /vpn say Choose the VPN's file, or paste its text\./.test(acts()), 3000);
    ok('NV2. Add with nothing chosen: "Choose the VPN\'s file, or paste its text." said in the dialog, which stays', e1 && rect('vpnf'), lines('act').slice(-2));
    click(rect('vpnf')); const lg = await until(() => /vpn login 1/.test(acts()) && rect('vpnu'), 3000); await wait(300);
    ok('NV3. The file chosen: its name in Name (Work office), and an OpenVPN file\'s Username and Password shown as it asks for them', lg && /vpn file .*Work office\.ovpn/.test(acts()), lines('act').slice(-3));
    click(rect('vpny')); const e2 = await until(() => /vpn say This VPN signs in with a username and password: type them\./.test(acts()), 3000);
    click(rect('vpnu')); xdo("type --delay 20 'ann.w'"); click(rect('vpnpw')); xdo("type --delay 20 'secret-pw-1'"); await wait(200); click(rect('vpny'));
    const el = await until(() => /ask vpn add Work office/.test(acts()) && rect('dialog'), 4000);
    ok('NV4. ...Add without the login says so; with it, the dialog closes and the administrator\'s prompt asks (Add the VPN Work office)', e2 && el && /vpn dialog closed/.test(acts()), lines('act').slice(-3));
    const d = rect('dialog'); if (d) xdo(`mousemove ${d[0] + 5} ${d[1] + 5}`); xdo(`type --delay 30 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return');
    await until(() => B('vpn_add') != null, 4000); let b = {}; try { b = JSON.parse(B('vpn_add')) } catch (e) {}
    ok('NV5. ...vpn/add {n, p, name "Work office", conf the file, type openvpn, user, pass}', b.n == 'Ann' && b.p == PW && b.name == 'Work office' && b.type == 'openvpn' && /auth-user-pass/.test(b.conf || '') && b.user == 'ann.w' && b.pass == 'secret-pw-1', Object.keys(b));
  } finally { natStop(); for (const f of fs.readdirSync(D)) if (/^body-/.test(f)) fs.unlinkSync(path.join(D, f)); try { fs.unlinkSync(F) } catch (e) {} await wait(300) }
}
/* (1.6.3 Part 3, PR 6's known difference closed: Oracle's page with real tabs, as signin26.js draws it when rtOn(): its note, and the settings
   for when they are off under "Without real tabs", closed until opened. The desktop in rudolfd's shell is what the page's rtOn() is: the
   shell's status says so as "active") */
async function checkWebRt() {
  ST.state(D, MODES.light, MORE); const SH = path.join(D, 'shell'); const acts = () => lines('act').join('\n');
  fs.writeFileSync(SH, JSON.stringify({ok: true, id: 'chromium', on: true, installed: true, ready: true, active: true}));
  try {
    natStart('web'); await until(() => rect('body') && line('page') == 'web', 20000); await wait(1500);
    ok('OR1. Real tabs on: the page\'s note, the old settings under "Without real tabs", closed', rect('sirt') && !rect('sin') && /details realtabs 0/.test(acts()), [!!rect('sirt'), !!rect('sin')]);
    click(rect('sirt')); const op = await until(() => rect('sin') && /details realtabs 1/.test(acts()), 3000);
    ok('OR2. ...opened: the settings for when they are off shown under it (the add row, the built-in list)', op && rect('sibuilt'), lines('act').slice(-2));
    natStop(); fs.unlinkSync(SH); natStart('web'); await until(() => rect('body') && line('page') == 'web', 20000); await wait(1500);
    ok('OR3. Real tabs not running: the settings shown as before, no "Without real tabs"', !rect('sirt') && rect('sin'), [!!rect('sirt'), !!rect('sin')]);
  } finally { try { fs.unlinkSync(SH) } catch (e) {} natStop(); await wait(300) }
}
/* (1.6.3 Part 3, PR 8's known difference closed: Settings opened at a page while its window is open shows that page. The native shell
   writes the page's name into the window's _RUDOLF_PAGE (rudolf-native.c native_app_open) and raises it; here the test writes it as
   the shell does) */
function pageAsk(v, title) {
  const w = sh(`xdotool search --name '^${title || 'Settings'}$' | tail -1`).trim(); if (!w) return;
  cp.execFileSync('python3', ['-c', `
import ctypes, sys
X = ctypes.cdll.LoadLibrary('libX11.so.6'); X.XOpenDisplay.restype = ctypes.c_void_p; X.XInternAtom.restype = ctypes.c_ulong
d = ctypes.c_void_p(X.XOpenDisplay(None)); w = ctypes.c_ulong(int(sys.argv[1])); v = sys.argv[2].encode()
X.XChangeProperty(d, w, ctypes.c_ulong(X.XInternAtom(d, b'_RUDOLF_PAGE', 0)), ctypes.c_ulong(X.XInternAtom(d, b'UTF8_STRING', 0)), 8, 0, v, len(v)); X.XFlush(d)`, w, v], {env: env0()});
}
/* (1.6.4, the owner's functions check of 2026-12-24: "rudolf-personalize stopped (segmentation fault)") a page's drop-downs were told of every
   change of the settings after the page had gone: another page shown, then a changed look (Apply does it too), and the program ended. Here:
   each of a program's pages shown in turn, then the look changed from outside twice; then a drop-down's menu left open while its page goes,
   and the menu used. The programs live on, the changed look is taken, and a choice for a page that is gone is not made */
async function checkGone() {
  const look = async (set, z) => { ST.state(D, Object.assign({restore: false}, MODES.light, set), MORE); const j = JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))); j.gen = Date.now(); fs.writeFileSync(path.join(D, 'ls.json.t'), JSON.stringify(j)); fs.renameSync(path.join(D, 'ls.json.t'), path.join(D, 'ls.json'));
    const w0 = (rect('side-' + z) || [])[2]; await until(() => NP.exitCode !== null || NP.signalCode || (rect('side-' + z) || [])[2] != w0, 9000); await wait(700); return w0 != (rect('side-' + z) || [])[2] };
  const alive = () => NP && NP.exitCode === null && !NP.signalCode, how = () => NP.exitCode + ' ' + NP.signalCode + ' ' + NP.log.slice(-300);
  for (const [name, first, pages] of [['Personalize', 'text', ['title', 'tb', 'colors', 'bg']], ['Settings', 'sys', ['vol', 'disp']]]) {
    await look0(); natStart(first, {RUDOLF_SET_NOSOUND: '1'}); await until(() => rect('body') && line('page') == first, 20000); await wait(1200);
    for (const k of pages) { click(rect('side-' + k)); await until(() => line('page') == k || !alive(), 8000); await wait(250) }
    const last = pages[pages.length - 1], a = await look({scale: 125}, last), b = alive() && await look({scale: 100}, last);
    ok(`GN1. ${name}: pages with drop-downs shown and left, then the look changed twice: the program goes on and takes the look`, alive() && a && b && line('page') == last, how() + ` ${a} ${b} ${line('page')}`);
    natStop(); await wait(300) }
  await look0(); natStart('text', {RUDOLF_SET_NOSOUND: '1'}); await until(() => rect('body') && line('page') == 'text', 20000); await wait(1200);
  click(rect('ff')); const open = await until(() => line('menu'), 4000);
  pageAsk('bg', 'Personalize'); await until(() => line('page') == 'bg' || !alive(), 8000); await wait(400);
  const n0 = nst().split('\n').filter(x => /^act disp ff/.test(x)).length; xdo('key Down Down Return'); await wait(600);
  ok('GN2. Personalize: its page changed (asked by the shell) while a drop-down\'s menu was open: the menu goes with it, nothing is chosen, the program goes on', open && alive() && line('page') == 'bg' && nst().split('\n').filter(x => /^act disp ff/.test(x)).length == n0, how() + ' open ' + open + ' ' + line('page'));
  natStop(); await wait(300);
  await look0(); natStart('colors', {RUDOLF_SET_NOSOUND: '1'}); await until(() => rect('body') && line('page') == 'colors', 20000); await wait(1200);
  { const bd = rect('body'); for (let k = 0; k < 120; k++) { const r = rect('dtrpv'); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 520) break; xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 520 ? 5 : 4}`); await wait(150) } }
  click(rect('dtrpv')); await wait(200); click(rect('side-tb')); await until(() => line('page') == 'tb' || !alive(), 8000); await wait(2500);
  ok('GN3. Personalize: the page left while the transitions\' Preview plays: nothing more is drawn on what is gone', alive() && line('page') == 'tb' && !/CRITICAL/.test(NP.log), how());
  natStop(); await wait(300);
  async function look0() { ST.state(D, Object.assign({restore: false}, MODES.light, {scale: 100}), MORE) }
}
async function checkPageAsk() {
  ST.state(D, MODES.light, MORE); natStart('sys'); await until(() => rect('body') && line('page') == 'sys', 20000); await wait(1000);
  try {
    pageAsk('about'); const sw = await until(() => line('page') == 'about', 5000);
    ok('P8a. Settings asked for at About while its window shows System: the same window shows About (the page\'s settings(sec))', sw && NP && NP.exitCode === null, line('page'));
    pageAsk('nosuchpage'); await wait(1200); pageAsk('../x'); await wait(800);
    ok('P8b. ...a name that is not a page\'s changes nothing', line('page') == 'about' && /page ask nosuchpage/.test(nst()), line('page'));
    pageAsk('dev'); const sw2 = await until(() => line('page') == 'dev', 5000);
    ok('P8c. ...asked again (Developer): shown', sw2, line('page'));
  } finally { natStop(); await wait(300) }
}
/* (1.6.3 Part 3, PR 7's known difference closed: an App Store app uninstalled has its open windows closed, as rappRemove does; the shell
   stood in for by fakeshell.py: the windows' list "wins" (two of Tide Tables', one of Beat Box's), each "winop FRAME end" asked noted) */
async function checkRappClose() {
  ST.state(D, MODES.light, MORE); const W = path.join(D, 'fwins.json'), FL = path.join(D, 'fshell.log'); try { fs.unlinkSync(FL) } catch (e) {}
  fs.writeFileSync(W, JSON.stringify([{id: '1a00007', w: 3, app: 'rapp:tide', title: 'Tide Tables'}, {id: '1a0000c', w: 4, app: 'rapp:beats', title: 'Beat Box'}, {id: '1a00011', w: 5, app: 'rapp:tide', title: 'Tide Tables'}, {id: '1c00003', w: 0, app: 'settings', title: 'Settings'}]));
  const fsh = cp.spawn('python3', [path.join(__dirname, 'fakeshell.py'), DSP, W, FL], {stdio: 'ignore'}); const FLG = () => { try { return fs.readFileSync(FL, 'utf8') } catch (e) { return '' } };
  try {
    await until(() => /ready/.test(FLG()), 5000); natStart('apps'); await until(() => rect('body') && line('page') == 'apps' && rect('iax0'), 20000); await wait(1200);
    const bd = rect('body'); for (let i = 0; i < 60 && rect('iax0') && rect('iax0')[1] + rect('iax0')[3] > bd[1] + 520; i++) { xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click 5`); await wait(120) } await wait(400);
    click(rect('iax0')); await until(() => rect('dialog'), 4000); const d = rect('dialog'); if (d) xdo(`mousemove ${d[0] + 5} ${d[1] + 5}`); xdo(`type --delay 30 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return');
    const ended = await until(() => (FLG().match(/^winop \w+ end$/mg) || []).length >= 2, 8000); await wait(800); const L = FLG().split('\n').filter(Boolean);
    ok('AR1. Uninstall Tide Tables (the administrator\'s permission): its two open windows ended (winop FRAME end), Beat Box\'s and Settings\' left open',
      ended && L.includes('wins') && L.includes('winop 1a00007 end') && L.includes('winop 1a00011 end') && !L.some(x => /1a0000c|1c00003/.test(x)), L);
    ok('AR2. ...and it is gone from the installed apps (bd95rapps)', !('tide' in JSON.parse(JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data.bd95rapps || '{}')), lines('act').slice(-6));
  } finally { fsh.kill(); natStop(); await wait(300) }
}
/* (1.6.3 Part 3, PR 7's known difference closed: Calls to phones' "Ask each time" a link at the end of its sentence, as phonecalls59.js) */
async function checkTelLink() {
  ST.state(D, Object.assign({}, MODES.light, {telApp: 'phone'}), MORE); const tel = () => JSON.parse(JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data['bd95set:' + ST.ACCT] || '{}').telApp;
  natStart('apps'); await until(() => rect('body') && line('page') == 'apps' && rect('telask'), 20000); await wait(1200);
  try {
    const bd = rect('body'); for (let i = 0; i < 90 && rect('telask') && rect('telask')[1] + rect('telask')[3] > bd[1] + 520; i++) { xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click 5`); await wait(100) } await wait(500);
    const r = rect('telask'); xdo(`mousemove ${r[0] - 120} ${r[1] + 7} click 1`); await wait(800);
    ok('AT1. Calls to phones: a click on the sentence\'s own words ("…open with Phone screen.") changes nothing', tel() == 'phone' && r[2] > 40 && r[2] < 140, [tel(), r]);
    click(rect('telask')); await until(() => tel() === undefined, 4000);
    ok('AT2. ...a click on its link "Ask each time" forgets the choice (S.telApp deleted) and the line goes', tel() === undefined && await until(() => !rect('telask'), 3000), lines('act').slice(-4));
  } finally { natStop(); await wait(300) }
}
async function checkWeb() {
  ST.state(D, MODES.light, MORE); const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark); const acts = () => lines('act').join('\n');
  const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data, SET = () => JSON.parse(LS()['bd95set:uAnnA1b2'] || '{}');
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 60; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 480) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 480 ? 5 : 4}`); await wait(200) } await wait(300) };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  const typeIn = async (n, t) => { await scrollTo(n); click(rect(n)); await wait(200); xdo('key ctrl+a'); xdo(`type --delay 20 '${t}'`); await wait(200) };
  natStart('web'); await until(() => rect('body') && line('page') == 'web', 20000); await wait(1500);
  { mark = c0(); click(rect('sishell')); await until(() => /POST shell\?on=1/.test(since()), 3000); await wait(300);
    ok('O1. Open websites as real browser tabs (unticked, as the page shows it while the shell has not said): ticked, shell?on=1', /POST shell\?on=1/.test(since()), since()) }
  { click(rect('siask')); await until(() => SET().siAsk === false, 3000);
    ok('O2. When a page asks for a password: Ask first off, kept at once (siAsk false)', SET().siAsk === false, SET().siAsk) }
  { await typeIn('sin', 'not a site'); xdo('key Return'); await until(() => /sim bad/.test(acts()), 3000); const bad = /sim bad/.test(acts());
    await typeIn('sin', 'https://Mail.Example.co.uk/login'); xdo('key Return'); await until(() => (SET().webSites || []).length, 3000);
    ok('O3. Your sign-in sites: "not a site" refused; https://Mail.Example.co.uk/login added as example.co.uk (siDomain)', bad && JSON.stringify(SET().webSites) == '["example.co.uk"]', [bad, SET().webSites]) }
  { await until(() => rect('sirm0') && rect('sirm0')[2] > 1, 3000); await wait(300); click(rect('sirm0'));   /* (laid out: a row just added is 1x1 until the page is laid out again) */ await until(() => (SET().webSites || ['x']).length == 0, 3000);
    ok('O4. ...its Remove: webSites []', JSON.stringify(SET().webSites) == '[]', SET().webSites) }
  { mark = c0(); await scrollTo('oprov'); await pick('oprov', 2, 3); await typeIn('ourl', 'http://search.example/?q={q}'); await scrollTo('apply'); click(rect('apply')); await until(() => rect('dialog'), 3000); xdo('key Return');
    await until(() => /nsm The custom search address/.test(acts()), 3000); const bad = /nsm The custom search address must start with https:\/\/ and contain \{q\}\./.test(acts());
    await typeIn('ourl', 'https://search.example/?q={q}'); click(rect('apply')); await until(() => rect('dialog'), 3000); xdo('key Return'); await until(() => /"prov":"custom"/.test(LS().bd95net || ''), 3000);
    const nc = JSON.parse(LS().bd95net || '{}');
    ok('O5. Web search: Custom with http:// refused at Apply; https://search.example/?q={q} applied: bd95net.search {prov custom, url}', bad && nc.search && nc.search.prov == 'custom' && nc.search.url == 'https://search.example/?q={q}', [bad, nc.search]) }
  { await scrollTo('ofreesel'); await pick('ofreesel', 2, 5); await until(() => SET().oraFree === 60, 3000); const log = (JSON.parse(LS().bd95seclog || '{}').sys || []).map(e => e.m);
    ok('O6. Memory: Free tabs after 1 hour, kept at once (oraFree 60), "Ann set Oracle to free tabs not looked at for 1 hour" in the security log', SET().oraFree === 60 && log.includes('Ann set Oracle to free tabs not looked at for 1 hour'), [SET().oraFree, log.slice(-2)]) }
  natStop();
}
// ---- Oracle › Fingerprinting (1.6.4 Part 17, item 6: orafpui64.js oraFpPanel; S.ofp kept at once as oraFpSave keeps it)
async function checkFp() {
  ST.state(D, Object.assign({}, MODES.light, {ofp: {m: 'std', off: ['example.com', 'maps.example.co.uk', 'bad name']}}), MORE); const acts = () => lines('act').join('\n');
  const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data, SET = () => JSON.parse(LS()['bd95set:uAnnA1b2'] || '{}');
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 60; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 480) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 480 ? 5 : 4}`); await wait(200) } await wait(300) };
  natStart('web'); await until(() => rect('body') && line('page') == 'web', 20000); await wait(1500);
  ok('P1. Fingerprinting: Standard, Strict and Off (Standard chosen); the sites set to Off listed with Remove, each named as oraFpSiteOf names it (maps.example.co.uk: example.co.uk; a name that is not a site left out)', rect('ofpm-std') && rect('ofpm-strict') && rect('ofpm-off') && rect('ofprm0') && rect('ofprm1') && !rect('ofprm2'), [rect('ofpm-std'), rect('ofprm1'), rect('ofprm2')]);
  { await scrollTo('ofpm-strict'); click(rect('ofpm-strict')); await until(() => (SET().ofp || {}).m == 'strict' && /ask setsaved/.test(acts()), 3000); const log = (JSON.parse(LS().bd95seclog || '{}').sys || []).map(e => e.m);
    ok('P2. Strict: kept at once (ofp {m: strict}, its sites kept), the native shell told (setsaved), "Ann set Oracle\'s fingerprinting protection to Strict" in the security log',
      JSON.stringify(SET().ofp) == '{"m":"strict","off":["example.com","example.co.uk"]}' && /ask setsaved/.test(acts()) && log.includes("Ann set Oracle's fingerprinting protection to Strict"), [SET().ofp, log.slice(-1)]) }
  { await until(() => rect('ofprm0') && rect('ofprm0')[2] > 1, 3000); await scrollTo('ofprm0'); click(rect('ofprm0')); await until(() => (SET().ofp || {off: []}).off.length == 1, 3000);
    ok('P3. Remove (example.com): ofp {m: strict, off: [example.co.uk]}', JSON.stringify(SET().ofp) == '{"m":"strict","off":["example.co.uk"]}', SET().ofp) }
  { await scrollTo('ofpm-off'); click(rect('ofpm-off')); await until(() => (SET().ofp || {}).m == 'off', 3000); await scrollTo('ofpm-std'); click(rect('ofpm-std')); await until(() => (SET().ofp || {}).m == 'std', 3000);
    ok('P4. Off, then Standard (the default): each kept at once', (SET().ofp || {}).m == 'std', SET().ofp) }
  natStop();
}
// ---- Oracle › Video (1.6.4 Part 21, item 12: oravideo164.js oraAv1Panel; S.oav1 kept at once as oraAv1Save keeps it)
async function checkAv1() {
  ST.state(D, Object.assign({}, MODES.light, {oav1: false}), MORE); const acts = () => lines('act').join('\n');
  const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data, SET = () => JSON.parse(LS()['bd95set:uAnnA1b2'] || '{}');
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 60; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 480) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 480 ? 5 : 4}`); await wait(200) } await wait(300) };
  natStart('web'); await until(() => rect('body') && line('page') == 'web', 20000); await wait(1500);
  ok('V1. Video: Prefer video formats the graphics card can play, off by default', rect('oav1') && SET().oav1 === false, [rect('oav1'), SET().oav1]);
  { const log0 = (JSON.parse(LS().bd95seclog || '{}').sys || []).length; await scrollTo('oav1'); click(rect('oav1')); await until(() => SET().oav1 === true, 3000);
    await until(() => /ask setsaved/.test(acts()), 3000); const log = (JSON.parse(LS().bd95seclog || '{}').sys || []).slice(log0).map(e => e.m);
    ok('V2. On: kept at once (oav1 true), the native shell told (setsaved), "Ann turned on preferring video formats the graphics card can play" in the security log',
      SET().oav1 === true && /ask setsaved/.test(acts()) && log.includes('Ann turned on preferring video formats the graphics card can play'), [SET().oav1, log.slice(-1), acts().slice(-300)]) }
  { const log0 = (JSON.parse(LS().bd95seclog || '{}').sys || []).length; await scrollTo('oav1'); click(rect('oav1')); await until(() => SET().oav1 === false, 3000);
    const log = (JSON.parse(LS().bd95seclog || '{}').sys || []).slice(log0).map(e => e.m);
    ok('V3. Off again: kept at once (oav1 false), "Ann turned off preferring video formats the graphics card can play" in the security log', SET().oav1 === false && log.includes('Ann turned off preferring video formats the graphics card can play'), [SET().oav1, log.slice(-1)]) }
  natStop();
}
// ---- Notifications (settings25.js notifPanel)
async function checkNotif() {
  ST.state(D, MODES.light, MORE); const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data, SET = () => JSON.parse(LS()['bd95set:uAnnA1b2'] || '{}');
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  natStart('notif'); await until(() => rect('body') && line('page') == 'notif', 20000); await wait(1200);
  click(rect('ndn')); click(rect('nsd')); await until(() => SET().dnd === true && SET().nsnd === false, 3000); await pick('ntm', 3, 4); await until(() => SET().ntime === 12, 3000);
  ok('T1. Do not disturb on, Sounds off, pop-ups for 12 seconds: kept at once (dnd true, nsnd false, ntime 12), as persistS keeps them', SET().dnd === true && SET().nsnd === false && SET().ntime === 12, [SET().dnd, SET().nsnd, SET().ntime]);
  { click(rect('nt')); await until(() => /notify This is a test \| Notifications look like this\./.test(lines('act').join('\n')), 3000);
    ok('T2. Send a test notification: "This is a test", "Notifications look like this." (the desktop\'s notifications, as every native app\'s)', /notify This is a test \| Notifications look like this\./.test(lines('act').join('\n')), lines('act').slice(-3)) }
  { click(rect('nc')); await until(() => LS()['bd95notif:uAnnA1b2'] == '[]', 3000);
    ok('T3. Clear history: bd95notif:ACCT [] (svj)', LS()['bd95notif:uAnnA1b2'] == '[]', LS()['bd95notif:uAnnA1b2']) }
  natStop();
}
// ---- Devices (devices26.js devPanel, printq61.js, scan62.js)
async function checkDevs() {
  ST.state(D, MODES.light, MORE); const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark); const acts = () => lines('act').join('\n');
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 40; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 520) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 520 ? 5 : 4}`); await wait(200) } await wait(300) };
  natStart('devs'); await until(() => rect('body') && line('page') == 'devs', 20000); await wait(1500);
  { mark = c0(); click(rect('dveject0')); await until(() => /POST eject/.test(since()), 3000);
    ok('Dv1. The USB stick\'s ⏏ Eject: eject?dev=sdb (its disk, devDisk)', /POST eject\?dev=sdb(\s|$)/m.test(since()), since()) }
  { click(rect('dvopen0')); await until(() => /open explorer-drive sdb1/.test(acts()), 3000);
    ok('Dv2. Open: the drive opened in File Explorer (the shell asked: open explorer-drive sdb1)', /open explorer-drive sdb1/.test(acts()), lines('act').slice(-3)) }
  { mark = c0(); await scrollTo('pqx0'); click(rect('pqx0')); await until(() => /POST print\/cancel/.test(since()), 3000);
    ok('Dv3. The print queue: Letter.pdf\'s Cancel: print/cancel?id=12', /POST print\/cancel\?id=12/.test(since()), since()) }
  { await scrollTo('dvscan'); click(rect('dvscan')); await until(() => /open scan/.test(acts()), 3000);
    ok('Dv4. 📠 Open Scan: the Scan app asked of the shell', /open scan/.test(acts()), lines('act').slice(-3)) }
  { const bd = rect('body'); xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300}`); for (let i = 0; i < 30; i++) xdo('click 4'); await wait(500); await scrollTo('dvmouse1'); click(rect('dvmouse1')); await until(() => /act open personalize ptr/.test(nst()), 3000);
    ok('Dv5. The touchpad\'s Settings: Personalize asked for at Pointer and touch (open personalize ptr; 1.6.4 Part 22), Settings left at Devices', /act open personalize ptr/.test(nst()) && line('page') == 'devs', [line('page'), lines('act').slice(-2)]) }
  // (1.6.4 Part 13, item 3) Start-up and Recovery, from GET fw/guard; the stand-in's answer is D/fwguard (same_rd.py)
  const fw = o => fs.writeFileSync(path.join(D, 'fwguard'), JSON.stringify(Object.assign({ok: true, uefi: true, secureboot: 'on', mok: true,
    firmware: {vendor: 'ASUS', version: '311', date: '01/01/2026', esrt: ''}, recovery: 'official',
    guard: {ok: true, safe: true, lists: {}, files: [{name: 'shim.efi', revoked: false}, {name: 'recovery.efi', revoked: false}]}, update: null}, o || {})));
  const fwCase = async (name, o, want, extra) => { natStop(); fw(o); natStart('devs', extra); await until(() => rect('body') && line('page') == 'devs', 20000); await wait(1800);
    const acts = lines('act').join('\n'); ok(name, want.every(w => acts.includes(w)), acts.split('\n').filter(x => /fwguard|fw\/guard/.test(x)).slice(-6)) };
  { mark = c0(); await fwCase('Dv6. Start-up and Recovery: its lines (Secure Boot on, the key enrolled, Recovery official, the files not revoked)',
      {}, ['fwguard sb=on mok=enrolled recovery=official update=0', 'fwguard files=not revoked']);
    ok('...asked of rudolfd: GET fw/guard', since().includes('GET fw/guard'), since()) }
  await fwCase('Dv7. Secure Boot off: said, as rudolfd says it', {secureboot: 'off'}, ['fwguard sb=off']);
  await fwCase('...and in Setup Mode', {secureboot: 'setup'}, ['fwguard sb=setup']);
  await fwCase('Dv8. Rudolf OS\'s key gone: said (mok gone)', {mok: false}, ['fwguard sb=on mok=gone recovery=official update=0']);
  await fwCase('Dv9. A start-up file the firmware\'s lists revoke: which one, and why', {guard: {ok: true, safe: false, lists: {}, files: [{name: 'shim.efi', revoked: true, why: ['its Authenticode SHA-256 is in the dbx']}]}},
    ['fwguard files=revoked', 'fwguard revoked shim.efi its Authenticode SHA-256 is in the dbx']);
  await fwCase('Dv10. A list that cannot be read: "cannot tell", never safe', {guard: {ok: true, safe: false, lists: {}, files: [{name: 'shim.efi', revoked: false}]}}, ['fwguard files=cannot tell']);
  await fwCase('Dv11. The first start after a firmware update: the lines it found and did', {update: {at: 1765350000, from: 'ASUS 311 (01/01/2026)', to: 'ASUS 320 (02/02/2026)', lines: ['Put Rudolf OS\'s entry back in the firmware\'s boot order.']}},
    ['fwguard sb=on mok=enrolled recovery=official update=1']);
  { const f = path.join(D, 'DBXUpdate.bin'); fs.writeFileSync(f, Buffer.alloc(6000, 3));
    fs.writeFileSync(path.join(D, 'fwcheck'), JSON.stringify({ok: true, kind: 'dbx', allowed: true, why: 'Rudolf OS, its boot menu and Recovery would still start after this update: nothing they start through is in it.', guard: null}));
    await fwCase('Dv12. Check an update file…: rudolfd\'s why said (allowed)', {}, ['fwguard sb=on'], {RUDOLF_SET_PICK: f});
    await scrollTo('fwgc'); click(rect('fwgc')); await until(() => /fwguard check kind/.test(lines('act').join('\n')), 6000);
    const acts = lines('act').join('\n');
    ok('...the request, its kind and its body', /POST \/api\/fw\/guard\/check dbx 200/.test(acts) && fs.readFileSync(path.join(D, 'fwcheck-kind'), 'utf8') == 'dbx' && fs.statSync(path.join(D, 'fwcheck-body')).size == 6000, acts.split('\n').filter(x => /fwguard|fw\/guard/.test(x)).slice(-6));
    ok('...and what the page shows: "Allowed: <why>"', /fwguard check kind=dbx allowed=1/.test(acts), acts.split('\n').filter(x => /fwguard/.test(x)).slice(-4)) }
  natStop();
}
// ---- the memory at idle with a page open (System: Display is not native yet), against the web one's
const rss = pid => { const t = fs.readFileSync(`/proc/${pid}/status`, 'utf8'); const g = k => +((t.match(new RegExp('^' + k + ':\\s+(\\d+)', 'm')) || [])[1] || 0) / 1024; let pss = null;
  try { pss = +((fs.readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8').match(/^Pss:\s+(\d+)/m) || [])[1]) / 1024 } catch (e) {} return {anon: g('RssAnon'), pss} };
async function memory() {
  ST.state(D, MODES.light, MORE);
  natStart('sys'); await until(() => rect('body') && line('page') == 'sys', 20000); await wait(12000); const n = rss(NP.pid); natStop();
  natStart('disp'); await until(() => rect('body') && line('page') == 'disp', 20000); await wait(12000); const nd = rss(NP.pid); natStop();
  const br = await chromium.launch({args: ['--font-render-hinting=none']}); const ctx = await br.newContext({viewport: {width: 860, height: 640}}); const p = await ctx.newPage();
  await p.goto(BASE + '/#app=settings&page=sys'); await wait(25000);
  const pids = cp.execSync(`pgrep -f -- '--type=renderer' || true`).toString().trim().split('\n').filter(Boolean).map(Number);
  let w = null; for (const id of pids) { try { const m = rss(id); if (!w || m.anon > w.anon) w = Object.assign(m, {pid: id}) } catch (e) {} }
  await br.close();
  const f = x => x == null ? 'n/a' : x.toFixed(1); const res = `native ${f(n.anon)} MB RssAnon, ${f(n.pss)} MB PSS (with Display open: ${f(nd.anon)} MB RssAnon, ${f(nd.pss)} MB PSS); web (Chromium's renderer, #app=settings, System) ${w ? f(w.anon) : 'n/a'} MB RssAnon, ${w ? f(w.pss) : 'n/a'} MB PSS`;
  fs.writeFileSync(path.join(OUT, 'memory.txt'), res + '\n'); console.log('memory: ' + res);
  ok('24. the memory at idle with System open: the native one under the web one\'s', w && n.anon < w.anon, res);
}
// (1.6.3 Part 3, PR 7) Apps: what each part saves or asks, as the page does
async function checkApps() {
  ST.state(D, MODES.light, MORE); const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark); const acts = () => lines('act').join('\n');
  const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data, J = k => { try { return JSON.parse(LS()[k]) } catch (e) { return undefined } };
  const body = n => { try { return fs.readFileSync(path.join(D, 'body-' + n), 'utf8') } catch (e) { return null } };
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 60; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 520) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 520 ? 5 : 4}`); await wait(150) } await wait(400) };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  natStart('apps'); await until(() => rect('body') && line('page') == 'apps', 20000); await wait(1500);
  { await pick('da_png', 1, 4); await until(() => (J('bd95defapps:uAnnA1b2') || {}).PNG == 'paint', 3000); const d = J('bd95defapps:uAnnA1b2') || {};
    ok('Ap1. .png › Paint: bd95defapps:ACCT PNG "paint", the others kept (MD, DOC)', d.PNG == 'paint' && d.MD == 'code' && d.DOC == 'lx:deb-libreoffice-writer', d) }
  { await scrollTo('lk_zoommtg'); await pick('lk_zoommtg', 1, 2); await until(() => (J('bd95links:uAnnA1b2') || {}).zoommtg == 'none', 3000);
    ok('Ap2. Links › zoommtg: Don’t open them: bd95links:ACCT zoommtg "none"', (J('bd95links:uAnnA1b2') || {}).zoommtg == 'none', J('bd95links:uAnnA1b2')) }
  { await scrollTo('dau'); click(rect('dau')); await until(() => J('bd95debauto') === false, 3000);
    ok('Ap3. Install Debian\'s updates automatically, off: bd95debauto false', J('bd95debauto') === false, J('bd95debauto')) }
  { mark = c0(); await scrollTo('dck'); click(rect('dck')); await until(() => /POST debian\/check/.test(since()), 3000); await wait(800);
    ok('Ap4. Check: debian/check asked (its lines shown under it)', /POST debian\/check/.test(since()), since()) }
  { await scrollTo('wo62'); click(rect('wo62')); await until(() => /open do-wineold/.test(acts()), 3000);
    ok('Ap5. Wine\'s Bring them in…: the page\'s own dialog asked of the shell (open do-wineold)', /open do-wineold/.test(acts()), lines('act').slice(-3)) }
  { mark = c0(); await scrollTo('bun'); click(rect('bun')); await until(() => /POST ai\/unload/.test(since()), 3000);
    ok('Ap6. Blitzen\'s Unload now: ai/unload', /POST ai\/unload/.test(since()), since()) }
  // (Part 15) the Start menu's developer tools switch and Blitzen's developer settings moved to the Developer page: Ap7 and Ap9 are checked there, then Apps opens again
  { natStop(); natStart('dev'); await until(() => rect('body') && line('page') == 'dev', 20000); await wait(1500);
    await scrollTo('dvt'); click(rect('dvt')); await until(() => J('bd95devtools') === true, 3000);
    ok('Ap7. Developer › Show developer tools in the Start menu: bd95devtools true', J('bd95devtools') === true, J('bd95devtools'));
    { await scrollTo('bdt'); click(rect('bdt')); xdo('type --delay 20 test-not-a-token'); await wait(300); await scrollTo('bdsave'); mark = c0(); click(rect('bdsave'));
    await until(() => /POST ai\/dev\/token/.test(since()), 3000); await wait(500);
      ok('Ap9. Blitzen › Developer Save: ai/dev/settings?repo=ann%2FRudolfOS&base=main&devlink=, the token typed to ai/dev/token?key=github, then "Saved."', /POST ai\/dev\/settings\?repo=ann%2FRudolfOS&base=main&devlink=(\s|$)/m.test(since()) && body('ai_dev_token') == 'test-not-a-token' && /msg Saved\./.test(acts()), since()) }
    natStop(); natStart('apps'); await until(() => rect('body') && line('page') == 'apps', 20000); await wait(1500) }
  { await scrollTo('bkx0'); click(rect('bkx0')); await until(() => body('ai_know_notes') != null, 3000);
    ok('Ap8. A note\'s ✕: ai/know/notes?set=1 with the other note alone', body('ai_know_notes') == 'My printer is the one in the study.\n', body('ai_know_notes')) }
  { await scrollTo('ph0'); click(rect('ph0')); await until(() => /browser https:\/\/voice\.google\.com\//.test(acts()), 3000);
    ok('Ap10. Google Voice\'s Open in Oracle: the shell asked (browser https://voice.google.com/)', /browser https:\/\/voice\.google\.com\//.test(acts()), lines('act').slice(-3)) }
  // (1.6.4 Part 9, item 6) Windows programs' folders: Notepad++ (a launcher Wine made) and the folder given to it; Remove and the switch here,
  // Add a folder… the page's own chooser and question in a page of one action
  { const NP = 'u-77696e652f50726f6772616d732f4e6f74657061642b2b2f4e6f74657061642b2b'; try { fs.unlinkSync(path.join(D, 'body-debian_winefolder')) } catch (e) {}
    mark = c0(); await scrollTo('wfr0_0'); click(rect('wfr0_0')); await until(() => body('debian_winefolder') != null, 3000);
    ok('Ap11. Windows programs\' folders, Remove: debian/winefolder?do=remove with the program\'s id and the folder as Linux names it; the list read again',
      body('debian_winefolder') == `do=remove&id=${NP}&path=%2Fhome%2Frudolf%2FDocuments%2FNotepad%2B%2B%20notes` && /POST debian\/winefolders/.test(since()), [body('debian_winefolder'), since()]);
    const a0 = lines('act').length; await scrollTo('wfa0'); click(rect('wfa0')); await until(() => /storgo wfadd/.test(acts()), 3000);
    ok('Ap12. Add a folder…: the page\'s chooser and question opened (storgo wfadd ID), nothing posted here', lines('act').slice(a0).some(x => x.includes('storgo wfadd ' + NP)) && !/do=add/.test(since()), [lines('act').slice(a0), since()]);
    fs.unlinkSync(path.join(D, 'body-debian_winefolder')); await scrollTo('wfon'); click(rect('wfon')); await until(() => body('debian_winefolder') != null, 3000);
    ok('Ap13. Keep each Windows program to its own folders, unticked: debian/winefolder?do=off', body('debian_winefolder') == 'do=off', body('debian_winefolder')) }
  natStop();
}
// (1.6.3 Part 3, PR 7b) Storage and backup: what each part asks of the shell or rudolfd, or saves, as the page does
async function checkStor() {
  ST.state(D, MODES.light, MORE); const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark); const acts = () => lines('act').join('\n');
  const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data;
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 60; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 520) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 520 ? 5 : 4}`); await wait(150) } await wait(400) };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  natStart('stor'); await until(() => rect('body') && line('page') == 'stor', 20000); await wait(1500);
  ok('S0. Opened: the page\'s own figures asked again of the hidden page (stor measure)', /stor measure/.test(acts()), lines('act').slice(0, 3));
  { click(rect('et')); await until(() => /stor emptytrash/.test(acts()), 3000);
    ok('S1. Empty the Trash: done by the hidden page (stor emptytrash)', /stor emptytrash/.test(acts()), lines('act').slice(-2)) }
  { click(rect('ex')); await until(() => /storgo home/.test(acts()), 3000);
    ok('S2. Open File Explorer: the home folder in File Explorer (storgo home)', /storgo home/.test(acts()), lines('act').slice(-2)) }
  // (1.6.5; the owner's ThinkPad, 2026-12-26) the text size changed while the window is being drawn: each button of the row measured at its new size
  { let bad = 0, seen = 0; const row = () => ['et', 'ex', 'dup56'].map(rect), over = r => r.every(x => x) && r.some((x, i) => i && x[1] == r[i - 1][1] && x[0] < r[i - 1][0] + r[i - 1][2] + 7);
    const m = cp.spawn('sh', ['-c', 'while :; do xdotool mousemove 290 195 mousemove 100 300 mousemove 430 195 mousemove 100 340; done'], {env: env0(), detached: true, stdio: 'ignore'});
    for (let i = 0; i < 6; i++) { const w0 = (rect('ex') || [0, 0, 0])[2]; ST.state(D, Object.assign({}, MODES.light, i % 2 ? {} : {fs: 16}), MORE); if (await until(() => rect('ex') && rect('ex')[2] != w0, 6000)) seen++; await wait(700); if (over(row())) bad++ }
    process.kill(-m.pid, 'SIGKILL'); await wait(600);
    ok('S2a. The text made larger and smaller while the window is drawn: no button of the row over the next', seen == 6 && !bad, [seen, bad, row()]) }
  { mark = c0(); await scrollTo('sda'); click(rect('sda')); await until(() => /POST storage\/measure/.test(since()), 3000);
    ok('S3. Measure again: storage/measure', /POST storage\/measure/.test(since()), since()) }
  { await scrollTo('sda_flatpak'); click(rect('sda_flatpak')); await until(() => /storgo applinux/.test(acts()), 3000);
    ok('S4. Linux apps\' Manage: the App Store\'s Linux apps (storgo applinux)', /storgo applinux/.test(acts()), lines('act').slice(-2)) }
  { await scrollTo('trad'); await pick('trad', 2, 5); await until(() => LS()['bd95trauto:uAnnA1b2'] == '14' && /stor trauto/.test(acts()), 3000);
    ok('S5. Trash: 14 days: bd95trauto:ACCT 14, the old items deleted by the hidden page (stor trauto)', LS()['bd95trauto:uAnnA1b2'] == '14' && /stor trauto/.test(acts()), [LS()['bd95trauto:uAnnA1b2'], lines('act').slice(-2)]) }
  { await scrollTo('svws'); await pick('svws', 1, 3); await until(() => LS()['bd95savewhere:uAnnA1b2'] == '2', 3000);
    ok('S5a. Files saved by apps: "Save it in the folder that fits": bd95savewhere:ACCT 2, as the page saves it', LS()['bd95savewhere:uAnnA1b2'] == '2', LS()['bd95savewhere:uAnnA1b2']) }
  { await scrollTo('stkb0'); click(rect('stkb0')); await until(() => /storgo stkbak sdb1/.test(acts()), 3000);
    ok('S6. Back up here: the backup written to STICK (storgo stkbak sdb1)', /storgo stkbak sdb1/.test(acts()), lines('act').slice(-2)) }
  // (1.6.3 Part 3, native-settings-gaps) Back up here's steps under the button, as the page shows them (.stkbm), from what the page of one action keeps
  { const setLs = (k, v) => { const f = path.join(D, 'ls.json'), o = JSON.parse(fs.readFileSync(f)); o.data[k] = JSON.stringify(v); o.gen = (o.gen || 1) + 1; fs.writeFileSync(f + '.t', JSON.stringify(o)); fs.renameSync(f + '.t', f) };
    const K = 'bd95stkbm:uAnnA1b2', shown = re => lines('act').some(l => re.test(l));
    ok('S6a. ...the button\'s first step under it at once ("Making the backup…")', await until(() => shown(/stkbm shown Making the backup…/), 3000), lines('act').slice(-3));
    setLs(K, {p: 'sdb1', m: 'Checking it…', done: 0, t: 4e12}); const s1 = await until(() => shown(/stkbm shown Checking it…/), 4000);
    setLs(K, {p: 'sdb1', m: 'Writing 1.2 MB…', done: 0, t: 4e12 + 1}); const s2 = await until(() => shown(/stkbm shown Writing 1\.2 MB…/), 4000);
    setLs(K, {p: 'sdb1', m: 'Backed up to STICK: RudolfBackups/rudolf-backup-x.zip. You can remove the drive.', done: 1, t: 4e12 + 2});
    const s3 = await until(() => shown(/stkbm shown Backed up to STICK/), 4000);
    ok('S6b. ...each step the page of one action keeps (Checking it…, Writing …, Backed up to …) shown under the button in turn', s1 && s2 && s3, lines('act').filter(l => /stkbm/.test(l)).slice(-4)) }
  // (1.6.3 Part 3, native-settings-gaps) the figures worked out again each time the page opens, as the page counts them each time it is drawn
  { pageAsk('sys'); await until(() => line('page') == 'sys', 5000); const n0 = lines('act').filter(l => /stor measure/.test(l)).length;
    pageAsk('stor'); await until(() => line('page') == 'stor', 5000); await wait(600);
    ok('S8. Opened again a moment later: the figures asked again (stor measure)', lines('act').filter(l => /stor measure/.test(l)).length > n0, lines('act').slice(-3));
    const f = path.join(D, 'ls.json'), o = JSON.parse(fs.readFileSync(f)), k = 'bd95stor:uAnnA1b2', v = JSON.parse(o.data[k]); v.t = 5e12; v.trN = 77; o.data[k] = JSON.stringify(v); o.gen = (o.gen || 1) + 1;
    fs.writeFileSync(f + '.t', JSON.stringify(o)); fs.renameSync(f + '.t', f);
    ok('S9. ...and drawn again when the new ones come', await until(() => /snap fresh 5000000000000/.test(acts()), 6000), lines('act').slice(-3)) }
  // (1.6.4, F2) Count the folders not opened yet: done by the hidden page; other figures that come meanwhile do not end the wait, its own do
  { const f = path.join(D, 'ls.json'), k = 'bd95stor:uAnnA1b2', put = (t, op, row, un) => { const o = JSON.parse(fs.readFileSync(f)), v = JSON.parse(o.data[k]); v.t = t; v.op = op; v.un = un; v.home = v.home.map(x => x[0] == 'Old project' ? row : x); o.data[k] = JSON.stringify(v); o.gen = (o.gen || 1) + 1; fs.writeFileSync(f + '.t', JSON.stringify(o)); fs.renameSync(f + '.t', f) };
    pageAsk('sys'); await until(() => line('page') == 'sys', 5000); pageAsk('stor'); await until(() => line('page') == 'stor', 5000); await wait(600); await scrollTo('hcn'); const had = !!rect('hcn'); click(rect('hcn'));
    ok('S10. Count the folders not opened yet: done by the hidden page (stor count)', had && await until(() => /stor count/.test(acts()), 3000), lines('act').slice(-3));
    put(6e12, 'measure', ['Old project', 0, 0, 'Not counted yet', '—'], 1); await wait(1500); const early = /snap fresh 6000000000000/.test(acts());
    put(7e12, 'count', ['Old project', 3, 20, '3 file(s)', '20 B'], 0);
    ok('S11. ...its own answer is waited for and drawn, and the button goes when nothing is left to count', !early && await until(() => /snap fresh 7000000000000/.test(acts()), 6000) && await until(() => !rect('hcn'), 4000), [early, rect('hcn'), lines('act').slice(-3)]) }
  // (1.6.4, F3) the desktop's own store: the page's words when the account's files are in it, nothing (no bar, no line) when they are on the disk
  { const f = path.join(D, 'ls.json'), k = 'bd95stor:uAnnA1b2', put = (t, top) => { const o = JSON.parse(fs.readFileSync(f)), v = JSON.parse(o.data[k]); v.t = t; v.op = 'measure'; v.top = top; o.data[k] = JSON.stringify(v); o.gen = (o.gen || 1) + 1; fs.writeFileSync(f + '.t', JSON.stringify(o)); fs.renameSync(f + '.t', f) };
    const again = async (t, top) => { pageAsk('sys'); await until(() => line('page') == 'sys', 5000); pageAsk('stor'); await until(() => line('page') == 'stor', 5000); await wait(600); put(t, top); const n = await until(() => new RegExp('snap fresh ' + t).test(acts()), 6000); await wait(500); return n };
    const a = await again(8e12, 'The files, settings and games kept inside the desktop take 5.35 MB. There is room for 10.0 GB in all.'), ra = rect('sti2'), b = await again(9e12, ''), rb = rect('sti2');
    ok('S12. The desktop\'s own store: a line for an account whose files are in it, none for one whose files are on the disk', a && !!ra && b && !rb, [a, ra, b, rb]) }
  // (1.6.3, the owner, 2026-11-29) Make a Rudolf OS USB stick is in Update and recovery alone now
  natStop(); natStart('upd'); await until(() => rect('body') && line('page') == 'upd', 20000); await wait(1500);
  { await scrollTo('stks'); await pick('stks', 1, 2); await wait(600); await scrollTo('stkm0'); click(rect('stkm0')); await until(() => /elevate Make a Rudolf OS USB stick on sdb/.test(acts()), 3000);
    ok('S7. This Rudolf OS, Make the stick…: the administrator\'s prompt first (nothing asked of rudolfd yet)', /elevate Make a Rudolf OS USB stick on sdb/.test(acts()) && !/mkstick/.test(calls()), lines('act').slice(-2));
    xdo('key Escape'); await wait(400) }
  natStop();
}
// (1.6.3 Part 3, PR 8) Privacy: what each part asks or saves, as the page does
async function checkPriv() {
  ST.state(D, MODES.light, MORE); const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark); const acts = () => lines('act').join('\n');
  const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data, J = k => { try { return JSON.parse(LS()[k]) } catch (e) { return undefined } }, SET = () => JSON.parse(LS()['bd95set:uAnnA1b2'] || '{}');
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 60; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 520) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 520 ? 5 : 4}`); await wait(150) } await wait(400) };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  natStart('priv'); await until(() => rect('body') && line('page') == 'priv', 20000); await wait(1500);
  { const r = rect('pl'); xdo(`mousemove ${Math.round(r[0] + r[2] * .65)} ${r[1] + r[3] - 7} click 1`); await until(() => /open help privacy/.test(acts()), 3000);
    ok('P1. Read the privacy statement: Help\'s privacy page asked of the shell', /open help privacy/.test(acts()), lines('act').slice(-2)) }
  { click(rect('pcs')); await until(() => /elevate Switch the camera off/.test(acts()), 3000);
    ok('P2. Camera off: the administrator\'s prompt first, nothing asked of rudolfd yet', /elevate Switch the camera off/.test(acts()) && !/camera\?on/.test(calls()), lines('act').slice(-2)); xdo('key Escape'); await wait(500) }
  { await scrollTo('pkr1'); click(rect('pkr1')); await until(() => /ask Remove "Signal database key"/.test(acts()), 3000); await wait(400); xdo('key Return'); await wait(300);
    const d = rect('dialog'); if (d) { xdo('key Escape') } await wait(400);
    ok('P3. A saved password\'s Remove: asked first (Remove "Signal database key"? …)', /ask Remove "Signal database key"\? org\.signal\.Signal \(Flatpak app\) will be signed out/.test(acts()), lines('act').slice(-3)) }
  { await scrollTo('ppm1'); await pick('ppm1', 0, 3); await until(() => (J('bd95perm:uAnnA1b2') || {})['Beat Box|microphone'] == 'allow', 3000);
    ok('P4. Beat Box › use the microphone: Allow (bd95perm:ACCT)', (J('bd95perm:uAnnA1b2') || {})['Beat Box|microphone'] == 'allow', J('bd95perm:uAnnA1b2')) }
  { await scrollTo('cc'); click(rect('cc')); await until(() => /stor clipclear/.test(acts()), 3000);
    ok('P5. Clear clipboard history: the hidden page\'s cleared (stor clipclear)', /stor clipclear/.test(acts()), lines('act').slice(-2)) }
  { await scrollTo('obin'); click(rect('obin')); xdo('type --delay 20 https://Ads.Example.com/x'); click(rect('obadd')); await until(() => ((SET().oblock || {}).mine || []).includes('ads.example.com'), 3000);
    ok('P6. Sites you block too: ads.example.com kept in S.oblock.mine (bd95set:ACCT), blocking still on', ((SET().oblock || {}).mine || []).includes('ads.example.com') && SET().oblock.on === true, SET().oblock) }
  natStop();
}
// (1.6.3 Part 3, PR 8) Security Settings: the administrator's prompts and password where the page has them, what is saved and asked
async function checkSec() {
  ST.state(D, MODES.light, MORE); const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark); const acts = () => lines('act').join('\n');
  const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data, J = k => { try { return JSON.parse(LS()[k]) } catch (e) { return undefined } };
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 80; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 500) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 500 ? 5 : 4}`); await wait(150) } await wait(400) };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  natStart('sec'); await until(() => rect('body') && line('page') == 'sec', 20000); await wait(1500);
  { click(rect('fwn')); await until(() => /elevate Turn off the firewall/.test(acts()), 3000);
    ok('S1. Firewall off: the administrator\'s prompt first, nothing asked of rudolfd yet', /elevate Turn off the firewall/.test(acts()) && !/firewall\?on/.test(calls()), lines('act').slice(-2)); xdo('key Escape'); await wait(800)
    ok('S1b. ...the prompt dismissed with Escape: nothing sent (1.6.4: Escape was taken for Allow, and the firewall went off with no password)', !/firewall\?on/.test(calls()), calls().split('\n').filter(x => /firewall/.test(x))) }
  { await scrollTo('fwbi'); click(rect('fwbi')); xdo('type --delay 20 https://www.Bad-Site.example/x'); click(rect('fwba')); await wait(600); await scrollTo('ps'); click(rect('ps')); await wait(300);
    await scrollTo('sp'); click(rect('sp')); xdo('type --delay 20 wrong-password'); await wait(200); click(rect('apply')); await until(() => rect('dialog'), 3000); xdo('key Return'); await until(() => /say Enter your admin password/.test(acts()), 4000);
    const s0 = J('bd95sec'); ok('S2. Apply with a wrong password: refused ("Enter your admin password…"), nothing saved', /say Enter your admin password to apply/.test(acts()) && (!s0 || !((s0.fw || {}).block || []).length), [s0, lines('act').slice(-3)]) }
  { await scrollTo('sp'); click(rect('sp')); xdo('key ctrl+a'); xdo(`type --delay 30 '${PW.replace(/'/g, "'\\''")}'`); await wait(200); click(rect('apply')); await until(() => rect('dialog'), 3000); xdo('key Return'); await until(() => /Security settings applied/.test(acts()), 4000); const s = J('bd95sec') || {};
    ok('S3. Apply with the password: bd95sec saved (bad-site.example blocked, scripts on), "Security settings applied.", logged', ((s.fw || {}).block || []).includes('bad-site.example') && (s.pol || {}).scripts === true && /Security settings applied/.test(acts()) && /changed security settings/.test(LS().bd95seclog || ''), [s, lines('act').slice(-5)]) }
  { await scrollTo('scn'); click(rect('scn')); await until(() => /stor avscan/.test(acts()), 3000);
    ok('S4. Scan now: the hidden page scans the files (stor avscan)', /stor avscan/.test(acts()), lines('act').slice(-2)) }
  { await scrollTo('otpq'); await pick('otpq', 1, 3); await until(() => /elevate Change who must use two-step sign-in/.test(acts()), 3000);
    ok('S8. Two-step sign-in required for administrators: the administrator\'s prompt first', /elevate Change who must use two-step sign-in/.test(acts()) && (J('bd95sys') || {}).mfa === undefined, lines('act').slice(-2)); xdo('key Escape'); await wait(400) }
  // (1.6.4 Part 12, item 2) Ask again before system changes: off asks the administrator for this very request (rudolfd's one-time permission
  // sent with it), on needs nothing, a standard account cannot change it (same_rd.py answers fresh/switch as rudolfd-fresh.inc, DIR/fresh)
  { const FL = () => { try { return fs.readFileSync(path.join(D, 'fresh-log'), 'utf8') } catch (e) { return '' } }, off = () => fs.existsSync(path.join(D, 'fresh-off'));
    const finger = on => fs.writeFileSync(path.join(D, 'tm'), JSON.stringify(on ? SETD : Object.assign({}, SETD, {'fp/status': Object.assign({}, SETD['fp/status'], {ready: false})})));
    finger(false);   // (the stand-in's reader answers a finger at once: S9-S12 without one, so the password and Cancel are what answer)
    await scrollTo('frsw'); mark = c0(); click(rect('frsw')); await until(() => /elevate Stop asking again before system changes/.test(acts()), 3000);
    ok('S9. Ask again before system changes unticked: the administrator\'s prompt first ("Stop asking again before system changes"), nothing asked of rudolfd yet', /elevate Stop asking again before system changes/.test(acts()) && !/fresh\/switch/.test(since()) && !off(), [lines('act').slice(-2), since()]);
    const d = rect('dialog'); if (d) xdo(`mousemove ${d[0] + 5} ${d[1] + 5}`); xdo(`type --delay 30 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return'); await until(() => /POST fresh\/switch\?on=0/.test(since()), 5000); await wait(600);
    ok('S10. ...the password: desktop/admin for "fresh/switch", then fresh/switch?on=0 with that permission: off', since().indexOf('POST desktop/admin') >= 0 && since().indexOf('POST desktop/admin') < since().indexOf('POST fresh/switch?on=0') && FL() == 'switch on=0 with fresh/switch\n' && off(), [since(), FL()]);
    await scrollTo('frsw'); mark = c0(); const a0 = lines('act').length; click(rect('frsw')); await until(() => /POST fresh\/switch\?on=1/.test(since()), 4000); await wait(600);
    ok('S11. ticked again: fresh/switch?on=1 at once, no prompt, no permission: on', /POST fresh\/switch\?on=1/.test(since()) && !/desktop\/admin/.test(since()) && !lines('act').slice(a0).some(x => /^elevate/.test(x)) && /switch on=1 without\n$/.test(FL()) && !off(), [since(), FL(), lines('act').slice(a0)]);
    await scrollTo('frsw'); mark = c0(); click(rect('frsw')); await until(() => rect('dialog'), 3000); xdo('key Escape'); await wait(700);
    ok('S12. unticked, the prompt cancelled: nothing sent, still on', !/fresh\/switch|desktop\/admin/.test(since()) && !off(), since());
    finger(true); fs.writeFileSync(path.join(D, 'fpok'), '1'); await scrollTo('frsw'); mark = c0(); const f0 = FL(); click(rect('frsw')); await until(() => /POST fresh\/switch\?on=0/.test(since()), 6000); await wait(600);
    ok('S12b. unticked, the administrator\'s finger answering the prompt: fp/verify, then fresh/switch?on=0 with the permission for it: off', /POST fp\/verify/.test(since()) && FL().slice(f0.length) == 'switch on=0 with fresh/switch\n' && off(), [since(), FL()]);
    fs.unlinkSync(path.join(D, 'fpok')); await scrollTo('frsw'); click(rect('frsw')); await until(() => !off(), 4000) }
  // (1.6.4 Part 1, item 5) Refused by the page's HTML check: approving one place asks the administrator for this very request (rudolfd's one-time
  // permission sent with it); what cannot be approved has no button; Remove asks nothing (same_rd.py tt/..., DIR/tt-log)
  { const TL = () => { try { return fs.readFileSync(path.join(D, 'tt-log'), 'utf8') } catch (e) { return '' } };
    const finger = on => fs.writeFileSync(path.join(D, 'tm'), JSON.stringify(on ? SETD : Object.assign({}, SETD, {'fp/status': Object.assign({}, SETD['fp/status'], {ready: false})})));
    finger(false); await scrollTo('tta0'); mark = c0(); click(rect('tta0')); await until(() => /elevate Approve one place the page's HTML check refused/.test(acts()), 3000);
    ok('TP1. Approve this place…: the administrator\'s prompt first, naming the place and what it costs; nothing asked of rudolfd yet', /elevate Approve one place the page's HTML check refused: The desktop, line 13589 \(Element innerHTML\)\. This check no longer protects that place\./.test(acts()) && !/tt\/approve/.test(since()) && !TL(), [lines('act').slice(-2), since()]);
    await until(() => rect('dialog'), 3000); xdo('key Escape'); await wait(900); ok('TP2. ...cancelled: nothing sent', !/tt\/approve|desktop\/admin/.test(since()) && !TL(), since());
    await scrollTo('tta0'); mark = c0(); click(rect('tta0')); await until(() => rect('dialog'), 3000); const d = rect('dialog'); if (d) xdo(`mousemove ${d[0] + 5} ${d[1] + 5}`); xdo(`type --delay 30 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return'); await until(() => /POST tt\/approve/.test(since()), 5000); await wait(600);
    ok('TP3. ...the password: desktop/admin for "tt/approve", then tt/approve with that permission, that place alone', since().indexOf('POST desktop/admin') >= 0 && since().indexOf('POST desktop/admin') < since().indexOf('POST tt/approve') && TL() == 'approve abab-7 with tt/approve\n', [since(), TL()]);
    ok('TP4. what cannot be approved has no button (a script\'s text)', !rect('tta1'));
    await scrollTo('ttx0'); mark = c0(); const a0 = lines('act').length; click(rect('ttx0')); await until(() => /POST tt\/remove/.test(since()), 4000); await wait(500);
    ok('TP5. Remove: tt/remove at once, no prompt', /remove dcd-12 without\n$/.test(TL()) && !lines('act').slice(a0).some(x => /^elevate/.test(x)), [TL(), lines('act').slice(a0)]); finger(true) }
  // (1.6.4 Part 4 and Part 5, item 4) Drive encryption: crypt/status read; Change the passphrase… and Check the recovery key… are the page's own
  // windows, in a page of one action (the keys are typed there, never in the native Settings)
  { await scrollTo('fdepass'); mark = c0(); const a0 = lines('act').length; click(rect('fdepass')); await until(() => /storgo fdepass/.test(acts()), 3000);
    await scrollTo('fderec'); click(rect('fderec')); await until(() => /storgo fderec/.test(acts()), 3000); const c = calls();
    ok('S14. Drive encryption: crypt/status read; Change the passphrase… and Check the recovery key… open the page\'s windows (storgo fdepass, storgo fderec); nothing posted here',
      /GET crypt\/status/.test(c) && /storgo fdepass/.test(acts()) && /storgo fderec/.test(acts()) && !/POST crypt\//.test(since()) && !lines('act').slice(a0).some(x => /^elevate/.test(x)), [lines('act').slice(a0), since()]) }
  // (1.6.4 Part 4, item 5) its TPM and PIN (the stand-in: a PIN set, the TPM ready): Change the PIN… and Stop using the PIN… open the page's
  // windows (the PIN typed there, never in the native Settings)
  { await scrollTo('fdepin'); mark = c0(); const a0 = lines('act').length; click(rect('fdepin')); await until(() => /storgo fdepin change/.test(acts()), 3000);
    await scrollTo('fdepinoff'); click(rect('fdepinoff')); await until(() => /storgo fdepinoff/.test(acts()), 3000);
    ok('S14b. Drive encryption\'s TPM and PIN: Change the PIN… and Stop using the PIN… open the page\'s windows (storgo fdepin change, storgo fdepinoff); nothing posted here',
      /storgo fdepin change/.test(acts()) && /storgo fdepinoff/.test(acts()) && !/POST crypt\//.test(since()) && !lines('act').slice(a0).some(x => /^elevate/.test(x)), [lines('act').slice(a0), since()]) }
  natStop();
  { const sp = path.join(D, 'session'), s0 = fs.readFileSync(sp, 'utf8'); fs.writeFileSync(sp, JSON.stringify(Object.assign(JSON.parse(s0), {r: 'user'})));
    natStart('sec'); await until(() => rect('body') && line('page') == 'sec', 20000); await wait(1500); await scrollTo('frsw'); mark = c0(); const a0 = lines('act').length; click(rect('frsw')); await wait(1200);
    ok('S13. a standard account: the row shown, greyed; a click asks nothing and sends nothing', !!rect('frsw') && !lines('act').slice(a0).some(x => /^elevate/.test(x)) && !/fresh\/switch\?/.test(since()) && !fs.existsSync(path.join(D, 'fresh-off')), [lines('act').slice(a0), since()]);
    await scrollTo('fdepass'); const a1 = lines('act').length; click(rect('fdepass')); await wait(900);
    ok('S15. a standard account: Drive encryption shown, its buttons greyed; a click opens nothing', !!rect('fdepass') && !lines('act').slice(a1).some(x => /storgo fde/.test(x)), lines('act').slice(a1));
    await scrollTo('fdepin'); const a2 = lines('act').length; click(rect('fdepin')); await wait(900);
    ok('S15b. ...its TPM and PIN buttons greyed too; a click opens nothing', !!rect('fdepin') && !lines('act').slice(a2).some(x => /storgo fde/.test(x)), lines('act').slice(a2));
    await scrollTo('tta0'); mark = c0(); const a3 = lines('act').length; click(rect('tta0')); await wait(900);
    ok('TP6. ...Refused by the page\'s HTML check shown, its buttons greyed; a click asks nothing', !!rect('tta0') && !lines('act').slice(a3).some(x => /^elevate/.test(x)) && !/tt\/approve/.test(since()), lines('act').slice(a3));
    natStop(); fs.writeFileSync(sp, s0) }
  // (Part 15) Developer mode and the development link moved to the Developer page: S5-S7 are checked there
  natStart('dev'); await until(() => rect('body') && line('page') == 'dev', 20000); await wait(1500);
  { await scrollTo('dvb'); click(rect('dvb')); await until(() => /storgo devmon/.test(acts()), 3000);
    ok('S5. Turn on Developer mode…: the page\'s own dialog (storgo devmon)', /storgo devmon/.test(acts()), lines('act').slice(-2)) }
  { await scrollTo('dlon'); click(rect('dlon')); await until(() => /dlerr Write the repository/.test(acts()), 3000);
    ok('S6. Development link\'s Switch on… with no repository: "Write the repository as owner/name." and nothing asked', /dlerr Write the repository as owner\/name\./.test(acts()) && !/devlink\/on/.test(calls()), lines('act').slice(-2)) }
  { await scrollTo('dlr'); click(rect('dlr')); xdo('type --delay 20 ann/devlink-test'); click(rect('dlk')); xdo('type --delay 20 test-not-a-token'); await wait(200); await scrollTo('dlon'); click(rect('dlon')); await until(() => /elevate cred Switch the development link on/.test(acts()), 3000);
    ok('S7. Switch on… with a repository and a token: the administrator\'s name and password asked first (sent with the request)', /elevate cred Switch the development link on: commands from the GitHub repository ann\/devlink-test can look at this computer for 2 hour\(s\)\./.test(acts()) && !/devlink\/on/.test(calls()), lines('act').slice(-2)); xdo('key Escape'); await wait(400) }
  natStop();
}
// (1.6.3 Part 3, PR 8) System health: power/set at once, memory's settings after the administrator's prompt, game mode, the page's windows
async function checkHealth() {
  ST.state(D, MODES.light, MORE); const c0 = () => calls().length; let mark = c0(); const since = () => calls().slice(mark); const acts = () => lines('act').join('\n');
  const LS = () => JSON.parse(fs.readFileSync(path.join(D, 'ls.json'))).data, SET = () => JSON.parse(LS()['bd95set:uAnnA1b2'] || '{}');
  const scrollTo = async n => { const bd = rect('body'); for (let i = 0; i < 80; i++) { const r = rect(n); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 500) break;
    xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click ${!r || r[1] + r[3] > bd[1] + 500 ? 5 : 4}`); await wait(150) } await wait(400) };
  const pick = async (n, i, of) => { click(rect(n)); await until(() => line('menu'), 3000); await wait(300); const m = line('menu').split(' ').map(Number), rh = (m[3] - 10) / of;
    xdo(`mousemove ${m[0] + 40} ${Math.round(m[1] + 5 + (i + .5) * rh)}`); await wait(200); xdo('click 1'); await until(() => !line('menu'), 3000); await wait(300) };
  natStart('health'); await until(() => rect('body') && line('page') == 'health', 20000); await wait(1500);
  { mark = c0(); await scrollTo('pw_sleep_bat'); await pick('pw_sleep_bat', 4, 6); await until(() => /POST power\/set/.test(since()), 3000);
    ok('H1. Sleep after, on battery: 30 minutes: power/set?sleep_bat=30 at once', /POST power\/set\?sleep_bat=30(\s|$)/m.test(since()), since()) }
  { mark = c0(); await scrollTo('mca'); click(rect('mca')); await until(() => /elevate Change the memory settings/.test(acts()), 3000);
    ok('H2. Close apps with no window open: the administrator\'s prompt first, nothing asked of rudolfd yet', /elevate Change the memory settings/.test(acts()) && !/memory\/settings\?/.test(since()), lines('act').slice(-2)); xdo('key Escape'); await wait(500) }
  { mark = c0(); await scrollTo('gm61ck'); click(rect('gm61ck')); await until(() => SET().gamemode === false && /POST game\/set\?enabled=0/.test(since()), 3000);
    ok('H3. Game mode off: S.gamemode false (bd95set:ACCT) and game/set?enabled=0', SET().gamemode === false && /POST game\/set\?enabled=0/.test(since()), [SET().gamemode, since()]) }
  { await scrollTo('hst'); click(rect('hst')); await until(() => /storgo selftest/.test(acts()), 3000);
    ok('H4. Run the self-test: the page\'s own window (storgo selftest)', /storgo selftest/.test(acts()), lines('act').slice(-2)) }
  { await scrollTo('why2'); click(rect('why2')); await until(() => /storgo hlwhy 2/.test(acts()), 3000);
    ok('H5. The memory event\'s "⚡ Why?": Blitzen asked about that event (storgo hlwhy 2)', /storgo hlwhy 2/.test(acts()), lines('act').slice(-2)) }
  natStop();
}
// ---- User Settings: a new password's hint under its box as it is typed, and its 8 characters (1.6.5, docs/plan-1.6.5.md Part 9, item 1;
//      pwlen65.js, settings_usr.c): the words, where they stand and their colour as the page's, light and dark; a short one never sent
async function checkPwLen() {
  const TYPED = [['np1', 'seven77', 0], ['np1', 'abcdefgh', 1], ['np1', 'Summer26', 2], ['np1', 'horse battery', 3], ['np1', 'correct horse battery', 4]];
  for (const mode of ['light', 'dark']) {
    const {ctx, p} = await signin(mode); await pgOpen(p, 'usr'); for (let i = 0; i < 6; i++) { await p.clock.runFor(500); await wait(200) }
    natStart('usr'); await until(() => rect('body') && line('page') == 'usr', 20000); await wait(1500); const gap0 = rect('np2')[1] - rect('np1')[1];
    for (const [box, pw, h] of TYPED) { const other = box == 'np1' ? 'cp1' : 'np1', tag = `${mode} ${box} "${pw}"`;
      for (const b of [other, box]) { await p.click('#' + b); await p.keyboard.press('Control+a'); await p.keyboard.press('Backspace') } await p.keyboard.type(pw); await p.clock.runFor(500);
      for (const b of [other, box]) { click(rect(b)); await wait(150); xdo('key ctrl+a BackSpace') } xdo(`type --delay 12 '${pw}'`); await until(() => lines('act').slice(-1)[0] == 'pwhint ' + h, 4000); await wait(500);
      const W = await p.evaluate(b => { const d = document.getElementById(b + '-h'), r = d.getBoundingClientRect(), B = __W.body.getBoundingClientRect(), i = document.getElementById(b).getBoundingClientRect(); return {t: d.textContent, h: +d.dataset.h, y: Math.round(r.top - i.bottom), x: Math.round(r.left - i.left), hh: Math.round(r.height)} }, box);
      const n = rect(box + '-h'), e = rect(box), nat = n && {y: n[1] - e[1] - e[3], x: n[0] - e[0], hh: n[3]};
      ok(`PW ${tag}: "${W.t}", at the same place under the box on both`, W.h == h && lines('act').slice(-1)[0] == 'pwhint ' + h && nat && Math.abs(nat.y - W.y) <= 1 && nat.x == W.x && nat.hh == W.hh, [W, nat, lines('act').slice(-2)]);
      /* (drawn: both windows, the text cursor and the boxes' focus left out of it by moving the focus to the name's box) */
      await p.click('#nn'); await p.mouse.move(5, 5); click(rect('nn')); xdo('mousemove 5 5'); await wait(500);
      const fp = path.join(OUT, `pwlen-${mode}-${box}-${h}.page.png`), fn = path.join(OUT, `pwlen-${mode}-${box}-${h}.nat.png`); await p.screenshot({path: fp}); sh(`import -window root ${fn}`);
      const b = await p.evaluate(() => { const r = __W.body.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }), d = px(fp, fn, b, rect('body'), path.join(OUT, `pwlen-${mode}-${box}-${h}`));
      ok(`PW ${tag}: ${d.pct}% of the window's pixels differ`, d.pct < LIMIT, {box: d.box}) }
    await ctx.close();
    if (mode == 'light') { for (const b of ['np1', 'cp1']) { click(rect(b)); await wait(150); xdo('key ctrl+a BackSpace') } await wait(400);
      ok('PW emptied: no hint, no room for one', !lines('act').slice(-1)[0].match(/pwhint [0-4]/) && rect('np2')[1] - rect('np1')[1] == gap0, [lines('act').slice(-2), rect('np1'), rect('np2')]);
      const c0 = calls().length; for (const [b, t] of [['op', 'x'], ['np1', 'seven77'], ['np2', 'seven77']]) { click(rect(b)); await wait(150); xdo(`type --delay 12 '${t}'`); await wait(700) } click(rect('apply')); await wait(900); if (rect('dialog')) { xdo('key Return'); await wait(700) }
      ok('PW Apply with a new password of 7: "Use a password of at least 8 characters.", nothing handed over or sent', lines('act').includes('say Use a password of at least 8 characters.') && !lines('act').some(x => /usr hand|storgo/.test(x)) && !/POST/.test(calls().slice(c0).replace(/POST (heartbeat|desktop\/session)[^\n]*/g, '')), [lines('act').slice(-4), calls().slice(c0).slice(-300)]) }
    if (mode == 'light') {   /* (a new account's password, further down the page) */
      natStop(); await wait(300); natStart('usr'); await until(() => rect('body') && line('page') == 'usr', 20000); await wait(1200); const bd = rect('body');
      for (let i = 0; i < 40; i++) { const r = rect('cp1'); if (r && r[1] > bd[1] + 60 && r[1] + 60 < bd[1] + 480) break; xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click 5`); await wait(200) } await wait(400);
      click(rect('cp1')); await wait(200); xdo("type --delay 12 'seven77'"); await until(() => lines('act').includes('pwhint 0'), 3000); await wait(500); const e = rect('cp1'), n = rect('cp1-h');
      ok("PW a new account's password: its hint under its box too", n && n[0] == e[0] && n[1] - e[1] - e[3] == 4 && n[3] == 15, [e, n]) }
    natStop(); await wait(300) }
}
// ---- User Settings: Connected services (1.6.5, docs/plan-1.6.5.md Part 14, item 1b, step 4; signin165.js, settings_usr.c oas_row): the row only when rudolfd
//      says something uses a sign-in, as the page's, light and dark, at the same place after File key; its button asks for the page's window
async function checkOas() {
  const row = async () => { natStart('usr'); await until(() => rect('body') && line('page') == 'usr', 20000); await wait(1500); return rect('oasb') };
  const none = await row(); natStop(); await wait(300); ok('OAS nothing uses a sign-in: no row', !none, none);
  fs.writeFileSync(path.join(D, 'oauth'), '1');
  for (const mode of ['light', 'dark']) { const {ctx, p} = await signin(mode); await pgOpen(p, 'usr'); for (let i = 0; i < 8; i++) { await p.clock.runFor(500); await wait(200) }
    const w = await p.evaluate(() => { const c = document.querySelector('.oassec'); if (!c) return null; const k = document.querySelector('.rksec .rkb').getBoundingClientRect(), b = c.querySelector('.oasb').getBoundingClientRect(), t = c.querySelector('.oast').getBoundingClientRect(); return {dy: Math.round(b.top - k.top), x: Math.round(b.left - k.left), w: Math.round(b.width), h: Math.round(b.height), ty: Math.round(t.top - k.top)} });
    await row(); await until(() => rect('oasb'), 5000); const bd = rect('body'); for (let i = 0; i < 90; i++) { const r = rect('oasb'); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + 480) break; xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click 5`); await wait(200) } await wait(500);
    const k = rect('rkb'), b = rect('oasb'), t = rect('oast'), n = k && b && t && {dy: b[1] - k[1], x: b[0] - k[0], w: b[2], h: b[3], ty: t[1] - k[1]};
    ok(`OAS ${mode}: with something that does, the row after File key, its button the page's size and at the page's place`, w && n && ['dy', 'x', 'w', 'h', 'ty'].every(q => Math.abs(w[q] - n[q]) <= 1), [w, n]);
    await p.evaluate(() => document.querySelector('.oassec').scrollIntoView({block: 'center'})); await wait(300); await p.screenshot({path: path.join(OUT, `oas-${mode}.page.png`)}); sh(`import -window root ${path.join(OUT, `oas-${mode}.nat.png`)}`);
    click(b); await until(() => lines('act').includes('storgo signins'), 4000); ok(`OAS ${mode}: its button asks for the page's window (storgo signins)`, lines('act').includes('storgo signins'), lines('act').slice(-3));
    natStop(); await wait(300); await ctx.close() }
  /* in the native shell, the whole way: Settings' button, the page of one action it opens, Connect, and the address in Oracle */
  const NAT = process.env.SET_NATIVE; if (!NAT) console.log('SKIP OAS in the native shell: no rudolf-native (SET_NATIVE)'); else {
    ST.state(D, Object.assign({restore: false}, MODES.light), MORE); const apps = path.join(D, 'apps'); fs.mkdirSync(apps, {recursive: true}); try { fs.unlinkSync(path.join(apps, 'rudolf-settings')) } catch (e) {} fs.symlinkSync(path.resolve(BIN), path.join(apps, 'rudolf-settings')); try { fs.unlinkSync(SF) } catch (e) {}
    const H = {'X-Rudolf-Token': 'tok160same'}; await fetch(BASE + '/api/test/oauth', {method: 'POST', headers: H, body: JSON.stringify({reset: true, ready: ['google'], offer: ['files']})});
    const NS = path.join(D, 'nstate'), TEV = path.join(D, 'teval'), nl = k => { try { return fs.readFileSync(NS, 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }; try { fs.unlinkSync(TEV) } catch (e) {} cp.execSync('mkfifo ' + TEV);
    const said = () => { try { return fs.readFileSync(TEV + '.out', 'utf8').split('\n').filter(Boolean) } catch (e) { return [] } }, ev = async (k, js) => { const n = said().length, fd = fs.openSync(TEV, fs.constants.O_RDWR); fs.writeSync(fd, k + ' ' + js + '\n'); fs.closeSync(fd); await until(() => said().length > n, 3000); return said()[n] || '' };
    const e = Object.assign(env0(), {HOME: D, RUDOLF_NATIVE_STATE: NS, RUDOLF_NATIVE_TEST_EVAL: TEV, RUDOLF_NATIVE_APPS_DIR: apps, RUDOLF_SET_STATE: SF, RUDOLF_SET_NOSOUND: '1', LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'}), lg = fs.openSync(path.join(OUT, 'native-shell-oas.log'), 'w'), sp = cp.spawn(NAT, ['--size=1280x800', '--draw=soft', '--base=' + BASE], {env: e, stdio: ['ignore', lg, lg], cwd: D});
    try {
      await until(() => nl('signin').includes('signin 1'), 40000); await wait(1500); xdo(`type --delay 40 '${PW.replace(/'/g, "'\\''")}'`); xdo('key Return'); await until(() => nl('user').includes('user Ann'), 30000); await wait(2500);
      xdo('key super+i'); await until(() => rect('body') && line('page'), 25000); await wait(1500); const sd = rect('side-disp'); for (let i = 0; i < 40; i++) { const r = rect('side-usr'); if (r && r[1] + r[3] < rect('body')[1] + rect('body')[3]) break; xdo(`mousemove ${sd[0] + 60} ${sd[1] + 200} click 5`); await wait(150) } click(rect('side-usr')); await until(() => line('page') == 'usr', 8000); await wait(1500);
      const bd = rect('body'); for (let i = 0; i < 90; i++) { const r = rect('oasb'); if (r && r[1] >= bd[1] + 60 && r[1] + r[3] <= bd[1] + bd[3] - 60) break; xdo(`mousemove ${bd[0] + 500} ${bd[1] + 300} click 5`); await wait(200) } await wait(400); click(rect('oasb'));
      const up = await until(async () => /true/.test(await ev('do-storgo', "String(typeof wins!='undefined'&&!!(OA.main&&OA.main.__oas165&&document.querySelector('.oas165c')))")), 30000);
      ok("OAS in the native shell: the button opens the page's window", up, [nl('client'), lines('act').slice(-2)]);
      await ev('do-storgo', "document.querySelector('.oas165c').click();1"); const at = await until(async () => { const x = await ev('browser', 'decodeURIComponent(location.hash)'); return /905\/begin\/[0-9a-f]{32}/.test(x) && x }, 30000);
      ok('OAS ...Connect opens the address in a window of Oracle, and the window waits', at && /true/.test(await ev('do-storgo', "String(!!document.querySelector('.oas165q'))")), [at, nl('client')]);
      sh(`import -window root ${path.join(OUT, 'oas-shell.png')}`)
    } finally { sp.kill(); await wait(500) } }
  fs.unlinkSync(path.join(D, 'oauth'));
}
const SETD = JSON.parse(fs.readFileSync(path.join(__dirname, 'settings_rd.json')));
/* 1.6.4 (plan-1.6.4 Part 16, item 3): SET_NOINET=refused|nodns|noroute|timeout: rudolfd says connected, no internet (net's and net/portal's
   "portal": "none" with that reason): Settings › Network's line at its top, with Check again (noinet64.js, settings_net.c noinet_part) */
if (process.env.SET_NOINET) SETD.net = Object.assign({}, SETD.net, {portal: {state: 'none', url: '', since: 1, network: 'wlan0 192.168.1.5', why: process.env.SET_NOINET}});
(async () => {
  fs.writeFileSync(path.join(D, 'tm'), JSON.stringify(SETD));
  fs.writeFileSync(path.join(D, 'fresh'), '1');   // (1.6.4 Part 12: same_rd.py answers fresh/switch, on, as rudolfd-fresh.inc: Security's row on both engines)
  BR = await chromium.launch({ignoreDefaultArgs: ['--hide-scrollbars'], args: ['--font-render-hinting=none']});
  // (Storage and backup: the page's own figures, as the native desktop's hidden page works them out (storSnap) and keeps them in bd95stor:ACCT)
  if ((PAGES.includes('stor') || PAGES.includes('sec')) && (!ONLY || ONLY.split(',').some(x => ['stor', 'sec'].includes(x.split('-')[0]) || MODES[x] || x == 'checklist'))) { const {ctx, p} = await signin('light'); MORE['bd95stor:' + ST.ACCT] = await p.evaluate(() => storSnap()); await ctx.close() }
  const rows = [];
  for (const mode of Object.keys(MODES)) {
    if (!only(mode) && !(ONLY || '').split(',').some(x => PAGES.includes(x))) continue;
    if (FONTMODES.has(mode) && !(ONLY || '').split(',').includes(mode) && process.env.SET_FONTS != '1') continue;
    if (ONLY && !only(mode) && !['light', 'dark'].includes(mode) && !(process.env.SET_FONTS == '1' && FONTMODES.has(mode))) continue;
    const pages = PAGES.filter(k => only(mode) || only(k));
    const P = await pageShots(mode, pages), N = await natShots(mode, pages);
    { const {ctx, p} = await signin(mode); for (const k of pages) { if (!N[k + '-mid']) continue;
        await pgOpen(p, k);
        for (let i = 0; i < 6; i++) { await p.clock.runFor(500); await wait(200) } await p.mouse.move(5, 5);
        for (const at of ['mid'].concat(MIDS[k] || [])) { if (!N[k + '-' + at]) continue;
          await p.evaluate(y => { __W.body.querySelector('.sc').scrollTop = y }, N[k + '-' + at].y); await wait(400);
          const b = await p.evaluate(() => { const r = __W.body.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] });
          const f = path.join(OUT, `${mode}-${k}-${at}.page.png`); await p.screenshot({path: f}); P[k + '-' + at] = {f, b} } } await ctx.close() }
    for (const k of pages) for (const at of ['top', 'mid'].concat(MIDS[k] || [], ['end'])) { const key = k + '-' + at;
      if (!P[key] || !N[key] || !N[key].b) { ok(`${mode} ${key}: drawn by both`, false); continue }
      const d = px(P[key].f, N[key].f, P[key].b, N[key].b, path.join(OUT, `${mode}-${key}`)); rows.push([mode, key, d.pct]);
      ok(`${mode} ${k} (${at}): ${d.pct}% of the window's pixels differ (page ${P[key].b.slice(2).join('x')}, native ${N[key].b.slice(2).join('x')})`, d.pct < LIMIT, {box: d.box, map: d.map}) }
    if (mode == 'light') for (const k of pages) { const a = JSON.stringify(P[k + '-harv']), b = JSON.stringify(N[k + '-harv']);
      ok(`${k}: Search in Settings finds the same rows on the native page as on the web one (${P[k + '-harv'].length})`, a == b, {page: P[k + '-harv'], native: N[k + '-harv']}) }
  }
  if (only('checklist') || only('search')) { const P = await pageSearch(); await checklist(P) }
  if (only('checklist') || only('upd-checklist')) await checkUpd();
  if (only('checklist') || only('km-checklist')) await checkKbdMouse();
  if (only('checklist') || only('vam-checklist')) await checkVolAccMm();
  if (only('checklist') || only('disp-checklist')) await checkDisp();
  if (only('checklist') || only('dispgaps-checklist') || only('dispprev-checklist')) await checkDispPrev();
  if (only('checklist') || only('ickinds-checklist')) await checkIcKinds();
  if (only('checklist') || only('disp-checklist') || only('dispprev-checklist') || only('trpv-checklist')) await checkDispTrpv();
  if (only('checklist') || only('disp-checklist') || only('trspd-checklist')) await checkTrspd();
  if (only('checklist') || only('dispgaps-checklist') || only('lockprev-checklist')) await checkLockPrev();
  if (only('checklist') || only('dispgaps-checklist') || only('saver-checklist')) await checkSaver();
  if (only('checklist') || only('dispgaps-checklist') || only('mon-checklist')) await checkMonitors();
  if (only('checklist') || only('dispgaps-checklist') || only('pick-checklist')) await checkPick();
  if (only('checklist') || only('bt-checklist')) await checkBt();
  if (only('checklist') || only('remote-checklist')) await checkRemote();
  if (only('checklist') || only('mob-checklist')) await checkMob();
  if (only('checklist') || only('net-checklist')) await checkNet();
  if (only('checklist') || only('net-checklist') || only('netasync-checklist')) await checkNetAsync();
  if (only('checklist') || only('net-checklist') || only('vpnadd-checklist')) await checkVpnAdd();
  if (only('checklist') || only('pageask-checklist')) await checkPageAsk();
  if (only('checklist') || only('gone-checklist')) await checkGone();
  if (only('checklist') || only('sndgaps-checklist')) await checkSoundGaps();
  if (only('checklist') || only('rappclose-checklist')) await checkRappClose();
  if (only('checklist') || only('tel-checklist')) await checkTelLink();
  if (only('checklist') || only('web-checklist')) await checkWeb();
  if (only('checklist') || only('web-checklist') || only('webrt-checklist')) await checkWebRt();
  if (only('checklist') || only('web-checklist') || only('fp-checklist')) await checkFp();
  if (only('checklist') || only('web-checklist') || only('fp-checklist') || only('av1-checklist')) await checkAv1();
  if (only('checklist') || only('notif-checklist')) await checkNotif();
  if (only('checklist') || only('devs-checklist')) await checkDevs();
  if (only('checklist') || only('apps-checklist')) await checkApps();
  if (only('checklist') || only('stor-checklist')) await checkStor();
  if (only('checklist') || only('priv-checklist')) await checkPriv();
  if (only('checklist') || only('sec-checklist')) await checkSec();
  if (only('checklist') || only('health-checklist')) await checkHealth();
  if (only('checklist') || only('pwlen-checklist')) await checkPwLen();
  if (only('checklist') || only('oas-checklist')) await checkOas();
  if (only('memory')) await memory();
  await BR.close();
  fs.writeFileSync(path.join(OUT, 'summary.tsv'), rows.map(r => r.join('\t')).join('\n') + '\n');
  console.log(`${R.filter(x => x).length}/${R.length} passed`); process.exit(R.every(x => x) && R.length ? 0 : 1);
})().catch(e => { console.error(e); natStop(); process.exit(1) });
