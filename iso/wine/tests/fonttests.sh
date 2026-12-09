#!/bin/sh
# 1.6.4 Part 9, item 1: Wine's own font tests (dlls/gdi32/tests/font.c), run in an unpatched Wine and in Rudolf's, from the
# same gdi32_test.exe (built from the same source). Rudolf's Wine may not fail a check that the unpatched one passes: every
# "Test failed" line of Rudolf's run must also be in the unpatched run. (Checks that fail in both are the environment's, a
# container with few fonts, and are printed but not counted against the patch.)
# Usage:
#   fonttests.sh GDI32_TEST.EXE UNPATCHED_WINE PATCHED_WINE    both Wines, side by side, then the comparison
#   fonttests.sh run unpatched|patched GDI32_TEST.EXE WINE DIR one Wine; its results kept in DIR
#   fonttests.sh compare DIR                                   the comparison of the two runs kept in DIR
# The two-step form is for a check that tests Rudolf's Wine as it is installed: Debian's Wine is run first, then Rudolf's
# packages are installed over it and run at the same path (wine-patch-check.yml).
# Needs Xvfb. As root, Wine runs as the test user `negavg`. Starts only its own Xvfb and Wines, in prefixes of its own.
set -u
DSP=${DSP:-:118}

# run NAME EXE WINE DIR: the font tests' output in DIR/NAME.out, its "Test failed" lines (file:line: text) sorted in
# DIR/NAME.fail, its exit code in DIR/NAME.rc
run() {
	N=$1; EXE=$2; W=$3; D=$4
	command -v "$W" >/dev/null 2>&1 || { echo "SKIP: needs $W"; return 2; }
	command -v Xvfb >/dev/null 2>&1 || { echo "SKIP: needs Xvfb"; return 2; }
	[ -f "$EXE" ] || { echo "FAIL no $EXE"; return 1; }
	mkdir -p "$D"; chmod 755 "$D"
	T=$(mktemp -d /tmp/fonttests.XXXXXX); chmod 755 "$T"; cp "$EXE" "$T/gdi32_test.exe"; chmod 644 "$T/gdi32_test.exe"
	WUSER=
	if [ "$(id -u)" = 0 ]; then WUSER=negavg; id "$WUSER" >/dev/null 2>&1 || useradd -m "$WUSER"; chown -R "$WUSER" "$T"; fi
	asuser() { if [ -n "$WUSER" ]; then su "$WUSER" -s /bin/sh -c "$*"; else sh -c "$*"; fi; }
	Xvfb $DSP -screen 0 1024x768x24 -nolisten tcp >"$T/xvfb.log" 2>&1 & XP=$!
	i=0; while [ $i -lt 40 ] && [ ! -e "/tmp/.X11-unix/X${DSP#:}" ]; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
	E="HOME='$T' WINEPREFIX='$T/pfx' WINEDEBUG=-all DISPLAY=$DSP WINEDLLOVERRIDES='mscoree,mshtml='"
	WS=$(dirname "$(command -v "$W")"); WS=$( [ -x "$WS/wineserver" ] && echo "$WS/wineserver" || echo "$WS/wineserver64")
	# wineserver -w: wineboot's setup finished and the registry written before the tests run (as in negavg_t.sh)
	asuser "$E timeout 300 '$W' wineboot -i >'$T/boot.log' 2>&1; HOME='$T' WINEPREFIX='$T/pfx' timeout 180 '$WS' -w >>'$T/boot.log' 2>&1;
		cd '$T' && $E timeout 900 '$W' '$T/gdi32_test.exe' font >'$T/out' 2>&1; echo \$? >'$T/rc'"
	tr -d '\r' <"$T/out" >"$D/$N.out"
	cp "$T/rc" "$D/$N.rc" 2>/dev/null || echo none >"$D/$N.rc"
	grep 'Test failed' "$D/$N.out" | sed 's/^[0-9a-f]*:font: *//' | sort -u >"$D/$N.fail"
	"$W" --version >"$D/$N.ver" 2>/dev/null
	echo "- $N ($(cat "$D/$N.ver")): exit $(cat "$D/$N.rc"); $(grep -E '^[0-9a-f]+:font: [0-9]+ tests executed' "$D/$N.out" | tail -1 | sed 's/^[0-9a-f]*:font: //')"
	grep -q 'tests executed' "$D/$N.out" || { echo "   the prefix's start (last lines):"; tail -8 "$T/boot.log" | sed 's/^/     /'; }
	kill $XP 2>/dev/null; wait $XP 2>/dev/null
	asuser "HOME='$T' WINEPREFIX='$T/pfx' timeout 30 '$WS' -k" >/dev/null 2>&1
	rm -rf "$T"
	return 0
}

# compare DIR: Rudolf's Wine (patched) fails nothing the unpatched Wine passes
compare() {
	D=$1
	for n in unpatched patched; do [ -f "$D/$n.out" ] || { echo "FAIL no run of the $n Wine in $D"; return 1; }; done
	new=$(comm -13 "$D/unpatched.fail" "$D/patched.fail")
	both=$(comm -12 "$D/unpatched.fail" "$D/patched.fail" | wc -l)
	fixed=$(comm -23 "$D/unpatched.fail" "$D/patched.fail" | wc -l)
	echo "   failing in both (the environment's): $both; failing only in the unpatched Wine: $fixed"
	if ! grep -qE 'tests executed' "$D/unpatched.out"; then echo "FAIL the font tests did not run to their end in the unpatched Wine"; tail -20 "$D/unpatched.out"; return 1
	elif ! grep -qE 'tests executed' "$D/patched.out"; then echo "FAIL the font tests did not run to their end in Rudolf's Wine"; tail -20 "$D/patched.out"; return 1
	elif [ -n "$new" ]; then echo "FAIL checks that fail only in Rudolf's Wine:"; printf '%s\n' "$new" | sed 's/^/   /'; return 1
	fi
	echo "ok Wine's own font tests: Rudolf's Wine fails nothing the unpatched Wine passes"
}

case ${1:-} in
run) [ $# = 5 ] || { echo "usage: fonttests.sh run unpatched|patched GDI32_TEST.EXE WINE DIR"; exit 2; }
	case $2 in unpatched|patched) ;; *) echo "the run is named unpatched or patched"; exit 2;; esac
	run "$2" "$3" "$4" "$5"; rc=$?; [ $rc = 2 ] && exit 0; exit $rc;;
compare) [ $# = 2 ] || { echo "usage: fonttests.sh compare DIR"; exit 2; }
	compare "$2"; exit $?;;
*) [ $# = 3 ] || { echo "usage: fonttests.sh GDI32_TEST.EXE UNPATCHED_WINE PATCHED_WINE"; exit 2; }
	D=$(mktemp -d /tmp/fonttests-res.XXXXXX)
	run unpatched "$1" "$2" "$D"; a=$?; [ $a = 2 ] && { rm -rf "$D"; exit 0; }
	run patched "$1" "$3" "$D"; b=$?; [ $b = 2 ] && { rm -rf "$D"; exit 0; }
	compare "$D"; rc=$?
	rm -rf "$D"; exit $rc;;
esac
