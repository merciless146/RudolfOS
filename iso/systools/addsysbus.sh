#!/bin/sh
# Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 10, item 2): the system D-Bus that Debian sees, in the base layer (ci_release.sh and mkrootfs.sh run it,
# the tests too):
#   usr/lib/rudolf/rudolf-sysbus    root's, 0755: started by rudolf-debian with a signed-in account's Debian, by nothing else
#   etc/passwd, etc/group           debbus:x:964:964 (no home, no shell, in no other group): the process that speaks with Debian's programs
# Prints what it added; fails when something is missing, or over the budget, 128 KB.
#   sh addsysbus.sh ROOT SYSBUS
# GPL-2.0-or-later.
set -e
ROOT=$1; SB=$2; [ -d "$ROOT" ] && [ -x "$SB" ] || { echo "usage: addsysbus.sh ROOT SYSBUS"; exit 2; }
B=$(stat -c %s "$SB"); [ "$B" -lt 131072 ] || { echo "addsysbus: rudolf-sysbus is $((B / 1024)) KB: over the 128 KB budget (docs/plan-1.6.5.md Part 10)"; exit 1; }
for f in passwd group; do [ -f "$ROOT/etc/$f" ] || { echo "addsysbus: $ROOT/etc/$f is missing"; exit 1; }; done
mkdir -p "$ROOT/usr/lib/rudolf"; install -o root -g root -m 0755 "$SB" "$ROOT/usr/lib/rudolf/rudolf-sysbus"
grep -q '^debbus:' "$ROOT/etc/passwd" || echo "debbus:x:964:964:Debian's system D-Bus (rudolf-sysbus):/nonexistent:/bin/false" >> "$ROOT/etc/passwd"
grep -q '^debbus:' "$ROOT/etc/group" || echo "debbus:x:964:" >> "$ROOT/etc/group"
grep -qx 'debbus:x:964:' "$ROOT/etc/group" || { echo "addsysbus: the group debbus is not as it should be: $(grep '^debbus:' "$ROOT/etc/group")"; exit 1; }
grep -q '^debbus:x:964:964:' "$ROOT/etc/passwd" || { echo "addsysbus: the user debbus is not as it should be: $(grep '^debbus:' "$ROOT/etc/passwd")"; exit 1; }
for f in passwd group; do [ "$(grep -c ':964:' "$ROOT/etc/$f")" = 1 ] || { echo "addsysbus: 964 is somebody else's in $ROOT/etc/$f"; exit 1; }; done
echo "$((B / 1024)) KB (rudolf-sysbus)"
