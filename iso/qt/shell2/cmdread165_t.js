// 1.6.5 (docs/plan-1.6.5.md Part 7, item 2, what only reads): the Command Prompt's WIFI LIST, FIREWALL STATUS, ACCOUNT LIST and UPDATE CHECK
// (desktop/cmdset165.js): what they print, in Settings' own words; only the requests Settings' own pages send, never one that changes anything; no prompt;
// a refusal, no adapter, a guest, an account Settings is turned off for; names from outside that would forge a line; scripts (each line after the last has
// answered), pipes and files; what is not built goes to Settings. The native desktop: iso/qt/native/cmdset165_t.js.
// node cmdread165_t.js [CHROME] [PICTURES]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../www'), PORT = 8863, OUT = process.argv[3];
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 1100) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
// the stand-in: this computer
const M = {wl: 1, tools: true, scan: null, empty: 0, fw: {on: true, blocked: 12, remote: true}, up: null, log: '', status: 0, running: 0, refuse: '', slow: 0};
const NETS = 'bssid / frequency / signal level / flags / ssid\n02:00:00:00:00:01\t2412\t-80\t[WPA2-PSK-CCMP][ESS]\tHome\n02:00:00:00:00:02\t5180\t-50\t[WPA2-PSK-CCMP][ESS]\tHome\n02:00:00:00:00:03\t2437\t-60\t[ESS]\tCafe\n'
  + '02:00:00:00:00:04\t5955\t-72\t[WPA2-PSK+SAE-CCMP][ESS]\tUpstairs\n02:00:00:00:00:05\t2462\t-52\t[WPA2-EAP-CCMP][ESS]\tOffice\n02:00:00:00:00:06\t2462\t-90\t[WPA2-PSK-CCMP][ESS]\tBad\\nFirewall: Off\\xe2\\x80\\xaetxt\n'
  + '02:00:00:00:00:07\t2462\t-88\t[WPA2-PSK-CCMP][ESS]\t2024\n02:00:00:00:00:08\t2462\t-70\t[WPA2-PSK-CCMP][ESS]\t\\xe5\\xae\\xb6\n02:00:00:00:00:09\t2462\t-71\t[WEP][ESS]\tOld\n02:00:00:00:00:0a\t2462\t-66\t[WPA2-PSK-CCMP][ESS]\t<b>x</b>';
