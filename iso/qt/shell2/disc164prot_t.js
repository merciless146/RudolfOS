// 1.6.4 (docs/plan-1.6.4.md Part 18, item 5): a protected DVD (CSS) in the Media Player's Disc view (desktop/disc64.js) in
// Chromium, with a stand-in rudolfd (as rudolfd-discs.inc answers). No media is needed: the reader's own "info" is written
// here. Checks: the plain message with the Library's package named, nothing to play and no link asked, "Get it" naming that
// package only (it is not in the Library yet: nothing is fetched or installed), Close leaving the Disc view as it was, the
// same disc looked at again, a disc whose account cannot be read and a drive rudolfd refuses said in words (never a blank
// window or a silent failure), an ordinary DVD untouched, and no page errors.
//   node disc164prot_t.js [CHROME]        (port 8783; build the page first: python3 desktop/build19.py iso/www/index.html)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), PORT = 8783;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
let DRIVES = [], INFO = null, ASKED = [];    // INFO: what discs/info answers (a status and a body)
const drive = (kind, label) => ({dev: 'sr0', model: 'hp DVD-RAM GH60L', usb: false, media: 'disc', kind, label: label || '', fs: 'iso9660', path: '/media/sr0', bytes: 4400000, audio: 0, datatracks: 0, boot: false});
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  q.on('data', () => 0); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(f)) } }
    const J = (st, j) => { s.writeHead(st, {'content-type': 'application/json'}); s.end(JSON.stringify(j)) };
    if (u == '/api/events/wait') return setTimeout(() => J(200, {ok: true, events: ''}), 20000);
    if (u == '/api/discs') return J(200, {ok: true, drives: DRIVES, ports: [], controllers: [], why: DRIVES.length ? '' : 'No DVD or CD drive is connected.'});
    if (u == '/api/discs/info') { ASKED.push('info'); return J(INFO[0], INFO[1]) }
    if (u == '/api/discs/link') { ASKED.push('link'); return J(400, {ok: false, error: 'no'}) }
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
  ok('5. ...it only names the Library\'s package: DVD playback (libdvdcss), and says it is not in the Library yet', dlg && dlg.role == 'dialog' && /libdvdcss/.test(dlg.t)
    && dlg.b.some(x => /“DVD playback \(libdvdcss\)”/.test(x)) && dlg.b.some(x => /not in the Library yet/.test(x)) && dlg.c.join() == 'Close', dlg);
  ok('6. ...it offers nothing to install or fetch, and rudolfd was asked for the disc\'s account once (item 6 is not built yet)',
    !(await q("!!document.querySelector('.dprot164 input,.dprot164 select')")) && ASKED.filter(x => x == 'info').length == 1 && !ASKED.includes('link'), ASKED);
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
  ok('12. no page errors, no Trusted Types refusals', !errs.length && !tt.length, errs.concat(tt));
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
