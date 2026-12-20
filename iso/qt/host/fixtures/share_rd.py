# 1.6.4 (docs/plan-1.6.4.md Part 20, item 11): a stand-in for rudolfd's network share requests, for the page's tests on Native
# (share164_t.js, run by iso/qt/native/same_t.sh): one share, \\DADDIO-MINT.local\John's Stuff (a name with an apostrophe and a space, as
# the HP desktop's report of 2026-12-19 had it), whose files are a real folder of the test's (DIR/share-real), so that what the page
# copies, moves and deletes really happens and is looked at afterwards. Answered as iso/sys/rudolfd-shares.inc and rudolfd.c's fs/ do:
#   GET shares/found, GET shares/open (the open one), POST shares/open (the body: name, password, domain, a line each; the right
#   password opens it, any other is "password"), POST shares/close; fs/list, fs/tree, fs/read, fs/hash, fs/mkdir, fs/write, fs/copy,
#   fs/delete and fs/move (another drive: 409, as rename's EXDEV) under the share's folder SP.
# The real requests have their own host tests: shares62_t.sh (the mount, against Samba) and share164_t.sh (fs/ on a mount of its own).
# POST test/share {"user","pass"} sets the account and password the share takes; GET test/share gives back "calls" and what was asked.
# (1.6.4 Part 20, item 12) POST test/share {"rate": BYTES, "tree_ms": MS}: the share read slowly -- fs/read gives RATE bytes every 100 ms
# (same_rd.py streams them: ('slow', bytes, rate)), fs/tree answers after MS -- as a large folder over the network; 0: at once. fs/write
# takes pieces (part=OFFSET, final=1, mtime=) into NAME.rudolf-tmp as rudolfd's does.
import hashlib, json, os, shutil, threading, time
from urllib.parse import parse_qs
LOCK = threading.RLock()
SP = '/run/rudolf/shares/1001/0123456789abcdef'
SRV, SHARE = 'DADDIO-MINT.local', "John's Stuff"
def q1(q, k):
    v = parse_qs(q, keep_blank_values=True).get(k); return v[0] if v else None
