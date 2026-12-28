# 1.6.5 (docs/plan-1.6.5.md Part 6, item 6): BFQ on spinning disks, measured: the system on a disk that takes a real one's time (host/fixtures/slowdisk165.c,
# given to QEMU's SATA port as a 7200 rpm disk), and on it what people wait for while something else reads or writes the same disk: a large program
# started (Chromium, nothing of it in memory), a folder of pictures opened, a small file saved. The disk's schedulers in turns on one start of the system,
# there and back, and what the other program got done meanwhile. The numbers go to disk165.json; they are for one scheduler against another.
#   python3 disk165_q.py REL-DIR     (SB_PARTS, QEMU, QEMU_ACCEL as for lag165_q.py; root; DISK165_FIX=DIR holding slowdisk165 and load165; DISK165_KERNEL=DIR
#                                     with a vmlinuz and modules.sfs of this tree's kconfig.sh (testkernel.sh); DISK165_SCHEDS, DISK165_LOADS, DISK165_ROUNDS)
import os, sys, time, re, subprocess, shutil, struct, json
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, QT)
import sbvm
from guest import Guest
from ser import Ser
REL = os.path.abspath(sys.argv[1]); PARTS = os.environ.get('SB_PARTS', '/nonexistent'); FIX = os.path.abspath(os.environ['DISK165_FIX']); K = os.path.abspath(os.environ.get('DISK165_KERNEL') or REL)
SCHEDS = os.environ.get('DISK165_SCHEDS', 'mq-deadline bfq').split(); LOADS = os.environ.get('DISK165_LOADS', 'idle copy write scan').split(); ROUNDS = int(os.environ.get('DISK165_ROUNDS', '2'))
LOG = open('disk165.txt', 'w'); R = []; T0 = time.time(); NUM = {'where': 'QEMU, a SATA disk of 7200 rpm (slowdisk165.c)', 'turns': []}
def out(*a):
    s = ' '.join(str(x) for x in a); s = f'[{int(time.time() - T0):5d}s] ' + s; print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:1500] if d != '' and not c else ''))
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
DMB = 6000; DRV = os.path.abspath('disk165.img'); W = os.path.abspath('w165d'); shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
def make_drive(path):
    start = 2048; T = path + '.tree'; shutil.rmtree(T, ignore_errors=True); h = f'{T}/home/rudolf'; d = f'{T}/os/system/a'; os.makedirs(h); os.makedirs(f'{T}/etc'); os.makedirs(d)
    for n, f in (('vmlinuz', K), ('modules.sfs', K), ('base.sfs', REL), ('chromium.sfs', REL), ('desktop.sfs', REL)): shutil.copy(f'{f}/{n}', f'{d}/{n}')
    # (no signed list in the slot: the test's kernel is not the release's, and with the list the start-up refuses it, as it should)
    open(f'{d}/RELEASE', 'w').write(''.join(f'{k} {mv(k)}\n' for k in ('serial', 'version', 'released', 'chromium', 'kernel', 'notes'))); open(f'{d}/complete', 'w').write('1\n')
    open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
    # what the measures read: pictures, each in a folder of its own, so that ext4 lays them out over the disk as files that came one by one are; what the loads read
    for i in range(48): os.makedirs(f'{h}/pics/{i:02d}'); open(f'{h}/pics/{i:02d}/p.jpg', 'wb').write(os.urandom(150000 + 4001 * i))
    for i in range(6000):
        os.makedirs(f'{h}/tree/{i % 200:03d}', exist_ok=True); open(f'{h}/tree/{i % 200:03d}/{i}', 'wb').write(os.urandom(2000 + (i * 7919) % 90000))
    with open(f'{h}/big', 'wb') as f:
        for _ in range(500): f.write(os.urandom(1 << 20))
    subprocess.run(['chown', '-R', '1000:1000', h], check=True)
    D = path + '.data'; subprocess.run(['truncate', '-s', f'{DMB}M', D], check=True)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-E', 'lazy_itable_init=0,lazy_journal_init=0', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, D], check=True); shutil.rmtree(T)
    with open(path, 'wb') as f:
        f.truncate((start + DMB * 2048 + 2048) * 512); f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', start, DMB * 2048)); f.seek(510); f.write(b'\x55\xaa')
    subprocess.run(['dd', f'if={D}', f'of={path}', 'bs=1M', 'seek=1', 'conv=notrunc,sparse', 'status=none'], check=True); os.remove(D)
