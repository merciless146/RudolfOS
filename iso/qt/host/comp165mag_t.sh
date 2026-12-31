#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11; docs/compositor-1.6.5.md, its fifth pull request, the last part): the magnifier with the native desktop's compositor, in this tree's
# rudolf-native under Xvfb and Xorg's dummy driver with the stand-in rudolfd. With it the compositor draws the finished picture larger round the pointer; without it the desktop
# draws every window from its picture 20 times a second, whether anything changes or not:
#   - it is the picture without it made larger, point for point, and what is under the pointer stays there; as without the compositor;
#   - nothing changes: nothing is painted, and neither process does anything; what changes out of sight is not painted; the pointer is followed at each refresh;
#   - menus, the overview, a preview, full-screen windows and see-through ones are in it; another zoom, off, the keys;
#   - the compositor started, turned off or killed while it is on: it goes on, never black, never the screen without it for long;
#   - locked: nothing of the desktop in it, not for one look; two monitors: the first one's alone, as without the compositor.
#   sh comp165mag_t.sh [RUDOLF-NATIVE built with -DCOMP_CORE=2]        COMP165_KEEP=DIR: the pictures and logs. Port 8684, display :94 (the two monitors: :134, as root).
# Needs what comp165_t.sh needs, and python3 with PIL and numpy.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/comp165m.XXXXXX) || exit 1; PORT=${COMP165_PORT:-8684}; DSP=${COMP165_DSP:-:94}; W=1920; H=1080; NP=; RDP=; XV=; PS=; CP=
SYS=${COMP165_SYS:-$HERE/../../sys}; K=${COMP165_KEEP:-$T/keep}; mkdir -p $K; BIN=$1
trap 'kill $PS $NP $RDP $XV 2>/dev/null; cp $T/native.log $K/ 2>/dev/null; rm -rf "${T:?}"' EXIT
nap() { timeout $1 tail -f /dev/null; }
R=0; N=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; nap 0.1; i=$((i+1)); done; return 1; }
gcc -O2 -Wall -Wextra -Werror -o $T/probe $HERE/fixtures/compprobe.c -lX11 -lXext -lXcomposite && gcc -O2 -o $T/eye $HERE/fixtures/lockprobe.c -lX11 && gcc -O2 -w -o $T/xin $HERE/../shell2/xin.c -lX11 -lXtst || { echo "FAIL the probes build"; exit 1; }
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -DCOMP_CORE=2 $COMP165_CFLAGS -o $BIN $SYS/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	grep -q warning $T/cc && { cat $T/cc; echo "FAIL build warnings"; exit 1; }
fi
# mag.py PLAIN MAGNIFIED X Y ZOOM: how many points of MAGNIFIED are not PLAIN made larger so many times round X Y (by more than 4 of 255; the last row and column, which mix with what is beyond the screen, left out)
cat > $T/mag.py <<'P'
import sys, numpy as np
from PIL import Image
o = lambda f: np.asarray(Image.open(f).convert('RGB')).astype(float); a, b = o(sys.argv[1]), o(sys.argv[2]); X, Y, Z = map(float, sys.argv[3:6]); h, w = a.shape[:2]
def at(n, c): p = np.clip((np.arange(n) + .5 - c) / Z + c - .5, 0, n - 1); i = np.minimum(p.astype(int), n - 2); return i, p - i
(i, u), (j, v) = at(w, X), at(h, Y); v = v[:, None, None]; u = u[None, :, None]; J, I = j[:, None], i[None, :]
m = (a[J, I] * (1 - u) + a[J, I + 1] * u) * (1 - v) + (a[J + 1, I] * (1 - u) + a[J + 1, I + 1] * u) * v
print(int((np.abs(m - b).max(axis=2)[2:-2, 2:-2] > 4).sum()))
P
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); touch $D/apps-fixed $D/gamemode-off
python3 -c "import socket,sys; s=socket.socket(); sys.exit(s.connect_ex(('127.0.0.1',$PORT)) == 0)" || { echo "FAIL port $PORT is taken: COMP165_PORT=N"; exit 1; }
set_() { printf '{"s":{"bs":"solid","b1":"#224466","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd","dm":"light","trs":"none","trm":"none"%s},"pins":["notepad","calc","settings"],"notes":2,"wallpaper":false,"sys":{"sson":false,"ssmin":1,"lockss":true,"lockmin":0}}\n' "$1" > $D/settings.new; mv $D/settings.new $D/settings.json; }; set_ ',"compos":true'
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
export LIBGL_ALWAYS_SOFTWARE=1; Xvfb $DSP -screen 0 ${W}x${H}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!; export DISPLAY=$DSP; w8 'xdotool getmouselocation >/dev/null 2>&1' 100; python3 $HERE/fixtures/xkeys.py --hold $DSP
go() { (cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state exec $BIN --size=${W}x${H} --draw=soft --base=http://127.0.0.1:$PORT >> $T/native.log 2>&1) & NP=$!; }
quit() { kill $NP; wait $NP 2>/dev/null; NP=; rm -f $D/state; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }
comp() { pgrep -P "$(pgrep -P $NP -x rudolf-compkeep)" -x rudolf-comp; }
on() { rm -f $D/.rudolf-comp; set_ ',"compos":true'"$1"; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); w8 '! grep -q "^toast " $D/state' 200; }; off() { set_ ',"compos":false'"$1"; w8 '[ "$(st compositor)" = "0 setting" ]' 100; nap 0.7; }
die() { kill -9 $CP; w8 '[ "$(st compositor)" = "0 memory" ]' 50; nap 0.6; }
paints() { cut -d' ' -f2 $D/state.comp; }; cs() { sed -n "s/.* $1 \([0-9]*\).*/\1/p" $D/state.comp; }; ticks() { awk '{print $14 + $15}' /proc/$1/stat; }
shot() { import -silent -window root $K/$1.png; }; magd() { python3 $T/mag.py $K/$1.png $K/$2.png $3 $4 $5; }; same_() { compare -metric AE $K/$1.png $K/$2.png null: 2>&1 | awk '{printf "%.0f", $1}'; }
alike() { i=$1; j=$2; shift 2; python3 $HERE/fixtures/compsame.py $K/$i.png $K/$j.png $D/state "$@"; }   # (but for the windows' round corners and their shadows on each other, which only the compositor draws: comp165shadow_t.sh)
px() { import -silent -window root -crop 1x1+$1+$2 -depth 8 rgb:- | od -An -tx1 | tr -d ' \n'; }
prog() { n=$1; shift; : > $T/$n.out; "$@" > $T/$n.out 2>&1 & eval "P_$n=$!"; PS="$PS $!"; w8 "[ -s $T/$n.out ]" 50; }
end() { for n; do eval "kill \$P_$n 2>/dev/null; wait \$P_$n 2>/dev/null"; done; nap 0.3; }
move() { xdotool windowmove 0x$(sed -n 's/^window //p' $T/$1.out) $2 $3; }
hit() { grep "^hit $1 " $D/state | sed -n ${2:-1}p | awk '{print int($4 + $6 / 2), int($5 + $7 / 2)}'; }
typepw() { LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; nap 0.3; xdotool key Return; }
early() { while [ $(date +%-S) -gt 30 ] || [ $(date +%-S) -lt 7 ]; do nap 1; done; }   # (the taskbar's clock the same minute in what is compared)
wid() { sed -n 's/^window //p' $T/$1.out; }
ovon() { xdotool key super+Tab; w8 '[ "$(st overview)" != 0 ]' 30; nap ${1:-1}; }; ovoff() { xdotool key Escape; w8 '[ "$(st overview)" = 0 ]' 30; nap 0.6; }
M='"compos":true,"mag":true,"magz":2'; mag() { set_ ",\"compos\":true,\"mag\":true,\"magz\":${1:-2}"; w8 "grep -q '^a11y .* mag=1 .*magz=${1:-2}\$' \$D/state" 60; w8 "grep -q 'magnified ${1:-2}' \$D/state.comp" 30; nap 0.5; }; mago() { set_ ',"compos":true'; w8 'grep -q "^a11y .* mag=0 " $D/state' 60; nap 0.5; }
# pt X Y: as a mouse moves it (xdotool's own mousemove sets the pointer elsewhere, which X tells nobody of: seen at the next paint)
pt() { $T/xin move $1 $2; }; away() { pt 1890 20; }; idle() { t=$(ticks $NP); u=$(ticks $CP); a=$(paints); nap $1; b=$(paints); v=$(ticks $NP); w=$(ticks $CP); }
runs() { awk -v c=$1 '/^looks/ {next} {print $c}' $T/eye1 | uniq | wc -l; }
go; w8 pwfield 400; typepw; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 200; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); away; nap 4

