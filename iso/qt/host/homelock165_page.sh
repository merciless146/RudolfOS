#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 18, item 1 h): the page against rudolfd's own home requests on a real ext4 with the encrypt feature:
# iso/qt/shell2/homelock165_t.js, given the program compiled from rudolfd.c and the drive. Needs root (a loop device); build iso/www first.
#   sh homelock165_page.sh [CHROME]
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$HL_INNER" ] && exec env HL_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/homelockp.XXXXXX); mkdir $T/m $T/b
gcc -O1 -w -o $T/t $HERE/fixtures/homeapi.c -lz 2>$T/cc || { tail -5 $T/cc; echo "FAIL build"; exit 1; }
mount --make-rprivate / 2>/dev/null; mount -t tmpfs none /run; mkdir -p /run/rudolf
truncate -s 300M $T/img; mkfs.ext4 -q -F -O encrypt $T/img; mount -o loop $T/img $T/m || { echo "SKIP: no loop device"; exit 0; }
HL_BIN=$T/t HL_ROOT=$T/m/accounts HL_TMP=$T/b node $HERE/../shell2/homelock165_t.js "$@"; s=$?
umount $T/m; rm -rf $T; exit $s
