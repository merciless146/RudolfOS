#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 13, item 3): firmware updates kept from breaking Recovery.
#   1. rudolf-sbguard (iso/sys/rudolf-sbguard.c): EFI programs made here (a PE32+ with a .sbat section) and signed by sbsign
#      with throwaway keys: its Authenticode SHA-256 is the one sbsign's signature names; a forbidden-signature list (dbx)
#      revokes a program by its hash, by its signer's certificate, by the certificate that issued it, by the certificate's
#      to-be-signed hash; the list read as a bare list, as efivarfs gives it, and as an authenticated update; an SBAT level
#      revokes by generation (the newest block of shim's SbatLevel_Variable.txt; SbatLevelRT as a variable); a list that is
#      not one, or a program that is not one, is "cannot tell" (exit 2, never safe); a missing program is said, not refused;
#      run as root, it parses as nobody
#   2. espcheck guard: the drive's five start-up files against the firmware's lists (dbx, MokListXRT, SbatLevelRT) and an
#      update given (stand-ins for mount: the "image" a tar)
#   3. rudolfd (fixtures/fwguardapi.c, rudolfd.c itself): GET fw/guard; POST fw/guard/check (dbx, sbat, firmware): allowed only
#      when nothing it starts through is revoked and, for a firmware update, Recovery is the official one; its refusals
#   4. the first start after a firmware update (fwg_start): the firmware entry checked and put back, Secure Boot off, the key
#      no longer enrolled, the lists now; each said in System health and kept for the page; nothing without a change, nothing
#      on a USB stick's start
#   5. the release side: sbrevcheck.sh (Microsoft's dbx and shim's SBAT level against the pinned parts) with lists given;
#      mkefi.sh's SB_REVOCATIONS refuses start-up files a list revokes
#   With SBPARTS=DIR (the pinned parts, iso/qt/sb/sbparts_pinned.sh) and LISTS=DIR (sbrevcheck.sh fetch): the real shim,
#   MokManager, systemd-boot and stub against Microsoft's newest dbx and shim's newest SBAT level (fwguard-check.yml).
# Needs gcc, openssl, sbsign/sbverify (sbsigntool), python3; root for the nobody check (skipped otherwise).   sh fwguard164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; ISO=$HERE/../..; T=$(mktemp -d /tmp/fwguard164.XXXXXX)
trap '[ -n "$KEEP" ] || rm -rf $T' EXIT
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 0 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $(printf '%s' "$3" | head -c 900)}"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
for c in gcc openssl sbsign sbverify python3; do command -v $c >/dev/null || { echo "SKIP: $c is needed"; exit 0; }; done
gcc -O2 -Wall -Wextra -Werror -D_FORTIFY_SOURCE=2 -fstack-protector-strong -o $T/sbguard $SYS/rudolf-sbguard.c -lcrypto 2>$T/cc || { cat $T/cc; echo "FAIL build rudolf-sbguard"; exit 1; }
J() { python3 -c "import json,sys; j=json.load(sys.stdin); print(eval(sys.argv[1]))" "$1"; }   # (a JSON answer, read: J 'EXPR' < answer)

