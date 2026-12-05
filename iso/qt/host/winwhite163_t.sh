#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 23, Starport GE's white window, the owner's photo of 2026-12-03): which of the things a game shows
# after a menu choice comes out as a plain white rectangle in Debian's Wine, as Rudolf OS installs it (rudolf-debian wine:
# wine wine32:i386 wine64 with their recommends; Debian's own downloader of Wine Gecko is turned off), and that Wine Gecko put
# where rudolf-debian puts it (/usr/share/wine/gecko) mends the embedded web page, in a new prefix and in one made before it.
# Run as root in Debian trixie (winwhite163-check.yml's container), with Xvfb, mingw-w64, gcc, curl, python3, openssl and
# ImageMagick installed;
# it fetches Wine Gecko itself with rudolf-debian's own script (rudolf-wineaddons.h), from WineHQ: it needs the network.
# Its own user (winwhite, as an account's own Linux user) and its own Xvfb (:96); it stops only what it started.
set -u
H=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); PASS=0; FAIL=0
ok() { if [ "$2" = 1 ]; then PASS=$((PASS+1)); echo "ok $1"; else FAIL=$((FAIL+1)); echo "FAIL $1"; echo "   got: $3"; fi; }
id winwhite >/dev/null 2>&1 || useradd -m winwhite
i686-w64-mingw32-gcc -O2 -o $T/winwhite.exe $H/fixtures/winwhite.c -lole32 -lddraw -lgdi32 -luuid -mwindows || { echo "FAIL build"; exit 1; }
chmod 755 $T; chmod 644 $T/winwhite.exe
Xvfb :96 -screen 0 1024x768x24 -nolisten tcp >/dev/null 2>&1 & XP=$!
timeout 10 sh -c 'until [ -e /tmp/.X11-unix/X96 ]; do :; done'
# run MODE PREFIX NAME WANT: the program as the account's user; photos once its window is there, until its middle is the colour WANT
# (a new prefix installs Wine Gecko on the page's first use, which takes some seconds; a page may be white while it loads), at most
# 20 s, the last photo then counting; the colour at the page's middle and in the strip below
run() {
	su winwhite -c "cd /tmp && DISPLAY=:96 WINEPREFIX=$2 WINEDEBUG=err+all,fixme-all,+mshtml timeout 60 wine $T/winwhite.exe $1" > $T/$3.log 2>&1 &
	RP=$!
	timeout 35 sh -c "until grep -q 'winwhite: ' $T/$3.log; do :; done"; timeout 2 tail -f /dev/null
	n=0; while :; do
		xwd -display :96 -root -silent > $T/$3.xwd 2>/dev/null; convert xwd:$T/$3.xwd $T/$3.png 2>/dev/null
		MID=$(convert $T/$3.png -format '%[hex:p{400,250}]' info: 2>/dev/null)
		n=$((n+1)); [ "$MID" = "$4" ] && break; [ $n -ge 20 ] && break
		timeout 1 tail -f /dev/null
	done
	wait $RP
	STRIP=$(convert $T/$3.png -format '%[hex:p{400,560}]' info: 2>/dev/null)
	echo "$3: middle $MID, strip $STRIP"; grep -ia 'winwhite:\|gecko' $T/$3.log | sort -u | head -8 | sed 's/^/   /'
}
P1=/home/winwhite/pfx-before; P2=/home/winwhite/pfx-after
GD=/usr/share/wine/gecko; rm -rf $GD
run web $P1 web-nogecko FFFFFF
ok "1. no Wine Gecko (Debian's Wine as installed): the embedded web page is a plain white rectangle, the game's strip below it still drawn (the owner's photo)" "$([ "$MID" = FFFFFF ] && [ "$STRIP" = 000080 ] && echo 1)" "$MID $STRIP"
ok "...and Wine says why: no Gecko (its downloader is off in Debian)" "$(grep -qi 'gecko' $T/web-nogecko.log && echo 1)" "$(grep -i gecko $T/web-nogecko.log | head -3)"
run ddraw $P1 ddraw C00000
ok "2. DirectDraw's surface is drawn (red), not white" "$([ "$MID" = C00000 ] && echo 1)" "$MID"
run popup $P1 popup 000000
ok "3. a popup of the game's that is never painted is not white either (what was under it, or black)" "$([ "$MID" != FFFFFF ] && echo 1)" "$MID"
# 4. rudolf-debian's own fetch (rudolf-wineaddons.h), as Debian's root
gcc -I$H/../../sys -o $T/addons $H/fixtures/wineaddons_sh.c && $T/addons > $T/addons.sh || { echo "FAIL build of the fetch script"; exit 1; }
sh $T/addons.sh > $T/a1.txt 2>&1; R1=$?; cat $T/a1.txt
# (the checksums Wine itself was built with: each appwiz.cpl has its own architecture's)
A32=$(tr -d '\000' < /usr/lib/i386-linux-gnu/wine/i386-windows/appwiz.cpl | grep -aoE '[0-9a-f]{64}' | sort -u)
A64=$(tr -d '\000' < /usr/lib/x86_64-linux-gnu/wine/x86_64-windows/appwiz.cpl | grep -aoE '[0-9a-f]{64}' | sort -u)
G86=$(ls $GD/wine-gecko-*-x86.msi 2>/dev/null); G64=$(ls $GD/wine-gecko-*-x86_64.msi 2>/dev/null)
S86=$(sha256sum < "${G86:-/dev/null}" | cut -d' ' -f1); S64=$(sha256sum < "${G64:-/dev/null}" | cut -d' ' -f1)
ok "4. rudolf-debian's fetch: both of Wine Gecko's .msi files in /usr/share/wine/gecko, the version Wine wants, readable by everyone" "$([ $R1 = 0 ] && [ -n "$G86" ] && [ -n "$G64" ] && tr -d '\000' < /usr/lib/i386-linux-gnu/wine/i386-windows/appwiz.cpl | grep -aq "$(basename "$G86")" && [ "$(stat -c %a $G86)" = 644 ] && echo 1)" "$R1 $(ls -l $GD)"
ok "...each matching the checksum Debian's Wine was built with (its appwiz.cpl), the 32-bit and the 64-bit" "$(echo "$A32" | grep -qx "$S86" && echo "$A64" | grep -qx "$S64" && echo 1)" "$S86 $S64 / $A32 / $A64"
sh $T/addons.sh > $T/a2.txt 2>&1; R2=$?
ok "5. run again (Debian's update): already there, nothing downloaded" "$([ $R2 = 0 ] && [ "$(grep -c 'already there' $T/a2.txt)" = 2 ] && ! grep -q downloading $T/a2.txt && echo 1)" "$(cat $T/a2.txt)"
echo damaged > $G86; sh $T/addons.sh > $T/a3.txt 2>&1; R3=$?
ok "6. a damaged file is not taken as there: fetched again, and right" "$([ $R3 = 0 ] && grep -q 'x86): downloading' $T/a3.txt && [ "$(sha256sum < $G86 | cut -d' ' -f1)" = "$S86" ] && echo 1)" "$(cat $T/a3.txt)"
ok "...and no partial download left beside it" "$([ -z "$(ls -A $GD | grep part)" ] && echo 1)" "$(ls -A $GD)"
ok "...and the version fetched is noted for rudolf-debian's status (.rudolf-gecko)" "$([ "$(cat $GD/.rudolf-gecko 2>/dev/null)" = "$(basename "$G86" | sed 's/^wine-gecko-//; s/-x86.msi$//')" ] && echo 1)" "$(cat $GD/.rudolf-gecko 2>&1)"
# 6a-6c (the owner's ThinkPad, 2026-12-05: /usr/share/wine/gecko held only wine-gecko-...-x86.msi, so 64-bit Windows programs
# got no web pages): the fetch against a stand-in server, not WineHQ: whichever of the two files is missing is the only one
# asked for; a file that fails its checksum is refused and said; with both there nothing is asked. RUDOLF_GECKO_URL is a test's
# own (rudolf-debian clears the environment before it runs the fetch, so nothing on a computer can change where it comes from).
PORT=${GECKO_PORT:-8633}; GE=https://127.0.0.1:$PORT; GV=$(cat $GD/.rudolf-gecko)
V86=$(ls $GD/wine-gecko-*-x86.msi); V64=$(ls $GD/wine-gecko-*-x86_64.msi); B64=$(basename "$V64")
mkdir -p $T/ok/wine/wine-gecko/$GV $T/bad/wine/wine-gecko/$GV
cp "$V86" "$V64" $T/ok/wine/wine-gecko/$GV/; cp "$V86" $T/bad/wine/wine-gecko/$GV/
echo damaged > $T/bad/wine/wine-gecko/$GV/$B64
openssl req -x509 -newkey rsa:2048 -nodes -keyout $T/key.pem -out $T/cert.pem -days 1 -subj /CN=127.0.0.1 \
	-addext subjectAltName=IP:127.0.0.1 2>/dev/null
