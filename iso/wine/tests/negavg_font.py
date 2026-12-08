#!/usr/bin/env python3
# 1.6.4 Part 9, patch 0001's test font: made here, by the test, with fontTools -- never a game's font.
# One family, "Rudolf NegAvg", whose OS/2 table stores its average character width as -363 (0xfe95), the number Starport GE's
# Venacti Bold holds. Its "F" is lopsided on purpose: a full-height bar on the left, arms reaching right, so a picture of it
# says at once whether it was drawn upright or mirrored. "L" and "E" likewise; space and .notdef make up the rest.
# Usage: negavg_font.py OUT.ttf [AVG]   (AVG defaults to -363; 0 and a positive number make the controls)
import sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

out = sys.argv[1]
avg = int(sys.argv[2]) if len(sys.argv) > 2 else -363
upm = 1000

def rects(*rs):
    pen = TTGlyphPen(None)
    for x0, y0, x1, y1 in rs:  # clockwise, as TrueType wants its outer contours
        pen.moveTo((x0, y0)); pen.lineTo((x0, y1)); pen.lineTo((x1, y1)); pen.lineTo((x1, y0)); pen.closePath()
    return pen.glyph()

glyphs = {
    '.notdef': rects((50, 0, 450, 700)),
    'space': TTGlyphPen(None).glyph(),
    'F': rects((60, 0, 200, 700), (200, 560, 560, 700), (200, 300, 440, 420)),
    'L': rects((60, 0, 200, 700), (200, 0, 560, 140)),
    'E': rects((60, 0, 200, 700), (200, 560, 560, 700), (200, 290, 440, 410), (200, 0, 560, 140)),
}
order = ['.notdef', 'space', 'F', 'L', 'E']
fb = FontBuilder(upm, isTTF=True)
fb.setupGlyphOrder(order)
fb.setupCharacterMap({0x20: 'space', 0x46: 'F', 0x4c: 'L', 0x45: 'E'})
fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics({'.notdef': (500, 50), 'space': (300, 0), 'F': (620, 60), 'L': (620, 60), 'E': (620, 60)})
fb.setupHorizontalHeader(ascent=800, descent=-200)
fb.setupNameTable({'familyName': 'Rudolf NegAvg', 'styleName': 'Bold'})
fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=800, usWinDescent=200, usWeightClass=700)
fb.setupPost()
f = fb.font
f['OS/2'].xAvgCharWidth = avg
f.save(out)
from fontTools.ttLib import TTFont
got = TTFont(out)['OS/2'].xAvgCharWidth
if got != avg:
    sys.exit('the font kept xAvgCharWidth %d, not %d' % (got, avg))
print('%s: xAvgCharWidth %d' % (out, got))
