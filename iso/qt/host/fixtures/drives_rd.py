# 1.6.4 (docs/plan-1.6.4.md Part 20, "Dual boot and other drives"; track DP): a stand-in for what the page asks of rudolfd to open a
# drive, for drvopen164_t.js (Chromium), drvopen164_ci.py (Lite) and iso/qt/native/drvopen164_t.js (Native), answered as rudolfd answers:
#   GET disks (rudolfd.c api_disks with rudolfd-fsuser.inc's fsu_disk_part_json: each partition's "internal", and from devplug's record
#   "readonly", "why", and for an internal one "mine");
#   POST mount?dev=X (rudolfd.c api_mount, rudolfd-fsuser.inc fsu_mount_internal): a USB drive or card mounted; an internal partition
#   403 {"ok":false,"error","prompt":"admin","internal":true} until the body is an administrator's {"n","p"} (desk_admin_check's
#   "Wrong password.", 429 "Too many failed attempts. Please wait %d seconds and try again." after three wrong ones); Guest 403 without
#   "prompt" ("Guest cannot open a drive inside this computer"); POST umount?dev=X; GET fs/list in an open drive.
#   Copy to another drive's fs/xcopy and job, Bring your files' bring/* and the stick's fs/write are answered ok, their bodies kept.
# (1.6.4 Part 20, track DO) a disk with "system" (Rudolf OS's own): a partition of it without "opens" is refused before any prompt
# with devplug's words, as rudolfd-fsuser.inc's fsu_mount_internal refuses it.
# The test sets what there is (POST test/drives, JSON laid over what it has): "disks" (as GET disks, without "mount"), "internal" [dev],
# "readonly" {dev: why}, "admin" [name, password], "who" ("account" or "guest"), "files" {dev: [{name, dir, size, mtime}]}, "reset".
# GET test/drives gives it back with "calls": [method, request, query, body] (a password in a body is kept as "***" and its presence).
import json, threading
from urllib.parse import parse_qs
LOCK = threading.RLock()
NEED = "a drive inside this computer (Windows', or another disk) opens after the administrator prompt"
GUEST = 'Guest cannot open a drive inside this computer'
OWN = "this is Rudolf OS's own disk"   # (1.6.4 Part 20, track DO: devplug's words, as rudolfd-fsuser.inc says them before any prompt)
WRONG = 'Wrong password.'
WAIT = 'Too many failed attempts. Please wait %d seconds and try again.'
# (the words of rudolfd's answers this stand-in gives; the tests check each is still in the file it names)
WORDS = {'rudolfd-fsuser.inc': [NEED, GUEST, OWN, '",\\"opens\\":true"', '"prompt\\":\\"admin\\",\\"internal\\":true}', '",\\"internal\\":%s"', '",\\"readonly\\":%s"', '",\\"why\\":"', '",\\"mine\\":%s"'],
         'rudolfd-desktop.inc': [WRONG, 'Too many failed attempts. Please wait %d seconds and try again.'], 'rudolfd.c': ['"bad device"']}
def q1(q, k):
    v = parse_qs(q, keep_blank_values=True).get(k); return v[0] if v else None
