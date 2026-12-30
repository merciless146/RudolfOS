#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11; docs/compositor-1.6.5.md, its fifth pull request, the first part): the desktop's pop-ups with the native desktop's compositor, in this
# tree's rudolf-native under Xvfb with the stand-in rudolfd. With it a menu, a pop-up of the taskbar, a notification, a dialog, the indicator, Alt+Tab and a workspace's
# preview are see-through windows that draw themselves alone; without it each draws over a copy of what was behind it, as before:
#   - each kind is of 32 bits with it and of 24 without it, and looks the same both ways;
#   - what is behind an open one is seen as it is now, not as it was when it opened, and costs no timer;
#   - one that replaces another: no moment with neither, and the other windows do not stand still for it;
#   - the compositor ended or turned off with them open: nothing black, nothing left behind, a dialog with what was typed in it;
#   - over a game a notification and the indicator are as before, and the game stays drawn straight; the lock shows none of them.
#   sh comp165pop_t.sh [RUDOLF-NATIVE built with -DCOMP_CORE=2]        COMP165_KEEP=DIR: the pictures and logs. Port 8676, display :95.
# Needs what comp165_t.sh needs, and python3 with PIL and numpy.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/comp165p.XXXXXX) || exit 1; PORT=${COMP165_PORT:-8676}; DSP=${COMP165_DSP:-:95}; W=1920; H=1080; NP=; RDP=; XV=; PS=; CP=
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
# how many points of two pictures differ by more than TOL of 255 (in X Y W H, or everywhere). 3: the layers of a shadow mixed first with each other or first with what is behind are rounded apart by that much at most
cat > $T/off.py <<'P'
import sys, numpy as np
from PIL import Image
a, b, t = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int), np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(int), int(sys.argv[3])
if len(sys.argv) > 4: x, y, w, h = map(int, sys.argv[4:8]); a, b = a[y:y+h, x:x+w], b[y:y+h, x:x+w]
print(int((np.abs(a - b).max(axis=2) > t).sum()))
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
go; w8 pwfield 400; typepw; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 200; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); nap 4
prog a $T/eye win 60 60 900 900 996633 1800; prog b $T/eye win 1000 200 880 830 336699 1800; nap 0.5; move b 1000 200; xdotool mousemove 980 20; nap 1.5

