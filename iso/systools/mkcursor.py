#!/usr/bin/env python3
"""The page's cursor shapes for C:  python3 mkcursor.py OUT.h

1.6.4 (docs/plan-1.6.4.md Part 24, item 1): base_v24.html's CURS and CURCOL are the one place the cursor shapes live; this
reads them at build time, the way iso/sys/apps/mksettings.py reads them for Settings' Preview, and writes cairo drawing code
for the native desktop (rudolf-native.c) and the cursor theme's writer (rudolf-cursor.c): every pointer as its path (rounded
where the page rounds it, outlined where it is an outline), the tip's wedge, and the loading shapes' frames (the ring, the
pulsing dots, the arrow with its small spinner) as 8 or 12 frames. The Xcursor theme is drawn from this same header, never
from a file from elsewhere. Run by iso/mkrootfs.sh and the Native tests; the header it writes is kept in the tree and checked
by iso/qt/shell2/curs24_t.js (--check: it must be what this makes). GPL-2.0-or-later.
"""
import math, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ISO = os.path.dirname(HERE)
TOP = os.path.dirname(ISO)
BASE = os.path.join(TOP, 'desktop', 'base_v24.html')
CHECK = '--check' in sys.argv
ARGS = [a for a in sys.argv[1:] if a != '--check']
OUT = ARGS[0] if ARGS else os.path.join(ISO, 'sys', 'cursor24.h')


def die(m):
    sys.stderr.write('mkcursor.py: ' + m + '\n')
    sys.exit(1)


def jslit(src, i=0):
    """a JS literal (arrays, objects, strings, numbers, null/true/false; a name or a call is kept as None) from src[i]: (value, end)"""
    def ws(i):
        while i < len(src) and src[i] in ' \t\r\n':
            i += 1
        return i
    i = ws(i)
    c = src[i]
    if c == '[':
        a = []
        i = ws(i + 1)
        while src[i] != ']':
            v, i = jslit(src, i)
            a.append(v)
            i = ws(i)
            if src[i] == ',':
                i = ws(i + 1)
        return a, i + 1
    if c == '{':
        o = {}
        i = ws(i + 1)
        while src[i] != '}':
            m = re.compile(r"'([^']*)'|(\w+)").match(src, i)
            k = m.group(1) if m.group(1) is not None else m.group(2)
            i = ws(m.end())
            if src[i] != ':':
                die('a JS object literal mkcursor.py cannot read at: ' + src[i:i + 40])
            v, i = jslit(src, i + 1)
            o[k] = v
            i = ws(i)
            if src[i] == ',':
                i = ws(i + 1)
        return o, i + 1
    if c in "'\"":
        j = i + 1
        b = ''
        while src[j] != c:
            if src[j] == '\\':
                b += src[j + 1]
                j += 2
                continue
            b += src[j]
            j += 1
        return b, j + 1
    m = re.compile(r'-?(\d+\.?\d*|\.\d+)(e-?\d+)?').match(src, i)
    if m:
        return float(m.group(0)), m.end()
    m = re.compile(r'[\w.$]+').match(src, i)
    if not m:
        die('a JS literal mkcursor.py cannot read at: ' + src[i:i + 40])
    j = m.end()
    if j < len(src) and src[j] == '(':
        depth = 0
        for k in range(j, len(src)):
            if src[k] == '(':
                depth += 1
            elif src[k] == ')':
                depth -= 1
                if not depth:
                    j = k + 1
                    break
    return {'null': None, 'true': True, 'false': False}.get(m.group(0)), j


def jsconst(src, name, what):
    m = re.search(r'const ' + re.escape(name) + r'\s*=\s*', src)
    if not m:
        die("%s's %s was not found" % (what, name))
    return jslit(src, m.end())[0]


