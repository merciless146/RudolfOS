#!/bin/sh
# 1.6.0 (plan Part 12, "The rule": Native appears exactly as Standard): the same state drawn by both engines, compared
# part by part (same_t.js: the wallpaper, the taskbar in its five styles, its buttons' styles and the accent colour's
# modes, the start button, the pinned apps, the tray, the clock, the desktop's icons, the start menu, the title bars in
# their five styles, the sign-in and lock screens). A part fails over 2 % of its pixels differing beyond a small
# tolerance (SAME_LIMIT, SAME_TOL). The pictures (each part from both engines and the difference) are kept in OUT.
# (The test findings of 2026-11-15) also the page's dialogs over the desktop, Task Manager's rows read from both pages, a video
# made full screen (the test's video made with ffmpeg when there), the apps' form controls, File Explorer and About, the dynamic
# backgrounds' moving parts (the share of the screen moving), a window's own icon, and Native's log.
# (Oracle's window, Chromium on both engines: same_oracle_t.sh, which needs root and the shell.)
# Needs Xvfb, xdotool, ImageMagick (import), python3 with PIL, node with Playwright's Chromium, gcc and WebKitGTK's
# headers; Twemoji Mozilla installed system-wide (the OS's emoji font, libs/twemoji), so Chromium and Native draw
# the same icons; faketime if there (the clock at the same minute in both).   sh same_t.sh [OUT] [CASE,...] [RUDOLF-NATIVE]
# (2026-11-16) another screen size: SAME_W=1280 SAME_H=800 sh same_t.sh OUT ctl-volume,explorer,help (an app's window kept inside the
# screen's desktop as on Standard, not inside its page's first size)
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/same_t.XXXXXX); PORT=${SAME_PORT:-8301}; DSP=${SAME_DSP:-:83}
OUT=${1:-$T/out}; ONLY=$2; BIN=$3
command -v Xvfb >/dev/null && command -v xdotool >/dev/null && command -v import >/dev/null || { echo "SKIP: needs Xvfb, xdotool and ImageMagick"; exit 0; }
python3 -c 'import PIL' 2>/dev/null || { echo "SKIP: needs python3's PIL"; exit 0; }
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -o $BIN $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
fi
D=$T/d; mkdir -p $D; gcc -O2 -o $D/xwin $HERE/../xwin.c -lX11 2>/dev/null;   # (1.6.3 Part 29 item 5: a Linux window for ws163_t.js)
 node $HERE/../host/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
# (the test's media for the video cases: a 6 s picture with a 440 Hz tone, served by same_rd.py at /tm/)
command -v ffmpeg >/dev/null && mkdir -p $D/tm && ffmpeg -loglevel error -f lavfi -i testsrc2=size=640x360:rate=30 -f lavfi -i sine=frequency=440 -t 6 -c:v libvpx-vp9 -b:v 600k -c:a libopus $D/tm/t.webm </dev/null 2>/dev/null
FT=${SAME_FAKETIME-$(ls /usr/lib/x86_64-linux-gnu/faketime/libfaketime.so.1 /usr/lib/*/faketime/libfaketime.so.1 2>/dev/null | head -1)}
[ -n "$FT" ] || echo "NOTE: no faketime: Native runs on the real clock; a case that leaves light and dark to the clock is drawn light on both (same_state.js)"
python3 $HERE/same_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
Xvfb $DSP -screen 0 ${SAME_W:-1920}x${SAME_H:-1080}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
trap 'kill $RDP $XV 2>/dev/null; pkill -f "$T/" 2>/dev/null; rm -rf $T/d $T/rudolf-native $T/cc' EXIT
i=0; while [ $i -lt 40 ] && ! DISPLAY=$DSP xdotool getmouselocation >/dev/null 2>&1; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
python3 $HERE/../host/fixtures/xkeys.py --hold $DSP   # (1.6.3: the test password's "ü" a key of its own, as on a keyboard that has it: xdotool then never rebinds a key mid-typing; fixtures/xkeys.py)
SAME_FAKETIME=$FT node $HERE/${SAME_SCRIPT:-same_t.js} $BIN $D $OUT $PORT $DSP $ONLY; r=$?
echo "pictures: $OUT"; exit $r
