// 1.6.4 (F4 of the owner's functions check, 2026-12-24): the development link's banner no longer covers a maximised window's title bar.
// The desktop page with a stand-in rudolfd, in Chromium at the ThinkPad's 1920 x 1080: Oracle and another window, maximised before and
// while the link is on, the taskbar on each side, Display scaling 100, 125 and 150 %: the title bar whole and below the banner, its
// buttons the ones pressed there, the banner in front with End now, its size as before; and all as it was once the link ends.
//   node dlban164_t.js [CHROME] [OUT]      (port 8611)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../www'), PORT = 8611, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 500) : '')) };
const T = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html'};
const M = {on: false, calls: []};
const api = a => { M.calls.push(a); if (a == 'devlink/off') M.on = false;
  if (a == 'devlink') return {ok: true, available: true, on: M.on, repo: 'owner/rudolf-devlink', until: Date.now() / 1000 + 3600, secondsLeft: M.on ? 3600 : 0, ask: false, change: false, allowed: true, persistent: true, status: {state: M.on ? 'on' : 'off'}};
  return {ok: true} };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.on('data', () => {}); q.on('end', () => {
  if (u == '/') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(api(u.slice(5)))) }
  const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1920, height: 1080}}); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const q = (f, a) => p.evaluate(f, a);
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof devlPoll == 'function' && typeof fitWins == 'function', null, {timeout: 30000});
  await q(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); USER = USER || ACCTS[0]; USER.r = 'admin'; S.trs = S.trm = 'none'; S.rmotion = true; applySet();
    /* what a person sees and can press of a window, in the screen's pixels */
    window.LOOK = W => { const r = e => { const x = e.getBoundingClientRect(); return {l: x.left, t: x.top, r: x.right, b: x.bottom} }, tb = W.el.querySelector('.tb'), hit = e => { const x = r(e), at = (px, py) => { const h = document.elementFromPoint(px, py); return !!h && (h === e || e.contains(h)) }; return at((x.l + x.r) / 2, (x.t + x.b) / 2) && at((x.l + x.r) / 2, x.t + 2) && at((x.l + x.r) / 2, x.b - 2) };
      const bn = document.getElementById('devlinkBanner'), bar = document.getElementById('bar'); return {win: r(W.el), tb: r(tb), btn: ['.mn', '.mx', '.cl'].map(s => hit(tb.querySelector(s))), bar: r(bar), start: hit(document.getElementById('start')), ban: bn && r(bn), end: !!bn && hit(bn.querySelector('.dle')), max: W.el.classList.contains('max'), css: [W.el.offsetLeft, W.el.offsetTop, W.el.offsetWidth, W.el.offsetHeight]} } });
  /* (the windows are fitted by a timer of the page's, 60 ms after the banner comes or goes (native25.js); on a busy machine it ran later than a fixed
     250 ms. So it is waited for: the page's own fitWins has run since, 20 s at most; then what is looked at is judged as before) */
  await q(() => { const f = fitWins; window.FITS = 0; window.fitWins = function (...a) { const r = f.apply(this, a); window.FITS++; return r } });
  const link = async on => { const was = await q(() => document.documentElement.classList.contains('dlban')); M.on = on; const n = await q(() => window.FITS); await q(() => devlPoll());
    if (was != on) await p.waitForFunction(n => window.FITS > n, n, {timeout: 20000, polling: 50}).catch(() => {}); await wait(250) };
  const apart = (a, c) => a.r <= c.l + 1 || a.l >= c.r - 1 || a.b <= c.t + 1 || a.t >= c.b - 1;
  for (const side of ['bottom', 'top', 'left', 'right']) for (const sc of [100, 125, 150]) {
    await link(false);
    await q(([side, sc]) => { closeAll(); S.tb = side; S.scale = sc; applySet(); document.documentElement.style.zoom = sc == 100 ? '' : sc / 100; scaleVars() }, [side, sc]); await wait(250);   /* (the taskbar at its new side first) */
    await q(() => { window.A1 = (browser(), wins.at(-1)); A1.el.querySelector('.mx').click(); window.A2 = win('Second', '📝', 500, 300); A2.el.style.left = '60px'; A2.el.style.top = '0px' }); await wait(300);
    const at = `taskbar ${side}, ${sc} %`, a0 = await q(() => LOOK(A1)), c0 = await q(() => LOOK(A2));
    await link(true); const c1 = await q(() => LOOK(A2)); await q(() => A1.focus()); await wait(60); const a1 = await q(() => LOOK(A1));
    if (OUT) await p.screenshot({path: path.join(OUT, `ban-${side}-${sc}.png`)});
    ok(`${at}: Oracle, maximised before the link came on, starts below the banner, its three buttons whole and pressable`, a1.ban && a1.max && a1.tb.t >= a1.ban.b - .6 && a1.tb.t < a1.ban.b + 60 * sc / 100 && a1.btn.every(Boolean), a1);
    ok(`${at}: ...it still fills the desktop beside the taskbar and does not pass the screen's or the taskbar's edge`, a1.win.r <= 1921 && a1.win.b <= 1081 && apart(a1.win, a1.bar) && Math.abs((a0.win.b - a0.win.t) - (a1.win.b - a1.win.t) - 26 * sc / 100) < 1.5 && Math.abs((a0.win.r - a0.win.l) - (a1.win.r - a1.win.l)) < 1.5, [a0.win, a1.win, a1.bar]);
    ok(`${at}: ...the banner is whole and in front, End now pressable, the taskbar's start button too`, a1.ban.t == 0 && a1.ban.l == 0 && Math.abs(a1.ban.r - 1920) < 1.5 && a1.ban.b >= 25 * sc / 100 - .6 && a1.end && a1.start, a1);
    ok(`${at}: ...a window at the desktop's top comes down with it`, c1.tb.t >= c1.ban.b - .6 && c1.btn.every(Boolean) && c1.css[2] == c0.css[2] && c1.css[3] == c0.css[3], c1);
    const a2 = await q(() => { A1.el.querySelector('.mx').click(); A1.el.querySelector('.mx').click(); return LOOK(A1) });
    ok(`${at}: ...restored and maximised again while the link is on: the same place`, JSON.stringify(a2.win) == JSON.stringify(a1.win), [a1.win, a2.win]);
    await link(false); const a3 = await q(() => LOOK(A1)); await q(() => A2.focus()); const c3 = await q(() => LOOK(A2));
    ok(`${at}: the link ended: no banner, both windows as they were`, !a3.ban && JSON.stringify(a3.win) == JSON.stringify(a0.win) && JSON.stringify(c3.win) == JSON.stringify(c0.win), [a0.win, a3.win, c0.win, c3.win]);
  }
  /* ---- windows near the bottom, a window as high as the desktop, a minimised maximised window, the Start menu and full screen */
  await q(() => { closeAll(); S.tb = 'bottom'; S.scale = 100; document.documentElement.style.zoom = ''; applySet(); scaleVars() }); await wait(200); await q(() => { window.A1 = win('Low', '📝', 500, 300); const D = document.getElementById('desk'); A1.el.style.top = D.clientHeight - 304 + 'px'; window.A2 = win('Tall', '📝', 500, 5000); A2.el.style.top = '0px'; window.A3 = win('Hidden', '📝', 500, 300); A3.el.querySelector('.mx').click(); A3.el.querySelector('.mn').click() });
  const t0 = await q(() => LOOK(A2)); await link(true); let l = await q(() => [LOOK(A1), LOOK(A2)]);
  ok('a window at the bottom and one as high as the desktop stay above the taskbar', l.every(x => x.win.b <= x.bar.t + 1 && x.tb.t >= x.ban.b - .6), l);
  l = await q(() => { A3.focus(); return LOOK(A3) }); ok('a minimised, maximised window comes back below the banner', l.max && l.tb.t >= l.ban.b - .6 && l.win.b <= l.bar.t + 1 && l.btn.every(Boolean), l);
  l = await q(() => { const e = document.createElement('div'); e.className = 'rudolf-fs'; e.style.cssText = 'position:fixed;inset:0'; document.body.appendChild(e); const r = e.getBoundingClientRect(), o = LOOK(A1); e.remove(); return [r.top, r.bottom, o.ban.b, o.end] });
  ok('what a page makes full screen starts below the banner and ends at the screen\'s edge, End now pressable', Math.abs(l[0] - l[2]) < 1 && Math.abs(l[1] - 1080) < 1.5 && l[3], l);
  await q(() => { S.tb = 'top'; applySet(); }); await wait(200); await p.click('#start'); await wait(400);
  l = await q(() => { const m = document.getElementById('menu').getBoundingClientRect(), k = document.getElementById('bar').getBoundingClientRect(), n = document.getElementById('devlinkBanner').getBoundingClientRect(); return [n.bottom, k.top, k.bottom, m.top, m.height] });
  ok('the taskbar at the top: below the banner, its Start menu below the taskbar', Math.abs(l[0] - l[1]) < 1 && l[3] >= l[2] - 6 && l[4] > 50, l); await q(() => { S.tb = 'bottom'; applySet() });
  await p.click('#devlinkBanner .dle'); await wait(400); l = await q(() => [!document.getElementById('devlinkBanner'), document.documentElement.classList.contains('dlban'), LOOK(A2).css]);
  ok('End now ends it: the banner gone, the high window its height again', M.calls.includes('devlink/off') && l[0] && !l[1] && l[2][3] == t0.css[3], [l, t0.css]);
  ok('no error on the page', !errs.filter(e => !/toUpperCase/.test(e)).length, errs);
  console.log(`${R.filter(Boolean).length}/${R.length} passed`); await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1) });
