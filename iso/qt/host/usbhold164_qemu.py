#!/usr/bin/env python3
# 1.6.4 (docs/plan-1.6.4.md Part 13, items 1 and 2): USB devices held while the screen is locked and a new keyboard
# asked about, on the real kernel in QEMU, with QEMU's USB hot-plug (usb-kbd, usb-storage, usb-mouse on an xHCI bus).
# The kernel is a release's own (vmlinuz: Rudolf OS's 6.18, USB and HID built in); the start is a small BusyBox
# initramfs with /usr/lib/rudolf/usbhold and devplug, mdev as the device manager (as Rudolf OS's /etc/mdev.conf), and
# a shell on the serial port that this script drives, plugging devices in through QEMU's monitor (QMP) between steps.
#   usbhold164_qemu.py VMLINUZ [BUSYBOX]      (BUSYBOX: a static busybox; default /usr/bin/busybox)
# Runs twice: with the PS/2 keyboard (a keyboard working: a new one is asked about) and without any (i8042=off: the
# first keyboard is let in, even while locked). No KVM needed. GPL-2.0-or-later.
import json, os, re, shutil, socket, subprocess, sys, tempfile, time

TOP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
LIB = os.path.join(TOP, 'iso', 'sys', 'root', 'usr', 'lib', 'rudolf')
fails = 0; n = 0

def ok(cond, what):
    global fails, n
    n += 1
    print(('ok   ' if cond else 'FAIL ') + what, flush=True)
    if not cond: fails += 1

INIT = r'''#!/bin/busybox sh
/bin/busybox --install -s /bin
mount -t proc p /proc; mount -t sysfs s /sys; mount -t devtmpfs d /dev
mkdir -p /run/rudolf /persist/etc /tmp /media; : > /run/rudolf/events
stty -echo 2>/dev/null
mdev -s; mdev -d   # (as rudolf-init's dev_mdev: the kernel has no uevent helper, udev's rule runs the same scripts)
/usr/lib/rudolf/usbhold boot
echo @@READY
while read -r l; do sh -c "$l" 2>&1; echo "@@DONE $?"; done
'''
MDEV = '''-$DEVTYPE=usb_device 0:0 660 */usr/lib/rudolf/usbhold plug
-$DEVTYPE=usb_device 0:0 660 */usr/lib/rudolf/devplug
'''

def initramfs(d, bb):
    r = os.path.join(d, 'root')
    for p in ('bin', 'sbin', 'etc', 'proc', 'sys', 'dev', 'usr/lib/rudolf', 'persist/etc', 'run'):
        os.makedirs(os.path.join(r, p), exist_ok=True)
    shutil.copy(bb, os.path.join(r, 'bin', 'busybox')); os.chmod(os.path.join(r, 'bin', 'busybox'), 0o755)
    for s in ('usbhold', 'devplug'):
        shutil.copy(os.path.join(LIB, s), os.path.join(r, 'usr/lib/rudolf', s)); os.chmod(os.path.join(r, 'usr/lib/rudolf', s), 0o755)
    open(os.path.join(r, 'init'), 'w').write(INIT); os.chmod(os.path.join(r, 'init'), 0o755)
    open(os.path.join(r, 'etc', 'mdev.conf'), 'w').write(MDEV)
    out = os.path.join(d, 'init.cpio')
    with open(out, 'wb') as f:   # (newc, written here: no cpio tool needed)
        ino = 1
        def ent(name, mode, data=b''):
            nonlocal ino
            nb = name.encode() + b'\0'
            h = b'070701' + b''.join(b'%08X' % v for v in (ino, mode, 0, 0, 1, 0, len(data), 0, 0, 0, 0, len(nb), 0))
            f.write(h + nb + b'\0' * ((4 - (len(h) + len(nb)) % 4) % 4) + data + b'\0' * ((4 - len(data) % 4) % 4)); ino += 1
        for dp, dn, fn in os.walk(r):
            rel = os.path.relpath(dp, r)
            if rel != '.': ent(rel, 0o040755)
            for x in sorted(fn):
                pth = os.path.join(dp, x); st = os.stat(pth)
                ent(os.path.normpath(os.path.join(rel, x)), 0o100000 | (st.st_mode & 0o7777), open(pth, 'rb').read())
        ent('TRAILER!!!', 0)
    return out

