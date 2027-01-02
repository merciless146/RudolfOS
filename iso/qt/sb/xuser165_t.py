# Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 8, item 3): the X server not as root, in the real system: a release with this tree's files (wm165/base.sh)
# in QEMU. Who Xorg and Xvfb are; that programs' shared memory pictures are allowed; the resolutions, the text console and back, a second card, sleep
# and waking; what the X server's user reaches; its log where Settings and the self-test read it; Xorg ended, and the software display from the start;
# the start-up option that leaves it root; and the picture on the screen each time. Nothing is published.
#   python3 xuser165_t.py RELEASE-DIR BASE.sfs ENGINE     (root; ENGINE: chromium lite native; SB_PARTS, QEMU, QEMU_ACCEL as cfg164_t.py)
# The host's half, with each right taken away in turn and a taken-over X server: iso/qt/host/xuser165_t.sh. GPL-2.0-or-later.
import json, os, re, shutil, struct, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.dirname(HERE))
import sbvm
from guest import Guest
from ser import Ser
from PIL import Image
REL, BASE, ENGINE = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2]), sys.argv[3]; assert ENGINE in ('chromium', 'lite', 'native')
PARTS = os.environ.get('SB_PARTS', '/nonexistent'); T0 = time.time(); LOG = open(f'xuser165-{ENGINE}.txt', 'w'); FAILS = []
def out(*a, quiet=False):
    s = f'[{int(time.time() - T0):5d}s] ' + ' '.join(map(str, a)); LOG.write(s + '\n'); LOG.flush()
    if not quiet: print(s[:3000], flush=True)
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
W = os.path.abspath(f'wxuser165-{ENGINE}'); shutil.rmtree(W, ignore_errors=True); os.makedirs(W); IMG = f'{W}/drive.img'; START, DMB = 2048, 5000
def ok(n, c, d=''):
    out(('PASS ' if c else 'FAIL ') + n + ('' if c else ' - ' + str(d)[-900:]))
    if not c: FAILS.append(n)
def drive():
    T = f'{W}/tree'; d = f'{T}/os/system/a'; X = f'{T}/xl'
    for p in (d, f'{T}/home/rudolf', f'{T}/etc', f'{X}/lib', f'{X}/tr'): os.makedirs(p)
    subprocess.run(['gcc', '-O2', '-Wall', '-o', f'{X}/xlprobe', f'{HERE}/xuser165/xlprobe.c', '-lX11', '-lXext', '-lX11-xcb', '-lxcb-shm', '-lxcb'], check=True)
    p = shutil.which('setpriv'); shutil.copy(p, f'{X}/setpriv')
    for l in subprocess.run(['ldd', p], capture_output=True, text=True).stdout.splitlines():
        m = re.search(r'=> (/\S+)', l) or re.search(r'^\s*(/lib\S*ld-linux\S+)', l)
        if m: shutil.copy(os.path.realpath(m.group(1)), f'{X}/ld.so' if 'ld-linux' in m.group(1) else f'{X}/lib/{os.path.basename(m.group(1))}')
    os.chmod(f'{X}/ld.so', 0o755)
    if ENGINE != 'chromium': open(f'{T}/etc/rudolf-desktop-engine', 'w').write({'lite': 'webkit', 'native': 'native'}[ENGINE] + '\n')
    for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs'): shutil.copy(BASE if n == 'base.sfs' else f'{REL}/{n}', f'{d}/{n}')
    open(f'{d}/RELEASE', 'w').write(''.join(f'{k} {mv(k)}\n' for k in ('serial', 'version', 'released', 'chromium', 'kernel')) + 'notes xl\n'); open(f'{d}/complete', 'w').write('1\n')
    open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n'); subprocess.run(['chown', '-R', '1000:1000', f'{T}/home/rudolf'], check=True)
    with open(IMG, 'wb') as f: f.truncate((START + DMB * 2048 + 2048) * 512)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, '-E', f'offset={START * 512}', IMG, f'{DMB}M'], check=True); shutil.rmtree(T)
    with open(IMG, 'r+b') as f: f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', START, DMB * 2048)); f.seek(510); f.write(b'\x55\xaa')
def boot(tag, two=False, opt=''):
    x = ['-drive', f'file={IMG},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=xl', '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1' + opt]
    vm = sbvm.VM(f'xu{ENGINE}{tag}', PARTS, [], secure=False, mem=4096, extra=x + (['-device', 'virtio-gpu-pci'] if two else []))
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3); time.sleep(20); g.s.read(0.5); end = time.time() + 600
    while time.time() < end:
        try:
            g.s.s.send(b'\x03\n')   # (a first line cut short by the start leaves the shell waiting for a quote's end)
            if 'UP42' in g.sh('echo "UP$((40+2))"', 8): return vm, g
        except OSError: pass
        time.sleep(2)
    vm.stop(); raise RuntimeError('no serial shell')
def run(g, c, t=90):
    f = f'{W}/c.sh'; open(f, 'w').write('X=/persist/xl; export DISPLAY=:0\n' + c + '\n'); g.put(f, '/tmp/xl.sh', '644'); o = g.sh('sh /tmp/xl.sh 2>&1', t); out('$', c[:400], '\n' + o.rstrip()[-12000:], quiet=True); return o
