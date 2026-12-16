// 1.5.7 (plan Part 4, steps 2-3): System Settings › Desktop engine (Standard: Chromium, or Lite: WebKit; applied at the
// next restart of the computer), and websites
// in Chromium's own window when the desktop runs in WebKit.   node engine57_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) };
const srv = http.createServer((q, s) => { s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }).listen(8171, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const page = async engine => { const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(engine => {
      window.RUDOLFD = {token: 'x', base: '', boot: 'uefi', media: 'disk', live: 0, recovery: 0, engine};
      window.M = {calls: [], choice: 'chromium', now: engine, ready: false};
      const f0 = window.fetch;
      window.fetch = (u, o) => { u = String(u); const q = new URL(u, location.href); const a = q.pathname.replace('/api/', ''); const J = (x, st) => Promise.resolve(new Response(JSON.stringify(Object.assign({ok: !st}, x)), {status: st || 200, headers: {'content-type': 'application/json'}}));
        if (u.includes('/api/')) M.calls.push(((o && o.method) || 'GET') + ' ' + a + q.search);
        if (a == 'desktop/engine') { if (o && o.method == 'POST') { const e = q.searchParams.get('engine'); if (e) M.choice = e; if (q.searchParams.get('offered')) M.offer = false; return J({message: 'saved'}) }
          return J({choice: M.choice, now: M.now, available: M.avail !== false, nativeAvailable: M.navail !== false, failed: false, persistent: true, gaveUp: M.gaveUp || '', offer: !!M.offer}) }
        if (a == 'shell') return J({id: 'x', on: true, failed: false, active: false, ready: true, installed: true});
        if (a == 'job') return J({running: false, status: 0, log: 'Setting up gir1.2-webkit2-4.1\ndone installed\n'});
        if (a == 'health') return J({events: [], now: 0});
        if (u.includes('/api/')) return J({items: [], apps: [], windows: []});
        return f0(u, o) } }, engine);
    await p.goto('http://127.0.0.1:8171/'); await p.waitForFunction(() => typeof enginePanel57 == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db, null, {timeout: 30000});
    return {p, errs} };
  let {p, errs} = await page('webkit');
  const q = s => p.evaluate(s);
  ok('1. desktop in WebKit: every website goes to Chromium\'s own window; the desktop\'s own address does not', await q("webWants('https://example.com/a')&&webWants('http://news.example.org/')&&!webWants('http://127.0.0.1:8080/x')&&!webWants('about:blank')"));
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');window.__elevTrust=Date.now();return 1})()`);
  await wait(800); await q("(()=>{settings('sys');return 1})()"); await wait(1500);
  let t = await q("(()=>{const d=document.querySelector('.eng57');return d?{txt:d.innerText,v:d.querySelector('#eng57').value,opts:[...d.querySelectorAll('#eng57 option')].map(o=>o.textContent)}:null})()");
  ok('2. System Settings › Desktop engine: a list reading Native, Chromium, Lite (WebKit, test) in that order (1.6.2: Standard is called Chromium); what is in use now', t && t.v == 'chromium' && JSON.stringify(t.opts) == '["Native","Chromium","Lite (WebKit, test)"]' && !/Standard/.test(t.txt.replace('(before 1.6.2 it was called Standard)', '')) && /In use now: Lite \(WebKit\)/.test(t.txt) && /changes when the computer restarts/.test(t.txt), t);
  await q("(()=>{const s=document.querySelector('#eng57');s.value='webkit';s.dispatchEvent(new Event('change'));return 1})()"); await wait(1500);
  const c = await q("M.calls.filter(x=>/desktop\\/engine\\?/.test(x))"); t = await q("(()=>{const d=document.querySelector('.eng57');return {v:d.querySelector('#eng57').value,txt:d.innerText}})()");
  ok('3. choosing Lite saves it; it is used after the computer restarts', JSON.stringify(c) == '["POST desktop/engine?engine=webkit"]' && t.v == 'webkit', [c, t]);
  await q("(()=>{M.now='chromium';document.querySelectorAll('.eng57').forEach(e=>e.remove());enginePanel57([...document.querySelectorAll('.win')].at(-1).querySelector('.eng57')?.parentElement||document.querySelector('#sdp').closest('div').parentElement);return 1})()"); await wait(800);
  t = await q("document.querySelector('.eng57 .engnow').textContent");
  ok('4. chosen but not yet in use: it says the change comes with the next restart (nothing restarts now)', /In use now: Chromium\. Lite \(WebKit\) is used after the computer restarts/.test(t) && !(await q("M.calls.some(x=>/apply/.test(x))")), t);
  await q("(()=>{M.gaveUp='2026-11-10T21:59:00Z it closed 3 times in a row as it started';M.choice='chromium';document.querySelectorAll('.eng57').forEach(e=>e.remove());enginePanel57(document.querySelector('#sdp').closest('div').parentElement);return 1})()"); await wait(800);
  t = await q("document.querySelector('.eng57 .engnow').textContent");
  ok('4b. Lite given up by the session: Settings says when and why, and that choosing it again tries once more', /Lite was turned off on .+ because it closed 3 times in a row as it started\. Choose it again/.test(t), t);
  // 1.5.9 (plan Part 12): Native (test), the native desktop engine's prototype, with Lite's safeguards
  await q("(()=>{M.gaveUp='2026-11-14T10:00:00Z no answer from it in 90 s (Native)';M.choice='chromium';document.querySelectorAll('.eng57').forEach(e=>e.remove());enginePanel57(document.querySelector('#sdp').closest('div').parentElement);return 1})()"); await wait(800);
  t = await q("document.querySelector('.eng57 .engnow').textContent");
  ok('4c. 1.5.9: Native given up by the session: Settings names Native, when and why', /Native was turned off on .+ because no answer from it in 90 s\. Choose it again/.test(t) && !/\(Native\)/.test(t), t);
  await q("(()=>{M.gaveUp='';M.calls.length=0;M.choice='chromium';document.querySelectorAll('.eng57').forEach(e=>e.remove());enginePanel57(document.querySelector('#sdp').closest('div').parentElement);return 1})()"); await wait(800);
  await q("(()=>{const s=document.querySelector('#eng57');s.value='native';s.dispatchEvent(new Event('change'));return 1})()"); await wait(1500);
  ok('4d. 1.5.9: choosing Native saves it, for the next restart', JSON.stringify(await q("M.calls.filter(x=>/desktop\\/engine\\?/.test(x))")) == '["POST desktop/engine?engine=native"]' && /Native is used after the computer restarts/.test(await q("document.querySelector('.eng57 .engnow').textContent")), await q("[M.calls,document.querySelector('.eng57 .engnow').textContent]"));
  await q("(()=>{M.navail=false;M.choice='chromium';document.querySelectorAll('.eng57').forEach(e=>e.remove());enginePanel57(document.querySelector('#sdp').closest('div').parentElement);return 1})()"); await wait(800);
  const o3 = await q("(()=>{const o=document.querySelector('#eng57 option[value=native]');return {d:o.disabled,t:o.textContent}})()");
  ok('4e. 1.5.9: a Rudolf OS without rudolf-native: Native cannot be chosen, and it says why', o3.d && /update Rudolf OS first/.test(o3.t), o3);
  await q("M.navail=true;M.choice='chromium'");
  await q("M.gaveUp=''");
  await q("(()=>{M.avail=false;M.choice='chromium';document.querySelectorAll('.eng57').forEach(e=>e.remove());enginePanel57(document.querySelector('#sdp').closest('div').parentElement);return 1})()"); await wait(800);
  const o2 = await q("(()=>{const o=document.querySelector('#eng57 option[value=webkit]');return {d:o.disabled,t:o.textContent}})()");
  ok('4b. a Rudolf OS without the Lite engine (before this update): Lite cannot be chosen, and it says why', o2.d && /update Rudolf OS first/.test(o2.t), o2);
  // 1.6.0 (plan Part 12, "Becoming the default"): a computer updated on Standard is offered the native desktop once
  await q("(()=>{M.calls.length=0;M.offer=true;M.choice='chromium';wins.slice().forEach(w=>w.close());return 1})()"); await q("engineOffer60()"); await wait(800);
  let nt = await q("(()=>{const l=ld(NCK(),[]);return l.filter(n=>/new desktop/.test(n.t)).map(n=>n.t+' | '+n.b)})()");
  ok('4f. 1.6.0: Chromium after an update: the native desktop offered once, in a notification ("uses less memory and starts faster", back to Chromium), the offer kept as made', nt.length == 1 && /Rudolf OS's new desktop uses less memory and starts faster/.test(nt[0]) && /go back to Chromium there/.test(nt[0]) && !/Standard/.test(nt[0]) && JSON.stringify(await q("M.calls.filter(x=>/POST desktop\\/engine/.test(x))")) == '["POST desktop/engine?offered=1"]', [nt, await q('M.calls')]);
  await q("(()=>{const t=[...document.querySelectorAll('#ntoasts .ntoast')].find(x=>/new desktop/.test(x.textContent));t&&t.click();return 1})()"); await wait(1500);
  ok('4g. ...its click opens Settings at the desktop engine', await q("!!document.querySelector('.win .eng57')"));
  await q("engineOffer60()"); await wait(800); nt = await q("ld(NCK(),[]).filter(n=>/new desktop/.test(n.t)).length");
  ok('4h. ...and only once', nt == 1, nt);
  await q("(()=>{M.offer=true;USER.r='user';return 1})()"); await q("engineOffer60()"); await wait(800); nt = await q("ld(NCK(),[]).filter(n=>/new desktop/.test(n.t)).length");
  ok('4i. ...never to an account that cannot change it (not an administrator)', nt == 1, nt); await q("(()=>{USER.r='admin';M.offer=false;return 1})()");
  await q("M.calls.length=0;shellOffer()"); await wait(1500);
  ok('6. 1.5.7: the Lite desktop never offers the shell\'s restart ("Real browser tabs are ready": a loop on the Vivobook)', !(await q("M.calls.some(x=>/shell\\/switch/.test(x))||!!document.querySelector('.rmodal h3')&&/Real browser tabs/.test(document.querySelector('.rmodal h3').textContent)")), await q('M.calls'));
  const sel = await q("(()=>{document.documentElement.classList.add('dark');const w=document.createElement('div');w.className='win';w.innerHTML=ttUi`<div class='body'><select id='zz57'><option>English</option></select></div>`;document.body.appendChild(w);const c=getComputedStyle(document.getElementById('zz57'));const r={webkit:document.documentElement.classList.contains('webkit'),app:c.appearance||c.webkitAppearance,bg:c.backgroundColor,fg:c.color,img:c.backgroundImage.slice(0,20)};w.remove();document.documentElement.classList.remove('dark');return r})()");
  ok('8. 1.5.7: in the Lite desktop, dropdowns are drawn by the page with the dark theme\'s colours (WebKit drew them white, with light text)', sel.webkit && sel.app == 'none' && sel.bg == 'rgb(11, 18, 32)' && sel.fg == 'rgb(226, 232, 240)' && /^url\(/.test(sel.img), sel);
  ok('no page error (WebKit)', !errs.length, errs);
  await p.close(); ({p, errs} = await page('chromium'));
  ok('5. desktop in Chromium: only the sign-in sites go to the browser window, as before', await p.evaluate("webWants('https://accounts.google.com/')&&!webWants('https://example.com/a')"));
  await p.evaluate("(()=>{svj('bd95setup',1);const o=document.getElementById('oobe');o&&o.remove();return 1})()");   // (1.6.3: not before Rudolf OS is set up)
  await p.evaluate("M.calls.length=0;shellOffer()"); await wait(1500);
  ok('7. ...the Chromium desktop, once Rudolf OS is set up, still does, once', await p.evaluate("M.calls.some(x=>/POST shell\\/switch/.test(x))"), await p.evaluate('M.calls'));
  ok('9. ...and in Chromium they are left as they were', await p.evaluate("!document.documentElement.classList.contains('webkit')&&(()=>{const e=document.createElement('select');document.body.appendChild(e);const a=getComputedStyle(e).appearance;e.remove();return a!='none'})()"));
  ok('no page error (Chromium)', !errs.length, errs);
  await b.close(); srv.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
