#!/usr/bin/env python3
"""1.6.5 (docs/plan-1.6.5.md Part 1; docs/measured-boot-1.6.5.md): what the TPM is told on each way Rudolf OS starts, in QEMU with
OVMF (Secure Boot on, Microsoft's keys, the Rudolf OS certificate in shim's list as on a real computer) and swtpm. The start-up
files are the releases' own, signed as they are; no program of Rudolf OS is changed. What is extended is read from swtpm's own
log of the commands it was sent, so nothing in the started system has to be trusted for it.

  1 to 5    PCR 11 worked out from the file alone (predict(), as the release's build will) is the one measured, for rudolf.efi and
            recovery.efi of each release, and no two are the same; PCR 7 is the same for all of them
  6, 7      another entry of the menu, and the same files on a USB stick: PCR 7 and PCR 11 unchanged
  8 to 10   started through another trusted certificate, or with Secure Boot off: PCR 7 differs
  11        no EFI/rudolf/rudolf.efi (a power cut while the start-up changes it): the menu starts Recovery's file
  12 to 14  a signed policy carried in the file (.pcrsig): PCR 11 unchanged, the start-up finds it in /.extra; the handover to
            another kernel arrives and both PCRs are as they were (Secure Boot off here, for the start-up's shell)

  pcr165_q.py PARTS REL [REL...]   PARTS: the pinned Secure Boot parts and OVMF's two files; REL: a folder with a release's boot.iso
                                   and vmlinuz; GRUB=FILE: a grubx64.efi signed by Ubuntu (else case 8 is left out)
Test keys are made here and go with the run's folder. QEMU_ACCEL (default tcg,thread=multi). Needs qemu-system-x86_64, swtpm,
virt-fw-vars, sbsigntool, mtools, xorriso, objcopy, openssl."""
import hashlib, importlib.util, os, re, shutil, socket, struct, subprocess, sys, tempfile, threading, time

HERE = os.path.dirname(os.path.abspath(__file__)); ISO = os.path.dirname(os.path.dirname(HERE))
spec = importlib.util.spec_from_file_location('mkuki', os.path.join(ISO, 'systools', 'mkuki.py'))
mkuki = importlib.util.module_from_spec(spec); spec.loader.exec_module(mkuki)
CERT = os.path.join(ISO, 'boot', 'sb', 'rudolf-sb.crt'); GUID = '0f4b3c3a-0000-4000-8000-526f646f6c66'
# the order systemd's stub 255 measures a bundle's sections in, each as its name and then its content; .pcrsig never
ORDER = ['.linux', '.osrel', '.cmdline', '.initrd', '.splash', '.dtb', '.uname', '.sbat', '.pcrpkey']
sha = lambda b: hashlib.sha256(b).digest()
W = tempfile.mkdtemp(prefix='pcr165.'); n = bad = 0


def run(*a):
    p = subprocess.run(a, capture_output=True, text=True)
    if p.returncode:
        raise SystemExit(f'FAIL {" ".join(a)}\n{p.stderr[-600:]}')
    return p.stdout


def case(what, ok, seen=''):
    global n, bad
    n += 1; bad += not ok; print(f'{"PASS" if ok else "FAIL"} {n}. {what}{"" if ok else ": " + str(seen)}'); sys.stdout.flush()


def predict(efi):
    v = bytes(32); have = [s[0] for s in mkuki.sections(efi)]
    for s in ORDER:
        if s in have:
            out = f'{W}/section'; open(out, 'wb').close(); run('objcopy', '-O', 'binary', '--only-section=' + s, efi, out)
            for d in (s.encode() + b'\0', open(out, 'rb').read()):
                v = sha(v + sha(d))
    return v.hex()


