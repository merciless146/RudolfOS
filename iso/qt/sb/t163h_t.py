# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 13; the owner, 2026-11-30: the Dell Latitude 5400 stops at the logo after an
# update, in Recovery mode, and after a fresh install from a stick with updates). In QEMU on the published releases, an
# installed computer (its drive written as Install here writes it: the disc image, partition 1 cleared, RUDOLFDATA as
# partition 3) started by the firmware from that drive, with nothing else plugged in, each start left to run on its own and
# read afterwards from the drive (var/log/starts, the start-up's decisions, the slot state), so the test changes nothing in
# the system it watches:
#   A. the 1.6.3 disc image installed, no update: 1.6.3's own system, no handover (the start-up checks and the setup fixes
#      of 1.6.3 on an internal drive, the owner's other theory);
#   B. the 1.6.2 disc image installed, the 1.6.3 update downloaded and waiting (next, 2 tries): the restart after an update;
#   C. the 1.6.2 disc image with 1.6.3 as the installed system (good): Install here from a stick with the update on it;
#   D. C on an NVMe drive instead of SATA (AHCI).
# For each: did the start-up hand over, did the new system's own start-up arrive (rudolf-init's start record), did the
# desktop come up (starts/0/desktop-up), and what the start-up and the session said; screenshots along the way.
# Secure Boot is off (QEMU's own OVMF): the handover is the same kexec, without the firmware's key check.
#   python3 t163h_t.py OLD.iso NEW.iso SLOT-DIR [A,B,C,D]   (QEMU, SB_PARTS as for t160; root for debugfs; QEMU_ACCEL=kvm)
#   SLOT-DIR: the update's vmlinuz, four layers, manifest.txt and manifest.sig
import os, sys, time, re, subprocess, shutil, struct
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import sbvm
OLD, NEW, SLOT = (os.path.abspath(a) for a in sys.argv[1:4]); WHICH = (sys.argv[4] if len(sys.argv) > 4 else 'A,B,C,D').split(',')
PARTS = os.environ.get('SB_PARTS', '/nonexistent'); MEM = int(os.environ.get('MEM', '4096')); RUN = int(os.environ.get('RUN_S', '480'))
LOG = open('t163h.txt', 'w'); R = []
def out(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:2000] if d != '' and not c else ''))
man = open(f'{SLOT}/manifest.txt').read(); mv = lambda k: (re.search(rf'^{k} (.*)$', man, re.M) or [None, ''])[1]
out('update in the slot:', mv('serial'), mv('version'), '/ old image', os.path.basename(OLD), '/ new image', os.path.basename(NEW))
DMB = 6000

def drive(path, iso, slot_state):
    """the drive as Install here leaves it (install.sh, layout.sh layout_installed): the image, partition 1 cleared, a disk
    signature of its own, RUDOLFDATA (partition 3) with home/rudolf, os, etc and the new installation's engine files"""
    img = os.path.getsize(iso); secs = (img + 511) // 512; start = (secs + 2047) // 2048 * 2048
    total = start + DMB * 2048 + 2048
    with open(iso, 'rb') as s, open(path, 'wb') as f: shutil.copyfileobj(s, f); f.truncate(total * 512)
    T = path + '.tree'; shutil.rmtree(T, ignore_errors=True)
    for d in ('home/rudolf', 'os', 'etc'): os.makedirs(f'{T}/{d}')
    for n, v in (('rudolf-desktop-engine', 'native'), ('rudolf-native-offered', '1'), ('rudolf-engine-default', '1'), ('installed', 'installed by t163h')):
        open(f'{T}/etc/{n}', 'w').write(v + '\n')
    if slot_state:
        d = f'{T}/os/system/a'; os.makedirs(d)
        for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs', 'manifest.txt', 'manifest.sig'): shutil.copy(f'{SLOT}/{n}', f'{d}/{n}')
        open(f'{d}/RELEASE', 'w').write(''.join(f'{k} {mv(k)}\n' for k in ('serial', 'version', 'released', 'chromium', 'kernel', 'notes')))
        open(f'{d}/complete', 'w').write('1\n'); open(f'{T}/os/system/state', 'w').write(slot_state)
    subprocess.run(['chown', '-R', '1000:1000', f'{T}/home/rudolf'], check=True)
    D = path + '.data'; subprocess.run(['truncate', '-s', f'{DMB}M', D], check=True)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, D], check=True); shutil.rmtree(T)
    sig = os.urandom(4)
    with open(path, 'r+b') as f:
        f.seek(440); f.write(sig if sig != b'\0\0\0\0' else b'\1\2\3\4')
        f.seek(446); f.write(bytes(16))
        f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', start, DMB * 2048))
        f.seek(510); f.write(b'\x55\xaa'); f.seek(start * 512)
        with open(D, 'rb') as d: shutil.copyfileobj(d, f)
    os.remove(D); return start

