#!/bin/sh
# 1.6.4 (docs/plan-1.6.4.md Part 27): Native's and Lite's text smoothed as the system's fontconfig asks, as Chromium's is.
# WebKitGTK 2.52 reads only GTK's gtk-xft-rgba for its text's smoothing (not fontconfig's rgba); rudolf-native.c and
# rudolf-webkit.c set it from fontconfig's answer (iso/sys/fcrgba.h) where they used to set "none". Two fontconfig files, as the
# comparisons' own (the system's, then rgba assigned for each font): one asking for subpixel (rgb), one for none. A WebKitGTK view
# set up as Native's (textaa164.c) draws an opaque page's text with coloured edges under the first and grey under the second.
# Text in a layer of its own that is not opaque is grey under both: WebKit's rule (as Chromium's: subpixel text needs an opaque
# layer), printed for the record, not checked.   sh textaa164_t.sh [OUT]
HERE=$(cd "$(dirname "$0")" && pwd); TOP=$(cd "$HERE/../../.." && pwd); T=$(mktemp -d /tmp/textaa164.XXXXXX); OUT=${1:-$T/out}
DSP=${TEXTAA_DSP:-:186}; mkdir -p $OUT; XP=; PASS=0; N=0
command -v Xvfb >/dev/null && command -v import >/dev/null || { echo "SKIP: needs Xvfb and ImageMagick"; exit 0; }
python3 -c 'import PIL' 2>/dev/null || { echo "SKIP: needs python3's PIL"; exit 0; }
pkg-config --exists webkit2gtk-4.1 || { echo "SKIP: needs WebKitGTK's headers"; exit 0; }
trap 'kill $XP 2>/dev/null; rm -rf $T' EXIT
ok() { N=$((N+1)); if [ "$2" = 1 ]; then PASS=$((PASS+1)); echo "PASS $1"; else echo "FAIL $1 ($3)"; fi; }
gcc -O2 -Wall -Wno-deprecated-declarations -o $T/textaa "$HERE/textaa164.c" $(pkg-config --cflags --libs webkit2gtk-4.1 gtk+-3.0) 2>$T/cc || { cat $T/cc; echo "FAIL build"; exit 1; }
for v in rgb none; do cat > $T/$v.conf <<FC
<?xml version="1.0"?>
<fontconfig>
  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>
  <match target="font"><edit name="rgba" mode="assign"><const>$v</const></edit></match>
</fontconfig>
FC
done
Xvfb $DSP -screen 0 800x600x24 -nolisten tcp >/dev/null 2>&1 & XP=$!
i=0; while [ $i -lt 60 ] && ! DISPLAY=$DSP xdpyinfo >/dev/null 2>&1; do timeout 0.25 tail -f /dev/null; i=$((i+1)); done
# the share of the text's pixels whose channels differ by more than 24 (grey smoothing: none; subpixel: most of them)
col() { python3 -c '
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGB"); w, h = im.size; px = im.load(); ink = c = 0
for y in range(h):
    for x in range(w):
        p = px[x, y]
        if p != (255, 255, 255):
            ink += 1; c += max(p) - min(p) > 24
print(ink, c)' "$1"; }
for v in rgb none; do for pg in plain layer; do
	FONTCONFIG_FILE=$T/$v.conf DISPLAY=$DSP WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 timeout 40 $T/textaa $pg $OUT/$v-$pg.png > $T/$v-$pg.txt 2>$T/$v-$pg.err
	set -- $(col $OUT/$v-$pg.png 2>/dev/null || echo 0 0); eval "INK_${v}_$pg=$1 COL_${v}_$pg=$2"
	echo "$v $pg: $(cat $T/$v-$pg.txt) ink $1 coloured $2"
done; done
ok "1. fontconfig asking for rgb: fcrgba.h answers rgb" "$(grep -qx 'rgba rgb' $T/rgb-plain.txt && echo 1)" "$(cat $T/rgb-plain.txt $T/rgb-plain.err)"
ok "2. fontconfig asking for none: fcrgba.h answers none" "$(grep -qx 'rgba none' $T/none-plain.txt && echo 1)" "$(cat $T/none-plain.txt $T/none-plain.err)"
ok "3. rgb: an opaque page's text drawn with coloured edges (subpixel), as Chromium's" "$([ "$INK_rgb_plain" -gt 500 ] && [ $((COL_rgb_plain * 2)) -gt "$INK_rgb_plain" ] && echo 1)" "ink $INK_rgb_plain coloured $COL_rgb_plain"
ok "4. none: the same text grey, no coloured edge (Rudolf OS's own fontconfig)" "$([ "$INK_none_plain" -gt 500 ] && [ "$COL_none_plain" -eq 0 ] && echo 1)" "ink $INK_none_plain coloured $COL_none_plain"
echo "(for the record: text in a layer that is not opaque, rgb: coloured $COL_rgb_layer of $INK_rgb_layer; none: $COL_none_layer of $INK_none_layer)"
# (for the record, when Playwright is there: Chromium's own smoothing of the same two pages under the same two files)
if node -e "require('playwright')" 2>/dev/null; then for v in rgb none; do for pg in plain layer; do
	FONTCONFIG_FILE=$T/$v.conf node -e "
const {chromium} = require('playwright'); (async () => { const b = await chromium.launch(); const p = await b.newPage({viewport: {width: 420, height: 80}});
await p.setContent(\"<body style='margin:8px;background:#fff;font:15px sans-serif'><div style='\" + (process.argv[1] == 'layer' ? 'will-change:transform' : '') + \"'>The quick brown fox jumps over the lazy dog 0123</div></body>\");
await p.screenshot({path: process.argv[2]}); await b.close() })()" $pg $OUT/chromium-$v-$pg.png 2>/dev/null
	echo "(for the record: Chromium, $v $pg: ink and coloured $(col $OUT/chromium-$v-$pg.png 2>/dev/null))"
done; done; fi
S=$TOP/iso/sys
ok "5. rudolf-native.c and rudolf-webkit.c set gtk-xft-rgba from fc_rgba(), never \"none\" fixed" "$(grep -q '"gtk-xft-rgba", fc_rgba()' $S/rudolf-native.c && grep -q '"gtk-xft-rgba", fc_rgba()' $S/rudolf-webkit.c && ! grep -q '"gtk-xft-rgba", "none"' $S/rudolf-native.c $S/rudolf-webkit.c && echo 1)"
echo "$PASS/$N passed"; [ $PASS = $N ]
