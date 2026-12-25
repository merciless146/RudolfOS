// 1.6.4 (docs/plan-1.6.4.md Part 20, item 9): File Explorer's one sidebar (desktop/files25.js drawSide) in Chromium, the baseline: the
// desktop page as rudolfd serves it (iso/qt/native/same_rd.py, Trusted Types enforced by the page's own policy), signed in with a password,
// with a stand-in for everything the sidebar asks of rudolfd at once (iso/qt/host/fixtures/side_rd.py: phones and clouds as phone_rd.py
// and cloud_rd.py answer, the drives, the discs, the open shares, fs/search). The steps (side164_steps.js) are also Lite's and Native's;
// here also: rudolfd's event through events/wait, a standard account, Guest's view (rudolfd's answers for Guest), pictures (every
// section filled, light and dark; a website's chooser), the web edition (no rudolfd: no Drives, Phones, Network or Cloud).
//   node side164_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), http = require('http');
const ROOT = path.join(__dirname, '../../..'), {STEPS} = require('./side164_steps.js'), PORT = +process.env.SIDE_PORT || 8717, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'side164-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
const T = async o => (await (await fetch(BASE + '/api/test/side', o ? {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o)} : {headers: {'X-Rudolf-Token': 'tok160same'}})).json());
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 8000)) { let r = null; try { r = await f() } catch (e) {} if (r) return r; await wait(80) } return null }
const ORDER = ['Home', 'Favourites', 'This computer', 'Drives', 'Phones', 'Network', 'Cloud', 'Trash'];
(async () => {
  // the stand-in says only what rudolfd says (the phones' and the clouds' words are checked by phone164_t.js and cloud164_t.js)
  const w = JSON.parse(cp.execFileSync('python3', ['-c', "import sys,json;sys.path.insert(0,sys.argv[1]);import side_rd;print(json.dumps(side_rd.WORDS))", FIX]).toString());
  const odd = Object.entries(w).flatMap(([f, l]) => { const t = fs.readFileSync(path.join(ROOT, 'iso/sys', f), 'utf8'); return l.filter(x => !t.includes(x)).map(x => f + ': ' + x) });
  ok('0. each of the stand-in\'s answers is rudolfd\'s own (rudolfd.c\'s disks and fs/search, rudolfd-shares.inc\'s, rudolfd-discs.inc\'s)', !odd.length, odd);
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); fs.writeFileSync(path.join(D, 'side'), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  const signin = async (n, pw) => { const ctx = await b.newContext({viewport: {width: 1280, height: 800}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(n + ': ' + e.message)); await p.goto(BASE + '/');
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof clSide == 'function' && typeof phSide == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    if (n != 'Ann') { await p.evaluate(n => { const s = document.getElementById('lu'); s.value = n; s.dispatchEvent(new Event('change', {bubbles: true})); s.dispatchEvent(new Event('input', {bubbles: true})) }, n); await wait(300) }
    await p.focus('#lp'); await p.keyboard.type(pw); await p.keyboard.press('Enter');
    await p.waitForFunction(n => USER && USER.n == n && getComputedStyle(document.getElementById('login')).display == 'none', n, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS); return p };
  const pic = async (p, n, box) => { if (OUT) { fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, n + '.png'), clip: box && {x: Math.max(0, box[0] - 6), y: Math.max(0, box[1] - 6), width: box[2] + 12, height: box[3] + 12}}) } };
  const HEADS = "(W=>[...W.body.querySelectorAll('.xside .xsh')].map(h=>h.textContent))";
  try {
    const p = await signin('Ann', KEYS.Ann.pw), q = s => p.evaluate(s);
    const r = await q('__sd164()'); for (const [n, c, d] of r.checks) ok(n, c, d);
    ok('14. the steps ran to their end', r.checks.length == 15, r.checks.length);
    ok('15. Trusted Types is enforced on this page', await q("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    // rudolfd's own event, through events/wait as the page hears it: a phone unplugged takes Phones away
    await q("(()=>{wins.slice().forEach(w=>w.close());return 1})()");
    await q('__sd164show()'); await T({phone: {unplug: ['001-005', '001-006']}}); await T({event: 'phone {"a":"remove","dev":"001-006"}'});
    ok('16. rudolfd\'s phone event (events/wait): the last phone gone, Phones gone from the sidebar, the rest in its order', await until(() => q(HEADS + "(__sd164win()).join()=='Home,Favourites,This computer,Drives,Network,Cloud,Trash'||" + HEADS + "(__sd164win()).join().startsWith('Home,Favourites,This computer,Drives,Network,Cloud,Trash,')"), 8000), await q(HEADS + '(__sd164win())'));
    // pictures: every section filled, light and dark; a website's chooser
    await q("(()=>{wins.slice().forEach(w=>w.close());return 1})()");
    await pic(p, 'side-all', await q('__sd164show()'));
    await pic(p, 'side-all-end', await q("(async()=>{const s=__sd164win().body.querySelector('.xside');s.scrollTop=s.scrollHeight;await new Promise(r=>setTimeout(r,300));const r=__sd164win().el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)})()"));
    await q("S.dm='dark';applySet();1"); await wait(500); await pic(p, 'side-all-dark', await q("(()=>{const r=__sd164win().el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)})()")); await q("S.dm='light';applySet();1");
    const ob = await q("(async()=>{explorerPick({mode:'open',who:'A website',outside:true});let O=null;for(let i=0;i<80&&!(O=wins.find(w=>w.el.isConnected&&w.body.querySelector('.xpk')&&w.body.querySelector('.xsg[data-sec=\"Cloud\"] .xsi[data-no]')));i++)await new Promise(r=>setTimeout(r,60));await new Promise(r=>setTimeout(r,400));const r=O.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)})()");
    await pic(p, 'side-chooser-website', ob); await q("(()=>{const O=wins.find(w=>w.el.isConnected&&w.body.querySelector('.xpk'));O&&O.body.querySelector('.xpk-c').click();return 1})()");
    const kept = await q("Object.entries(localStorage).filter(([k,v])=>/nas164|Pixel 8|Home cloud|zqside/.test(k+v)).map(([k,v])=>k+'='+v.slice(0,200))");
    ok('17. nothing of the places kept in the page\'s storage (no phone, share, cloud or search result)', !kept.length, kept);
    // Guest's view, as rudolfd answers Guest: the phones (as USB sticks), no clouds (Add a cloud… greyed, rudolfd's words)
    await q("(()=>{wins.slice().forEach(w=>w.close());return 1})()"); await q('__sd164files()'); await T({cloud: {who: 'guest'}});
    const g = await q("(async()=>{await clLoad();await phLoad();await netOpenList();const X=explorer(homePath());for(let i=0;i<80&&!(X.body.querySelector('.xsi[data-cloudadd]')&&X.body.querySelector('.xsi[data-phone]'));i++)await new Promise(r=>setTimeout(r,50));return [" + HEADS + "(X),[...X.body.querySelectorAll('.xsg[data-sec=\"Cloud\"] .xsi')].map(d=>d.dataset.lab+(d.style.opacity?'(greyed)':''))]})()");
    ok('18. Guest\'s view (rudolfd\'s answers for Guest): the same order; Phones; Cloud only Add a cloud…, greyed', g[0].slice(0, 8).join() == ORDER.join() && g[1].join() == 'Add a cloud…(greyed)', g);
    await T({cloud: {who: 'account'}}); await p.context().close();
    // a standard account: the same sidebar
    const s = await signin('Bob', KEYS.Bob.pw);
    const side = await s.evaluate("(async()=>{await __sd164files();await clLoad();await phLoad();await netOpenList();const X=explorer(homePath());for(let i=0;i<80&&!(X.body.querySelector('.xsi[data-cloud]')&&X.body.querySelector('.xsi[data-phone]')&&X.body.querySelectorAll('.xsg[data-sec=\"Drives\"] .xsi').length>=3);i++)await new Promise(r=>setTimeout(r,50));return " + HEADS + "(X)})()");
    ok('19. Bob, a standard account: the same sections in the same order (no favourites of his: no Favourites)', side.slice(0, 7).join() == ORDER.filter(x => x != 'Favourites').join(), side);
    await s.context().close();
    // the web edition: no rudolfd, no Drives, Phones, Network or Cloud; what is left in the same order
    const web = http.createServer((m, z) => { const f = path.join(ROOT, 'iso/www', m.url == '/' ? 'index.html' : path.normalize(decodeURIComponent(m.url.split('?')[0]))); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { z.writeHead(404); return z.end() } z.writeHead(200, {'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream'}); z.end(fs.readFileSync(f)) }).listen(PORT + 1, '127.0.0.1');
    const e = await b.newPage(), asked = []; e.on('pageerror', x => errs.push('web: ' + x.message)); e.on('request', x => { if (/\/api\//.test(x.url())) asked.push(x.url()) });
    await e.goto('http://127.0.0.1:' + (PORT + 1) + '/'); await e.waitForFunction(() => typeof explorer == 'function' && FSLOADED && fs['C:'], null, {timeout: 30000});
    const wr = await e.evaluate(async () => { const X = explorer(['C:']); await new Promise(r => setTimeout(r, 800)); return [...X.body.querySelectorAll('.xside .xsh')].map(h => h.textContent) });
    const known = wr.filter(x => ORDER.includes(x));
    ok('20. the web edition (no rudolfd): no Drives, Phones, Network or Cloud; This computer and Trash in their order; nothing asked', !/Drives|Phones|Network|Cloud/.test(wr.join()) && known.join() == ORDER.filter(x => known.includes(x)).join() && known.includes('This computer') && known.at(-1) == 'Trash' && !asked.length, {wr, asked});
    web.close();
  } catch (e) { ok('the steps ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true}); const n = R.filter(Boolean).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})();
