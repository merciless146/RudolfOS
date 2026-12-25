// 1.6.4 (the functions check of 2026-12-24 on the owner's ThinkPad, F2): Settings > Storage showed the folders of the home not opened yet as
// "0 file(s), 0 B" (a folder is read when a window opens it, since #1506), so somebody could delete a full folder as an empty one. A folder
// not read yet is never called empty, anywhere. The stand-in rudolfd of homelazy164_t.js (home/tree with its 200,000-entry limit, home/list):
//   1. Settings > Storage: such a folder says "Not counted yet", one read in part "at least ..."; the button counts them on the disk, the
//      numbers right for 238,334 files too, and nothing of them kept in the page; a count that fails says so
//   2. the native Settings' figures (storSnap): the same words, "stor count" counts, the next page asked still knows the counts
//   3. Properties and the preview pane   4. File Explorer's status line while a folder is being read
//   5. the Terminal: DIR, ls, du, TYPE and a refused RD (it removed the full folder)   6. Find duplicates says what it did not look in
//   7. a backup leaves such a folder out and says so   8. programs' own listings: not known, never empty
//   9. nothing on the disk changed by any of it, no page errors
//   node unread164_t.js [CHROME]   (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const wait = ms => new Promise(r => setTimeout(r, ms));

// the disk: acct → Map(rel → {d} | {b, v}); the calls made
const USB = new Map(), DISK = new Map(), KEYS = new Map(), OPEN = new Set(), CALLS = []; let VN = 1;
const ver = () => 'v' + (VN++);
const FIRST = ['Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', 'Games', 'Drive C'], LIM = 200000;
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
    return [200, {ok: true, items, more}] }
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
const PORT = 8797;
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

  /* the disk: Full (3 files, 1 in a folder in it, one hidden); Part (a file, and a sub-folder); Huge, 238,334 files; Broken: home/tree and home/list of it fail */
  const m = DISK.get('u-ann'), F = (k, t) => { parents(m, k); m.set(k, {b: Buffer.from(t), v: 'v' + k}) };
  F('Full/one.txt', '12345'); F('Full/two.txt', '12345'); F('Full/in/three.txt', '1234567890'); F('Full/.hid', 'h');
  F('Part/a.txt', 'aaaa'); F('Part/sub/b.txt', 'bbbbbb'); F('Rdme/keep.txt', 'keep'); F('Empty/x', ''); m.delete('Empty/x'); F('Broken/z.txt', 'z');
  F('Documents/doc.txt', 'doc');
  for (let i = 0; i < 2383; i++) { const d = 'Huge/node_modules/p' + String(i).padStart(4, '0'); parents(m, d + '/x'); for (let j = 0; j < 100; j++) m.set(d + '/f' + j + '.js', {b: Buffer.from('xy'), v: 'v' + i + '.' + j}) }
  for (let i = 0; i < 34; i++) F('Huge/top' + i + '.txt', 't');
  const disk0 = new Set(m.keys());
  await q(`(async()=>{USER=ACCTS[0];await userLogin(USER,'a1');return 1})()`); await q('SETTLE()');
  const kept = () => q(`['Full','Huge','Part','Rdme','Broken'].filter(k=>hdUnread(HOME[k])&&!Object.keys(HOME[k]).length).join()`);
  const rows = () => q(`Object.fromEntries([...document.querySelectorAll('.sht2 tr')].map(r=>[r.cells[0].textContent,r.cells[1].textContent+' | '+r.cells[2].textContent]))`);
  const stor = () => q(`(async()=>{wins.slice().forEach(w=>w.close());settings('stor');await new Promise(r=>setTimeout(r,500));return 1})()`);
  BROKEN = 1;

  // 3, 4 first: they need the folders not counted
  let r = await q(`(async()=>{await uuOPEN(homePath());if(!uuX().body.querySelector('.xph'))uuX().body.querySelector('.xc').dispatchEvent(new KeyboardEvent('keydown',{key:'p',altKey:true,bubbles:true}));uuSEL('Full');await new Promise(r=>setTimeout(r,200));return (uuX().body.querySelector('.xph')||{parentNode:uuX().body}).parentNode.textContent})()`);
  ok('3a. the preview pane of a folder not read yet: not counted, never "0 files"', /Not opened yet, so not counted/.test(r) && !/\b0 files/.test(r), r);
  r = await q(`(async()=>{fileProps([...homePath(),'Full']);const W=wins.at(-1),t=()=>[...W.body.querySelectorAll('.ptab tr')].find(r=>r.cells[0].textContent=='Size').cells[1].textContent,a=t();await uuuntil(()=>!/counting/.test(t()));const b=t();W.close();return [a,b]})()`);
  ok('3b. Properties: "counting…", then what is in it on the disk (3 files, 1 folder, 20 B)', r[0] == 'counting…' && r[1] == '20 B in 3 files and 1 folders', r);
  r = await q(`(async()=>{fileProps([...homePath(),'Broken']);const W=wins.at(-1),t=()=>[...W.body.querySelectorAll('.ptab tr')].find(r=>r.cells[0].textContent=='Size').cells[1].textContent;await uuuntil(()=>!/counting/.test(t()));const b=t();W.close();return b})()`);
  ok('3c. ...one that cannot be read: said, no numbers', /could not be read from the disk/.test(r) && !/\b0 /.test(r), r);
  SLOW = 700; r = await q(`(async()=>{uuDBL('Rdme');await new Promise(r=>setTimeout(r,250));const s=uuXS();await uuuntil(()=>uuXROWS().includes('keep.txt'));await new Promise(r=>setTimeout(r,200));return [s,uuXS()]})()`); SLOW = 0;
  ok('4. the status line while a folder is read: not "0 item(s)"; then its count', !/\b0 item/.test(r[0]) && /not read yet/.test(r[0]) && /^1 item\(s\)/.test(r[1]), r);
  await q(`(async()=>{await hdOpen([...homePath(),'Part']);HD.cnt=new WeakMap();return 1})()`);

  // 1. Settings > Storage
  await stor(); r = await rows();
  ok('1. Your home folder: folders not opened yet say "Not counted yet", never "0 file(s)"; one with such a folder in it "at least"; an opened one its count',
    r.Full == 'Not counted yet | —' && r.Huge == 'Not counted yet | —' && r.Empty == 'Not counted yet | —' && r.Part == 'at least 1 file(s) | at least 4 B' && r.Rdme == '1 file(s) | 4 B' && /^2 file/.test(r.DOCUMENTS), r);
  const n0 = CALLS.length;
  r = await q(`(async()=>{const b=document.querySelector('.hcn');if(!b||b.hidden)return 'no button';b.click();const s=b.textContent+'/'+b.disabled;await uuuntil(()=>!b.disabled,45000);return s})()`);
  const t = await rows();
  ok('1b. Count the folders not opened yet: each counted on the disk, 238,334 files past rudolfd\'s limit too, an empty one 0', r == 'Counting…/true' && t.Full == '3 file(s) | 20 B' && t.Part == '2 file(s) | 10 B' && t.Huge.startsWith('238334 file(s) | ') && t.Empty == '0 file(s) | 0 B', [r, t]);
  ok('1c. ...one the disk does not give: "Could not be counted"; the button stays for it', t.Broken == 'Could not be counted | —' && await q(`!document.querySelector('.hcn').hidden`), t);
  ok('1d. ...only the numbers kept: the folders are still not read, and only home/tree and home/list were asked', (await kept()) == 'Full,Huge,Broken' && !CALLS.slice(n0).some(x => / home\/(?!tree|list|recovered|append|stat)/.test(x)), [await kept(), CALLS.slice(n0).filter(x => / home\//.test(x)).slice(0, 5)]);

  // 2. the native Settings' figures
  r = await q(`(async()=>{HD.cnt=new WeakMap();localStorage.removeItem('bd95stor:'+uid());await storDo('measure');const g=()=>ld('bd95stor:'+uid(),{}),row=k=>g().home.find(x=>x[0]==k).slice(3).join(' | ');
    const a=[row('Full'),row('Part'),g().un>0,g().op];await storDo('count');const b=[row('Full'),row('Huge'),g().op];HD.cnt=new WeakMap();await storDo('measure');return {a,b,c:row('Full')}})()`);
  ok('2. the native page\'s figures: the same words; "stor count" counts; the next page asked still knows them', JSON.stringify(r.a) == '["Not counted yet | —","at least 1 file(s) | at least 4 B",true,"measure"]' && r.b[0] == '3 file(s) | 20 B' && r.b[1].startsWith('238334 file(s)') && r.b[2] == 'count' && r.c == '3 file(s) | 20 B', r);

  // 6. duplicates
  r = await q(`(async()=>{HD.cnt=new WeakMap();const W=await dupWindow(homePath());const s=W.body.querySelector('.dps').textContent;W.close();return s})()`);
  ok('6. Find duplicates: names the folders it did not look in', /Not looked in, because not opened yet: .*Full/.test(r), r);
  // 8. programs
  r = await q(`(()=>{const s=makeSys({cwd:homePath()});const c=blzBoxCopy();let h=c.root;for(const k of c.home)h=h[k];return [s.list('Full')===undefined,/doc.txt/i.test(s.list('Documents')),'Full' in h]})()`);
  ok('8. a program\'s listing of such a folder: not known, never empty; Blitzen\'s sandbox does not get it as an empty folder', JSON.stringify(r) == '[true,true,false]', r);
  // 7. the backup
  r = await q(`(async()=>{const said=[];window.notify=(t,b)=>{said.push(t+': '+b)};let rec=null;const ks=crypto.subtle.encrypt.bind(crypto.subtle);crypto.subtle.encrypt=(a,k,d)=>{try{const o=JSON.parse(new TextDecoder().decode(d));if(o.DOCUMENTS)rec=o}catch(e){}return ks(a,k,d)};
    await backupBlob();crypto.subtle.encrypt=ks;window.notify=()=>{};return {said,full:rec&&'Full' in rec,doc:rec&&!!rec.DOCUMENTS}})()`);
  ok('7. a backup: a folder not read yet is not in it as an empty one, and it says so', r.full === false && r.doc && r.said.some(x => /not in this backup/.test(x) && /not opened/.test(x)), r);

  // 5. the Terminal (last: it reads the folders)
  await q(`(()=>{wins.slice().forEach(w=>w.close());const h=document.createElement('div');document.body.appendChild(h);window.TP=promptMount('',h);TP.cwd=homePath();
    window.TYPE=async l=>{const o=TP.term.querySelector('.o'),n=o.textContent.length;TP.input.value=l;TP.input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,500));return o.textContent.slice(n)};return 1})()`);
  r = await q(`TYPE('RD Full')`);
  ok('5. RD of a full folder not read yet: refused (it removed it)', /not empty/.test(r) && await q(`isDir(HOME.Full)`), r);
  await q('SETTLE()'); ok('5b. ...and it is whole on the disk', m.has('Full/in/three.txt') && ![...m.keys()].some(k => /^\.Trash\/./.test(k)), [...m.keys()].filter(k => /^\.Trash/.test(k)));
  r = [await q(`TYPE('DIR Part\\\\sub')`), await q(`TYPE('ls Full/in')`.replace('/', '\\\\\\\\')), await q(`TYPE('TYPE Full\\\\in\\\\three.txt')`), await q(`TYPE('ls -l')`), await q(`TYPE('du Broken')`)];
  ok('5c. DIR and ls read such a folder first, TYPE shows its file; ls -l does not say 0; du of one that cannot be read says so', /1 file\(s\)/.test(r[0]) && /three\.txt/.test(r[1]) && /1234567890/.test(r[2]) && /d +\?  Huge/.test(r[3]) && /could not be read/.test(r[4]), r);

  // 9
  await q('SETTLE()'); const lost = [...disk0].filter(k => !m.has(k));
  ok('9. nothing on the disk lost by any of it, and no page errors', !lost.length && !errs.length, {lost: lost.slice(0, 5), errs});
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
