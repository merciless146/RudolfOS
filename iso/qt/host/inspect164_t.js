#!/usr/bin/env node
/* Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 6, item 2): Inspect on Chromium -- the developer tools for ONE of Oracle's tabs, opened by
   rudolf-launch over its private pipe (Target.openDevTools), asked for by the real shell (iso/shell/shell.js's op "inspect").
   The plan's first step is the first case: that DevTools' own front end opens for a Controlled Frame's target over the pipe, in
   a window of its own, and shows that tab's page. Then what must never happen.
   The real shell, built here as an Isolated Web App with a throwaway test key (mkiwa.py), its desktop address moved to a stand-in
   desktop page this file serves (it opens the tabs and asks the shell what the test says, from /cmd), and rudolf-launch built from
   iso/sys/rudolf-launch.c, in both of its ways: the Chromium desktop's (rudolf-launch ID CHROME ...) and Native's Oracle
   (rudolf-launch --oracle CONTROL ID CHROME ...), then a Tor window's (--oracle, #...tor=1, Tor's proxy on its command line) and
   the encrypted setting's (#...enc=1). The test looks on through a debugging port of its own (127.0.0.1:8631, this test's
   Chromium only: Rudolf OS's never has one).
   Two tabs show the SAME address (/same.html): the server numbers each load, so the tools are known to show the right one.
     node inspect164_t.js [CHROME] [MODES]      (DISPLAY set: xvfb-run; CHROME: Playwright's by default; MODES: desk,native,tor,enc)
   Prints PASS/FAIL per check and exits 1 on any FAIL. */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), http = require('http');
const CHROME = process.argv[2] && process.argv[2] != '-' ? process.argv[2] : require('playwright').chromium.executablePath();
const MODES = (process.argv[3] || 'desk,native,tor,enc').split(',');
const REPO = path.resolve(__dirname, '../../..'), wait = ms => new Promise(r => setTimeout(r, ms));
const PORT = 8632, DBG = 8631, SITE = 8633;   /* (the sites on a port of their own: rudolf-launch takes all of the desktop's origin for the desktop) */
const T = fs.mkdtempSync(path.join(/\/snap\//.test(CHROME) ? os.homedir() : os.tmpdir(), 'inspect164-'));   /* (the snap sees no /tmp of ours) */
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++ };
const LAUNCH = path.join(T, 'rudolf-launch'); cp.execFileSync('gcc', ['-O2', '-w', '-o', LAUNCH, path.join(REPO, 'iso/sys/rudolf-launch.c')]);
// the real shell, its desktop at the test's address
const app = path.join(T, 'shell'); cp.execFileSync('cp', ['-a', path.join(REPO, 'iso/shell'), app]);
const sj = path.join(app, 'shell.js'); fs.writeFileSync(sj, fs.readFileSync(sj, 'utf8').replace(/http:\/\/127\.0\.0\.1:8080/g, 'http://127.0.0.1:' + PORT));
const key = path.join(T, 'test.key');
const id = cp.execFileSync('python3', [path.join(REPO, 'iso/systools/mkiwa.py'), 'key', key]).toString().trim().split(/\s/)[0];
const swbn = path.join(T, 'shell.swbn'); cp.execFileSync('python3', [path.join(REPO, 'iso/systools/mkiwa.py'), 'build', app, swbn, key]);

/* the server: the stand-in desktop (/), the sites (/same.html numbered, /other.html), the test's commands (/cmd) and answers (/res) */
let n = 0, cmds = [], res = [], caps = null;
const DESK = `<!doctype html><meta charset="utf-8"><title>desk</title><body style="background:#345">desk<script>
let S=null;addEventListener('message',e=>{const m=e.data;if(!m)return;
 if(m.rudolfShell=='hello'&&e.source){S=e.source;S.postMessage({rudolfShell:'ready'},'*');fetch('/caps',{method:'POST',body:JSON.stringify(m.caps||[])});return}
 if(m.rudolfShell=='tabev'&&(m.ev=='inspect'||(m.ev=='keys'&&m.k=='insp')))fetch('/res',{method:'POST',body:JSON.stringify(m)})});
setInterval(async()=>{if(!S)return;const c=await fetch('/cmd').then(r=>r.json()).catch(()=>null);for(const m of c||[])S.postMessage(Object.assign({rudolfShell:'tab'},m),'*')},200);
</script>`;
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'); let body = ''; q.on('data', d => body += d);
  q.on('end', () => {
    if (u.pathname == '/caps') { try { caps = JSON.parse(body) } catch (e) {} r.end('ok'); return }
    if (u.pathname == '/res') { try { res.push(JSON.parse(body)) } catch (e) {} r.end('ok'); return }
    if (u.pathname == '/cmd') { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(cmds.splice(0))); return }
    if (u.pathname == '/same.html') { n++; r.setHeader('cache-control', 'no-store'); r.setHeader('content-type', 'text/html');
      r.end(`<!doctype html><title>same</title><h1>load ${n}</h1><script>window.mark=location.hash.slice(1);window.__rudolfInspect='0123456789abcdef0123456789abcdef'</script>`); return }
    if (u.pathname == '/other.html') { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><title>other</title>other<script>window.mark="other"</script>'); return }
    r.setHeader('content-type', 'text/html'); r.end(DESK);
  });
});
srv.listen(PORT, '127.0.0.1'); const srv2 = http.createServer(srv.listeners('request')[0]).listen(SITE, '127.0.0.1');

