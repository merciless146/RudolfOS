#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 18, item 9): Open in Terminal, from rudolfd's term/open to a real bash. rudolfd's own code (fixtures/termapi.c) with a
# folder as the request's body, rudolf-debian's own terminal in its own sandbox (a stand-in Debian of this computer's programs, as debtermend163_t.sh),
# as the account's Linux user, its home in place of Debian's. Where the shell is, is asked of the kernel (/proc/PID/cwd), byte for byte.
#   1. folders whose names a shell would run, expand or cut: $(...), `...`, ;, |, quotes, *, a leading -, a line break, spaces at both ends, accents,
#      a backslash, terminal escapes, bytes that are not UTF-8, a path of nearly 4,096 bytes: the shell is there, and nothing ran, also at its prompt
#      (Debian's own PS1, which shows the folder and puts it in the window's title)
#   2. the home itself by both its names, a hidden folder, Wine's C: drive; no body: the home, as before
#   3. what Debian does not have is refused by rudolfd: another account's folder, a drive, the disk, "..", ".", an empty name, a name that only
#      begins the same, a zero byte, a path too long; nothing is started
#   4. a folder that is gone, one the account may not open, and a link that leads out of the home: said in the terminal, without the name, in the home
#   5. without a Linux user of its own for the account: only the folders rudolfd binds for Linux apps; each arrives as one argument of rudolf-debian's
# Needs root (a mount namespace of its own: /persist, /home, /media and /run/rudolf are empty folders there), gcc, python3, bash.   sh termat165_t.sh
set -u
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for t in gcc python3 bash; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
W=$(mktemp -d /tmp/termat165.XXXXXX); trap 'rm -rf "$W"' EXIT
gcc -O2 -w -o $W/rudolf-debian $SYS/rudolf-debian.c -lcrypto 2>$W/cc || { cat $W/cc; echo "FAIL build of rudolf-debian"; exit 1; }
gcc -O1 -w -DDEBIAN_BIN='"/run/rudolf/deb-bin"' -o $W/termapi $HERE/fixtures/termapi.c -lz 2>$W/cc || { tail -5 $W/cc; echo "FAIL build of rudolfd's term/open"; exit 1; }
cp $HERE/termat165_t.py $W/t.py
unshare -m --propagation private sh -c '
W=$1; mkdir -p /persist /home /media /run/rudolf 2>/dev/null
for d in /persist /home /media /run/rudolf; do mount -t tmpfs -o mode=755 t $d || { echo "SKIP: cannot make the folders"; exit 0; }; done
mount -t tmpfs t /persist/ 2>/dev/null; chmod 755 /persist
D=/persist/debian; mkdir -p $D/bin $D/usr/bin $D/etc $D/proc $D/sys $D/dev $D/tmp $D/run $D/home/rudolf $D/root
for b in sh bash sleep cat touch env; do p=$(command -v $b); cp -L "$p" $D/bin/$b; for l in $(ldd "$p" 2>/dev/null | grep -o "/[^ ]*"); do mkdir -p $D$(dirname $l); cp -L $l $D$l; done; done
echo "rudolf:x:1000:1000::/home/rudolf:/bin/bash" > $D/etc/passwd; echo test > $D/etc/rudolf-debian; touch $D/.rudolf-ready
chown -R 200000:200000 $D; chmod 1777 $D/tmp
exec python3 -I $W/t.py $W' sh "$W"
