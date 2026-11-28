#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 7, step 2's first piece): Rudolf OS's own extensions packed as CRX3 -- what Chromium's own
# force-install policy needs, and what it verifies before it installs one.   sh mkcrx63_t.sh
# The key here is a throw-away made by the test: the released CRX files are signed by the owner's key, offline.
HERE=$(cd "$(dirname "$0")" && pwd); MK=${MK:-$HERE/../../systools/mkcrx.py}; export MK; EXT=$HERE/../../sys/root/usr/lib/rudolf
PY=${PY:-python3}; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; P=0; F=0
ok() { if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
command -v openssl >/dev/null || { echo "SKIP (no openssl)"; exit 0; }
$PY -c 'import zipfile,struct,hashlib' 2>/dev/null || { echo "SKIP (no python3)"; exit 0; }

# a stand-in extension: a manifest and a content script, as ours are
mkdir -p "$W/stand/inner"; printf '{\n "manifest_version": 3,\n "name": "Stand-in",\n "version": "2.5",\n "description": "a stand-in extension for the packer",\n "content_scripts": [{"matches": ["<all_urls>"], "js": ["say.js"]}]\n}\n' > "$W/stand/manifest.json"
printf 'document.title = "stand-in ran";\n' > "$W/stand/say.js"; printf 'x\n' > "$W/stand/inner/deep.txt"

# 1-2. a key, and the ID it gives (Chrome's a-p, 32 letters)
$PY $MK key $W/a.pem >/dev/null 2>&1; ok "1. a new RSA key is made, 0600" $([ -s $W/a.pem ] && [ "$(stat -c %a $W/a.pem)" = 600 ]; echo $?)
A1=$($PY $MK id $W/a.pem); echo "$A1" | grep -Eq '^[a-p]{32}$'; ok "2. the key's extension ID: 32 letters, a-p ($A1)" $?
$PY $MK key $W/b.pem >/dev/null 2>&1; A2=$($PY $MK id $W/b.pem)
[ "$A1" != "$A2" ]; ok "3. another key gives another ID (a stand-in cannot be the real extension)" $?

# 4-6. pack: the CRX3 header, the ID inside it, and a signature Chromium's rule accepts
OUT=$($PY $MK pack $W/stand $W/stand.crx $W/a.pem 2>&1); ok "4. pack a folder: id, version, bytes ($OUT)" $?
[ "$(echo "$OUT" | cut -d' ' -f2)" = 2.5 ]; ok "5. the version comes from the extension's manifest (2.5)" $?
$PY - "$W/stand.crx" "$W/stand.crx.json" "$W/a.pem" "$W" "$A1" <<'PY'
import hashlib, json, os, struct, subprocess, sys, zipfile
crx, meta, key, w, want_id = sys.argv[1:6]
b = open(crx, 'rb').read()
def bad(why): print('   ' + why); sys.exit(1)
if b[:4] != b'Cr24': bad('no Cr24')
ver, size = struct.unpack('<II', b[4:12])
if ver != 3: bad('version %d' % ver)
hdr, archive = b[12:12+size], b[12+size:]
def vi(buf, i):
    n = sh = 0
    while True:
        x = buf[i]; i += 1; n |= (x & 0x7f) << sh; sh += 7
        if not x & 0x80: return n, i
def parse(buf):
    out, i = {}, 0
    while i < len(buf):
        t, i = vi(buf, i); num = t >> 3
        if t & 7 != 2: bad('wire type')
        n, i = vi(buf, i); out.setdefault(num, []).append(buf[i:i+n]); i += n
    return out
h = parse(hdr)
proof = parse(h[2][0]); pub, sig = proof[1][0], proof[2][0]
shd = h[10000][0]; crx_id = parse(shd)[1][0]
if crx_id != hashlib.sha256(pub).digest()[:16]: bad('the ID inside is not the key\'s')
letters = ''.join('abcdefghijklmnop'[x >> 4] + 'abcdefghijklmnop'[x & 15] for x in crx_id)
if letters != want_id: bad('the ID in the CRX is %s, the key\'s is %s' % (letters, want_id))
signed = b'CRX3 SignedData\x00' + struct.pack('<I', len(shd)) + shd + archive
open(os.path.join(w, 'signed'), 'wb').write(signed); open(os.path.join(w, 'sig'), 'wb').write(sig)
subprocess.run(['openssl', 'rsa', '-in', key, '-pubout', '-out', os.path.join(w, 'pub.pem')], capture_output=True, check=True)
r = subprocess.run(['openssl', 'dgst', '-sha256', '-verify', os.path.join(w, 'pub.pem'), '-signature', os.path.join(w, 'sig'), os.path.join(w, 'signed')], capture_output=True)
if r.returncode: bad('the signature does not verify: ' + r.stdout.decode() + r.stderr.decode())
open(w + '/archive.zip', 'wb').write(archive)
names = sorted(zipfile.ZipFile(w + '/archive.zip').namelist())
if names != ['inner/deep.txt', 'manifest.json', 'say.js']: bad('the archive holds %s' % names)
m = json.load(open(meta))
if m['id'] != want_id or m['version'] != '2.5' or m['crx'] != 'stand.crx': bad('the .json is %s' % m)
if m['bytes'] != len(b): bad('the .json says %d bytes, the file is %d' % (m['bytes'], len(b)))
print('   header %d bytes, archive %d, signature ok, files %s' % (size, len(archive), ', '.join(names)))
PY
ok "6. the CRX3 file: header, the key's ID inside, the signature verifies, the archive is the extension's files" $?

# 7-8. the same tree twice is the same file; a changed byte is a broken signature (Chromium refuses it)
$PY $MK pack $W/stand $W/stand2.crx $W/a.pem >/dev/null 2>&1
cmp -s $W/stand.crx $W/stand2.crx; ok "7. packing the same tree again gives the same bytes" $?
$PY - "$W/stand.crx" "$W/a.pem" "$W" <<'PY'
import os, struct, subprocess, sys
crx, key, w = sys.argv[1:4]
b = bytearray(open(crx, 'rb').read()); b[-5] ^= 0xFF
size = struct.unpack('<I', bytes(b[8:12]))[0]
hdr, archive = bytes(b[12:12+size]), bytes(b[12+size:])
def vi(buf, i):
    n = sh = 0
    while True:
        x = buf[i]; i += 1; n |= (x & 0x7f) << sh; sh += 7
        if not x & 0x80: return n, i
out, i = {}, 0
while i < len(hdr):
    t, i = vi(hdr, i); n, i = vi(hdr, i); out.setdefault(t >> 3, []).append(hdr[i:i+n]); i += n
shd, sig = out[10000][0], None
p = out[2][0]
i = 0; got = {}
while i < len(p):
    t, i = vi(p, i); n, i = vi(p, i); got[t >> 3] = p[i:i+n]; i += n
sig = got[2]
signed = b'CRX3 SignedData\x00' + struct.pack('<I', len(shd)) + shd + archive
open(os.path.join(w, 't.signed'), 'wb').write(signed); open(os.path.join(w, 't.sig'), 'wb').write(sig)
subprocess.run(['openssl', 'rsa', '-in', key, '-pubout', '-out', os.path.join(w, 'pub.pem')], capture_output=True, check=True)
r = subprocess.run(['openssl', 'dgst', '-sha256', '-verify', os.path.join(w, 'pub.pem'), '-signature', os.path.join(w, 't.sig'), os.path.join(w, 't.signed')], capture_output=True)
sys.exit(0 if r.returncode else 1)     # 0 = the signature is refused, which is the point
PY
ok "8. one changed byte in the archive: the signature is refused" $?

# 9-10. Ruffle for Oracle and the web frames extension pack as they are -- each with its own key, since the ID is the key's
$PY $MK key $W/r.pem >/dev/null 2>&1; $PY $MK key $W/f.pem >/dev/null 2>&1
$PY $MK pack $EXT/ruffle-ext $W/ruffle.crx $W/r.pem > $W/r.txt 2>&1; ok "9. Ruffle for Oracle packs ($(cat $W/r.txt))" $?
$PY $MK pack $EXT/frames $W/frames.crx $W/f.pem > $W/f.txt 2>&1; ok "10. the web frames extension packs ($(cat $W/f.txt))" $?
grep -q ' 1.0 ' $W/r.txt; ok "11. Ruffle's version is its manifest's (1.0)" $?
grep -q ' 1.1 ' $W/f.txt; ok "12. the frames extension's version is its manifest's (1.1)" $?
RID=$(cut -d' ' -f1 $W/r.txt); FID=$(cut -d' ' -f1 $W/f.txt)
[ "$RID" != "$FID" ] && echo "$RID" | grep -Eq '^[a-p]{32}$' && echo "$FID" | grep -Eq '^[a-p]{32}$'; ok "13. two extensions, two IDs, both a-p 32 letters" $?

# 14-16. the address Chromium's force-install reads: one update.xml, each extension's id, version and codebase
$PY $MK update $W/pub http://127.0.0.1:8731/ext $W/ruffle.crx.json $W/frames.crx.json > $W/u.txt 2>&1; ok "14. update.xml is written ($(head -1 $W/u.txt))" $?
grep -q "appid='$RID'" $W/pub/update.xml && grep -q "appid='$FID'" $W/pub/update.xml; ok "15. it names both extensions by the IDs their keys give" $?
grep -q "codebase='http://127.0.0.1:8731/ext/ruffle.crx' version='1.0'" $W/pub/update.xml && [ -s $W/pub/frames.crx ]; ok "16. each with its codebase under the address and its version; the files are there" $?
grep -q "forcelist: $RID;http://127.0.0.1:8731/ext/update.xml" $W/u.txt; ok "17. and prints the ExtensionInstallForcelist entry to paste into the policy" $?

# 18. a CRX that is not CRX3 is refused by the reader, not silently accepted
printf 'Cr24\0\0\0\0junk' > $W/bad.crx
$PY - "$W/bad.crx" <<'PY'
import sys
import importlib.util
spec = importlib.util.spec_from_file_location('mkcrx', __import__('os').environ['MK'])
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
try:
    m.read_header(open(sys.argv[1], 'rb').read())
except ValueError:
    sys.exit(0)
sys.exit(1)
PY
ok "18. a file that is not CRX3 is refused with a reason" $?

# 19. the same extension packed with another key IS another extension: the key is kept, never made again
BID=$($PY $MK pack $EXT/ruffle-ext $W/ruffle_b.crx $W/b.pem | cut -d' ' -f1)
[ "$BID" != "$RID" ]; ok "19. another key on Ruffle: another ID ($BID, not $RID)" $?

echo "$P/$((P+F)) passed"; [ $F = 0 ]
