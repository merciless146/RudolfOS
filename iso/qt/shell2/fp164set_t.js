// 1.6.4 (docs/plan-1.6.4.md Part 17, item 5's site menu and item 6): the fingerprinting protection's switch beside Oracle's address and
// Settings › Oracle › Fingerprinting (desktop/orafpui64.js), on the built page with rudolf-webkit's protocol standing in for the shell
// (the page is the same on the three desktops: Chromium, Lite and Native's Oracle window; native Settings is settings_t.sh's).
//   S1-S3. Settings: Standard chosen at first; Strict, Off and Standard again each kept at once (S.ofp, the account's saved settings)
//          and sent to the tabs (op fp's cfg); the security log says who changed it.
//   M1-M4. the site menu (the shield's): "Fingerprinting protection: On"; its switch sets the site (its registrable domain) to Off, sends
//          it and loads the tab again; the menu then says "Off for this site"; Strict says "On (Strict)"; Off in Settings, no switch.
//   L1-L3. the site set to Off listed in Settings; its Remove puts it back (sent, the list empty, the menu "On" again).
//   T1.    a Tor window: no switch; the line says Tor windows always look the same.
//   A1-A2. per account: two accounts, each its own setting (one's Strict and its site never the other's, back again at its sign-in).
//   F1.    Search in Settings finds "Fingerprinting" (Settings › Oracle), and its choices.
//   node fp164set_t.js [CHROME]   (port 8677)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const api = a => a == 'events' ? {ok: true, events: ''} : a == 'info' ? {ok: true, backlight: false, live: 0, boot: 'uefi', kernel: 'test'} : {ok: true};
const srv = http.createServer((q, s) => { const [u0] = q.url.split('?'); const u = decodeURIComponent(u0);
  q.on('data', () => {}); q.on('end', async () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"webkit"};window.__out=[];window.webkit={messageHandlers:{rudolfShell:{postMessage:m=>__out.push(m)}}}</script>')) }
    if (u == '/api/events/wait') await new Promise(r => setTimeout(r, 800));
    if (u.startsWith('/api/')) { s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(api(u.slice(5) == 'events/wait' ? 'events' : u.slice(5)))) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(8677, '127.0.0.1');
const prep = "(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.__net=false;window.__sys=false;delete S.ofp;if(SC)delete SC.ofp})()";
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--disable-gpu']});
  const ctx = await b.newContext({viewport: {width: 1280, height: 800}});
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.stack.slice(0, 300)));
  await p.goto('http://127.0.0.1:8677/'); await p.waitForFunction(() => typeof browser == 'function' && typeof rtOn == 'function' && typeof oraFpPanel == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s); await q(prep);
  await q("__rwkIn({rudolfShell:'hello',version:'webkit-1.6.4',caps:['tabs']})"); await p.waitForTimeout(200);
  const fpSent = n0 => q(`__out.slice(${n0}).filter(m=>m.op=='fp').map(m=>m.cfg)`);
  // ---- Settings › Oracle › Fingerprinting
  const SETW = "(()=>SW&&SW.body.querySelector('.ofpbox'))()";
  await q("settings('web')"); await p.waitForTimeout(400);
  ok('S1. Settings › Oracle has Fingerprinting: Standard (the default), Strict, Off, Standard chosen, a line under each, its sites "None"',
    await q(`(()=>{const x=${SETW};if(!x)return 0;const L=[...x.querySelectorAll('label')].map(l=>l.textContent.trim()).join('|');return x.querySelector('h4').textContent=='Fingerprinting'&&L=='Standard (the default)|Strict|Off'&&x.querySelector('.ofpm-std').checked&&x.querySelectorAll('div.msg').length>=5&&/None/.test(x.querySelector('.ofpl').textContent)})()`), await q(`(${SETW}||{}).textContent`));
  const order = await q("[...SW.body.querySelectorAll('h4')].map(h=>h.textContent).join('|')");
  ok('S1b. ...after Website data (when shown), before Video (Part 21, item 12) and Memory, as native Settings has it', /Fingerprinting\|Video\|Memory/.test(order), order);
  let n0 = await q('__out.length'); const log0 = await q("((JSON.parse(localStorage.getItem('bd95seclog')||'{}').sys)||[]).length");
  const pickMode = async k => { await p.click(`.ofpbox .ofpm-${k}`); await p.waitForTimeout(150) };
  await pickMode('strict'); let sent = await fpSent(n0);
  ok('S2. Strict: kept at once (S.ofp, the saved settings) and sent (op fp {m: strict})', JSON.stringify(await q('S.ofp')) == '{"m":"strict","off":[]}' && await q("JSON.parse(localStorage.getItem('bd95set')).ofp.m") == 'strict' && sent.some(c => c.m == 'strict'), [await q('S.ofp'), sent]);
  n0 = await q('__out.length'); await pickMode('off'); sent = await fpSent(n0); const offOk = (await q('S.ofp.m')) == 'off' && sent.some(c => c.m == 'off');
  n0 = await q('__out.length'); await pickMode('std'); sent = await fpSent(n0);
  ok('S3. Off, then Standard: each kept and sent; the security log says who set it', offOk && (await q('S.ofp.m')) == 'std' && sent.some(c => c.m == 'std')
    && await q(`((JSON.parse(localStorage.getItem('bd95seclog')||'{}').sys)||[]).slice(${log0}).map(e=>e.m).join('|')`).then(t => /set Oracle's fingerprinting protection to Strict\|.*to Off\|.*to Standard/.test(t)),
    await q(`((JSON.parse(localStorage.getItem('bd95seclog')||'{}').sys)||[]).slice(${log0}).map(e=>e.m)`));
  await q('SW._ok=1;SW.close()');
  // ---- the site menu
  await q("browser('https://maps.example.co.uk/place')"); await p.waitForTimeout(700);
  const OW = "wins.filter(w=>w.app=='browser'&&w.el.isConnected).pop()";
  const menu = () => q(`(()=>{const W=${OW};W.body.querySelectorAll('.oblkm').forEach(x=>x.remove());const b=W.body.querySelector('.oblk');if(!b||b.hidden)return null;b.click();return [...W.body.querySelectorAll('.oblkm>div')].map(d=>d.textContent)})()`);
  const choose = t => q(`(()=>{const W=${OW};const r=[...W.body.querySelectorAll('.oblkm>div')].find(d=>d.textContent==${JSON.stringify(t)});if(!r)return 0;r.click();return 1})()`);
  let m = await menu();
  ok('M1. the site menu: "Fingerprinting protection: On" and "Turn fingerprinting protection off for this site"', m && m.includes('Fingerprinting protection: On') && m.includes('Turn fingerprinting protection off for this site'), m);
  n0 = await q('__out.length'); const tid = await q(`${OW}&&(()=>{const W=${OW};return 1})()`);
  const clicked = await choose('Turn fingerprinting protection off for this site'); await p.waitForTimeout(200);
  const after = await q(`__out.slice(${n0}).map(m=>({op:m.op,cfg:m.cfg}))`);
  ok('M2. its switch: the site (example.co.uk) set to Off, kept and sent (op fp), and the tab loaded again (op reload)', tid && clicked && JSON.stringify(await q('S.ofp')) == '{"m":"std","off":["example.co.uk"]}'
    && after.some(x => x.op == 'fp' && x.cfg.off.includes('example.co.uk')) && after.some(x => x.op == 'reload') && after.findIndex(x => x.op == 'fp') < after.findIndex(x => x.op == 'reload'), [await q('S.ofp'), after]);
  m = await menu();
  ok('M3. the menu again: "Fingerprinting protection: Off for this site" and "Turn fingerprinting protection on for this site"', m && m.includes('Fingerprinting protection: Off for this site') && m.includes('Turn fingerprinting protection on for this site'), m);
  // (another site of the same Oracle window: still On; Strict says so; Off in Settings: no switch)
  await q("oraFpSave({m:'strict',off:oraFpSet().off})"); await q(`(()=>{const W=${OW};W.body.querySelector('.ad').value='https://other.example.org/';W.body.querySelector('.ad').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()`); await p.waitForTimeout(500);
  const mS = await menu(); await q("oraFpSave({m:'off',off:oraFpSet().off})"); const mO = await menu(); await q("oraFpSave({m:'std',off:oraFpSet().off})");
  ok('M4. on another site with Strict: "On (Strict)"; with Off in Settings: "Off in Settings" and no switch', mS && mS.includes('Fingerprinting protection: On (Strict)') && mO && mO.includes('Fingerprinting protection: Off in Settings') && !mO.some(t => /^Turn fingerprinting/.test(t)), [mS, mO]);
  // ---- listed in Settings, Remove
  await q("settings('web')"); await p.waitForTimeout(400);
  const listed = await q(`[...${SETW}.querySelectorAll('.ofpl [data-ofprm]')].map(b=>b.dataset.ofprm)`);
  ok('L1. Settings lists the site set to Off from the menu (example.co.uk), with Remove', JSON.stringify(listed) == '["example.co.uk"]' && await q(`${SETW}.querySelector('.ofpl button').textContent`) == 'Remove', listed);
  n0 = await q('__out.length'); await p.click('.ofpbox .ofpl button'); await p.waitForTimeout(200); sent = await fpSent(n0);
  ok('L2. Remove: the site back to the setting for every site (S.ofp.off empty), sent; the list says None', JSON.stringify(await q('S.ofp')) == '{"m":"std","off":[]}' && sent.some(c => !c.off.length) && /None/.test(await q(`${SETW}.querySelector('.ofpl').textContent`)), [await q('S.ofp'), sent]);
  await q('SW._ok=1;SW.close()');
  await q(`(()=>{const W=${OW};W.body.querySelector('.ad').value='https://maps.example.co.uk/x';W.body.querySelector('.ad').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()`); await p.waitForTimeout(500);
  m = await menu(); ok('L3. ...and the site menu on example.co.uk says On again', m && m.includes('Fingerprinting protection: On'), m);
  // ---- a Tor window
  await q("browser('https://news.example.com/',{tor:true})"); await p.waitForTimeout(700);
  const isTor = await q(`(()=>{const W=${OW};return /Tor/.test(W.el.textContent+W.title)||!!W.body.querySelector('.otor,.tor59')})()`);
  m = await menu();
  ok('T1. a Tor window: no switch; "Fingerprinting protection: Tor windows always look the same"', m && m.includes('Fingerprinting protection: Tor windows always look the same') && !m.some(t => /^Turn fingerprinting/.test(t)), [isTor, m]);
  await q("wins.slice().forEach(w=>w.close())");
  // ---- per account: two accounts, each its own setting
  const acc = await q(`(async()=>{ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'},{n:'bob',h:await pwMake('b1'),r:'user'});saveUser();
    USER=ACCTS[0];await userLogin(ACCTS[0],'a1');oraFpSave({m:'strict',off:['example.com']});const a=JSON.stringify(oraFpSet());
    userLogout();await userLogin(ACCTS[1],'b1');const bb=JSON.stringify(oraFpSet());oraFpSiteOff('https://bob.example.net/',true);const b2=JSON.stringify(oraFpSet());
    userLogout();await userLogin(ACCTS[0],'a1');const a2=JSON.stringify(oraFpSet());userLogout();await userLogin(ACCTS[1],'b1');const b3=JSON.stringify(oraFpSet());
    return {a,bb,b2,a2,b3,ka:JSON.parse(localStorage.getItem('bd95set:'+ACCTS[0].id)).ofp,kb:JSON.parse(localStorage.getItem('bd95set:'+ACCTS[1].id)).ofp}})()`);
  ok('A1. per account: Ann\'s Strict and her site never Bob\'s (Bob signs in to Standard and no sites)', acc.a == '{"m":"strict","off":["example.com"]}' && acc.bb == '{"m":"std","off":[]}' && acc.b2 == '{"m":"std","off":["example.net"]}', acc);
  ok('A2. ...each kept with its own account (bd95set:ACCOUNT) and back at its sign-in', acc.a2 == acc.a && acc.b3 == acc.b2 && acc.ka.m == 'strict' && JSON.stringify(acc.kb.off) == '["example.net"]', acc);
  // ---- Search in Settings
  const found = await q("(()=>{settings('web');const L=ssAll(SW.SEC);const r=ssMatch(L,'Fingerprinting');const s=ssMatch(L,'strict');return {r:r.slice(0,3).map(e=>e.p+' › '+e.t),s:s.slice(0,5).map(e=>e.p+' › '+e.t)}})()");
  ok('F1. Search in Settings finds "Fingerprinting" (Settings › Oracle) first, and its choice Strict', found.r[0] == 'Settings › Oracle › Fingerprinting' && found.s.includes('Settings › Oracle › Fingerprinting › Strict'), found);
  const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop/settings-index.json'), 'utf8'));
  ok('F2. ...also before the page is opened: desktop/settings-index.json has it (setsearch59_t.js --write)', JSON.stringify(idx.web || []).includes('"Fingerprinting"') && JSON.stringify(idx.web || []).includes('"Standard (the default)","Fingerprinting"'), (idx.web || []).slice(-12));
  ok('E1. no page errors', !errs.length, errs);
  await b.close(); srv.close();
  const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error('FAIL', e); try { srv.close() } catch (x) {} process.exit(1) });
