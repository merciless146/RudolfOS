// 1.6.4 (docs/plan-1.6.4.md Part 20, item 8): cloud storage in File Explorer (desktop/cloud64.js) in Chromium, the baseline: the desktop page
// as rudolfd serves it (iso/qt/native/same_rd.py, Trusted Types enforced by the page's own policy), signed in with a password, with a
// stand-in for rudolfd's cloud requests that answers as rudolfd-cloud.inc (iso/qt/host/fixtures/cloud_rd.py). The steps
// (cloud164_steps.js) are also Lite's and Native's; here also: rudolfd's event through events/wait, a standard account, Guest's and
// nobody's (rudolfd's words), pictures (the folder of an open cloud, the Add a cloud window, light and dark), the web edition (no Cloud).
//   node cloud164_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), http = require('http');
const ROOT = path.join(__dirname, '../../..'), {STEPS} = require('./cloud164_steps.js'), PORT = +process.env.CLOUD_PORT || 8715, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'cloud164-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
const T = async o => (await (await fetch(BASE + '/api/test/cloud', o ? {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o)} : {headers: {'X-Rudolf-Token': 'tok160same'}})).json());
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 8000)) { let r = null; try { r = await f() } catch (e) {} if (r) return r; await wait(80) } return null }
(async () => {
  // the stand-in says only what rudolfd says
  const inc = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd-cloud.inc'), 'utf8'), tinc = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd-trash.inc'), 'utf8');
  const w = JSON.parse(cp.execFileSync('python3', ['-c', "import sys,json;sys.path.insert(0,sys.argv[1]);import cloud_rd;print(json.dumps([cloud_rd.words(),cloud_rd.TRASH]))", FIX]).toString()), odd = w[0].filter(x => !inc.includes(x));
  ok('0. each of the stand-in\'s ' + w[0].length + ' answers in words is rudolfd-cloud.inc\'s (and a cloud\'s Delete, rudolfd-trash.inc\'s)', w[0].length > 20 && !odd.length && tinc.includes(w[1]), odd);
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); fs.writeFileSync(path.join(D, 'cloud'), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  const signin = async (n, pw) => { const ctx = await b.newContext({viewport: {width: 1280, height: 800}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(n + ': ' + e.message)); await p.goto(BASE + '/');
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof clSide == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    if (n != 'Ann') { await p.evaluate(n => { const s = document.getElementById('lu'); s.value = n; s.dispatchEvent(new Event('change', {bubbles: true})); s.dispatchEvent(new Event('input', {bubbles: true})) }, n); await wait(300) }
    await p.focus('#lp'); await p.keyboard.type(pw); await p.keyboard.press('Enter');
    await p.waitForFunction(n => USER && USER.n == n && getComputedStyle(document.getElementById('login')).display == 'none', n, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS); return p };
  const pic = async (p, n, box) => { if (OUT) { fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, n + '.png'), clip: box && {x: Math.max(0, box[0] - 6), y: Math.max(0, box[1] - 6), width: box[2] + 12, height: box[3] + 12}}) } };
  try {
    const p = await signin('Ann', KEYS.Ann.pw), q = s => p.evaluate(s);
    const r = await q('__cl164()'); for (const [n, c, d] of r.checks) ok(n, c, d);
    ok('18. the steps ran to their end', r.checks.length == 18, r.checks.length);
    ok('19. Trusted Types is enforced on this page', await q("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    // rudolfd's own event, through events/wait as the page hears it: a cloud's state read again
    const n0 = (await T()).calls.filter(c => c[1] == 'cloud').length; await T({set: {a1b2c3d4e5f60718: {state: 'ready'}}});
    await T({event: 'cloud {"a":"state","id":"a1b2c3d4e5f60718"}'});
    ok('20. rudolfd\'s cloud event (events/wait): the list read again, the cloud open in the sidebar', await until(() => q("(s=>s&&s.dataset.lab=='Home cloud'&&!!s.querySelector('.xej'))(__cl164win().body.querySelector('.xsi[data-cloud=\"a1b2c3d4e5f60718\"]'))"), 8000) && (await T()).calls.filter(c => c[1] == 'cloud').length > n0);
    // pictures: an open cloud's folder and the Add a cloud window, light and dark
    await q("(()=>{wins.slice().forEach(w=>w.close());return 1})()");
    await pic(p, 'cloud-open', await q('__cl164show()'));
    await pic(p, 'cloud-add', await q('__cl164add()'));
    await q("S.dm='dark';applySet();1"); await wait(500); await pic(p, 'cloud-add-dark', await q("(()=>{const r=wins.find(w=>w.__cla).el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)})()"));
    await pic(p, 'cloud-open-dark', await q("(()=>{const r=__cl164win().el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)})()")); await q("S.dm='light';applySet();1");
    const kept = await q("Object.entries(localStorage).filter(([k,v])=>/example\\.|right horse|wrong one|Home cloud|Work files|cloud-/.test(k+v)).map(([k,v])=>k+'='+v.slice(0,300))");
    ok('21. nothing of a cloud kept in the page\'s storage (no address, name or password)', !kept.length, kept);
    // Guest's view and nobody signed in at rudolfd: rudolfd's words, nothing asked but the list
    for (const [who, say] of [['guest', 'Guest keeps no clouds: sign in to an account.'], ['nobody', 'Sign in to an account to use a cloud.']]) {
      await q("(()=>{wins.slice().forEach(w=>w.close());return 1})()"); await T({who});
      const g = await q("(async()=>{await clLoad();const X=explorer(homePath());let a=null;for(let i=0;i<60&&!(a=X.body.querySelector('.xsi[data-cloudadd]'));i++)await new Promise(r=>setTimeout(r,50));const rows=[...X.body.querySelectorAll('.xsi[data-cloud]')].length;await new Promise(r=>setTimeout(r,800));a.click();await new Promise(r=>setTimeout(r,300));return [rows,X.body.querySelector('.stat').textContent,wins.some(w=>w.__cla)]})()");
      const asked = (await T()).calls.filter(c => /^cloud\//.test(c[1])).length;
      ok('22' + (who == 'guest' ? 'a' : 'b') + '. ' + who + ': no clouds; Add a cloud… says rudolfd\'s words and opens nothing', g[0] == 0 && g[1] == say && !g[2], g);
    }
    await T({who: 'account'}); await p.context().close();
    // a standard account: the same Cloud
    const s = await signin('Bob', KEYS.Bob.pw);
    const side = await s.evaluate("(async()=>{await __cl164files();await clLoad();const X=explorer(homePath());for(let i=0;i<60&&!X.body.querySelector('.xsi[data-cloud]');i++)await new Promise(r=>setTimeout(r,50));return [...X.body.querySelectorAll('.xsi[data-cloud],.xsi[data-cloudadd]')].map(d=>d.dataset.lab).join()})()");
    ok('23. Bob, a standard account: his clouds in his sidebar, and Add a cloud… (no administrator prompt)', side == 'Home cloud,NAS,Add a cloud…', side);
    await s.context().close();
    // the web edition: no rudolfd, no Cloud
    const web = http.createServer((m, z) => { const f = path.join(ROOT, 'iso/www', m.url == '/' ? 'index.html' : path.normalize(decodeURIComponent(m.url.split('?')[0]))); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { z.writeHead(404); return z.end() } z.writeHead(200, {'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream'}); z.end(fs.readFileSync(f)) }).listen(PORT + 1, '127.0.0.1');
    const e = await b.newPage(), asked = []; e.on('pageerror', x => errs.push('web: ' + x.message)); e.on('request', x => { if (/\/api\//.test(x.url())) asked.push(x.url()) });
    await e.goto('http://127.0.0.1:' + (PORT + 1) + '/'); await e.waitForFunction(() => typeof explorer == 'function' && FSLOADED && fs['C:'], null, {timeout: 30000});
    const wr = await e.evaluate(async () => { const X = explorer(['C:']); await new Promise(r => setTimeout(r, 800)); return [...X.body.querySelectorAll('.xsh')].map(h => h.textContent).join() });
    ok('24. the web edition (no rudolfd): File Explorer as before, no Cloud, nothing asked', !/Cloud/.test(wr) && !asked.length, {wr, asked});
    web.close();
  } catch (e) { ok('the steps ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true}); const n = R.filter(Boolean).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})();
