#!/bin/sh
# 1.5.9 (docs/plan-1.5.9.md 12.3c): Oracle on the native desktop runs in Rudolf's own Chromium with the shell's real tabs,
# as on Standard. rudolf-native under Xvfb with a stand-in rudolfd (qt/host/fixtures/native_rd.py) serving the real page,
# the shell (iso/shell) built with a test key, and a Chromium with Isolated Web Apps (CHROME; Playwright's by default):
# Oracle opened from its pin -> one Chromium (--class=RudolfOracle, through rudolf-launch --oracle), its window framed by
# the native desktop as Oracle (no title bar of Chromium's own), the page in one-app mode with the shell's real tabs
# (rtOn()), a local site in a real tab (a Controlled Frame), a second window (New private tab) in the same Chromium, the
# last window closed -> no Chromium left; the site's cookie kept in the profile (seen when Oracle opens again); without
# Chromium, Oracle's WebKit window as before, said once. (Step 5) another app asked for from Oracle opens in a window of
# its own, through rudolf-launch's binding (rudolfNativeOracle), which no website tab has; its notifications are the native
# shell's pop-ups, their click its own action; a website's full screen covers the screen.
# (Step 5's rest) the desktop page's own full screen covers the screen; Oracle's keys as on Standard (Ctrl+W in a website
# closes its tab, not the window; Ctrl+T; Ctrl+Shift+N a private window of its own; Ctrl+Q does not quit Chromium); the
# clipboard between Oracle and a WebKit window, both ways; the devlink's screenshot (rudolf-display --shot) shows Oracle;
# a website's download filed by Oracle's page into the account's Downloads (Rudolf OS's Chromium policy), with the
# notification and about:downloads as on Standard (nothing on the taskbar), once; Open with from Oracle a window of its
# own with the file; the microphone in a call and the volume (a real sound server through Rudolf OS's hotkey, when
# PulseAudio is there); a website's file dialog: none with Rudolf OS's policy, as on Standard, and without it (since 1.6.3 Part 22,
# #937) the desktop asked through the portal's folder, never Chromium's own dialog. (12.3c, after #356) a website opened in a new
# window from inside Oracle is an Oracle window of its own (4m); the files one between Oracle's page and an open WebKit window
# (4n, the WebKit page read through rudolf-native's test hook RUDOLF_NATIVE_TEST_EVAL); the volume keys' indicator the native
# desktop's (4o); a download still arriving when Oracle's last window closes (6c: the window goes, Chromium waits, the page
# files it, then Chromium closes); words copied in Oracle kept on the clipboard after Chromium has gone (6b). (1.6.4 Part 6,
# item 3) the mouse rested on a tab: its tooltip says the tab's memory, from rudolf-launch's trace of Oracle's own Chromium
# through rudolfd's processes reply, its "oframes" (fixtures/procs164.c, compiled from rudolfd.c: the daemon's own code).
# Runs in network and mount namespaces of its own (the shell's desktop is http://127.0.0.1:8080; Rudolf OS's Chromium
# policy and /run/rudolf in a private mount). Needs root, Xvfb, xdotool, ImageMagick, xclip, node, python3, gcc, ip and
# WebKitGTK's headers; PulseAudio (pulseaudio, pactl) for the microphone and the volume.   sh oracle_native_t.sh
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root (a network namespace)"; exit 0; }
[ -z "$ON59_INNER" ] && exec env ON59_INNER=1 unshare -n -m sh "$0" "$@"
command -v Xvfb >/dev/null && command -v xdotool >/dev/null && command -v convert >/dev/null && command -v ip >/dev/null && command -v xclip >/dev/null || { echo "SKIP: needs Xvfb, xdotool, ImageMagick, xclip and ip"; exit 0; }
CHROME=${CHROME:-$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome 2>/dev/null | tail -1)}
[ -x "$CHROME" ] || { echo "SKIP: no Chromium (CHROME)"; exit 0; }
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$HERE/../../.." && pwd); T=$(mktemp -d /tmp/oranat.XXXXXX); DSP=${ON59_DSP:-:86}
ip link set lo up
# Rudolf OS's Chromium policy (downloads into /run/rudolf/dl/.incoming; websites open no file dialog), in this mount namespace
# only: Chromium reads /etc/chromium/policies, Playwright's Chrome for Testing /etc/opt/chrome_for_testing/policies
mount --make-rprivate / 2>/dev/null; mount -t tmpfs none /run && mkdir -p /run/rudolf/dl/.incoming /run/rudolf/portal/req /run/rudolf/portal/resp || { echo "FAIL /run"; exit 1; }
POL=""; for p in /etc/chromium/policies/managed /etc/opt/chrome_for_testing/policies/managed; do [ -d $p ] && mount -t tmpfs none $p && cp $REPO/iso/sys/root/etc/chromium/policies/managed/rudolf.json $p/ && POL="$POL $p"; done
trap 'kill $NP $RDP $XV $SP 2>/dev/null; pkill -f "$T/" 2>/dev/null; timeout 1 tail -f /dev/null; pkill -9 -f "$T/" 2>/dev/null; rm -rf $T' EXIT
gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -o $T/rudolf-native $REPO/iso/sys/rudolf-native.c $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
gcc -O2 -Wall -o $T/rudolf-launch $REPO/iso/sys/rudolf-launch.c 2>>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
grep -q warning $T/cc && { cat $T/cc; echo "FAIL build warnings"; exit 1; }
# the shell, signed with a test key, installed from its file as the session does in developer mode
python3 $REPO/iso/systools/mkiwa.py key $T/test.key >/dev/null; ID=$(python3 $REPO/iso/systools/mkiwa.py id $T/test.key)
python3 $REPO/iso/systools/mkiwa.py build $REPO/iso/shell $T/shell.swbn $T/test.key >/dev/null || { echo "FAIL the shell"; exit 1; }
D=$T/d; mkdir -p $D; node $REPO/iso/qt/host/fixtures/deskls.js $D/ls.json $D/keys.json || { echo "FAIL node"; exit 1; }
echo $ID > $D/iwa-id
# (the stand-in as rudolfd: Chromium's download folder, the databases' mirror; the sound server through the hotkey script)
echo /run/rudolf/dl/.incoming > $D/dl-dir; mkdir -p $D/idbm
if command -v pulseaudio >/dev/null && command -v pactl >/dev/null; then mkdir -p $T/pa/h $T/pa/r; chmod 700 $T/pa/r
	HOME=$T/pa/h XDG_RUNTIME_DIR=$T/pa/r pulseaudio -n --daemonize=no --exit-idle-time=-1 --use-pid-file=no -L "module-null-sink sink_name=out" \
		-L "module-null-source source_name=mic" -L "module-native-protocol-unix socket=$T/pa/s auth-anonymous=1" >$T/pa/log 2>&1 &
	export PULSE_SERVER=unix:$T/pa/s; i=0; while [ $i -lt 40 ] && ! pactl info >/dev/null 2>&1; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
	pactl info >/dev/null 2>&1 && echo $REPO/iso/sys/root/usr/lib/rudolf/hotkey > $D/hotkey; fi
# rudolf-display, for the devlink's screenshot (rudolfd's /api/screenshot: rudolf-display --shot)
L=/usr/lib/x86_64-linux-gnu; gcc -O2 -w -o $T/rdisp $REPO/iso/sys/rudolf-display.c -I$REPO/iso/sys -lX11 $L/libXtst.so.6 $L/libXfixes.so.3 $L/libXrandr.so.2 -lm 2>>$T/cc || { echo "FAIL build rudolf-display"; exit 1; }
# (1.6.4 Part 6, item 3) rudolfd's own processes reply, compiled from rudolfd.c as the other fixtures are: the page's /api/processes
# is answered by the daemon's own api_processes (each page's memory, and "oframes": Oracle's own Chromium's tabs as its
# rudolf-launch wrote them), so the tab's tooltip on Native is checked end to end rather than against a made-up reply
gcc -O1 -w -o $T/procs164 $REPO/iso/qt/host/fixtures/procs164.c -lz 2>>$T/cc || { cat $T/cc; echo "FAIL build procs164"; exit 1; }
mkdir -p /run/user/1000 && echo $T/procs164 > $D/procs-fix
# (a window's place on the screen)
printf '%s\n' '#include <X11/Xlib.h>' '#include <stdio.h>' '#include <stdlib.h>' 'int main(int c,char**v){Display*d=XOpenDisplay(0);int x,y;Window k;if(!d||c<2)return 1;XTranslateCoordinates(d,strtoul(v[1],0,0),DefaultRootWindow(d),0,0,&x,&y,&k);printf("%d %d\n",x,y);return 0;}' > $T/xabs.c
gcc -o $T/xabs $T/xabs.c -lX11 || { echo "FAIL build xabs"; exit 1; }
printf '%s\n' '{"s":{"bs":"solid","b1":"#112233","b2":"#000080","tb":"bottom","accent":"#2563eb"},"pins":["notepad","browser"],"notes":0,"wallpaper":false}' > $D/settings.json
# a website: it keeps a cookie
mkdir -p $T/site; printf '%s' '<!doctype html><title>Test site</title><p id=p>site</p><script>if(!document.cookie.includes("oracle59="))document.cookie="oracle59=kept; max-age=86400; path=/"</script>' > $T/site/index.html
# another page: a file input, a text box, a download (a page of one colour, for the screenshot)
printf '%s' '<!doctype html><title>Upload</title><body style="margin:0;background:#33aa77"><input type=file id=f style="position:fixed;left:20px;top:20px"><textarea id=t style="position:fixed;left:20px;top:80px;width:300px;height:80px"></textarea><a id=dl href="/notes59.txt" download style="position:fixed;left:20px;top:180px">download</a></body>' > $T/site/up.html
printf 'A download from Oracle.\n' > $T/site/notes59.txt
cat > $T/site.py <<'PYS'
import http.server, os, sys, time
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path.startswith('/slow59.txt'):   # (half of it, then the rest once the test makes go59)
            self.send_response(200); self.send_header('content-type', 'application/octet-stream'); self.send_header('content-length', str(16 * 8192)); self.end_headers()
            for i in range(16):
                self.wfile.write(b'x' * 8192); self.wfile.flush(); time.sleep(0.3)
                while i == 8 and not os.path.exists('go59'): time.sleep(0.2)
            return
        return super().do_GET()
