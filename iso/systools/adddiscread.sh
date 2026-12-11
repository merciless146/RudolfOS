#!/bin/sh
# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 18, item 4): the confined disc reader in the base layer (ci_release.sh and
# mkrootfs.sh run it):
#   usr/lib/rudolf/rudolf-discread   root's, 0755: started only by the drives helper's disc-read, as discread (below)
#   the libraries it links that ROOT does not have yet: libdvdread (Ubuntu 24.04's libdvdread8t64, the build machine's, as
#   every library in the image; about 130 KB) and libdvdnav (libdvdnav4, about 90 KB: step 4, the disc's menus). FFmpeg's libraries (libavformat, libavcodec, libavutil, libswresample, and libavfilter for step 3's deinterlacing)
#   and the encoders they link (libvpx, libopus) are in the base already, for GStreamer's libav plug-in
#   (addwebkit.sh): a ROOT without them would take them here, and the budget below stops that build.
#   etc/passwd, etc/group      discread:x:953:953 (no home, no shell, in no other group: not cdrom's)
#   (item 6, BUILDER given) usr/lib/rudolf/rudolf-dvdcss, root's, 0755: "DVD playback (libdvdcss)"'s builder, run by rpk
#                              after the Library's rudolf-dvdcss is installed, updated or removed; and its build's user
#                              dvdcssbuild:x:954:954 (no home, no shell, in no other group)
# No libdvdcss: it is never in the image (item 6 builds it on the person's own computer, from the Library's package, only
# when an administrator asks); the reader loads it only from rudolf-dvdcss.h's folder, after checking its SHA-256.
# Prints what it added ("N KB"); fails when the reader needs a library the build machine lacks, or over the budget, 1 MB.
#   sh adddiscread.sh ROOT READER [BUILDER]   (as root: ROOT is the base layer's tree; READER the built rudolf-discread;
#                                             BUILDER the built rudolf-dvdcss)
# GPL-2.0-or-later.
set -e
ROOT=$1; RD=$2; DC=${3:-}; [ -d "$ROOT" ] && [ -x "$RD" ] && { [ -z "$DC" ] || [ -x "$DC" ]; } || { echo "usage: adddiscread.sh ROOT READER [BUILDER]"; exit 2; }
MA=$(gcc -print-multiarch 2>/dev/null || true); [ -n "$MA" ] || MA=x86_64-linux-gnu
B=0; ADDED=""
mkdir -p "$ROOT/usr/lib/rudolf"
install -o root -g root -m 0755 "$RD" "$ROOT/usr/lib/rudolf/rudolf-discread"; B=$(stat -c %s "$RD")
for x in $(ldd "$RD" | awk '/=>/{print $3}'); do
	[ -e "$x" ] || { echo "adddiscread: the reader needs $x, which the build machine lacks"; exit 1; }
	n=$(basename "$x")
	[ -e "$ROOT$x" ] || [ -e "$ROOT/usr$x" ] || [ -e "$ROOT/usr/lib/$MA/$n" ] || [ -e "$ROOT/lib/$MA/$n" ] && continue
	mkdir -p "$ROOT/usr/lib/$MA"; cp -L "$x" "$ROOT/usr/lib/$MA/$n"; B=$((B + $(stat -L -c %s "$x"))); ADDED="$ADDED $n"
done
for f in passwd group; do [ -f "$ROOT/etc/$f" ] || { echo "adddiscread: $ROOT/etc/$f is missing"; exit 1; }; done
grep -q '^discread:' "$ROOT/etc/passwd" || echo "discread:x:953:953:DVD and CD reader (rudolf-discread):/nonexistent:/bin/false" >> "$ROOT/etc/passwd"
grep -q '^discread:' "$ROOT/etc/group" || echo "discread:x:953:" >> "$ROOT/etc/group"
if [ -n "$DC" ]; then
	install -o root -g root -m 0755 "$DC" "$ROOT/usr/lib/rudolf/rudolf-dvdcss"; B=$((B + $(stat -c %s "$DC")))
	grep -q '^dvdcssbuild:' "$ROOT/etc/passwd" || echo "dvdcssbuild:x:954:954:DVD playback's build (rudolf-dvdcss):/nonexistent:/bin/false" >> "$ROOT/etc/passwd"
	grep -q '^dvdcssbuild:' "$ROOT/etc/group" || echo "dvdcssbuild:x:954:" >> "$ROOT/etc/group"
fi
[ $B -lt 1048576 ] || { echo "adddiscread: the disc reader adds $((B / 1024)) KB to the base layer (${ADDED# }): over its 1 MB budget (docs/plan-1.6.4.md Part 18)"; exit 1; }
echo "$((B / 1024)) KB (rudolf-discread${DC:+, rudolf-dvdcss}${ADDED:+ and$ADDED})"
