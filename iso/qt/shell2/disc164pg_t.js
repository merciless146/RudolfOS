// 1.6.4 (docs/plan-1.6.4.md Part 18, items 4 and 7): the Media Player's Disc view (desktop/disc64.js) in Chromium, playing what the
// real confined reader makes. The discs are made here from nothing (iso/qt/host/discmedia164.sh: FFmpeg's test patterns and tones
// authored with dvdauthor, a protected copy, a CD-DA image with CD-Text); rudolf-discread is built from the tree and run in its test
// mode (a file stands in for the drive). A stand-in rudolfd answers as rudolfd-discs.inc does: GET discs (the drives, set per case),
// GET discs/info (the reader's own "info"), POST discs/link (a link kept, its request written down), and /dsc/ID: the reader's
// stream written straight into the connection, with rudolfd's headers (no length, Connection: close; any range but bytes=0- 416).
// Checks: the drives and what is in them told (none, blank, data, no drive with rudolfd's why), a DVD's titles, chapters and sound
// tracks named, its main title played (real WebM: the picture moves and is the test pattern, the sound decoded), the chapter,
// sound and subtitles bar (each a new link from that point; step 3: the chosen subtitles drawn into the picture by the reader), ⏭ by chapters, Stop ends the reader, a protected DVD told and never played, an audio
// CD's tracks by their CD-Text names played one after another, a disc taken out told, mediaDisc(dev), no page errors;
// (step 4) a disc with menus offers "Disc menu": the reader's play-menu stream, its buttons moved and chosen by the bar, the
// keyboard and a click on the picture (each a discs/key for the playing link, which the stand-in appends to the reader's keys).
//   node disc164pg_t.js [CHROME]        (port 8776; needs gcc, the libdvdread and FFmpeg headers, ffmpeg, dvdauthor, genisoimage)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), cp = require('child_process'), os = require('os');
const ROOT = path.join(__dirname, '../../..'), WWW = path.join(ROOT, 'iso/www'), PORT = 8776;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'disc164pg-')), M = path.join(T, 'm'), RDR = path.join(T, 'discread');
try { cp.execSync(`sh ${ROOT}/iso/qt/host/discmedia164.sh ${M}`, {stdio: 'pipe'}) } catch (e) { console.log('FAIL the discs could not be made: ' + e.stderr); process.exit(1) }
try { cp.execSync(`gcc -O2 -o ${RDR} ${ROOT}/iso/sys/rudolf-discread.c $(pkg-config --cflags --libs dvdnav dvdread libavformat libavcodec libavutil libswresample libavfilter)`, {stdio: 'pipe'}) }
catch (e) { console.log('FAIL the reader could not be built: ' + e.stderr); process.exit(1) }
const CDENV = {RUDOLF_DISCREAD_TOC: fs.readFileSync(path.join(M, 'cd.toc'), 'utf8').trim(), RUDOLF_DISCREAD_CDTEXT: fs.readFileSync(path.join(M, 'cd.cdtext'), 'utf8').trim()};
// what is in the drive: an image and its kind, as devplug tells it
let DRIVES = [], WHY = '', GONE = false, SLOW = false;   // SLOW: a slow drive (the stream's first 256 KB, then nothing until the page lets it go)
const IMG = {dvd: 'dvd.iso', css: 'css.iso', audio: 'cd.bin', menu: 'menu.iso'};
const drive = (kind, img, label) => ({dev: 'sr0', model: 'hp DVD-RAM GH60L', usb: false, media: kind == 'none' ? '' : 'disc', kind, label: label || '', img});
const reader = (args, img, out, keys) => { const fd = fs.openSync(GONE ? '/dev/null' : path.join(M, IMG[img]), 'r'), kf = keys ? fs.openSync(keys, 'r') : 'ignore';
  const env = Object.assign({}, process.env, {RUDOLF_DISCREAD_TEST: '1'}, img == 'audio' ? CDENV : {});
  const p = cp.spawn(RDR, args, {stdio: [kf, out || 'pipe', 'pipe', fd], env}); fs.closeSync(fd); if (keys) fs.closeSync(kf); return p };
