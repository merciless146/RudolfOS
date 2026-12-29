# 1.6.5 (docs/plan-1.6.5.md Part 18, item 9): a stand-in for the Linux terminal of rudolfd, for termat165_t.js (Chromium), termat165_ci.py (Lite) and
# iso/qt/native/termat165_t.js (Native), in same_rd.py (DIR/term). The real one: iso/qt/host/termat165_t.sh.
#   debian/status: Debian set up, or not; term/open: a terminal that shows one line, its body (the folder) kept, as it came; term/read, write, resize, close.
# POST test/term {"installed": true|false, "zero" (forget what came), "refuse" (term/open's error, once)}; both ways: {"opened": [the bodies, null: none], "closed": N}.
import base64, json, threading, time
from urllib.parse import parse_qs, unquote
class Term:
    def __init__(s): s.L = threading.Lock(); s.on = False; s.opened = []; s.closed = 0; s.refuse = None; s.t = {}
    def handle(s, m, w, q, b):
        if w == 'test/term':
            o = json.loads(b or b'{}') if m == 'POST' else {}
            with s.L:
                if 'installed' in o: s.on = o['installed']
                if o.get('zero'): s.opened = []; s.closed = 0
                if 'refuse' in o: s.refuse = o['refuse']
                return 200, {'ok': True, 'opened': s.opened, 'closed': s.closed}
        if w == 'debian/status': return 200, dict({'ok': True, 'installed': s.on, 'persist': 1}, **({'version': '13', 'running': True} if s.on else {}))
        if w == 'debian/apps': return 200, {'ok': True, 'apps': []}
        if w == 'fs/list' and any(('path=' + x) in unquote(q) + '&' for x in ('/persist&', '/home/acct1001/.wine/drive_c&')):   # (This disk, and Wine's C: drive: a folder in each)
            return 200, {'ok': True, 'items': [{'name': 'Games', 'dir': True, 'size': 0, 'mtime': 0}], 'free': 1 << 37, 'total': 1 << 38}
        if not w.startswith('term/'): return None
        a = {k: v[0] for k, v in parse_qs(q).items()}
        if w == 'term/open':
            with s.L:
                if s.refuse: e = s.refuse; s.refuse = None; return 409, {'ok': False, 'error': e}
                d = (b or b'').decode('utf-8', 'surrogateescape') or None; s.opened.append(d); i = 't%d' % (len(s.t) + 1)
                s.t[i] = ('\x1b]0;rudolf@rudolf: %s\x07rudolf@rudolf:%s$ ' % (('here' if d else '~',) * 2)).encode(); return 200, {'ok': True, 'id': i}
        i = a.get('id')
        if w == 'term/close': s.closed += 1; s.t.pop(i, None); return 200, {'ok': True}
        if w == 'term/read':
            t = s.t.get(i); n = int(a.get('off') or 0)
            if t is None: return 200, {'ok': True, 'gone': True}
            for _ in range(40):
                if len(t) > n: break
                time.sleep(0.1)
            return 200, {'ok': True, 'off': len(t), 'busy': False, 'data': base64.b64encode(t[n:]).decode()}
        return 200, {'ok': True}
