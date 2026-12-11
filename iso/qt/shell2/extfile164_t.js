// 1.6.4 (docs/plan-1.6.4.md Part 2, item 1): Settings › Update and recovery › System extensions › Install from a file… (sysext60.js):
// the file goes to a stand-in rudolfd's sysext/file/look, which keeps it and checks it as an install would; a refused one says its
// "Refused: …" line and shows nothing else; a good one is shown (its name, version, files and the list, kernel modules, its start
// script, the key, the version installed now, the plain words about the risk); Install asks the administrator with the password and
// sends it with that very file's SHA-256 (sysext/file/install?id=…), then the job as the list's Install follows it; Cancel forgets
// the file (sysext/file/forget); a standard account and Guest cannot install.   node extfile164_t.js [CHROME]
// (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const FILES = {good: Buffer.concat([Buffer.from('rpk'), Buffer.alloc(8192, 7)]), bad: Buffer.concat([Buffer.from('rpk'), Buffer.alloc(8192, 9)])};
FILES.bad.write('BAD', 0);
const SHA = crypto.createHash('sha256').update(FILES.good).digest('hex');
const M = {looks: 0, posts: [], forgot: 0, job: null, installed: []};
const LOOK = {ok: true, name: 'hello', version: '1.1', title: 'Hello extension', summary: 'A greeting for the terminal', license: 'MIT',
  kernel: '6.18.9', base: 'ab'.repeat(32), size: 3355443, sha256: SHA, key: 'SYz3Q0Jq0p7oQ0Z0v0Q0Z0v0Q0Z0v0Q0Z0v0Q0Z0v0=', releaseKey: true,
  files: 15, modules: 2, start: true, more: 3,
  list: ['/usr/bin/hello-ext', '/usr/share/hello/readme', '/lib/firmware/hello.bin', '/lib/modules/6.18.9/extra/hello.ko'],
  installed: '1.0'};
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const bufs = [];
  q.on('data', d => bufs.push(d)); q.on('end', () => {
    const body = Buffer.concat(bufs); const J = (o, c) => { s.writeHead(c || 200, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 800);
    if (u == '/api/sysext/status') return J({ok: true, persistent: true, base: 'ab'.repeat(32), kernel: '6.18.9', started: 'with extensions', installed: M.installed, available: []});
    if (u == '/api/sysext/file/look' && q.method == 'POST') { M.looks++;
      if (body.includes('BAD')) return J({ok: false, error: 'Refused: the signature is not from a trusted key'}, 422);
      return J(Object.assign({}, LOOK, {sha256: crypto.createHash('sha256').update(body).digest('hex')})) }
    if (u.startsWith('/api/sysext/file/install') && q.method == 'POST') { const id = new URLSearchParams(qs || '').get('id'); M.posts.push([id, body.toString()]);
      const p = JSON.parse(body.toString() || '{}'); if (p.n != 'Ann' || p.p != 'pw-ann') return J({ok: false, error: 'Wrong password.'}, 403);
      if (id != SHA) return J({ok: false, error: 'no file was checked: choose it again'}, 409);
      M.job = {n: 0, name: 'hello'}; return J({ok: true, message: 'started'}) }
    if (u == '/api/sysext/file/forget' && q.method == 'POST') { M.forgot++; return J({ok: true, message: 'forgotten'}) }
    if (u == '/api/job') { if (!M.job) return J({ok: true, running: false, status: 0, log: ''}); M.job.n++;
      const done = M.job.n > 2, log = 'Checking the file\n' + (done ? 'Installed the system extension hello 1.1: it is in use after the next restart\n' : '');
      if (done) { M.installed.push({name: 'hello', version: '1.1', title: 'Hello extension', summary: 'A greeting for the terminal', size: 3355443, state: 'next', why: ''}); M.job = null }
      return J({ok: true, running: !done, status: done ? 0 : null, log}) }
    if (u == '/api/sys/status') return J({ok: true, persistent: true, booted: 'a', slots: {}, current: {version: '1.6.4'}, state: {good: 'a'}, url: 'https://x/stable', auto: true, checked: 0});
    if (u.startsWith('/api/')) return J({ok: true});
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(8679, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const p = await b.newPage({viewport: {width: 1280, height: 900}}); const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300)));
  await p.goto('http://127.0.0.1:8679/'); await p.waitForFunction(() => typeof sxSection == 'function' && typeof settings == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  // (the administrator's name and password are what the page sends for rudolfd to check; the prompt is stubbed as elsewhere)
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});USER=USER||ACCTS[0];USER.r='admin';window.__asked=[];window.elevate=async(r,o)=>{__asked.push([r,!!(o&&o.cred)]);return o&&o.cred?{n:'Ann',p:'pw-ann'}:true};return 1})()");
  const open = async () => { await q("(()=>{wins.slice().forEach(w=>w.close());settings('upd');return 1})()"); await wait(1100) };
  const pick = async (buf, name) => { await p.setInputFiles('.sx60 .sxfin', {name: name, mimeType: 'application/octet-stream', buffer: buf}); await wait(900) };
  const msg = () => q("(document.querySelector('.sx60 .sxm')||{}).textContent||''");
  const dlg = () => q("(()=>{const o=document.querySelector('.rmodal');return o?{t:o.querySelector('h3').textContent,d:o.querySelector('.sxfd').textContent,r:o.querySelector('.sxfr').textContent,b:[...o.querySelectorAll('button')].map(x=>x.textContent)}:null})()");
  await open();
  const B = await q("[...document.querySelectorAll('.sx60 button')].map(b=>b.textContent)");
  ok('1. Update and recovery › System extensions: Install from a file… in the row, after Install…', B.indexOf('Install…') >= 0 && B.indexOf('Install from a file…') == B.indexOf('Install…') + 1, B);
  ok('...with a file picker of its own, for .rpk and .sext files', await q("(()=>{const i=document.querySelector('.sx60 .sxfin');return !!i&&i.type=='file'&&/\\.rpk/.test(i.accept)&&/\\.sext/.test(i.accept)})()"));
  // a refused file
  await pick(FILES.bad, 'bad.rpk');
  ok('2. a file rudolfd refuses: its "Refused: …" line, and no window to install it', /^Refused: the signature is not from a trusted key$/.test(await msg()) && !(await dlg()) && M.looks == 1, [await msg(), M.looks]);
  // a good file: what it is
  await pick(FILES.good, 'hello-1.1.rpk'); const d = await dlg();
  ok('3. a good file: its name, version, what it is and its size', d && /Install a system extension from a file/.test(d.t) && /Extension: Hello extension 1\.1/.test(d.d) && /What it is: A greeting for the terminal/.test(d.d) && /Size: 3\.2 MB/.test(d.d), d);
  ok('...what it holds: its files, the list (and how many more), its kernel modules and its start script', /What it holds: 15 files/.test(d.d) && /\/usr\/bin\/hello-ext/.test(d.d) && /\/lib\/modules\/6\.18\.9\/extra\/hello\.ko/.test(d.d) && /\(and 11 more\)/.test(d.d) && /Kernel modules: 2/.test(d.d) && /Starts: a service, as root at each start/.test(d.d), d.d);
  ok('...its key: Rudolf OS\'s release key', /Signed by: Rudolf OS's release key/.test(d.d), d.d);
  ok('...the version installed now, as an update', /Installed now: 1\.0 — this one is an update: it takes its place\./.test(d.d), d.d);
  ok('...and the plain words about the risk (inside the read-only base, this key only, a changed copy refused)', /runs inside Rudolf OS's own read-only base, with the system's rights/.test(d.r) && /signed by this project's key is accepted/.test(d.r) && /a copy changed by one byte is refused before anything is written/.test(d.r), d.r);
  ok('...Cancel and Install', d.b.join('|') == 'Cancel|Install', d.b);
  // Cancel forgets the file
  await q("document.querySelector('.rmodal .sxn').click()"); await wait(500);
  ok('4. Cancel: the file forgotten (sysext/file/forget), nothing installed', M.forgot == 1 && M.posts.length == 0 && /Cancelled: nothing was installed\./.test(await msg()), [M.forgot, M.posts, await msg()]);
  // Install: the administrator, the very file, the job
  await pick(FILES.good, 'hello-1.1.rpk'); await wait(400); await q("document.querySelector('.rmodal .sxfi').click()"); await wait(4000);
  const ask = await q('__asked');
  ok('5. Install asks the administrator with the password, for this extension', ask.length == 1 && ask[0][1] === true && /Install the system extension Hello extension 1\.1/.test(ask[0][0]), ask);
  ok('...and sends it with that very file\'s SHA-256 (sysext/file/install?id=…)', M.posts.length == 1 && M.posts[0][0] == SHA && JSON.parse(M.posts[0][1]).n == 'Ann' && JSON.parse(M.posts[0][1]).p == 'pw-ann', M.posts);
  ok('...then the job as the list\'s Install follows it: its lines, the list read again, "in use after a restart"', /Checking the file/.test(await q("document.querySelector('.sx60 .sxl').textContent")) && /Installed: it is in use after a restart\./.test(await msg()) && (await q("[...document.querySelectorAll('.sx60 tbody tr')].map(r=>r.cells[3].textContent)")).includes('In use after a restart'), [await q("document.querySelector('.sx60 .sxl').textContent"), await msg()]);
  // a standard account, and Guest, cannot install
  M.looks = 0; await q("USER.r='user'"); await open();
  const off = await q("(()=>{const b=[...document.querySelectorAll('.sx60 button')].find(x=>x.textContent=='Install from a file…');return !!b&&b.disabled})()");
  await q("(()=>{const b=[...document.querySelectorAll('.sx60 button')].find(x=>x.textContent=='Install from a file…');b&&b.click()})()"); await wait(300);
  ok('6. a standard account: Install from a file… is off, nothing looked at or installed', off && M.looks == 0 && M.posts.length == 1, [off, M.looks, M.posts]);
  await q("(()=>{USER={n:'Guest',r:'guest',h:'g'};return 1})()"); await open();
  ok('...and Guest\'s too', await q("(()=>{const b=[...document.querySelectorAll('.sx60 button')].find(x=>x.textContent=='Install from a file…');return !!b&&b.disabled})()") && M.looks == 0);
  ok('7. no page errors', !errs.length, errs);
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
