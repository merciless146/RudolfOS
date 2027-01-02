"""A stand-in mail server for Dasher's tests (1.6.5 Part 12, item 8): IMAP and SMTP with TLS, one account, its mail in memory, and ways to misbehave.

As a module:   s = MailServer(cert, key); s.start(imaps, imap, smtps, submission)     (ports on 127.0.0.1; 0: not opened)
               s.mode = 'cut-after'     how it misbehaves from now on ('' : as it should); the names are where they are used below
               s.took                   every message it took, [(from, [to...], bytes)]: what is counted, never what was answered
               s.log                    every command, passwords left out
Alone:         python3 mailserver.py CERT KEY IMAPS IMAP SMTPS SUBMISSION        ("ready" once it listens)

Made up, all of it: ann@example.com, password "pw-ann". Not a server for anybody's mail. GPL-2.0-or-later."""
import base64, re, socket, ssl, sys, threading, time

USER, PASS = 'ann@example.com', 'pw-ann'


def msg(subject, body='Hello.\r\n', frm='Bob <bob@example.org>', more=''):
    return (f'Date: Fri, 01 Jan 2027 10:00:00 +0000\r\nFrom: {frm}\r\nTo: {USER}\r\nSubject: {subject}\r\n'
            f'Message-ID: <{abs(hash((subject, body))):x}@example.org>\r\n{more}\r\n{body}').encode()


class Folder:
    def __init__(self, flags='', v=7):
        self.flags, self.v, self.next, self.mail = flags, v, 1, []   # mail: [uid, flags(set), bytes]

    def put(self, data, flags=()):
        self.mail.append([self.next, set(flags), data]); self.next += 1
        return self.next - 1


class Cut(Exception):
    pass


class Line:
    """one connection: lines and bytes, TLS put over it when asked"""
    def __init__(self, srv, s):
        self.srv, self.s, self.b = srv, s, b''

    def tls(self):
        self.s = self.srv.ctx.wrap_socket(self.s, server_side=True)

    def more(self):
        d = self.s.recv(65536)
        if not d:
            raise Cut
        self.b += d

    def line(self):
        while b'\n' not in self.b:
            self.more()
        l, self.b = self.b.split(b'\n', 1)
        return l.rstrip(b'\r')

    def take(self, n):
        while len(self.b) < n:
            self.more()
        d, self.b = self.b[:n], self.b[n:]
        return d

    def say(self, d):
        self.s.sendall(d if isinstance(d, bytes) else d.encode())


