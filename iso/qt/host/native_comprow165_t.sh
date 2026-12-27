#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11, item 4, step 3): "Use the desktop's compositor" in Settings › Display Properties, before there is a
# compositor. This tree's rudolf-settings (COMP_CORE 1: the row shown, the compositor off until an account turns it on) opened by this
# tree's rudolf-native with the tests' stand-in compositor (fixtures/compstand.inc), pressed with the mouse. The stand-in rudolfd gives the
# shell the settings rudolfd's own list names (iso/sys/rudolfd-desktop.inc) from the copy Settings saved, so the whole way is tested:
# the box, the account's setting, rudolfd, the desktop. Then the build as it ships (COMP_CORE 0): no row, no word of it.
#   sh native_comprow165_t.sh       COMPSW_SHOTS=DIR keeps pictures; COMPSW_UNTIL=3 or 7 stops after check 3 or 7b (comprow165_out.sh).   Port 8654, display :94.
# Needs Xvfb, xdotool, imagemagick, node, python3, gcc, WebKitGTK's headers and libxcomposite-, libxdamage-, libxfixes-dev. GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/ncomprow165.XXXXXX) || exit 1; PORT=${COMPSW_PORT:-8654}; DSP=${COMPSW_DSP:-:94}; NP=; RDP=; XV=; SP=; SHOTS=${COMPSW_SHOTS:-$T/shots}; mkdir -p $SHOTS
trap 'kill $SP $NP $RDP $XV 2>/dev/null; rm -rf "${T:?}"' EXIT
SYS=${COMPSW_SYS:-$HERE/../../sys}; F="$(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm"; CC="gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations"
R=0; N=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; R=1; fi; }
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; timeout 0.25 tail -f /dev/null; i=$((i+1)); done; return 1; }
P1="-DCOMP_CMDLINE=\"$T/cmdline\""; P2="-DCOMP_OFFFILE=\"$T/nocomp\""; P3="-DCOMP_BOOTID=\"$T/startid\""
mkdir -p $T/apps; $CC -DCOMP_CORE=1 "-DCOMP_STANDIN=\"$HERE/fixtures/compstand.inc\"" "$P1" "$P2" "$P3" -o $T/rudolf-native $SYS/rudolf-native.c $F -lXcomposite -lXdamage -lXfixes -lXrender -lXext 2>$T/cc || { cat $T/cc; echo "FAIL build rudolf-native"; exit 1; }
RUI_WERROR=1 sh $SYS/ui/build.sh $T/ui $T/apps/rudolf-settings settings -DCOMP_CORE=1 "$P1" "$P2" "$P3" >$T/cc 2>&1 || { tail -20 $T/cc; echo "FAIL build rudolf-settings"; exit 1; }
core=$(sed -n 's/^#define COMP_CORE \([0-9]\).*/\1/p' $SYS/compswitch.h)
RUI_WERROR=1 sh $SYS/ui/build.sh $T/ui $T/ships settings >$T/cc 2>&1 || { tail -20 $T/cc; echo "FAIL build rudolf-settings as it ships"; exit 1; }

