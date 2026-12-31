#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11; docs/compositor-1.6.5.md, its sixth pull request and section 27): the programs are told that a compositor is here, and a program's window of 32 bits has
# a frame of 32 bits. This tree's rudolf-native under Xvfb with the stand-in rudolfd:
#   - _NET_WM_CM_S0 is held while the compositor runs, by its own process, and by nobody once it has ended, was turned off or was killed; a program that takes it changes nothing;
#   - the X server keeps one picture of such a window and its frame, not two; what it says of see-through is not seen: the same screen as without the compositor, its own round corners filled;
#   - its shadow, corners, full screen (drawn straight), overview, and the lock are as every other window's; memory with five of them maximized;
#   - real programs, where the host has them: GTK 3 keeps the window it has without a compositor, GTK 4 and Chromium get one picture.
#   sh comp165cm_t.sh [RUDOLF-NATIVE built with -DCOMP_CORE=2]        COMP165_KEEP=DIR: the pictures and logs. Port 8688, display :97. CHROME: Chromium's program, for check 15.
# Needs what comp165_t.sh needs, and python3 with PIL and numpy; gtk3-widget-factory and gtk4-widget-factory for 13 and 14.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/comp165c.XXXXXX) || exit 1; PORT=${COMP165_PORT:-8688}; DSP=${COMP165_DSP:-:97}; W=1920; H=1080; NP=; RDP=; XV=; PS=; CP=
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

cm() { $T/probe cm; }; two() { $T/probe inner $(win $1); }; deepf() { xwininfo -id $(fr $1) | sed -n 's/.*Depth: //p'; }; margins() { xprop -root _NET_SUPPORTED | grep -c _GTK_FRAME_EXTENTS; }; xmem() { awk '/^VmRSS/ {print $2}' /proc/$XV/status; }
most() { awk -v c=$1 '/^looks/ {next} index($0, c) {n += $2} END {print n + 0}' $T/eye1; }; looks() { sed -n 's/^looks \([0-9]*\).*/\1/p' $T/eye1; }

# ---- said, and by whom
a="$(cm) $(margins)"; off; b="$(cm) $(margins)"; on; c="$(cm) $(margins)"
ok "1. said while the compositor runs, not while it is off; GTK's margins are offered only then" "$([ "$a|$b|$c" = "1 0|0 1|1 0" ] && echo 1)" "$a|$b|$c"
kill -9 $CP; w8 '[ "$(st compositor)" = "0 memory" ]' 50; a="$(cm) $(margins)"; off; on
prog o $T/probe own 60; prog b $T/probe busy 300 300 200 200 20 3; p=$(paints); nap 1.5; q=$(paints); b="$(st compositor) $(comp)"; end b; end o; d=$(cm); off; on; e=$(cm)
ok "2. killed: nobody says it any more. Another program that takes the name: the compositor goes on" "$([ "$a" = "0 1" ] && [ $((q - p)) -ge 15 ] && [ "${b% *}" = "1 ok" ] && [ "$d $e" = "0 1" ] && echo 1)" "$a, $((q - p)) paints, $b, $d $e"

