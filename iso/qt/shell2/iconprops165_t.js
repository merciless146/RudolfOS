// 1.6.5 (the owner's Asus, 2027-01-01): "When I right-click an app and select to show the properties, it opens a window briefly and then closes".
// The native desktop's Properties for an icon is a page of its own (#app=do-desk, oneapp59.js oaDesk) that signs in and looks for the icon. An
// installed app's icon (Steam, a Debian program) is there only once rudolfd has told the page of the installed apps, seconds later on a busy computer:
// the page said "there is no such icon" and closed. Here rudolfd's lists come 3 s late. Chromium, a stand-in rudolfd.  node iconprops165_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = +process.env.IPROPS_PORT || 8652, LATE = 3000;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' - ' + JSON.stringify(d).slice(0, 600))) };
const MT = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff'};
const M = {session: null, late: 0, apps: 1}; const wait = ms => new Promise(r => setTimeout(r, ms));
const J = (s, o, st) => { s.writeHead(st || 200, {'content-type': 'application/json'}); s.end(JSON.stringify(Object.assign({ok: !st || st < 300}, o))) };
async function api(u, qs, s) { const a = u.slice(5);
  if (a == 'desktop/session') return M.session ? J(s, M.session) : J(s, {error: 'no native session'}, 404);
  if (a == 'events/wait') { await wait(20000); return J(s, {events: []}) }
  if (a == 'apps/installed') { await wait(M.late); return J(s, {apps: M.apps ? [{id: 'com.valvesoftware.Steam', name: 'Steam', origin: 'flathub', launchers: [{desktop: 'com.valvesoftware.Steam', name: 'Steam', icon: '', mime: '', wmclass: 'steam', cats: 'Game'}]}] : []}) }
  if (a == 'debian/status') { await wait(M.late / 2); return J(s, {installed: true}) }
  if (a == 'debian/apps') { await wait(M.late / 2); return J(s, {apps: M.apps ? [{id: 'discord', name: 'Discord', icon: '', mime: '', wmclass: 'discord', categories: 'Network'}] : []}) }
  return J(s, {}) }
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'), u = decodeURIComponent(u0); q.on('data', () => 0); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  if (u.startsWith('/api/')) return api(u, qs, s).catch(e => J(s, {error: e.message}, 500));
  const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': MT[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), c = await b.newContext({viewport: {width: 900, height: 640}}), errs = [];
  const pg = await c.newPage(); await pg.goto(`http://127.0.0.1:${PORT}/`); await pg.waitForFunction(() => typeof oaOpen == 'function' && typeof acctNew == 'function' && FSLOADED, null, {timeout: 30000});
  const a = await pg.evaluate(`(async()=>{svj('bd95setup',1);['oobe'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    const a=await acctNew('Ann','pw-one','admin');ACCTS=[a];window.__sys=1;saveUser();USER=a;await userLogin(a,'pw-one');svj(DESKADD(),['lx:com.valvesoftware.Steam','lx:deb-discord']);fsSave();fsFlush();await new Promise(r=>setTimeout(r,800));
    const hex=u=>[...new Uint8Array(u)].map(x=>x.toString(16).padStart(2,'0')).join('');return {id:a.id,pk:hex(await pbkBits('pw-one',a.ks,256)),fk:hex(FKRAW)}})()`);
  await pg.evaluate("Object.keys(localStorage).filter(k=>/debapps|lxk|lxinst/i.test(k)).forEach(k=>localStorage.removeItem(k))"); await pg.close();
  M.session = {ok: true, id: a.id, n: 'Ann', r: 'admin', pk: a.pk, fk: a.fk}; M.late = LATE;
  const oa = async (h, secs = 20) => { const x = await c.newPage(); x.on('pageerror', e => { if (!/volUpd|debian/.test(e.stack || e.message || '')) errs.push(e.message) });
    await x.addInitScript("window.__msgs=[];window.webkit={messageHandlers:{rudolfNative:{postMessage:m=>{__msgs.push(m)}}}};window.close=()=>{};"); await x.goto(`http://127.0.0.1:${PORT}/#app=${h}`);
    await x.waitForFunction(() => document.querySelector('.win.oamain') || window.__msgs.some(m => m.op == 'done' || m.op == 'close'), null, {timeout: secs * 1000}).catch(() => 0); await wait(1500);
    const r = await x.evaluate("({win:(document.querySelector('.win.oamain .tb .t')||{}).textContent||'',text:(document.querySelector('.win.oamain .appane')||{}).textContent||'',msgs:__msgs.filter(m=>m.op=='done'||m.op=='close')})"); await x.close(); return r };
  let r = await oa('do-desk&on=Steam&item=Properties');
  ok('1 an installed Linux app\'s icon, its list 3 s late: its Properties window opens and stays', /Steam Properties/.test(r.win) && /Steam/.test(r.text) && !r.msgs.length, r);
  r = await oa('do-desk&on=Discord&item=Properties'); ok('2 a Debian program\'s icon: the same', /Discord Properties/.test(r.win) && !r.msgs.length, r);
  r = await oa('do-desk&on=Calculator&item=Properties'); ok('3 a built-in app\'s icon: as before', /Calculator Properties/.test(r.win) && !r.msgs.length, r);
  r = await oa('do-smenu&a=&v=lx:com.valvesoftware.Steam&item=Properties'); ok('4 the Start menu\'s Properties for an installed app', /Steam Properties/.test(r.win) && !r.msgs.length, r);
  const t0 = Date.now(); r = await oa('do-desk&on=NoSuchThing&item=Properties', 25);
  ok('5 an icon that is not there: said, and the page closes (once the lists are in, not later)', !r.win && r.msgs.some(m => /no .NoSuchThing/.test(m.err || '')) && Date.now() - t0 < 16000, {r, ms: Date.now() - t0});
  ok('6 no page error', !errs.length, errs);
  await b.close(); srv.close(); const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
