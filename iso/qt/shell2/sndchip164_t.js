// 1.6.4 (docs/plan-1.6.4.md Part 19, item 6; the owner, 2026-12-22: "one-click button"): the ThinkPad's sound chip that did not start.
// The built page with a stand-in rudolfd whose events requests answer as the real one's do (events and events/wait take what is
// queued and clear it, events/wait waits for it, and every answer carries "sound":"nochip ID" while the start's marker is there):
//   1.  "sound nochip ID" arriving: the notification (error, from Settings), its words, its button "Restart to bring sound back"
//   2.  no restart without the click: none after the pop-up went by itself, none on a click of the pop-up's own text (the centre opens)
//   3.  the centre's item has the same button (kept, by its id); no ⚡ Why? beside it
//   4.  once per start and account: the next answers carrying the marker and the line again show nothing more
//   5.  a desktop that starts after the event (the page loaded again): nothing again for the same account; a second account signing in
//       is told once
//   6.  a new start (another ID): told again
//   7.  the button with unsaved work: the Power dialog's Restart asks about it, as there; Keep open: nothing restarts
//   8.  the button: the Power dialog's own Restart, one power?action=reboot request (with its times, as the dialog sends), no other
//   9.  the generic button on another notification (opt.button with an action): in the pop-up, its click runs the action and not the
//       pop-up's own (opt.action); the pop-up's own click still runs opt.action; without an id it is not kept in the centre
//   10. no page errors
//   node sndchip164_t.js [CHROME]   (port 8719; build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8719;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
// rudolfd's events, as rudolfd.c's: a file that is read and removed; events/wait waits (up to 25 s) until it is not empty; the marker
let EVQ = '', MARK = '', POWER = [];
const waiters = new Set();
const evAnswer = () => { const o = {ok: true, events: EVQ}; EVQ = ''; if (MARK) o.sound = 'nochip ' + MARK; return o };
function pushEv(l) { EVQ += l + '\n'; for (const w of [...waiters]) w() }
const srv = http.createServer((q, s) => { const [u, qs] = q.url.split('?'); const ch = []; q.on('data', c => ch.push(c)); q.on('end', () => {
  const J = (o, st) => { s.writeHead(st || 200, {'content-type': 'application/json'}); s.end(JSON.stringify(o)) };
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(f)) } }
  if (u == '/api/events') return J(evAnswer());
  if (u == '/api/events/wait') { if (EVQ) return J(evAnswer()); let done = false; const go = () => { if (done) return; done = true; waiters.delete(go); clearTimeout(t); J(evAnswer()) };
    const t = setTimeout(go, 25000); waiters.add(go); s.on('close', () => { done = true; waiters.delete(go); clearTimeout(t) }); return }
  if (u == '/api/power') { POWER.push(q.method + ' ' + qs); return J({ok: true}) }
  if (u == '/api/home') return J({ok: true, supported: false, accounts: []});
  if (u.startsWith('/api/')) return J({ok: true});
  s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const ID1 = 'c0ffee00-1234-4abc-8def-0123456789ab', ID2 = '0badf00d-5678-4abc-8def-0123456789ab';
const TITLE = 'No sound from the speakers', BODY = 'The sound chip did not start with the computer. A restart usually brings it back.', LABEL = 'Restart to bring sound back';
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1280, height: 800}});
  const errs = []; let p;
  const q = s => p.evaluate(s);
  async function open(first) {
    p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.dismiss());
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => typeof sndChipSeen == 'function' && typeof fs != 'undefined' && fs['C:'] && typeof FSLOADED != 'undefined' && FSLOADED, null, {timeout: 30000});
    await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
      window.IN=async(n,pw)=>{const a=ACCTS.find(x=>x.n==n);if(USER)userLogout();USER=a;await userLogin(a,pw);try{window.__afterLogin&&__afterLogin()}catch(e){}return true};
      window.TOASTS=()=>[...document.querySelectorAll('#ntoasts .ntoast')].map(d=>({t:d.querySelector('.ntx > b').textContent,b:d.querySelector('.ntx > div').textContent,k:d.className,btn:(d.querySelector('.nbtn')||{}).textContent||'',why:!!d.querySelector('.bzwhy'),out:d.classList.contains('out')}));
      window.SOUNDN=()=>NC.filter(n=>n.t==${JSON.stringify(TITLE)}).length;
      ${first ? "ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'user',id:'u-ann'},{n:'bob',h:await pwMake('b1'),r:'user',id:'u-bob'});saveUser();" : ''}return 1})()`);
  }
  await open(true); await q("IN('ann','a1')"); await wait(1500);
  // 1
  MARK = ID1; pushEv('sound nochip ' + ID1);
  await p.waitForFunction(t => [...document.querySelectorAll('#ntoasts .ntoast b')].some(b => b.textContent == t), TITLE, {timeout: 30000}).catch(() => {});
  const t1 = (await q('TOASTS()')).find(x => x.t == TITLE), n1 = await q(`NC.find(n=>n.t==${JSON.stringify(TITLE)})`);
  ok('1. "sound nochip": the notification, its words and its own button (error, from Settings)', t1 && t1.b == BODY && t1.btn == LABEL && /\berror\b/.test(t1.k) && n1 && n1.k == 'error' && n1.app == 'settings' && n1.bl == LABEL && n1.bid == 'sndrestart', {t1, n1});
  // 2
  await wait(16500);
  const gone = !(await q('TOASTS()')).some(x => x.t == TITLE && !x.out);
  ok('2a. the pop-up went by itself: no restart without the click', gone && POWER.length == 0, {gone, POWER});
  await q(`notify('Something else','A second notification',{toast:20000})`); await wait(300);
  await q(`window.__notifCentre.add(${JSON.stringify(TITLE)}+' ','x',{toast:20000,button:{label:'Try',id:'sndrestart'}})`);   /* (a pop-up with the sound's button, to click its own text) */
  await p.waitForTimeout(400);
  { const el = await p.$(`#ntoasts .ntoast:last-child .ntx > div`); if (el) await el.click() } await wait(600);
  ok('2b. a click on the pop-up\'s own text: the centre opens, nothing restarts', !!(await q("!!document.getElementById('ncp')")) && POWER.length == 0, {POWER});
  // 3
  const c3 = await q(`(()=>{const it=[...document.querySelectorAll('#ncp .nitem')].find(d=>d.querySelector('.nct > .nt > b').textContent==${JSON.stringify(TITLE)});return it?{btn:(it.querySelector('.nbtn')||{}).textContent||'',why:!!it.querySelector('.bzwhy'),nb:it.querySelector('.nb').textContent}:null})()`);
  ok('3. the centre\'s item: the same button, kept by its id (no ⚡ Why? beside it)', c3 && c3.btn == LABEL && !c3.why && c3.nb == BODY, c3);
  await q(`(()=>{const p=document.getElementById('ncp');p&&p.remove();NC=NC.filter(n=>n.t!=${JSON.stringify(TITLE)}+' ');svj(NCK(),NC)})()`);
  // 4
  pushEv('sound nochip ' + ID1); pushEv('dev usb plugged'); await wait(3000);
  ok('4. once per start and account: the marker and the line again show nothing more', await q('SOUNDN()') == 1 && POWER.length == 0, await q('SOUNDN()'));
  // 5
  await p.close(); await open(false); await q("IN('ann','a1')"); await wait(4000); pushEv('wifi up'); await wait(2500);
  const ann5 = await q('SOUNDN()');
  await q("IN('bob','b1')"); await wait(4000); pushEv('wifi up'); await wait(2500);
  const bob5 = await q('SOUNDN()'), tb5 = (await q('TOASTS()')).filter(x => x.t == TITLE).length;
  pushEv('sound nochip ' + ID1); await wait(2500); const bob5b = await q('SOUNDN()');
  ok('5. a desktop that starts after the event: nothing again for Ann (her centre keeps the first); Bob signing in second is told once',
    ann5 == 1 && bob5 == 1 && tb5 == 1 && bob5b == 1, {ann5, bob5, tb5, bob5b});
  // 6
  MARK = ID2; pushEv('sound nochip ' + ID2);
  await p.waitForFunction(t => NC.filter(n => n.t == t).length == 2, TITLE, {timeout: 30000}).catch(() => {});
  ok('6. a new start (another ID): told again', await q('SOUNDN()') == 2, await q('SOUNDN()'));
  // 7
  await q(`(()=>{notepad();const W=wins.find(w=>w.body&&w.body.querySelector('textarea'));const ta=W.body.querySelector('textarea');ta.value='unsaved words';ta.dispatchEvent(new Event('input'));return 1})()`);
  await wait(400); await q('ncToggle(true)'); await wait(300);
  const m0 = await q("document.querySelectorAll('.rmodal').length");
  await q(`[...document.querySelectorAll('#ncp .nitem')].find(d=>d.querySelector('.nct > .nt > b').textContent==${JSON.stringify(TITLE)}).querySelector('.nbtn').click()`);
  await wait(800);
  const ask7 = await q(`(()=>{const m=[...document.querySelectorAll('.rmodal')].filter(o=>getComputedStyle(o).visibility!='hidden').at(-1);return m?{txt:m.textContent.slice(0,200),btns:[...m.querySelectorAll('button')].map(b=>b.textContent)}:null})()`);
  await q(`(()=>{const m=[...document.querySelectorAll('.rmodal')].filter(o=>getComputedStyle(o).visibility!='hidden').at(-1);const c=m&&[...m.querySelectorAll('button')].find(b=>/^(Cancel|Keep open)$/.test(b.textContent.trim()));if(c)c.click();return !!c})()`);
  await wait(1200);
  const left7 = await q("({wins:wins.filter(w=>w.body&&w.body.querySelector('textarea')).length,modals:document.querySelectorAll('.rmodal').length,user:!!USER})");
  ok('7. with unsaved work: the Power dialog\'s Restart asks about it, as there; Keep open: nothing restarts, Notepad and the account stay',
    ask7 && ask7.btns.some(t => /Keep open/.test(t)) && /not saved/i.test(ask7.txt) && POWER.length == 0 && left7.wins == 1 && left7.user && left7.modals == m0, {ask7, left7, POWER});
  // 8
  await q(`(()=>{wins.slice().forEach(w=>{w.onclose=null;w.close()});return wins.length})()`);
  await wait(500); await q('ncToggle(true)'); await wait(300);
  await q(`[...document.querySelectorAll('#ncp .nitem')].find(d=>d.querySelector('.nct > .nt > b').textContent==${JSON.stringify(TITLE)}).querySelector('.nbtn').click()`);
  await p.waitForFunction(() => true); for (let i = 0; i < 40 && !POWER.length; i++) await wait(200); await wait(1500);
  ok('8. the button: the Power dialog\'s own Restart, one power?action=reboot request (with its times), nothing else',
    POWER.length == 1 && /^POST action=reboot&t=files=\d+/.test(POWER[0]), POWER);
  // 9: the generic button, in a fresh page
  await p.close(); await open(false); await q("IN('ann','a1')"); await wait(1500);
  const g = await q(`(async()=>{window.__did=0;window.__act=0;window.__notifCentre.add('Backup done','Your files were copied.',{toast:20000,action:()=>window.__act++,button:{label:'Open the folder',action:()=>window.__did++}});await new Promise(r=>setTimeout(r,400));
    const d=[...document.querySelectorAll('#ntoasts .ntoast')].find(x=>x.querySelector('b').textContent=='Backup done');const r={btn:(d.querySelector('.nbtn')||{}).textContent,why:!!d.querySelector('.bzwhy')};d.querySelector('.nbtn').click();await new Promise(r=>setTimeout(r,300));
    r.did=window.__did;r.act=window.__act;r.gone=!d.isConnected;r.ncp=!!document.getElementById('ncp');
    window.__notifCentre.add('Backup done 2','',{toast:20000,action:()=>window.__act++,button:{label:'Open the folder',action:()=>window.__did++}});await new Promise(r=>setTimeout(r,400));
    const d2=[...document.querySelectorAll('#ntoasts .ntoast')].find(x=>x.querySelector('b').textContent=='Backup done 2');d2.querySelector('.ntx > b').click();await new Promise(r=>setTimeout(r,300));
    r.did2=window.__did;r.act2=window.__act;const kept=ld(NCK(),[]).find(n=>n.t=='Backup done');r.keptBl=kept?kept.bl||'':'?';
    ncToggle(true);const it=[...document.querySelectorAll('#ncp .nitem')].find(x=>x.querySelector('.nct > .nt > b').textContent=='Backup done');r.centreBtn=!!(it&&it.querySelector('.nbtn'));return r})()`);
  ok('9. the generic button: in the pop-up, its click runs its action (not the pop-up\'s own), the pop-up goes; the pop-up\'s own click runs opt.action; without an id it is not kept in the centre',
    g.btn == 'Open the folder' && !g.why && g.did == 1 && g.act == 0 && g.gone && !g.ncp && g.did2 == 1 && g.act2 == 1 && g.keptBl === '' && !g.centreBtn && POWER.length == 1, g);
  ok('10. no page errors', errs.length == 0, errs);
  await b.close(); srv.close();
  const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
