// 1.6.5 (docs/plan-1.6.5.md Part 9, item 4): a live start's question (desktop/keep29.js) in the real desktop page in Chromium: the steps of
// liveinst165_steps.js (also on Lite: iso/qt/webkit/liveinst165_ci.py), then the keyboard alone, with real key presses. With a second
// argument, pictures of the question in every language at 1366 x 768 and 1920 x 1080, larger text and dark too, and nothing of it past the
// screen or its box.   node liveinst165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), {STEPS, N} = require('./liveinst165_steps.js'), PORT = 8667, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + (typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const T = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css'}, wait = ms => new Promise(r => setTimeout(r, ms));
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.on('data', () => {}); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"usb",live:1,recovery:0};</script>')) }
  if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
  const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1366, height: 768}}), err = [];
  p.on('pageerror', e => err.push(e.message));
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof kfDisks == 'function' && typeof besideDlg == 'function' && typeof fdeInstall == 'function' && document.querySelector('#oobe .nx'), null, {timeout: 40000});
  await p.addScriptTag({content: STEPS}).catch(() => p.evaluate(STEPS)); const r = await p.evaluate('__liveinst165()'); r.checks.forEach(c => ok(...c)); ok(`the steps ran to the end (${N})`, r.checks.length == N, r.checks.length);
  // the keyboard alone (the stand-in again, its question with every way)
  const G = 1e9, D = [{name: 'nvme0n1', model: 'SAMSUNG MZVLB512HBJQ-000L7', bytes: 512 * G, used: true, win: true, beside: true}, {name: 'sda', model: 'WDC WD20SPZX-22UA7T0', bytes: 2000 * G, used: true, win: false, beside: false}];
  const show = async (d, pick) => { await p.evaluate(([d, pick]) => { document.querySelectorAll('.rmodal').forEach(e => e.remove()); kfOffer({possible: true, freeBytes: 30e9}, d); if (pick) document.querySelector(`.kfq input[value=${pick}]`).click() }, [d, pick]); await wait(80) };
  const at = () => p.evaluate(() => { const e = document.activeElement; return e.closest('.kfq') ? e.value && e.type != 'checkbox' && e.tagName == 'INPUT' ? e.value : e.className || e.tagName : 'outside' });
  await show(D); const s = [await at()]; await p.keyboard.press('Space'); for (let i = 0; i < 6; i++) { await p.keyboard.press('Tab'); s.push(await at()) }
  ok('K1. by the keyboard: Space chooses, Tab goes through the disk, the encryption and the buttons, and round', s.join() == 'disk,kfds oown,kfen,c,pri ok,disk,kfds oown', s);
  await show(D); await p.keyboard.press('Space'); await p.keyboard.press('ArrowDown'); const k2 = await p.evaluate(() => document.querySelector('.kfq input:checked').value); await p.keyboard.press('Shift+Tab'); const k3 = await at();
  ok('K2. the arrow keys go to the next way; Shift+Tab goes round to Continue', k2 == 'beside' && k3 == 'pri ok', [k2, k3]);
  await p.evaluate(() => { window.__went = []; window.__k = [kfInstall, kfMake]; kfInstall = w => __went.push(w); kfMake = (w, f) => __went.push(['stick', typeof f]) });
  await p.keyboard.press('Enter'); ok('K3. Enter on Continue goes on with it', JSON.stringify(await p.evaluate('__went')) == '[["stick","function"]]', await p.evaluate('__went'));
  await show(D); await p.keyboard.press('Escape'); ok('K4. Escape is Not now', !(await p.$('.kfq')) && (await p.evaluate('__went.length')) == 1 && (await p.evaluate("localStorage.getItem('rudolf.kfAsked')")) == '1');
  if (OUT) { fs.mkdirSync(OUT, {recursive: true}); const over = []; let n = 0;
    for (const [w, h] of [[1366, 768], [1920, 1080]]) { await p.setViewportSize({width: w, height: h}); for (const mode of ['', 'large', 'dark']) {
      await p.evaluate(m => { S.scale = m == 'large' ? 125 : 100; S.touch = m == 'large'; S.dark = m == 'dark'; document.documentElement.classList.toggle('dark', m == 'dark'); a11yApply(); applySet() }, mode);
      for (const l of await p.evaluate('LANGS.map(x=>x[0])')) for (const pick of ['disk', 'beside']) { await p.evaluate(l => { S.lang = l; a11yApply() }, l); await show(D, pick); if (mode == 'dark') await p.evaluate(() => document.documentElement.classList.add('dark')); await wait(60);
        await p.screenshot({path: path.join(OUT, `live-${pick}-${w}-${mode ? mode + '-' : ''}${l}.png`)}); n++;
        const y = await p.evaluate(() => { const B = document.querySelector('.kfq .rmbox'), r = B.getBoundingClientRect(); return {t: Math.round(r.top), b: Math.round(innerHeight - r.bottom), btn: Math.round(innerHeight - B.querySelector('.ok').getBoundingClientRect().bottom), scroll: B.scrollHeight - B.clientHeight, k: [...B.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display != 'inline').map(e => e.className || e.tagName)} });
        if (y.t < 0 || y.b < 0 || y.btn < 0 || y.k.length || y.scroll > 0 && mode != 'large') over.push([w, mode, l, pick, y]) } } }
    await p.evaluate(() => { S.lang = 'en'; a11yApply() }); ok(`P1. ${n} pictures: all of the question on the screen in each language, nothing cut off`, !over.length, over) }
  ok('no page errors', !err.filter(e => !/toUpperCase/.test(e)).length, err);
  await b.close(); srv.close(); const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL', e); process.exit(1) });
