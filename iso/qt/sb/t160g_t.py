# Rudolf OS 1.6.0 in QEMU: OpenGL for an account's Linux apps (the owner's report of 2026-11-16 on the Vivobook, beta
# 2026111611: on Standard, Unvanquished, a Flatpak app, showed only "Couldn't load a renderer." and SuperTuxKart did not
# start, while 2D apps opened; Unvanquished had worked in 1.5.x). Since 1.5.9 (plan 15.3) an account's Linux apps run as
# its own Linux user (acctUID) and the display needs authorization.
# On a release's own kernel and system (slot a, UEFI, Secure Boot off, as t160), with an account signed in:
#   - glxdraw (glxq/glxdraw.c: a window, a GLX context made current, a frame drawn and read back) as root, the desktop's
#     user and the account's user, with the system's own Mesa (outside any sandbox);
#   - a Flatpak app (org.rudolfos.GLTest: glxdraw in Flathub's org.freedesktop.Platform 24.08 with its GL extension, Mesa
#     of the runtime, the permissions games ask for: x11, dri, ipc) started as the desktop starts one (apps/run: as the
#     account's user, through its launcher), and the same through flatpak run as the account's and the desktop's user;
#   - a Debian program (glxinfo and glxdraw in a Debian 13 made with debootstrap, Debian's own Mesa) run as the account
#     (rudolf-debian run: Debian's "rudolf" is the account's user);
#   - the display still refused to another account's user (not signed in);
#   - a 32-bit Windows program (winq/keep32.c, built in the test's Debian with Debian's gcc-mingw-w64-i686), with Debian's Wine
#     and its 32-bit parts in that Debian, started the way the desktop starts one (debian/launch?id=wine) as the account: its
#     window drawn (a QMP screendump of the screen, read as PPM, holds its fill colour) and a file written and read back; then
#     Debian's 32-bit Wine parts moved aside (32-bit programs refused), the same launch and check fail (no window, no file, the
#     log says why) (docs/plan-1.6.5.md Part 19, item 1; docs/keeps-working.md row 4).
# The Flatpak installation and Debian are made here, on the test machine (network: Flathub, Debian's mirror), into the
# RUDOLFDATA partition (/persist/flatpak, /persist/debian); the guest has no network.
#   python3 t160g_t.py REL-DIR      (SB_PARTS and QEMU as for t150/t160; root; QEMU_ACCEL=kvm where it can)
#   T160G_STK=1: also SuperTuxKart from Flathub (about 1 GB), started through apps/run
#   T160G_SIM=1: on a release built before the fix (its libglx.so looks in "/usr/lib/$MA/dri"), the fix simulated: that
#   module with the folder's name changed to /run/gldri (a link to /usr/lib/x86_64-linux-gnu/dri), bound over the
#   release's, and the display started again, before anyone signs in (check 0 is then a note)
# Cause found by this test (beta 2026111611): Xorg.log "AIGLX error: dlopen of /usr/lib/$MA/dri/swrast_dri.so failed",
# "GLX: no usable GL providers found for screen 0": no program, root's included, got a GLX visual (iso/xshim.sh, 1.5.9).
import os, sys, time, re, subprocess, shutil, struct, json, base64
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE); ISO = os.path.dirname(QT)
sys.path.insert(0, HERE); sys.path.insert(0, QT)
import sbvm
from guest import Guest
from ser import Ser
REL = os.path.abspath(sys.argv[1])
PARTS = os.environ.get('SB_PARTS', '/nonexistent'); LOG = open('t160g.txt', 'w'); R = []
STK = os.environ.get('T160G_STK') == '1'; SIM = os.environ.get('T160G_SIM') == '1'
def out(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:1500] if d != '' and not c else ''))
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
# (the account's home is on RUDOLFDATA: Wine's first start copies its DLLs into its Wine folder there, about 1.4 GB)
DMB = int(os.environ.get('T160G_MB', '15000' if STK else '11000')); DRV = os.path.abspath('int160g.img'); MEM = int(os.environ.get('MEM', '4096'))
W = os.path.abspath('w160g'); APP = 'org.rudolfos.GLTest'; RT = '24.08'
def sh_host(c, **kw): out('host$', c[:300]); return subprocess.run(c, shell=True, check=True, **kw)

