// 1.6.4 (docs/plan-1.6.4.md Part 5, item 2): Settings › Storage and backup's "Make Rudolf OS smaller…" (desktop/shrink64.js), a
// stand-in rudolfd, in Chromium: shown in Recovery mode only (nothing outside it, the row of every engine then the same); what the
// files use and the button; the window's red warning to back up first, the plan without shrink.sh's lines for the page, the size
// from the smallest to the largest it may have (the largest first); the question, the request with its size and an
// administrator's name and password, its words and the note to restart in Recovery mode; a refusal said and nothing called asked;
// a request waiting shown with Cancel the request… (an administrator's), the button then not allowed; a plan that cannot be done.
//   node shrink64_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'); const PORT = +process.env.SHRINK64_PORT || 8674;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const GROW = `part 7 3170304 66084863 30720\nafter 0\ntable 0d5356b7:d41e85b2\nRudolf OS's partition (RUDOLFDATA, partition 7 of nvme0n1) is 30 GB.\nNo free space lies right after it: it cannot grow now.`;
const BASE = `part 7 3170304 66084863 30720\nused 6146\nmin 16\nmax 29\nrecovery 1\n`;
const WORDS = `Rudolf OS's partition (RUDOLFDATA, partition 7 of /dev/nvme0n1) is 30 GB; its files use 6.0 GB.\nIt can be made from 16 GB to 29 GB. The space freed lands right after it.\n`;
const PLAN_CAN = BASE + WORDS + 'The plan can be done.';
const PLAN_PENDING = BASE + 'pending 20\n' + WORDS + 'It is to be made 20 GB at the next start, in Recovery mode (a normal start drops the request).\nThe plan can be done.';
const PLAN_CANNOT = `part 7 3170304 37748735 17408\nused 15800\nmin 18\nmax 16\nrecovery 1\nRudolf OS's partition (RUDOLFDATA, partition 7 of /dev/nvme0n1) is 17 GB; its files use 15 GB.\nIt cannot be made smaller: it must stay at least 18 GB (16 GB, and what its files use plus 2 GB).`;
const M = {rec: 1, mode: 'can', refuse: 0, posts: []};
const STOR = {time: Math.floor(Date.now() / 1000), disk: {used: 6e10, total: 2.4e11, free: 1.8e11}, items: {files: 4e9}, accounts: []};
const api = (a, qs, m, body) => {
  if (m == 'POST') M.posts.push([a + '?' + qs, body]);
  if (a == 'info') return {ok: true, live: false, persistent: true, media: 'disk', mediaDev: '/dev/nvme0n1p7', boot: 'uefi', bootSecure: 1, recovery: !!M.rec, persistFree: 2.5e10, persistTotal: 3.2e10};
  if (a == 'storage') return {ok: true, result: STOR};
  if (a == 'storage/measure') return {ok: true, measuring: false, result: STOR};
  if (a == 'install/grow-plan') return {ok: true, can: false, plan: GROW};
  if (a == 'install/shrink-plan') return {ok: true, recovery: !!M.rec, can: M.rec && M.mode == 'can', plan: M.mode == 'pending' ? PLAN_PENDING : M.mode == 'cannot' ? PLAN_CANNOT : PLAN_CAN};
  if (a == 'install/shrink') return M.refuse ? {ok: false, error: "Rudolf OS's partition can be made from 16 GB to 29 GB, not 40 GB. Nothing was changed.", words: "Rudolf OS's partition can be made from 16 GB to 29 GB, not 40 GB. Nothing was changed."} : {ok: true, words: "asked 20\nRudolf OS's partition will be made 20 GB at the next start, before Recovery mode's desktop starts. Restart, and choose Recovery mode in the start-up menu again: a normal start drops the request."};
  if (a == 'install/shrink-cancel') return {ok: true, words: 'cancelled\nThe request to make Rudolf OS smaller was cancelled.'};
  if (a == 'disks') return {ok: true, disks: []};
  if (a == 'install/images') return {ok: true, images: []};
  return {ok: true};
};
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); let body = '';
  q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', `<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:${M.rec}};</script>`)) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 800);
    if (u.startsWith('/api/')) { const r = api(u.slice(5), qs || '', q.method, body); s.writeHead(r.__status || 200, {'content-type': 'application/json'}); return s.end(JSON.stringify(r)) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = []; p.on('pageerror', e => errs.push(String(e.message)));
  const q = s => p.evaluate(s);
  const boot = async () => {
    await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => typeof settings == 'function' && typeof shrinkDlg == 'function', null, {timeout: 30000});
    await q(`(()=>{try{svj('bd95setup',1);localStorage.setItem('rudolf.kfAsked','1')}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});document.querySelectorAll('.sdlg,.rmodal').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.__el=[];window.elevate=async(r,o)=>{__el.push(r);return o&&o.cred?{n:'Ann',p:'sesame'}:true};window.__nn=[];const o=notify;notify=function(t,m,op){__nn.push([t,m,op&&op.kind]);return o.apply(this,arguments)};return 1})()`);
  };
  const openStor = async () => { await q("(()=>{document.querySelectorAll('.sdlg').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());settings('stor');return 1})()"); await wait(1500) };
  // ---- outside Recovery mode: nothing
  M.rec = 0; await boot(); await openStor();
  const r0 = await q("(()=>({sh:document.querySelectorAll('.sc > .sh64').length,gr:document.querySelectorAll('.sc > .gr64').length,t:document.body.innerText.includes('Make Rudolf OS smaller')}))()");
  ok('1. outside Recovery mode: no "Make Rudolf OS smaller…" at all (the grow row still there)', r0.sh == 0 && r0.gr == 1 && !r0.t, r0);
  // ---- Recovery mode
  M.rec = 1; await boot(); await openStor();
  const r1 = await q("(()=>{const b=document.querySelector('.sc > .sh64');if(!b)return null;const go=b.querySelector('.sh64go');return {t:b.textContent,after:b.previousElementSibling&&b.previousElementSibling.className,go:go?{v:go.disabled,t:go.textContent}:null}})()");
  ok('2. in Recovery mode, right after the grow row: what the files use (6.0 GB) and "Make Rudolf OS smaller…", allowed', r1 && r1.after == 'gr64' && /Its files use 6\.0 GB/.test(r1.t) && r1.go && !r1.go.v && r1.go.t == 'Make Rudolf OS smaller…', r1);
  await q("(()=>{document.querySelector('.sc > .sh64 .sh64go').click();return 1})()"); await wait(600);
  const d1 = await q("(()=>{const W=wins.find(w=>w.el.querySelector('.shplan'));if(!W)return null;const b=W.el,w=b.querySelector('.shwarn');return {warn:w.textContent,col:getComputedStyle(w).color,role:w.getAttribute('role'),first:w.previousElementSibling==null||w.parentElement.firstElementChild==w,plan:b.querySelector('.shplan').textContent,min:b.querySelector('.shsize').min,max:b.querySelector('.shsize').max,val:b.querySelector('.shsize').value}})()");
  ok('3. the window: the warning to back up first, in red, before anything else; the plan as people read it (no part/used/min/max/recovery lines); the size from 16 to 29 GB, 29 first', d1 && /^Back up your files first\./.test(d1.warn) && /power is cut/.test(d1.warn) && d1.col == 'rgb(220, 38, 38)' && d1.role == 'alert' && d1.first && /its files use 6\.0 GB/.test(d1.plan) && !/^(part|used|min|max|recovery) /m.test(d1.plan) && d1.min == '16' && d1.max == '29' && d1.val == '29', d1);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.shplan'));W.el.querySelector('.shsize').value='12';W.el.querySelector('.shgo').click();return 1})()"); await wait(300);
  const n0 = await q("__nn.slice(-1)[0]"), s0 = await q("document.querySelectorAll('.sdlg').length");
  ok('4. a size outside 16 to 29 GB is not asked: said, no question', n0 && /Choose from 16 to 29 GB/.test(n0[1]) && s0 == 0 && !M.posts.some(x => /^install\/shrink/.test(x[0])), [n0, s0]);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.shplan'));W.el.querySelector('.shsize').value='20';W.el.querySelector('.shgo').click();return 1})()"); await wait(400);
  const c1 = await q("(()=>{const o=[...document.querySelectorAll('.sdlg')].pop();return o?o.textContent:''})()");
  await q("(()=>{const bt=[...document.querySelectorAll('.sdlg button')].find(x=>x.textContent=='I have a backup: ask for it');bt&&bt.click();return 1})()"); await wait(1500);
  const p1 = M.posts.find(x => x[0].startsWith('install/shrink?')), el1 = await q('__el.slice(-1)[0]'), n1 = await q("__nn.slice(-1)[0]"), w1 = await q("wins.find(w=>w.el.querySelector('.shplan')).el.querySelector('.shres').textContent");
  ok('5. the question (the warning again, restart in Recovery mode, a normal start drops it), then asked with size=20 and an administrator\'s name and password', /Make Rudolf OS's partition 20 GB at the next start\?/.test(c1) && /Back up your files first/.test(c1) && /choose Recovery mode in the start-up menu again: a normal start drops the request/.test(c1) && !!p1 && p1[0] == 'install/shrink?size=20' && JSON.parse(p1[1]).n == 'Ann' && JSON.parse(p1[1]).p == 'sesame' && /Make Rudolf OS smaller \(20 GB\)/.test(el1), [c1, p1, el1]);
  ok('6. ...shrink.sh\'s words shown (its "asked" line left out), and the note to restart in Recovery mode', /will be made 20 GB at the next start/.test(w1) && !/^asked /m.test(w1) && n1[0] == 'Rudolf OS is made smaller at the next start' && /choose Recovery mode in the start-up menu/.test(n1[1]) && n1[2] == 'info', [w1, n1]);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.shplan'));W.close();return 1})()"); await wait(500);
  M.refuse = 1; await q("(()=>{document.querySelector('.sc > .sh64 .sh64go').click();return 1})()"); await wait(500);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.shplan'));W.el.querySelector('.shgo').click();return 1})()"); await wait(300);
  await q("(()=>{const bt=[...document.querySelectorAll('.sdlg button')].find(x=>x.textContent=='I have a backup: ask for it');bt&&bt.click();return 1})()"); await wait(1200);
  const n2 = await q("__nn.slice(-1)[0]"), g2 = await q("wins.find(w=>w.el.querySelector('.shplan')).el.querySelector('.shgo').disabled");
  ok('7. refused: shrink.sh\'s words said as an error, nothing called asked, the button allowed again', n2[0] == 'Rudolf OS will not be made smaller' && /not 40 GB\. Nothing was changed\./.test(n2[1]) && n2[2] == 'error' && g2 === false, [n2, g2]);
  M.refuse = 0; await q("(()=>{const W=wins.find(w=>w.el.querySelector('.shplan'));W&&W.close();return 1})()"); await wait(400);
  M.mode = 'pending'; await openStor();
  const r3 = await q("(()=>{const b=document.querySelector('.sc > .sh64');if(!b)return null;const go=b.querySelector('.sh64go'),c=b.querySelector('.sh64c');return {t:b.textContent,go:go&&go.disabled,c:c&&c.textContent}})()");
  ok('8. a request waiting: "To be made 20 GB at the next start, in Recovery mode." and Cancel the request…; Make Rudolf OS smaller… not allowed meanwhile', r3 && /To be made 20 GB at the next start, in Recovery mode\./.test(r3.t) && r3.c == 'Cancel the request…' && r3.go === true, r3);
  M.mode = 'can'; await q("(()=>{document.querySelector('.sc > .sh64 .sh64c').click();return 1})()"); await wait(1500);
  const p4 = M.posts.find(x => x[0].startsWith('install/shrink-cancel')), n4 = await q("__nn.slice(-1)[0]"), el4 = await q('__el.slice(-1)[0]'), r4 = await q("(()=>{const b=document.querySelector('.sc > .sh64');return {c:!!b.querySelector('.sh64c'),go:b.querySelector('.sh64go').disabled}})()");
  ok('9. ...cancelled with an administrator\'s name and password: said, the row read again (no request, the button allowed)', !!p4 && JSON.parse(p4[1]).n == 'Ann' && el4 == 'Cancel making Rudolf OS smaller' && n4[0] == 'Rudolf OS will not be made smaller' && /was cancelled/.test(n4[1]) && !r4.c && r4.go === false, [p4, n4, r4]);
  M.mode = 'cannot'; await openStor();
  const r5 = await q("(()=>{const b=document.querySelector('.sc > .sh64');return {t:b.textContent,go:b.querySelector('.sh64go').disabled,why:(b.querySelector('.shwhy')||{}).textContent||''}})()");
  ok('10. a plan that cannot be done: the sentence why, and the button not allowed', r5.go === true && /It cannot be made smaller: it must stay at least 18 GB/.test(r5.why), r5);
  ok('11. no page errors', errs.length == 0, errs);
  console.log(`${R.filter(Boolean).length}/${R.length} passed`); await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2) });
