#!/usr/bin/env python3
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): files by Bluetooth on the real kernel in QEMU, with real Bluetooth: the release's own kernel
# (vmlinuz) and its own hci_vhci.ko (from modules.sfs), two virtual adapters (BlueZ's btvirt) paired with each other, BlueZ's real
# bluetoothd and obexd, the system bus with the release's policy (dbus-system.conf), and the drives helper and rudolf-obex built as a
# release builds them, put in place by systools/addobex.sh. A file is sent from the first adapter to the second, where the receiving
# (the same computer's, as the adapters are both here) asks about it: so sending and receiving each go through real RFCOMM sockets,
# BlueZ's own service record and its authorization of the connection; and a phone's push comes from a plain RFCOMM socket.
#   btfiles164_q.py VMLINUZ HCI_VHCI.KO [BUSYBOX]   (a static busybox; default /usr/bin/busybox; needs bluez, bluez-obexd, bluez-test-tools,
#                                                   libdbus-1-dev, gcc, python3)
# What it shows that btfiles164_t.sh cannot: the confinement lets through all that real Bluetooth needs (not one refusal in the kernel's
# log), obexd's real sockets work in its own file system, BlueZ hands it the connection. No KVM needed. GPL-2.0-or-later.
import glob, hashlib, os, shutil, subprocess, sys, tempfile, zipfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import usbhold164_qemu as Q
ISO = os.path.join(HERE, '..', '..'); SYS = os.path.join(ISO, 'sys'); ok = Q.ok
INIT = r'''#!/bin/busybox sh
/bin/busybox --install -s /bin
mount -t proc p /proc; mount -t sysfs s /sys; mount -t devtmpfs d /dev; mount -t tmpfs t /run; mount -t tmpfs t /tmp; mount -t tmpfs t /persist; mount -t tmpfs t /home
mkdir -p /run/rudolf /run/dbus /persist/etc/rudolf /persist/var/log /persist/accounts /persist/bluetooth /home/rudolf/Downloads /var/lib /media; ln -s /persist/bluetooth /var/lib/bluetooth; : > /run/rudolf/events
chmod 755 /persist /persist/accounts; chown 1000:1000 /home/rudolf /home/rudolf/Downloads
stty -echo 2>/dev/null
echo @@READY
while read -r l; do sh -c "$l" 2>&1; echo "@@DONE $?"; done
'''
HCI = r'''
import fcntl, socket, struct, sys
s = socket.socket(31, socket.SOCK_RAW, 1)   # (HCI: each adapter's address; page and inquiry scan on, as BlueZ does once something listens)
for i in range(int(sys.argv[1])):
    b = bytearray(struct.pack('H', i) + bytes(90)); fcntl.ioctl(s, 0x800448d3, b, True); print(':'.join('%02X' % x for x in reversed(b[10:16])))
    if len(sys.argv) > 2: fcntl.ioctl(s, 0x400448dd, struct.pack('HHI', i, 0, 3))
'''
SEND = r'''
import os, socket, sys
# (rudolfd's part, as btf_send has it: the files opened by a child that is the account's user, handed to the helper with their names, then E)
a, b = socket.socketpair(socket.AF_UNIX, socket.SOCK_SEQPACKET)
if not os.fork():
    os.setgroups([]); os.setgid(1001); os.setuid(1001)
    for p in sys.argv[3:]: f = os.open(p, os.O_RDONLY); socket.send_fds(a, [os.path.basename(p).encode()], [f]); os.close(f)
    a.send(b'E'); os._exit(0)
os.wait(); os.dup2(b.fileno(), 0); os.execv(sys.argv[1], ['drives', 'bt-send', sys.argv[2]])
'''

def sh(c): subprocess.run(['bash', '-c', c], check=True)
def libs(r, *bins):
    for b in bins:
        for l in subprocess.run(['ldd', b], capture_output=True, text=True).stdout.split('\n'):
            p = l.split('=>')[-1].split('(')[0].strip()
            if p.startswith('/') and os.path.exists(p):
                d = os.path.join(r, p.lstrip('/')); os.makedirs(os.path.dirname(d), exist_ok=True)
                if not os.path.exists(d): shutil.copy(p, d)