def extends(log):
    """the PCR_Extend commands in swtpm's log: [(pcr, its SHA-256 digest)]"""
    cmds = []; cur = None
    for l in open(log, errors='replace'):
        m = re.match(r'\s*SWTPM_IO_(Read|Write): length', l)
        if m:
            cur = bytearray() if m[1] == 'Read' else None
            if cur is not None:
                cmds.append(cur)
        elif cur is not None and re.fullmatch(r'\s*([0-9A-Fa-f]{2}\s*)+', l):
            cur += bytes.fromhex(''.join(l.split()))
        elif l.strip():
            cur = None
    out = []
    for c in cmds:
        if len(c) < 22 or c[6:10] != bytes.fromhex('00000182'):
            continue
        p = 18 + int.from_bytes(c[14:18], 'big'); k = int.from_bytes(c[p:p + 4], 'big'); p += 4
        for _ in range(k):
            alg = int.from_bytes(c[p:p + 2], 'big'); size = {4: 20, 11: 32, 12: 48, 13: 64}[alg]
            if alg == 11:
                out.append((int.from_bytes(c[10:14], 'big'), bytes(c[p + 2:p + 2 + size])))
            p += 2 + size
    return out


def pcrs(log):
    v = {}
    for p, d in extends(log):
        v[p] = sha(v.get(p, bytes(32)) + d)
    return {p: x.hex() for p, x in v.items()}


def firmware(name, *a):
    o = f'{W}/{name}.fd'; run('virt-fw-vars', '--input', f'{PARTS}/OVMF_VARS_4M.ms.fd', '--output', o, *a); return o


def disk(name, rel, entry='rudolf-start', put=(), efi=None, take=None):
    """the release's own EFI image on a disk, with the menu's choice made"""
    f = f'{W}/{name}.fat'; shutil.copy(f'{rel}/esp.img', f); os.chmod(f, 0o644); t = f'{W}/text'
    if efi:
        entry = 'x'; open(t, 'w').write(f'title x\nefi {efi}\n'); run('mcopy', '-o', '-i', f, t, '::/loader/entries/x.conf')
    open(t, 'w').write(f'timeout 1\ndefault {entry}.conf\neditor no\n'); run('mcopy', '-o', '-i', f, t, '::/loader/loader.conf')
    if take:
        run('mdel', '-i', f, '::' + take)
    if put:   # (room: the partition has a few MiB beside its files)
        run('mdel', '-i', f, '::/EFI/rudolf/recovery.efi')
    for s, d in put:
        run('mcopy', '-o', '-i', f, s, '::' + d)
    b = open(f, 'rb').read(); secs = len(b) // 512; m = bytearray(512)
    struct.pack_into('<BBBBBBBBII', m, 446, 0x80, 0, 2, 0, 0xEF, 0xFE, 0xFF, 0xFF, 2048, secs); m[510:] = b'\x55\xaa'
    with open(f'{W}/{name}.img', 'wb') as o:
        o.write(m); o.seek(2048 * 512); o.write(b); o.truncate((2048 + secs + 2048) * 512)
    os.unlink(f); return f'{W}/{name}.img'


