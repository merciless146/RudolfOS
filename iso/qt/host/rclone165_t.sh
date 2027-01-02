#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 14, item 3): rpk's kind "rclone", the Library's rudolf-rclone. Throwaway keys; the "rclone" here is a
# small static program made by this test (the real one only when RCLONE names a copy whose signature was checked: never on GitHub).
#   I. installed by an administrator only (--rclone); the program where only root can write, in a folder no account can enter, run by
#      its own user from the descriptor that was checked; nothing at /pkg; rpk run and an unflagged removal refused
#   F. refused: an outside developer's, an unsigned one, another name, another kind under its name, no SHA-256, a program that is not
#      the one named, for another processor, needing a loader, a link, anything else in it
#   O. rclone_open and rpk rclone-check: one byte changed, owner, permissions, a second name, a link, the record, the folder
#   U. updates: in place whole, by itself; a full disk changes nothing; a damaged one got again; a half-made one cleared away
#   R. a revocation takes the program away; a newer one comes back; removed: nothing left
#   M. each protection taken out of rpk in turn: the check that watches it fails
# Needs root (loop mounts), gcc with a static libc, mksquashfs, python3 with cryptography.     sh rclone165_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); ISO=$(cd "$HERE/../.." && pwd); SYS=$ISO/sys; TOOL=$ISO/pkgtools/rpk-tool.py
T=$(mktemp -d /var/tmp/rc165.XXXXXX); chmod 755 $T
cleanup() { for m in $(grep " $T/" /proc/mounts | cut -d" " -f2 | sort -r); do umount -d $m 2>/dev/null || umount $m; done; rm -rf $T; }
trap cleanup EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') F=$((F+1)); echo "FAIL $1 - $(echo "$3" | head -c 700)";; *) echo "PASS $1";; esac; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
yes_if() { if eval "$1"; then echo 1; else echo 0; fi; }
nobody() { setpriv --reuid=65534 --regid=65534 --clear-groups sh -c "$*" >/dev/null 2>&1; }   # (through a shell: setpriv itself still has root's rights when it starts a program)
sha() { sha256sum "$1" | cut -d' ' -f1; }

