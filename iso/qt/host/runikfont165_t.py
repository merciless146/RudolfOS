#!/usr/bin/env python3
"""1.6.5: Runik, Rudolf OS's own typeface (libs/runik): the font files themselves. python3 runikfont165_t.py   (needs fonttools)"""
import os, sys
from fontTools.ttLib import TTFont
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../libs/runik'); n = f = 0
def ok(t, c, d=''):
    global n, f
    n += 1; f += not c; print(('PASS ' if c else 'FAIL ')+t+('' if c else ' - '+str(d)[:300]))
need = [chr(c) for c in list(range(0x20, 0x7F))+list(range(0xA0, 0x180))]+list('ȘșȚțẀẁẂẃẄẅỲỳẞ–—‘’‚“”„•…‹›€™−≤≥≠≈←→↑↓')
adv = {}
for st in ('Regular', 'Bold'):
    t = TTFont(f'{R}/Runik-{st}.ttf'); w = TTFont(f'{R}/Runik-{st}.woff'); cm = t.getBestCmap(); g = t['glyf']; hm = t['hmtx']; a = lambda c: hm[cm[ord(c)]][0]; adv[st] = a
    miss = [c for c in need if ord(c) not in cm]; ok(f'{st}: every letter and sign of Western, Central and Northern European languages', not miss, miss)
    empty = [c for c in need if ord(c) in cm and c not in ' \xa0' and not g[cm[ord(c)]].numberOfContours]; ok(f'{st}: ...none of them empty', not empty, empty)
    ok(f'{st}: figures are all as wide as each other', len({a(c) for c in '0123456789'}) == 1, [a(c) for c in '0123456789'])
    k = [r for l in t['GPOS'].table.LookupList.Lookup for s in l.SubTable for s in [getattr(s, 'ExtSubTable', s)] if getattr(s, 'Format', 0) == 1 for r in s.Coverage.glyphs]; ok(f'{st}: ...and never kerned', not {cm[ord(c)] for c in '0123456789'} & set(k)); ok(f'{st}: ...letters are', len(set(k)) > 50, len(set(k)))
    sh = {c: tuple(map(tuple, g[cm[ord(c)]].getCoordinates(g)[0])) for c in 'iîìíïjĵuúnñIl1|O0oQ'}; ok(f'{st}: no two of i î ì í ï, I l 1 |, O 0 Q o, u n are drawn alike', len(set(sh.values())) == len(sh))
    hh, o = t['hhea'], t['OS/2']; lo = min(g[x].yMin for x in t.getGlyphOrder() if g[x].numberOfContours); hi = max(g[x].yMax for x in t.getGlyphOrder() if g[x].numberOfContours)
    ok(f'{st}: nothing is cut off above or below a line', hi <= o.usWinAscent and -lo <= o.usWinDescent, (lo, hi)); ok(f'{st}: the name Runik, its weight, embedding allowed', t['name'].getDebugName(1) == 'Runik' and o.usWeightClass == (700 if st == 'Bold' else 400) and o.fsType == 0)
    ok(f'{st}: the page\'s file is the same font', w.getBestCmap() == cm and all(w['hmtx'][x] == hm[x] for x in t.getGlyphOrder()))
lic = ' '.join(open(R+'/OFL.txt').read().split()); ok('its licence, the SIL Open Font License 1.1, is beside it and named in both files', 'SIL OPEN FONT LICENSE Version 1.1' in lic and 'does not apply to any document created using the' in lic and all('SIL Open Font License, Version 1.1' in TTFont(f'{R}/Runik-{s}.ttf')['name'].getDebugName(13) for s in ('Regular', 'Bold')))
print(f'{n-f}/{n} passed'); sys.exit(bool(f))
