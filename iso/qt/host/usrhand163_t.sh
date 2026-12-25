#!/bin/sh
# 1.6.3 (docs/plan-1.6.3.md Part 3, PR 8's known difference, closed): the native Settings' User Settings Apply hands its change to the
# native shell on the socket the shell gave it as it started it (RUI_SHELL_FD, rudolf-ui.c rui_shell_hand), and the page's own Apply
# makes it, unseen, in a page of one action (oneapp59.js usrhand, base_v24.html usrApplyHanded), with every check the page makes:
# nothing is typed twice. Here rudolf-native, on a virtual screen with the stand-in rudolfd (fixtures/native_rd.py) and the real
# desktop page, starts a stand-in rudolf-settings (a small script, as Settings would: one line out, the shell's one line back) when
# Settings is opened from the taskbar; what the page then wrote is read from the stand-in's copy of the page's storage (lsync).
# Needs Xvfb, xdotool, node, python3, gcc and WebKitGTK's headers.   sh usrhand163_t.sh [RUDOLF-NATIVE]
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/usrhand163.XXXXXX); PORT=${USRHAND_PORT:-8614}; DSP=${USRHAND_DSP:-:87}
command -v Xvfb >/dev/null && command -v xdotool >/dev/null || { echo "SKIP: needs Xvfb and xdotool"; exit 0; }
BIN=$1
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -o $BIN $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
	grep -q warning $T/cc && { cat $T/cc; echo "FAIL build warnings"; exit 1; }
fi
D=$T/d; mkdir -p $D $T/apps; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)")
touch $D/apps-fixed $D/lsjs   # (lsjs: the pages send their storage to the stand-in as to rudolfd: its copy is what the native Settings reads)
printf '%s\n' '{"s":{"bs":"solid","b1":"#112233","b2":"#000080","tb":"bottom","accent":"#2563eb","h24":true,"df":"ymd"},"pins":["notepad","settings"],"notes":0,"wallpaper":false}' > $D/settings.json
# the stand-in rudolf-settings: each line of $T/ask handed over in turn, each answer kept in $D/hand.log; the socket's descriptor noted
cat > $T/apps/rudolf-settings <<X
#!/bin/sh
{ echo "fd \${RUI_SHELL_FD:-none}"; [ -S /proc/self/fd/3 ] || [ -e /proc/self/fd/3 ] && echo "fd3 there"; } >> $D/hand.log
[ "\$RUI_SHELL_FD" = 3 ] || exit 0
while IFS= read -r l; do printf '%s\n' "\$l" >&3; case \$l in usrapply\ *) IFS= read -r r <&3; printf 'answer %s\n' "\$r" >> $D/hand.log;; esac; done < $T/ask
echo done >> $D/hand.log
X
chmod 755 $T/apps/rudolf-settings
J() { node -e 'const [op,nn,pr,pdel]=process.argv.slice(1);process.stdout.write("usrapply "+JSON.stringify({op,nn,p1:"",p2:"",cn:"",cp1:"",cp2:"",cr:"user",pr:JSON.parse(pr),pdel:JSON.parse(pdel)}))' "$@"; }
JP() { node -e 'const [op,p]=process.argv.slice(1);process.stdout.write("usrapply "+JSON.stringify({op,nn:"",p1:p,p2:p,cn:"",cp1:"",cp2:"",cr:"user",pr:[],pdel:[]}))' "$@"; }
{ J 'not it' Annie '[]' '[]'; echo
  J "$PW" '' '[[1,"Mallory","admin"]]' '[]'; echo
  J "$PW" '' '[]' '[[0,"Ann"]]'; echo
  J "$PW" Annie '[[1,"Bob","admin"]]' '[]'; echo
  echo 'usrapply alert(1)'
  echo 'something else'
  echo 'usrapply {"op":"x"}'
  # (1.6.5, docs/plan-1.6.5.md Part 9, item 1: a new password handed over is measured by the page too, whatever the native form let through)
  JP "$PW" seven77; echo
  JP "$PW" eight888; echo; } > $T/ask
