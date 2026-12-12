#!/usr/bin/env python3
# 1.6.4 (docs/plan-1.6.4.md Part 3, item 0): a stand-in for QEMU's virtio-serial port, for the host test of the fprint
# helper's test-only virtual reader (fprint163_t.sh, cases 29-32). A pseudo-terminal in raw mode plays the guest's
# /dev/vportNpM (a character device that gives the bytes as they were written, and holds the writer back while nobody
# reads); DIR/vports/vport0p1/name names it as the kernel's /sys/class/virtio-ports does, DIR/dev/vport0p1 is a link to
# it; and DIR/vhost.sock takes what the host side writes, as QEMU's `-chardev socket,server=on` does: one client at a
# time, everything it writes passed into the port.
#   vport.py DIR [NAME]        (NAME: org.rudolfos.vfinger; prints "ready" once the socket is there)
import os, pty, socket, sys, tty
D = sys.argv[1]; NAME = sys.argv[2] if len(sys.argv) > 2 else 'org.rudolfos.vfinger'
m, s = pty.openpty(); tty.setraw(s)   # (the far end kept open: its raw mode stays while the helper opens and closes it)
os.makedirs(f'{D}/vports/vport0p1', exist_ok=True); os.makedirs(f'{D}/dev', exist_ok=True)
open(f'{D}/vports/vport0p1/name', 'w').write(NAME + '\n')
if os.path.lexists(f'{D}/dev/vport0p1'): os.remove(f'{D}/dev/vport0p1')
os.symlink(os.ttyname(s), f'{D}/dev/vport0p1')
sp = f'{D}/vhost.sock'
if os.path.exists(sp): os.remove(sp)
srv = socket.socket(socket.AF_UNIX); srv.bind(sp); srv.listen(4)
print('ready', flush=True)
while True:
    c, _ = srv.accept()
    while True:
        b = c.recv(65536)
        if not b: break
        while b: b = b[os.write(m, b):]   # (blocks while the port is not read: as QEMU holds the host's bytes until the guest reads)
    c.close()
