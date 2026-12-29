#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 13, items 1 and 2; built by Claude in Freebuff's place, the owner 2026-12-07): on the native
# desktop the shell asks "A new keyboard was plugged in: allow it?" itself, as the page's box (usbhold64.js usbAskBox; Bluetooth's
# pairing question's place and look), above every window and only once someone is signed in, without taking the keyboard's focus;
# it tells rudolfd it can ask (usb/hold/asker?on=1) at start and at every sign-in and unlock, looks at GET usb/hold when rudolfd's
# usb event says so, and says in one line what the unlock let in (usb {"a":"in","held":true,"name":...} events).
# rudolf-native on a virtual screen (Xvfb) with the stand-in rudolfd (fixtures/native_rd.py: DIR/usbhold.json, DIR/next-events).
# Needs Xvfb, xdotool, ImageMagick, node, python3, gcc and WebKitGTK's headers.
#   sh usbask164_t.sh [RUDOLF-NATIVE]
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/usbask164.XXXXXX); PORT=${USBASK_PORT:-8647}; DSP=${USBASK_DSP:-:87}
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
keep() { [ -n "$USBASK_SHOTS" ] && shot && cp $T/s.png "$USBASK_SHOTS/$1.png"; return 0; }   # (USBASK_SHOTS=DIR: the screen kept at each step, to look at)
put() { printf '%s' "$2" > $D/$1.t && mv $D/$1.t $D/$1; }
calls() { grep -c "$1" $D/calls 2>/dev/null; }
ev() { put next-events "$1"; }
w8 '[ "$(st signin)" = 1 ]' 120
# ---- at the sign-in screen: the shell says it can ask, but asks once someone is signed in (as the page's box, under its sign-in screen)
put usbhold.json '{"dev":"1-7","name":"Evil <b>Corp</b> Keys & Co","id":"1234:5678:X","kind":"Keyboard"}'
w8 pwfield 80 || { echo "FAIL the password field never came ready"; exit 1; }
ev 'usb {"a":"ask","dev":"1-7"}'; timeout 3 tail -f /dev/null
ok "1. at start the shell tells rudolfd it can ask (POST usb/hold/asker?on=1); a question while no one is signed in: not shown over the sign-in screen" "$(grep -q 'POST usb/hold/asker?on=1' $D/calls && [ "$(st usbask)" = - ] && echo 1)" "$(st usbask) / $(grep usb/ $D/calls | tail -3)"
a0=$(calls 'POST usb/hold/asker?on=1')
LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return; w8 '[ "$(st user)" = Ann ] && [ "$(st signin)" = 0 ]' 120
# ---- the question
w8 '[ "$(st usbask)" = 1-7 ]' 20; timeout 1 tail -f /dev/null; B=$(st usbaskbox); shot; keep usbq
ok "2. signed in: said again (asker?on=1), and the keyboard's question by the shell, at the bottom right above the taskbar (16 px from the edge, 64 from the bottom, as Bluetooth's)" "$([ "$(st usbask)" = 1-7 ] && [ $(calls 'POST usb/hold/asker?on=1') -gt $a0 ] && echo "$B" | awk '{exit !($1+$3 >= 1260 && $1+$3 <= 1268 && $2+$4 >= 730 && $2+$4 <= 740)}' && echo 1)" "$(st usbask) / $B / $(calls 'POST usb/hold/asker?on=1') after $a0"
ok "3. ...without taking the keyboard's focus, its name as text (no markup warnings)" "$([ "$(xdotool getwindowfocus getwindowname 2>/dev/null)" != 'New keyboard' ] && ! grep -qi 'markup\|critical' $T/native.log && echo 1)" "$(xdotool getwindowfocus getwindowname 2>/dev/null) $(grep -i 'markup\|critical' $T/native.log | head -2)"
set -- $B
ok "4. ...white, as the page's box (its background and edge)" "$(close "$(px $(($1 + 6)) $(($2 + $4 / 2)))" "255 255 255" 6 && echo 1)" "$(px $(($1 + 6)) $(($2 + $4 / 2)))"
xdotool key Return; timeout 1 tail -f /dev/null
ok "5. a key typed (Enter) never answers it" "$([ "$(st usbask)" = 1-7 ] && ! grep -q 'POST usb/hold/allow\|POST usb/hold/deny' $D/calls && echo 1)" "$(st usbask) $(grep usb/hold/ $D/calls | tail -2)"
btn() { grep "^usbaskbtn $1 " $D/state | head -1 | cut -d' ' -f3-; }   # (a button's middle on the screen, as the shell laid it out)
AL=$(btn allow); xdotool mousemove $AL click 1; w8 'grep -q "POST usb/hold/allow?dev=1-7" $D/calls' 20
ok "6. Allow (the right-hand button): usb/hold/allow?dev=1-7, the question gone" "$(set -- $AL; [ "$1" -gt $(( $(echo $B | cut -d' ' -f1) + $(echo $B | cut -d' ' -f3) / 2 )) ] && grep -q 'POST usb/hold/allow?dev=1-7' $D/calls && w8 '[ "$(st usbask)" = - ]' 12 && echo 1)" "$(grep 'usb/' $D/calls | tail -3) / $(st usbask) / box $B, Allow at $AL"
# ---- another, from rudolfd's event, Don't allow
put usbhold.json '{"dev":"3-1.4","name":"Stick","id":"a:b:","kind":"Keyboard"}'; ev 'usb {"a":"ask","dev":"3-1.4"}'
w8 '[ "$(st usbask)" = 3-1.4 ]' 20; s1=$(st usbask); timeout 1 tail -f /dev/null; B=$(st usbaskbox); set -- $B
DN=$(btn deny); xdotool mousemove $DN click 1; w8 'grep -q "POST usb/hold/deny?dev=3-1.4" $D/calls' 20
ok "7. rudolfd's usb event \"ask\": asked at once; Don't allow (left of Allow): usb/hold/deny?dev=3-1.4, gone" "$([ "$s1" = 3-1.4 ] && grep -q 'POST usb/hold/deny?dev=3-1.4' $D/calls && w8 '[ "$(st usbask)" = - ]' 12 && echo 1)" "$s1 / $(grep 'usb/' $D/calls | tail -3) / $(st usbask) / box $B, Don't allow at $DN"
# ---- unplugged while asked: no event; gone at the next look (every 3 s while up)
put usbhold.json '{"dev":"2-2","name":"Gone soon","id":"c:d:","kind":"Keyboard"}'; ev 'usb {"a":"ask","dev":"2-2"}'
w8 '[ "$(st usbask)" = 2-2 ]' 20; s1=$(st usbask); rm -f $D/usbhold.json; w8 '[ "$(st usbask)" = - ]' 24
ok "8. a keyboard unplugged while asked about: the question goes by itself" "$([ "$s1" = 2-2 ] && [ "$(st usbask)" = - ] && echo 1)" "$s1 $(st usbask)"
g0=$(calls 'GET usb/hold$'); timeout 6 tail -f /dev/null; g1=$(calls 'GET usb/hold$')
ok "9. ...and with no question up, GET usb/hold is not asked again and again" "$([ "$g1" = "$g0" ] && echo 1)" "$g0 -> $g1"
# ---- locked: the question hidden under the lock screen; what the unlock let in, said in one line
put usbhold.json '{"dev":"2-3","name":"Late one","id":"e:f:","kind":"Keyboard"}'; ev 'usb {"a":"ask","dev":"2-3"}'; w8 '[ "$(st usbask)" = 2-3 ]' 20
xdotool key super+l; w8 '[ "$(st locked)" = 1 ]' 40; w8 '[ "$(st usbask)" = - ]' 12
ok "10. the screen locked: the question is not shown over the lock screen" "$([ "$(st locked)" = 1 ] && [ "$(st usbask)" = - ] && echo 1)" "$(st locked) $(st usbask)"
rm -f $D/usbhold.json; a1=$(calls 'POST usb/hold/asker?on=1')
w8 pwfield 80; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return; w8 '[ "$(st locked)" = 0 ]' 120
ev 'usb {"a":"in","held":true,"name":"Maker Stick (USB drive)","dev":"1-1"}
usb {"a":"in","held":true,"name":"Desk Keys (Keyboard)","dev":"1-2"}'
w8 '[ "$(st usbin)" != - ]' 24; timeout 0.5 tail -f /dev/null; keep usbin
ok "11. unlocked: one line says what was let in: \"Plugged in while the screen was locked, now let in: Maker Stick (USB drive), Desk Keys (Keyboard).\"" "$([ "$(st usbin)" = 'Plugged in while the screen was locked, now let in: Maker Stick (USB drive), Desk Keys (Keyboard).' ] && [ "$(grep -c '^toasted [0-9]* -|USB devices$' $D/state)" = 1 ] && echo 1)" "$(st usbin) / $(grep '^toasted' $D/state | tail -3) / $(grep events $D/calls | tail -4)"
ok "12. ...and the unlock says again that the shell can ask" "$([ $(calls 'POST usb/hold/asker?on=1') -gt $a1 ] && echo 1)" "$(calls 'POST usb/hold/asker?on=1') after $a1"
ev 'usb {"a":"in","dev":"1-3"}'; timeout 3 tail -f /dev/null
ok "13. a device let in at once (not held): no line" "$([ "$(grep -c '^toasted [0-9]* -|USB devices$' $D/state)" = 1 ] && echo 1)" "$(grep '^toasted' $D/state | tail -3)"
ok "14. the shell never turns the question off (no asker?on=0)" "$(! grep -q 'asker?on=0' $D/calls && echo 1)"
# ---- 1.6.5 (docs/plan-1.6.5.md Part 20): a USB network adapter, asked about in the same box
put usbhold.json '{"net":true,"dev":"1-4","name":"Turtle <b>x</b>","allowed":"new"}'; ev 'usb {"a":"ask","net":true,"dev":"1-4"}'; w8 '[ "$(st usbask)" = 1-4 ]' 20; timeout 1 tail -f /dev/null; keep usbnet
ok "16. a USB network adapter: the question in the same place" "$([ "$(st usbask)" = 1-4 ] && xdotool search --name '^New network adapter$' >/dev/null && echo 1)" "$(st usbask)"
AL=$(btn allow); xdotool mousemove $AL click 1; w8 '[ "$(st usbask)" = - ]' 12; timeout 5 tail -f /dev/null; ev 'usb {"a":"held","net":true,"dev":"1-4"}'; timeout 2 tail -f /dev/null
ok "17. Use it…: never allowed by the click: its details open (File Explorer's page), where an administrator is asked; the box stays away meanwhile" "$([ "$(st usbask)" = - ] && ! grep -q 'POST net/adapter/allow\|usb/hold/allow?dev=1-4' $D/calls && grep -q '^app explorer .*Network adapter' $D/state && echo 1)" "$(st usbask) $(grep '^app' $D/state)"
ev 'usb {"a":"ask","net":true,"dev":"1-4"}'; w8 '[ "$(st usbask)" = 1-4 ]' 20; DN=$(btn deny); xdotool mousemove $DN click 1; w8 'grep -q "POST net/adapter/deny?dev=1-4" $D/calls' 20
ok "18. plugged in again: asked again; Don't use: net/adapter/deny?dev=1-4" "$(grep -q 'POST net/adapter/deny?dev=1-4' $D/calls && echo 1)" "$(st usbask) $(tail -2 $D/calls)"
ok "15. usbhold puts the name in a held device's event (the line's source)" "$(grep -q 'hf="\\"held\\":true,\\"name\\":' $HERE/../../sys/root/usr/lib/rudolf/usbhold && echo 1)"
kill $NP 2>/dev/null
echo "$((N-F))/$N passed"; [ $F = 0 ]
