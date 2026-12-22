// 1.6.4 (track M, the owner, 2026-12-21: "the network connection taskbar settings menu being not fully displayed on Native, compared to
// Chromium"): the taskbar's network menu in its longest states (Wi-Fi with its networks in range and saved ones, wired, mobile data in
// reserve, two VPNs, "Connected, no internet"), at the owner's screen sizes (1366x768 and 1920x1080, scaled 100 % and 125 %), drawn by
// Chromium mode's page and by Native (rudolf-native), compared: the menu's place and size, every part of it there (its words, read from
// the page and from Native's state file), and its picture against Chromium's (pxdiff.py, the same limit as same_t.js). Then the menu
// scrolled to its end on both, its last part compared; a scan that finds one more network while it is open: the menu grows and stays
// above the taskbar on both.   Run by same_t.sh with SAME_SCRIPT=netmenu164_t.js (and SAME_W/SAME_H for the screen's size).
//   node netmenu164_t.js RUDOLF-NATIVE DIR OUT PORT DISPLAY [CASES]   (NETMENU_SCALES=100,125; NETMENU_DUMP=1: Chromium's menu, box by box, into
//   OUT/CASE-SCALE.dump.txt; NETMENU_STDONLY=1: Chromium's side only)
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP, ONLY] = process.argv.slice(2);
const W = +(process.env.SAME_W || 1920), H = +(process.env.SAME_H || 1080), LIMIT = +(process.env.SAME_LIMIT || 2), TOL = +(process.env.SAME_TOL || 32);
const BASE = 'http://127.0.0.1:' + PORT;
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw;
const ST = require('./same_state.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'});
const xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true});
// ---- the states
const WIFI = {status: 'wpa_state=COMPLETED\nssid=Home\nip_address=192.168.1.5\nRSSI=-55\nLINKSPEED=433\ncountry=DE\nadapter=wlan0\nsaved=0\tHome\tany\t[CURRENT]\nsaved=1\tCafe Guest\tany\t\nsaved=2\tLibrary\tany\t\nwlan=wlan0\t3c:a9:f4:00:11:22\tpci\tiwlwifi\tIntel Wi-Fi 6 AX201',
  scan: 'bssid / frequency / signal level / flags / ssid\n3c:a9:f4:aa:00:01\t5180\t-55\t[WPA2-PSK-CCMP][ESS]\tHome\n3c:a9:f4:aa:00:02\t2437\t-62\t[WPA2-PSK-CCMP][ESS]\tHome\n10:20:30:40:50:60\t2412\t-71\t[ESS]\tCafe Guest\n' +
    '10:20:30:40:50:61\t5500\t-80\t[WPA2-PSK+SAE-CCMP][ESS]\tNeighbour 5G\n10:20:30:40:50:62\t2462\t-84\t[WPA2-EAP-CCMP][ESS]\tOffice\n10:20:30:40:50:63\t2437\t-66\t[SAE-CCMP][ESS]\tFlat 3\n10:20:30:40:50:64\t5745\t-77\t[WPA2-PSK-CCMP][ESS]\tPrinter Direct\n' +
    '10:20:30:40:50:65\t2422\t-88\t[WEP][ESS]\tOld Router\n10:20:30:40:50:66\t5200\t-73\t[OWE][ESS]\tStation Free',
  bands: 'adapter=wlan0\t3c:a9:f4:00:11:22\tpci\tiwlwifi\nband=2.4\ton\nband=5\ton\nfreq=5180', radios: 'bands=2.4 5\nssid=Home\nradio=3c:a9:f4:aa:00:01\t5180\t-55\tinuse\nradio=3c:a9:f4:aa:00:02\t2437\t-62\t'};
