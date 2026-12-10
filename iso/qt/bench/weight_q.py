#!/usr/bin/env python3
# Rudolf OS weight benchmark (docs/weight-benchmark.md): one live image, one QEMU machine, its idle weight.
#
# The same machine for every system: q35 with UEFI (OVMF, no Secure Boot), 2 vCPU, 4096 MB, no disk (the image is
# booted live, nothing installed), virtio-gpu at 1280x800, a virtio-balloon whose statistics are polled every 2 s (the
# interval set on the running device through QMP: on QEMU 8.2, the runner's, the property on the command line is only
# stored and the timer that asks the guest never starts, so every counter came back zero),
# KVM when /dev/kvm exists and TCG (tcg,thread=multi) when it does not (the results say which).
#
#   python3 weight_q.py IMAGE.iso --label "Lubuntu 26.04.1" [--out DIR]      an ISO: booted live from the CD
#   python3 weight_q.py REL-DIR   --label "Rudolf OS ... Native" --engine native
#        (Rudolf OS has no live ISO: it is started from its release files the way its own QEMU tests start it -- the
#         kernel with its sfs layers in slot a of a small drive -- and --engine writes /persist/etc/rudolf-desktop-engine
#         before the first boot, as qt/sb/kt161_t.py does: chromium (default), native, or lite for the WebKit desktop)
#   python3 weight_q.py IMAGE --sizes-only     the disk numbers alone (no boot)
#
# Boot: wait for the desktop. An ISO's desktop is the screen (it stops changing for 60 s: samples every 10 s,
# differing over 0.05 % of the pixels counts as a change, so a clock or a CPU graph tick does not hold it off). Rudolf
# OS's is the guest's own word, /run/rudolf/bootok over the serial console, as its own QEMU tests wait for it: QEMU's
# dump of Rudolf's KMS-driven virtio-gpu is one colour, so its screen can never say the desktop is up.
# Then 5 minutes idle, then twelve samples 10 s apart of qom-get /machine/peripheral/balloon0 guest-stats. used =
# total - available, used without cache = total - free - disk-caches; the median of each is reported. No statistics
# after 3 minutes is "not measurable this way" and nothing is estimated. Rudolf OS's kernel has no balloon driver: its
# memory is its own /proc/meminfo over the serial console, the same twelve readings in the same window, and its state
# says so. The machine's own CPU during the samples (the QEMU process's utime + stime, as a percent of one vCPU) is
# reported for every system, whatever its memory method, so Rudolf OS's three rows have theirs too. Where the guest's
# console answers (Rudolf OS's), the guest's own /proc/stat is read at both ends of that same window too, so the two
# can be compared: the guest's busy time says whether the machine itself was working or QEMU was. One screenshot of
# the idle desktop is saved as proof (one colour for Rudolf OS: the same dump limit).
import argparse, json, os, re, shutil, statistics, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, QT)
from qmp import QMP
from PIL import Image, ImageChops

W, H = 1280, 800
MEM, SMP = 4096, 2
IDLE = int(os.environ.get('WB_IDLE', '300'))          # five minutes idle once the desktop has settled
SETTLE_NEED = int(os.environ.get('WB_SETTLE', '6'))   # ...after a minute (6 x 10 s) with no change
SAMPLE_EVERY, SAMPLES = 10, 12                        # two minutes of samples
BALLOON_WAIT = int(os.environ.get('WB_BALLOON_WAIT', '180'))
BOOT_MAX = int(os.environ.get('WB_BOOT_MAX', '3600'))


def log(*a):
    print(' '.join(str(x) for x in a), flush=True)


def qemu_bin():
    q = os.environ.get('QEMU')
    c = []
    if q:
        c += [os.path.join(q, 'build', 'qemu-system-x86_64'), os.path.join(q, 'qemu-system-x86_64')]
    c.append(shutil.which('qemu-system-x86_64') or '')
    for p in c:
        if p and os.path.isfile(p) and os.access(p, os.X_OK):
            return p
    raise SystemExit('weight_q: no qemu-system-x86_64 (set QEMU)')


