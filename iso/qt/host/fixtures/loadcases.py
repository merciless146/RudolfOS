# 1.6.5 (docs/plan-1.6.5.md Part 6, item 6): the desktop timed while the computer is busy, one change of the system against another in turns on
# the same machine: under Xvfb (host/lag165_t.sh with LAG165_LOADS) and in QEMU (sb/lag165_q.py, part "load"). Each load (load165.c) runs
# through all the ways, there and back (so that a machine that slows down slows them all), with letters, drags and the Start menu timed from
# outside, and what the load got done meanwhile counted: a gain for the desktop that costs the program beside it is seen too.
#   GPL-2.0-or-later.
import re, time
import lagcases as L

def cases(P):
    return [c for c in L.rest(P) if c[0] in ('key-app', 'menu-super', 'drag', 'drag-behind')]

def run(P, probe, sh, ways, loads, tmp, say, n='15', rounds='2', turns=2, ready=None):
    """probe(args) -> latprobe's line; sh(command) -> its output, as root; ways: [(name, command that sets it, command that puts it back)];
    loads: [(name, command run in the background or '', command that ends it)]. -> [{'load', 'way', 'turn', 'cases', 'done'}]"""
    out = []
    for load, start, stop in loads:
        f = f'{tmp}/count-{load}'
        if start: sh(f'(setsid {start.replace("FILE", f)} >/dev/null 2>&1 </dev/null &) ; sleep 3')
        for turn in range(turns):
            for name, on, off in (ways if turn % 2 == 0 else ways[::-1]):
                if ready: P = ready(f'{load}-{name}') or P   # (a menu left open, a window that moved: put right before each turn, not measured with it)
                said = sh(on + '; sleep 1' if on else 'true')
                cnt = lambda: [int(x) for x in (re.findall(r'^(\d+) (\d+)$', sh(f'{tmp}/load165 count {f} 2>/dev/null'), re.M) or [(0, 0)])[-1]]
                a, t0 = cnt(), time.time(); rows = L.run(cases(P), probe, lambda: '', n, rounds); b, dt = cnt(), time.time() - t0
                if off: sh(off)
                r = {'load': load, 'way': name, 'turn': turn + 1, 'cases': rows, 'done': {'a_second': round((b[0] - a[0]) / dt, 1), 'late': b[1] - a[1]}, 'said': said.strip()[-200:]}
                out.append(r); say(line(r))
        if stop: sh(stop)
    return out

def line(r):
    c = {d['name']: d for d in r['cases']}; g = lambda k: '%6.1f %6.1f %6.1f' % tuple(c[k]['first_ms'][p] for p in ('p50', 'p95', 'max')) if k in c and c[k]['n'] else f'{"none seen":>20}'
    return f"{r['load']:6} {r['way']:12} {r['turn']} | " + ' | '.join(g(k) for k in ('key-app', 'menu-super', 'drag', 'drag-behind')) + f" | {r['done']['a_second']:7.1f} {r['done']['late']:4d} | missed {sum(d['missed'] for d in r['cases'])}"
HEAD = f"{'load':6} {'way':12} t | {'letter: p50 p95 max':^20} | {'Start menu':^20} | {'drag':^20} | {'behind the drag':^20} | done/s late |"
