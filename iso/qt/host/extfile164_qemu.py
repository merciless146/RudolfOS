#!/usr/bin/env python3
# 1.6.4 (docs/plan-1.6.4.md Part 2): a system extension from a file, on a release's own kernel, in QEMU. The kernel (vmlinuz:
# Rudolf OS's 6.18) starts a small BusyBox initramfs that stands in for the base: rpk (built static here from sys/rpk.c),
# the real /usr/lib/rudolf/sysext, a base ABI, /usr/bin/rudolf-settings, and in /etc/rudolf/rpk-keys a THROWAWAY key made
# here standing in for the release key (never Rudolf OS's). The data partition is a real ext4 drive (virtio) kept between
# starts, holding /persist/pkg and the extension files signed here. Each start runs "sysext assemble" first, as rudolf-init
# does before udev: the kernel's own squashfs, loop devices and overlayfs lay the extensions over /usr and /lib/firmware.
#   start 1: rpk sysext-look and rpk ext add from a file (the good one; one signed by another key, one byte changed, another
#            base, another kernel, one replacing /usr/bin/rudolf-settings: refused, nothing written); no --yes from a
#            script: nothing installed; --yes: installed;
#   start 2: in use (its program runs, its firmware file is there, /usr read-only, its start script ran, Settings' list);
#            a second one installed; the first one's stored file then damaged;
#   start 3: the damaged one left out, the computer started with the other; then a start with rudolf.noext=1 (the boot
#            entry Start without system extensions): none used;
#   start 5: both removed in start 4: nothing laid over.
#   extfile164_qemu.py VMLINUZ   (busybox-static, mksquashfs, mke2fs, python3's cryptography; no KVM needed)
# GPL-2.0-or-later.
import os, shutil, struct, subprocess, sys, tempfile, time, json

TOP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
ISO = os.path.join(TOP, 'iso'); TOOL = os.path.join(ISO, 'pkgtools', 'rpk-tool.py'); SXSH = os.path.join(ISO, 'sys', 'root', 'usr', 'lib', 'rudolf', 'sysext')
ABI = 'fedcba9876543210' * 4
fails = 0; n = 0
def ok(cond, what, more=''):
    global fails, n
    n += 1
    print(('ok   ' if cond else 'FAIL ') + what + ('' if cond or not more else ' - ' + str(more)[:1500]), flush=True)
    if not cond: fails += 1

INIT = r'''#!/bin/busybox sh
/bin/busybox --install -s /bin
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
mount -t proc p /proc; mount -t sysfs s /sys; mount -t devtmpfs d /dev; mkdir -p /tmp /run/rudolf /persist
mount -t ext4 /dev/vda /persist && touch /run/rudolf/persistent
# as rudolf-init: the extensions laid over before anything else (RPK_ROOT=/persist/pkg /usr/lib/rudolf/sysext assemble)
RPK_ROOT=/persist/pkg /usr/lib/rudolf/sysext assemble > /tmp/assemble.out 2>&1
stty -echo 2>/dev/null
echo @@READY
while read -r l; do sh -c "$l" 2>&1; echo "@@DONE $?"; done
'''
HEALTH = '#!/bin/sh\n[ "$1" = --health ] && shift\nmkdir -p /persist/var/log; echo "$*" >> /persist/var/log/health.log\n'

def cpio(root, out):
    with open(out, 'wb') as f:
        ino = 1
        def ent(name, mode, data=b''):
            nonlocal ino
            nb = name.encode() + b'\0'
            h = b'070701' + b''.join(b'%08X' % v for v in (ino, mode, 0, 0, 1, 0, len(data), 0, 0, 0, 0, len(nb), 0))
            f.write(h + nb + b'\0' * ((4 - (len(h) + len(nb)) % 4) % 4) + data + b'\0' * ((4 - len(data) % 4) % 4)); ino += 1
        for dp, dn, fn in os.walk(root):
            rel = os.path.relpath(dp, root)
            if rel != '.': ent(rel, 0o040755)
            for x in sorted(fn):
                p = os.path.join(dp, x); st = os.lstat(p)
                ent(os.path.normpath(os.path.join(rel, x)), 0o100000 | (st.st_mode & 0o7777), open(p, 'rb').read())
        ent('TRAILER!!!', 0)

def run(*a, **k): return subprocess.run(list(a), check=True, capture_output=True, **k)

