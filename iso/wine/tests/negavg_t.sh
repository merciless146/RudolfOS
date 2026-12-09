#!/bin/sh
# 1.6.4 Part 9, item 1: patch 0001's test (iso/wine/patches/0001-win32u-measure-a-zero-or-negative-average-width.patch).
# Starport GE drew its window titles mirror-image in Wine: its own font (Venacti Bold) stores its OS/2 average character width
# as -363, the game asks for a set width (lfWidth 5), and Wine divided the one by the other. This test makes a font of its own
# with the same -363 (negavg_font.py, fontTools; never a game's font), builds negavg.c with mingw-w64, and runs it in the Wine
# named by WINE under Xvfb: it draws "F" with a set width and says whether it came out upright or mirrored.
#   EXPECT=upright (the default): Rudolf's Wine, the patch applied. Fails if anything is drawn mirrored.
#   EXPECT=mirrored: an unpatched Wine (Debian's own), to show the test sees the fault the patch fixes. Fails if it does not.
# Control, upright in every Wine: the same font with a positive average width (500).
# Wine's own font tests (dlls/gdi32/tests/font.c) are run by the build (.github/workflows/wine-patch-check.yml), not here.
# Needs: wine (or WINE=path/to/wine), x86_64-w64-mingw32-gcc (MINGW=...), python3 with fontTools, Xvfb (or xvfb-run).
# Run as any user; as root, Wine runs as the test user `negavg` (Wine as root is not what an account gets).
# It starts only its own Xvfb and Wine, in a prefix of its own, and stops only what it started.
set -u
H=$(cd "$(dirname "$0")" && pwd)
WINE=${WINE:-wine}
MINGW=${MINGW:-x86_64-w64-mingw32-gcc}
EXPECT=${EXPECT:-upright}
DSP=${DSP:-:117}
PASS=0; FAIL=0
ok() { if [ "$2" = 1 ]; then PASS=$((PASS+1)); echo "ok $1"; else FAIL=$((FAIL+1)); echo "FAIL $1"; [ -n "${3:-}" ] && printf '   got: %s\n' "$3"; fi; }
case $EXPECT in upright|mirrored) ;; *) echo "EXPECT is upright or mirrored"; exit 2;; esac
for c in "$WINE" "$MINGW" python3 Xvfb; do
	command -v "$c" >/dev/null 2>&1 || { echo "SKIP: needs $c"; exit 0; }
done
python3 -c 'import fontTools' 2>/dev/null || { echo "SKIP: needs python3's fontTools"; exit 0; }
T=$(mktemp -d /tmp/negavg.XXXXXX); chmod 755 "$T"
WUSER=
if [ "$(id -u)" = 0 ]; then WUSER=negavg; id "$WUSER" >/dev/null 2>&1 || useradd -m "$WUSER"; fi
asuser() { if [ -n "$WUSER" ]; then su "$WUSER" -s /bin/sh -c "$*"; else sh -c "$*"; fi; }