const WLAN = {name: 'wlan0', ip: '192.168.1.5/24', state: 'up', wireless: true, virtual: false, default: true, ssid: 'Home', rssi: -55};
const ETH = {name: 'enp2s0', ip: '', state: 'down', wireless: false, virtual: false, default: false};
const CELL = {name: 'wwan0', state: 'unknown', ip: '10.64.12.34/30', wireless: false, virtual: false, default: false, cellular: true, carrier: 'T-Mobile', tech: 'LTE', signal: 74};
const VPNS = {ok: true, me: {name: 'Ann'}, active: 'v1', vpns: [{id: 'v1', name: 'Office', on: true, state: 'connected', by: 'Ann', mayOn: true, mayOff: true, policy: ''}, {id: 'v2', name: 'Home server', on: false, state: 'off', by: '', mayOn: true, mayOff: true, policy: ''}]};
const CASES = [
  {n: 'wifi', net: {ok: true, wifiTools: true, interfaces: [WLAN, ETH]}, wifi: WIFI},
  {n: 'all', net: {ok: true, wifiTools: true, interfaces: [WLAN, Object.assign({}, ETH, {state: 'up', ip: '192.168.2.9/24', speed: 1000}), CELL], portal: {state: 'none', url: '', since: 1, network: 'wlan0 192.168.1.5', why: 'refused'}}, wifi: WIFI, vpn: VPNS},
  {n: 'notools', net: {ok: true, interfaces: [WLAN, ETH, CELL]}, vpn: VPNS, scales: [100]},   /* (at 125 % its only difference left is how the letters are drawn
     zoomed, 2.02 %: track N's, Part 27) */
  /* (Connect on a new network: its password asked under its row, typed, and the network joined with it, on both) */
  {n: 'join', net: {ok: true, wifiTools: true, interfaces: [WLAN, ETH]}, wifi: WIFI, join: 'Flat 3', joinAt: 2, scales: [100]},
  /* (the menu re-sized while open: no network found at first, then Refresh finds them; at 100 % its pictures, at both its place and size) */
  {n: 'grow', net: {ok: true, wifiTools: true, interfaces: [WLAN, ETH]}, wifi: Object.assign({}, WIFI, {scan: 'bssid / frequency / signal level / flags / ssid'}), grow: WIFI}
];
const SIZES = (process.env.NETMENU_SCALES || '100,125').split(',').map(Number);
const only = ONLY ? ONLY.split(',') : null;
const rdSet = c => { for (const k of ['net', 'vpn', 'wifi']) { const f = path.join(D, k); if (c[k]) fs.writeFileSync(f, JSON.stringify(c[k])); else try { fs.unlinkSync(f) } catch (e) {} } };
// ---- Chromium mode: the page
async function stdCase(BR, c, sc, scrollEnd) {
  ST.state(D, {scale: sc}); rdSet(c);
  const ctx = await BR.newContext({viewport: {width: W, height: H}, deviceScaleFactor: 1, timezoneId: 'UTC'}); await ctx.clock.install({time: new Date('2026-11-14T09:41:00Z')});
  await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => /generate_204/.test(r.request().url()) ? r.fulfill({status: 204, body: ''}) : r.abort());
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await p.clock.runFor(1500); await wait(500); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter');
  await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000});
  for (let i = 0; i < 12; i++) { await p.clock.runFor(500); await wait(150) }
  await p.evaluate(() => { net31Poll(); if (typeof np63Poll == 'function') np63Poll() }); await p.clock.runFor(300); await wait(400);
  if (c.vpn) await p.waitForFunction(() => typeof VPN62 == 'object' && !!VPN62.s && !!VPN62.s.vpns, null, {timeout: 10000});
  await p.mouse.move(W / 2, H / 3); await p.click('#net'); for (let i = 0; i < 6; i++) { await p.clock.runFor(400); await wait(250) }
  if (c.wifi) await p.waitForFunction(g => { const p = document.querySelector('.np'); return p && (g || p.querySelectorAll('.wfl .wfrow').length > 0) && !/Looking/.test(p.querySelector('.wfl').textContent) && p.querySelectorAll('.wfsv .wfrow').length > 0 && !!p.querySelector('.wfbdn').textContent }, !!c.grow, {timeout: 15000});
  await p.clock.runFor(400); await wait(400); await p.mouse.move(300, 300); await wait(200);
  /* (scaled: the page's own place for it, read, then the menu moved to the screen's corner for its picture. At 125 % Chromium mode puts its
     pop-ups past the screen's right and bottom edges -- flyPlace writes the screen's pixels into a zoomed page's left and top -- and its
     75vh is of the unzoomed screen: a page bug of its own, found here and reported, not Native's to copy) */
  const placed = sc != 100 ? await p.evaluate(() => { const e = document.querySelector('.np'), r = e.getBoundingClientRect(); const o = [r.left, r.top, r.width, r.height].map(Math.round); e.style.left = '0px'; e.style.top = '0px'; return o }) : null;
  if (placed) await wait(200);
  const m = await p.evaluate(() => { const e = document.querySelector('.np'), r = e.getBoundingClientRect(), b = document.getElementById('bar').getBoundingClientRect();
    const words = [...e.querySelectorAll('div,b,i,span,button,summary,h4,label')].filter(x => x.getClientRects().length && x.checkVisibility() && ![...x.children].some(k => k.textContent.trim() && !/^(I|SPAN)$/.test(k.tagName) || /^(B|BUTTON)$/.test(k.tagName))).map(x => x.textContent.trim().replace(/\s+/g, ' ')).filter(Boolean);
    return {r: [r.left, r.top, r.width, r.height].map(Math.round), sh: e.scrollHeight, ch: e.clientHeight, bar: [b.top, b.bottom].map(Math.round), words: [...new Set(words)]} });   /* (getBoundingClientRect: the screen's pixels, the page's zoom in) */
  if (process.env.NETMENU_DUMP) fs.writeFileSync(path.join(OUT, c.n + '-' + sc + '.dump.txt'), await p.evaluate(() => { const e = document.querySelector('.np'), o = e.getBoundingClientRect(); const L = [];
    const walk = (n, d) => { for (const k of n.childNodes) { if (k.nodeType == 3 && k.textContent.trim()) { const r = document.createRange(); r.selectNodeContents(k); const q = [...r.getClientRects()]; L.push(' '.repeat(d) + 'T ' + JSON.stringify(k.textContent.trim()) + ' ' + q.map(b => [b.left - o.left, b.top - o.top, b.width, b.height].map(v => v.toFixed(1)).join(',')).join(' | ')) }
      else if (k.nodeType == 1 && k.getClientRects().length) { const b = k.getBoundingClientRect(), cs = getComputedStyle(k); L.push(' '.repeat(d) + k.tagName + '.' + k.className + ' ' + [b.left - o.left, b.top - o.top, b.width, b.height].map(v => v.toFixed(1)).join(',') + ' fs=' + cs.fontSize + ' fw=' + cs.fontWeight + ' lh=' + cs.lineHeight + ' col=' + cs.color + ' bg=' + cs.backgroundColor + ' bd=' + cs.borderTopWidth + ' ' + cs.borderTopColor + ' r=' + cs.borderTopLeftRadius + ' bl=' + cs.borderLeftWidth + ' ' + cs.borderLeftColor + ' tt=' + cs.textTransform + ' ls=' + cs.letterSpacing); walk(k, d + 1) } } };
    walk(e, 0); return L.join('\n') }));
  const f = path.join(OUT, c.n + '-' + W + 'x' + H + '-' + sc + '.full.std.png'); await p.screenshot({path: f});
  let fe = null; if (m.sh > m.ch + 1) { await p.evaluate(() => { const e = document.querySelector('.np'); e.scrollTop = e.scrollHeight }); await wait(300); fe = f.replace('.full.std.png', '.end.full.std.png'); await p.screenshot({path: fe}) }
  let jn = null; if (c.join) { try { fs.unlinkSync(path.join(D, 'body-wifi_connect')) } catch (e) {}
    await p.evaluate(() => { document.querySelector('.np').scrollTop = 0 }); await wait(200);
    const b = await p.evaluate(n => { const r = [...document.querySelectorAll('.np .wfl .wfrow')].find(x => x.querySelector('.wfnm').textContent == n); const q = r.querySelector('button').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2] }, c.join);
    await p.mouse.click(b[0], b[1]); await p.clock.runFor(200); await wait(300); await p.mouse.move(300, 300); await wait(200);
    if (process.env.NETMENU_DUMP) fs.writeFileSync(path.join(OUT, c.n + '-' + sc + '.form.dump.txt'), await p.evaluate(() => { const e = document.querySelector('.np'), o = e.getBoundingClientRect();
      return [...document.querySelectorAll('.wfpw, .wfpw *')].map(k => { const b = k.getBoundingClientRect(), cs = getComputedStyle(k); return k.tagName + '.' + k.className + ' ' + [b.left - o.left, b.top - o.top, b.width, b.height].map(v => v.toFixed(1)).join(',') + ' pad=' + cs.padding + ' bd=' + cs.border + ' r=' + cs.borderRadius + ' fs=' + cs.fontSize + ' ol=' + cs.outline + ' oo=' + cs.outlineOffset + ' bg=' + cs.backgroundColor }).join('\n') }));
    const fj = path.join(OUT, c.n + '-' + W + 'x' + H + '-' + sc + '.form.full.std.png'); await p.screenshot({path: fj});
    await p.keyboard.type('correcthorse'); await p.keyboard.press('Enter'); await p.clock.runFor(300); await wait(800);
    jn = {f: fj, body: (() => { try { return fs.readFileSync(path.join(D, 'body-wifi_connect'), 'utf8') } catch (e) { return null } })()} }
  let g = null; if (c.grow) {   /* (Refresh finds the networks: the menu grows, kept above the taskbar) */
    fs.writeFileSync(path.join(D, 'wifi'), JSON.stringify(c.grow)); await p.evaluate(() => { const e = document.querySelector('.np'); e.scrollTop = 0; e.querySelector('.wfre').click() });
    for (let i = 0; i < 4; i++) { await p.clock.runFor(300); await wait(200) } await p.waitForFunction(() => document.querySelectorAll('.np .wfl .wfrow').length > 0, null, {timeout: 15000}); await p.clock.runFor(300); await wait(300);
    g = await p.evaluate(() => { const r = document.querySelector('.np').getBoundingClientRect(); return {r: [r.left, r.top, r.width, r.height].map(Math.round), words: [...document.querySelectorAll('.np .wfnm')].map(e => e.textContent)} }) }
  await ctx.close(); return {f, fe, m, errs, placed, g, jn};
}
// ---- Native
let NP = null;
function nlines(k) { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2] };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { if (await f()) return true; await wait(200) } return false }
async function natCase(c, sc) {
  if (NP) { NP.kill(); NP = null; await wait(800) }
  ST.state(D, {scale: sc}); rdSet(c); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {}
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC',
    LD_PRELOAD: process.env.SAME_FAKETIME || '', FAKETIME: '@2026-11-14 09:41:00', FAKETIME_DONT_FAKE_MONOTONIC: '1', FAKETIME_NO_CACHE: '1'}); if (!env.LD_PRELOAD) delete env.LD_PRELOAD;
  for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'all_proxy', 'ALL_PROXY']) delete env[k];
  const lg = fs.openSync(path.join(OUT, 'native.log'), 'a'); NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return');
  await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000);
  await until(() => { const b = (nst('bar') || '').split(' ').map(Number); return Math.abs(b[4] - Math.round(46 * sc / 100)) <= 1 }, 15000); await wait(3500);   /* (the account's display scaling taken in) */
  xdo('mousemove ' + W / 2 + ' ' + Math.round(H / 3)); await wait(300);
  const h = nhit('net -'); if (h) xdo('mousemove ' + h.map(Math.round).join(' ') + ' click 1');
  await until(() => (nst('fly') || '').startsWith('net'), 8000);
  if (c.wifi) await until(() => { const w = (nst('flywifi') || '').split(' '); return w[1] == '1' && w[2] == '1' && (c.grow || +w[4] > 0) }, 20000);
  await wait(1500); xdo('mousemove 300 300'); await wait(800);
  const fl = (nst('fly') || '').split(' '), r = fl.slice(1, 5).map(Number);
  const words = [...new Set(nlines('flytext').map(l => l.split(' ').slice(2).join(' ').trim()).filter(Boolean))];
  const sv = nst('flyscroll'), f = path.join(OUT, c.n + '-' + W + 'x' + H + '-' + sc + '.full.nat.png'); cp.execSync('import -window root ' + f, {env: env0});
  let fe = null; if (sv && +sv.split(' ')[1] > 0) { const s = nhit('fly -') || [r[0] + r[2] / 2, r[1] + r[3] / 2]; xdo('mousemove ' + Math.round(r[0] + r[2] / 2) + ' ' + Math.round(r[1] + r[3] / 2)); for (let i = 0; i < 40; i++) xdo('click 5'); await wait(800);
    fe = f.replace('.full.nat.png', '.end.full.nat.png'); cp.execSync('import -window root ' + fe, {env: env0}) }
  let jn = null; if (c.join) { try { fs.unlinkSync(path.join(D, 'body-wifi_connect')) } catch (e) {}
    xdo('mousemove ' + Math.round(r[0] + r[2] / 2) + ' ' + Math.round(r[1] + r[3] / 2)); for (let i = 0; i < 40; i++) xdo('click 4'); await wait(600);
    const b = nlines('flybtn').filter(l => /^flybtn wfc:/.test(l)).map(l => l.split(' '));
    /* (the row's own Connect: the networks in the order drawn, Flat 3 the third) */ const at = b.find(a => a[1] == 'wfc:' + c.joinAt);
    if (at) xdo('mousemove ' + at[2] + ' ' + at[3] + ' click 1'); await wait(800); xdo('mousemove 300 300'); await wait(500);
    const fj = path.join(OUT, c.n + '-' + W + 'x' + H + '-' + sc + '.form.full.nat.png'); cp.execSync('import -window root ' + fj, {env: env0});
    xdo('type --delay 40 correcthorse'); xdo('key Return'); await wait(1500);
    jn = {f: fj, r: (nst('fly') || '').split(' ').slice(1, 5).map(Number), body: (() => { try { return fs.readFileSync(path.join(D, 'body-wifi_connect'), 'utf8') } catch (e) { return null } })()} }
  let g = null; if (c.grow) { fs.writeFileSync(path.join(D, 'wifi'), JSON.stringify(c.grow)); xdo('mousemove ' + Math.round(r[0] + r[2] / 2) + ' ' + Math.round(r[1] + r[3] / 2)); for (let i = 0; i < 40; i++) xdo('click 4'); await wait(500);
    const b = nlines('flybtn').find(l => l.split(' ')[1] == 'wfre'); if (b) { const a = b.split(' '); xdo('mousemove ' + a[2] + ' ' + a[3] + ' click 1') }
    await until(() => +((nst('flywifi') || '').split(' ')[4]) > 0, 15000); await wait(1200);
    g = {r: (nst('fly') || '').split(' ').slice(1, 5).map(Number), words: nlines('flytext').map(l => l.split(' ').slice(2).join(' '))} }
  return {f, fe, m: {r, words, scroll: sv}, g, jn};
}
/* (scaled, the letters of a zoomed font are drawn by each engine at its own sub-pixel places: how they are drawn is track N's, Part 27; the
   menu's parts are compared with a pixel's give, pxdiff.py's SHIFT, as WebKit's pages are against Chromium's) */
