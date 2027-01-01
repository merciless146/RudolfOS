#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11; docs/compositor-1.6.5.md, its first pull request): the native desktop's lock screen, against what programs do meanwhile.
# While it is up (the sign-in screen too) no program's window is shown, none gets the keyboard, and what is typed is the lock screen's;
# afterwards the windows are there as they would have been. The computer never goes to sleep with the desktop on its screen.
# Under Xvfb with the stand-in rudolfd; lockprobe.c is the program that opens windows, and the eye that reads the screen without a pause.
#   sh lock165_t.sh [RUDOLF-NATIVE]        LOCK165_KEEP=DIR: the pictures and logs
#   LOCK165_COMP=1: that rudolf-native has the compositor, on by default (-DCOMP_CORE=2): then no window is seen over the lock screen for even one look (8, 9)
# Needs Xvfb, xdotool, xwininfo (x11-utils), node, python3, gcc, ImageMagick and WebKitGTK's headers.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/lock165.XXXXXX); PORT=${LOCK165_PORT:-8664}; DSP=${LOCK165_DSP:-:96}; W=1280; H=800
for x in Xvfb xdotool xwininfo import; do command -v $x >/dev/null || { echo "SKIP: needs $x"; exit 0; }; done
BIN=$1; NP=; RDP=; XV=; PS=
trap 'kill $PS $NP $RDP $XV 2>/dev/null; rm -rf $T' EXIT
gcc -O2 -Wall -Wextra -Werror -o $T/lockprobe $HERE/fixtures/lockprobe.c -lX11 || { echo "FAIL lockprobe builds"; exit 1; }
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -o $BIN $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	grep -q warning $T/cc && { cat $T/cc; echo "FAIL build warnings"; exit 1; }
fi
D=$T/d; mkdir -p $D; ANN_PW=pw-annxyz node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); PWN=$(node -e "console.log(require('$D/keys.json').Ann.pw.length)"); touch $D/apps-fixed
put() { printf '%s' "$2" > $D/$1.t && mv $D/$1.t $D/$1; }
set_s() { put settings.json '{"s":{"bs":"solid","b1":"#112233","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd"},"pins":["notepad","calc","settings"],"notes":2,"wallpaper":false,"sys":{"sson":'${1:-false}',"ssmin":1,"lockss":'${1:-false}',"lockmin":0}}'; }
set_s
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
Xvfb $DSP -screen 0 ${W}x${H}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
export DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1
nap() { timeout $1 tail -f /dev/null; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; nap 0.05; i=$((i+1)); done; return 1; }   # (in twentieths of a second)
w8 'xdotool getmouselocation >/dev/null 2>&1' 200; python3 $HERE/fixtures/xkeys.py --hold $DSP; mkfifo $T/teval
native() { (cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state RUDOLF_NATIVE_TEST_EVAL=$T/teval exec $BIN --size=${W}x${H} --draw=soft --base=http://127.0.0.1:$PORT >> $T/native.log 2>&1) & NP=$!; [ -z "$LOCK165_COMP" ] || w8 '[ "$(st compositor)" = "1 ok" ]' 800; }
MS=100; [ -z "$LOCK165_COMP" ] || MS=0
R=0; ok() { if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }
typed() { st signfields | cut -d'|' -f2; }
pw() { LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; nap 0.3; }
again() { xdotool windowfocus $(xdotool search --onlyvisible --name '^Sign in$' | head -1); nap 0.2; for i in $(seq 12); do xdotool key BackSpace; done; nap 0.2; }   # (the field emptied and the keyboard its own: a check that failed does not spoil the next ones)
lock() { xdotool key super+l; w8 '[ "$(st locked)" = 1 ] && pwfield' 200; nap 0.5; }
win() { n=$1; shift; : > $T/$n.out; $T/lockprobe win "$@" > $T/$n.out & eval "P_$n=$!"; PS="$PS $!"; w8 "grep -q ^window $T/$n.out" 100; eval "W_$n=\$(sed -n 's/^window //p' $T/$n.out)"; }
end() { for n; do eval "kill \$P_$n" 2>/dev/null; done; nap 0.4; }
keys() { grep -c '^key' $T/$1.out; }
shown() { xwininfo -id 0x${1:-1} 2>/dev/null | sed -n 's/.*Map State: //p'; }
eye() { $T/lockprobe see $1 640,60 900,700 > $T/eye; }   # (two places on the lock screen where nothing changes; every window here covers them)
most() { awk -v c=$1 '/^looks/ {t[n + 1] = $3; next} {n++; t[n] = $1; h[n] = index($0, c)} END {m = 0; for (i = 1; i <= n; i++) if (h[i] && t[i + 1] - t[i] > m) m = t[i + 1] - t[i]; print int(m + .999)}' $T/eye; }   # (the longest it was seen, ms, the last time up to the end of the look; 0 never)
unlock() { w8 '[ "$(st locked)" = 0 ] && [ "$(st signin)" = 0 ]' ${1:-100}; }
# ---- the sign-in screen
native; w8 pwfield 800; nap 1; win a -a 100 40 1000 700 aa00aa 600; nap 1; pw; a=$(typed)
ok "1. at the sign-in screen: a program's window that opens gets no key, the password is the screen's" "$([ "$(keys a)" = 0 ] && [ "$a" = $PWN ] && [ "$(shown $W_a)" = IsUnviewable ] && echo 1)" "keys $(keys a), typed $a of $PWN, $(shown $W_a)"
[ "$a" = $PWN ] || { end a; again; pw; }
xdotool key Return; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 800; nap 4
ok "2. signed in; that window is there now" "$([ "$(st user)" = Ann ] && [ "$(shown $W_a)" = IsViewable ] && echo 1)" "$(st user) $(shown $W_a) $(tail -3 $T/native.log)"
end a; nap 1
# ---- windows that open while it is locked
lock; import -window root $T/lock0.png; L=$($T/lockprobe see 0.05 640,60 900,700 | head -1 | cut -d' ' -f3-); ok "3. locked" "$([ "$(st locked)" = 1 ] && [ "$L" != "112233 112233" ] && echo 1)" "$(st locked) $L"
eye 3 & E=$!; nap 0.5; win b 100 40 1000 700 ff00ff 600; wait $E; pw; a=$(typed)
ok "4. an ordinary window that opens while locked is never seen" "$([ "$(most ff00ff)" = 0 ] && echo 1)" "$(most ff00ff) ms: $(cat $T/eye)"
ok "5. ...and gets no key: the password is the lock screen's" "$([ "$(keys b)" = 0 ] && [ "$a" = $PWN ] && echo 1)" "keys $(keys b), typed $a of $PWN"
[ "$a" = $PWN ] || { end b; win b 100 40 1000 700 ff00ff 600; again; pw; }
xdotool key Return; unlock; nap 1; xdotool key q; nap 0.3
ok "6. unlocked: the window is there, in front, with the keyboard" "$([ "$(st locked)" = 0 ] && [ "$(shown $W_b)" = IsViewable ] && [ "$(tail -1 $T/b.out)" = "key 71" ] && echo 1)" "$(st locked) $(shown $W_b) $(tail -1 $T/b.out)"
end b
win c -a 100 40 1000 700 00ff00 600; nap 1; lock; c0=$(keys c); eye 5 & E=$!; win d -s 100 40 1000 700 ff00ff 600; win e -a 100 40 1000 700 ffff00 600; nap 1; pw; a=$(typed); wait $E
ok "7. a full-screen one, one that asks for the keyboard again and again, and one from before that does: not seen, no key" "$([ "$(most ff00ff)$(most ffff00)$(most 00ff00)" = 000 ] && [ "$(keys c)$(keys d)$(keys e)" = "${c0}00" ] && [ "$a" = $PWN ] && echo 1)" "keys $c0 $(keys c) $(keys d) $(keys e), typed $a, $(cat $T/eye)"
end d e; [ "$a" = $PWN ] || { again; pw; }
xdotool key Return; unlock; nap 1; end c
# ---- windows no window manager is asked about
win f -o 100 40 1000 700 00ff00 600; nap 0.5; lock; eye 1.5; a=$(most 00ff00)
eye 4 & E=$!; nap 0.5; win g -o 100 40 1000 700 ff00ff 600; wait $E; b=$(most ff00ff)
ok "8. a menu's kind of window: one from before the lock is not seen; one that comes goes under the lock screen at once ($MS ms at most)" "$([ "$a" = 0 ] && [ "$b" -le $MS ] && echo 1)" "$a ms, $b ms: $(cat $T/eye)"; echo "# it was seen for $b ms"
end f g; eye 5 & E=$!; win h -o -r 100 40 1000 700 ff00ff 600; nap 1; pw; a=$(typed); wait $E; b=$(awk '/ff00ff/ {n++} END {print n + 0}' $T/eye)
ok "9. one that puts itself in front ten times a second: each time put back, $MS ms at most, and the password can be typed" "$([ "$(most ff00ff)" -le $MS ] && [ "$a" = $PWN ] && [ "$(keys h)" = 0 ] && echo 1)" "$b times, $(most ff00ff) ms the longest, typed $a, keys $(keys h)"
end h; again; nap 0.5
win i -o -f 1100 40 60 60 ff00ff 600; nap 2; pw; a=$(typed)
ok "10. one that takes the keyboard for itself: the lock screen takes it back" "$([ "$a" = $PWN ] && [ "$(keys i)" = 0 ] && echo 1)" "typed $a, keys $(keys i)"
end i; [ "$a" = $PWN ] || { again; pw; }
xdotool key Return; unlock; ok "11. ...and the password unlocks" "$([ "$(st locked)" = 0 ] && echo 1)" "$(st locked) $(st signmsg)"
# ---- the moment it locks: the windows, then the lock screen, and no desktop between them, though rudolfd takes 0.4 s to say who has an account
win k 100 40 1000 700 ff00ff 600; nap 1; put slow.json '{"desktop/accounts":400}'; eye 3 & E=$!; nap 0.5; xdotool key super+l; wait $E; put slow.json '{}'; w8 '[ "$(st locked)" = 1 ] && pwfield' 200
ok "12. as it locks the desktop is not seen between the windows and the lock screen" "$([ "$(most ff00ff)" -gt 400 ] && [ "$(most 112233)" -le 20 ] && [ "$(tail -2 $T/eye | head -1 | cut -d' ' -f3-)" = "$L" ] && echo 1)" "$(most 112233) ms: $(cat $T/eye)"; echo "# the desktop was seen for $(most 112233) ms"
nap 0.5; pw; xdotool key Return; unlock; nap 1; end k
# ---- a page's dialog
xdotool mousemove $(( $(st "dicon 0 0" | cut -d' ' -f1) + 42 )) $(( $(st "dicon 0 0" | cut -d' ' -f2) + 30 )) click --repeat 2 --delay 80 1; w8 'grep -q "^client .*app=notepad" $D/state' 400; nap 5
full() { grep '^client .*app=notepad' $D/state | grep -o 'full=.'; }; ask() { printf "notepad webkit.messageHandlers.rudolfNative.postMessage({w:%s,op:'modal',on:'%s'})\n" "$NW" $1 > $T/teval; nap 1; }
lock; NW="(new URLSearchParams(location.hash.slice(1))).get('w')*1"; ask 1; a=$(full); pw; b=$(typed); import -window root $T/lock1.png
ok "13. a page's dialog, asked for while locked, waits, and the password is the lock screen's" "$([ "$a" = full=0 ] && [ "$b" = $PWN ] && [ "$(st signtop)" = 1 ] && echo 1)" "$a typed $b $(st signtop)"
[ "$b" = $PWN ] || { again; pw; }
xdotool key Return; unlock; nap 1.5; a=$(full); ask 0; ok "14. ...is there once unlocked, and goes as it does" "$([ "$a" = full=1 ] && [ "$(full)" = full=0 ] && echo 1)" "$a $(full)"
# ---- asleep
put suspend-cmd "DISPLAY=$DSP $T/lockprobe see 0.02 640,60 900,700 > $T/asleep"; put power.json '{"ok":true,"now":{"sleep":1}}'; put idle-ms 90000; w8 '[ -s $T/asleep ]' 2600; put idle-ms 200; put power.json '{"ok":true,"now":{"sleep":0}}'
ok "15. asleep after a while: the lock screen is on the screen when sleep is asked for" "$([ "$(head -1 $T/asleep | cut -d' ' -f3-)" = "$L" ] && [ "$(wc -l < $T/asleep)" = 2 ] && echo 1)" "$(cat $T/asleep) for $L"
w8 pwfield 200; nap 1; pw; xdotool key Return; unlock; nap 1; rm -f $T/asleep
hit() { grep "^hit $1 " $D/state | head -1 | awk '{print int($4 + $6 / 2), int($5 + $7 / 2)}'; }; btn() { grep "^$1 " $D/state | head -1 | cut -d' ' -f3-; }
xdotool mousemove $(hit qs) click 1; w8 '[ -n "$(btn "flybtn power")" ]' 60; xdotool mousemove $(btn "flybtn power") click 1; w8 '[ "$(st power)" = 1 ] && case $(btn "pwrbtn suspend") in ""|"0 0") false;; esac' 200; nap 0.5; xdotool mousemove $(btn "pwrbtn suspend") click 1; w8 '[ -s $T/asleep ]' 100
ok "16. Sleep in the power dialog: the same" "$([ "$(head -1 $T/asleep | cut -d' ' -f3-)" = "$L" ] && [ "$(wc -l < $T/asleep)" = 2 ] && echo 1)" "$(cat $T/asleep) for $L"
w8 pwfield 200; nap 1; pw; xdotool key Return; unlock; nap 1
# ---- the desktop's own dialog (a new folder's name) open as it locks by itself: it held the keyboard, and the password went into it (1.6.5, found 2026-12-29)
item() { grep "^cmitem .*|.*$1" $D/state | head -1 | awk '{print $2, $3}'; }; rm -f $T/asleep
xdotool mousemove 900 300 click 3; w8 'grep -q "^cmenu " $D/state' 60; nap 0.3; xdotool mousemove $(item 'New folder') click 1; w8 'grep -q "^dialog rename" $D/state' 100; nap 0.5; a=$(st dialog)
put power.json '{"ok":true,"now":{"sleep":1}}'; put idle-ms 90000; w8 '[ -s $T/asleep ]' 2600; put idle-ms 200; put power.json '{"ok":true,"now":{"sleep":0}}'; w8 pwfield 200; nap 0.5; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; nap 0.3; b=$(typed)
ok "22. a new folder's name being typed as it locks by itself: the password is the lock screen's, not that dialog's" "$([ "${a%% *}" = rename ] && [ "$b" = $PWN ] && ! grep -q '^dialog rename' $D/state && [ "$(st signtop)" = 1 ] && echo 1)" "before: $a; typed $b of $PWN; $(st dialog | cut -d' ' -f1)"
[ "$b" = $PWN ] || { xdotool key Escape; again; pw; }; xdotool key Return; unlock; nap 1
# ---- every workspace's preview open as it locks (1.6.5 Part 24): gone before the lock screen is drawn, and the keys bring none there
win n 100 40 1000 500 ff00ff 600; nap 1; xdotool key super+shift+w; w8 'grep -q "^wsprv 2 " $D/state' 60; n0=$(grep -c '^wsprv' $D/state); x=$(grep '^wsprv 1 ' $D/state | awk '{print int($4 + $6 / 2) "," int($5 + $7 / 2)}'); nap 0.6
$T/lockprobe see 3 640,60 ${x:-900,700} > $T/eye & E=$!; nap 0.5; xdotool key super+l; w8 '[ "$(st locked)" = 1 ]' 100; a=$(st wsall | cut -d' ' -f1); wait $E; xdotool key super+shift+w; nap 0.3; b=$(st wsall | cut -d' ' -f1); xdotool keydown super keydown shift keydown w; nap 0.7; b=$b$(st wsall | cut -d' ' -f1); xdotool keyup w keyup shift keyup super
c=$(awk '/^looks/ {next} {n++; p[n] = $3; q[n] = $4} END {for (i = 1; i <= n; i++) if (p[i] == p[n] && q[i] != q[n]) m++; print m + 0, p[1] != p[n], q[1] != q[n]}' $T/eye)
ok "23. every workspace's preview open as it locks: never over the lock screen, not for one look; its keys, tapped and held, bring none there" "$([ "$n0" = 3 ] && [ "$a$b" = 000 ] && [ "$c" = "0 1 1" ] && echo 1)" "$n0 previews at $x, then $a $b; $c; $(cat $T/eye)"
again; pw; xdotool key Return; unlock; nap 1; end n
# ---- a taskbar tab dragged, the square under the pointer, as it locks by itself (1.6.5 Part 24, item 5; the drag holds the keyboard, so Super+L is not heard)
win t 100 40 1000 700 ff00ff 600; nap 1; x=$(grep "^hit win $W_t " $D/state | awk '{print int($4 + $6 / 2), int($5 + $7 / 2)}'); g0=$(grep "^client $W_t " $D/state | cut -d' ' -f4-7); rm -f $T/asleep
xdotool mousemove $x mousedown 1; for p in "${x% *} 730" "800 720" "880 704" "900 700"; do xdotool mousemove $p; nap 0.1; done; w8 'grep -q "^tbdrag square" $D/state' 60; n0=$(st tbdrag); $T/lockprobe see 270 640,60 900,700 > $T/eye & E=$!
put power.json '{"ok":true,"now":{"sleep":1}}'; put idle-ms 90000; w8 '[ -s $T/asleep ]' 2600; put idle-ms 200; put power.json '{"ok":true,"now":{"sleep":0}}'; w8 pwfield 200; a=$(st tbdrag); xdotool mousemove 905 690; nap 0.3; xdotool mouseup 1; nap 0.3; b=$(st tbdrag); kill $E 2>/dev/null; wait $E 2>/dev/null; $T/lockprobe see 0.05 640,60 900,700 >> $T/eye   # (ended before it said what it saw last)
c=$(awk '/^looks/ {next} {n++; p[n] = $3; q[n] = $4} END {for (i = 1; i <= n; i++) if (p[i] == p[n] && q[i] != q[n]) m++; print m + 0, p[1] != p[n], q[1] != q[n]}' $T/eye)
again; pw; d=$(typed); xdotool key Return; unlock; nap 1; g1=$(grep "^client $W_t " $D/state | cut -d' ' -f4-7)
ok "24. a tab dragged as it locks by itself: its square never over the lock screen, not for one look; letting go there does nothing, and the password is the lock screen's" "$([ "${n0%% *}" = square ] && [ "$a$b" = -- ] && [ "$c" = "0 1 1" ] && [ "$d" = $PWN ] && [ "$g0" = "$g1" ] && echo 1)" "$n0, then $a $b; $c; typed $d of $PWN; $g0 > $g1; $(tail -4 $T/eye)"; end t
# ---- typed as soon as the lock screen says it is there
lock; s=$(xdotool search --onlyvisible --name '^Sign in$' | head -1); pw; xdotool key Return; unlock; nap 0.5; : > $T/gaps
for i in 1 2 3 4 5; do $T/lockprobe keys ${s:-1} 5 >> $T/gaps & E=$!; nap 0.3; xdotool key super+l; wait $E; w8 '[ "$(st signin)" = 1 ] && pwfield' 100; nap 0.3; pw; xdotool key Return; unlock; nap 0.5; done
g=$(sort -g $T/gaps | sed -n 3p); ok "21. the lock screen has the keyboard as soon as it is on the screen (the middle one of five within 1.5 ms), so the first letters are not lost" "$([ "$(grep -c '^[0-9]' $T/gaps)" = 5 ] && awk "BEGIN {exit !(${g:-9} <= 1.5)}" && echo 1)" "$(tr '\n' ' ' < $T/gaps)"; echo "# the keyboard came after $(tr '\n' ' ' < $T/gaps)ms"
# ---- the desktop ended and started again while locked
win j 100 40 1000 700 ff00ff 600; nap 1; lock; c0=$(keys j); kill $NP; wait $NP 2>/dev/null; rm -f $D/state; native; w8 '[ "$(st signin)" = 1 ] && pwfield' 800; nap 1; a=$(shown $W_j); eye 1; pw; b=$(typed)
ok "17. the desktop started again while locked: its sign-in screen, the window not shown and with no key" "$([ "$a" = IsUnviewable ] && [ "$(most ff00ff)" = 0 ] && [ "$(keys j)" = "$c0" ] && [ "$b" = $PWN ] && echo 1)" "$a $(most ff00ff) keys $c0 $(keys j) typed $b"
xdotool key Return; unlock 400; nap 3; ok "18. ...and there once signed in" "$([ "$(shown $W_j)" = IsViewable ] && echo 1)" "$(shown $W_j) $(st user)"
kill $NP; wait $NP 2>/dev/null; rm -f $D/state; native; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 800; nap 2; ok "19. started again while signed in: the windows are there at once" "$([ "$(shown $W_j)" = IsViewable ] && [ "$(st signin)" = 0 ] && echo 1)" "$(shown $W_j) $(st user) $(st signin)"; end j
# ---- a second monitor: covered with the lock screen, not up to half a second later (Xorg's dummy driver, which needs root)
if [ -f /usr/lib/xorg/modules/drivers/dummy_drv.so ] && command -v xrandr >/dev/null && { [ "$(id -u)" = 0 ] || sudo -n true 2>/dev/null; }; then
	S=; [ "$(id -u)" = 0 ] || S="sudo -n"; kill $NP; wait $NP 2>/dev/null; rm -f $D/state; X2=:$((${DSP#:} + 40))
	cat > $T/xorg.conf <<X
Section "Device"
  Identifier "d"
  Driver "dummy"
  VideoRam 256000
EndSection
Section "Monitor"
  Identifier "m"
  HorizSync 5.0-1000.0
  VertRefresh 5.0-200.0
EndSection
Section "Screen"
  Identifier "s"
  Device "d"
  Monitor "m"
  DefaultDepth 24
  SubSection "Display"
    Depth 24
    Virtual 4096 2048
  EndSubSection
EndSection
X
	$S Xorg $X2 -config $T/xorg.conf -noreset -nolisten tcp -logfile $T/xorg.log >/dev/null 2>&1 &
	trap 'kill $PS $NP $RDP $XV 2>/dev/null; $S pkill -f "Xorg $X2 -config $T/" 2>/dev/null; rm -rf $T' EXIT
	export DISPLAY=$X2; w8 'xrandr >/dev/null 2>&1' 300
	xrandr --output DUMMY0 --mode 1280x800 --pos 0x0 --primary && xrandr --addmode DUMMY1 1024x768 && xrandr --fb 2304x800 --output DUMMY1 --mode 1024x768 --pos 1280x0; xrandr >/dev/null
	native; w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 800; nap 5; $T/lockprobe see 4 640,60 1700,400 > $T/eye & E=$!; nap 1; xdotool key super+l; wait $E; import -window root $T/mon.png
	a=$(awk '/^looks/ {next} {if ($3 != "112233" && !s) s = $1; if ($4 != "112233" && !c) c = $1} END {print s && c ? int(c - s + .999) : "never"}' $T/eye)
	ok "20. the second monitor is covered as the lock screen comes (within 60 ms)" "$([ "$a" != never ] && [ "$a" -le 60 ] && [ "$(st locked)" = 1 ] && echo 1)" "$a ms: $(cat $T/eye)"; echo "# covered $a ms after the lock screen"
else echo "SKIP 20. (a second monitor: needs Xorg's dummy driver, xrandr and root)"; fi
[ -n "$LOCK165_KEEP" ] && mkdir -p "$LOCK165_KEEP" && cp $T/*.png $T/native.log $T/eye $T/asleep "$LOCK165_KEEP"/
exit $R
