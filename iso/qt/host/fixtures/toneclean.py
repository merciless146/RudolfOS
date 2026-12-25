#!/usr/bin/env python3
"""How clean a recorded tone is (Rudolf OS 1.6.4, functions check F5): the check's 440 Hz then 660 Hz.
    toneclean.py FILE    FILE: s16le, 44100 Hz, stereo
Prints "seconds N breaks left N right N": how long it sounds, and in each channel the places (3 samples or more apart) where the
sound stops being either sine. A pure tone obeys x[n] = 2cos(w)x[n-1] - x[n-2] to within the rounding to 16 bits. No numpy needed."""
import array
import math
import sys

a = array.array("h")
d = open(sys.argv[1], "rb").read()
a.frombytes(d[:len(d) // 4 * 4])
C = [2 * math.cos(2 * math.pi * f / 44100) for f in (440, 660)]
out = []
long = 0
for ch in (0, 1):
    x = a[ch::2]
    on = [i for i, v in enumerate(x) if abs(v) > 30]
    if not on:
        out.append(99999)
        continue
    x = x[on[0]:on[-1] + 1]
    long = max(long, len(x) / 44100)
    n, last = 0, -9
    for i in range(2, len(x)):
        if min(abs(x[i] - c * x[i - 1] + x[i - 2]) for c in C) > 12:
            if i - last > 3:
                n += 1
            last = i
    out.append(n)
print(f"seconds {long:.2f} breaks left {out[0]} right {out[1]}")
