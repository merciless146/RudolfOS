# 1.6.3 Part 30: the development link never sends a session's keys. rudolf-devlink on the host against the stand-in for
# GitHub (../ghstub.py), with STAND-IN secret files (random values made here, never real keys) under
# RUDOLF_DEVLINK_SROOT: the native session's password key and file key, rudolfd's token (RUDOLF_TOKEN), the link's own
# token, FIDO and re-key records, a keyring and a release key's file.
#   - a script that prints them (cat, hex in both cases, base64 padded, unpadded and URL-safe; stdout and stderr; across
#     the 1 MB cut) comes back without any of the values, with "(a secret, removed)" in their place;
#   - "get" of the files that hold them is refused, and nothing is sent;
#   - a file that is not one of them but holds a copy of a value is sent with the value taken out;
#   - the result says that something was taken out, never where; a result with nothing to take out says nothing.
# python3 devlink163_t.py   (needs gcc, libcrypto, libcurl.so.4; run as root also in the read-only view)
import base64, json, os, secrets, shutil, subprocess, sys, tempfile, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__)); SYS = os.path.join(HERE, '..', '..', 'sys')
T = tempfile.mkdtemp(prefix='devlink163-', dir='/var/tmp'); os.chmod(T, 0o755); BIN = f'{T}/rudolf-devlink'
subprocess.run(['gcc', '-O2', '-w', '-o', BIN, f'{SYS}/rudolf-devlink.c', '-lcrypto', '-ldl'], check=True)
PORT = 8631; TOKEN = 'github_pat_TEST' + secrets.token_hex(16); REPO = 'owner/rudolfos-devlink'; RDTOK = secrets.token_hex(16)
API = f'http://127.0.0.1:{PORT}'
stub = subprocess.Popen([sys.executable, os.path.join(HERE, '..', 'ghstub.py'), str(PORT), TOKEN, REPO, RDTOK])
DIR, RUN, SR = f'{T}/dir', f'{T}/run', f'{T}/sroot'
for d in (DIR, RUN, f'{SR}/run/rudolf', f'{SR}/persist/etc/fido', f'{SR}/persist/etc/rekey', f'{T}/home/ann/.local/share/keyrings', f'{T}/keys'): os.makedirs(d)
ENV = dict(os.environ, RUDOLF_DEVLINK_TEST='1', RUDOLF_DEVLINK_API=API, RUDOLF_DEVLINK_DIR=DIR, RUDOLF_DEVLINK_RUN=RUN, RUDOLF_DEVLINK_RD=API,
           RUDOLF_DEVLINK_SROOT=SR, RUDOLF_DEVLINK_UPDATE='/bin/false', RUDOLF_TOKEN=RDTOK)
P = N = 0


def ok(name, cond, detail=''):
    global P, N
    N += 1; P += bool(cond); print(('PASS ' if cond else 'FAIL ') + name + ('' if cond else ' - ' + str(detail)[:500]), flush=True)


def ctl(path, data=None):
    r = urllib.request.urlopen(urllib.request.Request(API + path, data=data, method='POST' if data is not None else 'GET'), timeout=10)
    return json.loads(r.read() or b'{}')


def files(): return {k: base64.b64decode(v) for k, v in ctl('/_files').items()}
def cmd(i, **kw): ctl(f'/_put?path=cmd/{i:06d}.json', json.dumps(kw).encode())


def result(i, t=40):
    end = time.time() + t
    while time.time() < end:
        f = files().get(f'res/{i:06d}.json')
        if f: return json.loads(f), f
        time.sleep(0.4)
    return None, b''


def spellings(h):
    """every spelling the link takes out: hex both cases, base64 padded/unpadded, standard/URL-safe"""
    b = bytes.fromhex(h); e = base64.b64encode(b).decode(); u = base64.urlsafe_b64encode(b).decode()
    return {h.lower(), h.upper(), e, e.rstrip('='), u, u.rstrip('=')}


def session(pk, fk): open(f'{SR}/run/rudolf/native-session', 'w').write(f'u-ann\nAnn\nadmin\n{pk}\n{fk}\n')


