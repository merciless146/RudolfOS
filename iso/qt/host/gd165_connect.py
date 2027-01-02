#!/usr/bin/env python3
"""1.6.5 (docs/plan-1.6.5.md Part 14, item 2): how rclone connects, measured. The two ways, each with and without room on disk,
against stand-ins for Google Drive, OneDrive and Dropbox (fixtures/bigclouds.py):
  dav       rclone serve webdav, on a socket it is handed open (LISTEN_FDS), as rudolf-davfs would ask it
  fuse      rclone mount2, on a /dev/fuse that is already mounted (/dev/fd/N), as the drives helper would hand it
  davfs     the whole chain as chosen: the folder is the real rudolf-davfs's (a test build, as its own user, 957, confined), and it asks rclone's serve webdav
            (over HTTPS on this computer, which is all rudolf-davfs speaks today; item 4 gives it the socket)
  +disk     with --vfs-cache-mode writes --vfs-write-back 0: a file waits in a folder on disk, and is sent before its close is answered
  +spool    without that store, but with a folder for its own short-lived files (TMPDIR): a file of unknown length on its way to a service that wants it told
rclone runs as a user of its own (959), without a capability, in a network of its own where the services' names are this computer's: nothing real can be
reached. Its settings with the token are a file without a name, in memory (memfd).

The ways not chosen fail some checks, and that is the finding (fuse+disk never tells of a failed save); the chosen one, dav+spool, and the whole chain, davfs+spool, pass whole.
GD_SVC="drive onedrive dropbox": only these; GD_TRACE=FILE: the system calls, with strace; GD_KEEP=1: the logs kept.

  python3 gd165_connect.py RCLONE [WAY...]      RCLONE: the official binary, its checksum and signature checked first. Needs root, /dev/fuse, openssl.
GPL-2.0-or-later."""
import atexit, ctypes, http.client, json, os, shutil, signal, socket, ssl, subprocess, sys, tempfile, threading, time
from urllib.parse import quote

if os.geteuid() or len(sys.argv) < 2:
    sys.exit('SKIP: needs root and rclone' if os.geteuid() else __doc__)
RC = os.path.realpath(sys.argv[1])
WAYS = sys.argv[2:] or ['dav', 'dav+spool', 'dav+disk', 'fuse', 'fuse+spool', 'fuse+disk', 'davfs+spool']
if os.environ.get('GD_IN') != '1':
    os.execvpe('unshare', ['unshare', '-n', '-m', '--propagation', 'private', sys.executable, os.path.abspath(__file__), RC] + WAYS, dict(os.environ, GD_IN='1'))
HERE = os.path.dirname(os.path.abspath(__file__))
T = tempfile.mkdtemp(prefix='gd165.')
os.chmod(T, 0o711)
UID, MB = 959, 1 << 20
libc = ctypes.CDLL(None, use_errno=True)
NAMES = ['www.googleapis.com', 'drive.googleapis.com', 'oauth2.googleapis.com', 'graph.microsoft.com', 'login.microsoftonline.com', 'up.onedrive.test',
         'api.dropboxapi.com', 'content.dropboxapi.com', 'notify.dropboxapi.com', 'api.dropbox.com']
bad = 0
RES = {}


