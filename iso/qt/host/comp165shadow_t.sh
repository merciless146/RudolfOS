#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11; docs/compositor-1.6.5.md, its fifth pull request, the second part): the windows' shadows and round corners with the native desktop's compositor,
# in this tree's rudolf-native under Xvfb and Xorg's dummy driver with the stand-in rudolfd. Without it the desktop draws the shadows into its own picture, so they never lie on another window:
#   - on the desktop a shadow is as it is without the compositor; it falls on the windows behind too, and not on those in front;
#   - the four corners are round, with the window's edge, and what is behind them is seen there as it is now;
#   - they go with the window: moved, made another size, hidden, closed, full screen; nothing of them stays;
#   - the compositor ended: they are the desktop's again; never while locked; only on their own monitor; square with square title bars, white edges with high contrast.
#   sh comp165shadow_t.sh [RUDOLF-NATIVE built with -DCOMP_CORE=2]        COMP165_KEEP=DIR: the pictures and logs. Port 8678, displays :94 and :134.
# Needs what comp165_t.sh needs, and python3 with PIL and numpy.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/comp165s.XXXXXX) || exit 1; PORT=${COMP165_PORT:-8678}; DSP=${COMP165_DSP:-:94}; W=1920; H=1080; NP=; RDP=; XV=; PS=; CP=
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
paints() { cut -d' ' -f2 $D/state.comp; }; cs() { sed -n "s/.* $1 \([0-9]*\).*/\1/p" $D/state.comp; }; ticks() { awk '{print $14 + $15}' /proc/$1/stat; }
shot() { import -silent -window root $K/$1.png; }
px() { import -silent -window root -crop 1x1+$1+$2 -depth 8 rgb:- | od -An -tx1 | tr -d ' \n'; }
prog() { n=$1; shift; : > $T/$n.out; "$@" > $T/$n.out 2>&1 & eval "P_$n=$!"; PS="$PS $!"; w8 "[ -s $T/$n.out ]" 50; }
end() { for n; do eval "kill \$P_$n 2>/dev/null; wait \$P_$n 2>/dev/null"; done; nap 0.3; }
typepw() { LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; nap 0.3; xdotool key Return; }
early() { while [ $(date +%-S) -gt 30 ] || [ $(date +%-S) -lt 7 ]; do nap 1; done; }   # (the taskbar's clock the same minute in what is compared)
on() { rm -f $D/.rudolf-comp; set_ ',"compos":true'"$1"; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); w8 '! grep -q "^toast " $D/state' 200; }; off() { set_ ',"compos":false'"$1"; w8 '[ "$(st compositor)" = "0 setting" ]' 100; nap 0.7; }
# see.py PIC X,Y ...: its colours there.   see.py -off A B TOL X Y W H: how many points there differ by more than TOL of 255
cat > $T/see.py <<'P'
import sys, numpy as np
from PIL import Image
o = lambda f: np.asarray(Image.open(f).convert('RGB')).astype(int)
v = sys.argv[1:]
if v[0] == '-off': a, b = o(v[1]), o(v[2]); t, x, y, w, h = map(int, v[3:8]); print(int((np.abs(a - b)[y:y+h, x:x+w].max(axis=2) > t).sum()))
else:
    p = o(v[0]); print(*['%02x%02x%02x' % tuple(p[int(q.split(',')[1]), int(q.split(',')[0])]) for q in v[1:]])
