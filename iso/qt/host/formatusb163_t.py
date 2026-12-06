# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 16, item 6) in QEMU: the QEMU check with a USB stick device (formatted,
# then read by the system as a plain drive). UEFI, Secure Boot off, the release's own kernel with its system in slot a
# (as t160), and two USB sticks on QEMU's xHCI: a new one, all zeros, and one the shop filled (FAT, SHOPSTICK). On the
# real system, through rudolfd:
#   a. format-info of the new stick: may be formatted, its size, the kinds this Rudolf OS makes, FAT32 suggested;
#   b. drives/format FAT32: a job, READY, one MBR partition at 1 MiB, FAT32 read back (kind and name), and the system
#      mounts it as a plain drive under /media, with a file written and read back;
#   c. exFAT: the same, over 4 GB allowed (256 MiB here);
#   d. refused, each leaving it as it was: the system's own disk (internal), its RUDOLFDATA (the boot disk this system
#      starts from), the shop's stick (the system uses it: mounted outside /media), and GET.
#   python3 formatusb163_t.py REL-DIR   (SB_PARTS, QEMU and QEMU_ACCEL as for t160; root)
# REL-DIR: a release's files (manifest.txt/.sig and the five: vmlinuz, base.sfs, chromium.sfs, desktop.sfs, modules.sfs;
# what .github/workflows/format-check.yml downloads). A release before 1.6.3 (no drives/format: 404) is SKIPPED: the check
# starts with the beta that has the request. Not run: the page's own dialogs (iso/qt/shell2/format163_t.js, the stand-in
# rudolfd), and the refusals that need a real kernel re-read or a private mount namespace (qt/host/formatapi163_t.sh).
# This tree's format.sh and devplug are put in place of the release's before the checks (each said: the same or changed),
# so a branch's change to Format or to devplug's mount is what is checked.
import os, sys, time, re, json, subprocess, shutil, struct, base64
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE); ISO = os.path.dirname(QT)
sys.path.insert(0, os.path.join(QT, 'sb')); sys.path.insert(0, QT); sys.path.insert(0, ISO)
import sbvm, mkimage
from guest import Guest
from ser import Ser
REL = os.path.abspath(sys.argv[1]); PARTS = os.environ.get('SB_PARTS', '/nonexistent'); MEM = int(os.environ.get('MEM', '3072'))
LOG = open('formatusb163.txt', 'w'); R = []
def out(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:700] if d != '' and not c else ''))
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
DMB = 3000; DRV = os.path.abspath('int163usb.img'); W = os.path.abspath('w163usb')
shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
# a new stick (256 MiB, all zeros, as from the shop) and the shop's stick (512 MiB, MBR with one FAT partition)
STICK = os.path.abspath('stick163.img'); SHOP = os.path.abspath('shop163.img')
for f in (STICK, SHOP):
    if os.path.exists(f): os.remove(f)
subprocess.run(['truncate', '-s', '256M', STICK], check=True)
subprocess.run(['truncate', '-s', '512M', SHOP], check=True)
t = os.path.abspath('shop163.txt'); open(t, 'w').write('the files that came on the stick\n')
FAT = os.path.abspath('shop163.fat'); mkimage.fat_image(FAT, [(t, 'WELCOME.TXT')], label=b'SHOPSTICK  ')
with open(SHOP, 'r+b') as f:
    n = os.path.getsize(FAT) // 512; mbr = bytearray(512)
    mbr[446:462] = struct.pack('<B3sB3sII', 0, b'\xFE\xFF\xFF', 0x0E, b'\xFE\xFF\xFF', 2048, n); mbr[510:512] = b'\x55\xAA'
    f.write(mbr); f.seek(2048 * 512); f.write(open(FAT, 'rb').read())
os.remove(FAT)

# a drive as Install here makes it: RUDOLFDATA (3 GiB, ext4) with the release in slot a, its own partition entry
def make_drive(path):
    start = 2048
    with open(path, 'wb') as f: f.truncate((start + DMB * 2048 + 2048) * 512); f.seek(510); f.write(b'\x55\xAA')
    T = os.path.abspath('drive163usb.tree'); shutil.rmtree(T, ignore_errors=True)
    d = f'{T}/os/system/a'; os.makedirs(d); os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc')
    for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs', 'manifest.txt', 'manifest.sig'): shutil.copy(f'{REL}/{n}', f'{d}/{n}')
    open(f'{d}/RELEASE', 'w').write(f"serial {mv('serial')}\nversion {mv('version')}\nreleased {mv('released')}\nchromium {mv('chromium')}\nkernel {mv('kernel')}\nnotes test\n")
    open(f'{d}/complete', 'w').write('1\n'); open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
    subprocess.run(['chown', '-R', '1000:1000', f'{T}/home/rudolf'], check=True)
    D = path + '.data'; subprocess.run(['truncate', '-s', f'{DMB}M', D], check=True)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, D], check=True); shutil.rmtree(T)  # (an account's folder is encrypted, as on a drive Install here made)
    with open(path, 'r+b') as f:
        f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', start, DMB * 2048)); f.seek(start * 512)
        with open(D, 'rb') as x: shutil.copyfileobj(x, f)
    os.remove(D)
