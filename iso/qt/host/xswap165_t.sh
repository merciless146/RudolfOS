#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 18, item 7): a file replaced on a drive, a share and by Upload, the steps of iso/qt/shell2/xswap165_t.js taken by
# the desktop page in Chromium with rudolfd's own code answering every fs request (fixtures/fsreal.c: fs_do and the Trash, compiled from rudolfd.c,
# done as the account's own Linux user) on real file systems: two ext4 sticks, one that sees no difference between A and a (NTFS through
# lowntfs-3g's ignore_case, as Windows and FAT see names; else FAT), and a network share's stand-in (a tmpfs where shares are mounted: no Trash).
# Needs root (a private mount namespace, loop devices), node with Playwright, mkfs.ext4, and ntfs-3g or vfat.   sh xswap165_t.sh [CHROME]
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$XW_INNER" ] && exec env XW_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/xswap165.XXXXXX); chmod 0711 $T
gcc -O1 -w -o $T/fsreal $HERE/fixtures/fsreal.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
mount --make-rprivate / 2>/dev/null
mount -t tmpfs none /run; mkdir -p /run/rudolf/shares/1001/0123456789abcdef; mount -t tmpfs none /media
cp /etc/passwd $T/passwd; cp /etc/group $T/group; echo 'acct1001:x:1001:1001::/home/acct1001:/bin/sh' >> $T/passwd; echo 'acct1001:x:1001:' >> $T/group
grep -q '^rudolf:' $T/passwd || { echo 'rudolf:x:1000:1000::/home/rudolf:/bin/sh' >> $T/passwd; echo 'rudolf:x:1000:acct1001' >> $T/group; }
mount --bind $T/passwd /etc/passwd; mount --bind $T/group /etc/group
R=$T/accounts; mkdir -p $R/uAdm1; chown 1001:1001 $R/uAdm1; chmod 700 $R/uAdm1; echo 'uAdm1 1001' > $T/map; echo uAdm1 > /run/rudolf/home-session
end() { umount /media/stick /media/two /media/fat 2>/dev/null; rm -rf $T; }
for d in stick two; do truncate -s 160M $T/$d.img; mkdir -p /media/$d; mkfs.ext4 -q -F $T/$d.img && mount -o loop $T/$d.img /media/$d || { echo "SKIP: no loop device here"; end; exit 0; }; rmdir /media/$d/lost+found; chown 1001:1001 /media/$d; done
mkdir -p /media/fat; truncate -s 64M $T/fat.img
if mkfs.vfat -F 16 $T/fat.img >/dev/null 2>&1 && mount -t vfat -o loop,uid=1001,gid=1001,umask=0022,utf8 $T/fat.img /media/fat 2>/dev/null; then echo "(/media/fat: FAT)"
elif command -v lowntfs-3g >/dev/null && mkntfs -F -q $T/fat.img >/dev/null 2>&1 && lowntfs-3g -o uid=1001,gid=1001,umask=0022,allow_other,ignore_case $T/fat.img /media/fat 2>/dev/null; then echo "(/media/fat: NTFS, names in any case)"
else echo "SKIP: neither FAT nor NTFS can be mounted here"; end; exit 0; fi
S=/run/rudolf/shares/1001/0123456789abcdef; chmod 711 /run/rudolf /run/rudolf/shares; mount -t tmpfs none $S; chown -R 1001:1001 /run/rudolf/shares/1001
export FSU_ROOT=$R FSU_MAP=$T/map XSAME_REAL=$T/fsreal XSWAP_PORT=${XSWAP_PORT:-8759}
node $HERE/../shell2/xswap165_t.js "$1"; r=$?
end; exit $r
