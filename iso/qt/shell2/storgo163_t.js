// 1.6.3 (the owner at the Dell, 2026-11-30: native Settings' buttons that did nothing): the page of one action the native Settings asks
// for ("storgo W": index.html#app=do-storgo&w=W&p=ARG, oneapp59.js A.storgo), in Chromium with a stand-in rudolfd, signed in from the
// native session as oneapp59_t.js does. Each of the actions User Settings and Developer ask (which no page of one action had) opens the
// page's own dialog or window: the authenticator app, another account's password reset, administrators' access to your files (the
// administrator's prompt asked here), the publisher key, Apply's changes (the page's own User Settings); System health's Last starts
// opens its window; an account's change made there is kept (saveUser: "only Settings writes the accounts" let none of them through),
// while a page of another action still writes no account.   node storgo163_t.js [CHROME]   (port 8783)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www'); const PORT = +process.env.STORGO163_PORT || 8783;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const T = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff'};
const M = {calls: [], session: null};
const LS = "window.__rudolfLsFlush=()=>fetch('/api/lsync',{method:'POST',headers:{'X-Rudolf-Token':'t'},body:'{}'});";
const srv = http.createServer((q, s) => { const [u0] = q.url.split('?'); const u = decodeURIComponent(u0);
  q.on('data', () => {}); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};' + LS + '</script>')) }
    if (u.startsWith('/api/')) { M.calls.push(q.method + ' ' + u.slice(5));
      if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":[]}') }, 20000);
      if (u == '/api/desktop/session') { if (!M.session) { s.writeHead(404, {'content-type': 'application/json'}); return s.end('{"ok":false,"error":"no native session"}') }
        s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(M.session)) }
      if (u == '/api/system/starts') { s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true,"starts":[]}') }
      s.writeHead(200, {'content-type': 'application/json'}); return s.end('{"ok":true}') }
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': T[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
const URL0 = 'http://127.0.0.1:' + PORT + '/';
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1000, height: 720}});
  const errs = []; const watch = p => p.on('pageerror', e => errs.push(e.message));
  let p = await ctx.newPage(); watch(p);
  await p.goto(URL0); await p.waitForFunction(() => typeof oaOpen == 'function' && typeof acctNew == 'function', null, {timeout: 30000});
  const acct = await p.evaluate(`(async()=>{svj('bd95setup',1);['oobe'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    const a=await acctNew('Ann','pw-one','admin'),bb=await acctNew('Bob','pw-two','user');ACCTS=[a,bb];window.__sys=1;saveUser();USER=a;await userLogin(a,'pw-one');
    fsSave();fsFlush();await new Promise(r=>setTimeout(r,800));
    const hex=u=>[...new Uint8Array(u)].map(x=>x.toString(16).padStart(2,'0')).join('');
    return {id:a.id,bob:bb.id,pk:hex(await pbkBits('pw-one',a.ks,256)),fk:hex(FKRAW)}})()`);
  await p.close();
  ok('0. two accounts made, Ann (an administrator) signed in once', acct.fk && acct.fk.length == 64 && acct.bob, acct);
  M.session = {ok: true, id: acct.id, n: 'Ann', r: 'admin', pk: acct.pk, fk: acct.fk};
  const open = async hash => { const pg = await ctx.newPage(); watch(pg); await pg.addInitScript(() => { const t = setInterval(() => { if (typeof bzWhy == 'function' && !window.__bzw) { window.__bzw = []; const o = bzWhy; bzWhy = (...a) => { window.__bzw.push(a); return o(...a) }; clearInterval(t) } }, 1) }); await pg.goto(URL0 + hash); await pg.waitForFunction(() => typeof oaOpen == 'function' && typeof USER == 'object' && USER && USER.n == 'Ann', null, {timeout: 30000}); return pg };
  const seen = async (pg, js, ms) => { for (let i = 0; i < (ms || 8000) / 200; i++) { try { if (await pg.evaluate(js)) return true } catch (e) {} await wait(200) } return false };
  const modalText = "[...document.querySelectorAll('.rmodal,.otpset')].map(e=>e.textContent).join(' | ')";
  const CASES = [
    ['otpsetup', '', "!!document.querySelector('.otpset')", 'the authenticator app\'s setup (otpSetup) for Ann'],
    ['usrreset', acct.bob, `(${modalText}).includes('Reset the password of Bob')`, 'Bob\'s password reset (acResetDlg)'],
    ['usraa', '', `(${modalText}).includes('Administrator permission')&&(${modalText}).includes('Let administrators open the files of Ann')`, 'the administrator\'s prompt for administrators\' access to Ann\'s files'],
    ['dkmake', '', `(${modalText}).includes('Make a publisher key')`, 'Make a publisher key (dkMakeUI)'],
    ['usrapply', '', "typeof SW=='object'&&!!SW&&SW.sec=='usr'&&!!SW.body.querySelector('.sc')", 'the page\'s own User Settings, to apply the change there'],
    ['starts', '', "[...document.querySelectorAll('.win')].some(w=>/Last starts/.test(w.textContent))", 'System health\'s Last starts window'],
    /* (1.6.4 Part 9, item 1: Storage and backup's Make Rudolf OS larger…, the page's own window; nothing to choose when the plan
       cannot be done, as the stand-in rudolfd's answer here is) */
    ['grow', '', "(()=>{const p=document.querySelector('.grplan'),g=document.querySelector('.grgo');return !!p&&!!g&&g.disabled&&getComputedStyle(document.querySelector('.grsz')).display=='none'})()", 'Make Rudolf OS larger… (its plan read; no size and no button where it cannot be done)'],
    /* (1.6.3 Part 3, native-settings-gaps: Network's "Why does the Wi-Fi drop?", Blitzen asked the page's own question with the Wi-Fi's
       lines; the call itself is watched, as Blitzen's answer needs the installed model) */
    ['wfwhy', '', "(window.__bzw||[]).some(a=>a[0]=='The Wi-Fi keeps dropping or disconnecting'&&a[1]&&a[1].wifi===true)", 'Blitzen asked "The Wi-Fi keeps dropping or disconnecting" with the Wi-Fi\'s lines (bzWhy, as wifi26.js)'],
    /* (Back up here's steps kept for the native page, which shows them under the button: the stand-in has no drive, so the one step
       is that it is not plugged in, kept as the last) */
    ['stkbak', 'sdb1', "(()=>{try{const v=JSON.parse(localStorage.getItem('bd95stkbm:'+uid()));return v.p=='sdb1'&&v.done==1&&v.m=='That drive is not plugged in.'&&v.t>0}catch(e){return false}})()", 'Back up here\'s step kept for the native page (bd95stkbm:ACCT: the drive not plugged in, the last step)']];
  for (const [w, arg, js, what] of CASES) {
    /* (1.6.3: the address as the native shell makes it, rudolf-native.c app_url: the window's number as "w" first, the action's after it) */
    const pg = await open('#app=do-storgo&w=7&sw=1280&sh=800&w=' + w + (arg ? '&p=' + encodeURIComponent(arg) : ''));
    const got = await seen(pg, js); ok(`${w}: "storgo ${w}" opens ${what}`, got, await pg.evaluate(`({modals:${modalText},wins:[...document.querySelectorAll('.win')].map(x=>x.textContent.slice(0,80))})`).catch(e => e.message));
    await pg.close() }
  // an account's change is kept from a page of one action for User Settings (and only from one)
  const mark = async w => { const pg = await open('#app=do-storgo&w=8&sw=1280&sh=800&w=' + w); await wait(1500);
    const r = await pg.evaluate(`(()=>{USER.t163=${JSON.stringify(w)};saveUser();return localStorage.getItem(UKEY)||''})()`); await pg.close(); return r };
  const k1 = await mark('otpsetup'), k2 = await mark('report');
  ok('saveUser: the page of one action for the authenticator app writes the account (its change kept)', /"t163":"otpsetup"/.test(k1), k1.slice(0, 200));
  ok('saveUser: a page of another action (Report a problem) still writes no account', !/"t163":"report"/.test(k2), k2.slice(0, 200));
  ok('no page error from oneapp59.js', !errs.some(e => /storgo|OA_ACCTW|oneapp/.test(e)), errs);
  await b.close(); srv.close();
  console.log(`${R.filter(x => x).length}/${R.length} passed`); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
