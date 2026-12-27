// 1.6.4 (docs/plan-1.6.4.md Part 20, item 11): the HP desktop's report of 2026-12-19, on the native desktop (the HP's engine), with real
// keys and a real mouse (xdotool) and a stand-in share over a real folder (fixtures/share_rd.py, DIR/share): \\DADDIO-MINT.local\John's Stuff.
//   - the address typed as he typed it (\\DADDIO-MINT.local\John's Stuff\Documents): the sign-in box over the screen, each of its
//     controls inside it and none over another (its password box was the network flyout's .np: fixed, as wide as the screen, over the
//     "Connect as a guest" line), the name and password typed with Tab between, the guest box under the mouse where it is drawn;
//   - connected: the share opened at Documents, the folder he named;
//   - a folder dragged with the mouse onto the desktop: there with what is in it (names with apostrophes and spaces), gone from the share
//     (a move); no text selection left over the rows the drag went over (WebKit left one, its edge stepping from row to row);
//   - a folder the share will not open, dragged the same way: the transfer's window says so inside File Explorer's window (it was put
//     at the screen's corner, outside the page, so nothing was seen);
//   - the window drawn: no large white area in it afterwards; renaming an item in its row still takes what is typed.
// Run by same_t.sh:   SAME_SCRIPT=share164_t.js SAME_PORT=8761 SAME_DSP=:96 sh same_t.sh OUT      (SH_DRAW=gpu: drawn by the graphics path)
const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = +(process.env.SAME_W || 1920), H = +(process.env.SAME_H || 1080), BASE = 'http://127.0.0.1:' + PORT;
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, +(process.env.SH_LONG || 900)) : '')) };
fs.mkdirSync(OUT, {recursive: true}); fs.writeFileSync(path.join(D, 'share'), '1');
const REAL = path.join(D, 'share-real'), DOCS = path.join(REAL, 'Documents'), BOB = path.join(DOCS, "Bob's Photos 2024");
fs.mkdirSync(path.join(BOB, 'sub dir'), {recursive: true}); fs.writeFileSync(path.join(BOB, 'a.txt'), 'alpha'); fs.writeFileSync(path.join(BOB, 'sub dir', "it's b.txt"), 'beta');
fs.mkdirSync(path.join(DOCS, 'Locked one')); fs.writeFileSync(path.join(DOCS, 'Locked one', 'x.txt'), 'x');
for (let i = 0; i < 30; i++) fs.writeFileSync(path.join(DOCS, 'file ' + String(i).padStart(2, '0') + '.txt'), 'file ' + i);
let NP = null; const TEV = path.join(D, 'teval');
const nlines = k => { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } };
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2].map(Math.round) };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { const r = await f(); if (r) return r; await wait(200) } return null }
async function ev(js, ms) { const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith('explorer ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR); fs.writeSync(fd, 'explorer ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd); await until(() => got().length > n0, ms || 10000); const r = got()[n0]; return r == null ? null : r.slice(9) }
const evj = async js => { const r = await ev(js); try { return JSON.parse(r) } catch (e) { return null } };
const client = () => { const l = nlines('client').find(x => / app=explorer /.test(x)); if (!l) return null; const a = l.split(' '); return {x: +a[3], y: +a[4], w: +a[5], h: +a[6]} };
const shot = n => { const f = path.join(OUT, n + '.png'); cp.execSync('import -window root ' + f, {env: env0}); return f };
/* the sign-in box's controls (its fields, check boxes and buttons; not those in More options while it is closed, which WebKit still gives a
   place): where each is, in the box's flow or not */
const BOXJS = "(()=>{const o=document.querySelector('.rmodal');if(!o)return 'null';const b=o.querySelector('.rmbox').getBoundingClientRect(),f=e=>{const r=e.getBoundingClientRect();return {c:e.className||e.type,x:r.left,y:r.top,w:r.width,h:r.height,pos:getComputedStyle(e).position}};" +
  "return JSON.stringify({box:{x:b.left,y:b.top,w:b.width,h:b.height},el:[...o.querySelectorAll('.rmbox input,.rmbox button')].filter(e=>e.offsetParent&&!e.closest('details:not([open])')).map(f),act:document.activeElement&&document.activeElement.getAttribute('autocomplete')})})()";
const inside = (b, e) => e.x >= b.x - 1 && e.y >= b.y - 1 && e.x + e.w <= b.x + b.w + 1 && e.y + e.h <= b.y + b.h + 1;
const over = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
/* a row dragged with the mouse, in steps, as a hand does */
async function drag(re, to) { const rr = await evj("(()=>{const t=[...document.querySelectorAll('.xp25 tr[data-k]')].find(t=>/" + re + "/.test(t.textContent));if(!t)return 'null';const r=t.getBoundingClientRect();return JSON.stringify([r.left+50,r.top+r.height/2].map(Math.round))})()"); const c = client();
  if (!rr || !c) return false; const sx = c.x + 1 + rr[0], sy = c.y + 35 + rr[1]; xdo('mousemove ' + sx + ' ' + sy); await wait(150); xdo('mousedown 1');
  for (let i = 1; i <= 20; i++) { xdo('mousemove ' + Math.round(sx + (to[0] - sx) * i / 20) + ' ' + Math.round(sy + (to[1] - sy) * i / 20)); await wait(40) } await wait(300); xdo('mouseup 1'); return true }
