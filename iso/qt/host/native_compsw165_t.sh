#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11, item 4): the native desktop when its compositor fails, before there is a compositor. This tree's
# rudolf-native built with the tests' stand-in (fixtures/compstand.inc: it paints the screen from the windows' pictures, a green square at
# the top left, and does wrong what a file says), signed in, with work in an open window. At each failure: the desktop drawn without it
# within a few seconds, the same process, the same window, the same words in it; the health log's words; off at the next start; tried again
# by itself, and when a person asks. The lock screen stays shut and on top all the while. Then a build without the compositor (COMP_CORE 0, as 1.6.4's):
# nothing of all this in it, the same program as without the switch, byte for byte.
#   sh native_compsw165_t.sh        COMPSW_SHOTS=DIR keeps pictures. As fixtures/native_rd.py's other tests: port 8653, display :93.
# Needs Xvfb, xdotool, imagemagick, node, python3, gcc, WebKitGTK's headers and libxcomposite-, libxdamage-, libxfixes-dev. GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/ncompsw165.XXXXXX) || exit 1; PORT=${COMPSW_PORT:-8653}; DSP=${COMPSW_DSP:-:93}; NP=; RDP=; XV=; SHOTS=${COMPSW_SHOTS:-$T/shots}; mkdir -p $SHOTS
trap 'kill $NP $RDP $XV 2>/dev/null; rm -rf "${T:?}"' EXIT
SYS=${COMPSW_SYS:-$HERE/../../sys}; F="$(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm"; CC="gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations"
R=0; N=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; timeout 0.25 tail -f /dev/null; i=$((i+1)); done; return 1; }

# ---- a build without the compositor: COMP_CORE 0
$CC -s -DCOMP_CORE=0 -Wl,--build-id=none -o $T/ships $SYS/rudolf-native.c $F 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
grep -v 'native-compsw.inc\|^	cs_early();\|^	cs_state(s);\|^	cs_set(jprop' $SYS/rudolf-native.c | sed 's/^	cs_begin(); state_write/	state_write/; s/comp_\(lock\|unlock\|drawn\|listed\|full\)();//g; s/ || comp_hid(ch\[i\])//; s/comp_shades();//g; s/comp_shading()/0/g; s/comp_mags()/0/g; s/comp_sized(a, (unsigned)atoi(x))/((void)0)/; s/comp_size(c)/0/; s/comp_ring(b)/0/; s/comp_deep(&wa)/NULL/; s/comp_\(magnify\|runs\)();/;/g; s/comp_back(c->frame, c->clip);//' > $SYS/rudolf-native-without.c; $CC -s -DCOMP_CORE=0 -Wl,--build-id=none -o $T/without $SYS/rudolf-native-without.c $F 2>>$T/cc; unlink $SYS/rudolf-native-without.c
ok "1. a build without the compositor: rudolf-native is the program it is without the switch, byte for byte (no request, wake-up or byte of memory more)" "$(grep -q warning $T/cc || { cmp -s $T/ships $T/without && echo 1; })" "$(cat $T/cc; cmp $T/ships $T/without)"

