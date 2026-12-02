// 1.6.3 (docs/plan-1.6.3.md Part 20, item 3c): what runs code the desktop did not write, under the page's strict policy ENFORCED
// (no 'unsafe-inline', no 'unsafe-eval': only the page's own scripts, by hash). Blitzen's sandbox (JavaScript and Lua), the
// preview of a page Blitzen wrote and a .RAPP app each run in a frame served with its own policy (www/lib/blzbox-run.html,
// blzbox-page.html, rapp-frame.html), sandboxed (no origin), served as rudolfd serves them: they run, they still cannot reach the
// network or the desktop, and the desktop's policy reports nothing. The native apps' page reads a module's names it loads late
// through the module's own closures, not eval (oapage61.py). Run in Chromium.   node csp163c_t.js [CHROME]   (build the page first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const hs = h => (/<meta name="rudolf-script-hashes" content="([^"]*)">/.exec(h) || [, ''])[1];
// (rudolfd.c CSP_STRICT, enforced, with the page's hashes)
const POL = h => "script-src 'self' 'wasm-unsafe-eval' blob: " + hs(h) + "; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; " +
  "form-action 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data: blob:; worker-src 'self' blob:; report-uri /r";
const BOOT = '<head><script type="application/json" id="rudolfd-boot">{"token":"t","base":"","boot":"uefi","media":"disk","live":0,"recovery":0,"engine":"chromium"}</script>';
const page = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const oaf = fs.readdirSync(path.join(WWW, 'a')).filter(f => /\.html$/.test(f) && /window\.__OAPAGE=1/.test(fs.readFileSync(path.join(WWW, 'a', f), 'utf8')))[0];
const oapage = oaf ? fs.readFileSync(path.join(WWW, 'a', oaf), 'utf8') : '';
// (rudolfd.c serve_fd_as: the frames that run others' code served with the sandbox)
const SBX = {'/lib/blzbox-run.html': 'sandbox allow-scripts', '/lib/blzbox-page.html': 'sandbox allow-scripts', '/lib/rapp-frame.html': 'sandbox allow-scripts allow-forms allow-modals'};   // (rapp-frame.html: its closed policy is its own <meta>, item 6)
const reps = [], leaks = [];
const srv = http.createServer((q, s) => { const [u, qs] = q.url.split('?'); let b = '';
  q.on('data', d => b += d); q.on('end', () => {
    if (u == '/r') { try { reps.push(JSON.parse(b)['csp-report']) } catch (e) {} s.writeHead(204); return s.end() }
    if (u.startsWith('/leak')) { leaks.push(u); s.writeHead(200, {'access-control-allow-origin': '*'}); return s.end('x') }
    if (u == '/') { const h = /(^|&)oa=/.test(qs || '') ? oapage : page; s.writeHead(200, {'content-type': 'text/html', 'content-security-policy': POL(h)}); return s.end(h.replace('<head>', BOOT)) }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000); s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
    const f = path.join(WWW, u); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) {
      const hd = {'content-type': /\.html$/.test(f) ? 'text/html; charset=utf-8' : /\.js$/.test(f) ? 'text/javascript' : 'application/octet-stream'};
      if (SBX[u]) { hd['content-security-policy'] = SBX[u]; hd['access-control-allow-origin'] = '*' }
      s.writeHead(200, hd); return s.end(fs.readFileSync(f)) }
    s.writeHead(404); s.end() }) }).listen(8609, '127.0.0.1');
