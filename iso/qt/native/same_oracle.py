# 1.6.0 (plan Part 12, "The rule"; "Before stable" item 9): same_oracle_t.sh's pictures compared. For each case both engines
# drew (OUT/std-CASE.png and OUT/nat-CASE.png, with the parts' places in OUT/ENGINE-CASE.json), each part is cut out of both
# and compared with pxdiff.py: it fails when its size differs by more than a pixel, or over LIMIT % of its pixels differ by
# more than TOL in a colour. The steps' outcomes (OUT/ENGINE-did.txt) must be the same line for line.
#   python3 same_oracle.py OUT [CASE,...]   (SAME_LIMIT, SAME_TOL as same_t.sh)
import json, os, subprocess, sys
OUT = sys.argv[1]; ONLY = set(filter(None, (sys.argv[2] if len(sys.argv) > 2 else '').split(',')))
LIMIT = float(os.environ.get('SAME_LIMIT', 2)); TOL = int(os.environ.get('SAME_TOL', 32))
HERE = os.path.dirname(os.path.abspath(__file__))
CASES = [
    ('home', ['title', 'tabs', 'toolbar', 'address', 'bookmarks', 'page', 'status', 'win'], 'the title bar, the tabs, the toolbar, the address box, the bookmarks bar, the Home page'),
    ('site', ['tabs', 'toolbar', 'page', 'win'], 'a local test site in a real tab'),
    ('linkmenu', ['ctx'], "Oracle's menu on a link (the site's 'The second page')"),
    ('menu', ['menu'], "Oracle's menu (☰)"),
    ('download', ['page', 'win'], 'a download, in about:downloads'),
    ('dark', ['title', 'tabs', 'toolbar', 'bookmarks', 'page', 'status', 'win'], 'dark mode'),
    ('light', ['title', 'tabs', 'toolbar', 'bookmarks', 'page', 'status', 'win'], 'light mode'),
    ('accent', ['title', 'tabs', 'toolbar', 'win'], 'another accent colour (green)'),
]
n = f = 0
def ok(name, good, why=''):
    global n, f
    n += 1; f += 0 if good else 1
    print(('PASS ' if good else 'FAIL ') + name + ('' if good else ' - ' + why[:900]))
for c, parts, what in CASES:
    if ONLY and c not in ONLY: continue
    a, b = os.path.join(OUT, 'std-%s' % c), os.path.join(OUT, 'nat-%s' % c)
    if not (os.path.exists(a + '.png') and os.path.exists(b + '.png')):
        ok('%s: %s' % (c, what), False, 'not drawn by both engines'); continue
    ja, jb = json.load(open(a + '.json')), json.load(open(b + '.json')); res = []
    for p in parts:
        ra, rb = ja.get(p), jb.get(p)
        if not ra or not rb: res.append((p, False, 'Standard %s, Native %s' % (ra, rb))); continue
        if abs(ra[2] - rb[2]) > 1 or abs(ra[3] - rb[3]) > 1: res.append((p, False, 'size: Standard %dx%d, Native %dx%d' % (ra[2], ra[3], rb[2], rb[3]))); continue
        o = subprocess.run([sys.executable, os.path.join(HERE, 'pxdiff.py'), a + '.png', b + '.png', ','.join(map(str, ra)), ','.join(map(str, rb)), str(TOL), os.path.join(OUT, 'cmp-%s-%s' % (c, p))], capture_output=True, text=True)
        try: d = json.loads(o.stdout)
        except ValueError: res.append((p, False, o.stderr[-300:])); continue
        res.append((p, d['pct'] <= LIMIT, '%s %% differ (cmp-%s-%s.*.png)' % (d['pct'], c, p)))
    ok('%s: %s (%s)' % (c, what, ', '.join(p for p, _, _ in res)), all(g for _, g, _ in res), '; '.join('%s: %s' % (p, w) for p, g, w in res if not g))