def tree(d, bb, vhci):
    r = os.path.join(d, 'root')
    for p in ('bin', 'sbin', 'etc/rudolf', 'etc/bluetooth', 'proc', 'sys', 'dev', 'run', 'tmp', 'persist', 'home', 'var', 'media', 'usr/lib/rudolf/root', 'usr/libexec/bluetooth', 'usr/bin', 'lib64', 'usr/lib/x86_64-linux-gnu', 'usr/lib/python3.12', 'lib'): os.makedirs(os.path.join(r, p), exist_ok=True)
    shutil.copy(bb, os.path.join(r, 'bin', 'busybox')); os.chmod(os.path.join(r, 'bin', 'busybox'), 0o755)
    b = lambda out, src, libs='': sh(f'. {ISO}/systools/hardflags.sh; gcc -O2 $HARD -o {out} {src} {libs}')
    dbg = '-DOBEX_TEST' if os.environ.get('BTQ_DEBUG') else ''   # (BTQ_DEBUG=1: obexd's own log in /tmp/obexd.log, its debug lines too)
    b(f'{d}/rudolf-obex', f'{dbg} {SYS}/rudolf-obex.c', '$(pkg-config --cflags --libs dbus-1)')
    b(f'{r}/usr/lib/rudolf/root/drives', f'{dbg.replace("OBEX", "RR")} {SYS}/rudolf-drives.c')
    open(f'{r}/etc/passwd', 'w').write('root:x:0:0::/:/bin/sh\nrudolf:x:1000:1000::/home/rudolf:/bin/sh\nacct1001:x:1001:1001::/:/bin/sh\n')
    open(f'{r}/etc/group', 'w').write('root:x:0:\nrudolf:x:1000:acct1001\nacct1001:x:1001:\n')
    # what the release's base layer has already (the C library, D-Bus's, GLib's, ICU's); the rest must come from addobex.sh
    sh(f'for l in $(ldd {d}/rudolf-obex /usr/libexec/bluetooth/obexd | awk \'/=>/{{print $3}}\' | sort -u); do case $l in *libical*) ;; *) mkdir -p {r}$(dirname $l); cp -L $l {r}$l;; esac; done')
    o = subprocess.run(['sh', f'{ISO}/systools/addobex.sh', r, f'{d}/rudolf-obex'], capture_output=True, text=True); ok(o.returncode == 0 and 'KB' in o.stdout, 'addobex.sh: ' + (o.stdout + o.stderr).strip())
    for x in ('/usr/bin/dbus-daemon', '/usr/libexec/bluetooth/bluetoothd', '/usr/bin/btvirt', '/usr/bin/python3.12'): shutil.copy(x, r + x)
    libs(r, f'{d}/rudolf-obex', '/usr/libexec/bluetooth/obexd', '/usr/bin/dbus-daemon', '/usr/libexec/bluetooth/bluetoothd', '/usr/bin/python3.12', f'{r}/usr/lib/rudolf/root/drives')
    shutil.copy('/lib64/ld-linux-x86-64.so.2', f'{r}/lib64/'); shutil.copy('/etc/ld.so.cache', f'{r}/etc/')   # (the loader finds the multiarch folders by it, as on Rudolf OS)
    shutil.copytree('/usr/lib/python3.12/lib-dynload', f'{r}/usr/lib/python3.12/lib-dynload')
    with zipfile.ZipFile(f'{r}/usr/lib/python312.zip', 'w', zipfile.ZIP_DEFLATED) as z:   # (the standard library, as Python finds it by itself)
        for p in glob.glob('/usr/lib/python3.12/**/*.py', recursive=True):
            rel = os.path.relpath(p, '/usr/lib/python3.12')
            if not rel.split('/')[0] in ('test', 'idlelib', 'tkinter', 'turtledemo', 'ensurepip', 'site-packages', 'dist-packages', 'lib2to3', 'pydoc_data'): z.write(p, rel)
    shutil.copy(os.path.join(SYS, 'root/etc/rudolf/dbus-system.conf'), f'{r}/etc/rudolf/'); shutil.copy(os.path.join(SYS, 'root/etc/bluetooth/main.conf'), f'{r}/etc/bluetooth/')
    shutil.copy(vhci, f'{r}/hci_vhci.ko'); shutil.copy(os.path.join(HERE, 'fixtures/obexpeer.py'), f'{r}/obexpeer.py')
    open(f'{r}/hci.py', 'w').write(HCI); open(f'{r}/send.py', 'w').write(SEND)
    open(os.path.join(r, 'init'), 'w').write(INIT); os.chmod(os.path.join(r, 'init'), 0o755)
    return r

