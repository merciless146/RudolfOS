#!/bin/sh
# Make Rudolf OS larger (1.6.4, docs/plan-1.6.4.md Part 9, item 1; the owner, 2026-12-01: "can this value be changed later?"):
# RUDOLFDATA, installed beside another system (1.6.3 Part 12, item 3), grown into free space directly after it, while
# Rudolf OS runs. GPL-2.0-or-later. Run by the drives helper (rudolf-drives.c: grow-plan, grow-apply) as root, and by
# espcheck at each start (finish).
#   grow.sh plan             what can be done: Rudolf OS's partition, the free space right after it, any other free space
#                            and why it cannot be used. Lines for the page (part, after, other, table), then the words.
#   grow.sh apply GB|max     RUDOLFDATA grown by GB (whole GB of 1024 MiB, as Windows counts) or into all the free space
#                            after it: 1. the table (rudolf-gptadd --grow: the end of the entry named RUDOLFDATA whose GUID
#                            is the one recorded at install, in both copies of the table, nothing else); 2. the kernel told
#                            (rudolf-gptadd --tell, that partition only); 3. the file system, online (resize2fs). Each step checked.
#   grow.sh finish           (at each start) a partition larger than its file system, left by a grow that stopped after
#                            step 1 or 2, finished: the file system grown into it.
# Only RUDOLFDATA is ever changed: never another system's partition, never Windows' recovery partition, and no partition's
# start is moved. Free space before RUDOLFDATA (space freed in Windows after Rudolf OS was installed lands there) is shown
# with why it cannot be used. An encrypted RUDOLFDATA (Part 8) is grown with the encryption helper's crypt-resize, which comes
# with it: until then an encrypted one is refused, unchanged.
# Exit: 0 done (or nothing to do); 2 usage; 5 it cannot be done (said why, nothing written); 6 encrypted (not yet);
# 7 the table could not be written (rudolf-gptadd said what was and was not); 8 the table was grown, the kernel not told:
# the next start finishes it; 9 the file system was not grown: the next start finishes it.
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
GPT=${GROW_GPT:-/usr/bin/rudolf-gpt}; GPTADD=${GROW_GPTADD:-/usr/bin/rudolf-gptadd}
PER=${GROW_PERSIST:-$(cat /etc/rudolf/persist 2>/dev/null)}; REC=${GROW_GUID:-/persist/etc/rudolfdata.guid}
say() { printf '%s\n' "$*"; }
die() { say "$2"; exit "$1"; }
health() { [ -n "$GROW_NOHEALTH" ] || rudolfd --health disk "$*" 2>/dev/null; }
gb() { awk -v m="$1" 'BEGIN { v = m / 1024; printf (v >= 10 ? "%.0f GB" : "%.1f GB"), v }'; }
disk_of() { case $1 in *nvme*p[0-9]*|*mmcblk*p[0-9]*|*loop*p[0-9]*) echo "${1%p[0-9]*}";; *) echo "$1" | sed 's/[0-9]*$//';; esac; }
fsbytes() { tune2fs -l "$PER" 2>/dev/null | awk -F: '/^Block count/{gsub(/ /,"",$2); c=$2} /^Block size/{gsub(/ /,"",$2); s=$2} END{if (c && s) print c * s}'; }
num_of() { echo "$1" | sed 's/.*[^0-9]\([0-9][0-9]*\)$/\1/'; }