P
see() { p=$1; shift; python3 $T/see.py $K/$p.png "$@"; }; noff() { i=$1; j=$2; shift 2; python3 $T/see.py -off $K/$i.png $K/$j.png "$@"; }; alike() { python3 $HERE/fixtures/compsame.py $K/$1.png $K/$2.png $D/state; }
# left COLOUR BASE: the share of BASE that is left in it, in % (of BASE's largest part)
left() { python3 -c "
a, b = (tuple(int(c[i:i+2], 16) for i in (0, 2, 4)) for c in ('$1', '$2')); i = max(range(3), key=lambda k: b[k]); print(round(100 * a[i] / b[i]))"; }
near() { [ $(($1 - $2)) -le 2 ] && [ $(($2 - $1)) -le 2 ]; }
win() { echo 0x$(sed -n 's/^window //p' $T/$1.out); }; fr() { w=$(win $1); echo 0x$(grep "^client ${w#0x} " $D/state | awk '{print $3}'); }
frame() { xwininfo -id $(fr $1) | awk '/Absolute upper-left X/ {x = $NF} /Absolute upper-left Y/ {y = $NF} /Width:/ {w = $NF} /Height:/ {h = $NF} END {print x, y, w, h}'; }
away() { xdotool mousemove 1800 20; }; front() { xdotool mousemove $1 $2 click 1; nap 0.6; away; nap 0.3; }
go; w8 pwfield 400; typepw; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 200; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); away; nap 4; early; shot rest

# ---- on the desktop
prog a $T/eye win 500 200 700 500 ffffff 1800; nap 1.2; set -- $(frame a); X=$1; Y=$2; FW=$3; FH=$4; early; shot one-with; off; shot one-without; on; nap 0.7
a=$(noff one-with one-without 1 0 0 1920 $Y); b=$(noff one-with one-without 1 0 $((Y + FH)) 1920 300); c=$(noff one-with one-without 1 0 $Y $X $FH); d=$(noff one-with one-without 1 $((X + FW)) $Y 400 $FH); m=$(noff one-with rest 1 0 0 1920 1030)
ok "1. a window alone on the desktop: its shadow round it as without the compositor" "$([ "$a $b $c $d" = "0 0 0 0" ] && [ $m -gt $((FW * FH + 20000)) ] && echo 1)" "$a $b $c $d differ, $m of it, frame $X $Y $FW $FH"
E=9ca3af; E0=$E; x1=$((X + FW - 1)); y1=$((Y + FH - 1)); set -- $(see one-with $X,$Y $x1,$Y $X,$y1 $x1,$y1 $((X + FW / 2)),$y1 $x1,$((Y + FH / 2))); w=$(see one-without $X,$Y $x1,$y1)
dk=; for c in $1 $2 $3 $4; do q=$(left $c 224466); [ $q -le 100 ] && [ $q -ge 70 ] || dk="$dk $c"; done
ok "2. its four corners show the desktop in its shadow, not the window (without the compositor: white); its edge is where it was" "$([ -z "$dk" ] && [ "$5 $6" = "$E $E" ] && [ "$w" = "ffffff ffffff" ] && echo 1)" "$* ($w without)"
# (the edge crosses the corner's diagonal 2.3 points in: there a point is mostly of its colour, and three further in the program's own)
set -- $(see one-with $((X + 2)),$((y1 - 2)) $((X + 5)),$((y1 - 5)) $((x1 - 2)),$((y1 - 2)) $((x1 - 5)),$((y1 - 5))); g() { python3 -c "c='$1'; v=[int(c[i:i+2],16) for i in (0,2,4)]; print(int(90 <= v[0] <= 200 and v[2] - v[0] < 60))"; }
ok "3. the window's edge goes round the corners at the bottom, over the program's own window" "$([ "$(g $1)$(g $3)" = 11 ] && [ "$2 $4" = "ffffff ffffff" ] && echo 1)" "$*"

