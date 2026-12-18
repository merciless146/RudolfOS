# 1.6.4 (docs/plan-1.6.4.md Part 20, item 4): a stand-in for rudolfd's POST fs/watch, for the page's tests (fswatch164_t.js in Chromium, on Lite
# and on Native): it answers as iso/sys/rudolfd-fswatch.inc does, with its words and its lines (fswatch164_t.js checks that each of them is
# still in the .inc): a stream of JSON lines that stays open (ready, changed, gone, end), at most 3 streams on the computer (429), a folder a
# line in the body, a refused folder in "ready"'s "refused" (or the request's error when none is left), "remote" for a share's or a phone's.
# The real request has its own host test, fswatch164_t.sh.
# What there is: a drive's files, only said to be there ("files" {path: {dir, size, mtime}}), and the accounts' homes on the disk
# (/persist/accounts/ID/... is HOME/ID/..., same_rd.py's DIR/dh, which its home/tree reads). The test changes them through POST test/fswatch
# (JSON), as a Linux app would, and the streams watching their folders are told, as rudolfd tells them:
#   {"put": {path: {dir, size, mtime, data}}}  made or saved (a home's file written with "data"; "quiet": true, nothing told: another computer's
#   change on a share)   {"del": [path]}  deleted
#   {"move": [from, to]}   {"unmount": prefix}   {"send": line, "to": id|"all"}  a line of the test's own   {"drop": id|"all"}  ended
#   without an "end" line (rudolfd started again)   {"slots": n}  streams the computer allows   {"deny": [path]}  never this account's
#   {"remote": [prefix]}   {"fail": [status, words]}  the next request answered so
# GET test/fswatch: {"calls": [{"id", "folders", "grant", "status", "open", "closed"}], "open": [id], "lines": {id: [line]}}.
import json, os, queue, select, shutil, socket, threading, time
from urllib.parse import parse_qs
LOCK = threading.RLock()   # (err() is called with it held)
W = {'busy': 'too many windows are watching folders: this one shows changes when it is read again', 'notplace': 'not a place this account can reach',
     'nofolder': 'no such folder', 'body': 'a folder a line, in the body', 'many': 'too many folders at once'}
WHY = ['deleted', 'moved', 'unmounted', 'refused']
ENDS = ['session', 'released', 'locked', 'again', 'gone', 'error']
def words():
    """every word of rudolfd's it can say (the test looks for each in rudolfd-fswatch.inc)"""
    return [*W.values(), *['"%s"' % x for x in WHY + ENDS], '"ready"', '"changed"', '"gone"', '"end"', '"refused"', '"remote"', '"all"', 'application/x-ndjson']
