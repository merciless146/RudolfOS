#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 6, item 2; docs/latency-1.6.5.md): when the native desktop's compositor paints (native-comp.inc, nc_when): on a screen that is refreshed, shortly
# before the refresh, with all that came by then in one picture; where there is no refresh to go by (Xvfb, a graphics card without), at once. This tree's rudolf-native and the same source
# built with -DNC_AT_ONCE (painted at the first change, as before) with the stand-in rudolfd, on Xvfb and on Xorg's dummy driver with a refresh of its own (fixtures/vbldrv.c).
#   sh late165_t.sh        LATE165_OUT=FILE: the numbers. LATE165_N=60  Port 8673, displays :99 and :139. Root (Xorg).
# Needs Xvfb, xserver-xorg-core, xserver-xorg-video-dummy, xserver-xorg-dev, xdotool, node, python3, gcc, WebKitGTK's headers, libxcomposite-dev.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/late165.XXXXXX) || exit 1; PORT=${LATE165_PORT:-8673}; DSP=${LATE165_DSP:-:99}; X2=:$((${DSP#:} + 40)); W=1920; H=1080; NP=; RDP=; XV=; PS=
OUT=${LATE165_OUT:-$T/out}; : > $OUT; CNT=${LATE165_N:-60}; trap 'kill -CONT $CP 2>/dev/null; kill $PS $NP $RDP $XV 2>/dev/null; rm -rf "${T:?}"' EXIT
nap() { timeout $1 tail -f /dev/null; }
R=0; ok() { if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; nap 0.1; i=$((i+1)); done; return 1; }
[ "$(id -u)" = 0 ] && [ -f /usr/lib/xorg/modules/drivers/dummy_drv.so ] || { echo "SKIP: needs root and Xorg's dummy driver"; exit 0; }
F=$HERE/fixtures; mkdir -p $T/m/drivers
gcc -O2 -Wall -Wextra -Werror -o $T/probe $F/compprobe.c -lX11 -lXext -lXcomposite && gcc -O2 -Wall -Wextra -Wno-misleading-indentation -Werror -o $T/step $F/latestep.c -lX11 && gcc -O2 -Wall -Wextra -Werror -o $T/load165 $F/load165.c \
	&& gcc -O2 -fPIC -shared $(pkg-config --cflags xorg-server) -o $T/m/drivers/dummy_drv.so $F/vbldrv.c || { echo "FAIL the probes build"; exit 1; }
for b in late once; do
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations $([ $b = once ] && echo -DNC_AT_ONCE) $LATE165_CFLAGS -o $T/$b $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	! grep -q warning $T/cc || { cat $T/cc; echo "FAIL build warnings"; exit 1; }; done
D=$T/d; mkdir -p $D; node $F/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); touch $D/apps-fixed
printf '%s\n' '{"s":{"bs":"solid","b1":"#224466","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd","dm":"light","trs":"none","trm":"none","compos":true},"pins":["notepad"],"notes":2,"wallpaper":false}' > $D/settings.json
python3 $F/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
paints() { cut -d' ' -f2 $D/state.comp; }; clock() { sed -n 's/.* clock \([^ ]*\) \([0-9.]*\).*/\1 \2/p' $D/state.comp; }; missed() { sed -n 's/.* missed \([0-9]*\).*/\1/p' $D/state.comp; }
pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }
xsrv() {   # HZ, or none: Xvfb
	[ -z "$XV" ] || { kill $XV; wait $XV 2>/dev/null; }; : > $T/say
	if [ $1 = none ]; then export DISPLAY=$DSP; Xvfb $DSP -screen 0 ${W}x${H}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
	else export DISPLAY=$X2; printf 'Section "Files"\n ModulePath "%s,/usr/lib/xorg/modules"\nEndSection\nSection "Device"\n Identifier "d"\n Driver "dummy"\n VideoRam 256000\nEndSection\nSection "Monitor"\n Identifier "m"\n HorizSync 5.0-1000.0\n VertRefresh 5.0-200.0\nEndSection\nSection "Screen"\n Identifier "s"\n Device "d"\n Monitor "m"\n DefaultDepth 24\n SubSection "Display"\n  Depth 24\n  Modes "%s"\n  Virtual %s\n EndSubSection\nEndSection\n' $T/m ${W}x${H} "$W $H" > $T/xorg.conf
		VBL_HZ=$1 VBL_SAY=$T/say Xorg $X2 -config $T/xorg.conf -noreset -nolisten tcp -logfile $T/xorg.log >/dev/null 2>&1 & XV=$!; fi
	w8 'xdotool getmouselocation >/dev/null 2>&1' 150; python3 $F/xkeys.py --hold $DISPLAY; }
