# Rudolf OS 1.6.4 (the owner, 2026-12-11: "Measure it the same way that ComputingForGeeks measured Mint"): a release's idle
# memory, start-up time and disk use, measured as ComputingForGeeks measured Linux Mint 22.3 (computingforgeeks.com,
# "Ubuntu vs Linux Mint comparison table"): a virtual machine with 2 processors, 4 GB of memory and a 40 GB disk, a clean
# install, signed in by itself; then
#   idle memory  MemTotal - MemAvailable (/proc/meminfo) 180 s after start-up (the guest's uptime)
#   start-up     from the VM's start command to the first moment the screen stays more than 98 % unchanged for 10 s, after
#                the desktop is up (here: the screen at that moment already within 2 % of the screen at 170 s, the desktop's)
#   disk used    what the installed system uses on its drive, without a swap file (Rudolf OS has none: zram)
# each the median of three cold starts. Mint 22.3 Cinnamon there: 1,019 MB, 22.5 s, 9.8 GiB.
# The drive is made as zs162_t.py makes it (the release's four layers and kernel in slot a of RUDOLFDATA; no signed list, so
# no dm-verity, as there), 40 GB and sparse; the first start does the first-time setup on Chromium (as zs162_t.py) and
# chooses the engine; the next three are counted, each a new VM with the host's page cache dropped.
#   python3 cfg164_t.py RELEASE-DIR ENGINE     (root; SB_PARTS, QEMU as for zs162_t.py; QEMU_ACCEL=kvm)
# RELEASE-DIR: base.sfs chromium.sfs desktop.sfs modules.sfs vmlinuz manifest.txt. ENGINE: chromium, native, lite.
# 1.6.5 (docs/plan-1.6.5.md Part 8): BASE_A and BASE_B, two base layers (wm165/base.sh: main's and a change's), in slots a and b of the
# same drive: STARTS starts of each, in turns; the summary for each.
# Environment: STARTS (3), MEM (MiB, 4096), DMB (the data partition, MiB, 40000). Writes cfg164-ENGINE.json and .txt.
# Nothing is published.
import os, sys, time, re, subprocess, shutil, struct, json, threading
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, QT)
import sbvm
from guest import Guest
from ser import Ser
from PIL import Image, ImageChops
REL, ENGINE = os.path.abspath(sys.argv[1]), sys.argv[2]
assert ENGINE in ('chromium', 'native', 'lite'), 'ENGINE: chromium native lite'
STARTS = int(os.environ.get('STARTS', '3')); MEM = int(os.environ.get('MEM', '4096')); DMB = int(os.environ.get('DMB', '40000'))
PARTS = os.environ.get('SB_PARTS', '/nonexistent')
LOG = open(f'cfg164-{ENGINE}.txt', 'w'); JS = open(f'cfg164-{ENGINE}.json', 'w'); T0 = time.time()
def out(*a, quiet=False):
    s = f'[{int(time.time() - T0):5d}s] ' + ' '.join(str(x) for x in a); LOG.write(s + '\n'); LOG.flush()
    if not quiet: print(s[:7000 if 'more than once' in s else 900], flush=True)
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: (re.search(rf'^{k} (.*)$', man, re.M) or re.search('()', '')).group(1)
W = os.path.abspath(f'wcfg164-{ENGINE}'); shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
ENGFILE = {'chromium': None, 'native': 'native', 'lite': 'webkit'}[ENGINE]
IMG = f'{W}/drive.img'; START = 2048

SLOTS = ['a', 'b'] if os.environ.get('BASE_B') else ['a']
def system(T, sl):
    d = f'{T}/os/system/{sl}'; os.makedirs(d)
    for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs'): shutil.copy((os.environ.get('BASE_' + sl.upper()) if n == 'base.sfs' else None) or f'{REL}/{n}', f'{d}/{n}')
    open(f'{d}/RELEASE', 'w').write(f"serial {mv('serial')}\nversion {mv('version')}\nreleased {mv('released')}\nchromium {mv('chromium')}\nkernel {mv('kernel')}\nnotes cfg164\n")
    open(f'{d}/complete', 'w').write('1\n')
