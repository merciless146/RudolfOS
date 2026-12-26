#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 6, item 4): what the native desktop asks rudolfd over and over never holds up a key, a click or a drag.
# Under Xvfb, with the stand-in rudolfd made slow (DIR/slow.json: the answer as it was when asked, given later):
#   1-5   letters typed in Notepad and a window dragged while every answer takes 250 ms, seen from outside (latprobe.c), and rudolf-native's
#         own account of what its main thread waited for (RUDOLF_NATIVE_LAT's "held" lines): none of the regular questions;
#   6-10  an answer older than what has happened since is let go: a keyboard's question answered meanwhile, or the screen locked meanwhile;
#   11-13 the heartbeat goes on behind answers that do not come, and the desktop goes on when rudolfd does not answer at all.
#   14-17 the automatic lock and sleep are decided on what is so at that moment, never on an answer that waited;
#   sh poll165_t.sh [RUDOLF-NATIVE]      POLL165_OUTSIDE=1: the timings alone, printed (one build against another, one from before too)
#   POLL165_SLOW=250 (ms), POLL165_N=60, POLL165_ROUNDS=2
# Needs Xvfb, xdotool, node, python3, gcc, libxtst-dev and WebKitGTK's headers.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/poll165.XXXXXX); PORT=${POLL165_PORT:-8656}; DSP=${POLL165_DSP:-:93}; W=1280; H=800; MS=${POLL165_SLOW:-250}
command -v Xvfb >/dev/null && command -v xdotool >/dev/null || { echo "SKIP: needs Xvfb and xdotool"; exit 0; }
BIN=$1; NP=; RDP=; XV=
trap 'kill $NP $RDP $XV 2>/dev/null; rm -rf $T' EXIT
gcc -O2 -Wall -Wextra -Werror -o $T/latprobe $HERE/fixtures/latprobe.c -lXtst -lXext -lX11 || { echo "FAIL latprobe builds"; exit 1; }
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -o $BIN $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	grep -q warning $T/cc && { cat $T/cc; echo "FAIL build warnings"; exit 1; }
fi
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); touch $D/apps-fixed
set_s() { printf '%s\n' '{"s":{"bs":"solid","b1":"'$1'","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd"},"pins":["notepad","calc","settings"],"notes":2,"wallpaper":false,"sys":{"sson":false,"lockmin":'${2:-0}'}}' > $D/settings.new; mv $D/settings.new $D/settings.json; }
set_s '#112233'
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
Xvfb $DSP -screen 0 ${W}x${H}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
export DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1
nap() { timeout $1 tail -f /dev/null; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; nap 0.25; i=$((i+1)); done; return 1; }
w8 'xdotool getmouselocation >/dev/null 2>&1' 40; python3 $HERE/fixtures/xkeys.py --hold $DSP
(cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state RUDOLF_NATIVE_LAT=${POLL165_OUTSIDE:+/dev/null}${POLL165_OUTSIDE:-$D/lat} exec $BIN --size=${W}x${H} --draw=soft --base=http://127.0.0.1:$PORT > $T/native.log 2>&1) & NP=$!
R=0; ok() { if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
slow() { printf '%s' "$1" > $D/slow.new; mv $D/slow.new $D/slow.json; }
calls() { grep -c "^$1" $D/calls; }
pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }
w8 pwfield 160; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return
w8 '[ "$(st user)" = Ann ] && grep -q "^dicon 0 0" $D/state' 80; ok "1. signed in on the native desktop" "$([ "$(st user)" = Ann ] && echo 1)" "$(head -5 $D/state; tail -3 $T/native.log)"
nap 2; xdotool mousemove $(( $(st "dicon 0 0" | cut -d' ' -f1) + 42 )) $(( $(st "dicon 0 0" | cut -d' ' -f2) + 30 )) click --repeat 2 --delay 80 1
w8 'grep -q "^app notepad .* Notepad$" $D/state && [ "$(st wopen)" = 0 ]' 80; nap 4
ok "2. Notepad is open" "$(grep -q '^client .* app=notepad' $D/state && echo 1)" "$(grep '^app\|^client' $D/state)"
cat > $T/run.py <<'PY'
import json, os, subprocess, sys
sys.path.insert(0, sys.argv[1]); import lagcases as L
D, probe, out, N, R = sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6]; P = L.places(open(D + '/state').read())
rows = L.run([c for c in L.rest(P) if c[0] in ('key-app', 'drag')], lambda a: subprocess.run(probe + ' ' + a, shell=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True).stdout, lambda: '', N, R)
json.dump(rows, open(out, 'w')); print(L.table(rows))
PY
time_() { python3 $T/run.py $HERE/fixtures $D $T/latprobe $T/$1.json ${POLL165_N:-60} ${POLL165_ROUNDS:-2}; }
J() { python3 -c "import json;r=json.load(open('$T/$1.json'));print($2)"; }
[ -z "$POLL165_OUTSIDE" ] && touch $D/lat.hold; echo "# answers at once"; time_ quick
c0=$(calls 'GET \|^POST '); echo "# every answer $MS ms later"; slow '{"*":'$MS'}'; nap 1; cp $D/lat $T/lat0 2>/dev/null; time_ slow
[ -n "$POLL165_OUTSIDE" ] && exit 0
rm -f $D/lat.hold; nap 6; cp $D/lat $T/lat1; echo "# requests meanwhile: $(( $(calls 'GET \|^POST ') - c0 )); $(grep ^polls $T/lat1)"
ok "3. with every answer $MS ms late, a letter and a drag are as quick as before (95 of 100 within 12 ms of it), none missed" \
	"$(python3 -c "import json;a=json.load(open('$T/quick.json'));b=json.load(open('$T/slow.json'));print(int(all(y['n'] and not y['missed'] and y['first_ms']['p95']<=x['first_ms']['p95']+12 for x,y in zip(a,b))))")" "$(J slow "[(d['name'],d['n'],d['missed'],d.get('first_ms')) for d in r]")"