# ---- the picture: thin lines, two plain windows, the desktop
prog a $T/probe live 60 60 900 700 0 1800; prog c $T/eye win 1000 300 500 400 cc8844 1800; prog l $T/probe live 200 420 600 500 0 1800; pt 960 540; nap 1; early; shot plain
mag; shot two; mag 1.5; shot small; mag 4; shot four; mago; shot gone; n="$(magd plain two 960 540 2) $(magd plain small 960 540 1.5) $(magd plain four 960 540 4) $(same_ plain gone)"
ok "1. twice, one and a half and four times: the screen made larger round the pointer, point for point; off: the screen as before" "$([ "$n" = "0 0 0 0" ] && [ "$(same_ plain two)" -gt 100000 ] && echo 1)" "$n"
early; mag; pt 400 700; nap 0.4; shot there; pt 0 0; nap 0.4; shot corner; pt 1919 1079; nap 0.4; shot end; pt 960 540; nap 0.4; shot back; mago; pt 400 700; nap 0.4; shot pl2; pt 1919 1079; nap 0.6; shot pl3
n="$(magd pl2 there 400 700 2) $(magd plain corner 0 0 2) $(magd pl3 end 1919 1079 2) $(same_ back two)"; ok "2. it goes with the pointer, into the corners too, and is the same when it is back" "$([ "$n" = "0 0 0 0" ] && echo 1)" "$n"
pt 960 540; early; mag; shot with; off ',"mag":true,"magz":2'; nap 1; shot without; n=$(alike with without -t 4 -m 960,540,2); set_ ',"compos":false,"mag":true,"magz":4'; w8 'grep -q "^a11y .* mag=1 .*magz=4$" $D/state' 60; nap 0.5; z=$(px 1500 1060); on ',"mag":true,"magz":2'; nap 0.3; shot again; ok "3. as without the compositor; turned off and on with the magnifier on, it is there each time, and another zoom counts at once there too" "$([ "$n" = 0 ] && [ "$z" = cc8844 ] && [ "$(same_ again with)" = 0 ] && grep -q 'magnified 2' $D/state.comp && echo 1)" "$n $z $(same_ again with) $(cat $D/state.comp)"

