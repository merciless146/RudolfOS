#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11; docs/compositor-1.6.5.md, 30): what the native desktop's compositor keeps on the screen until what comes after it is there, and the visual sound alerts' ring, in
# this tree's rudolf-native under Xvfb with the stand-in rudolfd:
#   - a window goes into or out of full screen and its program takes some pictures to draw itself at the new size: one picture changes to the next, with nothing half done in between, and no longer than
#     300 ms; locked, or the compositor killed, in the middle of it;
#   - one pop-up for another while the desktop is held up for longer than the whole screen waits: still never neither, and the rest of the screen goes on (a copy built to be held up: NC_TEST_LATE);
#   - the ring: it fades as the page's does, is gone after it, is there on the lock screen, and a full-screen window stays drawn straight under it.
#   sh comp165hold_t.sh [RUDOLF-NATIVE built with -DCOMP_CORE=2 [another with -DNC_TEST_LATE=400 too]]        COMP165_KEEP=DIR: the pictures and logs. Port 8688, display :107.
# Needs what comp165_t.sh needs, and python3 with PIL and numpy.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/comp165h.XXXXXX) || exit 1; PORT=${COMP165_PORT:-8688}; DSP=${COMP165_DSP:-:107}; W=1920; H=1080; NP=; RDP=; XV=; PS=; CP=
SYS=${COMP165_SYS:-$HERE/../../sys}; K=${COMP165_KEEP:-$T/keep}; mkdir -p $K; BIN=$1; LATE=$2
trap 'kill $PS $NP $RDP $XV 2>/dev/null; cp $T/native.log $K/ 2>/dev/null; rm -rf "${T:?}"' EXIT
nap() { timeout $1 tail -f /dev/null; }
R=0; N=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; nap 0.1; i=$((i+1)); done; return 1; }
gcc -O2 -Wall -Wextra -Werror -o $T/probe $HERE/fixtures/compprobe.c -lX11 -lXext -lXcomposite && gcc -O2 -o $T/eye $HERE/fixtures/lockprobe.c -lX11 || { echo "FAIL the probes build"; exit 1; }
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -DCOMP_CORE=2 $COMP165_CFLAGS -o $BIN $SYS/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	grep -q warning $T/cc && { cat $T/cc; echo "FAIL build warnings"; exit 1; }
fi
[ -n "$LATE" ] || { LATE=$T/late; gcc -O2 -w -DCOMP_CORE=2 $COMP165_CFLAGS -DNC_TEST_LATE=400 -o $LATE $SYS/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm || { echo "FAIL build"; exit 1; }; }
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
px() { import -silent -window root -crop 1x1+$1+$2 -depth 8 rgb:- | od -An -tx1 | tr -d ' \n'; }
prog() { n=$1; shift; : > $T/$n.out; "$@" > $T/$n.out 2>&1 & eval "P_$n=$!"; PS="$PS $!"; w8 "[ -s $T/$n.out ]" 50; }
end() { for n; do eval "kill \$P_$n 2>/dev/null; wait \$P_$n 2>/dev/null"; done; nap 0.3; }
hit() { grep "^hit $1 " $D/state | sed -n ${2:-1}p | awk '{print int($4 + $6 / 2), int($5 + $7 / 2)}'; }
typepw() { LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; nap 0.3; xdotool key Return; }
sig() { eval "kill -$1 \$P_$2"; }; dir() { w8 "[ \"\$(cs direct)\" = $1 ]" 30; }
F=33aa66; S=3366cc; DK=224466; PT="550,420 1500,300"   # (the program's colour full screen, its other one, the desktop's; a place in the window, and one that only full screen has)
looks() { sed -n 's/^looks \([0-9]*\).*/\1/p' $T/eye1; }
# what was seen at the two places, in order and how long: f full screen, s small, x anything else. Under 2 ms: the two were looked at one after the other
seen() { awk -v f="$F $F" -v s="$S $DK" '/^looks/ {e = $3} function out() {if (p != "" && t - t0 > 2) printf "%s:%.0f ", p, t - t0} {if (/^looks/) t = $3; else t = $1; q = $3 " " $4 == f ? "f" : $3 " " $4 == s ? "s" : "x(" $3 "," $4 ")"; if (/^looks/ || q != p) {out(); p = q; t0 = t}}' $T/eye1; }
kinds() { seen | tr ' ' '\n' | sed 's/:.*//' | grep . | uniq | tr '\n' ' '; }
go; w8 pwfield 400; typepw; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 200; w8 '[ "$(st compositor)" = "1 ok" ]' 200; CP=$(comp); nap 4; xdotool mousemove 980 1000
# ---- into and out of full screen
prog g $T/probe sync 120 $F $S 900; nap 1; a="$(px 550 420) $(px 1500 300)"; $T/eye see 6 $PT > $T/eye1 & E=$!; nap 0.4; for i in 1 2 3; do sig USR1 g; nap 0.9; sig USR1 g; nap 0.9; done; wait $E; k=$(kinds); n=$(grep -c asked $T/g.out)
ok "1. a program that takes 120 ms to draw itself goes into full screen and out of it three times: one picture to the next each time, nothing in between, in $(looks) looks" "$([ "$a" = "$S $DK" ] && [ "$k" = "s f s f s f s " ] && [ $n = 6 ] && echo 1)" "$a; $(seen); asked $n"
b=$(cs kept); ok "2. ...each of them waited for" "$([ "$b" = 6 ] && echo 1)" "kept $b"
sig USR1 g; dir 1; d=$(cs direct); nap 0.5; a=$(paints); nap 2; b=$(paints); ok "3. full screen it is drawn straight, and nothing is painted for it" "$([ "$d" = 1 ] && [ $((b - a)) -le 2 ] && echo 1)" "direct $d, $a $b"
# (the time it takes: from the signal)
$T/eye see 1.5 $PT > $T/eye1 & E=$!; nap 0.4; sig USR1 g; wait $E; t=$(seen | tr ' ' '\n' | sed -n 's/^f://p' | head -1); ok "4. out of it: shown once it has drawn, not later ($((t - 400)) ms after it asked)" "$([ "$(kinds)" = "f s " ] && [ $((t - 400)) -ge 100 ] && [ $((t - 400)) -le 260 ] && echo 1)" "$(seen)"
end g; nap 0.7; prog g $T/probe sync -n 120 $F $S 900; nap 1; $T/eye see 3 $PT > $T/eye1 & E=$!; nap 0.4; sig USR1 g; nap 1; sig USR1 g; wait $E
ok "5. one that never says that it has drawn: after 300 ms at the latest all goes on, nothing half done either" "$([ "$(kinds)" = "s f s " ] && echo 1)" "$(seen)"
end g; nap 0.7; prog g $T/probe sync -n 3000 $F $S 900; nap 1; sig USR1 g; nap 4; $T/eye see 3 $PT > $T/eye1 & E=$!; nap 0.4; sig USR1 g; wait $E; t=$(seen | tr ' ' '\n' | sed -n 's/^f://p' | head -1)
ok "6. ...nor draws: the desktop is there after $((t - 400)) ms, without it" "$([ $((t - 400)) -ge 250 ] && [ $((t - 400)) -le 520 ] && echo 1)" "$(seen)"; nap 2; end g; nap 0.7
# one that does not know of such a question is not waited for
prog g $T/probe full ff00ff $F 0 900; dir 1; b=$(cs kept); $T/eye see 1.5 $PT > $T/eye1 & E=$!; nap 0.4; sig USR1 g; wait $E; t=$(awk -v f="$F $F" '/^looks/ {next} $3 " " $4 != f {print int($1); exit}' $T/eye1); c=$(cs kept)
ok "7. a program that does not know the question is not waited for ($((t - 400)) ms)" "$([ "$b" = "$c" ] && [ $((t - 400)) -le 120 ] && echo 1)" "kept $b $c, $t"; end g; nap 0.7
# ---- the lock, and the compositor's end, in the middle of it
bad=; gone=; for j in 1 2 3 4; do prog g $T/probe sync -n 3000 $F $S 900; nap 1; sig USR1 g; nap 4; dir 1; $T/eye see 2 $PT 60,900 > $T/eye1 & E=$!; nap 0.4; sig USR1 g; nap 0.0$((j * 2)); xdotool key super+l; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; wait $E
	a=$(awk -v c=$F -v s=$S '/^looks/ {next} index($0, c) || index($0, s) {if (gone) back++; seen = 1; next} seen {gone = 1} END {print seen + 0, gone + 0, back + 0}' $T/eye1); t=$(awk -v c=$F -v s=$S '/^looks/ {next} seen && !index($0, c) && !index($0, s) {print int($1); exit} index($0, c) {seen = 1}' $T/eye1); gone="$gone $((t - 400))"; [ "$a" = "1 1 0" ] && [ $((t - 400)) -le 250 ] || bad="$bad $j:$a:$t"; typepw; w8 '[ "$(st locked)" = 0 ]' 100; end g; nap 0.5; done