def firmware():
    for p in (os.environ.get('OVMF_CODE'), os.path.join(os.environ.get('SB_PARTS', '/nonexistent'), 'OVMF_CODE_4M.fd'),
              '/usr/share/OVMF/OVMF_CODE_4M.fd', '/usr/share/OVMF/OVMF_CODE.fd',
              '/usr/share/edk2/x64/OVMF_CODE.4m.fd', '/usr/share/edk2/ovmf/OVMF_CODE.fd'):
        if p and os.path.isfile(p):
            return p
    raise SystemExit('weight_q: no OVMF firmware (set OVMF_CODE to an OVMF code image)')


def accel():
    return 'kvm' if os.path.exists('/dev/kvm') else 'tcg,thread=multi'


# --- disk: the system image inside an image, its size compressed and unpacked -------------------------------------
def squashfs_at(f, off):
    """the squashfs superblock at off, if there is a sound one there: (bytes_used, block_size)"""
    f.seek(off); h = f.read(96)
    if len(h) < 96 or h[:4] != b'hsqs':
        return None
    import struct
    used, = struct.unpack('<Q', h[40:48])
    block, = struct.unpack('<I', h[12:16])
    if not (1 << 12) <= block <= (1 << 20) or used < 4096 or used > (1 << 40):
        return None
    return used, block


def find_squash(f, size):
    """every squashfs image in a file, 4 KiB aligned: the largest is the system's"""
    found, off = [], 0
    f.seek(0)
    chunk = 1 << 22
    while off < size:
        f.seek(off); b = f.read(chunk)
        if not b:
            break
        i = b.find(b'hsqs')
        while i >= 0:
            at = off + i
            if at % 4096 == 0:
                s = squashfs_at(f, at)
                if s:
                    found.append((at, s[0]))
            i = b.find(b'hsqs', i + 1)
        off += chunk - 4096
    return sorted(found, key=lambda t: -t[1])


def unsquashfs():
    return shutil.which('unsquashfs')


def squash_sizes(path):
    """compressed = the image's bytes on disk; unpacked = what unsquashfs -ll lists"""
    if not unsquashfs():
        return {'compressed_mb': None, 'unpacked_mb': None,
                'note': 'unsquashfs is not installed here (squashfs-tools): the unpacked size was not measured'}
    try:
        ll = subprocess.run([unsquashfs(), '-ll', path], capture_output=True, text=True, timeout=1800).stdout
    except Exception as e:
        return {'compressed_mb': None, 'unpacked_mb': None, 'note': f'unsquashfs -ll failed: {e}'}
    total = 0
    for line in ll.splitlines():
        p = line.split()
        if p and p[0][:1] == '-' and len(p) > 4:
            try:
                total += int(p[2])
            except ValueError:
                pass
    return {'compressed_mb': round(os.path.getsize(path) / 1e6, 1), 'unpacked_mb': round(total / 1e6, 1),
            'files': sum(1 for l in ll.splitlines() if l.startswith('-'))}


def image_sizes(image):
    """the ISO's own size and its system image's compressed and unpacked size"""
    r = {'image': os.path.basename(image),
         'image_mb': None if os.path.isdir(image) else round(os.path.getsize(image) / 1e6, 1)}
    if os.path.isdir(image):
        r['kind'] = 'rudolf release (no ISO: the release\'s own files)'
        tot = 0
        for n in ('base.sfs', 'chromium.sfs', 'modules.sfs', 'desktop.sfs', 'vmlinuz'):
            p = os.path.join(image, n)
            if not os.path.exists(p):
                continue
            tot += os.path.getsize(p)
            r[n] = squash_sizes(p) if n.endswith('.sfs') else {'mb': round(os.path.getsize(p) / 1e6, 1)}
        r['system_image_compressed_mb'] = round(tot / 1e6, 1)
        r['system_image_unpacked_mb'] = round(sum(v.get('unpacked_mb') or 0 for k, v in r.items()
                                                   if isinstance(v, dict) and 'unpacked_mb' in v), 1)
        return r
    with open(image, 'rb') as f:
        got = find_squash(f, os.path.getsize(image))
    if not got:
        r['note'] = 'no squashfs image found in the ISO'
        return r
    at, used = got[0]
    tmp = os.path.abspath('_sysimage.squashfs')
    with open(image, 'rb') as f, open(tmp, 'wb') as o:
        f.seek(at); left = used
        while left > 0:
            b = f.read(min(1 << 20, left))
            if not b:
                break
            o.write(b); left -= len(b)
    s = squash_sizes(tmp)
    os.remove(tmp)
    r.update({'squashfs_offset': at, 'squashfs_images': len(got), 'system_image_compressed_mb': s.get('compressed_mb'),
              'system_image_unpacked_mb': s.get('unpacked_mb')})
    if s.get('note'):
        r['note'] = s['note']
    return r


