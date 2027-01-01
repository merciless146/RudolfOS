#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11; docs/compositor-1.6.5.md, its seventh pull request, the first part, section 28): Fade and Zoom of windows and menus, drawn by the native desktop's
# compositor, in this tree's rudolf-native under Xvfb with the stand-in rudolfd. (That each moment looks as Chromium's: iso/qt/native/comppics165_t.js. Here: what happens around it.)
#   - opening, minimizing and back, maximizing and back, closing: even, the whole way, never whole first and never once more after;
#   - a program that ends by itself fades from its last picture; a menu closing takes no clicks, and opens again meanwhile;
#   - the desktop held up in the middle: it goes on; the compositor killed in the middle: every window as it has to be;
#   - locked in the middle: nothing of it after the lock's first picture; nothing painted or kept once it is over;
#   - None, and without the compositor: as before.
#   sh comp165tr_t.sh [RUDOLF-NATIVE built with -DCOMP_CORE=2]        COMP165_KEEP=DIR: the pictures and logs. Port 8692, display :99.
# Needs what comp165_t.sh needs, and python3 with PIL and numpy.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/comp165r.XXXXXX) || exit 1; PORT=${COMP165_PORT:-8692}; DSP=${COMP165_DSP:-:99}; W=1920; H=1080; NP=; RDP=; XV=; PS=; CP=
SYS=${COMP165_SYS:-$HERE/../../sys}; K=${COMP165_KEEP:-$T/keep}; mkdir -p $K; BIN=$1; TR=fade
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
set_() { printf '{"s":{"bs":"solid","b1":"#224466","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd","dm":"light","trs":"%s","trm":"%s"%s},"pins":["notepad","calc","settings"],"notes":2,"wallpaper":false,"sys":{"sson":false,"ssmin":1,"lockss":true,"lockmin":0}}\n' $TR $TR "$1" > $D/settings.new; mv $D/settings.new $D/settings.json; }; set_ ',"compos":true'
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


# way.py LOG COL FROM TO TOL: the colours at the COLth point of an eye's log, as the share of the way from FROM to TO (0 to 100): "steps back most", how many different shares, how far it ever went back, the biggest step
cat > $T/way.py <<'P'
import sys
f, c, a, b = sys.argv[1], int(sys.argv[2]), *(tuple(int(x[i:i+2], 16) for i in (0, 2, 4)) for x in sys.argv[3:5]); i = max(range(3), key=lambda k: abs(a[k] - b[k])); v = []
for l in open(f):
    q = l.split()
    if q and q[0] != 'looks' and len(q) > 1 + c: v.append(100 * (int(q[1 + c][2 * i:2 * i + 2], 16) - a[i]) / (b[i] - a[i]))
back = max([0] + [max(v[:k + 1]) - v[k] for k in range(len(v))]); print(len(set(round(x) for x in v)), round(back), round(max([0] + [y - x for x, y in zip(v, v[1:])])), round(v[0]), round(v[-1]))
P
way() { python3 $T/way.py $T/$1 $2 $3 $4; }
even() { [ $1 -ge 6 ] && [ $2 -le 2 ] && [ $3 -le 45 ] && [ $4 = 0 ] && [ $5 = 100 ]; }   # (at least six steps, never back, no step of more than 45 %, from nothing to all of it)
as() { TR=$1; on "$2"; nap 4; }   # (the settings: the desktop looks for them every 3 s)
E=224466; look() { $T/eye see $1 $2 > $T/$3 & EY=$!; nap 0.3; }; seen() { wait $EY; }
key() { xdotool key $1; }; focus() { xdotool windowactivate $(win $1); nap 0.4; }

