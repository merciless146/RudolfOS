#!/bin/sh
# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 12, item 3, step 2): the plan of installing beside other systems on the same drive,
# as a dry run that writes nothing. GPL-2.0-or-later.
#   install.sh beside --dry-run DISK [--size GB]      (or beside.sh --dry-run DISK [--size GB])
# 1.6.3 (2026-12-01): a third partition, RUDOLFMEDIA (128 MiB, the release's boot image, ISO 9660, as a stick's partition 1),
# so the start-up finds a boot-files-only image as on every installed drive (docs/plan-1.6.3.md Part 12, item 3, step 5);
# and the size of RUDOLFDATA is the person's (--size GB: from 16 GB to the whole free area, the rest left free right after
# it, so it can grow into it later). The plan ends with lines for install.sh beside: part N FIRST LAST KIND NAME, and table.
# DISK: a drive (or a drive's image). The owner's option B (2026-11-29): Rudolf OS gets two partitions of its own in the
# free area, RUDOLFBOOT (an EFI system partition of 256 MiB holding this Rudolf OS's start-up image, as on the USB stick)
# and RUDOLFDATA (the rest), so not one byte of the other system's partitions, its EFI system partition included, is ever
# written. It says what is on the drive (every partition by kind, left as it is), the free area it would use (16 GB or more
# after RUDOLFBOOT: never a partition touched, moved or resized), the other system's EFI system partition (read, never
# written: its folders named), what would be written and where, and what never is; or it refuses, in plain words: not a
# UEFI computer, an MBR or empty drive, a damaged or hybrid table, no EFI system partition (or more than one), no free area
# (BitLocker said by name), an unreadable EFI system partition, Rudolf OS already on the drive, the drive Rudolf OS runs
# from, a start-up image lacking a file or too large for RUDOLFBOOT.
# Everything it learns comes from rudolf-gpt, which opens the drive read-only and mounts nothing; this script has no command
# that writes, formats, mounts or changes a boot entry, and without --dry-run it refuses (the writing step is not built).
# Its last lines name the table it read ("table HDR_CRC:ENTRIES_CRC"): the writing step (rudolf-gptadd --expect) writes only
# if the drive still has exactly that table.
# Exit: 0 the plan can be done; 2 usage or not built; 20-31 a refusal (each below).
# For tests: BESIDE_GPT (rudolf-gpt), BESIDE_EFI (/sys/firmware/efi), BESIDE_BOOTIMG (this Rudolf OS's start-up files:
# /live/media/efi/efiboot.img), BESIDE_MEDIA (the drive Rudolf OS runs from: /etc/rudolf/media), BESIDE_MIN_MIB (16384),
# BESIDE_BOOT_MIB (RUDOLFBOOT's size, 256), BESIDE_MEDIA_MIB (RUDOLFMEDIA's, 128).
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
GPT=${BESIDE_GPT:-/usr/bin/rudolf-gpt}; EFI=${BESIDE_EFI:-/sys/firmware/efi}; BOOTIMG=${BESIDE_BOOTIMG:-/live/media/efi/efiboot.img}
MIN=${BESIDE_MIN_MIB:-16384}; BOOTM=${BESIDE_BOOT_MIB:-256}; MEDM=${BESIDE_MEDIA_MIB:-128}; MINW=$([ "$MIN" -ge 1024 ] && echo "$((MIN / 1024)) GB" || echo "$MIN MiB")
# (printf, never echo: a shell's echo turns \r in \EFI\rudolf\, or a backslash in a partition's name, into something else)
say() { printf '%s\n' "$*"; }
no() { say "$2"; say "Nothing was written."; exit "$1"; }
[ "$1" = --dry-run ] || { say "beside.sh only plans, and writes nothing: install.sh beside --dry-run DISK [--size GB] shows the plan, install.sh beside DISK [--size GB] installs."; exit 2; }
DEV=$2; SIZE=; [ "$3" = --size ] && { SIZE=$4; case "$SIZE" in ''|*[!0-9]*|0*) say "The size is a whole number of GB."; exit 2;; esac; set -- "$1" "$2"; }
[ -n "$DEV" ] && [ $# = 2 ] || { say "usage: install.sh beside --dry-run DISK [--size GB]"; exit 2; }
[ -b "$DEV" ] || [ -f "$DEV" ] || { say "No such disk: $DEV"; exit 2; }
# a size in sectors (of SS bytes), in words: 512 GB, 40.1 GB, 260 MiB
# (GB of 1024 MiB, as Windows' Disk Management counts them, and as the size is chosen in)
words() { awk -v s="$1" -v b="${2:-512}" 'BEGIN{x=s*b; if (x>=1073741824) printf "%.1f GB", x/1073741824; else printf "%d MiB", x/1048576}' | sed 's/\.0 GB/ GB/'; }
mib() { awk -v x="$1" 'BEGIN{if (x<1048576) printf "%d KB", (x+1023)/1024; else printf "%.1f MiB", x/1048576}' | sed 's/\.0 MiB/ MiB/'; }
kindw() { case "$1" in esp) say "EFI system partition";; msr) say "Microsoft reserved";; windows) say "Windows (NTFS)";; bitlocker) say "Windows, encrypted with BitLocker";;
	winrecovery) say "Windows recovery";; rudolfdata) say "Rudolf OS's data (RUDOLFDATA)";; linux) say "Linux";; swap) say "Linux swap";; fat) say "FAT data";;
	ntfs) say "NTFS data";; data) say "data";; *) say "another kind";; esac; }

