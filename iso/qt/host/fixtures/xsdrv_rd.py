# 1.6.5 (docs/plan-1.6.5.md Part 18, item 7, the drives): a stand-in for what File Explorer asks of rudolfd about a drive, for xsdrv165_t.js
# (Chromium), xsdrv165_ci.py (Lite) and iso/qt/native/xsdrv165_t.js (Native), part of xsame_rd.py. The drives are real folders in DIR/dr:
#   /media/stick   with a Trash, names in any case are different (ext4)          /media/fat     with a Trash, names in any case are one (FAT, NTFS)
#   /media/share   a network share: no Trash                                       /media/other   a second stick
# fs/list, tree, read (Range too), write (pieces), copy, move, hash, mkdir, delete, trash (GET and POST), trash-list, trash-restore answer as
# rudolfd.c's fs_do and rudolfd-trash.inc do, in what they refuse and with their words; the real ones take the same steps in
# iso/qt/host/xsdrv165_t.sh, on ext4, FAT and NTFS. Faults: xsame_rd.py's. POST test/xsame {"dput": {PATH: TEXT}, "dln": {PATH: TARGET}, "drm": [PATH],
# "pull": DRIVE (taken out: nothing on it is there any more), "full": DRIVE (its Trash takes nothing more)}; GET: "drives" {PATH: TEXT}, "dtrash" [PATH=TEXT].
import hashlib, os, shutil, threading, time
from urllib.parse import parse_qs, unquote
KIND = {'stick': 'trash', 'fat': 'trash', 'share': 'final', 'other': 'trash'}
NOTR = 'a network share has no Trash: what is deleted is gone for good'
FULL = 'this drive is full, so nothing more can be kept in its Trash: what is deleted is gone for good'
PIECE = 8 * 1048576
def text(b): return b.decode('utf-8', 'replace') if len(b) < 2000 else '%s*%d' % (chr(b[0]), len(b))
class Drives:
    def __init__(s, D): s.R = os.path.join(D, 'dr'); s.TR = os.path.join(D, 'drt'); s.L = threading.RLock(); s.gone = set(); s.full = set(); s.tr = {}; s.last = 0
    def reset(s):
        for d in (s.R, s.TR): shutil.rmtree(d, ignore_errors=True)
        s.gone = set(); s.full = set(); s.tr = {k: {} for k in KIND}
        for k in KIND: os.makedirs(os.path.join(s.R, k)); os.makedirs(os.path.join(s.TR, k))
        O, N = 1750000000, 1760000000
        s.put('/media/stick/a.txt', "the stick's own", O)
        for d in ('stick', 'fat', 'share'):
            p = '/media/%s/Box/' % d
            s.put(p + 'a.txt', 'old a', O); s.put(p + 'keep.txt', 'kept', O); s.put(p + 'new.txt', 'newer here', N + 5000); s.put(p + 'same.txt', 'the same', O)
            s.put(p + 'big.pdf', b'O' * (PIECE + 9), O); s.put(p + 'Trip/one.txt', 'old one', O); s.put(p + 'Trip/keep.txt', 'kept', O); s.put(p + 'Trip/deep/x.txt', 'old x', O); s.put(p + 'mix', 'a file', O)
        for d in ('stick', 'other'):
            p = '/media/%s/Src/' % d
            s.put(p + 'a.txt', 'new a', N); s.put(p + 'new.txt', 'older one', O); s.put(p + 'same.txt', 'the same', N); s.put(p + 'only.txt', 'only here', N); s.put(p + 'big.pdf', b'N' * (PIECE + 77), N)
            s.put(p + 'Trip/one.txt', 'new one', N); s.put(p + 'Trip/two.txt', 'new two', N); s.put(p + 'Trip/deep/x.txt', 'new x', N); s.put(p + 'Trip/more/y.txt', 'y', N); s.put(p + 'mix/in.txt', 'in a folder', N)
    def put(s, p, b, t=None):
        f = s.f(p); os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'wb').write(b if isinstance(b, bytes) else b.encode())
        if t: os.utime(f, (t, t))
    def drv(s, p): q = p.split('/'); return q[2] if len(q) > 2 and q[1] == 'media' else None
    def f(s, p):
        """the real path; on a drive where names in any case are one, as they are written there"""
        d = s.drv(p); at = os.path.join(s.R, d)
        for c in p.split('/')[3:]:
            if not c: continue
            if d == 'fat' and os.path.isdir(at) and not os.path.lexists(os.path.join(at, c)): c = next((n for n in os.listdir(at) if n.lower() == c.lower()), c)
            at = os.path.join(at, c)
        return at
    def mine(s, w, q):
        a = parse_qs(q); return w in ('fs/trash-list', 'fs/trash-restore') or any(s.drv((a.get(k) or [''])[0]) in KIND for k in ('path', 'from', 'to')) and w.startswith('fs/')
    def test(s, o):
        with s.L:
            if o.get('reset'): s.reset()
            for p, t in (o.get('dput') or {}).items(): s.put(p, t)
            for p, t in (o.get('dln') or {}).items(): os.symlink(s.f(t), s.f(p))
            for p in o.get('drm') or []: os.unlink(s.f(p))
            if o.get('pull'): s.gone.add(o['pull'])
            if o.get('back'): s.gone.discard(o['back'])
            if o.get('full'): s.full.add(o['full'])
    def files(s):
        o = {}
        for d, ds, fs in os.walk(s.R):
            for n in fs: f = os.path.join(d, n); o['/media/' + os.path.relpath(f, s.R)] = text(open(f, 'rb').read())
            if not fs and not ds: o['/media/' + os.path.relpath(d, s.R) + '/'] = 1
        return o
    def trash(s): return sorted(i['path'] + '=' + text(open(os.path.join(s.TR, k, n), 'rb').read()) if not i['dir'] else i['path'] + '/' for k, t in s.tr.items() for n, i in t.items())
    def handle(s, m, w, q, b, head, fault):
        a = parse_qs(q, keep_blank_values=True); g = lambda k: (a.get(k) or [''])[0]; E = lambda c, t, **k: (c, dict({'ok': False, 'error': t}, **k))
        if w == 'fs/trash-list': return 200, {'ok': True, 'trashes': [{'top': '/media/' + k, 'kind': 'drive', 'items': len(t), 'other': 0} for k, t in s.tr.items()], 'items': [{'trash': '/media/' + k, 'name': n, 'path': i['path'], 'dir': i['dir'], 'size': 1, 'partial': False, 'deleted': i['t']} for k, t in s.tr.items() for n, i in t.items()], 'truncated': False}
        with s.L:
            if w == 'fs/trash-restore':
                k = s.drv(g('trash')); t = s.tr.get(k, {}); n = g('name')
                if n not in t or k in s.gone: return E(404, 'it is no longer in the Trash')
                to = g('to') or t[n]['path']; F = s.f(to)
                if os.path.lexists(F): return E(409, 'something with that name is already there')
                os.makedirs(os.path.dirname(F), exist_ok=True); os.rename(os.path.join(s.TR, k, n), F); del t[n]; return 200, {'ok': True, 'message': 'restored', 'path': to}
            if w in ('fs/copy', 'fs/move'):
                A, B = g('from'), g('to')
                if s.drv(A) not in KIND or s.drv(B) not in KIND or '/.' in A + B or '.rudolf-tmp' in A + B: return E(403, 'not a place this account can reach')
                if (B + '/').startswith(A + '/'): return E(400, 'a folder cannot go inside itself')
                F, T = s.f(A), s.f(B)
                if s.drv(A) in s.gone or not os.path.lexists(F) or os.path.islink(F): return E(404, 'not found')
                if s.drv(B) in s.gone: return E(500, 'cannot write here (read-only drive?)')
                if os.path.lexists(T): return E(409, 'something with that name is already there')
                if w == 'fs/move':
                    if s.drv(A) != s.drv(B): return E(409, 'another drive: copy it, then delete it')
                    os.rename(F, T); return 200, {'ok': True, 'message': 'moved'}
                if not os.path.isfile(F): return E(400, 'only a file is copied at a time')
                shutil.copy2(F, T)
                if fault and fault['do'] == 'bad':
                    st = os.stat(T); h = open(T, 'r+b'); h.write(b'?'); h.close()
                return 200, {'ok': True, 'message': 'copied', 'size': os.path.getsize(T)}
            p = g('path'); d = s.drv(p)
            if d not in KIND: return E(403, 'not a place this account can reach')
            F = s.f(p); gone = d in s.gone
            if w == 'fs/list':
                if gone or not os.path.isdir(F): return E(404, 'no such folder')
                L = []
                for n in os.listdir(F):
                    if n[0] == '.': continue
                    x = os.path.join(F, n)
                    if not os.path.exists(x): L.append({'name': n, 'dir': False, 'size': 0, 'mtime': 0, 'bad': 'link'}); continue
                    st = os.stat(x); L.append({'name': n, 'dir': os.path.isdir(x), 'size': st.st_size, 'mtime': int(st.st_mtime) * 1000})
                return 200, {'ok': True, 'items': L, 'free': 1 << 33, 'total': 1 << 34}
            if w == 'fs/tree':
                L = []
                for at, ds, fs in os.walk(F):
                    ds[:] = [n for n in ds if n[0] != '.' and not os.path.islink(os.path.join(at, n))]
                    for n in ds + [n for n in fs if n[0] != '.' and '.rudolf-tmp' not in n and not os.path.islink(os.path.join(at, n))]:
                        x = os.path.join(at, n); st = os.stat(x); L.append({'p': os.path.relpath(x, F), 'dir': os.path.isdir(x), 'size': st.st_size, 'mtime': st.st_mtime_ns // 10**6})
                return 200, {'ok': True, 'items': [] if gone else L, 'more': bool(fault and fault['do'] == 'more')}
            if w == 'fs/read':
                if gone or not os.path.isfile(F): return E(404, 'not found')
                r = head.get('Range')
                with open(F, 'rb') as h:
                    if r: i, j = map(int, r[6:].split('-')); h.seek(i); return 206, h.read(j + 1 - i)
                    return 200, h.read()
            if w == 'fs/hash':
                if '/.' in p: return E(403, 'not a hidden file')
                if gone or not os.path.isfile(F) or os.path.islink(F): return E(404, 'not found')
                return 200, {'ok': True, 'sha256': hashlib.sha256(open(F, 'rb').read()).hexdigest(), 'size': os.path.getsize(F)}
            if w == 'fs/write':
                if gone: return E(500, 'cannot write here (read-only drive?)')
                t = F + '.rudolf-tmp'; pt, fin = a.get('part'), g('final') == '1'; off = int(pt[0]) if pt else 0
                if not os.path.isdir(os.path.dirname(F)): return E(500, 'cannot write here (read-only drive?)')
                with open(t, 'ab' if off else 'wb') as h:
                    if pt and h.tell() != off: return E(409, 'a piece is missing: start again')
                    h.write(b or b'')
                if pt and not fin: return 200, {'ok': True, 'message': 'piece', 'size': off + len(b or b'')}
                if fault and fault['do'] == 'bad':
                    with open(t, 'r+b') as h: h.write(b'?')
                os.rename(t, F)
                if g('mtime') and int(g('mtime')) > 0: os.utime(F, (int(g('mtime')) / 1000,) * 2)
                return 200, {'ok': True, 'message': 'saved', 'mtime': int(os.stat(F).st_mtime * 1000), 'size': os.path.getsize(F)}
            if w == 'fs/mkdir':
                if gone: return E(500, 'cannot write here (read-only drive?)')
                os.path.isdir(F) or os.mkdir(F); return 200, {'ok': True, 'message': 'created'}
            if w == 'fs/delete':
                if gone or not os.path.lexists(F): return E(404, 'not found')
                try: os.rmdir(F) if os.path.isdir(F) and not os.path.islink(F) else os.unlink(F)
                except OSError as e: return E(500, e.strerror)
                return 200, {'ok': True, 'message': 'deleted'}
            if w == 'fs/trash':
                if gone or not os.path.lexists(F): return E(404, 'not found')
                why = NOTR if KIND[d] == 'final' else None
                if m != 'POST': return 200, {'ok': True, 'trash': False, 'final': True, 'why': why} if why else {'ok': True, 'trash': True, 'top': '/media/' + d}
                if d in s.full: why = FULL
                if why: return E(409, why, final=True)
                base = os.path.basename(F); n = base; k = 1
                while n in s.tr[d]: k += 1; n = '%s.%d' % (base, k)
                s.last = max(int(time.time() * 1000), s.last + 1); s.tr[d][n] = {'path': os.path.join(os.path.dirname(p), base), 'dir': os.path.isdir(F) and not os.path.islink(F), 't': s.last}
                os.rename(F, os.path.join(s.TR, d, n)); return 200, {'ok': True, 'message': 'moved to the Trash', 'trash': '/media/' + d, 'name': n, 'path': s.tr[d][n]['path']}
        return E(404, 'unknown file operation')