# ---- on another window
prog b $T/eye win 900 500 700 400 ffcc88 1800; nap 1.2; set -- $(frame b); X2=$1; Y2=$2; early; shot two; p=$(left $(see one-with $((X + 200)),$((Y - 6))) 224466); q=$(left $(see one-with $((X - 6)),$((Y + 60))) 224466); set -- $(see two $((X2 + 200)),$((Y2 - 6)) $((X2 - 6)),$((Y2 + 60)) $((X2 + 200)),$((Y2 + 100)))
ok "4. the window in front throws it on the one behind, as dark as on the desktop" "$(near $(left $1 ffffff) $p && near $(left $2 ffffff) $q && [ $q -lt 97 ] && [ $3 = ffcc88 ] && echo 1)" "$* on white; on the desktop $p $q"
front $((X + 100)) $((Y + 100)); shot swapped; set -- $(see swapped $((X + FW - 100)),$((Y + FH - 60)) $((X + FW + 6)),$((Y2 + 80)) $((X2 + 100)),$((Y + FH + 6)))
p=$(left $(see one-with $((X + FW + 6)),$((Y2 + 80))) 224466); q=$(left $(see one-with $((X2 + 100)),$((Y + FH + 6))) 224466)
ok "5. the other brought to the front: nothing on it any more, its own on the one that is behind now" "$([ $1 = ffffff ] && near $(left $2 ffcc88) $p && near $(left $3 ffcc88) $q && echo 1)" "$*; on the desktop $p $q"
# ---- what is behind a corner changes, and the window over it does not
end b; nap 0.5; away; prog c $T/probe busy $((X + FW - 40)) $((Y + FH - 40)) 200 200 20 8; xdotool mousemove 1700 750 click 1; nap 0.3; front $((X + 100)) $((Y + 100)); $T/eye see 2 $x1,$y1 $((x1 - 12)),$((y1 - 12)) > $T/eye1; k=$(awk '/^looks/ {next} {print $3}' $T/eye1 | sort -u | wc -l); i=$(awk '/^looks/ {next} {print $4}' $T/eye1 | sort -u | wc -l); end c
ok "6. a window behind the corner that draws itself is seen there as it does ($k colours in 2 s); the one over it stands still" "$([ $k -ge 8 ] && [ $i = 1 ] && echo 1)" "$k $i: $(head -c 300 $T/eye1)"

# ---- it goes with the window
mv_() { xdotool windowmove $(win a) $1 $2; }; sz() { xdotool windowsize $(win a) $1 $2; }
i=0; while [ $i -lt 40 ]; do i=$((i+1)); mv_ $((500 + i * 11)) $((200 + i * 7)); sz $((700 - i * 9)) $((500 - i * 6)); done; mv_ 700 300; sz 420 260; nap 0.8; early; shot moved-with; off; shot moved-without; on; nap 0.7
a=$(alike moved-with moved-without); ok "7. moved and made smaller 40 times without a pause: one shadow, where the window is" "$([ $a = 0 ] && [ "$(frame a)" != "$X $Y $FW $FH" ] && echo 1)" "$a differ, $(frame a)"
sz 60 30; nap 0.8; early; shot small-with; off; shot small-without; on; nap 0.7; a=$(alike small-with small-without); m=$(noff small-with rest 1 0 0 1920 1030); ok "8. a window smaller than its shadow: the same as without the compositor" "$([ $a = 0 ] && [ $m -gt 5000 ] && echo 1)" "$a, $m, $(frame a)"
sz 700 500; mv_ 500 200; nap 0.7; set -- $(frame a); xdotool mousemove $(($1 + 200)) $(($2 + 15)) mousedown 1; nap 0.2; t=$(ticks $NP); i=0; while [ $i -lt 100 ]; do i=$((i+1)); xdotool mousemove $(($1 + 200 + i * 3)) $(($2 + 15 + i * 2)); nap 0.016; [ $i != 50 ] || { nap 0.1; shot drag; m="$(frame a)"; }; done; u=$(ticks $NP); xdotool mouseup 1; nap 0.5
v="$1 $2 $3 $4"; set -- $m; a=$(left $(see drag $(($1 + $3 / 2)),$(($2 + $4 + 6))) 224466); b=$(left $(see one-with $((X + FW / 2)),$((Y + FH + 6))) 224466); ok "9. dragged by its title bar: the shadow goes with it all the way" "$(near $a $b && [ "$m" != "$v" ] && echo 1)" "$a $b at $m, from $v"; echo "# the desktop's own process: $((u - t)) ticks for a drag of 100 steps"
early; xdotool windowminimize $(win a); w8 'grep -q "^client .*min=1" $D/state' 30; [ "$(grep -c '^client .*min=1' $D/state)" = 1 ] || { set -- $(frame a); xdotool mousemove $(($1 + $3 - 76)) $(($2 + 17)) click 1; w8 'grep -q "^client .*min=1" $D/state' 30; away; }; nap 0.6; shot min; a=$(noff min rest 0 0 0 1920 1030); xdotool windowactivate $(win a); w8 'grep -q "^client .*min=0" $D/state' 30; nap 0.6; shot unmin; b=$(noff unmin rest 1 0 0 1920 1030); end a; nap 0.7; early; shot closed; c=$(noff closed rest 0 0 0 1920 1030)
ok "10. minimized, and closed: nothing of it is left; back again in between" "$([ "$a $c" = "0 0" ] && [ $b -gt $((FW * FH)) ] && echo 1)" "$a $b $c"

