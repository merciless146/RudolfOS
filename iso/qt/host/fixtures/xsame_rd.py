# 1.6.5 (docs/plan-1.6.5.md Part 18, item 7): a stand-in for what replacing a file asks of rudolfd, for xsame165_t.js (Chromium), xsame165_ci.py
# (Lite) and iso/qt/native/xsame165_t.js (Native), in same_rd.py (DIR/xsame): the account's home is real files in DIR/dh/ACCOUNT, and
#   POST home/copy, home/rename (409 where the name is taken, unless replace=1; 404; a file's time kept; replace=1 noted), GET home/hash (SHA-256)
#   and home/stat answer as rudolfd-home.inc does (checked against the real one: iso/qt/host/homeapi_t.sh, 43 to 45);
#   the drives in /media: xsdrv_rd.py's.
# Faults, for each step stopped halfway: POST test/xsame {"faults": [{"w": "home/rename", "has": "part of the query", "skip": N, "times": M,
#   "do": "full" (507) | "err" (500) | "gone" (no answer, not done) | "lost" (done, but no answer) | "bad" (done, a byte changed) | "slow", "s": SECONDS}]}.
# POST test/xsame {"reset"}: the files; {"put": {PATH: TEXT}}, {"rm": [PATH]}: what a Linux app does; GET: {"files": {PATH: TEXT or "sha:.. n"}, "log", "stick"}.
import base64, hashlib, json, os, shutil, threading, time
from urllib.parse import parse_qs, unquote
from xsdrv_rd import Drives
ACCT = 'uAnnA1b2'; BIG = 2 * 1024 * 1024
FIRST = ('Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', 'Games', 'Drive C', 'Programs')
class XSame:
    def __init__(s, D): s.D = D; s.L = threading.RLock(); s.root = os.path.join(D, 'dh', ACCT); s.dr = Drives(D); s.dr.reset(); s.set0()
    def set0(s): s.faults = []; s.log = []
    def w(s, p, b, t=None):
        f = os.path.join(s.root, p); os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'wb').write(b if isinstance(b, bytes) else b.encode())
        if t: os.utime(f, (t, t))
    def files(s):
        shutil.rmtree(s.root, ignore_errors=True)
        for d in ('Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', 'Programs'): os.makedirs(os.path.join(s.root, d))
        O, N = 1750000000, 1760000000
        s.w('Documents/a.txt', 'old a', O); s.w('Downloads/a.txt', 'new a', N)
        s.w('Documents/b.txt', 'old b', N); s.w('Downloads/b.txt', 'new b', O)   # (what comes is the older one)
        s.w('Documents/big.bin', b'O' * BIG, O); s.w('Downloads/big.bin', b'N' * (BIG + 5), N)
        s.w('Documents/same.txt', 'the same', O); s.w('Downloads/same.txt', 'the same', N)
        s.w('Downloads/only.txt', 'only here', N)
        s.w('Documents/Trip/one.txt', 'old one', O); s.w('Documents/Trip/keep.txt', 'kept', O); s.w('Documents/Trip/deep/x.txt', 'old x', O)
        s.w('Downloads/Trip/one.txt', 'new one', N); s.w('Downloads/Trip/two.txt', 'new two', N); s.w('Downloads/Trip/deep/x.txt', 'new x', N); s.w('Downloads/Trip/more/y.txt', 'y', N)
        s.w('Documents/mix', 'a file', O); s.w('Downloads/mix/in.txt', 'in a folder', N)
        s.w('Documents/README', 'upper', O); s.w('Downloads/readme', 'lower', N)
        s.w('Projects/a.txt', 'in a folder not read yet', O)
    def tree(s):
        o = {}
        for d, ds, fs in os.walk(s.root):
            for n in fs:
                f = os.path.join(d, n); b = open(f, 'rb').read(); o[os.path.relpath(f, s.root)] = b.decode('utf-8', 'replace') if len(b) < 2000 else '%s*%d' % (chr(b[0]), len(b))
            if not fs and not ds: o[os.path.relpath(d, s.root) + '/'] = 1
        return o
    def at(s, a, k):
        rel = (a.get(k) or [''])[0]; f = os.path.normpath(os.path.join(s.root, rel)); return f if rel and f.startswith(s.root + os.sep) else None
    def fault(s, w, q):
        q = unquote(q)
        for f in s.faults:
            if f['w'] == w and f.get('has', '') in q:
                if f.get('skip', 0) > 0: f['skip'] -= 1; continue
                if f.get('times', 1) <= 0: continue
                f['times'] = f.get('times', 1) - 1; return f
        return None
    def handle(s, m, w, q, b, head={}):
        """(code, answer), 'gone' (no answer at all), or None when it is not one of these"""
        a = parse_qs(q)
        if w == 'test/xsame':
            with s.L:
                if m == 'POST':
                    o = json.loads(b or b'{}')
                    if o.get('reset'): s.set0(); s.files()
                    s.dr.test(o)
                    if 'faults' in o: s.faults = o['faults']
                    if o.get('zero'): s.log = []
                    for p, t in (o.get('put') or {}).items(): s.w(p, t)
                    for p in o.get('rm') or []: os.unlink(os.path.join(s.root, p))
                return 200, {'ok': True, 'files': s.tree(), 'log': s.log, 'stick': {k: v for k, v in s.dr.files().items() if k.count('/') == 3 and k.startswith('/media/stick/') and k[-1] != '/'}, 'drives': s.dr.files(), 'dtrash': s.dr.trash()}
        if s.dr.mine(w, q):
            with s.L: f = s.fault(w + ('?' if w == 'fs/trash' and m != 'POST' else ''), q); s.log.append(m + ' ' + w + ' ' + unquote(q))
            if f and f['do'] == 'slow': time.sleep(f['s']); f = None
            if f and f['do'] == 'gone': return 'gone'
            if f and f['do'] in ('full', 'err'): return (507, {'ok': False, 'error': 'the drive is full'}) if f['do'] == 'full' else (500, {'ok': False, 'error': 'Input/output error'})
            r = s.dr.handle(m, w, q, b, head, f); return 'gone' if f and f['do'] == 'lost' else r
        if w == 'home/link': return 200, {'ok': True, 'url': '/api/test/xfile?' + q}   # (a large file's /dlf/ link)
        if w == 'test/xfile': f = s.at(a, 'path'); return (200, open(f, 'rb').read()) if f and os.path.isfile(f) else (404, b'')
        if not w.startswith('home/'): return None
        if w == 'home/tree' and (a.get('part') or [''])[0] == 'first':   # (rudolfd's part=first: the desktop's own folders whole and the files at the top; any other folder is read when it is opened)
            items = []
            for d, ds, fs in os.walk(s.root):
                ds[:] = [n for n in ds if n[0] != '.' and (d != s.root or n in FIRST)]
                for n in ds + [n for n in fs if n[0] != '.']:
                    f = os.path.join(d, n); t = os.stat(f).st_mtime_ns; k = os.path.isdir(f); z = 0 if k else os.path.getsize(f)
                    items.append({'p': os.path.relpath(f, s.root), 'd': int(k), 's': z, 'm': t // 10**6, 'v': '%d.%09d-%d' % (t // 10**9, t % 10**9, z)})
            return 200, {'ok': True, 'items': items, 'more': False}
        if w not in ('home/copy', 'home/rename', 'home/hash', 'home/stat', 'home/write', 'home/delete'): return None
        with s.L: f = s.fault(w, q); s.log.append(w + ' ' + unquote(q))
        if f and f['do'] == 'slow': time.sleep(f['s']); f = None
        if f and f['do'] == 'gone': return 'gone'
        if f and f['do'] in ('full', 'err'): return (507, {'ok': False, 'error': 'the disk is full'}) if f['do'] == 'full' else (500, {'ok': False, 'error': 'Input/output error'})
        r = s.do(w, a, f)
        return 'gone' if f and f['do'] == 'lost' else r
    def do(s, w, a, f):
        if w in ('home/write', 'home/delete'): return None   # (same_rd.py's own)
        if w in ('home/hash', 'home/stat'):
            p = s.at(a, 'path')
            if not p or not os.path.exists(p) or w == 'home/hash' and not os.path.isfile(p): return 404, {'ok': False, 'error': 'not found'}
            if w == 'home/stat': return 200, {'ok': True, 'item': {'p': a['path'][0], 'd': int(os.path.isdir(p)), 's': os.path.getsize(p)}}
            return 200, {'ok': True, 'sha256': hashlib.sha256(open(p, 'rb').read()).hexdigest(), 'size': os.path.getsize(p)}
        F, T = s.at(a, 'from'), s.at(a, 'to')
        with s.L:
            if not F or not T: return 400, {'ok': False, 'error': 'bad path'}
            if not os.path.exists(F): return 404, {'ok': False, 'error': 'not found'}
            if os.path.exists(T):
                if (a.get('replace') or [''])[0] != '1': return 409, {'ok': False, 'error': 'something with that name is already there'}
                if os.path.isdir(T): shutil.rmtree(T)
                else: os.unlink(T)
            os.makedirs(os.path.dirname(T), exist_ok=True)
            if w == 'home/rename': os.rename(F, T)
            elif os.path.isdir(F): shutil.copytree(F, T)
            else: shutil.copy2(F, T)
            if f and f['do'] == 'bad':
                with open(T, 'r+b') as h: h.write(b'?')
        return 200, {'ok': True, 'message': 'renamed' if w == 'home/rename' else 'copied'}
