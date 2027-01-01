#!/usr/bin/env python3
"""Runik: Rudolf OS's own typeface, after the owner's handwritten alphabet and figures (2026-12-31).

Every letter is a skeleton of straight strokes, read off the drawing, swept by one chisel-shaped pen: the outline is the union of the
pen's sweeps, so all letters share one stroke and one cut at their ends, and the bold is the same skeleton with a wider pen. What the
drawing does not have (accents, punctuation, signs) is made from the same strokes.

    python3 mkrunik.py [OUTDIR]      writes Runik-Regular and Runik-Bold, .ttf and .woff   (needs fonttools and shapely)

The units: 1000 to the em; capitals and figures 700 high, small letters 480, below the line 220. A skeleton is given for the regular pen
(42 to 658 is baseline to capital height, 42 to 438 to the small letters' height); figures are all as wide as each other, for columns.
Copyright 2026 The Runik Project Authors. SIL Open Font License 1.1 (libs/runik/OFL.txt)."""
import os, sys, unicodedata
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import newTable
from shapely.affinity import translate
from shapely.geometry import MultiPoint, MultiPolygon, Polygon
from shapely.ops import unary_union

B, X, C, D = 42, 438, 658, -178          # skeleton: baseline, small letters' height, capitals' height, below the line


def pen(w, h):
    """The pen for a stroke w wide: a parallelogram with its corners cut, so a stem ends in a slanting chisel cut."""
    a, b = w/2, h/2
    s, c = .42*b, .40*a
    return [(-a, -b+s), (-a+c, -b+s*.45), (a-c*.2, -b), (a, -b+s*.35), (a, b-s), (a-c, b-s*.45), (-a+c*.2, b), (-a, b-s*.35)]


# ---- the letters. Each: its width, then parts: a list of points is a stroke; ('o', points) a closed one; ('f', points) a filled shape;
# ('d', x, y, r) a dot; ('t', factor, points) and ('ot', factor, points) a stroke with a heavier or lighter pen
G = {}


def g(ch, wd, *parts):
    G[ch] = (wd, list(parts))


g('A', 460, [(398, B), (398, C)], [(60, B), (92, 420), (398, C)], [(78, 270), (398, 270)])
g('B', 450, [(70, B), (70, C)], [(70, C), (352, C), (352, 490), (250, 370), (70, 370)], [(250, 370), (388, 280), (388, 130), (310, B), (70, B)])
g('C', 470, [(408, 530), (408, C), (190, C), (62, 510), (62, 190), (190, B), (408, B), (408, 170)])
g('D', 470, [(70, B), (70, C)], [(70, C), (408, 490), (408, 210), (70, B)])
g('E', 440, [(392, C), (70, C), (70, 170), (180, B), (392, B)], [(70, 365), (360, 365)])
g('F', 420, [(70, B), (70, C), (382, C)], [(70, 290), (180, 385), (350, 385)])
g('G', 500, [(438, 500), (438, 570), (350, C), (150, C), (66, 565), (66, B), (438, B), (438, 280), (275, 280), (275, 390)])
g('H', 500, [(70, B), (70, C)], [(430, B), (430, C)], [(70, 455), (430, 265)])
g('I', 300, [(150, 92), (150, 608)], [(52, 664), (248, 552)], [(52, 36), (248, 148)])
g('J', 440, [(110, C), (312, C), (400, 560)], [(312, C), (312, 185), (190, B), (66, 170), (66, 235)])
g('K', 450, [(70, B), (70, C)], [(382, C), (382, 480), (70, 365), (382, 220), (382, B)])
g('L', 440, [(40, C), (112, 580), (112, B), (400, B)], ('f', [(262, 60), (322, 226), (436, 0), (262, 0)]))
g('M', 700, [(70, B), (70, C), (160, 530), (260, 530), (350, C), (440, 530), (540, 530), (630, C), (630, B)], [(350, C), (350, B)])
g('N', 500, [(70, B), (70, C), (242, 395), (262, 290), (430, B), (430, C)])
g('O', 500, ('o', [(150, C), (350, C), (434, 565), (434, 135), (350, B), (150, B), (66, 135), (66, 565)]), ('d', 250, 350, 58))
g('P', 430, [(150, B), (70, 135), (70, C)], [(70, C), (380, 490), (70, 310)])
g('Q', 510, ('o', [(170, C), (340, C), (444, 550), (444, B), (170, B), (66, 150), (66, 550)]), [(272, 226), (444, B)])
g('R', 460, [(70, B), (70, C)], [(70, C), (280, C), (396, 515), (280, 370), (70, 370)], [(280, 370), (244, 205), (400, B)])
g('S', 450, [(386, 490), (386, C), (122, 545), (68, 380), (376, 362), (376, 190), (228, B), (62, 176), (62, 235)])
g('T', 480, [(52, 552), (52, C), (428, C), (428, 552)], [(240, C), (240, B)], [(140, B), (340, B)])
g('U', 520, [(205, C), (76, C), (76, 270), (256, 60), (420, 270), (420, C), (486, C)], [(140, B), (372, B)])
g('V', 490, [(44, C), (150, C), (150, B), (440, C), (316, C)], [(48, B), (300, B)])
g('W', 680, [(70, C), (70, 165), (152, B), (252, B), (340, 165), (340, C)], [(340, 165), (428, B), (528, B), (610, 165), (610, C)])
g('X', 540, ('t', 1.4, [(100, C-16), (440, B+16)]), [(338, C), (466, C), (74, B), (202, B)], [(56, C), (56, 520)], [(484, B), (484, 180)], [(56, C), (110, C)], [(484, B), (430, B)])
g('Y', 480, [(40, C), (112, C), (112, 510), (240, 345), (368, 510), (368, C), (440, C)], [(240, 345), (240, B)], [(136, B), (344, B)])
g('Z', 480, [(46, C), (112, 596), (414, 596), (414, 470), (66, 200), (66, B), (414, B), (414, 150)])