def svgpath(d):
    """an SVG path as cairo's: ('M',x,y), ('L',x,y), ('C',x1,y1,x2,y2,x,y), ('Z',) (absolute; arcs made curves)"""
    toks = re.findall(r'[MmLlHhVvCcSsZzAa]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?', d)
    i = 0
    o = []
    cx = cy = sx = sy = 0
    cmd = None
    lc = None

    def num():
        nonlocal i
        v = float(toks[i])
        i += 1
        return v

    def flag():
        nonlocal i
        t = toks[i]
        if len(t) > 1 and t[0] in '01':
            toks[i] = t[1:]
            return float(t[0])
        i += 1
        return float(t)

    while i < len(toks):
        if re.match(r'[A-Za-z]', toks[i]):
            cmd = toks[i]
            i += 1
        rel = cmd.islower()
        C = cmd.upper()
        ox, oy = (cx, cy) if rel else (0, 0)
        if C == 'Z':
            o.append(('Z',))
            cx, cy = sx, sy
            lc = None
            continue
        if C == 'M':
            cx, cy = ox + num(), oy + num()
            sx, sy = cx, cy
            o.append(('M', cx, cy))
            cmd = 'l' if rel else 'L'
            lc = None
        elif C == 'L':
            cx, cy = ox + num(), oy + num()
            o.append(('L', cx, cy))
            lc = None
        elif C == 'H':
            cx = ox + num()
            o.append(('L', cx, cy))
            lc = None
        elif C == 'V':
            cy = (cy if rel else 0) + num()
            o.append(('L', cx, cy))
            lc = None
        elif C in 'CS':
            if C == 'C':
                x1, y1 = ox + num(), oy + num()
            else:
                x1, y1 = (2 * cx - lc[0], 2 * cy - lc[1]) if lc else (cx, cy)
            x2, y2, x, y = ox + num(), oy + num(), ox + num(), oy + num()
            o.append(('C', x1, y1, x2, y2, x, y))
            lc = (x2, y2)
            cx, cy = x, y
        elif C == 'A':
            rx, ry, phi, fa, fs = num(), num(), num(), flag(), flag()
            x, y = ox + num(), oy + num()
            lc = None
            dx, dy = (cx - x) / 2, (cy - y) / 2
            lam = dx * dx / (rx * rx) + dy * dy / (ry * ry)
            if lam > 1:
                rx *= math.sqrt(lam)
                ry *= math.sqrt(lam)
            num_ = rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx
            den = rx * rx * dy * dy + ry * ry * dx * dx
            co = math.sqrt(max(0, num_ / den)) * (-1 if fa == fs else 1)
            ccx, ccy = co * rx * dy / ry + (cx + x) / 2, -co * ry * dx / rx + (cy + y) / 2
            a1 = math.atan2((cy - ccy) / ry, (cx - ccx) / rx)
            a2 = math.atan2((y - ccy) / ry, (x - ccx) / rx)
            da = a2 - a1
            if fs and da < 0:
                da += 2 * math.pi
            if not fs and da > 0:
                da -= 2 * math.pi
            n = max(1, int(math.ceil(abs(da) / (math.pi / 2) - 1e-9)))
            st = da / n
            k = 4 / 3 * math.tan(st / 4)
            for j in range(n):
                t1 = a1 + j * st
                t2 = t1 + st
                p1 = (ccx + rx * math.cos(t1), ccy + ry * math.sin(t1))
                p2 = (ccx + rx * math.cos(t2), ccy + ry * math.sin(t2))
                o.append(('C', p1[0] - k * rx * math.sin(t1), p1[1] + k * ry * math.cos(t1), p2[0] + k * rx * math.sin(t2), p2[1] - k * ry * math.cos(t2), p2[0], p2[1]))
            cx, cy = x, y
    return o


def polygon(pts, r=0):
    """the page's curPoly: straight, or rounded at every corner by r (quadratics, as the page's Q)"""
    n = len(pts)
    if not r:
        return [('M', pts[0][0], pts[0][1])] + [('L', p[0], p[1]) for p in pts[1:]] + [('Z',)]
    def d(i):
        q = pts[(i + n - 1) % n]; p = pts[i]; s = pts[(i + 1) % n]
        l1 = math.hypot(q[0] - p[0], q[1] - p[1]) or 1
        l2 = math.hypot(s[0] - p[0], s[1] - p[1]) or 1
        m = min(r, l1 / 2, l2 / 2)
        return ((p[0] + (q[0] - p[0]) / l1 * m, p[1] + (q[1] - p[1]) / l1 * m),
                (p[0] + (s[0] - p[0]) / l2 * m, p[1] + (s[1] - p[1]) / l2 * m), p)
    c = [d(i) for i in range(n)]
    m = ((c[0][0][0] + c[n - 1][1][0]) / 2, (c[0][0][1] + c[n - 1][1][1]) / 2)
    o = [('M', m[0], m[1])]
    for a, b, p in c:
        o.append(('L', a[0], a[1]))
        # a quadratic as cairo's cubic (2/3 of the way to the corner)
        o.append(('C', a[0] + (p[0] - a[0]) * 2 / 3, a[1] + (p[1] - a[1]) * 2 / 3,
                  b[0] + (p[0] - b[0]) * 2 / 3, b[1] + (p[1] - b[1]) * 2 / 3, b[0], b[1]))
    o.append(('Z',))
    return o