# ---- the programs: a CA, a leaf it issued (the "Microsoft" chain, as shim's), Rudolf's own self-signed key
cd $T
openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.pem -days 30 -subj "/CN=Test UEFI CA" 2>/dev/null
openssl req -newkey rsa:2048 -nodes -keyout ms.key -out ms.csr -subj "/CN=Test UEFI Driver Publisher" 2>/dev/null
openssl x509 -req -in ms.csr -CA ca.pem -CAkey ca.key -CAcreateserial -out ms.pem -days 30 2>/dev/null
openssl req -x509 -newkey rsa:2048 -nodes -keyout rudolf.key -out rudolf.pem -days 30 -subj "/CN=Test Rudolf OS Secure Boot" 2>/dev/null
for c in ca ms rudolf; do openssl x509 -in $c.pem -outform DER -out $c.der; done
cat > mkpe.py <<'P'
import sys,struct
out,sbat,tag=sys.argv[1],sys.argv[2],sys.argv[3]
FA=0x200
text=(b'\xc3'+tag.encode()).ljust(FA,b'\0')
sb=sbat.replace('\\n','\n').encode()+b'\0'; sbr=sb.ljust(FA,b'\0')
dos=bytearray(64); dos[0:2]=b'MZ'; struct.pack_into('<I',dos,0x3c,0x40)
coff=struct.pack('<HHIIIHH',0x8664,2,0,0,0,240,0x0022)
opt=struct.pack('<HBBIIIIIQIIHHHHHHIIIIHHQQQQII',0x20b,0,0,FA,FA,0,0x1000,0x1000,0,0x1000,FA,0,0,0,0,0,0,0,0x3000,0x400,0,10,0,0x100000,0x1000,0x100000,0x1000,0,16)+bytes(16*8)
def sec(n,va,ptr,vs,ch): return n.ljust(8,b'\0')+struct.pack('<IIIIIIHHI',vs,va,FA,ptr,0,0,0,0,ch)
hdr=(bytes(dos)+b'PE\0\0'+coff+opt+sec(b'.text',0x1000,0x400,FA,0x60000020)+sec(b'.sbat',0x2000,0x600,len(sb),0x40000040)).ljust(0x400,b'\0')
open(out,'wb').write(hdr+text+sbr)
P
SH='sbat,1,SBAT Version,sbat,1,x\nshim,4,UEFI shim,shim,1,x\nshim.test,1,Test,shim,15.8,x\n'
SD='sbat,1,SBAT Version,sbat,1,x\nsystemd-boot,1,The systemd Developers,systemd,255,x\n'
SS='sbat,1,SBAT Version,sbat,1,x\nsystemd-stub,1,The systemd Developers,systemd,255,x\n'
python3 mkpe.py shim.u "$SH" shim; python3 mkpe.py mm.u "$SH" mokmanager; python3 mkpe.py menu.u "$SD" menu
python3 mkpe.py start.u "$SS" start; python3 mkpe.py rec.u "$SS" recovery
q() { sbsign --key $1.key --cert $1.pem --output $3 $2 >/dev/null 2>&1; }
q ms shim.u shim.efi; q ms mm.u mm.efi; q rudolf menu.u menu.efi; q rudolf start.u start.efi; q rudolf rec.u recovery.efi
[ -s shim.efi ] && [ -s recovery.efi ] || { echo "FAIL sbsign signed nothing"; exit 1; }
FILES="shim=shim.efi mokmanager=mm.efi menu=menu.efi start=start.efi recovery=recovery.efi"
cat > esl.py <<'P'
# esl.py OUT FORM ENTRY...: FORM list|var|auth; ENTRY hash:FILE-OF-HEX | x509:DER | tbs:PEM
import sys,struct,hashlib,uuid,subprocess
out,form=sys.argv[1],sys.argv[2]
G={'hash':'c1c41626-504c-4092-aca9-41f936934328','x509':'a5c059a1-94e4-4aa7-87b5-ab155c2bf072','tbs':'3bd2a492-96c0-4079-b420-fcf98ef103ed'}
owner=uuid.UUID('77fa9abd-0359-4d32-bd60-28f4e78f784b').bytes_le
lists=b''
for e in sys.argv[3:]:
    k,v=e.split(':',1)
    if k=='hash': d=bytes.fromhex(open(v).read().strip())
    elif k=='x509': d=open(v,'rb').read()
    else:
        from cryptography import x509
        c=x509.load_pem_x509_certificate(open(v,'rb').read()); d=hashlib.sha256(c.tbs_certificate_bytes).digest()+bytes(16)
    ss=16+len(d); lists+=uuid.UUID(G[k]).bytes_le+struct.pack('<III',28+ss,0,ss)+owner+d
if form=='var': lists=struct.pack('<I',0x27)+lists
if form=='auth':
    sig=b'\x30\x03\x02\x01\x01'   # (a stand-in signature: what the firmware checks, not this)
    wc=struct.pack('<IHH',24+len(sig),0x0200,0x0ef1)+uuid.UUID('4aafd29d-68df-49ee-8aa9-347d375665a7').bytes_le+sig
    lists=bytes(16)+wc+lists
open(out,'wb').write(lists)
P
python3 -c "import cryptography" 2>/dev/null || pip install -q --break-system-packages cryptography >/dev/null 2>&1

