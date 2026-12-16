# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 20, item 3b): the page's own inline scripts, listed by hash.
# The page's policy runs no inline script but these: each <script> element of the page (no src, a JavaScript type) and each
# of the frames' scripts (desktop/frames63/*.js, which the page puts into the frames it draws itself: Oracle's own pages and
# the others, srcdoc frames that have the page's policy). meta(html, extra) puts their SHA-256s into the page, in
# <meta name="rudolf-script-hashes" content="'sha256-…' …">, which rudolfd reads from the page it serves and adds to its
# Content-Security-Policy's script-src (and the page's own <meta http-equiv="Content-Security-Policy">, item 3d).
import base64, hashlib, html.parser, os, re

class _P(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False); self.out = []; self.cur = None
    def handle_starttag(self, tag, attrs):
        if tag != 'script': return
        a = dict(attrs); t = (a.get('type') or '').strip().lower()
        self.cur = [] if 'src' not in a and t in ('', 'text/javascript', 'application/javascript', 'module') else None
    def handle_endtag(self, tag):
        if tag == 'script' and self.cur is not None: self.out.append(''.join(self.cur)); self.cur = None
    def handle_data(self, d):
        if self.cur is not None: self.cur.append(d)

def scripts(page):
    """the text of each inline script element of a page, as the browser hashes it"""
    p = _P(); p.feed(page); p.close(); return p.out

def h(text):
    return "'sha256-" + base64.b64encode(hashlib.sha256(text.encode('utf-8')).digest()).decode() + "'"

def frames(here):
    """the frames' scripts: {name: text}"""
    d = os.path.join(here, 'frames63'); out = {}
    for n in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        if n.endswith('.js'): out[n[:-3]] = open(os.path.join(d, n), encoding='utf-8').read().rstrip('\n')
    return out

def _rudolfd():
    """CSP_SCRIPT, CSP_REST and CSP_TT as rudolfd.c defines them (1.6.3 Part 20, item 3d: the page's own copy says the same;
    1.6.4 Part 1, item 3: Trusted Types in it)"""
    src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'iso', 'sys', 'rudolfd.c'), encoding='utf-8').read()
    d = lambda n: ''.join(re.findall(r'"([^"]*)"', re.search(r'#define ' + n + r' ((?:"[^"]*"\s*\\?\s*)+)', src).group(1)))
    return d('CSP_SCRIPT'), d('CSP_REST'), d('CSP_TT')

def policy(hs):
    """the page's own <meta http-equiv="Content-Security-Policy">: rudolfd's strict policy with the page's hashes, less what a
    meta cannot carry (frame-ancestors, reports: rudolfd's header has them)"""
    sc, rest, tt = _rudolfd()
    rest = '; '.join(x.strip() for x in rest.split(';') if x.strip() and not x.strip().startswith(('frame-ancestors', 'report-')))
    return sc + (' ' + ' '.join(hs) if hs else '') + '; ' + rest + '; ' + tt

def meta(page, extra=()):
    hs = []
    for t in list(scripts(page)) + list(extra):
        x = h(t)
        if x not in hs: hs.append(x)
    m = '<meta name="rudolf-script-hashes" content="' + ' '.join(hs) + '">'
    # (1.6.3 Part 20, item 3d: the page's own policy enforced with the same hashes, no 'unsafe-inline' or 'unsafe-eval')
    page = re.sub(r'<meta http-equiv="Content-Security-Policy" content="[^"]*">', lambda _: '<meta http-equiv="Content-Security-Policy" content="' + policy(hs) + '">', page, count=1)
    page = re.sub(r'<meta name="rudolf-script-hashes" content="[^"]*">\n?', '', page)
    i = page.index('<meta charset="utf-8">') + len('<meta charset="utf-8">')
    return page[:i] + '\n' + m + page[i:]