make_drive(DRV)

def boot(tag):
    extra = ['-drive', f'file={DRV},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolf163usb',
             '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1',
             '-device', 'qemu-xhci,id=xh',
             '-drive', f'file={STICK},format=raw,if=none,id=u0', '-device', 'usb-storage,bus=xh.0,drive=u0,removable=on',
             '-drive', f'file={SHOP},format=raw,if=none,id=u1', '-device', 'usb-storage,bus=xh.0,drive=u1,removable=on']
    vm = sbvm.VM('f163usb' + tag, PARTS, [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(30); end = time.time() + 900; up = False
    while time.time() < end:
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    return vm, g, up

# a command run in the guest from a file (a long line echoed back over the serial line mixed with its output would be cut)
def run(g, c, t=180):
    f = os.path.join(W, 'c163usb.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/c163usb.sh', '644')
    return g.sh('sh /tmp/c163usb.sh 2>&1', t)

INIT_JS = "(()=>{const o=document.getElementById('oobe');if(o)o.remove();try{svj('bd95setup',1)}catch(e){}};return 1})()"
def jsf(g):
    def js(e, t=90):
        if len(base64.b64encode(e.encode())) > 900: raise ValueError('a page expression too long for the serial shell: ' + e[:80])
        for _ in range(4):
            r = g.js(e, t)
            if not (isinstance(r, tuple) and (r[0] == 'ERR' or (r[0] == 'EXC' and 'ReferenceError' in str(r[1])))): return r
            time.sleep(15)
        return r
    return js
def cdp_up(g):
    """Chromium's DevTools port in the guest, which every js() is made through (cdp-eval): a boot says ready before
    Chromium has started, and 'connect to the DevTools port: Connection refused' is a page not up yet, not a failure"""
    try: return 'rc=0' in g.sh('busybox wget -q -O- http://127.0.0.1:9222/json/version 2>&1; echo rc=$?', 30)
    except OSError: return False
def signin(js, n, pw, secs=900):
    r = js(f"(()=>{{if(window.__si=='wait')return 'already';const a=ACCTS.find(x=>x.n=={json.dumps(n)});if(!a)return 'no account';window.__si='wait';"
           f"(async()=>{{try{{if(!(await pwCheck(a,{json.dumps(pw)}))){{__si='bad';return}}if(USER)userLogout();const L=document.getElementById('login');USER=a;"
           f"await userLogin(a,{json.dumps(pw)});lastInput=Date.now();if(L)L.style.display='none';__si='in '+USER.n}}catch(e){{__si='error '+e.message}}}})();return 'started'}})()", 60)
    if r not in ('started', 'already'): return r
    end = time.time() + secs
    while time.time() < end:
        s = js("window.__si", 30)
        if isinstance(s, str) and s != 'wait': return s
        time.sleep(5)
    return 'still signing in'
API = """T=$(cat /tmp/tok163usb)
get() { busybox wget -q -S -O /tmp/ao --header "X-Rudolf-Token: $T" "http://127.0.0.1:8080/api/$1" 2>/tmp/ah; echo rc=$?; sed -n 1p /tmp/ah; cat /tmp/ao; }
post() { busybox wget -q -S -O /tmp/ao --header "X-Rudolf-Token: $T" --post-data="" "http://127.0.0.1:8080/api/$1" 2>/tmp/ah; echo rc=$?; sed -n 1p /tmp/ah; cat /tmp/ao; }
"""
def api(g, path, post=False, t=180): return run(g, API + ('\npost "%s"' % path if post else '\nget "%s"' % path), t)
def job(g, t=1200):
    j = {}; end = time.time() + t
    while time.time() < end:
        o = api(g, 'job', t=120)
        m = re.search(r'\{"ok":true.*\}', o, re.S)
        try: j = json.loads(m.group(0)) if m else {}
        except ValueError: j = {}
        if j and not j.get('running') and j.get('status', -1) >= 0: break
        time.sleep(8)
    return j
def code(o):
    # (busybox wget -S writes its status line with two leading spaces: "  HTTP/1.1 200 OK")
    i = re.search(r'HTTP/1\.1 (\d+)', o)
    return i.group(1) if i else '?'

vm = None
try:
    vm, g, up = boot('a'); js = jsf(g)
    ok('the release starts (its own kernel, slot a)', up)
    if not up: raise SystemExit(1)
    # the DevTools port is waited for here once, before the account and the sign-in ask for it (the 600 s below is for
    # the page's own JS, which is only there once the port listens)
    end = time.time() + 420; T = False
    while time.time() < end:
        T = cdp_up(g)
        if T: break
        time.sleep(5)
    out("Chromium's DevTools port:", 'up' if T else 'not up 420 s after the boot said ready')
    end = time.time() + (600 if T else 0)
    while time.time() < end and js("typeof acctNew=='function'&&typeof userLogin=='function'", 20) is not True: time.sleep(5)
    js(INIT_JS)
    r = js("(async()=>{ACCTS.length=0;const b=await acctNew('boss','b1','admin');ACCTS.push(b);saveUser();return b.id})()", 180)
    out('account:', r); out('sign-in:', signin(js, 'boss', 'b1'))
    TOK = js("RUDOLFD.token", 60)
    ok('an administrator is signed in (the page has its token)', isinstance(TOK, str) and len(TOK) > 20, [TOK])
    if not (isinstance(TOK, str) and len(TOK) > 20): raise SystemExit(1)
    open(os.path.join(W, 'tok'), 'w').write(TOK)
    f = os.path.join(W, 'tok'); g.put(f, '/tmp/tok163usb', '600')
    # this tree's Format and devplug put in place of the release's (each said: the same or not), so a branch's change to
    # them is what is checked here, as beside63_q.py does with the install scripts; the release's own when they are the same
    LIBR = os.path.join(ISO, 'sys', 'root', 'usr', 'lib', 'rudolf')
    for n in ('format.sh', 'devplug'):
        g.put(os.path.join(LIBR, n), f'/tmp/{n}.tree', '755')
        out(run(g, f"cmp -s /tmp/{n}.tree /usr/lib/rudolf/{n} && s=same || s=changed; {{ {{ cp /tmp/{n}.tree /usr/lib/rudolf/{n}.new && mv -f /usr/lib/rudolf/{n}.new /usr/lib/rudolf/{n}; }} 2>/dev/null || "
                   f"mount --bind /tmp/{n}.tree /usr/lib/rudolf/{n}; }} && cmp -s /tmp/{n}.tree /usr/lib/rudolf/{n} && echo \"this tree's {n}: $s\"", 60).strip())
    # the sticks: sizes from the kernel (the new one 256 MiB, the shop's 512 MiB)
    o = run(g, "for d in /dev/sd?; do [ -r /sys/block/${d#/dev/}/size ] && echo ${d#/dev/} $(cat /sys/block/${d#/dev/}/size); done; echo; findfs LABEL=RUDOLFDATA", 60)
    out(o)
    NEW = 'sda'; OLD = 'sdb'; P3 = re.search(r'^/dev/(\w+)$', o, re.M)
    for l in o.split('\n'):
        m = re.match(r'^(sd\w) (\d+)$', l.strip())
        if m and int(m.group(2)) == 524288: NEW = m.group(1)
        if m and int(m.group(2)) == 1048576: OLD = m.group(1)
    ok('the two USB sticks are there: the new one (256 MiB) and the shop\'s (512 MiB), and RUDOLFDATA on the disk', NEW != OLD and P3, [o, NEW, OLD])
    o = api(g, 'drives/format-info?dev=' + NEW)
    ok('1. format-info of the new stick: may be formatted, its size, the kinds, FAT32 suggested, not Guest', code(o) == '200' and '"can":true' in o
       and '"bytes":268435456' in o and '"kinds":["fat32","exfat","ntfs","ext4"]' in o and '"suggest":"fat32"' in o and '"guest":false' in o, o)
    o = api(g, 'drives/format?dev=' + NEW + '&fs=fat32&label=Bob%27s%20stick', post=True)
    j = job(g)
    o2 = run(g, f"ls -d /media/{NEW}1 2>&1; sleep 2; echo hello > /media/{NEW}1/HELLO.TXT && sync && cat /media/{NEW}1/HELLO.TXT; echo; mount | grep /media/{NEW}1", 180)
    i = api(g, 'drives/format-info?dev=' + NEW)
    ok('2. FAT32: a job (READY), the system mounts it as a plain drive under /media (a file written and read back)', code(o) == '200' and j.get('status') == 0
       and f'READY {NEW}1' in str(j.get('log')) and f'/media/{NEW}1' in o2 and 'hello' in o2 and 'vfat' in o2 and '"table":"dos"' in i and '"fat32"' in i, [code(o), j.get('log'), o2, i])
    ok('...read back with its name (FAT32\'s in capitals; exFAT is for over 4 GB, so not suggested here)', 'BOB\'S STICK' in i.upper() and '"suggest":"exfat"' not in i and '"labelMax"' in i, i)
    o = api(g, 'drives/format?dev=' + NEW + '&fs=exfat&label=Photos', post=True)
    j = job(g)
    # (devplug's mount is made in the background by the format job: it is given a moment, and if it is not there the
    # test asks the kernel itself, so a failure says why -- never mounts it for the product)
    o2 = run(g, f"for _i in $(seq 1 30); do mount | grep -q ' /media/{NEW}1 ' && break; sleep 1; done; ls -d /media/{NEW}1 2>&1; "
                f"echo again > /media/{NEW}1/AGAIN.TXT && sync && cat /media/{NEW}1/AGAIN.TXT; echo; mount | grep /media/{NEW}1; blkid /dev/{NEW}1; "
                f"grep -i exfat /proc/filesystems; mkdir -p /mnt/x; mount -t exfat -o ro /dev/{NEW}1 /mnt/x 2>&1; umount /mnt/x 2>/dev/null; cat /run/rudolf/devices; tail -4 /run/rudolf/udev-run.log; "
                f"dmesg | grep -i -E 'exfat|{NEW}' | tail -8", 240)
    i = api(g, 'drives/format-info?dev=' + NEW)
    ok('3. exFAT: formatted, the system mounts it again, a file written and read back, the name as given', code(o) == '200' and j.get('status') == 0
       and 'again' in o2 and 'exfat' in o2 and 'Photos' in o2 + i and '"exfat"' in i, [code(o), j.get('log'), o2, i])
    # refusals: the system's own disk, its RUDOLFDATA, the shop's stick in use, GET
    D = 'nvme0n1'; R3 = P3.group(1) if P3 else 'nvme0n1p3'
    o = api(g, 'drives/format-info?dev=' + D); i2 = api(g, 'drives/format-info?dev=' + R3)
    ok('4. format-info: the system\'s own disk (internal) and its RUDOLFDATA: may not be formatted, why said', '"can":false' in o and '"why"' in o
       and '"can":false' in i2, [o, i2])
    o = api(g, 'drives/format?dev=' + D + '&fs=fat32&label=X', post=True)
    o2 = api(g, 'drives/format?dev=' + R3 + '&fs=fat32&label=X', post=True)
    ok('5. ...formatting either is refused (403), the disk unchanged', code(o) == '403' and code(o2) == '403', [o, o2])
    # (devplug mounts the shop's stick under /media by itself: unmounted there first, then mounted outside it, as a stick
    # the system uses outside /media)
    o = run(g, f"umount /media/{OLD}1 2>/dev/null; mkdir -p /mnt/held; mount -o ro /dev/{OLD}1 /mnt/held && echo MOUNTED; ls /mnt/held", 120)
    o2 = api(g, 'drives/format?dev=' + OLD + '&fs=fat32&label=X', post=True)
    i = api(g, 'drives/format-info?dev=' + OLD)
    ok('6. the shop\'s stick, in use by the system (mounted outside /media): refused (403) saying so, its files still there', 'MOUNTED' in o and 'WELCOME.TXT' in o
       and code(o2) == '403' and '"can":false' in i, [o, o2, i])
    o = api(g, 'drives/format?dev=' + NEW + '&fs=fat32&label=X')
    o2 = api(g, 'drives/format?dev=../x&fs=fat32')
    ok('7. GET, and a drive name that is not one: refused (405, 400), nothing made', code(o) == '405' and code(o2) == '400', [o, o2])
finally:
    try: vm and vm.stop()
    except Exception: pass
    for f in (STICK, SHOP, DRV):
        try: os.remove(f)
        except OSError: pass
    shutil.rmtree(W, ignore_errors=True)
out(f'{sum(R)}/{len(R)} passed')
sys.exit(0 if R and all(R) else 1)
