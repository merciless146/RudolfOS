// 1.6.4 (docs/plan-1.6.4.md Part 4, items 1 and 3; Part 5, item 4): the pages of full-disk encryption (desktop/fde64.js), on Standard and
// Lite. A stand-in rudolfd answering as rudolfd-fde.inc and rudolfd-fresh.inc do: install?…&encrypt=1 {"k"} (refused without the one-time
// permission for "install"), install/recovery-key, install/recovery-test?disk=, crypt/status, crypt/passphrase (refused without the
// permission for "crypt/passphrase"), crypt/test-recovery. Every request's address and body are kept, to check that no key is ever in an
// address and each goes only where it should.   node fde164pg_t.js [CHROME]        (port 8774)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8774;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const PASS = 'correct horse battery', NEWP = 'staple paper clip 42', REC = '123456-234567-345678-456789-567890-678901-789012-890123';
let ENC = true, OLD = false, JOB = {ok: true, running: false, status: -1, log: '', name: ''}, polls = 0, JOBEND = 0, CUR = PASS, KEYWAIT = false;
const grants = {}, log = [], urls = [];
const api = (a, qs, m, body, hd) => {
  const Q = new URLSearchParams(qs); let b = {}; try { b = JSON.parse(body || '{}') } catch (e) {}
  const fresh = name => { const g = hd['x-rudolf-fresh'], was = g && grants[g]; if (g) delete grants[g]; return was == name };
  if (a == 'fresh/switch') return [200, {ok: true, on: true}];
  if (a == 'fresh/grant' && m == 'POST') { const f = Q.get('for'); log.push('grant ' + f);
    if (b.n != 'Ann' || b.p != 'sesame') return [403, {ok: false, error: 'Wrong password.'}];
    const g = crypto.randomBytes(16).toString('hex'); grants[g] = f; return [200, {ok: true, grant: g, for: f, ttl: 120}] }
  if (a == 'install' && m == 'POST') { const f = fresh('install'); log.push(`install disk=${Q.get('disk')} confirm=${Q.get('confirm')} encrypt=${Q.get('encrypt')} k=${b.k === PASS ? 'PASS' : JSON.stringify(b.k)} ${f ? 'with install' : 'without'}`);
    if (!f) return [403, {ok: false, error: 'An administrator must allow this first.', fresh: 'install', why: 'Install Rudolf OS'}];
    if (Q.get('encrypt') == '1' && (!b.k || b.k.length < 8)) return [400, {ok: false, error: 'The passphrase is too short: at least 8 characters.'}];
    JOB = {ok: true, running: true, status: -1, log: 'Writing the system…\n', name: 'install'}; polls = 0; KEYWAIT = true; return [200, {ok: true, message: 'installing'}] }
  if (a == 'job') { if (JOB.running && ++polls >= 3) JOB = JOBEND ? {ok: true, running: false, status: JOBEND, log: 'Writing the system…\ninstall: the drive could not be written.\n', name: 'install'} : {ok: true, running: false, status: 0, log: 'Writing the system…\nEncrypted RUDOLFDATA made.\nInstalled.\n', name: 'install'}; return [200, JOB] }
  if (a == 'install/recovery-key' && m == 'POST') { log.push('recovery-key'); return KEYWAIT ? [200, {ok: true, key: REC}] : [404, {ok: false, error: 'No recovery key is waiting to be shown.'}] }
  if (a == 'install/recovery-test' && m == 'POST') { log.push(`recovery-test disk=${Q.get('disk')} k=${b.k === REC ? 'REC' : JSON.stringify(b.k)}`);
    if (b.k !== REC) return [403, {ok: false, error: 'That key does not open it.'}]; KEYWAIT = false; return [200, {ok: true, message: 'it opens it'}] }
  if (a == 'crypt/status') return OLD ? [404, {ok: false, error: 'unknown request'}] : [200, {ok: true, encrypted: ENC, part: ENC ? 'nvme0n1p3' : ''}];
  if (a == 'crypt/passphrase' && m == 'POST') { const f = fresh('crypt/passphrase'); log.push(`passphrase k=${b.k === CUR ? 'CUR' : b.k === REC ? 'REC' : JSON.stringify(b.k)} new=${b.new === NEWP ? 'NEWP' : JSON.stringify(b.new)} ${f ? 'with crypt/passphrase' : 'without'}`);
    if (!f) return [403, {ok: false, error: 'An administrator must allow this first.', fresh: 'crypt/passphrase', why: "Change the passphrase of Rudolf OS's encrypted drive"}];
    if (b.k !== CUR && b.k !== REC) return [403, {ok: false, error: 'That key does not open it.'}]; CUR = b.new; return [200, {ok: true, message: 'changed'}] }
  if (a == 'crypt/test-recovery' && m == 'POST') { log.push(`test-recovery k=${b.k === REC ? 'REC' : JSON.stringify(b.k)}`); return b.k === REC ? [200, {ok: true, message: 'it opens it'}] : [403, {ok: false, error: 'That key does not open it.'}] }
  if (a == 'info') return [200, {ok: true, live: true, media: 'usb', mediaDev: '/dev/sdb1', boot: 'uefi', recovery: false}];
  if (a == 'disks') return [200, {ok: true, disks: [{name: 'nvme0n1', model: 'Test SSD', bytes: 256e9, removable: false, partitions: []}, {name: 'sdb', model: 'USB', bytes: 16e9, removable: true, partitions: [{name: 'sdb1', fs: 'iso9660', label: 'RUDOLF', mount: '/live/media'}]}]}];
  if (a == 'install/images') return [200, {ok: true, images: []}];
  if (a == 'check') return [200, {ok: true, result: ''}];
  if (a == 'secureboot/status') return [200, {ok: true, efi: true, on: true, lockdown: 'none [integrity] confidentiality'}];
  return [200, {ok: true}] };
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  let body = ''; q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"usb",live:1,recovery:0};</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
      urls.push(q.url); const [st, j] = api(u.slice(5), qs || '', q.method, body, q.headers); s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(j)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = [], tt = []; p.on('pageerror', e => { if (/fde|secPanel|updPanel|elevate|settings/.test((e.stack || '') + e.message)) errs.push(e.message) });
  p.on('console', m => { if (/TrustedHTML|Trusted Type/i.test(m.text())) tt.push(m.text()) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof fdeInstall == 'function' && typeof settings == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  const as = who => q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x'},{n:'Ben',r:'user',h:'y'}];USER=ACCTS[${who == 'Ben' ? 1 : 0}];pwCheck=async(a,pw)=>a.n=='Ann'&&pw=='sesame';window.__bs=[];bringStep=async k=>{__bs.push(k.name);return true};return 1})()`);
  const open = async k => { await q(`(()=>{document.querySelectorAll('.win').forEach(w=>{});if(window.SW&&SW.el&&document.body.contains(SW.el)){SW._ok=1;SW.close()}settings('${k}');return 1})()`); await wait(900) };
  const modal = () => q("!!document.querySelector('.rmodal .ep')"), prompt = () => q("document.querySelector('.rmodal .ep')?.closest('.rmodal').querySelector('.rmr')?.textContent||''");   /* (the administrator's prompt: not the live system's own notice, which may come meanwhile) */
  const answer = async pw => { await p.waitForSelector('.rmodal .ep', {timeout: 8000}); await p.type('.rmodal .ep', pw); await p.keyboard.press('Enter') };
  const until = async (f, ms) => { for (let i = 0; i < ms / 100; i++) { if (await f()) return true; await wait(100) } return false };
  const win = t => q(`(()=>{const w=[...document.querySelectorAll('.win')].find(w=>w.querySelector('.t')&&w.querySelector('.t').textContent==${JSON.stringify(t)});return w?{text:w.querySelector('.body').innerText}:null})()`);
  const inW = (t, sel) => `[...document.querySelectorAll('.win')].find(w=>w.querySelector('.t')&&w.querySelector('.t').textContent==${JSON.stringify(t)})?.querySelector(${JSON.stringify(sel)})`;
  const click = (t, sel) => q(`(()=>{const e=${inW(t, sel)};if(!e)return 0;e.click();return 1})()`);
  const fill = (t, sel, v) => q(`(()=>{const e=${inW(t, sel)};if(!e)return 0;e.value=${JSON.stringify(v)};return 1})()`);
  const val = (t, sel) => q(`(()=>{const e=${inW(t, sel)};return e?e.value:null})()`);
  const txt = (t, sel) => q(`(()=>{const e=${inW(t, sel)};return e?e.textContent:null})()`);
  const closeW = t => q(`(()=>{const w=wins.find(w=>w.el.querySelector('.t')&&w.el.querySelector('.t').textContent==${JSON.stringify(t)});if(!w)return 'none';w.close();return document.body.contains(w.el)?'open':'closed'})()`);
  const forceClose = t => q(`(()=>{const w=wins.find(w=>w.el.querySelector('.t')&&w.el.querySelector('.t').textContent==${JSON.stringify(t)});if(w){w._ok=1;w.onclose=null;w.close()}return 1})()`);
  const IW = 'Install Rudolf OS, encrypted';

  // ---- Update and recovery: the choice
  await as('Ann'); await open('upd'); await p.waitForSelector('.fde64i .fdeck', {timeout: 8000}); await until(() => q("document.querySelectorAll('.dsk .acr').length>0"), 6000);
  let r = await q("(()=>{const b=document.querySelector('.fde64i'),c=b.querySelector('.fdeck'),h=b.previousElementSibling;return {l:b.querySelector('.r2>label').textContent,ck:c.parentElement.textContent.trim(),on:c.checked,w:b.querySelector('.fdew').textContent,after:h&&h.previousElementSibling&&h.previousElementSibling.textContent}})()");
  ok('1. Install Rudolf OS on this computer: "Encryption", "Encrypt the whole disk", off by default, under the section\'s first line', r.l == 'Encryption' && r.ck == 'Encrypt the whole disk' && !r.on && r.after == 'Install Rudolf OS on this computer', r);
  ok('2. ...with what it protects and what it costs under it (a passphrase at every start; both lost, nobody can read the files)', /every account's folder/.test(r.w) && /passphrase at every start/.test(r.w) && /nobody can read the files again/.test(r.w), r.w);
  // unticked: the plain install, as before
  log.length = 0; await q("(()=>{[...document.querySelectorAll('.dsk .acr')][0].lastChild.click();return 1})()"); await until(modal, 3000); const t3 = await prompt();
  ok('3. unticked, Install here…: the plain install\'s prompt, no encrypted window', /Install Rudolf OS on nvme0n1/.test(t3) && !(await win(IW)), t3);
  await q("document.querySelector('.rmodal .ep').closest('.rmodal').querySelector('.en').click()"); await wait(400);
  // ticked
  await q("(()=>{const c=document.querySelector('.fde64i .fdeck');c.click();return c.checked})()"); log.length = 0; urls.length = 0;
  await q("(()=>{[...document.querySelectorAll('.dsk .acr')][0].lastChild.click();return 1})()"); await until(() => win(IW), 4000); let w = await win(IW);
  ok('4. ticked, Install here…: the window "Install Rudolf OS, encrypted": the drive erased said, the passphrase twice; nothing asked or sent yet', w && /All partitions and files on nvme0n1 \(Test SSD, .*\) will be destroyed and replaced by Rudolf OS, encrypted\./.test(w.text) && /Passphrase/.test(w.text) && /Again/.test(w.text) && !(await modal()) && log.length == 0 && !urls.some(u => /install\?|crypt/.test(u)), [w, log]);
  await fill(IW, '.fdep1', 'short'); await fill(IW, '.fdep2', 'short'); await click(IW, '.fdego'); await wait(300); const m5 = await txt(IW, '.fdem');
  await fill(IW, '.fdep1', PASS); await fill(IW, '.fdep2', PASS + 'x'); await click(IW, '.fdego'); await wait(300); const m5b = await txt(IW, '.fdem');
  ok('5. a passphrase under 8 characters, or two that differ: said, nothing asked or sent', /too short: at least 8/.test(m5) && /not the same/.test(m5b) && !(await modal()) && log.length == 0, [m5, m5b, log]);
  await fill(IW, '.fdep2', PASS); await click(IW, '.fdego'); await until(modal, 3000); const t6 = await prompt();
  ok('6. the passphrases the same: the administrator asked first (the install\'s own reason), nothing sent yet', /Install Rudolf OS on nvme0n1 \(Test SSD, .*\)\. EVERYTHING on this disk will be erased\./.test(t6) && log.length == 0, [t6, log]);
  await answer('sesame'); await until(() => log.some(x => /^install /.test(x)), 5000); await wait(300);
  ok('7. ...then Bring your files\' offer, and install?disk=nvme0n1&confirm=nvme0n1&encrypt=1 with the passphrase in the body and the permission for "install"', JSON.stringify(await q('__bs')) == '["nvme0n1"]' && log.join('|') == 'grant install|install disk=nvme0n1 confirm=nvme0n1 encrypt=1 k=PASS with install', log);
  ok('8. ...the passphrase in no address, and cleared from both fields', !urls.some(u => u.includes(encodeURIComponent(PASS)) || u.includes(PASS) || u.includes('correct')) && (await val(IW, '.fdep1')) === '' && (await val(IW, '.fdep2')) === '', [urls.filter(u => /install/.test(u)), await val(IW, '.fdep1')]);
  const c9 = await closeW(IW); const n9 = await q("[...document.querySelectorAll('.ntoast')].map(e=>e.textContent).join('|')");
  ok('9. while the job runs the window does not close (it says it shows the recovery key at the end)', c9 == 'open' && /shows the recovery key when it ends/.test(n9), [c9, n9]);
  // the recovery key
  await until(async () => /Your recovery key/.test((await win(IW) || {}).text || ''), 8000); w = await win(IW); const k10 = await txt(IW, '.fdekey');
  ok('10. the job ended: the recovery key shown (install/recovery-key), "write it down", kept off this computer', k10 == REC && /Write this key down now and keep it somewhere other than this computer/.test(w.text) && log.filter(x => x == 'recovery-key').length == 1, [k10, w && w.text, log]);
  const c11 = await closeW(IW); const s11 = await q("document.querySelector('.sdlg h3')?.textContent||''");
  ok('11. closed with the key not checked: asked first ("The recovery key is not checked"), kept open on "Keep it open"', c11 == 'open' && s11 == 'The recovery key is not checked', [c11, s11]);
  await q("(()=>{const b=[...document.querySelectorAll('.sdlg button')].find(b=>b.textContent=='Keep it open');b&&b.click();return 1})()"); await wait(300);
  await click(IW, '.fdenext'); await until(() => q(`!!(${inW(IW, '.fderk')})`), 3000);
  ok('12. "I have written it down": the key no longer shown, a field to type it back', !(await txt(IW, '.fdekey')) && (await val(IW, '.fderk')) === '', await win(IW));
  log.length = 0; await fill(IW, '.fderk', '111111-222222'); await click(IW, '.fdecheck'); await until(() => txt(IW, '.fdem').then(x => !!x), 3000); const m13 = await txt(IW, '.fdem');
  ok('13. a wrong key typed back: install/recovery-test?disk=nvme0n1 says no; "That is not the recovery key shown"', /That is not the recovery key shown/.test(m13) && log.join('|') == 'recovery-test disk=nvme0n1 k="111111-222222"', [m13, log]);
  log.length = 0; await click(IW, '.fdeagain'); await until(() => txt(IW, '.fdekey').then(x => x == REC), 3000);
  ok('14. "Show it again": the key shown again (rudolfd keeps it until it has been typed back once)', (await txt(IW, '.fdekey')) == REC && log.join('|') == 'recovery-key', log);
  await click(IW, '.fdenext'); await until(() => q(`!!(${inW(IW, '.fderk')})`), 3000); log.length = 0; await fill(IW, '.fderk', ' ' + REC + ' '); await click(IW, '.fdecheck');
  await until(async () => /Rudolf OS is installed/.test((await win(IW) || {}).text || ''), 4000); w = await win(IW); const row = await q("[...document.querySelectorAll('.dsk .acr')][0].firstChild.textContent");
  ok('15. the right key: install/recovery-test with it in the body; "✓ The recovery key opens the disk", the last page (Later, Restart now), the drive\'s row says it is installed', log.join('|') == 'recovery-test disk=nvme0n1 k=REC' && /✓ The recovery key opens the disk/.test(w.text) && /Restart now/.test(w.text) && / — Rudolf OS installed$/.test(row) && !urls.some(u => u.includes(REC)), [log, w, row]);
  ok('16. ...and then it closes without asking', (await closeW(IW)) == 'closed');
  // a job that fails: said, no recovery key asked for
  JOBEND = 1; log.length = 0; await q("fdeInstall('nvme0n1','')"); await until(() => win(IW), 3000); await fill(IW, '.fdep1', PASS); await fill(IW, '.fdep2', PASS); await click(IW, '.fdego'); await until(modal, 3000); await answer('sesame');
  await until(async () => !!(await txt(IW, '.fdem')), 9000); const m17 = await txt(IW, '.fdem');
  ok('17. the install failed: its last line said in the window, no recovery key asked for, the window closes', /the drive could not be written/.test(m17) && !log.includes('recovery-key') && (await closeW(IW)) == 'closed', [m17, log]);
  JOBEND = 0;
  // ---- Security Settings › Drive encryption
  await open('sec'); await p.waitForSelector('.fde64 .fdet', {timeout: 8000}); await until(() => q("/^On:/.test(document.querySelector('.fde64 .fdet').textContent)"), 4000);
  r = await q("(()=>{const b=document.querySelector('.fde64');return {h:b.querySelector('h4').textContent,t:b.querySelector('.fdet').textContent,l:[...b.querySelectorAll('.fdel>div')].map(d=>d.textContent),btn:[...b.querySelectorAll('.rmrow button')].map(x=>x.textContent+(x.disabled?' (off)':'')),afterV:!!(b.previousElementSibling&&b.previousElementSibling.classList.contains('v50'))}})()");
  ok('18. Security Settings › Drive encryption, after Data encryption: encrypted, what with (Rudolf OS\'s partition, each account\'s folder, the start-up files not), its two buttons',
    r.h == 'Drive encryption' && r.afterV && /^On: Rudolf OS's partition is encrypted/.test(r.t) && r.l[0] == "🔒 Rudolf OS's partition (nvme0n1p3): encrypted (LUKS2)" && /Each account's folder/.test(r.l[1]) && /start-up files/.test(r.l[2]) && r.btn.join('|') == 'Change the passphrase…|Check the recovery key…', r);
  const PW = 'Change the passphrase', RW = 'Check the recovery key';
  await q("document.querySelector('.fde64 .fdepass').click()"); await until(() => win(PW), 3000); log.length = 0; urls.length = 0;
  await fill(PW, '.fdecur', PASS); await fill(PW, '.fden1', NEWP); await fill(PW, '.fden2', NEWP + '!'); await click(PW, '.fdego'); await wait(300); const m19 = await txt(PW, '.fdem');
  ok('19. Change the passphrase…: two new passphrases that differ: said, nothing asked or sent', /not the same/.test(m19) && !(await modal()) && log.length == 0, [m19, log]);
  await fill(PW, '.fden2', NEWP); await click(PW, '.fdego'); await until(modal, 3000); const t20 = await prompt(); await answer('sesame'); await until(() => log.some(x => /^passphrase/.test(x)), 4000); await wait(500);
  ok('20. ...the administrator asked for this very request, then crypt/passphrase with {"k","new"} in its body and the permission; the window closed, said', /Change the passphrase of Rudolf OS's encrypted drive/.test(t20) && log.join('|') == 'grant crypt/passphrase|passphrase k=CUR new=NEWP with crypt/passphrase' && !(await win(PW)) && !urls.some(u => /staple|horse|correct/.test(u)), [t20, log, urls]);
  await q("document.querySelector('.fde64 .fdepass').click()"); await until(() => win(PW), 3000); log.length = 0;
  await fill(PW, '.fdecur', 'not the passphrase'); await fill(PW, '.fden1', 'another one here'); await fill(PW, '.fden2', 'another one here'); await click(PW, '.fdego'); await until(modal, 3000); await answer('sesame'); await until(() => txt(PW, '.fdem').then(x => !!x), 4000);
  const m21 = await txt(PW, '.fdem');
  ok('21. ...a current passphrase that does not open it: "does not open the disk. Nothing was changed.", the window kept, its field cleared', /does not open the disk\. Nothing was changed\./.test(m21) && (await val(PW, '.fdecur')) === '' && CUR == NEWP, [m21, log]);
  await closeW(PW);
  await q("document.querySelector('.fde64 .fderec').click()"); await until(() => win(RW), 3000); log.length = 0;
  await fill(RW, '.fderk', '000000-000000'); await click(RW, '.fdego'); await until(() => txt(RW, '.fdem').then(x => !!x), 3000); const m22 = await txt(RW, '.fdem');
  await fill(RW, '.fderk', REC); await click(RW, '.fdego'); await until(() => txt(RW, '.fdem').then(x => /✓/.test(x)), 3000); const m22b = await txt(RW, '.fdem');
  ok('22. Check the recovery key…: a wrong one "✗ That key does not open it", the right one "✓ It opens Rudolf OS\'s partition"; crypt/test-recovery with it in the body, no permission asked (nothing changed)', /✗ That key does not open it/.test(m22) && /✓ It opens Rudolf OS's partition/.test(m22b) && log.join('|') == 'test-recovery k="000000-000000"|test-recovery k=REC' && (await val(RW, '.fderk')) === '' && !urls.some(u => u.includes(REC)), [m22, m22b, log]);
  await closeW(RW);
  ENC = false; await open('sec'); await until(() => q("/^Off:/.test(document.querySelector('.fde64 .fdet')?.textContent||'')"), 4000);
  r = await q("(()=>{const b=document.querySelector('.fde64');return {t:b.querySelector('.fdet').textContent,l:[...b.querySelectorAll('.fdel>div')].map(d=>d.textContent),btn:b.querySelectorAll('.rmrow button').length}})()");
  ok('23. not encrypted: "Off", each account\'s folder still encrypted, where the whole disk can be encrypted; no buttons', /^Off: Rudolf OS's partition is not encrypted/.test(r.t) && r.l[0] == "○ Rudolf OS's partition: not encrypted" && /Encrypt the whole disk/.test(r.l[2]) && r.btn == 0, r);
  OLD = true; await open('sec'); await until(() => q("(document.querySelector('.fde64 .fdet')?.textContent||'')=='Not available.'"), 4000); OLD = false; ENC = true;
  ok('24. an older rudolfd (no crypt/status): "Not available."', (await q("document.querySelector('.fde64 .fdet').textContent")) == 'Not available.');
  await as('Ben'); await open('sec'); await until(() => q("document.querySelectorAll('.fde64 .rmrow button').length==2"), 4000);
  r = await q("(()=>{const b=document.querySelector('.fde64');return {dis:[...b.querySelectorAll('.rmrow button')].map(x=>x.disabled),note:b.querySelector('.rmrow .msg')?.textContent||''}})()");
  log.length = 0; await q("(()=>{fdePassDlg();fdeRecDlg();return 1})()"); await wait(400);
  ok('25. a standard account: both buttons greyed ("An administrator can change these."); the windows refuse to open even when called', r.dis.every(Boolean) && /An administrator can change these/.test(r.note) && !(await win(PW)) && !(await win(RW)) && log.length == 0, r);
  await as('Ann');
  // ---- the native Settings' page of one action (oneapp59.js do-storgo: fdeinst DISK [IMAGE]): its words read as the window expects
  { const src = fs.readFileSync(path.join(__dirname, '../../../desktop/oneapp59.js'), 'utf8'), mm = /fdeinst:\(\)=>\{const m=(\/.*?\/)\.exec\(p\)/.exec(src);
    const rx = mm ? eval(mm[1]) : null, m = s => { const x = rx && rx.exec(s); return x ? [x[1], x[2] || ''] : null };
    const re = [m('nvme0n1'), m('sda /home/a/Downloads/rudolf os.iso'), m('../x'), m('sda;rm'), m('sda relative.iso')];
    ok('26. (the native Settings\' "storgo fdeinst", oneapp59.js: a drive\'s name and an image\'s path read; anything else refused)', JSON.stringify(re) == JSON.stringify([['nvme0n1', ''], ['sda', '/home/a/Downloads/rudolf os.iso'], null, null, null]), re) }
  ok('27. no page errors, no Trusted Types reports', errs.length == 0 && tt.length == 0, [errs, tt]);
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
