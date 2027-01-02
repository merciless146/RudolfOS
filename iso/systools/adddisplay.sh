#!/bin/sh
# Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 8): the users rudolf-display and the X server run as (ci_release.sh and mkrootfs.sh run it):
#   etc/passwd, etc/group      rdisplay:x:960:960 and rxorg:x:962:962 (no home, no shell, in no other group: not input's or video's, which the accounts are in)
# Fails when 960 or 962 is somebody else's, or when anybody is in their groups: whoever is could read every keyboard, or the whole screen.
#   sh adddisplay.sh ROOT   (as root: ROOT is the base layer's tree)
# GPL-2.0-or-later.
set -e
ROOT=$1; [ -d "$ROOT" ] || { echo "usage: adddisplay.sh ROOT"; exit 2; }
for f in passwd group; do [ -f "$ROOT/etc/$f" ] || { echo "adddisplay: $ROOT/etc/$f is missing"; exit 1; }; done
add() {   # NAME NUMBER WHAT
	grep -q "^$1:" "$ROOT/etc/passwd" || echo "$1:x:$2:$2:$3:/nonexistent:/bin/false" >> "$ROOT/etc/passwd"
	grep -q "^$1:" "$ROOT/etc/group" || echo "$1:x:$2:" >> "$ROOT/etc/group"
	grep -qx "$1:x:$2:" "$ROOT/etc/group" || { echo "adddisplay: the group $1 is not as it should be: $(grep "^$1:" "$ROOT/etc/group")"; exit 1; }
	[ "$(awk -F: -v n=$2 '$3==n || $4==n' "$ROOT/etc/passwd" | wc -l)" = 1 ] && [ "$(awk -F: -v n=$2 '$3==n' "$ROOT/etc/group" | wc -l)" = 1 ] || { echo "adddisplay: $2 is somebody else's too in $ROOT/etc"; exit 1; }
	[ "$(grep "^$1:" "$ROOT/etc/passwd" | cut -d: -f3,4,6,7)" = "$2:$2:/nonexistent:/bin/false" ] || { echo "adddisplay: the user $1 is not as it should be"; exit 1; }
}
add rdisplay 960 "The display (rudolf-display)"
add rxorg 962 "The X server (Xorg, Xvfb)"
echo "rdisplay (960), rxorg (962)"