const O = 'http://127.0.0.1:8609';
const rp = () => reps.splice(0).map(r => [r['effective-directive'], r['blocked-uri'], r['line-number'], (r['script-sample'] || '').slice(0, 50)]);
(async () => {
  ok('0. the three frames are there', Object.keys(SBX).every(u => fs.existsSync(path.join(WWW, u))) && !!oaf, Object.keys(SBX));
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage();
  const cons = []; p.on('console', m => cons.push(m.text()));
  await p.goto(O + '/');
  const up = await p.waitForFunction(() => typeof blzRunJSBox == 'function' && window.RUDOLFD && RUDOLFD.token == 't', null, {timeout: 30000}).then(() => 1, () => 0);
  ok('1. the page starts under the enforced policy', up);
  await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); ACCTS = [{n: 'Ann', r: 'admin', h: 'x'}]; USER = ACCTS[0] });
  await p.waitForTimeout(500); rp();
  // ---- Blitzen's JavaScript
  const js = await p.evaluate(() => blzRunJSBox('console.log(6*7); console.log(typeof document, typeof parent)'));
  ok('2. Blitzen\'s JavaScript runs in its sandbox (eval in its worker, under the frame\'s own policy)', js && js.code == 0 && /^42\nundefined undefined/.test(js.out), js);
  const fr = await p.evaluate(() => { const f = [...document.querySelectorAll('iframe')].find(x => /blzbox/.test(x.className)); return f ? null : 'gone' });
  ok('2. ...its frame is gone after the run', fr == 'gone', fr);
  const net = await p.evaluate(O => blzRunJSBox(`try{await fetch('${O}/leak-fetch')}catch(e){console.log('blocked')} try{new Worker('data:text/javascript,1');console.log('worker')}catch(e){console.log('no worker')}`), O);
  ok('3. ...and still reaches nothing (fetch refused by its policy)', /blocked/.test(net.out) && !leaks.length, [net, leaks]);
  const tok = await p.evaluate(() => blzRunJSBox('try{console.log(String(self.RUDOLFD&&RUDOLFD.token))}catch(e){console.log("none")}'));
  ok('3. ...no token there', !/\bt\b/.test(tok.out.replace(/undefined/, '')), tok);
  // ---- Blitzen's Lua
  const lua = await p.evaluate(() => blzRunLuaBox('print(6*7)', {auto: true}));
  ok('4. Blitzen\'s Lua runs in its sandbox (Fengari read with eval in the worker)', lua && lua.ok && /42/.test(lua.out), lua);
  ok('4. ...nothing reported by the desktop\'s policy', !reps.length, rp());
  // ---- the preview of a page Blitzen wrote
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await p.evaluate(([png, O]) => blzBoxPreview(`<p id=x>preview</p><img id=i src="${png}"><img src="${O}/leak-img"><script>document.getElementById('x').textContent='ran '+(1+1);fetch('${O}/leak-pfetch').catch(()=>0)<\/script>`), [png, O]);
  await p.waitForTimeout(1500);
  const pf = p.frames().find(f => f.parentFrame() && f.parentFrame().parentFrame() && /srcdoc/.test(f.url()));
  const pv = pf ? await pf.evaluate(() => [document.getElementById('x').textContent, document.getElementById('i').naturalWidth, origin]).catch(e => String(e)) : null;
  ok('5. Blitzen\'s page runs in its preview: its script, a data: picture, no origin', pv && pv[0] == 'ran 2' && pv[1] == 1 && pv[2] == 'null', pv);
  ok('5. ...and loads nothing from anywhere', !leaks.length, leaks);
  const outer = await p.evaluate(() => { const f = document.querySelector('iframe.blzbxpv'); return f && [f.getAttribute('sandbox'), f.getAttribute('src'), f.hasAttribute('srcdoc')] });
  ok('5. ...its frame is the served file, sandboxed', outer && outer[0] == 'allow-scripts' && /lib\/blzbox-page\.html$/.test(outer[1]) && !outer[2], outer);
  ok('5. ...nothing reported by the desktop\'s policy', !reps.length, rp());
  // ---- a .RAPP app (a preview: rappRunCode with no app)
  await p.evaluate(() => rappRunCode('Test app', `<b id=o>0</b><button id=k onclick="rudolf.user().then(u=>document.getElementById('o').textContent='u:'+u.name)">k</button><script>document.getElementById('o').textContent='1';window.EV=(0,eval)('2+2')<\/script>`, null));
  await p.waitForTimeout(1500);
  // (1.6.3 item 6: the app runs in a frame inside the served one, srcdoc, so that the frame's frame-src 'none' holds it)
  const af0 = p.frames().find(f => /rapp-frame\.html/.test(f.url())), af = af0 && af0.childFrames()[0];
  const a1 = af ? await af.evaluate(() => [document.getElementById('o').textContent, window.EV, origin, (() => { try { return parent.document ? 'reached' : 'no' } catch (e) { return 'no' } })()]).catch(e => String(e)) : null;
  ok('6. a .RAPP app runs in its own frame: its inline script and eval, under its own policy; no origin; not the desktop', a1 && a1[0] == '1' && a1[1] == 4 && a1[2] == 'null' && a1[3] == 'no', a1);
  if (af) await af.evaluate(() => document.getElementById('k').click()).catch(() => 0); await p.waitForTimeout(800);
  const a2 = af ? await af.evaluate(() => document.getElementById('o').textContent).catch(e => String(e)) : null;
  ok('7. ...its inline handler runs, and window.rudolf reaches the desktop through the bridge', a2 == 'u:Ann', a2);
  ok('7. ...nothing reported by the desktop\'s policy', !reps.length, rp());
  await p.close();
  // ---- the native apps' page: a module's let/const/class names read when it is loaded late
  const q = await b.newPage(); await q.goto(O + '/?oa=1#app=x');
  const oaUp = await q.waitForFunction(() => window.__OAPAGE && typeof __OAM == 'object', null, {timeout: 30000}).then(() => 1, () => 0);
  ok('8. the native apps\' page starts under the enforced policy (its own hashes)', oaUp);
  const lz = oaUp ? await q.evaluate(() => { const m = Object.keys(__OAM).find(k => __OAM[k].v.length && !__OAD[k]); if (!m) return null; const v = __OAM[m].v[0];
    let val; try { val = globalThis[v] } catch (e) { return [m, v, 'threw ' + e] } return [m, v, typeof val, !!__OAD[m]] }) : null;
  ok('8. ...a late module\'s name read through its own closure, no eval (the module itself listed by hash)', lz && lz[2] != 'undefined' && !/threw/.test(lz[2]) && lz[3], lz);
  await q.waitForTimeout(400);
  ok('8. ...nothing reported', !reps.length, rp());
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
