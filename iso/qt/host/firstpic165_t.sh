#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 6, item 3; the numbers: docs/latency-1.6.5.md): a window that opens does not hold the native desktop while its page has no picture yet (drawn without a graphics card).
# This tree's rudolf-native and the same source built with -DUNSEEN_DRAWN (the view drawn while its window is still out of sight, as before) with the stand-in rudolfd under Xvfb:
#   - how long the drawing thread is away from the keys and clicks while Notepad, the Calculator and Settings open (fixtures/loophold.c);
#   - seen from outside (fixtures/latprobe.c): a click to the window's whole picture, and the Start menu asked for while a window opens;
#   - the windows' pictures are the same points: just opened, minimised and back, and uncovered after WebKit has let its picture go (10 s);
#   - a page that is late (its window shown under a cover after 2.5 s) holds nothing either, and is whole when the cover goes.
#   sh firstpic165_t.sh        FIRSTPIC165_KEEP=DIR: the pictures; FIRSTPIC165_OUT=FILE: the numbers; FIRSTPIC165_OLD=RUDOLF-NATIVE: compared with that one instead (main's). Port 8692, display :92.
# Needs Xvfb, xdotool, imagemagick, node, python3 with PIL and numpy, gcc, WebKitGTK's headers, libxtst-dev.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/firstpic165.XXXXXX) || exit 1; PORT=${FIRSTPIC165_PORT:-8692}; DSP=${FIRSTPIC165_DSP:-:92}; W=1920; H=1080; NP=; RDP=; XV=
K=${FIRSTPIC165_KEEP:-$T/keep}; mkdir -p $K; OUT=${FIRSTPIC165_OUT:-$T/out}; : > $OUT; trap 'kill $NP $RDP $XV 2>/dev/null; rm -rf "${T:?}"' EXIT
nap() { timeout $1 tail -f /dev/null; }
R=0; N=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $N. $1"; else echo "FAIL $N. $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; nap 0.1; i=$((i+1)); done; return 1; }
gcc -O2 -Wall -Wextra -Werror -shared -fPIC -o $T/loophold.so $HERE/fixtures/loophold.c -ldl || { echo "FAIL loophold builds"; exit 1; }
gcc -O2 -Wall -Wextra -Werror -o $T/latprobe $HERE/fixtures/latprobe.c -lXtst -lXext -lX11 || { echo "FAIL latprobe builds"; exit 1; }
for b in now old; do gcc -O2 -Wall -Werror -Wno-misleading-indentation -Wno-deprecated-declarations $([ $b = old ] && echo -DUNSEEN_DRAWN) $FIRSTPIC165_CFLAGS -o $T/$b $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm || { echo "FAIL build $b"; exit 1; }; done
[ -z "$FIRSTPIC165_OLD" ] || cp "$FIRSTPIC165_OLD" $T/old
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); touch $D/apps-fixed $D/gamemode-off
printf '%s\n' '{"s":{"bs":"solid","b1":"#6699bb","b2":"#6699bb","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd","dm":"light","trs":"none","trm":"none","scale":100},"pins":["notepad","calc","settings"],"notes":2,"wallpaper":false,"sys":{"sson":false,"ssmin":1,"lockss":true,"lockmin":0}}' > $D/settings.json
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
export LIBGL_ALWAYS_SOFTWARE=1 DISPLAY=$DSP; Xvfb $DSP -screen 0 ${W}x${H}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!; w8 'xdotool getmouselocation >/dev/null 2>&1' 100; python3 $HERE/fixtures/xkeys.py --hold $DSP
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }
go() {   # BUILD
	[ -z "$NP" ] || { kill $NP; wait $NP 2>/dev/null; }; BLD=$1; unlink $D/state 2>/dev/null; rm -f $T/$1.hold.*
	(cd $D && HOME=$D LD_PRELOAD=$T/loophold.so LOOPHOLD=$T/$1.hold RUDOLF_NATIVE_STATE=$D/state exec $T/$1 --size=${W}x${H} --draw=soft --base=http://127.0.0.1:$PORT >> $T/$1.log 2>&1) & NP=$!
	w8 pwfield 400; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; nap 0.3; xdotool key Return; w8 '[ "$(st user)" = Ann ] && grep -q "^hit pin settings" $D/state' 300; w8 '! grep -q "^toast " $D/state' 200; nap 4
	HL=$T/$1.hold.$(pgrep -P $NP -x $1 || echo $NP); [ -s $HL ] || HL=$(ls -S $T/$1.hold.* | head -1); }
pin() { set -- $(grep "^hit pin $1 " $D/state | cut -d' ' -f4-); echo $(($1 + $3 / 2)) $(($2 + $4 / 2)); }
client() { grep "^client .*app=$1 " $D/state | head -1; }
opened() { w8 '[ -n "$(client '$1')" ] && [ "$(st wopen)" = 0 ]' 120; }
shut() { set -- $1 $(client $1); [ $# -gt 1 ] || return; xdotool key alt+F4; w8 '[ -z "$(client '$1')" ]' 60; nap 0.5; }
since() { L0=$(wc -l < $HL); }; held() { tail -n +$((L0 + 1)) $HL | awk '{if ($2 > m) m = $2} END {printf "%d\n", m + .5}'; }
away() { xdotool mousemove 1900 5; nap 0.6; }
# pic NAME APP: the window alone, without its frame's edges (and no blinking caret: another window has the keyboard)
# (taken once it stands still: two looks 0.7 s apart the same, and a page in it, more than 20 colours; a slow machine's page came after a fixed wait; 20 s at most, then as it is)
pic() { q=; j=0; while [ $j -lt 25 ]; do set -- $1 $2 $(client $2); import -silent -window root -crop "$8x$9+$6+$7" +repage "$K/$BLD-$1.png"; p=$(identify -format '%# %k' "$K/$BLD-$1.png"); [ "$p" = "$q" ] && [ "${p##* }" -gt 20 ] && return; q=$p; j=$((j + 1)); nap 0.7; done; echo "$BLD: $1 did not stand still, or is empty ($p)" | tee -a $OUT; }
# back APP: its minimised window back by its taskbar button, above the others
back() { client $1 | grep -q ' min=1 ' || echo "$1 was not minimised" >> $T/notback; xdotool mousemove $(pin $1) click 1; w8 'client '$1' | grep -q " min=0 "' 30 || echo "$1 did not come back" >> $T/notback; nap 1; away; xdotool mousemove 1200 800 click 1; away; }
med() { tr ' ' '\n' | grep . | sort -n | awk '{a[NR] = $1} END {print a[int((NR + 1) / 2)]}'; }
ms() { python3 -I -c "import json,sys; o=json.loads(sys.stdin.read().strip().split('\n')[-1]); v=o['$1']; print('-' if o.get('missed') or not v else round(v['p50']))"; }
for b in old now; do go $b
	# ---- the holds: each app opened three times, the ones opened before still there
	for a in notepad calc settings; do eval "${b}_$a="; done
	for r in 1 2 3; do for a in notepad calc settings; do since; xdotool mousemove $(pin $a) click 1; opened $a || echo "no $a"; nap 1.5; h=$(held); eval "${b}_$a=\"\$${b}_$a $h\""
			[ $r != 1 ] || { away; xdotool mousemove 1200 800 click 1; away; pic first-$a $a; }; done
		shut settings; shut calc; shut notepad; done
	# (now and then the document that only sends the window on to the apps' page was taken for the page: twelve more)
	m=0; e=0; for r in 1 2 3 4 5 6; do for a in notepad calc; do since; xdotool mousemove $(pin $a) click 1; opened $a; nap 1; h=$(held); [ $h -le $m ] || m=$h; done; shut calc; shut notepad; done; eval "${b}_more=$m"; echo "$b: twelve more: the longest $m ms" | tee -a $OUT
	for a in notepad calc settings; do xdotool mousemove $(pin $a) click 1; opened $a; nap 1; done
	eval "n=\$${b}_notepad c=\$${b}_calc s=\$${b}_settings"; echo "$b: a window opens, the drawing thread's longest time away, ms (three times each): Notepad$n; Calculator$c; Settings$s" | tee -a $OUT
	# ---- the same windows minimised and back, and after WebKit has let their pictures go
	xdotool key super+d; nap 1; for a in notepad calc settings; do back $a; pic back-$a $a; done
	nap 11; xdotool key super+d; nap 11; since; for a in notepad calc settings; do back $a; pic late-$a $a; done; h=$(held); eval "${b}_back=$h"; echo "$b: three windows back after 11 s: $h ms" | tee -a $OUT
	for a in settings calc notepad; do xdotool mousemove $(pin $a) click 1; nap 0.6; shut $a; done
	# ---- from outside: Notepad's page (at 40,20 when it is the only window; its buttons, where no caret blinks: still for 1.5 s, since a slow machine's page comes that long after its frame), and the Start menu asked for 120 ms after the click
	o=; m=; for r in 1 2 3 4 5; do o="$o $($T/latprobe --n 1 --quiet 1500 --limit 8000 --min 200 --region 60,58,420,34 --do "click $(pin notepad)" | ms last_ms)"; nap 1; shut notepad
		m="$m $($T/latprobe --n 1 --quiet 100 --limit 4000 --min 200 --region 60,520,300,300 --do "click $(pin notepad); wait 120; key Super_L" | ms first_ms)"; nap 1.5; xdotool key Escape; nap 0.5; shut notepad; done
	eval "${b}_open='$o' ${b}_menu='$m'"; echo "$b: from the click to Notepad's whole picture, ms:$o; the Start menu asked for while it opens:$m" | tee -a $OUT
	# ---- a late page: busy for 3.5 s as it starts, so its window comes first, covered
	printf '%s' "if(/app=calc/.test(location.hash)&&/oa=/.test(location.search)){const t=Date.now();while(Date.now()-t<3500);}" > $D/inject.js; l0=$(grep -c 'covered until it is' $T/$b.log); since; xdotool mousemove $(pin calc) click 1; opened calc; w8 '[ $(grep -c "covered until it is" $T/$b.log) -gt $l0 ]' 200 || [ $b = old ] || echo "$b: the late page was not covered: $(client calc | cut -c1-200); wopen $(st wopen); $(tail -3 $T/$b.log | tr '\n' ';' | cut -c1-400)" | tee -a $OUT; nap 6; h=$(held); rm -f $D/inject.js
	away; xdotool mousemove 1200 800 click 1; away; pic slow-calc calc; eval "${b}_slow=$h ${b}_cover=$(($(grep -c 'covered until it is' $T/$b.log) - l0))"; echo "$b: a late page: $h ms" | tee -a $OUT
done
cat > $T/off.py <<'P'
import sys, numpy as np
from PIL import Image
a, b = (np.asarray(Image.open(f).convert('RGB')).astype(int) for f in sys.argv[1:3])
if a.shape != b.shape: print(-1, a.shape, b.shape); sys.exit()
d = np.abs(a - b).max(axis=2); y, x = np.nonzero(d); print(len(x), int(d.max()), (int(x.min()), int(y.min()), int(x.max()), int(y.max())) if len(x) else '', 'colours', len(np.unique(a.reshape(-1, 3), axis=0)))
P
x=; for a in notepad calc settings; do eval "v=\$now_$a"; for h in $v; do [ $h -lt 150 ] || x="$x $a $h"; done; done; [ $now_more -lt 150 ] || x="$x more $now_more"; ok "a window that opens does not hold the desktop: 21 openings, each under 150 ms (Notepad$now_notepad; Calculator$now_calc; Settings$now_settings; twelve more: $now_more at most)" "$([ -z "$x" ] && echo 1)" "$x"
x=; for a in notepad calc settings; do eval "v=\$old_$a"; for h in $v; do [ $h -lt 400 ] || x="$x $h"; done; done; ok "...where it was held for half a second before (Notepad$old_notepad; Calculator$old_calc; Settings$old_settings)" "$([ -n "$x" ] && echo 1)" "$x"
bad=; for p in first back late; do for a in notepad calc settings; do o=$(python3 $T/off.py $K/now-$p-$a.png $K/old-$p-$a.png); [ "${o%% *}" = 0 ] && [ "${o##* }" -gt 20 ] || bad="$bad $p-$a: $o;"; done; done; o=$(python3 $T/off.py $K/now-slow-calc.png $K/old-slow-calc.png); [ "${o%% *}" = 0 ] && [ "${o##* }" -gt 20 ] || bad="$bad slow: $o;"
for p in back late; do for a in notepad calc settings; do o=$(python3 $T/off.py $K/now-$p-$a.png $K/now-first-$a.png); [ "${o%% *}" -ge 0 ] && [ "${o%% *}" -lt 2000 ] || bad="$bad $p-$a is not the window as it opened: $o;"; done; done; [ ! -s $T/notback ] || bad="$bad $(cat $T/notback)"
ok "the windows are the same points as before: just opened, minimised and back, back after 11 s, a late page" "$([ -z "$bad" ] && echo 1)" "$bad"
a=$(echo $now_menu | med); b=$(echo $old_menu | med); ok "the Start menu asked for while a window opens comes in $a ms (the middle of five; before: $b)" "$([ "$a" -lt $((b - 100)) ] && echo 1)" "$now_menu, before $old_menu"
a=$(echo $now_open | med); b=$(echo $old_open | med); ok "...and the window itself is whole no later: $a ms after the click (before: $b)" "$([ "$a" -le $((b + 40)) ] && echo 1)" "$now_open, before $old_open"
ok "a late page's window, and windows back after WebKit let their pictures go, hold nothing either ($now_slow and $now_back ms)" "$([ $now_slow -lt 150 ] && [ $now_back -lt 150 ] && [ "$now_cover" = 1 ] && echo 1)" "$now_slow $now_back, covered: $now_cover"
echo "$((N - R))/$N"; exit $R
