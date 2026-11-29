#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 5, proof 2): oraencpart63_t.js with rudolfd's mount -- a real Chromium writing an account's
# websites while the account's encrypted Oracle folder is mounted over that account's partition's folder, then the sign-out.
# Runs as root in a private mount namespace (the mount must be in Chromium's namespace; nothing of it reaches the machine's), with
# /run/rudolf on a tmpfs of its own and the accounts on an ext4 drive with the encrypt feature (a loop device), as RUDOLFDATA has;
# rudolfd's code is the host test's fixture (iso/qt/host/fixtures/webmount163.c). Needs a display (xvfb-run) and Playwright.
#   sudo -E env "PATH=$PATH" sh iso/qt/native/oraencmount63_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$OEM_INNER" ] && exec env OEM_INNER=1 unshare -m --propagation private sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/oraencmount.XXXXXX)
mkdir -p /run/rudolf && mount -t tmpfs none /run/rudolf || { echo "FAIL: no tmpfs for /run/rudolf"; exit 1; }
echo chromium > /run/rudolf/desktop-engine
gcc -O1 -w -o $T/fix $HERE/../host/fixtures/webmount163.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build the fixture"; exit 1; }
truncate -s 256M $T/img; mkfs.ext4 -q -F -O encrypt $T/img; mkdir $T/m; mount -o loop $T/img $T/m || { echo "SKIP: no loop device"; exit 0; }
head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n' > $T/key
TMPDIR=$T MOUNT_FIX=$T/fix MOUNT_ROOT=$T/m/accounts MOUNT_KEY=$T/key xvfb-run -a node $HERE/oraencpart63_t.js; S=$?
grep -h '"k":"browser"' /run/rudolf/health.log 2>/dev/null | sed 's/^/HEALTH /'
grep -F " $T/" /proc/self/mountinfo | cut -d" " -f5 | sort -r | while read -r M; do umount -l "$(printf "$M")" 2>/dev/null; done
umount -l $T/m 2>/dev/null; rm -rf $T
exit $S
