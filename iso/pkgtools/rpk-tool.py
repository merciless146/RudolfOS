#!/usr/bin/env python3
"""Build tools for Rudolf OS packages (rpk). GPL-2.0-or-later.

  rpk-tool.py keygen KEYDIR                      make a signing key pair (keep the .key file secret)
  rpk-tool.py from-recipe RECIPE.json OUTDIR     lay out a package directory from Debian packages or files
        --debs DIR      folder with the .deb files the recipe names
        --rootfs DIR    Rudolf root file system, to find libraries the package must bring itself
  rpk-tool.py build PKGDIR OUT.rpk --key KEY     squashfs image + signature trailer
                                                 (1.6.4) kind debs: PKGINFO, debs/*.deb, source/ (see rpk.c)
  rpk-tool.py index REPODIR --key KEY [--serial N] [--expires-days D]
                                                 write index.txt and index.sig for every .rpk in REPODIR
  rpk-tool.py local-deb PACKAGE OUTDIR           rebuild a .deb from a package installed on this machine
                                                 (for building without network access to a Debian mirror)
  rpk-tool.py cert OUT --key LIBRARYKEY --name N --github G --pubkey KEY --prefix P [--days 365]
                                                 (1.5.9, the Library) a developer's certificate: OUT and OUT.sig
  rpk-tool.py build PKGDIR OUT.rpk --key KEY --cert CERT
                                                 (1.5.9, a developer) a package with its certificate
  The index takes revocations from REPODIR/revoked.txt: "key KEY" or "pkg NAME VERSION|*" lines.
  rpk-tool.py sysext-recipe RECIPE.json OUTDIR --base-abi ABI [--kernel KVER] [--debs DIR] [--from-system] [--tree DIR]
                                                 (1.6.0, plan Part 13) lay out a system extension (kind sysext) from its
                                                 recipe (iso/ext/NAME/recipe.json): its Debian packages' files under usr/
                                                 (or this machine's own with --from-system), its own files, its start
                                                 script; prints its size

Package file layout: [squashfs][64-byte Ed25519 signature][b"RPKSIG01"]; the signature covers
b"rpk1 " + hex SHA-256 of the squashfs part. index.sig is the Ed25519 signature of index.txt."""
import argparse, base64, datetime, glob, hashlib, json, os, re, shutil, subprocess, sys, tempfile
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from cryptography.hazmat.primitives import serialization

HERE = os.path.dirname(os.path.abspath(__file__))
SQ = os.path.join(HERE, '..', 'src', 'squashfs-tools', 'squashfs-tools')
MKSQ = os.path.join(SQ, 'mksquashfs') if os.path.exists(os.path.join(SQ, 'mksquashfs')) else 'mksquashfs'
UNSQ = os.path.join(SQ, 'unsquashfs') if os.path.exists(os.path.join(SQ, 'unsquashfs')) else 'unsquashfs'
MAGIC = b'RPKSIG01'
NAME = re.compile(r'^[a-z0-9][a-z0-9_-]{0,39}$')
def dvdcss_sources_ok(v):
    """(1.6.4 Part 18, item 6; libdvdcss 1.6.0) rpk.c's dc_sources_bad, the other way round: "" (1.4.3's five) or 1-16 names"""
    if not v: return True
    w = v.split()
    return (len(v) <= 600 and 1 <= len(w) <= 16 and 'libdvdcss.c' in w and 'css.c' in w
            and all(re.fullmatch(r'[a-z0-9_][a-z0-9_-]*(/[a-z0-9_-]+)?\.c', x) and len(x) < 100 for x in w))
KINDS = ('cli', 'app', 'webapp', 'addon', 'sysext', 'debs', 'dvdcss', 'rclone')   # (1.6.5 Part 14, item 3) rclone: File Explorer's big clouds; (1.6.4 Part 9, item 4) debs: Debian packages for rudolf-debian; (Part 18, item 6) dvdcss: DVD playback's TinyCC bundle

def die(m): sys.exit('rpk-tool: ' + m)

def load_key(path):
    raw = base64.b64decode(open(path).read().strip())
    return Ed25519PrivateKey.from_private_bytes(raw)

