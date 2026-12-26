// 1.6.4 (docs/plan-1.6.4.md Part 5, items 1 and 3; built by Claude in Freebuff's place): the pages of an encrypted Rudolf OS
// partition beside another system, in Chromium (the baseline), with a stand-in rudolfd answering as rudolfd.c's api_grow,
// api_beside and rudolfd-fde.inc do:
//   - Storage and backup › Make Rudolf OS larger… (desktop/grow64.js): crypt/status encrypted, the window asks for "the passphrase
//     or the recovery key" in a password field, sends it as {"k"} beside {"n","p"} (never in the address), clears it; a job ending
//     with status 3 says grow.sh's own words and offers to try again; not encrypted, no field and no "k";
//   - Update and recovery › Install beside… (desktop/beside63.js): "Encrypt Rudolf OS's partition" off by default, the line that
//     RUDOLFBOOT stays unencrypted, the passphrase twice (short, not the same, refused before anything is asked), then
//     install/beside?…&encrypt=1 with {"n","p","k"}; when the job ends the recovery key (install/recovery-key), typed back through
//     install/recovery-test?disk=D&part=N (N the plan's RUDOLFDATA partition), the window asking before it closes until then, and
//     the last page. Unticked, the plain install as before (beside63_t.js).
// Native opens these same windows in its page of one action (storgo grow, storgo beside DISK: grow64_t.js 10, beside63_t.js 9);
// Lite runs the same page (iso/qt/webkit/besidecrypt164_ci.py).
//   node besidecrypt164pg_t.js [CHROME]   (build iso/www/index.html first; port 8794; BESIDECRYPT_SHOTS=DIR keeps two screenshots)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'); const PORT = +process.env.BESIDECRYPT_PORT || 8794;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const STICK = {name: 'sdb', bytes: 32e9, removable: true, model: 'SanDisk', partitions: [{name: 'sdb1', bytes: 9e8, fs: 'iso9660', label: 'RUDOLF_OS', mount: '/live/media'}, {name: 'sdb3', bytes: 3e10, fs: 'ext4', label: 'RUDOLFDATA', mount: '/persist'}]};
const WIN = {name: 'nvme0n1', bytes: 512e9, removable: false, model: 'Samsung 980', partitions: [{name: 'nvme0n1p1', bytes: 1e8, fs: 'vfat', label: ''}, {name: 'nvme0n1p2', bytes: 1.6e7, fs: '', label: ''}, {name: 'nvme0n1p3', bytes: 3e11, fs: 'ntfs', label: 'Windows'}, {name: 'nvme0n1p4', bytes: 6e8, fs: 'ntfs', label: 'Recovery'}]};
const BPLAN = `Install beside the other systems on /dev/nvme0n1: a dry run (nothing is written).
Drive: /dev/nvme0n1, 476.9 GB, GPT, 512-byte sectors.
Rudolf OS can take from 16 GB to 92 GB of it; it takes all of it (--size GB leaves the rest free right after it, to grow into later).
part 5 630784000 631308287 esp RUDOLFBOOT
part 6 631308288 631570431 linux RUDOLFMEDIA
part 7 631570432 826034175 linux RUDOLFDATA
table 0d5356b7:d41e85b2
The plan can be done. Nothing was written.`;
const GPLAN = `part 7 630784000 826034175 190341\nafter 131072\ntable 0d5356b7:d41e85b2\nRudolf OS's partition (RUDOLFDATA, partition 7 of nvme0n1, encrypted) is 185.9 GB.\n128 GB of free space lies right after it: Rudolf OS can grow by up to 128 GB.\nThe plan can be done.`;
const KEY = '12345-67890-13579-24680-11223-34455-66778-89900';
const BADKEY_LOG = "Proving the key before anything is written ...\nThat passphrase or recovery key does not open Rudolf OS's partition. Nothing was changed.\n";
const IP = () => M.posts.filter(x => /^(install|crypt)\//.test(x[0])).length;
const M = {enc: true, status: 0, log: "Growing Rudolf OS's partition ...\nRudolf OS's partition is 225.9 GB now.\n", posts: [], gets: [], keyShown: 0};
const api = (a, qs, m, body) => {
  if (m == 'POST') M.posts.push([a + (qs ? '?' + qs : ''), body]); else M.gets.push(a + (qs ? '?' + qs : ''));
  if (a == 'info') return {ok: true, live: false, persistent: true, media: 'usb', mediaDev: '/dev/sdb1', boot: 'uefi', bootSecure: 1, recovery: false, persistFree: 2.5e11, persistTotal: 3e11};
  if (a == 'disks') return {ok: true, disks: [STICK, WIN]};
  if (a == 'storage' || a == 'storage/measure') return {ok: true, measuring: false, result: {time: Math.floor(Date.now() / 1000), disk: {used: 6e10, total: 2.4e11, free: 1.8e11}, items: {files: 4e9}, accounts: []}};
  if (a == 'install/images') return {ok: true, images: []};
  if (a == 'crypt/status') return {ok: true, encrypted: M.enc, part: M.enc ? 'nvme0n1p7' : ''};
  if (a == 'install/grow-plan') return {ok: true, can: true, plan: GPLAN};
  if (a == 'install/grow') { let j = {}; try { j = JSON.parse(body) } catch (e) {} if (M.enc && !j.k) return {__status: 400, ok: false, error: 'Rudolf OS\'s partition is encrypted: its passphrase or recovery key, on one line, in the body\'s "k"'}; return {ok: true, message: 'growing'} }
  if (a == 'install/beside-plan') return {ok: true, can: true, plan: BPLAN};
  if (a == 'install/beside') { let j = {}; try { j = JSON.parse(body) } catch (e) {} if (/encrypt=1/.test(qs) && (!j.k || j.k.length < 8)) return {__status: 400, ok: false, error: 'The passphrase is too short: at least 8 characters.'}; return {ok: true, message: 'installing'} }
  if (a == 'install/recovery-key') { M.keyShown++; return {ok: true, key: KEY} }
  if (a == 'install/recovery-test') { let j = {}; try { j = JSON.parse(body) } catch (e) {} return j.k == KEY ? {ok: true, message: 'it opens it'} : {__status: 403, ok: false, error: 'the key does not open it'} }
  if (a == 'job') return {ok: true, running: false, status: M.status, log: M.log};
  return {ok: true};
};
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); let body = '';
  q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"usb",live:1,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 800);
    if (u.startsWith('/api/')) { const r = api(u.slice(5), qs || '', q.method, body); s.writeHead(r.__status || 200, {'content-type': 'application/json'}); return s.end(JSON.stringify(r)) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = []; p.on('pageerror', e => /toUpperCase/.test(e.message) || errs.push(String(e.message)));
  const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => typeof settings == 'function' && typeof growDlg == 'function' && typeof besideDlg == 'function' && typeof fdeKeySteps == 'function', null, {timeout: 30000});
  await q(`(()=>{try{svj('bd95setup',1);localStorage.setItem('rudolf.kfAsked','1')}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});document.querySelectorAll('.sdlg,.rmodal').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.__el=[];window.elevate=async(r,o)=>{__el.push(r);return o&&o.cred?{n:'Ann',p:'sesame'}:true};window.__nn=[];const o=notify;notify=function(t,m,op){__nn.push([t,m,op&&op.kind]);return o.apply(this,arguments)};return 1})()`);
  const sdlgClick = t => q(`(()=>{const bt=[...document.querySelectorAll('.sdlg button')].find(x=>x.textContent==${JSON.stringify(t)});bt&&bt.click();return !!bt})()`);
  const GW = "wins.find(w=>w.el.querySelector('.grplan'))";
  const openGrow = async () => { await q("(()=>{document.querySelectorAll('.sdlg').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());settings('stor');return 1})()"); await wait(1500); await q("(()=>{document.querySelector('.sc > .gr64 .gr64go').click();return 1})()"); await wait(900) };

  /* ---------- Part 5, item 1: Make Rudolf OS larger…, encrypted ---------- */
  await openGrow();
  const SH = process.env.BESIDECRYPT_SHOTS; if (SH) await p.screenshot({path: path.join(SH, 'besidecrypt164-grow-chromium.png')});
  const g1 = await q(`(()=>{const W=${GW};if(!W)return null;const k=W.el.querySelector('.grkey'),r=W.el.querySelector('.grkeyr');return {shown:r&&r.style.display!='none',type:k&&k.type,lbl:r&&r.textContent,go:!W.el.querySelector('.grgo').disabled}})()`);
  ok('1. encrypted (crypt/status): the window asks for "Passphrase or recovery key" in a password field, and says why', g1 && g1.shown && g1.type == 'password' && /Passphrase or recovery key/.test(g1.lbl) && /is encrypted: its passphrase, or its recovery key, is needed/.test(g1.lbl) && g1.go && M.gets.includes('crypt/status'), g1);
  const np0 = IP();
  await q(`(()=>{${GW}.el.querySelector('.grgo').click();return 1})()`); await wait(400);
  const g2 = await q(`(()=>{const W=${GW};return {m:W.el.querySelector('.grkm').textContent,d:document.querySelectorAll('.sdlg').length}})()`);
  ok('2. no key typed: said in the window, nothing asked of rudolfd and no question', /Type the passphrase or the recovery key of Rudolf OS's partition\./.test(g2.m) && g2.d == 0 && IP() == np0, g2);
  M.status = 3; M.log = BADKEY_LOG;
  await q(`(()=>{const W=${GW};W.el.querySelector('.grkey').value=' wrong horse ';W.el.querySelector('.grsize').value='40';W.el.querySelector('.grgo').click();return 1})()`); await wait(400);
  await sdlgClick('Make it larger'); await wait(2600);
  const gp = M.posts.filter(x => x[0].startsWith('install/grow?')).pop();
  const g3 = await q(`(()=>{const W=${GW};const k=W.el.querySelector('.grkey'),g=W.el.querySelector('.grgo');return {k:k.value,kd:k.disabled,gd:g.disabled,gt:g.textContent,m:W.el.querySelector('.grkm').textContent,n:__nn.slice(-1)[0]}})()`);
  ok('3. the key sent as {"k"} (a passphrase exactly as typed, its spaces at either end kept) beside the administrator\'s {"n","p"}, never in the address (install/grow?size=40), the field cleared once sent', gp && gp[0] == 'install/grow?size=40' && JSON.parse(gp[1]).k == ' wrong horse ' && JSON.parse(gp[1]).n == 'Ann' && JSON.parse(gp[1]).p == 'sesame' && !/wrong/.test(gp[0]) && g3.k == '', [gp, g3]);
  ok('4. status 3: grow.sh\'s own words ("That passphrase or recovery key does not open Rudolf OS\'s partition. Nothing was changed."), not "larger", and Try again… offered', g3.m == "That passphrase or recovery key does not open Rudolf OS's partition. Nothing was changed." && g3.n[0] == 'Rudolf OS was not made larger' && g3.n[1] == g3.m && g3.n[2] == 'error' && !g3.gd && !g3.kd && g3.gt == 'Try again…', g3);
  M.status = 0; M.log = "Growing Rudolf OS's partition ...\nRudolf OS's partition is 225.9 GB now.\n";
  await q(`(()=>{const W=${GW};W.el.querySelector('.grkey').value='correct horse battery';W.el.querySelector('.grgo').click();return 1})()`); await wait(400);
  await sdlgClick('Make it larger'); await wait(2600);
  const gp2 = M.posts.filter(x => x[0].startsWith('install/grow?')).pop(), n5 = await q('__nn.slice(-1)[0]');
  ok('5. tried again with the right key: sent the same way, and "Rudolf OS\'s partition is now 226 GB." said at its end', gp2 && gp2 !== gp && gp2[0] == 'install/grow?size=40' && JSON.parse(gp2[1]).k == 'correct horse battery' && n5[0] == 'Rudolf OS is larger' && n5[1] == "Rudolf OS's partition is now 226 GB.", [gp2, n5]);
  M.status = 3; M.log = BADKEY_LOG;
  await openGrow(); const RK = '123456-234567-345678-456789-567890-678901-789012-890123';
  await q(`(()=>{const W=${GW};W.el.querySelector('.grkey').value='  ${RK} \t';W.el.querySelector('.grsize').value='40';W.el.querySelector('.grgo').click();return 1})()`); await wait(400);
  await sdlgClick('Make it larger'); await wait(2600);
  const gp5 = M.posts.filter(x => x[0].startsWith('install/grow?')).pop();
  ok('5b. a recovery key pasted with spaces around it: sent without them (its dashes kept)', gp5 && gp5 !== gp2 && JSON.parse(gp5[1]).k == RK, gp5);
  await q(`(()=>{const W=${GW};W&&W.close();return 1})()`); await wait(500);
  M.enc = false; await openGrow();
  const g6 = await q(`(()=>{const W=${GW};const r=W.el.querySelector('.grkeyr');return {shown:r&&r.style.display!='none'}})()`);
  await q(`(()=>{const W=${GW};W.el.querySelector('.grsize').value='10';W.el.querySelector('.grgo').click();return 1})()`); await wait(400);
  await sdlgClick('Make it larger'); await wait(2600);
  const gp3 = M.posts.filter(x => x[0].startsWith('install/grow?')).pop();
  ok('6. not encrypted: no key field, and no "k" sent (as before)', g6 && !g6.shown && gp3 && gp3[0] == 'install/grow?size=10' && !('k' in JSON.parse(gp3[1])), [g6, gp3]);
  await q(`(()=>{const W=${GW};W&&W.close();return 1})()`); await wait(500);

  /* ---------- Part 5, item 3: Install beside…, encrypted ---------- */
  M.enc = false; M.status = 0; M.log = "Adding Rudolf OS's three partitions ...\nEncrypting RUDOLFDATA (partition 7) ...\nRudolf OS is installed beside the other systems on /dev/nvme0n1. Remove the USB stick and restart.\n";
  await q("(()=>{document.querySelectorAll('.sdlg').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());besideDlg('nvme0n1');return 1})()"); await wait(1500);
  const b1 = await q(`(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));if(!W)return null;const e=W.el.querySelector('.bsenc'),r=W.el.querySelector('.bsencrow'),f=W.el.querySelector('.bsencf');return {row:r&&r.style.display!='none',on:e&&e.checked,f:f&&f.style.display!='none',t:r&&r.textContent,p:[...W.el.querySelectorAll('.bsp1,.bsp2')].map(i=>i.type)}})()`);
  ok('7. the window: "Encrypt Rudolf OS\'s partition", off by default, its fields hidden; what it protects and costs; RUDOLFBOOT stays unencrypted (the firmware reads it first; signed files only)', b1 && b1.row && b1.on === false && !b1.f && /Encrypt Rudolf OS's partition/.test(b1.t) && /encrypted with LUKS2/.test(b1.t) && /asked at every start/.test(b1.t) && /RUDOLFBOOT, the start-up partition, stays unencrypted: the firmware reads it before anything is unlocked\. It holds only signed files and the public certificate, never a key\./.test(b1.t) && b1.p.join() == 'password,password', b1);
  const nb0 = IP();
  if (SH) { await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));const e=W.el.querySelector('.bsenc');e.checked=true;e.onchange();return 1})()"); await wait(200); await p.screenshot({path: path.join(SH, 'besidecrypt164-beside-chromium.png')}) }
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));const e=W.el.querySelector('.bsenc');e.checked=true;e.onchange();W.el.querySelector('.bsp1').value='short';W.el.querySelector('.bsp2').value='short';W.el.querySelector('.bsgo').click();return 1})()"); await wait(300);
  const m1 = await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));return {m:W.el.querySelector('.bsm').textContent,f:W.el.querySelector('.bsencf').style.display!='none',d:document.querySelectorAll('.sdlg').length}})()");
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));W.el.querySelector('.bsp1').value='long enough phrase';W.el.querySelector('.bsp2').value='long enough phrasE';W.el.querySelector('.bsgo').click();return 1})()"); await wait(300);
  const m2 = await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));return {m:W.el.querySelector('.bsm').textContent,p2:W.el.querySelector('.bsp2').value,d:document.querySelectorAll('.sdlg').length}})()");
  ok('8. ticked: the passphrase fields shown; too short or not the same, said in the window (as Install here\'s), nothing asked and no question', m1.f && m1.m == 'The passphrase is too short: at least 8 characters.' && m2.m == 'The two passphrases are not the same.' && m2.p2 == '' && m1.d == 0 && m2.d == 0 && IP() == nb0, [m1, m2]);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));W.el.querySelector('.bsp1').value='a stag in the snow';W.el.querySelector('.bsp2').value='a stag in the snow';W.el.querySelector('.bsgo').click();return 1})()"); await wait(400);
  const c1 = await q("(()=>{const o=[...document.querySelectorAll('.sdlg')].pop();return o?o.textContent:''})()");
  await sdlgClick('Install beside'); await wait(800);
  const bp = M.posts.find(x => x[0].startsWith('install/beside?'));
  const f1 = await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsp1'));return W?[W.el.querySelector('.bsp1').value,W.el.querySelector('.bsp2').value]:'gone'})()");
  ok('9. confirmed ("…on nvme0n1, encrypted?", its passphrase at every start), then install/beside?disk=nvme0n1&confirm=nvme0n1&encrypt=1 with {"n","p","k"}: the passphrase never in the address, the fields cleared once sent', /beside the other systems on nvme0n1, encrypted\?/.test(c1) && /its passphrase is asked at every start of Rudolf OS/.test(c1) && bp && bp[0] == 'install/beside?disk=nvme0n1&confirm=nvme0n1&encrypt=1' && JSON.parse(bp[1]).k == 'a stag in the snow' && JSON.parse(bp[1]).n == 'Ann' && JSON.parse(bp[1]).p == 'sesame' && !/stag/.test(bp[0]) && (f1 == 'gone' || f1.join('') == ''), [c1, bp, f1]);
  await wait(2200);
  const k1 = await q("(()=>{const k=document.querySelector('.fdekey');return k?{t:k.textContent,h:k.closest('.win,.wnd,[class*=win]')?1:0,body:k.parentElement.textContent}:null})()");
  ok('10. when the job ends: "Your recovery key" (install/recovery-key) in the same window, to write down and keep off this computer', k1 && k1.t == KEY && /Your recovery key/.test(k1.body) && /its partition encrypted\. Write this key down now and keep it somewhere other than this computer/.test(k1.body) && M.keyShown == 1, k1);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.fdekey'));W.close();return 1})()"); await wait(400);
  const cl = await q("(()=>{const o=[...document.querySelectorAll('.sdlg')].pop();return {d:o?o.textContent:'',still:!!wins.find(w=>w.el.querySelector('.fdekey'))}})()");
  await sdlgClick('Keep it open'); await wait(300);
  ok('11. closed before the key is checked: asked first ("The recovery key is not checked"), and kept open', /The recovery key is not checked/.test(cl.d) && cl.still, cl);
  await q("(()=>{document.querySelector('.fdenext').click();return 1})()"); await wait(400);
  await q("(()=>{const i=document.querySelector('.fderk');i.value='00000-00000';document.querySelector('.fdecheck').click();return 1})()"); await wait(700);
  const t1 = M.posts.filter(x => x[0].startsWith('install/recovery-test')).pop(), e1 = await q("(document.querySelector('.fde64w .fdem, .fdem')||{}).textContent||''");
  ok('12. typed back: install/recovery-test?disk=nvme0n1&part=7 (the plan\'s RUDOLFDATA partition) with {"k"}; a wrong key said, not taken', t1 && t1[0] == 'install/recovery-test?disk=nvme0n1&part=7' && JSON.parse(t1[1]).k == '00000-00000' && /That is not the recovery key shown/.test(e1), [t1, e1]);
  await q(`(()=>{const i=document.querySelector('.fderk');i.value=${JSON.stringify(KEY)};document.querySelector('.fdecheck').click();return 1})()`); await wait(700);
  const l1 = await q("(()=>{const W=wins.find(w=>w.el.querySelector('.fdeok'));if(!W)return null;return {t:W.el.textContent,b:[...W.el.querySelectorAll('button')].map(x=>x.textContent).filter(x=>/Later|Restart now/.test(x))}})()");
  ok('13. the right key: the last page (✓ it opens Rudolf OS\'s partition; remove the USB stick, restart; the passphrase at every start; RUDOLFBOOT stays unencrypted), Later and Restart now', l1 && /✓ The recovery key opens Rudolf OS's partition\./.test(l1.t) && /Remove the USB stick, then restart/.test(l1.t) && /asks for its passphrase/.test(l1.t) && /RUDOLFBOOT, the start-up partition, stays unencrypted/.test(l1.t) && l1.b.join('|') == 'Later|Restart now', l1);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.fdeok'));W.close();return 1})()"); await wait(300);
  ok('14. ...and then it closes without asking', !(await q("!!wins.find(w=>w.el.querySelector('.fdeok'))")) && (await q("document.querySelectorAll('.sdlg').length")) == 0);
  /* the plain install, unticked: no encrypt, no "k" */
  await q("(()=>{document.querySelectorAll('.sdlg').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());besideDlg('nvme0n1');return 1})()"); await wait(1500);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));W.el.querySelector('.bsgo').click();return 1})()"); await wait(400);
  const c2 = await q("(()=>{const o=[...document.querySelectorAll('.sdlg')].pop();return o?o.textContent:''})()");
  await sdlgClick('Install beside'); await wait(2600);
  const bp2 = M.posts.filter(x => x[0].startsWith('install/beside?')).pop();
  ok('15. unticked: the plain install as before (no ", encrypted", no encrypt=1, no "k"; no recovery key asked for)', !/encrypted\?/.test(c2) && bp2 && bp2 !== bp && bp2[0] == 'install/beside?disk=nvme0n1&confirm=nvme0n1' && !('k' in JSON.parse(bp2[1])) && M.keyShown == 1, [c2, bp2, M.keyShown]);
  /* a failed encrypted install: said, no key page */
  await q("(()=>{document.querySelectorAll('.sdlg').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());besideDlg('nvme0n1');return 1})()"); await wait(1500);
  M.status = 46; M.log = 'Encrypting RUDOLFDATA ...\nThe encryption could not be made: Rudolf OS\'s partitions were taken out again. Nothing of the other systems was written.\n';
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));const e=W.el.querySelector('.bsenc');e.checked=true;e.onchange();W.el.querySelector('.bsp1').value='a stag in the snow';W.el.querySelector('.bsp2').value='a stag in the snow';W.el.querySelector('.bsgo').click();return 1})()"); await wait(400);
  await sdlgClick('Install beside'); await wait(2600);
  const n16 = await q("__nn.slice(-1)[0]"), k16 = await q("!!document.querySelector('.fdekey')");
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.bsplan'));W&&W.close();return 1})()"); await wait(300);
  const s16 = await q("({w:!!wins.find(w=>w.el.querySelector('.bsplan')),d:document.querySelectorAll('.sdlg').length})");
  ok('16. an encrypted install that fails (status 46): its last line said, no recovery key page, and the window closes without asking', n16[0] == 'Rudolf OS was not installed' && /taken out again/.test(n16[1]) && !k16 && M.keyShown == 1 && !s16.w && s16.d == 0, [n16, k16, s16]);
  ok('17. no page errors', errs.length == 0, errs);
  console.log(`${R.filter(Boolean).length}/${R.length} passed`); await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2) });
