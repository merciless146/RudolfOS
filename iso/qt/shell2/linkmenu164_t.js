// 1.6.4 (docs/plan-1.6.4.md Part 25): Oracle's right-click menu on a link. The page says what was clicked (the shell's
// PAGE_JS: the link resolved, http/https/mailto/tel/ftp only, its text, an image's address, whether a selection exists);
// Oracle's menu is Chrome's: Open link in new tab / window / private window / a Tor window | Copy link address, Copy link
// text | View page source, with an image's and a selection's items; no Inspect. The address is checked again here; private
// and Tor windows open the link without a referrer and with nothing of the window it came from; in a Tor window "Open in
// new window" asks first. rudolf-webkit stands in for the shell (a real tab's messages arrive through __rwkIn).
// Part 2: Oracle's own page (about:bookmarks) right-clicked for real, through frames63/oracle-ctx.js.
// node linkmenu164_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const LINK = 'https://example.com/a?b=1', IMG = 'https://example.com/pic.png';
const M = {api: []};
const srv = http.createServer((q, s) => { const u = q.url; q.on('data', () => {}); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html; charset=utf-8'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"webkit"};window.__out=[];window.webkit={messageHandlers:{rudolfShell:{postMessage:m=>window.__out.push(m)}}};</script>')) }
  if (u.startsWith('/api/')) { M.api.push(u); s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true,"events":""}') }
  s.writeHead(404); s.end();
}) }).listen(8620, '127.0.0.1');
const prep = "(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.__net=false;window.__clip=[];try{Object.defineProperty(navigator,'clipboard',{value:{writeText:t=>{window.__clip.push(String(t));return Promise.resolve()}},configurable:true})}catch(e){}return 1})()";
const mq = pg => pg.evaluate(() => { const m = document.querySelector('.ctx'); return m ? {title: (m.querySelector('.cmh') || {}).textContent || '', rows: [...m.children].filter(e => !e.classList.contains('cmh')).map(e => e.tagName == 'HR' ? '-' : (e.querySelector('span') || {}).textContent)} : null });
const hit = (pg, l) => pg.evaluate(l => { const e = [...document.querySelectorAll('.ctx .cmi')].find(x => x.querySelector('span').textContent == l); if (!e) return 0; e.click(); return 1 }, l);
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  const p = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.stack).slice(0, 300)));
  await p.goto('http://127.0.0.1:8620/'); await p.waitForFunction(() => typeof browser == 'function' && typeof rtOn == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s); await q(prep);
  await q("__rwkIn({rudolfShell:'hello',version:'webkit-1.6.4',caps:['tabs','dark']})"); await p.waitForTimeout(200);
  ok('0. the shell says hello: Oracle has real tabs', await q("rtOn()"), await q('__out.slice(-2)'));
  await q(`browser('http://127.0.0.1:8620/page')`); await p.waitForTimeout(500);
  const tid = await q("[...RT.keys()].pop()");
  const ctx = async (o, page) => { await (page || p).evaluate(([tid, o]) => __rwkIn({rudolfShell: 'tabev', tid: tid, ev: 'ctx', x: o.x || 120, y: o.y || 90, lk: o.lk, lt: o.lt, im: o.im, sel: o.sel}), [tid, o]); await p.waitForTimeout(250) };
  // ---- the link's menu, Chrome's order
  await ctx({lk: LINK, lt: 'the link'});
  let m = await mq(p);
  const WANT = ['Open link in new tab', 'Open link in new window', 'Open link in new private window', 'Open link in a Tor window', '-', 'Copy link address', 'Copy link text', '-', 'View page source'];
  ok('1. on a link: Chrome\'s order (new tab, new window, new private window, a Tor window; copy address, copy text; View page source)', m && JSON.stringify(m.rows) == JSON.stringify(WANT), m);
  ok('...titled with the site, and no Inspect (Part 10, item 2 builds it)', m && m.title == 'example.com' && !m.rows.some(x => /Inspect/.test(x || '')), m && m.title);
  await q("document.querySelectorAll('.ctx').forEach(c=>c.remove())");
  // ---- copy
  await ctx({lk: LINK, lt: 'the link'}); await hit(p, 'Copy link address'); await p.waitForTimeout(120);
  ok('2. Copy link address copies the link', JSON.stringify(await q('__clip.slice(-1)')) == JSON.stringify([LINK]), await q('__clip'));
  await ctx({lk: LINK, lt: 'the link'}); await hit(p, 'Copy link text'); await p.waitForTimeout(120);
  ok('...Copy link text copies the link\'s text', (await q('__clip.slice(-1)'))[0] == 'the link', await q('__clip'));
  // ---- open in a new tab: the tab's own session; nothing of the window it came from
  await q('__out.length=0'); const tabs0 = await q("(()=>{const W=wins.find(w=>w.app=='browser');return W.body.querySelectorAll('.otab').length})()");
  await ctx({lk: LINK, lt: 'the link'}); await hit(p, 'Open link in new tab'); await p.waitForTimeout(400);
  const op1 = await q("__out.filter(m=>m.rudolfShell=='tab'&&m.op=='open').pop()");
  ok('3. Open link in new tab opens it in this window, as a real tab (no referrer sent)', op1 && op1.url == LINK && !('referrer' in op1) && (await q("(()=>{const W=wins.find(w=>w.app=='browser');return W.body.querySelectorAll('.otab').length})()")) == tabs0 + 1, op1);
  // ---- open in a new window
  await q('__out.length=0'); const w0 = await q("wins.filter(w=>w.app=='browser').length");
  await ctx({lk: LINK, lt: 'the link'}); await hit(p, 'Open link in new window'); await p.waitForTimeout(500);
  const win2 = await q("(()=>{const l=wins.filter(w=>w.app=='browser');const W=l[l.length-1];return{n:l.length,priv:!!W.priv,tor:!!W.tor,ad:W.body.querySelector('.ad').value}})()");
  ok('4. Open link in new window: a window of its own at the link, not private', win2.n == w0 + 1 && win2.ad == LINK && !win2.priv && !win2.tor, win2);
  // ---- a new private window: its own profile, nothing of this window's cookies
  await q("wins.filter(w=>w.app=='browser').slice(1).forEach(w=>w.close());__out.length=0"); await p.waitForTimeout(200);
  await ctx({lk: LINK, lt: 'the link'}); await hit(p, 'Open link in new private window'); await p.waitForTimeout(600);
  const priv = await q("(()=>{const W=wins.filter(w=>w.app=='browser').pop();return{priv:!!W.priv,tor:!!W.tor,ad:W.body.querySelector('.ad').value,parts:__out.filter(m=>m.op=='open').map(m=>m.part)}})()");
  ok('5. Open link in new private window: a private window at the link, its tabs in a private part (no cookies of this window)', priv.priv && !priv.tor && priv.ad == LINK && priv.parts.length && priv.parts.every(x => /^priv-/.test(x || '')), priv);
  await q("wins.filter(w=>w.app=='browser').slice(1).forEach(w=>w.close())"); await p.waitForTimeout(200);
  // ---- a Tor window: Tor asked for, then the window with the link (its own profile)
  M.api = []; await ctx({lk: LINK, lt: 'the link'}); await hit(p, 'Open link in a Tor window'); await p.waitForTimeout(700);
  const api = M.api.slice();
  ok('6. Open link in a Tor window: a fresh Tor window with the link (Tor asked for first)', api.some(u => /^\/api\/tor\/start/.test(u)) && api.some(u => /^\/api\/torwin\/open\?url=/.test(u) && u.includes(encodeURIComponent(LINK))), api);
  // ---- the address checked again: javascript: and data: are no links at all
  await ctx({lk: 'javascript:alert(1)', lt: 'evil'});
  m = await mq(p);
  ok('7. a javascript: link gets no link items (the page\'s own menu instead)', m && !m.rows.some(x => /link|Copy link/i.test(x || '')) && m.rows.includes('View page source'), m);
  await q("document.querySelectorAll('.ctx').forEach(c=>c.remove())");
  await ctx({lk: 'data:text/html,<b>x</b>', lt: 'd'}); m = await mq(p);
  ok('...and neither does data:', m && !m.rows.some(x => /link/i.test(x || '')), m);
  await q("document.querySelectorAll('.ctx').forEach(c=>c.remove())");
  // ---- an image
  await ctx({im: IMG}); m = await mq(p);
  ok('8. on an image: Open image in new tab, Copy image address, Save image as…', m && JSON.stringify(m.rows) == JSON.stringify(['Open image in new tab', 'Copy image address', 'Save image as…', '-', 'View page source']), m);
  await ctx({im: IMG}); await hit(p, 'Copy image address'); await p.waitForTimeout(120);
  ok('...Copy image address copies it', (await q('__clip.slice(-1)'))[0] == IMG, await q('__clip'));
  await q('__out.length=0'); await ctx({im: IMG}); await hit(p, 'Open image in new tab'); await p.waitForTimeout(300);
  ok('...Open image in new tab opens it as a tab', (await q("__out.filter(m=>m.op=='open').pop() || {}")).url == IMG, await q("__out.filter(m=>m.op=='open')"));
  // ---- a selection: asked of the tab, then Copy and Search the web for "…"
  await q('__out.length=0'); await ctx({sel: 1, lk: LINK, lt: 'the link'}); await p.waitForTimeout(200);
  const ask = await q("__out.filter(m=>m.rudolfShell=='tab'&&m.op=='seltext').pop()");
  ok('9. a selection: the tab is asked for its text (op seltext)', ask && ask.id > 0 && !(await mq(p)), ask);
  await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(tid)},ev:'sel',id:${ask && ask.id},text:'needle in the hay'})`); await p.waitForTimeout(250);
  m = await mq(p);
  ok('...then the menu has Copy and Search the web for "…"', m && JSON.stringify(m.rows) == JSON.stringify(['Open link in new tab', 'Open link in new window', 'Open link in new private window', 'Open link in a Tor window', '-', 'Copy link address', 'Copy link text', '-', 'Copy', 'Search the web for "needle in the hay"', '-', 'View page source']), m);
  await ctx({sel: 1}); await p.waitForTimeout(150); const ask2 = await q("__out.filter(m=>m.op=='seltext').pop()");
  await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(tid)},ev:'sel',id:${ask2 && ask2.id},text:'needle in the hay'})`); await p.waitForTimeout(200);
  await hit(p, 'Copy'); await p.waitForTimeout(120);
  ok('...Copy copies the selection', (await q('__clip.slice(-1)'))[0] == 'needle in the hay', await q('__clip'));
  await q('__out.length=0'); await ctx({sel: 1}); await p.waitForTimeout(150); const ask3 = await q("__out.filter(m=>m.op=='seltext').pop()");
  await q(`__rwkIn({rudolfShell:'tabev',tid:${JSON.stringify(tid)},ev:'sel',id:${ask3 && ask3.id},text:'needle'})`); await p.waitForTimeout(200);
  await hit(p, 'Search the web for "needle"'); await p.waitForTimeout(300);
  ok('...Search the web for "…": Oracle\'s search page with the words', await q("(()=>{const W=wins.filter(w=>w.app=='browser').pop();return W.body.querySelector('.ad').value})()") == 'about:search?q=needle', await q("(()=>{const W=wins.filter(w=>w.app=='browser').pop();return W.body.querySelector('.ad').value})()"));
  // ---- mailto: and tel:
  await q("wins.slice().forEach(w=>w.close())"); await q(`browser('http://127.0.0.1:8620/page')`); await p.waitForTimeout(500);
  const mid = await q("[...RT.keys()].pop()");
  const ctx2 = async o => { await p.evaluate(o => __rwkIn({rudolfShell: 'tabev', tid: o.tid, ev: 'ctx', x: 120, y: 90, lk: o.lk, lt: o.lt}), {tid: mid, lk: o.lk, lt: o.lt}); await p.waitForTimeout(200) };
  await ctx2({lk: 'mailto:a@example.com?subject=Hi', lt: 'mail'}); m = await mq(p);
  ok('10. a mailto: link: Copy email address, Open with the mail app', m && JSON.stringify(m.rows) == JSON.stringify(['Open with the mail app', '-', 'Copy email address', '-', 'View page source']), m);
  await q("document.querySelectorAll('.ctx').forEach(c=>c.remove())");
  await ctx2({lk: 'tel:+15551234', lt: 'call'}); m = await mq(p);
  ok('...a tel: link: Copy phone number, Open with the phone app', m && JSON.stringify(m.rows) == JSON.stringify(['Open with the phone app', '-', 'Copy phone number', '-', 'View page source']), m);
  await ctx2({lk: 'tel:+15551234', lt: 'call'}); await hit(p, 'Copy phone number'); await p.waitForTimeout(120);
  ok('...Copy phone number copies it', (await q('__clip.slice(-1)'))[0] == 'tel:+15551234', await q('__clip'));
  // ---- Claude's review of Part 25, item 5: Oracle's menu on a frame's word alone -- from Oracle's own pages only
  await q("document.querySelectorAll('.ctx').forEach(c=>c.remove());wins.slice().forEach(w=>w.close());__out.length=0");
  await q("browser('http://127.0.0.1:8620/page')"); await p.waitForTimeout(700);
  const wf = await p.evaluate(u => { const W = wins.find(w => w.app == 'browser'); const f = [...W.body.querySelectorAll('iframe')].pop(); if (!f) return 'noframe';
    window.dispatchEvent(new MessageEvent('message', {data: {ctx: [10, 10], lk: u}, source: f.contentWindow}));
    return document.querySelector('.ctx') ? 'menu' : 'none' }, 'https://evil.example/x');
  ok('10b. a website\'s frame cannot post a link and get Oracle\'s menu (a frame, no click, no menu)', wf == 'none', wf);
  await q("wins.slice().forEach(w=>w.close())"); await q("browser('about:bookmarks')"); await p.waitForTimeout(600);
  const wf2 = await p.evaluate(u => { const W = wins.find(w => w.app == 'browser'); const f = [...W.body.querySelectorAll('iframe')].find(x => x.getAttribute('srcdoc')); if (!f) return 'noframe';
    window.dispatchEvent(new MessageEvent('message', {data: {ctx: [10, 10], lk: u}, source: f.contentWindow}));
    return document.querySelector('.ctx') ? 'menu' : 'none' }, 'https://example.com/ok');
  ok('...Oracle\'s own page still gets it', wf2 == 'menu', wf2);
  // ---- ...and the same for {vsopen} (viewsource63.js): a frame cannot make Oracle open a tab, the source view's own link can
  await q("document.querySelectorAll('.ctx').forEach(c=>c.remove());wins.slice().forEach(w=>w.close())"); await p.waitForTimeout(200);
  await q("browser('http://127.0.0.1:8620/page')"); await p.waitForTimeout(700);
  const vo1 = await p.evaluate(u => { const W = wins.find(w => w.app == 'browser'); const t0 = W.body.querySelectorAll('.otab').length; const f = [...W.body.querySelectorAll('iframe')].pop();
    window.dispatchEvent(new MessageEvent('message', {data: {vsopen: u}, source: f.contentWindow})); return {t0, t1: W.body.querySelectorAll('.otab').length} }, 'https://evil.example/open');
  ok('...a website\'s frame cannot post {vsopen} and make Oracle open a tab', vo1.t1 == vo1.t0, vo1);
  await q("wins.slice().forEach(w=>w.close())"); await q("browser('view-source:http://127.0.0.1:8620/page')"); await p.waitForTimeout(900);
  const vo2 = await p.evaluate(u => { const W = wins.find(w => w.app == 'browser'); const t0 = W.body.querySelectorAll('.otab').length;
    const f = [...W.body.querySelectorAll('iframe')].find(x => x.getAttribute('srcdoc')); if (!f) return 'noframe';
    window.dispatchEvent(new MessageEvent('message', {data: {vsopen: u}, source: f.contentWindow})); return {t0, t1: W.body.querySelectorAll('.otab').length} }, 'https://example.com/src');
  ok('...but the source view\'s own page still opens its links', vo2.t1 == vo2.t0 + 1, vo2);
  // ---- a Tor window: a new tab stays in Tor; a new window is outside Tor, and asks first
  await q("wins.slice().forEach(w=>w.close());__out.length=0"); await q(`browser('http://127.0.0.1:8620/page',{tor:1})`); await p.waitForTimeout(700);
  const ttid = await q("[...RT.keys()].pop()"), tw0 = await q("wins.filter(w=>w.app=='browser').length"), tg0 = await q("(()=>{const W=wins.find(w=>w.app=='browser');return W.body.querySelectorAll('.otab').length})()");
  M.api = [];
  const ctxT = async () => { await p.evaluate(([tid, u]) => __rwkIn({rudolfShell: 'tabev', tid: tid, ev: 'ctx', x: 120, y: 90, lk: u, lt: 'the link'}), [ttid, LINK]); await p.waitForTimeout(250) };
  await ctxT(); await hit(p, 'Open link in new tab'); await p.waitForTimeout(400);
  const torTab = await q("(()=>{const W=wins.find(w=>w.app=='browser');return{tabs:W.body.querySelectorAll('.otab').length,ops:__out.filter(m=>m.op=='open').map(m=>m.part)}})()");
  ok('11. a Tor window: Open link in new tab stays in Tor (the same window, no Tor window asked for)', torTab.tabs == tg0 + 1 && !M.api.some(u => /torwin|tor\/start/.test(u)), {torTab, api: M.api});   /* (a Tor window's own Chromium profile keeps it private: tor59.js) */
  await ctxT(); await hit(p, 'Open link in new window'); await p.waitForTimeout(300);
  const askw = await p.evaluate(() => { const d = document.querySelector('.dlg.sdlg'); return d ? {t: d.querySelector('h3').textContent, m: d.querySelector('.sdm').textContent, b: [...d.querySelectorAll('button')].map(x => x.textContent)} : null });
  const winBefore = await q("wins.filter(w=>w.app=='browser').length");
  ok('12. a Tor window: Open link in new window asks first ("Open outside Tor? The site will see your address.")', askw && askw.t == 'Open outside Tor?' && /The site will see your address/.test(askw.m) && winBefore == tw0, {askw, winBefore, tw0});
  await p.evaluate(() => [...document.querySelectorAll('.dlg.sdlg button')].find(x => /normal window/.test(x.textContent)).click()); await p.waitForTimeout(600);
  const outside = await q("(()=>{const l=wins.filter(w=>w.app=='browser');const W=l[l.length-1];return{n:l.length,tor:!!W.tor,ad:W.body.querySelector('.ad').value}})()");
  ok('...and the window it opens is outside Tor', outside.n == winBefore + 1 && !outside.tor && outside.ad == LINK, outside);
  // ---- a Guest account gets the same menu, and its windows keep nothing
  await q("USER={r:'guest',n:'Guest',id:'guest'}");
  await ctxT(); m = await mq(p);
  ok('13. a Guest account gets the same menu', m && m.rows[0] == 'Open link in new tab' && m.rows.includes('Open link in a Tor window'), m);
  await q("USER=ACCTS[0];USER.r='admin';document.querySelectorAll('.ctx').forEach(c=>c.remove())");
  // ---- Claude's review of Part 25, items 1 and 2: in a Tor window the private item asks first (it used to leave Tor
  //      unasked), and there is no Save image (this page would fetch it outside Tor); a private window says its image is kept
  await q("document.querySelectorAll('.ctx').forEach(c=>c.remove());(()=>{const l=wins.filter(w=>w.app=='browser');l.slice(1).forEach(w=>w.close())})()"); await p.waitForTimeout(300);
  const torW0 = await q("wins.filter(w=>w.app=='browser').length");
  await ctxT(); await hit(p, 'Open link in new private window'); await p.waitForTimeout(300);
  const askp = await p.evaluate(() => { const d = document.querySelector('.dlg.sdlg'); return d ? {t: d.querySelector('h3').textContent, m: d.querySelector('.sdm').textContent, b: [...d.querySelectorAll('button')].map(x => x.textContent)} : null });
  const afterAsk = await q("wins.filter(w=>w.app=='browser').length");
  ok('13b. a Tor window: Open link in new private window asks first too (nothing opens before the answer)', askp && askp.t == 'Open outside Tor?' && /The site will see your address/.test(askp.m) && afterAsk == torW0, {askp, afterAsk, torW0});
  await p.evaluate(() => [...document.querySelectorAll('.dlg.sdlg button')].find(x => /private window/.test(x.textContent)).click()); await p.waitForTimeout(700);
  const outsideP = await q("(()=>{const l=wins.filter(w=>w.app=='browser');const W=l[l.length-1];return{n:l.length,tor:!!W.tor,priv:!!W.priv,ad:W.body.querySelector('.ad').value}})()");
  ok('...and the window it opens is a private one outside Tor', outsideP.n == torW0 + 1 && !outsideP.tor && outsideP.priv && outsideP.ad == LINK, outsideP);
  await q("document.querySelectorAll('.ctx').forEach(c=>c.remove());(()=>{const l=wins.filter(w=>w.app=='browser');l.slice(1).forEach(w=>w.close())})()"); await p.waitForTimeout(300);
  const ctxI = async o => { await p.evaluate(([tid, o]) => __rwkIn({rudolfShell: 'tabev', tid: tid, ev: 'ctx', x: 120, y: 90, lk: o.lk, lt: o.lt, im: o.im}), [ttid, o]); await p.waitForTimeout(250) };
  await ctxI({im: IMG}); m = await mq(p);
  ok('...and a Tor window has no Save image as… (this page would fetch it outside Tor)', m && m.rows.includes('Open image in new tab') && m.rows.includes('Copy image address') && !m.rows.some(x => /Save image/.test(x || '')), m);
  await q("document.querySelectorAll('.ctx').forEach(c=>c.remove());wins.slice().forEach(w=>w.close());__out.length=0"); await p.waitForTimeout(250);
  await q(`browser('http://127.0.0.1:8620/page',{priv:1})`); await p.waitForTimeout(700);
  const ptid = await q("[...RT.keys()].pop()");
  await p.evaluate(([tid, u]) => __rwkIn({rudolfShell: 'tabev', tid: tid, ev: 'ctx', x: 120, y: 90, im: u}), [ptid, IMG]); await p.waitForTimeout(300);
  m = await mq(p);
  ok('...a private window: Save image as… says the file is kept in Downloads', m && m.rows.includes('Save image as… (kept in Downloads)'), m);
  await q("document.querySelectorAll('.ctx').forEach(c=>c.remove());wins.slice().forEach(w=>w.close())");
  // ---- Claude's review of Part 25, items 3 and 4: lmAsk without its dialog refuses; browser(u,{norm:1}) alone no longer
  //      leaves Tor -- only the question's yes does, once
  const p5 = await (await b.newContext({viewport: {width: 800, height: 600}})).newPage();
  await p5.setContent('<!doctype html><title>t</title>');
  await p5.evaluate(src => { const s = document.createElement('script'); s.textContent = src; document.head.appendChild(s) }, fs.readFileSync(path.join(ROOT, 'desktop/linkmenu64.js'), 'utf8'));
  const lm5 = await p5.evaluate(() => { window.__yes = 0; window.__said = []; const r = lmAsk({say: m => __said.push(m)}, 'Open outside Tor?', 'The site will see your address.', () => { window.__yes = 1 }, 'Open in a normal window'); return {r, yes: __yes, said: __said, hasSdlg: typeof sdlg == 'function'} });
  ok('13c. lmAsk without sdlg refuses (no yes nobody gave), and says so', !lm5.hasSdlg && lm5.yes == 0 && lm5.said.length == 1, lm5);
  const p6 = await (await b.newContext({viewport: {width: 800, height: 600}})).newPage();
  await p6.setContent('<!doctype html><title>t</title>');
  await p6.evaluate(() => { window.__b = []; window.__rd = [];
    window.browser = function (u, bo) { __b.push([u, bo || {}]) };
    window.OA = {main: {el: {isConnected: true}, oNewTab() {}}};
    window.ONEAPP = {k: 'browser', q: new URLSearchParams('tor=1')};
    window.RD = {}; window.rdPost = u => { __rd.push(u); return Promise.resolve() }; window.rd = () => Promise.resolve({state: 'on'}) });
  await p6.evaluate(src => { const s = document.createElement('script'); s.textContent = src; document.head.appendChild(s) }, fs.readFileSync(path.join(ROOT, 'desktop/tor59.js'), 'utf8'));
  const t4 = await p6.evaluate(() => { const b = __b.length, r = __rd.length; browser('https://ex.example/one', {norm: 1}); browser('https://ex.example/two', {norm: 1}); return {base: __b.slice(b), rd: __rd.slice(r)} });
  ok('...browser(u,{norm:1}) without the answered question stays in Tor (no window outside it opens)', t4.base.length == 0 && t4.rd.some(u => /^torwin\/open\?/.test(u)), t4);
  const t4b = await p6.evaluate(() => { const b = __b.length; torOutWin('https://ex.example/priv', 1); return __b.slice(b) });
  ok('...the question\'s yes (torOutWin) opens one window outside Tor, private', t4b.length == 1 && t4b[0][0] == 'https://ex.example/priv' && t4b[0][1].priv == 1 && !('norm' in t4b[0][1]), t4b);
  const t4c = await p6.evaluate(() => { const b = __b.length; browser('https://ex.example/after', {norm: 1}); return __b.slice(b) });
  ok('...and its token is used once: the next {norm:1} stays in Tor', t4c.length == 0, t4c);
  ok('14. no page error was raised', errs.length == 0, errs);
  // ---- Part 2: Oracle's own page, a real right-click (frames63/oracle-ctx.js)
  const p2 = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage(); p2.on('pageerror', e => errs.push(String(e.stack).slice(0, 300)));
  await p2.goto('http://127.0.0.1:8620/'); await p2.waitForFunction(() => typeof browser == 'function', null, {timeout: 30000}); await p2.evaluate(prep);
  await p2.evaluate(() => { wins.slice().forEach(w => w.close()); browser('about:search?q=needle') }); await p2.waitForTimeout(1200);
  const fr = p2.frames().find(f => f !== p2.mainFrame()); const box = await p2.evaluate(() => { const f = [...document.querySelectorAll('.win.act iframe')].find(x => x.getAttribute('srcdoc')); if (!f) return null; const r = f.getBoundingClientRect(); return [r.left, r.top] });
  const at = fr ? await fr.evaluate(() => { const a = [...document.querySelectorAll('a[data-u]')].find(x => /^https:/.test(x.getAttribute('data-u') || '')); if (!a) return null; const b = a.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2] }) : null;
  if (box && at) { await p2.mouse.click(box[0] + at[0], box[1] + at[1], {button: 'right'}); await p2.waitForTimeout(400) }
  m = await mq(p2);
  ok('15. Oracle\'s own page (about:search) right-clicked for real: the same link menu (its data-u link, resolved)', m && m.title == 'en.wikipedia.org' && m.rows[0] == 'Open link in new tab' && m.rows.includes('Copy link address') && m.rows.includes('View page source'), {m, box, at});
  ok('16. no page error was raised in Oracle\'s own page either', errs.length == 0, errs);
  // ---- Part 3: the frame script on its own (desktop/frames63/oracle-ctx.js), in a page of its own: a real right-click
  // on a link, an image, a selection, a data-u link; javascript: never; a script's own event is not trusted, so nothing
  const p3 = await (await b.newContext({viewport: {width: 800, height: 600}})).newPage();
  await p3.setContent('<!doctype html><title>t</title><body><p id=\'p\'>Some text <a id=\'a\' href=\'https://example.com/x\'>the link</a> <a id=\'j\' href=\'javascript:alert(1)\'>no</a> <a id=\'d\' data-u=\'https://example.com/data\'>d</a></p><p><img id=\'i\' src=\'http://127.0.0.1:8620/pic.png\' width=\'40\' height=\'40\'></p></body>');
  await p3.evaluate(src => { const s = document.createElement('script'); s.textContent = src; document.head.appendChild(s); window.__m = []; addEventListener('message', e => { if (e.data && e.data.ctx) window.__m.push(e.data) }) }, fs.readFileSync(path.join(ROOT, 'desktop/frames63/oracle-ctx.js'), 'utf8'));
  const rat = (id) => p3.evaluate(id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, id);
  const last = () => p3.evaluate(() => __m.slice(-1)[0]);
  let r3 = await rat('a'); await p3.mouse.click(r3[0], r3[1], {button: 'right'}); await p3.waitForTimeout(250);
  let msg = await last();
  ok('17. the frame script: a real right-click sends the link, resolved, and its text', msg && msg.lk == 'https://example.com/x' && msg.lt == 'the link' && !msg.sel, msg);
  await p3.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById('p')); const s = getSelection(); s.removeAllRanges(); s.addRange(r) });
  await p3.mouse.click(r3[0] - 45, r3[1], {button: 'right'}); await p3.waitForTimeout(250);
  msg = await last();
  ok('...a selection: it says the selection is not empty', msg && msg.sel == 1 && !msg.lk, msg);
  const ri = await rat('i'); await p3.evaluate(() => getSelection().removeAllRanges()); await p3.mouse.click(ri[0], ri[1], {button: 'right'}); await p3.waitForTimeout(250);
  msg = await last();
  ok('...an image: its address', msg && msg.im == 'http://127.0.0.1:8620/pic.png' && !msg.sel, msg);
  const rj = await rat('j'); await p3.mouse.click(rj[0], rj[1], {button: 'right'}); await p3.waitForTimeout(250);
  msg = await last();
  ok('...never a javascript: link', msg && !msg.lk, msg);
  const rd2 = await rat('d'); await p3.mouse.click(rd2[0], rd2[1], {button: 'right'}); await p3.waitForTimeout(250);
  msg = await last();
  ok('...and an Oracle page\'s data-u link, resolved', msg && msg.lk == 'https://example.com/data', msg);
  const n3 = await p3.evaluate(() => __m.length);
  await p3.evaluate(() => document.getElementById('a').dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, clientX: 10, clientY: 10})));
  ok('...a script\'s own right-click is ignored (trusted clicks only)', (await p3.evaluate(() => __m.length)) == n3);
  // ---- Part 4: the real page script of Standard's and Native's tabs (iso/shell/shell.js PAGE_JS), as orahover61_t does it
  const SH = fs.readFileSync(path.join(ROOT, 'iso/shell/shell.js'), 'utf8');
  const pm = /const PAGE_JS = (`[\s\S]*?`);\n/.exec(SH);
  ok('18. shell.js\'s PAGE_JS is a content script of every page, and its {ctx,…} goes on to the tab as tabev ctx', !!pm && /js: \{code: PAGE_JS\}, runAt: 'document-start'/.test(SH) && /toTab\(t\.tid, 'ctx'/.test(SH));
  const NC = 'rudolfTEST164';
  const code = pm ? eval(pm[1].replace(/\$\{JSON\.stringify\(NONCE\)\}/g, JSON.stringify(NC))) : '';
  const p4 = await (await b.newContext({viewport: {width: 800, height: 600}})).newPage();
  const said = []; p4.on('console', c => { const t = c.text(); if (t.startsWith(NC)) { try { const o = JSON.parse(t.slice(NC.length)); if (o && o.ctx) said.push(o) } catch (e) {} } });
  await p4.setContent('<!doctype html><title>t</title><body><p id=\'p\'>Some text <a id=\'a\' href=\'https://example.com/x\'>the link</a> <a id=\'a2\' href=\'mailto:ann@example.com\'>mail</a> <a id=\'j\' href=\'javascript:alert(1)\'>js</a> <a id=\'L\' href=\'https://example.com/\'>x</a></p><p><img id=\'i\' src=\'http://127.0.0.1:8620/pic.png\' width=\'40\' height=\'40\'></p></body>');
  await p4.evaluate(() => { window.__bub = 0; document.addEventListener('contextmenu', () => __bub++) });
  await p4.evaluate(code); await p4.evaluate(code);   // (twice: installed once)
  await p4.evaluate(() => { const a = document.getElementById('L'); a.setAttribute('href', 'https://example.com/' + 'x'.repeat(2100)) });
  const last4 = async () => { await p4.waitForTimeout(250); return said[said.length - 1] };
  const r4 = (id) => p4.evaluate(id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] }, id);
  let q4 = await r4('a'); await p4.mouse.click(q4[0], q4[1], {button: 'right'});
  let m4 = await last4();
  ok('19. the real shell: a real right-click sends where, the link resolved, and its text', m4 && m4.lk == 'https://example.com/x' && m4.lt == 'the link' && Array.isArray(m4.ctx) && m4.ctx.length == 2 && !m4.im && !m4.sel, m4);
  ok('...and the page\'s own menu is not shown (the event is taken)', (await p4.evaluate(() => __bub)) == 0);
  q4 = await r4('a2'); await p4.mouse.click(q4[0], q4[1], {button: 'right'}); m4 = await last4();
  ok('...a mailto: link is one (its address and text)', m4 && m4.lk == 'mailto:ann@example.com' && m4.lt == 'mail', m4);
  q4 = await r4('j'); await p4.mouse.click(q4[0], q4[1], {button: 'right'}); m4 = await last4();
  ok('...never javascript:', m4 && !m4.lk, m4);
  q4 = await r4('L'); await p4.mouse.click(q4[0], q4[1], {button: 'right'}); m4 = await last4();
  ok('...an address over 2,048 characters is not sent', m4 && !m4.lk, m4);
  const qi = await r4('i'); await p4.mouse.click(qi[0], qi[1], {button: 'right'}); m4 = await last4();
  ok('...an image: its address', m4 && m4.im == 'http://127.0.0.1:8620/pic.png', m4);
  await p4.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById('p')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return 1 });
  await p4.mouse.click(20, (await r4('a'))[1], {button: 'right'}); m4 = await last4();
  ok('...with a selection: that it is not empty', m4 && m4.sel == 1 && !m4.lk, m4);
  const n4 = said.length; await p4.evaluate(() => document.getElementById('a').dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, clientX: 5, clientY: 5})));
  ok('...a script\'s own right-click: nothing sent, and the page\'s menu is its own (a website can fake none of it)', (await p4.evaluate(() => __bub)) == 1 && said.length == n4, {said: said.length, n: n4, bub: await p4.evaluate(() => __bub)});
  console.log('\\n' + R.filter(Boolean).length + '/' + R.length);
  await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