POLLED='desktop/settings net volume power/status share/served mic heartbeat devlink remote bt/ask mobile/notes idle portal/progress usb/hold bt/files stats game/on'
held() { for q in $POLLED; do a=$(grep "^held [A-Z]*:/api/$q " $T/lat0 | cut -d' ' -f3); b=$(grep "^held [A-Z]*:/api/$q " $T/lat1 | cut -d' ' -f3); [ "${a:-0}" = "${b:-0}" ] || echo "$q ${a:-0}->$b"; done; }
ok "4. the main thread waited for none of the regular questions meanwhile" "$([ -s $T/lat0 ] && [ -z "$(held)" ] && echo 1)" "$(held; grep ^held $T/lat1)"
ok "5. they were asked, and their answers used" "$([ "$(calls 'GET net$')" -ge 2 ] && [ "$(calls 'POST heartbeat$')" -ge 3 ] && [ "$(grep ^polls $T/lat1 | cut -d' ' -f2)" -ge 40 ] && echo 1)" "$(grep ^polls $T/lat1; sort $D/calls | uniq -c | sort -rn | head -20)"
# ---- answers older than what has happened since
slow '{}'; nap 4; g0=$(grep -ci 445566 $D/state); set_s '#445566'; w8 'grep -qi 445566 $D/state' 24
ok "6. a change of the settings is still taken up by itself (within 6 s)" "$([ "$g0" = 0 ] && grep -qi 445566 $D/state && echo 1)" "$g0 $(grep -i '^bg\|^wall' $D/state | head -5)"
put() { printf '%s' "$2" > $D/$1.t && mv $D/$1.t $D/$1; }
btn() { grep "^usbaskbtn $1 " $D/state | head -1 | cut -d' ' -f3-; }
onway() { n0=$(calls 'GET usb/hold$'); slow '{"usb/hold":4000}'; $1; w8 '[ $(calls "GET usb/hold$") -gt $n0 ]' 40; }   # (a GET usb/hold is on its way: answered in 4 s with what is so now)
seen() { i=0; while [ $i -lt $2 ]; do [ "$(st usbask)" = $1 ] && echo seen && return; nap 0.1; i=$((i+1)); done; }
put usbhold.json '{"dev":"5-5","name":"Keys","id":"a:b:","kind":"Keyboard"}'; put next-events 'usb {"a":"ask","dev":"5-5"}'; w8 '[ "$(st usbask)" = 5-5 ]' 20; s1=$(st usbask); nap 1
onway :; xdotool mousemove $(btn deny) click 1; w8 '[ "$(st usbask)" = - ]' 12; s2=$(st usbask); x=$(seen 5-5 60)
ok "7. a keyboard's question answered while an older answer was on its way: it does not come back" "$([ "$s1" = 5-5 ] && [ "$s2" = - ] && [ -z "$x" ] && grep -q 'POST usb/hold/deny?dev=5-5' $D/calls && echo 1)" "$s1 $s2 $x $(grep usb/hold $D/calls | tail -4)"
slow '{}'; nap 1; qe() { put next-events 'usb {"a":"ask"}'; }
slow '{}'; nap 5; onway qe; put usbhold.json '{"dev":"7-7","name":"Next","id":"a:b:","kind":"Keyboard"}'; qe; w8 '[ "$(st usbask)" = 7-7 ]' 60
ok "8. a question that comes while an older answer (none) is on its way is asked after it" "$([ "$(st usbask)" = 7-7 ] && echo 1)" "$(st usbask) $(grep usb/hold $D/calls | tail -4)"
slow '{}'; nap 5; xdotool mousemove $(btn deny) click 1; w8 '[ "$(st usbask)" = - ]' 12; nap 1
put usbhold.json '{"dev":"6-6","name":"Late","id":"a:b:","kind":"Keyboard"}'
onway qe; xdotool key super+l; w8 '[ "$(st locked)" = 1 ]' 40; x=$(seen 6-6 60)
ok "9. asked for before the lock, answered after it: the question is not shown over the lock screen" "$([ "$(st locked)" = 1 ] && [ $(calls 'GET usb/hold$') -gt $n0 ] && [ -z "$x" ] && echo 1)" "locked=$(st locked) $x"
slow '{}'; w8 pwfield 40; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return; w8 '[ "$(st locked)" = 0 ] && [ "$(st usbask)" = 6-6 ]' 60
ok "10. ...and is asked after the unlock" "$([ "$(st locked)" = 0 ] && [ "$(st usbask)" = 6-6 ] && echo 1)" "$(st locked) $(st usbask)"
xdotool mousemove $(btn deny) click 1; w8 '[ "$(st usbask)" = - ]' 12
# ---- slow without end, then not there at all
h0=$(calls 'POST heartbeat$'); slow '{"*":25000,"heartbeat":0}'; nap 22; h1=$(calls 'POST heartbeat$')
ok "11. four and more answers that do not come: the heartbeat goes on (every 10 s)" "$([ $((h1 - h0)) -ge 2 ] && echo 1)" "$h0 -> $h1"
slow '{}'; kill -STOP $RDP; nap 12; POLL165_N=20; time_ stopped; kill -CONT $RDP
ok "12. rudolfd stopped: a letter and a drag are as quick as before" "$(J stopped "int(all(d['n'] and not d['missed'] and d['first_ms']['p95']<=25 for d in r))")" "$(J stopped "[(d['name'],d['n'],d['missed'],d.get('first_ms')) for d in r]")"
nap 4; set_s '#667788'; w8 'grep -qi 667788 $D/state' 140; ok "13. rudolfd there again: the settings are taken up again" "$(grep -qi 667788 $D/state && echo 1)" "$(tail -3 $T/native.log)"
# ---- nobody there: the lock and sleep, decided on what is so at that moment
ic() { st idlechecks; }
put idle-ms 50000; put power.json '{"ok":true,"now":{"sleep":0}}'; set_s '#667788' 1; nap 4; i0=$(ic); m0=$(calls 'GET media$'); w8 '[ $(ic) -ge $((i0 + 2)) ]' 160
ok "14. nobody there for 50 s, the lock set at a minute: looked at, not locked, and nothing more asked" "$([ $(ic) -ge $((i0 + 2)) ] && [ "$(st locked)" = 0 ] && [ "$(calls 'GET media$')" = "$m0" ] && echo 1)" "$i0 $(ic) locked=$(st locked) media $m0 $(calls 'GET media$')"
put idle-ms 90000; slow '{"idle":3000}'; n1=$(calls 'GET idle$'); w8 '[ $(calls "GET idle$") -gt $n1 ]' 80; put idle-ms 200; w8 '[ $(calls "GET idle$") -gt $((n1 + 1)) ]' 40; nap 5
ok "15. an answer from before somebody came back never locks: it is asked again at that moment" "$([ $(calls 'GET idle$') -gt $((n1 + 1)) ] && [ "$(st locked)" = 0 ] && echo 1)" "$n1 $(calls 'GET idle$') locked=$(st locked)"
slow '{}'; put idle-ms 90000; w8 '[ "$(st locked)" = 1 ]' 100; ok "16. nobody there for a minute and a half: locked" "$([ "$(st locked)" = 1 ] && echo 1)" "locked=$(st locked) $(ic)"
p0=$(calls 'POST power?action=suspend'); put power.json '{"ok":true,"now":{"sleep":1}}'; w8 '[ $(calls "POST power?action=suspend") -gt $p0 ]' 100; put idle-ms 200
ok "17. ...and asleep, once this power's sleep is a minute" "$([ "$p0" = 0 ] && [ $(calls 'POST power?action=suspend') -ge 1 ] && echo 1)" "$p0 $(calls 'POST power?action=suspend')"
exit $R
