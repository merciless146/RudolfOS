#!/usr/bin/env python3
"""Stand-ins for Google Drive, OneDrive and Dropbox (docs/plan-1.6.5.md Part 14), as far as rclone asks of them: files and folders listed,
read (whole and in pieces), written (in one piece and in chunks), renamed, moved and deleted, and the space. Nothing of the real services is
reached: gd165_rclone.sh runs this and rclone in a network of their own, where the services' names are this computer's.

  bigclouds.py PORT CERT KEY LOG     HTTPS for every name; LOG gets a line a request: SERVICE METHOD PATH STATUS, never a token

Any host's /_t/... is the test's own:
  tok?SERVICE=T     the token each service takes from now on (drive, onedrive, dropbox); another is 401
  mode?m=M          ok; full (no space: each service's own answer); cut (an upload's connection dropped half way); gone (every connection
                    dropped at once: no network); slow (each request waits 50 ms)
  put?s=S&p=PATH    the body is a file; mkdir?s=S&p=PATH;  get?s=S&p=PATH -> the file;  ls?s=S -> JSON {path: size}
  many?s=S&p=DIR&n=N  N small files in DIR
GPL-2.0-or-later."""
import hashlib, json, re, socket, ssl, struct, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

PORT, CERT, KEY, LOG = int(sys.argv[1]), sys.argv[2], sys.argv[3], open(sys.argv[4], 'a', 1)
L = threading.RLock()
TOTAL = 15 << 30
FOLDER = 'application/vnd.google-apps.folder'
MODE = {'m': 'ok'}
TOK = {}
HOSTS = {'www.googleapis.com': 'drive', 'drive.googleapis.com': 'drive', 'graph.microsoft.com': 'onedrive', 'up.onedrive.test': 'onedrive',
         'api.dropboxapi.com': 'dropbox', 'content.dropboxapi.com': 'dropbox', 'notify.dropboxapi.com': 'dropbox'}


class Node:
    n = 0

    def __init__(self, name, up, data):
        Node.n += 1
        self.id, self.name, self.up, self.data, self.t, self.rev = 'id%06d' % Node.n, name, up, data, time.time(), 1

    dir = property(lambda s: s.data is None)


class Tree:
    def __init__(self):
        self.root = Node('', None, None)
        self.all, self.ses = {self.root.id: self.root}, {}

    def kids(self, d):
        return [x for x in list(self.all.values()) if x.up is d]

    def kid(self, d, name, fold=False):
        return next((x for x in self.kids(d) if x.name == name or (fold and x.name.lower() == name.lower())), None)

    def walk(self, p, at=None, fold=False):
        x = at or self.root
        for s in [s for s in p.split('/') if s]:
            x = x and self.kid(x, s, fold)
        return x

    def add(self, up, name, data):
        x = Node(name, up, data)
        self.all[x.id] = x
        return x

    def path(self, x):
        return '' if x is self.root else self.path(x.up) + '/' + x.name

    def rm(self, x):
        for k in self.kids(x):
            self.rm(k)
        self.all.pop(x.id, None)

    def used(self):
        return sum(len(x.data) for x in self.all.values() if x.data)


TREE = {s: Tree() for s in ('drive', 'onedrive', 'dropbox')}


def iso(t, ms=True):
    return time.strftime('%Y-%m-%dT%H:%M:%S', time.gmtime(t)) + ('.%03dZ' % (t % 1 * 1000) if ms else 'Z')


class Say(Exception):
    def __init__(self, code, body=b'', head=()):
        self.code, self.head = code, dict(head)
        self.body = body if isinstance(body, bytes) else json.dumps(body).encode()