# 1.6.4 (plan Part 21, item 7) where the window is, a line of its own: Native's frame on the desktop, its whole title bar on the
# screen, and Standard's window, put at Native's frame's place, where Native's is (the page never puts a window above the
# desktop's top: a frame above it read only as "title 35 % differ" from 2026-12-06 to 12-19)
for c, _, _ in CASES:
    if ONLY and c not in ONLY: continue
    a, b = os.path.join(OUT, 'std-%s.json' % c), os.path.join(OUT, 'nat-%s.json' % c)
    if not (os.path.exists(a) and os.path.exists(b)): continue
    wa, wb = json.load(open(a)).get('win'), json.load(open(b)).get('win')
    if not wa or not wb: continue
    ok('%s: the window on the desktop, at the same place on both' % c, wb[0] >= 0 and wb[1] >= 0 and abs(wa[0] - wb[0]) <= 1 and abs(wa[1] - wb[1]) <= 1,
       'Standard at %d,%d, Native\'s frame at %d,%d' % (wa[0], wa[1], wb[0], wb[1]))
# 1.6.4 (plan Part 21, item 7, step 3) the tab strip's right end, a line of its own and measured: none of Chromium's own window
# buttons there (Chromium 159 draws its ─ □ ✕ over an unframed window's top right: 2.1 % of this end differed, which
# the tabs' 2 % over the whole strip let pass from 2026-12-06 to 12-21). Native's end against Standard's, at most ENDMAX % differing.
ENDMAX = 0.25
for c, parts, _ in CASES:
    if (ONLY and c not in ONLY) or 'tabs' not in parts: continue
    a, b = os.path.join(OUT, 'std-%s' % c), os.path.join(OUT, 'nat-%s' % c)
    if not (os.path.exists(a + '.json') and os.path.exists(b + '.json')): continue
    ta, tb = json.load(open(a + '.json')).get('tabs'), json.load(open(b + '.json')).get('tabs')
    if not ta or not tb: continue
    ea, eb = [ta[0] + ta[2] - 140, ta[1], 140, ta[3]], [tb[0] + tb[2] - 140, tb[1], 140, tb[3]]
    o = subprocess.run([sys.executable, os.path.join(HERE, 'pxdiff.py'), a + '.png', b + '.png', ','.join(map(str, ea)), ','.join(map(str, eb)), str(TOL), os.path.join(OUT, 'cmp-%s-tabsend' % c)], capture_output=True, text=True)
    try: d = json.loads(o.stdout)
    except ValueError: ok('%s: no second set of window buttons in the tab strip' % c, False, o.stderr[-300:]); continue
    ok('%s: no second set of window buttons in the tab strip' % c, d['pct'] <= ENDMAX, '%s %% of its right end differ (cmp-%s-tabsend.*.png)' % (d['pct'], c))
# the title bar's words, case by case (Native's frame says what Standard's window says)
ta, tb = os.path.join(OUT, 'std-titles.txt'), os.path.join(OUT, 'nat-titles.txt')
if os.path.exists(ta) and os.path.exists(tb):
    A = dict(l.split(' ', 1) for l in open(ta).read().splitlines() if ' ' in l); B = dict(l.split(' ', 1) for l in open(tb).read().splitlines() if ' ' in l)
    xn = open(os.path.join(OUT, 'nat-xnames.txt')).read() if os.path.exists(os.path.join(OUT, 'nat-xnames.txt')) else ''
    for c, _, _ in CASES:
        if (ONLY and c not in ONLY) or c not in A: continue
        ok('%s: the title "%s"' % (c, A[c]), A.get(c) == B.get(c), 'Native: "%s" %s' % (B.get(c), ' '.join(l for l in xn.splitlines() if l.startswith(c + ' '))))
da, db = os.path.join(OUT, 'std-did.txt'), os.path.join(OUT, 'nat-did.txt')
if (not ONLY or 'works' in ONLY) and os.path.exists(da) and os.path.exists(db):
    la, lb = open(da).read().splitlines(), open(db).read().splitlines()
    for i in range(max(len(la), len(lb))):
        x, y = la[i] if i < len(la) else '(nothing)', lb[i] if i < len(lb) else '(nothing)'
        ok('works: ' + x, x == y, 'Native: ' + y)
print('%d/%d passed' % (n - f, n)); sys.exit(1 if f else 0)
