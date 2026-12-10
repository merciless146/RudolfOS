# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 7, "Before the real key"): #519's checklist with a whole FIDO2 security key in
# QEMU: QEMU's `canokey` device (CanoKey's open firmware: its own CTAP2, PIN and hmac-secret, on the guest's USB), not the
# simulated keys of fido161_t.py (which answer from Rudolf's own test code). The newest beta (or a release by its serial),
# installed (slot a on an NVMe drive with RUDOLFDATA, UEFI with Secure Boot off), a test account "boss", on the three
# engines in turn, the computer restarted between them. The key's state file is kept between the restarts of one run and
# thrown away after. One CanoKey per QEMU (its library's state is global), so the "second key" is a second state file,
# plugged in place of the first (QMP device_del / device_add, as a person swaps keys). CanoKey answers every touch at
# once (its NFC mode: no button), so the touch timings are not tested here (the YubiKey check is).
#   0. the release starts (Chromium mode); this tree's page, rudolfd and libfido2 if given (FIDOCANO_FIX), and fidotool
#   1. the key: a FIDO HID device (/dev/hidraw); its getInfo: FIDO_2_0 and **hmac-secret** (Rudolf's keys need it: said
#      plainly if not), ES256; a PIN set with fidotool (as with a maker's tool)
#   2. Chromium mode, Settings › Security keys › Add: the password, then the key's PIN asked; a wrong PIN: "Wrong PIN",
#      asked again; three wrong in a row: the key's own lockout (PIN_AUTH_BLOCKED), said in plain words; the key unplugged
#      and plugged in again: its retries left are 8 - 3; the right PIN: added (the account keeps its box)
#   3. a second key (another state file, no PIN): added as the spare; two keys on the account
#   4. the spare removed in Settings: one key; signing in with the spare plugged in: "not one of this account's keys",
#      refused
#   5. the key pulled out in the middle of the sign-in (the touch dialog waiting): "plug in your security key", then
#      plugged in again and Try again: signed in, the same file key; the password still works (nothing locked)
#   6. the lock screen with the key: the password, then the key: unlocked; and the key pulled out before the lock and
#      plugged in again while locked (Part 13's hold): the unlock still reads it
#   7. Guest: offered no keys (rudolfd refuses its list; the page's second step is skipped)
#   8. restarted on Native: its own sign-in screen (the password typed): the key read, signed in; rudolfd's session has
#      the same file key (hmac-secret gave the same value after a restart)
#   9. restarted on Lite: the page's sign-in screen in WebKit (the password typed): the key read, the home folder opened
#      with the same key; unplugged: refused (the folder stays closed)
#   python3 fidocano164_q.py REL-DIR    (root; SB_PARTS, QEMU (a tree built --enable-canokey, with canokey_rand.c in its
#   canokey-qemu: fido-check.yml shows how), LD_LIBRARY_PATH (its libcanokey-qemu.so), QEMU_ACCEL as for t160)
#   FIDOCANO_FIX=DIR: DIR/fidotool (needed), and this tree's DIR/index.html, DIR/rudolfd, DIR/rudolf-native and
#   DIR/lib*.so* (libfido2 with what it links) when there. FIDOCANO_STEPS=chromium,native,lite (default all three)
import os, sys, time, re, subprocess, shutil, struct, json, hashlib
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, QT)
import sbvm
from guest import Guest
from ser import Ser
REL = os.path.abspath(sys.argv[1]); PARTS = os.environ.get('SB_PARTS', '/nonexistent'); FIX = os.environ.get('FIDOCANO_FIX', '')
STEPS = os.environ.get('FIDOCANO_STEPS', 'chromium,native,lite').split(',')
LOG = open('fidocano164.txt', 'w'); R = []; T0 = time.time()
ANSI = re.compile(r'\x1b\[[0-9;?]*[A-Za-z]|[\x00-\x08\x0b-\x1f\x7f]')
def out(*a):
    s = ' '.join(str(x) for x in a); s = re.sub(r'[ \t]{3,}', '  ', ANSI.sub('', s)); s = f'[{int(time.time() - T0):5d}s] ' + s; print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:1800] if d != '' and not c else ''))
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
DMB = 3000; DRV = os.path.abspath('fidocano.img'); MEM = int(os.environ.get('MEM', '4096')); W = os.path.abspath('w164cano')
shutil.rmtree(W, ignore_errors=True); os.makedirs(W); os.chmod(W, 0o700)
CK = {1: os.path.join(W, 'canokey-1'), 2: os.path.join(W, 'canokey-2')}   # (the keys' state: thrown away with W)
PIN = '246813'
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
FIXIMG = os.path.abspath('fidocanofix.img'); subprocess.run(['truncate', '-s', '96M', FIXIMG], check=True)
subprocess.run(['mkfs.ext4', '-q', '-F', '-L', 'CANOFIX', '-d', FD, FIXIMG], check=True)