# ---- 1. rudolf-sbguard
o=$($T/sbguard check $FILES); rc=$?
ok "1a. no lists: all five checked, none revoked (exit 0, safe)" "$([ $rc = 0 ] && [ "$(echo "$o" | J 'j["safe"] and len(j["files"])==5 and not any(f["revoked"] for f in j["files"])')" = True ] && echo 0)" "$rc $o"
ok "1b. each program's Authenticode SHA-256 is the one its signature names (sbsign's digest; digest ok, signed)" "$([ "$(echo "$o" | J 'all(f["signed"] and f["digest"]=="ok" for f in j["files"])')" = True ] && echo 0)" "$o"
ok "1c. signed or not, the hash is the same (the certificate table is not hashed)" "$([ "$($T/sbguard hash rec.u)" = "$($T/sbguard hash recovery.efi)" ] && echo 0)"
ok "1d. its .sbat read" "$([ "$(echo "$o" | J 'j["files"][0]["sbat"]')" = "['sbat,1', 'shim,4', 'shim.test,1']" ] && echo 0)" "$o"
cp recovery.efi changed.efi; printf 'x' | dd of=changed.efi bs=1 seek=1100 conv=notrunc 2>/dev/null
o=$($T/sbguard check c=changed.efi); ok "1e. a program changed after it was signed: digest other" "$([ "$(echo "$o" | J 'j["files"][0]["digest"]')" = other ] && echo 0)" "$o"
$T/sbguard hash recovery.efi > rec.hash; $T/sbguard hash shim.efi > shim.hash
python3 esl.py dbx-hash list hash:rec.hash
o=$($T/sbguard check --dbx dbx-hash $FILES); rc=$?
ok "1f. a dbx listing recovery.efi's hash: Recovery revoked (exit 1), the rest not" "$([ $rc = 1 ] && [ "$(echo "$o" | J '[f["name"] for f in j["files"] if f["revoked"]]')" = "['recovery']" ] && has "$o" "is in the forbidden list" && echo 0)" "$rc $o"
python3 esl.py dbx-var var hash:rec.hash; python3 esl.py dbx-auth auth hash:rec.hash
o1=$($T/sbguard check --dbx dbx-var $FILES); r1=$?; o2=$($T/sbguard check --dbx dbx-auth $FILES); r2=$?
ok "1g. the same list as efivarfs gives it (attributes first) and as an authenticated update (EFI_VARIABLE_AUTHENTICATION_2): the same answer" "$([ $r1 = 1 ] && [ $r2 = 1 ] && has "$o1" '"form":"variable"' && has "$o2" '"form":"update"' && echo 0)" "$o1 $o2"
python3 esl.py dbx-ms list x509:ms.der; o=$($T/sbguard check --dbx dbx-ms $FILES)
ok "1h. a dbx listing shim's signer's certificate: shim and MokManager revoked, Rudolf's own not" "$([ "$(echo "$o" | J '[f["name"] for f in j["files"] if f["revoked"]]')" = "['shim', 'mokmanager']" ] && echo 0)" "$o"
python3 esl.py dbx-ca list x509:ca.der; o=$($T/sbguard check --dbx dbx-ca $FILES)
ok "1i. a dbx listing the CA that issued shim's signer (not in the signature itself): shim and MokManager revoked" "$([ "$(echo "$o" | J '[f["name"] for f in j["files"] if f["revoked"]]')" = "['shim', 'mokmanager']" ] && has "$o" 'that issued its signature' && echo 0)" "$o"
python3 esl.py dbx-rud list x509:rudolf.der; o=$($T/sbguard check --dbx dbx-rud $FILES)
ok "1j. a dbx listing Rudolf OS's own certificate: the menu, the start and Recovery revoked" "$([ "$(echo "$o" | J '[f["name"] for f in j["files"] if f["revoked"]]')" = "['menu', 'start', 'recovery']" ] && echo 0)" "$o"
python3 esl.py dbx-tbs list tbs:ms.pem; o=$($T/sbguard check --dbx dbx-tbs $FILES)
ok "1k. a dbx listing the signer's certificate by its to-be-signed SHA-256 (EFI_CERT_X509_SHA256): shim and MokManager revoked" "$([ "$(echo "$o" | J '[f["name"] for f in j["files"] if f["revoked"]]')" = "['shim', 'mokmanager']" ] && has "$o" 'by its hash' && echo 0)" "$o"
head -c 300 /dev/urandom > junk; o=$($T/sbguard check --dbx junk $FILES); rc=$?
ok "1l. a dbx that is none of the three forms: cannot tell (exit 2, ok false, safe false)" "$([ $rc = 2 ] && has "$o" '"ok":false,"safe":false' && echo 0)" "$rc $o"
head -c 60 dbx-hash > cut; o=$($T/sbguard check --dbx cut $FILES); rc=$?
ok "1m. a list cut short: cannot tell (exit 2)" "$([ $rc = 2 ] && echo 0)" "$rc $o"
printf 'sbat,1,2026102600\nshim,4\ngrub,7\n' > lvl-ok; printf 'sbat,1,2027010100\nshim,5\nsystemd-boot,2\n' > lvl-bad
o=$($T/sbguard check --sbat lvl-ok $FILES); r1=$?; o2=$($T/sbguard check --sbat lvl-bad $FILES); r2=$?
ok "1n. SBAT: shim,4 and grub,7 revoke nothing here; shim,5 and systemd-boot,2 revoke shim, MokManager and the menu (generation 4 < 5, 1 < 2)" "$([ $r1 = 0 ] && [ $r2 = 1 ] && [ "$(echo "$o2" | J '[f["name"] for f in j["files"] if f["revoked"]]')" = "['shim', 'mokmanager', 'menu']" ] && has "$o2" 'SBAT: its shim is generation 4' && echo 0)" "$r1 $r2 $o2"
printf 'Revocations for:\n - an old one\n\nsbat,1,2025051000\nshim,4\n\nRevocations for:\n - the newest\n\nsbat,1,2027010100\nshim,5\n' > lvl-file
printf '\007\000\000\000sbat,1,2027010100\nshim,5\n' > lvl-var
o=$($T/sbguard check --sbat lvl-file s=shim.efi); r1=$?; o2=$($T/sbguard check --sbat lvl-var s=shim.efi); r2=$?
ok "1o. shim's SbatLevel_Variable.txt (several blocks: the newest taken) and SbatLevelRT as efivarfs gives it" "$([ $r1 = 1 ] && [ $r2 = 1 ] && has "$o" '"date":"2027010100"' && echo 0)" "$r1 $r2 $o"
printf 'not a level\n' > lvl-junk; o=$($T/sbguard check --sbat lvl-junk $FILES); rc=$?
ok "1p. an SBAT level that is not one: cannot tell (exit 2)" "$([ $rc = 2 ] && echo 0)" "$rc $o"
o=$($T/sbguard check gone=nothere.efi $FILES); rc=$?
ok "1q. a program that is not there: said (missing), and no reason to refuse" "$([ $rc = 0 ] && has "$o" '"name":"gone","missing":true' && echo 0)" "$rc $o"
o=$($T/sbguard check junk=junk); rc=$?
ok "1r. a file that is not an EFI program: cannot tell (exit 2, its error said)" "$([ $rc = 2 ] && has "$o" 'not an EFI program' && echo 0)" "$rc $o"
python3 - shim.efi bigcert.efi <<'P'
import sys,struct
d=bytearray(open(sys.argv[1],'rb').read()); pe=struct.unpack_from('<I',d,0x3c)[0]; dd=pe+24+112+32
struct.pack_into('<II',d,dd,len(d)-8,0x7fffffff); open(sys.argv[2],'wb').write(d)
P
o=$($T/sbguard check b=bigcert.efi); rc=$?
ok "1s. a certificate table that points outside the file: cannot tell, nothing read past it" "$([ $rc = 2 ] && has "$o" 'outside the file' && echo 0)" "$rc $o"
if [ "$(id -u)" = 0 ] && command -v strace >/dev/null; then
	strace -f -e trace=setuid,setresuid -o st.log $T/sbguard check --dbx dbx-hash $FILES >/dev/null 2>&1
	ok "1t. run as root, it becomes nobody (65534) before it parses (setuid in its trace)" "$(grep -q 'setuid(65534) *= 0' st.log && echo 0)" "$(cat st.log)"