say "Install beside the other systems on $DEV: a dry run (nothing is written)."
# the drive Rudolf OS runs from
MEDIA=${BESIDE_MEDIA:-$(cat /etc/rudolf/media 2>/dev/null)}
case "$MEDIA" in "") ;; "$DEV"|"$DEV"[0-9]*|"$DEV"p[0-9]*) no 29 "That is the drive Rudolf OS is running from. Choose the drive the other system is on.";; esac
# UEFI only: a computer started the old way (BIOS, or the firmware's CSM) has no EFI system partition to share
[ -d "$EFI" ] || no 20 "This computer started Rudolf OS the old way (BIOS, or the firmware's compatibility mode). Installing beside another system needs UEFI: turn compatibility mode (CSM) off in the firmware's setup, if the other system starts that way too."
SB=$(od -An -tu1 -j4 -N1 "$EFI"/efivars/SecureBoot-8be4df61-93ca-11d0-aa0d-00e098032b8c 2>/dev/null | tr -d ' ')

T=$("$GPT" list "$DEV" 1 2>&1); RC=$?
D=$(say "$T" | awk '$1=="disk"{print $4; exit}'); SS=$(say "$T" | awk '$1=="disk"{print $3; exit}'); NS=$(say "$T" | awk '$1=="disk"{print $2; exit}')
WHY=$(say "$T" | sed -n 's/^bad //p' | head -1)
[ -n "$D" ] || no 23 "The drive cannot be read: $(say "$T" | head -1)."
case "$D" in
	mbr) no 21 "This drive has an old (MBR) partition table. Installing beside another system needs a GPT drive and UEFI; Rudolf OS does not convert a table (a Windows installed this way starts the old way too).";;
	none) [ -n "$WHY" ] && no 23 "The drive's partition table cannot be trusted: $WHY. Nothing on it is changed; repair it with the other system's own tools first."
	      no 22 "This drive has no partition table: there is no other system on it. To put Rudolf OS on an empty drive, use Install here (it takes the whole drive).";;
esac
[ $RC = 0 ] && [ -z "$WHY" ] || no 23 "The drive's partition table cannot be trusted: ${WHY:-rudolf-gpt failed}. Nothing on it is changed; repair it with the other system's own tools first."
say "$T" | grep -q '^note hybrid-mbr' && no 24 "This drive has a hybrid MBR (old partitions named in the MBR beside the GPT, as Boot Camp and some tools make). Rewriting its table could leave the other system unable to start, so Rudolf OS does not install beside it."
say "Drive: $DEV, $(words "$NS" "$SS"), GPT, $SS-byte sectors."
say "Partitions (each left as it is):"
say "$T" | awk '$1=="part"' | while read -r _ n a b k nm; do say "  $n. $(kindw "$k"), $(words $((b - a + 1)) "$SS"), \"$(say "$nm" | tr _ ' ')\" (sectors $a-$b)"; done
R=$(say "$T" | awk '$1=="part" && $5=="rudolfdata"{print $2; exit}')
[ -z "$R" ] || no 28 "Rudolf OS is already on this drive (its RUDOLFDATA, partition $R). Update it, or remove it first; a second copy is not put beside it."
BL=$(say "$T" | awk '$1=="part" && $5=="bitlocker"{print $2}' | tr '\n' ' ' | sed 's/ $//')

