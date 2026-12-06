#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 24): the cursor theme writer, rudolf-cursor. It draws the page's own shapes (base_v24.html's
# CURS, through iso/sys/cursor24.h, made by mkcursor.py) into Xcursor files in the account's home: every shape, every size,
# the animated ones' frames with their delay, the coloured tip's pixels red or the accent's variant; the theme's names, GTK's
# and X's settings; and with all of the cursor settings the system's, no theme and today's cursors. GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); TOP=$(cd "$HERE/../../.." && pwd); T=$(mktemp -d /tmp/curs24.XXXXXX)
trap 'rm -rf $T' EXIT
CC=${CC:-gcc}
$CC -O2 -Wall -o $T/rudolf-cursor "$TOP/iso/sys/rudolf-cursor.c" $(pkg-config --cflags --libs cairo) -lm 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
python3 "$TOP/iso/systools/mkcursor.py" --check "$TOP/iso/sys/cursor24.h" || { echo "FAIL mkcursor"; exit 1; }
R=0; ok() { echo "PASS $1"; }; no() { echo "FAIL $1${2:+ - $2}"; R=1; }

H=$T/home; mkdir -p $H
$T/rudolf-cursor write --home $H --style rounded --wait dots --col tip --tip red --mode normal --accent '#2563eb' --size 48 --no-x >$T/w.log 2>&1 \
  && ok "1. the theme is written" || no "1. the theme is written" "$(cat $T/w.log)"
python3 - "$H" <<'PY' && ok "2. every shape and size, the animated ones' frames" || no "2. every shape and size, the animated ones' frames"
import os, struct, sys, glob
h = sys.argv[1]; d = os.path.join(h, '.local/share/icons/rudolf-cursor')
cur = os.path.join(d, 'cursors')
names = sorted(os.listdir(cur))
assert len([n for n in names if not os.path.islink(os.path.join(cur, n))]) >= 10, len(names)
def images(p):
    b = open(p, 'rb').read()
    assert b[:4] == b'Xcur' and struct.unpack('<I', b[4:8])[0] == 16 and struct.unpack('<I', b[8:12])[0] == 0x10000
    n = struct.unpack('<I', b[12:16])[0]; out = []
    for i in range(n):
        t, s, pos = struct.unpack('<III', b[16 + i * 12:28 + i * 12])
        assert t == 0xfffd0002
        hd, ty, sub, ver, w, hh, xh, yh, delay = struct.unpack('<9I', b[pos:pos + 36])
        assert ty == 0xfffd0002 and w == hh == s, (ty, w, s)
        out.append((s, xh, yh, delay, b[pos + 36:pos + 36 + w * hh * 4]))
    return out
lp = images(os.path.join(cur, 'left_ptr'))
assert [i[0] for i in lp] == [24, 32, 48, 64, 96], [i[0] for i in lp]
assert all(i[3] == 66 for i in lp), [i[3] for i in lp]
wt = images(os.path.join(cur, 'wait'))
assert len(wt) == 60 and sorted({i[0] for i in wt}) == [24, 32, 48, 64, 96], len(wt)
# (the frames differ: the dots move)
frames24 = [i[4] for i in wt if i[0] == 24]
assert len(set(frames24)) > 6, len(set(frames24))
# (the tip: the arrow's first pixels, white body with a red tip)
s, xh, yh, delay, px = [i for i in lp if i[0] == 48][0]
red = 0
for i in range(0, s * s * 4, 4):
    b_, g_, r_, a_ = px[i:i + 4]
    if a_ > 100 and r_ > 200 and g_ < 90 and b_ < 90: red += 1
assert 5 < red < 1500, red     # (the tip: a red wedge at the point, the rest white)
# (the theme itself, its index and Xcursor's name)
th = open(os.path.join(d, 'index.theme')).read()
assert 'Inherits=Adwaita' in th, th
assert os.path.exists(os.path.join(cur, 'left_side')) and os.path.islink(os.path.join(cur, 'default'))
PY
grep -q 'gtk-cursor-theme-name=rudolf-cursor' $H/.config/gtk-3.0/settings.ini && grep -q 'gtk-cursor-theme-size=48' $H/.config/gtk-3.0/settings.ini \
  && ok "3. GTK's settings: the theme's name and size" || no "3. GTK's settings: the theme's name and size"

# the tip in the accent's variants: the theme colour, Negative and Complementary, as accent56.js's acVariant has them
for m in normal negative comp; do
  H2=$T/h-$m; mkdir -p $H2
  $T/rudolf-cursor write --home $H2 --col tip --tip theme --mode $m --accent '#2563eb' --size 48 --no-x >/dev/null 2>&1
  python3 - "$H2" "$m" <<'PY' && ok "4. the tip in the theme's $m colour" || no "4. the tip in the theme's $m colour"