class VM:
    def __init__(s, name, img, fw, usb=False):
        s.d = f'{W}/{name}'; os.makedirs(s.d + '/tpm'); shutil.copy(fw, s.d + '/vars.fd'); s.out = b''; s.log = s.d + '/tpm.log'
        s.tpm = subprocess.Popen(['swtpm', 'socket', '--tpm2', '--tpmstate', f'dir={s.d}/tpm', '--ctrl', f'type=unixio,path={s.d}/t', '--log', f'file={s.log},level=20'])
        for _ in range(80):
            if os.path.exists(s.d + '/t'):
                break
            time.sleep(0.1)
        dev = ['-device', 'usb-storage,drive=d'] if usb else ['-device', 'ide-hd,drive=d,bus=ide.0']
        s.qemu = subprocess.Popen(['qemu-system-x86_64', '-machine', 'q35,smm=on', '-accel', os.environ.get('QEMU_ACCEL', 'tcg,thread=multi'), '-m', '1536', '-smp', '2',
            '-global', 'driver=cfi.pflash01,property=secure,value=on', '-drive', f'if=pflash,format=raw,unit=0,readonly=on,file={PARTS}/OVMF_CODE_4M.secboot.fd',
            '-drive', f'if=pflash,format=raw,unit=1,file={s.d}/vars.fd', '-vga', 'std', '-display', 'none', '-net', 'none', '-serial', f'unix:{s.d}/s,server,nowait',
            '-device', 'qemu-xhci', '-drive', f'file={img},format=raw,if=none,id=d', *dev,
            '-chardev', f'socket,id=c,path={s.d}/t', '-tpmdev', 'emulator,id=t,chardev=c', '-device', 'tpm-crb,tpmdev=t'], stdout=open(s.d + '/qemu.log', 'w'), stderr=subprocess.STDOUT)
        for _ in range(100):
            try:
                s.con = socket.socket(socket.AF_UNIX); s.con.connect(s.d + '/s'); break
            except OSError:
                time.sleep(0.1)
        threading.Thread(target=s.read, daemon=True).start()

    def read(s):
        while True:
            try:
                b = s.con.recv(4096)
            except OSError:
                return
            if not b:
                return
            s.out += b

    def wait(s, text, secs, start=0):
        end = time.time() + secs
        while time.time() < end and s.qemu.poll() is None:
            if text in s.out[start:]:
                return True
            time.sleep(0.3)
        return False

    def sh(s, cmd):
        k = len(s.out); s.con.sendall((cmd + "; echo EN''D\n").encode()); s.wait(b'END\r\n', 60, k); return s.out[k:].decode(errors='replace')

    def measured(s, secs=240, quiet=12):
        """every PCR once the start's measurements are over: nothing new for QUIET seconds after the menu's program"""
        end = time.time() + secs; last = (0, time.time())
        while time.time() < end:
            e = extends(s.log) if os.path.exists(s.log) else []
            if len(e) != last[0]:
                last = (len(e), time.time())
            if sum(p == 4 for p, _ in e) >= 3 and time.time() - last[1] > quiet:
                break
            time.sleep(1)
        return pcrs(s.log)

    def stop(s):
        s.qemu.kill(); s.qemu.wait()
        try:
            s.tpm.wait(5)
        except subprocess.TimeoutExpired:
            s.tpm.kill()


def start(name, img, fw, usb=False):
    v = VM(name, img, fw, usb); p = v.measured(); v.stop(); os.unlink(img); print(f'     {name}: PCR 7 {p.get(7, "-")[:16]}  PCR 11 {p.get(11, "-")[:16]}'); return p


def key(name):
    k, c = f'{W}/{name}.key', f'{W}/{name}.crt'
    run('openssl', 'req', '-new', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '7', '-subj', f'/CN=Rudolf OS TEST {name}/', '-keyout', k, '-out', c); return k, c


if len(sys.argv) < 3:
    sys.exit(__doc__)
