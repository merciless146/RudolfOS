# Rudolf OS 1.4.1: the partition table of a drive holding a Rudolf OS image (sourced by install.sh and bootfiles.sh;
# the start-up's "new boot files" writer does the same in initramfs/init). GPL-2.0-or-later.
#
# The disc image's own table is a hybrid one: partition 1 (the ISO 9660 file system) starts at sector 0 and holds
# partition 2 (the EFI system partition). Firmware starts a USB stick as a CD (El Torito) and never reads that table,
# but an internal drive is started from its partitions, and UEFI firmware takes overlapping partitions for an invalid
# table: the ASUS Vivobook Go did not start from its drive at all. So:
#   - an internal drive gets the installed layout: partition 1 cleared (the start-up reads the image from the whole
#     drive), partition 2 and RUDOLFDATA (partition 3) kept, and a disk signature of its own (the image's is the same
#     on every drive made from it, so a boot entry naming the drive could match a stick);
#   - a USB stick or memory card keeps (or gets back) the image's partition 1.
# rudolfd adds the drive's boot entry at the next start.

# the drive is on USB (a stick, a USB disk) or a memory card
layout_removable() { case "$(readlink -f /sys/block/${1##*/} 2>/dev/null)" in */usb*|*/mmc*) return 0;; esac; [ "$(cat /sys/block/${1##*/}/removable 2>/dev/null)" = 1 ]; }

layout_installed() {
	dd if=/dev/zero of="$1" bs=1 seek=446 count=16 conv=notrunc,fsync 2>/dev/null
	_sg=00000000
	while [ "$_sg" = 00000000 ]; do _sg=$(dd if=/dev/urandom bs=4 count=1 2>/dev/null | od -An -tx1 | tr -d ' \n'); done
	for _h in $(echo "$_sg" | sed 's/../& /g'); do printf "\\$(printf %03o 0x$_h)"; done | dd of="$1" bs=1 seek=440 conv=notrunc,fsync 2>/dev/null
	sync
}

# BLOCKS: the image's size in 2048-byte blocks. Only when partition 1 is empty (an image copied from an installed drive)
layout_stick() {
	[ "$(dd if="$1" bs=1 skip=446 count=16 2>/dev/null | od -An -tx1 | tr -d ' \n')" = 00000000000000000000000000000000 ] || return 0
	_n=$(($2 * 4))
	{ printf '\200\376\377\377\027\376\377\377\000\000\000\000'; printf "\\$(printf %03o $((_n & 255)))\\$(printf %03o $(((_n >> 8) & 255)))\\$(printf %03o $(((_n >> 16) & 255)))\\$(printf %03o $(((_n >> 24) & 255)))"; } | dd of="$1" bs=1 seek=446 conv=notrunc,fsync 2>/dev/null
	sync
}

# the right table for the drive
layout_apply() { if layout_removable "$1"; then layout_stick "$1" "$2"; else layout_installed "$1"; fi; }

