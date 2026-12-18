// 1.6.4 (docs/plan-1.6.4.md Part 20, item 4): live updates in File Explorer and on the desktop (desktop/fswatch64.js) in Chromium, the
// baseline: the desktop page as rudolfd serves it (iso/qt/native/same_rd.py, Trusted Types enforced by the page's own policy), signed in with a
// password, with a stand-in for POST fs/watch that answers as rudolfd-fswatch.inc (iso/qt/host/fixtures/fswatch_rd.py) and tells what a Linux
// app changes. The steps (fswatch164_steps.js) are also Lite's and Native's; here also: two windows on one stream, the window closed, a
// standard account whose home is on the disk (the desktop's folder watched with no window open, a file saved there by a Linux app on the
// desktop at once, C:\'s Documents, a folder of C:\ deleted under the window), Guest's view, the web edition, pictures.
//   node fswatch164_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), http = require('http');
const ROOT = path.join(__dirname, '../../..'), {STEPS} = require('./fswatch164_steps.js'), PORT = +process.env.FSWATCH_PORT || 8694, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'fswatch164-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
const T = async o => (await (await fetch(BASE + '/api/test/fswatch', o ? {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o)} : {headers: {'X-Rudolf-Token': 'tok160same'}})).json());
const live = async () => { const t = await T(); return t.open.map(i => t.calls[i]) };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 8000)) { let r = null; try { r = await f() } catch (e) {} if (r) return r; await wait(80) } return null }
(async () => {
  // the stand-in says only what rudolfd says
  const inc = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd-fswatch.inc'), 'utf8');
  const words = JSON.parse(cp.execFileSync('python3', ['-c', "import sys,json;sys.path.insert(0,sys.argv[1]);import fswatch_rd;print(json.dumps(fswatch_rd.words()))", FIX]).toString()), odd = words.filter(w => !inc.includes(w));
  ok('0. each of the stand-in\'s ' + words.length + ' words and lines is rudolfd-fswatch.inc\'s', words.length > 15 && !odd.length, odd);
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); fs.writeFileSync(path.join(D, 'fswatch'), '1'); fs.writeFileSync(path.join(D, 'diskhome'), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  const signin = async (n, pw) => { const ctx = await b.newContext({viewport: {width: 1280, height: 800}}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(n + ': ' + e.message)); await p.goto(BASE + '/');
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof fwWindow == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    if (n != 'Ann') { await p.evaluate(n => { const s = document.getElementById('lu'); s.value = n; s.dispatchEvent(new Event('change', {bubbles: true})); s.dispatchEvent(new Event('input', {bubbles: true})) }, n); await wait(300) }
    await p.focus('#lp'); await p.keyboard.type(pw); await p.keyboard.press('Enter');
    await p.waitForFunction(n => USER && USER.n == n && getComputedStyle(document.getElementById('login')).display == 'none', n, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS); return p };
  const pic = async (p, n, box) => { if (OUT) { fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, n + '.png'), clip: box && {x: Math.max(0, box[0] - 6), y: Math.max(0, box[1] - 6), width: box[2] + 12, height: box[3] + 12}}) } };
  try {
    const p = await signin('Ann', KEYS.Ann.pw), q = s => p.evaluate(s);
    const r = await q('__fw164()'); for (const [n, c, d] of r.checks) ok(n, c, d);
    ok('14. the steps ran to their end', r.checks.length == 13, r.checks.length);
    const desk = await q("fwDesk()"); await q('__fw164win().close()');
    ok('15. the window closed: its folders no longer watched (' + (desk ? 'only the desktop\'s' : 'no stream') + ')', await until(async () => { const o = await live(); return desk ? o.length == 1 && o[0].folders.join() == desk : !o.length }, 4000), await live());
    ok('16. Trusted Types is enforced on this page', await q("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    await q("(()=>{const W=explorer(homePath());W.openRemote({dev:'st2',root:'/media/st2',path:'/media/st2',label:'STICK2'});window.__W1=W;return 1})()"); await q('__fw164files()');
    await q("(()=>{const W=explorer(homePath());W.openRemote({dev:'st2',root:'/media/st2',path:'/media/st2/sub',label:'STICK2'});window.__W2=W;return 1})()");
    const two = await until(async () => { const o = await live(); return o.length == 1 && o[0].folders.includes('/media/st2') && o[0].folders.includes('/media/st2/sub') ? o[0] : null });
    await T({put: {'/media/st2/both.txt': {size: 1}, '/media/st2/sub/both2.txt': {size: 1}}});
    const shown = await until(() => q("__W1.body.querySelector('tr[data-k=\"R:both.txt\"]')&&__W2.body.querySelector('tr[data-k=\"R:both2.txt\"]')?1:0"), 3000);
    ok('17. two windows: one stream for both, each window\'s change shown in it', two && shown, {two, open: await live()});
    await q("(()=>{wins.slice().forEach(w=>w.close());return 1})()");
    // a picture of the window saying why it went up (Chromium's, for looking at; Native's is compared with it in its own test)
    await pic(p, 'fswatch-gone', await q('__fw164show()'));
    await q("S.dm='dark';applySet();1"); await wait(500); await pic(p, 'fswatch-gone-dark', await q("(()=>{const r=wins.at(-1).el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)})()"));
    await q("S.dm='light';applySet();1");
    // Guest's view: C:\ is not on the disk, so only the drives' folders are watched
    ok('18. Guest (C:\\ kept in the page, not on the disk): only a drive\'s folder is watched, nothing of C:\\', await q("(()=>{const X=explorer(homePath());const u=USER,a=HD.acct;USER={n:'Guest',r:'guest',id:'guest'};HD.acct=null;let w;try{w=fwWant()}finally{USER=u;HD.acct=a}X.close();return JSON.stringify([...w])==JSON.stringify([['',['/media/st2']]])})()"));
    await p.context().close();
    // a standard account whose home is on the disk: the desktop's folder and C:\'s
    const s = await signin('Bob', KEYS.Bob.pw), w = x => s.evaluate(x), H = '/persist/accounts/' + KEYS.Bob.id;
    ok('19. Bob, a standard account, has his home on the disk', await w('hdOn()'));
    const d0 = await until(async () => { const o = await live(); return o.length == 1 && o[0].folders.join() == H + '/Desktop' ? o[0] : null }, 6000);
    ok('20. no window open: the desktop\'s folder alone is watched', d0, await live());
    await T({put: {[H + '/Desktop/NOTE.TXT']: {data: 'from a Linux app'}}});
    ok('21. a file a Linux app saves on the desktop\'s folder is on the desktop at once', await until(() => w("!!DESK.querySelector('.ic.fic[data-fn=\"NOTE.TXT\"]')"), 4000));
    await w("(()=>{window.__X=explorer(homePath('DOCUMENTS'));return 1})()");
    const d1 = await until(async () => { const o = await live(); return o.length == 1 && o[0].folders.join() == [H + '/Desktop', H + '/Documents'].join() ? o[0] : null });
    await T({put: {[H + '/Documents/REPORT.TXT']: {data: 'saved by LibreOffice'}}});
    ok('22. File Explorer at Documents (C:\\): the folder on the disk watched; a file saved there shows at once', d1 && await until(() => w("!!__X.body.querySelector('[data-n=\"REPORT.TXT\"]')"), 4000), {d1, open: await live()});
    await T({put: {[H + '/Documents/OLD']: {dir: 1}}}); await until(() => w("isDir(node([...homePath('DOCUMENTS'),'OLD']))"), 4000); await w("__X.openPath([...homePath('DOCUMENTS'),'OLD']);1");
    await until(async () => { const o = await live(); return o.length == 1 && o[0].folders.includes(H + '/Documents/OLD') });
    await T({del: [H + '/Documents/OLD']});
    const up = await until(() => w("__X.curPath().join('\\\\')==homePath('DOCUMENTS').join('\\\\')&&__X.body.querySelector('.stat').textContent"), 4000);
    ok('23. a folder of C:\\ deleted by a Linux app under the window: up a level, said so', up == '“OLD” is no longer there: this is the folder it was in.', up);
    await pic(s, 'fswatch-c-gone', await w("(()=>{const r=__X.el.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)})()"));
    ok('24. nothing of it kept in the page\'s storage', !(await w("JSON.stringify(Object.keys(localStorage))")).includes('watch'));
    await s.context().close();
    // the web edition: no rudolfd, nothing asked
    const web = http.createServer((m, z) => { const f = path.join(ROOT, 'iso/www', m.url == '/' ? 'index.html' : path.normalize(decodeURIComponent(m.url.split('?')[0]))); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { z.writeHead(404); return z.end() } z.writeHead(200, {'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream'}); z.end(fs.readFileSync(f)) }).listen(PORT + 1, '127.0.0.1');
    const e = await b.newPage(), asked = []; e.on('pageerror', x => errs.push('web: ' + x.message)); e.on('request', x => { if (/fs\/watch/.test(x.url())) asked.push(x.url()) });
    await e.goto('http://127.0.0.1:' + (PORT + 1) + '/'); await e.waitForFunction(() => typeof explorer == 'function' && FSLOADED && fs['C:'], null, {timeout: 30000});
    await e.evaluate(() => { explorer(['C:']); return 1 }); await wait(1500);
    ok('25. the web edition (no rudolfd): File Explorer as before, no stream asked for', !asked.length && await e.evaluate(() => !!wins.at(-1).body.querySelector('.xc')), asked);
    web.close();
  } catch (e) { ok('the steps ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true}); const n = R.filter(Boolean).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})();
