// 1.6.4 (docs/plan-1.6.4.md Part 4, item 5; built by Claude in Freebuff's place): Security Settings › Drive encryption's "Unlock with the
// TPM and a PIN" (desktop/fde64.js fdeTpmRows, fdePinDlg, fdePinOffDlg) in Chromium, the baseline. A stand-in rudolfd answering as
// rudolfd-fde.inc and rudolfd-fresh.inc do: crypt/status with "tpm" {"chip","pin","state","left"}, POST crypt/tpm-pin {"k","pin"} and POST
// crypt/tpm-off {"k"} (each refused without the one-time permission for itself), 400 for Secure Boot off with the helper's words. Every
// request's address and body are kept, to check that no key or PIN is ever in an address.   node tpmpin164pg_t.js [CHROME]    (port 8776)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8776;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const PASS = 'correct horse battery', REC = '123456-234567-345678-456789-567890-678901-789012-890123', PIN = '20261211', PIN2 = '7351904';
const SBOFF = "Secure Boot is off: the TPM's PIN is sealed to Secure Boot's measurements (PCR 7), which mean nothing without it. Turn Secure Boot on first.";
let TPM = {chip: true, pin: false, state: 'none', left: -1}, SB = true;
const grants = {}, log = [], urls = [];
const who = k => k === PASS ? 'PASS' : k === REC ? 'REC' : JSON.stringify(k);
const api = (a, qs, m, body, hd) => {
  let b = {}; try { b = JSON.parse(body || '{}') } catch (e) {}
  const fresh = name => { const g = hd['x-rudolf-fresh'], was = g && grants[g]; if (g) delete grants[g]; return was == name };
  if (a == 'fresh/switch') return [200, {ok: true, on: true}];
  if (a == 'fresh/grant' && m == 'POST') { const f = new URLSearchParams(qs).get('for'); log.push('grant ' + f);
    if (b.n != 'Ann' || b.p != 'sesame') return [403, {ok: false, error: 'Wrong password.'}];
    const g = crypto.randomBytes(16).toString('hex'); grants[g] = f; return [200, {ok: true, grant: g, for: f, ttl: 120}] }
  if (a == 'crypt/status') return [200, {ok: true, encrypted: true, part: 'nvme0n1p3', tpm: TPM}];
  if (a == 'crypt/tpm-pin' && m == 'POST') { const f = fresh('crypt/tpm-pin'); log.push(`tpm-pin k=${who(b.k)} pin=${b.pin === PIN ? 'PIN' : b.pin === PIN2 ? 'PIN2' : JSON.stringify(b.pin)} ${f ? 'with crypt/tpm-pin' : 'without'}`);
    if (!f) return [403, {ok: false, error: 'An administrator must allow this first.', fresh: 'crypt/tpm-pin', why: "Unlock Rudolf OS's encrypted drive with the TPM and a PIN"}];
    if (!/^[0-9]{6,12}$/.test(b.pin || '')) return [400, {ok: false, error: 'A PIN is 6 to 12 digits.'}];
    if (!SB) return [400, {ok: false, error: SBOFF}];
    if (b.k !== PASS && b.k !== REC) return [403, {ok: false, error: 'That key does not open it.'}];
    TPM = {chip: true, pin: true, state: 'ok', left: 31}; return [200, {ok: true, message: 'set'}] }
  if (a == 'crypt/tpm-off' && m == 'POST') { const f = fresh('crypt/tpm-off'); log.push(`tpm-off k=${who(b.k)} ${f ? 'with crypt/tpm-off' : 'without'}`);
    if (!f) return [403, {ok: false, error: 'An administrator must allow this first.', fresh: 'crypt/tpm-off', why: "Stop unlocking Rudolf OS's encrypted drive with the TPM and a PIN"}];
    if (b.k !== PASS && b.k !== REC) return [403, {ok: false, error: 'That key does not open it.'}];
    TPM = {chip: true, pin: false, state: 'none', left: -1}; return [200, {ok: true, message: 'off'}] }
  if (a == 'info') return [200, {ok: true, live: false, boot: 'uefi', recovery: false}];
  if (a == 'secureboot/status') return [200, {ok: true, efi: true, on: SB, lockdown: 'none [integrity] confidentiality'}];
  return [200, {ok: true}] };
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  let body = ''; q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
      urls.push(q.url); const [st, j] = api(u.slice(5), qs || '', q.method, body, q.headers); s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(j)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = [], tt = []; p.on('pageerror', e => { if (/fde|secPanel|elevate|settings/.test((e.stack || '') + e.message)) errs.push(e.message) });
  p.on('console', m => { if (/TrustedHTML|Trusted Type/i.test(m.text())) tt.push(m.text()) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof fdePinDlg == 'function' && typeof settings == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  const as = n => q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});ACCTS=[{n:'Ann',r:'admin',h:'x'},{n:'Ben',r:'user',h:'y'}];USER=ACCTS[${n == 'Ben' ? 1 : 0}];pwCheck=async(a,pw)=>a.n=='Ann'&&pw=='sesame';window.__elevTrust=0;return 1})()`);
  const open = async () => { await q(`(()=>{if(window.SW&&SW.el&&document.body.contains(SW.el)){SW._ok=1;SW.close()}settings('sec');return 1})()`); await wait(900) };
  const modal = () => q("!!document.querySelector('.rmodal .ep')"), prompt = () => q("document.querySelector('.rmodal .ep')?.closest('.rmodal').querySelector('.rmr')?.textContent||''");
  const answer = async pw => { await p.waitForSelector('.rmodal .ep', {timeout: 8000}); await p.type('.rmodal .ep', pw); await p.keyboard.press('Enter') };
  const until = async (f, ms) => { for (let i = 0; i < ms / 100; i++) { if (await f()) return true; await wait(100) } return false };
  const win = t => q(`(()=>{const w=[...document.querySelectorAll('.win')].find(w=>w.querySelector('.t')&&w.querySelector('.t').textContent==${JSON.stringify(t)});return w?{text:w.querySelector('.body').innerText}:null})()`);
  const inW = (t, sel) => `[...document.querySelectorAll('.win')].find(w=>w.querySelector('.t')&&w.querySelector('.t').textContent==${JSON.stringify(t)})?.querySelector(${JSON.stringify(sel)})`;
  const click = (t, sel) => q(`(()=>{const e=${inW(t, sel)};if(!e)return 0;e.click();return 1})()`);
  const fill = (t, sel, v) => q(`(()=>{const e=${inW(t, sel)};if(!e)return 0;e.value=${JSON.stringify(v)};return 1})()`);
  const val = (t, sel) => q(`(()=>{const e=${inW(t, sel)};return e?e.value:null})()`);
  const txt = (t, sel) => q(`(()=>{const e=${inW(t, sel)};return e?e.textContent:null})()`);
  const closeW = t => q(`(()=>{const w=wins.find(w=>w.el.querySelector('.t')&&w.el.querySelector('.t').textContent==${JSON.stringify(t)});if(!w)return 'none';w.close();return document.body.contains(w.el)?'open':'closed'})()`);
  const rows = () => q("(()=>{const b=document.querySelector('.fde64'),d=b&&b.querySelector('.fdetpm');if(!d)return null;return {h:d.querySelector('.fdetpmh').textContent,l:[...d.querySelectorAll('.fdetpml>div')].map(x=>x.textContent+(x.style.color?' (grey)':'')),btn:[...d.querySelectorAll('.rmrow button')].map(x=>x.textContent+(x.disabled?' (off)':'')),last:b.lastElementChild==d,afterPass:!!d.previousElementSibling&&d.previousElementSibling.classList.contains('rmrow')&&!!d.previousElementSibling.querySelector('.fdepass')}})()");
  const keyless = () => urls.every(u => !u.includes(PASS.split(' ')[0]) && !u.includes(PIN) && !u.includes(PIN2) && !u.includes(REC.slice(0, 6)));

  await as('Ann'); await open(); await p.waitForSelector('.fde64 .fdetpm', {timeout: 8000});
  let r = await rows();
  ok('1. Security › Drive encryption, a TPM that answers and no PIN: "Unlock with the TPM and a PIN" under the passphrase\'s buttons; Off, what it does (grey), Set a PIN…',
    r && r.h == 'Unlock with the TPM and a PIN' && r.afterPass && r.last && r.l[0] == 'Off: the passphrase is asked at every start.' && /PIN of 6 to 12 digits.*Secure Boot's settings and keys.*recovery key still open it\. \(grey\)$/.test(r.l[1]) && r.btn.join('|') == 'Set a PIN…', r);
  TPM = {chip: false, pin: false, state: 'nochip', left: -1}; await open(); await until(() => q("/^On:/.test(document.querySelector('.fde64 .fdet')?.textContent||'')"), 4000); await wait(300);
  ok('2. no TPM that answers and no PIN: no row (the passphrase\'s buttons as before)', !(await rows()) && (await q("document.querySelectorAll('.fde64 .rmrow button').length")) == 2);
  TPM = null; await open(); await until(() => q("/^On:/.test(document.querySelector('.fde64 .fdet')?.textContent||'')"), 4000); await wait(300);
  ok('3. crypt/status without "tpm" (null, or an older rudolfd): no row', !(await rows()));
  TPM = {chip: true, pin: false, state: 'none', left: -1}; await open(); await p.waitForSelector('.fde64 .fdetpm .fdepin', {timeout: 8000});
  const SW_ = 'Set a PIN';
  await q("document.querySelector('.fde64 .fdepin').click()"); await until(() => win(SW_), 3000); log.length = 0; urls.length = 0;
  let w = await win(SW_);
  ok('4. Set a PIN…: its window, the passphrase or the recovery key, the PIN twice (numeric, at most 12), what it is said; nothing asked or sent yet',
    w && /only while Secure Boot's settings and keys stay as they are now/.test(w.text) && /6 to 12 digits/.test(w.text) && (await q(`(()=>{const a=${inW(SW_, '.fdecur')},b=${inW(SW_, '.fdepin1')},c=${inW(SW_, '.fdepin2')};return a.type=='password'&&b.type=='password'&&c.type=='password'&&b.inputMode=='numeric'&&b.maxLength==12&&c.maxLength==12})()`)) && log.length == 0, w);
  await fill(SW_, '.fdecur', PASS); await fill(SW_, '.fdepin1', '12345'); await fill(SW_, '.fdepin2', '12345'); await click(SW_, '.fdego'); await wait(250); const m5 = await txt(SW_, '.fdem');
  await fill(SW_, '.fdepin1', '12ab5678'); await fill(SW_, '.fdepin2', '12ab5678'); await click(SW_, '.fdego'); await wait(250); const m5b = await txt(SW_, '.fdem');
  await fill(SW_, '.fdepin1', PIN); await fill(SW_, '.fdepin2', PIN2); await click(SW_, '.fdego'); await wait(250); const m5c = await txt(SW_, '.fdem');
  ok('5. a PIN of 5 digits, one with letters, two that differ: each said ("A PIN is 6 to 12 digits.", "not the same"), nothing asked or sent',
    m5 == 'A PIN is 6 to 12 digits.' && m5b == 'A PIN is 6 to 12 digits.' && /two PINs are not the same/.test(m5c) && (await val(SW_, '.fdepin2')) === '' && !(await modal()) && log.length == 0, [m5, m5b, m5c, log]);
  SB = false; await fill(SW_, '.fdepin2', PIN); await click(SW_, '.fdego'); await until(modal, 3000); const t6 = await prompt(); await answer('sesame'); await until(() => txt(SW_, '.fdem').then(x => /Secure Boot/.test(x || '')), 4000);
  const m6 = await txt(SW_, '.fdem');
  ok('6. the administrator asked for this very request; Secure Boot off: rudolfd\'s 400 said as it is, the window kept, the key field cleared',
    /Unlock Rudolf OS's encrypted drive with the TPM and a PIN/.test(t6) && m6 == SBOFF && log.join('|') == 'grant crypt/tpm-pin|tpm-pin k=PASS pin=PIN with crypt/tpm-pin' && (await val(SW_, '.fdecur')) === '' && !!(await win(SW_)), [t6, m6, log]);
  SB = true; log.length = 0; await fill(SW_, '.fdecur', 'not the passphrase'); await click(SW_, '.fdego'); await until(modal, 3000); await answer('sesame'); await until(() => txt(SW_, '.fdem').then(x => /does not open/.test(x || '')), 4000);
  const m7 = await txt(SW_, '.fdem');
  ok('7. a key that does not open it: "does not open the disk. Nothing was changed.", the window kept, still no PIN', /does not open the disk\. Nothing was changed\./.test(m7) && (await val(SW_, '.fdecur')) === '' && TPM.pin === false && log.join('|') == 'grant crypt/tpm-pin|tpm-pin k="not the passphrase" pin=PIN with crypt/tpm-pin', [m7, log]);
  log.length = 0; await fill(SW_, '.fdecur', REC); await click(SW_, '.fdego'); await until(modal, 3000); await answer('sesame'); await until(async () => !(await win(SW_)), 4000); await until(() => rows().then(x => x && /^On:/.test(x.l[0])), 4000);
  r = await rows(); const nn = await q("[...document.querySelectorAll('.ntf,.notif,.toast')].map(x=>x.textContent).join(' | ')");
  ok('8. the recovery key and the PIN: crypt/tpm-pin with {"k","pin"} in its body and the permission; the window closed; the row drawn again: On, the tries left (grey), Change the PIN…, Stop using the PIN…',
    log.join('|') == 'grant crypt/tpm-pin|tpm-pin k=REC pin=PIN with crypt/tpm-pin' && r.l[0] == 'On: the PIN is asked at every start. The passphrase and the recovery key still open the disk.' && r.l[1] == 'Wrong PINs the TPM still takes before it stops for a while: 31. (grey)' && r.btn.join('|') == 'Change the PIN…|Stop using the PIN…', [log, r, nn]);
  ok('9. no key and no PIN in any address', keyless(), urls);
  // Change the PIN…: the same window, its own title
  await q("document.querySelector('.fde64 .fdepin').click()"); await until(() => win('Change the PIN'), 3000); w = await win('Change the PIN');
  ok('10. Change the PIN…: the same window titled "Change the PIN", its button "Change"', w && (await txt('Change the PIN', '.fdego')) == 'Change', w); await closeW('Change the PIN');
  // the TPM's other states
  TPM = {chip: true, pin: true, state: 'changed', left: 31}; await open(); await until(() => rows().then(x => x && /Secure Boot changed/.test(x.l[0])), 4000); r = await rows();
  ok('11. "changed": "Secure Boot changed since the PIN was set: the PIN is not used until it is set again", Set the PIN again…, Stop using the PIN…', /^Secure Boot changed since the PIN was set: the PIN is not used until it is set again\./.test(r.l[0]) && r.l.length == 1 && r.btn.join('|') == 'Set the PIN again…|Stop using the PIN…', r);
  await q("document.querySelector('.fde64 .fdepin').click()"); await until(() => win('Set the PIN again'), 3000); w = await win('Set the PIN again');
  ok('12. ...Set the PIN again… opens "Set the PIN again", saying it is sealed to Secure Boot as it is now', w && /Secure Boot changed since the PIN was set\. Setting it again seals it to Secure Boot as it is now/.test(w.text), w); await closeW('Set the PIN again');
  TPM = {chip: true, pin: true, state: 'locked', left: 0}; await open(); await until(() => rows().then(x => x && /not taking PINs/.test(x.l[0])), 4000); r = await rows();
  ok('13. "locked": the TPM is not taking PINs for a while; only Stop using the PIN…', /^The TPM is not taking PINs for a while/.test(r.l[0]) && r.btn.join('|') == 'Stop using the PIN…', r);
  TPM = {chip: true, pin: true, state: 'unbound', left: 31}; await open(); await until(() => rows().then(x => x && /not tied to Secure Boot/.test(x.l[0])), 4000); r = await rows();
  ok('13b. "unbound" (1.6.5: the TPM holds no SHA-256 measurement of Secure Boot): On, but not tied to it, said with what to do; only Stop using the PIN…', /^On, but not tied to Secure Boot: this computer's TPM holds no SHA-256 measurement of it/.test(r.l[0]) && /recovery key still open the disk\..*SHA-256.*set the PIN again\. \(grey\)$/.test(r.l[1]) && r.l.length == 2 && r.btn.join('|') == 'Stop using the PIN…', r);
  TPM = {chip: false, pin: true, state: 'nochip', left: -1}; await open(); await until(() => rows().then(x => x && /does not answer/.test(x.l[0])), 4000); r = await rows();
  ok('14. a PIN set but no TPM answering: said, Stop using the PIN… kept', /^The TPM does not answer/.test(r.l[0]) && r.btn.join('|') == 'Stop using the PIN…', r);
  // Stop using the PIN…
  TPM = {chip: true, pin: true, state: 'ok', left: 31}; await open(); await until(() => rows().then(x => x && /^On:/.test(x.l[0])), 4000);
  const OW = 'Stop using the PIN'; await q("document.querySelector('.fde64 .fdepinoff').click()"); await until(() => win(OW), 3000); log.length = 0; urls.length = 0;
  await click(OW, '.fdego'); await wait(250); const m15 = await txt(OW, '.fdem');
  await fill(OW, '.fdecur', PASS); await click(OW, '.fdego'); await until(modal, 3000); const t15 = await prompt(); await answer('sesame'); await until(async () => !(await win(OW)), 4000);
  await until(() => rows().then(x => x && /^Off:/.test(x.l[0])), 4000); r = await rows();
  ok('15. Stop using the PIN…: an empty field said; then the administrator for crypt/tpm-off, {"k"} in its body; the window closed, the row back to Off with Set a PIN…',
    /Type the passphrase, or the recovery key/.test(m15) && /Stop unlocking Rudolf OS's encrypted drive with the TPM and a PIN/.test(t15) && log.join('|') == 'grant crypt/tpm-off|tpm-off k=PASS with crypt/tpm-off' && r.btn.join('|') == 'Set a PIN…' && keyless(), [m15, t15, log, r, urls]);
  // a standard account
  TPM = {chip: true, pin: true, state: 'ok', left: 31}; await as('Ben'); await open(); await until(() => rows().then(x => !!x), 4000); r = await rows();
  log.length = 0; await q("(()=>{fdePinDlg('set');fdePinOffDlg();return 1})()"); await wait(400);
  ok('16. a standard account: the row shown, its buttons greyed; the windows refuse to open even when called', r.btn.join('|') == 'Change the PIN… (off)|Stop using the PIN… (off)' && !(await win('Set a PIN')) && !(await win(OW)) && log.length == 0, r);
  await as('Ann');
  // the native Settings' page of one action (oneapp59.js do-storgo: fdepin set|change|again, fdepinoff)
  { const src = fs.readFileSync(path.join(__dirname, '../../../desktop/oneapp59.js'), 'utf8'), mm = /fdepin:\(\)=>(\/.*?\/)\.test\(p\)/.exec(src);
    const rx = mm ? eval(mm[1]) : null, re = ['set', 'change', 'again', 'off', 'set;x', ''].map(s => !!(rx && rx.test(s)));
    ok('17. (the native Settings\' "storgo fdepin", oneapp59.js: set, change and again read; anything else refused; fdepinoff there too)', JSON.stringify(re) == '[true,true,true,false,false,false]' && /fdepinoff:\(\)=>typeof fdePinOffDlg=='function'&&fdePinOffDlg\(\)/.test(src), re) }
  ok('18. no page errors, no Trusted Types reports', errs.length == 0 && tt.length == 0, [errs, tt]);
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