def tip(pts):
    """the page's curTip: the first ~6 px of the point, a wedge between its two edges"""
    p = pts[0]
    def u(a, b):
        l = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
        return ((b[0] - a[0]) / l, (b[1] - a[1]) / l)
    a = u(p, pts[1]); b = u(p, pts[-1])
    la = min(6, math.hypot(pts[1][0] - p[0], pts[1][1] - p[1]) * .8)
    lb = min(6, math.hypot(pts[-1][0] - p[0], pts[-1][1] - p[1]) * .8)
    return [('M', p[0], p[1]), ('L', p[0] + a[0] * la, p[1] + a[1] * la), ('L', p[0] + b[0] * lb, p[1] + b[1] * lb), ('Z',)]


def arc_ops(cx, cy, r, a0, a1):
    """an arc as cubics (degrees, clockwise, 0 = right; 90 degrees a curve), as the page's curArc"""
    a0 = math.radians(a0); a1 = math.radians(a1)
    n = max(1, int(math.ceil(abs(a1 - a0) / (math.pi / 2) - 1e-9)))
    st = (a1 - a0) / n
    k = 4 / 3 * math.tan(st / 4)
    o = [('M', cx + r * math.cos(a0), cy + r * math.sin(a0))]
    for j in range(n):
        t1 = a0 + j * st; t2 = t1 + st
        p1 = (cx + r * math.cos(t1), cy + r * math.sin(t1))
        p2 = (cx + r * math.cos(t2), cy + r * math.sin(t2))
        o.append(('C', p1[0] - k * r * math.sin(t1), p1[1] + k * r * math.cos(t1),
                  p2[0] + k * r * math.sin(t2), p2[1] - k * r * math.cos(t2), p2[0], p2[1]))
    return o


def circle_ops(cx, cy, r):
    o = [('M', cx - r, cy)]
    k = 0.5522847498 * r
    o += [('C', cx - r, cy - k, cx - k, cy - r, cx, cy - r),
          ('C', cx + k, cy - r, cx + r, cy - k, cx + r, cy),
          ('C', cx + r, cy + k, cx + k, cy + r, cx, cy + r),
          ('C', cx - k, cy + r, cx - r, cy + k, cx - r, cy)]
    return o


base = open(BASE, encoding='utf-8').read()
CURS = jsconst(base, 'CURS', 'base_v24.html')
CURCOL = jsconst(base, 'CURCOL', 'base_v24.html')
ORDER = ['arrow', 'slim', 'rounded', 'outline', 'hand', 'text', 'move', 'ew', 'ns', 'nwse', 'nesw', 'no', 'wait', 'cross', 'grab', 'ring', 'dots', 'prog']
for k in ORDER:
    if k not in CURS:
        die('base_v24.html CURS has no %s: the page and this header would not be the same shapes' % k)

out = ['/* (generated by iso/systools/mkcursor.py from desktop/base_v24.html CURS and CURCOL: never by hand) */',
       '#ifndef RUDOLF_CURSOR24_H', '#define RUDOLF_CURSOR24_H', '#include <cairo.h>', '#include <math.h>', '#include <stdio.h>', '#include <stdlib.h>', '#include <string.h>',
       '#define CUR_LW 1.4   /* the outline\'s width at 24 px, as the page draws it */',
       'typedef struct { int n; const short *p; } CurOps;   /* (n ops, each its code then only its points, in thousandths of a pixel at 24 px: 0 move x y, 1 line x y, 2 curve x1 y1 x2 y2 x y, 3 close. Packed so: the Settings app, which draws the Preview from them, stays within a native app\'s 1 MB budget) */',
       'typedef struct { const char *k; int frames, hx, hy, outline; const CurOps *fr; const CurOps *tip; const CurOps *ring; } CurShape;   /* (fr: the body, one frame when it has a ring; ring: its frames, when the shape is a ring) */']

