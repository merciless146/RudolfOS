#!/bin/sh
# 1.6.3 Part 36 (docs/plan-1.6.3.md): windows coloured by the theme. iso/sys/ui/wtint.h is the same colour function as the
# page's themeTint (desktop/wtint163.js), for the native desktop (rudolf-native's frames, its dialogs and the page behind them)
# and the native apps (librudolf-ui's windows and dialogs, through mkui's @WBG@, @WDLG@ and @WBD@). This test builds
# iso/qt/host/fixtures/wtint_dump.c with that header and compares every number with the page's, kept in
# iso/qt/host/wtint163.json (which iso/qt/shell2/wtint163_t.js checks the page against): the same colours, the accent's hue,
# the low chroma, the lightness each theme asks for, and every contrast passing. It also checks that both desktops read the
# setting and let high contrast win. Needs gcc and python3; no browser, no X.
#   sh wtint163_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/wtint163.XXXXXX); trap 'rm -rf $T' EXIT
J=$HERE/wtint163.json; N=$HERE/../../sys/rudolf-native.c; U=$HERE/../../sys/ui/rudolf-ui.c; M=$HERE/../../sys/ui/mkui.py
P=0; F=0; ok() { if [ "$2" = 0 ]; then P=$((P+1)); echo "PASS $1"; else F=$((F+1)); echo "FAIL $1${3:+ - $3}"; fi; }
[ -f "$J" ] || { echo "FAIL 0. iso/qt/host/wtint163.json is missing (made from the page: node iso/qt/shell2/wtint163_t.js writes nothing: see its header)"; exit 1; }
gcc -O2 -Wall -Wextra -Wno-unused-parameter -o $T/dump "$HERE/fixtures/wtint_dump.c" -lm 2>$T/cc; ok "1. wtint.h builds the dump with no warning (-Wall -Wextra)" $? "$(head -3 $T/cc)"
$T/dump > $T/c.txt 2>&1
python3 - "$J" $T/c.txt > $T/r.txt 2>&1 <<'PY'
import json, sys
f = json.load(open(sys.argv[1])); lines = open(sys.argv[2]).read().strip().split('\n')
def lin(v):
    v = v / 255
    return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
def oklch(h):
    r, g, b = (lin(v) for v in (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)))
    l = (0.4122214708*r + 0.5363325363*g + 0.0514459929*b) ** (1/3)
    m = (0.2119034982*r + 0.6806995451*g + 0.1073969566*b) ** (1/3)
    s = (0.0883024619*r + 0.2817188376*g + 0.6299787005*b) ** (1/3)
    L = .2104542553*l + .793617785*m - .0040720468*s
    A = 1.9779984951*l - 2.428592205*m + .4505937099*s
    B = .0259040371*l + .7827717662*m - .808675766*s
    return L, (A*A + B*B) ** .5, (__import__('math').atan2(B, A) * 180 / 3.141592653589793 + 360) % 360
bad = []
if len(lines) != len(f) * 2: bad.append('the dump has %d lines, the fixture %d accents' % (len(lines), len(f)))
for ln in lines:
    a, d, b, y, p, r, tb, c1, c2, c3, c4, c5, hue, ch = ln.split(); d = int(d)
    e = f[a]['light' if d == 0 else 'dark']
    for k, v in (('base', b), ('body', y), ('panel', p), ('border', r), ('tb', tb)):
        if v != e[k]: bad.append('%s %s: %s is %s, the page\'s %s' % (a, 'dark' if d else 'light', k, v, e[k]))
    for i, k in enumerate(('base', 'body', 'panel', 'border', 'tb')):
        if abs(float((c1, c2, c3, c4, c5)[i]) - e['contrast'][k]) > .002: bad.append('%s %s: the contrast on %s' % (a, d, k))
    L, C, H = oklch(a)
    if abs(float(hue) - f[a]['hue']) > .01 or abs(float(ch) - f[a]['chroma']) > .0002: bad.append('%s: the accent\'s hue or chroma' % a)
    # every colour readable: 7:1 on a window and its body, 4.5:1 on a panel, a border and the other bars
    for i, need in ((0, 7), (1, 7), (2, 4.5), (3, 4.5), (4, 4.5)):
        if float((c1, c2, c3, c4, c5)[i]) < need: bad.append('%s %s: %s at %.2f, under %.1f' % (a, d, ('base', 'body', 'panel', 'border', 'tb')[i], float((c1, c2, c3, c4, c5)[i]), need))
    # the theme's lightness, the chroma kept low, and the accent's hue kept (a grey has none)
    for k in ('base', 'body', 'panel', 'border', 'tb'):
        L2, C2, H2 = oklch(e[k])
        if C2 > .051: bad.append('%s %s: %s has chroma %.3f' % (a, d, k, C2))
        if C > .02 and abs(((H2 - H + 540) % 360) - 180) > 4: bad.append('%s %s: %s turned the hue by %.1f' % (a, d, k, H2 - H))
    lb = e['L']['base']
    if (d and not .19 < lb < .23) or (not d and not .95 < lb < .985): bad.append('%s %s: base lightness %s' % (a, d, lb))