python3 $HERE/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
Xvfb $DSP -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
export DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1
trap 'kill $NP $RDP $XV 2>/dev/null; [ -n "$USRHAND_KEEP" ] && cp -r $T/. "$USRHAND_KEEP" 2>/dev/null; rm -rf $T' EXIT
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; timeout 0.25 tail -f /dev/null; i=$((i+1)); done; return 1; }
w8 'xdpyinfo >/dev/null 2>&1 || xdotool getmouselocation >/dev/null 2>&1' 40
python3 $HERE/fixtures/xkeys.py --hold $DSP
(cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state RUDOLF_NATIVE_APPS_DIR=$T/apps exec $BIN --size=1280x800 --draw=soft --base=http://127.0.0.1:$PORT > $T/native.log 2>&1) & NP=$!
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
pwfield() { f=$(st signfields); case $f in ?*'|0|1') return 0;; esac; return 1; }
hit() { grep "^hit $1 $2 " $D/state | head -1 | awk '{print $4+int($6/2), $5+int($7/2)}'; }
users() { python3 -I -c "import json,sys;d=json.load(open(sys.argv[1]))['data'];print(' '.join('%s:%s'%(a['n'],a['r']) for a in json.loads(d['bd95user'])['accts']))" $D/lsfile.json 2>/dev/null; }
w8 '[ "$(st signin)" = 1 ]' 120; w8 pwfield 80 || { echo "FAIL the password field never came ready"; exit 1; }
LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return; w8 '[ "$(st user)" = Ann ] && [ "$(st signin)" = 0 ]' 120
w8 'grep -q "^hit pin settings" $D/state' 60; timeout 2 tail -f /dev/null
xdotool mousemove $(hit pin settings) click 1
w8 'grep -q "^done" $D/hand.log' ${USRHAND_WAIT:-240}
A() { grep '^answer ' $D/hand.log | sed -n "${1}p" | cut -d' ' -f2-; }
ok "1. Settings, opened on the native desktop, is given the shell's own socket (RUI_SHELL_FD=3, its descriptor 3)" "$(grep -q '^fd 3$' $D/hand.log && grep -q '^fd3 there$' $D/hand.log && echo 1)" "$(cat $D/hand.log; tail -5 $T/native.log)"
ok "2. a wrong current password: the page's own check, \"The current password is incorrect. Nothing was changed.\"" "$([ "$(A 1)" = '{"ok":false,"m":"The current password is incorrect. Nothing was changed."}' ] && echo 1)" "$(A 1)"
ok "3. an account named that is not the one at that place in the list: nothing changed" "$(A 2 | grep -q '^{"ok":false,"m":"The accounts changed while you were editing them. Nothing was changed' && echo 1)" "$(A 2)"
ok "4. your own account to remove (the form never offers it): nothing changed" "$(A 3 | grep -q '^{"ok":false,"m":"The accounts changed while you were editing them' && echo 1)" "$(A 3)"
ok "5. the right password, a new name and Bob made an administrator: made by the page's own Apply, said as it says it" "$([ "$(A 4)" = '{"ok":true,"m":"Saved. User name is now \"Annie\". Permissions updated."}' ] && echo 1)" "$(A 4)"
ok "6. ...and in the page's storage, in rudolfd's copy before the answer came (what the native Settings reads)" "$([ "$(users)" = 'Annie:admin Bob:admin Old:user Keyed:user' ] && echo 1)" "$(users)"
ok "7. a line that is not JSON: never given to the page (\"Nothing was changed.\"); a line that is not usrapply: no answer; a change the page refuses: said" "$([ "$(A 5)" = '{"ok":false,"m":"Nothing was changed."}' ] && [ "$(A 6)" = '{"ok":false,"m":"The current password is incorrect. Nothing was changed."}' ] && echo 1)" "$(A 5) / $(A 6)"
ok "8. no page of one action left behind (each closed itself after answering), no window shown for it" "$(w8 '[ "$(grep -c "^app do-storgo" $D/state)" = 0 ]' 20 && ! grep '^client ' $D/state | grep -q 'do-storgo' && echo 1)" "$(grep '^app \|^client ' $D/state)"
ok "9. the form's words never in the shell's log nor the stand-in's (the password, the account names asked for)" "$(! grep -q -e "$PW" -e Mallory -e eight888 $T/native.log $T/rd.log $D/calls && echo 1)"
ok "10. the native Settings: its Apply hands the change over (rui_shell_hand), and only a Settings started without the socket opens the page's User Settings to finish" "$(grep -q 'int sent = rui_shell_hand(j->str, hand_done, NULL); explicit_bzero(j->str, j->len)' $HERE/../../sys/apps/settings_usr.c && grep -q 'if (sent) { HANDING = 1;' $HERE/../../sys/apps/settings_usr.c && echo 1)"
ok "11. (1.6.5) a new password of 7 handed over: refused by the page, said; one of 8: made" "$([ "$(A 7)" = '{"ok":false,"m":"Use a password of at least 8 characters."}' ] && [ "$(A 8)" = '{"ok":true,"m":"Saved. Password updated."}' ] && echo 1)" "$(A 7) / $(A 8)"
kill $NP 2>/dev/null
echo "$((N-F))/$N passed"; [ $F = 0 ]
