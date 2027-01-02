"""1.6.5 (docs/plan-1.6.5.md Part 12, step 2): the checks of mailkeep165_t.sh, which has set up the accounts, their keyrings and the programs.
   mailkeep165_t.py DIR ANN BOB      GPL-2.0-or-later."""
import glob, json, os, re, shutil, signal, subprocess, sys, threading, time
from urllib.parse import quote
T, ANN, BOB = sys.argv[1:4]
sys.path.insert(0, T + '/iso/qt/host/fixtures')
import mailserver
from mailserver import Folder, MailServer, USER
UIDS = {ANN: 1001, BOB: 1002}; PW = 'pw-ann'; RUN = '/run/rudolf'
GOOD = MailServer(T + '/srv.crt', T + '/srv.key'); GOOD.start(993, 143, 465, 587)
SELF = MailServer(T + '/self.crt', T + '/self.key'); SELF.start(8661, 0, 8662, 0)
N = F = 0; SEEN = set(); WHO = None


def ok(what, good, more=''):
    global N, F
    N += 1
    print(('PASS ' if good else 'FAIL ') + what + ('' if good else f' - {str(more)[:900]}'), flush=True); F += not good
    return good


class Bad(Exception):
    pass


def need(what, good, more=''):
    """a part of a check: the first that fails ends it"""
    if not good:
        raise Bad(f'{what}: {str(more)[:700]}')


# ---- asking
def ask(line, body=None, prog='t', timeout=60):
    """a request of rudolfd's, as the page would make it: its status and its JSON"""
    if body is not None:
        with open(T + '/body', 'wb') as f:
            f.write(body if isinstance(body, bytes) else body.encode())
        line += f' <{T}/body'
    p = subprocess.run([T + '/rootd', f'{T}/{prog}', T + '/accounts', T + '/ls.json', line], env=dict(os.environ, FSU_MAP=T + '/map'), capture_output=True, timeout=timeout)
    a = p.stdout.decode('utf-8', 'replace'); head, _, b = a.partition('|')
    with open(T + '/api.log', 'a') as f:
        f.write(f'{line}\n{a}{p.stderr.decode("utf-8", "replace")}')
    try:
        return int(head.split()[1]), json.loads(b)
    except (IndexError, ValueError):
        raise Bad(f'no answer to {line[:200]}: {a[:300]!r} {p.stderr[-300:]!r}')


def sess(who):
    """who is signed in from now on (None: nobody)"""
    global WHO
    for f in ('home-session', 'guest-session', 'acct-session.env'):
        if os.path.exists(f'{RUN}/{f}'):
            os.unlink(f'{RUN}/{f}')
    time.sleep(1.1); WHO = who
    if who == 'guest':
        open(RUN + '/guest-session', 'w').close()
    elif who:
        with open(RUN + '/home-session', 'w') as f:
            f.write(who + '\n')
        shutil.copy(f'{T}/env.{UIDS[who]}', RUN + '/acct-session.env')


def portal(who, *a, text=None):
    u = str(UIDS[who])
    return subprocess.run(['setpriv', '--reuid', u, '--regid', u, '--clear-groups', 'env', '-i', 'PATH=' + os.environ['PATH'], f'HOME={T}/h/acct{u}', f'XDG_RUNTIME_DIR=/run/user/{u}',
                           f'DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/{u}/bus', T + '/rp', *a], input=text, capture_output=True, text=True).stdout


def mails():
    """rudolf-mail's processes"""
    out = []
    for p in glob.glob('/proc/[0-9]*'):
        try:
            with open(p + '/cmdline', 'rb') as f:
                if f.read().startswith(b'rudolf-mail\0run'):
                    out.append(int(p[6:]))
        except OSError:
            pass
    return out


def until(f, secs=6):
    for _ in range(int(secs * 20)):
        if f():
            return True
        time.sleep(.05)
    return False


def entry(host='mail.example.com', ports=(993, 465), tls=('tls', 'tls'), certs=('', ''), pw=PW, addr=USER, name='Ann Example', user=''):
    return '\n'.join([addr, name, user, pw, host, str(ports[0]), tls[0], certs[0], host, str(ports[1]), tls[1], certs[1]])


SELFP = dict(host='self.example.com', ports=(8661, 8662))


def add(**k):
    c, j = ask('POST mail/add', entry(**k)); need('a mail account added', c == 200 and j['ok'], j)
    return j['id']