const LINKS = {}, asked = [], RUNS = []; let nlink = 0;
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'), u = decodeURIComponent(u0), Q = new URLSearchParams(qs || '');
  let body = ''; q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(f)) } }
    const J = (st, j) => { s.writeHead(st, {'content-type': 'application/json'}); s.end(JSON.stringify(j)) };
    if (u == '/api/events/wait') return setTimeout(() => J(200, {ok: true, events: ''}), 20000);
    if (u == '/api/discs') { asked.push('discs'); return J(200, {ok: true, drives: DRIVES.map(d => { const x = Object.assign({}, d); delete x.img; return x }), ports: [], controllers: [], why: DRIVES.length ? '' : WHY}) }
    if (u == '/api/discs/info') { const d = DRIVES.find(x => x.dev == Q.get('dev')); asked.push('info ' + Q.get('dev'));
      if (!d || !d.img) return J(409, {ok: false, error: 'no disc'});
      const p = reader(['info'], d.img); let o = ''; p.stdout.on('data', x => o += x);
      return p.on('close', () => { let j; try { j = JSON.parse(o) } catch (e) { return J(409, {ok: false, error: 'the disc could not be read'}) } J(j.ok ? 200 : 409, j.ok ? j : {ok: false, error: j.why}) }) }
    if (u == '/api/discs/link' && q.method == 'POST') { const d = DRIVES.find(x => x.dev == Q.get('dev')); if (!d) return J(400, {ok: false, error: 'bad disc drive'});
      const id = (++nlink).toString(16).padStart(32, '0'), tr = Q.get('track');
      if (Q.get('menu')) { if (Q.get('menu') != '1') return J(400, {ok: false, error: 'menu=1 alone'}); LINKS[id] = {img: d.img, args: ['play-menu'], type: 'video/webm', keys: path.join(T, id + '.k')}; asked.push('link menu=1'); return J(200, {ok: true, url: '/dsc/' + id, type: 'video/webm'}) }
      LINKS[id] = tr ? {img: d.img, args: ['play-cd', tr], type: 'audio/wav'} : {img: d.img, args: ['play-dvd', Q.get('title'), Q.get('chapter'), Q.get('audio'), Q.get('subs') || '0'], type: 'video/webm'};
      asked.push('link ' + (tr ? 'track=' + tr : `title=${Q.get('title')} chapter=${Q.get('chapter')} audio=${Q.get('audio')}` + (+Q.get('subs') ? ' subs=' + Q.get('subs') : ''))); return J(200, {ok: true, url: '/dsc/' + id, type: LINKS[id].type}) }
    if (u.startsWith('/dsc/')) { const L = LINKS[u.slice(5)], sock = q.socket; if (!L) { s.writeHead(404); return s.end() }
      if (q.headers.range && !/^bytes=0-/.test(q.headers.range)) { sock.end('HTTP/1.1 416 Range Not Satisfiable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n'); return }
      sock.write(`HTTP/1.1 200 OK\r\nContent-Type: ${L.type}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n`);
      if (L.keys) fs.writeFileSync(L.keys, '');   // (as rudolfd: the key file made empty when the stream starts, the reader's standard input)
      const run = {args: L.args.join(' '), done: false}; RUNS.push(run); const p = reader(L.args, L.img, undefined, L.keys);
      if (SLOW) { let n = 0; p.stdout.on('data', x => { if (n < 262144) { sock.write(x.subarray(0, 262144 - n)); n += x.length } if (n >= 262144) p.stdout.pause() }) } else p.stdout.pipe(sock);
      p.on('exit', () => { run.done = true }); p.on('close', () => sock.end()); sock.on('close', () => { try { p.kill(); p.stdout.destroy() } catch (e) {} }); sock.on('error', () => {}); return }
    if (u == '/api/discs/key' && q.method == 'POST') { const L = LINKS[Q.get('link') || ''], k = Q.get('key') || '';
      if (!/^(up|down|left|right|enter|menu|title|back|next|prev|click|hover)$/.test(k)) return J(400, {ok: false, error: 'bad key'});
      if (!L || !L.keys || !fs.existsSync(L.keys)) return J(409, {ok: false, error: 'that disc is not playing from its menu'});
      const xy = /^(click|hover)$/.test(k) ? ' ' + (Q.get('x') | 0) + ' ' + (Q.get('y') | 0) : ''; asked.push('key ' + k + xy); fs.appendFileSync(L.keys, k + xy + '\n'); return J(200, {ok: true}) }
    if (u.startsWith('/api/')) return J(200, {ok: true});
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined, args: ['--autoplay-policy=no-user-gesture-required']});
  const p = await (await b.newContext({viewport: {width: 1280, height: 860}})).newPage(); const errs = [], tt = [];
  p.on('pageerror', e => errs.push(String(e.stack || e.message).slice(0, 300))); p.on('console', m => { if (/TrustedHTML|Trusted Type/i.test(m.text())) tt.push(m.text()) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof media == 'function' && typeof discView == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});USER=USER||ACCTS[0]||{n:'Ann',r:'user'};return 1})()");
  const until = async (f, ms) => { for (let i = 0; i < ms / 100; i++) { if (await f()) return true; await wait(100) } return false };
  const MP = "[...document.querySelectorAll('.win')].find(w=>w.querySelector('.t')&&/^Media Player/.test(w.querySelector('.t').textContent))";
  const inMP = sel => `(${MP})?.querySelector(${JSON.stringify(sel)})`;
  const click = sel => q(`(()=>{const e=${inMP(sel)};if(!e)return 0;e.click();return 1})()`);
  const text = sel => q(`(()=>{const e=${inMP(sel)};return e?e.innerText:''})()`);
  const openMP = async () => { await q(`(()=>{wins.slice().forEach(w=>{try{w.close()}catch(e){}});media();return 1})()`); await wait(300) };
  const view = async () => { await click('.odisc'); await until(async () => !(await text('.mp-dlist')).includes('Looking at the drives') && !(await text('.mp-dlist')).includes('Reading the disc'), 15000); return text('.mp-dlist') };
  const rowClick = t => q(`(()=>{const r=[...(${MP}).querySelectorAll('.mp-drow')].find(r=>r.querySelector('b').textContent.startsWith(${JSON.stringify(t)}));if(!r)return 0;r.click();return 1})()`);
  const vstate = () => q(`(()=>{const v=${inMP('video,audio')};if(!v)return null;let pix=null;if(v.tagName=='VIDEO'&&v.videoWidth){const c=document.createElement('canvas');c.width=64;c.height=36;const g=c.getContext('2d');g.drawImage(v,0,0,64,36);const d=g.getImageData(0,0,64,36).data;let n=0,s=new Set();for(let i=0;i<d.length;i+=4){if(d[i]+d[i+1]+d[i+2]>60)n++;s.add((d[i]>>5)+','+(d[i+1]>>5)+','+(d[i+2]>>5))}pix={lit:n,colours:s.size}}
    return {tag:v.tagName,t:v.currentTime,w:v.videoWidth||0,h:v.videoHeight||0,rs:v.readyState,err:v.error&&v.error.code,paused:v.paused,ended:v.ended,ab:v.webkitAudioDecodedByteCount||0,src:v.getAttribute('src')||'',pix}})()`);
  const playing = async ms => until(async () => { const v = await vstate(); return v && v.t > 1 }, ms);

  // ---- the button, and no drive
  await openMP();
  ok('1. the Media Player has a Disc button (the installed system)', await q(`!!${inMP('.mp-add .odisc')}`) && (await text('.mp-add')).includes('Disc'));
  DRIVES = []; WHY = 'No DVD or CD drive is connected: check the drive\'s cable and the firmware setup (Storage › Device Configuration).';
  let t = await view();
  ok('2. no drive: said, with rudolfd\'s why', t.includes('No DVD or CD drive was found.') && t.includes('Device Configuration'), t);
  DRIVES = [drive('none')]; t = await view(); ok('3. an empty drive: its model and "No disc in the drive."', t.includes('hp DVD-RAM GH60L (sr0)') && t.includes('No disc in the drive.'), t);
  DRIVES = [drive('blank')]; t = await view(); ok('4. a blank disc told', t.includes('The disc in it is blank.'), t);
  DRIVES = [drive('data', null, 'PHOTOS')]; t = await view(); ok('5. a data disc told (its files are File Explorer\'s), no reader started', t.includes('A data disc (“PHOTOS”)') && !asked.some(a => a.startsWith('info')), [t, asked]);

  // ---- a DVD-Video
  DRIVES = [drive('dvd-video', 'dvd', 'HOMEMOVIE')]; asked.length = 0; t = await view();
  ok('6. the DVD\'s titles: length, chapters, sound tracks by language and kind, subtitles; the main title marked',
    t.includes('Title 1 — 0:06') && t.includes('3 chapters · English, AC-3 mono · French, MPEG stereo · subtitles: German') && t.includes('Title 2 — 0:04') && t.includes('1 chapter · Spanish, AC-3 mono') && t.includes('▶ Play “HOMEMOVIE”')
    && await q(`[...(${MP}).querySelectorAll('.mp-drow')][0].querySelector('span').textContent=='★'`), t);
  await click('.mp-dmain');
  ok('7. Play: one link for the main title from chapter 1 with the first sound track', await until(async () => asked.includes('link title=1 chapter=1 audio=0'), 5000), asked);
  ok('8. the DVD plays: real WebM from the reader, the picture moves', await playing(15000), await vstate());
  let v = await vstate();
  ok('9. the picture is the disc\'s (720x480 or its 16:9 shape; the test pattern\'s many colours) and the sound is decoded', v.w >= 640 && v.h == 480 && v.pix && v.pix.colours >= 8 && v.ab > 0, v);
  ok('10. the playlist names it, a disc\'s item; the time is the title\'s; the seek bar is off (the stream is read from its start)',
    (await text('.mp-list')).includes('HOMEMOVIE — Title 1') && await q(`${inMP('.mp-it.on span')}.textContent=='💿'`) && /\/ 0:06$/.test(await text('.mp-time')) && await q(`${inMP('.mp-seek')}.disabled`), [await text('.mp-list'), await text('.mp-time')]);
  ok('11. the disc bar: chapters 1 to 3, the two sound tracks, the subtitles (Off, German; Off chosen)',
    await q(`[...${inMP('.mp-dch')}.options].map(o=>o.value).join()=='1,2,3'&&[...${inMP('.mp-dau')}.options].map(o=>o.textContent).join('|')=='English, AC-3 mono|French, MPEG stereo'&&[...${inMP('.mp-dsub')}.options].map(o=>o.textContent).join('|')=='Off|German'&&${inMP('.mp-dsub')}.value=='0'`), await text('.mp-discbar'));
  // (step 3) the German subtitles: the reader draws them; the ordinary one is a white box at 260,380 (200x60) of 720x480, 3.0-4.0 s
  const subBox = () => q(`(()=>{const v=${inMP('video')};if(!v||!v.videoWidth)return null;const c=document.createElement('canvas');c.width=720;c.height=480;const g=c.getContext('2d');g.drawImage(v,0,0,720,480);
    const d=g.getImageData(270,390,180,40).data;let m=255;for(let i=0;i<d.length;i+=4)m=Math.min(m,(d[i]+d[i+1]+d[i+2])/3);return {t:v.currentTime,min:Math.round(m)}})()`);
  asked.length = 0; await q(`(()=>{const s=${inMP('.mp-dsub')};s.value='1';s.dispatchEvent(new Event('change'));return 1})()`);
  let sb = null; const subOk = await until(async () => asked.includes('link title=1 chapter=1 audio=0 subs=1'), 5000) && await until(async () => { sb = await subBox(); return sb && sb.t >= 3.25 }, 20000);
  sb = await subBox();
  ok('11b. German subtitles chosen: a new link with subs=1, and the subtitle the reader drew is in the picture (3.0-4.0 s: white)', subOk && sb && sb.t < 4 && sb.min >= 200, [asked, sb]);
  asked.length = 0; await q(`(()=>{const s=${inMP('.mp-dsub')};s.value='0';s.dispatchEvent(new Event('change'));return 1})()`);
  ok('11c. subtitles Off again: a new link without them', await until(async () => asked.includes('link title=1 chapter=1 audio=0'), 5000) && await playing(15000), asked);
  asked.length = 0; await q(`(()=>{const s=${inMP('.mp-dau')};s.value='2';s.dispatchEvent(new Event('change'));return 1})()`);
  ok('12. the French track chosen: a new link, the same chapter, audio=2, and it plays', await until(async () => asked.includes('link title=1 chapter=1 audio=2'), 5000) && await playing(15000), [asked, await vstate()]);
  asked.length = 0; await q(`(()=>{const s=${inMP('.mp-dch')};s.value='3';s.dispatchEvent(new Event('change'));return 1})()`);
  ok('13. chapter 3 chosen: a new link from it (the sound track kept); the time no longer claims the title\'s length',
    await until(async () => asked.includes('link title=1 chapter=3 audio=2'), 5000) && await until(async () => { const v = await vstate(); return v && v.t > .3 }, 15000) && !/\//.test(await text('.mp-time')), [asked, await text('.mp-time')]);
  asked.length = 0; await click('.pv'); await until(async () => asked.length, 5000); await wait(300); await click('.pv');
  ok('14. ⏮ goes back a chapter at a time (3 → 2 → 1), each a new link', await until(async () => asked.join() == 'link title=1 chapter=2 audio=2,link title=1 chapter=1 audio=2', 6000), asked);
  asked.length = 0; await click('.nx');
  ok('15. ⏭ goes on a chapter (1 → 2) within the title', await until(async () => asked.includes('link title=1 chapter=2 audio=2'), 5000), asked);
  SLOW = true; asked.length = 0; await click('.pv'); await until(async () => { const v = await vstate(); return asked.length && v && v.rs >= 2 }, 15000); await wait(500);
  const before = RUNS.filter(r => !r.done).length; await click('.mstop');
  ok('16. Stop lets the stream go: the reader stops', before >= 1 && await until(async () => RUNS.every(r => r.done), 6000) && !(await q(`!!${inMP('video')}`)), [before, RUNS]);
  SLOW = false; asked.length = 0; await click('.pp');
  ok('17. ▶ after Stop asks for a new link (a stream is read once) and plays again', await until(async () => asked.some(a => a.startsWith('link title=1')), 5000) && await playing(15000), asked);
  await click('.mstop'); asked.length = 0; await view(); await rowClick('Title 2');
  ok('18. Title 2 from the list: its own link, played (its 4:3 picture)', await until(async () => asked.includes('link title=2 chapter=1 audio=0'), 5000) && await playing(15000), [asked, await vstate()]);
  ok('19. a title with one sound track: no sound list in the bar', !(await q(`!!${inMP('.mp-dau')}`)));
  await click('.mstop');
  // ---- a disc taken out while its link waits
  await click('.pp'); GONE = true; await until(async () => (await text('.mp-note')).includes('could not be read'), 15000);
  ok('20. the disc taken out: "the disc could not be read (was it taken out?)", never silent', (await text('.mp-note')).includes('the disc could not be read (was it taken out?)'), await text('.mp-note')); GONE = false;

  // ---- (step 4) a DVD's menus: menu.iso (a blue still menu; button 1 at 100,100 and button 2 at 100,260, 200x80 each in 720x480,
  // invisible until highlighted in yellow; title 1 red, title 2 green, each back to the menu)
  const at = (x, y) => q(`(()=>{const v=${inMP('video')};if(!v||!v.videoWidth)return '';const c=document.createElement('canvas');c.width=720;c.height=480;const g=c.getContext('2d');g.drawImage(v,0,0,720,480);
    const [r,gg,b]=g.getImageData(${x},${y},1,1).data;return r>180&&gg>180&&b<100?'yellow':r>180&&gg<80&&b<80?'red':gg>100&&r<80&&b<80?'green':b>120&&r<80?'blue':'other'})()`);
  const menuIs = (b1, b2, ms) => until(async () => await at(200, 140) == b1 && await at(200, 300) == b2, ms);
  await openMP(); t = await view();
  ok('M1. a DVD without menus of its own (HOMEMOVIE): no "Disc menu"', !(await q(`!!${inMP('.mp-dmenu')}`)), t);
  DRIVES = [drive('dvd-video', 'menu', 'MENUDISC')]; asked.length = 0; await openMP(); t = await view();
  ok('M2. a DVD with menus: "☰ Disc menu" beside Play', await q(`${inMP('.mp-dmenu')}?.textContent=='☰ Disc menu'`) && t.includes('▶ Play “MENUDISC”'), t);
  await click('.mp-dmenu');
  ok('M3. Disc menu: one link for the whole disc (menu=1), and the menu shows: blue, button 1 highlighted (yellow), button 2 not drawn', await until(async () => asked.includes('link menu=1'), 5000) && await menuIs('yellow', 'blue', 20000), [asked, await at(200, 140), await at(200, 300), await vstate()]);
  ok('M4. the bar: the arrows, OK, Menu, Title menu and the chapters; no chapter or sound list', await q(`[...${inMP('.mp-discbar')}.querySelectorAll('.mp-dkey')].map(b=>b.dataset.key).join()=='up,down,left,right,enter,menu,title,prev,next'`) && !(await q(`!!${inMP('.mp-dch')}`)), await text('.mp-discbar'));
  asked.length = 0; await q(`(()=>{const b=[...${inMP('.mp-discbar')}.querySelectorAll('.mp-dkey')].find(b=>b.dataset.key=='down');b.click();return 1})()`);
  ok('M5. ▼ in the bar: discs/key down for the playing link, and button 2 is highlighted instead', await until(async () => asked.includes('key down'), 3000) && await menuIs('blue', 'yellow', 8000), [asked, await at(200, 140), await at(200, 300)]);
  asked.length = 0; await q(`(()=>{const w=${MP};w.focus();w.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return 1})()`);
  ok('M6. Enter on the keyboard: discs/key enter, and title 2 plays (green), in the same stream', await until(async () => asked.includes('key enter'), 3000) && await until(async () => await at(360, 240) == 'green', 8000) && asked.filter(a => a.startsWith('link')).length == 0, [asked, await at(360, 240)]);
  ok('M7. at title 2\'s end the disc goes back to its menu', await menuIs('blue', 'yellow', 12000) || await menuIs('yellow', 'blue', 1000), [await at(200, 140), await at(200, 300)]);
  asked.length = 0;
  const box = await q(`(()=>{const v=${inMP('video')},r=v.getBoundingClientRect(),sc=Math.min(r.width/v.videoWidth,r.height/v.videoHeight),cw=v.videoWidth*sc,ch=v.videoHeight*sc;return {x:r.left+(r.width-cw)/2+cw*200/720,y:r.top+(r.height-ch)/2+ch*140/480}})()`);
  await p.mouse.click(box.x, box.y);
  const ck = () => asked.find(a => a.startsWith('key click'));
  ok('M8. a click on button 1 in the picture: discs/key click at its place (thousandths, the letterbox left out), and title 1 plays (red)', await until(async () => !!ck(), 3000) && (([x, y]) => Math.abs(x - 278) <= 6 && Math.abs(y - 292) <= 6)(ck().split(' ').slice(2).map(Number)) && await until(async () => await at(360, 240) == 'red', 8000), [asked, await at(360, 240)]);
  const live = RUNS.filter(r => !r.done).length; await click('.mstop');
  ok('M9. Stop ends the menu stream\'s reader; a key after it is refused (409), never sent to another stream', live >= 1 && await until(async () => RUNS.every(r => r.done), 6000) && await q(`(async()=>{try{await rdPost('discs/key?link=${'0'.repeat(31)}1&key=up');return 'sent'}catch(e){return 'refused'}})()`) == 'refused', [live, RUNS]);

  // ---- a protected DVD
  DRIVES = [drive('dvd-video', 'css', 'MOVIE')]; asked.length = 0; await openMP(); t = await view();
    ok('21. a protected DVD (CSS): the plain message (the Library\'s package named), nothing to play and no link asked', t.includes('This DVD is protected (CSS). Rudolf OS can get what it needs to play it: the Library’s “DVD playback (libdvdcss)” package.')
    && !(await q(`!!${inMP('.mp-dmain')}`)) && !asked.some(a=>a.startsWith('link')), [t, asked]);
  await click('.mp-dget'); await wait(600);
  const pdlg = await q("(()=>{const o=document.querySelector('.dprot164');if(!o)return null;return{t:o.querySelector('h3').textContent,all:o.innerText,c:[...o.querySelectorAll('button')].filter(b=>!b.hidden).map(b=>b.textContent)}})()");
  ok('21b. "Get it" (item 6) tells what DVD playback fetches and from where (download.videolan.org) and fetches nothing until an administrator allows it: no request but the reads', pdlg && /libdvdcss/.test(pdlg.t)
    && /download\.videolan\.org/.test(pdlg.all) && /Nothing is downloaded until an administrator allows it/.test(pdlg.all) && pdlg.c.includes('Install') && pdlg.c.includes('Close') && !asked.some(a => !/^(discs|info )/.test(a)), [pdlg, asked]);   // (the view's own reads of the drives go on: only they; the install itself: disc164prot_t.js)
  await q("(()=>{const o=document.querySelector('.dprot164');if(!o)return 0;o.querySelector('.dpt-c').click();return 1})()"); await wait(200);
  ok('21c. ...Close leaves the Disc view as it was (the drive there with the message), never a blank window', !(await q("!!document.querySelector('.dprot164')"))
    && (await text('.mp-dlist')).includes('(sr0)') && (await text('.mp-dlist')).includes('This DVD is protected (CSS)'), await text('.mp-dlist'));

  // ---- an audio CD
  DRIVES = [drive('audio', 'audio', '')]; asked.length = 0; await openMP(); t = await view();
  ok('22. an audio CD: its tracks by their CD-Text names and lengths, the album and its performer', t.includes('1. Kilohertz été') && t.includes('2. Five Hundred') && t.includes('0:02') && t.includes('0:03') && t.includes('▶ Play “Test Tones — Rudolf CI”'), t);
  await click('.mp-dmain');
  ok('23. Play: both tracks in the playlist, only the first one\'s link asked', await until(async () => asked.includes('link track=1'), 5000) && !asked.includes('link track=2') && (await text('.mp-list')).includes('Rudolf CI — Kilohertz été') && (await text('.mp-list')).includes('Rudolf CI — Five Hundred'), [asked, await text('.mp-list')]);
  ok('24. track 1 plays (WAV from the reader, bit for bit in its own test), its length shown', await until(async () => { const v = await vstate(); return v && v.tag == 'AUDIO' && v.t > .5 }, 10000) && /\/ 0:02$/.test(await text('.mp-time')), [await vstate(), await text('.mp-time')]);
  ok('25. at its end track 2 follows, with a new link', await until(async () => asked.includes('link track=2'), 10000) && await until(async () => { const v = await vstate(); return v && v.t > .5 }, 10000), asked);
  ok('26. no disc bar for a CD', !(await q(`!!${inMP('.mp-discbar')}`)));
  await click('.mstop');
  // ---- mediaDisc(dev): the player opened on a drive (item 3's AutoPlay will use it)
  DRIVES = [drive('none'), Object.assign(drive('dvd-video', 'dvd', 'HOMEMOVIE'), {dev: 'sr1'})];
  await q("(()=>{wins.slice().forEach(w=>{try{w.close()}catch(e){}});mediaDisc('sr1');return 1})()");
  await until(async () => (await text('.mp-dlist')).includes('Title 1'), 15000); t = await text('.mp-dlist');
  ok('27. mediaDisc("sr1") opens the Media Player on that drive\'s disc only', t.includes('(sr1)') && !t.includes('(sr0)') && t.includes('Title 1'), t);
  ok('28. a bad drive name never reaches rudolfd', await q("(async()=>{try{await discLink('sda',{title:1});return 'sent'}catch(e){return e.message}})()") == 'That is not a disc drive.');
  // ---- an ordinary file is not live: its seek bar, its length and ⏮ to its start are as before
  await openMP(); await q(`(()=>{const n=3*8000,b=new ArrayBuffer(44+n*2),d=new DataView(b),w=(o,t)=>[...t].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));w(0,'RIFF');d.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,8000,true);d.setUint32(28,16000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);w(36,'data');d.setUint32(40,n*2,true);for(let i=0;i<n;i++)d.setInt16(44+i*2,Math.round(8000*Math.sin(i/8000*2*Math.PI*440)),true);
    let s='';new Uint8Array(b).forEach(x=>s+=String.fromCharCode(x));wins.find(w=>w.el===(${MP})).mediaAdd('data:audio/wav;base64,'+btoa(s));return 1})()`);
  await until(async () => { const v = await vstate(); return v && v.t > .3 }, 8000);
  ok('29. an ordinary file still seeks: the bar on, its length shown, no disc bar', !(await q(`${inMP('.mp-seek')}.disabled`)) && /\/ 0:03$/.test(await text('.mp-time')) && !(await q(`!!${inMP('.mp-discbar')}`)), await text('.mp-time'));
  await q(`(()=>{const s=${inMP('.mp-seek')};s.value=800;s.dispatchEvent(new Event('change'));return 1})()`); await wait(200);
  ok('30. ...and moving its bar moves the sound (2.4 s of 3)', (await vstate()).t >= 2.3, await vstate());
  ok('31. no page errors, no Trusted Types refusals', !errs.length && !tt.length, errs.concat(tt));
  await b.close(); srv.close(); fs.rmSync(T, {recursive: true, force: true});
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
