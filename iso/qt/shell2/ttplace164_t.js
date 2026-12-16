// 1.6.4 (docs/plan-1.6.4.md Part 1, item 5): an administrator approves one place the page's HTML check refused, in Chromium, end to end: the real
// desktop page, served by rudolfd's own code (host/fixtures/ttplaceapi.c: its policy, csp/report, the permission, the list), with places
// of the test's own that hand a sink a plain string in a way htmlsinks.py cannot see (ttplace164_rel.py builds three releases).
// A. refused as before, no question asked; B. Settings › Security lists it once, approved only through the administrator's prompt;
// C. after a page load that one place works and every other is still refused; D. the next releases: moved, then converted; Remove.
//    node ttplace164_t.js [CHROME]   (gcc and zlib's headers, python3; port 8773)
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const TOP = path.join(__dirname, '../../..'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'ttp164-')), PORT = 8773, U = `http://127.0.0.1:${PORT}/`, TOK = 'a'.repeat(32);
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async (f, ms) => { for (let i = 0; i < ms / 100; i++) { const v = await f(); if (v) return v; await wait(100) } return false };
cp.execFileSync('python3', [path.join(__dirname, 'ttplace164_rel.py'), T + '/rel'], {stdio: 'inherit'});
for (const d of ['run', 'persist/etc', 'persist/var/log']) fs.mkdirSync(path.join(T, d), {recursive: true}); fs.writeFileSync(T + '/run/persistent', '');
const FX = path.join(TOP, 'iso/qt/host/fixtures'), use = rel => { try { fs.unlinkSync(T + '/www') } catch (e) {} fs.symlinkSync(path.join(T, 'rel', rel, 'www'), T + '/www') };
cp.execFileSync('gcc', ['-O1', '-w', ...(process.env.ZINC ? ['-I' + process.env.ZINC] : []), `-DWWW="${T}/www"`, `-DPERSIST="${T}/persist"`, `-DRUN="${T}/run"`, '-o', T + '/api', FX + '/ttplaceapi.c', '-lz'], {stdio: 'inherit'});
cp.execFileSync('node', [FX + '/deskls.js', T + '/ls.json', T + '/keys.json']); const KEYS = JSON.parse(fs.readFileSync(T + '/keys.json')), REC = JSON.parse(fs.readFileSync(T + '/ls.json')).data.bd95user;
let SP = null; const serve = async () => { if (SP) { SP.kill(); await wait(200) } SP = cp.spawn(T + '/api', ['serve', String(PORT), T + '/ls.json'], {stdio: ['ignore', 'pipe', 'inherit']}); await new Promise(r => SP.stdout.once('data', r)) };
const LIST = T + '/persist/etc/rudolf/tt-approved', health = () => { try { return fs.readFileSync(T + '/persist/var/log/health.log', 'utf8') } catch (e) { return '' } };
(async () => {
  use('one'); await serve(); const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const cx = await b.newContext({viewport: {width: 1280, height: 900}}); const p = await cx.newPage();
  await p.route('**/api/lsync*', r => r.fulfill({contentType: 'application/json', body: '{"ok":true,"gen":1}'}));   // (the storage copy is not this test's: the accounts are rudolfd's, deskls.js)
  const errs = [], posts = [];
  p.on('pageerror', e => { if (/ttp|places|secPanel|elevate/.test((e.stack || '') + e.message)) errs.push(e.message) }); p.on('request', r => { if (/\/api\/(tt|fresh)\//.test(r.url()) && r.method() == 'POST') posts.push(r.url().split('/api/')[1].replace(/id=\w+-/, 'id=HASH-')) });
  const q = (s, a) => p.evaluate(s, a);
  const load = async () => { const rs = await p.goto(U); await p.waitForFunction(() => typeof ttProbe == 'function' && typeof settings == 'function' && window.RUDOLFD, null, {timeout: 40000}); await wait(700); return rs.headers()['content-security-policy'] || '' };
  const places = () => q(async t => (await fetch('/api/tt/places', {headers: {'X-Rudolf-Token': t}})).json(), TOK);
  const as = n => q(([rec, n]) => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); ACCTS = JSON.parse(rec).accts; USER = ACCTS.find(a => a.n == n); return USER.r }, [REC, n]);
  const open = async () => { await q("(()=>{if(window.SW&&SW.el&&document.body.contains(SW.el)){SW._ok=1;SW.close()}settings('sec');return 1})()"); await p.waitForSelector('.ttp64 h4', {timeout: 9000}); await wait(400) };
  const sec = () => q(() => { const b = document.querySelector('.ttp64'); return {h: b.querySelector('h4').textContent, none: !!b.querySelector('.ttpn'), after: b.previousElementSibling && b.previousElementSibling.className, ref: [...b.querySelectorAll('.ttpr .ttpi')].map(x => ({t: x.firstElementChild.textContent, c: x.querySelector('.ttpc').textContent, b: x.querySelector('button') ? (x.querySelector('button').disabled ? 'off' : 'on') : x.lastElementChild.textContent})), ap: [...b.querySelectorAll('.ttpo .ttpi')].map(x => ({t: x.firstElementChild.textContent, c: x.querySelector('.ttpc').textContent, b: x.querySelector('button').disabled ? 'off' : 'on'}))} });
  const strict = o => ['other', 'adj', 'own line', 'script', 'src', 'default', 'evil'].filter(k => !/Error$/.test(o[k])).concat(o.pwn ? ['ran'] : []);
  // A. as before
  let csp = await load(), o = await q(() => ttProbe());
  ok('1. nothing approved: the place is refused as every other, the policy names no "default", nothing of rudolfd\'s about places in the page', o.put == 'TypeError' && !strict(o).length && o.let === 0 && !/ default/.test(csp) && !o.data, [o, csp.slice(-120)]);
  await wait(900); o = await q(() => ttProbe()); const mine = l => l.refused.filter(x => /el\[k\]=h/.test(x.code));
  // (the browser's own reports to csp/report: report-uri, rudolfd.c serve_index)
  await until(async () => mine(await places()).length == 2, 15000); await wait(1500); const l0 = await places();
  ok('2. refused twice, each place listed once, with the page\'s own code and not what was written', l0.ok && mine(l0).length == 2 && mine(l0).every(x => x.can && x.sink == 'Element innerHTML' && x.file == '-') && !/<b/.test(JSON.stringify(mine(l0))), l0);
  ok('3. ...and nothing was asked when it was refused (no window, no prompt)', !(await q(() => !!document.querySelector('.rmodal'))) && !o.modal && !posts.length, posts);
  // B. Settings › Security
  await as('Bob'); await open(); let s = await sec();
  ok('4. Settings › Security has "Refused by the page\'s HTML check" after System changes; a standard account sees it, its buttons greyed', s.h == "Refused by the page's HTML check" && /fresh64/.test(s.after) && !s.none && s.ref.some(x => x.b == 'off') && !s.ref.some(x => x.b == 'on'), s);
  ok('5. what cannot be approved says why (a script\'s text: never)', s.ref.some(x => /run a script/.test(x.b)), s.ref);
  o = await q(async ([t, id]) => { const r = await fetch('/api/tt/approve?id=' + id, {method: 'POST', headers: {'X-Rudolf-Token': t}}); return [r.status, await r.json()] }, [TOK, mine(l0)[0].id]);
  ok('6. a script in the page asking for it itself, with the page\'s token: refused, nothing kept', o[0] == 403 && o[1].fresh == 'tt/approve' && !fs.existsSync(LIST), o);
  await as('Ann'); await open(); posts.length = 0;
  // (which of the two el[k]=h is ttPut's: the line in the page)
  const src = fs.readFileSync(T + '/www/index.html', 'utf8').split('\n'), PL = src.findIndex(x => x.startsWith('function ttPut(')) + 2, put = l => l.refused.find(x => x.line == PL), press = async () => { await q(n => { [...document.querySelectorAll('.ttpr .ttpi')].find(x => x.firstElementChild.textContent.includes('line ' + n + ' ')).querySelector('.ttpa').click() }, PL) };
  await q('window.__elevTrust=Date.now()'); await press(); await p.waitForSelector('.rmodal .ep', {timeout: 8000}); const pr = await q(() => document.querySelector('.rmodal .rmr').textContent);
  ok('7. Approve this place…: the administrator\'s prompt (even right after another approval), naming the place and what it costs', /^Approve one place the page's HTML check refused: The desktop, line \d+ \(Element innerHTML\)\. This check no longer protects that place\.$/.test(pr) && !posts.length, [pr, posts]);
  await p.click('.rmodal .en'); await wait(600); ok('8. ...cancelled: nothing sent, nothing approved', !posts.length && !fs.existsSync(LIST), posts);
  await press(); await p.waitForSelector('.rmodal .ep'); await p.type('.rmodal .ep', KEYS.Ann.pw); await p.keyboard.press('Enter'); await until(() => fs.existsSync(LIST), 9000); await until(async () => (await sec()).ap.length, 5000); s = await sec();
  ok('9. ...allowed: rudolfd\'s permission for this one request, then the request; shown as approved, by whom and when', posts.length == 2 && posts[0] == 'fresh/grant?for=tt/approve'.replace('/approve', '%2Fapprove') && /^tt\/approve\?id=HASH-\d+$/.test(posts[1]) && s.ap.length == 1 && /: approved by Ann, \d{4}-\d\d-\d\d$/.test(s.ap[0].t) && s.ap[0].b == 'on', [posts, s.ap]);
  if (process.env.SHOT) { await q(() => document.querySelector('.ttp64').scrollIntoView()); await wait(300); await p.screenshot({path: process.env.SHOT}) }
  ok('10. ...the list is rudolfd\'s: nothing of it in the page\'s storage; the health log has the approval', !(await q(() => JSON.stringify(localStorage).includes('tt-approved') || /ttPut|el\[k\]/.test(JSON.stringify(localStorage)))) && /Ann approved ONE refused place/.test(health()), health().slice(-300));
  o = await q(() => ttProbe()); ok('11. the page that is open stays as strict as it was loaded', o.put == 'TypeError' && !strict(o).length, o);
  const rep = await q(async () => (await sysReport('')).text); ok('12. the system report has the approval and the refusals, with the code', /== The page's HTML check \(Trusted Types\)/.test(rep) && /approved \d{4}-\d\d-\d\d: The desktop, line \d+/.test(rep) && /refused: /.test(rep), rep.slice(-900));
  // C. loaded again
  csp = await load(); o = await q(() => ttProbe());
  ok('13. loaded again: the approved place works, also called from inside forEach', o.put == 'went in' && o.html == '<b class="ttp">put</b>' && o.again == 'went in' && o.let === 1, o);
  ok('14. ...every other is still refused: the same code in another function, another sink, another line, a script\'s text and address, any new policy (a "default" too)', !strict(o).length, o);
  ok('15. ...the policy names "default" only now, and the data is out of the page before its code runs', / rudolf-url default(;|$)/.test(csp) && !o.data, csp.slice(-160));
  o = await q(() => { const s = document.createElement('script'); s.type = 'application/json'; s.id = 'rudolfd-tt'; s.append('[["-",1,1,"-"]]'); document.head.prepend(s); const r = ttProbe(); s.remove(); return r });
  ok('16. data a script adds to the page afterwards counts for nothing', !strict(o).length && o.let === 1, o);
  // (1.6.4, the review of item 5) a script that got into the page writes the call stack itself (Chromium: Error.prepareStackTrace) to
  // name the approved place from somewhere else: the stack stays the browser's, and its string is refused
  { const ap = (await places()).approved[0], L = ap.line, C = ap.id.split('-').pop();
    o = await q(([U, L, C]) => { const r = {}, fake = `Error\n    at a (${U}:1:1)\n    at b (${U}:1:1)\n    at c (${U}:${L}:${C})`;
      try { Error.prepareStackTrace = () => fake } catch (e) { r.set = e.name }
      try { Object.defineProperty(Error, 'prepareStackTrace', {value: () => fake}) } catch (e) { r.def = e.name }
      r.still = Error.prepareStackTrace === undefined;
      const d = document.createElement('div'); try { d.innerHTML = '<b class="pwn">pwn</b>'; r.w = d.querySelector('.pwn') ? 'went in' : 'empty' } catch (e) { r.w = e.name }
      r.own = ttProbe().put; return r }, [U.replace(/\/$/, '/'), L, C]);
    ok('16b. a script that writes the call stack itself (Error.prepareStackTrace) to name the approved place: it cannot, and its string is refused; the place itself still works', o.still && o.def == 'TypeError' && o.w == 'TypeError' && o.own == 'went in', o) }
  // D. the next releases
  use('moved'); await serve(); await load(); o = await q(() => ttProbe()); const l1 = await places();
  ok('17. a release where the same code moved: still approved, at its new line; every other still refused', o.put == 'went in' && !strict(o).length && l1.approved.length == 1 && l1.approved[0].line != PL, [o, l1.approved]);
  await as('Ann'); await open(); await q("document.querySelector('.ttpx').click()"); await until(() => !fs.existsSync(LIST), 5000); s = await sec(); const keep = fs.existsSync(LIST); csp = await load(); o = await q(() => ttProbe());
  ok('18. Remove: no prompt; loaded again, the place is refused again', !keep && !s.ap.length && o.put == 'TypeError' && !/ default/.test(csp), [s.ap, o]);
  { const src2 = fs.readFileSync(T + '/www/index.html', 'utf8').split('\n'), isPut = x => x.can && src2[x.line - 2].startsWith('function ttPut('); await until(async () => mine(await places()).some(isPut), 15000); const x = mine(await places()).find(isPut); const n = await q(async ([t, id, pw]) => { const h = {'X-Rudolf-Token': t}, g = await (await fetch('/api/fresh/grant?for=tt/approve', {method: 'POST', headers: h, body: JSON.stringify({n: 'Ann', p: pw})})).json(); return (await fetch('/api/tt/approve?id=' + id, {method: 'POST', headers: {...h, 'X-Rudolf-Fresh': g.grant}})).status }, [TOK, x.id, KEYS.Ann.pw]); const was = fs.existsSync(LIST);
    use('converted'); await serve(); csp = await load(); o = await q(() => ttProbe()); const l2 = await places();
    ok('19. the release that converted it: the approval dropped at its first start, said in the health log, the policy strict again; the place works by itself', n == 200 && was && !fs.existsSync(LIST) && !l2.approved.length && /not in this release any more/.test(health()) && o.put == 'went in' && /&lt;b class=ttp&gt;|&lt;b/.test(o.html) && !strict(o).length && !/ default/.test(csp), [n, was, o, l2.approved]) }
  ok('20. no error in the page\'s own code for it', !errs.length, errs);
  await b.close(); SP.kill(); fs.rmSync(T, {recursive: true, force: true});
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); SP && SP.kill(); process.exit(1) });