os.chdir(sys.argv[1]); http.server.ThreadingHTTPServer(('127.0.0.1', 8333), H).serve_forever()
PYS
python3 $T/site.py $T/site >/dev/null 2>&1 & SP=$!
# what the session writes for rudolf-native (Standard's flags; --no-sandbox as root here)
cmdf() { printf '%s\n' $ID "$CHROME" --no-sandbox --class=RudolfOracle --user-data-dir=$T/prof --no-first-run --no-default-browser-check --password-store=basic \
	--enable-features=SharedArrayBuffer,IsolatedWebApps,IsolatedWebAppDevMode --install-isolated-web-app-from-file=$T/shell.swbn --disable-gpu \
	--autoplay-policy=no-user-gesture-required --use-fake-ui-for-media-stream --remote-debugging-port=9335 > $T/oracle-chrome; }
cmdf
python3 $REPO/iso/qt/host/fixtures/native_rd.py 8080 $D > $T/rd.log 2>&1 & RDP=$!
Xvfb $DSP -screen 0 1280x800x24 -nolisten tcp >/dev/null 2>&1 & XV=$!
export DISPLAY=$DSP LIBGL_ALWAYS_SOFTWARE=1
python3 $HERE/../host/fixtures/xkeys.py --hold $DSP   # (the test password's "ü" a key of its own, as in same_t.sh: else a busy runner loses it: "The user name or password is incorrect")
w8() { i=0; while [ $i -lt ${2:-80} ]; do eval "$1" && return 0; timeout 0.25 tail -f /dev/null; i=$((i+1)); done; return 1; }
w8 'xdotool getmouselocation >/dev/null 2>&1' 40
mkdir -p $T/run; chmod 700 $T/run; mkfifo $T/ev; : > $T/ev.out
# (1.6.4, chromehome164_t.sh: Oracle's Chromium is started by rudolf-native with HOME=$D, the test's own folder, never the real home: as fixtures/chromehome.sh would give it)
(cd $D && RUDOLF_NATIVE_TEST_EVAL=$T/ev HOME=$D XDG_RUNTIME_DIR=$T/run RUDOLF_NATIVE_STATE=$D/state RUDOLF_ORACLE_CMD=$T/oracle-chrome RUDOLF_LAUNCH=$T/rudolf-launch exec $T/rudolf-native --size=1280x800 --draw=soft --base=http://127.0.0.1:8080 > $T/native.log 2>&1) & NP=$!
N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | head -c 900)"; F=$((F+1)); fi; }
st() { grep "^$1 " $D/state 2>/dev/null | head -1 | cut -d' ' -f2-; }
# (the password field, empty and focused: RUDOLF_NATIVE_STATE's signfields is NAME|LENGTH|FOCUS, so it ends in |0|1)
pwfield() { f=$(st signfields); case $f in ?*'|0|1') return 0;; esac; return 1; }
waitpw() { w8 pwfield 80 || { echo "FAIL the password field never came ready (signfields: $(st signfields)); nothing was typed"; exit 1; }; }
hit() { grep "^hit $1 $2 " $D/state | head -1 | awk '{print $4+int($6/2), $5+int($7/2)}'; }
# (DevTools: the pages in Chromium; the shell itself cannot be reached, its desktop frame and tabs can)
ev() { node -e '
const [pre, expr, one] = process.argv.slice(1);
(async () => { const l = await (await fetch("http://127.0.0.1:9335/json/list")).json(); const ts = l.filter(x => x.url.startsWith(pre)).slice(0, one ? 1 : 99); if (!ts.length) { console.log("NO TARGET"); return }
  const r = []; for (const t of ts) r.push(await new Promise(res => { const ws = new WebSocket(t.webSocketDebuggerUrl); const to = setTimeout(() => res("TIMEOUT"), 8000);
    ws.onopen = () => ws.send(JSON.stringify({id: 1, method: "Runtime.evaluate", params: {expression: expr, returnByValue: true, awaitPromise: true, userGesture: true}}));
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id == 1) { clearTimeout(to); ws.close(); res(m.result.result ? m.result.result.value : m.result) } } }));
  console.log(JSON.stringify(r.length == 1 ? r[0] : r)) })().catch(e => console.log("ERR " + e.message))' "$1" "$2" "$3" 2>&1; }
# (a WebKit app window's page, through rudolf-native's test hook: wev APP JS)
wev() { n0=$(grep -c "^$1 " $T/ev.out); printf '%s %s\n' "$1" "$2" > $T/ev; i=0; while [ $i -lt 40 ]; do [ "$(grep -c "^$1 " $T/ev.out)" -gt "$n0" ] && break; timeout 0.25 tail -f /dev/null; i=$((i+1)); done; grep "^$1 " $T/ev.out | tail -1 | cut -d' ' -f2-; }
# (1.6.4: with a time limit. xclip -o waits without end for the clipboard's owner to answer; a Chromium that is closing does not,
#  which held the check for its whole 60 minutes at 6b, more than once.)
clip() { timeout 5 xclip -o -selection clipboard 2>/dev/null; [ $? = 124 ] && echo '(the clipboard gave no answer in 5 seconds)'; return 0; }
targets() { node -e 'fetch("http://127.0.0.1:9335/json/list").then(r=>r.json()).then(l=>console.log(l.map(t=>t.type+" "+t.url).join("\n"))).catch(()=>{})' 2>/dev/null; }
# (Chromium's browser processes of this profile: not its helpers (--type=), not rudolf-launch)
chromes() { n=0; for p in $(pgrep -f -- "--user-data-dir=$T/prof"); do c=$( { tr '\0' ' ' < /proc/$p/cmdline; } 2>/dev/null); case "$c" in *--type=*|*rudolf-launch*|'') ;; *) n=$((n+1));; esac; done; echo $n; }
w8 '[ "$(st signin)" = 1 ]' 120
PW=$(node -e "console.log(require('$D/keys.json').Ann.pw)"); waitpw; LC_ALL=C.UTF-8 xdotool type --delay 30 "$PW"; xdotool key Return
w8 '[ "$(st user)" = Ann ] && grep -q "^hit pin browser" $D/state' 120 || { echo "FAIL signing in: signin=[$(st signin)] signmsg=[$(st signmsg)] signfields=[$(st signfields)] user=[$(st user)] pins=[$(grep -c "^hit pin" $D/state)] | $(tail -5 $T/native.log)"; exit 1; }
# ---- Oracle from its pin
xdotool mousemove $(hit pin browser) click 1
w8 'grep -q "^client .* app=browser" $D/state' 120
CL=$(grep "^client .* app=browser" $D/state | head -1)
ok "1. Oracle from its pin: one Chromium (--class=RudolfOracle, through rudolf-launch --oracle)" "$([ -n "$CL" ] && [ "$(chromes)" = 1 ] && [ "$(st oracle | cut -d' ' -f1)" = 1 ] && echo 1)" "$CL | $(st oracle) | $(pgrep -af RudolfOracle | head -3) | $(tail -5 $T/native.log)"
ok "...not a WebKit window (no app window of rudolf-native's own for Oracle)" "$(grep -q '^app browser ' $D/state && echo 0 || echo 1)" "$(grep '^app ' $D/state)"
w8 '[ "$(ev http://127.0.0.1:8080/ "typeof rtOn==\"function\"&&rtOn()&&!!OA.main")" = true ]' 120
o=$(ev http://127.0.0.1:8080/ '[ONEAPP&&ONEAPP.k,rtOn(),innerWidth,innerHeight,location.hash.slice(0,12)]')
ok "2. the page in the shell: Oracle alone (one-app mode, the shell's # passed on) with the shell's real tabs (rtOn)" "$(echo "$o" | grep -q '^\["browser",true,[0-9]*,[0-9]*,"#app=browser"\]' && echo 1)" "$o $(targets)"
w8 'grep -q "^client .* app=browser Oracle" $D/state' 60
CL=$(grep "^client .* app=browser" $D/state | head -1); set -- $CL; CX=$4; CY=$5; CW=$6; CH=$7
ok "3. framed by the native desktop as Oracle: the page's title (through the shell), the taskbar's button" "$(echo "$CL" | grep -q 'app=browser Oracle$' && grep -q '^hit win ' $D/state && echo 1)" "$CL"
iw=$(echo "$o" | cut -d, -f3); ih=$(echo "$o" | cut -d, -f4)
ok "...the page has the whole window inside the frame (Chromium's own title bar and edges cut away)" "$([ "$iw" = "$CW" ] && [ "$ih" = "$CH" ] && echo 1)" "page ${iw}x$ih, window ${CW}x$CH"
import -window root $T/s1.png 2>/dev/null
p=$(convert $T/s1.png -format "%[fx:int(255*p{$((CX+300)),$((CY+36))}.r)] %[fx:int(255*p{$((CX+300)),$((CY+36))}.g)] %[fx:int(255*p{$((CX+300)),$((CY+36))}.b)]" info:)
ok "...no title bar of Chromium's own below the frame's (its light blue)" "$([ "$p" != '211 227 253' ] && echo 1)" "$p"
# ---- the window's edges, pressed where people press them (1.6.4, functions check F8: the owner's presses on the ThinkPad were up to a few
#      px outside an edge or some 5 to 14 px inside a corner, and Native took only 4 px inside the edge)
geo() { grep "^client .* app=browser" $D/state | head -1 | cut -d' ' -f4-7; }   # x y w h (the content's size; the frame is 1 px more each side, 35 above)
edge() { xdotool mousemove $1 $2; timeout 0.2 tail -f /dev/null; xdotool mousedown 1; for k in 1 2 3 4; do xdotool mousemove_relative -- $(($3/4)) $(($4/4)); timeout 0.1 tail -f /dev/null; done; timeout 0.2 tail -f /dev/null; xdotool mouseup 1; timeout 1 tail -f /dev/null; }
# (a drag leaves the window 2 px larger than the pointer went: as before, and as the handles of the page, which count its edges)
try() { # NAME WHERE(right|bottom|left|corner|cornerl|top) OFFSET(px outside the edge, or -px inside) DX DY EXPECT(dx dy dw dh)
	set -- "$@"; n=$1 wh=$2 of=$3 dx=$4 dy=$5 want="$6"; g0=$(geo); set -- $g0; x=$1 y=$2 w=$3 h=$4; r=$((x+w+1)) b=$((y+h+35))
	case $wh in right) px=$((r+of)) py=$((y+200));; left) px=$((x-of)) py=$((y+200));; bottom) px=$((x+200)) py=$((b+of));; corner) px=$((r+of)) py=$((b+of));; cornerl) px=$((x-of)) py=$((b+of));; esac
	edge $px $py $dx $dy; g1=$(geo); set -- $g0 $g1; got="$(($5-$1)) $(($6-$2)) $(($7-$3)) $(($8-$4))"; ok "$n" "$([ "$got" = "$want" ] && echo 1)" "at $px,$py: $g0 -> $g1 (changed $got, wanted $want)"; }