const BASE = {ok: true, persistent: true, booted: 'a', slots: {}, state: {}, current: {version: '1.6.5', serial: '2027010100'}, url: 'https://example/stable', auto: true, checked: 1};
const reqs = [];
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.resume(); q.on('end', async () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  if (u.startsWith('/api/')) { const a = u.slice(5), J = (o, c) => { s.writeHead(c || 200, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) }; if (a != 'events/wait') reqs.push(q.method + ' ' + q.url.slice(5));
    if (M.slow && /^(firewall|wifi\/scan)$/.test(a)) await wait(M.slow);
    if (M.refuse && a == M.refuse) return J({ok: false, error: 'the radio is off\nFirewall: Off'}, 400);
    if (a == 'events/wait') return setTimeout(() => s.end('{"ok":true,"events":[]}'), 20000);
    if (a == 'net') return J({ok: true, wifiTools: M.tools, interfaces: M.wl ? [{name: 'wlan0', wireless: true, state: 'up'}] : [{name: 'eth0', wireless: false, state: 'up'}]});
    if (a == 'wifi/status') return J({ok: true, raw: 'wpa_state=COMPLETED\nssid=Home\nip_address=192.0.2.7\nsaved=0\tHome\tany\t[CURRENT]\nsaved=1\tUpstairs\tany\t\n'});
    if (a == 'wifi/scan') { if (M.empty > 0) { M.empty--; return J({ok: true, raw: 'bssid\n'}) } return J({ok: true, raw: NETS}) }
    if (a == 'firewall') return J(Object.assign({ok: true}, M.fw));
    if (a == 'sys/status') return M.up ? J(M.up) : J({ok: false, error: 'none'}, 404);
    if (a == 'sys/check') { M.running = 2; return J({ok: true}) }
    if (a == 'job') { const r = M.running > 0; if (r) M.running--; return J({ok: true, running: r, name: 'sys', status: M.status, log: 'Asking the server\n' + (r ? '' : M.log)}) }
    return J(a == 'tt/places' ? {ok: true, refused: [], more: 0, approved: [], max: 16} : {ok: true}) }
  const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() } s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage({viewport: {width: 1366, height: 768}}), errs = [];
  p.on('pageerror', e => { if (/\bcx|cmdSet|\bwf[A-Z]|sysu/.test(e.stack || '')) errs.push(e.message + (e.stack || '').split('\n')[1]) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof termHelp == 'function' && typeof prompt == 'function', null, {timeout: 60000});
  await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); ACCTS = [{n: 'Ann', r: 'admin', h: 'x', id: 'uAnn'}, {n: 'Bo Jones', r: 'user', h: 'x', id: 'uBo'}, {n: 'Zed\n  Eve  Admin', r: 'user', h: 'x', id: 'uZ'}]; USER = ACCTS[0];
    window.__asked = []; const e0 = elevate; elevate = (...a) => { __asked.push(a[0]); return e0(...a) }; window.__P = prompt() });
  await p.waitForSelector('.term input'); await wait(600);
  const out = () => p.evaluate(() => document.querySelector('.term .o').textContent.split('\n').slice(1).join('\n').trimEnd());
  const run = async (c, o) => { reqs.length = 0; await p.evaluate(() => { document.querySelector('.term .o').textContent = ''; wins.find(w => w.el.querySelector('.term')).focus() }); await p.focus('.term input'); await p.fill('.term input', c); await p.press('.term input', 'Enter'); await wait(60); if (o) return;
    await p.waitForFunction(() => !document.querySelector('.term input').disabled, null, {timeout: 20000}); await wait(150); return out() };
  const sent = () => reqs.filter(x => /wifi|firewall|sys\/|GET net|\bjob/.test(x)), clean = () => p.evaluate(() => [__asked.length, document.querySelectorAll('.rmodal').length].join() == '0,0');
  const shut = () => p.evaluate(() => { if (SW && wins.includes(SW)) { SW._ok = 1; SW.close() } });
  await wait(6500);   // (the page's own first looks are over)

  let o = await run('WIFI LIST'), L = o.split('\n'), rows = L.slice(1);
  ok('1. WIFI LIST: the one in use first, then the known ones, then by strength; one row a name, its strongest radio', L[0] == 'Looking for networks…' && rows.map(x => x.trim().split(/ {2,}/)[1]).join('|') == 'Home|Upstairs|Office|Cafe|<b>x</b>|家|Old|2024|Bad\ufffdFirewall: Off\ufffdtxt' && /^ {2}■■■■ {2}Home .* WPA2 +5 GHz +Connected$/.test(rows[0]), o);
  ok('2. ...how each is protected, its band, and what this computer knows', /Upstairs +WPA2\/WPA3 +6 GHz +Known network$/m.test(o) && /■■■□ {2}Cafe +No password +2\.4 GHz$/m.test(o) && /Office +Enterprise/.test(o) && /Old +WEP/.test(o), o);
  ok("3. a network's name cannot make a line of its own nor turn the text round", rows.length == 9 && !/^Firewall: Off/m.test(o) && !/\u202e/.test(o), rows);
  const col = await p.evaluate(() => { const t = document.querySelector('.term .o').firstChild, x = [], f = document.querySelector('.term .o'), w = document.createTreeWalker(f, 4); let n; while (n = w.nextNode()) { const i = n.nodeValue.indexOf(' GHz'); if (i > 0) { const r = document.createRange(); const k = n.nodeValue.search(/(2\.4|5|6) GHz/); r.setStart(n, k); r.setEnd(n, k + 1); x.push(Math.round(r.getBoundingClientRect().left)) } } return x });
  ok('4. the columns stand under each other, with a Chinese name among them', col.length == 9 && Math.max(...col) - Math.min(...col) <= 8, col); if (OUT) await p.screenshot({path: path.join(OUT, 'wifi.png')});
  const wifiSent = [...new Set(sent())]; ok('5. asked of rudolfd: the adapters, the state and a scan, nothing else; no question, no dialog', wifiSent.sort().join() == 'GET net,GET wifi/status,POST wifi/scan' && await clean(), wifiSent);
  // Settings' own page, for the same: what the command sent is among what it sends, and it shows the same networks
  reqs.length = 0; await p.evaluate(() => settings('net')); await p.waitForFunction(() => SW && SW.body.querySelectorAll('.wfl .wfnm').length > 3, null, {timeout: 15000}); const page = await p.evaluate(() => [...SW.body.querySelectorAll('.wfl .wfrow')].map(r => [r.querySelector('.wfnm').textContent, r.querySelector('.msg').textContent]));
  ok("6. Settings' own list, by the same functions: the same networks in the same order, its words as they were", wifiSent.every(x => reqs.includes(x)) && page.map(x => x[0].replace(/[\n\u202e]/g, '\ufffd')).join('|') == rows.map(x => x.trim().split(/ {2,}/)[1]).join('|') && page[0][1] == '🔒 WPA2 · 5 GHz' && page[1][1] == '🔒 WPA2/WPA3 · 6 GHz · Saved' && page[2][1] == '🔒 Enterprise · 2.4 GHz' && page[3][1] == 'Open · 2.4 GHz' && page.some(x => x[1] == '⚠️ WEP · 2.4 GHz'), page); await shut();
  M.empty = 1; o = await run('wifi list'); ok('7. nothing found at first: looked once more, as Settings does', /Home/.test(o) && reqs.filter(x => /scan/.test(x)).length == 2, o);
  M.empty = 2; o = await run('wifi list'); ok('8. ...and nothing then either: said so', /No networks found\./.test(o), o); M.empty = 0;
  M.refuse = 'wifi/scan'; o = await run('wifi list'); ok("9. refused: rudolfd's words, in one line", o.split('\n').length == 2 && /the radio is off\ufffdFirewall: Off/.test(o), o); M.refuse = '';
  M.wl = 0; o = await run('WIFI LIST'); ok('10. no adapter: said so, no scan', o == 'No Wi-Fi adapter was found.' && !sent().some(x => /scan/.test(x)), [o, sent()]); M.wl = 1;
  M.tools = false; o = await run('WIFI LIST'); ok('11. no Wi-Fi tools: said so', o == 'This system has no Wi-Fi tools.', o); M.tools = true;

  o = await run('FIREWALL STATUS'); ok('12. FIREWALL STATUS: on, what it blocked, remote access; one read', o == 'Firewall: On\nIncoming connections blocked since start-up: 12\nRemote access is allowed from the local network.' && sent().join() == 'GET firewall' && await clean(), [o, sent()]);
  M.fw = {on: false, blocked: 0, remote: false}; o = await run('firewall status'); ok('13. off: and what that means', o == 'Firewall: Off\nOther computers can reach programs that listen for connections.', o); M.fw = {on: true, blocked: 0, remote: false};
  M.refuse = 'firewall'; o = await run('firewall status'); ok('14. no answer is not "off"', o == 'The firewall did not answer.', o); M.refuse = '';

  o = await run('ACCOUNT LIST'); ok('15. ACCOUNT LIST: each account, administrator or not, and this one; nothing asked of rudolfd', o.split('\n').length == 3 && /^ {2}Ann +Admin +\(you\)$/m.test(o) && /^ {2}Bo Jones +User$/m.test(o) && !/^ +Eve/m.test(o) && !sent().length && await clean(), [o, sent()]);
  ok("16. no password's hash, key or id in it", !/uAnn|uBo|\bx\b/.test(o), o);
  await p.evaluate(() => { USER = {n: 'Guest', r: 'guest', id: 'guest', h: ''} }); o = await run('ACCOUNT LIST'); ok("17. a guest sees no account's name, as in Settings", /^This is a guest session/.test(o) && !/Ann|Bo/.test(o), o);
  await p.evaluate(() => { USER = Object.assign({}, ACCTS[1], {pc: {block: ['settings'], mins: 0}}) }); let all = []; for (const c of ['WIFI LIST', 'FIREWALL STATUS', 'ACCOUNT LIST', 'UPDATE CHECK', 'wifi list | cat']) { const t = await run(c); all.push([t, sent()]) }
  ok('18. an account an administrator turned Settings off for: refused, nothing sent', all.every(x => /^Settings is turned off for this account by an administrator\.$/.test(x[0]) && !x[1].length), all);
  await p.evaluate(() => { USER = ACCTS[1] }); o = await run('FIREWALL STATUS'); ok('19. a standard account reads what Settings shows it', /^Firewall: On/.test(o), o); await p.evaluate(() => { USER = ACCTS[0] });

  M.up = null; o = await run('UPDATE CHECK'); ok('20. UPDATE CHECK with no updates in this system: said so, no check', o == 'This Rudolf OS has no automatic updates.' && !sent().some(x => /sys\/check/.test(x)), o);
  M.up = Object.assign({}, BASE); M.log = 'Nothing newer.\n'; o = await run('UPDATE CHECK'); let s = [...new Set(sent())].filter(x => x != 'GET net').sort();   // (the taskbar's own look at the network)
  ok('21. none: the check\'s own lines, then where it stands', o == 'Looking for updates…\n  Asking the server\n  Nothing newer.\nRudolf OS is up to date.' && s.join() == 'GET job,GET sys/status,POST sys/check' && await clean(), [o, s]);
  M.up = Object.assign({}, BASE, {available: {version: '1.6.6', notes: 'Fixes <i>a</i>\nReady: nothing', urgent: true, whole: 9e8, wholeLayers: 'a,b'}}); o = await run('UPDATE CHECK'); if (OUT) await p.screenshot({path: path.join(OUT, 'update.png')});
  ok("22. one: its version, notes and size in Settings' words, each part a line; nothing downloaded", /\nUpdate available: Rudolf OS 1\.6\.6 · Fixes <i>a<\/i> Ready: nothing · urgent security fix$/m.test(o) && /\nThis update packs .* about 900 MB/.test(o) && !sent().some(x => /download|restart|power/.test(x)), [o, sent()]);
  await p.evaluate(() => settings('upd')); await p.waitForFunction(() => SW && SW.body.querySelector('.sysucard'), null, {timeout: 10000}); const card = await p.evaluate(() => { const c = SW.body.querySelector('.sysucard'); return [c.className, c.firstChild.textContent, c.querySelectorAll('b').length, c.children.length] });
  ok("23. Settings' card as it was", card[0] == 'sysucard warn' && /^Update available: Rudolf OS 1\.6\.6 · Fixes <i>a<\/i>/.test(card[1]) && card[2] == 2 && card[3] == 2, card); await shut();
  M.up = Object.assign({}, BASE, {state: {next: 'b'}, slots: {b: {version: '1.6.6', complete: true}}}); o = await run('UPDATE CHECK'); ok('24. one waiting for a restart: said so', /\nReady: Rudolf OS 1\.6\.6 starts when the computer restarts\.$/.test(o), o);
  M.up = Object.assign({}, BASE); M.status = 1; M.log = 'Could not reach the update server.\n'; o = await run('UPDATE CHECK'); ok('25. a check that failed says so, and not "up to date"', /Could not reach the update server\.\nThe check for updates did not finish\.$/.test(o), o); M.status = 0;
  M.refuse = 'sys/check'; o = await run('UPDATE CHECK'); ok('26. a check refused (another job runs): rudolfd\'s words, and the prompt is back', /the radio is off/.test(o), o); M.refuse = '';

  // what is not there
  const pages = {WIFI: 'net', FIREWALL: 'sec', ACCOUNT: 'usr', UPDATE: 'upd'}, bad = [];
  for (const [c, k] of Object.entries(pages)) for (const t of [c, c + ' NOPE', c + ' LIST X', c + ' page', c + ' constructor']) { const r = await run(t), m = /\nThe rest is in Settings\. Type: (SETTINGS .+)$/.exec(r); if (!/^Usage: [A-Z]+ [A-Z]+/.test(r) || !m || sent().length) { bad.push([t, r, sent()]); continue }
    if (t == c) { await run(m[1]); await wait(500); const g = await p.evaluate(() => SW && wins.includes(SW) && SW.sec); if (g != k) bad.push([m[1], g]); await shut() } }
  ok('27. anything else of them: what there is, and the page of Settings, which that line opens', !bad.length, bad);
  const item4 = []; for (const c of ['ACCOUNT ADD Eve', 'ACCOUNT DELETE Ann', 'FIREWALL OFF', 'UPDATE INSTALL', 'WIFI OFF', 'WIFI JOIN Home']) { const r = await run(c); if (!/^Usage:/.test(r) || sent().length || !await clean()) item4.push([c, r, sent()]) }
  ok('28. nothing that changes anything answers yet', !item4.length, item4);

  // while it works; scripts; pipes
  M.slow = 900; await run('FIREWALL STATUS', 1); const mid = await p.evaluate(() => document.querySelector('.term input').disabled); await wait(1300); const end = await p.evaluate(() => [document.querySelector('.term input').disabled, document.activeElement === document.querySelector('.term input')]);
  ok('29. the prompt waits for the answer, then is ready to type in', mid && !end[0] && end[1], [mid, end]);
  await p.evaluate(() => { const d = node(__P.cwd); d['IN.BAT'] = 'FIREWALL STATUS\r\nECHO inner'; d['GO.BAT'] = 'ECHO one\r\nFIREWALL STATUS\r\nIN\r\nECHO two\r\nWIFI NOPE\r\nECHO three'; d['OLD.BAT'] = 'ECHO a\nECHO b\nVER'; fsSave() }); o = await run('GO');
  ok('30. a script: each line after the one before has answered, a script in it too; no question', o.replace(/\r/g, '').replace(/\n>/g, '|>').split('|').map(x => x.split('\n')[0]).join() == '>ECHO one,>FIREWALL STATUS,>IN,>FIREWALL STATUS,>ECHO inner,>ECHO two,>WIFI NOPE,>ECHO three' && /^three$/m.test(o.split('\n').pop()) && (o.match(/Firewall: On/g) || []).length == 2 && o.indexOf('Firewall: On') < o.indexOf('>IN') && await clean(), o); M.slow = 0;
  const sync = await p.evaluate(() => { const o = document.querySelector('.term .o'); o.textContent = ''; __P.exec('OLD'); return o.textContent }); ok('31. a script without them runs as before, all of it at once', /^>ECHO a\na\n>ECHO b\nb\n>VER\n\nRudolf OS \[Version /.test(sync), sync);
  o = await run('wifi list | grep GHz | wc'); ok('32. in a pipe: the networks alone, without "Looking for"', /^9 /.test(o), o); o = await run('account list > WHO.TXT'); const who = await p.evaluate(() => node([...__P.cwd, 'WHO.TXT'])); ok('33. saved to a file', !o && /^ {2}Ann +Admin/.test(who) && who.split('\n').length == 4, [o, who]);
  await p.evaluate(() => { const d = node(__P.cwd); d['WIFI.BAT'] = 'ECHO my own'; fsSave() }); o = await run('WIFI LIST'); ok("34. an account's own WIFI.BAT runs as before", /my own/.test(o) && !sent().length, o); await p.evaluate(() => { const d = node(__P.cwd); delete d['WIFI.BAT']; fsSave() });
  ok('35. HELP, HELP ALL and HELP of each', /WIFI LIST[^]*UPDATE CHECK/.test(await run('HELP')) && /WIFI LIST[^]*FIREWALL STATUS[^]*ACCOUNT LIST[^]*UPDATE CHECK/.test(await run('HELP ALL')) && /connects to nothing/.test(await run('HELP WIFI')) && /FIREWALL STATUS/.test(await run('HELP FIREWALL')) && /ACCOUNT LIST/.test(await run('HELP ACCOUNT')) && /installs nothing/.test(await run('HELP UPDATE')));
  const lang = []; for (const l of ['es', 'pt', 'fr', 'de', 'ru', 'zh', 'ja', 'ko']) { await p.evaluate(x => { S.lang = x }, l); for (const c of ['WIFI LIST', 'FIREWALL STATUS', 'ACCOUNT LIST', 'UPDATE']) { const r = await run(c); if (/Looking|Known|Connected|No password|Firewall: O|Incoming|Ann +Admin |\(you\)|Usage|The rest/.test(r.replace(/Firewall: Off/g, ''))) lang.push([l, c, r]) }
    const r = await run('ACCOUNT'), m = /(SETTINGS .+)$/.exec(r); await run(m[1]); await wait(400); if (await p.evaluate(() => SW && wins.includes(SW) && SW.sec) != 'usr') lang.push([l, m[1]]); await shut() } await p.evaluate(() => { S.lang = 'en' });
  ok('36. in the eight other languages, and the line they name opens the page', !lang.length, lang);
  ok('37. no page errors from it', !errs.length, errs);
  // the browser edition: no rudolfd
  const q = await b.newPage({viewport: {width: 1280, height: 760}}); await q.route('http://127.0.0.1:' + PORT + '/', r => r.fulfill({contentType: 'text/html', body: fs.readFileSync(path.join(WWW, 'index.html'), 'utf8')})); await q.goto(`http://127.0.0.1:${PORT}/`); await q.waitForFunction(() => typeof termHelp == 'function' && typeof prompt == 'function', null, {timeout: 60000});
  const br = await q.evaluate(async () => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); ACCTS = [{n: 'Ann', r: 'admin', h: 'x', id: 'uAnn'}]; USER = ACCTS[0]; const P = prompt(), o = P.term.querySelector('.o'), R = []; for (const c of ['WIFI LIST', 'FIREWALL STATUS', 'UPDATE CHECK', 'ACCOUNT LIST']) { o.textContent = ''; P.exec(c); await P.__wait; R.push(o.textContent.trim()) } return R });
  ok('38. in a web browser: says what it needs; the accounts it has', br.slice(0, 3).every(x => /^This needs Rudolf OS started from its disc/.test(x)) && /^Ann +Admin/.test(br[3]), br);
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); await b.close(); srv.close(); srv.closeAllConnections(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
