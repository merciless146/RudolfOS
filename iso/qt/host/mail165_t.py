#!/usr/bin/env python3
"""1.6.5 (docs/plan-1.6.5.md Part 12, items 1 and 8): rudolf-mail against stand-in servers. This test is its keeper (descriptor 4) and rudolfd
(descriptor 3). mail165_t.sh makes the certificates and runs it as root:   mail165_t.py DIR [real|mut]
  (nothing)  the stand-in (fixtures/mailserver.py): what it should do, and every way a server or a line misbehaves
  real       a real Dovecot on this computer, set up in DIR for the test alone
  mut        each protection taken out in turn: the check that is its own has to fail"""
import base64, json, os, re, shutil, signal, socket, subprocess, sys, tempfile, time
HERE = os.path.dirname(os.path.abspath(__file__)); SYS = os.path.join(HERE, '..', '..', 'sys'); sys.path.insert(0, os.path.join(HERE, 'fixtures'))
import mailserver
from mailserver import MailServer, msg, USER, PASS
D, WHAT = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else ''
P = int(os.environ.get('MAIL_PORT', '8660')); UID = 963; N = F = 0
HARD = os.environ['HARD'].split()


def ok(name, good, why=''):
    global N, F
    N += 1
    if good:
        print('PASS', name, flush=True)
    else:
        F += 1; print('FAIL', name, '-', str(why)[:900], flush=True)
    return bool(good)


def build(out, src=SYS, flags=('-DMAIL_TEST',)):
    r = subprocess.run(['gcc', '-O2', *HARD, '-Wall', '-Wextra', *flags, '-o', out, os.path.join(src, 'rudolf-mail.c'), '-lssl', '-lcrypto'], capture_output=True, text=True)
    if r.returncode:
        print('FAIL build', r.stderr[:2000]); sys.exit(1)
    os.chmod(out, 0o755); return r.stderr


class Helper:
    """rudolf-mail for one account"""
    def __init__(self, imap=P, itls='tls', smtp=P + 2, stls='tls', user=USER, pw=PASS, host='localhost', icert='', scert='', ca='ca.crt', exe='mail', raw=None):
        self.path = tempfile.mktemp(dir=D); l = socket.socket(socket.AF_UNIX, socket.SOCK_SEQPACKET); l.bind(self.path); l.listen(8)
        self.k, k = socket.socketpair(socket.AF_UNIX, socket.SOCK_SEQPACKET)
        def child():
            a, b = os.dup2(l.fileno(), 40), os.dup2(k.fileno(), 41); os.dup2(a, 3); os.dup2(b, 4)
            for f in range(5, 64):
                try:
                    os.close(f)
                except OSError:
                    pass
            os.setgroups([]); os.setresgid(UID, UID, UID); os.setresuid(UID, UID, UID)
        self.p = subprocess.Popen([os.path.join(D, exe), 'run'], preexec_fn=child, close_fds=False, env={'RUDOLF_MAIL_CA': os.path.join(D, ca)}, stderr=subprocess.PIPE)
        l.close(); k.close(); self.k.settimeout(10)
        self.k.send(('C' + '\n'.join([host, str(imap), itls, icert, host, str(smtp), stls, scert, user, pw])).encode() if raw is None else raw)
        try:
            self.up = self.k.recv(10) == b'R'
        except OSError:
            self.up = False

    def ask(self, *w, data=None, end=True, timeout=40):
        """(its JSON, a message's bytes, whether the answer was whole)"""
        s = socket.socket(socket.AF_UNIX, socket.SOCK_SEQPACKET); s.settimeout(timeout); s.connect(self.path); s.send('\n'.join(map(str, w)).encode() if isinstance(w[0], str) else w[0])
        j = d = b''; whole = False
        try:
            if data is not None:
                for i in range(0, len(data), 30000):
                    s.send(b'D' + data[i:i + 30000])
                if end:
                    s.send(b'Z')
                else:
                    s.close(); return None, b'', False
            while True:
                b = s.recv(70000)
                if not b:
                    break
                if b[:1] == b'J':
                    j += b[1:]
                elif b[:1] == b'D':
                    d += b[1:]
                elif b[:1] == b'Z':
                    whole = True; break
        except OSError as e:
            return {'ok': False, 'why': f'test: {e}'}, d, False
        s.close()
        return (json.loads(j) if j else None), d, whole

    def end(self):
        self.k.close()
        try:
            self.p.wait(5)
        except subprocess.TimeoutExpired:
            self.p.kill(); self.p.wait(); return 'killed'
        return self.p.returncode


def hx(b):
    return (b if isinstance(b, bytes) else b.encode()).hex()


INBOX = hx('INBOX'); BODY = msg('To Bob', 'Hi Bob.\r\n.a line with a dot\r\n..two\r\nbye\r\n', frm=USER)


def served():
    """one stand-in for the whole run; its state made new for each part"""
    s = MailServer(os.path.join(D, 'srv.crt'), os.path.join(D, 'srv.key')); s.start(P, P + 1, P + 2, P + 3)
    bad = MailServer(os.path.join(D, 'self.crt'), os.path.join(D, 'self.key')); bad.start(P + 4, 0, P + 5, 0)
    other = MailServer(os.path.join(D, 'other.crt'), os.path.join(D, 'other.key')); other.start(P + 6, 0, 0, 0)
    old = MailServer(os.path.join(D, 'old.crt'), os.path.join(D, 'old.key')); old.start(P + 7, 0, 0, 0)
    return s, bad, other, old