def keygen(d):
    os.makedirs(d, exist_ok=True)
    k = Ed25519PrivateKey.generate()
    priv = k.private_bytes(serialization.Encoding.Raw, serialization.PrivateFormat.Raw, serialization.NoEncryption())
    pub = k.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    kp = os.path.join(d, 'rpk-signing.key')
    with open(kp, 'w') as f: f.write(base64.b64encode(priv).decode() + '\n')
    os.chmod(kp, 0o600)
    with open(os.path.join(d, 'rpk-signing.pub'), 'w') as f: f.write(base64.b64encode(pub).decode() + '\n')
    print('public key:', base64.b64encode(pub).decode())

def read_info(text):
    info = {}
    for line in text.splitlines():
        if '=' in line and not line.lstrip().startswith('#'):
            k, v = line.split('=', 1); info[k.strip()] = v.strip()
    return info

def check_info(info, where):
    for k in ('name', 'version', 'kind', 'title', 'summary', 'license'):
        if not info.get(k): die(f'{where}: PKGINFO needs {k}')
    if not NAME.match(info['name']): die(f'{where}: bad name {info["name"]!r}')
    if info['kind'] not in KINDS: die(f'{where}: kind must be one of {KINDS}')
    if info['kind'] == 'sysext' and not info.get('base'): die(f'{where}: a system extension needs base (the base ABI it is built for)')
    if info['kind'] == 'debs' and (info.get('debian') != '13' or not info.get('debs', '').split()):
        die(f'{where}: a package of Debian packages needs debian = 13 and debs = (the Debian packages it holds)')
    if info['kind'] == 'dvdcss' and (info['name'] != 'rudolf-dvdcss' or not re.fullmatch(r'\d{1,3}\.\d{1,3}\.\d{1,3}', info.get('dvdcss', ''))
                                     or not re.fullmatch(r'[0-9a-f]{64}', info.get('dvdcss_sha256', '')) or not re.fullmatch(r'2\.\d{1,3}', info.get('glibc', '')) or not info.get('arch')):
        die(f'{where}: DVD playback (kind dvdcss) is rudolf-dvdcss, with dvdcss = X.Y.Z, dvdcss_sha256 = (VideoLAN\'s SHA-256), glibc = 2.N and arch')
    if info['kind'] == 'dvdcss' and (info.get('dvdcss_archive', '') not in ('', 'tar.bz2', 'tar.xz') or not dvdcss_sources_ok(info.get('dvdcss_sources', ''))):
        die(f'{where}: dvdcss_archive is tar.bz2 or tar.xz; dvdcss_sources is 1-16 of libdvdcss\'s src/ files (x.c or dir/x.c), libdvdcss.c and css.c among them')
    if info['kind'] == 'rclone' and (info['name'] != 'rudolf-rclone' or not re.fullmatch(r'\d{1,3}\.\d{1,3}\.\d{1,3}', info.get('rclone', '')) or not info.get('arch')
                                     or not all(re.fullmatch(r'[0-9a-f]{64}', info.get(k, '')) for k in ('rclone_sha256', 'rclone_zip_sha256'))):
        die(f'{where}: rclone (kind rclone) is rudolf-rclone, with rclone = X.Y.Z, rclone_sha256 = (the program\'s SHA-256), rclone_zip_sha256 = (the archive\'s, as rclone publishes it) and arch')
    if info['name'] == 'rudolf-rclone' and info['kind'] != 'rclone': die(f'{where}: only rclone itself (kind rclone) may have that name')
    for k, v in info.items():
        if '\t' in v or '\n' in v: die(f'{where}: {k} has a tab or newline')
    # (1.6.2) replaces: the old names of a renamed package, each a package name other than its own
    for old in info.get('replaces', '').replace(',', ' ').split():
        if not NAME.match(old) or old == info['name']: die(f'{where}: replaces: bad name {old!r}')
    # (1.6.5 Part 20) with: the add-ons a package brings along (at most four); for: the packages an add-on belongs to
    for key in ('with', 'for'):
        names = info.get(key, '').replace(',', ' ').split()
        if len(names) > 4: die(f'{where}: {key}: at most four names')
        for n in names:
            if not NAME.match(n) or n == info['name']: die(f'{where}: {key}: bad name {n!r}')
    if info.get('for', '').strip() and info['kind'] != 'addon': die(f'{where}: for: only an add-on (kind addon) belongs to another package')
    if info.get('with', '').strip() and info['kind'] not in ('webapp', 'addon'): die(f'{where}: with: only a web app or an add-on brings add-ons along')

