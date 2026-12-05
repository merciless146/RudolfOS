#!/bin/sh
# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 16): Format a USB stick. Run as root by the drives helper (root/drives format,
# rudolf-drives.c), only after its checks (rudolf-fmtcheck.h: a removable whole drive, never the one Rudolf OS runs from, nor
# the one holding this computer's RUDOLFDATA or the EFI system partition it started from, nothing of it in use by the system,
# not in the Guest session). GPL-2.0-or-later.
#
#   format.sh --info /dev/DISK [WHY]     what the drive holds, one line of JSON: its size, model, partition table, partitions
#                                        (size, file system, name), whether it is a Rudolf OS stick or a disc image another
#                                        program wrote, the kinds this Rudolf OS can make and the one suggested; WHY (the
#                                        helper's) is why it may not be formatted ("" when it may)
#   format.sh /dev/DISK fat32|exfat|ntfs|ext4 quick|zero LABEL [rescue]
#                                        the drive erased and made one empty drive: what devplug mounted unmounted (devplug
#                                        release: a file still open refuses it), zeros over every byte first with zero (its
#                                        progress as "PROGRESS DONE TOTAL SECONDS" lines, in bytes), every old signature wiped
#                                        (wipefs), one partition table (MBR for FAT32 and exFAT up to 2 TiB, as Windows does;
#                                        GPT otherwise) with one partition from 1 MiB to the end, the file system made with
#                                        the name, then read back (blkid: its kind and its name) and mounted again (devplug)
#                                        for File Explorer. A Rudolf OS stick (a rescue stick: this computer's way back) only
#                                        with "rescue", which the page sends after its question.
# Exit: 0 made; 2 no such drive or bad arguments; 3 the drive Rudolf OS runs from; 4 in use; 7 a tool missing; 9 a Rudolf
# OS stick without rescue; 10 the partition table; 11 the file system; 12 the read-back differs; 13 the zeros.
# Test hooks: RUDOLF_LIB (devplug), RUDOLF_RUN (busy marks), RUDOLF_ETC (/etc/rudolf), FMT_PATH (stand-ins first in PATH).
export PATH=${FMT_PATH:+$FMT_PATH:}/usr/sbin:/usr/bin:/sbin:/bin
LIB=${RUDOLF_LIB:-/usr/lib/rudolf}; RUN=${RUDOLF_RUN:-/run/rudolf}; ETC=${RUDOLF_ETC:-/etc/rudolf}
clean() { tr -d '"\\\000-\037' | cut -c1-80; }
hb() { awk -v b="$1" 'BEGIN { if (b >= 1e9) printf "%.1f GB", b/1e9; else if (b >= 1e6) printf "%.0f MB", b/1e6; else printf "%.0f KB", b/1e3 }'; }
parts_of() { for _p in /sys/block/$1/$1*; do [ -e "$_p/partition" ] && echo "${_p##*/}"; done; }
# the device file of a kernel name, made from sysfs's numbers when the device manager has not made it (yet)
node() {
	_i=0; while [ ! -b "/dev/$1" ] && [ $_i -lt 20 ]; do
		[ $_i -ge 4 ] && [ -r "/sys/class/block/$1/dev" ] && { _mm=$(cat /sys/class/block/$1/dev); mknod "/dev/$1" b "${_mm%:*}" "${_mm#*:}" 2>/dev/null; }
		_i=$((_i + 1)); sleep 0.5; done
	[ -b "/dev/$1" ]
}
# a device's file system and name, read from the device itself (blkid -p; BusyBox's blkid has no -p: its plain form)
probe() { _b=$(blkid -p "$1" 2>/dev/null) || _b=$(blkid "$1" 2>/dev/null); FS_T=$(echo "$_b" | sed -n 's/.* TYPE="\([^"]*\)".*/\1/p'); FS_L=$(echo "$_b" | sed -n 's/.* LABEL="\([^"]*\)".*/\1/p'); }
# what a partition (or the whole drive, written as an image) is: rudolf (a Rudolf OS stick's part), image (another program's
# disc image), or nothing
kind_of() { probe "$1"
	case "$FS_T:$FS_L" in iso9660:RUDOLF*|*:RUDOLFDATA|*:RUDOLFBOOT|*:RUDOLF\ EFI|*:RUDOLF_BOOT*) echo rudolf;; iso9660:*|udf:*) echo image;; esac; }
