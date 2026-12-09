#!/bin/bash
# Make the UEFI boot image of a Rudolf OS disc (Rudolf OS 1.2.2), Secure Boot ready:
#   EFI/BOOT/BOOTX64.EFI   shim (signed by Microsoft; Ubuntu's)  - starts grubx64.efi if its signature is trusted
#   EFI/BOOT/mmx64.efi     MokManager: where the Rudolf OS key is enrolled the first time
#   EFI/BOOT/grubx64.efi   systemd-boot, the boot menu, signed with the Rudolf OS key (shim starts this name)
#   EFI/rudolf/rudolf.efi  the kernel bundle (systemd stub + the kernel + its fixed options), signed likewise
#   EFI/rudolf/recovery.efi  (1.5.9, plan 8.4) the official recovery start-up file: the same kernel with the recovery
#                          mark and the official release key alone (mkuki.py --recovery), signed likewise; the menu's
#                          Recovery mode starts it, and a custom build that replaces rudolf.efi leaves it alone
#   EFI/rudolf/rudolf.cer  the Rudolf OS certificate, to choose in MokManager ("Enroll key from disk")
#   loader/                the menu (iso/boot/sb/loader)
# With Secure Boot off, shim starts the menu without checking anything, as before.
#   mkefi.sh VMLINUZ VERSION PARTS-DIR OUT.IMG      (START_TITLE: another title for the menu's first entry)
# PARTS-DIR: the files of the draft release sb-parts (shimx64.efi, mmx64.efi, systemd-bootx64.efi,
# linuxx64.efi.stub), checked against iso/boot/sb/parts.txt. SB_KEY / SB_CERT: the signing key and its
# certificate (SB_CERT defaults to iso/boot/sb/rudolf-sb.crt); SBSIGN: the sbsign program. SB_REVOCATIONS: the revocation
# lists (systools/sbrevcheck.sh fetch DIR) the start-up files are checked against. GPL-2.0-or-later.
# The official release keys for recovery.efi: iso/trusted-keys.txt (one, or while a key is replaced the old and the
# new: 1.6.3 Part 0); RUDOLF_TEST_KEYS instead in local
# test builds only (never in the workflow).
set -e
K=$1; VER=$2; P=$3; OUT=$4
[ -f "$K" ] && [ -n "$VER" ] && [ -d "$P" ] && [ -n "$OUT" ] || { echo "usage: $0 VMLINUZ VERSION PARTS-DIR OUT.IMG"; exit 1; }
HERE=$(cd "$(dirname "$0")/.." && pwd)
SB_CERT=${SB_CERT:-$HERE/boot/sb/rudolf-sb.crt}; SBSIGN=${SBSIGN:-sbsign}
[ -n "$SB_KEY" ] && [ -f "$SB_KEY" ] || { echo "SB_KEY: the Secure Boot signing key is needed"; exit 1; }
python3 "$HERE/systools/sbkeycheck.py" "$SB_KEY" "$SB_CERT"
(cd "$P" && grep -v '^#' "$HERE/boot/sb/parts.txt" | sha256sum -c --quiet) || { echo "the Secure Boot parts in $P are not the pinned ones (iso/boot/sb/parts.txt)"; exit 1; }
T=$(mktemp -d)
"$SBSIGN" --key "$SB_KEY" --cert "$SB_CERT" --output "$T/grubx64.efi" "$P/systemd-bootx64.efi" >/dev/null
python3 "$HERE/systools/mkuki.py" "$P/linuxx64.efi.stub" "$K" "$VER" "$T/uki.efi" >/dev/null
"$SBSIGN" --key "$SB_KEY" --cert "$SB_CERT" --output "$T/rudolf.efi" "$T/uki.efi" >/dev/null
python3 "$HERE/systools/mkuki.py" "$P/linuxx64.efi.stub" "$K" "$VER" "$T/ruki.efi" --recovery "${RUDOLF_TEST_KEYS:-$HERE/trusted-keys.txt}" >/dev/null
"$SBSIGN" --key "$SB_KEY" --cert "$SB_CERT" --output "$T/recovery.efi" "$T/ruki.efi" >/dev/null
openssl x509 -in "$SB_CERT" -outform DER -out "$T/rudolf.cer"
# 1.6.4 (Part 13, item 3): SB_REVOCATIONS=DIR (sbrevcheck.sh fetch DIR): the parts and the files signed here checked against
# Microsoft's newest dbx and shim's newest SBAT level; a release whose start-up files they revoke is not made
if [ -n "${SB_REVOCATIONS:-}" ]; then
	SBREV_EXTRA="menu=$T/grubx64.efi start=$T/rudolf.efi recovery=$T/recovery.efi" bash "$HERE/systools/sbrevcheck.sh" check "$P" "$SB_REVOCATIONS" || { echo "the start-up files are revoked by the newest lists, or could not be checked (above)"; rm -rf "$T"; exit 1; }
fi
L=$HERE/boot/sb/loader
F=("$P/shimx64.efi:EFI/BOOT/BOOTX64.EFI" "$P/mmx64.efi:EFI/BOOT/mmx64.efi" "$T/grubx64.efi:EFI/BOOT/grubx64.efi"
   "$T/rudolf.efi:EFI/rudolf/rudolf.efi" "$T/recovery.efi:EFI/rudolf/recovery.efi" "$T/rudolf.cer:EFI/rudolf/rudolf.cer" "$L/loader.conf:loader/loader.conf")
# 1.5.8: START_TITLE: the menu's first entry under another title (the boot image's says it has boot files only)
for e in "$L"/entries/*.conf; do
	if [ -n "$START_TITLE" ] && [ "$(basename "$e")" = rudolf-start.conf ]; then sed "s/^title .*/title $START_TITLE/" "$e" > "$T/rudolf-start.conf"; F+=("$T/rudolf-start.conf:loader/entries/rudolf-start.conf")
	else F+=("$e:loader/entries/$(basename "$e")"); fi
done
python3 "$HERE/mkimage.py" fat "$OUT" "${F[@]}"
rm -rf "$T"