def elf(path):
    try:
        with open(path, 'rb') as f: return f.read(4) == b'\x7fELF'
    except OSError: return False

def needed_libs(path):
    out = subprocess.run(['objdump', '-p', path], capture_output=True, text=True).stdout
    return re.findall(r'^\s*NEEDED\s+(\S+)', out, re.M)

def from_recipe(recipe, outdir, debs, rootfs):
    r = json.load(open(recipe)); rdir = os.path.dirname(os.path.abspath(recipe))
    if os.path.exists(outdir): shutil.rmtree(outdir)
    os.makedirs(outdir)
    info = {k: str(r[k]) for k in ('name', 'version', 'kind', 'title', 'summary', 'icon', 'license', 'homepage', 'exec', 'entry') if k in r}
    if r.get('commands'): info['commands'] = ' '.join(r['commands'])
    lic = os.path.join(outdir, 'licenses'); os.makedirs(lic)
    if r.get('debs'):
        ex = tempfile.mkdtemp()
        for d in r['debs']:
            m = glob.glob(os.path.join(debs, f'{d}_*.deb'))
            if not m: die(f'no {d}_*.deb in {debs}')
            subprocess.run(['dpkg-deb', '-x', m[0], ex], check=True)
            cp = os.path.join(ex, 'usr/share/doc', d, 'copyright')
            if os.path.exists(cp): shutil.copy(cp, os.path.join(lic, d + '.copyright'))
        os.makedirs(os.path.join(outdir, 'bin')); os.makedirs(os.path.join(outdir, 'lib'))
        for c in r.get('commands', []):
            src = os.path.join(ex, 'usr/bin', c)
            if not os.path.exists(src): die(f'command {c} is not in the packages')
            shutil.copy2(os.path.realpath(src), os.path.join(outdir, 'bin', c))
        for so in glob.glob(os.path.join(ex, 'usr/lib/x86_64-linux-gnu/*.so*')):
            dst = os.path.join(outdir, 'lib', os.path.basename(so))
            if os.path.islink(so): os.symlink(os.readlink(so), dst)
            else: shutil.copy2(so, dst)
        for src, dst in r.get('keep', {}).items():
            s = os.path.join(ex, src); t = os.path.join(outdir, dst)
            if not os.path.exists(s): die(f'keep: {src} is not in the packages')
            os.makedirs(os.path.dirname(t), exist_ok=True); shutil.copy2(os.path.realpath(s), t)
        shutil.rmtree(ex)
    if r.get('files'):
        shutil.copytree(os.path.join(rdir, r['files']), os.path.join(outdir, os.path.basename(r['files'].rstrip('/'))))
    if r.get('license_file'):
        shutil.copy(os.path.join(rdir, r['license_file']), os.path.join(lic, os.path.basename(r['license_file'])))
    if r.get('env'):
        with open(os.path.join(outdir, 'ENV'), 'w') as f:
            for k, v in r['env'].items(): f.write(f'{k}={v}\n')
    with open(os.path.join(outdir, 'PKGINFO'), 'w') as f:
        for k, v in info.items(): f.write(f'{k} = {v}\n')
    check_info(info, recipe)
    # every library a program needs must come from Rudolf's root file system or from the package itself
    if rootfs and os.path.isdir(os.path.join(outdir, 'lib')):
        have = set(os.listdir(os.path.join(outdir, 'lib')))
        sysl = set()
        for d in ('usr/lib/x86_64-linux-gnu', 'lib64', 'usr/lib'):
            p = os.path.join(rootfs, d)
            if os.path.isdir(p): sysl |= set(os.listdir(p))
        missing = set()
        for top in ('bin', 'lib'):
            for f in os.listdir(os.path.join(outdir, top)):
                p = os.path.join(outdir, top, f)
                if os.path.isfile(p) and not os.path.islink(p) and elf(p):
                    missing |= {n for n in needed_libs(p) if n not in have and n not in sysl}
        if missing: die('libraries neither in the package nor in Rudolf OS: ' + ', '.join(sorted(missing)) + ' (add their Debian packages to the recipe)')
    if info['kind'] == 'cli':
        for c in r.get('commands', []): os.chmod(os.path.join(outdir, 'bin', c), 0o755)
    print(f'laid out {info["name"]} {info["version"]} in {outdir}')

