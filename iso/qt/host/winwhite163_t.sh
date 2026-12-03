#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 25, Starport GE's white window, the owner's photo of 2026-12-03): which of the things a game shows
# after a menu choice comes out as a plain white rectangle in Debian's Wine, as Rudolf OS installs it (rudolf-debian wine:
# wine wine32:i386 wine64 with their recommends; Debian's own downloader of Wine Gecko is turned off), and that Wine Gecko put
# where rudolf-debian puts it (/usr/share/wine/gecko) mends the embedded web page, in a new prefix and in one made before it.
# Run as root in Debian trixie (winwhite163-check.yml's container), with Xvfb, mingw-w64 and ImageMagick installed, and
#   GECKO_DIR=a folder holding wine-gecko-VERSION-x86.msi and -x86_64.msi (rudolf-debian's fetch, run by the workflow)
# Its own user (winwhite, as an account's own Linux user) and its own Xvfb (:96); it stops only what it started.
set -u
H=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); PASS=0; FAIL=0
ok() { if [ "$2" = 1 ]; then PASS=$((PASS+1)); echo "ok $1"; else FAIL=$((FAIL+1)); echo "FAIL $1"; echo "   got: $3"; fi; }
id winwhite >/dev/null 2>&1 || useradd -m winwhite
i686-w64-mingw32-gcc -O2 -o $T/winwhite.exe $H/fixtures/winwhite.c -lole32 -lddraw -lgdi32 -luuid -mwindows || { echo "FAIL build"; exit 1; }
chmod 755 $T; chmod 644 $T/winwhite.exe
Xvfb :96 -screen 0 1024x768x24 -nolisten tcp >/dev/null 2>&1 & XP=$!
timeout 10 sh -c 'until [ -e /tmp/.X11-unix/X96 ]; do :; done'
# run MODE PREFIX NAME: the program as the account's user; its photo at 6 s; the colour at the page's middle and in the strip below
run() {
	su winwhite -c "cd /tmp && DISPLAY=:96 WINEPREFIX=$2 WINEDEBUG=err+all,fixme-all,+mshtml timeout 40 wine $T/winwhite.exe $1" > $T/$3.log 2>&1 &
	RP=$!
	# (the prefix is made on the first run: wait for the program's own window, then two seconds)
	timeout 35 sh -c "until grep -q 'winwhite: ' $T/$3.log; do :; done"; timeout 3 tail -f /dev/null
	xwd -display :96 -root -silent > $T/$3.xwd 2>/dev/null; convert xwd:$T/$3.xwd $T/$3.png 2>/dev/null
	wait $RP
	MID=$(convert $T/$3.png -format '%[hex:p{400,250}]' info: 2>/dev/null); STRIP=$(convert $T/$3.png -format '%[hex:p{400,560}]' info: 2>/dev/null)
	echo "$3: middle $MID, strip $STRIP"; grep -ia 'winwhite:\|gecko' $T/$3.log | sort -u | head -8 | sed 's/^/   /'
}
P1=/home/winwhite/pfx-before; P2=/home/winwhite/pfx-after
GD=/usr/share/wine/gecko; rm -rf $GD
run web $P1 web-nogecko
ok "1. no Wine Gecko (Debian's Wine as installed): the embedded web page is a plain white rectangle, the game's strip below it still drawn (the owner's photo)" "$([ "$MID" = FFFFFF ] && [ "$STRIP" = 000080 ] && echo 1)" "$MID $STRIP"
ok "...and Wine says why: no Gecko (its downloader is off in Debian)" "$(grep -qi 'gecko' $T/web-nogecko.log && echo 1)" "$(grep -i gecko $T/web-nogecko.log | head -3)"
run ddraw $P1 ddraw
ok "2. DirectDraw's surface is drawn (red), not white" "$([ "$MID" = C00000 ] && echo 1)" "$MID"
run popup $P1 popup
ok "3. a popup of the game's that is never painted is not white either (what was under it, or black)" "$([ "$MID" != FFFFFF ] && echo 1)" "$MID"
if [ -n "${GECKO_DIR:-}" ]; then
	mkdir -p $GD && cp $GECKO_DIR/wine-gecko-*.msi $GD/ && chmod 644 $GD/*
	run web $P1 web-gecko-old
	ok "4. Wine Gecko in /usr/share/wine/gecko: the page is drawn (green) in the prefix made before it, without a question" "$([ "$MID" = 00C000 ] && echo 1)" "$MID"
	run web $P2 web-gecko-new
	ok "5. ...and in a new prefix" "$([ "$MID" = 00C000 ] && echo 1)" "$MID"
fi
[ -n "${SHOTS:-}" ] && mkdir -p "$SHOTS" && cp $T/*.png $T/*.log "$SHOTS"/ 2>/dev/null
kill $XP 2>/dev/null; rm -rf $T
echo "$PASS passed, $FAIL failed"; [ $FAIL = 0 ]
