# 1.5.9 (plan Part 12): a stand-in rudolfd for rudolf-native's tests (native59_t.sh). Serves the real desktop page
# (iso/www, with the token and the account's storage put in as rudolfd's lsync copy would) and the desktop/* requests
# as rudolfd-desktop.inc answers them, from files in DIR the test changes:
#   DIR/settings.json  what desktop/settings answers (its "gen" goes up whenever the file changes)
#   DIR/ls.json, DIR/keys.json   the page's storage and Ann's keys (fixtures/deskls.js)
#   DIR/calls          every request, one per line (the test reads it)
#   DIR/wall.jpg       a picture of your own
#   DIR/apps.json      the start menu's list as the page gave it (POST desktop/apps), else a small one (always, while DIR/apps-fixed is there)
#   DIR/devlink.json   the development link's state (devlink: off when missing)
#   DIR/remote.json    remote access's state (remote: off when missing); an answer removes the question, End the session (1.6.3)
#   DIR/btask.json     Bluetooth's pairing question (bt/ask: none when missing); an answer removes it (1.6.3)
#   DIR/usbhold.json   a new keyboard's question (GET usb/hold's ask: none when missing); its answer removes it (1.6.4)
#   DIR/btfiles        (when there) bt/files answered as rudolfd-btfiles.inc does (fixtures/btfiles_rd.py; POST test/btfiles sets it, 1.6.4)
#   DIR/page.html      (when there) served as the page instead of the desktop page: a plain page for the window
#                      manager's checks (a drop-down)
#   DIR/iwa-id         (when there) the shell's ID, served as /iwa/id (Oracle in the shell: oracle_native_t.sh)
#   DIR/dl-dir         (when there) the path of Chromium's download folder (Downloads/.incoming): dl/incoming, dl/read and
#                      dl/file as rudolfd answers them for it (oracle_native_t.sh); each dl/ request is noted with the engine
#                      that asked ("chrome" or "webkit", from its User-Agent)
#   DIR/idbm/          (when there) rudolfd's mirror of the pages' databases (rudolfd.c api_idbm), so a file one engine's page
#                      saved (Oracle's, in Chromium) is seen by a page started after it in the other (a WebKit window)
#   DIR/inject.js      (when there) a script given to the page before its own (a test's: no network status here)
#   DIR/torwin-fix     (when there) the path of fixtures/torwinapi.c built: torwin/* answered by rudolfd's own code (16.2)
#   DIR/tor-on         (made by tor/start) rudolfd's Tor stood in: tor/status says on (1.5.9, plan 16.1)
#   DIR/settings-from-ls   (when there at its start, 1.6.5) desktop/settings' "s" is bd95set:ID of the storage copy (DIR/lsfile.json), the keys rudolfd gives
#   DIR/engine.json    (when there, 1.6.5) desktop/engine's answer
#   DIR/stats-on, DIR/shell.json, DIR/lsync.json   (1.6.0) stats answered; the shell's state; the pages' last lsync copy
#   DIR/health-on, DIR/system.json, DIR/sleep-ms   (1.6.0, hwcnative160_t.sh) the health log, the system's answer, sleep as rudolfd's
#   DIR/drop-fix       (when there, 1.6.1) fixtures/dropapi.c's command line: desktop/dropped answered by rudolfd's own code
#   DIR/procs-fix      (when there, 1.6.4 Part 6 item 3) fixtures/procs164.c's command line: processes answered by rudolfd's own
#                      code (its "pages" and "oframes"), so a tab's tooltip's memory is the daemon's own reply
#   DIR/lxprog-fix     (when there, 1.6.2) fixtures/lxprogapi.c's command line: portal/progress answered by rudolfd's own code
#   DIR/portal/        (when there, 1.6.0) the Rudolf portal's requests: req/ID.json listed by portal/poll; portal/answer writes
#                      resp/ID.json, removes the request and adds "ID ANSWER" to portal/answers
#   DIR/plan.json      (when there, 1.6.0 Part 12 item 12: svc160_t.sh) given as test/plan to the test's script in the pages
#                      (fixtures/svc160_inject.js); DIR/next-events: rudolfd's next events (given once by
#                      events/wait); DIR/mobnotes.json:
#                      the cellular notices (mobile/notes, those after since); DIR/mic.json: the apps using a microphone (mic)
#   DIR/hotkey         (when there) the path of Rudolf OS's hotkey script: mic and volume answered through it as rudolfd does
#                      (the sound server: pactl, PULSE_SERVER from the environment)
#   DIR/tm.json        (when there, 1.6.2 Part 38) Task Manager's answers (fixtures/tm62.json: a made-up laptop): system, processes,
#                      stats, net, info, memory/breakdown; proc/end, service/restart and memory/dropcache answered as done
# Ann's password is in keys.json; a wrong one gets the page's message.   python3 native_rd.py PORT DIR
import time, http.server, json, os, re, sys, threading
PORT = int(sys.argv[1]); D = sys.argv[2]; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from btfiles_rd import BtFiles; BTF = BtFiles(os.path.join(D, 'dh')); WWW = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../www')
TOK = 'tok59native'; ST = {'session': None, 'locked': False, 'gen': 1, 'mt': 0}
LOCK = threading.Lock()
def rd(n, d=None):
    try: return open(os.path.join(D, n), 'rb').read()
    except OSError: return d
def note(s):
    with LOCK: open(os.path.join(D, 'calls'), 'a').write(s + '\n')