# --- the VM -------------------------------------------------------------------------------------------------------
class Bench:
    def __init__(self, name, args, ser_path=None):
        self.dir = os.path.abspath(name)
        os.makedirs(self.dir, exist_ok=True)
        self.qmp = f'/tmp/wb-{name}.sock'
        self.ser = ser_path or f'/tmp/wb-{name}.ser'
        for p in (self.qmp, self.ser):
            try:
                os.unlink(p)
            except OSError:
                pass
        self.log = open(os.path.join(self.dir, 'qemu.log'), 'w')
        self.p = subprocess.Popen(args, stdout=self.log, stderr=subprocess.STDOUT, start_new_session=True)
        for _ in range(100):
            if os.path.exists(self.qmp):
                break
            time.sleep(0.2)
        time.sleep(0.5)
        self.q = QMP(self.qmp)
        self.n = 0

    def shot(self, tag='screen'):
        self.n += 1
        f = os.path.join(self.dir, f'{self.n:02d}_{tag}.png')
        r = self.q.shot(f)
        if 'error' in r:
            raise SystemExit(f'weight_q: screendump failed ({r["error"]}): no screenshot, so no way to say the '
                             f'desktop came up')
        time.sleep(0.5)
        return f

    def key(self, k='ret', gap=0.6):
        try:
            self.q.key(k)
        except Exception:
            pass
        time.sleep(gap)

    def stop(self):
        try:
            self.q.cmd('quit')
        except Exception:
            pass
        try:
            self.p.wait(15)
        except Exception:
            self.p.kill()


def changed(a, b):
    """the share of pixels that differ between two screenshots"""
    i1 = Image.open(a).convert('RGB'); i2 = Image.open(b).convert('RGB')
    if i1.size != i2.size:
        return 1.0
    d = ImageChops.difference(i1, i2).convert('L').histogram()
    return sum(d[8:]) / float(i1.size[0] * i1.size[1])


def blank(path):
    """a screen of one colour: nothing is up yet"""
    g = Image.open(path).convert('L').histogram()
    return max(g) / float(sum(g)) > 0.995


def wait_desktop(vm, cap):
    t0 = time.time(); prev = None; still = 0
    while time.time() - t0 < cap:
        f = vm.shot('boot')
        if time.time() - t0 < 40:            # a menu or a countdown: take the default entry
            vm.key()
        if prev is not None and not blank(f):
            if changed(prev, f) < 0.0005:
                still += 1
            else:
                still = 0
            if still >= SETTLE_NEED:
                log(f'desktop settled after {int(time.time() - t0)} s')
                return f, int(time.time() - t0)
        prev = f
        time.sleep(10)
    return prev, None


NOSTAT = 0xFFFFFFFFFFFFFFFF   # QEMU 10's "this counter has no value": the guest never answered a poll


