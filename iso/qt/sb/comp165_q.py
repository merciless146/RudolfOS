# 1.6.5 (docs/plan-1.6.5.md Part 11; docs/compositor-1.6.5.md, its third pull request): the native desktop's compositor on the real release in
# QEMU: the newest beta, its X server, its session and its accounts, with this tree's rudolf-native (built with the compositor on from the start, -DCOMP_CORE=2, and never
# "too slow", -DNC_SLOW_MS=5000: an emulated processor is) in its place. What the host's tests (comp165_t.sh, comp165full_t.sh) cannot show: Rudolf OS's own Xorg with the modesetting driver.
#   1. it starts there, looked at and right, at the sign-in screen, and signs in;
#   2. five apps open: the screen the same with it as after it was ended, and the loads of 1.6.4's measure (iso/qt/host/fixtures/compproto.c, which
#      only draws here: --comp off) with it and without it: frames, delay, processor, memory;
#   3. a full-screen window drawn straight: no picture of it kept, nothing painted; the Start menu over it; the lock from it.
# The numbers go to comp165-qemu.json. QEMU's graphics card has no GPU: what a real one does is the owner's checklist.
#   python3 comp165_q.py REL-DIR    (SB_PARTS, QEMU, QEMU_ACCEL as for t160; root; COMP165_FIX=DIR holding rudolf-native, compprobe, lockprobe, compproto)
import os, sys, time, re, subprocess, shutil, struct, json
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, QT); sys.path.insert(0, os.path.join(QT, 'host', 'fixtures'))
import sbvm
from guest import Guest
from ser import Ser
REL = os.path.abspath(sys.argv[1]); PARTS = os.environ.get('SB_PARTS', '/nonexistent'); FIX = os.environ['COMP165_FIX']
LOG = open('comp165.txt', 'w'); R = []; T0 = time.time()
def out(*a):
    s = ' '.join(str(x) for x in a); s = f'[{int(time.time() - T0):5d}s] ' + s; print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:1500] if d != '' and not c else ''))
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
DMB = 3000; DRV = os.path.abspath('comp165.img'); MEM = int(os.environ.get('MEM', '4096')); W = os.path.abspath('w165cq')
shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
def make_drive(path):
    start = 2048
    with open(path, 'wb') as f: f.truncate((start + DMB * 2048 + 2048) * 512); f.seek(510); f.write(b'\x55\xaa')
    T = os.path.abspath(path + '.tree'); shutil.rmtree(T, ignore_errors=True); os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc')
    d = f'{T}/os/system/a'; os.makedirs(d)
    for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs'): shutil.copy(f'{REL}/{n}', f'{d}/{n}')
    for n in ('manifest.txt', 'manifest.sig'): shutil.copy(f'{REL}/{n}', f'{d}/{n}')
    open(f'{d}/RELEASE', 'w').write(f"serial {mv('serial')}\nversion {mv('version')}\nreleased {mv('released')}\nchromium {mv('chromium')}\nkernel {mv('kernel')}\nnotes {mv('notes')}\n"); open(f'{d}/complete', 'w').write('1\n')
    open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
    subprocess.run(['chown', '-R', '1000:1000', f'{T}/home/rudolf'], check=True)
    D = path + '.data'; subprocess.run(['truncate', '-s', f'{DMB}M', D], check=True)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, D], check=True); shutil.rmtree(T)
    with open(path, 'r+b') as f:
        f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', start, DMB * 2048))
        f.seek(start * 512)
        with open(D, 'rb') as d: shutil.copyfileobj(d, f)
    os.remove(D)
