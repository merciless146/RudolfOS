# (termat165_t.sh's steps, in the mount namespace it made: /persist/debian is a stand-in Debian)
import glob, json, os, socket, subprocess, sys, time
W = sys.argv[1]; R = []; N = 0
def ok(n, c, d=''):
    R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + ('' if c else ' - ' + repr(d)[:900])); sys.stdout.flush()
RUN = '/run/rudolf'; BIN = RUN + '/deb-bin'; ANN = b'/persist/accounts/uAnn'; H = b'/home/acct1001'; UID = 1001
def call(sid, line, data=b''):
    s = socket.socket(socket.AF_UNIX); s.settimeout(8); s.connect(RUN + '/term/%s.sock' % sid); s.sendall(line.encode() + b'\n' + data); o = b''
    try:
        while True:
            b = s.recv(65536)
            if not b: break
            o += b
    except OSError: pass
    s.close(); return o
def ask(body):
    a = [W + '/termapi']
    if body is not None: open(W + '/body', 'wb').write(body); a.append(W + '/body')
    o = subprocess.run(a, stdout=subprocess.PIPE).stdout.decode('utf-8', 'replace'); return int(o[:3]), json.loads(o[4:])
def shell(sid):   # (the tab's shell: the process of the sandbox with its mark, whose name is bash)
    for p in glob.glob('/proc/[0-9]*'):
        try:
            if b'RUDOLF_TERM=' + sid.encode() + b'\0' in open(p + '/environ', 'rb').read() + b'\0' and open(p + '/comm').read().strip() == 'bash': return p
        except OSError: pass
def opened(body, enter=True):
    """term/open: (status, the shell's folder as the kernel has it, what the terminal shows)"""
    c, j = ask(body)
    if c != 200: return c, None, j.get('error')
    sid = j['id']; p = None; t = time.time()
    while time.time() - t < 8 and not p: p = shell(sid); time.sleep(0.05)
    if enter: call(sid, 'W 8', b'\necho K\n'); t = time.time()
    while time.time() - t < 8 and b'\nK' not in call(sid, 'R 0 0').replace(b'\r', b''): time.sleep(0.05)
    at = os.readlink((p or '/proc/0').encode() + b'/cwd') if p else None; o = call(sid, 'R 0 0'); call(sid, 'K'); return c, at, o
def mk(d):   # (each folder of it the account's)
    x = ANN
    for n in d[len(ANN) + 1:].split(b'/'):
        x += b'/' + n
        if not os.path.isdir(x): os.mkdir(x); os.chown(x, UID, UID)
def pwned(): return [os.path.join(d, n) for t in (b'/persist/accounts', b'/persist/debian/tmp', b'/persist/debian/home') for d, ds, fs in os.walk(t) for n in fs if n.startswith(b'pwned')]

for d in (ANN, b'/persist/accounts/uBob/Documents', H, b'/media/stick', b'/persist/home/rudolf', b'/run/user/1001'): os.makedirs(d, exist_ok=True)
subprocess.run(['mount', '--bind', ANN, H], check=True); os.chown(ANN, UID, UID); os.chmod(ANN, 0o700); os.chown('/run/user/1001', UID, UID)
# (Debian's own prompt: the folder, and the folder again in the window's title)
open(ANN + b'/.profile', 'w').write("PS1='${debian_chroot:+($debian_chroot)}\\u@\\h:\\w\\$ '\nPS1=\"\\[\\e]0;${debian_chroot:+($debian_chroot)}\\u@\\h: \\w\\a\\]$PS1\"\n")
open(RUN + '/home-session', 'w').write('uAnn\n')
ENV = 'DISPLAY=:0\nHOME=/home/acct1001\nUSER=acct1001\nLOGNAME=acct1001\nXDG_RUNTIME_DIR=/run/user/1001\nXDG_CURRENT_DESKTOP=Rudolf\n'
open(RUN + '/acct-session.env', 'w').write(ENV); os.symlink(W + '/rudolf-debian', BIN)

NAMES = [('a command, $(...)', b'$(touch pwned1)'), ('a command, `...`', b'`touch pwned2`'), ('; and a command', b'; touch pwned3 ;'), ('| and &', b'a | touch pwned4 & b'), ('quotes', b'it\'s "quoted" \'; touch pwned5; \''),
         ('* and ?', b'*?[a]{b,c}~'), ('a leading -', b'-rf'), ('two leading -', b'--root'), ('a line break', b'line\ntouch pwned6\nbreak'), ('spaces at both ends', b'  two  spaces  '), ('accents and other letters', 'Été à Müller 日本 Ж'.encode()),
         ('a backslash', b'back\\slash\\$(touch pwned7)'), ('% + & # as in an address', b'%2e%2e%2F+&#?a=b'), ('terminal escapes', b'\x1b]0;title\x07\x1b[2J'), ('bytes that are not UTF-8', b'caf\xe9 \xff'), ('a name of 255 bytes', b'n' * 255)]
for n, d in NAMES:
    mk(ANN + b'/Documents/' + d + b'/in it'); c, at, o = opened(ANN + b'/Documents/' + d); c2, at2, o2 = opened(H + b'/Documents/' + d + b'/in it')
    w = b'/home/rudolf/Documents/' + d; ok('1. %s: the shell is in that folder, and in one in it' % n, c == c2 == 200 and at == w and at2 == w + b'/in it', (c, at, c2, at2, o))
long = ANN + b'/Documents'
while len(long) + 201 < 4060: long += b'/' + b'L' * 200
fd = os.open(ANN + b'/Documents', os.O_RDONLY); mk0 = long[len(ANN) + 11:].split(b'/')
for x in mk0:
    try: os.mkdir(x, dir_fd=fd)
    except FileExistsError: pass
    os.chown(x, UID, UID, dir_fd=fd); n = os.open(x, os.O_RDONLY, dir_fd=fd); os.close(fd); fd = n
