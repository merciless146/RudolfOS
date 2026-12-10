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
# with why it cannot be used. (An encrypted RUDOLFDATA: below.)
# 1.6.4 (docs/plan-1.6.4.md Part 5, item 1, the encryption's step): an encrypted RUDOLFDATA (Part 4: /etc/rudolf/persist is its
# mapping, /etc/rudolf/persist-raw its partition) is grown too. apply then takes the passphrase or the recovery key on standard
# input (its first line; never an argument), because the volume key stays in the kernel's keyring, which cryptsetup's resize
# cannot read back. The steps: 0. the key proved by the one encryption helper (drives-home crypt-resize while the partition is
# still its old size: it changes nothing then, and a key that does not open the volume stops here, nothing written); 1. the
# table and 2. the kernel, as above, on the partition; 3. the volume made as large as its partition (crypt-resize, the key
# again); 4. the file system, online, inside the volume. finish, at the next start: the start-up's mapping already fills the
# partition (LUKS2's "dynamic" size), so only the file system is grown. The key is held in this script's memory only, handed to
# the helper on a pipe (printf, a shell built-in: never a command's arguments) and cleared as soon as step 3 is done.
# Exit: 0 done (or nothing to do); 2 usage; 3 encrypted, and the key does not open it (nothing written); 5 it cannot be done
# (said why, nothing written); 6 encrypted, and this Rudolf OS cannot grow it (its encryption helper or its partition's
# record is missing; nothing written);
# 7 the table could not be written (rudolf-gptadd said what was and was not); 8 the table was grown, the kernel not told:
# the next start finishes it; 9 the file system was not grown: the next start finishes it.
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
GPT=${GROW_GPT:-/usr/bin/rudolf-gpt}; GPTADD=${GROW_GPTADD:-/usr/bin/rudolf-gptadd}
PER=${GROW_PERSIST:-$(cat /etc/rudolf/persist 2>/dev/null)}; REC=${GROW_GUID:-/persist/etc/rudolfdata.guid}
CRYPT=${GROW_CRYPT:-/usr/lib/rudolf/root/drives-home}
# (1.6.4 Part 4: an encrypted RUDOLFDATA: PER its mapping, RAW its partition; otherwise RAW is PER)
RAW=$PER; ENC=
case "$PER" in /dev/mapper/*|/dev/dm-*) ENC=1; RAW=${GROW_RAW:-$(cat /etc/rudolf/persist-raw 2>/dev/null)};; esac
say() { printf '%s\n' "$*"; }
die() { say "$2"; exit "$1"; }
health() { [ -n "$GROW_NOHEALTH" ] || rudolfd --health disk "$*" 2>/dev/null; }
gb() { awk -v m="$1" 'BEGIN { v = m / 1024; printf (v >= 10 ? "%.0f GB" : "%.1f GB"), v }'; }
disk_of() { case $1 in *nvme*p[0-9]*|*mmcblk*p[0-9]*|*loop*p[0-9]*) echo "${1%p[0-9]*}";; *) echo "$1" | sed 's/[0-9]*$//';; esac; }
fsbytes() { tune2fs -l "$PER" 2>/dev/null | awk -F: '/^Block count/{gsub(/ /,"",$2); c=$2} /^Block size/{gsub(/ /,"",$2); s=$2} END{if (c && s) print c * s}'; }
# a block device's size in 512-byte sectors, from sysfs by its device number (a mapping's node has no name of its own there)
secs_of() { _mm=$(stat -L -c '%t %T' "$1" 2>/dev/null) || return 1; set -- $_mm; cat "/sys/dev/block/$((0x$1)):$((0x$2))/size" 2>/dev/null; }
num_of() { echo "$1" | sed 's/.*[^0-9]\([0-9][0-9]*\)$/\1/'; }

# what Rudolf OS's partition is, and what lies after it; sets DISK N A B SS TBL AFT (MiB) AFTB (the free area's last sector)
look() {
	if [ -n "$ENC" ]; then
		case "$RAW" in /dev/[a-z]*) ;; *) die 6 "Rudolf OS's partition is encrypted, and which partition holds it is not known here. Nothing was changed.";; esac
		[ -x "$CRYPT" ] || die 6 "Rudolf OS's partition is encrypted, and its encryption helper is missing. Nothing was changed."
	fi
	[ -b "$RAW" ] || [ -n "$GROW_TESTIMG" ] || die 5 "Rudolf OS is not running from a drive's partition (a USB stick's live start, or the drive was not found). Nothing was changed."
	DISK=${GROW_TESTIMG:-$(disk_of "$RAW")}; N=$(num_of "$RAW")
	L=$("$GPT" list "$DISK" 1 2>/dev/null) || die 5 "The drive's partition table could not be read: $(say "$L" | sed -n 's/^bad //p'). Nothing was changed."
	say "$L" | grep -q '^disk [0-9]* [0-9]* gpt$' || die 5 "Rudolf OS fills this drive already (it was installed on the whole drive, not beside another system): there is no room to grow into."
	SS=$(say "$L" | awk '$1=="disk"{print $3}'); MS=$((1048576 / SS))
	R=$(say "$L" | awk -v n="$N" '$1=="part" && $2==n {print $3, $4, $5, $6}')
	set -- $R; A=$1; B=$2
	[ -n "$A" ] && [ "$4" = RUDOLFDATA ] && { [ "$3" = rudolfdata ] || [ "$3" = linux ]; } || die 5 "Rudolf OS's partition ($RAW) is not RUDOLFDATA on this drive's table. Nothing was changed."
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
	say "Rudolf OS's partition (RUDOLFDATA, partition $N of $DISK$([ -n "$ENC" ] && echo ", encrypted")) is $(gb $SZ)."
	if [ "$AFT" -ge 1024 ]; then say "$(gb $AFT) of free space lies right after it: Rudolf OS can grow by up to $((AFT / 1024)) GB."
	else say "No free space lies right after it$([ "$AFT" -gt 0 ] && echo " (only $AFT MiB)"): it cannot grow now."; fi
	for o in $OTH; do m=${o##*:}; [ "$m" -ge 1024 ] && say "$(gb $m) of free space elsewhere on the drive cannot be used: it is not right after Rudolf OS's partition, and moving a partition's start is not done. (Space freed in Windows after Rudolf OS was installed lands before it.)"; done
	[ "$AFT" -ge 1024 ] || exit 5
	[ -n "$ENC" ] && say "It is encrypted: the passphrase or the recovery key is asked for to make it larger."
	say "The plan can be done."; exit 0;;
apply)
	W=$2; case "$W" in max) ;; [1-9]|[1-9][0-9]|[1-9][0-9][0-9]|[1-9][0-9][0-9][0-9]|[1-9][0-9][0-9][0-9][0-9]) ;; *) die 2 "usage: grow.sh apply GB|max";; esac
	# (encrypted: the key, read first and only here; standard input is /dev/null after, so nothing else can read it)
	K=; [ -n "$ENC" ] && { IFS= read -r K || true; exec 0</dev/null; K=$(printf '%s' "$K" | tr -d '\r'); }
	kdrop() { K=; }
	look
	[ "$AFT" -ge 1024 ] || { kdrop; die 5 "No free space lies right after Rudolf OS's partition. Nothing was changed."; }
	if [ "$W" = max ]; then NB=$AFTB; else [ "$W" -le $((AFT / 1024)) ] || { kdrop; die 5 "Rudolf OS can grow by up to $((AFT / 1024)) GB here, not $W GB. Nothing was changed."; }; NB=$((B + W * 1024 * MS)); fi
	if [ -n "$ENC" ]; then
		[ -n "$K" ] || die 2 "Rudolf OS's partition is encrypted: its passphrase or recovery key is needed (on standard input). Nothing was changed."
		# 0. the key proved before anything is written: the volume as large as its partition already, so nothing changes
		O=$(printf '%s\n' "$K" | "$CRYPT" crypt-resize 2>&1); RC=$?
		[ $RC = 3 ] && { kdrop; die 3 "That passphrase or recovery key does not open Rudolf OS's partition. Nothing was changed."; }
		[ $RC = 0 ] || { kdrop; die 5 "The encrypted partition could not be checked: $(say "$O" | tail -1). Nothing was changed."; }
	fi
	say "Making Rudolf OS's partition larger: $(gb $(( (B - A + 1) / MS ))) to $(gb $(( (NB - A + 1) / MS ))) ..."
	O=$("$GPTADD" "$DISK" --expect "$TBL" --grow "$N:$NB" --guid "$G" 2>&1); RC=$?
	[ $RC = 0 ] || { kdrop; say "$O"; [ $RC = 5 ] && exit 7; die 5 "Nothing was changed."; }
	say "$O" | grep -q "^grown $N $B $NB\$" || { kdrop; die 7 "The table did not say it was grown as asked: $(say "$O" | tail -1)"; }
	health "RUDOLFDATA (partition $N of $DISK) grown in the partition table: sectors $A-$B to $A-$NB"
	[ "$GROW_STOP" = table ] && { kdrop; exit 8; }   # (host tests: a stop between the steps)
	if [ -b "$DISK" ]; then
		# (rudolf-gptadd --tell: the base layer has no partx, so an online grow always stopped here; partx where there is one)
		"$GPTADD" "$DISK" --tell "$N" >/dev/null 2>&1 || partx -u --nr "$N" "$DISK" 2>/dev/null
		S=$(cat "/sys/class/block/${RAW##*/}/size" 2>/dev/null)
		[ "$S" = $(( (NB - A + 1) * SS / 512 )) ] || { kdrop; die 8 "The partition table was changed, but the kernel still sees the old size: Rudolf OS's partition will be grown at the next start."; }
	fi
	[ "$GROW_STOP" = kernel ] && { kdrop; exit 8; }
	# (encrypted: 3. the volume made as large as its partition; the file system is inside it, OFF bytes (its header) smaller)
	OFF=0
	if [ -n "$ENC" ]; then
		O=$(printf '%s\n' "$K" | "$CRYPT" crypt-resize 2>&1); RC=$?; kdrop
		[ $RC = 0 ] || die 9 "The partition was made larger, but its encrypted volume was not ($(say "$O" | tail -1)): it will be at the next start, when the passphrase is typed."
		MS_=$(secs_of "$PER"); [ -n "$MS_" ] && OFF=$(( (NB - A + 1) * SS - MS_ * 512 ))
		health "RUDOLFDATA's encrypted volume made as large as its partition"
	fi
	resize2fs "$PER" >/dev/null 2>&1; FB=$(fsbytes)
	# (checked, not only its exit status: the file system's own size now within 16 MiB of the partition's (less an encrypted
	#  volume's header), resize2fs leaving out at most a last block group too small to hold its own tables)
	[ -n "$FB" ] && [ $(( (NB - A + 1) * SS - OFF - FB )) -lt 16777216 ] || die 9 "The partition was made larger, but its file system was not grown: it will be at the next start."
	health "RUDOLFDATA's file system grown into its partition ($(gb $(( (NB - A + 1) / MS ))))"
	say "Rudolf OS's partition is $(gb $(( (NB - A + 1) / MS ))) now."; exit 0;;
finish)
	# (encrypted: the start-up's mapping fills the partition already, LUKS2's "dynamic" size: the file system is compared with it)
	[ -n "$PER" ] && [ -b "$PER" ] && [ -s "$REC" ] || exit 0
	if [ -n "$ENC" ]; then S=$(secs_of "$PER"); else S=$(cat "/sys/class/block/${PER##*/}/size" 2>/dev/null); fi
	[ -n "$S" ] || exit 0
	FB=$(fsbytes); [ -n "$FB" ] && [ $((S * 512 - FB)) -ge 16777216 ] || exit 0
	resize2fs "$PER" >/dev/null 2>&1; FB=$(fsbytes); [ -n "$FB" ] && [ $((S * 512 - FB)) -lt 16777216 ] && health "a grow of Rudolf OS's partition that had stopped was finished: its file system now fills it" && exit 0
	health "Rudolf OS's partition is larger than its file system, and the file system could not be grown: $(resize2fs "$PER" 2>&1 | tail -1)"; exit 9;;
*) die 2 "usage: grow.sh plan | apply GB|max | finish";;
esac
