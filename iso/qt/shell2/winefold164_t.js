// 1.6.4 (docs/plan-1.6.4.md Part 9, item 6): Settings › Apps › Windows programs' folders (desktop/winefold64.js), on Standard and Lite,
// and File Explorer choosing a folder (xpick63.js's o.folder). A stand-in rudolfd answering as rudolfd.c's debian/winefolders and
// debian/winefolder do (rudolf-debian's answers and refusals); every request kept, to check what is sent and that nothing else is.
//   node winefold164_t.js [CHROME]        (port 8781)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8781;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const hex = s => 'u-' + Buffer.from(s).toString('hex');
const SP = hex('wine/Programs/StarportGE/Starport GE'), NP = hex('wine/Programs/Notepad++/Notepad++'), OLD = hex('wine/Programs/Gone/Gone'), MINE = hex('mine/My tool');
let WINE = true, ON = true, LL = 6, FOLD = [], REFUSE = '';
const reset = () => { FOLD = [{id: SP, prefix: '/home/rudolf/.wine', mode: 'w', path: '/home/rudolf/Documents/Starport saves'}, {id: OLD, prefix: '/home/rudolf/.wine', mode: 'r', path: '/home/rudolf/Music'}]; ON = true; LL = 6; REFUSE = '' };
reset();
const log = [];
const api = (a, qs, m) => {
  const Q = new URLSearchParams(qs);
  if (a == 'debian/status') return [200, {ok: true, installed: true, running: false, version: '13.2', size: 3e9, free: 4e10, wine: WINE, gecko: 1}];
  if (a == 'debian/apps') return [200, {ok: true, apps: [{id: 'gimp', name: 'GIMP', icon: '', mime: '', wmclass: 'gimp', categories: 'Graphics;', menu: true},
    {id: SP, name: 'Starport GE', icon: '', mime: '', wmclass: 'starport.exe', categories: 'Game;', menu: true}, {id: NP, name: 'Notepad++', icon: '', mime: '', wmclass: 'notepad++.exe', categories: '', menu: true},
    {id: MINE, name: 'My tool', icon: '', mime: '', wmclass: '', categories: '', menu: true}]}];
  if (a == 'debian/winefolders') { log.push('list ' + m); return [200, {ok: true, on: ON, landlock: LL, folders: FOLD}] }
  if (a == 'debian/winefolder') { const d = Q.get('do'); log.push(`${m} ${d}${Q.get('id') ? ' id=' + Q.get('id') : ''}${Q.get('mode') ? ' mode=' + Q.get('mode') : ''}${Q.get('path') ? ' path=' + Q.get('path') : ''}`);
    if (m != 'POST') return [405, {ok: false, error: 'use POST'}];
    if (REFUSE) return [409, {ok: false, error: REFUSE}];
    if (d == 'on' || d == 'off') { ON = d == 'on'; return [200, {ok: true, message: 'saved'}] }
    if (d == 'remove') { const n = FOLD.length; FOLD = FOLD.filter(f => !(f.id == Q.get('id') && f.path == Q.get('path'))); return n == FOLD.length ? [409, {ok: false, error: "that folder is not in the program's list"}] : [200, {ok: true, message: 'saved'}] }
    if (d == 'add') { FOLD.push({id: Q.get('id'), prefix: '/home/rudolf/.wine', mode: Q.get('mode'), path: Q.get('path')}); return [200, {ok: true, message: 'saved'}] }
    return [400, {ok: false, error: 'bad action'}] }
  if (a == 'wine/old') return [200, {ok: true, on: false}];
  return [200, {ok: true}] };
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  let body = ''; q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 1500);
      const [st, j] = api(u.slice(5), qs || '', q.method); s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(j)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = [], tt = []; p.on('pageerror', e => { if (/wf|winefold|appsPanel|debWineCell|xpick|explorer/.test((e.stack || '') + e.message)) errs.push(e.message) });
  p.on('console', m => { if (/TrustedHTML|Trusted Type/i.test(m.text())) tt.push(m.text()) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof wfAddDlg == 'function' && typeof settings == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x'}];USER=ACCTS[0];return 1})()`);
  const until = async (f, ms) => { for (let i = 0; i < ms / 100; i++) { if (await f()) return true; await wait(100) } return false };
  const open = async () => { await q(`(()=>{if(window.SW&&SW.el&&document.body.contains(SW.el)){SW._ok=1;SW.close()}settings('apps');return 1})()`);
    await until(() => q("!!document.querySelector('.wf64 .wfon')||!!document.querySelector('.wf64 .msg')&&!/Checking/.test(document.querySelector('.wf64').textContent)"), 8000); await wait(400) };
  const sec = () => q(`(()=>{const d=document.querySelector('.wf64');if(!d)return null;const h=d.previousElementSibling;
    return {h:d.querySelector('h4')?.textContent,after:h&&h.querySelector('h4')?.textContent,next:d.nextElementSibling?.querySelector('h4')?.textContent,text:d.innerText,on:d.querySelector('.wfon')?.checked,
     rows:[...d.querySelectorAll('.wftab tr')].map(r=>[...r.cells].map(c=>c.textContent.trim())),msg:d.querySelector('.wfmsg')?.textContent}})()`);
  const press = sel => q(`(()=>{const e=document.querySelector('.wf64 ${sel}');if(!e)return 0;e.click();return 1})()`);
  const toast = () => q("[...document.querySelectorAll('.ntoast')].map(e=>e.textContent).join('|')");
  const W = 'Give a folder to Starport GE', inW = sel => `[...document.querySelectorAll('.win')].find(w=>w.querySelector('.t')&&w.querySelector('.t').textContent==${JSON.stringify(W)})?.querySelector(${JSON.stringify(sel)})`;

  // ---- the section
  await open(); let s = await sec();
  ok('1. "Windows programs\' folders" right after Linux (Debian 13), before the next section; on, and what it does said', s && s.h == "Windows programs' folders" && s.after == 'Linux (Debian 13)' && s.next != s.h && s.on === true && /may use its own Wine folder and the folders given to it here\. The rest of your files are refused to it\./.test(s.text), s);
  ok('2. each Windows program (Wine\'s launchers), GIMP and a launcher of the account\'s own not among them; Starport GE\'s folder with how it may use it; a program no longer installed after them',
    JSON.stringify(s.rows) == JSON.stringify([['Starport GE', 'Its Wine folder and 1 more folder: Add a folder…'], ['', 'Documents\\Starport saves, to read and change Remove'], ['Notepad++', 'Its Wine folder only. Add a folder…'],
      ['A program no longer installed', 'No longer installed: its folders can be removed.'], ['', 'Music, to read Remove']]), s.rows);
  ok('3. the list read with POST (rudolfd\'s lxApi), nothing changed by drawing it', log.length && log.every(x => x == 'list POST'), log);
  // ---- Remove
  log.length = 0; await press('.wfr0_0'); await until(() => sec().then(x => x && x.rows.length == 4), 4000); s = await sec();
  ok('4. Remove: do=remove with the program\'s id and Linux\'s name for the folder, the row gone, said', log[0] == `POST remove id=${SP} path=/home/rudolf/Documents/Starport saves` && s.rows[0][1] == 'Its Wine folder only. Add a folder…' && s.msg == 'Documents\\Starport saves is no longer given to Starport GE.', [log, s]);
  log.length = 0; await press('.wfr2_0'); await until(() => sec().then(x => x && x.rows.length == 2), 4000); s = await sec();
  ok('5. a program no longer installed: its last folder removed, it is gone from the list', log[0] == `POST remove id=${OLD} path=/home/rudolf/Music` && JSON.stringify(s.rows.map(r => r[0])) == '["Starport GE","Notepad++"]', [log, s.rows]);
  // ---- the switch
  log.length = 0; await press('.wfon'); await until(() => sec().then(x => x && x.on === false && /^Off:/m.test(x.text)), 4000); s = await sec();
  ok('6. unticked: do=off; then "Off: Windows programs can read and change all of your files."', log[0] == 'POST off' && /^Off: Windows programs can read and change all of your files\./m.test(s.text) && !/The rest of your files are refused/.test(s.text), [log, s.text]);
  log.length = 0; await press('.wfon'); await until(() => sec().then(x => x && x.on === true && /kept to their folders/.test(x.msg)), 4000);
  ok('7. ticked again: do=on', log[0] == 'POST on', log);
  REFUSE = 'the list could not be written (Read-only file system)'; log.length = 0; await press('.wfon'); await until(() => sec().then(x => x && /could not be written/.test(x.msg)), 4000); s = await sec(); REFUSE = '';
  ok('8. a refusal: said as rudolf-debian gives it, the box as it was', log[0] == 'POST off' && s.on === true && s.msg == 'the list could not be written (Read-only file system)', [log, s]);
  // ---- Add a folder…: the chooser stood in (its folder mode is 13-15), then the question
  await q(`(()=>{window.__pk=null;window.__realPick=window.__realPick||explorerPick;explorerPick=async o=>{window.__pk=o;return window.__pkAns};window.__pkAns=[[...homePath('DOCUMENTS'),'Games','Starport']];return 1})()`);
  log.length = 0; await press('.wfa0'); await until(() => q(`!!(${inW('.wfgo')})`), 4000);
  const o9 = await q('__pk'), f9 = await q(`${inW('.wff')}?.textContent`), r9 = await q(`${inW('.wfmr')}?.checked`);
  ok('9. Add a folder…: File Explorer asked for a folder of the account\'s own (folder, outside, for Starport GE); then the folder said, "to read" chosen first; nothing sent yet',
    o9 && o9.folder === true && o9.outside === true && o9.who == 'Starport GE' && f9 == 'Documents\\Games\\Starport' && r9 === true && !log.some(x => /^POST add/.test(x)), [o9, f9, r9, log]);
  await q(`(()=>{${inW('.wfmw')}.click();${inW('.wfgo')}.click();return 1})()`); await until(() => sec().then(x => x && x.rows.length == 3), 4000); s = await sec();
  ok('10. "To read and change", Give it: do=add&id=&mode=w&path=/home/rudolf/Documents/Games/Starport; the window closed, the row shown, a notice',
    log.includes(`POST add id=${SP} mode=w path=/home/rudolf/Documents/Games/Starport`) && !(await q(`!!(${inW('.wfgo')})`)) && JSON.stringify(s.rows[1]) == JSON.stringify(['', 'Documents\\Games\\Starport, to read and change Remove']) && /may now use Documents\\Games\\Starport \(to read and change\)/.test(await toast()), [log, s.rows]);
  REFUSE = 'the Desktop is given to read only'; await q(`(()=>{__pkAns=[[...homePath('DESKTOP')]];return 1})()`); log.length = 0; await press('.wfa0'); await until(() => q(`!!(${inW('.wfgo')})`), 4000);
  await q(`(()=>{${inW('.wfmw')}.click();${inW('.wfgo')}.click();return 1})()`); await until(() => q(`(${inW('.wfdm')})?.textContent`), 4000); const m11 = await q(`(${inW('.wfdm')})?.textContent`); REFUSE = '';
  ok('11. refused (the Desktop, to change): rudolf-debian\'s reason said in the window, which stays open', log.includes(`POST add id=${SP} mode=w path=/home/rudolf/Desktop`) && m11 == 'the Desktop is given to read only' && await q(`!!(${inW('.wfgo')})`), [log, m11]);
  await q(`(()=>{const w=wins.find(w=>w.el.querySelector('.t')&&w.el.querySelector('.t').textContent==${JSON.stringify(W)});w&&w.close();return 1})()`); await wait(300);
  await q(`(()=>{__pkAns=[['C:','PROGRAMS']];return 1})()`); log.length = 0; await press('.wfa0'); await wait(800);
  ok('12. a folder that is not one of the account\'s own (C:\\PROGRAMS): said, no window, nothing sent', !(await q(`!!(${inW('.wfgo')})`)) && !log.some(x => /^POST add/.test(x)) && /Choose one of your own folders/.test(await toast()), [log, await toast()]);
  await q('(()=>{explorerPick=__realPick;return 1})()');
  // ---- File Explorer choosing a folder (o.folder)
  await q(`(()=>{const r=node(['C:']);r.USERS=r.USERS||{};r.USERS[uname()]=r.USERS[uname()]||{};const h=node(homePath());h.DOCUMENTS=h.DOCUMENTS||{};h.DOCUMENTS.GAMES={'SAVE.TXT':'x'};h.DOCUMENTS['NOTE.TXT']='hi';window.__pr=undefined;explorerPick({mode:'open',folder:true,title:'Choose a folder',who:'Starport GE',start:homePath('DOCUMENTS')}).then(v=>window.__pr=v);return 1})()`);
  await until(() => q("!!document.querySelector('.xpk-ok')"), 5000); await wait(600);
  const c13 = await q(`(()=>{const b=document.querySelector('.xpk'),w=b.closest('.win');return {ok:b.querySelector('.xpk-ok').textContent,dis:b.querySelector('.xpk-ok').disabled,ty:b.querySelector('.xpk-tl').hidden,what:b.querySelector('.xpk-what').textContent,
    names:[...w.querySelectorAll('.xc .fi .nm, .xc [data-n]')].map(e=>e.dataset?.n||e.textContent).filter(Boolean),txt:w.querySelector('.xc')?.innerText||''}})()`);
  ok('13. the chooser in folder mode: "Choose this folder", ready at once, no type list, the folder open named; its files not shown, its folders shown', c13.ok == 'Choose this folder' && !c13.dis && c13.ty === true && /DOCUMENTS/i.test(c13.what) && /GAMES/.test(c13.txt) && !/NOTE\.TXT/.test(c13.txt), c13);
  await q("document.querySelector('.xpk-ok').click()"); await until(() => q('window.__pr!==undefined'), 3000); const v14 = await q('__pr');
  ok('14. "Choose this folder" with nothing chosen: the folder open (Documents)', JSON.stringify(v14) == JSON.stringify([await q("homePath('DOCUMENTS')")]), v14);
  await q(`(()=>{window.__pr=undefined;explorerPick({mode:'open',folder:true,who:'Starport GE',start:homePath('DOCUMENTS')}).then(v=>window.__pr=v);return 1})()`);
  await until(() => q("!!document.querySelector('.xpk-ok')"), 5000); await wait(600);
  const sel = await q(`(()=>{const w=document.querySelector('.xpk').closest('.win');const e=[...w.querySelectorAll('.xc [data-dir="1"]')].find(e=>/GAMES/.test(e.textContent));if(!e)return 0;e.click();return 1})()`);
  await wait(300); const what15 = await q("document.querySelector('.xpk-what').textContent"); await q("document.querySelector('.xpk-ok').click()"); await until(() => q('window.__pr!==undefined'), 3000); const v15 = await q('__pr');
  ok('15. a folder chosen in the list: it is the answer (Documents\\GAMES)', sel && what15 == 'GAMES' && JSON.stringify(v15) == JSON.stringify([[...await q("homePath('DOCUMENTS')"), 'GAMES']]), [sel, what15, v15]);
  // ---- no Landlock; Wine not installed; a page of one action
  LL = 0; await open(); s = await sec();
  ok('16. no Landlock: said that Windows programs do not start while this is on', /no Landlock, so Windows programs cannot be kept to their folders: they do not start while this is on\./.test(s.text), s.text); LL = 6;
  WINE = false; await open(); await wait(800);
  ok('17. Wine not installed: no section', !(await q("!!document.querySelector('.wf64')")), await sec()); WINE = true;
  ok('18. the native Settings\' Add a folder… (a page of one action, storgo wfadd ID) opens this window; another id refused there', await q(`(()=>{const s=String(typeof wfAddDlg);return s=='function'})()`) && /wfadd:\(\)=>\/\^u-\[0-9a-f\]\{10,198\}\$\/\.test\(p\)/.test(fs.readFileSync(path.join(__dirname, '../../../desktop/oneapp59.js'), 'utf8')));
  ok('19. no page errors, no Trusted Types refusal', !errs.length && !tt.length, [errs, tt]);
  await b.close(); srv.close();
  const n = R.filter(x => x).length; console.log(`${n}/${R.length}`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL', e); process.exit(1) });
