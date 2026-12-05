// 1.6.3 (docs/plan-1.6.3.md Part 35): View page source in Oracle. Ctrl+U, the page's right-click menu and Oracle's ☰ menu
// open a tab beside the page, "view-source: ADDRESS": the HTML as it was sent, numbered, coloured, wrapped behind a switch,
// Find, links in a new tab (http, https and relative only), 10 MB cut. The text is fetched through the tab's own session
// (the shell's op "source": a Tor window's through its own tab); Oracle's own pages have theirs already; a page that cannot
// be fetched again (a POST's result) says so, and the form is never sent again. rudolf-webkit stands in for the shell.
// node viewsource163_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 400) : '')) };
const PAGE = `<!doctype html><html><head><title>The stand-in page</title><!-- a note for the source -->
<script>window.__ran=(window.__ran||0)+1</script></head><body><h1 id='h'>Hello</h1>
<p>One needle here, another needle there.</p><a id='rel' href='/next'>next</a> <a id='js' href="javascript:alert(1)">no</a>
<a id='abs' href='https://example.com/x'>abs</a><img src='/pic.png' alt=''></body></html>`;
const BIG = '<!doctype html><body><p>' + 'x'.repeat(12 * 1024 * 1024) + '</p></body>';
const M = {gets: []};
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0];
  q.on('data', () => {}); q.on('end', () => {
    M.gets.push(u + ' ' + q.method);
    if (u == '/page') { s.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); return s.end(PAGE) }
    if (u == '/next') { s.writeHead(200, {'content-type': 'text/html'}); return s.end('<title>next</title><p>the next page') }
    if (u == '/post') { if (q.method != 'POST') { s.writeHead(405, {'content-type': 'text/html'}); return s.end('<title>405</title>') } s.writeHead(200, {'content-type': 'text/html'}); return s.end('<title>posted</title>') }
    if (u == '/big') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(BIG) }
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"webkit"};window.__out=[];window.webkit={messageHandlers:{rudolfShell:{postMessage:m=>window.__out.push(m)}}};</script>')) }
    if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true,"events":""}') }
    if (u == '/pic.png') { s.writeHead(404); return s.end() }
    s.writeHead(404); s.end();
  }) }).listen(8190, '127.0.0.1');
