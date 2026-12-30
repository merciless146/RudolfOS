#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11; docs/compositor-1.6.5.md, its fifth pull request, the third part): the overview (Super+Tab) and a workspace's preview with the native
# desktop's compositor, in this tree's rudolf-native under Xvfb with the stand-in rudolfd. With it the desktop draws them once, with a hole for each window, and the compositor
# paints the windows small behind it; without it the desktop draws them itself, 25 times a second (the preview: every 1.5 s):
#   - they look as without it, but for smoother small pictures; what changes in a window is seen there as it changes, and only that is painted;
#   - nothing changes: nothing is painted, no timer of the desktop's runs, and neither process does anything;
#   - minimized, covered and full-screen windows, one that closes or is made another size meanwhile; a click brings one to the front;
#   - the compositor ended or turned off, or the magnifier turned on, while they are open: they go on as without it, nothing black;
#   - locked: nothing of them, not for one look.
#   sh comp165ov_t.sh [RUDOLF-NATIVE built with -DCOMP_CORE=2]        COMP165_KEEP=DIR: the pictures and logs. Port 8680, display :93.
# Needs what comp165_t.sh needs, and python3 with PIL and numpy.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/comp165o.XXXXXX) || exit 1; PORT=${COMP165_PORT:-8680}; DSP=${COMP165_DSP:-:93}; W=1920; H=1080; NP=; RDP=; XV=; PS=; CP=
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
# off.py A B TOL [X Y W H]: how many points differ by more than TOL of 255.   -mean: by how much they differ, on average.   -col A X Y: a point's colour
cat > $T/off.py <<'P'
import sys, numpy as np
from PIL import Image
o = lambda f: np.asarray(Image.open(f).convert('RGB')).astype(int); v = sys.argv[1:]
if v[0] == '-col': print(*['%02x%02x%02x' % tuple(o(v[1])[int(float(y)), int(float(x))]) for x, y in zip(v[2::2], v[3::2])]); sys.exit()
mean = v[0] == '-mean'; v = v[mean:]; a, b = o(v[0]), o(v[1]); t = int(v[2])
if len(v) > 3: x, y, w, h = map(int, v[3:7]); a, b = a[y:y+h, x:x+w], b[y:y+h, x:x+w]
d = np.abs(a - b).max(axis=2); print(round(float(d.mean()), 2) if mean else int((d > t).sum()))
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
on() { rm -f $D/.rudolf-comp; set_ ',"compos":true'; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); w8 '! grep -q "^toast " $D/state' 200; }; off() { set_ ',"compos":false'; w8 '[ "$(st compositor)" = "0 setting" ]' 100; nap 0.7; }
die() { kill -9 $CP; w8 '[ "$(st compositor)" = "0 memory" ]' 50; nap 0.6; }
paints() { cut -d' ' -f2 $D/state.comp; }; cs() { sed -n "s/.* $1 \([0-9]*\).*/\1/p" $D/state.comp; }; ticks() { awk '{print $14 + $15}' /proc/$1/stat; }
shot() { import -silent -window root $K/$1.png; }; off_() { a=$1; b=$2; shift 2; python3 $T/off.py $K/$a.png $K/$b.png "$@"; }
alike() { i=$1; j=$2; shift 2; python3 $HERE/fixtures/compsame.py $K/$i.png $K/$j.png $D/state "$@"; }   # (but for the windows' round corners and their shadows on each other, which only the compositor draws: comp165shadow_t.sh)
px() { import -silent -window root -crop 1x1+$1+$2 -depth 8 rgb:- | od -An -tx1 | tr -d ' \n'; }
prog() { n=$1; shift; : > $T/$n.out; "$@" > $T/$n.out 2>&1 & eval "P_$n=$!"; PS="$PS $!"; w8 "[ -s $T/$n.out ]" 50; }
end() { for n; do eval "kill \$P_$n 2>/dev/null; wait \$P_$n 2>/dev/null"; done; nap 0.3; }
move() { xdotool windowmove 0x$(sed -n 's/^window //p' $T/$1.out) $2 $3; }
hit() { grep "^hit $1 " $D/state | sed -n ${2:-1}p | awk '{print int($4 + $6 / 2), int($5 + $7 / 2)}'; }
item() { grep "^cmitem .*|.*$1" $D/state | head -1 | awk '{print $2, $3}'; }
deep() { xwininfo -name "$1" 2>/dev/null | sed -n 's/.*Depth: //p'; }
typepw() { LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; nap 0.3; xdotool key Return; }
early() { while [ $(date +%-S) -gt 30 ] || [ $(date +%-S) -lt 7 ]; do nap 1; done; }   # (the taskbar's clock the same minute in what is compared)
col() { p=$1; shift; python3 $T/off.py -col $K/$p.png "$@"; }
id() { sed -n 's/^window //p' $T/$1.out; }; ov() { grep "^ovwin $(id $1) " $D/state | cut -d' ' -f3-6; }   # (where it is in the overview)
ovon() { xdotool key super+Tab; w8 '[ "$(st overview)" != 0 ]' 30; nap ${1:-1}; }; ovoff() { xdotool key Escape; w8 '[ "$(st overview)" = 0 ]' 30; nap 0.6; }
prevon() { xdotool mousemove $(hit ws ${1:-1}); w8 '[ "$(st wsprev)" != - ]' 50; nap ${2:-1}; }; prevoff() { away; w8 '[ "$(st wsprev)" = - ]' 50; nap 0.4; }; pv() { st wsprev | sed 's/|.*//' | cut -d' ' -f3-6; }
away() { xdotool mousemove 1890 20; }; idle() { t=$(ticks $NP); u=$(ticks $CP); a=$(paints); nap $1; b=$(paints); v=$(ticks $NP); w=$(ticks $CP); }
runs() { awk -v c=$1 '/^looks/ {next} {print $c}' $T/eye1 | uniq | wc -l; }
go; w8 pwfield 400; typepw; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 200; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); away; nap 4

