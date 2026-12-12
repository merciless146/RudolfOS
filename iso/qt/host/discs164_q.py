# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 18, items 1 and 7) in QEMU: a DVD or CD drive recognized, and discs going in and
# out told. UEFI, Secure Boot off, the release's own kernel with its system in slot a (as formatusb163_t.py), and a DVD drive
# on q35's own SATA (AHCI) controller, as the HP EliteDesk's, empty at the start. This tree's devplug and 90-rudolf.rules are
# put in place of the release's before the checks (each said: the same or changed), and udev told again, so a branch's change
# to them is what is checked; the drives helper's disc-open is this tree's too (built by the workflow, run by fixtures/
# discopen.c as rudolfd asks it).
#   a. the drive: /dev/sr0, root's and the cdrom group's (24), 0660; the kernel looks for discs (polling on); devplug discs
#      lists it with no disc and no reason to show;
#   b. a data CD put in (QMP blockdev-change-medium: made in CI from scratch, a text file on it): told by udev, mounted
#      read-only under /media/sr0, its file read, announced to the desktop (a drive added, the disc);
#   c. the drive's eject button (QMP eject while the tray is locked by udev's 60-cdrom_id.rules: QEMU asks the system): the
#      disc unmounted, then the tray opened by the system (QEMU says it is open), "eject" told, the record says no disc;
#   d. a DVD-Video put in (FFmpeg's test pattern, authored with dvdauthor): kind dvd-video;
#   e. the drives helper's disc-open: the drive handed over read-only (block device 11:0) and its table of contents read
#      through it (one data track, as long as the image); sda refused;
#   g. (Part 18, item 4) the confined reader on the real drive: this tree's rudolf-discread and libdvdread put in the release's
#      system, started by this tree's drives helper (disc-read) on /dev/sr0: it runs as discread (953) with no other group,
#      no capabilities and descriptors 0-3 only, Landlock on in the release's kernel, every refusal of confine-test; its
#      account of the DVD-Video the same as the host's from the image; chapter 2 with audio track 2 played as WebM (VP8,
#      Opus), the same bytes as the host's from the image (or, on another processor's code paths, the same length to 5%);
#      (step 4) with libdvdnav put in too: disc-read sr0 play-menu, the disc played by libdvdnav from its start under the same
#      confinement on the real drive (this DVD has no menu: its first-play program plays both titles and the stream ends), the
#      host's bytes or length to 5%;
#      (item 6) the reader's confine-test also has the drive's region set (DVD_AUTH's RPC form) refused on the real drive, and
#      says no DVD playback library is loaded; with this tree's rudolf-dvdcss given, its confine-test runs as root in the
#      release's system: the build's user (954), its own network, Landlock and filter on the release's kernel, every refusal;
#   f. File Explorer's eject (devplug eject sr0): unmounted, the tray open, the drive still there (never device/delete);
#   h. (Part 18, item 3) AutoPlay on the running desktop, through Chromium's DevTools port (cdp-eval; a test disc only): an
#      administrator is made and signed in, the data CD is put in again, and the page's own prompt is read (the disc's kind
#      told, the app that fits it offered), its app opened (File Explorer on the disc, read-only), then the DVD-Video's prompt
#      (Play the DVD), "Always do this" kept with the account, and the disc taken out.
# An audio CD cannot be made in QEMU (its CD drive reads only data images): the audio paths are the host test's
# (discs164_t.sh). Nothing copyrighted: both images are made by the workflow from nothing.
#   python3 discs164_q.py REL-DIR DATA.ISO DVD.ISO DRIVES-HELPER DISCOPEN [DISCREAD LIBDVDREAD [LIBDVDNAV [DVDCSS-BUILDER]]]   (SB_PARTS, QEMU and
#   QEMU_ACCEL as for t160; root. DVD.ISO from discmedia164.sh for g, which runs only when the reader and libdvdread are given;
#   its play-menu step only with libdvdnav)
import os, sys, time, re, json, subprocess, shutil, struct
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE); ISO = os.path.dirname(QT)
sys.path.insert(0, os.path.join(QT, 'sb')); sys.path.insert(0, QT); sys.path.insert(0, ISO)
import sbvm
from guest import Guest
from ser import Ser
REL, DATA, DVD, HELPER, DOPEN = [os.path.abspath(a) for a in sys.argv[1:6]]
DREAD, LIBDVD, LIBNAV, DCSS = ([os.path.abspath(a) for a in sys.argv[6:10]] + [None, None, None, None])[:4]
import hashlib
PARTS = os.environ.get('SB_PARTS', '/nonexistent'); MEM = int(os.environ.get('MEM', '3072'))
LOG = open('discs164.txt', 'w'); R = []
def out(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:900] if d != '' and not c else ''))
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
DMB = 3000; DRV = os.path.abspath('int164disc.img'); W = os.path.abspath('w164disc')
shutil.rmtree(W, ignore_errors=True); os.makedirs(W)

