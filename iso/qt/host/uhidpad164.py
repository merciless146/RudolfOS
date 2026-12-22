#!/usr/bin/env python3
# 1.6.4 (docs/plan-1.6.4.md Part 28, items 1b-1c; track C2): one made-up game controller through uhid, for the engines' test
# (pads164_engines.py, iso/qt/native/pads164_t.js). hid-generic binds it as it binds a real USB pad: an input device with 16
# gamepad buttons, two sticks (X/Y, Z/Rz) and a hat, so the kernel makes its event node, its joystick node (joydev) and its
# hidraw node. On the virtual bus (6), so no maker's own driver (hid-playstation, hid-nintendo) takes it for the real thing,
# and each pad is a HID device of its own (several uinput pads under /devices/virtual/input looked like one pad to Chromium).
# It presses its bottom button (the first; on a real PlayStation-style pad's own layout, which engines know by its maker's number and read
# it by, the second: square is the first) and moves its left stick every 0.4 s until it is stopped (SIGTERM, SIGINT), then goes.
#   uhidpad164.py VID PID NAME      (root: /dev/uhid)
import os, signal, struct, sys, time
RD = bytes([0x05,0x01,0x09,0x05,0xa1,0x01, 0x05,0x09,0x19,0x01,0x29,0x10,0x15,0x00,0x25,0x01,0x75,0x01,0x95,0x10,0x81,0x02,
  0x05,0x01,0x09,0x30,0x09,0x31,0x09,0x32,0x09,0x35,0x15,0x00,0x26,0xff,0x00,0x75,0x08,0x95,0x04,0x81,0x02,
  0x09,0x39,0x15,0x00,0x25,0x07,0x35,0x00,0x46,0x3b,0x01,0x65,0x14,0x75,0x04,0x95,0x01,0x81,0x42,0x75,0x04,0x95,0x01,0x81,0x03,0xc0])
UHID_DESTROY, UHID_CREATE2, UHID_INPUT2, SIZE = 1, 11, 12, 4380
vid, pid, name = int(sys.argv[1], 16), int(sys.argv[2], 16), sys.argv[3].encode()
fd = os.open('/dev/uhid', os.O_RDWR)
ev = struct.pack('<I128s64s64sHHIIII4096s', UHID_CREATE2, name, b'test/0', b'', len(RD), 0x06, vid, pid, 0x100, 0, RD)
os.write(fd, ev + b'\0' * (SIZE - len(ev)))
run = [True]; LOW = 2 if vid == 0x054c else 1
def stop(*a): run[0] = False
signal.signal(signal.SIGTERM, stop); signal.signal(signal.SIGINT, stop)
def rep(b, x):
    r = struct.pack('<HBBBBB', b, x, 128, 128, 128, 0x08)   # buttons, X, Y, Z, Rz, the hat at rest (8: none)
    e = struct.pack('<IH', UHID_INPUT2, len(r)) + r; os.write(fd, e + b'\0' * (SIZE - len(e)))
print('uhid pad %04x:%04x %s' % (vid, pid, name.decode()), flush=True)
i = 0
while run[0]:
    rep(LOW if i % 2 == 0 else 0, 255 if i % 2 == 0 else 128); i += 1; time.sleep(0.4)
os.write(fd, struct.pack('<I', UHID_DESTROY) + b'\0' * (SIZE - 4)); os.close(fd)
