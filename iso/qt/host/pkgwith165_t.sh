#!/bin/sh
# 1.6.5 Part 20: a package brings add-ons along (Rifthelm and its world maps, the owner 2026-12-28). A package's PKGINFO
# says  with = NAME... , the add-on's own says  for = NAME... ; the Library's list carries  with  in a 12th field. rpk:
# installing the package installs the add-on; an add-on that cannot be had does not stop the package and comes at the
# next update; a package that names one only since its update gets it; one the person removed is not brought again until
# they install it; it goes with the last package it is for; only the Library's own packages and only kind addon, each
# side naming the other; a list without the field is read as before. Throwaway keys; needs root (it mounts packages).
#   sh pkgwith165_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); I=$HERE/../..; TOOL=$I/pkgtools/rpk-tool.py
T=$(mktemp -d); trap 'for m in $(grep " $T/" /proc/mounts | cut -d" " -f2); do umount -d $m 2>/dev/null; done; rm -rf $T' EXIT
gcc -O2 -o $T/rpk $I/sys/rpk.c -lcrypto || exit 1
for k in sys lib dev; do python3 $TOOL keygen $T/$k >/dev/null; done
export RPK_ROOT=$T/root RPK_MNT=$T/mnt RPK_DISC=$T/nodisc RPK_KEYS=$T/sys/rpk-signing.pub RPK_LIBRARY_KEYS=$T/lib/rpk-signing.pub RPK_SOURCES=$T/sources
export RPK_HEALTH=$T/health; printf '#!/bin/sh\necho "$2 $3" >> %s/hlog\n' $T > $T/health; chmod +x $T/health; : > $T/hlog
DEV=$(cut -d' ' -f1 $T/dev/rpk-signing.pub)
pk() {   # NAME VERSION KIND [EXTRA PKGINFO LINES]
	d=$T/p/$1-$2; rm -rf $d; mkdir -p $d/www; printf 'name = %s\nversion = %s\nkind = %s\ntitle = %s\nsummary = test\nlicense = MIT\n%s' $1 $2 $3 $1 "$4" > $d/PKGINFO; echo "$1 $2" > $d/www/hello.txt; echo $d; }