# a drive as Install here makes it: RUDOLFDATA (ext4) with the release in slot a (as formatusb163_t.py)
def make_drive(path):
    start = 2048
    with open(path, 'wb') as f: f.truncate((start + DMB * 2048 + 2048) * 512); f.seek(510); f.write(b'\x55\xAA')
    T = os.path.abspath('drive164disc.tree'); shutil.rmtree(T, ignore_errors=True)
    d = f'{T}/os/system/a'; os.makedirs(d); os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc')
    for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs', 'manifest.txt', 'manifest.sig'): shutil.copy(f'{REL}/{n}', f'{d}/{n}')
    open(f'{d}/RELEASE', 'w').write(f"serial {mv('serial')}\nversion {mv('version')}\nreleased {mv('released')}\nchromium {mv('chromium')}\nkernel {mv('kernel')}\nnotes test\n")
    open(f'{d}/complete', 'w').write('1\n'); open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
    subprocess.run(['chown', '-R', '1000:1000', f'{T}/home/rudolf'], check=True)
    D = path + '.data'; subprocess.run(['truncate', '-s', f'{DMB}M', D], check=True)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, D], check=True); shutil.rmtree(T)
    with open(path, 'r+b') as f:
        f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', start, DMB * 2048)); f.seek(start * 512)
        with open(D, 'rb') as x: shutil.copyfileobj(x, f)
    os.remove(D)
make_drive(DRV)

