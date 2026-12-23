#!/bin/sh
# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 29): the confined reader of RAR and 7-Zip archives in the base layer
# (ci_release.sh and mkrootfs.sh run it):
#   usr/lib/rudolf/rudolf-unarc     root's, 0755: it confines itself, and as root becomes the user unarc first
#   usr/lib/MA/...                  libarchive.so.13 (the build machine's Ubuntu package, with its security updates) and what it
#                                   needs, each only where the base layer lacks it (Flatpak's libostree brings them all today)
#   etc/passwd, etc/group           unarc:x:958:958 (no home, no shell, in no other group)
# Prints what it added ("N KB"); fails when the reader needs a library the build machine lacks, when 958 is somebody else's,
# or over the budget, 1 MB (the readers are libarchive's: nothing here should bring megabytes).
#   sh addunarc.sh ROOT READER   (as root: ROOT is the base layer's tree; READER the built rudolf-unarc)
# GPL-2.0-or-later.
set -e
ROOT=$1; RD=$2; [ -d "$ROOT" ] && [ -x "$RD" ] || { echo "usage: addunarc.sh ROOT READER"; exit 2; }
MA=$(gcc -print-multiarch 2>/dev/null || true); [ -n "$MA" ] || MA=x86_64-linux-gnu
B=0; ADDED=""
mkdir -p "$ROOT/usr/lib/rudolf"
install -o root -g root -m 0755 "$RD" "$ROOT/usr/lib/rudolf/rudolf-unarc"; B=$(stat -c %s "$RD")
for x in $(ldd "$RD" | awk '/=>/{print $3}'); do
	[ -e "$x" ] || { echo "addunarc: the reader needs $x, which the build machine lacks"; exit 1; }
	n=$(basename "$x")
	[ -e "$ROOT$x" ] || [ -e "$ROOT/usr$x" ] || [ -e "$ROOT/usr/lib/$MA/$n" ] || [ -e "$ROOT/lib/$MA/$n" ] && continue
	mkdir -p "$ROOT/usr/lib/$MA"; cp -L "$x" "$ROOT/usr/lib/$MA/$n"; B=$((B + $(stat -L -c %s "$x"))); ADDED="$ADDED $n"
done
for f in passwd group; do [ -f "$ROOT/etc/$f" ] || { echo "addunarc: $ROOT/etc/$f is missing"; exit 1; }; done
grep -q '^unarc:' "$ROOT/etc/passwd" || echo "unarc:x:958:958:Archive reader (rudolf-unarc):/nonexistent:/bin/false" >> "$ROOT/etc/passwd"
grep -q '^unarc:' "$ROOT/etc/group" || echo "unarc:x:958:" >> "$ROOT/etc/group"
for f in passwd group; do [ "$(grep -c ':958:' "$ROOT/etc/$f")" = 1 ] || { echo "addunarc: 958 is somebody else's in $ROOT/etc/$f"; exit 1; }; done
[ $B -lt 1048576 ] || { echo "addunarc: the archive reader adds $((B / 1024)) KB to the base layer (${ADDED# }): over its 1 MB budget (docs/plan-1.6.4.md Part 29)"; exit 1; }
echo "$((B / 1024)) KB (rudolf-unarc${ADDED:+ and$ADDED})"
