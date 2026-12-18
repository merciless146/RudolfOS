#!/bin/sh
# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 20, item 8): cloud storage (WebDAV, Nextcloud) in the base layer (ci_release.sh and mkrootfs.sh
# run it, the tests too):
#   usr/lib/rudolf/rudolf-davfs     root's, 0755: started by the drives helper's cloud-open as davfs (below), and by rudolfd as nobody
#   the libraries it links that ROOT does not have yet: libfuse3 (with phones and cameras it is there already); libcurl and the system's
#                                   certificate authorities, which it loads, are the base layer's own (rudolf-update's): checked here
#   etc/passwd, etc/group           davfs:x:957:957 (no home, no shell, in no other group)
# No new program of anyone else's: the HTTPS is libcurl's, the WebDAV and Nextcloud's sign-in rudolf-davfs's own.
# Prints what it added ("N KB (...)"); fails when something is missing, or over the budget, 512 KB.
#   sh addcloud.sh ROOT DAVFS
# GPL-2.0-or-later.
set -e
ROOT=$1; DF=$2; [ -d "$ROOT" ] && [ -x "$DF" ] || { echo "usage: addcloud.sh ROOT DAVFS"; exit 2; }
MA=$(gcc -print-multiarch 2>/dev/null || true); [ -n "$MA" ] || MA=x86_64-linux-gnu
B=0; ADDED=""
mkdir -p "$ROOT/usr/lib/rudolf"
install -o root -g root -m 0755 "$DF" "$ROOT/usr/lib/rudolf/rudolf-davfs"; B=$(stat -c %s "$DF")
for x in $(ldd "$DF" | awk '/=>/{print $3}'); do
	[ -e "$x" ] || { echo "addcloud: rudolf-davfs needs $x, which the build machine lacks"; exit 1; }
	n=$(basename "$x"); if [ -e "$ROOT$x" ] || [ -e "$ROOT/usr$x" ] || [ -e "$ROOT/usr/lib/$MA/$n" ] || [ -e "$ROOT/lib/$MA/$n" ]; then continue; fi
	mkdir -p "$ROOT/usr/lib/$MA"; cp -L "$x" "$ROOT/usr/lib/$MA/$n"; B=$((B + $(stat -L -c %s "$x"))); ADDED="$ADDED $n"
done
ls "$ROOT"/usr/lib/$MA/libcurl.so.4* "$ROOT"/lib/$MA/libcurl.so.4* >/dev/null 2>&1 || { echo "addcloud: $ROOT has no libcurl.so.4 (rudolf-davfs loads it, as rudolf-update does)"; exit 1; }
[ -s "$ROOT/etc/ssl/certs/ca-certificates.crt" ] || { echo "addcloud: $ROOT has no /etc/ssl/certs/ca-certificates.crt"; exit 1; }
for f in passwd group; do [ -f "$ROOT/etc/$f" ] || { echo "addcloud: $ROOT/etc/$f is missing"; exit 1; }; done
grep -q '^davfs:' "$ROOT/etc/passwd" || echo "davfs:x:957:957:Cloud storage (rudolf-davfs):/nonexistent:/bin/false" >> "$ROOT/etc/passwd"
grep -q '^davfs:' "$ROOT/etc/group" || echo "davfs:x:957:" >> "$ROOT/etc/group"
for f in passwd group; do [ "$(grep -c ':957:' "$ROOT/etc/$f")" = 1 ] || { echo "addcloud: 957 is somebody else's in $ROOT/etc/$f"; exit 1; }; done
[ $B -lt 524288 ] || { echo "addcloud: cloud storage adds $((B / 1024)) KB to the base layer (${ADDED# }): over the 512 KB budget (docs/plan-1.6.4.md Part 20)"; exit 1; }
echo "$((B / 1024)) KB (rudolf-davfs${ADDED:+ and$ADDED})"
