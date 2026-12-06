#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 3, PR 6's known difference, closed): on the native desktop, remote access's question and marker
# (remote50.js rmAsk, rmBar) and Bluetooth's pairing question (bt51.js btAskBox) are the shell's own, above every window, as the
# development link's are; the pages of one app no longer ask them (before, they came up inside whichever window was open, or in
# none, and someone connected unattended had no marker at all). rudolf-native on a virtual screen (Xvfb) with the stand-in rudolfd
# (fixtures/native_rd.py: DIR/remote.json, DIR/btask.json); what is shown from rudolf-native's own account (RUDOLF_NATIVE_STATE),
# colours from screenshots. Needs Xvfb, xdotool, ImageMagick, node, python3, gcc and WebKitGTK's headers.
#   sh nprompts163_t.sh [RUDOLF-NATIVE]
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/nprompts163.XXXXXX); PORT=${NPROMPTS_PORT:-8612}; DSP=${NPROMPTS_DSP:-:86}
command -v Xvfb >/dev/null && command -v xdotool >/dev/null && command -v convert >/dev/null || { echo "SKIP: needs Xvfb, xdotool and ImageMagick"; exit 0; }
BIN=$1
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -o $BIN $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	grep -q warning $T/cc && { cat $T/cc; echo "FAIL build warnings"; exit 1; }
fi
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)")
touch $D/apps-fixed
printf '%s\n' '{"s":{"bs":"solid","b1":"#112233","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd"},"pins":["notepad"],"notes":0,"wallpaper":false}' > $D/settings.json
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
Xvfb $DSP -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
export DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1
trap 'kill $NP $RDP $XV 2>/dev/null; rm -rf $T' EXIT
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; timeout 0.25 tail -f /dev/null; i=$((i+1)); done; return 1; }
w8 'xdpyinfo >/dev/null 2>&1 || xdotool getmouselocation >/dev/null 2>&1' 40
python3 $HERE/fixtures/xkeys.py --hold $DSP
(cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state exec $BIN --size=1280x800 --draw=soft --base=http://127.0.0.1:$PORT > $T/native.log 2>&1) & NP=$!
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
pwfield() { f=$(st signfields); case $f in ?*'|0|1') return 0;; esac; return 1; }
shot() { import -window root $T/s.png 2>/dev/null; }
px() { convert $T/s.png -format "%[fx:int(255*p{$1,$2}.r)] %[fx:int(255*p{$1,$2}.g)] %[fx:int(255*p{$1,$2}.b)]" info:; }
close() { echo "$1|$2" | awk -F'|' -v t=${3:-8} '{split($1,x," ");split($2,y," ");for(i=1;i<=3;i++){d=x[i]-y[i];if(d<0)d=-d;if(d>t)exit 1}}'; }
keep() { [ -n "$NPROMPTS_SHOTS" ] && shot && cp $T/s.png "$NPROMPTS_SHOTS/$1.png"; return 0; }   # (NPROMPTS_SHOTS=DIR: the screen kept at each step, to look at)
put() { printf '%s' "$2" > $D/$1.t && mv $D/$1.t $D/$1; }
calls() { grep -c "$1" $D/calls 2>/dev/null; }
w8 '[ "$(st signin)" = 1 ]' 120
# ---- Bluetooth at the sign-in screen: the desktop's question, after sign-in (as the page's box, under its sign-in screen)
put btask.json '{"t":1764063600,"kind":"confirm","name":"Phone","code":"482913"}'
w8 pwfield 80 || { echo "FAIL the password field never came ready"; exit 1; }
timeout 3 tail -f /dev/null
ok "1. a pairing question while no one is signed in: not shown over the sign-in screen" "$([ "$(st btask)" = - ] && echo 1)" "$(st btask)"
LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return; w8 '[ "$(st user)" = Ann ] && [ "$(st signin)" = 0 ]' 120
# ---- Bluetooth's pairing question
w8 '[ "$(st btask)" = confirm ]' 20; B=$(st btaskbox)
ok "2. signed in: the phone's pairing question, by the shell, at the bottom right above the taskbar (as the page's box: 16 px from the edge, 64 from the bottom)" "$([ "$(st btask)" = confirm ] && echo "$B" | awk '{exit !($1+$3 >= 1260 && $1+$3 <= 1268 && $2+$4 >= 730 && $2+$4 <= 740)}' && echo 1)" "$(st btask) / $B"
ok "3. ...without taking the keyboard's focus" "$([ "$(xdotool getwindowfocus getwindowname 2>/dev/null)" != 'Bluetooth pairing' ] && echo 1)" "$(xdotool getwindowfocus getwindowname 2>/dev/null)"
keep btq; set -- $B; xdotool mousemove $(($1 + $3 - 50)) $(($2 + $4 - 28)) click 1; w8 'grep -q "POST bt/answer?ok=1" $D/calls' 20
ok "4. Yes, pair: bt/answer?ok=1, the question gone" "$(grep -q 'POST bt/answer?ok=1' $D/calls && w8 '[ "$(st btask)" = - ]' 12 && echo 1)" "$(grep 'bt/' $D/calls | tail -3) / $(st btask)"
put btask.json '{"t":1764063700,"kind":"keyboard","name":"K3","code":"0417"}'; w8 '[ "$(st btask)" = keyboard ]' 20; k1=$(st btask)
rm -f $D/btask.json; w8 '[ "$(st btask)" = - ]' 20
ok "5. a keyboard's code to type: shown (no buttons), gone when the pairing agent's question is" "$([ "$k1" = keyboard ] && [ "$(st btask)" = - ] && echo 1)" "$k1 $(st btask)"
# ---- remote access's question
NOW=$(date +%s)
put remote.json '{"ok":true,"on":true,"session":null,"pending":{"id":"0123456789abcdef","user":"Bob <b>&","from":"192.168.1.20","time":'$NOW'}}'
w8 '[ "$(st rmask)" = 0123456789abcdef ]' 20; timeout 0.5 tail -f /dev/null; keep rmask
ok "6. a remote connection asked for: the shell asks, above everything, Refuse first (the name shown as text: \"Bob <b>&\")" "$([ "$(st rmask)" = 0123456789abcdef ] && [ "$(xdotool getwindowfocus getwindowname 2>/dev/null)" = 'Remote connection' ] && ! grep -qi 'markup\|critical' $T/native.log && echo 1)" "$(st rmask) $(xdotool getwindowfocus getwindowname 2>/dev/null) $(grep -i 'markup\|critical' $T/native.log | head -2)"
xdotool key Return; w8 'grep -q "POST remote/answer?id=0123456789abcdef&allow=0" $D/calls' 20
ok "7. Enter refuses (remote/answer?allow=0), the question gone" "$(grep -q 'POST remote/answer?id=0123456789abcdef&allow=0' $D/calls && w8 '[ "$(st rmask)" = - ]' 12 && echo 1)" "$(grep remote/ $D/calls | tail -2)"
put remote.json '{"ok":true,"on":true,"session":null,"pending":{"id":"fedcba9876543210","user":"Bob","from":"192.168.1.20","time":'$(date +%s)'}}'
w8 '[ "$(st rmask)" = fedcba9876543210 ]' 20; xdotool key Tab Return; w8 'grep -q "POST remote/answer?id=fedcba9876543210&allow=1" $D/calls' 20
ok "8. Allow: remote/answer?allow=1" "$(grep -q 'POST remote/answer?id=fedcba9876543210&allow=1' $D/calls && echo 1)" "$(grep remote/ $D/calls | tail -2)"
put remote.json '{"ok":true,"on":true,"session":null,"pending":{"id":"00000000000000aa","user":"Bob","from":"192.168.1.20","time":'$(( $(date +%s) - 57 ))'}}'
w8 '[ "$(st rmask)" = 00000000000000aa ]' 20; a1=$(st rmask); w8 '[ "$(st rmask)" = - ]' 30
ok "9. not answered in its minute: the question goes by itself, nothing answered (rudolf-remote refuses it)" "$([ "$a1" = 00000000000000aa ] && [ "$(st rmask)" = - ] && ! grep -q 'answer?id=00000000000000aa' $D/calls && echo 1)" "$a1 $(st rmask)"
put remote.json '{"ok":true,"on":true,"pending":{"id":"bad id","user":"x","from":"y","time":'$(date +%s)'},"session":null}'; timeout 3 tail -f /dev/null
ok "10. a question whose id is not rudolfd's 16 hex digits: never asked" "$([ "$(st rmask)" = - ] && echo 1)" "$(st rmask)"
# ---- the marker while someone is connected
put remote.json '{"ok":true,"on":true,"pending":null,"session":{"user":"Bob","from":"192.168.1.20","since":'$(( $(date +%s) - 300 ))',"unattended":true}}'
w8 '[ "$(st rmbar)" != - ] && [ -n "$(st rmbar)" ]' 20; R=$(st rmbar); B=$(st rmbarbox); timeout 1 tail -f /dev/null; shot; keep rmbar; set -- $B
ok "11. someone connected unattended: the red marker at the top in the middle, who, from where, since when, \"unattended access\"" "$(echo "$R" | grep -q '^🖥️ Bob is connected from 192.168.1.20 (5 minutes) · unattended access$' && [ $(( $1 + $3 / 2 )) -ge 636 ] && [ $(( $1 + $3 / 2 )) -le 644 ] && [ "$2" = 0 ] && close "$(px $(($1 + 4)) $(($2 + 4)))" "185 28 28" 6 && echo 1)" "$R / $B / $(px $(($1 + 4)) $(($2 + 4)))"
xdotool mousemove $(($1 + $3 - 30)) $(($2 + $4 / 2)) click 1; w8 'grep -q "POST remote/end" $D/calls' 20
ok "12. End: remote/end, the marker gone" "$(grep -q 'POST remote/end' $D/calls && w8 '[ "$(st rmbar)" = - ]' 12 && echo 1)" "$(st rmbar)"
put remote.json '{"ok":true,"on":false,"pending":null,"session":null}'; timeout 4 tail -f /dev/null; c0=$(calls 'GET remote$'); timeout 12 tail -f /dev/null; c1=$(calls 'GET remote$')
ok "13. remote access off: asked every 4 s, not every 2 s" "$([ $((c1 - c0)) -le 4 ] && echo 1)" "$c0 -> $c1"
# ---- the pages of one app no longer ask them (the shell does)
ok "14. remote50.js and bt51.js: a page of one app (ONEAPP) never shows the question or the marker" "$(grep -q "if(rmOne()){rmBar(null)" $HERE/../../../desktop/remote50.js && grep -q "async function btAsk(){if(typeof ONEAPP!='undefined'&&ONEAPP)return;" $HERE/../../../desktop/bt51.js && echo 1)"
ok "15. native Settings no longer asks the pairing question itself (the shell does, wherever you are)" "$(! grep -q '/api/bt/ask' $HERE/../../sys/apps/settings_bt.c && echo 1)"
kill $NP 2>/dev/null
echo "$((N-F))/$N passed"; [ $F = 0 ]