# ---- the test machine: glxdraw, a Flatpak installation, a Debian
shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
T = f'{W}/tree'; os.makedirs(f'{T}/home/rudolf'); os.makedirs(f'{T}/etc'); os.makedirs(f'{T}/t160g')
G = os.path.join(HERE, 'glxq')
subprocess.run(['gcc', '-O2', '-o', f'{T}/t160g/glxdraw', f'{G}/glxdraw.c', '-lGL', '-lX11'], check=True)
# the app: glxdraw and a script saying what the sandbox has, on the Platform runtime; exported as Flatpak does it
A = f'{W}/app'; os.makedirs(f'{A}/files/bin'); os.makedirs(f'{A}/files/share/applications'); os.makedirs(f'{A}/export/share/applications')
shutil.copy(f'{T}/t160g/glxdraw', f'{A}/files/bin/glxdraw')
# the release's GLX module (the X server's): where it looks for Mesa's DRI drivers
GM = 'usr/lib/xorg/modules/extensions/libglx.so'
subprocess.run(['unsquashfs', '-n', '-f', '-d', f'{W}/base', f'{REL}/base.sfs', GM], check=True, stdout=subprocess.DEVNULL)
glx = open(f'{W}/base/{GM}', 'rb').read(); BAD = b'/usr/lib/$MA/dri\0'
GLXDIR = re.findall(rb'/usr/lib/[^\0]*/dri(?=\0)', glx)
PATCHED = False
if SIM and BAD in glx:
    open(f'{T}/t160g/libglx.so', 'wb').write(glx.replace(BAD, b'/run/gldri'.ljust(len(BAD), b'\0'))); PATCHED = True
open(f'{A}/files/bin/gltest', 'w').write('#!/bin/sh\n'
    'echo "GLTEST uid=$(id -u) groups=$(id -G) DISPLAY=$DISPLAY XAUTHORITY=$XAUTHORITY XDG_RUNTIME_DIR=$XDG_RUNTIME_DIR WAYLAND_DISPLAY=$WAYLAND_DISPLAY"\n'
    'ls -l /dev/dri/ 2>&1 | tr "\\n" " "; echo; ls -la /tmp/.X11-unix/ 2>&1 | tr "\\n" " "; echo\n'
    'ls /usr/lib/x86_64-linux-gnu/GL/ 2>&1 | tr "\\n" " "; echo; ls /usr/lib/x86_64-linux-gnu/GL/default/lib 2>&1 | grep -c . \n'
    'LIBGL_DEBUG=verbose /app/bin/glxdraw 2>&1; echo "GLTEST rc=$?"\n')
os.chmod(f'{A}/files/bin/gltest', 0o755)
desk = f'[Desktop Entry]\nType=Application\nName=GL test\nExec=gltest\nIcon=application-x-executable\nCategories=Game;\n'
open(f'{A}/files/share/applications/{APP}.desktop', 'w').write(desk); open(f'{A}/export/share/applications/{APP}.desktop', 'w').write(desk)
open(f'{A}/metadata', 'w').write(f'[Application]\nname={APP}\nruntime=org.freedesktop.Platform/x86_64/{RT}\nsdk=org.freedesktop.Sdk/x86_64/{RT}\ncommand=gltest\n\n'
                                  '[Context]\nshared=ipc;\nsockets=x11;\ndevices=dri;\n')