def stats(q):
    """the balloon's counters, or None and why there are none. Until the guest's driver has answered a poll QEMU
    answers all zeros (8.2) or all 0xFF..FF (10.0): neither is a measurement, and 0xFF..FF is truthy."""
    r = q.cmd('qom-get', path='/machine/peripheral/balloon0', property='guest-stats')
    if 'error' in r:
        return None, r['error'].get('desc', str(r['error']))
    s = r.get('return') or {}
    s = s.get('stats') if isinstance(s.get('stats'), dict) else s   # (10.0 puts them under 'stats', with last-update)
    if not s.get('stat-total-memory') or s.get('stat-total-memory') == NOSTAT:
        return None, 'no statistics from the guest (its driver has not answered a poll)'
    return s, None


def poll(q, secs=2):
    """Start the balloon's statistics polling on the running device, before the first read. On QEMU 8.2 the property
    given on the command line is stored but never starts the timer that asks the guest, so it is set again here."""
    r = q.cmd('qom-set', path='/machine/peripheral/balloon0', property='guest-stats-polling-interval', value=secs)
    return None if 'error' not in r else r['error'].get('desc', str(r['error']))


def cpu_seconds(pid):
    """/proc/PID/stat's utime + stime: the machine's own CPU time so far, its vCPU threads included"""
    try:
        with open(f'/proc/{pid}/stat') as f:
            p = f.read().rsplit(')', 1)[1].split()
        return (int(p[11]) + int(p[12])) / os.sysconf('SC_CLK_TCK')
    except (OSError, IndexError, ValueError):
        return None


def balloon_ready(vm):
    """wait for the balloon's first answer; None when it comes, else why it did not"""
    why = poll(vm.q)
    if why:
        log('the balloon would not poll:', why)
    t0 = time.time(); last = None
    while time.time() - t0 < BALLOON_WAIT:
        s, err = stats(vm.q)
        if s and s.get('stat-total-memory'):
            return None
        last = err or 'all zero'
        time.sleep(5)
    return last or 'all zero'


def balloon_read(vm):
    s, err = stats(vm.q)
    return s if s and s.get('stat-total-memory') else None


def idle_window(vm, read_mem, snap_cpu=None):
    """The idle time, then the samples. The CPU is the QEMU process's own time (utime + stime) over the samples'
    window, percent of one vCPU -- the same window and the same method for every system, whatever its memory method,
    so a machine whose memory comes from its own /proc/meminfo has its idle CPU too. Where the guest's console is
    there to ask, its own /proc/stat is read at both ends of the same window (snap_cpu): the guest's busy time and
    the QEMU process's time over one window are what says whether the machine is doing the work itself or QEMU is."""
    log(f"idle {IDLE} s, then {SAMPLES} samples every {SAMPLE_EVERY} s")
    time.sleep(IDLE)
    g0 = snap_cpu() if snap_cpu else None
    c0, t0 = cpu_seconds(vm.p.pid), time.time()
    rows = []
    for i in range(SAMPLES):
        m = read_mem()
        if m:
            rows.append(m)
        time.sleep(SAMPLE_EVERY)
    c1, t1 = cpu_seconds(vm.p.pid), time.time()
    g1 = snap_cpu() if snap_cpu else None
    out = {'samples': len(rows), 'cpu_window_s': round(t1 - t0, 1)}
    if c0 is not None and c1 is not None and t1 - t0 > 0:
        out['cpu_percent'] = round(100 * (c1 - c0) / (t1 - t0), 1)   # of one vCPU, over the samples' own window
    if g0 and g1 and g1['total'] > g0['total']:
        d = g1['total'] - g0['total']              # the guest's own counters, all its vCPUs together
        busy = d - (g1['idle'] - g0['idle'])
        out['cpu_guest_percent'] = round(100 * busy / d * SMP, 1)   # same scale as cpu_percent: of one vCPU
        out['cpu_guest_vcpus'] = SMP
    return rows, out


