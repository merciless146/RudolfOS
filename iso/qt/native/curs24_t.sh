#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 24): rudolf-native draws its own cursors from the account's theme (rudolf-cursor's Xcursor
# files in the desktop's copy), by name, instead of X's font cursors: the root's arrow is the theme's file's own picture, its
# size and hotspot too, and the display's own arrow (what it was without a theme) is not. An X test reads the cursor the
# display is drawing with XFixes (xfixcur.c); the picture it compares with is the theme file's 24 px image, drawn from the same
# CURS shapes the page draws (mkcursor.py --check, and shell2/curs24_t.js for the page's pixels), under same_t.sh's 2 % limit.
# The theme is put where rudolfd puts it (a theme's own folder in an icons folder), and Native is given only that icons folder:
# its default, the icons folder + the theme's name, is what finds it; and libXcursor, asked for the theme by that name through
# XCURSOR_PATH and XCURSOR_THEME as GTK and the programs the desktop starts are, loads the very same file.
#   sh curs24_t.sh [OUT] [RUDOLF-NATIVE]
HERE=$(cd "$(dirname "$0")" && pwd); TOP=$(cd "$HERE/../../.." && pwd); T=$(mktemp -d /tmp/cursn24.XXXXXX); OUT=${1:-$T/out}
BIN=$2; DSP=${CURS_DSP:-:84}; mkdir -p $OUT
command -v Xvfb >/dev/null || { echo "SKIP: needs Xvfb"; exit 0; }
python3 -c 'import PIL' 2>/dev/null || { echo "SKIP: needs python3's PIL"; exit 0; }
NP=; XP=
trap 'kill $NP $XP 2>/dev/null; rm -rf $T' EXIT
gcc -O2 -o $T/rudolf-cursor "$TOP/iso/sys/rudolf-cursor.c" $(pkg-config --cflags --libs cairo) -lm || { echo "FAIL build rudolf-cursor"; exit 1; }
gcc -O2 -o $T/xfixcur "$HERE/xfixcur.c" -lXfixes -lX11 || { echo "FAIL build xfixcur"; exit 1; }
# (the by-name load, as GTK asks for a cursor: XcursorLibraryLoadImages(name, XCURSOR_THEME, XCURSOR_SIZE), the theme found
#  through XCURSOR_PATH; written in xfixcur.c's own form, so the same comparison reads it)
cat > $T/byname.c <<'C'
#include <X11/Xcursor/Xcursor.h>
#include <stdio.h>
#include <stdlib.h>
int main(int argc, char **argv)
{
	XcursorImages *im = XcursorLibraryLoadImages("left_ptr", getenv("XCURSOR_THEME"), atoi(getenv("XCURSOR_SIZE")));
	if (!im || im->nimage < 1) { fprintf(stderr, "byname: no left_ptr in \"%s\"\n", getenv("XCURSOR_THEME")); return 2; }
	XcursorImage *i = NULL;
	for (int k = 0; k < im->nimage; k++) if (!i || im->images[k]->size == 24) i = im->images[k];
	FILE *f = fopen(argv[1], "wb"); if (!f) { XcursorImagesDestroy(im); return 2; }
	fprintf(f, "%d %d %d %d\n", (int)i->width, (int)i->height, (int)i->xhot, (int)i->yhot);
	for (unsigned k = 0; k < i->width * i->height; k++) fwrite(&i->pixels[k], 4, 1, f);
	fclose(f); XcursorImagesDestroy(im);
	return 0;
}
C
gcc -O2 -w -o $T/byname $T/byname.c -lXcursor || { echo "FAIL build byname"; exit 1; }
ICONS=$T/icons; mkdir -p $ICONS
$T/rudolf-cursor write --home $T/h --out $ICONS/rudolf-cursor --style rounded --wait ring --col tip --tip red --size 24 --no-x >/dev/null 2>&1 \
  || { echo "FAIL theme"; exit 1; }
if [ -z "$BIN" ]; then BIN=$T/rudolf-native
	gcc -O2 -w -Wno-deprecated-declarations -o $BIN "$TOP/iso/sys/rudolf-native.c" $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) -lX11 -lXcursor -lm || { echo "FAIL build rudolf-native"; exit 1; }
