# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 3, item 0): the fingerprint checklist end to end on a release in QEMU, before
# the owner's real reader (item 1). The guest's libfprint is given its own virtual reader ("virtual_image") by the fprint
# helper's test-only start option (rudolf-fprint.c vr_*: only when the kernel's command line has rudolf.test.vfinger=1,
# Secure Boot is off and QEMU's virtio-serial port org.rudolfos.vfinger is there); made-up fingerprints
# (iso/qt/host/fixtures/vfinger.py: drawn from a number, never anyone's finger) go from here over that port, one picture a
# scan. The newest beta (or a release by its serial), installed (slot a on an NVMe drive with RUDOLFDATA, UEFI with Secure
# Boot off), a test account "boss" (an administrator), on the three engines in turn, the computer restarted between them.
#   0. the release starts (Chromium mode); this tree's fprint helper (and page and rudolfd when given) put in place
#   0c. the start option refused: the command line without it (a copy bound over /proc/cmdline), the port hidden; on with both
#   1. rudolfd's fp/status: libfprint's virtual reader; System health says the test's reader is on
#   2. Chromium mode, User Settings › Sign-in options › Fingerprints › Add a fingerprint: the password, a finger chosen, the
#      reader's scans one picture each: added; its print root's only (0600)
#   3. the lock screen: "Or put your finger on the reader"; the finger: unlocked
#   4. the page's administrator prompt: the finger answers it (its one-time answer, "fp:"), which rudolfd takes once (fresh/grant)
#   5. five fingers not recognised on the lock screen (each said with the tries left), then the password is needed: typed,
#      unlocked, and the count starts again
#   6. Guest: offered no finger (rudolfd refuses it)
#   7. signed out: the prints cannot be read, even by root (their names and contents encrypted), and a finger is refused
#   8. restarted on Native: before signing in, no finger (the password first after a restart); its sign-in screen with the
#      password; its lock screen: a wrong finger said, the right one unlocks; Settings (the native program) › Security ›
#      "Ask again before system changes" turned off: the native app's own administrator prompt (#750) answered by the
#      finger; Settings › Users › Add a fingerprint (its window of one action): a second finger added
#   9. restarted on Lite (the page in WebKit): before signing in, no finger; signed in with the password; locked when idle
#      (Lock after 1 minute idle, set for this check); the finger added on Native unlocks it (the screen as before the lock)
#   python3 fprintq164_q.py REL-DIR    (root; SB_PARTS, QEMU (a tree with build/qemu-system-x86_64 and pc-bios), QEMU_ACCEL)
#   FPQ_FIX=DIR: DIR/fprint (needed: this tree's helper, built as the release builds it), and DIR/index.html, DIR/rudolfd
#   when there. FPQ_STEPS=chromium,native,lite (default all three)
import os, sys, time, re, subprocess, shutil, struct, json
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, QT)
import sbvm
from guest import Guest
from ser import Ser
REL = os.path.abspath(sys.argv[1]); PARTS = os.environ.get('SB_PARTS', '/nonexistent'); FIX = os.environ.get('FPQ_FIX', '')
STEPS = os.environ.get('FPQ_STEPS', 'chromium,native,lite').split(',')
VFINGER = os.path.join(QT, 'host', 'fixtures', 'vfinger.py')
LOG = open('fprintq164.txt', 'w'); R = []; T0 = time.time()
ANSI = re.compile(r'\x1b\[[0-9;?]*[A-Za-z]|[\x00-\x08\x0b-\x1f\x7f]')
def out(*a):
    s = ' '.join(str(x) for x in a); s = re.sub(r'[ \t]{3,}', '  ', ANSI.sub('', s)); s = f'[{int(time.time() - T0):5d}s] ' + s; print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:1800] if d != '' and not c else ''))
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
DMB = 3000; DRV = os.path.abspath('fprintq.img'); MEM = int(os.environ.get('MEM', '4096')); W = os.path.abspath('w164fp')
shutil.rmtree(W, ignore_errors=True); os.makedirs(W); os.chmod(W, 0o700)
VF = os.path.join(W, 'vf.sock')   # (QEMU's end of the port: what is written here reaches the guest's org.rudolfos.vfinger)
MARK = '/run/rudolf/fprint/vreader'
out('release', mv('serial'), mv('version'))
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
FD = os.path.join(W, 'fix'); os.makedirs(FD)
if FIX:
    for n in os.listdir(FIX):
        p = f'{FIX}/{n}'
        (shutil.copytree if os.path.isdir(p) else shutil.copy)(p, f'{FD}/{n}')
