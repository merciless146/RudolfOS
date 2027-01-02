#!/bin/sh
# 1.6.5: patch 0003's test (iso/wine/patches/0003-wined3d-clear-what-a-growing-window-adds.patch). Starport GE, maximized, had leftovers of the video
# memory around its picture: a windowed DirectDraw program draws only its own rectangle, and nobody the rest of a window that has grown.
# growclear.c, built here with mingw-w64, does the same. Linux gives programs memory full of zeroes, so the fault would not show: junkmem.c, loaded
# into Wine for this test only, fills fresh picture memory with the grey B4B4B4. Nothing of a game is used.
#   EXPECT=black (the default): Rudolf's Wine, the patch applied.    EXPECT=junk: an unpatched Wine, to show that the test sees the fault.
# Each Mesa driver in its turn: llvmpipe, and zink on the software Vulkan driver (what an NVIDIA card's open driver draws with). NEED_ZINK=1: fail,
# not skip, when zink does not start here.
# Needs: wine (or WINE=path), a mingw-w64 compiler (MINGW=...), gcc, Xvfb, python3, Mesa (zink: mesa-vulkan-drivers too). As root, Wine runs as the
# test user `negavg`. It stops only what it started.
set -u
H=$(cd "$(dirname "$0")" && pwd); WINE=${WINE:-wine}; MINGW=${MINGW:-x86_64-w64-mingw32-gcc}; EXPECT=${EXPECT:-black}; DSP=${DSP:-:118}; PASS=0; FAIL=0
ok() { if [ "$2" = "$3" ]; then PASS=$((PASS+1)); echo "ok $1"; else FAIL=$((FAIL+1)); echo "FAIL $1"; printf '   got %s, not %s\n' "$2" "$3"; fi; }
case $EXPECT in black|junk) ;; *) echo "EXPECT is black or junk"; exit 2;; esac
for c in "$WINE" "$MINGW" gcc Xvfb python3; do command -v "$c" >/dev/null 2>&1 || { echo "SKIP: needs $c"; exit 0; }; done
T=$(mktemp -d /tmp/growclear.XXXXXX); chmod 755 "$T"; WUSER=; XP=
if [ "$(id -u)" = 0 ]; then WUSER=negavg; id "$WUSER" >/dev/null 2>&1 || useradd -m "$WUSER"; fi
asuser() { if [ -n "$WUSER" ]; then su "$WUSER" -s /bin/sh -c "$*"; else sh -c "$*"; fi; }
nap() { timeout "$1" tail -f /dev/null; }
{ "$MINGW" -O1 -Wall -static-libgcc -o "$T/growclear.exe" "$H/growclear.c" -lddraw -ldxguid -lgdi32 && gcc -O1 -Wall -shared -fPIC -o "$T/junkmem.so" "$H/junkmem.c" -ldl; } 2>"$T/cc" ||
	{ cat "$T/cc"; echo "FAIL the programs' build"; rm -rf "$T"; exit 1; }
