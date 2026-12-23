#!/usr/bin/env python3
"""1.6.4 (the privacy policy, 2026-12-23): the addresses a Chromium asked for by itself, from its own network log (--log-net-log):
when first (seconds after the start), how often, the address without what follows "?". Prints; judges nothing.
   chromiumnet164.py NETLOG"""
import json, re, sys
s = open(sys.argv[1], encoding='utf8', errors='replace').read()
try: d = json.loads(s)
except ValueError: d = json.loads(s.rstrip().rstrip(',') + ']}')   # (stopped by the time limit: the log's end is missing)
seen, t0 = {}, None
for e in d['events']:
    p, t = e.get('params') or {}, int(e['time']); t0 = t if t0 is None else t0
    u = p.get('url') or ''
    if not isinstance(u, str) or not re.match(r'(https?|wss?)://', u) or '//127.0.0.1' in u: continue
    k = u.split('?')[0]; r = seen.setdefault(k, [(t - t0) // 1000, set()]); r[1].add((e.get('source') or {}).get('id'))
for k, (t, ids) in sorted(seen.items(), key=lambda x: x[1][0]): print('%5d s  %3d times  %s' % (t, len(ids), k))
print('%d addresses outside this computer, %d events' % (len(seen), len(d['events'])))