python3 $H/fixtures/geckosrv.py $T $T/cert.pem $T/key.pem $PORT > $T/srv.log 2>$T/srv.err & GP=$!
timeout 10 sh -c "until grep -q ready $T/srv.log 2>/dev/null; do :; done"
rm -f "$GD/$B64"
RUDOLF_GECKO_URL=$GE/ok/wine/wine-gecko CURL_CA_BUNDLE=$T/cert.pem sh $T/addons.sh > $T/a6a.txt 2>&1; RA=$?
QA=$(grep -c '^GET ' $T/srv.log)
ok "6a. one file missing (the 32-bit one there): only the 64-bit one is asked for, and it is installed" "$([ $RA = 0 ] && grep -qx "Wine Gecko $GV (x86): already there" $T/a6a.txt && grep -qx "Wine Gecko $GV (x86_64): downloading, about 55 MB" $T/a6a.txt && [ "$QA" = 1 ] && grep -qx "GET /ok/wine/wine-gecko/$GV/$B64" $T/srv.log && [ "$(sha256sum < $GD/$B64 | cut -d' ' -f1)" = "$S64" ] && echo 1)" "$RA / $QA $(cat $T/a6a.txt)"
rm -f "$GD/$B64"
RUDOLF_GECKO_URL=$GE/bad/wine/wine-gecko CURL_CA_BUNDLE=$T/cert.pem sh $T/addons.sh > $T/a6b.txt 2>&1; RB=$?
QB=$(( $(grep -c '^GET ' $T/srv.log) - QA ))
ok "6b. a 64-bit file that fails Wine's checksum: refused and said, not kept, the note gone" "$([ $RB = 1 ] && grep -qx "Wine Gecko $GV (x86_64): the download did not match its checksum, not kept" $T/a6b.txt && grep -qx "Wine Gecko $GV: still missing: x86_64 (said above why): web pages inside those Windows programs stay blank; the next Windows program's start tries again" $T/a6b.txt && [ ! -e "$GD/$B64" ] && [ -z "$(ls -A $GD | grep part)" ] && [ ! -e $GD/.rudolf-gecko ] && [ "$QB" = 1 ] && echo 1)" "$RB / $QB $(cat $T/a6b.txt)"
cp $T/ok/wine/wine-gecko/$GV/$B64 $GD/
RUDOLF_GECKO_URL=$GE/ok/wine/wine-gecko CURL_CA_BUNDLE=$T/cert.pem sh $T/addons.sh > $T/a6c.txt 2>&1; RC=$?
QC=$(( $(grep -c '^GET ' $T/srv.log) - QA - QB ))
ok "6c. both files there and right: nothing is asked for, and the note is back" "$([ $RC = 0 ] && [ "$(grep -c 'already there' $T/a6c.txt)" = 2 ] && ! grep -q 'downloading' $T/a6c.txt && [ "$QC" = 0 ] && [ "$(cat $GD/.rudolf-gecko)" = "$GV" ] && echo 1)" "$RC / $QC $(cat $T/a6c.txt)"
kill $GP 2>/dev/null; wait $GP 2>/dev/null
# rudolf-debian status's gecko= (gecko_there), on a copy of the folder (the review of #929: any pair of files was taken as there)
mkdir -p $T/deb/usr/share/wine && cp -a $GD $T/deb/usr/share/wine/
printf '#define RUDOLF_DEBIAN_NO_MAIN\n#define ROOT "%s/deb"\n#include "%s/../../sys/rudolf-debian.c"\nint main(void) { printf("%%d\\n", gecko_there()); return 0; }\n' $T $H > $T/gt.c
gcc -O1 -w -o $T/gt $T/gt.c -lcrypto -ldl || echo "FAIL the gecko_there harness did not build"
TG=$T/deb/usr/share/wine/gecko; g1=$($T/gt)
echo 2.47.3 > $TG/.rudolf-gecko; g2=$($T/gt); cat $GD/.rudolf-gecko > $TG/.rudolf-gecko
mv $TG/wine-gecko-*-x86_64.msi $T/; g3=$($T/gt); mv $T/wine-gecko-*-x86_64.msi $TG/
echo ../../x > $TG/.rudolf-gecko; g4=$($T/gt); rm -f $TG/.rudolf-gecko; g5=$($T/gt)
ok "9. status's gecko=: 1 with both files of the version noted; 0 for another version's note, a missing file, a note that is not a version, or no note" "$([ "$g1$g2$g3$g4$g5" = 10000 ] && echo 1)" "$g1$g2$g3$g4$g5"
# 9b (Part 23 follow-up, the ThinkPad): a Windows program's start is where a missing Wine Gecko is tried again, and only then
mkdir -p $T/deb/etc $T/deb/usr/bin; : > $T/deb/etc/rudolf-debian; : > $T/deb/.rudolf-ready
printf '#!/bin/sh\n' > $T/deb/usr/bin/wine-stable; chmod 755 $T/deb/usr/bin/wine-stable
cp -a $GD/.rudolf-gecko $TG/.rudolf-gecko
printf '#define RUDOLF_DEBIAN_NO_MAIN\n#define ROOT "%s/deb"\n#include "%s/../../sys/rudolf-debian.c"\nint main(void) { printf("%%d%%d%%d%%d\\n", wine_start_needs_gecko("env WINEPREFIX=/home/rudolf/.wine wine start /unix x.exe", ""), wine_start_needs_gecko("starport-ge", "/home/rudolf/.wine/drive_c/users/rudolf/StarportGE"), wine_start_needs_gecko("discord", "/home/rudolf"), wine_start_needs_gecko("Rudolf Guard", "/home/rudolf")); return 0; }\n' $T $H > $T/ws.c
gcc -O1 -w -o $T/ws $T/ws.c -lcrypto -ldl || echo "FAIL the start-up harness did not build"
w1=$($T/ws 2>/dev/null); mv $TG/wine-gecko-*-x86_64.msi $T/w64; w2=$($T/ws 2>/dev/null); mv $T/w64 $TG/
chmod -x $T/deb/usr/bin/wine-stable; w3=$($T/ws 2>/dev/null); chmod +x $T/deb/usr/bin/wine-stable
ok "9b. a Windows program's start tries a missing Wine Gecko again (and only then: not for other apps, not with both files, not without Wine)" "$([ "$w1$w2$w3" = 000011000000 ] && echo 1)" "$w1 $w2 $w3"
# a Wine that wants a Gecko this table does not know (its appwiz.cpl stood in for, then put back)
A=/usr/lib/i386-linux-gnu/wine/i386-windows/appwiz.cpl; cp -a $A $T/appwiz.keep
printf '%s' 'wine-gecko-9.9.9-x86.msi' | sed 's/./&\x00/g' > $A
sh $T/addons.sh > $T/a4.txt 2>&1; R4=$?; cp -a $T/appwiz.keep $A
ok "10. a Gecko this Rudolf OS does not know: said (an update of Rudolf OS), exit 2, nothing fetched, the note removed (status says 0)" "$([ $R4 = 2 ] && grep -q 'until Rudolf OS is updated' $T/a4.txt && ! grep -q downloading $T/a4.txt && [ ! -e $GD/.rudolf-gecko ] && echo 1)" "$R4 $(cat $T/a4.txt)"
sh $T/addons.sh > $T/a5.txt 2>&1
ok "...and with this Wine's own again: already there, the note back" "$(grep -q 'already there' $T/a5.txt && [ -s $GD/.rudolf-gecko ] && echo 1)" "$(cat $T/a5.txt)"
run web $P1 web-gecko-old 00C000
ok "7. with it: the page is drawn (green) in the prefix made before it, without a question" "$([ "$MID" = 00C000 ] && [ "$STRIP" = 000080 ] && echo 1)" "$MID $STRIP"
run web $P2 web-gecko-new 00C000
ok "8. ...and in a new prefix" "$([ "$MID" = 00C000 ] && echo 1)" "$MID"
[ -n "${SHOTS:-}" ] && mkdir -p "$SHOTS" && cp $T/*.png $T/*.log "$SHOTS"/ 2>/dev/null
kill $XP 2>/dev/null; rm -rf $T
echo "$PASS passed, $FAIL failed"; [ $FAIL = 0 ]
