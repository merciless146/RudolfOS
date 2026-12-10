#!/usr/bin/env python3
"""1.6.4 (docs/plan-1.6.4.md Part 18, item 4 step 3): what the reader drew, measured on a frame of a stream (discread164_t.sh).
  discpix164.py box FILE SECONDS X Y   "white" when the 200x60 box at X,Y (720x480's coordinates) is the subtitles' white
                                       (its inside at least 225 everywhere), "picture" otherwise
  discpix164.py comb FILE SECONDS      the frame's combing: the mean of |2 row[y] - row[y-1] - row[y+1]| over its odd rows
                                       (two fields that disagree, as a woven interlaced frame of something moving)
GPL-2.0-or-later."""
import subprocess, sys
W, H = 720, 480
def frame(f, t):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-ss', t, '-i', f, '-frames:v', '1', '-vf', 'scale=%d:%d' % (W, H), '-f', 'rawvideo',
                          '-pix_fmt', 'gray', '-'], capture_output=True).stdout
    if len(raw) < W * H: sys.exit('no frame at %s s in %s' % (t, f))
    return raw
op = sys.argv[1]
if op == 'box':
    f, t, x0, y0 = sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]); r = frame(f, t)
    inside = [r[y * W + x] for y in range(y0 + 6, y0 + 60 - 6) for x in range(x0 + 6, x0 + 200 - 6)]
    print('white' if min(inside) >= 225 else 'picture')
elif op == 'comb':
    r = frame(sys.argv[2], sys.argv[3]); s = n = 0
    for y in range(1, H - 1, 2):
        a, b, c = r[(y - 1) * W:y * W], r[y * W:(y + 1) * W], r[(y + 1) * W:(y + 2) * W]
        s += sum(abs(2 * b[x] - a[x] - c[x]) for x in range(0, W, 2)); n += W // 2
    print(round(s / n, 1))
else: sys.exit('box or comb')
