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
# Writes wm165-ENGINE.txt (the log), .json and .md. RUNS=measure,trace chooses (both).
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
RUNS = (os.environ.get('RUNS') or 'measure,trace').split(','); MEM = int(os.environ.get('MEM', '4096')); DMB = int(os.environ.get('DMB', '6000'))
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
--input|/run/xvfb/*) PATH=$T/bin:$PATH; exec $T/ld.so --library-path $T/lib $T/strace -D -ff -ttt -y -s 200 -e 'trace=!poll,recvmsg,writev,clock_gettime' -o $T/tr/t rudolf-display "$@" ;;
*) exec $T/bin/rudolf-display "$@" ;;
esac
'''
def tools(d):
    os.makedirs(f'{d}/lib'); os.makedirs(f'{d}/bin'); os.makedirs(f'{d}/tr')
    subprocess.run(['gcc', '-O2', '-o', f'{d}/wmtool', os.path.join(HERE, 'wm165', 'wmtool.c'), '-lX11'], check=True)
    # (strace and setpriv of this machine with their own libraries: the release has neither for sure)
    for b in ('strace', 'setpriv'):
        p = shutil.which(b); shutil.copy(p, f'{d}/{b}')
        for l in subprocess.run(['ldd', p], capture_output=True, text=True, env={'PATH': os.environ['PATH']}).stdout.splitlines():
            m = re.search(r'=> (/(?:usr/)?lib\S+)', l) or re.search(r'^\s*(/lib\S*ld-linux\S+)', l)
            if m: shutil.copy(os.path.realpath(m.group(1)), f'{d}/ld.so' if 'ld-linux' in m.group(1) else f'{d}/lib/{os.path.basename(m.group(1))}')
    open(f'{d}/wrap', 'w').write(WRAP); os.chmod(f'{d}/wrap', 0o755); open(f'{d}/callers', 'w').close(); os.chmod(f'{d}/callers', 0o666); os.chmod(f'{d}/ld.so', 0o755)
def make_drive():
    T = f'{W}/tree'; os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc'); d = f'{T}/os/system/a'; os.makedirs(d); tools(f'{T}/wm165')
    for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs'): shutil.copy(f'{REL}/{n}', f'{d}/{n}')
    open(f'{d}/RELEASE', 'w').write(f"serial {mv('serial')}\nversion {mv('version')}\nreleased {mv('released')}\nchromium {mv('chromium')}\nkernel {mv('kernel')}\nnotes wm165\n")
    open(f'{d}/complete', 'w').write('1\n'); open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
    subprocess.run(['chown', '-R', '1000:1000', f'{T}/home/rudolf'], check=True)
    with open(IMG, 'wb') as f: f.truncate((START + DMB * 2048 + 2048) * 512)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, '-E', f'offset={START * 512}', IMG, f'{DMB}M'], check=True); shutil.rmtree(T)
    with open(IMG, 'r+b') as f: f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', START, DMB * 2048)); f.seek(510); f.write(b'\x55\xaa')

INIT_JS = "(()=>{const o=document.getElementById('oobe');if(o)o.remove();try{svj('bd95setup',1)}catch(e){};return 1})()"
def boot(tag):
    app = 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1' + (' rudolf.softdisplay=1' if ENGINE == 'soft' else '')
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
stat -c 'STAT %a %u:%g %n' /run/rudolf /run/rudolf/* /dev/input /dev/input/event* /dev/fb0 /dev/tty1 /dev/uinput /run/xvfb /run/xvfb/* /tmp/.X11-unix/X0 /persist /home/* 2>/dev/null
grep -E ' /(proc|sys|run|dev) ' /proc/mounts | sed 's/^/MNT /'
id rudolf; cat /etc/group | grep -E '^(input|video|tty):'
command -v setpriv >/dev/null && echo "SETPRIV $(command -v setpriv)" || echo 'SETPRIV none'
command -v xrandr || echo 'no xrandr'
'''
IDLE = r'''
P=$(pgrep -x rudolf-display | head -1); tk() { awk '{print $14+$15}' /proc/$P/stat; }; sw() { awk '/ctxt_switches/{s+=$2} END{print s}' /proc/$P/status; }
A=$(tk); S=$(sw); sleep 60; B=$(tk); echo "IDLE ticks $((B-A)) in 60 s, wake-ups $(( $(sw) - S )), RSS $(awk '/^VmRSS/{print $2}' /proc/$P/status) kB, PSS $(awk '/^Pss:/{print $2}' /proc/$P/smaps_rollup) kB"
A=$(tk); DISPLAY=:0 $T/wmtool paint 10; B=$(tk); echo "PAINTCPU ticks $((B-A)) (100 a second)"; sleep 3
'''
def measure():
    vm, g, up = boot('m')
    if not up or not desktop(g): ok('measured: the desktop came up', False); stop(vm, g); return
    run(g, 'sleep 60', 90); J['state'] = run(g, STATE, 30); out(J['state'].strip()); J['idle'] = []; J['lat'] = []
    for i in range(3):
        o = run(g, IDLE, 150); J['idle'] += re.findall(r'^((?:IDLE|PAINT).*)$', o, re.M)
        o = run(g, 'DISPLAY=:0 $T/wmtool lat 300; echo desktop > /run/rudolf/wm; sleep 2', 200); J['lat'] += re.findall(r'^(LAT.*)$', o, re.M)
    for x in J['idle'] + J['lat']: out(x)
    ks = [int(x) for x in re.findall(r'LAT key n=(\d+)', '\n'.join(J['lat']))]
    ok('measured: keys, movements and clicks arrive', ks and min(ks) >= 290 and all(re.search(rf'LAT {k} n=(29\d|300)', '\n'.join(J['lat'])) for k in ('move', 'click')), J['lat'])
    vm.shot('measured'); stop(vm, g)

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
 ('an app\'s window opened, placed and asked to close', 'DISPLAY=:0 $T/wmtool win WM165App 15 & sleep 4; H=$(awk -F"\\t" \'/WM165App/{print $1}\' /run/rudolf/windows); echo "WIN $H"; echo "win $H 100 120 500 300" > /run/rudolf/wm; sleep 2; echo "close $H" > /run/rudolf/wmcmd; sleep 3', 60),
 ('the page\'s strip for the taskbar and title bar set again (as for the development link\'s banner)', 'cat /run/rudolf/strut; S=$(cat /run/rudolf/strut); echo "$S" > /run/rudolf/strut; M=$(cat /run/rudolf/wm); echo "$M" > /run/rudolf/wm; sleep 2', 30),
 ('Windows+Esc and Windows+Tab', K('125+1 125+15'), 40),
 ('Windows+L (the lock screen)', K('125+38') + '; sleep 3', 40),
 ('the screen off after a minute without input, on with a key', '/usr/lib/rudolf/power set screen_ac=1 screen_bat=1 >/dev/null; sleep 75; cat /run/rudolf/power-now /run/rudolf/input-ms; cut -d" " -f1 /proc/uptime; for f in /run/rudolf/inhibit/*; do echo "HELD $f: $(tr "\\n" " " < $f)"; done; echo "OFF $(cat /run/rudolf/screen-off)"; ' + K('42') + '; echo "ON $(cat /run/rudolf/screen-off)"', 130),
 ('the lid shut (set to: the screen off) and opened', '/usr/lib/rudolf/power set lid_ac=screen lid_bat=screen >/dev/null; ' + K('lid:1 wait:2000 lid:0') + '; sleep 2; cat /run/rudolf/screen-off', 60),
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
echo "XWD as nobody: $($S $T/setpriv --reuid 65534 --regid 65534 --clear-groups head -c 4096 /run/xvfb/Xvfb_screen0 2>/dev/null | wc -c) bytes of the software display's picture ($(ls -ld /run/xvfb /run/xvfb/* 2>/dev/null | tr '\n' ' '))"
echo "FB0 as the desktop's user (its groups: $(id -G rudolf)): $($S $T/setpriv --reuid 1000 --regid 1000 --groups 29,44 head -c 4096 /dev/fb0 2>/dev/null | wc -c) bytes; the accounts' groups: $(grep -c 'acct' /etc/group) with $(grep -E '^(input|video):' /etc/group | tr '\n' ' ')"
'''
SCREENS = []
def traced():
    vm, g, up = boot('t')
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
    J['probe'] = run(g, PROBE, 90); out(J['probe'].strip()[-6000:])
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
    md = as_md(ENGINE, calls, per, execs); open(f'wm165-{ENGINE}.md', 'w').write(md); print(md, flush=True)
    st = ' '.join(c for e in execs.values() for c in e)
    for want in ('hotkey volume up', 'hotkey brightness up', 'power apply', 'power lid closed', 'power button', 'desktop-priority on', 'desktop-safe keys'): ok(f'traced: started {want}', want in st, st)

make_drive()
try:
    vm, g, up = boot('setup')
    if not up or not desktop(g): ok('the first start', False); raise SystemExit(3)
    for _ in range(20):
        if g.js(INIT_JS, 60) == 1: break
        time.sleep(8)
    run(g, 'sleep 20; ' + (f'echo {ENGFILE} > /persist/etc/rudolf-desktop-engine; ' if ENGFILE else '') + 'sync', 60); stop(vm, g)
    if 'measure' in RUNS: measure()
    if 'trace' in RUNS: traced()
finally:
    json.dump(J, open(f'wm165-{ENGINE}.json', 'w'), indent=1); out('done;', 'failed: ' + '; '.join(FAILS) if FAILS else 'all passed')
sys.exit(1 if FAILS else 0)
