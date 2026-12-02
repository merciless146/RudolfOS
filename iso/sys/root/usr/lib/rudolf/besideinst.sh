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
# Exit: 0 installed; 2 usage; 14 power; 15 no RUDOLFDATA to download into; 16 the release could not be had or was refused;
# 4 the drive in use; 20-32 the plan's refusals; 40-48 a step that failed (the drive put back as it was, or said if not).
# Tests: BESIDE_LIB, BESIDE_GPTADD, BESIDE_RUDOLFD, BESIDE_FETCH (stick-fetch URL DIR), BESIDE_RECFETCH, BESIDE_VERIFY
# (bootfiles.sh verify IMAGE), BESIDE_SDL, BESIDE_URL,
# BESIDE_MNT, BESIDE_MKFAT, RUDOLF_PSU, BF_FORCE_POWER, BESIDE_NOEFI (no firmware entry).
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
LIB=${BESIDE_LIB:-/usr/lib/rudolf}; GPTADD=${BESIDE_GPTADD:-/usr/bin/rudolf-gptadd}; RD=${BESIDE_RUDOLFD:-rudolfd}
SDL=${BESIDE_SDL:-/persist/os/stickdl}; MNT=${BESIDE_MNT:-/mnt/beside}
say() { printf '%s\n' "$*"; }
DEV=$1; SIZE=; [ "$2" = --size ] && SIZE=$3
[ -n "$DEV" ] && { [ $# = 1 ] || { [ $# = 3 ] && [ -n "$SIZE" ]; }; } || { say "usage: install.sh beside DISK [--size GB]"; exit 2; }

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
rmparts() {   # (Rudolf OS's three out again: only they can be, by name)
	for _m in b d n i; do mountpoint -q "$MNT/$_m" 2>/dev/null && umount "$MNT/$_m" 2>/dev/null; done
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
mke2fs -q -F -t ext4 -O encrypt -L RUDOLFDATA -m 1 "$PD" || fail "RUDOLFDATA could not be made." 44   # (ready for data encryption, as Install here)
mount -t ext4 "$PD" "$MNT/d" || fail "RUDOLFDATA cannot be opened." 44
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
# (1.6.4 Part 9: RUDOLFDATA's own GPT partition GUID, so that growing it, and later encrypting it, act on this partition alone,
#  never on another drive's RUDOLFDATA: rudolf-gptadd --grow --guid, the encryption helper)
say "$G" | awk -v n="$P3" '$1=="added" && $2==n {print $6}' > "$MNT/d/etc/rudolfdata.guid"
[ "$(wc -c < "$MNT/d/etc/rudolfdata.guid")" = 37 ] || fail "RUDOLFDATA's partition GUID could not be recorded." 44
sync; umount "$MNT/d" || fail "RUDOLFDATA could not be closed." 44

# ---- 8. the firmware entry
if [ -z "$BESIDE_NOEFI" ] && [ -d /sys/firmware/efi/efivars ]; then
	say "The firmware's entry for Rudolf OS ..."
	E=$("$RD" --boot-entry beside "$PD" 2>&1) || fail "The firmware's entry could not be made: $(say "$E" | tail -1)" 45
	say "$E" | grep -E '^Boot[0-9A-F]{4} ' | head -3
fi
[ -n "$BUSY" ] && rm -f "$BUSY"
rudolfd --health disk "Rudolf OS was installed beside the other systems on $DEV (partitions $P1, $P2, $P3); nothing of theirs was written" 2>/dev/null
say "Rudolf OS is installed beside the other systems on $DEV. Remove the USB stick and restart: Rudolf OS starts first; Windows and any other system stay in the firmware's boot menu and in Settings > Restart into."
exit 0
