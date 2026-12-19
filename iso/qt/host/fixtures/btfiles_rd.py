# 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): a stand-in for rudolfd's bt/files requests, for the page's tests (btfiles164_t.js in Chromium,
# on Lite and on Native): GET bt/files and bt/files/devices, POST bt/files/send, answer, cancel and receive answered as
# iso/sys/rudolfd-btfiles.inc does, in its order and with its words (btfiles164_t.js checks that each of them is still in the .inc); fs/read
# (with Range) and fs/delete of a received file in the account's home (DIR/dh/ACCT, as same_rd.py's home on the disk); GET bt, Settings ›
# Bluetooth's status, when no other stand-in gives it. The real requests have their own host tests, btfiles164_t.sh and btfiles164_q.py.
# The test sets what there is (POST test/btfiles, JSON laid over what it has):
#   "acct" (the account signed in: its home is DIR/dh/ACCT), "signed" (someone signed in), "guest" (it is Guest), "locked" (the screen), "bt" (Bluetooth on), "devices" [{mac, name, takes}] paired,
#   "recv" {on, why} (the drives helper's recv.state), "off" (this account turned receiving off), "busy" (three under way: 429),
#   "gone" [path] (not there any more: 404), "dirs" [path] (folders: 400), "other" (another account's folder: 403),
#   "offer" {id, mac, device, name, size, file} (a file offered: "asking"; file: its contents, put in Downloads at a yes, as the keeper does),
#   "set" {id: {...}} (a transfer's state, done, n...), "reset": true.
# GET test/btfiles gives it back with "calls": [method, request, query, body].
import json, os, random, threading, time
from urllib.parse import parse_qs
LOCK = threading.RLock()
W = {'mac': 'mac: a paired device', 'nobody': 'sign in to send a file', 'locked': 'the screen is locked', 'lines': 'a file a line, in the body (at most 32)',
     'other': "another account's files are not sent: copy them to your own folder first", 'gone': 'a file is not there any more',
     'dir': 'a folder cannot be sent by Bluetooth: make a ZIP file of it first', 'paired': 'that device is not paired, or takes no files by Bluetooth',
     'busy': 'three transfers are under way: wait for one to end', 'off': 'Bluetooth is off', 'get': 'GET', 'post': 'use POST', 'unknown': 'unknown Bluetooth request',
     'signed': 'nobody is signed in', 'on': 'on=1 or on=0', 'guest': 'Guest takes no files by Bluetooth', 'ans': 'id, and ok=1 or ok=0', 'id': "id: a transfer's",
     'late': 'it was already answered, or has run out of time', 'ended': 'it has already ended', 'answered': 'answered', 'stopped': 'stopped'}
def words():
    """every sentence of rudolfd-btfiles.inc's it can say, and the lines' names"""
    return list(W.values()) + ['"locked"', '"receive"', '"transfers"', '"devices"', '"takes"', '"why"', '"path"', 'in: asking, active, done', 'refused, cancelled', 'out: connecting, waiting']
def q1(q, k):
    v = parse_qs(q, keep_blank_values=True).get(k); return v[0] if v else None
