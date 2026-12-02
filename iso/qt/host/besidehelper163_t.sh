#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 12, item 3): the drives helper's beside-plan, beside-install and beside-remove (rudolf-drives.c),
# built with -DRR_TEST on a stand-in tree: what reaches install.sh beside (a stand-in that says how it was called and as whom),
# and what is refused (a partition, a name that is not one, a disk the kernel does not have, a size that is not a whole number
# of GB, a size with a removal).   Needs root and gcc.   sh besidehelper163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/bs163.XXXXXX); chmod 755 $T; trap 'rm -rf $T' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
mkdir -p $T/sys/block/nvme0n1 $T/sys/class/block/nvme0n1p3 $T/lib $T/run $T/root $T/media $T/accounts
printf '#!/bin/sh\necho "inst $*|uid=$(id -u)|leak=$LEAKME" >> %s/calls\necho "said $1"\n' $T > $T/lib/install.sh; chmod 755 $T/lib/install.sh
cat > $T/rr.conf <<EOF
RR_TEST_SYS=$T/sys
RR_TEST_LIB=$T/lib
RR_TEST_MEDIA=$T/media
RR_TEST_RUN=$T/run
RR_TEST_HEALTH=$T/health.log
RR_TEST_DIR=$T/root
RR_TEST_HOMEROOT=$T/accounts
EOF
gcc -O2 -Wall -Wno-format-truncation -DRR_TEST -DRR_TEST_CONF="\"$T/rr.conf\"" -o $T/drives $SYS/rudolf-drives.c || { echo "FAIL build"; exit 1; }
DR() { : > $T/calls; chmod 666 $T/calls; env LEAKME=x $T/drives "$@" > $T/out 2>&1; echo $?; }
r=$(DR beside-plan nvme0n1); c1=$(cat $T/calls); r2=$(DR beside-plan nvme0n1 40); c2=$(cat $T/calls)
ok "1. beside-plan: install.sh beside --dry-run /dev/DISK [--size GB], as root, nothing of the caller's environment" "$([ $r = 0 ] && [ $r2 = 0 ] && [ "$c1" = "inst beside --dry-run /dev/nvme0n1|uid=0|leak=" ] && [ "$c2" = "inst beside --dry-run /dev/nvme0n1 --size 40|uid=0|leak=" ] && echo 1)" "$r $r2 $c1 / $c2"
r=$(DR beside-install nvme0n1 40); c1=$(cat $T/calls); r2=$(DR beside-install nvme0n1); c2=$(cat $T/calls)
ok "2. beside-install: install.sh beside /dev/DISK [--size GB], said in the health log" "$([ $r = 0 ] && [ "$c1" = "inst beside /dev/nvme0n1 --size 40|uid=0|leak=" ] && [ "$c2" = "inst beside /dev/nvme0n1|uid=0|leak=" ] && grep -q 'Install beside: /dev/nvme0n1 is being written beside its other systems' $T/health.log && echo 1)" "$r $c1 / $c2"
r=$(DR beside-remove nvme0n1); c1=$(cat $T/calls)
ok "3. beside-remove: install.sh beside --remove /dev/DISK --yes, said in the health log" "$([ $r = 0 ] && [ "$c1" = "inst beside --remove /dev/nvme0n1 --yes|uid=0|leak=" ] && grep -q "Remove Rudolf OS: its partitions on /dev/nvme0n1 are being taken out" $T/health.log && echo 1)" "$r $c1"
o=; for a in "beside-plan nvme0n1p3" "beside-install sd;a" "beside-install sdz" "beside-plan nvme0n1 4x" "beside-install nvme0n1 0" "beside-install nvme0n1 040" "beside-install nvme0n1 123456" "beside-remove nvme0n1 40" "beside-install nvme0n1 40 extra"; do r=$(DR $a); o="$o $r$( [ -s $T/calls ] && echo C)"; done
ok "4. refused, install.sh never run: a partition, a name that is not one, a disk the kernel does not have, a size that is not a whole number of GB (4x, 0, 040, six digits), a size with a removal, an argument too many" "$([ "$(echo $o)" = "2 2 2 2 2 2 2 2 2" ] && echo 1)" "$o"
echo "$((N-F))/$N passed"; [ $F = 0 ]
