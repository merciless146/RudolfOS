// 1.6.5 (docs/plan-1.6.5.md Part 22): a USB network adapter waits for an administrator, in Chromium, the baseline: the question's box
// (usbhold64.js), File Explorer's sidebar and the details (netadapt165.js), with a stand-in rudolfd that keeps the answers and refuses an
// "allow" that carries no administrator's permission.   node netadapt165_t.js [CHROME] [PICTURES]   (build the page first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8646, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
const mk = (dev, o) => Object.assign({dev, if: 'eth' + dev.slice(-1), usb: true, id: '0bda:8153:000001:00e04c000002', name: 'Turtle <img src=x onerror=window.__bad=1>', maker: 'Hak & Co', kind: 'usb', mac: '00:e0:4c:00:00:02', allowed: 'new', held: true, local: false, internet: true}, o || {});
let L = [], grant = false; const log = [], EVQ = [], EVW = [];
const ev = t => { EVQ.push(t); while (EVW.length) { const s = EVW.shift(); s.writeHead(200, {'content-type': 'application/json'}); s.end(JSON.stringify({ok: true, events: EVQ.splice(0).join('\n') + '\n'})) } };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]), P = new URLSearchParams(q.url.split('?')[1] || ''); q.on('data', () => {}); q.on('end', () => {
  const J = (c, o) => { s.writeHead(c, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
  if (u == '/') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  if (u.startsWith('/a/')) { const f = path.join(WWW, path.normalize(u)); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
  if (u == '/api/events/wait') { if (EVQ.length) return J(200, {ok: true, events: EVQ.splice(0).join('\n') + '\n'}); EVW.push(s); return void setTimeout(() => { const i = EVW.indexOf(s); if (i >= 0) { EVW.splice(i, 1); J(200, {ok: true, events: ''}) } }, 20000) }
  const a = u.slice(5), ask = L.find(x => x.usb && x.allowed == 'new' && x.held) || null; if (/^net\/adapter/.test(a) && q.method == 'POST') log.push(a + '?' + P);
  if (a == 'net/adapters') return J(200, {ok: true, adapters: L, ask});
  if (a == 'usb/hold' && q.method == 'GET') return J(200, {ok: true, locked: false, asker: true, keyboard: true, held: [], ask: ask && Object.assign({net: true}, ask), kept: []});
  const m = /^net\/adapter\/(\w+)$/.exec(a); if (m) { const x = L.find(y => y.dev == P.get('dev')); if (!x) return J(409, {ok: false, error: 'that adapter is not plugged in'});
    if ((m[1] == 'allow' || m[1] == 'local') && !grant) return J(403, {ok: false, error: 'an administrator must allow this'}); grant = false;
    if (m[1] == 'allow') { x.allowed = 'yes'; x.held = false } else if (m[1] == 'deny') { x.allowed = 'no'; x.held = true } else x.local = m[1] == 'local'; return J(200, {ok: true, message: 'ok'}) }
  if (u.startsWith('/api/')) return J(200, a == 'usb/hold/unlock' ? {ok: true, in: [], asked: []} : {ok: true}); s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1280, height: 900}}), q = s => p.evaluate(s), errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  const shot = n => OUT && (fs.mkdirSync(OUT, {recursive: true}), p.screenshot({path: path.join(OUT, n + '.png')}));
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof naWin == 'function' && typeof usbAsk == 'function' && typeof FSLOADED != 'undefined' && FSLOADED, null, {timeout: 60000});
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x',id:'ann'}];USER=ACCTS[0];window.__el=[];window.__yes=false;elevate=async(r,o)=>{__el.push([r,o&&o.fresh]);if(__yes)await fetch('/api/test/x');return __yes}})()`);
  const box = () => q(`(()=>{const x=document.querySelector('.usb64q');return x&&{t:x.textContent,b:[...x.querySelectorAll('button')].map(e=>e.textContent),i:x.querySelectorAll('img').length}})()`), press = w => q(`document.querySelector('.usb64q [data-a="${w}"]').click()`);
  ok('1. nothing plugged in: no question', !(await box()));
  L = [mk('1-2')]; ev('usb {"a":"ask","net":true,"dev":"1-2"}'); await wait(1200); let x = await box(); await shot('ask');
  ok('2. a new adapter: "A new network adapter was plugged in: use it?", its name as text, Don\'t use and Use it…', x && /A new network adapter was plugged in: use it\?/.test(x.t) && /Turtle <img/.test(x.t) && !x.i && x.b.join() == "Don't use,Use it…", x);
  await press('allow'); await wait(500);
  ok('3. Use it… asks an administrator, for exactly that request; refused there: nothing sent, not asked again and again', (await q('JSON.stringify(__el)')).includes('"net/adapter/allow"') && !log.length && !(await box()), [log, await box()]);
  await q('usbAsk()'); await wait(300); ok('...also not at the next look', !(await box()));
  await q('usbAskBox(null)'); ev('usb {"a":"ask","net":true,"dev":"1-2"}'); await wait(900); ok('4. plugged in again: asked again', !!(await box()));
  await press('deny'); await wait(700); ok('5. Don\'t use: no administrator needed, rudolfd is told', log.join() == 'net/adapter/deny?dev=1-2' && L[0].allowed == 'no' && !(await box()), log);
  // ---- File Explorer
  await q(`(async()=>{window.__X=explorer();await naLoad()})()`); await wait(900);
  const row = () => q(`(()=>{const g=__X.body.querySelector('.xsg[data-sec="Network adapters"]');return g&&[...g.querySelectorAll('.xsi')].map(d=>d.dataset.lab)})()`);
  x = await row(); ok('6. refused, it is still in File Explorer\'s sidebar, said so', x && x.length == 1 && / \(not allowed\)$/.test(x[0]), x);
  await q(`(()=>{const d=__X.body.querySelector('[data-adapter]'),r=d.getBoundingClientRect();d.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+20,clientY:r.top+8,button:2}))})()`); await wait(200);
  x = await q(`[...document.querySelectorAll('.cmi')].map(e=>e.textContent)`); await shot('menu'); ok('7. its right-click menu: the details, and allowing it', x.some(t => /Details and permissions/.test(t)) && x.some(t => /Allow it to use the network…/.test(t)), x);
  await q(`[...document.querySelectorAll('.cmi')].find(e=>/Details/.test(e.textContent)).click()`); await wait(700);
  const det = () => q(`(()=>{const w=wins.find(w=>w.__na);return w&&{t:w.body.textContent,c:[...w.body.querySelectorAll('input[type=checkbox]')].map(c=>[c.id,c.checked,c.disabled]),i:w.body.querySelectorAll('img').length}})()`);
  x = await det(); await shot('details'); ok('8. the details: what it says it is, its state, and the box, not ticked', x && /0bda:8153/.test(x.t) && /00:e0:4c:00:00:02/.test(x.t) && /Hak & Co/.test(x.t) && /Not allowed: not used/.test(x.t) && JSON.stringify(x.c) == '[["naAllow",false,false]]' && !x.i, x);
  log.length = 0; const tick = id => q(`document.getElementById('${id}').click()`);
  await tick('naAllow'); await wait(600); x = await det(); ok('9. ticked, the administrator says no: not ticked, nothing sent', !x.c[0][1] && !log.length, [x.c, log]);
  await q('__yes=true'); await tick('naAllow'); await wait(700); x = await det(); ok('10. a yes on the page alone is not enough: rudolfd refuses, the box stays as it is and says why', !x.c[0][1] && /administrator must allow/.test(x.t) && log.length == 1, x);
  grant = true; await tick('naAllow'); await wait(800); x = await det(); await shot('allowed'); ok('11. an administrator\'s yes: ticked, in use, and the second box appears', x.c.map(c => c.join()).join('|') == 'naAllow,true,false|naLocal,false,false' && L[0].allowed == 'yes', x);
  ok('...the sidebar says so too', !/not allowed/.test((await row())[0]), await row());
  await tick('naAllow'); await wait(700); x = await det(); ok('12. unticked: stopped at once, no administrator asked', x.c.length == 1 && !x.c[0][1] && L[0].allowed == 'no' && (await q('__el.length')) == 4, [x.c, await q('__el.length')]);
  L = [Object.assign(mk('2-1'), {dev: 'eth0', if: 'eth0', usb: false, id: 'mac:x', name: '', kind: 'ethernet', allowed: 'builtin', held: false, internet: false})]; ev('dev {"a":"add","t":"net","if":"eth0"}'); await wait(1000); x = await row();
  ok('13. a cable without internet is there too', x && x.join() == 'Wired network (eth0) (no internet)', x); ok('...and the details of the one unplugged say so', /not plugged in any more/.test((await det()).t));
  await q(`wins.filter(w=>w.__na).forEach(w=>w.close());naWin('eth0')`); await wait(600); grant = true; await tick('naLocal'); await wait(700); x = await det(); ok('14. its own devices allowed, by an administrator', x.c.join() == 'naLocal,true,false' && L[0].local && /used for its own devices only/.test(x.t), x);
  L = []; ev('usb {"a":"denied","net":true,"dev":"1-2"}'); await wait(900); ok('15. nothing left: no section', !(await row()));
  ok('16. nothing a device says of itself became HTML; no page errors', !(await q('window.__bad')) && !errs.length, errs);
  await b.close(); srv.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
