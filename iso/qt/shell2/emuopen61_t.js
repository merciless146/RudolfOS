// 1.6.1 (the owner, 2026-11-20: Emu's "Open a file…" refused a 693 MB ZIP: "larger than 512.0 MB; copy it in Files
// instead"): discs, ZIPs and large files chosen there are not read into the page; the picker answers their page path and Emu
// takes their place on the disk (lxRealPath: the account's own folders ARE the disk's) and adds them to the game library
// (rudolfd games/import: a ZIP unpacked), then plays the one added. A cartridge still plays at once; a 7-Zip file is refused
// with a reason; other pickers (an <input type=file>, rfPick) keep their limit.
// 1.6.3 Part 22 made File Explorer the one file chooser, so "Open a file…" opens explorerPick's own window (.xpk): the test
// drives THAT (as xpick63_t.js does) -- the account's Downloads through the chooser's address bar, "All files" in its type
// list, a double-click to choose -- and never the old .rfpick dialog, which is now only the <input type=file> fallback that
// test 9 still checks for its 512 MB limit.
// rudolfd stood in; made-up files only.   node emuopen61_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const DL = '/home/rudolf/Downloads';
/* the 512 MB limit is rfPick's (test 9), so its disk listing has the one file it must refuse; Emu's own files are in the page's
   Downloads below, as they are on a real Rudolf OS (the page's shared folders are the disk's) */