g('a', 400, [(338, X), (338, B)], [(338, X), (62, 262), (62, B), (338, 160)])
g('b', 410, [(70, C), (70, B)], [(70, X), (348, X), (348, 292), (70, B)])
g('c', 380, [(326, X), (170, X), (62, 325), (62, 150), (166, B), (326, B)])
g('d', 410, [(340, C), (340, B)], [(340, X), (62, X), (62, 292), (340, B)])
g('e', 400, [(62, 205), (340, 318), (340, X), (62, X), (62, 150), (160, B), (340, 92)])
g('f', 340, [(132, B), (132, 580), (196, C), (262, C), (318, 585)], [(40, X), (284, X)])
g('g', 420, [(350, 72), (136, 72), (56, X), (350, X), (350, -106), (276, D), (152, D), (84, -106)])
g('h', 410, [(70, B), (70, C)], [(70, 322), (222, X), (340, 335), (340, B)])
g('i', 220, [(110, B), (110, X)], ('f', [(34, 556), (100, 652), (190, 556)]))      # (the drawing's roof, filled: open, it was the letter î)
g('j', 260, [(168, X), (168, -86), (92, D), (20, -90)], [(118, 562), (196, 640)])
g('k', 400, [(70, B), (70, C)], [(70, 190), (330, X)], [(178, 290), (338, B)])
g('l', 240, [(84, C), (84, 135), (176, B)])
g('m', 620, [(70, B), (70, X), (214, X), (310, 318), (406, X), (460, X), (550, 338), (550, B)], [(310, 318), (310, B)])
g('n', 420, [(70, B), (70, X), (244, X), (350, 326), (350, B)])
g('o', 440, ('o', [(220, X+14), (386, 240), (220, B-14), (54, 240)]))
g('p', 420, [(98, X), (356, X), (356, 292), (98, B)], [(98, X), (98, -102), (34, D)])
g('q', 420, [(322, X), (62, X), (62, 292), (322, B)], [(322, X), (322, -102), (386, D)])
g('r', 340, [(78, B), (78, 300), (304, X)])
g('s', 390, [(330, 352), (214, X+4), (70, 262), (322, 240), (322, 128), (212, B-2), (56, 116)])
g('t', 300, [(88, 590), (88, 135), (190, B)], [(88, X), (262, X)])
g('u', 430, [(58, X), (76, 190), (166, B+6), (352, 214)], [(352, X), (352, B)])      # (the drawing's rises to the top of its stem and read as an n in a sentence)
g('v', 400, [(52, X), (196, B-4), (350, X)])
g('w', 580, [(52, X), (142, B+6), (282, X-30), (356, B+6), (530, X)])
g('x', 400, [(62, X), (338, B)], [(338, X), (62, B)])
g('y', 410, [(70, X), (70, 262), (336, 150)], [(336, X), (336, -54), (204, D)])
g('z', 400, [(62, X), (334, X), (66, B), (340, B)])

