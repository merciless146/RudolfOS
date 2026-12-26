// 1.6.5 (the functions check of 2026-12-24 on the owner's ThinkPad: health.log said File Explorer showed only part of the largest folders, and
// nothing on the screen did). rudolfd lists at most 200,000 entries at once (60 in this check; the stand-in of unread164_t.js, its "total" as
// rudolfd-home.inc's). A folder shown in part says so, with both numbers, and is never taken for whole:
//   1. the desktop's own folders past the limit (Documents alone holds more): Downloads, C:\ and the rest are not shown as empty
//   2. one folder with more than the limit: the line above its files, the status line; one under it says nothing
//   3. renamed, it moves whole on the disk   4. Copy refuses it rather than copy it short   5. to the Trash: whole on the disk
//   6. the Terminal, search, Properties, Find duplicates and the backup   7. the 15 s re-read takes nothing away; System health's words
//   8. another account's home an administrator opens: said there too   9. a home under the limit asks for nothing more; nothing lost, no errors
//   node partfold165_t.js [CHROME]   (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));

// the disk: acct → Map(rel → {d} | {b, v}); the calls made
const USB = new Map(), DISK = new Map(), KEYS = new Map(), OPEN = new Set(), CALLS = []; let VN = 1;
const ver = () => 'v' + (VN++);
const FIRST = ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', 'Games', 'Drive C'], LIM = 60;
const mk = a => { if (!DISK.has(a)) { const m = new Map(); ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', '.Trash', '.rudolf'].forEach(x => m.set(x, {d: 1})); DISK.set(a, m) } return DISK.get(a) };
const parents = (m, rel) => { const p = rel.split('/'); for (let i = 1; i < p.length; i++) { const k = p.slice(0, i).join('/'); if (!m.has(k)) m.set(k, {d: 1}) } };
const ent = (k, x) => x.d ? {p: k, d: 1, s: 0, m: 0, v: 'd'} : {p: k, d: 0, s: x.b.length, m: 0, v: x.v};
// rudolfd's walk order: the desktop's folders first (at the top), then depth first, a folder before what is in it
const order = keys => { const top = k => { const t = k.split('/')[0], i = FIRST.indexOf(t); return i < 0 ? 99 : i };
  return keys.map(k => [top(k), k.replace(/\//g, '\u0000'), k]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).map(x => x[2]) };
const ORD = new Map();   /* (acct → the walk's order, made again when the disk changes) */
function walkOrder(acct, m) { let o = ORD.get(acct); if (!o || o.n !== m.size || o.dirty) { o = {n: m.size, keys: order([...m.keys()])}; ORD.set(acct, o) } return o.keys }
function api(method, a, q, body) { const p = new URLSearchParams(q || ''); CALLS.push(method + ' ' + a + '?' + (q || ''));
  const acct = p.get('acct'), m = acct && DISK.get(acct), post = () => method == 'POST';
  if (a == 'home') return [200, {ok: true, supported: true, accounts: [...DISK.keys()].map(id => ({id, unlocked: OPEN.has(id)})), session: ''}];
  if (a == 'home/unlock') { if (!post()) return [400, {ok: false, error: 'use POST'}]; const k = body.toString(); if (!/^[0-9a-f]{128}$/.test(k)) return [400, {ok: false, error: 'bad key'}];
    if (KEYS.has(acct) && KEYS.get(acct) != k) return [403, {ok: false, error: 'that key does not open this account\'s folder'}]; KEYS.set(acct, k); mk(acct); OPEN.add(acct); return [200, {ok: true}] }
  if (a == 'home/lock') { if (!post()) return [400, {ok: false, error: 'use POST'}]; OPEN.delete(acct); return [200, {ok: true}] }
  if (a == 'dl/incoming' || a == 'dl/quarantine' || a == 'dl/home') return [200, {ok: true, items: []}];
  if (a == 'events/wait') return [200, {ok: true, events: ''}];
  /* a USB drive (fs/*: rudolfd's own requests for a drive's files), for 16 to 18 */
  if (a.startsWith('fs/')) { const f = p.get('path'); if (a == 'fs/list') return [200, {ok: true, items: [...USB.keys()].filter(k => k.slice(0, k.lastIndexOf('/')) == f).map(k => ({name: k.split('/').pop(), dir: USB.get(k) === 1, size: USB.get(k) === 1 ? 0 : USB.get(k).length}))}];
    if (a == 'fs/mkdir') { USB.set(f, 1); return [200, {ok: true}] }
    if (a == 'fs/write') { const at = +(p.get('off') || p.get('at') || 0), was = USB.get(f); USB.set(f, at && Buffer.isBuffer(was) ? Buffer.concat([was.slice(0, at), body]) : Buffer.from(body)); return [200, {ok: true, size: USB.get(f).length, mtime: 0}] }
    if (a == 'fs/hash') { const b = USB.get(f); return Buffer.isBuffer(b) ? [200, {ok: true, sha256: require('crypto').createHash('sha256').update(b).digest('hex')}] : [404, {ok: false, error: 'not found'}] }
    return [200, {ok: true, items: []}] }
  if (!a.startsWith('home/')) return [200, {ok: true}];
  if (!OPEN.has(acct)) return [423, {ok: false, error: 'the account\'s folder is locked'}];
  const rel = p.get('path') || '', nd = p.get('nodot') == '1';
  if (rel.split('/').some(x => x == '..' || x == '.') || rel.startsWith('/')) return [400, {ok: false, error: 'bad path'}];
  if (post() && !/^home\/(stat|read|link)$/.test(a)) { const o = ORD.get(acct); if (o) o.dirty = 1 }
  if (a == 'home/tree' || a == 'home/list') { const part = p.get('part');
    if (BROKEN && rel == 'Broken') return [500, {ok: false, error: 'Input/output error'}];
    if (part && (rel || a != 'home/tree' || !/^(first|rest)$/.test(part))) return [400, {ok: false, error: 'part is first or rest, of the whole folder\'s tree'}];
    if (rel && !(m.get(rel) || {}).d) return [404, {ok: false, error: 'no such folder'}];
    const P = rel ? rel + '/' : '', items = []; let more = false;
    for (const k of walkOrder(acct, m)) { if (P && !k.startsWith(P)) continue; const r = k.slice(P.length), sub = r.split('/');
      if (a == 'home/list' && sub.length > 1) continue;
      if (nd && sub.some(x => x.startsWith('.'))) continue;
      if (part) { const t = k.split('/')[0], f = FIRST.includes(t), x = m.get(k); if (part == 'first' ? !(f || (!k.includes('/') && !x.d)) : (f || (!k.includes('/') && !x.d))) continue }
      if (items.length >= LIM) { more = true; break } items.push(ent(k, m.get(k))) }
    const all = [...m.keys()].filter(k => k.startsWith(P) && !k.slice(P.length).includes('/') && !(nd && k.slice(P.length).startsWith('.'))).length;
    return [200, Object.assign({ok: true, items, more}, more && a == 'home/list' ? {total: all} : {})] }
  if (a == 'home/stat') { const x = m.get(rel); return x ? [200, {ok: true, item: ent(rel, x)}] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/read') { const x = m.get(rel); return x && !x.d ? [200, x.b] : [404, {ok: false, error: 'not found'}] }
  if (a == 'home/link') return m.has(rel) ? [200, {ok: true, url: '/dlf/' + Buffer.from(acct + '\n' + rel).toString('hex')}] : [404, {ok: false, error: 'not found'}];
  if (a == 'home/write') { if (!post()) return [400, {ok: false, error: 'use POST'}]; const x = m.get(rel), base = p.get('base');
    if (x && x.d) return [400, {ok: false, error: 'that is a folder'}];
    if (base == 'new' && x) return [409, {ok: false, conflict: true, error: 'a file with that name already exists', v: x.v}];
    if (base && base != 'new' && x && x.v != base) return [409, {ok: false, conflict: true, error: 'the file was changed meanwhile', v: x.v}];
    parents(m, rel); const v = ver(); m.set(rel, {b: Buffer.from(body), v}); return [200, {ok: true, v}] }
  if (a == 'home/mkdir') { if (!post()) return [400, {ok: false, error: 'use POST'}]; parents(m, rel + '/x'); m.set(rel, {d: 1}); return [200, {ok: true}] }
  if (a == 'home/delete') { if (!post()) return [400, {ok: false, error: 'use POST'}]; [...m.keys()].forEach(k => { if (k == rel || k.startsWith(rel + '/')) m.delete(k) }); return [200, {ok: true}] }
  if (a == 'home/copy' || a == 'home/rename') { if (!post()) return [400, {ok: false, error: 'use POST'}]; const f = p.get('from'), t = p.get('to');
    if (!m.has(f)) return [404, {ok: false, error: 'not found'}]; if (m.has(t) && !p.get('replace')) return [409, {ok: false, error: 'already exists'}];
    if (t == f || t.startsWith(f + '/')) return [400, {ok: false, error: 'into itself'}]; parents(m, t);
    for (const k of [...m.keys()].filter(k => k == f || k.startsWith(f + '/'))) { const x = m.get(k); if (a == 'home/rename') m.delete(k); m.set(t + k.slice(f.length), x.d ? {d: 1} : {b: x.b, v: a == 'home/copy' ? ver() : x.v}) }
    return [200, {ok: true}] }
  if (a == 'home/recovered') return [200, {ok: true, days: 7, items: []}];
  return [404, {ok: false, error: 'unknown'}] }
let BROKEN = 0, SLOW = 0;   /* (a folder the disk does not give; an answer that takes a while) */
const PORT = 8798;
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const ch = [];
  q.on('data', c => ch.push(c)); q.on('end', () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
    if (u.startsWith('/dlf/')) { const [ac, rl] = Buffer.from(u.slice(5), 'hex').toString().split('\n'); const x = DISK.get(ac) && DISK.get(ac).get(rl);   /* (the file's bytes, as rudolfd's /dlf/ link) */
      if (!x || x.d) { s.writeHead(404); return s.end() } s.writeHead(200, {'content-type': 'application/octet-stream'}); return s.end(x.b) }
    if (SLOW && u == '/api/home/list' && !q.__late) { q.__late = 1; return setTimeout(() => reply(), SLOW) } reply(); function reply() {
    if (u.startsWith('/api/')) { const [st, b] = api(q.method, u.slice(5), qs, Buffer.concat(ch));
      if (Buffer.isBuffer(b)) { s.writeHead(st, {'content-type': 'application/octet-stream'}); return s.end(b) }
      s.writeHead(st, {'content-type': 'application/json'}); return s.end(JSON.stringify(b)) }
    const p = path.join(WWW, u.slice(1));
    if (!p.startsWith(WWW) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': /\.html$/.test(p) ? 'text/html' : /\.js$/.test(p) ? 'text/javascript' : /\.wasm$/.test(p) ? 'application/wasm' : 'application/octet-stream'}); s.end(fs.readFileSync(p)) } }) }).listen(PORT, '127.0.0.1');

(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined});
  const errs = []; const p = await (await b.newContext({viewport: {width: 1280, height: 800}})).newPage();
  p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) });
  const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:' + PORT + '/');
  await p.waitForFunction(() => typeof hdSync == 'function' && typeof explorer == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db && FSLOADED, null, {timeout: 30000});
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;window.notify=()=>{};
    window.SETTLE=async()=>{fsFlush();await new Promise(r=>setTimeout(r,100));await HD.chain;await new Promise(r=>setTimeout(r,50));await HD.chain};
    window.uuX=()=>wins.filter(w=>w.app=='explorer').at(-1);window.uuXS=()=>uuX().body.querySelector('.stat').textContent;
    window.uuXK=n=>uuX().body.querySelector('[data-k="'+CSS.escape([...P().path,n].join('/'))+'"]');
    window.P=()=>{const W=uuX();return W.__pn?W.__pn():null};
    window.uuXDIR=()=>uuX().body.querySelector('.ad').value;
    window.uuXROWS=()=>[...uuX().body.querySelectorAll('.xc [data-k]')].map(e=>e.dataset.k.split('/').pop()).sort();
    window.uuXEMPTY=()=>{const e=uuX().body.querySelector('.xc .xempty');return e?e.textContent:''};
    window.uuXBTN=t=>{const d=uuX().body.querySelector('.dlg');const b=d&&[...d.querySelectorAll('button')].find(x=>x.textContent==t);if(!b)return false;b.click();return true};
    window.uuuntil=async(f,ms)=>{const t=Date.now();while(Date.now()-t<(ms||10000)){let r;try{r=f()}catch(e){}if(r)return r;await new Promise(r=>setTimeout(r,40))}return null};
    window.uuOPEN=async p=>{wins.filter(w=>w.app=='explorer').forEach(w=>w.close());explorer(p);await new Promise(r=>setTimeout(r,300))};
    window.uuSEL=n=>{const e=[...uuX().body.querySelectorAll('.xc [data-k]')].find(x=>x.dataset.k.split('/').pop()==n);e.dispatchEvent(new MouseEvent('click',{bubbles:true}));return !!e};
    window.uuDBL=n=>{const e=[...uuX().body.querySelectorAll('.xc [data-k]')].find(x=>x.dataset.k.split('/').pop()==n);e.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));return !!e};
    ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'user',id:'u-ann'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');return 1})()`);
  await q('SETTLE()'); await q('userLogout()');

  const m = DISK.get('u-ann'), F = (k, t) => { parents(m, k); m.set(k, {b: Buffer.from(t), v: 'v' + k}) }, U = {b: Buffer.from('xy')};
  const many = (d, n) => { for (let i = 0; i < n; i++) F(d + '/f' + String(i).padStart(3, '0') + '.txt', 'n' + i) };
  const on = d => [...m.keys()].filter(k => k.startsWith(d + '/')).length;
  F('Documents/first.txt', 'first'); many('Documents/Old', 100); F('Documents/Zed/z.txt', 'z'); F('Documents/zlast.txt', 'zlast');
  F('Downloads/got.zip', 'got'); F('Downloads/In/deep.txt', 'deep'); F('Drive C/GAME.TXT', 'game'); F('top.txt', 'top');
  many('Big', 100); F('Small/s.txt', 's'); for (const d of ['Move', 'Bin']) many(d, 100); F('Move/a-sub/in.txt', 'in');
  const disk0 = new Set(m.keys());
  const HL = `window.HLS=[];window.hlNote=(k,t)=>{HLS.push(t)};`;
  await q(`(async()=>{${HL}USER=ACCTS[0];await userLogin(USER,'a1');return 1})()`); await q('SETTLE()');
  const band = () => q(`(()=>{const e=uuX().body.querySelector('.xpart');return e?e.textContent:''})()`);
  const open = a => q(`(async()=>{await uuOPEN(${a});await uuuntil(()=>!/Reading/.test(uuXEMPTY()));await new Promise(r=>setTimeout(r,250));return {rows:uuXROWS(),empty:uuXEMPTY(),st:uuXS()}})()`);
  const SAID = /This folder is too large to be shown whole: 60 of its 100 items are listed\. The others are on the disk, unchanged\./;

  // 1. the desktop's own folders
  let r = await open(`homePath('DOWNLOADS')`), b0 = await band();
  ok('1. Downloads, past the first listing (Documents alone fills it): its file and folder shown, not "This folder is empty"', JSON.stringify(r.rows) == '["In","got.zip"]' && !r.empty && !b0, [r, b0]);
  r = await open(`[...homePath('DOWNLOADS'),'In']`);
  ok('1b. ...and a folder in it', JSON.stringify(r.rows) == '["deep.txt"]', r);
  r = await open(`homePath('DOCUMENTS')`);
  ok('1c. Documents itself: every name of its own', JSON.stringify(r.rows) == '["Old","WELCOME.TXT","Zed","first.txt","zlast.txt"]' && !(await band()), r);
  r = await q(`[Object.keys(HOME['DRIVE C']||{}).join(),typeof HOME['top.txt'],Object.keys(HOME.PICTURES).length,hdUnread(HOME.PICTURES)]`);
  ok('1d. C:\\ (Drive C) and the files at the top are there; an empty folder is known to be empty', /GAME\.TXT/.test(r[0]) && r[1] == 'string' && r[2] == 0 && r[3] === false, r);
  r = await open(`[...homePath('DOCUMENTS'),'Old']`);
  ok('1e. a folder in Documents with more than the limit: 60 of 100, said', r.rows.length == 60 && SAID.test(await band()), [r.rows.length, await band()]);

  // 2
  r = await open(`[...homePath(),'Big']`); b0 = await band();
  ok('2. a folder of 100 with a limit of 60: said above its files with both numbers, and in the status line', r.rows.length == 60 && SAID.test(b0) && /^60 item\(s\) of 100\b/.test(r.st), [r.rows.length, b0, r.st]);
  r = await open(`[...homePath(),'Small']`);
  ok('2b. a small one: nothing said', r.rows.length == 1 && !(await band()) && /^1 item\(s\)  /.test(r.st), r);

  // 3. renamed after it was opened
  await open(`[...homePath(),'Move']`); let n0 = CALLS.length;
  await q(`(async()=>{HOME.Moved=HOME.Move;delete HOME.Move;fsSave();return 1})()`); await q('SETTLE()');
  let w = CALLS.slice(n0).filter(c => /^POST home\/(?!unlock)/.test(c));
  ok('3. renamed: moved whole on the disk by one home/rename (all 100 and a folder), nothing copied or left behind', on('Moved') == 102 && on('Move') == 0 && w.length == 1 && /home\/rename/.test(w[0]) && ![...m.keys()].some(k => /^\.Trash\/./.test(k)), [on('Moved'), on('Move'), w.slice(0, 4)]);
  r = await q(`(()=>{const v=HOME.Moved['f001.txt'];return isDlRef(v)?dlRefInfo(v).p:v})()`);
  ok('3b. ...its files open from the new place', /\/Moved\/f001\.txt$/.test(r), r);

  r = await open(`[...homePath(),'Moved','a-sub']`);
  ok('3c. ...and a folder in it, not opened before, opens there', JSON.stringify(r.rows) == '["in.txt"]', r);

  // 4. copied
  await open(`homePath()`); n0 = CALLS.length;
  r = await q(`(async()=>{const g=await hdAll([...homePath(),'Big']);
    uuSEL('Big');const x=uuX().body;x.querySelector('.cp').click();await uuOPEN(homePath('MUSIC'));uuX().body.querySelector('.ps').click();await new Promise(r=>setTimeout(r,900));return [g,Object.keys(HOME.MUSIC),FC.items.length]})()`); await q('SETTLE()');
  ok('4. a copy is refused, never made short', r[0] === false && r[2] == 1 && !r[1].length && on('Music') == 0, [r, on('Music')]);

  // 5. the Trash
  await open(`[...homePath(),'Bin']`); await q(`(async()=>{trashPut([[...homePath(),'Bin']]);return 1})()`); await q('SETTLE()');
  const inT = [...m.keys()].filter(k => /^\.Trash\/[^/]+\/Bin\/f/.test(k)).length;
  ok('5. moved to the Trash: all 100 on the disk in the home\'s .Trash, none deleted', inT == 100 && on('Bin') == 0, [inT, on('Bin')]);

  // 6
  r = await q(`(async()=>{const o={};const c=await shCmd('ls',['Big'],null,{cwd:homePath(),print(){}});o.ls=c;const f=await shCmd('find',['Big'],null,{cwd:homePath(),print(){}});o.find=f.slice(-120);
    await uuOPEN([...homePath(),'Big']);const s=uuX().body.querySelector('.sr'),d=uuX().body.querySelector('.deep');d.checked=true;d.dispatchEvent(new Event('change',{bubbles:true}));if(d.onchange&&!P)d.onchange();s.value='f00';s.dispatchEvent(new Event('input',{bubbles:true}));
    await uuuntil(()=>/^\d+ found/.test((uuX().body.querySelector('.xsrch')||{}).textContent||''),15000);o.srch=(uuX().body.querySelector('.xsrch')||{}).textContent;
    fileProps([...homePath(),'Big']);const W=wins.at(-1),t=()=>[...W.body.querySelectorAll('.ptab tr')].find(r=>r.cells[0].textContent=='Size').cells[1].textContent;await uuuntil(()=>!/counting/.test(t()));o.prop=t();W.close();
    const D=await dupWindow([...homePath(),'DOCUMENTS']);o.dup=D.body.querySelector('.dps').textContent;D.close();return o})()`);
  ok('6. the Terminal\'s ls and find say it', SAID.test(r.ls) && /not everything is listed/.test(r.find), [r.ls.slice(-160), r.find]);
  ok('6b. search says that not all of it was looked in', /too large, or could not be read, to be searched whole/.test(r.srch || ''), r.srch);
  ok('6c. Properties never gives the 60 as all of it', /^(At least|More than) |in 100 files/.test(r.prop), r.prop);
  ok('6d. Find duplicates names it as not looked in whole', /Not looked in whole, because too large: Old/.test(r.dup), r.dup);
  r = await q(`(async()=>{let rec=null;const said=[];window.notify=(t,b)=>said.push(t+': '+b);const ks=crypto.subtle.encrypt.bind(crypto.subtle);crypto.subtle.encrypt=(a,k,d)=>{try{const o=JSON.parse(new TextDecoder().decode(d));if(o.DOCUMENTS)rec=o}catch(e){}return ks(a,k,d)};
    await backupBlob();crypto.subtle.encrypt=ks;window.notify=()=>{};return {said,old:rec&&rec.DOCUMENTS.Old?Object.keys(rec.DOCUMENTS.Old).length:0}})()`);
  ok('6e. a backup keeps what the page has of it, and says that not everything is in it', r.old == 60 && r.said.some(x => /not in this backup/.test(x)), r);

  // 7
  const rows0 = await q(`[Object.keys(HOME.Big).length,Object.keys(HOME.DOWNLOADS).length,Object.keys(HOME.DOCUMENTS).length]`);
  await q('hdRefresh()'); await wait(200); await q('hdRefresh()'); await q('SETTLE()');
  r = await q(`[[Object.keys(HOME.Big).length,Object.keys(HOME.DOWNLOADS).length,Object.keys(HOME.DOCUMENTS).length],HLS.filter(t=>/200,000/.test(t))]`);
  ok('7. two re-reads take nothing away', JSON.stringify(r[0]) == JSON.stringify(rows0), [rows0, r[0]]);
  ok('7b. System health: once, and it says what is so (each folder is read when opened; a single large one is shown in part)', r[1].length == 1 && /reads each folder when you open it/.test(r[1][0]) && !/shows only part/.test(r[1][0]), r[1]);

  // 8. another account's home, read once and whole
  mk('u-bob'); OPEN.add('u-bob'); { const mb = DISK.get('u-bob'); for (let i = 0; i < 100; i++) mb.set('Documents/g' + String(i).padStart(3, '0'), {b: U.b, v: 'v'}); mb.set('Downloads/x.txt', {b: U.b, v: 'v'}) }
  r = await q(`(async()=>{const t=await hdLoadTree('u-bob','ticket');return [hdPartSaid(t.obj.DOCUMENTS),hdPartSaid(t.obj.DOWNLOADS),hdPartSaid(HOME.Small)]})()`);
  ok('8. another account\'s home: its cut folders say that not all is listed, those not reached too', /^This folder is too large to be shown whole: only \d+ of its items are listed/.test(r[0]) && /only 0 of its items/.test(r[1]) && r[2] === '', r);

  // 9
  await q('SETTLE()'); const moved = k => k.startsWith('Move/') || k == 'Move' || k.startsWith('Bin/') || k == 'Bin', lost = [...disk0].filter(k => !m.has(k) && !moved(k));
  const dbl = [...m.keys()].filter(k => /desktop copy/.test(k));
  await q('userLogout()'); await wait(300); for (const k of [...m.keys()]) if (/^(Big|Moved|Documents\/Old|\.Trash)\//.test(k)) m.delete(k); const o = ORD.get('u-ann'); if (o) o.dirty = 1; n0 = CALLS.length;
  await q(`(async()=>{USER=ACCTS[0];await userLogin(USER,'a1');return 1})()`);
  const ls = CALLS.slice(n0).filter(c => /home\/list/.test(c) && !/Trash|rudolf|\.config/.test(c));
  ok('9. a home under the limit: one listing of its top, as before; none of the desktop\'s own folders asked for again', ls.length == 1 && !/path=/.test(ls[0]), ls);
  ok('9b. nothing on the disk lost by any of it, nothing written twice, and no page errors', !lost.length && !dbl.length && !errs.length, {lost: lost.slice(0, 5), dbl, errs});
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
