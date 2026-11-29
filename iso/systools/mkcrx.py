#!/usr/bin/env python3
"""Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 7, step 2's first piece): pack Rudolf OS's own Chromium extensions as CRX3 files.

The owner's choice (2026-11-28) is that Ruffle for Oracle and the web frames extension are *force-installed from CRX files*
by Chromium's own policy, so the desktop's Chromium can refuse every other extension itself. This is the packer: nothing else
in Rudolf OS makes a CRX, and Chromium will not install one it cannot verify.

  mkcrx.py key OUT.pem                 a new 2048-bit RSA key (openssl). **For tests and local work only**: the key the
                                       released CRX files are signed with is made offline by the owner and kept in the
                                       "release" environment's secret, never in this tree and never by a session.
  mkcrx.py id KEY.pem                  the extension ID that key gives (a-p, as Chrome names an extension)
  mkcrx.py pack DIR OUT.crx KEY.pem [--shell-excluded]
                                       the directory as a CRX3 file, signed; writes OUT.crx.json (its id, version, size, and
                                       what the policy for the shell does with it -- "included" unless --shell-excluded).
                                       **One key an extension**: the ID is the key's, so two extensions packed with one key
                                       would claim one ID and Chromium would take them for the same extension. Ruffle for
                                       Oracle and the web frames extension each get their own key.
  mkcrx.py update OUTDIR BASE_URI JSON...   OUTDIR/update.xml, the address Chromium's force-install reads, naming each
                                       packed extension by id, its version and BASE_URI/<name>.crx -- and, beside it, the two
                                       policies of Part 7, step 2, which force these extensions in from BASE_URI/update.xml and
                                       refuse every other. OUTDIR/policy-ruffle.json names Ruffle only: it is the machine's,
                                       read by every Chromium on the computer -- the shell (whose Oracle tabs are real pages),
                                       Oracle's own window, the Tor windows of both desktops. OUTDIR/policy.json adds the web
                                       frames extension and belongs to the desktop page's Chromium alone, which the session
                                       mounts it for in a namespace of that start's own. Which extension the machine's policy
                                       leaves out comes from its JSON saying "shell": "excluded" -- that field, never a file
                                       name; a JSON without it stops the build. Written here so their ids and their address are
                                       update.xml's own. **They exist only when this command ran -- that is, only once the
                                       owner's two signing keys were made** (see iso/systools/mkcrx-ext.sh): without them the
                                       build has no CRX and no policy, and /usr/lib/rudolf/extpolicy leaves the desktop's
                                       --load-extension copies alone, as before 1.6.3.

The format (Chromium's crx3.proto): "Cr24", version 3, the header's length, the header, then the ZIP itself.
  CrxFileHeader  { 2: repeated AsymmetricKeyProof sha256_with_rsa {1: public_key, 2: signature}; 10000: signed_header_data }
  SignedData     { 1: crx_id }
  what is signed  "CRX3 SignedData\\0" + uint32le(len(signed_header_data)) + signed_header_data + the ZIP's bytes
  signature       RSA PKCS#1 v1.5 over SHA-256 of it, by the key `openssl dgst -sha256 -sign` makes
  crx_id          the first 16 bytes of SHA-256 of the public key (the DER SubjectPublicKeyInfo), and the extension ID is
                  those 16 bytes written in hex with a-p for 0-9a-f, as Chrome derives it
openssl does the key and the signature (no Python crypto module is needed, so this runs where the image is built); the ZIP is
written deterministically (sorted, a fixed date), so packing the same tree twice gives the same archive.
GPL-2.0-or-later.
"""
import hashlib, json, os, shutil, struct, subprocess, sys, tempfile, zipfile

MAGIC = b'Cr24'
VERSION = 3
DATED = (1980, 1, 1, 0, 0, 0)          # a fixed date: the same tree packs to the same bytes
SKIP = {'.git', 'node_modules', '.DS_Store'}


