// 1.6.3 (docs/plan-1.6.3.md Part 24, items 2, 3, 5 and 6): the desktop's side of a network that asks you to sign in first
// (desktop/netportal63.js), on the built page with a stand-in rudolfd (net, net/portal, its POSTs) and a stood-in shell (rudolf-webkit's
// protocol: the tab messages caught):
//   1. rudolfd says sign-in needed: the network icon's blue mark and its words; one notification (not one each time it is asked)
//   2. the network pop-up: "Connected — this network asks you to sign in", Sign in… before Network Settings…
//   3. Sign in…: an Oracle window at the network's page, marked Network sign-in, its tabs in a part of their own (priv-signin-…, new
//      each time), no history kept; rudolfd told to check every 10 s (fast=1); Sign in… again: the same window, not a second
//   4. a page that is not fit to open (javascript:): Firefox's own page instead
//   5. the network lets you through (the event): "You are online", the window closes by itself, its part cleared
//   6. Settings › Privacy: the switch (on=0 sent); not an administrator: shown, not changeable
//   7. the Help's privacy statement says what is asked; no page errors
// node netportal163_page_t.js [CHROME]   (build iso/www/index.html first; port 8618)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const ST = {state: 'signin', url: 'http://10.0.0.1/login?x=1', check: true}, POSTS = [];
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  q.on('data', () => {}); q.on('end', async () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"webkit"};window.__out=[];window.webkit={messageHandlers:{rudolfShell:{postMessage:m=>__out.push(m)}}};</script>')) }
    const J = o => { s.writeHead(200, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
    if (u == '/api/events/wait') { await new Promise(r => setTimeout(r, 800)); return J({ok: true, events: ''}) }
    if (u == '/api/net/portal') { if (q.method == 'POST') { POSTS.push(qs || ''); return J({ok: true}) } return J({ok: true, check: ST.check, portal: {state: ST.state, url: ST.url, since: 1, network: 'wlan0 10.0.0.5'}}) }
    if (u == '/api/net') return J({ok: true, wifiTools: false, interfaces: [{name: 'wlan0', wireless: true, ssid: 'Cafe', ip: '10.0.0.5/24', state: 'up', default: true, rssi: -55}], portal: {state: ST.state, url: ST.url}});
    if (u.startsWith('/api/')) return J({ok: true});
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(8618, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  const p = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage(); const errs = [];
  p.on('pageerror', e => { if (/netportal|np63|net31|browser|tabs26|rtOpen/.test(e.stack || '')) errs.push(e.stack.slice(0, 300)) });
  await p.goto('http://127.0.0.1:8618/'); await p.waitForFunction(() => typeof np63Poll == 'function' && typeof browser == 'function' && typeof net31Poll == 'function' && (() => { try { return ONEAPP === null || typeof ONEAPP == 'object' } catch (e) { return false } })(), null, {timeout: 30000}); await wait(1800);
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0]||{id:'u1',n:'ann'};USER.r='admin';localStorage.setItem('bd95hist','[]');window.__notes=[];const _n=notify;notify=function(t,b,o){__notes.push([t,b,!!(o&&o.action)]);return _n.apply(this,arguments)};return 1})()");
  await q("__rwkIn({rudolfShell:'hello',version:'webkit-1.6.3',caps:['tabs','dark']})");
  await q("NP63.state=''"); await q('net31Poll()'); await q('np63Poll()'); await wait(400); await q('np63Poll()'); await q('net31Poll()'); await wait(300);
  const ic = await q("(()=>{const B=document.querySelector('#net');return {portal:B.dataset.portal,title:B.title,mark:/fill=\"#2563eb\"/.test(B.innerHTML)}})()");
  const notes = await q("__notes.filter(n=>n[0]=='This network asks you to sign in')");
  ok('1. sign-in needed: the network icon\'s blue mark and its words; one notification, which opens the sign-in window', ic.portal == '1' && ic.mark && /Wi-Fi — connected, the network asks you to sign in \(Cafe\)/.test(ic.title) && notes.length == 1 && notes[0][2], {ic, notes});
  await q('net31Pop()'); await wait(300);
  const fp = await q("(()=>{const P=document.querySelector('.np31');const bs=[...P.querySelectorAll('button')].map(b=>b.textContent);return {st:P.querySelector('.nps').textContent,bs}})()");
  ok('2. the pop-up: "Connected — this network asks you to sign in", Sign in… before Network Settings…', fp.st == 'Connected — this network asks you to sign in' && fp.bs.indexOf('Sign in…') >= 0 && fp.bs.indexOf('Sign in…') == fp.bs.indexOf('Network Settings…') - 1, fp);
  await q("document.querySelector('.np31 .npsg').click()"); await wait(800);
  const w = await q("(()=>{const W=wins.find(w=>w.signin);if(!W)return null;return {cls:W.el.classList.contains('osignin'),priv:W.el.classList.contains('opriv'),badge:(W.body.querySelector('.opsg')||{}).textContent,title:W.el.querySelector('.t').textContent,part:W.signin}})()");
  const op = await q("__out.filter(m=>m.rudolfShell=='tab'&&m.op=='open').map(m=>({url:m.url,part:m.part}))");
  ok('3a. Sign in…: an Oracle window marked Network sign-in, at the network\'s page, its tab in a part of its own (priv-signin-…)', w && w.cls && !w.priv && /Network sign-in/.test(w.badge) && /\(Network sign-in\)/.test(w.title) && /^priv-signin-[a-z0-9]{10}$/.test(w.part) && op.length == 1 && op[0].part == w.part && op[0].url == 'http://10.0.0.1/login?x=1', {w, op});
  ok('3b. ...rudolfd asked to check every 10 s while it is open (fast=1); no history kept', POSTS.includes('fast=1') && (await q("JSON.parse(localStorage.getItem('bd95hist')||'[]').length")) == 0, POSTS);
  await q('np63Signin()'); await wait(400);
  ok('3c. Sign in… again: the same window, not a second', (await q('wins.filter(w=>w.signin).length')) == 1 && (await q("__out.filter(m=>m.rudolfShell=='tab'&&m.op=='open').length")) == 1);
  // 5. through
  ST.state = 'online'; await q("__notes.length=0;evDispatch('netportal online')"); await wait(3600);
  const after = await q("({n:wins.filter(w=>w.signin&&w.el.isConnected).length,notes:__notes.map(n=>n[0]),clr:__out.filter(m=>m.rudolfShell=='tab'&&m.op=='clear').map(m=>m.part),mark:document.querySelector('#net').dataset.portal||''})");
  ok('5. the network lets you through: "You are online", the window closes by itself, its part cleared, the mark gone', after.n == 0 && after.notes.includes('You are online') && after.clr.includes(w && w.part) && after.mark == '', after);
  // 4. a page not fit to open
  ST.state = 'signin'; ST.url = 'javascript:alert(1)'; await q('np63Poll()'); await wait(200); await q('np63Signin()'); await wait(800);
  const op2 = await q("__out.filter(m=>m.rudolfShell=='tab'&&m.op=='open').map(m=>({url:m.url,part:m.part}))");
  ok('4. a page not fit to open: Firefox\'s own page instead, and a new part for the new window', op2.length == 2 && op2[1].url == 'http://detectportal.firefox.com/canonical.html' && op2[1].part != op2[0].part && /^priv-signin-/.test(op2[1].part), op2);
  await q('wins.slice().forEach(w=>w.close())'); await wait(300);
  // 6. Settings › Privacy
  await q("settings('priv')"); await wait(1200);
  const sp = await q("(()=>{const c=document.querySelector('.np63on');return c&&{on:c.checked,dis:c.disabled,txt:c.closest('.np63box').textContent}})()");
  ok('6a. Settings › Privacy: "Check whether a network asks you to sign in first", on, naming what is asked', sp && sp.on && !sp.dis && /detectportal\.firefox\.com/.test(sp.txt) && /connectivity-check\.ubuntu\.com/.test(sp.txt), sp);
  await q("(()=>{const c=document.querySelector('.np63on');c.checked=false;c.dispatchEvent(new Event('change'))})()"); await wait(600);
  ok('6b. ...turned off: rudolfd told (on=0)', POSTS.includes('on=0'), POSTS);
  await q("wins.slice().forEach(w=>w.close());USER.r='user'"); await q("settings('priv')"); await wait(1200);
  ok('6c. not an administrator: shown, not changeable (the whole computer\'s)', await q("(()=>{const c=document.querySelector('.np63on');return !!c&&c.disabled&&/Only an administrator/.test(c.closest('.np63box').textContent)})()"));
  const help = fs.readFileSync(path.join(ROOT, 'desktop/apps25b.js'), 'utf8');
  ok('7. the Help\'s privacy statement says what is asked, and where it is turned off', /detectportal\.firefox\.com \(connectivity-check\.ubuntu\.com when that does not answer\) for a short known answer/.test(help) && /Settings › Privacy can turn this one off/.test(help));
  ok('no page errors', errs.length == 0, errs);
  await b.close(); srv.close();
  console.log(`${R.filter(x => x).length}/${R.length} passed`); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + (e.stack || e)); process.exit(1) });
