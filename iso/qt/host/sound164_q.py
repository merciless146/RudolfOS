# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 19, "Sound starts every time") in QEMU: the desktop has sound after a cold start,
# and the start is no slower than main's. The newest beta's layers (its kernel, base, browser and drivers), started as
# t160x_t.py starts them (UEFI, Secure Boot off, rudolf.debug=1 for the serial shell), with an emulated sound card
# (ich9-intel-hda with hda-duplex; what reaches the chip is kept in a file, audiodev wav). Two Developer-mode builds of it, each the release's layers
# with a desktop layer that carries one set of the sound's files (usr/lib/rudolf/sound, session and hotkey): MAIN's (the
# workflow hands this script main's copies) and this TREE's. Their manifests are signed by a TEST key made here, trusted
# only through the drive's Developer mode key (/persist/etc/rudolf/extra-keys), and deleted with the work folder; nothing is
# published. Each build is started cold twice (MAIN, TREE, MAIN, TREE), and from the session's own /run/rudolf/startup-times:
#   the desktop answered (seconds after the kernel started) and the sound's step (from "session bus" to "sound": how long
#   the session waited for the sound server).
#   1-2  each build starts and its desktop answers
#   3    TREE's sound step is no longer than MAIN's (each start's; 0.5 s allowed for QEMU's own noise), and under 3.5 s
#   4    TREE's desktop answers no later than MAIN's (the mean of two starts; 10 % and 1 s allowed for QEMU's noise)
#   5    TREE: the server answers (state up), the card's output is the default output, not muted, not at 0 %
#   6    TREE: Chromium plays through the server (its audio service, when it runs, is the server's client), and ALSA's
#        file for the start is gone
#   7    TREE: the checks ran (sound.log), nothing was repaired that should not have been, no health note about sound
#   8    TREE: the server stopped by hand: `sound check` starts it again, and the card is back
#   9    TREE: Restart sound (Task Manager) stops the server and starts a new one, which answers with the card
#   10   TREE (functions check F7): the server's sound threads have realtime priority 5 and the server nice -11, as its own
#        settings ask; 11 no other process has the limits that allow it; 12 so too after 9's restart
#   13   TREE (functions check F5): the tones of Task Manager's "Check this computer", played by the desktop's page in Chromium,
#        reach the chip clean (fixtures/toneclean.py; 1 break is the change from 440 to 660 Hz; a crackle is hundreds)
#   python3 sound164_q.py REL-DIR MAIN-DIR   (MAIN-DIR: main's sound, session and hotkey; SB_PARTS, QEMU, QEMU_ACCEL as for t160; root)
import os, sys, time, re, subprocess, shutil, struct
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE); ISO = os.path.dirname(QT)
sys.path.insert(0, os.path.join(QT, 'sb')); sys.path.insert(0, QT); sys.path.insert(0, ISO)
import sbvm
from guest import Guest
from ser import Ser
REL, MAIN = [os.path.abspath(a) for a in sys.argv[1:3]]
PARTS = os.environ.get('SB_PARTS', '/nonexistent'); MEM = int(os.environ.get('MEM', '3072'))
LOG = open('sound164.txt', 'w'); R = []
def out(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[-1500:] if d != '' and not c else ''))
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
SQ = (re.search(r'^squashfs (.*)$', man, re.M) or [None, ''])[1]
DMB = 3000; W = os.path.abspath('w164snd'); shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
def run_(a, **k): return subprocess.run(a, check=True, **k)
TOOL = f'{ISO}/pkgtools/rpk-tool.py'
run_([sys.executable, TOOL, 'keygen', f'{W}/dev'], stdout=subprocess.DEVNULL)   # (TEST only: deleted with W)
DEVPUB = open(f'{W}/dev/rpk-signing.pub').read().strip(); SER = int(mv('serial'))
TREE = {'usr/lib/rudolf/sound': f'{ISO}/sys/root/usr/lib/rudolf/sound', 'usr/lib/rudolf/session': f'{ISO}/sys/root/usr/lib/rudolf/session',
        'usr/lib/rudolf/hotkey': f'{ISO}/sys/root/usr/lib/rudolf/hotkey'}
MAINF = {k: os.path.join(MAIN, os.path.basename(k)) for k in TREE}
def comp(sfs):
    o = subprocess.run(['unsquashfs', '-s', sfs], capture_output=True, text=True).stdout
    m = re.search(r'Compression (\w+)', o); return m.group(1) if m else 'xz'