READY = 'i=0; while [ $i -lt 700 ] && [ ! -e /run/rudolf/bootok ]; do sleep 1; i=$((i+1)); done; [ -e /run/rudolf/bootok ] && echo BOOTOK; echo "MODE $(cat /run/rudolf/display-mode) $(cat /run/rudolf/desktop-engine)"; echo "XAS $(cat /run/rudolf/x-as)"; grep -E "X server|display \\(|desktop started" /run/rudolf/startup-times'
WHO = 'for p in $(pidof Xorg Xvfb); do echo "X $(cat /proc/$p/comm) $(sed -n "s/^Uid:.//p;s/^Gid:.//p;s/^Groups:.*[0-9].*/GROUPS/p;s/^CapEff:.//p;s/^CapPrm:.//p;s/^CapBnd:.//p;s/^NoNewPrivs:.//p" /proc/$p/status | tr "\\t\\n" "  ")"; done; grep "^Pss:" /proc/$p/smaps_rollup; echo "XAS $(cat /run/rudolf/x-as)"'
IS = '962 962 962 962 962 962 962 962 0000000000008000 0000000000008000 0000000000008000 1'
def isx(o, name): return [' '.join(l.split()) for l in o.splitlines() if l.startswith('X ')] == [f'X {name} {IS}']
SHM = 'chmod 755 $X/xlprobe; su rudolf -s /bin/sh -c "/persist/xl/xlprobe shm; /persist/xl/xlprobe shmfd"'
# (what somebody who has it would try: as that user, with its one right)
TAKEN = r"""U="$X/ld.so --library-path $X/lib $X/setpriv --reuid 962 --regid 962 --clear-groups --no-new-privs --inh-caps=-all,+ipc_owner --ambient-caps=-all,+ipc_owner --bounding-set=-all,+ipc_owner"
$U sh -c 'for p in /persist/etc/power.conf /persist/accounts /run/rudolf/xauth /run/rudolf/token /etc/shadow /proc/1/environ /run/rudolf/rudolfd.log /dev/nvme0n1 /dev/mem /dev/input/event0; do { [ -d $p ] && ls $p || head -c 1 $p; } >/dev/null 2>&1 && echo "CAN read $p"; done
for p in /persist/etc/x /persist/x /run/rudolf/x /run/rudolf/session.log /run/rudolf/Xorg.log /etc/x /usr/bin/x /run/rudolf/display/x; do (echo x >> $p) 2>/dev/null && echo "CAN write $p"; done
for n in rudolfd rudolf-display; do for P in $(pidof $n); do kill -0 $P 2>/dev/null && echo "CAN end $n"; done; done; grep CapEff /proc/self/status; echo TRIED'"""
HEALTH = 'grep -aE "X server|graphics card" /persist/var/log/health.log | tail -n 5; echo LOOKED'
def lit(vm, name):   # (the screen itself: the share of its points that are not nearly black)
    im = Image.open(vm.shot(name)).convert('L'); h = im.histogram(); return round(sum(h[24:]) / (im.size[0] * im.size[1]), 3)
def up(tag, **k):
    vm, g = boot(tag, **k); o = run(g, READY, 800); out(tag, o); return vm, g, o
