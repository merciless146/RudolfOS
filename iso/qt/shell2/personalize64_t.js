// 1.6.4 (docs/plan-1.6.4.md Part 22): Personalize, the app that took Settings' look and comfort settings. Every row that moved is in Personalize
// (on its page) and not in Settings; every row that stays is in Settings; each link in Settings opens its page; Search finds every moved row from both
// windows; a setting changed in Personalize is kept under the same key, with the same result on screen; Apply, Revert and Reset to defaults
// touch their own page's settings only; a standard user and a Guest have the same pages, the administrator's rows greyed as before; both
// windows open at once share nothing by accident; Chromium's page and Lite's (the page told it is WebKit's).
//   node personalize64_t.js [OUT]        (port 8622; with OUT, pictures of each page, light and dark)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), OUT = process.argv[2], PORT = 8622; if (OUT) fs.mkdirSync(OUT, {recursive: true});
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
let ENGINE = '', CALLS = [];
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.on('data', () => {}); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
    return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', `<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"${ENGINE}"};</script>`)) }
  if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
  if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000);
    CALLS.push(q.url.slice(5)); s.writeHead(200, {'content-type': 'application/json'});
    return s.end(JSON.stringify(u == '/api/volume' ? {ok: true, volume: 60, muted: 0} : u == '/api/devices' ? {ok: true, inputs: [], usb: []} : {ok: true})) }
  s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
// each control that moved, by its id (or selector), on its page of Personalize
const MOVED = {bg: ['#dynw', '#dyns', '#dm', '#daur', '#daurm', '#dstm', '#dlnm', '#bs', '.wp31', '#b1', '#b2'], lock: ['#lkbg', '#lkblur', '#lkdim', '#lkck', '#lkpos', '#lkuser', '.lkprev'],
  text: ['#ff', '#fs', '#tx', '#ic', '#is', '#dic', '#dis', '#did'], tb: ['#tb', '#dtg', '#dtbs', '#dtbbs', '#dtbbac', '#dtbbacm', '#dtbpc', '#dwspri'], title: ['#dtws', '#dtwm'],
  colors: ['#dtrs', '#dtrm', '#dtrspd', '.trpvrow', '#dac', '#dtbac', '#dtbacm', '#dicac', '#dicacm', '#dlpac', '#dlpacm', '#dlpbr', '#dwtint', '#ddk'], night: ['#dnl', '#dns', '#dnv'],
  ssv: ['#ssst', '.ssprev', '.sspc', '#sstime'], snd: ['#rsall', '[data-k=master][data-t=vol]', '[data-k=startup][data-t=p]', '[data-k=shot][data-t=vol]'],
  ptr: ['#ptsp', '#ptac', '#pttap', '#ptnat', '#pttyp', '#mpb', '#mpd', '#mps', '#mpo', '#csize', '#ccol', '#ctip', '#ctipm', '#cpst', '#cwait', '.curprev', '#clocate', '#chide', '#cclick']};
// what stays in Settings, by its page
const STAYS = {disp: ['#dsc', '#drt', '#dresbox', '#dfpsbox', '#dgp', '#sson', '#ssmin', '#sslock', '#dtab', '#dmons'], vol: ['.sysv', '.mix', '.sink', '.card', '.mics', '.ec'],
  acc: ['#acb', '#asr', '#att', '#amg', '#arm', '#art', '#adf', '#avc', '#alc', '#acs', '#avo', '#avk', '#ask', '#aslk']};
