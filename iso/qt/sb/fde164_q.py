# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 4, items 1 to 4, step 3) in QEMU: full-disk encryption on a real start, with
# OVMF and Secure Boot on, all of its start-up built from this tree (iso/systools/testkernel.sh: this tree's kernel with its
# built-in start-up and rudolf-unlock; start-up files made by the release's own writer, signed by a TEST Secure Boot key whose
# certificate is in the firmware's db, as beside63_q.py's). The system's layers and their signed release list are a
# published release's (the newest beta's).
#   1. From a USB stick (the boot image and RUDOLFDATA as partition 3, as Make a USB stick makes one), on a computer with a
#      blank internal drive: install.sh --encrypt refuses a short passphrase (the drive untouched); install.sh --encrypt
#      DISK, the passphrase on standard input, installs: Install here's MBR, RUDOLFDATA a LUKS2 volume labelled RUDOLFDATA
#      (keyslot 0 the passphrase, 1 the recovery key), no mapping left open, the passphrase and the recovery key in no line
#      of its output; the recovery key only in /run/rudolf/install/recovery-key, opening keyslot 1 alone
#      (crypt-test-recovery PART, the installer's last page).
#   2. Restarted from the drive alone: the start-up asks on the console (the serial port here); a wrong passphrase is
#      refused and asked again, the right one opens it once; the system starts on the mapping (/etc/rudolf/persist the
#      mapping, persist-raw its partition), checked block by block, the kernel locked down, the volume key in the kernel's
#      keyring and named as cryptsetup names it, nothing of the key left; the desktop comes up; the running system's helper
#      takes the recovery key (crypt-test-recovery).
#   3. An update's handover: slot b holds the release's own system, kernel included (not this tree's kernel, so the start-up
#      hands over to it by kexec, as for a real update); restarted, the start-up asks ONCE (the drive's own start), then
#      hands over, and the release's own start-up opens the volume with the key handed over: no second prompt, slot b
#      started, the desktop up again.
#   (step 4)
#   4. Recovery mode on the encrypted drive: system/r the release's own (its kernel and layers, its list signed by the official
#      key), the boot menu's Recovery mode chosen once (LoaderEntryOneShot): recovery.efi asks ONCE before its own steps, checks
#      the official recovery system with the official key and hands over to it; the release's start-up opens the volume with
#      the key handed over (no second prompt): slot r, rudolf.official=1, RUDOLFDATA the mapping, every layer checked.
#   5. Recovery mode from a USB stick on that computer: the stick's recovery.efi says the computer's own Rudolf OS is
#      encrypted, asks once, opens it and hands over to the computer's official recovery system with the computer's own boot
#      image as its media (the drive's start: rudolf.mediadisk=/dev/nvme0n1), so the release's start-up -- from before this step -- opens the volume with the key
#      handed over: one prompt in all.
#   6. The USB installer onto the encrypted drive: the stick started normally never asks about the computer's drive; Bring
#      your files' look at it finds the encrypted partition (it cannot read it), and install.sh refuses (12) with the volume
#      unchanged until "erase" is chosen; then install.sh --encrypt with a new passphrase installs again (a new volume, a new
#      recovery key); from the drive alone the old passphrase is refused and the new one opens it.
# (A rehearsal with the release's own kernel as KERNEL-DIR -- KSUFFIX=-rudolf -- runs all but 3: with one kernel there is
#  nothing to hand over to (3 is skipped with a line saying so; 4 and 5 start the recovery system in that kernel).)
#   python3 fde164_q.py KERNEL-DIR REL-DIR BOOT.ISO FIX-DIR VARS.fd
#   KERNEL-DIR: testkernel.sh's (vmlinuz); REL-DIR: the release's four layers, vmlinuz, manifest.txt, manifest.sig; BOOT.ISO:
#   the boot image made from KERNEL-DIR's kernel, its kernel bundle's options with the serial port last among the consoles
#   (console=tty0 console=ttyS0,115200: the prompt there) and rudolf.debug=1 (the serial shell); FIX-DIR: this tree's
#   install.sh, layout.sh, oscopy.sh (lib/) and drives-home (root/); VARS.fd: OVMF's variables with Microsoft's keys, the
#   test certificate in db and Secure Boot on.   (SB_PARTS, QEMU, QEMU_ACCEL as for the other checks here; root)
# Writes fde164.txt, each start's serial lines (fd*/serial.txt), screenshots, and QEMU's logs. Test passphrases only.
import os, sys, time, re, subprocess, shutil, struct
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, QT)
import sbvm
from guest import Guest
from ser import Ser
KDIR, REL, BOOTISO, FIX, VARS0 = (os.path.abspath(a) for a in sys.argv[1:6])
PARTS = os.environ.get('SB_PARTS', '/nonexistent'); MEM = int(os.environ.get('MEM', '4096'))
KSUF = os.environ.get('KSUFFIX', '-rudolf-test')   # (testkernel.sh's; a rehearsal with the release's own kernel: -rudolf)
PASS = 'Rudolf fde164 test'; WRONG = 'not the passphrase'; PASS2 = 'Rudolf fde164 again'   # (test passphrases, typed into a test drive)
LOG = open('fde164.txt', 'w'); R = []; T0 = time.time()
def out(*a):
    s = f'[{int(time.time() - T0):5d}s] ' + ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:2500] if d != '' and not c else ''))
    return bool(c)
