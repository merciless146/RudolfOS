# 1.6.4 (rudolfos-library docs/plan-flashpoint-stage-d.md Part D5): a room of sixteen through rudolf-duel, for duel162_t.sh:
# the relay protocol's third version, as the Library's own relay's test has it (tests/flashpoint_relay_t.js), over real
# WebSockets from loopback addresses of their own (each player another "computer"). It starts the relay it tests, stops it, and
# prints a line for each check ("ok N what", "no N what - why") and "done".   python3 wsroom.py RUDOLF_DUEL PORT
import base64, json, os, select, socket, struct, subprocess, sys, time
BIN, PORT = sys.argv[1], int(sys.argv[2])
srv = None
def start(code='FPRMAA', ver='0.36.0', game='flashpoint'):
    global srv
    srv = subprocess.Popen([BIN, 'serve', '--port', str(PORT), '--code', code, '--v', ver, '--game', game, '--name', 'T', '--addr', '127.0.0.1', '--wait', '30'],
                           env=dict(os.environ, RD_TEST_ROOT='1', RD_CELLULAR='/dev/null'), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    srv.stdout.readline()
class P:
    n = 1
    def __init__(self, first=None, ip=None):
        if ip is None: P.n += 1; ip = '127.0.%d.%d' % (1 + P.n // 250, 1 + P.n % 250)
        self.ip, self.raw, self.buf, self.closed = ip, [], b'', False
        self.s = socket.socket(); self.s.bind((ip, 0)); self.s.settimeout(3)
        try:
            self.s.connect(('127.0.0.1', PORT))
            self.s.sendall(('GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: %s\r\nSec-WebSocket-Version: 13\r\n\r\n' % base64.b64encode(os.urandom(16)).decode()).encode())
            while b'\r\n\r\n' not in self.buf:
                d = self.s.recv(4096)
                if not d: self.closed = True; return
                self.buf += d
        except OSError: self.closed = True; return
        self.buf = self.buf.split(b'\r\n\r\n', 1)[1]
        if first: self.send(first); self.pump(.06)
    def frame(self, t):
        p = t.encode(); n = len(p)
        return (bytes([0x81, 0x80 | n]) if n < 126 else bytes([0x81, 0xfe]) + struct.pack('>H', n)) + b'\0\0\0\0' + p
    def send(self, o):
        try: self.s.sendall(self.frame(o if isinstance(o, str) else json.dumps(o, separators=(',', ':'))))
        except OSError: self.closed = True
    def pump(self, t=.05):
        end = time.time() + t
        while not self.closed:
            left = end - time.time()
            if left <= 0 or not select.select([self.s], [], [], left)[0]: break
            try: d = self.s.recv(65536)
            except OSError: d = b''
            if not d: self.closed = True; break
            self.buf += d
            while len(self.buf) >= 2:
                op, n, o = self.buf[0] & 15, self.buf[1] & 127, 2
                if n == 126:
                    if len(self.buf) < 4: break
                    n, o = struct.unpack('>H', self.buf[2:4])[0], 4
                if len(self.buf) < o + n: break
                p, self.buf = self.buf[o:o + n], self.buf[o + n:]
                if op == 1: self.raw.append(p.decode())
        return self
    @property
    def got(self): return [json.loads(r) for r in self.raw]
    @property
    def last(self): return self.got[-1] if self.raw else {}
    def close(self): self.s.close(); self.closed = True
def hi(**o): return dict({'t': 'hello', 'proto': 3, 'game': 'flashpoint', 'ver': '0.36.0'}, **o)
def host(**o): return hi(**dict({'want': 'host', 'size': 16, 'mode': 'koth'}, **o))
def quick(**o): return hi(**dict({'want': 'quick', 'size': 16, 'mode': 'koth'}, **o))
def join(**o): return hi(**dict({'want': 'join', 'code': 'FPRMAA'}, **o))
k = 0
def ok(what, c, why=''):
    global k
    k += 1; print(('ok %d %s' % (k, what)) if c else 'no %d %s - %s' % (k, what, str(why)[:600])); sys.stdout.flush()
def pump(ps, t=.05):
    for p in ps: p.pump(t if p is ps[0] else .01)
try:
    start(); h = P(host()); bad = [P(m) for m in (host(size=17), host(size=1), host(mode='K<b>'), {k: v for k, v in host().items() if k != 'mode'})]
    ok('refused: 17 or 1 seats, an odd kind of battle or none', all(b.last.get('why') == 'bad' and b.closed for b in bad), [b.raw for b in bad])
    g = [P(join()) for _ in range(15)]; over = P(join()); h.pump()
    ok('a room of sixteen: seats 1 to 15, each told the code and the kind of battle; the host hears each; a seventeenth turned away', h.got[0] == {'t': 'room', 'code': 'FPRMAA', 'open': False, 'size': 16} and [x.last for x in g] == [{'t': 'paired', 'role': 'guest', 'id': i, 'size': 16, 'code': 'FPRMAA', 'mode': 'koth'} for i in range(1, 16)] and [m['id'] for m in h.got[1:]] == list(range(1, 16)) and over.last.get('why') == 'full' and over.closed, [h.raw[:2], g[0].raw, over.raw])
    for m in ('{"t":"g","k":"st","x":"' + 'x' * 3600 + '"}', '{"t":"g","to":1,"k":"a"}', '{"t":"g","to":11,"k":"b"}', '{"t":"g","to":15,"k":"c"}', '{"t":"g","to":16,"k":"d"}'): h.send(m)
    pump(g, .2); only = lambda k: [i + 1 for i, x in enumerate(g) if any(m.get('k') == k for m in x.got)]
    ok('the host heard by all (a state of 3,600 bytes), or by the one seat it names', len(only('st')) == 15 and only('a') == [1] and only('b') == [11] and only('c') == [15], [only(c) for c in 'abcd'])
    n = len(h.raw)
    for m in ('{"t":"g","f":2,"k":"in","n":1}', '{"t":"g","k":"in","n":2,"f":2,"t":"left","id":4}', '{"t":"g","to":3,"k":"in","n":3}'): g[11].send(m)
    h.pump(.15); f = h.raw[n:]
    ok('a guest heard by the host only, as its own seat (12), whatever it writes', len(f) == 3 and all(r.startswith('{"t":"g","f":12,') and json.loads(r)['f'] == 12 and json.loads(r)['t'] == 'g' for r in f) and not any(m.get('k') == 'in' for x in g for m in x.pump(.01).got), f)
    for i in (1, 2): h.send({'t': 'side', 'id': i, 'side': 'A'})
    h.send({'t': 'side', 'id': 3, 'side': 'B'}); h.send({'t': 'side', 'id': 4, 'side': 'A'}); h.send({'t': 'side', 'id': 4, 'side': 'x'})
    for m in ('{"t":"g","to":"A","k":"forA"}', '{"t":"g","to":"B","k":"forB"}', '{"t":"g","to":"C","k":"forC"}', '{"t":"g","to":"A"', '{"t":"g","to":"'): h.send(m)
    pump(g, .2); ok('what is for one side reaches that side only, and nobody without one', only('forA') == [1, 2] and only('forB') == [3] and only('forC') == [] and not h.closed, [only('forA'), only('forB'), only('forC')])
    h.send({'t': 'kick', 'id': 5}); g[4].pump(.1); h.pump(); back = P(join(), g[4].ip); new = P(join())
    ok('the host removes seat 5: told so, let go, and kept out of this room; another takes the seat', g[4].last.get('why') == 'removed' and g[4].closed and {'t': 'left', 'id': 5} in h.got and back.last.get('why') == 'removed' and new.last.get('id') == 5, [g[4].raw[-1:], back.raw, new.raw])
    g[0].send({'t': 'kick', 'id': 2}); g[0].pump(.1); g[1].pump()
    ok('a guest cannot remove anyone: it is let go itself', g[0].closed and not g[1].closed, g[0].raw[-1:])
    for i in range(60): h.send('{"t":"g","n":%d,"x":"%s"}' % (i, 'x' * 3600))
    g[2].pump(.5); h.pump(); ok('sixty states at once all passed on, the host not let go', sum(1 for m in g[2].got if 'n' in m) == 60 and not h.closed, sum(1 for m in g[2].got if 'n' in m))
    h.close(); pump(g[1:4], .2); ok('the host leaves: all told and let go, and the relay stops', all(x.last == {'t': 'left'} and x.closed for x in g[1:4]) and srv.wait(5) == 0, [x.raw[-1:] for x in g[1:4]])
    ok('nobody told an address', not any('127.0.' in r for x in [h, back, new, over] + g for r in x.raw))
    start(); q = P(quick()); q2 = P(quick()); w = P(quick(mode='tdm')); q.send({'t': 'open', 'on': False}); q.pump(); q3 = P(quick()); j = P(join()); q.send({'t': 'open', 'on': True}); q.pump(); q4 = P(quick())
    ok('quick match on one computer: the first makes an open room, the next joins it; another kind, or a room its host closed, does not; its code still does; opened again, it does', q.got[0].get('open') is True and q2.last.get('id') == 1 and w.last.get('why') == 'busy' and q3.last.get('why') == 'busy' and j.last.get('id') == 2 and q4.last.get('id') == 3, [x.raw for x in (q, q2, w, q3, j, q4)])
    old = [P({'t': 'hello', 'proto': 2, 'game': 'flashpoint', 'ver': '0.36.0', 'want': 'join', 'code': 'FPRMAA'}), P({'t': 'hello', 'proto': 1, 'game': 'flashpoint', 'ver': '0.36.0', 'want': 'quick'})]
    ok('a duel\'s or a wing\'s player does not get into a battle\'s room', old[0].last.get('why') == 'room' and old[1].last.get('why') == 'busy', [x.raw for x in old])
    srv.terminate(); srv.wait(5)
    # typed chat (the Library's Part D11; its tests/rifthelm_chat_t.js has the same checks for its own two relays)
    U = lambda f, ch, s: '{"t":"chat","f":%d,"ch":"%s","s":%s}' % (f, ch, json.dumps(s, ensure_ascii=False))
    def say(p, ch, s, **more): p.send(dict({'t': 'chat', 'ch': ch, 's': s}, **more))
    def heard(ps, s): return [i for i, p in enumerate(ps) if any(m.get('t') == 'chat' and m.get('s') == s for m in p.got)]
    def nos(p): return [m['no'] for m in p.got if m.get('t') == 'chat' and 'no' in m]
    start(); h = P(host(chat=1)); g = [P(join(chat=1)) for _ in range(6)]; R = [h] + g
    ok('chat: a game that asks for it is told the relay carries it', h.got[0].get('chat') == 1 and all(x.got[0].get('chat') == 1 for x in g), [h.raw, g[0].raw])
    h.send({'t': 'side', 'id': 0, 'side': 'A'})
    for i, sd in enumerate(('A', 'A', 'B', 'B', None)): h.send({'t': 'side', 'id': i + 1, 'side': sd}); h.send({'t': 'talk', 'id': i + 1, 'may': 'all'})
    pump(R); say(g[0], 'room', 'to all'); say(g[0], 'team', 'to A'); say(g[2], 'team', 'to B'); say(h, 'team', 'host to A'); say(g[4], 'team', 'no side'); say(g[5], 'room', 'uninvited'); pump(R, .15)
    ok('chat: the battle hears its line, a side hears its own only, the host with its side; no side, or not let in by the host: heard by nobody, hearing nothing', heard(R, 'to all') == [0, 1, 2, 3, 4, 5] and heard(R, 'to A') == [0, 1, 2] and heard(R, 'to B') == [3, 4] and heard(R, 'host to A') == [0, 1, 2] and not heard(R, 'no side') and not heard(R, 'uninvited') and nos(g[4]) == ['side'] and nos(g[5]) == ['wait'] and len(g[5].raw) == 2, [x.raw[1:] for x in R])
    g[2].send('{"t":"chat","f":1,"ch":"room","s":"forged","f":0,"side":"A","to":1}'); g[2].send('{"t":"chat","f":1,"ch":"team","s":"forged team","side":"A","to":"A"}'); h.send('{"t":"g","k":"x","t":"chat","f":4,"ch":"room","s":"by the host"}'); g[3].send('{"t":"g","k":"x","t":"chat","f":1,"s":"by a guest"}'); pump(R, .15)
    ok('chat: the seat is the relay\'s, whatever the writer puts in; a line hidden in a game message still begins as one', U(3, 'room', 'forged') in g[1].raw and heard(R, 'forged team') == [3, 4] and all(r.startswith('{"t":"g"') for x in R for r in x.raw if 'by the host' in r) and [json.loads(r)['t'] for r in h.raw if 'by a guest' in r] == ['g'], [g[1].raw[-3:], h.raw[-2:]])
    say(g[1], 'galaxy', 'x'); say(g[1], 'room', 'x' * 201); g[1].send('{"t":"chat","ch":"room","s":"  two\\nlines\\u0000\\u2028\\ud83d\\ude00 \\ud800 <b>\\"\\\\\\/ \\t"}'); say(g[1], 'room', '\U0001f600' * 200); pump(R, .15)
    ok('chat: an unknown channel and 201 characters refused; 200 of any kind pass; one line, of whole characters', nos(g[1]) == ['channel', 'long'] and U(2, 'room', 'two lines  \U0001f600 \ufffd <b>"\\/') in g[0].raw and U(2, 'room', '\U0001f600' * 200) in g[0].raw, [nos(g[1]), g[0].raw[-2:]])
    for i in range(8): say(g[3], 'room', 'quick %d' % i)
    pump(R, .15); q = [i for i in range(8) if heard(R, 'quick %d' % i)]; time.sleep(1.1); say(g[3], 'room', 'after'); pump(R, .15)
    ok('chat: eight lines at once: three pass at most, the rest "fast"; one more a second later', 1 <= len(q) <= 3 and nos(g[3]).count('fast') == 8 - len(q) and heard(R, 'after') == [0, 1, 2, 3, 4, 5] and not g[3].closed, [q, nos(g[3])])
    h.send({'t': 'talk', 'id': 2, 'may': 'hear'}); h.pump(.02); say(g[1], 'room', 'silenced?'); say(h, 'room', 'still here'); pump(R, .15); h.send({'t': 'talk', 'id': 2, 'may': 'none'}); h.pump(.02); say(h, 'room', 'let go'); pump(R, .1)
    ok('chat: silenced: hears, is not heard; let go: neither', nos(g[1])[-1] == 'silenced' and not heard(R, 'silenced?') and 2 in heard(R, 'still here') and 2 not in heard(R, 'let go') and 1 in heard(R, 'let go'), g[1].raw[-3:])
    g[4].send({'t': 'talk', 'id': 4, 'may': 'none'}); g[5].send('{"t":"chat","ch":"room","s":"bad \\x"}'); g[0].send('{"t":"chat","ch":"room","s":5}'); pump(R, .1)
    ok('chat: a guest who gives the host\'s word, text that is not JSON\'s, none at all: let go; the others go on', g[4].closed and g[5].closed and g[0].closed and not g[3].closed and not h.closed)
    h.close(); srv.wait(5)
    start(game='rifthelm'); rh = lambda pr, **o: dict({'t': 'hello', 'proto': pr, 'game': 'rifthelm', 'ver': '0.36.0', 'code': 'FPRMAA', 'chat': 1}, **o)
    w = P(rh(2, want='host', size=4)); wg = [P(rh(2, want='join')) for _ in range(3)]; W = [w] + wg
    for i in (1, 2, 3): w.send({'t': 'talk', 'id': i, 'may': 'all'})
    w.send({'t': 'at', 'at': '1234'}); wg[0].send({'t': 'at', 'at': '1234'}); wg[1].send({'t': 'at', 'at': '99'}); wg[2].send({'t': 'at', 'at': '<b>'}); pump(W); say(wg[0], 'room', 'here'); say(wg[0], 'team', 'wing'); say(wg[1], 'room', 'alone'); pump(W, .15)
    ok('chat: a wing: its line reaches all of it, a system\'s line those in that system', heard(W, 'here') == [0, 1] and heard(W, 'wing') == [0, 1, 2, 3] and heard(W, 'alone') == [2], [x.raw[1:] for x in W])
    w.close(); srv.wait(5); start(game='rifthelm'); d = P(rh(1, want='host')); e = P(rh(1, want='join')); say(e, 'room', 'good luck'); d.pump(.1); say(d, 'team', 'no team'); pump([d, e], .1)
    ok('chat: a duel: seats 0 and 1, no team', d.raw == ['{"t":"room","code":"FPRMAA","chat":1}', '{"t":"paired","role":"host","chat":1}', U(1, 'room', 'good luck'), '{"t":"chat","no":"channel"}'] and heard([e], 'good luck') == [0], [d.raw, e.raw])
    d.close(); srv.wait(5); start(game='rifthelm'); o = P(rh(1, want='host', chat=0)); e = P(rh(1, want='join')); say(e, 'room', 'hello?'); o.pump(.1); was = list(o.raw); say(o, 'room', 'x'); o.pump(.1)
    ok('chat: a game that does not ask for it is told what it was told before, and hears nothing of it', was == ['{"t":"room","code":"FPRMAA"}', '{"t":"paired","role":"host"}'] and o.last.get('why') == 'bad' and o.closed, o.raw)
except Exception as e: ok('(error)', False, repr(e))
finally:
    if srv and srv.poll() is None: srv.terminate(); srv.wait(5)
print('done')
