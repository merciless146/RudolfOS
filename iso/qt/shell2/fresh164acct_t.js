// 1.6.4 (docs/plan-1.6.4.md Part 12, step 2): the page's half of the accounts' record (core25.js freshAcct, __rudolfLsHeld; the storage
// copy's script in base_v24.html). User Settings' Apply asks rudolfd for the permission with the password it already has (no second
// prompt) and the storage copy sends it with the changed record; a record rudolfd held is asked about once and sent again, or, not
// allowed, put back; the sign-in's move from the older password hash takes the account's own permission. Both ways the copy is sent:
// the whole storage (Chromium, Lite) and the keys changed (the native desktop). A stand-in rudolfd that holds a changed record
// without a permission for the accounts, as rudolfd-fresh.inc does (rudolfd's own checks: iso/qt/host/fresh164_t.sh). (1.6.4 Part 25: check 11,
// the marks of changes not yet sent never keep an accounts' record.)
//   node fresh164acct_t.js [CHROME]
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '../../../iso/www'), PORT = 8667;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const pbk = (pw, salt) => crypto.pbkdf2Sync(pw, Buffer.from(salt, 'base64'), 210000, 32, 'sha256').toString('base64');
const pwMake = pw => { const s = crypto.randomBytes(16).toString('base64'); return 'p2$' + s + '$' + pbk(pw, s) };
const hsh = pw => crypto.createHash('sha256').update('bd95:' + pw).digest('hex');
const PW = {Ann: 'sesame', Ben: 'ben-pw'};
let SW = true, REC = '', ENGINE = 'chromium', PARTS = 0; const grants = {}, log = [], MEAS = new Set();
const check = (a, pw) => { const v = JSON.parse(REC).accts.find(x => x.n == a); if (!v) return false;
  if (v.h.startsWith('p2$')) { const [, s, h] = v.h.split('$'); return pbk(pw, s) == h } return v.h == hsh(pw) };