class VM:
    def __init__(self, kernel, initrd, d, ps2, mem=512):   # (mem: 1.6.4 Part 20 item 7's test, btfiles164_q.py, carries more)
        self.qmp_path = os.path.join(d, 'qmp.sock')
        img = os.path.join(d, 'stick.img')
        for x in (img, img + '2'):
            with open(x, 'wb') as f: f.truncate(8 << 20)
        cmd = ['qemu-system-x86_64', '-machine', 'q35' + ('' if ps2 else ',i8042=off'), '-m', str(mem), '-smp', '1',
               '-display', 'none', '-serial', 'stdio', '-monitor', 'none', '-qmp', f'unix:{self.qmp_path},server=on,wait=off',
               '-kernel', kernel, '-initrd', initrd, '-append', 'console=ttyS0 quiet loglevel=0 rdinit=/init panic=-1',
               '-device', 'qemu-xhci,id=xhci', '-drive', f'if=none,id=stick,file={img},format=raw', '-drive', f'if=none,id=stick2,file={img}2,format=raw', '-no-reboot']
        self.p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, bufsize=0)
        self.buf = b''
        self.wait_for(b'@@READY', 240)
        self.q = socket.socket(socket.AF_UNIX); self.q.connect(self.qmp_path); self.qf = self.q.makefile('rwb', buffering=0)
        self.qf.readline(); self.qmp('qmp_capabilities')

    def wait_for(self, pat, t):
        end = time.time() + t
        os.set_blocking(self.p.stdout.fileno(), False)
        while time.time() < end:
            try: c = self.p.stdout.read(65536)
            except BlockingIOError: c = None
            if c: self.buf += c
            i = self.buf.find(pat)
            if i >= 0:
                j = self.buf.find(b'\n', i)
                if j >= 0:
                    out = self.buf[:j + 1]; self.buf = self.buf[j + 1:]; return out.decode(errors='replace')
            if self.p.poll() is not None: break
            subprocess.run(['timeout', '0.1', 'tail', '-f', '/dev/null'])
        raise RuntimeError('timed out waiting for %r; got %r' % (pat, self.buf[-2000:]))

    def sh(self, line, t=60):
        self.p.stdin.write(line.encode() + b'\n')
        out = self.wait_for(b'@@DONE', t)
        body = out[:out.rfind('@@DONE')]
        # the serial line echoes nothing (no terminal), so what comes back is the command's own output
        return body.strip()

    def qmp(self, cmd, **a):
        self.qf.write(json.dumps({'execute': cmd, 'arguments': a}).encode() + b'\n')
        while True:
            m = json.loads(self.qf.readline())
            if 'return' in m or 'error' in m: return m

    def plug(self, dev, id, **more):
        m = self.qmp('device_add', driver=dev, id=id, bus='xhci.0', **more)
        assert 'error' not in m, m

    def unplug(self, id): self.qmp('device_del', id=id)

    def settle(self, s=4): subprocess.run(['timeout', str(s), 'tail', '-f', '/dev/null'])

    def close(self):
        try: self.qmp('quit')
        except Exception: pass
        try: self.p.wait(10)
        except Exception: self.p.kill()

def devs(vm):
    """the USB devices (not the buses): name -> authorized"""
    o = vm.sh('for d in /sys/bus/usb/devices/[0-9]*-*; do case ${d##*/} in *:*) continue;; esac; echo "${d##*/} $(cat $d/authorized) $(cat $d/product 2>/dev/null)"; done')
    r = {}
    for l in o.splitlines():
        p = l.split(' ', 2)
        if len(p) >= 2 and re.match(r'^\d+-[\d.]+$', p[0]): r[p[0]] = (p[1], p[2] if len(p) > 2 else '')
    return r

def by_product(vm, word):
    for k, (a, pr) in devs(vm).items():
        if word.lower() in pr.lower(): return k, a
    return None, None

def js(vm, cmd='/usr/lib/rudolf/usbhold json'):
    o = vm.sh(cmd)
    try: return json.loads(o.splitlines()[-1])
    except Exception: print('  (not JSON: %r)' % o); return {}

