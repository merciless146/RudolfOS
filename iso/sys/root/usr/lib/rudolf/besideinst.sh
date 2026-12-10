#!/bin/sh
# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 12, item 3; the owner, 2026-11-29: option B, and 2026-12-01: "Implement", with
# the size chosen): install Rudolf OS beside the other systems on a GPT drive, in its free area, writing nothing of theirs.
# GPL-2.0-or-later.
#   install.sh beside DISK [--size GB]
# In order, each step checked, and nothing of the drive written before step 4:
#  1. the plan (beside.sh --dry-run): the drive read again now, every refusal of the plan stands; the power is checked;
#  2. the release: the newest one at this computer's update address, its signed release list, its layers and its own boot
#     image (boot.iso), downloaded and checked as Make a USB stick does (rudolf-update stick-fetch), with the official
#     recovery system beside it (Recovery mode always starts the official newest stable release); its boot image's start-up
#     files signed as they must be (bootfiles.sh verify). So the new drive's start-up files and its system are one release's
#     (no handover at its start: the Dell, 2026-11-30);
#  3. the drive: nothing on it in use;
#  4. the table: Rudolf OS's three partitions added (rudolf-gptadd, only if the table is exactly the plan's), the kernel told;
#  5. RUDOLFBOOT: a FAT file system of its own, the boot image's start-up files copied in and read back;
#  6. RUDOLFMEDIA: the boot image written whole and read back;
#  7. RUDOLFDATA: ext4 (ready for encryption, as Install here makes it), the release's system copied in and checked, with the
#     official recovery system;
#  8. the firmware entry "Rudolf OS" for RUDOLFBOOT, first in the start-up order (rudolfd --boot-entry beside).
# A step after 4 that fails takes Rudolf OS's three partitions out again (rudolf-gptadd --remove: only entries named
# RUDOLFBOOT, RUDOLFMEDIA or RUDOLFDATA can be), so the drive is as it was. The other system's partitions, its EFI system
# partition and the firmware's Secure Boot keys are never written.
# 1.6.4 (docs/plan-1.6.4.md Part 5, item 3; Part 4's choice, extended): install.sh beside --encrypt DISK [--size GB], the
# passphrase on standard input (its first line; at least 8 characters; never an argument): RUDOLFDATA alone made a LUKS2
# volume by the one encryption helper (drives-home crypt-make, as Install here's: the passphrase in keyslot 0, a recovery key
# it makes in keyslot 1), RUDOLFDATA's own GPT partition GUID its record (/run/rudolf/install/rudolfdata.guid, so the helper
# encrypts that partition and no other), the file system made and filled inside it (crypt-open-new). RUDOLFBOOT stays
# unencrypted, as it must (the firmware reads it before anything is unlocked: only signed files and the public certificate),
# and so does RUDOLFMEDIA (the signed boot image). The other system's partitions are never read to do it. The recovery key is
# never in this script's output or on any drive: /run/rudolf/install/recovery-key (memory only, root's), for the installer's
# last page to show and have typed back once (drives-home crypt-test-recovery PART). The start-up opens it as Install here's
# (luks_of looks at every partition of the drive). Off by default: without --encrypt, exactly the install above.
# Exit: 0 installed; 2 usage; 14 power; 15 no RUDOLFDATA to download into; 16 the release could not be had or was refused;
# 4 the drive in use; 20-32 the plan's refusals; 40-48 a step that failed (46: the encryption) (the drive put back as it was, or said if not).
# Tests: BESIDE_LIB, BESIDE_GPTADD, BESIDE_RUDOLFD, BESIDE_FETCH (stick-fetch URL DIR), BESIDE_RECFETCH, BESIDE_VERIFY
# (bootfiles.sh verify IMAGE), BESIDE_SDL, BESIDE_URL,
# BESIDE_MNT, BESIDE_MKFAT, RUDOLF_PSU, BF_FORCE_POWER, BESIDE_NOEFI (no firmware entry).
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
LIB=${BESIDE_LIB:-/usr/lib/rudolf}; GPTADD=${BESIDE_GPTADD:-/usr/bin/rudolf-gptadd}; RD=${BESIDE_RUDOLFD:-rudolfd}
SDL=${BESIDE_SDL:-/persist/os/stickdl}; MNT=${BESIDE_MNT:-/mnt/beside}
say() { printf '%s\n' "$*"; }
ENC=; PASS=
if [ "$1" = --encrypt ]; then
	ENC=1; shift
	IFS= read -r PASS || true; exec 0</dev/null
	PASS=$(printf '%s' "$PASS" | tr -d '\r')
	[ ${#PASS} -ge 8 ] || { PASS=; say "The passphrase is too short: at least 8 characters. Nothing was written."; exit 2; }
	CRYPT=${RUDOLF_CRYPT:-/usr/lib/rudolf/root/drives-home}
	[ -x "$CRYPT" ] && command -v cryptsetup >/dev/null 2>&1 || { PASS=; say "This Rudolf OS cannot encrypt a drive (its encryption tools are missing). Nothing was written."; exit 2; }
fi
DEV=$1; SIZE=; [ "$2" = --size ] && SIZE=$3
[ -n "$DEV" ] && { [ $# = 1 ] || { [ $# = 3 ] && [ -n "$SIZE" ]; }; } || { PASS=; say "usage: install.sh beside [--encrypt] DISK [--size GB]"; exit 2; }
# (every exit from here on forgets the passphrase; the shell's memory is all it was ever in)
trap 'PASS=' EXIT

# ---- 1. the plan, again, now
PLAN=$(sh "$LIB/beside.sh" --dry-run "$DEV" ${SIZE:+--size "$SIZE"} 2>&1); RC=$?
[ $RC = 0 ] || { say "$PLAN"; exit $RC; }
pl() { say "$PLAN" | awk -v n="$1" '$1=="part" && $6==n {print $2, $3, $4}'; }
set -- $(pl RUDOLFBOOT); P1=$1; BA=$2; BB=$3
set -- $(pl RUDOLFMEDIA); P2=$1; MA=$2; MB=$3
set -- $(pl RUDOLFDATA); P3=$1; DA=$2; DB=$3
TBL=$(say "$PLAN" | awk '$1=="table"{print $2}')
[ -n "$P1" ] && [ -n "$P2" ] && [ -n "$P3" ] && [ -n "$TBL" ] || { say "$PLAN"; say "The plan could not be read. Nothing was written."; exit 2; }
say "$PLAN" | sed '/^part /d; /^table /d; /^The plan can be done/d; /^Install beside the other systems on .*: a dry run/d'
power_ok() { [ -n "$BF_FORCE_POWER" ] && return 0; _bat=0
	for _p in ${RUDOLF_PSU:-/sys/class/power_supply}/*; do [ -e "$_p/type" ] || continue
		case "$(cat "$_p/type")" in Mains|USB|USB_C|USB_PD) [ "$(cat "$_p/online" 2>/dev/null)" = 1 ] && return 0;;
		Battery) _bat=1; [ "$(cat "$_p/capacity" 2>/dev/null || echo 0)" -gt 50 ] && return 0;; esac; done
	[ $_bat = 0 ]; }
power_ok || { say "Connect the computer to power first (or charge it above 50 %): installing takes several minutes, and its start-up files must not be cut off half written. Nothing was written."; exit 14; }

# ---- 2. the release (downloaded and checked before anything of the drive is written)
[ -n "$BESIDE_SDL" ] || mountpoint -q /persist || { say "Installing beside another system downloads the release first, into this Rudolf OS's files (RUDOLFDATA): start from a Rudolf OS USB stick that keeps its files (Make a USB stick does), or from an installed Rudolf OS. Nothing was written."; exit 15; }
URL=${BESIDE_URL:-$(sed -n 's/^url=//p' /persist/os/update.conf 2>/dev/null)}; [ -n "$URL" ] || URL=$(cat /etc/rudolf/update-url 2>/dev/null)
[ -n "$URL" ] || { say "No update address is set, so there is no release to install. Nothing was written."; exit 16; }
[ "$(cat "$SDL/source" 2>/dev/null)" = "$URL" ] || rm -rf "$SDL"
mkdir -p "$SDL"; say "Getting the newest Rudolf OS from $URL (its signed release list, its system and its own boot image) ..."
OUT=$(${BESIDE_FETCH:-rudolf-update stick-fetch} "$URL" "$SDL" 2>&1) || { say "$OUT" | grep -v '^{'; say "It could not be downloaded or was refused (above). Connect to the internet and try again. Nothing was written."; exit 16; }
say "$OUT" | grep -v '^{'
case "$(say "$OUT" | tail -1)" in *'"key":"other"'*) say "This is another build of Rudolf OS: it gets its updates from $URL.";; esac
IMG=$SDL/boot.iso; SYS=$SDL/os/system
[ -s "$IMG" ] && [ -e "$SYS/a/complete" ] || { say "The release downloaded is not whole. Nothing was written."; exit 16; }
V=$(${BESIDE_VERIFY:-$LIB/bootfiles.sh verify} "$IMG" 2>&1) || { say "Its boot image was refused: $(say "$V" | tail -1). Nothing was written."; exit 16; }
say "Its boot image is signed as it must be."
SS=$(say "$PLAN" | sed -n 's/^Drive: .*, GPT, \([0-9]*\)-byte sectors\.$/\1/p'); SS=${SS:-512}
IB=$(wc -c < "$IMG" | tr -d ' '); [ "$IB" -le $(( (MB - MA + 1) * SS )) ] || { say "This release's boot image ($((IB / 1048576)) MiB) is larger than RUDOLFMEDIA. Nothing was written."; exit 16; }
say "The official recovery system ..."
RU_SYSD=$SYS RU_RECOVERY_SEED=/persist/os/system/r RU_NOAUTOFETCH=1 ${BESIDE_RECFETCH:-rudolf-update recovery-fetch} >/dev/null 2>&1 \
	|| say "Warning: the official recovery system could not be had (no internet?): Recovery mode on the new installation has none until it is online."

# ---- 3. the drive: nothing on it in use
N=${DEV##*/}
if [ -b "$DEV" ]; then
	BUSY=/run/rudolf/busy/$N; mkdir -p /run/rudolf/busy 2>/dev/null; : > "$BUSY" 2>/dev/null
	/usr/lib/rudolf/devplug release "$N" 2>/dev/null || true
	grep -qE "^${DEV}p?[0-9]* " /proc/mounts && { rm -f "$BUSY"; say "$DEV is in use (a partition on it is open, at $(grep -E "^${DEV}p?[0-9]* " /proc/mounts | awk '{print $2}' | head -1)). Close File Explorer and any app using the other system's files, then try again. Nothing was written."; exit 4; }
fi

# ---- 4. the table
pn() { case "$DEV" in *[0-9]) echo "${DEV}p$1";; *) echo "${DEV}$1";; esac; }
say "Adding Rudolf OS's three partitions to the partition table ..."
G=$("$GPTADD" "$DEV" --expect "$TBL" --add "$BA:$BB:esp:RUDOLFBOOT" --add "$MA:$MB:linux:RUDOLFMEDIA" --add "$DA:$DB:linux:RUDOLFDATA" 2>&1); RC=$?
if [ $RC != 0 ]; then say "$G"; [ $RC = 5 ] && exit 48; say "Nothing was written."; exit 40; fi
NT=$(say "$G" | awk '$1=="table"{print $2 ":" $3}')
say "$G" | awk '$1=="added"' | while read -r _ n a b k g; do say "  partition $n: sectors $a-$b ($k), $g"; done
# the kernel told of Rudolf OS's three partitions only (added, or taken out), never of the other system's
kpart() { [ -b "$DEV" ] || return 0; _ok=1; for _n in $P1 $P2 $P3; do partx "$1" --nr "$_n" "$DEV" 2>/dev/null || _ok=; done; [ -n "$_ok" ] || blockdev --rereadpt "$DEV" 2>/dev/null; mdev -s 2>/dev/null; return 0; }
# (1.6.4 Part 5, item 3: the new encrypted RUDOLFDATA's mapping, closed before its partition can be taken out)
enc_close() { [ -n "$ENC" ] && [ -n "$PD" ] && "$CRYPT" crypt-close "${PD##*/}" >/dev/null 2>&1; return 0; }
rmparts() {   # (Rudolf OS's three out again: only they can be, by name)
	for _m in b d n i; do mountpoint -q "$MNT/$_m" 2>/dev/null && umount "$MNT/$_m" 2>/dev/null; done
	enc_close
	_t=$(${BESIDE_GPT:-/usr/bin/rudolf-gpt} list "$DEV" 1 2>/dev/null | awk '$1=="table"{print $2 ":" $3}'); [ -n "$_t" ] || _t=$NT
	"$GPTADD" "$DEV" --expect "$_t" --remove "$P1" --remove "$P2" --remove "$P3" >/dev/null 2>&1 && { kpart -d; return 0; }
	return 1; }
fail() { say "$1"
	if rmparts; then say "Rudolf OS's partitions were taken out again: the drive is as it was, and the other system's partitions were never written."
	else say "Rudolf OS's partitions ($P1, $P2, $P3) could not be taken out again: the other system's partitions were never written, but use Settings > Update and recovery > Remove Rudolf OS from this drive before anything else."; fi
	exit "$2"; }
if [ -b "$DEV" ]; then
	kpart -a
	_i=0; while [ $_i -lt 20 ] && { [ ! -b "$(pn $P1)" ] || [ ! -b "$(pn $P2)" ] || [ ! -b "$(pn $P3)" ]; }; do _i=$((_i + 1)); timeout 1 tail -f /dev/null 2>/dev/null || sleep 1; mdev -s 2>/dev/null; done
	[ -b "$(pn $P3)" ] || fail "The new partitions did not appear." 41
fi
PB=$(pn $P1); PM=$(pn $P2); PD=$(pn $P3)

# ---- 5. RUDOLFBOOT: the boot image's start-up files
mkdir -p "$MNT/i" "$MNT/n" "$MNT/b" "$MNT/d"
say "RUDOLFBOOT: its start-up files ..."
${BESIDE_MKFAT:-mkfs.vfat} -F 32 -n RUDOLFBOOT "$PB" >/dev/null 2>&1 || fail "RUDOLFBOOT could not be formatted." 42
{ mount -t iso9660 -o ro,loop "$IMG" "$MNT/i" && mount -t vfat -o ro,loop "$MNT/i/efi/efiboot.img" "$MNT/n"; } 2>/dev/null || fail "The boot image's start-up files cannot be read." 42
mount -t vfat -o rw,flush "$PB" "$MNT/b" 2>/dev/null || fail "RUDOLFBOOT cannot be opened." 42
cp -r "$MNT/n/." "$MNT/b/" && sync || fail "The start-up files could not be written into RUDOLFBOOT." 42
umount "$MNT/b"; echo 3 > /proc/sys/vm/drop_caches 2>/dev/null
mount -t vfat -o ro "$PB" "$MNT/b" 2>/dev/null && diff -r "$MNT/n" "$MNT/b" >/dev/null 2>&1 || fail "RUDOLFBOOT's start-up files did not read back as written." 42
[ -s "$MNT/b/EFI/BOOT/BOOTX64.EFI" ] && [ -s "$MNT/b/EFI/rudolf/rudolf.efi" ] && [ -s "$MNT/b/EFI/rudolf/recovery.efi" ] || fail "RUDOLFBOOT lacks a start-up file." 42
umount "$MNT/b" "$MNT/n" "$MNT/i"

# ---- 6. RUDOLFMEDIA: the boot image, whole
say "RUDOLFMEDIA: the boot image ..."
dd if="$IMG" of="$PM" bs=1M conv=fsync 2>/dev/null || fail "The boot image could not be written into RUDOLFMEDIA." 43
sync; blockdev --flushbufs "$PM" 2>/dev/null; echo 3 > /proc/sys/vm/drop_caches 2>/dev/null
[ "$(head -c "$IB" "$PM" | sha256sum | cut -c1-64)" = "$(sha256sum "$IMG" | cut -c1-64)" ] || fail "The boot image in RUDOLFMEDIA did not read back as written." 43

# ---- 7. RUDOLFDATA: the system
say "RUDOLFDATA: $(say "$PLAN" | sed -n 's/.*"RUDOLFDATA" (Linux file system, ext4), sectors [0-9-]* (\([^)]*\)).*/\1/p') ..."
# (1.6.4 Part 9: RUDOLFDATA's own GPT partition GUID, so that growing it, and encrypting it, act on this partition alone,
#  never on another drive's RUDOLFDATA: rudolf-gptadd --grow --guid, the encryption helper)
G3=$(say "$G" | awk -v n="$P3" '$1=="added" && $2==n {print $6}')
[ ${#G3} = 36 ] || fail "RUDOLFDATA's partition GUID could not be read from the table just written." 44
FSD=$PD
if [ -n "$ENC" ]; then
	# (1.6.4 Part 5, item 3: the helper encrypts only the partition this record names, checked against the drive's own table)
	say "Encrypting RUDOLFDATA (LUKS2) ..."
	mkdir -p /run/rudolf/install && chmod 700 /run/rudolf/install && say "$G3" > /run/rudolf/install/rudolfdata.guid || fail "The installer's record of RUDOLFDATA could not be written." 46
	rm -f /run/rudolf/install/recovery-key
	_o=$(printf '%s\n' "$PASS" | "$CRYPT" crypt-make "${PD##*/}" 2>/dev/null) && _r=0 || _r=$?
	_rk=$(say "$_o" | sed -n 's/^recovery //p')
	[ $_r = 0 ] && [ -n "$_rk" ] || { _rk=; PASS=; fail "RUDOLFDATA could not be encrypted ($(say "$_o" | grep -v '^recovery ' | tail -1))." 46; }
	( umask 077; say "$_rk" > /run/rudolf/install/recovery-key ); _rk=; _o=
	_o=$(printf '%s\n' "$PASS" | "$CRYPT" crypt-open-new "${PD##*/}" 2>/dev/null) && _r=0 || _r=$?; PASS=
	[ $_r = 0 ] && [ -b "/dev/mapper/rdnew-${PD##*/}" ] || fail "The new encrypted RUDOLFDATA could not be opened ($_o)." 46
	FSD=/dev/mapper/rdnew-${PD##*/}
	say "Encrypted. A recovery key was made: it is shown once on the next page, to be written down and kept off this computer."
fi
mke2fs -q -F -t ext4 -O encrypt -L RUDOLFDATA -m 1 "$FSD" || fail "RUDOLFDATA could not be made." 44   # (ready for data encryption, as Install here)
mount -t ext4 "$FSD" "$MNT/d" || fail "RUDOLFDATA cannot be opened." 44
mkdir -p "$MNT/d/home/rudolf" "$MNT/d/os" "$MNT/d/etc"; chown 1000:1000 "$MNT/d/home/rudolf" 2>/dev/null
say "Copying the system ($(du -sm "$SYS" | cut -f1) MiB) ..."
cp -a "$SYS" "$MNT/d/os/" || fail "The system could not be copied: the drive may be failing." 44
[ -s "$SDL/os/update.conf" ] && cp "$SDL/os/update.conf" "$MNT/d/os/"
. "$LIB/oscopy.sh"
say "Checking the installed system ..."
R=0; os_check "$MNT/d" 1 "$SDL/os" || R=$?; [ $R = 0 ] || fail "The installed system did not check (above)." 44
# (as Install here: the native desktop by default, chosen again from the hardware at the first start)
[ -x /usr/bin/rudolf-native ] && [ -x /opt/chromium/chrome ] && { echo native > "$MNT/d/etc/rudolf-desktop-engine"; echo 1 > "$MNT/d/etc/rudolf-native-offered"; }
echo 1 > "$MNT/d/etc/rudolf-engine-default"
echo "installed beside another system $(date)" > "$MNT/d/etc/installed"
# (the running system's record of its own RUDOLFDATA: this GUID, encrypted or not; the helper's crypt-resize, crypt-passphrase
#  and crypt-test-recovery find the partition under /persist's mapping and check it against this record and the drive's table)
say "$G3" > "$MNT/d/etc/rudolfdata.guid"
[ "$(wc -c < "$MNT/d/etc/rudolfdata.guid")" = 37 ] || fail "RUDOLFDATA's partition GUID could not be recorded." 44
sync; umount "$MNT/d" || fail "RUDOLFDATA could not be closed." 44
if [ -n "$ENC" ]; then enc_close; [ -b "/dev/mapper/rdnew-${PD##*/}" ] && fail "The new encrypted RUDOLFDATA could not be closed." 46; fi

# ---- 8. the firmware entry
if [ -z "$BESIDE_NOEFI" ] && [ -d /sys/firmware/efi/efivars ]; then
	say "The firmware's entry for Rudolf OS ..."
	E=$("$RD" --boot-entry beside "$PD" 2>&1) || fail "The firmware's entry could not be made: $(say "$E" | tail -1)" 45
	say "$E" | grep -E '^Boot[0-9A-F]{4} ' | head -3
fi
[ -n "$BUSY" ] && rm -f "$BUSY"
rudolfd --health disk "Rudolf OS was installed beside the other systems on $DEV (partitions $P1, $P2, $P3${ENC:+, RUDOLFDATA encrypted}); nothing of theirs was written" 2>/dev/null
[ -n "$ENC" ] && say "RUDOLFDATA (partition $P3) is encrypted: its passphrase is asked for at each start. RUDOLFBOOT keeps only signed start-up files, unencrypted, as the firmware needs them."
say "Rudolf OS is installed beside the other systems on $DEV. Remove the USB stick and restart: Rudolf OS starts first; Windows and any other system stay in the firmware's boot menu and in Settings > Restart into."
exit 0