# ---- the overview: three windows, larger than half; then nine, smaller
prog a $T/probe live 60 60 900 700 0 1800; prog b $T/probe live 700 250 1000 700 0 1800; prog c $T/eye win 300 400 500 400 cc8844 1800; nap 1; early; ovon; shot three-with; C3=$(ov c); ovoff; off; ovon 1.5; shot three-without; ovoff; on; early; ovon; shot three-again; ovoff
m=$(python3 $T/off.py -mean $K/three-with.png $K/three-without.png 0 0 0 1920 1080); q=$(off_ three-with three-without 0 0 0 190 1080); n=$(off_ three-again three-with 3 0 0 1920 1030)
ok "1. the overview of three windows: as without the compositor, and the same every time" "$(python3 -c "raise SystemExit($m > 2.5)" && [ $n = 0 ] && [ $q = 0 ] && [ "$(col three-with $(echo $C3 | awk "{print \$1 + \$3 / 2, \$2 + \$4 / 2}"))" = cc8844 ] && echo 1)" "differ by $m of 255 on average, $q points beside the windows, $n the second time"
for k in d e f g h i; do prog $k $T/probe live $((100 + $(printf %d "'$k") * 9 - 800)) 150 900 700 0 1800; done; nap 1; early; ovon; shot nine-with; set -- $(ov a); w9="$*"; ovoff; off; ovon 1.5; shot nine-without; ovoff; on
m=$(python3 $T/off.py -mean $K/nine-with.png $K/nine-without.png 0 0 0 1920 1030); z=$(python3 - $K/nine-with.png $K/nine-without.png $w9 <<'P'
import sys, numpy as np
from PIL import Image
x, y, w, h = map(int, sys.argv[3:7])
# the program's lines are the same everywhere, so a small picture of them made well is an even grey; points left out make bands
for f in sys.argv[1:3]: a = np.asarray(Image.open(f).convert('L')).astype(float)[y + 60:y + h - 20, x + 40:x + w - 20]; print(round(float(a.std()), 1), end=' ')
P
); ok "2. nine windows, each smaller than half: the same places, and thin lines smoother than without it" "$([ ${m%.*} -lt 12 ] && [ ${w9##* } -lt 340 ] && python3 -c "a, b = '$z'.split(); raise SystemExit(float(a) > float(b))" && echo 1)" "differ by $m on average, windows $w9, unevenness $z"

# ---- as it happens
for k in d e f g h i; do end $k; done; nap 0.5; early; ovon; idle 5; ok "3. nothing changes: nothing is painted in 5 s but for the clock, and neither process does anything ($((v - t)) and $((w - u)) ticks)" "$([ $((b - a)) -le 1 ] && [ $((v - t)) -le 4 ] && [ $((w - u)) -le 1 ] && echo 1)" "$((b - a)) paints, $((v - t)) $((w - u)) ticks"; ovoff
prog l $T/probe live 200 200 900 600 60 1800; nap 0.7; early; ovon; set -- $(ov l); s=$(python3 -c "print($3 / $(xwininfo -id 0x$(id l) | awk '/Width:/ {print $2}'))"); X=$(python3 -c "print(int($1 + 70 * $s), int($2 + (70 + 32) * $s))"); set -- $(ov c); $T/eye see 2 $(echo $X | tr ' ' ,) $(($1 + 100)),$(($2 + 100)) > $T/eye1; k=$(runs 3); j=$(runs 4); idle 5
ok "4. a window that draws itself 60 times a second is seen as it does ($k colours in 2 s), the others stand still; the desktop's own process has nothing to do with it ($((v - t)) ticks in 5 s; the compositor $((w - u)))" "$([ $k -ge 70 ] && [ $j = 1 ] && [ $((v - t)) -le 6 ] && [ $((b - a)) -le 305 ] && echo 1)" "$k $j $((v - t)) ticks, $((b - a)) paints"
kill -USR1 $P_l; nap 0.5; early; shot part; ovoff; ovon; shot whole; n=$(off_ part whole 3); ok "5. what was painted bit by bit is what painting all of it gives" "$([ $n = 0 ] && echo 1)" "$n differ"; ovoff

