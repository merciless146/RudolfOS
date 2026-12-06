# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 29, item 5) in QEMU: what suspending a workspace gives back, measured on the real system
# (the plan: "measured in QEMU first"). UEFI, Secure Boot off, the release's own kernel and its system in slot a (as formatusb163_t.py),
# 3 GB of memory as the Vivobook has; an account made and signed in, so it has its own Linux user and session. Then, as that user:
# three heavy programs (fixtures/memhog.c: 300, 250 and 200 MiB, each a third random, a third text, a third mostly empty, as a
# program's memory is) in stand-in Flatpak sandboxes (/run/user/UID/.flatpak), two with their windows in workspace 2, one with a
# window in workspace 3 too. This tree's rudolf-memguard (built static here) is put in place of the release's, and run as rudolfd's
# apps/hold runs it (--hold UID ws2 FILE), then --release; the numbers each time:
#   - the System monitor's "used" (rudolfd's stats: total less available), the compressed swap's use (zram's own figures: what it
#     holds and what that takes in memory), the desktop's memory group (memory.current), and each program's own (VmRSS, VmSwap);
#   - before, held (at once and 10 s later), let go, and used again (each program reads all its memory: how long it takes to come
#     back from the compressed swap).
# Writes wshold163.txt (the numbers, and PASS/FAIL for what must hold: the two held, the third kept, frozen, their memory out,
# all three running again after). Not measured here: Oracle's tabs (they sleep as 1.6.3 Part 4 measured, orasleep63.js), the
# desktop's own windows (their memory is the desktop page's, measured by the page's own figures, domWeight).
#   python3 wshold163_q.py REL-DIR   (SB_PARTS, QEMU and QEMU_ACCEL as for formatusb163_t.py; root; gcc for the static builds)
import os, sys, time, re, json, subprocess, shutil, struct, base64, gzip
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE); ISO = os.path.dirname(QT)
sys.path.insert(0, os.path.join(QT, 'sb')); sys.path.insert(0, QT); sys.path.insert(0, ISO)
import sbvm
from guest import Guest
from ser import Ser
REL = os.path.abspath(sys.argv[1]); PARTS = os.environ.get('SB_PARTS', '/nonexistent'); MEM = int(os.environ.get('MEM', '3072'))
LOG = open('wshold163.txt', 'w'); R = []
def out(*a):
    s = ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:700] if d != '' and not c else ''))
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
DMB = 3000; DRV = os.path.abspath('int163ws.img'); W = os.path.abspath('w163ws')
shutil.rmtree(W, ignore_errors=True); os.makedirs(W)
# the static programs put in the guest: this tree's memguard and the stand-in program
for src, dst, extra in ((os.path.join(ISO, 'sys', 'rudolf-memguard.c'), 'mg', ['-w']), (os.path.join(HERE, 'fixtures', 'memhog.c'), 'memhog', [])):
    subprocess.run(['gcc', '-O2', '-static', '-s'] + extra + ['-o', os.path.join(W, dst), src], check=True)
    with open(os.path.join(W, dst), 'rb') as f, gzip.open(os.path.join(W, dst + '.gz'), 'wb', 9) as g: g.write(f.read())

def make_drive(path):
    start = 2048
    with open(path, 'wb') as f: f.truncate((start + DMB * 2048 + 2048) * 512); f.seek(510); f.write(b'\x55\xAA')
    T = os.path.abspath('drive163ws.tree'); shutil.rmtree(T, ignore_errors=True)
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

def boot(tag):
    extra = ['-drive', f'file={DRV},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=rudolf163ws',
             '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.slot=a rudolf.debug=1']
    vm = sbvm.VM('w163ws' + tag, PARTS, [], secure=False, mem=MEM, extra=extra)
    g = Guest.__new__(Guest); g.N = vm.name; g.s = Ser(vm.ser_path); g.q = vm.q; g.s.read(0.3)
    time.sleep(30); end = time.time() + 900; up = False
    while time.time() < end:
        try:
            if 'ready' in g.sh('echo ready', 8): up = True; break
        except OSError: pass
        time.sleep(4)
    return vm, g, up
