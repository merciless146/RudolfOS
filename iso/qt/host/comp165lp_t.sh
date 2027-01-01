#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11; docs/compositor-1.6.5.md, its seventh pull request, the second part, section 29): LitePoint and Reveal drawn by the native desktop's compositor, in this
# tree's rudolf-native under Xvfb with the stand-in rudolfd. (That each moment looks as Chromium's: iso/qt/native/comppics165_t.js with COMP165_SUITES=lp,reveal. Here: what happens around it.)
#   - LitePoint: the light first, then the window from its corner, in order and never whole first; minimizing and back, maximizing and back, closing; no window of the desktop's own for the light, and no
#     program's window shaped; as bright as is chosen, and none at 0;
#   - Reveal: from the middle outward and back into it, a menu that closes and a program that ends by itself too;
#   - the desktop held up in the middle, the compositor killed in the middle, locked in the middle, over a full-screen window; nothing painted once it is over;
#   - without the compositor: the desktop's own windows for it, as before.
#   sh comp165lp_t.sh [RUDOLF-NATIVE built with -DCOMP_CORE=2]        COMP165_KEEP=DIR: the pictures and logs. Port 8694, display :99.
# Needs what comp165_t.sh needs, and python3 with PIL and numpy.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/comp165i.XXXXXX) || exit 1; PORT=${COMP165_PORT:-8694}; DSP=${COMP165_DSP:-:99}; W=1920; H=1080; NP=; RDP=; XV=; PS=; CP=
SYS=${COMP165_SYS:-$HERE/../../sys}; K=${COMP165_KEEP:-$T/keep}; mkdir -p $K; BIN=$1; TR=lp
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

as() { TR=$1; on "$2"; nap 4; }   # (the settings: the desktop looks for them every 3 s)
E=224466; look() { $T/eye see $1 $2 > $T/$3 & EY=$!; nap 0.3; }; seen() { wait $EY; }
key() { xdotool key $1; }; focus() { xdotool windowactivate $(win $1); nap 0.4; }


kids() { xwininfo -root -children | grep -c '^ *0x'; }; shaped() { xwininfo -shape -id $1 | grep -c "Window shape extents: *${FW}x$FH+0+0\|No window shape"; }
# at.py LOG: for each point, when it first had each colour: "first FROM..." is asked for as COL:COLOUR (the first time, ms; -1 never), COL:!COLOUR (first time it is another), COL:max (its largest red before COL2 is white: COL:max:COL2)
cat > $T/at.py <<'P'
import sys
v = [l.split() for l in open(sys.argv[1]) if not l.startswith('looks')]; r = []
for q in sys.argv[2:]:
    c, w, *o = q.split(':'); c = int(c) + 1
    if w == 'max': end = next((i for i, x in enumerate(v) if o and x[int(o[0]) + 1] == 'ffffff'), len(v)); r.append(max([0] + [int(x[c][:2], 16) for x in v[:end]]))
    elif w == 'n': r.append(len(set(x[c] for x in v)))
    else: r.append(next((round(float(x[0])) for x in v if (x[c] != w[1:] if w[0] == '!' else x[c] == w)), -1))
print(*r)
P
at() { f=$1; shift; python3 $T/at.py $T/$f "$@"; }; less() { [ $1 -ge 0 ] && [ $1 -lt $2 ]; }
S=',"trspd":"slow"'; as lp $S; k0=$(kids)

