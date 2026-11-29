// 1.6.3, fault N34 (the owner's Vivobook, 2026-11-29, beta 1.6.3.261129, Native desktop): Task Manager's "Check this computer" (its own
// page, #app=do-hwcheck: hwcheck30.js's dialog) closed by itself a few seconds into step 3, Network, with nothing in the native log.
// The one-app page took a page that had made no window 15 s after it opened for an app that did not open one, and closed it
// (oneapp59.js oaOpen); the check is a dialog, never a window. Here, in Chromium with a stand-in rudolfd and the native shell's message
// handler, the check is taken past 15 s into its Network step (a slow Wi-Fi scan, as the Vivobook's), must still be open, finish the
// step, and say each request in the native log (op "log"); its Stop closes the page then, with a reason (op "close", why).
// Another do-* page with neither window nor dialog still closes at 15 s, with its reason.   node hwcheckna163_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = +process.env.HWCNA_PORT || 8631;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const T = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff'};
const M = {calls: [], session: null};
const LS = "window.__rudolfLsFlush=()=>fetch('/api/lsync',{method:'POST',headers:{'X-Rudolf-Token':'t'},body:'{}'});";
const J = (s, o, c) => { s.writeHead(c || 200, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  q.on('data', () => {}); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};' + LS + '</script>')) }
    if (u.startsWith('/api/')) { M.calls.push(q.method + ' ' + u.slice(5));
      if (u == '/api/events/wait') return setTimeout(() => J(s, {ok: true, events: []}), 20000);
      if (u == '/api/desktop/session') return M.session ? J(s, M.session) : J(s, {ok: false, error: 'no native session'}, 404);
      // the Vivobook: one Wi-Fi adapter, no wired one; one sound card
      if (u == '/api/system') return J(s, {ok: true, net: 'wlan0 up 0 - - wifi rtw88_8821ce', audio: ' 0 [Generic]: HDA-Intel - HD-Audio Generic'});
      if (u == '/api/volume') return J(s, {ok: true, volume: 50, muted: false});
      // (a scan that takes a while, as a real one does)
      if (u == '/api/wifi/scan') return setTimeout(() => J(s, {ok: true, raw: 'SSID\tBSSID\tSIGNAL\tSECURITY\tFREQ\nA\t1\t70\tWPA2\t2412\nB\t2\t40\tWPA2\t5180'}), 4000);
      if (u == '/api/speedtest') return setTimeout(() => J(s, {ok: true, bytes: 10000000, ms: 2000}), 2000);
      if (u == '/api/disks') return J(s, {ok: true, disks: []});
      return J(s, {ok: true}) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
const URL0 = 'http://127.0.0.1:' + PORT + '/';
// the native shell's message handler (WebKit's window.webkit.messageHandlers.rudolfNative), each message kept
const NATIVE = "window.webkit={messageHandlers:{rudolfNative:{postMessage(m){(window.__posts=window.__posts||[]).push(JSON.parse(JSON.stringify(m)))}}}};";
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1100, height: 760}});
  const errs = []; const watch = p => p.on('pageerror', e => { if (/\boa[A-Z]|oneapp|ONEAPP|hwc/.test(e.stack || '')) errs.push(e.message) });
  let p = await ctx.newPage(); watch(p);
  await p.goto(URL0); await p.waitForFunction(() => typeof oaOpen == 'function' && typeof acctNew == 'function', null, {timeout: 30000});
  const acct = await p.evaluate(`(async()=>{svj('bd95setup',1);['oobe'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    const a=await acctNew('Ann','pw-one','admin');ACCTS=[a];window.__sys=1;saveUser();USER=a;await userLogin(a,'pw-one');fsFlush();await new Promise(r=>setTimeout(r,800));
    const hex=u=>[...new Uint8Array(u)].map(x=>x.toString(16).padStart(2,'0')).join('');
    return {id:a.id,pk:hex(await pbkBits('pw-one',a.ks,256)),fk:hex(FKRAW)}})()`);
  await p.close();
  ok('0. the account was made and signed in once', acct.fk && acct.fk.length == 64, acct);
  M.session = {ok: true, id: acct.id, n: 'Ann', r: 'admin', pk: acct.pk, fk: acct.fk};
  const open = async hash => { const pg = await ctx.newPage(); watch(pg); await pg.addInitScript(NATIVE);
    await pg.goto(URL0 + hash + '&w=7'); await pg.waitForFunction(() => typeof oaOpen == 'function', null, {timeout: 30000}); return pg };
  const posts = pg => pg.evaluate('window.__posts||[]');
  const closes = L => L.filter(m => m.op == 'close'), logs = L => L.filter(m => m.op == 'log').map(m => m.t);

  // Check this computer, as Task Manager's Hardware opens it on the native desktop
  p = await open('#app=do-hwcheck'); const t0 = Date.now();
  ok('1. the check opens: its dialog, step 1 of 11', await p.waitForSelector('.natdlg.hwc', {timeout: 20000}).then(() => true, () => false));
  // the sound heard, the microphone (none here) passed on: at step 3, Network, before 15 s
  await p.click(".hwc button:text('Yes, I heard both')");
  await p.waitForSelector(".hwc .hwcbt button:text('Next')", {timeout: 15000}); await p.click(".hwc .hwcbt button:text('Next')");
  const at3 = await p.evaluate(`document.querySelector('.hwc .hwcn').textContent`);
  ok('2. at step 3, Network, within 15 s of opening', /Step 3 of/.test(at3) && Date.now() - t0 < 15000, [at3, Date.now() - t0]);
  // past the 15 s the old page gave a page with no window, and the Network step's requests done
  await p.waitForFunction(() => /network works|not working/.test((document.querySelector('.hwc .hwnl') || {}).textContent || ''), null, {timeout: 30000}).catch(() => {});
  while (Date.now() - t0 < 19000) await wait(250);
  let L = await posts(p);
  const st = await p.evaluate(`({dlg:!!document.querySelector('body>.natdlg.hwc'),closed:!!document.getElementById('oaclosed'),step:(document.querySelector('.hwc .hwcn')||{}).textContent,
    net:(document.querySelector('.hwc .hwnl')||{}).textContent,li:[...document.querySelectorAll('.hwc .hwnu li')].map(l=>l.textContent)})`);
  ok('3. 19 s after it opened the check is still open (no close asked of the native shell, no "did not open a window")', st.dlg && !st.closed && closes(L).length == 0, [st, closes(L)]);
  ok('4. ...and its Network step finished: Wi-Fi scanned, the download made', /network works/.test(st.net) && st.li.some(x => /2 networks in range/.test(x)) && st.li.some(x => /^Download: 40 Mb\/s/.test(x)), st);
  const lg = logs(L);
  ok('5. the native log is told each step and each request of the Network step, with how it ended',
    lg.includes('hwcheck: step 3: net') && lg.includes('hwcheck: net: 0 wired, 1 Wi-Fi') && lg.some(x => /^hwcheck: net: wifi\/scan: 2 in \d+ ms$/.test(x)) &&
    lg.some(x => /^hwcheck: net: speedtest: 10000000 bytes in 2000 ms/.test(x)) && lg.some(x => /^hwcheck: net: pass \(wifi 2 networks, 40 Mb\/s down\)$/.test(x)), lg);
  ok('6. ...and that the page was kept for its dialog', lg.some(x => /no window, its dialog open: kept until the dialog closes/.test(x)), lg);
  ok('7. nothing personal in those lines (no network names)', !lg.some(x => /\bA\b|\bB\b|SSID|BSSID/.test(x.replace(/^hwcheck: /, ''))), lg);
  // Stop: the dialog goes, then the page closes as an app's window does, saying why
  await p.evaluate(`[...document.querySelectorAll('.hwc .hwcbt button')].find(b=>b.textContent=='Stop').click()`);
  await p.waitForFunction(() => (window.__posts || []).some(m => m.op == 'close'), null, {timeout: 8000}).catch(() => {});
  L = await posts(p);
  ok('8. Stop: the page closes, with its reason, after the check says it closed', closes(L).length == 1 && closes(L)[0].why == 'its dialog closed' && closes(L)[0].w == 7 &&
    logs(L).includes('hwcheck: closed at step 3 (Stop)'), [closes(L), logs(L).slice(-3)]);
  await p.close();

  // the check stopped at once (its Stop): a page with neither a window nor a dialog then, which still closes at 15 s, now with its reason
  p = await open('#app=do-hwcheck'); const t1 = Date.now(); await p.waitForSelector('.natdlg.hwc', {timeout: 20000}); await p.evaluate(`[...document.querySelectorAll('.hwc .hwcbt button')].find(b=>b.textContent=='Stop').click()`);
  await p.waitForFunction(() => (window.__posts || []).some(m => m.op == 'close'), null, {timeout: 25000}).catch(() => {});
  L = await posts(p); const dt = Date.now() - t1;
  ok('9. the check stopped at once: no window, no dialog, the page closes 15 s after it opened, saying so', closes(L).length == 1 && closes(L)[0].why == 'no window 15 s after it opened' && dt > 13000 && dt < 20000 &&
    logs(L).includes('hwcheck: closed at step 1 (Stop)'), [closes(L), dt, logs(L)]);
  await p.close();

  ok('10. no page errors from the one-app page or the check', errs.length == 0, errs);
  await b.close(); srv.close();
  const n = R.filter(x => x).length; console.log(`${n}/${R.length}`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2) });
