#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 25): the office apps' keys on the native desktop, pressed on an X keyboard (xdotool) in rudolf-native's app
# window (WebKitGTK) under Xvfb: WordPro's Ctrl+U, alignments and line spacing, which WebKit and keys56.js left doing nothing; SpreadsheetPro's
# next sheet and tables (item 9); PresentPro's Find and Replace (item 6), links (7), formatting and Font window (8); and Super+M, which the native shell takes. The keys one by one in Chromium: iso/qt/shell2/offkeys165_t.js.
#   sh offkeys165_t.sh [RUDOLF-NATIVE]      (needs node, Xvfb, xdotool and, without an argument, gcc and WebKitGTK's headers)
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/offkeys165.XXXXXX); PORT=${OFFK_PORT:-8657}; DSP=${OFFK_DSP:-:97}
NP=; XV=; RDP=
trap 'kill $NP $RDP $XV 2>/dev/null; pkill -f "$T/" 2>/dev/null; rm -rf $T' EXIT
trap 'exit 1' INT TERM PIPE HUP
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; timeout 0.25 tail -f /dev/null; i=$((i+1)); done; return 1; }
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
# (plain letters: xdotool types an ü by changing the keyboard's map for a moment)
export ANN_PW=pw-ann-x9
D=$T/d; mkdir -p $D; node $HERE/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)")
printf '%s\n' '{"s":{"bs":"solid","b1":"#112233","tb":"bottom","accent":"#2563eb","h24":true},"pins":["notepad","explorer"],"notes":0,"wallpaper":false}' > $D/settings.json
mkdir -p $T/q/qt/host; cp -r $HERE/fixtures $T/q/qt/host/; cp -r $HERE/../../www $T/q/www; mkdir -p $T/q/sys; cp $HERE/../../sys/rudolfd.c $T/q/sys/
python3 $T/q/qt/host/fixtures/native_rd.py $PORT $D > $T/rd.log 2>&1 & RDP=$!
w8 "curl -s -o /dev/null http://127.0.0.1:$PORT/" 40 || { echo "FAIL the stand-in rudolfd did not start"; exit 1; }
# ---- Native's app window
if ! command -v Xvfb >/dev/null || ! command -v xdotool >/dev/null || ! pkg-config --exists webkit2gtk-4.1 2>/dev/null && [ -z "$1" ]; then
	echo "SKIP Native: needs Xvfb, xdotool and WebKitGTK's headers"; echo "$((N-F))/$N passed"; [ $F = 0 ]; exit; fi
BIN=$1
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -o $BIN $HERE/../../sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
fi
Xvfb $DSP -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
export DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1
mkfifo $T/ev
w8 'xdotool getmouselocation >/dev/null 2>&1' 40
(cd $D && HOME=$D RUDOLF_NATIVE_STATE=$D/state RUDOLF_NATIVE_TEST_EVAL=$T/ev exec $BIN --size=1280x800 --draw=soft --base=http://127.0.0.1:$PORT > $T/native.log 2>&1) & NP=$!
exec 7<>$T/ev
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
# (the password field, empty and focused: RUDOLF_NATIVE_STATE's signfields is NAME|LENGTH|FOCUS, so it ends in |0|1)
pwfield() { f=$(st signfields); case $f in ?*'|0|1') return 0;; esac; return 1; }
waitpw() { w8 pwfield 80 || { echo "FAIL the password field never came ready (signfields: $(st signfields)); nothing was typed"; exit 1; }; }
ev() { : > $T/ev.out; printf '%s %s\n' "$1" "$2" >&7; w8 "grep -q '^$1 ' $T/ev.out 2>/dev/null" ${3:-40}; grep "^$1 " $T/ev.out | tail -1 | cut -d' ' -f2-; : > $T/ev.out; }
waitpw; w8 '[ "$(st signin)" = 1 ]' 160; LC_ALL=C.UTF-8 xdotool type --delay 40 "$PW"; xdotool key Return
w8 '[ "$(st user)" = Ann ]' 120; w8 '[ "$(st svc | cut -d" " -f1)" = ready ]' 240; timeout 3 tail -f /dev/null
[ "$(st user)" = Ann ] || { echo "FAIL not signed in (signfields: $(st signfields))"; exit 1; }
nap() { timeout "$1" tail -f /dev/null; }
ev do-bg "oaPost({op:'open',app:'wordpro'});1" >/dev/null
w8 "grep -q '^client .* app=wordpro ' \$D/state" 120; w8 "[ \"\$(ev wordpro 'String(!!document.querySelector(\".wp-ed\"))')\" = true ]" 60; nap 1
key() {   # APP KEYS EXPRESSION: the words made anew and selected, the keys pressed, what the expression gives
	ev wordpro '(()=>{const e=document.querySelector(".wp-ed");e.focus();document.execCommand("selectAll");document.execCommand("removeFormat");document.execCommand("insertText",false,"Hello deer");document.execCommand("selectAll");return 1})()' >/dev/null
	xdotool key $1; nap 0.6; ev wordpro "$2"; }
