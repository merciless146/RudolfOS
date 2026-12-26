#!/bin/sh
# Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 8): the user rudolf-display runs as (ci_release.sh and mkrootfs.sh run it):
#   etc/passwd, etc/group      rdisplay:x:960:960 (no home, no shell, in no other group: not input's or video's, which the accounts are in)
# Fails when 960 is somebody else's, or when anybody is in its group: whoever is could read every keyboard.
#   sh adddisplay.sh ROOT   (as root: ROOT is the base layer's tree)
# GPL-2.0-or-later.
set -e
ROOT=$1; [ -d "$ROOT" ] || { echo "usage: adddisplay.sh ROOT"; exit 2; }
for f in passwd group; do [ -f "$ROOT/etc/$f" ] || { echo "adddisplay: $ROOT/etc/$f is missing"; exit 1; }; done
grep -q '^rdisplay:' "$ROOT/etc/passwd" || echo "rdisplay:x:960:960:The display (rudolf-display):/nonexistent:/bin/false" >> "$ROOT/etc/passwd"
grep -q '^rdisplay:' "$ROOT/etc/group" || echo "rdisplay:x:960:" >> "$ROOT/etc/group"
grep -qx 'rdisplay:x:960:' "$ROOT/etc/group" || { echo "adddisplay: the group rdisplay is not as it should be: $(grep '^rdisplay:' "$ROOT/etc/group")"; exit 1; }
[ "$(awk -F: '$3==960 || $4==960' "$ROOT/etc/passwd" | wc -l)" = 1 ] && [ "$(awk -F: '$3==960' "$ROOT/etc/group" | wc -l)" = 1 ] || { echo "adddisplay: 960 is somebody else's too in $ROOT/etc"; exit 1; }
[ "$(grep '^rdisplay:' "$ROOT/etc/passwd" | cut -d: -f3,4,6,7)" = 960:960:/nonexistent:/bin/false ] || { echo "adddisplay: the user rdisplay is not as it should be"; exit 1; }
echo "rdisplay (960)"
