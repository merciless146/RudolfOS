#!/usr/bin/env python3
# 1.6.4 (docs/plan-1.6.4.md Part 13, item 3): the firmware-update guard on the real kernel and real UEFI firmware, in QEMU.
# A release's own kernel (vmlinuz: Rudolf OS's 6.18) started by OVMF with Microsoft's keys and forbidden list enrolled
# (Ubuntu's OVMF_VARS_4M.ms.fd, as a computer's firmware holds them), from a small BusyBox initramfs with rudolf-sbguard
# (built static here) and /usr/lib/rudolf/espcheck, and a drive's start-up files as a real FAT image (the pinned shim and
# MokManager as released; the boot menu, rudolf.efi and recovery.efi signed here with a THROWAWAY key, never Rudolf OS's).
# The kernel's own efivarfs and vfat are what is read: the firmware's dbx as efivarfs gives it, the image loop-mounted as
# espcheck mounts the drive's.
#   fwguard164_qemu.py VMLINUZ PARTS-DIR [LISTS-DIR]   (PARTS-DIR: iso/qt/sb/sbparts_pinned.sh's; LISTS-DIR: sbrevcheck.sh
#   fetch's, for Microsoft's newest dbx update as the update checked; OVMF from Ubuntu's ovmf package; mkfs.vfat, mtools,
#   sbsign, openssl). No KVM needed. GPL-2.0-or-later.
import os, shutil, struct, subprocess, sys, tempfile, time, uuid, json

TOP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
SYS = os.path.join(TOP, 'iso', 'sys'); LIB = os.path.join(SYS, 'root', 'usr', 'lib', 'rudolf')
fails = 0; n = 0
def ok(cond, what, more=''):
    global fails, n
    n += 1
    print(('ok   ' if cond else 'FAIL ') + what + ('' if cond or not more else ' - ' + str(more)[:1500]), flush=True)
    if not cond: fails += 1

DBXG = 'd719b2cb-3d3a-4596-a3bc-dad00e67656f'
INIT = r'''#!/bin/busybox sh
/bin/busybox --install -s /bin
mount -t proc p /proc; mount -t sysfs s /sys; mount -t devtmpfs d /dev; mkdir -p /tmp /run/rudolf
mount -t efivarfs efivarfs /sys/firmware/efi/efivars 2>/dev/null
stty -echo 2>/dev/null
echo @@READY
while read -r l; do sh -c "$l" 2>&1; echo "@@DONE $?"; done
'''

def esl(hashes):
    g = uuid.UUID('c1c41626-504c-4092-aca9-41f936934328').bytes_le; o = uuid.UUID('77fa9abd-0359-4d32-bd60-28f4e78f784b').bytes_le
    return b''.join(g + struct.pack('<III', 28 + 48, 0, 48) + o + h for h in hashes)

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
                p = os.path.join(dp, x); st = os.stat(p)
                ent(os.path.normpath(os.path.join(rel, x)), 0o100000 | (st.st_mode & 0o7777), open(p, 'rb').read())
        ent('TRAILER!!!', 0)

def run(*a, **k): return subprocess.run(list(a), check=True, capture_output=True, **k)

