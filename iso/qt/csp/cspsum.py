#!/usr/bin/env python3
"""1.6.3 (Part 20, item 3a): the strict policy's reports, summed: each distinct violation (the directive, what was blocked,
where in the page's code) once, with how many reports and which tests saw it. The list steps 3b-3c must clear.
   python3 cspsum.py REPORTS.jsonl [--md]"""
import json, sys, collections
rows = collections.OrderedDict()
for l in open(sys.argv[1]):
    try: r = json.loads(l)
    except Exception: continue
    if 'unreadable' in r: continue
    b = r.get('blocked', '')
    if b.startswith(('http://', 'https://')): b = '/'.join(b.split('/')[:3])
    k = (r.get('directive', '?'), b, '%s:%s' % (r.get('file', '') or 'index.html', r.get('line', 0)), r.get('sample', '')[:60])
    e = rows.setdefault(k, [0, set()]); e[0] += 1; e[1].add(r.get('test', '?'))
md = '--md' in sys.argv
if md: print('| directive | blocked | where | sample | reports | tests |\n|---|---|---|---|---|---|')
for (d, b, w, s), (n, t) in sorted(rows.items(), key=lambda x: (x[0][0], x[0][2])):
    ts = ', '.join(sorted(t)[:4]) + (' …' if len(t) > 4 else '')
    print(f'| {d} | {b} | {w} | `{s}` | {n} | {ts} |' if md else f'{d}\t{b}\t{w}\t{s}\t{n}\t{ts}')
print(('\n' if md else '') + f'{len(rows)} distinct, {sum(v[0] for v in rows.values())} reports')
