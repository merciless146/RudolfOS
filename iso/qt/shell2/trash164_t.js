// 1.6.4 (docs/plan-1.6.4.md Part 20, item 5): a Trash for every drive (desktop/trash64.js; files25.js's Delete on a drive) in Chromium, the
// baseline: the desktop page as rudolfd serves it (iso/qt/native/same_rd.py, Trusted Types enforced by the page's own policy), signed in with
// a password, with a stand-in for rudolfd's Trash requests that answers as rudolfd-trash.inc (iso/qt/host/fixtures/trash_rd.py). The steps
// (trash164_steps.js) are also Lite's and Native's; here also: the desktop's Trash icon, a standard account, nobody's password or path kept,
// the web edition (C:\'s Trash only, as before), pictures.
//   node trash164_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), http = require('http');
const ROOT = path.join(__dirname, '../../..'), {STEPS} = require('./trash164_steps.js'), PORT = +process.env.TRASH_PORT || 8702, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'trash164-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
const T = async o => (await (await fetch(BASE + '/api/test/trash', o ? {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o)} : {headers: {'X-Rudolf-Token': 'tok160same'}})).json());
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 8000)) { let r = null; try { r = await f() } catch (e) {} if (r) return r; await wait(80) } return null }
(async () => {
  // the stand-in says only what rudolfd says
  const inc = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd-trash.inc'), 'utf8');
  const words = JSON.parse(cp.execFileSync('python3', ['-c', "import sys,json;sys.path.insert(0,sys.argv[1]);import trash_rd;print(json.dumps(trash_rd.words()))", FIX]).toString()), odd = words.filter(w => !inc.includes(w));
  ok('0. each of the stand-in\'s ' + words.length + ' answers in words is rudolfd-trash.inc\'s', words.length > 20 && !odd.length, odd);
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); fs.writeFileSync(path.join(D, 'trash'), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  const signin = async (n, pw) => { const ctx = await b.newContext({viewport: {width: 1280, height: 800}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(n + ': ' + e.message)); await p.goto(BASE + '/');
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof trashWin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    if (n != 'Ann') { await p.evaluate(n => { const s = document.getElementById('lu'); s.value = n; s.dispatchEvent(new Event('change', {bubbles: true})); s.dispatchEvent(new Event('input', {bubbles: true})) }, n); await wait(300) }
    await p.focus('#lp'); await p.keyboard.type(pw); await p.keyboard.press('Enter');
    await p.waitForFunction(n => USER && USER.n == n && getComputedStyle(document.getElementById('login')).display == 'none', n, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS); return p };
  const pic = async (p, n, box) => { if (OUT) { fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, n + '.png'), clip: box && {x: Math.max(0, box[0] - 6), y: Math.max(0, box[1] - 6), width: box[2] + 12, height: box[3] + 12}}) } };
  const box = "(W=>{const r=W.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)})";
  try {
    const p = await signin('Ann', KEYS.Ann.pw), q = s => p.evaluate(s);
    const r = await q('__tr164()'); for (const [n, c, d] of r.checks) ok(n, c, d);
    ok('19. the steps ran to their end', r.checks.length == 18, r.checks.length);
    ok('20. Trusted Types is enforced on this page', await q("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    // the desktop's Trash icon: full while only a drive's Trash holds something, and its count
    await q('__tr164files()'); await q('(async()=>{TR.length=0;trSave();await trdLoad();return 1})()');
    const ic = await q("(()=>{const d=document.querySelector('.ic.tr');return d?[d.classList.contains('full'),d.dataset.t0||d.title]:null})()");
    ok('21. the desktop\'s Trash: full with nothing of C:\\ in it, but a drive\'s and the home\'s items, counted', ic && ic[0] === true && /^3 items in the Trash/.test(ic[1]), ic);
    // pictures: the Trash window, light and dark; Delete's question on a share
    const tb = await q('__tr164show()'); await pic(p, 'trash-window', tb);
    await q("S.dm='dark';applySet();1"); await wait(500); await pic(p, 'trash-window-dark', await q(box + '(__tr164win())')); await q("S.dm='light';applySet();1");
    await q("(async()=>{__tr164win().close();const X=explorer(homePath());X.openRemote({dev:'share',root:'/media/share',path:'/media/share',label:'SHARE'});window.__X=X;return 1})()");
    await until(() => q("!!__X.body.querySelector('tr[data-k=\"R:s.txt\"]')")); await q("(()=>{__X.body.querySelector('tr[data-k=\"R:s.txt\"]').click();__X.body.querySelector('.xrb .rdl').click();return 1})()");
    await until(() => q("!!__X.body.querySelector('.dlg')")); await wait(200); await pic(p, 'trash-final', await q(box + '(__X)'));
    ok('22. the question where Delete is final looks as File Explorer\'s questions do (a picture), and is focused on Delete for good', await q("document.activeElement&&document.activeElement.textContent=='Delete for good'"));
    await q("(()=>{__X.body.querySelector('.dlg button').click();__X.close();return 1})()");
    ok('23. nothing of the Trash kept in the page\'s storage (paths of a drive\'s files)', !(await q("JSON.stringify(Object.entries(localStorage))")).includes('/media/st1'));
    await p.context().close();
    // a standard account: its own Trash, the same requests
    const s = await signin('Bob', KEYS.Bob.pw), w = x => s.evaluate(x);
    await w('__tr164files()'); await w("(async()=>{TR.length=0;trSave();return 1})()"); const W = await w("(async()=>{const W=trash();for(let i=0;i<100&&W.body.querySelectorAll('.tl>.tr-row').length<2;i++)await new Promise(r=>setTimeout(r,50));return [...W.body.querySelectorAll('.tl>.tr-row b')].map(b=>b.textContent).join()})()");
    ok('24. Bob, a standard account: his Trash window lists what rudolfd has for him', W == 'notes.txt,old.jpg', W);
    await s.context().close();
    // the web edition: no rudolfd, C:\'s Trash as before
    const web = http.createServer((m, z) => { const f = path.join(ROOT, 'iso/www', m.url == '/' ? 'index.html' : path.normalize(decodeURIComponent(m.url.split('?')[0]))); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { z.writeHead(404); return z.end() } z.writeHead(200, {'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream'}); z.end(fs.readFileSync(f)) }).listen(PORT + 1, '127.0.0.1');
    const e = await b.newPage(), asked = []; e.on('pageerror', x => errs.push('web: ' + x.message)); e.on('request', x => { if (/\/api\//.test(x.url())) asked.push(x.url()) });
    await e.goto('http://127.0.0.1:' + (PORT + 1) + '/'); await e.waitForFunction(() => typeof trash == 'function' && FSLOADED && fs['C:'], null, {timeout: 30000});
    const wr = await e.evaluate(() => { fs['C:']['Z.TXT'] = 'z'; trashPut([['C:', 'Z.TXT']]); const W = trash(); const r = [...W.body.querySelectorAll('.tl>.tr-row b')].map(b => b.textContent).join() + '|' + W.body.querySelectorAll('.trh').length + '|' + W.body.querySelector('.st').textContent; W.body.querySelector('.tl>.tr-row').click(); W.body.querySelector('.rs').click(); return r + '|' + ('Z.TXT' in fs['C:']) });
    ok('25. the web edition (no rudolfd): the Trash as before, C:\\\'s items only, Restore; nothing asked of rudolfd', /^Z\.TXT\|0\|1 item\(s\)/.test(wr) && /\|true$/.test(wr) && !asked.some(u => /trash/.test(u)), {wr, asked});
    web.close();
  } catch (e) { ok('the steps ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true}); const n = R.filter(Boolean).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})();
