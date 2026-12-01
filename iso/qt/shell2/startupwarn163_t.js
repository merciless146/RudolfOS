// 1.6.3 (the owner, 2026-11-30, after the Dell): Install here that ends with install.sh's STARTUP-WARNING (the drive got older
// start-up files than its system) is shown as a warning, with its text, never as "Rudolf OS is installed"; an install
// without it as before. A stand-in rudolfd, in Chromium.   node startupwarn163_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 400) : '')) };
const STICK = {name: 'sdb', bytes: 32e9, removable: true, model: 'SanDisk', partitions: [{name: 'sdb1', bytes: 9e8, fs: 'iso9660', label: 'RUDOLF_OS', mount: '/live/media'}]};
const OWN = {name: 'sda', bytes: 240e9, removable: false, model: 'KINGSTON SUV500M', partitions: []};
const WARNLOG = 'Step 1/5: copying Rudolf OS (44 MiB) to /dev/sda ...\nRudolf OS is installed\nSTARTUP-WARNING: Rudolf OS is installed on /dev/sda, but its start-up files could not be had (no internet), so it starts its system by handing over from older start-up files, which does not work on every computer. Before restarting: connect to the internet and press Install here again.\n';
const M = {log: WARNLOG, posts: []};
const api = (a, m) => {
  if (m == 'POST') M.posts.push(a);
  if (a == 'info') return {ok: true, live: true, persistent: true, media: 'usb', mediaDev: '/dev/sdb1', boot: 'uefi', bootSecure: 1, recovery: false};
  if (a == 'disks') return {ok: true, disks: [STICK, OWN]};
  if (a == 'job') return {ok: true, running: false, status: 0, log: M.log};
  if (a == 'install/images') return {ok: true, images: []};
  return {ok: true};
};
const srv = http.createServer((q, s) => { const [u0] = q.url.split('?'); const u = decodeURIComponent(u0);
  q.on('data', () => {}); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"usb",live:1,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 800);
    if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(api(u.slice(5), q.method))) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(8765, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = []; p.on('pageerror', e => /toUpperCase/.test(e.message) || errs.push(String(e.message)));  // (the stand-in's info has no vendor, as install163_t)
  const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:8765/'); await p.waitForFunction(() => typeof settings == 'function' && typeof instStartDisk == 'function', null, {timeout: 30000});
  await q(`(()=>{try{svj('bd95setup',1);localStorage.setItem('rudolf.kfAsked','1')}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});document.querySelectorAll('.sdlg,.rmodal').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.elevate=async()=>true;window.bringStep=async()=>true;window.__nn=[];const o=notify;notify=function(t,m,op){__nn.push([t,m,op&&op.kind]);return o.apply(this,arguments)};return 1})()`);
  const install = async () => {
    await q("(()=>{document.querySelectorAll('.sdlg,.rmodal').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());settings('upd');return 1})()"); await wait(2500);
    const clicked = await q("(()=>{const r=[...document.querySelectorAll('.sc .dsk > div')].find(x=>/sda/.test(x.textContent));if(!r)return 'no row';const bs=[...r.querySelectorAll('button')];const bt=bs.find(x=>/Install here/.test(x.textContent));if(!bt)return 'no button';bt.click();return 'ok'})()");
    await wait(600);
    await q("(()=>{const bt=[...document.querySelectorAll('.sdlg button')].find(x=>/Erase and install/.test(x.textContent));bt&&bt.click();return 1})()"); await wait(2500);
    return [clicked, await q("(()=>{const o=[...document.querySelectorAll('.sdlg')].pop();return o?[o.querySelector('h3')?.textContent||'',o.textContent]:null})()"), await q('__nn.slice(-1)[0]')];
  };
  let [c, d, n] = await install();
  ok('1. Install here, its log ending in STARTUP-WARNING: said as a warning, its text shown, never "Rudolf OS is installed"', c == 'ok' && d && /Installed, but not ready to start everywhere/.test(d[0]) && /handing over from older start-up files/.test(d[1]) && n && /with a warning/.test(n[0]) && n[2] == 'error', [c, d, n]);
  ok('...and the install was asked of rudolfd as before', M.posts.some(x => /^install$/.test(x)), M.posts);
  M.log = 'Step 1/5: copying Rudolf OS ...\nRudolf OS is installed on /dev/sda. Remove the disc or USB drive and restart.\n'; await q('__nn.length=0');
  [c, d, n] = await install();
  ok('2. without it: "Rudolf OS is installed" as before', d && /Rudolf OS is installed/.test(d[0]) && n && n[0] == 'Rudolf OS is installed', [c, d, n]);
  ok('3. no page errors', errs.length == 0, errs);
  console.log(`${R.filter(Boolean).length}/${R.length} passed`); await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2) });