def balloon_summary(rows):
    if not rows:
        return {'state': 'not measurable this way', 'why': 'no statistics while sampling'}
    used = [(r['stat-total-memory'] - r.get('stat-available-memory', 0)) / 1e6 for r in rows]
    nocache = [(r['stat-total-memory'] - r.get('stat-free-memory', 0) - r.get('stat-disk-caches', 0)) / 1e6
               for r in rows]
    return {'state': 'ok',
            'total_mb': round(rows[-1]['stat-total-memory'] / 1e6, 1),
            'used_mb': round(statistics.median(used), 1),
            'used_without_cache_mb': round(statistics.median(nocache), 1),
            'raw_last': rows[-1]}


def serial_summary(rows):
    if not rows:
        return {'state': 'not measurable this way', 'why': 'no /proc/meminfo over the serial console'}
    return {'state': 'ok, other method (/proc/meminfo over the serial console, not the balloon)',
            'total_mb': round(rows[-1]['total_mb'], 1),
            'used_mb': round(statistics.median([r['used_mb'] for r in rows]), 1),
            'used_without_cache_mb': round(statistics.median([r['used_without_cache_mb'] for r in rows]), 1)}


def measure(vm, guest=None):
    """One system's idle figures, in one window: the memory from the balloon where its counters answer, else from
    Rudolf OS's own /proc/meminfo over the serial console (guest); the machine's CPU in every case."""
    if guest:
        # Rudolf OS's kernel has no virtio-balloon statistics: waiting on the balloon would only wait for an answer
        # that cannot come, so its memory is its own /proc/meminfo, sampled in the same window as everyone's CPU.
        rows, win = idle_window(vm, lambda: serial_meminfo(guest, tries=2), snap_cpu=lambda: guest_cpu(guest))
        out = dict(serial_summary(rows), **win)
    else:
        why = balloon_ready(vm)
        if why:
            # a peer whose balloon never answers still gets its own CPU, and its memory says why it has none
            _, win = idle_window(vm, lambda: None)
            out = dict({'state': 'not measurable this way', 'why': why}, **win)
        else:
            rows, win = idle_window(vm, lambda: balloon_read(vm))
            out = dict(balloon_summary(rows), **win)
    return out


def serial(vm, vmname):
    """Rudolf OS's own console (qt/guest.py), kept open for the whole run: its boot mark and its /proc/meminfo"""
    sys.path.insert(0, QT)
    from guest import Guest
    from ser import Ser
    g = Guest.__new__(Guest); g.N = vmname; g.s = Ser(vm.ser); g.q = vm.q; g.s.read(0.5)
    return g


def wait_desktop_rudolf(vm, cap, g):
    """Rudolf OS's desktop, by the guest's own word: /run/rudolf/bootok, which rudolfd writes at the first heartbeat
    of the session (the end of the start-up, and what its own QEMU tests wait for). Its screen cannot say it: QEMU's
    dump of Rudolf's KMS-driven virtio-gpu comes back one colour."""
    t0 = time.time(); f = None
    while time.time() - t0 < cap:
        if time.time() - t0 < 40:
            vm.key()
        try:
            # (the console echoes the line sent, so the words are split for the shell: only its answer says DESKTOP-UP)
            o = g.sh("[ -e /run/rudolf/bootok ] && echo DESK''TOP-UP || echo NOT''YET", 15)
        except OSError:
            o = ''          # (the console is not answering yet: the guest is still starting)
        if 'DESKTOP-UP' in o:
            log(f"the guest said its desktop is up after {int(time.time() - t0)} s (/run/rudolf/bootok)")
            f = vm.shot('boot')
            return f, int(time.time() - t0)
        f = vm.shot('boot')   # (the record's picture; one colour on virtio-gpu)
        time.sleep(5)
    return f, None


def guest_cpu(g):
    """The guest's own /proc/stat, first line (all its vCPUs together): total and idle ticks. Only a guest whose
    console this harness can type into answers -- Rudolf OS's; a live ISO has no such console."""
    try:
        o = g.sh('cat /proc/stat | head -1', 20)
    except OSError:
        return None
    last = None
    for line in (o or '').splitlines():
        if re.match(r'^cpu\s+\d', line.strip()):
            last = line.strip()          # (the console echoes the command: the last such line is its answer)
    if not last:
        return None
    v = [int(x) for x in last.split()[1:]]
    if len(v) < 4:
        return None
    return {'total': sum(v), 'idle': v[3] + (v[4] if len(v) > 4 else 0)}   # idle + iowait


