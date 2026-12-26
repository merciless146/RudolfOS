// 1.6.3: installing made simpler, in the desktop page with a stand-in rudolfd, in Chromium. A live start asks once after
// signing in: install on this computer, keep the files on the stick, or not now; Install here lists the computer's own disks
// first and cannot install onto the stick it started from. node install163_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 300) : '')) };
const T = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html'};
// the stick Rudolf OS started from (sdb), the computer's own disk (nvme0n1), and another stick (sdc)
const STICK = {name: 'sdb', bytes: 32e9, removable: true, model: 'SanDisk', partitions: [{name: 'sdb1', bytes: 9e8, fs: 'iso9660', label: 'RUDOLF_OS', mount: '/live/media'}]};
const OWN = {name: 'nvme0n1', bytes: 512e9, removable: false, model: 'Laptop SSD', partitions: [{name: 'nvme0n1p1', bytes: 512e9, fs: 'ntfs', label: 'Windows', mount: ''}]};
const OTHER = {name: 'sdc', bytes: 16e9, removable: true, model: 'Kingston', partitions: [{name: 'sdc1', bytes: 16e9, fs: 'vfat', label: 'PHOTOS', mount: ''}]};
const M = {live: true, keep: true, disks: [STICK, OWN, OTHER]};
const api = a => {
  if (a == 'info') return {ok: true, live: M.live, persistent: false, media: 'usb', mediaDev: '/dev/sdb1', boot: 'uefi', bootSecure: 1, recovery: false};
  if (a == 'disks') return {ok: true, disks: M.disks};
  if (a == 'keepfiles') return M.keep ? {ok: true, possible: true, disk: 'sdb', freeBytes: 30e9} : {ok: true, possible: false, reason: 'no free space'};
  if (a == 'check' || a == 'install/images') return {ok: true, images: []};
  return {ok: true};
};
const srv = http.createServer((q, s) => { const [u0] = q.url.split('?'); const u = decodeURIComponent(u0);
  q.on('data', () => {}); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"usb",live:1,recovery:0};</script>')) }
    if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(api(u.slice(5)))) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(8613, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const p = await b.newPage(); p.on('pageerror', e => /toUpperCase/.test(e.message) || console.log('page error:', e.message));
  const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:8613/'); await p.waitForFunction(() => typeof kfOffer == 'function' && typeof instStartDisk == 'function', null, {timeout: 30000});
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});document.querySelectorAll('.rmodal').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.elevate=async()=>true;try{localStorage.removeItem('rudolf.kfAsked')}catch(e){}return 1})()`);
  ok('1. the start-up drive by mediaDev: sdb1 -> sdb, nvme0n1p2 -> nvme0n1, mmcblk0p1 -> mmcblk0; none when installed',
    await q("[instStartDisk({live:true,mediaDev:'/dev/sdb1'}),instStartDisk({live:true,mediaDev:'/dev/nvme0n1p2'}),instStartDisk({live:true,mediaDev:'/dev/mmcblk0p1'}),instStartDisk({live:false,mediaDev:'/dev/sdb1'})].join()") == 'sdb,nvme0n1,mmcblk0,');
  ok('2. a live start on a computer with a disk of its own can install', (await q('kfDisks()')).map(k => k.name).join() == 'nvme0n1');
  M.disks = [STICK, OTHER];
  ok('3. ...not with only sticks plugged in (the one it started from among them)', !(await q('kfDisks()')).length);
  M.disks = [STICK, OWN, OTHER]; M.live = false;
  ok('4. ...nor on an installed system', !(await q('kfDisks()')).length);
  M.live = true;
  // the offer: both choices, Install first
  await q("(async()=>{kfOffer(await kfStatus(),await kfDisks());return 1})()"); await wait(300);
  // (1.6.5, plan-1.6.5 Part 9 item 4: the ways are choices, Continue goes on; the whole question is liveinst165_t.js's)
  let d = await q("(()=>{const o=document.querySelector('.rmodal');return o?[o.innerText,[...o.querySelectorAll('input[type=radio]')].map(r=>r.value+(r.checked?'*':'')),[...o.querySelectorAll('.rmrow button')].map(b=>b.textContent+(b.disabled?'(off)':'')),document.activeElement.value]:null})()");
  ok('5. the offer says it runs live and names both choices, with the free space; nothing chosen while the disk has something on it', d && /running from a USB stick/.test(d[0]) && /lost when you shut down/.test(d[0]) && /Install on this computer/.test(d[0]) && /Free space: \d+(\.\d)? GB/.test(d[0]) && d[1].join() == 'disk,keep' && d[2].join('|') == 'Not now|Continue(off)' && d[3] == 'disk', d);
  await q("kfInstall()"); await q("document.querySelector('.rmodal').remove()"); await wait(1500);
  d = await q("(()=>{const rows=[...document.querySelectorAll('.dsk .acr')].map(r=>[r.firstChild.textContent,[...r.querySelectorAll('button')].map(b=>b.textContent+(b.disabled?'(off)':'')).join('|')]);return [!!document.querySelector('.rmodal'),rows]})()");
  ok('6. kfInstall() with no disk named opens Update and recovery and presses nothing', d && !d[0] && d[1].length == 3, d);
  ok('7. ...the computer\'s own disk first, the sticks after', d[1].map(r => r[0].split(' ')[1]).join() == 'nvme0n1,sdb,sdc', d[1]);
  // (1.6.3 Part 12, item 3: the computer's own disk, with another system's partition on it, also offers Install beside; a stick never does)
  ok('8. ...the stick it started from cannot be installed onto, and says so; the other drives can', /Started from this drive\(off\)/.test(d[1][1][1]) && d[1][0][1] == 'Install beside…|Install here…' && d[1][2][1] == 'Install here…', d[1]);
  // a stick with no room to keep files: only Install
  M.keep = false; await q("(()=>{wins.slice().forEach(w=>w.close());return 1})()");
  await q("(async()=>{kfOffer(await kfStatus(),await kfDisks());return 1})()"); await wait(300);
  d = await q("(()=>{const o=document.querySelector('.rmodal');return o?[o.innerText,[...o.querySelectorAll('button,input[type=radio]')].map(b=>b.value||b.textContent)]:null})()");
  ok('9. no free space on the stick: only Install and Not now', d && d[1].join('|') == 'disk|Not now|Continue' && !/Keep my files/.test(d[0]), d);
  await q("document.querySelector('.rmodal .c').click()");
  ok('10. Not now is remembered', await q("localStorage.getItem('rudolf.kfAsked')") == '1');
  // an installed computer, as before: only the keep offer (kept for a stick made with Make a stick, which is not live)
  M.keep = true; await q("(async()=>{kfOffer(await kfStatus(),false);return 1})()"); await wait(300);
  d = await q("(()=>{const o=document.querySelector('.rmodal');return o?[o.querySelector('h3').textContent,[...o.querySelectorAll('button')].map(b=>b.textContent)]:null})()");
  ok('11. with nothing to install onto: the keep offer as before', d && /Keep your files on this USB stick/.test(d[0]) && d[1].join('|') == 'Not now|Keep my files…', d);
  await b.close(); srv.close();
  const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL', e); process.exit(1) });
