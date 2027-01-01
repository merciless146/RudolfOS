#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 9, item 4): the Rudolf OS Library's packages of Debian packages (rpk's kind "debs": rudolf-wine)
# given to Debian's apt. Part 1, rpk (sys/rpk.c, throwaway keys): a Library-signed one installs and runs rudolf-debian after it;
# an outside developer's is refused, and so is one holding anything but PKGINFO, debs/*.deb and source/, a link, a list of
# packages Debian would not take, or no Debian 13; rpk run refuses it; debs-list and debs-export check the stored file again (a
# changed byte, a revocation). Part 2, the handover with the real apt: rudolf-debian's own debs_sync() and rudolf-debs.sh, run
# on this machine's apt and dpkg in a mount namespace of the test's own (its sources, pins, lists and /var/lib/rudolf-debs are
# empty folders of the namespace; a local folder stands in for Debian's mirror) with stand-in packages rwtest-core and
# rwtest-data: Debian's installed, rudolf's taken in their place, kept over Debian's newer, given back on removal (and kept,
# then given back later, when Debian's cannot be got), a first install's main package, an update, refused .debs, nothing
# done twice. The stand-in packages are purged at the end. Needs root (mounts, dpkg).   sh debs164_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); I=$HERE/../..; TOOL=$I/pkgtools/rpk-tool.py
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root (loop mounts, dpkg)"; echo "0/0 passed"; exit 0; }
T=$(mktemp -d /var/tmp/debs164.XXXXXX); chmod 755 $T
cleanup() { for m in $(grep " $T/" /proc/mounts | cut -d" " -f2); do umount -d $m 2>/dev/null; done
	dpkg -P rwtest-core rwtest-data rwtest-other >/dev/null 2>&1; rm -rf $T; }
trap cleanup EXIT
cat > $T/fn.sh <<'FN'
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
yes_if() { if eval "$1"; then echo 1; else echo 0; fi; }


# stand-in Debian packages: NAME VERSION ARCH [DEPENDS] -> $T/debs/NAME_VERSION_ARCH.deb
mkdeb() { d=$T/build/$1-$2; rm -rf $d; mkdir -p $d/DEBIAN $d/usr/share/rwtest
	printf 'Package: %s\nVersion: %s\nArchitecture: %s\nMaintainer: Rudolf OS test <test@invalid>\nDescription: debs164_t stand-in\n' $1 $2 $3 > $d/DEBIAN/control
	[ -n "${4:-}" ] && printf 'Depends: %s\n' "$4" >> $d/DEBIAN/control
	echo "$1 $2" > $d/usr/share/rwtest/$1.txt; mkdir -p $T/debs; dpkg-deb -Zxz --build --root-owner-group $d $T/debs/${1}_$(echo $2 | tr : %)_$3.deb >/dev/null; }
# a package of Debian packages: NAME VERSION KEY OUT "DEBFILES" [EXTRA PKGINFO] [CERT]
mkrpk() { d=$T/p/$1-$2; rm -rf $d; mkdir -p $d/debs; for f in $5; do cp $T/debs/$f $d/debs/; done
	printf 'name = %s\nversion = %s\nkind = debs\ntitle = %s\nsummary = test\nlicense = LGPL-2.1-or-later\ndebian = 13\ndebs = rwtest-core rwtest-data\nmain = rwtest-core\n%s' $1 $2 $1 "${6:-}" > $d/PKGINFO
	[ -n "${7:-}" ] && C="--cert $7" || C=""
	python3 $TOOL build $d $4 --key $T/$3/rpk-signing.key $C >/dev/null; }
# (a PKGINFO rpk-tool itself would refuse: built with its own checks left out)
mkraw() { python3 - "$TOOL" "$1" "$2" "$3" <<'P'
import importlib.util, sys
s = importlib.util.spec_from_file_location('rt', sys.argv[1]); m = importlib.util.module_from_spec(s); s.loader.exec_module(m)
m.check_info = lambda i, w: None; m.build(sys.argv[2], sys.argv[3], sys.argv[4])
P
}
# Debian's mirror, standing in: a local flat repository
mkmirror() { rm -rf $T/mirror; mkdir -p $T/mirror; for f in "$@"; do cp $T/debs/$f $T/mirror/; done
	MIRN=$((${MIRN:-0}+1)); md=$(LC_ALL=C date -u -d "-$((100-MIRN)) min" '+%a, %d %b %Y %H:%M:%S UTC')   # (a new Date each time, in the past: apt reads a changed list only when its Release changed)
	(cd $T/mirror && dpkg-scanpackages -m . > Packages 2>/dev/null && printf 'Origin: Debian\nLabel: Debian\nSuite: stable\nCodename: trixie\nDate: %s\nSHA256:\n %s %s Packages\n' "$md" "$(sha256sum Packages | cut -d' ' -f1)" "$(stat -c %s Packages)" > Release); chmod -R a+rX $T/mirror; }
