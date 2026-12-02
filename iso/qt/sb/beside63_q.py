# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 12, item 3) in QEMU: Rudolf OS installed beside Windows on the same drive, started
# by the firmware from that drive with Secure Boot on, all of its start-up built from this tree. Nothing waits on a published
# beta: the kernel and its built-in start-up (iso/initramfs/init, which finds RUDOLFBOOT, RUDOLFMEDIA and RUDOLFDATA by their
# GPT names on the drive) are this tree's (iso/systools/testkernel.sh), in start-up files made by the release's own writer
# (systools/mkdisc.sh BOOT_ONLY=1, mkefi.sh: shim, systemd-boot, rudolf.efi) and signed with a TEST Secure Boot key whose
# certificate is in the firmware's db (as recovery_sb_t.sh does; the workflow makes and deletes the key, this script never
# sees it). The system's layers and their signed release list are a published release's (checked block by block by the
# start-up, as with Secure Boot on it must); the tree's kernel cannot load that release's own modules (each build signs
# its own), and needs none here (QEMU's disks, USB, display and file systems are built in).
#   1. A drive laid out as Windows lays one out (GPT: its EFI system partition with a stand-in \EFI\Microsoft\Boot\bootmgfw.efi
#      (winstub.c), MSR, C: (NTFS), Windows' recovery partition), free space after it; the firmware's "Windows Boot Manager"
#      entry as Windows Setup adds it (mkwindisk.py's), first in the start-up order.
#   2. Rudolf OS started from a USB stick (the boot image and RUDOLFDATA as partition 3, as Make a USB stick makes one):
#      install.sh beside DISK --size 16 with this tree's install scripts and table programs; the release stood in for as
#      iso/qt/host/besideinst163_t.sh does (the download, the official recovery system's download and the boot image's
#      signature check, which the test-signed image cannot pass: what the real check says of it is logged).
#   3. Restarted from the drive alone: the firmware's "Rudolf OS" entry first, shim and the menu from RUDOLFBOOT, the start-up
#      finding RUDOLFMEDIA (6) and RUDOLFDATA (7), its system checked, the desktop up; Windows' entry still in the order, and
#      the stand-in Windows still started by it (BootNext; signed by the test key, as Windows' own by Microsoft's), Rudolf OS after.
#   4. grow.sh plan and grow.sh apply 1, online: RUDOLFDATA's partition and its file system 1 GB larger; after a restart the same.
#   5. From the stick again: install.sh beside --remove DISK --yes; the partition table byte for byte as before the install.
# Windows' four partitions are hashed (SHA-256) on the host before anything and after every start.
#   python3 beside63_q.py KERNEL-DIR REL-DIR BOOT.ISO BOOTMGFW.EFI FIX-DIR VARS.fd
#   KERNEL-DIR: testkernel.sh's (vmlinuz); REL-DIR: the release's four layers, manifest.txt, manifest.sig; BOOT.ISO: the boot
#   image made from this tree's kernel; FIX-DIR: this tree's install scripts (lib/), rudolf-gpt and rudolf-gptadd (bin/), its
#   list of listeners (share/listeners, judged by the self-test);
#   VARS.fd: OVMF's variables with Microsoft's keys, the test certificate in db and Secure Boot on.
#   (SB_PARTS: OVMF_CODE_4M.secboot.fd; QEMU, QEMU_ACCEL as for the other checks here; root)
# Writes beside63.txt, the serial lines of each start (bs*/serial.txt), screenshots, and QEMU's logs.
import os, sys, time, re, subprocess, shutil, struct, uuid, zlib, hashlib, json
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, QT)
import sbvm, mkwindisk
from guest import Guest
from ser import Ser
KDIR, REL, BOOTISO, WINEFI, FIX, VARS0 = (os.path.abspath(a) for a in sys.argv[1:7])
PARTS = os.environ.get('SB_PARTS', '/nonexistent'); MEM = int(os.environ.get('MEM', '4096'))
KSUF = os.environ.get('KSUFFIX', '-rudolf-test')   # (testkernel.sh's; a rehearsal with a release's own kernel: KSUFFIX=-rudolf)
LOG = open('beside63.txt', 'w'); R = []; T0 = time.time()
def out(*a):
    s = f'[{int(time.time() - T0):5d}s] ' + ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:2500] if d != '' and not c else ''))
    return bool(c)
def sh_(*a, **k): return subprocess.run(list(a), check=True, **k)
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: (re.search(rf'^{k} (.*)$', man, re.M) or re.search('()', '')).group(1)
W = os.path.abspath('w63'); shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
MIB = 2048; GG = '8be4df61-93ca-11d2-aa0d-00e098032b8c'

