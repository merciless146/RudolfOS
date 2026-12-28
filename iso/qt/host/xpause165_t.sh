#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 18, item 8): a long copy paused and gone on with, asked of rudolfd itself (compiled from rudolfd.c, as the signed-in
# account's own user, on an ext4 stick): a file read from where it stopped (fs/read with a Range), a piece written only where the last one ended
# (fs/write part=). Then the page's steps (iso/qt/shell2/xpause165_t.js) with rudolfd's own code answering every fs request (fixtures/fsreal.c).
# Needs root (a private mount namespace, loop devices) and node with Playwright.   sh xpause165_t.sh [CHROME]
# (Everything it makes is on file systems of its own, inside that namespace, and goes with them.)
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$XL_INNER" ] && exec env XL_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/xpause165.XXXXXX) || exit 1; chmod 0711 $T; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $N. $1"; else echo "FAIL $N. $1 - $(echo "$3" | cut -c1-600)"; F=$((F+1)); fi; }
hs() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
gcc -O1 -w -o $T/fsreal $HERE/fixtures/fsreal.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
chmod 755 $T/fsreal; mount --make-rprivate / 2>/dev/null; mount -t tmpfs none /run; mount -t tmpfs none /media
SH=/run/rudolf/shares/1001/0123456789abcdef; mkdir -p $SH; chmod 711 /run/rudolf /run/rudolf/shares; mount -t tmpfs none $SH; chown -R 1001:1001 /run/rudolf/shares/1001
cp /etc/passwd $T/passwd; cp /etc/group $T/group; grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
echo 'acct1001:x:1001:1001::/home/acct1001:/bin/sh' >> $T/passwd; echo 'acct1001:x:1001:' >> $T/group; sed -i '/^rudolf:/d' $T/group; echo 'rudolf:x:1000:acct1001' >> $T/group
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
R=$T/accounts; mkdir -p $R/uAdm1; chown 1001:1001 $R/uAdm1; chmod 700 $R/uAdm1; echo 'uAdm1 1001' > $T/map; echo uAdm1 > /run/rudolf/home-session; export FSU_ROOT=$R FSU_MAP=$T/map
q() { $T/fsreal "$@" </dev/null | tr -d '\r'; }
img() { truncate -s $3 $T/$1.img; mkdir -p /media/$1; $2 $T/$1.img >/dev/null 2>&1; }
S=/media/stick; if img stick "mkfs.ext4 -q -F -N 60000" 300M && mount -o loop $T/stick.img $S 2>/dev/null; then K="ext4"; else K="a plain folder (no loop device here)"; fi; chown 1001:1001 $S
mkdir -p $S/P; seq 1 400000 > $S/P/a; chown -R 1001:1001 $S/P; Z=$(stat -c %s $S/P/a)
body() { tr -d '\000' < $T/o | sed '1,/^\r*$/d'; }
FSREAL_RANGE="bytes=1000000-" $T/fsreal GET "fs/read?path=$S/P/a" </dev/null > $T/o; body > $T/b; tail -c +1000001 $S/P/a > $T/w
ok "fs/read from the middle of a file: 206, the rest of it to the byte, and what the whole has ($K)" "$(head -1 $T/o | grep -q ' 206 ' && grep -qi "content-range: bytes 1000000-$((Z-1))/$Z" $T/o && cmp -s $T/b $T/w && echo 1)" "$(head -c 300 $T/o)"
FSREAL_RANGE="bytes=$((Z+5))-" $T/fsreal GET "fs/read?path=$S/P/a" </dev/null > $T/o; ok "...past its end (the file is shorter now): not 206, so the page knows that it changed" "$(head -1 $T/o | grep -q ' 200 ' && echo 1)" "$(head -c 200 $T/o)"
p() { $T/fsreal POST "$1" | tr -d '\r' | head -1; }
o1=$(printf one | p "fs/write?path=$S/P/n&part=0"); o2=$(printf two | p "fs/write?path=$S/P/n&part=9"); o3=$(printf two | p "fs/write?path=$S/P/n&part=3&final=1")
ok "fs/write: a piece goes only where the last one ended (409 else), and the file is there after the last" "$(hs "$o1" ' 200 ' && hs "$o2" ' 409 ' && hs "$o3" ' 200 ' && [ "$(cat $S/P/n)" = onetwo ] && [ ! -e $S/P/n.rudolf-tmp ] && echo 1)" "$o1 $o2 $o3 $(ls -a $S/P)"
echo "$((N-F))/$N passed (rudolfd's own answers)"
if [ -z "$XL_NOPAGE" ]; then
	for d in two fat; do mkdir -p /media/$d; mount -t tmpfs -o uid=1001,gid=1001,mode=755 none /media/$d; done
	XSAME_REAL=$T/fsreal XPAUSE_PORT=${XPAUSE_PORT:-8783} node $HERE/../shell2/xpause165_t.js "$1" || F=$((F+1)); fi
umount /media/two /media/fat $S 2>/dev/null; rm -rf "${T:?}"; [ $F = 0 ]