FN
printf 'T=%s; TOOL=%s; I=%s\n' "$T" "$TOOL" "$I" >> $T/fn.sh
. $T/fn.sh
python3 $I/systools/mkdebsh.py --check >/dev/null; ok "0. rudolf-debs.h is rudolf-debs.sh (mkdebsh.py --check)" $([ $? = 0 ] && echo 1 || echo 0) "run iso/systools/mkdebsh.py"
gcc -O2 -o $T/rpk $I/sys/rpk.c -lcrypto || exit 1
python3 $TOOL keygen $T/sys >/dev/null; python3 $TOOL keygen $T/lib >/dev/null; python3 $TOOL keygen $T/dev >/dev/null
export RPK_ROOT=$T/root RPK_MNT=$T/mnt RPK_DISC=$T/nodisc RPK_KEYS=$T/sys/rpk-signing.pub RPK_LIBRARY_KEYS=$T/lib/rpk-signing.pub RPK_SOURCES=$T/sources RPK_HEALTH=""
export DEBIAN_FRONTEND=noninteractive
: > $T/sources
mkdeb rwtest-data 1.0-1+rudolf1 all; mkdeb rwtest-core 1.0-1+rudolf1 amd64 "rwtest-data (= 1.0-1+rudolf1)"
OURS="rwtest-core_1.0-1+rudolf1_amd64.deb rwtest-data_1.0-1+rudolf1_all.deb"

# ---------------------------------------------------------------- part 1: rpk
printf '#!/bin/sh\necho "hook $*" >> %s/hook\n' $T > $T/hookstand; chmod +x $T/hookstand; export RPK_DEBIAN=$T/hookstand
mkrpk rudolf-rwtest 1.0 lib $T/rw.rpk "$OURS"
o=$($T/rpk install-file $T/rw.rpk 2>&1); r=$?
ok "1. a Library-signed package of Debian packages installs (mounted, its .deb files there)" $(yes_if "[ $r = 0 ] && [ -f $T/mnt/rudolf-rwtest/debs/rwtest-core_1.0-1+rudolf1_amd64.deb ]") "$r $o"
ok "2. ...recorded as the Library's, kind debs" $(yes_if "grep -qx 'signed = library' $T/root/db/rudolf-rwtest.info && grep -qx 'kind = debs' $T/root/db/rudolf-rwtest.info") "$(cat $T/root/db/rudolf-rwtest.info)"
ok "3. ...and rpk ran rudolf-debian debs after it" $(yes_if "grep -qx 'hook debs' $T/hook") "$(cat $T/hook 2>/dev/null)"
o=$($T/rpk run rudolf-rwtest 2>&1); ok "4. rpk run refuses it (nothing in it runs on Rudolf OS)" $(yes_if "[ $? != 0 ]") "$o"
ok "4b. ...saying so" $(has "$o" "holds Debian packages, which Rudolf OS's Debian uses") "$o"
# an outside developer's
python3 $TOOL cert $T/dev.cert --key $T/lib/rpk-signing.key --name Dev --github dev --pubkey $(cat $T/dev/rpk-signing.pub) --prefix devx- >/dev/null
mkrpk devx-wine 1.0 dev $T/dev.rpk "$OURS" "" $T/dev.cert
o=$($T/rpk install-file $T/dev.rpk 2>&1); r=$?
ok "5. an outside developer's package of Debian packages is refused" $(yes_if "[ $r != 0 ] && [ ! -e $T/root/store/devx-wine.rpk ]") "$r $o"
ok "5b. ...saying why" $(has "$o" "a package from an outside developer cannot hold Debian packages") "$o"
refused() {   # LABEL FILE WHY
	o=$($T/rpk install-file $2 2>&1); r=$?; n=$(basename $2 .rpk)
	ok "$1" $(yes_if "[ $r != 0 ] && [ \"\$(has \"\$o\" \"$3\")\" = 1 ]") "$r $o"; }