if os.path.isfile(os.path.join(FD, 'index.html')) and not os.path.isdir(os.path.join(FD, 'a')):
    shutil.copytree(os.path.join(QT, '..', 'www', 'a'), os.path.join(FD, 'a'))
FIXIMG = os.path.abspath('fprintqfix.img'); subprocess.run(['truncate', '-s', '96M', FIXIMG], check=True)
subprocess.run(['mkfs.ext4', '-q', '-F', '-L', 'FPQFIX', '-d', FD, FIXIMG], check=True)

def boot(tag):
    extra = ['-drive', f'file={DRV},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolf164',
             '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1 rudolf.test.vfinger=1',
             '-drive', f'file={FIXIMG},format=raw,if=none,id=fx,readonly=on', '-device', 'nvme,drive=fx,serial=fpqfix',
             '-device', 'virtio-serial-pci,id=vs', '-chardev', f'socket,id=vfc,path={VF},server=on,wait=off',
             '-device', 'virtserialport,bus=vs.0,chardev=vfc,name=org.rudolfos.vfinger']
    vm = sbvm.VM('fprintq' + tag, PARTS, [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(30); end = time.time() + 900; up = False
    while time.time() < end:
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    return vm, g, up
def run(g, c, t=60, show=True):
    f = os.path.join(W, 'c.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/c164f.sh', '644')
    o = g.sh('sh /tmp/c164f.sh 2>&1', t)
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
def wait_for(f, secs, every=2):
    """f() until it is True (a JS expression's answer, or any test), up to secs"""
    end = time.time() + secs; r = None
    while time.time() < end:
        r = f()
        if r is True: return True
        time.sleep(every)
    return r
TOK = "$(busybox wget -q -O- http://127.0.0.1:8080/ | grep -o 'token\"*:\"[0-9a-f]*' | grep -o '[0-9a-f]*$\')"
def api(sh, p, body=None):
    if body is not None:
        q = json.dumps(body).replace("'", "'\\''")   # (no newline after it: rudolfd's lsync takes a body that ends in its "}")
        return sh(f"printf '%s' '{q}' > /tmp/b164.json; busybox wget -S -q -O- --header \"X-Rudolf-Token: {TOK}\" --post-file=/tmp/b164.json http://127.0.0.1:8080/api/{p} 2>&1; rm -f /tmp/b164.json", 90, False)
    return sh(f"busybox wget -S -q -O- --header \"X-Rudolf-Token: {TOK}\" http://127.0.0.1:8080/api/{p} 2>&1", 60, False)
def jparse(o):
    try: return json.loads(o[o.index('{'):o.rindex('}') + 1])
    except Exception: return {'raw': o[-400:]}

# ---- the pictures: one at a time, each sent only once the helper's relay is there for it (rudolf-fprint.c vr_pump: RUN/vreader
#      "ready N PID", N taken so far by the helper PID; what waits in the port when a helper opens it is thrown away)
def mark(sh):
    m = re.search(r'ready (\d+) (\d+)', sh(f"cat {MARK} 2>/dev/null", 20, False)); return (int(m.group(1)), int(m.group(2))) if m else None
def unmark(sh): sh(f"rm -f {MARK}", 20, False)
def finger(sh, seed, newer=None, secs=150):
    """the picture SEED sent once a relay is ready (one other than the helper `newer` when given: a request that ended with the
    last picture is followed by a new one), then waited for until it is taken; the relay's state after it, or None"""
    end = time.time() + secs; m = None
    while time.time() < end:
        m = mark(sh)
        if m and (newer is None or m[1] != newer): break
        m = None; time.sleep(1.5)
    if not m: out('no relay ready for the picture', seed); return None
    subprocess.Popen([sys.executable, VFINGER, VF, str(seed), '1', '0.6'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    while time.time() < end:
        n = mark(sh)
        if n and n != m: return n
        time.sleep(1)
    out('the picture', seed, 'was not taken (relay', m, ')'); return None

# put in place: this tree's fprint helper (and page and rudolfd when given); the desktop started again so it loads them
SETUP = ("FX=; for d in /dev/nvme*n1; do blkid $d 2>/dev/null | grep -q FPQFIX && FX=$d; done; echo fix=$FX; mkdir -p /tmp/fx; mountpoint -q /tmp/fx || mount -o ro $FX /tmp/fx; ls /tmp/fx; "
         "X=/run/fpq; mkdir -p $X; mountpoint -q $X || mount -t tmpfs -o exec,mode=755 none $X; "
         "cp /tmp/fx/fprint $X/fprint && chmod 755 $X/fprint && mount --bind $X/fprint /usr/lib/rudolf/root/fprint && echo helper ours; "
         "WWW=/usr/share/rudolf/www; [ -f /persist/os/current/index.html ] && WWW=/persist/os/current; "
         "if [ -f /tmp/fx/index.html ]; then cp /tmp/fx/index.html /tmp/page.html && chmod 644 /tmp/page.html && mount --bind /tmp/page.html $WWW/index.html && echo page; [ -d /tmp/fx/a ] && { mkdir -p /tmp/wa && cp -a $WWW/a/. /tmp/wa/ 2>/dev/null; cp /tmp/fx/a/* /tmp/wa/ && mount --bind /tmp/wa $WWW/a; }; fi; "
         "if [ -x /tmp/fx/rudolfd ]; then cp /tmp/fx/rudolfd $X/rudolfd; chmod 755 $X/rudolfd; B=$(command -v rudolfd || echo /usr/bin/rudolfd); mount --bind $X/rudolfd $B; "
         "rp() { { pgrep -x rudolfd; pgrep -f '^/usr/bin/rudolfd'; pgrep -f '^rudolfd'; } | sort -u | tr '\\n' ' '; }; "
         "for t in 1 2 3; do P=$(rp); [ -n \"$P\" ] && kill $P; sleep 2; P=$(rp); [ -n \"$P\" ] && kill -9 $P; sleep 1; "
         "[ -n \"$(rp)\" ] || { setsid $B >> /run/rudolf/rudolfd.log 2>&1 < /dev/null & }; sleep 4; "
         f"busybox wget -q -O- --header \"X-Rudolf-Token: {TOK}\" 'http://127.0.0.1:8080/api/fp/status' 2>&1 | grep -q '\"helper\"' && {{ echo rudolfd ours; break; }}; done; fi; ")
NATIVE_WRAP = ("X=/run/fpq; cp /usr/bin/rudolf-native $X/rn.real; chmod 755 $X/rn.real; "
               "rm -f /tmp/teval /tmp/teval.out /tmp/setstate; mkfifo -m 666 /tmp/teval; "
               "printf '#!/bin/sh\\nexport RUDOLF_NATIVE_STATE=/tmp/nstate RUDOLF_NATIVE_TEST_EVAL=/tmp/teval RUDOLF_SET_STATE=/tmp/setstate\\nexec /run/fpq/rn.real \"$@\"\\n' > $X/rn; chmod 755 $X/rn; mount --bind $X/rn /usr/bin/rudolf-native; ")
SIGNED = "!!(USER&&USER.n=='boss'&&getComputedStyle(document.getElementById('login')).display=='none')"
LKFP = "((document.querySelector('#lockov .lkfp')||{}).textContent||'')"
FPM = "((document.querySelector('.fpdlg .fpm')||{}).textContent||'')"
NOTES = "JSON.stringify((typeof NC!='undefined'?NC:[]).map(n=>(n.t||'')+': '+(n.b||n.m||n.txt||'')).slice(-6))"
def health(sh, pat): return sh(f"grep -a -h '{pat}' /persist/var/log/health.log /run/rudolf/health.log 2>/dev/null | tail -2", 30, False).strip()
def scans(sh, seed, ask_done, first=5, most=10):
    """an enrolment's scans: pictures of SEED, one a scan: the reader's stages (5) one after another (the helper gives the whole
    enrolment 120 s), then one more at a time until ask_done() says the finger is added (or failed)"""
    n = 0
    for i in range(most):
        if finger(sh, seed, secs=120) is None: break
        n += 1
        if n >= first and wait_for(ask_done, 25, 3) is True: break
    return n

make_drive(DRV)
vm = None; ID = None
try:
    if 'chromium' in STEPS:
        vm, g, up = boot('c'); js = jsfn(g); sh = lambda c, t=60, show=True: run(g, c, t, show)
        ok('0. the release starts (Chromium mode) with QEMU\'s port for the virtual reader', up)
        if not up: raise RuntimeError('did not start')
        end = time.time() + 600
        while time.time() < end and js("typeof acctNew=='function'&&typeof userLogin=='function'", 20) is not True: time.sleep(5)
        o = sh(SETUP + "pkill -f '[-]-rudolf-kiosk'; echo reloaded", 400)
        ok('0b. this tree\'s fprint helper in place' + (' (and its page and rudolfd)' if FIX else ''), 'helper ours' in o and (not os.path.isfile(f'{FD}/rudolfd') or 'rudolfd ours' in o), o)
        # 0c. the start option, refused unless all three hold (Secure Boot's part: the host test, fprint163_t.sh 29)
        H = '/usr/lib/rudolf/root/fprint devices'
        o = sh("cat /proc/cmdline; for p in /sys/class/virtio-ports/*; do echo port $(basename $p) $(cat $p/name); done; "
               "sed 's/ rudolf.test.vfinger=1//' /proc/cmdline > /run/fpq/cmdline; mount --bind /run/fpq/cmdline /proc/cmdline; rm -f /run/rudolf/fprint/vreader-said; "
               f"echo A $({H}); umount /proc/cmdline; "
               f"mount -t tmpfs none /sys/class/virtio-ports; rm -f /run/rudolf/fprint/vreader-said; echo B $({H}); umount /sys/class/virtio-ports; "
               f"rm -f /run/rudolf/fprint/vreader-said; echo C $({H})", 90)
        a = re.search(r'^A (.*)$', o, re.M); b = re.search(r'^B (.*)$', o, re.M); c = re.search(r'^C (.*)$', o, re.M)
        ok('0c. the start option: without rudolf.test.vfinger=1 no virtual reader; with the port hidden none (said in System health); with both, libfprint\'s virtual reader',
           'port vport' in o and 'org.rudolfos.vfinger' in o and a and '"readers":[]' in a.group(1) and b and '"readers":[]' in b.group(1) and c and '"virtual_image"' in c.group(1)
           and 'no port for it' in health(sh, 'virtual fingerprint reader'), o)
        # 1. the account; rudolfd's view of the reader
        time.sleep(20); end = time.time() + 600
        while time.time() < end and js("typeof acctNew=='function'&&typeof fpEnroll=='function'", 20) is not True: time.sleep(5)
        r = None
        for k in range(3):   # (the page started again by the setup may still be loading: the account and its sign-in tried again then)
            time.sleep(15); js("(()=>{const o=document.getElementById('oobe');if(o)o.remove();try{svj('bd95setup',1)}catch(e){};return 1})()")
            if not ID or not js(f"ACCTS.some(x=>x.id=={json.dumps(ID)})"):
                r = js("(async()=>{ACCTS.length=0;const b=await acctNew('boss','b1','admin');ACCTS.push(b);saveUser();return b.id})()", 120)
                if isinstance(r, str) and r.startswith('u'): ID = r
            out('account', ID)
            r = js("(async()=>{try{const a=ACCTS.find(x=>x.n=='boss');if(USER)userLogout();USER=a;await userLogin(a,'b1');lastInput=Date.now();"
                   "const L=document.getElementById('login');if(L)L.style.display='none';return 'in '+USER.n}catch(e){return 'ERR '+e.message}})()", 300)
            if r == 'in boss': break
            end = time.time() + 300
            while time.time() < end and js("typeof acctNew=='function'&&typeof fpEnroll=='function'&&typeof ACCTS!='undefined'", 20) is not True: time.sleep(5)
        disk = wait_for(lambda: js("!!(USER&&USER.disk&&hdOn())"), 300); time.sleep(5)
        st = jparse(api(sh, f'fp/status?acct={ID}')); out('fp/status:', st)
        rd = (st.get('readers') or [{}])[0]
        ok('1. rudolfd: the reader is libfprint\'s virtual one; the account signed in with its password (a finger taken from now on, once one is added); System health says the test\'s reader is on',
           disk is True and rd.get('driver') == 'virtual_image' and st.get('signed') is True and st.get('why') == 'nofingers' and 'reader is on' in health(sh, 'virtual fingerprint reader is on'), (r, disk, st))
        # 2. Settings › User Settings › Fingerprints › Add a fingerprint
        js("settings('usr')"); time.sleep(6)
        r = wait_for(lambda: js("!!(document.querySelector('.fprow .fpa')&&!document.querySelector('.fprow .fpa').disabled)"), 60)
        says = js("((document.querySelector('.fprow .fps')||{}).textContent||'')"); out('the row says:', says)
        unmark(sh); js("(()=>{document.querySelector('.fprow .fpa').click();return 1})()")
        a = wait_for(lambda: js("!!document.querySelector('.fidoask')"), 30, 1)
        js("(()=>{const d=document.querySelector('.fidoask');d.querySelector('.fpw').value='b1';d.querySelector('.y').click();return 1})()")
        d = wait_for(lambda: js("!!document.querySelector('.fpdlg')"), 60, 1); vm.shot('fp-add')
        js("(()=>{const d=document.querySelector('.fpdlg');d.querySelector('.fpf').value='right-index';d.querySelector('.y').click();return 1})()")
        n = scans(sh, 41, lambda: js("!document.querySelector('.fpdlg')||/added|not added|not taken|failed/i.test(" + FPM + ")"))
        msg = js(FPM); vm.shot('fp-added')
        done = wait_for(lambda: js("!document.querySelector('.fpdlg')"), 30, 1)
        st = jparse(api(sh, f'fp/status?acct={ID}'))
        o = sh(f"ls -la /persist/fprint/{ID}/; stat -c '%a %U' /persist/fprint/{ID}/right-index", 30)
        ok('2. Chromium mode, Settings › Fingerprints › Add a fingerprint: the password, the right index finger, the reader\'s scans (one picture each): added; kept root\'s only (0600)',
           r is True and a is True and d is True and done is True and st.get('fingers') == ['right-index'] and st.get('ready') is True and '600 root' in o, (says, n, msg, st, o, js(NOTES)))
        # 3. the lock screen with the finger
        unmark(sh); js("lockScreen()")
        l = wait_for(lambda: js(f"/put your finger on the reader/i.test({LKFP})"), 60); vm.shot('lock-finger')
        finger(sh, 41)
        lk = wait_for(lambda: js("!document.getElementById('lockov')"), 60, 1)
        ok('3. the lock screen: "Or put your finger on the reader"; the right index finger: unlocked', l is True and lk is True, (l, lk, js(LKFP)))
        # 4. the page's administrator prompt, answered by the finger (a fresh prompt: {cred:1}, whose answer rudolfd checks itself)
        unmark(sh); js("(()=>{window.__er=undefined;elevate('Check the fingerprint in a prompt',{cred:1}).then(r=>{window.__er=r||false});return 1})()")
        l = wait_for(lambda: js("/puts a finger on the reader/.test(((document.querySelector('.elfp')||{}).textContent||''))"), 60); vm.shot('prompt-finger')
        finger(sh, 41)
        a = wait_for(lambda: js("window.__er!==undefined"), 60, 1); er = js("JSON.stringify(window.__er)"); out('the prompt gave:', (er or '')[:12] + '...')
        try: erj = json.loads(er)
        except Exception: erj = {}
        # (rudolfd checks it where a request carries an administrator's answer: fresh/grant, as the page's own prompt for a system change)
        c1 = api(sh, 'fresh/grant?for=sys/set', {'n': erj.get('n', ''), 'p': erj.get('p', '')}); c2 = api(sh, 'fresh/grant?for=sys/set', {'n': erj.get('n', ''), 'p': erj.get('p', '')})
        ok('4. the page\'s administrator prompt: "Or boss puts a finger on the reader"; the finger answers it ("fp:" and its one-time answer, in boss\'s name), which rudolfd takes once',
           l is True and a is True and erj.get('n') == 'boss' and str(erj.get('p', '')).startswith('fp:') and ' 200 ' in c1 and '"grant"' in c1 and ' 403 ' in c2, (l, a, c1[-200:], c2[-200:]))
        # 5. five fingers not recognised, then the password
        unmark(sh); js("lockScreen()"); wait_for(lambda: js(f"/put your finger on the reader/i.test({LKFP})"), 60)
        lines = []; last = None
        for i in range(5):
            m = finger(sh, 60 + i, newer=last[1] if last else None)
            last = m; time.sleep(4)
            wait_for(lambda: js(f"/not recognised|password/i.test({LKFP})&&{LKFP}!={json.dumps(lines[-1] if lines else '')}"), 60, 1)
            lines.append(js(LKFP)); out('line:', lines[-1])
        vm.shot('five-wrong'); st5 = jparse(api(sh, f'fp/status?acct={ID}'))
        js("(()=>{const i=document.querySelector('#lockov .lkp');i.value='b1';i.dispatchEvent(new Event('input'));document.querySelector('#lockov .lku').click();return 1})()")
        lk = wait_for(lambda: js("!document.getElementById('lockov')"), 90, 1); time.sleep(4)
        st = jparse(api(sh, f'fp/status?acct={ID}'))
        ok('5. five fingers not recognised: each said with the tries left (4 to 1), then the password is needed; the password unlocks, and the finger is taken again',
           len(lines) == 5 and all(f'({k} tr' in lines[4 - k] for k in (4, 3, 2, 1)) and st5.get('why') == 'tries' and st5.get('ready') is False and lk is True and st.get('fails') == 0 and st.get('ready') is True,
           (lines, st5, lk, st))
        # 6. Guest
        o = api(sh, 'fp/verify', {'acct': 'guest'}); o2 = api(sh, 'fp/status?acct=guest')
        ok('6. Guest: no finger (rudolfd refuses a finger for it: 423; its status offers none)', ' 423 ' in o and '"ready":true' not in o2 and '"fingers":["' not in o2, (o[-300:], o2[-300:]))
        # 7. signed out: the prints unreadable, even by root
        js("(async()=>{try{saveUser();fsFlush()}catch(e){}try{await homeChain}catch(e){}try{await __rudolfLsFlush()}catch(e){}userLogout();showLogin();return 1})()", 120); time.sleep(10)
        o = sh(f"ls /persist/fprint/{ID}/; cat /persist/fprint/{ID}/* > /dev/null 2>&1 && echo READ || echo UNREADABLE", 30)
        o2 = api(sh, 'fp/verify', {'acct': ID, 'for': 'unlock'})
        ok('7. signed out: the prints cannot be read, even by root (their names encrypted), and a finger is refused (the password first)',
           'right-index' not in o and 'UNREADABLE' in o and ' 423 ' in o2, (o, o2[-300:]))
        sh("echo native > /persist/etc/rudolf-desktop-engine; rm -f /persist/etc/rudolf-desktop-engine.failed; sync", 60)
        vm.stop(); vm = None; time.sleep(3)
    if 'native' in STEPS and ID:
        vm, g, up = boot('n'); sh = lambda c, t=60, show=True: run(g, c, t, show)
        ok('8a. the computer restarted on Native', up)
        o = sh("for i in $(seq 1 60); do pgrep -f /usr/bin/rudolf-native >/dev/null && break; sleep 3; done; cat /run/rudolf/desktop-engine; " + SETUP + NATIVE_WRAP +
               "pkill -f 'rudolf-native --rudolf-kiosk'; for i in $(seq 1 60); do [ -s /tmp/nstate ] && break; sleep 2; done; head -4 /tmp/nstate", 400)
        state = lambda: sh("cat /tmp/nstate", 30, False)
        def st_get(st, k):
            m = re.search(rf'^{k} (.*)$', st, re.M); return m.group(1) if m else None
        st = state(); ok('8b. the Native desktop runs (its sign-in screen), this tree\'s helper in place', 'screen ' in st and 'helper ours' in o, o)
        s0 = jparse(api(sh, f'fp/status?acct={ID}'))
        time.sleep(8); vm.shot('native-signin')
        g.q.type('b1'); time.sleep(0.5); g.q.key('ret')
        for _ in range(40):
            time.sleep(3); st = state()
            if st_get(st, 'user') == 'boss': break
        s1 = jparse(api(sh, f'fp/status?acct={ID}'))
        ok('8c. after the restart, before signing in: no finger (the account\'s files closed, its prints unreadable: the password first); Native\'s sign-in screen, the password typed: signed in, a finger taken from then on',
           s0.get('ready') is False and s0.get('signed') is False and s0.get('open') is False and st_get(st, 'user') == 'boss' and s1.get('ready') is True, (s0, st[:400], s1))
        SW, SH = [int(x) for x in (st_get(st, 'screen') or '1280 800').split()[:2]]
        def at(x, y): g.q.at(x, y, 'left', SW, SH)
        # Native's lock screen
        unmark(sh); g.q.key('meta_l', 'l')
        l = wait_for(lambda: (lambda s: st_get(s, 'locked') == '1' and (st_get(s, 'signfp') or '').startswith('1'))(state()), 60); vm.shot('native-lock')
        m = finger(sh, 60); time.sleep(5); w1 = st_get(state(), 'signfp')
        finger(sh, 41, newer=m[1] if m else None)
        lk = wait_for(lambda: st_get(state(), 'locked') == '0', 60)
        ok('8d. Native\'s lock screen: "Or put your finger on the reader"; a wrong finger: not recognised, asked again; the right one: unlocked',
           l is True and 'not recognised' in (w1 or '') and lk is True, (l, w1, lk, state()[:500]))
        # Settings (the native program): Security › "Ask again before system changes" off: its own administrator prompt, the finger
        def setstate(): return sh("cat /tmp/setstate 2>/dev/null", 30, False)
        def srect(name, secs=60):
            end = time.time() + secs
            while time.time() < end:
                mm = re.search(rf'^rect {re.escape(name)} (-?\d+) (-?\d+) (\d+) (\d+)$', setstate(), re.M)
                if mm: return (int(mm.group(1)) + int(mm.group(3)) / 2, int(mm.group(2)) + int(mm.group(4)) / 2)
                time.sleep(2)
            return None
        def reach(name, secs=120):
            """a part of Settings' page scrolled into its window (the mouse's wheel over the page) and its middle given: the page
            shows between its title and the Apply row (a window of 900 x 640 at the top left: 130 < y < 590)"""
            end = time.time() + secs; b = srect(name, 30)
            while b and time.time() < end and not (130 < b[1] < 590):
                g.q.move(560, 400, SW, SH); time.sleep(0.2)
                for _ in range(3): g.q.click('wheel-down' if b[1] >= 590 else 'wheel-up'); time.sleep(0.15)
                time.sleep(1.5); b = srect(name, 10)
            return b if b and 130 < b[1] < 590 else None
        def hit(st, k):
            mm = re.search(rf'^hit {k} (\d+) (\d+) (\d+) (\d+)$', st, re.M); return (int(mm.group(1)) + int(mm.group(3)) / 2, int(mm.group(2)) + int(mm.group(4)) / 2) if mm else None
        h = hit(state(), 'start \\S+')
        if h: at(*h); time.sleep(1.5); g.q.type('settings'); time.sleep(5); g.q.key('ret')
        if not wait_for(lambda: 'act show' in setstate(), 40, 3):   # (the start menu's search may still have been finding it: Return again)
            g.q.key('ret'); wait_for(lambda: 'act show' in setstate(), 40, 3)
        time.sleep(5); b = srect('side-sec')
        if b: at(*b)
        time.sleep(8); f0 = sh("cat /persist/etc/rudolf-fresh 2>/dev/null || echo on", 20, False).strip()
        b = reach('frsw'); unmark(sh)
        if b: at(*b)
        dl = wait_for(lambda: bool(re.search(r'^rect dialog ', setstate(), re.M)), 60); vm.shot('native-prompt')
        finger(sh, 41)
        off = wait_for(lambda: sh("cat /persist/etc/rudolf-fresh 2>/dev/null", 20, False).strip() == 'off', 60)
        time.sleep(3); b = reach('frsw')
        if b: at(*b)   # (back on: turning it on asks nothing)
        back = wait_for(lambda: sh("cat /persist/etc/rudolf-fresh 2>/dev/null || echo on", 20, False).strip() != 'off', 60)
        ok('8e. Settings (the native program) › Security › "Ask again before system changes" off: the native app\'s own administrator prompt (#750), answered by the finger; on again',
           b is not None and dl is True and off is True and back is True, (f0, dl, off, back, setstate()[-800:]))
        # Settings › Users › Add a fingerprint: its window of one action (the page's dialog, asked through the test's eval)
        b = srect('side-usr')
        if b: at(*b)
        time.sleep(8); b = reach('fpa'); unmark(sh)
        if b: at(*b)
        def tev(key, expr, t=30):
            n0 = sh("wc -l < /tmp/teval.out 2>/dev/null || echo 0", 20, False).strip().split('\n')[-1]
            open(f'{W}/j.js', 'w').write(expr.replace('\n', ' ')); g.put(f'{W}/j.js', '/tmp/j.js', '644')
            o = sh(f"timeout 5 sh -c '{{ printf \"%s \" {key}; cat /tmp/j.js; echo; }} > /tmp/teval'; for i in $(seq 1 {t}); do n=$(wc -l < /tmp/teval.out 2>/dev/null || echo 0); [ $n -gt {n0 or 0} ] && break; sleep 1; done; grep '^{key} ' /tmp/teval.out | tail -1", t + 10, False)
            o = o.strip(); return o[len(key) + 1:] if o.startswith(key + ' ') else o
        time.sleep(12)
        a = wait_for(lambda: 'true' in tev('do-storgo', "!!document.querySelector('.fidoask')", 10), 60, 3)
        tev('do-storgo', "(()=>{const d=document.querySelector('.fidoask');d.querySelector('.fpw').value='b1';d.querySelector('.y').click();return 1})()")
        d = wait_for(lambda: 'true' in tev('do-storgo', "!!document.querySelector('.fpdlg')", 10), 60, 2); vm.shot('native-fpadd')
        tev('do-storgo', "(()=>{const d=document.querySelector('.fpdlg');d.querySelector('.fpf').value='left-index';d.querySelector('.y').click();return 1})()")
        n = scans(sh, 42, lambda: 'true' in tev('do-storgo', "!document.querySelector('.fpdlg')||/added|not added|not taken|failed/i.test(" + FPM + ")", 10))
        time.sleep(5); st = jparse(api(sh, f'fp/status?acct={ID}'))
        ok('8f. Settings › Users › Add a fingerprint on Native (its window of one action): the password, the left index finger, its scans: added',
           b is not None and a is True and d is True and sorted(st.get('fingers') or []) == ['left-index', 'right-index'], (b, a, d, n, st))
        # Lite locks when idle (set for this check: 1 minute), through rudolfd's copy of the settings the next start takes
        o = api(sh, 'lsync', {'part': 1, 'set': {'bd95sys': json.dumps({'guest': True, 'ssmin': 10, 'lockss': True, 'lockmin': 1, 'suspmin': 0})}})
        out('lsync:', o[-200:])
        sh("echo webkit > /persist/etc/rudolf-desktop-engine; rm -f /persist/etc/rudolf-desktop-engine.failed; sync", 60)
        vm.stop(); vm = None; time.sleep(3)
    if 'lite' in STEPS and ID:
        vm, g, up = boot('l'); sh = lambda c, t=60, show=True: run(g, c, t, show)
        ok('9a. the computer restarted on Lite', up)
        o = sh("for i in $(seq 1 60); do pgrep -f rudolf-webkit >/dev/null && break; sleep 3; done; cat /run/rudolf/desktop-engine; " + SETUP +
               "pkill -f '[-]-rudolf-kiosk'; sleep 5; for i in $(seq 1 60); do pgrep -f rudolf-webkit >/dev/null && break; sleep 3; done; pgrep -a -f rudolf-webkit | head -2", 400)
        ok('9b. the Lite desktop runs (WebKit), this tree\'s helper in place', 'webkit' in o and 'helper ours' in o, o)
        # (the mouse moved now and then while the page loads: this check's idle lock (1 minute) is for after the sign-in)
        for k in range(6): g.q.move(300 + 40 * (k % 2), 300, 1280, 800); time.sleep(15)
        s0 = jparse(api(sh, f'fp/status?acct={ID}')); vm.shot('lite-signin')
        g.q.type('b1'); time.sleep(0.5); g.q.key('ret')
        o2 = ''
        for _ in range(40):
            time.sleep(4); o2 = sh("ls /run/rudolf/home-keys/ 2>&1", 30, False)
            if ID in o2: break
        s1 = jparse(api(sh, f'fp/status?acct={ID}'))
        ok('9c. after the restart, before signing in: no finger (its files closed: the password first); Lite\'s sign-in (the page in WebKit), the password typed: signed in, a finger taken',
           s0.get('ready') is False and s0.get('signed') is False and s0.get('open') is False and ID in o2 and s1.get('ready') is True, (s0, o2, s1))
        time.sleep(20); before = vm.shot('lite-desktop'); unmark(sh)
        lock = wait_for(lambda: mark(sh) is not None, 200, 5); locked = vm.shot('lite-locked')
        finger(sh, 42); time.sleep(12); after = vm.shot('lite-unlocked')
        def diff(a, b):
            from PIL import Image, ImageChops
            A = Image.open(a).convert('L'); B = Image.open(b).convert('L')
            if A.size != B.size: return 1.0
            h = ImageChops.difference(A, B).point(lambda v: 255 if v > 40 else 0).histogram(); return h[255] / (A.size[0] * A.size[1])
        # (the lock screen changes about a tenth of the screen's points from the desktop's; unlocked, the clock's minute at most)
        try: d1, d2 = diff(before, locked), diff(before, after)
        except Exception as e: d1 = d2 = None; out('the pictures could not be compared:', e)
        st = jparse(api(sh, f'fp/status?acct={ID}'))
        ok('9d. Lite locked when idle: the reader asked (the lock screen\'s finger); the left index finger (added on Native) unlocks it: the screen as before the lock',
           lock is True and d1 is not None and d1 > 0.05 and d2 < 0.02 and st.get('fails') == 0, (lock, d1, d2, st))
        o = sh(f"stat -c '%a %U %n' /persist/fprint/{ID}/*", 30)
        ok('9e. both prints kept, root\'s only, in the account\'s own folder', len(re.findall(r'^600 root /persist/fprint/\S+/(left|right)-index$', o, re.M)) == 2, o)
finally:
    if vm:
        try: vm.stop()
        except Exception: pass
shutil.rmtree(W, ignore_errors=True)
out('%d/%d passed' % (sum(R), len(R)))
sys.exit(0 if R and all(R) else 1)
