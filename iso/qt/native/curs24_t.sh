#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 24): rudolf-native draws its own cursors from the account's theme (rudolf-cursor's Xcursor
# files in the desktop's copy), by name, instead of X's font cursors: the root's arrow is the theme's file's own picture, its
# size and hotspot too, and the display's own arrow (what it was without a theme) is not. An X test reads the cursor the
# display is drawing with XFixes (xfixcur.c); the picture it compares with is the theme file's 24 px image, drawn from the same
# CURS shapes the page draws (mkcursor.py --check, and shell2/curs24_t.js for the page's pixels), under same_t.sh's 2 % limit.
#   sh curs24_t.sh [OUT] [RUDOLF-NATIVE]
HERE=$(cd "$(dirname "$0")" && pwd); TOP=$(cd "$HERE/../../.." && pwd); T=$(mktemp -d /tmp/cursn24.XXXXXX); OUT=${1:-$T/out}
BIN=$2; DSP=${CURS_DSP:-:84}; mkdir -p $OUT
command -v Xvfb >/dev/null || { echo "SKIP: needs Xvfb"; exit 0; }
python3 -c 'import PIL' 2>/dev/null || { echo "SKIP: needs python3's PIL"; exit 0; }
NP=; XP=
trap 'kill $NP $XP 2>/dev/null; rm -rf $T' EXIT
gcc -O2 -o $T/rudolf-cursor "$TOP/iso/sys/rudolf-cursor.c" $(pkg-config --cflags --libs cairo) -lm || { echo "FAIL build rudolf-cursor"; exit 1; }
gcc -O2 -o $T/xfixcur "$HERE/xfixcur.c" -lXfixes -lX11 || { echo "FAIL build xfixcur"; exit 1; }
$T/rudolf-cursor write --home $T/h --style rounded --wait ring --col tip --tip red --size 24 --no-x >/dev/null 2>&1 || { echo "FAIL theme"; exit 1; }
THEME=$T/h/.local/share/icons/rudolf-cursor
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -w -Wno-deprecated-declarations -o $BIN "$TOP/iso/sys/rudolf-native.c" $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm || { echo "FAIL build rudolf-native"; exit 1; }
fi
Xvfb $DSP -screen 0 800x600x24 -nolisten tcp >/dev/null 2>&1 & XP=$!
i=0; while [ $i -lt 60 ] && ! DISPLAY=$DSP xdotool getmouselocation >/dev/null 2>&1; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
DISPLAY=$DSP $T/xfixcur $T/x.raw || { echo "FAIL: no display"; exit 1; }   # (X's own, before the desktop)
DISPLAY=$DSP HOME=$T/home RUDOLF_CURSOR_DIR=$THEME RUDOLF_CURSOR_SIZE=24 RUDOLF_NATIVE_STATE=$T/state \
	LIBGL_ALWAYS_SOFTWARE=1 TZ=UTC $BIN --size=800x600 --draw=soft >$T/n.log 2>&1 & NP=$!
i=0; while [ $i -lt 40 ] && ! DISPLAY=$DSP xprop -root _NET_SUPPORTING_WM_CHECK >/dev/null 2>&1; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
sleep 2
DISPLAY=$DSP $T/xfixcur $T/n.raw || { echo "FAIL: no cursor from Native"; exit 1; }
R=0; ok() { echo "PASS $1"; }; no() { echo "FAIL $1${2:+ - $2}"; R=1; }
python3 - "$T" "$OUT" <<'PY' && ok "1. the root cursor is the theme's arrow: its picture, size and hotspot" || no "1. the root cursor is the theme's arrow: its picture, size and hotspot"
import struct, sys, os
t, out = sys.argv[1], sys.argv[2]
def raw(p):
    b = open(p, 'rb').read(); nl = b.index(b'\n'); w, h, xh, yh = map(int, b[:nl].split()); return w, h, xh, yh, b[nl + 1:]
def theme_img(path, size):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    for i in range(n):
        ty, s, pos = struct.unpack('<III', b[16 + i * 12:28 + i * 12])
        if s != size: continue
        hd, ty, sub, ver, w, h, xh, yh, delay = struct.unpack('<9I', b[pos:pos + 36])
        return w, h, xh, yh, b[pos + 36:pos + 36 + w * h * 4]
w, h, xh, yh, px = raw(os.path.join(t, 'n.raw'))
tw, th, txh, tyh, tpx = theme_img(os.path.join(t, 'h/.local/share/icons/rudolf-cursor/cursors/left_ptr'), 24)
assert (w, h) == (tw, th) == (24, 24), (w, h, tw, th)
assert (xh, yh) == (txh, tyh), ((xh, yh), (txh, tyh))
assert len(px) == len(tpx), (len(px), len(tpx))
bad = 0
for i in range(0, len(px), 4):
    a = px[i:i + 4]; b2 = tpx[i:i + 4]
    if any(abs(a[k] - b2[k]) > 8 for k in range(4)): bad += 1
share = bad / (w * h)
assert share <= 0.02, '%.2f%% of the pixels differ' % (share * 100)
# (the test's own picture, to look at)
try:
    from PIL import Image
    im = Image.new('RGBA', (w * 8, h * 8)); o = im.load()
    for y in range(h * 8):
        for x in range(w * 8):
            i = ((y // 8) * w + x // 8) * 4; bl, g, r, al = px[i:i + 4]; o[x, y] = (r, g, bl, al)
    im.save(os.path.join(out, 'native-cursor.png'))
except Exception: pass
PY
python3 - "$T" <<'PY' && ok "2. and not the display's own arrow (X's font cursor, what it was without a theme)" || no "2. and not the display's own arrow"
import struct, sys, os
t = sys.argv[1]
def raw(p):
    b = open(p, 'rb').read(); nl = b.index(b'\n'); w, h, xh, yh = map(int, b[:nl].split()); return w, h, xh, yh, b[nl + 1:]
w0, h0, x0, y0, p0 = raw(os.path.join(t, 'x.raw'))
w1, h1, x1, y1, p1 = raw(os.path.join(t, 'n.raw'))
assert (w0, h0) != (w1, h1) or p0 != p1, 'the same cursor with and without the theme'
assert (w0, h0) == (10, 16) or (w0, h0) != (24, 24), (w0, h0)
PY
grep -qi "no such\|error" $T/n.log && ! grep -qi "did not answer on" $T/n.log && no "3. Native's log is quiet" "$(head -3 $T/n.log)" || ok "3. Native's log is quiet"
exit $R