def make_drive():
    T = f'{W}/tree'; os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc')
    for sl in SLOTS: system(T, sl)
    open(f'{T}/os/system/state', 'w').write(f"good=a\nprev={'b' if 'b' in SLOTS else ''}\nnext=\ntries=0\nfailed=\n")
    subprocess.run(['chown', '-R', '1000:1000', f'{T}/home/rudolf'], check=True)
    with open(IMG, 'wb') as f: f.truncate((START + DMB * 2048 + 2048) * 512)   # (sparse: 40 GB that take what is written)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, '-E', f'offset={START * 512}', IMG, f'{DMB}M'], check=True)
    shutil.rmtree(T)
    with open(IMG, 'r+b') as f:
        f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', START, DMB * 2048)); f.seek(510); f.write(b'\x55\xaa')
    out('drive:', IMG, f'{DMB} MiB, sparse; on the host {os.stat(IMG).st_blocks * 512 // 1048576} MiB')

class Frames(threading.Thread):
    """the screen every 0.5 s from the VM's start, each kept small (320 px wide, grey) with its time"""
    def __init__(s, vm, t0, until):
        super().__init__(daemon=True); s.vm = vm; s.t0 = t0; s.until = until; s.f = []; s.halt = False
    def run(s):
        p = os.path.join(s.vm.dir, 'f.png'); n = 0
        while not s.halt and time.time() - s.t0 < s.until:
            t = time.time() - s.t0
            try:
                s.vm.q.shot(p); time.sleep(0.15); im = Image.open(p).convert('RGB'); im.load()
                s.f.append((t, im.resize((320, max(1, im.height * 320 // im.width)))))
                if n % 20 == 0: im.save(os.path.join(s.vm.dir, f'f{int(t):03d}.png'))
            except Exception: pass
            n += 1; time.sleep(max(0, 0.5 - (time.time() - s.t0 - t)))
def changed(a, b):
    """the share of pixels that differ (any channel by more than 16), between two frames of one size"""
    if a.size != b.size: return 1.0
    d = ImageChops.difference(a, b).convert('L').point(lambda v: 255 if v > 16 else 0)
    return d.histogram()[255] / (a.size[0] * a.size[1])
def settled(frames, final):
    """the first frame from which the screen stays more than 98 % unchanged for 10 s, and is the desktop's (within 2 % of final)"""
    for i, (t, im) in enumerate(frames):
        if changed(im, final) > 0.02: continue
        later = [f for f in frames[i + 1:] if f[0] <= t + 10]
        if not later or later[-1][0] < t + 9.5: continue
        if all(changed(im, f) <= 0.02 for _, f in later): return round(t, 1)
    return None

FAILS = [0]
def boot(tag, frames=False, slot='a'):
    subprocess.run('sync; echo 3 > /proc/sys/vm/drop_caches', shell=True)
    extra = ['-drive', f'file={IMG},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=cfg164',
             '-kernel', f'{REL}/vmlinuz', '-append', f'quiet loglevel=3 consoleblank=0 rudolf.slot={slot} rudolf.debug=1']
    name = f'cfg{tag}'; os.makedirs(name, exist_ok=True)
    t0 = time.time(); vm = sbvm.VM(name, PARTS, [], secure=False, mem=MEM, extra=extra)
    fr = Frames(vm, t0, 200) if frames else None
    if fr: fr.start()
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(30); g.s.read(0.5); up = False; end = time.time() + 600
    while time.time() < end:
        try:
            if 'UP42' in g.sh('echo "UP$((40+2))"', 8): up = True; break
        except OSError: pass
        if vm.p.poll() is not None: break
        time.sleep(2)
    out(f'start {tag}: serial shell {"up" if up else "NOT up"} after {time.time() - t0:.0f} s')
    return vm, g, up, fr, t0
def run(g, c, t=60):
    f = os.path.join(W, 'c.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/cfg.sh', '644')
    o = g.sh('sh /tmp/cfg.sh 2>&1', t); out('$', c[:160].replace('\n', ' ; '), quiet=True); out(o.rstrip()[-3000:], quiet=True); return o
def stop(vm, g, fr=None):
    if fr: fr.halt = True; fr.join(5)
    try: g.sh('sync', 30)
    except Exception: pass
    vm.stop(); time.sleep(2)

INIT_JS = "(()=>{const o=document.getElementById('oobe');if(o)o.remove();try{svj('bd95setup',1)}catch(e){};return 1})()"
WAIT = r'''
i=0; while [ $i -lt 600 ] && [ ! -e /run/rudolf/bootok ]; do sleep 1; i=$((i+1)); done
[ -e /run/rudolf/bootok ] && echo "BOOTOK $(cut -d' ' -f1 /proc/uptime)" || echo NO-DESKTOP
echo "EN $(cat /run/rudolf/desktop-engine 2>/dev/null)"
'''
# (the start's own marks, for the log: when the page or the native desktop says it was ready, and when it first answered)
MARKS = r'''
grep -o 'the desktop was ready [0-9.]* s[^"]*' /persist/var/log/health.log 2>/dev/null | tail -1 | sed 's/^/HL /'
echo "UPMARK $(cat /persist/var/log/starts/0/desktop-up 2>/dev/null | head -1)"
echo "HBFIRST $(head -1 /run/rudolf/heartbeat-first 2>/dev/null)"
tail -n 40 /run/rudolf/startup-times 2>/dev/null | sed 's/^/STEP /'
[ "$(grep -c 'desktop started' /run/rudolf/startup-times)" -gt 1 ] && grep -vE '^\++ ' /run/rudolf/session.log | tail -n 60 | cut -c1-300 | sed 's/^/AGAIN /'
'''
IDLE = r'''
while [ "$(cut -d. -f1 /proc/uptime)" -lt 180 ]; do sleep 1; done
echo "UPTIME $(cut -d' ' -f1 /proc/uptime)"
awk '/^MemTotal:/{t=$2} /^MemAvailable:/{a=$2} END{print "MEM", int((t-a)/1024), int(t/1024), int(a/1024)}' /proc/meminfo
grep -E '^(MemTotal|MemFree|MemAvailable|Buffers|Cached|Shmem|SwapTotal|SwapFree):' /proc/meminfo | tr -s ' ' | sed 's/^/MI /'
'''
DISK = r'''
df -B1 /persist | awk 'NR==2{print "DF", $3, $2}'
du -sb /persist/os 2>/dev/null | awk '{print "OS", $1}'
swapon --show=NAME,TYPE,SIZE --noheadings 2>/dev/null | sed 's/^/SWAP /'; ls -la /persist/*swap* 2>/dev/null | sed 's/^/SWAPFILE /'
'''
num = lambda rx, o, f=float: (lambda m: f(m.group(1)) if m else None)(re.search(rx, o, re.M))

make_drive(); ALL = []
try:
    vm, g, up, _, _ = boot('setup')
    if not up: out('the first start has no serial shell: stopped'); raise SystemExit(3)
    out(run(g, WAIT, 700).strip())
    r = None
    for _ in range(20):
        r = g.js(INIT_JS, 60)
        if r == 1: break
        time.sleep(10)
    eng = f'echo {ENGFILE} > /persist/etc/rudolf-desktop-engine; ' if ENGFILE else 'rm -f /persist/etc/rudolf-desktop-engine; '
    out('setup:', r, run(g, f'sleep 20; {eng}sync; echo set', 60).strip()[-200:]); stop(vm, g)
    for i in range(1, STARTS * len(SLOTS) + 1):
        slot = SLOTS[(i - 1) % len(SLOTS)]; vm, g, up, fr, t0 = boot(str(i), frames=True, slot=slot)
        if not up: JS.write(json.dumps({'start': i, 'error': 'no serial shell'}) + '\n'); stop(vm, g, fr); continue
        o = run(g, WAIT, 700); m = run(g, IDLE, 400); mk = run(g, MARKS, 60)
        while time.time() - t0 < 185: time.sleep(1)
        fr.halt = True; fr.join(5)
        final = fr.f[-1][1] if fr.f else None
        st = settled([f for f in fr.f if f[0] <= 175], final) if final else None
        # (the screen's own story, for the log: each moment it changed by more than 2 %, how much, how far from the final screen,
        #  and how bright; so what settled, and when, can be read without the pictures)
        tl = []; prev = None
        for t, im in fr.f:
            if prev is None or changed(prev, im) > 0.02:
                g8 = im.convert('L'); tl.append(f"{t:.1f}s chg={(changed(prev, im) if prev else 1):.2f} toFinal={changed(im, final):.2f} lum={sum(g8.getdata()) / (g8.size[0] * g8.size[1]):.0f}")
            prev = im
        out('SCREEN start', i, '|', ' ; '.join(tl[:60]))
        if 'AGAIN' in mk: out('the desktop was started more than once, start', i, '|', '\n'.join(re.findall(r'^AGAIN (.*)$', mk, re.M))[-6000:])
        out('STEPS start', i, '|', ' ; '.join(re.findall(r'^STEP (.*)$', mk, re.M)))
        res = {'start': i, 'slot': slot, 'steps': re.findall(r'^STEP (.*)$', mk, re.M), 'engine': ENGINE, 'engine_seen': num(r'^EN (.*)$', o, str), 'bootok_uptime_s': num(r'^BOOTOK ([0-9.]+)', o),
               'settled_s': st, 'frames': len(fr.f), 'idle_uptime_s': num(r'^UPTIME ([0-9.]+)', m),
               'ready_line': num(r'^HL (.*)$', mk, str), 'desktop_up_mark': num(r'^UPMARK (.*)$', mk, str), 'heartbeat_first': num(r'^HBFIRST (.*)$', mk, str),
               'mem_used_mib': num(r'^MEM (\d+)', m, int), 'mem_total_mib': num(r'^MEM \d+ (\d+)', m, int), 'meminfo': re.findall(r'^MI (.*)$', m, re.M)}
        if i == 1:
            d = run(g, DISK, 300)
            res.update({'disk_used_b': num(r'^DF (\d+)', d, int), 'disk_size_b': num(r'^DF \d+ (\d+)', d, int), 'os_b': num(r'^OS (\d+)', d, int),
                        'swap': re.findall(r'^SWAP (.*)$', d, re.M) + re.findall(r'^SWAPFILE (.*)$', d, re.M)})
        try: final.save(os.path.join(vm.dir, 'final.png'))
        except Exception: pass
        out('RESULT', json.dumps(res)); JS.write(json.dumps(res) + '\n'); JS.flush(); ALL.append(res)
        stop(vm, g)
finally:
    JS.close(); out('done')
    med = lambda x: sorted(x)[len(x) // 2] if x else None
    def m(k, R): return med([r[k] for r in R if isinstance(r.get(k), (int, float))])
    def step(r, w): return next((float(x.split()[0]) for x in r.get('steps', []) if w in x and re.match(r'[0-9.]+ ', x)), None)
    for sl in SLOTS:
        R = [r for r in ALL if r.get('slot') == sl]
        print('==== SUMMARY', ENGINE, {'a': os.environ.get('BASE_A', 'the release'), 'b': os.environ.get('BASE_B', '')}[sl])
        print(f"idle memory (MemTotal - MemAvailable at 180 s): {m('mem_used_mib', R)} MiB, median of {[r.get('mem_used_mib') for r in R]}")
        print(f"start-up to a settled desktop: {m('settled_s', R)} s, median of {[r.get('settled_s') for r in R]} (the desktop up at uptime {m('bootok_uptime_s', R)} s)")
        for w in ('display (', 'desktop started ('): v = [step(r, w) for r in R]; print(f"the session's own mark \"{w[:-2]}\": {med([x for x in v if x])} s, median of {v}")
    d = next((r for r in ALL if r.get('disk_used_b')), {})
    if d: print(f"disk used: {d['disk_used_b'] / 2**30:.2f} GiB of {d['disk_size_b'] / 2**30:.1f} GiB (the system's layers {(d.get('os_b') or 0) / 2**30:.2f} GiB, the rest, file system included, {(d['disk_used_b'] - (d.get('os_b') or 0)) / 2**30:.2f} GiB); swap: {d.get('swap')}")
    for r in ALL: print(f"start {r.get('start')} ({r.get('slot')}): settled {r.get('settled_s')} s; the desktop said ready: {r.get('ready_line')}; desktop-up mark {r.get('desktop_up_mark')}; first heartbeat (bootok) {r.get('bootok_uptime_s')}")
