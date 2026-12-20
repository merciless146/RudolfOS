// 1.6.4 (the owner's ThinkPad, 2026-12-19): a Desktop launcher whose program is gone. Six "Rudolf OS" launchers on the account's
// Desktop started a test copy of Chromium that was long gone, and the desktop showed them as working programs. Now a launcher
// that is not one of the Start menu's is checked once (rudolfd's debian/check, a "d-" id: rudolf-debian reads Debian's tree,
// starting nothing): "missing" shows it greyed out (.gone, opacity .5) with "Program not found" in its title, and opening it
// says so in a notification whose action moves the launcher to the Trash (it is not launched). "there" and "unknown" leave it
// as before; a launcher the Start menu has is never checked; the icon sent to the native desktop says gone too.
//   node deskgone164_t.js [CHROME]  (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = process.env.WWWDIR || path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) };
const srv = http.createServer((q, s) => { s.writeHead(200, {'content-type': 'text/html'}); s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }).listen(8644, '127.0.0.1');
const L = (name, exec) => ['[Desktop Entry]', 'Type=Application', 'Name=' + name, 'Icon=', 'Exec=' + exec, 'Terminal=false'].join('\n');
const hex = s => Buffer.from(s, 'utf8').toString('hex');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 760}});
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(({gone, there, menu}) => {
    window.RUDOLFD = {token: 'x', base: '', boot: 'uefi', media: 'disk', live: 0, recovery: 0};
    window.T = {calls: [], answer: {[gone]: 'missing', [there]: 'there'}};
    const f0 = window.fetch;
    window.fetch = (u, o) => { u = String(u); const j = v => Promise.resolve(new Response(JSON.stringify(v), {headers: {'content-type': 'application/json'}}));
      const a = u.replace(/^https?:\/\/[^/]+/, '');
      if (a.includes('/api/')) T.calls.push(((o && o.method) || 'GET') + ' ' + a.replace(/^\/api\//, ''));
      const m = /\/api\/debian\/check\?id=d-([0-9a-f]+)/.exec(a);
      if (m) return j({ok: true, message: T.answer[m[1]] || 'unknown'});
      if (a.includes('/api/debian/apps')) return j({ok: true, apps: [{id: menu, name: 'Menu App', icon: '', mime: '', wmclass: '', categories: '', menu: true}]});
      if (a.includes('/api/apps/installed')) return j({ok: true, apps: []});
      if (a.includes('/api/debian/status')) return j({ok: true, installed: true, running: false});
      if (a.includes('/api/')) return j({ok: true, items: [], apps: []});
      return f0(u, o) } }, {gone: hex('chrome-gone-Default.desktop'), there: hex('Tool.desktop'), menu: 'menuapp'});
  await p.goto('http://127.0.0.1:8644/');
  await p.waitForFunction(() => typeof deskSync == 'function' && typeof debApps == 'function' && FSLOADED && fs['C:'], null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});USER=USER||ACCTS[0];return 1})()");
  await q("(async()=>{try{await debApps()}catch(e){};return 1})()");
  await q(`(()=>{const hp=homePath('DESKTOP');let o=fs;hp.forEach(x=>{if(!o[x])o[x]={};o=o[x]});
    o['chrome-gone-Default.desktop']=${JSON.stringify(L('Rudolf OS', '/home/rudolf/.cache/ms-playwright/chromium-1187/chrome-linux/chrome --app-id=x'))};
    o['Tool.desktop']=${JSON.stringify(L('Tool', '/usr/bin/tool'))};
    o['Away.desktop']=${JSON.stringify(L('Away', '/media/stick/app'))};
    o['menuapp.desktop']=${JSON.stringify(L('Menu App', 'menuapp'))};
    fsSave();EXPL.forEach(f=>f());return 1})()`);
  await p.waitForFunction(() => document.querySelectorAll('#desk > .ic.fic').length >= 4, null, {timeout: 10000});
  await p.waitForFunction(() => { const e = DESK.querySelector(':scope > .ic.fic[data-fn="chrome-gone-Default.desktop"]'); return e && e.classList.contains('gone') }, null, {timeout: 8000}).catch(() => {});
  const st = await q(`(()=>{const ic=n=>{const e=DESK.querySelector(':scope > .ic.fic[data-fn="'+CSS.escape(n)+'"]');return e?{gone:e.classList.contains('gone'),title:e.title,op:getComputedStyle(e).opacity,span:e.querySelector('span').textContent}:null};
    return {g:ic('chrome-gone-Default.desktop'),t:ic('Tool.desktop'),a:ic('Away.desktop'),m:ic('menuapp.desktop')}})()`);
  ok('1. a launcher whose program is missing shows greyed out (.gone, opacity .5), still by its own name', st.g && st.g.gone && st.g.op === '0.5' && st.g.span === 'Rudolf OS', st.g);
  ok('2. ...its title says "Program not found"', st.g && st.g.title === 'Rudolf OS — Program not found', st.g);
  ok('3. a launcher whose program is there, and one on a drive ("unknown"), stay as before', st.t && !st.t.gone && st.t.op === '1' && st.t.title === 'Tool — Program' && st.a && !st.a.gone && st.a.op === '1', {t: st.t, a: st.a});
  const calls = await q('T.calls.slice()');
  const chk = calls.filter(c => /debian\/check/.test(c));
  ok("4. each launcher outside the Start menu is asked about by its file's \"d-\" id; one the Start menu has is never asked", ['chrome-gone-Default.desktop', 'Tool.desktop', 'Away.desktop'].every(n => chk.includes('POST debian/check?id=d-' + hex(n))) && !chk.some(c => c.includes(hex('menuapp.desktop'))), chk);
  // another look at the desktop does not ask again (the file unchanged); a changed file is asked again
  const n0 = chk.length; await q('(()=>{deskSync();deskSync();return 1})()'); await p.waitForTimeout(300);
  const n1 = (await q('T.calls.slice()')).filter(c => /debian\/check/.test(c) && !c.includes(hex('Away.desktop'))).length;
  ok('5. an answer is kept: the desktop drawn again does not ask again for the same file', n1 === chk.filter(c => !c.includes(hex('Away.desktop'))).length, {n0, n1});
  // opening the greyed launcher: no launch; a notification that says so, whose action moves it to the Trash
  await q(`(()=>{window.__N=[];const n0=window.notify;window.notify=(t,m,o)=>{__N.push({t,m,o});return n0?n0(t,m,o):null};return 1})()`);
  const c0 = (await q('T.calls.slice()')).length;
  await q("(async()=>{await openDeskIcon(DESK.querySelector(':scope > .ic.fic[data-fn=\"chrome-gone-Default.desktop\"]'));return 1})()");
  await p.waitForTimeout(400);
  const after = await q('T.calls.slice()'), N = await q('__N.map(x=>({t:x.t,m:x.m,act:!!(x.o&&x.o.action)}))');
  ok('6. opening it starts nothing (no debian/launch)', !after.slice(c0).some(c => /debian\/launch/.test(c)), after.slice(c0));
  ok('7. ...and says the program is not on this computer anymore, with an action to move the shortcut to the Trash', N.length === 1 && N[0].t === 'Rudolf OS' && /not on this computer anymore/.test(N[0].m) && N[0].act, N);
  // the action: the launcher goes to the Trash (its file leaves the Desktop folder)
  await q(`(()=>{const r=[];window.notify=(t,m,o)=>{r.push(o);return null};window.__R=r;return 1})()`);
  await q("(async()=>{await openDeskIcon(DESK.querySelector(':scope > .ic.fic[data-fn=\"chrome-gone-Default.desktop\"]'));window.__R[0].action();return 1})()");
  await p.waitForTimeout(400);
  const gone2 = await q("(()=>({file:Object.keys(deskFiles()).includes('chrome-gone-Default.desktop'),icon:!!DESK.querySelector(':scope > .ic.fic[data-fn=\"chrome-gone-Default.desktop\"]'),trash:[...(typeof TR!='undefined'?TR:[])].map(t=>t.n)}))()");
  ok("8. the notification's action moves the launcher to the Trash (its file leaves the Desktop folder, its icon with it)", !gone2.file && !gone2.icon && gone2.trash.includes('chrome-gone-Default.desktop'), gone2);
  // opening a launcher whose program is there launches it as before; one not asked yet is asked first
  await q("(()=>{T.calls.length=0;return 1})()");
  await q("(async()=>{delete DKCHK['Tool.desktop'];await openDeskIcon(DESK.querySelector(':scope > .ic.fic[data-fn=\"Tool.desktop\"]'));return 1})()");
  await p.waitForTimeout(400);
  const c3 = await q('T.calls.slice()');
  ok('9. a launcher whose program is there opens as before (rudolf-debian\'s launch); not asked yet, it is asked first', c3.indexOf('POST debian/check?id=d-' + hex('Tool.desktop')) >= 0 && c3.indexOf('POST debian/launch?id=d-' + hex('Tool.desktop')) > c3.indexOf('POST debian/check?id=d-' + hex('Tool.desktop')), c3);
  // the icon given to the native desktop says gone (oneapp59.js's catalogue and deskquick63.js's quick list share the field)
  const src = fs.readFileSync(path.join(__dirname, '../../../desktop/oneapp59.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../../../desktop/deskquick63.js'), 'utf8');
  ok("10. the native desktop is given the same: both lists of its icons carry gone (rudolf-native.c draws it at opacity .5)", (src.match(/gone:d\.classList\.contains\('gone'\)\?1:0/g) || []).length === 2);
  ok('11. no page errors', !errs.length, errs);
  await b.close(); srv.close();
  console.log(`${R.filter(x => x).length}/${R.length} passed`); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('ERROR', e); process.exit(1) });
