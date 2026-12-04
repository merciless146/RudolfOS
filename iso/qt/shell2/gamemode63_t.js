// 1.6.3 (docs/plan-1.6.3.md Part 14): game mode frees the computer for the game, on the page (desktop/gamemode63.js, game51.js,
// linux26.js), rudolfd stood in. A Linux game full screen: urgent notifications (the battery low, a Linux app's call coming in,
// an alarm) still pop up while the others are held; the open windows saved when game mode starts (each app and its place,
// no Oracle) and removed when it ends; after the desktop restarted during a game, the next sign-in offers them back where
// they were; Settings › System health › Memory: "In game mode, free memory for the game" tells root (game/set?reclaim=) and
// says what root freed; "It opens above the desktop" said on Chromium, not on Native.   node gamemode63_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const M = {calls: [], src: [], enabled: true, reclaim: true, freed: 0, lx: false, engine: 'chromium'};
const status = () => ({ok: true, enabled: M.enabled, on: M.enabled && M.src.length > 0, throttled: M.src.some(s => s.kind == 'linux'), sources: M.src, games: [], cpu: '', reclaim: M.reclaim, freed: M.freed, notFreeing: ''});
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); let body = '';
  q.on('data', d => body += d); q.on('end', async () => {
    const J = (o, c) => { s.writeHead(c || 200, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', `<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"${M.engine}"};</script>`)) }
    if (u == '/api/events/wait') { await new Promise(r => setTimeout(r, 800)); s.writeHead(200); return s.end('{"ok":true,"events":""}') }
    if (u.startsWith('/api/game/')) { if (u != '/api/game/status' && q.method != 'POST') return J({ok: false, error: 'use POST'}, 405); const a = new URLSearchParams(qs || ''); M.calls.push(u.slice(10) + (qs ? '?' + qs : ''));
      if (u == '/api/game/on') { M.src = M.src.filter(x => x.src != a.get('src')); M.src.push({src: a.get('src'), kind: a.get('kind'), pid: null}) }
      if (u == '/api/game/off') M.src = M.src.filter(x => x.src != a.get('src'));
      if (u == '/api/game/set') { if (a.has('enabled')) M.enabled = a.get('enabled') == '1'; if (a.has('reclaim')) M.reclaim = a.get('reclaim') == '1' }
      return J(status()) }
    if (u == '/api/apps/windows') return J({ok: true, mode: M.lx ? 'win:1' : 'desktop', windows: M.lx ? [{win: 1, shown: true, fullscreen: true, title: 'Stand-in game'}] : []});
    if (u.startsWith('/api/')) return J({ok: true});
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(8763, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
const prep = "(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';" +
  "return 1})()";
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const ctx = await b.newContext({viewport: {width: 1280, height: 800}});
  let p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300)));
  const open = async () => { await p.goto('http://127.0.0.1:8763/'); await p.waitForFunction(() => typeof window.__gamemode63 != 'undefined' && typeof healthPanel == 'function', null, {timeout: 30000}); await p.evaluate(prep) };
  await open(); const q = s => p.evaluate(s);
  await wait(1500);
  // two windows open, then a Linux game full screen in front
  await q("(()=>{launch('calc');launch('notepad');const L=wins.filter(w=>w.app);L[0].el.style.left='333px';L[0].el.style.top='77px';return L.map(w=>w.app)})()");
  const apps = await q('wins.filter(w=>w.app).map(w=>w.app)');
  M.lx = true; await q('lxWinPoll()'); await wait(3500);
  ok('1. a Linux game full screen: game mode on', await q('gameMode()'), M.calls);
  const saved = await q('kvGet(GM63.key())');
  ok('2. ...the open windows saved (each app and its place; no titles)', saved && saved.wins && saved.wins.length == apps.length && saved.wins.some(w => w.l == 333 && w.t == 77) && !JSON.stringify(saved).includes('title'), [apps, saved]);
  const h0 = await q('GAME_HELD'); await q("notify('Mail','A new message')"); const h1 = await q('GAME_HELD');
  await q("notify('🪫 Battery low','9% left. Plug in the charger soon.',{app:'Power',kind:'warn',snd:'battery',urgent:true})");
  await q("notify('Discord','Incoming call',{urgent:true})");
  await q("notify('⏰ Alarm','Wake up',{kind:'error'})");
  const h2 = await q('GAME_HELD');
  ok('3. ...an ordinary notification held (kept in the centre, no pop-up)', h1 == h0 + 1, [h0, h1]);
  ok('4. ...the battery low, a call coming in and an alarm shown at once (none held)', h2 == h1, [h1, h2]);
  ok('5. ...the battery\'s own notification is marked urgent (sndrs60.js)', /snd:'battery',urgent:true/.test(fs.readFileSync(path.join(__dirname, '../../../desktop/sndrs60.js'), 'utf8')));
  // the desktop restarted during the game: the list is still kept; the next sign-in offers the windows back
  const kept = await q('kvGet(GM63.key())');
  p.removeAllListeners('pageerror'); await p.close(); p = await ctx.newPage(); p.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 300)));
  M.lx = false; M.src = []; await open();
  ok('6. after a restart during a game: the list still there', !!(await q('kvGet(GM63.key())')), kept);
  await q("(()=>{window.__nn=[];const o=notify;notify=function(t,m,op){__nn.push([t,m,op]);return o.apply(this,arguments)};return 1})()");
  await q('gm63Offer()'); await wait(300);
  const nn = await q("__nn.map(x=>[x[0],x[1]])");
  ok('7. ...the next sign-in says the desktop restarted during a game and names the apps', nn.some(x => x[0] == 'The desktop restarted during a game'), nn);
  await q("(()=>{wins.slice().forEach(w=>w.close());const x=__nn.find(x=>x[0]=='The desktop restarted during a game');x[2].action();return 1})()"); await wait(500);
  const back = await q("wins.filter(w=>w.app).map(w=>[w.app,parseInt(w.el.style.left),parseInt(w.el.style.top)])");
  ok('8. ...clicked: the windows open again where they were', apps.every(a => back.some(w => w[0] == a)) && back.some(w => w[1] == 333 && w[2] == 77), back);
  ok('9. ...and the list is gone (offered once)', !(await q('kvGet(GM63.key())')));
  // a game that ends normally: the list removed
  M.lx = true; await q('lxWinPoll()'); await wait(3000);
  ok('10. game mode again: saved', !!(await q('kvGet(GM63.key())')));
  M.lx = false; await q('lxWinPoll()'); await wait(3000);
  ok('11. ...the game ends normally: the list removed (nothing offered next time)', !(await q('kvGet(GM63.key())')));
  // Settings
  M.calls = []; M.freed = 512 * 1048576; M.src = [{src: 'page', kind: 'linux', pid: null}];
  await q("(()=>{wins.slice().forEach(w=>w.close());settings('health');return 1})()"); await wait(1500);
  await q('gm61Poll()'); await wait(3500);
  const txt = await q("(document.querySelector('.gsl59')||{}).textContent||''");
  ok('12. Settings › System health › Memory: "free memory for the game" says the desktop\'s memory is compressed too', /desktop’s own memory is compressed/.test(txt), txt.slice(0, 400));
  ok('13. ...and how much root freed for this game', /Freed for this game so far: 512 MiB/.test(txt), txt.slice(0, 500));
  await q("(()=>{const c=document.querySelector('#gsl59ck');c.checked=false;c.dispatchEvent(new Event('change'));return 1})()"); await wait(500);
  ok('14. ...turned off: root told (game/set?reclaim=0)', M.calls.includes('set?reclaim=0') && M.reclaim === false, M.calls);
  await q("(()=>{const c=document.querySelector('#gsl59ck');c.checked=true;c.dispatchEvent(new Event('change'));return 1})()"); await wait(500);
  ok('15. ...on again: game/set?reclaim=1', M.calls.includes('set?reclaim=1') && M.reclaim === true, M.calls);
  M.src = [];
  // "It opens above the desktop": Chromium yes, Native no
  ok('16. Chromium: lxAbove() (the notice is said)', await q('lxAbove()'));
  ok('17. Native: not said', await q("(()=>{const e=RD.engine;RD.engine='native';const r=lxAbove();RD.engine=e;return r===false})()"));
  ok('18. no page errors', errs.length == 0, errs);
  console.log(`${R.filter(Boolean).length}/${R.length} passed`); await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2) });
