#!/usr/bin/env python3
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): a phone by Bluetooth, and BlueZ's place on the system bus (btfiles164_t.sh, btfiles164_q.py).
#   obexpeer.py bluez DIR          org.bluez on the system bus: takes obexd's profile (ProfileManager1), and for each line "push" made in DIR/ctl
#                                  (a Unix socket) hands it a new connection whose other end is the caller's; serves the phone's side (phone, below)
#   obexpeer.py phone DIR          the phone that is sent files: DIR/sdp (its service record), DIR/rfcomm (OBEX). DIR/mode: take (the default),
#                                  refuse, wait (never answers), cut (hangs up after 100 kB), nosvc (no Object Push). Files into DIR/got/
#   obexpeer.py push DIR NAME FILE [OPTION...]   a file pushed to the computer, the phone's side of it: prints OBEX's answers
#        OPTIONS: size=N (say N), nosize, cut=N (hang up after N bytes), hold=S (wait S s in the middle), abort=N, two=FILE (a second in the same
#        connection), get (ask for its vCard instead), raw=HEX (send that), bt=SRC,DST,CHANNEL (a real RFCOMM socket: btfiles164_q.py)
#   obexpeer.py serve SRC CHANNEL DIR            the phone that is sent files, on a real RFCOMM socket
# GPL-2.0-or-later.
import os, socket, struct, sys, threading, time
OPP = '00001105-0000-1000-8000-00805f9b34fb'

def hdr_name(n): b = n.encode('utf-16-be', 'surrogatepass') + b'\0\0'; return b'\x01' + struct.pack('>H', len(b) + 3) + b
def pkt(op, *h, pre=b''): b = pre + b''.join(h); return bytes([op]) + struct.pack('>H', len(b) + 3) + b
def rd(s, n):
    b = b''
    while len(b) < n:
        x = s.recv(n - len(b))
        if not x: raise EOFError
        b += x
    return b
def recv(s): h = rd(s, 3); return h[0], rd(s, struct.unpack('>H', h[1:])[0] - 3)
def headers(b):
    o = {}; 
    while b:
        k = b[0]; t = k >> 6
        if t in (0, 1): n = struct.unpack('>H', b[1:3])[0]; v = b[3:n]; b = b[n:]
        elif t == 2: v = b[1]; b = b[2:]
        else: v = struct.unpack('>I', b[1:5])[0]; b = b[5:]
        o[k] = v if k not in (0x48,) or k not in o else o[k] + v
    return o

def push(s, name, data, opt):
    s.settimeout(90)   # (never a test that waits without end)
    s.sendall(pkt(0x80, pre=b'\x10\0' + struct.pack('>H', 4096))); c, b = recv(s); print(f'connect {c:02x}', flush=True)
    mtu = struct.unpack('>H', b[2:4])[0] if len(b) >= 4 else 1024
    if 'get' in opt: s.sendall(pkt(0x83, b'\x42' + struct.pack('>H', 3 + 13) + b'text/x-vcard\0')); print(f'get {recv(s)[0]:02x}', flush=True); return
    if 'raw' in opt:
        s.sendall(bytes.fromhex(opt['raw']))
        try: s.settimeout(5); print(f'raw {recv(s)[0]:02x}', flush=True)
        except Exception as e: print('raw', type(e).__name__, flush=True)
        return
    for nm, d in [(name, data)] + ([(os.path.basename(opt['two']), open(opt['two'], 'rb').read())] if 'two' in opt else []):
        size = int(opt.get('size', len(d))); h = [hdr_name(nm)] + ([] if 'nosize' in opt else [b'\xc3' + struct.pack('>I', size & 0xffffffff)]); sent = 0; step = min(mtu, 32000) - 600; first = True; held = False
        while True:
            part = b'' if first and 'nosize' not in opt else d[sent:sent + step]; last = sent + len(part) >= len(d) and (not first or 'nosize' in opt)   # (without a size: the first piece with the name, as phones do)
            s.sendall(pkt(0x82 if last else 0x02, *(h if first else []), *([] if first and not part else [bytes([0x49 if last else 0x48]) + struct.pack('>H', len(part) + 3) + part]))); sent += len(part); first = False
            c, _ = recv(s)
            if c != 0x90 or last: print(f'put {c:02x} {sent}', flush=True); break
            if 'cut' in opt and sent >= int(opt['cut']): print(f'cut {sent}', flush=True); s.close(); return
            if 'abort' in opt and sent >= int(opt['abort']): s.sendall(pkt(0xff)); print(f'abort {recv(s)[0]:02x}', flush=True); break
            if 'hold' in opt and sent and not held: held = True; print('holding', flush=True); time.sleep(float(opt['hold']))
    try: s.settimeout(5); s.sendall(pkt(0x81)); recv(s)
    except Exception: pass
    s.close()

