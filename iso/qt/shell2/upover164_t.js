// The repair of 1.6.4 (the owner, 2026-12-28: "Yes, the repair should stop files being overwritten"): File Explorer's Upload onto a drive, by its button or by
// a drop, and Export selection to a folder wrote over a file of the same name without a word. Each is put beside it now, "name (2).ext". In the desktop
// page with a stand-in rudolfd whose drive is in memory (xdrag161_t.js's).   node upover164_t.js [CHROME]   (build iso/www first; UPOVER_WWW, UPOVER_PORT)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const WWW = process.env.UPOVER_WWW || path.join(__dirname, '../../../iso/www'), PORT = +process.env.UPOVER_PORT || 8623;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };
const MT = {'.wasm': 'application/wasm', '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff'};
/* ---- the stand-in's places: path -> {dir} or {b: Buffer}, each with mtime; three stores (a move across them is not a rename) ---- */
const F = new Map(), M = {refused: 0, late: '', calls: [], slow: 0, failWrite: '', badHash: '', links: new Map(), tmp: new Map()};
const store = p => p.startsWith('/media/sdb1') ? 'sdb1' : p.startsWith('/home/rudolf/Games') ? 'games' : p.startsWith('/home/rudolf/Downloads') ? 'dl' : 'x';
const par = p => p.replace(/\/[^/]+$/, '');
const mkdirs = p => { while (p && p != '/' && !F.has(p)) { F.set(p, {dir: true, mtime: 1.7e12}); p = par(p) } };
const put = (p, data, mtime) => { mkdirs(par(p)); F.set(p, {b: Buffer.from(data), mtime: mtime || 1.71e12}) };
const kids = d => [...F.keys()].filter(k => par(k) == d && k != d);
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const reset = () => { F.clear(); M.tmp.clear();
  mkdirs('/media/sdb1'); mkdirs('/home/rudolf/Games/DC'); mkdirs('/home/rudolf/Downloads/.accounts');
  put('/home/rudolf/Games/DC/manual.pdf', '%PDF-1.4 made up for the test\n'.repeat(40)); put('/home/rudolf/Games/DC/track01.bin', Buffer.alloc(300000, 7));
  put('/home/rudolf/Games/DC/cover.png', 'png made up'); mkdirs('/home/rudolf/Games/DC/Extras'); put('/home/rudolf/Games/DC/Extras/readme.txt', 'extras\n');
  put('/media/sdb1/photo-1.png', Buffer.alloc(1200, 1)); put('/media/sdb1/notes.txt', 'on the stick\n'); mkdirs('/media/sdb1/Backup') };
