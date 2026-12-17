#!/bin/sh
# Install Rudolf OS onto a whole disk. Everything on that disk is erased.
# Layout: the Rudolf OS image (boots on BIOS and UEFI) followed by an ext4
# partition labelled RUDOLFDATA that keeps your files, settings and updates.
# 1.6.3 (docs/plan-1.6.3.md Part 12, item 3): install.sh beside --dry-run DISK, the plan of an install beside the drive's
# other systems (beside.sh): it writes nothing, and the whole-disk install below is not reached
# (1.6.3, 2026-12-01: and install.sh beside DISK [--size GB], the install itself: besideinst.sh, which runs the plan again first)
# (and install.sh beside --remove DISK --yes: Rudolf OS taken out of a drive it was installed on beside others, besiderm.sh)
[ "$1" = beside ] && { shift; [ "$1" = --dry-run ] && exec ${RUDOLF_LIB:-/usr/lib/rudolf}/beside.sh "$@"; [ "$1" = --remove ] && { shift; exec ${RUDOLF_LIB:-/usr/lib/rudolf}/besiderm.sh "$@"; }; exec ${RUDOLF_LIB:-/usr/lib/rudolf}/besideinst.sh "$@"; }
set -e
. ${RUDOLF_LIB:-/usr/lib/rudolf}/oscopy.sh
#   install.sh DISK [IMAGE]   IMAGE (1.2.4): a downloaded rudolf-os-*.iso to install instead of the running
#                             drive's own image, so an older stick can install a newer, Secure Boot ready system
# 1.6.4 (docs/plan-1.6.4.md Part 4, items 1 to 3): install.sh --encrypt DISK [IMAGE], the passphrase on standard input (its
# first line; at least 8 characters; never in an argument): RUDOLFDATA, all of it -- the system slots, the saved data, the
# logs -- in a LUKS2 volume (the one encryption helper, drives-home crypt-make: the passphrase in keyslot 0, a recovery key it
# makes in keyslot 1); the disc image in front of it (signed, not secret) and its EFI system partition as before. The start-up
# opens it (rudolf-unlock). The recovery key is never written to this script's output or to any drive: it goes to
# /run/rudolf/install/recovery-key (memory only, root's), for the installer's last page to show once and have typed back once
# (drives-home crypt-test-recovery PART), then remove. Off by default: without --encrypt, exactly today's install.
ENC=""; PASS=""
if [ "$1" = --encrypt ]; then
	ENC=1; shift
	IFS= read -r PASS || true; exec 0</dev/null
	PASS=$(printf '%s' "$PASS" | tr -d '\r')
	[ -n "$MKSTICK" ] && { PASS=; echo "Make a USB stick does not encrypt the stick. Nothing was changed."; exit 2; }
	[ ${#PASS} -ge 8 ] || { PASS=; echo "The passphrase is too short: at least 8 characters. Nothing was changed."; exit 2; }
	CRYPT=${RUDOLF_CRYPT:-/usr/lib/rudolf/root/drives-home}
	[ -x "$CRYPT" ] && command -v cryptsetup >/dev/null 2>&1 || { PASS=; echo "This Rudolf OS cannot encrypt a drive (its encryption tools are missing). Nothing was changed."; exit 2; }
fi
DEV="$1"
[ -b "$DEV" ] || { echo "No such disk: $DEV"; exit 2; }
MEDIA=$(cat ${RUDOLF_ETC:-/etc/rudolf}/media 2>/dev/null)
case "$MEDIA" in "$DEV"|"$DEV"[0-9]*|"$DEV"p[0-9]*) echo "That is the drive Rudolf OS is running from. Choose another disk (or use Settings > Storage and backup > Keep files on this drive)."; exit 3;; esac
SRC=$MEDIA
if [ -n "$2" ]; then
	SRC=$2
	# (1.5.7: or, for Make a stick, the installed system's own boot image it downloaded and checked: os_bootimg)
	STICKBOOT=0; case "$SRC" in /persist/os/bootimg/boot-[0-9]*.iso) [ "$MKSTICK" = 1 ] && STICKBOOT=1;; esac
	# (1.6.0, Part 16: the update address's release, downloaded and checked by rudolf-update stick-fetch: its boot image is
	#  checked with the keys of its own system, which may be another build's)
	VKEYS=; case "$SRC" in /persist/os/stickdl/boot.iso) [ "$MKSTICK" = 1 ] && [ -s /persist/os/stickdl/keys ] && { STICKBOOT=1; VKEYS=/persist/os/stickdl/keys; };; esac
	case "$SRC" in *..*) echo "Bad file name."; exit 7;; /home/rudolf/*.iso|/home/rudolf/*.ISO) ;; *) [ $STICKBOOT = 1 ] || { echo "The image must be a .iso file in your home folder."; exit 7; };; esac
	# a disc image downloaded in parts (1.2.7): joined first, into the same name (joinparts.sh)
	[ -f "$SRC" ] || /usr/lib/rudolf/joinparts.sh "$SRC" || exit 7
	[ -f "$SRC" ] || { echo "No such file: $SRC"; exit 7; }
	# only a Rudolf OS disc image whose release list is signed with a key this Rudolf OS trusts
	# (1.2.7: "|| true": with set -e, umount of a folder with nothing mounted ended the install without a word)
	mkdir -p /mnt/instsrc; umount /mnt/instsrc 2>/dev/null || true
	mount -t iso9660 -o ro,loop "$SRC" /mnt/instsrc || { echo "That file is not a disc image."; exit 7; }
	OK=1; [ -e /mnt/instsrc/rudolf/id ] || OK=0
	# 1.2.8: a boot image has no system of its own: it only replaces the boot files of an installed drive
	[ -e /mnt/instsrc/rudolf/bootonly ] && [ $STICKBOOT = 0 ] && { umount /mnt/instsrc; echo "That is a boot image (boot files only, no system). To install Rudolf OS choose a whole disc image; a boot image is for Replace the boot files only."; exit 7; }
	if [ -n "$VKEYS" ]; then V=$(RU_KEYS=$VKEYS rudolf-update verify-manifest /mnt/instsrc/rudolf/manifest.txt /mnt/instsrc/rudolf/manifest.sig 2>&1) || OK=0
	else V=$(rudolf-update verify-manifest /mnt/instsrc/rudolf/manifest.txt /mnt/instsrc/rudolf/manifest.sig 2>&1) || OK=0; fi
	umount /mnt/instsrc
	[ $OK = 1 ] || { echo "That file is not a Rudolf OS disc image signed by Rudolf OS ($V)."; exit 7; }
	echo "Installing from $(basename "$SRC"): $(echo "$V" | sed -n 's/^version //p')"
fi
# 1.6.3 (the owner, 2026-11-30, after the Dell: "implement the proper measures to prevent such a failure from ever happening
# again"). The Dell's drive got, at every Install here, the start-up files of the stick's own disc image (Linux 6.18.63)
# while the system copied onto it was the beta (6.18.66): so every start handed over (kexec), and from its internal SATA
# drive the handover never arrived. os_bootfor was to replace them afterwards, but was refused twice: on battery below
# 50 %, then because the image's EFI system partition (26 MiB) had no room beside the old files. Now, from an older image
# with a newer system installed on it:
#  - the new drive is given that system's own boot image (os_bootimg: its release's boot.iso, the same disc ID, its kernel
#    byte for byte the system's, checked here against its signed release list and its Secure Boot signatures) INSTEAD of
#    the older image, before anything is written: its start-up files and its EFI system partition are that release's, so
#    the system starts with no handover, and no room is needed beside older files;
#  - the official recovery system the running drive keeps (os/system/r) comes too, so Recovery mode has its system at once;
#  - an internal drive is installed only on mains power or a battery above 50 % (said before anything is erased);
#  - when the system's own boot image cannot be had (offline), the drive is installed as before and the last line says
#    plainly that it starts by handing over and what to do (the page shows it as a warning, not as "installed").
power_ok() { [ -n "$BF_FORCE_POWER" ] && return 0; _bat=0
	for _p in ${RUDOLF_PSU:-/sys/class/power_supply}/*; do [ -e "$_p/type" ] || continue
		case "$(cat "$_p/type")" in Mains|USB|USB_C|USB_PD) [ "$(cat "$_p/online" 2>/dev/null)" = 1 ] && return 0;;
		Battery) _bat=1; [ "$(cat "$_p/capacity" 2>/dev/null || echo 0)" -gt 50 ] && return 0;; esac; done
	[ $_bat = 0 ]; }
OWNIMG=; WARN=
if [ -z "$MKSTICK" ]; then
	power_ok || { echo "Connect the computer to power first (or charge it above 50 %): installing takes several minutes, and its start-up files must not be cut off half written. Nothing was changed."; exit 14; }
fi
if [ -z "$MKSTICK" ] && [ -z "$2" ]; then
	_ie=$(mktemp) || exit 1   # (1.6.4: a name of its own, never a fixed one in /tmp, where another account could have put a link)
	_r=0; _b=$(os_ownimg "${RUDOLF_OSD:-/persist/os}" "${RUDOLF_MEDIA:-/live/media}" "${RUDOLF_BOOTIMG:-/persist/os/bootimg}" 2>"$_ie") || _r=$?
	case $_r in
	0) SRC=$_b; OWNIMG=1; echo "The new drive gets the start-up files of the system it will run (its own boot image, $(basename "$_b")), in place of this drive's older ones.";;
	2) WARN=$(tail -1 "$_ie" 2>/dev/null);;
	esac; rm -f "$_ie"
fi
N=${DEV##*/}
# a USB drive Rudolf OS mounted by itself (under /media) is unmounted first, and nothing on it is mounted while it is
# written (1.2.6: a stick formatted in the shop was refused as "in use")
BUSY=/run/rudolf/busy/$N
if [ ! -e $BUSY ]; then mkdir -p /run/rudolf/busy; : > $BUSY; trap "rm -f $BUSY" EXIT; fi
${RUDOLF_LIB:-/usr/lib/rudolf}/devplug release $N 2>/dev/null || { echo "$DEV is in use: a file on it is still open. Close File Explorer and any app using the drive, then try again."; exit 4; }
# 1.6.2 (docs/plan-1.6.2.md Part 27, Bring your files): a disk that holds another system's personal files is written only
# once they were copied onto a USB drive and checked, or the person chose to erase them (bringfiles.sh guard: it then
# closes what it opened of the old disk, read-only until now). Not for Make a stick (MKSTICK).
if [ -z "$MKSTICK" ]; then ${RUDOLF_LIB:-/usr/lib/rudolf}/bringfiles.sh guard "$DEV" || exit 12; fi
# 1.6.1: Settings' own look at an older Rudolf OS stick (mkstick.sh --info, read-only) left behind by 1.6.0's: unmounted
for _m in $(awk -v p="/run/rudolf/stkinfo-$N/" 'index($2,p)==1{print $2}' /proc/mounts | sort -r); do umount "$_m" 2>/dev/null || true; done
grep -qE "^${DEV}p?[0-9]* " /proc/mounts && { echo "$DEV is in use (mounted at $(grep -E "^${DEV}p?[0-9]* " /proc/mounts | awk '{print $2}' | head -1)). Unmount it first."; exit 4; }
# 1.6.3 (docs/plan-1.6.3.md Part 13, item 6, the Dell's first Install here): the new partition table must be one the kernel
# can take into use. While an old partition of the drive is open, it cannot (layout.sh layout_free): said before anything is
# erased, never found out after the image is written. (Before, the old partition 3 was then formatted as RUDOLFDATA.)
. ${RUDOLF_LIB:-/usr/lib/rudolf}/layout.sh
layout_free "$DEV" || { _f=$(set +e; layout_diag "$DEV" "in use: $LAYOUT_WHY"); echo "$DEV is in use: $LAYOUT_WHY. Close File Explorer and any app using the drive, or restart the computer from the USB stick, then try again. Nothing was changed. (What the computer saw is kept in $_f.)"; exit 4; }
SECTORS=$(cat /sys/block/$N/size)
# size of the Rudolf OS image: ISO9660 volume space size (2048-byte blocks)
BLOCKS=$(dd if="$SRC" bs=2048 skip=16 count=1 2>/dev/null | dd bs=1 skip=80 count=4 2>/dev/null | od -An -tu4 | tr -d ' ')
IMG=$((BLOCKS * 4))
NEED=$((IMG + 1024 * 2048))
[ "$SECTORS" -gt "$NEED" ] || { echo "The disk is too small (needs at least $((NEED / 2048)) MiB)."; exit 5; }
echo "Step 1/5: copying Rudolf OS ($((IMG / 2048)) MiB) to $DEV ..."
dd if="$SRC" of="$DEV" bs=2048 count="$BLOCKS" conv=fsync 2>&1 | tail -1
# read the copy back from the drive itself (not from memory) and compare it with the source (1.2.5)
echo "Step 2/5: checking the copy ..."
sync; blockdev --flushbufs "$DEV" 2>/dev/null; echo 3 > /proc/sys/vm/drop_caches 2>/dev/null
A=$(dd if="$SRC" bs=2048 count="$BLOCKS" 2>/dev/null | sha256sum | cut -c1-64)
B=$(dd if="$DEV" bs=2048 count="$BLOCKS" 2>/dev/null | sha256sum | cut -c1-64)
[ "$A" = "$B" ] || { echo "The copy on $DEV does not match Rudolf OS: the drive may be failing or was unplugged. Try another drive."; exit 9; }
echo "The copy matches (SHA-256 ${A%${A#????????????????}})."
echo "Step 3/5: removing old partition tables ..."
dd if=/dev/zero of="$DEV" bs=512 seek=$((SECTORS - 2048)) count=2048 conv=fsync 2>/dev/null
START=$(( (IMG + 2047) / 2048 * 2048 ))
SIZE=$((SECTORS - START - 2048))
le32() { printf "\\$(printf %03o $(($1 & 255)))\\$(printf %03o $((($1 >> 8) & 255)))\\$(printf %03o $((($1 >> 16) & 255)))\\$(printf %03o $((($1 >> 24) & 255)))"; }
{ printf '\000\376\377\377\203\376\377\377'; le32 $START; le32 $SIZE; } | dd of="$DEV" bs=1 seek=$((446 + 32)) conv=notrunc 2>/dev/null
sync
# 1.4.1: an internal drive gets the installed layout (firmware can start it), a stick keeps the image's table
if [ -n "$MKSTICK" ]; then layout_stick "$DEV" "$BLOCKS"; else layout_apply "$DEV" "$BLOCKS"; fi
# 1.6.3 (Part 13, item 6): the kernel's partition 3 must be the one just written (its start and size), not an old one kept
# because the table could not be re-read ("|| true" let that through, and RUDOLFDATA was made in the old partition 3)
# (any failure from here on: the drive's start is cleared, so a half-made drive is never taken for an installed Rudolf OS)
not_installed() { enc_close; _f=$(set +e; layout_diag "$DEV" "$2"); layout_spoil "$DEV" "$1"; echo "Rudolf OS was NOT installed on $DEV: $2. The start of $DEV was cleared, so it does not start and is never taken for an installed Rudolf OS. Restart the computer from the USB stick and press Install here again. (What the computer saw is kept in $_f and named in System health.)"; exit "$3"; }
enc_close() { [ -n "$ENC" ] && [ -n "$P" ] && "$CRYPT" crypt-close "${P##*/}" >/dev/null 2>&1; return 0; }
layout_reread "$DEV" "$START" "$SIZE" || not_installed "" "its new partition table could not be taken into use ($LAYOUT_WHY)" 6
P=$LAYOUT_P
# (1.6.4 Part 4: encrypted, the file system is made inside the volume, /dev/mapper/rdnew-PART; FSD is where it is made)
FSD=$P; LUUID=
if [ -n "$ENC" ]; then
	echo "Step 4/5: encrypting the RUDOLFDATA partition ($((SIZE / 2048)) MiB) ..."
	# (the helper encrypts only the partition this record names: Install here's MBR entry 3, where the table and the kernel put it)
	mkdir -p /run/rudolf/install && chmod 700 /run/rudolf/install && echo "mbr:3:$START:$SIZE" > /run/rudolf/install/rudolfdata.guid
	rm -f /run/rudolf/install/recovery-key
	_o=$(printf '%s\n' "$PASS" | "$CRYPT" crypt-make "${P##*/}" 2>/dev/null) && _r=0 || _r=$?
	_rk=$(printf '%s\n' "$_o" | sed -n 's/^recovery //p'); LUUID=$(printf '%s\n' "$_o" | sed -n 's/^uuid //p')
	if [ $_r != 0 ] || [ -z "$_rk" ] || [ -z "$LUUID" ]; then _rk=; PASS=; not_installed "$P" "the RUDOLFDATA partition could not be encrypted ($(printf '%s\n' "$_o" | grep -v '^recovery ' | tail -1))" 6; fi
	( umask 077; printf '%s\n' "$_rk" > /run/rudolf/install/recovery-key ); _rk=; _o=
	_o=$(printf '%s\n' "$PASS" | "$CRYPT" crypt-open-new "${P##*/}" 2>/dev/null) && _r=0 || _r=$?; PASS=
	[ $_r = 0 ] && [ -b "/dev/mapper/rdnew-${P##*/}" ] || not_installed "$P" "the new encrypted partition could not be opened ($_o)" 6
	FSD=/dev/mapper/rdnew-${P##*/}
	echo "Encrypted (LUKS2). A recovery key was made: it is shown once on the next page, to be written down and kept off this computer."
fi
[ -n "$ENC" ] && echo "Making its file system inside the encrypted volume ..." || echo "Step 4/5: creating the RUDOLFDATA partition ($((SIZE / 2048)) MiB) ..."
mke2fs -q -F -t ext4 -O encrypt -L RUDOLFDATA -m 1 "$FSD" || not_installed "$P" "the RUDOLFDATA file system could not be made on $P" 6   # 1.5.0: -O encrypt: ready for data encryption
echo "Step 5/5: finishing ..."
mkdir -p /mnt/newdata && mount "$FSD" /mnt/newdata || not_installed "$P" "the new RUDOLFDATA partition ($P) could not be opened" 6
# (1.6.3: the file system filled from here on, known by its UUID, is the one the final check finds where partition 3 is)
UUID=$(layout_sb "$FSD" 0); UUID=${UUID#* }
mkdir -p /mnt/newdata/home/rudolf /mnt/newdata/os /mnt/newdata/etc
chown 1000:1000 /mnt/newdata/home/rudolf
# (1.6.4 Part 4: the running system's record of which volume is its own, for the helper's crypt-resize, crypt-passphrase and
#  crypt-test-recovery: its LUKS2 UUID, checked with Install here's MBR entry)
[ -n "$ENC" ] && echo "luks:$LUUID" > /mnt/newdata/etc/rudolfdata.guid
# 1.6.0 (plan Part 12, "Becoming the default"): with NATIVE_DEFAULT=1 a new installation starts with the native desktop
# (on trial: the session goes back to Standard if it does not start); an update keeps the engine the computer had.
# The owner, 2026-11-17: "Make Standard the default in 1.6.0 with the transition to Native default in 1.6.1" (Discord and
# Steam on Native on the Vivobook not fixed yet): 0 in 1.6.0 and 1.6.1, so a new installation started on Chromium.
# 1.6.2 (plan Part 14): 1. The owner, 2026-11-22: "Yes, native will be the default desktop for new installs and users will
# still have the option to change between Chromium and Lite."
NATIVE_DEFAULT=1
[ "$NATIVE_DEFAULT" = 1 ] && [ -x /usr/bin/rudolf-native ] && [ -x /opt/chromium/chrome ] && { echo native > /mnt/newdata/etc/rudolf-desktop-engine; echo 1 > /mnt/newdata/etc/rudolf-native-offered; }
# 1.6.3 (plan Part 13): the engine above is the installation's default, not the person's: the first start's hardware profile
# (session hw_profile) may choose Lite instead on little memory or few threads, once
echo 1 > /mnt/newdata/etc/rudolf-engine-default
# 1.5.3: Install here from a Rudolf OS whose drive has boot files only (an installed Rudolf OS, or a stick made from
# one): the image just written has no system, so the running system is copied into the new RUDOLFDATA and checked
# (oscopy.sh). Before, the HP's drive got boot files and an empty os folder, and stopped at "boot files only".
# (Make a USB stick does this itself, after install.sh.)
if [ -z "$MKSTICK" ] && [ -z "$2" ] && [ "$(os_running_bootonly)" = 1 ]; then
	R=0; os_copy /mnt/newdata ${RUDOLF_OSD:-/persist/os} || R=$?
	[ $R = 0 ] && { echo "Checking the installed system ..."; os_check /mnt/newdata 1 ${RUDOLF_OSD:-/persist/os} || R=$?; }
	[ $R = 0 ] || { umount /mnt/newdata; enc_close; layout_spoil "$DEV" "$P"; echo "Rudolf OS could not be installed on $DEV: see above. The drive Rudolf OS is running from was not changed; the start of $DEV was cleared, so it is never taken for an installed Rudolf OS."; exit $R; }
fi
# 1.6.3 (the owner, 2026-11-29): from a drive whose disc image is whole but which has updates installed (a stick made by Make
# a USB stick, or one updated in Settings), its updates come too: the new installation runs the system this one runs, not
# its older disc image (os_running_updated, os_carry)
if [ -z "$MKSTICK" ] && [ -z "$2" ] && [ "$(os_running_bootonly)" = 0 ] && os_running_updated; then
	R=0; os_carry /mnt/newdata ${RUDOLF_OSD:-/persist/os} || R=$?
	[ $R = 0 ] || { umount /mnt/newdata; enc_close; layout_spoil "$DEV" "$P"; echo "Rudolf OS could not be installed on $DEV with this drive's updates: see above. The drive Rudolf OS is running from was not changed; the start of $DEV was cleared, so it is never taken for an installed Rudolf OS."; exit $R; }
fi
# (1.6.3: a drive given its system's own boot image has no system on its image: the official recovery system kept here comes
#  too, checked as the start-up checks it, so Recovery mode can start at once)
if [ -n "$OWNIMG" ] && [ "$(os_running_bootonly)" = 0 ] && [ -e "${RUDOLF_OSD:-/persist/os}/system/r/complete" ] && [ ! -e /mnt/newdata/os/system/r ]; then
	echo "Copying the official recovery system ..."
	cp -a "${RUDOLF_OSD:-/persist/os}/system/r" /mnt/newdata/os/system/ || { umount /mnt/newdata; not_installed "$P" "the recovery system could not be copied (the drive may be failing or was unplugged)" 13; }
	os_check /mnt/newdata 1 ${RUDOLF_OSD:-/persist/os} || { R=$?; umount /mnt/newdata; enc_close; layout_spoil "$DEV" "$P"; echo "Rudolf OS could not be installed on $DEV: see above; the start of $DEV was cleared."; exit $R; }
fi
echo "installed $(date)" > /mnt/newdata/etc/installed
# 1.6.3 (Part 13, item 6): what the start-up will look for on this drive is there. A system copied onto RUDOLFDATA (from a drive
# with boot files only, or with updates, or given its system's own boot image) is the one the start-up will choose: its slot is
# whole. (A full disc image carries its system itself, compared byte for byte at step 2.)
if [ -z "$MKSTICK" ] && [ -z "$2" ] && { [ "$(os_running_bootonly)" = 1 ] || [ -n "$OWNIMG" ]; }; then
	os_sys_good /mnt/newdata/os || { umount /mnt/newdata; not_installed "$P" "the system copied onto RUDOLFDATA is not whole" 10; }
fi
# 1.6.3 (docs/plan-1.6.3.md Part 13, item 6): a system copied onto the new drive (either case above) starts there with no
# handover: the drive gets that system's own start-up files (oscopy.sh os_bootfor; Make a stick gives a stick them itself)
# (1.6.3: not when it was given them already, above; power was checked before anything was written)
if [ -z "$MKSTICK" ] && [ -z "$2" ] && [ -z "$OWNIMG" ]; then
	_bf=0; BF_FORCE_POWER=1 os_bootfor "$DEV" /mnt/newdata || _bf=$?
	[ $_bf = 3 ] && [ -z "$WARN" ] && WARN="its start-up files could not be made those of the system copied (above)"
fi
umount /mnt/newdata
sync
# (1.6.4 Part 4: encrypted, the volume is closed first, and the check finds the volume made, by its UUID, where partition 3 is)
if [ -n "$ENC" ]; then enc_close; [ -b "/dev/mapper/rdnew-${P##*/}" ] && not_installed "$P" "the new encrypted partition could not be closed" 10; UUID=luks:$LUUID; fi
# 1.6.3 (Part 13, item 6): read back from the drive itself, as its next start will see it: the table's partition 3 is RUDOLFDATA,
# and the file system there is the one just filled (layout.sh layout_verify); else not "installed", and said why
layout_verify "$DEV" "$START" "$SIZE" "$UUID" || not_installed "$P" "the check after the copy found $LAYOUT_WHY" 10
echo "Checked: $P is RUDOLFDATA, where the partition table puts it, with the system and settings just written${ENC:+ (encrypted)}."
if [ -z "$MKSTICK" ] && [ -n "$WARN" ] && [ -z "$OWNIMG" ] && os_running_updated && ! cmp -s "${RUDOLF_MEDIA:-/live/media}/boot/vmlinuz" "${RUDOLF_OSD:-/persist/os}/system/$(sed -n 's/^good=//p' "${RUDOLF_OSD:-/persist/os}/system/state" 2>/dev/null)/vmlinuz" 2>/dev/null; then
	echo "STARTUP-WARNING: Rudolf OS is installed on $DEV, but $WARN, so it starts its system by handing over from older start-up files, which does not work on every computer. Before restarting: connect to the internet and press Install here again, or after starting it, Settings > Update and recovery > Replace the boot files with the newest release's boot.iso."
	exit 0
fi
[ -n "$MKSTICK" ] || echo "Rudolf OS is installed on $DEV. Remove the disc or USB drive and restart."
