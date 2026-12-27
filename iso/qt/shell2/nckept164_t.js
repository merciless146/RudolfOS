// 1.6.4 (2026-12-25): on Native every app's window is a page with its own copy of the notifications' list. One window's
// notification must not wipe out another's from the kept list, nor bring back what was cleared; and Standard's one page keeps
// its list as before.   node nckept164_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 500) : '')) };
const srv = http.createServer((q, s) => { const u = q.url.split('?')[0];
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'))) }
  const f = path.join(WWW, u); if (fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200); return s.end(fs.readFileSync(f)) }
  s.writeHead(404); s.end() }).listen(8646, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const open = async (ctx, hash) => { const p = await ctx.newPage(); await p.goto('http://127.0.0.1:8646/' + hash);
    await p.waitForFunction(() => typeof notify == 'function' && window.__notifCentre && typeof NCK == 'function', null, {timeout: 40000});
    await p.evaluate(() => { USER = {n: 'test', id: 'test', r: 'user'}; NC = ld(NCK(), []) }); return p };
  const say = (p, t, o) => p.evaluate(([t, o]) => { notify(t, '', o || {}) }, [t, o]);
  const kept = p => p.evaluate(() => ld(NCK(), []).map(x => x.t).join(','));
  // Native: two windows open before either says anything
  const nat = await b.newContext(); await nat.addInitScript(() => { window.webkit = {messageHandlers: {rudolfNative: {postMessage() {}}}} });
  const A = await open(nat, '#app=notepad&w=1'), B = await open(nat, '#app=calc&w=2');
  ok('0. both are windows of the native desktop', await A.evaluate(() => !!ONEAPP && oaOut()) && await B.evaluate(() => !!ONEAPP && oaOut()));
  await say(A, 'one'); await say(B, 'two'); ok('1. the second window keeps the first one\'s notification', await kept(A) == 'two,one', await kept(A));
  await say(A, 'three'); ok('2. and the first the second\'s, newest first, none twice', await kept(B) == 'three,two,one', await kept(B));
  await say(B, 'hush', {quiet: true}); ok('3. a quiet one is still not kept', await kept(A) == 'three,two,one', await kept(A));
  await B.evaluate(() => { svj(NCK(), []) }); await say(A, 'four'); ok('4. what another window cleared does not come back', await kept(B) == 'four', await kept(B));
  await A.evaluate(() => localStorage.setItem(NCK(), '{broken')); await say(A, 'five');
  let k5 = ''; for (let i = 0; i < 40 && !/^five/.test(k5 = await kept(B)); i++) await new Promise(r => setTimeout(r, 50));   // (the other window hears of a change a moment later)
  ok('5. a kept list that cannot be read does not stop a notification', /^five/.test(k5), k5);
  await B.evaluate(() => { svj(NCK(), []) }); for (let i = 0; i < 64; i++) await say(i % 2 ? A : B, 'n' + i);
  ok('6. 60 at most, the newest', await A.evaluate(() => { const L = ld(NCK(), []); return L.length == 60 && L[0].t == 'n63' && L[59].t == 'n4' }), await kept(A));
  // Standard: one page
  const std = await b.newContext(), P = await open(std, ''); const act = await P.evaluate(() => { let n = 0; notify('s1', '', {action: () => n++}); notify('s2', ''); const x = NC.find(x => x.t == 's1'); x.act && x.act(); return n + ' ' + ld(NCK(), []).map(x => x.t).join(',') });
  ok('7. Standard: the list as before, its actions too', act == '1 s2,s1', act);
  await b.close(); srv.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
