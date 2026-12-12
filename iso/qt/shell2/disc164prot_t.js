// 1.6.4 (docs/plan-1.6.4.md Part 18, items 5 and 6): a protected DVD (CSS) in the Media Player's Disc view (desktop/disc64.js) in
// Chromium, with a stand-in rudolfd (as rudolfd-discs.inc answers). No media is needed: the reader's own "info" is written
// here. Checks: the plain message with the Library's package named, nothing to play and no link asked, "Get it" telling what
// DVD playback fetches and from where, that it is built here and confined, that the law differs, and fetching nothing until an
// administrator allows it (item 6); Close leaving the Disc view as it was, the same disc looked at again, a disc whose account
// cannot be read and a drive rudolfd refuses said in words (never a blank window or a silent failure), an ordinary DVD
// untouched; then Install: the administrator's prompt (stubbed here: core25.js's own is checked elsewhere), its name and
// password sent with POST discs/playback, the job followed, the disc looked at again and played; a disc DVD playback cannot
// unlock; Remove; a failed build; a Rudolf OS without the builder; and no page errors.
//   node disc164prot_t.js [CHROME]        (port 8783; build the page first: python3 desktop/build19.py iso/www/index.html)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), PORT = 8783;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
let DRIVES = [], INFO = null, ASKED = [];    // INFO: what discs/info answers (a status and a body)
// DVD playback's stand-in: PB what GET discs/playback answers (null: 404, no builder), JOB GET job's, FAIL the next job fails
const pb = (inst, built) => ({ok: true, package: {offered: true, installed: inst, version: '1.4.3-1', update: '', libdvdcss: inst ? '1.4.3' : ''}, built: built ? {ok: true, installed: true, version: '1.4.3', package: '1.4.3-1', built: 1765497600, sha256: '7'.repeat(64), last: ''} : {ok: true, installed: false, version: '', package: '', built: 0, sha256: '', last: ''}, from: 'download.videolan.org', job: false});
let PB = pb(false, false), JOB = {ok: true, name: '', running: false, status: -1, log: ''}, FAIL = false, POSTS = [], AFTER = null;
const drive = (kind, label) => ({dev: 'sr0', model: 'hp DVD-RAM GH60L', usb: false, media: 'disc', kind, label: label || '', fs: 'iso9660', path: '/media/sr0', bytes: 4400000, audio: 0, datatracks: 0, boot: false});
let BODY = '';
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); let bd = '';
  q.on('data', c => bd += c); q.on('end', () => { BODY = bd;
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(f)) } }
    const J = (st, j) => { s.writeHead(st, {'content-type': 'application/json'}); s.end(JSON.stringify(j)) };
    if (u == '/api/events/wait') return setTimeout(() => J(200, {ok: true, events: ''}), 20000);
    if (u == '/api/discs') return J(200, {ok: true, drives: DRIVES, ports: [], controllers: [], why: DRIVES.length ? '' : 'No DVD or CD drive is connected.'});
    if (u == '/api/discs/info') { ASKED.push('info'); return J(INFO[0], INFO[1]) }
    if (u == '/api/discs/link') { ASKED.push('link'); return J(400, {ok: false, error: 'no'}) }
    if (u == '/api/discs/playback' && q.method == 'GET') return PB ? J(200, PB) : J(404, {ok: false, error: 'this Rudolf OS cannot build DVD playback (no rudolf-dvdcss or no package manager)'});
    if (u == '/api/discs/playback') { const op = new URLSearchParams(q.url.split('?')[1] || '').get('op'); POSTS.push({op, body: BODY}); if (!PB) return J(404, {ok: false, error: 'no'});
      JOB = {ok: true, name: 'dvdcss', running: true, status: -1, log: op == 'install' ? 'Refreshed.\nfetching libdvdcss 1.4.3 from download.videolan.org\n' : 'removing rudolf-dvdcss\n'};
      setTimeout(() => { const f = FAIL; FAIL = false; JOB = {ok: true, name: 'dvdcss', running: false, status: f ? 1 : 0, log: JOB.log + (f ? 'refused: the download is not the pinned SHA-256\nDVD playback was not built.\n' : op == 'install' ? 'built\nDVD playback is ready.\n' : 'removed\n')};
        if (!f) { PB = op == 'install' ? pb(true, true) : pb(false, false); if (AFTER) INFO = AFTER } }, 1500);
      return J(200, {ok: true, message: 'started'}) }
    if (u == '/api/job') return J(200, JOB);
    if (u.startsWith('/api/')) return J(200, {ok: true});
    s.writeHead(404); s.end();
  }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const p = await (await b.newContext({viewport: {width: 1280, height: 860}})).newPage(); const errs = [], tt = [];
  p.on('pageerror', e => errs.push(String(e.stack || e.message).slice(0, 300))); p.on('console', m => { if (/TrustedHTML|Trusted Type/i.test(m.text())) tt.push(m.text()) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof media == 'function' && typeof discView == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});USER=USER||ACCTS[0]||{n:'Ann',r:'user'};return 1})()");
  const until = async (f, ms) => { for (let i = 0; i < ms / 100; i++) { if (await f()) return true; await wait(100) } return false };
  const MP = "[...document.querySelectorAll('.win')].find(w=>w.querySelector('.t')&&/^Media Player/.test(w.querySelector('.t').textContent))";
  const inMP = sel => `(${MP})?.querySelector(${JSON.stringify(sel)})`;
  const text = sel => q(`(()=>{const e=${inMP(sel)};return e?e.innerText:''})()`);
  const view = async () => { await q(`(()=>{wins.slice().forEach(w=>{try{w.close()}catch(e){}});media();return 1})()`); await wait(400);
    await q(`(()=>{const e=${inMP('.odisc')};if(!e)return 0;e.click();return 1})()`); await wait(400);
    await until(async () => !(await text('.mp-dlist')).includes('Reading the disc') && !(await text('.mp-dlist')).includes('Looking at the drives'), 15000);
    return text('.mp-dlist') };

  // ---- a protected DVD
  DRIVES = [drive('dvd-video', 'MOVIE')];
  INFO = [200, {ok: true, kind: 'dvd-video', protected: true, main: 1, titles: [{n: 1, seconds: 6, chapters: 1, audio: [{n: 1, lang: 'en', channels: 1, format: 'ac3'}], subs: []}]}]; ASKED = [];
  let t = await view();
  ok('1. a protected DVD: the plain message, with the Library\'s package named', t.includes('This DVD is protected (CSS). Rudolf OS can get what it needs to play it: the Library’s “DVD playback (libdvdcss)” package.'), t);
  ok('2. ...nothing to play (its titles are not offered), no link asked and nothing in the playlist: never played as noise',
    !(await q(`!!${inMP('.mp-dmain')}`)) && !ASKED.includes('link') && !(await q(`!!${inMP('.mp-it')}`)), [t, ASKED]);
  ok('3. ...and the drive and its disc are still named: never a blank window', t.includes('hp DVD-RAM GH60L (sr0)'), t);
  const gb = await q(`(()=>{const e=${inMP('.mp-dget')};return e?{t:e.textContent,title:e.title}:null})()`);
  ok('4. "Get it" is offered beside the message', gb && gb.t == 'Get it', gb);
  await q(`(()=>{${inMP('.mp-dget')}.click();return 1})()`); await wait(300);
  const dlg = await q("(()=>{const o=document.querySelector('.dprot164');if(!o)return null;return{t:o.querySelector('h3').textContent,b:[...o.querySelectorAll('p')].map(p=>p.textContent),c:[...o.querySelectorAll('button')].map(b=>b.textContent),role:o.getAttribute('role')}})()");
  await until(() => q("(()=>{const o=document.querySelector('.dprot164 .dpt-s');return o&&!/Asking/.test(o.textContent)})()"), 5000);
  const dl2 = await q("(()=>{const o=document.querySelector('.dprot164');return o?o.innerText:''})()");
  ok('5. ...it tells what DVD playback is: the Library\'s offer, libdvdcss\'s source from VideoLAN (download.videolan.org) checked against its SHA-256, built here confined, only the reader loads it, the law differs',
    dlg && dlg.role == 'dialog' && /libdvdcss/.test(dlg.t) && dlg.b.some(x => /“DVD playback \(libdvdcss\)”/.test(x)) && /The Library offers it \(version 1\.4\.3-1\)/.test(dl2) && /from VideoLAN \(download\.videolan\.org\)/.test(dl2)
    && /SHA-256/.test(dl2) && /confined/.test(dl2) && /Only the disc reader loads it/.test(dl2) && /differs from country to country/.test(dl2), dl2);
  const bts = await q("[...document.querySelectorAll('.dprot164 button')].filter(b=>!b.hidden).map(b=>b.textContent).join()");
  ok('6. ...nothing is fetched until an administrator allows it: Install and Close only, no request but the reading ones', bts == 'Install,Close' && /Nothing is downloaded until an administrator allows it/.test(dl2)
    && !POSTS.length && ASKED.filter(x => x == 'info').length == 1 && !ASKED.includes('link'), [bts, POSTS, ASKED]);
  await q("(()=>{const o=document.querySelector('.dprot164');o.querySelector('.dpt-c').click();return 1})()"); await wait(200);
  ok('7. ...Close closes it and the Disc view is as it was, never a blank window', !(await q("!!document.querySelector('.dprot164')"))
    && (await text('.mp-dlist')).includes('This DVD is protected (CSS)') && (await text('.mp-dlist')).includes('(sr0)'), await text('.mp-dlist'));
  // ---- the same disc, looked at again: the same message, nothing left half-open
  t = await view();
  ok('8. ...looked at again: the same message, "Get it" there, no error', t.includes('This DVD is protected (CSS)') && (await q(`!!${inMP('.mp-dget')}`)), t);
  // ---- the disc's account cannot be read: said in words, with rudolfd's reason
  INFO = [409, {ok: false, error: 'the disc could not be read (was it taken out?)'}];
  t = await view();
  ok('9. a disc that cannot be read: the reason in words, never a blank window', t.includes('The disc could not be read: the disc could not be read (was it taken out?)') && t.includes('(sr0)'), t);
  // ---- a drive rudolfd refuses
  INFO = [409, {ok: false, error: 'not a DVD or CD drive'}];
  t = await view();
  ok('10. ...and a drive rudolfd refuses: its reason, no crash', t.includes('not a DVD or CD drive') && t.includes('(sr0)'), t);
  // ---- an ordinary DVD is untouched: its titles are offered as before
  INFO = [200, {ok: true, kind: 'dvd-video', protected: false, main: 1, titles: [{n: 1, seconds: 6, chapters: 3, audio: [{n: 1, lang: 'en', channels: 1, format: 'ac3'}], subs: []}]}];
  t = await view();
  ok('11. an unprotected DVD: its titles offered as before (the protected path is the only change)', t.includes('Play “MOVIE”') && t.includes('Title 1 — 0:06') && !(await q(`!!${inMP('.mp-dget')}`)), t);
  // ---- item 6: Install (the administrator's prompt stubbed: the page's own elevate is core25.js's, checked elsewhere)
  DRIVES = [drive('dvd-video', 'MOVIE')]; const PROT = [200, {ok: true, kind: 'dvd-video', protected: true, dvdcss: false, main: 1, titles: [{n: 1, seconds: 6, chapters: 1, audio: [{n: 1, lang: 'en', channels: 1, format: 'ac3'}], subs: []}]}];
  INFO = PROT; AFTER = [200, {ok: true, kind: 'dvd-video', protected: false, dvdcss: true, main: 1, titles: [{n: 1, seconds: 6, chapters: 1, audio: [{n: 1, lang: 'en', channels: 1, format: 'ac3'}], subs: []}]}];
  await q("(()=>{window.__EL=[];window.__ELV=false;window.elevate=async(r,o)=>{__EL.push([r,o]);return __ELV};return 1})()");
  const dlgOpen = async () => { await q(`(()=>{${inMP('.mp-dget')}.click();return 1})()`); await until(() => q("(()=>{const o=document.querySelector('.dprot164 .dpt-s');return o&&!/Asking/.test(o.textContent)})()"), 5000) };
  const dtext = () => q("(()=>{const o=document.querySelector('.dprot164');return o?o.innerText:''})()");
  const click = c => q(`(()=>{const b=document.querySelector('.dprot164 ${c}');if(!b||b.hidden)return 0;b.click();return 1})()`);
  t = await view(); await dlgOpen(); await click('.dpt-i'); await wait(400);
  let el = await q('__EL');
  ok('13. Install asks for an administrator (their name and password, for rudolfd), saying it downloads from VideoLAN; Cancel: nothing sent', el.length == 1 && el[0][1] && el[0][1].cred === true && /VideoLAN/.test(el[0][0]) && !POSTS.length, [el, POSTS]);
  await q("(()=>{window.__ELV={n:'Ann',p:'pw-one'};return 1})()"); await click('.dpt-i');
  await until(async () => /DVD playback is ready/.test(await dtext()), 8000); let dt = await dtext();
  ok('14. ...allowed: POST discs/playback?op=install with the administrator\'s name and password, the job\'s lines shown, then "ready"',
    POSTS.length == 1 && POSTS[0].op == 'install' && POSTS[0].body == JSON.stringify({n: 'Ann', p: 'pw-one'}) && /fetching libdvdcss 1\.4\.3 from download\.videolan\.org/.test(dt) && /DVD playback is ready/.test(dt), [POSTS, dt]);
  ok('15. ...the dialog now says it is ready (libdvdcss 1.4.3, built here) and offers Remove', /DVD playback is ready: libdvdcss 1\.4\.3, built on this computer/.test(dt) && (await q("[...document.querySelectorAll('.dprot164 button')].filter(b=>!b.hidden).map(b=>b.textContent).join()")) == 'Remove,Close', dt);
  await click('.dpt-c'); await until(async () => /Play “MOVIE”/.test(await text('.mp-dlist')), 8000); t = await text('.mp-dlist');
  ok('16. ...Close: the disc is looked at again, and now plays (its titles offered, no protected message)', !(await q("!!document.querySelector('.dprot164')")) && t.includes('Play “MOVIE”') && !t.includes('is protected'), t);
  INFO = [200, {ok: true, kind: 'dvd-video', protected: true, dvdcss: true, main: 1, titles: PROT[1].titles}]; t = await view();
  const gb2 = await q(`(()=>{const e=${inMP('.mp-dget')};return e?e.textContent:''})()`);
  ok('17. a disc DVD playback cannot unlock: said so (no key found), never played as noise, "DVD playback…" beside it', t.includes('DVD playback could not unlock it (no key for it was found)') && gb2 == 'DVD playback…' && !(await q(`!!${inMP('.mp-dmain')}`)), [t, gb2]);
  await dlgOpen(); dt = await dtext(); await click('.dpt-r'); await until(async () => !/Removing/.test(await dtext()) && POSTS.length == 2 && !(await q("document.querySelector('.dprot164 .dpt-r').disabled")), 8000);
  await until(async () => /Install/.test(await q("[...document.querySelectorAll('.dprot164 button')].filter(b=>!b.hidden).map(b=>b.textContent).join()")), 5000);
  ok('18. ...its dialog says it could not unlock this one; Remove (the administrator again): POST op=remove, then Install offered again', /could not unlock it/.test(dt) && POSTS[1] && POSTS[1].op == 'remove' && POSTS[1].body.includes('"n":"Ann"') && (await q('__EL.length')) == 3
    && (await q("[...document.querySelectorAll('.dprot164 button')].filter(b=>!b.hidden).map(b=>b.textContent).join()")) == 'Install,Close', [dt, POSTS]);
  FAIL = true; await click('.dpt-i'); await until(async () => /could not be installed/.test(await dtext()), 8000); dt = await dtext();
  ok('19. a build that fails: "could not be installed", with the job\'s reason shown, and Install still offered', /DVD playback could not be installed: see the messages below/.test(dt) && /not the pinned SHA-256/.test(dt) && /Install/.test(dt), dt);
  await click('.dpt-c'); PB = null; INFO = PROT; t = await view(); await dlgOpen(); dt = await dtext();
  ok('20. a Rudolf OS that cannot build it (404): said in words, nothing offered to install', /DVD playback cannot be installed here: this Rudolf OS cannot build DVD playback/.test(dt) && (await q("[...document.querySelectorAll('.dprot164 button')].filter(b=>!b.hidden).map(b=>b.textContent).join()")) == 'Close', dt);
  await click('.dpt-c');
  ok('21. no page errors, no Trusted Types refusals', !errs.length && !tt.length, errs.concat(tt));
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