def hx(s):
    return (s if isinstance(s, bytes) else s.encode()).hex()


INBOX = hx('INBOX')


def reset():
    """everybody signed out, no mail account kept, the servers as they were"""
    sess(None); until(lambda: not mails())
    for w in (ANN, BOB):
        for l in portal(w, '--keyring-all', 'mail').split('\n'):
            m = re.match('m1:([0-9a-f]{16}):', l)
            if m:
                portal(w, '--keyring-clear', 'mail-' + m.group(1))
    mailserver.PASS = PW
    for s in (GOOD, SELF):
        g = MailServer(T + '/srv.crt', T + '/srv.key'); s.folders, s.mode, s.took, s.log, s.signins = g.folders, '', [], [], 0
    SELF.ctx.load_cert_chain(T + '/self.crt', T + '/self.key'); fake(None); lock(False); offer(1)
    sess(ANN)


def conf(k, v):
    with open(T + '/rr.conf') as f:
        s = re.sub(f'(?m)^{k}=.*$', f'{k}={v}', f.read())
    with open(T + '/rr.conf', 'w') as f:
        f.write(s)


def offer(n):
    conf('RR_TEST_MAIL_OFFER', n)


def lock(on):
    for d in ('/persist/etc/rudolf', RUN):
        os.makedirs(d, exist_ok=True); p = d + '/native-locked'
        if on:
            open(p, 'w').close()
        elif os.path.exists(p):
            os.unlink(p)


# ---- a rudolf-mail that does as it likes: what a server could make of it, if it ever took it over
FAKE = '''#!/usr/bin/python3
import os, socket
l = socket.socket(fileno=3); c = socket.socket(fileno=4); c.recv(9000); c.send(b'R')
while True:
    s, _ = l.accept(); q = s.recv(40000)
    for p in %r: s.send(p)
    s.close()
'''


def fake(packets):
    if packets is not None:
        with open(T + '/fake', 'w') as f:
            f.write(FAKE % (packets,))
        os.chmod(T + '/fake', 0o755)
    conf('RR_TEST_MAIL', T + ('/fake' if packets is not None else '/rudolf-mail'))


# ---------------------------------------------------------------- the checks, each on its own
def c_off():
    i = add(); c, j = ask('GET mail', prog='t.off'); need('rudolfd as it is built says no app', c == 200 and j['offer'] is False and j['accounts'] == [], j)
    need('...and so says offer=1', ask('GET mail?offer=1', prog='t.off')[1] == {'ok': True, 'offer': False})
    n = GOOD.signins
    for q, b in (('POST mail/add', entry()), (f'GET mail/folders?id={i}', None), (f'POST mail/remove?id={i}', None), (f'POST mail/password?id={i}', PW)):
        c, j = ask(q, b, prog='t.off'); need(q, c == 409 and j['why'] == 'unused', j)
    need('no server asked', GOOD.signins == n)


def c_off_helper():
    i = add(); offer(0); n = GOOD.signins
    for a, b in ((['mail-list'], ''), (['mail-add'], entry()), (['mail-ask', i], 'folders')):
        p = subprocess.run([T + '/root/accounts', *a], input=b, capture_output=True, text=True); need(a, p.stdout.strip() == '!unused', p.stdout)
    need('no server asked', GOOD.signins == n)


def c_who():
    i = add()
    for w, n in ((None, 'nobody'), ('guest', 'guest')):
        sess(w); c, j = ask('GET mail'); need(n, c == 200 and j['who'] == n and j['accounts'] == [], j)
        for q, b in (('POST mail/add', entry()), (f'GET mail/folders?id={i}', None), (f'GET mail/list?id={i}&f={INBOX}', None), (f'POST mail/remove?id={i}', None)):
            c, j = ask(q, b); need(f'{n}: {q}', c == 403 and j['why'] == 'nobody', j)


def c_add():
    i = add(); need('one sign-in to each server', GOOD.signins == 2, GOOD.signins); need('nothing left running', until(lambda: not mails()), mails())
    c, j = ask('GET mail'); a = j['accounts'][0]
    need('the list', len(j['accounts']) == 1 and a == {'id': i, 'address': USER, 'name': 'Ann Example', 'user': USER, 'state': 'ok', 'imap': {'host': 'mail.example.com', 'port': 993, 'tls': 'tls', 'cert': ''},
                                                     'smtp': {'host': 'mail.example.com', 'port': 465, 'tls': 'tls', 'cert': ''}}, j)
    need('no password in it', PW not in json.dumps(j))
    need('added again: the same one', add(name='Ann') == i and len(ask('GET mail')[1]['accounts']) == 1)
    need('STARTTLS', add(ports=(143, 587), tls=('starttls', 'starttls')) != i); need('two now', len(ask('GET mail')[1]['accounts']) == 2)
    need('a remark of the server on none of it', not GOOD.took)