PK, FK = secrets.token_hex(32), secrets.token_hex(32)
session(PK, FK); os.chmod(f'{SR}/run/rudolf/native-session', 0o600)
open(f'{SR}/run/rudolf/native-locked', 'w').write('1')
open(f'{SR}/persist/etc/fido/u-ann.json', 'w').write(json.dumps({'v': 2, 'fk': FK}))
open(f'{SR}/persist/etc/rekey/u-ann', 'w').write(PK + '\n')
open(f'{T}/home/ann/.local/share/keyrings/login.keyring', 'w').write('stand-in keyring ' + secrets.token_hex(8))
open(f'{T}/keys/rudolf-signing.pem', 'w').write('stand-in, not a key ' + secrets.token_hex(8))
open(f'{T}/elsewhere.key', 'w').write('stand-in, not a key ' + secrets.token_hex(8))
open(f'{DIR}/token', 'w').write(TOKEN + '\n'); os.chmod(f'{DIR}/token', 0o600)
ALL = spellings(PK) | spellings(FK) | spellings(RDTOK) | {TOKEN}


def leaks(blob):
    s = blob.decode('utf-8', 'replace') if isinstance(blob, bytes) else blob
    return sorted(v for v in ALL if v in s)


def config(**kw):
    c = {'on': '1', 'repo': REPO, 'until': str(int(time.time()) + 3600), 'ask': '0', 'home': '1', 'restart': '0', 'change': '1'}; c.update({k: str(v) for k, v in kw.items()})
    open(f'{DIR}/config', 'w').write(''.join(f'{k}={v}\n' for k, v in c.items()))


def start():
    try: os.remove(f'{RUN}/stop')
    except FileNotFoundError: pass
    return subprocess.Popen([BIN, 'run'], env=ENV, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)


def stop(d):
    open(f'{RUN}/stop', 'w').write('1'); d.wait(15)


time.sleep(1)
B = lambda h: base64.b64encode(bytes.fromhex(h)).decode()
U = lambda h: base64.urlsafe_b64encode(bytes.fromhex(h)).decode().rstrip('=')
PRINT = f'''echo "plain words stay"
cat {SR}/run/rudolf/native-session
echo "upper {PK.upper()} b64 {B(PK)} url {U(FK)} nopad {B(FK).rstrip('=')}"
echo "rudolfd=$RUDOLF_TOKEN b64={B(RDTOK)}"
cat {DIR}/token
cat {SR}/persist/etc/fido/u-ann.json >&2; echo "err {FK}" >&2'''

config(); d = start(); time.sleep(2)
cmd(1, kind='sh', script=PRINT); r, raw = result(1)
ok('a script that prints the session\'s keys, rudolfd\'s token and the link\'s token: none of their values comes back', r and not leaks(raw), leaks(raw))
ok('...each is replaced with "(a secret, removed)", in stdout and in stderr', r and '(a secret, removed)' in r['stdout'] and '(a secret, removed)' in r['stderr'], r)
ok('...the rest of the output is untouched', r and 'plain words stay' in r['stdout'] and 'u-ann\nAnn\nadmin\n' in r['stdout'] and r['status'] == 0, r)
ok('...and the result says that secrets were taken out, without saying where or how many', r and 'secretsRemoved' in r and not any(w in r['secretsRemoved'] for w in ('stdout', 'stderr', 'line', '1', '2', '3')), r and r.get('secretsRemoved'))
cmd(2, kind='sh', script='echo nothing secret here'); r, raw = result(2)
ok('a result with nothing to take out says nothing about it', r and r['stdout'] == 'nothing secret here\n' and 'secretsRemoved' not in r, r)
cmd(3, kind='sh', script=f"head -c {(1 << 20) - 30} /dev/zero | tr '\\0' x; echo {PK}; head -c 4000 /dev/zero | tr '\\0' y"); r, raw = result(3, 60)
ok('a value across the 1 MB cut is still taken out, and the output is still cut and says so', r and not leaks(raw) and PK[:30] not in r['stdout'] and 'cut' in r['stdout'][-60:], r and r['stdout'][-120:])
# get of the files that hold secrets: refused, nothing sent
refuse = [f'{SR}/run/rudolf/native-session', f'{SR}/run/rudolf/native-locked', f'{SR}/persist/etc/fido/u-ann.json', f'{SR}/persist/etc/rekey/u-ann',
          f'{T}/home/ann/.local/share/keyrings/login.keyring', f'{T}/keys/rudolf-signing.pem', f'{T}/elsewhere.key', f'{DIR}/token', '/proc/self/environ']