def kernel_release(path):
    b = open(path, 'rb').read(0x10000)
    off = struct.unpack_from('<H', b, 0x20e)[0] + 0x200
    return b[off:off + 200].split(b' ')[0].decode()

def main():
    if len(sys.argv) < 2: print('usage: extfile164_qemu.py VMLINUZ'); return 2
    kernel = os.path.abspath(sys.argv[1])
    for t in ('qemu-system-x86_64', 'mksquashfs', 'mke2fs'):
        if not shutil.which(t): print('SKIP: %s is needed' % t); return 0
    bb = shutil.which('busybox')
    if not bb or 'statically linked' not in run('file', '-L', bb).stdout.decode(): print('SKIP: a static busybox is needed (busybox-static)'); return 0
    kv = kernel_release(kernel); print('kernel', kv, flush=True)
    with tempfile.TemporaryDirectory() as d:
        r = os.path.join(d, 'root')
        for x in ('bin', 'usr/bin', 'usr/lib/rudolf', 'usr/share/rudolf', 'lib/firmware', 'lib/modules/' + kv, 'etc/rudolf', 'proc', 'sys', 'dev', 'run', 'tmp'):
            os.makedirs(os.path.join(r, x), exist_ok=True)
        shutil.copy(bb, os.path.join(r, 'bin', 'busybox'))
        run('gcc', '-O2', '-static', '-o', os.path.join(r, 'usr/bin/rpk'), os.path.join(ISO, 'sys', 'rpk.c'), '-lcrypto', '-lpthread')
        shutil.copy(SXSH, os.path.join(r, 'usr/lib/rudolf/sysext')); os.chmod(os.path.join(r, 'usr/lib/rudolf/sysext'), 0o755)
        open(os.path.join(r, 'usr/share/rudolf/base-abi'), 'w').write(ABI + '\n')
        open(os.path.join(r, 'usr/bin/rudolf-settings'), 'w').write('#!/bin/sh\necho the base settings\n'); os.chmod(os.path.join(r, 'usr/bin/rudolf-settings'), 0o755)
        open(os.path.join(r, 'usr/bin/rudolfd'), 'w').write(HEALTH); os.chmod(os.path.join(r, 'usr/bin/rudolfd'), 0o755)
        open(os.path.join(r, 'init'), 'w').write(INIT); os.chmod(os.path.join(r, 'init'), 0o755)
        # (Ubuntu's busybox-static has no mountpoint, which sysext uses: Rudolf OS's system has util-linux's)
        open(os.path.join(r, 'usr/bin/mountpoint'), 'w').write('#!/bin/sh\n[ "$1" = -q ] && shift\nd=$(cd "$1" 2>/dev/null && pwd -P) || exit 1\nawk -v d="$d" \'$2==d{f=1} END{exit !f}\' /proc/mounts\n')
        os.chmod(os.path.join(r, 'usr/bin/mountpoint'), 0o755)
        keys = {}
        for k in ('test', 'stranger'):
            kd = os.path.join(d, k); run('python3', TOOL, 'keygen', kd); keys[k] = kd
        open(os.path.join(r, 'etc/rudolf/rpk-keys'), 'w').write(open(os.path.join(keys['test'], 'rpk-signing.pub')).read())   # THROWAWAY, for this check only
        cpio(r, os.path.join(d, 'init.cpio'))
        # the extensions, signed here
        files = os.path.join(d, 'data', 'files'); os.makedirs(files); os.makedirs(os.path.join(d, 'data', 'pkg'))
        def mk(name, ver, key='test', extra='', fl=None, kind='sysext'):
            p = os.path.join(d, 'p', name + '-' + ver); os.makedirs(p)
            info = 'name = %s\nversion = %s\nkind = %s\ntitle = %s\nsummary = check\nlicense = MIT\n' % (name, ver, kind, name)
            if 'base =' not in extra: info += 'base = %s\n' % ABI
            open(os.path.join(p, 'PKGINFO'), 'w').write(info + extra)
            for f, c in (fl or {}).items():
                os.makedirs(os.path.dirname(os.path.join(p, f)), exist_ok=True); open(os.path.join(p, f), 'w').write(c)
                if f.startswith('usr/bin/') or f.endswith('.start'): os.chmod(os.path.join(p, f), 0o755)
            out = os.path.join(files, name + '.rpk'); run('python3', TOOL, 'build', p, out, '--key', os.path.join(keys[key], 'rpk-signing.key')); return out
        mk('hello', '1.0', extra='kernel = %s\n' % kv, fl={'usr/bin/hello-ext': '#!/bin/sh\necho hello from an extension\n', 'lib/firmware/hello-ext.bin': 'firmware\n',
            'usr/lib/rudolf/ext.d/hello.start': '#!/bin/sh\necho started > /run/rudolf/hello.started\n'})
        mk('second', '2.0', fl={'usr/bin/second-tool': '#!/bin/sh\necho second\n'})
        mk('stranger', '1.0', key='stranger', fl={'usr/bin/stranger': 'x\n'})
        mk('otherbase', '1.0', extra='base = %s\n' % ('0' * 64), fl={'usr/bin/otherbase': 'x\n'})
        mk('oldkernel', '1.0', extra='kernel = 6.1.0-old\n', fl={'lib/modules/6.1.0-old/extra/x.ko': 'ko\n'})
        mk('replacer', '1.0', fl={'usr/bin/rudolf-settings': '#!/bin/sh\necho not the base\n'})
        b = bytearray(open(os.path.join(files, 'hello.rpk'), 'rb').read()); b[len(b) // 3] ^= 1; open(os.path.join(files, 'tampered.rpk'), 'wb').write(b)
        disk = os.path.join(d, 'persist.img'); run('mke2fs', '-q', '-t', 'ext4', '-d', os.path.join(d, 'data'), disk, '64M')

        def start(append_extra=''):
            cmd = ['qemu-system-x86_64', '-machine', 'q35', '-m', '512', '-smp', '1', '-display', 'none', '-serial', 'stdio', '-monitor', 'none',
                   '-drive', f'if=virtio,format=raw,file={disk}', '-kernel', kernel, '-initrd', os.path.join(d, 'init.cpio'),
                   '-append', 'console=ttyS0 quiet loglevel=0 rdinit=/init panic=-1 ' + append_extra, '-no-reboot']
            p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, bufsize=0)
            st = {'buf': b''}
            def wait_for(pat, t):
                end = time.time() + t; os.set_blocking(p.stdout.fileno(), False)
                while time.time() < end:
                    try: ch = p.stdout.read(65536)
                    except BlockingIOError: ch = None
                    if ch: st['buf'] += ch
                    i = st['buf'].find(pat)
                    if i >= 0:
                        j = st['buf'].find(b'\n', i)
                        if j >= 0: o = st['buf'][:j + 1]; st['buf'] = st['buf'][j + 1:]; return o.decode(errors='replace')
                    if p.poll() is not None: break
                    subprocess.run(['timeout', '0.2', 'tail', '-f', '/dev/null'])
                raise RuntimeError('timed out waiting for %r; got %r' % (pat, st['buf'][-3000:]))
            def sh(line, t=180):
                p.stdin.write(line.encode() + b'\n'); o = wait_for(b'@@DONE', t); i = o.rfind('@@DONE')
                return o[:i].strip(), int(o[i + 7:].split()[0])
            def stop():
                try: sh('sync; umount /persist', 60)
                except Exception: pass
                try: p.stdin.write(b'poweroff -f\n')
                except Exception: pass
                try: p.wait(60)
                except Exception: p.kill()
            wait_for(b'@@READY', 900)
            return sh, stop
        F = '/persist/files/'
        def written(sh):
            o, _ = sh('ls /persist/pkg/db/*.info /persist/pkg/store/*.rpk 2>/dev/null | wc -l'); return o.strip()
        # start 1
        sh, stop = start()
        try:
            o, rc = sh('rpk sysext-look %shello.rpk 2>/dev/null' % F)
            try: j = json.loads(o)
            except Exception: j = {}
            ok(rc == 0 and j.get('name') == 'hello' and j.get('kernel') == kv and j.get('files') == 3 and j.get('start') is True and j.get('releaseKey') is True,
               'q1. on the release kernel: rpk sysext-look reads the file (the kernel\'s squashfs and loop devices): what it holds, its key', o)
            ok(written(sh) == '0', '...nothing written by the look', written(sh))
            for f, why in (('stranger', 'not from a trusted key'), ('tampered', 'not from a trusted key'), ('otherbase', 'another Rudolf OS base'),
                           ('oldkernel', 'built for Linux 6.1.0-old'), ('replacer', 'would replace /usr/bin/rudolf-settings')):
                o, rc = sh('rpk sysext-look %s%s.rpk 2>/dev/null; rpk ext add --yes %s%s.rpk' % (F, f, F, f))
                ok(rc != 0 and why in o and '"ok":false' in o, 'q2. %s: refused by the look and by ext add (%s)' % (f, why), o)
            ok(written(sh) == '0', '...nothing written by any of them', written(sh))
            o, rc = sh('rpk ext add %shello.rpk </dev/null' % F)
            ok(rc != 0 and 'Add --yes' in o and written(sh) == '0', 'q3. rpk ext add from a script without --yes: nothing installed', o)
            o, rc = sh('rpk ext add --yes %shello.rpk' % F)
            ok(rc == 0 and 'Installed the system extension hello 1.0' in o, '...with --yes: installed', o)
            o, rc = sh('cat /persist/var/log/health.log')
            ok('installed the system extension hello 1.0 from a file' in o and 'signed by the release key' in o and 'refused a system extension from a file before anything was written' in o,
               '...the security log: the install, its key and files; the refusals', o)
            o, rc = sh('ls /usr/bin/hello-ext 2>&1'); ok(rc != 0, '...not in use before the next start', o)
        finally: stop()
        # start 2
        sh, stop = start()
        try:
            o, rc = sh('cat /run/rudolf/ext/state; hello-ext; cat /lib/firmware/hello-ext.bin /run/rudolf/hello.started; rudolf-settings')
            ok(rc == 0 and 'hello\t1.0\tin-use' in o and 'hello from an extension' in o and 'firmware' in o and 'started' in o and 'the base settings' in o,
               'q4. the next start: laid over the base by the kernel\'s overlayfs (its program, its firmware, its start script; the base\'s files as they were)', o)
            o, rc = sh('touch /usr/bin/new 2>/dev/null && echo WRITABLE; grep " /usr " /proc/mounts')
            ok('WRITABLE' not in o and 'overlay' in o and ' ro,' in o, '...read-only', o)
            o, rc = sh('RPK_SYSEXT_STATE=/run/rudolf/ext/state rpk sysext-status')
            ok('"name":"hello"' in o and '"state":"in-use"' in o, '...in Settings\' list, in use', o)
            o, rc = sh('RPK_ROOT=/persist/pkg /usr/lib/rudolf/sysext good; rpk ext add --yes %ssecond.rpk && printf x | dd of=/persist/pkg/store/hello.rpk bs=1 seek=300 conv=notrunc 2>/dev/null' % F)
            ok(rc == 0, '...a second one installed, then the first one\'s stored file damaged', o)
        finally: stop()
        # start 3
        sh, stop = start()
        try:
            o, rc = sh('cat /run/rudolf/ext/state; second-tool; ls /usr/bin/hello-ext 2>&1; tail -n 3 /persist/var/log/health.log')
            ok('hello\t1.0\tleft-out' in o and 'second\t2.0\tin-use' in o and 'second' in o and 'No such file' in o and 'left out the system extension hello 1.0' in o,
               'q5. one whose file no longer passes is left out, the computer starts with the other, and says why', o)
            sh('RPK_ROOT=/persist/pkg /usr/lib/rudolf/sysext good')
        finally: stop()
        sh, stop = start('rudolf.noext=1')
        try:
            o, rc = sh('cat /run/rudolf/ext/state; ls /usr/bin/second-tool 2>&1')
            ok('rudolf.noext=1' in o and 'second\t2.0\tleft-out' in o and 'No such file' in o, 'q6. Start without system extensions (rudolf.noext=1): none laid over, said so', o)
            o, rc = sh('rpk remove --system second; rpk remove --system hello')
            ok(rc == 0, '...both removed', o)
        finally: stop()
        sh, stop = start()
        try:
            o, rc = sh('cat /run/rudolf/ext/state; ls /usr/bin/second-tool /persist/pkg/sysext/files/ 2>&1; grep -c " /usr " /proc/mounts')
            ok('none installed' in o and 'No such file' in o and o.strip().endswith('0'), 'q7. removed: nothing laid over at the next start', o)
        finally: stop()
    print('%d/%d passed' % (n - fails, n)); return 1 if fails else 0

if __name__ == '__main__': sys.exit(main())
