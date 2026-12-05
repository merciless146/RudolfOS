#!/bin/sh
# 1.6.2: a renamed package (Ember Reach became Rifthelm, rudolf-emberreach rudolf-rifthelm, the owner 2026-12-05). The
# Library lists the new name with the old one in its "replaces" field (the list's 11th field; the package's own PKGINFO
# says the same). rpk: Update (and Install of the old name) puts the new package in the old one's place, then removes
# the old; status gives the old one its new name as its update; only the Library's own packages, never a system
# package or an outside developer's. The desktop moves the saves (pkgren62_t.js). Throwaway keys; needs root (it mounts
# packages).
#   sh pkgrename62_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); I=$HERE/../..; TOOL=$I/pkgtools/rpk-tool.py
T=$(mktemp -d); trap 'for m in $(grep " $T/" /proc/mounts | cut -d" " -f2); do umount -d $m 2>/dev/null; done; rm -rf $T' EXIT
gcc -O2 -o $T/rpk $I/sys/rpk.c -lcrypto || exit 1
for k in sys lib dev; do python3 $TOOL keygen $T/$k >/dev/null; done
export RPK_ROOT=$T/root RPK_MNT=$T/mnt RPK_DISC=$T/nodisc RPK_KEYS=$T/sys/rpk-signing.pub RPK_LIBRARY_KEYS=$T/lib/rpk-signing.pub RPK_SOURCES=$T/sources
export RPK_HEALTH=$T/health; printf '#!/bin/sh\necho "$2 $3" >> %s/hlog\n' $T > $T/health; chmod +x $T/health; : > $T/hlog
DEV=$(cut -d' ' -f1 $T/dev/rpk-signing.pub)
pk() {   # NAME VERSION [EXTRA PKGINFO LINES]
	d=$T/p/$1-$2; rm -rf $d; mkdir -p $d/www; printf 'name = %s\nversion = %s\nkind = webapp\ntitle = %s\nsummary = test\nlicense = MIT\n%s' $1 $2 $1 "$3" > $d/PKGINFO; echo "$1 $2" > $d/www/hello.txt; echo $d; }
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
mkdir -p $T/lib1 $T/lib2 $T/sysrepo
# the old name, installed from the Library
python3 $TOOL build $(pk rudolf-old 1.0) $T/lib1/rudolf-old.rpk --key $T/lib/rpk-signing.key >/dev/null
python3 $TOOL index $T/lib1 --key $T/lib/rpk-signing.key --serial 1 >/dev/null
printf '%s\n' $T/lib1 > $T/sources; $T/rpk install rudolf-old >/dev/null 2>&1
ok "1. the old package is installed from the Library" $(grep -qx "signed = library" $T/root/db/rudolf-old.info 2>/dev/null && echo 1 || echo 0)
# the Library renames it: the new package replaces it (and the old one is no longer listed)
python3 $TOOL build $(pk rudolf-new 2.0 "replaces = rudolf-old
") $T/lib2/rudolf-new.rpk --key $T/lib/rpk-signing.key >/dev/null
python3 $TOOL index $T/lib2 --key $T/lib/rpk-signing.key --serial 2 >/dev/null
ok "2. the list carries the old name in an 11th field" $(grep -q "^P	rudolf-new	2.0	.*	MIT	rudolf-old$" $T/lib2/index.txt && echo 1 || echo 0) "$(cat $T/lib2/index.txt)"
printf '%s\n' $T/lib2 > $T/sources; $T/rpk refresh >/dev/null 2>&1; s=$($T/rpk status)
ok "3. status: the old package's update is its new name" $(has "$s" '"name":"rudolf-old"' && has "$s" '"update":"2.0","renamed":"rudolf-new","renamedTitle":"rudolf-new"' | grep -q 1 && echo 1 || echo 0) "$s"
ok "4. ...and the new one is listed as replacing it" $(has "$s" '"replaces":"rudolf-old"') "$s"
o=$($T/rpk update 2>&1); r=$?
ok "5. Update puts the new package in the old one's place and removes the old" $([ $r = 0 ] && grep -q "rudolf-new 2.0" $T/mnt/rudolf-new/www/hello.txt && [ ! -e $T/root/db/rudolf-old.info ] && [ ! -e $T/root/store/rudolf-old.rpk ] && echo 1 || echo 0) "$r $o"
ok "6. ...it says so, and the health log records the rename" $([ "$(has "$o" "rudolf-old is now rudolf-new")" = 1 ] && grep -q "library renamed rudolf-old 1.0 to rudolf-new 2.0" $T/hlog && echo 1 || echo 0) "$o $(cat $T/hlog)"
# Install of the old name (the App Store's Update button) does the same
$T/rpk remove rudolf-new >/dev/null 2>&1; printf '%s\n' $T/lib1 > $T/sources; $T/rpk refresh >/dev/null 2>&1; $T/rpk install rudolf-old >/dev/null 2>&1
printf '%s\n' $T/lib2 > $T/sources; $T/rpk refresh >/dev/null 2>&1
o=$($T/rpk install rudolf-old 2>&1); r=$?
ok "7. Install of the old name (its Update button) installs the new one in its place" $([ $r = 0 ] && [ -e $T/root/db/rudolf-new.info ] && [ ! -e $T/root/db/rudolf-old.info ] && echo 1 || echo 0) "$r $o"
$T/rpk remove rudolf-new >/dev/null 2>&1
o=$($T/rpk install rudolf-old 2>&1); r=$?
ok "8. not installed, the old name installs the new package" $([ $r = 0 ] && [ -e $T/root/db/rudolf-new.info ] && [ ! -e $T/root/db/rudolf-old.info ] && [ "$(has "$o" "now called rudolf-new")" = 1 ] && echo 1 || echo 0) "$r $o"
# a system package is never replaced by a Library package's rename
python3 $TOOL build $(pk sysapp 1.0) $T/sysrepo/sysapp.rpk --key $T/sys/rpk-signing.key >/dev/null
python3 $TOOL index $T/sysrepo --key $T/sys/rpk-signing.key --serial 1 >/dev/null
printf '%s\n' $T/sysrepo > $T/sources; $T/rpk refresh >/dev/null 2>&1; $T/rpk install sysapp >/dev/null 2>&1
python3 $TOOL build $(pk rudolf-grab 1.0 "replaces = sysapp
") $T/lib2/rudolf-grab.rpk --key $T/lib/rpk-signing.key >/dev/null
python3 $TOOL index $T/lib2 --key $T/lib/rpk-signing.key --serial 3 >/dev/null
printf '%s\n%s\n' $T/sysrepo $T/lib2 > $T/sources; $T/rpk refresh >/dev/null 2>&1
o=$($T/rpk update 2>&1)
ok "9. a Library package that says it replaces a system package changes nothing" $([ -e $T/root/db/sysapp.info ] && [ ! -e $T/root/db/rudolf-grab.info ] && echo 1 || echo 0) "$o"
# an outside developer's package listed by the Library, claiming to replace the Library's: refused, and taken away again
python3 $TOOL cert $T/good.cert --key $T/lib/rpk-signing.key --name "Alex Doe" --github alexdoe --pubkey $DEV --prefix alex- --days 365 >/dev/null
rm -f $T/lib2/rudolf-grab.rpk
python3 $TOOL build $(pk alex-new 1.0 "replaces = rudolf-new
") $T/lib2/alex-new.rpk --key $T/dev/rpk-signing.key --cert $T/good.cert >/dev/null
python3 $TOOL index $T/lib2 --key $T/lib/rpk-signing.key --serial 4 >/dev/null
printf '%s\n' $T/lib2 > $T/sources; $T/rpk refresh >/dev/null 2>&1
o=$($T/rpk update 2>&1)
ok "10. an outside developer's package cannot take the Library's package's place (the Library's stays, the developer's is taken away)" $([ -e $T/root/db/rudolf-new.info ] && [ ! -e $T/root/db/alex-new.info ] && [ "$(has "$o" "not the Library's own package")" = 1 ] && echo 1 || echo 0) "$o"
ok "11. a list without the field is read as before (the 10 fields of 1.6.1)" $(grep -c "^P	" $T/lib1/index.txt | grep -qx 1 && [ "$(grep "^P	" $T/lib1/index.txt | awk -F'\t' '{print NF}')" = 11 ] && echo 1 || echo 0) "$(cat $T/lib1/index.txt)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