class MailServer:
    def __init__(self, cert, key):
        self.ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); self.ctx.load_cert_chain(cert, key)
        self.mode, self.took, self.log, self.socks = '', [], [], []
        self.caps = 'IMAP4rev1 AUTH=PLAIN SASL-IR IDLE MOVE UIDPLUS SPECIAL-USE LIST-EXTENDED'
        self.auth, self.smtpcaps, self.signins = 'PLAIN LOGIN', ['SIZE 30000000', '8BITMIME', 'SMTPUTF8'], 0
        self.folders = {b'INBOX': Folder(), b'Sent': Folder('\\Sent'), b'Drafts': Folder('\\Drafts'), b'Trash': Folder('\\Trash'), b'Junk': Folder('\\Junk'),
                        b'Caf&AOk-': Folder(), b'Say "hi" \\ there': Folder(), 'Grüße'.encode(): Folder(), b'Top': Folder('\\Noselect')}
        for i in range(1, 8):
            self.folders[b'INBOX'].put(msg(f'Message {i}'), ['\\Seen'] if i < 4 else [])

    def start(self, imaps=0, imap=0, smtps=0, sub=0):
        for port, f, tls in ((imaps, self.imap, 1), (imap, self.imap, 0), (smtps, self.smtp, 1), (sub, self.smtp, 0)):
            if not port:
                continue
            s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(('127.0.0.1', port)); s.listen(16); self.socks.append(s)
            threading.Thread(target=self.accept, args=(s, f, tls), daemon=True).start()

    def accept(self, s, f, tls):
        while True:
            try:
                c, _ = s.accept()
            except OSError:
                return
            threading.Thread(target=self.one, args=(c, f, tls), daemon=True).start()

    def one(self, c, f, tls):
        l = Line(self, c)
        try:
            if tls:
                l.tls()
            f(l, tls)
        except (Cut, OSError, ValueError):
            pass
        try:
            l.s.close()
        except OSError:
            pass

    # ---------------------------------------------------------------- IMAP
    def words(self, l):
        """a command: its words, the literals in it asked for"""
        out, raw = [], l.line()
        while True:
            i = 0
            while i < len(raw):
                c = raw[i:i + 1]
                if c == b' ':
                    i += 1
                elif c == b'"':
                    w = b''; i += 1
                    while raw[i:i + 1] != b'"':
                        if raw[i:i + 1] == b'\\':
                            i += 1
                        w += raw[i:i + 1]; i += 1
                    i += 1; out.append(w)
                elif c == b'{':
                    n = int(raw[i + 1:raw.index(b'}', i)]); l.say('+ go on\r\n'); out.append(l.take(n)); raw = l.line(); i = 0
                    if not raw:
                        return out
                elif c == b'(':
                    d, j = 0, i
                    while True:
                        d += {b'(': 1, b')': -1}.get(raw[j:j + 1], 0); j += 1
                        if not d:
                            break
                    out.append(raw[i:j]); i = j
                else:
                    j = i
                    while j < len(raw) and raw[j:j + 1] != b' ':
                        j = raw.index(b']', j) if raw[j:j + 1] == b'[' else j + 1
                    out.append(raw[i:j]); i = j
            return out

    def signin(self, u, p):
        self.signins += 1
        return u == USER.encode() and p == PASS.encode()

    def imap(self, l, tls):
        m = self.mode
        if m == 'preauth':
            l.say('* PREAUTH come in\r\n')
        elif m == 'bye':
            l.say('* BYE too many connections\r\n'); return
        else:
            l.say(f'* OK [CAPABILITY {self.caps if tls else self.caps.split()[0] + " STARTTLS LOGINDISABLED"}] ready\r\n')
        sel, ro, ok = None, False, m == 'preauth'
        while True:
            w = self.words(l)
            tag, c = w[0].decode(), w[1].upper().decode() if len(w) > 1 else ''
            self.log.append(c + ' ' + (b' '.join(w[2:]).decode('latin1') if c not in ('LOGIN', 'AUTHENTICATE') else '...'))
            m = self.mode
            if c == 'STARTTLS' and not tls:
                if m == 'nostarttls':
                    l.say(f'{tag} BAD no\r\n'); continue
                l.say(f'{tag} OK go' + '\r\n' + ('* CAPABILITY IMAP4rev1 AUTH=PLAIN INJECTED\r\n' if m == 'inject' else '')); l.tls(); tls = 1; continue
            if c == 'CAPABILITY':
                l.say(f'* CAPABILITY {self.caps}\r\n{tag} OK done\r\n'); continue
            if c == 'NOOP':
                l.say(f'{tag} OK\r\n'); continue
            if c == 'LOGOUT':
                l.say(f'* BYE\r\n{tag} OK\r\n'); return
            if c in ('LOGIN', 'AUTHENTICATE'):
                if c == 'LOGIN':
                    u, p = w[2], w[3]
                else:
                    if len(w) < 4:
                        l.say('+ \r\n'); w.append(l.line())
                    _, u, p = base64.b64decode(w[3]).split(b'\0')
                if m == 'imap-busy':
                    l.say(f'{tag} NO [UNAVAILABLE] later\r\n')
                elif self.signin(u, p):
                    ok = True; l.say(f'{tag} OK [CAPABILITY {self.caps}] in\r\n')
                elif m == 'echo':
                    l.say(b'%s NO %s: wrong\r\n' % (w[0], p))
                elif m in ('echo64', 'echo64p'):
                    l.say(b'%s NO %s: wrong\r\n' % (w[0], base64.b64encode(p if m == 'echo64p' else b'\0' + u + b'\0' + p)))
                else:
                    l.say(f'{tag} NO [AUTHENTICATIONFAILED] \x1b[31mwrong\x07 name or password\r\n')
                continue
            if not ok:
                l.say(f'{tag} BAD sign in first\r\n'); continue
            if c == 'LIST':
                if m == 'hugeline':
                    l.say(b'* LIST () "/" "' + b'x' * 3000000 + b'"\r\n')
                if m == 'hugelit':
                    l.say('* LIST () "/" {4294967295}\r\n')
                if m == 'deep':
                    l.say('* LIST ' + '(' * 5000 + ')' * 5000 + ' "/" a\r\n')
                if m == 'flood':
                    while True:
                        l.say(b'* 1 EXISTS\r\n' * 5000)
                if m == 'crname':
                    l.say(b'* LIST () "/" {9}\r\nA\r\nB NOOP\r\n')
                if m == 'bidi':
                    l.say('* LIST () "/" "\u202egnp.exe"\r\n'.encode() + b'* LIST () "/" "bad \xff byte"\r\n')
                if m == 'badtag':
                    l.say('zz99 OK done\r\n')
                for n, f in self.folders.items():
                    q = b'"' + n.replace(b'\\', b'\\\\').replace(b'"', b'\\"') + b'"' if b'\xc3' not in n else b'{%d}\r\n%s' % (len(n), n)
                    l.say(f'* LIST (\\HasNoChildren {f.flags}) "/" '.encode() + q + b'\r\n')
                l.say(f'{tag} OK\r\n'); continue
            if c in ('SELECT', 'EXAMINE'):
                f = self.folders.get(w[2])
                if not f or 'Noselect' in f.flags:
                    l.say(f'{tag} NO no such folder\r\n'); continue
                sel, ro = f, c == 'EXAMINE'
                l.say(f'* FLAGS (\\Seen)\r\n* {len(f.mail)} EXISTS\r\n* 0 RECENT\r\n* OK [UIDVALIDITY {f.v}] v\r\n* OK [UIDNEXT {f.next}] n\r\n{tag} OK [READ-{"ONLY" if ro else "WRITE"}]\r\n'); continue
            if c == 'UID':
                c = 'UID ' + w[2].upper().decode(); w = w[:1] + w[2:]
            if c in ('FETCH', 'UID FETCH'):
                self.fetch(l, sel, w, c[0] == 'U', m); l.say(f'{tag} OK\r\n'); continue
            if c == 'UID SEARCH':
                hit = [x[0] for x in sel.mail if w[-1].lower() in x[2].lower()]
                l.say('* SEARCH' + ''.join(f' {u}' for u in hit) + f'\r\n{tag} OK\r\n'); continue
            if c == 'EXPUNGE':
                sel.mail = [x for x in sel.mail if '\\Deleted' not in x[1]]; l.say(f'{tag} OK\r\n'); continue
            if c.startswith('UID ') and not ro:
                us = {int(u) for u in w[2].split(b',')}; mine = [x for x in sel.mail if x[0] in us]
                if c == 'UID STORE':
                    fl = w[4].decode().strip('()').split()
                    for x in mine:
                        x[1] = x[1] | set(fl) if w[3][:1] == b'+' else x[1] - set(fl)
                elif c in ('UID COPY', 'UID MOVE'):
                    t = self.folders.get(w[3])
                    if not t or m == 'copy-no':
                        l.say(f'{tag} NO [TRYCREATE] no such folder\r\n'); continue
                    for x in mine:
                        t.put(x[2], x[1])
                    if c == 'UID MOVE':
                        sel.mail = [x for x in sel.mail if x[0] not in us]
                elif c == 'UID EXPUNGE':
                    sel.mail = [x for x in sel.mail if x[0] not in us or '\\Deleted' not in x[1]]
                l.say(f'{tag} OK\r\n'); continue
            l.say(f'{tag} BAD what?\r\n')

    def fetch(self, l, sel, w, uid, m):
        what = w[3].decode()
        a, _, b = w[2].decode().partition(':'); lo, hi = int(a), int(b or a)
        for i, x in enumerate(sel.mail, 1):
            if not lo <= (x[0] if uid else i) <= hi:
                continue
            o = f'UID {x[0]} FLAGS ({" ".join(sorted(x[1]))}) INTERNALDATE "01-Jan-2027 10:00:00 +0100" '
            if 'RFC822.SIZE' in what:
                o += f'RFC822.SIZE {len(x[2]) if m != "bigsize" else 60000000} '
            if 'BODY' not in what:
                l.say(f'* {i} FETCH ({o.strip()})\r\n'); continue
            off, n = map(int, re.search(r'<(\d+)\.(\d+)>', what).groups()); d = x[2]
            if 'HEADER.FIELDS' in what:
                keep = re.search(r'FIELDS \(([^)]*)\)', what).group(1).lower().split()
                d = b''.join(h + b'\r\n' for h in d.split(b'\r\n\r\n')[0].split(b'\r\n') if h.split(b':')[0].decode('latin1').lower() in keep) + b'\r\n'; name = 'BODY[HEADER.FIELDS (DATE)]'
            else:
                name = 'BODY[]'
            d = d[off:off + n]
            if m == 'wrongoff' and off:
                off += 1
            if m == 'bigpiece':
                d = b'x' * (n + 10)
            if m == 'cut-piece' and off:
                l.say(f'* {i} FETCH ({o}{name}<{off}> {{{len(d)}}}\r\n'.encode() + d[:100]); raise Cut
            if m == 'chatty':   # (words about other messages in between: allowed, and not to be taken for the one asked for)
                l.say('* 1 FETCH (FLAGS (\\Seen))\r\n* 3 EXPUNGE\r\n* OK still here {5}\r\n* 9 FETCH (UID 999 BODY[]<0> "other")\r\n')
            l.say(f'* {i} FETCH ({o}X-NEW ("a" (b {{2}}\r\n)( NIL)) {name}<{off}> {{{len(d)}}}\r\n'.encode() + d + b')\r\n')

    # ---------------------------------------------------------------- SMTP
    def smtp(self, l, tls):
        m = self.mode; l.say('220-mail.example.com\r\n220 ready\r\n')
        ok, frm, to = False, None, []
        while True:
            raw = l.line(); c = raw.decode('utf-8', 'replace'); u = c.upper(); m = self.mode
            self.log.append('smtp ' + (c if not u.startswith('AUTH') else 'AUTH ...'))
            if u.startswith('EHLO'):
                caps = ['mail.example.com'] + ([] if tls or m == 'nostarttls' else ['STARTTLS']) + self.smtpcaps + ([f'AUTH {self.auth}'] if tls else [])
                l.say(''.join(f'250{"-" if i < len(caps) - 1 else " "}{x}\r\n' for i, x in enumerate(caps)))
            elif u == 'STARTTLS' and not tls:
                l.say('220 go\r\n' + ('250 injected\r\n' if m == 'inject' else '')); l.tls(); tls = 1
            elif u.startswith('AUTH '):
                p = c.split(' ')
                if p[1].upper() == 'PLAIN':
                    _, a, b = base64.b64decode(p[2]).split(b'\0')
                else:
                    l.say('334 VXNlcm5hbWU6\r\n'); a = base64.b64decode(l.line()); l.say('334 UGFzc3dvcmQ6\r\n'); b = base64.b64decode(l.line())
                ok = self.signin(a, b); l.say('235 in\r\n' if ok else '535 5.7.8 wrong\r\n')
            elif u.startswith('MAIL FROM:') and ok:
                frm, to = re.search(r'<([^>]*)>', c).group(1), []; l.say('250 ok\r\n')
            elif u.startswith('RCPT TO:') and ok:
                a = re.search(r'<([^>]*)>', c).group(1)
                if a.startswith('nobody@'):
                    l.say('550 5.1.1 no such person\r\n')
                elif a.startswith('grey@'):
                    l.say('450 come back later\r\n')
                else:
                    to.append(a); l.say('250 ok\r\n')
            elif u == 'DATA' and to:
                if m == 'cut-before':
                    raise Cut
                l.say('354 go on\r\n'); d = b''
                while not (d == b'.\r\n' or d.endswith(b'\r\n.\r\n')):
                    if not l.b:
                        l.more()
                    if m == 'cut-middle' and len(d) + len(l.b) > 100000:
                        l.s.shutdown(socket.SHUT_RDWR); raise Cut
                    i = l.b.find(b'\n') + 1 or len(l.b); d += l.b[:i]; l.b = l.b[i:]
                if m == 'end-no':
                    l.say('554 5.7.1 spam\r\n'); continue
                if m == 'end-later':
                    l.say('451 4.3.0 disk full\r\n'); continue
                self.took.append((frm, to, re.sub(rb'(?m)^\.', b'', d[:-3])))
                if m == 'cut-after':
                    raise Cut
                if m == 'end-odd':
                    l.say('999 what\r\n'); continue
                if m == 'late':
                    time.sleep(3)
                l.say('250 2.0.0 taken\r\n')
                if m == 'cut-answered':
                    raise Cut
            elif u == 'QUIT':
                l.say('221 bye\r\n'); return
            else:
                l.say('503 not now\r\n')


if __name__ == '__main__':
    s = MailServer(sys.argv[1], sys.argv[2]); s.start(*map(int, sys.argv[3:7])); print('ready', flush=True)
    threading.Event().wait()