/* the test's own view: the debugging port */
let ws = null, wid = 0; const pend = new Map(), evs = [];
async function connect() {
  for (let i = 0; i < 100; i++) { try { const v = await fetch(`http://127.0.0.1:${DBG}/json/version`).then(r => r.json()); ws = new WebSocket(v.webSocketDebuggerUrl); break } catch (e) { await wait(200) } }
  if (!ws) throw new Error('no debugging port');
  await new Promise((y, f) => { ws.onopen = y; ws.onerror = f });
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } else evs.push(m) };
}
const send = (method, params = {}, sessionId) => new Promise(r => { const i = ++wid; pend.set(i, r); ws.send(JSON.stringify({id: i, method, params, sessionId})) });
const targets = async () => (await send('Target.getTargets')).result.targetInfos;
async function evalIn(targetId, expr) {
  const a = await send('Target.attachToTarget', {targetId, flatten: true}); const s = a.result && a.result.sessionId; if (!s) return undefined;
  const v = await send('Runtime.evaluate', {expression: expr, returnByValue: true, awaitPromise: true}, s);
  await send('Target.detachFromTarget', {sessionId: s}); return v.result && v.result.result ? v.result.result.value : undefined;
}
/* what a DevTools window shows: its inspected page's address and that page's own window.mark, asked through the front end itself */
const FRONT = `(async()=>{try{const SDK=await import('./core/sdk/sdk.js');for(let i=0;i<40;i++){const pt=SDK.TargetManager.TargetManager.instance().primaryPageTarget();
 const rm=pt&&pt.model(SDK.RuntimeModel.RuntimeModel),ec=rm&&rm.defaultExecutionContext();if(ec){const v=await ec.evaluate({expression:'String(window.mark)+" "+location.href+" "+typeof rudolfInspect'},false,false);return pt.type()+' '+(v.object&&v.object.value)}
 await new Promise(r=>setTimeout(r,250))}return 'no page'}catch(e){return 'ERR '+e}})()`;
const devtools = async () => (await targets()).filter(t => t.type == 'page' && t.url.startsWith('devtools://'));
async function waitDev(count, ms) { const t0 = Date.now(); let d = []; while (Date.now() - t0 < ms) { d = await devtools(); if (d.length >= count) break; await wait(250) } return d }
async function waitRes(pred, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { const i = res.findIndex(pred); if (i >= 0) return res.splice(i, 1)[0]; await wait(150) } return null }

