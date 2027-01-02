// 1.6.5 (the owner, 2027-01-01: "The edge of the screen also appears to not fill when the window is maximized ... across almost every PC"): a maximized
// window fills its part of the screen to the last pixel: with the taskbar at each side, with high contrast's 2 px edge, with the development link's
// banner; its restored size is as it was. In Chromium; Native's own is in native59_t.sh 36 and csd161_t.sh 21.
//   node maxfill165_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = +process.env.MAXF_PORT || 8654, R = [];
const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' - ' + JSON.stringify(d).slice(0, 500))) };
const MT = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff'};
const srv = http.createServer((q, s) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u == '/') u = '/index.html'; const f = path.join(WWW, path.normalize(u));
  if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() } s.writeHead(200, {'content-type': MT[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1280, height: 800}}), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof maxToggle == 'function' && typeof FSLOADED != 'undefined' && FSLOADED, null, {timeout: 30000});
  await p.evaluate(`(async()=>{svj('bd95setup',1);['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');
    S.reduce=1;document.head.insertAdjacentHTML('beforeend',typeof ttUi=='function'?ttUi\`<style>*{transition:none!important;animation:none!important}</style>\`:'');return 1})()`);
  const look = () => p.evaluate(`(()=>{const W=window.__mw||(window.__mw=win('Try','',420,300)),e=W.el;W.focus();if(!e.classList.contains('max')){window.__was=[e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight];maxToggle(W)}
    return new Promise(r=>setTimeout(()=>{const a=e.getBoundingClientRect(),b=document.getElementById('bar').getBoundingClientRect(),o={win:[a.left,a.top,a.right,a.bottom].map(x=>Math.round(x*10)/10),bar:[b.left,b.top,b.right,b.bottom].map(x=>Math.round(x*10)/10)};
     maxToggle(W);setTimeout(()=>{o.back=String([e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight])==String(window.__was);r(o)},600)},600))})()`);
  const bar = s => p.evaluate(`(()=>{document.body.classList.remove('top','left','right');if('${s}'!='bottom')document.body.classList.add('${s}');dispatchEvent(new Event('resize'));return 1})()`);
  const near = (a, b) => Math.abs(a - b) <= 1;
  let r = await look(); ok('1 taskbar at the bottom: from the left edge to the right one, down to the taskbar', r.win[0] == 0 && r.win[1] == 0 && r.win[2] == 1280 && near(r.win[3], r.bar[1]) && r.back, r);
  await bar('top'); r = await look(); ok('2 at the top: to the right and the bottom edge', r.win[0] == 0 && r.win[2] == 1280 && r.win[3] == 800 && r.win[1] >= r.bar[3] - 1 && r.back, r);
  await bar('left'); r = await look(); ok('3 at the left: beside it, to the right and the bottom edge', r.win[0] >= r.bar[2] - 1 && r.win[1] == 0 && r.win[2] == 1280 && r.win[3] == 800 && r.back, r);
  await bar('right'); r = await look(); ok('4 at the right: from the left edge to it, to the bottom edge', r.win[0] == 0 && r.win[2] <= r.bar[0] + 1 && r.bar[0] - r.win[2] <= 5 && r.win[3] == 800 && r.back, r);
  await bar('bottom'); await p.evaluate("document.documentElement.classList.add('hc')"); r = await look(); ok('5 high contrast, a 2 px edge: the same, nothing past the screen', r.win[2] == 1280 && near(r.win[3], r.bar[1]) && r.back, r);
  await p.evaluate("document.documentElement.classList.remove('hc')");
  r = await p.evaluate(`(async()=>{const W=window.__mw,e=W.el,w=()=>new Promise(r=>setTimeout(r,700));maxToggle(W);await w();devlRoom(1);await w();const a=e.getBoundingClientRect(),d=document.getElementById('desk').getBoundingClientRect();const o=[a.left,a.top-d.top,a.right,d.bottom-a.bottom];devlRoom(0);await w();const c=e.getBoundingClientRect();maxToggle(W);return {on:o,off:[c.left,c.top,c.right]}})()`);
  ok('6 maximized while the development link\'s banner comes and goes: filled both times', String(r.on) == '0,0,1280,4' && String(r.off) == '0,0,1280', r);
  r = await p.evaluate(`(async()=>{const W=window.__mw,e=W.el,w=()=>new Promise(r=>setTimeout(r,700)),c=()=>[e,e.querySelector('.tb'),e.querySelector('.body')].map(x=>getComputedStyle(x).borderRadius).join();maxToggle(W);await w();const a=c();maxToggle(W);await w();return[a,c()]})()`);
  ok('8 its corners are square while it is maximized (the desktop showed in them), round again after', r[0] == '0px,0px,0px' && r[1] == '8px,7px 7px 0px 0px,0px 0px 7px 7px', r);
  ok('7 no page error', !errs.length, errs);
  await b.close(); srv.close(); const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