DRIVE = '/media/btstick'   # (a USB stick's folder, its files only said to be there: File Explorer's pane the files are sent from)
class BtFiles:
    def __init__(s, dh): s.dh = dh; s.reset(); s.calls = []
    def reset(s):
        s.S = {'signed': True, 'guest': False, 'locked': False, 'bt': True, 'off': False, 'busy': False, 'gone': [], 'dirs': [], 'other': False, 'recv': {'on': True, 'why': ''},
               'devices': [{'mac': 'AA:BB:CC:DD:EE:01', 'name': 'Pixel 8', 'takes': True}, {'mac': 'AA:BB:CC:DD:EE:02', 'name': 'Headphones', 'takes': False}]}
        s.T = []; s.files = {}; s.drive = {DRIVE: {'dir': 1}, DRIVE + '/a.txt': {'size': 2048}, DRIVE + '/b.jpg': {'size': 300000}, DRIVE + '/pics': {'dir': 1}}
    def disk(s, p):
        """a path of the account's home (/persist/accounts/ACCT/...) in DIR/dh, or None"""
        if not p.startswith('/persist/accounts/'): return None
        f = os.path.normpath(os.path.join(s.dh, p[len('/persist/accounts/'):]))
        return f if (f + os.sep).startswith(os.path.normpath(s.dh) + os.sep) else None
    def find(s, i): return next((t for t in s.T if t['id'] == i), None)
    def test(s, m, b):
        if m != 'POST':
            with LOCK: return 200, dict(s.S, ok=True, transfers=s.T, calls=s.calls)
        o = json.loads(b or b'{}')
        with LOCK:
            if o.get('reset'): s.reset(); s.calls = []
            for k in ('acct', 'signed', 'guest', 'locked', 'bt', 'off', 'busy', 'gone', 'dirs', 'other', 'recv', 'devices'):
                if k in o: s.S[k] = o[k]
            f = o.get('offer')
            if f:
                t = {'id': f.get('id') or '%08x' % random.getrandbits(32), 'dir': 'in', 'mac': f.get('mac', 'AA:BB:CC:DD:EE:01'), 'device': f.get('device', 'Pixel 8'), 'name': f['name'],
                     'size': f.get('size', len(f.get('file', ''))), 'done': 0, 'n': 1, 'of': 1, 'state': 'asking', 'why': '', 'path': '', 't': f.get('t', time.time() * 1000)}
                s.T.insert(0, t); s.files[t['id']] = f.get('file', '')
            for i, v in (o.get('set') or {}).items():
                t = s.find(i)
                if t: t.update(v)
        return 200, {'ok': True}
    def json(s):
        r = s.S['recv']; on = bool(r.get('on')); why = r.get('why') or 'bluetooth'
        if not s.S['signed'] or s.S['guest']: on, why = False, 'nobody'
        elif s.S['off']: on, why = False, 'off'
        return {'ok': True, 'locked': s.S['locked'], 'receive': {'on': on, 'why': '' if on else why}, 'transfers': sorted(s.T, key=lambda t: -t['t'])}
    def handle(s, m, w, q, b):
        with LOCK:
            s.calls.append([m, w, q, (b or b'').decode('utf-8', 'replace')])
            if w == 'bt': return 200, {'ok': True, 'adapter': True, 'running': True, 'powered': s.S['bt'], 'discovering': False, 'visible': False, 'name': 'Rudolf OS', 'devices': [dict(d, paired=True, connected=False, icon='phone' if d['takes'] else 'audio-headphones') for d in s.S['devices']]}
            if w in ('fs/list', 'fs/tree') and (q1(q, 'path') or '').startswith(DRIVE):
                d = q1(q, 'path'); F = s.drive
                if not F.get(d, {}).get('dir'): return 404, {'ok': False, 'error': 'no such folder'}
                if w == 'fs/tree': return 200, {'ok': True, 'items': [{'p': x[len(d) + 1:], 'dir': bool(f.get('dir')), 'size': f.get('size', 0)} for x, f in sorted(F.items()) if x.startswith(d + '/')]}
                return 200, {'ok': True, 'items': [{'name': x[len(d) + 1:], 'dir': bool(f.get('dir')), 'size': 0 if f.get('dir') else f.get('size', 2048), 'mtime': 1.75e12} for x, f in sorted(F.items()) if x.startswith(d + '/') and '/' not in x[len(d) + 1:]]}
            if w in ('fs/read', 'fs/delete'):
                f = s.disk(q1(q, 'path') or '')
                if not f or not os.path.isfile(f): return 404, {'ok': False, 'error': 'not found'}
                if w == 'fs/delete':
                    if m != 'POST': return 405, {'ok': False, 'error': 'use POST'}
                    os.unlink(f); return 200, {'ok': True, 'message': 'deleted'}
                return 'raw', open(f, 'rb').read()
            what = w[9:] if w.startswith('bt/files/') else '' if w == 'bt/files' else None
            if what is None: return 404, {'ok': False, 'error': W['unknown']}
            if not what or what == 'devices':
                if m == 'POST': return 405, {'ok': False, 'error': W['get']}
                if not what: return 200, s.json()
                return 200, {'ok': True, 'devices': s.S['devices']}
            if what not in ('send', 'answer', 'cancel', 'receive'): return 404, {'ok': False, 'error': W['unknown']}
            if m != 'POST': return 405, {'ok': False, 'error': W['post']}
            if what == 'send':
                mac = q1(q, 'mac') or ''
                if len(mac) != 17 or mac.count(':') != 5: return 400, {'ok': False, 'error': W['mac']}
                if not s.S['signed']: return 403, {'ok': False, 'error': W['nobody']}
                if s.S['locked']: return 423, {'ok': False, 'error': W['locked']}
                ps = []
                for l in (b or b'').decode('utf-8', 'replace').split('\n'):
                    l = l.rstrip('\r')
                    if l and l not in ps: ps.append(l)
                if not ps or len(ps) > 32: return 400, {'ok': False, 'error': W['lines']}
                if s.S['other']: return 403, {'ok': False, 'error': W['other']}
                for p in ps:
                    f = s.disk(p)
                    if p in s.S['gone'] or (f is not None and not os.path.exists(f)): return 404, {'ok': False, 'error': W['gone']}
                    if p in s.S['dirs'] or (f is not None and os.path.isdir(f)): return 400, {'ok': False, 'error': W['dir']}
                d = next((d for d in s.S['devices'] if d['mac'] == mac and d['takes']), None)
                if not d: return 404, {'ok': False, 'error': W['paired']}
                if not s.S['bt']: return 409, {'ok': False, 'error': W['off']}
                if s.S['busy']: return 429, {'ok': False, 'error': W['busy']}
                i = '%08x' % random.getrandbits(32); f0 = s.disk(ps[0])
                s.T.insert(0, {'id': i, 'dir': 'out', 'mac': mac, 'device': d['name'], 'name': ps[0].split('/')[-1], 'size': os.path.getsize(f0) if f0 and os.path.isfile(f0) else 2048,
                               'done': 0, 'n': 1, 'of': len(ps), 'state': 'connecting', 'why': '', 'path': '', 't': time.time() * 1000})
                return 200, {'ok': True, 'id': i}
            if not s.S['signed']: return 403, {'ok': False, 'error': W['signed']}
            if what == 'receive':
                on = q1(q, 'on')
                if on not in ('1', '0'): return 400, {'ok': False, 'error': W['on']}
                if s.S['guest']: return 403, {'ok': False, 'error': W['guest']}
                s.S['off'] = on == '0'; return 200, {'ok': True, 'message': 'on' if on == '1' else 'off'}
            i = q1(q, 'id') or ''; ok = q1(q, 'ok') if what == 'answer' else '1'
            if len(i) != 8 or any(c not in '0123456789abcdef' for c in i) or ok not in ('1', '0'): return 400, {'ok': False, 'error': W['ans'] if what == 'answer' else W['id']}
            if s.S['locked']: return 423, {'ok': False, 'error': W['locked']}
            t = s.find(i)
            if what == 'answer':
                if not t or t['dir'] != 'in' or t['state'] != 'asking': return 409, {'ok': False, 'error': W['late']}
                if ok == '0': t['state'] = 'refused'
                else:   # (the keeper: it comes, then it is linked into the account's Downloads, under a free name)
                    t['state'] = 'active'
                    acct = s.S.get('acct')
                    if acct:
                        d = os.path.join(s.dh, acct, 'Downloads'); os.makedirs(d, exist_ok=True); n = t['name']; k = 2
                        while os.path.exists(os.path.join(d, n)): b0, e0 = os.path.splitext(t['name']); n = '%s (%d)%s' % (b0, k, e0); k += 1
                        open(os.path.join(d, n), 'w').write(s.files.get(i, '')); t['path'] = '/persist/accounts/%s/Downloads/%s' % (acct, n)
                return 200, {'ok': True, 'message': W['answered']}
            if not t or t['state'] in ('done', 'failed', 'cancelled', 'refused'): return 409, {'ok': False, 'error': W['ended']}
            t['state'] = 'cancelled'; return 200, {'ok': True, 'message': W['stopped']}
