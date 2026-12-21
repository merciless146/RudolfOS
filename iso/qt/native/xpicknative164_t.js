// 1.6.4 (the owner's Vivobook, 2026-12-20: ChatGPT's "Add files" in Oracle on the native desktop opened a plain File Explorer some 15 s
// later, whose double-click opened the picture instead of choosing it). On Native the chooser is a window of its own (xpick63.js
// xpickNativeOpen: #app=explorer&file=@pick:ID) whose page starts its app only once the account's folders are read -- seconds on a
// home of 200,000 files -- and when it found no question then it became an ordinary File Explorer after a 6 s wait. Real
// rudolf-native, real WebKit:
//   1. asked from an app's page: the window is the chooser ("Choose for site.test"), at once
//   2. asked from the portal's hidden page (as a website's and a Linux app's are): the same
//   3. the question comes 2.5 s after its window was asked for: still the chooser, never a plain File Explorer
//   4. the question never comes: the window closes by itself within about 6 s, answers "cancelled" (so nothing waits for ever),
//      is never a plain File Explorer, and says why in the log
//   5. Enter on a picture in the chooser chooses it: the asker gets that picture's path, and the window closes
//   6. rudolfd's copy of the storage is newer than the pages' own (r2026122104 on the Vivobook): still the chooser, and its answer arrives
// Run by same_t.sh: SAME_SCRIPT=xpicknative164_t.js SAME_PORT=8762 SAME_DSP=:92 sh same_t.sh OUT
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT;
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw;
const ST = require('./same_state.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'});
const xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
fs.mkdirSync(OUT, {recursive: true});
/* ---- Native */
let NP = null, TEV = null;
function nlines(k) { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2] };
const mrow = k => { const l = nlines('mrow').find(x => x.split(' ')[1] == k); if (!l) return null; const a = l.split(' ').slice(2).map(Number); return [a[0] + 40, a[1] + a[3] / 2] };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { if (await f()) return true; await wait(200) } return false }
const nclick = (c, b) => { if (c) xdo('mousemove ' + Math.round(c[0]) + ' ' + Math.round(c[1]) + ' click ' + (b || 1)) };
async function menuOpen() { if (nst('menu') != '1') nclick(nhit('start -')); return until(() => nst('menu') == '1' && nlines('mrow').length > 5, 6000) }
async function menuRow(k) { await menuOpen(); const r0 = nlines('mrow')[0].split(' ').slice(2).map(Number);
  for (let i = 0; i < 40 && !mrow(k); i++) { xdo('mousemove ' + (r0[0] + 60) + ' ' + (r0[1] + 100) + ' click 5'); await wait(150) } return mrow(k) }
function TEVAL() { if (!TEV) { TEV = path.join(D, 'teval'); try { fs.unlinkSync(TEV) } catch (e) {} cp.execSync('mkfifo ' + TEV) } return TEV }
async function neval(k, js) {
  const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR | fs.constants.O_NONBLOCK); fs.writeSync(fd, k + ' ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd);
  await until(() => got().length > n0, 8000); const r = got()[n0]; return r == null ? null : r.slice(k.length + 1);
}
const client = () => { const l = nlines('client').find(x => / app=paint /.test(x)); if (!l) return null; const a = l.split(' '); return {x: +a[3], y: +a[4], cw: +a[5], ch: +a[6]} };
const frameX = c => [c.x + c.cw + 2 - 1 - 8 - 12, c.y + 1 + 7 + 11];
/* (a change: the Fill tool poured on the canvas, as a click with it does) */
const FILL = `(()=>{const W=wins[wins.length-1];W.body.querySelector('[data-tool=fill]').click();const c=W.body.querySelector('canvas'),r=c.getBoundingClientRect();W.body.querySelector('.pal i[data-c="#ed1c24"]').click();c.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:r.left+20,clientY:r.top+20,button:0,pointerId:1}));return 1})()`;
const ASKED = `(()=>{const o=document.querySelector('.pask');return o?o.querySelector('.dqa').textContent:'-'})()`;

const exs = () => nlines('client').filter(x => / app=explorer /.test(x));
const STATE = "(()=>{const W=wins.find(w=>w.app=='explorer');return W?(W.__xpk?'pick':'plain'):'none'})()";
async function closeChooser() { for (let i = 0; i < 4 && exs().length; i++) { await neval('explorer', "(()=>{const W=wins.find(w=>w.app=='explorer');W&&W.__xpk&&W.__xpk.finish(null);return 1})()"); await until(() => !exs().length, 4000) } return !exs().length }
async function ask(who, k) {
  await neval(k, `(()=>{window.__pk='wait';explorerPick({mode:'open',accept:['image/png'],who:'${who}',outside:true}).then(v=>window.__pk=JSON.stringify(v));return 1})()`);
  const t = Date.now(); await until(() => exs().length, 20000); const ms = Date.now() - t; let st = null;
  for (let i = 0; i < 20; i++) { st = await neval('explorer', STATE); if (st == 'pick') break; await wait(300) }
  return {ms, st, title: (exs()[0] || '').split(' app=explorer ')[1]} }
