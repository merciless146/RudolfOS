#!/usr/bin/env python3
# A stand-in cloud for the host tests of 1.6.4 Part 20, item 8 (cloud164_t.sh): WebDAV (RFC 4918's PROPFIND, GET with Range, PUT, DELETE,
# MKCOL, MOVE, quota) over HTTPS, and Nextcloud's sign-in through the browser (Login Flow v2) and app passwords, as Nextcloud 28 answers.
#   davserver.py PORT CERT KEY ROOT [USER:PASSWORD ...]
# ROOT/USER/ is USER's files, at /remote.php/dav/files/USER/ (Nextcloud's) and /dav/USER/ (a plain WebDAV server's).
# Test controls (no sign-in, the test's own): GET /_t/approve?flow=F (the browser said yes), GET /_t/log (the requests, a line each:
# METHOD PATH AUTHUSER), POST /_t/mode?m=M (norange, hostile, otherhost, slow, down, revoked-all, normal).
# GPL-2.0-or-later.
import base64, email.utils, html, json, os, secrets, shutil, ssl, sys, threading, time, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT, CERT, KEY, ROOT = int(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
USERS = dict(a.split(':', 1) for a in sys.argv[5:])
APP = {}          # app password -> user
FLOWS = {}        # flow id -> {"token","user","ok"}
LOG = []; MODE = {'m': 'normal'}; LOCK = threading.RLock()
QUOTA = 10 * 1024 * 1024 * 1024

def fs_path(user, rel):
    p = os.path.normpath(os.path.join(ROOT, user, rel.lstrip('/')))
    base = os.path.join(ROOT, user)
    if p != base and not p.startswith(base + os.sep): return None
    return p

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def send(self, code, body=b'', ctype='text/plain', hdrs=None):
        if isinstance(body, str): body = body.encode()
        with LOCK: LOG.append('  -> %d' % code)
        self.send_response(code); self.send_header('Content-Type', ctype); self.send_header('Content-Length', str(len(body)))
        for k, v in (hdrs or {}).items(): self.send_header(k, v)
        self.end_headers()
        if self.command != 'HEAD': self.wfile.write(body)
    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if self.headers.get('Transfer-Encoding', '').lower() == 'chunked':
            out = b''
            while True:
                l = int(self.rfile.readline().strip().split(b';')[0], 16)
                if not l: self.rfile.readline(); break
                out += self.rfile.read(l); self.rfile.readline()
            return out
        return self.rfile.read(n) if n else b''
    def who(self):
        a = self.headers.get('Authorization', '')
        if not a.startswith('Basic '): return None
        try: u, p = base64.b64decode(a[6:]).decode().split(':', 1)
        except Exception: return None
        if USERS.get(u) == p: return u
        if APP.get(p) == u: return u
        return False
    def route(self):
        u = urllib.parse.urlsplit(self.path); path = u.path
        for pre in ('/remote.php/dav/files/', '/dav/'):
            if path.startswith(pre):
                rest = path[len(pre):]; user_enc, _, rel = rest.partition('/')
                return pre, urllib.parse.unquote(user_enc), rel, u.query
        return None, None, None, u.query
    def handle_one_request(self):
        try: super().handle_one_request()
        except (ConnectionResetError, BrokenPipeError): pass
    def do(self):
        who = self.who()
        with LOCK: LOG.append('%s %s %s' % (self.command, self.path, who or '-'))
        p = urllib.parse.urlsplit(self.path).path
        if p.startswith('/_t/'): return self.test(p)
        if MODE['m'] == 'down': self.close_connection = True; return
        if MODE['m'] == 'slow': time.sleep(3)
        if p in ('/index.php/login/v2', '/nc/index.php/login/v2') and self.command == 'POST': return self.login_start(p)
        if p.endswith('/login/v2/poll') and self.command == 'POST': return self.login_poll()
        if p == '/ocs/v2.php/core/apppassword' and self.command == 'DELETE':
            a = self.headers.get('Authorization', '')
            try: _, pw = base64.b64decode(a[6:]).decode().split(':', 1)
            except Exception: pw = ''
            if pw in APP: del APP[pw]; return self.send(200, '{"ocs":{"meta":{"status":"ok"}}}', 'application/json')
            return self.send(401)
        pre, user, rel, q = self.route()
        if pre is None: return self.send(404, 'no')
        if who is None or who is False: return self.send(401, 'sign in', hdrs={'WWW-Authenticate': 'Basic realm="t"'})
        if who != user: return self.send(403, 'not yours')
        if MODE['m'] == 'revoked-all': return self.send(401, 'sign in', hdrs={'WWW-Authenticate': 'Basic realm="t"'})
        relp = urllib.parse.unquote(rel)
        fp = fs_path(user, relp)
        if fp is None: return self.send(403)
        getattr(self, 'dav_' + self.command.lower(), lambda *a: self.send(405))(pre, user, rel, relp, fp)
    def test(self, p):
        q = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(self.path).query))
        if p == '/_t/approve':
            f = FLOWS.get(q.get('flow', '')); u = q.get('user', 'ann')
            if not f: return self.send(404)
            f['ok'] = True; f['user'] = u; return self.send(200, 'ok')
        if p == '/_t/log':
            with LOCK: return self.send(200, '\n'.join(LOG) + '\n')
        if p == '/_t/mode': MODE['m'] = q.get('m', 'normal'); self.body(); return self.send(200, 'ok')
        if p == '/_t/apps': return self.send(200, json.dumps(sorted(APP.values())), 'application/json')
        return self.send(404)
    def login_start(self, p):
        self.body(); flow = secrets.token_hex(16); tok = secrets.token_urlsafe(48).replace('-', 'x').replace('_', 'y')
        FLOWS[flow] = {'token': tok, 'ok': False, 'user': None}
        host = 'localhost:%d' % PORT; pre = '/nc' if p.startswith('/nc/') else ''
        ep = 'https://%s%s/index.php/login/v2/poll' % ('evil.example:%d' % PORT if MODE['m'] == 'otherhost' else host, pre)
        self.send(200, json.dumps({'poll': {'token': tok, 'endpoint': ep}, 'login': 'https://%s%s/login/v2/flow/%s' % (host, pre, flow)}), 'application/json')
    def login_poll(self):
        b = dict(urllib.parse.parse_qsl(self.body().decode()))
        for k, f in list(FLOWS.items()):
            if f['token'] == b.get('token'):
                if not f['ok']: return self.send(404, '[]', 'application/json')
                del FLOWS[k]; pw = secrets.token_urlsafe(54); APP[pw] = f['user']
                srv = 'https://localhost:%d' % PORT + ('/nc' if self.path.startswith('/nc/') else '')
                if MODE['m'] == 'otherhost': srv = 'https://evil.example:%d' % PORT
                return self.send(200, json.dumps({'server': srv, 'loginName': f['user'], 'appPassword': pw}), 'application/json')
        return self.send(404, '[]', 'application/json')
    # ---- WebDAV
    def entry(self, pre, user, rel, fp, name_override=None):
        is_dir = os.path.isdir(fp); st = os.stat(fp)
        href = pre + urllib.parse.quote(user) + '/' + rel
        if is_dir and not href.endswith('/'): href += '/'
        if MODE['m'] == 'absolute': href = 'https://localhost:%d%s' % (PORT, href)
        props = '<d:resourcetype>%s</d:resourcetype>' % ('<d:collection/>' if is_dir else '')
        if not is_dir: props += '<d:getcontentlength>%d</d:getcontentlength>' % st.st_size
        props += '<d:getlastmodified>%s</d:getlastmodified>' % email.utils.formatdate(st.st_mtime, usegmt=True)
        if is_dir:
            used = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(os.path.join(ROOT, user)) for f in fs)
            props += '<d:quota-used-bytes>%d</d:quota-used-bytes><d:quota-available-bytes>%d</d:quota-available-bytes>' % (used, QUOTA - used)
        return '<d:response><d:href>%s</d:href><d:propstat><d:prop>%s</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat>' \
               '<d:propstat><d:prop><x:nothing xmlns:x="urn:x"/></d:prop><d:status>HTTP/1.1 404 Not Found</d:status></d:propstat></d:response>' % (html.escape(href), props)
    def dav_propfind(self, pre, user, rel, relp, fp):
        self.body()
        if not os.path.exists(fp): return self.send(404)
        out = ['<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">', self.entry(pre, user, rel, fp)]
        if os.path.isdir(fp) and self.headers.get('Depth', '1') != '0':
            base = rel if not rel or rel.endswith('/') else rel + '/'
            for n in sorted(os.listdir(fp)):
                out.append(self.entry(pre, user, base + urllib.parse.quote(n), os.path.join(fp, n)))
            if MODE['m'] == 'hostile':
                # hrefs that are not children of the folder asked for, names that must be made harmless, another server's
                for h in ('/etc/passwd', pre + urllib.parse.quote(user) + '/../../x', 'https://evil.example/remote.php/dav/files/x/a',
                          pre + urllib.parse.quote(user) + '/' + base + 'deep/er/file', pre + urllib.parse.quote(user) + '/' + base + '%2E%2E',
                          pre + urllib.parse.quote(user) + '/' + base + 'a%2Fb', pre + urllib.parse.quote(user) + '/' + base + 'tab%09name',
                          pre + urllib.parse.quote(user) + '/' + base + 'nul%00name'):
                    out.append('<d:response><d:href>%s</d:href><d:propstat><d:prop><d:getcontentlength>5</d:getcontentlength><d:resourcetype/></d:prop>'
                               '<d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>' % html.escape(h))
        out.append('</d:multistatus>')
        self.send(207, ''.join(out), 'application/xml; charset=utf-8')
    def dav_get(self, pre, user, rel, relp, fp):
        if not os.path.isfile(fp): return self.send(404)
        data = open(fp, 'rb').read(); r = self.headers.get('Range')
        if r and MODE['m'] != 'norange' and r.startswith('bytes='):
            a, _, b = r[6:].partition('-'); a = int(a); b = int(b) if b else len(data) - 1
            if a >= len(data): return self.send(416)
            return self.send(206, data[a:b + 1], 'application/octet-stream', {'Content-Range': 'bytes %d-%d/%d' % (a, min(b, len(data) - 1), len(data))})
        self.send(200, data, 'application/octet-stream')
    dav_head = dav_get
    def dav_put(self, pre, user, rel, relp, fp):
        b = self.body()
        if not os.path.isdir(os.path.dirname(fp)): return self.send(409)
        if os.path.isdir(fp): return self.send(405)
        existed = os.path.exists(fp); t = fp + '.part'; open(t, 'wb').write(b); os.rename(t, fp)
        self.send(204 if existed else 201)
    def dav_mkcol(self, pre, user, rel, relp, fp):
        self.body()
        if os.path.exists(fp): return self.send(405)
        if not os.path.isdir(os.path.dirname(fp.rstrip('/'))): return self.send(409)
        os.mkdir(fp); self.send(201)
    def dav_delete(self, pre, user, rel, relp, fp):
        self.body()
        if not os.path.exists(fp): return self.send(404)
        if fp == os.path.join(ROOT, user): return self.send(403)
        shutil.rmtree(fp) if os.path.isdir(fp) else os.unlink(fp); self.send(204)
    def dav_move(self, pre, user, rel, relp, fp):
        self.body(); d = urllib.parse.urlsplit(self.headers.get('Destination', ''))
        if d.netloc and d.netloc != 'localhost:%d' % PORT and d.netloc != '127.0.0.1:%d' % PORT: return self.send(502)
        dp = d.path
        if not dp.startswith(pre + urllib.parse.quote(user) + '/'): return self.send(403)
        tp = fs_path(user, urllib.parse.unquote(dp[len(pre + urllib.parse.quote(user) + '/'):]))
        if tp is None or not os.path.exists(fp): return self.send(404 if tp else 403)
        ex = os.path.exists(tp)
        if ex and self.headers.get('Overwrite', 'T') == 'F': return self.send(412)
        if not os.path.isdir(os.path.dirname(tp.rstrip('/'))): return self.send(409)
        if ex: shutil.rmtree(tp) if os.path.isdir(tp) else os.unlink(tp)
        os.rename(fp, tp); self.send(204 if ex else 201)
    def dav_options(self, *a): self.send(200, '', hdrs={'DAV': '1, 2', 'Allow': 'OPTIONS, GET, HEAD, PUT, DELETE, PROPFIND, MKCOL, MOVE'})
    do_GET = do_HEAD = do_PUT = do_POST = do_DELETE = do_PROPFIND = do_MKCOL = do_MOVE = do_OPTIONS = do

for u in USERS: os.makedirs(os.path.join(ROOT, u), exist_ok=True)
srv = ThreadingHTTPServer(('127.0.0.1', PORT), H); srv.daemon_threads = True
ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); ctx.load_cert_chain(CERT, KEY)
srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
print('ready', flush=True)
srv.serve_forever()