FW = 500                                    # every figure's width
g('0', FW, ('o', [(82, C), (418, C), (418, 205), (300, B), (82, B)]), [(122, 600), (352, 140)])
g('1', FW, [(110, 520), (246, C), (246, B)], [(92, B), (410, B)])
g('2', FW, [(78, 520), (190, C), (406, C), (406, 460), (86, 222), (86, B), (424, B)])
g('3', FW, [(84, C), (400, C), (226, 420), (414, 262), (150, B), (76, 84)])
g('4', FW, [(152, 610), (72, 262), (436, 262)], [(342, C), (342, B)])
g('5', FW, [(408, C), (92, C), (92, 408), (312, 408), (420, 280), (420, 170), (306, B), (76, B)])
SIX = [[(356, C), (82, 440), (82, B), (418, B), (418, 268), (290, 408), (82, 300)], ('f', [(424, 280), (424, 30), (170, 30)])]
g('6', FW, *SIX)
g('7', FW, [(76, 540), (76, C), (420, C), (420, 520), (190, B)])
g('8', FW, ('o', [(82, C), (418, C), (418, 530), (290, 372), (210, 372), (82, 530)]), ('o', [(82, 352), (418, 352), (418, 175), (250, B), (82, 175)]),
  ('d', 250, 546, 32), ('d', 250, 212, 32))


def turn(pts):
    return [(FW-x, 700-y) for x, y in pts]


g('9', FW, *[('f', turn(p[1])) if p[0] == 'f' else turn(p) for p in SIX])      # the 6 turned round

# ---- signs, from the same strokes
g(' ', 260)
g('.', 200, ('d', 100, 50, 58))
g(',', 210, [(122, 62), (74, -70)])
g(':', 210, ('d', 105, 50, 58), ('d', 105, 380, 58))
g(';', 220, ('d', 118, 380, 58), [(124, 62), (76, -70)])
g('!', 220, [(110, C), (110, 230)], ('d', 110, 50, 58))
g('?', 400, [(62, 530), (150, C), (338, C), (338, 480), (190, 350), (190, 230)], ('d', 190, 50, 58))
g("'", 180, [(90, C), (90, 510)])
g('"', 320, [(90, C), (90, 510)], [(230, C), (230, 510)])
g('(', 280, [(228, 720), (92, 560), (92, 60), (228, -100)])
g(')', 280, [(52, 720), (188, 560), (188, 60), (52, -100)])
g('[', 280, [(236, 710), (96, 710), (96, -90), (236, -90)])
g(']', 280, [(44, 710), (184, 710), (184, -90), (44, -90)])
g('{', 320, [(270, 710), (156, 650), (156, 390), (56, 310), (156, 230), (156, -30), (270, -90)])
g('}', 320, [(50, 710), (164, 650), (164, 390), (264, 310), (164, 230), (164, -30), (50, -90)])
g('/', 400, [(338, 710), (62, -60)])
g('\\', 400, [(62, 710), (338, -60)])
g('|', 220, [(110, 730), (110, -120)])
g('¦', 220, [(110, 730), (110, 390)], [(110, 220), (110, -120)])
g('-', 340, [(66, 270), (274, 270)])
g('_', 500, [(0, -110), (500, -110)])
g('–', 500, [(50, 270), (450, 270)])
g('—', 860, [(50, 270), (810, 270)])
g('+', FW, [(250, 490), (250, 110)], [(62, 300), (438, 300)])
g('=', FW, [(62, 400), (438, 400)], [(62, 200), (438, 200)])
g('<', FW, [(410, 510), (90, 300), (410, 90)])
g('>', FW, [(90, 510), (410, 300), (90, 90)])
g('−', FW, [(62, 300), (438, 300)])
g('×', FW, [(100, 450), (400, 150)], [(400, 450), (100, 150)])
g('÷', FW, [(62, 300), (438, 300)], ('d', 250, 480, 54), ('d', 250, 120, 54))
g('±', FW, [(250, 580), (250, 240)], [(62, 410), (438, 410)], [(62, B), (438, B)])
g('≤', FW, [(410, 580), (90, 390), (410, 200)], [(90, B), (410, B)])
g('≥', FW, [(90, 580), (410, 390), (90, 200)], [(90, B), (410, B)])
g('≠', FW, [(62, 400), (438, 400)], [(62, 200), (438, 200)], [(350, 540), (150, 60)])
g('≈', FW, [(56, 360), (160, 450), (330, 360), (440, 450)], [(56, 150), (160, 240), (330, 150), (440, 240)])
g('~', FW, [(56, 260), (160, 350), (330, 250), (440, 340)])
g('^', 440, [(70, 420), (220, C), (370, 420)])
g('`', 300, [(80, 670), (200, 560)])
g('*', 400, [(200, C), (200, 380)], [(80, 588), (320, 450)], [(320, 588), (80, 450)])
g('#', 560, [(210, C), (150, B)], [(410, C), (350, B)], [(60, 470), (510, 470)], [(50, 230), (500, 230)])
g('%', 640, ('t', .8, [(490, C), (150, B)]), ('ot', .75, [(150, C), (250, 540), (150, 420), (50, 540)]), ('ot', .75, [(490, 280), (590, 160), (490, B), (390, 160)]))
g('&', 560, [(500, B), (150, 470), (150, 580), (220, C), (320, C), (370, 560), (76, 260), (76, 130), (160, B), (340, B), (500, 290)])
g('@', 760, ('t', .8, [(560, -20), (190, -20), (60, 120), (60, 460), (190, 610), (560, 610), (690, 480), (690, 200), (580, 130), (510, 200), (510, 440)]),
  ('t', .8, [(510, 440), (260, 330), (260, 140), (510, 240)]))
