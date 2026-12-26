// 1.6.4 Part 20, item 1, step 2 (vault64.js, home56.js): the games kept in the browser's storage ("rudolfrom:", IndexedDB, one store
// for every account, outside every encrypted folder) are written into the account's home as the files themselves: what C:\'s move
// into the home brought (cfold64.js), what the account's own folders held, a game added now, one in the home's small files not read at
// sign-in, a large one in pieces; C:\ then names the file in the home and Emu, the Flash player and Quake open it as before. One
// missing from the store stays as it was. An app window of the native desktop writes no game (its reference's text, pinned). The
// store's clean-up deletes nothing before every account has signed in once on this version, nothing C:\'s shared record, a pin or a
// young entry keeps, and then what no account names any more. A stand-in rudolfd with a disk in memory.
// And item 1's last step: Emu's library in the home's Games folder is not read into the page; C:\'s shared record is emptied once every
// account has moved, 7 days after the last.
//   node vault164_t.js [CHROME]   (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WWW = path.join(__dirname, '../../../iso/www');
const PORT = +process.env.VAULT164_PORT || 8697;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const DISK = new Map(), KEYS = new Map(), OPEN = new Set(), CALLS = [], HEALTH = []; let VN = 1;
const ver = () => 'v' + (VN++);
const mk = a => { if (!DISK.has(a)) { const m = new Map(); ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', '.Trash', '.rudolf'].forEach(x => m.set(x, {d: 1})); DISK.set(a, m) } return DISK.get(a) };
const parents = (m, rel) => { const p = rel.split('/'); for (let i = 1; i < p.length; i++) { const k = p.slice(0, i).join('/'); if (!m.has(k)) m.set(k, {d: 1}) } };
const under = (k, rel) => k == rel || k.startsWith(rel + '/');
function api(method, a, q, body) { const p = new URLSearchParams(q || ''); CALLS.push(method + ' ' + a + '?' + (q || ''));
  if (a == 'health') { if (method == 'POST') { try { HEALTH.push(JSON.parse(body.toString())) } catch (e) {} } return [200, {ok: true, events: []}] }
  const acct = p.get('acct'), m = acct && DISK.get(acct);
  if (a == 'home') return [200, {ok: true, supported: true, accounts: [...DISK.keys()].map(id => ({id, unlocked: OPEN.has(id)})), session: ''}];
  if (a == 'home/unlock') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; const k = body.toString(); if (!/^[0-9a-f]{128}$/.test(k)) return [400, {ok: false, error: 'bad key'}];
    if (KEYS.has(acct) && KEYS.get(acct) != k) return [403, {ok: false, error: 'wrong key'}]; KEYS.set(acct, k); mk(acct); OPEN.add(acct); return [200, {ok: true}] }
  if (a == 'home/lock') { OPEN.delete(acct); return [200, {ok: true}] }
  if (a == 'dl/incoming' || a == 'dl/quarantine' || a == 'dl/home') return [200, {ok: true, items: []}];
  if (!a.startsWith('home/')) return [200, {ok: true}];
  if (!OPEN.has(acct)) return [423, {ok: false, error: 'the account\'s folder is locked'}];
  const rel = p.get('path') || '';
  if (a == 'home/tree' || a == 'home/list') { const items = [...m].filter(([k]) => !rel || k.startsWith(rel + '/')).filter(([k]) => a == 'home/tree' || !k.slice(rel ? rel.length + 1 : 0).includes('/'));
    return [200, {ok: true, items: items.map(([k, x]) => x.d ? {p: k, d: 1, s: 0, m: 0, v: 'd'} : {p: k, d: 0, s: x.b.length, m: 0, v: x.v}), more: false}] }
  if (a == 'home/read') { const x = m.get(rel); return x && !x.d ? [200, x.b] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/stat') { const x = m.get(rel); return x ? [200, {ok: true, item: {p: rel, d: x.d ? 1 : 0}}] : [404, {ok: false, error: 'not found'}] }
  if (method != 'POST') return [400, {ok: false, error: 'use POST'}];
  if (a == 'home/write') { const x = m.get(rel), base = p.get('base'), part = p.get('part') == '1', fin = p.get('final') == '1';
    const nm = rel.split('/').pop(), tmp = rel.slice(0, rel.length - nm.length) + '.' + nm + '.rudolf-part';
    if (!part && base == 'new' && x) return [409, {ok: false, conflict: true, error: 'a file with that name already exists', v: x.v}];
    if (!part && base && base != 'new' && x && x.v != base) return [409, {ok: false, conflict: true, error: 'the file was changed meanwhile', v: x.v}];
    parents(m, rel);
    if (part) { const t = m.get(tmp); m.set(tmp, {b: Buffer.concat([t ? t.b : Buffer.alloc(0), body]), v: 'part'}); return [200, {ok: true, v: 'part'}] }
    let b = Buffer.from(body); if (fin) { const t = m.get(tmp); b = Buffer.concat([t ? t.b : Buffer.alloc(0), body]); m.delete(tmp) }
    const v = ver(); m.set(rel, {b, v}); return [200, {ok: true, v}] }
  if (a == 'home/mkdir') { parents(m, rel + '/x'); m.set(rel, {d: 1}); return [200, {ok: true}] }
  if (a == 'home/delete') { [...m.keys()].forEach(k => { if (under(k, rel)) m.delete(k) }); return [200, {ok: true}] }
  if (a == 'home/rename' || a == 'home/copy') { const f = p.get('from'), t = p.get('to'); if (!m.has(f)) return [404, {ok: false, error: 'not found'}];
    if (m.has(t) && p.get('replace') != '1') return [409, {ok: false, error: 'something with that name is already there'}];
    [...m.keys()].forEach(k => { if (under(k, t)) m.delete(k) }); parents(m, t);
    for (const [k, x] of [...m]) if (under(k, f)) { m.set(t + k.slice(f.length), x.d ? {d: 1} : {b: x.b, v: a == 'home/copy' ? ver() : x.v}); if (a == 'home/rename') m.delete(k) }
    return [200, {ok: true}] }
  return [404, {ok: false, error: 'unknown'}] }
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const ch = [];
  q.on('data', c => ch.push(c)); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
    if (u.startsWith('/api/')) { const [st, b] = api(q.method, u.slice(5), qs, Buffer.concat(ch));
      if (Buffer.isBuffer(b)) { s.writeHead(st, {'content-type': 'application/octet-stream'}); return s.end(b) }
      s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(b)) }
    const f = path.join(WWW, path.normalize(u)); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200); return s.end(fs.readFileSync(f)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
// the games: bytes made here, the same in the page (seeded)
const game = (n, seed) => { const b = Buffer.alloc(n); let x = seed; for (let i = 0; i < n; i++) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; b[i] = x >>> 24 } return b };
const OLD = (Date.now() - 3 * 864e5).toString(36), YOUNG = Date.now().toString(36);
const ID = {shared: 'r' + OLD + 'shar1', mine: 'r' + OLD + 'mine1', added: 'r' + OLD + 'addd1', big: 'r' + OLD + 'bigg1', late: 'r' + OLD + 'late1', gone: 'r' + OLD + 'gone1',
  orphan: 'r' + OLD + 'orph1', pinned: 'r' + OLD + 'pinn1', young: 'r' + YOUNG + 'yung1', app: 'r' + OLD + 'appw1'};