class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def drop(self):
        self.close_connection = True
        try:
            self.connection.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack('ii', 1, 0))
            self.connection.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass

    def body(self, upload=False):
        n, out = self.headers.get('Content-Length'), b''
        if self.headers.get('Transfer-Encoding') == 'chunked':
            while True:
                k = int(self.rfile.readline().split(b';')[0], 16)
                out += self.rfile.read(k)
                self.rfile.readline()
                if not k:
                    return out
                if upload and MODE['m'] == 'cut':
                    raise ConnectionError
        n = int(n or 0)
        if upload and MODE['m'] == 'cut' and n:
            self.rfile.read(n // 2)
            raise ConnectionError
        return self.rfile.read(n)

    def go(self):
        u = urlsplit(self.path)
        self.p, self.q = unquote(u.path), {k: v[0] for k, v in parse_qs(u.query, keep_blank_values=True).items()}
        host = (self.headers.get('Host') or '').split(':')[0]
        svc = HOSTS.get(host, '?')
        try:
            if self.p.startswith('/_t/'):
                self.test()
            if MODE['m'] == 'gone':
                raise ConnectionError
            if MODE['m'] == 'slow':
                time.sleep(0.05)
            if svc == '?':
                raise Say(404)
            self.up = host == 'up.onedrive.test'   # (an upload's own address, which Microsoft says is asked without a token)
            if not self.up and self.headers.get('Authorization') != 'Bearer ' + TOK.get(svc, '-'):
                self.body()
                raise Say(401, {'drive': {'error': {'code': 401, 'message': 'Invalid Credentials', 'errors': [{'reason': 'authError', 'message': 'Invalid Credentials'}]}},
                                'onedrive': {'error': {'code': 'InvalidAuthenticationToken', 'message': 'expired'}},
                                'dropbox': {'error_summary': 'expired_access_token/.', 'error': {'.tag': 'expired_access_token'}}}[svc])
            self.t = TREE[svc]
            getattr(self, svc)()
            raise Say(501, {'error': {'message': 'the stand-in does not know this'}})
        except Say as s:
            LOG.write('%s %s %s %s\n' % (svc, self.command, self.p, s.code))
            try:
                self.send_response(s.code)
                s.head.setdefault('Content-Type', 'application/json')
                for k, v in s.head.items():
                    self.send_header(k, v)
                self.send_header('Content-Length', s.head.get('X-Len', str(len(s.body))))
                self.end_headers()
                if self.command != 'HEAD':
                    self.wfile.write(s.body)
            except OSError:
                self.close_connection = True
        except (ConnectionError, ssl.SSLError):
            LOG.write('%s %s %s dropped\n' % (svc, self.command, self.p))
            self.drop()

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = do_HEAD = go

    # ---- the test's own
    def test(self):
        q, w, b = self.q, self.p[4:], self.body()
        with L:
            if w == 'tok':
                TOK.update(q)
            elif w == 'mode':
                MODE['m'] = q['m']
            else:
                t = TREE[q['s']]
                up, _, name = q.get('p', '').strip('/').rpartition('/')
                if w == 'ls':
                    raise Say(200, {t.path(x): -1 if x.dir else len(x.data) for x in t.all.values() if x.up})
                if w == 'get':
                    x = t.walk(q['p'])
                    raise Say(200, x.data) if x and not x.dir else Say(404)
                if w == 'many':
                    d = t.walk(q['p']) or t.add(t.walk(up), name, None)
                    for i in range(int(q['n'])):
                        t.add(d, 'file %04d.txt' % i, b'number %d\n' % i)
                else:
                    t.add(t.walk(up), name, None if w == 'mkdir' else b)
        raise Say(200, {})

    def space(self, n, err):
        if MODE['m'] == 'full' and n:
            raise Say(*err)

    def piece(self, x):
        r = re.match(r'bytes=(\d+)-(\d*)$', self.headers.get('Range') or '')
        if not r:
            raise Say(200, x.data, {'Content-Type': 'application/octet-stream'})
        a, z = int(r[1]), min(int(r[2] or len(x.data) - 1), len(x.data) - 1)
        raise Say(206, x.data[a:z + 1], {'Content-Type': 'application/octet-stream', 'Content-Range': 'bytes %d-%d/%d' % (a, z, len(x.data))})

    def store(self, up, name, x, data):
        if x:
            x.data, x.t, x.rev = data, time.time(), x.rev + 1
            return x
        return self.t.add(up, name, data)

    # ---- Google Drive, v3
    def g(self, x):
        o = {'id': x.id, 'name': x.name, 'mimeType': FOLDER if x.dir else 'application/octet-stream', 'parents': [x.up.id] if x.up else [], 'trashed': False,
             'createdTime': iso(x.t), 'modifiedTime': iso(x.t), 'capabilities': {'canDownload': True}}
        if not x.dir:
            o.update(size=str(len(x.data)), md5Checksum=hashlib.md5(x.data).hexdigest())
        return o

    def drive(self):
        t, p, m = self.t, self.p, self.command
        full = (403, {'error': {'code': 403, 'message': "The user's Drive storage quota has been exceeded.", 'errors': [{'reason': 'storageQuotaExceeded', 'domain': 'usageLimits', 'message': "The user's Drive storage quota has been exceeded."}]}})
        node = lambda i: t.root if i == 'root' else t.all.get(i)
        if p == '/drive/v3/about':
            raise Say(200, {'storageQuota': {'limit': str(TOTAL), 'usage': str(t.used()), 'usageInDrive': str(t.used())}, 'user': {}})
        if p == '/drive/v3/changes/startPageToken':
            raise Say(200, {'startPageToken': '1'})
        if p == '/drive/v3/files' and m == 'GET':
            q, out = self.q.get('q', ''), []
            ups = [node(i) for i in re.findall(r"'([^']+)' in parents", q)]
            names = [n.replace("\\'", "'").replace('\\\\', '\\') for n in re.findall(r"name='((?:[^'\\]|\\.)*)'", q)]
            with L:
                for x in t.all.values():
                    if x.up and (not ups or x.up in ups) and (not names or x.name in names) and not ("mimeType='%s'" % FOLDER in q and not x.dir) and not ("mimeType!='%s'" % FOLDER in q and x.dir):
                        out.append(self.g(x))
            a, n = int(self.q.get('pageToken') or 0), int(self.q.get('pageSize') or 100)
            raise Say(200, dict({'files': out[a:a + n]}, **({'nextPageToken': str(a + n)} if a + n < len(out) else {})))
        if p == '/drive/v3/files' and m == 'POST':
            b = json.loads(self.body())
            raise Say(200, self.g(t.add(node(b['parents'][0]), b['name'], None)))
        r = re.match(r'/drive/v3/files/([^/]+)$', p)
        if r:
            x = node(r[1])
            if not x:
                raise Say(404, {'error': {'code': 404, 'message': 'File not found', 'errors': [{'reason': 'notFound', 'message': 'File not found'}]}})
            if m == 'GET':
                if self.q.get('alt') == 'media':
                    self.piece(x)
                raise Say(200, self.g(x))
            if m == 'DELETE':
                t.rm(x)
                raise Say(204)
            if m == 'PATCH':
                b = json.loads(self.body() or b'{}')
                if b.get('trashed'):
                    t.rm(x)
                x.name = b.get('name', x.name)
                x.up = node(self.q['addParents']) if self.q.get('addParents') else x.up
                raise Say(200, self.g(x))
        if p.startswith('/upload/drive/v3/files'):
            i = p[len('/upload/drive/v3/files/'):]
            s = self.q.get('ses')
            if s:
                b, o = self.body(True), t.ses[s]
                self.space(len(b), full)
                rng = self.headers.get('Content-Range') or ''
                o['data'] += b
                if rng.endswith('/*'):
                    raise Say(308, b'', {'Range': 'bytes=0-%d' % (len(o['data']) - 1)})
                if int(rng.rpartition('/')[2]) > len(o['data']):
                    raise Say(308, b'', {'Range': 'bytes=0-%d' % (len(o['data']) - 1)})
                raise Say(200, self.g(self.store(o['up'], o['name'], o['x'], o['data'])))
            if self.q.get('uploadType') == 'resumable':
                b = json.loads(self.body() or b'{}')
                s = 's%d' % len(t.ses)
                x = node(i) if i else None
                t.ses[s] = {'up': x.up if x else node(b['parents'][0]), 'name': b.get('name') or x.name, 'x': x, 'data': b''}
                raise Say(200, b'', {'Location': 'https://www.googleapis.com/upload/drive/v3/files?ses=' + s})
            b = self.body(True)   # (multipart: the description and the file in one)
            bd = b'--' + re.search(r'boundary="?([^";]+)', self.headers['Content-Type'])[1].encode()
            parts = [x.split(b'\r\n\r\n', 1)[1][:-2] for x in b.split(bd)[1:-1]]
            self.space(len(parts[1]), full)
            j = json.loads(parts[0])
            x = node(i) if i else None
            raise Say(200, self.g(self.store(x.up if x else node(j['parents'][0]), j.get('name') or x.name, x, parts[1])))

    # ---- OneDrive (Microsoft Graph)
    def o(self, x):
        d = {'id': x.id, 'name': x.name or 'root', 'eTag': '%s,%d' % (x.id, x.rev), 'cTag': '%s,%d' % (x.id, x.rev), 'createdDateTime': iso(x.t), 'lastModifiedDateTime': iso(x.t),
             'size': 0 if x.dir else len(x.data), 'fileSystemInfo': {'createdDateTime': iso(x.t), 'lastModifiedDateTime': iso(x.t)},
             'parentReference': {'driveId': 'D1', 'driveType': 'personal', 'id': x.up.id if x.up else ''}}
        d.update({'folder': {'childCount': len(self.t.kids(x))}} if x.dir else {'file': {'mimeType': 'application/octet-stream', 'hashes': {}}})
        return d

    def onedrive(self):
        t, p, m = self.t, self.p, self.command
        gone = Say(404, {'error': {'code': 'itemNotFound', 'message': 'Item does not exist'}})
        full = (507, {'error': {'code': 'quotaLimitReached', 'message': 'Insufficient Space Available'}})
        if self.up:
            b, o = self.body(True), t.ses.get(p.strip('/'))
            if not o:
                raise gone
            if m == 'DELETE':
                raise Say(204)
            self.space(len(b), full)
            o['data'] += b
            n = int((self.headers.get('Content-Range') or '/%d' % len(o['data'])).rpartition('/')[2])
            if len(o['data']) < n:
                raise Say(202, {'nextExpectedRanges': ['%d-' % len(o['data'])]})
            raise Say(201, self.o(self.store(o['up'], o['name'], t.kid(o['up'], o['name'], True), o['data'])))
        r = re.match(r'/v1\.0/drives/D1(?:/(.*))?$', p, re.I)
        if not r:
            return
        a = r[1] or ''
        if not a:
            raise Say(200, {'id': 'D1', 'driveType': 'personal', 'quota': {'total': TOTAL, 'used': t.used(), 'remaining': TOTAL - t.used(), 'deleted': 0, 'state': 'normal'}})
        r = re.match(r'(root|items/([^/:]+))(?::/?(.*?)(?::(?:/(\w+))?)?|(?:/(\w+))?)$', a)
        if not r:
            return
        x = t.root if r[1] == 'root' or r[2] == 'root' else t.all.get(r[2].split('!')[-1])
        act, rel = r[4] or r[5], (r[3] or '').strip('/')
        up, _, name = rel.rpartition('/')
        if not x:
            raise gone
        at = t.walk(rel, x, True) if rel else x
        if act == 'content' and m == 'PUT':
            b = self.body(True)
            self.space(len(b), full)
            raise Say(201, self.o(self.store(t.walk(up, x, True), name, at, b) if rel else self.store(x.up, x.name, x, b)))
        if act == 'createUploadSession':
            self.body()
            s = 's%d' % len(t.ses)
            t.ses[s] = {'up': t.walk(up, x, True) if rel else x.up, 'name': name or x.name, 'data': b''}
            raise Say(200, {'uploadUrl': 'https://up.onedrive.test/' + s, 'expirationDateTime': iso(time.time() + 3600)})
        if not at:
            raise gone
        if act == 'delta':
            raise Say(200, {'value': [], '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/drives/D1/root/delta?token=1'})
        if act == 'children' and m == 'GET':
            with L:
                k = [self.o(y) for y in t.kids(at)]
            raise Say(200, {'value': k})
        if act == 'children' and m == 'POST':
            b = json.loads(self.body())
            raise Say(201, self.o(t.add(at, b['name'], None)))
        if act == 'content':
            self.piece(at)
        if act:
            return
        if m == 'DELETE':
            t.rm(at)
            raise Say(204)
        if m == 'PATCH':
            b = json.loads(self.body() or b'{}')
            to = (b.get('parentReference') or {}).get('id')
            at.name, at.up = b.get('name') or at.name, t.all[to.split('!')[-1]] if to else at.up
        raise Say(200, self.o(at))

    # ---- Dropbox
    def d(self, x):
        o = {'.tag': 'folder' if x.dir else 'file', 'name': x.name, 'id': 'id:' + x.id, 'path_lower': self.t.path(x).lower(), 'path_display': self.t.path(x)}
        if not x.dir:
            b = b''.join(hashlib.sha256(x.data[i:i + (4 << 20)]).digest() for i in range(0, len(x.data), 4 << 20))
            o.update(client_modified=iso(x.t, False), server_modified=iso(x.t, False), rev='%09d' % x.rev, size=len(x.data), is_downloadable=True, content_hash=hashlib.sha256(b).hexdigest())
        return o

    def dropbox(self):
        t, p = self.t, self.p
        up = '/files/upload' in p
        b = self.body(up)
        a = json.loads(self.headers.get('Dropbox-API-Arg') or (b if b and not up else b'') or b'null') or {}
        err = lambda s, e: Say(409, {'error_summary': s, 'error': e})
        miss = err('path/not_found/.', {'.tag': 'path', 'path': {'.tag': 'not_found'}})

        def save(c, data):
            d, _, n = c['path'].strip('/').rpartition('/')
            x = t.walk(c['path'], fold=True)
            return self.d(self.store(t.walk(d, fold=True), n, x, data))
        if p.startswith('/2/users/get_space_usage'):
            raise Say(200, {'used': t.used(), 'allocation': {'.tag': 'individual', 'allocated': TOTAL}})
        if p == '/2/files/get_metadata':
            x = t.walk(a['path'], fold=True)
            raise Say(200, self.d(x)) if x else miss
        if p.startswith('/2/files/list_folder'):
            n = 0
            if p.endswith('/continue'):
                path, _, n = a['cursor'].rpartition('|')
                a = {'path': path}
            x = t.walk(a['path'], fold=True)
            if not x or not x.dir:
                raise miss
            with L:
                k = [self.d(y) for y in t.kids(x)]
            n = int(n)
            raise Say(200, {'entries': k[n:n + 1000], 'cursor': '%s|%d' % (a['path'], n + 1000), 'has_more': len(k) > n + 1000})
        if p == '/2/files/download':
            x = t.walk(a['path'], fold=True) or t.all.get(a['path'][3:])
            if not x:
                raise miss
            try:
                self.piece(x)
            except Say as s:
                s.head['Dropbox-API-Result'] = json.dumps(self.d(x))
                raise
        if p == '/2/files/upload':
            self.space(len(b), (409, {'error_summary': 'path/insufficient_space/.', 'error': {'.tag': 'path', 'reason': {'.tag': 'insufficient_space'}, 'upload_session_id': 'x'}}))
            raise Say(200, save(a, b))
        if p == '/2/files/upload_session/start':
            s = 's%d' % len(t.ses)
            t.ses[s] = b
            raise Say(200, {'session_id': s})
        if p == '/2/files/upload_session/append_v2':
            t.ses[a['cursor']['session_id']] += b
            raise Say(200, b'null')
        if p == '/2/files/upload_session/finish':
            self.space(1, (409, {'error_summary': 'path/insufficient_space/.', 'error': {'.tag': 'path', 'path': {'.tag': 'insufficient_space'}}}))
            raise Say(200, save(a['commit'], t.ses[a['cursor']['session_id']] + b))
        if p == '/2/files/create_folder_v2':
            d, _, n = a['path'].strip('/').rpartition('/')
            raise Say(200, {'metadata': self.d(t.add(t.walk(d, fold=True), n, None))})
        if p == '/2/files/delete_v2':
            x = t.walk(a['path'], fold=True)
            if not x:
                raise err('path_lookup/not_found/.', {'.tag': 'path_lookup', 'path_lookup': {'.tag': 'not_found'}})
            o = self.d(x)
            t.rm(x)
            raise Say(200, {'metadata': o})
        if p == '/2/files/move_v2':
            x = t.walk(a['from_path'], fold=True)
            d, _, n = a['to_path'].strip('/').rpartition('/')
            if t.walk(a['to_path'], fold=True) not in (None, x):
                raise err('to/conflict/file/.', {'.tag': 'to', 'to': {'.tag': 'conflict', 'conflict': {'.tag': 'file'}}})
            x.up, x.name = t.walk(d, fold=True), n
            raise Say(200, {'metadata': self.d(x)})


class S(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 64

    def finish_request(self, req, addr):   # (the TLS greeting in the connection's own thread)
        req.settimeout(60)
        try:
            H(C.wrap_socket(req, server_side=True), addr, self)
        except OSError:
            pass

    def handle_error(self, req, addr):
        e = sys.exc_info()[0]
        if not issubclass(e, OSError):
            super().handle_error(req, addr)


C = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
C.load_cert_chain(CERT, KEY)
S.allow_reuse_address = True
srv = S(('127.0.0.1', PORT), H)
LOG.write('ready\n')
srv.serve_forever()
