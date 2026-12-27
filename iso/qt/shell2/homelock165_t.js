// 1.6.5 (docs/plan-1.6.5.md Part 18, item 1 h): the page with rudolfd's own home requests (compiled from rudolfd.c, fixtures/homeapi.c), on a real
// encrypted home: what stays locked there (passwords and keys) is locked for the page, and nothing the page does by itself is refused: the sign-in, C:'s
// move into the home and up, a save, a large file in pieces, the events, Messages, Oracle's session, the Trash, its clean-up and signing in
// again. So the desktop's own names let through in rudolfd (fsu_home_locked) are all there are. Run by iso/qt/host/homelock165_page.sh, as root.
//   HL_BIN, HL_ROOT, HL_TMP: the program, the folder for accounts, a folder for bodies     (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), {execFile} = require('child_process');
const WWW = process.env.HOMELOCK_WWW || path.join(__dirname, '../../../iso/www'), PORT = +process.env.HOMELOCK165_PORT || 8697, {HL_BIN, HL_ROOT, HL_TMP} = process.env;
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 900) : '')) };
const CALLS = []; let nb = 0;
const home = (method, a, q, body) => new Promise(res => { let sp = method + ' ' + a + (q ? '?' + q : ''), f = null; if (body && body.length) { f = path.join(HL_TMP, 'b' + (++nb)); fs.writeFileSync(f, body); sp += ' <' + f }
  execFile(HL_BIN, [HL_ROOT, sp], {encoding: 'buffer', maxBuffer: 1 << 28}, (e, o) => { if (f) fs.unlinkSync(f); const i = o.indexOf('|'), st = +(/ (\d+) /.exec(o.slice(0, i).toString()) || [0, 500])[1]; CALLS.push([st, sp.replace(/ <.*/, '')]); const b = o.slice(i + 1, o.length - 1);
    res([st, a == 'home' ? Buffer.from(b.toString().replace('"supported":false', '"supported":true')) : b]) }) });   /* (the drive's own feature is asked of /persist, which is not here) */