def fresh(s):
    n = MailServer(os.path.join(D, 'srv.crt'), os.path.join(D, 'srv.key'))
    for a in ('mode', 'took', 'log', 'caps', 'auth', 'smtpcaps', 'signins', 'folders'):
        setattr(s, a, getattr(n, a))


# ---------------------------------------------------------------- the checks that have a protection of their own: each gives (good, what was seen)
def c_self(s, exe):
    h = Helper(imap=P + 4, exe=exe); r, _, _ = h.ask('folders'); h.end()
    return r.get('why') == 'certificate' and r.get('reason') == 'self' and r.get('server') == 'imap' and len(r.get('cert', '')) == 64, r


def c_name(s, exe):
    h = Helper(imap=P + 6, exe=exe); r, _, _ = h.ask('folders'); h.end(); return r.get('why') == 'certificate' and r.get('reason') == 'name', r


def c_otherpin(s, exe):
    h = Helper(imap=P + 4, icert='ab' * 32, exe=exe); r, _, _ = h.ask('folders'); h.end(); return r.get('why') == 'certificate', r


def c_inject(s, exe):
    s.mode = 'inject'; h = Helper(imap=P + 1, itls='starttls', exe=exe); r, _, _ = h.ask('folders'); h.end()
    return r.get('ok') is False and r.get('why') == 'proto' and not s.signins, (r, s.log)


def c_inject_smtp(s, exe):
    s.mode = 'inject'; h = Helper(smtp=P + 3, stls='starttls', exe=exe); r, _, _ = h.ask('send', USER, 'bob@example.org', data=BODY); h.end()
    return r.get('state') == 'notsent' and r.get('why') == 'proto' and not s.took and not s.signins, (r, s.log)


def c_nostarttls(s, exe):
    s.mode = 'nostarttls'; h = Helper(imap=P + 1, itls='starttls', smtp=P + 3, stls='starttls', exe=exe); r, _, _ = h.ask('folders'); q, _, _ = h.ask('send', USER, 'bob@example.org', data=BODY); h.end()
    return r.get('why') == 'notls' and q.get('why') == 'notls' and not s.signins, (r, q)


def c_preauth(s, exe):
    s.mode = 'preauth'; h = Helper(imap=P + 1, itls='starttls', exe=exe); r, _, _ = h.ask('folders'); h.end(); return r.get('ok') is False and not any('LIST' in x for x in s.log), (r, s.log)


def c_again(s, exe):
    h = Helper(pw='wrong', exe=exe); r = [h.ask('folders')[0] for _ in range(3)]; n = s.signins; h.k.send(b'P' + PASS.encode()); q, _, _ = h.ask('folders'); h.end()
    return all(x.get('why') == 'password' for x in r) and n == 1 and q.get('ok'), (r, n, q)


def c_crname(s, exe):
    s.mode = 'crname'; h = Helper(exe=exe); r, _, _ = h.ask('folders'); q, _, _ = h.ask('list', hx('A\r\nB NOOP'), 0, 5); h.end()
    return r.get('ok') and hx('A\r\nB NOOP') not in [f['id'] for f in r['folders']] and q.get('why') == 'request', (r, q)


def c_bidi(s, exe):
    s.mode = 'bidi'; h = Helper(exe=exe); r, _, _ = h.ask('folders'); h.end(); n = [f['name'] for f in r.get('folders', [])]; return '\ufffdgnp.exe' in n and 'bad \ufffd byte' in n, n


def c_said(s, exe):
    h = Helper(pw='not it', exe=exe); r, _, _ = h.ask('folders'); h.end(); return r.get('said', '').endswith('\ufffd[31mwrong\ufffd name or password'), r


def c_echo64(s, exe):
    out = []
    for m in ('echo64', 'echo64p'):
        s.mode = m; h = Helper(pw='my secret', exe=exe); r, _, _ = h.ask('folders'); h.end(); out.append(r)
    return all(r.get('why') == 'password' and 'said' not in r for r in out), out


def c_echo(s, exe):
    s.mode = 'echo'; h = Helper(pw='my secret', exe=exe); r, _, _ = h.ask('folders'); h.end(); return r.get('why') == 'password' and 'secret' not in json.dumps(r), r


def c_uidplus(s, exe):
    """without UIDPLUS what another program marked as deleted stays"""
    s.caps = s.caps.replace(' UIDPLUS', '').replace(' MOVE', ''); s.folders[b'INBOX'].mail[0][1].add('\\Deleted'); h = Helper(exe=exe); r, _, _ = h.ask('delete', INBOX, 7, 5); h.end()
    return r == {'ok': True, 'marked': True} and len(s.folders[b'INBOX'].mail) == 7 and '\\Deleted' in s.folders[b'INBOX'].mail[4][1], (r, s.log)


def c_copyno(s, exe):
    """a copy that was refused: nothing is deleted"""
    s.caps = s.caps.replace(' MOVE', ''); s.mode = 'copy-no'; h = Helper(exe=exe); r, _, _ = h.ask('move', INBOX, 7, 5, hx('Trash')); h.end()
    return r.get('why') == 'nofolder' and len(s.folders[b'INBOX'].mail) == 7 and '\\Deleted' not in s.folders[b'INBOX'].mail[4][1], (r, s.log)