/* the share of a region's pixels that are pure white (the report's "large white unpainted area") */
function white(png, c) { try { return +cp.execFileSync('python3', ['-c', "import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert('RGB').crop(tuple(map(int,sys.argv[2:6])))\nd=im.getdata();print(round(100*sum(1 for p in d if p[0]>=250 and p[1]>=250 and p[2]>=250)/len(d),2))", png, String(c.x), String(c.y), String(c.x + c.w), String(c.y + c.h)]).toString() } catch (e) { return 100 } }
(async () => {
  /* (the dark look, whatever the hour: left to the time of day it is light from the morning on, and check 8 took a light window's own white for the fault) */
  ST.state(D, {dm: 'dark'}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} cp.execSync('mkfifo ' + TEV);
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEV, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'}), lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
  NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=' + (process.env.SH_DRAW || 'soft'), '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(4000);
  for (let i = 0; i < 3 && !client(); i++) { const h = nhit('pin explorer'); if (h) xdo('mousemove ' + h.join(' ') + ' click 1'); await until(client, 20000) }
  ok('1. File Explorer opens in a window of its own', !!client(), nlines('client')); await until(async () => /true/.test(await ev("String(typeof netAsk=='function'&&!!(OA.main&&OA.main.app=='explorer'))")), 20000); await wait(2500);
  const c0 = client();
  // the address, typed in the address bar
  const ad = await evj("(()=>{const r=document.querySelector('.xp25 .ad').getBoundingClientRect();return JSON.stringify([r.left+40,r.top+r.height/2].map(Math.round))})()");
  xdo('mousemove ' + (c0.x + 1 + ad[0]) + ' ' + (c0.y + 35 + ad[1]) + ' click --repeat 3 1'); await wait(300);
  xdo("type --delay 30 '\\\\DADDIO-MINT.local\\John'\"'\"'s Stuff\\Documents'"); await wait(200); xdo('key Return');
  await until(() => { const c = client(); return c && c.w >= W - 4 }, 10000); await wait(1500); shot('1-signin');
  const b = await evj(BOXJS), els = (b && b.el) || [];
  ok('2. the sign-in box over the screen: each of its fields, check boxes and buttons inside it, in its flow, none over another', b && els.length == 6 && els.every(e => inside(b.box, e) && e.pos == 'static') && !els.some((e, i) => els.some((f, j) => j > i && over(e, f))) && b.act == 'username', b);
  xdo('type --delay 40 john'); xdo('key Tab'); xdo('type --delay 40 share-pw'); await wait(300);
  const typed = await evj("(()=>{const o=document.querySelector('.rmodal');const u=o.querySelector('input[autocomplete=username]'),p=o.querySelector('input[type=password]');return JSON.stringify([u.value,p.value.length,document.activeElement===p])})()");
  /* "Connect as a guest", clicked with the mouse where the page draws it, then again: it takes the clicks (nothing lies over it) */
  const g = await evj("(()=>{const e=document.querySelector('.rmodal input[type=checkbox]');const r=e.getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2].map(Math.round))})()");
  if (g) { xdo('mousemove ' + g[0] + ' ' + g[1] + ' click 1'); await wait(250) } const gOn = await ev("String(document.querySelector('.rmodal input[type=checkbox]').checked)");
  if (g) { xdo('mousemove ' + g[0] + ' ' + g[1] + ' click 1'); await wait(250) } const gOff = await ev("String(document.querySelector('.rmodal input[type=checkbox]').checked)");
  ok('3. the name and the password typed, Tab between them; "Connect as a guest" takes the mouse where it is drawn', typed && typed[0] == 'john' && typed[1] == 8 && typed[2] && gOn == 'true' && gOff == 'false', {typed, g, gOn, gOff});
  await ev("(()=>{document.querySelector('.rmodal input[type=password]').focus();return 1})()"); xdo('key Return');
  const at = await until(async () => { const v = await ev("(document.querySelector('.xp25 .ad')||{}).value+'|'+document.querySelectorAll('.xp25 tr[data-k]').length"); return /Documents\|3\d/.test(v || '') ? v : null }, 15000);
  await until(() => { const c = client(); return c && c.w < W - 100 }, 8000); await wait(800);
  ok('4. connected: the share opened at Documents, the folder named in the address', !!at, await ev("(document.querySelector('.xp25 .ad')||{}).value+' '+(document.querySelector('.xp25 .stat')||{}).textContent"));
  /* (opened at its top instead: Documents opened by a double-click, as he would, so what follows does not hang on item 4) */
  if (!at) { await ev("(()=>{const t=[...document.querySelectorAll('.xp25 tr[data-k]')].find(t=>/Documents/.test(t.textContent));t&&t.ondblclick();return 1})()"); await until(async () => +(await ev("document.querySelectorAll('.xp25 tr[data-k]').length")) > 30, 8000) }
  // a folder dragged onto the desktop
  let c = client(); await drag('Bob', [c.x + 300, Math.min(H - 120, c.y + c.h + 120)]);
  const got = await until(async () => { const v = await ev("JSON.stringify((node(homePath('DESKTOP'))||{})[\"BOB'S PHOTOS 2024\"]||null)"); return v && v != 'null' ? v : null }, 15000); await wait(800);
  let sel = await ev('JSON.stringify(String(getSelection()))'); shot('5-dragged');
  ok("5. Bob's Photos 2024 dragged from the share onto the desktop: there with what is in it, gone from the share (moved)", got && /"A.TXT":"alpha"/.test(got) && /"SUB DIR":\{"IT'S B.TXT":"beta"\}/.test(got) && !fs.existsSync(BOB), [got, fs.existsSync(BOB)]);
  ok('6. no text left selected over the rows the drag went over (Chromium leaves none)', sel == '""', sel);
  // a folder the share will not open
  c = client(); await drag('Locked', [c.x + 300, Math.min(H - 120, c.y + c.h + 120)]);
  const xw = await until(async () => { const v = await evj("(()=>{const w=wins.find(x=>x.xfer&&x.el.isConnected);if(!w)return 'null';const r=w.el.getBoundingClientRect();return JSON.stringify({t:w.body.querySelector('.xft').textContent,r:[r.left,r.top,r.width,r.height].map(Math.round),iw:innerWidth,ih:innerHeight})})()"); return v && /Could not read/.test(v.t) ? v : null }, 15000);
  await wait(800); const p7 = shot('7-refused'); sel = await ev('JSON.stringify(String(getSelection()))');
  ok('7. a folder the share will not open: its transfer window says so inside File Explorer\'s window, where it is seen; the folder left on the share', xw && xw.r[0] >= 0 && xw.r[1] >= 0 && xw.r[0] + xw.r[2] <= xw.iw && xw.r[1] + xw.r[3] <= xw.ih && fs.existsSync(path.join(DOCS, 'Locked one', 'x.txt')), xw);
  c = client(); const wh = white(p7, {x: c.x + 1, y: c.y + 35, w: c.w - 2, h: c.h - 36});
  ok('8. the window drawn after the drags: no large white area in it (under 2 % of its pixels pure white: ' + wh + ' %), still no text selection', wh < 2 && sel == '""', {wh, sel});
  // the items are no longer text to select: renaming one still takes what is typed (its box inside the row)
  await ev("(()=>{wins.filter(w=>w.xfer).forEach(w=>w.close());const W=OA.main;W.xNetApi.home();return 1})()"); await until(async () => /BOB/.test(await ev("[...document.querySelectorAll('.xp25 tr[data-k]')].map(t=>t.textContent).join()") || ''), 8000);
  await ev("(()=>{const a=[...document.querySelectorAll('.xp25 .ad')].pop();a.value=homePath('DESKTOP').join('\\\\');a.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));return 1})()");
  await until(async () => /BOB/.test(await ev("[...document.querySelectorAll('.xp25 tr[data-k]')].map(t=>t.textContent).join()") || ''), 8000); await wait(1200);
  const pos = q => evj("(()=>{const t=" + q + ";if(!t)return 'null';const r=t.getBoundingClientRect();return JSON.stringify([r.left+Math.min(60,r.width/2),r.top+r.height/2].map(Math.round))})()");
  const rr = await pos("(()=>{const t=[...document.querySelectorAll('.xp25 tr[data-k]')].find(t=>t.offsetParent&&/BOB/.test(t.textContent));t&&t.scrollIntoView({block:'center'});return t})()"); c = client();
  if (rr) { xdo('mousemove ' + (c.x + 1 + rr[0]) + ' ' + (c.y + 35 + rr[1]) + ' click 1'); await wait(400) }
  const rb = await pos("[...document.querySelectorAll('.xp25 button.rn')].find(b=>b.offsetParent)");
  if (rb) { xdo('mousemove ' + (c.x + 1 + rb[0]) + ' ' + (c.y + 35 + rb[1]) + ' click 1'); await wait(400) }
  const rin = await ev("String(!!document.querySelector('.xp25 tr[data-k] input')&&document.activeElement===document.querySelector('.xp25 tr[data-k] input'))");
  xdo('key ctrl+a'); xdo('type --delay 40 Trip'); xdo('key Return');
  const rn = await until(async () => { const v = await ev("JSON.stringify(Object.keys(node(homePath('DESKTOP'))||{}))"); return /"TRIP"/.test(v || '') ? v : null }, 6000);
  ok('9. a folder in File Explorer renamed (Rename, then the keyboard): its box in the row takes what is typed', rin == 'true' && !!rn, [rin, await ev("JSON.stringify(Object.keys(node(homePath('DESKTOP'))||{}))")]);
  NP.kill(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { ok('Native did the steps', 0, String(e && e.stack)); if (NP) NP.kill(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(1) });
