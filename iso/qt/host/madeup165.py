#!/usr/bin/env python3
# Rudolf OS test (madeup165_t.sh): input devices made up through /dev/uinput, and a real-looking HID keyboard through /dev/uhid
# (root's only, where a Bluetooth LE keyboard comes from).   madeup165.py KIND:  keys power lid mouse touch pad media many  hid
# GPL-2.0-or-later.
import fcntl, os, struct, sys, time
EV = dict(SYN=0, KEY=1, REL=2, ABS=3, SW=5)
def io(n, v): return (1 << 30) | (4 << 16) | (0x55 << 8) | n if v is not None else (0x55 << 8) | n
SET = dict(ev=100, KEY=101, REL=102, ABS=103, SW=109, prop=110)
class Dev:
    def __init__(d, name, keys=(), rel=(), ab=(), sw=(), prop=()):
        d.fd = os.open('/dev/uinput', os.O_WRONLY)
        for t, cs in (('KEY', keys), ('REL', rel), ('ABS', ab), ('SW', sw)):
            if cs: fcntl.ioctl(d.fd, io(SET['ev'], 1), EV[t])
            for c in cs: fcntl.ioctl(d.fd, io(SET[t], 1), c)
        for p in prop: fcntl.ioctl(d.fd, io(SET['prop'], 1), p)
        mx = [0] * 64
        for a in ab: mx[a] = 1000
        os.write(d.fd, struct.pack('80sHHHHI', name.encode(), 3, 0x1209, 0x0c40, 1, 0) + struct.pack('64i', *mx) + b'\0' * 256 * 3)
        fcntl.ioctl(d.fd, io(1, None))
    def ev(d, t, c, v): os.write(d.fd, struct.pack('llHHi', 0, 0, EV[t], c, v) + struct.pack('llHHi', 0, 0, 0, 0, 0)); time.sleep(0.03)
    def press(d, *k):
        for c in k: d.ev('KEY', c, 1)
        for c in reversed(k): d.ev('KEY', c, 0)
SEEN = 3.2   # (rudolf-display looks for new devices every 2 s)
ALL = range(1, 249)
k = sys.argv[1]
if k == 'keys': d = Dev('Made-up keyboard', ALL); time.sleep(SEEN); d.press(30); d.press(29, 42, 1)   # (not Ctrl+Alt+Del: this machine's own kernel takes it, and starts again)
elif k == 'power': d = Dev('Made-up power button', [116]); time.sleep(SEEN); d.press(116)
elif k == 'lid': d = Dev('Made-up lid', sw=[0]); time.sleep(SEEN); d.ev('SW', 0, 1); time.sleep(.3); d.ev('SW', 0, 0)
elif k == 'mouse': d = Dev('Made-up mouse', [0x110, 0x111], rel=[0, 1]); time.sleep(SEEN); [d.ev('REL', 0, 9) for _ in range(5)]; d.press(0x110)
elif k == 'touch': d = Dev('Made-up touchscreen', [0x14a], ab=[0, 1], prop=[1]); time.sleep(SEEN); d.ev('ABS', 0, 100); d.ev('ABS', 1, 100); d.press(0x14a)
elif k == 'pad': d = Dev('Made-up controller', [0x130, 0x131, 30, 116], ab=[0, 1]); time.sleep(SEEN); d.press(0x130); d.press(30); d.press(116)
elif k == 'media': d = Dev('Made-up headset', [115, 164, 163]); time.sleep(SEEN); d.press(115); d.press(164)
elif k == 'many': L = [Dev('Made-up %d' % i, [30]) for i in range(40)]; time.sleep(float(sys.argv[2]))
elif k == 'hid':
    rd = bytes.fromhex('05010906a101050719e029e71500250175019508810295017508810195067508150025650507190029658100c0')
    fd = os.open('/dev/uhid', os.O_RDWR)
    e = struct.pack('<I128s64s64sHHIIII4096s', 11, b'Test HID keyboard', b'rudolf-test/1', b'', len(rd), 5, 0x1209, 0x0c41, 0x100, 0, rd)
    os.write(fd, e + b'\0' * (4380 - len(e))); time.sleep(SEEN)
    for r in (bytes([0, 0, 5, 0, 0, 0, 0, 0]), bytes(8)): e = struct.pack('<IH', 12, 8) + r; os.write(fd, e + b'\0' * (4380 - len(e))); time.sleep(.05)
time.sleep(1)