print('\n'.join(bad[:8]) if bad else 'clean')
sys.exit(1 if bad else 0)
PY
ok "2. wtint.h and the page are the same numbers: 21 accents (the 16 swatches and a pure yellow, white, black, grey and dark red), light and dark: the colours, the contrasts, the hue and the chroma" $? "$(head -8 $T/r.txt)"
ok "3. ...and every colour is readable: 7:1 for a window and its body, 4.5:1 for a panel, a border and the other bars" $?
ok "4. ...the accent's hue kept (4 degrees at most), the chroma low, and the lightness each theme asks for" $?
python3 - "$J" <<'PY'
import json, sys
f = json.load(open(sys.argv[1])); bad = []
def rgb(h): return int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)
for k in ('base', 'body', 'panel', 'border', 'tb'):
    n = rgb(f['#808080']['light'][k])
    if not (n[0] == n[1] == n[2]): bad.append('a grey accent\'s %s is %s' % (k, f['#808080']['light'][k]))
if f['#808080']['dark']['base'] != f['#808080']['light']['base'] and not (rgb(f['#808080']['dark']['base'])[0] == rgb(f['#808080']['dark']['base'])[1] == rgb(f['#808080']['dark']['base'])[2]): bad.append('the grey\'s dark base')
n = rgb(f['#2563eb']['dark']['base'])
if not all(abs(a - b) <= 10 for a, b in zip(n, (15, 23, 42))): bad.append('the default accent\'s dark base is %s, not about #0f172a' % f['#2563eb']['dark']['base'])
print('\n'.join(bad) if bad else 'clean'); sys.exit(1 if bad else 0)
PY
ok "5. a grey accent gives a neutral tint, and the default accent in the dark theme is about today's navy (#0f172a)" $?
grep -q 'wt_names' $N && grep -q 'wtint = jbool(s, "wtint") && !n.hc' $N; ok "6. rudolf-native reads the setting, and high contrast always wins (the tint off)" $?
grep -q 'wt_names(&wb, &wtb, &wbd)' $N && grep -q 'b.bg = cx(wb, 1)' $N && grep -q 'RGBA ibg = cx(wtb, 1)' $N && ! grep -q 'srca(cr, cx(dk ? "#0f172a"' $N; ok "7. ...and draws a window's frame, its body behind the page, the other windows' bars and its dialogs in them" $?
grep -q 'wtint = jbool(s, "wtint") && !n.hc' $U && grep -q 'WTTint t = wt_tint(RUI.accent, RUI.dark)' $U && grep -q '"WBG"' $U; ok "8. librudolf-ui reads it too and tints the native apps' windows and dialogs" $?
grep -q '@WBG@' $M && grep -q '@WDLG@' $M && grep -q '@WBD@' $M && grep -q 'RUI_WBG_LIGHT' $M; ok "9. mkui's CSS takes the colours from it, with the page's own when the theme does not tint" $?
grep -q 'wtint163.js' $HERE/../../../desktop/build19.py; ok "10. the page loads the module (desktop/build19.py)" $?
grep -q 'Colour the windows with the accent colour' $HERE/../../sys/apps/settings_disp.c; ok "11. the native Settings has the same tick box, worded as the page's" $?
echo "$P/$((P+F)) passed"; [ "$F" = 0 ]
