// 1.6.3 (docs/plan-1.6.3.md Part 7, steps 3 to 6): the Chromium window opened from Oracle, where extensions run, on the page
// (desktop/extwin63.js), Chromium desktop, rudolfd stood in: Oracle's ☰ has Open in a Chromium window (incognito from a private
// window, none for Guest) and Chrome Web Store extensions…, whose reminder offers the window and Learn more (about:safety#extensions-desktop); an
// extension's page on the Chrome Web Store in an Oracle tab says the same; Settings › Oracle › Extensions lists the vetted ones
// (Get, or Manage when installed), opens the window, and asks an administrator for the switch.
// node extwin63_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const M = {posts: [], bodies: [], any: false};
const VET = [['nngceckbapebfimnlniiiahkandclblb', 'Bitwarden'], ['aeblfdkhhhdcdjpifhhbdiojplfjncoa', '1Password'], ['oboonakemofpalcgghocfoadofidjkkk', 'KeePassXC-Browser'], ['ghmbeldphafepmbegfdlkpapadhbakde', 'Proton Pass'], ['ddkjiahejlhfcafbddmgiahcphecmpfh', 'uBlock Origin Lite'], ['pkehgijcmpdhfbdbbnkijodmdjhbjlgp', 'Privacy Badger'], ['eimadpbcbfnmbkopoojfekhnkhdbieeh', 'Dark Reader']];
const api = (a, q, method, body) => {
  if (method == 'POST') { M.posts.push(a + (q ? '?' + q : '')); M.bodies.push(body) }
  if (a == 'oracle/ext') { if (method == 'POST') M.any = /any=1/.test(q); return {ok: true, guest: false, any: M.any, running: false, keepassxc: false, encrypted: true, vetted: VET.map(([id, name], i) => ({id, name, kind: 'Kind ' + i, mb: '30', what: 'What it does.', installed: i == 1}))} }
  if (a == 'events') return {ok: true, events: ''};
  if (a == 'info') return {ok: true, backlight: false, live: 0, boot: 'uefi', kernel: 'test'};
  return {ok: true};
};
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); let body = '';
  q.on('data', d => body += d); q.on('end', async () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"chromium"};</script>')) }
    if (u == '/api/events/wait') await new Promise(r => setTimeout(r, 800));
    if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(api(u.slice(5) == 'events/wait' ? 'events' : u.slice(5), qs, q.method, body))) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(8663, '127.0.0.1');