table_of() {
	[ "$(dd if="$1" bs=512 skip=1 count=1 2>/dev/null | head -c 8)" = "EFI PART" ] && { echo gpt; return; }
	[ "$(dd if="$1" bs=4096 skip=1 count=1 2>/dev/null | head -c 8)" = "EFI PART" ] && { echo gpt; return; }
	[ "$(dd if="$1" bs=1 skip=510 count=2 2>/dev/null | od -An -tx1 | tr -d ' \n')" = 55aa ] && { echo dos; return; }
	echo none; }
have() { command -v "$1" >/dev/null 2>&1; }
# (1.6.3) the device manager's events for what was just written handled while the drive is still marked busy: udev's "watch"
# sends a change event when sfdisk or mkfs closes what it wrote (for the whole drive, udev has the kernel read its table
# again), and devplug, run for each, mounts nothing while the mark is there. Without this the event for mkfs's close could
# come after the mark was gone and mount the new partition at the same moment as Format's own devplug below (an exFAT stick
# came back read-only, "Can't open blockdev"); devplug also takes one partition at a time now. No udev (mdev): nothing waited.
settle() { have udevadm && [ -e /run/udev/control ] && udevadm settle --timeout=15 >/dev/null 2>&1; return 0; }
mkfat() { if have mkfs.fat; then echo mkfs.fat; elif have mkfs.vfat; then echo mkfs.vfat; fi; }
mkntfs_() { if have mkntfs; then echo mkntfs; elif have mkfs.ntfs; then echo mkfs.ntfs; fi; }
kinds() { _k=""; [ -n "$(mkfat)" ] && _k="$_k,\"fat32\""; have mkfs.exfat && _k="$_k,\"exfat\""; [ -n "$(mkntfs_)" ] && _k="$_k,\"ntfs\""; have mke2fs && _k="$_k,\"ext4\""; echo "[${_k#,}]"; }