# what Rudolf OS's partition is, and what lies after it; sets DISK N A B SS TBL AFT (MiB) AFTB (the free area's last sector)
look() {
	case "$PER" in /dev/mapper/*|/dev/dm-*) die 6 "Rudolf OS's partition is encrypted: making it larger comes with encryption (1.6.4). Nothing was changed.";; esac
	[ -b "$PER" ] || [ -n "$GROW_TESTIMG" ] || die 5 "Rudolf OS is not running from a drive's partition (a USB stick's live start, or the drive was not found). Nothing was changed."
	DISK=${GROW_TESTIMG:-$(disk_of "$PER")}; N=$(num_of "$PER")
	L=$("$GPT" list "$DISK" 1 2>/dev/null) || die 5 "The drive's partition table could not be read: $(say "$L" | sed -n 's/^bad //p'). Nothing was changed."
	say "$L" | grep -q '^disk [0-9]* [0-9]* gpt$' || die 5 "Rudolf OS fills this drive already (it was installed on the whole drive, not beside another system): there is no room to grow into."
	SS=$(say "$L" | awk '$1=="disk"{print $3}'); MS=$((1048576 / SS))
	R=$(say "$L" | awk -v n="$N" '$1=="part" && $2==n {print $3, $4, $5, $6}')
	set -- $R; A=$1; B=$2
	[ -n "$A" ] && [ "$4" = RUDOLFDATA ] && { [ "$3" = rudolfdata ] || [ "$3" = linux ]; } || die 5 "Rudolf OS's partition ($PER) is not RUDOLFDATA on this drive's table. Nothing was changed."
	[ -s "$REC" ] || die 5 "Rudolf OS's partition was installed before its identity was recorded (1.6.4): it is not grown, so that no other partition can be taken for it. Nothing was changed."
	G=$(tr -d '\n' < "$REC")
	TBL=$(say "$L" | awk '$1=="table"{print $2 ":" $3}')
	AFT=0; AFTB=; OTH=
	for f in $(say "$L" | awk '$1=="free"{print $2 ":" $3 ":" $4}'); do
		fa=${f%%:*}; r=${f#*:}; fb=${r%%:*}; fm=${r#*:}
		if [ "$fa" = $((B + 1)) ]; then AFT=$fm; AFTB=$fb; else OTH="$OTH $fa:$fb:$fm"; fi
	done
}
case "$1" in
plan)
	look
	SZ=$(( (B - A + 1) / MS ))
	say "part $N $A $B $SZ"; say "after $AFT"; for o in $OTH; do say "other $(echo "$o" | tr : ' ')"; done; say "table $TBL"
	say "Rudolf OS's partition (RUDOLFDATA, partition $N of $DISK) is $(gb $SZ)."
	if [ "$AFT" -ge 1024 ]; then say "$(gb $AFT) of free space lies right after it: Rudolf OS can grow by up to $((AFT / 1024)) GB."
	else say "No free space lies right after it$([ "$AFT" -gt 0 ] && echo " (only $AFT MiB)"): it cannot grow now."; fi
	for o in $OTH; do m=${o##*:}; [ "$m" -ge 1024 ] && say "$(gb $m) of free space elsewhere on the drive cannot be used: it is not right after Rudolf OS's partition, and moving a partition's start is not done. (Space freed in Windows after Rudolf OS was installed lands before it.)"; done
	[ "$AFT" -ge 1024 ] || exit 5
	say "The plan can be done."; exit 0;;
apply)
	W=$2; case "$W" in max) ;; [1-9]|[1-9][0-9]|[1-9][0-9][0-9]|[1-9][0-9][0-9][0-9]|[1-9][0-9][0-9][0-9][0-9]) ;; *) die 2 "usage: grow.sh apply GB|max";; esac
	look
	[ "$AFT" -ge 1024 ] || die 5 "No free space lies right after Rudolf OS's partition. Nothing was changed."
	if [ "$W" = max ]; then NB=$AFTB; else [ "$W" -le $((AFT / 1024)) ] || die 5 "Rudolf OS can grow by up to $((AFT / 1024)) GB here, not $W GB. Nothing was changed."; NB=$((B + W * 1024 * MS)); fi
	say "Making Rudolf OS's partition larger: $(gb $(( (B - A + 1) / MS ))) to $(gb $(( (NB - A + 1) / MS ))) ..."
	O=$("$GPTADD" "$DISK" --expect "$TBL" --grow "$N:$NB" --guid "$G" 2>&1); RC=$?
	[ $RC = 0 ] || { say "$O"; [ $RC = 5 ] && exit 7; die 5 "Nothing was changed."; }
	say "$O" | grep -q "^grown $N $B $NB\$" || die 7 "The table did not say it was grown as asked: $(say "$O" | tail -1)"
	health "RUDOLFDATA (partition $N of $DISK) grown in the partition table: sectors $A-$B to $A-$NB"
	[ "$GROW_STOP" = table ] && exit 8   # (host tests: a stop between the steps)
	if [ -b "$DISK" ]; then
		# (rudolf-gptadd --tell: the base layer has no partx, so an online grow always stopped here; partx where there is one)
		"$GPTADD" "$DISK" --tell "$N" >/dev/null 2>&1 || partx -u --nr "$N" "$DISK" 2>/dev/null
		S=$(cat "/sys/class/block/${PER##*/}/size" 2>/dev/null)
		[ "$S" = $(( (NB - A + 1) * SS / 512 )) ] || die 8 "The partition table was changed, but the kernel still sees the old size: Rudolf OS's partition will be grown at the next start."
	fi
	[ "$GROW_STOP" = kernel ] && exit 8
	resize2fs "$PER" >/dev/null 2>&1; FB=$(fsbytes)
	# (checked, not only its exit status: the file system's own size now within 16 MiB of the partition's, resize2fs leaving
	#  out at most a last block group too small to hold its own tables)
	[ -n "$FB" ] && [ $(( (NB - A + 1) * SS - FB )) -lt 16777216 ] || die 9 "The partition was made larger, but its file system was not grown: it will be at the next start."
	health "RUDOLFDATA's file system grown into its partition ($(gb $(( (NB - A + 1) / MS ))))"
	say "Rudolf OS's partition is $(gb $(( (NB - A + 1) / MS ))) now."; exit 0;;
finish)
	case "$PER" in /dev/mapper/*|/dev/dm-*|'') exit 0;; esac
	[ -b "$PER" ] && [ -s "$REC" ] || exit 0
	S=$(cat "/sys/class/block/${PER##*/}/size" 2>/dev/null); [ -n "$S" ] || exit 0
	FB=$(fsbytes); [ -n "$FB" ] && [ $((S * 512 - FB)) -ge 16777216 ] || exit 0
	resize2fs "$PER" >/dev/null 2>&1; FB=$(fsbytes); [ -n "$FB" ] && [ $((S * 512 - FB)) -lt 16777216 ] && health "a grow of Rudolf OS's partition that had stopped was finished: its file system now fills it" && exit 0
	health "Rudolf OS's partition is larger than its file system, and the file system could not be grown: $(resize2fs "$PER" 2>&1 | tail -1)"; exit 9;;
*) die 2 "usage: grow.sh plan | apply GB|max | finish";;
esac
