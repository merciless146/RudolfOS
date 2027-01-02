# 1.6.5 (docs/plan-1.6.5.md Part 13, item 1): subpix165_t.sh's own part: which text follows fontconfig's coloured (subpixel) smoothing, in Chromium and in
# Native. A point follows it where the same engine's picture of the same state has another colour there under a fontconfig asking for rgb than under one
# asking for none.   subpix165.py DIR       DIR/rgb and DIR/none: same_t.sh's pictures (CASE.PART.std.png Chromium's, .nat.png Native's). DIR/map-*.png: red
# Chromium's alone, green Native's alone, yellow both.       GPL-2.0-or-later.
import glob, os, sys, numpy as np
from PIL import Image
D = sys.argv[1]; R = {}; TITLE = 36   # (a window's frame and title bar, above its page)
def pic(f): return np.asarray(Image.open(f).convert('RGB')).astype(int)
def follows(case, e):
    a, b = (pic(f'{D}/{v}/{case}.{e}.png') for v in ('rgb', 'none'))
    if a.shape != b.shape: return None
    d = a - b; return (np.abs(d).max(2) > 6) & (d.max(2) - d.min(2) > 10)   # (another colour, not another grey)
for f in sorted(glob.glob(D + '/rgb/*.*.std.png')):
    n = os.path.basename(f)[:-8]
    if not all(os.path.exists(f'{D}/{v}/{n}.{e}.png') for v in ('rgb', 'none') for e in ('std', 'nat')): continue
    c, w = follows(n, 'std'), follows(n, 'nat')
    if c is None or w is None or c.shape != w.shape: print(f'{n:24} the two runs are of another size'); continue
    Image.fromarray(np.dstack([c * 255, w * 255, c * 0]).astype(np.uint8)).save(f'{D}/map-{n}.png')
    for name, s in ([(n + ' page', slice(TITLE, None)), (n + ' title bar', slice(0, TITLE))] if n.endswith('.win') else [(n, slice(None))]):
        a, b = int(c[s].sum()), int(w[s].sum()); R[name] = (a, b, int((c[s] & w[s]).sum()))
print(f"{'part':30} {'Chromium':>9} {'Native':>8}   of Chromium's, in Native too")
for k, (a, b, t) in R.items(): print(f"{k:30} {a:9} {b:8}   {'-' if not a else f'{100 * t / a:.0f} %'}")