if [ "$1" = --info ]; then
	D=$2; N=${D##*/}; WHY=$(printf '%s' "$3" | clean)
	[ -r /sys/block/$N/size ] || [ -r /sys/class/block/$N/size ] || { echo '{"ok":false,"error":"no such drive"}'; exit 2; }
	SZ=$(( $(cat /sys/block/$N/size 2>/dev/null || cat /sys/class/block/$N/size) * 512 ))
	MODEL=$( (cat /sys/block/$N/device/vendor /sys/block/$N/device/model 2>/dev/null; cat /sys/block/$N/device/name 2>/dev/null) | tr '\n' ' ' | tr -s ' ' | sed 's/^ //; s/ $//' | clean)
	CAN=true; [ -n "$WHY" ] && CAN=false
	printf '{"ok":true,"dev":"%s","bytes":%s,"model":"%s","can":%s,"why":"%s"' "$N" "$SZ" "$MODEL" "$CAN" "$WHY"
	if [ -r /sys/block/$N/size ] && [ -b "$D" ]; then
		RU=false; IM=false; PL=""
		k=$(kind_of "$D"); [ "$k" = rudolf ] && RU=true; [ "$k" = image ] && IM=true
		for p in $(parts_of $N); do
			node "$p" || continue
			k=$(kind_of /dev/$p); [ "$k" = rudolf ] && RU=true; [ "$k" = image ] && IM=true
			probe /dev/$p; L=$(printf '%s' "$FS_L" | clean)
			PL="$PL,{\"dev\":\"$p\",\"bytes\":$(( $(cat /sys/block/$N/$p/size) * 512 )),\"fs\":\"$(printf '%s' "$FS_T" | clean)\",\"label\":\"$L\",\"mounted\":$(grep -q "^/dev/$p " /proc/mounts && echo true || echo false)}"
		done
		[ -z "$PL" ] && probe "$D" && [ -n "$FS_T" ] && PL=",{\"dev\":\"$N\",\"bytes\":$SZ,\"fs\":\"$(printf '%s' "$FS_T" | clean)\",\"label\":\"$(printf '%s' "$FS_L" | clean)\",\"mounted\":false}"
		SUG=fat32; [ "$SZ" -gt 34359738368 ] && have mkfs.exfat && SUG=exfat
		printf ',"table":"%s","rudolf":%s,"image":%s,"parts":[%s],"kinds":%s,"suggest":"%s","labelMax":{"fat32":11,"exfat":11,"ntfs":32,"ext4":16}' "$(table_of "$D")" "$RU" "$IM" "${PL#,}" "$(kinds)" "$SUG"
	fi
	echo '}'; exit 0
fi

D=$1; FS=$2; MODE=$3; LABEL=$4; RESCUE=$5
N=${D##*/}
[ -b "$D" ] && [ -r /sys/block/$N/size ] || { echo "No such drive: $D"; exit 2; }
case "$FS" in fat32|exfat|ntfs|ext4) ;; *) echo "Format makes FAT32, exFAT, NTFS or ext4."; exit 2;; esac
case "$MODE" in quick|zero) ;; *) echo "Quick, or erase every byte (zero)."; exit 2;; esac
[ -n "$LABEL" ] || { echo "The drive needs a name."; exit 2; }
MEDIA=$(cat $ETC/media 2>/dev/null)
case "$MEDIA" in "$D"|"$D"[0-9]*|"$D"p[0-9]*) echo "That is the drive Rudolf OS is running from. Nothing was changed."; exit 3;; esac
case $FS in
fat32) MK=$(mkfat); WANT=vfat; KIND=FAT32;;
exfat) have mkfs.exfat && MK=mkfs.exfat; WANT=exfat; KIND=exFAT;;
ntfs) MK=$(mkntfs_); WANT=ntfs; KIND=NTFS;;
ext4) have mke2fs && MK=mke2fs; WANT=ext4; KIND=ext4;;
esac
[ -n "$MK" ] || { echo "This Rudolf OS cannot make $KIND (its tool is missing). Nothing was changed."; exit 7; }
have sfdisk && have wipefs || { echo "This Rudolf OS lacks sfdisk or wipefs. Nothing was changed."; exit 7; }
# a Rudolf OS stick only after the page's question ("This stick can start this computer when its own drive cannot")
RU=0; [ "$(kind_of "$D")" = rudolf ] && RU=1
for p in $(parts_of $N); do node "$p" && [ "$(kind_of /dev/$p)" = rudolf ] && RU=1; done
[ $RU = 1 ] && [ "$RESCUE" != rescue ] && { echo "This stick holds a Rudolf OS: it can start this computer when its own drive cannot (Recovery mode). It is formatted only when that is confirmed. Nothing was changed."; exit 9; }
# nothing on it mounted by itself while it is written (devplug), what devplug mounted unmounted (a file still open refuses)
BUSY=$RUN/busy/$N; mkdir -p $RUN/busy
[ -e $BUSY ] && { echo "$D is being written already. Nothing was changed."; exit 4; }
: > $BUSY; trap 'rm -f $BUSY' EXIT
$LIB/devplug release $N 2>/dev/null || { echo "$D is in use: a file on it is still open. Close the windows and apps using it (a copy onto it must finish first), then try again. Nothing was changed."; exit 4; }
for _m in $(awk -v p="$RUN/stkinfo-$N/" 'index($2,p)==1{print $2}' /proc/mounts | sort -r); do umount "$_m" 2>/dev/null || true; done
grep -qE "^${D}p?[0-9]* " /proc/mounts && { echo "$D is in use (mounted at $(grep -E "^${D}p?[0-9]* " /proc/mounts | awk '{print $2}' | head -1)). Nothing was changed."; exit 4; }
SECT=$(cat /sys/block/$N/size); BYTES=$((SECT * 512))
echo "Formatting $D ($(hb $BYTES)) as $KIND, named \"$LABEL\"$( [ $MODE = zero ] && echo ', every byte erased first')."
fail() { echo "$1 The drive was left without a file system: format it again."; exit $2; }
if [ $MODE = zero ]; then
	# zeros over every byte, 64 MiB at a time, each written through to the drive before the next (its progress honest)
	echo "Erasing every byte ($(hb $BYTES))..."
	MB=$((BYTES / 1048576)); T0=$(date +%s); k=0; LAST=-1
	echo "PROGRESS 0 $BYTES 0"
	while [ $k -lt $MB ]; do
		c=64; [ $((k + c)) -gt $MB ] && c=$((MB - k))
		dd if=/dev/zero of="$D" bs=1048576 seek=$k count=$c conv=notrunc,fsync 2>/dev/null || fail "Zeros could not be written at $(hb $((k * 1048576)))." 13
		k=$((k + c)); done=$((k * 1048576)); echo "PROGRESS $done $BYTES $(( $(date +%s) - T0 ))"
		pc=$((done * 10 / BYTES)); [ $pc != $LAST ] && { LAST=$pc; echo "Erased $((pc * 10)) %"; }
	done
	R=$((SECT - MB * 2048)); [ $R -gt 0 ] && { dd if=/dev/zero of="$D" bs=512 seek=$((MB * 2048)) count=$R conv=notrunc,fsync 2>/dev/null || fail "Zeros could not be written at the end." 13; }
	sync; echo "PROGRESS $BYTES $BYTES $(( $(date +%s) - T0 ))"; echo "Every byte erased."
