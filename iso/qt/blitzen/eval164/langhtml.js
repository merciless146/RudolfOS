// 1.6.5 (docs/plan-1.6.5.md, Part 23, item 1): one HTML page Blitzen wrote, opened as its preview opens it (iso/www/lib/blzbox-page.html:
// no origin, its policy, nothing loaded from anywhere) and looked at. langrun.py starts this inside its sandbox, which has no network at all.
//   node langhtml.js WORKDIR        reads page.html, box.html and task.json {need, click}; prints one line of JSON:
//   {errors: [what the console and the page's scripts said], missing: [what was asked for and is not there]}
// GPL-2.0-or-later.
const {chromium} = require('playwright'), fs = require('fs'), D = process.argv[2], read = f => fs.readFileSync(D + '/' + f, 'utf8');
(async () => {
  const t = JSON.parse(read('task.json')), errors = [], missing = [], wait = ms => new Promise(r => setTimeout(r, ms));
  const b = await chromium.launch({executablePath: process.env.CHROME || undefined}), p = await b.newPage({viewport: {width: 1000, height: 800}});
  const say = s => { s = String(s).trim().slice(0, 400); if (s && !errors.includes(s)) errors.push(s) };
  p.on('pageerror', e => say(e.message)); p.on('console', m => { if (m.type() == 'error') say(m.text()) }); p.on('dialog', d => d.dismiss().catch(() => {}));
  await p.route('**/*', r => r.request().url() == 'http://box.test/' ? r.fulfill({contentType: 'text/html', body: '<!doctype html><title>t</title><link rel="icon" href="data:,">'}) :
    r.request().url() == 'http://box.test/box' ? r.fulfill({contentType: 'text/html', headers: {'content-security-policy': 'sandbox allow-scripts'}, body: read('box.html')}) : (say('It tried to load ' + r.request().url()), r.abort()));
  await p.goto('http://box.test/');
  await p.evaluate(html => new Promise(ok => { const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.style.cssText = 'width:900px;height:700px'; f.src = '/box';
    f.onload = () => { f.contentWindow.postMessage({html}, '*'); f.onload = null; ok() }; document.body.appendChild(f) }), read('page.html'));
  let f = null; for (let i = 0; i < 40 && !f; i++) { await wait(100); f = p.frames().find(x => x.parentFrame() && x.parentFrame().parentFrame()) }
  if (!f) throw new Error('the page did not open'); await f.waitForLoadState('load'); await wait(700);
  for (const s of t.click || []) { await f.locator(s).first().click({timeout: 2000}).catch(() => { const m = `${s} (to click it)`; if (!missing.includes(m)) missing.push(m) }); await wait(150) }
  await wait(200);
  for (const [sel, o] of t.need) {
    const l = f.locator(sel), n = await l.count(); let why = '';
    if (o.n != null ? n != o.n : n < (o.min || 1)) why = `there are ${n}`;
    else if (o.visible && !await l.first().isVisible()) why = 'it cannot be seen';
    else { const got = await l.evaluateAll(es => es.map(e => ({text: (e.innerText == null ? e.textContent : e.innerText + ' ' + e.textContent).trim(), own: (e.textContent || '').trim(), name: e.name || '', ratio: e.max ? e.value / e.max : null, width: e.width, height: e.height,
        red: e.getContext ? (() => { try { const d = e.getContext('2d').getImageData(0, 0, e.width, e.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] < 60 && d[i + 3] > 200) k++; return k > 20 } catch (x) { return false } })() : null})));
      if (o.text && !got.some(g => new RegExp(o.text, 'i').test(g.own) || new RegExp(o.text, 'i').test(g.text))) why = `it says "${(got[0] || {}).own || ''}"`.slice(0, 120);
      else if (o.samename && !(got[0].name && got.every(g => g.name == got[0].name))) why = 'they have no name in common';
      else if (o.ratio != null && !(Math.abs(got[0].ratio - o.ratio) < 0.001)) why = `it is at ${got[0].ratio}`;
      else if (o.prop && Object.entries(o.prop).some(([k, v]) => got[0][k] != v)) why = 'it has another size';
      else if (o.red && !got[0].red) why = 'nothing red is drawn on it' }
    if (why) missing.push(`${sel}: ${why}`) }
  console.log(JSON.stringify({errors, missing})); await b.close();
})().catch(e => { console.log(JSON.stringify({errors: [], missing: [], failed: String(e.message).slice(0, 300)})); process.exit(3) });
