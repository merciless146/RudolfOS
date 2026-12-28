# 1.6.4 (rudolfos-library docs/plan-flashpoint-stage-d.md Part D5): a room of sixteen through rudolf-duel, for duel162_t.sh:
# the relay protocol's third version, as the Library's own relay's test has it (tests/flashpoint_relay_t.js), over real
# WebSockets from loopback addresses of their own (each player another "computer"). It starts the relay it tests, stops it, and
# prints a line for each check ("ok N what", "no N what - why") and "done".   python3 wsroom.py RUDOLF_DUEL PORT
import base64, json, os, re, select, socket, struct, subprocess, sys, time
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
    ok('a room of sixteen: seats 1 to 15, each told the code and the kind of battle; the host hears each; a seventeenth turned away', h.got[0] == {'t': 'room', 'code': 'FPRMAA', 'open': False, 'size': 16, 'orbit': 1} and [x.last for x in g] == [{'t': 'paired', 'role': 'guest', 'id': i, 'size': 16, 'code': 'FPRMAA', 'mode': 'koth'} for i in range(1, 16)] and [m['id'] for m in h.got[1:]] == list(range(1, 16)) and over.last.get('why') == 'full' and over.closed, [h.raw[:2], g[0].raw, over.raw])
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
    # (1.6.5) the orbit over a battle (the Library's Part D8; its tests/flashpoint_air_t.js, 1 to 11, has the same checks for its own two relays)
    pilot = lambda **o: join(**dict({'layer': 'orbit', 'chat': 1, 'voice': 1}, **o)); lead = lambda p: ([m for m in p.got if m.get('t') == 'lead'] or [{}])[-1]
    start(); h = P(host(size=2, chat=1, voice=1)); early = P(pilot()); h.send({'t': 'air', 'on': True}); h.pump(); g = P(join(chat=1, voice=1)); full = P(join()); a = [P(pilot()) for _ in range(8)]; ninth = P(pilot()); R = [h, g] + a; pump(R, .1)
    ok('orbit: pilots let in only while the host says so; eight, on seats 16 to 23, beside a ground that is full; the host hears each', early.last.get('why') == 'air' and early.closed and full.last.get('why') == 'full' and ninth.last.get('why') == 'full' and [x.raw[0] for x in a] == ['{"t":"paired","role":"guest","layer":"orbit","id":%d,"size":8,"code":"FPRMAA","mode":"koth","chat":1,"voice":1}' % i for i in range(16, 24)] and [(m['id'], m.get('layer')) for m in h.got if m['t'] == 'joined'] == [(1, None)] + [(i, 'orbit') for i in range(16, 24)], [early.raw, ninth.raw, a[0].raw[:1], h.raw])
    ok('orbit: the first there runs it: all of it and the host are told, the ground nothing', all(lead(x) == {'t': 'lead', 'id': 16, 'ids': list(range(16, 24))} for x in [h] + a) and len(g.raw) == 1, [lead(x) for x in R])
    who = lambda k: [i for i, x in enumerate(R) if any(m.get('k') == k for m in x.got)]
    for p, m in ((a[2], '{"t":"g","k":"up"}'), (a[0], '{"t":"g","k":"all"}'), (a[0], '{"t":"g","to":19,"k":"one"}'), (a[2], '{"t":"g","to":19,"k":"cross"}'), (a[2], '{"t":"g","to":0,"k":"down"}'), (a[0], '{"t":"g","to":0,"k":"lead down"}'), (a[0], '{"t":"g","to":"A","k":"odd"}'), (a[0], '{"t":"g","to":1,"k":"soldier"}'), (a[0], '{"t":"g","to":24,"k":"none"}'), (g, '{"t":"g","to":16,"k":"ground"}')): p.send(m)
    pump(R, .15); want = dict(up=[2], all=[3, 4, 5, 6, 7, 8, 9], one=[5], cross=[2], down=[0], odd=[], soldier=[], none=[], ground=[0]); want['lead down'] = [0]
    ok('orbit: a pilot is heard by the lead, the lead by the other pilots or the one it names, either by the host when they say so; no soldier hears any of it, no pilot a soldier', {k: who(k) for k in want} == want, {k: who(k) for k in want})
    h.send({'t': 'side', 'id': 1, 'side': 'A'}); h.send({'t': 'side', 'id': 17, 'side': 'A'})
    for m in ('{"t":"g","k":"st"}', '{"t":"g","to":"O","k":"gr"}', '{"t":"g","to":17,"k":"him"}', '{"t":"g","to":"A","k":"side"}', '{"t":"g","to":24,"k":"past"}', '{"t":"g","to":"O"', '{"t":"g","to":"Ox","k":"ox"}'): h.send(m)
    pump(R, .15); want = dict(st=[1], gr=[2, 3, 4, 5, 6, 7, 8, 9], him=[3], side=[1], past=[1], ox=[])
    ok('orbit: the host\'s battle goes to the ground only, a side\'s part of it to that side\'s soldiers and never to its pilots; to the orbit what is meant for it', {k: who(k) for k in want} == want and not h.closed, {k: who(k) for k in want})
    n0, n1 = len(a[0].raw), len(h.raw)
    for m in ('{"t":"g","f":16,"k":"x1","f":17}', '{"t":"g","k":"x2","t":"left","id":1}', '{"t":"g","to":0,"f":1,"k":"x3","t":"joined"}', '{"t":"g","k":"cut"'): a[3].send(m)
    pump(R, .15); f = a[0].raw[n0:] + h.raw[n1:]; ok('orbit: whatever seat or kind a pilot writes, they are heard as their own (19); half a text is not passed on', len(f) == 3 and all(r.startswith('{"t":"g","f":19,') and json.loads(r)['f'] == 19 and json.loads(r)['t'] == 'g' for r in f), f)
    for i in (17, 18, 1): h.send({'t': 'talk', 'id': i, 'may': 'all'})
    h.send({'t': 'side', 'id': 18, 'side': 'B'}); h.send({'t': 'side', 'id': 0, 'side': 'B'})
    for x in R: x.send({'t': 'v', 'on': True})
    pump(R); U = lambda f, ch, s: '{"t":"chat","f":%d,"ch":"%s","s":"%s"}' % (f, ch, s); V = lambda f, ch: '{"t":"v","f":%d,"ch":"%s","n":1,"a":"AAAA","e":1}' % (f, ch)
    a[1].send({'t': 'chat', 'ch': 'team', 's': 'over you'}); g.send({'t': 'chat', 'ch': 'room', 's': 'thanks'}); a[2].send({'t': 'chat', 'ch': 'team', 's': 'to B'}); a[4].send({'t': 'chat', 'ch': 'room', 's': 'not let in'}); a[1].send({'t': 'v', 'ch': 'team', 'n': 1, 'a': 'AAAA', 'e': 1}); a[2].send({'t': 'v', 'ch': 'room', 'n': 1, 'a': 'AAAA', 'e': 1}); pump(R, .15)
    at = lambda r: [i for i, x in enumerate(R) if r in x.raw]; got = [at(U(17, 'team', 'over you')), at(U(1, 'room', 'thanks')), at(U(18, 'team', 'to B')), at(U(20, 'room', 'not let in')), at(V(17, 'team')), at(V(18, 'room'))]
    ok('orbit: chat and voice count pilots in: their side\'s below and above, or everyone; one the host has not let in neither writes nor hears', got == [[1, 3], [0, 1, 3, 4], [0, 4], [], [1], [0, 1, 3]], got)
    a[0].close(); pump(R[:2] + a[1:], .15); l1 = lead(a[5]); h.send({'t': 'lead', 'id': 20}); h.send({'t': 'lead', 'id': 1}); h.send({'t': 'lead', 'id': 16}); h.pump(.05); a[5].pump(.1); l2 = lead(a[5]); a[1].send({'t': 'lead', 'id': 17}); a[1].pump(.1); a[2].send({'t': 'air', 'on': False}); a[2].pump(.1); a[5].pump(.1)
    ok('orbit: the lead gone, the next longest there has it; the host may name another, never a soldier or nobody; a pilot who gives the host\'s word is let go', l1 == {'t': 'lead', 'id': 17, 'ids': list(range(17, 24))} and l2 == {'t': 'lead', 'id': 20, 'ids': list(range(17, 24))} and {'t': 'left', 'id': 16} in h.got and a[1].closed and a[2].closed and lead(a[5]) == {'t': 'lead', 'id': 20, 'ids': list(range(19, 24))}, [l1, l2, lead(a[5])])
    new = P(pilot()); h.send({'t': 'kick', 'id': 21}); a[5].pump(.1); h.send({'t': 'air', 'on': False}); h.pump(); shut = P(pilot()); again = P(pilot(), a[5].ip); h.send({'t': 'air', 'on': True}); h.pump(); barred = P(pilot(), a[5].ip)
    ok('orbit: a seat left is taken again, last in line; a pilot removed is told so and kept out; closed to pilots, those there stay', new.got[0].get('id') == 16 and new.got[1]['ids'] == [19, 20, 21, 22, 23, 16] and a[5].last.get('why') == 'removed' and a[5].closed and shut.last.get('why') == 'air' and again.last.get('why') == 'removed' and barred.last.get('why') == 'removed' and not a[6].closed, [new.raw, a[5].raw[-1:], shut.raw, again.raw, barred.raw])
    h.send({'t': 'lead', 'id': 19}); g.close(); h.pump(.1); a[6].send('{"t":"g","to":0,"k":"still"}'); h.send('{"t":"g","to":"O","k":"alone"}'); pump([h, a[6]], .15); ok('orbit: with nobody else on the ground the two layers still hear each other', h.got[-1].get('k') == 'still' and h.got[-1]['f'] == 22 and a[6].last.get('k') == 'alone', [h.raw[-2:], a[6].raw[-2:]])
    h.close(); up = [a[3], a[4], a[6], a[7], new]; pump(up, .2); ok('orbit: the host leaves: every pilot is told and let go, and the relay stops; nobody was told an address', all(x.last == {'t': 'left'} and x.closed for x in up) and srv.wait(5) == 0 and not any('127.0.' in r for x in R + [new] for r in x.raw), [x.raw[-1:] for x in up])
    start(); h = P(host()); h.send({'t': 'air', 'on': True}); h.pump(); bad = [P(m) for m in (host(layer='orbit'), quick(layer='orbit'), pilot(layer='moon'), pilot(layer='orbits'), pilot(layer=1), pilot(layer=None), pilot(layer=['orbit']), pilot(layer={'layer': 'orbit'}), pilot(proto=2))]
    ok('orbit: only ever joined, in protocol 3, by its own name', all(x.last.get('why') == 'bad' and x.closed for x in bad) and len(h.raw) == 1, [x.raw for x in bad] + [h.raw]); h.close(); srv.wait(5)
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
    o.close(); srv.wait(5)
    # voice (the same Part, step 3; the Library's tests/rifthelm_voice_t.js has the same checks for its own two relays)
    B64 = lambda t: base64.b64encode(t.encode()).decode(); num = [0]
    def speak(p, ch, t, **more): num[0] += 1; p.send(dict({'t': 'v', 'ch': ch, 'n': num[0], 'a': B64(t), 'e': 1}, **more))
    def pcs(p): return [m for m in p.got if m.get('t') == 'v' and 'a' in m]
    def heardv(ps, t): return [i for i, p in enumerate(ps) if any(m['a'] == B64(t) for m in pcs(p))]
    def vnos(p): return [m['no'] for m in p.got if m.get('t') == 'v' and 'no' in m]
    start(); h = P(host(voice=1)); g = [P(join(voice=1)) for _ in range(7)]; R = [h] + g; late = P(join(chat=1, voice=1))
    ok('voice: a game that asks for it is told the relay carries it, and of chat nothing it did not ask', h.raw[0] == '{"t":"room","code":"FPRMAA","open":false,"size":16,"orbit":1,"voice":1}' and all(x.got[0].get('voice') == 1 and 'chat' not in x.got[0] for x in g) and late.raw[0].endswith(',"chat":1,"voice":1}'), [h.raw, late.raw])
    late.close(); h.send({'t': 'side', 'id': 0, 'side': 'A'})
    for i, sd in enumerate(('A', 'A', 'B', 'B', None, 'A', 'A')):
        h.send({'t': 'side', 'id': i + 1, 'side': sd})
        if i != 5: h.send({'t': 'talk', 'id': i + 1, 'may': 'all'})
    for i, x in enumerate(R):
        if i != 7: x.send({'t': 'v', 'on': True})
    pump(R, .1); speak(g[0], 'room', 'to all'); speak(g[0], 'team', 'to A'); speak(g[2], 'team', 'to B'); pump(R, .1); speak(h, 'team', 'host to A'); pump(R, .15)
    ok('voice: speech to the battle reaches everyone let in with voice on, a side\'s that side only, and never the speaker', heardv(R, 'to all') == [0, 2, 3, 4, 5] and heardv(R, 'to A') == [0, 2] and heardv(R, 'to B') == [4] and heardv(R, 'host to A') == [1, 2], [pcs(x) for x in R])
    ok('voice: the relay writes who speaks, and nothing but its own fields', g[1].raw[-1] == '{"t":"v","f":0,"ch":"team","n":%d,"a":"%s","e":1}' % (num[0], B64('host to A')) and pcs(g[1])[0]['f'] == 1 and all(re.fullmatch(r'\{"t":"v","f":\d+,"ch":"(room|team)","n":\d+,"a":"[A-Za-z0-9+/=]*"(,"e":1)?\}', r) for x in R for r in x.raw if '"a":' in r), g[1].raw)
    speak(g[4], 'team', 'no side'); speak(g[5], 'room', 'uninvited'); speak(g[6], 'room', 'voice off'); pump(R, .15)
    ok('voice: no side, not let in, voice off: heard by nobody, hearing nothing, and told why', vnos(g[4]) == ['side'] and vnos(g[5]) == ['wait'] and vnos(g[6]) == ['off'] and not any(heardv(R, t) for t in ('no side', 'uninvited', 'voice off')) and not pcs(g[5]) and not pcs(g[6]), [vnos(x) for x in g])
    speak(g[2], 'room', 'forged 1', f=1, side='A', id=0); g[2].send('{"t":"v","f":1,"ch":"team","n":5,"a":"%s","e":1,"f":0,"to":"A","side":"A"}' % B64('forged 2')); pump(R, .15); f1 = [m for m in pcs(g[1]) if m['a'] == B64('forged 1')]
    ok('voice: a seat, a side or a receiver the speaker puts in changes nothing', f1 and f1[0]['f'] == 3 and 'side' not in f1[0] and heardv(R, 'forged 2') == [4] and pcs(g[3])[-1]['f'] == 3, [f1, g[3].raw[-1:]])
    n0, h0 = len(g[1].raw), len(h.raw); h.send('{"t":"g","k":"x","t":"v","f":4,"ch":"room","n":1,"a":"AAAA"}'); g[3].send('{"t":"g","k":"x","t":"v","f":1,"ch":"team","n":1,"a":"AAAA"}'); pump(R, .15); seen = g[1].raw[n0:] + h.raw[h0:]
    ok('voice: speech hidden in a game message, the host\'s or a guest\'s, still begins as one', len(seen) == 2 and all(r.startswith('{"t":"g"') for r in seen) and json.loads(h.raw[-1])['t'] == 'g', seen)
    speak(g[1], 'galaxy', 'nowhere'); g[1].send({'t': 'v', 'ch': 'room', 'n': 9, 'a': 'A' * 644}); g[1].send({'t': 'v', 'ch': 'room', 'n': 9, 'a': 'A' * 5000}); g[1].send({'t': 'v', 'ch': 'room', 'n': 1000000000, 'a': 'B' * 640, 'e': 1}); pump(R, .15)
    ok('voice: an unknown channel and a piece over 480 bytes refused, 480 pass; one answer a second for each reason', vnos(g[1]) == ['channel', 'long'] and pcs(g[0])[-1]['a'] == 'B' * 640 and pcs(g[0])[-1]['n'] == 1000000000 and not g[1].closed, [vnos(g[1]), g[0].raw[-1:]])
    for i in range(100): g[0].send({'t': 'v', 'ch': 'room', 'n': 1000 + i, 'a': 'AAAA'})
    g[0].send({'t': 'g', 'k': 'still'}); pump(R, .3); q = sum(1 for m in pcs(g[1]) if 1000 <= m['n'] < 1100)
    ok('voice: a hundred pieces at once: the first forty or so pass, one answer says "fast", and the game goes on', 36 <= q <= 48 and vnos(g[0]) == ['fast'] and not g[0].closed and any(m.get('k') == 'still' and m['f'] == 1 for m in h.got), [q, vnos(g[0])])
    time.sleep(2.1)
    for i in range(30): g[0].send({'t': 'v', 'ch': 'room', 'n': 2000 + i, 'a': 'AAAA'}); time.sleep(.058)
    pump(R, .1); ok('voice: speech at its ordinary pace all passes', sum(1 for m in pcs(g[1]) if 2000 <= m['n'] < 2100) == 30 and vnos(g[0]) == ['fast'], vnos(g[0]))
    time.sleep(.8)
    for x in (h, g[0], g[1], g[2]): x.send({'t': 'v', 'ch': 'room', 'n': 3000, 'a': B64('many')})
    pump(R, .05); g[3].send({'t': 'v', 'ch': 'room', 'n': 3000, 'a': B64('fifth')}); g[3].send({'t': 'v', 'ch': 'team', 'n': 3001, 'a': B64('own side')}); pump(R, .1); b, fifth, own = vnos(g[3]), heardv(R, 'fifth'), heardv(R, 'own side')
    h.send({'t': 'v', 'ch': 'room', 'n': 3001, 'a': '', 'e': 1}); h.pump(.03); g[3].send({'t': 'v', 'ch': 'room', 'n': 3002, 'a': B64('now')}); pump(R, .1)
    ok('voice: four speak at once in a channel; a fifth is told so, may speak to their side, and gets the first place free', b == ['busy'] and fifth == [] and own == [3] and heardv(R, 'now') == [0, 1, 2, 3, 5], [b, fifth, own, heardv(R, 'now')])
    time.sleep(1); h.send({'t': 'talk', 'id': 2, 'may': 'hear'}); h.pump(.03); speak(g[1], 'room', 'silenced?'); speak(h, 'room', 'still here'); h.pump(.03); h.send({'t': 'side', 'id': 1, 'side': 'B'}); h.pump(.03); speak(g[2], 'team', 'new side'); g[2].pump(.03); g[0].send({'t': 'v', 'on': False}); g[0].pump(.03); speak(h, 'room', 'after off'); pump(R, .15)
    ok('voice: silenced: hears, is not heard; changed sides: hears the new one; voice off: is sent nothing more; a place not given up is free again after a pause', vnos(g[1])[-1] == 'silenced' and not heardv(R, 'silenced?') and heardv(R, 'still here') == [1, 2, 3, 4, 5] and heardv(R, 'new side') == [1, 4] and heardv(R, 'after off') == [2, 3, 4, 5], [vnos(g[1]), heardv(R, 'still here'), heardv(R, 'new side'), heardv(R, 'after off')])
    bad = []
    for m in ({'a': '<b>x'}, {'a': 'AAAA', 'n': 1.5}, {'a': ''}, {'a': 7}, {'a': 'AAA'}, {'a': 'A==='}, {'a': 'AA=A'}, {'a': 'AAAA', 'n': -1}, {'a': 'AAAA', 'n': 1000000001}): x = P(join(voice=1)); x.send(dict({'t': 'v', 'ch': 'room', 'n': 1}, **m)); x.pump(.1); bad.append(x)
    ok('voice: what is not a piece of speech lets its sender go, and only them', all(x.closed and x.last.get('why') == 'bad' for x in bad) and not h.closed and not g[1].closed, [x.raw for x in bad])
    ok('voice: nobody told an address', not any('127.0.' in r for x in R + bad for r in x.raw))
    h.close(); srv.wait(5); start(game='rifthelm'); rv = lambda pr, **o: dict({'t': 'hello', 'proto': pr, 'game': 'rifthelm', 'ver': '0.36.0', 'code': 'FPRMAA', 'voice': 1}, **o)
    w = P(rv(2, want='host', size=4)); W = [w] + [P(rv(2, want='join')) for _ in range(3)]
    for i in (1, 2, 3): w.send({'t': 'talk', 'id': i, 'may': 'all'})
    for x in W: x.send({'t': 'v', 'on': True})
    w.send({'t': 'at', 'at': '1234'}); W[1].send({'t': 'at', 'at': '1234'}); W[2].send({'t': 'at', 'at': '99'}); pump(W); speak(W[1], 'room', 'here'); speak(W[1], 'team', 'wing'); speak(W[2], 'room', 'alone'); pump(W, .15)
    ok('voice: a wing: all of it, or those in one\'s system', heardv(W, 'here') == [0] and heardv(W, 'wing') == [0, 2, 3] and heardv(W, 'alone') == [], [x.raw[1:] for x in W])
    w.close(); srv.wait(5); start(game='rifthelm'); d = P(rv(1, want='host')); e = P(rv(1, want='join'))
    for x in (d, e): x.send({'t': 'v', 'on': True})
    pump([d, e]); speak(e, 'room', 'luck'); speak(d, 'room', 'and you'); speak(d, 'team', 'no team'); pump([d, e], .1)
    ok('voice: a duel: the two hear each other, as seats 0 and 1; it has no team', [m['f'] for m in pcs(d)] == [1] and [m['f'] for m in pcs(e)] == [0] and vnos(d) == ['channel'], [d.raw, e.raw])
    d.close(); srv.wait(5); start(game='rifthelm'); o = P(rv(1, want='host', voice=0)); e = P(rv(1, want='join')); e.send({'t': 'v', 'on': True}); speak(e, 'room', 'hello?'); o.pump(.1); was = list(o.raw); o.send({'t': 'v', 'ch': 'room', 'n': 1, 'a': 'AAAA'}); o.pump(.1)
    ok('voice: a game that does not ask for it is told what it was told before, and hears nothing of it', was == ['{"t":"room","code":"FPRMAA"}', '{"t":"paired","role":"host"}'] and o.last.get('why') == 'bad' and o.closed, o.raw)
except Exception as e: ok('(error)', False, repr(e))
finally:
    if srv and srv.poll() is None: srv.terminate(); srv.wait(5)
print('done')
