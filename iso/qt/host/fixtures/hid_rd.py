# 1.6.5 (docs/plan-1.6.5.md Part 18, item 1): a stand-in for what File Explorer's hidden files ask of rudolfd, for hid165_t.js (Chromium),
# hid165_ci.py (Lite) and iso/qt/native/hid165_t.js (Native), in same_rd.py (DIR/hid): the account's home is real files in DIR/dh/ACCOUNT (home/* as
# xsame_rd.py), a stick real files in DIR/stick, and
#   GET fs/list, fs/read, fs/tree, fs/search?all=1, POST fs/copy, fs/write, fs/mkdir; GET and POST fs/trash, fs/trash-list, fs/trash-restore, fs/move
#   with hid=1 answer as rudolfd-fsuser.inc and rudolfd-trash.inc do for the account itself (the real one: iso/qt/host/fshid165_t.sh, with every
#   name of the deny list and every check taken out in turn). Without all=1 or hid=1 a hidden name is refused, so a request that forgot it fails.
# POST test/hid {"reset", "zero" (the log), "put": {PATH: TEXT}, "rm": [PATH], "many": N (that many hidden files at the top), "fail": why fs/list?all=1
# answers an error, "late": seconds it takes}; GET: {"files", "log" (the requests), "stick", "trash"}.
import json, os, shutil, stat, time
from urllib.parse import parse_qs, unquote
from xsame_rd import XSame, ACCT
DENY = ('.ssh', '.gnupg', '.rudolf', '.Trash', '.config/gh', '.claude.json', '.local/share/keyrings', '.git-credentials')
NAMES = ('.ssh', '.gnupg', '.git-credentials', '.netrc', '.incoming', '.quarantine')
KEEP = '.local/share/Trash'
R1, R2, DR = '/persist/accounts/' + ACCT, '/home/acct1001', '/media/stick'
NO = (403, {'ok': False, 'error': 'not a place this account can reach'})
class XHid(XSame):
    def set0(s): XSame.set0(s); s.fail = None; s.late = 0; s.st = os.path.join(s.D, 'stick')
    def files(s):
        shutil.rmtree(s.root, ignore_errors=True); shutil.rmtree(s.st, ignore_errors=True); os.makedirs(s.st)
        for d in ('Desktop', 'Documents/Taxes', 'Downloads', 'Music', 'Pictures', 'Videos', 'Programs'): os.makedirs(os.path.join(s.root, d))
        T = 1750000000
        for p, b in (('notes at the top.txt', 'top'), ('Documents/plain.txt', 'plain'), ('Documents/.draft', 'a draft'), ('.bashrc', '# my shell'), ('.toolrc', 'rc'), ('.mozilla/firefox/prefs.js', 'prefs'), ('.mozilla/firefox/zqk-profile.txt', 'p'),
                     ('.config/app/settings.ini', 'conf'), ('.config/app/zqk-deep.txt', 'deep'), ('.config/gh/hosts.yml', 'secret'), ('.ssh/id', 'secret'), ('Projects/site/.git/HEAD', 'ref'), ('Projects/site/index.html', '<p>'), ('.odd <b>&"name', 'odd')):
            s.w(p, b, T)
    def tree(s):   # (a link as what it leads to, never followed; what is neither a file nor a folder not opened)
        o = {}
        for d, ds, fs in os.walk(s.root):
            for n in ds + fs:
                f = os.path.join(d, n); k = os.path.relpath(f, s.root)
                if os.path.islink(f): o[k] = '-> ' + os.path.basename(os.readlink(f))
                elif os.path.isfile(f): b = open(f, 'rb').read(); o[k] = b.decode('utf-8', 'replace') if len(b) < 2000 else '%s*%d' % (chr(b[0]), len(b))
            if not fs and not ds: o[os.path.relpath(d, s.root) + '/'] = 1
        return o
    def rel(s, p):
        """(the file, its place in the home or None for the stick), or None"""
        if not p or '//' in p or '/../' in p + '/' or '/./' in p + '/': return None
        for r in (R1, R2):
            if p == r or p.startswith(r + '/'): k = p[len(r) + 1:]; return os.path.join(s.root, k) if k else s.root, k
        if p == DR or p.startswith(DR + '/'): return s.st + p[len(DR):], None
        return None
    def secret(s, k): return any(k == d or k.startswith(d + '/') for d in DENY) or any(c in NAMES or c.startswith('.rudolf') for c in k.split('/')) or k == KEEP or k.startswith(KEEP + '/')
    def dot(s, k): return k is not None and ('/' + k).find('/.') >= 0
    def may(s, p, on):
        x = s.rel(p)
        if not x or x[1] is None and '/.' in p or s.dot(x[1]) and (not on or s.secret(x[1])): return None
        return x
    def stays(s, k):
        if any(d == k or d.startswith(k + '/') for d in DENY): return 'programs keep passwords and keys in that folder, so it stays where it is'
        if KEEP == k or KEEP.startswith(k + '/'): return 'the Trash is in that folder, so it stays where it is'
        if k == '.wine': return 'Wine\u2019s C: drive is in that folder, so it stays where it is'
        for d, ds, fs in os.walk(os.path.join(s.root, k)):
            if any(n in NAMES or n.startswith('.rudolf') for n in ds + fs): return 'passwords or keys are in that folder, so it stays where it is'
        return None
    def lead(s, f, n):   # a link: where it leads (the home by its other path, as the real one answers when the link was made by it), or bad
        t = os.path.realpath(f); k = os.path.relpath(t, os.path.realpath(s.root)); out = k == '..' or k.startswith('../'); k = '' if k == '.' else k
        if not os.path.exists(f) or (out and not t.startswith('/usr/share')) or not out and s.dot(k) and s.secret(k): return {'name': n, 'dir': False, 'size': 0, 'mtime': 0, 'bad': 'link'}
        return dict(s.ent(f, n), to=t if out else (R2 + '/' + k).rstrip('/'))
    def ent(s, f, n): t = os.stat(f) if os.path.exists(f) else os.lstat(f); d = os.path.isdir(f); return {'name': n, 'dir': d, 'size': t.st_size, 'mtime': int(t.st_mtime) * 1000}
    def handle(s, m, w, q, b):
        a = {k: v[0] for k, v in parse_qs(q).items()}
        if w == 'test/hid':
            with s.L:
                o = json.loads(b or b'{}') if m == 'POST' else {}
                if o.get('reset'): s.set0(); s.files()
                for k in ('fail', 'late', 'faults'):
                    if k in o: setattr(s, k, o[k])
                if o.get('zero'): s.log = []
                for p, t in (o.get('put') or {}).items(): s.w(p, t)
                for p, t in (o.get('at') or {}).items(): os.utime(os.path.join(s.root, p), (t, t))
                for p in o.get('rm') or []: f = os.path.join(s.root, p); shutil.rmtree(f) if os.path.isdir(f) else os.unlink(f)
                for p, t in (o.get('links') or {}).items(): os.path.lexists(os.path.join(s.root, p)) or os.symlink(t.replace('HOME', os.path.realpath(s.root)), os.path.join(s.root, p))
                for p in o.get('fifo') or []: os.mkfifo(os.path.join(s.root, p))
                for i in range(o.get('many') or 0): open(os.path.join(s.root, '.many%06d' % i), 'w').close()
                if o.get('lean'): return 200, {'ok': True, 'log': s.log}
                st = sorted(os.path.relpath(os.path.join(d, n), s.st) for d, ds, fs in os.walk(s.st) for n in fs)
                return 200, {'ok': True, 'files': s.tree(), 'log': s.log, 'stick': st}
        if w == 'fs/places': return 200, {'ok': True, 'who': 'account', 'user': 'acct1001', 'uid': 1001, 'places': [{'path': R2, 'kind': 'home', 'write': True}], 'others': []}
        if not w.startswith('fs/') or w == 'fs/watch': return XSame.handle(s, m, w, q, b)
        al, hid = a.get('all') == '1', a.get('hid') == '1'
        with s.L: s.log.append(m + ' ' + w + ' ' + unquote(q))
        p = a.get('path', '')
        if w == 'fs/list':
            if al and s.late: time.sleep(s.late)
            if al and s.fail: return 500, {'ok': False, 'error': s.fail}
            x = s.may(p, al)
            if not x: return NO
            if not os.path.isdir(x[0]): return 404, {'ok': False, 'error': 'no such folder'}
            it = []
            for n in os.listdir(x[0]):
                if n[0] == '.' and not al: continue
                if stat.S_ISFIFO(os.lstat(os.path.join(x[0], n)).st_mode): it += [{'name': n, 'dir': False, 'size': 0, 'mtime': 0, 'bad': 'unreadable'}]; continue
                k = None if x[1] is None else (x[1] + '/' if x[1] else '') + n
                it.append({'name': n, 'dir': os.path.isdir(os.path.join(x[0], n)), 'size': 0, 'mtime': 0, 'bad': 'secret'} if n[0] == '.' and (k is None or s.secret(k)) or k and s.dot(k) and s.secret(k) else s.lead(os.path.join(x[0], n), n) if al and os.path.islink(os.path.join(x[0], n)) else s.ent(os.path.join(x[0], n), n))
            return 200, {'ok': True, 'items': it, 'free': 1 << 37, 'total': 1 << 38}
        if w == 'fs/read':
            x = s.may(p, al); return (200, open(x[0], 'rb').read()) if x and os.path.isfile(x[0]) else NO
        if w == 'fs/tree':
            x = s.may(p, al)
            if not x: return NO
            it = []
            for d, ds, fs in os.walk(x[0]):
                for n in ds + fs:
                    f = os.path.join(d, n); r = os.path.relpath(f, x[0]); k = None if x[1] is None else x[1] + '/' + r
                    if ('/' + r).find('/.') >= 0 and not al or k and s.dot(k) and s.secret(k): continue
                    e = s.ent(f, n); it.append({'p': r, 'dir': e['dir'], 'size': e['size'], 'mtime': e['mtime']})
            return 200, {'ok': True, 'items': it}
        if w == 'fs/search':
            x = s.may(p, al); it = []
            if not x: return NO
            for d, ds, fs in os.walk(x[0]):
                ds[:] = [n for n in ds if not (n[0] == '.' and not al) and not s.secret(os.path.relpath(os.path.join(d, n), s.root))]
                for n in ds + fs:
                    f = os.path.join(d, n); r = os.path.relpath(f, x[0]); k = r if x[1] is None else os.path.relpath(f, s.root)   # (a stick's names by their place on it)
                    if a['q'].lower() in n.lower() and (s.dot(k) and not s.secret(k) if al else not s.dot(k)): e = s.ent(f, n); it.append({'p': r, 'dir': e['dir'], 'size': e['size'], 'mtime': e['mtime']})
            return 200, {'ok': True, 'items': it, 'seen': len(it), 'truncated': False}
        if w == 'fs/copy' and m == 'POST':
            x, y = s.may(a.get('from', ''), al), s.may(a.get('to', ''), False)
            if not x or not y: return NO
            shutil.copy2(x[0], y[0]); return 200, {'ok': True, 'message': 'copied', 'size': os.path.getsize(y[0])}
        if w == 'fs/write' and m == 'POST':
            y = s.may(p, False)
            if not y: return NO
            open(y[0], 'wb').write(b or b''); return 200, {'ok': True, 'size': len(b or b'')}
        if w == 'fs/mkdir' and m == 'POST':
            y = s.may(p, False)
            if not y: return NO
            os.makedirs(y[0], exist_ok=True); return 200, {'ok': True}
        if w == 'fs/move' and m == 'POST':
            x, y = s.may(a.get('from', ''), hid), s.may(a.get('to', ''), hid)
            if not x or not y: return NO
            for k in (x[1], y[1]):
                why = s.dot(k) and s.stays(k)
                if why: return 403, {'ok': False, 'error': why}
            if not os.path.exists(x[0]): return 404, {'ok': False, 'error': 'not found'}
            if os.path.exists(y[0]): return 409, {'ok': False, 'error': 'something with that name is already there'}
            os.rename(x[0], y[0]); return 200, {'ok': True, 'message': 'moved'}
        T = os.path.join(s.root, KEEP)
        if w == 'fs/trash':
            x = s.may(p, hid)
            if not x or not x[1]: return NO
            why = s.dot(x[1]) and s.stays(x[1])
            if why: return 403, {'ok': False, 'error': why}
            if m != 'POST': return 200, {'ok': True, 'trash': True, 'top': R2}
            os.makedirs(T + '/files', exist_ok=True); os.makedirs(T + '/info', exist_ok=True); n = t = os.path.basename(x[0]); i = 2
            while os.path.lexists(T + '/files/' + t): t = '%s.%d' % (n, i); i += 1
            os.rename(x[0], T + '/files/' + t); open(T + '/info/' + t, 'w').write(x[1]); return 200, {'ok': True, 'message': 'moved to the Trash', 'trash': R2, 'name': t, 'path': R2 + '/' + x[1]}
        if w == 'fs/trash-list':
            it, other = [], 0
            for n in os.listdir(T + '/files') if os.path.isdir(T + '/files') else []:
                k = open(T + '/info/' + n).read()
                if s.dot(k) and (not hid or s.secret(k)): other += 1; continue
                e = s.ent(T + '/files/' + n, n); it.append({'trash': R2, 'name': n, 'path': R2 + '/' + k, 'dir': e['dir'], 'size': e['size'], 'partial': False, 'deleted': 1760000000000})
            return 200, {'ok': True, 'trashes': [{'top': R2, 'kind': 'home', 'items': len(it), 'other': other}], 'items': it, 'truncated': False}
        if w == 'fs/trash-restore' and m == 'POST':
            n = a.get('name', ''); f = T + '/files/' + n
            if '/' in n or not os.path.lexists(f): return 404, {'ok': False, 'error': 'it is no longer in the Trash'}
            k = open(T + '/info/' + n).read()
            if s.dot(k) and (not hid or s.secret(k)): return 403, {'ok': False, 'error': 'this came from a place File Explorer does not show: the Linux app that deleted it can restore it'}
            if os.path.exists(os.path.join(s.root, k)): return 409, {'ok': False, 'error': 'something with that name is already there'}
            os.rename(f, os.path.join(s.root, k)); os.unlink(T + '/info/' + n); return 200, {'ok': True, 'message': 'restored', 'path': R2 + '/' + k}
        return None