def cert(out, key, name, github, pubkey, prefix, days):
    if len(base64.b64decode(pubkey)) != 32 or len(pubkey) != 44: die('the publisher key is 44 characters of base64')
    if not NAME.match(prefix.rstrip('-') or 'x') or len(prefix) < 3: die('the prefix is 3 or more lower-case letters, digits, - or _')
    for v in (name, github): 
        if '\n' in v or not v.strip(): die('name and github are one line each')
    exp = (datetime.date.today() + datetime.timedelta(days=days)).isoformat()
    text = f'rpk-cert 1\nname {name}\ngithub {github}\nkey {pubkey}\nprefix {prefix}\nexpires {exp}\n'.encode()
    open(out, 'wb').write(text); open(out + '.sig', 'wb').write(load_key(key).sign(text))
    print(f'{out}: {name} ({github}), packages named {prefix}..., until {exp}')

def build(pkgdir, out, key, certf=None):
    info = read_info(open(os.path.join(pkgdir, 'PKGINFO')).read()); check_info(info, pkgdir)
    tmp = out + '.sfs'
    if os.path.exists(tmp): os.unlink(tmp)
    env = dict(os.environ, SOURCE_DATE_EPOCH='1760000000')
    # 128 KB blocks and fixed times and owners: unchanged files give identical bytes (good for deltas)
    subprocess.run([MKSQ, pkgdir, tmp, '-comp', 'xz', '-b', '128K', '-noappend', '-all-root', '-quiet', '-no-progress', '-no-xattrs'], check=True, env=env)
    h = hashlib.sha256(open(tmp, 'rb').read()).hexdigest()
    sig = load_key(key).sign(b'rpk1 ' + h.encode())
    with open(out, 'wb') as f:
        f.write(open(tmp, 'rb').read())
        if certf:   # (1.5.9) [cert][cert sig][len LE32][RPKCERT1][package sig][RPKSIG02]
            ct, cs = open(certf, 'rb').read(), open(certf + '.sig', 'rb').read()
            pfx = [l.split(' ', 1)[1] for l in ct.decode().splitlines() if l.startswith('prefix ')]
            if not pfx or not info['name'].startswith(pfx[0]): die(f'the package name must start with the certificate\'s prefix ({pfx[0] if pfx else "?"})')
            f.write(ct); f.write(cs); f.write(len(ct).to_bytes(4, 'little')); f.write(b'RPKCERT1'); f.write(sig); f.write(b'RPKSIG02')
        else:
            f.write(sig); f.write(MAGIC)
    os.unlink(tmp)
    print(f'{out}: {info["name"]} {info["version"]}, {os.path.getsize(out)//1024} KB')

def pkg_info(path):
    t = subprocess.run([UNSQ, '-cat', path, 'PKGINFO'], capture_output=True, text=True)
    if t.returncode: die(f'{path}: cannot read PKGINFO')
    return read_info(t.stdout)

def index(repo, key, serial, days):
    rows = []
    for p in sorted(glob.glob(os.path.join(repo, '*.rpk'))):
        i = pkg_info(p); check_info(i, p)
        h = hashlib.sha256(open(p, 'rb').read()).hexdigest()
        rows.append('\t'.join(['P', i['name'], i['version'], i['kind'], str(os.path.getsize(p)), h, os.path.basename(p),
                               i['title'], i['summary'], i.get('icon', ''), i['license']]
                              # (1.6.2) a renamed package's old names: an 11th field, only when it has some (rpk before
                              # 1.6.2 reads ten and leaves the rest)
                              # (1.6.5 Part 20) what it brings along: a 12th field, after an 11th that may be empty
                              + (lambda rp, w: [rp, w] if w else [rp] if rp else [])(' '.join(i.get('replaces', '').replace(',', ' ').split()), ' '.join(i.get('with', '').replace(',', ' ').split()))))
    head = ['rpk-index 1', f'serial {serial}']
    if days: head.append('expires ' + (datetime.date.today() + datetime.timedelta(days=days)).isoformat())
    rv = os.path.join(repo, 'revoked.txt')   # (1.5.9) revocations, signed with the list
    if os.path.exists(rv):
        for l in open(rv):
            w = l.split()
            if not w or w[0].startswith('#'): continue
            if w[0] == 'key' and len(w) == 2: rows.append('\t'.join(['R', 'key', w[1]]))
            elif w[0] == 'pkg' and len(w) == 3: rows.append('\t'.join(['R', 'pkg', w[1], w[2]]))
            else: die(f'revoked.txt: "key KEY" or "pkg NAME VERSION|*", not: {l.strip()}')
    text = ('\n'.join(head + rows) + '\n').encode()
    open(os.path.join(repo, 'index.txt'), 'wb').write(text)
    open(os.path.join(repo, 'index.sig'), 'wb').write(load_key(key).sign(text))
    print(f'{repo}: {len(rows)} packages, serial {serial}')