def read_back(path, start, tag):
    """RUDOLFDATA read afterwards, with debugfs: the starts, the start-up's decisions and log, the slot state"""
    D = path + '.p3'
    with open(path, 'rb') as f, open(D, 'wb') as o:
        f.seek(start * 512); left = DMB * 2048 * 512
        while left: b = f.read(min(left, 1 << 24)); o.write(b); left -= len(b)
    X = os.path.abspath(f'{tag}.logs'); shutil.rmtree(X, ignore_errors=True); os.makedirs(X)
    for p in ('/var/log', '/os/system/state', '/etc'):
        subprocess.run(['debugfs', '-R', f'rdump {p} {X}', D], capture_output=True)
    os.remove(D)
    rd = lambda p: open(f'{X}/{p}', errors='replace').read() if os.path.isfile(f'{X}/{p}') else ''
    return X, rd

SCEN = {
    'A': ('the 1.6.3 disc image installed, no update (no handover)', NEW, None, 'ahci'),
    'B': ('1.6.2 installed, the 1.6.3 update waiting (the restart after an update)', OLD, 'good=\nprev=\nnext=a\ntries=2\nfailed=\n', 'ahci'),
    'C': ('1.6.2 image with 1.6.3 installed (Install here from a stick with updates)', OLD, 'good=a\nprev=\nnext=\ntries=0\nfailed=\n', 'ahci'),
    'D': ('C on NVMe', OLD, 'good=a\nprev=\nnext=\ntries=0\nfailed=\n', 'nvme'),
}
for k in WHICH:
    what, iso, st, bus = SCEN[k]; tag = f't163h{k}'; out(f'\n== {k}. {what}')
    DRV = os.path.abspath(f'{tag}.img'); start = drive(DRV, iso, st)
    extra = ['-drive', f'file={DRV},format=raw,if=none,id=d0']
    extra += ['-device', 'nvme,drive=d0,serial=rudolf163h,bootindex=0'] if bus == 'nvme' else ['-device', 'ide-hd,drive=d0,bus=ide.0,bootindex=0']
    vm = sbvm.VM(tag, PARTS, [], secure=False, mem=MEM, extra=extra)
    t0 = time.time()
    for at in (40, 90, 150, 240, 360, RUN):
        while time.time() - t0 < at: time.sleep(2)
        try: vm.shot(f'{at}s')
        except Exception as e: out('screenshot', at, e)
    # a clean shutdown where something listens (the desktop's power button), then off
    try: vm.q.cmd('system_powerdown')
    except Exception: pass
    for _ in range(60):
        if vm.p.poll() is not None: break
        time.sleep(2)
    vm.stop(); time.sleep(2)
    X, rd = read_back(DRV, start, tag)
    dec = rd('log/boot-decisions.log'); state = rd('state')
    s0 = rd('log/starts/0/start.txt'); up = rd('log/starts/0/desktop-up'); sess = rd('log/starts/0/session.log'); ilog = rd('log/starts/0/initramfs.log')
    out('start-up decisions:', dec.strip()[-1200:] or '(none)'); out('state:', state.strip().replace('\n', ' ') or '(none)')
    out('starts/0:', s0.strip().replace('\n', ' | ')[:800] or '(none)'); out('desktop-up:', up.strip() or '(none)')
    out('start-up said:', ilog.strip()[-1500:] or '(none)'); out('session (last lines):', '\n'.join(sess.strip().split('\n')[-25:]) or '(none)')
    out('starts kept:', sorted(os.listdir(f'{X}/log/starts')) if os.path.isdir(f'{X}/log/starts') else '(none)')
    handed = 'handing over to slot a' in dec
    if k == 'A':
        ok(f'{k}. no handover', not handed, dec[-400:])
    else:
        ok(f'{k}. the start-up handed over to the update (slot a)', handed, dec[-400:])
        ok(f'{k}. ...and the update\'s own start arrived (its start record: slot a)', re.search(r'^slot=a$', s0, re.M) is not None, s0[:400])
    ok(f'{k}. the desktop came up (starts/0/desktop-up)', up.strip() != '', sess[-600:])
    os.remove(DRV)
out(f'\n{sum(R)}/{len(R)} passed'); sys.exit(0 if all(R) else 1)
