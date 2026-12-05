// 1.6.3 (docs/plan-1.6.3.md Part 26, item 2): a small ZIP extracted in the page (File Explorer's Extract here, files25.js zipToVfs)
// says what it changed: a name cut to C:'s 60 letters, a character a name on C: cannot hold, and -- new -- a second file whose name
// differs from another only in case gets a free name (C:'s own, "A - COPY.TXT") instead of overwriting the first. C:'s capitals
// are its own rule (rename56.js), not a change. The page alone, no rudolfd.   node zipnames163_t.js [CHROME]  (build iso/www first)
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
  ok('2. the changes kept: the free name, the character C: cannot hold, the 60-letter cut -- not plain.txt (only capitals)', r.ch.length == 3 && r.ch.some(([x, y]) => x == 'A.TXT' && y == 'A - COPY.TXT') && r.ch.some(([x, y]) => x == 'what?.txt' && y == 'WHAT_.TXT') && r.ch.some(([x, y]) => x == r.long && y.length == 60) && !r.ch.some(([x]) => x == 'plain.txt'), r.ch);
  ok('3. ...and said: "3 names were changed: …"', /^ 3 names were changed: A\.TXT → A - COPY\.TXT, what\?\.txt → WHAT_\.TXT, a name that is much/.test(r.said) && /…\.$/.test(r.said) === false && /\.$/.test(r.said), r.said);
  const none = await p.evaluate(async () => { const z = new JSZip(); z.file('x.txt', 'x'); const d = {}; await zipToVfs(await z.generateAsync({type: 'blob'}), d); return dlzSaid(zipToVfs.changed) });
  ok('4. nothing changed: nothing said', none === '', none);
  ok('5. no page errors', !errs.length, errs);
  await b.close(); srv.close(); const k = R.filter(Boolean).length; console.log(`${k}/${R.length} passed`); process.exit(k == R.length ? 0 : 1);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1) });