# the pointers and the static shapes
# (the shapes Settings' Preview draws: its eight tiles, settings_acc.c. Settings defines CUR24_PREVIEW_ONLY and gets the others
#  as empty shapes, so the data it never draws stays out of a native app's 1 MB budget; rudolf-cursor and rudolf-native get all)
PREVIEW = ['arrow', 'slim', 'rounded', 'outline', 'wait', 'ring', 'dots', 'prog']
for k in ORDER:
    c = CURS[k]
    RING = PROGRING = None
    first = len(out)
    if 'prog' in c:
        r, w, cx, cy = c['prog']
        n = int(c.get('fr', 8))
        arrow = polygon([(p[0], p[1]) for p in c['poly']])
        t = tip([(p[0], p[1]) for p in c['poly']])
        shapes = [('1', arrow, t)]
        PROGRING = [(str(f), arc_ops(cx, cy, r, -90 + f * (360 / n), -90 + f * (360 / n) + 250)) for f in range(n)]
    elif 'ring' in c:
        r, w, ang = c['ring']
        n = int(c.get('fr', 8))
        shapes = [(str(f), arc_ops(12, 12, r, -90 + f * (360 / n), -90 + f * (360 / n) + ang), None) for f in range(n)]
    elif 'dots' in c:
        r, rad = c['dots']
        n = int(c.get('fr', 12))
        shapes = []
        for f in range(n):
            o = []
            for i in range(3):
                ph = ((f / n) + i / 3) % 1
                kk = .5 + .5 * max(0, math.sin(ph * math.pi * 2))
                ang = i * 2 * math.pi / 3 - math.pi / 2
                o += circle_ops(12 + rad * math.cos(ang), 12 + rad * math.sin(ang), r * kk)
            shapes.append((str(f), o, None))
    elif 'poly' in c:
        pts = [(p[0], p[1]) for p in c['poly']]
        shapes = [('1', polygon(pts, c.get('r', 0)), tip(pts))]
    elif 'p' in c:
        shapes = [('1', svgpath(re.search(r'd="([^"]*)"', c['p']).group(1)), None)]
    else:
        die('%s: no poly, p, ring, dots or prog' % k)
    if PROGRING:
        for f, ops in PROGRING:
            flat = []
            for op in ops:
                flat += [{'M': 0, 'L': 1, 'C': 2, 'Z': 3}[op[0]]] + list(op[1:])
            out.append('static const short CURP_%s_ring_%s[] = { %s };' % (k, f, ', '.join('%d' % round(v * 1000) for v in flat)))
        out.append('static const CurOps CURSOPS_%s_ring[] = { %s };' % (k, ', '.join('{ %d, CURP_%s_ring_%s }' % (len(ops), k, f) for f, ops in PROGRING)))
    for f, ops, t in shapes:
        flat = []
        for op in ops:
            flat += [{'M': 0, 'L': 1, 'C': 2, 'Z': 3}[op[0]]] + list(op[1:])
        out.append('static const short CURP_%s_%s[] = { %s };' % (k, f, ', '.join('%d' % round(v * 1000) for v in flat)))
    out.append('static const CurOps CURSOPS_%s[] = { %s };' % (k, ', '.join('{ %d, CURP_%s_%s }' % (len(ops), k, f) for f, ops, t in shapes)))
    if shapes[0][2]:
        t = shapes[0][2]
        flat = []
        for op in t:
            flat += [{'M': 0, 'L': 1, 'C': 2, 'Z': 3}[op[0]]] + list(op[1:])
        out.append('static const short CURTIP_%s[] = { %s };' % (k, ', '.join('%d' % round(v * 1000) for v in flat)))
        out.append('static const CurOps CURTIPR_%s[] = { { %d, CURTIP_%s } };' % (k, len(t), k))
    if k not in PREVIEW:
        stub = ['static const CurOps CURSOPS_%s[] = { { 0, 0 } };' % k]
        if shapes[0][2]:
            stub.append('static const CurOps CURTIPR_%s[] = { { 0, 0 } };' % k)
        out[first:] = ['#ifndef CUR24_PREVIEW_ONLY'] + out[first:] + ['#else'] + stub + ['#endif']
    out.append('#define CURSH_%s %d' % (k.upper(), ORDER.index(k)))

