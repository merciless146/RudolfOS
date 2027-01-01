// 1.5.6: the installation wizard (install56.js), with a stand-in rudolfd: a .deb is read (debian/debinfo), installed
// as a job (debian/deb) with progress, and its new app is offered (Open, Put on the desktop); Linux not set up, a
// package for another processor, a failed install, a file Linux cannot reach, and an .ipa (explained, not installed).
// node install56_t.js [CHROME]  (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 500) : '')) };
const srv = http.createServer((q, s) => { s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }).listen(8143, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    window.RUDOLFD = {token: 'x', base: '', boot: 'uefi', media: 'disk', live: 0, recovery: 0};
    window.T = {installed: 1, wine: 1, arch: 'amd64', fail: 0, calls: [], launched: [], wins: ['3a00001'], apps: [{id: 'org.old.App', name: 'Old App', menu: true}, {id: 'wine', name: 'Wine Windows Program Loader', menu: false, mime: 'application/x-ms-dos-executable;application/x-msi;'}], job: null};
    const f0 = window.fetch;
    window.fetch = (u, o) => { u = String(u); const J = (x, st) => Promise.resolve(new Response(JSON.stringify(Object.assign({ok: !st}, x)), {status: st || 200, headers: {'content-type': 'application/json'}}));
      const q = new URL(u, location.href);
      if (u.includes('/api/')) T.calls.push(q.pathname.slice(5) + q.search);
      if (u.includes('/api/debian/status')) return J({installed: T.installed, version: '13.7', running: 1, wine: T.wine, winehalf: T.half || 0});
      if (u.includes('/api/debian/launch')) { if ((o && o.method) != 'POST') return J({error: 'use POST'}, 400); T.launched.push([q.searchParams.get('id'), q.searchParams.get('file')]); if (!T.noinst) setTimeout(() => { T.wins = T.wins.concat(['7a00001']); T.apps = T.apps.concat([{id: 'u-77696e65', name: 'Starport GE', menu: true}]) }, 1500); return J({message: 'started'}) }
      // 1.5.6: the windows on the screen; the installer's window ignores "close" (as a hung one does)
      if (q.pathname == '/api/apps/windows') return J({windows: T.wins.map(w => ({win: w, web: false, shown: false, fullscreen: false, class: 'x', instance: 'x', title: 'x'})), mode: 'desktop'});
      if (q.pathname == '/api/apps/kill') { T.wins = T.wins.filter(w => w != q.searchParams.get('win')); return J({}) }
      if (u.includes('/api/debian/apps')) return J({apps: T.apps});
      if (u.includes('/api/debian/debinfo')) return J({package: 'discord', version: '0.0.120', arch: T.arch, maintainer: 'Discord Inc. <dev@discord.com>', size: '252000', description: 'Chat for Communities and Friends'});
      if (u.includes('/api/debian/deb')) { T.job = {n: 0}; return J({message: 'started'}) }
      if (q.pathname == '/api/job') { const j = T.job; if (!j) return J({running: 0, status: 0, log: ''}); j.n++;
        const log = 'step Getting the list of packages\nGet:1 http://deb.debian.org trixie InRelease\nstep Installing\nUnpacking discord (0.0.120) ...\nSetting up discord (0.0.120) ...\n' + (T.fail ? 'E: Unable to locate package libappindicator1\n' : 'done installed\n');
        if (j.n < 3) return J({running: 1, status: -1, log: log.split('\n').slice(0, 2 * j.n).join('\n') + '\n'});
        if (!T.fail) T.apps = T.apps.concat([{id: 'discord', name: 'Discord', menu: true, icon: ''}]);
        return J({running: 0, status: T.fail ? 100 : 0, log}) }
      if (u.includes('/api/dl/link')) return J({url: '/dlx/' + encodeURIComponent(q.searchParams.get('path'))});
      if (q.pathname.startsWith('/dlx/')) return Promise.resolve(new Response((q.pathname.includes('FREEBUFF') ? '!<arch>\ndebian-binary   1766' : 'something else, and long enough') + 'x'.repeat(5000), {status: 200}));
      if (u.includes('/api/')) return J({items: [], apps: []});
      return f0(u, o) } });
  await p.goto('http://127.0.0.1:8143/'); await p.waitForFunction(() => typeof installWizard == 'function' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q("window.WZ=()=>wins.filter(w=>!/Click to show it/.test(w.body.textContent)).at(-1)");   // (not the frame Rudolf draws round another app's window: xframe62.js)
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>{w.__force=1;w.close()});USER=USER||ACCTS[0];USER.r='admin';if(!HOME){HOME={DOWNLOADS:{}};fs['C:'].USERS[uname()]=HOME}const d=node(downloadsPath());d['DISCORD.DEB']=dlMkRef('/home/rudolf/Downloads/DISCORD.DEB',2387236,'full');d['APP.IPA']='x';d['STARPORTGE_INSTALL.EXE']=dlMkRef('/home/rudolf/Downloads/StarportGE_install.exe',5e6,'full');d['GAME.EXE']=dlMkRef('/home/rudolf/Downloads/game.exe',2e6,'full');d['SMALL.DEB']='!<arch>';d['FREEBUFF-0.0.213-LINUX-AMD64--FB_V1.56C31C00-4700-4DA1-ACF9-']=dlMkRef('/home/rudolf/Downloads/FREEBUFF-CUT-',9e6,'full');d['NOTES-1.56C31']=dlMkRef('/home/rudolf/Downloads/NOTES-CUT-',9e6,'full');return 1})()");
  const W = () => q("(()=>{const w=WZ();return w?{t:w.title||(w.el&&w.el.querySelector('.tb span:nth-child(2)')||{}).textContent,txt:w.body.innerText,btn:[...w.body.querySelectorAll('.wzf button')].map(b=>b.textContent)}:null})()");
  const click = t => q(`(()=>{const b=[...WZ().body.querySelectorAll('.wzf button')].find(x=>x.textContent==${JSON.stringify(t)});b&&b.click();return !!b})()`);
  const open = n => q(`(()=>{wins.slice().forEach(w=>{w.__force=1;w.close()});openPath([...downloadsPath(),${JSON.stringify(n)}]);return 1})()`);
  await q("T.installed=0"); await open('DISCORD.DEB'); await wait(800);
  let w = await W();
  ok('1. Linux not set up: the wizard says so and offers to set it up', /not set up/.test(w.txt) && w.btn.includes('Set up Linux…'), w);
  await q("T.installed=1;DEB.st=null"); await open('DISCORD.DEB'); await wait(1000); w = await W();
  ok('2. what the package is: name, version, description, from, size', /discord 0\.0\.120/.test(w.txt) && /Chat for Communities/.test(w.txt) && /Discord Inc/.test(w.txt) && /246\.1 MB/.test(w.txt) && w.btn.includes('Install'), w);
  ok('...asked rudolfd with the file\'s path for Linux', (await q("T.calls")).some(c => c.startsWith('debian/debinfo?file=%2Fhome%2Frudolf%2FDownloads%2FDISCORD.DEB')), await q("T.calls"));
  await click('Install'); await wait(4500); w = await W();
  ok('3. installing: the job with the file, then "installed" and the new app with Open and Put on the desktop', /discord is installed/.test(w.txt) && /Discord/.test(w.txt) && !/Old App/.test(w.txt) && (await q("T.calls")).some(c => c.startsWith('debian/deb?file=')) && await q("!!WZ().body.querySelector('.wzapp .o')&&!!WZ().body.querySelector('.wzapp .d')"), w);
  const put = await q("(()=>{WZ().body.querySelector('.wzapp .d').click();return deskHasApp('lx:deb-discord')})()");
  ok('...Put on the desktop puts it there', put);
  await q("T.fail=1;T.apps=T.apps.filter(a=>a.id!='discord')"); await open('DISCORD.DEB'); await wait(1000); await click('Install'); await wait(4500); w = await W();
  ok('4. a failed install says why, from the log', /could not be installed: E: Unable to locate package libappindicator1/.test(w.txt), w);
  await q("T.fail=0;T.arch='arm64'"); await open('DISCORD.DEB'); await wait(1000); w = await W();
  ok('5. a package for another processor is not offered', /another kind of processor \(arm64\)/.test(w.txt) && !w.btn.includes('Install'), w);
  await q("T.arch='amd64'"); await open('SMALL.DEB'); await wait(800); w = await W();
  ok('6. a file Linux cannot reach (kept only in the desktop) says to move it', /cannot reach this file/.test(w.txt), w);
  await q("T.calls=[]"); await open('FREEBUFF-0.0.213-LINUX-AMD64--FB_V1.56C31C00-4700-4DA1-ACF9-'); await wait(1000); w = await W();
  ok('6b. a package whose name lost its .deb ending is known by its first bytes: the installer opens with it', w && w.btn.includes('Install') && (await q("T.calls")).some(c => c.startsWith('debian/debinfo?file=%2Fhome%2Frudolf%2FDownloads%2FFREEBUFF-CUT-')), w);
  await open('NOTES-1.56C31'); await wait(800); const nt = await q("wins.at(-1).body.innerText");
  ok('6c. ...and another file with no known ending is not taken for one', /no app that opens this kind of file/.test(nt), nt);
  await open('APP.IPA'); await wait(600); w = await W();
  ok('7. an .ipa is explained, not installed', /cannot be installed/.test(w.txt) && /Apple/.test(w.txt) && w.btn.includes('Look in the App Store'), w);
  // Windows programs
  await q("T.wine=0;T.apps=T.apps.filter(a=>a.id!='wine');DEB.apps=T.apps;DEB.st=null"); await open('STARPORTGE_INSTALL.EXE'); await wait(1000); w = await W();
  ok('8. a Windows installer without Wine: offers to install Wine', /Wine, which is not installed yet/.test(w.txt) && w.btn.includes('Install Wine'), w);
  await q("T.half=1;T.apps=T.apps.concat([{id:'wine',name:'Wine Windows Program Loader',menu:false,mime:'application/x-ms-dos-executable;'}]);DEB.apps=T.apps;DEB.st=null"); await open('STARPORTGE_INSTALL.EXE'); await wait(1000); w = await W();
  ok('8b. (1.6.5) Wine there but never set up: said, and Install Wine finishes it', /cut off before it was finished/.test(w.txt) && w.btn.includes('Install Wine'), w);
  await q("T.half=0;T.apps=T.apps.filter(a=>a.id!='wine')");
  await q("T.wine=1;T.apps=T.apps.concat([{id:'wine',name:'Wine Windows Program Loader',menu:false,mime:'application/x-ms-dos-executable;application/x-msi;'}]);DEB.appsAt=0;DEB.st=null;debApps()"); await wait(500);
  await open('STARPORTGE_INSTALL.EXE'); await wait(1000); w = await W();
  ok('9. an installer (by its name): Install first, with its size', /A Windows installer/.test(w.txt) && w.btn[0] == 'Install' && /4\.77 MB/.test(w.txt), w);
  await click('Install'); await wait(7500); w = await W();
  const L = await q("T.launched");
  ok('10. Install runs it with Wine (the file\'s path for Linux) and offers the program it installed', L.some(x => x[0] == 'wine' && x[1] == '/home/rudolf/Downloads/StarportGE_install.exe') && /It installed this program/.test(w.txt) && /Starport GE/.test(w.txt), [L, w]);
  ok('10b. while it runs: "Show the installer" and "Stop the installer"', w.btn.includes('Show the installer') && w.btn.includes('Stop the installer'), w);
  await q("T.calls.length=0"); await click('Show the installer'); await wait(500);
  ok('10c. "Show the installer" brings its window (the new one, not the one open before) to the front', (await q("T.calls")).includes('apps/show?win=7a00001') && !(await q("T.calls")).some(c => /show\?win=3a00001/.test(c)), await q("T.calls"));
  await q("T.calls.length=0"); await click('Stop the installer'); await wait(5500); w = await W();
  const sc = await q("T.calls");
  ok('10d. "Stop the installer" asks it to close, then ends it when it does not, and only its window', sc.includes('apps/close?win=7a00001') && sc.includes('apps/kill?win=7a00001') && !sc.some(c => /3a00001/.test(c)) && /The installer was stopped/.test(w.txt), [sc, w.txt]);
  await q("T.apps=T.apps.filter(a=>a.id!='u-77696e65');DEB.appsAt=0;debApps()"); await wait(400); await open('STARPORTGE_INSTALL.EXE'); await wait(1000); await q("T.noinst=1"); await click('Install'); await wait(500);
  await q("lxPortal('lxfail-'+Math.floor(Date.now()/1000)+'-7',{kind:'lxfail',app:'other',name:'Other',status:1,secs:0,lines:['no']})"); await wait(300); const still = await W();
  await q("lxPortal('lxfail-'+Math.floor(Date.now()/1000)+'-8',{kind:'lxfail',app:'wine',name:'Wine',status:127,secs:0,lines:['wine: No such file or directory']})"); await wait(400); w = await W();
  ok('10e. (1.6.5) Wine that ends at once: this window says so, with its words, and waits no longer; another program\'s end changes nothing', /is starting/.test(still.txt) && /did not start: it ended at once.*wine: No such file/.test(w.txt) && w.btn.join() == 'Close' && await q("!WZ().body.querySelector('.wzbar')"), [still, w]);
  await q("document.querySelectorAll('.wo62f').forEach(x=>x.remove());T.noinst=0");
  const nc = await q("[fitName('FREEBUFF-0.0.213-LINUX-AMD64--FB_V1.56C31C00-4700-4DA1-ACF9-2340E52F3178.DEB'),fitName('SHORT.DEB'),fitName('A'.repeat(70)),fitName('B'.repeat(70)+'.TAR.GZ'),dlCName('x'.repeat(80)+'.exe'),fitName('v1.'+'c'.repeat(70))]");
  ok('12. (1.6.5) a name too long keeps its ending', nc[0].length == 60 && nc[0].endsWith('.DEB') && nc[1] == 'SHORT.DEB' && nc[2].length == 60 && nc[3].length == 60 && nc[3].endsWith('B.TAR.GZ') && nc[4].length == 60 && nc[4].endsWith('X.EXE') && nc[5].length == 60, nc);
  await open('GAME.EXE'); await wait(1000); w = await W();
  ok('11. another .exe is a program: Run first', /A Windows program/.test(w.txt) && w.btn[0] == 'Run', w);
  ok('12. no page errors', !errs.length, errs);
  await b.close(); srv.close();
  console.log(`${R.filter(x => x).length}/${R.length} passed`); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('ERROR', e); process.exit(1) });