const FLAGS = ['--no-first-run', '--no-default-browser-check', '--noerrdialogs', '--password-store=basic', '--window-size=1280,800',
  '--enable-features=IsolatedWebApps,IsolatedWebAppDevMode', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--install-isolated-web-app-from-file=' + swbn, '--remote-debugging-port=' + DBG].concat(process.getuid && process.getuid() == 0 || !/\/snap\//.test(CHROME) ? ['--no-sandbox'] : []);
async function session(mode) {
  console.log(`--- ${mode}`);
  n = 0; res = []; cmds = []; caps = null;
  const prof = fs.mkdtempSync(path.join(T, 'prof-')), env = Object.assign({}, process.env, require('./fixtures/chromehome.js')(T), {RUDOLF_FC_DESK: 'http://127.0.0.1:' + PORT, RUDOLF_TABMEM_DIR: T, RUDOLF_PORTAL_DIR: T});
  for (const k of ['http_proxy', 'https_proxy', 'HTTP_PROXY', 'HTTPS_PROXY', 'no_proxy', 'NO_PROXY']) delete env[k];
  const extra = mode == 'tor' ? ['--proxy-server=socks5://127.0.0.1:9050', '--proxy-bypass-list=127.0.0.1'] : [];
  let p, ctl = '';
  if (mode == 'desk') p = cp.spawn(LAUNCH, [id, CHROME, '--user-data-dir=' + prof, ...FLAGS], {env, stdio: ['ignore', 'ignore', 'pipe']});
  else { ctl = path.join(T, 'ctl-' + mode); cp.execFileSync('mkfifo', [ctl]); p = cp.spawn(LAUNCH, ['--oracle', ctl, id, CHROME, '--user-data-dir=' + prof, ...FLAGS, ...extra], {env, stdio: ['ignore', 'ignore', 'pipe']}) }
  let err = ''; p.stderr.on('data', d => err += d);
  try {
    if (ctl) { const line = `open 1280 800 0 0 app=browser${mode == 'tor' ? '&tor=1' : mode == 'enc' ? '&enc=1' : ''}\n`; let sent = false;
      for (let i = 0; i < 100 && !sent; i++) { try { const fd = fs.openSync(ctl, fs.constants.O_WRONLY | fs.constants.O_NONBLOCK); fs.writeSync(fd, line); fs.closeSync(fd); sent = true } catch (e) { await wait(200) } } }
    await connect();
    { const t0 = Date.now(); while (!caps && Date.now() - t0 < 60000) await wait(200) }
    ok(!!caps, `${mode}: the shell came up and greeted the desktop`);
    if (!caps) return;
    const no = mode == 'tor' || mode == 'enc';
    ok(no ? !caps.includes('inspect') : caps.includes('inspect'), `${mode}: the shell ${no ? 'does not offer' : 'offers'} Inspect (caps ${JSON.stringify(caps)})`);
    // the tabs: two of one address (the server numbers them 1 and 2), Guest's, a sign-in window's
    cmds.push({op: 'open', tid: 't1', part: 'a1', url: `http://127.0.0.1:${SITE}/same.html#t1`}); await wait(2500);
    cmds.push({op: 'open', tid: 't2', part: 'a1', url: `http://127.0.0.1:${SITE}/same.html#t2`}); await wait(2500);
    cmds.push({op: 'open', tid: 'tg', part: 'priv-gtest1', url: `http://127.0.0.1:${SITE}/other.html`}, {op: 'open', tid: 'ts', part: 'priv-signin-abcd', url: `http://127.0.0.1:${SITE}/other.html`});
    for (const t of ['t1', 't2', 'tg', 'ts']) cmds.push({op: 'place', tid: t, r: [10, 10, 600, 400], vis: null, z: 0});
    await wait(3000);
    const tl = await targets(), wv = tl.filter(t => t.type == 'webview'), shellT = tl.filter(t => t.url.startsWith('isolated-app://'));
    ok(wv.filter(t => /\/same\.html#t[12]$/.test(t.url)).length == 2, `${mode}: two tabs at the same address (its #part apart)`);
    // nothing but the shell's own page has the binding
    const desk = wv.find(t => t.url.startsWith(`http://127.0.0.1:${PORT}/`));
    const sameT = wv.filter(t => /\/same\.html#/.test(t.url));
    const bShell = shellT.length ? await evalIn(shellT[0].targetId, 'typeof rudolfInspect') : '';
    const bDesk = desk ? await evalIn(desk.targetId, 'typeof rudolfInspect') : '';
    const bSite = sameT.length ? await evalIn(sameT[0].targetId, 'typeof rudolfInspect') : '';
    ok(bShell == 'function' && bDesk == 'undefined' && bSite == 'undefined', `${mode}: rudolfInspect is the shell's alone (shell ${bShell}, desktop ${bDesk}, website ${bSite})`);
    if (no) {
      cmds.push({op: 'inspect', tid: 't2', id: 1}); const r = await waitRes(x => x.ev == 'inspect' && x.id == 1, 8000);
      ok(r && !r.ok && r.why == 'refused', `${mode}: the shell refuses Inspect here (${JSON.stringify(r)})`);
      if (mode == 'tor' && shellT.length) {   // and rudolf-launch, even if a shell asked: a Tor window's Chromium never
        await evalIn(shellT[0].targetId, "rudolfInspect('0123456789abcdef0123456789abcdef'),1"); await wait(2500);
        ok(/refused \(a Tor window's Chromium\)/.test(err), `tor: rudolf-launch refuses a Tor window's Chromium too`);
      }
      ok((await waitDev(1, 2500)).length == 0, `${mode}: no developer tools opened`);
      return;
    }
    // 1. the first step: the tools for t2 (load 2), over the pipe, in a window of their own
    cmds.push({op: 'inspect', tid: 't2', id: 1}); let r = await waitRes(x => x.ev == 'inspect' && x.id == 1, 8000);
    ok(r && r.ok, `${mode}: the shell asked rudolf-launch (${JSON.stringify(r)})`);
    let d = await waitDev(1, 10000);
    ok(d.length == 1, `${mode}: one DevTools window opened (${d.map(x => x.title).join(' | ')})`);
    if (d.length) { const v = String(await evalIn(d[0].targetId, FRONT)); ok(/^\S+ t2 http:\/\/127\.0\.0\.1:\d+\/same\.html#t2 undefined$/.test(v), `${mode}: it shows tab t2's own page, not t1's nor the desktop's (${v})`) }
    // 2. the other tab of the same address: a second window, load 1
    cmds.push({op: 'inspect', tid: 't1', id: 2}); r = await waitRes(x => x.ev == 'inspect' && x.id == 2, 8000);
    d = await waitDev(2, 10000);
    const shown = []; for (const x of d) shown.push(String(await evalIn(x.targetId, FRONT)).split(' ')[1]);
    ok(d.length == 2 && shown.sort().join(',') == 't1,t2', `${mode}: t1 gets its own window (pages shown: ${shown})`);
    // 3. never Guest's tab nor a sign-in window's
    cmds.push({op: 'inspect', tid: 'tg', id: 3}, {op: 'inspect', tid: 'ts', id: 4});
    const rg = await waitRes(x => x.ev == 'inspect' && x.id == 3, 8000), rs = await waitRes(x => x.ev == 'inspect' && x.id == 4, 8000);
    ok(rg && !rg.ok && rs && !rs.ok, `${mode}: Guest's and a sign-in window's tabs are refused (${JSON.stringify([rg, rs])})`);
    // 4. a word no tab's shell world holds (a page's own window.__rudolfInspect holds this one: the page's world is not the shell's)
    const before = err.length;
    await evalIn(shellT[0].targetId, "rudolfInspect('0123456789abcdef0123456789abcdef'),1"); await wait(6500);
    ok((await devtools()).length == 2 && /no tab of that window holds the word/.test(err.slice(before)), `${mode}: a word set by the page itself opens nothing`);
    // 5. a word is used once; and only a word of the shell's form
    await evalIn(shellT[0].targetId, "rudolfInspect('../../x'),1"); await wait(800);
    ok(/refused \(not a word of the shell's\)/.test(err.slice(before)), `${mode}: anything else than a word is refused`);
    // 6. F12 and Ctrl+Shift+I in a website say "insp" to the desktop (Oracle decides) and open nothing of Chromium's own
    cmds.push({op: 'focus', tid: sameT[0].url.slice(-2)}); await wait(1200);   /* (the keyboard to that tab first, as a click gives it) */
    const s2 = (await send('Target.attachToTarget', {targetId: sameT[0].targetId, flatten: true})).result.sessionId;
    for (const [k, code, mods] of [['F12', 'F12', 0], ['I', 'KeyI', 10]]) {
      await send('Input.dispatchKeyEvent', {type: 'rawKeyDown', key: k, code, modifiers: mods, windowsVirtualKeyCode: k == 'F12' ? 123 : 73}, s2);
      await send('Input.dispatchKeyEvent', {type: 'keyUp', key: k, code, modifiers: mods, windowsVirtualKeyCode: k == 'F12' ? 123 : 73}, s2);
    }
    await wait(1500);
    const keys = res.filter(x => x.ev == 'keys' && x.k == 'insp').length;
    ok(keys == 2 && (await devtools()).length == 2, `${mode}: F12 and Ctrl+Shift+I reach Oracle as "insp" (${keys}) and open nothing by themselves`);
    // 7. the desktop's own page never: a word in its world is not looked for (rudolf-launch passes the desktop's target by)
    //    (the test gives the desktop's page a world named as the shell's, with a word in it, which no page can do: rudolf-launch
    //    still never looks at the desktop's page)
    const ds = (await send('Target.attachToTarget', {targetId: desk.targetId, flatten: true})).result.sessionId;
    const iw = await send('Page.createIsolatedWorld', {frameId: desk.targetId, worldName: 'isolated-app://' + id}, ds);
    await send('Runtime.evaluate', {expression: "window.__rudolfInspect='fedcba9876543210fedcba9876543210'", contextId: iw.result && iw.result.executionContextId}, ds);
    const b7 = err.length;
    await evalIn(shellT[0].targetId, "rudolfInspect('fedcba9876543210fedcba9876543210'),1"); await wait(6500);
    ok(iw.result && (await devtools()).length == 2 && /no tab of that window holds the word/.test(err.slice(b7)), `${mode}: the desktop's own page is never inspected, even holding the word`);
  } catch (e) { ok(false, `${mode}: ${e && e.stack || e}`) } finally {
    try { ws && ws.close() } catch (e) {} ws = null;
    p.kill('SIGTERM'); await new Promise(r => { p.on('exit', r); setTimeout(r, 15000) }); await wait(800);
    if (process.env.IN_ERR) fs.writeFileSync(process.env.IN_ERR + '-' + mode, err);
    if (fails) console.log(err.split('\n').filter(l => /rudolf-launch|launch [<>]/.test(l) && /rudolfInspect|isolated-app|Inspect|attachToTarget/.test(l)).slice(-25).map(l => l.slice(0, 300)).join('\n'));
  }
}
(async () => {
  for (const m of MODES) await session(m);
  srv.close(); srv2.close(); fs.rmSync(T, {recursive: true, force: true});
  console.log(fails ? `FAIL ${fails}` : 'PASS all'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1) });
