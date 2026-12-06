#!/bin/sh
# 1.6.3 (the owner's photo, 2026-12-05 13:18 UTC): Starport GE, full screen, showed Wine's "bitmap load fail" box with its title
# bar drawn and a blank inside on Native -- no text, no OK -- while Chromium mode drew the same kind of box with its text and OK.
# Notepad draws fully on Native, so it is a box owned by a full-screen DirectDraw (exclusive) window. This test builds that shape
# with nothing of the game (fixtures/winbox163.c: a window full screen through DirectDraw, its primary surface filled, then
# MessageBoxA), runs it in Debian's Wine under rudolf-native as the window manager on Xvfb, as the native tests run it, and
# photographs the box: its inside must hold its own face and its text. "plain" (the same full-screen window without DirectDraw)
# and "small" (a 400x300 window) are the controls: they drew on main too, so they must keep drawing.
# Run as root in Debian trixie (winebox163-check.yml's container) or as any user locally; with root, Wine runs as the test user
# `winbox` (Wine as root is not what an account gets). Needs: gcc and pkg-config with gtk+-3.0 and webkit2gtk-4.1 (rudolf-native),
# mingw-w64 (the fixture), Wine, Xvfb, xdotool, x11-utils, ImageMagick, python3 with PIL, node (fixtures/deskls.js), and iso/www
# built (the shell's page).   MINGW=i686-w64-mingw32-gcc-14-posix for a mingw unpacked by hand; SHOTS=DIR keeps the photographs.
# It starts only its own Xvfb and stand-in rudolfd, and stops only what it started.
set -u
H=$(cd "$(dirname "$0")" && pwd); R=$(cd "$H/../../.." && pwd)
MINGW=${MINGW:-i686-w64-mingw32-gcc}
T=$(mktemp -d /tmp/winebox163.XXXXXX); chmod 755 "$T"
D=$T/d; PORT=8759; DSP=:107; PASS=0; FAIL=0
ok() { if [ "$2" = 1 ]; then PASS=$((PASS+1)); echo "ok $1"; else FAIL=$((FAIL+1)); echo "FAIL $1"; echo "   got: $3"; fi; }
for c in "$MINGW" wine Xvfb xdotool python3 node gcc pkg-config; do
	command -v "$c" >/dev/null 2>&1 || { echo "SKIP: needs $c"; rm -rf "$T"; exit 0; }