# ---- as it happens
early; idle 5; ok "4. nothing changes: nothing is painted in 5 s but for the clock, and neither process does anything ($((v - t)) and $((w - u)) ticks)" "$([ $((b - a)) -le 1 ] && [ $((v - t)) -le 4 ] && [ $((w - u)) -le 1 ] && echo 1)" "$((b - a)) paints, $((v - t)) $((w - u)) ticks"
# (a mouse that tells of 500 moves a second)
sweep() { $T/xin $(awk -v n=$(($1 * 500)) 'BEGIN {for (i = 1; i <= n; i++) {k = i % 800; printf "move %d 540 sleep 2 ", 600 + (k < 400 ? k : 800 - k)}}'); }
t=$(ticks $NP); a=$(paints); sweep 3; b=$(paints); v=$(ticks $NP); pt 960 540; nap 0.5; shot moved; ok "5. the pointer moves 500 times a second: $((b - a)) pictures in some 3.5 s, none more than once a refresh; the desktop's own process has nothing to do with it ($((v - t)) ticks)" "$([ $((b - a)) -ge 75 ] && [ $((b - a)) -le 250 ] && [ $((v - t)) -le 25 ] && [ "$(same_ moved with)" = 0 ] && echo 1)" "$((b - a)) paints, $((v - t)) ticks, $(same_ moved with)"
prog r $T/probe live 700 300 500 400 60 1800; nap 0.7; pt 900 540; nap 0.3; set -- $(xwininfo -id 0x$(wid r) | awk '/Absolute upper-left X/ {x = $NF} /Absolute upper-left Y/ {y = $NF} END {print x, y}'); $T/eye see 2 $((900 + ($1 + 70 - 900) * 2)),$((540 + ($2 + 70 - 540) * 2)) 1700,900 > $T/eye1; k=$(runs 3); j=$(runs 4)
kill -USR1 $P_r; nap 0.5; early; shot part; pt 950 600; nap 0.3; pt 900 540; nap 0.5; shot whole; n=$(same_ part whole); ok "6. a window that draws itself 60 times a second is seen as it does ($k colours in 2 s); painted bit by bit it is what painting all of it gives" "$([ $k -ge 70 ] && [ $j = 1 ] && [ "$n" = 0 ] && echo 1)" "$k $j, $n differ"
kill -USR1 $P_r; mag 4; pt 1900 1000; nap 1; idle 3; kill -USR1 $P_r; nap 0.4; pt 900 540; nap 0.5; early; shot came; mago; nap 0.4; shot pl4; end r; n=$(magd pl4 came 900 540 4)
ok "7. what changes out of sight is not painted ($((b - a)) paints in 3 s, 60 changes a second), and is right when the pointer gets there" "$([ $((b - a)) -le 2 ] && [ "$n" = 0 ] && echo 1)" "$((b - a)) paints, $n differ"