echo "- the test's fonts and program"
python3 "$H/negavg_font.py" "$T/negavg.ttf" -363 >/dev/null || { echo "FAIL the font"; rm -rf "$T"; exit 1; }
python3 "$H/negavg_font.py" "$T/posavg.ttf" 500 >/dev/null || { echo "FAIL the control font"; rm -rf "$T"; exit 1; }
"$MINGW" -O2 -Wall -o "$T/negavg.exe" "$H/negavg.c" -lgdi32 2>"$T/cc" || { cat "$T/cc"; echo "FAIL the program's build"; rm -rf "$T"; exit 1; }
chmod 644 "$T"/*.ttf "$T/negavg.exe"
mkdir -p "$T/pfx"; [ -n "$WUSER" ] && chown -R "$WUSER" "$T"
WINEBIN=$(command -v "$WINE")
WSRV=${WINESERVER:-}
for w in "$WSRV" "$(dirname "$WINEBIN")/server/wineserver" "$(dirname "$WINEBIN")/wineserver" "$(dirname "$WINEBIN")/wineserver64" \
	"$(command -v wineserver 2>/dev/null)"; do [ -n "$w" ] && [ -x "$w" ] && { WSRV=$w; break; }; done
echo "- $("$WINEBIN" --version 2>/dev/null)"

Xvfb $DSP -screen 0 1024x768x24 -nolisten tcp >"$T/xvfb.log" 2>&1 & XP=$!
i=0; while [ $i -lt 40 ] && [ ! -e "/tmp/.X11-unix/X${DSP#:}" ]; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
# Wine's own complaints are kept (WINEDEBUG=fixme-all: its err: lines, not its fixme: ones) and shown when a step fails,
# with what was still running when a step ran out of time (a check run with nothing but "exit 124" says nothing).
WENV="HOME='$T' WINEPREFIX='$T/pfx' WINEDEBUG=fixme-all DISPLAY=$DSP WINEDLLOVERRIDES='mscoree,mshtml='"
# why NAME RC: what a failed step left behind
why() {
	[ "$2" = 124 ] && { echo "   it ran out of time; still running then:"
		{ ps -o pid,etime,args -u "${WUSER:-$(id -un)}" 2>/dev/null || echo "(no ps)"; } | sed 's/^/     /' | head -20; }
	[ -s "$T/$1" ] && { echo "   Wine said ($1, last lines):"; tr -d '\r' <"$T/$1" | tail -15 | sed 's/^/     /'; }
	return 0
}
# run FONT [EXTRA...]: the program's output; its exit code in $T/rc
run() {
	asuser "cd '$T' && $WENV timeout 180 '$WINEBIN' '$T/negavg.exe' 'Z:$T/$1' ${2:-} 2>'$T/wine.err'; echo \$? >'$T/rc'" | tr -d '\r'
	rc=$(cat "$T/rc" 2>/dev/null || echo none)
	[ "$rc" = 0 ] || [ "$rc" = 1 ] || why wine.err "$rc" >&2
}
stopall() {
	kill $XP 2>/dev/null; wait $XP 2>/dev/null
	asuser "HOME='$T' WINEPREFIX='$T/pfx' timeout 30 '$WSRV' -k" >/dev/null 2>&1
	rm -rf "$T"
}
echo "- the prefix"
# wineboot returns before its work is done: wineserver holds the new registry in memory and writes system.reg when it exits,
# and the services wineboot started go on setting up. Waiting for wineserver (-w) lets all of that finish before a program
# runs (without it, every program timed out in the check, and system.reg was not there yet to look at).
asuser "$WENV timeout 300 '$WINEBIN' wineboot -i >'$T/boot.log' 2>&1; echo \$? >'$T/bootrc'; \
	HOME='$T' WINEPREFIX='$T/pfx' timeout 180 '$WSRV' -w >>'$T/boot.log' 2>&1 || echo \"wineserver -w: \$?\" >'$T/bootrc'"
brc=$(cat "$T/bootrc" 2>/dev/null || echo none)
if [ "$brc" != 0 ] || [ ! -f "$T/pfx/system.reg" ]; then
	echo "FAIL the prefix: wineboot -i (then waiting for wineserver) gave $brc$([ -f "$T/pfx/system.reg" ] || echo ', and made no system.reg')"
	why boot.log "$brc"
	stopall; echo "negavg_t: $PASS passed, 1 failed (expected: $EXPECT)"; exit 1
fi

out=$(run negavg.ttf); rc=$(cat "$T/rc"); printf '%s\n' "$out" | sed 's/^/   /'
if [ "$EXPECT" = upright ]; then
	ok "the font with an average width of -363 is drawn upright at a set width" "$([ "$rc" = 0 ] && echo 1)" "exit $rc"
	big=$(printf '%s\n' "$out" | sed -n 's/^big: .*tmAveCharWidth \(-\{0,1\}[0-9]*\) .*/\1/p')
	ok "its average width as GetTextMetrics gives it is the width asked for (24, give or take one)" \
		"$([ -n "$big" ] && [ "$big" -ge 23 ] && [ "$big" -le 25 ] && echo 1)" "$big"
else
	ok "an unpatched Wine draws the font with an average width of -363 mirrored (the fault the patch fixes)" "$([ "$rc" = 1 ] && echo 1)" "exit $rc"
fi
out=$(run posavg.ttf); rc=$(cat "$T/rc")
ok "control: the same font with a positive average width is upright" "$([ "$rc" = 0 ] && echo 1)" "exit $rc: $out"

stopall
echo "negavg_t: $PASS passed, $FAIL failed (expected: $EXPECT)"
[ "$FAIL" = 0 ]
