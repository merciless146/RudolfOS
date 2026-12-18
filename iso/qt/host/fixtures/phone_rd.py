# 1.6.4 (docs/plan-1.6.4.md Part 20, item 6): a stand-in for rudolfd's phones requests, for the page's tests (phone164_t.js in Chromium, on
# Lite and on Native): GET phones, POST phones/open and phones/close answered as iso/sys/rudolfd-phone.inc does, in its order and with its
# words (phone164_t.js checks that each of them is still in the .inc), and fs/list, fs/tree, fs/trash and fs/delete on an opened phone's
# folder, whose files are only said to be there. The real requests have their own host tests, phone164_t.sh and phone164_q.py.
# The test sets what there is (POST test/phone, JSON laid over what it has):
#   "phones" [{dev, name, id, kind: phone|camera, how: mtp|ptp, ask (its own question asked first), write, fail (why it cannot be opened),
#   total, free, storages}] plugged in; "signed" (someone signed in), "locked" (the screen), "busy" [dev] (a file on it open: Close refused),
#   "full" (four open already: open refused), "set" {dev: {state, why}} (what the phone answered: the drives helper's record),
#   "files" {path: {dir, size}} (a phone's files), "unplug" [dev], "reset": true.
# GET test/phone gives it back with "calls": [method, request, query].
import json, threading
from urllib.parse import parse_qs
LOCK = threading.RLock()
W = {'nobody': 'sign in to open a phone', 'locked': 'the screen is locked', 'busy': 'a file on it is still open', 'gone': 'it is not plugged in any more',
     'many': 'too many phones are open: close one first', 'closed': 'safe to remove', 'dev': "dev: a phone's number"}
TRASH = 'a phone has no Trash: what is deleted is gone for good'   # (rudolfd-trash.inc's, for fs/trash on a phone)
def words():
    """every sentence of rudolfd-phone.inc's it can say, and the lines' names"""
    return list(W.values()) + ['"locked"', '"phones"', '"storages"', '"write"', '"allow"', '"opening"', '"ready"', '"failed"', '"closed"', '"why"']
def q1(q, k):
    v = parse_qs(q, keep_blank_values=True).get(k); return v[0] if v else None
class Phones:
    def __init__(s): s.reset(); s.calls = []
    def reset(s): s.S = {'phones': [], 'signed': True, 'locked': False, 'busy': [], 'full': False, 'files': {}}; s.st = {}
    def path(s, p): return '/media/phone-' + ''.join(c if c.isalnum() else '-' for c in p['name'])
    def find(s, dev): return next((p for p in s.S['phones'] if p['dev'] == dev), None)
    def top_of(s, path):
        for p in s.S['phones']:
            t = s.path(p)
            if (path == t or path.startswith(t + '/')) and p['dev'] in s.st: return t
        return None
    def json(s, p):
        o = {'dev': p['dev'], 'name': p['name'], 'id': p.get('id', '18d1:4ee1'), 'kind': p.get('kind', 'phone'), 'how': p.get('how', 'mtp')}
        st = s.st.get(p['dev'])
        o['state'] = st['state'] if st else 'closed'
        if o['state'] == 'failed': o['why'] = st.get('why', '')
        if st and st['state'] != 'failed' or st and st.get('mine'):
            o.update(path=s.path(p), write=st['state'] == 'ready' and p.get('write', True) is not False, storages=p.get('storages', ['Internal shared storage']) if st['state'] == 'ready' else [])
            if st['state'] == 'ready' and p.get('total'): o.update(total=p['total'], free=p.get('free', 0))
        return o
    def test(s, m, b):
        if m != 'POST':
            with LOCK: return 200, dict(s.S, ok=True, st=s.st, calls=s.calls)
        o = json.loads(b or b'{}')
        with LOCK:
            if o.get('reset'): s.reset(); s.calls = []
            for k in ('phones', 'signed', 'locked', 'busy', 'full'):
                if k in o: s.S[k] = o[k]
            for p, f in (o.get('files') or {}).items(): s.S['files'][p] = f
            for d, v in (o.get('set') or {}).items(): s.st[d] = dict(s.st.get(d, {}), **v)
            for d in o.get('unplug') or []: s.S['phones'] = [p for p in s.S['phones'] if p['dev'] != d]; s.st.pop(d, None)
        return 200, {'ok': True}
    def handle(s, m, w, q, b):
        with LOCK:
            s.calls.append([m, w, q])
            if w == 'phones':
                if m == 'POST': return 405, {'ok': False, 'error': 'GET'}
                return 200, {'ok': True, 'locked': s.S['locked'], 'phones': [s.json(p) for p in s.S['phones']]}
            if w in ('phones/open', 'phones/close'):
                dev = q1(q, 'dev') or ''
                if not dev or len(dev) > 16: return 400, {'ok': False, 'error': W['dev']}
                if not s.S['signed']: return 403, {'ok': False, 'error': W['nobody']}
                if w == 'phones/open':
                    if s.S['locked']: return 423, {'ok': False, 'error': W['locked']}
                    p = s.find(dev)
                    if not p: return 404, {'ok': False, 'error': W['gone']}
                    if s.S['full']: return 409, {'ok': False, 'error': W['many']}
                    s.st[dev] = {'state': 'failed', 'why': p['fail'], 'mine': 0} if p.get('fail') else {'state': 'allow' if p.get('ask') else 'ready'}
                    return 200, {'ok': True, 'phone': s.json(p)}
                if dev in s.S['busy']: return 409, {'ok': False, 'error': W['busy']}
                s.st.pop(dev, None); return 200, {'ok': True, 'message': W['closed']}
            path = q1(q, 'path') or ''
            if w == 'fs/list':
                if not (path in [s.top_of(path)] or s.S['files'].get(path, {}).get('dir')): return 404, {'ok': False, 'error': 'no such folder'}
                st = s.st.get(next((p['dev'] for p in s.S['phones'] if s.path(p) == s.top_of(path)), ''), {})
                if st.get('state') != 'ready': return 200, {'ok': True, 'items': []}
                return 200, {'ok': True, 'items': [{'name': x[len(path) + 1:], 'dir': bool(f.get('dir')), 'size': 0 if f.get('dir') else f.get('size', 2048), 'mtime': 1.75e12} for x, f in sorted(s.S['files'].items()) if x.startswith(path + '/') and '/' not in x[len(path) + 1:]]}
            if w == 'fs/tree': return 200, {'ok': True, 'items': [{'p': x[len(path) + 1:], 'dir': bool(f.get('dir')), 'size': f.get('size', 2048)} for x, f in sorted(s.S['files'].items()) if x.startswith(path + '/')]}
            if w == 'fs/trash':
                if m == 'POST': return 409, {'ok': False, 'final': True, 'error': TRASH}
                return 200, {'ok': True, 'trash': False, 'final': True, 'why': TRASH}
            if w == 'fs/delete' and m == 'POST':
                if path not in s.S['files']: return 404, {'ok': False, 'error': 'not found'}
                del s.S['files'][path]; return 200, {'ok': True}
        return 404, {'ok': False, 'error': 'no such request'}
