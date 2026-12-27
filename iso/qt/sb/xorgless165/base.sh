#!/bin/sh
# Rudolf OS 1.6.5 (docs/xorg-rootless-1.6.5.md): a release's base layer in which the session starts Xorg through xas.c, in the way WAY
# (root user ipc fd nocap; /persist/xl/way overrides it), with a user for it (962). TESTS ONLY: never a release.
#   sudo sh base.sh RELEASE-DIR WAY OUT.sfs     (squashfs-tools, gcc)
set -e
H=$(cd "$(dirname "$0")" && pwd); W=$(mktemp -d "$(dirname "$3")/xl.XXXXXX"); trap 'rm -rf "$W"' EXIT; R=$W/r
unsquashfs -q -n -d "$R" "$1/base.sfs" >/dev/null
gcc -O2 -Wall -o "$R/usr/lib/rudolf/xas" "$H/xas.c"; echo "$2" > "$R/usr/lib/rudolf/xl-way"
[ -z "$(awk -F: '$3==962' "$R/etc/passwd" "$R/etc/group")" ] || { echo "962 is taken"; exit 1; }
echo 'rxorg:x:962:962:The X server (a trial):/nonexistent:/bin/false' >> "$R/etc/passwd"; echo 'rxorg:x:962:' >> "$R/etc/group"
F=$R/usr/lib/rudolf/session; sed -i 's|^\tXorg :0 vt1 |\t/usr/lib/rudolf/xas :0 vt1 |' "$F"; [ "$(grep -c '^	/usr/lib/rudolf/xas :0 vt1 ' "$F")" = 1 ] || { echo "the session's Xorg line is not where it was"; exit 1; }
mksquashfs "$R" "$3" -comp zstd -Xcompression-level 6 -b 256K -noappend -all-root -quiet -no-progress >/dev/null; echo "$3: Xorg by way \"$2\""
