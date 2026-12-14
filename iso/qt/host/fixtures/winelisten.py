#!/usr/bin/env python3
# 1.6.4 (docs/pentest-benchmark.md section 8, W-2): a stand-in for a Windows program's listeners, and the packets sent to
# it, for qt/host/winelisten164_t.sh, which runs them in network namespaces of its own (never on the host's network).
# On the ThinkPad (1.6.3) wineserver64 held UDP 0.0.0.0:7819: a program under Wine may bind any port on every address.
#   winelisten.py standin PORTS IFADDRS OUT READY   UDP and TCP on 0.0.0.0 and [::] (v6-only) on each of PORTS (comma
#                     separated), UDP also joined to 224.0.0.251 on each of IFADDRS (as a program that also listens to
#                     multicast DNS would be); every packet's or connection's payload (a case's tag) is written to OUT
#   winelisten.py cases STATE DUELPORT              the cases for STATE (one per line: tag peer fam proto src sport dst
#                     dport ttl expect), expect 1 where the firewall's rules mean to let it in, else 0
#   winelisten.py probe CASES PEER                  sends PEER's cases (UDP twice; TCP: a connection, then the tag)
import ipaddress, json, os, select, socket, sys, time

GRP = '224.0.0.251'
# this computer's interfaces and the peers on them: "lan" (wlan0, the home network), "hs" (ap0, this computer's hotspot),
# "cell" (wwan0, a cellular modem's: never counted as a local network)
PEERS = {
    'lan': {'if': 'wlan0', 'pairs': [('192.168.77.2', '192.168.77.1'), ('203.0.113.2', '203.0.113.1'),
                                     ('fd77::2', 'fd77::1'), ('2001:db8:77::2', '2001:db8:77::1')]},
    'hs': {'if': 'ap0', 'pairs': [('10.42.0.2', '10.42.0.1'), ('fd42::2', 'fd42::1')]},
    'cell': {'if': 'wwan0', 'pairs': [('10.64.0.2', '10.64.0.1'), ('fd64::2', 'fd64::1')]},
}
NO6 = os.environ.get('WL_NO6') == '1'   # (a kernel without IPv6: its cases left out, and the test says so)
if NO6:
    for _p in PEERS.values():
        _p['pairs'] = [x for x in _p['pairs'] if ':' not in x[0]]
PORTS = [7819, 5353, 3702, 8443, 53, 67, 68, 546, 40000]   # (and the LAN game relay's, given)
PRIV4 = [ipaddress.ip_network(n) for n in ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '169.254.0.0/16')]
LOCAL6 = [ipaddress.ip_network(n) for n in ('fe80::/10', 'fc00::/7')]
# STATE: the feature chains on (as Settings and rudolfd turn them on with /usr/lib/rudolf/firewall), or "off" (no firewall)
STATES = {'base': set(), 'remote': {'remote'}, 'hotspot': {'hotspot'}, 'duel': {'duel'}, 'wsd': {'wsd'},
          'all': {'remote', 'hotspot', 'duel', 'wsd'}, 'after': set(), 'off': None}


def fam(a):
    return 6 if ':' in a else 4


def priv4(a):
    return fam(a) == 4 and any(ipaddress.ip_address(a) in n for n in PRIV4)


def expect(on, peer, proto, src, sport, dst, dport, ttl, duel):
    """What the firewall means to let in, written from its documented policy (not from its rules' text)."""
    if on is None:
        return 1                                                    # the control: no firewall
    cell = peer == 'cell'
    if proto == 'udp' and ((sport, dport) == (67, 68) or (sport, dport) == (547, 546)):
        return 1                                                    # DHCP's and DHCPv6's answers (any interface)
    if not cell and proto == 'udp' and fam(src) == 4 and sport == 5353 and dport == 5353 and \
            (dst == GRP or (priv4(src) and ttl == 255)):
        return 1                                                    # multicast DNS's answers (Find printers)
    if 'remote' in on and not cell and proto == 'tcp' and dport == 8443 and \
            (priv4(src) or (fam(src) == 6 and any(ipaddress.ip_address(src) in n for n in LOCAL6))):
        return 1                                                    # remote access, from the local network
    if 'hotspot' in on and peer == 'hs' and ((proto == 'udp' and dport in (53, 67)) or (proto == 'tcp' and dport == 53)):
        return 1                                                    # the hotspot's devices: DHCP and DNS
    if 'duel' in on and not cell and proto == 'tcp' and dport == duel and priv4(src):
        return 1                                                    # the LAN game relay, while a game is hosted
    if 'wsd' in on and not cell and proto == 'udp' and dport == 3702 and priv4(src):
        return 1                                                    # WS-Discovery's answers, for ten seconds
    return 0