mid() { set -- $(ov $1); echo $(($1 + $3 / 2)) $(($2 + $4 / 2)); }; px_() { px $(mid $1); }; min_() { grep "^client $(id $1) " $D/state | grep -o 'min=[01]'; }
fold() { set -- $(grep "^client $(id $1) " $D/state | awk '{print $3}'); set -- $(xwininfo -id 0x$1 | awk '/Absolute upper-left X/ {x = $NF} /Absolute upper-left Y/ {y = $NF} /Width:/ {w = $NF} END {print x, y, w}'); xdotool mousemove $(($1 + $3 - 76)) $(($2 + 17)) click 1; nap 0.6; away; }
prog m $T/eye win 900 300 600 500 33aa66 1800; nap 0.8; fold m; a=$(min_ m); early; shot before; ovon 1; b=$(px_ m); c=$(px_ c); ovoff; d=$(min_ m); shot after; n=$(off_ before after 0)
ovon; xdotool mousemove $(mid m) click 1; w8 '[ "$(st overview)" = 0 ]' 30; nap 0.6; e=$(min_ m); f=$(px 1200 600)
ok "6. a minimized window and a covered one are there; Escape: minimized again and the screen as before; a click on it brings it back, in front" "$([ "$a $b $c $d $e $f $n" = "min=1 33aa66 cc8844 min=1 min=0 33aa66 0" ] && echo 1)" "$a $b $c $d $e $f, $n differ"
ovon; set -- $(ov m); o7="$(mid c)"; echo 'memory closed Paint 300' > $D/next-events; w8 'grep -q "^toast " $D/state' 50; nap 0.6; shot toast; end m; nap 0.4; shot closed; t7=$(off_ toast closed 0 1580 800 320 180); g="$(col closed $(($1 + $3 / 2)) $(($2 + $4 / 2)) $o7)"
set -- $(ov c); xdotool windowsize 0x$(id c) 250 200; nap 0.6; shot smaller; h="$(col smaller $(($1 + 60)) $(($2 + 60)) $(($1 + $3 - 20)) $(($2 + $4 - 20)))"; ovoff; xdotool windowsize 0x$(id c) 500 400; nap 0.5
ok "7. one that closes meanwhile leaves a white place; one made smaller is drawn as large as it is, and white beside it; the window that is in front now stays under the overview, and a notification over it" "$([ "$g $h" = "ffffff cc8844 cc8844 ffffff" ] && [ $t7 = 0 ] && [ "$(col toast 1700 960)" != 172b45 ] && [ "$(st compositor)" = "1 ok" ] && echo 1)" "$g; $h; the notification $t7"
ovon; shot recol0; set_ ',"compos":true,"b1":"#662244"'; w8 'grep -q "^wallpaper .*662244" $D/state' 60; nap 0.7; shot recol; a="$(col recol0 960 520)"; e="$(col recol 960 520) $(col recol $(mid c))"; on; ovoff
ok "8. another background while it is open: the overview shows it" "$([ "${e% *}" != "$a" ] && [ "${e#* }" = cc8844 ] && echo 1)" "$e, before $a"
prog f $T/probe full ff00ff 33aa66 60 900; w8 '[ "$(cs direct)" = 1 ]' 50; nap 0.5; ovon; a=$(cs direct); b=$(px_ f); ovoff; w8 '[ "$(cs direct)" = 1 ]' 30; c=$(cs direct); end f; nap 0.5
ok "9. a full-screen window: painted while the overview is there, with its picture in it, and drawn straight again after it" "$([ "$a $b $c" = "0 33aa66 1" ] && echo 1)" "$a $b $c"

# ---- a workspace's preview
prevon; shot pv-with; P="$(pv)"; prevoff; off; prevon; shot pv-without; prevoff; on; prevon; shot pv-again
m=$(python3 $T/off.py -mean $K/pv-with.png $K/pv-without.png 0 $P); n=$(off_ pv-again pv-with 3 $P)
ok "10. a workspace's preview: as without the compositor" "$(python3 -c "raise SystemExit($m > 6)" && [ $n = 0 ] && [ -n "$P" ] && echo 1)" "differs by $m of 255 on average, $n the second time, at $P"
kill -USR1 $P_l; nap 0.3; set -- $P; $T/eye see 2 $(xwininfo -id 0x$(id l) | awk -v x=$1 -v y=$2 '/Absolute upper-left X/ {a = $NF} /Absolute upper-left Y/ {b = $NF} END {printf "%d,%d\n", x + 5 + (a + 70) * 200 / 1920, y + 5 + (b + 70) * 200 / 1920}') > $T/eye1; k=$(runs 3); idle 4
ok "11. ...and what is in it goes on ($k colours in 2 s, $((v - t)) ticks of the desktop's own process in 4 s)" "$([ $k -ge 50 ] && [ $((v - t)) -le 12 ] && echo 1)" "$k, $((v - t))"
prevoff; prog o $T/eye win 250 230 700 300 aa2255 1800; nap 0.5; prevon; shot over; e=$(python3 - $K/over.png $P <<'P'
import sys, numpy as np
from PIL import Image
x, y, w, h = map(int, sys.argv[2:6]); a = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)[y:y + h, x:x + w]; print(int((np.abs(a - [0xaa, 0x22, 0x55]).max(axis=2) < 6).sum()))
P
); prevoff; ok "12. a window over others is over them in it too" "$([ $e -ge 1400 ] && [ $e -le 2600 ] && echo 1)" "$e points of its colour"; end o

