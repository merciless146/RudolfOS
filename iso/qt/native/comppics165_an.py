#!/usr/bin/env python3
# 1.6.5 Part 11, item 2 (comppics165_t.js): frame-by-frame checks of recordings made with ffmpeg x11grab (60 frames a second,
# raw grey or rgb24). Every frame is read; no average is used.
#   states FILE W H X Y BW BH MINCHG REF.png...         a pop-up replaced by another: every frame must be one of the pop-up states
#                                                       (within 2 % of its pixels more than 32 away, grey); REF 0 is the closed
#                                                       desktop, which must not show in any frame (a hole); the states must change
#                                                       at least MINCHG times (each click replaced one pop-up by another)
#   lock FILE W H REF.png JSONBOXES                    the lock screen: after the first frame that is the lock screen, no
#                                                       frame may differ from it, nor from it in any protected box (JSONBOXES:
#                                                       [[x,y,w,h],...])
#   fs FILE W H DESK.png WIN.png FULL.png              full screen opening and closing: every frame must be the windowed
#                                                       picture or the full-screen picture with nothing of the desktop
#   (FILE is a raw grey file at WxH for states/lock, or a raw rgb24 file at HALF size (W/2 x H/2) for fs.)
# Prints one JSON line.
import json, os, sys
import numpy as np
from PIL import Image
TOL, LIMIT = 32.0, 2.0

def grey_ref(p, w, h):
    im = Image.open(p).convert('L')
    if im.size != (w, h):
        im = im.resize((w, h), Image.BILINEAR)
    return np.asarray(im, dtype=np.int16)

def rgb_ref(p, w, h):
    im = Image.open(p).convert('RGB')
    if im.size != (w, h):
        im = im.resize((w, h), Image.LANCZOS)
    return np.asarray(im, dtype=np.int16)

def diff_pct(a, b):
    return float((np.max(np.abs(a - b), axis=-1) > TOL).mean() * 100.0) if a.ndim == 3 else float((np.abs(a - b) > TOL).mean() * 100.0)

def cmd_states(argv):
    f, W, H, X, Y, BW, BH, MINCHG = argv[0], *map(int, argv[1:8])
    refs = argv[8:]
    raw = np.memmap(f, dtype=np.uint8, mode='r'); n = raw.size // (W * H); raw = raw[:n * W * H].reshape(n, H, W)
    x0, y0, x1, y1 = max(0, X), max(0, Y), min(W, X + BW), min(H, Y + BH)
    R = []
    for p in refs:
        im = Image.open(p).convert('L')
        if im.size == (W, H): im = im.crop((x0, y0, x1, y1))
        elif im.size != (BW, BH): im = im.resize((BW, BH), Image.BILINEAR)
        R.append(np.asarray(im, dtype=np.int16))
    nr = len(R)
    seq, bad, seen = [], [], [0] * nr; cur = None; changes = 0
    for i in range(n):
        fr = raw[i, y0:y1, x0:x1].astype(np.int16)
        if fr.shape != R[0].shape:
            fr = np.asarray(Image.fromarray(fr.astype(np.uint8)).resize((BW, BH)), dtype=np.int16)
        d = [diff_pct(fr, r) for r in R]
        best = min(range(nr), key=lambda k: d[k])
        bestp = d[best]
        ok = bestp <= LIMIT
        why = None
        if not ok: why = 'unmatched'
        elif best == 0 and nr > 1: ok = False; why = 'hole'      # (the closed desktop between pop-ups: neither one drawn)
        if ok:
            if cur is not None and best != cur: changes += 1
            cur = best; seen[best] += 1; seq.append([i, best, round(bestp, 2)])
        else:
            bad.append({'frame': i, 'best': best, 'pct': round(bestp, 2), 'why': why, 'all': [round(x, 2) for x in d]})
    missing = [k for k in range(1, nr) if seen[k] == 0]
    ok = len(bad) == 0 and len(missing) == 0 and changes >= MINCHG
    print(json.dumps({'frames': n, 'counts': seen, 'missing': missing, 'changes': changes, 'bad': bad[:12], 'nbad': len(bad), 'ok': ok, 'seq': seq}))

def cmd_lock(argv):
    f, W, H, refp, boxp = argv[0], int(argv[1]), int(argv[2]), argv[3], argv[4]
    boxes = json.loads(boxp)
    raw = np.memmap(f, dtype=np.uint8, mode='r'); n = raw.size // (W * H); raw = raw[:n * W * H].reshape(n, H, W)
    ref = grey_ref(refp, W, H)
    first = None; bad = []; after = 0
    for i in range(n):
        fr = raw[i].astype(np.int16)
        full = diff_pct(fr, ref)
        if first is None:
            if full <= LIMIT: first = i
            continue
        after += 1
        issues = []
        if full > LIMIT: issues.append({'where': 'screen', 'pct': round(full, 2)})
        for k, (x, y, w, h) in enumerate(boxes):
            x0, y0, x1, y1 = max(0, int(x)), max(0, int(y)), min(W, int(x + w)), min(H, int(y + h))
            if x1 > x0 and y1 > y0:
                p = diff_pct(fr[y0:y1, x0:x1], ref[y0:y1, x0:x1])
                if p > LIMIT: issues.append({'box': k, 'pct': round(p, 2)})
        if issues: bad.append({'frame': i, 'issues': issues})
    print(json.dumps({'frames': n, 'first_lock': first, 'after': after, 'nbad': len(bad), 'bad': bad[:12], 'ok': (first is not None and len(bad) == 0)}))

