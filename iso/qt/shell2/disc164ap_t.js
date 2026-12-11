// 1.6.4 (docs/plan-1.6.4.md Part 18, item 3): a disc going in is recognized and AutoPlay offers the fitting app
// (desktop/discau164.js) in Chromium, with a stand-in rudolfd. The disc events are devplug's own, sent through the page's
// real path (devices26.js's devEvents, as rudolfd's "dev {...}" lines arrive). Checks: each kind told and the right app
// offered (DVD-Video, an audio CD, a disc of pictures, of music, of videos, another data disc), a blank disc, an empty
// drive and a disc read neither way offering nothing, "Always do this" kept per account in Settings › Devices › AutoPlay
// (the page's own settings, and the row's select), the chosen app opening by itself next time, "Do nothing" and "Ask me",
// the settings' search entry, and no page errors.
//   node disc164ap_t.js [CHROME]        (port 8782; build the page first: python3 desktop/build19.py iso/www/index.html)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), PORT = 8782;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
let DRIVES = [], DIRS = new Set(['/media/sr0']), FILES = {};
const drive = (kind, label) => ({dev: 'sr0', model: 'hp DVD-RAM GH60L', usb: false, media: kind == 'none' ? '' : 'disc', kind, label: label || '',
  fs: kind == 'data' || kind == 'dvd-video' ? 'iso9660' : '', path: kind == 'data' || kind == 'dvd-video' ? '/media/sr0' : '', bytes: 4400000, audio: 0, datatracks: 0, boot: false});
