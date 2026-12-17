# 1.6.4 (docs/plan-1.6.4.md Part 20, item 3): a stand-in for rudolfd's fs/perm, for the page's tests (fsperm164_t.js in Chromium, on Lite and
# on Native): it answers as iso/sys/rudolfd-fsperm.inc does, in its order, with its words (fsperm164_t.js checks that each of them is still in
# the .inc), on files that are only said to be there. The real request has its own host test, fsperm164_t.sh.
# The test sets what there is (POST test/fsperm, JSON laid over what it has): "kind" (1 an account, 2 Guest, 0 nobody), "uid" and "acct" of
# the account signed in, "accts" [[uid, id]], "admin" [name, password], "refuse" [status, words] (the administrator's check refused whatever
# the password is: a lockout), "files" {path: {uid, gid, mode, dir, links, kind: reg|fifo|link, fs: ext4|vfat|cifs|fuse, ro}}. GET test/fsperm
# gives it back with "calls", every fs/perm asked: [method, path, body].
import json, threading
from urllib.parse import parse_qs
LOCK = threading.Lock()
NOTPLACE = 'not a place this account can reach'
NOFS = {'vfat': 'this drive has no permissions of its own (FAT, exFAT and NTFS have none): everything on it opens for the account it was opened for',
        'cifs': 'a network share keeps its permissions on the computer it is on: they are changed there',
        'fuse': "a phone tells nothing of its files' permissions: everything on it opens for the account it was opened for"}
BODY = 'a body {"mode","group","owner"}: one of them or more'
def words():
    """every sentence of rudolfd's it can say (the test looks for each in rudolfd-fsperm.inc)"""
    return [NOTPLACE, *NOFS.values(), *W.values()]
W = {'link': 'a link has no permissions of its own: what it leads to has', 'system': 'this is part of the system, or of an app: it is read only here', 'rodrive': 'this drive is read only',
     'guest': 'Guest cannot change permissions', 'nobody': 'nobody is signed in', 'set': 'Rudolf OS sets this folder up itself: what is in it can be changed',
     'kind': "only a file's or a folder's permissions can be changed", 'hard': 'this file has a second name somewhere else (a hard link), so only its owner can change it',
     'hardown': 'this file has a second name somewhere else (a hard link): only its permissions can be changed, not its owner',
     'admin': "only an administrator can change this: it is not this account's own", 'gone': 'not found'}