# the EFI system partition: exactly one
NE=$(say "$T" | awk '$1=="part" && $5=="esp"' | wc -l)
[ "$NE" -ge 1 ] || no 25 "This drive has no EFI system partition, so its systems start some other way (from another drive, or the old way). Installing beside needs the drive's own EFI system partition."
[ "$NE" = 1 ] || no 25 "This drive has $NE EFI system partitions. Installing beside is made for a drive with one, so as not to guess which the firmware uses."
EP=$(say "$T" | awk '$1=="part" && $5=="esp"{print $2}'); ESZ=$(say "$T" | awk '$1=="part" && $5=="esp"{print $4 - $3 + 1}')

# the free area: the largest with room for RUDOLFBOOT, RUDOLFMEDIA and MIN MiB of RUDOLFDATA
NEEDM=$((MIN + BOOTM + MEDM)); NEEDW=$([ "$NEEDM" -ge 1024 ] && echo "$((NEEDM / 1024)) GB" || echo "$NEEDM MiB")
FREE=$(say "$T" | awk -v m="$NEEDM" '$1=="free" && $4>=m' | sort -k4,4nr -k2,2n | head -1)
if [ -z "$FREE" ]; then
	BIG=$(say "$T" | awk '$1=="free"' | sort -k4,4nr | head -1 | awk '{print $4}')
	HAVE="There is no free (unallocated) area of $NEEDW or more on this drive${BIG:+: the largest is $BIG MiB}. Rudolf OS never shrinks, moves or resizes a partition."
	if [ -n "$BL" ]; then no 27 "$HAVE Windows' partition ($BL) is encrypted with BitLocker: note its recovery key first (aka.ms/myrecoverykey), then make room in Windows (Disk Management > the Windows partition > Shrink Volume, which works with BitLocker on), and run this again."
	else no 27 "$HAVE Make room with the other system's own tools first (Windows: Disk Management > Shrink Volume; another Linux: its partition editor), and run this again."; fi
fi
set -- $FREE; FA=$2; FB=$3; FM=$4
say "Free area to use: $(words $((FB - FA + 1)) "$SS") (sectors $FA-$FB), the largest of $NEEDW or more$( [ "$(say "$T" | awk -v m="$NEEDM" '$1=="free" && $4>=m' | wc -l)" -gt 1 ] && say '; the others are left free')."

# the other system's EFI system partition: read (never written) for its folders, and for a Rudolf OS already in it
E=$("$GPT" esp "$DEV" "$EP" 2>&1) || no 26 "The EFI system partition (partition $EP) cannot be read: $(say "$E" | sed -n 's/^bad //p' | head -1). Nothing is changed."
set -- $(say "$E" | awk '$1=="fat"{print $2, $3, $4, $5}'); FT=$1; CB=$2; FC=$4
[ -n "$FC" ] || no 26 "The EFI system partition (partition $EP) cannot be read."
DIRS=$(say "$E" | sed -n 's/^efi //p')
say "$DIRS" | grep -qix rudolf && no 28 "The EFI system partition already has a folder \\EFI\\rudolf\\ (an earlier Rudolf OS, or another system's). It is left as it is; nothing is put beside it."
say "The other system's EFI system partition: partition $EP, $FT, $(words "$ESZ" "$SS"). $( [ -n "$DIRS" ] && printf 'Its folders in \\EFI\\: %s. ' "$(say "$DIRS" | tr '\n' ',' | sed 's/,$//; s/,/, /g')")Read only: Rudolf OS writes nothing in it."
# this Rudolf OS's start-up files, from its own start-up image (read like the drive: rudolf-gpt, nothing mounted), which goes
# into RUDOLFBOOT whole
B=$("$GPT" fat "$BOOTIMG" 2>&1) || no 30 "This Rudolf OS's own start-up files cannot be read ($BOOTIMG)."
sz() { say "$B" | awk -v p="$1" '$1=="file" && tolower($3)==tolower(p){print $2; f=1} END{if(!f) print ""}'; }
LIST=; MISS=
for m in EFI/BOOT/BOOTX64.EFI:shimx64.efi EFI/BOOT/mmx64.efi:mmx64.efi EFI/BOOT/grubx64.efi:grubx64.efi EFI/rudolf/rudolf.efi:rudolf.efi EFI/rudolf/recovery.efi:recovery.efi EFI/rudolf/rudolf.cer:rudolf.cer; do
	s=$(sz "${m%%:*}"); [ -n "$s" ] || { MISS="$MISS ${m%%:*}"; continue; }
	LIST="$LIST${LIST:+, }${m#*:} ($(mib "$s"))"