class Drives:
    def __init__(s): s.reset()
    def reset(s):
        s.S = {'disks': [], 'internal': [], 'readonly': {}, 'admin': ['Ann', ''], 'who': 'account', 'files': {}}; s.mounted = {}; s.fails = 0; s.calls = []; s.job = ''
    def test(s, m, b):
        if m != 'POST':
            with LOCK: return 200, dict(s.S, ok=True, calls=s.calls, mounted=s.mounted)
        o = json.loads(b or b'{}')
        with LOCK:
            if o.get('reset'): s.reset()
            for k in ('disks', 'internal', 'readonly', 'admin', 'who', 'files'):
                if k in o: s.S[k] = o[k]
            for d in o.get('close', []): s.mounted.pop(d, None)   # (devplug owner at a sign-out: the drive unmounted)
            for d in o.get('other', []): s.mounted[d] = 'other'   # (an internal drive open for another sign-in)
            if 'fails' in o: s.fails = o['fails']
        return 200, {'ok': True}
    def part(s, dev):
        for k in s.S['disks']:
            for p in k.get('partitions', []):
                if p.get('name') == dev: return k, p
        return None, None
    def disks(s):
        out = []
        for k in s.S['disks']:
            ps = []
            for p in k.get('partitions', []):
                x = dict(p); n = p.get('name', ''); x['mount'] = '/media/' + n if n in s.mounted else p.get('mount', '')
                x['internal'] = n in s.S['internal']
                if n in s.mounted:
                    ro = n in s.S['readonly']; x['readonly'] = ro
                    if ro and s.S['readonly'][n]: x['why'] = s.S['readonly'][n]
                    if x['internal']: x['mine'] = s.mounted[n] == 'mine'
                ps.append(x)
            out.append(dict(k, partitions=ps))
        return out
    def top(s, path):
        for n in s.mounted:
            t = '/media/' + n
            if path == t or path.startswith(t + '/'): return n
        return None
    def handle(s, m, w, q, b):
        """(code, answer), or None when it is not one of these requests"""
        with LOCK:
            if w == 'disks' and m == 'GET' and s.S['disks']: s.calls.append([m, w, q, '']); return 200, {'ok': True, 'disks': s.disks()}
            if w in ('mount', 'umount'):
                body = (b or b'').decode('utf-8', 'replace'); o = None
                try: o = json.loads(body) if body.startswith('{') else None
                except ValueError: o = None
                s.calls.append([m, w, q, json.dumps({'n': o.get('n'), 'p': '***' if o.get('p') else ''}) if isinstance(o, dict) else body])
                dev = q1(q, 'dev') or ''
                if not dev.isalnum() or len(dev) > 32: return 400, {'ok': False, 'error': 'bad device'}
                if m != 'POST': return 405, {'ok': False, 'error': 'use POST'}
                k, p = s.part(dev)
                if not p: return 500, {'ok': False, 'error': 'could not mount this partition' if w == 'mount' else 'could not unmount (files in use?)'}
                if w == 'umount': s.mounted.pop(dev, None); return 200, {'ok': True, 'message': 'safe to remove'}
                if k.get('system') and not p.get('opens'): return 403, {'ok': False, 'error': OWN}   # (track DO: the rest of Rudolf OS's own disk)
                if dev in s.S['internal']:
                    if s.S['who'] == 'guest': return 403, {'ok': False, 'error': GUEST}
                    n, pw = (o.get('n'), o.get('p')) if isinstance(o, dict) else (None, None)
                    if not (n and pw): return 403, {'ok': False, 'error': NEED, 'prompt': 'admin', 'internal': True}
                    if s.fails >= 3: return 429, {'ok': False, 'error': WAIT % 30, 'prompt': 'admin', 'internal': True}
                    if [n, pw] != s.S['admin']: s.fails += 1; return 403, {'ok': False, 'error': WRONG, 'prompt': 'admin', 'internal': True}
                    s.fails = 0; s.mounted[dev] = 'mine'; return 200, {'ok': True, 'message': 'mounted'}
                s.mounted[dev] = 'any'; return 200, {'ok': True, 'message': 'mounted'}
            path = q1(q, 'path') or ''
            if w == 'fs/list' and path.startswith('/home/'): return 200, {'ok': True, 'items': []}   # (the picker's and Emu's own folders: empty here)
            if w == 'fs/list' and path.startswith('/media/') and not s.top(path): return 404, {'ok': False, 'error': 'no such folder'}   # (a drive not open)
            if w == 'fs/list' and s.top(path):
                s.calls.append([m, w, q, '']); n = s.top(path); rel = path[len('/media/' + n):].strip('/')
                return 200, {'ok': True, 'items': [] if rel else s.S['files'].get(n, [])}
            if w in ('fs/xcopy', 'bring/copy', 'bring/scan') or w in ('fs/write', 'fs/mkdir') and s.top(path):
                s.calls.append([m, w, q, (b or b'').decode('utf-8', 'replace')[:400]]); s.job = {'fs/xcopy': 'drive-copy', 'bring/copy': 'bring-copy', 'bring/scan': 'bring-scan'}.get(w, s.job)
                return 200, {'ok': True, 'message': 'started' if w in ('fs/xcopy', 'bring/copy') else 'written'}
            if w == 'job' and s.job: return 200, {'ok': True, 'name': s.job, 'running': False, 'status': 0, 'log': 'PROGRESS 1 1 10 10\ndone\n'}
            if w == 'bring/result':   # (Bring your files: one Windows found, one person, one folder)
                return 200, {'ok': True, 'found': True, 'disk': q1(q, 'disk'), 'total': 1048576, 'systems': [{'part': (q1(q, 'disk') or '') + '9', 'fs': 'ntfs', 'os': 'windows', 'name': 'Windows', 'state': 'off',
                    'people': [{'id': 'p1', 'name': 'Ann', 'bytes': 1048576, 'folders': [{'k': 'Documents', 'files': 3, 'bytes': 1048576}]}]}], 'locked': []}
        return None
