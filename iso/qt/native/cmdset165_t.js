// 1.6.5 (docs/plan-1.6.5.md Part 7, item 1) on the native desktop: the Command Prompt's SETTINGS [words] as Chromium mode has it
// (iso/qt/shell2/cmdset165_t.js). There the Terminal is a page in a window of its own and Settings and Personalize are programs (rudolf-settings), so the
// page and the row's number go through the shell: to a new window and to one that is open; the row lit; unapplied changes asked about first, as a click on
// the page's name does; and a number that is no row's, or anything else, is a page or nothing.
// Also WIFI LIST and ACCOUNT LIST (item 2's reads).
// Run by same_t.sh, with the built rudolf-settings in SET_BIN (else built here):   SAME_SCRIPT=cmdset165_t.js SAME_PORT=8862 SAME_DSP=:112 sh same_t.sh OUT
const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT, ROOT = path.join(__dirname, '../../..');
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8', NO_AT_BRIDGE: '1'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true}); const APPS = path.join(D, 'apps'), SF = path.join(D, 'set'); fs.mkdirSync(APPS, {recursive: true});
if (process.env.SET_BIN) fs.copyFileSync(process.env.SET_BIN, path.join(APPS, 'rudolf-settings')); else cp.execSync(`sh ${ROOT}/iso/sys/ui/build.sh ${D}/ui ${APPS}/rudolf-settings settings`, {stdio: ['ignore', 'ignore', 'inherit']});
fs.chmodSync(path.join(APPS, 'rudolf-settings'), 0o755); fs.copyFileSync(path.join(APPS, 'rudolf-settings'), path.join(APPS, 'rudolf-personalize')); fs.chmodSync(path.join(APPS, 'rudolf-personalize'), 0o755);
const TEV = path.join(D, 'teval'), lines = f => { try { return fs.readFileSync(f, 'utf8').split('\n') } catch (e) { return [] } };
const nlines = k => lines(path.join(D, 'state')).filter(x => x.startsWith(k + ' ')), nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null }, sst = k => { const l = lines(SF).find(x => x.startsWith(k + ' ')); return l ? l.slice(k.length + 1) : null };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 15000)) { const r = await f(); if (r) return r; await wait(150) } return null }
async function ev(js, ms) { const o = TEV + '.out', got = () => lines(o).filter(x => x.startsWith('terminal ')), n0 = got().length; const fd = fs.openSync(TEV, fs.constants.O_RDWR); fs.writeSync(fd, 'terminal ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd); await until(() => got().length > n0, ms || 8000); const r = got()[n0]; return r == null ? null : r.slice(9) }
const shot = n => cp.execSync('import -window root ' + path.join(OUT, n), {env: env0});
const wins = n => nlines('client').filter(x => x.includes(' app=' + n + ' ')).map(x => x.split(' ')[1]), shut = async n => { if (wins(n).length) { xdo('key alt+F4'); await until(() => !wins(n).length, 6000) } ok('(' + n + ' closed by Alt+F4)', !wins(n).length); fs.rmSync(SF, {force: true}); await wait(600) };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(-4).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2].map(Math.round) };
// a line typed at the prompt, and what it printed
const T = "OA.main.term.cur().P", run = async (c, ms) => { await ev(`(()=>{const P=${T};P.term.querySelector('.o').textContent='';P.input.value=${JSON.stringify(c)};P.input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));return 1})()`); await wait(ms || 400); return (await ev(`encodeURIComponent(${T}.term.querySelector('.o').textContent)`).then(decodeURIComponent)).split('\n').slice(1).join('\n').trim() };
const num = (k, t) => ev(`String(ssAll(setSec()).filter(e=>!e.page&&e.k=='${k}'&&e.t=='${t}').map(ssAt)[0])`), shows = (sec, hit) => until(() => lines(SF).includes('page ' + sec) && (!hit || sst('hit') == hit), 12000);
(async () => {
  let NP = null; try {
    ST.state(D, {}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} cp.execSync('mkfifo ' + TEV);
    const lg = fs.openSync(path.join(OUT, 'native.log'), 'w'), env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEV, RUDOLF_NATIVE_APPS_DIR: APPS, RUDOLF_SET_STATE: SF, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'});
    NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
    await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(4000);
    xdo('mousemove ' + nhit('start -').join(' ') + ' click 3'); await until(() => nlines('cmenu').length, 8000); await wait(300); const mi = nlines('cmitem').find(x => x.endsWith('|Command Prompt')); xdo('mousemove ' + mi.split(' ').slice(1, 3).join(' ') + ' click 1');
    const up = await until(async () => /cmd/.test(await ev("String(OA.main&&OA.main.term&&OA.main.term.cur()&&OA.main.term.cur().kind)", 3000) || ''), 40000);
    ok('the Terminal opens with a Command Prompt', up, nlines('client')); await wait(1500);
    xdo("type --delay 40 'settings bluetooth'"); xdo('key Return'); ok('1. typed with real keys: Settings, the native program, at Bluetooth', await shows('bt') && wins('settings').length == 1, [lines(SF).slice(0, 8), wins('settings')]); await wait(800); shot('bt.png');
    const row = await num('sys', 'Time zone'); let o = await run('SETTINGS time zone');
    ok('2. one setting, Settings open already: its page in the same window, the row lit (' + row + ')', /^Opening Settings › System Settings › /.test(o) && await shows('sys', 'Time zone') && wins('settings').length == 1, {o, h: sst('hit'), w: wins('settings')}); await wait(500); shot('row-open.png');
    await shut('settings');
    o = await run('SETTINGS time zone'); ok('3. the same with no Settings open: a new one, the row lit', /^Opening/.test(o) && await shows('sys', 'Time zone'), {o, h: sst('hit'), s: lines(SF).slice(0, 12)}); await wait(500); shot('row-new.png');
    o = await run('SETTINGS clock'); const L = o.split('\n'), i = L.findIndex(x => /System Settings › .* › Internet time$/.test(x)); ok('4. several: the list, nothing opened by it', /Type a number/.test(L[0]) && i > 0 && sst('hit') != 'Internet time', o);
    await run(String(i)); ok('5. ...and its number: that row', await shows('sys', 'Internet time'), sst('hit'));
    await shut('settings');
    o = await run('SETTINGS transition speed'); ok('6. a setting of Personalize: its own window, the row lit', /^Opening Personalize/.test(o) && await shows('colors', 'Transition speed') && wins('personalize').length == 1 && !wins('settings').length, {o, h: sst('hit'), p: wins('personalize')}); await wait(500); shot('personalize.png');
    await shut('personalize');
    o = await run('SETTINGS'); ok('7. SETTINGS alone: Settings at its first page, nothing said', !o && await shows('disp') && wins('settings').length == 1, {o, w: wins('settings')});
    for (const bad of ['sys.999', 'nope.1', 'sys.1x', 'sys.', '.1', 'sys.-1', 'sys.00000000001']) { await ev(`(settings(${JSON.stringify(bad)}),1)`); await wait(350) }
    ok('8. a number that is no row, or no number: the page or nothing, and Settings goes on', wins('settings').length == 1 && await (async () => { await run('SETTINGS bluetooth'); return shows('bt') })(), lines(SF).slice(0, 8));
    // what only reads (item 2), as in Chromium mode (iso/qt/shell2/cmdread165_t.js): the same page, in its own window, with the native engine's own fetch
    fs.writeFileSync(path.join(D, 'net'), JSON.stringify({ok: true, wifiTools: true, interfaces: [{name: 'wlan0', ip: '192.0.2.7/24', state: 'up', wireless: true, virtual: false, default: true, ssid: 'Home', rssi: -55}]}));
    fs.writeFileSync(path.join(D, 'wifi'), JSON.stringify({'wifi/status': {ok: true, raw: 'wpa_state=COMPLETED\nssid=Home\nsaved=0\tHome\tany\t[CURRENT]'}, 'wifi/scan': {ok: true, raw: 'bssid\n02:00:00:00:00:02\t5180\t-50\t[WPA2-PSK-CCMP][ESS]\tHome\n02:00:00:00:00:03\t2437\t-60\t[ESS]\tCafe\\nx'}}));
    await shut('settings'); const idle = () => until(async () => await ev(`String(${T}.input.disabled)`) == 'false', 15000);
    await run('WIFI LIST', 200); await idle(); o = (await ev(`encodeURIComponent(${T}.term.querySelector('.o').textContent)`).then(decodeURIComponent)).split('\n').slice(2).join('\n').trimEnd(); shot('wifi.png');
    ok('9. WIFI LIST: the networks, the one in use first', /^ {2}■■■■ {2}Home +WPA2 +5 GHz +Connected\n {2}■■■□ {2}Cafe\ufffdx +No password +2\.4 GHz$/.test(o), o);
    o = await run('ACCOUNT LIST'); await idle(); ok('10. ACCOUNT LIST: this account, marked', /^ *Ann +Admin +\(you\)$/m.test(o), o);
    o = await run('FIREWALL OFF'); ok('11. what changes something is not there: the page of Settings named', /^Usage: FIREWALL STATUS\nThe rest is in Settings\. Type: SETTINGS Security Settings$/.test(o), o);
    ok('12. Settings never stopped by itself', !/Segmentation|CRITICAL|stopped/.test(fs.readFileSync(path.join(OUT, 'native.log'), 'utf8')), fs.readFileSync(path.join(OUT, 'native.log'), 'utf8').slice(-600));
  } catch (e) { ok('the steps ran', 0, e.stack) }
  if (NP) NP.kill(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
