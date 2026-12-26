// 1.6.5 (docs/plan-1.6.5.md Part 18, item 0; the owner, 2026-12-26: "C"): no C: drive (cfold64.js cfUp, chRoot; core25.js CHOME, pShow;
// base_v24.html resolveHome). An account whose files are on the disk has its home's Drive C taken up into the home itself, by renames
// on the disk; from then on nothing shows a drive, and every old C:\ path still opens what it did. Checked here: where each thing
// goes (Programs, a name the home has, Rudolf OS's own starter files), that nothing is copied or written again, old and new ways to
// write a path, what walks the files, saving through an old path, the next sign-in, Downloads untouched (C:\DOWNLOADS is the home's
// own now), File Explorer and the Command Prompt, a move stopped halfway, Guest, an app window. A stand-in rudolfd with a disk in memory.
//   node chome165_t.js [CHROME]   (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const PORT = +process.env.CHOME165_PORT || 8696;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const DISK = new Map(), KEYS = new Map(), OPEN = new Set(), CALLS = [], HEALTH = [], DLFILES = new Map(); let VN = 1, SPOIL = null, FULL = null, STOP = null;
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
  if (a == 'home/rename' || a == 'home/copy') { const f = p.get('from'), t = p.get('to'); if (a == 'home/rename' && STOP && f.startsWith('Drive C/') && --STOP.n < 0) return [500, {ok: false, error: 'the disk did not answer'}]; if (!m.has(f)) return [404, {ok: false, error: 'not found'}];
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
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1280, height: 800}}); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  p.on('console', m => { if (/C: (move|fold|up)/.test(m.text())) console.log('  (page) ' + m.text().slice(0, 300)) });
  const q = s => p.evaluate(s);
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof cfUp == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db && FSLOADED, null, {timeout: 30000});
  DLFILES.set('/home/rudolf/Downloads/big.zip', Buffer.alloc(2000000, 7));
  const HELPERS = `(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;
    window.IN=async(n,pw)=>{const a=ACCTS.find(x=>x.n==n);if(USER)userLogout();USER=a;await userLogin(a,pw);return true};
    window.OUT=async()=>{if(USER){userLogout();USER=null}await new Promise(r=>setTimeout(r,200));await HD.chain;return 1};
    window.SETTLE=async()=>{fsFlush();await new Promise(r=>setTimeout(r,150));await HD.chain;await new Promise(r=>setTimeout(r,50));await HD.chain};
    window.FOLDED=async()=>{for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,250));if(USER&&USER.cfold&&CF.on&&!CF.moving&&i>10)return true}return !!(USER&&USER.cfold&&CF.on)};
    window.UP=async()=>{for(let i=0;i<80;i++){await new Promise(r=>setTimeout(r,250));if(USER&&USER.chome&&CHOME&&!CF.moving)return true;if(i>24&&!CF.moving)break}return !!(USER&&USER.chome&&CHOME)};
    window.SYS=async()=>{const r=await kvGet('fs:system');return r&&r['C:']?JSON.stringify(r['C:']):''};
    window.RS=s=>JSON.stringify(resolve(s,['C:']));return 1})()`;
  await q(HELPERS);
  await q(`(async()=>{ACCTS.length=0;ACCTS.push({n:'joe',h:await pwMake('j1'),r:'admin',id:'u-joe'},{n:'ann',h:await pwMake('a1'),r:'user',id:'u-ann'});saveUser();
    const C=fs['C:'];C.PROGRAMS=C.PROGRAMS||{};C.PROGRAMS['HELLO.LUA']='print("hi")';C.PROGRAMS.EMUZIPS=Object.assign(C.PROGRAMS.EMUZIPS||{},{'BIG.ZIP':dlMkRef('/home/rudolf/Downloads/big.zip',2000000,'full')});
    C['NOTES.TXT']='my own notes';C.PICS={'DOT.PNG':'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','EMPTY':{}};
    C.DOCUMENTS={'OLD.TXT':'kept in C: Documents','WELCOME.TXT':'another welcome'};fsSave();fsFlush();await new Promise(r=>setTimeout(r,400));return 1})()`);
  const start = await q("JSON.stringify(Object.keys(fs['C:']).sort())");
  ok('0. before: C:\\ holds Rudolf OS\'s own starter files (AUTOEXEC.BAT, README.TXT, WELCOME.HTM, an empty WINDOWS) beside the test\'s', ['AUTOEXEC.BAT', 'README.TXT', 'WELCOME.HTM', 'WINDOWS', 'NOTES.TXT', 'PICS', 'DOCUMENTS', 'PROGRAMS'].every(k => JSON.parse(start).includes(k)), start);
  // 1.6.4's move alone first, so that what the second step asks of the disk is seen by itself
  await q('CF.stay=1'); await q("IN('joe','j1')"); const f1 = await q('FOLDED()'); await q('SETTLE()');
  const d = () => DISK.get('u-joe') || new Map();
  ok('1. 1.6.4\'s step: C:\\ is the home\'s Drive C, still a drive', f1 && d().has('Drive C/PROGRAMS/HELLO.LUA') && await q("!USER.chome&&!CHOME&&pShow(['C:','PROGRAMS'])=='C:\\\\PROGRAMS'"), [...d().keys()].slice(0, 30));
  await q(`(async()=>{HOME.DOWNLOADS['MINE.TXT']='a download of my own';fsSave();await SETTLE();return 1})()`);
  await q('OUT()'); await q('CF.stay=0');
  const n0 = CALLS.length; HEALTH.length = 0;
  await q("IN('joe','j1')"); const up = await q('UP()'); await q('SETTLE()');
  const keys = () => [...d().keys()];
  ok('2. the next sign-in takes Drive C up into the home: no drive any more', up && await q("!!USER.chome&&CHOME&&CF.on&&CF.home") && !keys().some(k => k == 'Drive C' || k.startsWith('Drive C/')), keys());
  ok('3. PROGRAMS is the home\'s Programs, with every file as it was', txt('u-joe', 'Programs/HELLO.LUA') == 'print("hi")' && d().get('Programs/EMUZIPS/BIG.ZIP') && d().get('Programs/EMUZIPS/BIG.ZIP').b.length == 2000000 && d().has('Programs/INSTALLERS'), keys().filter(k => /^Programs/.test(k)));
  ok('4. a file and a folder of the person\'s keep their names, at the top of the home', txt('u-joe', 'NOTES.TXT') == 'my own notes' && d().get('PICS/DOT.PNG') && d().get('PICS/DOT.PNG').b[0] == 0x89 && (d().get('PICS/EMPTY') || {}).d == 1, keys());
  ok('5. a folder whose name the home has (Documents) is put together with it; a file of a name taken there is named "… (from Drive C)"', txt('u-joe', 'Documents/OLD.TXT') == 'kept in C: Documents' && txt('u-joe', 'Documents/WELCOME (from Drive C).TXT') == 'another welcome' && /Welcome to your Rudolf OS home folder/.test(txt('u-joe', 'Documents/WELCOME.TXT') || ''), keys().filter(k => /^Documents/.test(k)));
  ok('6. Rudolf OS\'s own starter files, unchanged, are removed, not moved', !['AUTOEXEC.BAT', 'README.TXT', 'WELCOME.HTM', 'WINDOWS'].some(k => d().has(k)), keys());
  const mine = CALLS.slice(n0).filter(c => /^POST home\/(write|copy|adopt|mkdir|rename|delete)/.test(c));
  ok('7. by renames on the disk alone: nothing is copied or written again (the 2 MB game is moved with its folder)', mine.some(c => /home\/rename.*from=Drive%20C%2FPROGRAMS&to=Programs/.test(c)) && !mine.some(c => /home\/(copy|adopt)/.test(c)) && !mine.some(c => /home\/write/.test(c) && /BIG|HELLO|NOTES|DOT|OLD/.test(c)), mine);
  ok('8. System health says what was done', HEALTH.some(h => h.k == 'account' && /taken up into the home/.test(h.m) && /no C: drive/.test(h.m)), HEALTH);
  // old paths
  const H = "['C:','USERS','JOE'";
  ok('9. an old path outside C:\\USERS names the same thing in the home', await q("RS('C:\\\\PROGRAMS\\\\HELLO.LUA')") == JSON.stringify(['C:', 'USERS', 'JOE', 'PROGRAMS', 'HELLO.LUA']) && await q("node(resolve('C:\\\\PROGRAMS\\\\HELLO.LUA',['C:']))=='print(\"hi\")'") && await q("node(['C:','PROGRAMS','HELLO.LUA'])=='print(\"hi\")'") && await q("node(resolve('C:\\\\NOTES.TXT',['C:']))=='my own notes'"), await q("RS('C:\\\\PROGRAMS\\\\HELLO.LUA')"));
  ok('10. ...C:\\USERS\\NAME is the home as before; a path kept through 1.6.4\'s Drive C finds its file one level up', await q("RS('C:\\\\USERS\\\\JOE\\\\DOCUMENTS\\\\OLD.TXT')") == JSON.stringify(['C:', 'USERS', 'JOE', 'DOCUMENTS', 'OLD.TXT']) && await q("RS('C:\\\\USERS\\\\JOE\\\\DRIVE C\\\\PROGRAMS\\\\HELLO.LUA')") == JSON.stringify(['C:', 'USERS', 'JOE', 'PROGRAMS', 'HELLO.LUA']), [await q("RS('C:\\\\USERS\\\\JOE\\\\DOCUMENTS\\\\OLD.TXT')"), await q("RS('C:\\\\USERS\\\\JOE\\\\DRIVE C\\\\PROGRAMS\\\\HELLO.LUA')")]);
  const forms = await q("JSON.stringify(['Home/Documents/OLD.TXT','~/Documents/OLD.TXT','/Documents/OLD.TXT','home\\\\documents\\\\old.txt','Home','~','C:\\\\','Home/Programs/../..','C:\\\\USERS'].map(s=>resolve(s,['C:']).join('|')))");
  ok('11. the new ways to write a path: Home/…, ~/…, /…, either slash, any case; never above the home', JSON.stringify(JSON.parse(forms).slice(0, 4)) == JSON.stringify(Array(4).fill('C:|USERS|JOE|DOCUMENTS|OLD.TXT')) && JSON.parse(forms).slice(4, 8).every(x => x == 'C:|USERS|JOE') && JSON.parse(forms)[8] == 'C:|USERS', forms);
  ok('12. what is shown: Home/Documents/OLD.TXT, Home/Programs, Home; a folder\'s own name', await q("JSON.stringify([pShow(homePath('DOCUMENTS').concat('OLD.TXT')),pShow(['C:','PROGRAMS']),pShow(homePath()),pShowD(['C:','USERS','JOE']),pName(homePath()),pName(homePath('DOCUMENTS')),cP('PROGRAMS','EMUZIPS')])") == JSON.stringify(['Home/Documents/OLD.TXT', 'Home/Programs', 'Home', 'Home', 'Home', 'Documents', 'Home/Programs/EMUZIPS']), await q("JSON.stringify([pShow(homePath('DOCUMENTS').concat('OLD.TXT')),pShow(['C:','PROGRAMS']),pShow(homePath()),pShowD(['C:','USERS','JOE']),pName(homePath()),pName(homePath('DOCUMENTS')),cP('PROGRAMS','EMUZIPS')])"));
  const walk = await q("(()=>{const out=[];(function w(n,pp){for(const k in n){const v=n[k];if(isDir(v))w(v,[...pp,k]);else out.push([...pp,k].join('/'))}})(fs['C:'],['C:']);return JSON.stringify({top:Object.keys(fs['C:']),hello:out.filter(x=>/HELLO\\.LUA$/.test(x)),mine:out.filter(x=>/MINE\\.TXT$/.test(x))})})()");
  ok('13. what walks the files finds each once, by the home\'s own path (the drive lists USERS alone)', walk == JSON.stringify({top: ['USERS'], hello: ['C:/USERS/JOE/PROGRAMS/HELLO.LUA'], mine: ['C:/USERS/JOE/DOWNLOADS/MINE.TXT']}), walk);
  const big = await q("JSON.stringify(fs['C:'].PROGRAMS.EMUZIPS['BIG.ZIP'])");
  ok('14. a large file\'s entry points to where it is now', /\/persist\/accounts\/u-joe\/Programs\/EMUZIPS\/BIG\.ZIP/.test(big), big);
  await q(`(async()=>{fs['C:'].PROGRAMS['NEW.LUA']='print(2)';(fs['C:'].DOCS=fs['C:'].DOCS||{})['A.TXT']='galaxy';fsSave();await SETTLE();return 1})()`);
  const sys = await q('SYS()');
  ok('15. a program that saves through an old path (C:\\PROGRAMS, a new folder at C:\\) writes into the home, never into the shared record', txt('u-joe', 'Programs/NEW.LUA') == 'print(2)' && txt('u-joe', 'DOCS/A.TXT') == 'galaxy' && !/print\(2\)|galaxy/.test(sys), [keys().filter(k => /NEW|DOCS/.test(k)), sys.slice(0, 200)]);
  ok('16. Downloads is untouched (C:\\DOWNLOADS is the home\'s own now, never taken for the old shared one)', txt('u-joe', 'Downloads/MINE.TXT') == 'a download of my own' && await q("HOME.DOWNLOADS['MINE.TXT']=='a download of my own'&&Object.keys(HOME.DOWNLOADS).length==1"), keys().filter(k => /^Downloads/.test(k)));
  ok('17. no WINDOWS or welcome file is made again in the home', await q("(()=>{ensureSysFolders();ensureWelcome();return !('WINDOWS' in HOME)&&!('WELCOME.HTM' in HOME)&&isDir(HOME.PROGRAMS)})()"));
  // File Explorer
  await q("explorer()"); await wait(900);
  const fx = async () => JSON.parse(await q("(()=>{const w=[...document.querySelectorAll('.win')].find(x=>/File Explorer/.test(x.querySelector('.t').textContent));return JSON.stringify({t:w.querySelector('.t').textContent,ad:w.querySelector('.ad')?w.querySelector('.ad').value:'',side:[...w.querySelectorAll('.xsi')].map(x=>x.dataset.lab),rows:[...w.querySelectorAll('tr[data-k]')].map(x=>x.dataset.k)})})()"));
  let x = await fx();
  ok('18. File Explorer: no "Rudolf OS (C:)" in the sidebar; the address and the title say Home', !x.side.includes('Rudolf OS (C:)') && x.side.includes('Programs') && x.ad == 'Home' && /File Explorer - Home$/.test(x.t), x);
  const type = async v => { await q(`(()=>{const w=[...document.querySelectorAll('.win')].find(x=>/File Explorer/.test(x.querySelector('.t').textContent)),a=w.querySelector('.ad');a.focus();a.value=${JSON.stringify(v)};a.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return 1})()`); await wait(500); return fx() };
  x = await type('C:\\PROGRAMS');
  if (process.env.CHOME165_SHOT) await p.screenshot({path: process.env.CHOME165_SHOT});
  ok('19. ...an old address typed (C:\\PROGRAMS) opens the folder, shown as Home/Programs', x.ad == 'Home/Programs' && x.rows.some(k => /HELLO\.LUA/.test(k)), x);
  x = await type('C:\\'); const atHome = x.ad;
  await q("(()=>{const w=[...document.querySelectorAll('.win')].find(x=>/File Explorer/.test(x.querySelector('.t').textContent));w.querySelector('.up').click();return 1})()"); await wait(400); x = await fx();
  ok('20. ...C:\\ is the home, and Up from the home goes nowhere', atHome == 'Home' && x.ad == 'Home' && x.rows.some(k => /NOTES\.TXT/.test(k)) && !x.rows.some(k => /\/USERS$/.test(k)), x);
  await q("wins.slice().forEach(w=>w.close(true))"); await wait(300);
  // the Command Prompt
  const pr = await q(`(async()=>{const host=document.createElement('div');document.body.appendChild(host);const lines=[];
    if(typeof promptHost!='function')return JSON.stringify({no:1});return JSON.stringify({no:2})})()`).catch(() => '{"no":3}');
  const cmd = await q(`(async()=>{try{prompt()}catch(e){return JSON.stringify({err:String(e)})}await new Promise(r=>setTimeout(r,700));
    const w=[...document.querySelectorAll('.win')].find(x=>x.querySelector('.pr'));if(!w)return JSON.stringify({err:'no prompt window'});
    const i=w.querySelector('input'),o=w.querySelector('.o'),pr=w.querySelector('.pr');const run=async s=>{i.value=s;i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await new Promise(r=>setTimeout(r,250))};
    const p0=pr.textContent;await run('CD PROGRAMS');const p1=pr.textContent;await run('DIR');await run('TYPE C:\\\\PROGRAMS\\\\HELLO.LUA');await run('CD \\\\');const p2=pr.textContent;await run('CD ..');const p3=pr.textContent;
    return JSON.stringify({p0,p1,p2,p3,out:o.textContent.slice(-1500)})})()`);
  const c = JSON.parse(cmd);
  ok('21. the Command Prompt starts in Home; CD, DIR and an old C:\\ path work, and nothing it prints names a drive', c.p0 == 'Home>' && c.p1 == 'Home/Programs>' && c.p2 == 'Home>' && c.p3 == 'Home>' && /Directory of Home\/Programs/.test(c.out || '') && /print\("hi"\)/.test(c.out || '') && !/C:\\(?!\\PROGRAMS\\\\HELLO)/.test((c.out || '').replace(/TYPE C:\\PROGRAMS\\HELLO\.LUA/g, '')), c);
  await q("wins.slice().forEach(w=>w.close(true))"); await wait(300);
  // what people's own things do with old paths
  const lua = await q(`(async()=>{try{prompt()}catch(e){return JSON.stringify({err:String(e)})}await new Promise(r=>setTimeout(r,700));
    const w=[...document.querySelectorAll('.win')].find(x=>x.querySelector('.pr'));if(!w)return JSON.stringify({err:'no prompt window'});
    const i=w.querySelector('input'),o=w.querySelector('.o');const run=async(s,ms)=>{i.value=s;i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await new Promise(r=>setTimeout(r,ms||400))};
    await run('LUA -e sys.write("C:\\\\\\\\PROGRAMS\\\\\\\\MADE.TXT", sys.read("C:\\\\\\\\PROGRAMS\\\\\\\\HELLO.LUA") .. "!") print(sys.exists("C:\\\\\\\\NOTES.TXT"), sys.cwd())',4000);
    await run('PROGRAMS\\\\HELLO.LUA',2500);await SETTLE();return JSON.stringify({out:o.textContent.slice(-500)})})()`);
  ok('29. a Lua program that names old C:\\ paths reads and writes the same files (sys.read, sys.write, sys.exists); a program in Programs still runs when named the old way (PROGRAMS\\\\HELLO.LUA)', txt('u-joe', 'Programs/MADE.TXT') == 'print("hi")!' && /true\s+Home/.test(JSON.parse(lua).out || '') && /\bhi\b/.test((JSON.parse(lua).out || '').split('HELLO.LUA').pop() || ''), lua);
  await q("wins.slice().forEach(w=>w.close(true))"); await wait(300);
  const rec = await q(`(async()=>{const k=RECK(),r=ld(k,[]);svj(k,['C:\\\\PROGRAMS\\\\HELLO.LUA','C:\\\\USERS\\\\JOE\\\\DRIVE C\\\\NOTES.TXT',...r]);svj(FAVK(),['C:\\\\PROGRAMS\\\\EMUZIPS']);chKeys();explorer();await new Promise(r=>setTimeout(r,800));
    const w=[...document.querySelectorAll('.win')].find(x=>/File Explorer/.test(x.querySelector('.t').textContent));const fav=[...w.querySelectorAll('.xsi')].find(x=>/EMUZIPS/.test(x.dataset.lab||''));
    [...w.querySelectorAll('.xsi')].find(x=>x.dataset.lab=='Recent').click();await new Promise(r=>setTimeout(r,600));
    const rows=[...w.querySelectorAll('tr[data-k]')].map(x=>x.textContent.replace(/\s+/g,' ').slice(0,80));
    const out={rows,fav:fav?{t:fav.title,gone:fav.classList.contains('xgone')}:null};if(fav){fav.click();await new Promise(r=>setTimeout(r,500));out.ad=w.querySelector('.ad').value}out.star=isFav(homePath('PROGRAMS').concat('EMUZIPS'))&&ld(RECK(),[]).includes('C:\\\\USERS\\\\JOE\\\\NOTES.TXT');return JSON.stringify(out)})()`);
  const rc = JSON.parse(rec);
  ok('30. a recent file and a favourite kept as old C:\\ paths (one through 1.6.4\'s Drive C) are still there and open', rc.rows.some(r => /HELLO\.LUA/.test(r)) && rc.rows.some(r => /NOTES\.TXT/.test(r)) && rc.fav && !rc.fav.gone && rc.ad == 'Home/Programs/EMUZIPS' && !rc.rows.some(r => /C:\\/.test(r)) && rc.star, rc);
  await q("wins.slice().forEach(w=>w.close(true))"); await wait(300);
  const emu = await q("(()=>{try{mmEnsure()}catch(e){}const g=mmGames('gb').filter(x=>x.label=='BIG.ZIP')[0];return JSON.stringify({p:g&&g.path.join('/'),ref:!!(g&&isDlRef(node(g.path))),q:isDir(node(QROOT))})})()");
  ok('31. Emu still finds its game archive, and Quake its folder, by their old places', emu == JSON.stringify({p: 'C:/PROGRAMS/EMUZIPS/BIG.ZIP', ref: true, q: true}), emu);
  // the next sign-in
  await q('OUT()'); const n1 = CALLS.length; await q("IN('joe','j1')"); await wait(3200); await q('SETTLE()');
  ok('22. the next sign-in: no drive from the start, nothing moved again; a folder that was at C:\\\'s top is read at once, as it was (a program\'s old path finds its file)', await q("CHOME&&CF.home&&node(['C:','PROGRAMS','NEW.LUA'])=='print(2)'&&Object.keys(HOME.DOWNLOADS).length==1&&typeof node(['C:','PICS','DOT.PNG'])=='string'&&USER.chtop.includes('PICS')") && !CALLS.slice(n1).some(c => /^POST home\/(rename|copy|delete)/.test(c)), CALLS.slice(n1).filter(c => /^POST/.test(c)));
  await q('OUT()');
  ok('32. signed out: the drive is the shared record again (the sign-in screen, Guest)', await q("!CHOME&&!CF.on&&'README.TXT' in fs['C:']&&pShow(['C:','PROGRAMS'])=='C:\\\\PROGRAMS'"));
  // a move stopped halfway: the disk stops answering at the third rename
  STOP = {n: 2}; HEALTH.length = 0;
  await q("IN('ann','a1')"); await q('FOLDED()'); for (let i = 0; i < 40 && !HEALTH.some(h => /could not be taken up/.test(h.m)); i++) await wait(250); await q('SETTLE()');
  const da = () => DISK.get('u-ann') || new Map(); const half = [...da().keys()];
  ok('33. a move stopped halfway: what was moved is in the home, the rest still in Drive C, the account not marked, and System health says so', await q("!USER.chome&&!CHOME&&CF.on") && half.some(k => k.startsWith('Drive C/')) && HEALTH.some(h => /could not be taken up/.test(h.m) && /goes on at the next sign-in/.test(h.m)) && !errs.length, [half.filter(k => !/^Programs\/|^Drive C\/PROGRAMS\//.test(k)), HEALTH.map(h => h.m)]);
  const total = k => [...da().keys()].filter(x => !da().get(x).d && new RegExp(k).test(x)).length;
  await q('OUT()'); STOP = null;
  await q("IN('ann','a1')"); const up2 = await q('UP()'); await q('SETTLE()');
  ok('34. ...the next sign-in goes on and finishes: every file there once, no Drive C left', up2 && ![...da().keys()].some(k => k == 'Drive C' || k.startsWith('Drive C/')) && txt('u-ann', 'Programs/HELLO.LUA') == 'print("hi")' && txt('u-ann', 'NOTES.TXT') == 'my own notes' && total('HELLO\\.LUA$') == 1 && total('NOTES\\.TXT$') == 1 && total('OLD\\.TXT$') == 1, [...da().keys()]);
  await q('OUT()');
  // Guest
  await q("(async()=>{ACCTS.push({n:'Guest',h:'',r:'guest',id:'guest'});return 1})()").catch(() => 0);
  // an app window of the native desktop
  const p2 = await ctx.newPage(); const errs2 = []; p2.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs2.push(e.message) });
  await p2.goto(`http://127.0.0.1:${PORT}/#app=notepad`); await p2.waitForFunction(() => typeof cfUp == 'function' && FSLOADED && IDB && IDB.db, null, {timeout: 30000});
  await p2.evaluate(HELPERS);
  await p2.evaluate("(async()=>{const a=ACCTS.find(x=>x.n=='joe');USER=a;await userLogin(a,'j1');await new Promise(r=>setTimeout(r,2600));return 1})()");
  ok('35. an app window (native desktop): no drive there either, and an old path opens its file', await p2.evaluate("CHOME&&CF.home&&node(resolve('C:\\\\PROGRAMS\\\\NEW.LUA',['C:']))=='print(2)'&&pShow(resolve('C:\\\\PROGRAMS\\\\NEW.LUA',['C:']))=='Home/Programs/NEW.LUA'"), await p2.evaluate("JSON.stringify({c:CHOME,cf:CF.on,u:USER&&USER.chome})"));
  await p2.evaluate("(async()=>{fs['C:']['APP.TXT']='from the app window';fsSave();await SETTLE();return 1})()");
  ok('36. ...its save through C:\\ goes to the home', txt('u-joe', 'APP.TXT') == 'from the app window' && !/from the app window/.test(await p2.evaluate('SYS()')));
  ok('37. no page error', !errs.length && !errs2.length, [errs, errs2]);
  await b.close(); srv.close();
  const pass = R.filter(Boolean).length; console.log(`${pass}/${R.length} passed`); process.exit(pass == R.length ? 0 : 1)
})().catch(e => { console.error(e); process.exit(1) });