def boot():
    extra = ['-drive', f'file={DRV},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolf164disc',
             '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1',
             # (the DVD drive on q35's AHCI controller, its third port, empty)
             '-drive', 'if=none,id=cd,media=cdrom', '-device', 'ide-cd,drive=cd,bus=ide.2,id=cdrom0']
    vm = sbvm.VM('d164disc', PARTS, [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(30); end = time.time() + 900; up = False
    while time.time() < end:
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    return vm, g, up
def run(g, c, t=180):
    f = os.path.join(W, 'c164disc.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/c164disc.sh', '644')
    return g.sh('sh /tmp/c164disc.sh 2>&1', t)
def tray(vm):
    r = vm.q.cmd('query-block')
    for b in r.get('return', []):
        if b.get('qdev', '').endswith('cdrom0') or b.get('device') == 'cd': return b
    return {}
def rec(g):
    o = run(g, 'cat /run/rudolf/discs/sr0 2>/dev/null', 30)
    m = re.search(r'\{"t":"disc".*\}', o)
    try: return json.loads(m.group(0)) if m else {}
    except ValueError: return {}
def wait_kind(g, kinds, t=90):
    end = time.time() + t; j = {}
    while time.time() < end:
        j = rec(g)
        if j.get('kind') in kinds: return j
        time.sleep(3)
    return j
def cdp_up(g):
    """Chromium's DevTools port in the guest (cdp-eval): a boot says ready before Chromium has started"""
    try: return 'rc=0' in g.sh('busybox wget -q -O- http://127.0.0.1:9222/json/version 2>&1; echo rc=$?', 30)
    except OSError: return False
JSF = [0]
def js(g, expr, t=90):
    """an expression in the desktop page (cdp-eval takes it from a file: the serial line is shorter) and its value back"""
    f = os.path.join(W, 'p164%d.js' % JSF[0]); JSF[0] += 1; open(f, 'w').write(expr)
    g.put(f, '/tmp/p164.js', '644')
    o = run(g, 'cdp-eval "$(cat /tmp/p164.js)" 2>&1', t)
    m = re.search(r'\{"id":1.*\}', o)
    if not m: return ('ERR', o[-300:])
    r = json.loads(m.group(0)).get('result', {})
    if 'exceptionDetails' in r: return ('EXC', str(r['exceptionDetails'].get('exception', {}).get('description', ''))[:300])
    return r.get('result', {}).get('value')
def wait_js(g, expr, want, t=90):
    """until the page's answer is want (a value, or a function of it)"""
    end = time.time() + t; v = None
    while time.time() < end:
        v = js(g, expr, 60)
        if (want(v) if callable(want) else v == want): return v
        time.sleep(3)
    return v
PROMPT = "JSON.stringify((()=>{const o=document.querySelector('.dap164');if(!o)return null;return{w:o.querySelector('.dap-w').textContent,acts:[...o.querySelectorAll('.dap-a')].map(b=>b.textContent)}})())"
def prompt(g, t=90):
    v = wait_js(g, PROMPT, lambda x: isinstance(x, str) and x.startswith('{'), t)
    try: return json.loads(v) if isinstance(v, str) and v.startswith('{') else {}
    except ValueError: return {}
def put_iso(vm, f):
    # (force: the tray is locked by udev's 60-cdrom_id.rules while the drive is empty; a person would open it with the button)
    r = vm.q.cmd('blockdev-change-medium', id='cdrom0', filename=f, format='raw', force=True)
    if 'error' in r: r = vm.q.cmd('blockdev-change-medium', id='cdrom0', filename=f, format='raw')
    return r

vm = None
try:
    vm, g, up = boot()
    ok('the release starts (its own kernel, slot a)', up)
    if not up: raise SystemExit(1)
    o = run(g, 'cat /run/rudolf/devices 2>/dev/null; echo; ls /usr/lib/udev/cdrom_id /usr/lib/udev/rules.d/60-cdrom_id.rules /usr/lib/udev/rules.d/60-block.rules 2>&1', 60)
    out(o)
    ok("udev runs the devices (not mdev's fallback), with cdrom_id and its rules in the image", o.startswith('udev') and 'No such file' not in o, o)
    # this tree's devplug and udev rules in place of the release's (each said: the same or changed), udev told again
    LIBR = os.path.join(ISO, 'sys', 'root', 'usr', 'lib', 'rudolf'); RUL = os.path.join(ISO, 'sys', 'root', 'usr', 'lib', 'udev', 'rules.d', '90-rudolf.rules')
    for src, dst in ((os.path.join(LIBR, 'devplug'), '/usr/lib/rudolf/devplug'), (RUL, '/usr/lib/udev/rules.d/90-rudolf.rules')):
        n = os.path.basename(dst); g.put(src, f'/tmp/{n}.tree', '755' if n == 'devplug' else '644')
        # (the desktop's page takes /run/rudolf/events away as it reads them: devplug's events are also kept in events.t164 here,
        #  one line added to the guest's copy of event(), so the checks can read what was told)
        tee = f'sed -i \'s|^event() {{ echo "dev $1" >> $RUN/events; }}$|event() {{ echo "dev $1" >> $RUN/events; echo "dev $1" >> $RUN/events.t164; }}|\' /tmp/{n}.tree; grep -c events.t164 /tmp/{n}.tree; ' if n == 'devplug' else ''
        out(run(g, f"cmp -s /tmp/{n}.tree {dst} && s=same || s=changed; {tee}{{ {{ cp /tmp/{n}.tree {dst}.new && mv -f {dst}.new {dst}; }} 2>/dev/null || "
                   f"mount --bind /tmp/{n}.tree {dst}; }} && cmp -s /tmp/{n}.tree {dst} && echo \"this tree's {n}: $s\"", 60).strip())
    g.put(HELPER, '/tmp/drives.tree', '700'); g.put(DOPEN, '/tmp/discopen', '755')
    o = run(g, 'udevadm control --reload; udevadm trigger --action=add --sysname-match="sr[0-9]*"; udevadm settle --timeout=20; sleep 3; '
               'ls -ln /dev/sr0; cat /sys/block/sr0/events_poll_msecs /sys/module/block/parameters/events_dfl_poll_msecs; /usr/lib/rudolf/devplug discs', 120)
    out(o)
    m = re.search(r'^b\S+\s+\d+\s+(\d+)\s+(\d+)\s+11,\s*0', o, re.M)
    ok('a. /dev/sr0: the sr driver\'s block device (11, 0), root\'s and the cdrom group\'s (24), read and written by them only (0660)',
       m and m.group(1) == '0' and m.group(2) == '24' and re.search(r'^brw-rw----', o, re.M), o)
    pol = re.findall(r'^(-?\d+)$', o, re.M)
    ok('a. the kernel looks for a disc going in (the drive\'s own interval, or the kernel\'s default, is not off)',
       len(pol) >= 2 and (int(pol[0]) > 0 or (int(pol[0]) == -1 and int(pol[1]) > 0)), pol)
    jm = re.search(r'\{"ok":true,"drives".*\}', o)
    try: dl = json.loads(jm.group(0)) if jm else {}
    except ValueError: dl = {}
    ok('a. devplug discs (GET discs): the drive, QEMU\'s DVD drive, no disc, on a SATA port (AHCI), no reason to show',
       len(dl.get('drives', [])) == 1 and dl['drives'][0].get('dev') == 'sr0' and dl['drives'][0].get('kind') == 'none' and 'QEMU' in dl['drives'][0].get('model', '')
       and dl.get('why') == '' and any(p.get('device') == 'atapi' and p.get('driver') == 'ahci' for p in dl.get('ports', [])), dl or o)

    # b. a data CD
    run(g, ': > /run/rudolf/events.t164', 30)
    r = put_iso(vm, DATA); out('blockdev-change-medium (data):', r)
    j = wait_kind(g, ('data', 'dvd-video'))
    o = run(g, 'grep " /media/sr0 " /proc/mounts; cat /media/sr0/hello.txt /media/sr0/HELLO.TXT 2>/dev/null; echo; '
               'cat /run/rudolf/events.t164', 60)
    out(json.dumps(j)); out(o)
    ok('b. a data CD put in: told (kind data, its name DATADISC, ISO 9660), mounted read-only under /media/sr0, without programs, device files or set-user-ID',
       j.get('kind') == 'data' and j.get('label') == 'DATADISC' and j.get('path') == '/media/sr0' and re.search(r'/dev/sr0 /media/sr0 \S+ ro,[^ ]*nosuid,nodev,noexec', o), [j, o])
    ok('b. its file read from the disc', 'made in CI from nothing' in o, o)
    ok('b. the desktop told: a drive added (read-only) and the disc', '"a":"add","t":"drive","dev":"sr0"' in o and '"readonly":true' in o and '"a":"disc"' in o, o)

    # c. the drive's button: QEMU asks the system to open the locked tray
    run(g, ': > /run/rudolf/events.t164', 30)
    r = vm.q.cmd('eject', id='cdrom0', force=False); out('eject (the button, not forced):', r)
    end = time.time() + 60; tb = {}
    while time.time() < end:
        tb = tray(vm)
        if tb.get('tray_open'): break
        time.sleep(2)
    j = wait_kind(g, ('none',), 40)
    o = run(g, 'grep -c " /media/sr0 " /proc/mounts; ls -d /media/sr0 2>&1; cat /run/rudolf/events.t164; tail -5 /run/rudolf/udev-run.log 2>/dev/null', 60)
    out(json.dumps(tb)); out(o)
    ok('c. the drive\'s eject button: the system unmounted the disc and opened the tray (QEMU says it is open)', tb.get('tray_open') is True and re.match(r'\s*0\b', o), [tb, o])
    ok('c. ...told as an eject (never a remove), the record says no disc', '"a":"eject","t":"drive","dev":"sr0"' in o and '"a":"remove"' not in o and j.get('kind') == 'none', [j, o])

    # d. a DVD-Video
    r = put_iso(vm, DVD); out('blockdev-change-medium (DVD-Video):', r)
    j = wait_kind(g, ('dvd-video', 'data'))
    out(json.dumps(j))
    ok('d. a DVD-Video (FFmpeg\'s test pattern, dvdauthor): kind dvd-video, named HOMEMOVIE, mounted read-only', j.get('kind') == 'dvd-video' and j.get('label') == 'HOMEMOVIE' and j.get('path') == '/media/sr0', j)

    # e. the drives helper's disc-open (this tree's), asked as rudolfd asks it
    o = run(g, '/tmp/discopen /tmp/drives.tree sr0; /tmp/discopen /tmp/drives.tree sda; /tmp/discopen /tmp/drives.tree sr0 pipe', 60)
    out(o)
    sz = os.path.getsize(DVD) // 2048
    mt = re.search(r'^toc 1 1 (\d+)$', o, re.M); tr = re.search(r'^track 1 data 0 (\d+)$', o, re.M)
    ok('e. disc-open sr0: the drive handed over read-only (block device 11:0), its table of contents read through it: one data track, the image\'s length',
       'handed blk 11:0 read-only' in o and mt and tr and abs(int(mt.group(1)) - sz) <= 2, [o, sz])
    ok('e. ...sda (not a disc drive) and a pipe for an answer: refused, nothing handed', o.count('status 2') == 2 and o.count('handed none') == 2, o)

    # g. the confined reader on the real drive (Part 18, item 4)
    if DREAD and LIBDVD:
        env = dict(os.environ, RUDOLF_DISCREAD_TEST='1')
        rd = lambda *a: subprocess.run(['sh', '-c', 'exec "$0" "$@" 3<"$DVD164"', DREAD, *a], capture_output=True, env=dict(env, DVD164=DVD)).stdout
        hi = rd('info').decode().strip(); hp = rd('play-dvd', '1', '2', '2')
        out('host: info', hi[:300], '; play-dvd 1 2 2:', len(hp), 'bytes', hashlib.sha256(hp).hexdigest())
        g.put(DREAD, '/tmp/discread', '755'); g.put(LIBDVD, '/tmp/libdvdread.so.8', '644')
        if LIBNAV: g.put(LIBNAV, '/tmp/libdvdnav.so.4', '644')   # (step 4: this tree's reader links libdvdnav, so every check below needs it)
        o = run(g, 'L=/usr/lib/x86_64-linux-gnu; [ -e $L/libdvdread.so.8 ] && echo "libdvdread: the release has it" || { cp /tmp/libdvdread.so.8 $L/ && echo "libdvdread: put in"; }; '
                   '[ ! -e /tmp/libdvdnav.so.4 ] || [ -e $L/libdvdnav.so.4 ] && echo "libdvdnav: the release has it (or none given)" || { cp /tmp/libdvdnav.so.4 $L/ && echo "libdvdnav: put in"; }; '
                   '{ cp /tmp/discread /usr/lib/rudolf/rudolf-discread.new && mv -f /usr/lib/rudolf/rudolf-discread.new /usr/lib/rudolf/rudolf-discread; } && echo "reader: put in"; '
                   '/tmp/drives.tree disc-read sr0 confine-test; echo "rc=$?"', 120)
        out(o)
        refs = ['open /etc/passwd', 'open the drive by its name', 'make a file in /tmp', 'a network socket', 'a local socket', 'start a program', 'a new process',
                'signal another process', 'executable memory', 'open the tray', 'lock the tray', 'ptrace', 'mount',
                "set the drive's region (DVD_AUTH)", 'write a DVD structure']   # (item 6: on the real drive)
        ok('g. disc-read sr0 confine-test on the real drive: the reader runs as discread (953), no other group, no capabilities, descriptors 0-3 only, Landlock on, every refusal, the disc read',
           'user 953, group 953, other groups 0, capabilities none' in o and 'descriptors open: 4' in o and re.search(r'^landlock: on', o, re.M)
           and all(re.search(rf'^{re.escape(w)}: refused$', o, re.M) for w in refs) and 'read the disc: ok' in o and re.search(r'^confined$', o, re.M) and 'rc=0' in o, o)
        ok('g. ...no DVD playback library loaded (none built in this system)', re.search(r'^dvdcss: none$', o, re.M), o)
        if DCSS:   # (item 6: the build's confinement on the release's kernel)
            g.put(DCSS, '/tmp/rudolf-dvdcss', '755')
            o = run(g, '/tmp/rudolf-dvdcss confine-test; echo "rc=$?"; /tmp/rudolf-dvdcss status', 120)
            out(o)
            dref = ['connect to the internet', 'connect to this computer', "a local socket (rudolfd's, or any)", 'ptrace', 'read /etc/passwd',
                    "write the built library's folder", 'make a file in /tmp', 'read the persistent data', 'start another program', "start tar once the source is unpacked (busybox's, the release's shell too)", 'become root again',
                    'a program from memory (memfd_create)', 'a namespace of its own (clone with CLONE_NEWUSER)']
            ok('g. rudolf-dvdcss confine-test in the release\'s system: the build as its own user (954), every refusal, its own folder written',
               'user 954, group 954' in o and all(re.search(rf'^{re.escape(w)}: refused$', o, re.M) for w in dref) and 'write its own folder: ok' in o
               and re.search(r'^confined$', o, re.M) and 'rc=0' in o and '"installed":false' in o, o)
        o = run(g, '/tmp/drives.tree disc-read sr0 info; r=$?; echo; echo "rc=$r"', 120)
        out(o)
        m = re.search(r'^\{"ok".*\}$', o, re.M)
        ok('g. disc-read sr0 info: the DVD-Video read through the drive, the same account as the host\'s from the image', m and m.group(0) == hi and '"kind":"dvd-video"' in hi, [o, hi])
        o = run(g, '/tmp/drives.tree disc-read sr0 play-dvd 1 2 2 > /tmp/p164.webm; echo "rc=$?"; wc -c < /tmp/p164.webm; sha256sum /tmp/p164.webm; '
                   'head -c 1000 /tmp/p164.webm | tr -c "A-Z_0-9" "\\n" | grep -E "^(V_VP8|A_OPUS)"', 300)
        out(o)
        gs = re.search(r'^(\d+)$', o, re.M); gh = re.search(r'^([0-9a-f]{64}) ', o, re.M)
        same = gh and gh.group(1) == hashlib.sha256(hp).hexdigest()
        out('the stream from the drive', 'is' if same else 'is NOT', 'byte for byte the host\'s')
        ok('g. disc-read sr0 play-dvd 1 2 2: WebM of VP8 and Opus from the drive, the host\'s bytes (or its length to 5%)',
           'rc=0' in o and 'V_VP8' in o and 'A_OPUS' in o and gs and (same or abs(int(gs.group(1)) - len(hp)) <= len(hp) * 0.05), [o, len(hp)])
        if LIBNAV:   # (step 4: libdvdnav on the real drive, in the reader's confinement)
            hm = subprocess.run(['sh', '-c', 'exec "$0" play-menu 3<"$DVD164" </dev/null', DREAD], capture_output=True, env=dict(env, DVD164=DVD)).stdout
            o = run(g, 'timeout 60 /tmp/drives.tree disc-read sr0 play-menu </dev/null > /tmp/m164.webm; echo "rc=$?"; wc -c < /tmp/m164.webm; sha256sum /tmp/m164.webm; '
                       'head -c 1000 /tmp/m164.webm | tr -c "A-Z_0-9" "\\n" | grep -E "^(V_VP8|A_OPUS)"', 180)
            out(o)
            gs = re.search(r'^(\d+)$', o, re.M); gh = re.search(r'^([0-9a-f]{64}) ', o, re.M); same = gh and gh.group(1) == hashlib.sha256(hm).hexdigest()
            out('host: play-menu', len(hm), 'bytes; the stream from the drive', 'is' if same else 'is NOT', 'byte for byte the host\'s')
            ok('g. disc-read sr0 play-menu (libdvdnav, confined, on the drive): both titles played from the first-play program and the stream ended by itself, the host\'s bytes (or its length to 5%)',
               'rc=0' in o and 'V_VP8' in o and 'A_OPUS' in o and gs and len(hm) > 0 and (same or abs(int(gs.group(1)) - len(hm)) <= len(hm) * 0.05), [o, len(hm)])
        else: out('g. play-menu skipped: no libdvdnav given')
    else: out('g. skipped: no reader given')

    # f. File Explorer's eject
    run(g, ': > /run/rudolf/events.t164', 30)
    # (who has the drive open just before, said for the log: a "busy" eject is the kernel's answer to another holder)
    out(run(g, 'for f in /proc/[0-9]*/fd/*; do [ "$(readlink $f 2>/dev/null)" = /dev/sr0 ] && echo "sr0 held by $f ($(cat ${f%/fd/*}/comm 2>/dev/null))"; done; grep sr0 /proc/mounts; echo held-check-done', 60))
    o = run(g, '/usr/lib/rudolf/devplug eject sr0; echo rc=$?; sleep 2; grep -c " /media/sr0 " /proc/mounts; ls /sys/block/ | grep -c "^sr0$"; cat /run/rudolf/events.t164', 90)
    tb = tray(vm); out(o); out(json.dumps(tb))
    ok('f. File Explorer\'s eject (devplug eject sr0): unmounted, the tray open, the drive still there', 'rc=0' in o and re.search(r'rc=0\s+0\s+1\b', o) and tb.get('tray_open') is True, [o, tb])

    # h. AutoPlay on the running desktop (Part 18, item 3): the page's own prompt, through the DevTools port
    end = time.time() + 420; up2 = False
    while time.time() < end:
        if cdp_up(g): up2 = True; break
        time.sleep(5)
    out('the desktop\'s DevTools port:', 'up' if up2 else 'not up')
    js(g, "(()=>{const o=document.getElementById('oobe');o&&o.remove();try{svj('bd95setup',1)}catch(e){}};return 1})()")
    pf = wait_js(g, "typeof acctNew=='function'&&typeof userLogin=='function'&&typeof discAuto=='function'", True, 300); out('the page\'s functions:', pf)
    # (the guest runs the newest beta's own page: AutoPlay (Part 18, item 3) is in it from the first 1.6.4 beta. Until then its
    #  cases cannot run, and are said to be skipped, by name, never passed; the page's own AutoPlay is tested in disc164ap_t.js)
    if pf is not True:
        for n in ('a data CD put in while the desktop runs: AutoPlay names the disc and its kind, and offers File Explorer for it',
                  '...and File Explorer opens on the disc, read-only, with its file listed', 'a DVD-Video put in: AutoPlay names it and offers Play the DVD (the Media Player)',
                  '...its Play the DVD opens the Media Player on the disc, and "Always do this" keeps the choice with the account'):
            out('SKIP h. ' + n + " - the release's page has no AutoPlay (discAuto) yet: it comes with the first 1.6.4 beta")
        put_iso(vm, DVD); time.sleep(15)   # (the last case reads the DVD on the drive)
    else:
        out('account:', js(g, "(async()=>{ACCTS.length=0;const b=await acctNew('boss','b1','admin');ACCTS.push(b);saveUser();return b.id})()", 300))
        out('sign-in:', js(g, "(async()=>{try{if(window.__si=='wait')return 'already';window.__si='wait';const a=ACCTS[0];if(!(await pwCheck(a,'b1'))){__si='bad';return 'bad'}"
                              "if(USER)userLogout();const L=document.getElementById('login');USER=a;await userLogin(a,'b1');lastInput=Date.now();if(L)L.style.display='none';__si='in';return 'in'}catch(e){__si='error';return 'error '+e.message}})()", 300))
        out('signed in:', wait_js(g, "(USER&&USER.n)||''", lambda x: x == 'boss', 300))
        # the data CD again, with the desktop watching: its prompt, its kind, and the app that fits it
        run(g, ': > /run/rudolf/events.t164', 30)
        r = put_iso(vm, DATA); out('blockdev-change-medium (data, the desktop watching):', r)
        pr = prompt(g, 150); out('prompt (data CD):', json.dumps(pr))
        ok('h. a data CD put in while the desktop runs: AutoPlay names the disc and its kind, and offers File Explorer for it',
           pr.get('w', '').startswith('“DATADISC” is ') and any('File Explorer' in a for a in pr.get('acts') or []), pr)
        acted = js(g, "(()=>{const o=document.querySelector('.dap164');if(!o)return 'no prompt';const b=[...o.querySelectorAll('.dap-a')].find(x=>/File Explorer/.test(x.textContent));if(!b)return 'no button';b.click();return 'clicked'})()", 60)
        out('its app:', acted)
        fe = js(g, "JSON.stringify((()=>{const W=wins.find(w=>w.app=='explorer');if(!W)return null;return{tab:[...W.body.querySelectorAll('.xtab span')].map(s=>s.textContent),rows:[...W.body.querySelectorAll('tr[data-k]')].map(t=>t.textContent.trim()),"
                   "bar:[...W.body.querySelectorAll('.xrb button')].filter(x=>x.style.display!='none').map(x=>x.textContent)}})())", 90)
        try: few = json.loads(fe) if isinstance(fe, str) and fe.startswith('{') else {}
        except ValueError: few = {}
        out('File Explorer:', json.dumps(few))
        ok('h. ...and File Explorer opens on the disc, read-only, with its file listed', acted == 'clicked' and 'DATADISC' in str(few.get('tab'))
           and any('hello.txt' in x for x in few.get('rows') or []) and any('Copy selected into Rudolf OS' in b for b in few.get('bar') or [])
           and not any(k in ' '.join(few.get('bar') or []) for k in ('Upload', 'New folder', 'Delete')), few)
        # the DVD-Video: its prompt, Play the DVD, and "Always do this" kept with the account
        r = put_iso(vm, DVD); out('blockdev-change-medium (DVD-Video, the desktop watching):', r)
        pr2 = prompt(g, 150); out('prompt (DVD-Video):', json.dumps(pr2))
        ok('h. a DVD-Video put in: AutoPlay names it and offers Play the DVD (the Media Player)', pr2.get('w', '').startswith('“HOMEMOVIE” is ') and 'Play the DVD' in (pr2.get('acts') or []), pr2)
        kept = js(g, "(()=>{const o=document.querySelector('.dap164');if(!o)return 'no prompt';o.querySelector('.dap-c').checked=true;const b=[...o.querySelectorAll('.dap-a')].find(x=>x.textContent=='Play the DVD');if(!b)return 'no button';b.click();return JSON.stringify(S.autoplay||{})})()", 60)
        out('"Always do this" + Play the DVD:', kept)
        mp = wait_js(g, "(()=>{const W=wins.find(w=>w.body&&w.body.querySelector('.mp-dlist'));return W?W.body.querySelector('.mp-dlist').innerText:''})()",
                     lambda x: isinstance(x, str) and '(sr0)' in x, 120)
        out('the Media Player:', str(mp)[:200])
        ok('h. ...its Play the DVD opens the Media Player on the disc, and "Always do this" keeps the choice with the account',
           kept == '{"dvd-video":"play"}' and isinstance(mp, str) and '(sr0)' in mp, [kept, mp])
    o = run(g, '/tmp/drives.tree disc-read sr0 info; echo rc=$?', 120)
    ok('h. ...and the disc still reads on the drive after AutoPlay opened it (never a silent failure)', '"kind":"dvd-video"' in o and 'rc=0' in o, o[:300])
finally:
    try: vm and vm.stop()
    except Exception: pass
    try: os.remove(DRV)
    except OSError: pass
    shutil.rmtree(W, ignore_errors=True)
out(f'{sum(R)}/{len(R)} passed')
sys.exit(0 if R and all(R) else 1)
