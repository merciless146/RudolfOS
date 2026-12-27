# Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 9, item 4) in QEMU: the question of a live start (desktop/keep29.js), answered on a real live
# start: the newest beta's own system and boot files as a disc image on a USB stick, with this tree's page and Install beside's scripts put in their place, on a UEFI
# computer whose NVMe drive is laid out as Windows lays one out (GPT: EFI system partition, MSR, C: in NTFS, Windows' recovery partition)
# with free space after them. The setup is gone through and the account signs in, by the page's own boxes and buttons (cdp-eval):
#   1. "Install beside Windows", in its two steps: the stick keeps the files (the administrator, the job, Restart now); at the next start from
#      it the account signs in and is asked for the second step: the administrator's prompt, the plan, its own question and prompt, rudolfd's
#      job, which downloads the release (the internet is needed; LI_OFFLINE=1 stops there); Rudolf OS's three partitions are there and not one
#      byte of Windows' four, nor their entries in the table, has changed.
#   2. A new start with the same drive as it was: "Install on this computer" with "Encrypt the whole disk": the administrator refused first
#      (the drive untouched), then allowed; the passphrase; Bring your files' look at the disk; the job; the recovery key shown, a wrong one
#      refused, the right one typed back. On the drive afterwards: RUDOLFDATA is LUKS2; the passphrase opens it, the recovery key opens it,
#      another does not.
# (That such a drive then starts is fde164_q.py's and beside63_q.py's.) Test passwords only; nothing is published.
#   python3 liveinst165_q.py REL-DIR WWW-DIR   (REL-DIR: the release's vmlinuz, four layers, manifest.txt, manifest.sig, boot.iso; WWW-DIR:
#   iso/www, built; QEMU, QEMU_ACCEL and SB_PARTS as for the other checks here; root; sfdisk, mkntfs, mkfs.vfat, cryptsetup, nasm)
# Writes liveinst165.txt, screenshots (li*/), QEMU's logs.
import os, sys, time, re, subprocess, shutil, struct, json, hashlib
HERE = os.path.dirname(os.path.abspath(__file__)); QT = os.path.dirname(HERE); ISO = os.path.dirname(QT)
sys.path.insert(0, HERE); sys.path.insert(0, QT)
import sbvm
from guest import Guest
from ser import Ser
REL, WWW = (os.path.abspath(a) for a in sys.argv[1:3]); PARTS = os.environ.get('SB_PARTS', '/nonexistent'); MEM = int(os.environ.get('MEM', '4096'))
SLOW = float(os.environ.get('SLOW', '1'))   # (without KVM: every wait this many times longer)
OFFLINE = os.environ.get('LI_OFFLINE') == '1'   # (a machine without the internet: Install beside is followed as far as its download)
STEPS = os.environ.get('LI_STEPS', 'beside encrypt').split()
PW = 'live start 1'; PASS = 'four words of mine'
LOG = open('liveinst165.txt', 'w'); R = []; T0 = time.time()
def out(*a):
    s = f'[{int(time.time() - T0):5d}s] ' + ' '.join(str(x) for x in a); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def ok(n, c, d=''):
    R.append(bool(c)); out(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:1800] if d != '' and not c else '')); return bool(c)
def sh_(*a, **k): return subprocess.run(list(a), check=True, **k)
man = open(f'{REL}/manifest.txt').read(); mv = lambda k: re.search(rf'^{k} (.*)$', man, re.M).group(1)
W = os.path.abspath('wli'); shutil.rmtree(W, ignore_errors=True); os.makedirs(W)

