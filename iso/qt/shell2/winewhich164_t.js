// 1.6.4 (docs/plan-1.6.4.md Part 9, item 5): which Wine is in use, and Rudolf OS's fixes in it (desktop/winewhich64.js):
// Settings › Apps › Linux's "Which Wine" row after "Windows programs", and Install Wine's window (a Windows program opened
// without Wine). A stand-in rudolfd answers debian/status as rudolf-debian's status does (rudolf-winewhich.h's lines:
// winever, winefrom, rwine, rwver, rwfixes).   node winewhich164_t.js [CHROME]        (port 8783)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8783;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const FIX1 = "Text in a font whose average width is stored as zero or negative is drawn upright, not mirrored (Starport GE's window titles)";
const RV = '10.0~repack-6+rudolf1', DV = '10.0~repack-6', TITLE = '"Wine with Rudolf OS\'s game fixes"';
let ST = {};
const base = {ok: true, installed: 1, running: 0, version: '13.2', size: 3e9, free: 4e10, gecko: 1};
const api = a => {
  if (a.startsWith('debian/status')) return [200, Object.assign({}, base, ST)];
  if (a == 'debian/apps') return [200, {ok: true, apps: []}];
  if (a == 'debian/winefolders') return [200, {ok: true, on: true, landlock: 6, folders: []}];
  if (a == 'wine/old') return [200, {ok: true, on: false}];
  return [200, {ok: true}] };
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  q.on('data', () => {}); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 1500);
      const [st, j] = api(u.slice(5) + (qs ? '?' + qs : '')); s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(j)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = []; p.on('pageerror', e => { if (/ww|winewhich|debWineCell|wzBody|appsPanel/.test((e.stack || '') + e.message)) errs.push(e.message) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof wwText == 'function' && typeof settings == 'function' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x'}];USER=ACCTS[0];return 1})()`);
  const until = async (f, ms) => { for (let i = 0; i < ms / 100; i++) { if (await f()) return true; await wait(100) } return false };
  const rows = () => q(`(()=>{const c=document.querySelector('.dwine');if(!c)return null;return [...c.closest('tbody').rows].map(r=>[r.cells[0].textContent,r.cells[1].innerText.trim()])})()`);
  const open = async st => { ST = st; await q(`(()=>{if(window.SW&&SW.el&&document.body.contains(SW.el)){SW._ok=1;SW.close()}settings('apps');return 1})()`);
    await until(() => q("!!document.querySelector('.dwine')&&document.querySelector('.dwine').textContent.length>0"), 8000); await wait(300); return rows() };
  const which = r => { const i = r ? r.findIndex(x => x[0] == 'Which Wine') : -1; return {i, w: r ? r.findIndex(x => x[0] == 'Windows programs') : -1, t: i >= 0 ? r[i][1] : null} };

  // 1. Rudolf OS's Wine in use, its package installed: the version, whose, where from, its fixes
  let r = await open({wine: 1, winever: RV, winefrom: 'rudolf', rwine: 'rudolf-wine', rwver: RV, rwfixes: FIX1 + '\tA second fix'}), w = which(r);
  ok('1. "Which Wine" right after "Windows programs"', w.i >= 0 && w.i == w.w + 1, r);
  ok("1b. Rudolf OS's own Wine, its version, the App Store's package and that removing it puts Debian's back",
    w.t && w.t.startsWith(`Wine ${RV}, Rudolf OS's own: Debian's Wine with Rudolf OS's fixes for Windows games, from the App Store's ${TITLE} (removing it there puts Debian's Wine back).`), w.t);
  ok('1c. its fixes listed, one a line, in order', w.t && w.t.endsWith(`Its fixes:\n• ${FIX1}\n• A second fix`), w.t);
  ok('1d. the "Windows programs" row as before (Wine is installed: .exe ...)', /^Wine is installed: \.exe and \.msi files open with it/.test(r[w.w][1]), r[w.w]);

  // 2. Debian's own Wine
  r = await open({wine: 1, winever: DV, winefrom: 'debian'}); w = which(r);
  ok("2. Debian's own Wine: its version, and where Rudolf OS's own is", w.t == `Wine ${DV}, Debian's own. Rudolf OS's own Wine, with fixes for Windows games, is in the App Store as ${TITLE}.`, w.t);
  r = await open({wine: 1, winever: DV, winefrom: 'debian', rwine: 'rudolf-wine', rwver: RV, rwfixes: FIX1}); w = which(r);
  ok("2b. Debian's Wine with Rudolf OS's package installed but not taken yet: said so, no fixes claimed", w.t == `Wine ${DV}, Debian's own. Rudolf OS's own (${RV}) is installed from the App Store: Debian takes it at its next update.`, w.t);

  // 3. Rudolf OS's Wine with its package removed, or a newer one waiting
  r = await open({wine: 1, winever: RV, winefrom: 'rudolf'}); w = which(r);
  ok("3. its package removed: Debian's Wine comes back at the next update (no fixes listed)", /Its package is no longer installed: Debian's own Wine comes back at Debian's next update\.$/.test(w.t || '') && !/Its fixes/.test(w.t), w.t);
  r = await open({wine: 1, winever: RV, winefrom: 'rudolf', rwine: 'rudolf-wine', rwver: '10.0~repack-7+rudolf1', rwfixes: FIX1}); w = which(r);
  ok('3b. a newer package waiting: its version, taken at the next update (the old fixes not claimed for it)', /The App Store has 10\.0~repack-7\+rudolf1: Debian takes it at its next update\.$/.test(w.t || '') && !/Its fixes/.test(w.t), w.t);

  // 4. Wine not installed: which one Install Wine installs
  r = await open({wine: 0}); w = which(r);
  ok("4. not installed: Install Wine installs Debian's own; Rudolf OS's own in the App Store (installing it there installs Wine too)",
    w.i == w.w + 1 && w.t == `Install Wine installs Debian's own Wine. Rudolf OS's own, with fixes for Windows games, is in the App Store as ${TITLE}: installing it there installs Wine too.`, [r, w.t]);
  ok('4b. ...and Install Wine… is still there', await q("!!document.querySelector('.dwine .dwi')"));
  r = await open({wine: 0, rwine: 'rudolf-wine', rwver: RV, rwfixes: FIX1}); w = which(r);
  ok("4c. rudolf-wine installed from the App Store: Install Wine installs Rudolf OS's own, with its fixes", w.t == `Install Wine installs Rudolf OS's own Wine (${RV}, from the App Store's ${TITLE}), with fixes for Windows games.\nIts fixes:\n• ${FIX1}`, w.t);

  // 5. no row when there is nothing to say (an older rudolf-debian: no winever)
  r = await open({wine: 1}); w = which(r);
  ok('5. Wine installed and no winever (a rudolf-debian from before 1.6.4): no row, the table as before', w.i < 0 && r.length == 5, r);
  r = await open({wine: 1, winever: DV, winefrom: 'debian'}); r = await open({wine: 1});
  ok('5b. redrawn: the row of before does not stay', which(r).i < 0, r);

  // 6. a fix's line is text, never markup
  r = await open({wine: 1, winever: RV, winefrom: 'rudolf', rwine: 'rudolf-wine', rwver: RV, rwfixes: '<img src=x onerror="window.__x=1">'}); w = which(r);
  ok("6. a fix's line shown as text (no element made from it)", (w.t || '').includes('• <img src=x') && !(await q("!!document.querySelector('tr.ww64 img')||!!window.__x")), w.t);

  // 7. Install Wine's window, a Windows program opened without Wine
  ST = {wine: 0, rwine: 'rudolf-wine', rwver: RV, rwfixes: FIX1};
  await q(`(()=>{wins.slice().forEach(w=>{w.__force=1;w.close()});if(!HOME){HOME={DOWNLOADS:{}};fs['C:'].USERS[uname()]=HOME}const d=node(downloadsPath());
    d['SETUP.EXE']=dlMkRef('/home/rudolf/Downloads/setup.exe',5e6,'full');DEB.apps=[{id:'gimp',name:'GIMP',menu:true}];DEB.appsAt=Date.now();DEB.st=null;openPath([...downloadsPath(),'SETUP.EXE']);return 1})()`);
  await until(() => q("!!document.querySelector('.ww64p')"), 8000);
  const wz = await q("(()=>{const p=document.querySelector('.ww64p');return p?{t:p.innerText.trim(),before:p.previousElementSibling&&p.previousElementSibling.textContent,next:p.nextElementSibling&&p.nextElementSibling.className}:null})()");
  ok("7. Install Wine's window says which Wine it installs, with its fixes, between what Wine is and the progress line",
    wz && wz.t == `Install Wine installs Rudolf OS's own Wine (${RV}, from the App Store's ${TITLE}), with fixes for Windows games.\nIts fixes:\n• ${FIX1}` && /which is not installed yet/.test(wz.before) && wz.next == 'wzstep', wz);
  ok('8. no page error from these', errs.length == 0, errs);
  await b.close(); srv.close();
  const f = R.filter(x => !x).length; console.log(`${R.length - f} passed, ${f} failed`); process.exit(f ? 1 : 0);
})().catch(e => { console.log('FAIL', e); process.exit(1) });
