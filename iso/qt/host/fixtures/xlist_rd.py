# 1.6.5 (docs/plan-1.6.5.md Part 18, item 4): a stand-in for what File Explorer's status line and columns ask of rudolfd, for
# xlist165_t.js (Chromium), xlist165_ci.py (Lite) and iso/qt/native/xlist165_t.js (Native), in same_rd.py (DIR/xlist):
#   GET dl/space (rudolfd.c api_dl "space": {"ok","free","total","live"}), its figures the test's, its answer late or a failure when the test
#   says so, how often it was asked kept; GET fs/list?path= of the drives the test gives, with "free" and "total" as rudolfd.c's fs_do "list" says
#   them (a file system that does not know: without); the real rudolfd against df: iso/qt/host/fsuser164_t.sh and fsxfer161_t.sh.
# POST test/xlist: {"space": {"free","total"} or null (it fails), "late": seconds, "drives": {PATH: {"items": [...], "free", "total"}}, "reset"};
# GET test/xlist: what there is, with "asked": how often dl/space was. The account's home is DIR/dh/ACCOUNT, made here on "reset".
import json, os, shutil, threading, time
from urllib.parse import parse_qs
WORDS = {'rudolfd.c': ['",\\"free\\":%lld,\\"total\\":%lld"', '!strcmp(what, "space")']}
GB = 1 << 30
LONG = 'A letter to the housing association about the leaking roof, the second one, with every photograph listed at its end.txt'
class XList:
    def __init__(s, D): s.D = D; s.L = threading.Lock(); s.set0()
    def set0(s): s.S = {'space': {'free': 174 * GB, 'total': 238 * GB}, 'late': 0, 'drives': {}}; s.asked = 0
    def files(s):
        h = os.path.join(s.D, 'dh', 'uAnnA1b2'); shutil.rmtree(h, ignore_errors=True)
        for d in ('Desktop', 'Documents/Taxes', 'Downloads', 'Music', 'Pictures', 'Videos', 'Programs', 'Projects'): os.makedirs(os.path.join(h, d))
        for f, b in (('Documents/budget 2026.csv', b'a,b\n'), ('Documents/Notes.txt', b'hello\n'), ('Documents/' + LONG[:56] + '.txt', b'x' * 3000), ('Documents/README', b'x'), ('notes at the top.txt', b'top\n')): open(os.path.join(h, f), 'wb').write(b)
    def handle(s, m, w, q, b):
        """(code, answer), or None when it is not one of these"""
        if w == 'test/xlist':
            with s.L:
                if m == 'POST':
                    o = json.loads(b or b'{}')
                    if o.get('reset'): s.set0(); s.files()
                    for k in ('space', 'late', 'drives'):
                        if k in o: s.S[k] = o[k]
                    if o.get('zero'): s.asked = 0
                return 200, dict(s.S, ok=True, asked=s.asked)
        if w == 'dl/space':
            with s.L: s.asked += 1; late, sp = s.S['late'], s.S['space']
            if late: time.sleep(late)
            return (200, {'ok': True, 'free': sp['free'], 'total': sp['total'], 'live': False}) if sp else (500, {'ok': False, 'error': 'no'})
        if w == 'fs/list':
            p = (parse_qs(q).get('path') or [''])[0]; d = s.S['drives'].get(p)
            if d: return 200, dict({'ok': True, 'items': d.get('items', [])}, **{k: d[k] for k in ('free', 'total') if k in d})
        return None