# ---- LitePoint. 1: the middle of the top edge, 2: near the bottom right corner, 3: the middle, 4: near the top left one
prog q $T/eye win 600 250 700 500 ffffff 60; nap 1; set -- $(frame q); X=$1; Y=$2; FW=$3; FH=$4; CX=$((X + FW / 2)); CY=$((Y + FH / 2)); end q; nap 1; mn="$((X + FW - 76)) $((Y + 17))"; PTS="$CX,$Y $((X + FW - 12)),$((Y + FH - 12)) $CX,$CY $((X + 12)),$((Y + 60))"
early; shot rest; look 1.8 "$PTS" l1; prog a $T/eye win 600 250 700 500 ffffff 1800; seen; set -- $(at l1 1:!$E 2:ffffff 3:ffffff 4:ffffff 1:max:2 3:n); nap 0.3; early; shot opened
ok "1. opening: its top edge lit, then the window from the far corner, its middle, the near one; each once ($*: ms, ms, ms, ms, how bright, colours)" "$(less $1 $2 && less $2 $3 && less $3 $4 && [ $5 -ge 160 ] && [ $6 = 2 ] && echo 1)" "$*: $(head -c 700 $T/l1)"
set --; i=0; while [ $i -lt 6 ]; do i=$((i+1)); xdotool mousemove $mn click 1; nap 0.1$i; kill -STOP $NP; u=$(shaped $(fr a)); kill -CONT $NP; nap 0.6; xdotool windowactivate $(win a); nap 0.8; set -- $* $u; done
n=$(kids); ok "2. no window of the desktop's own for the light ($k0 children of the root, $n with the program's), and the program's is not shaped for it" "$([ $n -le $((k0 + 3)) ] && [ "$*" = "1 1 1 1 1 1" ] && echo 1)" "$k0 $n $*"
away; nap 0.5; look 1.4 "$PTS $CX,$((Y + FH))" m1; xdotool mousemove $mn click 1; seen; set -- $(at m1 1:n 4:$E 2:$E 3:n 5:max 3:$E); a=$*; c=$(px $CX $CY); look 1.4 "$PTS" m2; xdotool windowactivate $(win a); seen; b=$(at m2 3:n 3:ffffff); nap 0.4; away; early; shot back1; d=$(noff back1 opened 1 0 60 1920 900)
ok "3. minimizing: cleared from the top corner first, and not once more at the end; back: whole, once ($a; $b)" "$(set -- $a; [ $2 -ge 0 ] && [ $4 = 2 ] && [ $c = $E ] && set -- $b && [ $1 = 2 ] && [ $2 -ge 0 ] && [ $d = 0 ] && echo 1)" "$a; $c; $b; $d: $(head -c 500 $T/m1)"
look 1.4 "1700,900 $CX,$CY" x1; xdotool mousemove $CX $((Y + 15)) click --repeat 2 --delay 60 1; seen; a="$(at x1 1:n 2:n)"; m=$(grep -c '^client .*max=1' $D/state); away; nap 0.4; look 1.4 "1700,900 $CX,$CY" x2; xdotool mousemove 960 15 click --repeat 2 --delay 60 1; seen; b="$(at x2 1:n 2:n)"; away; nap 0.5; early; shot back2; d=$(noff back2 opened 1 0 60 1920 900)
ok "4. maximizing and back: each place changes once, the window's middle not at all; then as it was ($a; $b)" "$([ "$a; $b" = "2 1; 2 1" ] && [ "$m $d" = "1 0" ] && echo 1)" "$a; $b; $m $d: $(head -c 300 $T/x1) / $(head -c 300 $T/x2)"
look 1.4 "$PTS $((X - 1)),$CY" c1; eval "kill -9 \$P_a"; seen; a=$(at c1 3:n 1:max 3:$E); nap 0.5; early; shot closed; d=$(noff closed rest 1 0 0 1920 1030)
ok "5. a program killed: its window gone at once, its frame of light folding, and nothing of it stays ($a)" "$(set -- $a; [ $3 -ge 0 ] && [ $2 -ge 160 ] && [ $d = 0 ] && echo 1)" "$a $d: $(head -c 500 $T/c1)"
p=$(paints); nap 3; q=$(paints); ok "6. over: nothing is painted any more ($((q - p)) paints in 3 s, the clock's)" "$([ $((q - p)) -le 1 ] && echo 1)" "$p $q"
look 1 "220,860" s1; key super; seen; w8 '[ "$(st menu)" = 1 ]' 20; a=$(at s1 1:n); look 1 "220,860" s2; key Escape; seen; nap 0.3; early; shot menu0; d=$(noff menu0 rest 1 0 0 1920 1030); ok "7. the Start menu: a place in it changes once, and nothing of its light stays" "$([ $a -le 4 ] && [ $d = 0 ] && echo 1)" "$a $d: $(cat $T/s1 | head -c 300)"
as lp ',"trspd":"normal","lpbr":40'; w8 'grep -q "^lpms normal" $D/state' 100; look 1.8 "$PTS" b1; prog b $T/eye win 600 250 700 500 ffffff 60; seen; a=$(at b1 1:max:2); end b; nap 0.5; as lp "$S"',"lpbr":0'; w8 'grep -q "^lpms slow" $D/state' 100; look 1.8 "$PTS" b2; prog b $T/eye win 600 250 700 500 ffffff 60; seen; b=$(at b2 1:max:2); c=$(at b2 2:ffffff 4:ffffff); end b; f=$(at l1 1:max:2)
ok "8. its light as chosen: $f at 100 %, $a at 40, none at 0 ($b: the wallpaper's own 34), and the window opens all the same" "$([ $a -lt $((f - 40)) ] && [ $a -gt 60 ] && [ $b = 34 ] && less $c && echo 1)" "$f $a $b $c"

