# 1.6.0 (plan Part 12, "The rule"): a stand-in rudolfd for same_t.sh, serving the SAME state to both engines:
#   - to Standard (the desktop page in Chromium): the real page, with the page's storage handed in as rudolfd hands it
#     (rudolfd.c serve_index: the "rudolf-ls" copy and the rudolfd-boot values, as data), the engine
#     "chromium", and POST lsync kept (so what the page writes is what the shell reads);
#   - to Native (rudolf-native): desktop/* answered from that same storage as rudolfd-desktop.inc answers them
#     (desktop/settings from bd95set:ID, bd95pins:ID and bd95notif:ID; desktop/apps as the page gave it).
# Files in DIR:  ls.json (the storage: {"gen":N,"data":{...}}, the test rewrites it between cases), keys.json (Ann's
# password, fixtures/deskls.js), calls (every request), session (when there: Native starts signed in as Ann),
# wall.jpg (a picture of your own), tm/ (test media, served at /tm/NAME).        python3 same_rd.py PORT DIR
import http.server, json, os, re, select, socket, sys, threading, time, subprocess
from urllib.parse import unquote as monunq
PORT = int(sys.argv[1]); D = sys.argv[2]; HERE = os.path.dirname(os.path.abspath(__file__))
WWW = os.path.join(HERE, '../../www'); TOK = 'tok160same'; LOCK = threading.Lock()
ST = {'locked': False}
sys.path.insert(0, os.path.join(HERE, '../host/fixtures'))
from fsperm_rd import FsPerm
FSPERM = FsPerm()
from fswatch_rd import FsWatch
from trash_rd import Trash
from phone_rd import Phones
from btfiles_rd import BtFiles
from cloud_rd import Clouds
from oauth_rd import OAuth
from share_rd import Share, SP as SHARE_SP
from smbui_rd import SharePages
from side_rd import Places
from drives_rd import Drives
from files_rd import Files
from xlist_rd import XList
XLIST = XList(D)   # (1.6.5 Part 18, item 4, DIR/xlist: the free space of the disk and of a drive, for File Explorer's status line: fixtures/xlist_rd.py)
from xsame_rd import XSame
from hid_rd import XHid
from term_rd import Term
TERM = Term()   # (1.6.5 Part 18, item 9, DIR/term: the Linux terminal: fixtures/term_rd.py)
XHID = XHid(D)   # (1.6.5 Part 18, item 1, DIR/hid: the account's hidden files: fixtures/hid_rd.py)
XSAME = XSame(D)   # (1.6.5 Part 18, item 7, DIR/xsame: replacing a file in the account's home, each step made to fail: fixtures/xsame_rd.py)
FILES = Files(D)   # (1.6.4, track NF, DIR/filesrd: File Explorer's own folder on the disk and the page's databases, answered as rudolfd-home.inc and api_idbm do: fixtures/files_rd.py)
DRIVES = Drives()   # (1.6.4 Part 20, track DP, DIR/drives: opening a drive inside this computer, answered as rudolfd's mount and disks: fixtures/drives_rd.py)
PHONES = Phones()   # (1.6.4 Part 20, item 6, DIR/phone: phones and cameras by USB, answered as rudolfd-phone.inc does)
SIDE = Places()   # (1.6.4 Part 20, item 9, DIR/side: every place File Explorer's sidebar shows at once: fixtures/side_rd.py)
OAUTH = OAuth()   # (1.6.5 Part 14, item 1b, DIR/oauth: fixtures/oauth_rd.py)
CLOUDS = Clouds()   # (1.6.4 Part 20, item 8, DIR/cloud: the account's clouds, answered as rudolfd-cloud.inc does)
TRASH = Trash()   # (1.6.4 Part 20, item 5, DIR/trash: the Trash of the home and of every drive, answered as rudolfd-trash.inc does)
BTFILES = BtFiles(os.path.join(D, 'dh'))   # (1.6.4 Part 20, item 7, DIR/btfiles: files by Bluetooth, answered as rudolfd-btfiles.inc does)
SHARE = Share(os.path.join(D, 'share-real'))   # (1.6.4 Part 20, item 11, DIR/share: a network share over a real folder, as rudolfd-shares.inc and fs/ answer)
SMBUI = SharePages()   # (1.6.4 Part 23, item 8, DIR/smbui: sharing a folder's pages, answered as rudolfd-smb.inc does)
FSWATCH = FsWatch(os.path.join(D, 'dh'))   # (1.6.4 Part 20, item 4, DIR/fswatch: live updates, answered as rudolfd-fswatch.inc does)
FPT = {}   # (fp/verify's one-time answers given, DIR/fpok)
FRESH = {}   # (1.6.4 Part 12: the one-time permissions given: grant -> the request it is for)
def rd(n, d=None):
    try: return open(os.path.join(D, n), 'rb').read()
    except OSError: return d
def note(s):
    with LOCK: open(os.path.join(D, 'calls'), 'a').write(s + '\n')
def ls():
    try: return json.loads(rd('ls.json', b'{"gen":1,"data":{}}'))
    except ValueError: return {'gen': 1, 'data': {}}
# (1.6.3 Part 20, item 3b: rudolfd no longer injects a script; the page's own first script does what LSJS did, from rudolfd-boot)
KEYS = json.loads(rd('keys.json', b'{}'))
def session():
    s = rd('session')
    return json.loads(s) if s else None
def sget(data, k):
    try: return json.loads(data[k]) if k in data else None
    except ValueError: return None
