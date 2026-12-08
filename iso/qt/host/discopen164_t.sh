#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 18, item 1): the one way an account's request reads a disc. The drives helper's disc-open
# (built with -DRR_TEST on a stand-in tree: /sys's drives, and /dev's sr0 a file standing in for the drive) asked as rudolfd
# asks it (fixtures/discopen.c), and rudolfd's discs/toc through it (fixtures/discsapi.c: rudolfd.c itself, run as root, so it
# runs the helper itself as it does without rudolf-rootd):
#   handed over: one descriptor, read-only, over the socket; read through it;
#   refused, each said in the health log: a name that is not a disc drive's (sda, sr0x, ../sr0, sr12345), a drive the kernel
#   says is not a CD/DVD drive (its SCSI type), a device file that is not a drive's (a plain file, unless the test says so;
#   a link: not followed), standard output that is not a socket (a pipe), arguments too many or a checksum;
#   a drive the kernel does not have: no descriptor, not said as an attack;
#   rudolfd: 409 with the helper's reason, 400 for a bad name (the helper never asked), 405 for POST, 404 for another name,
#   no descriptor left open after the requests.
# Needs root (rudolfd runs the helper itself only as root) and gcc.   sh discopen164_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
command -v gcc >/dev/null || { echo "SKIP: gcc is missing"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/do164.XXXXXX); chmod 755 $T
trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
mkdir -p $T/root $T/dev
for d in sr0:5 sr1:0 sr2:5 sr3:5 sda:0; do n=${d%:*}; mkdir -p $T/sys/block/$n/device; echo ${d#*:} > $T/sys/block/$n/device/type; done
printf 'DISCDATA and more of the disc\n' > $T/dev/sr0; printf 'NOTADISC\n' > $T/dev/sr1; ln -s /etc/hostname $T/dev/sr2; printf 'X' > $T/dev/sr3
cat > $T/rr.conf <<EOF
RR_TEST_SYS=$T/sys
RR_TEST_DEV=$T/dev
RR_TEST_HEALTH=$T/health.log
RR_TEST_DIR=$T/root
EOF
CF="-O2 -Wall -Wno-format-truncation -DRR_TEST -DRR_TEST_CONF=\"$T/rr.conf\""
gcc $CF -o $T/root/drives $SYS/rudolf-drives.c || { echo "FAIL build (helper)"; exit 1; }
gcc -O2 -Wall -o $T/discopen $HERE/fixtures/discopen.c || { echo "FAIL build (discopen)"; exit 1; }
gcc -O2 -w -DRD_ROOT_DIR="\"$T/root\"" -o $T/api $HERE/fixtures/discsapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build (rudolfd)"; exit 1; }
chmod 700 $T/root/drives
logged() { grep -c "$1" $T/health.log 2>/dev/null || echo 0; }
dopen() { $T/discopen $T/root/drives "$@" 2>$T/err; }

# 1. handed over (the stand-in drive is a file here: RR_TEST_DISC_FILE)
echo "RR_TEST_DISC_FILE=1" >> $T/rr.conf
o=$(dopen sr0)
ok "1. disc-open sr0: status 0, one descriptor handed over the socket, read-only, the drive's bytes read through it" "$(has "$o" 'status 0')$(has "$o" 'handed reg 30 DISCDATA read-only')" "$o $(cat $T/err)"
ok "1. ...a file is no drive: its table of contents cannot be read, said (no crash)" "$(has "$o" 'toc-why ')" "$o"
o=$(dopen sr0 pipe); h=$(logged 'not a socket')
ok "2. standard output a pipe: refused (2), nothing written to it, said in the health log" "$(has "$o" 'status 2')$(has "$o" 'handed none')$([ "$h" -ge 1 ] && echo 1)$(has "$(cat $T/err)" 'not a socket')" "$o $h"
o=$(dopen sr1)
ok "3. a drive the kernel says is not a CD/DVD drive (SCSI type 0): refused, no descriptor" "$(has "$o" 'status 2')$(has "$o" 'handed none')$(has "$(cat $T/err)" 'not a DVD or CD drive')" "$o $(cat $T/err)"
o=$(dopen sr2)
ok "4. the drive's name a link to another file: not followed (could not be opened), no descriptor" "$(has "$o" 'status 1')$(has "$o" 'handed none')$(has "$(cat $T/err)" 'could not be opened')" "$o $(cat $T/err)"
for n in sda sr0x ../sr0 sr12345 ''; do o=$(dopen "$n"); r="$r$(has "$o" 'status 2')$(has "$o" 'handed none')"; done
ok "5. names that are not a disc drive's (sda, sr0x, ../sr0, sr12345, none): refused, no descriptor" "$r" "$r"
h=$(logged "disc drive's name that is not one")
ok "5. ...each said in the health log (Security)" "$([ "$h" -ge 5 ] && echo 1)" "$h"
o=$(dopen sr7); g=$(logged sr7)
ok "6. a drive the kernel does not have (sr7): no descriptor, not said as an attack" "$(has "$o" 'status 2')$(has "$o" 'handed none')$([ "$g" = 0 ] && echo 1)" "$o $g"
o=$($T/root/drives disc-open sr0 sr1 2>&1; echo "rc=$?"); o2=$($T/root/drives disc-open sr0 --sha=$(printf '%064d' 0) 2>&1; echo "rc=$?")
ok "7. two drives, or a checksum: refused" "$(has "$o" 'rc=2')$(has "$o2" 'rc=2')" "$o $o2"
sed -i '/RR_TEST_DISC_FILE/d' $T/rr.conf
o=$(dopen sr0)
ok "8. without the test's say-so a plain file is no drive's device file (the sr driver's block device only): refused" "$(has "$o" 'status 2')$(has "$o" 'handed none')$(has "$(cat $T/err)" "not a disc drive's")" "$o $(cat $T/err)"

# rudolfd's discs/toc through the helper
echo "RR_TEST_DISC_FILE=1" >> $T/rr.conf
o=$($T/api "GET discs/toc?dev=sr0" "GET discs/toc?dev=sr1" "GET discs/toc?dev=sda" "GET discs/toc?dev=..%2Fsr0" "GET discs/toc" "POST discs/toc?dev=sr0" "GET discs/open?dev=sr0" "GET discs/toc?dev=sr7")
l() { echo "$o" | sed -n "${1}p"; }
ok "9. discs/toc sr0: the drive handed over and read (a file: 409, its table of contents could not be read)" "$(has "$(l 1)" '409')$(has "$(l 1)" 'table of contents')" "$(l 1)"
ok "10. discs/toc sr1 (not a CD/DVD drive): 409 with the helper's reason" "$(has "$(l 2)" '409')$(has "$(l 2)" 'not a DVD or CD drive')" "$(l 2)"
ok "11. a name that is not a disc drive's (sda, ../sr0, none): 400, the helper not asked" "$(has "$(l 3)" '400')$(has "$(l 4)" '400')$(has "$(l 5)" '400')" "$(l 3) $(l 4) $(l 5)"
ok "12. POST: 405; another name under discs/: 404; a drive the kernel does not have: 409" "$(has "$(l 6)" '405')$(has "$(l 7)" '404')$(has "$(l 8)" '409')" "$(l 6) $(l 7) $(l 8)"
f=$(echo "$o" | sed -n 's/^fds //p')
ok "13. no descriptor left open in rudolfd after the requests" "$([ "$f" = 0 ] && echo 1)" "fds $f"
echo "$((N-F))/$N passed"; [ $F = 0 ]
