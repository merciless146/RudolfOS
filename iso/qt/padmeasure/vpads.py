#!/usr/bin/env python3
# Virtual game controllers through uinput (track C2's measurement): four kinds, by vendor/product ID and buttons.
# Presses South/East and moves the left stick in a loop; adds a fifth pad at 8 s and removes it at 14 s.  vpads.py SECONDS
import sys, time, os, glob
from evdev import UInput, ecodes as e, AbsInfo
STICK = AbsInfo(0, -32768, 32767, 16, 128, 0); TRIG = AbsInfo(0, 0, 1023, 0, 0, 0); HAT = AbsInfo(0, -1, 1, 0, 0, 0)
BTN = [e.BTN_SOUTH, e.BTN_EAST, e.BTN_NORTH, e.BTN_WEST, e.BTN_TL, e.BTN_TR, e.BTN_SELECT, e.BTN_START, e.BTN_MODE, e.BTN_THUMBL, e.BTN_THUMBR]
def cap(trig_abs=True, hat=True):
    a = [(e.ABS_X, STICK), (e.ABS_Y, STICK), (e.ABS_RX, STICK), (e.ABS_RY, STICK)]
    if trig_abs: a += [(e.ABS_Z, TRIG), (e.ABS_RZ, TRIG)]
    if hat: a += [(e.ABS_HAT0X, HAT), (e.ABS_HAT0Y, HAT)]
    b = BTN + ([] if trig_abs else [e.BTN_TL2, e.BTN_TR2])
    return {e.EV_KEY: b, e.EV_ABS: a}
KINDS = [  # name, vendor, product, version, bustype, capabilities
  ("Xbox-style pad (test)", 0x045e, 0x028e, 0x0114, e.BUS_USB, cap()),
  ("PlayStation-style pad (test)", 0x054c, 0x0ce6, 0x8111, e.BUS_USB, cap()),
  ("Nintendo-style pad (test)", 0x057e, 0x2009, 0x8111, e.BUS_USB, cap(trig_abs=False)),
  ("Generic USB gamepad (test)", 0x0079, 0x0006, 0x0110, e.BUS_USB, {e.EV_KEY: [e.BTN_TRIGGER, e.BTN_THUMB, e.BTN_THUMB2, e.BTN_TOP, e.BTN_TOP2, e.BTN_PINKIE, e.BTN_BASE, e.BTN_BASE2, e.BTN_BASE3, e.BTN_BASE4], e.EV_ABS: [(e.ABS_X, AbsInfo(128,0,255,0,0,0)), (e.ABS_Y, AbsInfo(128,0,255,0,0,0)), (e.ABS_HAT0X, HAT), (e.ABS_HAT0Y, HAT)]}),
]
def mk(k): return UInput(k[5], name=k[0], vendor=k[1], product=k[2], version=k[3], bustype=k[4])
def openup():   # the runner's user reads them (these test nodes only)
    for d in glob.glob('/sys/class/input/event*/device/name'):
        if open(d).read().strip().endswith('(test)'):
            n = '/dev/input/' + d.split('/')[4]; os.chmod(n, 0o666)
            for js in glob.glob(os.path.dirname(d) + '/js*'): os.chmod('/dev/input/' + os.path.basename(js), 0o666)
SEL = [int(x) for x in os.environ.get('PADS', '0,1,2,3').split(',')]
pads = [mk(KINDS[n]) for n in SEL]; time.sleep(0.5); openup()
print("made", [p.device.path for p in pads], flush=True)
T = float(sys.argv[1]) if len(sys.argv) > 1 else 30; t0 = time.time(); extra = None; i = 0
while time.time() - t0 < T:
    el = time.time() - t0
    if extra is None and not os.environ.get('NOHOT') and 8 < el < 14: extra = UInput(KINDS[0][5], name="Hot-plugged pad (test)", vendor=0x045e, product=0x028e, version=0x114, bustype=e.BUS_USB); time.sleep(0.3); openup(); print("hot-plug add", flush=True)
    if extra is not None and el >= 14 and extra is not False: extra.close(); extra = False; print("hot-plug remove", flush=True)
    v = 1 if i % 2 == 0 else 0
    for n, p in enumerate(pads):
        b = e.BTN_TRIGGER if SEL[n] == 3 else e.BTN_SOUTH
        p.write(e.EV_KEY, b, v); p.write(e.EV_ABS, e.ABS_X, 255 if (SEL[n] == 3 and v) else (128 if SEL[n] == 3 else (20000 if v else 0))); p.syn()
    if extra: extra.write(e.EV_KEY, e.BTN_EAST, v); extra.syn()
    i += 1; time.sleep(0.4)
for p in pads: p.close()