gcc -O2 -Wall -Werror -Wno-misleading-indentation -o $T/rpk $SYS/rpk.c -lcrypto || { echo "FAIL build (rpk)"; exit 1; }
gcc -O2 -Wall -Werror -o $T/rcstart $HERE/fixtures/rcstart.c -lcrypto || { echo "FAIL build (rcstart)"; exit 1; }
standin() { printf '#include <stdio.h>\n#include <unistd.h>\nint main(void) { printf("rclone v%s as %%d:%%d\\n", getuid(), getgid()); return 0; }\n' $1 > $T/s.c; gcc -O2 $3 -o $2 $T/s.c || exit 1; }
standin 9.9.1 $T/rc1 -static; standin 9.9.2 $T/rc2 -static; standin 9.9.3 $T/rcdyn
[ -z "$RCLONE" ] || cp "$RCLONE" $T/rc1
V1=$($T/rc1 version | head -1 | sed 's/ as .*//')
Z=$(printf '%064d' 7)
for k in sys lib dev; do python3 $TOOL keygen $T/$k >/dev/null; done
python3 $TOOL cert $T/dev.cert --key $T/lib/rpk-signing.key --name Dev --github dev --pubkey $(cat $T/dev/rpk-signing.pub) --prefix rudolf- >/dev/null
# PKGVERSION PROGRAM KEY OUT  (HOOK: changes to the folder $d; CERT; the tool's own checks are left out, rpk's are what is tried)
mk() { d=$T/p; rm -rf $d; mkdir -p $d/licenses; cp $2 $d/rclone; chmod 755 $d/rclone; echo MIT > $d/licenses/COPYING
	printf 'name = rudolf-rclone\nversion = %s\nkind = rclone\ntitle = rclone\nsummary = test\nlicense = MIT\nrclone = 9.9.%s\nrclone_sha256 = %s\nrclone_zip_sha256 = %s\narch = %s\n' $1 ${1##*-} $(sha $2) $Z $(uname -m) > $d/PKGINFO
	[ -z "$HOOK" ] || eval "$HOOK"
	python3 - $TOOL $d $4 $T/$3/rpk-signing.key "$CERT" <<'P' >/dev/null || { echo "FAIL a package could not be made"; exit 1; }
import importlib.util, sys
s = importlib.util.spec_from_file_location('rt', sys.argv[1]); m = importlib.util.module_from_spec(s); s.loader.exec_module(m)
m.check_info = lambda i, w: None; m.build(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5] or None)
P
}
mkdir -p $T/repo; SER=0
list() { SER=$((SER+1)); python3 $TOOL index $T/repo --key $T/lib/rpk-signing.key --serial $SER >/dev/null; }
export RPK_MNT=$T/mnt RPK_DISC=$T/nodisc RPK_KEYS=$T/sys/rpk-signing.pub RPK_LIBRARY_KEYS=$T/lib/rpk-signing.pub RPK_SOURCES=$T/sources RPK_SYSEXT_SOURCE=$T/none
export RPK_ROOT=$T/root RPK_RCLONE_DIR=$T/var/lib/rclone RPK_HEALTH=$T/health
printf '#!/bin/sh\necho "$2 $3" >> %s/hlog\n' $T > $T/health; chmod +x $T/health; : > $T/hlog
echo $T/repo > $T/sources; D=$RPK_RCLONE_DIR; I=$T/root/db/rudolf-rclone.info
mk 1-1 $T/rc1 lib $T/g1.rpk; mk 1-2 $T/rc2 lib $T/g2.rpk; cp $T/g1.rpk $T/repo/rudolf-rclone.rpk; list
none() { [ ! -e $D ] && [ ! -e $D.new ] && [ ! -e $I ] && [ ! -e $T/root/store/rudolf-rclone.rpk ]; }

# ---------------------------------------------------------------- I. installed
o=$($T/rpk install rudolf-rclone 2>&1); r=$?
ok "I1. without an administrator (--rclone): refused, nothing kept" $(yes_if "[ $r != 0 ] && none")$(has "$o" "an administrator installs it") "$r $o"
o=$($T/rpk install --rclone rudolf-rclone 2>&1); r=$?
ok "I2. with one, from the Library's signed list: installed" $(yes_if "[ $r = 0 ] && grep -qx 'kind = rclone' $I && grep -qx 'signed = library' $I") "$r $o"
ok "I3. the program root's and its own group's 0550, its folder 0750, its record the SHA-256 the package names" \
	$(yes_if "[ \"\$(stat -c '%u:%g %a' $D/rclone)\" = '0:959 550' ] && [ \"\$(stat -c '%u:%g %a' $D)\" = '0:959 750' ] && [ \"\$(stat -c '%u %a' $D/rclone.sha256)\" = '0 444' ] && [ \"\$(cat $D/rclone.sha256)\" = $(sha $T/rc1) ] && [ \"\$(sha256sum < $D/rclone | cut -d' ' -f1)\" = $(sha $T/rc1) ]") "$(ls -la $D)"
ok "I4. nothing at /pkg, nothing half-made left, nothing still mounted" $(yes_if "[ ! -e $T/mnt/rudolf-rclone/rclone ] && [ ! -e $D.new ] && ! grep -q ' $T/' /proc/mounts") "$(grep $T /proc/mounts)"
o=$($T/rcstart $D 2>&1); ok "I5. its own user runs the descriptor that was checked" $(has "$o" "$V1") "$o"
[ -n "$RCLONE" ] || ok "I6. ...as 959:959" $(has "$o" "as 959:959") "$o"
ok "I7. an account can neither read nor run it, nor see its folder" \
	$(yes_if "! nobody $D/rclone && ! nobody cat $D/rclone && ! nobody ls $D && nobody true") ""
