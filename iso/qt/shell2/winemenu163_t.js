// 1.6.3 (the owner's ThinkPad, 2026-12-05: "Wine Windows Program Loader" started from the Start menu with no file). Debian's
// wine.desktop is a launcher kept out of the menus ("menu":false: Open with only, for .exe, .msi and .bat). It is in no Start
// menu list, search result, App Store built-in list, desktop icons' list or the native shell's catalogue search (menu 0), while
// it stays in Open with, and started with no file the desktop says what to choose instead.   node winemenu163_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const T = {'.js': 'text/javascript', '.html': 'text/html', '.wasm': 'application/wasm', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml'};
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  const f = path.join(WWW, u == '/' ? 'index.html' : path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }).listen(8139, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
const NOFILE = 'Choose a Windows program (.exe, .msi) to open with the Wine Program Loader';
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 800}});
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(nofile => {
    window.RUDOLFD = {token: 'x', base: '', boot: 'uefi', media: 'disk', live: 0, recovery: 0};
    window.T = {launched: [], cat: null};
    const f0 = window.fetch;
    window.fetch = (u, o) => { u = String(u); const U = new URL(u, location.href), P = U.pathname;
      const J = x => Promise.resolve(new Response(JSON.stringify(Object.assign({ok: true}, x)), {headers: {'content-type': 'application/json'}}));
      if (P == '/api/debian/status') return J({installed: 1, version: '13.7', running: 1});
      if (P == '/api/debian/apps') return J({apps: [
        {id: 'starport-ge', name: 'Starport GE', wmclass: 'launcher.exe', mime: '', categories: 'Game;', icon: '', menu: true},
        {id: 'wine', name: 'Wine Windows Program Loader', wmclass: '', mime: 'application/x-ms-dos-executable;application/x-msi;application/x-ms-shortcut;application/x-bat;', categories: '', icon: '', menu: false}]});
      if (P == '/api/debian/launch') { T.launched.push(U.search);
        if (U.searchParams.get('id') == 'wine' && !U.searchParams.get('file')) return Promise.resolve(new Response(JSON.stringify({ok: false, error: nofile}), {status: 409, headers: {'content-type': 'application/json'}}));
        return J({}) }
      if (P == '/api/desktop/apps' && o && o.method == 'POST') { try { T.cat = JSON.parse(o.body) } catch (e) {} return J({}) }
      if (P.startsWith('/api/')) return J({items: [], apps: []});
      return f0(u, o) } }, NOFILE);
  await p.goto('http://127.0.0.1:8139/');
  await p.waitForFunction(() => typeof debApps == 'function' && typeof startSearch == 'function' && FSLOADED && fs['C:'], null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>{w.__force=1;w.close()});USER=USER||ACCTS[0];USER.r='admin';if(!HOME){HOME={DOWNLOADS:{}};fs['C:'].USERS[uname()]=HOME}return 1})()");
  await q("debApps()"); await wait(900);
  const app = await q("Object.keys(APPS).filter(k=>k=='lx:deb-wine').map(k=>[k,APPS[k].name,APPS[k].menu])");
  ok('1. Wine\'s loader is still an app, marked menu:false (Open with only)', app.length == 1 && app[0][2] === false, app);
  const menu = await q("(startMenuApps(),[...document.querySelectorAll('#menu ul li')].map(l=>l.textContent.trim()))");
  ok('2. it is in no Start menu list, while Starport GE (menu:true) is', !menu.some(t => /Wine Windows Program Loader/.test(t)) && menu.some(t => /Starport GE/.test(t)), menu);
  const S1 = await q("startSearch('wine').map(r=>r.g+'|'+r.t)");
  ok('3. nor in the Start menu\'s search', !S1.some(t => /Wine Windows Program Loader/.test(t)), S1);
  const S2 = await q("startSearch('starport').map(r=>r.g+'|'+r.t)");
  ok('4. ...which still finds an app that is in the Start menu', S2.some(t => /Starport GE/.test(t)), S2);
  const store = await q("(()=>{const W=appStore();W.body.querySelector('.tmtabs button[data-t=built]').click();const t=[...W.body.querySelectorAll('.stc b')].map(x=>x.textContent);W.close();return t})()");
  ok('5. nor in the App Store\'s Built-in apps', !store.some(t => /Wine Windows Program Loader/.test(t)) && store.some(t => /Starport GE/.test(t)), store);
  const desk = await q("(()=>{const W=deskIconsDlg();const t=[...W.body.querySelectorAll('.dsr')].map(r=>r.textContent);W.close();return t})()");
  ok('6. nor in the desktop icons\' list', !desk.some(t => /Wine Windows Program Loader/.test(t)) && desk.some(t => /Starport GE/.test(t)), desk);
  await q("oaCatalog()"); await wait(9000);
  const cat = await q("(T.cat?T.cat.apps.filter(a=>/^lx:deb-/.test(a.k)).map(a=>[a.k,a.menu]).sort():null)");
  ok('7. the catalogue the native shell is given marks it menu 0 (its own search leaves it out); Starport GE is 1',
    JSON.stringify(cat) === JSON.stringify([['lx:deb-starport-ge', 1], ['lx:deb-wine', 0]]), cat);
  await q("(()=>{fs['C:']['TINY.EXE']='data:application/octet-stream;base64,TVo=';fs['C:']['SETUP.MSI']='data:application/octet-stream;base64,TVo=';fs['C:']['RUN.BAT']='echo hi';return 1})()");
  const op = await q("['TINY.EXE','SETUP.MSI','RUN.BAT'].map(f=>[f,openersFor(['C:',f]).map(o=>o[1])])");
  ok('8. it is still there for Open with: .exe, .msi and .bat', op.every(x => x[1].some(t => /Wine/.test(t))), op);
  await q("lxRun({app:'deb:wine',deb:'wine',desktop:'deb-wine',name:'Wine Windows Program Loader',menu:false})"); await wait(600);
  const toast = await q("[...document.querySelectorAll('#ntoasts .ntoast')].map(d=>d.textContent).join(' | ')");
  ok('9. started with no file, the desktop says what to choose (the refusal rudolfd hands it)', toast.includes(NOFILE), [toast, await q("T.launched")]);
  ok('10. no page errors', !errs.length, errs);
  console.log(`${R.filter(x => x).length}/${R.length} passed`); await b.close(); srv.close(); process.exit(R.every(x => x) ? 0 : 1);
})();
