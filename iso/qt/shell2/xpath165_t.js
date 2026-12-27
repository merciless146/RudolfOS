// 1.6.5 (docs/plan-1.6.5.md Part 18, item 5 a): File Explorer's address as buttons, in Chromium, the baseline: the desktop page as rudolfd serves it
// (iso/qt/native/same_rd.py, Trusted Types enforced by the page's own policy), signed in with a password, the account's files on the disk and no C:
// drive. The steps (xpath165_steps.js) are also Lite's (iso/qt/webkit/xpath165_ci.py) and Native's (iso/qt/native/xpath165_t.js); here also a real
// mouse and keyboard, a bigger scaling of the display, half a screen in the longest language, pictures.
//   node xpath165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), {STEPS, COUNT} = require('./xpath165_steps.js'), PORT = +process.env.XPATH_PORT || 8751, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'xpath165-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
/* Ann's files on the disk, C: gone (core25.js CHOME) */
const onDisk = () => { const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1, chome: 1}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f, JSON.stringify(l)) };
(async () => {
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); onDisk(); for (const f of ['diskhome', 'hid']) fs.writeFileSync(path.join(D, f), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  await fetch(BASE + '/api/test/hid', {method: 'POST', body: '{"reset":true}', headers: {'X-Rudolf-Token': 'tok160same'}});
  const br = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  try {
    const open = async (base, size) => { const ctx = await br.newContext({viewport: size || {width: 1366, height: 768}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort()); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(base + '/'); return p };
    const p = await open(BASE);
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof explorer == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    await p.focus('#lp'); await p.keyboard.type(KEYS.Ann.pw); await p.keyboard.press('Enter');
    await p.waitForFunction(() => USER && USER.n == 'Ann' && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS);
    const r = await p.evaluate('__xp165()'); for (const [n, c, d] of r.checks) ok(n, c, d);
    console.log('ms: ' + JSON.stringify(r.ms));
    ok(`28. the steps ran to their end (${COUNT} checks)`, r.checks.length == COUNT, r.checks.length);
    const shot = async n => { if (!OUT) return; fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, n + '.png')}) };
    const st = () => p.evaluate("(()=>{const X=__xp165win(),a=document.activeElement,m=__xp165menu();return{at:X.body.querySelector('.ad').xat,txt:X.body.querySelector('.xad').classList.contains('txt'),a:a.tagName+'.'+a.className,m:m?m.querySelector('.hi span')&&m.querySelector('.hi span').textContent||'-':null}})()");
    const mid = (n, q) => p.evaluate(([n, q]) => { const b = [...__xp165win().body.querySelectorAll('.xcb')].find(b => b.textContent == n), e = q ? b.nextElementSibling : b, r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, [n, q]);
    const K = async (...k) => { for (const x of k) await p.keyboard.press(x); await wait(150); return st() }, click = async (...a) => { await p.mouse.click(...a); await wait(200); return st() };
    // a real mouse and keyboard
    await p.evaluate("__xp165show('way')"); await p.mouse.move(700, 650); await wait(300); await shot('way');
    let a = await click(...await mid('Home', 1)); await shot('list'); let b = await click(...await mid('Home', 1)), c = await click(...await mid('Home', 1)); ok('29. a real mouse: the ›, again (closed), again (open)', a.m == 'Documents' && b.m === null && c.m == 'Documents', [a, b, c]);
    a = await p.evaluate("(()=>{const r=[...__xp165menu().querySelectorAll('.cmi')].find(e=>/Pictures/.test(e.textContent)).getBoundingClientRect();return[r.left+40,r.top+r.height/2]})()"); await p.mouse.move(...a); await wait(80); b = await st(); c = await click(...a); ok('30. ...the pointer on a row, and a click on it: there, the list with the keyboard', b.m == 'Pictures' && c.at == 'Home/Pictures' && c.a == 'DIV.xc' && c.m === null, [b, c]);
    a = await click(...await mid('Home')); ok('31. ...a click on Home', a.at == 'Home' && a.a == 'DIV.xc', a);
    { const q = await p.evaluate("(()=>{const r=__xp165win().body.querySelector('.xcr').getBoundingClientRect();return[r.right-12,r.top+r.height/2]})()"); a = await click(...q); await p.keyboard.type('Home/Documents/Taxes'); b = await K('Enter'); await wait(300); b = await st(); ok('32. ...a click at the end of the bar, an address typed, Enter', a.txt && b.at == 'Home/Documents/Taxes' && !b.txt && b.a == 'DIV.xc', [a, b]);
      await p.mouse.click(...q); await p.keyboard.type('Home/M'); await p.mouse.click(q[0], q[1], {button: 'right'}); await wait(200); a = await p.evaluate("[!!document.querySelector('.ctx.cmenu'),__xp165win().body.querySelector('.xad').classList.contains('txt'),__xp165win().body.querySelector('.ad').value]"); await K('Escape'); await p.keyboard.type('usic'); b = await K('Enter'); await wait(300); b = await st();
      ok('33. ...the text box\'s own menu (Paste) opened over what is typed: it is kept, and typing goes on', a[0] && a[1] && a[2] == 'Home/M' && b.at == 'Home/Music', [a, b]) }
    await p.evaluate("__xp165show('way')"); a = await p.evaluate("(()=>{__xp165win().body.querySelector('.up').focus();return 1})()"); a = await K('Tab'); b = await K('Home', 'Tab'); c = await K('Shift+Tab', 'ArrowDown'); const d = await K('d', 'o', 'w', 'Enter'); ok('34. a real keyboard: Tab from Up comes to the buttons, one stop; Down, three letters, Enter', /xcb/.test(a.a) && /INPUT.sr/.test(b.a) && c.m == 'Documents' && d.at == 'Home/Downloads', [a, b, c, d]);
    // the display's scaling
    for (const z of [125, 150]) { await p.evaluate(z => { document.documentElement.style.zoom = z / 100 }, z); await p.evaluate("__xp165show('list')"); a = await p.evaluate("(()=>{const b=__xp165win().body.querySelector('.xca.on').getBoundingClientRect(),m=__xp165menu().getBoundingClientRect(),r=__xp165menu().querySelector('.cmi').getBoundingClientRect(),B=__xp165win().body.getBoundingClientRect();return{dx:m.left-b.left,dy:m.top-b.bottom,row:r.width>0&&r.right<=m.right+1,in:m.bottom<=B.bottom+1}})()"); ok('35. the display at ' + z + ' %: the list under its ›, inside the window', Math.abs(a.dx) < 4 && a.dy >= 0 && a.dy < 10 && a.row && a.in, a); await shot('zoom' + z); await K('Escape') } await p.evaluate(() => { document.documentElement.style.zoom = '' });
    // half a screen, the longest language; the dark look; a big screen
    for (const [n, w, dm] of [['half', 683, 'light'], ['half-dark', 683, 'dark']]) { await p.evaluate(([w, dm]) => { S.lang = 'de'; S.dm = dm; applySet(); setLang('de'); const X = __xp165win(); X.el.style.left = '0px'; X.el.style.width = w + 'px' }, [w, dm]); await p.evaluate("__xp165show('way')"); await p.evaluate("__xp165win().openPath([...homePath('DOCUMENTS'),'Taxes','2025'])"); await wait(300);
      a = await p.evaluate("(()=>{const n=__xp165win().body.querySelector('.xcr'),r=n.getBoundingClientRect(),v=[...n.querySelectorAll('button')].filter(b=>b.offsetWidth);return{in:v.every(b=>{const q=b.getBoundingClientRect();return q.left>=r.left-1&&q.right<=r.right+1}),last:v.map(b=>b.textContent).filter(t=>t.length>1).at(-1),h:v.every(b=>b.getBoundingClientRect().height>=14),w:Math.round(r.width)}})()"); ok('36. half a 1366 screen in German (' + n + '): every button whole inside the bar, the last one there', a.in && a.last == '2025' && a.h, a); await shot(n) }
    await p.evaluate("__xp165show('list')"); await wait(200); await shot('half-dark-list'); await K('Escape');
    await p.setViewportSize({width: 1920, height: 1080}); await p.evaluate(() => { S.lang = 'en'; setLang('en'); S.dm = 'dark'; applySet(); __xp165win().el.style.width = '1200px' }); await p.evaluate("__xp165show('list')"); await wait(300); await shot('1920-dark'); await K('Escape'); await p.evaluate(() => { S.dm = 'light'; applySet() }); await p.evaluate("__xp165show('list')"); await wait(300); await shot('1920'); await K('Escape');
    a = await p.evaluate("(()=>{const f=(n)=>getComputedStyle(__xp165win().body.querySelector(n));return[f('.xcb').color,f('.xcb').backgroundColor,f('.ad').webkitTextFillColor]})()"); ok('37. the bar looks as the text box: no button of its own colour, the words under it not painted', a[1] == 'rgba(0, 0, 0, 0)' && a[2] == 'rgba(0, 0, 0, 0)', a);
    ok('38. Trusted Types is enforced on this page', await p.evaluate("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    ok('39. no page errors', !errs.length, errs);
  } catch (e) { ok('the test ran', 0, e.stack) }
  await br.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true});
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
