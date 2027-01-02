// 1.6.4 (docs/plan-1.6.4.md Part 25; the owner's Vivobook, 2026-12-21, r2026122104: every "Add files" chooser closed by itself). On
// Native each window is a page of its own, sharing the account's storage; rudolfd keeps a copy of it (lsync), and a window's page
// starts from that copy: when the copy is ahead, it took every value of the copy and removed every key the copy lacked -- so what
// another window wrote in the 1.5 s before (not sent yet) was lost. Real rudolf-native, real WebKit, same_rd.py's copy (DIR/ls.json):
//   1. a window writes a new key and opens another at once, the copy ahead: the new window sees it, and the copy has it within 3 s
//   2. a changed key and a deleted one, the same way: the new value stays, the deleted key does not come back
//   3. a key changed in the copy alone (as the native Settings and Task Manager write it), no window having changed it: the next
//      window takes the copy's value, as before
//   4. a window that never sends (died or hung before its send) after writing: the next window to start keeps the key and sends it
//   5. two windows writing different keys at the same moment: every key reaches the copy (1.6.5: three times, the stand-in's saves overlapping)
//   6. the marks (__rudolf_ls_d:KEY) are never stored in the copy, and none is left once everything is sent
// (The accounts' record, always the copy's: shell2/fresh164acct_t.js. rudolfd refusing a mark: host/lsyncget163_t.sh.)
// Run by same_t.sh: SAME_SCRIPT=lsrace164_t.js SAME_PORT=8764 SAME_DSP=:94 sh same_t.sh OUT
const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT;
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw;
const ST = require('./same_state.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'});
const xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
fs.mkdirSync(OUT, {recursive: true});
let NP = null, TEV = null;
function nlines(k) { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2] };
const mrow = k => { const l = nlines('mrow').find(x => x.split(' ')[1] == k); if (!l) return null; const a = l.split(' ').slice(2).map(Number); return [a[0] + 40, a[1] + a[3] / 2] };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { if (await f()) return true; await wait(200) } return false }
const nclick = (c, b) => { if (c) xdo('mousemove ' + Math.round(c[0]) + ' ' + Math.round(c[1]) + ' click ' + (b || 1)) };
async function menuOpen() { if (nst('menu') != '1') nclick(nhit('start -')); return until(() => nst('menu') == '1' && nlines('mrow').length > 5, 8000) }
async function menuRow(k) { if (!await menuOpen()) return null; const r0 = nlines('mrow')[0].split(' ').slice(2).map(Number);
  for (let i = 0; i < 40 && !mrow(k); i++) { xdo('mousemove ' + (r0[0] + 60) + ' ' + (r0[1] + 100) + ' click 5'); await wait(150) } return mrow(k) }
function TEVAL() { if (!TEV) { TEV = path.join(D, 'teval'); try { fs.unlinkSync(TEV) } catch (e) {} cp.execSync('mkfifo ' + TEV) } return TEV }
async function neval(k, js, ms) {
  const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR | fs.constants.O_NONBLOCK); fs.writeSync(fd, k + ' ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd);
  await until(() => got().length > n0, ms || 8000); const r = got()[n0]; return r == null ? null : r.slice(k.length + 1);
}
const client = k => nlines('client').find(x => new RegExp(' app=' + k + ' ').test(x));
const exs = () => nlines('client').filter(x => / app=explorer /.test(x));
/* rudolfd's copy: read, and put ahead of the pages' own (as the native Settings, Task Manager, the title bar and rudolfd's holds do) */
const LSF = path.join(D, 'ls.json'), copy = () => { try { return JSON.parse(fs.readFileSync(LSF, 'utf8')) } catch (e) { return {} } };
/* (1.6.5, Part 16 item 8: through the stand-in rudolfd, under the lock its saves take, as the native Settings' writes go through rudolfd's;
   until then the test wrote the file itself, and a window's save landing between its read and its write was lost) */
