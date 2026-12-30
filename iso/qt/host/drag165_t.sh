#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 6, item 3; the numbers: docs/latency-1.6.5.md): the windows' shadows on the desktop, without a compositor, and a window dragged with several others open.
# This tree's rudolf-native and the same source built with -DSHADOW_EACH (every window's shadow made anew each time the desktop is drawn, as before) with the stand-in rudolfd under Xvfb:
#   - the shadows are the same points as before: windows large and small, one over another, moved, minimised, closed, maximised, at 100, 125 and 150 %;
#   - while a window is dragged or made another size its shadow is where it is, and nothing of it stays behind;
#   - what a step costs the desktop; and many moves waiting at once (a mouse that reports a thousand times a second) are one step.
#   sh drag165_t.sh        DRAG165_KEEP=DIR: the pictures; DRAG165_OUT=FILE: the numbers; DRAG165_OLD=RUDOLF-NATIVE: compared with that one instead. Port 8674, display :98.
# Needs Xvfb, xdotool, imagemagick, node, python3 with PIL and numpy, gcc, WebKitGTK's headers, libxcomposite-dev.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/drag165.XXXXXX) || exit 1; PORT=${DRAG165_PORT:-8674}; DSP=${DRAG165_DSP:-:98}; W=1920; H=1080; NP=; RDP=; XV=; PS=
K=${DRAG165_KEEP:-$T/keep}; mkdir -p $K; OUT=${DRAG165_OUT:-$T/out}; : > $OUT; trap 'kill $PS $NP $RDP $XV 2>/dev/null; rm -rf "${T:?}"' EXIT
nap() { timeout $1 tail -f /dev/null; }
R=0; N=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $N. $1"; else echo "FAIL $N. $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; nap 0.1; i=$((i+1)); done; return 1; }
gcc -O2 -Wall -Wextra -Werror -o $T/probe $HERE/fixtures/compprobe.c -lX11 -lXext -lXcomposite || { echo "FAIL the probe builds"; exit 1; }
for b in now each; do gcc -O2 -Wall -Werror -Wno-misleading-indentation -Wno-deprecated-declarations $([ $b = each ] && echo -DSHADOW_EACH) $DRAG165_CFLAGS -o $T/$b $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm || { echo "FAIL build $b"; exit 1; }; done
[ -z "$DRAG165_OLD" ] || cp "$DRAG165_OLD" $T/each   # (another rudolf-native to compare with: main's)
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); touch $D/apps-fixed $D/gamemode-off
set_() { printf '{"s":{"bs":"solid","b1":"#6699bb","b2":"#6699bb","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd","dm":"light","trs":"none","trm":"none","scale":%s%s},"pins":["notepad"],"notes":2,"wallpaper":false,"sys":{"sson":false,"ssmin":1,"lockss":true,"lockmin":0}}\n' "$1" "$2" > $D/settings.new; mv $D/settings.new $D/settings.json; }; set_ 100
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
export LIBGL_ALWAYS_SOFTWARE=1 DISPLAY=$DSP; Xvfb $DSP -screen 0 ${W}x${H}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!; w8 'xdotool getmouselocation >/dev/null 2>&1' 100; python3 $HERE/fixtures/xkeys.py --hold $DSP
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }
go() {   # BUILD
	[ -z "$NP" ] || { kill $PS $NP 2>/dev/null; wait $NP 2>/dev/null; }; PS=; rm -f $D/state; BLD=$1
	(cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state exec $T/$1 --size=${W}x${H} --draw=soft --base=http://127.0.0.1:$PORT >> $T/native.log 2>&1) & NP=$!
	w8 pwfield 400; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; nap 0.3; xdotool key Return; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 300; w8 '! grep -q "^toast " $D/state' 200; nap 2; PID=$(pgrep -P $NP -x rudolf-native || echo $NP); }
open() { n=$1; shift; : > $T/$n.out; "$T/probe" live "$@" 0 9999 > $T/$n.out 2>&1 & eval "P_$n=$!"; PS="$PS $!"; w8 "[ -s $T/$n.out ]" 50; w8 "grep -q '^client $(sed -n 's/^window //p' $T/$n.out) ' $D/state" 50; nap 0.3; }
end() { eval "kill \$P_$1; wait \$P_$1 2>/dev/null"; nap 0.6; }
# geo NAME: its place and size on the screen, edges and title bar too
geo() { f=0x$(grep "^client $(sed -n 's/^window //p' $T/$1.out) " $D/state | awk '{print $3}'); xdotool getwindowgeometry --shell $f | awk -F= '{v[$1] = $2} END {print v["X"], v["Y"], v["WIDTH"], v["HEIGHT"]}'; }
nm() { echo "$1" | tr -d '":' | tr ',' '-'; }   # (a picture's name)
shot() { import -silent -window root "$K/$BLD-$(nm "$1").png"; }
cat > $T/off.py <<'P'
import sys, numpy as np
from PIL import Image
a, b = (np.asarray(Image.open(f).convert('RGB')).astype(int)[:1020] for f in sys.argv[1:3])   # (not the taskbar: its clock)
d = np.abs(a - b).max(axis=2); y, x = np.nonzero(d); print(len(x), int(d.max()), (int(x.min()), int(y.min()), int(x.max()), int(y.max())) if len(x) else '')
P
off() { python3 $T/off.py "$K/$(nm "$1").png" "$K/$(nm "$2").png"; }
grab() { set -- $(geo $1) $2 $3; xdotool mousemove $(($1 + 150)) $(($2 + 14)) mousedown 1; GX=$(($1 + 150)); GY=$(($2 + 14)); nap 0.2; }
drop() { xdotool mouseup 1; nap 0.6; }
steps() { i=1; c=; while [ $i -le $3 ]; do c="$c mousemove $((GX + $1 * i / $3)) $((GY + $2 * i / $3)) sleep ${4:-0.017}"; i=$((i+1)); done; xdotool $c; GX=$((GX + $1)); GY=$((GY + $2)); }
away() { xdotool mousemove 1900 5; nap 0.3; }
cpu() { awk '{print ($14 + $15) * 10}' /proc/$PID/stat; }

pics() {   # the same things done in each build, each time a picture
	open a 200 120 900 600; open b 700 300 700 500; open c 1300 500 220 90; away; shot rest$1
	grab c; steps -500 -120 12; drop; away; shot moved$1
	grab b; steps 160 -60 10; nap 0.4; shot held$1; drop; away; shot dropped$1
	set -- $(geo b) $1; xdotool mousemove $(($1 + $3 - 2)) $(($2 + $4 - 2)) mousedown 1; GX=$(($1 + $3 - 2)); GY=$(($2 + $4 - 2)); steps -260 -170 12; nap 0.4; shot sizing$5; drop; away; shot sized$5
	end c; shot closed$5; set -- $(geo a) $5; xdotool mousemove $(($1 + 150)) $(($2 + 14)) click --repeat 2 --delay 80 1; nap 1; away; shot max$5; xdotool mousemove 300 14 click --repeat 2 --delay 80 1; nap 1; away; shot unmax$5
	xdotool key super+d; nap 1; away; shot desk$5; end a; end b; away; shot none$5; }
for z in 100 125 150; do set_ $z; for b in now each; do go $b; pics $z; done
	bad=; for p in rest moved dropped sized closed max unmax desk none; do o=$(off now-$p$z each-$p$z); [ "${o%% *}" = 0 ] || bad="$bad $p: $o;"; done
	ok "$z %: the shadows are the same points as each made anew (9 pictures: at rest, moved, let go, sized, closed, maximised and back, the desktop shown, all closed)" "$([ -z "$bad" ] && echo 1)" "$bad"
	h=$(off now-held$z now-dropped$z); e=$(off each-held$z each-dropped$z); h2=$(off now-sizing$z now-sized$z); e2=$(off each-sizing$z each-sized$z)
	ok "$z %: the button still held, the picture is what it is when let go: the shadow has come along ($h points differ; sized: $h2; before: $e; $e2)" "$([ "${h%% *}" = 0 ] && [ "${h2%% *}" = 0 ] && echo 1)" "$h $h2"
done
# the title bars, now drawn on a picture of their own size: each style, the colours, large writing, a scale that leaves no whole points
LOOKS='100 "twstyle":"wire"
100 "twstyle":"mono"
100 "twstyle":"candy"
100 "twstyle":"retro"
110 "twstyle":"candy","twacm":"comp"
90 "dm":"dark"
175 "twstyle":"wire","dm":"dark"
100 "cb":"hc"
100 "cb":"deutan","twstyle":"retro"
125 "fs":30,"twstyle":"mono"
100 "mag":true'
for b in now each; do echo "$LOOKS" | while read z k; do set_ $z ",$k"; go $b; open a 200 120 900 600; open b 700 300 700 500; away; shot "look$z$k"; xdotool mousemove 45 40 click 1; nap 0.5; grab a; steps 330 200 1; drop; xdotool mousemove 420 180; nap 0.6; shot "look2$z$k"; kill $PS $NP; wait $NP 2>/dev/null; done; NP=; PS=; done
bad=$(echo "$LOOKS" | while read z k; do for p in look look2; do o=$(off "now-$p$z$k" "each-$p$z$k"); [ "${o%% *}" = 0 ] || echo "$p $z $k: $o;"; done; done); ok "the title bars and frames in every style, dark, high contrast, a colour filter, large writing, 90 to 175 %, and under the magnifier: the same points, before and after a drag" "$([ -z "$bad" ] && echo 1)" "$bad"
set_ 100
# ---- what it costs: six large windows, one of them dragged and sized; the processor's time of rudolf-native for a step
for b in each now; do go $b; for i in 1 2 3 4 5 6; do open w$i $((60 + 90 * i)) $((20 + 40 * i)) 1100 650; done; away
	grab w6; r=; for k in 1 2 3 4; do a=$(cpu); steps -300 -120 40; steps 300 120 40; r="$r $(( ($(cpu) - a) * 10 / 80 ))"; done; drop
	set -- $(geo w6); xdotool mousemove $(($1 + $3 - 2)) $(($2 + $4 - 2)) mousedown 1; GX=$(($1 + $3 - 2)); GY=$(($2 + $4 - 2)); s=; for k in 1 2 3 4; do a=$(cpu); steps -300 -200 40; steps 300 200 40; s="$s $(( ($(cpu) - a) * 10 / 80 ))"; done
	# (a thousand moves a second for a second: how far behind the desktop is at the end of it)
	set -- $(geo w6); g=$(($3 - 100)); for k in 1 2 3 4 5; do steps -200 -150 100 0.001; steps 200 150 100 0.001; done; xdotool mousemove_relative -- -100 0; t0=$(date +%s%N); i=0; while set -- $(geo w6); [ "$3" != $g ] && [ $i -lt 2000 ]; do i=$((i+1)); done; f=$(( ($(date +%s%N) - t0) / 1000000 )); drop
	echo "$b: a step of a drag$r tenths of a ms (four times 80 steps); of a new size$s; 1000 moves as fast as they come, sizing: the last one done $f ms after it was made" | tee -a $OUT; eval "${b}_d='$r'; ${b}_s='$s'; ${b}_f=$f"; done
most() { printf '%s\n' "$@" | sort -n | tail -1; }; least() { printf '%s\n' "$@" | sort -n | head -1; }
ok "a step of a drag costs less than half of what it did ($now_d for $each_d)" "$([ $(( $(most $now_d) * 2 )) -lt $(least $each_d) ] && echo 1)"
ok "...and of a new size less too ($now_s for $each_s); behind a thousand moves a second it is not ($now_f ms; the other $each_f)" "$([ $(most $now_s) -lt $(least $each_s) ] && [ $now_f -le 150 ] && echo 1)"
echo "$((N - R))/$N"; exit $R