fi
Xvfb $DSP -screen 0 800x600x24 -nolisten tcp >/dev/null 2>&1 & XP=$!
i=0; while [ $i -lt 60 ] && ! DISPLAY=$DSP xdotool getmouselocation >/dev/null 2>&1; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
DISPLAY=$DSP $T/xfixcur $T/x.raw || { echo "FAIL: no display"; exit 1; }   # (X's own, before the desktop)
DISPLAY=$DSP HOME=$T/home RUDOLF_CURSOR_ICONS=$ICONS RUDOLF_CURSOR_SIZE=24 RUDOLF_NATIVE_STATE=$T/state \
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
tw, th, txh, tyh, tpx = theme_img(os.path.join(t, 'icons/rudolf-cursor/cursors/left_ptr'), 24)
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
# (3: the copy is a theme's own folder (holding index.theme and cursors/) inside the icons folder, not the icons folder itself.
#  The icons folder is what XCURSOR_PATH names; a theme is looked up in it as <its name>/cursors/, so the copy at the icons
#  folder's own root was a name that resolved to nothing -- Native found it only by its full path)
if [ -f $ICONS/rudolf-cursor/index.theme ] && [ -f $ICONS/rudolf-cursor/cursors/left_ptr ] && [ ! -e $ICONS/cursors ]; then
	ok "3. the theme's own folder in the icons folder Native is given, not the icons folder itself"
else
	no "3. the theme's own folder in the icons folder Native is given" "$(ls $ICONS)"
fi
# (4: and by its name, through XCURSOR_PATH and XCURSOR_THEME, as GTK and the programs the desktop starts ask for it: the same
#  file Native drew above, byte for byte)
XCURSOR_PATH=$ICONS XCURSOR_THEME=rudolf-cursor XCURSOR_SIZE=24 $T/byname $T/name.raw 2>$T/name.err \
  && python3 - "$T" <<'PY' && ok "4. by that name, through XCURSOR_PATH and XCURSOR_THEME: the theme's own arrow, byte for byte" || no "4. by that name, through XCURSOR_PATH and XCURSOR_THEME: the theme's own arrow" "$(cat $T/name.err)"
import struct, sys, os
t = sys.argv[1]
def raw(p):
    b = open(p, 'rb').read(); nl = b.index(b'\n'); w, h, xh, yh = map(int, b[:nl].split()); return w, h, xh, yh, b[nl + 1:]
def theme_img(path, size):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    for i in range(n):
        ty, s, pos = struct.unpack('<III', b[16 + i * 12:28 + i * 12])
        if s != size: continue
        hd, ty, sub, ver, w, h, xh, yh, delay = struct.unpack('<9I', b[pos:pos + 36])
        return w, h, xh, yh, b[pos + 36:pos + 36 + w * h * 4]
w, h, xh, yh, px = raw(os.path.join(t, 'name.raw'))
tw, th, txh, tyh, tpx = theme_img(os.path.join(t, 'icons/rudolf-cursor/cursors/left_ptr'), 24)
assert (w, h, xh, yh) == (tw, th, txh, tyh), ((w, h, xh, yh), (tw, th, txh, tyh))
assert px == tpx, '%d of %d pixels differ' % (sum(1 for i in range(0, len(px), 4) if px[i:i + 4] != tpx[i:i + 4]), w * h)
PY
# (and nowhere else: with an icons folder that has no such theme the name finds nothing, so 4 came from XCURSOR_PATH)
if XCURSOR_PATH=$T/nowhere XCURSOR_THEME=rudolf-cursor XCURSOR_SIZE=24 $T/byname $T/none.raw 2>/dev/null; then
	no "5. and nowhere else: another XCURSOR_PATH finds nothing by that name"
else
	ok "5. and nowhere else: another XCURSOR_PATH finds nothing by that name"
fi
grep -qi "no such\|error" $T/n.log && ! grep -qi "did not answer on" $T/n.log && no "6. Native's log is quiet" "$(head -3 $T/n.log)" || ok "6. Native's log is quiet"
exit $R
