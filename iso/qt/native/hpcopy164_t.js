// 1.6.4 (docs/plan-1.6.4.md Part 20, item 12): the HP desktop's second report of 2026-12-19, on the native desktop (the HP's engine), with real
// keys and a real mouse (xdotool) and a stand-in share over a real folder (fixtures/share_rd.py, DIR/share), read SLOWLY (test/share's rate and
// tree_ms: 256 KB every 100 ms, the folder counted for 3 s): "you can copy a folder but it takes a long time with no progress bar or indication
// that it's being copied"; and "Share…", read as sharing on the network. Chromium's run of the same: iso/qt/shell2/hpcopy164_t.js, hpdocs164_t.js.
//   - signed in to \\DADDIO-MINT.local\John's Stuff as he did (the address typed);
//   - the folder copied with the toolbar's Copy, Documents chosen in the places, Paste: the transfer window inside File Explorer's window at
//     once, the seconds going by while the folder is counted, then the large file's name, "n of 3", its bytes growing, the time left;
//   - Cancel, clicked: stopped mid-file, said, the window left open with Close;
//   - again, at full speed: "Copied 3 files", every file there whole;
//   - right-clicked with the mouse in Documents: a file's menu has "Send a copy to…", a folder's has it greyed, "(files only, not folders)"
//     (the rows the native shell draws, as the page gives them).
// Run by same_t.sh:   SAME_SCRIPT=hpcopy164_t.js SAME_PORT=8790 SAME_DSP=:87 sh same_t.sh OUT      (SH_DRAW=gpu: drawn by the graphics path)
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
const HOL = path.join(DOCS, 'Holiday 2025'), BIG = require('crypto').randomBytes(12 * 1048576 + 12345); fs.mkdirSync(path.join(HOL, 'notes'), {recursive: true});
fs.writeFileSync(path.join(HOL, 'beach.mov'), BIG); fs.writeFileSync(path.join(HOL, 'sun.jpg'), Buffer.alloc(300000, 7)); fs.writeFileSync(path.join(HOL, 'notes', 'trip.txt'), 'a trip');
for (let i = 0; i < 3; i++) fs.writeFileSync(path.join(DOCS, 'file ' + String(i).padStart(2, '0') + '.txt'), 'file ' + i);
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
  ST.state(D, {}, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} cp.execSync('mkfifo ' + TEV);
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
  const at = await until(async () => { const v = await ev("(document.querySelector('.xp25 .ad')||{}).value+'|'+document.querySelectorAll('.xp25 tr[data-k]').length"); return /Documents\|[4-9]/.test(v || '') ? v : null }, 15000);
  await until(() => { const c = client(); return c && c.w < W - 100 }, 8000); await wait(800);
  ok('4. connected: the share opened at Documents, the folder named in the address', !!at, await ev("(document.querySelector('.xp25 .ad')||{}).value+' '+(document.querySelector('.xp25 .stat')||{}).textContent"));
  /* (opened at its top instead: Documents opened by a double-click, as he would, so what follows does not hang on item 4) */
  if (!at) { await ev("(()=>{const t=[...document.querySelectorAll('.xp25 tr[data-k]')].find(t=>/Documents/.test(t.textContent));t&&t.ondblclick();return 1})()"); await until(async () => +(await ev("document.querySelectorAll('.xp25 tr[data-k]').length")) > 3, 8000) }
  const tshare = o => fetch(BASE + '/api/test/share', {method: 'POST', headers: {'content-type': 'application/json', 'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o)});
  /* a page's element clicked with the real mouse (the client's place on the screen + the page's own) */
  const pos2 = async js => { const r = await evj("(()=>{const e=" + js + ";if(!e)return 'null';e.scrollIntoView&&e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return JSON.stringify([r.left+Math.min(40,r.width/2),r.top+r.height/2].map(Math.round))})()"); const c = client(); return r && c ? [c.x + 1 + r[0], c.y + 35 + r[1]] : null };
  const click = async (js, b) => { const p = await pos2(js); if (!p) return false; xdo('mousemove ' + p.join(' ') + ' click ' + (b || 1)); await wait(350); return true };
  const ROW = n => "[...document.querySelectorAll('.xp25 tr[data-k]')].find(t=>t.offsetParent&&t.textContent.includes(" + JSON.stringify(n) + "))";
  const BTN = c => "[...document.querySelectorAll('.xp25 button." + c + "')].find(b=>b.offsetParent)";
  const XW = "(()=>{const w=wins.filter(x=>x.xfer&&x.el.isConnected).pop();if(!w)return 'null';const q=s=>(w.body.querySelector(s)||{}),r=w.el.getBoundingClientRect();return JSON.stringify({title:(w.el.querySelector('.t')||{}).textContent,t:q('.xft').textContent,n:q('.xfn').textContent,c:q('.xfc').textContent,b:q('.xfb').textContent,e:q('.xfe').textContent,bar:q('.xfbar').value,x:q('.xfx').textContent,bytes:w.xfer.bytes,r:[r.left,r.top,r.right,r.bottom].map(Math.round),vw:innerWidth,vh:innerHeight})})()";
  const xw = async (f, ms) => until(async () => { const v = await evj(XW); return v && f(v) ? v : null }, ms || 20000);
  const inPage = w => !!w && w.r[0] >= 0 && w.r[1] >= 0 && w.r[2] <= w.vw && w.r[3] <= w.vh;
  const XFX = "(()=>{const w=wins.filter(x=>x.xfer&&x.el.isConnected).pop();return w&&w.body.querySelector('.xfx')})()";
  // copied slowly: Copy on the share, Documents in the places, Paste
  await tshare({rate: 262144, tree_ms: 3000});
  const paste = async () => { await click(ROW('Holiday 2025')); await click(BTN('cp')); await click("[...document.querySelectorAll('.xsi')].find(e=>/Documents$/.test(e.textContent.trim()))");
    await until(async () => /DOCUMENTS$/.test(await ev("[...document.querySelectorAll('.xp25 .ad')].pop().value") || ''), 6000); await wait(500); await click(BTN('ps')) };
  await paste();
  const w0 = await xw(v => /^Copying 1 item$/.test(v.t), 3000), w1 = await xw(v => /^Counting… [2-9] s$/.test(v.c), 5000); shot('6-counting');
  ok('5. pasted into Documents: the transfer window at once, inside File Explorer\'s window; while the folder is counted the seconds go by', inPage(w0) && !!w1 && /Counting what is in Holiday 2025/.test(w1.n), [w0, w1]);
  const a1 = await xw(v => /beach\.mov/i.test(v.n) && v.bytes > 2 * 1048576); await wait(800); const a2 = await evj(XW); shot('7-copying');
  ok('6. the large file coming: its name, "n of 3", its bytes growing ("x MB of y MB"), the bar moving, the time left', a1 && a2 && /of 3$/.test(a1.c) && / of 12\.\d+ MB$/.test(a1.b) && a2.bytes > a1.bytes && a2.bar > a1.bar && /left/.test(a2.e), [a1, a2]);
  await click(XFX);
  const c1 = await xw(v => /^Stopped/.test(v.t), 6000); await wait(2500); const c2 = await evj(XW); shot('8-stopped');
  ok('7. Cancel, clicked: stopped mid-file and said ("Stopped: k of 3 files copied."), the window left open with Close', c1 && /^Stopped: \d of 3 files copied\.$/.test(c1.t) && c2 && c2.x == 'Close' && /^Not done/.test(c2.title) && c1.bytes < BIG.length, [c1, c2]);
  await click(XFX);
  // again, at full speed (Back to the share)
  await tshare({rate: 0, tree_ms: 0}); await ev("(()=>{const d=node(homePath('DOCUMENTS'));Object.keys(d).forEach(k=>delete d[k]);fsSave();EXPL.forEach(f=>f());return 1})()");
  await click(BTN('bk')); await until(async () => /Holiday/.test(await ev("[...document.querySelectorAll('.xp25 tr[data-k]')].map(t=>t.textContent).join()") || ''), 10000); await wait(600);
  await paste(); const e1 = await xw(v => /^Copied/.test(v.t));
  const got = await evj("(()=>{const h=node(homePath('DOCUMENTS'))['HOLIDAY 2025'];if(!h)return 'null';return JSON.stringify({big:sizeOf(h['BEACH.MOV']),sm:sizeOf(h['SUN.JPG']),t:h.NOTES&&h.NOTES['TRIP.TXT']})})()");
  ok('8. again at full speed: "Copied 3 files (…) into Documents.", every file there whole', e1 && /^Copied 3 files \(12\.\d+ MB\) into Documents\.$/i.test(e1.t) && got && got.big == BIG.length && got.sm == 300000 && got.t == 'a trip', [e1, got]);
  await ev("(()=>{const d=node(homePath('DOCUMENTS'));d['NOTE.TXT']='hello';fsSave();EXPL.forEach(f=>f());return 1})()"); await wait(800);
  // the menu's rows, as the native shell is given them (oneapp59.js: op "ctx")
  await ev("(()=>{const o=oaPost;window.CTXR=[];oaPost=function(m){if(m&&m.op=='ctx')CTXR.push(JSON.parse(m.items).filter(r=>/Send a copy|Share/.test(r.label||'')).map(r=>[r.label,r.dis]));return o.apply(this,arguments)};return 1})()");
  await click(ROW('NOTE.TXT')); await click(ROW('NOTE.TXT'), 3); await wait(500); shot('5-menu-file'); xdo('key Escape'); await wait(300);
  await click(ROW('HOLIDAY 2025')); await click(ROW('HOLIDAY 2025'), 3); await wait(500); shot('5-menu-folder'); xdo('key Escape'); await wait(300);
  const rows = await ev('JSON.stringify(CTXR)');
  ok('9. right-clicked: a file\'s menu has "Send a copy to…"; a folder\'s has it greyed, "(files only, not folders)"; no "Share…"', rows == '[[["Send a copy to…",0]],[["Send a copy to… (files only, not folders)",1]]]', rows);
  NP.kill(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { ok('Native did the steps', 0, String(e && e.stack)); if (NP) NP.kill(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(1) });
