#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 44; the owner, 2026-12-03: some of Starport GE's screens show a plain white rectangle over the
# game, its bottom bar and EXIT button still drawn below). Run as root in Debian 13 (trixie) with Debian's Wine (the packages
# rudolf-debian's "wine" command installs), Xvfb, ImageMagick and mingw-w64 (winegecko-check.yml). It starts its own Xvfb and its
# own Wine prefixes, and stops only those (wineserver -k with its own WINEPREFIX).
# EXPLORE=1: only what Wine is, where it looks for Gecko and what the stand-in shows, for the investigation.
set -u
D=${D:-/tmp/wg163}; rm -rf $D; mkdir -p $D
P=0; F=0
ok() { if [ "$2" = 1 ]; then P=$((P+1)); echo "ok   $1"; else F=$((F+1)); echo "FAIL $1"; echo "     $3" | head -c 3000; echo; fi; }
H=$(cd "$(dirname "$0")" && pwd)

i686-w64-mingw32-gcc -O2 -o $D/wwhite.exe $H/fixtures/wwhite.c -lddraw -lole32 -luuid -lgdi32 || { echo "FAIL build"; exit 1; }
Xvfb :96 -screen 0 1024x768x24 -nolisten tcp >/dev/null 2>&1 & XP=$!
export DISPLAY=:96
i=0; while [ $i -lt 50 ] && ! xdpyinfo >/dev/null 2>&1; do sleep 0.2; i=$((i+1)); done

# the colour at x,y of the screen, as #RRGGBB
px() { import -window root $D/shot.png 2>/dev/null; convert $D/shot.png -crop 1x1+$1+$2 -depth 8 txt:- 2>/dev/null | grep -o '#[0-9A-F]\{6\}' | head -1; }
# run the stand-in in prefix $1 (mode $2...), wait until the top area is $3 (or N s), say the colours; stop its prefix
stand() { pf=$1; want=$2; secs=$3; shift 3
	WINEPREFIX=$pf WINEDEBUG=${WD:-err+all,fixme-all} wine $D/wwhite.exe "$@" > $D/run.log 2>&1 &
	n=0; top=; while [ $n -lt $secs ]; do sleep 1; n=$((n+1)); top=$(px 320 200); [ "$top" = "$want" ] && break; done
	sleep 1; top=$(px 320 200); bar=$(px 100 440)
	WINEPREFIX=$pf wineserver -k 2>/dev/null; wait $! 2>/dev/null
	echo "$top $bar"; }
page() { printf '<html><body style="background:#ff0000;margin:0">page</body></html>' > $1; }

wine --version; dpkg-query -W -f='${Package} ${Version} ${Architecture}\n' 'wine*' 'libwine*' 2>/dev/null
AW=$(ls /usr/lib/wine/i386-windows/appwiz.cpl /usr/lib/*/wine/i386-windows/appwiz.cpl 2>/dev/null | head -1)
echo "appwiz: $AW"; [ -n "$AW" ] && { grep -a -o 'wine-gecko-[0-9.]*[a-z0-9_-]*\.msi\|wine-mono-[0-9.]*[a-z0-9_-]*\.msi\|[0-9a-f]\{64\}' "$AW" | sort -u; strings -el "$AW" | grep -i 'gecko\|mono\|\.msi' | head; strings "$AW" | grep -i 'gecko\|mono\|share/wine\|\.msi\|[0-9]\.[0-9][0-9]\.[0-9]' | head -20; }
ls -la /usr/share/wine/gecko /usr/share/wine/mono 2>&1 | head

export WINEDLLOVERRIDES=winemenubuilder.exe=d
WINEPREFIX=$D/p1 wineboot -i > $D/boot1.log 2>&1; WINEPREFIX=$D/p1 wineserver -w
echo "--- boot (no Gecko) gecko/mono lines:"; grep -i 'gecko\|mono\|addon' $D/boot1.log | head
page $D/p1/drive_c/page.html
r=$(WD=err+all,fixme-all,+mshtml stand $D/p1 '#FF0000' 25 browser 'C:\page.html')
echo "--- run (no Gecko): $r"; grep -i 'gecko\|wwhite\|mshtml\|err:' $D/run.log | head -30
NOG=$r

r=$(stand $D/p1 '#0000FF' 15 ddraw); echo "--- ddraw: $r"; grep -i 'wwhite\|err:' $D/run.log | head
DDR=$r

if [ "${EXPLORE:-0}" = 1 ]; then
	V=2.47.4
	for a in x86 x86_64; do
		mkdir -p /usr/share/wine/gecko; wget -q -O /usr/share/wine/gecko/wine-gecko-$V-$a.msi https://dl.winehq.org/wine/wine-gecko/$V/wine-gecko-$V-$a.msi
		ls -la /usr/share/wine/gecko/wine-gecko-$V-$a.msi; sha256sum /usr/share/wine/gecko/wine-gecko-$V-$a.msi
	done
	r=$(WD=err+all,fixme-all,+mshtml stand $D/p1 '#FF0000' 90 browser 'C:\page.html')
	echo "--- run (Gecko in /usr/share/wine/gecko, same prefix): $r"; grep -i 'gecko\|wwhite\|err:' $D/run.log | head -30
	WINEPREFIX=$D/p2 wineboot -i > $D/boot2.log 2>&1; WINEPREFIX=$D/p2 wineserver -w
	echo "--- boot with Gecko there:"; grep -i 'gecko\|addon' $D/boot2.log | head; page $D/p2/drive_c/page.html
	r=$(stand $D/p2 '#FF0000' 60 browser 'C:\page.html'); echo "--- run (new prefix with Gecko): $r"; grep -i 'wwhite\|err:' $D/run.log | head
fi
kill $XP 2>/dev/null
echo "no Gecko: $NOG   ddraw: $DDR"
echo "passed $P failed $F"; [ $F = 0 ]