def c_badadd():
    L = entry().split('\n')
    bad = [('no lines', ''), ('a line less', '\n'.join(L[:11])), ('a line more', entry() + '\nx'), ('a zero', entry().replace('Ann', 'A\0n'))]
    for n, k, v in (('no address', 0, ''), ('two @', 0, 'a@b@example.com'), ('an address that ends one', 0, 'a>@example.com'), ('a long address', 0, 'a' * 260 + '@example.com'), ('text turned round', 1, 'a\u202eb'), ('no password', 3, ''),
                    ('a control character in the password', 3, 'a\tb'), ('a long password', 3, 'x' * 1100), ('no server', 4, ''), ('a server with a space', 4, 'mail example.com'), ('an option', 4, '-x'), ('port 0', 5, '0'), ('port 65536', 5, '65536'), ('no port', 5, ''),
                    ('port 99x', 5, '99x'), ('no encryption', 6, 'plain'), ('half a certificate', 7, 'ab'), ('an SMTP server with a slash', 8, 'a/b'), ('an SMTP port that is none', 9, '-1'), ('SMTP without encryption', 10, 'none')):
        b = list(L); b[k] = v; bad.append((n, '\n'.join(b)))
    for n, b in bad:
        c, j = ask('POST mail/add', b); need(n, c == 400 and j['why'] == 'badadd', j)
    need('no server asked, none kept', GOOD.signins == 0 and ask('GET mail')[1]['accounts'] == [], GOOD.signins)


def c_read():
    i = add(); n = GOOD.signins; c, j = ask(f'GET mail/folders?id={i}'); need('the folders', c == 200 and {'inbox', 'sent', 'trash'} <= {f['use'] for f in j['folders']} and 'Café' in [f['name'] for f in j['folders']], j)
    p = mails(); need('one program, rmail alone', len(p) == 1, p)
    with open(f'/proc/{p[0]}/status') as f:
        s = f.read()
    need('...without groups, capabilities or a way to new ones', '\nUid:\t963\t963\t963\t963\n' in s and re.search(r'\nGroups:\s*\n', s) and '\nCapEff:\t0000000000000000\n' in s and '\nNoNewPrivs:\t1\n' in s and '\nSeccomp:\t2\n' in s, s)
    need('...with no descriptor but its own', sorted(os.listdir(f'/proc/{p[0]}/fd'), key=int)[:5] == list('01234') and len(os.listdir(f'/proc/{p[0]}/fd')) <= 6, os.listdir(f'/proc/{p[0]}/fd'))
    c, j = ask(f'GET mail/list?id={i}&f={INBOX}&skip=1&count=3'); need('a list, newest first', c == 200 and [m['u'] for m in j['messages']] == [6, 5, 4] and j['exists'] == 7 and j['v'] == 7 and j['messages'][0]['size'] > 50, j)
    need('...with nothing a stranger wrote', 'head' not in json.dumps(j) and not any('BODY' in l for l in GOOD.log), GOOD.log[-3:])
    c, j = ask(f'GET mail/search?id={i}&f={INBOX}&q=' + quote('message 5')); need('a search', c == 200 and j['u'] == [5], j)
    c, j = ask(f'POST mail/flag?id={i}&f={INBOX}&v=7&flag=flagged&on=1', '4,5'); need('marked', c == 200, j)
    c, j = ask(f'POST mail/flag?id={i}&f={INBOX}&v=7&flag=seen&on=0', '1'); need('unread', c == 200, j)
    m = {x[0]: x[1] for x in GOOD.folders[b'INBOX'].mail}; need('...at the server', '\\Flagged' in m[4] & m[5] and '\\Flagged' not in m[6] and '\\Seen' not in m[1] and '\\Seen' in m[2], m)
    c, j = ask(f'POST mail/move?id={i}&f={INBOX}&v=7&to={hx("Trash")}', '2,3'); need('moved', c == 200 and len(GOOD.folders[b'Trash'].mail) == 2, j)
    c, j = ask(f'POST mail/delete?id={i}&f={INBOX}&v=7', '7'); need('deleted', c == 200 and [x[0] for x in GOOD.folders[b'INBOX'].mail] == [1, 4, 5, 6], j)
    c, j = ask(f'POST mail/delete?id={i}&f={INBOX}&v=8', '1'); need('another UIDVALIDITY', c == 409 and j['why'] == 'changed' and j['error'], j)
    c, j = ask(f'GET mail/list?id={i}&f={hx("Nowhere")}'); need('no such folder', c == 404 and j['why'] == 'nofolder', j)
    need('all by the same program, signed in once', mails() == p and GOOD.signins == n + 1, (mails(), GOOD.signins - n))


