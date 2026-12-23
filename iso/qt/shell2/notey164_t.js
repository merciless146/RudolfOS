// 1.6.4 (the owner, 2026-12-22: "Notey appears to be missing"): Notey drawn in WordPro, SpreadsheetPro and PresentPro, for real: his
// yellow note found in a picture of the place he stands, not only his box in the page (he was missing from 2026-12-08 with his box
// there). And WordPro's status bar and Italic button, and the bubble without a needless scroll bar.
//   node notey164_t.js [CHROME] [PICTURES' FOLDER]   (build iso/www first; port 8660)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8660, PICS = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 500) : '')) };
const srv = http.createServer((q, s) => { const f = path.join(WWW, q.url.split('?')[0] == '/' ? 'index.html' : path.normalize(decodeURIComponent(q.url.split('?')[0])));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': /html$/.test(f) ? 'text/html' : /js$/.test(f) ? 'text/javascript' : 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
  const errs = []; p.on('pageerror', e => { if (!/volUpd|debian/.test(e.stack || '')) errs.push(e.message) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof launch == 'function' && typeof notey2 == 'function' && window.IDB && IDB.db, null, {timeout: 30000});
  await p.evaluate(async () => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() });
    ACCTS.length = 0; ACCTS.push({n: 'ann', h: await pwMake('a1'), r: 'admin', id: 'uA'}); saveUser(); USER = ACCTS[0]; await userLogin(USER, 'a1') }); await p.waitForTimeout(1200);
  // (the share of a picture's pixels in the note's yellows, #ffe66d and its shades)
  const yellow = async box => { const d = 'data:image/png;base64,' + (await p.screenshot({clip: box})).toString('base64');
    return p.evaluate(async d => { const i = new Image(); i.src = d; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
      const a = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < a.length; k += 4) if (a[k] > 230 && a[k + 1] > 190 && a[k + 2] < 140) n++; return n / (a.length / 4) }, d) };
  for (const [app, name] of [['wordpro', 'WordPro'], ['sheet', 'SpreadsheetPro'], ['deck', 'PresentPro']]) {
    await p.evaluate(a => { wins.slice().forEach(w => { try { w.close() } catch (e) {} }); a == 'wordpro' ? launch(a) : a == 'sheet' ? sheetApp() : deckApp() }, app); await p.waitForSelector('.wn .wn-m', {timeout: 15000}).catch(() => {}); await p.waitForTimeout(2600);
    const s = await p.evaluate(() => { const n = document.querySelector('.wn'); if (!n) return null; const m = n.querySelector('.wn-m'), r = m.getBoundingClientRect(), u = n.querySelector('.wn-bub'), v = m.querySelector('svg');
      return {box: {x: r.x, y: r.y, width: r.width, height: r.height}, html: !!v.querySelector('body,head,svg'), up: u.style.display == 'block', scroll: u.scrollHeight - u.clientHeight, tail: getComputedStyle(m, '::before').content != 'none'} });
    const y = s ? await yellow(s.box) : 0; ok(name + ': Notey is drawn (his yellow note fills a good part of his place)', s && !s.html && y > .25, {y, s});
    ok(name + ': his bubble, its tail on him, no scroll bar', s && s.up && s.tail && s.scroll <= 0, s);
    if (PICS) { fs.mkdirSync(PICS, {recursive: true}); await p.screenshot({path: path.join(PICS, app + '.png')}) }
    const h = await p.evaluate(() => { document.querySelector('.wn-x').click(); return getComputedStyle(document.querySelector('.wn-m'), '::before').content }); ok(name + ': the bubble closed, its tail gone with it', h == 'none', h);
    if (app == 'wordpro') { const w = await p.evaluate(() => { const c = [...document.querySelectorAll('.wp-sb span')].find(e => /characters/.test(e.textContent)), i = document.querySelector('button[data-c=italic] i'), sep = document.querySelector('.wp-tb>i');
        return {bg: getComputedStyle(c).backgroundColor, w: c.getBoundingClientRect().width, i: getComputedStyle(i).backgroundColor, sep: sep && sep.getBoundingClientRect().width} });
      ok('WordPro: "0 characters" with no box round it, the Italic button\'s letter with no bar, the dividers as they were', w.bg == 'rgba(0, 0, 0, 0)' && w.w < 120 && w.i == 'rgba(0, 0, 0, 0)' && w.sep == 1, w) }
  }
  ok('no page errors', !errs.length, errs); await b.close(); srv.close(); console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('FAIL the test itself - ' + e.stack); process.exit(1) });