# ---- the disc image: the beta's boot image with its layers put in, as mkdisc.sh lays a disc out (its signed start-up files as they are)
STICK = os.path.abspath('li-stick.img')
def make_stick():
    T = f'{W}/tree'; sh_(sys.executable, f'{ISO}/systools/iso_extract.py', f'{REL}/boot.iso', T, '--all', stdout=subprocess.DEVNULL)
    if os.path.exists(f'{T}/RUDOLF/BOOTONLY'): os.remove(f'{T}/RUDOLF/BOOTONLY')
    for n in ('base', 'chromium', 'desktop', 'modules'): shutil.copy(f'{REL}/{n}.sfs', f'{T}/RUDOLF/{n.upper()}.SFS')
    shutil.copy(f'{REL}/vmlinuz', f'{T}/BOOT/VMLINUZ'); shutil.copy(f'{REL}/manifest.txt', f'{T}/RUDOLF/MANIFEST.TXT'); shutil.copy(f'{REL}/manifest.sig', f'{T}/RUDOLF/MANIFEST.SIG')
    open(f'{T}/RUDOLF/RELEASE', 'w').write(''.join(f'{k} {mv(k)}\n' for k in ('serial', 'version', 'released', 'chromium', 'kernel')) + 'notes test\n')
    sums = []
    for d, _, fs in os.walk(T):
        for f in fs:
            p = os.path.join(d, f); r = os.path.relpath(p, T)
            if r != 'RUDOLF/SHA256': sums.append((r.lower(), hashlib.sha256(open(p, 'rb').read()).hexdigest()))
    open(f'{T}/RUDOLF/SHA256', 'w').write(''.join(f'{h}  {r}\n' for r, h in sorted(sums)))
    sh_('nasm', '-f', 'bin', '-o', f'{W}/mbr.bin', f'{ISO}/boot/mbr.asm')
    sh_(sys.executable, f'{ISO}/mkimage.py', 'iso', STICK, T, '--mbr', f'{W}/mbr.bin', '--boot', 'BOOT/RBOOT.BIN', '--kernel', 'BOOT/VMLINUZ', '--efi', 'EFI/EFIBOOT.IMG', '--label', 'RUDOLF_OS_' + mv('version').replace('.', '_').upper(), '--sums', 'RUDOLF/SHA256')
    shutil.rmtree(T); s = os.path.getsize(STICK); os.truncate(STICK, max(s, 4 << 30))   # (a stick with free space after the image)
# ---- the computer's drive, 60 GB (sparse)
G = 1 << 30; MB = 1 << 20; WINP = [(1, 1 * MB, 100 * MB), (2, 101 * MB, 16 * MB), (3, 117 * MB, 24 * G), (4, 117 * MB + 24 * G, 600 * MB)]
def make_disk(path):
    with open(path, 'wb') as f: f.truncate(60 * G)
    t = {1: 'C12A7328-F81F-11D2-BA4B-00A0C93EC93B', 2: 'E3C9E316-0B5C-4DB8-817D-F92DF00215AE', 3: 'EBD0A0A2-B9E5-4433-87C0-68B6B72699C7', 4: 'DE94BBA4-06D1-4D40-A16A-BFD50179D6AC'}
    nm = {1: 'EFI system partition', 2: 'Microsoft reserved partition', 3: 'Basic data partition', 4: ''}
    sh_('sfdisk', '-q', path, input='label: gpt\n' + ''.join(f'{n}: start={s // 512}, size={z // 512}, type={t[n]}' + (f', name="{nm[n]}"' if nm[n] else '') + '\n' for n, s, z in WINP), text=True)
    for n, s, z in WINP:
        if n == 2: continue
        f = f'{W}/p{n}'; open(f, 'wb').close(); os.truncate(f, z)
        if n == 1:
            sh_('mkfs.vfat', '-F', '32', '-n', 'SYSTEM', f, stdout=subprocess.DEVNULL)
            for d in ('EFI', 'EFI/Microsoft', 'EFI/Microsoft/Boot'): sh_('mmd', '-i', f, '::/' + d)
            open(f'{W}/b.efi', 'wb').write(b'MZ stand-in, starts nothing'); sh_('mcopy', '-i', f, f'{W}/b.efi', '::/EFI/Microsoft/Boot/bootmgfw.efi')
        else: sh_('mkntfs', '-F', '-Q', '-q', '-L', 'Windows' if n == 3 else 'Recovery', f, stdout=subprocess.DEVNULL)
        sh_('dd', f'if={f}', f'of={path}', 'bs=1M', f'seek={s // MB}', 'conv=notrunc,sparse', 'status=none'); os.remove(f)
def table(path):
    j = json.loads(subprocess.run(['sfdisk', '-J', path], capture_output=True, text=True, check=True).stdout)['partitiontable']['partitions']
    return [(int(re.search(r'(\d+)$', p['node']).group(1)), p['start'], p['size'], p['type'], p['uuid'], p.get('name', '')) for p in j]
