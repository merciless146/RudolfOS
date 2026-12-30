#!/usr/bin/env python3
# 1.6.5 (docs/plan-1.6.5.md Part 11): is the screen the same with the native desktop's compositor and without it? For comp165_t.sh and comp165pop_t.sh.
#   compsame.py A.png B.png STATE [-t TOL] [-r X,Y,W,H] [-m X,Y,ZOOM]     prints how many points differ by more than TOL (0) of 255
# With the compositor two things are other than without it, and are meant to be (comp165shadow_t.sh looks at them): a window's round corners, and its shadow where
# it falls on another window. Those points alone are left out, from the windows of STATE (rudolf-native's state file) as they stand now: the 10 points at each corner, and
# what of one window lies within 40 points of another (its shadow: 10 lower). Where shadows lie on the desktop a colour may be 1 off: they are mixed by the X server and
# not by the desktop. -m: the magnifier is on, at X Y.          GPL-2.0-or-later.
import re, subprocess, sys
import numpy as np
from PIL import Image

def main(v):
    a, b, state = v[:3]; tol, box, mag = 0, None, None
    for k, x in zip(v[3::2], v[4::2]):
        if k == '-t': tol = int(x)
        elif k == '-r': box = [int(q) for q in x.split(',')]
        elif k == '-m': mag = [float(q) for q in x.split(',')]
        else: sys.exit('compsame.py: ' + k)
    p, q = (np.asarray(Image.open(f).convert('RGB')).astype(int) for f in (a, b)); h, w = p.shape[:2]; fr = []
    for l in open(state):
        m = re.match(r'client \w+ (\w+) .* min=0 .* full=0 ', l)
        if not m: continue
        o = subprocess.run(['xwininfo', '-id', '0x' + m[1]], capture_output=True, text=True).stdout; g = [re.search(r'%s: +(-?\d+)' % n, o) for n in ('Absolute upper-left X', 'Absolute upper-left Y', 'Width', 'Height')]
        if all(g) and 'IsViewable' in o: fr.append([int(x[1]) for x in g])
    y, x = np.mgrid[0:h, 0:w].astype(float)
    if mag: x = (x - mag[0]) / mag[2] + mag[0]; y = (y - mag[1]) / mag[2] + mag[1]
    e = 1 if mag else 0   # (magnified, a point is mixed with the one beside it)
    inside = lambda r, d: (x >= r[0] - d - e) & (x < r[0] + r[2] + d + e) & (y >= r[1] - d - e) & (y < r[1] + r[3] + d + e)
    skip = np.zeros((h, w), bool); near = np.zeros((h, w), bool)
    for i, r in enumerate(fr):
        s = inside([r[0], r[1] + 10, r[2], r[3]], 40); near |= s
        for cx in (r[0], r[0] + r[2] - 10):
            for cy in (r[1], r[1] + r[3] - 10): skip |= inside([cx, cy, 10, 10], 0)
        for j, o in enumerate(fr):
            if j != i: skip |= s & inside(o, 0) & ~((x >= r[0] + e) & (x < r[0] + r[2] - e) & (y >= r[1] + e) & (y < r[1] + r[3] - e))
    d = np.abs(p - q).max(axis=2); bad = (d > np.where(near, max(tol, 1), tol)) & ~skip
    if box: bad = bad[box[1]:box[1] + box[3], box[0]:box[0] + box[2]]
    print(int(bad.sum()))

main(sys.argv[1:])