def c_changed(s, exe):
    h = Helper(exe=exe); s.folders[b'INBOX'].v = 8; r = [h.ask(*w)[0] for w in (('source', INBOX, 7, 1), ('flag', INBOX, 7, 1, '+flagged'), ('delete', INBOX, 7, 1))]; h.end()
    return all(x and x.get('why') == 'changed' for x in r) and len(s.folders[b'INBOX'].mail) == 7, r


def c_range(s, exe):
    h = Helper(exe=exe); r = [h.ask('delete', INBOX, 7, u)[0] for u in ('1:*', '1:7', '*', '1,', ',1', '0', '1 2', '99999999999', '')]; h.end()
    return all(x.get('why') == 'request' for x in r) and len(s.folders[b'INBOX'].mail) == 7, r


def c_wrongoff(s, exe):
    s.folders[b'INBOX'].put(msg('big', 'y' * 600000)); s.mode = 'wrongoff'; h = Helper(exe=exe); r, d, whole = h.ask('source', INBOX, 7, 8); h.end(); return not whole, (r, len(d), whole)


def c_cutpiece(s, exe):
    s.folders[b'INBOX'].put(msg('big', 'y' * 600000)); s.mode = 'cut-piece'; h = Helper(exe=exe); r, d, whole = h.ask('source', INBOX, 7, 8); h.end(); return r and r['ok'] and not whole, (r, len(d), whole)


def c_bigpiece(s, exe):
    s.mode = 'bigpiece'; h = Helper(exe=exe); r, d, whole = h.ask('source', INBOX, 7, 1); h.end(); return r.get('ok') is False and not d, (r, len(d))


def c_unknown(s, exe):
    s.mode = 'cut-after'; h = Helper(exe=exe); r, _, _ = h.ask('send', USER, 'bob@example.org', data=BODY); h.end(); return r.get('state') == 'unknown' and r['ok'] is False and len(s.took) == 1, (r, len(s.took))


def c_smuggle(s, exe):
    """a lone LF or CR before a dot never ends the message: one message, all of it"""
    m = BODY + b'a\n.\nMAIL FROM:<x@example.org>\r\nb\n.\r\nc\r.\r\nend'; h = Helper(exe=exe); r, _, _ = h.ask('send', USER, 'bob@example.org', data=m); h.end()
    t = s.took[0][2] if s.took else b''; return r.get('state') == 'sent' and len(s.took) == 1 and t.endswith(b'a\r\n.\r\nMAIL FROM:<x@example.org>\r\nb\r\n.\r\nc\r\n.\r\nend\r\n') and not re.search(rb'(?<!\r)\n|\r(?!\n)', t), (r, t[-120:])


def c_dots(s, exe):
    h = Helper(exe=exe); r, _, _ = h.ask('send', USER, 'bob@example.org', data=BODY); h.end(); return r == {'ok': True, 'state': 'sent'} and s.took == [(USER, ['bob@example.org'], BODY)], (r, s.took)


def c_addr(s, exe):
    h = Helper(exe=exe); bad = ('bob@example.org>\r\nRCPT TO:<eve@example.org', 'bob', 'a b@example.org', 'bob@example.org> NOTIFY=NEVER', '@example.org', 'bob@', 'a@b@c', 'bob@exa\u202emple.org', 'bob@example.org,eve@example.org')
    r = [h.ask(('send\n' + USER + '\n').encode() + a.encode().replace(b'\n', b'') , data=BODY)[0] for a in bad] + [h.ask('send', 'x>\rY', 'bob@example.org', data=BODY)[0]]; h.end()
    return all(x.get('state') == 'refused' and x.get('why') == 'address' for x in r) and not s.took and not any('RCPT' in x for x in s.log), (r, s.log)


def c_onebad(s, exe):
    h = Helper(exe=exe); r, _, _ = h.ask('send', USER, 'bob@example.org', 'nobody@example.org', 'eve@example.org', data=BODY); h.end(); return r.get('state') == 'refused' and r.get('why') == 'address' and 'no such person' in r.get('said', '') and not s.took, (r, s.took)


def c_halfasked(s, exe):
    """who asks is cut off in the middle of the message: nothing is sent"""
    h = Helper(exe=exe); h.ask('send', USER, 'bob@example.org', data=BODY, end=False); h.ask('folders'); h.end(); return not s.took, s.took


def c_peer(s, exe):
    """only root is answered, were the socket open to others"""
    h = Helper(exe=exe); os.chmod(h.path, 0o777)
    r = subprocess.run(['setpriv', '--reuid', '65534', '--regid', '65534', '--clear-groups', sys.executable, '-c', f'import socket; s=socket.socket(socket.AF_UNIX,socket.SOCK_SEQPACKET); s.settimeout(8); s.connect({h.path!r}); s.send(b"folders"); print(len(s.recv(9000)))'], capture_output=True, text=True); h.end()
    return r.stdout.strip() == '0' or 'Reset' in r.stderr or 'Broken' in r.stderr, (r.stdout, r.stderr[-200:])


def c_oldca(s, exe):
    h = Helper(imap=P + 7, exe=exe); r, _, _ = h.ask('folders'); h.end(); return r.get('why') == 'certificate' and r.get('reason') == 'expired', r


