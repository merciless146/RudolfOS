// 1.6.3 (docs/plan-1.6.3.md Part 12, item 3; the owner, 2026-12-01: "Implement"): Settings › Update and recovery's "Install
// beside…" and "Remove Rudolf OS from this drive…" (desktop/beside63.js), a stand-in rudolfd, in Chromium: shown on the
// computer's own drives with other systems (never the stick it runs from, a removable drive, or a drive without other systems),
// Remove on a drive with Rudolf OS beside others; the plan (a dry run) shown without the lines meant for install.sh; the size
// chosen from its range, and the plan read again with it; the install asked with the disk's name twice, the size and an
// administrator's name and password; its messages shown; the removal the same; Native's page of one action has both.
//   node beside63_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const STICK = {name: 'sdb', bytes: 32e9, removable: true, model: 'SanDisk', partitions: [{name: 'sdb1', bytes: 9e8, fs: 'iso9660', label: 'RUDOLF_OS', mount: '/live/media'}, {name: 'sdb3', bytes: 3e10, fs: 'ext4', label: 'RUDOLFDATA', mount: '/persist'}]};
const WIN = {name: 'nvme0n1', bytes: 512e9, removable: false, model: 'Samsung 980', partitions: [{name: 'nvme0n1p1', bytes: 1e8, fs: 'vfat', label: ''}, {name: 'nvme0n1p2', bytes: 1.6e7, fs: '', label: ''}, {name: 'nvme0n1p3', bytes: 3e11, fs: 'ntfs', label: 'Windows'}, {name: 'nvme0n1p4', bytes: 6e8, fs: 'ntfs', label: ''}]};
const BES = {name: 'sda', bytes: 256e9, removable: false, model: 'KINGSTON', partitions: [{name: 'sda1', bytes: 1e8, fs: 'vfat', label: ''}, {name: 'sda3', bytes: 1e11, fs: 'ntfs', label: 'Windows'}, {name: 'sda5', bytes: 2.6e8, fs: 'vfat', label: 'RUDOLFBOOT'}, {name: 'sda6', bytes: 1.3e8, fs: 'iso9660', label: 'RUDOLF_OS'}, {name: 'sda7', bytes: 5e10, fs: 'ext4', label: 'RUDOLFDATA'}]};
const EMPTY = {name: 'sdc', bytes: 128e9, removable: false, model: 'Blank SSD', partitions: []};
const PLAN = s => `Install beside the other systems on /dev/nvme0n1: a dry run (nothing is written).
Drive: /dev/nvme0n1, 476.9 GB, GPT, 512-byte sectors.
Free area to use: 93.1 GB (sectors 630784000-826034175), the largest of 16 GB or more.
Rudolf OS can take from 16 GB to 92 GB of it; ${s ? `it takes ${s} GB, and the rest (${92 - s}.1 GB) stays free right after it, so Rudolf OS can grow into it later.` : 'it takes all of it (--size GB leaves the rest free right after it, to grow into later).'}
  3. A new partition 7, "RUDOLFDATA" (Linux file system, ext4), sectors 631570432-826034175 (92.7 GB): Rudolf OS's system, its updates and your files.
part 5 630784000 631308287 esp RUDOLFBOOT
part 6 631308288 631570431 linux RUDOLFMEDIA
part 7 631570432 826034175 linux RUDOLFDATA
table 0d5356b7:d41e85b2
The plan can be done. Nothing was written.`;
const M = {posts: [], gets: [], log: 'Adding Rudolf OS\'s three partitions to the partition table ...\nRudolf OS is installed beside the other systems on /dev/nvme0n1. Remove the USB stick and restart.\n'};
const api = (a, qs, m, body) => {
  if (m == 'POST') M.posts.push([a + '?' + qs, body]); else M.gets.push(a + '?' + qs);
  if (a == 'info') return {ok: true, live: false, persistent: true, media: 'usb', mediaDev: '/dev/sdb1', boot: 'uefi', bootSecure: 1, recovery: false};
  if (a == 'disks') return {ok: true, disks: [STICK, WIN, BES, EMPTY]};
  if (a == 'job') return {ok: true, running: false, status: 0, log: M.log};
  if (a == 'install/images') return {ok: true, images: []};
  if (a == 'install/beside-plan') { const s = new URLSearchParams(qs).get('size'); return {ok: true, can: true, plan: PLAN(s ? +s : 0)} }
  return {ok: true};
};
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); let body = '';
  q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"usb",live:1,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 800);
    if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(api(u.slice(5), qs || '', q.method, body))) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(8672, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = []; p.on('pageerror', e => /toUpperCase/.test(e.message) || errs.push(String(e.message)));
  const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:8672/'); await p.waitForFunction(() => typeof settings == 'function' && typeof besideDlg == 'function', null, {timeout: 30000});
  await q(`(()=>{try{svj('bd95setup',1);localStorage.setItem('rudolf.kfAsked','1')}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});document.querySelectorAll('.sdlg,.rmodal').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.__el=[];window.elevate=async(r,o)=>{__el.push(r);return o&&o.cred?{n:'Ann',p:'sesame'}:true};window.__nn=[];const o=notify;notify=function(t,m,op){__nn.push([t,m,op&&op.kind]);return o.apply(this,arguments)};return 1})()`);
  await q("(()=>{settings('upd');return 1})()"); await wait(3500);
  const rows = await q("[...document.querySelectorAll('.sc .dsk > .acr')].map(r=>[r.firstChild.textContent.split(' — ')[0],[...r.querySelectorAll('button')].map(b=>b.textContent)])");
  const row = n => (rows.find(r => r[0].includes(' ' + n)) || [0, []])[1];
  ok('1. the Windows drive has "Install beside…" (before Install here); the stick it runs from, a drive without other systems: none', row('nvme0n1').join('|') == 'Install beside…|Install here…' && !row('sdb').some(x => /beside/.test(x)) && !row('sdc').some(x => /beside|Remove Rudolf/.test(x)), rows);
  ok('2. a drive with Rudolf OS beside Windows: "Remove Rudolf OS from this drive…" (and its Replace the boot files, Install here as before)', row('sda').includes('Remove Rudolf OS from this drive…') && !row('sda').includes('Install beside…') && row('sda').includes('Install here…'), rows);
  await q("(()=>{[...document.querySelectorAll('.sc .dsk .bs63')][0].click();return 1})()"); await wait(1500);
  const w1 = await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));if(!W)return null;const b=W.el;return {plan:b.querySelector('.bsplan').textContent,size:b.querySelector('.bssize').value,max:b.querySelector('.bssize').max,min:b.querySelector('.bssize').min,go:!b.querySelector('.bsgo').disabled}})()");
  ok('3. the window: the plan read (a dry run) and shown whole, without the lines meant for install.sh; the size from 16 to 92 GB, all of it first; Install beside… allowed', w1 && /Rudolf OS can take from 16 GB to 92 GB/.test(w1.plan) && !/^part |^table /m.test(w1.plan) && w1.min == '16' && w1.max == '92' && w1.size == '92' && w1.go && M.gets.some(g => g == 'install/beside-plan?disk=nvme0n1'), w1);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));W.el.querySelector('.bssize').value='40';W.el.querySelector('.bsagain').click();return 1})()"); await wait(1000);
  const p2 = await q("wins.find(w=>w.el.querySelector('.bsplan')).el.querySelector('.bsplan').textContent");
  ok('4. a size chosen (40 GB): the plan read again with it, the rest said free after it', M.gets.includes('install/beside-plan?disk=nvme0n1&size=40') && /it takes 40 GB, and the rest/.test(p2), [M.gets, p2]);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));W.el.querySelector('.bssize').value='99';W.el.querySelector('.bsagain').click();return 1})()"); await wait(500);
  ok('5. a size out of its range: said, not asked', (await q("__nn.slice(-1)[0]"))[1] == 'Choose from 16 to 92 GB.' && !M.gets.includes('install/beside-plan?disk=nvme0n1&size=99'));
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));W.el.querySelector('.bssize').value='40';W.el.querySelector('.bsgo').click();return 1})()"); await wait(500);
  const dl = await q("(()=>{const o=[...document.querySelectorAll('.sdlg')].pop();return o?o.textContent:''})()");
  await q("(()=>{const bt=[...document.querySelectorAll('.sdlg button')].find(x=>x.textContent=='Install beside');bt&&bt.click();return 1})()"); await wait(2500);
  const ip = M.posts.find(x => x[0].startsWith('install/beside?'));
  ok('6. Install beside: confirmed (nothing of the other systems written; BitLocker\'s key; power), then asked with the disk\'s name twice, the size, and an administrator\'s name and password', /Nothing of the other systems is written/.test(dl) && /BitLocker/.test(dl) && ip && ip[0] == 'install/beside?disk=nvme0n1&confirm=nvme0n1&size=40' && JSON.parse(ip[1]).n == 'Ann' && JSON.parse(ip[1]).p == 'sesame', [dl, M.posts]);
  const n6 = await q("__nn.slice(-1)[0]"); const jl = await q("wins.find(w=>w.el.querySelector('.bsplan')).el.querySelector('.bsjob').textContent");
  ok('7. ...its messages shown as they come, and "installed" said with what to do next', /installed beside the other systems/.test(jl) && n6[0] == 'Rudolf OS is installed beside the other systems', [jl, n6]);
  await q("(()=>{document.querySelectorAll('.sdlg').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());settings('upd');return 1})()"); await wait(3500);
  await q("(()=>{[...document.querySelectorAll('.sc .dsk .bsrm63')][0].click();return 1})()"); await wait(800);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsrm'));W.el.querySelector('.bsrm').click();return 1})()"); await wait(400);
  const d2 = await q("(()=>{const o=[...document.querySelectorAll('.sdlg')].pop();return o?o.textContent:''})()");
  await q("(()=>{const bt=[...document.querySelectorAll('.sdlg button')].find(x=>x.textContent=='Erase Rudolf OS');bt&&bt.click();return 1})()"); await wait(2500);
  const rp = M.posts.find(x => x[0].startsWith('install/beside-remove?'));
  ok('8. Remove Rudolf OS from this drive: says what is erased and that it cannot be brought back; asked with the disk\'s name twice and an administrator\'s password', /cannot be brought back/.test(d2) && rp && rp[0] == 'install/beside-remove?disk=sda&confirm=sda' && JSON.parse(rp[1]).p == 'sesame', [d2, M.posts]);
  const oa = fs.readFileSync(path.join(__dirname, '../../../desktop/oneapp59.js'), 'utf8'), nat = fs.readFileSync(path.join(__dirname, '../../sys/rudolf-native.c'), 'utf8'), nu = fs.readFileSync(path.join(__dirname, '../../sys/apps/settings_upd.c'), 'utf8');
  ok('9. Native: the same windows in a page of one action ("storgo beside DISK", "storgo besiderm DISK"), allowed by the shell, opened at once (no administrator\'s prompt of their own first: the window\'s question asks once, as on the page); its drive rows have both buttons', /beside:\(\)=>\/\^\[a-z0-9\]\{2,16\}\$\/\.test\(p\)&&typeof besideDlg=='function'&&besideDlg\(p\)/.test(oa) && /"beside", "besiderm",( "grow",)?( "[a-z]+",)* NULL \}/.test(nat) && /"storgo beside %s"/.test(nu) && /"storgo besiderm %s"/.test(nu) && /Remove Rudolf OS from this drive…/.test(nu) && /"Install beside…"/.test(nu) && !/beside_elev/.test(nu) && /k->name\); rui_shell\(SW, a\); set_note/.test(nu));
  ok('10. no page errors', errs.length == 0, errs);
  console.log(`${R.filter(Boolean).length}/${R.length} passed`); await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2) });
