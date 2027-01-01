#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 6, item 5): what dragging a window costs in Chromium mode (fixtures/page165.js) and in Lite (page165_lite.js): the page
# as built, in the browser the session's own way (drawn by the processor), under Xvfb, the inputs made and seen from outside (latprobe.c).
#   - a dragged window is a picture of its own only while the button is held, the same points as at rest, at 100, 125 and 150 %;
#   - dragged or sized, it goes with the pointer at each Display scaling (1.6.4: 50 points for the pointer's 40 at 125 %);
#   - in Lite a drag marks no text;
#   - then the same page with that picture taken back ("old") and as it is ("new"), in turns: the delay, and the processor's time a step takes.
# PAGE165_OUT=FILE the numbers; PAGE165_KEEP=DIR the pictures; PAGE165_TURNS=N (2); PAGE165_QUICK=1 without the turns.
#   sh page165_t.sh [WWW] [CHROME]        needs Xvfb, xdotool, ImageMagick, gcc with libXtst's headers, node with Playwright, python3 with PIL; Lite:
#   WebKitGTK's headers (left out without them)
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/page165.XXXXXX); WWW=$1
for c in Xvfb xdotool import gcc node python3; do command -v $c >/dev/null || { echo "SKIP: needs $c"; exit 0; }; done
gcc -O2 -Wall -o $T/latprobe $HERE/fixtures/latprobe.c -lXtst -lXext -lX11 || { echo "FAIL latprobe does not build"; exit 1; }
if [ -z "$WWW" ]; then WWW=$T/www; cp -r $HERE/../../www $WWW && (cd $HERE/../../../desktop && python3 build19.py $WWW/index.html >/dev/null) || { echo "FAIL the page does not build"; exit 1; }; fi
NODE_PATH=${NODE_PATH:-$(npm root -g 2>/dev/null)} node $HERE/fixtures/page165.js $T $WWW $2; r=$?
if pkg-config --exists webkit2gtk-4.1 2>/dev/null; then echo "== Lite"
	gcc -O2 -w -o $T/rudolf-webkit $HERE/../../sys/rudolf-webkit.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 && node $HERE/fixtures/page165_lite.js $T $WWW || r=1
else echo "NOTE: no WebKitGTK headers: Lite is left out"; fi
rm -rf $T; exit $r