const items = d => [...new Set([...Object.keys(FILES), ...DIRS])].filter(k => path.posix.dirname(k) == d && k != d).map(k => ({name: path.posix.basename(k), dir: DIRS.has(k), size: DIRS.has(k) ? 0 : 1, mtime: 1}));
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'), u = decodeURIComponent(u0), Q = new URLSearchParams(qs || '');
  q.on('data', () => 0); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    const J = (st, j) => { s.writeHead(st, {'content-type': 'application/json'}); s.end(JSON.stringify(j)) };
    const a = u.replace(/^\/api\//, '');
    if (a == 'events/wait') return setTimeout(() => J(200, {ok: true, events: ''}), 20000);
    if (a == 'info') return J(200, {ok: true, live: false, media: 'disk', boot: 'uefi'});
    if (a == 'discs') return J(200, {ok: true, drives: DRIVES, ports: [], controllers: [], why: ''});
    if (a == 'discs/info') return J(409, {ok: false, error: 'no disc'});
    if (a == 'disks') return J(200, {ok: true, disks: []});
    if (a == 'fs/list') { const d = Q.get('path'); if (!DIRS.has(d)) return J(404, {ok: false, error: 'no such folder'}); return J(200, {ok: true, items: items(d)}) }
    if (a == 'devices') return J(200, {ok: true, drives: [], usb: [], inputs: []});
    if (a == 'devices/unsupported') return J(200, {ok: true, devices: []});
    return J(200, {ok: true});
  }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const p = await (await b.newContext({viewport: {width: 1280, height: 860}})).newPage(); const errs = [], tt = [];
  p.on('pageerror', e => errs.push(String(e.stack || e.message).slice(0, 300))); p.on('console', m => { if (/TrustedHTML|Trusted Type/i.test(m.text())) tt.push(m.text()) });
  await p.goto(`http://127.0.0.1:${PORT}/`);
  await p.waitForFunction(() => typeof discAuto == 'function' && typeof devEvents == 'function' && typeof settings == 'function' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>{try{w.close()}catch(e){}});if(!ACCTS.length)ACCTS.push({n:'Ann',r:'admin',h:'x',id:'a1'});USER=USER||ACCTS[0];USER.r='admin';if(!HOME){HOME={DOWNLOADS:{}};fs['C:'].USERS[uname()]=HOME}S.autoplay=undefined;persistS();devEvents('');return 1})()");
  const until = async (f, ms) => { for (let i = 0; i < ms / 100; i++) { if (await f()) return true; await wait(100) } return false };
  // a disc going in, as devplug says it (through devEvents, as rudolfd's "dev {...}" lines arrive)
  const put = async (kind, label) => { DRIVES = [drive(kind, label)]; await q(`devEvents('dev '+JSON.stringify({a:'disc',t:'disc',dev:'sr0',model:'hp DVD-RAM GH60L',usb:false,media:'disc',kind:${JSON.stringify(kind)},label:${JSON.stringify(label || '')},path:${JSON.stringify(kind == 'data' || kind == 'dvd-video' ? '/media/sr0' : '')}}));1`); await wait(700) };
  const box = () => q("(()=>{const o=document.querySelector('.dap164');if(!o)return null;return{w:o.querySelector('.dap-w').textContent,acts:[...o.querySelectorAll('.dap-a')].map(b=>b.textContent),always:!!o.querySelector('.dap-c'),nothing:(o.querySelector('.dap-n')||{}).textContent}})()");
  const pick = async (lab, always) => q(`(()=>{const o=document.querySelector('.dap164');if(!o)return 0;${always ? "o.querySelector('.dap-c').checked=true;" : ''}const b=[...o.querySelectorAll('.dap-a')].find(x=>x.textContent.startsWith(${JSON.stringify(lab)}));if(!b)return 0;b.click();return 1})()`);
  const close = () => q("(()=>{const o=document.querySelector('.dap164');if(!o)return 0;o.querySelector('.dap-n').click();return 1})()");
  const setting = () => q("JSON.stringify(S.autoplay||{})").then(JSON.parse);
  const wins = () => q("wins.map(w=>({app:w.app||'',t:(w.el.querySelector('.t')||{}).textContent||''}))");
  const mpText = () => q("(()=>{const W=wins.find(w=>w.body&&w.body.querySelector('.mp-dlist'));return W?W.body.querySelector('.mp-dlist').innerText:''})()");
  const feTab = () => q("(()=>{const W=wins.find(w=>w.app=='explorer');return W?[...W.body.querySelectorAll('.xtab span')].map(s=>s.textContent):[]})()");

  // ---- a DVD-Video
  await put('dvd-video', 'HOMEMOVIE');
  let d = await box();
  ok('1. a DVD-Video put in: its kind told, and the apps that fit it (Play the DVD first, then File Explorer)', d && d.w == '“HOMEMOVIE” is a DVD-Video disc. What would you like to do?' && d.acts[0] == 'Play the DVD' && d.acts[1] == 'Open the DVD-Video in File Explorer' && d.always && /Do nothing/.test(d.nothing), d);
  ok('2. ...and nothing is opened until a choice is made', !(await mpText()) && !(await feTab()).length, await wins());
  await close();
  ok('3. "Do nothing" closes it, opens nothing and keeps no choice', !(await box()) && JSON.stringify(await setting()) == '{}' && !(await mpText()), [await setting(), await wins()]);
  // ---- "Always do this": Play
  await put('dvd-video', 'HOMEMOVIE'); await pick('Play the DVD', true);
  const kept = (await setting())['dvd-video'] == 'play', opened = await until(async () => (await mpText()).includes('(sr0)'), 8000);
  ok('4. "Always do this" + Play: the choice is kept for DVD-Video, and the Media Player opens on the disc', kept && opened, [await setting(), await mpText()]);
  await q("(()=>{wins.slice().forEach(w=>{try{w.close()}catch(e){}});S.autoplay=undefined;persistS();return 1})()");
  await put('dvd-video', 'HOMEMOVIE'); await pick('Play the DVD', true); await until(async () => (await mpText()).includes('HOMEMOVIE'), 8000);
  await q("(()=>{wins.slice().forEach(w=>{try{w.close()}catch(e){}});return 1})()"); await wait(300);
  DRIVES = [drive('dvd-video', 'HOMEMOVIE')]; await q("devEvents('dev '+JSON.stringify({a:'disc',t:'disc',dev:'sr0',kind:'dvd-video',label:'HOMEMOVIE',path:'/media/sr0'}));1"); await wait(900);
  const noBox = !(await box()), opened2 = await until(async () => (await mpText()).includes('(sr0)'), 8000);
  ok('5. the next DVD-Video: no prompt, the Media Player opens by itself', noBox && opened2, [await box(), await mpText()]);
  // ---- an audio CD
  DRIVES = [drive('audio', '')]; await q("devEvents('dev '+JSON.stringify({a:'disc',t:'disc',dev:'sr0',kind:'audio',label:'',path:''}));1"); await wait(700);
  d = await box();
  ok('6. an audio CD: "This is an audio CD.", Play the CD and File Explorer', d && d.w == 'This is an audio CD. What would you like to do?' && d.acts[0] == 'Play the CD' && d.acts[1] == 'Open the audio CD in File Explorer', d);
  await q("(()=>{wins.slice().forEach(w=>{try{w.close()}catch(e){}});return 1})()"); await pick('Play the CD');
  const keptA = (await setting()).audio === undefined, playedA = await until(async () => (await mpText()).includes('(sr0)'), 8000);
  ok('7. ...Play without the box: the CD is played (the Media Player\'s Disc view), and nothing is kept for audio', keptA && playedA, [await setting(), await mpText()]);
  // ---- a disc of pictures, of music, of videos, another data disc (what is on it decides)
  FILES = {'/media/sr0/IMG_0001.JPG': 'x', '/media/sr0/IMG_0002.jpg': 'x', '/media/sr0/notes.txt': 'x'}; DIRS = new Set(['/media/sr0']);
  await put('data', 'HOLIDAY'); d = await box();
  ok('8. a data disc of pictures: told, and offered in File Explorer', d && d.w == '“HOLIDAY” is a disc of pictures. What would you like to do?' && d.acts.length == 1 && d.acts[0] == 'Open the pictures in File Explorer', d);
  await pick('Open the pictures'); await wait(500);
  ok('9. ...it opens in File Explorer on the disc, read-only', (await feTab())[0] == 'HOLIDAY — pictures (sr0)', await feTab());
  FILES = {'/media/sr0/Album/Track 1.mp3': 'x', '/media/sr0/Album/Track 2.ogg': 'x'}; DIRS = new Set(['/media/sr0', '/media/sr0/Album']);
  await q("(()=>{wins.slice().forEach(w=>{try{w.close()}catch(e){}});return 1})()"); await wait(300);
  await q("devEvents('dev '+JSON.stringify({a:'disc',t:'disc',dev:'sr0',kind:'data',label:'MIXTAPE',path:'/media/sr0'}));1"); await wait(900); d = await box();
  ok('10. a data disc of music in a folder (looked at one folder deep): a disc of music, File Explorer offered', d && d.w == '“MIXTAPE” is a disc of music. What would you like to do?' && d.acts[0] == 'Open the music in File Explorer', d);
  await close();
  FILES = {'/media/sr0/film.mkv': 'x', '/media/sr0/clip.mp4': 'x'}; DIRS = new Set(['/media/sr0']);
  await put('data', 'FILMS'); d = await box();
  ok('11. a data disc of videos: a disc of videos, File Explorer offered', d && d.w == '“FILMS” is a disc of videos. What would you like to do?' && d.acts[0] == 'Open the videos in File Explorer', d);
  await close();
  FILES = {'/media/sr0/README.TXT': 'x'}; await put('data', 'PAPERS'); d = await box();
  ok('12. another data disc: a data disc, and File Explorer only', d && d.w == '“PAPERS” is a data disc. What would you like to do?' && d.acts.length == 1 && d.acts[0] == 'Open the disc in File Explorer', d);
  await close();
  // ---- what is offered nothing
  for (const [kind, lab] of [['blank', 'a blank disc'], ['none', 'an empty drive'], ['unknown', 'a disc Rudolf OS can read neither way']]) {
    await put(kind, ''); ok('13. ' + lab + ': said nothing, no prompt', !(await box()), await box());
  }
  // ---- devplug says a disc more than once while it settles: one prompt
  await q("(()=>{wins.slice().forEach(w=>{try{w.close()}catch(e){}});return 1})()");
  FILES = {'/media/sr0/A.JPG': 'x', '/media/sr0/B.JPG': 'x'}; DIRS = new Set(['/media/sr0']);
  await put('data', 'ONCE');
  await q("devEvents('dev '+JSON.stringify({a:'disc',t:'disc',dev:'sr0',kind:'data',label:'ONCE',path:'/media/sr0'}));1"); await wait(400);
  const n14 = await q("document.querySelectorAll('.dap164').length");
  ok('14. the same disc told again straight away (devplug settling): one prompt only', n14 == 1, [n14, await box()]);
  await close();
  // ---- Settings › Devices › AutoPlay
  await q("(()=>{wins.slice().forEach(w=>{try{w.close()}catch(e){}});return 1})()");
  await q("S.autoplay={'dvd-video':'play'};persistS();settings();1"); await wait(900);
  await q("(()=>{SW.show('devs',1);return 1})()"); await until(async () => !!(await q("document.querySelector('.sc .dap164s')")), 15000);
  const rows = await q(`(()=>{const t=document.querySelector('.sc .dap164s');if(!t)return null;
    return{sec:[...document.querySelectorAll('.sc h4')].map(h=>h.textContent).filter(x=>/AutoPlay/.test(x)),
    rows:[...t.querySelectorAll('tr')].map(r=>({l:(r.querySelector('label')||{}).textContent,v:(r.querySelector('select')||{}).value,o:r.querySelector('select')?[...r.querySelector('select').options].map(o=>o.textContent):[]}))}})()`);
  ok('15. Settings › Devices has AutoPlay, one row per kind of disc, each with Ask me, the app and Do nothing', rows && rows.sec.length == 1 && rows.rows.length == 6
    && rows.rows.map(r => r.l).join('|') == 'A DVD-Video disc|An audio CD|A disc of pictures|A disc of music|A disc of videos|A data disc'
    && rows.rows.every(r => r.o[0] == 'Ask me' && r.o.includes('Do nothing')), rows);
  ok('16. ...and the account\'s own choice is what each row shows (DVD-Video: Play the DVD)', rows && rows.rows[0].v == 'play', rows && rows.rows[0]);
  await q("(()=>{const s=document.querySelector(\".sc select[data-dak='audio']\");s.value='nothing';s.dispatchEvent(new Event('change'));return 1})()"); await wait(300);
  ok('17. ...changing a row keeps it with the account (no Apply): an audio CD is then offered nothing', (await setting()).audio == 'nothing', await setting());
  await q("(()=>{wins.slice().forEach(w=>{try{w.close()}catch(e){}});return 1})()");
  DRIVES = [drive('audio', '')]; await q("devEvents('dev '+JSON.stringify({a:'disc',t:'disc',dev:'sr0',kind:'audio',label:'',path:''}));1"); await wait(800);
  ok('18. ...an audio CD put in: no prompt and nothing opened', !(await box()) && !(await mpText()), [await box(), await wins()]);
  await q("S.autoplay={};persistS();1"); await q("(()=>{wins.slice().forEach(w=>{try{w.close()}catch(e){}});return 1})()");
  await q("devEvents('dev '+JSON.stringify({a:'disc',t:'disc',dev:'sr0',kind:'audio',label:'',path:''}));1"); await wait(800);
  ok('19. ...and back to Ask me (its default): the prompt is back', !!(await box()), await box());
  await close();
  // ---- the settings' search entry
  await q("(()=>{wins.slice().forEach(w=>{try{w.close()}catch(e){}});settings();return 1})()"); await wait(900);
  await p.fill('.ssbar .ssq', 'autoplay'); await wait(300);
  const res = await q("[...document.querySelectorAll('.ssbar .ssr')].map(r=>[r.querySelector('.sst').textContent,r.querySelector('.ssp').textContent])");
  ok('20. Settings\' search finds AutoPlay (and its rows) under Devices', res.some(x => x[1] == 'Settings › Devices') && res.some(x => /AutoPlay/.test(x[0])), res.slice(0, 8));
  await p.fill('.ssbar .ssq', 'always'); await wait(300);
  const res2 = await q("[...document.querySelectorAll('.ssbar .ssr')].map(r=>[r.querySelector('.sst').textContent,r.querySelector('.ssp').textContent])");
  ok('21. ...and "disc" finds the kinds of disc it offers', (await p.fill('.ssbar .ssq', 'disc'), await wait(300), (await q("[...document.querySelectorAll('.ssbar .ssr')].map(r=>r.querySelector('.sst').textContent)")).some(t => /disc of pictures/.test(t))), res2.slice(0, 5));
  ok('22. no page errors, no Trusted Types refusals', !errs.length && !tt.length, errs.concat(tt));
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