look 1.5 900,500 o1; prog a $T/eye win 600 250 700 500 ffffff 1800; seen; a=$(way o1 1 $E ffffff); shot opened
ok "1. opening: seen little by little, never whole first ($a: steps, back, the biggest, from, to)" "$(even $a && echo 1)" "$a: $(head -c 600 $T/o1)"
set -- $(frame a); X=$1; Y=$2; FW=$3; FH=$4; CX=$((X + FW / 2)); CY=$((Y + FH / 2 + 60)); mn="$((X + FW - 76)) $((Y + 17))"
look 1.2 $CX,$CY m1; xdotool mousemove $mn click 1; seen; a=$(way m1 1 ffffff $E); look 1.2 $CX,$CY m2; xdotool windowactivate $(win a); seen; b=$(way m2 1 $E ffffff)
n=$(grep -c "ffffff" $T/m1); ok "2. minimizing and back: the same, and not once more at the end ($a; $b)" "$(set -- $a; [ $1 -ge 5 ] && [ $2 -le 2 ] && [ $4 = 0 ] && [ $5 = 100 ] && set -- $b && [ $1 -ge 5 ] && [ $2 -le 2 ] && [ $4 = 0 ] && [ $5 = 100 ] && [ $n = 1 ] && echo 1)" "$a; $b; $n: $(head -c 400 $T/m1)"
away; nap 0.5; look 1.2 1700,900 x1; xdotool mousemove $((X + FW / 2)) $((Y + 15)) click --repeat 2 --delay 60 1; seen; a=$(way x1 1 $E ffffff); m=$(grep -c '^client .*max=1' $D/state); away; nap 0.4; shot maxed
look 1.2 1700,900 x2; xdotool mousemove 960 15 click --repeat 2 --delay 60 1; seen; b=$(way x2 1 ffffff $E); m2=$(grep -c '^client .*max=1' $D/state); away; nap 0.4; early; shot back; c=$(noff back opened 1 0 60 1920 900)
ok "3. maximizing and back: the old size goes, the new one comes; then as it was ($a; $b)" "$(even $a && set -- $b && [ $1 -ge 5 ] && [ $2 -le 2 ] && [ $5 = 100 ] && [ "$m $m2 $c" = "1 0 0" ] && echo 1)" "$a; $b; $m $m2 $c"
look 1.2 $CX,$CY c1; eval "kill -9 \$P_a"; seen; a=$(way c1 1 ffffff $E); nap 0.3; early; shot closed; b=$(noff closed rest 1 0 0 1920 1030)
ok "4. a program killed: its window goes from its last picture, not from a black one, and nothing of it stays ($a)" "$(even $a && [ $b = 0 ] && echo 1)" "$a, $b: $(head -c 500 $T/c1)"
p=$(paints); nap 3; q=$(paints); ok "5. over: nothing is painted any more ($((q - p)) paints in 3 s, the clock's)" "$([ $((q - p)) -le 1 ] && echo 1)" "$p $q"

# ---- menus
look 1 220,860 s1; key super; seen; w8 '[ "$(st menu)" = 1 ]' 20; shot menu; a=$(wc -l < $T/s1); c=$(see menu 220,860); look 1 220,860 s2; key Escape; seen; b=$(wc -l < $T/s2); d=$(tail -2 $T/s2 | head -1 | awk '{print $3}'); ok "6. the Start menu comes and goes little by little" "$([ $a -ge 6 ] && [ $b -ge 6 ] && [ "$c" != $E ] && [ "$d" = $E ] && echo 1)" "$a $b $c $d"
xdotool mousemove 900 400 click 3; w8 'grep -q "^cmenu" $D/state' 20; nap 0.4; shot ctx; xdotool mousemove 1300 700 click 1; xdotool mousemove 1000 450 click 3; nap 0.6; shot ctx2; a=$(see ctx 960,430); b=$(see ctx2 1060,480 905,420); key Escape; nap 0.5; shot ctx3; c=$(noff ctx3 closed 1 200 0 1700 1000)
ok "7. a right-click menu opened again while the last one goes: the new one is there, the old one gone" "$([ "$a" != $E ] && [ "${b% *}" != $E ] && [ "${b#* }" = $E ] && [ $c = 0 ] && echo 1)" "$a $b $c"

# ---- Zoom
as zoom; look 1.5 900,500 z1; prog a $T/eye win 600 250 700 500 ffffff 1800; seen; look 1.2 $((X + 60)),$((Y + 60)) z2; prev=$(frame a); xdotool key alt+F4; seen; a=$(grep -c ffffff $T/z1); b=$(grep -vc looks $T/z2)
end a; ok "8. Zoom: at a point of the window it comes once and goes once" "$([ $a -ge 1 ] && [ $a -le 3 ] && [ $b -ge 2 ] && [ $b -le 12 ] && echo 1)" "$a $b: $(head -c 300 $T/z1) / $(head -c 300 $T/z2)"

# ---- in the middle of it (slow: 369 ms)
as fade ',"trspd":"slow"'; mid() { i=0; while [ $i -lt 400 ]; do c=$(px 900 500); [ $c = $1 ] || return 0; i=$((i+1)); done; return 1; }
$T/eye win 600 250 700 500 ffffff 1800 > $T/h.out 2>&1 & P_h=$!; PS="$PS $!"; mid $E; kill -STOP $NP; a=$(px 900 500); nap 0.8; b=$(px 900 500); kill -CONT $NP; nap 0.5
set -- $(frame h); xdotool mousemove $(($1 + $3 - 76)) $(($2 + 17)) click 1; mid ffffff; kill -STOP $NP; nap 0.8; d=$(px 900 500); kill -CONT $NP; nap 0.7; e=$(px 900 500); xdotool windowactivate $(win h); nap 1.2; away
ok "9. the desktop held up in the middle of an opening: it goes on to its end (from $a); of minimizing: gone, and not there again until the desktop is back" "$([ $b = ffffff ] && [ $a != ffffff ] && [ "$d $e $(px 900 500)" = "$E $E ffffff" ] && echo 1)" "$a $b $d $e"
set -- $(frame h); xdotool mousemove $(($1 + $3 - 76)) $(($2 + 17)) click 1; mid ffffff; kill -9 $CP; w8 '[ "$(st compositor)" = "0 memory" ]' 50; nap 0.6; a=$(px 900 500); m=$(grep -c '^client .*min=1' $D/state); u=$(xwininfo -id $(fr h) | grep -c IsUnMapped); away
ok "10. the compositor killed in the middle of minimizing: the window is minimized" "$([ "$a $m $u" = "$E 1 1" ] && echo 1)" "$a $m $u"
as fade ',"trspd":"slow"'; xdotool windowactivate $(win h); nap 1.5; b=$(px 900 500); eval "kill \$P_h"; mid ffffff; kill -9 $CP; w8 '[ "$(st compositor)" = "0 memory" ]' 50; nap 0.6; a=$(px 900 500); as fade ',"trspd":"slow"'
ok "11. ...and of closing: gone" "$([ "$b $a" = "ffffff $E" ] && echo 1)" "$b $a"
k=0; bad=; while [ $k -lt 5 ]; do k=$((k+1)); prog l $T/eye win 600 250 700 500 ffffff 60; nap 0.8; $T/eye see 2 1700,300 900,500 700,400 > $T/l1 & EY=$!; nap 0.3; [ $k -gt 2 ] || xdotool key super+l; [ $((k % 2)) = 0 ] && eval "kill \$P_l" || xdotool mousemove $mn click 1; [ $k -le 2 ] || { nap $(case $k in 3) echo 0.03;; 4) echo 0.15;; *) echo 0.1;; esac); xdotool key super+l; }; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; seen
	n=$(awk '/^looks/ {next} {if ($3 == "000000") l = 1; for (i = 4; i <= NF; i++) { if (l && $i != "000000") s[i " " $i]; e[i] = $i }} END {n = 0; for (k in s) { split(k, q, " "); n += q[2] != e[q[1]] } print l + 0, n}' $T/l1); [ "$n" = "1 0" ] || bad="$bad $n";   # (the first place is beside the window, and looked at first: once that is black, the others are black or the lock screen)
	typepw; w8 '[ "$(st locked)" = 0 ] && [ "$(st signin)" = 0 ]' 100; nap 0.6; end l; done