ok "I8. its own user can change nothing there" $(yes_if "! setpriv --reuid=959 --regid=959 --clear-groups sh -c 'echo x >> $D/rclone || rm -f $D/rclone || touch $D/x' 2>/dev/null && [ -e $D/rclone ] && [ ! -e $D/x ]") "$(ls -la $D)"
o=$($T/rpk run rudolf-rclone 2>&1); r=$?; ok "I9. rpk run refuses it" $(yes_if "[ $r != 0 ]")$(has "$o" "not started from here") "$o"
o=$($T/rpk rclone-check); r=$?; ok "I10. rpk rclone-check: ok and the release" $(yes_if "[ $r = 0 ] && [ '$o' = 'ok 9.9.1' ]") "$r $o"
o=$($T/rpk remove rudolf-rclone 2>&1); r=$?; ok "I11. without an administrator it is not removed either" $(yes_if "[ $r != 0 ] && [ -e $D/rclone ] && [ -e $I ]")$(has "$o" "an administrator removes it") "$o"
ok "I12. the health log says who signed it" $(has "$(cat $T/hlog)" "library installed rudolf-rclone 1-1, signed by the Rudolf OS Library") "$(cat $T/hlog)"
S0=$(stat -c '%i %Y' $D/rclone); $T/rpk mount-all >/dev/null 2>&1
ok "I13. a start's mount-all leaves it alone" $(yes_if "[ ! -e $T/mnt/rudolf-rclone/rclone ]") ""

# ---------------------------------------------------------------- F. refused (each tried over the one installed, which stays)
bad() { # LABEL WORDS ; the package is $T/b.rpk
	o=$($T/rpk install-file --rclone $T/b.rpk 2>&1); r=$?
	ok "$1" $(yes_if "[ $r != 0 ] && grep -qx 'version = 1-1' $I && [ \"\$(stat -c '%i %Y' $D/rclone)\" = '$S0' ] && [ ! -e $D.new ]")$(has "$o" "$2") "$r $o"; }