done
[ -z "$MISS" ] || no 30 "This Rudolf OS's start-up image lacks$MISS."
IMGB=$(wc -c < "$BOOTIMG" | tr -d ' ')
[ "$IMGB" -le $((BOOTM * 1048576)) ] || no 30 "This Rudolf OS's start-up image ($(mib "$IMGB")) is larger than RUDOLFBOOT ($BOOTM MiB)."
say "Rudolf OS's start-up files: $(mib "$IMGB"), into RUDOLFBOOT ($BOOTM MiB), as on the USB stick."

PN=$(say "$T" | awk '$1=="part"{u[$2]=1} END{n=0; for (i=1; i<=128; i++) if (!u[i]) {printf "%s%d", n ? " " : "", i; if (++n == 3) exit}}')
set -- $PN; [ $# = 3 ] || no 31 "The partition table has fewer than three free entries for Rudolf OS's partitions (all 128 but $# are used)."
P1=$1; P2=$2; P3=$3; AL=$((1048576 / SS)); BA=$FA; BB=$((FA + BOOTM * AL - 1)); MA=$((BB + 1)); MB=$((MA + MEDM * AL - 1)); DA=$((MB + 1)); DB=$FB
# the size of RUDOLFDATA: the person's, from MIN to the whole free area after RUDOLFBOOT and RUDOLFMEDIA (in whole GB: 1024 MiB)
MAXG=$(( (FB - DA + 1) / AL / 1024 )); MAXW="$MAXG GB"; [ "$MAXG" -gt 0 ] || MAXW="$(( (FB - DA + 1) / AL )) MiB"
if [ -n "$SIZE" ]; then
	[ $((SIZE * 1024)) -ge "$MIN" ] && [ "$SIZE" -le "$MAXG" ] || no 32 "Rudolf OS can take from $MINW to $MAXW of this free area; $SIZE GB is not in that range."
	DB=$((DA + SIZE * 1024 * AL - 1))
fi
if [ -n "$SIZE" ]; then say "Rudolf OS can take from $MINW to $MAXW of it; it takes $SIZE GB, and the rest ($(words $((FB - DB)) "$SS")) stays free right after it, so Rudolf OS can grow into it later."
else say "Rudolf OS can take from $MINW to $MAXW of it; it takes all of it (--size GB leaves the rest free right after it, to grow into later)."; fi
NEVER=$(say "$DIRS" | sed '/^$/d; s/.*/\\EFI\\&\\/' | tr '\n' ',' | sed 's/,$//; s/,/, /g')
say "What would be written (and nothing else):"
say "  1. A new partition $P1, \"RUDOLFBOOT\" (EFI system partition, FAT, $BOOTM MiB), sectors $BA-$BB: this Rudolf OS's start-up image, as on the USB stick ($LIST, and the menu's own settings)."
say "  2. A new partition $P2, \"RUDOLFMEDIA\" ($MEDM MiB), sectors $MA-$MB: this Rudolf OS's boot image (boot files only), as on the USB stick."
say "  3. A new partition $P3, \"RUDOLFDATA\" (Linux file system, ext4), sectors $DA-$DB ($(words $((DB - DA + 1)) "$SS")): Rudolf OS's system, its updates and your files. All three inside the free area, nothing outside it."
say "  4. The partition table: those three new entries, in both of its copies (the drive's start and end). Every other entry stays exactly as it is."
say "  5. A firmware boot entry \"Rudolf OS\" for \\EFI\\BOOT\\BOOTX64.EFI on partition $P1, first in the start-up order; every other system's entry is kept, and each can still be chosen at start-up and from the firmware's boot menu."
say "Never written: any other partition, the EFI system partition $EP included${NEVER:+ ($NEVER)}, and the firmware's Secure Boot keys (nothing is enrolled for another system)."
say "Rudolf OS's menu lists Rudolf OS only: the other system is started from Settings > Restart into, the Power dialog's list, or the firmware's boot menu."
case "$SB" in 1) say "Secure Boot is on, and stays on for every system: Rudolf OS starts through shim, as from the USB stick.";; 0) say "Secure Boot is off; installing beside changes nothing about it.";; esac
[ -z "$BL" ] || say "BitLocker: Windows may ask for its recovery key once after the start-up order changes. Note it before a real install (aka.ms/myrecoverykey)."
say "Before a real install: back up the other system, and in Windows turn off Fast Startup (Control Panel > Power Options > Choose what the power buttons do)."
say "part $P1 $BA $BB esp RUDOLFBOOT"; say "part $P2 $MA $MB linux RUDOLFMEDIA"; say "part $P3 $DA $DB linux RUDOLFDATA"
say "table $(say "$T" | awk '$1=="table"{print $2 ":" $3; exit}')"
say "The plan can be done. Nothing was written."
exit 0