FP = f'{T}/flatpak'; env = dict(os.environ, FLATPAK_SYSTEM_DIR=FP)
sh_host(f'flatpak build-export --no-update-summary {W}/repo {A} && flatpak build-update-repo {W}/repo', stdout=subprocess.DEVNULL)
sh_host('flatpak remote-add --system --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo', env=env)
sh_host(f'flatpak remote-add --system --no-gpg-verify t160g file://{W}/repo', env=env)
sh_host(f'flatpak install --system -y --noninteractive flathub org.freedesktop.Platform//{RT} org.freedesktop.Platform.GL.default//{RT}', env=env, stdout=subprocess.DEVNULL)
sh_host(f'flatpak install --system -y --noninteractive t160g {APP}', env=env)
if STK: sh_host('flatpak install --system -y --noninteractive flathub net.supertuxkart.SuperTuxKart', env=env, stdout=subprocess.DEVNULL)
sh_host('flatpak list --system --columns=application,branch,runtime', env=env)
# Debian 13 (Debian's root is 200000 on Rudolf OS, its rudolf 1000 the person's user), with Mesa and glxinfo, Debian's Wine
# with its 32-bit parts (as Install Wine puts them there: wine, wine32:i386, wine64), and gcc-mingw-w64-i686 to build the
# 32-bit Windows program here in the test (no cross compiler needed on the test machine)
D = f'{T}/debian'
sh_host(f'debootstrap --variant=minbase --include=mesa-utils,libgl1-mesa-dri,libgl1,libx11-6 trixie {D} http://deb.debian.org/debian', stdout=subprocess.DEVNULL)
shutil.copy(f'{HERE}/winq/keep32.c', f'{D}/tmp/keep32.c')
# (inside the chroot as Debian's root, before it is chowned to 200000 on Rudolf OS; its own basic devices are enough)
for _n, _d in (('null', os.makedev(1, 3)), ('zero', os.makedev(1, 5)), ('urandom', os.makedev(1, 9))):
    if not os.path.exists(f'{D}/dev/{_n}'): os.mknod(f'{D}/dev/{_n}', 0o020000 | 0o666, _d)
try:
    sh_host(f'cp -L /etc/resolv.conf {D}/etc/resolv.conf 2>/dev/null || true')
    subprocess.run(['mount', '-t', 'proc', 'proc', f'{D}/proc'], check=False)
    sh_host(f"chroot {D} env DEBIAN_FRONTEND=noninteractive sh -c 'dpkg --add-architecture i386 && apt-get update -qq && "
            f"apt-get install -y -qq --install-recommends wine wine32:i386 wine64 gcc-mingw-w64-i686 binutils-mingw-w64-i686 >/dev/null && "
            f"apt-get clean && rm -rf /var/lib/apt/lists/* && wine --version && "
            f"i686-w64-mingw32-gcc -O2 -o /tmp/keep32.exe /tmp/keep32.c -lgdi32 -luser32 -mwindows'")
finally:
    subprocess.run(['umount', f'{D}/proc'], check=False)
shutil.copy(f'{D}/tmp/keep32.exe', f'{T}/t160g/keep32.exe')
# (it must be a 32-bit PE, not a 64-bit one)
_e = open(f'{T}/t160g/keep32.exe', 'rb').read(4096); _o = struct.unpack_from('<I', _e, 0x3c)[0]
if _e[:2] != b'MZ' or _e[_o:_o + 4] != b'PE\0\0' or struct.unpack_from('<H', _e, _o + 4)[0] != 0x14c:
    raise SystemExit('keep32.exe is not a 32-bit Windows program (PE I386)')
sh_host(f'rm -rf {D}/dev/* {D}/var/cache/apt/archives/*.deb {D}/tmp/keep32.c {D}/tmp/keep32.exe; mkdir -p {D}/home/rudolf {D}/.oldroot {D}/opt; cp {T}/t160g/glxdraw {D}/opt/glxdraw; '
        f'grep -q "^rudolf:" {D}/etc/passwd || echo "rudolf:x:1000:1000::/home/rudolf:/bin/bash" >> {D}/etc/passwd; '
        f'grep -q "^rudolf:" {D}/etc/group || echo "rudolf:x:1000:" >> {D}/etc/group; echo test > {D}/etc/rudolf-debian; touch {D}/.rudolf-ready; '
        f'chown -R 200000:200000 {D}; chown -R 1000:1000 {D}/home/rudolf')
sh_host(f'chown -R 1000:1000 {T}/home/rudolf; du -sm {FP} {D}')

