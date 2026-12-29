// 1.6.5 (docs/plan-1.6.5.md Part 18, item 9): Open in Terminal in File Explorer's right-click menu, in Chromium, the baseline: the desktop page as rudolfd
// serves it (iso/qt/native/same_rd.py, Trusted Types enforced), signed in with a password, the account's files real files. The steps (termat165_steps.js)
// are also Lite's (iso/qt/webkit/termat165_ci.py) and Native's (iso/qt/native/termat165_t.js). Here also: the Terminal's tabs, the Command Prompt where
// there is no Debian, by the keyboard alone, the browser-only page and Guest, the row's words in every language with pictures.
//   node termat165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), http = require('http');
const ROOT = path.join(__dirname, '../../..'), {STEPS, COUNT} = require('./termat165_steps.js'), PORT = +process.env.TA_PORT || 8785, BASE = 'http://127.0.0.1:' + PORT, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 1200) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'termat165-')), FIX = path.join(ROOT, 'iso/qt/host/fixtures');
const onDisk = () => { const f = path.join(D, 'ls.json'), l = JSON.parse(fs.readFileSync(f)), u = JSON.parse(l.data.bd95user); u.accts.forEach(a => { if (a.n == 'Ann') Object.assign(a, {disk: 1, cfold: 1, chome: 1}) }); l.data.bd95user = JSON.stringify(u); fs.writeFileSync(f, JSON.stringify(l)) };
const post = (w, o) => fetch(BASE + '/api/test/' + w, {method: 'POST', body: JSON.stringify(o || {}), headers: {'X-Rudolf-Token': 'tok160same'}}).then(r => r.json());
const TERM = `(()=>{const w=wins.filter(w=>w.term);return{n:w.length,front:!!w.length&&wins.every(x=>x===w[0]||+x.el.style.zIndex<=+w[0].el.style.zIndex),tabs:w.length?[...w[0].body.querySelectorAll('.dttab')].map(b=>b.firstChild.textContent):[],on:w.length?[...w[0].body.querySelectorAll('.dttab')].findIndex(b=>b.classList.contains('on')):-1,
  msg:w.length?[...w[0].body.querySelectorAll('.msg')].map(x=>x.textContent):[],pr:w.length?[...w[0].body.querySelectorAll('.dtbox')].filter(b=>b.style.display!='none').map(b=>(b.querySelector('.pr')||{}).textContent||'').join():'' ,has:w.length?w[0].el.contains(document.activeElement):false}})()`;
