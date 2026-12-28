// 1.6.3 (docs/plan-1.6.3.md Part 26, item 2): a small ZIP extracted in the page (File Explorer's Extract here, files25.js zipToVfs)
// says what it changed: a name cut to C:'s 60 letters, a character a name on C: cannot hold, and -- new -- a second file whose name
// differs from another only in case gets a free name (C:'s own, "A - COPY.TXT") instead of overwriting the first. C:'s capitals
// are its own rule (rename56.js), not a change. The page alone, no rudolfd.
// 1.6.4 (track A2 item 4): Archive Manager's own Extract (all, selected; a ZIP's and a TAR's) places names the same way (files25.js
// arcPlace): it kept an older copy, where README.TXT overwrote Readme.txt; a folder no longer replaces a file of its name; and its
// Add a file asks before replacing a name the ZIP holds (Replace, Keep both, Cancel).
// 1.6.4 (track A2 item 6): a name cut to C:'s 60 letters keeps its type (files25.js nameCut: NAME~1.TXT, .TAR.GZ kept whole; two
// long names alike in their first letters get ~1 and ~2), where it was cut at the end and opened in nothing.   node zipnames163_t.js [CHROME]  (build iso/www first)
const {chromium} = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../../../iso/www');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + String(typeof d == 'string' ? d : JSON.stringify(d)).slice(0, 600) : '')) };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]);
  const f = u == '/' ? 'index.html' : u.slice(1); const p = path.join(WWW, f);
  if (!p.startsWith(WWW) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { s.writeHead(404); return s.end() }
  s.writeHead(200, {'content-type': /\.html$/.test(p) ? 'text/html' : /\.js$/.test(p) ? 'text/javascript' : 'application/octet-stream'}); s.end(fs.readFileSync(p)) }).listen(8601, '127.0.0.1');