# ---- the compositor goes, the magnifier comes
aim() { set -- $(ov l) $(xwininfo -id 0x$(id l) | awk '/Width:/ {print $2}'); X=$(python3 -c "s = $3 / $5; print('%d,%d' % ($1 + 70 * s, $2 + 102 * s))"); C="$(mid c)"; }; live2() { $T/eye see 1.5 $X > $T/eye1; runs 3; }
ovon; aim; $T/eye see 2.5 $(echo $C | tr ' ' ,) 960,1020 > $T/eye2 & E=$!; nap 0.3; set_ ',"compos":false'; wait $E; k=$(live2); a=$(px $C); b=$(st overview); ovoff; nap 0.5; early; shot gone; on; early; shot there; m=$(alike gone there -t 2 -r 0,0,190,1030)
z=$(awk '/^looks/ {next} $3 == "000000" || $4 == "000000" {n++} END {print n + 0}' $T/eye2); ok "13. turned off while the overview is open: it stays, never black, and its windows go on ($k colours in 1.5 s)" "$([ $k -ge 12 ] && [ "$a" = cc8844 ] && [ "$b" != 0 ] && [ $z = 0 ] && [ $m = 0 ] && echo 1)" "$k $a $b, $z black, $m: $(head -c 300 $T/eye2)"
ovon; die; nap 1; k=$(live2); a=$(px $C); ovoff; on; ok "14. killed while it is open: the same" "$([ $k -ge 12 ] && [ "$a" = cc8844 ] && [ "$(st compositor)" = "1 ok" ] && echo 1)" "$k $a $(st compositor)"
prevon; die; a=$(st wsprev); prevoff; on; ok "15. killed with a preview open: that closes" "$([ "$a" = - ] && echo 1)" "$a"
ovon; xdotool mousemove $C; set_ ',"compos":true,"mag":true,"magz":2'; w8 'grep -q "^a11y .* mag=1 " $D/state' 60; nap 1; shot mag; a=$(px $C); set -- $C; b=$(px $(($1 + 60)) $2); ovoff; prevon 1 0.6; c=$(st wsprev | cut -c1); prevoff; on; w8 'grep -q "^a11y .* mag=0 " $D/state' 60; nap 0.7; ok "16. the magnifier turned on over it: the windows are in it" "$([ "$a $b $c" = "cc8844 cc8844 1" ] && echo 1)" "$a $b $c"

# ---- the lock
ovon; $T/eye see 3 $(echo $C | tr ' ' ,) $X > $T/eye1 & E=$!; nap 0.4; xdotool key super+l; w8 '[ "$(st locked)" = 1 ]' 20 || { xdotool key Escape; nap 0.3; xdotool key super+l; }; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; wait $E
a=$(awk '/^looks/ {next} $3 == "cc8844" {if (gone) back++; seen = 1; next} seen {gone = 1} END {print seen + 0, gone + 0, back + 0}' $T/eye1); b=$(st overview); ok "17. locked with it open: gone, and not seen again" "$([ "$a $b" = "1 1 0 0" ] && echo 1)" "$a, overview $b: $(head -c 300 $T/eye1)"
typepw; w8 '[ "$(st locked)" = 0 ] && [ "$(st signin)" = 0 ]' 100; nap 1; for k in a b c l; do end $k; done; quit
grep -i 'gtk-critical\|gdk-critical\|glib-gobject-critical\|X error' $T/native.log | sort | uniq -c > $T/crit; ok "18. nothing said against it in the log" "$([ ! -s $T/crit ] && echo 1)" "$(cat $T/crit)"
echo "$N checks"; exit $R
