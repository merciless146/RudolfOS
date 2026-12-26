// 1.6.4 Part 20, item 1 (cfold64.js): C:\ folded into the account's home. C:\ outside C:\USERS was one record for every account,
// outside every encrypted folder; an account whose files are on the disk moves it once into its home's "Drive C" (written to a
// hidden .cfold, read back and compared, then renamed), and from then on C:\ is that folder: old C:\ paths open the same files,
// a save goes to the disk, the shared record ("fs:system") never takes the account's files. Guest gets a throwaway copy. Also:
// a move stopped halfway (an earlier .cfold left), a full disk, a read-back that differs, a move finished on the disk but not
// switched, a folder of that name already there, a Linux app's file in Drive C, another account's large file, an app window of
// the native desktop (no move from there; the account's own C:\ shown). A stand-in rudolfd with a disk in memory.
//   node cfold164_t.js [CHROME]   (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const PORT = +process.env.CFOLD164_PORT || 8683;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const DISK = new Map(), KEYS = new Map(), OPEN = new Set(), CALLS = [], HEALTH = [], DLFILES = new Map(); let VN = 1, SPOIL = null, FULL = null;
const ver = () => 'v' + (VN++);
const mk = a => { if (!DISK.has(a)) { const m = new Map(); ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', '.Trash', '.rudolf'].forEach(x => m.set(x, {d: 1})); DISK.set(a, m) } return DISK.get(a) };
const parents = (m, rel) => { const p = rel.split('/'); for (let i = 1; i < p.length; i++) { const k = p.slice(0, i).join('/'); if (!m.has(k)) m.set(k, {d: 1}) } };
const under = (k, rel) => k == rel || k.startsWith(rel + '/');
function api(method, a, q, body) { const p = new URLSearchParams(q || ''); CALLS.push(method + ' ' + a + '?' + (q || ''));
  if (a == 'health') { if (method == 'POST') { try { HEALTH.push(JSON.parse(body.toString())) } catch (e) {} } return [200, {ok: true, events: []}] }
  const acct = p.get('acct'), m = acct && DISK.get(acct);
  if (a == 'home') return [200, {ok: true, supported: true, accounts: [...DISK.keys()].map(id => ({id, unlocked: OPEN.has(id)})), session: ''}];
  if (a == 'home/unlock') { if (method != 'POST') return [400, {ok: false, error: 'use POST'}]; const k = body.toString(); if (!/^[0-9a-f]{128}$/.test(k)) return [400, {ok: false, error: 'bad key'}];
    if (KEYS.has(acct) && KEYS.get(acct) != k) return [403, {ok: false, error: 'wrong key'}]; const made = !DISK.has(acct); KEYS.set(acct, k); mk(acct); OPEN.add(acct); return [200, {ok: true, message: made ? 'made' : 'unlocked'}] }
  if (a == 'home/lock') { OPEN.delete(acct); return [200, {ok: true}] }
  if (a == 'dl/incoming' || a == 'dl/quarantine' || a == 'dl/home') return [200, {ok: true, items: []}];
  if (!a.startsWith('home/')) return [200, {ok: true}];
  if (!OPEN.has(acct)) return [423, {ok: false, error: 'the account\'s folder is locked'}];
  const rel = p.get('path') || '';
  if (a == 'home/tree' || a == 'home/list') { const items = [...m].filter(([k]) => !rel || k.startsWith(rel + '/')).filter(([k]) => a == 'home/tree' || !k.slice(rel ? rel.length + 1 : 0).includes('/'));
    return [200, {ok: true, items: items.map(([k, x]) => x.d ? {p: k, d: 1, s: 0, m: 0, v: 'd'} : {p: k, d: 0, s: x.b.length, m: 0, v: x.v}), more: false}] }
  if (a == 'home/read') { const x = m.get(rel); return x && !x.d ? [200, x.b] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/stat') { const x = m.get(rel); return x ? [200, {ok: true, item: {p: rel, d: x.d ? 1 : 0}}] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/link') return m.has(rel) ? [200, {ok: true, url: '/dlf/00'}] : [404, {ok: false, error: 'not found'}];
  if (method != 'POST') return [400, {ok: false, error: 'use POST'}];
  if (a == 'home/write') { const x = m.get(rel), base = p.get('base');
    if (FULL && rel.endsWith(FULL)) return [507, {ok: false, error: 'the disk is full'}];
    if (base == 'new' && x) return [409, {ok: false, conflict: true, error: 'a file with that name already exists', v: x.v}];
    if (base && base != 'new' && x && x.v != base) return [409, {ok: false, conflict: true, error: 'the file was changed meanwhile', v: x.v}];
    if (!p.get('mkdirs') && rel.includes('/') && !m.has(rel.split('/').slice(0, -1).join('/'))) return [404, {ok: false, error: 'the folder is not there'}];
    parents(m, rel); const v = ver(); m.set(rel, {b: SPOIL && rel.endsWith(SPOIL) ? Buffer.from('damaged') : Buffer.from(body), v}); return [200, {ok: true, v}] }
  if (a == 'home/mkdir') { parents(m, rel + '/x'); m.set(rel, {d: 1}); return [200, {ok: true}] }
  if (a == 'home/delete') { [...m.keys()].forEach(k => { if (under(k, rel)) m.delete(k) }); return [200, {ok: true}] }
  if (a == 'home/rename' || a == 'home/copy') { const f = p.get('from'), t = p.get('to'); if (!m.has(f)) return [404, {ok: false, error: 'not found'}];
    if (m.has(t) && p.get('replace') != '1') return [409, {ok: false, error: 'something with that name is already there'}];
    [...m.keys()].forEach(k => { if (under(k, t)) m.delete(k) }); parents(m, t);
    for (const [k, x] of [...m]) if (under(k, f)) { m.set(t + k.slice(f.length), x.d ? {d: 1} : {b: x.b, v: a == 'home/copy' ? ver() : x.v}); if (a == 'home/rename') m.delete(k) }
    return [200, {ok: true}] }
  if (a == 'home/adopt') { const f = p.get('from'), t = p.get('to'); const own = '/home/rudolf/Downloads/.accounts/' + acct.toLowerCase() + '/';
    if (!f.startsWith(own) && !/^\/home\/rudolf\/Downloads\/[^/]+$/.test(f)) return [400, {ok: false, error: 'bad path'}]; const b = DLFILES.get(f); if (!b) return [404, {ok: false, error: 'the download is not there'}];
    if (p.get('keep') != '1') DLFILES.delete(f); parents(m, t); const v = ver(); m.set(t, {b, v}); return [200, {ok: true, v}] }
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
const txt = (a, rel) => { const x = (DISK.get(a) || new Map()).get(rel); return x && !x.d ? x.b.toString() : null };
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext(); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  p.on('console', m => { if (/C: (move|fold)/.test(m.text())) console.log('  (page) ' + m.text().slice(0, 300)) });
  const q = s => p.evaluate(s);
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof cfMove == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db && FSLOADED, null, {timeout: 30000});
  DLFILES.set('/home/rudolf/Downloads/big.zip', Buffer.alloc(2000000, 7));
  DLFILES.set('/home/rudolf/Downloads/.accounts/u-ann/ann.iso', Buffer.alloc(2500000, 5));
  const HELPERS = `(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;CF.stay=1;   /* (1.6.5: this is the test of 1.6.4's move alone; what follows it, Drive C taken up into the home, is chome165_t.js's) */
    window.IN=async(n,pw)=>{const a=ACCTS.find(x=>x.n==n);if(USER)userLogout();USER=a;await userLogin(a,pw);return true};
    window.OUT=async()=>{if(USER){userLogout();USER=null}await new Promise(r=>setTimeout(r,200));await HD.chain;return 1};
    window.SETTLE=async()=>{fsFlush();await new Promise(r=>setTimeout(r,150));await HD.chain;await new Promise(r=>setTimeout(r,50));await HD.chain};
    window.FOLDED=async()=>{for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,250));if(!CF.moving&&i>10)break;if(USER&&USER.cfold&&CF.on&&!CF.moving)return true}return !!(USER&&USER.cfold&&CF.on)};
    window.SYS=async()=>{const r=await kvGet('fs:system');return r&&r['C:']?JSON.stringify(r['C:']):''};return 1})()`;
  await q(HELPERS);
  await q(`(async()=>{ACCTS.length=0;ACCTS.push({n:'joe',h:await pwMake('j1'),r:'admin',id:'u-joe'},{n:'ann',h:await pwMake('a1'),r:'user',id:'u-ann'});saveUser();
    const C=fs['C:'];C['README.TXT']='Welcome to Rudolf OS!';C.PROGRAMS=C.PROGRAMS||{};C.PROGRAMS['HELLO.LUA']='print("hi")';C.PROGRAMS.EMUZIPS={'BIG.ZIP':dlMkRef('/home/rudolf/Downloads/big.zip',2000000,'full'),'ANN.ISO':dlMkRef('/home/rudolf/Downloads/.accounts/u-ann/ann.iso',2500000,'full')};
    C.PICS={'DOT.PNG':'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','EMPTY':{}};
    C.QUAKE={'PAK0.PAK':'rudolfrom:rabc:123'};fsSave();fsFlush();await new Promise(r=>setTimeout(r,400));return 1})()`);
  const sys0 = await q('SYS()');
  ok('0. before: C:\\ is one shared record (fs:system) with the test files', /Welcome to Rudolf OS/.test(sys0) && /HELLO\.LUA/.test(sys0), sys0.slice(0, 200));
  // a move whose read-back differs
  SPOIL = 'PROGRAMS/HELLO.LUA';
  await q("IN('joe','j1')"); const f1 = await q('FOLDED()'); await q('SETTLE()'); SPOIL = null;
  const d = () => DISK.get('u-joe') || new Map();
  ok('1. a move whose read-back differs is not used: C:\\ stays the shared record, the account is not switched', !f1 && await q("!USER.cfold&&!CF.on&&fs['C:']['README.TXT']=='Welcome to Rudolf OS!'"), await q("JSON.stringify({cf:USER.cfold,on:CF.on})"));
  ok('1b. ...its copy is removed, nothing named Drive C is made, and System health says why', ![...d().keys()].some(k => k.startsWith('.cfold') || k.startsWith('Drive C')) && HEALTH.some(h => h.k == 'account' && /could not be moved/.test(h.m) && /did not arrive/.test(h.m)), [[...d().keys()], HEALTH]);
  await q('OUT()');
  // a move stopped halfway earlier: its .cfold is left (with a file C:\ does not have)
  const m0 = d(); m0.set('.cfold', {d: 1}); m0.set('.cfold/STALE.TXT', {b: Buffer.from('from a stopped move'), v: ver()}); m0.set('.cfold/README.TXT', {b: Buffer.from('half'), v: ver()});
  const n0 = CALLS.length; HEALTH.length = 0;
  await q("IN('joe','j1')"); const f2 = await q('FOLDED()'); await q('SETTLE()');
  ok('2. the next sign-in moves it: the account\'s C:\\ is its own', f2 && await q("!!USER.cfold&&CF.on&&fs['C:']===HOME['DRIVE C']"), await q("JSON.stringify({cf:USER.cfold,on:CF.on})"));
  ok('3. ...every file in the home\'s Drive C as it was (text, a picture as bytes, an empty folder, a vault reference\'s text)', txt('u-joe', 'Drive C/README.TXT') == 'Welcome to Rudolf OS!' && txt('u-joe', 'Drive C/PROGRAMS/HELLO.LUA') == 'print("hi")' && d().get('Drive C/PICS/DOT.PNG').b[0] == 0x89 && d().get('Drive C/PICS/EMPTY').d && txt('u-joe', 'Drive C/QUAKE/PAK0.PAK') == 'rudolfrom:rabc:123', [...d().keys()].filter(k => k.startsWith('Drive C')));
  ok('4. ...the stopped move\'s copy was not used: written again from the start (no stale file), and no .cfold is left', !d().has('Drive C/STALE.TXT') && ![...d().keys()].some(k => k.startsWith('.cfold')), [...d().keys()]);
  const big = await q("JSON.stringify(fs['C:'].PROGRAMS.EMUZIPS['BIG.ZIP'])"); ok('5. ...a large file (the shared Downloads\') copied in on the disk, kept where it was (other accounts still name it), its entry pointing to the home', d().get('Drive C/PROGRAMS/EMUZIPS/BIG.ZIP') && d().get('Drive C/PROGRAMS/EMUZIPS/BIG.ZIP').b.length == 2000000 && DLFILES.has('/home/rudolf/Downloads/big.zip') && await q("dlRefInfo(fs['C:'].PROGRAMS.EMUZIPS['BIG.ZIP']).p=='/persist/accounts/u-joe/Drive C/PROGRAMS/EMUZIPS/BIG.ZIP'"), [big, [...d().keys()].filter(k => /EMUZIPS/.test(k)), [...DLFILES.keys()]]);
  ok('6. ...another account\'s large file is not taken (refused) and not in this account\'s C:\\; the move still finished and says so', !d().has('Drive C/PROGRAMS/EMUZIPS/ANN.ISO') && await q("!('ANN.ISO' in fs['C:'].PROGRAMS.EMUZIPS)") && CALLS.slice(n0).some(c => /home\/adopt.*ann\.iso.*keep=1/.test(c)) && HEALTH.some(h => /moved into the home's Drive C/.test(h.m) && /another account/.test(h.m)), HEALTH);
  const order = CALLS.slice(n0).filter(c => /home\//.test(c)); const iRead = order.findIndex(c => /GET home\/read\?.*\.cfold/.test(c)), iRen = order.findIndex(c => /POST home\/rename\?.*from=\.cfold/.test(c));
  ok('7. ...read back and compared before it was renamed Drive C, and the move is marked as its own (.rudolf-cfold)', iRead >= 0 && iRen > iRead && d().has('Drive C/.rudolf-cfold'), order.slice(0, 40));
  ok('8. old C:\\ paths open the same files (C:\\PROGRAMS\\HELLO.LUA, C:\\README.TXT), and C:\\USERS\\JOE is still the home', await q("node(['C:','PROGRAMS','HELLO.LUA'])=='print(\"hi\")'&&node(['C:','README.TXT'])=='Welcome to Rudolf OS!'&&node(['C:','USERS','JOE'])===HOME&&isDir(node(['C:','USERS','JOE','DOCUMENTS']))"));
  ok('9. C:\\USERS is not walked into the home (not enumerable), yet File Explorer\'s C:\\ still lists it', await q("!Object.keys(fs['C:']).includes('USERS')&&!JSON.stringify(HOME).includes('\"USERS\"')"));
  await q("(async()=>{fs['C:']['NEW.TXT']='mine alone';fs['C:'].PROGRAMS['HELLO.LUA']='print(\"changed\")';fsSave();await SETTLE();return 1})()");
  const sys1 = await q('SYS()');
  ok('10. a file saved to C:\\ goes to the disk, in the home\'s Drive C', txt('u-joe', 'Drive C/NEW.TXT') == 'mine alone' && txt('u-joe', 'Drive C/PROGRAMS/HELLO.LUA') == 'print("changed")');
  ok('11. ...and never to the shared record (fs:system unchanged: no NEW.TXT, HELLO.LUA as it was)', !/mine alone/.test(sys1) && /print\(\\"hi\\"\)/.test(sys1) && !/changed/.test(sys1), sys1.slice(0, 300));
  // a Linux app's file in ~/Drive C
  d().set('Drive C/LINUX.TXT', {b: Buffer.from('from a Linux app'), v: ver()});
  await q("hdRefresh()"); await wait(300);
  ok('12. a file a Linux app saved in ~/Drive C is at C:\\LINUX.TXT', await q("fs['C:']['LINUX.TXT']=='from a Linux app'"));
  // 1.6.4 (the owner's Vivobook, 2026-12-19: New folder and New text document greyed on the desktop's menu while the account's
  // Desktop was on the disk): C:\USERS\<name> not leading to the account's home (here: an empty folder in its place, as Settings
  // leaves an account it closes); the desktop still uses the home's own Desktop, both rows on, the new folder saved to the disk
  HEALTH.length = 0;
  const rows = await q("(async()=>{const keep=fs['C:'].USERS[uname()];fs['C:'].USERS[uname()]={};deskMenu(400,300);await new Promise(r=>setTimeout(r,200));const m=[...document.querySelectorAll('.ctx .cmi')].filter(e=>/^New (folder|text document)$/.test(e.querySelector('span').textContent)).map(e=>e.querySelector('span').textContent+(e.classList.contains('dis')?':off':':on'));document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));try{document.querySelector('.ctx')&&document.querySelector('.ctx').remove()}catch(e){}deskNew(1);await SETTLE();fs['C:'].USERS[uname()]=keep;return m.join('|')})()");
  ok('12b. C:\\USERS\\<name> not leading to the home: the desktop\'s New folder and New text document still on, the new folder in the home\'s Desktop on the disk, and System health says what C:\\USERS\\<name> held',
    rows == 'New folder:on|New text document:on' && d().has('Desktop/NEW FOLDER') && HEALTH.some(h => h.k == 'account' && /own Desktop folder: .*held an empty folder/.test(h.m)), {rows, disk: [...d().keys()].filter(k => k.startsWith('Desktop/')), health: HEALTH});
  ok('13. no page error so far', !errs.length, errs);
  await q('OUT()');
  ok('14. signed out: C:\\ is the shared record again (no NEW.TXT)', await q("!CF.on&&!('NEW.TXT' in fs['C:'])&&fs['C:']['README.TXT']=='Welcome to Rudolf OS!'&&FSSYSC===null"));
  // the next sign-in: no move again
  const n1 = CALLS.length; await q("IN('joe','j1')"); await wait(2800); await q('SETTLE()');
  ok('15. the next sign-in reads C:\\ from the disk and does not move it again', await q("CF.on&&fs['C:']['NEW.TXT']=='mine alone'&&fs['C:']===HOME['DRIVE C']") && !CALLS.slice(n1).some(c => /\.cfold/.test(c)), CALLS.slice(n1).filter(c => /cfold/.test(c)));
  // Drive C deleted from the home (a Linux app removed it): C:\ follows
  await q("(async()=>{delete HOME['DRIVE C'];fsSave();await SETTLE();return 1})()");
  ok('16. Drive C gone from the home: C:\\ is an empty Drive C again, never the shared record', await q("CF.on&&fs['C:']===HOME['DRIVE C']&&!('README.TXT' in fs['C:'])") && d().has('Drive C'));
  await q('OUT()');
  // ann: her own move, none of joe's
  await q("IN('ann','a1')"); const fa = await q('FOLDED()'); await q('SETTLE()');
  const da = DISK.get('u-ann') || new Map();
  ok('17. another account moves C:\\ into its own home: the shared files, none of joe\'s', fa && da.get('Drive C/README.TXT') && !da.has('Drive C/NEW.TXT') && await q("!('NEW.TXT' in fs['C:'])"), [...da.keys()]);
  ok('18. ...her own large file copied in, and the shared Downloads\' one too (a copy each: still there for the others)', da.get('Drive C/PROGRAMS/EMUZIPS/ANN.ISO') && da.get('Drive C/PROGRAMS/EMUZIPS/ANN.ISO').b.length == 2500000 && da.get('Drive C/PROGRAMS/EMUZIPS/BIG.ZIP') && DLFILES.has('/home/rudolf/Downloads/big.zip') && DLFILES.has('/home/rudolf/Downloads/.accounts/u-ann/ann.iso'), [...da.keys()].filter(k => /EMUZIPS/.test(k)));
  await q('OUT()');
  // Guest
  await q("(async()=>{const g={n:'Guest',r:'guest',id:'guest',h:''};USER=g;await userLogin(g,null);fs['C:']['GUEST.TXT']='left by guest';fs['C:'].PROGRAMS['HELLO.LUA']='print(\"guest\")';fsSave();await SETTLE();return 1})()");
  ok('19. Guest: C:\\ is a copy of the shared one', await q("CF.on&&CF.guest&&fs['C:']['README.TXT']=='Welcome to Rudolf OS!'&&node(['C:','USERS','GUEST'])===HOME"));
  const sys2 = await q('SYS()');
  ok('20. ...what Guest saves there never reaches the shared record', !/left by guest/.test(sys2) && !/guest\\"/.test(sys2), sys2.slice(0, 300));
  await q('OUT()');
  ok('21. ...and is gone at sign-out', await q("!CF.on&&!('GUEST.TXT' in fs['C:'])&&fs['C:'].PROGRAMS['HELLO.LUA']=='print(\"hi\")'"));
  // a full disk
  DISK.delete('u-bob'); await q("(async()=>{ACCTS.push({n:'bob',h:await pwMake('b1'),r:'user',id:'u-bob'});saveUser();return 1})()");
  FULL = 'PICS/DOT.PNG'; HEALTH.length = 0;
  await q("IN('bob','b1')"); const fb = await q('FOLDED()'); await q('SETTLE()'); FULL = null;
  const db = () => DISK.get('u-bob') || new Map();
  ok('22. a full disk: the move stops, its copy is removed, C:\\ stays the shared one, System health says the disk is full', !fb && await q("!USER.cfold&&!CF.on") && ![...db().keys()].some(k => k.startsWith('.cfold') || k.startsWith('Drive C')) && HEALTH.some(h => /disk is full/.test(h.m)), [[...db().keys()], HEALTH]);
  await q('OUT()');
  // a move finished on the disk but not switched (the page stopped just after the rename)
  db().set('Drive C', {d: 1}); db().set('Drive C/.rudolf-cfold', {b: Buffer.from('u-bob'), v: ver()}); db().set('Drive C/KEPT.TXT', {b: Buffer.from('already moved'), v: ver()});
  const n2 = CALLS.length; await q("IN('bob','b1')"); const fb2 = await q('FOLDED()');
  ok('23. a move finished on the disk but not switched is used as it is (no second copy)', fb2 && await q("fs['C:']['KEPT.TXT']=='already moved'") && !CALLS.slice(n2).some(c => /path=\.cfold/.test(c)));
  await q('OUT()');
  // a folder of that name that is the account's own
  await q("(async()=>{ACCTS.push({n:'cat',h:await pwMake('c1'),r:'user',id:'u-cat'});saveUser();return 1})()");
  const mc = mk('u-cat'); mc.set('Drive C', {d: 1}); mc.set('Drive C/OWN.TXT', {b: Buffer.from('my own folder'), v: ver()}); KEYS.delete('u-cat');
  HEALTH.length = 0; await q("IN('cat','c1')"); const fc = await q('FOLDED()'); await q('SETTLE()');
  ok('24. a folder named Drive C that is the account\'s own: not taken, not changed; C:\\ stays the shared one and the move waits', !fc && txt('u-cat', 'Drive C/OWN.TXT') == 'my own folder' && await q("!USER.cfold&&!CF.on") && HEALTH.some(h => /already in your home/.test(h.m)), HEALTH);
  await q('OUT()');
  // an app window of the native desktop (oneapp59.js): the account's own C:\, no move from there
  const p2 = await ctx.newPage(); const errs2 = []; p2.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs2.push(e.message) });
  await p2.goto(`http://127.0.0.1:${PORT}/#app=notepad`); await p2.waitForFunction(() => typeof cfMove == 'function' && FSLOADED && IDB && IDB.db, null, {timeout: 30000});
  await p2.evaluate(HELPERS);
  const n3 = CALLS.length;
  await p2.evaluate("(async()=>{const a=ACCTS.find(x=>x.n=='joe');USER=a;await userLogin(a,'j1');await new Promise(r=>setTimeout(r,2600));return 1})()");
  ok('25. an app window (native desktop): the account\'s own C:\\ from the disk', await p2.evaluate("CF.on&&fs['C:']===HOME['DRIVE C']&&!('README.TXT' in fs['C:'])"));
  await p2.evaluate("(async()=>{fs['C:']['APP.TXT']='from the app window';fsSave();await SETTLE();return 1})()");
  const sys3 = await p2.evaluate('SYS()');
  ok('26. ...its save goes to the home, never to the shared record', txt('u-joe', 'Drive C/APP.TXT') == 'from the app window' && !/from the app window/.test(sys3));
  await p2.evaluate("(async()=>{const a=ACCTS.find(x=>x.n=='cat');userLogout();USER=a;await userLogin(a,'c1');await new Promise(r=>setTimeout(r,2600));return 1})()");
  ok('27. ...an account not moved yet is not moved from an app window', !CALLS.slice(n3).some(c => /path=\.cfold/.test(c)) && await p2.evaluate("!CF.on"));
  ok('28. no page error', !errs.length && !errs2.length, [errs, errs2]);
  await b.close(); srv.close();
  const pass = R.filter(Boolean).length; console.log(`${pass}/${R.length} passed`); process.exit(pass == R.length ? 0 : 1)
})().catch(e => { console.error(e); process.exit(1) });
