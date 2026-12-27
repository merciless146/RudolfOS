// 1.6.5 (docs/plan-1.6.5.md Part 18, item 3): File Explorer's toolbar, in Chromium, the baseline: the desktop page as rudolfd serves it
// (iso/qt/native/same_rd.py, Trusted Types enforced by the page's own policy), signed in with a password, the account's files on the disk and no C:
// drive. The steps (xbar165_steps.js) are also Lite's (iso/qt/webkit/xbar165_ci.py) and Native's (iso/qt/native/xbar165_t.js); here also a real mouse
// and keyboard, a bigger scaling of the display, half a screen in the longest languages, pictures.
//   node xbar165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), http = require('http'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '../../..'), {STEPS, COUNT} = require('./xbar165_steps.js'), PORT = +process.env.XBAR_PORT || 8755, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'xbar165-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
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
    const ctx = await br.newContext({viewport: {width: 1920, height: 1080}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort()); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + '/');
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof explorer == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    await p.focus('#lp'); await p.keyboard.type(KEYS.Ann.pw); await p.keyboard.press('Enter');
    await p.waitForFunction(() => USER && USER.n == 'Ann' && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS);
    const r = await p.evaluate('__xb165()'); for (const [n, c, d] of r.checks) ok(n, c, d);
    console.log('ms: ' + JSON.stringify(r.ms));
    ok(`23. the steps ran to their end (${COUNT} checks)`, r.checks.length == COUNT, r.checks.length);
    const shot = async n => { if (!OUT) return; fs.mkdirSync(OUT, {recursive: true}); await p.screenshot({path: path.join(OUT, n + '.png')}) };
    const show = w => p.evaluate(`__xb165show('${w}')`), mid = s => p.evaluate(s => { const r = __xb165win().body.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, s);
    const st = () => p.evaluate("(()=>{const X=__xb165win(),a=document.activeElement,m=document.querySelector('.ctx.cmenu');return{a:a.tagName+'.'+a.classList[0],s:X.body.querySelector('.stat').textContent,m:m?[...m.querySelectorAll('.cmi')].map(x=>x.textContent):null,hi:m&&m.querySelector('.hi')?m.querySelector('.hi span').textContent:null}})()");
    // a real mouse and keyboard, the window as it opens
    await p.setViewportSize({width: 1366, height: 768}); await show('one'); await p.mouse.move(700, 700); await wait(300); await shot('open');
    await p.mouse.click(...await mid('.xmore')); await wait(200); let a = await st(); await shot('menu'); ok('24. a real mouse: ⋯ opens its menu', a.m && a.m.some(x => /Copy out to…/.test(x)), a); await p.keyboard.press('Escape'); await wait(80); a = await st(); ok('25. ...Escape closes it, the keyboard back at ⋯', !a.m && a.a == 'BUTTON.xmore', a);
    await p.keyboard.press('Enter'); await wait(150); a = await st(); await p.keyboard.press('ArrowDown'); const b = await st(); await p.keyboard.press('Escape'); ok('26. a real keyboard: Enter opens it at its first row, Down goes on', a.m && a.hi && b.hi && a.hi != b.hi, [a, b]);
    await p.mouse.click(...await mid('.xcmd .cu')); await wait(150); a = await st(); await p.mouse.click(...await mid('.xcmd .rn')); await wait(300); const c = await st(); await p.keyboard.press('Escape'); ok('27. Cut, then Rename, clicked: cut, and the name is typed over', /1 item.s. cut/.test(a.s) && /^INPUT/.test(c.a), [a, c]);
    // the display's scaling: the menu under its button
    for (const z of [100, 125, 150]) { await p.evaluate(z => { document.documentElement.style.zoom = z == 100 ? '' : z / 100; Object.assign(__xb165win().el.style, {left: '0px', top: '10px', width: '860px'}) }, z); await show('one'); await p.mouse.click(...await mid('.xmore')); await wait(200); a = await p.evaluate("(()=>{const b=__xb165win().body.querySelector('.xmore').getBoundingClientRect(),m=document.querySelector('.ctx.cmenu').getBoundingClientRect(),z=__xb165win().body.querySelector('.xcmd').getBoundingClientRect(),L=[...__xb165win().body.querySelectorAll('.xcmd>*')].filter(x=>x.offsetWidth).map(x=>x.getBoundingClientRect().right);return{l:m.left<=b.right&&m.right>=b.left,dy:m.top-b.bottom,in:m.right<=document.documentElement.getBoundingClientRect().right+1,bar:Math.max(...L)<=z.right+1}})()"); await shot('zoom' + z); ok('28. the display at ' + z + ' %: the menu under its button, on the screen; the bar whole', a.l && a.dy >= -1 && a.dy < 12 && a.in && a.bar, a); await p.keyboard.press('Escape') }
    await p.evaluate(() => { document.documentElement.style.zoom = '' });
    // half a screen, the longest languages, light and dark; large text; big screens
    for (const [n, l, dm, w, vw, vh] of [['half', 'en', 'light', 683, 1366, 768], ['half-ru', 'ru', 'light', 683, 1366, 768], ['half-de-dark', 'de', 'dark', 683, 1366, 768], ['960-fr', 'fr', 'light', 960, 1920, 1080], ['1366-de', 'de', 'light', 1366, 1366, 768], ['1920', 'en', 'light', 1500, 1920, 1080], ['1920-dark', 'en', 'dark', 1500, 1920, 1080]]) {
      await p.setViewportSize({width: vw, height: vh}); await p.evaluate(([l, dm, w]) => { S.lang = l; S.dm = dm; applySet(); setLang(l); const X = __xb165win(); X.el.style.left = '0px'; X.el.style.top = '20px'; X.el.style.width = w + 'px' }, [l, dm, w]); await show('one'); await p.mouse.move(vw - 5, vh - 60); await wait(300); await shot(n);
      a = await p.evaluate("(()=>{const b=__xb165win().body.querySelector('.xcmd'),r=b.getBoundingClientRect(),L=[...b.children].filter(x=>x.offsetWidth&&x.tagName!='SPAN');return{in:L.every(x=>{const q=x.getBoundingClientRect();return q.left>=r.left-1&&q.right<=r.right+1}),h:Math.round(r.height),one:new Set(L.map(x=>Math.round(x.getBoundingClientRect().bottom/12))).size<3,n:L.map(x=>x.classList[0]+(x.classList.contains('now')?'':'+')).join(' '),w:Math.round(r.width)}})()"); ok('29. ' + n + ': one line, every button whole', a.in && a.h < 48 && a.one, a); if (OUT) console.log('  ' + n + ': ' + a.w + ' px: ' + a.n) }
    await p.evaluate(() => { S.lang = 'en'; setLang('en'); S.dm = 'light'; applySet(); __xb165win().el.style.width = '683px' }); await p.setViewportSize({width: 1366, height: 768}); await p.evaluate(() => { document.documentElement.classList.add('touch') }); await show('one'); await wait(300); await shot('touch'); a = await p.evaluate("(()=>{const b=__xb165win().body.querySelector('.xcmd'),r=b.getBoundingClientRect();return[...b.children].filter(x=>x.offsetWidth).every(x=>x.getBoundingClientRect().right<=r.right+1)})()"); ok('30. ...with the larger buttons of touch', a, a); await p.evaluate(() => document.documentElement.classList.remove('touch'));
    // the browser-only page (served without rudolfd): Upload and Download, where the two words are true; the ⋯ menu only when something is in it
    { const WWW = path.join(ROOT, 'iso/www'), srv2 = http.createServer((q, a) => { const f = path.join(WWW, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { if (e || !f.startsWith(WWW)) { a.writeHead(404); return a.end() } a.writeHead(200, {'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}); a.end(b) }) });
      await new Promise(r => srv2.listen(PORT + 1, '127.0.0.1', r)); const w = await ctx.newPage(); w.on('pageerror', e => errs.push(e.message)); await w.setViewportSize({width: 1920, height: 1080}); await w.goto('http://127.0.0.1:' + (PORT + 1) + '/');
      await w.waitForFunction(() => typeof userLogin == 'function' && typeof FSLOADED != 'undefined' && FSLOADED, null, {timeout: 60000}); await wait(500);
      const web = await w.evaluate(`(async()=>{const wt=ms=>new Promise(r=>setTimeout(r,ms));try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await wt(1200);
        node(homePath('DOCUMENTS'))['A.TXT']='a';const W=explorer(homePath('DOCUMENTS')),q=s=>W.body.querySelector(s),v=()=>[...q('.xcmd').children].filter(b=>b.offsetWidth&&b.tagName=='BUTTON').map(b=>(b.querySelector('.xbw')||b).textContent+(b.getAttribute('aria-disabled')?'-':''));W.el.style.left='0px';W.el.style.width='1800px';await wt(500);const o={rd:!!RD,a:v()};q('[data-n="A.TXT"]').click();await wt(50);o.b=v();
        const cm=cmenu;cmenu=(x,y,i)=>{o.ctx=i.filter(r=>r&&r!='-').map(r=>r[0])};q('[data-n="A.TXT"]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));W.el.style.width='600px';await wt(300);q('.xmore').click();cmenu=cm;o.more=o.ctx;return o})()`);
      ok('31. the browser-only version keeps Upload and Download; no ⋯ until something has no room', !web.rd && web.a.includes('Upload') && web.a.includes('Download-') && web.b.includes('Download') && !web.a.includes('⋯') && web.more.includes('Download') && !web.more.some(x => /Copy (in|out)/.test(x)), web); await w.close(); srv2.close() }
    ok('32. Trusted Types is enforced on this page', await p.evaluate("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    ok('33. no page errors', !errs.length, errs);
  } catch (e) { ok('the test ran', 0, e.stack) }
  await br.close(); srv.kill(); fs.rmSync(D, {recursive: true, force: true});
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
