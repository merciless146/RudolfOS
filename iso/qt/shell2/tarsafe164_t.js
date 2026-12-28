// 1.6.4, track A2 item 3 (docs/plan-1.6.4.md, "Archive Manager and File Explorer: fixes and refinements"): the TAR reader.
// Archive Manager reads a .TAR in the page (apps25a.js tarEntries), and took every header as it was: `../up.txt` became a folder `..`
// in C:, `./x` a folder `.`, a link an empty file, a pax header a file `././@PaxHeader`, a 120-letter name its first 100 letters, and
// a damaged header was read on as if it were whole. Now, as dlzip.sh reads a ZIP: `..` or an absolute name refuses the whole archive,
// with the reason; links, devices and pipes are left out and counted; pax `path` and GNU `L` long names are read, ustar's prefix only
// in a ustar header; a header whose checksum fails, or an archive cut short, is "damaged" and nothing is extracted. A TAR kept on the
// disk is read through its link (it was its reference's text). The TARs are made by Python's tarfile (as GNU tar and others write
// them: ustar, GNU, pax) and changed byte by byte where a test needs it. The page alone, no rudolfd.
//   node tarsafe164_t.js [CHROME]  (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const {execFileSync} = require('child_process');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')) };

// the TARs, by Python's tarfile: name -> bytes
const PY = String.raw`
import tarfile, io, sys, os, json, base64
out = {}
def mk(fmt, items):
    b = io.BytesIO()
    with tarfile.open(fileobj=b, mode='w', format=fmt) as t:
        for it in items:
            ti = tarfile.TarInfo(it['name']); ti.mtime = 1700000000; ti.mode = 0o644
            k = it.get('type', 'file')
            if k == 'file':
                d = it.get('data', '').encode('utf-8'); ti.size = len(d); t.addfile(ti, io.BytesIO(d))
            elif k == 'dir': ti.type = tarfile.DIRTYPE; ti.mode = 0o755; t.addfile(ti)
            elif k == 'sym': ti.type = tarfile.SYMTYPE; ti.linkname = it['to']; t.addfile(ti)
            elif k == 'hard': ti.type = tarfile.LNKTYPE; ti.linkname = it['to']; t.addfile(ti)
            elif k == 'fifo': ti.type = tarfile.FIFOTYPE; t.addfile(ti)
            elif k == 'chr': ti.type = tarfile.CHRTYPE; ti.devmajor = 1; ti.devminor = 3; t.addfile(ti)
    return b.getvalue()
U, G, P = tarfile.USTAR_FORMAT, tarfile.GNU_FORMAT, tarfile.PAX_FORMAT
long = 'a folder with a long name/' + 'x' * 110 + '.txt'
out['plain'] = mk(U, [{'name': 'a.txt', 'data': 'alpha'}, {'name': 'sub', 'type': 'dir'}, {'name': 'sub/b.txt', 'data': 'beta'},
                      {'name': 'caf\u00e9 \u00f1o\u00f1o.txt', 'data': 'accents'}, {'name': 'with spaces/my notes.txt', 'data': 'spaced'},
                      {'name': 'empty dir', 'type': 'dir'}])
out['up'] = mk(U, [{'name': 'ok.txt', 'data': 'ok'}, {'name': '../up.txt', 'data': 'escaped'}])
out['deep'] = mk(U, [{'name': 'ok.txt', 'data': 'ok'}, {'name': 'a/b/../../../c.txt', 'data': 'escaped'}])
out['abs'] = mk(G, [{'name': 'ok.txt', 'data': 'ok'}, {'name': '/etc/rudolf-evil', 'data': 'escaped'}])
out['win'] = mk(U, [{'name': 'ok.txt', 'data': 'ok'}, {'name': 'C:/Windows/evil.txt', 'data': 'escaped'}])
out['bs'] = mk(U, [{'name': 'ok.txt', 'data': 'ok'}, {'name': '..\\evil.txt', 'data': 'escaped'}])
out['dots'] = mk(U, [{'name': './x/./y.txt', 'data': 'why'}, {'name': './', 'type': 'dir'}, {'name': './top.txt', 'data': 'top'}])
out['links'] = mk(G, [{'name': 'real.txt', 'data': 'real'}, {'name': 'LINK', 'type': 'sym', 'to': '/etc/passwd'},
                      {'name': 'HARD', 'type': 'hard', 'to': 'real.txt'}, {'name': 'PIPE', 'type': 'fifo'}, {'name': 'NULLDEV', 'type': 'chr'}])
out['paxlong'] = mk(P, [{'name': long, 'data': 'long pax'}, {'name': '\u00e9t\u00e9/\u0161ome.txt', 'data': 'pax utf8'}])
out['gnulong'] = mk(G, [{'name': long, 'data': 'long gnu'}])
out['ustarlong'] = mk(U, [{'name': 'p' * 120 + '/short.txt', 'data': 'prefixed'}])
out['paxup'] = mk(P, [{'name': 'ok.txt', 'data': 'ok'}, {'name': '../' + 'z' * 120 + '.txt', 'data': 'escaped by pax'}])
# a GNU header with a time in the bytes where ustar keeps its prefix (GNU's atime): the name must not take it as a prefix
g = bytearray(mk(G, [{'name': 'gnutime.txt', 'data': 'gnu'}]))
g[345:357] = b'15000000000\0'
g[148:156] = b'        '
g[148:156] = ('%06o\0 ' % sum(g[0:512])).encode()
out['gnutime'] = bytes(g)
# damaged: one letter of the second header's name changed (its checksum no longer adds up); and an archive cut short
d = bytearray(out['plain']); d[512 * 2 + 1] ^= 0x20; out['badsum'] = bytes(d)
out['short'] = mk(U, [{'name': 'a.txt', 'data': 'alpha'}, {'name': 'big.bin', 'data': 'B' * 5000}])[:512 * 4]
# a TAR over 1.5 MB (kept on the disk, read through its link)
out['big'] = mk(U, [{'name': 'big/one.bin', 'data': 'Q' * 2000000}, {'name': 'big/two.txt', 'data': 'two'}])
json.dump({k: base64.b64encode(v).decode() for k, v in out.items()}, sys.stdout)
`;
const TARS = Object.fromEntries(Object.entries(JSON.parse(execFileSync('python3', ['-I', '-c', PY], {maxBuffer: 64 << 20}).toString())).map(([k, v]) => [k, Buffer.from(v, 'base64')]));

