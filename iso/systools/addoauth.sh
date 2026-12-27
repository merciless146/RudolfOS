#!/bin/sh
# Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b): the shared sign-in to Google, Microsoft and Dropbox in the base layer (ci_release.sh
# and mkrootfs.sh run it, the tests too):
#   usr/lib/rudolf/rudolf-oauth     root's, 0755: started by the accounts helper as oauth (below), told what it is for by it alone
#   etc/passwd, etc/group           oauth:x:961:961 (no home, no shell, in no other group)
# libcurl and the system's certificate authorities, which it loads, are the base layer's own (rudolf-update's): checked here.
# Prints what it added; fails when something is missing, or over the budget, 128 KB.
#   sh addoauth.sh ROOT OAUTH
# GPL-2.0-or-later.
set -e
ROOT=$1; OA=$2; [ -d "$ROOT" ] && [ -x "$OA" ] || { echo "usage: addoauth.sh ROOT OAUTH"; exit 2; }
MA=$(gcc -print-multiarch 2>/dev/null || true); [ -n "$MA" ] || MA=x86_64-linux-gnu
mkdir -p "$ROOT/usr/lib/rudolf"
install -o root -g root -m 0755 "$OA" "$ROOT/usr/lib/rudolf/rudolf-oauth"; B=$(stat -c %s "$OA")
for x in $(ldd "$OA" | awk '/=>/{print $3}'); do
	[ -e "$ROOT$x" ] || [ -e "$ROOT/usr$x" ] || [ -e "$ROOT/usr/lib/$MA/$(basename "$x")" ] || [ -e "$ROOT/lib/$MA/$(basename "$x")" ] || { echo "addoauth: rudolf-oauth needs $x, which the base layer does not have"; exit 1; }
done
[ -e "$ROOT/usr/lib/$MA/libcurl.so.4" ] || [ -L "$ROOT/usr/lib/$MA/libcurl.so.4" ] || [ -e "$ROOT/lib/$MA/libcurl.so.4" ] || { echo "addoauth: $ROOT has no libcurl.so.4 (rudolf-oauth loads it, as rudolf-update does)"; exit 1; }
[ -s "$ROOT/etc/ssl/certs/ca-certificates.crt" ] || { echo "addoauth: $ROOT has no /etc/ssl/certs/ca-certificates.crt"; exit 1; }
for f in passwd group; do [ -f "$ROOT/etc/$f" ] || { echo "addoauth: $ROOT/etc/$f is missing"; exit 1; }; done
grep -q '^oauth:' "$ROOT/etc/passwd" || echo "oauth:x:961:961:Sign-in to online services (rudolf-oauth):/nonexistent:/bin/false" >> "$ROOT/etc/passwd"
grep -q '^oauth:' "$ROOT/etc/group" || echo "oauth:x:961:" >> "$ROOT/etc/group"
grep -qx 'oauth:x:961:' "$ROOT/etc/group" || { echo "addoauth: the group oauth is not as it should be: $(grep '^oauth:' "$ROOT/etc/group")"; exit 1; }
for f in passwd group; do [ "$(grep -c ':961:' "$ROOT/etc/$f")" = 1 ] || { echo "addoauth: 961 is somebody else's in $ROOT/etc/$f"; exit 1; }; done
[ $B -lt 131072 ] || { echo "addoauth: rudolf-oauth is $((B / 1024)) KB: over the 128 KB budget (docs/plan-1.6.5.md Part 14)"; exit 1; }
echo "$((B / 1024)) KB (rudolf-oauth)"