# ---- what the desktop opens
pt 60 850; early; mag; xdotool click 3; w8 'grep -q "^cm " $D/state' 30; nap 0.6; shot menu-mag; xdotool key Escape; nap 0.5; mago; xdotool click 3; w8 'grep -q "^cm " $D/state' 30; nap 0.6; shot menu; xdotool key Escape; nap 0.4
n=$(magd menu menu-mag 60 850 2); ok "8. a menu, see-through, with its shadow" "$([ "$n" = 0 ] && [ "$(same_ menu gone)" -gt 5000 ] && echo 1)" "$n differ"
pt 960 540; mag; ovon; shot ov-mag; ovoff; mago; early; ovon; shot ov; ovoff; n=$(python3 $T/mag.py $K/ov.png $K/ov-mag.png 960 540 2); ok "9. the overview, its windows drawn by the compositor" "$([ "$n" = 0 ] && echo 1)" "$n differ"
prog f $T/probe full ff00ff 33aa66 60 900; w8 '[ "$(cs direct)" = 1 ]' 50; a=$(cs direct); mag; nap 0.4; b="$(cs direct) $(px 300 300)"; mago; w8 '[ "$(cs direct)" = 1 ]' 30; c=$(cs direct); end f; nap 0.5; ok "10. a full-screen window is painted while magnified, and drawn straight again after it" "$([ "$a $b $c" = "1 0 33aa66 1" ] && echo 1)" "$a $b $c"
pt 960 540; xdotool key super+equal; w8 'grep -q "magnified 1.5" $D/state.comp' 30; a=$(sed 's/.*magnified //;s/ .*//' $D/state.comp); xdotool key super+equal; w8 'grep -q "magnified 2" $D/state.comp' 30; b=$(sed 's/.*magnified //;s/ .*//' $D/state.comp); xdotool key super+Escape; w8 'grep -q "magnified 0" $D/state.comp' 30; c=$(sed 's/.*magnified //;s/ .*//' $D/state.comp); ok "11. its keys: on at one and a half, half a step more, off" "$([ "$a $b $c" = "1.5 2.0 0.0" ] && echo 1)" "$a $b $c"