function ahead(set) { return new Promise(res => { const b = JSON.stringify({set: set || {}}); const q = require('http').request(BASE + '/api/lsync?ahead=1', {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same', 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b)}}, s => { s.resume(); s.on('end', res) }); q.on('error', res); q.end(b) }) }
const inCopy = k => (copy().data || {})[k];
const ready = v => v == null || v == 'NO WINDOW' || v === 'ERROR' ? null : v;   /* (a window still starting answers NO WINDOW; a page not loaded yet, ERROR) */
const GET = k => `(()=>{const v=localStorage.getItem('${k}');return v==null?'<null>':v})()`;
/* (1.6.5: a window is there, and listed as a client, before its page has loaded: the page answers only once its scripts are ready. Asked
   until it says 1, so the first JS runs in the page itself and not in nothing) */
async function pgReady(k, expr, ms) {
  return until(async () => (await neval(k, `(()=>{try{return (${expr})?'1':'0'}catch(e){return '0'}})()`, 2500)) === '1', ms || 30000)
}
const PAGE_READY = "typeof oaPost==='function'&&typeof __rudolfLsFlush==='function'";
async function closeEx() { for (let i = 0; i < 4 && exs().length; i++) { await pgReady('explorer', PAGE_READY, 8000); await neval('explorer', "(()=>{oaPost({op:'close'});return 1})()", 3000); await until(() => !exs().length, 5000) } return !exs().length }
/* a new File Explorer window opened by WHO, right after JS ran there; then the value of each key, read in the new window */
async function openRead(who, js, keys) {
  await closeEx();
  await pgReady(who, PAGE_READY);
  await neval(who, `(()=>{${js};oaPost({op:'open',app:'explorer'});return 1})()`, 3000);
  if (!await until(() => exs().length, 20000)) return {win: 'none'};
  await pgReady('explorer', PAGE_READY);
  const r = {}; for (const k of keys) { let v = null; for (let i = 0; i < 30 && v == null; i++) { v = ready(await neval('explorer', GET(k), 1500)); if (v == null) await wait(300) } r[k] = v } return r }
async function native() {
  ST.state(D, {}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {}
  fs.writeFileSync(path.join(D, 'engine'), 'native');   /* (same_rd.py: the pages told they are Native's, so each sends only its own changes, as on the Vivobook) */
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEVAL(), LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'});
  const lg = fs.openSync(path.join(OUT, 'native.log'), 'a'); NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return');
  await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(3000);
  for (let i = 0; i < 3; i++) { const r = await menuRow('paint'); if (!r) { await wait(800); continue } nclick(r); if (await until(() => client('paint'), 12000)) break }
  await pgReady('paint', PAGE_READY);   /* (1.6.5: the window is listed before its page has loaded; the first JS was lost) */
  // 1. a new key
  await ahead(); let r = await openRead('paint', "localStorage.setItem('lsr:new','v1')", ['lsr:new']);
  await until(() => inCopy('lsr:new') == 'v1', 3000);
  ok('1. a key written as another window opens, the copy ahead: the new window has it, and so does the copy', r['lsr:new'] == 'v1' && inCopy('lsr:new') == 'v1', {r, copy: inCopy('lsr:new')});
  // 2. a changed key and a deleted one
  await neval('paint', "(()=>{localStorage.setItem('lsr:chg','old');localStorage.setItem('lsr:del','x');window.__rudolfLsFlush&&__rudolfLsFlush();return 1})()");
  await until(() => inCopy('lsr:chg') == 'old' && inCopy('lsr:del') == 'x', 5000);
  await ahead(); r = await openRead('paint', "localStorage.setItem('lsr:chg','new');localStorage.removeItem('lsr:del')", ['lsr:chg', 'lsr:del']);
  await until(() => inCopy('lsr:chg') == 'new' && inCopy('lsr:del') === undefined, 3000);
  ok('2. a changed key and a deleted one: the new value stays, the deleted key does not come back (in the window and the copy)',
    r['lsr:chg'] == 'new' && r['lsr:del'] == '<null>' && inCopy('lsr:chg') == 'new' && inCopy('lsr:del') === undefined, {r, chg: inCopy('lsr:chg'), del: inCopy('lsr:del')});
  // 3. the copy's own change (the native Settings' way), no window having changed the key
  await wait(2000); await ahead({'lsr:set': 'fromSettings', 'lsr:chg': 'settings-too'}); r = await openRead('paint', '0', ['lsr:set', 'lsr:chg']);
  ok('3. keys changed in the copy alone (as the native Settings writes them): the next window takes the copy\'s values', r['lsr:set'] == 'fromSettings' && r['lsr:chg'] == 'settings-too', r);
  // 5. two windows writing at the same moment (Paint and the File Explorer just opened)
  //    (1.6.5, Part 16 item 8: three rounds, the stand-in rudolfd waiting 0.4 s between reading the copy and writing it, so the sends
  //    always overlap there: the stand-in's own loss, which failed this case now and then on GitHub, shows every time if it comes back)
  fs.writeFileSync(path.join(D, 'lsdelay'), '0.4'); let all5 = true, got5 = [];
  for (let rnd = 0; rnd < 3; rnd++) {
    const burst = p => `(()=>{for(let i=0;i<25;i++)localStorage.setItem('lsr:${p}'+i,'${p}${rnd}.'+i);window.__rudolfLsFlush&&__rudolfLsFlush();return 1})()`;
    await Promise.all([neval('paint', burst('a')), neval('explorer', burst('b'))]);
    const all = () => { const d = copy().data || {}; for (let i = 0; i < 25; i++) if (d['lsr:a' + i] != 'a' + rnd + '.' + i || d['lsr:b' + i] != 'b' + rnd + '.' + i) return false; return true };
    await until(all, 8000); const d = copy().data || {}; got5.push(Object.keys(d).filter(k => /^lsr:[ab]/.test(k) && d[k].indexOf(k[4] + rnd + '.') == 0).length); all5 = all5 && all() }
  try { fs.unlinkSync(path.join(D, 'lsdelay')) } catch (e) {}
  ok('5. two windows writing 25 keys each at the same moment, three times, the saves overlapping: all 50 reach the copy each time', all5, got5);
  // 4. a window that never sends (it died, or hung, before its 1.5 s): Paint's sends to rudolfd never leave it from here on; it writes a
  //    key, and 2 s later (its send due and lost) the portal's page opens File Explorer, the copy ahead
  await wait(2000); await closeEx();
  await neval('paint', "(()=>{const f=window.fetch;window.fetch=(u,o)=>/lsync/.test(String(u))?new Promise(()=>{}):f(u,o);localStorage.setItem('lsr:hung','h');return 1})()", 3000);
  await wait(2000); await ahead(); await pgReady('do-portal', "typeof oaPost==='function'", 10000); await neval('do-portal', "(()=>{oaPost({op:'open',app:'explorer'});return 1})()", 3000);
  await until(() => exs().length, 20000); let hv = null; for (let i = 0; i < 30 && hv == null; i++) { hv = ready(await neval('explorer', GET('lsr:hung'), 1500)); if (hv == null) await wait(300) }
  await until(() => inCopy('lsr:hung') == 'h', 4000);
  const g4 = await neval('explorer', "(()=>{const e=document.getElementById('rudolf-ls');let L={};try{L=JSON.parse(e.textContent)}catch(x){}return JSON.stringify({emb:L.gen,hasH:L.data&&L.data['lsr:hung'],loc:localStorage.getItem('__rudolf_ls_gen'),pk:String(window.fetch).slice(0,40)})})()");
  const g4p = await neval('paint', "String(window.fetch).slice(0,60)");
  ok('4. a window that never sends after writing: the next window keeps the key and sends it', hv == 'h' && inCopy('lsr:hung') == 'h', {hv, copy: inCopy('lsr:hung'), g4, g4p, cg: copy().gen});
  // 6. no mark in the copy
  const marks = Object.keys(copy().data || {}).filter(k => /^__rudolf_ls_/.test(k));
  let left = null; await until(async () => (left = await neval('explorer', "Object.keys(localStorage).filter(k=>k.startsWith('__rudolf_ls_d:')).join(',')", 3000)) === '', 6000);
  ok('6. the marks are never stored in rudolfd\'s copy, and none is left in the storage once everything is sent', !marks.length && left === '', {marks, left});
  NP.kill(); NP = null;
}
(async () => { try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  const n = R.filter(x => x).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1) })();