import sys, struct, os
h, m = sys.argv[1], sys.argv[2]
p = os.path.join(h, '.local/share/icons/rudolf-cursor/cursors/arrow')
if not os.path.exists(p): p = os.path.join(h, '.local/share/icons/rudolf-cursor/cursors/left_ptr')
b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
want = {'normal': (0x25, 0x63, 0xeb), 'negative': (0xf7, 0xdf, 0xab), 'comp': (0xeb, 0xad, 0x25)}[m]
for i in range(n):
    t, s, pos = struct.unpack('<III', b[16 + i * 12:28 + i * 12])
    if s != 48: continue
    px = b[pos + 36:]; n_ = 0
    for i in range(0, 48 * 48 * 4, 4):
        bl, g, r, a = px[i:i + 4]
        if a > 100 and all(abs(c - k) <= 6 for c, k in zip((r, g, bl), want)): n_ += 1
    assert 2 < n_ < 1500, (m, want, n_)
PY
done

# all of them the system's: no theme, and GTK's own again
H3=$T/h-def; mkdir -p $H3
$T/rudolf-cursor write --home $H3 --size system --no-x >/dev/null 2>&1
[ ! -e $H3/.local/share/icons/rudolf-cursor/cursors/left_ptr ] && grep -q 'gtk-cursor-theme-name=Adwaita' $H3/.config/gtk-3.0/settings.ini \
  && ok "5. all the system's: no theme, Adwaita named" || no "5. all the system's: no theme, Adwaita named"

# (the names Chromium, GTK, X and Wine ask for: each is the arrow's own file, or a link to it)
python3 - "$T/home" <<'PY' && ok "6. the names other programs ask by (hand2, xterm, watch, sb_v_double_arrow)" || no "6. the names other programs ask by"
import os, sys
c = os.path.join(sys.argv[1], '.local/share/icons/rudolf-cursor/cursors')
for n in ('default', 'hand2', 'xterm', 'watch', 'sb_v_double_arrow', 'crosshair', 'fleur'):
    assert os.path.exists(os.path.join(c, n)), n
PY

# (rudolfd's copy for the desktop: --out draws the theme again from the settings alone, with no home folder of the account's
#  read for it, into the theme's own folder in an icons folder, which root made and gave the account; the same files as the home's)
I8=$T/icons; O4=$I8/rudolf-cursor; H4=$T/h-out; mkdir -p $I8 $H4
( unset HOME; $T/rudolf-cursor write --out $O4 --style rounded --wait dots --col tip --tip red --accent '#2563eb' --size 48 --no-x >$T/o.log 2>&1 ) \
  && [ -f $O4/cursors/left_ptr ] && [ -f $O4/index.theme ] && grep -q 'Inherits=Adwaita' $O4/index.theme \
  && $T/rudolf-cursor write --home $H4 --style rounded --wait dots --col tip --tip red --accent '#2563eb' --size 48 --no-x >/dev/null 2>&1 \
  && cmp -s $O4/cursors/left_ptr $H4/.local/share/icons/rudolf-cursor/cursors/left_ptr \
  && ok "7. the desktop's copy: --out, from the settings alone and with no home, the same theme" \
  || no "7. the desktop's copy: --out, from the settings alone and with no home, the same theme" "$(cat $T/o.log)"

# (and it is where Xcursor looks a theme up: XCURSOR_PATH's icons folder, then the theme's name, then cursors/ -- the same files
#  rudolf-native reads by absolute path, and what GTK and the session's programs ask for by name. The load is the Native suite's
#  own program, xcurname.c, which needs no display: one loader for both suites)
gcc -O2 -w -o $T/xcurname "$TOP/iso/qt/native/xcurname.c" -lXcursor 2>$T/xclcc \
  && XCURSOR_PATH=$I8 XCURSOR_THEME=rudolf-cursor XCURSOR_SIZE=48 $T/xcurname left_ptr $T/xcurname.raw 2>$T/xcl.out \
  && python3 - "$T" <<'PY' && ok "8. the name resolves through XCURSOR_PATH and XCURSOR_THEME: the theme's own 48 px arrow" || no "8. the name resolves through XCURSOR_PATH and XCURSOR_THEME: the theme's own 48 px arrow" "$(cat $T/xcl.out $T/xclcc 2>/dev/null)"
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
w, h, xh, yh, px = raw(os.path.join(t, 'xcurname.raw'))
tw, th, txh, tyh, tpx = theme_img(os.path.join(t, 'icons/rudolf-cursor/cursors/left_ptr'), 48)
assert (w, h, xh, yh) == (tw, th, txh, tyh), ((w, h, xh, yh), (tw, th, txh, tyh))
assert px == tpx, '%d of %d pixels differ' % (sum(1 for i in range(0, len(px), 4) if px[i:i + 4] != tpx[i:i + 4]), w * h)
PY
exit $R
