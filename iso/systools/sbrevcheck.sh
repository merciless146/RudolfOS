#!/bin/bash
# Is the shim Rudolf OS ships still current with the revocation lists? (1.6.4, docs/plan-1.6.4.md Part 13, item 3: "each
# release ships a shim current with the revocation lists"). The pinned Secure Boot parts (iso/boot/sb/parts.txt: shim,
# MokManager, systemd-boot, the kernel bundle's stub) checked by rudolf-sbguard against Microsoft's newest forbidden-signature
# lists (dbx: secureboot_objects' amd64 DBXUpdate.bin and its KEK 2023 dbx_x64.efiauth2) and shim's newest SBAT level
# (SbatLevel_Variable.txt's last block): what a computer that takes Windows Update's or LVFS's revocations will hold.
#   sbrevcheck.sh fetch LISTS-DIR          the three lists downloaded (each's SHA-256 said)
#   sbrevcheck.sh check PARTS-DIR LISTS-DIR   exit 0 none revoked, 1 one is (::error naming it: move iso/boot/sb/parts.txt to
#                                          a newer shim-signed / systemd-boot-efi), 2 a list or a part cannot be read
#   (SBGUARD: a built rudolf-sbguard; otherwise built here from iso/sys/rudolf-sbguard.c.)   GPL-2.0-or-later.
# Run by fwguard-check.yml (weekly, and when the parts or the guard change) and by mkefi.sh when SB_REVOCATIONS names the lists.
set -u
HERE=$(cd "$(dirname "$0")/.." && pwd)
MS=https://raw.githubusercontent.com/microsoft/secureboot_objects/main/PostSignedObjects
SHIM=https://raw.githubusercontent.com/rhboot/shim/main/SbatLevel_Variable.txt
case "${1:-}" in
fetch)
	D=${2:?LISTS-DIR}; mkdir -p "$D"
	for u in "$MS/DBX/amd64/DBXUpdate.bin" "$MS/SignedByKEK2023/dbx_x64.efiauth2" "$SHIM"; do
		f=$D/$(basename "$u")
		curl -fsSL --retry 3 -o "$f" "$u" || { echo "::error title=sbrevcheck::$u could not be downloaded"; exit 2; }
		echo "$(sha256sum "$f" | cut -c1-64)  $(basename "$u")  ($u)"
	done;;
check)
	P=${2:?PARTS-DIR}; D=${3:?LISTS-DIR}
	G=${SBGUARD:-}; if [ -z "$G" ]; then G=$(mktemp -d)/sbguard; gcc -O2 -o "$G" "$HERE/sys/rudolf-sbguard.c" -lcrypto || { echo "::error title=sbrevcheck::rudolf-sbguard could not be built"; exit 2; }; fi
	for f in DBXUpdate.bin dbx_x64.efiauth2 SbatLevel_Variable.txt; do [ -s "$D/$f" ] || { echo "::error title=sbrevcheck::the list $f is not in $D"; exit 2; }; done
	A=(--dbx "$D/DBXUpdate.bin" --dbx "$D/dbx_x64.efiauth2" --sbat "$D/SbatLevel_Variable.txt")
	F=(); for n in shimx64.efi mmx64.efi systemd-bootx64.efi linuxx64.efi.stub ${SBREV_EXTRA:-}; do
		case "$n" in *=*) F+=("$n");; *) [ -s "$P/$n" ] || { echo "::error title=sbrevcheck::$P/$n is not there"; exit 2; }; F+=("$n=$P/$n");; esac; done
	o=$("$G" check "${A[@]}" "${F[@]}"); rc=$?
	echo "$o" | python3 -c '
import json,sys
j=json.load(sys.stdin)
if not j.get("ok"): print("::error title=sbrevcheck::"+j.get("why","the lists cannot be read")); sys.exit(0)
l=j["lists"]; s=l["sbat"]
print("Lists: dbx %d hashes, %d certificates, %d certificate hashes; SBAT level %s (%s)" % (l["dbx"]["hashes"],l["dbx"]["certificates"],l["dbx"]["certificate_hashes"],s["date"] if s else "-",", ".join(s["components"]) if s else "-"))
for f in j["files"]:
    if f.get("revoked"): print("::error title=sbrevcheck::%s is revoked: %s. Move iso/boot/sb/parts.txt to a newer shim-signed or systemd-boot-efi." % (f["name"],"; ".join(f["why"])))
    elif f.get("error"): print("::error title=sbrevcheck::%s cannot be read: %s" % (f["name"],f["error"]))
    else: print("  %-22s not revoked  (sha256 %s, signature digest %s, sbat %s)" % (f["name"],f.get("sha256","-"),f.get("digest","-"),", ".join(f.get("sbat",[]))))
'
	exit $rc;;
*) echo "usage: sbrevcheck.sh fetch LISTS-DIR | check PARTS-DIR LISTS-DIR"; exit 2;;
esac
