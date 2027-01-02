#!/usr/bin/env python3
"""1.6.5 (docs/plan-1.6.5.md Part 1; docs/measured-boot-1.6.5.md): the sealed key's policy the design proposes, tried against a
TPM 2.0 in software (swtpm) with tpm2-tools, before any program of Rudolf OS has it. Nothing of Rudolf OS is changed or run.

The policy: PCR 11 as a release signed it (PolicyPCR over PCR 11, then PolicyAuthorize with the policy key and the generation's
words), PCR 7 as it was when the PIN was set (PolicyPCR), the PIN (PolicyAuthValue). Every digest is worked out here by hand, as
the release's build and the start-up will have to, and only then given to the TPM: a digest that were wrong would open nothing.

Test keys are made here, in the test's own folder, and go with it. Needs openssl, swtpm, tpm2-tools. Ports 8641-8642.
  python3 pcrpol165_t.py"""
import hashlib, os, re, shutil, subprocess, sys, tempfile, time

for t in ('openssl', 'swtpm', 'tpm2_policyauthorize', 'tpm2_unseal'):
    if not shutil.which(t):
        print('SKIP: needs', t); sys.exit(0)
W = tempfile.mkdtemp(prefix='pcrpol165.'); os.chdir(W)
os.environ['TPM2TOOLS_TCTI'] = 'swtpm:host=127.0.0.1,port=8641'
GEN, GEN2 = b'rudolf-os start 1', b'rudolf-os start 2'
PRIM = ('tpm2_createprimary -Q -C o -G ecc256:aes128cfb -g sha256 -a "fixedtpm|fixedparent|sensitivedataorigin|userwithauth|noda|restricted|decrypt"'
        ' -c prim.ctx; tpm2_flushcontext -t')
sha = lambda b: hashlib.sha256(b).digest()
tpm = None; n = bad = 0


def run(c, must=True):
    p = subprocess.run(c, shell=True, capture_output=True, text=True)
    if must and p.returncode:
        raise SystemExit(f'FAIL {c}\n{p.stderr[-600:]}')
    return p


def up():
    global tpm
    os.makedirs('tpm', exist_ok=True)
    tpm = subprocess.Popen(['swtpm', 'socket', '--tpm2', '--tpmstate', 'dir=tpm', '--server', 'type=tcp,port=8641,bindaddr=127.0.0.1',
                            '--ctrl', 'type=tcp,port=8642,bindaddr=127.0.0.1', '--flags', 'startup-clear'])
    for _ in range(80):
        if run('tpm2_pcrread sha256:11', False).returncode == 0:
            return
        time.sleep(0.1)
    raise SystemExit('FAIL: swtpm did not start')


def start(events, orderly=True):
    """the computer started again: the TPM's PCRs from zero, then what this start measures"""
    if orderly:
        run('tpm2_shutdown -c')
    tpm.terminate(); tpm.wait(); up()
    for p, d in events:
        run(f'tpm2_pcrextend {p}:sha256={d.hex()}')


def value(events, pcr):
    v = bytes(32)
    for p, d in events:
        if p == pcr:
            v = sha(v + d)
    return v


