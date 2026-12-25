// 1.6.4 ("reading 'id'" of nothing, now and then in dl155_t.js 16 and zipnames163_t.js 16 on GitHub): the Bluetooth files' list (btfiles64.js)
// and the clouds' (cloud64.js) are asked of rudolfd after a sign-in; an answer that came after the account had signed out was taken for it, and
// USER, nobody by then, was read. A stand-in rudolfd holds both answers until the account is out:
//   1. both were asked while signed in   2. their answers, late, make no page error and are not kept   3. signed in, both are kept as before
//   node signoutreq164_t.js [CHROME]   (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 500) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));
let HOLD = false; const HELD = [];
const ANS = {'bt/files': {ok: true, transfers: [{id: 't1', state: 'done'}]}, cloud: {ok: true, who: 'account', clouds: [{id: '0123456789abcdef', name: 'Box', state: 'ready'}]}};
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); q.resume(); q.on('end', () => {
  if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
  if (u == '/api/events/wait') return setTimeout(() => s.end('{"ok":true,"events":""}'), 20000);
  if (u.startsWith('/api/')) { const a = u.slice(5), go = () => { s.writeHead(200, {'content-type': 'application/json'}); s.end(JSON.stringify(ANS[a] || {ok: true, items: []})) }; if (HOLD && ANS[a]) return HELD.push([a, go]); return go() }
  const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': /\.js$/.test(f) ? 'text/javascript' : 'application/octet-stream'}); s.end(fs.readFileSync(f)) }) }).listen(8798, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}), p = await b.newPage(), errs = []; p.on('pageerror', e => { if (!/volUpd|debian/.test(e.stack || '')) errs.push(e.message) });
  await p.goto('http://127.0.0.1:8798/'); await p.waitForFunction(() => typeof btfLoad == 'function' && typeof clLoad == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db, null, {timeout: 30000});
  await p.evaluate(async () => { svj('bd95setup', 1); ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); window.__sys = window.__sys || {};
    ACCTS.length = 0; ACCTS.push({n: 'ann', id: 'u-ann', h: await pwMake('a1'), r: 'user'}); saveUser(); USER = ACCTS[0]; await userLogin(USER, 'a1') }); await wait(2500);
  HOLD = true; await p.evaluate(() => { btfLoad(); clLoad() }); await wait(400);
  ok('1. both lists asked while signed in', HELD.some(x => x[0] == 'bt/files') && HELD.some(x => x[0] == 'cloud'), HELD.map(x => x[0]));
  await p.evaluate(() => { userLogout(); USER = null; BTF.list = []; BTF.ok = false; CL.list = [] }); HOLD = false; HELD.splice(0).forEach(x => x[1]()); await wait(700);
  const l = await p.evaluate(() => [BTF.list.length, CL.list.length]);
  ok('2. the answers, after the sign-out: no page error, nothing kept', !errs.length && l.join() == '0,0', {errs, l});
  await p.evaluate(async () => { USER = ACCTS[0]; await userLogin(USER, 'a1') }); await wait(2500); await p.evaluate(async () => { await btfLoad(); await clLoad() });
  const m = await p.evaluate(() => [BTF.list.length, CL.list.length, BTF.who, CL.uid]);
  ok('3. signed in again: both kept, as this account\'s', m.join() == '1,1,u-ann,u-ann', m);
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
