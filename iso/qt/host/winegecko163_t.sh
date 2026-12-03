#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 23; the owner, 2026-12-03: some of Starport GE's screens show a plain white rectangle over the
# game, its bottom bar and EXIT button still drawn below). Run as root in Debian 13 (trixie) with Debian's Wine as rudolf-debian's
# "wine" command installs it, Xvfb, ImageMagick and mingw-w64 (winegecko-check.yml), with the network (WineHQ). It starts its own
# Xvfb and its own Wine prefixes, and stops only those (wineserver -k with its own WINEPREFIX). The script it checks is
# rudolf-debian.c's own WINE_GECKO_SH, taken from the source.
set -u
D=${D:-/tmp/wg163}; rm -rf $D; mkdir -p $D
P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "ok   $1"; else F=$((F+1)); echo "FAIL $1"; echo "     $3" | head -c 3000; echo; fi; }
H=$(cd "$(dirname "$0")" && pwd); R=$(cd "$H/../../.." && pwd)
G=/usr/share/wine/gecko

i686-w64-mingw32-gcc -O2 -o $D/wwhite.exe $H/fixtures/wwhite.c -lddraw -lole32 -luuid -lgdi32 || { echo "FAIL build"; exit 1; }
python3 - "$R/iso/sys/rudolf-debian.c" > $D/gecko.sh <<'E' || { echo "FAIL no WINE_GECKO_SH"; exit 1; }
import re, sys
s = open(sys.argv[1]).read(); b = s[s.index('#define WINE_GECKO_SH'):]; b = b[:b.index('#define LR_DIAG_MAX')]
d = re.search(r'#define WINE_GECKO_DIR "([^"]+)"', s).group(1); b = b.replace('" WINE_GECKO_DIR "', d)
print(''.join(re.findall(r'"((?:[^"\\]|\\.)*)"', b)).encode().decode('unicode_escape'))
E
grep -q "G=$G;" $D/gecko.sh || { echo "FAIL the script's folder"; cat $D/gecko.sh; exit 1; }

Xvfb :96 -screen 0 1024x768x24 -nolisten tcp >/dev/null 2>&1 & XP=$!
export DISPLAY=:96
i=0; while [ $i -lt 50 ] && ! xdpyinfo >/dev/null 2>&1; do sleep 0.2; i=$((i+1)); done

# the colour at x,y of the screen, as #RRGGBB
px() { import -window root $D/shot.png 2>/dev/null; convert $D/shot.png -crop 1x1+$1+$2 -depth 8 txt:- 2>/dev/null | grep -o '#[0-9A-F]\{6\}' | head -1; }
# the stand-in in prefix $1 until the page's place is $2 (at most $3 s): "page bar" (the page's place, the game's bar); its prefix stopped
stand() { pf=$1; want=$2; secs=$3; shift 3
	WINEPREFIX=$pf WINEDEBUG=err+all,fixme-all wine $D/wwhite.exe "$@" > $D/run.log 2>&1 &
	n=0; top=; while [ $n -lt $secs ]; do sleep 1; n=$((n+1)); top=$(px 320 200); [ "$top" = "$want" ] && break; done
	sleep 1; top=$(px 320 200); bar=$(px 100 440)
	WINEPREFIX=$pf wineserver -k 2>/dev/null; wait $! 2>/dev/null
	echo "$top $bar"; }
prefix() { WINEPREFIX=$1 wineboot -i > $D/boot.log 2>&1; WINEPREFIX=$1 wineserver -w
	printf '<html><body style="background:#ff0000;margin:0">page</body></html>' > $1/drive_c/page.html; }
export WINEDLLOVERRIDES=winemenubuilder.exe=d
echo "$(wine --version); $(dpkg-query -W -f='${Version} ${Architecture}, ' wine32 wine64 2>/dev/null)"
rm -rf $G

prefix $D/old
r=$(stand $D/old '#FF0000' 25 browser 'C:\page.html')
ok "1. Debian's Wine without Wine Gecko: the embedded web page's place is plain white, the game's own bar still drawn (the owner's photo)" \
	"$([ "$r" = '#FFFFFF #00A000' ] && echo 1)" "$r"
ok "...and the program's log says why (Wine: Could not find Wine Gecko)" "$(grep -q 'Could not find Wine Gecko' $D/run.log && echo 1)" "$(head -20 $D/run.log)"
r=$(stand $D/old '#0000FF' 15 ddraw)
ok "2. DirectDraw (wined3d) draws in the same window and Wine: not the renderer" "$(case "$r" in '#0000FF '*) echo 1;; esac)" "$r $(head $D/run.log)"

mkdir -p $D/bin; printf '#!/bin/sh\nfor a; do case "$a" in -O) o=1;; *) [ "${o:-}" = 1 ] && { echo not-gecko > "$a"; o=; };; esac; done\n' > $D/bin/wget; chmod 755 $D/bin/wget
o=$(PATH=$D/bin:$PATH sh $D/gecko.sh 2>&1); e=$?
ok "3. a download that is not the file Wine's own appwiz.cpl names (its SHA-256) is refused, said, and nothing kept" \
	"$([ $e = 1 ] && echo "$o" | grep -q 'could not be fetched' && [ -z "$(ls -A $G 2>/dev/null)" ] && echo 1)" "$e $o $(ls -A $G 2>&1)"
o=$(sh $D/gecko.sh 2>&1); e=$?
ok "4. rudolf-debian's step: Wine Gecko 32- and 64-bit from WineHQ, the files this Wine names, checked" \
	"$([ $e = 0 ] && [ -f $G/wine-gecko-2.47.4-x86.msi ] && [ -f $G/wine-gecko-2.47.4-x86_64.msi ] && echo 1)" "$e $o $(ls -la $G 2>&1)"
echo "     ($(du -ch $G/*.msi | tail -1 | cut -f1) in $G)"
o=$(sh $D/gecko.sh 2>&1); e=$?
ok "...a second time (each daily update) fetches nothing" "$([ $e = 0 ] && ! echo "$o" | grep -q Getting && echo 1)" "$o"
echo broken > $G/wine-gecko-2.47.4-x86.msi; o=$(sh $D/gecko.sh 2>&1); e=$?
ok "...a damaged file is fetched again" "$([ $e = 0 ] && echo "$o" | grep -q 'Getting Wine Gecko 2.47.4 (wine-gecko-2.47.4-x86.msi)' && [ "$(sha256sum < $G/wine-gecko-2.47.4-x86.msi | cut -c1-64)" = 26cecc47706b091908f7f814bddb074c61beb8063318e9efc5a7f789857793d6 ] && echo 1)" "$o"

r=$(stand $D/old '#FF0000' 90 browser 'C:\page.html')
ok "5. the same prefix made without it (as the owner's): Wine installs Gecko itself on first use, the page is drawn" "$([ "$r" = '#FF0000 #00A000' ] && echo 1)" "$r $(grep -i 'gecko\|err:' $D/run.log | head)"
prefix $D/new
r=$(stand $D/new '#FF0000' 60 browser 'C:\page.html')
ok "6. a new prefix: drawn" "$([ "$r" = '#FF0000 #00A000' ] && echo 1)" "$r $(grep -i 'gecko\|err:' $D/run.log | head)"

kill $XP 2>/dev/null
echo "passed $P failed $F"; [ $F = 0 ]
