# Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 8, item 3; docs/xorg-rootless-1.6.5.md): can Xorg run without root on Rudolf OS's kernel, and
# what does it cost? A trial in QEMU of the ways the write-up weighs (xorgless165/xas.c). Nothing of it is in any release.
#   python3 xorgless165_t.py RELEASE-DIR BASE.sfs [WAY...]     (root; BASE.sfs: xorgless165/base.sh; SB_PARTS, QEMU, QEMU_ACCEL as cfg164_t.py)
# WAY: root user ipc fd nocap, each optionally with +two (a second graphics card), +trace, or +end (no sleep). One start each, Chromium desktop. Asked of each:
# the desktop up on the graphics card; who Xorg is; its memory; what programs' shared memory pictures do, as the desktop's user and an
# account's; the screen's size set, off and on; the text console and back; sleep and waking; what a taken-over X server reads; Xorg
# ended (the software display takes over). Writes xorgless165.json and .txt.
import json, os, re, shutil, struct, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE); sys.path.insert(0, HERE); sys.path.insert(0, QT)
import sbvm
from guest import Guest
from ser import Ser
REL, BASE = map(os.path.abspath, sys.argv[1:3]); WAYS = sys.argv[3:] or ['root', 'user', 'ipc', 'fd', 'nocap', 'ipc+two', 'fd+two']
PARTS = os.environ.get('SB_PARTS', '/nonexistent'); T0 = time.time(); LOG = open('xorgless165.txt', 'w'); J = {}
def out(*a, quiet=False):
    s = f'[{int(time.time() - T0):5d}s] ' + ' '.join(map(str, a)); LOG.write(s + '\n'); LOG.flush()
    if not quiet: print(s[:3000], flush=True)
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
W = os.path.abspath('wxorgless165'); shutil.rmtree(W, ignore_errors=True); os.makedirs(W); IMG = f'{W}/drive.img'; START, DMB = 2048, 5000
def drive():
    T = f'{W}/tree'; d = f'{T}/os/system/a'; X = f'{T}/xl'
    for p in (d, f'{T}/home/rudolf', f'{T}/etc', f'{X}/lib', f'{X}/tr'): os.makedirs(p)
    subprocess.run(['gcc', '-O2', '-Wall', '-o', f'{X}/xlprobe', f'{HERE}/xorgless165/xlprobe.c', '-lX11', '-lXext', '-lX11-xcb', '-lxcb-shm', '-lxcb'], check=True)
    p = shutil.which('strace'); shutil.copy(p, f'{X}/strace')
    for l in subprocess.run(['ldd', p], capture_output=True, text=True).stdout.splitlines():
        m = re.search(r'=> (/\S+)', l) or re.search(r'^\s*(/lib\S*ld-linux\S+)', l)
        if m: shutil.copy(os.path.realpath(m.group(1)), f'{X}/ld.so' if 'ld-linux' in m.group(1) else f'{X}/lib/{os.path.basename(m.group(1))}')
    os.chmod(f'{X}/ld.so', 0o755)
    for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs'): shutil.copy(BASE if n == 'base.sfs' else f'{REL}/{n}', f'{d}/{n}')
    open(f'{d}/RELEASE', 'w').write(''.join(f'{k} {mv(k)}\n' for k in ('serial', 'version', 'released', 'chromium', 'kernel')) + 'notes xl\n'); open(f'{d}/complete', 'w').write('1\n')
    open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n'); subprocess.run(['chown', '-R', '1000:1000', f'{T}/home/rudolf'], check=True)
    with open(IMG, 'wb') as f: f.truncate((START + DMB * 2048 + 2048) * 512)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, '-E', f'offset={START * 512}', IMG, f'{DMB}M'], check=True); shutil.rmtree(T)
    with open(IMG, 'r+b') as f: f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', START, DMB * 2048)); f.seek(510); f.write(b'\x55\xaa')