# ---- one picture, and what is seen of it
prog a $T/probe deep 500 200 700 500 80402010 0 0 1800; nap 1.2; away; early; shot deep-with; a="$(deepf a) $(two a)"; set -- $(frame a); X=$1; Y=$2; FW=$3; FH=$4
off; early; shot deep-without; prog b $T/probe deep 1150 600 300 200 80402010 0 0 60; nap 0.7; b="$(deepf b) $(two b)"; end b; on
ok "3. its frame is of 32 bits and the X server keeps one picture of both; opened without the compositor: 24, and two" "$([ "$a|$b" = "32 0|24 1" ] && echo 1)" "$a|$b"
set -- $(see deep-with $((X + 350)),$((Y + 300)) $((X + 30)),$((Y + FH - 40))); ok "4. its colour is as without a compositor, and nothing is seen through it" "$([ "$1 $2" = "402010 402010" ] && echo 1)" "$*"
cat > $T/same.py <<'P'
import sys, numpy as np
from PIL import Image
a, b = (np.asarray(Image.open(f).convert('RGB')).astype(int)[:1030] for f in sys.argv[1:3]); x, y, w, h = map(int, sys.argv[3:7]); d = np.abs(a - b).max(axis=2) > 1
for q in ((x, y), (x + w - 10, y), (x, y + h - 10), (x + w - 10, y + h - 10)): d[q[1]:q[1] + 10, q[0]:q[0] + 10] = False   # (the frame's round corners)
print(int(d.sum()))
P
z=$(python3 $T/same.py $K/deep-with.png $K/deep-without.png $X $Y $FW $FH)
x1=$((X + FW - 1)); y1=$((Y + FH - 1)); c=; for q in $(see deep-with $X,$Y $x1,$Y $X,$y1 $x1,$y1); do v=$(left $q 224466); [ $v -le 100 ] && [ $v -ge 70 ] || c="$c $q"; done; s=$(left $(see deep-with $((X - 6)),$((Y + 60))) 224466)
ok "6. all else is the same as without the compositor: its shadow and round corners are every window's" "$([ "$z" = 0 ] && [ -z "$c" ] && [ $s -lt 97 ] && echo 1)" "$z differ; corners$c, shadow $s %"
off; early; shot off32; a=$(noff off32 deep-without 1 0 0 1500 1030); b=$(deepf a); on; nap 0.7; early; shot on32; c=$(noff on32 deep-with 0 0 0 1920 1030)
ok "7. the compositor turned off with it there: the X server draws it, the same; on again: as before" "$([ "$a $b $c" = "0 32 0" ] && echo 1)" "$a $b $c"
prog m $T/probe win -3 $((X + 60)) $((Y + 130)) 200 100 80004000 60; nap 0.5; shot menu; set -- $(see menu $((X + 80)),$((Y + 150))); end m
ok "8. a menu's kind of window of 32 bits is see-through still, over it" "$([ "$1" = 205008 ] && echo 1)" "$*"
# (a program that rounds its own corners: a point in each of the four it left out; without a compositor they are black)
end a; prog a $T/probe deep 500 200 700 500 ff402010 14 0 1800; nap 1.2; away; early; shot round-with; set -- $(frame a); X=$1; Y=$2; FW=$3; FH=$4; off; early; shot round-without; on
yt=$((Y + FH - 501)); yb=$((Y + FH - 5)); q="$((X + 2)),$yt $((X + FW - 3)),$yt $((X + 4)),$yb $((X + FW - 5)),$yb"; c="$(see round-with $q)"; w="$(see round-without $q)"; set -- $c; v=$(python3 -c "print(int(all(0x3c <= int(c[:2], 16) <= 0x90 for c in '$c'.split())))")
ok "5. the corners a program rounds by itself are its own colour, not black (without the compositor: $w)" "$([ "$1 $2 $v" = "402010 402010 1" ] && [ "$w" = "000000 000000 000000 000000" ] && echo 1)" "$c, $w at $q"   # (the two at the bottom: with the frame's edge mixed in)
xdotool key super+Tab; nap 1.2; shot ov; xdotool key Escape; nap 0.6; cat > $T/ov.py <<'P'
import sys, numpy as np
from PIL import Image
c = np.array((64, 32, 16)); p = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)[:1030]; m = np.abs(p - c).max(axis=2) <= 2; y, x = np.where(m)
q = p[y.min():y.max() + 1, x.min():x.max() + 1]; k = 10; print(m.sum(), sum(int((np.abs(q[a, b] - c).max(axis=2) > 12).sum()) for a, b in ((slice(1, k), slice(1, k)), (slice(1, k), slice(-k, -1)))))   # (the two at the top: at the bottom is the hole's own round corner)
P
set -- $(python3 $T/ov.py $K/ov.png); ok "9. small in the overview: its colour, and no black corners there" "$([ $1 -gt 20000 ] && [ $2 = 0 ] && echo 1)" "$*"
$T/eye see 3 $((X + 350)),$((Y + 300)) > $T/eye1 & E=$!; nap 0.4; xdotool key super+l; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; wait $E; a=$(awk '/^looks/ {next} $3 == "402010" {if (gone) back++; seen = 1; next} seen {gone = 1} END {print seen + 0, gone + 0, back + 0}' $T/eye1); shot locked
$T/eye see 4 960,300 700,500 > $T/eye1 & E=$!; nap 0.4; prog l $T/probe deep 400 200 900 600 ff00ff00 0 60 60; prog k $T/probe win -3 300 100 1300 900 ff00ff00 1.5; wait $E; b=$(most 00ff00); c="$(cm)"; sn=$(looks); typepw; w8 '[ "$(st locked)" = 0 ] && [ "$(st signin)" = 0 ]' 100; nap 1; d="$(deepf l) $(px 960 300)"; end l
ok "10. locked: gone at once; two opened over the lock screen, 32 bits deep: not one seen in $sn looks; there once unlocked" "$([ "$a|$b" = "1 1 0|0" ] && [ "$d" = "32 00ff00" ] && [ "$c" = 1 ] && echo 1)" "$a|$b|$c|$d"
end a

