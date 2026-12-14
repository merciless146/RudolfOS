// 1.6.4 (the owner's report of 2026-12-14, track P): "The option to 'unpin from taskbar' does not have a companion function for 'pin to
// taskbar' on desktop icons". An app's desktop icon (and its shortcut in File Explorer's Desktop folder) now has Pin to taskbar or
// Unpin from taskbar after Remove from desktop, by the same pinSet and pinned list as its Properties' button (appprops56.js), the Start
// menu and a window's taskbar button. The steps (pin164_steps.js, also run on Lite by iso/qt/webkit/pin164_ci.py): Settings unpinned
// from its button, then pinned again from its desktop icon, Properties, the Start menu, its window's button and File Explorer; the menu
// and Properties agree each time; the order kept; two accounts each with their own list.   node pin164_t.js [CHROME] [SHOT-DIR]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), {STEPS} = require('./pin164_steps.js');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(d).slice(0, 700) : '')) };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  if (u.startsWith('/a/')) { const f = path.join(WWW, path.normalize(u)); if (f.startsWith(WWW) && fs.existsSync(f)) { s.writeHead(200, {'content-type': u.endsWith('.js') ? 'text/javascript' : u.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'}); return s.end(fs.readFileSync(f)) } }
  s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }).listen(8664, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  try {
    await p.goto('http://127.0.0.1:8664/'); await p.waitForFunction(() => typeof deskApply == 'function' && typeof appProps == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db, null, {timeout: 30000});
    const q = s => p.evaluate(s);
    await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
      ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'});ACCTS.push({n:'bea',h:await pwMake('b1'),r:'user'});saveUser();return 1})()`);
    await q(STEPS);
    const r = await q("__pin164('ann','a1','bea','b1')");
    for (const [n, c, d] of r.checks) ok(n, c, d);
    // the desktop icon's menu as Chromium draws it (the baseline Native's same_t.sh step compares with)
    if (process.argv[3]) { fs.mkdirSync(process.argv[3], {recursive: true}); await q("(()=>{const d=deskIconFor('settings');const r=d.getBoundingClientRect();d.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+10,clientY:r.top+10}))})()");
      await wait(300); await p.screenshot({path: path.join(process.argv[3], 'pin164-desk-menu.png')}) }
  } catch (e) { ok('the steps ran', 0, e.stack) }
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
