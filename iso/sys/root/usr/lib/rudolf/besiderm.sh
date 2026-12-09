#!/bin/sh
# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 12, item 3): Remove Rudolf OS from a drive it was installed on beside other systems.
# GPL-2.0-or-later.
#   install.sh beside --remove DISK --yes
# Run from a USB stick (or another drive): the drive's Rudolf OS cannot take itself out while it runs from it. In order:
#  1. the drive: GPT, its table trusted (rudolf-gpt), Rudolf OS's partitions found by name (RUDOLFBOOT, RUDOLFMEDIA,
#     RUDOLFDATA), not the drive Rudolf OS runs from, nothing on it in use;
#  2. the firmware's entries for its RUDOLFBOOT taken out (rudolfd --boot-entry unbeside), every other entry kept;
#  3. the start of each of those partitions cleared (their file systems no longer seen there; the accounts' folders were
#     encrypted and stay unreadable);
#  4. their entries taken out of the table (rudolf-gptadd --remove: only entries named RUDOLFBOOT, RUDOLFMEDIA or RUDOLFDATA
#     of Rudolf OS's kinds can be), the kernel told of those only.
# The other systems' partitions, their EFI system partition and the firmware's Secure Boot keys are never written. The space
# is left unallocated: Windows' Extend Volume reaches it only when nothing lies between, which on most computers Windows' own
# recovery partition does; it is said so, never promised.
# Exit: 0 removed; 2 usage; 3 the drive Rudolf OS runs from; 4 in use; 5 no Rudolf OS beside another system there; 6 the table
# cannot be trusted; 7 a step failed (said what was and was not done).
# Tests: BESIDE_GPT, BESIDE_GPTADD, BESIDE_RUDOLFD, BESIDE_MEDIA, BESIDE_NOEFI.
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
GPT=${BESIDE_GPT:-/usr/bin/rudolf-gpt}; GPTADD=${BESIDE_GPTADD:-/usr/bin/rudolf-gptadd}; RD=${BESIDE_RUDOLFD:-rudolfd}
say() { printf '%s\n' "$*"; }
DEV=$1; [ -n "$DEV" ] && [ "$2" = --yes ] && [ $# = 2 ] || { say "usage: install.sh beside --remove DISK --yes   (everything Rudolf OS keeps on DISK is erased: its system, settings and files)"; exit 2; }
[ -b "$DEV" ] || [ -f "$DEV" ] || { say "No such disk: $DEV"; exit 2; }
MEDIA=${BESIDE_MEDIA:-$(cat /etc/rudolf/media 2>/dev/null)}; PER=$(cat ${BESIDE_ETC:-/etc/rudolf}/persist 2>/dev/null)
# (1.6.4 Part 4: an encrypted RUDOLFDATA's own partition, under /persist's mapping)
PRAW=$(cat ${BESIDE_ETC:-/etc/rudolf}/persist-raw 2>/dev/null)
for _x in "$MEDIA" "$PER" "$PRAW"; do case "$_x" in "") ;; "$DEV"|"$DEV"[0-9]*|"$DEV"p[0-9]*) say "Rudolf OS is running from $DEV: start from a Rudolf OS USB stick to remove it from this drive. Nothing was changed."; exit 3;; esac; done

