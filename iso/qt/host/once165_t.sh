#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 6, item 4, the second half): what the native desktop asks rudolfd once, as something opens or changes, is never
# waited for: the tray's pop-ups and the power dialog open at once with what is known and take the answer when it comes (as the page's do:
# osd31.js, net31.js, boot30.js), and the volume's slider follows the pointer whatever rudolfd takes, its newest value sent last.
# Under Xvfb, with the stand-in rudolfd made slow (DIR/slow.json: the answer as it was when asked, given later).
#   sh once165_t.sh [RUDOLF-NATIVE]      ONCE165_OUTSIDE=1: the timings alone, printed (one build against another, one from before too)
#   ONCE165_SLOW=0 30 250 (ms, each timed), ONCE165_N=20, ONCE165_ROUNDS=2
# Needs Xvfb, xdotool, node, python3, gcc, libxtst-dev, ImageMagick and WebKitGTK's headers.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/once165.XXXXXX); PORT=${ONCE165_PORT:-8658}; DSP=${ONCE165_DSP:-:94}; W=1280; H=800
command -v Xvfb >/dev/null && command -v xdotool >/dev/null && command -v import >/dev/null || { echo "SKIP: needs Xvfb, xdotool and ImageMagick"; exit 0; }
BIN=$1; NP=; RDP=; XV=
trap 'kill $NP $RDP $XV 2>/dev/null; rm -rf $T' EXIT
gcc -O2 -Wall -Wextra -Werror -o $T/latprobe $HERE/fixtures/latprobe.c -lXtst -lXext -lX11 || { echo "FAIL latprobe builds"; exit 1; }
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -o $BIN $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	grep -q warning $T/cc && { cat $T/cc; echo "FAIL build warnings"; exit 1; }
fi
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); touch $D/apps-fixed
put() { printf '%s' "$2" > $D/$1.t && mv $D/$1.t $D/$1; }
set_s() { put settings.json '{"s":{"bs":"solid","b1":"#112233","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd"},"pins":["notepad","calc","settings"],"notes":2,"wallpaper":false,"sys":{"sson":'${1:-false}',"ssmin":1,"lockss":'${1:-false}',"lockmin":'${2:-0}'}}'; }
set_s; put vol.json '{"volume":70,"muted":false}'; put vpn.json '{"ok":true,"me":{"name":"Ann"},"vpns":[]}'; put airplane 0; put mobile-status.json '{"ok":true,"modems":[]}'
W1='{"ok":true,"uefi":true,"systems":[{"n":"0001","title":"Windows Boot Manager","kind":"windows"}]}'; W0='{"ok":true,"uefi":true,"systems":[]}'; put bootmenu.json "$W0"
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
Xvfb $DSP -screen 0 ${W}x${H}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
export DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1
nap() { timeout $1 tail -f /dev/null; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; nap 0.05; i=$((i+1)); done; return 1; }   # (in twentieths of a second)
w8 'xdotool getmouselocation >/dev/null 2>&1' 200; python3 $HERE/fixtures/xkeys.py --hold $DSP
(cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state RUDOLF_NATIVE_LAT=${ONCE165_OUTSIDE:+/dev/null}${ONCE165_OUTSIDE:-$D/lat} exec $BIN --size=${W}x${H} --draw=soft --base=http://127.0.0.1:$PORT > $T/native.log 2>&1) & NP=$!
R=0; ok() { if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
slow() { put slow.json "$1"; }
calls() { grep -c "^$1" $D/calls; }
pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }
hit() { grep "^hit $1 " $D/state | head -1 | awk '{print int($4 + $6 / 2), int($5 + $7 / 2)}'; }
btn() { grep "^flybtn $1 " $D/state | head -1 | cut -d' ' -f3-; }
click() { xdotool mousemove $1 $2 click 1; }
away() { click $((W - 60)) 200; w8 '[ "$(st fly)" = - ]' 40; nap 0.3; }
fly() { st fly | cut -d' ' -f1; }; fvol() { st fly | cut -d' ' -f7,8; }
w8 pwfield 800; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return
w8 '[ "$(st user)" = Ann ] && grep -q "^hit vol" $D/state' 800; ok "1. signed in on the native desktop" "$([ "$(st user)" = Ann ] && echo 1)" "$(head -5 $D/state; tail -3 $T/native.log)"; nap 6
# ---- how long each takes to be on the screen, with every answer as late as this
cat > $T/run.py <<'PY'
import json, subprocess, sys
sys.path.insert(0, sys.argv[1]); import lagcases as L
D, probe, out, N, R, rng = sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6], [int(v) for v in sys.argv[7:9]]; st = open(D + '/state').read(); P = L.places(st)
rows = L.run(L.pops(P, st, rng), lambda a: subprocess.run(probe + ' ' + a, shell=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True).stdout, lambda: '', N, R)
json.dump(rows, open(out, 'w')); print(L.table(rows))
PY
click $(hit vol); w8 '[ -n "$(btn range)" ]' 80; RNG=$(btn range); away
for ms in ${ONCE165_SLOW:-0 30 250}; do slow '{"*":'$ms'}'; nap 1; echo "# every answer $ms ms late"; python3 $T/run.py $HERE/fixtures $D $T/latprobe $T/t$ms.json ${ONCE165_N:-20} ${ONCE165_ROUNDS:-2} $RNG; done
slow '{}'; [ -n "$ONCE165_OUTSIDE" ] && exit 0
J() { python3 -c "import json;a=json.load(open('$T/t0.json'));b=json.load(open('$T/t250.json'));print($1)"; }
# (quick settings' first pixels are seen at about 20 ms or, with its opening effect, at about 145, on any build: its middle one is the one or the other by
#  chance (run 52491268050: 28 with answers at once, 141 late). Its slow ones are always the effect's, and an answer waited for would show in them)
ok "2. with every answer 250 ms late the pop-ups open and the slider moves as quickly as before (the middle one within 10 ms; quick settings' 95th of 100), none missed" "$(J "int(len(b)==4 and all(y['n'] and not y['missed'] and y['first_ms'][k]<=x['first_ms'][k]+10 for x,y in zip(a,b) for k in ['p95' if x['name']=='pop-quick' else 'p50']))")" "$(J "[(d['name'],d['n'],d['missed'],d.get('first_ms')) for d in b]")"
nap 6; HB=$(grep -E '^held [A-Z]*:/api/(volume|mobile|vpn|net|info|brightness|bootmenu|share)' $D/lat)
ok "3. the drawing thread itself waited for none of those questions, but for the first ones as it started" "$(echo "$HB" | awk '$3 > 2 {b = 1} END {print b ? 0 : 1}')" "$HB"
# ---- the volume
put vol.json '{"volume":70,"muted":false}'; nap 11; put vol.json '{"volume":35,"muted":false}'; slow '{"volume":1500}'; click $(hit vol); w8 '[ "$(fly)" = vol ]' 10; a=$(fvol); w8 '[ "$(fvol)" = "35 0" ]' 60
ok "4. the volume's pop-up opens with the volume known, then shows the one it has" "$([ "$a" = "70 0" ] && [ "$(fvol)" = "35 0" ] && echo 1)" "$a -> $(fvol)"
slow '{"volume":400}'; set -- $RNG; n0=$(calls 'POST volume?set='); xdotool mousemove $1 $2 mousedown 1; for i in $(seq 1 30); do xdotool mousemove $(($1 - 30 + i * 2)) $2; nap 0.03; done; nap 0.05; b=$(fvol); xdotool mouseup 1; w8 '[ "$(python3 -c "import json;print(json.load(open(\"'$D'/vol.json\"))[\"volume\"])")" = "${b% 0}" ]' 60; n1=$(calls 'POST volume?set='); nap 1
ok "5. the slider dragged while rudolfd takes 0.4 s: the pop-up shows the pointer's place at once, the last value is the one set, few are sent" "$([ "${b% 0}" -gt 55 ] && [ "$(fvol)" = "$b" ] && grep -q "\"volume\": ${b% 0}," $D/vol.json && [ $((n1 - n0)) -le 8 ] && echo 1)" "$b $(fvol) $(cat $D/vol.json) sent $((n1 - n0))"
click $(($1 - 40)) $2; click $(btn mute); w8 '[ "$(fvol | cut -d" " -f2)" = 1 ]' 6; c=$(fvol); w8 'grep -q "\"muted\": true" $D/vol.json' 60; nap 1; L2=$(grep '^POST volume' $D/calls | tail -2 | tr '\n' ' ')
ok "6. a volume and a mute at once: shown at once, both sent, the mute last" "$([ "${c#* }" = 1 ] && [ "$(fvol)" = "$c" ] && grep -q '"muted": true' $D/vol.json && case $L2 in 'POST volume?set='*' POST volume?muted=1 ') echo 1;; esac)" "$c $(fvol) $L2 $(cat $D/vol.json)"
click $(btn mute); click $(btn mute); click $(btn mute); w8 'grep -q "\"muted\": false" $D/vol.json' 60; nap 1.2; ok "7. Mute three times quickly: off in the end, in the pop-up and in rudolfd" "$([ "$(fvol | cut -d' ' -f2)" = 0 ] && grep -q '"muted": false' $D/vol.json && echo 1)" "$(fvol) $(cat $D/vol.json)"
v=$(fvol); touch $D/vol-refuse; slow '{}'; click $(btn mute); w8 '[ "$(fvol)" = "$v" ]' 60; nap 0.5; w8 '[ "$(fvol)" = "$v" ]' 60; d=$(fvol); away; click $(hit vol); nap 0.5; e=$(fvol); away; rm -f $D/vol-refuse
ok "8. refused by the sound server: the pop-up does not go on saying what is not so" "$([ "$e" = "$v" ] && echo 1)" "$v $d $e"
# ---- an answer that comes too late
slow '{"volume":1500}'; click $(hit vol); w8 '[ "$(fly)" = vol ]' 10; click $((W - 60)) 200; nap 2.5; ok "9. closed before the answer: it stays closed" "$([ "$(st fly)" = - ] && echo 1)" "$(st fly)"
slow '{"net":1500,"vpn":1500}'; put vpn.json '{"ok":true,"me":{"name":"Ann"},"vpns":[{"id":"aa11bb22","name":"Office","on":false,"state":"","mayOn":true,"mayOff":true}]}'
click $(hit net); w8 '[ "$(fly)" = net ]' 10; a=$(fly); b=$(grep -c '^flybtn vpn' $D/state); w8 'grep -q "^flybtn vpn" $D/state' 60
ok "10. the network's pop-up opens at once, a VPN's row coming with the answer" "$([ "$a" = net ] && [ "$b" = 0 ] && grep -q '^flybtn vpn' $D/state && echo 1)" "$a $b $(grep '^fly' $D/state | head -5)"; away
slow '{"mobile/airplane":1200}'; click $(hit qs); w8 '[ "$(fly)" = qs ]' 10; a=$(fly); click $(btn qs:8); nap 0.3; b=$(st flyqs); nap 4; c=$(st flyqs)
ok "11. quick settings open at once; Airplane mode turned on is not turned back by an answer from before" "$([ "$a" = qs ] && case "$b" in *Airplane*) case "$c" in *Airplane*) echo 1;; esac;; esac)" "$a / $b / $c / $(cat $D/airplane)"; away; put airplane 0
# ---- the power dialog
slow '{"bootmenu":1500}'; put bootmenu.json "$W1"; pw() { click $(hit qs); w8 '[ -n "$(btn power)" ]' 40; click $(btn power); w8 '[ "$(st power)" = 1 ]' ${1:-10}; }
pw; a=$(st power); b=$(st powerrows); xdotool key Tab; nap 0.3; w8 'st powerrows | grep -q Windows' 80; c=$(st powerrows); nap 0.5
ok "12. the power dialog opens at once, Restart into Windows coming with the answer" "$([ "$a" = 1 ] && case "$b" in *Windows*) ;; *) case "$c" in *'Restart|⊞ Restart into Windows|'*) echo 1;; esac;; esac)" "$a $b $c"
import -window root $T/p1.png; click $(grep '^pwrbtn windows ' $D/state | cut -d' ' -f3-); w8 '[ "$(st power)" = 0 ]' 20; nap 2
ok "13. ...and is that button where it is drawn" "$([ "$(st power)" = 0 ] && ! grep -q '^POST power?action' $D/calls && grep -q '^app do-pwr' $D/state && echo 1)" "$(st power) $(grep '^app' $D/state) $(grep '^POST power' $D/calls)"
xdotool key Escape; nap 1; slow '{}'
# ---- the lock: nothing asked before it shows over it
set_s false 1; nap 4; put idle-ms 90000; slow '{"volume":20000}'; click $(hit vol); w8 '[ "$(fly)" = vol ]' 10; a=$(st fly); w8 '[ "$(st locked)" = 1 ]' 800; nap 2; b="$(st locked) $(st fly) $(st signtop)"; put idle-ms 100; slow '{}'; nap 20
ok "14. locked by itself with a pop-up open and its answer still to come: nothing over the lock screen, then or later" "$([ -n "$a" ] && [ "$b" = '1 - 1' ] && [ "$(st locked) $(st fly) $(st signtop)" = '1 - 1' ] && echo 1)" "$a / $b / $(st locked) $(st fly) $(st signtop)"
import -window root $T/l0.png
slow '{}'; w8 pwfield 400; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return; w8 '[ "$(st locked)" = 0 ]' 400; nap 1
# ---- the screen saver, with "lock when it ends"
set_s true; nap 4; put idle-ms 70000; w8 'grep -q "^app do-saver" $D/state' 1200; nap 4; slow '{"idle":3000}'; nap 1.5; x=$(st locked)
ok "15. the screen saver runs while the answers about somebody there are late" "$([ "$x" = 0 ] && grep -q '^app do-saver' $D/state && echo 1)" "$x $(grep '^app' $D/state)"
import -window root $T/s0.png; put idle-ms 100; slow '{"idle":100,"desktop/lock":1500}'; : > $T/seen; i=0
while [ $i -lt 400 ]; do $T/latprobe --probe $((W - 60)),220 >> $T/seen; [ "$(st signtop)" = 1 ] && [ "$(st locked)" = 1 ] && break; i=$((i+1)); nap 0.01; done; import -window root $T/s1.png
ok "16. somebody there again: locked" "$([ "$(st locked)" = 1 ] && echo 1)" "$(st locked)"
ok "17. ...and between the saver and the lock screen the desktop is never shown, though rudolfd takes 1.5 s to lock" "$(grep -q '^[0-9A-Fa-f]' $T/seen && ! grep -qi 112233 $T/seen && echo 1)" "$(tr ' ' '\n' < $T/seen | sort | uniq -c | tr '\n' ' ')"
[ -n "$ONCE165_KEEP" ] && cp $T/*.png $T/native.log $T/seen "$ONCE165_KEEP"/
exit $R