# ---- the compositor comes and goes. The window of plain colour is under the pointer, and twice as large: 1240,480 is within it only when it is not magnified round 1100,450... and 640,210 only when it is
pt 1250 500; X=850,200; mag; $T/eye see 4 $X 1250,500 > $T/eye1 & E=$!; nap 0.5; kill -9 $CP; w8 '[ "$(st compositor)" = "0 memory" ]' 50; wait $E; a=$(awk '/^looks/ {next} $4 != "cc8844" {n++} END {print n + 0}' $T/eye1); b=$(px 850 200); on ',"mag":true,"magz":2'; nap 0.5; c="$(px 850 200) $(grep -c 'magnified 2' $D/state.comp)"
ok "12. killed while it is on: the desktop draws it from then on, never black; tried again, the compositor does" "$([ "$a $b $c" = "0 cc8844 cc8844 1" ] && echo 1)" "$a $b $c: $(head -c 300 $T/eye1)"
mago; quit; rm -f $D/.rudolf-comp; set_ ',"compos":true,"mag":true,"magz":2'; go; w8 pwfield 400; typepw; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 200; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); w8 'grep -q "magnified 2" $D/state.comp' 50; nap 4; early; t=$(ticks $NP); nap 4; v=$(ticks $NP); shot start; pt 1250 500; nap 0.5; b=$(px 850 200)
ok "13. on as the account signs in" "$([ "$b" = cc8844 ] && [ $((v - t)) -le 6 ] && echo 1)" "$b, $((v - t)) ticks"

# ---- the lock
$T/eye see 5 1250,500 $X > $T/eye1 & E=$!; nap 0.5; xdotool key super+l; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; nap 0.7; prog w $T/eye win -o 900 300 500 400 ff00ff 3; wait $E; a=$(awk '/^looks/ {next} $3 == "cc8844" || $4 == "cc8844" {if (gone) back++; seen = 1; next} seen {gone = 1} $3 == "ff00ff" || $4 == "ff00ff" {bad++} END {print seen + 0, gone + 0, back + 0, bad + 0}' $T/eye1); shot locked
b=$(grep -c 'locked 1 .*magnified 2' $D/state.comp); pt 1000 500; nap 0.4; shot locked2; c=$(same_ locked locked2); end w
ok "14. locked while magnified: the desktop is gone at once and not seen again, nor a program's window over the lock screen; the lock screen is magnified and goes with the pointer" "$([ "$a $b" = "1 1 0 0 1" ] && [ "$c" -gt 1000 ] && echo 1)" "$a, $b, $c: $(head -c 300 $T/eye1)"
typepw; w8 '[ "$(st locked)" = 0 ] && [ "$(st signin)" = 0 ]' 100; nap 1; pt 1250 500; nap 0.4; a=$(px 850 200)
# (the magnifier goes, and the lock comes, within a refresh or two of each other, again and again)
n=0; for i in 1 2 3 4 5 6; do mag; $T/eye see 2 1250,500 $X > $T/eye1 & E=$!; nap 0.3; xdotool key super+Escape super+l; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; wait $E; n=$((n + $(awk '/^looks/ {next} $3 == "cc8844" || $4 == "cc8844" {if (gone) back++; seen = 1; next} seen {gone = 1} END {print back + !gone}' $T/eye1))); typepw; w8 '[ "$(st locked)" = 0 ] && [ "$(st signin)" = 0 ]' 100; nap 0.7; done
ok "15. unlocked: it is there again; turned off just as it locks, six times: nothing of the desktop comes back over the lock screen" "$([ "$a $n" = "cc8844 0" ] && echo 1)" "$a $n: $(head -c 300 $T/eye1)"
# (without the compositor the desktop's own magnifier lies over the lock screen: its next picture is the lock screen's already)
mago; nap 3; off ',"mag":true,"magz":2'; w8 'grep -q "^a11y .* mag=1 " $D/state' 60; pt 1250 500; nap 0.6; a=$(px 850 200); n=; for i in 1 2 3; do $T/eye see 2 1250,500 $X > $T/eye1 & E=$!; nap 0.3; xdotool key super+l; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; wait $E; n="$n $(awk '/^looks/ {next} $3 == "cc8844" || $4 == "cc8844" {if (gone) back++; seen = 1; next} seen {gone = 1} END {print seen + 0 gone + 0 back + 0}' $T/eye1)"; typepw; w8 '[ "$(st locked)" = 0 ] && [ "$(st signin)" = 0 ]' 100; nap 0.7; done
ok "18. locked while magnified without the compositor, three times: the desktop is not seen again once the lock screen is there" "$([ "$a$n" = "cc8844 110 110 110" ] && echo 1)" "$a$n: $(head -c 300 $T/eye1)"; on ''
mago; for k in a c l; do end $k; done; quit

