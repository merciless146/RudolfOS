// 1.6.4 (docs/plan-1.6.4.md Part 16, items 2 and 3): "Connected, no internet" on the desktop's page (desktop/noinet64.js, net31.js,
// netportal63.js), on the built page with a stand-in rudolfd (net, net/portal with "why", its POSTs) -- the page Chromium and Lite
// (rudolf-webkit) both run; Native's own taskbar, pop-up, widgets and Settings are compared with these in same_t.js and settings_t.js:
//   1. rudolfd says none + refused on a Wi-Fi network: the icon's amber "!" over amber bars, its tooltip "Connected to Cafe, no internet"
//   2. one notification (asked again and again, the reason changing: still one), which opens Settings › Network
//   3. the pop-up: "Connected, no internet", the reason's line under it, Check again before Network Settings…; each reason's words
//   4. Check again: rudolfd asked (check=1), the button "Checking…" until the answer, the answer shown (online: "Connected", no mark)
//   5. the internet lost again on the same network after it came back: one more notification; another network joined without it: one
//   6. the check off (Settings › Privacy: rudolfd says "off"): "Connected", no mark, no reason, no notification
//   7. no reason (none with why "", as rudolfd says while there is no network): nothing of this part shown
//   8. the sign-in window open: no notification of this part (that one is netportal63.js's)
//   9. the Weather widget, Open-Meteo not reached: its line with the reason; Settings › Network: the line at its top with Check again
//  10. no page errors
// node noinet164_page_t.js [CHROME]   (build iso/www/index.html first; port 8652)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), PORT = 8652;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const ST = {state: 'none', why: 'refused', network: 'wlan0 10.0.0.5', check: true, ssid: 'Cafe', ip: '10.0.0.5/24'}, POSTS = [];
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  q.on('data', () => {}); q.on('end', async () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"webkit"};window.__out=[];window.webkit={messageHandlers:{rudolfShell:{postMessage:m=>__out.push(m)}}};</script>')) }
    const J = o => { s.writeHead(200, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
    if (u == '/api/events/wait') { await new Promise(r => setTimeout(r, 800)); return J({ok: true, events: ''}) }
    const pt = () => ({state: ST.state, url: '', since: 1, network: ST.network, why: ST.state == 'none' ? ST.why : ''});
    if (u == '/api/net/portal') { if (q.method == 'POST') { POSTS.push(qs || ''); return J({ok: true}) } return J({ok: true, check: ST.check, portal: pt()}) }
    if (u == '/api/net') return J({ok: true, wifiTools: false, gateway: '10.0.0.1', dns: '10.0.0.1', interfaces: [{name: 'wlan0', wireless: true, ssid: ST.ssid, ip: ST.ip, state: 'up', default: true, rssi: -55, virtual: false}], portal: pt()});
    if (u.startsWith('/api/')) return J({ok: true});
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  const ctx = await b.newContext({viewport: {width: 1280, height: 800}});
  await ctx.route(u => !/^http:\/\/127\.0\.0\.1/.test(u.href), r => /generate_204/.test(r.request().url()) ? r.fulfill({status: 204, body: ''}) : r.abort());   /* (nothing leaves the test: Open-Meteo not reached; the page's own look at the internet (netProbe) answered) */
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => { if (/noinet64|netportal|np63|np64|net31|shell25|wg/.test(e.stack || '')) errs.push(e.stack.slice(0, 300)) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof np64No == 'function' && typeof np63Poll == 'function' && typeof net31Poll == 'function' && (() => { try { return ONEAPP === null || typeof ONEAPP == 'object' } catch (e) { return false } })(), null, {timeout: 30000}); await wait(1800);
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0]||{id:'u1',n:'ann'};USER.r='admin';window.__notes=[];const _n=notify;notify=function(t,b,o){__notes.push([t,b,o&&o.action||null]);return _n.apply(this,arguments)};return 1})()");
  const poll = async () => { await q('np63Poll()'); await q('net31Poll()'); await wait(250) };
  await q("NP63.state='';NP63.why='';NP64_SAID='';__notes.length=0"); await poll(); await poll();
  const icon = () => q("(()=>{const B=document.querySelector('#net');return {st:B.dataset.st,title:B.title,amber:/fill=\"#f59e0b\"/.test(B.innerHTML)&&/stroke=\"#fbbf24\"/.test(B.innerHTML),blue:/#2563eb/.test(B.innerHTML)}})()");
  const ic = await icon();
  ok('1. none + refused on Wi-Fi: the icon\'s amber "!" over amber bars; tooltip "Connected to Cafe, no internet"', ic.st == 'limited' && ic.amber && !ic.blue && /^Connected to Cafe, no internet( ·|$)/.test(ic.title), ic);
  for (let i = 0; i < 3; i++) await poll(); ST.why = 'timeout'; await poll(); await poll();
  const notes = await q("__notes.filter(n=>/no internet/.test(n[0])).map(n=>[n[0],n[1]])");
  ok('2a. one notification, not one each time rudolfd is asked, nor when only the reason changes', notes.length == 1 && notes[0][0] == 'Connected to Cafe, no internet' && /not passing traffic/.test(notes[0][1]), notes);
  await q("(__notes.find(n=>/no internet/.test(n[0]))||[])[2]()"); await p.waitForFunction(() => typeof SW != 'undefined' && SW && SW.el && SW.el.isConnected && SW.body.querySelector('.np64s'), null, {timeout: 8000}).catch(() => {});
  ok('2b. ...which opens Settings › Network', await q("!!(typeof SW!='undefined'&&SW&&SW.el&&SW.el.isConnected&&SW.body.querySelector('.np64s'))"), await q("typeof SW!='undefined'&&SW?SW.el.outerHTML.slice(0,300):'no SW'"));
  // 9b. Settings › Network: the line at the top, with Check again
  await wait(600);
  const sn = await q("(()=>{const x=SW.body.querySelector('.np64s');if(!x)return null;const d=x.parentElement;return {hidden:x.hidden,txt:x.textContent,btn:[...x.querySelectorAll('button')].map(b=>b.textContent),first:d.firstElementChild===x,afterH3:d.previousElementSibling&&d.previousElementSibling.tagName}})()");
  ok('9b. Settings › Network: "Connected to Cafe, no internet." and the reason at its top, with Check again', sn && !sn.hidden && sn.first && /^Connected to Cafe, no internet\. Nothing is answering/.test(sn.txt) && sn.btn.join() == 'Check again', sn);
  await q("SW._ok=1;SW.close()"); await wait(300);
  // 3. the pop-up, each reason
  const words = {refused: 'This network is not passing traffic to the internet. On a phone\'s hotspot, check that its plan allows hotspot data.', nodns: 'This network\'s name service is not answering.', noroute: 'This network gave no way out to the internet.', timeout: 'Nothing is answering: the signal may be weak, or the network may be blocking this computer.'};
  const pop = () => q("(()=>{const P=document.querySelector('.np31');if(!P)return null;const s=P.querySelector('.nps'),w=P.querySelector('.npw');return {st:s.textContent,why:w?w.textContent:null,next:w&&s.nextElementSibling===w,bs:[...P.querySelectorAll('button')].map(b=>b.textContent)}})()");
  await q('net31Pop()'); await wait(400); const bad = [];
  for (const w of Object.keys(words)) { ST.why = w; await poll(); const f = await pop(); if (!f || f.st != 'Connected, no internet' || f.why != words[w] || !f.next || f.bs.indexOf('Check again') < 0 || f.bs.indexOf('Check again') != f.bs.indexOf('Network Settings…') - 1) bad.push([w, f]) }
  ok('3. the pop-up: "Connected, no internet", the reason\'s line under it (each of the four), Check again before Network Settings…', !bad.length, bad);
  // 4. Check again
  POSTS.length = 0; ST.why = 'refused'; await poll();
  await q("document.querySelector('.np31 .npck').click()"); await wait(300);
  const ck1 = await q("(()=>{const b=document.querySelector('.np31 .npck');return b&&[b.textContent,b.disabled]})()");
  ST.state = 'online'; await wait(2600);
  const ck2 = await pop(), ic2 = await icon();
  ok('4. Check again: rudolfd asked (check=1), "Checking…" meanwhile, then the answer: "Connected", no reason, no button, no mark', POSTS.includes('check=1') && ck1 && ck1[0] == 'Checking…' && ck1[1] && ck2 && ck2.st == 'Connected' && ck2.why === null && ck2.bs.indexOf('Check again') < 0 && ic2.st == 'on' && !ic2.amber, {POSTS, ck1, ck2, ic2});
  await q("document.querySelector('.np31')&&document.querySelector('.np31').remove()");
  // 5. lost again; another network
  await q('__notes.length=0'); ST.state = 'none'; ST.why = 'refused'; await poll(); await poll();
  ST.network = 'wlan0 192.168.43.7'; ST.ssid = 'Phone'; ST.ip = '192.168.43.7/24'; await poll(); await poll();
  const n5 = await q("__notes.filter(n=>/no internet/.test(n[0])).map(n=>n[0])");
  ok('5. the internet lost again after it came back: one more notification; another network joined without it: one more', n5.length == 2 && n5[0] == 'Connected to Cafe, no internet' && n5[1] == 'Connected to Phone, no internet', n5);
  // 6. the check off
  await q('__notes.length=0'); ST.state = 'off'; ST.check = false; await poll(); await q('net31Pop()'); await wait(300);
  const f6 = await pop(), i6 = await icon();
  ok('6. the check off: "Connected", no mark, no reason, no notification', f6 && f6.st == 'Connected' && f6.why === null && f6.bs.indexOf('Check again') < 0 && i6.st == 'on' && !/no internet/.test(i6.title) && (await q('__notes.length')) == 0, {f6, i6});
  await q("document.querySelector('.np31')&&document.querySelector('.np31').remove()");
  // 7. none without a reason
  ST.state = 'none'; ST.check = true; ST.why = ''; await poll(); await q('net31Pop()'); await wait(300);
  const f7 = await pop(), i7 = await icon();
  ok('7. none with no reason: nothing of this part (no mark, "Connected", no notification)', f7 && f7.st == 'Connected' && f7.why === null && i7.st == 'on' && (await q("__notes.filter(n=>/no internet/.test(n[0])).length")) == 0, {f7, i7});
  await q("document.querySelector('.np31')&&document.querySelector('.np31').remove()");
  // 8. the sign-in window open
  ST.state = 'online'; await poll(); await q('__rwkIn({rudolfShell:"hello",version:"webkit-1.6.4",caps:["tabs","dark"]})'); await q('np63Signin()'); await wait(600);
  ST.state = 'none'; ST.why = 'timeout'; await poll(); await poll();
  ok('8. the network\'s sign-in window open: no notification of this part', (await q("__notes.filter(n=>/no internet/.test(n[0])).length")) == 0 && (await q('wins.filter(w=>w.signin).length')) == 1, await q('__notes.map(n=>n[0])'));
  await q('wins.slice().forEach(w=>w.close())'); await wait(300);
  // 9a. the Weather widget
  await q("localStorage.setItem('bd95wloc',JSON.stringify({lat:52.52,lon:13.41,name:'Berlin',cc:'DE'}));WG.length=0;WG.push({t:'weather',x:500,y:40,txt:''});wgDraw()"); await wait(1500);
  const wx = await q("(()=>{const b=document.querySelector('[data-wx]');return b&&b.textContent})()");
  ok('9a. the Weather widget, Open-Meteo not reached: its line with the reason', wx == 'Weather needs an internet connection. Trying again… Nothing is answering: the signal may be weak, or the network may be blocking this computer.', wx);
  ST.state = 'online'; await poll();
  const wx2 = await q("(()=>{const b=document.querySelector('[data-wx]');return b&&b.textContent})()");
  ok('9c. ...the internet back (as rudolfd says): its line without a reason', wx2 == 'Weather needs an internet connection. Trying again…', wx2);
  ok('10. no page errors', !errs.length, errs);
  await b.close(); srv.close();
  console.log(`${R.filter(Boolean).length}/${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
