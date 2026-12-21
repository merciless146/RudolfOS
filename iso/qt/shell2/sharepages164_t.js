// 1.6.4 (docs/plan-1.6.4.md Part 23, item 8): the sharing pages (desktop/share164.js) in Chromium, the baseline: the desktop
// page as rudolfd serves it (iso/qt/native/same_rd.py, Trusted Types enforced by the page's own policy), signed in with a
// password, with a stand-in for rudolfd's share/* requests that answers as rudolfd-smb.inc (iso/qt/host/fixtures/smbui_rd.py).
// The steps (sharepages164_steps.js) are also Lite's and Native's; here also: Trusted Types, no share password in any URL, the
// request log or the console, the web edition (no Sharing tab), pictures.
//   node sharepages164_t.js [CHROME] [PICTURES]   (build the page first; port 8660, or SHAREPAGES_PORT)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), http = require('http');
const ROOT = path.join(__dirname, '../../..'), {STEPS} = require('./sharepages164_steps.js'), PORT = +process.env.SHAREPAGES_PORT || 8660, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 1000) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'sharepages164-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
const SECRETS = ['correct horse battery', 'PublicPass123', 'NewPass12345'];
(async () => {
  const inc = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd-smb.inc'), 'utf8');
  const words = JSON.parse(cp.execFileSync('python3', ['-c', "import sys,json;sys.path.insert(0,sys.argv[1]);import smbui_rd;print(json.dumps(smbui_rd.words()))", FIX]).toString());
  const odd = words.filter(w => !inc.includes(w));
  ok('0. the stand-in answers in rudolfd-smb.inc\'s words (where they are its answers)', words.length > 10 && odd.length <= 2, odd);
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); fs.writeFileSync(path.join(D, 'smbui'), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [], cons = [], reqs = [];
  try {
    const ctx = await b.newContext({viewport: {width: 1280, height: 800}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => cons.push(m.text())); p.on('request', r => reqs.push(r.url()));
    await p.goto(BASE + '/');
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof share164Pane == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    await p.focus('#lp'); await p.keyboard.type(KEYS.Ann.pw); await p.keyboard.press('Enter');
    await p.waitForFunction(() => USER && USER.n == 'Ann' && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) });
    const s0 = await p.evaluate(async () => { const r = await fetch('/api/test/sharepages', {headers: {'X-Rudolf-Token': RD.token}}); return r.json() });
    ok('1. after sign-in no sharing was started by itself (GET share/served only; no share/serve)', !s0.running && !s0.calls.some(c => c.a == 'share/serve'), s0.calls);
    await p.evaluate(STEPS);
    const r = await p.evaluate(`__sp164('Ann',${JSON.stringify(KEYS.Ann.pw)})`);
    for (const [n, c, d] of r.checks) ok(n, c, d);
    ok('27. the steps ran to their end (their 28 checks)', r.checks.length == 28, r.checks.length);
    ok('28. Trusted Types is enforced on this page', await p.evaluate("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    const st = await (await fetch(BASE + '/api/test/sharepages', {headers: {'X-Rudolf-Token': 'tok160same'}})).json();
    const allreq = reqs.join('\n') + '\n' + cons.join('\n') + '\n' + JSON.stringify(st.calls) + '\n' + await p.evaluate("JSON.stringify(Object.entries(localStorage))+' '+location.href");
    ok('29. the share passwords never in a URL, the console, the stand-in\'s request log or storage', !SECRETS.some(x => allreq.includes(x)), SECRETS.filter(x => allreq.includes(x)));
    const hidden = await p.evaluate("(()=>{const h=node(homePath());return Object.keys(h).filter(k=>k[0]=='.').length?h:null})()");
    if (OUT) {
      fs.mkdirSync(OUT, {recursive: true});
      const bx = await p.evaluate("__sp164show('ShareMe')"); await wait(300);
      await p.screenshot({path: path.join(OUT, 'sharepages-tab.png'), clip: {x: Math.max(0, bx[0] - 6), y: Math.max(0, bx[1] - 6), width: bx[2] + 12, height: bx[3] + 12}});
    }
    await ctx.close();
    // the web edition: no rudolfd, no Sharing tab
    const web = http.createServer((m, z) => { const f = path.join(ROOT, 'iso/www', m.url == '/' ? 'index.html' : path.normalize(decodeURIComponent(m.url.split('?')[0]))); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { z.writeHead(404); return z.end() } z.writeHead(200, {'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream'}); z.end(fs.readFileSync(f)) }).listen(PORT + 1, '127.0.0.1');
    const e = await b.newPage(); e.on('pageerror', x => errs.push('web: ' + x.message)); await e.goto('http://127.0.0.1:' + (PORT + 1) + '/'); await e.waitForFunction(() => typeof fileProps == 'function' && FSLOADED && fs['C:'], null, {timeout: 30000});
    const wr = await e.evaluate("(()=>{fs['C:'].USERS={ANN:{X:{}}};fileProps(['C:','USERS','ANN','X']);const W=wins.at(-1);return {tabs:[...W.body.querySelectorAll('[role=tab]')].length,text:W.body.textContent}})()");
    ok('30. the web edition (no rudolfd): Properties as before, no Sharing tab', wr.tabs == 0 && !!wr.text && !/Share this folder on the network/.test(wr.text), wr);
    web.close();
  } catch (e) { ok('the steps ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true}); const n = R.filter(Boolean).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})();
