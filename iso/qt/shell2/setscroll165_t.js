// 1.6.5 (the owner, 2026-12-26: "dead-space at the bottom of some pages in the settings app that the scroll and scroll-bar are not consistent with"):
// Settings and Personalize: the wheel past a page's end moves nothing else (scroll chaining: the window's body scrolled as well when the
// sidebar was taller than the window, up over empty space). Real wheel events, every page, at three window sizes, with scroll bars:
//  1. the window's body never scrolls, by the wheel or by script; 2. a page ends where its scroll bar does, its last line within 40 px of the
//  window's end; 3. the wheel over the sidebar scrolls the sidebar alone; 4. the sidebar's names whole on one line, its bar beside them;
//  5. the page chosen is in view in the sidebar.
//   node setscroll165_t.js [CHROME]   (build the page first; SETSCROLL_WWW: another build)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.SETSCROLL_WWW || path.join(__dirname, '../../../iso/www'), PORT = +process.env.SETSCROLL_PORT || 8671;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
const srv = http.createServer((q, s) => { const f = path.join(WWW, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^\/$/, '/index.html')); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200, {'content-type': /html$/.test(f) ? 'text/html' : 'application/octet-stream'}); s.end(fs.readFileSync(f)) } else { s.writeHead(404); s.end() } }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, ignoreDefaultArgs: ['--hide-scrollbars']}), errs = [];
  for (const [app, size] of [['settings', 'as it opens'], ['settings', 'maximized'], ['settings', '480 px high'], ['personalize', 'as it opens'], ['personalize', '380 px high']]) {
    const p = await (await b.newContext({viewport: {width: 1366, height: 768}})).newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(`http://127.0.0.1:${PORT}/`);
    await p.waitForFunction(() => typeof settings == 'function' && typeof personalize == 'function' && FSLOADED); await p.addStyleTag({content: '#oobe,#login,.ntoast{display:none!important}'});
    await p.evaluate(([app, size]) => { USER = ACCTS.find(a => a.r == 'admin'); (app == 'settings' ? settings : personalize)(); const W = window.__W = app == 'settings' ? SW : PSW; if (size == 'maximized') W.max ? W.max() : W.el.querySelector('.mx,.max').click(); else if (/high/.test(size)) W.el.style.height = parseInt(size) + 'px' }, [app, size]); await wait(600);
    const st = () => p.evaluate(() => { const g = __W.body.querySelector('.sg'), c = __W.body.querySelector('.sc'), n = __W.body.querySelector('.sn'), B = g.getBoundingClientRect(); let last = 0; for (const e of c.querySelectorAll('*')) { const q = e.getBoundingClientRect(); if (!e.children.length && q.width && q.height) last = Math.max(last, q.bottom) }
      const N = n.getBoundingClientRect(), C = c.getBoundingClientRect(), on = n.querySelector('.on').getBoundingClientRect(); return {sg: Math.round(g.scrollTop), sc: Math.round(c.scrollTop), max: c.scrollHeight - c.clientHeight, sn: Math.round(n.scrollTop), snmax: n.scrollHeight - n.clientHeight, end: Math.round(B.bottom - last), at: [C.left + C.width / 2, C.top + 60], side: [N.left + 60, N.top + 60], low: Math.round(B.bottom - C.bottom), on: on.top >= N.top - 1 && on.bottom <= N.bottom + 1} });
    const wheel = async (xy, n, dy) => { await p.mouse.move(xy[0], xy[1]); for (let i = 0; i < n; i++) await p.mouse.wheel(0, dy); await wait(140) };
    const moved = [], ends = [], side = [], out = [];
    for (const k of await p.evaluate(() => Object.keys(__W.SEC))) {
      await p.evaluate(k => { __W._ok = 0; __W.show(k, 1) }, k); await wait(200); let s = await st(); if (!s.on) out.push(k); const sn0 = s.sn;
      await wheel(s.at, 8, 900); await wheel(s.at, 5, 900); s = await st(); if (s.sg || s.sn != sn0) moved.push([k, s.sg, s.sn]);
      if (Math.abs(s.sc - s.max) > 1 || s.low || s.max > 0 && s.end > 40) ends.push([k, s]);
      const sc = s.sc; await p.evaluate(() => { __W.body.querySelector('.sg').scrollTop = 500 }); if ((await st()).sg) moved.push([k, 'by script']);
      if (k == 'disp' || k == 'bg') { await wheel(s.side, 8, 900); s = await st(); if (s.sc != sc || s.sn != s.snmax) side.push(s); await wheel(s.side, 8, -900) }
    }
    const nm = await p.evaluate(() => { const n = __W.body.querySelector('.sn'), H = [...n.querySelectorAll('div')].map(d => d.offsetHeight); return {one: Math.max(...H) - Math.min(...H) < 4, cut: [...n.querySelectorAll('div')].filter(d => d.scrollWidth > d.clientWidth + 1).length, bar: n.offsetWidth - n.clientWidth > 5, over: n.scrollHeight > n.clientHeight, w: n.clientWidth} });
    const T = `${app}, ${size}: `;
    ok(T + 'the wheel past a page\'s end moves nothing else', !moved.length, moved); ok(T + 'each page ends where its scroll bar does', !ends.length, ends);
    ok(T + 'the wheel over the sidebar scrolls it alone', !side.length, side); ok(T + 'the sidebar\'s names whole, on one line, its bar beside them only when it is needed', nm.one && !nm.cut && nm.bar == nm.over && nm.w >= 200, nm); ok(T + 'the page chosen is in view in the sidebar', !out.length, out);
    await p.close();
  }
  ok('no page errors', !errs.length, errs); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); await b.close(); srv.close(); process.exit(R.every(x => x) ? 0 : 1);
})();