def run(kernel, bb, ps2):
    d = tempfile.mkdtemp(prefix='usbhold164-')
    vm = VM(kernel, initramfs(d, bb), d, ps2)
    tag = 'PS/2 keyboard' if ps2 else 'no keyboard'
    try:
        defs = vm.sh('cat /sys/bus/usb/devices/usb*/authorized_default').split()
        ok(len(defs) >= 1 and all(x != '0' for x in defs), f'[{tag}] at start every bus lets devices in ({defs})')
        j = js(vm)
        ok(j.get('keyboard') is ps2, f'[{tag}] a working keyboard is {"seen" if ps2 else "not seen"} ({j.get("keyboard")})')

        # a mouse plugged in before the lock: in, and stays in
        vm.plug('usb-mouse', 'm0'); vm.settle()
        k, a = by_product(vm, 'mouse'); ok(a == '1', f'[{tag}] a mouse plugged in while unlocked is let in ({k} {a})')

        # item 1: locked
        ok(vm.sh('/usr/lib/rudolf/usbhold lock') == 'locked', f'[{tag}] usbhold lock')
        defs = vm.sh('cat /sys/bus/usb/devices/usb*/authorized_default').split()
        ok(defs and all(x == '0' for x in defs), f'[{tag}] while locked every bus holds new devices ({defs})')
        vm.plug('usb-storage', 's1', drive='stick'); vm.settle()
        k, a = by_product(vm, 'storage') if by_product(vm, 'storage')[0] else by_product(vm, 'disk')
        if not k: k, a = [(x, v[0]) for x, v in devs(vm).items() if x != by_product(vm, 'mouse')[0]][0]
        stick = k
        ok(a == '0', f'[{tag}] a USB stick plugged in while locked waits ({k} authorized={a})')
        ok(vm.sh(f'ls /sys/bus/usb/devices/{k}/ | grep -c ":" || true') == '0', f'[{tag}] ... with no interface, so no driver has it')
        ok(vm.sh('ls /sys/block | grep -c "^sd" || true') == '0', f'[{tag}] ... and no disk appears')
        km, am = by_product(vm, 'mouse'); ok(am == '1', f'[{tag}] the mouse already in is untouched ({am})')
        vm.plug('usb-kbd', 'k1'); vm.settle()
        kk, ak = by_product(vm, 'keyboard')
        if ps2:
            ok(ak == '0', f'[{tag}] a keyboard plugged in while locked waits, as a keyboard is working ({kk} {ak})')
        else:
            ok(ak == '1', f'[{tag}] the first keyboard on a computer with none is let in even while locked ({kk} {ak})')
        j = js(vm)
        ok(j.get('locked') is True and any(h.get('dev') == stick for h in j.get('held', [])), f'[{tag}] json: locked, the stick held ({j.get("held")})')
        names = ' '.join(h.get('name', '') for h in j.get('held', []))
        ok('USB drive' in names, f'[{tag}] the held stick is named as a USB drive ({names})')
        ev = vm.sh('cat /run/rudolf/events')
        ok('"a":"held"' in ev, f'[{tag}] an event said a device was held')

        # unlock: let in, with what it was
        o = vm.sh('/usr/lib/rudolf/usbhold unlock')
        try: u = json.loads(o.splitlines()[-1])
        except Exception: u = {}
        ok(u.get('ok') is True and any('USB drive' in x for x in u.get('in', [])), f'[{tag}] unlock lets the stick in and says what it was ({u})')
        if ps2: ok(any('Keyboard' in x for x in u.get('in', [])), f'[{tag}] ... and the keyboard (no desktop asks yet: let in)')
        vm.settle(5)
        ok(dict(devs(vm)).get(stick, ('?',))[0] == '1', f'[{tag}] the stick is in after unlock')
        ok(vm.sh('ls /sys/block | grep -c "^sd" || true') != '0', f'[{tag}] ... and its disk appeared')
        defs = vm.sh('cat /sys/bus/usb/devices/usb*/authorized_default').split()
        ok(defs and all(x != '0' for x in defs), f'[{tag}] after unlock the buses are as they were ({defs})')
        ev = vm.sh('cat /run/rudolf/events')
        ok('dev {"a":"add","t":"usb"' in ev and '"kind":"Keyboard"' in ev, f'[{tag}] devplug announced the let-in keyboard once it had its interfaces')
        ok('"driver":0' not in ev, f'[{tag}] no "no driver" notice for a device that waited')

        # item 2: a desktop that asks
        vm.unplug('k1'); vm.settle(3)
        ok(vm.sh('/usr/lib/rudolf/usbhold asker on') == 'on', f'[{tag}] usbhold asker on')
        defs = vm.sh('cat /sys/bus/usb/devices/usb*/authorized_default').split()
        ok(defs and all(x == '0' for x in defs), f'[{tag}] while a desktop asks, new devices wait for a decision ({defs})')
        vm.plug('usb-mouse', 'm2'); vm.settle()
        m2 = [x for x, v in devs(vm).items() if 'mouse' in v[1].lower() and x != km]
        ok(m2 and devs(vm)[m2[0]][0] == '1', f'[{tag}] a new mouse is let in at once ({m2})')
        vm.sh('rm -f /persist/etc/usb-keyboards')   # (forget the first keyboard, so it is new again)
        vm.plug('usb-kbd', 'k2'); vm.settle()
        kk, ak = by_product(vm, 'keyboard'); j = js(vm)
        if ps2:
            ok(ak == '0' and (j.get('ask') or {}).get('dev') == kk and (j['ask'].get('kind') == 'Keyboard'), f'[{tag}] a new keyboard waits and is asked about ({ak} {j.get("ask")})')
            ok(vm.sh(f'/usr/lib/rudolf/usbhold deny {kk}') == 'not allowed', f'[{tag}] the answer no')
            ok(by_product(vm, 'keyboard')[1] == '0' and js(vm).get('ask') is None, f'[{tag}] ... it stays out, no question left')
            ok(vm.sh(f'/usr/lib/rudolf/usbhold allow {kk}; echo $?').splitlines()[-1] == '2', f'[{tag}] a device not asked about cannot be allowed')
            vm.unplug('k2'); vm.settle(3); vm.plug('usb-kbd', 'k3', serial='RUDOLF-T1'); vm.settle()
            kk, ak = by_product(vm, 'keyboard'); j = js(vm)
            ok(ak == '0' and (j.get('ask') or {}).get('dev') == kk, f'[{tag}] plugged in again, it is asked about again ({kk})')
            ok(vm.sh(f'/usr/lib/rudolf/usbhold allow {kk}') == 'allowed', f'[{tag}] the answer yes')
            vm.settle(3)
            ok(by_product(vm, 'keyboard')[1] == '1', f'[{tag}] ... it is in')
            ok(len(vm.sh('cat /persist/etc/usb-keyboards').splitlines()) == 1, f'[{tag}] ... and kept')
            # (QEMU's own serial numbers name the port, so the same keyboard on another port is another: a serial of its own here)
            vm.unplug('k3'); vm.settle(3); vm.plug('usb-kbd', 'k4', serial='RUDOLF-T1'); vm.settle()
            ok(by_product(vm, 'keyboard')[1] == '1' and js(vm).get('ask') is None, f'[{tag}] a kept keyboard is let in by itself')
            # locked with a desktop that asks: the keyboard held, then asked at unlock; the stick let in
            vm.unplug('k4'); vm.unplug('s1'); vm.settle(3); vm.sh('rm -f /persist/etc/usb-keyboards')
            vm.sh('/usr/lib/rudolf/usbhold lock'); vm.plug('usb-kbd', 'k5'); vm.plug('usb-storage', 's2', drive='stick2'); vm.settle()
            o = vm.sh('/usr/lib/rudolf/usbhold unlock')
            u = json.loads(o.splitlines()[-1])
            ok(any('USB drive' in x for x in u['in']) and any('Keyboard' in x for x in u['asked']), f'[{tag}] locked, then unlocked with a desktop that asks: stick in, keyboard asked ({u})')
            ok(vm.sh('/usr/lib/rudolf/usbhold asker off') == 'off', f'[{tag}] asker off')
            vm.settle(3)
            ok(by_product(vm, 'keyboard')[1] == '1', f'[{tag}] with nobody to ask, the waiting keyboard is let in')
        else:
            ok(ak == '1' and j.get('ask') is None, f'[{tag}] with no keyboard working, a new keyboard is let in, not asked ({ak})')
        vm.sh('/usr/lib/rudolf/usbhold asker off')
        defs = vm.sh('cat /sys/bus/usb/devices/usb*/authorized_default').split()
        ok(defs and all(x != '0' for x in defs), f'[{tag}] nobody asking, unlocked: the buses are as they were ({defs})')
        ok(vm.sh('/usr/lib/rudolf/usbhold allow ../../x; echo $?').splitlines()[-1] == '2', f'[{tag}] a bad device name is refused')
    finally:
        vm.close(); shutil.rmtree(d, ignore_errors=True)

if __name__ == '__main__':
    if len(sys.argv) < 2: print(__doc__ or 'usbhold164_qemu.py VMLINUZ [BUSYBOX]'); sys.exit(2)
    bb = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/busybox'
    run(sys.argv[1], bb, True)
    run(sys.argv[1], bb, False)
    print(f'{n - fails}/{n}'); sys.exit(1 if fails else 0)