def sysext_recipe(recipe, outdir, abi, kernel, debs, from_system, tree=None):
    """(1.6.0) a system extension's files: "files" (paths under usr/ to take from the Debian packages or this machine,
    globs allowed), "map" (a file kept elsewhere, put under usr/), "tree" (the recipe's own files, laid over), "start" (its start script); "need" lists programs that must be
    there. Only usr/, lib/firmware and lib/modules/KVER/extra may be filled (rpk refuses anything else)."""
    r = json.load(open(recipe)); rdir = os.path.dirname(os.path.abspath(recipe)); name = r['name']
    if os.path.exists(outdir): shutil.rmtree(outdir)
    os.makedirs(os.path.join(outdir, 'licenses'))
    src = '/'
    if not from_system:
        src = tempfile.mkdtemp()
        for d in r.get('debs', []):
            m = glob.glob(os.path.join(debs, f'{d}_*.deb'))
            if not m: die(f'no {d}_*.deb in {debs}')
            subprocess.run(['dpkg-deb', '-x', m[0], src], check=True)
    for d in r.get('debs', []):
        cp = os.path.join(src, 'usr/share/doc', d, 'copyright')
        if os.path.exists(cp): shutil.copy(cp, os.path.join(outdir, 'licenses', d + '.copyright'))
    for pat in r.get('files', []):
        if not (pat.startswith('usr/') or pat.startswith('lib/firmware/')): die(f'{recipe}: {pat}: only usr/ and lib/firmware/')
        hits = glob.glob(os.path.join(src, pat))
        if not hits: die(f'{recipe}: nothing matches {pat}')
        for h in hits:
            rel = os.path.relpath(h, src); t = os.path.join(outdir, rel); os.makedirs(os.path.dirname(t), exist_ok=True)
            if os.path.isdir(h) and not os.path.islink(h): shutil.copytree(h, t, symlinks=True, dirs_exist_ok=True)
            elif os.path.islink(h) and not os.path.isabs(os.readlink(h)): os.symlink(os.readlink(h), t)
            else: shutil.copy2(os.path.realpath(h), t)
    for a, b in r.get('map', {}).items():   # a file the package keeps elsewhere (Ubuntu's /sbin), put under usr/
        if not b.startswith('usr/'): die(f'{recipe}: map: {b}: only under usr/')
        h = os.path.join(src, a)
        if not os.path.exists(h): die(f'{recipe}: map: {a} is not in the packages')
        t = os.path.join(outdir, b); os.makedirs(os.path.dirname(t), exist_ok=True); shutil.copy2(os.path.realpath(h), t)
    if r.get('tree'): shutil.copytree(os.path.join(rdir, r['tree']), outdir, symlinks=True, dirs_exist_ok=True)
    # (1.6.1) a tree made by the recipe's own build script ("build": iso/systools/mkext.sh runs it): NVIDIA's driver
    if tree: shutil.copytree(tree, outdir, symlinks=True, dirs_exist_ok=True)
    if r.get('start'):
        t = os.path.join(outdir, 'usr/lib/rudolf/ext.d', name + '.start'); os.makedirs(os.path.dirname(t), exist_ok=True)
        shutil.copy(os.path.join(rdir, r['start']), t); os.chmod(t, 0o755)
    for n in r.get('need', []):
        if not os.path.exists(os.path.join(outdir, n.lstrip('/'))): die(f'{recipe}: {n} is not in the extension')
    if not from_system: shutil.rmtree(src)
    info = {k: str(r[k]) for k in ('name', 'version', 'title', 'summary', 'license') if k in r}
    info['kind'] = 'sysext'; info['base'] = abi
    if kernel: info['kernel'] = kernel
    with open(os.path.join(outdir, 'PKGINFO'), 'w') as f:
        for k, v in info.items(): f.write(f'{k} = {v}\n')
    check_info(info, recipe)
    size = sum(os.lstat(os.path.join(dp, f)).st_size for dp, _, fs in os.walk(outdir) for f in fs)
    print(f'laid out the system extension {name} {info["version"]} in {outdir}: {size // 1024} KB of files')