os.close(fd); c, at, o = opened(long); ok('1. a path of %d bytes, whole' % len(long), c == 200 and at == b'/home/rudolf' + long[len(ANN):], (c, len(at or b''), o[-300:] if o else o))
ok('1. none of the names ran as a command', not pwned(), pwned())

for n, b, w in (('the home itself', ANN, b'/home/rudolf'), ('...by its Linux user\'s name', H, b'/home/rudolf'), ('a hidden folder', ANN + b'/.config/app', b'/home/rudolf/.config/app'), ('Wine\'s C: drive', H + b'/.wine/drive_c/Games', b'/home/rudolf/.wine/drive_c/Games')):
    if b not in (ANN, H): mk(ANN + b[len(ANN if b.startswith(ANN) else H):])
    c, at, o = opened(b); ok('2. ' + n, c == 200 and at == w, (c, at, o))
c, at, o = opened(None); ok('2. no folder asked: the home folder, nothing said, as before', c == 200 and at == b'/home/rudolf' and b'could not' not in o, (c, at, o))

tabs = lambda: len(glob.glob(RUN + '/term/*.sock')); n0 = tabs()
for n, b in (('another account\'s folder', b'/persist/accounts/uBob/Documents'), ('all accounts', b'/persist/accounts'), ('a drive', b'/media/stick'), ('the disk', b'/persist'), ('/', b'/'), ('/etc', b'/etc'), ('".." out of the home', ANN + b'/../uBob'), ('".." at the end', ANN + b'/Documents/..'),
             ('"."', ANN + b'/./Documents'), ('an empty name', ANN + b'//Documents'), ('a slash at the end', ANN + b'/Documents/'), ('a name that begins the same', b'/persist/accounts/uAnnie'), ('...its Linux user\'s too', b'/home/acct10011'), ('Debian\'s own name for it', b'/home/rudolf/Documents'),
             ('not a whole path', b'Documents'), ('an option', b'--root'), ('a zero byte', ANN + b'/Documents\0/x'), ('4,096 bytes and more', ANN + b'/' + b'x/' * 2100 + b'x')):
    c, at, o = opened(b); ok('3. refused: ' + n, c == 409 and o == 'Linux cannot reach this folder', (c, at, o))
ok('3. ...and no terminal was started for them', tabs() == n0, tabs())

os.mkdir(ANN + b'/shut'); os.chmod(ANN + b'/shut', 0o700); os.symlink(b'/persist/accounts/uBob', ANN + b'/out'); os.symlink(b'Documents', ANN + b'/inner'); os.makedirs(b'/persist/accounts/uBob', exist_ok=True)
for n, b, e in (('a folder that is gone', b'gone $(touch pwned8)\x1b[31m', b'No such file or directory'), ('a folder of someone else\'s', b'shut', b'Permission denied'), ('a link to another account\'s folder', b'out', b'No such file or directory'), ('a file', b'.profile', b'Not a directory')):
    c, at, o = opened(ANN + b'/' + b); ok('4. %s: said, and the shell is in the home folder' % n, c == 200 and at == b'/home/rudolf' and b'The folder could not be opened here (' + e + b'), so the terminal starts in your home folder.' in o and b'gone' not in o and b'[31m' not in o, (c, at, o))
c, at, o = opened(ANN + b'/inner'); ok('4. a link within the home: the folder it leads to', c == 200 and at == b'/home/rudolf/Documents', (c, at, o)); ok('4. nothing ran', not pwned(), pwned())
subprocess.run([W + '/rudolf-debian', 'stop'])

# 5. no Linux user for the account: rudolf-debian replaced by one that writes its arguments down
os.unlink(BIN); open(BIN, 'w').write('#!/bin/sh\nprintf "%s\\0" "$@" > /run/rudolf/argv\necho "$2"\n'); os.chmod(BIN, 0o755)
def args(b):
    if os.path.exists(RUN + '/argv'): os.unlink(RUN + '/argv')
    c, j = ask(b); return c, open(RUN + '/argv', 'rb').read().split(b'\0')[:-1] if os.path.exists(RUN + '/argv') else None
odd = b'/Documents/ $(id) "x"\n--root'
c, a = args(ANN + odd); ok('5. (with its Linux user) one argument, byte for byte', c == 200 and a and a[0] == b'pty' and a[2:] == [b'--cwd', b'/home/rudolf' + odd], (c, a))
os.unlink(RUN + '/acct-session.env')
for b, w in ((ANN + odd, b'/home/rudolf' + odd), (ANN + b'/Downloads', b'/home/rudolf/Downloads'), (b'/home/rudolf/Pictures', b'/home/rudolf/Pictures'), (b'/home/rudolf' + odd, b'/home/rudolf' + odd)):
    c, a = args(b); ok('5. without: %r' % b[-26:], c == 200 and a and a[2:] == [b'--cwd', w], (c, a))
for b in (ANN, ANN + b'/Projects', ANN + b'/.config', ANN + b'/Documentsx', b'/home/rudolf', b'/home/rudolf/.ssh', b'/home/rudolf/Documentsx', b'/home/rudolf/Documents/../.ssh', H + b'/Documents'):
    c, a = args(b); ok('5. without: refused, %r' % b[-26:], c == 409 and a is None, (c, a))
c, a = args(None); ok('5. no folder asked: no argument for one', c == 200 and a and len(a) == 2, (c, a))
print('%d/%d passed' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