CERT=$T/dev.cert; mk 1-2 $T/rc2 dev $T/b.rpk; CERT=; bad "F1. an outside developer's" "outside developer"
python3 $TOOL keygen $T/who >/dev/null; mk 1-2 $T/rc2 who $T/b.rpk; bad "F2. signed by an unknown key" "not from a trusted key"
HOOK='sed -i "s/^name = .*/name = rudolf-other/" $d/PKGINFO'; mk 1-2 $T/rc2 lib $T/b.rpk; bad "F3. another name" "only the Library's rudolf-rclone"
HOOK='sed -i "s/^kind = .*/kind = addon/" $d/PKGINFO'; mk 1-2 $T/rc2 lib $T/b.rpk; bad "F4. another kind under its name" "only rclone itself"
HOOK='sed -i "/^rclone_sha256/d" $d/PKGINFO'; mk 1-2 $T/rc2 lib $T/b.rpk; bad "F5. no SHA-256 of the program" "SHA-256 lines"
HOOK='sed -i "s/^rclone_zip_sha256 = .*/rclone_zip_sha256 = no/" $d/PKGINFO'; mk 1-2 $T/rc2 lib $T/b.rpk; bad "F6. no SHA-256 of rclone's archive" "SHA-256 lines"
HOOK='printf x >> $d/rclone'; mk 1-2 $T/rc2 lib $T/b.rpk; bad "F7. a program that is not the one it names (the SHA-256 taken from what was written)" "its SHA-256 differs"
HOOK='sed -i "s/^arch = .*/arch = mips/" $d/PKGINFO'; mk 1-2 $T/rc2 lib $T/b.rpk; bad "F8. for another processor, by its own word" "processor (arch"
HOOK='printf "\\363\\000" | dd of=$d/rclone bs=1 seek=18 conv=notrunc 2>/dev/null'; mk 1-2 $T/rc2 lib $T/b.rpk; bad "F9. ...by the program itself" "not a program for this computer"
HOOK='printf "#!/bin/sh\necho hi\n" > $d/rclone'; mk 1-2 $T/rc2 lib $T/b.rpk; bad "F10. a script" "not a program for this computer"
HOOK=; mk 1-2 $T/rcdyn lib $T/b.rpk; bad "F11. a program that needs a loader and libraries" "needs other files"
HOOK='rm $d/rclone; ln -s /bin/sh $d/rclone'; mk 1-2 $T/rc2 lib $T/b.rpk; bad "F12. a link in its place" "holds only PKGINFO, rclone"
HOOK='echo x > $d/rclone.conf'; mk 1-2 $T/rc2 lib $T/b.rpk; bad "F13. anything else in it" "holds only PKGINFO, rclone"
HOOK='ln -s /etc/shadow $d/licenses/x'; mk 1-2 $T/rc2 lib $T/b.rpk; bad "F14. a link in licenses/" "other than plain files"
HOOK='rm $d/rclone'; mk 1-2 $T/rc2 lib $T/b.rpk; bad "F15. no rclone in it" "holds no rclone"
HOOK='sed -i "s/^rclone = .*/rclone = 1.2/" $d/PKGINFO'; mk 1-2 $T/rc2 lib $T/b.rpk; bad "F16. a version that is not one" "rclone version"
HOOK=; cp $T/g2.rpk $T/b.rpk; printf x | dd of=$T/b.rpk bs=1 seek=5000 conv=notrunc 2>/dev/null; bad "F17. one byte of the package changed" "not from a trusted key"
# (the disc's own list is trusted without signatures: not for this kind)
mkdir -p $T/disc; mk 1-2 $T/rc2 who $T/disc/rudolf-rclone.rpk; python3 $TOOL index $T/disc --key $T/who/rpk-signing.key --serial 1 >/dev/null
o=$(RPK_DISC=$T/disc $T/rpk install --rclone rudolf-rclone 2>&1); r=$?
ok "F18. from a disc's list, its package signed by nobody Rudolf OS knows" $(yes_if "[ $r != 0 ] && grep -qx 'version = 1-1' $I")$(has "$o" "must be signed by Rudolf OS or its Library") "$r $o"
# rpk-tool.py says the same when a package is made
tool() { mk 1-2 $T/rc2 lib $T/b.rpk; python3 $TOOL build $T/p $T/t.rpk --key $T/lib/rpk-signing.key 2>&1; }
HOOK=; o=$(tool); HOOK='sed -i "/^rclone_sha256/d" $d/PKGINFO'; o1=$(tool); HOOK='sed -i "s/^kind = .*/kind = addon/" $d/PKGINFO'; o2=$(tool); HOOK=
ok "F19. rpk-tool.py makes a right one, and not one without its SHA-256 or of another kind" $(has "$o" "rudolf-rclone 1-2,")$(has "$o1" "rclone_sha256")$(has "$o2" "only rclone itself") "$o | $o1 | $o2"

# ---------------------------------------------------------------- O. opened
cp -a $D $T/keep; back() { chattr -i $D/rclone 2>/dev/null; rm -rf $D; cp -a $T/keep $D; }
no() { # LABEL WORDS CHANGE
	eval "$3"; o=$($T/rcstart $D 2>&1); r=$?; c=$($T/rpk rclone-check); cr=$?; back
	ok "$1" $(yes_if "[ $r = 3 ] && [ $cr = 1 ]")$(has "$o" "$2")$(has "$c" "$2") "$r $o | $cr $c"; }