try "3b. the right edge, pressed 5 px outside it, sizes the window" right 5 -40 0 "0 0 -38 0"
try "3c. ...the left edge, 5 px outside it" left 5 40 0 "40 0 -38 0"
try "3d. ...the bottom edge, 5 px outside it" bottom 5 0 -40 "0 0 0 -38"
try "3e. ...the corner, 11 px inside it (over the page)" corner -11 40 40 "0 0 42 42"
try "3f. ...the corner, 5 px outside it" corner 5 -40 -40 "0 0 -38 -38"
try "3g. ...the lower left corner, 10 px inside it" cornerl -10 -20 20 "-20 0 22 22"
try "3h. ...and the right edge itself, as before" right -1 20 0 "0 0 22 0"
g0=$(geo); set -- $g0; edge $(($1+$3+1+12)) $(($2+200)) -40 0; ok "3i. 12 px outside: not the window's" "$([ "$(geo)" = "$g0" ] && echo 1)" "$g0 -> $(geo)"
g0=$(geo); set -- $g0; edge $(($1+$3-20)) $(($2+200)) -40 0; ok "3j. 20 px inside: the page's" "$([ "$(geo)" = "$g0" ] && echo 1)" "$g0 -> $(geo)"
# the grab area lies right behind the frame: never over a window in front, and gone with a window that is maximised or minimised
under() { xdotool mousemove $1 $2; timeout 0.3 tail -f /dev/null; xdotool getmouselocation --shell | sed -n 's/^WINDOW=//p'; }
set -- $(geo); R=$(($1+$3+1+4)) Y0=$(($2+200)); W1=$(under $R $Y0); xdotool mousemove $(($1+$3+2-49)) $(($2+18)) click 1; timeout 1.5 tail -f /dev/null
MX=$(grep "^client .* app=browser" $D/state | grep -c "max=1"); xdotool mousemove $(($(geo | cut -d' ' -f3)+2-49)) 18 click 1; timeout 1.5 tail -f /dev/null; set -- $(geo); W2=$(under $R $Y0)
ok "3k. maximised and restored: the grab area is there again, at the same place" "$([ "$MX" = 1 ] && [ -n "$W1" ] && [ "$W1" = "$W2" ] && echo 1)" "max $MX under: $W1 then $W2 | $(geo)"
# (1.6.5 Part 16, item 12) a maximised Oracle's page fills the frame: Chromium draws no 4 px edges of its own while maximised,
# so no edge is cut then; restored, the 4 px edges are cut again. The 28 px band above Chromium's own buttons stays in both,
# so the page's viewport is as wide and as tall as the frame's content (the client line's cw x ch) both ways.
pgsize() { ev http://127.0.0.1:8080/ '(()=>[innerWidth,innerHeight].join(" "))()' one | tr -d '"'; }
set -- $(geo); xdotool mousemove $(($1+$3+2-49)) $(($2+18)) click 1; timeout 1.5 tail -f /dev/null
ML=$(grep "^client .* app=browser" $D/state | head -1); set -- $ML; MP=$(pgsize); MW="$6 $7"; MM=$(echo "$ML" | grep -c 'max=1')
xdotool mousemove $(($4+$6+2-49)) $(($5+18)) click 1; timeout 1.5 tail -f /dev/null
RL=$(grep "^client .* app=browser" $D/state | head -1); set -- $RL; RP=$(pgsize); RW="$6 $7"
ok "3l. maximised and restored: the page fills the frame's content (maximised: Chromium draws no 4 px edge, none is cut; restored: the 4 px edges cut again)" "$([ "$MM" = 1 ] && [ "$MP" = "$MW" ] && [ "$RP" = "$RW" ] && echo 1)" "maximised max=$MM page '$MP', frame content '$MW'; restored page '$RP', frame content '$RW'"
CL=$(grep "^client .* app=browser" $D/state | head -1); set -- $CL; CX=$4; CY=$5; CW=$6; CH=$7   # (its size now)
# ---- a website in a real tab
ev http://127.0.0.1:8080/ 'OA.main.oNewTab("http://127.0.0.1:8333/"),1' >/dev/null
w8 'targets | grep -q "^webview http://127.0.0.1:8333/"' 80
ok "4. a website opened in Oracle is a real tab (a Controlled Frame of the shell), not a frame of the page" "$(targets | grep -q '^webview http://127.0.0.1:8333/' && echo 1)" "$(targets)"
w8 '[ "$(ev http://127.0.0.1:8333/ "document.cookie")" = "\"oracle59=kept\"" ]' 40
ok "...it keeps its cookie" "$([ "$(ev http://127.0.0.1:8333/ 'document.cookie')" = '"oracle59=kept"' ] && echo 1)" "$(ev http://127.0.0.1:8333/ 'document.cookie')"
# ---- (step 5) what the page tells the native desktop: another app asked for from Oracle is a window of its own
o=$(ev http://127.0.0.1:8080/ 'typeof rudolfNativeOracle')
ev http://127.0.0.1:8080/ 'launch("notepad"),1' >/dev/null
w8 'grep -q "^app notepad " $D/state' 120
ok "4b. another app opened from Oracle (rudolf-launch's binding, its private pipe): a window of its own, as from a WebKit window" "$([ "$o" = '"function"' ] && grep -q '^app notepad ' $D/state && [ "$(ev http://127.0.0.1:8080/ 'wins.filter(W=>W.app=="notepad").length')" = 0 ] && echo 1)" "$o $(grep '^app ' $D/state)"
ok "...and no website tab has the binding" "$([ "$(ev http://127.0.0.1:8333/ 'typeof rudolfNativeOracle')" = '"undefined"' ] && echo 1)" "$(ev http://127.0.0.1:8333/ 'typeof rudolfNativeOracle')"
# (a window closed again: its ✕, 9 px from the frame's right edge. A new window is drawn at a first size and then takes its own, so
#  its place is read again for each click: one read too early missed Calculator's ✕, and it stayed over Oracle for 4c, 4p and 5)
aclose() { _a=$1; for _k in 1 2 3 4 5; do _l=$(grep "^client .* app=$_a" $D/state | head -1); [ -n "$_l" ] || return 0; timeout 0.4 tail -f /dev/null
	[ "$(grep "^client .* app=$_a" $D/state | head -1 | cut -d' ' -f4-7)" = "$(echo "$_l" | cut -d' ' -f4-7)" ] || continue
	set -- $_l; xdotool mousemove $(($4 + $6 + 2 - 21)) $(($5 + 18)) click 1; w8 "! grep -q '^client .* app=$_a' $D/state" 8; done; }
w8 'grep -q "^client .* app=notepad" $D/state' 60; aclose notepad
# ---- (step 5) Oracle's notifications: the native shell's pop-ups and centre; a click does the notification's own action in its page
ev http://127.0.0.1:8080/ 'notify("Oracle test","A notification from Oracle",{action:()=>launch("calc")}),1' >/dev/null
w8 'grep -q "^toast .*|Oracle test" $D/state' 60
TL=$(grep "^toast .*|Oracle test" $D/state | head -1); NL=$(st notes)
ok "4d. a notification from Oracle's page: the native shell's pop-up in the screen's corner, counted on the bell and in the centre at once" "$([ -n "$TL" ] && [ "$(echo "$NL" | cut -d' ' -f2)" -ge 1 ] && [ "$(ev http://127.0.0.1:8080/ 'document.querySelectorAll("#ntoasts .ntoast").length')" = 0 ] && echo 1)" "$TL | notes $NL"
set -- $TL; xdotool mousemove $(($3 + $5 / 2)) $(($4 + 20)) click 1
w8 'grep -q "^app calc " $D/state' 60
ok "...its click does the notification's own action, run in Oracle's page (here: Calculator, a window of its own)" "$(grep -q '^app calc ' $D/state && ! grep -q '^toast .*|Oracle test' $D/state && echo 1)" "$(grep -E '^(app|toast)' $D/state)"
w8 'grep -q "^client .* app=calc" $D/state' 60; aclose calc
# ---- (step 5) a website's full screen (a game, a video) is the window's: the native desktop's full screen, the taskbar under it
ev http://127.0.0.1:8333/ 'document.documentElement.requestFullscreen().then(()=>1,e=>String(e))' >/dev/null
w8 'grep -q "^client .* full=1 .* app=browser" $D/state' 60
FL=$(grep "^client .* app=browser" $D/state | head -1)
ok "4c. a website in Oracle going full screen: Oracle's window covers the screen (the native desktop's full screen)" "$(echo "$FL" | grep -q ' 1280 800 min=0 max=0 full=1' && [ "$(ev http://127.0.0.1:8333/ '[innerWidth,innerHeight].join()')" = '"1280,800"' ] && echo 1)" "$FL $(ev http://127.0.0.1:8333/ '[innerWidth,innerHeight].join()')"
ev http://127.0.0.1:8333/ 'document.exitFullscreen().then(()=>1,e=>String(e))' >/dev/null
w8 'grep -q "^client .* full=0 .* app=browser" $D/state' 60
ok "...and back in its frame when it leaves" "$(grep -q '^client .* full=0 .* app=browser .*Oracle' $D/state && echo 1)" "$(grep '^client' $D/state)"
# ==== (step 5's rest) what the page in Chromium needs from the native desktop, each as on Standard
PG=http://127.0.0.1:8080/
# (where the page starts inside Chromium's window: the window cuts its own edges away for its title strip and borders -- 28 px
#  above and 4 px at the sides while it draws that strip; nothing at all in the shell's unframed window, 1.6.3 Part 31. Read
#  from the window's size and the page's viewport, never assumed.)
pageoff() { _ID=$1
	set -- $(xdotool getwindowgeometry $_ID | sed -n 's/.*Geometry: \([0-9]*\)x\([0-9]*\).*/\1 \2/p'); _W=$1; _H=$2
	set -- $($T/xabs $_ID); _X=$1; _Y=$2
	set -- $(ev $PG '(()=>[innerWidth,innerHeight].join(" "))()' one | tr -d '"')
	case ${1:-x} in ""|*[!0-9]*) _W2=$_W; _H2=$_H;; *) _W2=$1; _H2=$2;; esac
	case $_X in ""|*[!0-9]*) return 0;; esac
	_B=$(( (_W - _W2) / 2 )); [ $_B -ge 0 ] || _B=0
	OY=$(( _Y + _H - _H2 - _B )); [ $OY -ge $_Y ] || OY=$_Y
	OX=$(( _X + _B ))
}
# (where things are on the screen: the page's own origin inside Chromium's window, pageoff; a point in the
# front website tab, in the tab's own pixels; the front Oracle window's address box, in the page)
corg() { set -- $(grep "^client .* app=browser" $D/state | head -1); pageoff 0x$2; echo $OX $OY; }
tabxy() { a=$1; b=$2; set -- $(corg); o=$(ev $PG '(()=>{let b=null;for(const[,t]of RT)if(t.shown()&&(!b||t.z()>=b.z()))b=t;if(!b)return"";const r=b.el.getBoundingClientRect();return Math.round(r.left)+" "+Math.round(r.top)})()' one | tr -d '"'); set -- $1 $2 $o; echo $(($1 + $3 + a)) $(($2 + $4 + b)); }
adxy() { set -- $(corg); o=$(ev $PG '(()=>{const W=wins.filter(W=>W.app=="browser"&&W.el.isConnected).sort((a,b)=>(+a.el.style.zIndex||0)-(+b.el.style.zIndex||0)).pop();const r=W.el.querySelector("input.ad").getBoundingClientRect();return Math.round(r.left+20)+" "+Math.round(r.top+r.height/2)})()' one | tr -d '"'); set -- $1 $2 $o; echo $(($1 + $3)) $(($2 + $4)); }
ntabs() { ev $PG 'document.querySelectorAll(".otab").length' one; }
nora() { grep -c "^client .* app=browser" $D/state; }
xclose() { aclose "$1"; }
# ---- (1.6.4 Part 6, item 3) each tab's memory in its tooltip, on Native: the mouse rests on a real tab of Oracle's own Chromium,
#      the page asks rudolfd (whose processes reply is its own code here: fixtures/procs164.c), rudolf-launch traces Oracle's tabs
#      while it is asked, and the tooltip's line is that measurement. The owner saw it right on Chromium and was not sure of Native.
tip() { ev $PG '(()=>{const e=document.getElementById("otip63");return !e||e.hidden?"":[...e.children].map(x=>x.hidden?"":x.textContent).join(" | ")})()' one; }
tipmem() { ev $PG '(()=>{const e=document.getElementById("otip63");return !!(e&&!e.hidden&&/Memory: [0-9]/.test(e.textContent))})()' one; }
# (the mouse on a tab of Oracle's bar: the tab's own place on the screen, the page's origin inside Chromium's window)
# (its name kept first: "set --" put the window's x in $1, so it looked for a tab called "44" and the mouse rested in the corner)
otabxy() { _t=${1:-Test site}; set -- $(corg); o=$(ev $PG "(()=>{const W=wins.filter(W=>W.app=='browser'&&W.el.isConnected).sort((a,b)=>(+a.el.style.zIndex||0)-(+b.el.style.zIndex||0)).pop();if(!W)return '';const r=[...W.el.querySelectorAll('.otab')].find(t=>t.textContent.startsWith('$_t')).getBoundingClientRect();return Math.round(r.left+20)+' '+Math.round(r.top+r.height/2)})()" one | tr -d '"'); echo $(($1 + ${o%% *})) $(($2 + ${o##* })); }
# (the tab's process's Pss, as that tab's trace wrote it: the number the tooltip rounds to its megabytes)
tabpss() { node -e 'const fs=require("fs");let j;try{j=JSON.parse(fs.readFileSync(process.argv[1],"utf8"))}catch(e){process.exit(1)}
  const fnv=u=>{u=u.split("#")[0];let h=0x811c9dc5;for(let i=0;i<u.length;i++){h^=u.charCodeAt(i)&0xff;h=Math.imul(h,0x01000193)>>>0}return h};
  const f=(j.frames||[]).find(x=>x.m&&x.h==fnv(process.argv[2]));if(!f)process.exit(1);const v=(j.mem||{})[f.p];if(!v||!(v[0]>0))process.exit(1);console.log(Math.round(v[0]/1024))' "$1" "${2:-http://127.0.0.1:8333/}" 2>/dev/null; }
w8 '[ "$(ev $PG "typeof oTabTip" one)" = "\"function\"" ]' 20
xdotool mousemove 3 3; timeout 0.8 tail -f /dev/null
ok "4p0. no tooltip while the mouse is away from Oracle's tabs" "$([ "$(tip)" = '""' ] && echo 1)" "$(tip)"
xdotool mousemove $(otabxy); timeout 0.5 tail -f /dev/null
w8 '[ "$(tipmem)" = true ]' 120
T1=$(tip); TF=$(grep -las '"frames"' /run/user/1000/rudolf-tabmem-o*.json 2>/dev/null | head -1)
ok "4p. the mouse rested on a tab in Oracle on Native: the tooltip names the tab (its title and its address), as on Chromium" \
   "$([ -n "$T1" ] && [ "$T1" != '""' ] && echo "$T1" | grep -q 'Test site' && echo "$T1" | grep -q '127.0.0.1:8333' && echo 1)" "$T1 | $TF"
ok "4p1. ...and its memory, from Oracle's own Chromium: rudolf-launch's trace of the tab, through rudolfd's own processes reply (oframes)" \
   "$(echo "$T1" | grep -qE 'Memory: [0-9]+(\.[0-9])? (MB|GB)' && [ -n "$TF" ] && echo 1)" "$T1 | $TF"
ok "4p2. ...the frames are a real trace: the tab's process, its Pss and the measurement's time in rudolf-launch's own file" \
   "$(grep -q '"p":[0-9]' "$TF" 2>/dev/null && grep -q '"ftime":' "$TF" 2>/dev/null && [ -n "$(tabpss "$TF")" ] && echo 1)" "$(head -c 300 "$TF" 2>/dev/null) | pss $(tabpss "$TF")"
EXP=$(tabpss "$TF"); GOT=$(echo "$T1" | sed -n 's/.*Memory: \([0-9][0-9]*\) MB.*/\1/p' | head -1)
ok "4p3. ...and the number is that process's memory as rudolfd's reply gives it (Pss ${EXP:-?} kB), rounded to megabytes" \
   "$([ -n "$EXP" ] && [ -n "$GOT" ] && [ $((GOT - EXP)) -le 1 ] && [ $((GOT - EXP)) -ge -1 ] && echo 1)" "tooltip: $T1 | pss ${EXP:-?} kB"
xdotool mousemove 3 3; timeout 0.8 tail -f /dev/null
ok "4q. ...and it hides when the mouse leaves, as on Chromium" "$([ "$(tip)" = '""' ] && echo 1)" "$(tip)"
# ---- (12.3c) a second Oracle window asked for from inside Oracle (a link opened in a new window, Ctrl+N: the page's browser()) is a
#      window of its own, of the same Chromium, as on Standard (not a second window inside Oracle's page)
ev $PG 'webOpen("http://127.0.0.1:8333/up.html"),1' one >/dev/null
w8 '[ "$(nora)" = 2 ]' 120; w8 'targets | grep -q "^webview http://127.0.0.1:8333/up.html"' 60
ok "4m. a website opened in a new window from inside Oracle (webOpen, Ctrl+N): an Oracle window of its own, of the same Chromium" "$([ "$(nora)" = 2 ] && [ "$(chromes)" = 1 ] && targets | grep -q '^webview http://127.0.0.1:8333/up.html' && [ "$(ev $PG 'wins.filter(W=>W.app=="browser").length' one)" = 1 ] && echo 1)" "$(grep '^client' $D/state) | $(targets)"
ev $PG 'location.hash.includes("url=")?(window.__oneAppClose(),1):0' >/dev/null
w8 '[ "$(nora)" = 1 ]' 60
# ---- (12.3c) the files are one: Oracle's page (Chromium's storage) and an app's window (WebKit's) see each other's saves at once
ev $PG 'launch("notepad"),1' one >/dev/null; w8 'grep -q "^client .* app=notepad" $D/state' 80; w8 '[ "$(wev notepad "typeof FSLOADED!=\"undefined\"&&FSLOADED")" = true ]' 40
ev $PG '(()=>{node(homePath("DOCUMENTS"))["LIVE59.TXT"]="from Oracle";fsSave();return 1})()' one >/dev/null
w8 '[ "$(wev notepad "String((node(homePath(\"DOCUMENTS\"))||{})[\"LIVE59.TXT\"])")" = "from Oracle" ]' 60
ok "4n. a file Oracle's page saved: in the open Notepad window's files at once (through rudolfd's mirror)" "$([ "$(wev notepad 'String((node(homePath("DOCUMENTS"))||{})["LIVE59.TXT"])')" = 'from Oracle' ] && echo 1)" "$(wev notepad 'Object.keys(node(homePath("DOCUMENTS"))||{}).join()')"
wev notepad '(()=>{node(homePath("DOCUMENTS"))["BACK59.TXT"]="from Notepad";fsSave();return 1})()' >/dev/null
w8 '[ "$(ev $PG "String((node(homePath(\"DOCUMENTS\"))||{})[\"BACK59.TXT\"])" one)" = "\"from Notepad\"" ]' 60
ok "...and one Notepad's window saved: in Oracle's page at once, neither overwriting the other" "$([ "$(ev $PG 'String((node(homePath("DOCUMENTS"))||{})["BACK59.TXT"])' one)" = '"from Notepad"' ] && [ "$(wev notepad 'String((node(homePath("DOCUMENTS"))||{})["LIVE59.TXT"])')" = 'from Oracle' ] && echo 1)" "$(ev $PG 'Object.keys(node(homePath("DOCUMENTS"))||{}).join()' one)"
# ---- (12.3c) the volume keys' indicator (rudolfd's osd event, read by whichever window's page asks first): the native desktop's, at the
#      top of the screen as on Standard, not inside that window
o=$(ev $PG 'osdEvents("osd volume 35"),document.getElementById("osd")?document.getElementById("osd").style.display:"none"' one); w8 'grep -q "^osd " $D/state' 20
ok "4o. the volume keys' indicator read by Oracle's page: drawn by the native desktop at the top of the screen, not inside Oracle's window" "$(grep -q '^osd volume 35|35% ' $D/state && [ "$o" = '"none"' ] && echo 1)" "$o | $(grep '^osd' $D/state)"
wev notepad 'window.__oneAppClose(),1' >/dev/null; w8 '! grep -q "^client .* app=notepad" $D/state' 40
# ---- the desktop page's own full screen (shell26.js's stand-in fills the page: on Standard the page is the screen)
ev $PG 'OA.main.el.requestFullscreen().then(()=>1,e=>String(e))' one >/dev/null
w8 'grep -q "^client .* full=1 .* app=browser" $D/state' 40
o=$(ev $PG '[innerWidth,innerHeight,!!document.fullscreenElement].join()' one)
ok "4e. the desktop page's own full screen in Oracle (its stand-in): Oracle's window covers the screen, as the page does on Standard" "$(grep -q '^client .* 1280 800 min=0 max=0 full=1 .* app=browser' $D/state && [ "$o" = '"1280,800,true"' ] && echo 1)" "$(grep '^client' $D/state) $o"
# (Esc where the page has the keyboard, as a person clicking it first: Oracle's status line, at the screen's foot in full screen;
# Chromium's own "press and hold Esc" notice covers the address box)
o=$(ev $PG 'Math.round(innerWidth/2)+" "+(innerHeight-8)' one | tr -d '"')
xdotool mousemove $o click 1; timeout 0.5 tail -f /dev/null; xdotool key Escape; w8 '! grep -q "^client .* full=1" $D/state' 40
o=$(ev $PG '[innerWidth,!!document.fullscreenElement].join()' one)
ok "...Esc: the page leaves it and the window is back in its frame" "$(grep -q '^client .* full=0 .* app=browser' $D/state && [ "$o" = "\"$CW,false\"" ] && echo 1)" "$(grep '^client' $D/state) $o"
# ---- (1.6.5, the owner's Asus, 2027-01-01: "The right-click menu in the browser doesn't close when I left-click anywhere else") the page's
#      right-click menu over a website: a click in the website, in another program's window or on the desktop closes it; its rows still work
menu() { ev $PG '(()=>{const m=document.querySelector(".ctx.cmenu");return m?m.textContent.slice(0,40):""})()' one; }
mopen() { xdotool mousemove $(tabxy $1 $2) click 3; w8 '[ "$(menu)" != "\"\"" ]' 20; timeout ${3:-1.3} tail -f /dev/null; }
mgone() { w8 '[ "$(menu)" = "\"\"" ]' 8; }
xdotool mousemove $(tabxy 500 150) click 1; timeout 0.5 tail -f /dev/null
mopen 300 200; m1=$(menu); mat=$(ev $PG '(()=>{const r=document.querySelector(".ctx.cmenu").getBoundingClientRect();return Math.round(r.left)+" "+Math.round(r.top)+" "+Math.round(r.bottom)+" "+innerHeight})()' one | tr -d '"'); set -- $(corg) $(tabxy 300 200) $mat
ok "4r0. the page's right-click menu opens at the pointer, whole in the window (Display scaling 125 %)" "$([ $(($5 - $3 + $1)) -ge -2 ] && [ $(($5 - $3 + $1)) -le 3 ] && [ $7 -le $8 ] && echo 1)" "window $1 $2, pointer $3 $4, menu left $5 top $6 bottom $7 of $8"
xdotool mousemove $(tabxy 120 300) click 1; mgone
ok "4r. the page's right-click menu, then a left click elsewhere in the website: it closes" "$(echo "$m1" | grep -q Page && [ "$(menu)" = '""' ] && echo 1)" "$m1 | $(menu)"
mopen 300 200; m1=$(menu); xdotool mousemove $(tabxy 120 300) click 1; mgone
ok "4r1. ...a second time, the website in use all along" "$(echo "$m1" | grep -q Page && [ "$(menu)" = '""' ] && echo 1)" "$m1 | $(menu)"
mopen 300 200 0.2; m1=$(menu); xdotool mousemove $(tabxy 120 300) click 1; mgone
ok "4r2. ...at once after it opened" "$(echo "$m1" | grep -q Page && [ "$(menu)" = '""' ] && echo 1)" "$m1 | $(menu)"
mopen 300 200; m1=$(menu); set -- $(grep "^client .* app=browser" $D/state | head -1); xdotool mousemove $(($4 + 200)) $(($5 + 18)) click 1; mgone
ok "4r3. ...a click on the window's title bar" "$(echo "$m1" | grep -q Page && [ "$(menu)" = '""' ] && echo 1)" "$m1 | $(menu)"
mopen 300 200; m1=$(menu); xdotool mousemove 1270 700 click 1; mgone
ok "4r4. ...a click on the desktop" "$(echo "$m1" | grep -q Page && [ "$(menu)" = '""' ] && echo 1)" "$m1 | $(menu)"
xdotool mousemove $(tabxy 120 300) click 1; timeout 0.5 tail -f /dev/null
mopen 300 200; m1=$(menu); xdotool mousemove 600 782 click 1; mgone
ok "4r4b. ...a click on the taskbar" "$(echo "$m1" | grep -q Page && [ "$(menu)" = '""' ] && echo 1)" "$m1 | $(menu)"
mopen 300 200; xdotool mousemove $(tabxy 200 120) click 3; timeout 1.5 tail -f /dev/null
ok "4r5. a right click elsewhere in the website: the menu is there for the new place" "$(menu | grep -q Page && [ "$(ev $PG 'document.querySelectorAll(".ctx.cmenu").length' one)" = 1 ] && echo 1)" "$(menu)"
xdotool key Escape; mgone; ok "4r6. ...and Escape closes it" "$([ "$(menu)" = '""' ] && echo 1)" "$(menu)"
mopen 300 200; o=$(ev $PG '(()=>{const r=[...document.querySelectorAll(".ctx.cmenu .cmi")].find(e=>/Copy address/.test(e.textContent)).getBoundingClientRect();return Math.round(r.left+20)+" "+Math.round(r.top+r.height/2)})()' one | tr -d '"'); set -- $(corg) $o; xdotool mousemove $(($1 + $3)) $(($2 + $4)) click 1; mgone; timeout 0.5 tail -f /dev/null
ok "4r7. a row of it still does what it says: Copy address" "$([ "$(menu)" = '""' ] && [ "$(clip)" = 'http://127.0.0.1:8333/' ] && echo 1)" "$(menu) | $(clip)"
# ---- the keys (keys56.js's rules; Chromium's own Ctrl+W, T, N, Q and Alt+F4 handed over as on Standard, rudolf-display's desk_key)
# (the website of 4, its tab with the shell's script (its title, "Test site", comes from it))
w8 '[ "$(ev $PG "[...document.querySelectorAll(\".otab\")].some(t=>t.textContent.startsWith(\"Test site\"))" one)" = true ]' 20
ev $PG 'window.__tk=[];addEventListener("message",e=>{const m=e.data||{};if(m.rudolfShell=="tabev"&&m.ev=="keys")__tk.push(m.k)});OA.main.focus(),1' one >/dev/null
timeout 1 tail -f /dev/null; xdotool mousemove $(tabxy 500 150) click 1; timeout 1 tail -f /dev/null
n0=$(ntabs); xdotool key ctrl+t; w8 '[ "$(ntabs)" = $((n0 + 1)) ]' 20
ok "4f. Ctrl+T in a website in Oracle: a new tab (as on Standard), Chromium's own Ctrl+T not acting" "$([ "$(ntabs)" = $((n0 + 1)) ] && [ "$(nora)" = 1 ] && [ "$(chromes)" = 1 ] && echo 1)" "$n0 $(ntabs) $(nora) $(chromes) keys $(ev $PG '__tk.join()' one) at $(tabxy 500 150) $(ev $PG '[...document.querySelectorAll(".otab")].map(t=>t.textContent).join("|")' one)"
# (back to the website's tab, the front window's first: a click on it, then on the page)
set -- $(corg); o=$(ev $PG '(()=>{const W=wins.filter(W=>W.app=="browser"&&W.el.isConnected).sort((a,b)=>(+a.el.style.zIndex||0)-(+b.el.style.zIndex||0)).pop();const r=[...W.el.querySelectorAll(".otab")].find(t=>t.textContent.startsWith("Test site")).getBoundingClientRect();return Math.round(r.left+20)+" "+Math.round(r.top+r.height/2)})()' one | tr -d '"'); set -- $1 $2 $o
xdotool mousemove $(($1 + $3)) $(($2 + $4)) click 1; timeout 1 tail -f /dev/null; xdotool mousemove $(tabxy 500 150) click 1; timeout 0.5 tail -f /dev/null; xdotool key ctrl+w
w8 '[ "$(ntabs)" = $n0 ]' 20; timeout 1 tail -f /dev/null
ok "...Ctrl+W in a website: its tab closes; Oracle's window and Chromium stay (before: Chromium closed the window, and with it Chromium)" "$([ "$(ntabs)" = $n0 ] && [ "$(nora)" = 1 ] && [ "$(chromes)" = 1 ] && ! targets | grep -q '^webview http://127.0.0.1:8333/$' && echo 1)" "$(ntabs) $(nora) $(chromes) keys $(ev $PG '__tk.join()' one) $(targets)"
xdotool mousemove $(adxy) click 1; timeout 0.5 tail -f /dev/null; xdotool key ctrl+shift+n
w8 'grep -q "^client .* app=browser .*(Private)" $D/state' 80
ok "...Ctrl+Shift+N in Oracle: a private window of its own (as on Standard), of the same Chromium" "$(grep -q '^client .* app=browser .*(Private)' $D/state && [ "$(nora)" = 2 ] && [ "$(chromes)" = 1 ] && echo 1)" "$(grep '^client' $D/state) $(chromes)"
P2=$(grep "^client .* app=browser .*(Private)" $D/state | head -1); if [ -n "$P2" ]; then set -- $P2; xdotool mousemove $(($4 + $6 - 10)) $(($5 + 17)) click 1; w8 '[ "$(nora)" = 1 ]' 40; fi
xdotool mousemove $(adxy) click 1; timeout 0.5 tail -f /dev/null; xdotool key ctrl+q; timeout 1.5 tail -f /dev/null
ok "...Ctrl+Q: Chromium does not quit (every Oracle window went with it)" "$([ "$(nora)" = 1 ] && [ "$(chromes)" = 1 ] && echo 1)" "$(nora) $(chromes)"
# (1.6.0, the owner's Vivobook, 2026-11-17: "Oracle does not use the browser shortcuts (Ctrl+T/W/N)" on Native, passing here) the
# laptop's desktop is busy now and then (a catalogue read, a page's work): Ctrl+T pressed and let go before the window manager reads
# the T it took. Stood in for by stopping rudolf-native while the keys are pressed and let go, then letting it go on.
RNP=$(pgrep -f "^$T/rudolf-native" | head -1)
ev $PG 'OA.main.oNewTab("http://127.0.0.1:8333/"),1' one >/dev/null
w8 'targets | grep -q "^webview http://127.0.0.1:8333/$"' 60; w8 '[ "$(ev $PG "[...document.querySelectorAll(\".otab\")].some(t=>t.textContent.startsWith(\"Test site\"))" one)" = true ]' 20; timeout 1 tail -f /dev/null
xdotool mousemove $(tabxy 500 150) click 1; timeout 1 tail -f /dev/null
n0=$(ntabs); kill -STOP $RNP; xdotool keydown ctrl keydown t; timeout 0.15 tail -f /dev/null; xdotool keyup t keyup ctrl; timeout 0.4 tail -f /dev/null; kill -CONT $RNP
w8 '[ "$(ntabs)" = $((n0 + 1)) ]' 20
ok "4f2. Ctrl+T in a website in Oracle while the desktop is busy (the keys let go before it reads them): still a new tab" "$([ "$(ntabs)" = $((n0 + 1)) ] && [ "$(nora)" = 1 ] && [ "$(chromes)" = 1 ] && echo 1)" "$n0 $(ntabs) $(nora) $(chromes) keys $(ev $PG '__tk.join()' one) $(grep -a 'Oracle.s key' $T/native.log | tail -1)"
# (back to the website's tab: its tab, then the page)
set -- $(corg); o=$(ev $PG '(()=>{const W=wins.filter(W=>W.app=="browser"&&W.el.isConnected).sort((a,b)=>(+a.el.style.zIndex||0)-(+b.el.style.zIndex||0)).pop();const r=[...W.el.querySelectorAll(".otab")].find(t=>t.textContent.startsWith("Test site")).getBoundingClientRect();return Math.round(r.left+20)+" "+Math.round(r.top+r.height/2)})()' one | tr -d '"'); set -- $1 $2 $o
xdotool mousemove $(($1 + $3)) $(($2 + $4)) click 1; timeout 1 tail -f /dev/null; xdotool mousemove $(tabxy 500 150) click 1; timeout 0.5 tail -f /dev/null
n1=$(ntabs); kill -STOP $RNP; xdotool keydown ctrl keydown w; timeout 0.15 tail -f /dev/null; xdotool keyup w keyup ctrl; timeout 0.4 tail -f /dev/null; kill -CONT $RNP
w8 '[ "$(ntabs)" = $((n1 - 1)) ]' 20; timeout 1 tail -f /dev/null
ok "...and Ctrl+W: the website's tab closes, Oracle's window and Chromium stay" "$([ "$(ntabs)" = $((n1 - 1)) ] && [ "$(nora)" = 1 ] && [ "$(chromes)" = 1 ] && ! targets | grep -q '^webview http://127.0.0.1:8333/$' && echo 1)" "$n1 $(ntabs) $(nora) $(chromes) keys $(ev $PG '__tk.join()' one)"
# ---- the clipboard: copied in Oracle, pasted in a WebKit window (Notepad), copied there, pasted back in Oracle
ev $PG 'OA.main.oNewTab("http://127.0.0.1:8333/up.html"),1' one >/dev/null
w8 'targets | grep -q "^webview http://127.0.0.1:8333/up.html"' 60; timeout 1.5 tail -f /dev/null
xdotool mousemove $(tabxy 100 120) click 1; timeout 0.5 tail -f /dev/null
xdotool type --delay 20 "copied in Oracle"; xdotool key ctrl+a ctrl+c; timeout 0.5 tail -f /dev/null
ev $PG 'launch("notepad"),1' one >/dev/null; w8 'grep -q "^client .* app=notepad" $D/state' 80; timeout 1.5 tail -f /dev/null
NL=$(grep "^client .* app=notepad" $D/state | head -1); set -- $NL; xdotool mousemove $(($4 + $6 / 2)) $(($5 + $7 / 2)) click 1; timeout 0.5 tail -f /dev/null
xdotool key ctrl+v; xdotool type --delay 20 " and back"; xdotool key ctrl+a ctrl+c; timeout 0.5 tail -f /dev/null; xclose notepad
# (Notepad's text is not saved, so its ✕ asks "1 document has changes that are not saved. Close anyway?" over the screen: answered
# Close, as a person leaving the text. Unanswered, that question covered the screen and took every click after it: 4h, the taskbar's
# microphone and volume, the pin in 5, 7 and 8, the file input in 9)
if grep -q "^client .* app=notepad" $D/state; then wev notepad '([...document.querySelectorAll(".rmodal button")].find(b=>b.textContent=="Close")||{click(){}}).click(),1' >/dev/null; w8 '! grep -q "^client .* app=notepad" $D/state' 40; fi
ev http://127.0.0.1:8333/up.html 't.value="";1' >/dev/null; xdotool mousemove $(tabxy 100 120) click 1; timeout 0.5 tail -f /dev/null; xdotool key ctrl+v; timeout 0.5 tail -f /dev/null
o=$(ev http://127.0.0.1:8333/up.html 't.value')
ok "4g. the clipboard: copied in Oracle, pasted into Notepad (a WebKit window) and copied there, pasted back in Oracle" "$([ "$o" = '"copied in Oracle and back"' ] && echo 1)" "$o"
# ---- the devlink's screenshot (rudolfd's /api/screenshot: rudolf-display --shot, the X screen) shows Oracle's window
$T/rdisp --shot > $T/shot.ppm 2>/dev/null; set -- $(tabxy 500 150)
p=$(convert $T/shot.ppm -format "%[fx:int(255*p{$1,$2}.r)] %[fx:int(255*p{$1,$2}.g)] %[fx:int(255*p{$1,$2}.b)]" info: 2>&1)
ok "4h. the devlink's screenshot (rudolf-display --shot) shows Oracle's window with its website" "$([ "$p" = '51 170 119' ] && echo 1)" "$p at $1,$2"
# ---- a download: Chromium saves it where Rudolf OS's policy says (Downloads/.incoming); Oracle's page files it into the account's
# Downloads, about:downloads and the notification saying so, as on Standard (nothing on the taskbar there); a WebKit window open
# meanwhile leaves it to Oracle (one page takes each file)
if [ -n "$POL" ]; then
ev $PG 'launch("notepad"),1' one >/dev/null; w8 'grep -q "^client .* app=notepad" $D/state' 80; timeout 2 tail -f /dev/null
: > $D/calls; ev http://127.0.0.1:8333/up.html 'dl.click(),1' >/dev/null
w8 'grep -q "^toast .*|Downloaded" $D/state' 80; TOAST=$(grep "^toast .*|Downloaded" $D/state)
o=$(ev $PG 'JSON.stringify((DLS.filter(r=>r.n=="NOTES59.TXT").pop()||{}).st||"")+" "+JSON.stringify((node(downloadsPath())||{})["NOTES59.TXT"]||"")' one)
ok "4i. a download in Oracle: Chromium saves it in Downloads/.incoming, Oracle's page files it into the account's Downloads (about:downloads: saved)" "$(echo "$o" | grep -q 'saved.*A download from Oracle' && [ -z "$(ls -A /run/rudolf/dl/.incoming)" ] && echo 1)" "$o | $(ls -A /run/rudolf/dl/.incoming) | $(grep 'dl/' $D/calls | sort | uniq -c | head)"
ok "...its notification is the native shell's pop-up, as from any window; the native taskbar shows no download (as Standard's)" "$([ -n "$TOAST" ] && ! grep -q '^hit dl' $D/state && echo 1)" "$(grep -E '^(toast|notes)' $D/state)"
ok "...and only Oracle's page took the file (the WebKit window did not ask for it)" "$(grep -q 'dl/read.*\[chrome\]' $D/calls && ! grep -q 'dl/\(incoming\|read\|file\).*\[webkit\]' $D/calls && echo 1)" "$(grep 'dl/' $D/calls | sort | uniq -c)"
xclose notepad
# ---- Open with, from Oracle: the app chosen in Oracle's dialog opens the file in a window of its own (on Standard: a desktop window)
ev $PG 'openWith(downloadsPath().concat("NOTES59.TXT")),1' one >/dev/null
ev $PG '[...document.querySelectorAll(".rmodal .owb")].find(b=>/Notepad/.test(b.textContent)).click(),1' one >/dev/null
w8 'grep -q "^client .* app=notepad NOTES59.TXT - Notepad" $D/state' 80
ok "4k. Open with in Oracle (Notepad): the file in a window of its own, not inside Oracle's page" "$(grep -q '^client .* app=notepad NOTES59.TXT - Notepad' $D/state && [ "$(ev $PG 'wins.filter(W=>W.app=="notepad").length' one)" = 0 ] && echo 1)" "$(grep '^client' $D/state) $(ev $PG 'wins.map(W=>W.app).join()' one)"
xclose notepad
else echo "SKIP 4i, 4k: no Chromium policy folder here (/etc/chromium/policies or /etc/opt/chrome_for_testing/policies)"; fi
# ---- a call in Oracle: the microphone (rudolfd's /api/mic: the sound server's recording apps) and the volume (/api/volume)
if [ -s $D/hotkey ]; then
o=$(ev http://127.0.0.1:8333/up.html 'navigator.mediaDevices.getUserMedia({audio:true}).then(s=>{window.__s=s;return "ok"},e=>"ERR "+e)')
w8 'grep -q "^mic [1-9][0-9]* 0" $D/state && grep -q "^hit call " $D/state' 40
ok "4j. a call in Oracle (its website records from the microphone): the native taskbar's 🎙️, as for a WebKit window's call" "$([ "$o" = '"ok"' ] && grep -q '^mic [1-9][0-9]* 0' $D/state && grep -q '^hit call ' $D/state && echo 1)" "$o $(grep '^mic' $D/state) $(pactl list source-outputs short)"
xdotool mousemove $(hit call -) click 1; w8 'grep -q "^mic [1-9][0-9]* 1" $D/state' 20
ok "...its click mutes the microphone for everything (the sound server's), Oracle's call too" "$(grep -q '^mic [1-9][0-9]* 1' $D/state && pactl get-source-mute @DEFAULT_SOURCE@ | grep -q yes && echo 1)" "$(grep '^mic' $D/state) $(pactl get-source-mute @DEFAULT_SOURCE@)"
ev http://127.0.0.1:8333/up.html '(()=>{const c=new AudioContext(),o=c.createOscillator();o.connect(c.destination);o.start();window.__c=c;return c.state})()' >/dev/null
pactl set-sink-volume @DEFAULT_SINK@ 40%; timeout 1 tail -f /dev/null
xdotool mousemove $(hit vol -) click 1; w8 'grep -q "^fly vol" $D/state' 20
FLY=$(grep "^fly vol" $D/state); M=$(grep "^flybtn mute" $D/state | cut -d' ' -f3-)
ok "...Oracle's sound plays through the system's output, whose volume the taskbar's pop-up shows (40 %)" "$(pactl list sink-inputs | grep -q 'application.name = "Chromium"' && echo "$FLY" | grep -q ' 40 0$' && echo 1)" "$FLY | $(pactl list sink-inputs | grep -E 'Sink:|application.name')"
[ -n "$M" ] && xdotool mousemove $M click 1; timeout 1 tail -f /dev/null
ok "...and mutes it (Oracle's sound with it)" "$(pactl get-sink-mute @DEFAULT_SINK@ | grep -q yes && echo 1)" "$(pactl get-sink-mute @DEFAULT_SINK@) $(grep '^fly' $D/state)"
xdotool key Escape; pactl set-sink-mute @DEFAULT_SINK@ 0; pactl set-source-mute @DEFAULT_SOURCE@ 0
ev http://127.0.0.1:8333/up.html '__s.getTracks().forEach(t=>t.stop()),__c.close(),1' >/dev/null
w8 'grep -q "^mic 0" $D/state' 40
ok "...the call ended: the 🎙️ goes" "$(grep -q '^mic 0' $D/state && ! grep -q '^hit call ' $D/state && echo 1)" "$(grep '^mic' $D/state)"
else echo "SKIP 4j: no sound server (pulseaudio, pactl)"; fi
# ---- a website's file input: with Rudolf OS's policy no file dialog, as on Standard (websites cannot open the system's file dialog)
if [ -n "$POL" ]; then
n1=$(grep -c "^client " $D/state); xdotool mousemove $(tabxy 60 30) click 1; timeout 3 tail -f /dev/null
ok "4l. a website's file input in Oracle, with Rudolf OS's Chromium policy: no file dialog opens, as on Standard" "$([ "$(grep -c '^client ' $D/state)" = "$n1" ] && echo 1)" "$(grep '^client ' $D/state)"
fi
# ---- a second window: the pin's Open a new window, in the same Chromium (the pin itself brings Oracle to the front)
xdotool mousemove $(hit pin browser) click 1; timeout 2 tail -f /dev/null; n1=$(grep -c "^client .* app=browser" $D/state)
xdotool mousemove $(hit pin browser) click 3; w8 'grep -q "^cmitem .*pnew:browser" $D/state' 40
P=$(grep "^cmitem .*pnew:browser" $D/state | head -1 | awk '{print $2, $3}'); cl=$(grep "^cmitem .*pclose:browser" $D/state | awk '{print $4}'); xdotool mousemove $P click 1
w8 '[ "$(grep -c "^client .* app=browser" $D/state)" = 2 ]' 120
ok "5. the pin while Oracle is open: Oracle to the front (no second window); its menu's Close all windows not greyed" "$([ "$n1" = 1 ] && [ "$cl" = 0 ] && echo 1)" "$n1 $cl"
ok "...its Open a new window: a second Oracle window, of the same Chromium" "$([ "$(grep -c '^client .* app=browser' $D/state)" = 2 ] && [ "$(chromes)" = 1 ] && [ "$(targets | grep -c '^app isolated-app://')" = 2 ] && echo 1)" "$(grep '^client' $D/state) | chromes $(chromes) | $(targets) | menu: $P $(grep '^cmitem' $D/state | head -8)"
# (a download that waits halfway, and words copied in Oracle, before its windows close)
if [ -n "$POL" ]; then ev http://127.0.0.1:8333/up.html 'location.href="/slow59.txt",1' >/dev/null; w8 'ls /run/rudolf/dl/.incoming | grep -q crdownload' 40; fi
# (its window to the front first, by its title: the new Oracle window is over it, and Chromium lets a page copy only in front)
set -- $(grep "^client .* app=browser .*Upload" $D/state | head -1); [ -n "$1" ] && { xdotool mousemove $(($4 + $6 / 2)) $(($5 + 8)) click 1; w8 'grep -q "^client .* focus=1 app=browser .*Upload" $D/state' 40; }
ev http://127.0.0.1:8333/up.html '(()=>{t.value="last words";t.select();return document.execCommand("copy")})()' >/dev/null; w8 '[ "$(clip)" = "last words" ]' 20
# ---- the windows closed: Chromium goes with the last (one by the page's own ✕, the other by the frame's)
ev http://127.0.0.1:8080/ 'window.__oneAppClose(),1' one >/dev/null
w8 '[ "$(grep -c "^client .* app=browser" $D/state)" -le 1 ]' 60; timeout 1 tail -f /dev/null
timeout 1 tail -f /dev/null
for try in 1 2 3; do F2=$(grep "^client .* app=browser" $D/state | head -1); [ -n "$F2" ] || break; set -- $F2; xdotool mousemove $(($4 + $6 - 10)) $(($5 + 17)); timeout 0.3 tail -f /dev/null; xdotool click 1
	w8 '! grep -q "^client .* app=browser" $D/state' 40 && break; done
w8 '[ "$(grep -c "^client .* app=browser" $D/state)" = 0 ]' 120
if [ -n "$POL" ]; then
ok "6c. a download still arriving when Oracle's last window closed: the window went (off the screen and the taskbar), Chromium waits for it (as on Standard, where it never closes), without asking" "$([ "$(grep -c '^client .* app=browser' $D/state)" = 0 ] && [ "$(grep -c '^hit win ' $D/state)" = "$(grep -c '^client ' $D/state)" ] && grep -q 'Chromium waits for them' $T/native.log && [ "$(chromes)" = 1 ] && echo 1)" "chromes $(chromes) | $(ls /run/rudolf/dl/.incoming) | $(grep '^hit win' $D/state) | $(grep 'rudolf-launch' $T/native.log | tail -3)"
: > $T/site/go59; w8 '[ "$(chromes)" = 0 ]' 120
ok "...once it has arrived Oracle's page files it into Downloads (as the desktop does on Standard), then Chromium closes" "$([ "$(chromes)" = 0 ] && grep -q 'the downloads have finished' $T/native.log && [ -z "$(ls -A /run/rudolf/dl/.incoming)" ] && grep -q 'dl/read?name=slow59.txt' $D/calls && echo 1)" "chromes $(chromes) | $(ls -A /run/rudolf/dl/.incoming) | $(grep 'slow59' $D/calls | tail -3) | $(grep 'rudolf-launch' $T/native.log | tail -3)"
fi
# (Chromium gone first, as the case says: while it closes it still holds the clipboard and answers nobody, so a read right then waits.
#  Reproduced 2026-12-24 without a Chromium policy folder, as on GitHub's runner, where nothing before this waits for it: that read is
#  what stood still for 60 minutes. And gone as rudolf-native knows it (its state's "oracle 0"): it puts the words back as it writes
#  that, which on a slower computer is a moment after the last process has gone. Read once, so a failure names what was read.)
w8 '[ "$(chromes)" = 0 ] && [ "$(st oracle | cut -d" " -f1)" = 0 ]' 120
t0=$(date +%s%3N); v=$(clip); t1=$(date +%s%3N)
ok "6b. words copied in Oracle stay on the clipboard after Oracle (and Chromium) closed, as on Standard" "$([ "$v" = 'last words' ] && echo 1)" "read '$v' in $((t1-t0)) ms, then '$(clip)' | oracle $(st oracle) | chromes $(chromes)"
w8 '[ "$(st oracle | cut -d" " -f1)" = 0 ] && [ "$(chromes)" = 0 ]' 80
ok "6. Oracle's windows closed (the app's own ✕, the frame's ✕): they go, and Chromium with the last" "$([ "$(grep -c '^client .* app=browser' $D/state)" = 0 ] && [ "$(chromes)" = 0 ] && [ "$(st oracle | cut -d' ' -f1)" = 0 ] && echo 1)" "$(grep '^client' $D/state) | $(st oracle) | $(pgrep -af RudolfOracle | grep -v -- --type= | head -3)"
# (from here without Rudolf OS's Chromium policy: 9 below, where Chromium's own file dialog opened before #937)
for p in $POL; do rm -f $p/rudolf.json; done
# ---- again: the same profile, the cookie still there
xdotool mousemove $(hit pin browser) click 1
w8 '[ "$(ev http://127.0.0.1:8080/ "typeof rtOn==\"function\"&&rtOn()&&!!OA.main")" = true ]' 120
ev http://127.0.0.1:8080/ 'OA.main.oNewTab("http://127.0.0.1:8333/"),1' >/dev/null
w8 'targets | grep -q "^webview http://127.0.0.1:8333/"' 80; timeout 1 tail -f /dev/null
o=$(ev http://127.0.0.1:8333/ 'document.cookie')
ok "7. Oracle opened again: Chromium started again with the same profile, the site's sign-in (its cookie) kept" "$([ "$o" = '"oracle59=kept"' ] && [ "$(chromes)" = 1 ] && echo 1)" "$o $(targets)"
# ---- (1.6.3 Part 22 item 3, #937) a website's file input in Oracle, here without Rudolf OS's policy (where Chromium's own dialog
# opened before): the desktop's own dialog, never Chromium's. rudolf-launch keeps Chromium's dialog from opening and leaves the
# question in the portal's folder (/run/rudolf/portal/req: from Oracle, the site named, open), which the desktop draws; no window
# of Chromium's own appears. Answered Cancel, as rudolfd writes the desktop's answer (iso/qt/native/orafile163_t.js does the rest)
ev $PG 'OA.main.oNewTab("http://127.0.0.1:8333/up.html"),1' one >/dev/null; w8 'targets | grep -q "^webview http://127.0.0.1:8333/up.html"' 60; timeout 1 tail -f /dev/null
n1=$(grep -c "^client " $D/state); xdotool mousemove $(tabxy 60 30) click 1
w8 'ls /run/rudolf/portal/req | grep -q "\.json$"' 40; timeout 1 tail -f /dev/null
Q=$(ls /run/rudolf/portal/req/*.json 2>/dev/null | head -1); R=$(cat "$Q" 2>/dev/null)
ok "9. a website's file input in Oracle (without Rudolf OS's policy): the desktop is asked (a question in the portal's folder), not Chromium's own dialog" "$(echo "$R" | grep -q '"from":"oracle","site":"127.0.0.1:8333"' && echo "$R" | grep -q '"kind":"open"' && echo 1)" "$R | $(ls /run/rudolf/portal/req) | $(grep -a 'chooser\|portal' $T/native.log | tail -3)"
ok "...and no window of Chromium's own: nothing new on the screen or the taskbar" "$([ "$(grep -c '^client ' $D/state)" = "$n1" ] && echo 1)" "$(grep '^client ' $D/state)"
[ -n "$Q" ] && { id=$(basename "$Q" .json); printf '{"response":1}' > /run/rudolf/portal/resp/$id.json.tmp && mv /run/rudolf/portal/resp/$id.json.tmp /run/rudolf/portal/resp/$id.json; rm -f "$Q"; }
ev http://127.0.0.1:8080/ 'window.__oneAppClose(),1' >/dev/null
w8 '[ "$(chromes)" = 0 ] && [ "$(st oracle | cut -d" " -f1)" = 0 ]' 80
# ---- without Chromium: Oracle's WebKit window, as before, said once
printf 'nothing\n' > $T/oracle-chrome
xdotool mousemove $(hit pin browser) click 1
w8 'grep -q "^app browser " $D/state' 120
ok "8. without Rudolf's Chromium: Oracle's WebKit window, as before (the page told: nochrome=1)" "$(grep -q '^app browser ' $D/state && [ "$(chromes)" = 0 ] && grep -q 'Oracle: .* names no Chromium or shell' $T/native.log && echo 1)" "$(grep '^app ' $D/state) $(tail -3 $T/native.log)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
