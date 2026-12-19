// 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): files by Bluetooth (desktop/btfiles64.js) in Chromium, the baseline: the desktop page as
// rudolfd serves it (iso/qt/native/same_rd.py, Trusted Types enforced by the page's own policy), signed in with a password, the account's
// home on the disk (DIR/dh), with a stand-in for rudolfd's bt/files requests that answers as rudolfd-btfiles.inc (iso/qt/host/fixtures/
// btfiles_rd.py). The steps (btfiles164_steps.js) are also Lite's and Native's; here also: rudolfd's event through events/wait, the page's
// question box (Don't accept, too late), C:\'s files sent from where the home has them, a received file opened and checked by the
// antivirus, Settings › Bluetooth's Receive files (Guest too), a standard account, pictures, the web edition (nothing of it).
//   node btfiles164_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), http = require('http');
const ROOT = path.join(__dirname, '../../..'), {STEPS} = require('./btfiles164_steps.js'), PORT = +process.env.BTF_PORT || 8712, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'btfiles164-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
const T = async o => (await (await fetch(BASE + '/api/test/btfiles', o ? {method: 'POST', headers: {'X-Rudolf-Token': 'tok160same'}, body: JSON.stringify(o)} : {headers: {'X-Rudolf-Token': 'tok160same'}})).json());
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 8000)) { let r = null; try { r = await f() } catch (e) {} if (r) return r; await wait(80) } return null }
(async () => {
  // the stand-in says only what rudolfd says
  const inc = fs.readFileSync(path.join(ROOT, 'iso/sys/rudolfd-btfiles.inc'), 'utf8');
  const w = JSON.parse(cp.execFileSync('python3', ['-c', "import sys,json;sys.path.insert(0,sys.argv[1]);import btfiles_rd;print(json.dumps(btfiles_rd.words()))", FIX]).toString()), odd = w.filter(x => !inc.includes(x));
  ok('0. each of the stand-in\'s ' + w.length + ' answers in words is rudolfd-btfiles.inc\'s', w.length > 30 && !odd.length, odd);
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); fs.writeFileSync(path.join(D, 'btfiles'), '1'); fs.writeFileSync(path.join(D, 'diskhome'), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  const signin = async (n, pw) => { const ctx = await b.newContext({viewport: {width: 1280, height: 800}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(n + ': ' + e.message)); await p.goto(BASE + '/');
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof btfWin == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    if (n != 'Ann') { await p.evaluate(n => { const s = document.getElementById('lu'); s.value = n; s.dispatchEvent(new Event('change', {bubbles: true})); s.dispatchEvent(new Event('input', {bubbles: true})) }, n); await wait(300) }
    await p.focus('#lp'); await p.keyboard.type(pw); await p.keyboard.press('Enter');
    await p.waitForFunction(n => USER && USER.n == n && getComputedStyle(document.getElementById('login')).display == 'none', n, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS); return p };
  const pic = async (p, n, box) => { if (OUT) { fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, n + '.png'), clip: box && {x: Math.max(0, box[0] - 6), y: Math.max(0, box[1] - 6), width: box[2] + 12, height: box[3] + 12}}) } };
  const boxOf = sel => `(()=>{const e=${sel};if(!e)return null;const r=e.getBoundingClientRect();return[r.left,r.top,r.width,r.height].map(Math.round)})()`;
  try {
    const p = await signin('Ann', KEYS.Ann.pw), q = s => p.evaluate(s);
    ok('17. Ann\'s home is on the disk (C:\\ is where rudolfd sends from)', await q('hdOn()'));
    const r = await q('__bt164()'); for (const [n, c, d] of r.checks) ok(n, c, d);
    ok('18. the steps ran to their end', r.checks.length == 16, r.checks.length);
    ok('19. Trusted Types is enforced on this page', await q("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    // rudolfd's own event, through events/wait as the page hears it: a file offered asks at once
    await q("(()=>{wins.slice().forEach(w=>w.close());return 1})()"); await T({reset: true, acct: await q('HD.acct')}); await q('btfLoad()');
    await T({offer: {id: '0000001a', name: 'Notes <b>x</b>.txt', size: 300, file: 'hello', device: 'Ann’s Phone'}}); await T({event: 'btfile {"id":"0000001a","dir":"in","state":"asking"}'});
    const qb = await until(() => q("(document.querySelector('.btf64q')||{}).textContent"), 8000);
    ok('20. rudolfd\'s btfile event (events/wait): the question at the bottom right at once, its name as text', qb == '📥 A file by BluetoothAccept “Notes <b>x</b>.txt” (300 B) from Ann’s Phone?It goes to Downloads. Choose Accept only if you are expecting it.Don’t acceptAccept' && !(await q("!!document.querySelector('.btf64q b')")), qb);
    const qbox = await q(boxOf("document.querySelector('.btf64q')"));
    ok('21. ...at the bottom right above the taskbar, as Bluetooth\'s pairing question (16 px from the edge, 64 from the bottom)', qbox && Math.abs(qbox[0] + qbox[2] - 1264) <= 1 && Math.abs(qbox[1] + qbox[3] - 736) <= 1, qbox);
    await q("document.querySelectorAll('.toast,.ntoast,.rtoast').forEach(x=>x.remove());1"); await pic(p, 'bt-ask', qbox);
    await q("document.querySelector('.btf64q button[data-a=no]').click()"); await until(async () => (await T()).calls.some(c => c[1] == 'bt/files/answer'));
    const a0 = (await T()).calls.filter(c => c[1] == 'bt/files/answer');
    ok('22. Don\'t accept: POST bt/files/answer?id=&ok=0, the box gone', a0.length == 1 && a0[0][2] == 'id=0000001a&ok=0' && await until(() => q("!document.querySelector('.btf64q')")), a0);
    await T({offer: {id: '0000001b', name: 'late.txt', size: 10, device: 'Pixel 8'}}); await q("evDispatch('btfile {\"id\":\"0000001b\",\"dir\":\"in\",\"state\":\"asking\"}')"); await until(() => q("!!document.querySelector('.btf64q')"));
    await T({set: {'0000001b': {state: 'refused'}}}); await q("document.querySelector('.btf64q button[data-a=yes]').click()");
    const late = await until(() => q("(t=>/answered/.test(t)&&t)((document.querySelector('.btf64q')||{}).textContent||'')"));
    ok('23. answered after its 45 s: rudolfd\'s 409 said in the box, which an OK closes', late == '📥 A file by BluetoothIt was already answered, or has run out of time.OK', late);
    await q("[...document.querySelectorAll('.btf64q button')].find(b=>b.textContent=='OK').click()"); ok('24. ...OK: gone', await until(() => q("!document.querySelector('.btf64q')")));
    // a file received: in the home's Downloads, opened from the transfers' window; then one the antivirus finds
    await T({offer: {id: '0000001c', name: 'list.txt', size: 5, file: 'milk!', device: 'Pixel 8'}}); await q("evDispatch('btfile {\"id\":\"0000001c\",\"dir\":\"in\",\"state\":\"asking\"}')"); await until(() => q("!!document.querySelector('.btf64q')"));
    await q("document.querySelector('.btf64q button[data-a=yes]').click()"); await until(async () => (await T()).transfers.find(t => t.id == '0000001c' && t.path));
    const pth = (await T()).transfers.find(t => t.id == '0000001c').path; await T({set: {'0000001c': {state: 'done', done: 5}}}); await q("evDispatch('btfile {\"id\":\"0000001c\",\"dir\":\"in\",\"state\":\"done\"}')");
    await q('btfWin();1'); await until(() => q("[...document.querySelectorAll('.btfx[data-id=\"0000001c\"] button')].some(b=>b.textContent=='Open')"));
    await q("[...document.querySelectorAll('.btfx[data-id=\"0000001c\"] button')].find(b=>b.textContent=='Open').click()");
    const opened = await until(() => q("(w=>w&&[...w.body.querySelectorAll('textarea')].some(t=>t.value=='milk!')&&w.el.querySelector('.t').textContent)(wins.find(w=>/^list\\.txt/i.test(w.el.querySelector('.t').textContent)))"), 10000);
    ok('25. a file received (in the home\'s Downloads on the disk): Open shows it, from C:\\', pth == '/persist/accounts/' + (await q('HD.acct')) + '/Downloads/list.txt' && !!opened, {pth, opened});
    await q("[...document.querySelectorAll('.btfx[data-id=\"0000001c\"] button')].find(b=>b.textContent=='Show in folder').click()");
    const shown = await until(() => q("(w=>w&&w.body.querySelector('.ad').value)(wins.filter(w=>w.app=='explorer').pop())"));
    ok('26. ...Show in folder: File Explorer at Downloads', /DOWNLOADS$/i.test(shown || ''), shown);
    const EI = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*', n0 = await q('__bt164N.length');
    await T({offer: {id: '0000001d', name: 'readme.txt', size: EI.length, file: EI, device: 'Pixel 8'}}); await q("evDispatch('btfile {\"id\":\"0000001d\",\"dir\":\"in\",\"state\":\"asking\"}')"); await until(() => q("!!document.querySelector('.btf64q')"));
    await q("document.querySelector('.btf64q button[data-a=yes]').click()"); await until(async () => (await T()).transfers.find(t => t.id == '0000001d' && t.path));
    const ep = (await T()).transfers.find(t => t.id == '0000001d').path; await T({set: {'0000001d': {state: 'done', done: EI.length}}}); await q("evDispatch('btfile {\"id\":\"0000001d\",\"dir\":\"in\",\"state\":\"done\"}')");
    const said = await until(() => q(`__bt164N.slice(${n0}).find(x=>/deleted/.test(x))`)), gone = !fs.existsSync(path.join(D, 'dh', await q('HD.acct'), 'Downloads', 'readme.txt'));
    ok('27. one the antivirus finds (its first bytes read with fs/read and a Range): deleted, said', said == 'Bluetooth file deleted | readme.txt from Pixel 8: the antivirus found EICAR-Test-File.' && gone && (await T()).calls.some(c => c[1] == 'fs/delete' && c[2] == 'path=' + encodeURIComponent(ep)), {said, gone});
    // C:\'s files: sent from where the home has them, written there first
    await q("(()=>{wins.slice().forEach(w=>w.close());const d=node(homePath('DOCUMENTS'));d['PLAN.TXT']='the plan';fsSave();return 1})()");
    await T({reset: true, acct: await q('HD.acct')});
    const cs = await q("(async()=>{const it=btfSendItem([{c:homePath('DOCUMENTS').concat('PLAN.TXT')}],1);it[1]();for(let i=0;i<100&&!(wins.find(w=>w.__btfs)||{body:{querySelector:()=>0}}).body.querySelector('.bsdv');i++)await new Promise(r=>setTimeout(r,50));wins.find(w=>w.__btfs).body.querySelector('.bss').click();await new Promise(r=>setTimeout(r,800));return 1})()");
    const sc = (await T()).calls.find(c => c[1] == 'bt/files/send'), acct = await q('HD.acct');
    ok('28. a file of C:\\ (Documents): rudolfd is given where the home has it on the disk, written there first', cs && sc && sc[3] == '/persist/accounts/' + acct + '/Documents/PLAN.TXT' && fs.readFileSync(path.join(D, 'dh', acct, 'Documents', 'PLAN.TXT'), 'utf8') == 'the plan', {sc});
    const gs = await q("(async()=>{wins.slice().forEach(w=>w.close());const u=USER;USER=Object.assign({},u,{r:'guest'});const a=HD.acct;HD.acct=null;let t='';try{const W=await btfSendDlg([{c:['C:','USERS','GUEST','A.TXT']}],1);t=W.body.querySelector('.bsn').textContent+'|'+W.body.querySelector('.bss').disabled}finally{USER=u;HD.acct=a}return t})()");
    ok('29. a Guest\'s file (not on the disk): said, nothing to send', gs == 'A.TXT: Guest’s files are gone at the sign-out, and have no permissions of their own.|true', gs);
    // pictures: the send window, the transfers' window, light and dark
    await q("(()=>{wins.slice().forEach(w=>w.close());return 1})()"); await T({reset: true, acct: await q('HD.acct')});
    await q("(async()=>{await btfSendDlg([{path:'/media/btstick/a.txt'},{path:'/media/btstick/b.jpg'}],3);for(let i=0;i<60&&!document.querySelector('.bsdv');i++)await new Promise(r=>setTimeout(r,50));return 1})()"); await wait(300);
    await pic(p, 'bt-send', await q(boxOf("wins.find(w=>w.__btfs).el")));
    await pic(p, 'bt-transfers', await q('__bt164show()'));
    await q("S.dm='dark';applySet();1"); await wait(500); await pic(p, 'bt-transfers-dark', await q(boxOf("wins.find(w=>w.__btf).el"))); await q("S.dm='light';applySet();1");
    ok('30. nothing of the transfers kept in the page\'s storage', !/holiday\.jpg|report\.pdf|bt\/files|0000000/.test(await q("JSON.stringify(Object.entries(localStorage))")));
    // Settings › Bluetooth: Receive files
    await q("(()=>{wins.slice().forEach(w=>w.close());settings('bt');return 1})()"); await T({reset: true});
    const row = await until(() => q("(r=>r&&r.style.display!='none'&&r.textContent)(document.querySelector('.btfrow'))"), 8000);
    ok('31. Settings › Bluetooth: "Receive files from paired devices", on, with what it does', row == 'Receive files Receive files from paired devicesFiles from paired devices are received: each one is asked about first, then put in Downloads.Files sent and received…' && await q("document.querySelector('.btfon').checked"), row);
    await wait(500); await pic(p, 'bt-settings', await q(boxOf("document.querySelector('.btfrow').closest('.win')")));
    await q("(()=>{const c=document.querySelector('.btfon');c.click();return 1})()"); const off = await until(async () => (await T()).calls.some(c => c[1] == 'bt/files/receive') && q("(t=>/turned off/.test(t)&&t)(document.querySelector('.btfwhy').textContent)"));
    ok('32. ...turned off: POST bt/files/receive?on=0, and it says so', off == 'Receiving files is turned off (Settings › Bluetooth).' && (await T()).calls.find(c => c[1] == 'bt/files/receive')[2] == 'on=0' && !(await q("document.querySelector('.btfon').checked")), off);
    await T({off: false, recv: {on: false, why: 'device'}}); await q('btfLoad()'); const dv = await until(() => q("(t=>/no paired/.test(t)&&t)(document.querySelector('.btfwhy').textContent)"));
    ok('33. ...on, but no paired device sends files: rudolfd\'s why said', dv == 'Nothing is received: no paired device sends files.', dv);
    await T({guest: true}); await q('btfLoad()'); const gu = await until(() => q("(t=>/Guest/.test(t)&&t)(document.querySelector('.btfwhy').textContent)"));
    ok('34. ...Guest: nothing offered, said', gu == 'Guest receives no files by Bluetooth.' && await q("document.querySelector('.btfon').disabled"), gu);
    await T({guest: false}); await q("document.querySelector('.btflist').click()"); ok('35. ...Files sent and received… opens the transfers\' window', await until(() => q("!!wins.find(w=>w.__btf)")));
    await p.context().close();
    // a standard account: the same
    const s = await signin('Bob', KEYS.Bob.pw); await T({reset: true, acct: await s.evaluate('HD.acct')});
    const bob = await s.evaluate('__bt164()'); const bad = bob.checks.filter(c => !c[1]);
    ok('36. Bob, a standard account: the same steps (' + bob.checks.length + ')', bob.checks.length == 16 && !bad.length, [bad, await s.evaluate("wins.map(w=>w.el.querySelector('.t').textContent+':'+w.body.textContent.slice(0,200))")]);
    await s.context().close();
    // the web edition: no rudolfd, nothing of it
    const web = http.createServer((m, z) => { const f = path.join(ROOT, 'iso/www', m.url == '/' ? 'index.html' : path.normalize(decodeURIComponent(m.url.split('?')[0]))); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { z.writeHead(404); return z.end() } z.writeHead(200, {'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream'}); z.end(fs.readFileSync(f)) }).listen(PORT + 1, '127.0.0.1');
    const e = await b.newPage(), asked = []; e.on('pageerror', x => errs.push('web: ' + x.message)); e.on('request', x => { if (/\/api\//.test(x.url())) asked.push(x.url()) });
    await e.goto('http://127.0.0.1:' + (PORT + 1) + '/'); await e.waitForFunction(() => typeof explorer == 'function' && FSLOADED && fs['C:'], null, {timeout: 30000});
    const wr = await e.evaluate(async () => { const o = cmenu; let got = null; cmenu = (x, y, it) => { got = it }; try { const X = explorer(['C:']); await new Promise(r => setTimeout(r, 800)); const tr = X.body.querySelector('.xc tr[data-k]'); tr && tr.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true})) } finally { cmenu = o } return (got || []).filter(Boolean).map(i => i[0]).join('|') });
    ok('37. the web edition (no rudolfd): no Send to Bluetooth device…, nothing asked', !/Bluetooth/.test(wr) && /Properties/.test(wr) && !asked.length, {wr, asked});
    web.close();
  } catch (e) { ok('the steps ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true}); const n = R.filter(Boolean).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1);
})();