g('$', FW, [(406, 520), (406, 588), (140, 540), (86, 380), (406, 330), (406, 180), (250, 92), (80, 180)], [(250, 720), (250, 590)], [(250, 90), (250, -30)])
g('€', FW, [(436, 530), (436, C), (270, C), (140, 520), (140, 180), (270, B), (436, B), (436, 160)], [(46, 420), (360, 420)], [(46, 270), (330, 270)])
g('£', FW, [(400, 540), (400, 600), (330, C), (230, C), (160, 570), (160, 200), (76, B), (424, B)], [(66, 350), (330, 350)])
g('¥', FW, [(70, C), (250, 370), (430, C)], [(250, 370), (250, B)], [(100, 310), (400, 310)], [(100, 170), (400, 170)])
g('¢', FW, [(400, 520), (210, 520), (100, 400), (100, 230), (206, 122), (400, 122)], [(270, 640), (270, 520)], [(270, 120), (270, 0)])
g('¤', FW, ('o', [(250, 480), (390, 320), (250, 160), (110, 320)]), [(180, 400), (90, 490)], [(320, 400), (410, 490)], [(180, 240), (90, 150)], [(320, 240), (410, 150)])
g('§', 440, [(360, 580), (360, C), (150, C), (76, 580), (76, 480), (360, 310), (360, 230), (270, 170)], [(166, 440), (76, 380), (76, 300), (360, 130), (360, 20), (280, -60), (80, -60), (80, 20)])
g('¶', 500, [(420, C), (170, C), (70, 560), (70, 450), (170, 350), (270, 350)], [(270, C), (270, -60)], [(420, C), (420, -60)])
g('°', 320, ('ot', .8, [(160, C+14), (270, 540), (160, 410), (50, 540)]))
g('•', 300, ('f', [(150, 420), (260, 300), (150, 180), (40, 300)]))
g('·', 200, ('d', 100, 270, 58))
g('…', 640, ('d', 110, 50, 58), ('d', 320, 50, 58), ('d', 530, 50, 58))
g('‘', 200, [(130, 500), (74, C)])
g('’', 200, [(126, C), (70, 500)])
g('“', 340, [(130, 500), (74, C)], [(270, 500), (214, C)])
g('”', 340, [(126, C), (70, 500)], [(266, C), (210, 500)])
g('‚', 210, [(122, 62), (74, -70)])
g('„', 350, [(122, 62), (74, -70)], [(262, 62), (214, -70)])
g('‹', 280, [(216, 430), (70, 260), (216, 90)])
g('›', 280, [(64, 430), (210, 260), (64, 90)])
g('«', 470, [(216, 430), (70, 260), (216, 90)], [(406, 430), (260, 260), (406, 90)])
g('»', 470, [(64, 430), (210, 260), (64, 90)], [(254, 430), (400, 260), (254, 90)])
g('¡', 220, [(110, D+20), (110, 250)], ('d', 110, 430, 58))
g('¿', 400, [(338, -50), (250, D), (62, D), (62, 0), (210, 130), (210, 250)], ('d', 210, 430, 58))
g('†', 400, [(200, C), (200, -60)], [(70, 470), (330, 470)])
g('‡', 400, [(200, C), (200, -60)], [(70, 470), (330, 470)], [(70, 150), (330, 150)])
g('¬', FW, [(62, 380), (438, 380), (438, 200)])
g('µ', 430, [(70, X), (70, D)], [(70, 140), (166, B), (352, 240)], [(352, X), (352, B)])
g('←', 720, [(660, 300), (70, 300)], [(270, 500), (70, 300), (270, 100)])
g('→', 720, [(60, 300), (650, 300)], [(450, 500), (650, 300), (450, 100)])
g('↑', 520, [(260, -20), (260, 620)], [(80, 440), (260, 620), (440, 440)])
g('↓', 520, [(260, 640), (260, 0)], [(80, 180), (260, 0), (440, 180)])
g('✓', 560, [(60, 300), (210, 90), (500, 560)])
g('✗', 501, [(80, 540), (420, 80)], [(420, 540), (80, 80)])
g('■', 560, ('f', [(60, 40), (500, 40), (500, 480), (60, 480)]))
g('□', 560, ('o', [(100, 80), (460, 80), (460, 440), (100, 440)]))
g('◆', 560, ('f', [(280, 560), (520, 280), (280, 0), (40, 280)]))
g('◇', 560, ('o', [(280, 500), (460, 280), (280, 60), (100, 280)]))
# letters of other languages that are not a letter and an accent
g('ß', 440, [(70, B), (70, 560), (160, C), (300, C), (360, 560), (230, 400), (378, 270), (378, 130), (300, B), (190, B)])
g('ẞ', 480, [(70, B), (70, 560), (170, C), (400, C), (250, 410), (408, 280), (408, 130), (320, B), (200, B)])
g('Æ', 720, [(60, B), (92, 420), (366, C)], [(672, C), (366, C), (366, B), (672, B)], [(78, 270), (366, 270)], [(366, 370), (630, 370)])
g('æ', 640, [(320, X), (62, 262), (62, B), (320, 160)], [(320, 205), (580, 318), (580, X), (320, X), (320, 130), (400, B), (580, 92)])
g('Œ', 740, [(690, C), (170, C), (66, 550), (66, 150), (170, B), (690, B)], [(390, C), (390, B)], [(390, 365), (650, 365)])
g('œ', 690, ('o', [(210, X), (366, 240), (210, B), (54, 240)]), [(366, 205), (628, 318), (628, X), (366, X), (366, 130), (450, B), (628, 92)])
g('Ø', 501, ('o', [(150, C), (350, C), (434, 565), (434, 135), (350, B), (150, B), (66, 135), (66, 565)]), ('t', .8, [(450, 730), (50, -30)]))
g('ø', 440, ('o', [(220, X+14), (386, 240), (220, B-14), (54, 240)]), ('t', .8, [(366, 500), (74, -20)]))
g('Ð', 501, [(100, B), (100, C)], [(100, C), (438, 490), (438, 210), (100, B)], [(24, 350), (260, 350)])
g('Đ', 501, *G['Ð'][1])
g('đ', 430, *G['d'][1], [(200, 570), (424, 570)])
g('ð', 420, [(120, C), (352, 470), (352, 200), (220, B-6), (62, 200), (220, 390), (352, 290)], [(120, 510), (330, 640)])
g('Þ', 430, [(70, B), (70, C)], [(70, 550), (380, 380), (70, 190)])
g('þ', 420, [(98, C), (98, D)], [(98, X), (356, X), (356, 292), (98, B)])
g('Ł', 440, *G['L'][1], [(24, 270), (260, 420)])
g('ł', 270, [(100, C), (100, 135), (192, B)], [(16, 300), (190, 420)])
g('ı', 220, [(110, B), (110, X)])
g('ȷ', 260, G['j'][1][0])
g('Ħ', 540, [(90, B), (90, C)], [(450, B), (450, C)], [(90, 420), (450, 250)], [(20, 540), (520, 540)])
g('ħ', 420, *[[(x+10, y) for x, y in p] for p in G['h'][1]], [(0, 560), (230, 560)])
g('Ŧ', 480, *G['T'][1], [(130, 350), (350, 350)])
g('ŧ', 300, *G['t'][1], [(10, 270), (240, 270)])
g('Ŋ', 480, [(70, B), (70, C), (270, C), (410, 520), (410, 0), (290, -110)])
g('ŋ', 420, [(70, B), (70, X), (244, X), (350, 326), (350, -60), (240, D)])
g('ĸ', 400, [(70, B), (70, X)], [(70, 190), (330, X)], [(178, 290), (338, B)])
g('ſ', 300, [(110, B), (110, 580), (174, C), (290, 600)])
g('™', 700, ('t', .62, [(40, C), (270, C)]), ('t', .62, [(155, C), (155, 390)]), ('t', .62, [(350, 390), (350, C), (490, 520), (630, C), (630, 390)]))


