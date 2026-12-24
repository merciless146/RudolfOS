// 1.6.4 (docs/plan-1.6.4.md, "Blitzen, assessed (track B2)", improvement 6; desktop/blzhelp164.js): the help pack is a map of
// today's Rudolf OS, made from the page's own lists. In the desktop page (iso/www/index.html, built by build19.py) in Chromium, on
// Standard and on the native desktop's app window (#app=blitzen, as rudolf-native shows it), with a stand-in rudolfd and model.
//   node blzhelp164_t.js [CHROME]     (port 8619, or BLZHELP_PORT)
// Asserts: 1. the pack keeps its first line and stays under 800 words; 2. its Settings pages are the Settings window's own, by
// their names, none missing, none made up; 3. each page's sections are those Settings' search knows (SETIDX), none made up, none
// dropped but the few left out on purpose; 4. Personalize's pages are Personalize's own; 5. the apps it names are in the Start
// menu's list; 6. every "Settings › page › section" it gives is a real page and section, and every control it names is in the
// page; 7. it follows the page: a section added to Settings' list comes in, an app taken away drops out; 8. a question that asks
// for no code is sent the map, and beside a long chat the part of it that fits; 9. Standard and Native the same.
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (c || d === undefined ? '' : ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600))) };
const T = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.html': 'text/html', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain', '.luau': 'text/plain'};
const PORT = +process.env.BLZHELP_PORT || 8619, URL0 = 'http://127.0.0.1:' + PORT + '/';
const HELP = 'RUDOLF OS (for questions about the system itself)';
const PAGE = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
// the controls the map names, as the page writes them (a control renamed or gone makes the map untrue)
const CONTROLS = ['Roll back system…', 'Reset password…', 'Add games…', 'Pin to taskbar', 'Open with', 'Restart now', "<h4 class='sh4'>VPN</h4>", "<h4 class='sh4'>Files and administrators</h4>", 'Games (Emu library)', "['Personalize',"];
// (a section a page shows only on a computer that has it: the VPN's, which rudolfd's VPN support adds)
const SHOWN_ONLY_WITH = {'Network Settings': ['VPN']};
const M = {asked: []};
const srv = http.createServer((q, s) => { const [u0] = q.url.split('?'); const u = decodeURIComponent(u0); const bs = [];
  q.on('data', d => bs.push(d)); q.on('end', () => { const body = Buffer.concat(bs).toString();
    const J = (o, c = 200) => { s.writeHead(c, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(PAGE.replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0' + (M.engine ? ',engine:"' + M.engine + '"' : '') + '};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => J({ok: true, events: []}), 20000);
    if (u == '/api/desktop/session') return M.session ? J(M.session) : J({ok: false, error: 'no native session'}, 404);
    if (u == '/api/ai/status') return J({ok: true, installed: true, persistent: true, cpu: 2, model: 'stand-in', loaded: true});
    if (u == '/api/ai/know/search') return J({ok: true, items: []});
    if (u == '/api/ai/guard') return J({ok: false}, 404);
    if (u == '/api/ai/chat') { const req = JSON.parse(body); M.asked.push(req); const text = 'Reply H1, a stand-in answer in words.';
      s.writeHead(200, {'content-type': 'text/event-stream'}); s.write('data: ' + JSON.stringify({choices: [{delta: {content: text}}]}) + '\n\n'); s.write('data: [DONE]\n\n'); return s.end() }
    if (u.startsWith('/api/')) return J({ok: true});
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1200, height: 860}});
  const errs = []; const watch = p => p.on('pageerror', e => { if (/blz|Blitzen|help/i.test(e.stack || e.message)) errs.push(String(e.message).slice(0, 200)) });
  let p = await ctx.newPage(); watch(p); await p.goto(URL0); await p.waitForFunction(() => typeof blitzenApp == 'function' && typeof acctNew == 'function', null, {timeout: 40000});
  const acct = await p.evaluate(`(async()=>{svj('bd95setup',1);['oobe'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    const a=await acctNew('Ann','pw-one','admin');ACCTS=[a];window.__sys=1;saveUser();USER=a;await userLogin(a,'pw-one');fsSave();fsFlush();await new Promise(r=>setTimeout(r,800));{const o=document.getElementById('login');o&&o.remove()}
    const hex=u=>[...new Uint8Array(u)].map(x=>x.toString(16).padStart(2,'0')).join('');return {id:a.id,pk:hex(await pbkBits('pw-one',a.ks,256)),fk:hex(FKRAW)}})()`);
  M.session = {ok: true, id: acct.id, n: 'Ann', r: 'admin', pk: acct.pk, fk: acct.fk};
  const until = async (pg, f, t) => { const e = Date.now() + (t || 30000); while (Date.now() < e) { if (await pg.evaluate(f).catch(() => 0)) return true; await new Promise(r => setTimeout(r, 150)) } return false };
  const results = {};
  for (const mode of ['Standard', 'Native']) {
    if (mode == 'Native') { await p.close(); M.engine = 'native'; p = await ctx.newPage(); watch(p);
      await p.addInitScript("window.webkit={messageHandlers:{rudolfNative:{postMessage:()=>{}}}};"); await p.goto(URL0 + '#app=blitzen');
      await p.waitForFunction(() => typeof blitzenApp == 'function' && USER, null, {timeout: 40000}) }
    const res = results[mode] = {}; const tag = mode + ': ';
    const help = await p.evaluate('BLZ_PACKS.help'); const lines = help.split('\n');
    // 1.
    const words = help.split(/\s+/).length;
    res.size = lines[0] == HELP && words < 800 && words > 300; ok(tag + `1. the pack keeps its first line and has ${words} words (under 800)`, res.size, lines[0]);
    // 2. the Settings window's own pages
    const win = await p.evaluate(`(async()=>{settings();await new Promise(r=>setTimeout(r,800));const W=SW;const o=Object.fromEntries(Object.entries(W.SEC).map(([k,v])=>[k,v[1]]));try{W.close?W.close():W.el.remove()}catch(e){}return o})()`);
    const mapPages = lines.filter(l => /^- [^:›]+(:|$)/.test(l) && lines.indexOf(l) < lines.findIndex(x => x.startsWith('PERSONALIZE'))).map(l => l.slice(2).split(':')[0]);
    const want = Object.values(win);
    res.pages = want.length > 15 && want.every(t => mapPages.includes(t)) && mapPages.every(t => want.includes(t)) && await p.evaluate(`JSON.stringify(BLZH_SET)`) == JSON.stringify(win);
    ok(tag + `2. its ${mapPages.length} Settings pages are the Settings window's own, by name`, res.pages, {missing: want.filter(t => !mapPages.includes(t)), made: mapPages.filter(t => !want.includes(t))});
    // 3. each page's sections: those Settings' search knows
    const idx = await p.evaluate('SETIDX'), skip = await p.evaluate('[...BLZH_SKIP]'); const bad = [], dropped = [];
    for (const [k, t] of Object.entries(win)) { const l = lines.find(x => x == '- ' + t || x.startsWith('- ' + t + ': ')) || ''; const got = l.includes(': ') ? l.slice(l.indexOf(': ') + 2).split('; ') : [];
      const known = (idx[k] || []).filter(e => e[2]).map(e => e[0]);
      got.forEach(s => { if (!known.includes(s)) bad.push(t + ' › ' + s) });
      known.forEach(s => { if (!got.includes(s) && !skip.includes(k + ':' + s) && s != t) dropped.push(t + ' › ' + s) }) }
    res.secs = !bad.length && !dropped.length && Object.keys(idx).length > 20;
    ok(tag + '3. every page\'s sections are Settings\' search\'s own (SETIDX): none made up, none dropped but those left out on purpose', res.secs, {bad, dropped});
    // 4. Personalize
    const ps = await p.evaluate(`Object.values(PS_SEC()).map(v=>v[1])`); const pl = lines.find(l => l.startsWith('PERSONALIZE')) || '';
    res.ps = ps.length > 5 && ps.every(t => pl.includes(t)); ok(tag + `4. Personalize's ${ps.length} pages, by their names`, res.ps, {ps, pl});
    // 5. the apps
    const apps = await p.evaluate(`Object.values(APPS).map(a=>a.name)`); const al = (lines.find(l => l.startsWith('APPS')) || '').replace(/^APPS \(Start menu\): /, '').replace(/\.$/, '');
    const named = al.split('; ').map(x => x.replace(/ \(.*$/, ''));
    res.apps = named.length > 8 && named.every(n => apps.includes(n)) && ['Emu', 'File Explorer', 'WordPro', 'Terminal'].every(n => named.includes(n));
    ok(tag + `5. the ${named.length} apps it names are the Start menu's`, res.apps, named.filter(n => !apps.includes(n)));
    // 6. every place it gives is real; every control it names is in the page
    const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const placesIn = txt => { const o = []; for (const [k, t] of Object.entries(win)) for (const m of txt.matchAll(new RegExp('(?:^|[^\\w])' + esc(t) + ' › ([^;,.\\n›]+)', 'g'))) o.push([k, t, m[1].trim()]); return o };
    const unreal = L => L.filter(([k, t, sc]) => { const c = [sc, sc.replace(/ \(.*$/, '')]; return !c.some(x => (idx[k] || []).some(e => e[0] == x) || (SHOWN_ONLY_WITH[t] || []).includes(x)) }).map(x => x[1] + ' › ' + x[2]);
    const places = placesIn(help), wrong = unreal(places);
    const catches = unreal(placesIn('Settings › Display Properties › Appearance; Settings › System Settings › Previous Version.')).length == 2;   // (the check itself finds made-up places)
    const missingCtl = CONTROLS.filter(c => !PAGE.includes(c));
    res.real = places.length >= 6 && catches && !wrong.length && !missingCtl.length;
    ok(tag + `6. its ${places.length} "page › section" places are real, and the ${CONTROLS.length} controls it names are in the page`, res.real, {wrong, missingCtl, catches});
    // 7. it follows the page
    const follows = await p.evaluate(`(()=>{const k='bt',add=['Made-up section for the test','',1];SETIDX[k].push(add);const a=BLZ_PACKS.help.includes('Made-up section for the test');SETIDX[k].pop();
      const q=APPS.quake;delete APPS.quake;const b=!BLZ_PACKS.help.includes('Quake Engine');APPS.quake=q;return a&&b&&BLZ_PACKS.help.includes('Quake Engine')})()`);
    res.follows = follows; ok(tag + '7. it follows the page: a section added to Settings\' list comes in, an app taken away drops out', follows);
    // 8. a question that asks for no code gets the map
    await p.evaluate(`(async()=>{let W=wins.find(w=>w.blz);if(!W){W=await blitzenApp()}window.__W=W;return !!W})()`); await until(p, '!!(window.__W&&__W.blz)');
    await p.evaluate(`__W.body.querySelector('.blznew').click()`);
    const a0 = M.asked.length; await p.evaluate(`__W.blz.ask('where would I change how the desk clock looks?',{})`);
    await until(p, `__W.blz.chat.msgs.filter(m=>m.role=='assistant').length>0&&!__W.blz.busy()`, 30000);
    const sys = (M.asked[a0] || {messages: [{content: ''}]}).messages[0].content;
    res.sent = sys.includes(HELP) && sys.includes('Display Properties: ') && sys.includes('PERSONALIZE (') && sys.includes('HOW TO:');
    ok(tag + '8. a question that asks for no code is sent the map', res.sent, sys.slice(0, 300));
    // ...and beside a long chat (a long file earlier), the part of it that fits, so the file still goes whole
    const pick = await p.evaluate(`(()=>{const f='CHARLIE line of a long file for the test.\\n'.repeat(360),m=[{role:'user',content:f},{role:'assistant',content:'ok'},{role:'user',content:'and now?'}];
      const a=blzHelpPick([{role:'user',content:'hello'}],4000),b=blzHelpPick(m,4000),c=blzHelpPick(m.concat([{role:'user',content:f}]),4000);
      return [a==BLZ_PACKS.help,b.startsWith(${JSON.stringify(HELP)})&&b.includes('HOW TO:')&&!b.includes('SETTINGS ('),c.startsWith(${JSON.stringify(HELP)})&&!c.includes('HOW TO:')&&c.split('\\n').length==2]})()`);
    res.pick = pick.every(x => x); ok(tag + '8b. beside a long chat only the HOW TO part is sent, beside a longer one only the first lines', res.pick, pick);
  }
  const keys = ['size', 'pages', 'secs', 'ps', 'apps', 'real', 'follows', 'sent', 'pick'];
  ok('9. Standard and Native the same', keys.every(k => results.Standard[k] === results.Native[k] && results.Standard[k]), keys.map(k => k + ':' + results.Standard[k] + '/' + results.Native[k]).join(' '));
  ok('no page errors from Blitzen', !errs.length, errs);
  await b.close(); srv.close();
  console.log(R.every(x => x) ? `blzhelp164_t: ${R.length} passed` : `blzhelp164_t: ${R.filter(x => !x).length} of ${R.length} FAILED`); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1) });