class FsPerm:
    def __init__(s): s.S = {'kind': 1, 'uid': 1001, 'acct': '', 'accts': [], 'admin': ['', ''], 'refuse': None, 'files': {}}; s.calls = []
    def who(s): return [{'uid': 1000, 'user': 'rudolf', 'account': ''}] + [{'uid': u, 'user': 'acct%d' % u, 'account': i} for u, i in s.S['accts']]
    def named(s, n, k):
        for w in s.who():
            if w['uid'] == n: return dict({('uid' if k == 'user' else 'gid'): n, k: w['user'], 'account': w['account']})
        return {('uid' if k == 'user' else 'gid'): n, k: {0: 'root'}.get(n, ''), 'account': ''}
    def level(s, p):
        home = '/persist/accounts/' + s.S['acct']
        if not p or '/.' in p or '//' in p or p.startswith(('/persist/etc', '/run', '/proc', '/sys', '/dev', '/etc/shadow')): return 0
        rw = (['/home/rudolf/' + x for x in ('Documents', 'Pictures', 'Downloads', 'Games')] + ['/media'] + ([home] if s.S['acct'] else []))
        return 2 if any(p == r or p.startswith(r + '/') for r in rw) else 1 if any(p == r or p.startswith(r + '/') for r in ('/usr', '/etc', '/opt')) else 0
    def set_up(s, p): return p in ['/media', '/persist/accounts/' + s.S['acct']] + ['/home/rudolf/' + x for x in ('Documents', 'Pictures', 'Downloads', 'Games')]
    def look(s, p):
        """(status, error) or the file with its "change" and "why" (fsp_open)"""
        if not s.level(p): return (403, NOTPLACE)
        f = s.S['files'].get(p)
        if not f: return (404, W['gone'])
        f = dict({'uid': s.S['uid'], 'gid': s.S['uid'], 'mode': 0o755 if f.get('dir') else 0o644, 'links': 1, 'kind': 'reg', 'fs': 'ext4'}, **f); f.update(change='no', perms=False, why=None)
        if f['kind'] == 'link': f['why'] = W['link']; return f
        if f['fs'] in NOFS: f['why'] = NOFS[f['fs']]; return f
        f['perms'] = True
        if s.level(p) < 2: f['why'] = W['system']
        elif f.get('ro'): f['why'] = W['rodrive']
        elif s.S['kind'] != 1: f['why'] = W['guest' if s.S['kind'] == 2 else 'nobody']
        elif s.set_up(p): f['why'] = W['set']
        elif f['kind'] != 'reg': f['why'] = W['kind']
        elif f['uid'] == s.S['uid']: f['change'] = 'own'
        elif not f.get('dir') and f['links'] > 1: f['why'] = W['hard']
        else: f['change'] = 'admin'
        return f
    def answer(s, p, f):
        o = {'ok': True, 'path': p, 'dir': bool(f.get('dir')), 'link': f['kind'] == 'link', 'perms': f['perms']}; me = s.S['uid']; mine = [me, 1000]
        if f['perms']:
            m = f['mode']; b = (m >> 6 if f['uid'] == me else m >> 3 if f['gid'] in mine else m) & 7
            o.update(mode='%04o' % m, owner=s.named(f['uid'], 'user'), group=s.named(f['gid'], 'group'), mine=f['uid'] == me, you={'read': bool(b & 4), 'write': bool(b & 2) and not f.get('ro'), 'run': bool(b & 1)})
        o['change'] = f['change']
        if f['why']: o['why'] = f['why']
        if f['change'] != 'no':
            o['owners'] = [{'user': w['user'], 'account': w['account']} for w in s.who()]
            o['groups'] = [{'group': w['user'], 'account': w['account'], 'own': f['change'] == 'own' and w['uid'] in mine} for w in s.who()]
        return 200, o
    def handle(s, method, what, query, body):
        """(status, answer) for test/fsperm and fs/perm, else None"""
        with LOCK:
            if what == 'test/fsperm':
                if method == 'POST':
                    for k, v in json.loads(body or b'{}').items(): s.S[k] = {**s.S['files'], **v} if k == 'files' else v
                return 200, dict(s.S, ok=True, calls=s.calls, refuse=s.S['refuse'])
            if what != 'fs/perm': return None
            p = (parse_qs(query).get('path') or [''])[0]; b = None
            if method == 'POST':
                try: b = json.loads(body)
                except ValueError: b = None
            s.calls.append([method, p, b]); err = lambda c, m, **k: (c, dict({'ok': False, 'error': m}, **k))
            want = {}
            if method == 'POST':
                if not isinstance(b, dict) or not any(k in b for k in ('mode', 'owner', 'group')): return err(400, BODY)
                if 'mode' in b:
                    d = b['mode'][1:] if len(b['mode']) == 4 and b['mode'][0] == '0' else b['mode']
                    if len(d) != 3 or d.strip('01234567'): return err(400, 'mode: three digits, 0 to 7 each (read 4, write 2, run 1, for the owner, the group and everyone)')
                    want['mode'] = int(d, 8)
                for k, n, m in (('owner', 'uid', 'owner: an account of this computer'), ('group', 'gid', 'group: an account of this computer, or rudolf (every account)')):
                    if k in b:
                        w = [x['uid'] for x in s.who() if x['user'] == b[k]]
                        if not w: return err(400, m)
                        want[n] = w[0]
            f = s.look(p)
            if isinstance(f, tuple): return err(*f)
            if method != 'POST': return s.answer(p, f)
            if f['change'] == 'no': return err(403 if s.S['kind'] != 1 or (f['perms'] and s.level(p) < 2) else 409, f['why'])
            own = f['change'] == 'own' and want.get('uid', f['uid']) == f['uid'] and (want.get('gid', f['gid']) == f['gid'] or want['gid'] in (s.S['uid'], 1000))
            if not own:
                if not f.get('dir') and f['links'] > 1: return err(409, W['hardown'])
                given = bool(b.get('n') and b.get('p'))
                if given and s.S['refuse']: return err(s.S['refuse'][0], s.S['refuse'][1], prompt='admin')
                if not given or [b['n'], b['p']] != list(s.S['admin']):
                    return err(403, W['admin'] if not given else 'Wrong password.' if b['n'] == s.S['admin'][0] else 'only an administrator can do this', prompt='admin')
            e = s.S['files'][p]; keep = f['mode'] & 0o7000 if f.get('dir') else 0
            e.update(uid=want.get('uid', f['uid']), gid=want.get('gid', f['gid']), mode=want.get('mode', f['mode'] & 0o777) | keep)
            return s.answer(p, s.look(p))
