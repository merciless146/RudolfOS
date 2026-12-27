# Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 8, before any change): what rudolf-display (the window manager of the Chromium and
# Lite desktops, and Native's input) does as root today, from a real run of a release in QEMU, and the numbers Part 8's gates
# compare with. Tests only; nothing is published.
#   python3 wm165_t.py RELEASE-DIR ENGINE     (root; SB_PARTS, QEMU, QEMU_ACCEL as for cfg164_t.py; gcc, libx11-dev, strace)
# ENGINE: chromium, native, lite, or soft (Chromium on the software display: Xvfb copied to the framebuffer).
#   1. measured, nothing traced: rudolf-display's memory and processor time, idle and with a window repainted 60 times a second;
#      the time from a key's, a movement's and a click's event in the kernel to the program's window, and from a place given by
#      the desktop to the window being there (wm165/wmtool.c), three rounds
#   2. traced: rudolf-display started anew by the session under strace, and each thing it reacts to done once (PHASES below): every
#      file opened, made, renamed or removed, every ioctl by device, every program started, by phase
#   3. the same program started as an ordinary user, and again with only the groups input and video: what is refused it
#   (2 and 3 were done on the release before the change, 2026-12-25; 2 can be done again on either; 3 is now what it is)
# Since the change (Part 8, item 1): BASE_A and BASE_B, two base layers (wm165/base.sh: main's and the change's), in slots a and b of
# one drive. 1 is done on each in turns (a b a b), so they are compared in the same virtual machine; and
#   4. checked, on b: rudolf-display as the user rdisplay in the real system: who it is, what it was given and by whom, that an account
#      cannot read a keyboard; the keys, a keyboard plugged in, the screen off and on, the power button, the emergency keys, the
#      monitors, the display started again, Xorg ended (the software display takes over), sleep, sign-in and sign-out; what
#      somebody who has taken it over reaches; that the health log has nothing to say
# Writes wm165-ENGINE.txt (the log), .json and .md. RUNS=measure,check,trace chooses (the first two).
import collections, glob, json, os, re, shutil, struct, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, QT)
T0 = time.time()

# ---------------------------------------------------------------- the trace, read (also: wm165_t.py --read TRACE-DIR PHASES-FILE)
NOISE = re.compile(r'^(/lib|/usr/lib/x86_64|/usr/lib/aarch64|/etc/ld\.so|/usr/share/X11/locale|/usr/share/locale|/usr/lib/locale|/persist/wm165)')
def norm(p):
    p = re.sub(r'^/dev/input/event\d+$', '/dev/input/eventN', p); p = re.sub(r'^/proc/\d+/', '/proc/PID/', p)
    p = re.sub(r'^(/run/rudolf/inhibit/)\d+-\d+-\d+$', r'\1UID-PID-N', p)
    return re.sub(r'(/sys/class/(?:backlight|power_supply)/)[^/]+/', r'\1NAME/', p)
def read_trace(d, phases):
    ph = []
    for l in open(phases):
        a = l.split(None, 1)
        if len(a) == 2: ph.append((float(a[0]), a[1].strip()))
    def phase(t):
        n = 'the start'
        for s, name in ph:
            if t >= s: n = name
        return n
    calls = collections.Counter(); per = collections.OrderedDict(); execs = collections.OrderedDict(); opened = {}
    for f in sorted(glob.glob(os.path.join(d, 't.*'))):
        L = open(f, errors='replace').read().splitlines()
        first = next((x for x in L if ' execve(' in x), '')
        main = L and ' execve(' in L[0] and '/rudolf-display"' in L[0]
        if not main:
            m = re.match(r'([\d.]+) execve\("([^"]+)", \[(.*?)\]', first)
            # (only what rudolf-display itself started: a shell on one of Rudolf OS's scripts)
            if m and re.search(r'"sh", "/usr/lib/rudolf/', m.group(3)): execs.setdefault(phase(float(m.group(1))), collections.Counter())[' '.join(re.findall(r'"([^"]*)"', m.group(3))[1:])] += 1
            continue
        for l in L:
            m = re.match(r'([\d.]+) (\w+)\((.*)$', l)
            if not m: continue
            t, c, a = float(m.group(1)), m.group(2), m.group(3); calls[c] += 1
            res = re.search(r'\) += (-?\w+)(?:<[^>]*>)?(?: (E\w+))?', a); err = res.group(2) if res and res.group(2) else ''
            P = per.setdefault(phase(t), collections.Counter())
            if c in ('open', 'openat', 'creat'):
                q = re.search(r'"([^"]*)"(?:, ([A-Z_|]+))?', a)
                if not q or NOISE.match(q.group(1)): continue
                fl = q.group(2) or ''; how = 'write' if 'WRONLY' in fl else 'read and write' if 'RDWR' in fl else 'list' if 'DIRECTORY' in fl else 'read'
                if 'APPEND' in fl: how = 'append'
                P[(how, norm(q.group(1)), err)] += 1; opened[q.group(1)] = 1
            elif c in ('rename', 'renameat', 'renameat2'):
                q = re.findall(r'"([^"]*)"', a); P[('rename onto', norm(q[-1]), err)] += 1
            elif c in ('unlink', 'unlinkat', 'chmod', 'fchmodat', 'mkdir', 'mkdirat', 'link', 'symlink'):
                q = re.findall(r'"([^"]*)"', a); P[({'unlink': 'remove', 'unlinkat': 'remove'}.get(c, c), norm(q[0]) if q else '?', err)] += 1
            elif c == 'ioctl':
                q = re.match(r'\d+<([^>]*)>, (.*?)[,)]', a)
                if q and not q.group(1).startswith(('pipe', 'socket')):
                    code = re.sub(r'^EVIOCG\w+.*', 'EVIOCG...', q.group(2)); P[('ioctl ' + code, norm(q.group(1).split('<')[0]), err)] += 1
            elif c == 'connect':
                q = re.search(r'sun_path=(@?"[^"]*")', a)
                if q: P[('connect', q.group(1).replace('"', ''), err)] += 1
            elif c in ('access', 'faccessat', 'faccessat2', 'stat', 'lstat', 'newfstatat', 'statx', 'readlink'):
                q = re.search(r'"([^"]+)"', a)
                if q and not NOISE.match(q.group(1)): P[('look at', norm(q.group(1)), err)] += 1
            elif c in ('kill', 'setuid', 'setgid', 'setpriority', 'sched_setscheduler', 'mount', 'ptrace', 'prctl'): P[(c, a[:80], err)] += 1
    return calls, per, execs, opened
