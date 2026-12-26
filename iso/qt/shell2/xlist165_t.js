// 1.6.5 (docs/plan-1.6.5.md Part 18, item 4): File Explorer's status line, names as they are on the disk and the columns' widths, in Chromium,
// the baseline: the desktop page as rudolfd serves it (iso/qt/native/same_rd.py, Trusted Types enforced by the page's own policy), signed in
// with a password, the account's files on the disk and no C: drive. The steps (xlist165_steps.js) are also Lite's (iso/qt/webkit/xlist165_ci.py)
// and Native's (iso/qt/native/xlist165_t.js); here also: a real mouse on a column's edge, half a window, Guest, the browser-only page, pictures.
//   node xlist165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), http = require('http');
const ROOT = path.join(__dirname, '../../..'), {STEPS, COUNT} = require('./xlist165_steps.js'), PORT = +process.env.XLIST_PORT || 8741, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'xlist165-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
/* Ann's files on the disk, C: gone (core25.js CHOME) */
const onDisk = () => { const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1, chome: 1}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f, JSON.stringify(l)) };
(async () => {
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); onDisk(); for (const f of ['diskhome', 'xlist']) fs.writeFileSync(path.join(D, f), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  await fetch(BASE + '/api/test/xlist', {method: 'POST', body: '{"reset":true}', headers: {'X-Rudolf-Token': 'tok160same'}});
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  const srv2 = http.createServer((q, s) => { const f = path.join(ROOT, 'iso/www', path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^\/$/, '/index.html')); if (fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200, {'content-type': /html$/.test(f) ? 'text/html' : 'application/octet-stream'}); return s.end(fs.readFileSync(f)) } s.writeHead(404); s.end() });
  try {
    const open = async (base, size) => { const ctx = await b.newContext({viewport: size || {width: 1366, height: 768}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort()); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(base + '/'); return p };
    const p = await open(BASE);
    await p.waitForFunction(() => typeof userLogin == 'function' && typeof explorer == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    await p.focus('#lp'); await p.keyboard.type(KEYS.Ann.pw); await p.keyboard.press('Enter');
    await p.waitForFunction(() => USER && USER.n == 'Ann' && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS); await p.evaluate('__xl165files()');
    const r = await p.evaluate('__xl165()'); for (const [n, c, d] of r.checks) ok(n, c, d);
    ok(`29. the steps ran to their end (${COUNT} checks)`, r.checks.length == COUNT, r.checks.length);
    ok('30. Trusted Types is enforced on this page', await p.evaluate("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    // with a real mouse: the edge between Name and Modified
    const box = await p.evaluate('__xl165show()');
    const shot = async (n, pg) => { if (!OUT) return; fs.mkdirSync(OUT, {recursive: true}); await (pg || p).screenshot({path: path.join(OUT, n + '.png')}) };
    await shot('xlist-sized');
    const g = await p.evaluate("(()=>{const t=__xl165win().body.querySelector('.xc thead').rows[0].cells[0],r=t.getBoundingClientRect();return[r.right,r.top+r.height/2,r.width]})()");
    await p.mouse.move(g[0] - 3, g[1]); const cur = await p.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [g[0] - 3, g[1]]);
    await p.mouse.down(); await p.mouse.move(g[0] - 50, g[1] + 30, {steps: 5}); await p.mouse.move(g[0] - 103, g[1] + 60, {steps: 5}); await p.mouse.up(); await wait(200);
    const m = await p.evaluate("(()=>{const W=__xl165win(),t=W.body.querySelector('.xc thead').rows[0].cells[0];return{w:t.getBoundingClientRect().width,sel:W.__ph.tabs()[0].panes[0].sel.size,sort:W.__ph.tabs()[0].panes[0].sk+W.__ph.tabs()[0].panes[0].sd,box:!!document.querySelector('.xmq')}})()");
    ok('31. with a real mouse: the edge has its own pointer; dragged 100 to the left, off the heading, the column follows; nothing sorted, the choice kept, no selection box', cur == 'col-resize' && Math.abs(m.w - (g[2] - 100)) <= 2 && m.sort == 'name1' && m.sel == 1 && !m.box, {cur, m, g});
    await p.mouse.dblclick(m.w ? g[0] - 103 : g[0], g[1]); await wait(200); const f = await p.evaluate("(()=>{const W=__xl165win();return[W.body.querySelector('.xc thead').rows[0].cells[0].offsetWidth,W.__ph.tabs()[0].panes[0].sk+W.__ph.tabs()[0].panes[0].sd]})()");
    ok('32. ...a real double click fits it', f[0] > 150 && f[0] != Math.round(m.w) && f[1] == 'name1', f);
    // half a screen: one line, in the longest language too
    await p.evaluate("(()=>{localStorage.removeItem('bd95xcol:'+uid());const W=__xl165win();W.el.style.left='0px';W.el.style.width='683px';W.__ph.draw()})()"); await wait(400);
    const half = async () => p.evaluate("(()=>{const s=__xl165win().body.querySelector('.stat'),r=document.createRange();r.selectNodeContents(s);return[s.textContent,new Set([...r.getClientRects()].map(q=>Math.round(q.top))).size]})()");
    const h1 = await half(); await shot('xlist-half'); await p.evaluate("S.lang='ru';setLang('ru');__xl165win().__ph.draw()"); await wait(300); const h2 = await half(); await shot('xlist-half-ru'); await p.evaluate("S.lang='de';setLang('de');__xl165win().__ph.draw()"); await wait(300); const h3 = await half(); await p.evaluate("S.lang='en';setLang('en');__xl165win().__ph.draw()");
    ok('33. half a 1366 screen wide: one line, in Russian and German too', h1[1] == 1 && h2[1] == 1 && h3[1] == 1, [h1, h2, h3]);
    if (OUT) { await p.evaluate("S.dm='dark';applySet();__xl165show()"); await wait(500); await shot('xlist-dark'); await p.setViewportSize({width: 1920, height: 1080}); await p.evaluate("S.dm='light';applySet();__xl165win().el.style.width='1200px';__xl165win().__ph.draw();__xl165win().openPath(homePath())"); await wait(500); await shot('xlist-1920') }
    // the browser-only page: no disk to ask about
    await new Promise(r => srv2.listen(PORT + 1, '127.0.0.1', r)); const w = await open('http://127.0.0.1:' + (PORT + 1));
    await w.waitForFunction(() => typeof userLogin == 'function' && typeof FSLOADED != 'undefined' && FSLOADED, null, {timeout: 60000}); await wait(500);
    const web = await w.evaluate(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS.length=0;ACCTS.push({n:'Ann',h:await pwMake('a1'),r:'admin',id:'uAnnA1b2'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');await new Promise(r=>setTimeout(r,1500));
      const W=explorer(['C:']);await new Promise(r=>setTimeout(r,1500));return{s:W.body.querySelector('.stat').textContent,ad:W.body.querySelector('.ad').value,rd:!!RD,rows:[...W.body.querySelectorAll('.xc [data-k]')].map(x=>x.dataset.n),cap:caseKept(homePath('DOCUMENTS')),top:pShow(homePath('DOCUMENTS'))}})()`);
    await shot('xlist-web', w);
    ok('34. the browser-only version: what the page keeps, said as "in this browser"; its C: drive and names as they were', !web.rd && /^\d+ items · .* of .* used in this browser$/.test(web.s) && web.ad == 'C:\\' && web.rows.includes('USERS') && !web.cap && web.top == 'C:\\USERS\\ANN\\DOCUMENTS', web);
    ok('35. no page errors', !errs.length, errs);
  } catch (e) { ok('the test ran', 0, e.stack) }
  await b.close(); srv.kill(); srv2.close(); fs.rmSync(D, {recursive: true, force: true});
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