def small(parts, k, dy, dx=0, m=.68):
    """A character made smaller, for fractions and the like."""
    out = []
    for p in parts:
        def f(q): return [(x*k+dx, y*k+dy) for x, y in q]
        if isinstance(p, list): out.append(('t', m, f(p)))
        elif p[0] == 'o': out.append(('ot', m, f(p[1])))
        elif p[0] == 'f': out.append(('f', f(p[1])))
        elif p[0] == 'd': out.append(('d', p[1]*k+dx, p[2]*k+dy, p[3]*k))
        else: out.append((p[0], p[1]*m, f(p[2])))
    return out


for a, b in zip('¹²³', '123'): g(a, 310, *small(G[b][1], .6, 290))
g('ª', 270, *small(G['a'][1], .62, 370))
g('º', 290, *small(G['o'][1], .62, 370))
for ch, a, b in (('½', '1', '2'), ('¼', '1', '4'), ('¾', '3', '4')):
    g(ch, 790, *small(G[a][1], .56, 306), ('t', .7, [(540, C), (240, B)]), *small(G[b][1], .56, 14, 480))
for ch, inner in (('©', 'C'), ('®', 'R')):
    g(ch, 760, ('ot', .7, [(230, C), (530, C), (700, 480), (700, 220), (530, B), (230, B), (60, 220), (60, 480)]), *small(G[inner][1], .56, 154, 252))

