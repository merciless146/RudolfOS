#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11; docs/compositor-1.6.5.md, its third pull request): full-screen windows (a game, a video) with the native desktop's
# compositor, iso/sys/native-comp.inc, in this tree's rudolf-native under Xvfb and Xorg's dummy driver with the stand-in rudolfd:
#   - a full-screen window is drawn straight: the X server keeps no picture of it, the compositor paints nothing and is not woken while it draws;
#   - into it and out of it, however it comes and goes, no moment is seen that the desktop without a compositor does not show;
#   - a small window of the desktop's own over it leaves it so; anything else takes it back until that has gone;
#   - the lock, the screen saver, a compositor that ends or starts meanwhile; two monitors, one plugged out, another size.
#   sh comp165full_t.sh [RUDOLF-NATIVE built with -DCOMP_CORE=2]        COMP165_KEEP=DIR: the pictures and logs. Port 8674, displays :96 and :136.
# Needs what comp165_t.sh needs.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/comp165f.XXXXXX) || exit 1; PORT=${COMP165_PORT:-8674}; DSP=${COMP165_DSP:-:96}; W=1920; H=1080; NP=; RDP=; XV=; PS=; CP=
SYS=${COMP165_SYS:-$HERE/../../sys}; K=${COMP165_KEEP:-$T/keep}; mkdir -p $K; BIN=$1
trap 'kill $PS $NP $RDP $XV 2>/dev/null; cp $T/native.log $K/ 2>/dev/null; rm -rf "${T:?}"' EXIT
nap() { timeout $1 tail -f /dev/null; }
R=0; N=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; nap 0.1; i=$((i+1)); done; return 1; }
gcc -O2 -Wall -Wextra -Werror -o $T/probe $HERE/fixtures/compprobe.c -lX11 -lXext -lXcomposite && gcc -O2 -o $T/eye $HERE/fixtures/lockprobe.c -lX11 || { echo "FAIL the probes build"; exit 1; }
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -DCOMP_CORE=2 $COMP165_CFLAGS -o $BIN $SYS/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	grep -q warning $T/cc && { cat $T/cc; echo "FAIL build warnings"; exit 1; }
fi
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); touch $D/apps-fixed
python3 -c "import socket,sys; s=socket.socket(); sys.exit(s.connect_ex(('127.0.0.1',$PORT)) == 0)" || { echo "FAIL port $PORT is taken: COMP165_PORT=N"; exit 1; }
set_() { printf '{"s":{"bs":"solid","b1":"#224466","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd","dm":"light","trs":"none","trm":"none"%s},"pins":["notepad","calc","settings"],"notes":2,"wallpaper":false,"sys":{"sson":%s,"ssmin":1,"lockss":true,"lockmin":0}}\n' "$1" ${2:-false} > $D/settings.new; mv $D/settings.new $D/settings.json; }; set_ ',"compos":true'
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
export LIBGL_ALWAYS_SOFTWARE=1; Xvfb $DSP -screen 0 ${W}x${H}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!; export DISPLAY=$DSP; w8 'xdotool getmouselocation >/dev/null 2>&1' 100; python3 $HERE/fixtures/xkeys.py --hold $DSP
go() { (cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state exec $BIN --size=${W}x${H} --draw=soft --base=http://127.0.0.1:$PORT >> $T/native.log 2>&1) & NP=$!; }
quit() { kill $NP; wait $NP 2>/dev/null; NP=; rm -f $D/state; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }
comp() { pgrep -P "$(pgrep -P $NP -x rudolf-compkeep)" -x rudolf-comp; }
on() { set_ ',"compos":true'"$1"; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); }; off() { set_ ',"compos":false'"$1"; w8 '[ "$(st compositor)" = "0 setting" ]' 100; nap 0.7; }
cs() { sed -n "s/.* $1 \([0-9]*\).*/\1/p" $D/state.comp; }   # (direct: windows drawn straight now; switches: how often it changed)
paints() { cut -d' ' -f2 $D/state.comp; }; dir() { w8 "[ \"\$(cs direct)\" = $1 ]" 50; }
woke() { awk '/^voluntary/ {print $2}' /proc/$CP/status; }; ticks() { awk '{print $14 + $15}' /proc/$1/stat; }
shot() { import -silent -window root $K/$1.png; }
diff_() { compare -metric AE $K/$1.png $K/$2.png null: 2>&1 | awk '{printf "%.0f", $1}'; }
px() { import -silent -window root -crop 1x1+$1+$2 -depth 8 rgb:- | od -An -tx1 | tr -d ' \n'; }
prog() { n=$1; shift; : > $T/$n.out; "$@" > $T/$n.out 2>&1 & eval "P_$n=$!"; PS="$PS $!"; w8 "[ -s $T/$n.out ]" 50; }
end() { for n; do eval "kill \$P_$n 2>/dev/null; wait \$P_$n 2>/dev/null"; done; nap 0.3; }
sig() { eval "kill -$1 \$P_$2"; }; kept() { $T/probe kept $(sed -n 's/^window //p' $T/$1.out); }
hit() { grep "^hit $1 " $D/state | head -1 | awk '{print int($4 + $6 / 2), int($5 + $7 / 2)}'; }
typepw() { LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; nap 0.3; xdotool key Return; }
early() { while [ $(date +%-S) -gt 45 ] || [ $(date +%-S) -lt 7 ]; do nap 1; done; }
eye() { $T/eye see $1 $SEE > $T/eye1 & E=$!; nap 0.4; }; looks() { sed -n 's/^looks \([0-9]*\).*/\1/p' $T/eye1; }
only() { awk -v ok=" $* " '/^looks/ {next} {for (i = 3; i <= NF; i++) if (!index(ok, " " $i " ")) n[$i] += $2} END {for (c in n) printf "%s:%d ", c, n[c]}' $T/eye1; }   # (which other colours were seen, how often)
root() { awk -v d=$DK '/^looks/ {next} $6 == d || $6 == "000000" {n += $2} END {print n + 0}' $T/eye1; }   # (the taskbar's place without the taskbar)
G=33aa66; B=ff00ff; DK=224466; SEE="960,540 60,900 1500,300 1000,1076"   # (the last on the taskbar: what is under windows the X server draws nowhere has the desktop's colour or none, never the bar's)
# (the program's own colour, what the X server puts there before it draws, the desktop's)

go; w8 pwfield 400; typepw; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 200; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); nap 3; xdotool mousemove 1700 500
prog p1 $T/eye win 200 120 700 500 336699 900; nap 1; p0=$(kept p1); shot before; BAR_=$(px 1000 1076)
# ---- drawn straight
# (not as the minute turns: the taskbar's clock behind the window then wakes it four times, with main's too)
prog g $T/probe full $B $G 60 900; dir 1; early; nap 1; a=$(paints); w=$(woke); t=$(ticks $CP); nap 5; b=$(paints); u=$(woke); v=$(ticks $CP)
ok "1. a full-screen window that draws 60 times a second is drawn straight: no picture of it is kept (one of another window is), nothing painted in 5 s, the compositor not woken ($((u - w)) times)" "$([ "$(cs direct)" = 1 ] && [ "$(kept g)" = 0 ] && [ "$p0" = 1 ] && [ $((b - a)) = 0 ] && [ $((u - w)) -le 3 ] && [ $((v - t)) -le 1 ] && [ "$(px 960 540) $(px 960 1070)" = "$G $G" ] && echo 1)" "direct $(cs direct) kept $(kept g) $p0, paints $a $b, woken $w $u, ticks $t $v, $(px 960 540) $(px 960 1070)"
shot full-with; off; shot full-without; on; dir 1; nap 0.5; shot full-again
ok "2. the same screen as without the compositor, also when that starts with the window there" "$([ "$(diff_ full-with full-without) $(diff_ full-again full-without)" = "0 0" ] && [ "$(cs direct)" = 1 ] && echo 1)" "$(diff_ full-with full-without) $(diff_ full-again full-without) direct $(cs direct)"
end g
# ---- there and back: the program draws only when X asks it to, so what the X server puts there meanwhile stays to be seen
prog g $T/probe full $B $G 0 900; dir 1; nap 0.7; s=$(cs switches); eye 6
for i in 1 2 3 4 5 6; do prog m $T/probe win 300 200 300 200 cc3333 0.3; nap 0.6; done; wait $E; e=$(cs switches); a=$(only $G)
ok "3. a menu's kind of window over it, six times: the window is taken back and let go each time ($((e - s)) switches), with nothing seen of it but its own picture in $(looks) looks" "$([ -z "$a" ] && [ $((e - s)) = 12 ] && [ "$(cs direct)" = 1 ] && [ "$(px 400 300)" = $G ] && echo 1)" "$a, switches $s $e, $(px 400 300)"
prog m $T/probe win 300 200 300 200 cc3333 60; dir 0; nap 0.2; ok "4. ...while it is there, it is painted over the window's picture" "$([ "$(kept g) $(px 400 300) $(px 700 300)" = "1 cc3333 $G" ] && echo 1)" "$(kept g) $(px 400 300) $(px 700 300)"; end m; dir 1
# (on its way in and out the program gets another size, so X puts its background there first: that is seen without a compositor too. Never black)
eye 6; for i in 1 2 3; do kill -STOP $CP; sig USR1 g; nap 0.08; kill -CONT $CP; nap 0.7; sig USR1 g; nap 0.8; done; wait $E; a=$(only $G $B $DK 336699 $BAR_); b=$(root)
ok "5. out of full screen and in again, three times, the compositor busy for 80 ms as it goes: nothing half done in $(looks) looks" "$([ -z "$a" ] && [ "$b" = 0 ] && [ "$BAR_" != $DK ] && [ "$(cs direct)" = 1 ] && echo 1)" "$a, $b without the taskbar, direct $(cs direct)"
eye 4; kill -STOP $CP; xdotool key ctrl+alt+Right; nap 0.08; kill -CONT $CP; nap 1; d=$(cs direct); c=$(px 550 420); xdotool key ctrl+alt+Left; nap 1.2; wait $E; a=$(only $G $B $DK 336699 $BAR_); b=$(root)
ok "6. to another workspace and back: the same; there no shadow of the first one's windows" "$([ "$c" = $DK ] && [ -z "$a" ] && [ "$b" = 0 ] && [ "$d $(cs direct)" = "0 1" ] && echo 1)" "$a, $b without the taskbar, direct $d $(cs direct), $c"
# (closed, the window's frame is there, black, until the desktop has heard of it: without a compositor too, so the two are compared)
black() { awk '/^looks/ {next} b {s += $1 - b; b = 0} index($0, "000000") {b = $1} END {printf "%.0f", s}' $T/eye1; }
eye 3; sig USR2 g; wait $E; a=$(only $G $DK 336699 $BAR_ 000000); b=$(black); d=$(cs direct); w8 '! grep -q "^toast " $D/state' 100; nap 1; shot after; for i in before after; do convert $K/$i.png -crop 1920x1030+0+0 +repage $K/$i.png; done;   # (without the taskbar: its clock)
off; prog g $T/probe full $B $G 0 900; nap 1.5; eye 3; sig USR2 g; wait $E; c=$(black); on
ok "7. it closes: the desktop behind it as soon as without the compositor (black for $b ms; without $c), and as it was" "$([ -z "$a" ] && [ $b -le $((c + 25)) ] && [ "$d" = 0 ] && [ "$(diff_ before after)" = 0 ] && echo 1)" "$a black $b $c, direct $d, $(diff_ before after)"
# ---- small windows of the desktop's own over it (game mode off: it would keep the notification for later)
touch $D/gamemode-off; prog g $T/probe full $B $G 60 900; dir 1; nap 1; s=$(cs switches); echo 'osd volume 40' > $D/next-events; w8 'grep -q "^osd volume" $D/state' 50; nap 0.4; set -- $(st osd | sed 's/.* \([0-9]* [0-9]* [0-9]* [0-9]*\)$/\1/'); a=$(paints); nap 0.7; b=$(paints); x=$(($1 + $3 / 2)); y=$(($2 + 6)); c=$(px $x $y); d=$(cs direct); shot osd; w8 '! grep -q "^osd " $D/state' 50; nap 0.5
ok "8. the volume's indicator over it: the window stays as it is, the indicator is there, and nothing of it after" "$([ "$d $(cs switches)" = "1 $s" ] && [ "$c" != $G ] && [ "$(px $x $y)" = $G ] && [ $((b - a)) -le 60 ] && echo 1)" "direct $d switches $s $(cs switches), at $x $y: $c, $(px $x $y); paints $a $b"
echo 'memory closed Paint 300' > $D/next-events; w8 'grep -q "^toast " $D/state' 50; nap 1; d=$(cs direct); e=$(cs switches); c=$(px 1700 975); shot toast; nap 9; ok "9. a notification: the same" "$([ "$d $e" = "1 $s" ] && [ "$c" != $G ] && [ "$(px 1700 975)" = $G ] && echo 1)" "direct $d switches $s $e: $c $(px 1700 975)"
xdotool key super; dir 0; d=$(cs direct); nap 0.5; shot start; xdotool key Escape; dir 1; ok "10. the Start menu: the window is painted until it has gone" "$([ "$d $(cs direct)" = "0 1" ] && [ "$(diff_ start full-with)" -gt 50000 ] && echo 1)" "$d $(cs direct) $(diff_ start full-with)"
# ---- the lock
SW_=$(xdotool search --name '^Sign in$' | head -1); eye 5; xdotool key super+l; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; d=$(cs direct); wait $E; shot locked; L=$(px 60 900)
a=$(awk -v g=$G '/^looks/ {next} index($0, g) {if (gone) back++; seen = 1; next} seen {gone = 1} END {print seen + 0, gone + 0, back + 0}' $T/eye1)
ok "11. locked from it: gone at once, not seen again in $(looks) looks, and painted like all else" "$([ "$a" = "1 1 0" ] && [ "$d $(cs direct)" = "0 0" ] && [ "$L" != $G ] && [ "$(compare -metric AE $K/locked.png $K/full-with.png null: 2>&1 | awk '{printf "%d", $1 / 1000}')" -gt 1900 ] && echo 1)" "$a direct $d $(cs direct) $L $(cat $T/eye1)"
typepw; w8 '[ "$(st locked)" = 0 ]' 100; dir 1; ok "12. unlocked: drawn straight again" "$([ "$(cs direct) $(px 960 540)" = "1 $G" ] && echo 1)" "$(cs direct) $(px 960 540)"
eye 3; kill -9 $CP; w8 '[ "$(st compositor)" = "0 memory" ]' 50; wait $E; a=$(only $G $B); ok "13. the compositor killed: the window stays on the screen" "$([ -z "$a" ] && [ "$(px 960 540)" = $G ] && echo 1)" "$a $(px 960 540)"
rm -f $D/.rudolf-comp; off; on; end g; prog g $T/probe full -b 2 $B $G 60 900; nap 1.5; a="$(cs direct) $(kept g) $(px 960 540)"; end g; prog g $T/probe full -b 1 $B $G 60 900; dir 1; b="$(cs direct) $(kept g)"
ok "14. a program that asks not to be left out (_NET_WM_BYPASS_COMPOSITOR 2) is painted; one that asks for it (1) is not" "$([ "$a|$b" = "0 1 $G|1 0" ] && echo 1)" "$a|$b"; end g
if [ -z "$COMP165_FAST" ]; then echo 90000 > $D/idle-ms; set_ ',"compos":true' true; w8 'grep -q "^client .*do-saver" $D/state' 900; nap 4; d=$(cs direct); echo 200 > $D/idle-ms; w8 '[ "$(st locked)" = 1 ] && pwfield' 100
	ok "15. the screen saver is painted, not drawn straight" "$([ "$d" = 0 ] && [ "$(st locked)" = 1 ] && echo 1)" "$d $(st locked)"; set_ ',"compos":true'; typepw; w8 '[ "$(st locked)" = 0 ]' 100; else N=$((N+1)); echo "SKIP 15."; fi