def main():
    if len(sys.argv) < 3: print(__doc__ or 'usage: fwguard164_qemu.py VMLINUZ PARTS-DIR [LISTS-DIR]'); return 2
    kernel, parts = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]); lists = os.path.abspath(sys.argv[3]) if len(sys.argv) > 3 else None
    code, vars_ = '/usr/share/OVMF/OVMF_CODE_4M.fd', '/usr/share/OVMF/OVMF_VARS_4M.ms.fd'
    for f in (code, vars_, kernel) + tuple(os.path.join(parts, x) for x in ('shimx64.efi', 'mmx64.efi', 'systemd-bootx64.efi', 'linuxx64.efi.stub')):
        if not os.path.exists(f): print('SKIP: %s is needed' % f); return 0
    d = tempfile.mkdtemp(prefix='fwguard164q.')
    try:
        r = os.path.join(d, 'root')
        for p in ('bin', 'usr/lib/rudolf', 'esp', 'lists'): os.makedirs(os.path.join(r, p), exist_ok=True)
        shutil.copy(shutil.which('busybox') if not os.path.exists('/bin/busybox') else '/bin/busybox', os.path.join(r, 'bin', 'busybox'))
        run('gcc', '-O2', '-static', '-o', os.path.join(r, 'usr/lib/rudolf/sbguard'), os.path.join(SYS, 'rudolf-sbguard.c'), '-lcrypto')
        shutil.copy(os.path.join(LIB, 'espcheck'), os.path.join(r, 'usr/lib/rudolf/espcheck'))
        open(os.path.join(r, 'init'), 'w').write(INIT)
        for x in ('bin/busybox', 'init', 'usr/lib/rudolf/espcheck', 'usr/lib/rudolf/sbguard'): os.chmod(os.path.join(r, x), 0o755)
        # the drive's start-up files: shim and MokManager as released, the rest signed with a throwaway key
        k, c = os.path.join(d, 'k.pem'), os.path.join(d, 'c.pem')
        run('openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', k, '-out', c, '-days', '2', '-subj', '/CN=Throwaway test key')
        # (recovery.efi a file of its own, as the release's is: the stub with a mark after it, so its hash is not rudolf.efi's)
        rs = os.path.join(d, 'recovery.stub'); open(rs, 'wb').write(open(os.path.join(parts, 'linuxx64.efi.stub'), 'rb').read() + b'RUDOLF-RECOVERY!')
        for src, dst in ((os.path.join(parts, 'systemd-bootx64.efi'), 'grubx64.efi'), (os.path.join(parts, 'linuxx64.efi.stub'), 'rudolf.efi'), (rs, 'recovery.efi')):
            run('sbsign', '--key', k, '--cert', c, '--output', os.path.join(d, dst), src)
        img = os.path.join(r, 'esp', 'efi.img')
        with open(img, 'wb') as f: f.truncate(8 << 20)
        run('mkfs.vfat', '-n', 'RUDOLFBOOT', img)
        env = dict(os.environ, MTOOLS_SKIP_CHECK='1')
        for dd in ('::/EFI', '::/EFI/BOOT', '::/EFI/rudolf'): run('mmd', '-i', img, dd, env=env)
        for src, dst in ((os.path.join(parts, 'shimx64.efi'), '::/EFI/BOOT/BOOTX64.EFI'), (os.path.join(parts, 'mmx64.efi'), '::/EFI/BOOT/mmx64.efi'),
                         (os.path.join(d, 'grubx64.efi'), '::/EFI/BOOT/grubx64.efi'), (os.path.join(d, 'rudolf.efi'), '::/EFI/rudolf/rudolf.efi'),
                         (os.path.join(d, 'recovery.efi'), '::/EFI/rudolf/recovery.efi')):
            run('mcopy', '-i', img, src, dst, env=env)
        # an update that lists recovery.efi's hash (as a dbx update would, the day a key or a file is revoked), and one that lists none
        g = os.path.join(d, 'sbguard-host'); run('gcc', '-O2', '-o', g, os.path.join(SYS, 'rudolf-sbguard.c'), '-lcrypto')
        rh = bytes.fromhex(run(g, 'hash', os.path.join(d, 'recovery.efi')).stdout.decode().strip())
        open(os.path.join(r, 'lists', 'revokes-recovery.bin'), 'wb').write(esl([rh]))
        open(os.path.join(r, 'lists', 'harmless.bin'), 'wb').write(esl([bytes(32)]))
        if lists:
            for x in ('DBXUpdate.bin', 'dbx_x64.efiauth2', 'SbatLevel_Variable.txt'):
                if os.path.exists(os.path.join(lists, x)): shutil.copy(os.path.join(lists, x), os.path.join(r, 'lists', x))
        initrd = os.path.join(d, 'init.cpio'); cpio(r, initrd)
        vv = os.path.join(d, 'vars.fd'); shutil.copy(vars_, vv)
        cmd = ['qemu-system-x86_64', '-machine', 'q35', '-m', '768', '-smp', '1', '-display', 'none', '-serial', 'stdio', '-monitor', 'none',
               '-drive', f'if=pflash,format=raw,unit=0,readonly=on,file={code}', '-drive', f'if=pflash,format=raw,unit=1,file={vv}',
               '-kernel', kernel, '-initrd', initrd, '-append', 'console=ttyS0 quiet loglevel=0 rdinit=/init panic=-1', '-no-reboot']
        p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, bufsize=0)
        buf = b''
        def wait_for(pat, t):
            nonlocal buf
            end = time.time() + t; os.set_blocking(p.stdout.fileno(), False)
            while time.time() < end:
                try: ch = p.stdout.read(65536)
                except BlockingIOError: ch = None
                if ch: buf += ch
                i = buf.find(pat)
                if i >= 0:
                    j = buf.find(b'\n', i)
                    if j >= 0: o = buf[:j + 1]; buf = buf[j + 1:]; return o.decode(errors='replace')
                if p.poll() is not None: break
                subprocess.run(['timeout', '0.2', 'tail', '-f', '/dev/null'])
            raise RuntimeError('timed out waiting for %r; got %r' % (pat, buf[-3000:]))
        def sh(line, t=120):
            p.stdin.write(line.encode() + b'\n'); o = wait_for(b'@@DONE', t); i = o.rfind('@@DONE')
            return o[:i].strip(), int(o[i + 7:].split()[0])
        try:
            wait_for(b'@@READY', 600)
            ESP = 'ESP_IMG=/esp/efi.img SB_CERT=/nonexistent ESP_HEALTH=true sh /usr/lib/rudolf/espcheck'
            o, rc = sh('ls /sys/firmware/efi/efivars | grep -c . ; ls -l /sys/firmware/efi/efivars/dbx-%s' % DBXG)
            ok(rc == 0 and 'dbx-' in o, 'q1. the real firmware (OVMF, Microsoft\'s keys) under the release kernel: efivarfs mounted, its dbx there', o)
            o, rc = sh('/usr/lib/rudolf/sbguard check --dbx /sys/firmware/efi/efivars/dbx-%s shim=/nonexistent' % DBXG)
            try: j = json.loads(o)
            except Exception: j = {}
            ok(rc == 0 and j.get('lists', {}).get('read', [{}])[0].get('form') == 'variable' and j['lists']['dbx']['hashes'] > 0,
               'q2. the firmware\'s dbx read as efivarfs gives it (attributes first): %s hashes, %s certificates' % (j.get('lists', {}).get('dbx', {}).get('hashes'), j.get('lists', {}).get('dbx', {}).get('certificates')), o)
            o, rc = sh(ESP + ' guard')
            try: j = json.loads(o)
            except Exception: j = {}
            names = sorted(f['name'] for f in j.get('files', []) if not f.get('missing'))
            ok(rc == 0 and j.get('safe') is True and names == ['menu', 'mokmanager', 'recovery', 'shim', 'start'],
               'q3. espcheck guard: the five start-up files on a real FAT image (loop-mounted by the kernel) against the firmware\'s own dbx: none revoked', o)
            shim = [f for f in j.get('files', []) if f['name'] == 'shim']
            ok(shim and shim[0].get('digest') == 'ok', 'q4. the released shim\'s Authenticode hash is the one Microsoft\'s signature names', shim)
            o, rc = sh(ESP + ' guard dbx /lists/revokes-recovery.bin')
            try: j = json.loads(o)
            except Exception: j = {}
            ok(rc == 1 and [f['name'] for f in j.get('files', []) if f.get('revoked')] == ['recovery'], 'q5. a dbx update listing recovery.efi\'s hash: Recovery would be revoked (exit 1)', o)
            o, rc = sh(ESP + ' guard dbx /lists/harmless.bin')
            ok(rc == 0, 'q6. an update that lists none of them: none revoked', o)
            if lists and os.path.exists(os.path.join(lists, 'DBXUpdate.bin')):
                o, rc = sh(ESP + ' guard dbx /lists/DBXUpdate.bin dbx /lists/dbx_x64.efiauth2 sbat /lists/SbatLevel_Variable.txt')
                ok(rc == 0, 'q7. Microsoft\'s newest dbx updates and shim\'s newest SBAT level, on top of the firmware\'s: the released shim and MokManager not revoked', o)
            o, rc = sh('mount | grep -c /tmp/espcheck; ls -d /tmp/espcheck.* 2>/dev/null | wc -l')
            ok(o.split() == ['0', '0'], 'q8. nothing left mounted, no folder left behind', o)
        finally:
            try: p.stdin.write(b'poweroff -f\n')
            except Exception: pass
            try: p.wait(20)
            except Exception: p.kill()
    finally:
        shutil.rmtree(d, ignore_errors=True)
    print('%d/%d passed' % (n - fails, n)); return 1 if fails else 0

if __name__ == '__main__': sys.exit(main())