# ---- Reveal. 5: near its left edge, halfway down
as reveal "$S"; RP="$CX,$CY $((X + 12)),$CY $((X + FW - 12)),$CY"; look 1.8 "$RP" r1; prog a $T/eye win 600 250 700 500 ffffff 1800; seen; a=$(at r1 1:ffffff 2:ffffff 3:ffffff 1:n 2:n); look 1.4 "$RP" r2; eval "kill -9 \$P_a"; seen; b=$(at r2 1:$E 2:$E 3:$E 1:n 2:n); nap 0.4; early; shot closed2; d=$(noff closed2 rest 1 0 0 1920 1030)
ok "9. Reveal: from the middle outward; a program killed: covered from its edges in, from its last picture, and nothing stays ($a; $b)" "$(set -- $a; less $1 $2 && less $1 $3 && [ "$4 $5" = "2 2" ] && set -- $b && less $2 $1 && less $3 $1 && [ "$4 $5 $d" = "2 2 0" ] && echo 1)" "$a; $b; $d: $(head -c 400 $T/r2)"
key super; w8 '[ "$(st menu)" = 1 ]' 20; nap 0.8; shot menu1; my=$(python3 -c "
from PIL import Image
a, b = (Image.open('$K/%s.png' % n).convert('RGB') for n in ('menu1', 'rest')); t = next(y for y in range(1080) if a.getpixel((124, y)) != b.getpixel((124, y)) and a.getpixel((124, y + 9)) != b.getpixel((124, y + 9))); print((t + 1032) // 2)")
look 1 "124,$my 10,$my 238,$my" r3; key Escape; seen; a=$(at r3 1:$E 2:$E 3:$E); ok "10. a menu that closes is covered into its middle ($a)" "$(set -- $a; less $2 $1 && less $3 $1 && echo 1)" "$my: $a: $(head -c 400 $T/r3)"

# ---- in the middle of it
as lp "$S"; prog h $T/eye win 600 250 700 500 ffffff 1800; nap 0.05; kill -STOP $NP; nap 0.9; a="$(px $CX $CY) $(px $((X + 12)) $((Y + 60)))"; kill -CONT $NP; nap 0.7; early; shot held; d=$(noff held opened 1 0 60 1920 900)
ok "11. the desktop held up in the middle of an opening: whole all the same, its light gone" "$([ "$d" = 0 ] && { [ "$a" = "ffffff ffffff" ] || [ "$a" = "$E $E" ]; } && echo 1)" "$a $d"
xdotool mousemove $mn click 1; nap 0.1; kill -9 $CP; w8 '[ "$(st compositor)" = "0 memory" ]' 50; nap 0.8; a="$(px $CX $CY) $(grep -c '^client .*min=1' $D/state) $(xwininfo -id $(fr h) | grep -c IsUnMapped)"; xdotool windowactivate $(win h); nap 1; b=$(px $CX $CY); n=$(kids)
ok "12. the compositor killed in the middle of minimizing: minimized; back again with the desktop's own light ($n children of the root)" "$([ "$a $b" = "$E 1 1 ffffff" ] && [ $n -gt $((k0 + 2)) ] && echo 1)" "$a $b $n"
end h; as lp "$S"; k=0; bad=; while [ $k -lt 5 ]; do k=$((k+1)); prog l $T/eye win 600 250 700 500 ffffff 60; nap 0.8; $T/eye see 2 1700,300 $PTS > $T/k1 & EY=$!; nap 0.3; [ $k -gt 2 ] || xdotool key super+l; [ $((k % 2)) = 0 ] && eval "kill \$P_l" || xdotool mousemove $mn click 1; [ $k -le 2 ] || { nap $(case $k in 3) echo 0.03;; 4) echo 0.15;; *) echo 0.1;; esac); xdotool key super+l; }; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; seen
	n=$(awk '/^looks/ {next} {if ($3 == "000000") l = 1; for (i = 4; i <= NF; i++) { if (l && $i != "000000") s[i " " $i]; e[i] = $i }} END {n = 0; for (k in s) { split(k, q, " "); n += q[2] != e[q[1]] } print l + 0, n}' $T/k1); [ "$n" = "1 0" ] || bad="$bad $n";   # (the first place is beside the window, and looked at first: once that is black, the others are black or the lock screen)
	typepw; w8 '[ "$(st locked)" = 0 ] && [ "$(st signin)" = 0 ]' 100; nap 0.6; end l; done