# the extra disk: rudolf-native with its compositor, the probes, and what starts it with the tests' state file (where things are); under its own name, as
# rudolfd knows the native shell by its program's name
FD = os.path.join(W, 'fix'); os.makedirs(FD); shutil.copy(os.path.join(FIX, 'rudolf-native'), f'{FD}/rudolf-native'); os.chmod(f'{FD}/rudolf-native', 0o755)
for x in ('compprobe', 'lockprobe', 'compproto'): shutil.copy(os.path.join(FIX, x), f'{FD}/{x}'); os.chmod(f'{FD}/{x}', 0o755)
open(f'{FD}/rn', 'w').write('#!/bin/sh\nexport RUDOLF_NATIVE_STATE=/tmp/nstate\nexec /tmp/rnd/rudolf-native "$@"\n'); os.chmod(f'{FD}/rn', 0o755)
FIXIMG = os.path.abspath('comp165fix.img'); subprocess.run(['truncate', '-s', '16M', FIXIMG], check=True)
subprocess.run(['mkfs.ext4', '-q', '-F', '-L', 'K165CDQ', '-d', FD, FIXIMG], check=True)
INIT_JS = "(()=>{const o=document.getElementById('oobe');if(o)o.remove();try{svj('bd95setup',1)}catch(e){};return 1})()"
def boot(tag, word=''):
    extra = ['-drive', f'file={DRV},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolf165',
             '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1' + word,
             '-audiodev', 'none,id=snd0', '-device', 'intel-hda', '-device', 'hda-duplex,audiodev=snd0',
             '-drive', f'file={FIXIMG},format=raw,if=none,id=fx,readonly=on', '-device', 'nvme,drive=fx,serial=k165cdq']
    vm = sbvm.VM('cq165' + tag, PARTS, [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(30); end = time.time() + 900; up = False
    while time.time() < end:
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    return vm, g, up
def run(g, c, t=60, show=True):
    f = os.path.join(W, 'c.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/cq165.sh', '644')
    o = g.sh('sh /tmp/cq165.sh 2>&1', t)
    if show: out('$', c[:160].replace('\n', ' ; ')); out(o.rstrip()[-2500:])
    return o
def jsfn(g):
    def js(e, t=90):
        for _ in range(5):
            r = g.js(e, t)
            if not (isinstance(r, tuple) and (r[0] == 'ERR' or (r[0] == 'EXC' and 'ReferenceError' in str(r[1])))): return r
            time.sleep(10)
        return r
    return js
def wait_for(js, expr, secs, every=2):
    end = time.time() + secs; r = None
    while time.time() < end:
        r = js(expr, 60)
        if r is True: return True
        time.sleep(every)
    return r
ENV = "DISPLAY=:0 XAUTHORITY=/run/rudolf/xauth"
make_drive(DRV)
vm = None
try:
    # ------------------------------------------------------------------ Standard: an account, then the native desktop chosen
    vm, g, up = boot('s'); js = jsfn(g); sh = lambda c, t=60, show=True: run(g, c, t, show)
    ok('0. the release starts (Standard, to make the account)', up)
    if not up: raise RuntimeError('did not start')
    end = time.time() + 600
    while time.time() < end and js("typeof acctNew=='function'&&typeof userLogin=='function'", 20) is not True: time.sleep(5)
    time.sleep(40); js(INIT_JS)
    r = js("(async()=>{ACCTS.length=0;const b=await acctNew('boss','b1','admin');ACCTS.push(b);saveUser();return b.id})()", 120); out('account', r)
    js("(async()=>{try{fsFlush()}catch(e){}try{await homeChain}catch(e){}try{await __rudolfLsFlush()}catch(e){}return 1})()", 60)
    sh("echo native > /persist/etc/rudolf-desktop-engine; rm -f /persist/etc/rudolf-desktop-engine.failed; sync", 60)
    time.sleep(5); vm.stop(); time.sleep(3)

    # ------------------------------------------------------------------ Native
    def st_get(st, k):
        m = re.search(rf'^{k} (.*)$', st, re.M); return m.group(1) if m else None
    state = lambda: sh("cat /tmp/nstate", 30, False)
    def comp(want, secs):   # (in the guest, where the time counts) until the state says so
        return 'is ok' in sh(f"i=0; while [ $i -lt {secs * 5} ]; do grep -q '^compositor {want}$' /tmp/nstate && {{ echo is ok; break; }}; usleep 200000; i=$((i + 1)); done", secs * 3 + 30, False)
    def again():   # the native desktop started again (the session starts it), as after an update or a fault of its own
        return sh("rm -f /tmp/nstate; P0=$(pgrep -f 'rudolf-native [-]-rudolf-kiosk'); kill $P0; sleep 3; kill -9 $P0 2>/dev/null; sleep 1; for i in $(seq 1 90); do grep '^compositor' /tmp/nstate 2>/dev/null | grep -qv ' -$' && break; sleep 2; done; grep '^screen\\|^compositor' /tmp/nstate; grep compositor /run/rudolf/native-desktop.log | tail -4", 260)
    def native(tag, word=''):   # the computer started, the native desktop with the compositor in it
        global vm, g, sh, SW, SH
        vm, g, up = boot(tag, word); sh = lambda c, t=60, show=True: run(g, c, t, show)
        if not up: raise RuntimeError('did not start (' + tag + ')')
        sh("for i in $(seq 1 60); do pgrep -f 'rudolf-native [-]-rudolf-kiosk' >/dev/null && break; sleep 3; done; sleep 10; cat /run/rudolf/desktop-engine; cat /etc/rudolf/cmdline; "
           "FX=; for d in /dev/nvme*n1; do blkid $d 2>/dev/null | grep -q K165CDQ && FX=$d; done; mkdir -p /tmp/fx /tmp/rnd; mount -o ro $FX /tmp/fx; cp /tmp/fx/rudolf-native /tmp/rnd/; mount --bind /tmp/fx/rn /usr/bin/rudolf-native", 240)
        again(); st = state()
        if not st_get(st, 'screen'): raise RuntimeError('no state from the native desktop (' + tag + ')')
        SW, SH = [int(x) for x in st_get(st, 'screen').split()]
        return st
    def signin(p='b1'):
        time.sleep(3); g.q.type(p); time.sleep(0.5); g.q.key('ret')
        for _ in range(20):
            time.sleep(2); st = state()
            if st_get(st, 'user') == 'boss' and st_get(st, 'locked') == '0' and st_get(st, 'signin') == '0': return True
        return False
    def pic(n):
        from PIL import Image
        return Image.open(vm.shot(n)).convert('RGB')
    def lit(im): s = im.resize((64, 40)); return sum(1 for q in zip(*[iter(s.tobytes())] * 3) if max(q) > 24) / (64 * 40)
    FX = f'{ENV} /tmp/fx'; NUM = {'where': "QEMU (std VGA, no GPU), the newest beta's X server", 'phases': []}; SECS = int(os.environ.get('COMP165_SECS', '10'))
    cs = lambda k: int((re.search(rf'\b{k} (\d+)', sh('cat /tmp/nstate.comp', 20, False)) or [0, -1])[1])
    xpid = lambda: (re.findall(r'^(\d+)$', sh('pgrep -x Xorg', 20, False), re.M) or ['0'])[-1]
    CPID = "for p in /proc/[0-9]*; do read c < $p/comm; [ \"$c\" = rudolf-comp ] && echo ${p#/proc/}; done 2>/dev/null"
    cpid = lambda: (re.findall(r'^(\d+)$', sh(CPID, 20, False), re.M) or ['0'])[-1]
    def differ(A, B):   # the share of the points that differ by more than 40 in a channel, without the taskbar (its clock)
        from PIL import ImageChops
        q = (0, 0, A.width, A.height - 60); d = ImageChops.difference(A.crop(q), B.crop(q)); m = [c.point(lambda v: 255 if v > 40 else 0) for c in d.split()]
        t = ImageChops.lighter(ImageChops.lighter(m[0], m[1]), m[2]).tobytes(); return sum(1 for v in t if v) / len(t)
    def bg(name, c): sh(f"({FX}/{c} </dev/null >/tmp/{name}.out 2>&1 & echo $! >/tmp/{name}.pid)", 20, False); time.sleep(4)
    end = lambda name: (sh(f'kill $(cat /tmp/{name}.pid); echo', 20, False), time.sleep(3))
    st = native('n'); ok("1. started on the release's own X server, looked at and right", comp('1 ok', 60), state()[:400] + sh('tail -20 /run/rudolf/native-desktop.log', 30, False))
    ok('1b. signed in through it', signin(), state()[:400]); time.sleep(20)
    def hit(st, k):
        m = re.search(rf'^hit {k} (\d+) (\d+) (\d+) (\d+)$', st, re.M); return (int(m[1]) + int(m[3]) / 2, int(m[2]) + int(m[4]) / 2) if m else None
    clients = lambda: len(re.findall(r'^client ', state(), re.M))
    for q in ('notepad', 'calculator', 'settings', 'file explorer', 'oracle'):
        n = clients()
        for go in range(3):   # (a slow start loses a key now and then)
            g.q.key('esc'); time.sleep(1); h = hit(state(), r'start \S+')
            if h: g.q.at(*h, 'left', SW, SH); time.sleep(3); g.q.type(q); time.sleep(3); g.q.key('ret')
            for _ in range(10):
                time.sleep(3)
                if clients() > n: break
            else: continue
            break
        time.sleep(8)
    st = state(); napps = len(re.findall(r'^client ', st, re.M)); NUM['apps_open'] = napps; ok(f'2. five apps open ({napps} windows)', napps >= 5 and st_get(st, 'compositor') == '1 ok', st[:900])
    g.q.key('esc'); time.sleep(3); X = xpid(); rss = lambda: int((re.search(r'VmRSS:\s+(\d+)', sh(f'cat /proc/{X}/status', 20, False)) or [0, 0])[1])
    cpu = lambda p: sum(int(v) for v in (re.search(r'^\d+ \(.*\) \S (.*)$', sh(f'cat /proc/{p}/stat', 20, False), re.M) or ['', '0 ' * 20])[1].split()[10:12])
    def loads(tag):
        for load in ('idle', 'scroll', 'video', 'type'):
            C = cpid() if tag == 'on' else '0'; c0 = cpu(C) if C != '0' else 0; o = sh(f'{FX}/compproto --comp off --load {load} --secs {SECS} --xpid {X} --name {tag}-{load}', SECS + 60, False); m = re.search(r'^\{.*\}$', o, re.M)
            if m: d = json.loads(m[0]); d['compositor_cpu_pct'] = round((cpu(C) - c0) / SECS, 2) if C != '0' else 0; NUM['phases'].append(d); out(json.dumps(d))
            else: out('no numbers', tag, load, o[-600:])
            time.sleep(3)
    pic('apps-with'); time.sleep(40); p0 = cs('paints'); time.sleep(10); p1 = cs('paints'); out(f'nobody does anything for 10 s, five apps open: {p1 - p0} paints (what the apps draw by themselves: carets, a page still loading)'); NUM['paints_in_10_s'] = p1 - p0; loads('on'); NUM['clock'] = sh('cat /tmp/nstate.comp', 20, False).strip(); out('the refresh it goes by:', NUM['clock'])
    # ---- a full-screen window
    bg('g', 'compprobe full ff00ff 33aa66 30 600'); w = sh("sed -n 's/^window //p' /tmp/g.out", 20, False).split()[-1:]; d = cs('direct'); p0 = cs('paints'); time.sleep(8); p1 = cs('paints'); k = sh(f"{FX}/compprobe kept {w[0] if w else 0}", 30, False).split()[-1:]; f = pic('full')
    solid = lambda im: sum(1 for q in zip(*[iter(im.resize((96, 60)).tobytes())] * 3) if abs(q[0] - 0x33) < 6 and abs(q[1] - 0xaa) < 6 and abs(q[2] - 0x66) < 6) / 5760
    ok(f'3. a full-screen window that draws 30 times a second is drawn straight: no picture of it kept, {p1 - p0} paints in 8 s', d == 1 and k == ['0'] and p1 - p0 == 0 and solid(f) > .99, (d, k, p0, p1, solid(f), sh('cat /tmp/nstate.comp /tmp/g.out', 20, False)))
    g.q.key('meta_l'); time.sleep(4); d = cs('direct'); f = pic('full-start'); g.q.key('esc'); time.sleep(4); d2 = cs('direct'); ok('3b. the Start menu over it: painted until it has gone', d == 0 and .5 < solid(f) < .99 and d2 == 1, (d, solid(f), d2))
    bg('eye', f'lockprobe see 12 {SW // 2},{SH // 2} 40,{SH // 2}'); g.q.key('meta_l', 'l'); time.sleep(13); st = state(); o = sh('cat /tmp/eye.out', 20, False); r = re.findall(r'^[\d.]+ (\d+) (\w{6}) (\w{6})$', o, re.M); seen = [('33aa66' in (x[1], x[2])) for x in r]
    n = seen.index(False) if False in seen else 0; ok('4. locked from it: gone, and not seen again (' + (re.search(r'^looks (\d+)', o, re.M) or ['', '0'])[1] + ' looks)', st_get(st, 'locked') == '1' and cs('direct') == 0 and seen[:1] == [True] and n > 0 and not any(seen[n:]) and solid(pic('locked')) < .01, (o[-900:], st[:200]))
    ok('4b. unlocked with the password: drawn straight again', signin() and (time.sleep(3) or cs('direct') == 1) and solid(pic('unlocked')) > .99, state()[:300]); end('g')
    # ---- it ends: the same screen, the same loads without it
    g.q.key('esc'); time.sleep(4); a2 = pic('apps-with2'); r1 = rss(); sh(f'kill -9 {cpid()}', 20, False); ok('5. it is killed: the desktop draws without it', comp('0 memory', 15), state()[:300]); time.sleep(4); b = pic('apps-without'); r0 = rss()
    d = differ(a2, b); ok(f'5b. the same screen with it as without it ({100 * d:.2f} % of the points differ; at most 0.5 %)', d <= .005 and lit(b) > .3, d)
    loads('off'); NUM['x_rss_mb'] = {'with': round(r1 / 1024, 1), 'after it ended': round(r0 / 1024, 1)}; P = {p['name']: p for p in NUM['phases']}; ok('6. every load measured with it and without it', len(P) == 8, sorted(P))   # (the X server keeps what it was given, so its memory says little here: comp165_t.sh 23 has that)
    out(f"{'load':12} {'fps':>5} {'delay p50/p95 ms':>18} {'compositor %':>12} {'X %':>6}")
    for p in NUM['phases']: out(f"{p['name']:12} {p['fps']:5.1f} {p['latency_ms_p50']:9.2f}/{p['latency_ms_p95']:<8.2f} {p['compositor_cpu_pct']:12.2f} {p['x_cpu_pct']:6.1f}")
    open('comp165-qemu.json', 'w').write(json.dumps(NUM, indent=1))
except RuntimeError as e:
    ok('the run went on: ' + str(e), False)
finally:
    try:
        if vm: vm.stop()
    except Exception: pass
out(f'{sum(R)}/{len(R)} passed'); sys.exit(0 if R and all(R) else 1)