# ---- it ends, a game, the lock
prog a $T/eye win 500 200 700 500 ffffff 1800; nap 1.5; early; shot live; kill -9 $CP; w8 '[ "$(st compositor)" = "0 memory" ]' 50; nap 1; shot dead; a=$(noff dead one-without 1 0 0 1500 1030); on; nap 0.7; shot again; b=$(noff again live 0 0 0 1920 1030)
ok "11. the compositor killed: the desktop draws the shadows again; started again: they are its own, not twice" "$([ "$a $b" = "0 0" ] && echo 1)" "$a $b"   # (to the left of the notification that says so)
prog f $T/probe full ff00ff 33aa66 60 900; w8 'grep -q "^client .*full=1" $D/state' 50; nap 1; shot full; a=$(see full 0,0 1919,0 0,1079 1919,1079 500,200); b=$(cs direct); end f; nap 1; shot full-after; c=$(noff full-after live 0 0 0 1920 1030)
ok "12. a full-screen window has none, and square corners; after it the other's are there" "$([ "$a" = "33aa66 33aa66 33aa66 33aa66 33aa66" ] && [ "$b" = 1 ] && [ "$c" = 0 ] && echo 1)" "$a, direct $b, $c"
# (the owner, 2027-01-02: square corners for a maximized window, so that nothing of the desktop is seen in them)
big() { xdotool mousemove $1 $2 click --repeat 2 --delay 80 1; w8 "grep -q '^client .*max=$3' $D/state" 50; away; nap 1; }; cor() { set -- $(frame a) $1; see $5 $1,$2 $(($1 + $3 - 1)),$2 $1,$(($2 + $4 - 1)) $(($1 + $3 - 1)),$(($2 + $4 - 1)); }
big $((X + 200)) $((Y + 15)) 1; shot big-with; v=$(frame a); a=$(cor big-with); off; nap 0.3; shot big-without; b=$(cor big-without); on; nap 0.7; big 300 15 0; early; shot big-after; c=$(noff big-after live 0 0 0 1920 1030)
ok "12b. maximized: its edge in all four corners, with the compositor and without it; round again after" "$([ "$a" = "$E0 $E0 $E0 $E0" ] && [ "$b" = "$a" ] && [ "${v% *}" = "0 0 1920" ] && [ "$c" = 0 ] && echo 1)" "$a; $b; $v; $c"
$T/eye see 3 $((X - 6)),$((Y + 60)) $((X + 200)),$((Y + FH + 6)) > $T/eye1 & E=$!; nap 0.4; xdotool key super+l; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; wait $E; z="$(see live $((X - 6)),$((Y + 60)) $((X + 200)),$((Y + FH + 6)))"
a=$(awk -v z="$z" '/^looks/ {next} {split(z, q, " ")} $3 " " $4 == z {if (gone) back++; seen = 1; next} seen {gone = 1; if ($3 == q[1] || $4 == q[2]) part++} END {print seen + 0, gone + 0, back + 0, part + 0}' $T/eye1); ok "13. locked: gone at once with the window, and not seen again" "$([ "${a% *}" = "1 1 0" ] && [ ${a##* } -le 1 ] && echo 1)" "$a for $z: $(head -c 300 $T/eye1)"   # (a look is two points, one after the other: once the lock may come between them)
typepw; w8 '[ "$(st locked)" = 0 ] && [ "$(st signin)" = 0 ]' 100; nap 1
# ---- as the settings say
on ',"twstyle":"retro"'; w8 'grep -q "^look .*|retro|" $D/state' 100; nap 0.7; shot retro; a=$(see retro $X,$Y $x1,$y1); b=$(left $(see retro $((X - 6)),$((Y + 60))) 224466); on ',"cb":"contrast"'; w8 'grep -q "^a11y .* hc=1 " $D/state' 100; nap 0.7; set -- $(frame a); shot hc; c=$(see hc $(($1 + $3 / 2)),$(($2 + $4 - 1))); d=$(see hc $1,$(($2 + $4 - 1))); on; nap 1
ok "14. Retro: square corners, with the shadow; high contrast: the white edge, and round" "$([ "$(left ${a% *} 224466)" -ge 101 ] && [ "$(left ${a#* } 224466)" -ge 101 ] && [ $b -lt 97 ] && [ "$c" = ffffff ] && [ $(left $d 224466) -le 100 ] && echo 1)" "$a $b; $c $d"
end a; quit

# ---- two monitors (Xorg's dummy driver, which needs root)
if [ -f /usr/lib/xorg/modules/drivers/dummy_drv.so ] && command -v xrandr >/dev/null && [ "$(id -u)" = 0 ]; then
	kill $XV; wait $XV 2>/dev/null; rm -f $D/.rudolf-comp; printf 'Section "Device"\n Identifier "d"\n Driver "dummy"\n VideoRam 256000\nEndSection\nSection "Monitor"\n Identifier "m"\n HorizSync 5.0-1000.0\n VertRefresh 5.0-200.0\nEndSection\nSection "Screen"\n Identifier "s"\n Device "d"\n Monitor "m"\n DefaultDepth 24\n SubSection "Display"\n  Depth 24\n  Virtual 4096 2048\n EndSubSection\nEndSection\n' > $T/xorg.conf
	X2=:$((${DSP#:} + 40)); Xorg $X2 -config $T/xorg.conf -noreset -nolisten tcp -logfile $T/xorg.log >/dev/null 2>&1 & XV=$!; export DISPLAY=$X2; w8 'xrandr >/dev/null 2>&1' 150; python3 $HERE/fixtures/xkeys.py --hold $X2
	xrandr --output DUMMY0 --mode 1280x800 --pos 0x0 --primary; xrandr --addmode DUMMY1 1024x768; xrandr --fb 2304x800 --output DUMMY0 --mode 1280x800 --pos 0x0 --primary --output DUMMY1 --mode 1024x768 --pos 1280x0; xrandr >/dev/null; W=1280; H=800
	go; w8 'pwfield || { [ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state; }' 400; pwfield && typepw; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 200; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); nap 4; xdotool mousemove 60 700; prog a $T/eye win 715 200 560 300 ffffff 300; nap 1.5; early; shot mon-with; off; shot mon-without; on
	set -- $(frame a); a=$(alike mon-with mon-without); b=$(left $(see mon-with $(($1 - 6)),300) 224466); c=$(see mon-with 1284,300 1284,700); ok "15. two monitors: a window at the edge of the first throws no shadow on the second, as without the compositor" "$([ $a = 0 ] && [ $b -lt 97 ] && [ "${c% *}" = "${c#* }" ] && [ $(($1 + $3)) -gt 1250 ] && echo 1)" "$a, $b, $c, $*"; end a; quit
else N=$((N+1)); echo "SKIP 15. (needs Xorg's dummy driver, xrandr and root)"; fi
grep -i 'gtk-critical\|gdk-critical\|glib-gobject-critical\|X error' $T/native.log | sort | uniq -c > $T/crit; ok "16. nothing said against it in the log" "$([ ! -s $T/crit ] && echo 1)" "$(cat $T/crit)"
echo "$N checks"; exit $R