no "O1. one byte changed (same size, owner and time)" "SHA-256 differs" 'printf Z | dd of=$D/rclone bs=1 seek=4000 conv=notrunc 2>/dev/null; touch -r $T/keep/rclone $D/rclone'
no "O2. longer by a byte" "SHA-256 differs" 'printf Z >> $D/rclone'
no "O3. someone else's file" "owner or its permissions" 'chown 65534 $D/rclone; chmod 550 $D/rclone'
no "O4. one that others may run" "owner or its permissions" 'chmod 555 $D/rclone'
no "O5. a set-user-ID one" "owner or its permissions" 'chmod 4550 $D/rclone'
no "O6. a second name for it" "owner or its permissions" 'ln $D/rclone $D/../again'; rm -f $D/../again
no "O7. a link in its place" "itself is missing" 'mv $D/rclone $D/../r; ln -s $D/../r $D/rclone'; rm -f $D/../r
no "O8. gone" "itself is missing" 'rm $D/rclone'
no "O9. a folder others may write" "change rclone's folder" 'chmod 777 $D'
no "O10. the record damaged" "missing or damaged" 'chmod 644 $D/rclone.sha256; echo zz > $D/rclone.sha256'
no "O11. the record others may write" "missing or damaged" 'chmod 666 $D/rclone.sha256'
no "O12. the folder gone" "not on this computer" 'rm -rf $D'
no "O13. a named pipe in its place (it does not wait)" "owner or its permissions" 'rm $D/rclone; mkfifo $D/rclone'
cp $T/rc2 $D/r2; eval 'cat $D/r2 > $D/rclone; rm $D/r2; chmod 644 $D/rclone.sha256; sha $T/rc2 > $D/rclone.sha256; chmod 444 $D/rclone.sha256'
c=$($T/rpk rclone-check); r=$?; back
ok "O14. another program with a record to match: not the installed package's (rpk rclone-check)" $(yes_if "[ $r = 1 ]")$(has "$c" "not the one the installed package holds") "$r $c"
cp $T/root/store/rudolf-rclone.rpk $T/st; printf x | dd of=$T/root/store/rudolf-rclone.rpk bs=1 seek=5000 conv=notrunc 2>/dev/null; c=$($T/rpk rclone-check); r=$?; cp $T/st $T/root/store/rudolf-rclone.rpk
ok "O15. the kept package changed: said by rclone-check" $(yes_if "[ $r = 1 ]")$(has "$c" "no longer the signed one") "$r $c"
o=$($T/rcstart $D "rm $D/rclone; cp $T/rc2 $D/rclone; chmod 755 $D/rclone" 2>&1); back
ok "O16. another put in its place after the look: what was looked at runs" $(has "$o" "$V1") "$o"

# ---------------------------------------------------------------- U. updates
o=$($T/rpk update 2>&1); ok "U1. nothing newer: nothing done" $(has "$o" "up to date")$(yes_if "[ \"\$(cat $D/version)\" = '9.9.1 1-1' ]") "$o"
S0=$(stat -c '%i' $D); printf Z >> $D/rclone; o=$($T/rpk update 2>&1); r=$?
ok "U2. a damaged one is got again by the next update" $(yes_if "[ $r = 0 ] && [ \"\$($T/rpk rclone-check)\" = 'ok 9.9.1' ]")$(has "$o" "Installed rudolf-rclone 1-1") "$o"
rm -rf $D; o=$($T/rpk install --rclone rudolf-rclone 2>&1); r=$?
ok "U3. ...or by an install, when it is gone" $(yes_if "[ $r = 0 ] && [ \"\$($T/rpk rclone-check)\" = 'ok 9.9.1' ]") "$o"
mkdir $D.new; echo half > $D.new/rclone   # (a power cut in the middle of an earlier one)
cp $T/g2.rpk $T/repo/rudolf-rclone.rpk; list; o=$($T/rpk update 2>&1); r=$?
ok "U4. a newer one comes with the ordinary update, over a half-made one; the old one and the half are gone" \
	$(yes_if "[ $r = 0 ] && [ \"\$($T/rpk rclone-check)\" = 'ok 9.9.2' ] && [ \"\$(cat $D/version)\" = '9.9.2 1-2' ] && [ ! -e $D.new ] && [ \"\$(stat -c '%u:%g %a' $D/rclone)\" = '0:959 550' ]") "$o"
