// 1.6.4 (docs/plan-1.6.4.md Part 21 item 16): Oracle's address box shows the page's own address. It was left alone whenever it
// had the keyboard, and it keeps the keyboard after Enter and while a real tab is pressed: so it showed a shop's address while
// the page had moved to a sign-in provider's (seen in the Oracle test on Native). Now only what the person has typed and not yet
// sent or dropped is kept. In the desktop page (iso/www/index.html, built by build19.py) in Chromium; the tabs' engine stood in
// (rudolf-webkit's messages, as oracle58_t.js).
//   node oraaddr164_t.js [CHROME]     (port 8619)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const M = {posts: [], fedcm: false};
const api = (a, q, method) => {
  if (method == 'POST') M.posts.push(a + (q ? '?' + q : ''));
  if (a == 'web/fedcm') { if (method == 'POST') M.fedcm = /on=1/.test(q); return {ok: true, on: M.fedcm, running: false} }
  if (a == 'web/status') return {ok: true, running: true, shown: true};
  if (a == 'events') return {ok: true, events: ''};
  if (a == 'info') return {ok: true, backlight: false, live: 0, boot: 'uefi', kernel: 'test'};
  return {ok: true};
};
let WK = true;
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  q.on('data', () => {}); q.on('end', async () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"webkit"};' + (WK ? 'window.__out=[];window.webkit={messageHandlers:{rudolfShell:{postMessage:m=>__out.push(m)}}};' : '') + '</script>')) }
    if (u == '/api/events/wait') await new Promise(r => setTimeout(r, 800));
    if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(api(u.slice(5) == 'events/wait' ? 'events' : u.slice(5), qs, q.method))) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(8619, '127.0.0.1');
const prep = "(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.__net=false;return 1})()";
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  const p = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack.slice(0, 300)));
  await p.goto('http://127.0.0.1:8619/'); await p.waitForFunction(() => typeof rtChromium == 'function' && typeof browser == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s); await q(prep);
  await q("__rwkIn({rudolfShell:'hello',version:'webkit-1.5.8',caps:['tabs','dark']})"); await p.waitForTimeout(200);
  await q("browser('https://shop.example/cart')"); await p.waitForTimeout(600);
  const tid = JSON.stringify((await q("__out.find(m=>m.rudolfShell=='tab'&&m.op=='open')")).tid);
  const AD = "wins.at(-1).body.querySelector('.ad')", val = () => q(AD + ".value"), moved = async u => { await q(`__rwkIn({rudolfShell:'tabev',tid:${tid},ev:'nav',url:${JSON.stringify(u)},back:true,fwd:false})`); await p.waitForTimeout(250) };
  const box = await q(`(()=>{const r=${AD}.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  ok('0. Oracle shows the page it opened', await val() == 'https://shop.example/cart', await val());
  // 1. the box pressed (it has the keyboard, nothing typed), then the page moves on
  await p.mouse.click(box[0], box[1]); await p.waitForTimeout(150);
  ok('1a. pressed, the address box has the keyboard', await q(`document.activeElement===${AD}`));
  await moved('https://accounts.provider.example/signin?from=shop');
  ok('1b. ...the page moved to the sign-in provider\'s: the box shows the provider\'s address, not the shop\'s', await val() == 'https://accounts.provider.example/signin?from=shop', await val());
  ok('1c. ...still with the keyboard, the address selected (typing replaces it)', await q(`document.activeElement===${AD}&&${AD}.selectionStart==0&&${AD}.selectionEnd==${AD}.value.length`));
  // 2. something typed and not sent is never taken away
  await p.keyboard.type('rudolf os'); await moved('https://accounts.provider.example/step2');
  ok('2. what the person is typing stays while the page moves on', await val() == 'rudolf os', await val());
  // 3. Escape drops it: the page's address again
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  ok('3. Escape: the page\'s own address again, the keyboard let go', await val() == 'https://accounts.provider.example/step2' && await q(`document.activeElement!==${AD}`), await val());
  // 4. an address typed and sent with Enter (the box keeps the keyboard): the page's redirect is shown
  await p.mouse.click(box[0], box[1]); await p.keyboard.type('https://old.example/'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  const still = await q(`document.activeElement===${AD}`); await moved('https://www.new.example/welcome');
  ok('4. after Enter, where the page went is shown (old.example sent on to www.new.example)', await val() == 'https://www.new.example/welcome', [still, await val()]);
  // 5. typed, then the page pressed (the box loses the keyboard): the page's address at its next move
  await p.mouse.click(box[0], box[1]); await p.keyboard.type('half an addr'); await q(`${AD}.blur()`); await moved('https://www.new.example/two');
  ok('5. typed and left: the page\'s address at its next move', await val() == 'https://www.new.example/two', await val());
  ok('6. no error in the page', !errs.length, errs);
  await b.close(); srv.close(); srv.closeAllConnections && srv.closeAllConnections(); console.log(`${R.filter(Boolean).length}/${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('ERROR', e.stack); process.exit(1) });
