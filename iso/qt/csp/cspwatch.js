// 1.6.3 (docs/plan-1.6.3.md Part 20, item 3a): every page test with the desktop page's strict policy reported. Loaded into
// a page test with NODE_OPTIONS="--require .../cspwatch.js": each test's own server, when it answers "/" or "/index.html"
// with HTML, adds Content-Security-Policy-Report-Only with the strict policy (read from rudolfd.c's CSP_STRICT, so the test
// and the system say the same), its reports sent to the collector (cspcollect.js, CSPWATCH_PORT or 8699). The tests
// themselves are unchanged: what the policy would stop is reported, nothing is stopped.
const http = require('http'), fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../sys/rudolfd.c'), 'utf8');
const def = n => { const m = new RegExp('#define ' + n + ' ((?:"[^"]*"\\s*\\\\?\\s*)+)').exec(src); return m ? [...m[1].matchAll(/"([^"]*)"/g)].map(x => x[1]).join('') : '' };
// (1.6.3 Part 20, item 3b: the page's own inline scripts by hash, as rudolfd adds them: from the pages the tests serve)
const WWW = path.join(__dirname, '../../www'); let HS = '';
try { const pages = [path.join(WWW, 'index.html'), ...fs.readdirSync(path.join(WWW, 'a')).filter(f => f.endsWith('.html')).map(f => path.join(WWW, 'a', f))];
  const set = new Set(); for (const f of pages) { const m = /<meta name="rudolf-script-hashes" content="([^"]*)">/.exec(fs.readFileSync(f, 'utf8').slice(0, 65536)); if (m) m[1].split(' ').filter(Boolean).forEach(x => set.add(x)) }
  HS = [...set].join(' ') } catch (e) {}
const STRICT = def('CSP_SCRIPT') && def('CSP_REST') ? def('CSP_SCRIPT') + (HS ? ' ' + HS : '') + '; ' + def('CSP_REST') : '';
if (!STRICT) throw new Error('cspwatch: CSP_SCRIPT and CSP_REST not found in rudolfd.c');
const PORT = +process.env.CSPWATCH_PORT || 8699, TEST = path.basename(process.argv[1] || '?');
const URI = `http://127.0.0.1:${PORT}/r?t=${encodeURIComponent(TEST)}`;
// 1.6.3 (Part 20, item 3d): CSP_ENFORCE=1 sends the same policy as Content-Security-Policy (enforced; still reported, so the
// list says what was stopped). A test's own values injected at the top of <head> (between "<head>" and the page's
// '<meta charset="utf-8">': only there, never the page's own scripts) are listed by hash, as the page's are: a test's
// injected script runs, anything else inline, any handler and any eval are refused as on the real system.
const ENFORCE = process.env.CSP_ENFORCE == '1', crypto = require('crypto');
const injected = body => { const out = [], h = body.indexOf('<head>'), m = body.indexOf('<meta charset="utf-8">');
  if (h < 0 || m < h) return out;
  for (const x of body.slice(h + 6, m).matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    const a = x[1] || ''; if (/\ssrc=/.test(a) || (/\stype=/.test(a) && !/\stype=["']?(text\/javascript|application\/javascript|module)["']?/.test(a))) continue;
    out.push("'sha256-" + crypto.createHash('sha256').update(x[2], 'utf8').digest('base64') + "'") }
  return out };
const policy = body => { let p = STRICT.replace("script-src 'self'", "script-src 'report-sample' 'self'");
  if (ENFORCE && body) { const t = injected(body); if (t.length) { p = p.replace(/(script-src [^;]*)/, '$1 ' + t.join(' ')); if (!policy.said) { policy.said = 1; console.error('cspwatch: the test\'s own head script(s), by hash: ' + t.length) } } }
  return p + '; report-uri ' + URI };
const NAME = ENFORCE ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only';
const isPage = (res, hs) => { const u = String(res.req && res.req.url || '').split('?')[0];
  const ct = String((hs && (hs['content-type'] || hs['Content-Type'])) || res.getHeader('content-type') || '');
  return (u == '/' || u == '/index.html' || u == '/app.html') && /text\/html/i.test(ct) && !res.getHeader('content-security-policy-report-only') && !res.getHeader('content-security-policy') };
const P = http.ServerResponse.prototype, wh = P.writeHead, en = P.end, wr = P.write;
P.writeHead = function (code, a, b) {
  try { const hs = typeof a == 'object' && a ? a : b;
    if (isPage(this, hs)) { if (!ENFORCE) this.setHeader(NAME, policy('')); else { this.__cspWh = arguments; return this } } } catch (e) {}
  return wh.apply(this, arguments);
};
const MARK = '<meta name="rudolf-script-hashes"', own = b => String(b || '').slice(0, 65536).includes(MARK);   // (the desktop's own page only)
// (1.6.3 Part 20, item 3e, measured only: CSP_TT=1 adds Trusted Types as Report-Only, require-trusted-types-for 'script', so the
// reports list every place that hands a sink (innerHTML and the like) a plain string: what a policy would have to cover)
// 1.6.4 (docs/plan-1.6.4.md Part 1, item 1): what rudolfd sends now, its CSP_TT (the three policies of desktop/tt64.js), read from rudolfd.c
const TT = process.env.CSP_TT == '1' ? (def('CSP_TT') || "require-trusted-types-for 'script'") + '; report-uri ' + URI : '';
const flush = (res, chunk) => { const w = res.__cspWh; delete res.__cspWh;
  try { if (own(chunk)) { res.setHeader(NAME, policy(String(chunk))); if (TT) res.setHeader('Content-Security-Policy-Report-Only', TT) } } catch (e) {}
  wh.apply(res, w) };
P.write = function (chunk) { if (this.__cspWh) flush(this, typeof chunk == 'function' ? '' : chunk); return wr.apply(this, arguments) };   // (a page streamed: its first piece has the head)
P.end = function (chunk) {
  try { if (this.__cspWh) flush(this, typeof chunk == 'function' ? '' : chunk);
    else if (ENFORCE && !this.headersSent && isPage(this, null) && typeof chunk != 'function' && own(chunk)) { this.setHeader(NAME, policy(String(chunk || ''))); if (TT) this.setHeader('Content-Security-Policy-Report-Only', TT) } } catch (e) {}
  return en.apply(this, arguments);
};
