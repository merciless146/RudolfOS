// 1.6.4 (docs/plan-1.6.4.md Part 8, item 2): User Settings › Sign-in options › File key, "Make a new file key…" (desktop/rekey64.js
// rkRow, rkOpen; built by Claude in Freebuff's place, the owner 2026-12-07). A stand-in rudolfd answers home/rekey's GET (the state and
// the space); rkMake itself (the request, the page's copies) is rekey164_t.sh's, on test accounts: here it is a stand-in that records
// what the dialog gave it. Test accounts only.   node rekey164row_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8654;
// (served as rudolfd serves the page: its enforced policy, Trusted Types in it (CSP_TT, read from rudolfd.c as tt164_t.js does))
const src = fs.readFileSync(path.join(__dirname, '../../sys/rudolfd.c'), 'utf8');
const def = n => { const m = new RegExp('#define ' + n + ' ((?:"[^"]*"\\s*\\\\?\\s*)+)').exec(src); return m ? [...m[1].matchAll(/"([^"]*)"/g)].map(x => x[1]).join('') : '' };
const PAGE = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8'), HS = (/<meta name="rudolf-script-hashes" content="([^"]*)">/.exec(PAGE) || [, ''])[1];
const POL = def('CSP_SCRIPT') + ' ' + HS + '; ' + def('CSP_REST') + '; ' + def('CSP_TT') + '; report-uri /r', TTP = def('CSP_TT'), reps = [];
const BOOT = '<head><script type="application/json" id="rudolfd-boot">{"token":"t","base":"","boot":"uefi","media":"disk","live":0,"recovery":0,"engine":"chromium"}</script>';
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
let INFO = {ok: true, state: 'none', bytes: 3 * 2 ** 30, need: (3 * 2 ** 30) + (64 * 2 ** 20), free: 40 * 2 ** 30}; const asked = [];
const api = (a, qs, m) => {
  if (a == 'home/rekey' && m == 'GET') { asked.push(a + '?' + qs); return [200, INFO] }
  if (a == 'info') return [200, {ok: true, live: 0}];
  return [200, {ok: true}] };
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  let body = ''; q.on('data', d => body += d); q.on('end', () => {
    if (u == '/r') { try { reps.push(JSON.parse(body)['csp-report']) } catch (e) {} s.writeHead(204); return s.end() }
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html', 'content-security-policy': POL}); return s.end(PAGE.replace('<head>', BOOT)) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
      const [st, j] = api(u.slice(5), qs || '', q.method); s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(j)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = []; p.on('pageerror', e => { if (/rekey64|rk[A-Z]/.test(e.stack || '') || /rk[A-Z]/.test(e.message)) errs.push(e.message) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof rkRow == 'function' && typeof rkOpen == 'function', null, {timeout: 30000});
  const q = s => p.evaluate(s);
  // (test accounts: Ann, an administrator whose files are on the disk; Ben's are not; Guest)
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    ACCTS=[{n:'Ann',r:'admin',h:'x',id:'uAnn1',disk:1},{n:'Ben',r:'user',h:'y',id:'uBen2'}];USER=ACCTS[0];
    window.__made=[];window.__out=0;window.__ans={ok:true};
    rkMake=async(pw,opt)=>{__made.push(pw);if(__ans.touch){opt&&opt.touch&&opt.touch();await new Promise(r=>setTimeout(r,600))}return __ans};
    A.logoff=()=>{__out++};return 1})()`);
  const row = async () => { await q("settings('usr')"); for (let i = 0; i < 40; i++) { const r = await q("(()=>{const r=document.querySelector('.win .rksec');return r&&r.querySelector('.rks').textContent?{t:r.querySelector('.rks').textContent,dis:r.querySelector('.rkb').disabled,lab:r.querySelector('label').textContent,btn:r.querySelector('.rkb').textContent}:null})()"); if (r) return r; await wait(100) } return null };
  const closeAll = async () => { await q("(()=>{document.querySelectorAll('.rmodal').forEach(d=>d.remove());document.querySelectorAll('.win').forEach(w=>{try{w.querySelector('.xb')&&w.querySelector('.xb').click()}catch(e){}});return 1})()"); await wait(400) };

  let r = await row();
  ok('1. User Settings › Sign-in options has the row "File key" with "Make a new file key…"', r && r.lab == 'File key' && r.btn == 'Make a new file key…', r);
  ok('2. ...enabled for the account signed in, whose files are on the disk, with nothing waiting', r && !r.dis && /copies of your disk made from now on need it/.test(r.t), r);
  ok('3. ...asked rudolfd for the account signed in only', asked.length && asked.every(x => x == 'home/rekey?acct=uAnn1'), asked);
  const order = await q("(()=>{const w=document.querySelector('.win .rksec'),f=document.querySelector('.win .fidorow');return !!w&&(!f||!!(f.compareDocumentPosition(w)&Node.DOCUMENT_POSITION_FOLLOWING))})()");
  ok('4. ...after the security keys and the fingerprints (Sign-in options)', order);
  await closeAll();
  INFO = {ok: true, state: 'committed', need: 1 * 2 ** 30, free: 40 * 2 ** 30}; r = await row();
  ok('5. a change kept already: said, and the button greyed', r && r.dis && /A new file key is made: your files move under it when you next sign in/.test(r.t), r); await closeAll();
  INFO = {ok: true, state: 'damaged'}; r = await row();
  ok('6. an earlier change\'s record damaged: said (System health), greyed', r && r.dis && /damaged: see System health/.test(r.t), r); await closeAll();
  INFO = {ok: true, state: 'none', bytes: 3 * 2 ** 30, need: (3 * 2 ** 30) + (64 * 2 ** 20), free: 40 * 2 ** 30};
  await q("USER=ACCTS[1];1"); asked.length = 0; r = await row();
  ok('7. files not on the disk yet: said, greyed, and rudolfd not asked', r && r.dis && /not on this computer’s disk yet/.test(r.t) && !asked.length, [r, asked]); await closeAll();
  await q("USER={n:'Guest',r:'guest'};1"); await q("settings('usr')"); await wait(800);
  ok('8. never offered on Guest', !(await q("!!document.querySelector('.win .rksec')"))); await closeAll();
  await q("USER=ACCTS[0];1");

  // the dialog
  await q("window.__done=null;rkOpen(v=>window.__done=v).then(v=>window.__res=v);1"); await p.waitForSelector('.rkdlg .rkp', {timeout: 8000});
  const said = await q("document.querySelector('.rkdlg .rmbox').innerText");
  ok('9. said first: what it does (copies made from now on need the new key)', /Copies of your disk made from now on need the new key/.test(said), said);
  ok('10. ...what it cannot do (copies made before; an SSD\'s old blocks)', /made before still open with the old key/.test(said) && /SSD/.test(said), said);
  ok('11. ...the space it needs, and what is free', /It needs 3\.1 GB free, as much as your files take \(40\.0 GB is free\)/.test(said), said);
  ok('12. ...and that the account is signed out (the files move at the next sign-in)', /you are signed out once it is made/.test(said), said);
  await p.click('.rkdlg .y'); await wait(200);
  ok('13. no password: asked for, nothing made', /Type your password/.test(await q("document.querySelector('.rkdlg .rkm').textContent")) && !(await q('__made.length')));
  await q("__ans={ok:false,error:'Wrong password.'};1"); await p.fill('.rkdlg .rkp', 'not-it'); await p.keyboard.press('Enter'); await wait(400);
  const bad = await q("(()=>{const d=document.querySelector('.rkdlg');return{m:d.querySelector('.rkm').textContent,y:d.querySelector('.y').disabled,n:d.querySelector('.n').disabled}})()");
  ok('14. a wrong password: rudolfd\'s word shown, the dialog still open to try again', bad.m == 'Wrong password.' && !bad.y && !bad.n && (await q('__out')) == 0, bad);
  await q("__ans={ok:true,touch:1};1"); await p.fill('.rkdlg .rkp', 'pw-ann ü'); await p.click('.rkdlg .y'); await wait(250);
  const touch = await q("document.querySelector('.rkdlg .rkm').textContent");
  ok('15. keys required: "Touch one of your security keys."', touch == 'Touch one of your security keys.', touch);
  ok('16. ...Cancel greyed while it is being made', await q("document.querySelector('.rkdlg .n').disabled"));
  await wait(700); const made = await q("document.querySelector('.rkdlg .rkm').textContent");
  ok('17. made: said, with the password given to rkMake as typed', /Your new file key is made\. Signing you out/.test(made) && (await q('__made[__made.length-1]')) == 'pw-ann ü', [made, await q('__made')]);
  await wait(2200);
  ok('18. ...then the dialog closes and the account is signed out (the files move at the next sign-in)', (await q('__out')) == 1 && !(await q("!!document.querySelector('.rkdlg')")) && (await q('__res')) === true && (await q('__done')) === true);
  INFO = {ok: true, state: 'none', bytes: 30 * 2 ** 30, need: (30 * 2 ** 30) + (64 * 2 ** 20), free: 2 * 2 ** 30};
  await q("rkOpen().then(v=>window.__res2=v);1"); await p.waitForSelector('.rkdlg .rkp', {timeout: 8000});
  const low = await q("(()=>{const d=document.querySelector('.rkdlg');return{m:d.querySelector('.rkm').textContent,y:d.querySelector('.y').disabled}})()");
  ok('19. too little free space: said before anything, and the button greyed', /not enough free space/.test(low.m) && low.y, low);
  await p.press('.rkdlg .rkp', 'Escape'); await wait(200);
  const esc = await q("({d:!!document.querySelector('.rkdlg'),r:window.__res2,o:__out,f:document.activeElement&&document.activeElement.className})");
  ok('20. Escape cancels: nothing made, not signed out', !esc.d && esc.r === false && esc.o == 1, esc);
  INFO = {ok: true, state: 'committed'}; await q("window.__res3=undefined;rkOpen().then(v=>window.__res3=v);1"); await wait(500);
  ok('21. a change kept already: no dialog, said in a notification', !(await q("!!document.querySelector('.rkdlg')")) && (await q('__res3')) === false);
  // the native Settings' page of one action, and the native shell's sign-out
  const page = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8') + fs.readdirSync(path.join(WWW, 'a')).map(f => fs.readFileSync(path.join(WWW, 'a', f), 'utf8')).join('');
  ok('22. "storgo rekey" opens this dialog in a page of one action that may write the account', /rekey:async\(\)=>\{if\(USER&&USER\.r!='guest'&&typeof rkOpen=='function'\)await rkOpen\(\)\}/.test(page) && /'fpother','rekey'\]\.includes\(oaW\(\)\)/.test(page));
  const nat = fs.readFileSync(path.join(__dirname, '../../sys/apps/settings_usr.c'), 'utf8'), sh = fs.readFileSync(path.join(__dirname, '../../sys/rudolf-native.c'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '../../../desktop/rekey64.js'), 'utf8'), words = [...js.matchAll(/return\[[01],'([^']+)'\]/g)].map(m => m[1]);
  ok('23. native Settings says the same words in its row (settings_usr.c rekey_row)', words.length == 5 && words.every(w => nat.includes('"' + w + '"')) && /p_r2\("File key"\)/.test(nat) && nat.includes('"Make a new file key…"') && nat.includes('ask("storgo rekey")'), words);
  ok('24. the native shell opens "storgo rekey" (native_open_page\'s list) and signs out for a page of one action ("pwr" "logout")', /!strcmp\(x, "logout"\)\) power\(x\)/.test(sh) && /"fpother", "rekey", /.test(sh));
  // (the desktop's own places are all converted since #1315, so none is left to show that reporting works: one made here on purpose)
  const can = await q("(()=>{try{document.createElement('div').innerHTML='<i>tt-canary</i>';return 'went in'}catch(e){return 'refused'}})()");
  await wait(1500); const tt = reps.filter(r => /trusted-types/.test(r['effective-directive'] || r['violated-directive'] || '')), mine = tt.filter(r => /File key|rkt|rks|rkdlg|Make a new/.test(r['script-sample'] || ''));
  ok('25. Trusted Types enforced (CSP_TT): a plain string written into the page is refused and reported, the row\'s and the dialog\'s never', TTP && can == 'refused' && tt.some(r => /tt-canary/.test(r['script-sample'] || '')) && !mine.length, [TTP, tt.length, mine.map(r => r['script-sample'])]);
  ok('26. no page errors', !errs.length, errs);
  await b.close(); srv.close();
  console.log(`${R.filter(x => x).length}/${R.length} passed`); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
