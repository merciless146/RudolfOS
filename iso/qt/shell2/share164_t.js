// 1.6.4 (docs/plan-1.6.4.md Part 20, item 11): the HP desktop's report of 2026-12-19 (a Samba share, \\DADDIO-MINT.local\John's Stuff\Documents),
// in Chromium, Standard's page (the baseline; Native's own run, with real keys and mouse: iso/qt/native/share164_t.js). A stand-in rudolfd
// whose share is a real folder of this test's, so what the page copies, moves and deletes really happens.
//   1. the sign-in box: each of its fields, check boxes and buttons inside it, in its flow, none over another (its password box's class
//      was the network flyout's, .np: fixed, as wide as the screen, over "Connect as a guest");
//   2. a network change while the box is open (the tray's netUpd): nothing thrown, the password box left as it is (the flyout's code took
//      it for its panel: document.querySelector('.np'));
//   3. the address with a folder after the share (\\DADDIO-MINT.local\John's Stuff\Documents): opened there; a folder that is not there:
//      the share's top, said;
//   4. a folder dragged with the mouse from the share onto Documents in the places: moved there with what is in it (names with
//      apostrophes and spaces), gone from the share;
//   5. File Explorer's items are not text to select (WebKit left a selection across the rows a drag went over; Chromium starts none).
//   node share164_t.js      (build iso/www first; port 8664, or SHARE164_PORT)
const pw = require('playwright'); const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = +process.env.SHARE164_PORT || 8664;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const SP = '/run/rudolf/shares/1001/0123456789abcdef', REAL = fs.mkdtempSync(path.join(os.tmpdir(), 'share164-')), BOB = path.join(REAL, 'Documents', "Bob's Photos 2024");
fs.mkdirSync(path.join(BOB, 'sub dir'), {recursive: true}); fs.writeFileSync(path.join(BOB, 'a.txt'), 'alpha'); fs.writeFileSync(path.join(BOB, 'sub dir', "it's b.txt"), 'beta');
fs.writeFileSync(path.join(REAL, 'Documents', 'loose.txt'), 'loose');
const real = p => p && (p == SP || p.startsWith(SP + '/')) && !p.includes('/.') ? REAL + p.slice(SP.length) : null; const calls = []; let open = false;
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const sp = new URLSearchParams(qs || ''); const bs = [];
  q.on('data', d => bs.push(d)); q.on('end', () => { const body = Buffer.concat(bs); const J = (x, st) => { s.writeHead(st || 200, {'content-type': 'application/json'}); s.end(JSON.stringify(x)) };
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'}); return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (!u.startsWith('/api/')) { const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() } s.writeHead(200); return fs.createReadStream(f).pipe(s) }
    const a = u.slice(5); calls.push(q.method + ' ' + a + (qs ? '?' + qs : ''));
    if (a == 'events/wait') return setTimeout(() => J({ok: true, events: []}), 20000);
    if (a == 'disks') return J({ok: true, disks: []});
    if (a == 'shares/found') return J({ok: true, servers: []});
    if (a == 'shares/open' && q.method == 'GET') return J({ok: true, uid: 1001, shares: open ? [{id: '0123456789abcdef', server: 'DADDIO-MINT.local', share: "John's Stuff", user: 'john', ver: '3', encrypted: true, guest: false, ip: '', path: SP}] : []});
    if (a == 'shares/open') { const [us, p] = body.toString().split('\n'); if (us != 'john' || p != 'share-pw') return J({ok: false, error: 'The name or password is not right, or this name may not open it.', why: 'password'}, 401);
      open = true; return J({ok: true, id: '0123456789abcdef', path: SP, server: sp.get('server'), share: sp.get('share'), ip: '', ver: '3', encrypted: true, kept: false, already: false}) }
    const P = sp.get('path'), F = real(P);
    if (/^fs\//.test(a) && !F) return J({ok: false, error: 'not a place this account can reach'}, 403);
    try {
      if (a == 'fs/list') return fs.statSync(F).isDirectory() ? J({ok: true, items: fs.readdirSync(F).map(n => { const st = fs.statSync(path.join(F, n)); return {name: n, dir: st.isDirectory(), size: st.isDirectory() ? 0 : st.size, mtime: st.mtimeMs | 0} })}) : J({ok: false, error: 'no such folder'}, 404);
      if (a == 'fs/tree') { const out = []; const walk = (d, rel) => fs.readdirSync(d).forEach(n => { const f = path.join(d, n), st = fs.statSync(f), p = rel ? rel + '/' + n : n; out.push({p, dir: st.isDirectory(), size: st.isDirectory() ? 0 : st.size, mtime: st.mtimeMs | 0}); if (st.isDirectory()) walk(f, p) }); walk(F, ''); return J({ok: true, items: out}) }
      if (a == 'fs/read') { s.writeHead(200, {'content-type': 'application/octet-stream'}); return s.end(fs.readFileSync(F)) }
      if (a == 'fs/hash') return J({ok: true, sha256: crypto.createHash('sha256').update(fs.readFileSync(F)).digest('hex')});
      if (a == 'fs/delete') { fs.statSync(F).isDirectory() ? fs.rmdirSync(F) : fs.unlinkSync(F); return J({ok: true, message: 'deleted'}) }
    } catch (e) { return J({ok: false, error: 'not found'}, 404) }
    if (/^fs\//.test(a)) return J({ok: false, error: 'not in this test'}, 404);
    if (a == 'home') return J({ok: true, supported: false, accounts: []});
    if (/^sys\//.test(a)) return J({ok: false, error: 'not in this test'}, 404);
    return J({ok: true, message: 'done'}) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(pg, js, ms) { const t = Date.now() + (ms || 8000); for (;;) { let v; try { v = await pg.evaluate(js) } catch (e) { v = null } if (v || Date.now() > t) return v; await wait(150) } }
const BOX = `(()=>{const o=document.querySelector('.rmodal');if(!o)return null;const b=o.querySelector('.rmbox').getBoundingClientRect(),f=e=>{const r=e.getBoundingClientRect();return {c:e.className||e.type,x:r.left,y:r.top,w:r.width,h:r.height,pos:getComputedStyle(e).position}};
  return {box:{x:b.left,y:b.top,w:b.width,h:b.height},el:[...o.querySelectorAll('.rmbox input,.rmbox button')].filter(e=>e.offsetParent&&!e.closest('details:not([open])')).map(f)}})()`;
const inside = (b, e) => e.x >= b.x - 1 && e.y >= b.y - 1 && e.x + e.w <= b.x + b.w + 1 && e.y + e.h <= b.y + b.h + 1;
const over = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
const ADDR = v => `(()=>{const a=[...document.querySelectorAll('.xp25 .ad')].pop();a.value=${JSON.stringify(v)};a.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));return 1})()`;
(async () => {
  const errs = []; const b = await pw.chromium.launch(); const p = await (await b.newContext({viewport: {width: 1400, height: 900}})).newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:' + PORT + '/'); await p.waitForFunction(() => typeof acctNew == 'function' && typeof explorer == 'function' && typeof netAsk == 'function', null, {timeout: 30000});
  await p.evaluate(`(async()=>{svj('bd95setup',1);['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});const a=await acctNew('Ann','pw-one','admin');ACCTS=[a];saveUser();USER=a;await userLogin(a,'pw-one');fsSave();await new Promise(r=>setTimeout(r,800))})()`);
  await p.evaluate(`(()=>{wins.slice().forEach(w=>w.close());const W=explorer();W.el.style.cssText='left:20px;top:20px;width:900px;height:600px';window.WA=W;return 1})()`); await wait(800);
  await p.evaluate(ADDR("\\\\DADDIO-MINT.local\\John's Stuff\\Documents")); const bx = await until(p, BOX), els = (bx && bx.el) || [];
  ok('1. the sign-in box: each of its fields, check boxes and buttons inside it, in its flow, none over another (the password box too)', bx && els.length == 6 && els.every(e => inside(bx.box, e) && e.pos == 'static') && !els.some((e, i) => els.some((f, j) => j > i && over(e, f))), bx);
  await p.fill('.rmodal input[autocomplete=username]', 'john'); await p.fill('.rmodal input[type=password]', 'share-pw');
  const n0 = errs.length, nu = await p.evaluate(`(()=>{try{netUpd();return 'ok'}catch(e){return String(e)}})()`), pv = await p.evaluate(`(()=>{const i=document.querySelector('.rmodal input[type=password]');return JSON.stringify([i.value,i.children.length,getComputedStyle(i).position])})()`);
  ok('2. a network change while the box is open (the tray\'s netUpd): nothing thrown, the password box left as it was', nu == 'ok' && errs.length == n0 && pv == '["share-pw",0,"static"]', [nu, pv, errs.slice(n0)]);
  await p.click('.rmodal input[type=checkbox]'); const gOn = await p.evaluate(`document.querySelector('.rmodal input[type=checkbox]').checked`); await p.click('.rmodal input[type=checkbox]');   /* (Playwright refuses a click on something covered) */
  await p.evaluate(`(()=>{const o=document.querySelector('.rmodal');[...o.querySelectorAll('button')].pop().click();return 1})()`);
  const at = await until(p, `(()=>{const v=[...document.querySelectorAll('.xp25 .ad')].pop().value;return /Documents$/.test(v)&&document.querySelectorAll('.xp25 tr[data-k]').length==2?v:null})()`, 8000);
  ok("3. connected (the guest box takes a click): the share opened at Documents, the folder after the share in the address", gOn && !!at, [gOn, await p.evaluate(`[...document.querySelectorAll('.xp25 .ad')].pop().value+' | '+(document.querySelector('.xp25 .stat')||{}).textContent`)]);
  // a folder dragged with the mouse onto Documents in the places
  const rect = sel => p.evaluate(`(()=>{const e=${sel};if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x+Math.min(60,r.width/2),y:r.y+r.height/2}})()`);
  const s0 = await rect(`[...document.querySelectorAll('.xp25 tr[data-k]')].find(t=>/Bob/.test(t.textContent))`), d0 = await rect(`[...document.querySelectorAll('.xsi')].find(e=>/^📄Documents$/.test(e.textContent.trim()))`);
  if (s0 && d0) { await p.mouse.move(s0.x, s0.y); await p.mouse.down(); await p.mouse.move(s0.x + 10, s0.y + 5, {steps: 3}); await p.mouse.move(d0.x, d0.y, {steps: 12}); await wait(100); await p.mouse.up() }
  const got = await until(p, `(()=>{const v=node(homePath('DOCUMENTS'))["BOB'S PHOTOS 2024"];return v&&v['A.TXT']&&v['SUB DIR']&&v['SUB DIR']["IT'S B.TXT"]?JSON.stringify(v):null})()`, 10000); for (let i = 0; i < 20 && fs.existsSync(BOB); i++) await wait(250);
  ok("4. Bob's Photos 2024 dragged from the share onto Documents: there with what is in it, gone from the share (moved)", got && /"A.TXT":"alpha"/.test(got) && /"SUB DIR":\{"IT'S B.TXT":"beta"\}/.test(got) && !fs.existsSync(BOB), [got, fs.existsSync(BOB), calls.filter(c => /fs\/(tree|delete)/.test(c)).length]);
  const us = await p.evaluate(`[...document.querySelectorAll('.xp25 tr[data-k]')].slice(0,1).map(t=>getComputedStyle(t).userSelect+'/'+getComputedStyle(t).webkitUserSelect).join()`);
  await p.evaluate(ADDR('\\\\DADDIO-MINT.local\\John\'s Stuff\\Nowhere')); await wait(300);
  await until(p, BOX); await p.fill('.rmodal input[autocomplete=username]', 'john'); await p.fill('.rmodal input[type=password]', 'share-pw'); await p.evaluate(`[...document.querySelector('.rmodal').querySelectorAll('button')].pop().click()`);
  const miss = await until(p, `(()=>{const v=[...document.querySelectorAll('.xp25 .ad')].pop().value,s=(document.querySelector('.xp25 .stat')||{}).textContent;return /no folder Nowhere/.test(s)?v+' | '+s:null})()`, 6000);
  ok('5. File Explorer\'s items are not text to select; a folder in the address that is not there: the share\'s top, said', /none/.test(us) && /John's Stuff \|/.test(miss || ''), [us, miss]);
  ok('no page error', !errs.length, errs);
  await b.close(); srv.close(); fs.rmSync(REAL, {recursive: true, force: true}); const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error(e); fs.rmSync(REAL, {recursive: true, force: true}); process.exit(1) });