# --------------------------------------------------------------------------------------------- protobuf, the little we need
def varint(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return bytes(out)


def field(num, data):                  # length-delimited (a bytes field, or a nested message)
    return varint((num << 3) | 2) + varint(len(data)) + data


def parse(buf):
    """{field number: [values]} for the length-delimited fields of a message (all CRX3's are)"""
    out, i = {}, 0
    while i < len(buf):
        tag, i = _varint(buf, i)
        num, wire = tag >> 3, tag & 7
        if wire != 2:
            raise ValueError('unexpected wire type %d for field %d' % (wire, num))
        n, i = _varint(buf, i)
        out.setdefault(num, []).append(buf[i:i + n])
        i += n
    return out


def _varint(buf, i):
    n = shift = 0
    while True:
        b = buf[i]
        i += 1
        n |= (b & 0x7F) << shift
        shift += 7
        if not b & 0x80:
            return n, i


# ---------------------------------------------------------------------------------------------------------------- the parts
def run(argv, **kw):
    p = subprocess.run(argv, capture_output=True, **kw)
    if p.returncode:
        sys.exit('mkcrx: %s failed: %s' % (' '.join(argv), p.stderr.decode('utf8', 'replace').strip()))
    return p.stdout


def pubkey_der(key):
    """the RSA public key as DER SubjectPublicKeyInfo: what the CRX carries and the ID is made from"""
    with tempfile.TemporaryDirectory() as d:
        out = os.path.join(d, 'pub.der')
        run(['openssl', 'rsa', '-in', key, '-pubout', '-outform', 'DER', '-out', out])
        with open(out, 'rb') as f:
            return f.read()


def extension_id(crx_id):
    return ''.join('abcdefghijklmnop'[b >> 4] + 'abcdefghijklmnop'[b & 15] for b in crx_id)


def zip_dir(source):
    """the directory as a ZIP in memory: sorted, a fixed date, the tree's own names"""
    buf = _Growing()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
        for root, dirs, files in os.walk(source):
            dirs[:] = sorted(d for d in dirs if d not in SKIP)
            for name in sorted(files):
                if name in SKIP:
                    continue
                full = os.path.join(root, name)
                arc = os.path.relpath(full, source).replace(os.sep, '/')
                info = zipfile.ZipInfo(arc, DATED)
                info.external_attr = (0o644 & 0xFFFF) << 16
                info.compress_type = zipfile.ZIP_DEFLATED
                with open(full, 'rb') as f:
                    z.writestr(info, f.read())
    return bytes(buf.getvalue())


class _Growing:                        # zipfile wants a file; this one only grows in memory
    def __init__(self):
        self.b = bytearray()

    def write(self, d):
        self.b.extend(d)
        return len(d)

    def flush(self):
        pass

    def seekable(self):
        return False

    def tell(self):
        return len(self.b)

    def getvalue(self):
        return self.b


def pack(source, out, key, shell='included'):
    """(the CRX's bytes, its id, the manifest's version), with what the shell's policy does with it"""
    if not os.path.isdir(source):
        sys.exit('mkcrx: %s is not a folder' % source)
    man = os.path.join(source, 'manifest.json')
    version = '0'
    if os.path.exists(man):
        with open(man) as f:
            try:
                version = str(json.load(f).get('version') or '0')
            except Exception as e:
                sys.exit('mkcrx: %s is not JSON: %s' % (man, e))
    pub = pubkey_der(key)
    crx_id = hashlib.sha256(pub).digest()[:16]
    shd = field(1, crx_id)                                   # SignedData
    archive = zip_dir(source)
    signed = b'CRX3 SignedData\x00' + struct.pack('<I', len(shd)) + shd + archive
    with tempfile.TemporaryDirectory() as d:
        data, sig = os.path.join(d, 'signed'), os.path.join(d, 'sig')
        with open(data, 'wb') as f:
            f.write(signed)
        run(['openssl', 'dgst', '-sha256', '-sign', key, '-out', sig, data])
        with open(sig, 'rb') as f:
            signature = f.read()
    proof = field(1, pub) + field(2, signature)               # AsymmetricKeyProof
    header = field(2, proof) + field(10000, shd)             # CrxFileHeader: sha256_with_rsa, signed_header_data
    crx = MAGIC + struct.pack('<II', VERSION, len(header)) + header + archive
    with open(out, 'wb') as f:
        f.write(crx)
    return crx, extension_id(crx_id), version


def read_header(crx):
    """(the header's fields, the archive) of a CRX3 file, refusing anything else -- what the test asks of a packed one"""
    if crx[:4] != MAGIC:
        raise ValueError('not a CRX (no Cr24)')
    ver, size = struct.unpack('<II', crx[4:12])
    if ver != VERSION:
        raise ValueError('CRX version %d, not 3' % ver)
    if 12 + size > len(crx):
        raise ValueError('the header says %d bytes, the file has %d' % (size, len(crx) - 12))
    return parse(crx[12:12 + size]), crx[12 + size:]


def update(outdir, base, jsons):
    apps = []; exts = []
    os.makedirs(outdir, exist_ok=True)
    for j in jsons:
        with open(j) as f:
            m = json.load(f)
        src = m['crx']
        if not os.path.isabs(src):
            src = os.path.join(os.path.dirname(os.path.abspath(j)), src)
        name = os.path.basename(src)
        if os.path.abspath(src) != os.path.abspath(os.path.join(outdir, name)):
            shutil.copyfile(src, os.path.join(outdir, name))
        apps.append("  <app appid='%s'>\n    <updatecheck codebase='%s/%s' version='%s'/>\n  </app>"
                    % (m['id'], base.rstrip('/'), name, m['version']))
        if m.get('shell') not in ('included', 'excluded'):
            sys.exit('mkcrx: %s does not say what the shell does with it ("shell": "included" or "excluded"): a policy is '
                     'not guessed from a file name' % j)
        exts.append((m['id'], name, m['shell']))
    xml = ("<?xml version='1.0' encoding='UTF-8'?>\n"
           "<gupdate xmlns='http://www.google.com/update2/response' protocol='2.0'>\n" + '\n'.join(apps) + '\n</gupdate>\n')
    out = os.path.join(outdir, 'update.xml')
    with open(out, 'w') as f:
        f.write(xml)
    print(out)
    for a in apps:
        print('  forcelist: ' + a.split("appid='")[1].split("'")[0] + ';' + base.rstrip('/') + '/update.xml')
    # Part 7, step 2: the two policy files. "*" blocked is what refuses every other extension -- by Chromium itself, not by
    # Rudolf OS around it; each of ours is force_installed from the address above. The machine's (policy-ruffle.json) is what
    # every Chromium on the computer reads: the shell (Oracle's tabs are real pages), Oracle's own window, the Tor windows of
    # both desktops, a Chromium started from a terminal. With the shell (1.2+) Oracle's tabs are real pages and the web frames
    # extension is left out, as it has been since 1.5.x, so that policy names Ruffle only. Which extension that is comes from
    # its own metadata ("shell": "excluded"), not from what its CRX file happens to be called: a rename must not be able to put
    # a frame-protection-stripping extension on the owner's real tabs. policy.json is the desktop page's own folder
    # (extpolicy puts it there, the session mounts it over the machine's for that one start).
    url = base.rstrip('/') + '/update.xml'
    for fname, keep in (('policy-ruffle.json', [e for e in exts if e[2] != 'excluded']), ('policy.json', exts)):
        settings = {'*': {'installation_mode': 'blocked'}}
        for eid, _name, _shell in keep:
            settings[eid] = {'installation_mode': 'force_installed', 'update_url': url}
        with open(os.path.join(outdir, fname), 'w') as f:
            json.dump({'ExtensionSettings': settings}, f, indent=1, sort_keys=True)
            f.write('\n')
        print(os.path.join(outdir, fname), '(%d forced, every other extension refused)' % len(keep))
    return out


def main(a):
    if len(a) < 2:
        sys.exit(__doc__.strip().split('\n\n')[0] + '\n  (see this file\'s header for the commands)')
    cmd = a[1]
    if cmd == 'key' and len(a) == 3:
        run(['openssl', 'genrsa', '-out', a[2], '2048'])
        os.chmod(a[2], 0o600)
        print(a[2])
    elif cmd == 'id' and len(a) == 3:
        print(extension_id(hashlib.sha256(pubkey_der(a[2])).digest()[:16]))
    elif cmd == 'pack' and a[2:5] and a[5:] in ([], ['--shell-excluded']):
        shell = 'excluded' if a[5:] else 'included'
        crx, eid, version = pack(a[2], a[3], a[4], shell)
        meta = {'id': eid, 'version': version, 'crx': os.path.basename(a[3]), 'bytes': len(crx), 'shell': shell}
        with open(a[3] + '.json', 'w') as f:
            json.dump(meta, f, indent=1, sort_keys=True)
            f.write('\n')
        print('%s %s %d bytes' % (eid, version, len(crx)))
    elif cmd == 'update' and len(a) >= 5:
        update(a[2], a[3], a[4:])
    else:
        sys.exit('mkcrx: ? %s' % ' '.join(a[1:]))


if __name__ == '__main__':
    main(sys.argv)