# (1.6.3 Part 8, item 4, deskicons163_t.js) the accounts' homes on the disk, as rudolfd's home/* keeps them (rudolfd-home.inc), in
# DIR/dh/ACCOUNT: the folder, its tree with each file's version, reading, writing, folders, deleting, renaming and copying; the key
# is not checked (the test's), nothing is encrypted
def disk_home(h, m, w, q, b):
    import urllib.parse, shutil
    a = urllib.parse.parse_qs(q); acct = re.sub(r'[^A-Za-z0-9_-]', '', (a.get('acct') or [''])[0]); root = os.path.join(D, 'dh', acct)
    def at(k):
        rel = (a.get(k) or [''])[0]; f = os.path.normpath(os.path.join(root, rel))
        return f if acct and rel and (f + os.sep).startswith(root + os.sep) and f != root else None
    ver = lambda f: (lambda t: '%d.%09d-%d' % (t // 10**9, t % 10**9, os.path.getsize(f)))(os.stat(f).st_mtime_ns)   # (as rudolfd's home_ver: seconds.nanoseconds-size; File Explorer dates a file by it, 1.6.5 mtime165.js)
    if w == 'home': return h.j({'ok': True, 'supported': True})
    if not acct: return h.err(400, 'no account')
    if w == 'home/unlock' and m == 'POST':
        made = not os.path.isdir(root); os.makedirs(root, exist_ok=True); return h.j({'ok': True, 'message': 'made' if made else 'opened'})
    if w in ('home/lock', 'home/forget', 'home/restore') and m == 'POST': return h.j({'ok': True, 'message': w})
    if w == 'home/recovered': return h.j({'ok': True, 'items': []})
    if w in ('home/tree', 'home/list'):
        # (1.6.5, track A2 item 7(c): the page reads folders by themselves now, so as rudolfd: path= the folder below the home (404 when
        # it is not one), home/list one level, nodot=1 leaves out names that start with a dot)
        top = root; rel = (a.get('path') or [''])[0]; nd = (a.get('nodot') or [''])[0] == '1'
        if rel:
            top = at('path')
            if not top or not os.path.isdir(top): return h.err(404, 'no such folder')
        items = []
        for d, ds, fs in os.walk(top):
            if nd: ds[:] = [n for n in ds if not n.startswith('.')]
            for n in ds: f = os.path.join(d, n); os.path.islink(f) or items.append({'p': os.path.relpath(f, root), 'd': 1})   # (rudolfd lists no link here)
            for n in fs:
                if nd and n.startswith('.') or os.path.islink(os.path.join(d, n)) or not os.path.isfile(os.path.join(d, n)): continue
                f = os.path.join(d, n); items.append({'p': os.path.relpath(f, root), 's': os.path.getsize(f), 'v': ver(f)})
            if w == 'home/list': break
        return h.j({'ok': True, 'items': items, 'more': False})
    if w == 'home/read':
        f = at('path')
        if not f or not os.path.isfile(f): return h.err(404, 'no such file')
        return h.send(200, open(f, 'rb').read(), 'application/octet-stream')
    if w == 'home/write' and m == 'POST':
        f = at('path')
        if not f: return h.err(400, 'bad path')
        os.makedirs(os.path.dirname(f), exist_ok=True); open(f + '.t', 'wb').write(b or b''); os.replace(f + '.t', f); return h.j({'ok': True, 'v': ver(f)})
    if w == 'home/append' and m == 'POST':
        f = at('path')
        if not f: return h.err(400, 'bad path')
        os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'ab').write(b or b''); return h.j({'ok': True, 'v': ver(f)})
    if w == 'home/mkdir' and m == 'POST':
        f = at('path')
        if not f: return h.err(400, 'bad path')
        os.makedirs(f, exist_ok=True); return h.j({'ok': True})
    if w == 'home/delete' and m == 'POST':
        f = at('path')
        if f and os.path.isdir(f): shutil.rmtree(f)
        elif f and os.path.exists(f): os.unlink(f)
        return h.j({'ok': True, 'message': 'deleted'})
    if w in ('home/rename', 'home/copy') and m == 'POST':
        f, t = at('from'), at('to')
        if not f or not t or not os.path.exists(f): return h.err(404, 'no such file')
        os.makedirs(os.path.dirname(t), exist_ok=True)
        if w == 'home/rename': os.replace(f, t)
        elif os.path.isdir(f): shutil.copytree(f, t, dirs_exist_ok=True)
        else: shutil.copyfile(f, t)
        return h.j({'ok': True, 'v': ver(t) if os.path.isfile(t) else ''})
    if w in ('home/hash', 'home/link', 'home/adopt'): return h.j({'ok': True, 'items': []})
    return False
class H(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.0'
    def log_message(self, *a): pass
    def send(self, code, body, ctype='application/json', more={}):
        b = body.encode() if isinstance(body, str) else body
        try:
            self.send_response(code); self.send_header('content-type', ctype); self.send_header('content-length', str(len(b))); self.send_header('cache-control', 'no-store'); [self.send_header(k, v) for k, v in more.items()]; self.end_headers(); self.wfile.write(b)
        except Exception: pass
    def j(self, o, code=200): self.send(code, json.dumps(o))
    def err(self, code, m): self.j({'ok': False, 'error': m}, code)
    def body(self):
        n = int(self.headers.get('content-length') or 0); return self.rfile.read(n) if n else b''
    def do_GET(self): self.go('GET')
    # (the engine the page is told it runs in, as rudolfd's /run/rudolf/desktop-engine: "chromium" for both unless DIR/engine is there,
    # then "native" for WebKit's pages, Native's)
    # (1.6.3, iso/qt/webkit/litesame163_t.js: DIR/lite, "webkit" for the Lite engine's page, as rudolfd tells it on a Lite desktop)
    def engine(self):
        ch = 'Chrome' in (self.headers.get('User-Agent') or '')
        return 'webkit' if os.path.exists(os.path.join(D, 'lite')) and not ch else 'native' if os.path.exists(os.path.join(D, 'engine')) and not ch else 'chromium'
    def do_POST(self): self.go('POST')
    def go(self, m):
        u, _, q = self.path.partition('?'); b = self.body() if m == 'POST' else b''
        if u.startswith('/api/'):
            note('%s %s%s' % (m, u[5:], '?' + q if q else ''))
            if self.headers.get('X-Rudolf-Token') != TOK and u != '/api/test/xsame-file': return self.err(403, 'missing token')   # (that one: a /dlf/ link's stand-in, which needs none)
            return self.api(m, u[5:], q, b)
        if u == '/v1/forecast':   # (Open-Meteo for Native: RUDOLF_WX_BASE; Standard's page gets the same through Playwright)
            note('WX ' + q)
            if rd('wxfail'): return self.send(502, b'')   # (1.6.4 Part 16: a case where Open-Meteo is not reached)
            return self.send(200, open(os.path.join(HERE, 'same_rd_wx.json'), 'rb').read())
        if u == '/v1/search':
            note('GEO ' + q); return self.j({'results': [{'name': 'Berlin', 'latitude': 52.52, 'longitude': 13.41, 'country_code': 'DE', 'timezone': 'Europe/Berlin', 'admin1': 'Land Berlin', 'country': 'Germany'}]})
        if u in ('/', '/index.html'):
            note('PAGE /')
            L = json.dumps(ls()).replace('<', '\\u003c')
            inj = ('<script type="application/json" id="rudolf-ls">%s</script><script type="application/json" id="rudolfd-boot">{"token":"%s","base":"","boot":"uefi","media":"disk","live":0,"recovery":0,"engine":"%s"}</script>'
                   % (L, TOK, self.engine()))   # (as rudolfd's serve_index since 1.6.3 Part 20 item 3b: data, never a script)
            if self.engine() == 'webkit':   # (litesame163_t.js: its steps' script in Lite's page, as Playwright's init script is in Chromium's)
                inj += '<script>window.__LT_POLL=1;\n%s</script>' % open(os.path.join(HERE, '../webkit/litesame163_drv.js'), encoding='utf-8').read()
            return self.send(200, open(os.path.join(WWW, 'index.html'), encoding='utf-8').read().replace('<head>', '<head>' + inj, 1), 'text/html; charset=utf-8')
        if u == '/__lt/cmd':   # (litesame163_t.js: the next step for Lite's page, DIR/ltcmd {"n":N,"op":..,"arg":..}, held up to 10 s)
            n0 = int((re.findall(r'n=(\d+)', q) or ['0'])[0]); t = time.time()
            while time.time() - t < 10:
                c = rd('ltcmd')
                if c:
                    try: j = json.loads(c)
                    except ValueError: j = None
                    if j and j.get('n', 0) > n0: return self.send(200, c)
                time.sleep(0.05)
            return self.send(204, b'', 'text/plain')
        if u == '/__lt/res' and m == 'POST':
            with LOCK: open(os.path.join(D, 'ltres'), 'ab').write(b.replace(b'\n', b' ') + b'\n')
            return self.send(200, '{"ok":true}')
        if u == '/pkg/rudolf-emberreach/www/index.html' and rd('progs') is not None:   # (DIR/progs: a Library web app's page, appsbeh_t.js)
            if rd('progs-page') is not None: return self.send(200, rd('progs-page').decode(), 'text/html; charset=utf-8')   # (1.6.5, nfiles165_t.js: a page that saves and opens files)
            note('PKG ' + u); return self.send(200, '<!doctype html><title>Ember Reach</title><body style="background:#331"><h1 id=er>Ember Reach</h1>', 'text/html; charset=utf-8')
        if u.startswith('/pkg/rudolf-rifthelm/www/') and rd('gamemic') is not None:   # (1.6.5, gamemic165_t.js: DIR/gamemic, what shell2/gamemic165_game.js prints)
            G = json.loads(rd('gamemic')); f = os.path.basename(u); note('PKG ' + u)
            if f == 'index.html': return self.send(200, G['page'], 'text/html; charset=utf-8')
            return self.send(200, open(G['kit'] if f == 'gamekit.js' else G['voice'], 'rb').read(), 'text/javascript')
        if u.startswith('/pkg/rudolf-quake/www/') and rd('quake') is not None:   # (1.6.4, track Q, quake164_t.js: DIR/quake names the Library's rudolf-quake files; served once installed, as rudolfd serves /pkg/<name>/www/)
            f = os.path.join(rd('quake').decode().strip(), os.path.basename(u))
            if rd('quake-inst') is None or not re.match(r'^[a-z0-9._-]+$', os.path.basename(u)) or not os.path.isfile(f): return self.send(404, 'not found', 'text/plain')
            note('PKG ' + u); return self.send(200, open(f, 'rb').read(), 'application/json' if f.endswith('.json') else 'text/plain')
        if u.startswith('/tm/'):   # (the test's media: DIR/tm/NAME, made by the test with ffmpeg; test finding N1)
            f = os.path.join(D, 'tm', os.path.basename(u))
            if os.path.isfile(f):
                return self.send(200, open(f, 'rb').read(), {'.webm': 'video/webm', '.mp4': 'video/mp4', '.ogg': 'audio/ogg', '.wav': 'audio/wav'}.get(os.path.splitext(f)[1], 'application/octet-stream'))
        f = os.path.normpath(os.path.join(WWW, u.lstrip('/')))
        if f.startswith(os.path.normpath(WWW)) and os.path.isfile(f):
            ct = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm', '.svg': 'image/svg+xml'}.get(os.path.splitext(f)[1], 'application/octet-stream')
            return self.send(200, open(f, 'rb').read(), ct)
        self.send(404, 'not found', 'text/plain')
    def api(self, m, w, q, b):
        L = ls(); data = L['data']; s = session()
        if w == 'screenshot' and rd('dsp') is not None:   # (1.6.5, comppics165_t.js C: Native's Print Screen; the test's X display, through ImageMagick)
            dsp = rd('dsp').decode().strip()
            try: png = subprocess.check_output(['import', '-display', dsp, '-window', 'root', 'png:-'], stderr=subprocess.DEVNULL, timeout=15)
            except Exception: return self.err(500, 'screenshot failed')
            return self.send(200, png, 'image/png')
        if w == 'test/shot' and m == 'POST' and rd('dsp') is not None:   # (1.6.5, comppics165_t.js C: the picture the page saved, sent back for checking)
            open(os.path.join(D, 'printscreen.png'), 'wb').write(b or b''); return self.j({'ok': True})
        if rd('gamemic') is not None and w == 'pkg/status': return self.j(json.loads(rd('gamemic'))['status'])   # (1.6.5, gamemic165_t.js)
        if rd('quake') is not None and w in ('pkg/status', 'pkg/install', 'job'):   # (1.6.4, track Q: rpk's status and its install job for the Library's rudolf-quake, DIR/quake-inst once installed)
            P = {'name': 'rudolf-quake', 'version': '1.0.0', 'kind': 'addon', 'size': 21090376, 'title': 'Quake', 'summary': 'The classic first-person shooter', 'icon': '\U0001f3af', 'license': 'GPL-2.0-or-later (engine), BSD-3-Clause (LibreQuake data)'}
            inst = rd('quake-inst') is not None; LIB = 'https://merciless146.github.io/rudolfos-library'
            if w == 'pkg/status': return self.j({'ok': True, 'persistent': True, 'sources': [{'loc': LIB, 'type': 'web', 'ok': True, 'library': True, 'count': 1}], 'installed': [dict(P, signed='library', mounted=True, update=None)] if inst else [], 'available': [dict(P, source=LIB, library=True, installed='1.0.0' if inst else None)]})
            if w == 'pkg/install':
                if m != 'POST': return self.err(400, 'use POST')
                open(os.path.join(D, 'quake-inst'), 'w').write('1'); return self.j({'ok': True})
            return self.j({'ok': True, 'running': False, 'status': 0, 'log': 'Installed rudolf-quake'})
        if rd('share') is not None and (w.startswith('shares/') or w == 'test/share' or w.startswith('fs/') and any(SHARE.mine((__import__('urllib.parse').parse.parse_qs(q).get(k) or [''])[0]) for k in ('path', 'from'))):   # (1.6.4 Part 20, item 11, DIR/share: fixtures/share_rd.py)
            c, o = SHARE.test(m, b) if w == 'test/share' else SHARE.handle(m, w, q, b)
            if c == 'raw': return self.send(200, o, 'application/octet-stream')
            if c == 'slow':   # (1.6.4 Part 20, item 12: read slowly, RATE bytes every 100 ms, as over a network; stops when the page stops reading)
                bs, rate = o
                try:
                    self.send_response(200); self.send_header('content-type', 'application/octet-stream'); self.send_header('content-length', str(len(bs))); self.end_headers()
                    for i in range(0, len(bs), rate): self.wfile.write(bs[i:i + rate]); self.wfile.flush(); time.sleep(0.1)
                except Exception: pass
                return
            return self.j(o, c)
        if rd('smbui') is not None and (w.startswith('share/') or w == 'test/sharepages'):   # (1.6.4 Part 23 item 8, DIR/smbui: fixtures/smbui_rd.py; fresh grants by name as rudolfd-fresh.inc does)
            if w != 'test/sharepages' and m != 'GET':
                need = None
                if w in ('share/serve', 'share/password', 'share/allow/add', 'share/allow/any', 'share/computer'): need = w
                elif w == 'share/network' and re.search(r'(?:^|&)v=private(?:&|$)', q): need = 'share/network'
                if need:
                    g = self.headers.get('X-Rudolf-Fresh'); was = FRESH.pop(g, None) if g else None
                    if was != need: return self.j({'ok': False, 'error': 'An administrator must allow this first.', 'fresh': need, 'why': 'Allow sharing a folder on the network'}, 403)
            c, o = SMBUI.test(m, b) if w == 'test/sharepages' else SMBUI.handle(m, w, q, b)
            if c is not None: return self.j(o, c)
        if rd('drives') is not None:   # (1.6.4 Part 20, track DP, DIR/drives: fixtures/drives_rd.py; test/drives's "event": a line of rudolfd's events, DIR/event)
            if w == 'test/drives' and m == 'POST' and json.loads(b or b'{}').get('event'):
                with LOCK: open(os.path.join(D, 'event'), 'w').write(json.loads(b)['event'])
                return self.j({'ok': True})
            r = DRIVES.test(m, b) if w == 'test/drives' else DRIVES.handle(m, w, q, b)
            if r: return self.j(r[1], r[0])
        if rd('term') is not None:   # (1.6.5 Part 18, item 9: fixtures/term_rd.py)
            r = TERM.handle(m, w, q, b)
            if r: return self.j(r[1], r[0])
        if rd('xsame') is not None:   # (1.6.5 Part 18, item 7: fixtures/xsame_rd.py)
            XSAME.tl.range = self.headers.get('Range') or ''; r = XSAME.handle(m, w, q, b)
            if r == 'gone': self.close_connection = True; return None
            if r and r[0] == 'raw':   # (a drive's file, its bytes)
                rg = re.match(r'bytes=(\d+)-$', self.headers.get('Range') or ''); c, body, more = r[1], r[3], r[4] if len(r) > 4 else {}   # (1.6.5 Part 18, item 8: gone on from where a pause stopped, as rudolfd answers it)
                if rg and c == 200: a0 = int(rg.group(1)); c, body, more = 206, body[a0:], {'content-range': 'bytes %d-%d/%d' % (a0, len(body) - 1, len(body))}
                if not XSAME.drip: return self.send(c, body, r[2], more)
                try:
                    self.send_response(c); [self.send_header(k, v) for k, v in dict(more, **{'content-type': r[2], 'content-length': str(len(body))}).items()]; self.end_headers()
                    for k in range(0, len(body), 1 << 20): self.wfile.write(body[k:k + (1 << 20)]); time.sleep(0.02)
                except Exception: pass
                return None
            if r: return self.j(r[1], r[0])
        if rd('hid') is not None:   # (1.6.5 Part 18, item 1: fixtures/hid_rd.py)
            r = XHID.handle(m, w, q, b)
            if r == 'gone': self.close_connection = True; return None
            if r: return self.j(r[1], r[0]) if isinstance(r[1], dict) else self.send(r[0], r[1], 'application/octet-stream')
        if rd('xlist') is not None:   # (1.6.5 Part 18, item 4: fixtures/xlist_rd.py)
            r = XLIST.handle(m, w, q, b)
            if r: return self.j(r[1], r[0])
        if rd('side') is not None:   # (1.6.4 Part 20, item 9, DIR/side: fixtures/side_rd.py; test/side's "event": a line of rudolfd's events, DIR/event)
            if w == 'test/side' and m == 'POST' and json.loads(b or b'{}').get('event'):
                with LOCK: open(os.path.join(D, 'event'), 'w').write(json.loads(b)['event'])
                return self.j({'ok': True})
            r = SIDE.test(m, b) if w == 'test/side' else SIDE.handle(m, w, q, b)
            if r: return self.j(r[1], r[0])
        if rd('oauth') is not None and (w in ('oauth', 'test/oauth') or w.startswith('oauth/')):   # (1.6.5 Part 14, item 1b: fixtures/oauth_rd.py)
            c, o = OAUTH.test(m, b) if w == 'test/oauth' else OAUTH.handle(m, w, q, b); return self.j(o, c)
        if rd('cloud') is not None and (w == 'cloud' or w.startswith('cloud/') or w == 'test/cloud' or w in ('fs/list', 'fs/tree', 'fs/trash', 'fs/delete') and CLOUDS.top_of((__import__('urllib.parse').parse.parse_qs(q).get('path') or [''])[0])):   # (1.6.4 Part 20, item 8, DIR/cloud: fixtures/cloud_rd.py; test/cloud's "event": a line of rudolfd's events, DIR/event)
            if w == 'test/cloud' and m == 'POST' and json.loads(b or b'{}').get('event'):
                with LOCK: open(os.path.join(D, 'event'), 'w').write(json.loads(b)['event'])
                return self.j({'ok': True})
            c, o = CLOUDS.test(m, b) if w == 'test/cloud' else CLOUDS.handle(m, w, q, b); return self.j(o, c)
        if rd('phone') is not None and (w in ('phones', 'phones/open', 'phones/close', 'test/phone') or w in ('fs/list', 'fs/tree', 'fs/trash', 'fs/delete') and PHONES.top_of((__import__('urllib.parse').parse.parse_qs(q).get('path') or [''])[0])):   # (1.6.4 Part 20, item 6, DIR/phone: fixtures/phone_rd.py; test/phone's "event": a line of rudolfd's events, DIR/event)
            if w == 'test/phone' and m == 'POST' and json.loads(b or b'{}').get('event'):
                with LOCK: open(os.path.join(D, 'event'), 'w').write(json.loads(b)['event'])
                return self.j({'ok': True})
            c, o = PHONES.test(m, b) if w == 'test/phone' else PHONES.handle(m, w, q, b); return self.j(o, c)
        if rd('btfiles') is not None and (w in ('bt/files', 'test/btfiles') or w.startswith('bt/files/') or w == 'bt' and rd('tm') is None or w in ('fs/read', 'fs/delete') and (__import__('urllib.parse').parse.parse_qs(q).get('path') or [''])[0].startswith('/persist/accounts/') or w in ('fs/list', 'fs/tree') and (__import__('urllib.parse').parse.parse_qs(q).get('path') or [''])[0].startswith('/media/btstick')):   # (1.6.4 Part 20, item 7, DIR/btfiles: fixtures/btfiles_rd.py)
            if w == 'test/btfiles' and m == 'POST' and json.loads(b or b'{}').get('event'):
                with LOCK: open(os.path.join(D, 'event'), 'w').write(json.loads(b)['event'])
                return self.j({'ok': True})
            c, o = BTFILES.test(m, b) if w == 'test/btfiles' else BTFILES.handle(m, w, q, b)
            if c == 'raw':   # (fs/read, as rudolfd's: the bytes, a Range answered with 206)
                rg = self.headers.get('Range') or ''; import re as _re; mm = _re.match(r'bytes=(\d+)-(\d*)$', rg)
                if mm: a0 = int(mm.group(1)); a1 = int(mm.group(2)) if mm.group(2) else len(o) - 1; return self.send(206, o[a0:a1 + 1], 'application/octet-stream')
                return self.send(200, o, 'application/octet-stream')
            return self.j(o, c)
        if rd('trash') is not None and (w in ('fs/trash', 'fs/trash-list', 'fs/trash-restore', 'fs/trash-empty', 'test/trash') or w == 'disks' and TRASH.S['labels'] or w in ('fs/list', 'fs/tree', 'fs/delete') and TRASH.top_of((__import__('urllib.parse').parse.parse_qs(q).get('path') or [''])[0])):   # (1.6.4 Part 20, item 5, DIR/trash: fixtures/trash_rd.py)
            c, o = TRASH.test(m, b) if w == 'test/trash' else TRASH.handle(m, w, q, b); return self.j(o, c)
        if w in ('fs/watch', 'test/fswatch', 'fs/list') and rd('fswatch') is not None:   # (1.6.4 Part 20, item 4, DIR/fswatch: the stream, the test's changes, a drive's folders: fixtures/fswatch_rd.py)
            if w == 'fs/watch' and m == 'POST': return FSWATCH.watch(self, q, b)
            if w == 'test/fswatch': c, o = FSWATCH.test(m, b); return self.j(o, c)
            import urllib.parse; d = (urllib.parse.parse_qs(q).get('path') or [''])[0]
            if FSWATCH.disk(d) is None and FSWATCH.isdir(d): return self.j({'ok': True, 'items': FSWATCH.items(d)})
        if w in ('fs/perm', 'test/fsperm') and rd('fsperm') is not None:   # (1.6.4 Part 20, item 3, DIR/fsperm: a file's permissions, answered as rudolfd-fsperm.inc does: fixtures/fsperm_rd.py)
            c, o = FSPERM.handle(m, w, q, b); return self.j(o, c)
        if w in ('fs/list', 'fs/tree') and rd('fsperm') is not None:   # (and the folder those files are in)
            import urllib.parse; d = (urllib.parse.parse_qs(q).get('path') or [''])[0]; F = FSPERM.S['files']
            return self.j({'ok': True, 'items': [{'name' if w == 'fs/list' else 'p': p[len(d) + 1:], 'dir': bool(f.get('dir')), 'size': 0 if f.get('dir') else 2048, 'mtime': 1.75e12} for p, f in sorted(F.items()) if p.startswith(d + '/') and '/' not in p[len(d) + 1:]]})
        if w == 'fw/guard' and rd('fwguard') is not None:   # (1.6.4 Part 13, item 3: the firmware guard's answer, DIR/fwguard, the test's)
            return self.send(200, rd('fwguard'))
        if w == 'fw/guard/check' and m == 'POST':   # (the update file in the body; DIR/fwcheck: the answer, DIR/fwcheck-body: what was sent)
            with LOCK: open(os.path.join(D, 'fwcheck-body'), 'wb').write(b); open(os.path.join(D, 'fwcheck-kind'), 'w').write(q.replace('kind=', ''))
            a = rd('fwcheck')
            if a is None: a = json.dumps({'ok': True, 'kind': q.replace('kind=', ''), 'allowed': True,
                'why': 'Rudolf OS, its boot menu and Recovery would still start after this update: nothing they start through is in it.', 'guard': None}).encode()
            return self.send(200, a)
        if rd('filesrd') is not None:   # (1.6.4, track NF: fixtures/files_rd.py; what it does not answer, disk_home below or as before)
            r = FILES.handle(m, w, q, b)
            if r == 'mute': return   # (no answer comes)
            if r: return self.j(r[1], r[0]) if isinstance(r[1], dict) else self.send(r[0], r[1])
        if (w == 'home' or w.startswith('home/')) and rd('diskhome') is not None:   # (1.6.3 Part 8, item 4: DIR/diskhome: the accounts' homes on the disk)
            r = disk_home(self, m, w, q, b)
            if r is not False: return r
        if w in ('events/wait', 'events') and rd('wm-native') is not None and 'shell=1' not in q:   # (1.6.0: rudolfd's on the native desktop: the shell's only)
            time.sleep(2); return self.j({'ok': True, 'events': '', 'native': True})
        if w in ('events/wait', 'events') and 'shell=1' in q and rd('std-on') is not None:   # (Standard's case: the native shell, left running from the case before, is not this machine's desktop now and takes none of its events)
            time.sleep(2); return self.j({'ok': True, 'events': ''})
        if w in ('events/wait', 'events') and rd('ev-shell') is not None and 'shell=1' not in q:   # (1.6.5, same_t.js, which has both desktops: only Standard's page while its case runs takes its events; a window of the native desktop (WebKit) is told the shell hears them, and a Chromium page with no Standard case running (closed, or left from one that failed) takes none either)
            if 'Chrome' not in (self.headers.get('User-Agent') or '') or rd('std-on') is None:
                time.sleep(2); return self.j({'ok': True, 'events': '', 'native': True})
        if w == 'events/wait':   # (DIR/event: one event for the page that asks first, as rudolfd's)
            for _ in range(30):
                # (1.6.5: a page closed while it was asking, the case before's: its question took the next case's event, and no toast came)
                if select.select([self.connection], [], [], 0)[0]:
                    try: gone = not self.connection.recv(1, socket.MSG_PEEK)
                    except OSError: gone = True
                    if gone: self.close_connection = True; return
                if 'shell=1' in q and rd('std-on') is not None: break   # (the native shell already asking as Standard's case began: none of its events either)
                if 'shell=1' not in q and rd('ev-shell') is not None and 'Chrome' in (self.headers.get('User-Agent') or '') and rd('std-on') is None: break   # (Standard's case ended while this question waited: none of the next case's events)
                with LOCK:
                    e = rd('event')
                    if e:
                        os.unlink(os.path.join(D, 'event')); return self.j({'ok': True, 'events': e.decode()})
                time.sleep(.1)
            return self.j({'ok': True, 'events': ''})
        if w == 'lsync':
            if m == 'POST':
                # 1.6.5 (docs/plan-1.6.5.md Part 16, item 8: lsrace164_t.js 5 and 6 failing now and then on GitHub): read, merged and written
                # under one lock, the copy read again inside it, as rudolfd's lsync_merge does under its flock. Before, the copy was the one
                # api() read when the request came in, and every writer used the same temporary name: two windows sending at once kept one
                # window's keys and dropped the other's (25 of 50), and a third, older send could drop both (0 of 50) or leave the file
                # half written, read back as an empty copy. Its own check: lsrd165_t.py.
                o = json.loads(b)
                if o.get('part') and any(str(k).startswith('__rudolf_ls_') for k in list(o.get('set') or {}) + list(o.get('del') or [])):
                    return self.send(400, json.dumps({'ok': False, 'error': "the page's own keys are not kept in the copy"}), 'application/json')   # (as rudolfd's lsync_merge, 1.6.4 Part 25)
                with LOCK:
                    L = ls(); g = max(int(o.get('gen') or 0), int(L.get('gen') or 0) + 1)
                    dl = rd('lsdelay')
                    if dl: time.sleep(min(float(dl), 2))   # (a test's own wait between reading the copy and writing it, DIR/lsdelay: two sends at once then always overlap there, lsrace164_t.js 5)
                    if 'ahead=1' in q.split('&'):   # (the test's own: keys changed in the copy alone and its number put 1000 ahead, as the native Settings and Task Manager write it through rudolfd)
                        d = dict(L.get('data') or {}); d.update({k: v for k, v in (o.get('set') or {}).items() if isinstance(v, str)}); o = {'gen': int(L.get('gen') or 0) + 1000, 'data': d}; g = o['gen']
                    elif o.get('part'):   # (1.6.0: a native page's part, its changed keys put into the copy, as rudolfd-desktop.inc lsync_merge does)
                        d = dict(L.get('data') or {})
                        for k in o.get('del') or []: d.pop(k, None)
                        d.update({k: v for k, v in (o.get('set') or {}).items() if isinstance(v, str)}); o = {'gen': g, 'data': d}
                    o['gen'] = g
                    p = os.path.join(D, 'ls.json'); t = '%s.rd%d.t' % (p, threading.get_ident())   # (a name of its own: the test's same_state.js writes ls.json too)
                    with open(t, 'w') as f: f.write(json.dumps(o))
                    os.replace(t, p)
                return self.j({'ok': True, 'message': 'saved', 'gen': g})
            if q.startswith('key='):   # (one key of the copy, as rudolfd's api_lsync_get)
                import urllib.parse; v = (L.get('data') or {}).get(urllib.parse.unquote(q[4:]))
                return self.j({'ok': True, 'gen': L.get('gen') or 0, 'v': v if isinstance(v, str) else None})
            return self.j({'ok': True, 'message': 'saved'})
        # (1.6.3 Part 29, item 5: rudolfd's apps/hold and apps/release, as rudolfd-wshold.inc answers; the body kept in DIR/apps-hold)
        if w in ('apps/hold', 'apps/release') and m == 'POST':
            with LOCK: open(os.path.join(D, 'apps-hold'), 'ab').write(('%s?%s\n' % (w, q)).encode() + b + b'\n--\n')
            if w == 'apps/release': return self.j({'ok': True, 'processes': 1})
            held = [{'id': 'debian:4242', 'name': 'TestGame', 'kind': 'debian', 'processes': 1, 'before': 52428800}] if b'\ttestgame' in b.lower() else []
            return self.j({'ok': True, 'tag': 'ws' + q[3:4], 'held': held, 'kept': [], 'before': 52428800 if held else 0, 'after': 1048576 if held else 0, 'swap': 0, 'pagedOut': bool(held), 'frozen': bool(held)})
        # (1.6.2 Part 39, taskmgr_t.js) DIR/tm: Task Manager's requests answered from a JSON file ({"processes": {...}, "system": {...}, ...}: the
        # same for the page's Task Manager and the native one); the actions taken answered as rudolfd answers them (and noted in DIR/calls)
        if rd('tm') is not None:
            T = json.loads(rd('tm'))
            if w == 'storage/measure' and m == 'POST' and 'storage' in T: return self.j(T['storage'])   # (Storage and backup's Measure again: measured at once)
            # (Settings › Apps, settings_t.js Ap-checklist: Blitzen's changes answered ok, each body kept in DIR/body-NAME)
            if m == 'POST' and (w in ('ai/unload', 'ai/remove', 'ai/know/forget', 'ai/dev/token') or (w == 'ai/know/notes' and 'set=1' in q) or (w == 'ai/dev/settings' and 'repo=' in q) or (w == 'ai/know/learn' and 'on=' in q)):
                open(os.path.join(D, 'body-' + w.replace('/', '_')), 'wb').write(b)
                return self.j({'ok': True, 'learn': 'on=1' in q} if w == 'ai/know/learn' else {'ok': True})
            # (1.6.3 Part 3, the Dell's "network buttons that do nothing") DIR/slownet: the network page's requests answered after that many
            # seconds, as a Wi-Fi scan takes 2-15 s on real hardware: the native page must not freeze meanwhile
            if w in ('wifi/scan', 'net', 'wifi/status', 'net/metered', 'mobile/status', 'net/hotspot', 'vpn') and (rd('slownet') or '').strip(): time.sleep(float(rd('slownet')))
            # (1.6.3 Part 3, native-settings-gaps) DIR/monitors with the settings' screen: its monitors those (Displays' arrangement)
            if w == 'screen' and m == 'GET' and 'screen' in T and rd('monitors'): return self.j(dict(T['screen'], monitors=json.loads(rd('monitors'))))
            if w in T and w not in ('bt', 'remote') and not (w == 'job' and rd('wifijob')) and (m == 'GET' or w in ('apps/running', 'wifi/scan', 'print/jobs', 'debian/status', 'debian/apps', 'ai/status', 'ai/know/learn', 'ai/know/notes', 'ai/dev/settings', 'debian/check', 'debian/winefolders')): return self.j(T[w])
            if w == 'proc/end' and m == 'POST': return self.j({'ok': True, 'message': 'proc', 'ended': 3, 'kept': 0} if 'tree=1' in q else {'ok': True, 'message': 'proc'})
            if w in ('service/restart', 'apps/end', 'apps/kill', 'shell/switch') and m == 'POST': return self.j({'ok': True, 'message': w})
            # (1.6.5 Part 10, item 1, taskmgr_t.js debsvc: Debian's services, stopped and started as rudolfd does; DIR/debsvc-slow: seconds an answer takes)
            if w in ('debian/service', 'debian/service-own') and m == 'POST' and 'debian/services' in T:
                from urllib.parse import parse_qs
                time.sleep(float(rd('debsvc-slow') or 0)); a = parse_qs(q); u = (a.get('unit') or [''])[0]; x = [s for s in T['debian/services']['services'] if s['unit'] == u]
                if not x: return self.err(409, 'Unit <i>%s</i> not found.' % u)
                x[0].update({'active': 'inactive', 'sub': 'dead'} if a['do'][0] == 'stop' else {'active': 'active', 'sub': 'running'}); open(os.path.join(D, 'tm'), 'w').write(json.dumps(T)); return self.j({'ok': True, 'message': 'done'})
            if w == 'memory/dropcache' and m == 'POST': return self.j({'ok': True, 'freed': 104857600})
            if w == 'desktop/priority': return self.j({'ok': True, 'on': False})
            # (Settings › Bring in files, settings_t.js U14-U15: rudolfd's bring/* answered ok; the account's files from DIR/home, a Range read as
            # rudolfd's api_home_read answers it, home/delete removing one)
            if w.startswith('bring/') and m == 'POST': return self.j({'ok': True, 'message': w})
            # (1.6.4 Part 9, item 6: Settings › Apps › Windows programs' folders, settings_t.js Ap11-Ap12: debian/winefolder answered as rudolfd does,
            # the action kept in DIR/body-debian_winefolder)
            if w == 'debian/winefolder' and m == 'POST': open(os.path.join(D, 'body-debian_winefolder'), 'w').write(q); return self.j({'ok': True, 'message': 'saved'})
            # (Settings › Volume Controls, settings_t.js V-checklist: the sound card, the microphone, the echo canceller, as rudolfd answers them)
            if w in ('audio', 'audio/mic') and m == 'POST': return self.j({'ok': True, 'message': 'sound card set' if w == 'audio' else 'microphone chosen'})
            if w == 'sound/echo' and m == 'POST': return self.j({'ok': True, 'on': 'on=1' in q, 'active': 'on=1' in q})
            # (Settings › Network, settings_t.js N-checklist: rudolfd's wifi/*, net/static, net/dhcp, proxy, net/metered, net/hotspot and vpn/* answered as rudolfd does,
            # each body kept in DIR/body-NAME; a Wi-Fi connection's job finished at once)
            if m == 'POST' and 'net' in T and (w.startswith('wifi/') or w.startswith('vpn/') or w in ('net/static', 'net/dhcp', 'proxy', 'net/metered', 'net/hotspot')):
                open(os.path.join(D, 'body-' + w.replace('/', '_')), 'wb').write(b)
                if w == 'wifi/connect': open(os.path.join(D, 'wifijob'), 'w').write(b.decode().split('\n')[0])
                if w.startswith('vpn/') and w != 'vpn/on' and w != 'vpn/off':
                    o = json.loads(b or b'{}'); k = KEYS.get('Ann')
                    if not k or o.get('n') != 'Ann' or o.get('p') != k['pw']: return self.err(403, 'Wrong password.')
                return self.j({'ok': True, 'message': {'wifi/forget': 'Forgotten.', 'net/static': 'Manual address set.', 'net/dhcp': 'Automatic address.', 'proxy': 'Proxy saved.', 'net/hotspot': 'Sharing.'}.get(w, 'Done.')})
            if w == 'job' and m == 'GET' and rd('wifijob'):
                n = rd('wifijob').decode(); os.unlink(os.path.join(D, 'wifijob')); return self.j({'ok': True, 'running': False, 'name': 'wifi', 'status': 0, 'log': 'Connected to ' + n})
            # (Settings › Oracle, settings_t.js O-checklist: rudolfd's shell?on= and shell/switch)
            if m == 'POST' and w in ('shell', 'shell/switch') and 'net' in T and not rd('engine'): return self.j({'ok': True, 'on': 'on=1' in q, 'message': 'saved'})
            # (Settings › Mobile network, settings_t.js M-checklist: rudolfd's mobile/settings, mobile/pin, mobile/puk as rudolfd answers them; the PIN's body kept in DIR/mobpin)
            if w in ('mobile/settings', 'mobile/pin', 'mobile/puk') and m == 'POST' and 'mobile/settings' in T:
                if w == 'mobile/settings': return self.j({'ok': True, 'message': 'saved'})
                open(os.path.join(D, 'mobpin'), 'wb').write(b); o = json.loads(b or b'{}'); k = KEYS.get('Ann')
                if not k or o.get('n') != 'Ann' or o.get('p') != k['pw']: return self.err(403, 'Wrong password.')
                return self.j({'ok': True, 'message': 'PIN accepted: the SIM is unlocked.'}) if o.get('pin') == '1234' else self.err(409, 'Wrong PIN. 1 tries left before the SIM asks for its PUK.')
            # (Settings › Remote access, settings_t.js R-checklist: rudolfd's remote, remote?on=, remote/end, remote/accounts (kept in DIR/remote-accounts) and health)
            if (w == 'remote' or w.startswith('remote/')) and 'remote' in T:
                rp = os.path.join(D, 'remote.json'); S = json.loads(rd('remote.json') or json.dumps(T['remote']))
                if m == 'GET': return self.j(S)
                if w == 'remote/accounts': open(os.path.join(D, 'remote-accounts'), 'wb').write(b); return self.j({'ok': True, 'message': 'stored'})
                if w == 'remote/end': S['session'] = None; open(rp, 'w').write(json.dumps(S)); return self.j({'ok': True, 'message': 'ending'})
                if w == 'remote':
                    S['on'] = 'on=1' in q; S['running'] = S['on']; open(rp, 'w').write(json.dumps(S)); return self.j({'ok': True, 'message': 'ok'})
            if w == 'health' and m == 'POST' and 'remote' in T: open(os.path.join(D, 'health'), 'ab').write(b + b'\n'); return self.j({'ok': True})
            # (Settings › Bluetooth, settings_t.js B-checklist: rudolfd's bt/* as rudolf-devices answers them, the status kept in DIR/bt.json from settings_rd.json's)
            if w.startswith('bt') and 'bt' in T:
                bp = os.path.join(D, 'bt.json'); S = json.loads(rd('bt.json') or json.dumps(T['bt']))
                def bsave(): open(bp, 'w').write(json.dumps(S))
                import urllib.parse; Q = dict(urllib.parse.parse_qsl(q)); dv = next((x for x in S['devices'] if x['mac'] == Q.get('mac')), None)
                if w == 'bt': return self.j(S)
                if w == 'bt/ask': return self.j({'ok': True, 'ask': json.loads(rd('btask')) if rd('btask') else None})
                if m != 'POST': return self.err(404, 'unknown Bluetooth request')
                if w == 'bt/answer':
                    try: os.unlink(os.path.join(D, 'btask'))
                    except OSError: pass
                    return self.j({'ok': True})
                if w == 'bt/power': S['powered'] = Q.get('on') == '1'; bsave(); return self.j(S)
                if w == 'bt/visible': S['visible'] = True; bsave(); return self.j(S)
                if w == 'bt/scan': time.sleep(.5); bsave(); return self.j(S)
                if w in ('bt/pair', 'bt/connect', 'bt/disconnect', 'bt/remove'):
                    if not dv: return self.j({'ok': False, 'message': '', 'error': 'it did not work', 'status': S}, 409)
                    if w == 'bt/pair': dv['paired'] = dv['connected'] = True
                    elif w == 'bt/connect': dv['connected'] = True
                    elif w == 'bt/disconnect': dv['connected'] = False
                    else: S['devices'].remove(dv)
                    bsave(); return self.j({'ok': True, 'message': '', 'error': '', 'status': S})
            if w in ('home/read', 'home/delete'):
                import urllib.parse; rel = urllib.parse.parse_qs(q).get('path', [''])[0]; f = os.path.normpath(os.path.join(D, 'home', rel))
                if not f.startswith(os.path.join(D, 'home') + os.sep) or not os.path.isfile(f): return self.err(404, 'no such file')
                if w == 'home/delete' and m == 'POST': os.unlink(f); return self.j({'ok': True, 'message': 'deleted'})
                x = open(f, 'rb').read(); r = re.fullmatch(r'bytes=(-?\d+)(?:-(\d+))?', self.headers.get('Range') or '')
                if r and r.group(1).startswith('-'): x = x[int(r.group(1)):]
                elif r: x = x[int(r.group(1)):(int(r.group(2)) + 1 if r.group(2) else None)]
                return self.send(206 if r else 200, x, 'application/octet-stream')
        if w == 'fp/verify' and m == 'POST' and rd('fpok') is not None:   # (1.6.4 Part 12, settings_t.js S12b: DIR/fpok, a finger recognised, its one-time answer)
            t = os.urandom(16).hex(); FPT[t] = 1; return self.j({'ok': True, 't': t})
        if w in ('desktop/admin', 'fresh/grant') and m == 'POST':   # (1.6.2 Part 39: an administrator's permission, as rudolfd-desktop.inc checks it)
            o = json.loads(b or b'{}'); k = KEYS.get('Ann'); f = o.get('for') if w == 'desktop/admin' else monunq(q.partition('for=')[2].split('&')[0])
            fp = str(o.get('p') or '').startswith('fp:') and FPT.pop(o['p'][3:], None)   # (a finger's one-time answer, fp/verify's "t": once)
            if not (k and o.get('n') == 'Ann' and (fp or o.get('p') == k['pw'])): return self.err(403, 'Wrong password.')
            if not f: return self.j({'ok': True, 'message': 'allowed'})
            # (1.6.4 Part 12: with "for", or fresh/grant?for=: rudolfd-fresh.inc's one-time permission for that request, kept in FRESH)
            g = os.urandom(32).hex(); FRESH[g] = f; return self.j({'ok': True, 'message': 'allowed', 'grant': g, 'for': f, 'ttl': 120})
        # (1.6.4 Part 12: Settings › Security › Ask again before system changes: the switch as rudolfd-fresh.inc keeps it (DIR/fresh-off when
        # off); its off refused without a permission for "fresh/switch" itself, on needing nothing; DIR/fresh-log: what each change carried).
        # Only with DIR/fresh (settings_t.js): without it, answered as an older rudolfd's, as before, so the other tests' prompts are unchanged)
        # (1.6.4 Part 1, item 5: one refused place approved, or an approval removed, as rudolfd-ttplace.inc: approve only with the permission
        # for "tt/approve" itself; DIR/tt-log: what each carried. The list itself is settings_rd.json's)
        if w in ('tt/approve', 'tt/remove') and m == 'POST':
            g = self.headers.get('X-Rudolf-Fresh'); was = FRESH.pop(g, None) if g else None
            with LOCK: open(os.path.join(D, 'tt-log'), 'a').write('%s %s %s\n' % (w[3:], (re.findall(r'(?:^|&)id=([^&]*)', q) or [''])[0][-6:], ('with ' + (was or 'unknown')) if g else 'without'))
            if w == 'tt/approve' and was != 'tt/approve': return self.j({'ok': False, 'error': 'An administrator must allow this first.', 'fresh': 'tt/approve', 'why': "Approve one place the page's HTML check refused"}, 403)
            return self.j({'ok': True, 'message': 'approved' if w == 'tt/approve' else 'removed'})
        if w == 'fresh/switch' and rd('fresh') is not None:
            if m == 'GET': return self.j({'ok': True, 'on': rd('fresh-off') is None})
            on = (re.findall(r'(?:^|&)on=([^&]*)', q) or [''])[0][:1] == '1'; g = self.headers.get('X-Rudolf-Fresh'); was = FRESH.pop(g, None) if g else None
            with LOCK: open(os.path.join(D, 'fresh-log'), 'a').write('switch on=%d %s\n' % (on, ('with ' + (was or 'unknown')) if g else 'without'))
            if not on and rd('fresh-off') is None and was != 'fresh/switch':
                return self.j({'ok': False, 'error': 'An administrator must allow this first.', 'fresh': 'fresh/switch', 'why': 'Stop asking again before system changes'}, 403)
            if on:
                if rd('fresh-off') is not None: os.unlink(os.path.join(D, 'fresh-off'))
            else: open(os.path.join(D, 'fresh-off'), 'w').write('off\n')
            return self.j({'ok': True, 'message': 'on' if on else 'off'})
        if w == 'desktop/accounts':
            acc = (sget(data, 'bd95user') or {}).get('accts', [])
            last = max(acc, key=lambda a: a.get('last', 0))['id'] if acc else ''
            return self.j({'ok': True, 'setup': True, 'guest': True, 'last': last, 'accounts': [{'id': a['id'], 'n': a['n'], 'r': 'admin' if a.get('r') == 'admin' else 'user', 'key': False, 'old': not str(a.get('h', '')).startswith('p2$')} for a in acc]})
        if w in ('desktop/login', 'desktop/logout', 'desktop/lock', 'desktop/unlock') and m != 'POST': return self.err(405, 'POST')   # (rudolfd: each of them POST only)
        if w == 'desktop/login':
            o = json.loads(b or b'{}'); k = KEYS.get('Ann')
            if (o.get('n') or '').lower() != 'ann' or not k or o.get('p') != k['pw']: return self.err(403, 'The user name or password is incorrect.')
            s = {'ok': True, 'id': k['id'], 'n': 'Ann', 'r': 'admin', 'pk': k['pk'], 'fk': k['fk']}; open(os.path.join(D, 'session'), 'w').write(json.dumps(s)); ST['locked'] = False
            return self.j({'ok': True, 'id': k['id'], 'n': 'Ann', 'r': 'admin'})
        if w == 'desktop/session':
            if not s: return self.err(404, 'no native session')
            if ST['locked']: return self.err(423, 'the screen is locked')
            return self.j(s)
        if w == 'desktop/logout':
            try: os.unlink(os.path.join(D, 'session'))
            except OSError: pass
            return self.j({'ok': True})
        if w == 'desktop/lock': ST['locked'] = True; return self.j({'ok': True})
        # (item 6) the time since the last input (DIR/idle, ms; none: unknown) and what is playing (DIR/media, JSON), as the test sets them
        if w == 'idle':
            x = rd('idle'); return self.j({'ok': True, 'idle': int(x) if x and x.strip() else None})
        if w == 'media': return self.j(dict({'ok': True, 'playing': 0, 'mic': 0}, **json.loads(rd('media', b'{}') or b'{}')))
        if w == 'desktop/unlock':
            o = json.loads(b or b'{}')
            if o.get('p') != KEYS['Ann']['pw']: return self.err(403, 'The password is incorrect.')
            ST['locked'] = False; return self.j({'ok': True})
        if w == 'desktop/settings':
            # (rudolfd-desktop.inc api_desktop_settings)
            sid = s['id'] if s else ''
            st = sget(data, 'bd95set:' + sid) if sid else None
            if st is None: st = sget(data, 'bd95set') or {}
            K = ["bs", "b1", "b2", "dyn", "dm", "lat", "wpimg", "wpfit", "tb", "tbstyle", "tbac", "tbacm", "tbbstyle", "tbbac", "tbbacm", "twstyle", "twacm", "accent", "darkui", "ck", "h24", "df", "tz", "doff", "ff", "fs", "lang", "scale", "icons", "icstyle", "nl", "dnd", "sr", "mag", "cb", "vk", "touch", "tx", "tbpcol", "wspri", "trspd", "rmotion", "trs", "trm"]
            pins = sget(data, 'bd95pins:' + (sid or 'nobody'))
            nt = sget(data, 'bd95notif:' + (sid or 'nobody')) or []
            wall = bool(sid and st.get('wpimg') and rd('wall.jpg'))
            # (1.6.0 item 2) the widgets: the shell's own list while the page's is the one it replaced, else the page's
            wraw = data.get('bd95widgets:' + sid) if sid else None; own = None
            try: own = json.loads(rd('widgets.json', b'null'))
            except ValueError: pass
            wgown = bool(sid and own and own.get('was') == (wraw or ''))
            wg = own['list'] if wgown else (sget(data, 'bd95widgets:' + sid) if sid else None)
            K = K + ["nlv", "nlsched", "magz"]   # (1.6.0: Night light's strength and hours, the magnifier's zoom)
            return self.j({'ok': True, 'gen': L.get('gen', 1), 'acct': sid, 's': {k: st[k] for k in K if k in st},
                           'pins': pins if isinstance(pins, list) else ["explorer", "browser", "notepad", "settings"], 'notes': len(nt), 'wallpaper': wall, 'wpacct': sid if wall else '',
                           'widgets': wg if isinstance(wg, list) else [], 'wgown': wgown, 'wloc': sget(data, 'bd95wloc'), 'wunit': sget(data, 'bd95wunit') or '', 'cal': (sget(data, 'bd95cal:' + sid) if sid else None) or [], 'notif': nt if isinstance(nt, list) else [], 'kb': (sget(data, 'bd95kb:' + sid) if sid else None) or {}, 'sys': sget(data, 'bd95sys') or {}, 'ws': (sget(data, 'bd163ws:' + sid) if sid else None) or {}})
        if w == 'desktop/widgets':
            if m == 'POST':
                sid = s['id'] if s else ''; open(os.path.join(D, 'widgets.json'), 'w').write(json.dumps({'list': json.loads(b), 'was': data.get('bd95widgets:' + sid) or ''})); return self.j({'ok': True})
            x = rd('widgets.json'); return self.send(200, x) if x else self.err(404, 'none')
        if w == 'desktop/apps':
            # (1.6.0: each account's last one too, apps.ACCT.json, given for desktop/apps?acct=ACCT)
            import urllib.parse, re as _re; qa = urllib.parse.parse_qs(q or '').get('acct', [''])[0]
            if m == 'POST':
                open(os.path.join(D, 'apps.json'), 'wb').write(b)
                try: pa = json.loads(b).get('acct') or ''
                except ValueError: pa = ''
                if _re.fullmatch(r'[A-Za-z0-9-]{1,64}', pa): open(os.path.join(D, 'apps.' + pa + '.json'), 'wb').write(b)
                return self.j({'ok': True})
            given = (rd('apps.' + qa + '.json') if _re.fullmatch(r'[A-Za-z0-9-]{1,64}', qa) else None) or rd('apps.json')
            return self.send(200, given) if given else self.err(404, 'no list yet')
        if w == 'desktop/cells':
            if m == 'POST': open(os.path.join(D, 'cells.json'), 'wb').write(b); return self.j({'ok': True})
            return self.send(200, rd('cells.json', b'{}'))
        if w == 'desktop/wallpaper':
            if m == 'POST': open(os.path.join(D, 'wall.jpg'), 'wb').write(b); return self.j({'ok': True})
            x = rd('wall.jpg'); return self.send(200, x, 'image/jpeg') if x else self.err(404, 'no picture')
        if w == 'sys/status':   # (the release, as rudolf-update's status: Settings › About's Chromium row comes from it on both engines)
            return self.j({'ok': True, 'current': {'version': '1.6.0', 'serial': 2026120202, 'chromium': '142.0.7444.59', 'released': '2026-11-15'}, 'beta': False})   # (the header's build: 1.6.3 · r2026120202)
        if w == 'desktop/engine' and m == 'GET' and rd('engine'): return self.j(dict({'ok': True}, **json.loads(rd('engine'))[self.engine()]))   # (DIR/engine: rudolfd's answer for each engine's page)
        if w == 'stats': return self.j({'ok': True, 'cpu': 12.3, 'load': 0.2, 'memTotal': 8589934592, 'memFree': 4294967296, 'memAvailable': 5368709120})
        if w == 'devlink': return self.j({'ok': True, 'available': True, 'on': False})
        # (1.6.2 Part 34: the Scan app's case: one scanner found, what it can do)
        if w == 'scan/find': return self.j({'ok': True, 'scanners': [{'id': 'escl:http://192.168.1.30:80/eSCL', 'name': 'Office Scanner', 'model': 'Office Scanner', 'via': 'network', 'proto': 'eSCL'}]})
        if w == 'scan/caps': return self.j({'ok': True, 'sources': [{'source': 'flatbed', 'width': 215.9, 'height': 296.9, 'resolutions': [75, 100, 150, 200, 300]}, {'source': 'adf', 'width': 215.9, 'height': 296.9, 'resolutions': [75, 100, 150, 200, 300]}], 'modes': ['color', 'grey', 'bw']})
        if w == 'mic':   # (DIR/mic: the apps using a microphone, a JSON list; muted=0|1 kept, as rudolfd's)
            if m == 'POST': ST['micmuted'] = q == 'muted=1'
            return self.j({'ok': True, 'users': json.loads(rd('mic', b'[]')), 'muted': ST.get('micmuted', False)})
        if w == 'shell' and m == 'GET' and rd('shell'): return self.j(json.loads(rd('shell')))   # (1.6.3 Part 3: DIR/shell, rudolfd's real tabs' status for a case: active, the desktop in the shell)
        # (1.6.4, track M: the network pop-up's Wi-Fi part) DIR/wifi, a case's Wi-Fi: rudolfd's wifi/status, wifi/scan, wifi/bands and wifi/radios
        # answers ({"ok": true, "raw": wifi.sh's lines}) by request; the changes answered as rudolfd answers them, each kept in DIR/calls
        if w.startswith('wifi/') and rd('wifi'):
            W = json.loads(rd('wifi'))
            if w in W and (m == 'GET' or w == 'wifi/scan'): return self.j(W[w])
            if m == 'POST':
                note('POST ' + w + ('?' + q if q else '') + ' ' + b.decode(errors='replace').split('\n')[0])
                if w == 'wifi/connect': open(os.path.join(D, 'wifijob2'), 'w').write(b.decode(errors='replace').split('\n')[0])   # (its job, as rudolfd's: done at the next look)
                return self.j({'ok': True, 'message': 'Done.'})
        if w == 'job' and m == 'GET' and rd('wifi') and rd('wifijob2') is not None:
            n = rd('wifijob2').decode(errors='replace'); os.unlink(os.path.join(D, 'wifijob2')); return self.j({'ok': True, 'running': False, 'name': 'wifi', 'status': 0, 'log': 'Connected to ' + n})
        if w == 'vpn' and rd('vpn'): return self.j(json.loads(rd('vpn')))   # (1.6.2 Part 33: DIR/vpn, a case's VPNs, as rudolfd's GET vpn)
        if w == 'net/portal' and m == 'GET':   # (1.6.3 Part 24: rudolfd's GET net/portal, from DIR/net's "portal" when a case gives one)
            n = json.loads(rd('net')) if rd('net') else json.loads(rd('tm')).get('net') or {} if rd('tm') else {}   # (1.6.4 Part 16: else settings_rd.json's net, settings_t.js's SET_NOINET)
            return self.j({'ok': True, 'check': True, 'portal': n.get('portal') or {'state': 'none', 'url': '', 'since': 0, 'network': ''}})
        if w == 'net' and rd('net'): return self.j(json.loads(rd('net')))   # (1.6.0 Part 5: DIR/net, a case's own network list: mobile data)
        if w == 'net': return self.j({'ok': True, 'interfaces': [{'name': 'wlan0', 'ip': '192.168.1.5/24', 'state': 'up', 'wireless': True, 'virtual': False, 'default': True, 'ssid': 'Home', 'rssi': -55}]})
        if w == 'volume':   # (kept: set=N, muted=0|1, step=up|down, as rudolfd's)
            if m == 'POST':
                for kv in q.split('&'):
                    k, _, v = kv.partition('=')
                    if k == 'set' and v.isdigit(): ST['vol'] = max(0, min(100, int(v))); ST['muted'] = False
                    if k == 'muted': ST['muted'] = v == '1'
                    if k == 'step' and v == 'mute': ST['muted'] = not ST.get('muted', False)
                    elif k == 'step': ST['vol'] = max(0, min(100, ST.get('vol', 70) + (5 if v == 'up' else -5))); ST['muted'] = False
            return self.j({'ok': True, 'volume': ST.get('vol', 70), 'muted': ST.get('muted', False)})
        # (item 8) Linux's and Blitzen's state for the Phone screen's and Blitzen's windows (DIR/deb, DIR/ai: JSON, as the test sets them)
        # (1.6.4, winedesk163_t.js 7a-7b: a Desktop launcher's program -- "missing" for the "d-" ids in DIR/deb-gone, one a line)
        if w == 'debian/check':
            import urllib.parse; i = urllib.parse.parse_qs(q).get('id', [''])[0]
            return self.j({'ok': True, 'message': 'missing' if i in (rd('deb-gone') or b'').decode().split() else 'unknown'})
        if w == 'debian/status': return self.j(dict({'ok': True}, **json.loads(rd('deb', b'{}') or b'{}')))
        if w == 'ai/status': return self.j(dict({'ok': True}, **json.loads(rd('ai', b'{}') or b'{}')))
        if w in ('mobile/status', 'mobile/connect'):   # (1.6.0 Part 3: DIR/mobile, "connected" or "registered": a modem with its SIM unlocked)
            st = (rd('mobile', b'') or b'').decode().strip()
            if w == 'mobile/connect' and m == 'POST' and st:
                st = 'connected' if 'on=1' in q else 'registered'
                with open(os.path.join(D, 'mobile'), 'w') as f: f.write(st)
                return self.j({'ok': True, 'message': 'Connected' if st == 'connected' else 'Disconnected'})
            mods = [{'id': 0, 'maker': 'Quectel', 'model': 'EG25-G', 'state': st, 'failed': '', 'locked': '', 'sim': True, 'iface': 'wwan0' if st == 'connected' else ''}] if st else []
            return self.j({'ok': True, 'running': bool(st), 'modems': mods, 'notes': [], 'route': 'eth0', 'cellular': False})
        if w == 'mobile/airplane':   # (1.6.0 Part 2: quick settings' Airplane mode; DIR/airplane: 1 or 0)
            if m == 'POST':
                with open(os.path.join(D, 'airplane'), 'w') as f: f.write('1' if 'on=1' in q else '0')
            return self.j({'ok': True, 'on': rd('airplane', b'0').strip() == b'1'})
        if w == 'power/status': return self.j({'ok': True, 'ac': False, 'battery': {'name': 'BAT0', 'capacity': 81, 'status': 'Discharging'}, 'now': {'saver': False}})
        # (the memory guard's "which page process is the desktop's": the stand-in has no processes; answered, the page would keep its
        # processor busy for 0.6 s by performance.now(), which the test's clock holds still, and never finish)
        if w == 'memory/iam': return self.err(404, 'no processes here')
        if w == 'info': return self.j({'ok': True, 'backlight': rd('backlight') is not None, 'battery': [{'name': 'BAT0', 'type': 'Battery', 'capacity': 81, 'status': 'Discharging'}]})
        # (1.6.0) DIR/backlight: the screen's brightness (0-100), as rudolfd's brightness and brightness/step (hotkey's 5 % steps, at least 5 %)
        if w in ('brightness', 'brightness/step'):
            x = rd('backlight')
            if x is None: return self.err(404, 'this screen has no adjustable backlight')
            v = int(x.strip() or b'70')
            if m == 'POST':
                if w == 'brightness/step': v = max(5, min(100, v + (5 if 'd=up' in q else -5)))
                elif 'value=' in q: v = max(5, min(100, int(q.split('value=')[1].split('&')[0] or 0)))
                with open(os.path.join(D, 'backlight'), 'w') as f: f.write(str(v))
            return self.j({'ok': True, 'brightness': v})
        # (2026-11-16) DIR/progs: the programs rudolfd knows, as on the owner's Vivobook (appsbeh_t.js): a Library web app (Ember Reach), a
        # Flatpak app (Discord), a Windows program in Debian's Wine (Starport GE); their icons are a plain square made here (no one's logo)
        if rd('progs') is not None:
            # (2026-11-17, the owner's Vivobook: Discord and Steam slow to open on Native, or never) DIR/slowapps: rudolfd's lists of the
            # installed programs answered after that many seconds, as a slow disk and a busy start may make them
            if w in ('pkg/status', 'apps/installed', 'debian/apps', 'debian/status') and (rd('slowapps') or '').strip(): time.sleep(float(rd('slowapps')))
            if w == 'pkg/status': return self.j({'ok': True, 'installed': [{'name': 'rudolf-emberreach', 'title': 'Ember Reach', 'kind': 'webapp', 'icon': '\U0001f525', 'entry': 'www/index.html', 'mounted': True, 'summary': 'A Library game', 'version': '1.0'}], 'available': [], 'sources': []})
            if w == 'apps/installed': return self.j({'ok': True, 'apps': [{'id': 'com.discordapp.Discord', 'name': 'Discord', 'launchers': [{'desktop': 'com.discordapp.Discord.desktop', 'name': 'Discord', 'icon': 'com.discordapp.Discord', 'mime': '', 'wmclass': 'discord', 'cats': 'Network;'}]}]})
            if w == 'debian/status': return self.j({'ok': True, 'installed': True, 'running': False})
            if w == 'debian/apps': return self.j({'ok': True, 'apps': [{'id': 'starport-ge', 'name': 'Starport GE', 'icon': '/usr/share/pixmaps/starport-ge.png', 'mime': '', 'wmclass': 'starport.exe', 'categories': 'Game;', 'menu': True}]})
            if w in ('apps/icon', 'debian/icon'): return self.send(200, square_png((200, 40, 160) if w == 'apps/icon' else (40, 160, 200)), 'image/png')
            if w in ('apps/run', 'debian/launch', 'pkg/run'): return self.j({'ok': True}) if m == 'POST' else self.err(400, 'use POST')   # (rudolfd: every one of them is POST only)
        # (1.6.1 Part 1) DIR/monitors: the monitors as rudolf-display --monitors writes them (/run/rudolf/monitors); screen/arrange
        # does what screenctl arrange and rudolf-display do: the main one first, the others to its right in that order, their workspaces
        if w == 'screen':
            mons = rd('monitors')
            return self.j({'ok': True, 'res': 'auto', 'fps': 60, 'display': 'gpu', 'monitors': json.loads(mons) if mons else None})
        if w == 'screen/arrange' and m == 'POST':
            mons = rd('monitors'); spec = monunq(q.partition('set=')[2].split('&')[0])
            if not mons: return self.err(400, 'the monitors are not known')
            M = json.loads(mons); by = {x['name']: x for x in M['monitors']}; L = []; x0 = 0
            for it in spec.split(','):
                n, _, ws = it.partition('=')
                if n not in by: return self.err(400, 'not the monitors plugged in')
                o = dict(by[n], ws=int(ws), main=not L, x=x0, y=0); x0 += o['w']; L.append(o)
            if len(L) != len(by): return self.err(400, 'not the monitors plugged in')
            M['monitors'] = L
            with open(os.path.join(D, 'monitors'), 'w') as f: f.write(json.dumps(M))
            return self.j({'ok': True, 'message': 'the displays are arranged anew'})
        if w == 'bootmenu': return self.j(dict({'ok': True, 'uefi': True, 'loader': True, 'windows': []}, **json.loads(rd('bootmenu', b'{}') or b'{}')))
        return self.j({'ok': True})
def square_png(c, n=48):   # (a plain square of one colour: a stand-in for a program's own icon)
    import zlib, struct
    raw = b''.join(b'\x00' + bytes(c) * n for _ in range(n))
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b'')
class S(http.server.ThreadingHTTPServer):
    daemon_threads = True
    def handle_error(self, *a): pass
S(('127.0.0.1', PORT), H).serve_forever()