def c_big():
    i = add()
    for k in range(1800):
        GOOD.folders[f'Lists/{k:04} {"x" * 60}'.encode()] = Folder()
    c, j = ask(f'GET mail/folders?id={i}'); need('1809 folders, more than a pipe holds', c == 200 and len(j['folders']) == 1809 and len(json.dumps(j)) > 300000, (c, str(j)[:200]))
    need('...one that is no longer there is not missed', j['folders'][-1]['name'].startswith('Lists/1799'))


def c_at_once():
    i = add(); n = GOOD.signins; out = []
    def one():
        p = subprocess.run([T + '/root/accounts', 'mail-ask', i], input='folders', capture_output=True, text=True); out.append(p.stdout[:12])
    th = [threading.Thread(target=one) for _ in range(6)]; [t.start() for t in th]; [t.join() for t in th]
    need('six at once, each answered', out == ['{"ok":true,"'] * 6, out); need('...by one program, signed in once', len(mails()) == 1 and GOOD.signins == n + 1, (mails(), GOOD.signins - n))


def c_nosend():
    i = add()
    for q in ('send', 'source', 'outbox', 'message', 'check'):
        for m in ('GET', 'POST'):
            need(f'mail/{q}', ask(f'{m} mail/{q}?id={i}', 'x')[0] == 404)
    for q in (f'send\n{USER}\nbob@example.org', f'source\n{INBOX}\n7\n1', 'check', 'folders2', 'folder', '', '\nfolders', 'x' * 40000):
        p = subprocess.run([T + '/root/accounts', 'mail-ask', i], input=q, capture_output=True, text=True); need(f'the keeper: {q[:20]!r}', p.returncode == 2 and not p.stdout, (p.returncode, p.stdout))
    need('nothing sent', not GOOD.took and not any(l.startswith('smtp MAIL') for l in GOOD.log))


def c_badask():
    i = add(); ask(f'GET mail/folders?id={i}'); was = [x[0] for x in GOOD.folders[b'INBOX'].mail]; GOOD.log.clear()
    for q, b, c0 in ((f'GET mail/folders?id={i[:15]}', None, 400), ('GET mail/folders?id=../../x', None, 400), ('GET mail/folders', None, 400), ('GET mail/folders?id=0123456789abcdef', None, 404),
                     (f'GET mail/list?id={i}', None, 400), (f'GET mail/list?id={i}&f=zz', None, 400), (f'GET mail/list?id={i}&f=4', None, 400), (f'GET mail/list?id={i}&f={INBOX}%0A1', None, 400), (f'GET mail/list?id={i}&f={INBOX}&count=1%0Abare', None, 400),
                     (f'GET mail/list?id={i}&f={INBOX}&count=201', None, 400), (f'GET mail/list?id={i}&f={INBOX}&skip=-1', None, 400), (f'GET mail/search?id={i}&f={INBOX}', None, 400), (f'GET mail/search?id={i}&f={INBOX}&q=a%0Ab', None, 400),
                     (f'GET mail/search?id={i}&f={INBOX}&q=%FF', None, 400), (f'GET mail/search?id={i}&f={INBOX}&q=' + quote('\u202ex'), None, 400),
                     (f'POST mail/delete?id={i}&f={INBOX}&v=7', '1:*', 400), (f'POST mail/delete?id={i}&f={INBOX}&v=7', '*', 400), (f'POST mail/delete?id={i}&f={INBOX}&v=7', '', 400), (f'POST mail/delete?id={i}&f={INBOX}&v=7', '1,,2', 400),
                     (f'POST mail/delete?id={i}&f={INBOX}&v=0', '1', 400), (f'POST mail/delete?id={i}&f={INBOX}', '1', 400), (f'POST mail/delete?id={i}&f={INBOX}&v=7', ','.join(['1'] * 501), 400), (f'POST mail/move?id={i}&f={INBOX}&v=7&to={INBOX}', '1', 400),
                     (f'POST mail/flag?id={i}&f={INBOX}&v=7&flag=deleted&on=1', '1', 400), (f'POST mail/flag?id={i}&f={INBOX}&v=7&flag=seen&on=2', '1', 400), (f'GET mail/delete?id={i}&f={INBOX}&v=7', '1', 405), (f'POST mail/folders?id={i}', None, 405),
                     (f'POST mail/trust?id={i}&server=pop&cert={"a" * 64}', None, 400), (f'POST mail/trust?id={i}&server=imap&cert=ab', None, 400)):
        c, j = ask(q, b); need(q[:110] + f' {b!r}'[:30], c == c0 and not j['ok'], (c, j))
    need('nothing was changed', [x[0] for x in GOOD.folders[b'INBOX'].mail] == was and not any('STORE' in l or 'EXPUNGE' in l for l in GOOD.log), GOOD.log[-4:])