def main():
    vm, g, o = up('card')
    ok('the desktop comes up on the card, the X server as its own user', 'BOOTOK' in o and 'MODE gpu' in o and 'XAS rxorg' in o, o)
    o = run(g, WHO, 40); out(o); ok('Xorg: rxorg, its own group alone, one right, no new privileges', isx(o, 'Xorg'), o)
    o = run(g, SHM, 200); out(o); ok("another user's shared memory pictures are allowed", 'SHM allowed uid 1000' in o and 'SHMFD allowed uid 1000' in o, o)
    b = lit(vm, 'card'); ok('the desktop is on the screen', b > .05, b)
    o = run(g, "stat -c '%u:%g %a %n' /dev/dri/card0 /tmp/.X11-unix; ls /run/rudolf/cards-xorg /tmp/*.xkm 2>&1; ls /var/lib/xkb; echo LOG $(grep -c modeset /run/rudolf/Xorg.log) $(grep -c modeset /persist/var/log/starts/0/Xorg.log); rudolf-selftest 2>/dev/null | grep -iE 'linux-opengl|listeners'; cat /proc/sys/dev/tty/legacy_tiocsti 2>&1", 90); out(o)
    ok('the card open as before; no keyboard map in /tmp; the log where it is read, and kept', '0:44 666 /dev/dri/card0' in o and '0:0 1777 /tmp/.X11-unix' in o and re.search(r'LOG [1-9]\d* [1-9]', o) and 'xkm\n' not in o.replace('No such', ''), o)
    # (the console is its own terminal: it could type into it, so nobody may read there. Its own shell is the serial line's: rudolf.debug=1)
    o = run(g, 'for p in /proc/[0-9]*; do for f in $p/fd/*; do case "$(readlink $f)" in /dev/tty[0-9]|/dev/tty[0-9][0-9]|/dev/tty|/dev/console) echo "HAS $(cat $p/comm) $(sed -n "s/^Uid:.\\([0-9]*\\).*/\\1/p" $p/status) ${f##*/} $(readlink $f)";; esac; done; done 2>/dev/null; echo "ACTIVE $(cat /sys/class/tty/console/active)"', 60); out(o)
    ok('nobody else has the console it was given open', 'ACTIVE' in o and not [l for l in re.findall(r'^HAS (.*)$', o, re.M) if '/dev/tty1' in l and not l.startswith('Xorg ')], o)
    o = run(g, TAKEN, 60); out(o); ok('what its user reaches: no file of root, of an account or of the drive, no keyboard, no program of root', 'TRIED' in o and 'CAN' not in o and '0000000000008000' in o, o)
    o = run(g, 'rudolf-display --mode 800x600 60; echo "rc $?"; rudolf-display --xsize; rudolf-display --mode auto 60; echo "rc $?"; rudolf-display --xsize; setxkbmap -rules evdev -model pc105 -layout de; echo "de $?"; setxkbmap -rules evdev -model pc105 -layout us; echo "us $?"', 90); ok('another resolution and back; another keyboard layout', o.count('rc 0') == 2 and '800 600' in o and 'de 0' in o and 'us 0' in o, o)
    o = run(g, 'P=$(pidof Xorg); $X/xlprobe vt 2; sleep 4; rudolf-display --xsize; [ "$(pidof Xorg)" = "$P" ] && echo SAME', 60); b = lit(vm, 'console'); ok('the text console and back: the same Xorg, the picture there again', 'VT there 0 back 0 now 1' in o and 'SAME' in o and b > .05, (o, b))
    if 'kvm' in os.environ.get('QEMU_ACCEL', ''):   # (without KVM the machine does not come back from sleep, whoever Xorg is)
        g.s.s.send(b'echo mem > /sys/power/state; echo "WOKE$((40+2))"\n'); time.sleep(15); vm.q.cmd('system_wakeup'); time.sleep(20)
        o = run(g, 'sleep 5; cat /sys/power/suspend_stats/success; ' + WHO + '; cat /run/rudolf/display-mode', 60); b = lit(vm, 'awake'); o += run(g, SHM, 120); ok('sleep and waking: still that Xorg, the picture there again', isx(o, 'Xorg') and 'gpu' in o and 'SHM allowed' in o and b > .05, (o, b))
    o = run(g, HEALTH, 20); ok('the health log has nothing to say', 'LOOKED' in o and '"k"' not in o, o)
    o = run(g, 'kill -9 $(pidof Xorg); i=0; while [ $i -lt 120 ] && ! { [ "$(cat /run/rudolf/display-mode)" = soft ] && [ -e /run/rudolf/display/ready ]; }; do sleep 1; i=$((i+1)); done; sleep 60; echo "after $i s"; ' + WHO + "; stat -c '%u:%g %a %n' /dev/dri/card0 /dev/tty1 /run/xvfb /run/xvfb/Xvfb_screen0", 300); b = lit(vm, 'ended'); o += run(g, SHM, 120); out(o)   # (looked at before the probe shows its own pictures)
    ok('Xorg ended: the software display takes over, as that user too, with the picture; the card and the console are root\'s again', isx(o, 'Xvfb') and '0:0 600 /dev/dri/card0' in o and '0:5 620 /dev/tty1' in o and '0:960 710 /run/xvfb' in o and '962:960 640' in o and 'SHM allowed' in o and b > .05, (o, b))
    o = run(g, HEALTH, 20); ok('...and it is no take-over of the card', 'LOOKED' in o and 'taken' not in o and 'as root' not in o, o)
    run(g, 'sync'); vm.stop()
    vm, g, o = up('two', two=True); o += run(g, WHO + '; ls /dev/dri', 40); b = lit(vm, 'two'); ok('with a second card in the computer', 'BOOTOK' in o and 'MODE gpu' in o and isx(o, 'Xorg') and 'card1' in o and b > .05, (o, b)); run(g, 'sync'); vm.stop()
    vm, g, o = up('soft', opt=' rudolf.softdisplay=1'); o += run(g, WHO, 40); b = lit(vm, 'soft'); ok('the software display from the start: Xvfb as that user', 'BOOTOK' in o and 'MODE soft' in o and isx(o, 'Xvfb') and b > .05, (o, b)); run(g, 'sync'); vm.stop()
    vm, g, o = up('root', opt=' rudolf.xroot=1'); o += run(g, WHO, 40); b = lit(vm, 'root'); ok('the start-up option rudolf.xroot=1: root, as before 1.6.5', 'BOOTOK' in o and 'MODE gpu' in o and 'X Xorg 0 0 0 0' in ' '.join(o.split()) and b > .05, (o, b)); run(g, 'sync'); vm.stop()
drive(); main(); out('failed: ' + '; '.join(FAILS) if FAILS else 'all passed'); sys.exit(1 if FAILS else 0)