KEYS = json.loads(rd('keys.json', b'{}'))
def rdkeys():   # (the settings rudolfd gives the native shell, read out of its own source)
    t = open(os.environ.get('RD_DESKTOP_INC') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../sys/rudolfd-desktop.inc'), encoding='utf-8').read(); t = t[t.index('static void api_desktop_settings('):]
    return [k for n in ('KEYS', 'K2') for k in re.findall(r'"(\w+)"', re.search(r'const %s\[\] = \{(.*?)\}' % n, t, re.S).group(1))]
RDKEYS = rdkeys() if rd('settings-from-ls') is not None else []
LS = json.loads(rd('ls.json', b'{"data":{}}'))['data']
# the page's storage, put in before the page's own code runs (as rudolfd's lsync copy is)
INJ = ('<script>window.RUDOLFD={token:"%s",base:"",boot:"uefi",media:"disk",live:0,recovery:0,engine:"native"};'
       '(function(){var L=%s;try{if(!localStorage.getItem("bd95user"))for(var k in L)localStorage.setItem(k,L[k])}catch(e){}})();</script>') % (TOK, json.dumps(LS).replace('</', '<\\/'))
# (1.6.0, when DIR/lsjs is there) the pages send their storage here (lsync) as they do to rudolfd: since 1.6.3 (Part 20, item 3b)
# rudolfd hands the page its values as data (rudolfd-boot), and the page's own first script starts the storage copy, as here
class H(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.0'
    def log_message(self, *a): pass
    def send(self, code, body, ctype='application/json'):
        b = body.encode() if isinstance(body, str) else body
        # (1.6.5, poll165_t.sh) DIR/slow.json {"API PATH": ms, "*": ms}: the answer as it was when asked, given that much later
        sl = rd('slow.json') if self.path.startswith('/api/') else None
        if sl:
            try: m = json.loads(sl); w = self.path[5:].partition('?')[0]; time.sleep(min(60000, m.get(w, m.get('*', 0) if w not in ('events/wait', 'portal/poll') else 0)) / 1000)
            except ValueError: pass
        try:
            self.send_response(code); self.send_header('content-type', ctype); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
        except Exception: pass
    def j(self, o, code=200): self.send(code, json.dumps(o))
    def fido(self, o):
        """(1.6.1) the key step: 401 need key first; with k, the touch the test set in D/fidotouch (ok, or a wrong key)"""
        open(os.path.join(D, 'fidocalls'), 'a').write(('k' if o.get('k') else 'p') + '\n')
        if not o.get('k'): return self.send(401, json.dumps({'ok': False, 'need': 'key', 'error': 'Touch your security key.'}).encode())
        if (rd('fidotouch', b'') or b'').strip() != b'ok': return self.send(403, json.dumps({'ok': False, 'need': 'key', 'error': "This security key is not one of this account's keys."}).encode())
        return None
    def err(self, code, m): self.j({'ok': False, 'error': m}, code)
    def body(self):
        n = int(self.headers.get('content-length') or 0); return self.rfile.read(n) if n else b''
    def do_GET(self): self.go('GET')
    def do_HEAD(self): self.go('HEAD')
    def do_POST(self): self.go('POST')
    def go(self, m):
        u, _, q = self.path.partition('?'); b = self.body() if m == 'POST' else b''
        if u.startswith('/api/'):
            ua = self.headers.get('User-Agent') or ''
            note('%s %s%s%s' % (m, u[5:], '?' + q if q else '', (' [%s]' % ('chrome' if 'Chrome/' in ua else 'webkit')) if u.startswith('/api/dl/') else ''))
            if self.headers.get('X-Rudolf-Token') != TOK: return self.err(403, 'missing token')
            return self.api(m, u[5:], q, b)
        if u in ('/', '/index.html'):
            note('PAGE /')
            # (DIR/page.html, when there: served instead of the desktop page, for the window manager's checks)
            alt = rd('page.html')
            if alt is not None: return self.send(200, alt, 'text/html; charset=utf-8')
            # (1.6.1 Part 23 B, stage 2: the apps' page for /?oa=ID, as rudolfd gives it: a/ID.html, served as the page)
            pg = 'index.html'; oa = (re.match(r'(?:.*&)?oa=([0-9a-f]{16})(?:&|$)', q or '') or [None, None])[1]
            if oa and os.path.isfile(os.path.join(WWW, 'a', oa + '.html')) and '<script>window.__OAPAGE=1;' in open(os.path.join(WWW, 'a', oa + '.html'), encoding='utf-8').read(): pg = 'a/' + oa + '.html'; note('PAGE oa')
            return self.send(200, open(os.path.join(WWW, pg), encoding='utf-8').read().replace('<head>', '<head>' + INJ + (('<script type="application/json" id="rudolf-ls">%s</script><script type="application/json" id="rudolfd-boot">{"token":"%s","base":"","boot":"uefi","media":"disk","live":0,"recovery":0,"engine":"native"}</script>' % ((rd('lsfile.json') or b'').decode().replace('<', '\\u003c'), TOK)) if rd('lsjs') is not None else '') + ('<script>%s</script>' % rd('inject.js').decode() if rd('inject.js') else ''), 1), 'text/html; charset=utf-8')
        if u == '/iwa/id' and rd('iwa-id') is not None: return self.send(200, rd('iwa-id'), 'text/plain')
        f = os.path.normpath(os.path.join(WWW, u.lstrip('/')))
        if f.startswith(os.path.normpath(WWW)) and os.path.isfile(f):
            ct = {'.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm'}.get(os.path.splitext(f)[1], 'application/octet-stream')
            if m == 'HEAD':
                try: self.send_response(200); self.send_header('content-type', ct); self.send_header('content-length', str(os.path.getsize(f))); self.end_headers()
                except Exception: pass
                return
            return self.send(200, open(f, 'rb').read(), ct)
        self.send(404, 'not found', 'text/plain')
    def api(self, m, w, q, b):
        s = ST
        # (1.6.1 Part 19, gamemode161_native_t.sh) game mode: on unless DIR/gamemode-off
        if w.startswith('game/'): return self.j({'ok': True, 'enabled': rd('gamemode-off') is None, 'on': w != 'game/off', 'sources': [], 'games': []})
        if w == 'events/wait':
            import time
            for _ in range(6):
                e = rd('next-events') if os.path.isfile(os.path.join(D, 'next-events')) else None
                if e is not None:
                    try: os.unlink(os.path.join(D, 'next-events'))
                    except OSError: pass
                    return self.j({'ok': True, 'events': e.decode()})
                time.sleep(0.5)
            return self.j({'ok': True, 'events': ''})
        if w == 'test/plan': return self.send(200, rd('plan.json', b'{}'))
        if w == 'test/slow':   # (1.6.1, rest161_t.sh: a request still going, as a download is)
            import time, urllib.parse; time.sleep(min(60, int(urllib.parse.parse_qs(q).get('ms', ['1000'])[0] or 1000) / 1000)); return self.j({'ok': True})
        if w == 'test/list' and m == 'POST':
            import re, urllib.parse; k = urllib.parse.parse_qs(q).get('k', [''])[0]
            if re.fullmatch('[a-z0-9-]{1,40}', k): open(os.path.join(D, 'list-%s.json' % k), 'wb').write(b)
            return self.j({'ok': True})
        if w == 'mobile/notes' and rd('mobnotes.json') is not None:
            import urllib.parse; since = int(urllib.parse.parse_qs(q).get('since', ['0'])[0] or 0); L = json.loads(rd('mobnotes.json'))
            return self.j({'ok': True, 'notes': [x for x in L if x['n'] > since] if since else [], 'last': max([x['n'] for x in L] or [0])})
        # (1.6.5, poll165_t.sh) DIR/idle-ms: how long nobody has been there; DIR/power.json: GET power/status
        if w == 'idle' and rd('idle-ms') is not None: return self.j({'ok': True, 'idle': int(rd('idle-ms'))})
        if w == 'power/status' and rd('power.json') is not None: return self.send(200, rd('power.json'))
        if w == 'mic' and rd('mic.json') is not None and rd('hotkey') is None: return self.send(200, rd('mic.json'))
        if w == 'desktop/accounts':
            return self.j({'ok': True, 'setup': True, 'guest': True, 'last': 'uAnnA1b2', 'accounts': [{'id': 'uAnnA1b2', 'n': 'Ann', 'r': 'admin', 'key': False, 'old': False}, {'id': 'uBobC3d4', 'n': 'Bob', 'r': 'user', 'key': False, 'old': False}]})
        if w in ('desktop/login', 'desktop/logout', 'desktop/lock', 'desktop/unlock') and m != 'POST': return self.err(405, 'POST')   # (rudolfd: each of them POST only)
        if w == 'desktop/login':
            o = json.loads(b or b'{}')
            if o.get('guest'): s['session'] = {'ok': True, 'id': 'guest', 'n': 'Guest', 'r': 'guest', 'pk': '', 'fk': ''}; return self.j({'ok': True, 'id': 'guest', 'n': 'Guest', 'r': 'guest'})
            k = KEYS.get('Ann')
            if (o.get('n') or '').lower() != 'ann' or not k or o.get('p') != k['pw']: return self.err(403, 'The user name or password is incorrect.')
            if rd('fidokey') is not None:   # (1.6.1, nativekey161_t.sh: Ann has security keys, as rudolfd-fido.inc answers)
                r = self.fido(o)
                if r: return r
            s['session'] = {'ok': True, 'id': k['id'], 'n': 'Ann', 'r': 'admin', 'pk': k['pk'], 'fk': k['fk']}; s['locked'] = False
            return self.j({'ok': True, 'id': k['id'], 'n': 'Ann', 'r': 'admin'})
        if w == 'desktop/session':
            if not s['session']: return self.err(404, 'no native session')
            if s['locked']: return self.err(423, 'the screen is locked')
            return self.j(s['session'])
        if w == 'desktop/logout': s['session'] = None; s['locked'] = False; return self.j({'ok': True, 'message': 'signed out'})
        if w == 'desktop/lock': s['locked'] = True; return self.j({'ok': True})
        if w == 'fp/status':   # (1.6.3 Part 2, nativefp163_t.sh: D/fpready when a finger is taken now)
            return self.j({'ok': True, 'helper': True, 'readers': [{'name': 'Reader'}], 'ready': rd('fpready') is not None})
        if w == 'fp/cancel':
            if m != 'POST': return self.err(405, 'POST')   # (rudolfd-fprint.inc:223: POST, and after fp/progress)
            open(os.path.join(D, 'fpcalls'), 'a').write('cancel\n'); return self.j({'ok': True})
        if w == 'desktop/unlock' and (b'"f"' in (b or b'') or b'"ft"' in (b or b'')):
            o = json.loads(b or b'{}'); open(os.path.join(D, 'fpcalls'), 'a').write(('ft %s' % o.get('c') if o.get('ft') else 'f') + '\n')
            if o.get('ft'):
                if o['ft'] != 'f' * 32: return self.send(403, json.dumps({'ok': False, 'error': "The finger's time ran out."}).encode())
                if o.get('c') != '123456': return self.send(403, json.dumps({'ok': False, 'need': 'code', 'ft': 'f' * 32, 'error': 'That code is not right.'}).encode())
                s['locked'] = False; return self.j({'ok': True, 'message': 'unlocked'})
            for _ in range(80):   # (20 s, as rudolfd's; the test puts the finger: the first line of D/fpanswer, ok, no or code)
                q = (rd('fpanswer', b'') or b'').decode().split('\n')
                if q and q[0]:
                    open(os.path.join(D, 'fpanswer'), 'w').write('\n'.join(q[1:])); a = q[0]
                    if a == 'ok': s['locked'] = False; return self.j({'ok': True, 'message': 'unlocked'})
                    if a == 'code': return self.send(401, json.dumps({'ok': False, 'need': 'code', 'ft': 'f' * 32, 'error': 'Enter the 6-digit code from your authenticator app.'}).encode())
                    if a == 'tries': return self.send(423, json.dumps({'ok': False, 'need': 'password', 'why': 'tries', 'error': 'Too many fingers were not recognised: use your password.'}).encode())
                    return self.send(403, json.dumps({'ok': False, 'left': 4, 'error': 'That finger was not recognised.'}).encode())
                time.sleep(0.25)
            return self.send(408, json.dumps({'ok': False, 'code': 'timeout'}).encode())
        if w == 'desktop/unlock':
            o = json.loads(b or b'{}')
            if o.get('p') != KEYS['Ann']['pw']: return self.err(403, 'The password is incorrect.')
            if rd('fidokey') is not None:
                r = self.fido(o)
                if r: return r
            s['locked'] = False; return self.j({'ok': True})
        if w == 'desktop/engine' and m == 'GET' and rd('engine.json'): return self.send(200, rd('engine.json'))
        if w == 'desktop/settings':
            p = os.path.join(D, 'settings.json'); mt = os.path.getmtime(p) if os.path.exists(p) else 0
            if mt != s['mt']: s['mt'] = mt; s['gen'] += 1
            o = json.loads(rd('settings.json', b'{}')); o.update({'ok': True, 'gen': s['gen'], 'acct': s['session']['id'] if s['session'] else ''})
            if rd('settings-from-ls') is not None and s['session']:   # (1.6.5, native_comprow165_t.sh: the account's own, as rudolfd's api_desktop_settings gives them: the keys in its list and no other)
                f = json.loads(rd('lsfile.json', b'{"gen":0,"data":{}}')); m = json.loads(f['data'].get('bd95set:' + s['session']['id']) or '{}')
                o['s'] = {k: m[k] for k in RDKEYS if k in m}; o['gen'] += f['gen'] * 1000
            if not s['session']: o.update({'pins': [], 'notes': 0, 'wallpaper': False})
            o['wpacct'] = s['session']['id'] if s['session'] and o.get('wallpaper') else ''
            return self.j(o)
        # (1.6.3) Debian's programs, for the tests that ask for them (DIR/deb-apps, as DIR/apps-fixed): a Windows program's own
        # launcher (in the Start menu) and Wine's loader (a launcher kept out of the menus, "menu": false: Open with only). The
        # page puts both among its apps, and the start menu's search leaves the loader out. Without the marker a test's desktop
        # has no Debian, as before.
        if w in ('debian/status', 'debian/apps', 'debian/icon') and rd('deb-apps') is None: return self.err(404, 'no Debian')
        if w == 'debian/status': return self.j({'ok': True, 'installed': 1, 'version': '13.7', 'running': 1})
        if w == 'debian/apps': return self.j({'ok': True, 'apps': [
            {'id': 'wine', 'name': 'Wine Windows Program Loader', 'wmclass': '', 'mime': 'application/x-ms-dos-executable;application/x-msi;application/x-ms-shortcut;application/x-bat;', 'categories': '', 'icon': '', 'menu': False}]})
        if w == 'debian/icon': return self.err(404, 'no picture')
        if w == 'desktop/apps':
            # (what the page gives, after a page signed in, is kept and given back, as rudolfd does)
            # (1.6.0: each account's last one too, apps.ACCT.json, given for desktop/apps?acct=ACCT)
            import urllib.parse, re as _re; qa = urllib.parse.parse_qs(q or '').get('acct', [''])[0]
            if m == 'POST':
                open(os.path.join(D, 'apps.json'), 'wb').write(b)
                try: pa = json.loads(b).get('acct') or ''
                except ValueError: pa = ''
                if _re.fullmatch(r'[A-Za-z0-9-]{1,64}', pa): open(os.path.join(D, 'apps.' + pa + '.json'), 'wb').write(b)
                return self.j({'ok': True})
            given = (rd('apps.' + qa + '.json') if _re.fullmatch(r'[A-Za-z0-9-]{1,64}', qa) else None) or rd('apps.json')
            if rd('apps-fixed') is not None: given = None   # (DIR/apps-fixed: this list, whatever the pages gave: a test's places)
            if given: return self.send(200, given)
            apps = [{'k': 'notepad', 'name': 'Notepad', 'icon': '🗒️', 'kw': 'text', 'ic': 'notepad'}, {'k': 'calc', 'name': 'Calculator', 'icon': '🧮', 'kw': 'sums'},
                    {'k': 'settings', 'name': 'Settings', 'icon': '⚙️', 'kw': ''}, {'k': 'clock', 'name': 'Clock', 'icon': '⏰', 'kw': 'alarm'}]
            dyn = {}
            try:
                import re
                h = open(os.path.join(WWW, 'index.html'), encoding='utf-8').read(); mm = re.search(r'const DYN=(\{.*?\});', h)
                for k, v in json.loads(mm.group(1)).items(): dyn[k] = {'n': v.get('n', k), 'd': v.get('d', ''), 'l': v.get('l', '')}
            except Exception: pass
            # Notepad's picture: a green square (a PNG, as the page makes them from its icons)
            import base64, struct, zlib
            def png(w, h, rgb):
                raw = b''.join(b'\0' + bytes(rgb) * w for _ in range(h)); ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
                return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b'')
            icons = {'notepad': 'data:image/png;base64,' + base64.b64encode(png(48, 48, (16, 185, 129))).decode()}
            # the desktop's icons as the page lists them for the account, and the page's places (1.6.0 Part 12, item 1)
            desk = [{'n': 'Notepad', 'k': 'notepad', 'kind': 'app', 'ic': 'notepad', 'icon': '🗒️'}, {'n': 'Calculator', 'k': 'calc', 'kind': 'app', 'ic': '', 'icon': '🧮'},
                    {'n': 'My Computer', 'k': 'explorer', 'kind': 'computer', 'ic': '', 'icon': '🖥️'}]
            # the start menu's rows as the page gives them (1.6.0 Part 12: the shell draws the page's menu)
            row = lambda a, t, ic='': {'t': 'li', 'a': a, 'v': '', 'cls': '', 'txt': t, 'ic': ic, 'emo': '', 'op': 1, 'fs': 14, 'fw': 400, 'col': 'rgb(0, 0, 0)', 'pl': 10, 'pt': 7, 'pb': 7, 'ls': 0, 'up': False}
            menu = [row('notepad', 'Notepad', 'notepad'), row('calc', '🧮 Calculator'), row('clock', '⏰ Clock'), {'t': 'hr'}, row('settings', '⚙️ Settings'), {'t': 'hr'}, row('logoff', '🚪 Log Off'), row('off', '🔌 Shut Down...')]
            return self.j({'ok': True, 'apps': apps, 'bg': dyn, 'icons': icons, 'ver': '9.9.9', 'desk': desk, 'cells': {'Calculator': [2, 1]}, 'is': 100, 'menu': menu,
                           'acct': s['session']['id'] if s['session'] else ''})
        if w == 'desktop/cells':
            if m == 'POST': open(os.path.join(D, 'cells.json'), 'wb').write(b); return self.j({'ok': True})
            return self.send(200, rd('cells.json', b'{}'))
        if w == 'desktop/wallpaper':
            x = rd('wall.jpg'); return self.send(200, x, 'image/jpeg') if x else self.err(404, 'no picture')
        # the development link: DIR/devlink.json as rudolfd's devlink answers (off when missing); End now removes it,
        # an answer removes the question
        if w == 'devlink': return self.j(json.loads(rd('devlink.json', b'{"ok":true,"available":true,"on":false}')))
        if w == 'devlink/off':
            try: os.unlink(os.path.join(D, 'devlink.json'))
            except OSError: pass
            return self.j({'ok': True})
        # (1.6.3) remote access and Bluetooth's pairing question, asked by the native shell itself
        if w == 'remote': return self.j(json.loads(rd('remote.json', b'{"ok":true,"on":false,"session":null,"pending":null}')))
        if w in ('remote/answer', 'remote/end') and m == 'POST':
            o = json.loads(rd('remote.json', b'{}')); o['pending' if w == 'remote/answer' else 'session'] = None
            open(os.path.join(D, 'remote.json'), 'w').write(json.dumps(o)); return self.j({'ok': True})
        # (1.6.4 Part 13, usbask164_t.sh) a new keyboard's question: DIR/usbhold.json is GET usb/hold's "ask" (none when missing);
        # an answer for the device asked about removes it; for another, 409 as rudolfd (that device was not asked about)
        if w == 'usb/hold': x = rd('usbhold.json'); return self.j({'ok': True, 'locked': False, 'asker': True, 'keyboard': True, 'held': [], 'ask': json.loads(x) if x else None, 'kept': []})
        if w in ('usb/hold/allow', 'usb/hold/deny') and m == 'POST':
            import urllib.parse; x = rd('usbhold.json'); dv = urllib.parse.parse_qs(q or '').get('dev', [''])[0]
            if not x or json.loads(x).get('dev') != dv: return self.err(409, 'that device was not asked about')
            os.unlink(os.path.join(D, 'usbhold.json')); return self.j({'ok': True, 'message': 'allowed' if w.endswith('allow') else 'not allowed'})
        if w.startswith('usb/hold/') and m == 'POST': return self.j({'ok': True})
        # (1.6.5 Part 22) a USB network adapter that waits: usbhold.json's with "net"; its no removes the question
        if w == 'net/adapters': x = json.loads(rd('usbhold.json') or b'null'); x = x if x and x.get('net') else None; return self.j({'ok': True, 'adapters': [x] if x else [], 'ask': x})
        if w == 'net/adapter/deny' and m == 'POST':
            try: os.unlink(os.path.join(D, 'usbhold.json'))
            except OSError: pass
            return self.j({'ok': True, 'message': 'not allowed'})
        # (1.6.4 Part 20, item 7, bfask164_t.sh) DIR/btfiles: files by Bluetooth answered as rudolfd-btfiles.inc does (fixtures/btfiles_rd.py), set by test/btfiles
        if rd('btfiles') is not None and (w in ('bt/files', 'test/btfiles') or w.startswith('bt/files/')):
            c, o = BTF.test(m, b) if w == 'test/btfiles' else BTF.handle(m, w, q, b); return self.j(o, c)
        if w == 'bt/ask':
            x = rd('btask.json'); return self.j({'ok': True, 'ask': json.loads(x) if x else None})
        if w == 'bt/answer' and m == 'POST':
            try: os.unlink(os.path.join(D, 'btask.json'))
            except OSError: pass
            return self.j({'ok': True})
        if w == 'devlink/answer':
            o = json.loads(rd('devlink.json', b'{}')); o.pop('pending', None); open(os.path.join(D, 'devlink.json'), 'w').write(json.dumps(o)); return self.j({'ok': True})
        # (1.6.1 Part 13) a file dropped from outside, read for the page: rudolfd's own desktop/dropped (fixtures/dropapi.c; DIR/drop-fix:
        # its command line, tab-separated, without the request)
        if w == 'desktop/dropped' and rd('drop-fix'):
            import subprocess
            raw = os.path.join(D, 'drop-raw.%d' % threading.get_ident())
            o = subprocess.run(rd('drop-fix').decode().strip().split('\t') + ['-serve', 'GET %s?%s' % (w, q)], env=dict(os.environ, DROPAPI_RAW=raw), capture_output=True, timeout=60).stdout.decode('latin-1')
            st = o.split('|')[0].split(); code = int(st[1]) if len(st) > 1 and st[1].isdigit() else 500
            try: body = open(raw, 'rb').read(); os.unlink(raw)
            except OSError: body = b''
            return self.send(code, body, 'application/octet-stream' if code == 200 else 'application/json')
        # (1.6.4 Part 6, item 3) rudolfd's own processes reply (fixtures/procs164.c, compiled from rudolfd.c: each page's and each of
        # Oracle's tabs' memory, "pages" and "oframes"), its command line in DIR/procs-fix; the body as it is, so the tooltip's
        # memory on Native comes from the real pair, rudolf-launch's trace and the daemon's own reply
        if w == 'processes' and rd('procs-fix'):
            import subprocess
            o = subprocess.run(rd('procs-fix').decode().strip().split('\t') + ['-serve', 'GET %s?%s' % (w, q)], capture_output=True, timeout=60).stdout.decode('latin-1')
            st, _, body = o.strip().partition('|'); sp = st.split(); code = int(sp[1]) if len(sp) > 1 and sp[1].isdigit() else 500
            return self.send(code, body, 'application/json')
        # (1.5.9, plan 16.2) Standard's Tor windows: rudolfd's own torwin/* (fixtures/torwinapi.c, its path in DIR/torwin-fix)
        if w.startswith('torwin/') and rd('torwin-fix'):
            import subprocess
            o = subprocess.run([rd('torwin-fix').decode().strip(), '%s %s%s' % (m, w, '?' + q if q else '')], capture_output=True, timeout=30).stdout.decode()
            st, _, body = o.strip().partition('|'); code = int(st.split()[1]) if len(st.split()) > 1 and st.split()[1].isdigit() else 500
            return self.send(code, body)
        # (1.5.9, plan 16.1) rudolfd's Tor, stood in: on once started (DIR/tor-on), off when stopped at once
        if w in ('tor/start', 'tor/stop', 'tor/status'):
            if w == 'tor/start' and m == 'POST': open(os.path.join(D, 'tor-on'), 'w').write('1')
            if w == 'tor/stop' and m == 'POST' and 'now=1' in q:
                try: os.unlink(os.path.join(D, 'tor-on'))
                except OSError: pass
            on = os.path.exists(os.path.join(D, 'tor-on'))
            return self.j({'ok': True, 'state': 'on' if on else 'off', 'pct': 100 if on else 0, 'line': '', 'secs': 1, 'stopping': False})
        # (1.6.2 Part 38, lean162_t.js) Task Manager's answers, when DIR/tm.json is there (fixtures/tm62.json: a made-up laptop): system,
        # processes, stats, net, info, memory/breakdown; ending a process and restarting a service answered as done, and noted
        if rd('tm.json') is not None:
            T = json.loads(rd('tm.json'))
            if w in T: return self.j(T[w])
            if w in ('proc/end', 'service/restart', 'memory/dropcache') and m == 'POST': return self.j({'ok': True, 'ended': 1, 'freed': 1 << 20, 'message': 'ok'})
        if w == 'net': return self.j({'ok': True, 'interfaces': [{'name': 'lo', 'ip': '127.0.0.1', 'state': 'up', 'wireless': False}, {'name': 'wlan0', 'ip': '192.168.1.5', 'state': 'up', 'wireless': True}]})
        if w.startswith('dl/') and rd('dl-dir') is not None: return self.dl(m, w[3:], q)
        if w in ('mic', 'volume') and rd('hotkey') is not None: return self.hotkey(m, w, q)
        if w.startswith('idbm/') and os.path.isdir(os.path.join(D, 'idbm')): return self.idbm(m, w[5:], q, b)
        # (1.6.5, once165_t.sh) DIR/vol.json {"volume", "muted"}: kept, as rudolfd's (a volume set also undoes a mute); DIR/ANSWER.json for what the
        # pop-ups and the power dialog ask: vpn, bootmenu, mobile-status; DIR/airplane: 1 or 0; DIR/mic-kept.json: the microphone's mute kept
        if w == 'volume' and rd('vol.json') is not None:
            import urllib.parse; a = {k: v[0] for k, v in urllib.parse.parse_qs(q).items()}
            with LOCK:
                v = json.loads(rd('vol.json'))
                if m == 'POST':
                    if rd('vol-refuse') is not None: return self.err(503, 'the sound server is not running')
                    if 'set' in a: v = {'volume': int(a['set']), 'muted': False}
                    if 'muted' in a: v['muted'] = a['muted'] == '1'
                    open(os.path.join(D, 'vol.new'), 'w').write(json.dumps(v)); os.replace(os.path.join(D, 'vol.new'), os.path.join(D, 'vol.json'))
            return self.j(dict(v, ok=True))
        if w == 'bootmenu/once':   # (1.6.5, signwin165_t.sh: the administrator's password and the entry in one, noted without the password)
            o = json.loads(b or b'{}'); k = KEYS.get('Ann')
            if m != 'POST' or o.get('n') != 'Ann' or not k or o.get('p') != k['pw']: return self.err(403, 'Wrong password.')
            open(os.path.join(D, 'bootnext'), 'w').write(q); return self.j({'ok': True, 'message': 'Windows Boot Manager starts at the next restart'})
        if w in ('vpn', 'bootmenu', 'mobile/status') and rd(w.replace('/', '-') + '.json') is not None: return self.send(200, rd(w.replace('/', '-') + '.json'))
        if w == 'mobile/airplane' and rd('airplane') is not None:
            if m == 'POST': open(os.path.join(D, 'airplane'), 'w').write('1' if 'on=1' in q else '0')
            return self.j({'ok': True, 'on': rd('airplane').strip() == b'1'})
        if w == 'volume': return self.j({'ok': True, 'volume': 70, 'muted': False})
        if w == 'power/status': return self.j({'ok': True, 'ac': False, 'battery': {'name': 'BAT0', 'capacity': 81, 'status': 'Discharging'}})
        if w == 'info': return self.j({'ok': True, 'battery': [{'name': 'BAT0', 'type': 'Battery', 'capacity': 81, 'status': 'Discharging'}]})
        # (1.6.0, native160_t.sh) the system monitor's stats, when DIR/stats-on is there; the shell's state (shell26.js shellOffer)
        # from DIR/shell.json; the pages' lsync copies kept in DIR/lsync.json (the last one), counted in DIR/lsync-n, each noted in
        # DIR/lsync.log (part KEYS, or all N)
        if w == 'stats' and rd('stats-on') is not None: return self.j({'ok': True, 'cpu': 12.5, 'load': 0.1, 'memTotal': 4 << 30, 'memFree': 1 << 30, 'memAvailable': 3 << 30, 'battery': None, 'brightness': None, 'tempC': None, 'processes': ''})
        if w == 'shell' and rd('shell.json') is not None: return self.send(200, rd('shell.json'))
        # (1.6.0, hwcnative160_t.sh) when DIR/health-on is there: the health log (a start-up a minute ago, then what was noted: DIR/health.log);
        # DIR/system.json: rudolfd's system answer; GET sleep and a suspend as rudolfd's (sleep_now: DIR/sleep-ms is the time it slept, an
        # empty file a sleep the kernel refused)
        if w == 'health' and rd('health-on') is not None:
            import time
            if m == 'POST':
                with LOCK: open(os.path.join(D, 'health.log'), 'ab').write(b + b'\n')
                return self.j({'ok': True, 'message': 'noted'})
            ev = [json.loads(l) for l in (rd('health.log', b'') or b'').decode().splitlines() if l.strip().startswith('{')]
            ev = [{'t': int(time.time()) - (len(ev) - i), 'k': e.get('k'), 'm': e.get('m')} for i, e in enumerate(ev)]
            return self.j({'ok': True, 'now': int(time.time()), 'uptime': 40, 'events': list(reversed([{'t': int(time.time()) - 60, 'k': 'start', 'm': 'start-up (a)'}] + ev))})
        if w == 'system' and rd('system.json') is not None: return self.send(200, rd('system.json'))
        if w == 'sleep' and rd('sleep-ms') is not None:
            v = rd('sleep.json'); return self.send(200, b'{"ok":true,"last":' + (v or b'null') + b',"mode":"s2idle","wakealarm":true}')
        # (1.6.5, lock165_t.sh) DIR/suspend-cmd: run as sleep is asked for, before it is answered: what is on the screen then is what it sleeps with
        if w == 'power' and m == 'POST' and 'action=suspend' in q and rd('suspend-cmd') is not None:
            import subprocess
            subprocess.run(rd('suspend-cmd').decode(), shell=True, timeout=30)
        if w == 'power' and m == 'POST' and 'action=suspend' in q and rd('sleep-ms') is not None:
            import time; ms = (rd('sleep-ms') or b'').decode().strip(); n = int(rd('sleep-n', b'0') or 0) + 1; open(os.path.join(D, 'sleep-n'), 'w').write(str(n))
            rec = {'seq': int(time.time() * 1000), 'at': int(time.time()), 'asked': 10, 'slept_ms': int(ms) if ms else 0, 'ok': bool(ms), 'error': '' if ms else 'Device or resource busy',
                   'success': 1 if ms else 0, 'fail': 0 if ms else 1, 'hw_us': -1, 'mode': 's2idle'}
            open(os.path.join(D, 'sleep.json'), 'w').write(json.dumps(rec)); return self.j({'ok': True, 'message': 'suspending'})
        # (1.6.2 Part 25b, lxprog162_t.sh) the Linux apps' progress: rudolfd's own portal/progress (fixtures/lxprogapi.c; DIR/lxprog-fix:
        # its command line, tab-separated), each answer noted in DIR/lxprog.log
        if w == 'portal/progress' and rd('lxprog-fix'):
            import subprocess
            o = subprocess.run(rd('lxprog-fix').decode().strip().split('\t'), capture_output=True, timeout=30).stdout
            with LOCK: open(os.path.join(D, 'lxprog.log'), 'ab').write(o)
            return self.send(200, o.strip() or b'{"ok":false}')
        # (1.6.0, nportal160_t.sh, when DIR/portal is there) the Rudolf portal's requests as rudolfd's api_portal: DIR/portal/req/ID.json
        # listed (portal/poll), an answer written to DIR/portal/resp/ID.json and the request gone (portal/answer), each answer noted
        if w.startswith('portal/') and os.path.isdir(os.path.join(D, 'portal')):
            import re, urllib.parse; P = os.path.join(D, 'portal')
            if m != 'POST': return self.err(400, 'use POST')   # (as rudolfd: its portal/* answer POST only)
            if w == 'portal/poll':
                L = []
                for n in sorted(os.listdir(os.path.join(P, 'req')))[:20]:
                    if not n.endswith('.json'): continue
                    try: L.append({'id': n[:-5], 'req': json.loads(open(os.path.join(P, 'req', n)).read())})
                    except Exception: pass
                return self.j({'ok': True, 'requests': L})
            if w == 'portal/answer':
                i = urllib.parse.parse_qs(q).get('id', [''])[0]
                if not re.fullmatch('[A-Za-z0-9_-]{1,40}', i): return self.err(400, 'bad request id')
                with LOCK:
                    open(os.path.join(P, 'resp', i + '.json'), 'wb').write(b)
                    try: os.unlink(os.path.join(P, 'req', i + '.json'))
                    except OSError: pass
                    open(os.path.join(P, 'answers'), 'a').write('%s %s\n' % (i, b.decode('utf-8', 'replace')))
                return self.j({'ok': True, 'message': 'ok'})
        if w == 'lsync' and m == 'POST':
            with LOCK:
                open(os.path.join(D, 'lsync.json'), 'wb').write(b); n = int(rd('lsync-n', b'0') or 0) + 1; open(os.path.join(D, 'lsync-n'), 'w').write(str(n))
                # (the copy itself, as rudolfd keeps it: a page's part put into it, or all of a page's storage; its gen rudolfd's)
                o = json.loads(b or b'{}'); f = json.loads(rd('lsfile.json', b'{"gen":0,"data":{}}'))
                if o.get('part'):
                    for k in o.get('del') or []: f['data'].pop(k, None)
                    f['data'].update(o.get('set') or {})
                else: f['data'] = o.get('data') or {}
                f['gen'] = max(f['gen'] + 1, o.get('gen') or 0); open(os.path.join(D, 'lsfile.json'), 'w').write(json.dumps(f))
                open(os.path.join(D, 'lsync.log'), 'a').write(('part ' + ','.join(sorted(o.get('set') or {})) if o.get('part') else 'all %d' % len(o.get('data') or {})) + '\n')
            return self.j({'ok': True, 'message': 'saved', 'gen': f['gen']})
        if w == 'lsync' and q.startswith('key='):   # (one key of the copy, as rudolfd's api_lsync_get)
            import urllib.parse; f = json.loads(rd('lsfile.json', b'{"gen":0,"data":{}}')); v = (f.get('data') or {}).get(urllib.parse.unquote(q[4:]))
            open(os.path.join(D, 'lsync.log'), 'a').write('get %s\n' % urllib.parse.unquote(q[4:]))
            return self.j({'ok': True, 'gen': f['gen'], 'v': v if isinstance(v, str) else None})
        return self.j({'ok': True})
    def dl(self, m, what, q):
        # (rudolfd.c api_dl, for the incoming folder only: what the desktop page needs to file a small download)
        import urllib.parse; a = {k: v[0] for k, v in urllib.parse.parse_qs(q).items()}; inc = rd('dl-dir').decode().strip()
        name = a.get('name', '')
        if what == 'incoming':
            items = []
            for n in sorted(os.listdir(inc)) if os.path.isdir(inc) else []:
                f = os.path.join(inc, n)
                if n.startswith('.') or not os.path.isfile(f): continue
                st = os.stat(f); items.append({'name': n, 'size': st.st_size, 'mtime': int(st.st_mtime * 1000), 'partial': n.endswith('.crdownload')})
            return self.j({'ok': True, 'items': items})
        if what == 'space': return self.j({'ok': True, 'free': 1 << 34, 'total': 1 << 35, 'live': False})
        if not name or '/' in name or name.startswith('.'): return self.err(400, 'which file?')
        f = os.path.join(inc, name)
        if what == 'read':
            if a.get('from', 'incoming') != 'incoming' or not os.path.isfile(f): return self.err(404, 'the file is not there any more')
            b = open(f, 'rb').read(); off = int(a.get('off', '0')); n = int(a.get('len', str(8 << 20)))
            if off < 0: off = max(0, len(b) + off)
            return self.send(200, b[off:off + n], 'application/octet-stream')
        if what == 'file' and m == 'POST':
            if not os.path.isfile(f): return self.err(404, 'the file is not there any more')
            if a.get('to') == 'del': os.unlink(f); return self.j({'ok': True, 'message': 'deleted'})
            return self.err(400, 'to? (the stand-in deletes only)')
        return self.err(404, 'unknown download action')
    def idbm(self, m, what, q, b):
        import re, urllib.parse; I = os.path.join(D, 'idbm'); f = urllib.parse.parse_qs(q).get('f', [''])[0]
        with LOCK:
            gen = int(rd('idbm/gen', b'0') or 0); ready = os.path.exists(os.path.join(I, 'ready'))
            items = sorted(x for x in os.listdir(I) if re.fullmatch('[0-9a-f]{16}', x))
            if what == 'meta': return self.j({'ok': True, 'gen': gen, 'ready': ready, 'count': len(items)})
            if what == 'list': return self.j({'ok': True, 'gen': gen, 'ready': ready, 'items': items})
            if what == 'ready' and m == 'POST': open(os.path.join(I, 'ready'), 'w').write('1'); return self.j({'ok': True})
            if not re.fullmatch('[0-9a-f]{16}', f): return self.err(400, 'which record?')
            if what == 'get': x = rd('idbm/' + f); return self.send(200, x) if x is not None else self.err(404, 'no such record')
            if m != 'POST' or what not in ('put', 'del'): return self.err(404, 'unknown action')
            if what == 'put': open(os.path.join(I, f), 'wb').write(b)
            elif os.path.exists(os.path.join(I, f)): os.unlink(os.path.join(I, f))
            open(os.path.join(I, 'gen'), 'w').write(str(gen + 1)); return self.j({'ok': True, 'gen': gen + 1})
    def hotkey(self, m, w, q):
        # (rudolfd.c: GET/POST mic and volume, through /usr/lib/rudolf/hotkey)
        import subprocess, urllib.parse; a = {k: v[0] for k, v in urllib.parse.parse_qs(q).items()}; hk = rd('hotkey').decode().strip()
        env = dict(os.environ, HOTKEY_PACTL='pactl', HOTKEY_EVENTS=os.path.join(D, 'events'))
        run = lambda *x: subprocess.run(['sh', hk] + list(x), env=env, capture_output=True, text=True, timeout=10).stdout.strip()
        if w == 'mic':
            if m == 'POST':
                if a.get('muted') not in ('0', '1'): return self.err(400, 'muted is 0 or 1')
                run('mic', 'muted', a['muted'])
            return self.j({'ok': True, 'muted': run('mic', 'get') == 'muted', 'users': [x for x in run('mic', 'users').split('\n') if x]})
        if m != 'POST': o = run('volume', 'get')
        elif a.get('set', '').isdigit(): o = run('volume', 'set', a['set'])
        elif a.get('muted') in ('0', '1'): o = run('volume', 'muted', a['muted'])
        else: return self.err(400, 'set=0-100 or muted=0|1')
        v = o.split()
        if not v or not v[0].isdigit(): return self.err(503, 'the sound server is not running')
        return self.j({'ok': True, 'volume': int(v[0]), 'muted': len(v) > 1 and v[1] == 'muted'})
class S(http.server.ThreadingHTTPServer):
    daemon_threads = True
    def handle_error(self, *a): pass
S(('127.0.0.1', PORT), H).serve_forever()
