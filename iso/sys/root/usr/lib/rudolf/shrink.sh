#!/bin/sh
# Make Rudolf OS smaller (1.6.4, docs/plan-1.6.4.md Part 5, item 2; the owner, 2026-12-01: "can this value be changed later?"):
# RUDOLFDATA, installed beside another system (1.6.3 Part 12, item 3), made smaller from Recovery mode only, never in the running
# system: ext4 cannot be made smaller while it is mounted. GPL-2.0-or-later.
#   shrink.sh plan        (the running system; the drives helper's shrink-plan) what can be done: Rudolf OS's partition, how much
#                         its files use, the smallest and largest size it can be given, whether this start is Recovery mode, a
#                         request waiting, the last one's result. Lines for the page (part, used, min, max, recovery, pending,
#                         result), then the words.
#   shrink.sh ask GB      (Recovery mode only; the drives helper's shrink-ask) a request that RUDOLFDATA be made GB (whole GB of
#                         1024 MiB, as Windows counts) at the next start, in Recovery mode: written to os/shrink.request on
#                         RUDOLFDATA (root's, 0600) with the GPT partition GUID recorded at install, and nothing else is done.
#                         (The start-up drops a request when the next start is a normal one, so none waits for a later one.)
#   shrink.sh cancel      the request taken away.
#   shrink.sh run         (Recovery mode's start-up: iso/initramfs/init, shrink_now, with RUDOLFDATA unmounted, in a root made of
#                         this release's own base layer, checked against its signed release list) the request carried out:
#                         1. the file system checked (e2fsck -f; errors it cannot fix alone: nothing is changed);
#                         2. the size checked again: at least 16 GB, and at least what the files need plus 2 GB (and, encrypted,
#                            the volume's header), smaller than the partition is now;
#                         3. the file system made smaller (resize2fs), and its size read back;
#                         4. with encryption, nothing to write: the volume's size is "the whole partition" (LUKS2's dynamic
#                            size, which the next start's mapping takes from the partition), checked here; a volume of a fixed
#                            size is refused before anything is written;
#                         5. the GPT entry's end (rudolf-gptadd --shrink: the entry named RUDOLFDATA whose GUID is the one
#                            recorded, in both copies of the table, never before the file system's last sector).
#                         The freed space lands after Rudolf OS's partition. Never another system's partition, never Windows'
#                         recovery partition, and no partition's start is moved.
#   shrink.sh report      (at each start: espcheck) the last result said once in System health.
# Exit: 0 done (or nothing to do); 2 usage; 4 not in Recovery mode (ask); 5 it cannot be done (said why, nothing written);
# 6 encrypted, and its volume is not one this can make smaller (nothing written); 7 the file system was made smaller but the
# table could not be written (rudolf-gptadd said what was and was not: the partition keeps its size, its file system smaller
# inside it, which the next start's grow.sh finish grows back); 9 the file system was not made smaller (nothing else written).
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
GPT=${SHRINK_GPT:-/usr/bin/rudolf-gpt}; GPTADD=${SHRINK_GPTADD:-/usr/bin/rudolf-gptadd}
REC=${SHRINK_GUIDREC:-/persist/etc/rudolfdata.guid}; OSD=${SHRINK_OS:-/persist/os}
REQ=$OSD/shrink.request; RES=$OSD/shrink.result; CMDL=${SHRINK_CMDLINE:-/etc/rudolf/cmdline}
# (run: what the start-up hands over; otherwise the running system's own records, as grow.sh reads them)
PER=${SHRINK_PERSIST:-$(cat /etc/rudolf/persist 2>/dev/null)}
RAW=$PER; ENC=
case "$PER" in /dev/mapper/*|/dev/dm-*) ENC=1; RAW=${SHRINK_RAW:-$(cat /etc/rudolf/persist-raw 2>/dev/null)};; esac
say() { printf '%s\n' "$*"; }
die() { say "$2"; exit "$1"; }
health() { [ -n "$SHRINK_NOHEALTH" ] || rudolfd --health disk "$*" 2>/dev/null; }
gb() { awk -v m="$1" 'BEGIN { v = m / 1024; printf (v >= 10 ? "%.0f GB" : "%.1f GB"), v }'; }
disk_of() { case $1 in *nvme*p[0-9]*|*mmcblk*p[0-9]*|*loop*p[0-9]*) echo "${1%p[0-9]*}";; *) echo "$1" | sed 's/[0-9]*$//';; esac; }
num_of() { echo "$1" | sed 's/.*[^0-9]\([0-9][0-9]*\)$/\1/'; }
recovery() { grep -q 'rudolf.recovery=1' "$CMDL" 2>/dev/null; }
# a file system's numbers (block count, free blocks, block size), from its superblock
fsnum() { tune2fs -l "$PER" 2>/dev/null | awk -F: -v k="$1" '$1==k {gsub(/ /,"",$2); print $2}'; }
GiB=1073741824; MiB=1048576
# what Rudolf OS's partition is; sets DISK N A B SS TBL G MIB (its size in MiB)
look() {
	if [ -n "$ENC" ]; then
		case "$RAW" in /dev/[a-z]*) ;; *) die 6 "Rudolf OS's partition is encrypted, and which partition holds it is not known here. Nothing was changed.";; esac
	fi
	[ -b "$RAW" ] || die 5 "Rudolf OS is not running from a drive's partition (a USB stick's live start, or the drive was not found). Nothing was changed."
	DISK=$(disk_of "$RAW"); N=$(num_of "$RAW")
	L=$("$GPT" list "$DISK" 1 2>/dev/null) || die 5 "The drive's partition table could not be read: $(say "$L" | sed -n 's/^bad //p'). Nothing was changed."
	say "$L" | grep -q '^disk [0-9]* [0-9]* gpt$' || die 5 "Rudolf OS fills this drive (it was installed on the whole drive, not beside another system): making it smaller would free nothing another system could use."
	SS=$(say "$L" | awk '$1=="disk"{print $3}'); MS=$((MiB / SS))
	R=$(say "$L" | awk -v n="$N" '$1=="part" && $2==n {print $3, $4, $5, $6}')
	set -- $R; A=$1; B=$2
	[ -n "$A" ] && [ "$4" = RUDOLFDATA ] && { [ "$3" = rudolfdata ] || [ "$3" = linux ]; } || die 5 "Rudolf OS's partition ($RAW) is not RUDOLFDATA on this drive's table. Nothing was changed."
	G=${SHRINK_GUID:-$(tr -d '\n' < "$REC" 2>/dev/null)}
	[ -n "$G" ] || die 5 "Rudolf OS's partition was installed before its identity was recorded (1.6.4): it is not made smaller, so that no other partition can be taken for it. Nothing was changed."
	TBL=$(say "$L" | awk '$1=="table"{print $2 ":" $3}')
	MIB=$(( (B - A + 1) / MS ))
}
# OFF: what lies in front of the file system inside the partition (an encrypted volume's header), in bytes; refuses a volume
# whose size is fixed (the next start would map that size, not the partition's)
luksoff() {
	OFF=0; [ -n "$ENC" ] || return 0
	D=$(cryptsetup luksDump "$RAW" 2>/dev/null | sed -n '/^Data segments:/,/^Keyslots:/p')
	[ -n "$D" ] || die 6 "Rudolf OS's partition is encrypted, and its volume's header could not be read here. Nothing was changed."
	[ "$(say "$D" | grep -c '^  [0-9]*: ')" = 1 ] || die 6 "Rudolf OS's encrypted volume has more than one data segment: it is not made smaller here. Nothing was changed."
	say "$D" | grep -q 'length: (whole device)' || die 6 "Rudolf OS's encrypted volume has a fixed size (not the whole partition's): it is not made smaller here. Nothing was changed."
	OFF=$(say "$D" | sed -n 's/^[[:space:]]*offset: \([0-9]*\) \[bytes\]$/\1/p' | head -1)
	case "$OFF" in ''|*[!0-9]*) die 6 "Rudolf OS's encrypted volume's offset could not be read. Nothing was changed.";; esac
}
# MIN and MAX, in whole GB: at least 16 GB and what the files use (USED bytes) plus 2 GB and OFF; less than the partition
limits() {
	m=$(( (USED + 2 * GiB + OFF + GiB - 1) / GiB )); [ $m -lt 16 ] && m=16; MIN=$m
	MAX=$(( (MIB - 1) / 1024 ))
}
case "$1" in
plan)
	look
	# (what the files use: the mounted file system's own count, as df gives it)
	MNT=${SHRINK_MNT:-/persist}; USED=$(df -Pk "$MNT" 2>/dev/null | awk 'NR==2 {print $3 * 1024}'); OFF=0
	[ -n "$ENC" ] && { S=$(blockdev --getsize64 "$PER" 2>/dev/null); [ -n "$S" ] && OFF=$(( (B - A + 1) * SS - S )); }
	[ -n "$USED" ] || die 5 "How much Rudolf OS's files use could not be read. Nothing was changed."
	limits
	say "part $N $A $B $MIB"; say "used $((USED / MiB))"; say "min $MIN"; say "max $MAX"; say "recovery $(recovery && echo 1 || echo 0)"
	P=$(sed -n 's/^size=\([0-9][0-9]*\)$/\1/p' "$REQ" 2>/dev/null | head -1); [ -n "$P" ] && say "pending $P"
	[ -s "$RES" ] && say "result $(head -1 "$RES")"
	say "Rudolf OS's partition (RUDOLFDATA, partition $N of $DISK$([ -n "$ENC" ] && echo ", encrypted")) is $(gb $MIB); its files use $(gb $((USED / MiB)))."
	[ -n "$P" ] && say "It is to be made $P GB at the next start, in Recovery mode (a normal start drops the request)."
	if [ $MIN -gt $MAX ]; then say "It cannot be made smaller: it must stay at least $MIN GB (16 GB, and what its files use plus 2 GB)."; exit 5; fi
	say "It can be made from $MIN GB to $MAX GB. The space freed lands right after it."
	recovery || { say "Rudolf OS's partition is made smaller from Recovery mode only (choose Recovery mode in the start-up menu)."; exit 5; }
	say "The plan can be done."; exit 0;;
ask)
	W=$2; case "$W" in [1-9]|[1-9][0-9]|[1-9][0-9][0-9]|[1-9][0-9][0-9][0-9]|[1-9][0-9][0-9][0-9][0-9]) ;; *) die 2 "usage: shrink.sh ask GB";; esac
	recovery || die 4 "Rudolf OS's partition is made smaller from Recovery mode only (choose Recovery mode in the start-up menu). Nothing was changed."
	O=$(sh "$0" plan 2>&1); RC=$?
	MIN=$(say "$O" | sed -n 's/^min //p'); MAX=$(say "$O" | sed -n 's/^max //p')
	[ -n "$MIN" ] && [ -n "$MAX" ] || { say "$O" | grep -v -e '^[a-z]* [0-9 ]*$' -e '^result '; exit 5; }
	[ $RC = 0 ] || { say "$O" | grep -v -e '^[a-z]* [0-9 ]*$' -e '^result ' | tail -1; exit 5; }
	[ "$W" -ge "$MIN" ] && [ "$W" -le "$MAX" ] || die 5 "Rudolf OS's partition can be made from $MIN GB to $MAX GB, not $W GB. Nothing was changed."
	look
	mkdir -p "$OSD" && umask 077 && { say "size=$W"; say "guid=$G"; say "part=$N"; say "asked=$(date -u +%Y-%m-%dT%H:%MZ)"; } > "$REQ.new" && chmod 600 "$REQ.new" && mv -f "$REQ.new" "$REQ" && sync \
		|| die 5 "The request could not be written. Nothing was changed."
	rm -f "$RES" "$RES.told"
	say "asked $W"
	say "Rudolf OS's partition will be made $W GB at the next start, before Recovery mode's desktop starts. Restart, and choose Recovery mode in the start-up menu again: a normal start drops the request."
	exit 0;;
cancel)
	[ -e "$REQ" ] || { say "No request to make Rudolf OS smaller is waiting."; exit 0; }
	rm -f "$REQ"; sync; health "Make Rudolf OS smaller: the request was cancelled"; say "cancelled"; say "The request to make Rudolf OS smaller was cancelled."; exit 0;;
run)
	W=$SHRINK_GB; case "$W" in [1-9]|[1-9][0-9]|[1-9][0-9][0-9]|[1-9][0-9][0-9][0-9]|[1-9][0-9][0-9][0-9][0-9]) ;; *) die 2 "usage: SHRINK_GB=GB SHRINK_GUID=GUID SHRINK_PERSIST=DEV [SHRINK_RAW=PART] shrink.sh run";; esac
	[ -n "$SHRINK_GUID" ] && [ -b "$PER" ] || die 2 "usage: SHRINK_GB=GB SHRINK_GUID=GUID SHRINK_PERSIST=DEV [SHRINK_RAW=PART] shrink.sh run"
	! grep -qs "^$PER " /proc/mounts || die 5 "Rudolf OS's partition is mounted: it is made smaller only while nothing uses it. Nothing was changed."
	look; luksoff
	say "Checking Rudolf OS's file system first (e2fsck)..."
	O=$(e2fsck -f -p "$PER" 2>&1); RC=$?
	[ $RC -lt 4 ] || die 5 "Rudolf OS's file system has errors that its check could not repair by itself ($(say "$O" | tail -1)). It was not made smaller; nothing else was changed."
	[ $RC = 0 ] || say "(The check repaired the file system: $(say "$O" | tail -1))"
	BC=$(fsnum 'Block count'); FR=$(fsnum 'Free blocks'); BS=$(fsnum 'Block size')
	[ -n "$BC" ] && [ -n "$FR" ] && [ -n "$BS" ] || die 5 "Rudolf OS's file system could not be read. Nothing was changed."
	USED=$(( (BC - FR) * BS )); limits
	[ "$W" -le "$MAX" ] || die 5 "Rudolf OS's partition is $(gb $MIB): it is made smaller, never $W GB. Nothing was changed."
	[ "$W" -ge "$MIN" ] || die 5 "Rudolf OS's files need more room now: it must stay at least $MIN GB (16 GB, and what its files use plus 2 GB), not $W GB. Nothing was changed."
	# (the partition W GB from its start; the file system what lies inside it after the volume's header, in whole blocks)
	TB=$(( W * GiB )); NBL=$(( (TB - OFF) / BS )); NB=$(( A + TB / SS - 1 )); KEEP=$(( A + (OFF + NBL * BS + SS - 1) / SS - 1 ))
	[ "$NBL" -lt "$BC" ] || die 5 "Rudolf OS's file system is already that small. Nothing was changed."
	# (the table's half asked first, writing nothing: the entry, its GUID, the new end; so nothing is made smaller that the
	#  table would then refuse)
	O=$("$GPTADD" "$DISK" --expect "$TBL" --shrink "$N:$NB" --guid "$G" --keep "$KEEP" --dry-run 2>&1) || die 5 "The drive's partition table refuses it ($(say "$O" | sed -n 's/^refused //p' | head -1)). Nothing was changed."
	PM=$(resize2fs -P "$PER" 2>/dev/null | sed -n 's/.*: \([0-9][0-9]*\)$/\1/p' | tail -1)
	[ -n "$PM" ] && [ "$PM" -le "$NBL" ] || die 5 "Rudolf OS's file system cannot be made that small (its own count of what it needs: ${PM:-unknown} blocks, $NBL asked). Nothing was changed."
	say "Making Rudolf OS's file system smaller: $(gb $MIB) to $W GB (resize2fs; this can take a long time)..."
	O=$(resize2fs "$PER" "$NBL" 2>&1); RC=$?
	[ "$(fsnum 'Block count')" = "$NBL" ] || die 9 "Rudolf OS's file system was not made smaller ($(say "$O" | tail -1)). Its partition was not changed."
	[ $RC = 0 ] || say "(resize2fs: $(say "$O" | tail -1))"
	O=$(e2fsck -f -n "$PER" 2>&1) || die 9 "Rudolf OS's file system was made smaller, but its check afterwards found errors ($(say "$O" | tail -1)). Its partition was not changed."
	say "Making Rudolf OS's partition smaller in the drive's partition table..."
	O=$("$GPTADD" "$DISK" --expect "$TBL" --shrink "$N:$NB" --guid "$G" --keep "$KEEP" 2>&1); RC=$?
	[ $RC = 0 ] || { say "$O"; die 7 "Rudolf OS's file system was made smaller, but its partition was not: the partition keeps its size (the next start grows the file system back into it)."; }
	say "$O" | grep -q "^shrunk $N $B $NB\$" || die 7 "The table did not say it was made smaller as asked: $(say "$O" | tail -1)"
	say "Rudolf OS's partition is $W GB now: $(gb $(( (B - NB) / MS ))) freed right after it."; exit 0;;
report)
	[ -s "$RES" ] && [ ! -e "$RES.told" ] || exit 0
	r=$(head -1 "$RES"); case "$r" in "done "*) health "Make Rudolf OS smaller: done (${r#done })";; *) health "Make Rudolf OS smaller: not done (${r#* })";; esac
	: > "$RES.told"; exit 0;;
*) die 2 "usage: shrink.sh plan | ask GB | cancel | run | report";;
esac
