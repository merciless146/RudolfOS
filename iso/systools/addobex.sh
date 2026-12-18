#!/bin/sh
# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 20, item 7): files by Bluetooth in the base layer (ci_release.sh and mkrootfs.sh run it, the
# tests too):
#   usr/lib/rudolf/rudolf-obex            root's, 0755: started only by the drives helper (rudolf-drives-obex.inc), as obex (below)
#   usr/libexec/bluetooth/obexd           BlueZ's OBEX program (the build machine's Ubuntu 24.04 package, as bluetoothd): started only by rudolf-obex
#   the libraries they link that ROOT does not have yet (libical)
#   usr/lib/MA/gconv/UTF-16.so            file names in OBEX are UTF-16 (glibc's converter, with its lines of gconv-modules, when missing)
#   etc/passwd, etc/group                 obex:x:956:956 (no home, no shell, in no other group)
# Not its D-Bus service file or systemd unit: nothing else may start it, and it is on no account's session bus.
# Prints what it added ("N KB (...)"); fails when something is missing on the build machine, or over the budget, 2 MB.
#   sh addobex.sh ROOT RUDOLF-OBEX
# GPL-2.0-or-later.
set -e
ROOT=$1; OX=$2; [ -d "$ROOT" ] && [ -x "$OX" ] || { echo "usage: addobex.sh ROOT RUDOLF-OBEX"; exit 2; }
MA=$(gcc -print-multiarch 2>/dev/null || true); [ -n "$MA" ] || MA=x86_64-linux-gnu
D=/usr/libexec/bluetooth/obexd; B=0; ADDED=""
[ -x $D ] || { echo "addobex: obexd is missing on the build machine (apt-get install bluez-obexd)"; exit 1; }
put() { mkdir -p "$(dirname "$2")"; cp -L "$1" "$2"; B=$((B + $(stat -L -c %s "$1"))); }
mkdir -p "$ROOT/usr/lib/rudolf" "$ROOT/usr/libexec/bluetooth"
install -o root -g root -m 0755 "$OX" "$ROOT/usr/lib/rudolf/rudolf-obex"; install -o root -g root -m 0755 $D "$ROOT$D"; B=$(($(stat -c %s "$OX") + $(stat -c %s $D)))
for f in "$OX" $D; do for x in $(ldd "$f" | awk '/=>/{print $3}'); do
	[ -e "$x" ] || { echo "addobex: $f needs $x, which the build machine lacks"; exit 1; }
	n=$(basename "$x"); if [ -e "$ROOT$x" ] || [ -e "$ROOT/usr$x" ] || [ -e "$ROOT/usr/lib/$MA/$n" ] || [ -e "$ROOT/lib/$MA/$n" ]; then continue; fi
	put "$x" "$ROOT/usr/lib/$MA/$n"; ADDED="$ADDED $n"
done; done
# file names in OBEX are UTF-16 (obexd converts them with glibc's iconv): its converter and its lines of gconv-modules, when missing (addphone.sh
# adds the same for phones; a build without phones still needs them here)
G=/usr/lib/$MA/gconv/UTF-16.so; [ -f $G ] || { echo "addobex: glibc's UTF-16 converter is missing on the build machine"; exit 1; }
[ -e "$ROOT$G" ] || { put $G "$ROOT$G"; ADDED="$ADDED UTF-16.so"; }
if [ ! -e "$ROOT/usr/lib/$MA/gconv/gconv-modules" ] && [ ! -e "$ROOT/usr/lib/$MA/gconv/gconv-modules.cache" ]; then
	grep -hE '^(alias|module).*UTF-?16' /usr/lib/$MA/gconv/gconv-modules > "$ROOT/usr/lib/$MA/gconv/gconv-modules"; [ -s "$ROOT/usr/lib/$MA/gconv/gconv-modules" ] || { echo "addobex: no UTF-16 lines in gconv-modules"; exit 1; }
elif [ -e "$ROOT/usr/lib/$MA/gconv/gconv-modules" ] && ! grep -q 'UTF-16' "$ROOT/usr/lib/$MA/gconv/gconv-modules"; then
	grep -hE '^(alias|module).*UTF-?16' /usr/lib/$MA/gconv/gconv-modules >> "$ROOT/usr/lib/$MA/gconv/gconv-modules"
fi
for f in passwd group; do [ -f "$ROOT/etc/$f" ] || { echo "addobex: $ROOT/etc/$f is missing"; exit 1; }; done
grep -q '^obex:' "$ROOT/etc/passwd" || echo "obex:x:956:956:Files by Bluetooth (rudolf-obex, obexd):/nonexistent:/bin/false" >> "$ROOT/etc/passwd"
grep -q '^obex:' "$ROOT/etc/group" || echo "obex:x:956:" >> "$ROOT/etc/group"
for f in passwd group; do [ "$(grep -c ':956:' "$ROOT/etc/$f")" = 1 ] || { echo "addobex: 956 is somebody else's in $ROOT/etc/$f"; exit 1; }; done
[ $B -lt 2097152 ] || { echo "addobex: files by Bluetooth add $((B / 1024)) KB to the base layer (${ADDED# }): over the 2 MB budget (docs/plan-1.6.4.md Part 20)"; exit 1; }
echo "$((B / 1024)) KB (rudolf-obex, obexd${ADDED:+ and$ADDED})"
