# 1.6.4 (docs/plan-1.6.4.md Part 20, item 9): a stand-in for what File Explorer's one sidebar asks of rudolfd, for the page's tests
# (side164_t.js in Chromium, on Lite and on Native): every place at once, each answered as rudolfd answers it:
#   phones, phones/open, phones/close and an open phone's fs/ requests: phone_rd.py's (rudolfd-phone.inc);
#   cloud and cloud/... and an open cloud's fs/ requests: cloud_rd.py's (rudolfd-cloud.inc);
#   GET disks (rudolfd.c's api_disks: disks, each with its partitions), GET discs (rudolfd-discs.inc: drives), GET shares/open
#   (rudolfd-shares.inc: the account's open shares, uid and shares [{id, server, share, user, ver, encrypted, guest, ip, path}]);
#   GET fs/search?path=&q= in any of those places (rudolfd.c's: items [{p, dir, size, mtime}], seen, truncated; the names that
#   contain q, any case; a place not open: 403 "not a place this account can reach"), and fs/list there (an empty folder).
# The test sets what there is (POST test/side, JSON laid over what it has): "disks", "discs", "shares" (as rudolfd answers them),
# "search" {place's folder: [{p, dir, size, mtime}]}, "phone" {...} and "cloud" {...} (handed to phone_rd's and cloud_rd's own
# test/), "reset": true. GET test/side gives it back with "calls": [method, request, query], the phones' and the clouds' included.
import json, threading, os
from urllib.parse import parse_qs
from phone_rd import Phones
from cloud_rd import Clouds
LOCK = threading.RLock()
NOPLACE = 'not a place this account can reach'
# (the words of rudolfd's answers this stand-in gives; side164_t.js checks each is still in rudolfd.c or the .inc it names)
WORDS = {'rudolfd.c': [NOPLACE, '"seen\\":', '"truncated\\":', '"items\\":', '"disks\\":'], 'rudolfd-shares.inc': ['"shares\\":', '"encrypted\\":', '"path\\":'],
         'rudolfd-discs.inc': ['{"ok":true,"drives":[{"dev","model","usb","media","kind","label","fs","path"']}
def q1(q, k):
    v = parse_qs(q, keep_blank_values=True).get(k); return v[0] if v else None
class Places:
    def __init__(s): s.PH = Phones(); s.CL = Clouds(); s.reset()
    def reset(s):
        s.S = {'disks': [], 'discs': [], 'shares': [], 'search': {}}; s.calls = []; s.PH.reset(); s.PH.calls = []; s.CL.reset(); s.CL.calls = []
    def roots(s):
        r = [pt['mount'] for d in s.S['disks'] for pt in d.get('partitions', []) if pt.get('mount')]
        r += [x['path'] for x in s.S['shares']] + [x['path'] for x in s.S['discs'] if x.get('path')]
        return r
    def top(s, path):
        for t in s.roots():
            if path == t or path.startswith(t + '/'): return t
        return s.PH.top_of(path) or s.CL.top_of(path)
    def test(s, m, b):
        if m != 'POST':
            with LOCK: return 200, dict(s.S, ok=True, calls=s.calls + s.PH.calls + s.CL.calls)
        o = json.loads(b or b'{}')
        with LOCK:
            if o.get('reset'): s.reset()
            for k in ('disks', 'discs', 'shares', 'search'):
                if k in o: s.S[k] = o[k]
            if 'phone' in o: s.PH.test('POST', json.dumps(o['phone']).encode())
            if 'cloud' in o: s.CL.test('POST', json.dumps(o['cloud']).encode())
        return 200, {'ok': True}
    def handle(s, m, w, q, b):
        """(code, answer), or None when it is not one of the sidebar's requests"""
        path = q1(q, 'path') or ''
        if w in ('phones', 'phones/open', 'phones/close') or w in ('fs/list', 'fs/tree', 'fs/trash', 'fs/delete') and s.PH.top_of(path): return s.PH.handle(m, w, q, b)
        if w == 'cloud' or w.startswith('cloud/') or w in ('fs/list', 'fs/tree', 'fs/trash', 'fs/delete') and s.CL.top_of(path): return s.CL.handle(m, w, q, b)
        with LOCK:
            if w == 'disks' and m == 'GET': s.calls.append([m, w, q]); return 200, {'ok': True, 'disks': s.S['disks']}
            if w == 'discs' and m == 'GET': s.calls.append([m, w, q]); return 200, {'ok': True, 'drives': s.S['discs']}
            if w == 'shares/open' and m == 'GET': s.calls.append([m, w, q]); return 200, {'ok': True, 'uid': 1001, 'shares': s.S['shares']}
            if w == 'fs/search':
                s.calls.append([m, w, q]); t = s.top(path); qq = (q1(q, 'q') or '').lower()
                if not qq: return 400, {'ok': False, 'error': 'what to look for?'}
                if not t: return 403, {'ok': False, 'error': NOPLACE}
                rel = path[len(t):].strip('/'); its = s.S['search'].get(t, [])
                its = [dict(x, p=x['p'][len(rel) + 1:] if rel else x['p']) for x in its if not rel or x['p'].startswith(rel + '/')]
                hit = [x for x in its if qq in x['p'].split('/')[-1].lower()]
                return 200, {'ok': True, 'items': hit, 'seen': min(len(its), 2000), 'truncated': False}
            if w == 'fs/list' and s.top(path): s.calls.append([m, w, q]); return 200, {'ok': True, 'items': []}
        return None
