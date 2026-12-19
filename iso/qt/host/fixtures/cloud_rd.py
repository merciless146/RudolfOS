# 1.6.4 (docs/plan-1.6.4.md Part 20, item 8): a stand-in for rudolfd's cloud requests, for the page's tests (cloud164_t.js in Chromium, on
# Lite and on Native): GET cloud, POST cloud/add, POST cloud/login and GET cloud/login?poll=, POST cloud/open, cloud/close and cloud/remove
# answered as iso/sys/rudolfd-cloud.inc does, in its order and with its words (cloud164_t.js checks that each of them is still in the .inc),
# and fs/list, fs/tree, fs/trash and fs/delete in an opened cloud's folder, whose files are only said to be there. The real requests have
# their own host test, cloud164_t.sh (a WebDAV server and Nextcloud's sign-in on the runner).
# The test sets what there is (POST test/cloud, JSON laid over what it has):
#   "who" account|guest|nobody; "clouds" [{id, kind, name, server, url, user}] (the account's list); "set" {id: {state, why, write}}
#   (what rudolf-davfs said: the drives helper's record); "busy" [id] (a file in it open: Close refused); "full" (open refused: too many);
#   "servers" {url: {password, why}} (what a WebDAV address answers: the password it takes, or why it refuses); "nextcloud" {server:
#   why} (a server's sign-in refused); "granted" (the sign-in in the browser said yes); "expired" (the sign-in took too long);
#   "files" {path: {dir, size}}; "reset": true.
# GET test/cloud gives it back with "calls": [method, request, query, body].
import json, threading, hashlib
from urllib.parse import parse_qs
LOCK = threading.RLock()
# (rudolfd-cloud.inc's own sentences; {h}: the server, as cloud_host gives it)
W = {'guest': 'Guest keeps no clouds: sign in to an account', 'nobody': 'sign in to an account to use a cloud', 'busy': 'a file in it is still open',
     'many': 'too many clouds are open: close one first', 'none': 'this account has no such cloud', 'closed': 'closed', 'removed': 'removed',
     'lines': 'the name and the password: a line each', 'url': 'url: the folder\'s address, https://...', 'nurl': "url: the Nextcloud server's address",
     'name': 'name: at most 60 letters, no /', 'id': 'id: which cloud?'}
WHY = {'password': (401, 'The name or password is not right.'), 'denied': (403, '{h} does not let this name in.'),
       'notfound': (404, '{h} has no folder at that address.'),
       'notdav': (422, "That address on {h} is not a WebDAV folder. Nextcloud's and ownCloud's end in /remote.php/dav/files/NAME/; a NAS box's is in its file services settings."),
       'notnextcloud': (404, '{h} is not a Nextcloud server (it has no Nextcloud sign-in).'),
       'noanswer': (504, '{h} does not answer. Is the address right, and is this computer on the internet?'),
       'certificate': (502, "{h}'s certificate is not one this computer trusts (out of date, for another name, or made by the server itself), so nothing was sent to it."),
       'http': (400, 'Use an address that starts with https://: a password sent over plain http can be read by anyone on the way.'),
       'expired': (410, 'The sign-in took too long: start it again.')}
TRASH = 'a cloud has no Trash here: what is deleted is gone for good (a Nextcloud keeps its own Deleted files, on its website)'   # (rudolfd-trash.inc's)
def words():
    """every sentence of rudolfd-cloud.inc's it can say (WHY's with {h} as %s), and the lines' names"""
    return list(W.values()) + [w.replace('{h}', '%s') for c, w in WHY.values()] + ['"who"', '"clouds"', '"opening"', '"ready"', '"offline"', '"failed"', '"closed"', '"login"', '"poll"', '"done"']
def q1(q, k):
    v = parse_qs(q, keep_blank_values=True).get(k); return v[0] if v else None
def host(u):
    if not u.startswith('https://'): return 'the server'
    h = u[8:].split('/')[0].split('?')[0].lower(); return h[:-4] if h.endswith(':443') else h
