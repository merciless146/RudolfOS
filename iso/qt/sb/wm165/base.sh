#!/bin/sh
# Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 8): a release's base layer with one source tree's window manager and what goes with it: its
# rudolf-display, rudolfd, rudolf-memguard and rudolf-native, everything in sys/root, and rudolf-display's user where the tree has one.
# Made for main and for a change, so that wm165_t.py and cfg164_t.py measure the two against each other. Tests only: never a release.
#   sudo sh base.sh RELEASE-DIR ISO-DIR OUT.sfs     (squashfs-tools, gcc, libx11-dev, libxtst6..., libwebkit2gtk-4.1-dev, zlib1g-dev)
set -e
REL=$1; I=$(realpath "$2"); OUT=$(realpath -m "$3"); MA=$(gcc -print-multiarch); W=$(mktemp -d "$(dirname "$OUT")/base.XXXXXX"); trap 'rm -rf "$W"' EXIT
unsquashfs -q -n -d "$W/r" "$REL/base.sfs" >/dev/null; R=$W/r
cd "$I"; HARD=; [ -f systools/hardflags.sh ] && . systools/hardflags.sh
gcc -O2 $HARD -w -o "$R/usr/bin/rudolf-display" sys/rudolf-display.c -lX11 /usr/lib/$MA/libXtst.so.6 /usr/lib/$MA/libXfixes.so.3 /usr/lib/$MA/libXrandr.so.2 -lm
gcc -O2 $HARD -w -o "$R/usr/bin/rudolfd" sys/rudolfd.c -Wl,-Bstatic -lz -Wl,-Bdynamic
gcc -O2 $HARD -w -o "$R/usr/bin/rudolf-memguard" sys/rudolf-memguard.c
[ -e "$R/usr/bin/rudolf-native" ] && gcc -O2 $HARD -w -o "$R/usr/bin/rudolf-native" sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm
cp -a sys/root/. "$R/"; [ -f systools/adddisplay.sh ] && sh systools/adddisplay.sh "$R"
mksquashfs "$R" "$OUT" -comp zstd -Xcompression-level 6 -b 256K -noappend -all-root -quiet -no-progress >/dev/null
echo "$(basename "$OUT"): $(stat -c %s "$OUT") bytes, from $I"