def as_md(name, calls, per, execs):
    o = [f'### {name}', '']
    seen = set()
    for ph in per:
        new = [(k, n) for k, n in per[ph].items() if k not in seen]; seen |= set(per[ph])
        run_ = execs.get(ph, {})
        if not new and not run_: o.append(f'- **{ph}**: nothing it had not done already'); continue
        o.append(f'- **{ph}** (first seen here):')
        for (how, p, err), n in sorted(new): o.append(f'  - {how} `{p}`{" -> " + err if err else ""}')
        for c, n in sorted(run_.items()): o.append(f'  - **starts, as root:** `{c}`{f" ({n} times)" if n > 1 else ""}')
    for ph in execs:
        if ph not in per: o += [f'- **{ph}**: **starts, as root:** `{c}`' for c in execs[ph]]
    o += ['', 'System calls: ' + ', '.join(f'{c}' for c, n in sorted(calls.items())), '']
    return '\n'.join(o)
if len(sys.argv) > 3 and sys.argv[1] == '--read':
    c, p, e, _ = read_trace(sys.argv[2], sys.argv[3]); print(as_md('trace', c, p, e)); sys.exit(0)

import sbvm
from guest import Guest
from ser import Ser
REL, ENGINE = os.path.abspath(sys.argv[1]), sys.argv[2]
assert ENGINE in ('chromium', 'native', 'lite', 'soft'), 'ENGINE: chromium native lite soft'
RUNS = (os.environ.get('RUNS') or 'measure,check').split(','); MEM = int(os.environ.get('MEM', '4096')); DMB = int(os.environ.get('DMB', '6000'))
PARTS = os.environ.get('SB_PARTS', '/nonexistent')
LOG = open(f'wm165-{ENGINE}.txt', 'w'); J = {'engine': ENGINE}; FAILS = []
def out(*a, quiet=False, sep_=' '):
    s = f'[{int(time.time() - T0):5d}s] ' + sep_.join(str(x) for x in a); LOG.write(s + '\n'); LOG.flush()
    if not quiet: print(s[:7000], flush=True)
def ok(n, c, d=''):
    out(('PASS ' if c else 'FAIL ') + n + ('' if c or d == '' else ' - ' + str(d)[-600:]))
    if not c: FAILS.append(n)
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: (re.search(rf'^{k} (.*)$', man, re.M) or re.search('()', '')).group(1)
J['release'] = mv('serial')
W = os.path.abspath(f'wwm165-{ENGINE}'); shutil.rmtree(W, ignore_errors=True); os.makedirs(W); IMG = f'{W}/drive.img'; START = 2048
ENGFILE = {'native': 'native', 'lite': 'webkit'}.get(ENGINE)

WRAP = r'''#!/bin/sh
# rudolf-display's place while wm165_t.py traces it: who starts it and how, and the long-running one under strace
T=/persist/wm165
echo "$(id -u) | $* | $(tr '\0' ' ' < /proc/$PPID/cmdline 2>/dev/null | cut -c1-160)" >> $T/callers 2>/dev/null
case "$1" in
# (found by PATH, so its first argument stays "rudolf-display": the image's pgrep and pkill are BusyBox's, which match that)
--input|/run/xvfb/*|--user) PATH=$T/bin:$PATH; exec $T/ld.so --library-path $T/lib $T/strace -D -ff -ttt -y -s 200 -e 'trace=!poll,recvmsg,writev,clock_gettime' -o $T/tr/t rudolf-display "$@" ;;
*) exec $T/bin/rudolf-display "$@" ;;
esac
'''
def tools(d):
    os.makedirs(f'{d}/lib'); os.makedirs(f'{d}/bin'); os.makedirs(f'{d}/tr')
    subprocess.run(['gcc', '-O2', '-o', f'{d}/wmtool', os.path.join(HERE, 'wm165', 'wmtool.c'), '-lX11'], check=True)
    subprocess.run(['gcc', '-O2', '-static', '-o', f'{d}/cardhunt', os.path.join(HERE, 'wm165', 'cardhunt.c')], check=True)
    # (strace and setpriv of this machine with their own libraries: the release has neither for sure)
    for b in ('strace', 'setpriv'):
        p = shutil.which(b); shutil.copy(p, f'{d}/{b}')
        for l in subprocess.run(['ldd', p], capture_output=True, text=True, env={'PATH': os.environ['PATH']}).stdout.splitlines():
            m = re.search(r'=> (/(?:usr/)?lib\S+)', l) or re.search(r'^\s*(/lib\S*ld-linux\S+)', l)
            if m: shutil.copy(os.path.realpath(m.group(1)), f'{d}/ld.so' if 'ld-linux' in m.group(1) else f'{d}/lib/{os.path.basename(m.group(1))}')
    open(f'{d}/wrap', 'w').write(WRAP); os.chmod(f'{d}/wrap', 0o755); open(f'{d}/callers', 'w').close(); os.chmod(f'{d}/callers', 0o666); os.chmod(f'{d}/ld.so', 0o755)
SLOTS = ['a', 'b'] if os.environ.get('BASE_B') else ['a']; LAST = SLOTS[-1]
def make_drive():
    T = f'{W}/tree'; os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc'); tools(f'{T}/wm165')
    for sl in SLOTS:
        d = f'{T}/os/system/{sl}'; os.makedirs(d)
        for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs'): shutil.copy((os.environ.get('BASE_' + sl.upper()) if n == 'base.sfs' else None) or f'{REL}/{n}', f'{d}/{n}')
        open(f'{d}/RELEASE', 'w').write(f"serial {mv('serial')}\nversion {mv('version')}\nreleased {mv('released')}\nchromium {mv('chromium')}\nkernel {mv('kernel')}\nnotes wm165\n")
        open(f'{d}/complete', 'w').write('1\n')
    open(f'{T}/os/system/state', 'w').write(f"good=a\nprev={'b' if 'b' in SLOTS else ''}\nnext=\ntries=0\nfailed=\n")
    subprocess.run(['chown', '-R', '1000:1000', f'{T}/home/rudolf'], check=True)
    with open(IMG, 'wb') as f: f.truncate((START + DMB * 2048 + 2048) * 512)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, '-E', f'offset={START * 512}', IMG, f'{DMB}M'], check=True); shutil.rmtree(T)
    with open(IMG, 'r+b') as f: f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', START, DMB * 2048)); f.seek(510); f.write(b'\x55\xaa')

