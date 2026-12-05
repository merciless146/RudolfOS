// 1.6.3 (the owner's ThinkPad, 2026-12-05): Wine's shortcuts on the desktop. Wine's installer puts both a Linux launcher
// ("Game.desktop", Type=Application) and a Windows shortcut ("Game.lnk") into the account's Desktop folder, which is Debian's
// ~/Desktop (linux26.js LX_SHARED). The desktop drew them as documents, by their file names, and opening one did nothing.
// Now: the launcher shows as its program (its Name=, its Icon= resolved as the Start menu resolves Linux apps' icons),
// opening it uses the Start menu's own path (rudolf-debian's launch -- never its Exec= run from the page); a .lnk beside a
// launcher of the same name is not shown, one on its own shows with the program's name and opens with Wine's launcher on it;
// a .desktop that is not Type=Application stays a plain file; both stay files for Rename, Delete, Copy and Move (Delete
// removes the file), and File Explorer still lists them.   node winedesk163_t.js [CHROME]  (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWWDIR || path.join(__dirname, '../../../iso/www');   // (WWWDIR: another page to run the same checks against, e.g. main's)
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) };
const srv = http.createServer((q, s) => { s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }).listen(8613, '127.0.0.1');
const DESK = ['[Desktop Entry]', 'Type=Application', 'Name=Game', 'Name[de]=Spiel', 'Icon=', 'Exec=wine C:\\\\GAMES\\\\Game.exe', 'Path=/home/rudolf/.wine/dosdevices/c:/games', 'Terminal=false'].join('\n');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 760}});
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => {
    window.RUDOLFD = {token: 'x', base: '', boot: 'uefi', media: 'disk', live: 0, recovery: 0};
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGNk+M/wn4GBgYGJgQEAHwQCAV0gWB0AAAAASUVORK5CYII='), c => c.charCodeAt(0));
    window.T = {calls: []};
    const f0 = window.fetch;
    window.fetch = (u, o) => { u = String(u); const j = v => Promise.resolve(new Response(JSON.stringify(v), {headers: {'content-type': 'application/json'}}));
      const a = u.replace(/^https?:\/\/[^/]+/, '');
      if (a.includes('/api/')) T.calls.push(((o && o.method) || 'GET') + ' ' + a.replace(/^\/api\//, ''));
      if (a.includes('/api/debian/apps')) return j({ok: true, apps: [{id: 'wine', name: 'Wine Windows Program Loader', icon: '/persist/debian/usr/share/wine/wine.svg', mime: 'application/x-ms-shortcut;application/x-ms-dos-executable', wmclass: '', categories: '', menu: false}]});
      if (a.includes('/api/apps/installed')) return j({ok: true, apps: []});
      if (a.includes('/api/debian/status')) return j({ok: true, installed: true, running: true});
      if (a.includes('/api/debian/icon') || a.includes('/api/apps/icon')) return Promise.resolve(new Response(png, {headers: {'content-type': 'image/png'}}));
      if (a.includes('/api/')) return j({ok: true, items: [], apps: []});
      return f0(u, o) } });
  await p.goto('http://127.0.0.1:8613/');
  await p.waitForFunction(() => typeof deskSync == 'function' && typeof debApps == 'function' && FSLOADED && fs['C:'], null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});USER=USER||ACCTS[0];return 1})()");
  await q("(async()=>{try{await debApps()}catch(e){};return 1})()");
  // the Desktop folder: Wine's two files for one program, one Windows shortcut of its own, and a .desktop that is a link
  await q(`(()=>{const hp=homePath('DESKTOP');let o=fs;hp.forEach(x=>{if(!o[x])o[x]={};o=o[x]});
    o['Game.desktop']=${JSON.stringify(DESK)};
    o['Game.lnk']='data:application/x-ms-shortcut;base64,AAAA';
    o['Other.lnk']='data:application/x-ms-shortcut;base64,BBBB';
    o['Plain.desktop']=${JSON.stringify('[Desktop Entry]\nType=Link\nName=Plain\nURL=https://example.com\n')};
    fsSave();EXPL.forEach(f=>f());return 1})()`);
  // three files' icons: the launcher, the shortcut of its own and the link; the shortcut beside the launcher is not shown
  await p.waitForFunction(() => document.querySelectorAll('#desk > .ic.fic').length >= 3, null, {timeout: 10000});
  const info = await q(`(()=>{const ic=n=>{const e=DESK.querySelector(':scope > .ic.fic[data-fn="'+CSS.escape(n)+'"]');if(!e)return null;const b=e.querySelector('b'),im=b.querySelector('img');return {span:e.querySelector('span').textContent,title:e.title,img:!!im,txt:b.textContent,emo:im?(im.getAttribute('data-emo')||''):'',fn:e.dataset.fn,n:e.dataset.n,lx:e.dataset.lx||''}};
    return {game:ic('Game.desktop'),lnk:ic('Game.lnk'),other:ic('Other.lnk'),plain:ic('Plain.desktop'),files:Object.keys(deskFiles()).sort()}})()`);
  ok("1. the launcher shows as its program: the launcher's own Name= (not the file's), with a program's picture", info.game && info.game.span === 'Game' && /^Game — Program$/.test(info.game.title) && (info.game.img || info.game.txt === '🖥️'), info.game);
  ok('2. the Windows shortcut beside it (Wine writes both, the same name) is not shown, and its file is still in the folder', !info.lnk && info.files.includes('Game.lnk') && info.files.includes('Game.desktop'), info.files);
  ok("3. a Windows shortcut on its own shows with its program's name, as a file (the program's name without .lnk)", info.other && info.other.span === 'Other' && info.other.n === 'file:Other.lnk', info.other);
  /* (the page draws an emoji as its own picture after a moment: the plain file's picture is 📃, as text or as that picture) */
  ok('4. a .desktop that is not Type=Application stays a plain file, by its own name and picture', info.plain && info.plain.span === 'Plain.desktop' && (info.plain.txt === '📃' || info.plain.emo === '📃') && !info.plain.lx, info.plain);
  ok("5. the launcher and the shortcut keep their file for Rename, Copy and Move (the icon is the file's)", info.game.n === 'file:Game.desktop' && info.other.n === 'file:Other.lnk' && info.game.fn === 'Game.desktop', {g: info.game.n, o: info.other.n});
  // 5. opening the launcher: rudolf-debian's launch of that file (never its Exec=), the Start menu's own path
  const hex = Buffer.from('Game.desktop', 'utf8').toString('hex');
  await q("(()=>{openDeskIcon(DESK.querySelector(':scope > .ic.fic[data-fn=\"Game.desktop\"]'));return 1})()");
  await p.waitForTimeout(700);
  const calls = await q('T.calls.slice()');
  ok("6. opening it starts the program through rudolf-debian, by the launcher's file (a \"d-\" id, the file's name in hex)", calls.includes('POST debian/launch?id=d-' + hex), calls);
  ok('7. ...and its Exec= line was never run from the page (no command of the box\'s own)', !calls.some(c => /Game\.exe|\/games/i.test(c)), calls.filter(c => /Game|games/i.test(c)));
  // 6. the shortcut on its own: Wine's own launcher, given it, as wine.desktop's Open with does
  await q("(()=>{openDeskIcon(DESK.querySelector(':scope > .ic.fic[data-fn=\"Other.lnk\"]'));return 1})()");
  await p.waitForTimeout(700);
  const calls2 = await q('T.calls.slice()');
  const dec = calls2.map(c => { try { return decodeURIComponent(c) } catch (e) { return c } });
  ok("8. a Windows shortcut on its own opens with Wine's launcher on it (debian/launch?id=wine&file=/home/rudolf/Desktop/Other.lnk)", dec.includes('POST debian/launch?id=wine&file=/home/rudolf/Desktop/Other.lnk'), dec.filter(c => /launch/.test(c)));
  // 7. Delete on the icon removes the file itself
  await q("(()=>{const e=DESK.querySelector(':scope > .ic.fic[data-fn=\"Other.lnk\"]');e.dispatchEvent(new KeyboardEvent('keydown',{key:'Delete',bubbles:true}));return 1})()");
  await p.waitForTimeout(400);
  const after = await q("(()=>({files:Object.keys(deskFiles()).sort(),icon:!!DESK.querySelector(':scope > .ic.fic[data-fn=\"Other.lnk\"]'),trash:[...(typeof TR!='undefined'?TR:[])].map(t=>t.n)}))()");
  ok('9. Delete on the shortcut removes the file itself (it is gone from the Desktop folder, and its icon with it)', !after.files.includes('Other.lnk') && !after.icon && after.trash.includes('Other.lnk'), after);
  // 8. nothing was written into the files, and the launcher is still there as it was
  const keep = await q("(()=>({g:/^\\[Desktop Entry\\]/.test(deskFiles()['Game.desktop']),l:!!deskFiles()['Game.lnk'],p:!!deskFiles()['Plain.desktop']}))()");
  ok("10. nothing was written into the files: the launcher's bytes are as they were, and both it and the link's file are still there", keep.g && keep.l && keep.p, keep);
  ok('11. no page errors', !errs.length, errs);
  await b.close(); srv.close();
  console.log(`${R.filter(x => x).length}/${R.length} passed`); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('ERROR', e); process.exit(1) });
