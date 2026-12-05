// 1.6.3 (the owner: on Native, gh auth login's page (github.com/login/device) and "Sign in with Google" from a site in
// Oracle opened in a plain Chromium window, with Chromium's own tab strip and address bar: "a regular occurrence for a
// while"): the page sent the sites that sign in, and every window.open pop-up, to the 1.2 browser window (web25.js),
// and stepped aside only for Oracle's own real tabs, which the native desktop's pages never have although its Oracle is
// Rudolf's Chromium with real tabs. On Native they open in Oracle now; Lite (WebKit without real tabs) keeps the browser
// window, and Chromium mode is unchanged.   node nativesignin163_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
const srv = http.createServer((q, s) => { s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }).listen(8343, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const page = async (engine, tabs) => { const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(([engine, tabs]) => {
      window.RUDOLFD = {token: 'x', base: '', boot: 'uefi', media: 'disk', live: 0, recovery: 0, engine};
      window.M = {calls: []};
      const f0 = window.fetch;
      window.fetch = (u, o) => { u = String(u); const q = new URL(u, location.href);
        if (q.pathname.startsWith('/api/')) { M.calls.push(((o && o.method) || 'GET') + ' ' + q.pathname.slice(5) + q.search);
          return Promise.resolve(new Response(JSON.stringify({ok: true, running: false, shown: false, items: [], apps: [], windows: []}), {status: 200, headers: {'content-type': 'application/json'}})) }
        return f0(u, o) };
      window.__shellTabs = !!tabs;
    }, [engine, tabs]);
    await p.goto('http://127.0.0.1:8343/'); await p.waitForFunction(() => typeof webOpen == 'function' && typeof browser == 'function', null, {timeout: 30000});
    await p.evaluate(() => { svj('bd95setup', 1); ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); if (o) o.remove() }); wins.slice().forEach(w => w.close());
      if (window.__shellTabs) { SHELL = window; SHELL_CAPS = ['tabs'] } });
    return {p, errs} };
  // what the page shows: the Oracle windows it opened, each with its address bar, and what it asked rudolfd for
  const opened = p => p.evaluate("wins.map(w=>[w.tb&&w.tb.title,(w.body&&w.body.querySelector('.ad')||{}).value])");
  const webCalls = p => p.evaluate("M.calls.filter(x=>/web\\/open/.test(x))");
  // the firewall check is this page's (fwCheck, base_v24.html): the test's machine is not on a network unless it says so
  const online = p => p.evaluate("window.__net=0");

  // ---- the native desktop: Oracle is Rudolf's Chromium with real tabs (its pages have no SHELL)
  let {p, errs} = await page('native', false);
  let q = s => p.evaluate(s);
  await online(p);
  ok('1. Native, no shell: a site that signs in asks for no browser window', !(await q("webWants('https://github.com/login/device')")) && !(await q("webWants('https://accounts.google.com/signin')")));
  ok('2. Native: the desktop\'s own address and other sites too, as before', !(await q("webWants('http://127.0.0.1:8080/')")) && !(await q("webWants('https://example.com/')")));
  await q("webOpen('https://github.com/login/device')"); await wait(400);
  ok('3. Native: gh auth login\'s page opens in Oracle (a window of its own), never in the 1.2 browser window', JSON.stringify(await opened(p)) == '[["Oracle","https://github.com/login/device"]]' && (await webCalls(p)).length == 0, [await opened(p), await webCalls(p)]);
  await q("(()=>{wins.slice().forEach(w=>w.close())})()");
  await q("(()=>{window.open('https://accounts.google.com/o/oauth2/auth?client=1')})()"); await wait(400);
  ok('4. Native: "Sign in with Google" from a site in Oracle (a pop-up) opens in Oracle too', JSON.stringify(await opened(p)) == '[["Oracle","https://accounts.google.com/o/oauth2/auth?client=1"]]' && (await webCalls(p)).length == 0, [await opened(p), await webCalls(p)]);
  await q("(()=>{wins.slice().forEach(w=>w.close());window.__net=1})()");   // (the page's firewall: no network, so it is not allowed out)
  await q("webOpen('https://accounts.google.com/signin')"); await wait(300);
  ok('5. Native: the firewall is still asked first: with no network, nothing opens (and it says so)', JSON.stringify(await opened(p)) == '[]' && (await q("[...document.querySelectorAll('*')].some(e=>/Blocked by the firewall|No network connection/.test(e.textContent||''))")), await opened(p));
  ok('6. Native: no page errors', !errs.length, errs);

  // ---- Lite: WebKit without real tabs keeps Chromium's browser window (unchanged)
  ({p, errs} = await page('webkit', false)); q = s => p.evaluate(s); await online(p);
  ok('7. Lite: every website asks for the browser window, as before', await q("webWants('https://example.com/')"));
  await q("webOpen('https://example.com/login')"); await wait(500);
  ok('8. Lite: a website opens in the browser window (rudolfd web/open), not in Oracle', JSON.stringify(await webCalls(p)) == '["POST web/open?url=https%3A%2F%2Fexample.com%2Flogin"]' && JSON.stringify(await opened(p)) == '[]', [await opened(p), await webCalls(p)]);
  ok('9. Lite: no page errors', !errs.length, errs);

  // ---- Chromium mode: with the shell's real tabs Oracle takes them (unchanged); without, the browser window
  ({p, errs} = await page('chromium', true)); q = s => p.evaluate(s); await online(p);
  ok('10. Chromium mode with the shell: rtOn, and a site that signs in opens in Oracle', (await q('rtOn()===true')) === true);
  await q("webOpen('https://github.com/login/device')"); await wait(400);
  ok('11. Chromium mode: ...in Oracle (unchanged)', JSON.stringify(await opened(p)) == '[["Oracle","https://github.com/login/device"]]' && (await webCalls(p)).length == 0, [await opened(p), await webCalls(p)]);
  ok('12. Chromium mode: no page errors', !errs.length, errs);
  ({p, errs} = await page('chromium', false)); q = s => p.evaluate(s); await online(p);
  await q("webOpen('https://github.com/login/device')"); await wait(500);
  ok('13. Chromium mode without the shell: the browser window, exactly as before', JSON.stringify(await webCalls(p)) == '["POST web/open?url=https%3A%2F%2Fgithub.com%2Flogin%2Fdevice"]' && JSON.stringify(await opened(p)) == '[]', [await opened(p), await webCalls(p)]);
  ok('14. Chromium mode: no page errors either', !errs.length, errs);
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
