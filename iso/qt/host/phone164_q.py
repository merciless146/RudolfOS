#!/usr/bin/env python3
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 6): a phone by USB on the real kernel in QEMU, with QEMU's own MTP device (usb-mtp) plugged
# in and out: the real rudolf-phonefs (built as a release builds it, put in place by systools/addphone.sh), the real libmtp, libusb
# and libgphoto2, the real drives helper, devplug and usbhold. The kernel is a release's own (vmlinuz: Rudolf OS's 6.18). The start is a small
# BusyBox initramfs with a shell on the serial port, as usbhold164_qemu.py, whose VM this uses.
#   phone164_q.py VMLINUZ [BUSYBOX]      (a static busybox; default /usr/bin/busybox; needs libmtp-dev, libgphoto2-dev, libfuse3-dev, gcc)
# What it shows that phone164_t.sh cannot: the confinement lets everything through that a real device needs (not one refusal in the
# kernel's log), addphone.sh puts in all that is needed, a phone plugged in while locked waits. No KVM needed. GPL-2.0-or-later.
import hashlib, json, os, re, shutil, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import usbhold164_qemu as Q
ISO = os.path.join(HERE, '..', '..'); SYS = os.path.join(ISO, 'sys'); ok = Q.ok
INIT = Q.INIT.replace('/persist/etc /tmp', '/persist/etc/rudolf /tmp').replace('mount -t devtmpfs d /dev\n', 'mount -t devtmpfs d /dev; mount -t tmpfs t /persist; mkdir -p /persist/etc /persist/var/log; chmod 755 /persist\n')

def sh(c): subprocess.run(['bash', '-c', c], check=True)

def tree(d, bb):
    r = os.path.join(d, 'root')
    for p in ('bin', 'sbin', 'etc', 'proc', 'sys', 'dev', 'usr/lib/rudolf/root', 'usr/lib/x86_64-linux-gnu', 'persist', 'run', 'media', 'lib64', 'lib'): os.makedirs(os.path.join(r, p), exist_ok=True)
    shutil.copy(bb, os.path.join(r, 'bin', 'busybox')); os.chmod(os.path.join(r, 'bin', 'busybox'), 0o755)
    for s in ('usbhold', 'devplug'):
        shutil.copy(os.path.join(Q.LIB, s), os.path.join(r, 'usr/lib/rudolf', s)); os.chmod(os.path.join(r, 'usr/lib/rudolf', s), 0o755)
    b = lambda out, src, libs='': sh(f'. {ISO}/systools/hardflags.sh; gcc -O2 $HARD -o {out} {src} {libs}')
    b(f'{d}/phonefs', f'{SYS}/rudolf-phonefs.c', '$(pkg-config --cflags --libs libmtp libgphoto2 fuse3) -ldl -lpthread')
    b(f'{r}/usr/lib/rudolf/root/drives', f'{SYS}/rudolf-drives.c')
    # (the same device taken as a camera: the helper built with the rule that tells MTP from PTP left out, so libgphoto2 talks to it)
    os.makedirs(f'{d}/ptp'); sh(f'cp {SYS}/*.h {SYS}/rudolf-drives*.c {SYS}/rudolf-drives*.inc {d}/ptp/; sed -i \'s/strstr(b, "MTP")/strstr(b, "no such")/\' {d}/ptp/rudolf-phone.h')
    b(f'{r}/usr/lib/rudolf/root/drives-ptp', f'{d}/ptp/rudolf-drives.c')
    open(f'{r}/etc/passwd', 'w').write('root:x:0:0::/:/bin/sh\nrudolf:x:1000:1000::/:/bin/sh\nacct1001:x:1001:1001::/:/bin/sh\nacct1002:x:1002:1002::/:/bin/sh\n')
    open(f'{r}/etc/group', 'w').write('root:x:0:\nrudolf:x:1000:\nacct1001:x:1001:\nacct1002:x:1002:\n')
    # what the release's base layer has already (the C library, GLib's and GnuPG's); the rest must come from addphone.sh
    sh(f'for l in $(ldd {d}/phonefs /usr/lib/x86_64-linux-gnu/libgphoto2/*/ptp2.so | awk \'/=>/{{print $3}}\' | sort -u); do case $l in *libmtp*|*libgphoto2*|*libexif*) ;; *) cp -L $l {r}/usr/lib/x86_64-linux-gnu/;; esac; done; cp -L /usr/lib/x86_64-linux-gnu/libgcc_s.so.1 {r}/usr/lib/x86_64-linux-gnu/; cp -L /lib64/ld-linux-x86-64.so.2 {r}/lib64/')
    o = subprocess.run(['sh', f'{ISO}/systools/addphone.sh', r, f'{d}/phonefs'], capture_output=True, text=True); ok(o.returncode == 0 and 'KB' in o.stdout, 'addphone.sh: ' + (o.stdout + o.stderr).strip())
    open(os.path.join(r, 'init'), 'w').write(INIT); os.chmod(os.path.join(r, 'init'), 0o755); open(os.path.join(r, 'etc', 'mdev.conf'), 'w').write(Q.MDEV)
    return r