reset();
const J = (s, o, st) => { s.writeHead(st || 200, {'content-type': 'application/json'}); s.end(JSON.stringify(Object.assign({ok: !st || st < 300}, o))) };
const E = (s, st, m) => J(s, {error: m}, st);
const later = ms => new Promise(r => setTimeout(r, ms));
async function api(u, qs, body, s, m) { const q = new URLSearchParams(qs || ''), p = q.get('path'), a = u.slice(5);
  if (a.startsWith('fs/')) M.calls.push(a + ' ' + (p || (q.get('from') + ' > ' + q.get('to'))));
  if (a == 'disks') return J(s, {disks: [{name: 'sdb', bytes: 16e9, removable: true, model: 'Made-up Stick', partitions: [{name: 'sdb1', bytes: 16e9, fs: 'exfat', label: 'STICK', mount: '/media/sdb1'}]}]});
  if (a == 'fs/list') { if (!F.has(p) || !F.get(p).dir) return E(s, 404, 'no such folder');
    return J(s, {items: kids(p).filter(k => path.basename(k)[0] != '.' && k != M.late).map(k => { const e = F.get(k); return {name: path.basename(k), dir: !!e.dir, size: e.dir ? 0 : e.b.length, mtime: e.mtime} })}) }
  if (a == 'fs/tree') { if (m != 'POST') return E(s, 400, 'use POST'); if (!F.has(p)) return E(s, 404, 'no such folder'); const items = [];
    const walk = d => kids(d).forEach(k => { const e = F.get(k); items.push({p: k.slice(p.length + 1), dir: !!e.dir, size: e.dir ? 0 : e.b.length, mtime: e.mtime}); if (e.dir) walk(k) }); walk(p); return J(s, {items}) }
  if (a == 'fs/read') { if (M.slow) await later(M.slow); const e = F.get(p); if (!e || e.dir) return E(s, 404, 'not found'); s.writeHead(200, {'content-type': 'application/octet-stream'}); return s.end(e.b) }
  if (a == 'fs/hash') { const e = F.get(p); if (!e || e.dir) return E(s, 404, 'not found'); return J(s, {sha256: M.badHash && p.includes(M.badHash) ? '0'.repeat(64) : sha(e.b), size: e.b.length}) }
  if (a == 'fs/mkdir') { if (m != 'POST') return E(s, 400, 'use POST'); if (!F.has(par(p))) return E(s, 500, 'No such file or directory'); mkdirs(p); return J(s, {message: 'created'}) }
  if (a == 'fs/delete') { if (m != 'POST') return E(s, 400, 'use POST'); const e = F.get(p); if (!e) return E(s, 404, 'not found'); if (e.dir && kids(p).length) return E(s, 500, 'Directory not empty'); F.delete(p); return J(s, {message: 'deleted'}) }
  if (a == 'fs/write') { if (m != 'POST') return E(s, 400, 'use POST'); if (M.slow) await later(M.slow); if (M.failWrite && p.includes(M.failWrite)) return E(s, 500, 'write failed (drive full?)');
    if (!F.has(par(p))) return E(s, 500, 'cannot write here (read-only drive?)');
    const part = q.get('part'), fin = q.get('final') == '1';
    if (part != null) { const off = +part, cur = M.tmp.get(p) || Buffer.alloc(0); if (off && cur.length != off) return E(s, 409, 'a piece is missing: start again');
      const nb = Buffer.concat([off ? cur : Buffer.alloc(0), body]); if (!fin) { M.tmp.set(p, nb); return J(s, {message: 'piece', size: nb.length}) } M.tmp.delete(p); put(p, nb, +q.get('mtime') || 0); return J(s, {message: 'saved', size: nb.length}) }
    if (path.basename(p)[0] == '.') { M.refused++; return E(s, 403, 'not a place this account can reach') }   // (as rudolfd: nothing hidden)
    if (q.get('new') == '1' && [...F.keys()].some(k => k.toLowerCase() == p.toLowerCase())) { M.refused++; return E(s, 409, 'something with that name is already there') }
    put(p, body, +q.get('mtime') || 0); return J(s, {message: 'saved', size: body.length}) }
  if (a == 'fs/copy' || a == 'fs/move') { if (m != 'POST') return E(s, 400, 'use POST'); const f = q.get('from'), t = q.get('to'); if (M.slow) await later(M.slow); const e = F.get(f); if (!e) return E(s, 404, 'not found'); if (F.has(t)) return E(s, 409, 'something with that name is already there');
    if ((t + '/').startsWith(f + '/')) return E(s, 400, 'a folder cannot go inside itself');
    if (a == 'fs/copy') { if (e.dir) return E(s, 400, 'only a file is copied at a time'); if (M.failWrite && t.includes(M.failWrite)) return E(s, 500, 'the drive is full'); put(t, e.b, e.mtime); return J(s, {message: 'copied', size: e.b.length}) }
    if (store(f) != store(t)) return E(s, 409, 'another drive: copy it, then delete it');
    for (const k of [...F.keys()].filter(k => k == f || k.startsWith(f + '/')).sort((x, y) => x.length - y.length)) { F.set(t + k.slice(f.length), F.get(k)); F.delete(k) } return J(s, {message: 'moved'}) }
  if (a == 'dl/file' && q.get('to') == 'copy') { if (m != 'POST') return E(s, 400, 'use POST'); const dir = '/home/rudolf/Downloads/.accounts/' + q.get('acct') + '/', src = dir + q.get('name'); if (q.get('from') != 'home' || !F.has(src)) return E(s, 404, 'the file is not there any more');
    const as = q.get('as') || q.get('name'); let dst = dir + as; const rn = /^(.*?)(\.[^.]*)?$/.exec(as); for (let i = 2; F.has(dst); i++) dst = dir + rn[1] + ' (' + i + ')' + (rn[2] || '');
    put(dst, F.get(src).b); M.calls.push('dl/file copy ' + src + ' > ' + dst); return J(s, {path: dst, name: path.basename(dst), size: F.get(src).b.length}) }
  if (a == 'dl/link') { if (!F.has(p)) return E(s, 404, 'the file is not there any more'); const id = crypto.randomBytes(8).toString('hex'); M.links.set(id, p); return J(s, {url: '/dlf/' + id}) }
  if (a == 'dl/home') return J(s, {items: []});
  if (a == 'events/wait') { await later(20000); return J(s, {events: []}) }
  if (a == 'desktop/session') return M.session ? J(s, M.session) : E(s, 404, 'no native session');
  return J(s, {}) }
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const bs = [];
  q.on('data', d => bs.push(d)); q.on('end', () => { const body = Buffer.concat(bs);
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u.startsWith('/dlf/')) { const p = M.links.get(u.slice(5)); const e = p && F.get(p); if (!e) { s.writeHead(404); return s.end() } s.writeHead(200, {'content-type': 'application/octet-stream'}); return s.end(e.b) }
    if (u.startsWith('/api/')) return api(u, qs, body, s, q.method).catch(e => E(s, 500, e.message));
    const f = path.join(WWW, path.normalize(u)); if (!f.startsWith(WWW) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end() }
    s.writeHead(200, {'content-type': MT[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(s) }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
const GAMES = "{dev:'games',root:'/home/rudolf/Games',path:'/home/rudolf/Games/DC',label:'Games'}", STICK = "{dev:'sdb1',root:'/media/sdb1',path:'/media/sdb1',label:'STICK (16.0 GB)'}";
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const ctx = await b.newContext({viewport: {width: 1400, height: 900}});
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => { if (!/volUpd|debian/.test(e.stack || e.message || '')) errs.push(e.message) });
  const q = s => p.evaluate(s);
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof explorer == 'function' && typeof xfRun == 'function' && FSLOADED && fs['C:'] && IDB && IDB.db, null, {timeout: 30000});
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});
    ACCTS.length=0;ACCTS.push({n:'ann',h:await pwMake('a1'),r:'admin'});saveUser();USER=ACCTS[0];await userLogin(USER,'a1');window.elevate=async()=>true;
    const D=node(downloadsPath());Object.keys(D).forEach(k=>delete D[k]);
    for(let i=1;i<=6;i++)D['PIC-'+i+'.TXT']='picture '+i;D['ROMS']={};D['NOTE.TXT']='a note';
    D['notes.txt']='from the home';D['Report.TXT']='r1';D['report.txt']='r2';D['Backup']={'a.txt':'new a'};
    fsSave();explorer(downloadsPath());return 1})()`); await wait(600);
  const txt = f => { const e = F.get('/media/sdb1/' + f); return e && e.b ? e.b.toString() : e ? 'a folder' : null }, names = () => kids('/media/sdb1').map(k => path.basename(k)).sort().join('|');
  put('/media/sdb1/.env', 'secret kept'); put('/media/sdb1/late.txt', 'came meanwhile'); M.late = '/media/sdb1/late.txt'; put('/media/sdb1/Backup/a.txt', 'old a');
  await q(`(()=>{wins.slice().forEach(w=>w.close());window.XUP=explorer(downloadsPath());XUP.openRemote(${STICK});return 1})()`); await wait(900);
  const up = async l => { await q("(()=>{const e=XUP.body.querySelector('.fi');e.removeAttribute('accept');return 1})()"); await (await p.$('.win .fi')).setInputFiles(l.map(([n, t]) => ({name: n, mimeType: 'text/plain', buffer: Buffer.from(t)}))); await wait(900) };
  ok('1. the stick is open in File Explorer', await q("/notes.txt/.test(XUP.body.textContent)&&/photo-1/.test(XUP.body.textContent)"), await q("XUP.body.textContent.slice(0,300)"));
  await up([['notes.txt', 'new notes'], ['fresh.txt', 'fresh']]);
  ok('2. Upload: the file of that name is as it was, the new one beside it; another keeps its name', txt('notes.txt') == 'on the stick\n' && txt('notes (2).txt') == 'new notes' && txt('fresh.txt') == 'fresh', names());
  await up([['NOTES.txt', 'third']]); ok('3. ...the same name in other letters too (FAT and NTFS see one name)', txt('NOTES (3).txt') == 'third' && txt('notes.txt') == 'on the stick\n' && txt('NOTES.txt') == null, names());
  await up([['.env', 'mine'], ['late.txt', 'mine too']]);
  ok('4. one that came since the folder was read: rudolfd refuses the name, the next is taken; a hidden file there is not touched', txt('.env') == 'secret kept' && txt('late.txt') == 'came meanwhile' && txt('late (2).txt') == 'mine too' && M.refused == 2, [names(), M.refused]);
  await up([['Backup', 'a file named as a folder']]); ok('5. a file named as a folder there', txt('Backup') == 'a folder' && txt('Backup (2)') == 'a file named as a folder', names());
  // Export: the folder given as the picker gives it
  await q(`(()=>{XUP.close();window.showDirectoryPicker=async()=>rfDirHandle('/media/sdb1','sdb1');window.XUP=explorer(downloadsPath());return 1})()`); await wait(700);
  await (await p.$('.win .xc [data-k$="notes.txt"]')).click(); await p.keyboard.press('Control+a'); await wait(200);
  ok('5b. all of the folder is selected, and Export is in the list on the left', await q(`(()=>{const e=[...XUP.body.querySelectorAll('.xsi')].find(e=>/Export selection/.test(e.textContent));if(!e)return false;e.click();return true})()`)); await wait(1800);
  const all = [...F].filter(([k, e]) => k.startsWith('/media/sdb1/') && e.b).map(([k, e]) => k.slice(12) + '=' + e.b.toString().trim());
  ok('6. Export: nothing there is replaced, each is beside it', txt('notes.txt') == 'on the stick\n' && F.get('/media/sdb1/Backup/a.txt').b.toString() == 'old a' && all.some(x => /^notes \(\d\)\.txt=from the home$/.test(x)) && all.some(x => /^Backup \(\d\)\/a\.txt=new a$/.test(x)), all);
  ok('7. ...two that differ only in their letters: both there', all.some(x => /=r1$/.test(x)) && all.some(x => /=r2$/.test(x)), all);
  ok('no page errors', !errs.length, errs);
  await b.close(); srv.close(); console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})().catch(e => { console.log('FAIL', e); process.exit(1) });
