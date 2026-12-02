// 1.6.3 (Part 20, item 3a): the collector of the strict policy's reports while the page tests run (cspwatch.js sends them
// here). Each report one JSON line in OUT: {test, directive, blocked, file, line, col, sample, disposition}.
//   node cspcollect.js OUT [PORT]      (stopped by the runner that started it)
const http = require('http'), fs = require('fs');
const OUT = process.argv[2], PORT = +process.argv[3] || 8699;
http.createServer((q, s) => { let b = ''; q.on('data', d => { if (b.length < 65536) b += d }); q.on('end', () => {
  const t = new URL(q.url, 'http://x').searchParams.get('t') || '?';
  try { let j = JSON.parse(b); const L = Array.isArray(j) ? j.map(x => x.body || {}) : [j['csp-report'] || j];
    for (const r of L) fs.appendFileSync(OUT, JSON.stringify({test: t, directive: r['effective-directive'] || r.effectiveDirective || r['violated-directive'] || '?',
      blocked: r['blocked-uri'] || r.blockedURL || '', file: String(r['source-file'] || r.sourceFile || '').split('/').pop().split('?')[0],
      line: r['line-number'] || r.lineNumber || 0, col: r['column-number'] || r.columnNumber || 0, sample: String(r['script-sample'] || r.sample || '').slice(0, 80),
      disposition: r.disposition || ''}) + '\n') } catch (e) { fs.appendFileSync(OUT, JSON.stringify({test: t, unreadable: String(b).slice(0, 200)}) + '\n') }
  s.writeHead(204, {'access-control-allow-origin': '*'}); s.end() }) }).listen(PORT, '127.0.0.1', () => console.log('cspcollect: listening on ' + PORT));