def boot(tag, two):
    x = ['-drive', f'file={IMG},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=xl', '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1']
    vm = sbvm.VM('xl' + tag.replace('+', '-'), PARTS, [], secure=False, mem=4096, extra=x + (['-device', 'virtio-gpu-pci'] if two else []))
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
READY = 'i=0; while [ $i -lt 700 ] && [ ! -e /run/rudolf/bootok ]; do sleep 1; i=$((i+1)); done; [ -e /run/rudolf/bootok ] && echo BOOTOK; echo "MODE $(cat /run/rudolf/display-mode) | $(cat /run/rudolf/display-reason)"; grep -E "X server|display \\(|desktop started" /run/rudolf/startup-times; grep "^xas:" /run/rudolf/session.log'
WHO = 'P=$(pgrep -x Xorg | head -1); [ -n "$P" ] || P=$(pidof Xorg); grep -E "^(Uid|Gid|Groups|CapEff|CapBnd|NoNewPrivs):" /proc/$P/status; grep "^Pss:" /proc/$P/smaps_rollup; ls -l /dev/dri /dev/tty1; grep -E "\\((EE|WW)\\)" /run/rudolf/Xorg.log | tail -n 25; grep -i "master\\|glamor\\|modeset(" /run/rudolf/Xorg.log | head -20; ls /sys/class/drm'
PROBE = 'chmod 755 $X/xlprobe; cat > /tmp/asu.c </dev/null; for u in 1000; do setuidgid 2>/dev/null; su rudolf -s /bin/sh -c "/persist/xl/xlprobe shm; /persist/xl/xlprobe shmfd; /persist/xl/xlprobe master"; done; $X/xlprobe shm; ls /dev/shm | head -3'
SCREEN = 'rudolf-display --xsize; rudolf-display --mode 800x600 60; echo "mode rc $?"; rudolf-display --xsize; rudolf-display --mode auto 60; echo "mode rc $?"; rudolf-display --xsize'
TAKEN = '''A="/usr/lib/rudolf/xas --as $(cat $X/way)"
for f in /persist/etc /home/rudolf /run/rudolf/xauth /run/rudolf/token /etc/shadow /persist/home; do [ -e $f ] || { echo "TAKEN $f: not there"; continue; }; if [ -d $f ]; then $A ls $f >/dev/null 2>&1; else $A cat $f >/dev/null 2>&1; fi && echo "TAKEN $f: READ" || echo "TAKEN $f: refused"; done
$A sh -c 'echo x > /persist/etc/xl-was-here' 2>/dev/null && echo "TAKEN write in /persist/etc: DONE" || echo "TAKEN write in /persist/etc: refused"; rm -f /persist/etc/xl-was-here
$A sh -c "kill -0 $(pidof rudolfd | cut -d' ' -f1)" 2>/dev/null && echo "TAKEN a signal to rudolfd: ALLOWED" || echo "TAKEN a signal to rudolfd: refused"
$A dd if=/dev/nvme0n1 of=/dev/null bs=512 count=1 2>/dev/null && echo "TAKEN the raw drive: READ" || echo "TAKEN the raw drive: refused"'''
def one(w):
    way, *o = w.split('+'); R = J[w] = {}
    M = f'{W}/m'; os.makedirs(M, exist_ok=True)   # (mounted, so that the last start's journal is played back first)
    subprocess.run(['mount', '-o', f'loop,offset={START * 512}', IMG, M], check=True); open(f'{M}/xl/way', 'w').write(way + '\n')
    shutil.rmtree(f'{M}/xl/tr'); os.makedirs(f'{M}/xl/tr'); os.chmod(f'{M}/xl/tr', 0o777)
    if os.path.exists(f'{M}/xl/trace'): os.unlink(f'{M}/xl/trace')
    if 'trace' in o: open(f'{M}/xl/trace', 'w').close()
    subprocess.run(['umount', M], check=True)
    vm, g = boot(w, 'two' in o)
    try:
        for k, c, t in (('start', READY, 800), ('who', WHO, 60), ('probe', PROBE, 200), ('screen', SCREEN, 90), ('taken', TAKEN, 90)): R[k] = run(g, c, t).strip(); out(w, k, '\n' + R[k])
        vm.shot('before')
        R['vt'] = run(g, '$X/xlprobe vt 2; sleep 3; rudolf-display --xsize; pidof Xorg; tail -n 4 /run/rudolf/Xorg.log; cat /run/rudolf/display-mode', 60); out(w, 'the text console and back\n' + R['vt']); vm.shot('after-vt')
        if 'trace' in o: open(f'trace-{way}.txt', 'w').write(run(g, "grep -E '= -1 E(ACCES|PERM)|/dev/|ioctl' $X/tr/t | sed -E 's/^[0-9]+ +//; s/0x[0-9a-f]+/0x/g' | sort | uniq -c | sort -rn | head -n 150", 90))
        if 'end' not in o:   # (sleep first; without KVM the machine may not come back from it, whoever Xorg is: "+end" leaves it out)
            g.s.s.send(b'echo mem > /sys/power/state; echo "WOKE$((40+2))"\n'); time.sleep(15); vm.q.cmd('system_wakeup'); time.sleep(20)
            R['sleep'] = run(g, 'sleep 5; rudolf-display --xsize; pidof Xorg; cat /run/rudolf/display-mode; cat /sys/power/suspend_stats/success; su rudolf -s /bin/sh -c "/persist/xl/xlprobe shm"', 90); out(w, 'sleep and waking\n' + R['sleep']); vm.shot('after-sleep')
            if 'UP42' not in g.sh('echo "UP$((40+2))"', 60): out(w, 'no answer after sleep'); R['sleep'] = 'no answer'; return
        R['ended'] = run(g, 'kill -9 $(pidof Xorg); i=0; while [ $i -lt 90 ] && ! grep -q soft /run/rudolf/display-mode; do sleep 1; i=$((i+1)); done; echo "after $i s: $(cat /run/rudolf/display-mode), $(pidof Xvfb)"; tail -n 5 /run/rudolf/session.log', 150); out(w, 'Xorg ended\n' + R['ended']); time.sleep(60); vm.shot('ended')
        run(g, 'cp /run/rudolf/session.log /persist/xl/ 2>/dev/null; cat /run/rudolf/Xorg.log | head -n 400', 60)
    finally:
        json.dump(J, open('xorgless165.json', 'w'), indent=1)
        try: g.sh('sync', 30)
        except Exception: pass
        vm.stop(); time.sleep(2)
drive()
for w in WAYS:
    try: one(w)
    except Exception as e: out(w, 'STOPPED:', repr(e))
out('done')