# ---- accents: drawn over a small letter, its middle at x=0; over a capital they stand higher
M = {'\u0300': [[(-86, 640), (34, 560)]], '\u0301': [[(-34, 560), (86, 640)]], '\u0302': [[(-92, 560), (0, 640), (92, 560)]], '\u030c': [[(-92, 640), (0, 560), (92, 640)]],
     '\u0303': [[(-110, 566), (-40, 624), (40, 566), (110, 624)]], '\u0308': [('d', -82, 604, 50), ('d', 82, 604, 50)], '\u0307': [('d', 0, 604, 54)],
     '\u0304': [[(-100, 600), (100, 600)]], '\u0306': [[(-92, 640), (-40, 566), (40, 566), (92, 640)]], '\u030a': [('ot', .7, [(0, 690), (76, 612), (0, 534), (-76, 612)])],
     '\u030b': [[(-100, 560), (-20, 640)], [(30, 560), (110, 640)]], '\u0327': [[(10, 20), (40, -80), (-20, -150), (-80, -150)]],
     '\u0328': [[(20, 30), (-30, -70), (40, -150), (90, -150)]], '\u0326': [[(20, -80), (-20, -180)]], '\u0312': [[(30, 660), (-14, 556)]]}
SPACING = {'´': '\u0301', '¨': '\u0308', '¯': '\u0304', '¸': '\u0327', 'ˆ': '\u0302', '˜': '\u0303', 'ˇ': '\u030c', '˘': '\u0306', '˙': '\u0307', '˚': '\u030a', '˝': '\u030b', '˛': '\u0328'}
MIDDLE = {'A': 270, 'a': 225, 'F': 230, 'L': 220, 'R': 230, 'r': 200, 'd': 200, 'j': 168, 'l': 100, 't': 150, 'k': 200, 'h': 200, 'J': 260, 'G': 250, 'E': 230, 'T': 240, 'U': 256}
BELOW = '\u0327\u0328\u0326'