const srv = http.createServer((q, s) => { const [u0, qs] = q.url.split('?'); const u = decodeURIComponent(u0); const ch = [];
  q.on('data', c => ch.push(c)); q.on('end', async () => {
    if (u == '/' || u == '/index.html') { s.writeHead(200, {'content-type': 'text/html'});
      return s.end(fs.readFileSync(path.join(WWW, 'index.html'), 'utf8').replace('<head>', '<head><script>window.RUDOLFD={token:"t",base:"",boot:"uefi",media:"disk",live:0,recovery:0};</script>')) }
    if (u == '/api/events/wait') return setTimeout(() => { s.writeHead(200); s.end('{"ok":true,"events":""}') }, 20000);
    if (u == '/api/home' || u.startsWith('/api/home/')) { const [st, b] = await home(q.method, u.slice(5), qs, Buffer.concat(ch)); s.writeHead(st, {'content-type': /home\/read/.test(u) && st == 200 ? 'application/octet-stream' : 'application/json'}); return s.end(b) }
    if (u.startsWith('/api/')) { const a = u.slice(5); s.writeHead(200, {'content-type': 'application/json'}); return s.end(JSON.stringify(/^dl\/(incoming|quarantine|home)$/.test(a) ? {ok: true, items: []} : a == 'health' ? {ok: true, events: []} : {ok: true})) }
    const f = path.join(WWW, path.normalize(u)); if (f.startsWith(WWW) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.writeHead(200); return s.end(fs.readFileSync(f)) }
    s.writeHead(404); s.end() }) }).listen(PORT, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await (await b.newContext({viewport: {width: 1280, height: 800}, timezoneId: 'UTC', locale: 'en-US'})).newPage();
  const errs = []; p.on('pageerror', e => { if (!/volUpd/.test(e.stack || '')) errs.push(e.message) }); const q = s => p.evaluate(s);
  await p.goto(`http://127.0.0.1:${PORT}/`); await p.waitForFunction(() => typeof fileMeta == 'function' && typeof fs != 'undefined' && fs['C:'] && IDB && IDB.db && FSLOADED, null, {timeout: 30000});
  await q(`(async()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});window.__sys=1;
    window.IN=async(n,pw)=>{const a=ACCTS.find(x=>x.n==n);if(USER)userLogout();USER=a;await userLogin(a,pw);for(let i=0;i<120&&!(hdOn()&&!(typeof CF=='object'&&CF.moving));i++)await new Promise(r=>setTimeout(r,250));await new Promise(r=>setTimeout(r,2500));return hdOn()};
    window.OUT=async()=>{if(USER){userLogout();USER=null}await new Promise(r=>setTimeout(r,200));await HD.chain;return 1};
    window.SETTLE=async()=>{fsFlush();await new Promise(r=>setTimeout(r,150));await HD.chain;await new Promise(r=>setTimeout(r,50));await HD.chain};
    window.D=(...a)=>homePath().concat(a);
    ACCTS.length=0;ACCTS.push({n:'joe',h:await pwMake('j1'),r:'admin',id:'u-joe'});saveUser();
    fs['C:']['OWN']={'NOTE.TXT':'a file of C: itself'};fsSave();fsFlush();metaScan();return 1})()`);
  const H = path.join(HL_ROOT, 'u-joe'), at = (...a) => path.join(H, ...a), has = (...a) => fs.existsSync(at(...a)), txt = (...a) => { try { return fs.readFileSync(at(...a), 'utf8') } catch (e) { return null } };
  const refused = () => CALLS.filter(([st]) => st == 403).map(x => x[1]);
  ok('1. the first sign-in makes the encrypted home', await q("IN('joe','j1')") && has('Documents'), CALLS.slice(-5));
  for (let i = 0; i < 40 && !has('OWN', 'NOTE.TXT'); i++) await wait(500); await q('SETTLE()');
  ok("2. C:'s move into the home and up out of Drive C, whole: its folder and its mark are not in the way", txt('OWN', 'NOTE.TXT') == 'a file of C: itself' && !has('.cfold') && !has('Drive C'), [fs.readdirSync(H), CALLS.filter(c => /cfold|Drive/.test(c[1])).slice(-12)]);
  // passwords and keys of programs, made while the desktop runs
  const SEC = ['.ssh/id_ed25519', '.gnupg/k', '.local/share/keyrings/login.keyring', '.config/gh/hosts.yml', '.netrc', '.claude/.credentials.json', 'Documents/proj/.git-credentials', 'Only/.ssh/k'];
  for (const s of SEC) { fs.mkdirSync(path.dirname(at(s)), {recursive: true}); fs.writeFileSync(at(s), 'secret-' + s) } fs.writeFileSync(at('Documents/proj/main.c'), 'int main;');
  const same = () => SEC.filter(s => txt(s) != 'secret-' + s);
  await q('OUT()'); await q("IN('joe','j1')"); await q('SETTLE()'); await q("(async()=>{for(const a of [['DOCUMENTS'],['DOCUMENTS','proj'],['Only']])await hdOpen(D(...a));return 1})()");
  // a save, a rename, a large file in pieces after a write of it that was stopped
  await q("(()=>{node(D('DOCUMENTS'))['a.txt']='one';fsSave();return 1})()"); await q('SETTLE()'); await q("(()=>{const d=node(D('DOCUMENTS'));d['p2']=d.proj;delete d.proj;fsSave();return 1})()"); await q('SETTLE()');
  ok('3. a save, and a folder with a program\'s passwords in it renamed: whole', txt('Documents', 'a.txt') == 'one' && txt('Documents/p2/.git-credentials') == 'secret-Documents/proj/.git-credentials' && txt('Documents/p2/main.c') == 'int main;' && !has('Documents/proj'), fs.readdirSync(at('Documents')));
  await q("(()=>{const d=node(D('DOCUMENTS'));d.proj=d.p2;delete d.p2;fsSave();return 1})()"); await q('SETTLE()');
  fs.writeFileSync(at('Documents', '.rudolf film.bin.rudolf-part'), 'left by a write that was stopped');
  await q("(async()=>{const b=new Uint8Array(33*1048576);b[0]=7;b[b.length-1]=9;await hdWriteBytes(hdQ(),'Documents/rudolf film.bin',b);return 1})()");
  const big = fs.readFileSync(at('Documents', 'rudolf film.bin')); ok('4. a large file whose name begins with "rudolf", written again after a write that was stopped: exactly its bytes', big.length == 33 * 1048576 && big[0] == 7 && big[big.length - 1] == 9 && !has('Documents', '.rudolf film.bin.rudolf-part'), big.length);
  // the desktop's own
  await q("(async()=>{logEvt('sys','homelock165');await new Promise(r=>setTimeout(r,200));return 1})()"); for (let i = 0; i < 40 && !/homelock165/.test(txt('.rudolf', 'events.log') || ''); i++) await wait(500);
  ok('5. the events kept in the home', /homelock165/.test(txt('.rudolf', 'events.log') || ''), CALLS.filter(c => /append/.test(c[1])));
  const M = await q("(async()=>{const w=x=>rd('home/write?'+hdQ()+'&path='+encodeURIComponent(x)+'&mkdirs=1',{method:'POST',body:new TextEncoder().encode('{}')}).then(r=>r.status,e=>e.message);return[await w(MSGF),new TextDecoder().decode(await hdRead(MSGF)),await w('.rudolf/oracle-session/w1.json'),((await rd('home/list?'+hdQ()+'&path='+encodeURIComponent('.rudolf/oracle-session'))).items||[]).length,!!await rdPost('home/delete?'+hdQ()+'&path='+encodeURIComponent('.rudolf/oracle-session/w1.json'))]})()");
  ok("6. Messages' record and Oracle's session", M[1] == '{}' && M[3] == 1 && M[4] === true && !has('.rudolf/oracle-session/w1.json'), M);
  // the Trash: a folder with a program's passwords in it, there and back; then emptied, and the clean-up
  await q("(()=>{trashPut([D('DOCUMENTS','proj')]);return 1})()"); await q('SETTLE()'); const gone = !has('Documents/proj'); await q("(()=>{trRestore(TR.findIndex(e=>e.n=='proj'));return 1})()"); await q('SETTLE()');
  ok('7. a folder put in the Trash and put back: whole', gone && !same().length && txt('Documents/proj/main.c') == 'int main;', same());
  await q("(()=>{trashPut([D('DOCUMENTS','a.txt')]);return 1})()"); await q('SETTLE()'); await q("(()=>{TR.length=0;trSave();return 1})()"); await wait(3600); await q('SETTLE()'); await q('hdTrashSweep()');
  const inTr = fs.readdirSync(at('.Trash')).filter(x => has('.Trash', x, 'a.txt')); ok('8. the Trash emptied: nothing of it is left there', !inTr.length && !has('Documents/a.txt'), inTr);
  ok('9. a folder with nothing but keys in it is not taken for an empty one', await q("rpBare(D('Only'))") === false);
  await q('OUT()'); ok('10. signed out and in again: all there', await q("IN('joe','j1')") && await q("(async()=>{await hdOpen(D('DOCUMENTS'));return isDir(node(D('DOCUMENTS','proj')))&&isDir(node(D('OWN')))})()")); await q('SETTLE()');
  ok('11. in all of it, not one of the page\'s own requests was refused', !refused().length && CALLS.length > 60, [CALLS.length, refused().slice(0, 6)]);
  const n0 = CALLS.length, X = await q(`(async()=>{const o=[];for(const s of ${JSON.stringify(SEC)}){const e=encodeURIComponent(s);for(const[m,u]of [['GET','home/read?path='+e],['GET','home/link?path='+e],['GET','home/hash?path='+e],['POST','home/write?path='+e],['POST','home/delete?path='+e],['POST','home/copy?from='+e+'&to=Documents/x.txt'],['POST','home/rename?from='+e+'&to=Documents/x.txt']]){const r=await fetch('/api/'+u+'&'+hdQ(),{method:m,headers:{'X-Rudolf-Token':RD.token},body:m=='POST'?'x':undefined});o.push(r.status)}}return o})()`);
  ok(`12. asked for by the page all the same (${X.length} requests): each refused, and the files as they were`, X.length == SEC.length * 7 && X.every(s => s == 403) && !same().length && !has('Documents/x.txt') && CALLS.length - n0 >= X.length, [X, same()]);
  ok('13. no page errors', !errs.length, errs);
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); await b.close(); srv.close(); process.exit(R.every(x => x) ? 0 : 1)
})().catch(e => { console.log('FAIL', e.stack || e); process.exit(1) });
