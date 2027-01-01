// 1.6.4 (docs/plan-1.6.4.md Part 22, its third PR): the places that opened Settings on something that moved open Personalize there instead,
// and the desktop's right-click menu has Personalize (at Background), as other desktops have it. The desktop's menu, the taskbar's "Taskbar
// settings", the volume's "Desktop sounds…", Settings › Devices' touchpad "Settings", Help's links, the Start menu's search (Personalize's pages
// found and opened there; Settings' found as before) and what the native shell's search is given for them (oneapp59.js __oaSrch: "ps"); no
// place in the desktop's code left opening a page of Settings that is not there, or Settings' Mouse page, which only links now. Chromium's
// page and Lite's (the page told it is WebKit's).
//   node pslinks64_t.js        (port 8624)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), DESK = path.join(__dirname, '../../../desktop'), PORT = 8624;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
let ENGINE = '';
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.on('data', () => {}); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
    return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', `<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"${ENGINE}"};</script>`)) }
  if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
  if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000);
    s.writeHead(200, {'content-type': 'application/json'});
    return s.end(JSON.stringify(u == '/api/volume' ? {ok: true, volume: 60, muted: 0} : u == '/api/devices' ? {ok: true, drives: [], inputs: [{name: 'ELAN Touchpad', kind: 'touchpad'}], usb: []} : {ok: true})) }
  s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
// every place in the desktop's code that opens Settings at a page named in it: settings('KEY')
const CALLS = []; for (const f of fs.readdirSync(DESK).filter(f => /\.js$|^base_v24\.html$/.test(f))) { const t = fs.readFileSync(path.join(DESK, f), 'utf8'); for (const m of t.matchAll(/\bsettings\('([a-z0-9]+)'\)/g)) CALLS.push([f, m[1]]);
  for (const m of t.matchAll(/data-set='([a-z0-9]+)'/g)) CALLS.push([f + ' (data-set)', m[1]]) }