FD = os.path.join(W, 'fix'); os.makedirs(FD); shutil.copy(f'{FIX}/load165', FD)
# one turn: a load begun, eight seconds for it to be under way, then what people do, nothing of it in memory; how much the load did meanwhile
open(f'{FD}/turn', 'w').write(r'''#!/bin/sh
L=$1; H=/persist/home/rudolf; [ -d $H/pics ] || H=/home/rudolf; L1=/tmp/load165; cp /tmp/fx/load165 $L1; rm -f /tmp/cnt; now(){ cut -d' ' -f1 /proc/uptime; }
case $L in copy) (setsid $L1 copy /tmp/cnt $H/big $H/big2 >/tmp/lerr 2>&1 </dev/null &);; write) (setsid $L1 write /tmp/cnt $H/big2 500 >/tmp/lerr 2>&1 </dev/null &);; scan) (setsid $L1 scan /tmp/cnt $H/tree >/tmp/lerr 2>&1 </dev/null &);; esac
[ $L = idle ] || sleep 8
fresh(){ echo 3 > /proc/sys/vm/drop_caches; }
echo "at0 $(now) $($L1 count /tmp/cnt 2>/dev/null)"
for i in 1 2; do
	fresh; rm -rf $H/prof; A=$(now); N=$(HOME=$H timeout 170 /opt/chromium/chrome --headless=new --no-sandbox --disable-gpu --no-first-run --user-data-dir=$H/prof --dump-dom 'data:text/html,<p>d165-ok</p>' 2>/dev/null | grep -c d165-ok)
	echo "start $A $(now) $N"
	fresh; echo "folder $(timeout 120 $L1 folder $H/pics)"
	echo "save $(timeout 150 $L1 save $H 15)"
done
echo "at1 $(now) $($L1 count /tmp/cnt 2>/dev/null)"
pkill -f '^/tmp/load165 [cws]'; sleep 1; rm -rf $H/big2 $H/prof; sync; cat /tmp/lerr 2>/dev/null; echo turn-done
''')
FIXIMG = os.path.abspath('disk165fix.img'); subprocess.run(['truncate', '-s', '16M', FIXIMG], check=True); subprocess.run(['mkfs.ext4', '-q', '-F', '-L', 'K165DSK', '-d', FD, FIXIMG], check=True)
SMALL = [os.path.join(W, n) for n in ('ssd.img', 'usb.img')]; [subprocess.run(['truncate', '-s', '64M', f], check=True) for f in SMALL]
def run(g, c, t=60, show=True):
    f = os.path.join(W, 'c.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/d165.sh', '644'); o = g.sh('sh /tmp/d165.sh 2>&1', t)
    if show: out('$', c[:160].replace('\n', ' ; ')); out(o.rstrip()[-2500:])
    return o