const prep = "(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.__net=false;return 1})()";
const VSF = `(()=>{const f=[...document.querySelectorAll('.win.act iframe')].find(x=>x.getAttribute('srcdoc')&&/view-source/.test(x.getAttribute('srcdoc')||''));return f?1:0})()`;
const vsFrame = async pg => { for (const f of pg.frames()) { if (f === pg.mainFrame()) continue; try { if (await f.evaluate(() => !!document.getElementById('vst'))) return f } catch (e) {} } return null };
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  const p = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.stack).slice(0, 300)));
  await p.goto('http://127.0.0.1:8190/'); await p.waitForFunction(() => typeof browser == 'function' && typeof rtOn == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s); await q(prep);
  await q("__rwkIn({rudolfShell:'hello',version:'webkit-1.6.3',caps:['tabs','dark']})"); await p.waitForTimeout(200);
  ok('0. the shell says hello: Oracle has real tabs', await q("rtOn()"), await q('__out.slice(-3)'));
  // a real tab to the stand-in page
  await q("browser('http://127.0.0.1:8190/page')"); await p.waitForTimeout(500);
  const tid = await q("[...RT.keys()].pop()");
  ok('1. Oracle opened the page as a real tab', !!tid && (await q("(()=>{const W=wins.find(w=>w.app=='browser');return W.body.querySelector('.ad').value=='http://127.0.0.1:8190/page'})()")), await q('__out.slice(-4)'));
  // Ctrl+U from the tab's page (the shell passes the shortcut), answered with the page's HTML as sent
  await q("__out.length=0");
  await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(tid)},ev:'keys',k:'cu'})`); await p.waitForTimeout(500);
  const ask = await q("__out.filter(m=>m.rudolfShell=='tab'&&m.op=='source').pop()");
  ok('2. Ctrl+U: the tab\'s own session is asked for the page\'s source (op source, its tid)', ask && ask.tid == tid && ask.id > 0, await q('__out.slice(-4)'));
  const tabnow = await q("(()=>{const W=wins.find(w=>w.app=='browser');return{t:W.el.querySelector('.t').textContent,ad:W.body.querySelector('.ad').value,n:W.body.querySelectorAll('.otab').length}})()");
  ok('3. a tab beside it, "view-source: ADDRESS", in the address bar', /^view-source: http:\/\/127\.0\.0\.1:8190\/page/.test(tabnow.t) && /^view-source:http:\/\/127\.0\.0\.1:8190\/page$/.test(tabnow.ad), tabnow);
  ok('...and its page is Oracle\'s own, waiting for the text', await q(VSF));
  await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(tid)},ev:'source',id:${ask && ask.id},ok:true,text:${JSON.stringify(PAGE)},cut:false})`); await p.waitForTimeout(500);
  const vf = await vsFrame(p);
  const rows = vf ? await vf.evaluate(() => ({n: document.querySelectorAll('.vl').length, num: document.querySelector('.vl .n') && document.querySelector('.vl .n').textContent, tags: document.querySelectorAll('.vl .t').length, an: document.querySelectorAll('.vl .an').length, cm: document.querySelectorAll('.vl .cm').length, links: [...document.querySelectorAll('.vl a.u')].map(a => a.textContent), title: document.title, h1: document.querySelectorAll('#vsb h1').length, script: document.querySelectorAll('#vsb script').length, txt: document.querySelector('#vsb').textContent})) : null;
  ok('4. the source is drawn: numbered lines, tags, attributes and the comment coloured', rows && rows.n >= 3 && rows.num == '1' && rows.tags > 3 && rows.an > 0 && rows.cm == 1, rows);
  ok('5. it is text only: the page\'s own <h1> and <script> are not elements here', rows && rows.h1 == 0 && rows.script == 0 && /<script>/.test(rows.txt) && /view-source: /.test(rows.title), rows);
  ok('6. the links: the relative ones and the https one are links, javascript: never is', rows && rows.links.length == 3 && rows.links.includes('https://example.com/x') && !rows.links.some(x => /javascript/i.test(x)), rows && rows.links);
  // a link in the source opens a new tab
  await q("__out.length=0");
  const before = await q("(()=>{const W=wins.find(w=>w.app=='browser');return W.body.querySelectorAll('.otab').length})()");
  if (vf) await vf.evaluate(() => { const a = [...document.querySelectorAll('.vl a.u')].find(x => /example\.com/.test(x.textContent)); if (a) a.click() }); await p.waitForTimeout(400);
  const after = await q("(()=>{const W=wins.find(w=>w.app=='browser');return{tabs:[...W.body.querySelectorAll('.otab')].map(x=>x.title),opens:__out.filter(m=>m.op=='open').map(m=>m.url)}})()");
  ok('7. a link in the source opens in a new tab (https://example.com/x raised)', after.opens.some(u => /example\.com\/x/.test(u)) && after.tabs.length == before + 1, after);
  // wrap, find
  if (vf) await vf.evaluate(() => { const c = document.getElementById('vsw'); c.checked = true; c.dispatchEvent(new Event('change')) });
  ok('8. Wrap long lines: the page switches it on', !!vf && await vf.evaluate(() => document.body.classList.contains('wrap')));
  if (vf) await vf.evaluate(() => { const i = document.getElementById('vsq'); i.value = 'needle'; i.dispatchEvent(new Event('input')) }); await p.waitForTimeout(150);
  ok('9. Find: "1 of 2"', !!vf && /^1 of 2$/.test(await vf.evaluate(() => document.getElementById('vsn').textContent)), vf ? await vf.evaluate(() => document.getElementById('vsn').textContent) : null);
  if (vf) await vf.evaluate(() => document.getElementById('vsq').dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}))); await p.waitForTimeout(150);
  ok('...Enter goes to the next one: "2 of 2", its line marked', !!vf && /^2 of 2$/.test(await vf.evaluate(() => document.getElementById('vsn').textContent)) && await vf.evaluate(() => !!document.querySelector('.vl.hit')), vf ? await vf.evaluate(() => document.getElementById('vsn').textContent) : null);
  // a page reached by a form's POST: the server refuses a GET, and Oracle says so (no second POST, nothing sent)
  await q("wins.slice().forEach(w=>w.close());__out.length=0;browser('http://127.0.0.1:8190/post')"); await p.waitForTimeout(400);
  const tid2 = await q("[...RT.keys()].pop()"); await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(tid2)},ev:'keys',k:'cu'})`); await p.waitForTimeout(300);
  const ask2 = await q("__out.filter(m=>m.rudolfShell=='tab'&&m.op=='source').pop()");
  await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(tid2)},ev:'source',id:${ask2 && ask2.id},ok:false,status:405})`); await p.waitForTimeout(400);
  const vf2 = await vsFrame(p);
  const postNote = vf2 ? await vf2.evaluate(() => document.getElementById('vsnote') && document.getElementById('vsnote').textContent) : '';
  ok('10. a POST result: "cannot be fetched again", and the form is not posted again', /cannot be fetched again/.test(postNote || '') && !M.gets.some(x => x == '/post POST'), postNote);
  // 12 MB: cut at 10 MB, and the page says so
  await q("wins.slice().forEach(w=>w.close());__out.length=0;browser('http://127.0.0.1:8190/big')"); await p.waitForTimeout(400);
  const tid3 = await q("[...RT.keys()].pop()"); await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(tid3)},ev:'keys',k:'cu'})`); await p.waitForTimeout(300);
  const ask3 = await q("__out.filter(m=>m.rudolfShell=='tab'&&m.op=='source').pop()");
  await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(tid3)},ev:'source',id:${ask3 && ask3.id},ok:true,text:${JSON.stringify(BIG)},cut:true})`); await p.waitForTimeout(900);
  const vf3 = await vsFrame(p);
  const big = vf3 ? await vf3.evaluate(() => ({note: (document.getElementById('vsnote') || {}).textContent || '', n: (document.querySelector('.vl .c') || {}).textContent ? document.querySelectorAll('.vl .c')[0].textContent.length : 0})) : {};
  ok('11. more than 10 MB: the source is cut, and the page says so', /10 MB/.test(big.note || '') && await q("(()=>{const W=wins.find(w=>w.app=='browser');return 1})()"), big);
  const stored = await q("(()=>{if(typeof VS_STATE=='undefined')return -1;for(const [k,s] of VS_STATE) if(/big/.test(k)) return s.text.length;return -1})()");
  ok('...the text kept is 10 MB, not the whole 12 MB', stored == 10 * 1024 * 1024, stored);
  // the page's right-click menu
  await q("wins.slice().forEach(w=>w.close());__out.length=0;browser('http://127.0.0.1:8190/page')"); await p.waitForTimeout(400);
  const tid4 = await q("[...RT.keys()].pop()");
  await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(tid4)},ev:'ctx',x:120,y:90})`); await p.waitForTimeout(300);
  const items = await q("[...document.querySelectorAll('.ctx *')].map(d=>d.textContent).filter(Boolean)");
  ok('12. the page\'s right-click menu has View page source', items.some(x => /View page source/.test(x)), items);
  // ☰ › View source and the right-click item both open the source tab
  await q("document.querySelectorAll('.ctx,.odd').forEach(e=>e.remove());wins.slice().forEach(w=>w.close());__out.length=0;browser('http://127.0.0.1:8190/page')"); await p.waitForTimeout(400);
  await p.click('.win.act .body .mn'); await p.waitForTimeout(200);
  await q("[...document.querySelectorAll('.win.act .odd div')].find(d=>d.textContent=='View source').click()"); await p.waitForTimeout(400);
  ok('13. ☰ › View source asks the tab\'s session too', (await q("__out.filter(m=>m.rudolfShell=='tab'&&m.op=='source').length")) == 1, await q('__out.slice(-3)'));
  // a Tor window's source goes through its own tab (its proxy: nothing leaves outside Tor)
  await q("wins.slice().forEach(w=>w.close());__out.length=0;browser('http://127.0.0.1:8190/page',{tor:1})"); await p.waitForTimeout(600);
  const ttid = await q("[...RT.keys()].pop()");
  await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(ttid)},ev:'keys',k:'cu'})`); await p.waitForTimeout(400);
  const tsrc = await q("(()=>{const W=wins.find(w=>w.app=='browser');return{tor:!!W.tor,asks:__out.filter(m=>m.rudolfShell=='tab'&&m.op=='source').map(m=>m.tid),tid:" + JSON.stringify(ttid) + "}})()");
  ok('14. a Tor window: the source is asked of its own tab (through Tor)', tsrc.tor && tsrc.asks.length == 1 && tsrc.asks[0] == tsrc.tid, tsrc);
  // no shell: the page is fetched again with the desktop's own session, and shown
  const p2 = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage(); p2.on('pageerror', e => errs.push(String(e.stack).slice(0, 300)));
  await p2.goto('http://127.0.0.1:8190/'); await p2.waitForFunction(() => typeof browser == 'function', null, {timeout: 30000}); await p2.evaluate(prep);
  M.gets = []; await p2.evaluate("browser('http://127.0.0.1:8190/page')"); await p2.waitForTimeout(600);
  await p2.evaluate("(()=>{const W=wins.find(w=>w.app=='browser');const e=new KeyboardEvent('keydown',{key:'u',code:'KeyU',ctrlKey:true,bubbles:true});W.el.dispatchEvent(e)})()"); await p2.waitForTimeout(900);
  const nf = await vsFrame(p2);
  const noshell = nf ? await nf.evaluate(() => ({n: document.querySelectorAll('.vl').length, msg: (document.getElementById('vsnote') || {}).textContent || '', txt: (document.querySelector('#vsb') || {}).textContent || ''})) : {};
  ok('15. no shell: the page is asked again with the desktop\'s session (a GET of /page) and shown', noshell.n >= 3 && /needle/.test(noshell.txt || '') && !/cannot be fetched/.test(noshell.msg || ''), {noshell, gets: M.gets.filter(x => /^\/page/.test(x))});
  ok('16. no page error was raised (the page\'s own scripts never ran as HTML)', errs.length == 0, errs);
  console.log('\\n' + R.filter(Boolean).length + '/' + R.length);
  await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