d=$T/p/x1; mkdir -p $d/debs $d/bin; cp $T/debs/rwtest-core_1.0-1+rudolf1_amd64.deb $d/debs/; printf '#!/bin/sh\n' > $d/bin/run; chmod +x $d/bin/run
printf 'name = rwx-bin\nversion = 1\nkind = debs\ntitle = t\nsummary = t\nlicense = MIT\ndebian = 13\ndebs = rwtest-core\n' > $d/PKGINFO; python3 $TOOL build $d $T/x1.rpk --key $T/lib/rpk-signing.key >/dev/null
refused "6. one holding a program beside debs/ is refused" $T/x1.rpk "holds only PKGINFO, debs/ and source/"
d=$T/p/x2; mkdir -p $d/debs; cp $T/debs/rwtest-core_1.0-1+rudolf1_amd64.deb $d/debs/; ln -s /etc/shadow $d/debs/x.deb
printf 'name = rwx-link\nversion = 1\nkind = debs\ntitle = t\nsummary = t\nlicense = MIT\ndebian = 13\ndebs = rwtest-core\n' > $d/PKGINFO; python3 $TOOL build $d $T/x2.rpk --key $T/lib/rpk-signing.key >/dev/null
refused "7. one with a link in debs/ is refused" $T/x2.rpk "something other than .deb files"
d=$T/p/x3; mkdir -p $d/debs; cp $T/debs/rwtest-core_1.0-1+rudolf1_amd64.deb $d/debs/; echo hi > $d/debs/notes.txt
printf 'name = rwx-txt\nversion = 1\nkind = debs\ntitle = t\nsummary = t\nlicense = MIT\ndebian = 13\ndebs = rwtest-core\n' > $d/PKGINFO; python3 $TOOL build $d $T/x3.rpk --key $T/lib/rpk-signing.key >/dev/null
refused "8. one with a file other than .deb in debs/ is refused" $T/x3.rpk "something other than .deb files"
d=$T/p/x4; mkdir -p $d/debs; cp $T/debs/rwtest-core_1.0-1+rudolf1_amd64.deb $d/debs/
printf 'name = rwx-names\nversion = 1\nkind = debs\ntitle = t\nsummary = t\nlicense = MIT\ndebian = 13\ndebs = rwtest-core Bad_Name\n' > $d/PKGINFO; python3 $TOOL build $d $T/x4.rpk --key $T/lib/rpk-signing.key >/dev/null
refused "9. one listing a name Debian would not take is refused" $T/x4.rpk "a name Debian would not take"
printf 'name = rwx-main\nversion = 1\nkind = debs\ntitle = t\nsummary = t\nlicense = MIT\ndebian = 13\ndebs = rwtest-core\nmain = rwtest-other\n' > $d/PKGINFO; python3 $TOOL build $d $T/x5.rpk --key $T/lib/rpk-signing.key >/dev/null
refused "10. one whose main package is not one it holds is refused" $T/x5.rpk "must be packages it holds"
printf 'name = rwx-deb12\nversion = 1\nkind = debs\ntitle = t\nsummary = t\nlicense = MIT\ndebian = 12\ndebs = rwtest-core\n' > $d/PKGINFO; mkraw $d $T/x6.rpk $T/lib/rpk-signing.key >/dev/null
refused "11. one not built for Debian 13 is refused" $T/x6.rpk "built for Debian 13"
ok "12. nothing refused was stored or mounted" $(yes_if "[ -z \"\$(ls $T/root/store | grep -v rudolf-rwtest)\" ]") "$(ls $T/root/store)"
o=$($T/rpk debs-list); ok "13. debs-list lists the installed one" $(yes_if "[ \"$o\" = 'rudolf-rwtest 1.0' ]") "$o"
mkdir -p $T/ex1; echo x > $T/ex1/old
o=$($T/rpk debs-export rudolf-rwtest $T/ex1 2>&1); ok "14. debs-export refuses a folder that is not empty" $(yes_if "[ $? != 0 ] && [ \"\$(has \"\$o\" 'not empty')\" = 1 ]") "$o"
mkdir -p $T/ex2; o=$($T/rpk debs-export rudolf-rwtest $T/ex2 2>&1); r=$?
ok "15. debs-export copies its .deb files and its lists" $(yes_if "[ $r = 0 ] && [ -f $T/ex2/rwtest-data_1.0-1+rudolf1_all.deb ] && [ \"\$(cat $T/ex2/.debs)\" = 'rwtest-core rwtest-data' ] && [ \"\$(cat $T/ex2/.main)\" = rwtest-core ] && [ \"\$(cat $T/ex2/.version)\" = 1.0 ]") "$r $o $(ls -a $T/ex2)"
cp $T/root/store/rudolf-rwtest.rpk $T/keep.rpk; printf 'X' | dd of=$T/root/store/rudolf-rwtest.rpk bs=1 seek=100 conv=notrunc 2>/dev/null
mkdir -p $T/ex3; o=$($T/rpk debs-export rudolf-rwtest $T/ex3 2>&1); r=$?
ok "16. a stored package changed since its install is refused at the handover (its signature checked again)" $(yes_if "[ $r != 0 ] && [ -z \"\$(ls $T/ex3)\" ] && [ \"\$(has \"\$o\" 'signature')\" = 1 ]") "$r $o"
cp $T/keep.rpk $T/root/store/rudolf-rwtest.rpk
mkdir -p $T/librepo; cp $T/rw.rpk $T/librepo/rudolf-rwtest.rpk; printf 'pkg rudolf-rwtest 1.0\n' > $T/librepo/revoked.txt
python3 $TOOL index $T/librepo --key $T/lib/rpk-signing.key --serial 3 >/dev/null; echo $T/librepo > $T/sources
o=$($T/rpk debs-list); mkdir -p $T/ex4; o2=$($T/rpk debs-export rudolf-rwtest $T/ex4 2>&1)
ok "17. a revoked one is neither listed nor handed over" $(yes_if "[ -z \"$o\" ] && [ -z \"\$(ls $T/ex4)\" ]") "$o / $o2"
rm $T/librepo/revoked.txt; python3 $TOOL index $T/librepo --key $T/lib/rpk-signing.key --serial 4 >/dev/null
: > $T/hook; $T/rpk remove rudolf-rwtest >/dev/null 2>&1
ok "18. removing it runs rudolf-debian debs too" $(yes_if "grep -qx 'hook debs' $T/hook && [ ! -e $T/root/store/rudolf-rwtest.rpk ]") "$(cat $T/hook)"