go() {   # BUILD: signed in, the compositor on
	[ -z "$NP" ] || { kill $NP 2>/dev/null; wait $NP 2>/dev/null; }; rm -f $D/state $D/state.comp $D/.rudolf-comp
	(cd $D && HOME=$D LIBGL_ALWAYS_SOFTWARE=1 RUDOLF_NATIVE_STATE=$D/state exec $T/$1 --size=${W}x${H} --draw=soft --base=http://127.0.0.1:$PORT >> $T/native.log 2>&1) & NP=$!
	w8 'pwfield || [ "$(st user)" = Ann ]' 400; [ "$(st user)" = Ann ] || { LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; nap 0.3; xdotool key Return; }
	w8 '[ "$(st user)" = Ann ] && [ "$(st compositor)" = "1 ok" ]' 300; CP=$(pgrep -P "$(pgrep -P $NP -x rudolf-compkeep)" -x rudolf-comp); xdotool mousemove 1700 500; nap 4; }
J() { python3 -c "import json,sys;v=json.load(open(sys.argv[1]));print(eval(sys.argv[2],{'v':v}))" $T/step.out "$1"; }
step() { a=$(paints); $T/step --n $CNT --step 6 > $T/step.out 2>&1; s50=$(J "v['second_ms']['p50']"); s95=$(J "v['second_ms']['p95']"); per=$(python3 -c "print(round(($(paints) - $a) / $CNT, 2))"); echo "$1 second step: p50 $s50 ms p95 $s95 ms, $per paints a round (both steps and what clears them), missed $(J "v['missed']"), its first step seen by itself $(J "v['first_n']") times" | tee -a $OUT; }
lt() { python3 -c "print(int($1))"; }
busy() { P0=$(paints); $T/probe busy 1300 500 400 300 400 3 > /dev/null 2>&1 & BP=$!; nap 1; a=$(paints); nap 1.5; b=$(paints); wait $BP; rate=$(python3 -c "print(round(($b - $a) / 1.5))"); }

# ---- a screen that is refreshed 59.94 times a second
xsrv 59.94; go once; step "60 Hz, at once:"; o50=$s50; op=$per
go late; step "60 Hz, late:  "; ok "1. the refresh is known: $(clock) ms" "$(lt "'$(clock)'.split()[0] == 'refresh' and abs(float('$(clock)'.split()[1]) - 16.683) < .3")" "$(cat $D/state.comp)"
ok "2. the second of two steps 6 ms apart is on the screen sooner than painted at once ($s50 ms for $o50)" "$(lt "$s50 < $o50 - 2")" "$s50 $o50"
ok "3. ...in fewer pictures ($per a round for $op)" "$(lt "$per < $op - .3")" "$per $op"
m=$(missed); busy; ok "4. a window that draws itself 400 times a second: $rate pictures a second, $(($(missed) - m)) of them a refresh late" "$(lt "54 <= $rate <= 62 and $(($(missed) - m)) <= 12")" "$rate $(cat $D/state.comp)"
nap 1; a=$(paints); v=$(awk '/^voluntary/ {print $2}' /proc/$CP/status); nap 10; u=$(awk '/^voluntary/ {print $2}' /proc/$CP/status)
b=$(($(paints) - a))
ok "5. nothing changes for 10 s: it does not wake but for the taskbar's clock (woken $((u - v)) times, $b paints)" "$(lt "$((u - v)) <= 6 + 4 * $b and $b <= 2")" "$v $u $b"
i=0; while [ $i -lt $(($(nproc) * 3)) ]; do $T/load165 burn $T/n$i 1 & PS="$PS $!"; i=$((i + 1)); done; busy; pkill -P $$ -x load165; for p in $PS; do wait $p 2>/dev/null; done; PS=
ok "6. the processors taken: it is never put off for good ($rate pictures a second)" "$(lt "$rate >= 15")" "$rate"
# ...and the refresh goes away: the monitor off, then back; then Present says nothing more
echo off > $T/say; nap 0.2; busy; busy; c1="$(clock)"; r1=$rate; : > $T/say; nap 1.5; busy; busy; ok "7. the monitor gone: painted by the clock ($r1 a second); back: by the refresh again ($(clock))" "$(lt "'$c1'.startswith('none') and 45 <= $r1 <= 66 and '$(clock)'.startswith('refresh')")" "$c1, $r1, $(clock)"
echo dead > $T/say; nap 0.2; busy; busy; ok "8. Present says nothing more: painted by the clock ($rate a second), and still there" "$(lt "45 <= $rate <= 66 and '$(st compositor)' == '1 ok'")" "$rate $(cat $D/state.comp) $(st compositor)"
# ---- 144 a second
xsrv 144; go late; step "144 Hz, late: "; busy; ok "9. 144 a second: known ($(clock)), and painted so often ($rate)" "$(lt "abs(float('$(clock)'.split()[1]) - 6.944) < .3 and 120 <= $rate <= 148")" "$(clock) $rate"
# ---- the screen gets another size and it locks while a picture waits for its refresh (0.4 s here, so that one does; the desktop then held up, as on a busy computer): that picture, of the
# size before, must not come over the locked screen. In each round: what was seen after the lock's first black that is neither black nor the lock screen
xsrv 2.5; gcc -O2 -Wall -Wextra -Werror -o $T/eye $F/lockprobe.c -lX11 || { echo "FAIL the eye builds"; exit 1; }; go late; $T/probe busy 60 60 700 500 200 200 > /dev/null 2>&1 & PS="$PS $!"; nap 1; w=; m=${W}x$H
for i in 1 2 3 4 5 6; do case $m in 1024*) m=${W}x$H;; *) m=1024x768;; esac
	$T/eye see 2 300,300 > $T/eye1 & E=$!; nap 0.3; kill -STOP $CP; xrandr --output DUMMY0 --mode $m --fb $m; xdotool key super+l; nap 0.04; kill -CONT $CP; w8 'grep -q "locked 1" $D/state.comp' 30; kill -STOP $NP; nap 0.6; kill -CONT $NP; wait $E
	w="$w $(awk '/^looks/ {next} {c[n++] = $3} END {for (i = 0; i < n; i++) {if (c[i] == "000000") k = 1; else if (k && c[i] != c[n - 1]) b++}; print k ? b + 0 : "never-black"}' $T/eye1)"
	w8 pwfield 60; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; nap 0.3; xdotool key Return; w8 '[ "$(st locked)" = 0 ]' 100; nap 0.5; done
ok "12. locked just as the screen gets another size, six times: the picture still waiting for its refresh does not come over the locked screen" "$([ "$w" = " 0 0 0 0 0 0" ] && echo 1)" "seen again:$w"
# ---- no refresh to go by
xsrv none; go once; step "none, at once:"; o50=$s50; go late; step "none, late:   "
ok "10. no refresh to go by ($(clock)): on the screen at once ($s50 ms; waiting for one that is made up $o50)" "$(lt "'$(clock)'.startswith('none') and $s50 < 6 and $s50 < $o50 - 4")" "$(clock) $s50 $o50"
busy; ok "11. ...and $rate pictures a second at most" "$(lt "50 <= $rate <= 64")" "$rate"
grep -v "^$" $T/native.log | grep -i "compositor" | head -5; exit $R