D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); ID=$(node -e "console.log(require('$D/keys.json').Ann.id)"); touch $D/apps-fixed $D/health-on $D/settings-from-ls; echo start-1 > $T/startid; echo quiet > $T/cmdline
echo '{"s":{},"pins":["notepad","settings"],"notes":0,"wallpaper":false}' > $D/settings.json; echo '{"ok":true,"choice":"native","now":"native"}' > $D/engine.json
# set LANG: the account's settings as they were saved, without the row's; saved: what the copy has now
set_() { python3 -I -c "
import json,sys; m={'bs':'solid','b1':'#224466','b2':'#000080','tb':'bottom','accent':'#2563eb','h24':True,'df':'ymd','dm':'light','wpname':'Pagoda','scale':100,'lang':sys.argv[3]}
p=sys.argv[1]+'/lsfile.json'
try: o=json.load(open(p))
except OSError: o={'gen':0,'data':{}}
o['gen']+=1; o['data']['bd95set:'+sys.argv[2]]=o['data']['bd95set']=json.dumps(m); json.dump(o,open(p+'.n','w'))" $D $ID ${1:-en}; mv $D/lsfile.json.n $D/lsfile.json; }; set_
saved() { python3 -I -c "import json,sys; m=json.loads(json.load(open(sys.argv[1]+'/lsfile.json'))['data']['bd95set:'+sys.argv[2]]); print(json.dumps(m.get('compos')), m.get('wpname'), m.get('b1'), m.get('h24'))" $D $ID; }
python3 -c "import socket,sys; s=socket.socket(); sys.exit(s.connect_ex(('127.0.0.1',$PORT)) == 0)" || { echo "FAIL port $PORT is taken (another run of this test?): COMPSW_PORT=N"; exit 1; }
RD_DESKTOP_INC=$SYS/rudolfd-desktop.inc python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
Xvfb $DSP -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
export DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1; w8 'xdotool getmouselocation >/dev/null 2>&1' 40; python3 $HERE/fixtures/xkeys.py --hold $DSP
SF=$T/sstate; SENV="RUDOLF_SET_WWW=$HERE/../../www RUDOLF_SET_NOSOUND=1 RUDOLF_SET_STATE=$SF"
go() { (cd $D && exec env HOME=$D $SENV RUDOLF_NATIVE_APPS_DIR=$T/apps RUDOLF_NATIVE_STATE=$D/state $T/rudolf-native --size=1280x800 --draw=soft --base=http://127.0.0.1:$PORT >> $T/native.log 2>&1) & NP=$!; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }; tell() { echo $1 > $D/compstand; }
px() { import -silent -window root -crop 1x1+$1+$2 -depth 8 rgb:- | od -An -tx1 | tr -d ' \n'; }; mark() { [ "$(px 5 5)" = 00c853 ]; }
shot() { import -silent -window root $SHOTS/$1.png; }
rect() { awk -v n="$1" '$1=="rect"&&$2==n{print int($3+(n=="compos"?9:$5/2)), int($4+$6/2); exit}' $SF 2>/dev/null; }
said() { grep '^act compos: ' $SF 2>/dev/null | tail -1 | cut -d' ' -f3-; }
click() { xy=$(rect $1); [ -n "$xy" ] || return 0; xdotool mousemove $xy; timeout 0.2 tail -f /dev/null; xdotool click 1; }
# (Settings opened as a person opens it, and Display Properties chosen at its side)
settings() { unlink $SF 2>/dev/null; xdotool key super+i; w8 '[ -n "$(rect side-disp)" ]' 100; timeout 1 tail -f /dev/null; click side-disp; w8 'grep -q "^page disp" $SF && [ -n "$(rect compos)" ]' 40; timeout 1 tail -f /dev/null; }
away() { for w in $(xdotool search --classname rudolf-settings 2>/dev/null); do xdotool windowclose $w; done; w8 '! xdotool search --classname rudolf-settings >/dev/null 2>&1' 20; }
start() { go; w8 'case $(st signfields) in ?*"|0|1") true;; *) false;; esac || [ "$(st user)" = Ann ]' 160; [ "$(st user)" = Ann ] || { LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return; }; w8 '[ "$(st user)" = Ann ] && grep -q "^hit pin settings" $D/state' 80; timeout 2 tail -f /dev/null; }
restart() { kill $NP; wait $NP 2>/dev/null; unlink $D/state 2>/dev/null; echo $1 > $T/startid; start; }
tell ok; start
ok "1. signed in, nothing chosen: this build's default, off" "$([ "$(st compositor)" = "0 setting" ] && ! mark && echo 1)" "$(st compositor) $(tail -3 $T/native.log)"
settings; shot off; ok "2. Display Properties has the row" "$([ -n "$(rect compos)" ] && [ -z "$(rect composagain)" ] && echo 1)" "$(grep '^rect\|^page' $SF | head -40)"
click compos; w8 '[ "$(st compositor)" = "1 ok" ]' 60; ok "3. ticked: the desktop starts it, with no restart (box, copy, rudolfd's list, desktop)" "$([ "$(st compositor)" = "1 ok" ] && mark && echo 1)" "$(st compositor) $(saved) $(said)"
[ "$COMPSW_UNTIL" = 3 ] && exit $R
w8 '[ "$(said)" = "It is on." ]' 30; shot on; ok "4. ...and Settings says so: starting, then on" "$([ "$(said)" = "It is on." ] && grep -q '^act compos: It is starting' $SF && echo 1)" "$(grep '^act compos' $SF)"
ok "5. ...the account's other settings are as they were" "$([ "$(saved)" = "true Pagoda #224466 True" ] && echo 1)" "$(saved)"
a=$(grep -c '^act compos' $SF); timeout 5 tail -f /dev/null; ok "6. ...and once it is settled Settings does not look again" "$([ "$(grep -c '^act compos' $SF)" = "$a" ] && echo 1)" "$a $(grep -c '^act compos' $SF)"
click compos; w8 '[ "$(st compositor)" = "0 setting" ]' 40; timeout 0.7 tail -f /dev/null; ok "7. unticked: off at once, no failure counted" "$(! mark && [ "$(st compositor)" = "0 setting" ] && [ "$(saved | cut -d' ' -f1)" = false ] && said | grep -q '^It is off: no fading' && ! grep -q ' o ' $D/.rudolf-comp && echo 1)" "$(st compositor) $(saved) $(said) $(cat $D/.rudolf-comp)"
click reset; w8 'grep -q "^rect dialog" $SF' 20; xdotool key Return; w8 '[ "$(saved | cut -d" " -f1)" = null ]' 20; w8 '[ -n "$(rect compos)" ]' 20; timeout 1 tail -f /dev/null
ok "7b. Reset to defaults: not chosen again, and the page is still there" "$([ "$(saved | cut -d' ' -f1)" = null ] && grep -q '^page disp' $SF && [ "$(st compositor)" = "0 setting" ] && echo 1)" "$(saved) $(st compositor) $(grep '^act' $SF | tail -3)"

[ "$COMPSW_UNTIL" = 7 ] && exit $R

# ---- it fails
click compos; w8 '[ "$(st compositor)" = "1 ok" ]' 60; w8 '[ "$(said)" = "It is on." ]' 30; tell crash; xdotool mousemove_relative 40 40; w8 '[ "$(st compositor)" = "0 crash" ]' 40; tell ok; away; settings; shot failed
ok "8. it crashed: Settings says why, when it is tried again, and has Try again; the box stays ticked" "$([ -n "$(rect composagain)" ] && [ "$(saved | cut -d' ' -f1)" = true ] && echo 1)" "$(st compositor) $(said) $(grep '^rect compos' $SF)"
click composagain; w8 '[ "$(st compositor)" = "1 ok" ]' 60; w8 '[ "$(said)" = "It is on." ]' 30; timeout 0.5 tail -f /dev/null; shot again; ok "9. Try again: it starts, with no restart, and the button goes" "$([ "$(st compositor)" = "1 ok" ] && mark && [ "$(said)" = "It is on." ] && [ -z "$(rect composagain)" ] && echo 1)" "$(st compositor) $(said) $(grep '^rect compos' $SF)"
tell hang; xdotool mousemove_relative -- -40 -40; w8 '[ "$(st compositor)" = "0 hang" ]' 60; tell ok; away; restart start-2; restart start-3; settings; click compos; w8 '[ "$(st compositor)" = "0 setting" ]' 40; click compos; w8 '[ "$(st compositor)" = "1 ok" ]' 60
ok "10. two failures in a row, two starts on; unticked and ticked again: tried again too" "$([ "$(st compositor)" = "1 ok" ] && mark && echo 1)" "$(st compositor) $(said) $(cat $D/.rudolf-comp)"
tell refuse; click compos; w8 '[ "$(st compositor)" = "0 setting" ]' 40; click compos; w8 'said | grep -q "^It is not used: another program"' 40; ok "11. refused: said so, no failure" "$(said | grep -q '^It is not used: another program' && [ "$(st compositor)" = "0 refused" ] && [ -z "$(rect composagain)" ] && echo 1)" "$(st compositor) $(said)"
away; kill $NP; wait $NP 2>/dev/null; NP=

# ---- Settings by itself: every state in words, each language (a window of its own; the session is rudolfd's, still signed in)
alone() { unlink $SF 2>/dev/null; env HOME=$D $SENV RUI_BASE=http://127.0.0.1:$PORT NO_AT_BRIDGE=1 LC_ALL=C.UTF-8 ${BIN:-$T/apps/rudolf-settings} ${1:-disp} > $T/set.log 2>&1 & SP=$!; w8 "grep -q '^page ${1:-disp}' $SF 2>/dev/null" 60; timeout 1.2 tail -f /dev/null; }
end() { kill $SP; wait $SP 2>/dev/null; SP=; }
words() { xdotool windowfocus "$(xdotool search --classname rudolf-settings | tail -1)" 2>/dev/null; grep '^act compos' $SF | tail -1; }
for L in en es pt fr de ru zh ja ko; do set_ $L; unlink $D/.rudolf-comp 2>/dev/null; printf 'broken' > $D/.rudolf-comp; alone; click compos; w8 '[ -n "$(said)" ]' 20; click compos; w8 '[ $(grep -c "^act compos: " $SF) -ge 2 ]' 20; shot lang-$L; echo "$L $(said)" >> $T/words; end; done
ok "12. its words in the desktop's nine languages" "$([ "$(cut -d' ' -f2- $T/words | sort -u | wc -l)" = 9 ] && [ $(wc -l < $T/words) = 9 ] && ! sed 1d $T/words | grep -q 'It is' && echo 1)" "$(cat $T/words)"
set_; unlink $D/.rudolf-comp 2>/dev/null; a=$(saved); echo "quiet rudolf.nocomp" > $T/cmdline; alone; click compos; timeout 1 tail -f /dev/null; shot kernel; b=$(saved); end; echo quiet > $T/cmdline; : > $T/nocomp; alone; click compos; timeout 1 tail -f /dev/null; shot rootfile; c=$(saved); end; unlink $T/nocomp
ok "13. the start-up option, or root's file: the box cannot be pressed" "$([ "$a" = "$b" ] && [ "$a" = "$c" ] && echo "$a" | grep -q '^null' && echo 1)" "$a | $b | $c"
alone sys; click search; xdotool type --delay 40 compositor; timeout 1.5 tail -f /dev/null; shot search; xdotool key Return; w8 'grep -q "^page disp" $SF' 30; ok "14. Search in Settings finds it before its page was opened" "$(grep -q '^page disp' $SF && echo 1)" "$(grep '^page\|^act\|^ss\|^rect search' $SF | tail -12)"; end
echo '{"ok":true,"choice":"chromium","now":"chromium"}' > $D/engine.json; alone; ok "15. on the Chromium desktop: no row" "$(grep -q '^page disp' $SF && [ -z "$(rect compos)" ] && echo 1)" "$(grep '^rect compos' $SF)"; end; echo '{"ok":true,"choice":"native","now":"native"}' > $D/engine.json
if [ "$core" = 0 ]; then BIN=$T/ships; alone; ok "16. the build as it ships (COMP_CORE 0): no row, and no word of it in the program" "$(grep -q '^page disp' $SF && [ -z "$(rect compos)" ] && ! grep -aqi 'compositor\|rudolf-comp' $T/ships && echo 1)" "$(grep '^rect compos' $SF) $(grep -aoi '.\{20\}compositor.\{20\}' $T/ships | head -3)"; end
else echo "SKIP 16. COMP_CORE is $core: the row is in this build"; fi
echo "$N checks"; exit $R
