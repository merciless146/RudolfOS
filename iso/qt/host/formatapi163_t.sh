#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 16, Format a USB stick): rudolfd's drives/format and drives/format-info (rudolfd-format.inc,
# compiled from rudolfd.c: fixtures/formatapi.c), through the real drives helper (built with -DRR_TEST on a stand-in tree, as
# formathelper163_t.sh) and the real format.sh, on a loop device standing in for a stick. Who may format (the owner,
# 2026-12-02): an account signed in, a standard one included, with no administrator's password; never the Guest session
# (the page's GUEST_SESSION, or Native's session as guest). And rudolfd's own refusals, each leaving the stick as it was:
# an internal drive, the drive Rudolf OS runs from, the EFI system partition this computer started from (the helper's answer
# followed), a job running (which, said), a GET, bad arguments, a Rudolf OS stick without confirm=rescue.
# Needs root (a private mount namespace for /run and /persist), gcc, losetup with partitions, sfdisk, wipefs, mkfs.fat,
# mkfs.exfat, mkntfs, mke2fs, blkid and python3.   sh formatapi163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for x in losetup sfdisk wipefs mkfs.fat mkfs.exfat mkntfs mke2fs blkid gcc python3; do command -v $x >/dev/null || { echo "SKIP: $x is missing (apt-get install fdisk dosfstools exfatprogs ntfs-3g)"; exit 0; }; done
[ -z "$FA163_INNER" ] && exec env FA163_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/fa163.XXXXXX); chmod 755 $T
mount -t tmpfs none /run; mkdir -p /run/rudolf /persist; mount -t tmpfs none /persist; touch /run/rudolf/persistent
LOOPS=""; MADE=""
cleanup() { for l in $LOOPS; do losetup -d $l 2>/dev/null; done; for n in $MADE; do rm -f "$n"; done; umount /persist 2>/dev/null; rm -rf $T; }
trap cleanup EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
has() { case "$1" in *"$2"*) echo 1;; *) echo 0;; esac; }
mkdir -p $T/sys/block $T/etc $T/lib $T/efivars $T/root
cp $SYS/root/usr/lib/rudolf/format.sh $T/lib/format.sh; chmod 755 $T/lib/format.sh
printf '#!/bin/sh\necho "devplug $*${MDEV:+ MDEV=$MDEV}" >> %s/devplug.log\nexit 0\n' $T > $T/lib/devplug; chmod 755 $T/lib/devplug
: > $T/mounts; : > $T/swaps
cat > $T/rr.conf <<EOF
RR_TEST_SYS=$T/sys
RR_TEST_LIB=$T/lib
RR_TEST_RUN=/run/rudolf
RR_TEST_ETC=$T/etc
RR_TEST_MOUNTS=$T/mounts
RR_TEST_SWAPS=$T/swaps
RR_TEST_EFIVARS=$T/efivars
RR_TEST_HEALTH=$T/helper-health.log
RR_TEST_DIR=$T/root
EOF
gcc -O2 -Wall -Wno-format-truncation -DRR_TEST -DRR_TEST_CONF="\"$T/rr.conf\"" -o $T/root/drives $SYS/rudolf-drives.c || { echo "FAIL build (helper)"; exit 1; }
gcc -O2 -w -DRD_ROOT_DIR="\"$T/root\"" -DFMT_SYS="\"$T/sys\"" -DFMT_ETC="\"$T/etc\"" -DFMT_MOUNTS="\"$T/mounts\"" -DFMT_SWAPS="\"$T/swaps\"" -o $T/t $HERE/fixtures/formatapi.c -lz 2>$T/cc || { cat $T/cc; echo "FAIL build (rudolfd)"; exit 1; }
truncate -s 80M $T/a.img; L=$(losetup -f --show -P $T/a.img) || { echo "SKIP: no loop device"; exit 0; }; LOOPS=$L; A=${L#/dev/}; P=${A}p1
standin() {   # standin REMOVABLE
	rm -rf $T/sys/block/$A; mkdir -p $T/sys/block/$A/holders $T/sys/block/$A/queue; echo $1 > $T/sys/block/$A/removable; echo 512 > $T/sys/block/$A/queue/logical_block_size
	for p in /sys/block/$A/$A*; do [ -e $p/partition ] || continue; q=${p##*/}; mkdir -p $T/sys/block/$A/$q/holders; cat $p/start > $T/sys/block/$A/$q/start; cat $p/size > $T/sys/block/$A/$q/size; done
}
mknodes() { for p in /sys/block/$A/$A*; do [ -e $p/partition ] || continue; q=${p##*/}; [ -b /dev/$q ] && continue; mm=$(cat $p/dev); mknod /dev/$q b ${mm%:*} ${mm#*:} && MADE="$MADE /dev/$q"; done; }
sum() { sha256sum $L | cut -c1-64; }
probe() { blkid -p -o value -s $2 /dev/$1 2>/dev/null; }
t() { $T/t "$@"; }
H=/persist/var/log/health.log
jobwait() { timeout 120 sh -c 'until [ -e /run/rudolf/job.status ]; do sleep 0.2; done'; cat /run/rudolf/job.status 2>/dev/null; }
standin 1
# signed in: Bob, a standard account (rudolfd's record of the session: home-session); no body, no password
echo bob > /run/rudolf/home-session
o=$(t "GET drives/format-info?dev=$A")
ok "1. format-info: 200, may be formatted, not Guest, no job; the helper's description of the stick under stick" "$(has "$o" '200')$(has "$o" '"can":true')$(has "$o" '"guest":false')$(has "$o" '"busy":""')$(has "$o" "\"stick\":{\"ok\":true,\"dev\":\"$A\"")$(has "$o" '"kinds":["fat32","exfat","ntfs","ext4"]')" "$o"
echo "$o" | cut -d'|' -f2- | python3 -c 'import json,sys; json.load(sys.stdin)' 2>/dev/null; ok "...its body parses as JSON" "$([ $? = 0 ] && echo 1)" "$o"
o=$(t "POST drives/format?dev=$A&fs=fat32&label=Bob%27s%20stick"); s=$(jobwait); j=$(t "GET job"); mknodes
ok "2. a standard account, no administrator's password: formatted as a job (format), FAT32 read back named BOB'S STICK; said in the health log with who asked" "$(has "$o" '200')$([ "$s" = 0 ] && echo 1)$(has "$j" '"name":"format"')$(has "$j" "READY $P")$([ "$(probe $P TYPE)" = vfat ] && [ "$(probe $P LABEL)" = "BOB'S STICK" ] && echo 1)$(grep -q 'Format of '$A' (fat32, quick, named .*BOB.S STICK.*) asked by bob' $H && echo 1)" "$o $s $j $(cat $H)"
o=$(t "GET drives/format?dev=$A&fs=fat32&label=X"); ok "3. drives/format asked with GET: refused (405)" "$(has "$o" '405')" "$o"
S=$(sum)
# the Guest session: the page's marker (no account's session), and Native's session as guest
rm /run/rudolf/home-session; echo guest > /run/rudolf/guest-session
o=$(t "POST drives/format?dev=$A&fs=exfat&label=G"); i=$(t "GET drives/format-info?dev=$A"); rm /run/rudolf/guest-session
printf 'guest\nGuest\nguest\n\n\n' > /run/rudolf/native-session; o2=$(t "POST drives/format?dev=$A&fs=exfat&label=G"); rm /run/rudolf/native-session
ok "4. the Guest session (the page's, Native's): refused (403) by rudolfd, nothing asked of the helper, unchanged; format-info says can false, guest true" "$(has "$o" '403')$(has "$o" 'Guest')$(has "$o2" '403')$(has "$i" '"can":false')$(has "$i" '"guest":true')$([ "$(sum)" = "$S" ] && echo 1)$(! grep -q 'exfat' $T/helper-health.log 2>/dev/null && echo 1)" "$o / $o2 / $i"
# Native's session of an account: allowed
printf 'ann\nAnn\nadmin\n\n\n' > /run/rudolf/native-session; i=$(t "GET drives/format-info?dev=$A"); rm /run/rudolf/native-session
ok "5. Native's session of an account (an administrator here): may format" "$(has "$i" '"can":true')" "$i"
echo bob > /run/rudolf/home-session
# a job running: which one is said
rm -f /run/rudolf/job.status; echo drive-copy > /run/rudolf/job.name; o=$(t "POST drives/format?dev=$A&fs=fat32&label=X"); i=$(t "GET drives/format-info?dev=$A")
echo 0 > /run/rudolf/job.status
ok "6. while another job runs (a copy onto a drive): refused (409) saying which, unchanged; format-info says it under busy" "$(has "$o" '409')$(has "$o" 'copying files onto a drive')$(has "$i" '"busy":"copying files onto a drive"')$([ "$(sum)" = "$S" ] && echo 1)" "$o / $i"
standin 0; o=$(t "POST drives/format?dev=$A&fs=fat32&label=X"); i=$(t "GET drives/format-info?dev=$A"); standin 1
ok "7. an internal drive: refused (403) by rudolfd, unchanged; format-info says why" "$(has "$o" '403')$(has "$o" 'internal drive')$(has "$i" '"can":false')$([ "$(sum)" = "$S" ] && echo 1)" "$o / $i"
echo /dev/${P} > $T/etc/media; o=$(t "POST drives/format?dev=$A&fs=fat32&label=X"); rm $T/etc/media
echo /dev/${P} > $T/etc/persist; o2=$(t "POST drives/format?dev=$A&fs=fat32&label=X"); rm $T/etc/persist
ok "8. the drive Rudolf OS runs from, the one holding RUDOLFDATA: refused (403), unchanged" "$(has "$o" '403')$(has "$o" 'running from')$(has "$o2" '403')$(has "$o2" 'RUDOLFDATA')$([ "$(sum)" = "$S" ] && echo 1)" "$o / $o2"
o=$(t "POST drives/format?dev=../x&fs=fat32" "POST drives/format?dev=$A&fs=vfat" "POST drives/format?dev=$A&fs=fat32&mode=slow" "POST drives/format?dev=$A&fs=fat32&label=TWELVECHARSX" "POST drives/format?dev=$A&fs=fat32&label=a*b" "POST drives/format?dev=$A&fs=ext4&label=%20x" "POST drives/format?dev=$A&fs=fat32&label=X&confirm=yes" "POST drives/format?fs=fat32")
ok "9. a name that is not a drive's, a kind, a way, a name too long for FAT32, a character FAT32 does not allow, a leading space, a confirmation that is not rescue, no drive: each refused (400), unchanged" "$([ "$(echo "$o" | grep -c '^HTTP/1.1 400')" = 8 ] && [ "$(sum)" = "$S" ] && echo 1)" "$o"
o=$(t "POST drives/format?dev=${P}&fs=fat32&label=X"); ok "10. a partition: refused (403), unchanged" "$(has "$o" '403')$(has "$o" 'not a drive')$([ "$(sum)" = "$S" ] && echo 1)" "$o"
# the EFI system partition this computer started from: the helper's answer followed
printf 'label: gpt\nstart=2048\n' | sfdisk -q $L >/dev/null 2>&1; partx -u $L 2>/dev/null; partx -a $L 2>/dev/null; standin 1; GUID=$(sfdisk --part-uuid $L 1); S=$(sum)
python3 - "$GUID" "$(cat /sys/block/$A/$P/start)" "$(cat /sys/block/$A/$P/size)" > $T/boot.bin <<'EOF'
import sys, struct, uuid
g, st, sz = uuid.UUID(sys.argv[1]).bytes_le, int(sys.argv[2]), int(sys.argv[3])
fp = struct.pack('<BBH', 4, 1, 42) + struct.pack('<IQQ', 1, st, sz) + g + bytes([2, 2]) + bytes([0x7f, 0xff, 4, 0])
sys.stdout.buffer.write(struct.pack('<IH', 1, len(fp)) + 'Rudolf OS'.encode('utf-16-le') + b'\0\0' + fp)
EOF
V=8be4df61-93ca-11d0-aa0d-00e098032b8c; { printf '\007\000\000\000'; cat $T/boot.bin; } > $T/efivars/Boot0001-$V; printf '\007\000\000\000\001\000' > $T/efivars/BootCurrent-$V
o=$(t "POST drives/format?dev=$A&fs=fat32&label=X"); i=$(t "GET drives/format-info?dev=$A"); rm -f $T/efivars/*
ok "11. the EFI system partition this computer started from (only the helper can tell): rudolfd follows its answer, refused (403), unchanged" "$(has "$o" '403')$(has "$o" 'EFI system partition')$(has "$i" '"can":false')$([ "$(sum)" = "$S" ] && echo 1)" "$o / $i"
# a Rudolf OS stick: the page's question first (409, need rescue), then confirm=rescue
mknodes; mke2fs -q -F -t ext4 -L RUDOLFDATA /dev/$P >/dev/null 2>&1; S=$(sum)
o=$(t "POST drives/format?dev=$A&fs=exfat&label=Rescued")
ok "12. a Rudolf OS stick without confirm=rescue: 409 with need rescue and the question, unchanged" "$(has "$o" '409')$(has "$o" '"need":"rescue"')$(has "$o" 'Recovery mode')$([ "$(sum)" = "$S" ] && echo 1)" "$o"
o=$(t "POST drives/format?dev=$A&fs=exfat&label=Rescued&confirm=rescue"); s=$(jobwait); mknodes
ok "13. ...with confirm=rescue: formatted (exFAT named Rescued), said as a Rudolf OS stick in the health log" "$(has "$o" '200')$([ "$s" = 0 ] && echo 1)$([ "$(probe $P TYPE)" = exfat ] && [ "$(probe $P LABEL)" = Rescued ] && echo 1)$(grep -q 'a Rudolf OS stick, asked by bob' $H && echo 1)" "$o $s $(cat /run/rudolf/job.log)"
o=$(t "POST drives/format?dev=$A&fs=ntfs&label=Wipe%20me&mode=zero"); s=$(jobwait); j=$(t "GET job"); mknodes
ok "14. mode=zero: the job's log has its PROGRESS lines to the whole size, then NTFS named Wipe me" "$(has "$o" '200')$([ "$s" = 0 ] && echo 1)$(has "$j" "PROGRESS $((80 * 1048576)) $((80 * 1048576))")$([ "$(probe $P TYPE)" = ntfs ] && [ "$(probe $P LABEL)" = 'Wipe me' ] && echo 1)" "$o $s $j"
# nobody recorded as signed in (a stick before its setup, an older account): not refused
rm /run/rudolf/home-session; o=$(t "POST drives/format?dev=$A&fs=ext4&label=nobody"); s=$(jobwait); mknodes
ok "15. no account recorded as signed in and not Guest: allowed, said as such in the health log" "$(has "$o" '200')$([ "$s" = 0 ] && echo 1)$([ "$(probe $P TYPE)" = ext4 ] && echo 1)$(grep -q 'asked by (no account recorded as signed in)' $H && echo 1)" "$o $s"
echo "$((N-F))/$N passed"; [ $F = 0 ]