is() { ok "$1" "$([ "$2" = "$3" ] && echo 1)" "$2"; }
is "1. WordPro on Native: Ctrl+U underlines" "$(key ctrl+u 'String(document.queryCommandState("underline"))')" true
is "2. ...Ctrl+B is still bold" "$(key ctrl+b 'String(document.queryCommandState("bold"))')" true
is "3. ...Ctrl+E centres" "$(key ctrl+e 'String(document.queryCommandState("justifyCenter"))')" true
is "4. ...Ctrl+R to the right" "$(key ctrl+r 'String(document.queryCommandState("justifyRight"))')" true
is "5. ...Ctrl+2 double line spacing" "$(key ctrl+2 'document.querySelector(".wp-ed p,.wp-ed div").style.lineHeight')" 2
# ---- SpreadsheetPro's tables (Part 25, item 9; desktop/sptable165.js): made, grown and totalled with the keyboard alone
ev do-bg "oaPost({op:'open',app:'sheet'});1" >/dev/null
w8 "grep -q '^client .* app=sheet ' \$D/state" 120; w8 "[ \"\$(ev sheet 'String(!!wins.find(w=>w.sp))')\" = true ]" 60; nap 1
ev sheet "(()=>{const S=wins.find(w=>w.sp).sp;[['B2','Item'],['C2','Price'],['B3','lamp'],['C3','12'],['B4','desk'],['C4','140']].forEach(([a,t])=>S.type(a,t));S.select('C3');document.querySelector('.sp-sc').focus();return 1})()" >/dev/null; nap 0.4
TAB="(()=>{const S=wins.find(w=>w.sp).sp,t=S.sheet.tables[0];return (t?t.name+' '+spRangeStr(t):'none')+'|'+S.sel.r+','+S.sel.c+'|'+(S.cell('C6')?S.cell('C6').f+'='+S.value('C6'):'')})()"
xdotool key ctrl+t; nap 0.7; is "6. SpreadsheetPro: Ctrl+T makes a table of the list" "$(ev sheet 'document.querySelector(".wp-dlg h3").textContent+"|"+document.activeElement.value')" "Make a table|B2:C4"; [ -n "$SHOTS" ] && import -window root "$SHOTS/native-sptable.png"
xdotool key Return; nap 0.6; is "7. ...Enter: there it is" "$(ev sheet "$TAB" | cut -d'|' -f1)" "Table1 B2:C4"
ev sheet "wins.find(w=>w.sp).sp.select('C4');1" >/dev/null; xdotool key Tab; nap 0.4; xdotool type --delay 40 rug; xdotool key Tab; nap 0.2; xdotool key 3 5 Return; nap 0.5; xdotool key alt+equal; nap 0.6
is "8. ...Tab in its last cell: a row more; Alt+= under it: its total" "$(ev sheet "$TAB")" "Table1 B2:C6|5,1|=SUBTOTAL(109,C3:C5)=187"; [ -n "$SHOTS" ] && import -window root "$SHOTS/native-sptable2.png"
# ---- PresentPro: Find and Replace (Part 25, item 6; desktop/ppfind165.js)
ev do-bg "oaPost({op:'open',app:'deck'});1" >/dev/null
w8 "grep -q '^client .* app=deck ' \$D/state" 120; w8 "[ \"\$(ev deck 'String(!!(window.wins&&wins.some(w=>w.pp)))')\" = true ]" 60 || w8 "[ \"\$(ev deck 'String(!!document.querySelector(\".pp-stage .pp-o\"))')\" = true ]" 60; nap 1
ev deck '(()=>{const P=wins.find(w=>w.pp).pp,D=P.deck;P.change("t",()=>{D.slides[0].objs[0].html="<p>The de<b>er</b> park</p>";D.slides.push(ppSlide(D,"content",{title:"Reindeer",body:"x"}));D.slides[1].notes="Say deer."});document.querySelector(".pp-wrap").focus();return 1})()' >/dev/null
CNT='document.querySelector(".pp-fb .fcnt").textContent'
xdotool key ctrl+f; nap 0.5; xdotool type --delay 60 deer; nap 0.6; is "9. PresentPro on Native: Ctrl+F, the first of three" "$(ev deck "$CNT")" "1 of 3 · slide 1"
is "10. ...the mark lies on the word, half of it bold" "$(ev deck '(()=>{const m=[...document.querySelectorAll(".pp-fm i.cur")].map(x=>x.getBoundingClientRect()),p=document.querySelector(".pp-stage .pp-ti p"),r=document.createRange();r.setStart(p.firstChild,4);r.setEnd(p.childNodes[1].firstChild,2);const b=r.getBoundingClientRect();return String(m.length==1&&Math.abs(m[0].left-b.left)<2&&Math.abs(m[0].right-b.right)<2&&Math.abs(m[0].top-b.top)<2)})()')" true
xdotool key F3 F3; nap 0.5; is "11. ...F3: on to the notes" "$(ev deck "$CNT+'|'+document.querySelector('.pp-fnm .cur').textContent")" "3 of 3 · slide 2, notes|deer"
[ -n "$SHOTS" ] && mkdir -p "$SHOTS" && import -window root "$SHOTS/native-ppfind.png"
xdotool key ctrl+h; nap 0.4; xdotool type --delay 60 elk; xdotool key Tab Tab Tab Tab Tab Tab space; nap 0.6; is "12. ...Ctrl+H and Replace all, with the keyboard alone" "$(ev deck "$CNT")" "3 replaced on 2 slides"
is "13. ...the new words" "$(ev deck '(()=>{const D=wins.find(w=>w.pp).pp.deck;return D.slides.map(s=>ppText(s.objs[0].html)+s.notes).join("/")})()')" "The elk park/ReinelkSay elk."
xdotool key Escape; nap 0.3; xdotool key ctrl+z; nap 0.5; is "14. ...one Ctrl+Z takes all of it back" "$(ev deck '(()=>{const D=wins.find(w=>w.pp).pp.deck;return D.slides.map(s=>ppText(s.objs[0].html)+s.notes).join("/")})()')" "The deer park/ReindeerSay deer."
# ---- PresentPro's links (Part 25, item 7; desktop/pplinks165.js): words made a link while they are typed, and followed in the show
DK='wins.find(w=>w.pp).pp'
ev deck "(()=>{const P=$DK;P.go(1);P.startEdit(P.deck.slides[1].objs[0].id);return 1})()" >/dev/null; nap 0.4; xdotool key ctrl+a; xdotool key ctrl+k; nap 0.6
is "15. PresentPro on Native: Ctrl+K while typing, the words in the window" "$(ev deck 'document.querySelector(".wp-dlg .t").value+"|"+document.activeElement.className')" "Reindeer|a"
xdotool type --delay 60 example; xdotool key period; xdotool type --delay 60 org; nap 0.2; [ -n "$SHOTS" ] && import -window root "$SHOTS/native-pplink.png"; xdotool key Return; nap 0.6; xdotool type --delay 60 x; xdotool key space; xdotool type --delay 60 yz; nap 0.6
is "16. ...a link, and what is typed behind it is not part of it" "$(ev deck "$DK.deck.slides[1].objs[0].html")" '<p><a data-u="https://example.org">Reindeer</a>x yz</p>'
xdotool key Return; xdotool type --delay 60 new; nap 0.5; is "17. ...nor the next line" "$(ev deck "$DK.deck.slides[1].objs[0].html")" '<p><a data-u="https://example.org">Reindeer</a>x yz</p><p>new</p>'
xdotool key Escape; nap 0.4; xdotool key shift+F5; nap 1.5; xdotool key Tab; nap 0.3; is "18. ...in the show, Tab: the link has the keyboard and says where it leads" "$(ev deck 'document.activeElement.title')" "https://example.org/"
[ -n "$SHOTS" ] && import -window root "$SHOTS/native-ppshow.png"
xdotool key Return; w8 "grep -q '^client .* app=browser ' \$D/state" 80; nap 1; is "19. ...Enter: the show waits" "$(ev deck 'document.querySelector(".pp-wb span").textContent+"|"+getComputedStyle(document.querySelector(".pp-show")).display')" "The show waits at slide 2.|none"
ok "20. ...and Oracle is open" "$(grep -q '^client .* app=browser ' $D/state && echo 1)" "$(grep '^client ' $D/state)"
[ -n "$SHOTS" ] && import -window root "$SHOTS/native-ppwait.png"
ev deck 'document.querySelector(".pp-wb button").click();1' >/dev/null; nap 0.8; is "21. ...Back to the show: at the same slide" "$(ev deck 'String(wins.find(w=>w.pp).show.state.slide+"|"+getComputedStyle(document.querySelector(".pp-show")).display)')" "1|block"
ev deck 'wins.find(w=>w.pp).show.end();1' >/dev/null; nap 0.8
# ---- its formatting copied and pasted, and the Font window (Part 25, item 8; desktop/ppformat165.js)
ev deck "(()=>{const P=$DK;P.change('t',()=>{P.deck.slides[1].objs[0].html='<p>one two</p>';P.deck.slides[1].objs.push({id:'bx',t:'text',x:60,y:400,w:300,h:60,html:'<p>box</p>',fs:20,fill:'#c00000',color:'#ffffff'})});P.go(1);P.startEdit(P.deck.slides[1].objs[0].id);return 1})()" >/dev/null; nap 0.5
xdotool key Home ctrl+shift+Right; xdotool key ctrl+t; nap 0.7; is "22. Ctrl+T while typing: the Font window, its first field with the keyboard" "$(ev deck 'document.querySelector(".wp-dlg h3").textContent+"|"+document.activeElement.className+"|"+document.querySelector(".pp-fp span").textContent')" "Font|fo|one"
xdotool key Tab ctrl+a; xdotool key 4 0; xdotool key Tab space; nap 0.3; [ -n "$SHOTS" ] && import -window root "$SHOTS/native-ppfont.png"; xdotool key Return; nap 0.7
is "23. ...size and bold by the keyboard, the word still chosen" "$(ev deck "$DK.deck.slides[1].objs[0].html.replace(/ ?(<.b><.span>) ?/,'\$1 ')+'|'+getSelection().toString().trim()")" '<p><span style="font-size:40px"><b>one</b></span> two</p>|one'
xdotool key ctrl+shift+c; nap 0.3; xdotool key End; nap 0.2; xdotool key ctrl+shift+v; nap 0.6; is "24. ...Ctrl+Shift+C, and Ctrl+Shift+V on the word at the caret" "$(ev deck "$DK.deck.slides[1].objs[0].html.replace(/<[^>]*>/g,'')+'|'+($DK.deck.slides[1].objs[0].html.match(/<b>/g)||[]).length+'|'+!!document.querySelector('.pp-o.editing')")" "one two|2|true"
xdotool key Escape; nap 0.4; ev deck "(()=>{const P=$DK;P.sel=['bx'];document.querySelector('.pp-wrap').focus();return 1})()" >/dev/null; xdotool key ctrl+shift+c; nap 0.3; ev deck "(()=>{const P=$DK;P.sel=[P.deck.slides[1].objs[0].id];return 1})()" >/dev/null; xdotool key ctrl+shift+v; nap 0.6
is "25. ...an object's look on another, which keeps its words; nothing else was pasted" "$(ev deck "(()=>{const L=$DK.deck.slides[1].objs,o=L[0];return [L.length,o.fill,o.color,o.fs,o.html].join('|')})()")" "$(ev deck "String($DK.deck.slides[1].objs.length)")|#c00000|#ffffff|20|<p>one two</p>"
xdotool key super+m; nap 1
ok "26. Super+M minimizes the windows" "$(grep '^client ' $D/state | grep app=wordpro | grep -q ' min=1' && grep '^client ' $D/state | grep app=deck | grep -q ' min=1' && echo 1)" "$(grep '^client ' $D/state)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
