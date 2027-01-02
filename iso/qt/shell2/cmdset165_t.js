// 1.6.5 (docs/plan-1.6.5.md Part 7, item 1): the Command Prompt's SETTINGS [words] (desktop/cmdset165.js): with no words Settings; the words looked up in
// Settings' own search, one match opened with the setting lit, several listed with numbers; Personalize's pages too; nothing changed and nothing asked of
// rudolfd that Settings itself does not ask; an account's own SETTINGS.BAT or a package's command of that name as before; a script's line never answers the
// list; HELP. The native desktop: iso/qt/native/cmdset165_t.js.   node cmdset165_t.js [CHROME] [PICTURES]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../www'), PORT = 8861, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms)), posts = [];
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.resume(); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  if (u.startsWith('/api/')) { if (q.method == 'POST') posts.push(q.url); if (u == '/api/events/wait') return setTimeout(() => s.end('{"ok":true,"events":[]}'), 20000);
    s.writeHead(200, {'content-type': 'application/json'}); return s.end(u == '/api/tt/places' ? '{"ok":true,"refused":[],"more":0,"approved":[],"max":16}' : '{"ok":true}') }
  const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() } s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1366, height: 768}}), errs = [];
  p.on('pageerror', e => { if (/\bcx|cmdSet|\bss[A-Z]\w*|setSec/.test(e.stack || '')) errs.push(e.message + (e.stack || '').split('\n')[1]) });   // (other pages' errors with this bare stand-in are theirs)
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof termHelp == 'function' && typeof prompt == 'function', null, {timeout: 60000});
  await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); ACCTS = [{n: 'Ann', r: 'admin', h: 'x', id: 'uAnn'}]; USER = ACCTS[0]; window.__P = prompt() });
  await p.waitForSelector('.term input'); await wait(600);
  const clear = () => p.evaluate(() => { document.querySelector('.term .o').textContent = '' }), out = () => p.evaluate(() => document.querySelector('.term .o').textContent.split('\n').slice(1).join('\n').trim());
  const run = async (c, ms) => { await clear(); await p.evaluate(() => wins.find(w => w.el.querySelector('.term')).focus()); await p.focus('.term input'); await p.fill('.term input', c); await p.press('.term input', 'Enter'); await wait(ms || 900); return out() };
  const st = () => p.evaluate(() => { const o = (W) => W && wins.includes(W) ? {sec: W.sec, lit: [...W.body.querySelectorAll('.sshit')].map(ssClean).filter(Boolean).join('|'), front: wins.reduce((a, w) => +w.el.style.zIndex > +a.el.style.zIndex ? w : a) == W} : null; return {s: typeof SW == 'object' ? o(SW) : null, p: o(PSW)} });
  const shut = () => p.evaluate(() => [SW, PSW].forEach(W => { if (W && wins.includes(W)) { W._ok = 1; W.close() } }));
  const saved = () => p.evaluate(() => JSON.stringify([S, SYSC]));
  const s0 = await saved();

  let o = await run('SETTINGS'), g = await st();
  ok('1. SETTINGS alone opens Settings, at its first page, and says nothing', !o && g.s && g.s.sec == 'disp' && g.s.front, {o, g}); await shut();
  o = await run('settings bluetooth'); g = await st();
  ok('2. a page by its name, in any letters: that page, and the place said', o == 'Opening Settings › Bluetooth' && g.s && g.s.sec == 'bt' && g.s.front, {o, g}); await shut();
  o = await run('SETTINGS transition speed', 1500); g = await st();
  ok('3. one setting by its name: Personalize at it, lit', /^Opening Personalize › Colours and theme › .*Transition speed$/.test(o) && g.p && g.p.sec == 'colors' && g.p.lit == 'Transition speed' && g.p.front && !g.s, {o, g}); if (OUT) await p.screenshot({path: path.join(OUT, 'one.png')}); await shut();
  o = await run('SETTINGS clock'); const L = o.split('\n'), rows = L.slice(1).filter(x => /^ *\d+ /.test(x)); g = await st();
  const want = await p.evaluate(() => ssMatch(ssAll(setSec()), 'clock').map(e => e.p + ' › ' + e.t));
  ok('4. several: a list with numbers, in the search\'s own order, and nothing opened', /Type a number/.test(L[0]) && rows.length > 2 && rows.every((x, i) => x.trim() == (i + 1) + '  ' + want[i]) && !g.s && !g.p, {o, want: want.slice(0, 5), g}); if (OUT) await p.screenshot({path: path.join(OUT, 'list.png')});
  o = await run('99'); g = await st(); ok('5. a number that is not in it: said so, the list still good', /no such number/.test(o) && !g.s, {o, g});
  const k = want.findIndex(x => /^Settings › System Settings › .* › /.test(x)); o = await run(String(k + 1), 1500); g = await st();
  ok('6. a number of it: that setting, lit on its page', k > 0 && g.s && g.s.sec == 'sys' && g.s.front && o == 'Opening ' + want[k] && want[k].endsWith('› ' + g.s.lit), {o, k, g}); await shut();
  o = await run('1'); g = await st(); ok('7. the list answers once: the same number then is a command like any other', /Bad command/.test(o) && !g.s, {o, g});
  await run('SETTINGS clock'); await run('VER'); o = await run('1'); ok('8. ...and not after another command', /Bad command/.test(o) && !(await st()).s, o);
  o = await run('SETTINGS a'); ok('9. more than 20: twenty, and how to find fewer', o.split('\n').filter(x => /^ *\d+ /.test(x)).length == 20 && /There are more: add a word/.test(o), o);
  o = await run('SETTINGS zzqx <b>x</b>'); ok('10. nothing found: said so, and how to open Settings', /^No settings match\./.test(o) && !(await st()).s, o);
  const pl = await p.evaluate(() => { const L = ssAll(setSec()), n = {}; L.forEach(e => n[e.t] = (n[e.t] || 0) + 1); const e = L.find(e => !e.page && !e.app && e.s && n[e.t] > 1); return {k: e.k, t: e.t, q: (e.p + ' › ' + e.t).replace('Settings › ', '')} });
  o = await run('SETTINGS ' + pl.q, 1500); g = await st(); ok('11. a name two pages have, told apart by its whole place (' + pl.q + ')', g.s && g.s.sec == pl.k && !/Type a number/.test(o), {o, g, pl}); await shut();
  // every page by its name; the page's own choice with another open
  const pages = await p.evaluate(() => [...Object.entries(setSec()).map(([k, v]) => [k, v[1]]), ...Object.entries(PS_SEC()).map(([k, v]) => [k, v[1]])]), bad = [];
  for (const [pk, n] of pages) { o = await run('SETTINGS ' + n, 120); g = await st(); if (!((g.s && g.s.sec == pk) || (g.p && g.p.sec == pk)) || !/^Opening/.test(o)) bad.push([pk, n, o, g]); } await shut();
  ok('12. every page of Settings and Personalize by its name (' + pages.length + ')', pages.length > 30 && !bad.length, bad);
  // the row's number, as another window on the native desktop is given it
  const at = await p.evaluate(() => { const L = ssAll(setSec()).filter(e => !e.page), b = L.filter(e => { const m = /^([a-z]+)\.(\d{1,3})$/.exec(ssAt(e)), x = m && SETIDX[m[1]][+m[2]]; return !SSLIVE[e.k] && !(x && x[0] == e.t) }); return {n: L.length, b: b.length, page: ssAt({k: 'net', page: 1}), none: ssAt({k: 'net', t: 'nope', s: ''})} });
  ok('13. every row of the index has its number, a page alone none', at.n > 300 && !at.b && at.page == 'net' && at.none == 'net', at);
  const go = await p.evaluate(async () => { const i = SETIDX.net.findIndex(x => !x[2] && x[1]); ssGo('settings', 'net.' + i); await new Promise(r => setTimeout(r, 1500)); const a = [SW.sec, [...SW.body.querySelectorAll('.sshit')].map(ssClean).filter(Boolean).join()], w = SETIDX.net[i][0]; ssGo('settings', 'net.999'); ssGo('settings', 'bt'); return {a, w, c: SW.sec} });
  ok('14. Settings at a page and a number (the web Settings as a window of its own): the row lit; a number it has not, the page', go.a[0] == 'net' && go.a[1] == go.w && go.c == 'bt', go); await shut();
  // scripts, programs of the same name
  await p.evaluate(() => { const d = node(__P.cwd); d['GO.BAT'] = 'SETTINGS clock\n1\nECHO done'; fsSave() }); o = await run('GO'); g = await st();
  ok('15. from a .BAT file: the list; the script\'s own next line does not answer it', /Type a number/.test(o) && /Bad command/.test(o) && /done/.test(o) && !g.s, {o: o.slice(-300), g});
  await p.evaluate(() => { const d = node(__P.cwd); d['SETTINGS.BAT'] = 'ECHO my own'; fsSave() }); o = await run('SETTINGS'); g = await st(); await p.evaluate(() => { const d = node(__P.cwd); delete d['SETTINGS.BAT']; delete d['GO.BAT']; fsSave() });
  ok('16. an account\'s own SETTINGS.BAT runs as before', /my own/.test(o) && !g.s, {o, g});
  ok('17. HELP, HELP ALL and HELP SETTINGS say it', /RUDOLF OS\n +SETTINGS /.test(await run('HELP')) && /\n +SETTINGS \[words\]/.test(await run('HELP ALL')) && /It changes nothing by itself/.test(await run('HELP SETTINGS')));
  const wide = await p.evaluate(() => { const o = document.querySelector('.term'); return [o.scrollWidth, o.clientWidth] }); ok("18. HELP's lines fit the Terminal's width", wide[0] <= wide[1] + 1, wide);
  ok('19. nothing was changed: the saved settings are as they were', await saved() == s0);
  // another language: the names as the account reads them, and letters the search does not know
  await p.evaluate(() => { S.lang = 'es' }); o = await run('SETTINGS zzqx'); const es = await p.evaluate(() => [T_('Settings'), T_('Network Settings')]); const o2 = await run('SETTINGS ' + es[1], 1200); g = await st(); ok('20. in Spanish: the words of the account, and a page by its Spanish name', /^Ningún ajuste/.test(o) && g.s && g.s.sec == 'net' && o2.includes(es[1]), {o, o2, es, g}); await shut();
  await p.evaluate(() => { S.lang = 'ja' }); const ja = await p.evaluate(() => T_('Network Settings')); o = await run('SETTINGS ' + ja, 1200); g = await st(); ok('21. ...in Japanese too', ja != 'Network Settings' && g.s && g.s.sec == 'net', {ja, o, g}); await p.evaluate(() => { S.lang = 'en' }); await shut();
  ok('22. no page errors from it', !errs.length, errs);
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); await b.close(); srv.close(); srv.closeAllConnections(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
