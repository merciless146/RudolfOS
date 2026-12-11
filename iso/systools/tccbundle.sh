#!/bin/sh
# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 18, item 6): TinyCC's bundle for "DVD playback (libdvdcss)" (the Library's
# rudolf-dvdcss, kind dvdcss): a compiler that builds libdvdcss on the person's computer and nothing more. Built from TinyCC's
# own source at a pinned commit and THIS machine's glibc and Linux headers, so it must run on the machine Rudolf OS's base is
# built on (Ubuntu 24.04, glibc 2.39: the image's libraries are that machine's).
#   OUT/tcc                    the compiler; its paths are relative to the bundle ({B}: rudolf-dvdcss runs it with -B OUT)
#   OUT/include/               TinyCC's own headers (stddef.h, stdarg.h, ...)
#   OUT/sysinc/                the glibc and Linux headers libdvdcss's sources include (tccbundle.headers), nothing else
#   OUT/crt/                   crti.o, crtn.o, libc_nonshared.a, libtcc1.a, and libc.so (a linker script: the system's
#                              libc.so.6 and libc_nonshared.a)
# No CSS code, and nothing of libdvdcss: the bundle is a compiler. Prints "glibc 2.N" (the PKGINFO's glibc line) at the end.
#   sh tccbundle.sh OUT [TINYCC_SOURCE]    (TINYCC_SOURCE: a TinyCC checkout at TCC_COMMIT; cloned from GitHub when left out)
# GPL-2.0-or-later.
set -e
TCC_COMMIT=79ba990875c3c316f8cd06672896063e38f40887   # (TinyCC mob, 2026-11-28: the commit Part 18 checked byte for byte)
OUT=$1; SRC=${2:-}
[ -n "$OUT" ] || { echo "usage: tccbundle.sh OUT [TINYCC_SOURCE]"; exit 2; }
HERE=$(cd "$(dirname "$0")" && pwd)
MA=$(gcc -print-multiarch 2>/dev/null || true); [ -n "$MA" ] || MA=x86_64-linux-gnu
W=$(mktemp -d /tmp/tccbundle.XXXXXX); trap 'rm -rf "$W"' EXIT
if [ -z "$SRC" ]; then
	git clone -q https://github.com/TinyCC/tinycc "$W/tinycc"; git -C "$W/tinycc" checkout -q "$TCC_COMMIT"; SRC=$W/tinycc
else cp -r "$SRC" "$W/tinycc"; SRC=$W/tinycc; fi
[ "$(git -C "$SRC" rev-parse HEAD 2>/dev/null)" = "$TCC_COMMIT" ] || { echo "tccbundle: the source is not TinyCC $TCC_COMMIT"; exit 1; }
# every path TinyCC uses is under the bundle ({B}); building its own libtcc1.a needs the headers there first
cd "$SRC"
mkdir -p sysinc crt
cp -r /usr/include/. sysinc/; cp -r "/usr/include/$MA/." sysinc/
cp "/usr/lib/$MA/crti.o" "/usr/lib/$MA/crtn.o" "/usr/lib/$MA/libc_nonshared.a" crt/
LIBC=/lib/$MA/libc.so.6; [ -e "$LIBC" ] || { echo "tccbundle: no $LIBC"; exit 1; }
printf 'GROUP ( %s libc_nonshared.a )\n' "$LIBC" > crt/libc.so
./configure --prefix=/nonexistent --tccdir=/nonexistent --crtprefix='{B}/crt' --libpaths='{B}/crt' \
	--sysincludepaths='{B}/include:{B}/sysinc' --config-bcheck=no --config-backtrace=no >/dev/null
make -s -j"$(nproc)" tcc libtcc1.a >/dev/null 2>&1 || make tcc libtcc1.a
rm -rf "$OUT"; mkdir -p "$OUT/crt" "$OUT/sysinc"
cp tcc "$OUT/tcc"; strip "$OUT/tcc" 2>/dev/null || true
cp -r include "$OUT/include"
cp crt/crti.o crt/crtn.o crt/libc_nonshared.a crt/libc.so libtcc1.a "$OUT/crt/"
while read -r h; do
	case "$h" in ''|'#'*) continue;; /*|*..*) echo "tccbundle: a header path that is not one: $h"; exit 1;; esac
	[ -f "sysinc/$h" ] || { echo "tccbundle: this machine has no $h"; exit 1; }
	mkdir -p "$OUT/sysinc/$(dirname "$h")"; cp -L "sysinc/$h" "$OUT/sysinc/$h"
done < "$HERE/tccbundle.headers"
find "$OUT" -type d -exec chmod 755 {} +; find "$OUT" -type f -exec chmod 644 {} +; chmod 755 "$OUT/tcc"
echo "TinyCC $(git rev-parse --short=7 HEAD): $(du -sk "$OUT" | cut -f1) KB, $(find "$OUT" -type f | wc -l) files"
echo "glibc $(ldd --version | head -1 | grep -o '[0-9]*\.[0-9]*$')"