def c_cutquery():
    """an address longer than rudolfd keeps is cut: it must not name another folder"""
    i = add(); q = f'id={i}&v=7&x={"x" * 300}&f='
    if len(q) % 2 == 0:   # (so that the cut falls between two letters)
        q = q.replace('&x=', '&x=x')
    k = (2047 - len(q)) // 2; need('the test reaches it', k <= 1000 and len(q) % 2, (k, len(q))); GOOD.folders[b'x' * k] = Folder(); GOOD.folders[b'x' * k].put(b'A: b\r\n\r\nc')
    c, j = ask(f'POST mail/delete?{q}' + hx('x' * (k + 40)), '1'); need('refused', c == 400 and len(GOOD.folders[b'x' * k].mail) == 1, (c, j))


def c_wrongpw():
    c, j = ask('POST mail/add', entry(pw='nope')); need('said', c == 401 and j['why'] == 'password' and j['server'] == 'imap' and 'name or password' in j['said'] and '\x1b' not in j['said'], j)
    need('tried once, not kept', GOOD.signins == 1 and ask('GET mail')[1]['accounts'] == [], GOOD.signins)


def c_again():
    i = add(); mailserver.PASS = 'pw-new'; n = GOOD.signins
    for k in range(3):
        c, j = ask(f'GET mail/folders?id={i}'); need('said', c == 401 and j['why'] == 'password', j)
    need('tried once', GOOD.signins == n + 1, GOOD.signins - n); need('no program left with it', until(lambda: not mails()))
    need('"again"', ask('GET mail')[1]['accounts'][0]['state'] == 'again')
    sess(ANN); c, j = ask(f'GET mail/folders?id={i}'); need('the next sign-in does not try it either', c == 401 and GOOD.signins == n + 1, GOOD.signins - n)
    c, j = ask(f'POST mail/password?id={i}', 'also wrong'); need('another wrong one', c == 401 and GOOD.signins == n + 2 and ask('GET mail')[1]['accounts'][0]['state'] == 'again', j)
    c, j = ask(f'POST mail/password?id={i}', 'pw-new'); need('the right one', c == 200 and j['id'] == i, j)
    c, j = ask(f'GET mail/folders?id={i}'); need('it works again', c == 200 and ask('GET mail')[1]['accounts'][0]['state'] == 'ok', j)
    need('nothing typed: the one kept, once more', ask(f'POST mail/password?id={i}', '')[0] == 200)