PARTS = os.path.abspath(sys.argv[1]); RELS = [os.path.abspath(r) for r in sys.argv[2:]]
try:
    for r in RELS:
        if not os.path.exists(r + '/esp.img'):
            run('xorriso', '-osirrox', 'on', '-indev', r + '/boot.iso', '-extract', '/EFI/EFIBOOT.IMG', r + '/esp.img')
        for f in ('rudolf', 'recovery'):
            run('mcopy', '-n', '-o', '-i', r + '/esp.img', f'::/EFI/rudolf/{f}.efi', r)
    R = RELS[0]; own = key('own'); on = firmware('on', '--add-mok', GUID, CERT, '--secure-boot'); seen = {}
    for r in RELS:
        ver = re.search(rb'VERSION_ID="([^"]*)"', open(r + '/rudolf.efi', 'rb').read())[1].decode(); base = os.path.basename(r)
        for f, e in (('rudolf', 'rudolf-start'), ('recovery', 'rudolf-recovery')):
            p = seen[r, f] = start(f'{base}-{f}', disk(f'{base}-{f}', r, e), on); w = predict(f'{r}/{f}.efi')
            case(f"{f}.efi of {ver}: PCR 11 as worked out from the file ({w[:16]}), PCR 7 the same for every file of Rudolf OS's", p.get(11) == w and p.get(7) == seen[RELS[0], 'rudolf'][7], (p.get(11), w))
    base = seen[R, 'rudolf']; same = lambda p: (p.get(7), p.get(11)) == (base[7], base[11])
    case('no two of these files have the same PCR 11', len({p[11] for p in seen.values()}) == len(seen))
    p = start('check', disk('check', R, 'rudolf-check'), on); case('another entry of the menu: PCR 7 and PCR 11 unchanged (the menu is PCR 5)', same(p) and p[5] != base[5], p)
    p = start('usb', disk('usb', R), on, usb=True); case('the same files on a USB stick: PCR 7 and PCR 11 unchanged', same(p), p)
    if os.environ.get('GRUB'):
        p = start('ubuntu', disk('ubuntu', R, put=[(os.environ['GRUB'], '/EFI/other.efi')], efi='/EFI/other.efi'), on)
        case("the menu starting a program signed by Ubuntu: PCR 7 differs, nothing in PCR 11", p.get(7) != base[7] and 11 not in p, p)
    o = shutil.copy(R + '/rudolf.efi', W + '/o.efi'); run('sbattach', '--remove', o); run('sbsign', '--key', own[0], '--cert', own[1], '--output', o, o)
    p = start('own', disk('own', R, put=[(o, '/EFI/other.efi')], efi='/EFI/other.efi'), firmware('two', '--add-mok', GUID, CERT, '--add-mok', GUID, own[1], '--secure-boot'))
    case('the same file signed by another key the computer trusts: PCR 11 the same, PCR 7 differs', p.get(11) == base[11] and p.get(7) != base[7], p)
    off = firmware('off', '--add-mok', GUID, CERT, '--set-false', 'SecureBootEnable')
    p = start('sboff', disk('sboff', R), off); case('Secure Boot off: PCR 11 the same, PCR 7 differs', p.get(11) == base[11] and p.get(7) != base[7], p)
    p = start('gone', disk('gone', R, take='/EFI/rudolf/rudolf.efi'), on)
    case("no rudolf.efi (a power cut while it is changed): the menu starts Recovery's file, with its own PCR 11", p.get(11) == seen[R, 'recovery'][11], p)

    # a policy carried in the file, and the handover (the start-up's own shell: Secure Boot off, test options in the bundle)
    mkuki.TEST_CMDLINE = 'rudolf.debug=1 console=tty0 console=ttyS0,115200'; b = W + '/b.efi'
    sys.argv = ['mkuki', PARTS + '/linuxx64.efi.stub', R + '/vmlinuz', '0.0.0', b]; mkuki.main(); plain = predict(b)
    sig = W + '/sig.json'; open(sig, 'w').write('{"sha256":[]}'); end = (max(v + s for _, v, s in mkuki.sections(b)) + 0xFFFF) & ~0xFFFF
    run('objcopy', '--add-section', '.pcrsig=' + sig, '--set-section-flags', '.pcrsig=data,readonly', '--change-section-vma', f'.pcrsig={end:#x}', b, b + '2')
    v = VM('sig', disk('sig', R, put=[(b + '2', '/EFI/rudolf/rudolf.efi'), (R + '/vmlinuz', '/vmlinuz')]), off); v.wait(b'~ # ', 240)
    PCR = 'cat /sys/class/tpm/tpm0/pcr-sha256/7 /sys/class/tpm/tpm0/pcr-sha256/11'; two = lambda t: [x.lower() for x in re.findall(r'\b[0-9A-F]{64}\b', t)]
    first = two(v.sh(PCR)); ls = v.sh('cat /.extra/tpm2-pcr-signature.json')
    case('a bundle with .pcrsig: PCR 11 is the one without it, and the kernel reads the same value', plain == predict(b + '2') and first[1:] == [plain], (plain, first))
    case('...and the start-up finds the policy in /.extra/tpm2-pcr-signature.json', '{"sha256":[]}' in ls, ls)
    v.sh('mkdir -p /e; mount -t vfat /dev/sda1 /e; cp /e/vmlinuz /tmp/k; umount /e'); k = len(v.out)
    v.con.sendall(b"rudolf-kexec /tmp/k 'rudolf.boot=uefi rudolf.debug=1 rudolf.slot=a console=tty0 console=ttyS0,115200'\n")
    came = v.wait(b"layer 'desktop' is missing", 240, k) and v.wait(b'~ # ', 30, k + 200); after = two(v.sh(PCR)) if came else None
    case('the handover to a slot\'s kernel arrives, and PCR 7 and PCR 11 are as they were: the handover measures nothing', came and after == first, (came, after, first)); v.stop()
finally:
    if os.environ.get('KEEP'):
        print('kept:', W)
    else:
        shutil.rmtree(W, ignore_errors=True)
print(f'{n - bad}/{n} passed'); sys.exit(bad > 0)
