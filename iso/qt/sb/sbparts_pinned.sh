#!/bin/bash
# The pinned Secure Boot parts (iso/boot/sb/parts.txt: shim, MokManager, systemd-boot and the kernel-bundle stub) for a QEMU
# check that builds start-up files from this tree with a TEST Secure Boot key (1.6.3 Part 12: beside63_q.py). Tests only.
# The draft release sb-parts first (sb_parts_get.sh: a check workflow's read-only token may not see a draft), else the very
# package versions parts.txt names, from Ubuntu's archive (apt-get download NAME=VERSION) or Launchpad's copy of it. Every
# file is checked against parts.txt, so mkefi.sh takes them as a release build does; nothing else is ever used.
#   sbparts_pinned.sh DIR        GPL-2.0-or-later.
set -e
D=$(realpath -m "$1"); [ -n "$1" ] || { echo "usage: $0 DIR"; exit 2; }
HERE=$(cd "$(dirname "$0")/../.." && pwd); PT=$HERE/boot/sb/parts.txt
ok() { (cd "$D" && grep -v '^#' "$PT" | sha256sum -c --quiet) 2>/dev/null; }
mkdir -p "$D"
bash "$HERE/systools/sb_parts_get.sh" "$D" >/dev/null 2>&1 && ok && { echo "Secure Boot parts: the draft release sb-parts"; exit 0; }
# (the versions named in parts.txt's comment: "shim-signed 1.58+15.8-0ubuntu1, systemd-boot-efi 255.4-1ubuntu8.18.")
SV=$(sed -n 's/.*shim-signed \([0-9][0-9A-Za-z.+~-]*[0-9A-Za-z]\).*/\1/p' "$PT" | head -1); BV=$(sed -n 's/.*systemd-boot-efi \([0-9][0-9A-Za-z.+~-]*[0-9A-Za-z]\).*/\1/p' "$PT" | head -1)
[ -n "$SV" ] && [ -n "$BV" ] || { echo "parts.txt does not name its package versions"; exit 1; }
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; cd "$W"
for p in "shim-signed $SV" "systemd-boot-efi $BV"; do set -- $p
	f="${1}_${2}_amd64.deb"
	apt-get download "$1=$2" >/dev/null 2>&1 && continue
	curl -fsSL --retry 3 -o "$f" "https://launchpad.net/ubuntu/+archive/primary/+files/$(printf %s "$f" | sed 's/+/%2B/g')" || { echo "$1 $2 could not be had"; exit 1; }
done
for d in *.deb; do dpkg-deb -x "$d" x; done
pick() { f=$(find x -type f -path "*$1" | head -1); [ -n "$f" ] || { echo "not in the packages: $1"; exit 1; }; cp "$f" "$D/$2"; }
pick shim/shimx64.efi.signed.latest shimx64.efi; pick shim/mmx64.efi mmx64.efi
pick boot/efi/systemd-bootx64.efi systemd-bootx64.efi; pick boot/efi/linuxx64.efi.stub linuxx64.efi.stub
ok || { (cd "$D" && grep -v '^#' "$PT" | sha256sum -c) || true; echo "the parts fetched are not the pinned ones"; exit 1; }
echo "Secure Boot parts: shim-signed $SV and systemd-boot-efi $BV, as pinned"
