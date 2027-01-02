#!/usr/bin/env python3
# 1.6.5 (docs/plan-1.6.5.md Part 16, item 5): one made-up Xbox-style controller that can rumble, through uinput, for the engines' tests (pads164_engines.py,
# iso/qt/native/pads164_t.js; uhidpad164.py's pads have no motors). It takes the kernel's force feedback requests as a driver does and writes down
# what its motors are told, a line each in LOG: "play STRONG WEAK" (0..65535) and "stop". It presses its bottom button every 0.4 s, so that an engine
# shows it, until it is stopped (SIGTERM, SIGINT), then goes.
#   uinputrum165.py NAME LOG      (root: /dev/uinput)
import fcntl, os, select, signal, struct, sys, time
name, log = sys.argv[1].encode(), open(sys.argv[2], 'w', buffering=1)
IOW = lambda n, k: 1 << 30 | k << 16 | 0x55 << 8 | n
IOWR = lambda n, k: 3 << 30 | k << 16 | 0x55 << 8 | n
EV_KEY, EV_ABS, EV_FF, EV_UINPUT, FF_RUMBLE, FF_GAIN = 1, 3, 0x15, 0x101, 0x50, 0x60
fd = os.open('/dev/uinput', os.O_RDWR | os.O_NONBLOCK)
for t in (EV_KEY, EV_ABS, EV_FF): fcntl.ioctl(fd, IOW(100, 4), t)
for k in (0x130, 0x131, 0x133, 0x134, 0x136, 0x137, 0x13a, 0x13b, 0x13c, 0x13d, 0x13e): fcntl.ioctl(fd, IOW(101, 4), k)
for a, lo, hi in ((0, -32768, 32767), (1, -32768, 32767), (2, 0, 255), (3, -32768, 32767), (4, -32768, 32767), (5, 0, 255), (16, -1, 1), (17, -1, 1)):
    fcntl.ioctl(fd, IOW(103, 4), a); fcntl.ioctl(fd, IOW(4, 28), struct.pack('<HHiiiiii', a, 0, 0, lo, hi, 0, 0, 0))
fcntl.ioctl(fd, IOW(107, 4), FF_RUMBLE)
fcntl.ioctl(fd, IOW(3, 92), struct.pack('<HHHH80sI', 3, 0x045e, 0x028e, 0x110, name, 16)); fcntl.ioctl(fd, 1 | 0x55 << 8)
run = [True]; fx = {}
def stop(*a): run[0] = False
signal.signal(signal.SIGTERM, stop); signal.signal(signal.SIGINT, stop)
put = lambda t, c, v: os.write(fd, struct.pack('<qqHHi', 0, 0, t, c, v))
print('uinput pad ' + name.decode(), flush=True)
down, t0 = 0, 0
while run[0]:
    if time.time() - t0 > .4: t0 = time.time(); down ^= 1; put(EV_KEY, 0x130, down); put(0, 0, 0)
    if not select.select([fd], [], [], .05)[0]: continue
    try: d = os.read(fd, 24)
    except BlockingIOError: continue
    _, _, t, c, v = struct.unpack('<qqHHi', d)
    if t == EV_UINPUT and c == 1:      # an effect given: struct uinput_ff_upload (request, answer, the effect, the one before)
        b = bytearray(104); struct.pack_into('<I', b, 0, v); fcntl.ioctl(fd, IOWR(200, 104), b, True)
        typ, i = struct.unpack_from('<Hh', b, 8)
        if typ == FF_RUMBLE: fx[i] = struct.unpack_from('<HH', b, 24)
        struct.pack_into('<i', b, 4, 0); fcntl.ioctl(fd, IOW(201, 104), b)
    elif t == EV_UINPUT and c == 2:    # an effect taken away
        b = bytearray(12); struct.pack_into('<I', b, 0, v); fcntl.ioctl(fd, IOWR(202, 12), b, True); fx.pop(struct.unpack_from('<I', b, 8)[0], 0)
        struct.pack_into('<i', b, 4, 0); fcntl.ioctl(fd, IOW(203, 12), b)
    elif t == EV_FF and c in fx: log.write('play %d %d\n' % fx[c] if v and any(fx[c]) else 'stop\n')
fcntl.ioctl(fd, 2 | 0x55 << 8); os.close(fd)