def build(tag, files, serial):
    d = f'{W}/d{tag}'; run_(['unsquashfs', '-q', '-d', d, f'{REL}/desktop.sfs'], stdout=subprocess.DEVNULL)
    for t, src in files.items():
        os.makedirs(os.path.dirname(f'{d}/{t}'), exist_ok=True); shutil.copy(src, f'{d}/{t}'); os.chmod(f'{d}/{t}', 0o755)
    L = f'{W}/l{tag}'; os.makedirs(L)
    for x in ('base', 'chromium', 'modules'): os.link(f'{REL}/{x}.sfs', f'{L}/{x}.sfs')
    run_(['mksquashfs', d, f'{L}/desktop.sfs', '-noappend', '-comp', comp(f'{REL}/desktop.sfs'), '-quiet'], stdout=subprocess.DEVNULL)
    run_([sys.executable, f'{ISO}/systools/verity.py', 'add', f'{L}/desktop.sfs', 'desktop'], stdout=subprocess.DEVNULL)
    shutil.rmtree(d)
    run_([sys.executable, f'{ISO}/systools/make_release.py', '--layers', L, '--kernel', f'{REL}/vmlinuz', '--out', f'{W}/o{tag}', '--key', f'{W}/dev/rpk-signing.key',
          '--serial', str(serial), '--version', mv('version') + f'-snd{tag}', '--chromium', mv('chromium'), '--kernel-version', mv('kernel')]
         + (['--squashfs', SQ] if SQ else []), stdout=subprocess.DEVNULL)
    return L, f'{W}/o{tag}/channel', serial
# a drive as Install here makes it (as discs164_q.py), the build in slot a, Developer mode's TEST key on it
def make_drive(path, b, tag):
    L, ch, serial = b; start = 2048
    with open(path, 'wb') as f: f.truncate((start + DMB * 2048 + 2048) * 512); f.seek(510); f.write(b'\x55\xAA')
    T = f'{W}/tree{tag}'; shutil.rmtree(T, ignore_errors=True)
    d = f'{T}/os/system/a'; os.makedirs(d); os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc/rudolf')
    shutil.copy(f'{REL}/vmlinuz', f'{d}/vmlinuz')
    for n in ('base', 'chromium', 'desktop', 'modules'): shutil.copy(f'{L}/{n}.sfs', f'{d}/{n}.sfs')
    for n in ('manifest.txt', 'manifest.sig'): shutil.copy(f'{ch}/{n}', f'{d}/{n}')
    open(f'{d}/RELEASE', 'w').write(f"serial {serial}\nversion {mv('version')}-snd{tag}\nreleased {mv('released')}\nchromium {mv('chromium')}\nkernel {mv('kernel')}\nnotes test\n")
    open(f'{d}/complete', 'w').write('1\n'); open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
    open(f'{T}/etc/rudolf/extra-keys', 'w').write(f'# Developer mode (Settings > Updates): the TEST key of sound164_q.py\n{DEVPUB}\n')
    subprocess.run(['chown', '-R', '1000:1000', f'{T}/home/rudolf'], check=True)
    D = path + '.data'; subprocess.run(['truncate', '-s', f'{DMB}M', D], check=True)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, D], check=True); shutil.rmtree(T)
    with open(path, 'r+b') as f:
        f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', start, DMB * 2048)); f.seek(start * 512)
        with open(D, 'rb') as x: shutil.copyfileobj(x, f)
    os.remove(D)
