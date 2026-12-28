// 1.6.5 (the owner's ThinkPad, 2026-12-28: "Why do my icons keep disappearing and re-appearing seemingly at random?"): on the native desktop
// Oracle's window is Chromium, a page of the desktop with a storage of its own. 2.5 s after it signed in it gave rudolfd the desktop's icons as it
// knew them (desktop/apps): without the shortcuts the account added and without Debian's programs, over the whole list the shell's page had given.
// Only the desktop's own pages give it: the shell's (rudolfNative there), and the one page of Chromium mode and Lite. With a stand-in rudolfd.
//   node deskgive165_t.js [CHROME]       (OALX_PORT, default 8618; OALX_WWW: another build's www folder)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.OALX_WWW || path.join(__dirname, '../../../iso/www'), PORT = +process.env.OALX_PORT || 8618;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const T = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.gz': 'application/gzip'};
// (the listings' times: as long as the Vivobook's could be with Steam, Discord and dozens of apps, while Steam starts)
const DL = {'debian/status': 300, 'debian/apps': 2500};
const APPS = [{id: 'com.valvesoftware.Steam', name: 'Steam'}, {id: 'com.discordapp.Discord', name: 'Discord'}];
const INST = {ok: true, apps: APPS.map(a => ({id: a.id, name: a.name, version: '1.0', size: '1 MB', origin: 'flathub', launchers: [{desktop: a.id, name: a.name, icon: a.id, comment: '', mime: '', wmclass: '', cats: 'Game;'}]}))};
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
const DEB = [{id: 'freebuff', name: 'Freebuff', icon: '/usr/share/pixmaps/freebuff.png', mime: '', wmclass: '', categories: ''}];
const M = {gave: [], calls: [], session: null, t: {}, noIcon: false};
const LS = "window.__rudolfLsFlush=()=>fetch('/api/lsync',{method:'POST',headers:{'X-Rudolf-Token':'t'},body:'{}'});";
const answer = (u, s) => { const j = o => { s.writeHead(200, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
  if (u == 'pkg/status') return j({ok: true, installed: [], available: [], sources: []});
  if (u == 'apps/installed') return j(INST);
  if (u == 'debian/status') return j({ok: true, installed: true});
  if (u == 'debian/apps') return j({ok: true, apps: DEB});
  if (u == 'apps/icon') { if (M.noIcon) { s.writeHead(404, {'content-type': 'application/json'}); return s.end('{"ok":false,"error":"no icon"}') } s.writeHead(200, {'content-type': 'image/png'}); return s.end(PNG) }
  if (u == 'apps/run') { M.t.run = Date.now(); return j({ok: true}) }
  return j({ok: true}) };
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  const bs = []; q.on('data', d => bs.push(d)); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0' + (M.engine ? ',engine:"' + M.engine + '"' : '') + '};' + LS + '</script>')) }
    if (u.startsWith('/api/')) { const a = u.slice(5); M.calls.push(q.method + ' ' + a + (qs ? '?' + qs : ''));
      if (a == 'events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000);
      if (a == 'desktop/apps' && q.method == 'POST') { M.t.cat = Date.now(); M.cat = Buffer.concat(bs).toString(); try { M.gave.push(JSON.parse(M.cat)) } catch (e) {} }
      if (a == 'desktop/session') { if (!M.session) { s.writeHead(404, {'content-type': 'application/json'}); return s.end('{"ok":false,"error":"no native session"}') }
        s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(M.session)) }
      return setTimeout(() => answer(a, s), DL[a] || 0) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
const URL0 = 'http://127.0.0.1:' + PORT + '/';
const NAT = "window.webkit={messageHandlers:{rudolfNative:{postMessage:m=>{(window.__msgs=window.__msgs||[]).push(JSON.parse(JSON.stringify(m)))}}}};";
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1100, height: 760}});
  const errs = []; const watch = p => p.on('pageerror', e => { if (/\boa[A-Z]|oneapp|ONEAPP|lxRegister|lxInstalled/.test(e.stack || '')) errs.push(e.message) });
  let p = await ctx.newPage(); watch(p);
  await p.goto(URL0); await p.waitForFunction(() => typeof oaOpen == 'function' && typeof acctNew == 'function', null, {timeout: 30000});
  const acct = await p.evaluate(`(async()=>{svj('bd95setup',1);['oobe'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    const a=await acctNew('Ann','pw-one','admin');ACCTS=[a];window.__sys=1;saveUser();USER=a;await userLogin(a,'pw-one');fsSave();fsFlush();await new Promise(r=>setTimeout(r,800));
    const hex=u=>[...new Uint8Array(u)].map(x=>x.toString(16).padStart(2,'0')).join('');
    return {id:a.id,pk:hex(await pbkBits('pw-one',a.ks,256)),fk:hex(FKRAW)}})()`);
  ok('0. the account was made and signed in once', acct.fk && acct.fk.length == 64, acct);
  // (the desktop page closed: on Native no Standard page shares the browser's connections; the storage set from a plain file's page)
  await p.close(); p = await ctx.newPage(); await p.goto(URL0 + 'favicon.png');
  M.session = {ok: true, id: acct.id, n: 'Ann', r: 'admin', pk: acct.pk, fk: acct.fk}; M.engine = 'native';
  const out = {};
  const deb = c => c.apps.some(a => a.k == 'lx:deb-freebuff'), icon = c => c.desk.some(d => d.k == 'lx:deb-freebuff');
  const visit = async (hash, nat, ms, prep, until) => { M.gave = []; const pg = await ctx.newPage(); watch(pg); if (nat) await pg.addInitScript(NAT); if (prep) await pg.addInitScript(prep);
    await pg.goto(URL0 + hash); for (let i = 0; i < ms / 100 && !(until && M.gave.some(until)); i++) await wait(100);
    const st = await pg.evaluate("({one:!!ONEAPP,in:!!USER})"); await pg.close(); return {g: M.gave.slice(), st} };
  const ADD = `try{localStorage.setItem('bd95deskadd:${acct.id}',JSON.stringify(['lx:deb-freebuff']))}catch(e){}`, NOADD = `try{localStorage.removeItem('bd95deskadd:${acct.id}');localStorage.removeItem('bd95debapps')}catch(e){}`;
  let v = await visit('#app=do-bg', 1, 25000, ADD, c => icon(c));
  ok("1. the native desktop's own page gives the icons, the shortcut to a Debian program among them", v.g.some(c => deb(c) && icon(c)), v.g.map(c => [c.desk.length, deb(c), icon(c)]));
  v = await visit('#app=browser', 0, 12000, NOADD);
  ok("2. Oracle's window (Chromium, a storage of its own) signs in and gives no list of the desktop's icons", v.st.one && v.st.in && v.g.length == 0, [v.st, v.g.map(c => [c.desk.length, deb(c), icon(c)])]);
  v = await visit('#app=notepad', 1, 25000, ADD, c => icon(c));
  ok("3. an app's own window on the native desktop gives nothing less than the whole", v.st.in && v.g.every(c => deb(c)), v.g.map(c => [c.desk.length, deb(c), icon(c)]));
  M.engine = 'chromium'; M.session = null; M.gave = []; p = await ctx.newPage(); watch(p); await p.goto(URL0); await p.waitForFunction(() => typeof userLogin == 'function' && typeof ACCTS != 'undefined' && ACCTS.length, null, {timeout: 30000});
  await p.evaluate(`(async()=>{USER=ACCTS[0];await userLogin(USER,'pw-one')})()`); for (let i = 0; i < 100 && !M.gave.length; i++) await wait(100);
  ok('4. the one page of Chromium mode still gives its list (the native desktop shows it at once at the next sign-in)', M.gave.length > 0 && M.gave[0].desk.length > 5, M.gave.map(c => c.desk.length));
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('FAIL', e); process.exit(1) });
