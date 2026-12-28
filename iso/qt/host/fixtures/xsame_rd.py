# 1.6.5 (docs/plan-1.6.5.md Part 18, item 7): a stand-in for what replacing a file asks of rudolfd, for xsame165_t.js (Chromium), xsame165_ci.py
# (Lite) and iso/qt/native/xsame165_t.js (Native), in same_rd.py (DIR/xsame): the account's home is real files in DIR/dh/ACCOUNT, and
#   POST home/copy, home/rename (409 where the name is taken, unless replace=1; 404; a file's time kept; replace=1 noted), GET home/hash (SHA-256)
#   and home/stat answer as rudolfd-home.inc does (checked against the real one: iso/qt/host/homeapi_t.sh, 43 to 45);
#   and (item 7's second half, xswap165_t.js) fs/list, tree, read, hash, write, copy, move, mkdir, delete, trash, trash-list and trash-restore of
#   four places (and of the account's home by its path on the disk), real files too, as rudolfd.c's fs_do and rudolfd-trash.inc answer them: /media/stick (a drive with a Trash), /media/two (another),
#   /media/fat (one that sees no difference between A and a) and a network share (no Trash). fs/write goes over a file, as rudolfd's does.
#   XSAME_REAL=PROGRAM: those are not answered here but by rudolfd's own code (fixtures/fsreal.c, xswap165_t.sh), on real file systems mounted there.
# Faults, for each step stopped halfway: POST test/xsame {"faults": [{"w": "home/rename", "has": "part of the query", "skip": N, "times": M,
#   "do": "full" (507) | "err" (500) | "gone" (no answer, not done) | "lost" (done, but no answer) | "bad" (done, a byte changed) | "slow", "s": SECONDS |
#   "final" (fs/trash: no Trash after all)}]}; "fs/trash?" is its GET, which only looks.
# POST test/xsame {"reset"}: the files; {"put": {PATH: TEXT}}, {"rm": [PATH]}: what a Linux app does; GET: {"files": {PATH: TEXT or "sha:.. n"}, "log", "stick"}.
import base64, hashlib, json, os, shutil, subprocess, threading, time
from urllib.parse import parse_qs, unquote
ACCT = 'uAnnA1b2'; BIG = 2 * 1024 * 1024; HUGE = 9 * 1024 * 1024
SHARE = '/run/rudolf/shares/1001/0123456789abcdef'; PLACES = ('/media/stick', '/media/two', '/media/fat', SHARE); HOMEP = '/persist/accounts/' + ACCT; REAL = os.environ.get('XSAME_REAL')
FIRST = ('Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', 'Games', 'Drive C', 'Programs')
class XSame:
    def __init__(s, D): s.D = D; s.L = threading.RLock(); s.root = os.path.join(D, 'dh', ACCT); s.tl = threading.local(); s.set0()   # (tl.range: the request's Range, set by same_rd.py)
    def set0(s): s.faults = []; s.log = []; s.drip = False   # (drip: a file's bytes a MB at a time, as from a slow drive: WebKit takes 17 MB in one piece else; xpause165_steps.js)
    def w(s, p, b, t=None):
        f = os.path.join(s.root, p); os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'wb').write(b if isinstance(b, bytes) else b.encode())
        if t: os.utime(f, (t, t))
    # ---- the drives
    def dk(s, p): return s.root + p[len(HOMEP):] if p.startswith(HOMEP) else p if REAL else s.D + '/drv' + p   # (a drive's path -> the file it is here)
    def drives(s):
        O, N = 1750000000, 1760000000; put = lambda p, b, t: s.dput(p, b, t)
        for r in PLACES:
            d = s.dk(r); os.makedirs(d, exist_ok=True)
            for n in os.listdir(d): f = os.path.join(d, n); shutil.rmtree(f) if os.path.isdir(f) and not os.path.islink(f) else os.unlink(f)
        put('/media/stick/a.txt', "the stick's own", O)
        for r in PLACES:
            for n, b, t in (('a.txt', 'old a', O), ('b.txt', 'old b', N), ('same.txt', 'the same', O), ('Trip/one.txt', 'old one', O), ('Trip/keep.txt', 'kept', O), ('Trip/deep/x.txt', 'old x', O), ('mix', 'a file', O), ('README.TXT', 'upper', O)): put(r + '/In/' + n, b, t)
            put(r + '/In/big.dat', b'O' * BIG, O); put(r + '/Out/big.dat', b'N' * (BIG + 5), N)
            if r in PLACES[:2]: put(r + '/In/huge.bin', b'O' * HUGE, O); put(r + '/Out/huge.bin', b'N' * (HUGE + 5), N)
            for n, b, t in (('a.txt', 'new a', N), ('b.txt', 'new b', O), ('same.txt', 'the same', N), ('only.txt', 'only here', N), ('Trip/one.txt', 'new one', N), ('Trip/two.txt', 'new two', N), ('Trip/deep/x.txt', 'new x', N), ('Trip/more/y.txt', 'y', N), ('mix/in.txt', 'in a folder', N), ('readme.txt', 'lower', N)): put(r + '/Out/' + n, b, t)
        os.symlink('In', s.dk('/media/stick/Way')); s.own('/media/stick/Way')
    def own(s, p):
        if REAL:
            f = s.dk(p)
            while f not in PLACES: os.chown(f, 1001, 1001, follow_symlinks=False); f = os.path.dirname(f)
    def dput(s, p, b, t=None):
        f = s.dk(p); os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'wb').write(b if isinstance(b, bytes) else b.encode())
        if t: os.utime(f, (t, t))
        s.own(p)
    def dtree(s):
        o = {}
        for r in PLACES:
            for d, ds, fs in os.walk(s.dk(r)):
                at = r + d[len(s.dk(r)):]; T = '/.Trash-' in at + '/'
                for n in fs:
                    if T and n.endswith('.trashinfo'): continue
                    f = os.path.join(d, n); b = open(f, 'rb').read() if os.path.exists(f) else b''; o[at + '/' + n] = b.decode('utf-8', 'replace') if len(b) < 2000 else '%s*%d' % (chr(b[0]), len(b))
                if not fs and not ds and not T: o[at + '/'] = 1
        return o
    def dfind(s, p):   # (as the drive finds it: on /media/fat a name in any case)
        f = s.dk('/media/fat')
        if not p.startswith('/media/fat/'): return s.dk(p)
        for n in p[len('/media/fat/'):].split('/'):
            m = [x for x in (os.listdir(f) if os.path.isdir(f) else []) if x.lower() == n.lower()]; f = os.path.join(f, m[0] if m else n)
        return f
    def fs(s, h, m, w, q, b, f):
        """one fs request on a drive: rudolfd's own code (REAL), or the stand-in"""
        a = {k: v[0] for k, v in parse_qs(q, keep_blank_values=True).items()}
        if f and f['do'] in ('full', 'err'): return 507 if f['do'] == 'full' else 500, {'ok': False, 'error': 'the drive is full' if f['do'] == 'full' else 'Input/output error'}
        if f and f['do'] == 'final': return 409, {'ok': False, 'final': True, 'error': 'this drive is full, so nothing more can be kept in its Trash: what is deleted is gone for good'}
        if REAL:
            r = subprocess.run([REAL, m, w + ('?' + q if q else '')], input=b or b'', stdout=subprocess.PIPE, env=dict(os.environ, **({'FSREAL_RANGE': s.tl.range} if getattr(s.tl, 'range', '') else {}))).stdout; hd, _, body = r.partition(b'\r\n\r\n')
            code = int(hd.split(b' ', 2)[1]); typ = [x.split(b':', 1)[1].strip().decode() for x in hd.split(b'\r\n') if x.lower().startswith(b'content-type')]
            if (typ or [''])[0].startswith('application/json') and w != 'fs/read': out = (code, json.loads(body))
            else: out = ('raw', code, typ[0] if typ else 'application/octet-stream', body, {k.lower(): v.strip() for k, _, v in (x.partition(':') for x in hd.decode().split('\r\n')) if k.lower() == 'content-range'})
        else: out = s.fs1(m, w, a, b)
        if f and f['do'] == 'bad' and out[0] == 200:
            with open(s.dfind(a.get('to') or a['path']), 'r+b') as x: x.write(b'?')
        return out
    def fs1(s, m, w, a, b):
        E = lambda c, t, **k: (c, dict({'ok': False, 'error': t}, **k)); K = lambda **k: (200, dict({'ok': True}, **k)); L = os.path.lexists
        top = lambda p: next((r for r in PLACES + (HOMEP,) if p == r or p.startswith(r + '/')), None)
        if w == 'fs/trash-list':
            its = []
            for r in PLACES:
                i = s.dk(r) + '/.Trash-1001/info'
                for n in sorted(os.listdir(i)) if os.path.isdir(i) else []:
                    j = json.load(open(os.path.join(i, n))); g = s.dk(r) + '/.Trash-1001/files/' + n[:-10]; its.append({'trash': r, 'name': n[:-10], 'path': j['path'], 'dir': os.path.isdir(g), 'size': os.path.getsize(g), 'partial': False, 'deleted': j['t']})
            return K(trashes=[{'top': r, 'kind': 'drive', 'items': sum(x['trash'] == r for x in its), 'other': 0} for r in PLACES if any(x['trash'] == r for x in its)], items=its, truncated=False)
        if w == 'fs/trash-restore':
            g, i = [s.dk(a['trash']) + '/.Trash-1001/' + x for x in ('files/' + a['name'], 'info/' + a['name'] + '.trashinfo')]
            if not L(g): return E(404, 'it is no longer in the Trash')
            to = a.get('to') or json.load(open(i))['path']
            if L(s.dfind(to)): return E(409, 'something with that name is already there')
            os.rename(g, s.dfind(to)); os.unlink(i); return K(message='restored', path=to)
        if w in ('fs/copy', 'fs/move'):
            F, T = a['from'], a['to']; f, t = s.dfind(F), s.dfind(T)
            if '/.' in F or '/.' in T or '.rudolf-tmp' in F + T: return E(403, 'not a place this account can reach')
            if not L(f) or os.path.islink(f): return E(404, 'not found')
            if L(t): return E(409, 'something with that name is already there')
            if w == 'fs/move':
                if top(F) != top(T): return E(409, 'another drive: copy it, then delete it')
                os.rename(f, t); return K(message='moved')
            shutil.copy2(f, t); return K(message='copied', size=os.path.getsize(t))
        p = a['path']; f = s.dfind(p)
        if w == 'fs/list':
            if not os.path.isdir(f): return E(404, 'no such folder')
            return K(items=[{'name': n, 'dir': os.path.isdir(f + '/' + n), 'size': os.path.getsize(f + '/' + n), 'mtime': int(os.path.getmtime(f + '/' + n)) * 1000} for n in sorted(os.listdir(f)) if n[0] != '.'], free=10**10, total=2 * 10**10)
        if w == 'fs/tree':
            o = []
            for d, ds, fs in os.walk(f):
                for n in ds + fs: g = os.path.join(d, n); o.append({'p': g[len(f) + 1:], 'dir': os.path.isdir(g), 'size': os.path.getsize(g), 'mtime': int(os.path.getmtime(g) * 1000)})
            return K(items=o)
        if w == 'fs/mkdir': os.path.isdir(f) or os.mkdir(f); return K(message='created')
        if w == 'fs/write':
            n = int(a.get('part') or 0); t = f + '.rudolf-tmp'
            if 'part' in a and (os.path.getsize(t) if n else 0) != n: return E(409, 'a piece is missing: start again')
            open(t, 'ab' if n else 'wb').write(b or b'')
            if 'part' in a and a.get('final') != '1': return K(message='piece', size=n + len(b or b''))
            os.replace(t, f)
            if int(a.get('mtime') or 0): os.utime(f, (int(a['mtime']) / 1000,) * 2)
            return K(message='saved', size=os.path.getsize(f), mtime=int(os.path.getmtime(f) * 1000))
        if not L(f): return E(404, 'not found')
        if w == 'fs/read': return 'raw', 200, 'application/octet-stream', open(f, 'rb').read()
        if w == 'fs/hash': return E(404, 'not found') if os.path.islink(f) or os.path.isdir(f) else K(sha256=hashlib.sha256(open(f, 'rb').read()).hexdigest())
        if w == 'fs/delete':
            if os.path.isdir(f) and not os.path.islink(f):
                if os.listdir(f): return E(500, 'Directory not empty')
                os.rmdir(f)
            else: os.unlink(f)
            return K(message='deleted')
        if w == 'fs/trash':
            no = 'a network share has no Trash: what is deleted is gone for good' if p.startswith(SHARE) else None; r = top(p)
            if m != 'POST': return K(trash=False, final=True, why=no) if no else K(trash=True, top=r)
            if no: return E(409, no, final=True)
            B = s.dk(r) + '/.Trash-1001'; os.makedirs(B + '/files', exist_ok=True); os.makedirs(B + '/info', exist_ok=True); n = base = p.split('/')[-1]; k = 1
            while L(B + '/info/' + n + '.trashinfo'): k += 1; n = '%s.%d' % (base, k)
            json.dump({'path': p, 't': int(time.time()) * 1000}, open(B + '/info/' + n + '.trashinfo', 'w')); os.rename(f, B + '/files/' + n); return K(message='moved to the Trash', trash=r, name=n, path=p)
        return E(404, 'unknown file operation')
    def files(s):
        shutil.rmtree(s.root, ignore_errors=True)
        for d in ('Desktop', 'Documents', 'Downloads', 'Music', 'Pictures', 'Videos', 'Programs'): os.makedirs(os.path.join(s.root, d))
        O, N = 1750000000, 1760000000
        s.w('Documents/a.txt', 'old a', O); s.w('Downloads/a.txt', 'new a', N)
        s.w('Documents/b.txt', 'old b', N); s.w('Downloads/b.txt', 'new b', O)   # (what comes is the older one)
        s.w('Documents/big.bin', b'O' * BIG, O); s.w('Downloads/big.bin', b'N' * (BIG + 5), N)
        s.w('Documents/big.dat', b'O' * BIG, O); s.w('Downloads/big.dat', b'N' * (BIG + 5), N)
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
    def handle(s, m, w, q, b):
        """(code, answer), 'gone' (no answer at all), or None when it is not one of these"""
        a = parse_qs(q)
        if w == 'test/xsame':
            with s.L:
                if m == 'POST':
                    o = json.loads(b or b'{}')
                    if o.get('reset'): s.set0(); s.files(); s.drives()
                    if 'faults' in o: s.faults = o['faults']
                    if o.get('zero'): s.log = []
                    if 'drip' in o: s.drip = bool(o['drip'])
                    for p, t in (o.get('put') or {}).items(): s.w(p, t)
                    for p in o.get('rm') or []: os.unlink(os.path.join(s.root, p))
                    for p, t in (o.get('dput') or {}).items(): s.dput(p, t)
                    for p in o.get('drm') or []: g = s.dk(p); shutil.rmtree(g) if os.path.isdir(g) else os.unlink(g)
                return 200, {'ok': True, 'files': s.tree(), 'log': s.log, 'drv': s.dtree()}
        if w == 'home/link': return 200, {'ok': True, 'url': '/api/test/xsame-file?' + q}   # (a /dlf/ link's stand-in)
        if w == 'test/xsame-file': f = s.at(a, 'path') or ''; return ('raw', 200, 'application/octet-stream', open(f, 'rb').read()) if os.path.isfile(f) else (404, {'ok': False, 'error': 'not found'})
        if w in ('fs/trash-list', 'fs/trash-restore') or w.startswith('fs/') and any((a.get(k) or [''])[0].startswith(PLACES + (() if REAL else (HOMEP + '/',))) for k in ('path', 'from', 'to')):
            with s.L: f = s.fault(w if m == 'POST' or w != 'fs/trash' else 'fs/trash?', q); s.log.append(w + ('' if m == 'POST' or w != 'fs/trash' else '?') + ' ' + unquote(q))
            if f and f['do'] == 'slow': time.sleep(f['s']); f = None
            if f and f['do'] == 'gone': return 'gone'
            if REAL: r = s.fs(None, m, w, q, b, f)
            else:
                with s.L: r = s.fs(None, m, w, q, b, f)
            return 'gone' if f and f['do'] == 'lost' else r
        if not w.startswith('home/'): return None
        if w == 'home/tree' and (a.get('part') or [''])[0] == 'first':   # (rudolfd's part=first: the desktop's own folders whole and the files at the top; any other folder is read when it is opened)
            items = []
            for d, ds, fs in os.walk(s.root):
                ds[:] = [n for n in ds if n[0] != '.' and (d != s.root or n in FIRST)]
                for n in ds + [n for n in fs if n[0] != '.']:
                    f = os.path.join(d, n)
                    if os.path.islink(f) or not (os.path.isfile(f) or os.path.isdir(f)): continue   # (rudolfd lists neither here)
                    t = os.stat(f).st_mtime_ns; k = os.path.isdir(f); z = 0 if k else os.path.getsize(f)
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