# ---------------------------------------------------------------- the Windows drive (GPT, 512-byte sectors, 24 GiB, sparse)
DISK_MIB = 24576; NSEC = DISK_MIB * MIB; WIN = os.path.abspath('w63win.img')
ESP_T = uuid.UUID('c12a7328-f81f-11d2-ba4b-00a0c93ec93b'); MSR_T = uuid.UUID('e3c9e316-0b5c-4db8-817d-f92df00215ae')
BD_T = uuid.UUID('ebd0a0a2-b9e5-4433-87c0-68b6b72699c7'); REC_T = uuid.UUID('de94bba4-06d1-4d40-a16a-bfd50179d6ac')
# (name, type, unique GUID, start MiB, size MiB, attributes, label): as Windows 11 Setup lays out a drive, then C: shrunk in
# Disk Management, so the free area is after Windows' recovery partition
WPARTS = [('EFI system partition', ESP_T, mkwindisk.PART, 1, 100, 0),
          ('Microsoft reserved partition', MSR_T, uuid.uuid4(), 101, 16, 0),
          ('Basic data partition', BD_T, uuid.uuid4(), 117, 1536, 0),
          ('', REC_T, uuid.uuid4(), 1653, 600, 0x8000000000000001)]
def gpt_write(path, parts):
    ents = bytearray(128 * 128)
    for i, (nm, t, u, a, n, at) in enumerate(parts):
        ents[i * 128:(i + 1) * 128] = t.bytes_le + u.bytes_le + struct.pack('<QQQ', a * MIB, (a + n) * MIB - 1, at) + nm.encode('utf-16-le').ljust(72, b'\0')
    ec = zlib.crc32(bytes(ents)); dg = uuid.uuid4()
    def hdr(cur, alt, tbl):
        h = struct.pack('<8sIIIIQQQQ16sQIII', b'EFI PART', 0x10000, 92, 0, 0, cur, alt, 34, NSEC - 34, dg.bytes_le, tbl, 128, 128, ec)
        return (h[:16] + struct.pack('<I', zlib.crc32(h)) + h[20:]).ljust(512, b'\0')
    mbr = bytearray(512); mbr[446:462] = bytes([0, 0, 2, 0, 0xee, 0xff, 0xff, 0xff]) + struct.pack('<II', 1, NSEC - 1); mbr[510:] = b'\x55\xaa'
    with open(path, 'r+b') as f:
        f.seek(0); f.write(mbr); f.write(hdr(1, NSEC - 1, 2)); f.write(ents)
        f.seek((NSEC - 33) * 512); f.write(ents); f.write(hdr(NSEC - 1, 1, NSEC - 33))
def put_part(path, mib, data):
    with open(path, 'r+b') as f, open(data, 'rb') as d:
        f.seek(mib * MIB * 512); shutil.copyfileobj(d, f, 1 << 24)
    os.remove(data)
with open(WIN, 'wb') as f: f.truncate(NSEC * 512)
gpt_write(WIN, WPARTS)
E = os.path.join(W, 'esp.img'); sh_('truncate', '-s', '100M', E); sh_('mkfs.vfat', '-F', '32', '-s', '1', E, stdout=subprocess.DEVNULL)
for d in ('EFI', 'EFI/Microsoft', 'EFI/Microsoft/Boot', 'EFI/Microsoft/Recovery', 'EFI/Boot'): sh_('mmd', '-i', E, '::/' + d)
open(os.path.join(W, 'bcd'), 'wb').write(b'regf' + os.urandom(28000))
for s, d in ((WINEFI, 'EFI/Microsoft/Boot/bootmgfw.efi'), (WINEFI, 'EFI/Boot/bootx64.efi'), (os.path.join(W, 'bcd'), 'EFI/Microsoft/Boot/BCD'), (os.path.join(W, 'bcd'), 'EFI/Microsoft/Recovery/BCD')):
    sh_('mcopy', '-i', E, s, '::/' + d)
put_part(WIN, 1, E)
M = os.path.join(W, 'msr.img'); open(M, 'wb').write(bytes(16 * 1048576)); put_part(WIN, 101, M)
for mib, size, label, files in ((117, 1536, 'Windows', [('Windows/System32/ntoskrnl.exe', 24), ('Program Files/App/app.exe', 3), ('Users/Ann/Documents/Letter.docx', 1)]),
                                (1653, 600, 'Recovery', [('Recovery/WindowsRE/Winre.wim', 80)])):
    N = os.path.join(W, label + '.ntfs'); MP = os.path.join(W, 'm' + label); sh_('truncate', '-s', f'{size}M', N)
    sh_('mkntfs', '-F', '-Q', '-q', '-L', label, N, stdout=subprocess.DEVNULL); os.makedirs(MP); sh_('ntfs-3g', N, MP)
    for p, mb in files:
        os.makedirs(os.path.dirname(f'{MP}/{p}'), exist_ok=True); open(f'{MP}/{p}', 'wb').write(os.urandom(mb * 1048576))
    sh_('umount', MP); put_part(WIN, mib, N)
def wsums():
    o = []
    with open(WIN, 'rb') as f:
        for nm, t, u, a, n, at in WPARTS:
            f.seek(a * MIB * 512); h = hashlib.sha256(); left = n * 1048576
            while left: b = f.read(min(left, 1 << 24)); h.update(b); left -= len(b)
            o.append(h.hexdigest()[:16])
    return o
