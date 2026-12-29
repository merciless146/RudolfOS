# 1.6.5 (docs/plan-1.6.5.md Part 11, item 4): the native desktop when its compositor fails, on the real release in QEMU: the newest beta, its
# session, its rudolfd and its accounts, with this tree's rudolf-native built with the tests' stand-in compositor in its place
# (host/fixtures/compstand.inc). What the host's test (native_compsw165_t.sh) cannot show: real starts of the computer (off at the next one,
# tried again at the one after), the desktop user's own home and rights, rudolfd's own health log, /persist/etc/rudolf-nocomp as root writes
# it, the start-up option as the initramfs hands it on, the lock screen with the real account. The way there is lag165_q.py's.
#   python3 compsw165_q.py REL-DIR    (SB_PARTS, QEMU, QEMU_ACCEL as for t160; root; COMPSW_FIX=DIR holding rudolf-native, with the stand-in)
import os, sys, time, re, subprocess, shutil, struct, json
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, QT); sys.path.insert(0, os.path.join(QT, 'host', 'fixtures'))
import sbvm
from guest import Guest
from ser import Ser
REL = os.path.abspath(sys.argv[1]); PARTS = os.environ.get('SB_PARTS', '/nonexistent'); FIX = os.environ['COMPSW_FIX']
LOG = open('compsw165.txt', 'w'); R = []; T0 = time.time()
def out(*a):
    s = ' '.join(str(x) for x in a); s = f'[{int(time.time() - T0):5d}s] ' + s; print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:1500] if d != '' and not c else ''))
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
DMB = 3000; DRV = os.path.abspath('compsw165.img'); MEM = int(os.environ.get('MEM', '4096')); W = os.path.abspath('w165cs')
shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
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
# the extra disk: rudolf-native with the stand-in, and what starts it with the tests' state file (where things are); under its own name, as
# rudolfd knows the native shell by its program's name
FD = os.path.join(W, 'fix'); os.makedirs(FD); shutil.copy(os.path.join(FIX, 'rudolf-native'), f'{FD}/rudolf-native'); os.chmod(f'{FD}/rudolf-native', 0o755)
open(f'{FD}/rn', 'w').write('#!/bin/sh\nexport RUDOLF_NATIVE_STATE=/tmp/nstate\nexec /tmp/rnd/rudolf-native "$@"\n'); os.chmod(f'{FD}/rn', 0o755)
FIXIMG = os.path.abspath('compsw165fix.img'); subprocess.run(['truncate', '-s', '16M', FIXIMG], check=True)
subprocess.run(['mkfs.ext4', '-q', '-F', '-L', 'K165COMP', '-d', FD, FIXIMG], check=True)
INIT_JS = "(()=>{const o=document.getElementById('oobe');if(o)o.remove();try{svj('bd95setup',1)}catch(e){};return 1})()"
def boot(tag, word=''):
    extra = ['-drive', f'file={DRV},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolf165',
             '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1' + word,
             '-audiodev', 'none,id=snd0', '-device', 'intel-hda', '-device', 'hda-duplex,audiodev=snd0',
             '-drive', f'file={FIXIMG},format=raw,if=none,id=fx,readonly=on', '-device', 'nvme,drive=fx,serial=k165comp']
    vm = sbvm.VM('cs165' + tag, PARTS, [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(30); end = time.time() + 900; up = False
    while time.time() < end:
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    return vm, g, up
def run(g, c, t=60, show=True):
    f = os.path.join(W, 'c.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/cs165.sh', '644')
    o = g.sh('sh /tmp/cs165.sh 2>&1', t)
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
    def st_get(st, k):
        m = re.search(rf'^{k} (.*)$', st, re.M); return m.group(1) if m else None
    state = lambda: sh("cat /tmp/nstate", 30, False)
    def comp(want, secs, word=''):   # (in the guest, where the time counts) the stand-in told a word, then until the state says so: the seconds it took, or None
        o = sh((f"echo {word} > /home/rudolf/compstand; " if word else '') + f"read a b < /proc/uptime; while :; do grep -q '^compositor {want}$' /tmp/nstate && r=ok || r=no; read z b < /proc/uptime; [ $r = ok ] && break; [ ${{z%.*}} -gt $(( ${{a%.*}} + {secs} )) ] && break; usleep 100000; done; echo \"took $r $a $z\"", secs + 60, False)
        m = re.search(r'took ok (\S+) (\S+)', o); return round(float(m[2]) - float(m[1]), 1) if m else None
    def again():   # the native desktop started again (the session starts it), as after an update or a fault of its own
        return sh("rm -f /tmp/nstate; P0=$(pgrep -f 'rudolf-native [-]-rudolf-kiosk'); kill $P0; sleep 3; kill -9 $P0 2>/dev/null; sleep 1; for i in $(seq 1 90); do grep '^compositor' /tmp/nstate 2>/dev/null | grep -qv ' -$' && break; sleep 2; done; grep '^screen\\|^compositor' /tmp/nstate; grep compositor /run/rudolf/native-desktop.log | tail -4", 260)
    # (from 2026122901 on the release's own rudolf-native has the switch too, and it runs first at each start, before this one takes its place: another program, so
    #  it took the note of a failure for one from before an update and forgot it. Root's file has it stop before it reads the note; native() takes the file away)
    leave = lambda: sh(': > /persist/etc/rudolf-nocomp; sync', 30, False)
    def native(tag, word=''):   # the computer started, the native desktop with the stand-in in it
        global vm, g, sh, SW, SH
        vm, g, up = boot(tag, word); sh = lambda c, t=60, show=True: run(g, c, t, show)
        if not up: raise RuntimeError('did not start (' + tag + ')')
        sh("for i in $(seq 1 60); do pgrep -f 'rudolf-native [-]-rudolf-kiosk' >/dev/null && break; sleep 3; done; sleep 10; cat /run/rudolf/desktop-engine; cat /etc/rudolf/cmdline; "
           "FX=; for d in /dev/nvme*n1; do blkid $d 2>/dev/null | grep -q K165COMP && FX=$d; done; mkdir -p /tmp/fx /tmp/rnd; mount -o ro $FX /tmp/fx; cp /tmp/fx/rudolf-native /tmp/rnd/; mount --bind /tmp/fx/rn /usr/bin/rudolf-native; "
           "[ -e /home/rudolf/compstand ] || { echo ok > /home/rudolf/compstand; chown rudolf /home/rudolf/compstand; }", 240)
        sh("rm -f /persist/etc/rudolf-nocomp", 20, False); again(); st = state()
        if not st_get(st, 'screen'): raise RuntimeError('no state from the native desktop (' + tag + ')')
        SW, SH = [int(x) for x in st_get(st, 'screen').split()]
        return st
    def signin(p='b1'):
        time.sleep(3); g.q.type(p); time.sleep(0.5); g.q.key('ret')
        for _ in range(20):
            time.sleep(2); st = state()
            if st_get(st, 'user') == 'boss' and st_get(st, 'locked') == '0' and st_get(st, 'signin') == '0': return True
        return False
    keeper = lambda: re.findall(r'^rudolf-comp\w*', sh("cat /proc/[0-9]*/comm 2>/dev/null | grep '^rudolf-comp' | sort; echo", 20, False), re.M)   # (the image's pgrep -x looks at the whole command line)
    def tell(w): sh(f"echo {w} > /home/rudolf/compstand", 20, False)
    def pic(n):
        from PIL import Image
        return Image.open(vm.shot(n)).convert('RGB')
    def green(im): p = im.getpixel((5, 5)); return p[1] > 180 and p[0] < 40 and p[2] < 130
    def lit(im): s = im.resize((64, 40)); return sum(1 for q in zip(*[iter(s.tobytes())] * 3) if max(q) > 24) / (64 * 40)
    health = lambda: sh("grep -h compositor /persist/var/log/health.log /var/log/health.log 2>/dev/null | sort -u", 30, False)
    file = lambda: sh("cat /home/rudolf/.rudolf-comp; ls -la /home/rudolf/.rudolf-comp; wc -l < /home/rudolf/compstand.log", 30)
    st = native('n'); ok('1. at the sign-in screen: started, looked at and right', comp('1 ok', 30) is not None, state()[:400] + sh("tail -20 /run/rudolf/native-desktop.log", 30, False)); im = pic('signin-with'); ok('1b. ...the stand-in is what draws the screen', green(im) and lit(im) > .5, (im.getpixel((5, 5)), lit(im)))
    k = keeper(); ok('1c. ...in a process of its own, with one that watches it', k == ['rudolf-comp', 'rudolf-compkeep'], k)
    ok('2. signed in', signin(), state()[:400]); time.sleep(20)
    st = state(); m = re.search(r'^hit start \S+ (\d+) (\d+) (\d+) (\d+)$', st, re.M)
    for go in range(3):
        if not m: break
        g.q.key('esc'); time.sleep(1); g.q.at(int(m[1]) + int(m[3]) / 2, int(m[2]) + int(m[4]) / 2, 'left', SW, SH); time.sleep(3); g.q.type('notepad'); time.sleep(3); g.q.key('ret')
        for _ in range(10):
            time.sleep(3); st = state()
            if re.search(r'^client .* app=notepad', st, re.M): break
        else: continue
        break
    time.sleep(15); g.q.at(300, 250, 'left', SW, SH); time.sleep(2); g.q.type('not saved'); time.sleep(4); cl = lambda: re.findall(r'^client (\S+) .*app=notepad', state(), re.M); pid = lambda: sh("pgrep -o -f 'rudolf-native [-]-rudolf-kiosk'", 20, False).split()[-1:]
    w0, p0 = cl(), pid(); im = pic('with')
    words = lambda im: sum(1 for q in im.crop((44, 104, 400, 130)).convert('L').tobytes() if q > 128)   # (the first line of its text: bright points)
    ok('3. Notepad is open, with words not saved', len(w0) == 1 and words(im) > 60, (words(im), st[-900:])); ok('3b. drawn by the stand-in', green(im), im.getpixel((5, 5)))
    # ---- a crash
    t = comp('0 crash', 15, 'crash'); ok(f'4. a crash: drawn without it within 5 s ({t} s)', t is not None and t <= 5, state()[:300]); time.sleep(2); im = pic('after-crash')
    ok('4b. ...the desktop on the screen, the same process, the same window, its words', words(im) > 60 and not green(im) and lit(im) > .3 and cl() == w0 and pid() == p0, (im.getpixel((5, 5)), lit(im), cl(), w0, pid(), p0))
    h = health(); ok("5. rudolfd's health log says it in plain words", "the desktop's compositor was turned off: it ended by a fault. The desktop draws without it, and nothing was closed" in h, h)
    o = file(); ok("6. the state is the desktop user's own file", re.search(r'^comp1 o 1 1 crash ', o, re.M) and re.search(r'-rw-r--r-- .*rudolf.* rudolf', o), o); tell('ok'); leave(); vm.stop(); time.sleep(3)
    # ---- the next start of the computer, and the one after
    native('n2'); st = state(); im = pic('next-start'); ok('7. the next start: off', st_get(st, 'compositor') == '0 crash' and not green(im) and lit(im) > .5, st[:300]); time.sleep(3); h = health(); ok('7b. ...and the health log says why', 'is off at this start: last time it ended by a fault' in h, h)
    file(); leave(); vm.stop(); time.sleep(3)
    native('n3'); t = comp('1 ok', 40); im = pic('tried-again'); ok('8. the start after it: tried again by itself, and right', t is not None and green(im), state()[:300]); ok('8b. signed in', signin(), state()[:300]); time.sleep(15)
    # ---- it hangs over the lock screen
    g.q.at(SW * .6, SH * .6, 'left', SW, SH); time.sleep(1); g.q.key('meta_l', 'l'); time.sleep(6); st = state(); im = pic('locked-with'); ok('9. locked, drawn by the stand-in', st_get(st, 'locked') == '1' and green(im), st[:300])
    g.q.type('no'); time.sleep(1); t = comp('0 hang', 20, 'hang'); ok(f'10. it hangs over the lock screen: drawn without it within 9 s ({t} s)', t is not None and t <= 9, state()[:300]); time.sleep(2); im2 = pic('locked-without')
    from PIL import ImageChops
    df = ImageChops.difference(im, im2).convert('L').point(lambda v: 255 if v > 16 else 0); part = sum(1 for q in df.tobytes() if q) / (df.width * df.height)
    ok(f'10b. ...still locked, the lock screen as it was ({100 * part:.2f} % of the points differ)', st_get(state(), 'locked') == '1' and part < .02, state()[:300]); g.q.key('ret'); time.sleep(4); ok('10c. ...a wrong password does not open it', st_get(state(), 'locked') == '1', state()[:300])
    for _ in range(6): g.q.key('backspace')
    ok('10d. ...the right one does', signin(), state()[:300]); h = health(); ok('10e. two in a row: it says it stays off', 'It failed twice in a row, so it stays off until it is turned on again' in h, h)
    # ---- root's file, over everything the account can say; then the start-up option
    tell('ok'); sh("rm -f /home/rudolf/.rudolf-comp; : > /persist/etc/rudolf-nocomp", 20); again(); a = st_get(state(), 'compositor'); k = keeper(); ok("11. /persist/etc/rudolf-nocomp, root's: off, and no process of its own", a == '0 file' and not k, (a, k))
    sh("rm -f /persist/etc/rudolf-nocomp; sync", 30); vm.stop(); time.sleep(3)
    native('n4', ' rudolf.nocomp'); a = st_get(state(), 'compositor'); ok('12. the start-up option rudolf.nocomp: off', a == '0 kernel', a)
except RuntimeError as e:
    ok('the run went on: ' + str(e), False)
finally:
    try:
        if vm: vm.stop()
    except Exception: pass
out(f'{sum(R)}/{len(R)} passed'); sys.exit(0 if R and all(R) else 1)
