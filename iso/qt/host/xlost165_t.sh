#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 18, item 7 j): what lost files in a copy or a move, asked of rudolfd itself (compiled from rudolfd.c), as the signed-in
# account's own user, on real file systems: an ext4 stick, FAT and NTFS where this kernel can mount them, and a network share's stand-in (a tmpfs).
#   fs/tree lists what is in every folder (it left out all but 64 of them) and says when there is more than it lists;
#   fs/move and fs/copy never go over a file that another program put there between the look and the rename (fixtures/race_shim.c puts it there).
# Then the page's steps (iso/qt/shell2/xlost165_t.js) with rudolfd's own code answering every fs request (fixtures/fsreal.c).
# Needs root (a private mount namespace, loop devices), node with Playwright; what cannot be mounted is skipped, and said.   sh xlost165_t.sh [CHROME]
# (Everything it makes is on file systems of its own, inside that namespace, and goes with them.)
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$XL_INNER" ] && exec env XL_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/xlost165.XXXXXX) || exit 1; chmod 0711 $T; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $N. $1"; else echo "FAIL $N. $1 - $(echo "$3" | cut -c1-600)"; F=$((F+1)); fi; }
hs() { case "$1" in *"$2"*) return 0;; *) return 1;; esac; }
gcc -O1 -w -o $T/fsreal $HERE/fixtures/fsreal.c -lz 2>$T/cc && gcc -shared -fPIC -w -o $T/race.so $HERE/fixtures/race_shim.c -ldl 2>>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
chmod 755 $T/race.so $T/fsreal; mount --make-rprivate / 2>/dev/null; mount -t tmpfs none /run; mount -t tmpfs none /media
SH=/run/rudolf/shares/1001/0123456789abcdef; mkdir -p $SH; chmod 711 /run/rudolf /run/rudolf/shares; mount -t tmpfs none $SH; chown -R 1001:1001 /run/rudolf/shares/1001
cp /etc/passwd $T/passwd; cp /etc/group $T/group; grep -q '^rudolf:' $T/passwd || echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd
echo 'acct1001:x:1001:1001::/home/acct1001:/bin/sh' >> $T/passwd; echo 'acct1001:x:1001:' >> $T/group; sed -i '/^rudolf:/d' $T/group; echo 'rudolf:x:1000:acct1001' >> $T/group
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
R=$T/accounts; mkdir -p $R/uAdm1; chown 1001:1001 $R/uAdm1; chmod 700 $R/uAdm1; echo 'uAdm1 1001' > $T/map; echo uAdm1 > /run/rudolf/home-session; export FSU_ROOT=$R FSU_MAP=$T/map
q() { $T/fsreal "$@" </dev/null | tr -d '\r'; }
rq() { AT=$1; shift; RACE_AT=$AT LD_PRELOAD=$T/race.so $T/fsreal "$@" </dev/null | tr -d '\r'; }
race() { # TOP NAME
	M=$1; mkdir -p $M/Box $M/Src; echo mine > $M/Src/n.txt; chown -R 1001:1001 $M/Box $M/Src 2>/dev/null
	o=$(rq $M/Box/b.txt POST "fs/move?from=$M/Src/n.txt&to=$M/Box/b.txt"; rq $M/Box/c.txt POST "fs/copy?from=$M/Src/n.txt&to=$M/Box/c.txt")
	ok "$2: a file another program puts there between the look and the rename is not gone over (409), by a move or a copy, and nothing half-made is left" "$([ "$(echo "$o" | grep -c ' 409 ')" = 2 ] && [ "$(cat $M/Box/b.txt)" = "another program's" ] && [ "$(cat $M/Box/c.txt)" = "another program's" ] && [ "$(cat $M/Src/n.txt)" = mine ] && ! ls -a $M/Box | grep -q rudolf-tmp && echo 1)" "$o $(cat $M/Box/b.txt $M/Box/c.txt)"
	echo mine > $M/Src/n.txt; o=$(q POST "fs/copy?from=$M/Src/n.txt&to=$M/Box/d.txt"; q POST "fs/move?from=$M/Box/d.txt&to=$M/Box/e.txt"; q POST "fs/move?from=$M/Src/n.txt&to=$M/Box/e.txt")
	ok "$2: into a free name both go on as before; onto one that is taken, 409" "$([ "$(echo "$o" | grep -c ' 200 ')" = 2 ] && [ "$(echo "$o" | grep -c ' 409 ')" = 1 ] && [ "$(cat $M/Box/e.txt)" = mine ] && [ ! -e $M/Box/d.txt ] && echo 1)" "$o"
}
img() { truncate -s $3 $T/$1.img; mkdir -p /media/$1; $2 $T/$1.img >/dev/null 2>&1; }
S=/media/stick; if img stick "mkfs.ext4 -q -F -N 60000" 160M && mount -o loop $T/stick.img $S 2>/dev/null; then K="ext4"; else K="a plain folder (no loop device here)"; fi; chown 1001:1001 $S; race $S "$K"
if img fat "mkfs.vfat -F 16" 32M && mount -t vfat -o loop,uid=1001,gid=1001,umask=0022 $T/fat.img /media/fat 2>/dev/null; then race /media/fat FAT; umount /media/fat; else echo "SKIP FAT (this kernel has no vfat, or there is no mkfs.vfat)"; fi
if command -v ntfs-3g >/dev/null && img ntfs "mkntfs -F -q" 32M && ntfs-3g -o uid=1001,gid=1001,umask=0077,allow_other $T/ntfs.img /media/ntfs 2>/dev/null; then race /media/ntfs NTFS; umount /media/ntfs; else echo "SKIP NTFS (no ntfs-3g, or no FUSE here)"; fi
race $SH "a network share's folder"
mkdir -p $S/Wide $S/Deep $S/Full; for i in $(seq 1 150); do mkdir $S/Wide/d$i; echo x > $S/Wide/d$i/f; done; for i in $(seq 1 15); do mkdir $S/Deep/$i; (cd $S/Deep/$i && seq 1 1400 | xargs touch); done; (cd $S/Full && seq 1 20000 | xargs touch)
P=$S/Long; for i in 1 2 3 4 5; do P=$P/$(printf 'n%.0s' $(seq 1 230)); done; mkdir -p $P; echo x > $P/f; chown -R 1001:1001 $S/Wide $S/Deep $S/Full $S/Long
q POST "fs/tree?path=$S/Wide" > $T/o; ok "fs/tree of a folder with 150 folders in it: what is in every one of them (64 of them, before)" "$([ "$(grep -o '/f"' $T/o | wc -l)" = 150 ] && grep -q '"more":false}' $T/o && echo 1)" "$(grep -o '/f"' $T/o | wc -l) $(tail -c 80 $T/o)"
q POST "fs/tree?path=$S/Deep" > $T/o; ok "...of one with 21,015 entries: 20,000 and that there is more" "$(grep -q '"more":true}' $T/o && [ "$(grep -o '"p":' $T/o | wc -l)" = 20000 ] && echo 1)" "$(tail -c 80 $T/o)"
q POST "fs/tree?path=$S/Full" > $T/o; ok "...of one with exactly 20,000: all, and nothing more" "$(grep -q '"more":false}' $T/o && [ "$(grep -o '"p":' $T/o | wc -l)" = 20000 ] && echo 1)" "$(tail -c 80 $T/o)"
q POST "fs/tree?path=$S/Long" > $T/o; ok "...of one whose folders are too deep to be looked into: says that there is more" "$(grep -q '"more":true}' $T/o && echo 1)" "$(tail -c 80 $T/o)"
echo "$((N-F))/$N passed (rudolfd's own answers)"
if [ -z "$XL_NOPAGE" ]; then
	for d in two fat; do mkdir -p /media/$d; mount -t tmpfs -o uid=1001,gid=1001,mode=755 none /media/$d; done
	XSAME_REAL=$T/fsreal XLOST_PORT=${XLOST_PORT:-8763} node $HERE/../shell2/xlost165_t.js "$1" || F=$((F+1)); fi
umount /media/two /media/fat $S 2>/dev/null; rm -rf "${T:?}"; [ $F = 0 ]