# ---- 1. the drive and Rudolf OS's partitions on it
T=$("$GPT" list "$DEV" 1 2>&1); WHY=$(say "$T" | sed -n 's/^bad //p' | head -1)
[ -z "$WHY" ] && [ "$(say "$T" | awk '$1=="disk"{print $4; exit}')" = gpt ] || { say "$DEV's partition table cannot be trusted${WHY:+: $WHY} (or it is not GPT). Nothing was changed."; exit 6; }
# (by its table entry's name and kind: rudolf-gpt calls a Linux partition holding Rudolf OS's ext4 "rudolfdata")
fp() { say "$T" | awk -v n="$1" -v k="$2" '$1=="part" && $6==n && index(" " k " ", " " $5 " ") {print $2}'; }
P1=$(fp RUDOLFBOOT esp); P2=$(fp RUDOLFMEDIA linux); P3=$(fp RUDOLFDATA "linux rudolfdata")
[ "$(say "$P1 $P2 $P3" | wc -w)" = 3 ] || { say "Rudolf OS is not installed beside another system on $DEV (no RUDOLFBOOT, RUDOLFMEDIA and RUDOLFDATA of its own). Nothing was changed."; exit 5; }
OTHER=$(say "$T" | awk '$1=="part" && $6!="RUDOLFBOOT" && $6!="RUDOLFMEDIA" && $6!="RUDOLFDATA"' | wc -l)
TBL=$(say "$T" | awk '$1=="table"{print $2 ":" $3}')
SS=$(say "$T" | awk '$1=="disk"{print $3; exit}')
pn() { case "$DEV" in *[0-9]) echo "${DEV}p$1";; *) echo "${DEV}$1";; esac; }
if [ -b "$DEV" ]; then
	/usr/lib/rudolf/devplug release "${DEV##*/}" 2>/dev/null || true
	for _n in $P1 $P2 $P3; do grep -q "^$(pn $_n) " /proc/mounts && { say "$(pn $_n) is in use (mounted at $(grep "^$(pn $_n) " /proc/mounts | awk '{print $2}' | head -1)). Close what uses it, then try again. Nothing was changed."; exit 4; }; done
	# (1.6.4 Part 4: an opened encrypted partition is mounted through its mapping, never by its own name: its holders say it)
	for _n in $P1 $P2 $P3; do _h=$(ls /sys/class/block/$(basename "$(pn $_n)")/holders 2>/dev/null | head -1); [ -n "$_h" ] && { say "$(pn $_n) is in use (opened as $_h: an encrypted partition). Close what uses it, then try again. Nothing was changed."; exit 4; }; done
fi
say "Removing Rudolf OS from $DEV: partitions $P1 (RUDOLFBOOT), $P2 (RUDOLFMEDIA) and $P3 (RUDOLFDATA); the drive's $OTHER other partitions are left as they are."

# ---- 2. the firmware's entries for its RUDOLFBOOT
if [ -z "$BESIDE_NOEFI" ] && [ -d /sys/firmware/efi/efivars ]; then
	E=$("$RD" --boot-entry unbeside "$DEV" 2>&1) || { say "$E"; say "The firmware's entries for it could not be taken out. Nothing else was changed."; exit 7; }
	say "$E" | grep -E '^Boot[0-9A-F]{4} |^No firmware entry' | head -4
fi

# ---- 3. the start of each partition cleared (its file system's marks), from the table's own places
for _n in $P1 $P2 $P3; do
	set -- $(say "$T" | awk -v n="$_n" '$1=="part" && $2==n {print $3, $4}')
	_c=$(( 1048576 / SS )); [ $(($2 - $1 + 1)) -lt $_c ] && _c=$(($2 - $1 + 1))
	dd if=/dev/zero of="$DEV" bs="$SS" seek="$1" count="$_c" conv=notrunc,fsync 2>/dev/null || { say "Partition $_n could not be cleared: nothing else was changed (its entry is still there)."; exit 7; }
done

# ---- 4. the entries out of the table
O=$("$GPTADD" "$DEV" --expect "$TBL" --remove "$P1" --remove "$P2" --remove "$P3" 2>&1) || { say "$O"; say "The partition table was not changed: Rudolf OS's partitions are still listed (their file systems were cleared)."; exit 7; }
if [ -b "$DEV" ]; then _ok=1; for _n in $P1 $P2 $P3; do partx -d --nr "$_n" "$DEV" 2>/dev/null || _ok=; done; [ -n "$_ok" ] || blockdev --rereadpt "$DEV" 2>/dev/null; mdev -s 2>/dev/null; fi
FREE=$(awk -v a="$(say "$T" | awk -v n="$P1" '$1=="part" && $2==n {print $3}')" -v b="$(say "$T" | awk -v n="$P3" '$1=="part" && $2==n {print $4}')" -v s="$SS" 'BEGIN{x=(b-a+1)*s; if (x>=1073741824) printf "%.1f GB", x/1073741824; else printf "%d MiB", x/1048576}')
rudolfd --health disk "Rudolf OS was removed from $DEV (partitions $P1, $P2, $P3); the other systems' partitions were not written" 2>/dev/null
say "Rudolf OS was removed from $DEV. Its space ($FREE) is unallocated now. In Windows, Disk Management can make a new volume of it; Extend Volume reaches it only when nothing lies between Windows' partition and it (on most computers Windows' recovery partition does, and Rudolf OS never moves or removes that)."
exit 0