def run(g, c, t=180):
    f = os.path.join(W, 'c163ws.sh'); open(f, 'w').write(c + '\n'); g.put(f, '/tmp/c163ws.sh', '644')
    return g.sh('sh /tmp/c163ws.sh 2>&1', t)
INIT_JS = "(()=>{const o=document.getElementById('oobe');if(o)o.remove();try{svj('bd95setup',1)}catch(e){}};return 1})()"
def jsf(g):
    def js(e, t=90):
        for _ in range(4):
            r = g.js(e, t)
            if not (isinstance(r, tuple) and (r[0] == 'ERR' or (r[0] == 'EXC' and 'ReferenceError' in str(r[1])))): return r
            time.sleep(15)
        return r
    return js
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
# the figures, as JSON from the guest (kB unless said)
FIG = r"""fig() { MT=$(sed -n 's/^MemTotal: *\([0-9]*\).*/\1/p' /proc/meminfo); MA=$(sed -n 's/^MemAvailable: *\([0-9]*\).*/\1/p' /proc/meminfo)
 Z=$(cat /sys/block/zram0/mm_stat 2>/dev/null); DG=$(cat /sys/fs/cgroup/desktop/memory.current 2>/dev/null || echo 0)
 printf '{"total":%s,"avail":%s,"used":%s,"zramOrig":%s,"zramMem":%s,"desktop":%s,"progs":[' $MT $MA $((MT-MA)) $(( $(echo $Z | cut -d' ' -f1)0 / 10240 )) $(( $(echo $Z | cut -d' ' -f3)0 / 10240 )) $((DG/1024))
 s=; for p in $(head -qn1 /tmp/ws163/*.pid 2>/dev/null); do r=$(awk '/^VmRSS:/{print $2}' /proc/$p/status); w=$(awk '/^VmSwap:/{print $2}' /proc/$p/status); x=$(sed 's/.*) \(.\).*/\1/' /proc/$p/stat); printf '%s{"pid":%s,"rss":%s,"swap":%s,"state":"%s"}' "$s" $p ${r:-0} ${w:-0} $x; s=,; done; echo ']}'; }
"""
def figs(g, label):
    o = run(g, FIG + 'fig', 60); m = re.search(r'\{"total".*\}', o)
    try: j = json.loads(m.group(0))
    except Exception: out(label, 'no figures:', o[-300:]); return {}
    mb = lambda k: round(j[k] / 1024)
    out(f"{label}: used {mb('used')} MB of {mb('total')} MB (available {mb('avail')} MB); compressed swap holds {mb('zramOrig')} MB in {mb('zramMem')} MB; "
        f"the desktop's group {mb('desktop')} MB; programs " + ', '.join(f"{p['pid']}: {round(p['rss']/1024)} MB in memory, {round(p['swap']/1024)} MB in swap ({p['state']})" for p in j['progs']))
    return j

