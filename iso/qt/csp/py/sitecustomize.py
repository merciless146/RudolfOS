# 1.6.3 (docs/plan-1.6.3.md Part 20, item 3a): the WebKit page tests (Lite's rudolf-webkit, Native's rudolf-native; their
# servers are Python's http.server) with the desktop page's strict policy reported, as cspwatch.js does for Chromium's:
# with PYTHONPATH=iso/qt/csp/py, an HTML answer to "/" or "/index.html" gets Content-Security-Policy-Report-Only with
# rudolfd.c's CSP_STRICT, its reports to the collector (cspcollect.js, CSPWATCH_PORT or 8699). Nothing else changes.
import os, re, sys, http.server
def _strict():
    here = os.path.dirname(os.path.abspath(__file__))
    try: src = open(os.path.join(here, '../../../sys/rudolfd.c')).read()
    except Exception: return ''
    d = lambda n: (lambda m: ''.join(re.findall(r'"([^"]*)"', m.group(1))) if m else '')(re.search(r'#define ' + n + r' ((?:"[^"]*"\s*\\?\s*)+)', src))
    hs = []   # (1.6.3 Part 20, item 3b: the page's own inline scripts by hash, as rudolfd adds them)
    www = os.path.join(here, '../../../www')
    for f in [os.path.join(www, 'index.html')] + [os.path.join(www, 'a', n) for n in (os.listdir(os.path.join(www, 'a')) if os.path.isdir(os.path.join(www, 'a')) else []) if n.endswith('.html')]:
        try:
            m = re.search(r'<meta name="rudolf-script-hashes" content="([^"]*)">', open(f, encoding='utf-8').read(65536))
            if m: hs += [x for x in m.group(1).split() if x not in hs]
        except Exception: pass
    return (d('CSP_SCRIPT') + (' ' + ' '.join(hs) if hs else '') + '; ' + d('CSP_REST') + ('; ' + d('CSP_TT') if d('CSP_TT') else '')) if d('CSP_SCRIPT') else ''   # (1.6.4 Part 1, item 3: Trusted Types in it)
_S = _strict().replace("script-src 'self'", "script-src 'report-sample' 'self'")
_T = os.path.basename(sys.argv[0] if sys.argv and sys.argv[0] else '?')
_U = 'http://127.0.0.1:%s/r?t=%s' % (os.environ.get('CSPWATCH_PORT', '8699'), _T)
# 1.6.3 (Part 20, item 3d): CSP_ENFORCE=1 sends it as Content-Security-Policy (enforced, still reported), only on the desktop's
# own page (the one carrying <meta name="rudolf-script-hashes">: a test's stand-in desk is left alone), and a test's own values
# injected at the top of <head> (between "<head>" and the page's '<meta charset="utf-8">', only there) listed by hash, as
# cspwatch.js does for Chromium's tests.
import base64, hashlib
_E = os.environ.get('CSP_ENFORCE') == '1'
def _inj(body):
    h, m = body.find('<head>'), body.find('<meta charset="utf-8">')
    if h < 0 or m < h: return []
    out = []
    for a, t in re.findall(r'<script(\s[^>]*)?>([\s\S]*?)</script>', body[h + 6:m]):
        if re.search(r'\ssrc=', a or '') or (re.search(r'\stype=', a or '') and not re.search(r'\stype=["\']?(text/javascript|application/javascript|module)["\']?', a)): continue
        out.append("'sha256-" + base64.b64encode(hashlib.sha256(t.encode('utf-8')).digest()).decode() + "'")
    return out
class _W:
    def __init__(self, h, w): self._h, self._w = h, w
    def write(self, b):
        h = self._h; h.wfile = self._w
        try:
            body = b.decode('utf-8', 'replace') if isinstance(b, (bytes, bytearray)) else str(b)
            if '<meta name="rudolf-script-hashes"' in body[:65536]:
                p = _S; t = _inj(body)
                if t: p = re.sub(r'(script-src [^;]*)', lambda m: m.group(1) + ' ' + ' '.join(t), p, count=1)
                _sh(h, 'Content-Security-Policy', p + '; report-uri ' + _U)
        except Exception: pass
        _eh(h); return self._w.write(b)
    def __getattr__(self, k): return getattr(self._w, k)
_sh, _eh = http.server.BaseHTTPRequestHandler.send_header, http.server.BaseHTTPRequestHandler.end_headers
def send_header(self, k, v):
    if str(k).lower() == 'content-type': self._csp_ct = str(v)
    return _sh(self, k, v)
def end_headers(self):
    try:
        p = str(getattr(self, 'path', '')).split('?')[0]
        if _S and p in ('/', '/index.html') and 'html' in getattr(self, '_csp_ct', '').lower():
            if _E: self.wfile = _W(self, self.wfile); return
            _sh(self, 'Content-Security-Policy-Report-Only', _S + '; report-uri ' + _U)
    except Exception: pass
    return _eh(self)
http.server.BaseHTTPRequestHandler.send_header = send_header
http.server.BaseHTTPRequestHandler.end_headers = end_headers