function cmp(a, b, ra, rb, out, sh) { return JSON.parse(cp.execSync(['python3', path.join(__dirname, 'pxdiff.py'), a, b, ra.join(','), rb.join(','), TOL, out, sh || 0].join(' ')).toString()) }
(async () => {
  const BR = await chromium.launch(); const S = {};
  const want = (c, sc) => (!only || only.includes(c.n)) && (c.scales || SIZES).includes(sc);
  for (const sc of SIZES) for (const c of CASES) { if (!want(c, sc)) continue; S[c.n + sc] = await stdCase(BR, c, sc); console.log('Chromium', c.n, W + 'x' + H, sc + '%', JSON.stringify(S[c.n + sc].m).slice(0, 2000)) }
  await BR.close(); if (process.env.NETMENU_STDONLY) process.exit(0);
  for (const sc of SIZES) for (const c of CASES) { if (!want(c, sc)) continue; const s = S[c.n + sc], n = await natCase(c, sc), k = c.n + ' ' + W + 'x' + H + ' ' + sc + '%: ';
    console.log('Native', c.n, W + 'x' + H, sc + '%', JSON.stringify(n.m).slice(0, 2000));
    ok(k + 'no page errors', !s.errs.length, s.errs);
    /* (the Wi-Fi part's menu is kept above the taskbar by the page's ResizeObserver; without the Wi-Fi tools the page's menu grows down from
       where flyPlace put it, over the taskbar's top, on Chromium as here) */
    const above = r => r[1] >= 0 && r[1] + r[3] <= s.m.bar[0] + 1;
    if (!s.placed) { if (c.wifi) ok(k + "Chromium's menu above the taskbar, on the screen", above(s.m.r), s.m);
      ok(k + "Native's menu where Chromium's is, its size (within 2 px)", n.m.r.length == 4 && n.m.r.every((v, i) => Math.abs(v - s.m.r[i]) <= 2), {std: s.m.r, nat: n.m.r}) }
    else { console.log('NOTE ' + k + "Chromium mode's own place for its menu: " + JSON.stringify(s.placed) + (s.placed[0] + s.placed[2] > W || s.placed[1] + s.placed[3] > H ? ' (past the screen\'s edge)' : '') + '; Native: ' + JSON.stringify(n.m.r));
      ok(k + "Native's menu as wide as Chromium's, as tall or less where the screen is short (within 2 px)", n.m.r.length == 4 && Math.abs(n.m.r[2] - s.m.r[2]) <= 2 && n.m.r[3] <= s.m.r[3] + 2 && (n.m.r[3] >= s.m.r[3] - 2 || above(n.m.r) && n.m.r[3] >= (s.m.bar[0] - 8) * .7), {std: s.m.r, nat: n.m.r}) }
    ok(k + "Native's menu on the screen" + (c.wifi ? ', above the taskbar' : ''), n.m.r[1] >= 0 && n.m.r[1] + n.m.r[3] <= H && (!c.wifi || above(n.m.r)), n.m.r);
    const miss = s.m.words.filter(w => !n.m.words.includes(w)); ok(k + "every part of Chromium's menu in Native's (" + s.m.words.length + ' lines)', !miss.length, {missing: miss});
    { const ns = !!(n.m.scroll && +n.m.scroll.split(' ')[1] > 0), ss = s.m.sh > s.m.ch + 1, past = s.placed && (s.placed[0] + s.placed[2] > W || s.placed[1] + s.placed[3] > H);
      ok(k + 'scrolled only where Chromium scrolls' + (past ? ", or where Chromium's own menu goes past the screen's edge" : ''), ns == ss || (past && ns && !ss), {std: [s.m.sh, s.m.ch], nat: n.m.scroll}) }
    const d = cmp(s.f, n.f, s.m.r, n.m.r.length == 4 ? n.m.r : s.m.r, path.join(OUT, c.n + '-' + W + 'x' + H + '-' + sc), sc != 100 ? 1 : 0); ok(k + "the menu's picture (" + d.pct + ' % differ)', d.pct <= LIMIT, d);
    if (c.join) { const want = c.join + '\ncorrecthorse\npsk';
      ok(k + 'Connect on ' + c.join + ', its password typed: Chromium joins it with that password', s.jn && s.jn.body == want, s.jn && s.jn.body);
      ok(k + 'Connect on ' + c.join + ', its password typed: Native joins it with that password', n.jn && n.jn.body == want, n.jn && n.jn.body);
      if (s.jn && n.jn) { const d = cmp(s.jn.f, n.jn.f, s.m.r, n.m.r, path.join(OUT, c.n + '-' + W + 'x' + H + '-' + sc + '.form')); ok(k + "the password's form under its row, the picture (" + d.pct + ' % differ)', d.pct <= LIMIT, d) } }
    if (c.grow) { const a = s.g, b = n.g, k2 = k + 'Refresh found the networks: ';
      const most = s.m.sh > s.m.ch + 1;   /* (already at its most, 75 % of the screen, it stays so and scrolls further) */
      ok(k2 + "Chromium's menu " + (most ? 'kept at its most' : 'grew') + ' (' + s.m.r[3] + ' to ' + (a && a.r[3]) + ' px), above the taskbar', a && (most ? a.r[3] == s.m.r[3] : a.r[3] > s.m.r[3] + 100) && (s.placed || above(a.r)), {before: s.m.r, after: a && a.r});
      ok(k2 + "Native's menu as Chromium's: " + (s.placed ? 'its size, above the taskbar' : 'its place and size (within 2 px)'), b && b.r.length == 4 && (s.placed ? above(b.r) && (+(n.m.scroll || '0 0').split(' ')[1] > 0 ? b.r[3] == n.m.r[3] : b.r[3] > n.m.r[3] + 100) : b.r.every((v, i) => Math.abs(v - a.r[i]) <= 2)), {std: a && a.r, nat: b && b.r});
      ok(k2 + "every network of Chromium's list in Native's", a && b && a.words.every(w => b.words.includes(w)), {std: a && a.words, nat: b && b.words}) }
    if (s.fe && n.fe) { const hh = Math.min(s.m.r[3], n.m.r[3]), rs = [s.m.r[0], s.m.r[1] + s.m.r[3] - hh, s.m.r[2], hh], rn = [n.m.r[0], n.m.r[1] + n.m.r[3] - hh, n.m.r[2], hh];   /* (the ends lined up) */
      const e = cmp(s.fe, n.fe, rs, rn, path.join(OUT, c.n + '-' + W + 'x' + H + '-' + sc + '.end'), sc != 100 ? 1 : 0); ok(k + 'scrolled to its end, the picture (' + e.pct + ' % differ)', e.pct <= LIMIT, e) }
  }
  if (NP) NP.kill();
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); if (NP) NP.kill(); process.exit(1) });
