# 1.6.5 (docs/plan-1.6.5.md Part 6, item 1): the inputs whose delay is measured, the same under Xvfb (lag165_t.sh) and in QEMU
# (sb/lag165_q.py): each made with XTest by latprobe.c and seen from outside, on the screen, and beside it what rudolf-native says of the
# same inputs itself (RUDOLF_NATIVE_LAT). Places come from the desktop's own account of itself (RUDOLF_NATIVE_STATE), read before; that
# file is not written while anything is timed (RUDOLF_NATIVE_LAT's FILE.hold).      GPL-2.0-or-later.
import json, re

def places(st):
    """the state file's text -> the places the cases use"""
    g = lambda p: (lambda m: [int(x) for x in m.groups()] if m else None)(re.search(p, st, re.M))
    W, H = g(r'^screen (\d+) (\d+)$'); s = g(r'^hit start - (\d+) (\d+) (\d+) (\d+)$')
    P = {'w': W, 'h': H, 'start': (s[0] + min(s[2] // 2, 40), s[1] + s[3] // 2)}
    m = re.search(r'^client \S+ \S+ (-?\d+) (-?\d+) (\d+) (\d+) .* app=notepad ', st, re.M); P['note'] = [int(x) for x in m.groups()] if m else None
    # an icon with nothing over it: the last of the desktop's, its name under its picture
    P['icons'] = [[int(x) for x in i] for i in re.findall(r'^dicon -?\d+ -?\d+ (\d+) (\d+) (\d+) \d ', st, re.M)]
    return P

def first(P):
    """before an app is open: one of the desktop's icons selected (its name's blue)"""
    x, y, w = P['icons'][0]; c = x + w // 2
    return [('click-icon', 'click', f'--region {x},{y + 34},{w},24 --do "click {c} {y + 24}" --undo "click {P["w"] - 200} {P["h"] - 200}"')]

def rest(P):
    """with Notepad open"""
    X, Y, CW, CH = P['note']; sx, sy = P['start']; t = (X + 200, Y + 15); away = f'click {P["w"] - 200} {P["h"] - 200}'
    m = f'--region 0,{P["h"] - 345},250,297'   # (the whole menu: its opening's first visible frame)
    return [
        ('key-app', 'key', f'--pre "click {X + 200} {Y + 200}; wait 300" --region {X + 9},{Y + 95},30,24 --do "key n" --undo "key BackSpace"'),
        ('menu', 'menu', f'--pre "{away}; wait 300" {m} --do "click {sx} {sy}" --undo "wait 250; key Escape; wait 250"'),
        ('menu-super', 'menu', f'{m} --do "key Super_L" --undo "wait 250; key Escape; wait 250"'),
        ('key-search', 'key', f'--pre "click {sx} {sy}; wait 600" --region 60,{P["h"] - 280},120,100 --do "key n" --undo "key BackSpace" --post "key Escape; wait 300"'),
        ('drag', 'drag', f'--pre "press {t[0]} {t[1]}; wait 100" --region {X + CW + 8},{Y + 60},20,40 --do "move {t[0] + 40} {t[1]}" --undo "move {t[0]} {t[1]}" --post release'),
        ('drag-behind', 'drag', f'--pre "press {t[0]} {t[1]}; wait 100" --region {X + 2},{Y + 60},20,40 --do "move {t[0] + 40} {t[1]}" --undo "move {t[0]} {t[1]}" --post release'),
    ]

def pops(P, st, rng=None):
    """(Part 6, item 4, the second half) the tray's pop-ups, each by its button: its first pixels just above the taskbar; with RNG, the middle
    of the volume's slider on the screen (read once the pop-up is open), the slider moved with the button held"""
    out = []; away = f'click {P["w"] - 200} {P["h"] - 400}'
    for name, k in (('pop-volume', 'vol'), ('pop-quick', 'qs'), ('pop-network', 'net')):
        m = re.search(rf'^hit {k} \S+ (\d+) (\d+) (\d+) (\d+)$', st, re.M)
        if not m: continue
        x, y, w, h = [int(v) for v in m.groups()]; c = x + w // 2; c0 = min(c, P['w'] - 60)
        out.append((name, 'click', f'--region {c0 - 40},{y - 60},80,44 --do "click {c} {y + h // 2}" --undo "{away}"'))
        if k == 'vol' and rng: out.append(('slider', 'drag', f'--pre "click {c} {y + h // 2}; wait 500; press {rng[0]} {rng[1]}; wait 200" --region {rng[0] - 70},{rng[1] - 9},140,18 '
                                           f'--do "move {rng[0] + 40} {rng[1]}" --undo "move {rng[0]} {rng[1]}" --post "release; wait 300; {away}; wait 300"'))
    return out

def med(v): s = sorted(v); return s[int(.5 * (len(s) - 1) + .5)] if s else None

def run(cases, probe, lat, n, rounds):
    """probe(args) -> latprobe's line; lat() -> the readout's text once it is written, or ''. One dict per case"""
    out = []
    def total(t, k): m = re.search(rf'^{k} \d+ (\d+) ', t, re.M); return int(m.group(1)) if m else 0
    for name, kind, args in cases:
        a = total(lat(), kind); l = probe(f'--name {name} --n {n} --rounds {rounds} {args}'); m = re.search(r'^\{.*\}$', l, re.M)
        if not m: out.append({'name': name, 'n': 0, 'missed': -1, 'error': l[-300:]}); continue
        d = json.loads(m.group(0)); t = lat(); new = total(t, kind) - a; e = re.search(rf'^{kind}-each (.*)$', t, re.M)
        if e and new > 0:
            v = [x.split('/') for x in e.group(1).split()][-min(new, 200):]
            d['inside'] = {'kind': kind, 'n': new, 'p50': med([float(x[0]) for x in v]), 'wait_p50': med([float(x[1]) for x in v])}
        out.append(d)
    return out

def table(rows):
    L = [f"{'case':12} {'n':>4} {'missed':>6} | {'on the screen, ms':^25} | {'rounds':>13} {'spread':>6} | {'done, ms':>8} | {'inside, ms':>10} {'wait':>5}",
         f"{'':12} {'':>4} {'':>6} | {'p50':>7} {'p95':>7} {'max':>7}   | {'p50 min-max':>13} {'':>6} | {'p50':>8} | {'p50':>10} {'p50':>5}"]
    for d in rows:
        if not d['n']: L.append(f"{d['name']:12} {0:4d} {d['missed']:6d} | {d.get('error', '')}"); continue
        f, r, i = d['first_ms'], d['round_p50'], d.get('inside', {})
        L.append(f"{d['name']:12} {d['n']:4d} {d['missed']:6d} | {f['p50']:7.1f} {f['p95']:7.1f} {f['max']:7.1f}   | {min(r):6.1f}-{max(r):<6.1f} {d['spread_ms']:6.1f} | {d['last_ms']['p50']:8.1f} | "
                 + (f"{i['p50']:10.1f} {i['wait_p50']:5.1f}" if i else f"{'-':>10} {'-':>5}"))
    return '\n'.join(L)