for i, p in enumerate(refuse):
    cmd(10 + i, kind='get', path=p); r, raw = result(10 + i)
    ok(f'get {p.replace(T, "T")}: refused, and nothing sent', r and r['status'] == -1 and ('never sent' in r.get('error', '')) and not r['files'] and not any(k.startswith(f'res/{10 + i:06d}/') for k in files()) and not leaks(raw), r)
os.symlink(f'{SR}/run/rudolf/native-session', f'{T}/innocent-link')
cmd(30, kind='get', path=f'{T}/innocent-link'); r, raw = result(30)
ok('...a link to one is refused too (the real path is what counts)', r and r['status'] == -1 and not r['files'], r)
open(f'{T}/copy.txt', 'w').write(f'a log line\nkey={PK}\nb64={B(FK)}\nend\n')
cmd(31, kind='get', path=f'{T}/copy.txt'); r, raw = result(31)
sent = files().get('res/000031/copy.txt', b'')
ok('a file that is not one of them but holds copies of the values is sent with the values taken out', r and r['status'] == 0 and sent.startswith(b'a log line\n') and b'(a secret, removed)' in sent and not leaks(sent) and sent.endswith(b'end\n'), sent[:300])
ok('...and its result says so', r and 'secretsRemoved' in r, r)
open(f'{T}/plain.txt', 'w').write('just text\n')
cmd(32, kind='get', path=f'{T}/plain.txt'); r, raw = result(32)
ok('an ordinary file is sent as it is', r and r['status'] == 0 and files().get('res/000032/plain.txt') == b'just text\n' and 'secretsRemoved' not in r, r)
PK2, FK2 = secrets.token_hex(32), secrets.token_hex(32); session(PK2, FK2); ALL |= spellings(PK2) | spellings(FK2)
cmd(33, kind='sh', script=f'cat {SR}/run/rudolf/native-session; echo {B(PK2)}'); r, raw = result(33)
ok('another session signed in: its keys are read afresh and taken out too', r and not leaks(raw) and r['stdout'].count('(a secret, removed)') == 3, r)
session(PK, FK)
stop(d)

if os.geteuid() == 0:
    config(change=0); d = start(); time.sleep(2)
    cmd(40, kind='sh', script=f'id -u; cat {SR}/run/rudolf/native-session; echo {PK.upper()}'); r, raw = result(40)
    ok('read-only view (as nobody, reading everything): the values are taken out there too', r and '65534' in r['stdout'] and not leaks(raw) and '(a secret, removed)' in r['stdout'], r)
    stop(d)
else:
    print('SKIP the read-only view: needs root')

# nothing the link writes (results, status, state) holds a value (its local log keeps the commands as the developer wrote them)
bad = [k for k, v in files().items() if leaks(v) and not k.startswith('cmd/')]
for root, _, fs in os.walk(T):
    for f in fs:
        p = os.path.join(root, f)
        if p.startswith(SR) or p.startswith(f'{T}/home') or p in (f'{DIR}/token', f'{DIR}/log', f'{T}/innocent-link', BIN, f'{T}/copy.txt'): continue
        try:
            if leaks(open(p, 'rb').read()): bad.append(p)
        except Exception: pass
ok('no result, status or state file holds any of the values', not bad, bad)
stub.kill(); shutil.rmtree(T)
print(f'{P}/{N} passed'); sys.exit(0 if P == N else 1)