(async () => {
  const b = await chromium.launch({executablePath: process.argv[2] || undefined}); const p = await (await b.newContext()).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8601/'); await p.waitForFunction(() => typeof zipToVfs == 'function' && typeof dlzSaid == 'function' && typeof JSZip != 'undefined' && typeof uniq == 'function', null, {timeout: 30000});
  const r = await p.evaluate(async () => {
    const z = new JSZip(); const long = 'a name that is much longer than sixty letters, as people name their files.txt';
    z.file('Notes/a.txt', 'first'); z.file('Notes/A.TXT', 'second'); z.file('what?.txt', 'q'); z.file(long, 'long'); z.file('plain.txt', 'p');
    const blob = await z.generateAsync({type: 'blob'}); const dest = {}; const n = await zipToVfs(blob, dest);
    return {n, keys: Object.keys(dest).sort(), notes: Object.keys(dest.NOTES || {}).sort(), a: (dest.NOTES || {})['A.TXT'], a2: (dest.NOTES || {})['A - COPY.TXT'], ch: zipToVfs.changed, said: dlzSaid(zipToVfs.changed), long};
  });
  ok('1. two names that differ only in case: both kept (A.TXT, and A - COPY.TXT: C:\'s own free name, as File Explorer\'s copies), neither overwritten', r.notes.join() == 'A - COPY.TXT,A.TXT' && r.a == 'first' && r.a2 == 'second', r);
  ok('2. the changes kept: the free name, the character C: cannot hold, the 60-letter cut -- not plain.txt (only capitals)', r.ch.length == 3 && r.ch.some(([x, y]) => x == 'A.TXT' && y == 'A - COPY.TXT') && r.ch.some(([x, y]) => x == 'what?.txt' && y == 'WHAT_.TXT') && r.ch.some(([x, y]) => x == r.long && y.length <= 60 && /~1\.TXT$/.test(y)) && !r.ch.some(([x]) => x == 'plain.txt'), r.ch);
  ok('3. ...and said: "3 names were changed: …"', /^ 3 names were changed: A\.TXT → A - COPY\.TXT, what\?\.txt → WHAT_\.TXT, a name that is much/.test(r.said) && /…\.$/.test(r.said) === false && /\.$/.test(r.said), r.said);
  const none = await p.evaluate(async () => { const z = new JSZip(); z.file('x.txt', 'x'); const d = {}; await zipToVfs(await z.generateAsync({type: 'blob'}), d); return dlzSaid(zipToVfs.changed) });
  ok('4. nothing changed: nothing said', none === '', none);
  // (1.6.4, track A2 item 4) a file and a folder of the same name: the folder no longer replaces the file
  const fd = await p.evaluate(async () => { const z = new JSZip(); z.file('Data', 'a file named Data'); z.file('data/inner.txt', 'inside');
    const d = {}; await zipToVfs(await z.generateAsync({type: 'blob'}), d); return {keys: Object.keys(d).sort(), f: await dataToBlob(d.DATA).text(), inner: (d['DATA - COPY'] || {})['INNER.TXT'], ch: zipToVfs.changed} });
  ok('6. a file "Data" and a folder "data/": the file kept, the folder a free name (DATA - COPY) holding its file, and said', fd.f == 'a file named Data' && fd.inner == 'inside' && fd.ch.some(([x, y]) => x == 'data' && y == 'DATA - COPY'), fd);

  // (1.6.4, track A2 item 4) Archive Manager's own Extract (all, and selected), a ZIP's and a TAR's: it kept an older copy of the
  // extraction, and README.TXT overwrote Readme.txt there; and its Add replaced a file of the same name without asking
  await p.waitForFunction(() => typeof archiveApp == 'function' && typeof FSLOADED != 'undefined' && FSLOADED && fs['C:'] && fs['C:'].USERS, null, {timeout: 30000});
  await p.evaluate(() => { try { svj('bd95setup', 1) } catch (e) {} ['oobe', 'login'].forEach(i => { const o = document.getElementById(i); o && o.remove() }); wins.slice().forEach(w => w.close()); USER = USER || ACCTS[0]; USER.r = 'admin';
    if (!HOME) { HOME = {DOCUMENTS: {}, DOWNLOADS: {}}; fs['C:'].USERS[uname()] = HOME } if (!HOME.DOCUMENTS) HOME.DOCUMENTS = {}; window.elevate = async () => true; window.notify = () => {};
    window.__dir = homePath('DOCUMENTS'); window.__pick = null; pickVfsFile = async () => window.__pick; arcPickMany = async () => window.__pick ? [window.__pick] : null; return 1 });
  const TAR = require('child_process').execFileSync('python3', ['-I', '-c', String.raw`
import tarfile, io, sys
b = io.BytesIO()
with tarfile.open(fileobj=b, mode='w', format=tarfile.USTAR_FORMAT) as t:
    for n, d in [('Readme.txt', b'first'), ('README.TXT', b'second'), ('keep.txt', b'k')]:
        ti = tarfile.TarInfo(n); ti.size = len(d); ti.mtime = 1700000000; t.addfile(ti, io.BytesIO(d))
sys.stdout.buffer.write(b.getvalue())`]).toString('base64');
  async function am(fold, file, data, sel) {
    return p.evaluate(async ([fold, file, data, sel]) => { wins.slice().forEach(W => { try { W.close() } catch (e) {} }); const D = node(__dir); D[fold] = {}; const at = [...__dir, fold, file];
      node(at.slice(0, -1))[file] = data; fsSave(); const W = archiveApp(at), st = W.body.querySelector('.stat'); const t0 = Date.now();
      while (/Reading|^$/.test(st.textContent) && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 50)); const said = st.textContent;
      if (sel) { W.body.querySelectorAll('.al tbody tr[data-f]').forEach(r => { if (sel.includes(r.dataset.path)) { const c = r.querySelector('input'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})) } }); W.body.querySelector('.es').click() } else W.body.querySelector('.ex').click();
      const t1 = Date.now(); while ((/Extracting/.test(st.textContent) || st.textContent == said) && Date.now() - t1 < 15000) await new Promise(r => setTimeout(r, 50));
      const out = {}; const walk = (o, pre) => { for (const [k, v] of Object.entries(o)) { if (isDir(v)) walk(v, pre + k + '\\'); else out[pre + k] = typeof v == 'string' && !v.startsWith('data:') ? v : '<bytes>' } };
      walk(node(at.slice(0, -1)), ''); delete out[file]; const ex = st.textContent; W.close(); return {ex, out} }, [fold, file, data, sel || null]) }
  const zb = await p.evaluate(async () => { const z = new JSZip(); z.file('Notes/Readme.txt', 'first'); z.file('Notes/README.TXT', 'second'); z.file('Data', 'file'); z.file('data/in.txt', 'in');
    return 'data:application/zip;base64,' + await z.generateAsync({type: 'base64'}) });
  let a = await am('AM1', 'TWINS.ZIP', zb);
  ok('7. Archive Manager, Extract all of a ZIP: Readme.txt and README.TXT both kept (the second a free name), neither overwritten', a.out['TWINS\\NOTES\\README.TXT'] == 'first' && a.out['TWINS\\NOTES\\README - COPY.TXT'] == 'second', a);
  ok('8. ...a file "Data" and a folder "data/" both kept (the second one met a free name), and the names changed said ("2 names were changed: …")',
    ((a.out['TWINS\\DATA'] == '<bytes>' && a.out['TWINS\\DATA - COPY\\IN.TXT'] == 'in') || (a.out['TWINS\\DATA - COPY'] == '<bytes>' && a.out['TWINS\\DATA\\IN.TXT'] == 'in')) && /^Extracted 4 file\(s\) to TWINS\. 2 names were changed: README\.TXT → README - COPY\.TXT, (data|Data) → DATA - COPY\.$/.test(a.ex), a);
  a = await am('AM2', 'TWINS.ZIP', zb, ['Notes/Readme.txt', 'Notes/README.TXT']);
  ok('9. ...Extract selected of the two: both kept, and said', a.out['TWINS\\NOTES\\README.TXT'] == 'first' && a.out['TWINS\\NOTES\\README - COPY.TXT'] == 'second' && Object.keys(a.out).length == 2 && /1 name was changed: README\.TXT → README - COPY\.TXT\.$/.test(a.ex), a);
  a = await am('AM3', 'TWINS.TAR', 'data:application/x-tar;base64,' + TAR);
  ok('10. ...a TAR\'s Extract all: both kept, and said', a.out['TWINS\\README.TXT'] == 'first' && a.out['TWINS\\README - COPY.TXT'] == 'second' && a.out['TWINS\\KEEP.TXT'] == 'k' && /1 name was changed/.test(a.ex), a);

  // Add a file: a name the ZIP holds (here in other letters' case) is asked about: Cancel, Keep both, Replace
  // the archive for Add: README.TXT and Readme.txt at the top would already be twins, so one Readme.txt at the top
  const zb2 = await p.evaluate(async () => { const z = new JSZip(); z.file('Readme.txt', 'old'); z.file('other.txt', 'o'); return 'data:application/zip;base64,' + await z.generateAsync({type: 'base64'}) });
  const add2 = (choice) => p.evaluate(async ([zb, choice]) => { wins.slice().forEach(W => { try { W.close() } catch (e) {} }); const D = node(__dir); D.AM4 = {NEW: {'README.TXT': 'newer'}};
    const at = [...__dir, 'AM4', 'A.ZIP']; node(at.slice(0, -1))['A.ZIP'] = zb; fsSave(); const W = archiveApp(at), st = W.body.querySelector('.stat'); let t0 = Date.now();
    while (/Reading|^$/.test(st.textContent) && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 50));
    window.__pick = [...__dir, 'AM4', 'NEW', 'README.TXT']; W.body.querySelector('.ad').click(); t0 = Date.now(); let b = null;
    while (!(b = document.querySelector('.dlz' + choice)) && Date.now() - t0 < 5000) await new Promise(r => setTimeout(r, 50));
    const m = b && b.parentElement.parentElement.querySelector('.msg'), asked = m ? m.textContent : null; if (b) b.click();
    t0 = Date.now(); await new Promise(r => setTimeout(r, 300)); while (/Adding|Reading/.test(st.textContent) && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 50));
    const z = await JSZip.loadAsync(dataToBlob(node(at))); const names = Object.keys(z.files).filter(k => !z.files[k].dir).sort();
    const txt = {}; for (const k of names) txt[k] = await z.files[k].async('string'); const said = st.textContent; W.close(); return {asked, names, txt, said} }, [zb2, choice]);
  a = await add2('c');
  ok('11. Add a file named README.TXT to a ZIP holding Readme.txt: asked first ("A.ZIP already holds a file named Readme.txt…")', a.asked == 'A.ZIP already holds a file named Readme.txt. What should happen to it?', a);
  ok('12. ...Cancel: the ZIP unchanged, "Nothing was added."', a.names.join() == 'Readme.txt,other.txt' && a.txt['Readme.txt'] == 'old' && a.said == 'Nothing was added.', a);
  a = await add2('k');
  ok('13. ...Keep both: the old file kept, the new one under C:\'s free name', a.names.join() == 'README - COPY.TXT,Readme.txt,other.txt' && a.txt['Readme.txt'] == 'old' && a.txt['README - COPY.TXT'] == 'newer', a);
  a = await add2('r');
  ok('14. ...Replace: one README.TXT with the new bytes, no twin left', a.names.join() == 'README.TXT,other.txt' && a.txt['README.TXT'] == 'newer', a);
  const fresh = await p.evaluate(async () => { wins.slice().forEach(W => { try { W.close() } catch (e) {} }); const D = node(__dir); D.AM5 = {'X.TXT': 'x'}; const z = new JSZip(); z.file('y.txt', 'y');
    const at = [...__dir, 'AM5', 'B.ZIP']; D.AM5['B.ZIP'] = 'data:application/zip;base64,' + await z.generateAsync({type: 'base64'}); fsSave(); const W = archiveApp(at), st = W.body.querySelector('.stat'); let t0 = Date.now();
    while (/Reading|^$/.test(st.textContent) && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 50)); window.__pick = [...__dir, 'AM5', 'X.TXT']; W.body.querySelector('.ad').click();
    t0 = Date.now(); await new Promise(r => setTimeout(r, 600)); const asked = !!document.querySelector('.dlzr'); const zz = await JSZip.loadAsync(dataToBlob(node(at))); const n = Object.keys(zz.files).sort().join(); W.close(); return {asked, n} });
  ok('15. ...a new name: added at once, nothing asked', !fresh.asked && fresh.n == 'X.TXT,y.txt', fresh);
  // Replace with a file refused for its size (zipSizeOf made to say 300 MB once), then another file added: the old one is still there
  const big = await p.evaluate(async zb => { wins.slice().forEach(W => { try { W.close() } catch (e) {} }); const D = node(__dir); D.AM6 = {'README.TXT': 'too big', 'SMALL.TXT': 's', 'A.ZIP': zb}; fsSave(); const at = [...__dir, 'AM6', 'A.ZIP'];
    const W = archiveApp(at), st = W.body.querySelector('.stat'), until = async f => { const t = Date.now(); while (!f() && Date.now() - t < 8000) await new Promise(r => setTimeout(r, 50)) }; await until(() => !/Reading|^$/.test(st.textContent));
    const real = zipSizeOf; zipSizeOf = () => 300 * 1048576; window.__pick = [...__dir, 'AM6', 'README.TXT']; W.body.querySelector('.ad').click(); await until(() => document.querySelector('.dlzr')); document.querySelector('.dlzr').click(); await until(() => /Not added/.test(st.textContent));
    const said = st.textContent; zipSizeOf = real; window.__pick = [...__dir, 'AM6', 'SMALL.TXT']; W.body.querySelector('.ad').click(); await until(() => node(at) != zb);
    const z = await JSZip.loadAsync(dataToBlob(node(at))), old = z.file('Readme.txt'); W.close(); return {said, names: Object.keys(z.files).sort().join(), old: old && await old.async('string')} }, zb2);
  ok('15b. ...Replace with a file too big to add: "Not added", and the old one is still in the ZIP after the next Add', /^Not added/.test(big.said) && big.names == 'Readme.txt,SMALL.TXT,other.txt' && big.old == 'old', big);
  // (1.6.4, track A2 item 6) the 60-letter cut keeps the extension
  const nc = await p.evaluate(async () => { wins.slice().forEach(W => { try { W.close() } catch (e) {} });
    const X = 'x'.repeat(70), z = new JSZip(); z.file(X + '.txt', 'one'); z.file(X + 'y.txt', 'two'); z.file('r'.repeat(70) + '.tar.gz', 'tgz');
    z.file('f'.repeat(70) + '/in.txt', 'inside'); z.file('b'.repeat(54) + '.txt', 'b1'); z.file('B'.repeat(54) + '.TXT', 'b2'); z.file('.' + 'h'.repeat(70), 'dot');
    const d = {}; const n = await zipToVfs(await z.generateAsync({type: 'blob'}), d); const k = Object.keys(d);
    const one = k.find(x => x.startsWith('XXXX') && d[x] == 'one'), two = k.find(x => x.startsWith('XXXX') && d[x] == 'two'), fold = k.find(x => x.startsWith('FFFF'));
    const tgz = k.find(x => x.startsWith('RRRR')), bb = k.filter(x => x.startsWith('BBBB')), dot = k.find(x => x.startsWith('.HHH'));
    return {n, k, one, two, tgz, fold, inner: fold && d[fold]['IN.TXT'], bb, bbv: bb.map(x => d[x]), dot, types: [one, two].map(x => x && ext(x)), said: dlzSaid(zipToVfs.changed),
      unit: [nameCut('a'.repeat(60) + ''), nameCut('a'.repeat(57) + '.md'), nameCut('a'.repeat(58) + '.md'), nameCut('a'.repeat(70)), nameCut('a'.repeat(70) + '.verylongextension'),
        nameCut('a'.repeat(70) + '.txt', {[('a'.repeat(54) + '~1.txt')]: 1})]} });
  ok('6a. a 74-letter name.txt: cut to 60 letters or fewer, its start then ~1.TXT, so it is still a TXT (opens in Notepad)', nc.one && nc.one.length <= 60 && /^X+~1\.TXT$/.test(nc.one) && nc.types[0] == 'TXT', nc);
  ok('6b. ...a second long name alike in its first 54 letters: kept beside it as ~2.TXT, neither overwritten', nc.two && /^X+~2\.TXT$/.test(nc.two) && nc.two.length <= 60 && nc.one != nc.two, nc);
  ok('6c. ...a .tar.gz keeps both its extensions (~1.TAR.GZ); a long folder is cut too and holds its file', /^R+~1\.TAR\.GZ$/.test(nc.tgz || '') && nc.tgz.length <= 60 && /^F+~1$/.test(nc.fold || '') && nc.fold.length <= 60 && nc.inner == 'inside', nc);
  ok('6d. ...a 58-letter name and its case twin: the free name for the twin is cut back to 60 with its .TXT kept, both kept', nc.bb.length == 2 && nc.bb.every(x => x.length <= 60 && /\.TXT$/.test(x)) && nc.bbv.sort().join() == 'b1,b2', nc);
  ok('6e. ...a name starting with a dot has no extension to keep (cut, not thrown away); every cut said', nc.dot && nc.dot.length == 60 && /~1$/.test(nc.dot) && nc.n == 7 && /names were changed/.test(nc.said) && /~1\.TXT/.test(nc.said), nc);
  ok('6f. nameCut alone: 60 letters unchanged, 60 with .md unchanged, 61 cut to …~1.md, no extension cut to 60 with ~1, an extension past 10 letters not kept, the number skips a taken name',
    nc.unit[0].length == 60 && nc.unit[1].length == 60 && /^a+~1\.md$/.test(nc.unit[2]) && nc.unit[2].length == 60 && nc.unit[3].length == 60 && /~1$/.test(nc.unit[3]) && /~1$/.test(nc.unit[4]) && nc.unit[4].length == 60 && /~2\.txt$/.test(nc.unit[5]), nc.unit);
  a = await am('AM7', 'LONG.ZIP', await p.evaluate(async () => { const z = new JSZip(); z.file('Reports/' + 'q'.repeat(66) + '.pdf', 'pdf'); return 'data:application/zip;base64,' + await z.generateAsync({type: 'base64'}) }));
  ok('6g. Archive Manager\'s Extract all: the long .pdf comes out as …~1.PDF, and said', Object.keys(a.out).some(k => /^LONG\\REPORTS\\Q+~1\.PDF$/.test(k) && k.split('\\').pop().length <= 60) && /1 name was changed: q+\.pdf → Q+~1\.PDF\.$/.test(a.ex), a);
  ok('16. no page errors', !errs.length, errs);
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