OWN = [   # (name, check, what is taken out, what is put there)
    ('a certificate the server made itself is refused, and told: its fingerprint and why', c_self, 'if (r == X509_V_OK) return 0;', 'return 0;'),
    ("another server's certificate is refused", c_name, 'if (r == X509_V_OK) return 0;', 'if (r == X509_V_OK || r == X509_V_ERR_HOSTNAME_MISMATCH) return 0;'),
    ('an expired certificate is refused', c_oldca, 'if (r == X509_V_OK) return 0;', 'if (r == X509_V_OK || r == X509_V_ERR_CERT_HAS_EXPIRED) return 0;'),
    ('a certificate that is not the one accepted is refused', c_otherpin, '!strcmp(s->cert, CERT_)', '1'),
    ('IMAP: words sent ahead of the encryption are not taken for the server\'s, and no password follows them', c_inject, 'if (c->n > c->r) return fail("proto");', ''),
    ('SMTP: the same', c_inject_smtp, 'if (c->n > c->r) return fail("proto");', ''),
    ('a server that will not encrypt is told no password (IMAP and SMTP)', c_nostarttls, 'if (im_ask(NULL, NULL, "STARTTLS")) { if (c->fd >= 0) fail("notls"); goto no; }\n\t\tif (cn_tls(c, &IMAP)) goto no;', 'if (!im_ask(NULL, NULL, "STARTTLS") && cn_tls(c, &IMAP)) goto no;'),
    ('a server that says "signed in already" before the encryption is not believed', c_preauth, 'strncasecmp(r.b, "* OK ", 5)) { fail("proto"); goto no; }', 'strncasecmp(r.b, "* ", 2)) { fail("proto"); goto no; } if (!strncasecmp(r.b, "* PRE", 5)) return 0;'),
    ('a wrong password is tried once, and not again until there is a new one', c_again, 'refused_[0] = 1;', ''),
    ('a folder whose name holds a new line is left out, and cannot be asked for', c_crname, "if (a < 0 || b < 0 || c < 0x20 || c == 0x7f) return fail(\"request\");", 'if (a < 0 || b < 0) return fail("request");'),
    ('names that turn the text round, or are no text, are shown made harmless', c_bidi, 'if (!l || hides(v)) {', 'if (!l) {'),
    ("what the server says is shown without its control characters", c_said, 'if (!l || hides(v)) {', 'if (!l) {'),
    ('a server that says the password back: that is not shown', c_echo, 'if (l && n >= l && memmem(s, n, PASS, l)) return;', '(void)l;'),
    ('...nor its BASE64, as the sign-in sent it', c_echo64, 'if (in) return;', '(void)in;'),
    ('deleting without UIDPLUS: nothing another program marked is taken away', c_uidplus, 'if (!k && (caps & C_UIDPLUS)) {', 'if (!k && !(caps & C_UIDPLUS)) { k = im_ask(NULL, NULL, "EXPUNGE"); } if (!k && (caps & C_UIDPLUS)) {'),
    ('moving by copying: a copy refused deletes nothing', c_copyno, 'if (k > 0) { no(said_code("TRYCREATE") ? "nofolder" : "refused"); return; } }', 'if (k > 0) { WHY = "nofolder"; k = 0; } }'),
    ("a folder made anew: the old numbers mean nothing any more", c_changed, 'return want && want != x->v ? fail("changed") : 0;', '(void)want; return 0;'),
    ('messages are named one by one: no range, no "*"', c_range, 'if (!v_ok(vs, &v) || !uids_ok(us) || (to &&', 'if (!v_ok(vs, &v) || (to &&'),
    ('a piece of another place in the message is not taken', c_wrongoff, 'm.off != p->off || ', ''),
    ('a message cut off on its way is not called whole', c_cutpiece, 'if (first) no(NULL); else gone = 1; return; }', 'if (first) no(NULL); return; }'),
    ('a piece larger than asked for is not taken', c_bigpiece, ' || m.body.n > p->max', ''),
    ('sending: cut off after the last byte, before the answer: "unknown", never "not sent"', c_unknown, 'st = "unknown"; if', 'if'),
    ('a lone CR or LF before a dot does not end the message', c_smuggle, "if (c == '\\r' || c == '\\n') { if (c == '\\r' && i + 1 < n && m[i + 1] == '\\n') i++;", "if (c == '\\r' && i + 1 < n && m[i + 1] == '\\n') { i++;"),
    ('sent: the message arrives once, byte for byte, its dots kept', c_dots, 'if (start && c == \'.\') add_n(o, ".", 1);', ''),
    ('an address that is none, or more than one, is refused before the server is asked', c_addr, 'if (!addr_ok(to[i], &ahi)) {', 'if (!strchr(to[i], 64)) {'),
    ('one address of three refused: nothing is sent to any, and it is said which', c_onebad, 'if ((k = sm_say(c, l.b)) / 100 != 2) NO("address"); }', 'k = sm_say(c, l.b); }'),
    ('who asks is cut off in the middle of a message: nothing is sent', c_halfasked, 'if (!whole) {', 'if (0) {'),
    ('only root is answered', c_peer, ' && u.uid == 0) serve();', ') serve();'),
]