const DIRS = {[DL]: [{name: 'huge.bin', dir: false, size: 600 * 1048576, mtime: 1}]};
const CALLS = []; let IMPORT = '';
const api = (a, q, method, body) => { const sp = new URLSearchParams(q || '');
  if (a == 'fs/list') return {ok: true, items: DIRS[sp.get('path')] || []};
  if (a == 'games/import') { IMPORT = body; return {ok: true, msg: 'started'} }
  if (a == 'job') return {ok: true, running: false, status: 0, log: 'progress 1 1 MADE UP RACER.ZIP\nadded DC/MADE UP RACER.cdi\ndone 1 added, 0 skipped\n'};
  if (a == 'games/info') return {ok: true, used: 1000, free: 5e10, persistent: true};
  return {ok: true} };
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); let body = '';
  q.on('data', c => body += c); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u == '/api/fs/read') { CALLS.push(new URLSearchParams(qs).get('path')); s.writeHead(200); return s.end('ROM!') }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000);
      s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(api(u.slice(5), qs, q.method, body))) }
    s.writeHead(404); s.end() }) }).listen(8613, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  await p.goto('http://127.0.0.1:8613/'); await p.waitForFunction(() => typeof emuPickFile == 'function' && typeof rfPick == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q("(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});USER=USER||ACCTS[0];USER.r='admin';window.__played=[];emuOpenReal=x=>__played.push(x);emuPlay=g=>__played.push('play:'+g.name+':'+(g.bytes?g.bytes.length:0));return 1})()");
  /* the account's Downloads, as the page has it: a ZIP, a small ZIP, a 7-Zip file and a 4-byte cartridge (made-up) */
  /* (the test skips the login that makes the account's home: it is made here, as the page's own first sign-in does) */
  await q("(()=>{let o=node(['C:']);for(const n of homePath().slice(1)){if(!isDir(o[n]))o[n]={};o=o[n]}if(!isDir(o.DOWNLOADS))o.DOWNLOADS={};const D=node(downloadsPath());D['MADE UP RACER.ZIP']='the ZIP is added by its place on the disk, never read into the page';D['small.zip']='zip';D['packed.7z']='7z';D['tiny.sfc']='ROM!';fsSave();return 1})()");
  /* (1.6.3 Part 22 made emuPickFile async: it awaits explorerPick, which resolves when the file is picked. Awaiting it here
     waits for a pick the next lines must make: the page's promise is left running (void) and File Explorer's chooser driven
     below, as before Part 22, when emuPickFile returned at once) */
  const pick = async name => {
    await q('void emuPickFile()'); await p.waitForSelector('.xpk', {timeout: 8000});
    if (await q("!!document.querySelector('.rfpick')")) throw new Error('Emu opened the old .rfpick dialog, not File Explorer');
    /* the chooser opens in Documents; its own address bar goes to the account's Downloads, as a person would */
    await q("(()=>{const w=document.querySelector('.xpk').closest('.win'),ad=w.querySelector('.ad'),P=downloadsPath().join('\\\\');if(ad.value!=P){ad.value=P;ad.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))}return 1})()");
    await wait(400);
    /* "All files" (the chooser's own last type) so the 7-Zip file is listed too, as the old dialog's "all files" did */
    await q("(()=>{const ty=document.querySelector('.xpk-ty');ty.value=String(ty.options.length-1);ty.dispatchEvent(new Event('change',{bubbles:true}));return 1})()");
    await wait(200);
    await q(`(()=>{const w=document.querySelector('.xpk').closest('.win');
      const r=[...w.querySelectorAll('[data-k]')].find(x=>x.getAttribute('data-k').split('/').pop()=='${name}');
      if(!r)throw new Error('no row ${name} in '+w.querySelector('.ad').value+': '+[...w.querySelectorAll('[data-k]')].map(x=>x.getAttribute('data-k')).join('|'));
      r.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));return 1})()`);
    await p.waitForSelector('.xpk', {state: 'detached', timeout: 8000}); await wait(300) };
  /* what the toast bar says, for the refusals */
  const toasts = () => q("[...document.querySelectorAll('.ntoast,.rtoast')].map(t=>t.textContent).join('|')");
  // 1. the large ZIP
  await pick('MADE UP RACER.ZIP');
  const m1 = await toasts();
  ok('1. a ZIP is taken by its place on the disk (no "larger than 512 MB; copy it in Files instead"), and its bytes are never read into the page', !/larger than/.test(m1) && !document_has_read(CALLS, 'MADE UP'), m1);
  let ask = '';
  for (let k = 0; k < 60 && !/Add to the game library/.test(ask); k++) { await wait(100); ask = await q("[...document.querySelectorAll('.natdlg h3')].map(h=>h.textContent).join('|')+' '+[...document.querySelectorAll('.natdlg .emuaskb')].map(h=>h.textContent).join('|')") }
  ok('2. Emu asks to add it to the game library (the ZIP unpacked, the original kept)', /Add to the game library\?/.test(ask) && /ZIP is unpacked/.test(ask) && /original stays/.test(ask), ask);
  await p.click('.natdlg .g'); let w3 = '';
  for (let k = 0; k < 40 && !/Added:/.test(w3); k++) { await wait(100); w3 = await q("[...document.querySelectorAll('.win')].map(w=>w.textContent).find(t=>/Adding to the game library/.test(t))||''") }
  ok('3. rudolfd games/import is asked for that file, by its place on the disk', IMPORT == DL + '/MADE UP RACER.ZIP', IMPORT);
  await wait(1500);
  ok('4. a window shows it being added, then what was added', /Added: 1 added, 0 skipped/.test(w3) && /✓ DC\/MADE UP RACER\.cdi/.test(w3), w3);
  ok('5. ...and the game added starts (from the library: Flycast for a Dreamcast disc)', (await q('__played')).includes('/home/rudolf/Games/DC/MADE UP RACER.cdi'), await q('__played'));
  // 6. a small ZIP goes the same way
  IMPORT = ''; await pick('small.zip'); let ask6 = '';
  for (let k = 0; k < 60 && !/Add to the game library/.test(ask6); k++) { await wait(100); ask6 = await q("(document.querySelector('.natdlg h3')||{}).textContent||''") }
  ok('6. a small ZIP too: added to the library, not played as a cartridge', /Add to the game library/.test(ask6), ask6);
  await q("document.querySelectorAll('.natdlg .c').forEach(b=>b.click())");
  await wait(300);
  // 7. (1.6.4 Part 29) a 7-Zip file and a RAR: asked about and added as a ZIP is (rudolf-unarc unpacks them on the disk); never read here
  await q("(()=>{const D=node(downloadsPath());D['made up.rar']='Rar!';D['notes.pdf']='pdf';fsSave();__played.length=0;return 1})()");
  for (const [k, nm] of [['7', 'packed.7z'], ['7b', 'made up.rar']]) { IMPORT = ''; await pick(nm); let a7 = '';
    for (let i = 0; i < 60 && !/Add to the game library/.test(a7); i++) { await wait(100); a7 = await q("[...document.querySelectorAll('.natdlg h3')].map(h=>h.textContent).join('|')+' '+[...document.querySelectorAll('.natdlg .emuaskb')].map(h=>h.textContent).join('|')") }
    ok(k + '. ' + nm + ': Emu asks to add it to the game library (the archive unpacked), no refusal', /Add to the game library\?/.test(a7) && /archive is unpacked/.test(a7) && !/cannot unpack|not a game file/.test(await toasts()), a7 + ' ' + await toasts());
    await p.click('.natdlg .g'); for (let i = 0; i < 40 && !IMPORT; i++) await wait(100);
    ok(k + ' ...and rudolfd is asked to add that file, by its place on the disk', IMPORT == DL + '/' + nm && !document_has_read(CALLS, nm), IMPORT);
    await wait(2600); await q("wins.slice().forEach(w=>{if(/Adding to the game library/.test(w.el.textContent))w.close()});__played.length=0;1") }
  await pick('notes.pdf'); let n7c = ''; for (let k = 0; k < 60 && !/not a game file Emu knows/.test(n7c); k++) { await wait(100); n7c = await toasts() }
  ok('7c. any other file: "not a game file Emu knows", with the ones it does', /notes\.pdf is not a game file Emu knows/.test(n7c) && !(await q('__played')).length, n7c);
  ok('7d. each game\'s ending still goes to its own console, and an unknown one to none', await q("['a.sfc','a.SMC','a.nes','a.nds','a.md','a.bin','a.z64','a.chd','a.gdi','a.cue','a.rar','a.txt','a'].map(emuSysOf).join()") == 'snes,snes,nes,ds,md,md,n64,dc,dc,ps1,,,');
  // 7e. Recent, in the chooser, keeps to its type list
  await q("(()=>{['made up.rar','notes.pdf','tiny.sfc'].forEach(n=>recentAdd([...downloadsPath(),n]));void emuPickFile();return 1})()"); await p.waitForSelector('.xpk', {timeout: 8000});
  const rec = async () => { await wait(300); return q("[...document.querySelector('.xpk').closest('.win').querySelectorAll('[data-k]')].map(x=>x.getAttribute('data-k').split('/').pop()).sort().join()") };
  await q("(()=>{const w=document.querySelector('.xpk').closest('.win');[...w.querySelectorAll('.xside *')].filter(e=>e.children.length<3&&/Recent$/.test(e.textContent.trim())).pop().click();return 1})()"); const r1 = await rec();
  await q("(()=>{const ty=document.querySelector('.xpk-ty');ty.value=String(ty.options.length-1);ty.dispatchEvent(new Event('change',{bubbles:true}));return 1})()"); const r2 = await rec();
  ok('7e. the chooser\'s Recent shows game files and archives only, and everything with "All files"', /tiny\.sfc/.test(r1) && /made up\.rar/.test(r1) && !/pdf/.test(r1) && /notes\.pdf/.test(r2), {r1, r2});
  await q("(()=>{const w=document.querySelector('.xpk').closest('.win');[...w.querySelectorAll('button')].find(b=>b.textContent=='Cancel').click();return 1})()"); await wait(300);
  // 8. a cartridge plays at once, read as before
  await q('__played.length=0'); await pick('tiny.sfc'); await wait(500);
  ok('8. a small cartridge (.sfc) is read and played at once, as before', (await q('__played')).some(x => /^play:tiny\.sfc:4$/.test(x)), await q('__played'));
  // 9. another picker keeps its limit: the <input type=file> one (rfPick), which still reads through the disk
  await q("(()=>{const i=document.createElement('input');i.type='file';rfPick(i);return 1})()"); await p.waitForSelector('.rfpick .pkr');
  await p.locator('.rfpick .pkr', {hasText: 'huge.bin'}).dblclick(); await wait(300);
  ok('9. other pickers keep the 512 MB limit and its message', /larger than 512/.test(await q("(document.querySelector('.rfpick .rfmsg')||{}).textContent||''")));
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.close();
  const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
function document_has_read(calls, s) { return calls.some(c => String(c).includes(s)) }
