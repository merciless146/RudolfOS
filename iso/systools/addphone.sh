#!/bin/sh
# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 20, item 6): phones and cameras by USB in the base layer (ci_release.sh and mkrootfs.sh
# run it, the tests too):
#   usr/lib/rudolf/rudolf-phonefs    root's, 0755: started only by the drives helper's phone-open, as phonefs (below)
#   the libraries it links that ROOT does not have yet: libmtp, libgphoto2 with its port library, libexif, libltdl, libfuse3 (the
#                                    build machine's Ubuntu 24.04 packages, as every library in the image)
#   usr/lib/MA/libgphoto2/VER/ptp2.so, libgphoto2_port/VER/usb1.so   of libgphoto2's drivers only PTP over USB (cameras and iPhones): the old
#                                    makers' own ones, serial ports, PTP over the network and folders as cameras are left out
#   usr/lib/MA/gconv/UTF-16.so       file names on MTP are UTF-16 (glibc's converter, with its lines of gconv-modules, when missing)
#   usr/share/rudolf/mtp-usb-ids     the players libmtp knows that may not call themselves MTP (VVVV:PPPP a line, its 69-libmtp.hwdb)
#   etc/passwd, etc/group            phonefs:x:955:955 (no home, no shell, in no other group)
# No udev rules or hwdb of the packages: devplug and rudolf-phone.h find a phone, and only phone-open gives its node to phonefs.
# Prints what it added ("N KB (...)"); fails when something is missing on the build machine, or over the budget, 3 MB.
#   sh addphone.sh ROOT PHONEFS
# GPL-2.0-or-later.
set -e
ROOT=$1; PF=$2; [ -d "$ROOT" ] && [ -x "$PF" ] || { echo "usage: addphone.sh ROOT PHONEFS"; exit 2; }
MA=$(gcc -print-multiarch 2>/dev/null || true); [ -n "$MA" ] || MA=x86_64-linux-gnu
B=0; ADDED=""; L=/usr/lib/$MA
put() { mkdir -p "$(dirname "$2")"; cp -L "$1" "$2"; B=$((B + $(stat -L -c %s "$1"))); }
mkdir -p "$ROOT/usr/lib/rudolf" "$ROOT/usr/share/rudolf"
install -o root -g root -m 0755 "$PF" "$ROOT/usr/lib/rudolf/rudolf-phonefs"; B=$(stat -c %s "$PF")
P=$(ls -d $L/libgphoto2/*/ptp2.so 2>/dev/null | head -1); U=$(ls -d $L/libgphoto2_port/*/usb1.so 2>/dev/null | head -1); G=$L/gconv/UTF-16.so
H=$(ls /usr/lib/udev/hwdb.d/69-libmtp.hwdb /lib/udev/hwdb.d/69-libmtp.hwdb 2>/dev/null | head -1)
[ -f "$P" ] && [ -f "$U" ] && [ -f "$G" ] && [ -f "$H" ] || { echo "addphone: libgphoto2's drivers, libmtp's device list or glibc's UTF-16 is missing on the build machine (apt-get install libmtp-dev libgphoto2-dev libfuse3-dev libmtp-common)"; exit 1; }
for f in "$PF" "$P" "$U" /lib/$MA/libgcc_s.so.1; do for x in $(ldd "$f" | awk '/=>/{print $3}') $(case $f in */libgcc_s*) echo $f;; esac); do
	[ -e "$x" ] || { echo "addphone: $f needs $x, which the build machine lacks"; exit 1; }
	n=$(basename "$x"); if [ -e "$ROOT$x" ] || [ -e "$ROOT/usr$x" ] || [ -e "$ROOT/usr/lib/$MA/$n" ] || [ -e "$ROOT/lib/$MA/$n" ]; then continue; fi
	put "$x" "$ROOT/usr/lib/$MA/$n"; ADDED="$ADDED $n"
done; done
put "$P" "$ROOT$P"; put "$U" "$ROOT$U"
[ -e "$ROOT$G" ] || put "$G" "$ROOT$G"
if [ ! -e "$ROOT$L/gconv/gconv-modules" ] && [ ! -e "$ROOT$L/gconv/gconv-modules.cache" ]; then
	grep -hE '^(alias|module).*UTF-?16' $L/gconv/gconv-modules > "$ROOT$L/gconv/gconv-modules"; [ -s "$ROOT$L/gconv/gconv-modules" ] || { echo "addphone: no UTF-16 lines in $L/gconv/gconv-modules"; exit 1; }
fi
sed -n 's/^usb:v\([0-9A-Fa-f]\{4\}\)p\([0-9A-Fa-f]\{4\}\).*/\1:\2/p' "$H" | tr 'a-f' 'A-F' | sort -u > "$ROOT/usr/share/rudolf/mtp-usb-ids"
I=$(wc -l < "$ROOT/usr/share/rudolf/mtp-usb-ids"); [ "$I" -gt 100 ] || { echo "addphone: $H has no devices in the form expected"; exit 1; }
B=$((B + $(stat -c %s "$ROOT/usr/share/rudolf/mtp-usb-ids")))
for f in passwd group; do [ -f "$ROOT/etc/$f" ] || { echo "addphone: $ROOT/etc/$f is missing"; exit 1; }; done
grep -q '^phonefs:' "$ROOT/etc/passwd" || echo "phonefs:x:955:955:Phones and cameras by USB (rudolf-phonefs):/nonexistent:/bin/false" >> "$ROOT/etc/passwd"
grep -q '^phonefs:' "$ROOT/etc/group" || echo "phonefs:x:955:" >> "$ROOT/etc/group"
for f in passwd group; do [ "$(grep -c ':955:' "$ROOT/etc/$f")" = 1 ] || { echo "addphone: 955 is somebody else's in $ROOT/etc/$f"; exit 1; }; done
[ $B -lt 3145728 ] || { echo "addphone: phones and cameras add $((B / 1024)) KB to the base layer (${ADDED# }): over the 3 MB budget (docs/plan-1.6.4.md Part 20)"; exit 1; }
echo "$((B / 1024)) KB (rudolf-phonefs, libgphoto2's PTP driver, $I players' ids${ADDED:+ and$ADDED})"
