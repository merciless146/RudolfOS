#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11; docs/compositor-1.6.5.md, its second pull request): the native desktop's compositor, iso/sys/native-comp.inc,
# in this tree's rudolf-native under Xvfb with the stand-in rudolfd, turned on and off by the account's setting while the desktop runs:
#   - the screen is the same with it and without it, point for point: windows, a menu, a pop-up, the overview, the magnifier;
#   - it paints only what changed and can be seen, once a refresh, and nothing while nothing changes, whatever the desktop's own process does;
#   - while locked nothing is seen that is not the desktop's own, whatever a program does, also when the compositor is stuck or killed;
#   - it does not start where another one is or the X server cannot, and by the clock where there is no Present; another size of the screen; its memory.
# What programs do to the lock screen otherwise is lock165_t.sh's, which comp165-check.yml runs with the compositor too (LOCK165_COMP=1).
#   sh comp165_t.sh [RUDOLF-NATIVE built with -DCOMP_CORE=2: with 1 there is none at the sign-in screen]        COMP165_KEEP=DIR: the pictures and logs. Port 8671, displays :98 and :138.
# Needs Xvfb, xdotool, xwininfo, ImageMagick, node, python3, gcc, WebKitGTK's headers, libxcomposite-dev.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/comp165.XXXXXX) || exit 1; PORT=${COMP165_PORT:-8671}; DSP=${COMP165_DSP:-:98}; W=1920; H=1080; NP=; RDP=; XV=; PS=
SYS=${COMP165_SYS:-$HERE/../../sys}; K=${COMP165_KEEP:-$T/keep}; mkdir -p $K; BIN=$1
trap 'kill -CONT $NP $CP 2>/dev/null; kill $PS $NP $RDP $XV 2>/dev/null; cp $T/native.log $K/ 2>/dev/null; rm -rf "${T:?}"' EXIT
nap() { timeout $1 tail -f /dev/null; }
R=0; N=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; nap 0.1; i=$((i+1)); done; return 1; }   # (in tenths of a second)
gcc -O2 -Wall -Wextra -Werror -o $T/probe $HERE/fixtures/compprobe.c -lX11 -lXext -lXcomposite && gcc -O2 -o $T/eye $HERE/fixtures/lockprobe.c -lX11 || { echo "FAIL the probes build"; exit 1; }
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -DCOMP_CORE=2 $COMP165_CFLAGS -o $BIN $SYS/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	grep -q warning $T/cc && { cat $T/cc; echo "FAIL build warnings"; exit 1; }
fi
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); touch $D/apps-fixed
python3 -c "import socket,sys; s=socket.socket(); sys.exit(s.connect_ex(('127.0.0.1',$PORT)) == 0)" || { echo "FAIL port $PORT is taken: COMP165_PORT=N"; exit 1; }
set_() { printf '{"s":{"bs":"solid","b1":"#224466","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd","dm":"light","trs":"none","trm":"none"%s},"pins":["notepad","calc","settings"],"notes":2,"wallpaper":false,"sys":{"sson":%s,"ssmin":1,"lockss":true,"lockmin":0}}\n' "$1" ${2:-false} > $D/settings.new; mv $D/settings.new $D/settings.json; }; set_
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
xvfb() { Xvfb $1 -screen 0 ${W}x${H}x24 -nolisten tcp $2 $3 $4 >/dev/null 2>&1 & XV=$!; export DISPLAY=$1; w8 'xdotool getmouselocation >/dev/null 2>&1' 100; python3 $HERE/fixtures/xkeys.py --hold $1; }
export LIBGL_ALWAYS_SOFTWARE=1; xvfb $DSP
go() { (cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state RUDOLF_NATIVE_TEST_EVAL=$D/ev exec $BIN --size=${W}x${H} --draw=soft --base=http://127.0.0.1:$PORT >> $T/native.log 2>&1) & NP=$!; }
quit() { kill $NP; wait $NP 2>/dev/null; NP=; rm -f $D/state; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }
on() { set_ ',"compos":true'"$1"; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); }; off() { set_ ',"compos":false'"$1"; w8 '[ "$(st compositor)" = "0 setting" ]' 100; nap 0.7; }
comp() { pgrep -P "$(pgrep -P $NP -x rudolf-compkeep)" -x rudolf-comp; }
paints() { cut -d' ' -f2 $D/state.comp; }
shot() { import -silent -window root $K/$1.png; }
diff_() { compare -metric AE $K/$1.png $K/$2.png null: 2>&1 | awk '{printf "%.0f", $1}'; }   # (how many points differ at all)
px() { import -silent -window root -crop 1x1+$1+$2 -depth 8 rgb:- | od -An -tx1 | tr -d ' \n'; }
prog() { n=$1; shift; : > $T/$n.out; "$@" > $T/$n.out 2>&1 & eval "P_$n=$!"; PS="$PS $!"; w8 "[ -s $T/$n.out ]" 50; }
end() { for n; do eval "kill \$P_$n 2>/dev/null; wait \$P_$n 2>/dev/null"; done; nap 0.3; }
hit() { grep "^hit $1 " $D/state | head -1 | awk '{print int($4 + $6 / 2), int($5 + $7 / 2)}'; }
typepw() { LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; nap 0.3; xdotool key Return; }
lock() { xdotool key super+l; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; nap 0.5; }; unlock() { typepw; w8 '[ "$(st locked)" = 0 ] && [ "$(st signin)" = 0 ]' 100; nap 1; }
xmem() { awk '/^VmRSS/ {print $2}' /proc/$XV/status; }

# ---- the sign-in screen: signed out is as locked
go; w8 pwfield 400; on; ok "1. started, its picture looked at and right" "$([ "$(st compositor)" = "1 ok" ] && [ -n "$CP" ] && echo 1)" "$(st compositor) $(tail -3 $T/native.log)"
grep -q '^paints [1-9][0-9]* .* locked 1' $D/state.comp; a=$?; typepw; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 200; nap 3
ok "2. signed in through it" "$([ $a = 0 ] && [ "$(st user)" = Ann ] && grep -q 'locked 0' $D/state.comp && echo 1)" "$(st user) $(cat $D/state.comp)"
# ---- the same screen, point for point
prog p1 $T/eye win 200 120 700 500 336699 900; prog p2 $T/eye win 600 300 800 600 996633 900; prog p3 $T/probe win -e 1200 100 300 300 33aa66 900; xdotool mousemove 1700 500; nap 1.5
# same NAME: the screen as it stands with the compositor (NAME-with), without it, and with it again
early() { while [ $(date +%-S) -gt 25 ] || [ $(date +%-S) -lt 7 ]; do nap 1; done; }   # (the taskbar's clock says the same minute in the pictures compared; it is looked at every 5 s)
# (but for the windows' round corners and their shadows on each other, which only the compositor draws: fixtures/compsame.py leaves out just those points; comp165shadow_t.sh has them)
alike() { i=$1; j=$2; shift 2; python3 $HERE/fixtures/compsame.py $K/$i.png $K/$j.png $D/state "$@"; }
same() { early; nap 0.6; shot $1-with; off; shot $1-without; on; nap 0.6; shot $1-again; a=$(alike $1-with $1-without); b=$(alike $1-again $1-without); }
# ...with a pop-up of the desktop's there, opened by $2 and closed by $3 each time: with the compositor it is a see-through window, without it one over a copy, and it closes when that changes.
# What is not of it is the same point for point; in its shadow, mixed in another order, a point may be a little off (2 of 255; comp165pop_t.sh has all kinds of them). Without the taskbar: its button lies under the pointer
near() { alike $1 $2 -t 2 -r 0,0,1920,1034; }
sameo() { early; nap 0.6; shot $1-with; $3; nap 0.5; off; $2; nap 0.7; shot $1-without; $3; on; $2; nap 0.7; shot $1-again; $3; nap 0.5; a=$(near $1-with $1-without); b=$(near $1-again $1-without); }
o_m() { xdotool mousemove 60 400 click 3; w8 'grep -q "^cm " $D/state' 10; }; c_m() { xdotool key Escape; }; o_f() { xdotool mousemove $(hit vol) click 1; w8 'grep -q "^flybtn\|^fly " $D/state' 30; }; c_f() { xdotool mousemove 1700 600 click 1; }
same windows; ok "3. two windows and a round one: the same screen with it and without it, point for point" "$([ "$a $b" = "0 0" ] && echo 1)" "$a $b"
xdotool mousemove 60 400 click 3; w8 'grep -q "^cm " $D/state' 30; nap 0.5; shot menu-with; m=$(diff_ menu-with windows-with); sameo menu o_m c_m
ok "4. ...with a menu open over the desktop" "$([ "$a $b" = "0 0" ] && [ "$m" -gt 5000 ] && echo 1)" "$a $b (the menu itself $m)"
xdotool mousemove $(hit vol) click 1; w8 'grep -q "^flybtn\|^fly " $D/state' 30; nap 1; sameo fly o_f c_f; m=$(diff_ fly-with windows-with)
ok "5. ...with the volume's pop-up" "$([ "$a $b" = "0 0" ] && [ "$m" -gt 5000 ] && echo 1)" "$a $b (the pop-up itself $m)"
early; xdotool mousemove 1700 500; nap 0.5; shot before-ov; xdotool key super+Tab; nap 1.5; shot ov-with; xdotool key Escape; nap 1; shot after-ov; off; xdotool key super+Tab; nap 1.5; shot ov-without; xdotool key Escape; nap 1; on
ok "6. the overview: the same, and the same screen again after it" "$([ "$(diff_ ov-with ov-without)" = 0 ] && [ "$(diff_ before-ov after-ov)" = 0 ] && [ "$(diff_ ov-with before-ov)" -gt 50000 ] && echo 1)" "$(diff_ ov-with ov-without) $(diff_ before-ov after-ov) $(diff_ ov-with before-ov)"
early; shot before-mag; set_ ',"compos":true,"mag":true,"magz":2'; nap 5; shot mag-with; set_ ',"compos":false,"mag":true,"magz":2'; w8 '[ "$(st compositor)" = "0 setting" ]' 100; nap 1; shot mag-without; m="$(alike mag-with mag-without -t 2 -m 1700,500,2 -r 0,302,1920,778) $(alike mag-with mag-without -t 2 -m 1700,500,2 -r 1302,0,618,302) $(convert $K/mag-with.png -format '%[pixel:p{706,294}] ' info:)"; on;   # (not the round window: the desktop's own magnifier leaves the shape of windows out, and what is beside the round one is black in it)
 nap 1; shot mag-after
ok "7. the magnifier: the same, and gone after it" "$([ "${m#0 0 }" != "$m" ] && [ "${m#0 0 }" != "srgb(0,0,0)" ] && [ "$(diff_ mag-with before-mag)" -gt 50000 ] && [ "$(diff_ mag-after before-mag)" = 0 ] && echo 1)" "$m $(diff_ mag-with before-mag) $(diff_ mag-after before-mag)"
prog d1 $T/probe win -3 250 200 200 200 80400000 60; nap 0.5; a=$(px 350 300)
ok "8. a program's see-through window (32 bits) is mixed with what is behind it" "$(python3 -c "
c='$a'; w=[0x33*127/255+0x40, 0x66*127/255, 0x99*127/255]; print(int(all(abs(int(c[2*i:2*i+2],16)-w[i])<=1 for i in range(3))))")" "$a"
end d1
# ---- what it paints, and when
nap 1; a=$(paints); v=$(awk '/^voluntary/ {print $2}' /proc/$CP/status); nap 10; b=$(paints); u=$(awk '/^voluntary/ {print $2}' /proc/$CP/status)
ok "9. nothing changes for 10 s: at most the clock's one paint, and it does not wake (woken: $((u - v)))" "$([ $((b - a)) -le 1 ] && [ $((u - v)) -le 6 ] && echo 1)" "paints $a $b, woken $v $u"
prog q1 $T/probe busy 1300 500 400 300 400 4; a=$(paints); nap 2; b=$(paints); w8 'grep -q ^last $T/q1.out' 60; nap 0.3; c=$(px 1500 650); l=$(sed -n 's/^last //p' $T/q1.out)
ok "10. a window that draws itself 400 times a second: painted once a refresh ($(((b - a) / 2)) a second), and its last picture is the one that stays" "$([ $((b - a)) -ge 60 ] && [ $((b - a)) -le 130 ] && [ "$c" = "$l" ] && echo 1)" "$((b - a)) in 2 s, $c for $l"
end q1; prog q2 $T/probe busy 1300 500 400 300 60 8; prog q3 $T/probe win 1250 450 500 400 445566 30; a=$(paints); nap 2; b=$(paints); c=$(px 1500 650); end q3; d=$(px 1500 650)
ok "11. the same behind another window: nothing is painted; uncovered, it is there" "$([ $((b - a)) -le 2 ] && [ $c = 445566 ] && [ $d != 445566 ] && [ $d != 224466 ] && echo 1)" "$((b - a)) paints, $c $d"
end q2; prog q4 $T/probe busy 1300 500 400 300 60 6; nap 0.5; kill -STOP $NP; a=$(paints); nap 2; b=$(paints); c=$(px 1500 650); nap 0.2; d=$(px 1500 650); kill -CONT $NP; end q4
ok "12. the desktop's own process held for 2 s: the others go on being painted" "$([ $((b - a)) -ge 60 ] && [ $c != $d ] && echo 1)" "$((b - a)) paints, $c $d"
prog o1 $T/eye win 300 200 600 400 123456 60; nap 1; for i in $(seq 1 25); do xdotool windowmove 0x$(sed -n 's/^window //p' $T/o1.out) $((300 + i * 9)) $((200 + i * 5)) windowsize 0x$(sed -n 's/^window //p' $T/o1.out) $((600 - i * 7)) $((400 + i * 3)); done; early; nap 1; shot moved-with; off; shot moved-without; on
ok "13. a window moved and made another size, 25 times without a pause: nothing of it left behind" "$([ "$(alike moved-with moved-without)" = 0 ] && echo 1)" "$(alike moved-with moved-without)"
end o1
# ---- the lock: the eye reads the screen all the while, without a pause, at four places; ff00ff and 00ff00 are the programs'
end p1 p2 p3; SEE="640,60 900,700 300,300 1700,900"; most() { grep -c $1 $T/eye1; }
prog w1 $T/probe win 100 40 1700 1000 00ff00 900; nap 0.7; $T/eye see 2.5 $SEE > $T/eye1 & E=$!; nap 0.5; xdotool key super+l; wait $E; w8 '[ "$(st locked)" = 1 ] && pwfield' 100
a=$(awk '/^looks/ {next} /00ff00/ {seen = 1; if (gone) back = 1} !/00ff00/ {if (seen) gone = 1} END {print seen + 0, gone + 0, back + 0}' $T/eye1); b=$(awk '{n = 0; for (i = 3; i <= NF; i++) n += $i == "00ff00"; if (n && n < NF - 2) h++} END {print h + 0}' $T/eye1)
ok "14. as it locks: a menu's kind of window that was there is gone at once and does not come back" "$([ "$a" = "1 1 0" ] && echo 1)" "$a $b: $(cat $T/eye1)"
t=$(awk '/^looks/ {print e - s; next} {if ($3 != "00ff00" && !s) s = $1; if ($3 == "000000") e = 0; if ($3 != "00ff00" && $3 != "000000" && !e) e = $1}' $T/eye1); echo "# black before the lock screen for $t ms"
SW_=$(xdotool search --onlyvisible --name '^Sign in$' | head -1); shot locked; L=$(px 640 60); $T/eye see 8 $SEE > $T/eye1 & E=$!
prog w2 $T/probe win 100 40 1700 1000 ff00ff 900; prog w3 $T/probe win -3 100 40 1700 1000 ffff00ff 900; prog w4 $T/probe win -e 100 40 1700 1000 ff00ff 900; prog w5 $T/eye win -o -r 0 0 1920 1080 ff00ff 900; prog w6 $T/eye win -s 0 0 1920 1080 ff00ff 900
prog w7 $T/probe forge ${SW_:-1} 3; wait $E; nap 0.3; shot locked2
ok "15. locked, and five kinds of windows come over it, one again and again: not one seen in $(sed -n 's/^looks \([0-9]*\).*/\1/p' $T/eye1) looks" "$([ "$(most ff00ff)$(most 00ff00)" = 00 ] && [ "$(grep -c . $T/eye1)" = 2 ] && echo 1)" "$(cat $T/eye1)"
ok "16. ...and events made up as the X server's, that the lock screen's window had gone, change nothing" "$(grep -q sent $T/w7.out && [ "$(px 640 60)" = "$L" ] && [ -n "$L" ] && [ "$(compare -metric AE -fuzz 2% $K/locked.png $K/locked2.png null: 2>&1 | awk '{printf "%.0f", $1}')" -lt 3000 ] && echo 1)" "$(px 640 60) for $L, $(diff_ locked locked2)"
import -silent -window root $K/shot-locked.png; ok "17. a picture taken of the screen while locked is the lock screen" "$(convert $K/shot-locked.png -format %c histogram:info: | grep -qi 'FF00FF\|00FF00' || echo 1)" ""
$T/eye see 4 $SEE > $T/eye1 & E=$!; nap 0.3; typepw; w8 '[ "$(st locked)" = 0 ]' 100; wait $E; ok "18. unlocked: they are there" "$([ "$(st locked)" = 0 ] && [ "$(most ff00ff)" -ge 1 ] && echo 1)" "$(st locked) $(cat $T/eye1)"; end w2 w3 w4 w5 w6
nap 1; kill -STOP $CP; t0=$(date +%s%N); xdotool key super+l; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; t1=$(date +%s%N); w8 '[ "$(st compositor)" = "0 hang" ]' 50; nap 0.5; a=$(st compositor); shot stuck
ok "19. the compositor stuck as it locks: ended within $(((t1 - t0) / 1000000)) ms, the lock screen there without it" "$([ "$a" = "0 hang" ] && [ $(((t1 - t0) / 1000000)) -lt 3000 ] && [ "$(px 640 60)" = "$L" ] && [ -z "$(comp)" ] && echo 1)" "$a $(px 640 60) for $L"
unlock; ok "20. ...unlocked with the password" "$([ "$(st locked)" = 0 ] && echo 1)" "$(st locked) $(st signmsg)"
rm -f $D/.rudolf-comp; off; on; lock; prog w8 $T/eye win 0 0 1920 1080 ff00ff 60; nap 0.5; $T/eye see 3 $SEE > $T/eye1 & E=$!; nap 0.7; kill -9 $CP; wait $E; w8 '[ "$(st compositor)" = "0 memory" ]' 50; a=$(st compositor)
ok "21. killed while locked: the lock screen, and no window, in $(sed -n 's/^looks \([0-9]*\).*/\1/p' $T/eye1) looks" "$([ "$a" = "0 memory" ] && [ "$(most ff00ff)$(most 224466)" = 00 ] && [ "$(px 640 60)" = "$L" ] && [ "$(st locked)" = 1 ] && echo 1)" "$a $(cat $T/eye1)"
unlock; end w8; rm -f $D/.rudolf-comp; off; on
# ---- from the screen saver to the lock screen
if [ -z "$COMP165_FAST" ]; then
	echo '{"desktop/lock":300}' > $D/slow.json   # (rudolfd takes its time to lock: that is when the desktop would be seen)
	echo 90000 > $D/idle-ms; set_ ',"compos":true' true; w8 'grep -q "^client .*do-saver" $D/state' 900; nap 6; $T/eye see 5 $SEE > $T/eye1 & E=$!; nap 0.5; echo 200 > $D/idle-ms; wait $E; w8 '[ "$(st locked)" = 1 ] && pwfield' 100
	ok "22. somebody comes back to the screen saver: the lock screen after it, and the desktop not once between ($(sed -n 's/^looks \([0-9]*\).*/\1/p' $T/eye1) looks)" "$([ "$(st locked)" = 1 ] && [ "$(most 224466)" = 0 ] && [ "$(px 640 60)" = "$L" ] && echo 1)" "$(st locked) $(cat $T/eye1)"
	echo '{}' > $D/slow.json; set_ ',"compos":true'; unlock
else N=$((N+1)); echo "SKIP 22."; fi
# ---- its memory: five windows as large as a maximized one, and the desktop itself
quit; kill $XV; wait $XV 2>/dev/null; rm -f $D/.rudolf-comp; set_ ',"compos":false'; xvfb $DSP; go; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 400; nap 4; prog m1 $T/probe many 5 $W $((H - 46)) 60; nap 1; a=$(xmem); on; nap 2; b=$(xmem); c=$(awk '/^Rss(Anon|Shmem)/ {s += $2} END {print s}' /proc/$CP/status)
ok "23. five maximized windows: the X server $(((b - a) / 1024)) MB larger (at most 60), itself $((c / 1024)) MB" "$([ $((b - a)) -le 61440 ] && [ $((b - a)) -ge 30000 ] && [ "${c:-99999}" -le 8192 ] && echo 1)" "$a $b $c"
end m1; quit
# ---- where it cannot be
rm -f $D/.rudolf-comp; prog r1 $T/probe own 40; go; w8 '[ "$(st compositor)" = "0 refused" ]' 200; a=$(st compositor); quit; end r1; rm -f $D/.rudolf-comp; prog r2 $T/probe redirect 40; go; w8 '[ "$(st compositor)" = "0 refused" ]' 200; b=$(st compositor); f=$(cut -d' ' -f3 $D/.rudolf-comp); quit; end r2
ok "24. another compositor there, by its name or by what it did: it does not start, and that is no failure" "$([ "$a $b $f" = "0 refused 0 refused 0" ] && echo 1)" "$a | $b | $f"
kill $XV; wait $XV 2>/dev/null; rm -f $D/.rudolf-comp; xvfb $DSP -extension Composite; go; w8 '[ "$(st compositor)" = "0 refused" ]' 200; a=$(st compositor); nap 1; b=$(px 900 500); quit; ok "25. an X server without Composite: the same, and the desktop as it is" "$([ "$a" = "0 refused" ] && [ "$b" != 000000 ] && echo 1)" "$a $b"
kill $XV; wait $XV 2>/dev/null; rm -f $D/.rudolf-comp; xvfb $DSP -extension Present; go; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); prog q5 $T/probe busy 1300 500 400 300 400 4; a=$(paints); nap 2; b=$(paints); w8 'grep -q ^last $T/q5.out' 60; nap 0.3; c=$(px 1500 650); l=$(sed -n 's/^last //p' $T/q5.out); a2=$(paints); nap 5; b2=$(paints); quit; end q5
ok "26. an X server without Present: painted by the clock, 60 a second at most, and nothing while nothing changes" "$([ $((b - a)) -ge 50 ] && [ $((b - a)) -le 130 ] && [ "$c" = "$l" ] && [ $((b2 - a2)) -le 6 ] && echo 1)" "$((b - a)) in 2 s, $c for $l, then $((b2 - a2))"
# ---- another size of the screen while it runs (Xorg's dummy driver, which needs root)
if [ -f /usr/lib/xorg/modules/drivers/dummy_drv.so ] && command -v xrandr >/dev/null && [ "$(id -u)" = 0 ]; then
	kill $XV; wait $XV 2>/dev/null; rm -f $D/.rudolf-comp; printf 'Section "Device"\n Identifier "d"\n Driver "dummy"\n VideoRam 256000\nEndSection\nSection "Monitor"\n Identifier "m"\n HorizSync 5.0-1000.0\n VertRefresh 5.0-200.0\nEndSection\nSection "Screen"\n Identifier "s"\n Device "d"\n Monitor "m"\n DefaultDepth 24\n SubSection "Display"\n  Depth 24\n  Virtual 4096 2048\n EndSubSection\nEndSection\n' > $T/xorg.conf
	X2=:$((${DSP#:} + 40)); Xorg $X2 -config $T/xorg.conf -noreset -nolisten tcp -logfile $T/xorg.log >/dev/null 2>&1 & XV=$!; export DISPLAY=$X2; w8 'xrandr >/dev/null 2>&1' 150; xrandr --output DUMMY0 --mode 1280x800 --primary; W=1280; H=800
	go; w8 '[ "$(st compositor)" = "1 ok" ]' 300; CP=$(comp); nap 1; xrandr --output DUMMY0 --mode 1920x1080; prog z1 $T/probe win 1500 850 300 150 3399cc 60; nap 2; a="$(px 1600 900) $(cut -d' ' -f4 $D/state.comp) $(comp)"; xrandr --output DUMMY0 --mode 1024x768; nap 2; end z1; prog z2 $T/probe win 700 500 300 250 cc9933 60; nap 1; b="$(px 800 600) $(st compositor)"
	ok "27. the screen made larger and smaller while it runs: painted to its edges, the same process" "$([ "$a" = "3399cc 2 $CP" ] && [ "$b" = "cc9933 1 ok" ] && echo 1)" "$a | $b | $CP"; quit; end z2
else N=$((N+1)); echo "SKIP 27. (needs Xorg's dummy driver, xrandr and root)"; fi
echo "$N checks"; exit $R