done
pkg-config --exists webkit2gtk-4.1 gtk+-3.0 || { echo "SKIP: needs WebKitGTK's and GTK's headers"; rm -rf "$T"; exit 0; }
python3 -c 'import PIL' 2>/dev/null || { echo "SKIP: needs python3's PIL"; rm -rf "$T"; exit 0; }
[ -f "$R/iso/www/index.html" ] || { echo "SKIP: needs iso/www built"; rm -rf "$T"; exit 0; }
# (root: Wine as an account's own user, as winwhite163_t.sh runs it)
WUSER=
if [ "$(id -u)" = 0 ]; then WUSER=winbox; id "$WUSER" >/dev/null 2>&1 || useradd -m "$WUSER"; fi
asuser() { if [ -n "$WUSER" ]; then su "$WUSER" -s /bin/sh -c "$*"; else sh -c "$*"; fi; }
mkdir -p "$D"
echo "- building rudolf-native and the fixture"
gcc -O2 -Wall -Wno-misleading-indentation -Wno-deprecated-declarations -o "$T/rudolf-native" "$R/iso/sys/rudolf-native.c" \
	$(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm 2>"$T/cc" || { cat "$T/cc"; echo "FAIL build"; rm -rf "$T"; exit 1; }
"$MINGW" -O2 -o "$T/winbox163.exe" "$H/fixtures/winbox163.c" -lddraw -lgdi32 -luser32 -mwindows || { echo "FAIL fixture's build"; rm -rf "$T"; exit 1; }
node "$R/iso/qt/host/fixtures/deskls.js" "$D/ls.json" "$D/keys.json" >/dev/null || { echo "FAIL fixtures/deskls.js"; rm -rf "$T"; exit 1; }
python3 - "$D" <<'PY' || { echo "FAIL the session"; rm -rf "$T"; exit 1; }
import json, sys
k = json.load(open(sys.argv[1] + '/keys.json'))['Ann']
json.dump({'ok': True, 'id': k['id'], 'n': 'Ann', 'r': 'admin', 'pk': k['pk'], 'fk': k['fk']}, open(sys.argv[1] + '/session', 'w'))
PY
chmod 755 "$T"; chmod 644 "$D"/*.json; mkdir -p "$D/pfx"; [ -n "$WUSER" ] && chown -R "$WUSER" "$D/pfx"
echo "- the stand-in rudolfd, Xvfb, and rudolf-native as the window manager"
python3 "$R/iso/qt/native/same_rd.py" $PORT "$D" >"$T/rd.log" 2>&1 & RDP=$!
Xvfb $DSP -screen 0 1920x1080x24 -nolisten tcp >"$T/xvfb.log" 2>&1 & XP=$!
i=0; while [ $i -lt 60 ]; do DISPLAY=$DSP xdotool getmouselocation >/dev/null 2>&1 && break; timeout 0.25 tail -f /dev/null; i=$((i+1)); done
HOME=$D DISPLAY=$DSP RUDOLF_NATIVE_STATE=$D/state LIBGL_ALWAYS_SOFTWARE=1 TZ=UTC \
	"$T/rudolf-native" --size=1920x1080 --draw=soft --base=http://127.0.0.1:$PORT >"$T/native.log" 2>&1 & NP=$!
i=0; while [ $i -lt 240 ]; do grep -q '^user Ann' "$D/state" 2>/dev/null && break; timeout 0.5 tail -f /dev/null; i=$((i+1)); done
if ! grep -q '^user Ann' "$D/state" 2>/dev/null; then
	echo "FAIL Native did not come up signed in"; tail -5 "$T/native.log"
	kill $NP $RDP $XP 2>/dev/null; wait 2>/dev/null; rm -rf "$T"; exit 1
fi
sleep 3
# measure NAME: the box's own pixels in its client's place, the screen's photograph being OUT/box-NAME.png
measure() {
	python3 - "$DSP" "$1" "${SHOTS:-}" "$T" <<'PY'
import subprocess, sys, os, json
from PIL import Image
dsp, name, shots, T = sys.argv[1:5]
env = {'DISPLAY': dsp, 'PATH': '/usr/bin:/bin:/usr/local/bin'}
ids = subprocess.run(['xdotool', 'search', '--name', '^box$'], capture_output=True, text=True, env=env).stdout.split()
cid = ids[0] if ids else None
if not cid:
    print(json.dumps({'found': False})); raise SystemExit(0)
g = subprocess.run(['xwininfo', '-id', cid], capture_output=True, text=True, env=env).stdout
def f(k):
    for l in g.splitlines():
        if k in l: return int(l.split(':')[1])
x, y, w, h = f('Absolute upper-left X'), f('Absolute upper-left Y'), f('Width'), f('Height')
png = os.path.join(T, 'shot-%s.png' % name)
subprocess.run(['import', '-window', 'root', png], env=env)
if shots:
    os.makedirs(shots, exist_ok=True); subprocess.run(['cp', png, os.path.join(shots, 'box-%s.png' % name)])
im = Image.open(png).convert('RGB'); face = text = n = 0
for yy in range(max(0, y), min(im.height, y + h)):
    for xx in range(max(0, x), min(im.width, x + w)):
        p = im.getpixel((xx, yy)); n += 1
        r, gg, b = p
        if abs(r - gg) < 6 and abs(gg - b) < 6 and 225 <= r <= 250: face += 1     # the box's own face
        if max(p) < 80: text += 1                                                # its text and OK's, never the game's (32,64,128)
print(json.dumps({'found': True, 'w': w, 'h': h, 'face': face, 'text': text, 'pixels': n}))
PY
}
# run NAME MODE: the fixture in Wine over this desktop, then its box photographed; prints the measurement
run() {
	asuser "HOME=$D DISPLAY=$DSP WINEPREFIX=$D/pfx WINEDEBUG=err+all,fixme-all timeout 180 wine $T/winbox163.exe 1200 $2" >"$T/wine-$1.log" 2>&1 &
	WP=$!
	i=0; while [ $i -lt 300 ]; do DISPLAY=$DSP xdotool search --name '^box$' >/dev/null 2>&1 && break; timeout 0.3 tail -f /dev/null; i=$((i+1)); done
	sleep 2
	measure "$1"
	kill $WP 2>/dev/null; wait $WP 2>/dev/null
	sleep 1
}
echo "- the game's own shape: full screen through DirectDraw, then the box"
M=$(run ddraw ddraw)
echo "   $M"
ok "1. the box over the full-screen DirectDraw window shows its own face and its text (the owner's photo)" \
	"$(echo "$M" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(1 if d.get("found") and d["face"] >= 1000 and d["text"] >= 20 else 0)')" "$M"
M=$(run plain plain)
echo "   $M"
ok "2. ...and the same full-screen window without DirectDraw still draws its box" \
	"$(echo "$M" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(1 if d.get("found") and d["face"] >= 1000 and d["text"] >= 20 else 0)')" "$M"
M=$(run small small)
echo "   $M"
ok "3. ...and a box over an ordinary 400x300 window still draws" \
	"$(echo "$M" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(1 if d.get("found") and d["face"] >= 1000 and d["text"] >= 20 else 0)')" "$M"
kill $NP $RDP $XP 2>/dev/null; wait 2>/dev/null
[ -n "${SHOTS:-}" ] && echo "photographs: $SHOTS"
rm -rf "$T/d"; rm -rf "$T"
echo "$PASS passed, $FAIL failed"; [ $FAIL = 0 ]
