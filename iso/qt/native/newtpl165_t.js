// 1.6.5 (docs/plan-1.6.5.md Part 18, item 10): New… in File Explorer's right-click menu, on the native desktop as Chromium mode has it: in File Explorer's
// window (a page of its own there) the steps Chromium and Lite take (iso/qt/shell2/newtpl165_steps.js), against the same stand-in (fixtures/hid_rd.py). There
// the menus are the shell's own (rudolf-native.c), so also: both menus by real keys (opened by the keyboard, the first row is lit; a letter finds a row; End
// and Home), the same rows as Chromium's, a file made and named by typing.
// Run by same_t.sh:   SAME_SCRIPT=newtpl165_t.js SAME_PORT=8829 SAME_DSP=:110 sh same_t.sh OUT
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT;
const PW = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))).Ann.pw, ST = require('./same_state.js'), {STEPS, COUNT} = require('../shell2/newtpl165_steps.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'}), xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
fs.mkdirSync(OUT, {recursive: true}); for (const f of ['diskhome', 'hid', 'term']) fs.writeFileSync(path.join(D, f), '1');
const state = () => { ST.state(D, {}, {}); const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1, chome: 1}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f, JSON.stringify(l)) };
const post = (w, o) => fetch(BASE + '/api/test/' + w, {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o || {})}).then(r => r.json());
const ROWS = "(async()=>{const was=cmenu;let L=null;cmenu=(x,y,i)=>{L=i.filter(Boolean).map(i=>i=='-'?'-':[i[0],i[2]!==false,i[3]&&i[3].icon||'',i[3]&&i[3].key||''].join('|'))};try{const e=__nt165x().body.querySelector('.xc');e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:300,clientY:300}))}finally{cmenu=was}const M=(await __nt165nw()).map(i=>[i[0],i[2]!==false,i[3]&&i[3].icon||''].join('|'));return[L.join(' / ').replace(/Undo\\|(true|false)/,'Undo'),M.join(' / ')]})()";
const TXT = {}; let NP = null, TEV = path.join(D, 'teval');
const nlines = k => { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } };
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
const nhit = k => { const l = nlines('hit').find(x => x.startsWith('hit ' + k + ' ')); if (!l) return null; const a = l.split(' ').slice(3).map(Number); return [a[0] + a[2] / 2, a[1] + a[3] / 2].map(Math.round) };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { const r = await f(); if (r) return r; await wait(200) } return null }
async function ev(js, ms, app) { app = app || 'explorer'; const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith(app + ' ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR); fs.writeSync(fd, app + ' ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd); await until(() => got().length > n0, ms || 10000); const r = got()[n0]; return r == null ? null : r.slice(app.length + 1) }
async function evp(js, ms) { await ev('(()=>{window.__r=null;(async()=>{try{window.__r=JSON.stringify(await ' + js + ')}catch(e){window.__r=JSON.stringify({err:String(e)+" "+String(e&&e.stack)})}if(window.__r==null)window.__r="1"})();return 1})()'); let r = null; await until(async () => { const x = await ev('window.__r'); if (x && x != 'null') r = x; return r }, ms || 60000); return r ? JSON.parse(r) : null }
const clients = app => nlines('client').filter(x => x.includes(' app=' + app + ' ')).map(l => { const a = l.split(' '); return {x: +a[3], y: +a[4], w: +a[5], h: +a[6], l} }), client = () => clients('explorer')[0];
const shot = n => cp.execSync('import -window root ' + path.join(OUT, n), {env: env0});
async function native() {
  await post('hid', {reset: true}); state(); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {} cp.execSync('mkfifo ' + TEV);
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEV, LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'}), lg = fs.openSync(path.join(OUT, 'native.log'), 'a');
  NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return'); await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await wait(4000);
  for (let i = 0; i < 3 && !client(); i++) { const h = nhit('pin explorer'); if (h) xdo('mousemove ' + h.join(' ') + ' click 1'); await until(client, 20000) }
  ok('Native: File Explorer opens in a window of its own', !!client(), nlines('client')); await until(async () => /true/.test(await ev("String(typeof ntKit=='function'&&!!(OA.main&&OA.main.app=='explorer'))")), 20000); await wait(2500);
  await ev(STEPS); const r = await evp('__nt165()', 400000);
  for (const [n, c, d] of (r && r.checks) || []) ok('Native: ' + n, c, d); ok('Native: the steps ran to their end (' + COUNT + ' checks, as in Chromium)', r && r.checks && r.checks.length == COUNT, r && (r.err || r.checks.length));
  const files = async () => (await post('hid')).files, lit = () => { const l = nlines('cmlit')[0]; return l ? l.slice(6) : null };
  await post('hid', {reset: true, put: {'Templates/Zebra.txt': 'stripes', 'Templates/Invoice.rsheet': 'i'}}); await evp("homeLoad().then(()=>__nt165go(homePath('DOCUMENTS'))).then(()=>1)"); TXT.nat = await evp(ROWS);
  const c = client(); xdo('mousemove ' + (c.x + c.w - 60) + ' ' + (c.y + 12) + ' click 1'); await wait(500); await ev("(__nt165x().body.querySelector('.xc').focus(),1)"); await wait(300);
  const L = [], key = async (k, to) => { xdo('key ' + k); await until(() => lit() == to, 9000); L.push(lit()) };   /* (the state file is written a moment later) */
  await key('shift+F10', 'New folder'); await wait(400); shot('newtpl.nat-menu.png'); await key('Down', 'New file'); await key('Down', 'New…'); await key('Return', 'Text file'); await wait(400); shot('newtpl.nat-new.png'); await key('End', 'Open the Templates folder'); await key('Home', 'Text file'); await key('z', 'Zebra.txt'); shot('newtpl.nat-letter.png'); xdo('key Return');
  const f = await until(async () => { const v = await ev("String(document.activeElement&&document.activeElement.value||'')"); return v == 'Zebra.txt' && v }, 15000); await wait(300); xdo('type --delay 60 Quagga'); await wait(400); shot('newtpl.nat-name.png'); xdo('key Return'); const F = await until(async () => { const x = await files(); return 'Documents/Quagga.txt' in x && !('Documents/Zebra.txt' in x) && x }, 15000);
  ok('Native: by real keys alone: Shift+F10 with its first row lit, the arrows, Enter; New… the same, End, Home, a letter, Enter; the new name typed over the old', L.join() == 'New folder,New file,New…,Text file,Open the Templates folder,Text file,Zebra.txt' && f && F && F['Documents/Quagga.txt'] == 'stripes' && !('Documents/Zebra.txt' in F) && F['Templates/Zebra.txt'] == 'stripes', {L, f, k: F && Object.keys(F).filter(k => /Zebra|Quagga/.test(k))});
  await evp('__nt165show()'); await ev("(__nt165x().body.querySelector('.xc').focus(),1)"); xdo('key shift+F10'); await wait(900); xdo('key Down Down Return'); await until(() => /^Text file/.test(lit() || ''), 9000); await wait(400); shot('newtpl.nat-long.png'); xdo('key Escape');
  NP.kill();
}
async function standard() {
  await post('hid', {reset: true}); state(); const br = await chromium.launch(), ctx = await br.newContext({viewport: {width: W, height: H}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + '/'); await p.waitForFunction(() => typeof userLogin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000});
  await wait(1000); await p.focus('#lp'); await p.keyboard.type(PW); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(3000);
  await p.evaluate(() => wins.slice().forEach(w => w.close())); await p.evaluate(STEPS); await post('hid', {reset: true, put: {'Templates/Zebra.txt': 'stripes', 'Templates/Invoice.rsheet': 'i'}}); await p.evaluate("homeLoad().then(()=>__nt165go(homePath('DOCUMENTS')))"); TXT.std = await p.evaluate(ROWS); await br.close();
}
(async () => {
  try { await native() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  try { await standard() } catch (e) { ok('Chromium did the steps', 0, e.stack) }
  ok('both menus have the same rows on Native as in Chromium', TXT.std && TXT.nat && TXT.std[0] == TXT.nat[0] && TXT.std[1] == TXT.nat[1] && /New…\|true/.test(TXT.std[0]) && /Zebra\.txt\|true/.test(TXT.std[1]), TXT);
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
