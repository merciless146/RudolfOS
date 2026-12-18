# 1.6.4 (docs/plan-1.6.4.md Part 20, item 5): a stand-in for rudolfd's Trash requests, for the page's tests (trash164_t.js in Chromium, on
# Lite and on Native): GET/POST fs/trash, GET fs/trash-list, POST fs/trash-restore and fs/trash-empty answered as iso/sys/rudolfd-trash.inc
# does, in its order and with its words (trash164_t.js checks that each of them is still in the .inc), and fs/list, fs/tree and fs/delete
# on the same files, which are only said to be there. The real requests have their own host test, trash164_t.sh.
# The test sets what there is (POST test/trash, JSON laid over what it has):
#   "kind" (1 an account, 2 Guest, 0 nobody), "home" (the home as Linux apps know it, /home/acctUID: its Trash's top),
#   "drives" {top: "trash" (a Trash can be made there), "full" (it fills up: the move refused, final), "ro" (read only), "share" (a network
#   share), "phone", "notop" (not this account's to write at its top)},
#   "files" {path: {dir, size, mtime, mount (another drive mounted there: refused, final)}} laid over the files ("del": [path] to take away),
#   "labels" {top: label} (the drives GET disks names, as the sidebar shows them),
#   "trash" {top: {"items": [{name, path, dir, size, deleted, hidden}], "other": n}} (what a Linux app put there), "stuck" [name] (never
#   deleted: emptying fails for them), "reset": true (nothing at all first).
# GET test/trash gives it back with "calls": [method, request, query].
import json, threading, time
from urllib.parse import parse_qs
LOCK = threading.RLock()
W = {'guest': 'Guest has no Trash: what is deleted is gone for good', 'nobody': 'nobody is signed in, so there is no Trash: what is deleted is gone for good',
     'share': 'a network share has no Trash: what is deleted is gone for good', 'phone': 'a phone has no Trash: what is deleted is gone for good',
     'ro': 'this drive is read only: nothing on it can be deleted',
     'notop': 'this account may not write at the top of this drive, so it has no Trash there: what is deleted is gone for good',
     'full': 'this drive is full, so nothing more can be kept in its Trash: what is deleted is gone for good',
     'inner': 'this is another drive inside this folder, without a Trash: what is deleted is gone for good',
     'root': 'that place itself cannot be deleted', 'notplace': 'not a place this account can reach', 'gone': 'not found',
     'args': 'trash and name: an item of fs/trash-list', 'notrash': 'this account has no Trash there', 'notin': 'it is no longer in the Trash',
     'hidden': 'this came from a place File Explorer does not show: the Linux app that deleted it can restore it',
     'there': 'something with that name is already there', 'away': 'that is on another drive: restore it on its own drive, then move it',
     'moved': 'moved to the Trash', 'restored': 'restored', 'failed': ' could not be deleted'}
def words():
    """every sentence of rudolfd's it can say (the test looks for each in rudolfd-trash.inc)"""
    return list(W.values()) + ['"trashes"', '"truncated"', '"final"', '"partial"', '"deleted"', '"other"', '"kind"']
def q1(q, k):
    v = parse_qs(q, keep_blank_values=True).get(k); return v[0] if v else None