(async () => {
  cp.execFileSync('node', [path.join(FIX, 'deskls.js'), path.join(D, 'ls.json'), path.join(D, 'keys.json')]); const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json')));
  require('../native/same_state.js').state(D, {}, {}); onDisk(); for (const f of ['diskhome', 'hid', 'term']) fs.writeFileSync(path.join(D, f), '1');
  const srv = cp.spawn('python3', [path.join(ROOT, 'iso/qt/native/same_rd.py'), String(PORT), D], {stdio: 'ignore'});
  for (let i = 0; i < 80; i++) { try { await fetch(BASE + '/'); break } catch (e) { await wait(250) } }
  await post('hid', {reset: true});
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), errs = [];
  const srv2 = http.createServer((q, s) => { const f = path.join(ROOT, 'iso/www', path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^\/$/, '/index.html')); if (fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200, {'content-type': /html$/.test(f) ? 'text/html' : /js$/.test(f) ? 'text/javascript' : 'application/octet-stream'}); return s.end(fs.readFileSync(f)) } s.writeHead(404); s.end() });
  try {
    const ctx = await b.newContext({viewport: {width: 1366, height: 768}, timezoneId: 'UTC'}); await ctx.route(u => !/^https?:\/\/127\.0\.0\.1/.test(u.href), r => r.abort());
    const open = async base => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(base + '/'); return p };
    const p = await open(BASE); await p.waitForFunction(() => typeof userLogin == 'function' && typeof explorer == 'function' && getComputedStyle(document.getElementById('login')).display != 'none', null, {timeout: 60000}); await wait(800);
    await p.focus('#lp'); await p.keyboard.type(KEYS.Ann.pw); await p.keyboard.press('Enter'); await p.waitForFunction(() => USER && USER.n == 'Ann' && getComputedStyle(document.getElementById('login')).display == 'none', null, {timeout: 60000}); await wait(2500);
    await p.evaluate(() => { wins.slice().forEach(w => w.close()); document.querySelectorAll('.rmodal,.toast').forEach(x => x.remove()) }); await p.evaluate(STEPS);
    const r = await p.evaluate('__ta165()'); for (const [n, c, d] of r.checks) ok(n, c, d); ok(`the steps ran to their end (${COUNT} checks)`, r.checks.length == COUNT, r.checks.length);
    ok('Trusted Types is enforced on this page', await p.evaluate("(()=>{try{document.createElement('div').innerHTML='<b>x</b>';return false}catch(e){return /TrustedHTML/.test(e.message)}})()"));
    // the Terminal: one window, a tab for each, the newest in front with the keyboard
    const shut = () => p.evaluate("wins.filter(w=>w.term).forEach(w=>w.close())"); await shut(); await wait(300);
    await p.evaluate("__ta165go(homePath('DOCUMENTS'))"); await p.evaluate("__ta165open('Taxes')"); await wait(400); const t1 = await p.evaluate(TERM); await p.evaluate("__ta165open()"); await wait(400); const t2 = await p.evaluate(TERM);
    ok('11. no Terminal open: a new one with that tab alone; one open: a tab more in it, in front, with the keyboard', t1.n == 1 && t1.tabs.length == 1 && /Linux/.test(t1.tabs[0]) && t2.n == 1 && t2.tabs.length == 2 && t2.on == 1 && t2.front && t2.has, {t1, t2});
    await post('term', {refuse: 'Linux cannot reach this folder'}); await p.evaluate("(()=>{const i=__ta165row('Taxes');i[1]();return 1})()"); await wait(1200); const why = await p.evaluate("(()=>{const w=wins.find(w=>w.term),t=w.term.tabs().at(-1).s.t,b=t.buffer.active,o=[];for(let i=0;i<b.length;i++)o.push(b.getLine(i).translateToString(true));return o.join(' ')})()");
    ok('12. refused by rudolfd: its words in the tab', /Linux cannot reach this folder/.test(why), why.slice(0, 200)); await shut(); await wait(300);
    // no Debian: the Command Prompt, in that folder
    await post('term', {installed: false, zero: true}); await p.evaluate('debStatus()'); await p.evaluate("svj(hidK(),true),hidChanged([]),__ta165go(homePath('DOCUMENTS'))"); await p.waitForFunction(() => [...__ta165x().body.querySelectorAll('.xhid')].length > 0, null, {timeout: 9000});
    const noHid = await p.evaluate("!__ta165row('.quiet')"); await p.evaluate("__ta165row('$(reboot)')[1](),1"); await p.waitForFunction(() => wins.some(w => w.term && w.term.tabs().length), null, {timeout: 9000}); await wait(500); const c1 = await p.evaluate(TERM), cwd = await p.evaluate("wins.find(w=>w.term).term.cur().P.cwd.join('/')==[...homePath('DOCUMENTS'),'$(reboot)'].join('/')");
    await p.keyboard.type('DIR'); await p.keyboard.press('Enter'); await wait(300); const dir = await p.evaluate("wins.find(w=>w.term).body.querySelector('.term').innerText"), none = (await post('term')).opened;
    ok('13. no Debian: the Command Prompt in that folder, by its name; its DIR lists it; nothing asked of Linux; a hidden folder, which it cannot open, has no such row', noHid && c1.n == 1 && c1.tabs.length == 1 && /Rudolf/.test(c1.tabs[0]) && /\$\(reboot\)>$/.test(c1.pr) && cwd && /a\.txt/.test(dir) && !none.length, {noHid, c1, cwd, dir: dir.slice(-300), none});
    await p.evaluate("__ta165row()[1](),1"); await wait(900); const c2 = await p.evaluate(TERM); ok('14. ...once more: a tab more in the same window', c2.n == 1 && c2.tabs.length == 2 && c2.on == 1, c2);
    const gone = await p.evaluate("(async()=>{await termAt({p:[...homePath('DOCUMENTS'),'not there']});await new Promise(r=>setTimeout(r,300));return wins.find(w=>w.term).body.querySelector('.msg').textContent})()"); ok('15. a folder that is gone meanwhile: said', /not there any more/.test(gone), gone); await shut();
    await p.evaluate("localStorage.removeItem(hidK())");
    // what came broken from another window is no folder
    const bad = await p.evaluate("(async()=>{const o=[];for(const s of ['@dir:{\"p\":[\"C:\"','@dir:null','@dir:{\"p\":\"x\"}','@dir:{\"d\":5}']){await termAtMsg(s);const w=wins.find(w=>w.term);o.push([w.term.tabs().length,w.body.querySelector('.msg').textContent]);w.close()}return o})()");
    ok('16. a folder cut short on its way from another window (Native) is none: said, never another folder', bad.every(x => x[0] == 1 && /not there any more/.test(x[1])), bad);
    // by the keyboard alone
    await post('term', {installed: true, zero: true}); await p.evaluate('debStatus()'); await p.evaluate("__ta165go(homePath('DOCUMENTS'))"); await p.evaluate("__ta165x().focus(),__ta165x().body.querySelector('.xc').focus()"); await p.keyboard.type('Taxes'); await wait(300); await p.keyboard.press('Shift+F10'); await wait(300);
    const kb = []; for (let i = 0; i < 6; i++) { const h = await p.evaluate("(()=>{const h=document.querySelector('.cmenu .hi');return h&&[h.querySelector('span').textContent,h.getAttribute('role')].join('|')})()"); kb.push(h); if (/^Open in Terminal/.test(h || '')) break; await p.keyboard.press('ArrowDown') }
    await p.keyboard.press('Enter'); await wait(1200); const kt = await post('term'), kf = await p.evaluate(TERM); ok('17. by the keyboard alone: the folder by its letters, Shift+F10, the arrows, Enter; then the Terminal has the keyboard', kb[0] == 'Open|menuitem' && /^Open in Terminal\|menuitem$/.test(kb.at(-1) || '') && kt.opened.length == 1 && /\/Documents\/Taxes$/.test(kt.opened[0]) && kf.has, {kb, kt, kf}); await shut();
    // every language, both sizes, light and dark
    const bad2 = []; if (OUT) fs.mkdirSync(OUT, {recursive: true}); const seen = new Set();
    for (const [n, w, h, dm, l] of [['1366-light', 1366, 768, 'light', 'en'], ['1366-dark-de', 1366, 768, 'dark', 'de'], ['1366-light-ru', 1366, 768, 'light', 'ru'], ['1366-light-es', 1366, 768, 'light', 'es'], ['1366-light-pt', 1366, 768, 'light', 'pt'], ['1366-light-fr', 1366, 768, 'light', 'fr'], ['1366-light-ja', 1366, 768, 'light', 'ja'], ['1366-light-ko', 1366, 768, 'light', 'ko'], ['1366-light-zh', 1366, 768, 'light', 'zh'], ['1920-dark', 1920, 1080, 'dark', 'en'], ['1920-light-ru', 1920, 1080, 'light', 'ru']]) {
      await p.setViewportSize({width: w, height: h}); await p.evaluate(([dm, l]) => { S.dm = dm; S.lang = l; setLang(l); applySet() }, [dm, l]); const at = await p.evaluate('__ta165show()'); await p.mouse.click(at[0], at[1], {button: 'right'}); await wait(350);
      const f = await p.evaluate(() => { const L = [...document.querySelectorAll('.cmenu .cmi')], w = T_('Open in Terminal'), d = L.find(x => x.querySelector('span').textContent == w), m = document.querySelector('.cmenu'), r = m && m.getBoundingClientRect(), s = d && d.querySelector('span'); return {w, d: !!d, fits: !!d && s.scrollWidth <= s.clientWidth + 1 && s.getClientRects().length == 1 && r.right <= innerWidth && r.bottom <= innerHeight} });
      seen.add(f.w); if (!f.d || !f.fits) bad2.push([n, f]); if (OUT) await p.screenshot({path: path.join(OUT, `termat-${n}.png`)}); await p.keyboard.press('Escape'); await wait(60) }
    ok('18. the row in nine languages, at both sizes, light and dark: there, on one line, inside the screen', !bad2.length && seen.size == 9, {bad2, seen: [...seen]});
    // the browser-only page, and Guest
    await new Promise(r => srv2.listen(PORT + 1, '127.0.0.1', r)); const w = await open('http://127.0.0.1:' + (PORT + 1)); await w.waitForFunction(() => typeof userLogin == 'function' && typeof FSLOADED != 'undefined' && FSLOADED && typeof termAt == 'function', null, {timeout: 60000}).catch(() => {}); await wait(500);
    const WEB = async r => { const wt = ms => new Promise(r => setTimeout(r, ms)); try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && (r == 'guest' ? o.style.display = 'none' : o.remove()) }); wins.slice().forEach(w => w.close()); if (r == 'guest') { USER = {n: 'Guest', r: 'guest', id: 'guest', h: ''}; await userLogin(USER, null) } else { ACCTS.length = 0; ACCTS.push({n: 'Ann', h: await pwMake('a1'), r: 'admin', id: 'uAnnA1b2'}); saveUser(); USER = ACCTS[0]; await userLogin(USER, 'a1') }
      await wt(800); const X = explorer(homePath('DOCUMENTS')); await wt(700); const b = X.body.querySelector('.xc'), r2 = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: r2.left + 60, clientY: r2.bottom - 10})); await wt(100); const i = [...document.querySelectorAll('.cmenu .cmi')].find(x => /^Open in Terminal$/.test(x.querySelector('span').textContent)); if (!i) return {row: false}; i.click(); await wt(1200); const t = wins.find(w => w.term); return {row: true, cwd: t && t.term.cur().P && t.term.cur().P.cwd.join('/') == homePath('DOCUMENTS').join('/'), n: t && t.term.tabs().length} };
    const web = await w.evaluate(WEB, 'admin'); ok('19. the browser-only version: the Command Prompt in that folder', web.row && web.cwd && web.n == 1, web);
    await post('term', {zero: true}); const p3 = await open(BASE); await p3.waitForFunction(() => typeof userLogin == 'function' && typeof explorer == 'function', null, {timeout: 60000}); await wait(800); const g = await p3.evaluate(WEB, 'guest'), go = (await post('term')).opened;
    ok('20. Guest, with Debian set up: the Command Prompt; Linux is not asked', g.row && g.cwd && g.n == 1 && !go.length, {g, go});
    ok('21. no page errors', !errs.length, errs);
  } catch (e) { ok('the test ran', 0, e.stack) }
  await b.close(); srv.kill(); srv2.close(); fs.rmSync(D, {recursive: true, force: true});
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