out.append('static const CurShape CURSHAPES[] = {')
for k in ORDER:
    c = CURS[k]
    n = int(c.get('fr', 1))
    h = c['h']
    outline = 1 if c.get('o') else 0
    tipref = 'CURTIPR_%s' % k if 'poly' in c else '0'
    ringref = ('CURSOPS_%s' % k) if ('ring' in c) else ('CURSOPS_%s_ring' % k) if ('prog' in c) else '0'
    bodyref = '0' if ('ring' in c) else ('CURSOPS_%s' % k)
    frames = n if ('ring' in c or 'prog' in c) else n
    out.append('\t{ "%s", %d, %d, %d, %d, %s, %s, %s },' % (k, frames, int(h[0]), int(h[1]), outline, bodyref, tipref, ringref))
out.append('};')
out.append('#define NCURSHAPES %d' % len(ORDER))
out.append('static inline int cur_shape_index(const char *k) { for (int i = 0; i < NCURSHAPES; i++) if (!strcmp(CURSHAPES[i].k, k)) return i; return -1; }')
out.append('''/* the shapes as cairo draws them: the page's CURS, frame by frame (1.6.4 Part 24) */
#define CURV(i) (p[i] / 1000.0)
static void cur_path(cairo_t *cr, const CurOps *o) { const short *p = o->p; for (int i = 0; i < o->n; i++) switch (p[0] / 1000) {
	case 0: cairo_move_to(cr, CURV(1), CURV(2)); p += 3; break; case 1: cairo_line_to(cr, CURV(1), CURV(2)); p += 3; break;
	case 2: cairo_curve_to(cr, CURV(1), CURV(2), CURV(3), CURV(4), CURV(5), CURV(6)); p += 7; break; default: cairo_close_path(cr); p += 1; } }
#undef CURV
static void cur_col(cairo_t *cr, const double *c) { cairo_set_source_rgb(cr, c[0], c[1], c[2]); }
static void cur_ring(cairo_t *cr, const CurOps *o, const double fill[3], const double line[3])
{
	cairo_set_line_join(cr, CAIRO_LINE_JOIN_ROUND); cairo_set_line_cap(cr, CAIRO_LINE_CAP_ROUND);
	cairo_new_path(cr); cur_path(cr, o); cairo_set_line_width(cr, CUR_LW * 2.6); cur_col(cr, line); cairo_stroke(cr);
	cairo_new_path(cr); cur_path(cr, o); cairo_set_line_width(cr, CUR_LW * 1.8); cur_col(cr, fill); cairo_stroke(cr);
}
/* one frame of a shape at 24 x 24 units: fill and line are its body's and outline's colours; tip (or NULL) the point's,
   the page's "White with a coloured tip" */
static void cur_draw_frame(cairo_t *cr, const CurShape *s, int fr, const double fill[3], const double line[3], const double tipc[3])
{
	if (fr < 0 || fr >= s->frames) fr = 0;
	cairo_set_line_join(cr, CAIRO_LINE_JOIN_ROUND); cairo_set_line_cap(cr, CAIRO_LINE_CAP_ROUND);
	if (s->ring && !s->fr) { cur_ring(cr, &s->ring[fr], fill, line); return; }
	if (!strcmp(s->k, "dots")) { cur_col(cr, fill); cur_path(cr, &s->fr[fr]); cairo_fill(cr); return; }
	if (s->outline) {
		cairo_new_path(cr); cur_path(cr, &s->fr[0]); cairo_set_line_width(cr, CUR_LW * 3.4); cur_col(cr, line); cairo_stroke(cr);
		cairo_new_path(cr); cur_path(cr, &s->fr[0]); cairo_set_line_width(cr, CUR_LW * 1.7); cur_col(cr, fill); cairo_stroke(cr);
	}
	else {
		cairo_new_path(cr); cur_path(cr, &s->fr[0]); cur_col(cr, fill); cairo_fill_preserve(cr); cur_col(cr, line); cairo_set_line_width(cr, CUR_LW); cairo_stroke(cr);
		if (tipc && s->tip) { cairo_new_path(cr); cur_path(cr, &s->tip[0]); cur_col(cr, tipc); cairo_fill_preserve(cr); cur_col(cr, line); cairo_set_line_width(cr, CUR_LW * .8); cairo_stroke(cr); }
	}
	if (s->ring) cur_ring(cr, &s->ring[fr], fill, line);
}''')

