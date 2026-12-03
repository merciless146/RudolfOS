// 1.6.3 (docs/plan-1.6.3.md Part 22, item 3): the desktop's side of a website's file chooser in Oracle. rudolf-launch leaves the
// question in the portal's folder ({"from":"oracle","site":...,"kind":"open"}: iso/qt/native/orafile163_t.js checks that side with a
// real Chromium); the desktop page draws its own dialog for it, naming the site, not a Linux app (lxPortal), and answers through
// rudolfd: the files chosen as file:// addresses, or Cancel. A site's name is drawn as text, never as HTML.
// The page is the built desktop (iso/www/index.html) with a stand-in for rudolfd.   node orafile163_page_t.js [CHROME]   (port 8742)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) };
const srv = http.createServer((q, s) => { s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }).listen(+process.env.ORAFILE_PAGE_PORT || 8742, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    window.RUDOLFD = {token: 'x', base: '', boot: 'uefi', media: 'disk', live: 0, recovery: 0};
    window.__answers = []; window.__portal = []; window.__xss = 0;
    const f0 = window.fetch;
    window.fetch = (u, o) => { u = String(u); const J = x => Promise.resolve(new Response(JSON.stringify(Object.assign({ok: true}, x)), {headers: {'content-type': 'application/json'}}));
      const body = o && typeof o.body == 'string' ? o.body : '';
      if (u.includes('/api/portal/poll')) return J({requests: __portal.splice(0)});
      if (u.includes('/api/portal/answer')) { __answers.push([decodeURIComponent(u.split('id=')[1].split('&')[0]), JSON.parse(body)]); return J({}) }
      if (u.includes('/api/fs/list')) { const pa = decodeURIComponent(u.split('path=')[1] || '');
        return J({items: pa == '/home/rudolf/Pictures' ? [{name: 'cat.png', dir: false}, {name: 'notes.txt', dir: false}, {name: 'Trips', dir: true}] : []}) }
      if (u.includes('/api/')) return J({apps: [], items: [], windows: []});
      return f0(u, o) } });
  await p.goto('http://127.0.0.1:' + (+process.env.ORAFILE_PAGE_PORT || 8742) + '/'); await p.waitForFunction(() => typeof lxPortal == 'function' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>{w.__force=1;w.close()});window.lxSync=async()=>{}})()");
  const ask = (id, site) => q(`__portal.push({id:${JSON.stringify(id)},req:{app:'',from:'oracle',site:${JSON.stringify(site)},kind:'open',title:'Choose files to upload',multiple:true,directory:false,name:'',file:'',accept:'',patterns:['*.png','*.jpg'],folder:'/home/rudolf/Pictures'}});lxPortalPoll()`);
  await ask('w1-1', 'github.com');
  await p.waitForSelector('.lxfd', {timeout: 8000}).catch(() => {}); await wait(600);
  const d = await q("(()=>{const o=document.querySelector('.lxfd');return o?{h:o.querySelector('h3').textContent,crumb:(o.querySelector('.lxcr')||{}).textContent,items:[...o.querySelectorAll('.lxit')].map(x=>x.textContent)}:null})()");
  ok('1. a website\'s question: the desktop\'s own dialog, named for the site that asks', d && d.h == 'Choose files to upload — github.com', d);
  ok('2. ...opens in Pictures, showing the pictures (not other files) and folders', d && /Pictures/.test(d.crumb) && d.items.some(x => /cat\.png/.test(x)) && !d.items.some(x => /notes\.txt/.test(x)) && d.items.some(x => /Trips/.test(x)), d);
  await q("(()=>{const it=[...document.querySelectorAll('.lxfd .lxit')].find(x=>/cat\\.png/.test(x.textContent));it.click();document.querySelector('.lxfd .ok').click()})()");
  await wait(600);
  let a = await q('__answers.slice()');
  ok('3. the file chosen goes back as the portal\'s answer: its file:// address, for rudolf-launch to check and hand over', a.length == 1 && a[0][0] == 'w1-1' && a[0][1].response == 0 && JSON.stringify(a[0][1].uris) == '["file:///home/rudolf/Pictures/cat.png"]', a);
  await ask('w1-2', '<img src=x onerror=__xss++>evil.test');
  await p.waitForSelector('.lxfd', {timeout: 8000}).catch(() => {}); await wait(600);
  const h = await q("(()=>{const o=document.querySelector('.lxfd');return o?{h:o.querySelector('h3').textContent,imgs:o.querySelectorAll('h3 img').length}:null})()");
  ok('4. a site\'s name is drawn as text, never as HTML', h && h.imgs == 0 && h.h.includes('<img') && (await q('__xss')) == 0, h);
  await q("document.querySelector('.lxfd .c').click()"); await wait(500);
  a = await q('__answers.slice()');
  ok('5. Cancel: answered as cancelled (nothing handed over)', a.length == 2 && a[1][0] == 'w1-2' && a[1][1].response == 1 && !a[1][1].uris, a);
  ok('6. a Linux app\'s question is still named for its app', (await q("(()=>{const a={app:'org.gnome.TextEditor'};return lxAppName(a.app)})()")) == 'TextEditor');
  ok('no page errors', errs.length == 0, errs);
  await b.close(); srv.close();
  const n = R.filter(x => x).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + (e.stack || e)); process.exit(1) });