def err(why, url):
    c, m = WHY[why]; return c, {'ok': False, 'error': m.replace('{h}', host(url)), 'why': why}
class Clouds:
    def __init__(s): s.reset(); s.calls = []
    def reset(s): s.S = {'who': 'account', 'clouds': [], 'busy': [], 'full': False, 'servers': {}, 'nextcloud': {}, 'granted': False, 'expired': False, 'files': {}}; s.st = {}; s.logins = {}
    def path(s, c): return '/media/cloud-' + ''.join(ch if ch.isalnum() else '-' for ch in c['name'])
    def find(s, i): return next((c for c in s.S['clouds'] if c['id'] == i), None)
    def top_of(s, path):
        for c in s.S['clouds']:
            t = s.path(c)
            if (path == t or path.startswith(t + '/')) and s.st.get(c['id'], {}).get('state') in ('opening', 'ready', 'offline'): return t
        return None
    def json(s, c):
        o = {k: c[k] for k in ('id', 'kind', 'name', 'server', 'user')}; st = s.st.get(c['id'])
        o['state'] = st['state'] if st else 'closed'
        if o['state'] in ('failed', 'offline'): o['why'] = st.get('why', '')
        if st and o['state'] != 'failed':
            o.update(path=s.path(c), write=o['state'] == 'ready' and st.get('write', True) is not False)
            if st.get('total'): o.update(total=st['total'], free=st.get('free', 0))
        return o
    def cid(s, kind, url, user): return hashlib.sha256(('%s|%s|%s' % (kind, url, user)).encode()).hexdigest()[:16]
    def added(s, c):
        s.S['clouds'] = [x for x in s.S['clouds'] if x['id'] != c['id']] + [c]; return 200, {'ok': True, 'done': True, 'cloud': s.json(c)}
    def test(s, m, b):
        if m != 'POST':
            with LOCK: return 200, dict(s.S, ok=True, st=s.st, calls=s.calls)
        o = json.loads(b or b'{}')
        with LOCK:
            if o.get('reset'): s.reset(); s.calls = []
            for k in ('who', 'clouds', 'busy', 'full', 'servers', 'nextcloud', 'granted', 'expired'):
                if k in o: s.S[k] = o[k]
            for p, f in (o.get('files') or {}).items(): s.S['files'][p] = f
            for d, v in (o.get('set') or {}).items():
                if v is None: s.st.pop(d, None)
                else: s.st[d] = dict(s.st.get(d, {}), **v)
        return 200, {'ok': True}
    def handle(s, m, w, q, b):
        with LOCK:
            s.calls.append([m, w, q, (b or b'').decode('utf-8', 'replace')])
            if w == 'cloud':
                if m == 'POST': return 405, {'ok': False, 'error': 'use GET'}
                return 200, {'ok': True, 'who': s.S['who'], 'clouds': [s.json(c) for c in s.S['clouds']] if s.S['who'] == 'account' else []}
            if w.startswith('cloud/'):
                a = w[6:]
                if a not in ('add', 'login', 'open', 'close', 'remove'): return 404, {'ok': False, 'error': 'unknown cloud request'}
                if m != 'POST' and a != 'login': return 405, {'ok': False, 'error': 'use POST'}
                if s.S['who'] != 'account': return 403, {'ok': False, 'error': W['guest'] if s.S['who'] == 'guest' else W['nobody']}
                if a == 'add':
                    url = q1(q, 'url') or ''
                    if url.startswith('http://'): return err('http', url)
                    if not url.startswith('https://') or len(url) < 9: return 400, {'ok': False, 'error': W['url']}
                    if not url.endswith('/'): url += '/'
                    ln = (b or b'').decode().split('\n')
                    if len(ln) < 2 or not ln[0] or not ln[1]: return 400, {'ok': False, 'error': W['lines']}
                    name = q1(q, 'name') or host(url)[:60]
                    if len(name) > 60 or '/' in name: return 400, {'ok': False, 'error': W['name']}
                    sv = s.S['servers'].get(url, {'why': 'noanswer'})
                    if sv.get('why'): return err(sv['why'], url)
                    if ln[1] != sv.get('password'): return err('password', url)
                    return s.added({'id': s.cid('webdav', url, ln[0]), 'kind': 'webdav', 'name': name, 'server': url, 'url': url, 'user': ln[0]})
                if a == 'login' and m == 'POST':
                    u = q1(q, 'url') or ''; srv = ('https://' if not u.startswith(('https://', 'http://')) else '') + u
                    if srv.startswith('http://'): return err('http', srv)
                    if not srv.endswith('/'): srv += '/'
                    if len(srv) < 9 or '?' in srv: return 400, {'ok': False, 'error': W['nurl']}
                    nm = q1(q, 'name') or ''
                    if len(nm) > 60 or '/' in nm: return 400, {'ok': False, 'error': W['name']}
                    why = s.S['nextcloud'].get(srv)
                    if why: return err(why, srv)
                    p = hashlib.md5((srv + str(len(s.logins))).encode()).hexdigest(); s.logins[p] = (srv, nm)
                    return 200, {'ok': True, 'login': srv + 'index.php/login/v2/flow/abc123', 'poll': p}
                if a == 'login':
                    p = q1(q, 'poll') or ''
                    if len(p) != 32: return 400, {'ok': False, 'error': 'poll: the sign-in\'s number'}
                    if p not in s.logins or s.S['expired']: return err('expired', '')
                    if not s.S['granted']: return 200, {'ok': True, 'done': False}
                    srv, nm = s.logins.pop(p); url = srv + 'remote.php/dav/files/ann/'
                    return s.added({'id': s.cid('nextcloud', url, 'ann'), 'kind': 'nextcloud', 'name': nm or host(srv)[:60], 'server': srv, 'url': url, 'user': 'ann'})
                i = q1(q, 'id') or ''
                if len(i) != 16: return 400, {'ok': False, 'error': W['id']}
                c = s.find(i)
                if not c: return 404, {'ok': False, 'error': W['none']}
                if a in ('close', 'remove'):
                    if i in s.S['busy']: return 409, {'ok': False, 'error': W['busy']}
                    s.st.pop(i, None)
                    if a == 'close': return 200, {'ok': True, 'message': W['closed']}
                    s.S['clouds'] = [x for x in s.S['clouds'] if x['id'] != i]; return 200, {'ok': True, 'message': W['removed']}
                if s.S['full']: return 409, {'ok': False, 'error': W['many']}
                s.st[i] = {'state': 'opening'}; return 200, {'ok': True, 'cloud': s.json(c)}
            path = q1(q, 'path') or ''
            top = s.top_of(path)
            if w == 'fs/list':
                if not (path == top or s.S['files'].get(path, {}).get('dir')): return 404, {'ok': False, 'error': 'no such folder'}
                return 200, {'ok': True, 'items': [{'name': x[len(path) + 1:], 'dir': bool(f.get('dir')), 'size': 0 if f.get('dir') else f.get('size', 2048), 'mtime': 1.75e12} for x, f in sorted(s.S['files'].items()) if x.startswith(path + '/') and '/' not in x[len(path) + 1:]]}
            if w == 'fs/tree': return 200, {'ok': True, 'items': [{'p': x[len(path) + 1:], 'dir': bool(f.get('dir')), 'size': f.get('size', 2048)} for x, f in sorted(s.S['files'].items()) if x.startswith(path + '/')]}
            if w == 'fs/trash':
                if m == 'POST': return 409, {'ok': False, 'final': True, 'error': TRASH}
                return 200, {'ok': True, 'trash': False, 'final': True, 'why': TRASH}
            if w == 'fs/delete' and m == 'POST':
                if path not in s.S['files']: return 404, {'ok': False, 'error': 'not found'}
                del s.S['files'][path]; return 200, {'ok': True}
        return 404, {'ok': False, 'error': 'no such request'}
