# (diagnosis, FC-S F5 in Chromium mode) the newest beta in QEMU with an emulated HDA chip: tones through its own PulseAudio,
# recorded at the sink's monitor and at the chip (QEMU's wav), sink thread as it is and at realtime 5, idle and busy.
import os, sys, time, re, subprocess, shutil, struct, math, array
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE); ISO = os.path.dirname(QT)
sys.path.insert(0, os.path.join(QT, 'sb')); sys.path.insert(0, QT)
import sbvm
from guest import Guest
from ser import Ser
REL = os.path.abspath(sys.argv[1]); PARTS = os.environ.get('SB_PARTS', '/nonexistent')
W = os.path.abspath('wprobe'); shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
def out(*a): print(*a, flush=True)
subprocess.run(['gcc', '-O2', '-static', '-o', f'{W}/tonechk', f'{HERE}/fixtures/tonechk.c', '-lm'], check=True)
a = array.array('h')
for i in range(88200): v = round(6553 * math.sin(2 * math.pi * (440 if i < 44100 else 660) * i / 44100)); a.extend((v, v))
open(f'{W}/tone.raw', 'wb').write(a.tobytes())
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
T = f'{W}/tree'; d = f'{T}/os/system/a'; os.makedirs(d); os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc/rudolf'); os.makedirs(f'{T}/t')
for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs', 'manifest.txt', 'manifest.sig'): shutil.copy(f'{REL}/{n}', f'{d}/{n}')
open(f'{d}/RELEASE', 'w').write(f"serial {mv('serial')}\nversion {mv('version')}\nreleased {mv('released')}\nchromium {mv('chromium')}\nkernel {mv('kernel')}\nnotes test\n")
open(f'{d}/complete', 'w').write('1\n'); open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
shutil.copy(f'{W}/tonechk', f'{T}/t/'); shutil.copy(f'{W}/tone.raw', f'{T}/t/'); shutil.copy('/usr/bin/pacat', f'{T}/t/'); shutil.copy('/usr/bin/pacmd', f'{T}/t/')
subprocess.run(['chown', '-R', '1000:1000', f'{T}/home/rudolf'], check=True); os.chmod(f'{T}/t', 0o755)
start = 2048; MB = 3000; DRV = f'{W}/drive.img'; D = DRV + '.data'
subprocess.run(['truncate', '-s', f'{MB}M', D], check=True)
subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, D], check=True)
with open(DRV, 'wb') as f:
    f.truncate((start + MB * 2048 + 2048) * 512); f.seek(510); f.write(b'\x55\xAA')
    f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', start, MB * 2048))
subprocess.run(['dd', f'if={D}', f'of={DRV}', 'bs=1M', 'seek=1', 'conv=notrunc,sparse', 'status=none'], check=True); os.remove(D); shutil.rmtree(T)
WAV = f'{W}/chip.wav'
vm = sbvm.VM('sprobe', PARTS, [], secure=False, mem=int(os.environ.get('MEM', '4096')), extra=['-drive', f'file={DRV},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolf164p',
    '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1',
    '-cpu', os.environ.get('CPU', 'max,-hypervisor'), '-smbios', 'type=0,vendor=LENOVO', '-smbios', 'type=1,manufacturer=LENOVO,product=20UD', '-smbios', 'type=2,manufacturer=LENOVO', '-smbios', 'type=3,manufacturer=LENOVO',
    '-audiodev', f'wav,id=snd0,path={WAV}', '-device', 'ich9-intel-hda,id=hda', '-device', 'hda-duplex,audiodev=snd0,bus=hda.0'])
g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
def run(c, t=120):
    f = f'{W}/c.sh'; open(f, 'w').write(c + '\n'); g.put(f, '/tmp/c.sh', '644'); return g.sh('sh /tmp/c.sh 2>&1', t)