# ---------------------------------------------------------------- part 2: the handover, with the real apt
cat > $T/h.c <<X
#define RUDOLF_DEBIAN_NO_MAIN
#include "$I/sys/rudolf-debian.c"
/* the script runs here, as this machine's root, in the test's mount namespace (rudolf-debian's own debs_sync otherwise) */
static pid_t host_enter(int root, const char *cwd) { (void)root; (void)cwd; fflush(stdout); return fork(); }
int main(int c, char **v)
{
	debs_enter = host_enter;
	if (c > 1 && !strcmp(v[1], "debs")) return debs_sync(1);     /* as rpk runs it */
	if (c > 1 && !strcmp(v[1], "sync")) return debs_sync(0);     /* as Install Wine and Debian's update do */
	if (c > 1 && !strcmp(v[1], "script")) { char *o = NULL; int r = debs_script(-1, &o, v[2], c > 3 ? v[3] : NULL, NULL); fputs(o ? o : "", stdout); return r; }
	return 2;
}
X
mkdir -p $T/deb/etc $T/out; echo 13 > $T/deb/etc/rudolf-debian; echo 13 > $T/deb/.rudolf-ready
gcc -O1 -w -o $T/h $T/h.c -DROOT="\"$T/deb\"" -DRPK_BIN="\"$T/rpk\"" -DDEBS_OUT="\"$T/out\"" -lcrypto -ldl || { echo "FAIL the harness did not build"; exit 1; }
export RPK_DEBIAN=$T/h
mkdeb rwtest-data 1.0-1 all; mkdeb rwtest-core 1.0-1 amd64 "rwtest-data (= 1.0-1)"
mkdeb rwtest-data 1.0-2 all; mkdeb rwtest-core 1.0-2 amd64 "rwtest-data (= 1.0-2)"
mkmirror rwtest-core_1.0-1_amd64.deb rwtest-data_1.0-1_all.deb
cat > $T/part2.sh <<'EOS'
set -u
for d in /etc/apt/sources.list.d /etc/apt/preferences.d /var/lib/apt/lists /var/cache/apt /var/lib/rudolf-debs; do mkdir -p $d; mount -t tmpfs tmpfs $d || exit 9; done
mkdir -p /var/lib/apt/lists/partial /var/cache/apt/archives/partial
[ -e /etc/apt/sources.list ] && mount --bind /dev/null /etc/apt/sources.list
printf 'Types: deb\nURIs: file:%s/mirror\nSuites: ./\nTrusted: yes\n' "$T" > /etc/apt/sources.list.d/debian.sources
v() { dpkg-query -W -f='${Version}' "$1" 2>/dev/null; }
apt-get update -q >/dev/null 2>&1; apt-get install -y -q rwtest-core >/dev/null 2>&1
ok "20. (Debian's own installed first: rwtest-core $(v rwtest-core))" $(yes_if "[ \"$(v rwtest-core)\" = 1.0-1 ]") "$(v rwtest-core)"
o=$($T/rpk install-file $T/rw.rpk 2>&1); r=$?
ok "21. installing the rpk gives its packages to Debian: the installed ones are now Rudolf OS's" $(yes_if "[ $r = 0 ] && [ \"$(v rwtest-core)\" = 1.0-1+rudolf1 ] && [ \"$(v rwtest-data)\" = 1.0-1+rudolf1 ] && grep -q '+rudolf1' /usr/share/rwtest/rwtest-core.txt") "$r $(v rwtest-core) $o"
ok "22. ...said in the job's log" $(has "$o" "debs in use rudolf-rwtest 1.0: rwtest-core 1.0-1+rudolf1,rwtest-data 1.0-1+rudolf1") "$o"
ok "23. ...as a local source pinned above Debian's for its own packages only" $(yes_if "grep -qx 'Package: rwtest-core rwtest-data' /etc/apt/preferences.d/rudolf-rudolf-rwtest && grep -qx 'Pin: release o=Rudolf OS,l=rudolf-rwtest' /etc/apt/preferences.d/rudolf-rudolf-rwtest && grep -qx 'URIs: file:/var/lib/rudolf-debs/rudolf-rwtest' /etc/apt/sources.list.d/rudolf-rudolf-rwtest.sources") "$(cat /etc/apt/preferences.d/* 2>&1)"
ok "24. ...and the copy handed over is gone from Rudolf OS's side" $(yes_if "[ -z \"$(ls -A $T/out)\" ]") "$(ls -A $T/out)"
mkmirror rwtest-core_1.0-1_amd64.deb rwtest-data_1.0-1_all.deb rwtest-core_1.0-2_amd64.deb rwtest-data_1.0-2_all.deb
apt-get update -q >/dev/null 2>&1; apt-get -y -q upgrade >/dev/null 2>&1
ok "25. Debian's newer version (1.0-2) is not taken over Rudolf OS's (Debian's update)" $(yes_if "[ \"$(v rwtest-core)\" = 1.0-1+rudolf1 ]") "$(v rwtest-core); $(apt-cache policy rwtest-core 2>&1 | head -4)"
o=$($T/h debs 2>&1); ok "26. nothing is done twice (a second handover of the same version runs no apt)" $(yes_if "[ $? = 0 ] && [ \"$(has "$o" step)\" = 0 ]") "$o"
o=$($T/rpk remove rudolf-rwtest 2>&1); r=$?
ok "27. removing the rpk gives Debian its own back (its newest, 1.0-2)" $(yes_if "[ $r = 0 ] && [ \"$(v rwtest-core)\" = 1.0-2 ] && [ \"$(v rwtest-data)\" = 1.0-2 ]") "$r $(v rwtest-core) $o"
ok "28. ...the source, the pin and the packages' copy removed, nothing left to do" $(yes_if "[ ! -e /etc/apt/preferences.d/rudolf-rudolf-rwtest ] && [ ! -e /etc/apt/sources.list.d/rudolf-rudolf-rwtest.sources ] && [ -z \"$(ls -A /var/lib/rudolf-debs)\" ]") "$(ls -A /var/lib/rudolf-debs /etc/apt/preferences.d)"
ok "29. ...said" $(has "$o" "debs returned rudolf-rwtest: Debian's own packages are back") "$o"
o=$($T/rpk install-file $T/rw.rpk 2>&1)
ok "30. installed again over Debian's newer 1.0-2: Rudolf OS's 1.0-1+rudolf1 taken (pinned above it)" $(yes_if "[ \"$(v rwtest-core)\" = 1.0-1+rudolf1 ]") "$(v rwtest-core) $o"
mv $T/mirror $T/mirror.away
o=$($T/rpk remove rudolf-rwtest 2>&1)
ok "31. removed while Debian's own cannot be got (no mirror): Rudolf OS's kept and said, to be given back later" $(yes_if "[ \"$(v rwtest-core)\" = 1.0-1+rudolf1 ] && [ -f /var/lib/rudolf-debs/.return-rudolf-rwtest ] && [ ! -e /etc/apt/preferences.d/rudolf-rudolf-rwtest ] && [ \"$(has "$o" 'debs kept rudolf-rwtest')\" = 1 ]") "$(v rwtest-core) $o"
mv $T/mirror.away $T/mirror
o=$($T/h sync 2>&1)
ok "32. ...and given back at the next sync once it can be (Debian's update, Install Wine)" $(yes_if "[ \"$(v rwtest-core)\" = 1.0-2 ] && [ ! -e /var/lib/rudolf-debs/.return-rudolf-rwtest ]") "$(v rwtest-core) $o"
dpkg -P rwtest-core rwtest-data >/dev/null 2>&1
o=$($T/rpk install-file $T/rw.rpk 2>&1)
ok "33. first given to a Debian without them, from the App Store (rpk): its main package is installed, Rudolf OS's" $(yes_if "[ \"$(v rwtest-core)\" = 1.0-1+rudolf1 ] && [ \"$(v rwtest-data)\" = 1.0-1+rudolf1 ]") "$(v rwtest-core) $o"
$T/rpk remove rudolf-rwtest >/dev/null 2>&1; dpkg -P rwtest-core rwtest-data >/dev/null 2>&1
RPK_DEBIAN="" $T/rpk install-file $T/rw.rpk >/dev/null 2>&1; o=$($T/h sync 2>&1)
ok "34. ...but not by Install Wine's or the update's sync (only made ready: the pin)" $(yes_if "[ -z \"$(v rwtest-core)\" ] && [ -f /etc/apt/preferences.d/rudolf-rudolf-rwtest ] && [ \"$(has "$o" 'debs ready rudolf-rwtest 1.0')\" = 1 ]") "$(v rwtest-core) $o"
apt-get install -y -q rwtest-core >/dev/null 2>&1
ok "35. ...so Wine installed afterwards (apt-get install) is Rudolf OS's" $(yes_if "[ \"$(v rwtest-core)\" = 1.0-1+rudolf1 ]") "$(v rwtest-core)"
mkdeb rwtest-data 1.0-1+rudolf2 all; mkdeb rwtest-core 1.0-1+rudolf2 amd64 "rwtest-data (= 1.0-1+rudolf2)"
mkrpk rudolf-rwtest 1.1 lib $T/rw11.rpk "rwtest-core_1.0-1+rudolf2_amd64.deb rwtest-data_1.0-1+rudolf2_all.deb"
o=$($T/rpk install-file $T/rw11.rpk 2>&1)
ok "36. an update of the rpk (1.1, +rudolf2) is given to Debian and taken" $(yes_if "[ \"$(v rwtest-core)\" = 1.0-1+rudolf2 ] && [ \"$($T/h script state)\" = 'have rudolf-rwtest 1.1' ]") "$(v rwtest-core) $o"
mkdeb rwtest-other 1.0-1+rudolf1 amd64
mkrpk rudolf-rwtest 1.2 lib $T/rw12.rpk "rwtest-core_1.0-1+rudolf2_amd64.deb rwtest-other_1.0-1+rudolf1_amd64.deb"
o=$($T/rpk install-file $T/rw12.rpk 2>&1)
ok "37. a .deb of a package the rpk does not list is refused inside Debian, and 1.1's stay as they were" $(yes_if "[ \"$(has "$o" 'which rudolf-rwtest does not list')\" = 1 ] && [ \"$(v rwtest-core)\" = 1.0-1+rudolf2 ] && [ -z \"$(v rwtest-other)\" ] && [ \"$($T/h script state)\" = 'have rudolf-rwtest 1.1' ] && [ ! -e /var/lib/rudolf-debs/.new-rudolf-rwtest ]") "$(v rwtest-core) $o"
mkrpk rudolf-rwtest 1.3 lib $T/rw13.rpk "rwtest-core_1.0-2_amd64.deb rwtest-data_1.0-2_all.deb"
o=$($T/rpk install-file $T/rw13.rpk 2>&1)
ok "38. a .deb that is not one of Rudolf OS's builds (no +rudolf) is refused inside Debian" $(yes_if "[ \"$(has "$o" "is not one of Rudolf OS's builds")\" = 1 ] && [ \"$(v rwtest-core)\" = 1.0-1+rudolf2 ]") "$o"
o=$(sh $I/sys/rudolf-debs.sh add rudolf-rwtest 3<&- 2>&1)
ok "39. the script takes the packages only from the folder handed to it (fd 3), never from a path" $(has "$o" "refused: nothing was handed over") "$o"
# (1.6.5, the owner's Asus: a first handover cut off left its copy in Rudolf OS's folder, and Debian with one package unpacked and one missing. Rudolf OS's rm is busybox's)
mkdeb rwtest-data 1.0-1+rudolf3 all; mkdeb rwtest-core 1.0-1+rudolf3 amd64 "rwtest-data (= 1.0-1+rudolf3)"; mkrpk rudolf-rwtest 1.4 lib $T/rw14.rpk "rwtest-core_1.0-1+rudolf3_amd64.deb rwtest-data_1.0-1+rudolf3_all.deb"
dpkg -P rwtest-core rwtest-data >/dev/null 2>&1; dpkg --unpack $T/debs/rwtest-core_1.0-1+rudolf2_amd64.deb >/dev/null 2>&1; s0=$(dpkg-query -W -f='${db:Status-Status}' rwtest-core)
mkdir -p $T/out/rudolf-rwtest $T/bb; echo old > $T/out/rudolf-rwtest/old.deb; for b in busybox /usr/bin/busybox; do p=$(command -v $b) && ln -sf $p $T/bb/rm; done
o=$(PATH=$T/bb:$PATH $T/rpk install-file $T/rw14.rpk 2>&1)
ok "39b. a copy left from a handover that was cut off, and Debian's packages half done ($s0): the update is handed over and finishes them" $(yes_if "[ \"$s0\" = unpacked ] && [ \"$(v rwtest-core)\" = 1.0-1+rudolf3 ] && [ \"$(v rwtest-data)\" = 1.0-1+rudolf3 ] && [ -z \"$(dpkg --audit)\" ] && [ -z \"$(ls -A $T/out)\" ]") "$(v rwtest-core) $(v rwtest-data) $o"
$T/rpk remove rudolf-rwtest >/dev/null 2>&1
ok "40. removed: Debian's own back once more" $(yes_if "[ \"$(v rwtest-core)\" = 1.0-2 ]") "$(v rwtest-core)"
EOS
[ -e /var/lib/rudolf-debs ] || RMLIB=1   # (the namespace's mount point, made here: removed after)
unshare -m --propagation private sh -c ". $T/fn.sh; N=0; F=0; . $T/part2.sh; echo \"PART2 \$N \$F\"" > $T/part2.out 2>&1
cat $T/part2.out | grep -v '^PART2'
[ -n "${RMLIB:-}" ] && rmdir /var/lib/rudolf-debs 2>/dev/null
P2=$(grep '^PART2' $T/part2.out); n2=$(echo "$P2" | cut -d' ' -f2); f2=$(echo "$P2" | cut -d' ' -f3)
[ -n "$n2" ] || { echo "FAIL part 2 did not finish"; n2=1; f2=1; }
N=$((N+n2)); F=$((F+f2))
echo "$((N-F))/$N passed"; [ $F = 0 ]