ok "13. locked in the middle, five times: from the lock's first picture on nothing of the window or its light" "$([ -z "$bad" ] && echo 1)" "$bad: $(head -c 500 $T/k1)"
prog f $T/probe full ff00ff 33aa66 60 900; w8 '[ "$(cs direct)" = 1 ]' 50; a=$(cs direct); key super; w8 '[ "$(st menu)" = 1 ]' 20; nap 0.6; b=$(cs direct); look 1 "2,$my" f1; key Escape; seen; u=$(at f1 1:n); nap 0.5; c=$(cs direct); d=$(px 960 540); m=$(grep -c '^lpstat smc' $D/state); end f; ok "14. the Start menu's light over a full-screen window: seen, and the window is drawn straight again after it" "$([ "$a $b $c $d" = "1 0 1 33aa66" ] && [ $m -ge 1 ] && [ $u -ge 3 ] && echo 1)" "$a $b $c $d $m $u: $(head -c 400 $T/f1)"

# ---- without the compositor
off "$S"; nap 3; prog n $T/eye win 600 250 700 500 ffffff 60; nap 1; a=$(grep -c '^lpstat c2c' $D/state); b=$(px $CX $CY); xdotool mousemove $mn click 1; nap 0.15; kill -STOP $NP; c=$(xwininfo -root -tree | awk '/^     0x/ && /\(has no name\): \(\)/' | wc -l); d=$(shaped $(fr n)); kill -CONT $NP; nap 0.8; e=$(kids); end n
ok "15. without the compositor: as before, the light in windows of the desktop's own and the window shaped ($e children of the root)" "$([ $a -ge 1 ] && [ $b = ffffff ] && [ $d = 0 ] && [ $e -gt $((k0 + 5)) ] && echo 1)" "$a $b $c $d $e"
quit; grep -i 'gtk-critical\|gdk-critical\|glib-gobject-critical\|X error' $T/native.log | sort | uniq -c > $T/crit; ok "16. nothing said against it in the log" "$([ ! -s $T/crit ] && echo 1)" "$(cat $T/crit)"
echo "$N checks"; exit $R