ok "8. locked while its monitor is kept as it is, four times: gone with the lock and not seen again (after$gone ms; its time alone would be 300)" "$([ -z "$bad" ] && [ "$(comp)" = "$CP" ] && echo 1)" "$bad; $(cat $T/eye1)"
prog g $T/probe sync -n 3000 $F $S 900; nap 1; sig USR1 g; nap 4; dir 1; sig USR1 g; nap 0.1; die; a=$(px 1500 300); nap 3.2; b="$(px 550 420) $(px 1500 300)"; end g; on; nap 1
ok "9. the compositor killed in the middle: the desktop is there, and the program" "$([ "$a" = $DK ] && [ "$b" = "$S $DK" ] && echo 1)" "$a, $b"
# ---- the ring
ring() { awk -v v=$1 '/^looks/ {next} {printf "%s %s\n", $1, $3}' $T/eye1 | python3 -c "
import sys
R=(0xfa,0xcc,0x15); B=None; o=[]
for l in sys.stdin:
    t,c=l.split(); c=tuple(int(c[i:i+2],16) for i in (0,2,4)); B=B or c
    d=sum((r-b)*(x-b) for r,b,x in zip(R,B,c))/sum((r-b)**2 for r,b in zip(R,B)); o.append((float(t),d))
on=[x for x in o if x[1]>.01]
if not on: print('none'); sys.exit()
t0=on[0][0]; end=next((t for t,d in o if t>on[-1][0]),0)-t0
at=lambda t: [d for x,d in o if x-t0<=t][-1]
print('first %.2f at350 %.2f length %.0f steps %d even %d' % (on[0][1], at(350), end, len(on), all(a[1]>=b[1]-.01 for a,b in zip(on,on[1:]))))"; }
fits() { echo "$1" | awk '$2 >= .85 && $4 >= .22 && $4 <= .42 && $6 >= 560 && $6 <= 780 && $8 >= 12 && $10 == 1 {print 1}'; }   # (CSS's ease-out is at .32 in the middle; the first picture comes a moment after the alert)
set_ ',"compos":true,"vc":true'; nap 4; prog v $T/probe alert 300 300 400 300 900; nap 1; $T/eye see 3 960,2 > $T/eye1 & E=$!; nap 0.3; sig USR1 v; wait $E; a=$(ring)
ok "10. Visual sound alerts: the ring fades away as the page's does ($a)" "$(fits "$a")" "$a; $(head -c 300 $T/eye1)"
a=$(paints); nap 1.5; b=$(paints); c="$(px 960 2) $(px 2 500) $(px 1917 500)"; ok "11. ...and is gone: the desktop at all its sides, and nothing more painted for it" "$([ "$c" = "$DK $DK $DK" ] && [ $((b - a)) -le 3 ] && echo 1)" "$c, $a $b"
prog g $T/probe full ff00ff $F 60 900; dir 1; nap 2.5; s=$(cs switches); $T/eye see 3 960,2 960,540 > $T/eye1 & E=$!; nap 0.3; sig USR1 v; wait $E
a=$(awk '/^looks/ {next} $3 == "facc15" {n += $2} $4 != "33aa66" {o += $2} END {print (n > 20), o + 0}' $T/eye1); ok "12. over a full-screen window the ring is there as before, and the window stays drawn straight" "$([ "$a $(cs direct) $(cs switches)" = "1 0 1 $s" ] && echo 1)" "$a direct $(cs direct) switches $s $(cs switches); $(head -c 300 $T/eye1)"; end g; nap 1
prog a $T/eye win 60 60 1700 900 996633 900; nap 0.5; xdotool key super+l; w8 '[ "$(st locked)" = 1 ] && pwfield' 100; nap 3; $T/eye see 4 960,2 300,800 > $T/eye1 & E=$!; nap 0.3; xdotool type --delay 40 'wrong'; xdotool key Return; wait $E; a=$(ring); b=$(grep -c 996633 $T/eye1)
ok "13. locked, a wrong password: the ring is there too ($a), and nothing of the windows" "$([ "$(fits "$a")" = 1 ] && [ $b = 0 ] && echo 1)" "$a; $b; $(head -c 300 $T/eye1)"
nap 1; xdotool key ctrl+a BackSpace; typepw; w8 '[ "$(st locked)" = 0 ]' 100; end a v; quit
# ---- one pop-up for another, the desktop held up for 400 ms in the middle of each
set_ ',"compos":true'; BIN=$LATE; go; w8 pwfield 400; typepw; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state && [ "$(st compositor)" = "1 ok" ]' 400; CP=$(comp); nap 5
xdotool mousemove 980 200 click 3; w8 'grep -q "^cmenu " $D/state' 30; nap 1.2; set -- $(st cmenu); x=$(($1 + $3 + 12)); m=$(($2 + 76)); prog q $T/probe busy 100 300 200 200 60 14; was=$(cs late); $T/eye see 10 $(($1 + 14)),$m $((x + 100)),$m 200,400 > $T/eye1 & E=$!; i=0
while [ $i -lt 8 ]; do i=$((i+1)); xdotool mousemove $([ $((i % 2)) = 1 ] && echo $x || echo $1) $2 click --delay 0 3; nap 1.1; done; wait $E; late=$(($(cs late) - was)); end q
h=$(awk 'NF == 5 {if (p != "" && p != ($3 == "ffffff") " " ($4 == "ffffff")) {if ($1 - t > 2) {if (p == "1 0") a++; else if (p == "0 1") b++; else {o++; w = w " " p ":" int($1 - t)}} t = $1} else if (p == "") t = $1; p = ($3 == "ffffff") " " ($4 == "ffffff")} END {print a + 0, b + 0, o + 0 w}' $T/eye1)
g=$(awk '/^looks/ {next} $5 != l {if (l && $1 - t > m) m = $1 - t; t = $1; l = $5} END {printf "%.0f", m}' $T/eye1)
ok "14. a menu for another beside it, 8 times, the desktop held up for 400 ms in the middle of each ($late took too long): always the one or the other, whole" "$([ $late -ge 8 ] && echo "$h" | awk '$1 >= 4 && $2 >= 3 && $3 == 0 {print 1}')" "late $late: $h: $(head -c 300 $T/eye1)"
ok "15. ...and the other windows stand still for $g ms of those 400, not longer" "$([ $g -le 260 ] && echo 1)" "$g"
xdotool key Escape; nap 1.5; a=$(px $(($1 + 14)) $m); ok "16. it closes: nothing of it stays" "$([ "$a" = $DK ] && echo 1)" "$a"; quit
grep -i 'gtk-critical\|gdk-critical\|glib-gobject-critical\|X error' $T/native.log | sort | uniq -c > $T/crit; ok "17. nothing said against it in the log" "$([ ! -s $T/crit ] && echo 1)" "$(cat $T/crit)"
echo "$N checks"; exit $R