class FsWatch:
    def __init__(s, home=None):
        s.home = home; s.S = {'files': {}, 'slots': 3, 'deny': [], 'remote': [], 'fail': None}; s.calls = []; s.q = {}; s.lines = {}; s.n = 0
    # ---- what there is
    def disk(s, p):
        if s.home and p.startswith('/persist/accounts/'):
            r = os.path.normpath(os.path.join(s.home, p[len('/persist/accounts/'):]))
            return r if (r + '/').startswith(os.path.normpath(s.home) + '/') else None
        return None
    def isdir(s, p):
        d = s.disk(p)
        if d is not None: return os.path.isdir(d)
        f = s.S['files'].get(p); return bool(f and f.get('dir'))
    def items(s, p):
        return [{'name': q[len(p) + 1:], 'dir': bool(f.get('dir')), 'size': 0 if f.get('dir') else f.get('size', 2048), 'mtime': f.get('mtime', 1.75e12)}
                for q, f in sorted(s.S['files'].items()) if q.startswith(p + '/') and '/' not in q[len(p) + 1:]]
    # ---- the streams
    def tell(s, line, only=None):
        for i, c in enumerate(s.calls):
            if c['status'] == 200 and c['closed'] is None and (only is None or i in only): s.q[i].put(line)
    def watching(s, p): return [i for i, c in enumerate(s.calls) if c['status'] == 200 and c['closed'] is None and p in c['live']]
    def changed(s, folder, name):
        for i in s.watching(folder): s.q[i].put({'changed': [{'path': folder, 'names': [name]}]})
    def gone(s, p, why, under=False):
        for i, c in enumerate(s.calls):
            if c['status'] != 200 or c['closed'] is not None: continue
            for f in list(c['live']):
                if f == p or (under and f.startswith(p + '/')):
                    c['live'].remove(f); s.q[i].put({'gone': f, 'why': why})
            if not c['live']: s.q[i].put({'end': 'gone'})
    def test(s, m, b):
        if m != 'POST':
            with LOCK: return 200, {'ok': True, 'calls': [{k: v for k, v in c.items() if k != 'live'} for c in s.calls], 'open': [i for i, c in enumerate(s.calls) if c['status'] == 200 and c['closed'] is None], 'lines': s.lines}
        o = json.loads(b or b'{}')
        with LOCK:
            for k in ('slots', 'deny', 'remote', 'fail'):
                if k in o: s.S[k] = o[k]
            for p, f in (o.get('put') or {}).items():
                d = s.disk(p)
                if d is not None:
                    if f.get('dir'): os.makedirs(d, exist_ok=True)
                    else: os.makedirs(os.path.dirname(d), exist_ok=True); open(d, 'w').write(f.get('data', ''))
                else: s.S['files'][p] = {k: v for k, v in f.items() if k != 'data'}
                if not o.get('quiet'): s.changed(p.rsplit('/', 1)[0], p.rsplit('/', 1)[1])
            for p in o.get('del') or []:
                d = s.disk(p)
                if d is not None and os.path.isdir(d): shutil.rmtree(d)
                elif d is not None and os.path.exists(d): os.unlink(d)
                for q in [q for q in s.S['files'] if q == p or q.startswith(p + '/')]: del s.S['files'][q]
                s.gone(p, 'deleted', True); s.changed(p.rsplit('/', 1)[0], p.rsplit('/', 1)[1])
            if o.get('move'):
                a, z = o['move']
                for q in [q for q in s.S['files'] if q == a or q.startswith(a + '/')]: s.S['files'][z + q[len(a):]] = s.S['files'].pop(q)
                s.gone(a, 'moved', True); s.changed(a.rsplit('/', 1)[0], a.rsplit('/', 1)[1]); s.changed(z.rsplit('/', 1)[0], z.rsplit('/', 1)[1])
            if o.get('unmount'):
                p = o['unmount']
                for q in [q for q in s.S['files'] if q == p or q.startswith(p + '/')]: del s.S['files'][q]
                s.gone(p, 'unmounted', True)
            if o.get('send'):
                to = o.get('to', 'all'); s.tell(o['send'], None if to == 'all' else [to])
            if o.get('drop') is not None:
                to = o['drop']; s.tell(None, None if to == 'all' else [to])
        return 200, {'ok': True}
    def watch(s, h, q, b):
        """POST fs/watch, on the request's own handler h (BaseHTTPRequestHandler, HTTP/1.0): returns when the stream ends"""
        grant = (parse_qs(q).get('grant') or [''])[0]; body = (b or b'').decode('utf-8', 'replace')
        folders = []
        for l in body.split('\n'):
            l = l.rstrip('\r')
            if l and l not in folders: folders.append(l)
        def err(code, words):
            with LOCK: s.calls.append({'id': len(s.calls), 'folders': folders, 'grant': grant, 'status': code, 'open': time.time(), 'closed': time.time(), 'live': []})
            b2 = json.dumps({'ok': False, 'error': words}).encode()
            try: h.send_response(code); h.send_header('content-type', 'application/json'); h.send_header('content-length', str(len(b2))); h.end_headers(); h.wfile.write(b2)
            except Exception: pass
        with LOCK:
            if s.S['fail']: c, w = s.S['fail']; s.S['fail'] = None; return err(c, w)
            if not folders: return err(400, W['body'])
            if len(folders) > 32: return err(400, W['many'])
            if len([c for c in s.calls if c['status'] == 200 and c['closed'] is None]) >= s.S['slots']: return err(429, W['busy'])
            ok, ref = [], []
            for p in folders:
                if any(p == d or p.startswith(d + '/') for d in s.S['deny']): ref.append({'path': p, 'code': 403, 'error': W['notplace']})
                elif not s.isdir(p): ref.append({'path': p, 'code': 404, 'error': W['nofolder']})
                else: ok.append(dict({'path': p}, **({'remote': True} if any(p == r or p.startswith(r + '/') for r in s.S['remote']) else {})))
            if not ok: return err(ref[0]['code'], ref[0]['error'])
            i = len(s.calls); s.calls.append({'id': i, 'folders': folders, 'grant': grant, 'status': 200, 'open': time.time(), 'closed': None, 'live': [f['path'] for f in ok]})
            s.q[i] = queue.Queue(); s.lines[i] = []
        def put(o):
            s.lines[i].append(o); h.wfile.write((json.dumps(o) + '\n').encode()); h.wfile.flush()
        how = 'page'
        try:
            h.send_response(200); h.send_header('Content-Type', 'application/x-ndjson'); h.send_header('Cache-Control', 'no-store'); h.send_header('Connection', 'close'); h.end_headers()
            put({'ready': True, 'folders': ok, 'refused': ref})
            while True:
                try: o = s.q[i].get(timeout=0.15)
                except queue.Empty: o = 0
                if o is None: how = 'dropped'; break
                if o: put(o)
                if o and 'end' in o: how = 'end:' + o['end']; break
                r, _, _ = select.select([h.connection], [], [], 0)
                if r:
                    try:
                        if not h.connection.recv(1, socket.MSG_PEEK): break
                    except OSError: break
        except Exception: pass
        with LOCK: s.calls[i]['closed'] = time.time(); s.calls[i]['how'] = how
        try: h.connection.shutdown(socket.SHUT_RDWR)
        except OSError: pass