def winmap(path):   # {(partition, KiB in it): its hash} of every byte of Windows' partitions, 4 KiB at a time; all zeros is as a hole: left out
    m = {}
    with open(path, 'rb') as f:
        for n, s, z in WINP:
            p, e = s, s + z
            while p < e:
                try: d = os.lseek(f.fileno(), p, os.SEEK_DATA)
                except OSError: break
                p = d // MB * MB
                if p >= e: break
                f.seek(p); b = f.read(MB)
                for k in range(0, MB, 4096):
                    c = b[k:k + 4096]
                    if c.strip(b'\0'): m[n, (p + k - s) // 1024] = hashlib.sha256(c).digest()
                p += MB
    return m
def windiff(a, b): return sorted(k for k in set(a) | set(b) if a.get(k) != b.get(k))
# ---- this tree's page, on a drive of its own
FIX = os.path.abspath('li-page.img'); LIBS = ['bootfiles.sh', 'besideinst.sh']   # (and Install beside's scripts: the beta's own may be older)
def make_fix():
    T = f'{W}/fix'; os.makedirs(T); shutil.copy(f'{WWW}/index.html', T); shutil.copytree(f'{WWW}/a', f'{T}/a')
    os.makedirs(f'{T}/lib')
    for n in LIBS: shutil.copy(f'{ISO}/sys/root/usr/lib/rudolf/{n}', f'{T}/lib')
    sh_('truncate', '-s', '256M', FIX); sh_('mkfs.ext4', '-q', '-F', '-L', 'LI165PAGE', '-d', T, FIX); shutil.rmtree(T)

class Live:
    """a live start with the page of this tree, the setup gone through, the account Ann signed in"""
    def __init__(s, tag, disk):
        s.vm = sbvm.VM('li' + tag, PARTS, [], secure=False, nvram=True, mem=MEM, extra=[   # (nvram: without a chip for its variables OVMF writes a file of its own, NvVars, into Windows' EFI system partition)
           
            '-kernel', f'{REL}/vmlinuz', '-append', 'quiet loglevel=3 consoleblank=0 rudolf.debug=1',
            '-drive', f'file={disk},format=raw,if=none,id=nv', '-device', 'nvme,drive=nv,serial=laptop165',
            '-device', 'qemu-xhci,id=xh', '-drive', f'file={STICK}.{tag},format=raw,if=none,id=us', '-device', 'usb-storage,bus=xh.0,drive=us,serial=li165stick',
            '-drive', f'file={FIX},format=raw,if=none,id=fx,readonly=on', '-device', 'virtio-blk-pci,drive=fx',
            '-netdev', 'user,id=u0,ipv6=off', '-netdev', 'hubport,id=h1,hubid=0,netdev=u0'])
        g = s.g = Guest.__new__(Guest); g.N = s.vm.name; g.s = Ser(s.vm.ser_path); g.q = s.vm.q; g.s.read(0.3); s.n = 0
    def up(s, t=900, test='true'):
        end = time.time() + t * SLOW
        while time.time() < end:
            try:
                if 'ready' in s.g.sh(f'{test} && echo re""ady', 8): return True
            except OSError: pass
            time.sleep(4)
        return False
    def sh(s, c, t=60, show=True):
        f = f'{W}/c.sh'; open(f, 'w').write(c + '\n'); s.g.put(f, '/tmp/cli.sh', '644'); o = s.g.sh('sh /tmp/cli.sh 2>&1', t * SLOW)
        if show: out('$', c[:140].replace('\n', ' ; ')); out(o.rstrip()[-1500:])
        return o
    def js(s, e, t=60):
        f = f'{W}/e.js'; open(f, 'w').write(e); s.g.put(f, '/tmp/eli.js', '644'); o = s.g.sh('cdp-eval "$(cat /tmp/eli.js)" 2>&1', t * SLOW); m = re.search(r'\{"id":1.*\}', o)
        if not m: return ('ERR', o[-300:])
        try: r = json.loads(m.group(0)).get('result', {})
        except ValueError: return ('ERR', o[-300:])
        return ('EXC', str(r['exceptionDetails'])[:400]) if 'exceptionDetails' in r else r.get('result', {}).get('value')
    def until(s, e, t=60, every=3):
        end = time.time() + t * SLOW; v = None
        while time.time() < end:
            v = s.js(e)
            if v and not isinstance(v, tuple): return v
            time.sleep(every)
        out('waited in vain for', e[:160], '->', v); return None
    def shot(s, n):
        try: s.vm.shot(n)
        except Exception as e: out('no picture', n, e)
    def place(s, ready):
        """this tree's page put in the release's place, for this start"""
        s.until("location.href", 400, 5)
        s.sh("mkdir -p /tmp/fx /tmp/wa; D=$(findfs LABEL=LI165PAGE 2>/dev/null || echo /dev/vda); mount -o ro $D /tmp/fx; WWW=/usr/share/rudolf/www; cp /tmp/fx/index.html /tmp/page.html; chmod 644 /tmp/page.html; "
             "cp -a $WWW/a/. /tmp/wa/; cp /tmp/fx/a/* /tmp/wa/; mount --bind /tmp/page.html $WWW/index.html && mount --bind /tmp/wa $WWW/a && echo placed; "
             "mkdir -p /tmp/wl; cp /tmp/fx/lib/* /tmp/wl/; chmod 755 /tmp/wl/*; for f in " + ' '.join(LIBS) + "; do mount --bind /tmp/wl/$f /usr/lib/rudolf/$f && echo placed $f; done; cat /run/rudolf/desktop-url /run/rudolf/desktop-engine", 120)
        s.js("setTimeout(()=>location.reload(),200)"); time.sleep(5)
        up = s.until("typeof kfDisks=='function'&&" + ready, 300, 5); s.js(HELP); return bool(up)
    def sign(s):
        s.js("(async()=>{lu.value='Ann';__typ(lp,%s);document.querySelector('#lg').click()})()" % json.dumps(PW))
        return bool(s.until("!!USER&&USER.n=='Ann'", 90))
    def desk(s):
        """the setup's first half, and the sign-in"""
        if not s.place("!!document.querySelector('#oobe .nx')"): return False
        s.shot('setup')
        s.js("(async()=>{const O=x=>document.querySelector('#oobe '+x);O('.nx').click();await __w(300);O('.nx').click();await __w(500);__typ(O('.nm'),'Ann');__typ(O('.p1'),%s);__typ(O('.p2'),%s);O('.nx').click()})()" % (json.dumps(PW), json.dumps(PW)))
        if not s.until("(document.querySelector('#oobe h2')||{}).textContent=='Privacy'", 60): return False
        s.js("(async()=>{document.querySelector('#oobe .nx').click();await __w(500);document.querySelector('#oobe .nx').click()})()")
        if not s.until("!document.querySelector('#oobe')", 60): return False
        return s.sign()
    def allow(s, yes=True, t=60):
        """the administrator's prompt answered: the password typed and Allow, or Cancel; what it asked"""
        w = s.until("(e=>e&&e.closest('.rmbox').querySelector('.rmr').textContent)(document.querySelector('.rmodal .ep'))", t)
        if w: s.js("(()=>{const b=document.querySelector('.rmodal .ep').closest('.rmbox');" + (f"__typ(b.querySelector('.ep'),{json.dumps(PW)});b.querySelector('.ey').click()" if yes else "b.querySelector('.en').click()") + "})()")
        return w or ''
    def off(s):
        try: s.g.sh('sync', 60 * SLOW)
        except OSError: pass
        s.vm.stop()
HELP = """window.__w=ms=>new Promise(r=>setTimeout(r,ms));window.__typ=(el,t)=>{el.focus();for(const ch of t){const n=el.value.length;try{el.setSelectionRange(n,n)}catch(e){}
el.dispatchEvent(new InputEvent('beforeinput',{inputType:'insertText',data:ch,bubbles:true}));el.value+=ch;try{el.setSelectionRange(el.value.length,el.value.length)}catch(e){}el.dispatchEvent(new InputEvent('input',{inputType:'insertText',data:ch,bubbles:true}))}};1"""
WAYS = "[...document.querySelectorAll('.kfq input[name=kfw]')].map(r=>r.value+(r.checked?'*':'')).join()"
JOB = "(async()=>{const j=await rd('job');return j.running?'':JSON.stringify([j.name,j.status,(j.log||'').slice(-900)])})()"

out('release', mv('serial'), mv('version')); make_stick(); make_fix(); DISK = os.path.abspath('li-disk.img'); make_disk(DISK)
T1, S1 = table(DISK), winmap(DISK); out('the drive:', T1)
def start(tag):
    for f, t in ((STICK, f'{STICK}.{tag}'), (DISK, f'{DISK}.{tag}')): sh_('cp', '--sparse=always', f, t)
    v = Live(tag, f'{DISK}.{tag}')
    if not ok(f'{tag}: a live start, this tree\'s page, the setup gone through and the account signed in', v.up() and v.desk()): v.shot('failed'); v.sh('tail -5 /run/rudolf/session.log; cat /run/rudolf/desktop-url'); return v, False
    q = v.until("(()=>{const o=document.querySelector('.kfq');return o&&" + WAYS + "})()", 90); v.shot('question')
    ok(f'{tag}: a moment later it asks, once: this disk, beside Windows, or the stick; nothing chosen beforehand', q == 'disk,beside,keep' and v.js("document.querySelector('.kfq .ok').disabled") is True, [q, v.sh("busybox wget -q -O- http://127.0.0.1:8080/ >/dev/null; blkid", show=False)])
    return v, bool(q)
if 'beside' in STEPS:
    v, go = start('beside')
    if go:
        v.js("document.querySelector('.kfq input[value=beside]').click();document.querySelector('.kfq .ok').click()")
        w = v.allow(); ok('beside, step one: Continue asks the administrator for the stick to keep the files', 'Keep files on this drive' in w, w)
        k = v.until("(b=>b&&!b.disabled)([...document.querySelectorAll('.rmodal button')].find(b=>b.textContent=='Restart now'))", 300, 5); v.shot('kept')
        ok('beside, step one: they are kept, and Restart now is offered', k, v.js(JOB))
        v.js("[...document.querySelectorAll('.rmodal button')].find(b=>b.textContent=='Restart now').click()"); time.sleep(20 * SLOW)
        go = ok('beside, step two: restarted from the stick, which keeps its files now, with the account', v.up(900, '[ -e /run/rudolf/persistent ]') and v.place("getComputedStyle(document.querySelector('#login')).display!='none'") and v.sign(), v.js("location.href"))
    if go:
        q = v.until("(e=>e&&e.textContent)(document.querySelector('.kfq .rmbox'))", 90) or ''; v.shot('question-two')
        ok('beside, step two: it asks for the second step, naming the drive', 'beside Windows now' in q and 'nvme0n1' in q, [q, v.js("JSON.stringify([RD.live,localStorage.getItem('rudolf.kfBeside')])"), v.js("(async()=>JSON.stringify([await rd('info'),await rd('disks'),await kfDisks(true)]))()")])
        v.js("document.querySelector('.kfq .ok').click()")
        w = v.allow(); ok('beside, step two: Continue goes to Install beside\'s own administrator prompt, for this drive', 'beside the other systems on nvme0n1' in w, w)
        p = v.until("(e=>e&&/The plan can be done|Nothing was written/.test(e.textContent)&&e.textContent)(document.querySelector('.bsplan'))", 90) or ''; v.shot('plan')
        ok('beside: the plan of the real drive, shown before anything is written', 'The plan can be done' in p and 'Windows (NTFS)' in p, p)
        v.js("document.querySelector('.bsgo').click()"); v.until("!!document.querySelector('.sdlg')", 30); v.js("[...document.querySelectorAll('.sdlg button')].find(b=>b.textContent=='Install beside').click()")
        w = v.allow(); j = v.until(JOB.replace("j.running?''", "j.running||j.name!='install'?''"), 1500, 10) or ''; out(j); v.shot('beside-done')
        if OFFLINE: ok('beside: (no internet here) refused at the download, in plain words', j and json.loads(j)[1] == 16 and 'could not be downloaded' in j, j)
        else: ok('beside: installed', j and json.loads(j)[1] == 0, j)
    v.off(); d = f'{DISK}.beside'; T2 = table(d); out('after:', T2)
    if OFFLINE: ok('beside: the partition table is as it was', T2 == T1, T2)
    else: ok('beside: Rudolf OS\'s three partitions are on the drive, Windows\' four entries as they were', T2[:4] == T1 and [x[5] for x in T2[4:]] == ['RUDOLFBOOT', 'RUDOLFMEDIA', 'RUDOLFDATA'], T2)
    df = windiff(S1, winmap(d)); ok('beside: not one byte of Windows\' partitions changed', not df, f'{len(df)} blocks of 4 KiB, (partition, KiB in it): {df[:40]}')
    if not os.environ.get('LI_KEEP'): os.remove(d)
if 'encrypt' in STEPS:
    v, go = start('encrypt'); key = ''
    if go:
        pick = "document.querySelector('.kfq input[value=disk]').click();if(!document.querySelector('.kfen').checked)document.querySelector('.kfen').click();document.querySelector('.kfq .ok').click()"
        ok('encrypt: that Windows is on this disk is said', v.js("(()=>{document.querySelector('.kfq input[value=disk]').click();const e=document.querySelector('.kfw');return !!e.offsetParent&&/Windows is on this disk/.test(e.textContent)})()") is True)
        v.shot('encrypt'); v.js(pick)
        ok('encrypt: Continue opens the encrypted installation\'s own window', v.until("!!document.querySelector('.fde64w .fdego')", 60))
        fill = f"(()=>{{const W=document.querySelector('.fde64w');W.querySelector('.fdep1').value=W.querySelector('.fdep2').value={json.dumps(PASS)};W.querySelector('.fdego').click()}})()"
        v.js(fill); w = v.allow(False); time.sleep(4 * SLOW); s = v.js(JOB)
        ok('encrypt: the administrator\'s prompt names the drive; refused: no job', 'nvme0n1' in w and 'EVERYTHING' in w and '"install"' not in str(s), [w, s])
        v.js(fill); w = v.allow()
        b = v.until("(()=>{if(document.querySelector('.fde64w .fdejob')&&document.querySelector('.fde64w .fdejob').style.display=='block')return'job';const g=document.querySelector('.brdlg .brgo');return g&&!g.disabled&&g.textContent})()", 180); out('Bring your files:', b)
        if b != 'job':
            v.shot('bring'); v.js("(()=>{const e=document.querySelector('.brdlg input[value=erase]');if(e&&!e.checked)e.click();document.querySelector('.brdlg .brgo').click()})()")
        key = v.until("(e=>e&&e.textContent)(document.querySelector('.fde64w .fdekey'))", 1500, 10) or ''; out(v.js(JOB)); v.shot('key' if not key else 'key-shown')
        if ok('encrypt: installed, and the recovery key is shown', re.fullmatch(r'[A-Za-z0-9-]{20,}', key), v.js("(document.querySelector('.fde64w')||{}).textContent")):
            v.js("document.querySelector('.fdenext').click()"); v.until("!!document.querySelector('.fderk')", 30)
            ty = lambda k: v.js(f"(()=>{{document.querySelector('.fderk').value={json.dumps(k)};document.querySelector('.fdecheck').click()}})()")
            ty(key[:-1] + ('b' if key[-1] != 'b' else 'c')); m = v.until("(document.querySelector('.fde64w .fdem')||{}).textContent", 60)
            ok('encrypt: a wrong key typed back is refused', m and 'not the recovery key' in m, m)
            ty(key); ok('encrypt: the right one ends it', v.until("!!document.querySelector('.fde64w .fdeok')", 60)); v.shot('encrypt-done')
    v.off(); d = f'{DISK}.encrypt'; o = subprocess.run(['sfdisk', '-J', d], capture_output=True, text=True).stdout; out(o)
    try: p = [x for x in json.loads(o)['partitiontable']['partitions'] if x['size'] > 20 * G // 512][0]; off = p['start'] * 512
    except Exception as e: p = None; out(e)
    if ok('encrypt: the drive is Rudolf OS\'s alone', p and not re.search('Microsoft|EBD0A0A2', o), o):
        L = subprocess.run(['losetup', '-f', '--show', '-o', str(off), '--sizelimit', str(p['size'] * 512), d], capture_output=True, text=True).stdout.strip()
        dump = subprocess.run(['cryptsetup', 'luksDump', L], capture_output=True, text=True).stdout
        ok('encrypt: RUDOLFDATA is a LUKS2 volume', re.search(r'Version:\s+2', dump) and re.search(r'Label:\s+RUDOLFDATA', dump), dump[:600])
        op = lambda k: subprocess.run(['cryptsetup', 'open', '--test-passphrase', '--key-file', '-', L], input=k.encode(), capture_output=True).returncode
        ok('encrypt: the passphrase opens it, the recovery key shown opens it, another does not', op(PASS) == 0 and key and op(key) == 0 and op('not the passphrase') != 0, [op(PASS), op(key) if key else None])
        sh_('losetup', '-d', L)
    os.remove(d)
n = sum(R); out(f'{n}/{len(R)} passed'); sys.exit(0 if n == len(R) else 1)