# ---- full screen
prog f $T/probe full -3 ffff00ff ff33aa66 60 900; w8 '[ "$(cs direct)" = 1 ]' 50; nap 1; early; p=$(paints); t=$(ticks $CP); nap 3; q=$(paints); u=$(ticks $CP); a="$(cs direct) $(deepf f) $(px 960 540)"; $T/eye see 5 960,540 200,900 > $T/eye1 & E=$!; nap 0.4
for i in 1 2 3 4 5 6; do prog m $T/probe win 300 200 300 200 cc3333 0.3; nap 0.6; done; wait $E; b=$(awk '/^looks/ {next} $3 != "33aa66" || $4 != "33aa66" {n += $2} END {print n + 0}' $T/eye1); c=$(cs direct); end f
ok "11. full screen at 32 bits: drawn straight ($((q - p)) paints and $((u - t)) ticks in 3 s); a menu six times over it, and nothing else seen in $(looks) looks" "$([ "$a" = "1 32 33aa66" ] && [ $((q - p)) = 0 ] && [ $((u - t)) -le 1 ] && [ $b = 0 ] && [ $c = 1 ] && echo 1)" "$a, $((q - p)), $((u - t)), $b, $c: $(head -c 300 $T/eye1)"

# ---- memory: five as large as the screen, in an X server started for it
quit; kill $XV; wait $XV 2>/dev/null; rm -f $D/.rudolf-comp; Xvfb $DSP -screen 0 ${W}x${H}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!; w8 'xdotool getmouselocation >/dev/null 2>&1' 100; python3 $HERE/fixtures/xkeys.py --hold $DSP
go; w8 pwfield 400; typepw; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 200; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); away; nap 4; p=$(xmem); for i in 1 2 3 4 5; do prog m$i $T/probe deep 0 40 1918 1000 ff204060 0 0 300; done; nap 2; q=$(xmem); a=$(deepf m5); b=$(((q - p) / 1024))
ok "12. five of them as large as the screen: the X server grows by $b MB (60 is the budget, 8 of it the back buffer)" "$([ $b -le 52 ] && [ "$a" = 32 ] && echo 1)" "$b $a"; end m1 m2 m3 m4 m5

# ---- real programs
app() { "$@" > $T/app.log 2>&1 & A=$!; PS="$PS $A"; w8 'grep -q "^client " $D/state' 150; nap 3; }; gone() { kill $A; wait $A 2>/dev/null; w8 '! grep -q "^client " $D/state' 50; nap 0.3; }
cw() { set -- $(grep '^client ' $D/state | head -1); echo 0x$2 0x$3; }; geo() { xwininfo -id $1 | awk '/Absolute upper-left X/ {x = $NF} /Absolute upper-left Y/ {y = $NF} /Width:/ {w = $NF} /Height:/ {h = $NF} /Depth:/ {d = $NF} END {print d, w, h, x, y}'; }
one() { set -- $(cw); set -- $1 $(geo $2) $(geo $1); echo "$7 $2 $($T/probe inner $1) $8x$9 ${10} ${11}"; }   # (its depth, its frame's, a second picture, its size and place)
if command -v gtk3-widget-factory >/dev/null; then app gtk3-widget-factory; a="$(one)"; shot gtk3-with; gone; off; app gtk3-widget-factory; b="$(one)"; shot gtk3-without; gone; on; ok "13. GTK 3 with a bar of its own: the same window as without a compositor, 24 bits and of the same size" "$([ "$a" = "$b" ] && [ "${a%% *}" = 24 ] && echo 1)" "$a|$b"; else N=$((N+1)); echo "SKIP 13. (no gtk3-widget-factory)"; fi
if command -v gtk4-widget-factory >/dev/null; then export GSK_RENDERER=cairo; app gtk4-widget-factory; set -- $(one); a="$1 $2 $3"; shot gtk4-with; c=$(see gtk4-with $5,$6); gone
	ok "14. GTK 4: one picture, and no black where it rounds its own corners" "$([ "$a" = "32 32 0" ] && [ $((0x$(echo $c | cut -c1-2))) -gt 150 ] && echo 1)" "$a, $c"; else N=$((N+1)); echo "SKIP 14. (no gtk4-widget-factory)"; fi
if [ -x "$CHROME" ]; then echo '<title>x</title><body style="margin:0;background:#3399cc">' > $T/p.html; app $CHROME --no-sandbox --no-first-run --user-data-dir=$T/ud --app=file://$T/p.html --window-size=700,500; set -- $(one); a="$1 $2 $3"; shot chrome-with; c=$(see chrome-with $(($5 + 300)),$(($6 + 300))); gone
	ok "15. Chromium: one picture, and its page is there" "$([ "$a" = "32 32 0" ] && [ "$c" = 3399cc ] && echo 1)" "$a, $c"; else N=$((N+1)); echo "SKIP 15. (CHROME is not set)"; fi
quit; grep -i 'gtk-critical\|gdk-critical\|glib-gobject-critical\|X error' $T/native.log | sort | uniq -c > $T/crit; ok "16. nothing said against it in the log" "$([ ! -s $T/crit ] && echo 1)" "$(cat $T/crit)"
echo "$N checks"; exit $R
