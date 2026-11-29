#!/bin/sh
# 1.6.3 (the security review's low item): install/images -- the disc images in Downloads and in the signed-in account's own
# folder, offered by Install from a newer image -- reaches the account's folder with no link on the way and lists no image
# that is itself a link (install.sh reads what it names as root). rudolfd's api() itself (fixtures/apiroute.c) in a private
# mount namespace with a made-up Downloads.   sudo sh images163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root (a private mount namespace)"; exit 0; }
[ -z "$IMG_IN" ] && exec env IMG_IN=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/images163.XXXXXX); trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
gcc -O1 -w -o $T/api $HERE/fixtures/apiroute.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
mount --make-rprivate / 2>/dev/null; mkdir -p $T/home $T/run; mount --bind $T/home /home; mount -t tmpfs none /run; mkdir -p /run/rudolf
D=/home/rudolf/Downloads; A=$D/.accounts/u-ann; X=$T/rootfiles; mkdir -p $A $X; echo root > $X/secret.iso; head -c 4096 /dev/zero > $X/evil.iso
head -c 2048 /dev/zero > $D/shared.iso; head -c 4096 /dev/zero > $A/mine.iso; head -c 1000 /dev/zero > $A/big.iso.part00; head -c 1000 /dev/zero > $A/big.iso.part01
ln -s $X/secret.iso $A/link.iso; ln -s $X/secret.iso $A/linked.iso.part00; chown -R 1000:1000 $D; echo u-ann > /run/rudolf/home-session
o=$($T/api "GET install/images?acct=u-ann")
ok "1. the images in Downloads and in the account's own folder, and one in parts" "$(echo "$o" | grep -q '"name":"shared.iso"' && echo "$o" | grep -q '"name":"mine.iso"' && echo "$o" | grep -q '"name":"big.iso","bytes":2000,"parts":2' && echo 1)" "$o"
ok "2. ...but no image that is a link, whole or in parts (it names a root file)" "$(! echo "$o" | grep -q 'link.iso\|linked.iso\|secret' && echo 1)" "$o"
mv $A $A.real; ln -s $X $A
o=$($T/api "GET install/images?acct=u-ann")
ok "3. the account's folder made a link to root's: nothing of root's listed (Downloads' own still is)" "$(! echo "$o" | grep -q 'evil.iso\|secret' && echo "$o" | grep -q '"name":"shared.iso"' && echo 1)" "$o"
o=$($T/api "GET install/images?acct=u-bob")
ok "4. another account's folder: refused (Part 10, item 1's rule)" "$(echo "$o" | grep -q '^HTTP/1.1 403' && echo 1)" "$o"
echo "$((N-F))/$N passed"; [ $F = 0 ]