bld() { python3 $TOOL build $1 $2 --key ${3:-$T/lib/rpk-signing.key} $4 $5 >/dev/null; }
idx() { python3 $TOOL index $1 --key ${3:-$T/lib/rpk-signing.key} --serial $2 >/dev/null; }
use() { printf '%s\n' "$@" > $T/sources; $T/rpk refresh >/dev/null 2>&1; }
inst() { [ -e $T/root/db/$1.info ] && echo 1 || echo 0; }
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
both() { [ "$1" = 1 ] && [ "$2" = 1 ] && echo 1 || echo 0; }
L=$T/lib1; mkdir -p $L $T/lib0 $T/lib2 $T/lib3 $T/sysrepo
# the list
bld "$(pk rudolf-game 1.0 webapp "with = rudolf-game-maps
")" $L/rudolf-game.rpk
bld "$(pk rudolf-game-maps 1.0 addon "for = rudolf-game
")" $L/rudolf-game-maps.rpk
bld "$(pk rudolf-plain 1.0 webapp)" $L/rudolf-plain.rpk
idx $L 1
ok "1. the list carries what a package brings in a 12th field, after an empty 11th; a package with neither has ten fields as before" $(grep -q "^P	rudolf-game	1.0	.*	MIT		rudolf-game-maps$" $L/index.txt && [ "$(grep "^P	rudolf-plain	" $L/index.txt | awk -F'\t' '{print NF}')" = 11 ] && echo 1 || echo 0) "$(cat $L/index.txt)"
use $L; s=$($T/rpk status)
ok "2. status says what comes along, before anything is installed" $(has "$s" '"with":"rudolf-game-maps"') "$s"
o=$($T/rpk install rudolf-game 2>&1); r=$?
ok "3. installing the package installs its add-on, and says so" $([ $r = 0 ] && [ "$(inst rudolf-game)$(inst rudolf-game-maps)" = 11 ] && grep -q "rudolf-game-maps 1.0" $T/mnt/rudolf-game-maps/www/hello.txt && [ "$(has "$o" "rudolf-game brings rudolf-game-maps along")" = 1 ] && echo 1 || echo 0) "$r $o"
ok "4. the add-on was checked as any package is (the Library's signature, in the health log)" $(grep -qx "signed = library" $T/root/db/rudolf-game-maps.info && grep -q "library installed rudolf-game-maps 1.0" $T/hlog && echo 1 || echo 0) "$(cat $T/hlog)"
o=$($T/rpk install rudolf-game 2>&1)
ok "5. installing it again changes nothing" $([ "$(has "$o" "already installed")" = 1 ] && [ "$(has "$o" "brings")" = 0 ] && echo 1 || echo 0) "$o"
# removing the add-on by hand: not brought again, until installed by hand
$T/rpk remove rudolf-game-maps >/dev/null 2>&1; o=$($T/rpk update 2>&1; $T/rpk install rudolf-game 2>&1)
ok "6. an add-on the person removed is not brought again by an update or by Get" $([ "$(inst rudolf-game)$(inst rudolf-game-maps)" = 10 ] && echo 1 || echo 0) "$o"
$T/rpk install rudolf-game-maps >/dev/null 2>&1; $T/rpk remove rudolf-game-maps >/dev/null 2>&1; $T/rpk install rudolf-game-maps >/dev/null 2>&1
ok "7. installing it by hand brings it back" $(inst rudolf-game-maps) ""
# removing the package takes what it brought
o=$($T/rpk remove rudolf-game 2>&1)
ok "8. removing the package removes the add-on that came with it" $([ "$(inst rudolf-game)$(inst rudolf-game-maps)" = 00 ] && [ ! -e $T/root/store/rudolf-game-maps.rpk ] && echo 1 || echo 0) "$o"
# an add-on that cannot be had: the package is installed all the same, and the add-on comes at the next update
bld "$(pk rudolf-game 1.0 webapp "with = rudolf-game-maps
")" $T/lib0/rudolf-game.rpk; idx $T/lib0 1
use $T/lib0; o=$($T/rpk install rudolf-game 2>&1); r=$?
ok "9. an add-on the list does not have does not stop the package" $([ $r = 0 ] && [ "$(inst rudolf-game)$(inst rudolf-game-maps)" = 10 ] && echo 1 || echo 0) "$r $o"
use $L; o=$($T/rpk update 2>&1); r=$?
ok "10. ...and comes at the next update, the package's version unchanged" $([ $r = 0 ] && [ "$(inst rudolf-game-maps)" = 1 ] && [ "$(has "$o" "Updated 1 package")" = 1 ] && echo 1 || echo 0) "$r $o"
$T/rpk remove rudolf-game >/dev/null 2>&1
# a package that names its add-on only since a newer version
bld "$(pk rudolf-late 1.0 webapp)" $T/lib2/rudolf-late.rpk; idx $T/lib2 1; use $T/lib2; $T/rpk install rudolf-late >/dev/null 2>&1
bld "$(pk rudolf-late 2.0 webapp "with = rudolf-late-data
")" $T/lib2/rudolf-late.rpk
bld "$(pk rudolf-late-data 1.0 addon "for = rudolf-late rudolf-other
")" $T/lib2/rudolf-late-data.rpk
bld "$(pk rudolf-other 1.0 webapp "with = rudolf-late-data
")" $T/lib2/rudolf-other.rpk; idx $T/lib2 2
o=$($T/rpk update 2>&1)
ok "11. a package's update that names an add-on brings it" $(grep -q "rudolf-late 2.0" $T/mnt/rudolf-late/www/hello.txt && [ "$(inst rudolf-late-data)" = 1 ] && echo 1 || echo 0) "$o"
$T/rpk install rudolf-other >/dev/null 2>&1; $T/rpk remove rudolf-late >/dev/null 2>&1
ok "12. an add-on two packages bring stays while one of them is installed" $([ "$(inst rudolf-late)$(inst rudolf-other)$(inst rudolf-late-data)" = 011 ] && echo 1 || echo 0) ""
$T/rpk remove rudolf-other >/dev/null 2>&1
ok "13. ...and goes with the last" $([ "$(inst rudolf-other)$(inst rudolf-late-data)" = 00 ] && echo 1 || echo 0) ""
# what may not be brought
bld "$(pk rudolf-grab 1.0 webapp "with = rudolf-plain rudolf-notmine rudolf-app
")" $T/lib3/rudolf-grab.rpk
bld "$(pk rudolf-plain 1.0 webapp)" $T/lib3/rudolf-plain.rpk
bld "$(pk rudolf-notmine 1.0 addon "for = rudolf-someone
")" $T/lib3/rudolf-notmine.rpk
idx $T/lib3 1; use $T/lib3; o=$($T/rpk install rudolf-grab 2>&1); r=$?
ok "14. a web app is never brought along: add-ons only" $([ $r = 0 ] && [ "$(inst rudolf-grab)$(inst rudolf-plain)" = 10 ] && echo 1 || echo 0) "$o"
ok "15. an add-on that does not say it is for the package is taken away again" $([ "$(inst rudolf-notmine)" = 0 ] && [ "$(has "$o" "not the Library's own add-on for rudolf-grab")" = 1 ] && echo 1 || echo 0) "$o"
$T/rpk remove rudolf-grab >/dev/null 2>&1
# an outside developer's package: it brings nothing, and is brought by nothing
python3 $TOOL cert $T/good.cert --key $T/lib/rpk-signing.key --name "Alex Doe" --github alexdoe --pubkey $DEV --prefix alex- --days 365 >/dev/null
rm -f $T/lib3/*.rpk
bld "$(pk alex-game 1.0 webapp "with = rudolf-libdata
")" $T/lib3/alex-game.rpk $T/dev/rpk-signing.key --cert $T/good.cert
bld "$(pk rudolf-libdata 1.0 addon "for = alex-game rudolf-host
")" $T/lib3/rudolf-libdata.rpk
bld "$(pk rudolf-host 1.0 webapp "with = alex-extra
")" $T/lib3/rudolf-host.rpk
bld "$(pk alex-extra 1.0 addon "for = rudolf-host
")" $T/lib3/alex-extra.rpk $T/dev/rpk-signing.key --cert $T/good.cert
idx $T/lib3 2; use $T/lib3
o=$($T/rpk install alex-game 2>&1)
ok "16. an outside developer's package brings nothing along" $([ "$(inst alex-game)$(inst rudolf-libdata)" = 10 ] && echo 1 || echo 0) "$o"
o=$($T/rpk install rudolf-host 2>&1)
ok "17. ...and an outside developer's add-on is not brought by the Library's package (taken away again)" $([ "$(inst rudolf-host)$(inst alex-extra)" = 10 ] && echo 1 || echo 0) "$o"
$T/rpk remove alex-game rudolf-host >/dev/null 2>&1
# a system package's add-on is the system's business: the Library's package cannot bring it, nor a system package the Library's
bld "$(pk sysdata 1.0 addon "for = rudolf-wantsys
")" $T/sysrepo/sysdata.rpk $T/sys/rpk-signing.key; idx $T/sysrepo 1 $T/sys/rpk-signing.key
rm -f $T/lib3/*.rpk; bld "$(pk rudolf-wantsys 1.0 webapp "with = sysdata
")" $T/lib3/rudolf-wantsys.rpk; idx $T/lib3 3; use $T/sysrepo $T/lib3
o=$($T/rpk install rudolf-wantsys 2>&1)
ok "18. a Library package does not bring a package from a system source" $([ "$(inst rudolf-wantsys)$(inst sysdata)" = 10 ] && echo 1 || echo 0) "$o"
# the tool refuses what makes no sense
e1=$(python3 $TOOL build "$(pk rudolf-bad 1.0 webapp "for = rudolf-game
")" $T/bad.rpk --key $T/lib/rpk-signing.key 2>&1); e2=$(python3 $TOOL build "$(pk rudolf-bad 1.0 webapp "with = a b c d e
")" $T/bad.rpk --key $T/lib/rpk-signing.key 2>&1); e3=$(python3 $TOOL build "$(pk rudolf-bad 1.0 webapp "with = rudolf-bad
")" $T/bad.rpk --key $T/lib/rpk-signing.key 2>&1)
ok "19. the tool: only an add-on is for another package; at most four names; never itself" $([ ! -e $T/bad.rpk ] && [ "$(has "$e1" "only an add-on")" = 1 ] && [ "$(has "$e2" "at most four")" = 1 ] && [ "$(has "$e3" "bad name")" = 1 ] && echo 1 || echo 0) "$e1|$e2|$e3"
echo "$((N-F))/$N passed"; [ $F = 0 ]
