#!/bin/sh
# Rudolf OS 1.6.5: the software display (safe graphics, no graphics driver, and what takes over when Xorg ends) shows the desktop. rudolf-display
# copies Xvfb's picture through the X screen's colour ramps (Night light on the native desktop); Xvfb never fills them in, so on Chromium and Lite,
# where nobody sets them, the whole screen was black. rudolf-display and a real Xvfb, the framebuffer a plain file (fixtures/fbshim165.c).
#   sudo sh softpic165_t.sh        SRC=a rudolf-display.c to try instead (main's fails 1, 2 and 4)
# Needs root, Xvfb, setpriv, gcc, the X headers. A mount namespace of its own; stops only what it started.
[ "$1" = in ] || exec unshare -m sh "$0" in
H=$(cd "$(dirname "$0")" && pwd); SYS=$H/../../sys; SRC=${SRC:-$SYS/rudolf-display.c}; P=0; F=0
mount --make-rprivate /; mount -t tmpfs t /run; mkdir -m 777 /run/rudolf /run/rudolf/display /run/xvfb; T=/run/t; mkdir -m 777 $T
ok() { n=$1; shift; if [ "$1" = 0 ]; then P=$((P + 1)); echo "PASS $n"; else F=$((F + 1)); echo "FAIL $n: $2"; fi; }
L=/usr/lib/$(gcc -print-multiarch)
gcc -O2 -w -o $T/rd "$SRC" -I$SYS -lX11 $L/libXtst.so.6 $L/libXfixes.so.3 $L/libXrandr.so.2 -lm && gcc -O2 -w -shared -fPIC -o $T/shim.so $H/fixtures/fbshim165.c -ldl &&
	gcc -O2 -w -o $T/ramp $H/fixtures/ramp165.c -lX11 -lXrandr || { echo "FAIL build"; exit 1; }
N=8; while [ -e /tmp/.X11-unix/X$N ] || [ -e /tmp/.X$N-lock ]; do N=$((N + 1)); done; export DISPLAY=:$N
Xvfb :$N -screen 0 640x480x24 -fbdir /run/xvfb -nolisten tcp -ac -noreset >/dev/null 2>&1 & X=$!
D=; trap 'kill $D $X 2>/dev/null' EXIT
i=0; while [ ! -e /tmp/.X11-unix/X$N ] && [ $i -lt 100 ]; do i=$((i + 1)); timeout 0.1 tail -f /dev/null; done
rest() { timeout "$1" tail -f /dev/null; }
start() { head -c 1228800 /dev/zero > $T/fb; chmod 666 $T/fb; FBFILE=$T/fb FBW=640 FBH=480 LD_PRELOAD=$T/shim.so setpriv --reuid 65534 --regid 65534 --clear-groups $T/rd /run/xvfb/Xvfb_screen0 2>$T/log & D=$!; rest 3; }
px() { od -An -tu1 -j $(((100 * 640 + 100) * 4)) -N 3 $T/fb | tr -s ' '; }          # (blue green red)
xsetroot -solid '#c08040' 2>/dev/null; rest 0.3
echo "     Xvfb's own ramps end at: $($T/ramp show)"
start; a=$(px); ok "1. the desktop is on the screen as the software display starts, nobody having set a colour ramp" $([ "$a" = " 64 128 192" ]; echo $?) "$a"
$T/ramp zeros >/dev/null; rest 2.5; a=$(px); ok "2. ramps that are all 0 (what Xvfb mostly has) are not taken for a black screen" $([ "$a" = " 64 128 192" ]; echo $?) "$a"
$T/ramp night >/dev/null; rest 2.5; a=$(px); set -- $a; ok "3. Night light still colours the picture: blue and green less, red as it was" $([ "$1" -gt 30 ] && [ "$1" -lt 40 ] && [ "$2" -gt 98 ] && [ "$2" -lt 108 ] && [ "$3" -gt 189 ]; echo $?) "$a"
$T/ramp noise >/dev/null; rest 2.5; a=$(px); ok "4. ramps that are nobody's (what was in memory) are not used" $([ "$a" = " 64 128 192" ]; echo $?) "$a"
$T/ramp contrast >/dev/null; rest 2.5; a=$(px); set -- $a; ok "5. High contrast still does: dark darker, light lighter" $([ "$1" -lt 50 ] && [ "$3" -gt 205 ]; echo $?) "$a"
$T/ramp plain >/dev/null; rest 2.5; a=$(px); ok "6. and off again: the picture as it is" $([ "$a" = " 64 128 192" ]; echo $?) "$a"
kill -0 $D 2>/dev/null; ok "7. it still runs" $? "$(tail -n 3 $T/log)"
echo "$P passed, $F failed"; [ $F = 0 ]
