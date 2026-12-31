// 1.6.5 (found on the owner's Asus, 2026-12-31): the security settings (bd95sec: website blocking, the antivirus, unknown file types) reach the
// windows that are open, each its own page on Native and in the encrypted Oracle: oneapp59.js oaSecTake, saveSec, settings_sec.c foot().
// node secset165_t.js [chrome]    GPL-2.0-or-later.
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 500) : '')) };
const T = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff'};
const M = {calls: [], session: null, ls: {}};
// the lsync copy's flush, as rudolfd's page has it (the stand-in records it)
const LS = "window.__rudolfLsFlush=()=>fetch('/api/lsync',{method:'POST',headers:{'X-Rudolf-Token':'t'},body:'{}'});";
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  const bs = []; q.on('data', d => bs.push(d)); q.on('end', () => { if (u == '/api/desktop/apps' || u == '/api/desktop/wallpaper') M[u.slice(13)] = {q: qs, b: Buffer.concat(bs)};
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0' + (M.engine ? ',engine:"' + M.engine + '"' : '') + '};' + LS + '</script>')) }
    if (u.startsWith('/api/')) { M.calls.push(q.method + ' ' + u.slice(5));
      if (u == '/api/lsync' && q.method == 'GET' && qs) { const k = new URLSearchParams(qs).get('key'); s.writeHead(M.lsfail ? 500 : 200, {'content-type': 'application/json'}); return s.end(JSON.stringify({ok: true, v: k in M.ls ? M.ls[k] : null})) }
      if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000);
      if (u == '/api/devlink' && M.devlink) { s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(M.devlink)) }
      if (u == '/api/desktop/session') { if (!M.session) { s.writeHead(404, {'content-type': 'application/json'}); return s.end('{"ok":false,"error":"no native session"}') }
        s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(M.session)) }
      s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(+process.env.SEC165_PORT || 8671, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
const URL0 = 'http://127.0.0.1:' + (+process.env.SEC165_PORT || 8671) + '/';
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1100, height: 760}});
  const errs = []; const watch = p => p.on('pageerror', e => { if (/\boa[A-Z]|oneapp|ONEAPP|userLogin/.test(e.stack || '')) errs.push(e.message) });
  // an account made and signed in as the page does, with a file in its home folder
  let p = await ctx.newPage(); watch(p);
  await p.goto(URL0); await p.waitForFunction(() => typeof oaOpen == 'function' && typeof acctNew == 'function', null, {timeout: 30000});
  const acct = await p.evaluate(`(async()=>{svj('bd95setup',1);['oobe'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    const a=await acctNew('Ann','pw-one','admin');ACCTS=[a];window.__sys=1;saveUser();USER=a;await userLogin(a,'pw-one');
    HOME.DOCUMENTS['NOTE.TXT']='written before';fsSave();fsFlush();await new Promise(r=>setTimeout(r,800));
    const hex=u=>[...new Uint8Array(u)].map(x=>x.toString(16).padStart(2,'0')).join('');
    return {id:a.id,pk:hex(await pbkBits('pw-one',a.ks,256)),fk:hex(FKRAW)}})()`);
  await p.close();
  ok('0. the account was made and signed in once (its file key exists)', acct.fk && acct.fk.length == 64, acct);
  M.session = {ok: true, id: acct.id, n: 'Ann', r: 'admin', pk: acct.pk, fk: acct.fk};
  const open = async (hash, init) => { const pg = await ctx.newPage(); watch(pg); if (init) await pg.addInitScript(init);
    await pg.goto(URL0 + hash); await pg.waitForFunction(() => typeof oaOpen == 'function', null, {timeout: 30000}); return pg };
  // two windows open: Oracle's and another app's
  const post = "window.__posts=[];window.webkit={messageHandlers:{rudolfNative:{postMessage:m=>__posts.push(m)}}};";
  const o = await open('#app=browser', post), c = await open('#app=calc', post); await o.waitForSelector('.win.oamain', {timeout: 30000}); await c.waitForSelector('.win.oamain', {timeout: 30000});
  const sec = pg => pg.evaluate('JSON.stringify({b:SECC.fw.block,on:SECC.fw.on,mode:SECC.fw.mode,av:SECC.av.on,unk:SECC.pol.unk,same:JSON.stringify(SECC)==JSON.stringify(SECW)})').then(JSON.parse);
  const s0 = await sec(o); ok('1. before: nothing blocked, unknown file types stopped by the rule as it comes', s0.b.length == 0 && s0.unk === false && s0.same, s0);
  // Settings (a native program) saved them in rudolfd's copy and told the shell, which tells every window
  await o.evaluate("window.__rt=[];SHELL=1;window.shellSend=m=>__rt.push(m)").catch(() => {});
  M.ls['bd95sec'] = JSON.stringify({fw: {on: true, mode: 'open', block: ['bad.example'], trust: []}, av: {on: false, act: 'ask'}, pol: {unk: true, scripts: false}});
  await o.evaluate(`__oaSetIn(${JSON.stringify(acct.id)})`); const s1 = await sec(o);
  ok('2. a change applied in Settings reaches the Oracle that is open', s1.b[0] == 'bad.example' && s1.av === false && s1.unk === true && s1.same, s1);
  ok('3. ...and is in its storage for the next window', await o.evaluate("JSON.parse(localStorage.getItem('bd95sec')).pol.unk") === true);
  await c.evaluate("SECW.av.act='mine'"); await c.evaluate(`__oaSetIn(${JSON.stringify(acct.id)})`); const w = await c.evaluate("[SECC.pol.unk,SECW.av.act]");
  ok('4. what a window has not applied yet stays in its boxes', w[0] === true && w[1] == 'mine', w);
  M.lsfail = 1; await o.evaluate(`__oaSetIn(${JSON.stringify(acct.id)})`); M.lsfail = 0; let bad = 0;
  for (const v of ['nonsense', '[]', 'null', '{"fw":{"block":"x"}}', '{"fw":{"trust":[1]}}']) { M.ls['bd95sec'] = v; await o.evaluate(`__oaSetIn(${JSON.stringify(acct.id)})`); const s = await sec(o); if (s.b[0] != 'bad.example' || !s.unk) bad++ }
  ok('5. what cannot be read, or is no such setting, changes nothing (never back to less protection)', bad == 0, bad);
  M.ls['bd95sec'] = JSON.stringify({fw: {block: []}}); await o.evaluate("__oaSetIn('someone-else')"); ok('6. told for another account: left alone', (await sec(o)).unk === true);
  // saved in a window: the shell told, after rudolfd's copy
  const n0 = await o.evaluate('__posts.length'), l0 = M.calls.filter(x => x == 'POST lsync').length; await o.evaluate("SECC.fw.block.push('two.example');saveSec()"); await wait(900);
  const ps = await o.evaluate(`JSON.stringify(__posts.slice(${n0}))`); ok('7. saved in a window: written to rudolfd, then the shell is told', /"op\\?":\\?"set/.test(ps) && M.calls.filter(x => x == 'POST lsync').length > l0, ps);
  ok('8. no errors of the page', errs.length == 0, errs);
  const SC = fs.readFileSync(path.join(__dirname, '../../sys/apps/settings_sec.c'), 'utf8'), f = SC.slice(SC.indexOf('static void foot('), SC.indexOf('static void foot(') + 1800);
  ok('9. Settings (settings_sec.c) tells the shell after it saved them', f.indexOf('set_ls_set("bd95sec"') > 0 && f.indexOf('rui_shell(SW, "setsaved")') > f.indexOf('set_ls_set("bd95sec"'));
  await b.close(); srv.close(); const n = R.filter(Boolean).length; console.log(`${n}/${R.length} passed`); process.exit(n == R.length ? 0 : 1);
})().catch(e => { console.error('FAIL', e); process.exit(1) });