def sh_(*a, **k): return subprocess.run(list(a), check=True, **k)
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: (re.search(rf'^{k} (.*)$', man, re.M) or re.search('()', '')).group(1)
W = os.path.abspath('w64'); shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
MIB = 2048
KV = open(f'{KDIR}/vmlinuz', 'rb').read(); _o = struct.unpack('<H', KV[526:528])[0]; KHDR = KV[_o + 512:_o + 712].split(b'\0')[0].decode(errors='replace')
SAMEK = open(f'{REL}/vmlinuz', 'rb').read() == KV
out('this tree\'s kernel:', KHDR, '/ the release\'s layers:', mv('serial'), mv('version'), mv('kernel'), '/ rehearsal (one kernel)' if SAMEK else '')

# ---------------------------------------------------------------- the internal drive (blank, 12 GiB, sparse) and the stick
DISK = os.path.abspath('w64disk.img')
with open(DISK, 'wb') as f: f.truncate(12288 * 1048576)
STICK = os.path.abspath('w64stick.img'); DMB = 2600
def slot(d):
    os.makedirs(d)
    shutil.copy(f'{KDIR}/vmlinuz', f'{d}/vmlinuz')
    for n in ('base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs', 'manifest.txt', 'manifest.sig'): shutil.copy(f'{REL}/{n}', f'{d}/{n}')
    open(f'{d}/RELEASE', 'w').write(''.join(f'{k} {mv(k)}\n' for k in ('serial', 'version', 'released', 'chromium', 'kernel')) + 'notes fde164 (this tree\'s kernel)\n')
    open(f'{d}/complete', 'w').write('1\n')
T = os.path.join(W, 'stick'); os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc')
for n, v in (('rudolf-desktop-engine', 'native'), ('rudolf-native-offered', '1'), ('rudolf-engine-default', '1'), ('installed', 'a stick made by fde164')):
    open(f'{T}/etc/{n}', 'w').write(v + '\n')