def boot(tag, key=1):
    extra = ['-drive', f'file={DRV},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolf164',
             '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1',
             '-drive', f'file={FIXIMG},format=raw,if=none,id=fx,readonly=on', '-device', 'nvme,drive=fx,serial=canofix',
             '-device', 'qemu-xhci,id=xh']
    if key: extra += ['-device', f'canokey,id=ck,bus=xh.0,file={CK[key]}']
    vm = sbvm.VM('fidocano' + tag, PARTS, [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(30); end = time.time() + 900; up = False
    while time.time() < end:
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    return vm, g, up
def run(g, c, t=60, show=True):
    f = os.path.join(W, 'c.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/c164k.sh', '644')
    o = g.sh('sh /tmp/c164k.sh 2>&1', t)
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
TOK = "$(busybox wget -q -O- http://127.0.0.1:8080/ | grep -o 'token\"*:\"[0-9a-f]*' | grep -o '[0-9a-f]*$\')"
def api(sh, p, body=None):
    if body is not None:
        return sh(f"cat > /tmp/b164.json <<'EOF'\n{json.dumps(body)}\nEOF\nbusybox wget -S -q -O- --header \"X-Rudolf-Token: {TOK}\" --post-file=/tmp/b164.json http://127.0.0.1:8080/api/{p} 2>&1; rm -f /tmp/b164.json", 90, False)
    return sh(f"busybox wget -S -q -O- --header \"X-Rudolf-Token: {TOK}\" http://127.0.0.1:8080/api/{p} 2>&1", 60, False)
def jparse(o):
    try: return json.loads(o[o.index('{'):o.rindex('}') + 1])
    except Exception: return {'raw': o[-400:]}
def key(vm, n):
    """the key in the port: 0 none, 1 or 2 (its state file)"""
    vm.q.cmd('device_del', id='ck'); time.sleep(3)
    if n: r = vm.q.cmd('device_add', driver='canokey', id='ck', bus='xh.0', file=CK[n]); time.sleep(4); return r
# put in place: this tree's files (when given), fidotool; the desktop started again so it loads them
SETUP = ("FX=; for d in /dev/nvme*n1; do blkid $d 2>/dev/null | grep -q CANOFIX && FX=$d; done; echo fix=$FX; mkdir -p /tmp/fx; mount -o ro $FX /tmp/fx; ls /tmp/fx; "
         "WWW=/usr/share/rudolf/www; [ -f /persist/os/current/index.html ] && WWW=/persist/os/current; "
         "if [ -f /tmp/fx/index.html ]; then cp /tmp/fx/index.html /tmp/page.html && chmod 644 /tmp/page.html && mount --bind /tmp/page.html $WWW/index.html && echo page; [ -d /tmp/fx/a ] && { mkdir -p /tmp/wa && cp -a $WWW/a/. /tmp/wa/ 2>/dev/null; cp /tmp/fx/a/* /tmp/wa/ && mount --bind /tmp/wa $WWW/a; }; fi; "
         "L=/usr/lib/x86_64-linux-gnu; for f in /tmp/fx/lib*.so*; do [ -f $f ] && { [ -e $L/$(basename $f) ] || { cp $f $L/ && chmod 644 $L/$(basename $f) && echo lib $(basename $f); }; }; done; "
         "X=/run/cano; mkdir -p $X; mountpoint -q $X || mount -t tmpfs -o exec,mode=755 none $X; cp /tmp/fx/fidotool $X/; chmod 755 $X/fidotool; "
         "if [ -x /tmp/fx/rudolfd ]; then cp /tmp/fx/rudolfd $X/rudolfd; chmod 755 $X/rudolfd; B=$(command -v rudolfd || echo /usr/bin/rudolfd); mount --bind $X/rudolfd $B; "
         "rp() { { pgrep -x rudolfd; pgrep -f '^/usr/bin/rudolfd'; pgrep -f '^rudolfd'; } | sort -u | tr '\\n' ' '; }; "
         "for t in 1 2 3; do P=$(rp); [ -n \"$P\" ] && kill $P; sleep 2; P=$(rp); [ -n \"$P\" ] && kill -9 $P; sleep 1; "
         "[ -n \"$(rp)\" ] || { setsid $B >> /run/rudolf/rudolfd.log 2>&1 < /dev/null & }; sleep 4; "
         f"busybox wget -q -O- --header \"X-Rudolf-Token: {TOK}\" 'http://127.0.0.1:8080/api/desktop/keys?acct=uX' 2>&1 | grep -q '\"lib\"' && {{ echo rudolfd ours; break; }}; done; fi; ")
NATIVE_WRAP = ("X=/run/cano; if [ -f /tmp/fx/rudolf-native ]; then cp /tmp/fx/rudolf-native $X/rn.real; else cp /usr/bin/rudolf-native $X/rn.real; fi; chmod 755 $X/rn.real; "
               "printf '#!/bin/sh\\nexport RUDOLF_NATIVE_STATE=/tmp/nstate\\nexec /run/cano/rn.real \"$@\"\\n' > $X/rn; chmod 755 $X/rn; mount --bind $X/rn /usr/bin/rudolf-native; ")
SIGNIN = "(pw=>{lu.value='boss';lp.value=pw;lp.dispatchEvent(new Event('input'));tryLogin();return LP.get()===pw?'typed':'not typed'})"
SIGNED = "!!(USER&&USER.n=='boss'&&getComputedStyle(document.getElementById('login')).display=='none'&&FKRAW)"
FKHEX = "(FKRAW?[...FKRAW].map(x=>x.toString(16).padStart(2,'0')).join(''):'')"
DLG = "((document.querySelector('.fidodlg .fidom')||{}).textContent||'')"
ASKERR = "((document.querySelector('.fidoask .fidoam')||{}).textContent||'')"
NOTES = "JSON.stringify((typeof NC!='undefined'?NC:[]).map(n=>(n.t||'')+': '+(n.b||n.m||n.txt||'')).slice(-6))"
def ask_fill(js, pw='b1', pin=None, name=None):
    """the open .fidoask dialog filled and Continue pressed"""
    return js("(()=>{const d=document.querySelector('.fidoask');if(!d)return 'none';" + (f"d.querySelector('.fnm').value={json.dumps(name)};" if name is not None else '') +
              f"d.querySelector('.fpw').value={json.dumps(pw)};" + (f"d.querySelector('.fpin').value={json.dumps(pin)};" if pin is not None else '') +
              "d.querySelector('.y').click();return 'ok'})()")
def rec(sh, tag):
    """the keys' record's counters and names (no secrets), and what rudolfd said of keys"""
    o = sh(f"grep -o '\"name\":\"[^\"]*\"\\|\"cnt\":[0-9]*' /persist/etc/fido/{ID}.json | tr '\\n' ' '; echo; grep -a -i -E 'security key|fido' /persist/var/log/health.log /run/rudolf/health.log 2>/dev/null | tail -4", 30, False)
    out('record', tag + ':', o.strip()); return o
def open_add(js, name):
    """Settings › User Settings › Security keys › Add, its first dialog filled (the name, the password)"""
    js("settings('usr')"); time.sleep(5)
    js("(()=>{document.querySelector('.fka').click();return 1})()")
    r = wait_for(js, "!!document.querySelector('.fidoask')", 30, 1)
    return ask_fill(js, name=name) if r is True else 'no dialog'
WAITS = []
def waits(n, c, d=''):
    """a check that waits on the owner's decision (plan Part 7): said, not counted"""
    WAITS.append(n); out(('PASS ' if c else 'WAITS (the owner\'s decision) ') + n + (' - ' + str(d)[:1500] if d != '' and not c else ''))
def fk_sha(fkhex): return hashlib.sha256(bytes.fromhex(fkhex)).hexdigest()[:16] if fkhex else ''

def fabricate(f):
    """a new key's state file made in a QEMU of its own: CanoKey's library makes a new file only once per process (its
    state is global), so a second new key plugged into the same QEMU does not work (FIDO_ERR_UNKNOWN at its first
    credential); a key made before, plugged in later, does"""
    q = os.environ.get('QEMU') or os.path.join(QT, '..', 'src', 'qemu')
    # (-L: a QEMU copied out of its build tree, as fido-check.yml's cache keeps it, finds its firmware only so)
    r = subprocess.run([os.path.join(q, 'build', 'qemu-system-x86_64'), '-L', os.path.join(q, 'pc-bios'), '-machine', 'q35', '-nodefaults', '-display', 'none', '-S', '-monitor', 'stdio',
                        '-device', 'qemu-xhci,id=xh', '-device', f'canokey,bus=xh.0,file={f}'], input=b'quit\n', capture_output=True, timeout=60)
    n = os.path.getsize(f) if os.path.exists(f) else 0
    if not n: out('the key\'s state file was not made:', r.returncode, (r.stdout + r.stderr).decode(errors='replace')[-800:])
    return n
make_drive(DRV)
MADE = [fabricate(f) for f in CK.values()]; out('keys made:', MADE, 'bytes')
ok('0a. the two keys\' state files made, each in a QEMU of its own (CanoKey makes one new key per process)', all(MADE), MADE)
vm = None; ID = None; FK0 = None
try:
    if 'chromium' in STEPS:
        vm, g, up = boot('c'); js = jsfn(g); sh = lambda c, t=60, show=True: run(g, c, t, show)
        ok('0. the release starts (Chromium mode) with a CanoKey in a USB port', up)
        if not up: raise RuntimeError('did not start')
        end = time.time() + 600
        while time.time() < end and js("typeof acctNew=='function'&&typeof userLogin=='function'", 20) is not True: time.sleep(5)
        o = sh(SETUP + "pkill -f '[-]-rudolf-kiosk'; echo reloaded", 400)
        ok('0b. fidotool in place' + (' with this tree\'s files' if FIX else ''), 'fix=/dev' in o and (not os.path.isfile(f'{FD}/rudolfd') or 'rudolfd ours' in o), o)
        # 1. the key itself
        o = sh("lsusb 2>/dev/null | grep -i -E 'cano|20a0'; for d in /sys/bus/usb/devices/*-*; do [ -f $d/idVendor ] && echo usb $(basename $d) $(cat $d/idVendor):$(cat $d/idProduct) auth=$(cat $d/authorized) $(cat $d/product 2>/dev/null); done; "
               "for i in /sys/bus/usb/devices/*-*:*; do [ -f $i/bInterfaceClass ] && echo if $(basename $i) class=$(cat $i/bInterfaceClass) sub=$(cat $i/bInterfaceSubClass) proto=$(cat $i/bInterfaceProtocol); done; "
               "ls -la /dev/hidraw* 2>&1; /run/cano/fidotool info; cat /run/rudolf/usbhold/*.json 2>/dev/null | head -5", 60)
        HMAC = bool(re.search(r'^extensions .*\bhmac-secret\b', o, re.M)); ES = bool(re.search(r'^algorithms .*(^| )-7\b', o, re.M) or re.search(r'^algorithms( |$)', o, re.M))
        out('CanoKey gives hmac-secret:', HMAC)
        ok('1a. the CanoKey: a FIDO2 HID device (/dev/hidraw) libfido2 finds; its getInfo has FIDO_2_0 and hmac-secret (what Rudolf\'s keys need)',
           'hidraw' in o and re.search(r'^fido2 1$', o, re.M) and 'FIDO_2_0' in o and HMAC, o)
        if not HMAC: out('NOTE: this CanoKey firmware does not give hmac-secret: the rest tests what it can (no key can be added)')
        o = sh(f"/run/cano/fidotool setpin {PIN}; /run/cano/fidotool retries", 60)
        ok('1b. a PIN set on the key (as with its maker\'s tool): 8 tries', re.search(r'setpin FIDO_(OK|ERR_SUCCESS)', o) and re.search(r'^retries 8 ', o, re.M), o)
        time.sleep(20); end = time.time() + 600
        while time.time() < end and js("typeof acctNew=='function'&&typeof fidoSignin=='function'", 20) is not True: time.sleep(5)
        time.sleep(15); js("(()=>{const o=document.getElementById('oobe');if(o)o.remove();try{svj('bd95setup',1)}catch(e){};return 1})()")
        r = js("(async()=>{ACCTS.length=0;const b=await acctNew('boss','b1','admin');ACCTS.push(b);saveUser();return b.id})()", 120); ID = str(r); out('account', ID)
        r = js("(async()=>{try{const a=ACCTS.find(x=>x.n=='boss');if(USER)userLogout();USER=a;await userLogin(a,'b1');lastInput=Date.now();"
               "const L=document.getElementById('login');if(L)L.style.display='none';return 'in '+USER.n}catch(e){return 'ERR '+e.message}})()", 300)
        disk = wait_for(js, "!!(USER&&USER.disk&&hdOn())", 300); time.sleep(5)
        js("(()=>{HOME.DOCUMENTS['KEEP164.TXT']='mine, before the key';fsSave();fsFlush();return 1})()"); time.sleep(5)
        FK0 = js(FKHEX); ok('1c. the test account on the disk (its encrypted home folder), a file in it', disk is True and len(FK0 or '') == 64, (r, disk))
        st = jparse(api(sh, f'desktop/keys?acct={ID}')); out('desktop/keys:', st)
        ok('1d. rudolfd sees the key (libfido2: one device)', st.get('lib') and st.get('devs') == 1, st)
        # 2. Settings › Add: the password, the PIN; wrong PINs, the key's own lockout, the key plugged in again, the right PIN
        out('add:', open_add(js, 'CanoKey'))
        r = wait_for(js, "!!(document.querySelector('.fidoask')&&getComputedStyle(document.querySelector('.fidoask .fpin')).display!='none')", 90); vm.shot('pin-asked')
        ok('2a. Add: the password, then the key\'s PIN asked for (it has one)', r is True, (r, js(NOTES)))
        errs = []
        for i in range(3):
            nn = js("typeof NC!='undefined'?NC.length:0"); ask_fill(js, pin='000000'); time.sleep(2)
            wait_for(js, f"!document.querySelector('.fidodlg')&&((!!document.querySelector('.fidoask')&&{ASKERR}.length>0)||(typeof NC!='undefined'&&NC.length>{nn or 0}))", 90)
            errs.append((js(ASKERR), js(NOTES)))
            if i < 2 and not js("!!document.querySelector('.fidoask')"): break
        out('wrong PINs:', errs); vm.shot('pin-blocked')
        o = sh("/run/cano/fidotool retries", 30)
        ok('2b. a wrong PIN: "Wrong PIN", asked again', len(errs) >= 2 and 'Wrong PIN' in errs[0][0] and 'Wrong PIN' in errs[1][0], errs)
        time.sleep(3); blocked_msg = js(NOTES) if len(errs) > 2 else ''
        ok('2c. three wrong in a row: the key\'s own lockout, said as it is (unplug it, plug it in again), not "reset the key"',
           len(errs) > 2 and 'plug it in again' in str(blocked_msg) and 'reset the key' not in str(blocked_msg) and re.search(r'^retries 5 ', o, re.M), (errs[2:], blocked_msg, o))
        js("(()=>{document.querySelectorAll('.fidoask .n,.fidodlg .n').forEach(b=>b.click());return 1})()"); time.sleep(2)
        key(vm, 1); o = sh("/run/cano/fidotool retries", 30)
        ok('2d. the key plugged in again: its retries left are 8 - 3 (the key counted them)', re.search(r'^retries 5 FIDO_(OK|ERR_SUCCESS)', o, re.M), o)
        out('add:', open_add(js, 'CanoKey'))
        wait_for(js, "!!(document.querySelector('.fidoask')&&getComputedStyle(document.querySelector('.fidoask .fpin')).display!='none')", 90)
        ask_fill(js, pin=PIN)
        r = wait_for(js, "!!(USER.fido&&USER.fido.n==1&&USER.fks)", 120); vm.shot('added-1')
        o = sh(f"/run/cano/fidotool retries; stat -c '%a %U' /persist/etc/fido/{ID}.json", 30)
        ok('2. the right PIN: the key added (one key, the account keeps its box); the PIN\'s tries back to 8; the record root-only',
           r is True and re.search(r'^retries 8 ', o, re.M) and '600 root' in o, (r, js(NOTES), o))
        rec(sh, 'after 2')
        # 3. a second key: another state file, no PIN
        key(vm, 2); o = sh("/run/cano/fidotool info | grep -E '^(dev|options|retries)'", 30)
        out('add:', open_add(js, 'Spare CanoKey'))
        r = wait_for(js, "!!(USER.fido&&USER.fido.n==2)", 120); vm.shot('added-2')
        ok('3. a second key (another CanoKey, no PIN) in the port: added as the spare; two keys on the account', r is True, (r, js(NOTES), o))
        rec(sh, 'after 3')
        # 4. the spare removed; then refused
        st = jparse(api(sh, f'desktop/keys?acct={ID}')); spare = [k for k in st.get('keys', []) if 'Spare' in str(k.get('name'))]
        out('keys:', [(k.get('i'), k.get('name')) for k in st.get('keys', [])])
        if spare:
            js(f"(()=>{{fidoRemove({json.dumps(spare[0])});return 1}})()"); wait_for(js, "!!document.querySelector('.fidoask')", 30, 1); ask_fill(js)
        r = wait_for(js, "!!(USER.fido&&USER.fido.n==1)", 90)
        st = jparse(api(sh, f'desktop/keys?acct={ID}'))
        js("(()=>{try{saveUser();window.__rudolfLsFlush&&__rudolfLsFlush()}catch(e){}userLogout();showLogin();return 1})()"); time.sleep(5)
        js(SIGNIN + "('b1')")
        err = wait_for(js, f"/not one of this account/.test({DLG})", 90); vm.shot('spare-refused')
        js("(()=>{const d=document.querySelector('.fidodlg');d&&d.querySelector('.n').click();return 1})()"); time.sleep(3)
        ok('4. the spare removed in Settings: one key left; signing in with the spare: "not one of this account\'s keys", refused',
           r is True and len(st.get('keys', [])) == 1 and err is True and js("getComputedStyle(document.getElementById('login')).display!='none'") is True, (r, st, err, js(DLG)))
        rec(sh, 'after 4')
        sh("rm -f /run/rudolf/second-*", 20, False)
        # 5. the key pulled out mid-sign-in, then back
        key(vm, 0); js(SIGNIN + "('b1')")
        r1 = wait_for(js, f"/Plug in your security key/.test({DLG})", 90); vm.shot('pulled-out')
        key(vm, 1); js("(()=>{const y=document.querySelector('.fidodlg .y');if(y&&y.style.display!='none')y.click();return 1})()")
        r = wait_for(js, SIGNED, 120); fk = js(FKHEX); time.sleep(3)
        doc = js("HOME&&HOME.DOCUMENTS&&HOME.DOCUMENTS['KEEP164.TXT']")
        ok('5. the key pulled out mid-sign-in: "Plug in your security key"; plugged in again, Try again: signed in, the same file key, the file there',
           r1 is True and r is True and fk == FK0 and doc == 'mine, before the key', (r1, r, fk_sha(fk), fk_sha(FK0), doc, js(DLG)))
        rec(sh, 'after 5')
        # 6. the lock screen with the key; then the key plugged in again while locked (Part 13 holds new USB devices then)
        js("lockScreen()"); time.sleep(4)
        js("(()=>{const i=document.querySelector('#lockov .lkp');i.value='b1';i.dispatchEvent(new Event('input'));document.querySelector('#lockov .lku').click();return 1})()")
        lk = wait_for(js, "!document.getElementById('lockov')", 90)
        ok('6a. the lock screen: the password, then the key: unlocked', lk is True, (lk, js(DLG)))
        key(vm, 0); js("lockScreen()"); time.sleep(5); key(vm, 1); time.sleep(4)
        o = sh("for d in /sys/bus/usb/devices/*-*; do [ -f $d/idVendor ] && echo usb $(basename $d) $(cat $d/idVendor):$(cat $d/idProduct) auth=$(cat $d/authorized); done; ls /dev/hidraw* 2>&1; cat /run/rudolf/usbhold/held 2>/dev/null; ls /run/rudolf/usbhold 2>/dev/null", 30)
        js("(()=>{const i=document.querySelector('#lockov .lkp');i.value='b1';i.dispatchEvent(new Event('input'));document.querySelector('#lockov .lku').click();return 1})()")
        lk = wait_for(js, "!document.getElementById('lockov')", 90); vm.shot('lock-replugged'); m = js(DLG)
        waits('6b. the key pulled out, the screen locked, the key plugged in again while locked: the unlock reads it (Part 13 holds it: the owner decides)', lk is True, (lk, m, o))
        if lk is not True: js("(()=>{const d=document.querySelector('.fidodlg');d&&d.querySelector('.n').click();return 1})()")
        rec(sh, 'after 6')
        # 7. Guest
        o = api(sh, 'desktop/keys?acct=guest'); g1 = js("(async()=>String(await fidoSignin({n:'Guest',r:'guest'},'')))()")
        ok('7. Guest: offered no keys (rudolfd refuses its list; the page\'s second step skipped)', ' 400 ' in o and g1 == 'null', (o[-300:], g1))
        # to Native at the next start
        js("(async()=>{try{saveUser();fsFlush()}catch(e){}try{await homeChain}catch(e){}try{await __rudolfLsFlush()}catch(e){}return 1})()", 60); time.sleep(5)
        sh(f"echo native > /persist/etc/rudolf-desktop-engine; rm -f /persist/etc/rudolf-desktop-engine.failed; sync; ls -l /persist/etc/fido/", 60)
        vm.stop(); vm = None; time.sleep(3)
    if 'native' in STEPS and ID:
        vm, g, up = boot('n'); sh = lambda c, t=60, show=True: run(g, c, t, show)
        ok('8a. the computer restarted on Native', up)
        o = sh("for i in $(seq 1 60); do pgrep -f /usr/bin/rudolf-native >/dev/null && break; sleep 3; done; cat /run/rudolf/desktop-engine; " + SETUP + NATIVE_WRAP +
               "pkill -f 'rudolf-native --rudolf-kiosk'; for i in $(seq 1 60); do [ -s /tmp/nstate ] && break; sleep 2; done; head -4 /tmp/nstate", 400)
        st = sh("cat /tmp/nstate", 30, False)
        ok('8b. the Native desktop runs (its sign-in screen)', 'screen ' in st, o)
        time.sleep(8); vm.shot('native-signin'); g.q.type('b1'); time.sleep(0.5); g.q.key('ret')
        for _ in range(40):
            time.sleep(3); st = sh("cat /tmp/nstate", 30, False)
            if re.search(r'^user boss$', st, re.M): break
        vm.shot('native-in')
        s2 = jparse(api(sh, 'desktop/session')); lg = sh("grep -i -E 'key|fido' /run/rudolf/rudolfd.log | tail -5", 30, False)
        ok('8. Native\'s sign-in screen, the password typed: the key read (it answers at once), signed in; rudolfd\'s session has the same file key after the restart (hmac-secret gave the same value)',
           re.search(r'^user boss$', st, re.M) and fk_sha(s2.get('fk', '')) == fk_sha(FK0), (st[:500], fk_sha(s2.get('fk', '')), fk_sha(FK0), lg))
        sh("echo webkit > /persist/etc/rudolf-desktop-engine; rm -f /persist/etc/rudolf-desktop-engine.failed; sync", 60)
        vm.stop(); vm = None; time.sleep(3)
    if 'lite' in STEPS and ID:
        vm, g, up = boot('l'); sh = lambda c, t=60, show=True: run(g, c, t, show)
        ok('9a. the computer restarted on Lite', up)
        o = sh("for i in $(seq 1 60); do pgrep -f rudolf-webkit >/dev/null && break; sleep 3; done; cat /run/rudolf/desktop-engine; " + SETUP +
               "pkill -f '[-]-rudolf-kiosk'; sleep 5; for i in $(seq 1 60); do pgrep -f rudolf-webkit >/dev/null && break; sleep 3; done; pgrep -a -f rudolf-webkit | head -2", 400)
        ok('9b. the Lite desktop runs (WebKit)', 'webkit' in o, o)
        time.sleep(90); vm.shot('lite-signin')
        # unplugged first: refused, the home folder stays closed
        key(vm, 0); g.q.type('b1'); time.sleep(0.5); g.q.key('ret'); time.sleep(45); vm.shot('lite-nokey')
        o1 = sh(f"ls /run/rudolf/home-keys/ 2>&1", 30)
        g.q.key('esc'); time.sleep(3); key(vm, 1); time.sleep(3)
        g.q.type('b1'); time.sleep(0.5); g.q.key('ret')
        o2 = ''
        for _ in range(40):
            time.sleep(4); o2 = sh(f"ls /run/rudolf/home-keys/ 2>&1", 30, False)
            if ID in o2: break
        vm.shot('lite-in'); lg = sh("tail -8 /run/rudolf/rudolfd.log", 30, False)
        ok('9. Lite\'s sign-in screen (the page in WebKit), the password typed: with the key unplugged the home folder stays closed; plugged in: the key read, the home folder opened',
           ID not in o1 and ID in o2, (o1, o2, lg))
finally:
    if vm:
        try: vm.stop()
        except Exception: pass
shutil.rmtree(W, ignore_errors=True)   # (the keys' state files: a run's own)
out('%d/%d passed' % (sum(R), len(R)) + (f'; {len(WAITS)} waiting on the owner\'s decision' if WAITS else ''))
sys.exit(0 if R and all(R) else 1)
