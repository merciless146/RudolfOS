#!/bin/sh
# Rudolf OS 1.6.3 (docs/plan-1.6.3.md Part 19, item 1): may a beta be promoted to stable without computers on stable losing
# a system extension built with every release (NVIDIA's driver)? Each release says what was built for it in its
# extensions.txt (systools/ci_exts.sh: "built NAME VERSION ..." or "kept NAME VERSION", "failed NAME ..."). Every extension
# stable's release has must be built for the new one too; a stable release without the file (before 1.6.3 Part 19) has
# none to lose. Used by rudolf-release2.yml's promote step.
#   sh extpromote.sh STABLE_EXTENSIONS_TXT NEW_EXTENSIONS_TXT     exit 0: it may be promoted; 1: it may not (said why)
# GPL-2.0-or-later.
OLD=$1; NEW=$2
has() { awk -v n="$2" '($1=="built"||$1=="kept")&&$2==n{f=1} END{exit !f}' "$1" 2>/dev/null; }
H=$(awk '$1=="built"||$1=="kept"{print $2}' "$OLD" 2>/dev/null | sort -u)
[ -n "$H" ] || { echo "stable has no system extensions built with its release: nothing to lose"; exit 0; }
miss=; for n in $H; do has "$NEW" "$n" || miss="$miss $n"; done
if [ -n "$miss" ]; then
	why=; for n in $miss; do w=$(awk -v n="$n" '$1=="failed"&&$2==n{$1=$2=$3="";sub(/^ +/,"");print;exit}' "$NEW" 2>/dev/null); why="$why $n${w:+ ($w)}"; done
	[ -f "$NEW" ] || why="$why (the release has no extensions.txt: it was built before 1.6.3 Part 19, or its extensions step did not finish)"
	echo "not built for this release:$why. Computers on stable using it would update to the open driver: build it (extensions.yml) or make a new release, then promote."
	exit 1
fi
echo "the system extensions stable has ($(echo $H)) are built for this release too"
