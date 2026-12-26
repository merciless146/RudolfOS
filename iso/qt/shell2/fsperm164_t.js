// 1.6.4 (docs/plan-1.6.4.md Part 20, item 3): File Explorer's Properties › Permissions (desktop/fsperm64.js) in Chromium, the baseline: the
// desktop page as rudolfd serves it (iso/qt/native/same_rd.py, Trusted Types enforced by the page's own policy), signed in with a password,
// with a stand-in for fs/perm that answers as rudolfd-fsperm.inc (iso/qt/host/fixtures/fsperm_rd.py). The steps (fsperm164_steps.js) are also
// Lite's and Native's; here also: C:\'s files (a standard account whose home is on the disk: the path rudolfd is asked for, Drive C, a file
// not on the disk), the keyboard, the administrator's prompt typed by a standard account, the web edition without the tab, pictures.
//   node fsperm164_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), http = require('http');
const ROOT = path.join(__dirname, '../../..'), {STEPS} = require('./fsperm164_steps.js'), PORT = +process.env.FSPERM_PORT || 8690, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'fsperm164-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
(async () => {
  // the stand-in says only what rudolfd says
  const inc = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd-fsperm.inc'), 'utf8');
  const words = JSON.parse(cp.execFileSync('python3', ['-c', "import sys,json;sys.path.insert(0,sys.argv[1]);import fsperm_rd;print(json.dumps(fsperm_rd.words()))", FIX]).toString()), odd = words.filter(w => !inc.includes(w));
  ok('0. each of the stand-in\'s ' + words.length + ' answers in words is rudolfd-fsperm.inc\'s', words.length > 10 && !odd.length, odd);
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); fs.writeFileSync(path.join(D, 'fsperm'), '1'); fs.writeFileSync(path.join(D, 'diskhome'), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  const signin = async (n, pw) => { const ctx = await b.newContext({viewport: {width: 1280, height: 800}}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(n + ': ' + e.message)); await p.goto(BASE + '/');
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof permTabs == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    if (n != 'Ann') { await p.evaluate(n => { const s = document.getElementById('lu'); s.value = n; s.dispatchEvent(new Event('change', {bubbles: true})); s.dispatchEvent(new Event('input', {bubbles: true})) }, n); await wait(300) }
    await p.focus('#lp'); await p.keyboard.type(pw); await p.keyboard.press('Enter');
    await p.waitForFunction(n => USER && USER.n == n && getComputedStyle(document.getElementById('login')).display == 'none', n, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS); return p };
  const pic = async (p, n, box) => { if (OUT) { fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, n + '.png'), clip: box && {x: Math.max(0, box[0] - 6), y: Math.max(0, box[1] - 6), width: box[2] + 12, height: box[3] + 12}}) } };
  try {
    const p = await signin('Ann', KEYS.Ann.pw), q = s => p.evaluate(s);
    const r = await q(`__perm164('Ann',${JSON.stringify(KEYS.Ann.pw)},'Bob')`); for (const [n, c, d] of r.checks) ok(n, c, d);
    ok('24. the steps ran to their end', r.checks.length == 23, r.checks.length);
    ok('25. Trusted Types is enforced on this page', await q("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    // pictures, and the tab by the keyboard
    await q("__perm164files('Ann','Bob')"); for (const f of ['mine.txt', 'folder', 'root.txt', 'fat.txt', 'twice.txt']) await pic(p, 'perm-' + f.replace(/\..*/, ''), await q(`__perm164show('${f}')`));
    const bx = await q("__perm164show('mine.txt')"); await p.focus('.apw [role=tab][aria-selected=true]'); await p.keyboard.press('ArrowLeft');
    const k1 = await q("[...document.querySelectorAll('.apw [role=tab]')].map(b=>b.getAttribute('aria-selected')+(b==document.activeElement?'*':'')).join()"); await pic(p, 'perm-general', bx); await p.keyboard.press('ArrowRight');
    const fit = await q("(()=>{const e=document.querySelector('.pmpane');return [e.scrollWidth<=e.clientWidth,e.scrollHeight<=e.clientHeight,e.clientHeight,e.scrollHeight]})()");
    ok('26. the tabs by the keyboard (Left, Right); the page fits its window', k1 == 'true*,false' && await q("document.querySelectorAll('.apw [role=tab]')[1]==document.activeElement") && fit[0] && fit[1], {k1, fit});
    await q("S.dm='dark';applySet();1"); await wait(500); await pic(p, 'perm-dark', await q("__perm164show('mine.txt')"));
    await p.evaluate(() => { const g = document.querySelector('.pmgrid input[aria-label="Everyone: write"]'); g.click(); const s = document.querySelector('.pmo'); s.value = 'acct1002'; s.dispatchEvent(new Event('change')) }); await p.click('.pma'); await p.waitForSelector('.rmodal .ep'); await pic(p, 'perm-prompt'); await p.click('.rmodal .en');
    ok('27. the administrator\'s own C:\\ kept in the desktop\'s storage (no folder on the disk): the tab says why, nothing asked of rudolfd', await q("(async()=>{const n0=(await(await fetch('/api/test/fsperm',{headers:{'X-Rudolf-Token':RD.token}})).json()).calls.length;const on=hdOn();const d=permOfC(['C:','USERS','BOB','X.TXT']);const a=permOfC([...homePath('DOCUMENTS'),'X.TXT']);return on?!!a.path&&/Another account/.test(d.why):/desktop’s own storage/.test(a.why)&&!a.path})()"));
    await p.context().close();
    // a standard account whose home is on the disk: C:\'s files by the path rudolfd has them under
    const s = await signin('Bob', KEYS.Bob.pw), w = x => s.evaluate(x);
    const id = KEYS.Bob.id; ok('28. Bob, a standard account, has his home on the disk', await w('hdOn()'));
    await w(`(async()=>{node(homePath('DOCUMENTS'))['NOTE.TXT']='a note';fsSave();await fetch('/api/test/fsperm',{method:'POST',headers:{'X-Rudolf-Token':RD.token},body:JSON.stringify({kind:1,uid:1002,acct:${JSON.stringify(id)},accts:[[1001,${JSON.stringify(KEYS.Ann.id)}],[1002,${JSON.stringify(id)}]],admin:['Ann',${JSON.stringify(KEYS.Ann.pw)}],files:{${JSON.stringify('/persist/accounts/' + id + '/Documents/NOTE.TXT')}:{uid:1002,gid:1002,mode:0o644},${JSON.stringify('/persist/accounts/' + id)}:{uid:1002,gid:1002,mode:0o700,dir:1}}})});fileProps([...homePath('DOCUMENTS'),'NOTE.TXT']);return 1})()`);
    await s.click('.apw [role=tab]:nth-child(2)'); await s.waitForSelector('.pmgrid');
    const last = async () => (await (await fetch(BASE + '/api/test/fsperm', {headers: {'X-Rudolf-Token': 'tok160same'}})).json()).calls.at(-1);
    ok('29. a file of his Documents in C:\\: written to the disk first, then asked for where it is there', (await last())[1] == '/persist/accounts/' + id + '/Documents/NOTE.TXT' && fs.existsSync(path.join(D, 'dh', id, 'Documents/NOTE.TXT')), await last());
    await s.selectOption('.pmo', {label: 'Ann'}); await s.click('.pma'); await s.waitForSelector('.rmodal .ep');
    const who = await w("[...document.querySelectorAll('.rmodal .ea option')].map(o=>o.value).join()"); await s.focus('.rmodal .ep'); await s.keyboard.type(KEYS.Ann.pw); await s.keyboard.press('Enter'); await s.waitForFunction(() => /^Saved/.test((document.querySelector('.pmmsg') || {}).textContent), null, {timeout: 15000});
    ok('30. given to Ann: the prompt names the administrators only, Ann types her password there, and it is said who allowed it', who == 'Ann' && await w("document.querySelector('.pmmsg').textContent") == 'Saved, with Ann’s permission.' && (await last())[2].owner == 'acct1001' && (await last())[2].n == 'Ann', who);
    ok('31. the paths: his home itself, his Drive C (1.6.4) and what was in it once there is no drive (1.6.5), another account\'s folder, a Guest', await w(`(()=>{const a=permOfC(homePath()).path=='/persist/accounts/${id}',o=CF.on,v=CF.guest,h=CF.home;CF.on=true;CF.guest=false;CF.home=false;const c0=permOfC(['C:','PROGRAMS','A.TXT']).path=='/persist/accounts/${id}/Drive C/PROGRAMS/A.TXT'&&permOfC(['C:']).path=='/persist/accounts/${id}/Drive C';CF.home=true;/* (1.6.5: with no drive, the same paths are the home's) */const c=c0&&permOfC(['C:','PROGRAMS','A.TXT']).path=='/persist/accounts/${id}/Programs/A.TXT'&&permOfC(['C:']).path=='/persist/accounts/${id}';CF.on=o;CF.guest=v;CF.home=h;
      const x=permOfC(['C:','USERS','ANN','A.TXT']).why,u=USER;USER={n:'Guest',r:'guest'};const g=permOfC(['C:','USERS','GUEST','A.TXT']);USER=u;return [a,c,/^Another account/.test(x),!g.path&&/^Guest/.test(g.why)].join()})()`) == 'true,true,true,true');
    ok('32. no password is kept in the page\'s storage or written to its log', !(await w("JSON.stringify(Object.entries(localStorage))")).includes(KEYS.Ann.pw));
    await s.context().close();
    // the web edition: no rudolfd, no tab
    const web = http.createServer((m, z) => { const f = path.join(ROOT, 'iso/www', m.url == '/' ? 'index.html' : path.normalize(decodeURIComponent(m.url.split('?')[0]))); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { z.writeHead(404); return z.end() } z.writeHead(200, {'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream'}); z.end(fs.readFileSync(f)) }).listen(PORT + 1, '127.0.0.1');
    const e = await b.newPage(); e.on('pageerror', x => errs.push('web: ' + x.message)); await e.goto('http://127.0.0.1:' + (PORT + 1) + '/'); await e.waitForFunction(() => typeof fileProps == 'function' && FSLOADED && fs['C:'], null, {timeout: 30000});
    ok('33. the web edition (no rudolfd): Properties as before, without the tab', await e.evaluate("(()=>{fs['C:']['Z.TXT']='z';fileProps(['C:','Z.TXT']);const W=wins.at(-1);return /Z\\.TXT/.test(W.body.textContent)&&!W.body.querySelector('[role=tab]')&&!!W.body.querySelector('.pact')})()"));
    web.close();
  } catch (e) { ok('the steps ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true}); const n = R.filter(Boolean).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})();
