#!/bin/sh
# 1.6.4 Part 9, item 1: Wine's own font tests (dlls/gdi32/tests/font.c), run in an unpatched Wine and in Rudolf's, from the
# same gdi32_test.exe (built from the same source). Rudolf's Wine may not fail a check that the unpatched one passes: every
# "Test failed" line of Rudolf's run must also be in the unpatched run. (Checks that fail in both are the environment's, a
# container with few fonts, and are printed but not counted against the patch.)
# Usage: fonttests.sh GDI32_TEST.EXE UNPATCHED_WINE PATCHED_WINE
# Needs Xvfb. As root, Wine runs as the test user `negavg`. Starts only its own Xvfb and Wines, in prefixes of its own.
set -u
EXE=$1; A=$2; B=$3; DSP=${DSP:-:118}
for c in "$A" "$B" Xvfb; do command -v "$c" >/dev/null 2>&1 || { echo "SKIP: needs $c"; exit 0; }; done
[ -f "$EXE" ] || { echo "FAIL no $EXE"; exit 1; }
T=$(mktemp -d /tmp/fonttests.XXXXXX); chmod 755 "$T"; cp "$EXE" "$T/gdi32_test.exe"; chmod 644 "$T/gdi32_test.exe"
WUSER=
if [ "$(id -u)" = 0 ]; then WUSER=negavg; id "$WUSER" >/dev/null 2>&1 || useradd -m "$WUSER"; chown -R "$WUSER" "$T"; fi
asuser() { if [ -n "$WUSER" ]; then su "$WUSER" -s /bin/sh -c "$*"; else sh -c "$*"; fi; }
Xvfb $DSP -screen 0 1024x768x24 -nolisten tcp >"$T/xvfb.log" 2>&1 & XP=$!
i=0; while [ $i -lt 40 ] && [ ! -e "/tmp/.X11-unix/X${DSP#:}" ]; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
# run NAME WINE: the font tests' output in $T/NAME.out, its "Test failed" lines (file:line: text) sorted in $T/NAME.fail
run() {
	asuser "HOME='$T' WINEPREFIX='$T/pfx-$1' WINEDEBUG=-all DISPLAY=$DSP WINEDLLOVERRIDES='mscoree,mshtml=' timeout 300 '$2' wineboot -i >/dev/null 2>&1;
		cd '$T' && HOME='$T' WINEPREFIX='$T/pfx-$1' WINEDEBUG=-all DISPLAY=$DSP WINEDLLOVERRIDES='mscoree,mshtml=' \
		timeout 900 '$2' '$T/gdi32_test.exe' font >'$T/$1.out' 2>&1; echo \$? >'$T/$1.rc'"
	tr -d '\r' <"$T/$1.out" | grep 'Test failed' | sed 's/^[0-9a-f]*:font: *//' | sort -u >"$T/$1.fail"
	echo "- $1 ($("$2" --version 2>/dev/null)): exit $(cat "$T/$1.rc"); $(tr -d '\r' <"$T/$1.out" | grep -E '^[0-9a-f]+:font: [0-9]+ tests executed' | tail -1 | sed 's/^[0-9a-f]*:font: //')"
}
run unpatched "$A"
run patched "$B"
kill $XP 2>/dev/null; wait $XP 2>/dev/null
new=$(comm -13 "$T/unpatched.fail" "$T/patched.fail")
both=$(comm -12 "$T/unpatched.fail" "$T/patched.fail" | wc -l)
fixed=$(comm -23 "$T/unpatched.fail" "$T/patched.fail" | wc -l)
ran=$(grep -cE 'tests executed' "$T/patched.out")
echo "   failing in both (the environment's): $both; failing only in the unpatched Wine: $fixed"
rc=0
if [ "$ran" = 0 ]; then echo "FAIL the font tests did not run to their end in Rudolf's Wine"; tail -20 "$T/patched.out"; rc=1
elif [ -n "$new" ]; then echo "FAIL checks that fail only in Rudolf's Wine:"; printf '%s\n' "$new" | sed 's/^/   /'; rc=1
else echo "ok Wine's own font tests: Rudolf's Wine fails nothing the unpatched Wine passes"; fi
rm -rf "$T"
exit $rc