class Share:
    def __init__(s, real): s.real = real; s.calls = []; s.open = False; s.user = 'john'; s.pw = 'share-pw'; s.bodies = []; s.rate = 0; s.tree_ms = 0
    def mine(s, p): return bool(p) and (p == SP or p.startswith(SP + '/')) and '/..' not in p and '/.' not in p[len(SP):]
    def path(s, p): return s.real + p[len(SP):]
    def test(s, m, b):
        if m == 'POST':
            o = json.loads(b or b'{}')
            with LOCK:
                for k in ('user', 'pass'):
                    if k in o: setattr(s, 'user' if k == 'user' else 'pw', o[k])
                for k in ('rate', 'tree_ms'):
                    if k in o: setattr(s, k, int(o[k]))
                if o.get('reset'): s.calls = []; s.open = False; s.bodies = []
            return 200, {'ok': True}
        with LOCK: return 200, {'ok': True, 'calls': s.calls, 'open': s.open, 'bodies': len(s.bodies)}
    def item(s, f, name, key='name'):
        st = os.stat(f); d = os.path.isdir(f)
        return {key: name, 'dir': d, 'size': 0 if d else st.st_size, 'mtime': int(st.st_mtime * 1000)}
    def handle(s, m, w, q, b):
        with LOCK: s.calls.append([m, w, q])
        if w == 'shares/found': return 200, {'ok': True, 'servers': [{'name': 'DADDIO-MINT', 'ip': '192.168.1.20', 'host': SRV, 'how': 'mdns', 'group': ''}]}
        if w == 'shares/open' and m == 'GET':
            return 200, {'ok': True, 'uid': 1001, 'shares': [{'id': SP[-16:], 'server': SRV, 'share': SHARE, 'user': s.user, 'ver': '3', 'encrypted': True, 'guest': False, 'ip': '192.168.1.20', 'path': SP}] if s.open else []}
        if w == 'shares/open':
            l = (b or b'').decode('utf-8', 'replace').split('\n') + ['', '']
            with LOCK: s.bodies.append(1)
            if q1(q, 'share') != SHARE: return 404, {'ok': False, 'error': '%s has no shared folder called "%s".' % (q1(q, 'server'), q1(q, 'share')), 'why': 'noshare'}
            if l[0] != s.user or l[1] != s.pw: return 401, {'ok': False, 'error': 'The name or password is not right, or this name may not open it.', 'why': 'password'}
            time.sleep(0.4)   # (a mount takes a moment)
            with LOCK: s.open = True
            return 200, {'ok': True, 'id': SP[-16:], 'path': SP, 'server': q1(q, 'server'), 'share': SHARE, 'ip': '192.168.1.20', 'ver': '3', 'encrypted': True, 'kept': False, 'already': False}
        if w == 'shares/close': s.open = False; return 200, {'ok': True, 'message': 'disconnected'}
        if w.startswith('shares/'): return 404, {'ok': False, 'error': 'not in this test'}
        # fs/ under the share's folder
        if w in ('fs/copy', 'fs/move'):
            a, t = q1(q, 'from'), q1(q, 'to')
            if not (s.mine(a) and s.mine(t)): return 403, {'ok': False, 'error': 'not a place this account can reach'}
            A, T = s.path(a), s.path(t)
            if not os.path.lexists(A): return 404, {'ok': False, 'error': 'not found'}
            if os.path.lexists(T): return 409, {'ok': False, 'error': 'something with that name is already there'}
            if w == 'fs/move': os.rename(A, T); return 200, {'ok': True, 'message': 'moved'}
            shutil.copy2(A, T); return 200, {'ok': True, 'message': 'copied', 'size': os.path.getsize(T)}
        p = q1(q, 'path')
        if not s.mine(p): return 403, {'ok': False, 'error': 'not a place this account can reach'}
        f = s.path(p)
        if w in ('fs/tree', 'fs/list') and os.path.basename(f).startswith('Locked'): return 403, {'ok': False, 'error': 'this account may not open that folder'}   # (a folder the server will not open)
        if w == 'fs/list':
            if not os.path.isdir(f): return 404, {'ok': False, 'error': 'no such folder'}
            return 200, {'ok': True, 'items': [s.item(os.path.join(f, n), n) for n in sorted(os.listdir(f)) if not n.startswith('.')]}
        if w == 'fs/tree':
            if s.tree_ms: time.sleep(s.tree_ms / 1000)
            out = []
            for dp, dn, fn in os.walk(f):
                dn[:] = sorted(x for x in dn if not x.startswith('.'))
                for n in dn + sorted(x for x in fn if not x.startswith('.')): out.append(s.item(os.path.join(dp, n), os.path.relpath(os.path.join(dp, n), f), 'p'))
            return 200, {'ok': True, 'items': out}
        if w == 'fs/read':
            if not os.path.isfile(f): return 404, {'ok': False, 'error': 'not found'}
            return ('slow', (open(f, 'rb').read(), s.rate)) if s.rate else ('raw', open(f, 'rb').read())
        if w == 'fs/hash': return (200, {'ok': True, 'sha256': hashlib.sha256(open(f, 'rb').read()).hexdigest()}) if os.path.isfile(f) else (404, {'ok': False, 'error': 'not found'})
        if w == 'fs/mkdir': os.makedirs(f, exist_ok=True); return 200, {'ok': True, 'message': 'created'}
        if w == 'fs/write':
            t, pt, fin, mt = f + '.rudolf-tmp', q1(q, 'part'), q1(q, 'final') == '1', int(q1(q, 'mtime') or 0); off = int(pt or 0)
            if pt and off and (not os.path.isfile(t) or os.path.getsize(t) != off): return 409, {'ok': False, 'error': 'a piece is missing: start again'}
            open(t, 'ab' if pt and off else 'wb').write(b or b'')
            if pt and not fin: return 200, {'ok': True, 'message': 'piece', 'size': off + len(b or b'')}
            os.replace(t, f)
            if mt > 0: os.utime(f, (mt / 1000, mt / 1000))
            return 200, {'ok': True, 'message': 'saved', 'size': os.path.getsize(f)}
        if w == 'fs/delete':
            if p == SP: return 403, {'ok': False, 'error': 'that place itself cannot be deleted'}
            if not os.path.lexists(f): return 404, {'ok': False, 'error': 'not found'}
            try: os.rmdir(f) if os.path.isdir(f) else os.unlink(f)
            except OSError as e: return 500, {'ok': False, 'error': e.strerror}
            return 200, {'ok': True, 'message': 'deleted'}
        if w in ('fs/watch', 'fs/trash', 'fs/trash-list', 'fs/perm'): return 404, {'ok': False, 'error': 'not in this test'}
        return 404, {'ok': False, 'error': 'unknown file operation'}