def make_drive(path):
    start = 2048
    with open(path, 'wb') as f: f.truncate((start + DMB * 2048 + 2048) * 512); f.seek(510); f.write(b'\x55\xaa')
    d = f'{T}/os/system/a'; os.makedirs(d)
    for n in ('vmlinuz', 'base.sfs', 'chromium.sfs', 'desktop.sfs', 'modules.sfs'): shutil.copy(f'{REL}/{n}', f'{d}/{n}')
    for n in ('manifest.txt', 'manifest.sig'): shutil.copy(f'{REL}/{n}', f'{d}/{n}')
    open(f'{d}/RELEASE', 'w').write(f"serial {mv('serial')}\nversion {mv('version')}\nreleased {mv('released')}\nchromium {mv('chromium')}\nkernel {mv('kernel')}\nnotes test\n"); open(f'{d}/complete', 'w').write('1\n')
    open(f'{T}/os/system/state', 'w').write('good=a\nprev=\nnext=\ntries=0\nfailed=\n')
    Dd = path + '.data'; subprocess.run(['truncate', '-s', f'{DMB}M', Dd], check=True)
    subprocess.run(['mkfs.ext4', '-q', '-F', '-O', 'encrypt', '-L', 'RUDOLFDATA', '-m', '1', '-d', T, Dd], check=True); shutil.rmtree(T)
    with open(path, 'r+b') as f:
        f.seek(478); f.write(bytes([0, 0xfe, 0xff, 0xff, 0x83, 0xfe, 0xff, 0xff]) + struct.pack('<II', start, DMB * 2048))
        f.seek(start * 512)
        with open(Dd, 'rb') as dd: shutil.copyfileobj(dd, f)
    os.remove(Dd)