def c_cert():
    c, j = ask('POST mail/add', entry(**SELFP)); a = j.get('cert', ''); need('IMAP is asked about', c == 502 and j['why'] == 'certificate' and j['server'] == 'imap' and j['reason'] == 'self' and len(a) == 64, j)
    need('nothing was sent to it, none kept', SELF.signins == 0 and ask('GET mail')[1]['accounts'] == [])
    c, j = ask('POST mail/add', entry(**SELFP, certs=(a, ''))); need('then SMTP', c == 502 and j['server'] == 'smtp' and j['cert'] == a, j)
    i = add(**SELFP, certs=(a, a)); need('accepted for both', ask(f'GET mail/folders?id={i}')[0] == 200)
    SELF.ctx.load_cert_chain(T + '/self2.crt', T + '/self2.key'); sess(ANN); n = SELF.signins
    c, j = ask(f'GET mail/folders?id={i}'); b = j.get('cert', ''); need('another certificate is asked about anew', c == 502 and j['why'] == 'certificate' and b not in ('', a) and SELF.signins == n, j)
    c, j = ask(f'POST mail/trust?id={i}&server=imap&cert={"0" * 64}'); need('a fingerprint the server does not have', c == 502 and ask('GET mail')[1]['accounts'][0]['imap']['cert'] == a and SELF.signins == n, j)
    c, j = ask(f'POST mail/trust?id={i}&server=smtp&cert={b}'); need('the wrong server first: not kept', c == 502 and j['server'] == 'imap' and ask('GET mail')[1]['accounts'][0]['smtp']['cert'] == a, j)
    c, j = ask(f'POST mail/trust?id={i}&server=imap&cert={b}'); need('IMAP accepted, SMTP asked about', c == 502 and j['server'] == 'smtp' and ask('GET mail')[1]['accounts'][0]['imap']['cert'] == b, j)
    c, j = ask(f'POST mail/trust?id={i}&server=smtp&cert={b}'); need('both', c == 200 and ask(f'GET mail/folders?id={i}')[0] == 200, j)


def c_others():
    i = add(); ask(f'GET mail/folders?id={i}'); line = portal(ANN, '--keyring-lookup', 'mail-' + i).strip(); need('kept sealed', line.startswith(f'm1:{i}:'), line[:40])
    import base64
    raw = base64.b64decode(line[20:]); need('...so that no program of the account can read it', not any(w in line.encode() + raw for w in (PW.encode(), b'example.com')))
    sess(BOB); need('another account has none of it', ask('GET mail')[1]['accounts'] == [] and ask(f'GET mail/folders?id={i}')[0] == 404)
    portal(BOB, '--keyring-store', 'mail-' + i, 'x', text=line + '\n'); c, j = ask('GET mail'); need('copied to another account it does not open', j['accounts'] == [{'id': i, 'state': 'unreadable'}], j)
    c, j = ask(f'GET mail/folders?id={i}'); need('...and is not used', c == 409 and j['why'] == 'unreadable', j); need('...but can be taken away', ask(f'POST mail/remove?id={i}')[0] == 200 and ask('GET mail')[1]['accounts'] == [])
    sess(ANN); k = 60; bad = line[:k] + ('A' if line[k] != 'A' else 'B') + line[k + 1:]; portal(ANN, '--keyring-store', 'mail-' + i, 'x', text=bad + '\n')
    need('changed by a program of the account: not used', ask('GET mail')[1]['accounts'] == [{'id': i, 'state': 'unreadable'}]); need('...by any request', ask(f'GET mail/folders?id={i}')[0] == 409)
    other = 'f' * 16; portal(ANN, '--keyring-clear', 'mail-' + i); portal(ANN, '--keyring-store', 'mail-' + other, 'x', text=f'm1:{other}:' + line[20:] + '\n')
    need('under another number it does not open', ask('GET mail')[1]['accounts'] == [{'id': other, 'state': 'unreadable'}])


def c_signout():
    i = add(); ask(f'GET mail/folders?id={i}'); need('one runs', len(mails()) == 1 and os.path.exists(f'{RUN}/mail/{i}.sock')); st = os.stat(RUN + '/mail'); need("root's folder", st.st_uid == 0 and st.st_mode & 0o777 == 0o700)
    os.unlink(RUN + '/home-session'); need('gone with the session', until(lambda: not mails() and not os.path.exists(f'{RUN}/mail/{i}.sock') and not os.path.exists(f'{RUN}/mail/{i}.live'), 4), mails())


def c_remove():
    i = add(); ask(f'GET mail/folders?id={i}'); c, j = ask(f'POST mail/remove?id={i}'); need('removed', c == 200 and not mails() and ask('GET mail')[1]['accounts'] == [] and not portal(ANN, '--keyring-all', 'mail').strip(), j)
    need('...for good', ask(f'GET mail/folders?id={i}')[0] == 404 and ask(f'POST mail/remove?id={i}')[0] == 404)


def c_died():
    i = add(); ask(f'GET mail/folders?id={i}'); p = mails(); os.kill(p[0], signal.SIGKILL); c, j = ask(f'GET mail/folders?id={i}'); need('started again at once', c == 200 and len(mails()) == 1 and mails() != p, (c, j))
    with open(T + '/health') as f:
        need('said in the health log', 'stopped by itself' in f.read())