def table():
    with open(WIN, 'rb') as f:
        a = f.read(34 * 512); f.seek((NSEC - 33) * 512); return hashlib.sha256(a + f.read(33 * 512)).hexdigest()[:16]
def gpt_entry(i):
    with open(WIN, 'rb') as f:
        f.seek(1024 + (i - 1) * 128); e = f.read(128)
    return uuid.UUID(bytes_le=e[16:32]), struct.unpack('<QQ', e[32:48]), e[56:128].decode('utf-16-le').rstrip('\0')
S0 = wsums(); TB0 = table()
out('the Windows drive: ESP, MSR, C: (NTFS), recovery (NTFS); free after it; Windows\' four partitions:', S0, '/ table', TB0)

# ---------------------------------------------------------------- the USB stick: the boot image, RUDOLFDATA as partition 3
STICK = os.path.abspath('w63stick.img'); DMB = 4500
KV = open(f'{KDIR}/vmlinuz', 'rb').read(); _o = struct.unpack('<H', KV[526:528])[0]; KHDR = KV[_o + 512:_o + 712].split(b'\0')[0].decode(errors='replace')
out('this tree\'s kernel:', KHDR, '/ the release\'s layers:', mv('serial'), mv('version'), mv('kernel'))
def slot(d):
    os.makedirs(d)
    shutil.copy(f'{KDIR}/vmlinuz', f'{d}/vmlinuz')
    for n in ('base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs', 'manifest.txt', 'manifest.sig'): shutil.copy(f'{REL}/{n}', f'{d}/{n}')
    open(f'{d}/RELEASE', 'w').write(''.join(f'{k} {mv(k)}\n' for k in ('serial', 'version', 'released', 'chromium', 'kernel')) + 'notes beside63 (this tree\'s kernel)\n')
    open(f'{d}/complete', 'w').write('1\n')
T = os.path.join(W, 'stick'); os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc')
for n, v in (('rudolf-desktop-engine', 'native'), ('rudolf-native-offered', '1'), ('rudolf-engine-default', '1'), ('installed', 'a stick made by beside63')):
    open(f'{T}/etc/{n}', 'w').write(v + '\n')