# ---- each kind: how it opens, how it goes, its window's name
o_menu() { xdotool mousemove 980 200 click 3; w8 'grep -q "^cmenu " $D/state' 30; }; c_menu() { xdotool key Escape; w8 '! grep -q "^cmenu " $D/state' 30; }
o_start() { xdotool key super; w8 '[ "$(st menu)" = 1 ]' 30; }; c_start() { xdotool key super; w8 '[ "$(st menu)" = 0 ]' 30; }
o_fly() { xdotool mousemove $(hit vol) click 1; w8 '[ "$(st fly)" != - ]' 30; }; c_fly() { xdotool mousemove 980 20 click 1; w8 '[ "$(st fly)" = - ]' 30; }
o_osd() { echo 'osd volume 40' > $D/next-events; w8 'grep -q "^osd volume" $D/state' 50; }; c_osd() { w8 '! grep -q "^osd " $D/state' 50; }
o_toast() { echo 'memory closed Paint 300' > $D/next-events; w8 'grep -q "^toast " $D/state' 50; }; c_toast() { w8 '! grep -q "^toast " $D/state' 150; }
o_power() { echo 'power 1' > $D/next-events; w8 '[ "$(st power)" = 1 ]' 50; }; c_power() { xdotool key Escape; w8 '[ "$(st power)" = 0 ]' 30; }
o_dlg() { o_menu; nap 0.3; xdotool mousemove $(item 'New folder') click 1; w8 'grep -q "^dialog rename" $D/state' 50; }; c_dlg() { xdotool key Escape; w8 'grep -q "^dialog - " $D/state' 30; }
o_alt() { xdotool keydown alt key Tab; w8 '[ "$(st altab)" != - ]' 30; }; c_alt() { xdotool key Escape keyup alt; w8 '[ "$(st altab)" = - ]' 30; }
o_ws() { xdotool mousemove $(hit ws 2); w8 '[ "$(st wsprev)" != - ]' 50; }; c_ws() { xdotool mousemove 980 20; w8 '[ "$(st wsprev)" = - ]' 50; }
ALL="menu:Menu start:Start fly:Pop-up osd:Indicator toast:Notifications power:Power dlg:Dialog ws:Workspace#preview"; grep -q '^hit ws ' $D/state || ALL=${ALL% ws:*}
each() { for q in $ALL; do k=${q%%:*}; n=$(echo "${q#*:}" | tr '#' ' '); nap 0.3; o_$k || echo "$k did not open"; case $k in osd) nap 0.3;; toast) nap 1;; *) nap 0.6;; esac; shot $k-$1; echo "$k:$(deep "$n")"; c_$k; nap 0.4; xdotool mousemove 980 20; done > $T/deep-$1; }
early; shot rest-with; each with; off; each without; on; nap 1; sed 's/:24$/:32/' $T/deep-without > $T/deep-want
ok "1. with the compositor each kind of pop-up is a window of 32 bits, without it of 24 ($(wc -l < $T/deep-with) kinds)" "$(grep -vq ':32$' $T/deep-with || { grep -vq ':24$' $T/deep-without || { cmp -s $T/deep-with $T/deep-want && echo 1; }; })" "$(cat $T/deep-with) $(cat $T/deep-without)"
bad=; for q in $ALL; do k=${q%%:*}; x=0; h=1034; case $k in dlg) x=1120;; toast) h=1016;; esac; d=$(alike $k-with $k-without -t 3 -r $x,0,$((1920 - x)),$h);   # (the dialog's name is another each time: from the right of it. The notification: not the round corner of the window behind it, which the copy has a little wrong)
	 m=$(off_ $k-with rest-with 3 0 0 1920 1034); echo "# $k: $m points of it, $d differ by more than 3 of 255 ($(off_ $k-with $k-without 0 0 0 1920 1034) at all)"; [ $d = 0 ] && [ $m -gt 3000 ] || bad="$bad $k:$d/$m"; done