def build(wt):
    bold = wt == 'Bold'
    W, H, k, dk = (120, 110, 1.09, 1.2) if bold else (74, 74, 1, .92)
    side = 16                               # white beside every letter, more than the skeletons' own
    e, off = (H-84)/2, side+(6 if bold else 0)
    A = [(-300, -300+e), (D, D+e), (B, B+e), (240, 240), (X, X-e), (C, C-e), (900, 900-e)]

    def my(y):
        for (a, a2), (b, b2) in zip(A, A[1:]):
            if y <= b: return a2+(y-a)*(b2-a2)/(b-a)
        return y

    def mp(pts, up=False): return [(x*k+off, y if up else my(y)) for x, y in pts]

    def sweep(pts, f=1, closed=False):
        n, out = pen(W*f, H*f), []
        if closed: pts = pts+[pts[0]]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            out.append(MultiPoint([(x0+a, y0+b) for a, b in n]+[(x1+a, y1+b) for a, b in n]).convex_hull)
        return unary_union(out)

    def dot(x, y, r):
        r *= dk; c = r*.42
        return Polygon([(x-r, y-c), (x-c, y-r), (x+c, y-r), (x+r, y-c), (x+r, y+c), (x+c, y+r), (x-c, y+r), (x-r, y+c)])

    def shape(parts, up=False):
        s = []
        for p in parts:
            if isinstance(p, list): s.append(sweep(mp(p, up)))
            elif p[0] == 'o': s.append(sweep(mp(p[1], up), 1, True))
            elif p[0] == 'ot': s.append(sweep(mp(p[2], up), p[1], True))
            elif p[0] == 't': s.append(sweep(mp(p[2], up), p[1]))
            elif p[0] == 'f': s.append(Polygon([(x*k+off, y) for x, y in p[1]]))
            else:
                (x, y), = mp([(p[1], p[2])], up)
                s.append(dot(x, max(y, p[3]*dk) if p[2] <= 60 else y, p[3]))
        return unary_union(s) if s else Polygon()

    shapes, adv = {}, {}
    for ch, (wd, parts) in G.items():
        shapes[ch], adv[ch] = shape(parts), wd if ch == '_' else wd*k+off*2
    for ch, m in SPACING.items():
        s = shape(M[m]); a, _, b, _ = s.bounds
        shapes[ch], adv[ch] = translate(s, 60-a, 0), b-a+120
    for ch, two in (('ŉ', '’n'), ('Ŀ', 'L·'), ('ŀ', 'l·'), ('Ĳ', 'IJ'), ('ĳ', 'ij')):
        shapes[ch], adv[ch] = unary_union([shapes[two[0]], translate(shapes[two[1]], adv[two[0]], 0)]), adv[two[0]]+adv[two[1]]
    for cp in list(range(0xC0, 0x180))+[0x218, 0x219, 0x21A, 0x21B, 0x1E80, 0x1E81, 0x1E82, 0x1E83, 0x1E84, 0x1E85, 0x1EF2, 0x1EF3]:
        ch = chr(cp); d = unicodedata.normalize('NFD', ch)
        if ch in shapes or len(d) != 2 or d[0] not in shapes or d[1] not in M: continue
        b0, mk = d
        base = {'i': 'ı', 'j': 'ȷ'}.get(b0, b0) if mk not in BELOW else b0
        s0 = shapes[base]
        if ch in 'ďťľĽ':                    # (the caron beside these is written as an apostrophe)
            a = {'ť': 180*k+off, 'Ľ': 250*k+off}.get(ch, s0.bounds[2]+22+W/2)
            m2 = sweep([(a+30, C-e), (a, 520)])
            shapes[ch], adv[ch] = unary_union([s0, m2]), max(adv[base], m2.bounds[2]+30)
            continue
        if ch == 'ģ': mk = '\u0312'
        if ch in 'ĢĶķĻļŅņŖŗ': mk = '\u0326'
        if b0 in MIDDLE: x = MIDDLE[b0]*k+off
        else: x = (s0.bounds[0]+s0.bounds[2])/2
        if mk == '\u0328': x = s0.bounds[2]-(150 if b0 in 'oO' else 70)
        dy = -e*.6 if mk in BELOW else e+(205 if b0.isupper() or b0 in 'lhdkbt' else 0)
        shapes[ch] = unary_union([s0, translate(shape(M[mk], True), x-off, dy)])
        adv[ch] = adv[base]

    # ---- kerning: the white between two letters, measured line by line; the wide pairs closed (figures stay, for columns)
    ys = list(range(20, 700, 40))

    def prof(ch):
        s, L, R = shapes[ch], [], []
        for y in ys:
            c = s.intersection(Polygon([(-300, y-14), (2000, y-14), (2000, y+14), (-300, y+14)]))
            L.append(None if c.is_empty else c.bounds[0]); R.append(None if c.is_empty else adv[ch]-c.bounds[2])
        return L, R

    letters = [c for c in shapes if c.isalpha() and ord(c) < 0x180 and c not in 'ªº']+list('.,-’”')
    P = {c: prof(c) for c in letters}

    def gap(a, b):
        t, n, mn = 0, 0, 999
        for i, y in enumerate(ys):
            r, l = P[a][1][i], P[b][0][i]
            if y > 480 and (r is None or l is None) and not (a.isupper() or b.isupper()): continue
            r, l = 190 if r is None else min(r, 190), 190 if l is None else min(l, 190)
            t += min(r+l, 230); n += 1; mn = min(mn, r+l)
        return t/n, mn

    want, kern = gap('n', 'n')[0]+34, []
    for a in letters:
        for b in letters:
            if a.islower() and b.isupper() or not (a.isalpha() or b.isalpha()): continue
            m, mn = gap(a, b)
            v = max(min(0, (want+40-m)*.6), 70-mn, -110)
            if v <= -16: kern.append((a, b, int(round(v))))

    # ---- the font
    names = {ch: ch if ch.isascii() and ch.isalpha() else 'uni%04X' % ord(ch) for ch in shapes}
    cmap = {ord(ch): n for ch, n in names.items()}
    for cp, ch in ((0xA0, ' '), (0xAD, '-'), (0x2010, '-'), (0x2011, '-'), (0x3BC, 'µ'), (0x2215, '/'), (0x2044, '/')): cmap[cp] = names[ch]

    def draw(s):
        p, s = TTGlyphPen(None), s.simplify(1.2)
        for poly in (s.geoms if isinstance(s, MultiPolygon) else [] if s.is_empty else [s]):
            if poly.area < 60: continue
            for ring, cw in [(poly.exterior, True)]+[(r, False) for r in poly.interiors if Polygon(r).area > 90]:
                c = [(int(round(x)), int(round(y))) for x, y in ring.coords[:-1]]
                c = [q for i, q in enumerate(c) if q != c[i-1]]
                if ring.is_ccw == cw: c.reverse()
                p.moveTo(c[0])
                for q in c[1:]: p.lineTo(q)
                p.closePath()
        return p.glyph()

    glyphs = {'.notdef': draw(sweep([(90, 60), (90, 640), (410, 640), (410, 60)], .7, True))}
    width = {'.notdef': 500}
    for ch, s in shapes.items(): glyphs[names[ch]], width[names[ch]] = draw(s), int(round(adv[ch]))
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(['.notdef']+list(names.values())); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics({n: (w, glyphs[n].xMin if glyphs[n].numberOfContours else 0) for n, w in width.items()})
    fb.setupHorizontalHeader(ascent=940, descent=-260, lineGap=0)
    fb.setupNameTable({'copyright': 'Copyright 2026 The Runik Project Authors (https://github.com/merciless146/RudolfOS)', 'familyName': 'Runik', 'styleName': wt, 'uniqueFontIdentifier': '1.000;RDLF;Runik-'+wt,
        'fullName': 'Runik'+(' Bold' if bold else ''), 'version': 'Version 1.000', 'psName': 'Runik-'+wt,
        'description': "Rudolf OS's own typeface, after the owner's handwritten alphabet of 2026-12-31: straight strokes, chisel-cut ends.",
        'licenseDescription': 'This Font Software is licensed under the SIL Open Font License, Version 1.1. This license is available with a FAQ at: https://openfontlicense.org',
        'licenseInfoURL': 'https://openfontlicense.org'})
    fb.setupOS2(version=4, sTypoAscender=940, sTypoDescender=-260, sTypoLineGap=0, usWinAscent=1000, usWinDescent=280, sxHeight=480, sCapHeight=700,
        usWeightClass=700 if bold else 400, fsType=0, achVendID='RDLF', fsSelection=(0x20 if bold else 0x40) | 0x80, yStrikeoutPosition=290, yStrikeoutSize=70)
    fb.setupPost(underlinePosition=-130, underlineThickness=70)
    fb.font['head'].macStyle = 1 if bold else 0
    fb.font['head'].created = fb.font['head'].modified = 3881520000; fb.font.recalcTimestamp = False     # (the same file from the same source)
    gasp = fb.font['gasp'] = newTable('gasp'); gasp.version, gasp.gaspRange = 1, {0xFFFF: 0x000A}        # (smoothed at every size)
    addOpenTypeFeaturesFromString(fb.font, 'languagesystem DFLT dflt; languagesystem latn dflt;\nfeature kern {\n'
        + ''.join(f'  pos {names[a]} {names[b]} {v};\n' for a, b, v in kern)+'} kern;')
    return fb.font, len(shapes), len(kern)


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
    os.makedirs(out, exist_ok=True)
    for wt in ('Regular', 'Bold'):
        f, n, nk = build(wt); p = os.path.join(out, 'Runik-'+wt)
        f.save(p+'.ttf'); f.flavor = 'woff'; f.save(p+'.woff')
        print(f'Runik-{wt}: {n} characters, {nk} kerning pairs, {os.path.getsize(p+".ttf")} bytes ({os.path.getsize(p+".woff")} as woff)')
