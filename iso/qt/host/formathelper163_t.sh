#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 16, Format a USB stick): the drives helper's format and format-info (rudolf-drives.c, with
# rudolf-fmtcheck.h) and format.sh, on loop devices standing in for sticks. The helper is built with -DRR_TEST on a stand-in
# tree (its /sys with a stand-in removable flag, /etc/rudolf, the mounts, the EFI variables, devplug), format.sh is the real one
# and writes the real loop devices: each kind made and read back (blkid: its kind and its name), the table (MBR or GPT), the
# zeros; and every refusal, each leaving the drive as it was (its SHA-256 before and after): an internal drive, the drive
# Rudolf OS runs from, the one holding RUDOLFDATA, the EFI system partition this computer started from, a partition, a name
# that is not one, a bad name for the file system, the Guest session, a drive being written (a job), a drive mounted by the
# system or held (an opened encrypted partition), a file still open, a Rudolf OS stick without rescue.
# Needs root, gcc, losetup with partitions, sfdisk, wipefs, mkfs.fat, mkfs.exfat, mkntfs, mke2fs and blkid.
#   sh formathelper163_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
for x in losetup sfdisk wipefs mkfs.fat mkfs.exfat mkntfs mke2fs blkid gcc; do command -v $x >/dev/null || { echo "SKIP: $x is missing (apt-get install fdisk dosfstools exfatprogs ntfs-3g)"; exit 0; }; done
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/fmt163.XXXXXX); chmod 755 $T
LOOPS=""; MADE=""
cleanup() { for l in $LOOPS; do losetup -d $l 2>/dev/null; done; for n in $MADE; do rm -f "$n"; done; rm -rf $T; }
trap cleanup EXIT
N=0; F=0; ok() { N=$((N+1)); case "$2" in *[!1]*|'') r=0;; *) r=1;; esac; if [ $r = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
mkdir -p $T/sys/block $T/sys/class/block $T/etc $T/run $T/lib $T/efivars $T/root
cp $SYS/root/usr/lib/rudolf/format.sh $T/lib/format.sh; chmod 755 $T/lib/format.sh
# devplug: records what it was asked (release DISK; the add of the new partition), and refuses release when told to
printf '#!/bin/sh\n[ "$1" = release ] && [ -e %s/open ] && { echo "a file on the drive is still open" >&2; exit 1; }\necho "devplug $*${MDEV:+ MDEV=$MDEV ACTION=$ACTION}" >> %s/devplug.log\nexit 0\n' $T $T > $T/lib/devplug; chmod 755 $T/lib/devplug
: > $T/mounts; : > $T/swaps
cat > $T/rr.conf <<EOF
RR_TEST_SYS=$T/sys
RR_TEST_LIB=$T/lib
RR_TEST_RUN=$T/run
RR_TEST_ETC=$T/etc
RR_TEST_MOUNTS=$T/mounts
RR_TEST_SWAPS=$T/swaps
RR_TEST_EFIVARS=$T/efivars
RR_TEST_HEALTH=$T/health.log
RR_TEST_DIR=$T/root
EOF
gcc -O2 -Wall -Wno-format-truncation -DRR_TEST -DRR_TEST_CONF="\"$T/rr.conf\"" -o $T/drives $SYS/rudolf-drives.c || { echo "FAIL build"; exit 1; }
# a loop device of SIZE MiB: its stand-in in the tree (removable REM), and its partitions' stand-ins as the kernel has them
newloop() { truncate -s ${1}M $T/img$N.$1; l=$(losetup -f --show -P $T/img$N.$1) || { echo "SKIP: no loop device"; exit 0; }; LOOPS="$LOOPS $l"; echo ${l#/dev/}; }
standin() {   # standin NAME REMOVABLE
	rm -rf $T/sys/block/$1 $T/sys/class/block/$1*; mkdir -p $T/sys/block/$1/holders $T/sys/block/$1/queue $T/sys/class/block/$1
	echo $2 > $T/sys/block/$1/removable; cat /sys/block/$1/size > $T/sys/block/$1/size; echo 512 > $T/sys/block/$1/queue/logical_block_size
	for p in /sys/block/$1/$1*; do [ -e $p/partition ] || continue; q=${p##*/}; mkdir -p $T/sys/block/$1/$q/holders $T/sys/class/block/$q; cat $p/start > $T/sys/block/$1/$q/start; cat $p/size > $T/sys/block/$1/$q/size; done
}
mknodes() { for p in /sys/block/$1/$1*; do [ -e $p/partition ] || continue; q=${p##*/}; [ -b /dev/$q ] && continue; mm=$(cat $p/dev); mknod /dev/$q b ${mm%:*} ${mm#*:} && MADE="$MADE /dev/$q"; done; }
sum() { sha256sum /dev/$1 | cut -c1-64; }
DR() { : > $T/devplug.log; $T/drives "$@" > $T/out 2>&1; echo $?; }
probe() { blkid -p -o value -s $2 /dev/$1 2>/dev/null; }
pt() { blkid -p -o value -s PTTYPE /dev/$1 2>/dev/null; }

A=$(newloop 96); standin $A 1
r=$(DR format-info $A); o=$(cat $T/out)
ok "1. format-info of a removable stick: one line of JSON, may be formatted, its size, the kinds this system makes, FAT32 suggested" "$([ $r = 0 ] && echo "$o" | grep -q '"can":true' && echo "$o" | grep -q "\"bytes\":$((96 * 1048576))" && echo "$o" | grep -q '"kinds":\["fat32","exfat","ntfs","ext4"\]' && echo "$o" | grep -q '"suggest":"fat32"' && echo 1)" "$r $o"
node -e "JSON.parse(process.argv[1])" "$o" 2>/dev/null; ok "...it parses as JSON" "$([ $? = 0 ] && echo 1)" "$o"
r=$(DR format $A fat32 quick "usb stick"); mknodes $A; P=${A}p1
ok "2. format fat32 quick: done (READY), one MBR partition, FAT32 read back named USB STICK (in capitals, as Windows writes it)" "$([ $r = 0 ] && grep -q "^READY $P" $T/out && [ "$(pt $A)" = dos ] && [ "$(probe $P TYPE)" = vfat ] && [ "$(probe $P LABEL)" = 'USB STICK' ] && [ "$(blkid -p -o value -s VERSION /dev/$P)" = FAT32 ] && echo 1)" "$r $(cat $T/out)"
ok "...devplug: what it mounted let go first, the new partition mounted again after (File Explorer told); said in the health log" "$(grep -qx "devplug release $A" $T/devplug.log && grep -qx "devplug  MDEV=$P ACTION=add" $T/devplug.log && grep -qF 'Format: /dev/'$A' is being erased (fat32, quick, named \"USB STICK\")' $T/health.log && [ ! -e $T/run/busy/$A ] && echo 1)" "$(cat $T/devplug.log)"
ok "...MBR partition type 0c (FAT32, LBA), from 1 MiB" "$(sfdisk -d /dev/$A 2>/dev/null | grep -q 'start=        2048,.*type=c' && echo 1)" "$(sfdisk -d /dev/$A)"
r=$(DR format $A exfat quick "Photos 2026"); mknodes $A
ok "3. exfat: MBR (type 07), exFAT read back, the name as given" "$([ $r = 0 ] && [ "$(pt $A)" = dos ] && sfdisk -d /dev/$A | grep -q 'type=7' && [ "$(probe $P TYPE)" = exfat ] && [ "$(probe $P LABEL)" = 'Photos 2026' ] && echo 1)" "$r $(cat $T/out)"
r=$(DR format $A ntfs quick "Windows backup.1"); mknodes $A
ok "4. ntfs: GPT (Microsoft basic data), NTFS read back with its name" "$([ $r = 0 ] && [ "$(pt $A)" = gpt ] && sfdisk -d /dev/$A | grep -q 'EBD0A0A2-B9E5-4433-87C0-68B6B72699C7' && [ "$(probe $P TYPE)" = ntfs ] && [ "$(probe $P LABEL)" = 'Windows backup.1' ] && echo 1)" "$r $(cat $T/out)"
r=$(DR format $A ext4 quick "linux-files"); mknodes $A
mkdir -p $T/m; mount -o ro /dev/$P $T/m 2>/dev/null && own=$(stat -c %u:%g $T/m) && umount $T/m
ok "5. ext4: GPT (Linux file system), ext4 read back with its name, its top folder the desktop user's (1000) so the stick can be written" "$([ $r = 0 ] && [ "$(pt $A)" = gpt ] && sfdisk -d /dev/$A | grep -q '0FC63DAF-8483-4772-8E79-3D69D8477DE4' && [ "$(probe $P TYPE)" = ext4 ] && [ "$(probe $P LABEL)" = linux-files ] && { [ -z "$own" ] || [ "$own" = 1000:1000 ]; } && echo 1)" "$r $own $(cat $T/out)"
# mode=zero: the whole drive first filled with a pattern; after zero the end of the drive (outside the file system's own
# areas) is zeros, after quick it is not
B=$(newloop 72); standin $B 1
fill() { tr '\000' '\252' < /dev/zero | dd of=/dev/$1 bs=1M count=72 iflag=fullblock conv=notrunc 2>/dev/null; sync; }
tail16() { dd if=/dev/$1 bs=1M skip=40 count=16 2>/dev/null | tr -d '\000' | wc -c; }
fill $B; r=$(DR format $B fat32 quick DATA); q=$(tail16 $B)
fill $B; r2=$(DR format $B fat32 zero DATA); z=$(tail16 $B); o=$(cat $T/out)
ok "6. mode=zero: every byte zeroed first (a pattern left by quick is gone), progress as PROGRESS lines ending at the whole size, then FAT32 as before" "$([ $r = 0 ] && [ $r2 = 0 ] && [ "$q" -gt 0 ] && [ "$z" = 0 ] && echo "$o" | grep -q "^PROGRESS 0 $((72 * 1048576)) " && echo "$o" | grep -q "^PROGRESS $((72 * 1048576)) $((72 * 1048576)) " && echo "$o" | grep -q 'Every byte erased' && grep -q 'every byte' $T/health.log && echo 1)" "$r $r2 q=$q z=$z $o"
mknodes $B; ok "...read back as FAT32 named DATA" "$([ "$(probe ${B}p1 TYPE)" = vfat ] && [ "$(probe ${B}p1 LABEL)" = DATA ] && echo 1)"

# --- the refusals: each leaves the drive as it was
S=$(sum $A)
same() { [ "$(sum $A)" = "$S" ] && [ ! -s $T/devplug.log ] && echo 1; }
standin $A 0; r=$(DR format $A fat32 quick X); o=$(cat $T/out); r2=$(DR format-info $A)
ok "7. an internal drive (not removable): refused, unchanged; format-info says why" "$([ $r = 2 ] && [ "$(same)" = 1 ] && echo "$o" | grep -q 'an internal drive' && grep -q '"can":false' $T/out && grep -q 'internal drive' $T/out && grep -q 'the drives helper refused a drive that may not be formatted' $T/health.log && echo 1)" "$r $r2 $o $(cat $T/out)"
standin $A 1
echo /dev/${A}p1 > $T/etc/media; r=$(DR format $A fat32 quick X); o=$(cat $T/out); rm $T/etc/media
ok "8. the drive Rudolf OS runs from: refused, unchanged" "$([ $r = 2 ] && [ "$(same)" = 1 ] && echo "$o" | grep -q 'running from' && echo 1)" "$r $o"
echo /dev/${A}p1 > $T/etc/persist; r=$(DR format $A fat32 quick X); o=$(cat $T/out); rm $T/etc/persist
ok "9. the drive holding this computer's RUDOLFDATA: refused, unchanged" "$([ $r = 2 ] && [ "$(same)" = 1 ] && echo "$o" | grep -q 'RUDOLFDATA' && echo 1)" "$r $o"
echo /dev/mapper/rudolfdata > $T/etc/persist; echo /dev/${A}p1 > $T/etc/persist-raw; r=$(DR format $A fat32 quick X); o=$(cat $T/out); rm $T/etc/persist $T/etc/persist-raw
ok "9b. (1.6.4 Part 4) the drive holding this computer's encrypted RUDOLFDATA (persist-raw; persist is then its mapping): refused, unchanged" "$([ $r = 2 ] && [ "$(same)" = 1 ] && echo "$o" | grep -q 'RUDOLFDATA' && echo 1)" "$r $o"
r=$(DR format ${A}p1 fat32 quick X); o=$(cat $T/out); r2=$(DR format 'sd;a' fat32 quick X); r3=$(DR format sdz fat32 quick X); r4=$(DR format ../x fat32 quick X); r5=$(DR format LOOP0 fat32 quick X)
ok "10. a partition, names that are not one, a disk the kernel does not have: refused, unchanged" "$([ $r = 2 ] && [ $r2 = 2 ] && [ $r3 = 2 ] && [ $r4 = 2 ] && [ $r5 = 2 ] && [ "$(same)" = 1 ] && echo "$o" | grep -q 'a partition' && echo 1)" "$r $r2 $r3 $r4 $r5 $o"
o=""; for a in "fat32 quick TWELVECHARSX" "fat32 quick a*b" "fat32 quick a.b" "exfat quick TwelveChars1" "ext4 quick seventeen-chars-xx" "ntfs quick thirty-three-characters-long-name-x" "fat32 quick  lead" "fat32 quick trail " "fat32 quick -opt" "exfat quick caf$(printf '\303\251')" "ext4 quick a/b" "fat32 quick ''"; do
	set -- $a; l=$(echo "$a" | cut -d' ' -f3-); [ "$l" = "''" ] && l=""; r=$($T/drives format $A $1 $2 "$l" >/dev/null 2>&1; echo $?); o="$o $r"; done
ok "11. names a file system does not allow: too long (FAT32 and exFAT 11, ext4 16, NTFS 32), * . / (FAT), a space at either end, a leading -, a letter outside A-Z, empty: each refused, unchanged" "$([ "$(echo $o)" = "2 2 2 2 2 2 2 2 2 2 2 2" ] && [ "$(same)" = 1 ] && echo 1)" "$o"
o=""; for a in "vfat quick X" "fat32 slow X" "fat32 quick X yes" "fat32 quick X rescue extra"; do r=$(DR format $A $a); o="$o $r"; done; r=$(DR format $A fat32 quick X --sha=$(printf '%064d' 0)); o="$o $r"
ok "12. a kind Format does not make, a way that is not quick or zero, a confirmation that is not rescue, an argument too many, a checksum: refused, unchanged" "$([ "$(echo $o)" = "2 2 2 2 2" ] && [ "$(same)" = 1 ] && echo 1)" "$o"
echo guest > $T/run/guest-session; r=$(DR format $A fat32 quick X); o=$(cat $T/out); r2=$(DR format-info $A); o2=$(cat $T/out)
echo ann > $T/run/home-session; r3=$(DR format-info $A); o3=$(cat $T/out); rm -f $T/run/guest-session $T/run/home-session
ok "13. the Guest session: refused by the helper too, unchanged; an account's session is not" "$([ $r = 2 ] && [ "$(same)" = 1 ] && echo "$o" | grep -q 'Guest' && echo "$o2" | grep -q '"can":false' && echo "$o3" | grep -q '"can":true' && echo 1)" "$r $o / $o2 / $o3"
mkdir -p $T/run/busy; : > $T/run/busy/$A; r=$(DR format $A fat32 quick X); o=$(cat $T/out); rm $T/run/busy/$A
ok "14. a drive being written already (a stick being made, an install, another format): refused, unchanged" "$([ $r = 2 ] && [ "$(same)" = 1 ] && echo "$o" | grep -q 'being written' && echo 1)" "$r $o"
echo "/dev/${A}p1 /mnt/backup ext4 rw 0 0" > $T/mounts; r=$(DR format $A fat32 quick X); o=$(cat $T/out)
echo "/dev/${A}p1 /media/${A}p1 vfat rw 0 0" > $T/mounts; r2=$(DR format-info $A); o2=$(cat $T/out); : > $T/mounts
echo "/dev/${A}p1 partition 1000 0 -2" > $T/swaps; r3=$(DR format $A fat32 quick X); : > $T/swaps
: > $T/sys/block/$A/${A}p1/holders/dm-0; r4=$(DR format $A fat32 quick X); o4=$(cat $T/out); rm $T/sys/block/$A/${A}p1/holders/dm-0
ok "15. a partition mounted by the system (not under /media), used as swap, held (an opened encrypted partition): refused, unchanged; mounted under /media by devplug is not a refusal" "$([ $r = 2 ] && [ $r3 = 2 ] && [ $r4 = 2 ] && [ "$(same)" = 1 ] && echo "$o" | grep -q 'in use by the system' && echo "$o2" | grep -q '"can":true' && echo "$o4" | grep -q 'encrypted' && echo 1)" "$r $r3 $r4 $o / $o2 / $o4"
: > $T/open; r=$(DR format $A fat32 quick X); o=$(cat $T/out); rm $T/open
ok "16. a file still open on it (devplug release refuses): refused by format.sh, unchanged (release only asked), the busy mark gone" "$([ $r = 4 ] && [ "$(sum $A)" = "$S" ] && echo "$o" | grep -q 'still open' && [ ! -e $T/run/busy/$A ] && echo 1)" "$r $o"
# the EFI system partition this computer started from: BootCurrent 0001 -> an HD node with the partition's start, size and GUID
GUID=$(sfdisk --part-uuid /dev/$A 1); ST=$(cat /sys/block/$A/${A}p1/start); SZ=$(cat /sys/block/$A/${A}p1/size)
efivar() { printf '\007\000\000\000' > $T/efivars/$1-8be4df61-93ca-11d0-aa0d-00e098032b8c; cat >> $T/efivars/$1-8be4df61-93ca-11d0-aa0d-00e098032b8c; }
mkboot() {   # mkboot GUID: Boot0001 with one HD node (GPT) and the end node
	python3 - "$1" "$ST" "$SZ" > $T/boot.bin <<'EOF'
import sys, struct, uuid
g, st, sz = uuid.UUID(sys.argv[1]).bytes_le, int(sys.argv[2]), int(sys.argv[3])
hd = struct.pack('<BBH', 4, 1, 42) + struct.pack('<IQQ', 1, st, sz) + g + bytes([2, 2])
fp = hd + bytes([0x7f, 0xff, 4, 0])
desc = 'Rudolf OS'.encode('utf-16-le') + b'\0\0'
sys.stdout.buffer.write(struct.pack('<IH', 1, len(fp)) + desc + fp)
EOF
	efivar Boot0001 < $T/boot.bin; printf '\001\000' | efivar BootCurrent; }
mkboot "$GUID"; r=$(DR format $A fat32 quick X); o=$(cat $T/out); r2=$(DR format-info $A); o2=$(cat $T/out)
mkboot "11111111-2222-3333-4444-555555555555"; r3=$(DR format-info $A); o3=$(cat $T/out); rm -f $T/efivars/*
ok "17. the EFI system partition this computer started from (BootCurrent's entry: its start, size and GUID): refused, unchanged; the same place with another GUID (another stick made alike) is not" "$([ $r = 2 ] && [ "$(same)" = 1 ] && echo "$o" | grep -q 'EFI system partition' && echo "$o2" | grep -q '"can":false' && echo "$o3" | grep -q '"can":true' && echo 1)" "$r $o / $o2 / $o3"
# a Rudolf OS stick (its RUDOLFDATA): only with rescue
mke2fs -q -F -t ext4 -L RUDOLFDATA /dev/${A}p1 >/dev/null 2>&1; S=$(sum $A)
r=$(DR format-info $A); o=$(cat $T/out); r2=$(DR format $A fat32 quick X); o2=$(cat $T/out)
ok "18. a Rudolf OS stick: format-info says so (rudolf true, its RUDOLFDATA listed); format without rescue refused (9), unchanged" "$(echo "$o" | grep -q '"rudolf":true' && echo "$o" | grep -q '"label":"RUDOLFDATA"' && [ $r2 = 9 ] && [ "$(sum $A)" = "$S" ] && echo "$o2" | grep -q 'holds a Rudolf OS' && echo 1)" "$o / $r2 $o2"
r=$(DR format $A fat32 quick X rescue); mknodes $A
ok "19. ...with rescue: formatted (FAT32 named X), said in the health log as a Rudolf OS stick" "$([ $r = 0 ] && [ "$(probe $P TYPE)" = vfat ] && [ "$(probe $P LABEL)" = X ] && grep -q 'a Rudolf OS stick' $T/health.log && echo 1)" "$r $(cat $T/out)"
r=$(DR format-info $A); ok "20. format-info after: no longer a Rudolf OS stick, one partition, an MBR table" "$(grep -q '"rudolf":false' $T/out && grep -q '"table":"dos"' $T/out && grep -q "\"parts\":\[{\"dev\":\"${A}p1\"" $T/out && echo 1)" "$(cat $T/out)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