# ---- two monitors (Xorg's dummy driver, which needs root)
if [ -f /usr/lib/xorg/modules/drivers/dummy_drv.so ] && command -v xrandr >/dev/null && [ "$(id -u)" = 0 ]; then
	kill $XV; wait $XV 2>/dev/null; rm -f $D/.rudolf-comp; set_ ',"compos":true'; printf 'Section "Device"\n Identifier "d"\n Driver "dummy"\n VideoRam 256000\nEndSection\nSection "Monitor"\n Identifier "m"\n HorizSync 5.0-1000.0\n VertRefresh 5.0-200.0\nEndSection\nSection "Screen"\n Identifier "s"\n Device "d"\n Monitor "m"\n DefaultDepth 24\n SubSection "Display"\n  Depth 24\n  Virtual 4096 2048\n EndSubSection\nEndSection\n' > $T/xorg.conf
	X2=:$((${DSP#:} + 40)); Xorg $X2 -config $T/xorg.conf -noreset -nolisten tcp -logfile $T/xorg.log >/dev/null 2>&1 & XV=$!; export DISPLAY=$X2; w8 'xrandr >/dev/null 2>&1' 150; python3 $HERE/fixtures/xkeys.py --hold $X2
	xrandr --output DUMMY0 --mode 1280x800 --pos 0x0 --primary; xrandr --addmode DUMMY1 1024x768; xrandr --fb 2304x800 --output DUMMY0 --mode 1280x800 --pos 0x0 --primary --output DUMMY1 --mode 1024x768 --pos 1280x0; xrandr >/dev/null; W=1280; H=800
	go; w8 pwfield 400; typepw; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 200; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); pt 640 400; nap 4; prog q $T/eye win -o 500 300 200 200 cc8844 600; prog s $T/eye win -o 1500 300 200 200 33aa66 600; mag; a="$(px 400 250) $(px 1490 310) $(px 1510 310) $(px 1690 490)"; prog u $T/eye win -o 1600 400 200 200 ff00ff 600; nap 0.4; b=$(px 1790 590); pt 1800 200; nap 0.5; c="$(px 2000 700) $(px 1510 310) $(sed 's/.*magnified //;s/ *$//' $D/state.comp)"
	ok "16. two monitors: the first one is magnified, the second is as it is and goes on; with the pointer there the first shows its side beside it" "$([ "${a%% *}" = cc8844 ] && [ "${a#* }" != "${a#* 33aa66}" ] && [ "$b" = ff00ff ] && [ "${c#* }" = "33aa66 2.0 at 1279 200" ] && [ "$(echo $a | cut -d' ' -f2)" != 33aa66 ] && echo 1)" "$a; $b; $c"
	for k in q s u; do end $k; done; quit
else N=$((N+1)); echo "SKIP 16. (needs Xorg's dummy driver, xrandr and root)"; fi
grep -i 'gtk-critical\|gdk-critical\|glib-gobject-critical\|X error' $T/native.log | sort | uniq -c > $T/crit; ok "17. nothing said against it in the log" "$([ ! -s $T/crit ] && echo 1)" "$(cat $T/crit)"
echo "$N checks"; exit $R