o=$($T/rcstart $D 2>&1); ok "U5. ...and it is the newer that runs" $(has "$o" "v9.9.2") "$o"
# a full disk: the folder rclone is kept in is a small disk of its own, with room for the one there but not for two
mkdir -p $T/small; mount -t tmpfs -o size=$(( ($(stat -c %s $T/rc1) + $(stat -c %s $T/rc2) / 2) / 1024 ))k,mode=755 none $T/small
cp $T/g1.rpk $T/repo/rudolf-rclone.rpk; list
RPK_ROOT=$T/root2 RPK_RCLONE_DIR=$T/small/rclone $T/rpk install --rclone rudolf-rclone >/dev/null 2>&1; A=$(RPK_ROOT=$T/root2 RPK_RCLONE_DIR=$T/small/rclone $T/rpk rclone-check)
cp $T/g2.rpk $T/repo/rudolf-rclone.rpk; list; o=$(RPK_ROOT=$T/root2 RPK_RCLONE_DIR=$T/small/rclone $T/rpk update 2>&1); r=$?; B=$(RPK_ROOT=$T/root2 RPK_RCLONE_DIR=$T/small/rclone $T/rpk rclone-check)
ok "U6. no room for the newer one: said, the old one whole and in use, nothing left behind" \
	$(yes_if "[ $r != 0 ] && [ '$A' = 'ok 9.9.1' ] && [ '$B' = 'ok 9.9.1' ] && [ ! -e $T/small/rclone.new ] && grep -qx 'version = 1-1' $T/root2/db/rudolf-rclone.info && [ ! -e $T/root2/db/rudolf-rclone.info.new ]")$(has "$o" "is the disk full") "$r $A $B $o"
umount $T/small

# ---------------------------------------------------------------- R. revoked, removed
echo "pkg rudolf-rclone 1-2" > $T/repo/revoked.txt; list
mount --bind $D $D && mount -o remount,bind,ro $D; $T/rpk refresh >/dev/null 2>&1; A=$([ -e $D/rclone ] && echo there); B=$($T/rpk rclone-check); umount $D
$T/rpk refresh >/dev/null 2>&1; c=$($T/rpk rclone-check)
ok "R1. revoked by the Library: the program is taken away at the next refresh, and it is said" $(yes_if "[ ! -e $D ] && [ -e $T/root/db/rudolf-rclone.disabled ]")$(has "$c" "revoked this rclone")$(has "$(cat $T/hlog)" "library disabled rudolf-rclone 1-2") "$c $(ls $D 2>&1)"
ok "R1b. ...also when it could not be taken away the first time (a disk that took no change then): said to be revoked all the while, and gone at the refresh after" $(yes_if "[ '$A' = there ] && [ ! -e $D ]")$(has "$B" "revoked this rclone") "$A $B $(ls $D 2>&1)"
o=$($T/rpk update 2>&1); o2=$($T/rpk install --rclone rudolf-rclone 2>&1); ok "R2. ...and not brought back by an update or an install" $(yes_if "[ ! -e $D ]") "$o $o2"
cp $T/rc2 $T/rc3; printf x >> $T/rc3; mk 1-3 $T/rc3 lib $T/repo/rudolf-rclone.rpk; list; o=$($T/rpk update 2>&1); c=$($T/rpk rclone-check)
ok "R3. a newer one that is not revoked comes with the next update" $(yes_if "[ '$c' = 'ok 9.9.3' ] && [ ! -e $T/root/db/rudolf-rclone.disabled ]") "$c $o"
o=$($T/rpk remove --rclone rudolf-rclone 2>&1); r=$?
ok "R4. removed by an administrator: nothing of it left" $(yes_if "[ $r = 0 ] && none && ! grep -q ' $T/' /proc/mounts") "$r $o $(ls -la $D 2>&1)"
c=$($T/rpk rclone-check); ok "R5. ...and rclone-check says it is not installed" $(has "$c" "not installed") "$c"
# rudolfd: what the page sends as names (pkg/install, pkg/remove) is names only
{ printf '#include <ctype.h>\n#include <stdio.h>\n#include <string.h>\n'; sed -n '/^static int pkg_names_ok(/,/^}/p' $SYS/rudolfd.c
  printf 'int main(int c, char **v) { for (int i = 1; i < c; i++) putchar(pkg_names_ok(v[i]) ? 49 : 48); return 0; }\n'; } > $T/n.c
