// 1.6.4 (the owner, 2026-12-19): Oracle's download notice (oradl64.js), and the taskbar's fill whether or not a window is minimized
// (tbprog61.js). "a notification in the bottom-right of its window that shows when a download is started/in-progress, with the
// progress showing in its own loading bar. Clicking the notification should go to the "downloads" page in Oracle. Clicking the
// "Close" function on the notification closes it." Two real Oracle windows (browser()), downloads through dl27.js's own records
// (dlNative), a stand-in rudolfd.   node oradl64_t.js [CHROME]   (port 8604)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), J = {'content-type': 'application/json'};
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) };
const T = {'.js': 'text/javascript', '.html': 'text/html', '.wasm': 'application/wasm', '.woff2': 'font/woff2'};
const LS = "window.__rudolfLsFlush=()=>Promise.resolve();";
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.on('data', () => {}); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};' + LS + '</script>')) }
  if (u.startsWith('/api/')) {
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200, J); s.end('{"ok":true,"events":[]}') }, 20000);
    if (u == '/api/desktop/session') { s.writeHead(404, J); return s.end('{"ok":false,"error":"no native session"}') }
    if (u == '/api/dl/incoming') { s.writeHead(200, J); return s.end('{"ok":true,"items":[]}') }
    s.writeHead(200, J); return s.end('{"ok":true}') }
  const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(8604, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1280, height: 860}});
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8604/'); await p.waitForFunction(() => typeof ordlTick == 'function' && typeof browser == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x'}];USER=ACCTS[0];themeApply();applySet();
    browser('about:blank');window.O1=wins.filter(w=>w.app=='browser').pop();browser('about:blank');window.O2=wins.filter(w=>w.app=='browser').pop();O1.focus();return O1!==O2})()`);
  await wait(800);
  const card = w => q(`(()=>{const c=${w}.el.querySelector(':scope > .ordl');if(!c||c.hidden||!c.classList.contains('on'))return null;const r=c.getBoundingClientRect(),wr=${w}.el.getBoundingClientRect(),st=${w}.body.querySelector('.stat'),sr=st?st.getBoundingClientRect():null,bar=c.querySelector('.ordlb'),f=c.querySelector('.ordlf');
    return {h:c.querySelector('.ordlh').textContent,s:c.querySelector('.ordls').textContent,now:bar.getAttribute('aria-valuenow'),busy:bar.classList.contains('busy'),fw:f.getBoundingClientRect().width/bar.getBoundingClientRect().width,
      right:Math.round(wr.right-r.right),aboveStat:sr?Math.round(sr.top-r.bottom):null,inside:r.left>=wr.left&&r.right<=wr.right&&r.top>=wr.top&&r.bottom<=wr.bottom,lowerRight:r.left>wr.left+wr.width/2&&r.top>wr.top+wr.height/2,html:c.querySelectorAll('img,script').length,done:c.classList.contains('done'),bad:c.classList.contains('bad')}})()`);
  // 1. a download started in O1 (in front): the card in O1's bottom-right, above its status line, its own bar
  await q("(()=>{window.D1=dlNative('https://example.com/big.iso',{name:'big.iso'});return 1})()"); await wait(1200);
  let c = await card('O1');
  ok('1. a download started: a notice in its Oracle window\'s bottom-right, inside the window, above the status line', c && c.inside && c.lowerRight && c.right >= 8 && c.right <= 16 && c.aboveStat >= 4, c);
  ok('2. ...it names the file and says it is starting, with a moving bar (no size yet)', c && c.h == 'Downloading BIG.ISO' && /Starting/.test(c.s) && c.busy && c.now == null, c);
  ok('3. ...only in the window it started in (not the other Oracle window)', (await card('O2')) == null);
  await q("D1.tot=1000000;D1.sz=400000;D1.sp=100000"); await wait(1200); c = await card('O1');
  ok('4. its size known: its own bar at 40 %, with the bytes, the speed and the time left', c && c.now == '40' && !c.busy && Math.abs(c.fw - .4) < .03 && /391 KB of 977 KB \(40%\)/.test(c.s) && /\/s/.test(c.s) && /left/.test(c.s), c);
  await q("D1.sz=750000"); await wait(1200); c = await card('O1');
  ok('5. ...and follows the download (75 %)', c && c.now == '75' && Math.abs(c.fw - .75) < .03, c);
  // 6. the taskbar: the Oracle window shown has its button's fill too (tbprog61.js, 1.6.4)
  const tb = await q("(()=>{const f=O1.tb&&O1.tb.querySelector(':scope > .tbpf');return f?f.getBoundingClientRect().width/(O1.tb.getBoundingClientRect().width-6):null})()");
  ok('6. the taskbar button of the Oracle window (shown, not minimized) fills with the download (75 %)', tb != null && Math.abs(tb - .75) < .05, tb);
  // 7. clicking it: the downloads page
  await q("O1.el.querySelector('.ordl').click()"); await wait(800);
  let cur = await q("(()=>{const t=O1.body.querySelector('.otabs .act, .otabs [aria-selected=true]');return O1.body.querySelector('.ad').value})()");
  ok('7. clicking the notice opens Oracle\'s downloads page (about:downloads) in that window', /about:downloads/.test(cur), cur);
  const nt = await q("O1.body.querySelectorAll('.otabs > *').length");
  await q("O1.body.querySelector('.ad').value='about:blank';O1.oNewTab('about:blank')"); await wait(500);
  await q("O1.el.querySelector('.ordl').click()"); await wait(800); cur = await q("O1.body.querySelector('.ad').value");
  const nt2 = await q("O1.body.querySelectorAll('.otabs > *').length");
  ok('8. ...again from another tab: back to the downloads tab already open (no second one)', /about:downloads/.test(cur) && nt2 == nt + 1, [cur, nt, nt2]);
  await q("(()=>{const c=O1.el.querySelector('.ordl');c.focus();c.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return 1})()"); await wait(300);
  ok('9. Enter on the notice does the same (keyboard)', /about:downloads/.test(await q("O1.body.querySelector('.ad').value")));
  // 10. Close: gone, and stays gone while that download goes on
  await q("O1.el.querySelector('.ordl .ordlx').click()"); await wait(700);
  ok('10. Close (✕) closes the notice', (await card('O1')) == null);
  ok('...without opening the downloads page again or leaving the download', await q("DLN.pend.includes(D1)&&D1.st=='wait'"));
  await q("D1.sz=900000"); await wait(1300);
  ok('11. ...and it stays closed while the same download goes on', (await card('O1')) == null);
  // 12. a new download in that window: it shows again, for both
  await q("(()=>{O1.focus();window.D2=dlNative('https://example.com/<img src=x onerror=alert(1)>.zip');D2.tot=1000000;D2.sz=100000;return 1})()"); await wait(1300); c = await card('O1');
  ok('12. a new download: the notice shows again, for both (2 files, the bytes of both: 1000000 of 2000000, 50 %)', c && c.h == 'Downloading 2 files' && c.now == '50', c);
  // 13. a name with HTML in it: only text
  await q("D1.st='saved';DLN.pend.splice(DLN.pend.indexOf(D1),1)"); await wait(1200); c = await card('O1');
  ok('13. a file name with HTML in it is shown as text, never as HTML', c && /<IMG SRC=X ONERROR=ALERT\(1\)>|IMG SRC/.test(c.h) && c.html == 0 && !errs.length, c);
  // 14. checking, then done: "Downloaded NAME", then gone
  await q("D2.st='check'"); await wait(1200); c = await card('O1');
  ok('14. while the file is checked: "Checking …", a moving bar', c && /^Checking /.test(c.h) && c.busy, c);
  await q("dlDone(D2,'saved')"); await wait(1200); c = await card('O1');
  ok('15. done: "Downloaded NAME", a full green bar', c && /^Downloaded /.test(c.h) && c.now == '100' && c.done && !c.bad, c);
  await wait(5600);
  ok('16. ...then it goes by itself', (await card('O1')) == null);
  // 17. a download that stops: says why, in red
  await q("(()=>{O1.focus();window.D3=dlNative('https://example.com/c.bin',{name:'c.bin'});return 1})()"); await wait(1200);
  await q("dlDone(D3,'failed','The download was stopped before it finished.')"); await wait(1200); c = await card('O1');
  ok('17. a download that stops: "Download stopped", why, a red bar', c && /^Download stopped/.test(c.h) && /stopped before it finished/.test(c.s) && c.bad, c);
  // 18. a download arriving with no request seen (a real tab's own): Oracle's last used window
  await q("O2.focus()"); await wait(300); await q("(()=>{window.D4={n:'TAB.PDF',u:'',t:Date.now(),sz:10,tot:100,st:'wait',why:'',nat:1};DLS.push(D4);DLN.pend.push(D4);return 1})()"); await wait(1300);
  ok('18. a download with no request seen (a real tab\'s own): in Oracle\'s last used window', (await card('O2')) != null && /TAB\.PDF/.test((await card('O2')).h), await card('O2'));
  // 19. reduced motion: no moving parts
  await q("(()=>{D4.tot=0;document.documentElement.classList.add('rmotion');return 1})()"); await wait(1200);
  const an = await q("getComputedStyle(O2.el.querySelector('.ordl .ordlf')).animationName");
  ok('19. Reduce motion: the moving bar stands still', an == 'none', an);
  // 20. its window closed: its notice goes with it
  await q("O2.close()"); await wait(1500);
  ok('20. its window closed: no notice left behind', await q("[...ORDL.cards.keys()].every(w=>w!==O2)&&!document.querySelector('.ordl:not(.win .ordl)')"));
  ok('21. no page errors', errs.length == 0, errs);
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) });