const prep = "(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.__net=false;window.__n=[];const o=notify;notify=function(t,m,op){__n.push([t,m]);return o.apply(this,arguments)};return 1})()";
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  const p = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack.slice(0, 300)));
  await p.goto('http://127.0.0.1:8663/'); await p.waitForFunction(() => typeof extwinOpen == 'function' && typeof browser == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s); await q(prep);
  const acct = encodeURIComponent(await q('USER.id'));
  const menu = async () => { await p.click('.win.act .body .mn'); await p.waitForTimeout(200); return q("[...document.querySelectorAll('.win.act .odd div')].map(d=>d.textContent)") };
  const pick = async t => { await q(`[...document.querySelectorAll('.win.act .odd div')].find(d=>d.textContent==${JSON.stringify(t)}).click()`); await p.waitForTimeout(500) };
  await q("browser('https://example.com/')"); await p.waitForTimeout(700);
  let items = await menu();
  ok('1. Oracle\'s ☰: Open in a Chromium window and Chrome Web Store extensions…', items.includes('Open in a Chromium window') && items.includes('Chrome Web Store extensions…') && !items.includes('Open in Chromium'), items);
  M.posts = []; await pick('Open in a Chromium window');
  ok('2. ...the tab\'s address in the account\'s Chromium window (rudolfd oracle/extwin, not incognito)', M.posts.includes(`oracle/extwin?acct=${acct}&url=https%3A%2F%2Fexample.com%2F`), M.posts);
  await q("wins.slice().forEach(w=>w.close());browser('https://example.com/',{priv:1})"); await p.waitForTimeout(700);
  items = await menu(); M.posts = [];
  ok('3. a private window: Open in a Chromium window (incognito)', items.includes('Open in a Chromium window (incognito)'), items);
  await pick('Open in a Chromium window (incognito)');
  ok('...Chromium\'s incognito window (&private=1)', M.posts.some(x => x.startsWith('oracle/extwin?') && x.endsWith('&private=1')), M.posts);
  // the reminder
  await q("wins.slice().forEach(w=>w.close());browser('https://example.com/')"); await p.waitForTimeout(700);
  await menu(); await pick('Chrome Web Store extensions…');
  const dlg = await q("(()=>{const d=document.querySelector('.rmodal .ustdlg');return d&&{t:d.querySelector('.exwmsg').textContent,b:[...d.querySelectorAll('button')].map(b=>b.textContent)}})()");
  ok('4. ☰ › Chrome Web Store extensions…: the reminder, with Open in a Chromium window, Learn more and Close', dlg && /only run in a Chromium window opened from Oracle/.test(dlg.t) && JSON.stringify(dlg.b) == JSON.stringify(['Open in a Chromium window', 'Learn more', 'Close']), dlg);
  await q("window.__br=[];const ob=browser;browser=function(u,o){__br.push(u);return ob.apply(this,arguments)}");
  await q("[...document.querySelectorAll('.rmodal .ustdlg button')].find(b=>b.textContent=='Learn more').click()"); await p.waitForTimeout(500);
  ok('...Learn more opens about:safety#extensions-desktop in Oracle', (await q('__br')).includes('about:safety#extensions-desktop'), await q('__br'));
  await q("window.dispatchEvent(new MessageEvent('message',{data:{rudolfShell:'tabev',tid:'x',ev:'nav',url:'https://chromewebstore.google.com/detail/some-ext/abcdefghijklmnopabcdefghijklmnop'}}))"); await p.waitForTimeout(200);
  ok('5. an extension\'s page on the Chrome Web Store in an Oracle tab: the reminder, once', (await q("__n.filter(n=>n[0]=='Extensions'&&/only run in a Chromium window/.test(n[1])).length")) == 1, await q('__n'));
  // Settings › Oracle › Extensions
  await q("wins.slice().forEach(w=>w.close());settings('web')"); await p.waitForTimeout(1500);
  const st = await q("(()=>{const b=document.querySelector('.exwbox');return b&&{h:b.querySelector('h4').textContent,rows:[...b.querySelectorAll('.exwr')].map(r=>r.querySelector('label').textContent+'|'+r.querySelector('button').textContent),any:!!b.querySelector('.exwany'),open:!!b.querySelector('.exwo')}})()");
  ok('6. Settings › Oracle › Extensions: the seven, Get (or Manage when in the window), the switch, Open a Chromium window', st && st.h == 'Extensions' && st.rows.length == 7 && st.rows[0] == 'Bitwarden|Get' && st.rows[1] == '1Password|Manage' && st.any && st.open, st);
  M.posts = []; await q("document.querySelector('.exwbox .exwg[data-i=\"0\"]').click()"); await q("document.querySelector('.exwbox .exwg[data-i=\"1\"]').click()"); await p.waitForTimeout(500);
  ok('...Get: its Web Store page in the window; Manage: Chromium\'s page of it there', M.posts.includes(`oracle/extwin?acct=${acct}&url=https%3A%2F%2Fchromewebstore.google.com%2Fdetail%2Fnngceckbapebfimnlniiiahkandclblb`) && M.posts.includes(`oracle/extwin?acct=${acct}&url=chrome%3A%2F%2Fextensions%2F%3Fid%3Daeblfdkhhhdcdjpifhhbdiojplfjncoa`), M.posts);
  await q("window.elevate=async()=>({n:'Ann',p:'pw'})"); M.posts = []; M.bodies = [];
  await q("const c=document.querySelector('.exwbox .exwany');c.checked=true;c.dispatchEvent(new Event('change'))"); await p.waitForTimeout(800);
  ok('7. the switch: asked of an administrator, sent with the name and password', M.posts.includes(`oracle/ext?acct=${acct}&any=1`) && M.bodies.some(x => /"n":"Ann"/.test(x || '') && /"p":"pw"/.test(x || '')) && await q("!!document.querySelector('.exwbox .exwany')&&document.querySelector('.exwbox .exwany').checked"), M.posts);
  // Guest
  await q("wins.slice().forEach(w=>w.close());USER.r='guest';browser('https://example.com/')"); await p.waitForTimeout(700);
  items = await menu(); M.posts = []; await q("extwinOpen('https://example.com/')"); await p.waitForTimeout(300);
  ok('8. Guest: no Open in a Chromium window, and nothing asked of rudolfd', !items.some(x => /Chromium window/.test(x)) && items.includes('Chrome Web Store extensions…') && !M.posts.some(x => /^oracle\/extwin/.test(x)), [items, M.posts]);
  ok('no page error', !errs.length, errs);
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
