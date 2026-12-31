#!/bin/sh
# 1.6.1 (docs/plan-1.6.1.md Part 18): Native's sign-in and lock screen with a security key (rudolf-native.c sn_key_step), on
# a virtual screen (Xvfb) with the stand-in rudolfd (fixtures/native_rd.py) answering as rudolfd-fido.inc does when the
# account has keys ($D/fidokey): the password, then 401 "need":"key"; rudolf-native says to touch the key and asks again
# with "k" at once (the password kept, not typed again); a wrong key ($D/fidotouch not "ok"): the reason shown, still the
# sign-in screen; Enter asks again with the key; the right key: signed in. The same at the lock screen.
# (2026-11-29: this flaked on a docs-only commit -- the password was typed into a field that did not have the focus yet, the
# app answered "The user name or password is incorrect.", the stand-in was never asked for a key, and reading its log then
# printed "cannot open .../fidocalls" sixty times.) Every step now waits on what the screen says it has -- RUDOLF_NATIVE_STATE's
# signfields (the password field, empty and focused) before typing, and the key step's own call and its reason after the
# password -- and never on a fixed pause. A step that does not come says so once, with the screen, the reason it waited for
# and the last lines of the native's log, and stops there rather than run the cases that depend on it.
#   sh nativekey161_t.sh [RUDOLF-NATIVE]   (Xvfb, xdotool, gcc, WebKitGTK's headers, node, python3)
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/nativekey161.XXXXXX); PORT=${NATIVEKEY_PORT:-8614}; DSP=${NATIVEKEY_DSP:-:83}
command -v Xvfb >/dev/null && command -v xdotool >/dev/null || { echo "SKIP: needs Xvfb and xdotool"; exit 0; }
BIN=$1
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -o $BIN $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
fi
# (plain letters: xdotool types a letter that is on no key, the stand-in's "ü", wrong now and then on a busy computer; nativefp163_t.sh has the count)
export ANN_PW=pw-annxyz
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)")
printf '%s\n' '{"s":{"bs":"solid","b1":"#112233","b2":"#000080","tb":"bottom","accent":"#2563eb"},"pins":[],"notes":0,"wallpaper":false}' > $D/settings.json
touch $D/apps-fixed $D/fidokey; echo wrong > $D/fidotouch
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
Xvfb $DSP -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
export DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1
python3 $HERE/fixtures/xkeys.py --hold $DSP   # (the test password's "ü" a key of its own: else xdotool binds it for that keypress only, and a busy runner lost it: "The user name or password is incorrect")
trap 'kill $NP $RDP $XV 2>/dev/null; rm -rf $T' EXIT
(cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state exec $BIN --size=1280x800 --draw=soft --base=http://127.0.0.1:$PORT > $T/native.log 2>&1) & NP=$!
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 700)"; F=$((F+1)); fi; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
# what the stand-in was asked: nothing at all until its first request makes the file (so reading it is silent before that)
calls() { [ -f "$D/fidocalls" ] && tr '\n' ' ' < "$D/fidocalls"; }
# the password field: RUDOLF_NATIVE_STATE's signfields is NAME|LENGTH|FOCUS, so an empty, focused one ends in |0|1
pwfield() { f=$(st signfields); case $f in ?*'|0|1') return 0;; esac; return 1; }
# need TITLE CONDITION "WHAT IT WAITS FOR" [TRIES]: a step's precondition, waited for; if it never comes, one message with
# everything needed to say why, and the cases after it are not run (each would only repeat it)
need() {
	i=0; while [ $i -lt ${4:-80} ]; do eval "$2" && return 0; timeout 0.25 tail -f /dev/null; i=$((i+1)); done
	echo "FAIL $1"
	echo "  it never came: $3"
	echo "  the screen:    signin=$(st signin) user=$(st user) locked=$(st locked)"
	echo "  its fields:    $(st signfields)"
	echo "  it says:       $(st signmsg)"
	echo "  the stand-in:  $(calls)-"
	echo "  the native's last lines:"
	tail -12 $T/native.log 2>/dev/null | sed 's/^/    /'
	exit 1
}
need "0. the sign-in screen" '[ "$(st signin)" = 1 ]' "the sign-in screen" 160
ok "0. the sign-in screen" 1
need "0b. the password field, ready to type into" 'pwfield' "the password field, empty and focused (signfields NAME|0|1)" 80
LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return
need "1. the key asked with the password kept" 'calls | grep -q "k"' "the key step (the stand-in asked with k)" 120
need "1. the wrong key's reason" 'st signmsg | grep -q "not one of this account"' "the wrong key's reason shown" 80
ok "1. the password right, \"need\":\"key\": asked again with the key at once (the password kept), a wrong key: its reason shown, still the sign-in screen" \
   "$([ "$(calls)" = "p k " ] && [ "$(st signin)" = 1 ] && [ "$(st user)" = - ] && st signmsg | grep -q "not one of this account" && echo 1)" "$(calls) | $(st signmsg) | $(st signin) $(st user)"
echo ok > $D/fidotouch; xdotool key Return
need "2. signed in with the right key" '[ "$(st user)" = Ann ] && [ "$(st signin)" = 0 ]' "the session, signed in" 120
ok "2. Enter: asked again with the key (not the password typed again): the right key, signed in" "$([ "$(st user)" = Ann ] && [ "$(calls)" = "p k k " ] && echo 1)" "$(calls) | $(head -4 $D/state)"
xdotool key super+l
need "3. the lock screen" '[ "$(st locked)" = 1 ]' "the lock screen" 40
: > $D/fidocalls
need "3. its password field, ready" 'pwfield' "the lock screen's password field, empty and focused" 60
LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return
need "3. unlocked" '[ "$(st locked)" = 0 ]' "the lock screen to unlock" 60
ok "3. the lock screen: the password, then the key (asked at once): unlocked" "$([ "$(st locked)" = 0 ] && [ "$(calls)" = "p k " ] && echo 1)" "$(calls) | locked $(st locked) | $(st signmsg)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