const api = (a, qs, m, body, hd) => {
  if (a == 'fresh/switch' && m == 'GET') return [200, {ok: true, on: SW, pwmin: 8}];
  if (a == 'fresh/grant' && m == 'POST') { const f = new URLSearchParams(qs).get('for'); let b = {}; try { b = JSON.parse(body) } catch (e) {}
    log.push('grant ' + f + ' ' + (b.n || ''));
    const acc = JSON.parse(REC).accts.find(x => x.n == b.n);
    if (!acc || !check(b.n, b.p) || (f != 'accounts/own' && acc.r != 'admin')) return [403, {ok: false, error: 'Wrong password.'}];
    const g = crypto.randomBytes(32).toString('hex'); grants[g] = f; return [200, {ok: true, grant: g, for: f, ttl: 120}] }
  if (a == 'accounts/newpw' && m == 'POST') { const b = JSON.parse(body), a0 = JSON.parse(REC).accts.find(x => x.n == b.own), [, s, h] = b.h.split('$');   // (1.6.5: rudolfd-fresh.inc api_newpw)
    log.push('newpw' + (b.own ? ' own ' + b.own : ''));
    if (pbk(b.p, s) != h) return [400, {ok: false, error: 'hash'}]; if (b.own ? !a0 || !check(b.own, b.p) : b.p.length < 8) return [b.own ? 403 : 400, {ok: false, error: 'refused'}];
    MEAS.add(b.h); return [200, {ok: true, message: 'measured'}] }
  if (a == 'lsync' && m == 'POST') { let b = {}; try { b = JSON.parse(body) } catch (e) {}
    const nv = b.part ? (b.set || {}).bd95user : (b.data || {}).bd95user, g = hd['x-rudolf-fresh'];
    if (b.part && ENGINE != 'native') log.push('lsync part on chromium?'); if (b.part) PARTS++;
    if (nv === undefined || nv === REC) { log.push('lsync' + (g ? ' (a permission sent with no change)' : '')); return [200, {ok: true, message: 'saved', gen: (b.gen || 0)}] }
    const was = g && grants[g]; if (g) delete grants[g];
    { const old = JSON.parse(REC).accts.map(x => x.h), u = JSON.parse(nv).accts.find(x => !old.includes(x.h) && !MEAS.has(x.h));
      if (u && was != 'accounts/restore') { log.push('lsync record held short ' + u.n); return [200, {ok: true, message: 'saved; held', gen: (b.gen || 0) + 1, held: true, short: true, fresh: 'accounts/change', why: 'Change the accounts'}] } }
    if (!SW || (was && /^accounts\//.test(was))) { REC = nv; log.push('lsync record with ' + (was || 'nothing (off)')); return [200, {ok: true, message: 'saved', gen: b.gen || 0}] }
    const before = JSON.parse(REC).accts.map(x => x.n), now = JSON.parse(nv).accts.map(x => x.n), made = now.filter(n => !before.includes(n));
    log.push('lsync record held' + (g ? ' (with ' + (was || 'unknown') + ')' : ''));
    return [200, {ok: true, message: 'saved; held', gen: (b.gen || 0) + 1, held: true, fresh: 'accounts/change', why: made.length ? 'Make the account ' + made[0] : 'Change the accounts'}] }
  if (a == 'info') return [200, {ok: true, live: 0}];
  return [200, {ok: true}] };
let LS0 = null;
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0);
  let body = ''; q.on('data', d => body += d); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      const boot = JSON.stringify({token: 't', base: '', boot: 'uefi', media: 'disk', live: 0, recovery: 0, engine: ENGINE});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script type="application/json" id="rudolf-ls">' + JSON.stringify(LS0) + '</script><script type="application/json" id="rudolfd-boot">' + boot + '</script>')) }
    if (u.startsWith('/a/')) { const f = path.join(WWW, u); if (fs.existsSync(f)) { s.writeHead(200); return s.end(fs.readFileSync(f)) } }
    if (u.startsWith('/api/')) { if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
      const [st, j] = api(u.slice(5), qs, q.method, body, q.headers); s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(j)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 8000) => { for (let i = 0; i < ms / 100; i++) { if (f()) return true; await wait(100) } return false };
async function run(b, engine, tag) {
  ENGINE = engine; SW = true; log.length = 0; PARTS = 0;
  REC = JSON.stringify({accts: [{n: 'Ann', h: hsh('sesame'), r: 'admin', id: 'uAnn1'}, {n: 'Ben', h: pwMake('ben-pw'), r: 'user', id: 'uBen1'}]});
  LS0 = {gen: 50, data: {bd95user: REC, bd95setup: '1'}};
  const ctx = await b.newContext({viewport: {width: 1280, height: 900}}), p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof freshAcct == 'function' && typeof usrApplyCore == 'function' && window.__rudolfLsAgain, null, {timeout: 30000});
  const q = s => p.evaluate(s);
  await q(`(async()=>{for(let i=0;i<50&&!(ACCTS.length==2&&ACCTS[1].n=='Ben');i++)await new Promise(r=>setTimeout(r,100));['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});USER=ACCTS[0];return 1})()`);
  await wait(2500); log.length = 0;   /* (the page's own first saves) */
  const apply = o => q(`usrApplyCore(Object.assign({op:'',nn:'',p1:'',p2:'',cn:'',cp1:'',cp2:'',cr:'user',pr:new Map(),pdel:new Set()},${JSON.stringify(o)})).then(r=>r,e=>({ok:false,m:'threw '+e.message}))`);
  const modal = () => q("!!document.querySelector('.rmodal')");
  const sent = re => until(() => log.some(x => re.test(x)));
  // 1. the sign-in's move from the older password hash
  const up = await q("pwCheck(ACCTS[0],'sesame')"); await sent(/^lsync record/);
  ok(`${tag} 1. a sign-in with the older password hash: its own permission, from that password, sent with the record moved to the new hash`, up === true && log.join('|') == 'newpw own Ann|grant accounts/own Ann|lsync record with accounts/own' && JSON.parse(REC).accts[0].h.startsWith('p2$'), log);
  // 2. User Settings' Apply: an account made
  log.length = 0; let r = await apply({op: 'sesame', cn: 'Eve', cp1: 'eve-pw-12', cp2: 'eve-pw-12', cr: 'user'}); await sent(/^lsync record/);
  ok(`${tag} 2. User Settings' Apply makes an account: the administrator's permission from the password the form has (no second prompt), sent with the record`, r.ok && !(await modal()) && log.join('|') == 'newpw|grant accounts/change Ann|lsync record with accounts/change' && /"Eve"/.test(REC), [r, log]);
  // 3. a wrong current password: nothing asked of rudolfd
  log.length = 0; r = await apply({op: 'nope', cn: 'Zed', cp1: 'z', cp2: 'z'}); await wait(2000);
  ok(`${tag} 3. a wrong current password: nothing changed, rudolfd not asked`, !r.ok && log.filter(x => /grant|record/.test(x)).length == 0 && !/"Zed"/.test(REC), [r, log]);
  // 4. a standard account's own new password
  await q("USER=ACCTS.find(a=>a.n=='Ben')"); log.length = 0; r = await apply({op: 'ben-pw', p1: 'ben-new-1', p2: 'ben-new-1'}); await sent(/^lsync record/);
  ok(`${tag} 4. a standard account's own new password: its own permission (no administrator), sent with the record`, r.ok && log.join('|') == 'newpw|grant accounts/own Ben|lsync record with accounts/own' && check('Ben', 'ben-new-1'), [r, log]);
  await q("USER=ACCTS.find(a=>a.n=='Ann')");
  // 5. a permission is sent only with the record changed
  log.length = 0; await q("freshAcct('accounts/change','Ann','sesame')"); await q("localStorage.setItem('bd95other',String(Date.now()))"); await wait(2200);
  const l5 = log.slice(); await q("ACCTS.find(a=>a.n=='Eve').r='admin';saveUser()"); await sent(/^lsync record/);
  ok(`${tag} 5. a permission kept is not sent with a save that leaves the accounts as they were, and goes with the next that changes them`, l5.join('|') == 'grant accounts/change Ann|lsync' && log.slice(-1)[0] == 'lsync record with accounts/change', [l5, log]);
  // 6. a change made with no permission (a script's, or a place not converted): held, asked about once, sent again
  await q("pwNew('mal-pw-12').then(w=>{window.__mh=w.h})"); await q("pwNew('mel-pw-12').then(w=>{window.__eh=w.h})"); log.length = 0; await q("ACCTS.push({n:'Mal',h:__mh,r:'admin',id:'uMal1'});saveUser()");
  await p.waitForSelector('.rmodal .ep', {timeout: 8000}); const t6 = await q("document.querySelector('.rmodal .rmr')?.textContent||''");
  await p.type('.rmodal .ep', 'sesame'); await p.keyboard.press('Enter'); await sent(/^lsync record with/);
  ok(`${tag} 6. a record rudolfd held: the administrator asked with rudolfd's words, the record sent again with the permission`, /Make the account Mal/.test(t6) && log.join('|') == 'lsync record held|grant accounts/change Ann|lsync record with accounts/change' && /"Mal"/.test(REC), [t6, log]);
  // 7. ...not allowed: put back, and not sent again
  const recBefore = REC; log.length = 0; await q("ACCTS.push({n:'Mel',h:__eh,r:'admin',id:'uMel1'});saveUser()");
  await p.waitForSelector('.rmodal .ep', {timeout: 8000}); await q("document.querySelector('.rmodal .en').click()"); await wait(800);
  const n7 = await q("[...document.querySelectorAll('*')].some(e=>e.children.length==0&&/change to the accounts was not kept/.test(e.textContent))");
  const a7 = await q("ACCTS.map(a=>a.n).join(',')"), s7 = await q("JSON.parse(localStorage.getItem('bd95user')).accts.map(a=>a.n).join(',')");
  await q("localStorage.setItem('bd95other',String(Date.now()))"); await wait(2200);
  ok(`${tag} 7. not allowed: said, the accounts put back in the page and its storage as rudolfd kept them, later saves leave them alone`, n7 && !/Mel/.test(a7) && !/Mel/.test(s7) && REC == recBefore && log.filter(x => /held/.test(x)).length == 1 && !(await modal()), [n7, a7, s7, log]);
  // 8. Reset password (an administrator, another account): the prompt's permission
  log.length = 0; const kept = q("(async()=>{if(!await elevate('Reset the password of Ben',{fresh:'accounts/change'}))return 'no';const o=ACCTS.find(a=>a.n=='Ben');const w=await pwNew('reset-pw');o.h=w.h;saveUser();return 'ok'})()");
  await p.waitForSelector('.rmodal .ep', {timeout: 8000}); await p.type('.rmodal .ep', 'sesame'); await p.keyboard.press('Enter'); r = await kept; await sent(/^lsync record/);
  ok(`${tag} 8. an administrator's reset of another account's password (acct50.js acReset's prompt): its permission sent with the record`, r == 'ok' && log.join('|') == 'grant accounts/change Ann|newpw|lsync record with accounts/change' && check('Ben', 'reset-pw'), [r, log]);
  // 9. the switch off: as 1.6.3
  SW = false; log.length = 0; r = await apply({op: 'sesame', cn: 'Off', cp1: 'off-pw-12', cp2: 'off-pw-12'}); await sent(/^lsync record/);
  ok(`${tag} 9. Ask again off: no permission asked for, the record kept as sent`, r.ok && log.join('|') == 'newpw|lsync record with nothing (off)', [r, log]); SW = true;
  ok(`${tag} 10. ${engine == 'native' ? 'only the keys changed sent (the native desktop)' : 'the whole storage sent'}, and no page errors`, errs.length == 0 && !log.includes('lsync part on chromium?') && (engine == 'native' ? PARTS > 5 : PARTS == 0), [errs, PARTS]);
  // 11. (1.6.4 Part 25) the marks of changes not yet sent never keep an accounts' record: none is left after a hold (7), and a window that
  //     starts from a copy ahead takes the copy's record even when the record is marked, while another marked key keeps its own value
  let m7 = null; for (let i = 0; i < 40 && (m7 = await q("localStorage.getItem('__rudolf_ls_d:bd95user')")) != null; i++) await wait(100);   /* (9's save is logged as it arrives: its answer, which takes the mark away, may still be on its way) */
  await q("(()=>{__rudolfLsQuiet('bd95user',JSON.stringify({accts:[{n:'Rogue',h:'x',r:'admin',id:'uR'}]}));__rudolfLsQuiet('bd95note','mine');localStorage.setItem('__rudolf_ls_d:bd95user','t1');localStorage.setItem('__rudolf_ls_d:bd95note','t2');return 1})()");
  LS0 = {gen: 999999, data: {bd95user: REC, bd95setup: '1', bd95note: 'copy'}};
  const p2 = await ctx.newPage(); await p2.goto(`http://127.0.0.1:${PORT}/`); await p2.waitForFunction(() => window.__rudolfLsAgain, null, {timeout: 30000});
  const r11 = await p2.evaluate("JSON.stringify({u:localStorage.getItem('bd95user'),n:localStorage.getItem('bd95note'),mu:localStorage.getItem('__rudolf_ls_d:bd95user')})");
  const v11 = JSON.parse(r11);
  ok(`${tag} 11. a mark never keeps an accounts' record: none left after a hold, and a start from a copy ahead takes the copy's record (another marked key keeping its own)`, m7 == null && v11.u == REC && v11.n == 'mine' && v11.mu == null, [m7, r11.slice(0, 300)]);
  // 12-14. (1.6.5) a new password's length: refused in the form before anything is asked; a hash rudolfd never measured: the accounts put
  //        back, no administrator asked (no permission lets it in); a backup's accounts, with their own permission, whatever their length
  await p2.close();   /* (two windows share one storage: either may send the other's change) */
  log.length = 0; r = await apply({op: 'sesame', p1: 'seven77', p2: 'seven77'}); const r2 = await apply({op: 'sesame', cn: 'Two', cp1: 'seven77', cp2: 'seven77'}); await wait(300);
  ok(`${tag} 12. a new password of 7, the account's own or a new account's: refused in the form, nothing asked of rudolfd`, !r.ok && !r2.ok && /at least 8 characters/.test(r.m) && /at least 8 characters/.test(r2.m) && !log.some(x => /newpw|grant|record/.test(x)), [r, r2, log]);
  const rec13 = REC; log.length = 0; await q("(async()=>{ACCTS.push({n:'Sly',h:await pwMake('sly'),r:'user',id:'uSly1'});saveUser()})()"); await sent(/held short/); await wait(700);
  ok(`${tag} 13. a hash rudolfd did not measure: held, no prompt, the accounts put back, said why`, !(await modal()) && REC == rec13 && !/Sly/.test(await q("ACCTS.map(a=>a.n).join(',')")) && await q("[...document.querySelectorAll('*')].some(e=>e.children.length==0&&/was not kept\\. Use a password of at least 8 characters/.test(e.textContent))"), log);
  log.length = 0; SW = false; const r14 = q("(async()=>{if(!await elevate('Restore a backup',{fresh:'accounts/restore'}))return 'no';ACCTS.push({n:'Old',h:await pwMake('abc'),r:'user',id:'uOld1'});saveUser();return 'ok'})()");
  await p.waitForSelector('.rmodal .ep', {timeout: 8000}); await p.type('.rmodal .ep', 'sesame'); await p.keyboard.press('Enter'); const g14 = await r14; await sent(/^lsync record/); SW = true;
  ok(`${tag} 14. a backup restored: the administrator's permission for exactly that (also with Ask again off), its accounts kept`, g14 == 'ok' && log.join('|') == 'grant accounts/restore Ann|lsync record with accounts/restore' && /"Old"/.test(REC), [g14, log]);
  await ctx.close();
}
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  await run(b, 'chromium', 'Standard'); await run(b, 'native', 'Native');
  await b.close(); srv.close();
  console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1) });
