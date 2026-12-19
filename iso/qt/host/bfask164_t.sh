#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 20, item 7's page): on the native desktop the shell asks "Accept “NAME” (SIZE) from DEVICE?" itself, as the
# page's box (btfiles64.js btfAsk; Bluetooth's pairing question's place and look), above every window and only once someone is signed in and
# the screen is unlocked, without taking the keyboard's focus; it looks at GET bt/files when rudolfd's btfile event says so, after a sign-in
# or an unlock, and every 3 s while the box is up; Accept and Don't accept answer (POST bt/files/answer?id=&ok=1|0); rudolfd's 409 (too late)
# is said in the box, which OK closes.
# rudolf-native on a virtual screen (Xvfb) with the stand-in rudolfd (fixtures/native_rd.py, DIR/btfiles: fixtures/btfiles_rd.py, which
# answers as rudolfd-btfiles.inc does; DIR/next-events).
# Needs Xvfb, xdotool, ImageMagick, node, python3, gcc and WebKitGTK's headers.
#   sh bfask164_t.sh [RUDOLF-NATIVE]
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/bfask164.XXXXXX); PORT=${BFASK_PORT:-8649}; DSP=${BFASK_DSP:-:89}
command -v Xvfb >/dev/null && command -v xdotool >/dev/null && command -v convert >/dev/null || { echo "SKIP: needs Xvfb, xdotool and ImageMagick"; exit 0; }
BIN=$1
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -o $BIN $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	grep -q warning $T/cc && { cat $T/cc; echo "FAIL build warnings"; exit 1; }
fi
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)")
touch $D/apps-fixed $D/btfiles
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
keep() { [ -n "$BFASK_SHOTS" ] && shot && cp $T/s.png "$BFASK_SHOTS/$1.png"; return 0; }   # (BFASK_SHOTS=DIR: the screen kept at each step, to look at)
put() { printf '%s' "$2" > $D/$1.t && mv $D/$1.t $D/$1; }
tset() { curl -s -H 'X-Rudolf-Token: tok59native' --data-binary "$1" http://127.0.0.1:$PORT/api/test/btfiles >/dev/null; }
calls() { grep -c "$1" $D/calls 2>/dev/null; }
ev() { put next-events "$1"; }
btn() { grep "^bfaskbtn $1 " $D/state | head -1 | cut -d' ' -f3-; }   # (a button's middle on the screen, as the shell laid it out)
w8 '[ "$(st signin)" = 1 ]' 120
# ---- at the sign-in screen: a file offered is not asked about over it
w8 pwfield 80 || { echo "FAIL the password field never came ready"; exit 1; }
tset '{"offer":{"id":"0000a001","name":"Evil <b>Corp</b> & Co.jpg","size":2400000,"device":"Ann’s Phone"}}'
ev 'btfile {"id":"0000a001","dir":"in","state":"asking"}'; timeout 3 tail -f /dev/null
ok "1. a file offered while no one is signed in: not asked over the sign-in screen" "$([ "$(st bfask)" = - ] && echo 1)" "$(st bfask)"
LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return; w8 '[ "$(st user)" = Ann ] && [ "$(st signin)" = 0 ]' 120
# ---- signed in: asked
w8 '[ "$(st bfask)" = 0000a001 ]' 20; timeout 1 tail -f /dev/null; B=$(st bfaskbox); shot; keep bfq
ok "2. signed in: the shell asks (GET bt/files), at the bottom right above the taskbar (16 px from the edge, 64 from the bottom, as Bluetooth's)" "$([ "$(st bfask)" = 0000a001 ] && grep -q 'GET bt/files$' $D/calls && echo "$B" | awk '{exit !($1+$3 >= 1260 && $1+$3 <= 1268 && $2+$4 >= 730 && $2+$4 <= 740)}' && echo 1)" "$(st bfask) / $B"
ok "3. ...in the page's words, the name as text: Accept “Evil <b>Corp</b> & Co.jpg” (2.29 MB) from Ann’s Phone?" "$([ "$(st bfasktext)" = 'Accept “Evil <b>Corp</b> & Co.jpg” (2.29 MB) from Ann’s Phone?' ] && ! grep -qi 'markup\|critical' $T/native.log && echo 1)" "$(st bfasktext) $(grep -i 'markup\|critical' $T/native.log | head -2)"
ok "4. ...without taking the keyboard's focus" "$([ "$(xdotool getwindowfocus getwindowname 2>/dev/null)" != 'A file by Bluetooth' ] && echo 1)" "$(xdotool getwindowfocus getwindowname 2>/dev/null)"
set -- $B
ok "5. ...white, as the page's box" "$(close "$(px $(($1 + 6)) $(($2 + $4 / 2)))" "255 255 255" 6 && echo 1)" "$(px $(($1 + 6)) $(($2 + $4 / 2)))"
xdotool key Return; timeout 1 tail -f /dev/null
ok "6. a key typed (Enter) never answers it" "$([ "$(st bfask)" = 0000a001 ] && ! grep -q 'POST bt/files/answer' $D/calls && echo 1)" "$(st bfask)"
Y=$(btn yes); xdotool mousemove $Y click 1; w8 'grep -q "POST bt/files/answer?id=0000a001&ok=1" $D/calls' 20
ok "7. Accept (the right-hand button): bt/files/answer?id=0000a001&ok=1, the question gone" "$(set -- $Y; [ "$1" -gt $(( $(echo $B | cut -d' ' -f1) + $(echo $B | cut -d' ' -f3) / 2 )) ] && w8 '[ "$(st bfask)" = - ]' 12 && echo 1)" "$(grep 'bt/files' $D/calls | tail -3) / $(st bfask) / box $B, Accept at $Y"
# ---- another, Don't accept
tset '{"offer":{"id":"0000a002","name":"b.txt","size":10,"device":"Pixel 8"}}'; ev 'btfile {"id":"0000a002","dir":"in","state":"asking"}'
w8 '[ "$(st bfask)" = 0000a002 ]' 20; s1=$(st bfask); timeout 1 tail -f /dev/null; NO=$(btn no); xdotool mousemove $NO click 1; w8 'grep -q "POST bt/files/answer?id=0000a002&ok=0" $D/calls' 20
ok "8. rudolfd's btfile event: asked at once; Don't accept: bt/files/answer?id=0000a002&ok=0, gone" "$([ "$s1" = 0000a002 ] && grep -q 'POST bt/files/answer?id=0000a002&ok=0' $D/calls && w8 '[ "$(st bfask)" = - ]' 12 && echo 1)" "$s1 / $(grep 'bt/files' $D/calls | tail -3)"
# ---- too late: rudolfd's 409 said in the box, OK closes it
tset '{"offer":{"id":"0000a003","name":"c.txt","size":10,"device":"Pixel 8"}}'; ev 'btfile {"id":"0000a003","dir":"in","state":"asking"}'
w8 '[ "$(st bfask)" = 0000a003 ]' 20; tset '{"set":{"0000a003":{"state":"active"}}}'; Y=$(btn yes); xdotool mousemove $Y click 1; w8 '[ "$(st bfask)" = said ]' 20; keep bflate
ok "9. answered too late: rudolfd's 409 said in the box (\"It was already answered, or has run out of time.\")" "$([ "$(st bfask)" = said ] && [ "$(st bfasktext)" = 'It was already answered, or has run out of time.' ] && echo 1)" "$(st bfask) / $(st bfasktext)"
timeout 4 tail -f /dev/null; s2=$(st bfask); OK=$(btn ok); xdotool mousemove $OK click 1; w8 '[ "$(st bfask)" = - ]' 12
ok "10. ...kept until OK (not taken away by the next look), then gone" "$([ "$s2" = said ] && [ "$(st bfask)" = - ] && echo 1)" "$s2 / $(st bfask)"
# ---- answered elsewhere (the transfers' window), or run out of time: no event needed, gone at the next look
tset '{"offer":{"id":"0000a004","name":"d.txt","size":10,"device":"Pixel 8"}}'; ev 'btfile {"id":"0000a004","dir":"in","state":"asking"}'
w8 '[ "$(st bfask)" = 0000a004 ]' 20; s1=$(st bfask); tset '{"set":{"0000a004":{"state":"refused"}}}'; w8 '[ "$(st bfask)" = - ]' 24
ok "11. one run out of time (45 s): the question goes by itself" "$([ "$s1" = 0000a004 ] && [ "$(st bfask)" = - ] && echo 1)" "$s1 $(st bfask)"
g0=$(calls 'GET bt/files$'); timeout 6 tail -f /dev/null; g1=$(calls 'GET bt/files$')
ok "12. ...and with no question up, GET bt/files is not asked again and again" "$([ "$g1" = "$g0" ] && echo 1)" "$g0 -> $g1"
# ---- locked: hidden under the lock screen, asked again after the unlock
tset '{"offer":{"id":"0000a005","name":"e.txt","size":10,"device":"Pixel 8"}}'; ev 'btfile {"id":"0000a005","dir":"in","state":"asking"}'; w8 '[ "$(st bfask)" = 0000a005 ]' 20
xdotool key super+l; w8 '[ "$(st locked)" = 1 ]' 40; w8 '[ "$(st bfask)" = - ]' 12
ok "13. the screen locked: the question is not shown over the lock screen" "$([ "$(st locked)" = 1 ] && [ "$(st bfask)" = - ] && echo 1)" "$(st locked) $(st bfask)"
w8 pwfield 80; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return; w8 '[ "$(st locked)" = 0 ]' 120; w8 '[ "$(st bfask)" = 0000a005 ]' 20
ok "14. ...unlocked: asked again" "$([ "$(st bfask)" = 0000a005 ] && echo 1)" "$(st bfask)"
ok "15. the shell's requests are rudolfd-btfiles.inc's: GET bt/files, POST bt/files/answer?id=&ok=" "$(grep -q '^ \*   GET  bt/files ' $HERE/../../sys/rudolfd-btfiles.inc && grep -q 'POST bt/files/answer?id=ID&ok=1|0' $HERE/../../sys/rudolfd-btfiles.inc && echo 1)"
kill $NP 2>/dev/null
echo "$((N-F))/$N passed"; [ $F = 0 ]
