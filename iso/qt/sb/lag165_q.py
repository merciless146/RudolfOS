# 1.6.5 (docs/plan-1.6.5.md Part 6, item 1): the input delay on the real release's native desktop in QEMU: the newest beta, signed in, with
# this tree's rudolf-native in its place (the readout is in it), Notepad open; then the cases of host/fixtures/lagcases.py, each timed from
# outside (latprobe.c, static, on an extra disk: XTest, then the screen read until it changes) and by rudolf-native itself. The numbers go to
# lag165-qemu.json. QEMU's graphics card has no GPU and no refresh of its own, and a runner's processors are not a laptop's: these numbers
# are for one build against another on the same kind of machine, never for how a laptop feels (docs/latency-1.6.5.md).
# The way there (an account on Standard, then Native) is comp164_q.py's.
#   python3 lag165_q.py REL-DIR    (SB_PARTS, QEMU, QEMU_ACCEL as for t160; root; LAG165_FIX=DIR holding latprobe and, to measure a
#                                   build other than the release's own, rudolf-native; with rudolf-native-held too, the regular questions
#                                   to rudolfd asked by the drawing thread as before 1.6.5, the two are compared in turns)   LAG165_N, LAG165_ROUNDS
import os, sys, time, re, subprocess, shutil, struct, json
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, QT); sys.path.insert(0, os.path.join(QT, 'host', 'fixtures'))
import sbvm
from guest import Guest
from ser import Ser
import lagcases as L, loadcases as B, mem165 as M165
REL = os.path.abspath(sys.argv[1]); PARTS = os.environ.get('SB_PARTS', '/nonexistent'); FIX = os.environ['LAG165_FIX']
PART = os.environ.get('LAG165_PART', '')   # delay: the seven cases alone; rudolfd: the two builds in turns alone (Part 6, item 4); once: main's and this one, the pop-ups (its second half);
# first (item 6): while the computer is busy (host/fixtures/loadcases.py), the release's base layer and LAG165_BASE, one with this tree's start-up files, in turns; Chromium mode too;
# memory (item 6): while the memory is short (mem165.py), on LAG165_BASE and, with LAG165_KERNEL=DIR (vmlinuz, modules.sfs), that kernel: LAG165_WAYS, LAG165_TURNS
N, ROUNDS = os.environ.get('LAG165_N', '20'), os.environ.get('LAG165_ROUNDS', '5')
LOG = open('lag165.txt', 'w'); R = []; T0 = time.time(); NUM = {'where': 'QEMU (std VGA, no GPU), the newest beta\'s native desktop', 'cases': []}
def out(*a):
    s = ' '.join(str(x) for x in a); s = f'[{int(time.time() - T0):5d}s] ' + s; print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:1500] if d != '' and not c else ''))
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
KERN = os.environ.get('LAG165_KERNEL', ''); DMB = 3000; DRV = os.path.abspath('lag165.img'); MEM = int(os.environ.get('MEM', '3400' if PART == 'memory' else '4096')); W = os.path.abspath('w165l')
shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
def make_drive(path):
    start = 2048
    with open(path, 'wb') as f: f.truncate((start + DMB * 2048 + 2048) * 512); f.seek(510); f.write(b'\x55\xaa')
    T = os.path.abspath(path + '.tree'); shutil.rmtree(T, ignore_errors=True); os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc')
    d = f'{T}/os/system/a'; os.makedirs(d)
    for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs'): shutil.copy(f'{KERN}/{n}' if KERN and n in ('vmlinuz', 'modules.sfs') else os.environ['LAG165_BASE'] if PART == 'memory' and n == 'base.sfs' and os.environ.get('LAG165_BASE') else f'{REL}/{n}', f'{d}/{n}')
    # (part first: no signed list in the slot, on either system: with it the start-up refuses a layer that is not the release's, as it should)
    for n in ('manifest.txt', 'manifest.sig') if PART not in ('first', 'memory') else (): shutil.copy(f'{REL}/{n}', f'{d}/{n}')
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
# the extra disk: latprobe, this tree's rudolf-native, and what starts it with the tests' state file (where things are) and the readout
FD = os.path.join(W, 'fix'); os.makedirs(FD); OWN = os.path.exists(os.path.join(FIX, 'rudolf-native'))
MAIN = os.path.exists(os.path.join(FIX, 'rudolf-native-main'))   # (main's own, to compare the pop-ups with)
HELD = os.path.exists(os.path.join(FIX, 'rudolf-native-held'))   # (1.6.5 Part 6, item 4: the same source with -DPOLL_HELD, asking as before)
for n in ['latprobe'] + [n for n in ('load165', 'kload', 'rudolf-memguard') if os.path.exists(os.path.join(FIX, n))] + ['rudolf-native'] * OWN + ['rudolf-native-held'] * HELD + ['rudolf-native-main'] * MAIN: shutil.copy(os.path.join(FIX, n), f'{FD}/{n}'); os.chmod(f'{FD}/{n}', 0o755)
# (part memory: under its own name, by which the memory guard knows it)
open(f'{FD}/rn', 'w').write('#!/bin/sh\nexport RUDOLF_NATIVE_STATE=/tmp/nstate RUDOLF_NATIVE_LAT=/tmp/nlat\n' + ('mkdir -p /tmp/rnm; [ -e /tmp/rnm/rudolf-native ] || cp /tmp/rn.orig /tmp/rnm/rudolf-native; exec /tmp/rnm/rudolf-native "$@"\n' if PART == 'memory' else 'exec /tmp/rn.orig "$@"\n')); os.chmod(f'{FD}/rn', 0o755)
[open(f'{FD}/{n}', 'w').write(t) for n, t in (('turn', M165.TURN), ('fill', M165.FILL), ('look', M165.LOOK))]
FIXIMG = os.path.abspath('lag165fix.img'); subprocess.run(['truncate', '-s', '16M', FIXIMG], check=True)
subprocess.run(['mkfs.ext4', '-q', '-F', '-L', 'K165LAG', '-d', FD, FIXIMG], check=True)
INIT_JS = "(()=>{const o=document.getElementById('oobe');if(o)o.remove();try{svj('bd95setup',1)}catch(e){};return 1})()"
def boot(tag):
    extra = ['-drive', f'file={DRV_NOW},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolf165',
             '-kernel', f'{KERN or REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1',
             '-audiodev', 'none,id=snd0', '-device', 'intel-hda', '-device', 'hda-duplex,audiodev=snd0',
             '-drive', f'file={FIXIMG},format=raw,if=none,id=fx,readonly=on', '-device', 'nvme,drive=fx,serial=k165lag']
    vm = sbvm.VM('l165' + tag, PARTS, [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(30); end = time.time() + 900; up = False
    while time.time() < end:
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    return vm, g, up
def run(g, c, t=60, show=True):
    f = os.path.join(W, 'c.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/l165.sh', '644')
    o = g.sh('sh /tmp/l165.sh 2>&1', t)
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
# ---- Part 6, item 6: what each change of the system is, set and put back while it runs
MNT = "mkdir -p /tmp/fx; [ -e /tmp/fx/latprobe ] || for d in /dev/nvme*n1; do blkid $d 2>/dev/null | grep -q K165LAG && mount -o ro $d /tmp/fx; done; mount -t debugfs none /sys/kernel/debug 2>/dev/null; cp /tmp/fx/load165 /tmp/load165; ls -la /tmp/load165"
PRE = '/sys/kernel/debug/sched/preempt'
FACTS = '''echo "preempt $(cat /sys/kernel/debug/sched/preempt)"; for p in $(ls /proc | grep '^[0-9]*$'); do echo "P $(sed 's/.*) //' /proc/$p/stat 2>/dev/null | cut -d' ' -f17) $(cat /proc/$p/cgroup | head -1) $(cat /proc/$p/comm)"; done; true'''
# the same for Chromium mode: a key from QEMU's keyboard to the next frame the page draws, by the page's own clock (as kt161_t.py)
PAGE_JS = ("(()=>{window.__k={lat:[],fr:[]};let last=0;const raf=t=>{if(last&&__k.on)__k.fr.push(t-last);last=t;requestAnimationFrame(raf)};requestAnimationFrame(raf);"
           "addEventListener('keydown',e=>{if(!__k.on)return;const t0=e.timeStamp;requestAnimationFrame(()=>__k.lat.push(performance.now()-t0))},true);return 1})()")
def chromium_load(g, js, sh, name, turn):
    sh(MNT); o = sh("for p in $(cat /sys/fs/cgroup/desktop/cgroup.procs); do for t in /proc/$p/task/*; do echo \"$(sed 's/.*) //' $t/stat | cut -d' ' -f17) $(cat /proc/$p/comm)\"; done; done | sort | uniq -c", 60)
    NUM['shares'].append({'system': name, 'turn': turn, 'chromium': [' '.join(l.split()) for l in o.strip().splitlines() if l.strip()]}); js(PAGE_JS); q = lambda v, p: sorted(v)[int(p * (len(v) - 1) + .5)]
    for load, start in (('idle', ''), ('cpu', 'burn'), ('build', 'build')):
        if start: sh(f'(setsid /tmp/load165 {start} /tmp/ccount 4 >/dev/null 2>&1 </dev/null &); sleep 3', 30, False)
        js("__k.lat=[],__k.fr=[],__k.on=1"); end = time.time() + 30
        while time.time() < end: g.q.key('shift'); time.sleep(0.15)
        time.sleep(1); r = js("(()=>{__k.on=0;return JSON.stringify(__k)})()")
        if start: sh("pkill -f '^/tmp/load165 [bg]'; sleep 2", 30, False)
        try: j = json.loads(r)
        except Exception: out('Chromium: no numbers', r); continue
        if not j['lat'] or not j['fr']: out('Chromium: no keys seen', load, name); continue
        d = {'load': load, 'way': name, 'turn': turn, 'keys': len(j['lat']), 'p50': round(q(j['lat'], .5), 1), 'p95': round(q(j['lat'], .95), 1), 'max': round(max(j['lat']), 1), 'frame_p50': round(q(j['fr'], .5), 1), 'frame_p95': round(q(j['fr'], .95), 1), 'frames_over_33': sum(x > 33.4 for x in j['fr'])}
        NUM['chromium'].append(d); out('Chromium', json.dumps(d))
def other_drive():
    """the same drive, account and all, with this tree's base layer (LAG165_BASE)"""
    p = os.path.abspath('lag165b.img'); m = os.path.join(W, 'mnt'); os.makedirs(m, exist_ok=True); shutil.copyfile(DRV, p)
    subprocess.run(['mount', '-o', f'loop,offset={2048 * 512}', p, m], check=True)
    try: shutil.copy(os.environ['LAG165_BASE'], f'{m}/os/system/a/base.sfs')
    finally: subprocess.run(['umount', m], check=True)
    return p
DRV_NOW = DRV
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
    state = lambda: sh("cat /tmp/nstate", 30, False)
    def st_get(st, k):
        m = re.search(rf'^{k} (.*)$', st, re.M); return m.group(1) if m else None
    def at(x, y, btn='left'): g.q.at(x, y, btn, SW, SH)
    def hit(st, k):
        m = re.search(rf'^hit {k} (\d+) (\d+) (\d+) (\d+)$', st, re.M); return (int(m.group(1)) + int(m.group(3)) / 2, int(m.group(2)) + int(m.group(4)) / 2) if m else None
    def native_up(tag='n'):
        global vm, g, up, sh, SW, SH
        vm, g, up = boot(tag); sh = lambda c, t=60, show=True: run(g, c, t, show)
        ok('0b. the release starts again (Native)', up)
        if not up: raise RuntimeError('did not start')
        o = sh("for i in $(seq 1 60); do pgrep -x rudolf-native >/dev/null && break; sleep 3; done; cat /run/rudolf/desktop-engine; pgrep -x rudolf-native; pgrep -x Xorg", 240)
        ok('0c. the native desktop runs', 'native' in o, o)
        o = sh("FX=; for d in /dev/nvme*n1; do blkid $d 2>/dev/null | grep -q K165LAG && FX=$d; done; echo fix=$FX; mkdir -p /tmp/fx; [ -n \"$FX\" ] && mount -o ro $FX /tmp/fx; ls -la /tmp/fx; "
               "cp " + ('/tmp/fx/rudolf-native' if OWN else '/usr/bin/rudolf-native') + " /tmp/rn.orig; ls -la /tmp/rn.orig; mount --bind /tmp/fx/rn /usr/bin/rudolf-native; "
               "P0=$(pgrep -f 'rudolf-native [-]-rudolf-kiosk'); echo before $P0; kill $P0; sleep 3; kill -9 $P0 2>/dev/null; sleep 1; for i in $(seq 1 90); do [ -s /tmp/nstate ] && break; sleep 2; done; head -3 /tmp/nstate", 300)
        ok('0d. the native desktop started again with the tests\' state file', 'screen ' in o, o)
        st = state()
        if not st_get(st, 'screen'): raise RuntimeError('no state from the native desktop')
        SW, SH = [int(x) for x in st_get(st, 'screen').split()]
        NUM['screen'] = [SW, SH]
        if st_get(st, 'signin') == '1':
            time.sleep(3); g.q.type('b1'); time.sleep(0.5); g.q.key('ret')
            for _ in range(30):
                time.sleep(3); st = state()
                if st_get(st, 'user') == 'boss': break
        ok('0e. signed in on the native sign-in screen', st_get(st, 'user') == 'boss', st[:600])
        time.sleep(20)
    if PART != 'first': native_up()
    ENVX = ENV + ' /tmp/fx/latprobe '
    def lat(): time.sleep(1); return sh("cat /tmp/nlat 2>/dev/null", 30, False)
    if PART != 'first': ok('1. nothing typed on the sign-in screen was timed', not re.search(r'^key \d+ [1-9]', lat(), re.M), lat())
    def probe(a): return sh(ENVX + a, 400, False)
    NUM['release'] = mv('serial'); NUM['build'] = 'this tree\'s rudolf-native' if OWN else 'the release\'s own'
    if PART in ('', 'delay'):
        g.q.key('esc'); time.sleep(2); P = L.places(state()); NUM['screen'] = [P['w'], P['h']]; sh("touch /tmp/nlat.hold", 20, False)
        NUM['cases'] += L.run(L.first(P), probe, lat, N, ROUNDS); sh("rm -f /tmp/nlat.hold", 20, False)
        st = state(); h = hit(st, 'start \\S+')
        if h: at(*h); time.sleep(2); g.q.type('notepad'); time.sleep(2); g.q.key('ret')
        for _ in range(20):
            time.sleep(3)
            if re.search(r'^client .* app=notepad ', state(), re.M): break
        time.sleep(8); P = L.places(state()); ok('2. Notepad is open', P['note'], state()[-900:])
        if not P['note']: raise RuntimeError('no Notepad')
        sh("touch /tmp/nlat.hold", 20, False);
        # (the letter waits for WebKit's next frame, so it takes anything from about 5 to 22 ms: the median of 20 moves by itself by more than check 4 allows,
        #  in one run of four to eight; of 60, in one of a hundred at most. The limit stays)
        for c in L.rest(P): NUM['cases'] += L.run([c], probe, lat, str(3 * int(N)) if c[0] == 'key-app' else N, ROUNDS)
        sh("rm -f /tmp/nlat.hold", 20, False); vm.shot('after')
        C = NUM['cases']; print(L.table(C)); LOG.write(L.table(C) + '\n')
        ok('3. every input was seen on the screen (7 cases, none missed more than once in twenty)', len(C) == 7 and all(d['n'] and d['missed'] * 20 <= d['n'] for d in C), [(d['name'], d['n'], d['missed'], d.get('error')) for d in C])
        ok('4. the numbers are steady: each case\'s rounds within 5 ms or a quarter of each other', all(d['n'] and d['spread_ms'] <= max(5, d['first_ms']['p50'] / 4) for d in C), [(d['name'], d.get('round_p50')) for d in C])
        if OWN: ok('5. rudolf-native timed the same inputs itself', all(d.get('inside') for d in C), [(d['name'], d.get('inside')) for d in C])
    def held(t): return {m[0]: (int(m[1]), float(m[2]), float(m[3])) for m in re.findall(r'^held (\S+) (\d+) (\S+) (\S+)$', t, re.M)}
    def notepad(b='the desktop'):   # Notepad opened from the Start menu: the places the cases use
        st = state(); h = hit(st, 'start \\S+')
        if st_get(st, 'user') != 'boss' or not h: ok(f'6. {b} started again, the session going on', False, st[:500]); return None
        for go in range(3):
            g.q.key('esc'); time.sleep(1); at(*h); time.sleep(3); g.q.type('notepad'); time.sleep(3); g.q.key('ret')
            for _ in range(10):
                time.sleep(3); st = state()
                if re.search(r'^client .* app=notepad ', st, re.M): break
            else: out(f'   no Notepad yet ({go + 1})', st[:3000]); continue
            break
        time.sleep(12); P = L.places(state())
        if not P['note']: sh("ps | grep -v ' \\[' | tail -40; tail -20 /run/rudolf/*.log 2>/dev/null | tail -40", 30); ok('6. Notepad again', False, state()[-1200:]); return None
        return P
    def again(b):   # the native desktop started again as the build B, the session going on, with Notepad open: its places
        sh(f"cp /tmp/fx/{b} /tmp/rn.new; rm -f /tmp/nstate /tmp/nlat; P0=$(pgrep -f 'rn[.]orig [-]-rudolf-kiosk|rudolf-native [-]-rudolf-kiosk'); mv /tmp/rn.new /tmp/rn.orig; kill $P0; sleep 3; kill -9 $P0 2>/dev/null; for i in $(seq 1 60); do [ -s /tmp/nstate ] && break; sleep 2; done; head -2 /tmp/nstate", 200)
        time.sleep(25); return notepad(b)
    def ready(tag):   # before each turn: no menu open, Notepad in front and empty, its place read again
        sh("rm -f /tmp/nlat.hold", 20, False); g.q.key('esc'); time.sleep(1); at(SW - 200, SH - 200); time.sleep(1); P = L.places(state())
        if not P['note']: vm.shot('no-notepad'); P = notepad() or P
        for _ in range(12):
            time.sleep(3); q = L.places(state())
            if q['note'] == P['note']: break
            P = q
        if P['note']: at(P['note'][0] + 200, P['note'][1] + 200); time.sleep(.5); vm.keys('ctrl+a', 'delete')
        vm.shot(tag); sh("touch /tmp/nlat.hold", 20, False); return P if P['note'] else None
    # ---- Part 6, item 6: while the computer is busy: the release's base layer and one with this tree's start-up files, each started twice, in turns
    if PART == 'first':
        NUM['load'] = []; NUM['chromium'] = []; NUM['shares'] = []
        LD = {'idle': '', 'cpu': '/tmp/load165 burn FILE 4', 'build': '/tmp/load165 build FILE 4', 'game': '/tmp/load165 game FILE',
              'copy': "sh -c 'dd if=/dev/urandom of=/persist/big bs=1M count=300; while :; do cp /persist/big /persist/big2; sync; echo 3 > /proc/sys/vm/drop_caches; done'"}
        end = "pkill -f '^/tmp/load165 [bg]'; pkill -f 'persist/bi[g]'; sleep 2; rm -f /persist/big /persist/big2"
        FULL = [('full', f'echo full > {PRE}; cat {PRE}', f'echo voluntary > {PRE}')] if os.environ.get('LAG165_FULL') else []   # (preempt=full, the other change item 6 names)
        LOADS = os.environ.get('LAG165_LOADS', 'idle cpu build game').split()   # (and copy: a file copied over and over)
        drives = {'main': DRV, 'this': other_drive()}
        for turn, name in ((1, 'main'), (1, 'this'), (2, 'this'), (2, 'main')):
            DRV_NOW = drives[name]; native_up(f'n{turn}{name}'); sh(MNT); P = notepad()
            if not P: break
            o = sh(FACTS, 60, turn == 1); pri = {}
            for m in re.findall(r'^P (-?\d+) (\S+) (.+)$', o, re.M): pri.setdefault(m[2], set()).add(int(m[0]))
            pri = {k: sorted(v) for k, v in pri.items() if k in ('Xorg', 'rudolf-display', 'rn.orig', 'WebKitWebProces', 'rudolfd', 'rudolf-power', 'pulseaudio')}
            NUM['shares'].append({'system': name, 'turn': turn, 'priority': pri}); out(name, turn, 'priorities:', pri)
            sh("touch /tmp/nlat.hold", 20, False); out(B.HEAD)
            r = B.run(P, lambda a: sh(ENV + ' /tmp/load165 first /tmp/fx/latprobe --nap 1 ' + a, 600, False), lambda c: sh(c, 120, False), [(name, '', '')] + FULL * (name == 'main'),
                      [(k, LD[k], end if k != 'idle' else '') for k in LOADS], '/tmp', out, N, os.environ.get('LAG165_LOADROUNDS', '2'), 1, ready)
            for x in r: x['turn'] = turn
            NUM['load'] += r; sh("rm -f /tmp/nlat.hold", 20, False); sh("echo standard > /persist/etc/rudolf-desktop-engine; sync", 30); vm.stop(); time.sleep(3)
            # Chromium mode on the same system
            vm, g, up = boot(f'c{turn}{name}'); js = jsfn(g); sh = lambda c, t=60, show=True: run(g, c, t, show); e2 = time.time() + 600
            while time.time() < e2 and js("typeof userLogin=='function'", 20) is not True: time.sleep(5)
            time.sleep(40); chromium_load(g, js, sh, name, turn); sh("echo native > /persist/etc/rudolf-desktop-engine; sync", 30); vm.stop(); time.sleep(3)
        L2 = sorted(NUM['load'], key=lambda x: (x['load'], x['way'], x['turn'])); out(B.HEAD); [out(B.line(x)) for x in L2]
        for d in sorted(NUM['chromium'], key=lambda d: (d['load'], d['way'], d['turn'])): out('Chromium', json.dumps(d))
        ok('9. both systems measured twice, with every load, and every input seen', len([x for x in L2 if x['way'] != 'full']) == 4 * len(LOADS) and all(len(x['cases']) == 4 and all(c['n'] and c['missed'] * 10 <= c['n'] for c in x['cases']) for x in L2), len(L2))
        T, M = ([x['priority'] for x in NUM['shares'] if x['system'] == n and 'priority' in x] for n in ('this', 'main')); K = ('rn.orig', 'WebKitWebProces', 'Xorg', 'rudolf-display')
        ok("10. this tree's: the desktop, its pages, the X server and rudolf-display at -5, rudolfd at 0", len(T) == len(M) == 2 and all(t.get(k) == [-5] for t in T for k in K) and all(t.get('rudolfd') == [0] for t in T + M), NUM['shares'])
        # Each turn of the one against each turn of the other (two runs on two machines, docs/latency-1.6.5.md, said what holds in every turn). The slow letters and
        # Start menus are better in most turns and not in all: printed, not asked for. The Start menu by when it is whole: its first frame that can be seen
        # comes at about 23 or about 37 ms, and a busy computer only changes which
        def turns(load, way, case, k): return [c['last_ms' if case == 'menu-super' else 'first_ms'][k] for x in L2 if x['load'] == load and x['way'] == way for c in x['cases'] if c['name'] == case and c['n']]
        G = [(l, c, k, turns(l, 'this', c, k), turns(l, 'main', c, k)) for l in ('cpu', 'build') for c, k in (('drag-behind', 'p50'), ('drag-behind', 'p95'), ('drag', 'p95'))]
        name_same = all(x['priority'].get('rn.orig') == [-5] for x in NUM['shares'] if x['system'] == 'main' and 'priority' in x)   # (once a release has the change, the two are the same)
        ok('11. with the processors taken (cpu, build) sooner than on main, every turn than every turn of main: the desktop behind a dragged window (p50, p95), the window itself (p95)', name_same or all(t and m and max(t) < min(m) for *_, t, m in G), G)
        slow = [(l, c, t, m) for l in LOADS for c in ('key-app', 'menu-super', 'drag', 'drag-behind') for t, m in [(turns(l, 'this', c, 'p50'), turns(l, 'main', c, 'p50'))] if t and m and min(t) > max(m) + max(2, .1 * max(m))]
        ok('12. nothing is slower than on main, with any load (medians, every turn than every turn of main, by more than 2 ms or a tenth)', not slow, slow)
        lost = {l: [max(x['done']['a_second'] for x in L2 if x['load'] == l and x['way'] == w) for w in ('main', 'this')] for l in ('cpu', 'build', 'game')} if {x['way'] for x in L2} >= {'main', 'this'} else {}
        ok('13. the program beside it gets as much done (a tenth less at most; the game its frames)', lost and all(v[1] >= .9 * v[0] for v in lost.values()) and lost['game'][1] >= .99 * lost['game'][0], lost)
    # ---- Part 6, item 6: while the memory is short: the ways in turns on one start
    def picture(name):   # (what was on the screen, small, in the log itself: base64 of a PNG)
        import base64, io; from PIL import Image
        f = [vm.shot(name)]
        b = io.BytesIO(); Image.open(f[0]).convert('L').resize((640, 400)).quantize(16).save(b, 'PNG', optimize=True); print('PICTURE ' + name + ' ' + base64.b64encode(b.getvalue()).decode(), flush=True)
    if PART == 'memory':
        NUM['memory'] = []; NUM['fill'] = []; WAYS = [w.split(':') for w in os.environ.get('LAG165_WAYS', 'before:zstd:0 this:zstd:212').split()]; OVER = os.environ.get('LAG165_OVER', '1100')
        sh(MNT + "; cp /tmp/fx/latprobe /tmp/fx/kload /tmp/; for p in $$ $PPID; do echo -1000 > /proc/$p/oom_score_adj; done; cat /run/rudolf/memory; cat /sys/block/zram0/comp_algorithm; uname -r; cat /sys/fs/cgroup/screen/cgroup.procs | while read p; do cat /proc/$p/comm; done; free -m", 60)
        P = notepad()
        if not P: raise RuntimeError('no Notepad')
        for t in range(int(os.environ.get('LAG165_TURNS', '4'))):
            for way, comp, low in (WAYS if t % 2 == 0 else WAYS[::-1]):
                P = ready(f'{t}{way}') or P; d = M165.turn(sh, P, way, comp, low, OVER, out); d['turn'] = t + 1; NUM['memory'].append(d); out(M165.HEAD); out(M165.line(d))
                if not d['cases'].get('key-app', {}).get('n'): picture(f'letter-missed-{t}{way}')
        sh("rm -f /tmp/nlat.hold", 20, False); vm.shot('after-memory')
        if os.environ.get('LAG165_LOOK'):
            def typed(tag):   # abc typed on QEMU's keyboard with Notepad in front, looked at after 1, 5 and 20 s, then taken away again
                X, Y = P['note'][:2]; at(X + 200, Y + 200); time.sleep(1); g.q.type('abc'); time.sleep(1); picture(tag + '-1'); sh(M165.DOING, 60); time.sleep(4); picture(tag + '-5'); time.sleep(15); picture(tag + '-20'); sh(M165.DOING, 60)
                vm.keys('ctrl+a', 'delete'); time.sleep(2)
            P = ready('look') or P; sh("rm -f /tmp/nlat.hold", 20, False); typed('free'); M165.detached(sh, f'sh /tmp/fx/look {OVER}', 200, out); typed('short'); typed('short-again'); st = state(); out(st[:200], [l for l in st.splitlines() if 'notepad' in l or l.startswith(('focus', 'active'))][:6])
            sh("pkill -f '^/tmp/kload'; true", 60, False); time.sleep(30); typed('after')
        for guard in os.environ.get('LAG165_FILL', '').split(): o = M165.detached(sh, f'sh /tmp/fx/fill {guard}', 600, out); out(o[-4000:]); NUM['fill'] += re.findall(r'^fill .*$', o, re.M)
        out(M165.HEAD); [out(M165.line(d)) for d in sorted(NUM['memory'], key=lambda d: (d['way'], d['turn']))]; [out(x) for x in NUM['fill']]
        F = lambda g: [x for x in NUM['fill'] if f'guard={g} ' in x]
        if F('before'): ok("15a. each turn ran with the memory guard it names", all('guard_right=yes' in x for x in NUM['fill']) and all('desktop_place=-800' in x for x in F('this')), NUM['fill'])
        if F('this'): ok("15. with this tree's memory guard, the memory used up by programs smaller than the desktop: they are ended, never the desktop", all('desktop=kept' in x and 'ended=0' not in x for x in F('this')), NUM['fill'])
        if NUM['memory']: ok('14. every way measured every turn, the desktop still there and nothing ended', len(NUM['memory']) and all(len(d['cases']) == 6 and all(c['n'] for c in d['cases'].values()) and d['stalls'].get('oom') == '0' for d in NUM['memory']), [(d['way'], d['turn'], list(d['cases']), d['stalls']) for d in NUM['memory']])
    # ---- Part 6, item 4: with the real rudolfd, what the main thread waits for it, and what letters and drags feel of it: both builds in turns
    if PART in ('', 'rudolfd') and OWN and HELD:
        NUM['held'] = []
        for turn, b in enumerate(('rudolf-native-held', 'rudolf-native') * 2):
            P = again(b)
            if not P: break
            time.sleep(6); a = held(lat()); t0 = time.time(); C2 = L.run([c for c in L.rest(P) if c[0] in ('key-app', 'drag')], probe, lambda: '', '60', '4'); time.sleep(6); z = held(lat()); dt = time.time() - t0
            d = {k: [v[0] - a.get(k, (0, 0))[0], round(v[1] - a.get(k, (0, 0))[1], 1), v[2]] for k, v in z.items() if v[0] > a.get(k, (0, 0))[0]}; tot = sum(v[1] for v in d.values())
            NUM['held'].append({'build': b, 'seconds': round(dt), 'waited_ms': round(tot, 1), 'by': d, 'cases': C2})
            out(f'turn {turn + 1}: {b}: in {dt:.0f} s the main thread waited {tot:.0f} ms for rudolfd'); print(L.table(C2)); LOG.write(L.table(C2) + '\n')
            for k, v in sorted(d.items(), key=lambda x: -x[1][1]): out(f'   {k}: {v[0]} times, {v[1]} ms, the longest {v[2]} ms')
        H = NUM['held']
        if len(H) == 4:
            w = [x['waited_ms'] / x['seconds'] for x in H]; ok('6. the main thread waits less than a tenth of what it did for rudolfd', max(w[1], w[3]) * 10 <= min(w[0], w[2]), w)
    # ---- ...its second half: the pop-ups and the volume's slider, with the real rudolfd: main's build and this one in turns; then a switch of
    # quick settings turned over and back, for what a change of the settings makes the main thread wait
    if PART in ('', 'once') and OWN and MAIN:
        NUM['once'] = []; ASK = ('volume', 'mobile/airplane', 'mobile/status', 'vpn', 'net', 'info', 'brightness', 'share/served', 'bootmenu')
        for turn, b in enumerate(('rudolf-native-main', 'rudolf-native') * 2):
            P = again(b)
            if not P: break
            st = state(); h = hit(st, 'vol \\S+'); rng = None
            if h:
                at(*h); time.sleep(3); m = re.search(r'^flybtn range (\d+) (\d+)$', state(), re.M); rng = [int(x) for x in m.groups()] if m else None; at(SW - 200, SH - 400); time.sleep(2)
                if turn == 0: at(*h); time.sleep(2); vm.shot('volume'); at(SW - 200, SH - 400); time.sleep(2)
            time.sleep(6); a = held(lat()); C2 = L.run(L.pops(P, st, rng), probe, lambda: '', '12', '4'); time.sleep(6); z = held(lat())
            diff = lambda a, z: {k: [v[0] - a.get(k, (0, 0))[0], round(v[1] - a.get(k, (0, 0))[1], 1), v[2]] for k, v in z.items() if v[0] > a.get(k, (0, 0))[0]}
            d = diff(a, z); q = hit(state(), 'qs \\S+')
            for _ in range(4):
                if not q: break
                at(*q); time.sleep(2); m = re.search(r'^flybtn qs:0 (\d+) (\d+)$', state(), re.M)
                if m: at(*[int(x) for x in m.groups()]); time.sleep(4)
                at(SW - 200, SH - 400); time.sleep(2)
            time.sleep(6); d2 = diff(z, held(lat())); NUM['once'].append({'build': b, 'by': d, 'dark_switch_4_times': d2, 'cases': C2})
            out(f'turn {turn + 1}: {b}: the pop-ups and the slider'); print(L.table(C2)); LOG.write(L.table(C2) + '\n')
            for k, v in sorted(d.items(), key=lambda x: -x[1][1]): out(f'   waited: {k}: {v[0]} times, {v[1]} ms, the longest {v[2]} ms')
            for k, v in sorted(d2.items(), key=lambda x: -x[1][1]): out(f'   waited, dark mode switched four times: {k}: {v[0]} times, {v[1]} ms, the longest {v[2]} ms')
        O = NUM['once']
        if len(O) == 4:
            ok('7. the pop-ups and the slider: all seen, and none of their questions waited for by this build', all(len(x['cases']) >= 3 and all(c['n'] and c['missed'] * 20 <= c['n'] for c in x['cases']) for x in O[1::2])
               and not [k for x in O[1::2] for k in x['by'] if k.split(':/api/')[-1] in ASK], [(x['build'], x['by'], [(c['name'], c['n'], c['missed']) for c in x['cases']]) for x in O])
            p = lambda x: {c['name']: c['first_ms']['p50'] for c in x['cases'] if c['n']}; w = [p(x) for x in O]
            ok('8. none slower than main by more than 5 ms (medians, the better of two turns each)', all(min(w[1].get(k, 1e9), w[3].get(k, 1e9)) <= min(w[0][k], w[2].get(k, 1e9)) + 5 for k in w[0]), w)
except RuntimeError as e:
    ok('the run went on: ' + str(e), False)
finally:
    try:
        if vm: vm.stop()
    except Exception: pass
open(f'lag165-qemu{PART and "-" + PART}.json', 'w').write(json.dumps(NUM, indent=1))
out(f'{sum(R)}/{len(R)} passed'); sys.exit(0 if R and all(R) else 1)