def c_hostile():
    i = add(); J = b'J{"ok":true,"folders":[]'
    for n, pk in (('cut off', [J + b'}']), ('cut off in the middle', [J]), ('a message', [b'D{"ok":true}', b'Z']), ('a control character', [J + b'\x1b}', b'Z']), ('a line end', [J + b'\n}', b'Z']), ('a zero', [J + b'\0}', b'Z']),
                  ('something else', [b'J<html>', b'Z']), ('nothing', [b'Z']), ('an odd word', [b'J{"ok":false,"why":"<b>"}', b'Z']), ('without an end', [J, b'Z']), ('too much', [b'J' + b'x' * 32768] * 500)):
        fake(pk); sess(ANN); c, j = ask(f'GET mail/folders?id={i}'); need(n, c >= 500 and not j['ok'] and '<' not in json.dumps(j), (c, str(j)[:200]))


def c_locked():
    i = add(); ask(f'GET mail/folders?id={i}'); lock(True); n = GOOD.signins; was = len(GOOD.folders[b'INBOX'].mail)
    for q, b in (('POST mail/add', entry()), (f'POST mail/trust?id={i}&server=imap&cert={"a" * 64}', None), (f'POST mail/password?id={i}', PW), (f'POST mail/remove?id={i}', None), (f'POST mail/delete?id={i}&f={INBOX}&v=7', '1'),
                 (f'POST mail/move?id={i}&f={INBOX}&v=7&to={hx("Trash")}', '1'), (f'POST mail/flag?id={i}&f={INBOX}&v=7&flag=seen&on=1', '7')):
        c, j = ask(q, b); need(q[:30], c == 423 and j['why'] == 'locked', j)
    need('nothing was done', GOOD.signins == n and len(GOOD.folders[b'INBOX'].mail) == was); need('reading goes on', ask(f'GET mail/folders?id={i}')[0] == 200)


def c_full():
    for k in range(16):
        add(addr=f'ann{k}@example.com', user=USER)
    c, j = ask('POST mail/add', entry(addr='ann16@example.com', user=USER)); need('the 17th', c == 409 and j['why'] == 'full', j); need('sixteen are kept', len(ask('GET mail')[1]['accounts']) == 16)
    need('one of them again is not one more', add(addr='ann3@example.com', user=USER))


CHECKS = [(c_off, 'off as it is built: rudolfd offers nothing, and asks no server'), (c_off_helper, "...nor does root's helper"), (c_who, 'Guest and nobody: none of it'), (c_add, 'a mail account added: tried, kept, listed without its password'),
          (c_badadd, 'what is not a mail account is refused before any server is asked (24 ways)'), (c_read, 'folders, a list, a search; a message marked, moved and deleted, by one program of its own user'), (c_big, 'a long answer comes whole'),
          (c_at_once, 'several requests at once'), (c_nosend, 'nothing is sent and no message is given out, whoever asks'), (c_badask, 'requests that are not right (29 ways) change nothing'), (c_cutquery, 'an address cut short names no other folder'),
          (c_wrongpw, 'a wrong password: said, tried once, not kept'), (c_again, 'a password the server no longer takes is tried once, not again until there is a new one'), (c_cert, "a server's own certificate: asked about, for each server, and another one anew"),
          (c_others, "another account, another number, a changed entry: none opens, and the keyring shows nothing"), (c_signout, 'all of it ends with the session'), (c_remove, 'removed'), (c_died, 'the program killed: started again, and said'),
          (c_hostile, 'a rudolf-mail taken over: none of its answers comes through (11 ways)'), (c_locked, 'no change while the screen is locked'), (c_full, 'sixteen at most')]


def run(f):
    try:
        reset(); f(); return None
    except (Bad, KeyError, IndexError, subprocess.TimeoutExpired) as e:
        return f'{type(e).__name__} {e}'


def watch():
    """every command line and environment there is, taken again and again"""
    while True:
        for p in glob.glob('/proc/[0-9]*'):
            for n in ('cmdline', 'environ'):
                try:
                    with open(f'{p}/{n}', 'rb') as f:
                        SEEN.add(f.read())
                except OSError:
                    pass
        time.sleep(.01)


threading.Thread(target=watch, daemon=True).start()
for f, what in CHECKS:
    e = run(f); ok(what, e is None, e)

