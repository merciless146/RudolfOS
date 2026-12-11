#!/usr/bin/env python3
"""1.6.4 (docs/plan-1.6.4.md Part 18, item 4 step 3): what the reader drew, measured on a frame of a stream (discread164_t.sh).
  discpix164.py box FILE SECONDS X Y   "white" when the 200x60 box at X,Y (720x480's coordinates) is the subtitles' white
                                       (its inside at least 225 everywhere), "picture" otherwise
  discpix164.py comb FILE SECONDS      the frame's combing: the mean of |2 row[y] - row[y-1] - row[y+1]| over its odd rows
                                       (two fields that disagree, as a woven interlaced frame of something moving)
  discpix164.py menu FILE              (step 4, menu.iso's stream) what was shown, four times a second, as runs: each run
                                       "ABC:HZ:N", A button 1's box, B button 2's, C the picture's middle (Y yellow, R red,
                                       G green, B the menu's blue, ? other), HZ the sound's tone over the run (0 silence),
                                       N its length in quarter seconds; then the stream's picture and sound lengths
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
elif op == 'menu':
    import struct
    f = sys.argv[2]
    d = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-vf', 'fps=4,scale=72:48', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
    a = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-map', '0:a', '-f', 's16le', '-ac', '1', '-ar', '48000', '-'], capture_output=True).stdout
    x = struct.unpack('<%dh' % (len(a) // 2), a); F = 72 * 48 * 3
    def cls(o):
        r, g, b = d[o:o + 3]
        return 'Y' if r > 180 and g > 180 and b < 100 else 'R' if r > 180 and g < 80 and b < 80 else 'G' if g > 100 and r < 80 and b < 80 else 'B' if b > 120 and r < 80 else '?'
    runs = []
    for i in range(len(d) // F):
        k = ''.join(cls(i * F + (yy * 72 + xx) * 3) for xx, yy in ((20, 14), (20, 30), (60, 40)))
        if not runs or runs[-1][0] != k: runs.append([k, i, i])
        else: runs[-1][2] = i
    out = []
    for k, i0, i1 in runs:
        s0, s1 = (i0 + 1) * 12000, i1 * 12000   # (the run's inside: its first and last quarters left out)
        seg = x[s0:s1] if s1 > s0 else ()
        z = sum(1 for j in range(1, len(seg)) if seg[j - 1] < 0 <= seg[j]) * 48000 / len(seg) if len(seg) > 4800 else 0
        out.append('%s:%d:%d' % (k, round(z / 10) * 10 if z > 50 else 0, i1 - i0 + 1))
    print(' '.join(out)); print('picture %.2f s, sound %.2f s' % (len(d) // F / 4, len(x) / 48000))
else: sys.exit('box, comb or menu')
