#!/bin/sh
# 1.6.5 (the owner's Asus, 2026-12-31): "Restart into Windows" at the native desktop's sign-in and lock screens: the power dialog asks for an
# administrator's password itself (rudolf-native.c pa_ask), rudolfd checks it with the entry (bootmenu/once), then the restart. Never without it.
#   sh signwin165_t.sh [RUDOLF-NATIVE]     SIGNWIN165_KEEP=DIR: the pictures kept
# Needs Xvfb, xdotool, node, python3, gcc, ImageMagick and WebKitGTK's headers.        GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/signwin165.XXXXXX); PORT=${SIGNWIN165_PORT:-8673}; DSP=${SIGNWIN165_DSP:-:93}; W=1280; H=800
command -v Xvfb >/dev/null && command -v xdotool >/dev/null && command -v import >/dev/null || { echo "SKIP: needs Xvfb, xdotool and ImageMagick"; exit 0; }
BIN=$1; NP=; RDP=; XV=
trap 'kill $NP $RDP $XV 2>/dev/null; rm -rf $T' EXIT
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -o $BIN $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	grep -q warning $T/cc && { cat $T/cc; echo "FAIL build warnings"; exit 1; }
fi
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); touch $D/apps-fixed
put() { printf '%s' "$2" > $D/$1.t && mv $D/$1.t $D/$1; }
set_s() { put settings.json '{"s":{"bs":"solid","b1":"#112233","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd"},"pins":["notepad","calc","settings"],"notes":2,"wallpaper":false,"sys":{"sson":'${1:-false}',"ssmin":1,"lockss":'${1:-false}',"lockmin":'${2:-0}'}}'; }
set_s; put vol.json '{"volume":70,"muted":false}'; put vpn.json '{"ok":true,"me":{"name":"Ann"},"vpns":[]}'; put airplane 0; put mobile-status.json '{"ok":true,"modems":[]}'
W1='{"ok":true,"uefi":true,"systems":[{"n":"0001","title":"Windows Boot Manager","kind":"windows"}]}'; W0='{"ok":true,"uefi":true,"systems":[]}'; put bootmenu.json "$W1"
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
Xvfb $DSP -screen 0 ${W}x${H}x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
export DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1
nap() { timeout $1 tail -f /dev/null; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; nap 0.05; i=$((i+1)); done; return 1; }   # (in twentieths of a second)
w8 'xdotool getmouselocation >/dev/null 2>&1' 200; python3 $HERE/fixtures/xkeys.py --hold $DSP
(cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state exec $BIN --size=${W}x${H} --draw=soft --base=http://127.0.0.1:$PORT > $T/native.log 2>&1) & NP=$!
R=0; ok() { if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
click() { xdotool mousemove $1 $2 click 1; }
calls() { grep -c "^$1" $D/calls 2>/dev/null; }
pwfield() { case $(st signfields) in ?*'|0|1') return 0;; esac; return 1; }
ab() { grep "^pwraskbtn $1 " $D/state | head -1 | cut -d' ' -f3-; }
ty() { LC_ALL=C.UTF-8 xdotool type --delay 40 "$1"; }
key() { xdotool key $1; nap 0.25; }
rst() { calls 'POST power?action=reboot'; }
openw() { xdotool key XF86PowerOff; w8 '[ "$(st power)" = 1 ]' 100; w8 'st powerrows | grep -q Windows' 100; nap 0.3; click $(grep '^pwrbtn windows ' $D/state | cut -d' ' -f3-); w8 '[ -n "$(st pwrask)" ]' 40; nap 0.3; }
w8 pwfield 800; nap 1; openw; a=$(st pwrask)
ok "1. at the sign-in screen: the administrator's box, the password's field first" "$([ "$a" = '1 0 0 Ann|Restart into Windows: the computer starts Windows Boot Manager once.|' ] && [ "$(st signtop)" != "" ] && echo 1)" "$a / $(st powerrows)"
[ -n "$SIGNWIN165_KEEP" ] && import -window root $SIGNWIN165_KEEP/ask.png
xdotool key Return; w8 'st pwrask | grep -q "Wrong password"' 60; ok "2. no password: refused, no restart" "$(st pwrask | grep -q '^1 0 0 Ann|.*|Wrong password\.$' && [ "$(rst)" = 0 ] && [ ! -e $D/bootnext ] && echo 1)" "$(st pwrask)"
ty wrong; nap 0.3; n=$(st pwrask | cut -d' ' -f3); [ -n "$SIGNWIN165_KEEP" ] && import -window root $SIGNWIN165_KEEP/typed.png; click $(ab 3); w8 'st pwrask | grep -q "^1 0 0 "' 60; nap 0.3
ok "3. a wrong one: said, wiped from the field, no restart, the firmware not asked" "$([ "$n" = 5 ] && st pwrask | grep -q '^1 0 0 .*Wrong password' && [ "$(rst)" = 0 ] && [ ! -e $D/bootnext ] && echo 1)" "$n $(st pwrask)"
ty abc; key Escape; ok "4. Esc: gone, with what was typed" "$([ "$(st power)" = 0 ] && [ -z "$(st pwrask)" ] && echo 1)" "$(st pwrask)"
openw; n=$(st pwrask | cut -d' ' -f3); ok "5. opened again: an empty field" "$([ "$n" = 0 ] && echo 1)" "$n"
key Tab; f=$(st pwrask | cut -c1); xdotool key space; nap 0.4; ok "6. Tab to Cancel, the space bar: closed" "$([ "$f" = 2 ] && [ "$(st power)" = 0 ] && echo 1)" "$f $(st power)"
openw; click $(ab 2); nap 0.4; ok "7. Cancel: closed; nothing was asked but the two wrong ones" "$([ "$(st power)" = 0 ] && [ "$(calls 'POST bootmenu/once')" -le 3 ] && ! grep -q '^POST bootmenu/windows' $D/calls && echo 1)" "$(grep bootmenu $D/calls | sort | uniq -c)"
# signed in: the page's own steps, as before; then locked
w8 pwfield 100; ty "$PW"; xdotool key Return; w8 '[ "$(st user)" = Ann ]' 800; nap 6; xdotool key XF86PowerOff; w8 'st powerrows | grep -q Windows' 100; nap 0.3; click $(grep '^pwrbtn windows ' $D/state | cut -d' ' -f3-); nap 2
ok "8. signed in: the page's own box, as before" "$([ -z "$(st pwrask)" ] && grep -q '^app do-pwr' $D/state && echo 1)" "$(st pwrask) $(grep '^app' $D/state)"
xdotool key Escape; nap 1.5; xdotool key super+l; w8 '[ "$(st locked)" = 1 ]' 200; w8 pwfield 200; nap 0.5; openw; a=$(st pwrask); ok "9. at the lock screen: asked in the dialog too" "$(echo "$a" | grep -q '^1 0 0 Ann|Restart into Windows' && echo 1)" "$a $(st locked)"
put slow.json '{"bootmenu/once":2000}'; p0=$(calls 'POST bootmenu/once'); ty "$PW"; xdotool key Return; nap 0.5; xdotool key Escape; nap 0.2; [ "$(st power)" = 1 ] && click $(ab 2); nap 0.2; [ "$(st power)" = 1 ] && xdotool key Return; b1="$(st power) $(st pwrask | cut -d' ' -f2)"
w8 '[ "$(rst)" = 1 ]' 300
ok "9b. (the review of #1688) Esc, Cancel and Enter while the answer is on its way: never closed as if cancelled with Windows set for the next start all the same; asked once" "$([ "$b1" = '1 1' ] && [ "$(rst)" = 1 ] && [ $(($(calls 'POST bootmenu/once') - p0)) = 1 ] && echo 1)" "$b1, restarts $(rst), $(cat $D/bootnext 2>/dev/null)"
ok "10. the right password: Windows once, then the restart" "$([ "$(cat $D/bootnext)" = n=0001 ] && [ "$(rst)" = 1 ] && [ "$(grep -n 'POST bootmenu/once' $D/calls | tail -1 | cut -d: -f1)" -lt "$(grep -n 'POST power?action=reboot' $D/calls | cut -d: -f1)" ] && echo 1)" "$(cat $D/bootnext) $(grep -E 'bootmenu|power' $D/calls | tail -4)"
ok "11. the password is in no file of the shell's state or log" "$(! grep -qF "$PW" $D/state $T/native.log && echo 1)"
exit $R
