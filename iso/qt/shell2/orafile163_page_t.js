// 1.6.3 (docs/plan-1.6.3.md Part 22, items 2 and 3): the desktop's side of a website's file chooser in Oracle. rudolf-launch
// leaves the question in the portal's folder ({"from":"oracle","site":...,"kind":"open"}: iso/qt/native/orafile163_t.js checks
// that side with a real Chromium); the desktop answers it with File Explorer (xpick63.js explorerPick), named for the site that
// asks, opening in Pictures for the pictures it wants, and answers through rudolfd: the files chosen as file:// addresses, or
// Cancel. A site's name is drawn as text, never as HTML. A Linux app's question is still named for its app.
// The page is the built desktop (iso/www/index.html) with a stand-in for rudolfd.   node orafile163_page_t.js [CHROME]   (port 8742)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const PORT = +process.env.ORAFILE_PAGE_PORT || 8742;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
const srv = http.createServer((q, s) => { s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(process.argv[2] ? {executablePath: process.argv[2]} : {}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    window.RUDOLFD = {token: 'x', base: '', boot: 'uefi', media: 'disk', live: 0, recovery: 0};
    window.__answers = []; window.__held = []; window.__xss = 0;
    const f0 = window.fetch;
    /* (the portal keeps a request until it is answered: the desktop looks again while its chooser is open) */
    window.fetch = (u, o) => { u = String(u); const J = (x, st) => Promise.resolve(new Response(JSON.stringify(Object.assign({ok: !st}, x)), {status: st || 200, headers: {'content-type': 'application/json'}}));
      const body = o && typeof o.body == 'string' ? o.body : '';
      if (u.includes('/api/portal/poll')) return J({requests: __held.filter(r => !r.answered)});
      if (u.includes('/api/portal/answer')) { if ((o && o.method) != 'POST') return J({error: 'use POST'}, 400); const id = decodeURIComponent(u.split('id=')[1].split('&')[0]); __answers.push([id, JSON.parse(body)]); const h = __held.find(r => r.id == id); if (h) h.answered = 1; return J({}) }
      if (u.includes('/api/')) return J({apps: [], items: [], windows: [], disks: []});
      return f0(u, o) } });
  await p.goto('http://127.0.0.1:' + PORT + '/');
  await p.waitForFunction(() => typeof lxPortal == 'function' && typeof explorerPick == 'function' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  const q = s => p.evaluate(s);
  /* (a signed-in page's own folders, with two picture files in Pictures: File Explorer reads the page's files, not rudolfd's list) */
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>{w.__force=1;w.close()});window.lxSync=async()=>{};USER={n:'ann'};\n    let d=fs['C:'];for(const k of ['USERS','ANN'])d=d[k]=d[k]||{};\n    d.PICTURES={'cat.png':'data:image/png;base64,iVBORw0KGgo=','notes.txt':'hello',Trips:{}};d.DOCUMENTS={};d.DOWNLOADS={};d.MUSIC={};d.VIDEOS={};d.DESKTOP={};fsSave();return 1})()");
  /* the chooser as the page sees it */
  const chooser = () => q("(()=>{const b=document.querySelector('.xpk');if(!b)return null;const w=b.closest('.win'),tb=w.querySelector('.tb .t');\n    return {title:tb.textContent,imgs:tb.querySelectorAll('img').length,addr:w.querySelector('.ad').value,\n      types:[...b.querySelectorAll('.xpk-ty option')].map(o=>o.textContent),\n      rows:[...w.querySelectorAll('[data-k]')].map(x=>x.getAttribute('data-k').split('/').pop())}})()");
  const ask = (id, site, app) => q(`__held.push({id:${JSON.stringify(id)},req:{app:${JSON.stringify(app || '')},from:${JSON.stringify(site ? 'oracle' : '')},site:${JSON.stringify(site || '')},kind:'open',title:'Choose files to upload',multiple:true,directory:false,name:'',file:'',accept:'',patterns:['*.png','*.jpg'],folder:'/home/rudolf/Pictures'}});lxPortalPoll()`);
  await ask('w1-1', 'github.com');
  await p.waitForSelector('.xpk', {timeout: 8000}).catch(() => {}); await wait(600);
  const d = await chooser();
  ok('1. a website\'s question opens File Explorer, named for the site that asks', d && d.title == 'Choose files to upload for github.com', d);
  ok('2. ...in Pictures, showing the pictures (not other files) and folders, with only the pictures\' types',
    d && /PICTURES$/.test(d.addr) && d.rows.includes('cat.png') && !d.rows.includes('notes.txt') && d.rows.includes('Trips') && d.types.join('|') == 'Files|All files', d);
  await q("(()=>{const w=document.querySelector('.xpk').closest('.win');[...w.querySelectorAll('[data-k]')].find(x=>/cat\\.png$/.test(x.getAttribute('data-k'))).click();document.querySelector('.xpk .xpk-ok').click()})()");
  await wait(900);
  let a = await q('__answers.slice()');
  ok('3. the file chosen goes back as the portal\'s answer: its file:// address, for rudolf-launch to check and hand over', a.length == 1 && a[0][0] == 'w1-1' && a[0][1].response == 0 && JSON.stringify(a[0][1].uris) == '["file:///home/rudolf/Pictures/cat.png"]', a);
  await ask('w1-2', '<img src=x onerror=__xss++>evil.test');
  await p.waitForSelector('.xpk', {timeout: 8000}).catch(() => {}); await wait(600);
  const h = await chooser();
  ok('4. a site\'s name is drawn as text, never as HTML', h && h.imgs == 0 && h.title.includes('<img') && (await q('__xss')) == 0, h);
  await q("document.querySelector('.xpk .xpk-c').click()"); await wait(600);
  a = await q('__answers.slice()');
  ok('5. Cancel: answered as cancelled (nothing handed over)', a.length == 2 && a[1][0] == 'w1-2' && a[1][1].response == 1 && !a[1][1].uris, a);
  await ask('w1-3', '', 'org.gnome.TextEditor');
  await p.waitForSelector('.xpk', {timeout: 8000}).catch(() => {}); await wait(600);
  const lx = await chooser();
  ok('6. a Linux app\'s question is still named for its app', lx && lx.title == 'Choose files to upload for TextEditor', lx);
  await q("document.querySelector('.xpk .xpk-c').click()"); await wait(400);
  ok('no page errors', errs.length == 0, errs);
  await b.close(); srv.close();
  const n = R.filter(x => x).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + (e.stack || e)); process.exit(1) });