# ---- 1.6.3 (docs/plan-1.6.3.md Part 13, item 6: the Dell's first Install here left its drive without RUDOLFDATA). Before,
# install.sh wrote the new table, ran "blockdev --rereadpt DISK || true" and checked only that a node named DISK3 existed.
# While any old partition of DISK is open (a mount the scripts do not see, a BitLocker mapping, a program, swap), the kernel
# refuses to re-read the table (EBUSY) and keeps the OLD partitions: an old partition 3 -- Windows' C: on a drive Windows
# laid out -- then passed the check, and mke2fs, the system's copy and its checks all went into it, wherever it was, and
# Install here said "installed". At the next start the kernel read the new table: partition 3, right after the image, had
# no RUDOLFDATA. (iso/qt/host/rudolfdata163_t.sh reproduces it on a loop drive.) Now the kernel's view is checked before
# anything is erased, after the table is written, and the result on the drive itself before "installed" is said.
LAYOUT_SYS=${RUDOLF_SYS:-/sys}
layout_part3() { case "$1" in *[0-9]) echo "${1}p3";; *) echo "${1}3";; esac; }
# layout_free DISK: 0 when the kernel can take a new partition table of DISK into use; else 1, LAYOUT_WHY says why. Nothing
# is written (the table it re-reads is the one on the drive now).
layout_free() {
	_n=${1##*/}; LAYOUT_WHY=
	for _h in "$LAYOUT_SYS/block/$_n/holders"/* "$LAYOUT_SYS/block/$_n/$_n"*/holders/*; do
		[ -e "$_h" ] || continue; _q=${_h%/holders/*}; LAYOUT_WHY="${_q##*/} is in use by ${_h##*/} (an encrypted or joined volume opened on it)"; return 1; done
	grep -qE "^/dev/${_n}p?[0-9]+[[:space:]]" /proc/swaps 2>/dev/null && { LAYOUT_WHY="a partition on it is used as swap"; return 1; }
	_has=; for _s in "$LAYOUT_SYS/block/$_n/$_n"*; do [ -e "$_s/partition" ] && _has=1; done
	[ -n "$_has" ] || return 0
	# (a partition opened for a moment by something looking at the drive is not "held": three tries, a second apart)
	for _t in 1 2 3; do
		_e=$(blockdev --rereadpt "$1" 2>&1) && return 0
		case "$_e" in *[Bb]usy*) ;; *) return 0;; esac   # (a drive whose table the kernel cannot re-read at all is found out by layout_reread, after the write)
		[ $_t = 3 ] || sleep 1
	done
	LAYOUT_WHY="a partition on it is still open (a program or a mount holds it), so its new partition table could not be taken into use"; return 1
}
# layout_reread DISK START SIZE: the kernel takes the table just written into use, and its partition 3 is the one the table
# names (START, SIZE in 512-byte sectors), a device node for it there; tried for a few seconds (the kernel and mdev take a
# moment). LAYOUT_P: the partition; LAYOUT_WHY: why not.
layout_reread() {
	_n=${1##*/}; LAYOUT_P=$(layout_part3 "$1"); _q=${LAYOUT_P##*/}; LAYOUT_WHY=
	for _t in 1 2 3 4 5 6 7 8; do
		blockdev --flushbufs "$1" 2>/dev/null; _e=$(blockdev --rereadpt "$1" 2>&1) || LAYOUT_WHY="the kernel would not re-read it: ${_e##*: }"
		mdev -s 2>/dev/null || true
		_qs="$LAYOUT_SYS/class/block/$_q"
		if [ -e "$_qs/partition" ]; then
			_a=$(cat "$_qs/start" 2>/dev/null); _z=$(cat "$_qs/size" 2>/dev/null)
			if [ "$_a" = "$2" ] && [ "$_z" = "$3" ]; then
				_d=$(cat "$_qs/dev" 2>/dev/null); _m=$(stat -L -c '%t %T' "$LAYOUT_P" 2>/dev/null)
				[ -b "$LAYOUT_P" ] && [ -n "$_m" ] && [ "$(printf '%d:%d' 0x${_m% *} 0x${_m#* })" = "$_d" ] && { LAYOUT_WHY=; return 0; }
				LAYOUT_WHY="$LAYOUT_P has no device node for the new partition"
			else LAYOUT_WHY="the kernel still has the old partition $_q (at sector ${_a:-?}, not $2${LAYOUT_WHY:+; ${LAYOUT_WHY}})"; fi
		else LAYOUT_WHY="partition 3 did not appear${LAYOUT_WHY:+ (${LAYOUT_WHY})}"; fi
		[ $_t = 8 ] || sleep 1
	done
	return 1
}
# layout_sb DEV SECTOR: the ext4 superblock of the file system starting at SECTOR of DEV, read from the drive: "LABEL UUID",
# or nothing when there is none
layout_sb() {
	_o=$(($2 * 512 + 1024))
	[ "$(dd if="$1" bs=1 skip=$((_o + 56)) count=2 2>/dev/null | od -An -tx1 | tr -d ' \n')" = 53ef ] || return 0
	_u=$(dd if="$1" bs=1 skip=$((_o + 104)) count=16 2>/dev/null | od -An -tx1 | tr -d ' \n')
	_l=$(dd if="$1" bs=1 skip=$((_o + 120)) count=16 2>/dev/null | tr -d '\000')
	echo "${_l:--} $_u"
}
layout_u32() { dd if="$1" bs=1 skip="$2" count=4 2>/dev/null | od -An -tu4 | tr -d ' \n'; }
# layout_verify DISK START SIZE UUID: read from the drive itself (its cache dropped), as the next start will see it: the
# partition table's entry 3 is RUDOLFDATA's (START, SIZE), entry 2 the EFI system partition, and at START is the ext4 file
# system RUDOLFDATA with UUID, the one Install here filled; the kernel's partition 3 is there too. LAYOUT_WHY: why not.
layout_verify() {
	LAYOUT_WHY=; sync; blockdev --flushbufs "$1" 2>/dev/null; echo 3 > /proc/sys/vm/drop_caches 2>/dev/null
	[ "$(dd if="$1" bs=1 skip=510 count=2 2>/dev/null | od -An -tx1 | tr -d ' \n')" = 55aa ] || { LAYOUT_WHY="the drive has no partition table"; return 1; }
	[ "$(dd if="$1" bs=1 skip=466 count=1 2>/dev/null | od -An -tx1 | tr -d ' \n')" = ef ] || { LAYOUT_WHY="partition 2 is not the EFI system partition"; return 1; }
	[ "$(dd if="$1" bs=1 skip=482 count=1 2>/dev/null | od -An -tx1 | tr -d ' \n')" = 83 ] && [ "$(layout_u32 "$1" 486)" = "$2" ] && [ "$(layout_u32 "$1" 490)" = "$3" ] || { LAYOUT_WHY="the partition table's third entry is not RUDOLFDATA's"; return 1; }
	# (1.6.4, docs/plan-1.6.4.md Part 4: an encrypted install, UUID "luks:LUUID": at START the LUKS2 volume labelled RUDOLFDATA
	#  made, with that UUID; the file system inside was checked by its UUID while it was filled)
	case "$4" in luks:*)
		_o=$(($2 * 512)); [ "$(dd if="$1" bs=1 skip=$_o count=6 2>/dev/null | od -An -tx1 | tr -d ' \n')" = 4c554b53babe ] || { LAYOUT_WHY="where the table puts partition 3 there is no encrypted RUDOLFDATA"; return 1; }
		[ "$(dd if="$1" bs=1 skip=$((_o + 24)) count=48 2>/dev/null | tr -d '\000')" = RUDOLFDATA ] || { LAYOUT_WHY="the encrypted volume where partition 3 is is not labelled RUDOLFDATA"; return 1; }
		[ "$(dd if="$1" bs=1 skip=$((_o + 168)) count=36 2>/dev/null)" = "${4#luks:}" ] || { LAYOUT_WHY="the encrypted volume where partition 3 is is not the one just made"; return 1; }
		_q=$(layout_part3 "$1"); _q=${_q##*/}
		[ "$(cat "$LAYOUT_SYS/class/block/$_q/start" 2>/dev/null)" = "$2" ] || { LAYOUT_WHY="the kernel's partition 3 is elsewhere"; return 1; }
		return 0;; esac
	_s=$(layout_sb "$1" "$2")
	[ "${_s% *}" = RUDOLFDATA ] || { LAYOUT_WHY="where the table puts partition 3 there is no RUDOLFDATA file system ($([ -n "$_s" ] && echo "an ext4 one labelled ${_s% *}" || echo none))"; return 1; }
	[ "${_s#* }" = "$4" ] || { LAYOUT_WHY="the RUDOLFDATA file system where partition 3 is is not the one just filled"; return 1; }
	_q=$(layout_part3 "$1"); _q=${_q##*/}
	[ "$(cat "$LAYOUT_SYS/class/block/$_q/start" 2>/dev/null)" = "$2" ] || { LAYOUT_WHY="the kernel's partition 3 is elsewhere"; return 1; }
	return 0
}
# layout_spoil DISK [PART]: a drive whose install did not finish is never taken for an installed Rudolf OS: the start of the
# drive (its partition table and the image's identity) cleared, and the file system made on PART, if any, too (so no start-up
# finds a RUDOLFDATA there by its label)
layout_spoil() {
	dd if=/dev/zero of="$1" bs=1048576 count=1 conv=notrunc,fsync 2>/dev/null
	[ -n "$2" ] && [ -b "$2" ] && dd if=/dev/zero of="$2" bs=1048576 count=1 conv=notrunc,fsync 2>/dev/null
	sync; blockdev --flushbufs "$1" 2>/dev/null; return 0
}
# layout_diag DISK WHY: what the kernel saw of DISK when Install here stopped, kept where it outlives a restart (the running
# drive's RUDOLFDATA, var/log/install-DISK.txt; without one, /run/rudolf) and named in System health: the next failure brings
# its own evidence (the Dell's first one did not: its logs went with the wiped drive). Prints the file's name.
layout_diag() {
	_n=${1##*/}; _o=${RUDOLF_DIAG:-}; [ -n "$_o" ] || { mountpoint -q /persist 2>/dev/null && _o=/persist/var/log || _o=/run/rudolf; }
	mkdir -p "$_o" 2>/dev/null; _f=$_o/install-$_n.txt
	{ echo "Install here on $1 stopped $(date -u +%Y-%m-%dT%H:%MZ): $2"; echo "-- the kernel's partitions of $_n (name start size)"
	  for _s in "$LAYOUT_SYS/block/$_n/$_n"*; do [ -e "$_s/partition" ] && echo "${_s##*/} $(cat "$_s/start" 2>/dev/null) $(cat "$_s/size" 2>/dev/null) holders:$(ls "$_s/holders" 2>/dev/null | tr '\n' ' ')"; done
	  echo "-- the table on the drive (first sector, from 440)"; dd if="$1" bs=1 skip=440 count=72 2>/dev/null | od -An -tx1
	  echo "-- mounts"; grep -E "^/dev/(${_n}|mapper|dm-|loop)" /proc/mounts 2>/dev/null; echo "-- swap"; cat /proc/swaps 2>/dev/null
	  echo "-- loop devices"; for _l in "$LAYOUT_SYS"/block/loop*/loop/backing_file; do [ -e "$_l" ] && echo "${_l%/loop/backing_file}: $(cat "$_l")"; done
	  echo "-- the kernel's messages about it"; dmesg 2>/dev/null | grep -E "$_n|BLKRRPART|partition" | tail -40; } > "$_f" 2>/dev/null
	command -v rudolfd >/dev/null 2>&1 && rudolfd --health disk "Install here on $1 stopped: $2 (what the kernel saw: $_f)" >/dev/null 2>&1
	echo "$_f"
}