mid = lambda v: sorted(v)[len(v) // 2] if len(v) % 2 else sum(sorted(v)[len(v) // 2 - 1:len(v) // 2 + 1]) / 2
make_drive(DRV); vm = sd = None; CTL = os.path.join(W, 'ctl'); SOCK = f'/tmp/slowdisk165-{os.getpid()}.sock'
try:
    open(CTL, 'w').write('fast'); sd = subprocess.Popen([f'{FIX}/slowdisk165', DRV, SOCK, CTL]); time.sleep(1)
    vm = sbvm.VM('d165', PARTS, [], secure=False, mem=int(os.environ.get('MEM', '4096')), extra=[
        '-drive', f'driver=raw,file.driver=nbd,file.server.type=unix,file.server.path={SOCK},if=none,id=hd,cache=none', '-device', 'ide-hd,drive=hd,bus=ide.0,rotation_rate=7200,serial=rudolf165',
        '-kernel', f'{K}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1', '-audiodev', 'none,id=snd0', '-device', 'intel-hda', '-device', 'hda-duplex,audiodev=snd0',
        '-drive', f'file={FIXIMG},format=raw,if=none,id=fx,readonly=on', '-device', 'nvme,drive=fx,serial=k165dsk',
        # an SSD on SATA and a USB drive that says it turns: both keep the kernel's own choice
        '-drive', f'file={SMALL[0]},format=raw,if=none,id=s1', '-device', 'ide-hd,drive=s1,bus=ide.1,rotation_rate=1,serial=k165ssd', '-device', 'qemu-xhci,id=xh', '-drive', f'file={SMALL[1]},format=raw,if=none,id=s2', '-device', 'usb-storage,drive=s2,bus=xh.0,serial=k165usb'])
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3); end = time.time() + int(os.environ.get('DISK165_BOOT', '900')); up = False
    while time.time() < end and not up:
        time.sleep(4)
        try: up = 'ready' in g.sh('echo ready', 8)
        except OSError: pass
    ok('1. the system starts from the SATA disk', up)
    if not up: raise RuntimeError('did not start')
    time.sleep(60); sh = lambda c, t=60, show=True: run(g, c, t, show)   # (the desktop's own start over)
    o = sh("mkdir -p /tmp/fx; for d in /dev/nvme*n1; do blkid $d | grep -q K165DSK && mount -o ro $d /tmp/fx; done; ls /tmp/fx; uname -r; for q in /sys/block/sd*/queue; do echo \"Q $q $(readlink -f $q | grep -q /usb && echo usb || echo sata) rot=$(cat $q/rotational) $(cat $q/scheduler)\"; done; "
           "grep -E ' /persist | /run/rudolf.*squashfs|squashfs' /proc/mounts | head; mount | grep -c loop; ls /tmp/fx/turn", 60)
    m = re.search(r'^Q /sys/block/(sd\w)/queue sata rot=1 (.*)$', o, re.M); ok('2. Linux sees a disk that turns, the system on it', m and '/tmp/fx/turn' in o, o)
    if not m: raise RuntimeError('no spinning disk')
    DEV = m.group(1); NUM['at_start'] = m.group(2)
    if os.environ.get('DISK165_WANT'): 
        want = f"[{os.environ['DISK165_WANT']}]"; ok(f"3. the start-up gave it {want}, and neither the SSD nor the USB drive", want in m.group(2) and len(re.findall(r'^Q \S+ (?:sata rot=0|usb rot=\d) (.*)$', o, re.M)) == 2 and all(want not in x for x in re.findall(r'^Q \S+ (?:sata rot=0|usb rot=\d) (.*)$', o, re.M)), o)
    open(CTL, 'w').write('disk'); time.sleep(1)
    o = sh(f"for i in 1 2; do dd if=/dev/{DEV} of=/dev/null bs=1M count=400 skip=$((i * 900)) iflag=direct 2>&1 | tail -1; done", 90); NUM['alone'] = o.strip().splitlines()
    for load in LOADS:
        for r in range(ROUNDS):
            for s in (SCHEDS, SCHEDS[::-1])[r % 2]:
                o = sh(f'echo {s} > /sys/block/{DEV}/queue/scheduler; cat /sys/block/{DEV}/queue/scheduler; sh /tmp/fx/turn {load}', 1000, False)
                st = [(float(b) - float(a)) if n == '1' else 170. for a, b, n in re.findall(r'^start (\S+) (\S+) (\d+)', o, re.M)]
                fo = [float(x) / 1e3 for x in re.findall(r'^folder (\S+) \d+', o, re.M)]; sv = [[float(x) for x in y] for y in re.findall(r'^save (\S+) (\S+) (\S+)$', o, re.M)]
                a = re.findall(r'^at[01] (\S+) ?(\d*) ?(\d*)$', o, re.M); mbs = (int(a[1][1]) - int(a[0][1])) / (float(a[1][0]) - float(a[0][0])) if len(a) == 2 and a[0][1] else 0
                d = {'load': load, 'sched': s, 'round': r + 1, 'start_s': [round(x, 1) for x in st], 'folder_s': [round(x, 2) for x in fo], 'save_ms': sv, 'load_mb_s': round(mbs, 1), 'set': f'[{s}]' in o, 'whole': 'turn-done' in o}
                NUM['turns'].append(d); out(json.dumps(d))
                if not d['whole'] or len(st) != 2: out(o[-1500:])
    T = NUM['turns']; g2 = lambda load, s, k: [x for d in T if d['load'] == load and d['sched'] == s for x in k(d)]
    out(f"{'load':6} {'scheduler':12} | {'program started, s':>26} | {'folder opened, s':>26} | {'saved, ms: p50':>18} {'slowest':>18} | the load, MB/s")
    f = lambda v, n=1: f'{mid(v):7.{n}f} ({min(v):.{n}f} to {max(v):.{n}f})' if v else 'none'
    for load in LOADS:
        for s in SCHEDS: out(f"{load:6} {s:12} | {f(g2(load, s, lambda d: d['start_s'])):>26} | {f(g2(load, s, lambda d: d['folder_s']), 2):>26} | {f(g2(load, s, lambda d: [x[0] for x in d['save_ms']]), 0):>18} {f(g2(load, s, lambda d: [x[2] for x in d['save_ms']]), 0):>18} | {f(g2(load, s, lambda d: [d['load_mb_s']]))}")
    ok('4. every turn went through, with the scheduler it was for', len(T) == len(LOADS) * len(SCHEDS) * ROUNDS and all(d['whole'] and d['set'] and len(d['start_s']) == len(d['folder_s']) == len(d['save_ms']) == 2 for d in T), [d for d in T if not d['whole'] or not d['set']])
    # What held in both runs of docs/latency-1.6.5.md, with room (medians): the folder in half the time, a program while something copies or writes a quarter sooner, and
    # what BFQ takes for it: at most a quarter of what the other program gets done. Not every single time: one folder of 24 took 7.8 s with BFQ too (beside a copy), so
    # one slow one in a run is said and not failed, two are
    if SCHEDS == ['mq-deadline', 'bfq'] and T:
        P = lambda load, s, k: g2(load, s, lambda d: d[k]); busy = [l for l in LOADS if l != 'idle']
        late = [(l, x) for l in busy for x in P(l, 'bfq', 'folder_s') if x >= min(P(l, 'mq-deadline', 'folder_s'))]; out('folders as slow with BFQ as without:', late or 'none')
        ok('5. with BFQ a folder opens in half the time while another program uses the disk (medians), and one at most is as slow as without', len(late) <= 1 and all(mid(P(l, 'bfq', 'folder_s')) * 2 <= mid(P(l, 'mq-deadline', 'folder_s')) for l in busy), T)
        ok('6. ...a program starts sooner while another copies or writes, and none starts later by more than a fifth', all(mid(P(l, 'bfq', 'start_s')) <= mid(P(l, 'mq-deadline', 'start_s')) * (.75 if l in ('copy', 'write') else 1.2) for l in LOADS), T)
        ok('7. ...the other program gets at least three quarters as much done', all(mid([d['load_mb_s'] for d in T if d['load'] == l and d['sched'] == 'bfq']) >= .75 * mid([d['load_mb_s'] for d in T if d['load'] == l and d['sched'] == 'mq-deadline']) for l in busy), T)
except RuntimeError as e: ok('the run went on: ' + str(e), False)
finally:
    try:
        if vm: vm.stop()
    except Exception: pass
    if sd: sd.kill()
    open('disk165.json', 'w').write(json.dumps(NUM, indent=1))
    try: os.unlink(SOCK)
    except OSError: pass
out(f'{sum(R)}/{len(R)} passed'); sys.exit(0 if R and all(R) else 1)