def cmd_fs(argv):
    f, W, H, deskp, winp, fullp = argv[0], int(argv[1]), int(argv[2]), argv[3], argv[4], argv[5]
    w2, h2 = W // 2, H // 2
    raw = np.memmap(f, dtype=np.uint8, mode='r'); n = raw.size // (w2 * h2 * 3); raw = raw[:n * w2 * h2 * 3].reshape(n, h2, w2, 3)
    D = rgb_ref(deskp, w2, h2); WI = rgb_ref(winp, w2, h2); FU = rgb_ref(fullp, w2, h2)
    # pixels where the desktop and the full-screen picture clearly differ: showing the desktop there is a leak
    dd = np.max(np.abs(D - FU), axis=-1) > TOL
    # protected zones (half size): the taskbar's strip and the desktop's icon columns
    zone = np.zeros((h2, w2), dtype=bool); zone[h2 - int(h2 * 50 / H):, :] = True; zone[:, :int(w2 * 120 / W)] = True
    win, full, bad, leakmax, fullseen, winseen = 0, 0, [], [], 0, 0
    runs = []
    for i in range(n):
        fr = raw[i].astype(np.int16)
        wd = diff_pct(fr, WI)
        # desktop-visible share: among pixels the full-screen picture changes from the desktop, how many are the desktop's
        nz = int(dd.sum())
        leak = float((np.max(np.abs(fr - D), axis=-1) <= TOL)[dd].sum()) / max(1, nz) * 100.0
        # in the taskbar/icon zones, among desktop-distinct pixels there too
        zz = dd & zone; nzz = int(zz.sum())
        zleak = float((np.max(np.abs(fr - D), axis=-1) <= TOL)[zz].sum()) / max(1, nzz) * 100.0
        isw = wd <= LIMIT
        isf = leak <= 0.5 and zleak <= 2.0
        if isw: winseen += 1; win += 1
        if isf: fullseen += 1; full += 1
        if isw: kind = 'win'
        elif isf: kind = 'full'
        else:
            kind = 'bad'; bad.append({'frame': i, 'winPct': round(wd, 2), 'leak': round(leak, 2), 'zoneLeak': round(zleak, 2)})
        if kind == 'full': leakmax.append(round(leak, 2))
        if runs and runs[-1][0] == kind: runs[-1][1] += 1
        else: runs.append([kind, 1, i])
    print(json.dumps({'frames': n, 'win': win, 'full': full, 'nbad': len(bad), 'bad': bad[:12], 'runs': runs, 'maxLeakFull': max(leakmax) if leakmax else None, 'ok': (len(bad) == 0 and win > 0 and full > 0)}))

def cmd_frame(argv):
    f, W, H, i, outp = argv[0], int(argv[1]), int(argv[2]), int(argv[3]), argv[4]
    half = len(argv) > 5 and argv[5] == 'half'   # (fs: rgb24 at half the screen's size)
    if half:
        w2, h2 = W // 2, H // 2
        a = np.memmap(f, dtype=np.uint8, mode='r'); n = a.size // (w2 * h2 * 3)
        if i >= n: raise SystemExit('no frame %d of %d' % (i, n))
        im = Image.fromarray(a[i * w2 * h2 * 3:(i + 1) * w2 * h2 * 3].reshape(h2, w2, 3), 'RGB')
    else:
        a = np.memmap(f, dtype=np.uint8, mode='r'); n = a.size // (W * H)
        if i >= n: raise SystemExit('no frame %d of %d' % (i, n))
        im = Image.fromarray(a[i * W * H:(i + 1) * W * H].reshape(H, W)).convert('RGB')
    im.save(outp + '.png')
    print(json.dumps({'png': outp + '.png'}))

def cmd_compact(argv):
    src, dst = argv[0], argv[1]
    maxb = int(argv[2]) if len(argv) > 2 else 300000
    im = Image.open(src).convert('RGB')
    q = 88
    while True:
        im.save(dst, 'JPEG', quality=q, optimize=True)
        if os.path.getsize(dst) <= maxb or q <= 25: break
        q -= 6
    print(json.dumps({'dst': dst, 'bytes': os.path.getsize(dst), 'quality': q}))

def main():
    c, argv = sys.argv[1], sys.argv[2:]
    if c == 'states': cmd_states(argv)
    elif c == 'lock': cmd_lock(argv)
    elif c == 'fs': cmd_fs(argv)
    elif c == 'frame': cmd_frame(argv)
    elif c == 'compact': cmd_compact(argv)
    else: raise SystemExit('unknown command ' + c)
main()
