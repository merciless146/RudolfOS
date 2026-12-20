#!/usr/bin/env python3
# 1.6.4 (Part 23): the other computer, for smbad164_t.sh: asks rudolf-smbad over a veth pair as macOS/Linux (multicast DNS) and
# Windows (WS-Discovery, then the metadata over HTTP) would, and sends it what a hostile neighbour might.
#   smbad_client.py listen SECONDS OUT.json     (before rudolf-smbad starts) watch 5353 and 3702: probes, announcements, Hello;
#                                               answer the first probe for "rudolf.local" as if this computer had that name
#   smbad_client.py ask HOST UUID OUT.json      the questions, the hostile packets, and the questions again
#   smbad_client.py bye SECONDS OUT.json        watch for the goodbyes
import json, os, socket, struct, sys, time, uuid as U, random

SERVER = '192.168.77.1'

def name(n):
    out = b''
    for l in n.split('.'):
        b = l.encode(); out += bytes([len(b)]) + b
    return out + b'\0'

def read_name(p, o, depth=0):
    labels = []; jumped = False; nxt = None
    while True:
        L = p[o]
        if L & 0xC0 == 0xC0:
            if not jumped: nxt = o + 2
            o = ((L & 0x3F) << 8) | p[o + 1]; jumped = True; continue
        if L == 0:
            if not jumped: nxt = o + 1
            break
        labels.append(p[o + 1:o + 1 + L].decode('utf-8', 'replace')); o += 1 + L
    return '.'.join(labels), nxt

def parse(p):
    i, fl, qd, an, ns, ar = struct.unpack('>6H', p[:12]); o = 12; qs = []; rr = []
    for _ in range(qd):
        n, o = read_name(p, o); t, c = struct.unpack('>HH', p[o:o + 4]); o += 4; qs.append((n, t, c))
    for sec, cnt in (('an', an), ('ns', ns), ('ar', ar)):
        for _ in range(cnt):
            n, o = read_name(p, o); t, c, ttl, rl = struct.unpack('>HHIH', p[o:o + 10]); o += 10; rd = p[o:o + rl]
            v = None
            if t == 1: v = socket.inet_ntoa(rd)
            elif t == 12: v = read_name(p, o)[0]
            elif t == 33: v = {'port': struct.unpack('>H', rd[4:6])[0], 'target': read_name(p, o + 6)[0]}
            elif t == 16: v = rd.hex()
            rr.append({'sec': sec, 'name': n, 'type': t, 'class': c, 'ttl': ttl, 'v': v}); o += rl
    return {'id': i, 'flags': fl, 'q': qs, 'rr': rr}

def query(qs, qid=0, flags=0):
    p = struct.pack('>6H', qid, flags, len(qs), 0, 0, 0)
    for n, t, c in qs: p += name(n) + struct.pack('>HH', t, c)
    return p

def mdns_sock(port=5353, src=None):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind(('0.0.0.0', port) if src is None else (src, port))
    if port == 5353:
        s.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, socket.inet_aton('224.0.0.251') + socket.inet_aton('0.0.0.0'))
    s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 255)
    s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_LOOP, 0)
    return s

def wsd_sock(join=True):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind(('0.0.0.0', 3702 if join else 0))
    if join: s.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, socket.inet_aton('239.255.255.250') + socket.inet_aton('0.0.0.0'))
    s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_LOOP, 0)
    return s

def collect(socks, secs, want=None):
    got = []; end = time.time() + secs
    while time.time() < end:
        import select
        r, _, _ = select.select(socks, [], [], max(0, end - time.time()))
        for s in r:
            d, a = s.recvfrom(65535)
            if a[0] != SERVER: continue
            got.append((s, d, a))
        if want and want(got): break
    return got

def listen(secs, out):
    m = mdns_sock(); w = wsd_sock(); res = {'probes': [], 'announce': [], 'hello': None, 'answered_probe': False}
    end = time.time() + secs
    import select
    while time.time() < end:
        r, _, _ = select.select([m, w], [], [], max(0, end - time.time()))
        for s in r:
            d, a = s.recvfrom(65535)
            if a[0] != SERVER: continue
            if s is w:
                t = d.decode('utf-8', 'replace')
                if '/discovery/Hello<' in t and not res['hello']: res['hello'] = t
                continue
            p = parse(d)
            if not p['flags'] & 0x8000 and any(x['sec'] == 'ns' for x in p['rr']):
                res['probes'].append([q[0] for q in p['q']])
                if not res['answered_probe'] and any(q[0].lower() == 'rudolf.local' for q in p['q']):
                    # this computer claims rudolf.local already
                    r2 = struct.pack('>6H', 0, 0x8400, 0, 1, 0, 0) + name('rudolf.local') + struct.pack('>HHIH', 1, 0x8001, 120, 4) + socket.inet_aton('192.168.77.2')
                    m.sendto(r2, ('224.0.0.251', 5353)); res['answered_probe'] = True
            elif p['flags'] & 0x8000:
                res['announce'].append([(x['name'], x['type'], x['ttl']) for x in p['rr']])
    json.dump(res, open(out, 'w'))