else echo "SKIP 1t (root and strace)"; fi

# ---- 2. espcheck guard: the drive's start-up files (a tar stands in for its FAT image; mount and umount stand-ins)
mkdir -p esp/EFI/BOOT esp/EFI/rudolf bin efivars
cp shim.efi esp/EFI/BOOT/BOOTX64.EFI; cp mm.efi esp/EFI/BOOT/mmx64.efi; cp menu.efi esp/EFI/BOOT/grubx64.efi
cp start.efi esp/EFI/rudolf/rudolf.efi; cp recovery.efi esp/EFI/rudolf/recovery.efi
(cd esp && tar -cf ../esp.tar EFI)
cat > bin/mount <<'S'
#!/bin/sh
for a; do I=$D; D=$a; done; mkdir -p "$D"; tar -xf "$I" -C "$D" 2>/dev/null
S
printf '#!/bin/sh\nfind "$1" -mindepth 1 -delete 2>/dev/null; exit 0\n' > bin/umount; chmod 755 bin/mount bin/umount
GV=8be4df61-93ca-11d2-aa0d-00e098032b8c; SG=605dab50-e046-4300-abb6-3dd810dd8b23; DG=d719b2cb-3d3a-4596-a3bc-dad00e67656f
cat > espcheck <<S
#!/bin/sh
ESP_PATH=$T/bin ESP_IMG=$T/esp.tar ESP_EFIV=$T/efivars SBGUARD=$T/sbguard SB_CERT=$T/rudolf.pem ESP_HEALTH=true exec sh $SYS/root/usr/lib/rudolf/espcheck "\$@"
S
chmod 755 espcheck
python3 esl.py efivars/dbx-$DG var; o=$(./espcheck guard); rc=$?
ok "2a. espcheck guard: the five start-up files against the firmware's (empty) dbx: none revoked" "$([ $rc = 0 ] && [ "$(echo "$o" | J 'sorted(f["name"] for f in j["files"])')" = "['menu', 'mokmanager', 'recovery', 'shim', 'start']" ] && has "$o" "dbx-$DG" && echo 0)" "$rc $o"
o=$(./espcheck guard dbx $T/dbx-auth); rc=$?
ok "2b. and with a dbx update that lists recovery.efi: exit 1, Recovery named" "$([ $rc = 1 ] && [ "$(echo "$o" | J '[f["name"] for f in j["files"] if f["revoked"]]')" = "['recovery']" ] && echo 0)" "$rc $o"
o=$(./espcheck guard sbat $T/lvl-bad); rc=$?
ok "2c. with an SBAT level that revokes shim: exit 1" "$([ $rc = 1 ] && echo 0)" "$rc $o"
python3 esl.py efivars/MokListXRT-$SG var hash:shim.hash; o=$(./espcheck guard); rc=$?
ok "2d. shim's own forbidden list (MokListXRT) is read too" "$([ $rc = 1 ] && has "$o" "MokListXRT" && echo 0)" "$rc $o"
rm efivars/MokListXRT-$SG; printf '\007\000\000\000sbat,1,2027010100\nsystemd-boot,2\n' > efivars/SbatLevelRT-$SG; o=$(./espcheck guard); rc=$?
ok "2e. and shim's SBAT level now (SbatLevelRT)" "$([ $rc = 1 ] && [ "$(echo "$o" | J '[f["name"] for f in j["files"] if f["revoked"]]')" = "['menu']" ] && echo 0)" "$rc $o"
rm efivars/SbatLevelRT-$SG
o=$(./espcheck guard dbx); rc=$?; o2=$(./espcheck guard grub $T/lvl-ok); r2=$?; o3=$(./espcheck guard dbx $T/nothere); r3=$?
ok "2f. espcheck guard refuses anything but dbx FILE or sbat FILE, and a file that is not there (exit 2)" "$([ $rc = 2 ] && [ $r2 = 2 ] && [ $r3 = 2 ] && echo 0)" "$rc $r2 $r3 $o $o2 $o3"
mv esp.tar esp.tar.away; o=$(./espcheck guard); rc=$?; mv esp.tar.away esp.tar
ok "2g. start-up files that cannot be read: exit 2, ok false" "$([ $rc = 2 ] && has "$o" '"ok":false' && echo 0)" "$rc $o"