(async () => {
  const b = await chromium.launch();
  for (const eng of ['', 'webkit']) { ENGINE = eng; const E = eng ? 'Lite\'s page' : 'Chromium\'s';
    const ctx = await b.newContext({viewport: {width: 1280, height: 900}}), p = await ctx.newPage(), errs = []; p.on('pageerror', e => { if (/\bps[A-Z]|personalize|setWin|settings|Panel|startSearch|barMenu|deskMenu|sysVolPop|helpApp|oaSrch/.test(e.stack || '')) errs.push(e.message) });
    p.on('console', m => { if (/^\[\w+\.js\]|TrustedHTML|Trusted Type/.test(m.text())) errs.push(m.text()) });
    await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof personalize == 'function' && typeof startSearch == 'function' && typeof deskMenu == 'function', null, {timeout: 30000}); await wait(800);
    const q = s => p.evaluate(s);
    await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x',id:'uA'}];USER=ACCTS[0];return 1})()`);
    const closeAll = () => q("wins.slice().forEach(w=>{w._ok=1;w.close()});cmenuClose&&cmenuClose();document.querySelectorAll('.vp').forEach(v=>v.remove());1");
    const opened = () => q("[!!PSW&&wins.includes(PSW)&&PSW.sec||'',!!SW&&wins.includes(SW)&&SW.sec||'']");
    const item = async t => { await q(`[...document.querySelectorAll('.cmenu .cmi')].find(d=>d.textContent.trim().startsWith(${JSON.stringify(t)})).click()`); await wait(700) };
    // ---- the desktop's right-click menu
    await closeAll(); await q('deskMenu(400,300)'); await wait(200);
    const L = await q("[...document.querySelectorAll('.cmenu .cmi')].map(d=>d.textContent.trim())");
    ok(`${E}: 1. the desktop's right-click menu: Personalize, then Open settings…, at its end`, L.slice(-2).join('|') == 'Personalize|Open settings…', L);
    await item('Personalize'); ok(`${E}: 2. ...Personalize opens Personalize at Background, not Settings`, (await opened()).join() == 'bg,', await opened());
    await closeAll(); await p.mouse.click(640, 400, {button: 'right'}); await wait(300);
    ok(`${E}: 3. ...the same menu from a right-click on the desktop itself`, await q("[...document.querySelectorAll('.cmenu .cmi')].some(d=>d.textContent.trim()=='Personalize')"));
    // ---- the taskbar's menu
    await closeAll(); await q('barMenu(600,800)'); await wait(200); await item('Taskbar settings');
    ok(`${E}: 4. the taskbar's "Taskbar settings": Personalize at Taskbar`, (await opened()).join() == 'tb,', await opened());
    // ---- the volume's pop-up
    await closeAll(); await q('SV.v=60;sysVolPop()'); await wait(300); await q("document.querySelector('.svp a').click()"); await wait(700);
    ok(`${E}: 5. the volume's "Desktop sounds…": Personalize at Sounds`, (await opened()).join() == 'snd,', await opened());
    // ---- Settings › Devices
    await closeAll(); await q("settings('devs')"); await p.waitForSelector('.sc [data-mouse]', {timeout: 8000}).catch(() => {}); await q("document.querySelector('.sc [data-mouse]').click()"); await wait(700);
    ok(`${E}: 6. Settings › Devices, the touchpad's Settings: Personalize at Pointer and touch, Settings left at Devices`, (await opened()).join() == 'ptr,devs', await opened());
    // ---- Help
    await closeAll(); await q("helpApp('a11y')"); await wait(500); const H = await q("[...document.querySelectorAll('.hc [data-ps]')].map(e=>e.dataset.ps)");
    await q("document.querySelector('.hc [data-ps=ptr]').click()"); await wait(700);
    ok(`${E}: 7. Help › Accessibility: links to Personalize's pages (the pointer, the theme, the text, night light), opening Personalize there`, H.join() == 'ptr,colors,text,night' && (await opened())[0] == 'ptr', [H, await opened()]);
    // ---- the Start menu's search
    await closeAll(); const S = await q(`(()=>{const o={};for(const w of ['wallpaper','night light','mouse','touchpad','taskbar','desktop sounds','resolution','screen saver','dark theme','cursor','volume'])o[w]=startSearch(w).filter(r=>r.g=='Settings'||r.g=='Personalize').map(r=>r.g+':'+r.t.split(':')[0]);return o})()`);
    const want = {wallpaper: ['Personalize:Background'], 'night light': ['Personalize:Night light'], mouse: ['Settings:Accessibility', 'Personalize:Pointer and touch'], touchpad: ['Personalize:Pointer and touch'], taskbar: ['Personalize:Taskbar'],
      'desktop sounds': ['Personalize:Sounds'], resolution: ['Settings:Display'], 'screen saver': ['Settings:Display', 'Personalize:Screen saver'], 'dark theme': ['Personalize:Colours and theme'], cursor: ['Personalize:Pointer and touch'], volume: ['Settings:Sound']};
    const sbad = Object.keys(want).filter(w => S[w].join('|') != want[w].join('|')).map(w => [w, S[w]]);
    ok(`${E}: 8. the Start menu's search: what moved is found in Personalize (and no longer in Settings), what stayed in Settings (Accessibility's mouse keys still there)`, !sbad.length, sbad);
    ok(`${E}: 9. ...Personalize's eleven pages each found there, by their keys, and no page of Settings that only links (Mouse and touchpad)`, await q("PSPAGES.map(x=>x[0]).join()==Object.keys(PS_SEC()).join()&&!SETPAGES.some(x=>x[0]=='mouse')"));
    await q("startSearch('night light').find(r=>r.g=='Personalize').f()"); await wait(700);
    ok(`${E}: 10. ...and a Personalize result opens Personalize at its page`, (await opened()).join() == 'night,', await opened());
    // ---- what the native shell's search is given (oneapp59.js __oaSrch: "set" for Settings, "ps" for Personalize, as rudolf-native.c srch_do opens them)
    await closeAll(); const N = await q("(()=>{try{oaSrchRun()}catch(e){}if(typeof __oaSrch!='function')return null;return JSON.parse(__oaSrch('screen saver')).r.filter(r=>r.a=='set'||r.a=='ps').map(r=>r.a+':'+r.k)})()");
    ok(`${E}: 11. the native shell's search: "screen saver" gives Settings at disp (set) and Personalize at ssv (ps); nothing opened while it asks`, N && N.join() == 'set:disp,ps:ssv' && (await opened()).join() == ',', [N, await opened()]);
    // ---- no place left opening Settings at a page it does not have, or at its Mouse page
    const keys = await q("(()=>{settings('disp');return Object.keys(SW.SEC)})()"), stale = CALLS.filter(([f, k]) => !keys.includes(k) || k == 'mouse');
    ok(`${E}: 12. every settings('…') in the desktop's code (${CALLS.length}) names a page Settings has, and none its Mouse page`, !stale.length, stale);
    ok(`${E}: 13. no page error, nothing refused by Trusted Types`, !errs.length, errs);
    await ctx.close() }
  await b.close(); srv.close(); console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
