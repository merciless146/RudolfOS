// 1.6.4 (docs/plan-1.6.4.md Part 9, item 1): Settings › Storage and backup's "Rudolf OS's partition: X GB" and "Make Rudolf OS
// larger…" (desktop/grow64.js), a stand-in rudolfd, in Chromium: the row and its button (allowed only where the plan can be done),
// the window's plan without grow.sh's lines for the page, the size from 1 to all the free space right after the partition (all of
// it first), the note about space freed in Windows later, the question, the request with its size and an administrator's name and
// password, the job's messages and its end (including a grow that the next start finishes, exit 8 or 9), a refusal, and the two
// cases where there is no button at all. Native's row, its window of one action, and its row read again when that window's grow
// ends (the size the new partition is) are checked too.
//   node grow64_t.js [CHROME]   (build iso/www/index.html first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'); const PORT = +process.env.GROW64_PORT || 8673;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const HEAD = 'Rudolf OS\'s partition (RUDOLFDATA, partition 7 of nvme0n1) is 185.9 GB.\n';
const PLAN_CAN = `part 7 630784000 826034175 190341\nafter 131072\nother 100 200 1024\ntable 0d5356b7:d41e85b2\n${HEAD}128 GB of free space lies right after it: Rudolf OS can grow by up to 128 GB.\nThe plan can be done.`;
const PLAN_CANNOT = `part 7 630784000 826034175 190341\nafter 512\nother 100 200 1024\ntable 0d5356b7:d41e85b2\n${HEAD}No free space lies right after it (only 512 MiB): it cannot grow now.`;
const PLAN_NONE = 'Rudolf OS is not running from a drive\'s partition (a USB stick\'s live start, or the drive was not found). Nothing was changed.';
const M = {mode: 'can', status: 0, forbid: 0, posts: [], gets: [], log: 'Growing Rudolf OS\'s partition ...\nRudolf OS\'s partition is 225.9 GB now.\n'};
const STOR = {time: Math.floor(Date.now() / 1000), disk: {used: 6e10, total: 2.4e11, free: 1.8e11}, items: {files: 4e9}, accounts: []};
const api = (a, qs, m, body) => {
  if (m == 'POST') M.posts.push([a + '?' + qs, body]); else M.gets.push(a + '?' + qs);
  if (a == 'info') return {ok: true, live: false, persistent: true, media: 'disk', mediaDev: '/dev/nvme0n1p7', boot: 'uefi', bootSecure: 1, recovery: false, persistFree: 2.5e11, persistTotal: 3e11};
  if (a == 'storage') return {ok: true, result: STOR};
  if (a == 'storage/measure') return {ok: true, measuring: false, result: STOR};
  if (a == 'install/grow-plan') return M.mode == 'can' ? {ok: true, can: true, plan: PLAN_CAN} : M.mode == 'cannot' ? {ok: true, can: false, plan: PLAN_CANNOT} : {ok: true, can: false, plan: PLAN_NONE};
  if (a == 'install/grow') return M.forbid ? {__status: 403, ok: false, error: 'an administrator\'s name and password are needed'} : {ok: true, message: 'growing'};
  if (a == 'job') return {ok: true, running: false, status: M.status, log: M.log};
  if (a == 'disks') return {ok: true, disks: []};
  if (a == 'install/images') return {ok: true, images: []};
  return {ok: true};
};
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); let body = '';
  q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 800);
    if (u.startsWith('/api/')) { const r = api(u.slice(5), qs || '', q.method, body); s.writeHead(r.__status || 200, {'content-type': 'application/json'}); return s.end(JSON.stringify(r)) }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await b.newPage({viewport: {width: 1280, height: 900}});
  const errs = []; p.on('pageerror', e => errs.push(String(e.message)));
  const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => typeof settings == 'function' && typeof growDlg == 'function', null, {timeout: 30000});
  await q(`(()=>{try{svj('bd95setup',1);localStorage.setItem('rudolf.kfAsked','1')}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});document.querySelectorAll('.sdlg,.rmodal').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';window.__el=[];window.elevate=async(r,o)=>{__el.push(r);return o&&o.cred?{n:'Ann',p:'sesame'}:true};window.__nn=[];const o=notify;notify=function(t,m,op){__nn.push([t,m,op&&op.kind]);return o.apply(this,arguments)};return 1})()`);
  const openStor = async () => { await q("(()=>{document.querySelectorAll('.sdlg').forEach(o=>o.remove());wins.slice().forEach(w=>w.close());settings('stor');return 1})()"); await wait(1500) };
  await openStor();
  const r1 = await q("(()=>{const b=document.querySelector('.sc > .gr64');if(!b)return null;const go=b.querySelector('.gr64go');return {t:b.textContent,row:b.querySelector('.gr64r')?1:0,go:go?{v:go.disabled,t:go.textContent}:null}})()");
  ok('1. the row: "Rudolf OS\'s partition: 186 GB" and "Make Rudolf OS larger…", allowed (the plan can be done); grow.sh\'s lines for the page are not shown', r1 && r1.row && /Rudolf OS's partition: 186 GB/.test(r1.t) && r1.go && !r1.go.v && r1.go.t == 'Make Rudolf OS larger…' && r1.t.indexOf('part 7') < 0 && r1.t.indexOf('table ') < 0 && r1.t.indexOf('after 131072') < 0, r1);
  await q("(()=>{document.querySelector('.sc > .gr64 .gr64go').click();return 1})()"); await wait(600);
  const d1 = await q("(()=>{const W=wins.find(w=>w.el.querySelector('.grplan'));if(!W)return null;const b=W.el;return {plan:b.querySelector('.grplan').textContent,min:b.querySelector('.grsize').min,max:b.querySelector('.grsize').max,val:b.querySelector('.grsize').value,go:!b.querySelector('.grgo').disabled,note:b.textContent}})()");
  ok('2. the window: the plan as people read it (the part, after, other and table lines left out), the size from 1 to 128 GB and all of it first, the note about Windows\' later space', d1 && /Rudolf OS's partition \(RUDOLFDATA/.test(d1.plan) && /The plan can be done\./.test(d1.plan) && !/^part |^after |^other |^table /m.test(d1.plan) && d1.min == '1' && d1.max == '128' && d1.val == '128' && d1.go && /Only free space right after Rudolf OS's partition can be used\. Space freed in Windows later lands before it and cannot be used\./.test(d1.note), d1);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.grplan'));W.el.querySelector('.grsize').value='40';W.el.querySelector('.grgo').click();return 1})()"); await wait(400);
  const c1 = await q("(()=>{const o=[...document.querySelectorAll('.sdlg')].pop();return o?o.textContent:''})()");
  await q("(()=>{const bt=[...document.querySelectorAll('.sdlg button')].find(x=>x.textContent=='Make it larger');bt&&bt.click();return 1})()"); await wait(2600);
  const p1 = M.posts.find(x => x[0].startsWith('install/grow?'));
  ok('3. confirmed ("Rudolf OS keeps running; your files are not touched", the power), then asked with size=40 and an administrator\'s name and password', /Make Rudolf OS larger by 40 GB\?/.test(c1) && /Rudolf OS keeps running; your files are not touched/.test(c1) && /Keep the computer on power until it finishes/.test(c1) && p1 && p1[0] == 'install/grow?size=40' && JSON.parse(p1[1]).n == 'Ann' && JSON.parse(p1[1]).p == 'sesame', [c1, M.posts]);
  const n3 = await q("__nn.slice(-1)[0]"), jl3 = await q("wins.find(w=>w.el.querySelector('.grplan')).el.querySelector('.grjob').textContent");
  ok('4. ...its messages shown, and "Rudolf OS\'s partition is now 226 GB." said at its end', /Growing Rudolf OS's partition/.test(jl3) && n3[0] == 'Rudolf OS is larger' && n3[1] == "Rudolf OS's partition is now 226 GB.", [jl3, n3]);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.grplan'));W.close();return 1})()"); await wait(800);
  await q("(()=>{document.querySelector('.sc > .gr64 .gr64go').click();return 1})()"); await wait(500);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.grplan'));W.el.querySelector('.grgo').click();return 1})()"); await wait(400);
  const c2 = await q("(()=>{const o=[...document.querySelectorAll('.sdlg')].pop();return o?o.textContent:''})()");
  M.status = 8;
  await q("(()=>{const bt=[...document.querySelectorAll('.sdlg button')].find(x=>x.textContent=='Make it larger');bt&&bt.click();return 1})()"); await wait(2600);
  const p2 = M.posts.find(x => x[0] == 'install/grow?size=max'), n4 = await q("__nn.slice(-1)[0]");
  ok('5. all of it is sent as size=max (by 128 GB said), and exit 8 says the next start finishes it, not that it failed', /Make Rudolf OS larger by 128 GB\?/.test(c2) && !!p2 && n4[0] == 'Rudolf OS is larger at the next start' && /the next start finishes it/i.test(n4[1]) && n4[2] == 'info', [c2, M.posts.map(x => x[0]), n4]);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.grplan'));W.close();return 1})()"); await wait(700);
  await q("(()=>{document.querySelector('.sc > .gr64 .gr64go').click();return 1})()"); await wait(500);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.grplan'));W.el.querySelector('.grgo').click();return 1})()"); await wait(300);
  M.status = 9;
  await q("(()=>{const bt=[...document.querySelectorAll('.sdlg button')].find(x=>x.textContent=='Make it larger');bt&&bt.click();return 1})()"); await wait(2600);
  const n5 = await q("__nn.slice(-1)[0]");
  ok('6. exit 9 says the same (the file system is grown at the next start), not that it failed', n5[0] == 'Rudolf OS is larger at the next start' && /the next start finishes it/i.test(n5[1]) && n5[2] == 'info', n5);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.grplan'));W.close();return 1})()"); await wait(700);
  await q("(()=>{document.querySelector('.sc > .gr64 .gr64go').click();return 1})()"); await wait(500);
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.grplan'));W.el.querySelector('.grgo').click();return 1})()"); await wait(300);
  M.forbid = 1; M.status = 0;
  await q("(()=>{const bt=[...document.querySelectorAll('.sdlg button')].find(x=>x.textContent=='Make it larger');bt&&bt.click();return 1})()"); await wait(1500);
  const n6 = await q("__nn.slice(-1)[0]");
  ok('7. refused (403, not an administrator): rudolfd\'s words said, nothing called done', n6[0] == 'Rudolf OS was not made larger' && /administrator's name and password/.test(n6[1]) && n6[2] == 'error', n6);
  M.forbid = 0;
  await q("(()=>{const W=wins.find(w=>w.el.querySelector('.grplan'));W&&W.close();return 1})()"); await wait(600);
  M.mode = 'cannot'; await openStor();
  const r2 = await q("(()=>{const b=document.querySelector('.sc > .gr64');if(!b)return null;const go=b.querySelector('.gr64go');return {t:b.textContent,go:go?go.disabled:null,why:(b.querySelector('.grwhy')||{}).textContent||''}})()");
  ok('8. a plan that cannot be done: the row still says the size, the sentence why, and the button is not allowed', r2 && /Rudolf OS's partition: 186 GB/.test(r2.t) && r2.go === true && /No free space lies right after it \(only 512 MiB\): it cannot grow now\./.test(r2.why) && r2.why.indexOf('is 185.9 GB') < 0, r2);
  M.mode = 'none'; await openStor();
  const r3 = await q("(()=>{const b=document.querySelector('.sc > .gr64');if(!b)return null;return {t:b.textContent,n:b.querySelectorAll('button').length}})()");
  ok('9. no part line (a USB stick\'s live start, or the drive not found): its sentence, and no button at all', r3 && r3.n == 0 && /Rudolf OS is not running from a drive's partition/.test(r3.t), r3);
  const oa = fs.readFileSync(path.join(__dirname, '../../../desktop/oneapp59.js'), 'utf8'), nat = fs.readFileSync(path.join(__dirname, '../../sys/rudolf-native.c'), 'utf8'), st = fs.readFileSync(path.join(__dirname, '../../sys/apps/settings_stor.c'), 'utf8');
  ok('10. Native: the same row and button, its window opened as "storgo grow" (allowed by the shell, the page of one action), so it looks and works as in Chromium',
    /grow:\(\)=>typeof growOpen=='function'&&growOpen\(\)/.test(oa) && /"besiderm", "grow",( "[a-z]+",)* NULL \}/.test(nat) && /"Make Rudolf OS larger…"/.test(st) && !/rui_elevate\(SW, "Make Rudolf OS larger"/.test(st) && /static void on_grow\(GtkButton \*b, gpointer d\) \{ \(void\)b; \(void\)d; rui_shell\(SW, "storgo grow"\);/.test(st), []);
  ok('11. Native: when that window\'s grow ends the row is read again (its job followed, a grow still recorded from an earlier one not taken for it, only while Storage shows), so the new size is shown as in Chromium',
    /static gboolean grow_tick\(gpointer d\)/.test(st) && /g_timeout_add\(1000, grow_tick/.test(st) && /!strcmp\(set_jstr\(j, "name", ""\), "grow"\), run = jb\(j, "running"\)/.test(st)
    && /if \(mine && run\) GROWSEEN = 1/.test(st) && /if \(GROWSEEN && !run\)[^}]*!strcmp\(set_page\(\), "stor"\)\) (redraw\(\)|set_show_keep\("stor"\))/.test(st)
    /* (1.6.3 Part 3, native-settings-gaps: the row is read again through redraw(), which asks the figures again each time the
       page is drawn -- PR 7b's "the page's own figures are as new as the last count"; set_show_keep is still what it calls) */
    && /if \(!REDRAWING\) snap_ask\("measure", NULL\)/.test(st)
    && /if \(!GROWSEEN && \+\+GROWN > 600\)/.test(st), []);
  ok('12. no page errors', errs.length == 0, errs);
  console.log(`${R.filter(Boolean).length}/${R.length} passed`); await b.close(); srv.close(); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2) });