def chip(p0, p1, tag):
    with open(WAV, 'rb') as f: f.seek(p0 // 4 * 4 + 44 % 4); b = f.read(p1 - p0)
    fn = f'{W}/chip-{tag}.raw'; open(fn, 'wb').write(b)
    return subprocess.run([f'{W}/tonechk', fn], capture_output=True, text=True).stdout.strip()
try:
    time.sleep(20); end = time.time() + 1500; up = False
    while time.time() < end:
        try:
            if 'UP42' in g.sh('echo "UP$((40+2))"', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    out('serial', up)
    out(run('i=0; while [ $i -lt 200 ] && ! [ -e /run/rudolf/heartbeat-first ]; do i=$((i+1)); sleep 5; done; cat /run/rudolf/startup-times /run/rudolf/desktop-engine; sleep 70; cat /run/rudolf/sound.log; zcat /proc/config.gz 2>/dev/null | grep -E "RT_GROUP|CONFIG_HZ=|PREEMPT|SCHED_AUTOG|HIGH_RES"; mkdir -p /tmp/t; cp /persist/t/* /tmp/t; mount -o remount,exec /tmp; chmod 755 /tmp/t /tmp/t/*; ls -la /tmp/t; cat /proc/asound/cards', 1100))
    PRE = '''U() { su -s /bin/sh rudolf -c "XDG_RUNTIME_DIR=/run/user/1000 PULSE_SERVER=unix:/run/user/1000/pulse/native HOME=/home/rudolf $*"; }
PID=$(pgrep -x pulseaudio | head -1)
'''
    out(run(PRE + 'U /tmp/t/pacmd set-log-level 4; U pactl list sinks | grep -E "Flags|buffer_size|fragment_size|Latency|access_mode"; cat /sys/class/dmi/id/*vendor; head -20 /run/rudolf/pulse.log; cat /proc/asound/card0/pcm0p/sub0/prealloc*; for t in /proc/$PID/task/*; do echo "$(cat $t/comm) $(awk \'{print "prio",$18,"nice",$19,"rt",$40,"policy",$41}\' $t/stat)"; done; grep -iE "nice|real" /proc/$PID/limits; pgrep -a pipewire; cat /proc/asound/card0/pcm0p/sub0/hw_params', 60))
    r = g.js("typeof hwcTone+' '+location.href+' '+document.title", 60); out('page', r)
    vm.shot('desk')
    g.put(f'{ISO}/sys/root/usr/lib/rudolf/sound', '/tmp/sound.new', '755')
    SHOW = PRE + 'for t in /proc/$PID/task/*; do echo "$(cat $t/comm) $(awk \'{print "prio",$18,"nice",$19,"rt",$40,"policy",$41}\' $t/stat)"; done; grep -iE "nice|real" /proc/$PID/limits; U /tmp/t/pacmd set-log-level 4; for p in $(pgrep -f .); do awk -v p=$p \'/realtime priority|nice priority/ && ($4+0 > 0) {print p, $0}\' /proc/$p/limits; done 2>/dev/null; tail -4 /run/rudolf/sound.log'
    RST = 'sh /usr/lib/rudolf/sound restart; i=0; while [ $i -lt 40 ] && ! [ -e /run/rudolf/sound-ready ]; do sleep 1; i=$((i+1)); done; sleep 3\n'
    POL = {'asis': '', 'fix': 'mount --bind /tmp/sound.new /usr/lib/rudolf/sound || cp /tmp/sound.new /usr/lib/rudolf/sound\n' + RST + SHOW,
           'asis2': 'umount /usr/lib/rudolf/sound\n' + RST + SHOW, 'echo': 'sh /usr/lib/rudolf/sound echo on; sleep 3; U() { :; }; ' + SHOW, }
    N = int(os.environ.get('REPS', '5'))
    for pol in ('asis', 'fix', 'asis2', 'echo'):
        if POL[pol]: out(run(POL[pol], 60))
        for load in ((0, 4, 16) if pol != 'echo' else (0,)):
            for src in ('pacat10', 'page'):
                for k in range(N):
                    tag = f'{pol}-load{load}-{src}-{k}'
                    pre = PRE + ('' if not load else f'n=0; while [ $n -lt {load} ]; do n=$((n+1)); ( while :; do :; done ) & L="$L $!"; done; sleep 1\n') \
                        + 'LN=$(wc -l < /run/rudolf/pulse.log)\nfor p in $(pgrep -f "pacat -r"); do kill $p; done; rm -f /tmp/rec.raw; su -s /bin/sh rudolf -c "exec env XDG_RUNTIME_DIR=/run/user/1000 PULSE_SERVER=unix:/run/user/1000/pulse/native HOME=/home/rudolf /tmp/t/pacat -r --raw --format=s16le --rate=44100 --channels=2 -d @DEFAULT_MONITOR@" > /tmp/rec.raw &\nsleep 1.5\n'
                    play = {'pacat': 'U /tmp/t/pacat --raw --format=s16le --rate=44100 --channels=2 < /tmp/t/tone.raw', 'pacat10': 'U /tmp/t/pacat --latency-msec=10 --raw --format=s16le --rate=44100 --channels=2 < /tmp/t/tone.raw',
                            'page': 'cdp-eval "(async()=>{return await hwcTone()})()" | tail -c 200; sleep 1.5'}[src]
                    post = '\nsleep 2.5; for p in $(pgrep -f "pacat -r"); do kill $p; done; [ -n "$L" ] && kill $L; sleep 0.5; /tmp/t/tonechk /tmp/rec.raw; tail -n +$((LN+1)) /run/rudolf/pulse.log | grep -iE "implicit underrun|buffer underrun|watermark|requested latency|drop|wakeup|too late" | sed "s/^.*\\] //" | sort | uniq -c | sort -rn | head -12'
                    p0 = os.path.getsize(WAV); o = run(pre + play + post, 90); time.sleep(0.6); p1 = os.path.getsize(WAV)
                    out(f'== {tag}\n  mon/out: {o.strip()}\n  chip: {chip(p0, p1, tag)}')
finally: vm.stop()
