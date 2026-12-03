#!/bin/sh
# 1.6.3: the Lite desktop against Chromium, picture by picture (litesame163_t.js: the sign-in screen, the desktop, the Start menu, File
# Explorer, Notepad, a dialog, the Save dialog, Settings' pages and the lock screen, light and dark; a part fails over 2 % of its pixels
# differing, compared as Native's tests compare). Chromium is the baseline: a difference is fixed in Lite. The stand-in rudolfd is
# Native's (iso/qt/native/same_rd.py), with DIR/lite: the page told it runs in Lite ("webkit") and given the test's steps
# (litesame163_drv.js). Needs Xvfb, xdotool, ImageMagick, python3 with PIL, node with Playwright's Chromium, gcc and WebKitGTK's
# headers; faketime if there (the clock at the same minute in both).   sh litesame163_t.sh [OUT] [CASES] [RUDOLF-WEBKIT]
# (port 8664, display :163 unless LITE_PORT, LITE_DSP; stops only what it started)
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/litesame.XXXXXX); PORT=${LITE_PORT:-8664}; DSP=${LITE_DSP:-:163}
OUT=${1:-$T/out}; ONLY=$2; BIN=$3
command -v Xvfb >/dev/null && command -v xdotool >/dev/null && command -v import >/dev/null || { echo "SKIP: needs Xvfb, xdotool and ImageMagick"; exit 0; }
python3 -c 'import PIL' 2>/dev/null || { echo "SKIP: needs python3's PIL"; exit 0; }
if [ -z "$BIN" ]; then BIN=$T/rudolf-webkit
	gcc -O2 -Wall -Wno-deprecated-declarations -o $BIN $HERE/../../sys/rudolf-webkit.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
fi
D=$T/d; mkdir -p $D; node $HERE/../host/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
FT=$(ls /usr/lib/x86_64-linux-gnu/faketime/libfaketime.so.1 /usr/lib/*/faketime/libfaketime.so.1 2>/dev/null | head -1)
python3 $HERE/../native/same_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
Xvfb $DSP -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
trap 'kill $RDP $XV 2>/dev/null; pkill -f "$T/" 2>/dev/null; rm -rf $T/d $T/rudolf-webkit $T/cc' EXIT
i=0; while [ $i -lt 40 ] && ! DISPLAY=$DSP xdotool getmouselocation >/dev/null 2>&1; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
python3 $HERE/../host/fixtures/xkeys.py --hold $DSP   # (the test password's "ü" a key of its own, as same_t.sh)
LITE_FAKETIME=$FT node $HERE/litesame163_t.js $BIN $D $OUT $PORT $DSP $ONLY; r=$?
echo "pictures: $OUT"; exit $r