gcc -O2 -Wall -Werror -o $T/n $T/n.c; o=$($T/n rudolf-quake a,b-c,d_e 7zip,rudolf-rclone); o2=$($T/n --rclone -x _x a,--rclone,b a,-b 'a;b' 'a b' '')
ok "R6. rudolfd takes package names as names only: each begins with a letter or a digit" $(yes_if "[ '$o' = 111 ] && [ '$o2' = 00000000 ]") "$o $o2"

# ---------------------------------------------------------------- M. each protection taken out
if [ -z "$RC_MUT" ]; then
	mut() { # LABEL FILE SED FAILING-CHECK
		rm -rf $T/m; mkdir -p $T/m/iso/qt/host $T/m/iso/pkgtools $T/m/iso/sys; cp $SYS/rpk.c $SYS/rudolfd.c $SYS/rpk-rclone.inc $SYS/rudolf-rclone.h $SYS/rudolf-dvdcss.h $T/m/iso/sys/
		cp $TOOL $T/m/iso/pkgtools/; cp $HERE/rclone165_t.sh $T/m/iso/qt/host/; mkdir $T/m/iso/qt/host/fixtures; cp $HERE/fixtures/rcstart.c $T/m/iso/qt/host/fixtures/
		sed -i "$3" $T/m/iso/sys/$2; if cmp -s $T/m/iso/sys/$2 $SYS/$2; then ok "$1" 0 "the change did not apply"; return; fi
		o=$(RC_MUT=1 RCLONE= sh $T/m/iso/qt/host/rclone165_t.sh 2>&1); ok "$1" $(has "$o" "FAIL $4. ") "$(echo "$o" | grep FAIL; echo "$o" | tail -1)"; }
	mut "M1. without the administrator's word, I1 fails" rpk.c 's/rc && !RCOK && !LOOK/rc \&\& 0/' I1
	mut "M2. ...at the removal, I11" rpk.c 's/if (!RCOK) { say/if (0) { say/' I11
	mut "M3. without the class of its signature, F1" rpk-rclone.inc 's/^\tif (cls != 1 && cls != 2) return.*/\t(void)cls;/' F1
	mut "M4. ...and F18, the disc's" rpk-rclone.inc 's/^\tif (cls != 1 && cls != 2) return.*/\t(void)cls;/' F18
	mut "M5. its name open to another kind, F4" rpk.c 's/!rc && !strcmp(name, RCLONE_PKG)/0/' F4
	mut "M6. a program that needs a loader, F11" rpk-rclone.inc 's/p.p_type == PT_INTERP/0/' F11
	mut "M7. the SHA-256 not compared, F7" rudolf-rclone.h 's/ || strcmp(now, rec)//' F7
	mut "M8. owner and permissions not looked at, O4" rudolf-rclone.h 's/ || (st.st_mode \& 07777) != 0550//' O4
	mut "M9. mounted as other packages are, I4" rpk.c '/Part 14: never where an account can run it/d' I4
	mut "M10. the program left after a revocation, R1" rpk.c 's/"rclone") && rclone_drop())/"rclone") \&\& 0)/' R1
	mut "M11. not put in place whole, U4" rpk-rclone.inc 's/if (rclone_rm(n) || mkdir(n, 0700)) return full;/if (mkdir(n, 0700)) return full;/' U4
	mut "M12. names that begin with a dash, R6" rudolfd.c '/each name begins with a letter or a digit/d' R6
fi
echo "$((N-F))/$N passed"; [ $F = 0 ]