# the passwords: in no command line, environment, log, event or file, sealed or not
reset(); add(); hit = [s[:80] for s in SEEN if any(w in s for w in (b'pw-ann', b'pw-new', b'ann@example'))]
places = [T + '/health', T + '/mail.log'] + [os.path.join(d, n) for top in (RUN, '/persist', T + '/accounts') for d, _, ns in os.walk(top) for n in ns]
for p in places:
    try:
        if os.path.isfile(p):
            with open(p, 'rb') as f:
                if any(w in f.read() for w in (b'pw-ann', b'pw-new')):
                    hit.append(p)
    except OSError:
        pass
ok(f'a password or an address is in none of {len(SEEN)} command lines and environments, a password in no log, event or file ({len(places)} looked at)', not hit and len(SEEN) > 50 and len(places) > 3, hit)

if os.environ.get('MK_SAN'):
    hit = glob.glob(T + '/san.[0-9]*')
    ok('the keeper, with AddressSanitizer and UBSan: nothing found', not hit, hit and open(hit[0]).read())

# ---- each protection taken out: its check has to fail
K, D = 'rudolfd-mail-keep.inc', 'rudolfd-mail.inc'
MUT = [('the switch, in rudolfd', c_off, D, [('if (!mail_offers()) { mail_err(r, "unused", NULL); return; }', '')]),
       ("the switch, in root's helper", c_off_helper, K, [('if (!mail_offers()) return oa_no("unused");', '')]),
       ('what may be asked', c_nosend, K, [('"delete", NULL }', '"delete", "source", "send", NULL }')]),
       ('a refused password is remembered', c_again, K, [('if (a.again) {', 'if (0) {')]),
       ('...and its program ended', c_again, K, [('mb_stop(id); a.again = 1; mb_store(acct, &a);', '')]),
       ('the end with the session', c_signout, K, [('oa_still(mark) && !gone', '!gone')]),
       ('a certificate is kept only when it was the right one', c_cert, K, [('keep = ok;', 'keep = 1;')]),
       ('...and the first of two is', c_cert, K, [('if (!ok && part) keep =', 'if (0) keep =')]),
       ('whose entry it is', c_others, K, [('return oa_seal_key(acct, w, k);', 'return oa_seal_key("x", "y", k);'), ('ok = !strcmp(m->id, id); } }', 'memcpy(m->id, id, 17); } }')]),
       ('an answer has to be whole', c_hostile, K, [('if (g < 1) { why = "stopped"; break; }', 'if (g < 1) break;')]),
       ('...and plain', c_hostile, K, [("if ((unsigned char)b[i] < 0x20 || b[i] == 0x7f) why = \"proto\";", ';')]),
       ('the lock on the mail account', c_at_once, K, [('while (f >= 0 && flock(f, LOCK_EX))', 'while (0)')]),
       ('the locked screen', c_locked, D, [('if (post && oauth_locked())', 'if (0)')]),
       ('an address cut short', c_cutquery, D, [('if (strlen(r->query) >= sizeof r->query - 1)', 'if (0)')]),
       ('the number of mail accounts', c_full, K, [('c.n >= MB_MAX)', '0)')]),
       ('the lines checked before a server is asked', c_badadd, K, [('if (bad || !mb_ok(&m))', 'if (bad)')])]
if not os.environ.get('MK_ONLY') and not os.environ.get('MK_SAN'):
    for what, f, src, edits in MUT:
        shutil.rmtree(T + '/mut', ignore_errors=True); shutil.copytree(T + '/iso', T + '/mut')
        with open(f'{T}/mut/sys/{src}') as h:
            s = h.read()
        found = all(s.count(a) == 1 for a, _ in edits)
        for a, b in edits:
            s = s.replace(a, b)
        with open(f'{T}/mut/sys/{src}', 'w') as h:
            h.write(s)
        b = subprocess.run(['sh', T + '/build', T + '/mut'], capture_output=True, text=True)
        e = run(f) if found and not b.returncode else None
        for p in mails():   # (what was left running without the protection must not fail the next one's check)
            os.kill(p, signal.SIGKILL)
        ok(f'M. without {what}: its check fails', e is not None, 'it passed' if found and not b.returncode else f'not taken out: {found} {b.stderr[-300:]}')
    subprocess.run(['sh', T + '/build'], check=True); e = run(c_read); ok('...and with everything back it passes', e is None, e)
sess(None); until(lambda: not mails())
print(f'{N - F}/{N} passed'); sys.exit(1 if F else 0)
