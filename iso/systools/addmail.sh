#!/bin/sh
# Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 12): Dasher's mail helper in the base layer (ci_release.sh and mkrootfs.sh run it, the tests too):
#   usr/lib/rudolf/rudolf-mail      root's, 0755: started by the accounts helper as rmail (below), told what it is for by it alone. Nothing starts
#                                   it until Dasher is offered (sys/rudolfd-mail.inc: MAIL_OFFER)
#   etc/passwd, etc/group           rmail:x:963:963 (no home, no shell, in no other group)
# OpenSSL and the system's certificate authorities, which it uses, are the base layer's own (rudolf-update's): checked here.
# Prints what it added; fails when something is missing, or over the budget, 128 KB.
#   sh addmail.sh ROOT MAIL
# GPL-2.0-or-later.
set -e
ROOT=$1; RM=$2; [ -d "$ROOT" ] && [ -x "$RM" ] || { echo "usage: addmail.sh ROOT MAIL"; exit 2; }
MA=$(gcc -print-multiarch 2>/dev/null || true); [ -n "$MA" ] || MA=x86_64-linux-gnu
B=$(stat -c %s "$RM"); [ "$B" -lt 131072 ] || { echo "addmail: rudolf-mail is $((B / 1024)) KB: over the 128 KB budget (docs/plan-1.6.5.md Part 12)"; exit 1; }
for x in $(ldd "$RM" | awk '/=>/{print $3}'); do
	[ -e "$ROOT$x" ] || [ -e "$ROOT/usr$x" ] || [ -e "$ROOT/usr/lib/$MA/$(basename "$x")" ] || [ -e "$ROOT/lib/$MA/$(basename "$x")" ] || { echo "addmail: rudolf-mail needs $x, which the base layer does not have"; exit 1; }
done
[ -s "$ROOT/etc/ssl/certs/ca-certificates.crt" ] || { echo "addmail: $ROOT has no /etc/ssl/certs/ca-certificates.crt"; exit 1; }
for f in passwd group; do [ -f "$ROOT/etc/$f" ] || { echo "addmail: $ROOT/etc/$f is missing"; exit 1; }; done
mkdir -p "$ROOT/usr/lib/rudolf"; install -o root -g root -m 0755 "$RM" "$ROOT/usr/lib/rudolf/rudolf-mail"
grep -q '^rmail:' "$ROOT/etc/passwd" || echo "rmail:x:963:963:Email (rudolf-mail):/nonexistent:/bin/false" >> "$ROOT/etc/passwd"
grep -q '^rmail:' "$ROOT/etc/group" || echo "rmail:x:963:" >> "$ROOT/etc/group"
grep -qx 'rmail:x:963:' "$ROOT/etc/group" || { echo "addmail: the group rmail is not as it should be: $(grep '^rmail:' "$ROOT/etc/group")"; exit 1; }
grep -q '^rmail:x:963:963:' "$ROOT/etc/passwd" || { echo "addmail: the user rmail is not as it should be: $(grep '^rmail:' "$ROOT/etc/passwd")"; exit 1; }
for f in passwd group; do [ "$(grep -c ':963:' "$ROOT/etc/$f")" = 1 ] || { echo "addmail: 963 is somebody else's in $ROOT/etc/$f"; exit 1; }; done
echo "$((B / 1024)) KB (rudolf-mail)"
