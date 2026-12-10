# 1.6.4 (docs/plan-1.6.4.md Part 15, item 1): the compositor's measure on the real release in QEMU, before anything is built into
# rudolf-native. The newest beta's native desktop, signed in, five apps open (Notepad, Calculator, Settings, File Explorer, Oracle);
# then the prototype (iso/qt/host/fixtures/compproto.c, static, on an extra disk) composites that screen:
#   1. it takes the screen (no other compositor there), and the screen looks the same with it as without (QEMU's own picture of
#      the screen, the two compared: at most 2 % of the pixels differ)
#   2. each load (idle, scroll, video, type) without and with it: frames, frame time, the letter's time to the screen, its own
#      and the X server's processor time, the windows' pictures and the X server's memory
#   3. the memory with the five apps' real windows: inside the 60 MB budget (counted, and as the X server's memory grew)
#   4. a full-screen window left unredirected; the native desktop still running after it ends
# The numbers go to comp164-qemu.json. QEMU's graphics card has no GPU and the runner's processors are not a laptop's: these
# numbers say what the prototype costs in software; the owner's Vivobook and ThinkPad are item 1's real measure (Stage B).
#   python3 comp164_q.py REL-DIR    (SB_PARTS, QEMU, QEMU_ACCEL as for t160; root; COMP164_FIX=DIR holding compproto)
import os, sys, time, re, subprocess, shutil, struct, json
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, QT)
import sbvm
from guest import Guest
from ser import Ser
REL = os.path.abspath(sys.argv[1]); PARTS = os.environ.get('SB_PARTS', '/nonexistent'); FIX = os.environ['COMP164_FIX']
SECS = int(os.environ.get('COMP164_SECS', '15'))
LOG = open('comp164.txt', 'w'); R = []; T0 = time.time(); NUM = {'where': 'QEMU (std VGA, no GPU), the newest beta\'s native desktop', 'phases': []}
def out(*a):
    s = ' '.join(str(x) for x in a); s = f'[{int(time.time() - T0):5d}s] ' + s; print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:1500] if d != '' and not c else ''))
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
DMB = 3000; DRV = os.path.abspath('comp164.img'); MEM = int(os.environ.get('MEM', '4096')); W = os.path.abspath('w164c')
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
# the extra disk: the prototype, and the release's own rudolf-native restarted with the tests' state file (where Start is)
FD = os.path.join(W, 'fix'); os.makedirs(FD); shutil.copy(os.path.join(FIX, 'compproto'), f'{FD}/compproto'); os.chmod(f'{FD}/compproto', 0o755)
open(f'{FD}/rn', 'w').write('#!/bin/sh\nexport RUDOLF_NATIVE_STATE=/tmp/nstate\nexec /tmp/rn.orig "$@"\n'); os.chmod(f'{FD}/rn', 0o755)
FIXIMG = os.path.abspath('comp164fix.img'); subprocess.run(['truncate', '-s', '16M', FIXIMG], check=True)
subprocess.run(['mkfs.ext4', '-q', '-F', '-L', 'K164COMP', '-d', FD, FIXIMG], check=True)
INIT_JS = "(()=>{const o=document.getElementById('oobe');if(o)o.remove();try{svj('bd95setup',1)}catch(e){};return 1})()"
def boot(tag):
    extra = ['-drive', f'file={DRV},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolf164',
             '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1',
             '-audiodev', 'none,id=snd0', '-device', 'intel-hda', '-device', 'hda-duplex,audiodev=snd0',
             '-drive', f'file={FIXIMG},format=raw,if=none,id=fx,readonly=on', '-device', 'nvme,drive=fx,serial=k164comp']
    vm = sbvm.VM('c164' + tag, PARTS, [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(30); end = time.time() + 900; up = False
    while time.time() < end:
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    return vm, g, up
def run(g, c, t=60, show=True):
    f = os.path.join(W, 'c.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/c164.sh', '644')
    o = g.sh('sh /tmp/c164.sh 2>&1', t)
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
def differ(a, b):
    """the share of pixels that differ by more than 40 in a channel between two pictures of the screen"""
    from PIL import Image
    A = Image.open(a).convert('RGB'); B = Image.open(b).convert('RGB')
    if A.size != B.size: return 1.0
    pa = A.load(); pb = B.load(); w, h = A.size; n = t = 0
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            p = pa[x, y]; q = pb[x, y]; t += 1
            if max(abs(p[0] - q[0]), abs(p[1] - q[1]), abs(p[2] - q[2])) > 40: n += 1
    return n / max(1, t)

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
    vm, g, up = boot('n'); sh = lambda c, t=60, show=True: run(g, c, t, show)
    ok('0b. the release starts again (Native)', up)
    if not up: raise RuntimeError('did not start')
    o = sh("for i in $(seq 1 60); do pgrep -x rudolf-native >/dev/null && break; sleep 3; done; cat /run/rudolf/desktop-engine; pgrep -x rudolf-native; pgrep -x Xorg", 240)
    ok('0c. the native desktop runs', 'native' in o, o)
    o = sh("FX=; for d in /dev/nvme*n1; do blkid $d 2>/dev/null | grep -q K164COMP && FX=$d; done; echo fix=$FX; mkdir -p /tmp/fx; [ -n \"$FX\" ] && mount -o ro $FX /tmp/fx; ls -la /tmp/fx; "
           "cp /usr/bin/rudolf-native /tmp/rn.orig; mount --bind /tmp/fx/rn /usr/bin/rudolf-native; "
           "P0=$(pgrep -f 'rudolf-native [-]-rudolf-kiosk'); echo before $P0; kill $P0; sleep 3; kill -9 $P0 2>/dev/null; sleep 1; for i in $(seq 1 90); do [ -s /tmp/nstate ] && break; sleep 2; done; head -3 /tmp/nstate", 300)
    ok('0d. the native desktop started again with the tests\' state file', 'screen ' in o, o)
    state = lambda: sh("cat /tmp/nstate", 30, False)
    def st_get(st, k):
        m = re.search(rf'^{k} (.*)$', st, re.M); return m.group(1) if m else None
    st = state()
    if not st_get(st, 'screen'): raise RuntimeError('no state from the native desktop')
    SW, SH = [int(x) for x in st_get(st, 'screen').split()]
    NUM['screen'] = [SW, SH]
    def at(x, y, btn='left'): g.q.at(x, y, btn, SW, SH)
    def hit(st, k):
        m = re.search(rf'^hit {k} (\d+) (\d+) (\d+) (\d+)$', st, re.M); return (int(m.group(1)) + int(m.group(3)) / 2, int(m.group(2)) + int(m.group(4)) / 2) if m else None
    if st_get(st, 'signin') == '1':
        time.sleep(3); g.q.type('b1'); time.sleep(0.5); g.q.key('ret')
        for _ in range(30):
            time.sleep(3); st = state()
            if st_get(st, 'user') == 'boss': break
    ok('0e. signed in on the native sign-in screen', st_get(st, 'user') == 'boss', st[:600])
    time.sleep(20)
    # ---- the five apps
    for q in ('notepad', 'calculator', 'settings', 'file explorer', 'oracle'):
        g.q.key('esc'); time.sleep(1); st = state(); h = hit(st, 'start \\S+')
        if h: at(*h); time.sleep(1.5); g.q.type(q); time.sleep(1.5); g.q.key('ret')
        time.sleep(15)
    st = state(); napps = len(re.findall(r'^client ', st, re.M)); NUM['apps_open'] = napps
    ok(f'0f. five apps open ({napps} windows of apps)', napps >= 5, st[:800])
    o = sh(f"{ENV} /tmp/fx/compproto --probe 0,0 >/dev/null && echo probed; pgrep -x Xorg", 30)
    xm = re.findall(r'^(\d+)$', o, re.M); XPID = xm[-1] if xm else '0'
    # ---- 1. the same picture with it as without
    g.q.key('esc'); time.sleep(3); off = vm.shot('screen-off')
    sh(f"rm -f /tmp/h1; ({ENV} setsid /tmp/fx/compproto --comp on --secs 3 --hold /tmp/h1 --name hold </dev/null >/tmp/hold.json 2>&1 &); for i in $(seq 1 100); do [ -e /tmp/h1 ] && break; usleep 100000; done; ls /tmp/h1", 60, False)
    time.sleep(2); on = vm.shot('screen-on'); sh("rm -f /tmp/h1; sleep 2; cat /tmp/hold.json", 30, False); hj = sh("cat /tmp/hold.json", 30, False)
    took = '"comp":"on"' in hj
    ok('1a. the prototype takes the screen (no other compositor holds it)', took, hj)
    d = differ(off, on); NUM['picture_differs'] = round(d, 4)
    ok(f'1b. the screen the same with it as without ({100 * d:.2f} % of the pixels differ; at most 2 %)', took and d <= 0.02, d)
    # ---- 2. each load without and with
    for load in ('idle', 'scroll', 'video', 'type'):
        for c in ('off', 'on'):
            o = sh(f"{ENV} /tmp/fx/compproto --comp {c} --load {load} --secs {SECS} --xpid {XPID} --name {c}-{load}", SECS + 60, False)
            m = re.search(r'^\{.*\}$', o, re.M)
            if m:
                j = json.loads(m.group(0)); NUM['phases'].append(j); out(m.group(0))
            else: out('no numbers', c, load, o[-600:])
            time.sleep(3)
    P = {d['name']: d for d in NUM['phases']}
    ok('2. every load measured without and with', len(P) == 8, sorted(P))
    # ---- 3. memory with the five apps' real windows
    if 'on-idle' in P:
        d = P['on-idle']; counted = d['pixmaps_peak_mb'] + d['backbuffer_mb']; grew = d['x_rss_mb_peak'] - d['x_rss_mb_start']
        ok(f'3. the five apps\' windows: {counted:.1f} MB counted, the X server {grew:.1f} MB more; the budget 60 MB', counted <= 60 and grew <= 60, d)
    # ---- 4. a full-screen window left unredirected; the desktop still there after
    o = sh(f"{ENV} /tmp/fx/compproto --comp on --fullscreen --secs 3 --name fs", 60, False)
    ok('4a. a full-screen window on top: left unredirected', '"unredirected_fullscreen":true' in o, o[-800:])
    time.sleep(3); after = vm.shot('screen-after'); d2 = differ(off, after)
    # (the shell restarted at 0d runs from a copy of the release's rudolf-native: found by its --rudolf-kiosk argument, whatever its name)
    o = sh("echo nat=$(pgrep -f -- '--rudolf-kiosk' | head -1) x=$(pgrep -x Xorg | head -1); ps -o pid,comm,args 2>/dev/null | grep -E 'rn.orig|rudolf-native|Xorg' | grep -v grep | cut -c1-160", 30, False)
    ok(f'4b. after it ends: the native desktop and X still running, the screen as before ({100 * d2:.2f} % differ)', re.search(r'nat=\d+ x=\d+', o) and d2 <= 0.02, o)
    print()
    out(f"{'phase':12} {'paced':8} {'fps':>5} {'frame p50/p95 ms':>17} {'latency p50/p95 ms':>19} {'self %':>6} {'X %':>5} {'pixmaps+back MB':>15} {'X RSS +MB':>9}")
    for d in NUM['phases']:
        out(f"{d['name']:12} {d['paced_by']:8} {d['fps']:5.1f} {d['frame_ms_p50']:8.2f}/{d['frame_ms_p95']:<8.2f} {d['latency_ms_p50']:9.2f}/{d['latency_ms_p95']:<9.2f} {d['self_cpu_pct']:6.2f} {d['x_cpu_pct']:5.1f} "
            f"{d['pixmaps_peak_mb'] + d['backbuffer_mb']:15.1f} {d['x_rss_mb_peak'] - d['x_rss_mb_start']:9.1f}")
except RuntimeError as e:
    ok('the run went on: ' + str(e), False)
finally:
    try:
        if vm: vm.stop()
    except Exception: pass
open('comp164-qemu.json', 'w').write(json.dumps(NUM, indent=1))
out(f'{sum(R)}/{len(R)} passed'); sys.exit(0 if R and all(R) else 1)