def serial_meminfo(g, tries=20):
    """Rudolf OS's own serial test path, only when its kernel has no virtio-balloon: one /proc/meminfo reading, as
    the counters the balloon would give, or None"""
    o = None
    for _ in range(tries):
        try:
            o = g.sh('cat /proc/meminfo | head -20', 20)
            if 'MemTotal' in o:
                break
        except OSError:
            pass
        time.sleep(3)
    if not o or 'MemTotal' not in o:
        return None
    k = {}
    for line in o.splitlines():
        m = re.match(r'(\w+):\s+(\d+) kB', line.strip())
        if m:
            k[m.group(1)] = int(m.group(2)) / 1000.0
    tot, avail, free = k.get('MemTotal'), k.get('MemAvailable'), k.get('MemFree')
    cached = k.get('Cached', 0) + k.get('SReclaimable', 0)
    if tot is None:
        return None
    return {'total_mb': round(tot, 1),
            'used_mb': round(tot - (avail or 0), 1),
            'used_without_cache_mb': round(tot - (free or 0) - cached, 1),
            'meminfo': k}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('image', help='a live ISO, or a Rudolf OS release directory (the five files)')
    ap.add_argument('--label', required=False, help='the system and version, as the table shows it')
    ap.add_argument('--engine', choices=('chromium', 'native', 'lite'), default='chromium')
    ap.add_argument('--out', default='.')
    ap.add_argument('--sizes-only', action='store_true')
    ap.add_argument('--display', choices=('virtio-gpu', 'vga'), default='virtio-gpu',
                    help='virtio-gpu (the benchmark\'s machine) or vga (the only one QEMU can screendump here)')
    a = ap.parse_args()
    image = os.path.abspath(a.image)
    label = a.label or os.path.basename(image)
    name = re.sub(r'[^A-Za-z0-9]+', '-', label).strip('-').lower()[:40] or 'image'
    sizes = image_sizes(image)
    log(json.dumps(sizes, indent=1)[:600])
    if a.sizes_only:
        json.dump({'label': label, 'sizes': sizes}, open(os.path.join(a.out, f'{name}.sizes.json'), 'w'), indent=1)
        return 0
    qb = qemu_bin(); code = firmware(); ac = accel()
    args = [qb, '-machine', 'q35', '-accel', ac, '-m', str(MEM), '-smp', str(SMP), '-display', 'none',
            '-drive', f'if=pflash,format=raw,unit=0,readonly=on,file={code}']
    # The display: virtio-gpu at 1280x800 as the benchmark asks, or plain VGA. QEMU 10's screendump of a virtio-gpu
    # whose guest drives it through KMS (virtio_gpudrmfb) comes back black -- the desktop is plainly up (chromium and
    # Xorg running, the DRM connector "connected") and every dump is one colour, with -display none, with a VNC
    # display, with virtio-gpu-pci and with virtio-vga alike. VGA is the one the repo's own QEMU tests screenshot with
    # (iso/qt/sb/sbvm.py: -vga std -display none), so --display vga is there for a run that needs the picture.
    if a.display == 'vga':
        args += ['-vga', 'std']
    else:
        args += ['-vga', 'none', '-device', 'virtio-gpu-pci,xres=%d,yres=%d' % (W, H)]
    args += [
            '-device', 'virtio-balloon,id=balloon0,guest-stats-polling-interval=2',
            '-device', 'qemu-xhci', '-device', 'usb-tablet',
            '-device', 'virtio-net-pci,netdev=n0', '-netdev', 'user,id=n0',
            '-qmp', 'x', '-serial', 'x']
    args = [x for x in args if x not in ('-qmp', 'x', '-serial', 'x')]
    ser = None
    if os.path.isdir(image):
        # Rudolf OS: its own kernel and its release's sfs in slot a of a small drive, as its QEMU tests start it
        drive = os.path.abspath(f'{name}-drive.img')
        tree = os.path.abspath(f'{name}-tree')
        shutil.rmtree(tree, ignore_errors=True)
        d = f'{tree}/os/system/a'; os.makedirs(d); os.makedirs(f'{tree}/etc'); os.makedirs(f'{tree}/home/rudolf')
        for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs'):
            shutil.copy(os.path.join(image, n), f'{d}/{n}')
        open(f'{d}/complete', 'w').write('1\n')
        open(f'{tree}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
        open(f'{tree}/etc/rudolf-desktop-engine', 'w').write(a.engine + '\n')
        man = os.path.join(image, 'manifest.txt')
        if os.path.exists(man):
            open(f'{d}/RELEASE', 'w').write(open(man).read())
        mk = shutil.which('mkfs.ext4') or '/sbin/mkfs.ext4'
        # an MBR with one partition at 1 MiB holding RUDOLFDATA (as qt/host/formatusb163_t.py makes the drive: the
        # release's init looks for that partition, not for a file system on the whole disk)
        import struct
        START, DMB = 2048, 3000
        data = os.path.abspath(f'{name}-data.img')
        subprocess.run(['truncate', '-s', f'{DMB}M', data], check=True)
        subprocess.run([mk, '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', tree, data], check=True)
        shutil.rmtree(tree)
        with open(drive, 'wb') as f:
            f.truncate((START + DMB * 2048 + 2048) * 512); f.seek(510); f.write(b'\x55\xAA')
        with open(drive, 'r+b') as f:
            f.seek(446); f.write(struct.pack('<B3sB3sII', 0, b'\xfe\xff\xff', 0x83, b'\xfe\xff\xff', START, DMB * 2048))
            f.seek(START * 512)
            with open(data, 'rb') as x: shutil.copyfileobj(x, f)
        os.remove(data)
        args += ['-drive', f'file={drive},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolfweight',
                 '-kernel', os.path.join(image, 'vmlinuz'),
                 '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1']
    else:
        args += ['-drive', f'file={image},media=cdrom,readonly=on']
    vmname = f'wb{name[:20]}'
    # a serial socket, not a file: Rudolf OS's own tests read their shell through it (and the fallback measurement of
    # its /proc/meminfo needs it)
    args += ['-qmp', f'unix:/tmp/wb-{vmname}.sock,server,nowait', '-serial', f'unix:/tmp/wb-{vmname}.ser,server,nowait']
    vm = Bench(vmname, args)
    out = {'label': label, 'engine': a.engine if os.path.isdir(image) else None, 'accel': ac,
           'machine': f'q35, UEFI (OVMF, no Secure Boot), {SMP} vCPU, {MEM} MB, '
                      f'{"virtio-gpu" if a.display != "vga" else "VGA"} {W}x{H}, no disk',
           'measured_utc': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'sizes': sizes}
    guest = serial(vm, vmname) if os.path.isdir(image) else None
    try:
        f, secs = wait_desktop_rudolf(vm, BOOT_MAX, guest) if guest else wait_desktop(vm, BOOT_MAX)
        out['desktop_settled'] = secs is not None
        out['boot_seconds'] = secs
        out['screenshot'] = os.path.basename(f) if f else None
        if secs is None:
            out['idle'] = {'state': 'no desktop: ' + ('the guest never said it was up' if guest else 'the screen never settled')}
        else:
            out['idle'] = measure(vm, guest)
        vm.shot('idle')
    finally:
        try:
            s = vm.shot('final')
            out['screenshot'] = os.path.basename(s)
        except SystemExit:
            pass
        vm.stop()
    p = os.path.join(a.out, f'{name}.json')
    json.dump(out, open(p, 'w'), indent=1)
    log(json.dumps({k: v for k, v in out.items() if k != 'sizes'}, indent=1))
    log('written', p)
    return 0 if out.get('desktop_settled') else 1


if __name__ == '__main__':
    sys.exit(main())