def phone(s, d):
    mode = lambda: open(f'{d}/mode').read().strip() if os.path.exists(f'{d}/mode') else 'take'
    name = None; f = None; n = 0
    try:
        while True:
            c, b = recv(s)
            if c == 0x80: s.sendall(pkt(0xa0, pre=b'\x10\0' + struct.pack('>H', 8192)))
            elif c in (0x02, 0x82):
                h = headers(b); m = mode()
                if 1 in h: name = h[1].decode('utf-16-be').rstrip('\0'); open(f'{d}/log', 'a').write(f'offer {name} {h.get(0xc3)}\n')
                if m == 'wait': time.sleep(600)
                if m == 'refuse': s.sendall(pkt(0xc3)); continue
                if f is None: os.makedirs(f'{d}/got', exist_ok=True); f = open(f'{d}/got/{os.path.basename(name)}', 'wb'); n = 0
                part = h.get(0x48, b'') + h.get(0x49, b''); f.write(part); n += len(part)
                if m == 'cut' and n > 300000: s.close(); return
                if m in ('slow', 'cut'): time.sleep(0.2)   # (obexd tells how far it is once a second)
                if c == 0x82: f.close(); f = None; open(f'{d}/log', 'a').write(f'got {name} {n}\n')
                s.sendall(pkt(0xa0 if c == 0x82 else 0x90))
            elif c == 0xff: s.sendall(pkt(0xa0)); open(f'{d}/log', 'a').write('aborted\n'); f = None
            elif c == 0x81: s.sendall(pkt(0xa0)); s.close(); return
            else: s.sendall(pkt(0xd1))
    except (EOFError, OSError): s.close()
def sdp(s, d):
    try:
        while True:
            r = s.recv(4096)
            if not r: return
            tid = r[1:3]; no = os.path.exists(f'{d}/mode') and open(f'{d}/mode').read().strip() == 'nosvc'
            p = bytes.fromhex('0900043511' '3503190100' '35051900030809' '3503190008'); rec = b'' if no else b'\x35' + bytes([len(p)]) + p
            a = b'\x35' + bytes([len(rec)]) + rec; s.sendall(b'\x07' + tid + struct.pack('>HH', len(a) + 3, len(a)) + a + b'\0')
    except OSError: pass
def listen(path, t, f, d):
    if os.path.exists(path): os.unlink(path)
    l = socket.socket(socket.AF_UNIX, t); l.bind(path); os.chmod(path, 0o777); l.listen(5)
    def run():
        while True: s, _ = l.accept(); threading.Thread(target=f, args=(s, d), daemon=True).start()
    threading.Thread(target=run, daemon=True).start()
def serve(d): listen(f'{d}/sdp', socket.SOCK_SEQPACKET, sdp, d); listen(f'{d}/rfcomm', socket.SOCK_STREAM, phone, d)

def bluez(d):
    import dbus, dbus.service, dbus.mainloop.glib
    from gi.repository import GLib
    dbus.mainloop.glib.DBusGMainLoop(set_as_default=True); bus = dbus.SystemBus(); prof = {}
    class M(dbus.service.Object):
        @dbus.service.method('org.bluez.ProfileManager1', in_signature='osa{sv}', sender_keyword='snd')
        def RegisterProfile(self, path, uuid, opts, snd=None):
            prof[str(uuid)] = (snd, str(path)); pid = bus.call_blocking('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'GetConnectionUnixProcessID', 's', (snd,))
            open(f'{d}/log', 'a').write(f'profile {uuid} {sorted(map(str, opts))} {pid}\n')
        @dbus.service.method('org.bluez.Adapter1')
        def RemoveDevice(self): open(f'{d}/log', 'a').write('REACHED adapter\n')
    M(bus, '/org/bluez'); name = dbus.service.BusName('org.bluez', bus)
    serve(d); p = f'{d}/ctl'
    if os.path.exists(p): os.unlink(p)
    l = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM); l.bind(p); l.listen(5)
    def inc(*_):
        s, _ = l.accept()
        if OPP not in prof: s.close(); return True
        snd, path = prof[OPP]; a, b = socket.socketpair(); socket.send_fds(s, [b'k'], [a.fileno()]); a.close()
        bus.call_async(snd, path, 'org.bluez.Profile1', 'NewConnection', 'oha{sv}', (dbus.ObjectPath('/org/bluez/hci0/dev_1'), dbus.types.UnixFd(b), dbus.Dictionary({}, signature='sv')), lambda *_: None, lambda e: s.close()); b.close(); s.close(); return True
    GLib.io_add_watch(l.fileno(), GLib.IO_IN, inc); print('up', flush=True); GLib.MainLoop().run()

if __name__ == '__main__':
    w = sys.argv[1]
    if w == 'bluez': bluez(sys.argv[2])
    elif w == 'phone': serve(sys.argv[2]); time.sleep(1e6)
    elif w == 'serve':
        l = socket.socket(31, socket.SOCK_STREAM, 3); l.bind((sys.argv[2], int(sys.argv[3]))); l.listen(1); print('up', flush=True)
        while True: s, _ = l.accept(); phone(s, sys.argv[4])
    else:
        d, name, f = sys.argv[2:5]; opt = dict((x.split('=', 1) + [''])[:2] for x in sys.argv[5:])
        if 'bt' in opt:
            src, dst, ch = opt['bt'].split(','); s = socket.socket(31, socket.SOCK_STREAM, 3); s.bind((src, 0)); s.connect((dst, int(ch)))
        else:
            c = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM); c.connect(f'{d}/ctl'); _, fds, _, _ = socket.recv_fds(c, 1, 1)
            if not fds: print('nobody takes files'); sys.exit(1)
            s = socket.socket(fileno=fds[0])
        try: push(s, name.encode().decode('unicode_escape').encode('latin-1', 'surrogatepass').decode('utf-8', 'surrogateescape') if '\\' in name else name, open(f, 'rb').read(), opt)
        except (EOFError, OSError) as e: print('hung up', type(e).__name__)