def local_deb(pkg, outdir):
    os.makedirs(outdir, exist_ok=True)
    st = subprocess.run(['dpkg-query', '-W', '-f', '${Package}\t${Version}\t${Architecture}', pkg], capture_output=True, text=True, check=True).stdout.split('\t')
    files = subprocess.run(['dpkg', '-L', pkg], capture_output=True, text=True, check=True).stdout.split('\n')
    root = tempfile.mkdtemp(); os.makedirs(os.path.join(root, 'DEBIAN'))
    for f in files:
        if f and os.path.isfile(f) or os.path.islink(f):
            d = os.path.join(root, f.lstrip('/')); os.makedirs(os.path.dirname(d), exist_ok=True)
            if os.path.islink(f): os.symlink(os.readlink(f), d)
            else: shutil.copy2(f, d)
    with open(os.path.join(root, 'DEBIAN', 'control'), 'w') as c:
        c.write(f'Package: {st[0]}\nVersion: {st[1]}\nArchitecture: {st[2]}\nMaintainer: rebuilt locally\nDescription: {st[0]} (rebuilt from the installed files)\n')
    out = os.path.join(outdir, f'{st[0]}_{st[1].split(":")[-1]}_{st[2]}.deb')
    subprocess.run(['dpkg-deb', '--root-owner-group', '-Zxz', '--build', root, out], check=True, capture_output=True)
    shutil.rmtree(root); print(out)

if __name__ == '__main__':
    a = argparse.ArgumentParser(); s = a.add_subparsers(dest='cmd', required=True)
    p = s.add_parser('keygen'); p.add_argument('dir')
    p = s.add_parser('from-recipe'); p.add_argument('recipe'); p.add_argument('outdir'); p.add_argument('--debs', default='.'); p.add_argument('--rootfs')
    p = s.add_parser('build'); p.add_argument('pkgdir'); p.add_argument('out'); p.add_argument('--key', required=True); p.add_argument('--cert')
    p = s.add_parser('cert'); p.add_argument('out'); p.add_argument('--key', required=True); p.add_argument('--name', required=True); p.add_argument('--github', required=True); p.add_argument('--pubkey', required=True); p.add_argument('--prefix', required=True); p.add_argument('--days', type=int, default=365)
    p = s.add_parser('index'); p.add_argument('repo'); p.add_argument('--key', required=True); p.add_argument('--serial', type=int, default=int(datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d%H'))); p.add_argument('--expires-days', type=int, default=0)
    p = s.add_parser('local-deb'); p.add_argument('package'); p.add_argument('outdir')
    p = s.add_parser('sysext-recipe'); p.add_argument('recipe'); p.add_argument('outdir'); p.add_argument('--base-abi', required=True); p.add_argument('--kernel', default=''); p.add_argument('--debs', default='.'); p.add_argument('--from-system', action='store_true'); p.add_argument('--tree')
    o = a.parse_args()
    if o.cmd == 'keygen': keygen(o.dir)
    elif o.cmd == 'from-recipe': from_recipe(o.recipe, o.outdir, o.debs, o.rootfs)
    elif o.cmd == 'build': build(o.pkgdir, o.out, o.key, o.cert)
    elif o.cmd == 'cert': cert(o.out, o.key, o.name, o.github, o.pubkey, o.prefix, o.days)
    elif o.cmd == 'index': index(o.repo, o.key, o.serial, o.expires_days)
    elif o.cmd == 'local-deb': local_deb(o.package, o.outdir)
    elif o.cmd == 'sysext-recipe': sysext_recipe(o.recipe, o.outdir, o.base_abi, o.kernel, o.debs, o.from_system, o.tree)