fi
echo "Step 1/3: the partition table ..."
for p in $(parts_of $N); do node "$p" && wipefs -a -q /dev/$p 2>/dev/null; done
wipefs -a -q "$D" 2>/dev/null
dd if=/dev/zero of="$D" bs=1048576 count=1 conv=notrunc,fsync 2>/dev/null
[ $SECT -gt 4096 ] && dd if=/dev/zero of="$D" bs=512 seek=$((SECT - 2048)) count=2048 conv=notrunc,fsync 2>/dev/null
case "$FS" in
fat32|exfat) if [ $BYTES -le 2199023255552 ]; then TBL=dos; [ $FS = fat32 ] && TY=c || TY=7; else TBL=gpt; TY=EBD0A0A2-B9E5-4433-87C0-68B6B72699C7; fi;;
ntfs) TBL=gpt; TY=EBD0A0A2-B9E5-4433-87C0-68B6B72699C7;;
ext4) TBL=gpt; TY=0FC63DAF-8483-4772-8E79-3D69D8477DE4;;
esac
printf 'label: %s\nstart=2048, type=%s\n' $TBL $TY | sfdisk -q --wipe always --wipe-partitions always "$D" >/dev/null 2>&1 || fail "The partition table could not be written." 10
# (sfdisk has the kernel read the new table; where that is refused or not done, partx tells it the partition: util-linux's, when
#  there, as on the build machine's tests)
sync; blockdev --rereadpt "$D" 2>/dev/null; have partx && { partx -u "$D" 2>/dev/null; partx -a "$D" 2>/dev/null; }
settle
case $N in *[0-9]) P=${N}p1;; *) P=${N}1;; esac
_i=0; while [ ! -e /sys/block/$N/$P ] && [ $_i -lt 20 ]; do sleep 0.5; _i=$((_i + 1)); done
node $P || fail "The new partition ($P) did not appear." 10
wipefs -a -q /dev/$P 2>/dev/null
echo "Step 2/3: the file system ($KIND) ..."
case $FS in
fat32) $MK -F 32 -n "$LABEL" /dev/$P >/dev/null 2>&1;;
exfat) $MK -L "$LABEL" /dev/$P >/dev/null 2>&1;;
ntfs) $MK -Q -q -L "$LABEL" /dev/$P >/dev/null 2>&1;;
ext4) $MK -q -F -t ext4 -m 0 -L "$LABEL" -E root_owner=1000:1000 /dev/$P >/dev/null 2>&1;;
esac || fail "$KIND could not be made on $P." 11
sync; settle
echo "Step 3/3: checking it ..."
probe /dev/$P
[ "$FS_T" = "$WANT" ] || fail "Read back, $P is \"${FS_T:-nothing}\", not $KIND." 12
[ "$FS_L" = "$LABEL" ] || fail "Read back, its name is \"$FS_L\", not \"$LABEL\"." 12
rm -f $BUSY; trap - EXIT
# mounted again as a stick plugged in is (devplug: under /media, File Explorer told)
( MDEV=$P ACTION=add SUBSYSTEM=block $LIB/devplug ) >/dev/null 2>&1
echo "READY $P"
echo "\"$LABEL\" is ready: $KIND, $(hb $(( $(cat /sys/block/$N/$P/size) * 512 )))."
exit 0
