#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 21, item 7; task FC-O, 2026-12-24; not F6, which is on Native): Oracle's windows in Chromium mode have ONE
# set of window buttons, Rudolf's. With "Keep my websites encrypted with my account" on, and for Tor windows, Oracle is a Chromium
# of its own beside the desktop's (rudolfd's orawin and torwin: rudolf-launch --oracle), its window framed by the desktop page
# (xframe62.js) and placed by rudolf-display. Here: rudolf-display (Chromium mode's window manager) on a virtual screen, the
# desktop page in Chromium with a stand-in rudolfd, and Rudolf's own shell (iso/shell, signed with a test key) opened by the real
# rudolf-launch as RudolfOracle and RudolfTor (orabtn164_t.js). Needs root (a private /run in a mount namespace), Xvfb, xdotool,
# xwininfo, xprop, ImageMagick, gcc, python3 with cryptography, node with Playwright and its Chromium.
#   sh orabtn164_t.sh [OUT]   (ports 8604 to 8607; display :92; OB_SCREEN=1920x1080, OB_DPR=1)
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
[ -z "$OB_INNER" ] && exec env OB_INNER=1 unshare -m sh "$0" "$@"
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; T=$(mktemp -d /tmp/ob164.XXXXXX); chmod 755 $T; DSP=${OB_DSP:-:92}; SCR=${OB_SCREEN:-1920x1080}
OUT=${1:-$T/out}; mkdir -p "$OUT"
for c in Xvfb xdotool xwininfo xprop import convert node gcc python3; do command -v $c >/dev/null || { echo "SKIP: needs $c"; exit 0; }; done
mount --make-rprivate / 2>/dev/null; mount -t tmpfs none /run; mkdir -p /run/rudolf   # (rudolf-display's files: this namespace's own)
L=/usr/lib/x86_64-linux-gnu
gcc -O2 -Wall -o $T/rds $SYS/rudolf-display.c -I$SYS -lX11 $L/libXtst.so.6 $L/libXfixes.so.3 $L/libXrandr.so.2 -lm 2>$T/cc || { cat $T/cc; echo "FAIL build rudolf-display"; exit 1; }
gcc -O2 -Wall -o $T/launch $SYS/rudolf-launch.c 2>$T/cc || { cat $T/cc; echo "FAIL build rudolf-launch"; exit 1; }
gcc -O2 -Wall -o $T/xc $HERE/fixtures/xwmclient.c -lX11 2>$T/cc || { cat $T/cc; echo "FAIL build xwmclient"; exit 1; }
Xvfb $DSP -screen 0 ${SCR}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
export DISPLAY=$DSP
trap 'kill $RDS $XV 2>/dev/null; pkill -f "$T/" 2>/dev/null; umount -l /run 2>/dev/null; rm -rf $T' EXIT
i=0; while [ $i -lt 40 ] && ! xdotool getmouselocation >/dev/null 2>&1; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
echo "bottom 48" > /run/rudolf/strut; echo desktop > /run/rudolf/wm; rm -f /run/rudolf/wm-native
$T/rds --input > $T/rds.log 2>&1 & RDS=$!
OB_T=$T OB_OUT=$OUT OB_SCREEN=$SCR node $HERE/orabtn164_t.js