slot(f'{T}/os/system/a'); open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
# (the release the install downloads, stood in for: this boot image and the same system, on the stick's RUDOLFDATA)
slot(f'{T}/qt-rel/os/system/a'); open(f'{T}/qt-rel/os/system/state', 'w').write('good=a\n'); shutil.copy(BOOTISO, f'{T}/qt-rel/boot.iso')
sh_('chown', '-R', '1000:1000', f'{T}/home/rudolf')
sh_('truncate', '-s', f'{DMB}M', STICK + '.data'); sh_('mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, STICK + '.data'); shutil.rmtree(T)
isz = os.path.getsize(BOOTISO); st = ((isz + 511) // 512 + 2047) // 2048 * 2048
with open(BOOTISO, 'rb') as s, open(STICK, 'wb') as f: shutil.copyfileobj(s, f); f.truncate((st + DMB * MIB + 2048) * 512)
with open(STICK, 'r+b') as f:
    f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', st, DMB * MIB))
    f.seek(st * 512)
    with open(STICK + '.data', 'rb') as d: shutil.copyfileobj(d, f, 1 << 24)
os.remove(STICK + '.data')
# ---------------------------------------------------------------- the check's own disk (read-only): this tree's scripts and helpers
FD = os.path.join(W, 'fix'); shutil.copytree(FIX, FD); os.makedirs(f'{FD}/q', exist_ok=True)
open(f'{FD}/q/boot0042.bin', 'wb').write(b'\x07\0\0\0' + mkwindisk.load_option(1 * MIB, 100 * MIB))
# (a one-time start from any USB stick: a USB Class device path, any vendor and product, mass storage; UEFI's short form)
_usb = bytes([3, 0x0f, 11, 0]) + b'\xff\xff\xff\xff' + bytes([8, 0xff, 0xff]) + bytes([0x7f, 0xff, 4, 0])
open(f'{FD}/q/boot00b0.bin', 'wb').write(b'\x07\0\0\0' + struct.pack('<IH', 1, len(_usb)) + 'USB stick'.encode('utf-16-le') + b'\0\0' + _usb)
open(f'{FD}/q/fetch', 'w').write(f'''#!/bin/sh
# rudolf-update stick-fetch URL DIR, stood in for (as iso/qt/host/besideinst163_t.sh): the release kept on the stick
cp -a /persist/qt-rel/. "$2/" || {{ echo "the stand-in release could not be copied"; exit 3; }}
echo "$1" > "$2/source"; echo '{{"ok":true,"serial":{mv('serial') or 0},"version":"{mv('version')}","key":"official","fpr":"beside63"}}'
''')
open(f'{FD}/q/inplace.sh', 'w').write('''#!/bin/sh
# this tree's install scripts and table programs put in place of the release's (each said: the same or not)
mkdir -p /tmp/bfx; mountpoint -q /tmp/bfx || mount -o ro $(for d in /dev/vd?; do blkid $d | grep -q BESIDEFIX && echo $d; done | head -1) /tmp/bfx || exit 1
for f in /tmp/bfx/lib/*; do n=${f##*/}; cmp -s $f /usr/lib/rudolf/$n && s=same || s=changed; cp $f /usr/lib/rudolf/$n; chmod 755 /usr/lib/rudolf/$n; echo "lib $n: $s"; done
for f in /tmp/bfx/share/*; do [ -e "$f" ] || continue; n=${f##*/}; cmp -s $f /usr/share/rudolf/$n && s=same || s=changed; cp $f /usr/share/rudolf/$n; echo "share $n: $s"; done
for f in /tmp/bfx/bin/*; do n=${f##*/}; cp $f /usr/bin/$n.new && chmod 755 /usr/bin/$n.new && mv -f /usr/bin/$n.new /usr/bin/$n; echo "bin $n: this tree's"; done
echo inplace-done
''')
open(f'{FD}/q/efi.sh', 'w').write('''#!/bin/sh
# the firmware's start-up entries: BootCurrent, BootOrder, and each entry in the order (its title, its bytes)
V=/sys/firmware/efi/efivars; G=8be4df61-93ca-11d2-aa0d-00e098032b8c
hx() { od -An -tx1 -v "$1" 2>/dev/null | tr -d ' \\n'; }
w() { echo "$1" | sed 's/\\(..\\)/\\1 /g' | awk '{for (i = 1; i < NF; i += 2) printf "%s%s ", toupper($(i+1)), toupper($i)}'; }
echo "current $(w $(hx $V/BootCurrent-$G | cut -c9-))"; O=$(w $(hx $V/BootOrder-$G | cut -c9-)); echo "order $O"
for n in $O; do echo "bytes $n $(hx $V/Boot$n-$G)"; done
echo "secureboot $(hx $V/SecureBoot-$G | cut -c9-)"
''')
open(f'{FD}/q/winentry.sh', 'w').write('''#!/bin/sh
# the "Windows Boot Manager" entry as Windows Setup adds it (Boot0042, first in BootOrder)
V=/sys/firmware/efi/efivars; G=8be4df61-93ca-11d2-aa0d-00e098032b8c
dd if=/tmp/bfx/q/boot0042.bin of=$V/Boot0042-$G bs=4096 2>/dev/null
chattr -i $V/BootOrder-$G 2>/dev/null; { printf '\\007\\000\\000\\000\\102\\000'; tail -c +5 $V/BootOrder-$G; } > /tmp/bord
dd if=/tmp/bord of=$V/BootOrder-$G bs=4096 2>/dev/null; echo winentry-done
''')
for n in os.listdir(f'{FD}/q'): os.chmod(f'{FD}/q/{n}', 0o755)
FIXIMG = os.path.abspath('w63fix.img'); sh_('truncate', '-s', '64M', FIXIMG); sh_('mkfs.ext4', '-q', '-F', '-L', 'BESIDEFIX', '-d', FD, FIXIMG)

# ---------------------------------------------------------------- starting a computer, and its serial shell
class Off(Exception): pass
def boot(tag, stick, vars_from, pick=True):
    extra = ['-drive', f'file={WIN},format=raw,if=none,id=w', '-device', 'nvme,drive=w,serial=windisk',
             '-drive', f'file={FIXIMG},format=raw,if=none,id=fx,readonly=on', '-device', 'virtio-blk-pci,drive=fx,serial=bfix']
    # (the stick, when there: at the first start picked by QEMU's bootindex; later by BootNext, a one-time choice as the
    #  firmware's boot menu makes it, because OVMF rewrites BootOrder from bootindex and drops every entry QEMU did not name,
    #  Windows' and Rudolf OS's too. The drive's starts have no bootindex: the firmware's own BootOrder decides.)
    if stick: extra += ['-device', 'qemu-xhci,id=xh', '-drive', f'file={STICK},format=raw,if=none,id=us', '-device', 'usb-storage,bus=xh.0,drive=us,serial=bstick' + (',bootindex=0' if pick else '')]
    vm = sbvm.VM(tag, PARTS, [], secure=True, vars_from=vars_from, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q
    sl = open(os.path.join(vm.dir, 'serial.txt'), 'w'); rd0 = g.s.read
    def rd(t=1.0):
        o = rd0(t); sl.write(o); sl.flush(); return o
    g.s.read = rd; g.s.read(0.3)
    return vm, g, wait_up(vm, g)
def wait_up(vm, g, t=900):
    end = time.time() + t; up = False; nxt = time.time() + 20
    while time.time() < end:
        if time.time() > nxt:
            try: vm.shot(f'{int(time.time() - T0)}s')
            except Exception: pass
            nxt = time.time() + 45
        if vm.p.poll() is not None: break
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    try: vm.shot('up' if up else 'not-up')
    except Exception: pass
    return up
def run(g, c, t=120, show=True):
    f = os.path.join(W, 'c.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/c63.sh', '644')
    o = g.sh('sh /tmp/c63.sh 2>&1', t)
    if show: out('$', c[:200].replace('\n', ' ; ')); out(o.rstrip()[-3500:])
    return o
def bg(g, c, t=2400):
    """a long command in the background, its output and exit status read when it ends"""
    f = os.path.join(W, 'bg.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/bg63.sh', '644')
    g.sh('rm -f /tmp/bg.rc /tmp/bg.log; (sh /tmp/bg63.sh > /tmp/bg.log 2>&1 < /dev/null; echo $? > /tmp/bg.rc) & echo started', 30)
    end = time.time() + t
    while time.time() < end:
        o = g.sh('cat /tmp/bg.rc 2>/dev/null; echo; tail -1 /tmp/bg.log 2>/dev/null', 30)
        m = re.search(r'^(\d+)$', o, re.M)
        if m: break
        out('  ...', ([l for l in o.strip().split('\n') if "''ND" not in l] or [''])[-1][:160]); time.sleep(20)
    lg = g.sh('cat /tmp/bg.log', 60); out('$', c[:200]); out(lg.rstrip()[-5000:])
    return (int(m.group(1)) if m else None), lg
def efi(g):
    o = run(g, 'sh /tmp/bfx/q/efi.sh', 60, False)
    cur = (re.search(r'^current (\S*)', o, re.M) or re.search('()', '')).group(1); order = (re.search(r'^order (.*)$', o, re.M) or re.search('()', '')).group(1).split()
    byt = dict(re.findall(r'^bytes (\S+) (\S*)$', o, re.M)); ent = {}
    for n, h in byt.items():   # (the variable: 4 bytes of attributes, then EFI_LOAD_OPTION: Attributes, FilePathListLength, Description)
        b = bytes.fromhex(h)[10:]; i = 0
        while i + 1 < len(b) and b[i:i + 2] != b'\0\0': i += 2
        ent[n] = b[:i].decode('utf-16-le', 'replace')
    out('firmware: current', cur, '/ order', ' '.join(f'{n}({ent.get(n, "?")})' for n in order), '/ SecureBoot', (re.search(r'^secureboot (\S*)', o, re.M) or re.search('()', '')).group(1))
    return cur, order, ent, byt
def down(vm, g):
    try: g.sh('sync; sync; echo synced', 60)
    except Exception: pass
    vm.stop(); time.sleep(2)
def read_back(tag):
    """after a start from the drive that gave no shell: what the start-up kept on RUDOLFDATA (debugfs, read only)"""
    try:
        u, (a, b), nm = gpt_entry(7); D = os.path.join(W, 'p7.img')
        if nm != 'RUDOLFDATA': out('read back: partition 7 is', repr(nm)); return
        sh_('dd', f'if={WIN}', f'of={D}', 'bs=1M', 'iflag=skip_bytes,count_bytes', f'skip={a * 512}', f'count={(b - a + 1) * 512}', 'status=none')
        for p in ('/var/log/boot-decisions.log', '/os/system/state'):
            r = subprocess.run(['debugfs', '-R', f'cat {p}', D], capture_output=True, text=True); out(f'read back {p}:', r.stdout[-2500:] or '(none)')
        r = subprocess.run(['debugfs', '-R', 'ls -l /var/log/starts', D], capture_output=True, text=True); out('read back starts:', r.stdout[-800:])
        os.remove(D)
    except Exception as e: out('read back:', e)
FIXIN = "mkdir -p /tmp/bfx; D=$(for d in /dev/vd?; do blkid $d | grep -q BESIDEFIX && echo $d; done | head -1); mountpoint -q /tmp/bfx || mount -o ro $D /tmp/bfx; sh /tmp/bfx/q/inplace.sh"
def started(g, tag, media, persist):
    o = run(g, "echo sb=$(cat /etc/rudolf/secureboot) media=$(cat /etc/rudolf/media) persist=$(cat /etc/rudolf/persist) slot=$(cat /etc/rudolf/slot) entry=$(cat /etc/rudolf/boot-entry) via=$(cat /etc/rudolf/bootvia); "
               "echo lockdown=$(cat /sys/kernel/security/lockdown 2>/dev/null); echo unverified=[$(cat /etc/rudolf/unverified | tr '\\n' ' ')]; uname -r; uname -v; tail -12 /persist/var/log/boot-decisions.log", 60)
    ok(f'{tag}: Secure Boot on and the kernel locked down; this tree\'s kernel (its own build: {KHDR[:60]}...)',
       'sb=1 ' in o and '[integrity]' in o and re.search(rf'^\S+{KSUF}$', o, re.M) and all(x in KHDR for x in re.findall(rf'^(\S+{KSUF})$', o, re.M)) and re.search(r'^#\d+ .*$', o, re.M) and re.search(r'^(#\d+ .*)$', o, re.M).group(1).strip() in KHDR, o)
    ok(f'{tag}: started from {media}, RUDOLFDATA {persist}, slot a in this kernel (no handover), every layer checked against its signed list',
       f'media={media} ' in o and f'persist={persist} ' in o and 'slot=a ' in o and 'unverified=[]' in o, o)
    return o

# ---------------------------------------------------------------- 1. from the stick: install beside Windows
vm = None; g = None; RENT = None; P5 = None
try:
    VA = VARS0
    vm, g, up = boot('bs1', True, VA)
    if not ok('1. the USB stick starts with Secure Boot on (shim, the menu and rudolf.efi signed by the test key in db)', up): raise Off()
    started(g, '1b', '/dev/sda1', '/dev/sda3')
    o = run(g, FIXIN, 120)
    ok('1c. this tree\'s install.sh, beside.sh, besideinst.sh, besiderm.sh, grow.sh, oscopy.sh, rudolf-gpt and rudolf-gptadd in place', 'inplace-done' in o, o)
    run(g, 'sh /tmp/bfx/q/winentry.sh', 60)
    cur, order, ent, byt = efi(g)
    ok('1d. the firmware\'s "Windows Boot Manager" entry (Boot0042, \\EFI\\Microsoft\\Boot\\bootmgfw.efi on the ESP), first in BootOrder', order[:1] == ['0042'] and ent.get('0042') == 'Windows Boot Manager', [order, ent])
    o = run(g, 'for b in /sys/block/nvme*n1; do echo ${b##*/} $(cat $b/device/serial); done; rudolf-gpt list /dev/nvme0n1 1; grep nvme0n1 /proc/mounts; sh /usr/lib/rudolf/install.sh beside --dry-run /dev/nvme0n1 --size 16; echo rc=$?', 120)
    ok('2. the plan (a dry run, nothing written): the drive is Windows\' four partitions and its free area; it can be done (0)', 'nvme0n1 windisk' in o and 'rc=0' in o and o.count('\npart ') >= 4, o)
    o = run(g, 'sh /usr/lib/rudolf/bootfiles.sh verify /persist/qt-rel/boot.iso; echo rc=$?', 180)
    out('(the real check of a boot image, bootfiles.sh verify, on this test-signed one: ' + ' / '.join(o.strip().split('\n')[-3:]) + ' -- the install below stands it in, as besideinst163_t.sh does)')
    rc, lg = bg(g, 'BESIDE_FETCH=/tmp/bfx/q/fetch BESIDE_RECFETCH=true BESIDE_VERIFY=true sh /usr/lib/rudolf/install.sh beside /dev/nvme0n1 --size 16', 2400)
    if not ok('3. install.sh beside /dev/nvme0n1 --size 16: installed (0)', rc == 0 and 'Rudolf OS is installed beside the other systems' in lg, [rc, lg[-1500:]]): raise Off()
    o = run(g, 'rudolf-gpt list /dev/nvme0n1 1 | grep ^part; blkid /dev/nvme0n1p5 /dev/nvme0n1p6 /dev/nvme0n1p7', 60)
    ok('3b. the table: Windows\' four, then RUDOLFBOOT (5, an EFI system partition), RUDOLFMEDIA (6) and RUDOLFDATA (7, 16 GB)',
       re.search(r'^part 5 \d+ \d+ esp RUDOLFBOOT$', o, re.M) and re.search(r'^part 6 \d+ \d+ linux RUDOLFMEDIA$', o, re.M) and re.search(r'^part 7 (\d+) (\d+) (?:linux|rudolfdata) RUDOLFDATA$', o, re.M)
       and (lambda m: int(m.group(2)) - int(m.group(1)) + 1 == 16384 * MIB)(re.search(r'^part 7 (\d+) (\d+)', o, re.M)), o)
    cur, order, ent, byt = efi(g)
    RENT = order[0] if order else None
    ok('3c. the firmware\'s entry "Rudolf OS" first in BootOrder (rudolfd --boot-entry beside); Windows Boot Manager still in it',
       RENT and 'Rudolf' in ent.get(RENT, '') and '0042' in order and ent.get('0042') == 'Windows Boot Manager', [order, ent])
    down(vm, g); vm = None
    P5 = gpt_entry(5)
    ok('3d. Windows\' four partitions byte for byte as they were (SHA-256)', wsums() == S0, [wsums(), S0])
    ok('3e. the Rudolf OS entry starts RUDOLFBOOT itself (its HD() node names partition 5\'s GUID)', RENT and P5[0].bytes_le.hex() in byt.get(RENT, ''), [P5, byt.get(RENT, '')[:300]])
    VA = os.path.abspath('bs1/vars.fd')

    # ------------------------------------------------------------ 2. from the drive alone
    vm, g, up = boot('bs2', False, VA)
    if not ok('4. restarted from the drive alone (no stick): Rudolf OS starts', up): read_back('bs2'); raise Off()
    run(g, FIXIN, 120)
    cur, order, ent, byt = efi(g)
    ok('4b. the firmware started the "Rudolf OS" entry (BootCurrent), first in BootOrder; Windows Boot Manager still in the order', cur == RENT and order[:1] == [RENT] and '0042' in order, [cur, order, RENT])
    started(g, '4c', '/dev/nvme0n1p6', '/dev/nvme0n1p7')
    o = run(g, "grep -iE 'RUDOLFBOOT|RUDOLFMEDIA|RUDOLFDATA|nvme0n1p[567]|media|persist' /etc/rudolf/initramfs.log | tail -12; mount | grep -E 'nvme0n1p|/live/media|/persist '", 60)
    o = run(g, "for i in $(seq 1 120); do D=$(cat /run/rudolf/start-logs 2>/dev/null); [ -s \"$D/desktop-up\" ] && break; sleep 5; done; echo start=$D; echo up=$(cat $D/desktop-up 2>/dev/null)", 660)
    ok('5. the desktop came up (this start\'s desktop-up, as t163h_t.py judges it)', re.search(r'^up=\S+', o, re.M), o)
    o = run(g, 'timeout 180 rudolf-selftest 2>&1 | tail -40', 240)
    ok('5b. the self-test\'s listeners line with this tree\'s list of listeners: everything that listens is named (the extensions\' update address, PipeWire\'s sockets)', re.search(r'^PASS listeners ', o, re.M), o)
    out('(the self-test\'s startfiles line says the start-up files are not the official ones: they are this check\'s, signed by its test key)')
    o = run(g, 'sh /usr/lib/rudolf/grow.sh plan; echo rc=$?', 120)
    ok('6. grow.sh plan: Rudolf OS\'s partition (7) and the free space right after it', 'rc=0' in o, o)
    b4 = run(g, "rudolf-gpt list /dev/nvme0n1 1 | grep '^part 7'; df -k /persist | tail -1; tune2fs -l /dev/nvme0n1p7 | grep -E '^Block (count|size)'", 60)
    rc, lg = bg(g, 'sh /usr/lib/rudolf/grow.sh apply 1', 900)
    a4 = run(g, "rudolf-gpt list /dev/nvme0n1 1 | grep '^part 7'; df -k /persist | tail -1; tune2fs -l /dev/nvme0n1p7 | grep -E '^Block (count|size)'; rudolf-gpt list /dev/nvme0n1 1 | grep -c '^bad'", 60)
    def p7(o):
        m = re.search(r'^part 7 (\d+) (\d+)', o, re.M); c = re.search(r'^Block count: +(\d+)', o, re.M); s = re.search(r'^Block size: +(\d+)', o, re.M)
        d = re.search(r'^/dev/\S+ +(\d+) ', o, re.M)
        return (int(m.group(1)), int(m.group(2))) if m else None, int(c.group(1)) * int(s.group(1)) if c and s else None, int(d.group(1)) if d else None
    (pb, fb, db), (pa, fa, da) = p7(b4), p7(a4)
    ok('7. grow.sh apply 1, online: RUDOLFDATA\'s partition 1 GB (1024 MiB) longer, its start where it was; its ext4 grown to fill it; /persist larger',
       rc == 0 and pb and pa and pa[0] == pb[0] and pa[1] - pb[1] == 1024 * MIB and fa and fa > fb and fa <= (pa[1] - pa[0] + 1) * 512 and (pa[1] - pa[0] + 1) * 512 - fa < 4 * 1048576 and da and db and da > db, [rc, b4, a4, lg[-800:]])
    run(g, "ls -l /etc/mtab; command -v partx resize2fs; tail -5 /run/rudolf/espcheck.log 2>/dev/null; grep -iE 'grow|RUDOLFDATA' /persist/var/log/health.log 2>/dev/null | tail -4", 60)
    down(vm, g); vm = None
    ok('7b. Windows\' four partitions byte for byte as they were', wsums() == S0, [wsums(), S0])
    VA = os.path.abspath('bs2/vars.fd')

    vm, g, up = boot('bs3', False, VA)
    if not ok('8. restarted from the drive again: Rudolf OS starts', up): read_back('bs3'); raise Off()
    run(g, FIXIN, 120)
    started(g, '8b', '/dev/nvme0n1p6', '/dev/nvme0n1p7')
    c3 = run(g, "rudolf-gpt list /dev/nvme0n1 1 | grep '^part 7'; df -k /persist | tail -1; tune2fs -l /dev/nvme0n1p7 | grep -E '^Block (count|size)'; sh /usr/lib/rudolf/grow.sh plan; echo rc=$?", 120)
    (pc, fc, dc) = p7(c3)
    ok('8c. ...still the same: RUDOLFDATA\'s partition as grown, its file system filling it, /persist as large', pc == pa and fc == fa and pc and fc and (pc[1] - pc[0] + 1) * 512 - fc < 16 * 1048576 and dc and abs(dc - da) < 65536, [c3, pa, fa, da])
    run(g, "tail -5 /run/rudolf/espcheck.log 2>/dev/null; grep -iE 'grow|RUDOLFDATA' /persist/var/log/health.log 2>/dev/null | tail -4", 60)
    o = run(g, "for i in $(seq 1 120); do D=$(cat /run/rudolf/start-logs 2>/dev/null); [ -s \"$D/desktop-up\" ] && break; sleep 5; done; echo start=$D; echo up=$(cat $D/desktop-up 2>/dev/null)", 660)
    ok('8d. the desktop came up again', re.search(r'^up=\S+', o, re.M), o)
    cur, order, ent, byt = efi(g)
    ok('8e. the firmware: "Rudolf OS" started and first, Windows Boot Manager still in the order', cur == RENT and order[:1] == [RENT] and '0042' in order, [cur, order])
    # the other system still starts from its own entry, with Secure Boot on (BootNext, as Settings' Restart into sets it;
    # the stand-in is signed by the test key, as a real bootmgfw.efi is by Microsoft), and Rudolf OS after it, first again
    run(g, "printf '\\007\\000\\000\\000\\102\\000' > /tmp/bn; dd if=/tmp/bn of=/sys/firmware/efi/efivars/BootNext-" + GG + " bs=4096 2>/dev/null; sync; echo next-set", 60)
    g.s.s.send(b'reboot -f\n'); seen = ''; end = time.time() + 400
    while time.time() < end and 'RUDOLF-WINDOWS-STANDIN' not in seen: seen += g.s.read(2)
    ok('8g. Windows Boot Manager (the stand-in) still starts from its firmware entry with Secure Boot on (BootNext=0042: its mark on the console)', 'RUDOLF-WINDOWS-STANDIN' in seen, seen[-1500:])
    up = wait_up(vm, g, 900)
    if ok('8h. ...and after it, the firmware starts Rudolf OS again (its entry first)', up):
        run(g, FIXIN, 120); cur, order, ent, byt = efi(g); started(g, '8i', '/dev/nvme0n1p6', '/dev/nvme0n1p7')
        ok('8j. the firmware: "Rudolf OS" started, BootNext used once (gone), Windows Boot Manager still in the order', cur == RENT and order[:1] == [RENT] and '0042' in order
           and 'BootNext' not in run(g, 'ls /sys/firmware/efi/efivars | grep -c BootNext; ls /sys/firmware/efi/efivars | grep BootNext', 30, False), [cur, order])
    # (the next start, from the USB stick: chosen once, as from the firmware's boot menu: Boot00B0, a USB short-form entry, and BootNext)
    run(g, "V=/sys/firmware/efi/efivars; dd if=/tmp/bfx/q/boot00b0.bin of=$V/Boot00B0-" + GG + " bs=4096 2>/dev/null; printf '\\007\\000\\000\\000\\260\\000' > /tmp/bn; dd if=/tmp/bn of=$V/BootNext-" + GG + " bs=4096 2>/dev/null; sync; ls $V | grep -E 'Boot00B0|BootNext'", 60)
    down(vm, g); vm = None
    ok('8f. Windows\' four partitions byte for byte as they were', wsums() == S0, [wsums(), S0])
    VA = os.path.abspath('bs3/vars.fd')

    # ------------------------------------------------------------ 3. from the stick: Remove Rudolf OS from this drive
    vm, g, up = boot('bs4', True, VA, pick=False); BYNEXT = True
    if up and '/dev/sda1' not in run(g, 'cat /etc/rudolf/media', 30):
        out('(BootNext to the USB short-form entry did not start the stick here: started again with QEMU\'s bootindex, which makes OVMF drop the other entries from BootOrder; the firmware entries are then not judged after the removal)')
        down(vm, g); vm, g, up = boot('bs4b', True, VA); BYNEXT = False
    if not ok('9. the stick starts again (chosen once: BootNext)' if BYNEXT else '9. the stick starts again (bootindex)', up): raise Off()
    run(g, FIXIN, 120)
    started(g, '9b', '/dev/sda1', '/dev/sda3')
    if BYNEXT: cur, order, ent, byt = efi(g); ok('9c. the firmware: still "Rudolf OS" and Windows Boot Manager in the order before the removal', RENT in order and '0042' in order, [order, ent])
    rc, lg = bg(g, 'sh /usr/lib/rudolf/install.sh beside --remove /dev/nvme0n1 --yes', 900)
    ok('10. install.sh beside --remove /dev/nvme0n1 --yes: removed (0)', rc == 0 and 'Rudolf OS was removed from /dev/nvme0n1' in lg, [rc, lg[-1500:]])
    o = run(g, 'rudolf-gpt list /dev/nvme0n1 1', 60)
    ok('10b. the table read in the computer: Windows\' four partitions only', o.count('\npart ') + o.startswith('part ') == 4 and 'RUDOLF' not in o, o)
    cur, order, ent, byt = efi(g)
    if BYNEXT: ok('10c. the firmware: no entry for Rudolf OS\'s RUDOLFBOOT left; Windows Boot Manager still in the order', RENT not in order and not any('Rudolf OS' == ent.get(n) for n in order) and '0042' in order, [order, ent])
    down(vm, g); vm = None
    ok('11. the partition table byte for byte as it was before the install (MBR, both GPT headers and entries)', table() == TB0, [table(), TB0])
    ok('11b. Windows\' four partitions byte for byte as they were', wsums() == S0, [wsums(), S0])
except Off:
    out('stopped: a step the rest depends on failed (above; screenshots and serial.txt in each start\'s folder)')
except Exception as e:
    import traceback; out('error:', e, traceback.format_exc()[-1500:]); R.append(False)
finally:
    try: vm and vm.stop()
    except Exception: pass
out(f'{sum(R)}/{len(R)} passed'); sys.exit(0 if R and all(R) else 1)