const LINKS = {disp: ['bg', 'lock', 'text', 'tb', 'title', 'colors', 'night', 'ssv'], vol: ['snd'], mouse: ['ptr'], acc: ['ptr']};
(async () => {
  const b = await chromium.launch();
  for (const eng of ['', 'webkit']) { ENGINE = eng; const E = eng ? 'Lite\'s page' : 'Chromium\'s';
    const ctx = await b.newContext({viewport: {width: 1280, height: 900}}), p = await ctx.newPage(), errs = []; p.on('pageerror', e => { if (/\bps[A-Z]|personalize|setWin|settings|Panel/.test(e.stack || '')) errs.push(e.message) });
    p.on('console', m => { if (/^\[\w+\.js\]|TrustedHTML|Trusted Type/.test(m.text())) errs.push(m.text()) });
    await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof personalize == 'function' && typeof ssAttach == 'function', null, {timeout: 30000}); await wait(800);
    const q = s => p.evaluate(s);
    await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x',id:'uA'}];USER=ACCTS[0];return 1})()`);
    const shown = (W, sel) => p.evaluate(([W, sel]) => { const w = W == 'S' ? SW : PSW; return sel.filter(s => [...w.body.querySelectorAll('.sc ' + s.split(',').join(',.sc '))].some(e => e.getClientRects().length)) }, [W, sel]);
    const pgo = async k => { await q(`personalize('${k}');PSW.show('${k}',1)`); await wait(500) }, sgo = async k => { await q(`settings('${k}');SW.show('${k}',1)`); await wait(900) };
    // ---- the app
    ok(`${E}: 1. Personalize is in the Start menu, right after Settings, with an icon of its own`, await q(`(()=>{const L=[...document.querySelectorAll('#menu ul li')],i=L.findIndex(l=>l.dataset.a=='settings');const n=L[i+1];return n&&n.dataset.a=='personalize'&&/Personalize/.test(n.textContent)&&EMO2IC[APPS.personalize.icon]=='persona'&&icSvg('persona')!=icSvg('gear')&&icSvg('persona')!=icSvg('paint')})()`));
    await q("document.querySelector('#menu li[data-a=personalize]').click()"); await wait(900);
    ok(`${E}: 2. ...it opens a window of its own at Background`, await q("!!PSW&&PSW.app=='personalize'&&PSW.sec=='bg'&&PSW!==SW&&PSW.body.querySelector('.sc h3').textContent=='Background'"));
    ok(`${E}: 3. ...with the ten pages the plan names, in its order, and Account picture (1.6.5) after the lock screen`, await q("[...PSW.body.querySelectorAll('.sn div')].map(d=>d.textContent.replace(/^\\S+\\s+/,'')).join('|')") == 'Background|Lock screen|Account picture|Text and icons|Taskbar|Title bars|Colours and theme|Night light|Screen saver|Sounds|Pointer and touch');
    // ---- every row that moved, and every one that stayed
    const miss = [], all = Object.values(MOVED).flat(), still = [];
    for (const k of Object.keys(MOVED)) { await pgo(k); const s = await shown('P', MOVED[k]); MOVED[k].filter(x => !s.includes(x)).forEach(x => miss.push(k + ' ' + x)) }
    ok(`${E}: 4. every setting that moved is on its page of Personalize (${all.length})`, !miss.length, miss);
    await q('PSW.close()'); const gone = [], keep = [], ids = all.filter(x => /^#/.test(x) || x == '.curprev' || x == '.wp31');
    await sgo('disp'); const keys = await q('Object.keys(SW.SEC)');
    for (const k of keys) { await sgo(k); (await shown('S', ids)).forEach(x => still.push(k + ' ' + x)); if (STAYS[k]) { const s = await shown('S', STAYS[k]); STAYS[k].filter(x => !s.includes(x)).forEach(x => gone.push(k + ' ' + x)) } }
    ok(`${E}: 5. ...and on no page of Settings (${keys.length} pages)`, !still.length, still);
    ok(`${E}: 6. every setting that stays is still in Settings`, !gone.length, gone);
    // ---- the links
    const bad = [];
    for (const k of Object.keys(LINKS)) { await sgo(k); const L = await q("[...SW.body.querySelectorAll('.sc .pslink')].map(x=>[x.dataset.ps,x.textContent])"); if (L.map(x => x[0]).join() != LINKS[k].join() || !L.every(x => /in Personalize›$/.test(x[1]))) bad.push([k, L]);
      for (const l of LINKS[k]) { await q(`PSW&&PSW.close()`); await q(`SW.body.querySelector('.sc .pslink[data-ps=${l}]').click()`); await wait(350); if (await q('PSW&&PSW.sec') != l || !(await q('wins.includes(SW)'))) bad.push(k + ' > ' + l) } }
    ok(`${E}: 7. each link in Settings opens Personalize on its section`, !bad.length, bad);
    if (!eng) { // ---- search, from both windows
      const nf = await p.evaluate(() => { const A = ssAll(SW.SEC), B = ssAll(PSW.SEC, 'Personalize'), out = []; for (const k in PSW.SEC) for (const [t] of SETIDX[k]) { if (/^[^A-Za-z0-9]*$/.test(t)) continue; const f = L => ssMatch(L, t).some(e => e.t == t && e.k == k); if (!f(A)) out.push('Settings: ' + t); if (!f(B)) out.push('Personalize: ' + t) } return out });
      ok('8. Search finds every setting that moved, in Settings and in Personalize', !nf.length, nf);
      await sgo('net'); await q('PSW&&PSW.close()'); await p.fill('.ssq', 'night light'); await wait(200);
      ok('9. ...in Settings with its place in Personalize under it', /^Personalize/.test(await q("SW.body.querySelector('.ssr .ssp').textContent"))); await p.keyboard.press('Enter'); await wait(900);
      ok('10. ...and Enter opens it there, Settings left as it was', await q("PSW&&PSW.sec=='night'&&SW.sec=='net'")) }
    // ---- the same keys, the same result, Apply, Revert, Reset
    const foot = async (W, c) => { await q(`${W}.body.querySelector('.sfoot .${c}').click()`); await wait(200); await q("document.querySelector('.sdlg button:last-child').click()"); await wait(300) };
    const saved = () => q("JSON.parse(localStorage.getItem('bd95set:'+uid())||localStorage.getItem('bd95set')||'{}')");
    await pgo('tb'); await p.selectOption('#tb', 'top'); await wait(200);
    ok(`${E}: 11. the taskbar's position, changed in Personalize: shown at once, not kept before Apply`, await q("document.body.classList.contains('top')&&secDirty('tb')&&!secDirty('disp')&&!secDirty('bg')") && (await saved()).tb != 'top');
    await foot('PSW', 'sfa'); ok(`${E}: 12. ...Apply keeps it under the key Settings used (tb)`, (await saved()).tb == 'top' && !(await q("secDirty('tb')")));
    await pgo('colors'); await q("liveSet(PSW.body.querySelector('.sc'),'accent','#16a34a')"); await foot('PSW', 'sfa');
    await pgo('night'); await p.check('#dnl'); await wait(200); await foot('PSW', 'sfa'); ok(`${E}: 13. night light and the accent colour: kept as nl and accent`, await saved().then(s => s.nl === true && s.accent == '#16a34a'));
    await p.uncheck('#dnl'); await foot('PSW', 'sfv'); ok(`${E}: 14. Revert: back to what was kept`, await q("S.nl===true&&document.querySelector('#dnl').checked"));
    await foot('PSW', 'sfr'); ok(`${E}: 15. Reset to defaults on one page: its own settings only (night light off; the taskbar, the accent colour and the scaling left)`, await saved().then(s => s.nl === false && s.tb == 'top' && s.accent == '#16a34a'));
    await q("S.scale=110;SC.scale=110;persistS()"); await sgo('disp'); await foot('SW', 'sfr');
    ok(`${E}: 16. Display Properties' Reset to defaults leaves Personalize's settings alone`, await saved().then(s => s.tb == 'top' && s.accent == '#16a34a')); await q("S.scale=100;SC.scale=100;S.tb=SC.tb='bottom';S.accent=SC.accent='#2563eb';persistS();applySet()");
    await pgo('snd'); await p.locator('.sc [data-k=startup][data-t=vol]').evaluate(e => { e.value = 33; e.dispatchEvent(new Event('input', {bubbles: true})) }); await wait(200); await foot('PSW', 'sfa');
    ok(`${E}: 17. a sound's volume: kept in snd, as Volume Controls kept it`, (await saved()).snd.startup.vol == 33);
    CALLS = []; await pgo('ptr'); await p.locator('#ptsp').evaluate(e => { e.value = 2; e.dispatchEvent(new Event('input', {bubbles: true})) }); await wait(300);
    ok(`${E}: 18. the pointer's speed: kept at once and sent to rudolfd (pointer?speed=2), as the mouse's page did`, CALLS.some(c => /^pointer\?speed=2&/.test(c)) && (await saved()).ptr.speed == 2, CALLS);
    await p.selectOption('#csize', '48'); await wait(200); ok(`${E}: 19. the cursor's size: with Apply, as Accessibility had it`, await q("S.csize===48&&SC.csize!==48&&secDirty('ptr')&&!secDirty('acc')")); await foot('PSW', 'sfa');
    ok(`${E}: 20. ...kept as csize`, (await saved()).csize === 48);
    await q("S.slowk=SC.slowk=500;persistS()"); await foot('PSW', 'sfr'); ok(`${E}: 21. Reset to defaults there: the cursor and the mouse, not Accessibility's settings`, await saved().then(s => s.csize == 'system' && s.ptr.speed == 1 && s.slowk == 500), await saved().then(s => [s.csize, s.ptr, s.slowk]));
    await q("SYSC.ssstyle='stars';sysSave()"); await pgo('ssv'); await p.selectOption('#ssst', 'aurora'); await wait(200);
    ok(`${E}: 22. the screen saver's style: kept for the computer (bd95sys ssstyle), its time and password untouched`, await q("(()=>{const v=JSON.parse(localStorage.getItem('bd95sys'));return v.ssstyle=='aurora'&&v.ssmin==SYSC.ssmin&&v.lockss==SYSC.lockss})()"));
    await pgo('lock'); await p.selectOption('#lkck', 'small'); await wait(200); ok(`${E}: 23. the lock screen's clock: kept for the computer (bd95sys lk)`, await q("JSON.parse(localStorage.getItem('bd95sys')).lk.clock=='small'"));
    // ---- an unapplied change asks; both windows
    await pgo('title'); await p.selectOption('#dtws', 'retro'); await wait(200); await q("PSW.close()"); await wait(300);
    ok(`${E}: 24. closing Personalize with a change not applied asks, as Settings does`, await q("wins.includes(PSW)&&/not applied yet/.test(document.querySelector('.sdlg').textContent)"));
    await q("[...document.querySelectorAll('.sdlg button')].find(b=>b.textContent=='Discard').click()"); await wait(300); ok(`${E}: 25. ...Discard closes it, the change gone`, await q("!PSW&&S.twstyle=='standard'"));
    await sgo('disp'); await pgo('bg'); const dup = await q("(()=>{const n={};[...SW.body.querySelectorAll('[id]'),...PSW.body.querySelectorAll('[id]')].forEach(e=>{if(!/^ssdd/.test(e.id))n[e.id]=(n[e.id]||0)+1});return Object.keys(n).filter(k=>n[k]>1)})()");
    ok(`${E}: 26. both windows open: no control has the same id in the two`, !dup.length, dup);
    // ---- other accounts
    for (const [r, w] of [['user', 'a standard user'], ['guest', 'the Guest']]) { await q(`wins.slice().forEach(w=>{w._ok=1;w.close()});USER={n:'Bea',r:'${r}',id:'uB'};1`); const m = [];
      for (const k of Object.keys(MOVED)) { await pgo(k); const s = await shown('P', MOVED[k]); MOVED[k].filter(x => !s.includes(x)).forEach(x => m.push(k + ' ' + x));
        if (k == 'lock') (await q("[...PSW.body.querySelectorAll('.lk58 input,.lk58 select')].filter(e=>!e.disabled).map(e=>e.id)")).forEach(x => m.push('not greyed ' + x)); if (k == 'ssv') (await q("['ssst','sstime'].filter(i=>!document.getElementById(i).disabled)")).forEach(x => m.push('not greyed ' + x)) }
      ok(`${E}: 27. ${w}: the same pages; the computer's own (the lock screen, the screen saver) greyed, as they were`, !m.length, m) }
    ok(`${E}: 28. no page error, no page's addition failed, nothing refused by Trusted Types`, !errs.length, errs);
    if (OUT && !eng) { await q("USER=ACCTS[0];1"); for (const dm of ['light', 'dark']) { await q(`wins.slice().forEach(w=>{w._ok=1;w.close()});S.dm=SC.dm='${dm}';applySet();1`);
      for (const k of Object.keys(MOVED)) { await pgo(k); await wait(500); await p.screenshot({path: path.join(OUT, `personalize-${k}-${dm}.png`)}) } await q('PSW.close()');
      for (const k of Object.keys(LINKS)) { await sgo(k); await q("(()=>{const l=SW.body.querySelector('.pslinks');l&&l.scrollIntoView({block:'end'})})()"); await wait(300); await p.screenshot({path: path.join(OUT, `settings-${k}-${dm}.png`)}) } } }
    await ctx.close() }
  await b.close(); srv.close(); console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