mkdir "$T/pfx" "$T/fb"; [ -n "$WUSER" ] && chown -R "$WUSER" "$T"
B=$(command -v "$WINE"); WSRV=${WINESERVER:-}
for w in "$WSRV" "$(dirname "$B")/server/wineserver" "$(dirname "$B")/wineserver" "$(dirname "$B")/wineserver64" "$(command -v wineserver 2>/dev/null)"; do [ -n "$w" ] && [ -x "$w" ] && { WSRV=$w; break; }; done
echo "- $("$B" --version 2>/dev/null), $MINGW"
WENV="HOME='$T' WINEPREFIX='$T/pfx' WINEDLLOVERRIDES='mscoree,mshtml=' DISPLAY=$DSP"
clean() { asuser "HOME='$T' WINEPREFIX='$T/pfx' timeout 30 '$WSRV' -k" >/dev/null 2>&1; [ -n "$XP" ] && kill "$XP" 2>/dev/null; rm -rf "$T"; }
Xvfb "$DSP" -screen 0 1024x768x24 +extension GLX +extension Composite -noreset -fbdir "$T/fb" >"$T/x.log" 2>&1 & XP=$!
for i in $(seq 1 50); do [ -s "$T/fb/Xvfb_screen0" ] && break; nap 0.2; done; nap 1
asuser "$WENV WINEDEBUG=-all timeout 300 '$B' wineboot -i >'$T/boot.log' 2>&1; HOME='$T' WINEPREFIX='$T/pfx' timeout 180 '$WSRV' -w >>'$T/boot.log' 2>&1"
[ -f "$T/pfx/system.reg" ] || { echo "FAIL the prefix"; tail -15 "$T/boot.log"; clean; exit 1; }
cat > "$T/px.py" <<'X'
import struct, sys
d = open(sys.argv[1], 'rb').read(); h = struct.unpack('>25I', d[:100]); o = h[0] + h[19] * 12   # (an xwd file: its header's size, its colours)
print(' '.join('%06X' % (struct.unpack('<I', d[i:i + 4])[0] & 0xffffff) for i in (o + int(y) * h[12] + int(x) * 4 for x, y in (p.split(',') for p in sys.argv[2:]))))
X
# the places: in the game's picture; under it, in the window as it was; right of it, and the corner of what was added; the small piece's
AT="100,100 100,300 500,100 500,500 650,450"
go() {   # NAME ENV...: one run; the pictures' colours in S_start, S_grown...
	n=$1; shift; rm -f "$T"/go.* "$T/out" "$T/err"
	asuser "cd '$T' && env $WENV WINEDEBUG=err-all,fixme-all,trace+d3d LD_PRELOAD='$T/junkmem.so' $* timeout 200 '$B' growclear.exe >'$T/out' 2>'$T/err'" & P=$!
	for s in start grown patch small again filled; do
		for i in $(seq 1 600); do grep -q "shot $s" "$T/out" 2>/dev/null && break; kill -0 $P 2>/dev/null || break; nap 0.2; done
		nap 0.5; eval "S_$s='$(python3 "$T/px.py" "$T/fb/Xvfb_screen0" $AT)'"; : > "$T/go.$s"
	done
	wait $P; END=$(tail -1 "$T/out" | tr -d '\r'); R=$(grep -a -o 'GL_RENDERER: "[^"(]*' "$T/err" | head -1 | cut -d'"' -f2)
}
of() { eval "echo \$S_$1" | cut -d' ' -f"$2"; }
G=00C000; J=B4B4B4; K=000000
for D in llvmpipe zink; do
	if [ $D = llvmpipe ]; then go $D LIBGL_ALWAYS_SOFTWARE=1 GALLIUM_DRIVER=llvmpipe
	else
		ICD=$(ls /usr/share/vulkan/icd.d/lvp_icd*.json 2>/dev/null | head -1)
		go $D LIBGL_KOPPER_DRI2=1 LIBGL_ALWAYS_SOFTWARE=1 MESA_LOADER_DRIVER_OVERRIDE=zink GALLIUM_DRIVER=zink VK_ICD_FILENAMES="$ICD" VK_DRIVER_FILES="$ICD"
	fi
	case $R in $D*) ;; *) [ $D = zink ] && [ -z "${NEED_ZINK:-}" ] && { echo "SKIP zink: it does not start here ($R)"; continue; }; ok "$D draws" "${R:-nothing}" "$D";; esac
	ok "$D: the program ran to its end" "$END" "done"
	ok "$D: its picture is there, before and after its window grew" "$(of start 1) $(of grown 1) $(of again 1)" "$G $G $G"
	if [ "$EXPECT" = junk ]; then ok "$D: an unpatched Wine shows what was in the memory (the fault the patch mends)" "$(of grown 3) $(of grown 4)" "$J $J"; continue; fi
	ok "$D: what the window gained is black" "$(of grown 3) $(of grown 4)" "$K $K"
	ok "$D: made small and large again: black, nothing of before" "$(of again 2) $(of again 3) $(of again 4) $(of again 5)" "$K $K $K $K"
	if [ $D = llvmpipe ]; then   # (not on zink: of two drawings right after each other it can lose the first, by itself, with Wine or without)
		ok "$D: a piece drawn there once stays" "$(of patch 5) $(of patch 3)" "$G $K"
		ok "$D: a colour the program fills its window with stays" "$(of filled 2) $(of filled 3) $(of filled 4)" "8000FF 8000FF 8000FF"
	fi
	[ $D = zink ] && ok "$D: black under the picture from the first, where this driver has nothing else" "$(of start 2) $(of grown 2)" "$K $K"
done
clean; echo "growclear_t: $PASS passed, $FAIL failed (expected: $EXPECT)"; [ "$FAIL" = 0 ]