BM = build('main', MAINF, SER + 1); BT = build('tree', TREE, SER + 2)
N = [0]
def boot(tag, b):
    """a cold start: a new drive from the build each time (nothing kept from an earlier start)"""
    N[0] += 1; drv = f'{W}/drive{N[0]}.img'; make_drive(drv, b, f'{tag}{N[0]}')
    extra = ['-drive', f'file={drv},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolf164snd',
             '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1',
             '-audiodev', f'wav,id=snd0,path={W}/chip{N[0]}.wav', '-device', 'ich9-intel-hda,id=hda', '-device', 'hda-duplex,audiodev=snd0,bus=hda.0']
    vm = sbvm.VM(f's164{N[0]}{tag}', PARTS, [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(20); end = time.time() + 900; up = False
    while time.time() < end:
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    return vm, g, up, drv
def run(g, c, t=120):
    f = os.path.join(W, 'c164snd.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/c164snd.sh', '644')
    return g.sh('sh /tmp/c164snd.sh 2>&1', t)
U = "su -s /bin/sh rudolf -c 'XDG_RUNTIME_DIR=/run/user/1000 PULSE_SERVER=unix:/run/user/1000/pulse/native HOME=/home/rudolf {}'"
def times(g):
    o = run(g, 'cat /run/rudolf/startup-times', 30); t = {}
    for l in o.splitlines():
        m = re.match(r'^(\d+\.\d+) (.*)$', l.strip())
        if m: t.setdefault(m.group(2), float(m.group(1)))
    return t, o
# the server's threads (name, nice, realtime priority, policy: 2 is round robin), and every process that may have either
PRIO = ('P=$(pgrep -x pulseaudio | head -1); for t in /proc/$P/task/*; do echo "thread $(cat $t/comm | tr " " _) $(sed "s/.*) //" $t/stat | awk "{print \\$17, \\$38, \\$39}")"; done; '
        'for d in /proc/[0-9]*; do awk -v p="$(cat $d/comm 2>/dev/null | tr " " _)" "/^Max (nice|realtime) priority/ && \\$4 + 0 > 0 {print \\"limit\\", p, \\$2, \\$4, \\$5}" $d/limits 2>/dev/null; done')
def prio_ok(o):
    th = re.findall(r'^thread (\S+) (-?\d+) (\d+) (\d+)$', o, re.M); snd = [t for t in th if t[0].startswith('alsa-s')]
    return bool(snd) and all(t[2:] == ('5', '2') for t in snd) and any(t[0] == 'pulseaudio' and t[1] == '-11' for t in th)
res = {'main': [], 'tree': []}
vm = None
try:
    for k, (tag, b) in enumerate((('main', BM), ('tree', BT), ('main', BM), ('tree', BT))):
        vm, g, up, drv = boot(tag, b)
        out(f'--- start {k + 1} ({tag}):', 'serial shell up' if up else 'NOT UP')
        if not up: ok(f'{k + 1}. {tag}: the start', False, 'no serial shell'); vm.stop(); os.remove(drv); continue
        o = run(g, 'i=0; while [ $i -lt 80 ] && ! [ -e /run/rudolf/heartbeat-first ]; do i=$((i+1)); sleep 5; done; [ -e /run/rudolf/heartbeat-first ] && echo DESKTOP-UP', 460)
        t, raw = times(g); out(raw.strip())
        desk = t.get('the desktop answered'); snd = (t['sound'] - t['session bus']) if 'sound' in t and 'session bus' in t else None
        res[tag].append({'desk': desk, 'snd': snd}); out(f'{tag}: the desktop answered at {desk} s; the sound step {snd} s')
        if k < 2: ok(f'{k + 1}. {tag}: the build starts and its desktop answers', 'DESKTOP-UP' in o and desk, o)
        if tag == 'tree' and k == 1:
            # (until 70 s after the sound's start: the checks at 15, 30 and 60 s have run)
            o = run(g, 'S=$(cat /run/rudolf/sound-start-at); while awk -v s="$S" -v u="$(cut -d" " -f1 /proc/uptime)" "BEGIN{exit !(u < s + 70)}"; do sleep 3; done; '
                       'echo "state $(cat /run/rudolf/sound-state)"; cat /proc/asound/cards; echo ==; ' + U.format('pactl info') + '; echo ==; ' + U.format('pactl list short sinks')
                       + '; echo ==; ' + U.format('pactl list sinks') + ' | grep -E "Name:|Mute:|Volume: front|Active Port|available"; echo ==; ls /etc/alsa/conf.d; echo ==; '
                       'for p in $(pgrep -f "utility-sub-type=audio[.]mojom[.]AudioService"); do echo "audioservice $p"; done; ' + U.format('pactl list clients')
                       + ' | grep -E "application.(name|process.binary)"; echo ==; cat /run/rudolf/sound.log; echo ==; grep -i sound /persist/var/log/health.log 2>/dev/null | tail -5; '
                       'echo ==; command -v timeout getconf nice pgrep awk', 200)
            out(o)
            ok('5. TREE: the server answers, the card\'s output is the default, not muted, not at 0 %',
               'state up' in o and re.search(r'^Default Sink: alsa_output\.', o, re.M) and not re.search(r'Mute: yes', o) and not re.search(r'Volume: front-left: \d+ /\s+0%', o), o)
            asvc = re.findall(r'^audioservice (\d+)', o, re.M)
            ok('6. TREE: Chromium plays through the server (its audio service is the server\'s client), ALSA\'s file for the start gone',
               (not asvc or re.search(r'application.process.binary = "chrom', o)) and '99-rudolf-sound-starting.conf' not in o, o)
            P = o.split('==')   # (0 state and cards, 1 info, 2 sinks, 3 their ports, 4 conf.d, 5 Chromium, 6 sound.log, 7 health, 8 tools)
            sl = P[6] if len(P) > 8 else o; hl = P[7] if len(P) > 8 else o
            ok('7. TREE: the checks ran; nothing repaired on a computer with nothing wrong; no health note about sound',
               'the server answers' in sl and not re.search(r'started again|was muted|default output was|could not be opened|given up', sl) and 'sound:' not in hl, [sl, hl])
            o = run(g, PRIO, 60); out(o)
            ok('10. TREE: the sound server has the priority its settings ask for (realtime 5 for its sound threads, nice -11)', prio_ok(o), o)
            lim = set(re.findall(r'^limit (.*)$', o, re.M))
            ok('11. TREE: ...and nothing else may have it', lim == {'pulseaudio nice 31 31', 'pulseaudio realtime 5 5'}, lim)
            wav = f'{W}/chip{N[0]}.wav'; a = os.path.getsize(wav)
            o = run(g, 'cdp-eval "(async()=>{return await hwcTone()})()" | tail -c 200; sleep 5', 60); time.sleep(1); z = os.path.getsize(wav)
            with open(wav, 'rb') as f, open(f'{W}/tone.raw', 'wb') as t: f.seek(44 + (a - 44) // 4 * 4); t.write(f.read(z - a))
            c = subprocess.run([sys.executable, f'{HERE}/fixtures/toneclean.py', f'{W}/tone.raw'], capture_output=True, text=True).stdout.strip(); out('the tones at the chip:', c)
            m = re.match(r'seconds ([\d.]+) breaks left (\d+) right (\d+)$', c)
            ok("13. TREE: Check this computer's tones (Chromium) reach the chip clean", m and float(m.group(1)) >= 1.8 and int(m.group(2)) < 60 and int(m.group(3)) < 60, [o, c])
            o = run(g, 'pkill -x pulseaudio; sleep 2; /usr/lib/rudolf/sound check; echo "check $?"; i=0; while [ $i -lt 30 ]; do '
                       + U.format('pactl info') + ' >/dev/null 2>&1 && break; i=$((i+1)); sleep 1; done; '
                       + U.format('pactl list short sinks') + '; tail -5 /run/rudolf/sound.log', 120)
            out(o)
            # (the restart runs in the background, and sound-ready is left from the first start: so the wait is for the new server's answer)
            ok('8. TREE: a server stopped by hand is started again by the check, with the card', 'check 2' in o and 'alsa_output.' in o, o)
            # Task Manager's Restart sound (BusyBox's pkill has no -u: main's restart left the old server running without its
            # socket, and the new one would not start beside it)
            o = run(g, 'O=$(pgrep -x pulseaudio); echo "old $O"; /usr/lib/rudolf/sound restart >/dev/null 2>&1; i=0; while [ $i -lt 30 ]; do [ -e /run/rudolf/sound-ready ] && break; i=$((i+1)); sleep 1; done; '
                       'echo "new $(pgrep -x pulseaudio | tr "\\n" " ")"; echo "state $(cat /run/rudolf/sound-state)"; ' + U.format('pactl list short sinks') + '; tail -4 /run/rudolf/sound.log', 120)
            out(o)
            mo = re.search(r'^old (\d+)', o, re.M); mn = re.search(r'^new (\d+) $', o, re.M)
            ok('9. TREE: Restart sound stops the server and starts one, which answers with the card',
               mo and mn and mo.group(1) != mn.group(1) and 'state up' in o and 'alsa_output.' in o, o)
            o = run(g, PRIO, 60); ok('12. TREE: the new server has its priority too', prio_ok(o), o)
        vm.stop(); os.remove(drv); vm = None
    sm = [x['snd'] for x in res['main']]; st = [x['snd'] for x in res['tree']]
    dm = [x['desk'] for x in res['main'] if x['desk']]; dt = [x['desk'] for x in res['tree'] if x['desk']]
    out('== start-up times (s after the kernel started): main ' + ', '.join(f'{x["desk"]} (sound {x["snd"]:.2f})' if x['snd'] is not None else str(x['desk']) for x in res['main'])
        + '; tree ' + ', '.join(f'{x["desk"]} (sound {x["snd"]:.2f})' if x['snd'] is not None else str(x['desk']) for x in res['tree']))
    ok('3. TREE\'s sound step is no longer than MAIN\'s, and under 3.5 s', sm and st and None not in sm + st and max(st) <= max(sm) + 0.5 and max(st) < 3.5, [sm, st])
    mm = sum(dm) / len(dm) if dm else None; mt = sum(dt) / len(dt) if dt else None
    out(f'== the desktop answered, mean of {len(dm)} and {len(dt)} starts: main {mm} s, tree {mt} s')
    open('sound164-times.txt', 'w').write(f'main {mm} {sm}\ntree {mt} {st}\n')
    ok('4. TREE\'s desktop answers no later than MAIN\'s (mean; 10 % and 1 s allowed)', mm and mt and mt <= mm * 1.10 + 1, [dm, dt])
finally:
    if vm:
        try: vm.stop()
        except Exception: pass
    shutil.rmtree(W, ignore_errors=True)
out(f'{sum(R)}/{len(R)} passed'); sys.exit(0 if R and all(R) else 1)