# the colours: the page's CURCOL and accent56.js's acVariant (Negative: opposite hue, lightness 82 or 26)
out.append('/* the page\'s CURCOL: the body and the outline */')
out.append('static const char *const CURCOL24[][3] = {%s};' % ','.join('{ "%s", "%s", "%s" }' % (k, v[0], v[1]) for k, v in CURCOL.items()))
out.append('''static void cur_rgb(const char *h, double o[3])
{
\tunsigned v = 0; o[0] = o[1] = o[2] = 0; if (!h) return;
\tif (h[0] == '#') h++;
\tif (strlen(h) == 3) { unsigned a, b, c; sscanf(h, "%1x%1x%1x", &a, &b, &c); v = a * 17 << 16 | b * 17 << 8 | c * 17; }
\telse if (strlen(h) >= 6) sscanf(h, "%6x", &v);
\to[0] = (v >> 16 & 255) / 255.0; o[1] = (v >> 8 & 255) / 255.0; o[2] = (v & 255) / 255.0;
}
static double cur_hue(double r, double g, double b, double mx, double mn, double d)
{
\tdouble h; if (d == 0) return 0;
\tif (mx == r) h = fmod((g - b) / d, 6); else if (mx == g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
\th *= 60; return h < 0 ? h + 360 : h;
}
static void cur_hsl(const double c[3], double *h, double *s, double *l)
{
\tdouble mx = fmax(c[0], fmax(c[1], c[2])), mn = fmin(c[0], fmin(c[1], c[2])), d = mx - mn;
\t*l = (mx + mn) / 2; *s = d == 0 ? 0 : d / (1 - fabs(2 * *l - 1)); *h = cur_hue(c[0], c[1], c[2], mx, mn, d);
}
static void cur_hsl_hex(double h, double s, double l, char o[8])
{
\tdouble c = (1 - fabs(2 * l - 1)) * s, x = c * (1 - fabs(fmod(h / 60, 2) - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
\tif (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
\telse if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
\tsnprintf(o, 8, "#%02x%02x%02x", (unsigned)lround((r + m) * 255), (unsigned)lround((g + m) * 255), (unsigned)lround((b + m) * 255));
}
/* accent56.js's acVariant: negative (opposite hue, its lightness at the other end: pale 82 or deep 26), comp (opposite hue),
   normal (the accent itself) */
static void cur_variant(const char *hex, const char *mode, char o[8])
{
\tdouble c[3], h, s, l; cur_rgb(hex, c); cur_hsl(c, &h, &s, &l);
\tif (mode && !strcmp(mode, "negative")) { cur_hsl_hex(fmod(h + 180, 360), s, l < .62 ? .82 : .26, o); return; }
\tif (mode && (!strcmp(mode, "comp") || !strcmp(mode, "complementary"))) { cur_hsl_hex(fmod(h + 180, 360), s, l, o); return; }
\tsnprintf(o, 8, "%s", hex && hex[0] == '#' ? hex : "#000000");
}
/* the point\'s colour as the page\'s curTipColour: #ff2020, or the theme colour in the mode chosen */
static void cur_tip_colour(const char *ctip, const char *ctipm, const char *accent, char o[8])
{
\tif (!ctip || strcmp(ctip, "theme")) { snprintf(o, 8, "#ff2020"); return; }
\tcur_variant(accent && accent[0] == \'#\' ? accent : "#2563eb", ctipm, o);
}
''')
out += ['#endif']

text = '\n'.join(out) + '\n'
if CHECK:
    have = open(OUT, encoding='utf-8').read() if os.path.exists(OUT) else ''
    if have != text:
        sys.stderr.write('mkcursor.py: %s is not what base_v24.html makes: run python3 iso/systools/mkcursor.py\n' % OUT)
        sys.exit(1)
    print('mkcursor: %s is what base_v24.html makes' % OUT)
else:
    open(OUT, 'w', encoding='utf-8').write(text)
    print('wrote %s (%d shapes)' % (OUT, len(ORDER)))