def main():
    s, bad, other, old = served(); w = build(os.path.join(D, 'mail')); ok('0. it builds without a warning', not w, w)
    rel = os.path.join(D, 'real'); build(rel, flags=('-s',)); r = subprocess.run([sys.executable, os.path.join(HERE, '..', '..', 'systools', 'hardcheck.py'), rel], capture_output=True, text=True)
    ok(f'0. built hardened, as a release builds it ({os.path.getsize(rel) // 1024} KB, within 128)', 'hardened (' in r.stdout and os.path.getsize(rel) < 131072, r.stdout + r.stderr)
    ok("0. a release's build takes no other authority from its environment", b'RUDOLF_MAIL_CA' not in open(rel, 'rb').read())

    # ---- the confinement
    r = subprocess.run(['setpriv', '--reuid', str(UID), '--regid', str(UID), '--clear-groups', rel, 'confine-test'], capture_output=True, text=True); t = dict(x.split(': ', 1) for x in r.stdout.splitlines() if ': ' in x)
    yes = ('open /etc/hosts',); net = ('connect to port 993', 'connect to port 587')
    ok('1. confined: no file but the name service\'s, no program, no process, no port but the account\'s two', len(t) == 18 and all((v == 'ALLOWED') == (k in yes) for k, v in t.items() if k not in net) and all(t[k] in ('Connection refused', 'ALLOWED') for k in net) and t['connect to port 443'] == 'Permission denied', r.stdout + r.stderr)
    r = subprocess.run([rel, 'confine-test'], capture_output=True, text=True); ok('1. it refuses to run as root', r.returncode == 1 and 'as root' in r.stderr, r.stderr)
    h = Helper(); pid = h.p.pid; h.ask('folders')
    pr = open(f'/proc/{pid}/status').read(); env = open(f'/proc/{pid}/environ').read() + open(f'/proc/{pid}/cmdline').read()
    ok('1. running: no capability, no new privileges, a filter, no group', all(x in pr for x in ('CapEff:\t0000000000000000', 'CapPrm:\t0000000000000000', 'NoNewPrivs:\t1', 'Seccomp:\t2', 'Groups:\t \n')) and f'Uid:\t{UID}\t{UID}' in pr, pr)
    r = subprocess.run(['setpriv', '--reuid', str(UID), '--regid', str(UID), '--clear-groups', 'sh', '-c', f'cat /proc/{pid}/environ /proc/{pid}/maps'], capture_output=True, text=True)
    ok('1. the password is in no argument and no environment, and its own user cannot look into it', PASS not in env and r.returncode and not r.stdout, r.stdout[:200])
    ok('1. its keeper gone: it ends', h.end() == 0 and not h.p.stderr.read())
    for n, raw in (('nothing', b'C'), ('a port 0', b'Ch\n0\ntls\n\nh\n1\ntls\n\nu\np'), ('no TLS', b'Ch\n1\nplain\n\nh\n1\ntls\n\nu\np'), ('a host that is none', b'Ch/x\n1\ntls\n\nh\n1\ntls\n\nu\np'), ('a zero', b'Ch\n1\ntls\n\nh\n1\ntls\n\nu\np\0q')):
        h = Helper(raw=raw); ok(f'1. a keeper that says {n}: it does not start', not h.up and h.p.wait(5) == 1); h.k.close()

    # ---- what it is for
    fresh(s); h = Helper(); r, _, whole = h.ask('check'); ok('2. both servers signed in to (TLS from the start)', r == {'ok': True} and whole, r)
    r, _, _ = h.ask('folders'); f = {x['name']: x for x in r.get('folders', [])}
    ok('2. the folders, what each is for, names in any letters', {k: v['use'] for k, v in f.items()} == {'INBOX': 'inbox', 'Sent': 'sent', 'Drafts': 'drafts', 'Trash': 'trash', 'Junk': 'junk', 'Café': '', 'Say "hi" \\ there': '', 'Grüße': '', 'Top': ''} and not f['Top']['open'] and f['Café']['open'] and f['Café']['sep'] == '/', r)
    r, _, _ = h.ask('list', INBOX, 0, 3); m = r.get('messages', [])
    ok('3. a list, newest first', [x['u'] for x in m] == [7, 6, 5] and r['exists'] == 7 and r['v'] == 7 and b'Subject: Message 7' in base64.b64decode(m[0]['head']) and m[0]['at'] == 1798794000 and m[0]['size'] == len(s.folders[b'INBOX'].mail[6][2]) and not m[0]['seen'], r)
    r, _, _ = h.ask('list', INBOX, 5, 200); ok('3. the older ones', [(x['u'], x['seen']) for x in r['messages']] == [(2, True), (1, True)], r)
    r, _, _ = h.ask('list', INBOX, 7, 10); q, _, _ = h.ask('list', hx('Sent'), 0, 10); ok('3. past the end, and an empty folder: nothing', r['messages'] == [] and q['messages'] == [] and q['ok'], (r, q))
    big = msg('big', ''.join(f'line {i} é\r\n' for i in range(60000))); s.folders[b'INBOX'].put(big)
    r, d, whole = h.ask('source', INBOX, 7, 8); ok(f'3. a message of {len(big) // 1024} KB, byte for byte', r == {'ok': True} and d == big and whole, (r, len(d), whole))
    ok('3. reading marks nothing as read', '\\Seen' not in s.folders[b'INBOX'].mail[7][1] and not any('BODY[' in x for x in s.log))
    for f_ in (b'Caf&AOk-', b'Say "hi" \\ there', 'Grüße'.encode()):
        s.folders[f_].put(msg('in it')); r, _, _ = h.ask('list', hx(f_), 0, 5); ok(f'3. the folder {f_.decode()}', r.get('ok') and len(r['messages']) == 1, r)
    r, _, _ = h.ask('flag', INBOX, 7, '5,6', '+flagged'); q, _, _ = h.ask('flag', INBOX, 7, '5', '-flagged'); x = [m[1] for m in s.folders[b'INBOX'].mail]; ok('4. marked, and the mark taken off', r == q == {'ok': True} and '\\Flagged' in x[5] and '\\Flagged' not in x[4], x)
    r, _, _ = h.ask('move', INBOX, 7, '6', hx('Trash')); ok('4. moved', r == {'ok': True} and len(s.folders[b'Trash'].mail) == 1 and 6 not in [m[0] for m in s.folders[b'INBOX'].mail], r)
    s.caps = s.caps.replace(' MOVE', ''); h.end(); h = Helper(); r, _, _ = h.ask('move', INBOX, 7, '5', hx('Trash')); ok('4. moved on a server without MOVE: copied, then that one taken away', r == {'ok': True} and len(s.folders[b'Trash'].mail) == 2 and 5 not in [m[0] for m in s.folders[b'INBOX'].mail], (r, s.log))
    r, _, _ = h.ask('delete', hx('Trash'), 7, '1'); ok('4. deleted for good', r == {'ok': True} and [m[0] for m in s.folders[b'Trash'].mail] == [2], r)
    r, _, _ = h.ask('search', INBOX, 'message 3'); q, _, _ = h.ask('search', INBOX, 'é'); z, _, _ = h.ask('search', INBOX, 'no such words " \\ )'); ok('4. searched on the server, in any letters', r['u'] == [3] and q['u'] == [8] and z['ok'] and z['u'] == [], (r, q, z))
    r, _, _ = h.ask('source', INBOX, 7, 99); q, _, _ = h.ask('list', hx('Nowhere'), 0, 5); ok('4. a message that is gone, a folder there is not', r['why'] == 'gone' and q['why'] == 'nofolder', (r, q))
    bad_ = [('list', INBOX, 0, 0), ('list', INBOX, 0, 201), ('list', INBOX, '-1', 5), ('list', INBOX, 0), ('list', 'zz', 0, 5), ('list', '', 0, 5), ('list', 'a', 0, 5), ('flag', INBOX, 7, 1, 'seen'), ('flag', INBOX, 7, 1, '+\\Deleted'), ('flag', INBOX, 0, 1, '+seen'), ('move', INBOX, 7, 1, INBOX), ('move', INBOX, 7, 1, hx('a\nb')), ('search', INBOX, ''), ('search', INBOX, 'x' * 401), ('search', INBOX, 'a\u202eb'), ('send', USER), ('nothing',), (' ',)]
    r = [h.ask(*w)[0] for w in bad_] + [h.ask(b'folders\0x')[0]]; ok(f'4. {len(r)} requests that are none: refused, and it goes on', all(x and x.get('why') == 'request' for x in r) and h.ask('folders')[0]['ok'], r)
    n = s.signins; [h.ask('folders') for _ in range(5)]; ok('4. one connection for many requests', s.signins == n, s.signins - n); h.end()

    # ---- other ways in
    for n, a, caps in (('STARTTLS for both', dict(imap=P + 1, itls='starttls', smtp=P + 3, stls='starttls'), None), ('a server that asks for the password by itself', {}, ' SASL-IR'), ('LOGIN, where there is no AUTH=PLAIN', {}, ' AUTH=PLAIN SASL-IR')):
        fresh(s)
        if caps:
            s.caps = s.caps.replace(caps, ''); s.auth = 'LOGIN' if 'AUTH' in caps else s.auth
        h = Helper(**a); r, _, _ = h.ask('check'); ok(f'5. {n}', r == {'ok': True} and s.signins == 2, (r, s.log)); h.end()
    fresh(s); mailserver.PASS = 'pä"ss\\ wörd'; s.caps = s.caps.replace(' AUTH=PLAIN SASL-IR', ''); s.auth = 'LOGIN'; h = Helper(pw=mailserver.PASS); r, _, _ = h.ask('check'); mailserver.PASS = PASS; ok('5. a password with any characters, by LOGIN', r == {'ok': True}, r); h.end()
    fresh(s); c = None; h = Helper(imap=P + 4); c = h.ask('folders')[0]['cert']; h.end(); h = Helper(imap=P + 4, icert=c); r, _, _ = h.ask('folders'); ok('5. the very certificate a person accepted for a server is taken, for that server', r.get('ok'), r)
    h.end(); h = Helper(imap=P + 4, icert=c, smtp=P + 5); r, _, _ = h.ask('check'); ok('5. ...and not for the other one', r.get('why') == 'certificate' and r.get('server') == 'smtp' and r['cert'] == c, r); h.end()
    h = Helper(imap=P + 9); r, _, _ = h.ask('folders'); ok('5. nobody there: said so', r.get('why') == 'noanswer', r); h.end()
    h = Helper(host='nowhere.invalid'); r, _, _ = h.ask('folders', timeout=60); ok('5. no such server: said so', r.get('why') == 'name', r); h.end()
    h = Helper(imap=P + 3); r, _, _ = h.ask('folders'); ok('5. a port that speaks no TLS: said so', r.get('why') == 'notls', r); h.end()

    # ---- a server that misbehaves (the protections' own checks, then the rest)
    for i, (n, f, _, _) in enumerate(OWN):
        fresh(s); g, seen = f(s, 'mail'); ok(f'6.{i + 1} {n}', g, seen)
    for mode, what in (('hugeline', 'a line of 3 MB'), ('hugelit', 'a text said to be 4 GB'), ('deep', 'lists in lists, 5000 deep'), ('badtag', "another command's answer"), ('bye', 'no room'), ('imap-busy', 'not now'), ('flood', 'words without end')):
        fresh(s); s.mode = mode; h = Helper(); t0 = time.time(); r, _, _ = h.ask('folders', timeout=60); rss = int(re.search(r'VmHWM:\s+(\d+)', open(f'/proc/{h.p.pid}/status').read()).group(1)) // 1024; s.mode = ''; q, _, _ = h.ask('folders')
        ok(f'7. {what}: "{r.get("why")}", {time.time() - t0:.1f} s, at most {rss} MB, and the next request is answered', r.get('ok') is False and r.get('why') in (('busy',) if mode in ('bye', 'imap-busy') else ('proto',)) and rss < 80 and q and q.get('ok'), (r, q)); h.end()
    fresh(s); s.mode = 'chatty'; h = Helper(); r, d, whole = h.ask('source', INBOX, 7, 2); q, _, _ = h.ask('list', INBOX, 0, 3); ok('7. words about other messages in between: the right one', d == s.folders[b'INBOX'].mail[1][2] and whole and [x['u'] for x in q['messages']] == [7, 6, 5], (r, d[:80], q)); h.end()
    fresh(s); s.mode = 'bigsize'; h = Helper(); r, d, _ = h.ask('source', INBOX, 7, 2); ok('7. a message over 50 MB is not fetched', r.get('why') == 'toobig' and not d, r); h.end()

    # ---- sent once (item 6a): the server counts. (Cut off in the middle: 12 MB, more than this computer's own buffers hold. A short message is all handed over
    # before the cut is noticed, and is "unknown", rightly)
    for mode, state, n, what in (('cut-before', 'notsent', 0, 'cut off before the message'), ('cut-middle', 'notsent', 0, 'cut off in the middle of it'), ('end-no', 'refused', 0, 'refused at the end'), ('end-later', 'later', 0, '"not now" at the end'), ('end-odd', 'unknown', 1, 'an answer that is none at the end'), ('late', 'sent', 1, 'an answer 3 s late'), ('cut-answered', 'sent', 1, 'cut off after the answer')):
        fresh(s); s.mode = mode; h = Helper(); r, _, _ = h.ask('send', USER, 'bob@example.org', data=msg('x', 'z' * 70 + '\r\n') + b'line of text\r\n' * (900000 if mode == 'cut-middle' else 40000)); ok(f'8. {what}: "{state}", and the server has {n}', r.get('state') == state and len(s.took) == n and r['ok'] is (state == 'sent'), (r, len(s.took))); h.end()
    fresh(s); h = Helper(); r, _, _ = h.ask('send', USER, 'grey@example.org', data=BODY); ok('8. an address to be tried later: "later"', r['state'] == 'later' and not s.took, r)
    r, _, _ = h.ask('send', USER, 'bob@example.org', data=BODY + b'x' * 999 + b'\r\n'); q, _, _ = h.ask('send', USER, 'bob@example.org', data=b'a\0b'); z, _, _ = h.ask('send', USER, 'bob@example.org', data=b''); ok('8. no message: a line too long, a zero, nothing at all', all(x['state'] == 'refused' and x['why'] == 'message' for x in (r, q, z)) and not s.took, (r, q, z))
    s.smtpcaps = ['SIZE 500']; r, _, _ = h.ask('send', USER, 'bob@example.org', data=BODY + b'x\r\n' * 200); q, _, _ = h.ask('send', USER, 'bob@example.org', data=b'Subject: a\r\n\r\n\xc3\xa9'); z, _, _ = h.ask('send', USER, 'jürgen@example.org', data=b'Subject: a\r\n\r\nb'); ok('8. more than the server takes, letters it does not take: said before it is sent', (r['why'], q['why'], z['why']) == ('toobig', 'message', 'address') and not s.took and not any('DATA' in x for x in s.log), (r, q, z))
    s.smtpcaps = ['8BITMIME', 'SMTPUTF8']; r, _, _ = h.ask('send', USER, 'jürgen@example.org', 'bob@example.org', data=b'Subject: a\r\n\r\n\xc3\xa9'); ok('8. ...and sent where it does', r['state'] == 'sent' and s.took[0][1] == ['jürgen@example.org', 'bob@example.org'] and s.took[0][2] == b'Subject: a\r\n\r\n\xc3\xa9\r\n', (r, s.took)); h.end()
    fresh(s); s.mode = 'late'; h = Helper(); c = socket.socket(socket.AF_UNIX, socket.SOCK_SEQPACKET); c.connect(h.path); c.send(f'send\n{USER}\nbob@example.org'.encode()); c.send(b'D' + BODY); c.send(b'Z'); time.sleep(1); c.close(); r, _, _ = h.ask('folders'); ok('8. who asks goes away once it was asked: sent, once', len(s.took) == 1 and r['ok'], s.took); h.end()