ok "12. locked in the middle, five times: from the lock's first picture on nothing of the window" "$([ -z "$bad" ] && echo 1)" "$bad: $(head -c 500 $T/l1)"

# (the key first, twice: on a slow computer the lock comes some tenths of a second after it)

# ---- kept no longer than needed
mem() { awk '/^VmRSS/ {print $2}' /proc/$XV/status; }; as fade; j=0; while [ $j -lt 5 ]; do j=$((j+1)); prog k $T/eye win 100 60 1700 900 ffffff 60; nap 0.5; end k; done; nap 0.5; p=$(mem); j=0; while [ $j -lt 20 ]; do j=$((j+1)); prog k $T/eye win 100 60 1700 900 ffffff 60; nap 0.4; end k; done; nap 1; q=$(mem)
ok "13. twenty large windows opened and closed: the X server keeps none of their pictures ($(((q - p) / 1024)) MB more; one is 6)" "$([ $((q - p)) -lt 9000 ] && echo 1)" "$p $q"
prog f $T/probe full ff00ff 33aa66 60 900; w8 '[ "$(cs direct)" = 1 ]' 50; a=$(cs direct); xdotool key super; w8 '[ "$(st menu)" = 1 ]' 20; nap 0.4; b=$(cs direct); xdotool key Escape; nap 0.8; c=$(cs direct); d=$(px 960 540); end f; ok "14. a menu fading over a full-screen window: the window is drawn straight again after it" "$([ "$a $b $c $d" = "1 0 1 33aa66" ] && echo 1)" "$a $b $c $d"

# ---- not at all
as none; look 1.5 900,500 n1; prog n $T/eye win 600 250 700 500 ffffff 60; seen; a=$(awk '/^looks/ {next} {print $3}' $T/n1 | sort -u | grep -vc "^$E\$\|^ffffff\$\|^000000\$"); end n
as fade ',"rmotion":true'; look 1.5 900,500 n2; prog n $T/eye win 600 250 700 500 ffffff 60; seen; b=$(awk '/^looks/ {next} {print $3}' $T/n2 | sort -u | grep -vc "^$E\$\|^ffffff\$\|^000000\$"); end n
off; look 1.5 900,500 n3; prog n $T/eye win 600 250 700 500 ffffff 60; seen; c=$(awk '/^looks/ {next} {print $3}' $T/n3 | sort -u | wc -l); d=$(grep -c "^lpstat c2c" $D/state); end n
ok "15. None and Reduce motion: at once; without the compositor: LitePoint, as before" "$([ "$a $b" = "0 0" ] && [ $c -le 5 ] && [ $d -ge 1 ] && echo 1)" "$a $b $c $d"
quit; grep -i 'gtk-critical\|gdk-critical\|glib-gobject-critical\|X error' $T/native.log | sort | uniq -c > $T/crit; ok "16. nothing said against it in the log" "$([ ! -s $T/crit ] && echo 1)" "$(cat $T/crit)"
echo "$N checks"; exit $R