def cpio(r, out):
    with open(out, 'wb') as f:
        ino = [1]
        def ent(name, mode, data=b''):
            nb = name.encode() + b'\0'; h = b'070701' + b''.join(b'%08X' % v for v in (ino[0], mode, 0, 0, 1, 0, len(data), 0, 0, 0, 0, len(nb), 0)); ino[0] += 1
            f.write(h + nb + b'\0' * ((4 - (len(h) + len(nb)) % 4) % 4) + data + b'\0' * ((4 - len(data) % 4) % 4))
        for dp, dn, fn in os.walk(r):
            rel = os.path.relpath(dp, r)
            if rel != '.': ent(rel, 0o040755)
            for x in sorted(fn):
                p = os.path.join(dp, x); ent(os.path.normpath(os.path.join(rel, x)), 0o100000 | (os.stat(p).st_mode & 0o7777), open(p, 'rb').read())
        ent('TRAILER!!!', 0)
    return out

def main(kernel, bb):
    d = tempfile.mkdtemp(prefix='phone164-'); r = tree(d, bb)
    ph = os.path.join(d, 'phone'); os.makedirs(f'{ph}/DCIM/Camera'); big = os.urandom(9_000_001); open(f'{ph}/DCIM/Camera/IMG_1.jpg', 'wb').write(big)
    open(f'{ph}/Notes.txt', 'w').write('hello\n'); sha = hashlib.sha256(big).hexdigest()
    vm = Q.VM(kernel, cpio(r, os.path.join(d, 'i.cpio')), d, True)
    wait = lambda st, n=30: vm.sh(f'n=0; until grep -q \'"state":"{st}"\' /run/rudolf/phones/*.state 2>/dev/null; do n=$((n+1)); [ $n -gt {n} ] && break; sleep 1; done; cat /run/rudolf/phones/*.state', n + 60)
    D = '/usr/lib/rudolf/root/drives'; as1 = lambda c, t=90: vm.sh("su acct1001 -s /bin/sh -c '" + c + "'", t)
    num = lambda: vm.sh('for x in /sys/bus/usb/devices/*; do grep -qs MTP $x/*:*/interface && printf "%03d-%03d\\n" $(cat $x/busnum) $(cat $x/devnum); done').strip()
    try:
        vm.sh('dmesg -n 1; mkdir -p /persist/etc/rudolf /persist/accounts/uAnn; echo "uAnn 1001" > /persist/etc/rudolf/account-users; chown 1001:1001 /persist/accounts/uAnn; chmod 700 /persist/accounts/uAnn; echo uAnn > /run/rudolf/home-session')
        # plugged in while the screen is locked: it waits whole; let in at the unlock
        vm.sh('/usr/lib/rudolf/usbhold lock'); vm.plug('usb-mtp', 'p1', rootdir=ph, readonly=False); vm.settle()
        ok(num() == '', 'plugged in while the screen is locked: no phone yet (it waits, with no interfaces)')
        vm.sh('/usr/lib/rudolf/usbhold unlock'); vm.settle(5); n = num(); ok(re.match(r'^\d{3}-\d{3}$', n) is not None, f'let in at the unlock: {n}')
        o = vm.sh(f'{D} phone-open {n}; echo "rc $?"; cat /run/rudolf/phones/{n}; ls /media'); ok('rc 0' in o and '"how":"mtp"' in o and 'phone-' in o, f'opened ({o})')
        s = wait('ready'); ok('"state":"ready"' in s and '"write":true' in s, f'ready: {s}')
        m = vm.sh('echo /media/phone-*').strip()
        o = as1(f'cd {m}/*/ && find . | sort; ls -l DCIM/Camera; sha256sum DCIM/Camera/IMG_1.jpg; cat Notes.txt')
        ok(sha in o and 'hello' in o and 'Notes.txt' in o and '9000001' in o, f'libmtp: listed, its picture read whole and the same ({o})')
        o = vm.sh(f'ls {m} 2>&1; su acct1002 -s /bin/sh -c "ls {m}" 2>&1; grep rudolf-phone /proc/mounts'); ok(o.lower().count('permission denied') == 2 and 'allow_other' not in o, f'not root\'s nor another account\'s to see ({o})')
        o = as1(f'cd {m}/*/ && mkdir New && cp DCIM/Camera/IMG_1.jpg New/copy.jpg && echo one > New/note.txt && echo two > New/note.txt && cat New/note.txt && sha256sum New/copy.jpg && rmdir New; echo "rmdir $?"; rm New/copy.jpg && mv New/note.txt moved.txt; ls New | wc -l; mkdir Empty && rmdir Empty; echo "end $?"', 180)
        # (New itself is left, and maybe the NAME.rudolf-new it was sent beside: QEMU knows of a file it was sent, and its number, only once
        #  its own watch of the folder says so, a moment later, and cannot rename: what a phone does at once, phone164_t.sh's 13 to 18 check)
        here = sorted(x for x in os.listdir(ph)); ok(set(os.listdir(f'{ph}/New')) <= {'note.txt.rudolf-new'} and sha in o and 'two' in o and 'rmdir 1' in o and 'end 0' in o and here == sorted(['DCIM', 'New', 'Notes.txt', 'moved.txt']) and open(f'{ph}/moved.txt').read() == 'two\n', f'written to: a folder, a copy of 9 MB, a file over another, moved out, deleted ({o}; on the phone: {here}, in New: {os.listdir(ph + "/New")})')
        o = vm.sh(f'{D} phone-close {n}; echo "rc $?"; ls /media /run/rudolf/phones; ps | grep -c "[r]udolf-phonefs"; stat -c %u /dev/bus/usb/{n[:3]}/{n[4:]}'); ok('rc 0' in o and 'phone-' not in o and o.split()[-2:] == ['0', '0'], f'closed: unmounted, its program ended, its node given back ({o})')
        # the same device as a camera: libgphoto2
        vm.sh(f'{D}-ptp phone-open {n}'); s = wait('ready'); m = vm.sh('echo /media/phone-*').strip()
        o = as1(f'cd {m}/*/ && find . | sort; sha256sum DCIM/Camera/IMG_1.jpg; cat moved.txt', 180); ok('"state":"ready"' in s and sha in o and 'two' in o, f'as a camera, through libgphoto2 over USB: ready, listed and read ({s} {o})')
        o = vm.sh(f'{D} phone-close {n}; echo "rc $?"'); ok('rc 0' in o, f'closed again ({o})')
        # the cable pulled out while it is read; a sign-out
        vm.sh(f'{D} phone-open {n}'); wait('ready'); m = vm.sh('echo /media/phone-*').strip()
        vm.sh(f'(su acct1001 -s /bin/sh -c "cat {m}/*/DCIM/Camera/IMG_1.jpg {m}/*/DCIM/Camera/IMG_1.jpg {m}/*/DCIM/Camera/IMG_1.jpg >/dev/null; echo ended" > /tmp/o 2>&1) &'); vm.unplug('p1'); vm.settle(8)
        o = vm.sh('cat /tmp/o; echo "left $(ls /media | grep -c phone) $(ls /run/rudolf/phones | wc -l) $(ps | grep -c "[r]udolf-phonefs")"; tail -3 /run/rudolf/events'); ok('ended' in o and 'left 0 0 0' in o and '"a":"remove"' in o, f'unplugged in use: the reader ends, nothing of it left ({o})')
        o = vm.sh('dmesg | grep -i "type=1326\\|landlock\\|segfault\\|phonefs" | head -9; echo "log $(dmesg | wc -l)"'); ok('type=1326' not in o and 'segfault' not in o, f'the confinement refused nothing a real device needs ({o})')
        o = vm.sh('/bin/setuidgid acct1001 true 2>/dev/null; su nobody true 2>/dev/null; echo "x:x:955:955::/:/bin/sh" >> /etc/passwd; su x -s /bin/sh -c "/usr/lib/rudolf/rudolf-phonefs confine-test 001 002" </dev/null'); ok(o.count(':') >= 15 and 'ALLOWED' not in o and 'landlock 0' not in o, f'...and everything else: {o}')
    finally: vm.close(); shutil.rmtree(d, ignore_errors=True)
    print(f'phone164_q: {Q.n - Q.fails}/{Q.n}'); return 1 if Q.fails else 0

if __name__ == '__main__':
    if len(sys.argv) < 2: print('usage: phone164_q.py VMLINUZ [BUSYBOX]'); sys.exit(2)
    sys.exit(main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/busybox'))