# what the build signs: PolicyPCR over PCR 11 alone, from a policy of nothing, with the value worked out from the bundle
def pcr_policy(before, pcr, val):
    sel = bytearray(3); sel[pcr // 8] |= 1 << pcr % 8
    return sha(before + bytes.fromhex('0000017f') + bytes.fromhex('00000001000b03') + bytes(sel) + sha(val))


def sign(name, val, key='a', gen=GEN):
    open(name + '.pol', 'wb').write(pcr_policy(bytes(32), 11, val))
    open(name + '.msg', 'wb').write(pcr_policy(bytes(32), 11, val) + gen)
    run(f'openssl dgst -sha256 -sign {key}.pem -out {name}.sig {name}.msg')


def left():
    o = run('tpm2_getcap properties-variable').stdout
    g = lambda k: int(re.search(k + r':\s*(0x[0-9A-Fa-f]+|\d+)', o)[1], 0)
    return g('TPM2_PT_MAX_AUTH_FAIL') - g('TPM2_PT_LOCKOUT_COUNTER')


def opens(pol, pin='right', key='a', gen=GEN):
    """(opened, PIN tries the TPM counted, its words)"""
    run('tpm2_flushcontext -t; tpm2_flushcontext -s; tpm2_flushcontext -l', False); had = left()
    open('gen', 'wb').write(gen)
    if os.path.exists('got'):
        os.unlink('got')
    p = run(f'''set -e; tpm2_loadexternal -Q -C o -G rsa -u {key}.pub -c k.ctx -n k.name
tpm2_verifysignature -Q -c k.ctx -g sha256 -m {pol}.msg -s {pol}.sig -t ticket -f rsassa; tpm2_flushcontext -t
tpm2_startauthsession -Q --policy-session -S s; tpm2_policypcr -Q -S s -l sha256:11
tpm2_policyauthorize -Q -S s -i {pol}.pol -n k.name -t ticket -q gen
tpm2_policypcr -Q -S s -l sha256:7; tpm2_policyauthvalue -Q -S s
{PRIM}
tpm2_load -Q -C prim.ctx -u o.pub -r o.priv -c o.ctx; tpm2_flushcontext -t
tpm2_unseal -c o.ctx -p session:s+hex:{sha(pin.encode()).hex()} -o got''', False)
    got = open('got', 'rb').read() if os.path.exists('got') else b''
    return p.returncode == 0 and got == SECRET, had - left(), ' '.join(p.stderr.split())[-160:]


def case(what, want, tries, *a, **k):
    global n, bad
    n += 1; o, t, e = opens(*a, **k)
    if (o, t) == (want, tries):
        print(f'PASS {n}. {what}')
    else:
        bad += 1; print(f'FAIL {n}. {what}: opened={o}, tries counted={t} (wanted {want}, {tries}) {e}')
    sys.stdout.flush()


try:
    for k in ('a', 'b'):
        run(f'openssl genrsa -out {k}.pem 2048 && openssl rsa -in {k}.pem -pubout -out {k}.pub')
    # the starts (any digests do: each start is what the firmware, shim and the stub extend)
    fw = [(7, sha(b'Secure Boot on, its keys')), (7, sha(b"the Rudolf OS certificate"))]
    now, new, rec = (fw + [(11, sha(x))] for x in (b'this release', b'the next release', b'recovery.efi'))
    up(); run('tpm2_dictionarylockout -Q -s -n 32 -t 600 -l 600'); start(now)
    # the sealed object, its policy by hand: PolicyAuthorize (the key's Name, the generation), PCR 7, the PIN
    run('tpm2_loadexternal -Q -C o -G rsa -u a.pub -c a.ctx -n a.name; tpm2_flushcontext -t')
    d = sha(sha(bytes(32) + bytes.fromhex('0000016a') + open('a.name', 'rb').read()) + GEN)
    d = sha(pcr_policy(d, 7, value(now, 7)) + bytes.fromhex('0000016b'))
    open('o.pol', 'wb').write(d); SECRET = os.urandom(32); open('secret', 'wb').write(SECRET)
    run(PRIM); run(f'tpm2_create -Q -C prim.ctx -g sha256 -i secret -p hex:{sha(b"right").hex()} -a "fixedtpm|fixedparent" -L o.pol -u o.pub -r o.priv; tpm2_flushcontext -t')
    for name, ev in (('now', now), ('new', new), ('rec', rec)):
        sign(name, value(ev, 11))
    sign('other', value(now, 11), key='b'); sign('gen2', value(now, 11), gen=GEN2)

    case('this release started, its own policy, the right PIN: opens', True, 0, 'now')
    case('a wrong PIN: refused, and the TPM counts it', False, 1, 'now', 'wrong')
    start(new); case('the next release started, its own policy: the same seal opens, nothing sealed again', True, 0, 'new')
    case("the next release started with the old release's policy: refused, no try counted", False, 0, 'now')
    start(rec); case("Recovery's start-up file, its own policy: opens", True, 0, 'rec')
    start(now); case('a step back to the old release: opens', True, 0, 'now')
    case('a policy signed by another key: refused, no try counted', False, 0, 'other', key='b')
    case('a policy signed by the right key for another generation: refused, no try counted', False, 0, 'gen2', gen=GEN2)
    run('tpm2_pcrextend 11:sha256=' + sha(b'rudolf-os start: done').hex())
    case('after the start-up has said that it is done (PCR 11 extended once more): refused, no try counted', False, 0, 'now')
    start([(7, sha(b'Secure Boot on, its keys')), (7, sha(b'another certificate')), now[-1]])
    case("the same start-up file trusted through another certificate (PCR 7): refused, no try counted", False, 0, 'now')
    start([(7, sha(b'Secure Boot off')), now[-1]]); case('Secure Boot off (PCR 7): refused, no try counted', False, 0, 'now')
    start(now); i = 0
    while left() > 0 and i < 40:
        opens('now', 'wrong'); i += 1
    case(f'the lockout after {i} wrong PINs: the right one refused as well', False, 0, 'now')
    run('tpm2_dictionarylockout -Q -c'); case('once the lockout is over: opens', True, 0, 'now')
    had = left(); start(now, orderly=False); n += 1; lost = had - left()
    ok = lost in (0, 1); bad += not ok
    print(('PASS' if ok else 'FAIL') + f' {n}. a power cut after a PIN was used: the TPM counts {lost} try (never more than one), and')
    case('...the right PIN opens it at the next start', True, 0, 'now')
finally:
    if tpm:
        tpm.terminate(); tpm.wait()
    os.chdir('/'); shutil.rmtree(W, ignore_errors=True)
print(f'{n - bad}/{n} passed'); sys.exit(bad > 0)