const SIZE = {shared: 70000, mine: 5000, added: 3000, big: 40 * 1048576 + 123, late: 2000, orphan: 100, pinned: 100, young: 100, app: 900};
const SEED = {shared: 1, mine: 2, added: 3, big: 4, late: 5, orphan: 6, pinned: 7, young: 8, app: 9};
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext(); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  p.on('console', m => { if (/vault|home/.test(m.text()) && m.type() != 'log') console.log('  (page) ' + m.text().slice(0, 300)) });
  const q = s => p.evaluate(s);
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof rvSweep == 'function' && typeof cfMove == 'function' && fs['C:'] && IDB && IDB.db && FSLOADED, null, {timeout: 30000});
  const HELPERS = `(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;
    window.GAME=(n,seed)=>{const b=new Uint8Array(n);let x=seed;for(let i=0;i<n;i++){x=(Math.imul(x,1103515245)+12345)>>>0;b[i]=x>>>24}return b};
    window.SHA=async u=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',u))].map(x=>x.toString(16).padStart(2,'0')).join('');
    window.IN=async(n,pw)=>{const a=ACCTS.find(x=>x.n==n);if(USER)userLogout();USER=a;await userLogin(a,pw);return true};
    window.OUT=async()=>{if(USER){userLogout();USER=null}await new Promise(r=>setTimeout(r,200));await HD.chain;return 1};
    window.SETTLE=async()=>{fsFlush();await new Promise(r=>setTimeout(r,150));await HD.chain;await new Promise(r=>setTimeout(r,50));await HD.chain};
    window.PASSED=async()=>{const id=rvAcctId(USER);for(let i=0;i<80;i++){await new Promise(r=>setTimeout(r,250));if(RVX.seen.has(id)&&!CF.moving&&((USER.cfold&&(USER.chome||i>40))||i>20)){await SETTLE();return true}}return false};   /* (1.6.5: and Drive C taken up into the home, cfold64.js cfUp) */
    window.VKEYS=async()=>(await rvKeys('rom')).map(String);window.VSAVKEYS=async()=>(await rvKeys('sav')).map(String);return 1})()`;
  await q(HELPERS);
  const putAll = Object.keys(ID).filter(k => k != 'gone' && k != 'app').map(k => `await rvPut('rom','${ID[k]}',GAME(${SIZE[k]},${SEED[k]}).buffer);`).join('');
  await q(`(async()=>{ACCTS.length=0;ACCTS.push({n:'joe',h:await pwMake('j1'),r:'admin',id:'u-joe'},{n:'ann',h:await pwMake('a1'),r:'user',id:'u-ann'});saveUser();
    ${putAll}
    const C=fs['C:'];C.PROGRAMS=C.PROGRAMS||{};C.PROGRAMS.EMUZIPS=C.PROGRAMS.EMUZIPS||{};C.PROGRAMS.EMUZIPS['SHARED.GBA']='rudolfrom:${ID.shared}:${SIZE.shared}';
    C.QUAKE={'PAK9.PAK':'rudolfrom:${ID.gone}:10'};fsSave();fsFlush();await new Promise(r=>setTimeout(r,400));return 1})()`);
  // 0. the old clean-up's fault: before every account has signed in on this version, nothing is deleted
  const n0 = await q('rvSweep()'), k0 = await q('VKEYS()');
  ok('0. the store\'s clean-up deletes nothing while an account has not signed in on this version (a game in its encrypted home was lost so)', n0 === 0 && k0.includes(ID.orphan) && k0.includes(ID.mine), {n0, k0});
  // joe's home on the disk before his sign-in: a game in his own folders as the reference's text (a home kept on the disk since 1.5.6),
  // and 400 small files, so a second one (deeper) is not read at sign-in
  const dj = mk('u-joe'); const put = (rel, s) => { parents(dj, rel); dj.set(rel, {b: Buffer.from(s), v: ver()}) };
  put('Documents/MINE.GBA', `rudolfrom:${ID.mine}:${SIZE.mine}`);
  for (let i = 0; i < 400; i++) put('Documents/notes/n' + String(i).padStart(3, '0') + '.txt', 'note ' + i);
  put('Documents/notes/deep/er/LATE.GB', `rudolfrom:${ID.late}:${SIZE.late}`);
  KEYS.delete('u-joe');
  await q("IN('joe','j1')"); const pj = await q('PASSED()');
  ok('1. joe signs in: C:\\ moved into his home, his home looked at', pj && await q("!!USER.cfold&&CF.on"), await q("JSON.stringify({cf:USER.cfold,on:CF.on,seen:[...RVX.seen.keys()]})"));
  const has = (rel, k) => { const x = dj.get(rel); return !!x && !x.d && x.b.length == SIZE[k] && sha(x.b) == sha(game(SIZE[k], SEED[k])) };
  ok('2. the shared C:\\\'s game (the reference C:\\\'s move wrote as text) is in his home (Programs, where Drive C\'s went in 1.6.5) as the game itself', has('Programs/EMUZIPS/SHARED.GBA', 'shared'), (dj.get('Programs/EMUZIPS/SHARED.GBA') || {b: Buffer.from('none')}).b.slice(0, 40).toString());
  ok('3. ...and C:\\ names the file in the home (its own path), not the browser\'s storage', await q("(()=>{const v=fs['C:'].PROGRAMS.EMUZIPS['SHARED.GBA'];return isDlRef(v)&&dlRefInfo(v).p=='/persist/accounts/u-joe/Programs/EMUZIPS/SHARED.GBA'&&dlRefInfo(v).s==" + SIZE.shared + "})()"));
  ok('4. a game in his own folders kept as the reference\'s text on the disk is written as the game', has('Documents/MINE.GBA', 'mine') && await q("isDlRef(HOME.DOCUMENTS['MINE.GBA'])"));
  ok('5. one in the home\'s small files not read at sign-in (past the first 400) too', has('Documents/notes/deep/er/LATE.GB', 'late') && await q("isDlRef(HOME.DOCUMENTS.notes.deep.er['LATE.GB'])"));
  ok('6. one missing from the browser\'s storage stays as it was (its reference\'s text), and System health says so', (dj.get('QUAKE/PAK9.PAK') || {b: ''}).b.toString() == `rudolfrom:${ID.gone}:10` && HEALTH.some(h => h.k == 'account' && /not there any more/.test(h.m) && h.m.includes(ID.gone)), HEALTH.map(h => h.m));
  ok('7. System health counts the games moved into the home', HEALTH.some(h => /game file\(s\).*moved from the browser's storage into joe's home/.test(h.m)), HEALTH.map(h => h.m));
  // a game added now (as rvIngest does: the store, then C:\)
  const nA = CALLS.length;
  await q(`(async()=>{HOME.DOCUMENTS['ADDED.GBA']=await rvStore(GAME(${SIZE.added},${SEED.added}));fsSave();await SETTLE();return 1})()`);
  ok('8. a game added now is written into the home as the game at the save', !!dj.get('Documents/ADDED.GBA') && dj.get('Documents/ADDED.GBA').b.length == SIZE.added && sha(dj.get('Documents/ADDED.GBA').b) == sha(game(SIZE.added, SEED.added)) && await q("isDlRef(HOME.DOCUMENTS['ADDED.GBA'])"), CALLS.slice(nA).filter(c => /home\//.test(c)));
  // a large one: in pieces
  const nB = CALLS.length;
  await q(`(async()=>{HOME.DOCUMENTS['BIG.PAK']='rudolfrom:${ID.big}:${SIZE.big}';fsSave();await SETTLE();return 1})()`);
  const wb = CALLS.slice(nB).filter(c => /home\/write\?.*BIG\.PAK/.test(c));
  ok('9. a large game (40 MB) is written in 32 MB pieces into a hidden piece file, then the last with final=1', has('Documents/BIG.PAK', 'big') && wb.filter(c => /part=1/.test(c)).length == 1 && wb.filter(c => /final=1/.test(c)).length == 1 && !dj.has('Documents/.BIG.PAK.rudolf-part'), wb);
  // opened as before
  ok('10. Emu, Flash and Quake open the file in the home as they opened the stored one (same bytes; a file kept on the disk is a game file)', await q(`(async()=>{const a=await mmBytes(HOME.DOCUMENTS['MINE.GBA']),b=await mmBytes(fs['C:'].PROGRAMS.EMUZIPS['SHARED.GBA']),c=await qBytes(HOME.DOCUMENTS['ADDED.GBA']);
    return await SHA(a)==await SHA(GAME(${SIZE.mine},${SEED.mine}))&&await SHA(b)==await SHA(GAME(${SIZE.shared},${SEED.shared}))&&c.length==${SIZE.added}&&mmData(HOME.DOCUMENTS['MINE.GBA'])})()`));
  // the clean-up: ann has not signed in on this version yet
  await q("rvPin('u-joe','" + ID.pinned + "')");
  const n1 = await q('rvSweep()');
  ok('11. joe\'s games are still in the browser\'s storage while ann has not signed in on this version (her home may name them)', n1 === 0 && (await q('VKEYS()')).includes(ID.mine));
  await q('OUT()');
  // ann: her pass, then the clean-up may run
  await q("IN('ann','a1')"); const pa = await q('PASSED()');
  const da = DISK.get('u-ann') || new Map();
  ok('12. ann signs in: the shared game in her home too, as the game', pa && !!da.get('Programs/EMUZIPS/SHARED.GBA') && sha(da.get('Programs/EMUZIPS/SHARED.GBA').b) == sha(game(SIZE.shared, SEED.shared)));
  const skeys = await q('VSAVKEYS()');
  ok('13. every account looked at is recorded (vdone:), and no pin is left for a game written into a home', skeys.includes('vdone:u-joe') && skeys.includes('vdone:u-ann') && !skeys.some(k => k.startsWith('vpin:') && (k.endsWith(ID.mine) || k.endsWith(ID.late) || k.endsWith(ID.added))), skeys);
  await q('rvSweep()'); const k2 = await q('VKEYS()');
  ok('14. then the clean-up deletes what no account names any more: joe\'s own games (in his home now), an orphan', !k2.includes(ID.mine) && !k2.includes(ID.late) && !k2.includes(ID.added) && !k2.includes(ID.big) && !k2.includes(ID.orphan), k2);
  ok('15. ...and keeps what C:\\\'s shared record still names, a pinned one (a home\'s reference\'s text) and a young one (an app window\'s)', k2.includes(ID.shared) && k2.includes(ID.pinned) && k2.includes(ID.young), k2);
  ok('16. System health says how many it deleted', HEALTH.some(h => /no account names any more deleted/.test(h.m)));
  await q('OUT()');
  // an app window of the native desktop: no game written from there; the reference's text written, and pinned
  const p2 = await ctx.newPage(); const errs2 = []; p2.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs2.push(e.message) });
  await p2.goto(`http://127.0.0.1:${PORT}/#app=notepad`); await p2.waitForFunction(() => typeof rvSweep == 'function' && FSLOADED && IDB && IDB.db, null, {timeout: 30000});
  await p2.evaluate(HELPERS);
  await p2.evaluate(`(async()=>{const a=ACCTS.find(x=>x.n=='joe');USER=a;await userLogin(a,'j1');await new Promise(r=>setTimeout(r,1500));await rvPut('rom','${ID.app}',GAME(${SIZE.app},${SEED.app}).buffer);HOME.DOCUMENTS['APP.GBA']='rudolfrom:${ID.app}:${SIZE.app}';fsSave();await SETTLE();return 1})()`);
  ok('17. an app window (native desktop) writes no game: the reference\'s text, as before', (dj.get('Documents/APP.GBA') || {b: ''}).b.toString() == `rudolfrom:${ID.app}:${SIZE.app}`);
  ok('18. ...pinned, so the clean-up keeps its game; and no clean-up runs from an app window', (await p2.evaluate('VSAVKEYS()')).includes('vpin:u-joe:' + ID.app) && await p2.evaluate('rvSweep()') === 0);
  await p2.evaluate("(async()=>{userLogout();USER=null;await new Promise(r=>setTimeout(r,200));return 1})()"); await p2.close();
  // the main page: joe again; the app window's game written into the home and unpinned
  await q("IN('joe','j1')"); await q('PASSED()');
  ok('19. the main page at joe\'s next sign-in writes the app window\'s game into his home and unpins it', !!dj.get('Documents/APP.GBA') && sha(dj.get('Documents/APP.GBA').b) == sha(game(SIZE.app, SEED.app)) && !(await q('VSAVKEYS()')).includes('vpin:u-joe:' + ID.app));
  // 1.6.4 Part 20, item 1's last step. Emu's library is the home's Games folder: its games are not read into the page, its saves are
  put('Games/SNES/GAME.SFC', 'g'.repeat(100000)); put('Games/SNES/Saves/GAME.SAV', 's'.repeat(8192)); await q('hdRefresh()');
  ok('20. a game in the home\'s Games folder stays on the disk (a reference), a save there is read, other folders as before', await q("(()=>{const G=HOME.Games&&HOME.Games.SNES;return !!G&&isDlRef(G['GAME.SFC'])&&G.Saves['GAME.SAV'].length==8192&&!isDlRef(HOME.DOCUMENTS.notes['n000.txt'])})()"), await q("JSON.stringify(Object.keys(HOME.Games||{}))"));
  await q('OUT()');
  // C:\'s shared record emptied: only once every account has moved, 7 days after the last, and each was looked at since
  const REC = async () => JSON.parse(await q("(async()=>{fsFlush();await new Promise(r=>setTimeout(r,700));const r=await kvGet('fs:system');const c=Object.assign({},r['C:']);delete c.USERS;return JSON.stringify(c)})()"));
  const DAY = 864e5, back = (n, d) => q(`(()=>{const a=ACCTS.find(x=>x.n=='${n}');a.cfold=Date.now()-${d}*${DAY};USER=a;saveUser();USER=null;return 1})()`);
  const was = JSON.stringify(await REC());
  await back('joe', 30); await back('ann', 6); await q("IN('joe','j1')"); await q('PASSED()'); await wait(400); await q('OUT()');
  ok('21. C:\\\'s shared record is kept until 7 days after the last account moved', JSON.stringify(await REC()) == was && /SHARED\.GBA/.test(was), was.slice(0, 200));
  await back('ann', 8); await q("(async()=>{ACCTS.push({n:'new',h:await pwMake('n1'),r:'user',id:'u-new'});saveUser();return 1})()");
  await q("IN('joe','j1')"); await q('PASSED()'); await wait(400); await q('OUT()');
  ok('22. ...and while an account has not moved yet', JSON.stringify(await REC()) == was);
  await q("(()=>{ACCTS.splice(ACCTS.findIndex(a=>a.n=='new'),1);saveUser();return 1})()"); const vd = await q("rvGet('sav','vdone:u-ann')");
  await q("rvPut('sav','vdone:u-ann',Date.now()-20*864e5)"); await q("IN('joe','j1')"); await q('PASSED()'); await wait(400); await q('OUT()');
  ok('23. ...and while an account\'s home has not been looked at since its move (its games may be in the browser\'s storage only)', JSON.stringify(await REC()) == was);
  await q(`rvPut('sav','vdone:u-ann',${vd})`); await q("IN('joe','j1')"); await q('PASSED()'); await wait(400);
  const own = await q("isDlRef(fs['C:'].PROGRAMS.EMUZIPS['SHARED.GBA'])&&CF.on"); await q('OUT()'); const now = await REC();
  ok('24. then it is what a new computer has: none of what the accounts took with them; joe\'s own C:\\ is whole', own && !/SHARED\.GBA|rudolfrom:/.test(JSON.stringify(now)) && now['README.TXT'] && now.PROGRAMS['HELLO.LUA'] && has('Programs/EMUZIPS/SHARED.GBA', 'shared'), now);
  ok('25. ...said once in System health; the store\'s clean-up then deletes the games only the record named', HEALTH.filter(h => /old shared record was emptied/.test(h.m)).length == 1 && (await q('rvSweep()'), !(await q('VKEYS()')).includes(ID.shared)), await q('VKEYS()'));
  await q("(()=>{fs['C:']['LATER.TXT']='x';fsSave();return 1})()"); await q("IN('ann','a1')"); await q('PASSED()'); await wait(400); await q('OUT()');
  ok('26. ...and it is done once: not again at the next sign-in', (await REC())['LATER.TXT'] == 'x' && HEALTH.filter(h => /old shared record was emptied/.test(h.m)).length == 1);
  ok('27. no page error', !errs.length && !errs2.length, [errs, errs2]);
  await b.close(); srv.close();
  const pass = R.filter(Boolean).length; console.log(`${pass}/${R.length} passed`); process.exit(pass == R.length ? 0 : 1)
})().catch(e => { console.error(e); process.exit(1) });