def ask(host, uid, out):
    res = {}
    m = mdns_sock(); lg = mdns_sock(0)
    def mq(qs, legacy=False, qid=0, src_sock=None):
        s = src_sock or (lg if legacy else m)
        s.sendto(query(qs, qid), ('224.0.0.251', 5353))
        got = collect([s], 1.5, lambda g: len(g) > 0)
        return [parse(d) for _, d, _ in got]
    time.sleep(1.1)   # (past the once-a-second limit on the announcements)
    r = mq([('_smb._tcp.local', 12, 1)])
    res['ptr'] = r[0]['rr'] if r else None
    r = mq([(host + '.local', 1, 1)], legacy=True, qid=0x4242)
    res['legacy'] = r[0] if r else None
    r = mq([(host + '._smb._tcp.local', 33, 1), (host + '._smb._tcp.local', 16, 1)])
    res['srv'] = r[0]['rr'] if r else None
    r = mq([('_services._dns-sd._udp.local', 12, 1)])
    res['svc'] = r[0]['rr'] if r else None
    time.sleep(1.1)
    r = mq([('rudolf.local', 1, 1)], legacy=True, qid=7)
    res['old_name'] = r[0] if r else None
    # from an address that is not private (100.64.0.5): no answer
    pub = mdns_sock(0, '100.64.0.5')
    r = mq([(host + '.local', 1, 1)], legacy=True, qid=8, src_sock=pub)
    res['public'] = r[0] if r else None
    # hostile packets: a pointer loop, a forward pointer, a label past the end, 70 questions, a truncated header, random bytes
    bad = [struct.pack('>6H', 1, 0, 1, 0, 0, 0) + b'\xc0\x0c' + b'\0\x01\0\x01',
           struct.pack('>6H', 2, 0, 1, 0, 0, 0) + b'\xc0\x20' + b'\0\x01\0\x01',
           struct.pack('>6H', 3, 0, 1, 0, 0, 0) + b'\x3f' + b'a' * 10,
           struct.pack('>6H', 4, 0, 70, 0, 0, 0) + (name(host + '.local') + b'\0\x01\0\x01') * 70,
           b'\0\x05\0',
           struct.pack('>6H', 6, 0x8400, 0, 200, 0, 0) + b'\xc0\x0c' * 50,
           struct.pack('>6H', 7, 0, 1, 0, 0, 0) + bytes([5]) + b'ab.cd' + name('local') + b'\0\x01\0\x01']
    random.seed(5)
    for _ in range(300): bad.append(bytes(random.getrandbits(8) for _ in range(random.randint(0, 600))))
    for b in bad: lg.sendto(b, ('224.0.0.251', 5353)); lg.sendto(b, (SERVER, 5353))
    time.sleep(0.5)
    r = mq([(host + '.local', 1, 1)], legacy=True, qid=0x5151)
    res['after_bad'] = r[0] if r else None

    # WS-Discovery
    w = wsd_sock(False)
    def probe(types='wsdp:Device', mid=None, action='Probe', body=None):
        mid = mid or 'urn:uuid:' + str(U.uuid4())
        b = body if body is not None else ('<wsd:Probe>' + ('<wsd:Types>%s</wsd:Types>' % types if types else '') + '</wsd:Probe>')
        x = ('<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope" xmlns:wsa="http://schemas.xmlsoap.org/ws/2004/08/addressing" '
             'xmlns:wsd="http://schemas.xmlsoap.org/ws/2005/04/discovery" xmlns:wsdp="http://schemas.xmlsoap.org/ws/2006/02/devprof"><soap:Header>'
             '<wsa:To>urn:schemas-xmlsoap-org:ws:2005:04:discovery</wsa:To><wsa:Action>http://schemas.xmlsoap.org/ws/2005/04/discovery/%s</wsa:Action>'
             '<wsa:MessageID>%s</wsa:MessageID></soap:Header><soap:Body>%s</soap:Body></soap:Envelope>') % (action, mid, b)
        w.sendto(x.encode(), ('239.255.255.250', 3702))
        got = collect([w], 1.5, lambda g: len(g) > 0)
        return mid, (got[0][1].decode('utf-8', 'replace') if got else None)
    mid, r = probe(); res['probe'] = {'mid': mid, 'reply': r}
    mid, r = probe(types='wsdp:Printer'); res['probe_printer'] = r
    mid, r = probe(types=None); res['probe_any'] = r
    mid, r = probe(mid='urn:uuid:"><evil/>'); res['probe_evil'] = r
    mid, r = probe(action='Resolve', body='<wsd:Resolve><wsa:EndpointReference><wsa:Address>urn:uuid:%s</wsa:Address></wsa:EndpointReference></wsd:Resolve>' % uid)
    res['resolve'] = {'mid': mid, 'reply': r}
    mid, r = probe(action='Resolve', body='<wsd:Resolve><wsa:EndpointReference><wsa:Address>urn:uuid:%s</wsa:Address></wsa:EndpointReference></wsd:Resolve>' % str(U.uuid4()))
    res['resolve_other'] = r
    for _ in range(100): w.sendto(bytes(random.getrandbits(8) for _ in range(random.randint(0, 2000))), ('239.255.255.250', 3702))
    w.sendto(b'<Action>' + b'A' * 60000, ('239.255.255.250', 3702))
    mid, r = probe(); res['probe_after_bad'] = r

    # the metadata
    def http(raw, wait=3):
        c = socket.create_connection((SERVER, 5357), timeout=wait)
        try:
            c.sendall(raw); data = b''
            while True:
                d = c.recv(65536)
                if not d: break
                data += d
        except Exception as e:
            data = data or ('EXC ' + type(e).__name__).encode()
        c.close(); return data.decode('utf-8', 'replace')
    gid = 'urn:uuid:' + str(U.uuid4())
    body = ('<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope" xmlns:wsa="http://schemas.xmlsoap.org/ws/2004/08/addressing"><soap:Header>'
            '<wsa:To>urn:uuid:%s</wsa:To><wsa:Action>http://schemas.xmlsoap.org/ws/2004/09/transfer/Get</wsa:Action><wsa:MessageID>%s</wsa:MessageID></soap:Header><soap:Body/></soap:Envelope>') % (uid, gid)
    req = ('POST /%s HTTP/1.1\r\nHost: %s:5357\r\nContent-Type: application/soap+xml\r\nContent-Length: %d\r\n\r\n%s' % (uid, SERVER, len(body), body)).encode()
    res['get'] = {'mid': gid, 'reply': http(req)}
    res['get_badpath'] = http(('POST /../etc/passwd HTTP/1.1\r\nContent-Length: %d\r\n\r\n%s' % (len(body), body)).encode())
    res['get_huge'] = http(('POST /%s HTTP/1.1\r\nContent-Length: 999999999\r\n\r\n' % uid).encode())
    res['get_long'] = http(b'POST /' + uid.encode() + b' HTTP/1.1\r\nX: ' + b'a' * 20000 + b'\r\n\r\n')
    # five slow connections: the fifth closed at once; after five seconds the four too
    slow = [socket.create_connection((SERVER, 5357), timeout=8) for _ in range(5)]
    for s in slow: s.sendall(b'POST /')
    t0 = time.time(); closed = []
    for s in slow[::-1]:   # (the fifth first: closed at once)
        s.settimeout(7)
        try: d = s.recv(10); closed.append(round(time.time() - t0, 1) if d == b'' else 'data')
        except Exception: closed.append('open')
    res['slow'] = closed
    res['get_after'] = http(req)
    json.dump(res, open(out, 'w'))

def bye(secs, out):
    m = mdns_sock(); w = wsd_sock(); res = {'mdns': [], 'bye': None}
    for s, d, a in collect([m, w], secs):
        if s is w:
            t = d.decode('utf-8', 'replace')
            if '/discovery/Bye<' in t: res['bye'] = t
        else:
            p = parse(d)
            if p['flags'] & 0x8000: res['mdns'].append([(x['name'], x['type'], x['ttl']) for x in p['rr']])
    json.dump(res, open(out, 'w'))

if __name__ == '__main__':
    k = sys.argv[1]
    if k == 'listen': listen(float(sys.argv[2]), sys.argv[3])
    elif k == 'ask': ask(sys.argv[2], sys.argv[3], sys.argv[4])
    elif k == 'bye': bye(float(sys.argv[2]), sys.argv[3])