slot(f'{T}/os/system/a'); open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
sh_('chown', '-R', '1000:1000', f'{T}/home/rudolf')
sh_('truncate', '-s', f'{DMB}M', STICK + '.data'); sh_('mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, STICK + '.data'); shutil.rmtree(T)
isz = os.path.getsize(BOOTISO); st = ((isz + 511) // 512 + 2047) // 2048 * 2048
with open(BOOTISO, 'rb') as s, open(STICK, 'wb') as f: shutil.copyfileobj(s, f); f.truncate((st + DMB * MIB + 2048) * 512)
with open(STICK, 'r+b') as f:
    f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', st, DMB * MIB))
    f.seek(st * 512)
    with open(STICK + '.data', 'rb') as d: shutil.copyfileobj(d, f, 1 << 24)
os.remove(STICK + '.data')
# ---------------------------------------------------------------- the check's own disk (read-only): this tree's scripts and helper
FD = os.path.join(W, 'fix'); shutil.copytree(FIX, FD); os.makedirs(f'{FD}/q', exist_ok=True)
shutil.copy(f'{REL}/vmlinuz', f'{FD}/q/rel-vmlinuz')   # (the release's own kernel, for slot b: an update's)
open(f'{FD}/q/inplace.sh', 'w').write('''#!/bin/sh
# this tree's install scripts and the drives helper put in place of the release's (each said: the same or not)
mkdir -p /tmp/ffx; mountpoint -q /tmp/ffx || mount -o ro $(for d in /dev/vd?; do blkid $d | grep -q FDEFIX && echo $d; done | head -1) /tmp/ffx || exit 1
for f in /tmp/ffx/lib/*; do n=${f##*/}; cmp -s $f /usr/lib/rudolf/$n && s=same || s=changed; cp $f /usr/lib/rudolf/$n; chmod 755 /usr/lib/rudolf/$n; echo "lib $n: $s"; done
for f in /tmp/ffx/root/*; do n=${f##*/}; cmp -s $f /usr/lib/rudolf/root/$n && s=same || s=changed; cp $f /usr/lib/rudolf/root/$n.new && chmod 700 /usr/lib/rudolf/root/$n.new && mv -f /usr/lib/rudolf/root/$n.new /usr/lib/rudolf/root/$n; echo "root $n: $s"; done
echo inplace-done
''')
open(f'{FD}/q/slotb.sh', 'w').write(f'''#!/bin/sh
# an update installed in slot b, as rudolf-update leaves one: the release's own system (its kernel too), tried next
S=/persist/os/system; rm -rf $S/b; mkdir -p $S/b || exit 1
for n in base.sfs chromium.sfs desktop.sfs modules.sfs manifest.txt manifest.sig; do cp $S/a/$n $S/b/$n || exit 1; done
cp /tmp/ffx/q/rel-vmlinuz $S/b/vmlinuz || exit 1
printf 'serial {mv('serial')}\\nversion {mv('version')}\\nkernel {mv('kernel')}\\nnotes fde164 (the release\\047s own kernel)\\n' > $S/b/RELEASE; echo 1 > $S/b/complete
printf 'good=a\\nprev=\\nnext=b\\ntries=2\\nfailed=\\n' > $S/state; sync; cat $S/state; ls $S/b; echo slotb-done
''')
open(f'{FD}/q/recr.sh', 'w').write(f'''#!/bin/sh
# the official recovery system, system/r, as rudolf-update leaves one: the release's own (its kernel, layers and signed list)
S=/persist/os/system; R=$S/r; rm -rf $R.new; mkdir -p $R.new || exit 1
for n in base.sfs chromium.sfs desktop.sfs modules.sfs manifest.txt manifest.sig; do cp $S/a/$n $R.new/$n || exit 1; done
cp /tmp/ffx/q/rel-vmlinuz $R.new/vmlinuz || exit 1
printf 'serial {mv('serial')}\\nversion {mv('version')}\\nkernel {mv('kernel')}\\nnotes fde164 (the official recovery system)\\n' > $R.new/RELEASE
echo 'official recovery system (fde164: the release own)' > $R.new/official; echo 1 > $R.new/complete
rm -rf $R; mv $R.new $R; sync; ls $R; echo recr-done
''')
for n in os.listdir(f'{FD}/q'): os.chmod(f'{FD}/q/{n}', 0o755)
FIXIMG = os.path.abspath('w64fix.img'); sh_('truncate', '-s', '96M', FIXIMG); sh_('mkfs.ext4', '-q', '-F', '-L', 'FDEFIX', '-d', FD, FIXIMG)

# ---------------------------------------------------------------- starting a computer; its console (the serial port)
class Off(Exception): pass
def boot(tag, stick, vars_from, up=True):
    extra = ['-drive', f'file={DISK},format=raw,if=none,id=w', '-device', 'nvme,drive=w,serial=fdedisk' + ('' if stick else ',bootindex=0'),
             '-drive', f'file={FIXIMG},format=raw,if=none,id=fx,readonly=on', '-device', 'virtio-blk-pci,drive=fx,serial=ffix']
    if stick: extra += ['-device', 'qemu-xhci,id=xh', '-drive', f'file={STICK},format=raw,if=none,id=us', '-device', 'usb-storage,bus=xh.0,drive=us,serial=fstick,bootindex=0']
    vm = sbvm.VM(tag, PARTS, [], secure=True, vars_from=vars_from, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.all = ''
    sl = open(os.path.join(vm.dir, 'serial.txt'), 'w'); rd0 = g.s.read
    def rd(t=1.0):
        o = rd0(t); sl.write(o); sl.flush(); g.all += o; return o
    g.s.read = rd; g.s.read(0.3)
    return vm, g, (wait_up(vm, g) if up else None)
def wait_up(vm, g, t=1200):
    end = time.time() + t; up = False; nxt = time.time() + 20
    while time.time() < end:
        if time.time() > nxt:
            try: vm.shot(f'{int(time.time() - T0)}s')
            except Exception: pass
            nxt = time.time() + 60
        if vm.p.poll() is not None: break
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    try: vm.shot('up' if up else 'not-up')
    except Exception: pass
    return up
def wait_for(vm, g, pat, since, t):
    """the console's text from SINCE on, until PAT is in it (a regular expression); the match, else None"""
    end = time.time() + t
    while time.time() < end:
        m = re.search(pat, g.all[since:])
        if m: return m
        if vm.p.poll() is not None: return None
        g.s.read(2)
    return re.search(pat, g.all[since:])
def typed(g, s): g.s.s.send(s.encode() + b'\r'); time.sleep(0.5)
ASK = 'Type its passphrase (or its recovery key) and press Enter: '
def unlock(vm, g, keys, tag, t=1500):
    """at the start-up's prompt, KEYS typed one after another (each but the last refused); where the prompt ended"""
    s0 = len(g.all)
    for i, k in enumerate(keys):
        m = wait_for(vm, g, re.escape(ASK), s0, t if i == 0 else 600)
        if not ok(f'{tag}. the start-up asks for the passphrase on the console' + (' again' if i else ''), m, g.all[-1500:]):
            try: vm.shot(f'{tag}-noprompt')
            except Exception: pass
            return None
        s0 += m.end(); typed(g, k)
        if i < len(keys) - 1:
            m = wait_for(vm, g, r'That passphrase does not open it \(try (\d+)\)', s0, 600)
            ok(f'{tag}. a wrong passphrase refused (said: try {i + 1})', m and m.group(1) == str(i + 1), g.all[s0 - 200:][-1200:])
            if not m: return None
            s0 += m.end()
    m = wait_for(vm, g, r'\nOpened\.', s0, 600)
    ok(f'{tag}. the right passphrase opens it ("Opened.")', m, g.all[s0 - 200:][-1500:])
    return s0 + m.end() if m else None
def run(g, c, t=120, show=True):
    f = os.path.join(W, 'c.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/c64.sh', '644')
    o = g.sh('sh /tmp/c64.sh 2>&1', t)
    if show: out('$', c[:200].replace('\n', ' ; ')); out(o.rstrip()[-3500:])
    return o
def bg(g, c, t=3600):
    """a long command in the background, its output and exit status read when it ends"""
    f = os.path.join(W, 'bg.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/bg64.sh', '600')
    g.sh('rm -f /tmp/bg.rc /tmp/bg.log; (sh /tmp/bg64.sh > /tmp/bg.log 2>&1 < /dev/null; echo $? > /tmp/bg.rc; rm -f /tmp/bg64.sh) & echo started', 30)
    end = time.time() + t
    while time.time() < end:
        o = g.sh('cat /tmp/bg.rc 2>/dev/null; echo; tail -1 /tmp/bg.log 2>/dev/null', 30)
        m = re.search(r'^(\d+)$', o, re.M)
        if m: break
        out('  ...', ([l for l in o.strip().split('\n') if "''ND" not in l] or [''])[-1][:160]); time.sleep(20)
    lg = g.sh('cat /tmp/bg.log', 60); out('$', '(the command, with its test passphrase: not shown)'); out(lg.rstrip()[-5000:])
    return (int(m.group(1)) if m else None), lg
def down(vm, g):
    try: g.sh('sync; sync; echo synced', 60)
    except Exception: pass
    vm.stop(); time.sleep(2)
FIXIN = "mkdir -p /tmp/ffx; D=$(for d in /dev/vd?; do blkid $d | grep -q FDEFIX && echo $d; done | head -1); mountpoint -q /tmp/ffx || mount -o ro $D /tmp/ffx; sh /tmp/ffx/q/inplace.sh"
STAT = ("echo sb=$(cat /etc/rudolf/secureboot) media=$(cat /etc/rudolf/media) persist=$(cat /etc/rudolf/persist) raw=$(cat /etc/rudolf/persist-raw 2>/dev/null) slot=$(cat /etc/rudolf/slot) via=$(cat /etc/rudolf/bootvia 2>/dev/null); "
        "echo lockdown=$(cat /sys/kernel/security/lockdown 2>/dev/null); echo unverified=[$(cat /etc/rudolf/unverified | tr '\\n' ' ')]; uname -r; uname -v")
def kernel_is(tag, o, suf, hdr):
    ok(f'{tag}: Secure Boot on and the kernel locked down; ' + ('this tree\'s kernel' if hdr == KHDR else 'the release\'s own kernel') + f' ({hdr[:60]}...)',
       'sb=1 ' in o and '[integrity]' in o and re.search(rf'^\S+{suf}$', o, re.M) and re.search(r'^(#\d+ .*)$', o, re.M) and re.search(r'^(#\d+ .*)$', o, re.M).group(1).strip() in hdr, o)
def desktop(tag, g):
    o = run(g, "for i in $(seq 1 150); do D=$(cat /run/rudolf/start-logs 2>/dev/null); [ -s \"$D/desktop-up\" ] && break; sleep 5; done; echo start=$D; echo up=$(cat $D/desktop-up 2>/dev/null)", 800)
    return ok(f'{tag}. the desktop came up (this start\'s desktop-up, as t163h_t.py judges it)', re.search(r'^up=\S+', o, re.M), o)

GUID = '4a67b082-0a4c-41cf-b6c7-440b29bb8c4f'   # (systemd-boot's variables: the boot menu)
def set_var(g, name, value):
    """the boot menu's variable NAME set from the running system (LoaderEntryOneShot: the next start's entry, once)"""
    p = os.path.join(W, f'{name}.var'); open(p, 'wb').write(struct.pack('<I', 7) + (value + '\0').encode('utf-16-le')); g.put(p, f'/tmp/{name}.var', '644')
    return run(g, f"V=/sys/firmware/efi/efivars; mountpoint -q $V || mount -t efivarfs efivarfs $V; f=$V/{name}-{GUID}; [ -e $f ] && chattr -i $f 2>/dev/null; "
                  f"cat /tmp/{name}.var > $f; echo rc=$?; od -An -c $f | head -3", 30)
CMDL = "; echo cmdline=[$(cat /proc/cmdline)]"
def recovery_seen(tag, s0, stick):
    """(Recovery mode: asked once in this start, the official recovery system checked and started; the start-up's words)"""
    a = g.all[s0:]
    ok(f'{tag}. asked ONCE in this start (recovery.efi\'s prompt), opened once', a.count(ASK) == 1 and a.count('\nOpened.') == 1, [a.count(ASK), a.count('\nOpened.')])
    if stick:
        ok(f'{tag}. the stick\'s recovery.efi said the computer\'s own Rudolf OS is encrypted, and asked for it', 'recovery mode from a USB stick - this computer\'s own Rudolf OS is encrypted (/dev/nvme0n1p3)' in a, a[-1500:])
    ok(f'{tag}. recovery.efi checked the official recovery system with the official key and started it', 'starting the official recovery system (release ' + mv('serial') in a and 'Recovery mode refused' not in a, a[-1500:])

vm = None; g = None; RK = None; LUUID = None
try:
    # ------------------------------------------------------------ 1. from the stick: Install here, encrypted
    vm, g, up = boot('fd1', True, VARS0)
    if not ok('1. the USB stick starts with Secure Boot on (shim, the menu and rudolf.efi signed by the test key in db)', up): raise Off()
    o = run(g, STAT, 60); kernel_is('1b', o, KSUF, KHDR)
    ok('1c. started from the stick (/dev/sda1, RUDOLFDATA /dev/sda3, plain), slot a, every layer checked against its signed list',
       'media=/dev/sda1 ' in o and 'persist=/dev/sda3 ' in o and 'slot=a ' in o and 'unverified=[]' in o, o)
    o = run(g, FIXIN, 120)
    ok('1d. this tree\'s install.sh, layout.sh, oscopy.sh and drives-home in place', 'inplace-done' in o, o)
    o = run(g, "for b in /sys/block/nvme*n1; do echo ${b##*/} $(cat $b/device/serial); done; command -v cryptsetup; cryptsetup --version; grep -c dm_crypt /proc/modules; ls /dev/mapper/control", 60)
    ok('1e. the blank internal drive (nvme0n1); cryptsetup in the base layer; the device mapper', 'nvme0n1 fdedisk' in o and re.search(r'cryptsetup 2\.\d', o) and '/dev/mapper/control' in o, o)
    o = run(g, "printf 'short12\\n' | sh /usr/lib/rudolf/install.sh --encrypt /dev/nvme0n1; echo rc=$?; cmp -n 1048576 /dev/nvme0n1 /dev/zero && echo blank", 120)
    ok('2. install.sh --encrypt with a 7-character passphrase: refused (2), said, the drive untouched', 'rc=2' in o and 'too short' in o and re.search(r'^blank$', o, re.M), o)
    rc, lg = bg(g, f"printf '%s\\n' '{PASS}' | sh /usr/lib/rudolf/install.sh --encrypt /dev/nvme0n1", 3600)
    if not ok('3. install.sh --encrypt /dev/nvme0n1 (the passphrase on standard input): installed (0), "Encrypted (LUKS2)"', rc == 0 and 'Encrypted (LUKS2)' in lg, [rc, lg[-1500:]]): raise Off()
    o = run(g, "cat /run/rudolf/install/recovery-key; stat -c '%a %U' /run/rudolf/install/recovery-key; df /run/rudolf/install | tail -1 | awk '{print \"fs \" $1}'", 60, False)
    m = re.search(r'^([0-9]{6}(?:-[0-9]{6}){7})$', o, re.M)
    ok('3b. the recovery key (eight groups of six digits) only in /run/rudolf/install/recovery-key: root\'s, 0600, in memory', m and re.search(r'^600 root$', o, re.M) and re.search(r'^fs (tmpfs|none|run)', o, re.M), re.sub(r'[0-9]{6}-', 'NNNNNN-', o))
    RK = m.group(1) if m else ''
    ok('3c. neither the passphrase nor the recovery key in any line of the install\'s output', PASS not in lg and (not RK or (RK not in lg and RK.replace('-', '') not in lg)), '(found)')
    o = run(g, "cryptsetup luksDump /dev/nvme0n1p3 | grep -E '^(Version|Label|UUID):|^  [0-9]+: luks2|Cipher:|PBKDF:'; ls /dev/mapper; echo type=$(od -An -tx1 -j482 -N1 /dev/nvme0n1 | tr -d ' '); cat /run/rudolf/install/rudolfdata.guid", 60)
    LUUID = (re.search(r'^UUID:\s+(\S+)', o, re.M) or re.search('()', '')).group(1)
    ok('3d. partition 3 (Install here\'s MBR entry 3, type 83) a LUKS2 volume labelled RUDOLFDATA, keyslots 0 and 1, AES-XTS; no mapping left open',
       re.search(r'^Version:\s+2$', o, re.M) and re.search(r'^Label:\s+RUDOLFDATA$', o, re.M) and re.search(r'^  0: luks2', o, re.M) and re.search(r'^  1: luks2', o, re.M)
       and 'aes-xts-plain64' in o and LUUID and 'rdnew-' not in o and 'type=83' in o, o)
    o = run(g, f"printf '%s\\n' '{RK}' | /usr/lib/rudolf/root/drives-home crypt-test-recovery nvme0n1p3; echo rc=$?; printf '%s\\n' '{PASS}' | /usr/lib/rudolf/root/drives-home crypt-test-recovery nvme0n1p3; echo rc=$?", 300, False)
    out('(crypt-test-recovery, the recovery key then the passphrase:)', re.findall(r'^rc=\d+$', o, re.M))
    rcs = re.findall(r'^rc=(\d+)$', o, re.M)
    ok('3e. the installer\'s last page: crypt-test-recovery takes the recovery key (keyslot 1), and not the passphrase', rcs[:1] == ['0'] and len(rcs) == 2 and rcs[1] != '0', o.replace(RK, 'RK'))
    down(vm, g); vm = None
    with open(DISK, 'rb') as f:
        mbr = f.read(512); p3 = struct.unpack('<II', mbr[446 + 32 + 8:446 + 32 + 16])[0]; f.seek(p3 * 512); hd = f.read(6)
    ok('3f. read on the host: partition 3 begins with a LUKS2 header (not an ext4 file system)', hd == b'LUKS\xba\xbe', hd)

    # ------------------------------------------------------------ 2. from the drive alone: the prompt
    vm, g, _ = boot('fd2', False, VARS0, up=False)
    e = unlock(vm, g, [WRONG, PASS], '4')
    if e is None: raise Off()
    ok('4d. asked twice in all (the wrong one, then the right one), opened once', g.all.count(ASK) == 2 and g.all.count('\nOpened.') == 1, [g.all.count(ASK), g.all.count('\nOpened.')])
    if not ok('5. the system starts from the encrypted drive', wait_up(vm, g)): raise Off()
    o = run(g, STAT, 60); kernel_is('5b', o, KSUF, KHDR)
    ok('5c. RUDOLFDATA the mapping (/etc/rudolf/persist /dev/mapper/rudolfdata), its partition nvme0n1p3 (persist-raw); slot a; every layer checked',
       'persist=/dev/mapper/rudolfdata ' in o and 'raw=/dev/nvme0n1p3 ' in o and 'slot=a ' in o and 'unverified=[]' in o, o)
    run(g, FIXIN, 120, False)
    o = run(g, "cryptsetup status rudolfdata; dmsetup info -c --noheadings -o name,uuid rudolfdata 2>/dev/null || cat /sys/block/dm-0/dm/uuid; cryptsetup luksUUID /dev/nvme0n1p3 | tr -d -; cat /persist/etc/rudolfdata.guid; "
               "awk '$2 == \"/persist\" {print $1}' /proc/mounts; ls -la /etc/rudolf-volkey /tmp/rudolf-volkey.cpio /tmp/ho-initrd 2>&1 | grep -vc 'No such'; grep -iE 'encrypt|key|RUDOLFDATA' /etc/rudolf/initramfs.log | tail -8", 60)
    u = (re.search(r'^([0-9a-f]{32})$', o, re.M) or re.search('()', '')).group(1)
    ok('5d. the volume mapped as cryptsetup maps it: LUKS2, aes-xts-plain64, its key in the kernel\'s keyring, on nvme0n1p3, named CRYPT-LUKS2-<uuid>-rudolfdata',
       re.search(r'type:\s+LUKS2', o) and re.search(r'cipher:\s+aes-xts-plain64', o) and re.search(r'key location:\s+keyring', o) and re.search(r'device:\s+/dev/nvme0n1p3', o)
       and u and f'CRYPT-LUKS2-{u}-rudolfdata' in o, o)
    ok('5e. its record luks:UUID (the installer\'s) and /persist on the mapping; nothing of the key left (no volkey, no handover file)',
       LUUID and f'luks:{LUUID}' in o and re.search(r'^/dev/(mapper/rudolfdata|dm-\d+)$', o, re.M) and re.search(r'^0$', o, re.M), o)
    desktop('5f', g)
    o = run(g, f"printf '%s\\n' '{RK}' | /usr/lib/rudolf/root/drives-home crypt-test-recovery; echo rc=$?", 300, False)
    ok('5g. the running system\'s helper (Settings › Security › Drive encryption\'s Check the recovery key): the recovery key opens it', re.search(r'^rc=0$', o, re.M), o.replace(RK, 'RK'))
    if SAMEK:
        out('(a rehearsal with one kernel: nothing to hand over to; 6 needs this tree\'s kernel)')
    else:
        # -------------------------------------------------------- 3. an update's handover: one prompt, not two
        o = run(g, 'sh /tmp/ffx/q/slotb.sh', 600)
        if not ok('6. slot b: the release\'s own system (its kernel too), tried next (next=b)', 'slotb-done' in o and 'next=b' in o, o): raise Off()
        s0 = len(g.all); g.s.s.send(b'sync; reboot -f\n')
        e = unlock(vm, g, [PASS], '7')
        if e is None: raise Off()
        if not ok('7c. ...then the handover, and the release\'s own system starts', wait_up(vm, g)): raise Off()
        ok('7d. asked ONCE in this start: the handover\'s kernel opened the volume with the key handed over, no second prompt', g.all[s0:].count(ASK) == 1 and g.all[s0:].count('\nOpened.') == 1, [g.all[s0:].count(ASK)])
        o = run(g, STAT, 60)
        rh = (re.search(r'^(#\d+ .*)$', o, re.M) or re.search('()', '')).group(1)
        rv = open(f'{REL}/vmlinuz', 'rb').read(); ro = struct.unpack('<H', rv[526:528])[0]; RHDR = rv[ro + 512:ro + 712].split(b'\0')[0].decode(errors='replace')
        kernel_is('7e', o, '-rudolf', RHDR)
        ok('7f. slot b (the update), RUDOLFDATA the mapping again on nvme0n1p3, every layer checked', 'slot=b ' in o and 'persist=/dev/mapper/rudolfdata ' in o and 'raw=/dev/nvme0n1p3 ' in o and 'unverified=[]' in o, o)
        o = run(g, "grep -iE 'key handed over|asking|encrypt' /etc/rudolf/initramfs.log | tail -6; grep -E 'handing over to slot b' /persist/var/log/boot-decisions.log | tail -2; "
                   "ls -la /etc/rudolf-volkey /tmp/rudolf-volkey.cpio /tmp/ho-initrd 2>&1 | grep -vc 'No such'", 60)
        ok('7g. the start-up\'s own words: the first kernel handed over to slot b; the release\'s opened RUDOLFDATA "with the key handed over"; nothing of the key left',
           'opened with the key handed over' in o and 'handing over to slot b' in o and 'asking' not in o and re.search(r'^0$', o, re.M), o)
        desktop('7h', g)
    # ------------------------------------------------------------ 4. Recovery mode on the encrypted drive (recovery.efi)
    run(g, FIXIN, 120, False)
    o = run(g, 'sh /tmp/ffx/q/recr.sh', 900)
    if not ok('8. system/r: the release\'s own system (its kernel, its four layers, its list signed by the official key), marked official', 'recr-done' in o, o): raise Off()
    o = set_var(g, 'LoaderEntryOneShot', 'rudolf-recovery.conf')
    ok('8b. the boot menu\'s next start set to Recovery mode, once (LoaderEntryOneShot)', 'rc=0' in o, o)
    s0 = len(g.all); g.s.s.send(b'sync; reboot -f\n')
    e = unlock(vm, g, [PASS], '9')
    if e is None: raise Off()
    if not ok('9c. ...the official recovery system starts', wait_up(vm, g)): raise Off()
    recovery_seen('9d', s0, False)
    o = run(g, STAT + CMDL, 60)
    rv = open(f'{REL}/vmlinuz', 'rb').read(); ro = struct.unpack('<H', rv[526:528])[0]; RHDR = rv[ro + 512:ro + 712].split(b'\0')[0].decode(errors='replace')
    kernel_is('9e', o, '-rudolf' if not SAMEK else KSUF, RHDR)
    ok('9f. slot r, the official one (rudolf.official=1, rudolf.recovery=1); RUDOLFDATA the mapping on nvme0n1p3; started from the drive (its image, nvme0n1); every layer checked',
       'slot=r ' in o and 'rudolf.official=1' in o and 'rudolf.recovery=1' in o and 'persist=/dev/mapper/rudolfdata ' in o and 'raw=/dev/nvme0n1p3 ' in o and re.search(r'media=/dev/nvme0n1(p1)? ', o) and 'unverified=[]' in o, o)
    o = run(g, "grep -iE 'key handed over|asking|encrypt' /etc/rudolf/initramfs.log | tail -6; grep -E 'official recovery' /persist/var/log/boot-decisions.log | tail -2; "
               "ls -la /etc/rudolf-volkey /tmp/rudolf-volkey.cpio /tmp/ho-initrd 2>&1 | grep -vc 'No such'", 60)
    if SAMEK:
        ok('9g. (one kernel: the recovery system started in recovery.efi\'s own kernel) the start-up\'s words; nothing of the key left', 'system/r checked -> slot r' in o and re.search(r'^0$', o, re.M), o)
    else:
        ok('9g. recovery.efi chose system/r, and the release\'s start-up (its kernel: 9e) opened RUDOLFDATA "with the key handed over"; nothing of the key left',
           'opened with the key handed over' in o and 'system/r checked -> slot r' in o and 'asking' not in o and re.search(r'^0$', o, re.M), o)
    # ------------------------------------------------------------ 5. Recovery mode from a USB stick on the encrypted computer
    o = set_var(g, 'LoaderEntryOneShot', 'rudolf-recovery.conf')
    ok('10. the next start set to Recovery mode once more (this time the stick\'s menu takes it)', 'rc=0' in o, o)
    down(vm, g); vm = None
    vm, g, _ = boot('fd3', True, os.path.abspath('fd2/vars.fd'), up=False); s0 = 0
    e = unlock(vm, g, [PASS], '11')
    if e is None: raise Off()
    if not ok('11c. ...the computer\'s official recovery system starts', wait_up(vm, g)): raise Off()
    recovery_seen('11d', s0, True)
    o = run(g, STAT + CMDL, 60)
    kernel_is('11e', o, '-rudolf' if not SAMEK else KSUF, RHDR)
    if SAMEK:
        ok('11f. slot r, official, on the computer\'s mapping (nvme0n1p3); started in the stick\'s kernel (one kernel), the stick its media',
           'slot=r ' in o and 'rudolf.official=1' in o and 'persist=/dev/mapper/rudolfdata ' in o and 'raw=/dev/nvme0n1p3 ' in o and 'unverified=[]' in o, o)
    else:
        ok('11f. slot r, official, on the computer\'s mapping (nvme0n1p3); the handover named the computer\'s own boot image (the drive\'s start, Install here\'s: rudolf.mediadisk=/dev/nvme0n1), not the stick',
           'slot=r ' in o and 'rudolf.official=1' in o and re.search(r'rudolf\.mediadisk=/dev/nvme0n1[ \]]', o) and re.search(r'media=/dev/nvme0n1 ', o) and 'persist=/dev/mapper/rudolfdata ' in o and 'raw=/dev/nvme0n1p3 ' in o and 'unverified=[]' in o, o)
        o = run(g, "grep -iE 'key handed over|asking|encrypt' /etc/rudolf/initramfs.log | tail -6; ls -la /etc/rudolf-volkey /tmp/rudolf-volkey.cpio /tmp/ho-initrd 2>&1 | grep -vc 'No such'", 60)
        ok('11g. the release\'s start-up opened it "with the key handed over"; nothing of the key left', 'opened with the key handed over' in o and 'asking' not in o and re.search(r'^0$', o, re.M), o)
    down(vm, g); vm = None
    # ------------------------------------------------------------ 6. the USB installer onto the encrypted drive
    vm, g, up = boot('fd4', True, os.path.abspath('fd3/vars.fd'))
    if not ok('12. the stick starts normally (no Recovery mode)', up): raise Off()
    ok('12b. ...and never asked about the computer\'s encrypted drive', ASK not in g.all, g.all[-1500:])
    o = run(g, STAT, 60)
    ok('12c. the stick\'s own system and files (/dev/sda1, /dev/sda3)', 'media=/dev/sda1 ' in o and 'persist=/dev/sda3 ' in o, o)
    run(g, FIXIN, 120, False)
    o = run(g, "sh /usr/lib/rudolf/bringfiles.sh scan nvme0n1; echo rc=$?; ls /dev/mapper", 600)
    ok('12d. Bring your files\' look at the drive: its encrypted partition found (kind luks: not readable), nothing opened', '"kind":"luks"' in o and re.search(r'^rc=0$', o, re.M) and 'rudolfdata' not in o.split('rc=')[-1], o)
    o = run(g, f"printf '%s\\n' '{PASS2}' | sh /usr/lib/rudolf/install.sh --encrypt /dev/nvme0n1; echo rc=$?; cryptsetup luksUUID /dev/nvme0n1p3", 600, False)
    out('(install.sh --encrypt before erase was chosen:)', o.replace(PASS2, 'P2')[-1200:])
    ok('12e. install.sh refuses (12) until the person chooses: it says the drive holds files it cannot read; the volume unchanged', 'rc=12' in o and 'Nothing was erased' in o and LUUID and re.search(rf'^{re.escape(LUUID)}$', o, re.M), o.replace(PASS2, 'P2'))
    o = run(g, "sh /usr/lib/rudolf/bringfiles.sh decide nvme0n1 erase; echo rc=$?", 60)
    ok('12f. "Erase without keeping" chosen (bringfiles.sh decide erase)', re.search(r'^rc=0$', o, re.M), o)
    rc, lg = bg(g, f"printf '%s\\n' '{PASS2}' | sh /usr/lib/rudolf/install.sh --encrypt /dev/nvme0n1", 3600)
    if not ok('13. install.sh --encrypt over the encrypted drive: installed (0), "Encrypted (LUKS2)"', rc == 0 and 'Encrypted (LUKS2)' in lg, [rc, lg[-1500:]]): raise Off()
    ok('13b. neither the new passphrase nor the old one in its output', PASS2 not in lg and PASS not in lg, '(found)')
    o = run(g, "cat /run/rudolf/install/recovery-key; cryptsetup luksDump /dev/nvme0n1p3 | grep -E '^(Label|UUID):|^  [0-9]+: luks2'; ls /dev/mapper", 60, False)
    nu = (re.search(r'^UUID:\s+(\S+)', o, re.M) or re.search('()', '')).group(1); rk2 = (re.search(r'^([0-9]{6}(?:-[0-9]{6}){7})$', o, re.M) or re.search('()', '')).group(1)
    ok('13c. a new volume (a new UUID), labelled RUDOLFDATA, keyslots 0 and 1; a new recovery key; no mapping left open',
       nu and nu != LUUID and re.search(r'^Label:\s+RUDOLFDATA$', o, re.M) and re.search(r'^  1: luks2', o, re.M) and rk2 and rk2 != RK and 'rdnew-' not in o, re.sub(r'[0-9]{6}-', 'NNNNNN-', o))
    down(vm, g); vm = None
    vm, g, _ = boot('fd5', False, os.path.abspath('fd4/vars.fd'), up=False)
    e = unlock(vm, g, [PASS, PASS2], '14')
    if e is None: raise Off()
    if not ok('14c. the system starts from the drive installed again', wait_up(vm, g)): raise Off()
    o = run(g, STAT + "; cat /persist/etc/rudolfdata.guid", 60)
    ok('14d. RUDOLFDATA the new volume\'s mapping (its record luks:UUID), slot a, every layer checked', 'persist=/dev/mapper/rudolfdata ' in o and 'raw=/dev/nvme0n1p3 ' in o and f'luks:{nu}' in o and 'slot=a ' in o and 'unverified=[]' in o, o)
    down(vm, g); vm = None
except Off:
    out('stopped: a step the rest depends on failed (above; screenshots and serial.txt in each start\'s folder)')
except Exception as e:
    import traceback; out('error:', e, traceback.format_exc()[-1500:]); R.append(False)
finally:
    try: vm and vm.stop()
    except Exception: pass
out(f'{sum(R)}/{len(R)} passed'); sys.exit(0 if R and all(R) else 1)