# ---- with the stand-in
BIN=$T/rudolf-native; $CC -DCOMP_CORE=2 "-DCOMP_STANDIN=\"$HERE/fixtures/compstand.inc\"" -DCOMP_LONG_S=600 "-DCOMP_CMDLINE=\"$T/cmdline\"" "-DCOMP_OFFFILE=\"$T/nocomp\"" "-DCOMP_BOOTID=\"$T/startid\"" -o $BIN $SYS/rudolf-native.c $F -lXcomposite -lXdamage -lXfixes -lXrender -lXext 2>$T/cc || { cat $T/cc; echo "FAIL build with the stand-in"; exit 1; }
ok "2. it builds with the stand-in, without a warning" "$(grep -q warning $T/cc || echo 1)" "$(cat $T/cc)"
gcc -O2 -w -I$SYS "-DCOMP_BOOTID=\"$T/startid\"" -o $T/swt $HERE/fixtures/compswt.c
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); touch $D/apps-fixed $D/health-on; echo start-1 > $T/startid; echo quiet > $T/cmdline
set_() { printf '{"s":{"bs":"solid","b1":"#224466","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd"%s},"pins":["notepad","calc","settings"],"notes":2,"wallpaper":false}\n' "$1" > $D/settings.new; mv $D/settings.new $D/settings.json; }; set_
python3 -c "import socket,sys; s=socket.socket(); sys.exit(s.connect_ex(('127.0.0.1',$PORT)) == 0)" || { echo "FAIL port $PORT is taken (another run of this test?): COMPSW_PORT=N"; exit 1; }   # (its answers would be another folder's)
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
Xvfb $DSP -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
export DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1; w8 'xdotool getmouselocation >/dev/null 2>&1' 40; python3 $HERE/fixtures/xkeys.py --hold $DSP
go() { (cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state RUDOLF_NATIVE_TEST_EVAL=$D/ev exec $BIN --size=1280x800 --draw=soft --base=http://127.0.0.1:$PORT >> $T/native.log 2>&1) & NP=$!; }
quit() { kill $NP; wait $NP 2>/dev/null; NP=; unlink $D/state 2>/dev/null; }
restart() { quit; [ -n "$1" ] && echo $1 > $T/startid; go; w8 'grep -q "^compositor" $D/state 2>/dev/null' 160; timeout 1 tail -f /dev/null; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
tell() { echo $1 > $D/compstand; }; health() { cat $D/health.log 2>/dev/null; }; nh() { health | grep -c compositor; }; starts() { wc -l < $D/compstand.log; }
px() { import -silent -window root -crop 1x1+$1+$2 -depth 8 rgb:- | od -An -tx1 | tr -d ' \n'; }; mark() { [ "$(px 5 5)" = 00c853 ]; }
shot() { import -silent -window root $SHOTS/$1.png; }
same() { compare -metric AE -fuzz 2% $SHOTS/$1.png $SHOTS/$2.png null: 2>&1 | cut -d' ' -f1 | cut -d. -f1; }   # (how many of the 1024000 points differ)
ev() { : > $D/ev.out; echo "notepad $1" > $D/ev; w8 '[ -s $D/ev.out ]' 40; cat $D/ev.out; }; mkfifo $D/ev
text() { ev "(document.querySelector('.w textarea')||document.querySelector('textarea')||{}).value"; }
tell ok; go; pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }; w8 pwfield 160
w8 '[ "$(st compositor)" = "1 ok" ]' 60; ok "3. at the sign-in screen: started, its picture looked at and right" "$([ "$(st compositor)" = "1 ok" ] && mark && echo 1)" "$(st compositor) $(px 5 5) $(tail -3 $T/native.log)"
LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return; w8 '[ "$(st user)" = Ann ] && grep -q "^hit pin notepad" $D/state' 80
xdotool mousemove $(( $(st "dicon 0 0" | cut -d' ' -f1) + 42 )) $(( $(st "dicon 0 0" | cut -d' ' -f2) + 30 )) click --repeat 2 --delay 80 1
w8 'grep -q "^app notepad .* Notepad$" $D/state' 80; timeout 4 tail -f /dev/null; xdotool type --delay 40 'words nobody has saved'; timeout 2 tail -f /dev/null
WIN=$(grep '^client .*app=notepad' $D/state | cut -d' ' -f1-2); P0=$NP; T0=$(text)
ok "4. signed in, words typed in Notepad, not saved" "$(echo "$T0" | grep -q 'words nobody has saved' && [ -n "$WIN" ] && mark && echo 1)" "$T0 | $WIN"
xdotool mousemove 640 700; timeout 1 tail -f /dev/null; shot with

# gone WHY SECS: it is off within SECS seconds of now, for that reason; the marker gone; the time it took in $took
gone() { a=$(date +%s%N); w8 '[ "$(st compositor)" = "0 '$1'" ]' $(( ($2 + 6) * 4 )); z=$(date +%s%N); took=$(( (z - a) / 100000000 )); timeout 0.7 tail -f /dev/null; [ "$(st compositor)" = "0 $1" ] && [ $took -le $(($2 * 10)) ] && ! mark; }
kept() { [ $NP = $P0 ] && kill -0 $NP && [ "$(grep '^client .*app=notepad' $D/state | cut -d' ' -f1-2)" = "$WIN" ] && text | grep -q "$1"; }
tell crash; xdotool key x; g=; gone crash 3 && g=1; ok "5. a crash: drawn without it within 3 s (0.1 s: $took)" "$g" "$(st compositor) $(px 5 5) $took"
ok "6. ...the same desktop, the same window, the words still in it, and typing goes on" "$(xdotool key y; timeout 1 tail -f /dev/null; kept 'words nobody has savedxy' && echo 1)" "$(text) $(grep '^client' $D/state)"
w8 '[ $(nh) -ge 1 ]' 20; ok "7. the health log says it in plain words, once" "$(health | grep -q "the desktop's compositor was turned off: it ended by a fault. The desktop draws without it, and nothing was closed. It stays off at the next start, and is tried again at the one after it" && [ $(nh) = 1 ] && echo 1)" "$(health)"
ok "8. the person is told: a pop-up, and it stays in the bell's list" "$(grep -q "compositor was turned off" $D/state && echo 1)" "$(grep -i 'toast\|^notes' $D/state)"; shot told
w8 '! grep -q "^toast " $D/state' 70; xdotool mousemove 640 700; timeout 1 tail -f /dev/null; ev "(()=>{const t=document.querySelector('textarea');t.value='words nobody has saved';t.dispatchEvent(new Event('input',{bubbles:true}));return 1})()" >/dev/null; timeout 1 tail -f /dev/null; shot without
ok "9. the desktop looks the same without it, but for its square and the caret (at most 0.2 % of the points: $(same with without))" "$([ "$(same with without)" -le 2048 ] && echo 1)" "$(same with without)"
set_ ',"b2":"#000081"'; timeout 5 tail -f /dev/null; ok "10. settings saved afterwards do not bring it back" "$([ "$(st compositor)" = "0 crash" ] && [ $(starts) = 1 ] && echo 1)" "$(st compositor) $(starts)"

# ---- the next starts
tell ok; restart; ok "11. the desktop started again: off" "$([ "$(st compositor)" = "0 crash" ] && [ $(starts) = 1 ] && echo 1)" "$(st compositor) $(starts)"
w8 '[ $(nh) -ge 2 ]' 20; ok "12. ...and the health log says why" "$(health | tail -1 | grep -q "the desktop's compositor is off at this start: last time it ended by a fault" && echo 1)" "$(health | tail -1)"
restart start-2; ok "13. the computer's next start: off" "$([ "$(st compositor)" = "0 crash" ] && [ $(starts) = 1 ] && echo 1)" "$(st compositor) $(starts)"
restart start-3; w8 '[ "$(st compositor)" = "1 ok" ]' 40; ok "14. the one after: tried again by itself, and right" "$([ "$(st compositor)" = "1 ok" ] && mark && echo 1)" "$(st compositor)"

# ---- the lock screen, while it hangs and goes (the session is still there after the restart: rudolfd's)
w8 '[ "$(st user)" = Ann ]' 40; timeout 2 tail -f /dev/null; xdotool mousemove 640 500 click 1; timeout 0.5 tail -f /dev/null   # (a desktop started again over an open window has no keyboard until a click, on main too)
xdotool key super+l; w8 '[ "$(st locked)" = 1 ]' 40; w8 pwfield 40; timeout 2 tail -f /dev/null; shot locked-with
tell hang; xdotool type --delay 40 'wrong'; g=; gone hang 8 && g=1; ok "15. it hangs over the lock screen: drawn without it within 8 s (0.1 s: $took)" "$g" "$(st compositor) $took"
shot locked-without; ok "16. ...still locked, the lock screen over the whole screen, as it was (points that differ: $(same locked-with locked-without))" "$([ "$(st locked)" = 1 ] && [ "$(same locked-with locked-without)" -le 6000 ] && [ "$(px 640 790)" = "$(px 20 400)" ] && echo 1)" "locked $(st locked), $(same locked-with locked-without)"
xdotool key Return; w8 '[ -n "$(st signmsg)" ]' 40; ok "17. ...a wrong password still does not open it, and no pop-up shows over it" "$([ "$(st locked)" = 1 ] && [ -n "$(st signmsg)" ] && ! grep '^toast ' $D/state | grep -q compositor && echo 1)" "$(st locked) $(st signmsg)"
xdotool key ctrl+a BackSpace; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return; w8 '[ "$(st locked)" = 0 ]' 60; timeout 1 tail -f /dev/null; ok "18. ...the right one does, and then it is said: off until it is turned on again" "$([ "$(st locked)" = 0 ] && grep -q 'compositor was turned off' $D/state && health | tail -1 | grep -q 'It failed twice in a row, so it stays off until it is turned on again' && echo 1)" "$(st locked) $(health | tail -1)"
tell ok; n=$(starts); restart start-4; a=$(st compositor); restart start-5; b=$(st compositor); restart start-6; ok "19. two in a row: not tried by itself at the next three starts" "$([ "$a$b$(st compositor)" = "0 hang0 hang0 hang" ] && [ $(starts) = $n ] && echo 1)" "$a $b $(st compositor) $n $(starts)"
HOME=$D $T/swt again >/dev/null; set_ ',"compos":true'; w8 '[ "$(st compositor)" = "1 ok" ]' 50; ok "20. a person turns it on again: it starts, with no restart of the desktop" "$([ "$(st compositor)" = "1 ok" ] && mark && echo 1)" "$(st compositor)"
set_ ',"compos":false'; w8 '[ "$(st compositor)" = "0 setting" ]' 40; timeout 0.5 tail -f /dev/null; ok "21. turned off in Settings: at once, and no failure is counted" "$(! mark && [ "$(st compositor)" = "0 setting" ] && ! grep -q ' o ' $D/.rudolf-comp && echo 1)" "$(st compositor) $(cat $D/.rudolf-comp)"
set_ ',"compos":true'; w8 '[ "$(st compositor)" = "1 ok" ]' 50; a=$(st compositor); n=$(nh); kill $(pgrep -P $NP -x rudolf-compkeep); w8 '[ "$(st compositor)" = "0 error" ]' 20; timeout 0.7 tail -f /dev/null; ok "22. the one who watches it is ended by somebody: the compositor goes with it, and the desktop goes on without" "$([ "$a" = "1 ok" ] && [ "$(st compositor)" = "0 error" ] && ! mark && kill -0 $NP && echo 1)" "$a $(st compositor)"

# ---- root's file and the kernel's word: not even the keeper is there
unlink $D/.rudolf-comp; : > $T/nocomp; restart; a="$(st compositor)$(pgrep -P $NP -x rudolf-compkeep)"; unlink $T/nocomp; echo 'quiet rudolf.nocomp' > $T/cmdline; restart; b="$(st compositor)$(pgrep -P $NP -x rudolf-compkeep)"
ok "23. /persist/etc/rudolf-nocomp and rudolf.nocomp: off over the account's setting, and no process of its own" "$([ "$a" = "0 file" ] && [ "$b" = "0 kernel" ] && echo 1)" "$a $b"
echo quiet > $T/cmdline; tell black; restart; w8 '[ "$(st compositor)" = "0 black" ]' 40; ok "24. a black screen at the start: drawn without it" "$([ "$(st compositor)" = "0 black" ] && [ "$(px 640 400)" != 000000 ] && echo 1)" "$(st compositor) $(px 640 400)"
echo "$N checks"; exit $R