def real():
    """a Dovecot of this computer: what it says is a real server's"""
    dv = os.path.join(D, 'dv'); md = os.path.join(dv, 'mail'); os.makedirs(md); subprocess.run(['useradd', '-r', '-M', 'mailtest165'], capture_output=True); import pwd
    u = pwd.getpwnam('mailtest165'); os.chown(md, u.pw_uid, u.pw_gid); os.chmod(D, 0o755); v = subprocess.run(['dovecot', '--version'], capture_output=True, text=True).stdout.split()[0]
    open(os.path.join(dv, 'users'), 'w').write(f'{USER}:{{PLAIN}}{PASS}:{u.pw_uid}:{u.pw_gid}::{md}\n')
    open(os.path.join(dv, 'd.conf'), 'w').write(f'''protocols = imap
base_dir = {dv}/run
log_path = {dv}/log
ssl = required
ssl_cert = <{D}/srv.crt
ssl_key = <{D}/srv.key
mail_location = maildir:{md}
first_valid_uid = 1
passdb {{
  driver = passwd-file
  args = {dv}/users
}}
userdb {{
  driver = passwd-file
  args = {dv}/users
}}
service imap-login {{
  inet_listener imap {{
    address = 127.0.0.1
    port = {P + 1}
  }}
  inet_listener imaps {{
    address = 127.0.0.1
    port = {P}
    ssl = yes
  }}
}}
namespace inbox {{
  inbox = yes
  separator = /
  mailbox Sent {{
    auto = create
    special_use = \\Sent
  }}
  mailbox Trash {{
    auto = create
    special_use = \\Trash
  }}
  mailbox "Grüße & Co" {{
    auto = create
  }}
}}
''')
    build(os.path.join(D, 'mail')); p = subprocess.Popen(['dovecot', '-F', '-c', os.path.join(dv, 'd.conf')])
    try:
        for _ in range(50):
            try:
                socket.create_connection(('127.0.0.1', P), 1).close(); break
            except OSError:
                time.sleep(0.2)
        import imaplib, ssl
        x = imaplib.IMAP4_SSL('localhost', P, ssl_context=ssl.create_default_context(cafile=os.path.join(D, 'ca.crt'))); x.login(USER, PASS)
        ms = [msg(f'Real {i}', 'body\r\n' * (1 if i < 30 else 90000)) for i in range(1, 31)]
        for m in ms:
            x.append('INBOX', None, None, m)
        x.logout()
        for tls, port in (('tls', P), ('starttls', P + 1)):
            h = Helper(imap=port, itls=tls); r, _, _ = h.ask('folders'); f = {k['name']: k for k in r.get('folders', [])}
            ok(f'R. Dovecot {v}, {tls}: its folders', r.get('ok') and f.get('Sent', {}).get('use') == 'sent' and f['Trash']['use'] == 'trash' and 'Grüße & Co' in f, (r, open(os.path.join(dv, 'log')).read()[-500:])); h.end()
        h = Helper(); r, _, _ = h.ask('list', INBOX, 0, 20); m = r.get('messages', []); ok('R. a list', r.get('exists') == 30 and len(m) == 20 and b'Real 30' in base64.b64decode(m[0]['head']) and abs(m[0]['at'] - time.time()) < 120 and not m[0]['seen'], r)
        V, t = r['v'], f['Trash']['id']; r, d, whole = h.ask('source', INBOX, V, m[0]['u']); ok(f'R. a message of {len(ms[29]) // 1024} KB, byte for byte', d == ms[29] and whole, (r, len(d)))
        a = [h.ask('flag', INBOX, V, m[1]['u'], '+flagged')[0], h.ask('move', INBOX, V, f'{m[2]["u"]},{m[3]["u"]}', t)[0], h.ask('delete', INBOX, V, m[4]['u'])[0], h.ask('move', INBOX, V, m[5]['u'], f['Grüße & Co']['id'])[0]]; r, _, _ = h.ask('list', INBOX, 0, 20); q, _, _ = h.ask('list', t, 0, 20); g, _, _ = h.ask('list', f['Grüße & Co']['id'], 0, 20)
        ok('R. marked, moved, deleted', all(z == {'ok': True} for z in a) and r['exists'] == 26 and q['exists'] == 2 and g['exists'] == 1 and [z['flagged'] for z in r['messages'][:2]] == [False, True], (a, r['exists'], q['exists']))
        r, _, _ = h.ask('search', INBOX, 'Real 1'); ok('R. searched', r.get('ok') and len(r['u']) == 11, r); h.end()
        h = Helper(pw='wrong'); r, _, _ = h.ask('folders'); ok('R. a wrong password', r.get('why') == 'password', r); h.end()
    finally:
        p.send_signal(signal.SIGTERM); p.wait(10); subprocess.run(['userdel', 'mailtest165'], capture_output=True)


def mut():
    s, *_ = served(); src = open(os.path.join(SYS, 'rudolf-mail.c')).read(); t = os.path.join(D, 'msys'); os.makedirs(t)
    for f in os.listdir(SYS):
        if f.endswith('.h'):
            shutil.copy(os.path.join(SYS, f), t)
    for i, (n, f, a, b) in enumerate(OWN):
        if src.count(a) != 1:
            ok(f'M.{i + 1} {n}: its protection is in the source once', False, f'{src.count(a)} times: {a}'); continue
        open(os.path.join(t, 'rudolf-mail.c'), 'w').write(src.replace(a, b)); build(os.path.join(D, f'mut{i}'), t); fresh(s)
        try:
            g, seen = f(s, f'mut{i}')
        except Exception as e:   # (its answer makes no sense any more: seen too)
            g, seen = False, e
        ok(f'M.{i + 1} taken out, it is seen: {n}', not g, seen)


{'real': real, 'mut': mut}.get(WHAT, main)()
print(f'{N - F}/{N} passed'); sys.exit(1 if F else 0)