class Trash:
    def __init__(s): s.reset(); s.calls = []
    def now(s):
        """(each move a millisecond later than the last: the list's order is the order they were moved in)"""
        s.last = max(int(time.time() * 1000), getattr(s, 'last', 0) + 1); return s.last
    def reset(s): s.S = {'kind': 1, 'home': '/home/acct1001', 'drives': {}, 'files': {}, 'trash': {}, 'stuck': [], 'labels': {}}
    # ---- what there is
    def tops(s): return ([s.S['home']] if s.S['home'] else []) + sorted(s.S['drives'])
    def top_of(s, p):
        for t in s.tops():
            if p == t or p.startswith(t + '/'): return t
        return None
    def isdir(s, p): return p in s.tops() or bool(s.S['files'].get(p, {}).get('dir'))
    def kids(s, p): return [(q, f) for q, f in sorted(s.S['files'].items()) if q.startswith(p + '/') and '/' not in q[len(p) + 1:]]
    def under(s, p): return [(q, f) for q, f in sorted(s.S['files'].items()) if q == p or q.startswith(p + '/')]
    def size(s, p): return sum(f.get('size', 2048) for q, f in s.under(p) if not f.get('dir'))
    def test(s, m, b):
        if m != 'POST':
            with LOCK: return 200, dict(s.S, ok=True, calls=s.calls)
        o = json.loads(b or b'{}')
        with LOCK:
            if o.get('reset'): s.reset(); s.calls = []
            for k in ('kind', 'home', 'drives', 'stuck', 'labels'):
                if k in o: s.S[k] = o[k]
            for p, f in (o.get('files') or {}).items(): s.S['files'][p] = f
            for p in o.get('del') or []:
                for q, _ in s.under(p): del s.S['files'][q]
            for t, v in (o.get('trash') or {}).items():
                s.S['trash'][t] = {'items': {i['name']: dict({'dir': False, 'size': 2048, 'deleted': int(time.time() * 1000), 'files': {}}, **i) for i in v.get('items', [])}, 'other': v.get('other', 0)}
        return 200, {'ok': True}
    # ---- the requests
    def handle(s, m, w, q, b):
        with LOCK:
            s.calls.append([m, w, q])
            if w == 'fs/trash': return s.put(q1(q, 'path') or '', m != 'POST')
            if w == 'fs/trash-list': return s.list()
            if w == 'fs/trash-restore' and m == 'POST': return s.restore(q)
            if w == 'fs/trash-empty' and m == 'POST': return s.empty(q)
            if w == 'disks': return 200, {'ok': True, 'disks': [{'name': 'sd' + chr(98 + i), 'removable': True, 'model': 'Test stick', 'partitions': [{'name': t.split('/')[-1], 'label': l, 'mount': t, 'fs': 'ext4', 'bytes': 8 << 30}]} for i, (t, l) in enumerate(sorted(s.S['labels'].items()))]}
            if w == 'fs/list': return s.ls(q1(q, 'path') or '')
            if w == 'fs/tree': p = q1(q, 'path') or ''; return 200, {'ok': True, 'items': [{'p': x[len(p) + 1:], 'dir': bool(f.get('dir')), 'size': f.get('size', 2048)} for x, f in s.under(p) if x != p]}
            if w == 'fs/delete' and m == 'POST': return s.delete(q1(q, 'path') or '')
        return 404, {'ok': False, 'error': 'no such request'}
    def why(s, top, look):
        """fsut_of and fsut_open: None, or why there is no Trash"""
        if s.S['kind'] != 1: return W['guest' if s.S['kind'] == 2 else 'nobody']
        if top == s.S['home']: return None
        k = s.S['drives'].get(top)
        if k in ('share', 'phone', 'notop'): return W[k]
        if k == 'ro' and not look: return W['ro']
        return None
    def put(s, path, look):
        if path in s.tops() or path == '/media': return 403, {'ok': False, 'error': W['root']}
        top = s.top_of(path)
        if not top: return 403, {'ok': False, 'error': W['notplace']}
        if path not in s.S['files']: return 404, {'ok': False, 'error': W['gone']}
        why = s.why(top, False)
        if look: return 200, {'ok': True, 'trash': False, 'final': True, 'why': why} if why else {'ok': True, 'trash': True, 'top': top}
        if why: return 409, {'ok': False, 'final': True, 'error': why}
        f = s.S['files'][path]
        if f.get('mount'): return 409, {'ok': False, 'final': True, 'error': W['inner']}
        if s.S['drives'].get(top) == 'full': return 409, {'ok': False, 'final': True, 'error': W['full']}
        t = s.S['trash'].setdefault(top, {'items': {}, 'other': 0}); base = path.rsplit('/', 1)[1]; n = base; k = 1
        while n in t['items']: k += 1; n = '%s.%d' % (base, k)
        files = {q: g for q, g in s.under(path)}
        for q in files: del s.S['files'][q]
        t['items'][n] = {'name': n, 'path': path, 'dir': bool(f.get('dir')), 'size': f.get('size', 2048) if not f.get('dir') else sum(g.get('size', 2048) for g in files.values() if not g.get('dir')), 'deleted': s.now(), 'files': files}
        return 200, {'ok': True, 'message': W['moved'], 'trash': top, 'name': n, 'path': path}
    def list(s):
        tr, it = [], []
        if s.S['kind'] == 1:
            for top in s.tops():
                t = s.S['trash'].get(top)
                if t is None or s.why(top, True): continue
                named = [i for i in t['items'].values() if not i.get('hidden')]
                tr.append({'top': top, 'kind': 'home' if top == s.S['home'] else 'drive', 'items': len(named), 'other': t['other'] + len(t['items']) - len(named)})
                it += [{'trash': top, 'name': i['name'], 'path': i['path'], 'dir': i['dir'], 'size': i['size'], 'partial': False, 'deleted': i['deleted']} for i in named]
        return 200, {'ok': True, 'trashes': tr, 'items': it, 'truncated': False}
    def restore(s, q):
        top, name, to = q1(q, 'trash'), q1(q, 'name'), q1(q, 'to')
        if not top or not name or '/' in name: return 400, {'ok': False, 'error': W['args']}
        t = s.S['trash'].get(top)
        if t is None or s.S['kind'] != 1: return 404, {'ok': False, 'error': W['notrash']}
        i = t['items'].get(name)
        if not i: return 404, {'ok': False, 'error': W['notin']}
        if i.get('hidden'): return 403, {'ok': False, 'error': W['hidden']}
        dest = to or i['path']
        if s.top_of(dest) != top: return 409, {'ok': False, 'error': W['away']}
        if dest in s.S['files']: return 409, {'ok': False, 'error': W['there']}
        d = dest.rsplit('/', 1)[0]
        while d != top and d not in s.S['files']: s.S['files'][d] = {'dir': True}; d = d.rsplit('/', 1)[0]
        for p, f in (i.get('files') or {i['path']: {'dir': i['dir'], 'size': i['size']}}).items(): s.S['files'][dest + p[len(i['path']):]] = f
        del t['items'][name]
        return 200, {'ok': True, 'message': W['restored'], 'path': dest}
    def empty(s, q):
        top, name = q1(q, 'trash'), q1(q, 'name')
        if (name is not None and (not top or '/' in name)) or top == '': return 400, {'ok': False, 'error': W['args']}
        gone = failed = 0; hit = False
        for tp, t in s.S['trash'].items():
            if top and tp != top or s.S['kind'] != 1: continue
            hit = True
            if name is not None:
                if name not in t['items']: hit = False
                elif name in s.S['stuck']: failed += 1
                else: del t['items'][name]; gone += 1
                break
            for n in list(t['items']):
                if n in s.S['stuck']: failed += 1
                else: del t['items'][n]; gone += 1
            gone += t['other']; t['other'] = 0
        if top and not hit: return 404, {'ok': False, 'error': W['notin'] if name is not None else W['notrash']}
        o = {'ok': not failed, 'deleted': gone, 'failed': failed}
        if failed: o['error'] = '%d item%s%s' % (failed, '' if failed == 1 else 's', W['failed'])
        return 500 if failed else 200, o
    def ls(s, p):
        if not s.isdir(p): return 404, {'ok': False, 'error': 'no such folder'}
        return 200, {'ok': True, 'items': [{'name': q[len(p) + 1:], 'dir': bool(f.get('dir')), 'size': 0 if f.get('dir') else f.get('size', 2048), 'mtime': f.get('mtime', 1.75e12)} for q, f in s.kids(p)]}
    def delete(s, p):
        if p in s.tops(): return 403, {'ok': False, 'error': W['root']}
        if p not in s.S['files']: return 404, {'ok': False, 'error': W['gone']}
        if s.S['drives'].get(s.top_of(p)) == 'ro': return 403, {'ok': False, 'error': 'read-only file system'}
        if s.S['files'][p].get('dir') and s.kids(p): return 409, {'ok': False, 'error': 'Directory not empty'}
        del s.S['files'][p]; return 200, {'ok': True}