# ---- 3. rudolfd: fw/guard and fw/guard/check
gcc -O1 -w -DEFIV="\"$T/efivars\"" -DEFIDIR="\"$T\"" -DRUN="\"$T/run\"" -DPERSIST="\"$T/persist\"" -DSBCERT="\"$T/rudolf.pem\"" -o $T/api $HERE/fixtures/fwguardapi.c -lz 2>$T/cc || { tail -20 $T/cc; echo "FAIL build rudolfd"; exit 1; }
mkdir -p d/dmi d/esrt/entry0 d/esrt/entry1 run persist; cp espcheck d/espcheck; : > d/persistent
echo "ASUSTeK COMPUTER INC." > d/dmi/bios_vendor; echo "E1404FA.304" > d/dmi/bios_version; echo "03/14/2025" > d/dmi/bios_date
echo 2 > d/esrt/entry0/fw_type; echo 77 > d/esrt/entry0/fw_version; echo 1 > d/esrt/entry1/fw_type; echo 304 > d/esrt/entry1/fw_version
printf '\006\000\000\000\001' > efivars/SecureBoot-$GV; printf '\006\000\000\000\000' > efivars/SetupMode-$GV
python3 esl.py efivars/MokListRT-$SG var x509:rudolf.der
A() { (cd $T && $T/api $T/d "$@"); }
o=$(A "GET ?fresh=1")
ok "3a. GET fw/guard: Secure Boot on, Rudolf's key enrolled, the firmware (DMI and the ESRT's system firmware), Recovery official, the guard safe" "$(has "$o" '200' && [ "$(echo "${o#*|}" | J '(j["secureboot"],j["mok"],j["firmware"]["version"],j["firmware"]["esrt"],j["recovery"],j["guard"]["safe"],j["update"])')" = "('on', True, 'E1404FA.304', '304', 'official', True, None)" ] && echo 0)" "$o"
o=$(A "POST ?x=1"); ok "3b. POST fw/guard: 405" "$(has "$o" ' 405 ' && echo 0)" "$o"
o=$(A "POST check?kind=dbx@$T/dbx-auth")
ok "3c. a dbx update listing recovery.efi: refused, saying it would stop Recovery" "$([ "$(echo "${o#*|}" | J 'j["allowed"]')" = False ] && has "$o" 'Recovery (recovery.efi)' && has "$o" 'refused until a Rudolf OS update' && echo 0)" "$o"
printf '%064d\n' 0 > zero.hash; python3 esl.py other.auth auth hash:zero.hash
o=$(A "POST check?kind=dbx@$T/other.auth")
ok "3d. a dbx update that lists none of them: allowed" "$([ "$(echo "${o#*|}" | J 'j["allowed"]')" = True ] && has "$o" 'would still start' && echo 0)" "$o"
o=$(A "POST check?kind=sbat@$T/lvl-bad"); o2=$(A "POST check?kind=sbat@$T/lvl-ok")
ok "3e. SBAT levels: shim,5 refused, shim,4 allowed" "$([ "$(echo "${o#*|}" | J 'j["allowed"]')" = False ] && [ "$(echo "${o2#*|}" | J 'j["allowed"]')" = True ] && echo 0)" "$o $o2"
o=$(A "POST check?kind=dbx@$T/junk")
ok "3f. an update that cannot be read as one: refused (not known to spare the start-up files)" "$([ "$(echo "${o#*|}" | J 'j["allowed"]')" = False ] && has "$o" 'could not be checked' && echo 0)" "$o"
o=$(A "POST check?kind=firmware")
ok "3g. a firmware update itself: allowed while the files start and Recovery is official, saying what the next start checks" "$([ "$(echo "${o#*|}" | J 'j["allowed"]')" = True ] && has "$o" 'first start after it' && echo 0)" "$o"
cp esp/EFI/rudolf/recovery.efi rec.keep; cp rec.u esp/EFI/rudolf/recovery.efi; (cd esp && tar -cf ../esp.tar EFI)
o=$(A "POST check?kind=firmware")
ok "3h. a firmware update with Recovery not the official one: refused, saying to put back the official start-up files" "$([ "$(echo "${o#*|}" | J 'j["allowed"]')" = False ] && has "$o" 'not the official one' && echo 0)" "$o"
cp rec.keep esp/EFI/rudolf/recovery.efi; (cd esp && tar -cf ../esp.tar EFI)
python3 esl.py efivars/MokListXRT-$SG var hash:rec.hash; o=$(A "POST check?kind=firmware"); rm efivars/MokListXRT-$SG
ok "3i. a firmware update while the firmware's own lists already revoke Recovery: refused" "$([ "$(echo "${o#*|}" | J 'j["allowed"]')" = False ] && has "$o" 'already revoke' && echo 0)" "$o"
o1=$(A "POST check?kind=grub@$T/lvl-ok"); o2=$(A "POST check?kind=dbx"); o3=$(A "POST check?kind=firmware@$T/lvl-ok"); o4=$(A "GET check?kind=dbx")
head -c 4194305 /dev/zero > big; o5=$(A "POST check?kind=dbx@$T/big")
ok "3j. refused: another kind (400), dbx with no body (400), firmware with one (400), GET (405), more than 4 MB (413)" "$(has "$o1" ' 400 ' && has "$o2" ' 400 ' && has "$o3" ' 400 ' && has "$o4" ' 405 ' && has "$o5" ' 413 ' && echo 0)" "$o1 $o2 $o3 $o4 $o5"
ok "3k. the update checked is not kept (its file removed)" "$([ ! -e d/body ] && echo 0)"
cp esp.tar esp.keep; python3 esl.py efivars/dbx-$DG var hash:shim.hash; o=$(A "GET "); o2=$(A "GET ?fresh=1"); python3 esl.py efivars/dbx-$DG var
ok "3l. GET fw/guard's guard kept 10 minutes; ?fresh=1 reads again" "$([ "$(echo "${o#*|}" | J 'j["guard"]["safe"]')" = True ] && [ "$(echo "${o2#*|}" | J 'j["guard"]["safe"]')" = False ] && echo 0)" "$o $o2"
A "GET ?fresh=1" >/dev/null

