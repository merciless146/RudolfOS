// 1.6.5 Part 27: a web app's page comes from rudolfd with /lib/pkgsave.js at the start of its head, its length right and the rest as it is on
// the disk; its other files, a page without a head, a part of a page and every page that is not a package's are sent as they are.
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'); const R = [], T = fs.mkdtempSync(path.join(os.tmpdir(), 'pks-'));
const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (!c && d !== undefined ? ' - ' + JSON.stringify(d).slice(0, 400) : '')) };
cp.execFileSync('gcc', ['-O1', '-w', '-o', T + '/s', path.join(__dirname, 'fixtures/pkgserve.c'), '-lz']);
const get = (txt, p, rg) => { fs.writeFileSync(T + '/f', txt); const o = cp.execFileSync(T + '/s', [T + '/f', p].concat(rg || []), {maxBuffer: 1e8}).toString('latin1'), i = o.indexOf('\r\n\r\n'); return {h: o.slice(0, i), b: o.slice(i + 4), n: +(/Content-Length: (\d+)/.exec(o) || [])[1]} };
const S = '<script src="/lib/pkgsave.js"></script>', P = '/pkg/a/www/index.html';
const page = '<!doctype html>\n<html><head><title>x</title></head><body>' + 'y'.repeat(200000) + '</body></html>';
let g = get(page, P); ok('1. a package\'s page: the script first in its head, the rest untouched, over more than one piece', g.b === page.replace('<head>', '<head>' + S), g.b.slice(0, 200)); ok('2. its length is the reply\'s', g.n == g.b.length, [g.n, g.b.length]); ok('3. its sandbox as before', /sandbox allow-scripts/.test(g.h) && !/same-origin/.test(g.h));
g = get('<HTML><HEAD></HEAD>', P); ok('4. a head in capitals too', g.b == '<HTML><HEAD>' + S + '</HEAD>', g.b);
for (const [n, t, p, r] of [['5. a page without a head', '<p>x', P], ['6. a package\'s script', 'a="<head>"', '/pkg/a/www/app.js'], ['7. a page that is not a package\'s', page, '/x/lib/a.html'], ['8. an empty page', '', P]]) { g = get(t, p, r); ok(n + ': as it is', g.b === t && g.n == t.length, [g.n, g.b.slice(0, 80)]) }
g = get(page, P, 'bytes=0-99'); ok('9. a part of a page: that part', g.b === page.slice(0, 100) && g.n == 100, [g.n, g.b.length]);
fs.rmSync(T, {recursive: true}); console.log(R.filter(Boolean).length + '/' + R.length + ' passed'); process.exit(R.every(Boolean) ? 0 : 1);
