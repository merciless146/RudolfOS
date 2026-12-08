// 1.6.4 (docs/plan-1.6.4.md Part 10, items 2 to 4): the ⋮ on Rudolf's title bar for an app that draws a bar of its own, on the
// page's frames (Chromium's and Lite's desktop: xframe62.js, onebar64.js). A stand-in rudolfd gives apps/windows: a Linux app with
// a bar of its own (Discord, installed: Flathub), a window of no app Rudolf OS installed with a bar of its own, and one without.
// The ⋮ left of ─ □ ✕ only where the window draws its own bar; its menu (Properties…, the switch greyed and on, saying why);
// Properties of the app and of the window; the choice kept per account and app (bd95titlebar:ACCOUNT, sent to rudolfd's copy,
// lsync), shown and changed in Settings › Apps › Title bars, kept after the window is closed and opened again and after the page
// is loaded again (a restart); Rudolf's title bar there whatever is chosen; Rudolf's own windows without ⋮.
//   node onebar64_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8673;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 500) : '')) };
const srv = http.createServer((q, s) => { s.writeHead(200, {'content-type': 'text/html'}); s.end(String(fs.readFileSync(path.join(WWW, 'index.html'))).replace('<head>', '<head><script type="application/json" id="rudolfd-boot">{"token":"x","base":"","boot":"uefi","media":"disk","live":0,"recovery":0,"engine":"chromium"}</script>')) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1280, height: 800}}); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { window.CALLS = [];   /* (rudolfd's boot data in the page, as rudolfd gives it: the storage copy to lsync with it) */
    window.WINS = [{win: '3a00002', web: false, shown: false, fullscreen: false, ownbar: true, class: 'discord', instance: 'discord', title: 'Discord'},
      {win: '3b00003', web: false, shown: false, fullscreen: false, ownbar: true, class: 'mystery', instance: 'mystery', title: 'Mystery tool'},
      {win: '3c00004', web: false, shown: false, fullscreen: false, ownbar: false, class: 'gedit', instance: 'gedit', title: 'Text Editor'}];
    const f0 = window.fetch; window.fetch = (u, o) => { u = String(u); if (u.includes('/api/')) { const a = u.split('/api/')[1]; CALLS.push(((o && o.method) || 'GET') + ' ' + a + (o && typeof o.body == 'string' ? ' ' + o.body.slice(0, 400000) : ''));
      const body = a.startsWith('apps/windows') ? {windows: WINS, mode: 'desktop'} : {items: [], apps: [], windows: [], events: []};
      return Promise.resolve(new Response(JSON.stringify(Object.assign({ok: true}, body)), {headers: {'content-type': 'application/json'}})) } return f0(u, o) } });
  const signIn = async () => {
    await p.waitForFunction(() => typeof obMenu == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db, null, {timeout: 30000});
    await p.evaluate(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});if(!ACCTS.length){ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'});saveUser()}USER=ACCTS[0];await userLogin(USER,'a1');return 1})()`);
    await p.evaluate(() => { LX.inst = [{id: 'com.discordapp.Discord', name: 'Discord', launchers: [{desktop: 'com.discordapp.Discord', name: 'Discord', icon: 'com.discordapp.Discord', wmclass: 'discord', mime: '', cats: ''}]}]; lxRegister(); lxWinPoll() });
    await wait(1200) };
  await p.goto(`http://127.0.0.1:${PORT}/`); await signIn();
  const frame = id => p.evaluate(id => { const el = document.querySelector(`.win.xfr[data-xwin="${id}"]`); if (!el) return null; const tb = el.querySelector('.tb');
    return {bar: !!tb, title: (tb.querySelector('.t') || {}).textContent, btns: [...tb.querySelectorAll('button')].map(b => b.className || b.textContent), dots: !!tb.querySelector('.tbdots')} }, id);
  let d = await frame('3a00002'), m = await frame('3b00003'), g = await frame('3c00004');
  ok('1. a Linux app that draws its own bar (Discord): Rudolf\'s title bar with ⋮ left of ─ □ ✕', d && d.bar && d.title == 'Discord' && d.btns.join(',') == 'tbdots,mn,mx,cl', d);
  ok('2. ...a window of no app Rudolf OS installed that draws its own bar: ⋮ too', m && m.dots, m);
  ok('3. ...a window without a bar of its own: Rudolf\'s title bar, no ⋮', g && g.bar && !g.dots && g.btns.join(',') == 'mn,mx,cl', g);
  const own = await p.evaluate("[...wins].filter(w=>!w.xf).length");
  await p.evaluate("launch('notepad')"); await wait(400);
  ok('4. Rudolf\'s own window (Notepad): no ⋮', await p.evaluate("(()=>{const W=wins.find(w=>w.app=='notepad');return !!W&&!W.el.querySelector('.tb .tbdots')})()"), own);
  const menu = () => p.evaluate("[...document.querySelectorAll('.ctx .cmi')].map(e=>({t:e.querySelector('span').textContent,dis:e.classList.contains('dis'),ck:e.getAttribute('aria-checked')}))");
  const click = t => p.evaluate(`(()=>{const e=[...document.querySelectorAll('.ctx .cmi')].find(e=>e.querySelector('span').textContent==${JSON.stringify(t)});e&&e.click();return !!e})()`);
  await p.evaluate("document.querySelector('.win.xfr[data-xwin=\"3a00002\"] .tbdots').click()"); await wait(300);
  let mm = await menu();
  ok('5. its menu: Properties…, then "Use the app\'s own bar" on and greyed, saying why', mm.length == 3 && mm[0].t == 'Properties…' && !mm[0].dis && mm[1].t == "Use the app's own bar" && mm[1].dis && mm[1].ck == 'true' && mm[2].dis && /cannot be hidden/.test(mm[2].t), mm);
  const pos = await p.evaluate(() => { const b = document.querySelector('.win.xfr[data-xwin="3a00002"] .tbdots').getBoundingClientRect(), m = document.querySelector('.ctx').getBoundingClientRect(); return [b.left, b.right, b.bottom, m.left, m.right, m.top, innerWidth] });
  ok('6. ...the menu opens below the ⋮ (kept on the screen, as every menu)', Math.abs(pos[5] - pos[2]) < 3 && pos[3] <= pos[0] + 2 && pos[4] >= pos[1] - 2 && pos[4] <= pos[6], pos);
  await click('Properties…'); await wait(500);
  ok('7. Properties… of an installed app: its Properties (appprops56.js: Linux app (Flathub))', await p.evaluate("(()=>{const W=wins.find(w=>/^Discord Properties/.test(w.el.querySelector('.t').textContent));return !!W&&/Flathub/.test(W.body.textContent)})()"), await p.evaluate("wins.map(w=>w.el.querySelector('.t').textContent)"));
  await p.evaluate("document.querySelector('.win.xfr[data-xwin=\"3b00003\"] .tbdots').click()"); await wait(300); await click('Properties…'); await wait(400);
  ok('8. Properties… of a window of no installed app: the window\'s own (its name, kind, class, title bar)', await p.evaluate("(()=>{const W=wins.find(w=>/^Mystery tool Properties/.test(w.el.querySelector('.t').textContent));const t=W&&W.body.textContent||'';return /Window class/.test(t)&&/mystery/.test(t)&&/Linux app/.test(t)&&/Rudolf’s|Rudolf's/.test(t)})()"));
  // Settings › Apps: nothing listed until an app has a choice
  const setApps = () => p.evaluate(() => { const c = document.createElement('div'); document.body.appendChild(c); appsPanel(c); const s = c.querySelector('.obset'); const r = s ? [...s.querySelectorAll('.r2')].map(x => ({k: x.querySelector('label').textContent, on: x.querySelector('input').checked})) : null; c.remove(); return r });
  ok('9. Settings › Apps: no Title bars section while no app has a choice', (await setApps()) === null);
  // the choice (as the native desktop or an app on the cut list makes it): kept per account and app, sent to rudolfd's copy
  await p.evaluate("CALLS.length=0;obSet('discord',true)"); await p.evaluate("window.__rudolfLsFlush&&__rudolfLsFlush()"); await wait(300);
  const key = await p.evaluate("obK()");
  ok('10. the choice kept for the account and app: bd95titlebar:ACCOUNT {"discord":"own"}', key == 'bd95titlebar:' + (await p.evaluate('uid()')) && (await p.evaluate("JSON.stringify(ld(obK(),{}))")) == '{"discord":"own"}', key);
  ok('11. ...beside the account\'s settings in rudolfd\'s copy (lsync), not the browser\'s storage alone', await p.evaluate(`CALLS.some(c=>/^POST lsync/.test(c)&&c.includes(${JSON.stringify(key)}))`), await p.evaluate('CALLS.filter(c=>/lsync/.test(c)).map(c=>c.slice(0,200))'));
  d = await frame('3a00002');
  ok('12. Rudolf\'s title bar stays whatever is chosen (item 4): title, ⋮, ─ □ ✕', d && d.bar && d.btns.join(',') == 'tbdots,mn,mx,cl', d);
  let sa = await setApps();
  ok('13. Settings › Apps › Title bars lists the app\'s choice', sa && sa.length == 1 && sa[0].k == 'discord' && sa[0].on, sa);
  await p.evaluate(() => { const c = document.createElement('div'); c.id = 'obt'; document.body.appendChild(c); appsPanel(c); const i = c.querySelector('.obset input'); i.checked = false; i.dispatchEvent(new Event('change')) }); await wait(200);
  ok('14. ...and changes it (off: "rudolf")', await p.evaluate("ld(obK(),{}).discord==='rudolf'"));
  await p.evaluate(() => { const c = document.getElementById('obt'); c.querySelector('.obset .obf').click() }); await wait(200);
  ok('15. ...Forget takes it away', await p.evaluate("!('discord' in ld(obK(),{}))&&!document.querySelector('#obt .obset')"));
  await p.evaluate("document.getElementById('obt').remove();obSet('discord',true)");
  // the window closed and opened again
  await p.evaluate("WINS=WINS.filter(w=>w.win!='3a00002');lxWinPoll()"); await wait(800);
  ok('16. the window closed: its frame gone', !(await frame('3a00002')));
  await p.evaluate("WINS.unshift({win:'3a00009',web:false,shown:false,fullscreen:false,ownbar:true,class:'discord',instance:'discord',title:'Discord'});lxWinPoll()"); await wait(800);
  d = await frame('3a00009');
  ok('17. ...opened again: ⋮ on Rudolf\'s bar, the choice still the account\'s', d && d.dots && await p.evaluate("obOwn('discord')"), d);
  // a restart: the page loaded again
  await p.reload(); await signIn();
  d = await frame('3a00002');
  ok('18. after a restart (the page loaded again): ⋮ on Rudolf\'s bar, the choice kept', d && d.dots && d.bar && await p.evaluate("obOwn('discord')"), d);
  sa = await setApps();
  ok('19. ...Settings › Apps still lists it', sa && sa.length == 1 && sa[0].on, sa);
  ok('20. a window\'s ownbar coming and going: its ⋮ with it', await p.evaluate(async () => { WINS[0].ownbar = false; await lxWinPoll(); const a = !document.querySelector('.win.xfr[data-xwin="3a00002"] .tbdots'); WINS[0].ownbar = true; await lxWinPoll(); return a && !!document.querySelector('.win.xfr[data-xwin="3a00002"] .tbdots') }));
  ok('no page error', !errs.length, errs);
  await b.close(); srv.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