# ---- 4. the first start after a firmware update
rm -f d/seen d/update.json d/entry.log persist/var/log/health.log run/health.log
o=$(A start); ok "4a. the first start: the firmware's identity kept, nothing said" "$(grep -q '^id=ASUSTeK COMPUTER INC. E1404FA.304 (03/14/2025), firmware 304$' d/seen && grep -q '^sb=on$' d/seen && grep -q '^mok=1$' d/seen && [ ! -e d/update.json ] && [ ! -e d/entry.log ] && echo 0)" "$(cat d/seen)"
A start >/dev/null; ok "4b. the same firmware at the next start: nothing checked, nothing said" "$([ ! -e d/update.json ] && [ ! -e d/entry.log ] && echo 0)"
echo "E1404FA.306" > d/dmi/bios_version; echo 306 > d/esrt/entry1/fw_version
FWG_ENTRY=2,0 A start >/dev/null
U=$(cat d/update.json 2>/dev/null); HL=$(cat run/health.log persist/var/log/health.log 2>/dev/null)
ok "4c. a firmware update: said (from, to), the entry checked (mode 2) and put back (mode 0), the lists checked" "$(has "$U" '"from":"ASUSTeK COMPUTER INC. E1404FA.304 (03/14/2025), firmware 304"' && has "$U" 'E1404FA.306' && [ "$(cat d/entry.log | tr '\n' ' ')" = "2 0 " ] && has "$U" 'was missing or wrong, and was put back' && has "$U" 'are not revoked by the firmware' && echo 0)" "$U $(cat d/entry.log)"
ok "4d. each said in System health (boot)" "$(has "$HL" 'the firmware was updated' && has "$HL" 'after the firmware update: Rudolf OS' && echo 0)" "$HL"
o=$(A "GET "); ok "4e. GET fw/guard gives the page what the first start after the update found" "$([ "$(echo "${o#*|}" | J 'len(j["update"]["lines"])')" -ge 2 ] && echo 0)" "$o"
echo "E1404FA.307" > d/dmi/bios_version; printf '\006\000\000\000\000' > efivars/SecureBoot-$GV; rm efivars/MokListRT-$SG; rm -f d/entry.log
FWG_ENTRY=2,2 A start >/dev/null; U=$(cat d/update.json)
ok "4f. an update that turned Secure Boot off and cleared shim's list: both said, with what to do (the firmware's setup; Prepare Secure Boot and MokManager)" "$(has "$U" 'Secure Boot is off now' && has "$U" 'no longer enrolled' && has "$U" 'Prepare Secure Boot' && echo 0)" "$U"
ok "4g. an entry that could not be put back: said, with the way round it (the firmware's setup, a USB stick)" "$(has "$U" 'could not be put back (Boot0005 could not be written' && has "$U" 'USB stick' && echo 0)" "$U"
echo "E1404FA.308" > d/dmi/bios_version; printf '\006\000\000\000\001' > efivars/SetupMode-$GV; printf '\006\000\000\000\001' > efivars/SecureBoot-$GV
sed -i 's/^sb=.*/sb=on/' d/seen; python3 esl.py efivars/dbx-$DG var hash:rec.hash
FWG_ENTRY=0,0 A start >/dev/null; U=$(cat d/update.json)
ok "4h. keys reset (Setup Mode), the lists now revoking Recovery: both said; the entry right, left alone" "$(has "$U" 'no platform key' && has "$U" 'now revoke Recovery' && has "$U" 'still there and first' && echo 0)" "$U"
printf '\006\000\000\000\000' > efivars/SetupMode-$GV; python3 esl.py efivars/dbx-$DG var
rm d/persistent; echo "E1404FA.309" > d/dmi/bios_version; cp d/update.json u.keep; rm -f d/entry.log
A start >/dev/null; ok "4i. started from a USB stick (no RUDOLFDATA): nothing kept, nothing checked" "$(cmp -s d/update.json u.keep && grep -q E1404FA.308 d/seen && [ ! -e d/entry.log ] && echo 0)"
: > d/persistent
grep -q 'if (!strcmp(p, "fw/guard")) { api_fwguard' $SYS/rudolfd.c && awk '/fw\/guard\/", 9\)\) \{ api_fwguard/{g=NR} /"fw\/", 3\)\) \{ api_fw\(/{f=NR} END{exit !(g && f && g<f)}' $SYS/rudolfd.c; r1=$?
awk '/fwg_start\(\);/{s=NR} /^\tboot_entry_ensure\(\);/{b=NR} END{exit !(s && b && s<b)}' $SYS/rudolfd.c; r2=$?
grep -qE '"(install|update|flash)"' $SYS/rudolf-fwupd.c; r3=$?
ok "4j. rudolfd routes fw/guard before fw/, checks the firmware before the entry is kept at a start, and the fwupd helper still has no install verb" "$([ $r1 = 0 ] && [ $r2 = 0 ] && [ $r3 = 1 ] && echo 0)" "$r1 $r2 $r3"