def sh(c):
    subprocess.run(c, shell=True, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def check(what, ok, more=''):
    global bad
    bad += not ok
    print('%s %s%s' % ('PASS' if ok else 'FAIL', what, '' if ok else ' - %s' % (more,)), flush=True)


# ---- the network: this computer alone, with the services' names, and an authority of the test's own
sh('ip link set lo up')
open(T + '/hosts', 'w').write('127.0.0.1 localhost %s\n' % ' '.join(NAMES))
os.chmod(T + '/hosts', 0o644)
open(T + '/ext', 'w').write('subjectAltName=%s\n' % ','.join('DNS:' + n for n in NAMES + ['localhost']))
sh('cd %s && openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.crt -days 2 -subj "/CN=Rudolf test authority" -addext keyUsage=critical,keyCertSign && openssl req -newkey rsa:2048 -nodes -keyout s.key -out s.csr '
   '-subj "/CN=clouds" && openssl x509 -req -in s.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out s.crt -days 2 -extfile ext && chmod 644 ca.crt s.key' % T)
sh('mount --bind %s/hosts /etc/hosts && mount --bind %s/ca.crt /etc/ssl/certs/ca-certificates.crt' % (T, T))
for k in list(os.environ):
    if k.lower().endswith('_proxy') or k.startswith('RCLONE_') or k.startswith('SSL_CERT'):
        del os.environ[k]
SRV = subprocess.Popen([sys.executable, HERE + '/fixtures/bigclouds.py', '443', T + '/s.crt', T + '/s.key', T + '/log'])
atexit.register(SRV.terminate)
for i in range(100):
    if os.path.exists(T + '/log') and 'ready' in open(T + '/log').read():
        break
    time.sleep(0.1)
CTX = ssl.create_default_context(cafile=T + '/ca.crt')


def t_(what, body=None, **q):
    c = http.client.HTTPSConnection('www.googleapis.com', 443, context=CTX, timeout=30)
    c.request('POST', '/_t/%s?%s' % (what, '&'.join('%s=%s' % (k, quote(str(v))) for k, v in q.items())), body)
    r = c.getresponse()
    d = r.read()
    return d if r.status == 200 else None


def asked():
    return open(T + '/log').read().count('\n')


# ---- rudolf-davfs, and a small keeper for it (the drives helper's part: whose it is, the address, files without a name)
if any(w.startswith('davfs') for w in WAYS):
    sh('gcc -O2 -DDAVFS_TEST -o %s/davfs %s/../../sys/rudolf-davfs.c $(pkg-config --cflags --libs fuse3) -ldl -lpthread && chmod 755 %s/davfs' % (T, HERE, T))


def keeper(s, d, said):
    while True:
        try:
            m = s.recv(5000)
        except OSError:
            return
        if not m:
            return
        if m == b'S':
            f = os.open(d, os.O_TMPFILE | os.O_RDWR, 0o600)
            socket.send_fds(s, [b'F'], [f])
            os.close(f)
        else:
            said.append(m.decode())


def davfs(r, port):
    a, b = socket.socketpair(socket.AF_UNIX, socket.SOCK_SEQPACKET)
    r.mnt, r.said, r.dir = r.home + '.m', [], r.home + '.d'
    os.mkdir(r.mnt)
    os.mkdir(r.dir, 0o700)
    f = os.open('/dev/fuse', os.O_RDWR)
    if libc.mount(b'rudolf-cloud', r.mnt.encode(), b'fuse.rudolf-cloud', 6, b'fd=%d,rootmode=40000,user_id=0,group_id=0' % f):
        sys.exit('FAIL mount (davfs)')
    p = os.fork()
    if not p:
        x, y = os.dup2(f, 70), os.dup2(b.fileno(), 71)
        os.dup2(os.open(r.log + '.davfs', os.O_WRONLY | os.O_CREAT, 0o600), 2)
        os.dup2(x, 3)
        os.dup2(y, 4)
        os.setgroups([])
        os.setresgid(957, 957, 957)
        os.setresuid(957, 957, 957)
        libc.prctl(38, 1, 0, 0, 0)
        os.closerange(5, 100)
        os.execve(T + '/davfs', ['rudolf-davfs', 'mount'], {'RUDOLF_DAVFS_CA': '/etc/ssl/certs/ca-certificates.crt'})
    os.close(f)
    b.close()
    a.send(b'O 1001 1001')
    a.send(b'Ahttps://localhost:%d/\nnobody\nnothing' % port)
    threading.Thread(target=keeper, args=(a, r.dir, r.said), daemon=True).start()
    r.dpid, r.ks = p, a


# ---- rclone, started as the drives helper would
class Rclone:
    def __init__(self, way, svc, life=3600):
        self.way, self.svc, self.n = way, svc, 0
        self.disk = way.endswith('+disk')
        self.cfg = os.memfd_create('rudolf-clouds', 0)
        os.fchmod(self.cfg, 0o444)
        self.token(life)
        self.home = tempfile.mkdtemp(prefix='c.', dir=T)
        room = self.disk or way.endswith('+spool')
        os.chmod(self.home, 0o700 if room else 0o000)
        if room:
            os.chown(self.home, UID, UID)
        # (not /tmp: a spool file there would be a person's file outside their encrypted home, so it is made to fail and be seen)
        env = {'PATH': '/usr/bin', 'HOME': '/nonexistent', 'TMPDIR': self.home, 'GOMEMLIMIT': '128MiB'}
        arg = ['rclone', '--config', '/proc/self/fd/%d' % self.cfg, '--cache-dir', self.home, '--low-level-retries', '3', '--contimeout', '10s', '--timeout', '30s', '--use-mmap',
               '--buffer-size', '4M', '--drive-chunk-size', '8M', '--dropbox-batch-mode', 'off', '--dir-cache-time', '10s', '--poll-interval', '0', '-v']
        arg += ['--vfs-cache-mode', 'writes', '--vfs-write-back', '0'] if self.disk else ['--vfs-cache-mode', 'off']
        self.log = T + '/rclone.%s.%s.log' % (way, svc)
        keep = [self.cfg]
        self.mnt = None
        self.dpid = 0
        if way.startswith('davfs'):
            arg += ['serve', 'webdav', 'c:', '--addr', '127.0.0.1:8650', '--cert', T + '/s.crt', '--key', T + '/s.key']
        elif way.startswith('dav'):
            self.sock = self.home + '.s'
            l = socket.socket(socket.AF_UNIX)
            l.bind(self.sock)
            l.listen(16)
            keep.append(l.fileno())
            env['LISTEN_FDS'] = '1'
            arg += ['serve', 'webdav', 'c:']
        else:
            self.mnt = self.home + '.m'
            os.mkdir(self.mnt)
            f = os.open('/dev/fuse', os.O_RDWR)
            o = 'fd=%d,rootmode=40000,user_id=0,group_id=0,max_read=131072' % f
            if libc.mount(b'rclone', self.mnt.encode(), b'fuse.rudolf-cloud', 6, o.encode()):
                sys.exit('FAIL mount: %s' % os.strerror(ctypes.get_errno()))
            keep.append(f)
            arg += ['mount2', 'c:', '/dev/fd/%d' % f, '--allow-non-empty']
        t = time.time()
        self.pid = os.fork()
        if not self.pid:
            lg = os.open(self.log, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            os.dup2(os.open('/dev/null', os.O_RDONLY), 0)
            os.dup2(lg, 1)
            os.dup2(lg, 2)
            if env.get('LISTEN_FDS'):   # (systemd's own way: the first is descriptor 3)
                a, b = os.dup(self.cfg), os.dup(l.fileno())
                a = os.dup2(a, 60)
                os.dup2(b, 3)
                arg[2] = '/proc/self/fd/60'
                env['LISTEN_PID'] = str(os.getpid())
                fds = [3, 60]
            else:
                fds = keep
            for x in fds:
                os.set_inheritable(x, True)
            os.chdir('/')
            os.setgroups([])
            os.setresgid(UID, UID, UID)
            os.setresuid(UID, UID, UID)
            libc.prctl(38, 1, 0, 0, 0)   # (no new privileges)
            if os.environ.get('GD_TRACE'):   # (what it asks of the system: item 4's lists are made from it)
                os.execve(shutil.which('strace'), ['strace', '-D', '-f', '-o', os.environ['GD_TRACE'] + '.' + way + '.' + svc, RC] + arg[1:], env)
            os.execve(RC, arg, env)
        for x in keep[1:]:
            os.close(x) if self.mnt else None
        if env.get('LISTEN_FDS'):
            l.close()
        if way.startswith('davfs'):
            for i in range(200):
                try:
                    socket.create_connection(('127.0.0.1', 8650), 1).close()
                    break
                except OSError:
                    time.sleep(0.05)
            davfs(self, 8650)
        self.ok = False
        for i in range(200):
            try:
                self.ls('')
                if self.dpid and not any('"ready"' in x for x in self.said):   # (it says so once it has the cloud's first answer)
                    raise OSError(11, str(self.said))
                self.ok = True
                break
            except OSError as e:
                if isinstance(e, TimeoutError):
                    break
                if os.waitpid(self.pid, os.WNOHANG)[0]:
                    self.pid = 0
                    break
                time.sleep(0.05)
        self.up = time.time() - t

    def token(self, life, tok=None):
        self.n += 1
        self.tok = tok or 'TOKEN-%s-%s-%d-%d' % (self.svc, self.way, os.getpid(), self.n)
        if not tok:
            t_('tok', **{self.svc: self.tok})
        x = {'drive': 'type = drive\nscope = drive\nuse_trash = true\n', 'onedrive': 'type = onedrive\ndrive_id = D1\ndrive_type = personal\n', 'dropbox': 'type = dropbox\n'}[self.svc]
        j = '{"access_token":"%s","token_type":"Bearer","expiry":"%s"}' % (self.tok, time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(time.time() + life)))
        b = ('[c]\n%sclient_id = test\nclient_secret = test\ntoken = %s\n' % (x, j)).encode()
        os.pwrite(self.cfg, b, 0)
        os.ftruncate(self.cfg, len(b))

    # the same five things of both ways; OSError when the person would be told
    def req(self, m, p, body=None, **h):
        c = http.client.HTTPConnection('localhost', timeout=120)
        c.sock = socket.socket(socket.AF_UNIX)
        c.sock.settimeout(120)
        c.sock.connect(self.sock)
        try:
            try:
                c.request(m, '/' + quote(p), body, {k.replace('_', '-'): v for k, v in h.items()})
            except BrokenPipeError:   # (it answered before it had the whole file: the answer is read, as libcurl does)
                c._HTTPConnection__state = 'Request-sent'
            r = c.getresponse()
            d = r.read()
        except http.client.HTTPException as e:
            raise OSError(5, repr(e))
        finally:
            c.close()
        if r.status >= 400:
            raise OSError(r.status, d[:200].decode('utf8', 'replace').strip())
        return d

    def ls(self, p):
        if self.mnt:
            return sorted(os.listdir(self.mnt + '/' + p))
        d = self.req('PROPFIND', p + '/' if p else '', Depth='1').decode()
        import re
        from urllib.parse import unquote
        return sorted(x for x in (unquote(h).rstrip('/').rpartition('/')[2] for h in re.findall(r'<D:href>([^<]*)</D:href>', d)[1:]) if x)

    def get(self, p, a=None, z=None):
        if self.mnt:
            with open(self.mnt + '/' + p, 'rb') as f:
                f.seek(a or 0)
                return f.read() if z is None else f.read(z - a + 1)
        return self.req('GET', p, **({} if a is None else {'Range': 'bytes=%d-%d' % (a, z)}))

    def put(self, p, b):
        if self.mnt:
            f = os.open(self.mnt + '/' + p, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o644)
            try:
                for i in range(0, len(b), MB):
                    os.write(f, b[i:i + MB])
            finally:
                os.close(f)   # (an error of the close is the last word)
        else:
            self.req('PUT', p, b)

    def mv(self, a, b):
        os.rename(self.mnt + '/' + a, self.mnt + '/' + b) if self.mnt else self.req('MOVE', a, Destination='http://localhost/' + quote(b), Overwrite='T')

    def rm(self, p):
        os.unlink(self.mnt + '/' + p) if self.mnt else self.req('DELETE', p)

    def mkdir(self, p):
        os.mkdir(self.mnt + '/' + p) if self.mnt else self.req('MKCOL', p)

    def left(self):
        return sum(len(f) for _, _, f in os.walk(self.home))

    def rss(self):
        s = open('/proc/%d/status' % self.pid).read()
        return int(s.split('VmHWM:')[1].split()[0]) // 1024, int(s.split('RssAnon:')[1].split()[0]) // 1024

    def end(self):
        t = time.time()
        if self.mnt:
            libc.umount2(self.mnt.encode(), 2)
        if self.pid:
            os.kill(self.pid, signal.SIGTERM)
            for i in range(100):
                if os.waitpid(self.pid, os.WNOHANG)[0]:
                    break
                time.sleep(0.05)
            else:
                os.kill(self.pid, 9)
                os.waitpid(self.pid, 0)
        if self.dpid:
            os.waitpid(self.dpid, 0)
            self.ks.close()
        os.close(self.cfg)
        return time.time() - t


def said(f, *a):
    """(what the program was told: None or the error, how long it took)"""
    t = time.time()
    try:
        f(*a)
        return None, time.time() - t
    except OSError as e:
        return '%s %s' % (e.errno, e.strerror or ''), time.time() - t


def at(svc, p):
    return t_('get', s=svc, p=p)


def has(svc, p):
    return json.loads(t_('ls', s=svc)).get('/' + p, None)


small, mid, big, old = b'small\n' * 100, os.urandom(300000), os.urandom(20 * MB), b'the old one, whole\n' * 5000
for way in WAYS:
    for svc in (os.environ.get('GD_SVC') or 'drive onedrive dropbox').split():
        d = way.replace('+', '-')
        for p, b in ((d, None), (d + '/hello.txt', b'hello'), (d + '/big.bin', big), (d + '/keep.bin', old), (d + '/keep2.bin', old)):
            t_('put' if b else 'mkdir', b, s=svc, p=p)
        w, R = '%s, %s: ' % (way, svc), {}
        RES[way, svc] = R
        r = Rclone(way, svc)
        check(w + 'starts (%.2f s)' % r.up, r.ok, open(r.log).read()[-900:])
        if not r.ok:
            r.end()
            continue
        R['start'] = r.up
        try:
            check(w + 'the list', r.ls(d) == ['big.bin', 'hello.txt', 'keep.bin', 'keep2.bin'], r.ls(d))
            t = time.time()
            check(w + 'a file read, and a piece of one', r.get(d + '/big.bin') == big and r.get(d + '/big.bin', 9 * MB, 9 * MB + 99) == big[9 * MB:9 * MB + 100])
            R['read MB/s'] = 20 / (time.time() - t)
            for n, b in (('small', small), ('300 KB', mid), ('20 MB', big), ('empty', b'')):
                e, s = said(r.put, d + '/w ' + n, b)
                R['write ' + n] = 'refused' if e else s
                print('     %swrite %s: %s, %.2f s' % (w, n, e or 'ok', s), flush=True)
                for i in range(30):   # (an empty one is sent once its last user has let go of it, a moment after the close)
                    if e or n != 'empty' or at(svc, d + '/w ' + n) == b:
                        break
                    time.sleep(0.1)
                check(w + 'a new file (%s) is there, or its writer is told' % n, e or at(svc, d + '/w ' + n) == b)
            e, s = said(r.put, d + '/keep.bin', small)
            R['over'] = e or 'ok'
            check(w + 'a file written over', not e and at(svc, d + '/keep.bin') == small, e)
            said(r.put, d + '/x.rudolf-tmp', small * 2)
            e, s = said(r.mv, d + '/x.rudolf-tmp', d + '/keep.bin')
            check(w + 'a file renamed over another (File Explorer, editors)', not e and at(svc, d + '/keep.bin') == small * 2 and has(svc, d + '/x.rudolf-tmp') is None, e)
            e = said(r.mkdir, d + '/New')[0] or said(r.mv, d + '/hello.txt', d + '/New/hi.txt')[0] or said(r.rm, d + '/w small')[0]
            check(w + 'a folder made, a file moved into it, one deleted', not e and at(svc, d + '/New/hi.txt') == b'hello' and has(svc, d + '/w small') is None, e)
            if r.mnt:
                def inside():
                    with open(r.mnt + '/' + d + '/big.bin', 'r+b') as f:
                        f.seek(5 * MB)
                        f.write(b'IN THE MIDDLE')
                e, s = said(inside)
                R['in the middle'] = e or 'ok'
                print('     %sa file changed in its middle: %s' % (w, e or 'ok'), flush=True)
                check(w + 'a file changed in its middle: as it should be, or the program is told', bool(e) or at(svc, d + '/big.bin') == big[:5 * MB] + b'IN THE MIDDLE' + big[5 * MB + 13:])
            for m, what in (('full', 'the account is full'), ('cut', 'the connection is cut half way'), ('gone', 'no network')):
                for n, b in (('300 KB', mid), ('20 MB', big)):
                    t_('mode', m=m)
                    e, s = said(r.put, d + '/keep2.bin', b)
                    t_('mode', m='ok')
                    R['%s %s' % (m, n)] = (e or 'NOT TOLD', s)
                    print('     %s%s, %s: %s (%.1f s), left on disk %d' % (w, what, n, e or 'NOT TOLD', s, r.left()), flush=True)
                    check(w + '%s (%s): the writer is told' % (what, n), bool(e))
                    check(w + '%s (%s): the old file is whole' % (what, n), at(svc, d + '/keep2.bin') == old, has(svc, d + '/keep2.bin'))
            b = (said(r.get, d + '/keep2.bin')[0] or ('the old one' if r.get(d + '/keep2.bin') == old else 'the unsaved one'))
            R['shown after failing'] = b
            time.sleep(70)
            R['a minute later'] = b = 'the old one' if at(svc, d + '/keep2.bin') == old else 'the unsaved one'
            print('     %safter the failures the folder shows %s, and a minute later the service has %s' % (w, R['shown after failing'], b), flush=True)
            t_('mode', m='gone')
            R['no network: a list'] = said(r.ls, d)[0] or 'ok'
            R['no network: a file'] = said(r.get, d + '/keep.bin')[0] or 'ok'
            t_('mode', m='ok')
            e, t = 'x', time.time()
            while e and time.time() - t < 60:
                e = said(r.put, d + '/after', small)[0]
                R['after an outage'] = '%s, %.0f s' % ('fails at first' if R.get('after an outage') or e else 'at once', time.time() - t)
                time.sleep(1 if e else 0)
            check(w + 'the network back, it goes on (%s)' % R['after an outage'], not e and at(svc, d + '/after') == small, e)
            R['left'] = r.left()
            t_('many', s=svc, p=d + '/many', n=2000)
            n, b = 0, time.time()
            while not n and time.time() - b < 60:   # (what another computer made is seen once rclone's list, and rudolf-davfs's, are old)
                time.sleep(3)
                a, t = asked(), time.time()
                try:
                    n = len(r.ls(d + '/many'))
                except OSError:
                    pass
            R['seen after, s'] = t - b
            R['2000 files'] = (time.time() - t, asked() - a)
            check(w + '2,000 files in a folder (%.1f s, %d requests)' % R['2000 files'], n == 2000, n)
            R['MB'] = r.rss()
            # the token: nowhere but in memory
            pr = '/proc/%d/' % r.pid
            seen = [x for x in ('cmdline', 'environ') if b'TOKEN-' in open(pr + x, 'rb').read()]
            seen += ['log'] if 'TOKEN-' in open(r.log).read() else []
            for dp, _, fs in os.walk(r.home):
                seen += [f for f in fs if b'TOKEN-' in open(os.path.join(dp, f), 'rb').read()]
            check(w + 'the token is in no command line, environment, log or file', not seen, seen)
        finally:
            R['end'] = r.end()
        # a new access token while it runs
        r = Rclone(way, svc, 20)   # (rclone counts it as over 10 s early)
        first = r.tok
        check(w + 'a token that soon ends is taken', r.ok and said(r.put, d + '/t1', small)[0] is None, open(r.log).read()[-600:])
        r.token(32)
        check(w + 'the next one is a new one', r.tok != first)
        time.sleep(11)
        e, s = said(r.put, d + '/t2', small)
        check(w + 'a new access token, written into the memory file, is used without starting again', not e and at(svc, d + '/t2') == small, (e, open(r.log).read()[-600:]))
        time.sleep(13)   # (nobody gave it the next one in time)
        e, s = said(r.put, d + '/t3', small)
        check(w + 'none in time: the writer is told (%.1f s)' % s, bool(e))
        R['no token: a list'] = said(r.ls, d + '/many')[0] or 'ok'
        R['no token: a file'] = said(r.get, d + '/t1')[0] or 'ok'
        r.token(3600)
        e, s = said(r.put, d + '/t4', small)
        check(w + '...and once there is one it goes on', not e and at(svc, d + '/t4') == small, (e, open(r.log).read()[-600:]))
        r.token(3600)    # (taken back at the service before its hour is over, and a new one is there)
        e, s = said(r.put, d + '/t5', small)
        R['taken back early'] = e or 'ok'
        print('     %sa token taken back early: %s' % (w, e or 'ok'), flush=True)
        check(w + 'a token taken back early: there, or told', bool(e) or at(svc, d + '/t5') == small)
        r.end()
SRV.terminate()
print('\n%-22s' % '' + ''.join('%-22s' % ('%s %s' % k) for k in RES))
for k in dict.fromkeys(x for r in RES.values() for x in r):
    f = lambda v: '%.2f' % v if isinstance(v, float) else ' '.join('%.1f' % x if isinstance(x, float) else str(x)[:14] for x in v) if isinstance(v, tuple) else str(v)[:20]
    print('%-22s' % k + ''.join('%-22s' % f(r.get(k, '-')) for r in RES.values()))
print('%s: %d failed' % ('OK' if not bad else 'FAILED', bad))
if os.environ.get('GD_KEEP'):
    print(T)
else:
    shutil.rmtree(T, ignore_errors=True)
sys.exit(bool(bad))