async function native() {
  ST.state(D, {}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {}
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEVAL(), LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'});
  const lg = fs.openSync(path.join(OUT, 'native.log'), 'a'); NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return');
  await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(3000);
  for (let i = 0; i < 3; i++) { const r = await menuRow('paint'); if (!r) { await wait(800); continue } nclick(r); if (await until(() => client(), 12000)) break }
  await wait(3000);
  let r = await ask('site.test', 'paint');
  ok('1. asked from an app\'s page: the chooser ("Choose for site.test"), its window within 5 s', r.st == 'pick' && /Choose.*site\.test/.test(r.title || '') && r.ms < 5000, r);
  // 5. Enter on a picture chooses it
  const pic = await neval('explorer', "(()=>{const W=wins.find(w=>w.app=='explorer');const p=homePath('PICTURES'),n='a.png';return xpickEnter(W,[...p,n])?JSON.stringify([...p,n]):'no'})()");
  await until(() => !exs().length, 8000); const got = await neval('paint', 'window.__pk');
  ok('5. a picture chosen in it: the asker gets that picture, the window closes', pic != 'none' && pic != 'no' && got && got == JSON.stringify([JSON.parse(pic)]) && !exs().length, {pic, got});
  await closeChooser(); r = await ask('portal.test', 'do-portal');
  ok('2. asked from the portal\'s hidden page (a website\'s, a Linux app\'s): the chooser', r.st == 'pick' && /portal\.test/.test(r.title || ''), r);
  await closeChooser();
  const Q = JSON.stringify({o: {mode: 'open', accept: ['image/png'], who: 'late.test', outside: true}, at: 0}).replace(/"/g, '\\"');
  await neval('paint', `(()=>{oaPost({op:'open',app:'explorer',file:'@pick:latelate1'});setTimeout(()=>localStorage.setItem('bd95xpickq:latelate1',"${Q}"),2500);return 1})()`);
  let st = null, plain = false; for (let i = 0; i < 30; i++) { await wait(500); if (!exs().length) continue; st = await neval('explorer', STATE); if (st == 'plain') plain = true; if (st == 'pick') break }
  ok('3. its question 2.5 s late: still the chooser, never a plain File Explorer', st == 'pick' && !plain, {st, plain});
  await closeChooser();
  const t2 = Date.now(); await neval('paint', "(()=>{oaPost({op:'open',app:'explorer',file:'@pick:nevernever1'});return 1})()");
  let seen = false; plain = false; for (let i = 0; i < 40; i++) { await wait(500); const e = exs(); if (e.length) { seen = true; if (await neval('explorer', STATE) == 'plain') plain = true } else if (seen) break }
  const gone = Date.now() - t2, ans = await neval('paint', "localStorage.getItem('bd95xpicka:nevernever1')"), logl = fs.readFileSync(path.join(OUT, 'native.log'), 'utf8');
  ok('4. its question never comes: closes by itself (within 12 s), answers cancelled, never a plain File Explorer, says why in the log', !plain && !exs().length && gone < 12000 && /"v":null/.test(ans || '') && /xpick: the chooser nevernever1 closed without opening: its question never came/.test(logl), {plain, gone, ans});
  // 6. rudolfd's copy of the storage is newer than the pages' own (the owner's Vivobook, 2026-12-21, r2026122104: every chooser
  //    closed itself, "its question never came"): a page that starts takes the copy and drops what the copy lacks, so the question,
  //    written a moment before and not yet sent (lsync waits 1.5 s), was dropped by the chooser's own page as it began
  await closeChooser();
  { const f = path.join(D, 'ls.json'), L = JSON.parse(fs.readFileSync(f, 'utf8')); L.gen = (+L.gen || 0) + 1000; fs.writeFileSync(f, JSON.stringify(L)) }
  r = await ask('newer.test', 'do-portal');
  const pic6 = await neval('explorer', "(()=>{const W=wins.find(w=>w.app=='explorer');const p=homePath('PICTURES'),n='a.png';return xpickEnter(W,[...p,n])?JSON.stringify([...p,n]):'no'})()");
  await until(() => !exs().length, 8000); await until(async () => (await neval('do-portal', 'window.__pk')) != 'wait', 4000); const got6 = await neval('do-portal', 'window.__pk');
  const dbg6 = await neval('do-portal', "JSON.stringify(Object.keys(localStorage).filter(k=>/xpick/.test(k)).map(k=>k+'='+localStorage.getItem(k).slice(0,60)).concat(['gen='+localStorage.getItem('__rudolf_ls_gen')]))");
  ok('6. rudolfd\'s copy of the storage newer than the pages\': still the chooser, and the picture chosen reaches the asker', r.st == 'pick' && /newer\.test/.test(r.title || '') && pic6 && pic6 != 'no' && got6 == JSON.stringify([JSON.parse(pic6)]), {r, pic6, got6, dbg6});
  NP.kill(); NP = null;
}
(async () => { try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  const n = R.filter(x => x).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1) })();