# ---- 5. the release side
mkdir -p lists parts; cp other.auth lists/DBXUpdate.bin; cp other.auth lists/dbx_x64.efiauth2; cp lvl-ok lists/SbatLevel_Variable.txt
cp shim.efi parts/shimx64.efi; cp mm.efi parts/mmx64.efi; cp menu.u parts/systemd-bootx64.efi; cp start.u parts/linuxx64.efi.stub
o=$(SBGUARD=$T/sbguard bash $ISO/systools/sbrevcheck.sh check parts lists 2>&1); rc=$?
ok "5a. sbrevcheck.sh: the pinned parts against the newest lists: passes" "$([ $rc = 0 ] && has "$o" 'not revoked' && echo 0)" "$rc $o"
cp lvl-bad lists/SbatLevel_Variable.txt; o=$(SBGUARD=$T/sbguard bash $ISO/systools/sbrevcheck.sh check parts lists 2>&1); rc=$?
ok "5b. and fails, naming the part, when shim's newest SBAT level revokes it" "$([ $rc = 1 ] && has "$o" '::error' && has "$o" 'shimx64.efi' && echo 0)" "$rc $o"
cp lvl-ok lists/SbatLevel_Variable.txt; rm lists/dbx_x64.efiauth2; o=$(SBGUARD=$T/sbguard bash $ISO/systools/sbrevcheck.sh check parts lists 2>&1); rc=$?
ok "5c. a list missing: cannot tell (exit 2), never a pass" "$([ $rc = 2 ] && echo 0)" "$rc $o"
grep -q 'SB_REVOCATIONS' $ISO/systools/mkefi.sh && grep -q 'sbrevcheck.sh' $ISO/systools/mkefi.sh; ok "5d. mkefi.sh checks the start-up files it signs when SB_REVOCATIONS names the lists" "$?"

if [ -n "$SBPARTS" ] && [ -n "$LISTS" ]; then
	o=$(SBGUARD=$T/sbguard bash $ISO/systools/sbrevcheck.sh check "$SBPARTS" "$LISTS" 2>&1); rc=$?
	ok "6a. the real pinned shim, MokManager, systemd-boot and stub against Microsoft's newest dbx and shim's newest SBAT level: not revoked" "$([ $rc = 0 ] && echo 0)" "$rc $o"
	o=$($T/sbguard check shim="$SBPARTS/shimx64.efi" mm="$SBPARTS/mmx64.efi")
	ok "6b. the real shim's and MokManager's Authenticode hashes are the ones Microsoft's signatures name" "$([ "$(echo "$o" | J 'all(f["digest"]=="ok" for f in j["files"])')" = True ] && echo 0)" "$o"
else echo "SKIP 6 (SBPARTS and LISTS: the real parts and lists)"; fi
echo "$((N-F))/$N passed"; [ $F = 0 ]