INIT_JS = "(()=>{const o=document.getElementById('oobe');if(o)o.remove();try{svj('bd95setup',1)}catch(e){};return 1})()"
TUN = f'/tmp/tun-t160g-{os.getpid()}.sock'
def boot(tag):
    extra = ['-drive', f'file={DRV},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolf160g',
             '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1']
    vm = sbvm.VM('t160g' + tag, PARTS, [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(30); end = time.time() + 900; up = False
    while time.time() < end:
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    def js(e, t=90):
        if len(base64.b64encode(e.encode())) > 900: raise ValueError('a page expression too long for the serial shell: ' + e[:80])
        for _ in range(5):
            r = g.js(e, t)
            if not (isinstance(r, tuple) and (r[0] == 'ERR' or (r[0] == 'EXC' and 'ReferenceError' in str(r[1])))): return r
            time.sleep(15)
        return r
    end = time.time() + 600
    while up and time.time() < end and js("typeof acctNew=='function'&&typeof userLogin=='function'", 20) is not True: time.sleep(5)
    js(INIT_JS)
    if up:
        o = run(g, "last=; same=0; i=0; while [ $i -lt 40 ]; do i=$((i+1)); v=$(timeout 20 cdp-eval 'Math.round(performance.timeOrigin)' 2>/dev/null | grep -o '\"value\":[0-9]*' | head -1); "
                   "if [ -n \"$v\" ] && [ \"$v\" = \"$last\" ]; then same=$((same+5)); else same=0; last=$v; fi; [ $same -ge 20 ] && break; sleep 5; done; echo \"SETTLED $same $last after $i\"", 1100)
        js(INIT_JS)
    return vm, g, up, js
def run(g, c, t=60):
    f = os.path.join(W, 'c160g.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/c160g.sh', '644')
    o = g.sh('sh /tmp/c160g.sh 2>&1', t); out('$', c[:200].replace('\n', ' ; ')); out(o.rstrip()[-4000:]); return o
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
def wait_for(js, expr, secs, every=5):
    end = time.time() + secs; r = None
    while time.time() < end:
        r = js(expr, 60)
        if r is True: return True
        time.sleep(every)
    return r
def drew(o): return 'drew ok' in o

make_drive(DRV)
vm = None
try:
    vm, g, up, js = boot('a'); sh = lambda c, t=60: run(g, c, t)
    ok('1. the release starts (slot a)', up, 'not up')
    if not up: raise SystemExit
    n0 = '0. the X server\'s GLX looks for Mesa\'s DRI drivers in /usr/lib/x86_64-linux-gnu/dri'
    if PATCHED: out(f'NOTE {n0}: not in this release ({GLXDIR}); the fix is simulated')
    else: ok(n0, GLXDIR == [b'/usr/lib/x86_64-linux-gnu/dri'], GLXDIR)
    if PATCHED:
        o = sh("ln -sfn /usr/lib/x86_64-linux-gnu/dri /run/gldri; mount --bind /persist/t160g/libglx.so /usr/lib/xorg/modules/extensions/libglx.so && echo BOUND; "
               "S0=$(stat -c %Y /run/rudolf/Xorg.log); touch /run/rudolf/screen-restart; for i in $(seq 90); do sleep 2; [ \"$(stat -c %Y /run/rudolf/Xorg.log 2>/dev/null)\" != \"$S0\" ] && grep -q 'GLX:' /run/rudolf/Xorg.log && break; done; "
               "grep -E 'AIGLX|GLX:' /run/rudolf/Xorg.log", 300)
        out('the fix simulated, the display started again:', 'BOUND' in o)
        time.sleep(20)
        end = time.time() + 600
        while time.time() < end and js("typeof acctNew=='function'&&typeof userLogin=='function'", 20) is not True: time.sleep(5)
        run(g, "last=; same=0; i=0; while [ $i -lt 40 ]; do i=$((i+1)); v=$(timeout 20 cdp-eval 'Math.round(performance.timeOrigin)' 2>/dev/null | grep -o '\"value\":[0-9]*' | head -1); "
               "if [ -n \"$v\" ] && [ \"$v\" = \"$last\" ]; then same=$((same+5)); else same=0; last=$v; fi; [ $same -ge 20 ] && break; sleep 5; done; echo \"SETTLED $same $last after $i\"", 1100)
        js(INIT_JS)
    r = js("(async()=>{ACCTS.length=0;const b=await acctNew('boss','b1','admin');ACCTS.push(b);const k=await acctNew('kid','k1','user');ACCTS.push(k);saveUser();return b.id+' '+k.id})()", 120)
    out('accounts:', r); BOSS, KID = str(r).split()
    # (kid signed in once, so it has its own Linux user; then boss, whose session the apps run in)
    out('sign-in kid', signin(js, 'kid', 'k1')); out('kid on the disk:', wait_for(js, "!!(USER&&USER.disk&&hdOn())", 300))
    out('sign-in boss', signin(js, 'boss', 'b1')); out('boss on the disk:', wait_for(js, "!!(USER&&USER.disk&&hdOn())", 300)); time.sleep(5)
    o = sh("cat /persist/etc/rudolf/account-users; cat /run/rudolf/acct-session.env; cat /run/rudolf/display-mode /run/rudolf/display-reason /run/rudolf/devices 2>&1; "
           "ls -l /dev/dri/; id rudolf; mount | grep -E 'flatpak|/persist '; ls /var/lib/flatpak/app; flatpak --version; "
           "grep -iE 'glx|dri3|glamor|AIGLX' /run/rudolf/Xorg.log | head -20")
    ub = re.search(rf'^{BOSS} (\d+)', o, re.M); uk = re.search(rf'^{KID} (\d+)', o, re.M); UB, UK = (ub.group(1) if ub else '?'), (uk.group(1) if uk else '?')
    ok('2. signed in: the account\'s session (its own Linux user)', ub and f'USER=acct{UB}' in o, o)
    out(sh(f"id acct{UB}; id acct{UK}"))
    ENV = '/run/rudolf/acct-session.env'
    def AS(user, cmd, t=180, envf=ENV):
        return sh(f"cat > /tmp/u160g.sh <<'EOF'\n{cmd}\nEOF\nchmod 644 /tmp/u160g.sh; su -s /bin/sh {user} -c 'set -a; . {envf}; set +a; sh /tmp/u160g.sh' 2>&1; echo rc=$?", t)
    # the system's own Mesa, outside any sandbox
    o0 = sh("DISPLAY=:0 XAUTHORITY=/run/rudolf/xauth LIBGL_DEBUG=verbose /persist/t160g/glxdraw 2>&1", 120)
    o1 = AS('rudolf', "LIBGL_DEBUG=verbose /persist/t160g/glxdraw", envf='/run/rudolf/session.env')
    o2 = AS(f'acct{UB}', "LIBGL_DEBUG=verbose /persist/t160g/glxdraw")
    ok('3. OpenGL (GLX) outside a sandbox: root, the desktop\'s user and the signed-in account\'s user draw a frame', drew(o0) and drew(o1) and drew(o2), [o0[-500:], o1[-500:], o2[-500:]])
    # the Flatpak app, as the desktop starts it (apps/run: the account's user, its launcher)
    sh(f"rm -f /run/rudolf/apps/{APP}.log")
    r = js(f"lxApi('apps/run?id={APP}&desktop={APP}').then(()=>'ok',e=>'ERR '+e.message)", 60); out('apps/run:', r)
    o = ''
    for _ in range(40):
        o = sh(f"cat /run/rudolf/apps/{APP}.log 2>&1", 30)
        if 'GLTEST rc=' in o: break
        time.sleep(6)
    ok('4. a Flatpak app started by the desktop (apps/run, the account\'s user) makes a GLX context and draws (Mesa of its runtime)', drew(o) and f'uid={UB}' in o, o)
    o5 = AS(f'acct{UB}', f"flatpak run {APP}", 300)
    o6 = AS('rudolf', f"flatpak run {APP}", 300, envf='/run/rudolf/session.env')
    ok('5. ...the same through flatpak run as the account\'s user', drew(o5), o5)
    out(('NOTE the desktop\'s user (as before 1.5.9): ' + ('draws' if drew(o6) else 'does not draw either')))
    # Debian, as the account (Debian's rudolf is the account's user)
    o = sh("rudolf-debian rebind >/dev/null 2>&1; rudolf-debian run -- sh -c 'id; LIBGL_DEBUG=verbose glxinfo -B 2>&1 | head -20; LIBGL_DEBUG=verbose /opt/glxdraw 2>&1; echo rc=$?' 2>&1", 300)
    ok('6. a Debian program run as the account (glxinfo, glxdraw with Debian\'s Mesa) draws', drew(o) and 'direct rendering:' in o, o)
    # the display authorization is kept: another account's user is refused
    o = AS(f'acct{UK}', "/persist/t160g/glxdraw; rudolf-display --xsize", 120)
    ok('7. the display is still refused to another account\'s user (not signed in)', not drew(o) and 'no display' in o, o)
    # ---- 32-bit Windows program in Wine (docs/keeps-working.md row 4; docs/plan-1.6.5.md Part 19, item 1)
    # The desktop starts a Windows program as debian/launch?id=wine&file=... (rudolf-debian's wine.desktop: wine start /unix FILE),
    # as the account's user inside its Wine folder's walls (winecage); its Wine folder is the account's own home's .wine.
    ACCD = f'/home/acct{UB}/.wine/drive_c'
    HEXE, HPROBE, HRES, HSTOP = f'{ACCD}/KEEP32/keep32.exe', f'{ACCD}/keep32probe.txt', f'{ACCD}/keep32result.txt', f'{ACCD}/keep32.stop'
    DEXE = '/home/rudolf/.wine/drive_c/KEEP32/keep32.exe'
    PROBE = 'Rudolf OS 32-bit Windows program: written and read back.'
    RESL = ['painted 1', 'write 1', 'read 1', 'match 1', 'readback ' + PROBE]
    sh(f'mkdir -p {ACCD}/KEEP32 && cp /persist/t160g/keep32.exe {HEXE} && chown -R {UB}:{UB} /home/acct{UB}/.wine && ls -ln {HEXE}')
    def w32_count():
        # (the screen as a QMP screendump, PPM P6: no imaging library needed; RGB(255, 0, 254) pixels in it)
        f = os.path.join(W, 'w32.ppm')
        try: os.remove(f)
        except OSError: pass
        vm.q.cmd('screendump', filename=f, format='ppm'); time.sleep(0.4)
        d = open(f, 'rb').read(); i = 0
        def tok():
            nonlocal i
            while d[i] in b' \t\r\n': i += 1
            j = i
            while d[j] not in b' \t\r\n': j += 1
            t = d[i:j]; i = j; return t
        if tok() != b'P6': return 0
        w, h = int(tok()), int(tok())
        if tok() != b'255': return 0
        pix = d[i + 1:]; n = 0
        if len(pix) < w * h * 3: return 0
        for k in range(0, w * h * 3, 3):
            if abs(pix[k] - 255) <= 2 and pix[k + 1] <= 2 and abs(pix[k + 2] - 254) <= 2: n += 1
        return n
    def w32_has(p): return g.sh(f'[ -s {p} ] && echo yes || echo no', 20).strip().endswith('yes')
    def w32_wins():
        try:
            v = js("JSON.stringify((LX.wins||[]).filter(w=>/Rudolf 32-bit Wine check/.test(String(w.title||''))).map(w=>({win:w.win,shown:!!w.shown})))", 30)
            return json.loads(v) if isinstance(v, str) else []
        except Exception: return []
    def w32_launch():
        return js(f"lxApi('debian/launch?id=wine&file='+encodeURIComponent({json.dumps(DEXE)})).then(()=>'ok',e=>'ERR '+e.message)", 60)
    def w32_modal():
        return js("(()=>{const o=document.querySelector('.wo62f');return o?String((o.querySelector('h3')||{}).textContent||'')+' / '+String((o.querySelector('.wo62fl')||{}).textContent||'').replace(/\\s+/g,' ').slice(0,300):''})()", 20)
    def w32_close():
        js("(()=>{document.querySelectorAll('.wo62f .wo62fc').forEach(b=>b.click());return 1})()", 20)
    def w32_out(cmd, t=20):
        # (the serial console echoes a command wrapped at 80 columns, and the echo can stay in g.sh's answer;
        #  the shell takes the quotes out, so only the real output has the BEGIN and END lines)
        o = g.sh(f"echo B''EGIN; {cmd}; echo E''ND", t)
        m = re.search(r'^BEGIN\n(.*)^END$', o, re.M | re.S)
        return m.group(1) if m else ''
    basec = w32_count()
    t0 = time.time()
    r = w32_launch(); out('debian/launch?id=wine (a 32-bit Windows program):', r)
    end = time.time() + 240; got = False; why = 'no result after 240 s'; took = None
    while time.time() < end:
        if w32_has(HRES): got = True; took = time.time() - t0; break
        m = w32_modal()
        if isinstance(m, str) and m: why = 'the desktop said: ' + m; break
        time.sleep(3)
    if got: why = None
    prb = w32_out(f'cat {HPROBE} 2>/dev/null').strip() if got else ''
    res = w32_out(f'cat {HRES} 2>/dev/null') if got else ''
    own = w32_out(f'stat -c "%u" {HRES} {HPROBE} 2>/dev/null') if got else ''
    resl = [x.strip() for x in res.strip().splitlines()] if res.strip() else []
    ownok = [x.strip() for x in own.strip().splitlines()] == [UB, UB]
    out('the 32-bit program: probe', repr(prb[:80]), '| result', resl[:6], '| owner', own.replace('\n', ' ; ')[:160])
    if got: out('the 32-bit program: result after %.0f s' % took)
    else: out('why:', why, '| wine log', g.sh('tail -c 600 /run/rudolf/debian/wine.log 2>&1', 20).replace('\n', ' ; ')[-500:], '| room', g.sh('df -m /home /persist 2>&1 | tail -2', 20).replace('\n', ' ; '))
    end = time.time() + 60; drawn = 0; listed = False
    while time.time() < end:
        ws = w32_wins()
        if ws:
            listed = True
            if not any(w.get('shown') for w in ws) and ws[0].get('win'):
                js(f"(()=>{{const buttons=document.querySelectorAll('#tasks .lxtb');for(const b of buttons)if(b.dataset.win=={json.dumps(ws[0]['win'])}){{b.click();return 1}}return 0}})()", 20)
        drawn = w32_count()
        if drawn >= 30000: break
        time.sleep(2)
    ok('8. a 32-bit Windows program started by the desktop (debian/launch?id=wine, the account\'s user) draws its window and writes a file and reads it back',
       r == 'ok' and got and prb == PROBE and resl == RESL and ownok and listed and drawn >= 30000 and basec < 5000,
       {'launch': r, 'got': got, 'seconds': round(took, 1) if got else None, 'probe': prb[:80], 'result': resl, 'owner': own, 'window_listed': listed, 'colour_pixels': drawn, 'before': basec, 'why': why})
    w32_close()
    # (stop it: C:\\keep32.stop ends it; then no window of it is on the screen any more)
    sh(f'touch {HSTOP}; chown {UB}:{UB} {HSTOP}')
    end = time.time() + 30
    while time.time() < end and w32_wins(): time.sleep(1)
    time.sleep(1); after_stop = w32_count()
    out('the 32-bit program stopped:', 'window gone' if not w32_wins() else 'still listed', 'colour pixels', after_stop)
    # (the row's own negative: Debian's 32-bit Wine parts taken away => 32-bit programs are refused; the same check must fail)
    sh(f'rm -f {HSTOP} {HPROBE} {HRES}')
    moved = False
    try:
        moved = 'MOVED' in sh('mv /persist/debian/usr/lib/i386-linux-gnu/wine /persist/debian/usr/lib/i386-linux-gnu/wine.no32 && echo MOVED')
        r2 = w32_launch() if moved else 'not moved'; out('debian/launch?id=wine (32-bit Wine parts moved aside):', r2)
        end = time.time() + 90; m2 = ''
        while time.time() < end:
            m = w32_modal()
            if isinstance(m, str) and m: m2 = m; break
            if w32_has(HRES) or w32_has(HPROBE): break
            time.sleep(2)
        log = g.sh('tail -c 1200 /run/rudolf/debian/wine.log 2>&1', 20)
        time.sleep(2)
        f2 = w32_has(HPROBE) or w32_has(HRES)
        win2 = bool(w32_wins())
        c2 = w32_count()
        out('32-bit refused: modal', repr(m2[:200]), '| log', log[-400:].replace('\n', ' ; '))
        out('32-bit refused: the same check gives', 'PASS' if (f2 or win2 or c2 >= 30000) else 'FAIL', '(file', f2, 'window', win2, 'colour pixels', c2, ')')
        w32_close()
        ok('9. ...shown to fail when 32-bit programs are refused (Debian\'s 32-bit Wine parts moved aside): no window drawn, no file written, and the log says why',
           moved and r2 == 'ok' and not (f2 or win2 or c2 >= 30000) and ('ntdll.so' in log or 'could not load' in log) and bool(m2),
           {'launch': r2, 'modal': m2[:200], 'log': log[-400:], 'file': f2, 'window': win2, 'colour_pixels': c2})
    finally:
        if moved: sh('mv /persist/debian/usr/lib/i386-linux-gnu/wine.no32 /persist/debian/usr/lib/i386-linux-gnu/wine && echo RESTORED')
        sh(f'rm -f {HSTOP} {HPROBE} {HRES}')
    if STK:
        sh("rm -f /run/rudolf/apps/net.supertuxkart.SuperTuxKart.log")
        r = js("lxApi('apps/run?id=net.supertuxkart.SuperTuxKart&desktop=net.supertuxkart.SuperTuxKart').then(()=>'ok',e=>'ERR '+e.message)", 60); out('apps/run STK:', r)
        time.sleep(150)
        o = sh(f"grep -iE 'error|fatal|opengl|glx|renderer|driver' /run/rudolf/apps/net.supertuxkart.SuperTuxKart.log | tail -20; tail -c 1500 /run/rudolf/apps/net.supertuxkart.SuperTuxKart.log; echo; n=0; for p in $(pgrep -x supertuxkart); do [ \"$(stat -c %u /proc/$p)\" = {UB} ] && n=$((n+1)); done; echo PROCS=$n", 60)
        vm.shot('stk')
        ok('10. SuperTuxKart (Flathub) started by the desktop as the account\'s user is running after 150 s, with no OpenGL error', re.search(r'PROCS=[1-9]', o) and not re.search(r"(?i)opengl.*(fail|error|not supported)|no GLX|could not create|could not initiali[sz]e display|couldn't initiali[sz]e", o), o)
finally:
    try: vm and vm.stop()
    except Exception: pass
    shutil.rmtree(W, ignore_errors=True)
    try: os.remove(DRV)
    except OSError: pass
out(f'{sum(R)}/{len(R)} passed'); sys.exit(0 if R and all(R) else 1)