INIT_JS = "(()=>{const o=document.getElementById('oobe');if(o)o.remove();try{svj('bd95setup',1)}catch(e){};return 1})()"
def boot(tag, slot='a', soft=False):
    app = f'quiet loglevel=3 consoleblank=0 rudolf.slot={slot} rudolf.debug=1' + (' rudolf.softdisplay=1' if ENGINE == 'soft' or soft else '')
    extra = ['-drive', f'file={IMG},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=wm165', '-kernel', f'{REL}/vmlinuz', '-append', app]
    vm = sbvm.VM(f'wm165{ENGINE}{tag}', PARTS, [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3); time.sleep(20); g.s.read(0.5); up = False; end = time.time() + 600
    while time.time() < end and not up:
        try: up = 'UP42' in g.sh('echo "UP$((40+2))"', 8)
        except OSError: pass
        if vm.p.poll() is not None: break
        if not up: time.sleep(2)
    out(f'start {tag}: serial shell {"up" if up else "NOT up"}'); return vm, g, up
def run(g, c, t=60):
    f = os.path.join(W, 'c.sh'); open(f, 'w').write('T=/persist/wm165\n' + c + '\n'); g.put(f, '/tmp/wm.sh', '644')
    o = g.sh('sh /tmp/wm.sh 2>&1', t); out('$', c.strip()[:300].replace('\n', ' ; '), quiet=True); out(o.rstrip()[-6000:], quiet=True); return o
def desktop(g):
    return 'BOOTOK' in run(g, 'i=0; while [ $i -lt 600 ] && [ ! -e /run/rudolf/bootok ]; do sleep 1; i=$((i+1)); done; [ -e /run/rudolf/bootok ] && echo BOOTOK || { echo NO-DESKTOP; tail -20 /run/rudolf/session.log; }; echo "EN $(cat /run/rudolf/desktop-engine) $(cat /run/rudolf/display-mode) $(cat /run/rudolf/display-reason) $(cat /run/rudolf/gpu)"', 700)
def stop(vm, g):
    try: g.sh('sync', 30)
    except Exception: pass
    vm.stop(); time.sleep(2)

STATE = r'''
P=$(pgrep -x rudolf-display | head -1); echo "PID $P $(tr '\0' ' ' < /proc/$P/cmdline)"
grep -E '^(Uid|Gid|Groups|CapEff|CapBnd|NoNewPrivs|Seccomp|VmRSS):' /proc/$P/status; grep -E '^(Pss|Private_Dirty):' /proc/$P/smaps_rollup
stat -c 'STAT %a %u:%g %n' /run/rudolf /run/rudolf/* /dev/input /dev/input/event* /dev/fb0 /dev/tty1 /tmp/.X11-unix/X0 /persist /home/* 2>/dev/null
grep -E ' /(proc|sys|run|dev) ' /proc/mounts | sed 's/^/MNT /'
id rudolf; cat /etc/group | grep -E '^(input|video|tty):'
command -v setpriv >/dev/null && echo "SETPRIV $(command -v setpriv)" || echo 'SETPRIV none'
command -v xrandr || echo 'no xrandr'
'''
IDLE = r'''
P=$(pgrep -x rudolf-display | head -1); tk() { awk '{print $14+$15}' /proc/$P/stat; }; sw() { awk '/ctxt_switches/{s+=$2} END{print s}' /proc/$P/status; }
A=$(tk); S=$(sw); sleep 60; B=$(tk); echo "IDLE ticks $((B-A)) in 60 s, wake-ups $(( $(sw) - S )), RSS $(awk '/^VmRSS/{print $2}' /proc/$P/status) kB, PSS $(awk '/^Pss:/{print $2}' /proc/$P/smaps_rollup) kB"
A=$(tk); DISPLAY=:0 $T/wmtool paint 10; B=$(tk); echo "PAINTCPU ticks $((B-A)) (100 a second)"; DISPLAY=:0 $T/wmtool fast 5; sleep 3
'''
HOT = r"""cp /usr/lib/rudolf/hotkey /tmp/hotkey.was; printf '#!/bin/sh\necho x >> /run/hot\n' > /tmp/hotkey.one; chmod 755 /tmp/hotkey.one; : > /run/hot
mount --bind /tmp/hotkey.one /usr/lib/rudolf/hotkey; $T/wmtool hot /run/hot 60; umount /usr/lib/rudolf/hotkey"""
def measure():
    J['m'] = {sl: {'idle': [], 'lat': [], 'state': []} for sl in SLOTS}
    rounds(range(2) if len(SLOTS) > 1 else range(1), SLOTS); bad = compare()
    # (a gate missed: two more starts of each, the change first, and the gates over every round measured, the first ones too. On the
    #  software display a whole start's keys take about 100 or about 300 microseconds, on main as well: two starts each can fall either way)
    if bad: out('missed, measured again:', '; '.join(bad)); rounds(range(2, 4), SLOTS[::-1]); bad = compare()
    for b in bad: ok('gate: ' + b, False)
def rounds(ks, order):
    for k in ks:
        for sl in order:
            vm, g, up = boot(f'm{k}{sl}', sl); R = J['m'][sl]
            if not up or not desktop(g): ok(f'measured {sl}: the desktop came up', False); stop(vm, g); continue
            run(g, 'sleep 45', 90); R['state'].append(run(g, STATE, 30)); out(R['state'][-1].strip()[:900])
            for i in range(2):
                o = run(g, IDLE, 150); R['idle'] += re.findall(r'^((?:IDLE|PAINT|FAST).*)$', o, re.M)
                o = run(g, 'DISPLAY=:0 $T/wmtool lat 300; echo desktop > /run/rudolf/wm; sleep 2; ' + HOT, 260); L = re.findall(r'^(LAT.*)$', o, re.M); R['lat'] += L; out(f'{sl}, start {k}, round {i}:', ' | '.join(L))
            vm.shot(f'measured{k}{sl}'); stop(vm, g)
def compare():
    med = lambda v: (sorted(v)[len(v) // 2] + sorted(v)[(len(v) - 1) // 2]) // 2 if v else None
    bad = []
    def gate(n, c):
        if c: ok('gate: ' + n, True)
        else: bad.append(n)
    T = ['', f'#### {ENGINE}, in turns in one virtual machine', '', '| | ' + ' | '.join({'a': 'main', 'b': 'the change'}[x] if len(SLOTS) > 1 else x for x in SLOTS) + ' |', '|---|' + '---|' * len(SLOTS)]
    def row(name, f):
        c = []
        for sl in SLOTS:
            v = f(J['m'][sl]); c.append(f'{med(v)} ({min(v)} to {max(v)})' if v else 'none'); J['m'][sl].setdefault('med', {})[name] = med(v)
        T.append(f'| {name} | ' + ' | '.join(c) + ' |')
    ints = lambda rx, L: [int(x) for x in re.findall(rx, '\n'.join(L), re.M)]
    row('its own memory, kB (PSS)', lambda R: ints(r'PSS (\d+)', R['idle'])); row('its processor time in 60 s idle, 1/100 s', lambda R: ints(r'IDLE ticks (\d+)', R['idle']))
    row('its wake-ups in 60 s idle', lambda R: ints(r'wake-ups (\d+)', R['idle'])); row('its processor time in 10 s of repainting, 1/100 s', lambda R: ints(r'PAINTCPU ticks (\d+)', R['idle']))
    row('a window repainted 60 times a second: times in 10 s', lambda R: ints(r'^PAINT (\d+)', R['idle'])); row('...as often as it can: times in 5 s', lambda R: ints(r'^FAST (\d+)', R['idle']))
    for w in ('key', 'move', 'click', 'place', 'hotkey'): row(f'{w}, microseconds, the middle of each round', lambda R, w=w: ints(rf'LAT {w} n=\d+ lost=\d+ p50=(\d+)', R['lat'])); row(f'{w}, the slowest of 100', lambda R, w=w: ints(rf'LAT {w} n=.*p99=(\d+)', R['lat']))
    open(f'wm165-{ENGINE}.md', 'a').write('\n'.join(T) + '\n'); out('\n'.join(T))
    for sl in SLOTS:
        L = '\n'.join(J['m'][sl]['lat']); ks = [int(x) for x in re.findall(r'LAT key n=(\d+)', L)]
        ok(f'measured {sl}: keys, movements, clicks and hotkeys arrive', ks and min(ks) >= 290 and re.search(r'LAT hotkey n=(5\d|60) ', L) and all(re.search(rf'LAT {k} n=(29\d|300)', L) for k in ('move', 'click')), L)
    if len(SLOTS) > 1:   # (Part 8, item 5: not slower. Medians of the rounds; one of GitHub's machines differs from moment to moment by this much)
        A, B = J['m']['a']['med'], J['m']['b']['med']
        for w in ('key', 'move', 'click', 'place'):
            n = f'{w}, microseconds, the middle of each round'; x, y = A.get(n), B.get(n)
            if x and y: gate(f'a {w} is no slower ({x} -> {y} microseconds)', y <= x * 1.25 + 60)
        n = 'hotkey, microseconds, the middle of each round'; gate(f'a hotkey no slower to a hand ({A.get(n)} -> {B.get(n)} microseconds; under 5 ms more)', A.get(n) and B.get(n) and B[n] <= A[n] + 5000)
        n = 'its own memory, kB (PSS)'; gate(f'its memory ({A[n]} -> {B[n]} kB) within 1 MiB', B[n] <= A[n] + 1024)
    return bad

# one phase: its name, what is done in the guest (or a function of the VM and the guest), how long it may take
K = lambda s: f'$T/wmtool keys {s}'
def plug(vm, g): vm.q.cmd('device_add', driver='usb-kbd', id='wmk'); time.sleep(8); vm.q.cmd('device_del', id='wmk'); time.sleep(5)
def sleepwake(vm, g):
    g.s.s.send(b'echo mem > /sys/power/state; echo "WOKE$((40+2))"\n'); time.sleep(12); st = vm.q.cmd('query-status'); out('while asleep:', st); vm.q.cmd('system_wakeup'); time.sleep(15)
    o = g.sh('echo "UP$((40+2))"', 30); J['sleep'] = [str(st)[:200], 'UP42' in o]; ok('traced: asleep and awake again', 'suspended' in str(st) and 'UP42' in o, [st, o[-200:]])
STAND = r'''mkdir -p /tmp/bl && mount -t tmpfs bl /sys/class/backlight && mkdir /sys/class/backlight/standin && cd /sys/class/backlight/standin && echo 100 > max_brightness && echo 50 > brightness && echo 0 > bl_power
mount -t tmpfs ps /sys/class/power_supply && mkdir /sys/class/power_supply/AC && cd /sys/class/power_supply/AC && echo Mains > type && echo 1 > online; ls /sys/class/backlight /sys/class/power_supply'''
PHASES = [
 ('letters typed', K('30 48 46'), 40),
 ('the volume and microphone keys', K('115 114 113 113 248 248') + '; sleep 3', 60),
 ('(a stand-in backlight and charger put in /sys: QEMU has neither)', STAND + '; sleep 3', 40),
 ('the brightness keys', K('224 225') + '; sleep 2; cat /sys/class/backlight/standin/brightness', 40),
 ('the charger unplugged and plugged in', 'echo 0 > /sys/class/power_supply/AC/online; sleep 5; echo 1 > /sys/class/power_supply/AC/online; sleep 5', 40),
 ('a USB keyboard plugged in and out', plug, 0),
 ('another screen mode, and the monitors\' arrangement saved', '[ "$(cat /run/rudolf/display-mode)" = gpu ] && { DISPLAY=:0 rudolf-display --mode 1024x768 60; sleep 4; DISPLAY=:0 rudolf-display --mode auto 60; }; sleep 3; touch /etc/rudolf-monitors; sleep 3; cat /run/rudolf/monitors', 60),
 ('an app\'s window opened, placed and asked to close', 'DISPLAY=:0 $T/wmtool win WM165App 15 & sleep 4; H=$(awk -F"\\t" \'/WM165App/{print $1}\' /run/rudolf/windows); echo "WIN $H"; echo "win $H 100 120 500 300" > /run/rudolf/wm-ask; sleep 2; echo "close $H" > /run/rudolf/wmcmd; sleep 3', 60),
 ('the page\'s strip for the taskbar and title bar set again (as for the development link\'s banner)', 'cat /run/rudolf/strut; S=$(cat /run/rudolf/strut); echo "$S" > /run/rudolf/strut; M=$(cat /run/rudolf/wm); echo "$M" > /run/rudolf/wm; sleep 2', 30),
 ('Windows+Esc and Windows+Tab', K('125+1 125+15'), 40),
 ('Windows+L (the lock screen)', K('125+38') + '; sleep 3', 40),
 ('the screen off after a minute without input, on with a key', '/usr/lib/rudolf/power set screen_ac=1 screen_bat=1 >/dev/null; sleep 75; cat /run/rudolf/power-now /run/rudolf/input-ms; cut -d" " -f1 /proc/uptime; for f in /run/rudolf/inhibit/*; do echo "HELD $f: $(tr "\\n" " " < $f)"; done; echo "OFF $(cat /run/rudolf/screen-off)"; ' + K('42') + '; echo "ON $(cat /run/rudolf/screen-off)"', 130),
 ('the power button (set to: ask)', K('116') + '; sleep 3', 40),
 ('Ctrl+Alt+Del and Ctrl+Shift+Esc', K('29+56+111 29+42+1') + '; sleep 3', 40),
]
PROBE = r'''
export DISPLAY=:0; rudolf-display --xallow nobody; A=$(tr '\0' '\n' < /proc/$(pgrep -x rudolf-display | head -1)/cmdline | tail -n 1)
S="$T/ld.so --library-path $T/lib"; for G in "--clear-groups" "--groups 101,44"; do
echo "PROBE $G $A"; rm -f /tmp/pr.*   # (timeout inside: strace -o with a program is not stopped by a signal)
(PATH=$T/bin:$PATH; $S $T/strace -f -y -o /tmp/pr.tr $S $T/setpriv --reuid 65534 --regid 65534 $G --inh-caps=-all --bounding-set=-all --no-new-privs timeout 10 rudolf-display $A > /tmp/pr.log 2>&1) &
sleep 7; for p in $(pgrep -x rudolf-display); do [ "$(awk '/^Uid/{print $2}' /proc/$p/status)" = 65534 ] && { grep -E '^(Uid|Groups|CapEff|CapBnd|NoNewPrivs):' /proc/$p/status | tr '\n' ' '; echo; echo "INPUTS $(ls -l /proc/$p/fd | grep -c /dev/input/)"; }; done
wait; grep -E 'EACCES|EPERM' /tmp/pr.tr | sed 's/^[0-9]* */REF /; s/event[0-9]*/eventN/' | sort | uniq -c | head -40; tail -3 /tmp/pr.log; done; rudolf-display --xdeny nobody
'''
SCREENS = []
def traced():
    vm, g, up = boot('t', LAST)
    if not up or not desktop(g): ok('traced: the desktop came up', False); stop(vm, g); return
    run(g, 'sleep 20', 40)
    if ENGINE in ('chromium', 'soft'):   # (an account made before the trace; it signs in and out in it)
        out('account:', g.js("(async()=>{ACCTS.length=0;const b=await acctNew('boss','b1','admin');ACCTS.push(b);saveUser();return b.id})()", 90))
    o = run(g, r'''cp /usr/bin/rudolf-display $T/bin/rudolf-display; mount --bind $T/wrap /usr/bin/rudolf-display && echo BOUND
O=$(pgrep -x rudolf-display); kill $O; i=0; while [ $i -lt 60 ]; do sleep 1; i=$((i+1)); P=$(pgrep -x rudolf-display | head -1); [ -n "$P" ] && [ "$P" != "$O" ] && break; done; sleep 8
P=$(pgrep -x rudolf-display | head -1); echo "NEW $P traced by $(awk '/^TracerPid/{print $2}' /proc/$P/status)"; : > $T/phases; tail -3 /run/rudolf/session.log; ls $T/tr | head''', 120)
    ok('traced: the session started rudolf-display anew, under strace', re.search(r'NEW \d+ traced by [1-9]', o), o)
    for name, what, t in PHASES:
        run(g, f'$T/wmtool now >> $T/phases; echo {json.dumps(name)} >> $T/phases', 20)
        out('phase:', name)
        if callable(what): what(vm, g)
        else: o = run(g, what, t).strip()[-900:]; out(o); SCREENS.append(o)
    vm.shot('phases')
    if ENGINE in ('chromium', 'soft'):
        run(g, '$T/wmtool now >> $T/phases; echo "an account signed in and out" >> $T/phases', 20)
        out('sign-in:', g.js("(()=>{window.__si='wait';(async()=>{try{if(LOCKED)LOCKED=0;const a=ACCTS.find(x=>x.n=='boss'),L=document.getElementById('login');await pwCheck(a,'b1');USER=a;await userLogin(a,'b1');if(L)L.style.display='none';__si='in '+USER.n}catch(e){__si='error '+e.message}})();return 'started'})()", 60)); time.sleep(25)
        si = g.js('window.__si', 30); out('signed in:', si); vm.shot('signedin'); out('out:', g.js("(()=>{userLogout();return 1})()", 60)); time.sleep(8); J['signin'] = str(si)
    if LAST == 'a': J['probe'] = run(g, PROBE, 90); out(J['probe'].strip()[-6000:])
    run(g, '$T/wmtool now >> $T/phases; echo "asleep and awake again" >> $T/phases; sync', 20); sleepwake(vm, g)
    run(g, '$T/wmtool now >> $T/phases; echo "Ctrl+Alt+Backspace held a second (the safe desktop)" >> $T/phases; ' + K('hold:1300:29+56+14') + '; sleep 12; tail -3 /run/rudolf/session.log; sync', 60)
    J['callers'] = sorted(set(run(g, 'sort -u $T/callers', 30).strip().splitlines())); out('who started rudolf-display:', *J['callers'], sep_='\n  '); stop(vm, g)
    # (mounted for writing, so its journal is played back: read without it, some of the trace's files were not whole)
    M = f'{W}/mnt'; os.makedirs(M); subprocess.run(['mount', '-o', f'loop,offset={START * 512}', IMG, M], check=True)
    try: shutil.copytree(f'{M}/wm165/tr', f'{W}/tr'); shutil.copy(f'{M}/wm165/phases', f'{W}/phases.raw')
    finally: subprocess.run(['umount', M])
    done = ' '.join(f'{a}' for a in SCREENS); ok('traced: the screen went off by itself and came on with a key', 'OFF 1' in done and 'ON 0' in done, done)
    raw = open(f'{W}/phases.raw').read().splitlines(); open(f'{W}/phases', 'w').write('\n'.join(f'{raw[i]} {raw[i + 1]}' for i in range(0, len(raw) - 1, 2)) + '\n')
    subprocess.run(['tar', 'czf', f'wm165-{ENGINE}-trace.tgz', '-C', W, 'tr', 'phases'], check=True)
    calls, per, execs, _ = read_trace(f'{W}/tr', f'{W}/phases')
    J['calls'] = dict(calls); J['did'] = {p: [[*k, n] for k, n in c.items()] for p, c in per.items()}; J['started'] = {p: dict(c) for p, c in execs.items()}
    md = as_md(ENGINE, calls, per, execs); open(f'wm165-{ENGINE}.md', 'a').write(md); print(md, flush=True)
    st = ' '.join(c for e in execs.values() for c in e)
    for want in ('hotkey volume up', 'hotkey brightness up', 'power apply', 'power button', 'desktop-priority on', 'desktop-safe keys'): ok(f'traced: started {want}', want in st, st)

# ---------------------------------------------------------------- 4. the change in the real system
LOGGED = r"""for s in hotkey power desktop-priority desktop-safe; do cp /usr/lib/rudolf/$s /tmp/$s.was; printf '#!/bin/sh\necho "$(id -u) %s $*" >> /run/did\nexec sh /tmp/%s.was "$@"\n' $s $s > /tmp/$s.log; chmod 755 /tmp/$s.log; mount --bind /tmp/$s.log /usr/lib/rudolf/$s; done; : > /run/did; echo LOGGED"""
WHO = r"""P=$(pgrep -x rudolf-display | head -1); echo "WHO $(awk '/^(Uid|Gid):/{print $2,$3,$4,$5}' /proc/$P/status | tr '\n' ' ')| $(awk '/^Groups:/{$1="";print}' /proc/$P/status) | $(grep -c '^Cap.*:.0*$' /proc/$P/status) | $(awk '/^NoNewPrivs/{print $2}' /proc/$P/status) | $(tr '\0' ' ' < /proc/$P/cmdline)| $(pgrep -x rudolf-display | wc -l)" """
def isuser(o): return bool(re.search(r'WHO 960 960 960 960 960 960 960 960 \|\s*\| 5 \| 1 \| rudolf-display --user (--input|/run/xvfb/Xvfb_screen0) \| 1', o))
SHOTPIX = r"""rudolf-display --shot 2>/dev/null | head -c 3000000 | cksum"""
def lit(vm, tag):
    """the screen itself (QEMU's, not what X or rudolf-display say of it): the share of its points that are not nearly black. Until 1.6.5 the
    software display was black from end to end on Chromium and Lite (softpic165_t.sh), and no check looked"""
    from PIL import Image
    im = Image.open(vm.shot(tag)).convert('L'); h = im.histogram(); return round(sum(h[24:]) / (im.size[0] * im.size[1]), 3)
def check():
    vm, g, up = boot('c', LAST)
    if not up or not desktop(g): ok('checked: the desktop came up', False); stop(vm, g); return
    run(g, 'sleep 20', 40); D = lambda: run(g, 'cat /run/did; : > /run/did', 20)
    b = lit(vm, 'desktop'); ok('checked: the desktop is on the screen', b > .05, b)
    o = run(g, WHO + '; cat /run/rudolf/display-as', 20); ok('checked: rudolf-display is rdisplay: its own group alone, no capability, no new privileges, one of it', isuser(o) and 'rdisplay' in o, o)
    o = run(g, "P=$(pgrep -x rudolf-display | head -1); grep -E '^Seccomp' /proc/$P/status; cat /run/rudolf/display-as /run/rudolf/display/fence; uname -r", 20); ok('checked: it is behind its fence, both walls', re.search(r'^Seccomp:\s+2$', o, re.M) and re.search(r'^Seccomp_filters:\s+2$', o, re.M) and 'rdisplay fence: files calls' in o, o)
    o = run(g, "stat -c '%u:%g %a %n' /dev/input/event* /dev/fb0 /run/xvfb /run/rudolf/display /run/rudolf/display-ask /run/rudolf/inhibit /run/rudolf/xauth; ls -l /proc/$(pgrep -x rudolf-display | head -1)/fd | grep -c /dev/input/; ls /dev/input | grep -c event; cat /run/rudolf/display/inputs /run/rudolf/display/log", 20); out(o)
    ev = re.findall(r'^(\S+ \d+) /dev/input/event', o, re.M); ok('checked: udev gave it every input device; no account can open one', ev and all(x == '0:960 640' for x in ev), o)
    ok('checked: the framebuffer and the software display are its only where they are used', ('0:960 660 /dev/fb0' in o and '0:960 710 /run/xvfb' in o) if ENGINE == 'soft' else ('0:0 600 /dev/fb0' in o and '0:0 700 /run/xvfb' in o), o)
    SP = '$T/ld.so --library-path $T/lib $T/setpriv'
    o = run(g, SP + " --reuid 1001 --regid 1001 --groups 29,44,101,1000 --no-new-privs sh -c 'for f in /dev/input/event* /dev/fb0; do head -c 1 $f 2>&1; echo; done; cat /run/xvfb/* 2>&1' | grep -vc denied; echo; " + SP + " --reuid 1001 --regid 1001 --groups 29,44,101,1000 --no-new-privs sh -c 'head -c 1 /dev/input/event0' 2>&1", 30); ok("checked: an account's program, in the groups it has, reads no keyboard and no framebuffer", 'ermission denied' in o, o)
    o = run(g, SP + r""" --reuid 960 --regid 960 --clear-groups --no-new-privs --inh-caps=-all --bounding-set=-all sh -c 'for p in /persist/etc/power.conf /persist/accounts /run/rudolf/xauth /etc/shadow /proc/1/environ /run/rudolf/rudolfd.log; do { [ -d $p ] && ls $p || head -c 1 $p; } >/dev/null 2>&1 && echo "CAN $p"; done
for h in /home/*; do ls $h >/dev/null 2>&1 && [ $h != /home/rudolf ] && echo "CAN $h"; done; ls /home/rudolf >/dev/null 2>&1 && echo "HOME $(stat -c "%a %U" /home/rudolf)"; for p in /run/rudolf/x /run/rudolf/wm-ask /run/rudolf/events /etc/x /persist/x; do (echo x >> $p) 2>/dev/null && echo "CAN write $p"; done
P=$(pgrep -x rudolfd | head -1); kill $P 2>/dev/null && echo "CAN kill rudolfd"; for P in $(pgrep -x rudolfd); do [ "$(head -n 1 /proc/$P/maps 2>/dev/null)" ] && echo "CAN see into rudolfd"; done   # (one just ending has none)
curl -s -o /dev/null -w "PAGE %{http_code}\n" http://127.0.0.1:8080/ || wget -S -O /dev/null http://127.0.0.1:8080/ 2>&1 | sed -n "s/.*HTTP.1.. /PAGE /p"; echo TRIED'""", 60); out(o)
    ok("checked: what rdisplay reaches: not the accounts' folders, the X cookie, root's files, rudolfd or its page and token", 'TRIED' in o and 'CAN' not in o and 'PAGE 200' not in o, o)
    # (the fence lets it write below /sys/class and /sys/devices: what its user may write there)
    o = run(g, SP + r""" --reuid 960 --regid 960 --clear-groups --no-new-privs sh -c 'find /sys/devices /sys/class -type f -writable 2>/dev/null | grep -v "/bl_power$" | head -20; echo TRIED'""", 90); ok('checked: below /sys its user may write a backlight\'s bl_power and nothing else', 'TRIED' in o and '/sys/' not in o, o)
    # the keys, in the real system: asked of rudolfd, done as root
    run(g, LOGGED, 30); run(g, K('30 115 114 113 113 248 248'), 40); time.sleep(2); o = D(); ok('checked: the volume and microphone keys, through rudolfd', all(re.search(rf'^0 hotkey {w}$', o, re.M) for w in ('volume up', 'volume down', 'volume mute', 'mic mute')), o)
    run(g, STAND + '; sleep 3', 40); run(g, 'rudolf-display --devices; ' + K('225 224 224'), 40); time.sleep(2); o = D() + run(g, 'cat /sys/class/backlight/standin/brightness', 10); ok('checked: the brightness keys', re.search(r'^0 hotkey brightness up$', o, re.M) and re.search(r'^0 hotkey brightness down$', o, re.M) and re.search(r'^45$', o, re.M), o)
    run(g, 'echo 0 > /sys/class/power_supply/AC/online; sleep 5; echo 1 > /sys/class/power_supply/AC/online; sleep 5', 40); o = D(); ok('checked: the charger unplugged and plugged in', len(re.findall(r'^0 power apply$', o, re.M)) >= 2, o)
    vm.q.cmd('device_add', driver='usb-kbd', id='wmk'); time.sleep(2); run(g, 'for d in /sys/bus/usb/devices/*; do [ "$(cat $d/authorized 2>/dev/null)" = 0 ] && echo 1 > $d/authorized && echo "LET IN $d"; done', 20); time.sleep(5)   # (a new keyboard waits to be let in on the sign-in screen: usbhold)
    o = run(g, "cat /run/rudolf/display/inputs; ls -l /proc/$(pgrep -x rudolf-display | head -1)/fd | grep -c /dev/input/; stat -c '%u:%g %a' /dev/input/event*; ls /run/rudolf/display", 20); vm.q.cmd('device_del', id='wmk'); time.sleep(4)
    ok('checked: a USB keyboard plugged in is read, given by udev', re.search(r'^keyboard\|QEMU QEMU USB Keyboard', o, re.M) and 'denied' not in o, o)
    o2 = run(g, 'cat /run/rudolf/display/inputs', 10); ok('checked: ...and unplugged: gone', 'USB Keyboard' not in o2, o2)
    o = run(g, "/usr/lib/rudolf/power set screen_ac=1 screen_bat=1 >/dev/null; sleep 75; echo \"OFF $(cat /run/rudolf/display/screen-off) $(cat /sys/class/backlight/standin/bl_power)\"; " + K('42') + '; echo "ON $(cat /run/rudolf/display/screen-off) $(cat /sys/class/backlight/standin/bl_power)"; /usr/lib/rudolf/power set screen_ac=10 screen_bat=5 >/dev/null', 130); ok('checked: the screen and the backlight off after a minute without input, on with a key', 'OFF 1 4' in o and 'ON 0 0' in o, o)
    D(); run(g, K('116') + '; sleep 3', 30); o = D(); ok('checked: the power button', re.search(r'^0 power button$', o, re.M), o); vm.shot('powerbutton'); run(g, K('1'), 20)
    run(g, K('29+56+111') + '; sleep 4', 30); o = D(); ok('checked: Ctrl+Alt+Del', re.search(r'^0 desktop-priority on$', o, re.M), o); vm.shot('taskmanager'); run(g, K('1'), 20)
    if ENGINE in ('chromium', 'soft'):
        out('account:', g.js("(async()=>{ACCTS.length=0;const b=await acctNew('boss','b1','admin');ACCTS.push(b);saveUser();return b.id})()", 90))
        g.js("(()=>{window.__si='wait';(async()=>{try{if(LOCKED)LOCKED=0;const a=ACCTS.find(x=>x.n=='boss'),L=document.getElementById('login');await pwCheck(a,'b1');USER=a;await userLogin(a,'b1');if(L)L.style.display='none';__si='in '+USER.n}catch(e){__si='error '+e.message}})();return 'started'})()", 60); time.sleep(25)
        si = g.js('window.__si', 30); vm.shot('signedin'); o = run(g, WHO, 20)
        # (signed in, and nothing of the page's in front, where it keeps the desktop before every app's window: its xfBlocked)
        out('in front of the page:', g.js("(()=>{const L=[...document.querySelectorAll('#lockov,#saver,.rmodal,#oobe')];L.forEach(e=>e.remove());if(typeof LOCKED!='undefined')LOCKED=false;return L.length+' removed, blocked '+(typeof xfBlocked=='function'?xfBlocked():'?')})()", 30))
        w = run(g, 'DISPLAY=:0 $T/wmtool win WM165App 40 & sleep 5; H=$(awk -F"\\t" \'/WM165App/{print $1}\' /run/rudolf/display/windows); echo "WIN $H $(cut -d" " -f1,2 /run/rudolf/display/wm) $(cat /run/rudolf/strut)"; ' + K('125+1') + '; echo "ESC $(cat /run/rudolf/display/wm)"; ' + K('125+15') + '; sleep 1; echo "TAB $(cut -d" " -f1,2 /run/rudolf/display/wm)"', 90); vm.shot('window')
        h = (re.search(r'^WIN ([0-9a-f]+)', w, re.M) or [0, '?'])[1]; ok("checked: an app's window shown on the signed-in desktop, Windows+Esc, Windows+Tab", all(x in w for x in (f'WIN {h} win {h}', 'ESC desktop', f'TAB win {h}')), w); time.sleep(12)
        g.js("(()=>{userLogout();return 1})()", 60); time.sleep(8); ok('checked: an account signs in and out, the display runs on as rdisplay', 'in boss' in str(si) and isuser(o) and isuser(run(g, WHO, 20)), [si, o])
    # started again, by System health's own way and by a new resolution
    o = run(g, "O=$(pgrep -x rudolf-display); pkill -x rudolf-display; i=0; while [ $i -lt 40 ]; do sleep 1; i=$((i+1)); P=$(pgrep -x rudolf-display | head -1); [ -n \"$P\" ] && [ \"$P\" != \"$O\" ] && [ -e /run/rudolf/display/ready ] && break; done; sleep 3; echo \"AFTER $i s\"; " + WHO, 70); ok('checked: ended (Restart in System health): started again as rdisplay', isuser(o), o)
    if ENGINE == 'chromium':
        o = run(g, "/usr/lib/rudolf/screenctl set 1280x720 60; sleep 12; /usr/lib/rudolf/screenctl keep; sleep 30; cat /run/rudolf/screen-actual; /usr/lib/rudolf/screenctl status | head -c 1500; echo; " + WHO, 100); out(o); ok('checked: another resolution: the display starts again, as rdisplay; the monitors are known to Settings', isuser(o) and '1280 720' in o and '"monitors":{"key"' in o, o); vm.shot('resolution')
    o = run(g, 'echo "UP$((40+2))"', 30); sleepwake(vm, g); o = run(g, 'sleep 5; ' + WHO, 30); D(); run(g, K('115'), 30); time.sleep(2); o2 = D(); ok('checked: after sleep: still rdisplay, a key is heard', isuser(o) and 'hotkey volume up' in o2, o + o2)
    if ENGINE in ('chromium', 'lite'):
        o = run(g, "pkill -9 -x Xorg; i=0; while [ $i -lt 90 ]; do sleep 1; i=$((i+1)); [ \"$(cat /run/rudolf/display-mode)\" = soft ] && [ -e /run/rudolf/display/ready ] && break; done; sleep 40; echo \"MODE $(cat /run/rudolf/display-mode) after $i s\"; stat -c '%u:%g %a %n' /dev/fb0 /run/xvfb; " + WHO, 160); out(o); vm.shot('xorgended')
        ok('checked: Xorg ended: the software display takes over, as rdisplay too', 'MODE soft' in o and isuser(o) and '--user /run/xvfb/' in o and '0:960 660 /dev/fb0' in o, o)
        b = lit(vm, 'xorgended-screen'); ok('checked: ...with the desktop on the screen', b > .05, b)
        D(); run(g, K('115'), 30); time.sleep(2); o = D(); ok('checked: ...and the keys work', 'hotkey volume up' in o, o)
    D(); run(g, K('hold:1300:29+56+14') + '; sleep 15', 60); o = D(); ok('checked: Ctrl+Alt+Backspace held a second: the safe desktop', re.search(r'^0 desktop-safe keys$', o, re.M), o)
    o = run(g, 'sleep 20; ' + WHO + '; grep -iE "display|hotkey" /persist/var/log/health.log | tail -12; tail -5 /run/rudolf/session.log; cat /run/rudolf/display/log; sync', 60); out(o); J['health'] = o[-3000:]
    ok('checked: the health log has nothing to say of it running as its own user', isuser(o) and 'could not run as its own user' not in o and 'refused' not in o and 'they are given to it again' not in o, o)
    o = run(g, "cat /run/confine.log /run/rudolf/confine.log /persist/var/log/confine.log 2>/dev/null | grep -a rudolf-display | cut -c1-300 | tail -20; dmesg 2>/dev/null | grep -aE 'type=1326.*rudolf-display|type=1423' | tail -20; cat /run/rudolf/display/fence; echo LOOKED", 40)
    ok('checked: the fence refused nothing in all of this', 'LOOKED' in o and 'files calls' in o and 'type=1' not in o and 'system call' not in o, o)
    run(g, 'rm -f /persist/etc/rudolf-screen /persist/etc/rudolf-desktop-engine.failed; ' + (f'echo {ENGFILE} > /persist/etc/rudolf-desktop-engine; ' if ENGFILE else '') + 'sync', 20)   # (what the checks changed for good: the resolution, the safe desktop)
    stop(vm, g)

# 5. cards (RUNS=cards): the graphics card's own node is everybody's only while Xorg drives the card (rudolf-display --cards). An account's program
#    tries to drive it on the software display, while Xorg runs, over sleep, over another resolution, and as Xorg ends; the desktop stays on the screen
NODES = "stat -c 'NODE %u:%g %a %n' /dev/dri/*; ls /run/rudolf/cards-open 2>/dev/null; udevadm trigger --action=change --subsystem-match=drm && udevadm settle; stat -c 'AFTER %u:%g %a %n' /dev/dri/card*"
ACCT = '$T/ld.so --library-path $T/lib $T/setpriv --reuid 1001 --regid 1001 --groups 29,44,101,1000 --no-new-privs $T/cardhunt '
def hunting(g, sec): run(g, f': > /run/hunt; {ACCT}hunt {sec} > /run/hunt 2>&1 & sleep 2', 20)
def hunted(g): return run(g, "cat /run/hunt; pidof cardhunt >/dev/null && echo HUNTING || echo GONE", 20)
def cards():
    vm, g, up = boot('cs', LAST, soft=True)
    if not up or not desktop(g): ok('cards, software display: the desktop came up', False)
    else:
        run(g, 'sleep 40', 60); o = run(g, NODES + '; cat /run/rudolf/display-mode /run/rudolf/desktop-engine', 40); out(o)
        ok("cards, software display: root's alone, also after a monitor's coming (udev's rule run again)", re.search(r'^NODE 0:0 600 /dev/dri/card0', o, re.M) and re.search(r'^AFTER 0:0 600 /dev/dri/card0', o, re.M) and 'cards-open' not in o and 'soft' in o, o)
        ok('cards, software display: a render node, where there is one, is everybody\'s', all(x == '0:44 666' for x in re.findall(r'^NODE (\S+ \d+) /dev/dri/render', o, re.M)), o)
        o = run(g, ACCT + 'try', 20); ok("cards, software display: an account's program cannot drive the screen", 'cannot be opened: Permission denied' in o, o)
        b = lit(vm, 'cards-soft'); ok('cards, software display: the desktop is on the screen', b > .05, b)
    stop(vm, g); vm, g, up = boot('cg', LAST)
    if not up or not desktop(g): ok('cards, Xorg: the desktop came up', False); stop(vm, g); return
    run(g, 'sleep 30', 50); GPU = '; echo "MODE $(cat /run/rudolf/display-mode) $(cat /run/rudolf/desktop-engine)"'
    o = run(g, NODES + GPU, 40); out(o); ok('cards, Xorg: open to everybody as before, also after a monitor\'s coming', re.search(r'^NODE 0:44 666 /dev/dri/card0', o, re.M) and re.search(r'^AFTER 0:44 666 /dev/dri/card0', o, re.M) and 'MODE gpu' in o, o)
    o = run(g, ACCT + 'try', 20); ok('cards, Xorg: what an account opens cannot drive the screen', 'opened, not driven' in o, o)
    if 'kvm' in os.environ.get('QEMU_ACCEL', ''):   # (without KVM the machine does not come back from sleep)
        hunting(g, 100); sleepwake(vm, g); o = hunted(g); out(o); ok('cards, Xorg: nor over sleep and waking', 'TAKEN' not in o, o); run(g, 'sleep 70', 90)
    # (kept after 12 s: the desktop that comes up with a new resolution asks for 15 s whether to keep it, then puts the old one back)
    hunting(g, 600); o = run(g, "/usr/lib/rudolf/screenctl status | head -c 900; echo; /usr/lib/rudolf/screenctl set 1920x1080 60; sleep 12; /usr/lib/rudolf/screenctl keep; i=0; while [ $i -lt 150 ] && ! { grep -q '^1920 1080 ' /run/rudolf/screen-actual && [ -e /run/rudolf/cards-open ]; }; do sleep 1; i=$((i+1)); done; cat /run/rudolf/screen-actual; stat -c 'NODE %u:%g %a %n' /dev/dri/card0" + GPU, 240) + hunted(g); out(o)
    ok('cards, another resolution: a program that hunts for the card does not get it, and Xorg does', '1920 1080 ' in o and 'MODE gpu' in o and 'NODE 0:44 666' in o and 'TAKEN' not in o and 'HUNTING' in o, o)
    o = run(g, "pkill -9 -x Xorg; i=0; while [ $i -lt 120 ]; do sleep 1; i=$((i+1)); [ \"$(cat /run/rudolf/display-mode)\" = soft ] && [ -e /run/rudolf/display/ready ] && break; done; sleep 45; stat -c 'NODE %u:%g %a %n' /dev/dri/card0; ls /run/rudolf/cards-open; grep -a 'graphics card' /persist/var/log/health.log | tail -n 3; grep -aE 'taken over|taken the|still driven' /run/rudolf/session.log | tail -n 3" + GPU, 220) + hunted(g); out(o)
    ok('cards, Xorg ended while a program hunts: it got the card for a moment, was ended, and that is said', 'MODE soft' in o and 'NODE 0:0 600' in o and 'CARD TAKEN' in o and 'GONE' in o and "it was ended, and the card is the system's again" in o, o)
    o = run(g, ACCT + 'try; $T/cardhunt try', 20); ok("cards, ...nobody else drives it now: refused to an account, free for root's look", 'cannot be opened: Permission denied' in o and 'CARD TAKEN /dev/dri/card0 by uid 0' in o, o)
    b = lit(vm, 'cards-ended'); ok('cards, ...and the desktop is on the screen', b > .05, b)
    run(g, 'rm -f /persist/etc/rudolf-screen; sync', 20); stop(vm, g)

open(f'wm165-{ENGINE}.md', 'w').close(); make_drive()
try:
    vm, g, up = boot('setup')
    if not up or not desktop(g): ok('the first start', False); raise SystemExit(3)
    for _ in range(20):
        if g.js(INIT_JS, 60) == 1: break
        time.sleep(8)
    run(g, 'sleep 20; ' + (f'echo {ENGFILE} > /persist/etc/rudolf-desktop-engine; ' if ENGFILE else '') + 'sync', 60); stop(vm, g)
    if 'cards' in RUNS: cards()
    if 'check' in RUNS: check()
    if 'measure' in RUNS: measure()
    if 'trace' in RUNS: traced()
finally:
    json.dump(J, open(f'wm165-{ENGINE}.json', 'w'), indent=1); out('done;', 'failed: ' + '; '.join(FAILS) if FAILS else 'all passed')
sys.exit(1 if FAILS else 0)