vm = None
try:
    vm, g, up = boot('a'); js = jsf(g)
    if not up: out('FAIL the system did not start'); raise SystemExit
    end = time.time() + 600
    while time.time() < end and js("typeof acctNew=='function'&&typeof userLogin=='function'", 20) is not True: time.sleep(5)
    js(INIT_JS)
    r = js("(async()=>{ACCTS.length=0;const b=await acctNew('boss','b1','admin');ACCTS.push(b);saveUser();return b.id})()", 180)
    out('account:', r); out('sign-in:', signin(js, 'boss', 'b1'))
    time.sleep(20)
    o = run(g, "S=$(cat /run/rudolf/home-session); echo session=$S; sed -n \"s/^$S \\([0-9]*\\).*/uid=\\1/p\" /persist/etc/rudolf/account-users; ls -d /run/user/* ; cat /proc/swaps; uname -r", 60); out(o)
    m = re.search(r'^uid=(\d+)', o, re.M)
    ok('1. the account has its own Linux user (an account signed in, its session)', m, o)
    if not m: raise SystemExit
    UID = int(m.group(1))
    for n in ('mg', 'memhog'): out(g.put(os.path.join(W, n + '.gz'), f'/tmp/{n}.gz', '644').strip()); run(g, f'gunzip -f /tmp/{n}.gz && chmod 755 /tmp/{n}', 60)
    # three heavy programs as the account's user, each in a stand-in sandbox of its own
    o = run(g, f"""mkdir -p /tmp/ws163 && chmod 777 /tmp/ws163; U=$(sed -n 's/^\\([^:]*\\):[^:]*:{UID}:.*/\\1/p' /etc/passwd); echo user=$U
for a in 'Painter 300' 'Editor 250' 'Chat 200'; do set -- $a; su -s /bin/sh $U -c "/tmp/memhog $2 /tmp/ws163/$1.pid </dev/null >/dev/null 2>&1 &"; done
sleep 25; mkdir -p /run/user/{UID}/.flatpak; i=0; for a in Painter Editor Chat; do i=$((i+1)); d=/run/user/{UID}/.flatpak/ws163-$i; mkdir -p $d; head -1 /tmp/ws163/$a.pid > $d/pid; printf '[Application]\\nname=org.example.%s\\n' $a > $d/info; done
for f in /tmp/ws163/*.pid; do echo $f $(cat $f) $(stat -c %u /proc/$(head -1 $f)); done""", 240)
    out(o)
    ok('2. three heavy programs run as the account\'s user', len(re.findall(rf' {UID}$', o, re.M)) == 3, o)
    before = figs(g, 'Before (three programs open, workspace 2 shown)')
    open(os.path.join(W, 'req'), 'w').write('I\t1c00003\t0\tPainter\tpainter\t0\t\nI\t1c00009\t0\tEditor\teditor\t0\t\nI\t1c0000f\t0\tChat\tchat\t0\t\nO\t2a00001\t0\tChat\tchat\t0\t\n')
    g.put(os.path.join(W, 'req'), '/tmp/ws163/req', '600')
    t0 = time.time(); o = run(g, f"time /tmp/mg --hold {UID} ws2 /tmp/ws163/req", 300); dt = time.time() - t0; out('hold:', o.strip())
    m = re.search(r'\{"ok".*\}', o); j = json.loads(m.group(0)) if m else {}
    h = {x['name']: x for x in j.get('held', [])}; k = {x['name']: x for x in j.get('kept', [])}
    ok('3. Painter and Editor held (their windows all in workspace 2), Chat kept (a window in workspace 3)', sorted(h) == ['Editor', 'Painter'] and 'Chat' in k, j)
    ok('4. frozen by the kernel\'s freezer, their memory pushed out', j.get('frozen') and j.get('pagedOut') and j.get('after', 1) < j.get('before', 0) // 4, j)
    held = figs(g, 'Held, at once'); time.sleep(10); held10 = figs(g, 'Held, 10 s later')
    o = run(g, f"/tmp/mg --release {UID} ws2", 120); out('release:', o.strip())
    ok('5. let go: both running again', '"processes":2' in o and all(p['state'] != 'T' for p in figs(g, 'Let go, at once').get('progs', [])), o)
    run(g, "for f in /tmp/ws163/*.pid; do kill -USR1 $(head -1 $f); done; sleep 20", 120)
    used = figs(g, 'Used again (each program read all its memory)')
    o = run(g, "for f in /tmp/ws163/*.pid; do echo $(basename $f .pid) $(grep used $f); done", 60); out(o)
    if before and held10 and used:
        fr = (before['used'] - held10['used']) / 1024; moved = (j.get('before', 0) - j.get('after', 0)) / 1048576
        out(f"RESULT: the two programs held had {j.get('before',0)/1048576:.0f} MB in memory, {j.get('after',0)/1048576:.0f} MB after ({moved:.0f} MB pushed out to the compressed swap); "
            f"the System monitor's used fell by {fr:.0f} MB ({before['used']/1024:.0f} -> {held10['used']/1024:.0f} MB); the compressed swap grew by "
            f"{(held10['zramMem']-before['zramMem'])/1024:.0f} MB to hold them; holding took {dt:.1f} s; used again: {used['used']/1024:.0f} MB")
        ok('6. suspending gave memory back (the System monitor\'s used fell by at least a third of what the two held had)', fr * 1048576 >= j.get('before', 0) / 3, f'{fr:.0f} MB')
finally:
    if vm: vm.stop()
    out(f"{sum(R)} of {len(R)} passed"); LOG.close()
sys.exit(0 if R and all(R) else 1)