end p1; quit; kill $XV; wait $XV 2>/dev/null; rm -f $D/.rudolf-comp
# ---- two monitors (Xorg's dummy driver, which needs root)
if [ -f /usr/lib/xorg/modules/drivers/dummy_drv.so ] && command -v xrandr >/dev/null && [ "$(id -u)" = 0 ]; then
	printf 'Section "Device"\n Identifier "d"\n Driver "dummy"\n VideoRam 256000\nEndSection\nSection "Monitor"\n Identifier "m"\n HorizSync 5.0-1000.0\n VertRefresh 5.0-200.0\nEndSection\nSection "Screen"\n Identifier "s"\n Device "d"\n Monitor "m"\n DefaultDepth 24\n SubSection "Display"\n  Depth 24\n  Virtual 4096 2048\n EndSubSection\nEndSection\n' > $T/xorg.conf
	X2=:$((${DSP#:} + 40)); Xorg $X2 -config $T/xorg.conf -noreset -nolisten tcp -logfile $T/xorg.log >/dev/null 2>&1 & XV=$!; export DISPLAY=$X2; w8 'xrandr >/dev/null 2>&1' 150
	two() { xrandr --fb 2304x800 --output DUMMY0 --mode 1280x800 --pos 0x0 --primary --output DUMMY1 --mode 1024x768 --pos 1280x0; xrandr >/dev/null; }; xrandr --output DUMMY0 --mode 1280x800 --pos 0x0 --primary; xrandr --addmode DUMMY1 1024x768; two; W=1280; H=800
	go; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state && [ "$(st compositor)" = "1 ok" ]' 400; CP=$(comp); nap 3; xdotool mousemove 640 400
	prog g $T/probe full $B $G 60 900; dir 1; nap 0.7; prog q $T/probe busy 1500 300 300 200 60 4; a=$(paints); nap 2; b=$(paints); c="$(px 640 780) $(px 1290 500)"; early; end q; nap 0.5; shot mon-with; off; shot mon-without; on; dir 1
	ok "16. two monitors, a full-screen window on the first: drawn straight, while the second goes on being painted; the same screen as without" "$([ "$(cs direct)" = 1 ] && [ $((b - a)) -ge 60 ] && [ "${c% *}" = $G ] && [ "${c#* }" != $G ] && [ "$(diff_ mon-with mon-without)" = 0 ] && echo 1)" "direct $(cs direct), $((b - a)) paints, $c, $(diff_ mon-with mon-without)"
	xdotool mousemove 1700 400; xdotool click 1; nap 0.7; prog h $T/probe full $B 3366cc 60 900; dir 2; nap 0.7; a=$(paints); nap 2; b=$(paints); shot both-with; c="$(px 640 400) $(px 1700 400)"
	ok "17. another on the second: both straight, nothing painted" "$([ "$(cs direct)" = 2 ] && [ $((b - a)) = 0 ] && [ "$c" = "$G 3366cc" ] && echo 1)" "direct $(cs direct), $a $b, $c"
	SEE="640,400 200,700 1000,100"; eye 5; sig USR2 h; nap 1; a1=$(cs direct); xrandr --output DUMMY1 --off --fb 1280x800; xrandr >/dev/null; nap 2; wait $E; a=$(only $G $B); d=$(cs direct); two; nap 3; prog z $T/probe win 1800 500 300 200 cc9933 60; nap 0.5; b="$(px 1900 600)"
	ok "18. the second monitor's closes; that monitor is taken away and comes back: the first one's window stays as it is" "$([ -z "$a" ] && [ "$a1 $d" = "1 1" ] && [ "$b $(cs direct) $(comp)" = "cc9933 1 $CP" ] && echo 1)" "$a direct $a1 $d $(cs direct), $b, $(comp) $CP"; end z
	xrandr --output DUMMY1 --off; xrandr --output DUMMY0 --mode 1920x1080 --pos 0x0; xrandr >/dev/null; nap 3; dir 1; ok "19. the screen larger while it is there: it fills it, drawn straight" "$([ "$(cs direct) $(px 1900 1060) $(px 20 20)" = "1 $G $G" ] && echo 1)" "$(cs direct) $(px 1900 1060) $(px 20 20)"
	end g h; quit
else for i in 16 17 18 19; do N=$((N+1)); echo "SKIP $i. (needs Xorg's dummy driver, xrandr and root)"; done; fi
echo "$N checks"; exit $R