def main(kernel, vhci, bb):
    d = tempfile.mkdtemp(prefix='btfiles164-'); r = tree(d, bb, vhci)
    big = os.urandom(700_001); open(f'{r}/photo.jpg', 'wb').write(big); sha = hashlib.sha256(big).hexdigest()
    vm = Q.VM(kernel, __import__('phone164_q').cpio(r, os.path.join(d, 'i.cpio')), d, True, mem=1536)
    D = '/usr/lib/rudolf/root/drives' if not os.environ.get('BTQ_DEBUG') else 'env RR_TEST_OBEXLOG=/tmp/obexd.log OBEX_TEST_DEBUG=1 /usr/lib/rudolf/root/drives'; py = 'python3.12'
    get = lambda: vm.sh('cat /run/rudolf/btfiles/t-* 2>/dev/null | tr "\\n" " "')
    def wait(st, n=60):
        return vm.sh(f'n=0; until grep -qs \'"state":"{st}"\' /run/rudolf/btfiles/t-*; do n=$((n+1)); [ $n -gt {n} ] && break; sleep 1; done; cat /run/rudolf/btfiles/t-* 2>/dev/null', n + 60)
    try:
        o = vm.sh('insmod /hci_vhci.ko && echo loaded; dmesg | grep -i "module verification\\|signature" | tail -2'); ok('loaded' in o, f'the release\'s own hci_vhci.ko is taken by its kernel ({o})')
        vm.sh('btvirt -l2 >/tmp/btvirt.log 2>&1 &'); vm.settle(3)
        a = vm.sh(f'{py} /hci.py 2').split(); ok(len(a) == 2 and all(len(x) == 17 for x in a), f'two virtual adapters: {a}')
        A, B = a; key = '5A1E0C0FFEE0DECAFBAD0123456789AB'
        for me, peer, nm in ((A, B, 'Phone B'), (B, A, 'Computer A')):
            vm.sh(f'mkdir -p /persist/bluetooth/{me}/{peer}; printf "[General]\\nName={nm}\\nClass=0x5a020c\\nServices=00001105-0000-1000-8000-00805f9b34fb;\\nTrusted=true\\n\\n[LinkKey]\\nKey={key}\\nType=4\\nPINLength=0\\n" > /persist/bluetooth/{me}/{peer}/info; chmod -R 700 /persist/bluetooth')
        vm.sh('dbus-daemon --config-file=/etc/rudolf/dbus-system.conf --fork --nopidfile; sleep 1; (/usr/libexec/bluetooth/bluetoothd -n -f /etc/bluetooth/main.conf > /tmp/bluetoothd.log 2>&1 &); sleep 4; : > /run/rudolf/bt-up')
        vm.sh(f'{py} /hci.py 2 scan')
        vm.sh('mkdir -p /persist/accounts/uAnn/Downloads /persist/accounts/uAnn/Pictures; echo "uAnn 1001" > /persist/etc/rudolf/account-users; chown -R 1001:1001 /persist/accounts/uAnn; chmod 700 /persist/accounts/uAnn; echo uAnn > /run/rudolf/home-session')
        o = vm.sh(f'{D} bt-files; echo "rc $?"; sleep 6; cat /run/rudolf/btfiles/recv.state; ps | grep -c "[o]bexd -n"'); ok('rc 0' in o and '"on":true' in o and o.strip().endswith('1'), f'Ann signed in: obexd runs, offers BlueZ its service ({o})')
        o = vm.sh(f'{D} bt-devices'); ok(f'"mac":"{B}","name":"Phone B","takes":true' in o, f'the paired devices: {o}')
        # a phone's push, from a plain RFCOMM socket on the second adapter
        vm.sh(f'({py} /obexpeer.py push /tmp "IMG 1.jpg" /photo.jpg bt={B},{A},9 > /tmp/p1 2>&1 &)')
        s = wait('asking'); ok('"state":"asking"' in s and f'"mac":"{B}"' in s and '"name":"IMG 1.jpg"' in s and '"size":700001' in s, f'a push by real Bluetooth: asked about, the device known by its address ({s})')
        if '"id":"' not in s: print(vm.sh('cat /tmp/p1; grep -v "mimetype\\|Plugin\\|Ignoring\\|_init\\|registered\\|loaded" /tmp/obexd.log | tail -40; ls -la /run/rudolf/btfiles; cat /run/rudolf/health.log')); raise SystemExit(1)
        i = s.split('"id":"')[1][:8]; vm.sh(f'{D} bt-answer {i} yes'); s = wait('done', 90)
        o = vm.sh('sha256sum "/persist/accounts/uAnn/Downloads/IMG 1.jpg"; stat -c %U "/persist/accounts/uAnn/Downloads/IMG 1.jpg"; cat /tmp/p1')
        ok(sha in o and 'acct1001' in o and 'put a0' in o, f'yes: whole in Ann\'s Downloads, hers ({s} {o})')
        # sent from the first adapter to the second: there the receiving asks about it
        vm.sh('cp /photo.jpg /persist/accounts/uAnn/Pictures/sent.jpg; chown 1001 /persist/accounts/uAnn/Pictures/sent.jpg; chmod 600 /persist/accounts/uAnn/Pictures/sent.jpg; rm -f /run/rudolf/btfiles/t-*')
        o = vm.sh(f'{D.replace("/usr/lib/rudolf/root/drives", "")} {py} /send.py /usr/lib/rudolf/root/drives {B} /persist/accounts/uAnn/Pictures/sent.jpg', 60); ok(len(o.strip()) == 8, f'bt-send: its number {o}')
        s = wait('asking', 120); ok('"dir":"in"' in s and f'"mac":"{A}"' in s and '"name":"sent.jpg"' in s, f'...found by its service record and connected over RFCOMM: the other side asks ({s})')
        i = [x for x in s.split('{') if '"dir":"in"' in x][0].split('"id":"')[1][:8]; vm.sh(f'{D} bt-answer {i} yes')
        s = vm.sh('n=0; until [ "$(grep -ls \'"state":"done"\' /run/rudolf/btfiles/t-* | wc -l)" = 2 ]; do n=$((n+1)); [ $n -gt 120 ] && break; sleep 1; done; cat /run/rudolf/btfiles/t-*', 200)
        o = vm.sh('sha256sum /persist/accounts/uAnn/Downloads/sent.jpg; ls -A /persist/accounts/uAnn/.rudolf-bt 2>&1')
        ok(s.count('"state":"done"') == 2 and sha in o and 'out-' not in o, f'sent and taken, the same bytes, nothing left of the copy ({s} {o})')
        o = vm.sh(f'{D} bt-files off; sleep 2; ps | grep -c "[o]bexd -n"; {D} bt-files on; sleep 6; ps | grep -c "[o]bexd -n"'); ok(o.split()[-2:] == ['0', '1'], f'turned off and on ({o})')
        o = vm.sh('dmesg | grep -i "type=1326\\|segfault\\|landlock\\|obex" | head -9; grep -i "denied\\|rejected" /tmp/bluetoothd.log | head -3')
        ok('type=1326' not in o and 'segfault' not in o and 'denied' not in o.lower(), f'the confinement and the bus policy refused nothing real Bluetooth needs ({o})')
    finally:
        try: print(vm.sh('tail -5 /run/rudolf/health.log; tail -5 /tmp/bluetoothd.log', 20))
        except Exception: pass
        vm.close(); shutil.rmtree(d, ignore_errors=True)
    print(f'btfiles164_q: {Q.n - Q.fails}/{Q.n}'); return 1 if Q.fails else 0

if __name__ == '__main__':
    if len(sys.argv) < 3: print('usage: btfiles164_q.py VMLINUZ HCI_VHCI.KO [BUSYBOX]'); sys.exit(2)
    sys.exit(main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else '/usr/bin/busybox'))