ok "2. ...and each looks the same both ways" "$([ -z "$bad" ] && echo 1)" "$bad"
# ---- what is behind
now_() { shot $1-moved; c_$1; nap 0.5; o_$1; nap 0.7; shot $1-anew; c_$1; nap 0.3; off_ $1-moved $1-anew 3 0 0 1920 1034; }   # (against the same one opened after the move)
o_menu; nap 0.4; move b 1060 320; nap 0.4; a=$(now_ menu); o_start; nap 0.4; move a 60 100; nap 0.4; b=$(now_ start); o_fly; nap 0.4; move b 1300 200; nap 0.4; c=$(now_ fly); o_power; nap 0.4; move a 500 150; nap 0.4; d=$(now_ power)
ok "3. the window behind an open menu, the Start menu, a pop-up and a dialog is moved: it is seen where it is now" "$([ "$a $b $c $d" = "0 0 0 0" ] && echo 1)" "$a $b $c $d"
o_toast; nap 1.5; a=$(paints); t=$(ticks $NP); nap 2; b=$(paints); u=$(ticks $NP); prog q $T/probe busy 1400 850 500 200 60 2; c=$(paints); s=$(ticks $NP); nap 1.5; v=$(paints); r=$(ticks $NP); end q; c_toast
ok "4. a notification that stays: nothing is painted for it ($((b - a)) in 2 s, the desktop's own process $((u - t)) ticks), and what moves behind it does not wake the desktop ($((r - s)) ticks for $((v - c)) paints)" "$([ $((b - a)) -le 4 ] && [ $((u - t)) -le 6 ] && [ $((r - s)) -le 6 ] && [ $((v - c)) -ge 45 ] && echo 1)" "$a $b $c $v, $t $u $s $r"
# ---- one for another. The eye looks at a point that both have, all the while; the desktop's colour there is never seen. And at a window that draws itself 60 times a second
move a 60 60; move b 300 200; xdotool mousemove $(hit vol) click 1; w8 '[ "$(st fly)" != - ]' 30; nap 0.5; v=$(st fly); xdotool mousemove $(hit clock) click 1; nap 0.7; n=$(st fly); c_fly; nap 0.5
p=$(printf '%s\n%s\n' "$v" "$n" | awk '{if (NR == 1 || $2 > x) x = $2; if (NR == 1 || $3 > y) y = $3; r = $2 + $4; if (NR == 1 || r < e) e = r; b = $3 + $5; if (NR == 1 || b < f) f = b} END {print int((x + e) / 2) "," int(y + (f - y) / 3)}'); bare=$(px $(echo $p | tr ',' ' '))
prog q $T/probe busy 100 300 200 200 60 12; xdotool mousemove $(hit vol) click 1; w8 '[ "$(st fly)" != - ]' 30; nap 0.5; $T/eye see 5 $p 200,400 > $T/eye1 & E=$!; i=0; while [ $i -lt 40 ]; do i=$((i+1)); xdotool mousemove $(hit $([ $((i % 2)) = 1 ] && echo clock || echo vol)) click --delay 0 1; nap 0.09; done; wait $E; c_fly; end q
h=$(awk -v c=$bare '/^looks/ {next} $3 == c {n += $2} END {print n + 0}' $T/eye1); g=$(awk '/^looks/ {next} $4 != l {if (l && $1 - t > m) m = $1 - t; t = $1; l = $4} END {printf "%.0f", m}' $T/eye1)
ok "5. the volume's pop-up for the calendar, 40 times: not once neither in $(sed -n 's/^looks \([0-9]*\).*/\1/p' $T/eye1) looks; the other windows go on (the longest stop $g ms)" "$([ "$h" = 0 ] && [ "$(awk '/^looks/ {next} {print $3}' $T/eye1 | sort -u | wc -l)" -ge 1 ] && [ $g -le 130 ] && [ -n "$bare" ] && echo 1)" "at $p ($bare): $h holes, $g ms; $(head -c 300 $T/eye1)"
move a 60 60; move b 1300 200; nap 0.7; o_menu; nap 0.3; set -- $(st cmenu); x=$(($1 + $3 + 12)); m=$(($2 + 76)); $T/eye see 5 $(($1 + 14)),$m $((x + 100)),$m $((x + 5)),$m > $T/eye1 & E=$!; i=0
while [ $i -lt 40 ]; do i=$((i+1)); xdotool mousemove $([ $((i % 2)) = 1 ] && echo $x || echo $1) $2 click --delay 0 3; nap 0.08; done; wait $E; c_menu
h=$(awk 'NF == 5 {if (p && $1 - t > 2) {if (p == "1 0") a++; else if (p == "0 1") b++; else {o++; w = w " " p}} t = $1; p = ($3 == "ffffff") " " ($4 == "ffffff")} END {print a + 0, b + 0, o + 0 w}' $T/eye1)   # (a look is three, one after the other: what lasts under 2 ms is that)
ok "6. a menu for another beside it, 40 times: always the one or the other, whole, never both or neither" "$(echo "$h" | awk '$1 >= 18 && $2 >= 18 && $3 == 0 {print 1}')" "$h: $(head -c 300 $T/eye1)"
o_menu; set -- $(st cmenu); x=$(($1 + $3 + 12)); y=$(($2 + 40)); xdotool mousemove $x $y click 3; nap 0.5; a=$(st cmenu | cut -d' ' -f1,2); c_menu; o_menu; xdotool mousemove $x $y click 1; nap 0.4; b=$(st cmenu)
ok "7. a right click just beside a menu, in its shadow, opens the desktop's menu there; a click there closes it" "$([ "$a" = "$x $y" ] && [ -z "$b" ] && echo 1)" "$a for $x $y; $b"
# ---- it ends while they are open
move b 1000 200; bad=; for k in menu start fly ws; do case "$ALL" in *$k:*) o_$k || bad="$bad $k did not open"; nap 0.5; die; shot die-$k; case $k in ws) c_ws;; esac; on; nap 0.5;; esac; done; xdotool mousemove 980 20; nap 0.5; shot rest2; for k in menu start fly ws; do case "$ALL" in *$k:*) d=$(alike die-$k rest2 -t 3 -r 0,0,1920,780); [ $d = 0 ] || bad="$bad $k:$d";; esac; done
ok "8. the compositor killed with a menu, the Start menu, a pop-up or a preview open: that closes, and nothing of it stays, no black" "$([ -z "$bad" ] && [ "$(st compositor)" = "1 ok" ] && echo 1)" "$bad $(st compositor)"
o_dlg; nap 0.4; xdotool type --delay 40 'Holidays'; w8 '[ "$(st dialogval)" = "Holidays|0" ]' 30; nap 0.6; shot dlg-typed; die; shot dlg-dead; a=$(deep Dialog); v=$(st dialogval); xdotool type --delay 40 ' 27'; w8 '[ "$(st dialogval)" = "Holidays 27|0" ]' 30; w=$(st dialogval); c_dlg; o_power; nap 0.3; on; c_power; o_power; nap 0.5; shot pow-with; b=$(deep Power); die; shot pow-dead; c=$(deep Power); d=$(st power); c_power
e=$(off_ dlg-typed dlg-dead 4 600 300 700 400)   # (4: its shadow is eight faint layers over a dimmed screen, all rounded the same way)
f=$(off_ pow-with pow-dead 3 600 300 700 400)
ok "9. ...with a dialog open: it is there again with what was typed in it, and takes the keyboard; the power dialog too" "$([ "$a $b $c $d" = "24 32 24 1" ] && [ "${v%|*}" = Holidays ] && [ "${w%|*}" = "Holidays 27" ] && [ $e -le 40 ] && [ $f = 0 ] && echo 1)" "$a $b $c $d, $v, $w, $e $f"
on; nap 1; o_toast; nap 1; shot toast-there; a=$(deep Notifications); set -- $(st toast); die; nap 0.5; shot toast-dead; b=$(deep Notifications); c=$(off_ toast-there toast-dead 3 $(($2 - 20)) $(($3 - 10)) $(($4 + 20)) $(($5 + 20))); off; c_toast
ok "10. ...with a notification: it goes on, over a copy as without a compositor" "$([ "$a $b" = "32 24" ] && echo 1)" "$a $b $c"; echo "# (the notification the compositor's end brings may lie beside it: $c points)"
on; nap 1; o_dlg; xdotool type --delay 40 'Trips'; w8 '[ "$(st dialogval)" = "Trips|0" ]' 30; off; nap 0.5; a=$(deep Dialog); v=$(st dialogval); shot dlg-off; c_dlg; ok "11. turned off in Settings with a dialog open: the same" "$([ "$a" = 24 ] && [ "${v%|*}" = Trips ] && echo 1)" "$a $v"
# ---- over a game; and locked
on; prog g $T/probe full ff00ff 33aa66 60 900; w8 '[ "$(cs direct)" = 1 ]' 50; nap 1; s=$(cs switches); o_osd; nap 0.3; a=$(deep Indicator); c_osd; o_toast; nap 0.8; b=$(deep Notifications); d=$(cs direct); c_toast; e=$(cs switches); end g; nap 0.5; o_osd; nap 0.3; c=$(deep Indicator); c_osd
ok "12. over a game the indicator and a notification are as before and the game stays drawn straight; after it see-through again" "$([ "$a $b $c $d $e" = "24 24 32 1 $s" ] && echo 1)" "$a $b $c, direct $d, switches $s $e"
o_toast; nap 0.8; o_osd; set -- $(st toast); x=$(($2 + 100)); y=$(($3 + 20)); z=$(px $x $y); $T/eye see 3 $x,$y > $T/eye1 & E=$!; nap 0.4; xdotool key super+l; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; wait $E
a=$(awk -v c=$z '/^looks/ {next} $3 == c {if (gone) back++; seen = 1; next} seen {gone = 1} END {print seen + 0, gone + 0, back + 0}' $T/eye1); ok "13. locked with a notification and the indicator there: gone at once, not seen again" "$([ "$a" = "1 1 0" ] && echo 1)" "$a: $(head -c 300 $T/eye1)"
typepw; w8 '[ "$(st locked)" = 0 ]' 100; end a b; quit
grep -i 'gtk-critical\|gdk-critical\|glib-gobject-critical\|X error' $T/native.log | sort | uniq -c > $T/crit; ok "14. nothing said against it in the log" "$([ ! -s $T/crit ] && echo 1)" "$(cat $T/crit)"
echo "$N checks"; exit $R
