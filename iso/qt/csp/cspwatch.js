// 1.6.3 (docs/plan-1.6.3.md Part 20, item 3a): every page test with the desktop page's strict policy reported. Loaded into
// a page test with NODE_OPTIONS="--require .../cspwatch.js": each test's own server, when it answers "/" or "/index.html"
// with HTML, adds Content-Security-Policy-Report-Only with the strict policy (read from rudolfd.c's CSP_STRICT, so the test
// and the system say the same), its reports sent to the collector (cspcollect.js, CSPWATCH_PORT or 8699). The tests
// themselves are unchanged: what the policy would stop is reported, nothing is stopped.
const http = require('http'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../sys/rudolfd.c'), 'utf8');
const m = /#define CSP_STRICT ((?:"[^"]*"\s*\\?\s*)+)/.exec(src);
const STRICT = m ? [...m[1].matchAll(/"([^"]*)"/g)].map(x => x[1]).join('') : '';
if (!STRICT) throw new Error('cspwatch: CSP_STRICT not found in rudolfd.c');
const PORT = +process.env.CSPWATCH_PORT || 8699, TEST = path.basename(process.argv[1] || '?');
const URI = `http://127.0.0.1:${PORT}/r?t=${encodeURIComponent(TEST)}`;
const wh = http.ServerResponse.prototype.writeHead;
http.ServerResponse.prototype.writeHead = function (code, a, b) {
  try {
    const u = String(this.req && this.req.url || '').split('?')[0];
    const hs = typeof a == 'object' && a ? a : b;
    const ct = String((hs && (hs['content-type'] || hs['Content-Type'])) || this.getHeader('content-type') || '');
    if ((u == '/' || u == '/index.html' || u == '/app.html') && /text\/html/i.test(ct) && !this.getHeader('content-security-policy-report-only'))
      this.setHeader('Content-Security-Policy-Report-Only', STRICT.replace("script-src 'self'", "script-src 'report-sample' 'self'") + '; report-uri ' + URI);
  } catch (e) {}
  return wh.apply(this, arguments);
};