def cases(state, duel):
    on = STATES[state]; sp = 50000 + list(STATES).index(state); out = []
    ports = PORTS + [duel]
    for peer, p in PEERS.items():
        for src, dst in p['pairs']:
            spec = [(proto, sp, dst, 64) for proto in ('udp', 'tcp')]
            if fam(src) == 4:   # an mDNS-shaped packet, unicast (TTL 255) and to the group; a DHCP server's source port
                spec += [('udp', 5353, dst, 255), ('udp', 5353, GRP, 255), ('udp', 67, dst, 64)]
            else:
                spec += [('udp', 547, dst, 64)]
            for proto, sport, d, ttl in spec:
                for dport in ports:
                    tag = '%s:%s:%s:%s:%d:%s:%d:%d' % (state, peer, src, proto, sport, d, dport, ttl)
                    out.append([tag, peer, fam(src), proto, src, sport, d, dport, ttl,
                                expect(on, peer, proto, src, sport, d, dport, ttl, duel)])
    return out


def standin(ports, ifaddrs, outp, ready):
    socks = {}; out = open(outp, 'a', buffering=1)
    for port in ports:
        for af, any_ in ((socket.AF_INET, '0.0.0.0'),) + (() if NO6 else ((socket.AF_INET6, '::'),)):
            u = socket.socket(af, socket.SOCK_DGRAM); u.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            if af == socket.AF_INET6:
                u.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1)
            u.bind((any_, port))
            if af == socket.AF_INET:
                for a in ifaddrs:
                    u.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, socket.inet_aton(GRP) + socket.inet_aton(a))
            socks[u.fileno()] = ('u', u)
            t = socket.socket(af, socket.SOCK_STREAM); t.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            if af == socket.AF_INET6:
                t.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 1)
            t.bind((any_, port)); t.listen(64); t.setblocking(False)
            socks[t.fileno()] = ('l', t)
    open(ready, 'w').write('ready\n')
    while True:
        r, _, _ = select.select(list(socks), [], [], 1)
        for fd in r:
            k, s = socks[fd]
            if k == 'u':
                d, _ = s.recvfrom(2048); out.write(d.decode(errors='replace') + '\n')
            elif k == 'l':
                try:
                    c, _ = s.accept()
                except OSError:
                    continue
                c.setblocking(False); socks[c.fileno()] = ('c', c)
            else:
                try:
                    d = s.recv(2048)
                except OSError:
                    d = b''
                if d:
                    out.write(d.decode(errors='replace') + '\n')
                del socks[fd]; s.close()


def probe(casef, peer):
    cs = [c for c in json.load(open(casef)) if c[1] == peer]; pend = {}
    for _ in range(2):
        for tag, _p, f, proto, src, sport, dst, dport, ttl, _e in cs:
            if proto != 'udp':
                continue
            af = socket.AF_INET6 if f == 6 else socket.AF_INET
            s = socket.socket(af, socket.SOCK_DGRAM); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            s.bind((src, sport))
            if af == socket.AF_INET:
                s.setsockopt(socket.IPPROTO_IP, socket.IP_TTL, ttl)
                s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, ttl)
                s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF, socket.inet_aton(src))
                s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_LOOP, 0)
            else:
                s.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_UNICAST_HOPS, ttl)
            try:
                s.sendto(tag.encode(), (dst, dport))
            except OSError as e:
                print('send %s: %s' % (tag, e), file=sys.stderr)
            s.close()
        time.sleep(0.05)
    for tag, _p, f, proto, src, sport, dst, dport, ttl, _e in cs:
        if proto != 'tcp':
            continue
        s = socket.socket(socket.AF_INET6 if f == 6 else socket.AF_INET, socket.SOCK_STREAM)
        s.bind((src, 0)); s.setblocking(False)
        s.connect_ex((dst, dport)); pend[s] = tag
    end = time.time() + 2.5
    while pend and time.time() < end:
        _, w, _ = select.select([], list(pend), [], 0.2)
        for s in w:
            if s.getsockopt(socket.SOL_SOCKET, socket.SO_ERROR) == 0:
                try:
                    s.send(pend[s].encode())
                except OSError:
                    pass
            del pend[s]; s.close()
    for s in pend:
        s.close()


if __name__ == '__main__':
    m = sys.argv[1]
    if m == 'standin':
        standin([int(p) for p in sys.argv[2].split(',')], [a for a in sys.argv[3].split(',') if a], sys.argv[4], sys.argv[5])
    elif m == 'cases':
        json.dump(cases(sys.argv[2], int(sys.argv[3])), sys.stdout)
    elif m == 'probe':
        probe(sys.argv[2], sys.argv[3])
    else:
        sys.exit('standin|cases|probe')