const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  if (u == '/tarlink/big.tar') { s.writeHead(200, {'content-type': 'application/x-tar'}); return s.end(TARS.big) }
  const f = u == '/' ? 'index.html' : u.slice(1); const p = path.join(WWW, f);
  if (!p.startsWith(WWW) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': /\.html$/.test(p) ? 'text/html' : /\.js$/.test(p) ? 'text/javascript' : /\.wasm$/.test(p) ? 'application/wasm' : 'application/octet-stream'}); s.end(fs.readFileSync(p)) }).listen(8618, '127.0.0.1');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await (await b.newContext()).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); const q = s => p.evaluate(s);
  await p.goto('http://127.0.0.1:8618/'); await p.waitForFunction(() => typeof archiveApp == 'function' && typeof tarEntries == 'function' && typeof FSLOADED != 'undefined' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  await q(`(()=>{try{svj('bd95setup',1)}catch(e){}['oobe','login'].forEach(i=>{const o=document.getElementById(i);o&&o.remove()});wins.slice().forEach(w=>w.close());USER=USER||ACCTS[0];USER.r='admin';
    if(!HOME){HOME={DOCUMENTS:{},DOWNLOADS:{}};fs['C:'].USERS[uname()]=HOME}if(!HOME.DOCUMENTS)HOME.DOCUMENTS={};window.elevate=async()=>true;window.notify=()=>{};
    window.__dir=homePath('DOCUMENTS');return 1})()`);
  // each TAR in its own folder of Documents, opened in Archive Manager, then Extract all: what the window said, and what came out
  async function run(key, opts = {}) {
    const fold = 'T_' + key.toUpperCase();
    return q(`(async()=>{wins.slice().forEach(W=>{try{W.close()}catch(e){}});const D=node(__dir);D[${JSON.stringify(fold)}]={};const at=[...__dir,${JSON.stringify(fold)},'ARC.TAR'];
      node(at.slice(0,-1))['ARC.TAR']=${opts.ref ? `DLREF+JSON.stringify({p:'/home/rudolf/Downloads/big.tar',s:${TARS[key].length}})` : `'data:application/x-tar;base64,${TARS[key].toString('base64')}'`};fsSave();
      const W=archiveApp(at),st=W.body.querySelector('.stat');const t0=Date.now();while(/Reading/.test(st.textContent)&&Date.now()-t0<15000)await new Promise(r=>setTimeout(r,50));
      const listed=[...W.body.querySelectorAll('.al tbody tr[data-i]')].map(r=>(r.dataset.dir?'📁 ':'📄 ')+r.dataset.path);const said=st.textContent;
      W.body.querySelector('.ex').click();const t1=Date.now();while((/Extracting|^$/.test(st.textContent)||st.textContent==said)&&Date.now()-t1<15000)await new Promise(r=>setTimeout(r,50));
      const F=node(at.slice(0,-1)),out={};const walk=(o,pre)=>{for(const[k,v]of Object.entries(o)){if(isDir(v)){out[pre+k+'\\\\']='<dir>';walk(v,pre+k+'\\\\')}else out[pre+k]=typeof v=='string'&&!v.startsWith('data:')?v:'<bytes '+dataToBlob(v).size+'>'}};
      walk(F,'');delete out['ARC.TAR'];const ex=st.textContent;W.close();return {listed,said,ex,out}})()`) }

  let r = await run('plain');
  ok('1. a plain TAR (ustar): every file listed, folders too, names with accents and spaces whole',
    ['📄 a.txt', '📄 sub/b.txt', '📄 café ñoño.txt', '📄 with spaces/my notes.txt', '📁 sub', '📁 empty dir'].every(x => r.listed.includes(x)) && /^4 file\(s\) in ARC\.TAR$/.test(r.said), r);
  ok('2. ...Extract all: each file in its folder with its own bytes, the empty folder too', r.out['ARC\\A.TXT'] == 'alpha' && r.out['ARC\\SUB\\B.TXT'] == 'beta' && r.out['ARC\\CAFÉ ÑOÑO.TXT'] == 'accents' && r.out['ARC\\WITH SPACES\\MY NOTES.TXT'] == 'spaced' && r.out['ARC\\EMPTY DIR\\'] == '<dir>', r.out);

  for (const [k, nm, label] of [['up', '../up.txt', '`../up.txt`'], ['deep', 'a/b/../../../c.txt', '`a/b/../../../c.txt`'], ['abs', '/etc/rudolf-evil', 'an absolute name'],
    ['win', 'C:/Windows/evil.txt', 'a drive letter'], ['bs', '..\\evil.txt', 'Windows\' `..\\`'], ['paxup', '../' + 'z'.repeat(120) + '.txt', 'a pax `path` with `..` (past 100 letters)']]) {
    r = await run(k);
    ok(`3. ${label}: the whole archive refused, saying why ("points outside it (${nm.slice(0, 30)}…)"); nothing listed`, r.said == `This TAR has an entry that points outside it (${nm}), so it is not opened.` && !r.listed.length, r);
    ok(`4. ${label}: nothing extracted (no folder at all, no \`..\`)`, Object.keys(r.out).length == 0 && /nothing to extract/i.test(r.ex), r);
  }

  r = await run('dots');
  ok('5. `./x/./y.txt` and `./top.txt`: no folder named `.`, the files where they belong', r.out['ARC\\X\\Y.TXT'] == 'why' && r.out['ARC\\TOP.TXT'] == 'top' && !Object.keys(r.out).some(k => /(^|\\)\.(\\|$)/.test(k)) && r.listed.join('|') == '📄 x/y.txt|📄 top.txt', r);

  r = await run('links');
  ok('6. a symbolic link, a hard link, a pipe and a device: left out of the list, counted and said', r.listed.join('|') == '📄 real.txt' && r.said == '1 file(s) in ARC.TAR; 4 link(s) and special file(s) left out: they are not extracted.', r);
  ok('7. ...Extract all: only the real file; no empty LINK, HARD, PIPE or NULLDEV', JSON.stringify(Object.keys(r.out).sort()) == JSON.stringify(['ARC\\', 'ARC\\REAL.TXT']) && r.out['ARC\\REAL.TXT'] == 'real', r.out);

  const long = 'a folder with a long name/' + 'x'.repeat(110) + '.txt';
  r = await run('paxlong');
  ok('8. pax: a 136-letter name read whole from its `path` (it was its first 100 letters), no `@PaxHeader` file', r.listed.includes('📄 ' + long) && r.listed.includes('📄 été/šome.txt') && !r.listed.some(x => /PaxHeader/.test(x)), r.listed);
  ok('9. ...extracted with their own bytes (the long name cut to 60 letters keeping its .TXT, track A2 item 6: so it is text again)', Object.entries(r.out).some(([k, v]) => k.startsWith('ARC\\A FOLDER WITH A LONG NAME\\') && /~1\.TXT$/.test(k) && k.split('\\').pop().length <= 60 && v == 'long pax') && r.out['ARC\\ÉTÉ\\ŠOME.TXT'] == 'pax utf8', r.out);
  r = await run('gnulong');
  ok('10. GNU: a 136-letter name read whole from its `L` header, no `././@LongLink` file', r.listed.join('|') == '📄 ' + long && /^1 file/.test(r.said), r);
  r = await run('ustarlong');
  ok('11. ustar: a long path split into prefix and name read whole', r.listed.join('|') == '📄 ' + 'p'.repeat(120) + '/short.txt', r.listed);
  r = await run('gnutime');
  ok('12. GNU: a time where ustar keeps its prefix is not taken as part of the name', r.listed.join('|') == '📄 gnutime.txt' && r.out['ARC\\GNUTIME.TXT'] == 'gnu', r);

  r = await run('badsum');
  ok('13. a header whose checksum fails: "damaged", nothing listed, nothing extracted', /^This TAR archive is damaged \(at byte 1024\), so it is not opened\.$/.test(r.said) && !r.listed.length && !Object.keys(r.out).length, r);
  r = await run('short');
  ok('14. an archive cut short in a file: "damaged", nothing extracted (not half a file)', /^This TAR archive is damaged/.test(r.said) && !Object.keys(r.out).length, r);

  // a TAR kept on the disk (over 1.5 MB): its link (dl27.js dlLink) answered by this server
  await q(`window.dlLink=async v=>'/tarlink/big.tar'`);
  r = await run('big', {ref: true});
  ok('15. a TAR kept on the disk: read through its link (it was its reference\'s text), listed and extracted', r.listed.includes('📄 big/one.bin') && r.listed.includes('📄 big/two.txt') && r.out['ARC\\BIG\\TWO.TXT'] == 'two' && r.out['ARC\\BIG\\ONE.BIN'] == '<bytes 2000000>', r);
  const big = await q(`(()=>{const D=node(__dir);D.T_HUGE={'ARC.TAR':DLREF+JSON.stringify({p:'/home/rudolf/Downloads/huge.tar',s:300*1048576})};const W=archiveApp([...__dir,'T_HUGE','ARC.TAR']);return new Promise(r=>setTimeout(()=>{const s=W.body.querySelector('.stat').textContent;W.close();r(s)},400))})()`);
  ok('16. ...one too large for the page: said, not read', /^ARC\.TAR is 300(\.0+)? MB, more than the 64(\.0+)? MB Archive Manager can open here\.$/.test(big), big);

  // the reader alone: a header's size that is not a number, and two archives back to back are read as the first
  const odd = await q(`(()=>{const u=Uint8Array.from(atob('${TARS.plain.toString('base64')}'),c=>c.charCodeAt(0));u.set(new TextEncoder().encode('9z9'),124);
    let s=0;for(let i=0;i<512;i++)s+=i>=148&&i<156?32:u[i];u.set(new TextEncoder().encode(s.toString(8).padStart(6,'0')+'\\0 '),148);try{tarEntries(u);return 'read'}catch(e){return e.message}})()`);
  ok('17. a size that is not a number (with a good checksum): damaged', /damaged \(at byte 0\)/.test(odd), odd);
  ok('18. no page errors', !errs.length, errs);
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
