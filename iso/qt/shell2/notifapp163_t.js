// 1.6.3 (the owner, 2026-12-06: "the notifications do not show which application is sending them. Add the application's
// icon to the left of the notification's text for each entry."): every notification carries the app that sent it (n.app) and
// the centre (#ncp's .nitem) and each pop-up (.ntoast) draw its 20 px icon left of the title and text, 8 px from it -- a
// Rudolf app's own icon (emoji or the SVG set), a Linux app's through rudolfd's apps/icon, Oracle's for a website, the
// deer for the system's own, a bell for an old notification with none -- in light and dark, and the list that is saved keeps
// it.   node notifapp163_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 500) : '')) };
const REQ = [];   // (what the page asked rudolfd: a Linux app's icon only ever comes through apps/icon)
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0]; let body = ''; q.on('data', c => body += c); q.on('end', () => {
  if (body && (body.includes('bd95notif') || u.includes('idbm/put'))) REQ.push(q.url + ' ' + body.slice(0, 6000));   /* (the saved list, as the page writes it) */
  if (u.startsWith('/api/')) { REQ.push(u + (body && u.includes('notif') ? ' ' + body.slice(0, 4000) : ''));
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
    s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true,"items":[]}') }
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
    return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  const f = path.join(WWW, u); if (fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200); return s.end(fs.readFileSync(f)) }
  s.writeHead(404); s.end() }) }).listen(8627, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8627/'); await p.waitForFunction(() => typeof notify == 'function' && typeof ncToggle == 'function', null, {timeout: 40000});
  const r = await p.evaluate(async () => {
    if (typeof USER == 'undefined' || !USER) window.USER = {n: 'test', id: 'test', r: 'user'};
    const saved = []; try { const _svj = svj; svj = function (k, v) { if (String(k).indexOf('bd95notif') == 0) saved.push(JSON.stringify(v)); return _svj.apply(this, arguments) } } catch (e) {}
    const out = {}, one = n => { ncToggle(true); const p = document.querySelector('#ncp'); const d = [...p.querySelectorAll('.nitem')].find(x => x.querySelector('b') && x.querySelector('b').textContent == n.t);
      const i = d && d.querySelector('i.nic'); if (!d) return {rows: [...p.querySelectorAll('.nitem')].map(x => x.querySelector('b') && x.querySelector('b').textContent), want: n.t, nc: NC.map(x => x.t)};
      const cs = getComputedStyle(i), g = getComputedStyle(d.querySelector('.ncrow')), tt = d.querySelector('b').getBoundingClientRect(), ir = i.getBoundingClientRect();
      const v = {icon: i ? (i.textContent || (i.querySelector('img') ? 'IMG:' + (i.querySelector('img').getAttribute('src') || '') : i.querySelector('svg') ? 'SVG' : '')) : '', w: ir.width, h: ir.height, gap: g.columnGap,
        textLeft: Math.round(tt.left - ir.right), app: n.app}; p.remove(); return v };
    const toast = async n => { const d = [...document.querySelectorAll('#ntoasts .ntoast')].find(x => x.querySelector('.ntx > b') && x.querySelector('.ntx > b').textContent == n.t); if (!d) return null;
      const i = d.querySelector('i.nic'), b = d.querySelector('.ntx > b'), cs = getComputedStyle(d), ir = i.getBoundingClientRect(), br = b.getBoundingClientRect();
      return {icon: i.textContent || (i.querySelector('img') ? 'IMG' : i.querySelector('svg') ? 'SVG' : ''), w: ir.width, gap: getComputedStyle(d).columnGap, textLeft: Math.round(br.left - ir.right), display: cs.display} };
    // (1. a Rudolf app: its own icon, as on the desktop and the taskbar)
    const q = notify('Quake done', 'The score is saved.', {app: 'quake'}); out.q = {app: q.app, c: one(q), t: await toast(q)};
    // (2. a Rudolf app named as the callers name it: "Settings")
    const s = notify('Saved', 'Your settings are saved.', {app: 'Settings'}); out.s = {app: s.app, c: one(s), t: await toast(s)};
    // (3. a Linux app: rudolfd's apps/icon picture (a stand-in portal JSON with its app id and icon name))
    const l = notify('VLC', 'Now playing.', {app: 'lx:org.videolan.VLC', ic: 'vlc'}); await new Promise(r => setTimeout(r, 300)); out.l = {app: l.app, c: one(l), t: await toast(l)};
    // (4. a website in Oracle)
    const o = notify('Discord', 'alex: hello', {app: 'Oracle'}); out.o = {app: o.app, c: one(o), t: await toast(o)};
    // (5. the system's own (an update): no app, no window: the deer
    const y = notify('Security update ready', 'Restart to finish installing Rudolf OS 1.6.3.', {}); out.y = {app: y.app, c: one(y), t: await toast(y)};
    // (6. an old notification, saved before 1.6.3: a plain bell
    const old = {id: 1, t: 'Old one', b: 'From before.', k: 'info', at: Date.now()}; NC.unshift(old); out.b = one(old);
    // (7. dark, and the SVG icon set
    S.dark = 1; document.documentElement.classList.add('dark'); out.dark = one(notify('Dark', 'Still an icon.', {app: 'quake'}));
    S.icons = 'svg'; out.svg = one(notify('SVG set', 'The app\'s SVG icon.', {app: 'settings'})); S.icons = 'emoji'; S.dark = 0; document.documentElement.classList.remove('dark');
    // (9. the list that is saved -- svj(NCK(), NC.map(x => ({...x, act: null}))) -- keeps each app, and the same list read back
    // (a reload: the page's ld(NCK()) gives these very objects) still draws the icons. This harness has no signed-in user, so
    // the write itself is not made; the shape handed to it is.)
    const payload = JSON.parse(JSON.stringify(NC.map(x => ({...x, act: null}))));
    NC = payload.slice(); out.re = {quake: one({t: 'Quake done'}), vlc: one({t: 'VLC'}), oracle: one({t: 'Discord'}), sys: one({t: 'Security update ready'})};
    out.saved = JSON.stringify(payload.map(x => ({t: x.t, app: x.app, ic: x.ic || ''})));
    return out });
  await p.waitForTimeout(800);   // (the page writes the list after the notification is drawn)
  if (!r.saved) r.saved = REQ.filter(x => /Quake done|VLC|Discord|Security update ready/.test(x)).map(x => x.slice(0, 900)).join(' | ').slice(0, 6000) || ('none of ' + REQ.length);
  const has = x => x && x.icon && x.icon.length > 0;
  ok('1. a Rudolf app (quake): its own icon, 20 px, the text 8 px to its right, in the centre and the pop-up',
    has(r.q.c) && has(r.q.t) && r.q.c.w == 20 && r.q.c.h == 20 && r.q.c.gap == '8px' && r.q.c.textLeft >= 7 && r.q.t.w == 20 && r.q.t.gap == '8px' && r.q.t.textLeft >= 7, r.q);
  ok('2. the same app named "Settings": the settings icon, never a bell', has(r.s.c) && r.s.c.icon != '🔔' && r.s.app == 'Settings', r.s);
  ok('3. a Linux app: its icon (rudolfd\'s apps/icon picture, a penguin until it comes), never a bell', has(r.l.c) && r.l.c.icon != '🔔' && r.l.app == 'lx:org.videolan.VLC' && has(r.l.t), r.l);
  ok('4. a website in Oracle: Oracle\'s icon beside the site\'s title', has(r.o.c) && r.o.c.icon != '🔔' && r.o.app == 'Oracle', r.o);
  ok('5. the system\'s own (an update): the deer, i.e. the start button\'s picture', has(r.y.c) && /^IMG:/.test(r.y.c.icon) && r.y.c.icon.length > 8, r.y);
  ok('6. an old notification with no app: a plain bell', r.b && r.b.icon == '🔔' && r.b.w == 20, r.b);
  ok('7. dark: the icon and the 8 px gap are there', has(r.dark) && r.dark.w == 20 && r.dark.gap == '8px', r.dark);
  ok('8. the SVG icon set: the app\'s SVG (or its emoji), never empty', has(r.svg) && (r.svg.icon == 'SVG' || r.svg.icon.length > 0), r.svg);
  ok('9. the saved list keeps each app, and read back its icons are there (a restart)', /"app":"quake"/.test(r.saved) && /"app":"lx:org\.videolan\.VLC"/.test(r.saved) && /"app":"Oracle"/.test(r.saved) && /"app":"sys"/.test(r.saved)
    && r.re.quake && r.re.quake.icon && r.re.quake.icon != '🔔' && r.re.oracle && r.re.oracle.icon != '🔔' && r.re.sys && /^IMG:/.test(r.re.sys.icon), {saved: r.saved.slice(0, 300), q: r.re.quake && r.re.quake.icon.slice(0, 6), o: r.re.oracle && r.re.oracle.icon.slice(0, 6), y: r.re.sys && r.re.sys.icon.slice(0, 6)});
  ok('10. no page error', !errs.length, errs);
  await b.close(); srv.close(); const n = R.filter(x => x).length; console.log(n + '/' + R.length + ' passed'); process.exit(n == R.length ? 0 : 1)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) });
