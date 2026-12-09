# 1.6.4 Part 17, items 1 and 2 (docs/plan-1.6.4.md): the fingerprint test's answers (OUT/ENGINE-MODE-sSESSION-SITE.json, from
# fp164_chromium.js, fp164_shell.js and fp164_lite.py) checked and summed up. Checks: every answer arrived and every surface answered; canvas, WebGL and audio give the
# same answer drawn twice in one page; the iframe's canvas, WebGL and audio are the page's; the worker answered; a Tor window gives no
# WebRTC address and its pages came through the (stand-in) proxy. Then, for each surface, whether it differs between two sites, two
# sessions, and a normal and a private window, with what it gave: written to OUT/fp164.md (the plan's table: Part 17, item 1).
# Item 1 records what is: nothing here fails because a surface is the same everywhere; items 3 to 5 turn those rows into checks.
# Item 2's check: no answer gives an address of this computer's own adapters to a site (WebRTC's IP handling policy; fp164_rtc_t.sh
# shows it with a private address in a network namespace of its own).
#   python3 fp164_report.py OUT [chromium,shell,lite]
import json, os, sys
OUT = sys.argv[1]; ENG = [e for e in (sys.argv[2] if len(sys.argv) > 2 else 'chromium,shell,lite').split(',') if e]
MODES = {'chromium': ['normal', 'private', 'tor'], 'shell': ['normal', 'private'], 'lite': ['normal', 'private']}
SURF = ['canvas', 'webgl', 'audio', 'navigator', 'screen', 'time', 'fonts', 'media', 'webrtc', 'worker', 'iframe']
n = ok = 0
def check(name, c, d=''):
    global n, ok
    n += 1; ok += bool(c); print(('PASS ' if c else 'FAIL ') + name + ('' if c else ' - ' + str(d)[:300]), flush=True)
def load(e, m, s, k):
    try: return json.load(open(os.path.join(OUT, '%s-%s-s%d-%s.json' % (e, m, s, k))))
    except Exception: return None
R = {(e, m, s, k): load(e, m, s, k) for e in ENG for m in MODES[e] for s in (1, 2) for k in 'ab'}
for (e, m, s, k), d in R.items():
    name = '%s %s session %d site %s' % (e, m, s, k)
    check(name + ': the answer arrived', d is not None)
    if not d: continue
    S = d['surfaces']; bad = [x for x in SURF if x not in S or 'error' in json.dumps(S[x].get('v'))[:200].lower()]
    check(name + ': every surface answered', not bad, bad)
    check(name + ': canvas, WebGL and audio the same drawn twice', all(S[x]['stable'] for x in ('canvas', 'webgl', 'audio')), {x: S[x]['stable'] for x in SURF if x in S})
    fr = S['iframe']['v']; pv = lambda x, y: S[x]['v'][y] if isinstance(S[x]['v'], dict) else S[x]['v']
    check(name + ": the iframe's canvas, WebGL and audio are the page's", isinstance(fr, dict) and fr.get('canvas') == pv('canvas', 'toDataURL') and fr.get('webgl') == pv('webgl', 'readPixels') and fr.get('audio') == pv('audio', 'hash'), fr)
    check(name + ': the worker answered', isinstance(S['worker']['v'], dict) and isinstance(S['worker']['v'].get('hardwareConcurrency'), int), S['worker']['v'])
    if m == 'tor': check(name + ': no WebRTC address', S['webrtc']['v'].get('addresses') == '(none)', S['webrtc']['v'])
    if e != 'lite': check(name + ": WebRTC gives no address of this computer's own (item 2)", not set(str(S['webrtc']['v'].get('kinds', '')).split(',')) & {'private', 'loopback', 'mdns'}, S['webrtc']['v'])
if 'chromium' in ENG:
    try: sl = open(os.path.join(OUT, 'socks.log')).read().split()
    except Exception: sl = []
    check("the Tor windows' pages came through the proxy (both sites)", '127.0.0.1:' in ' '.join(sl) and '127.0.0.2:' in ' '.join(sl), sl[:4])
# the summary: for each surface, does it differ between sites / sessions / normal and private
def h(e, m, s, k, x):
    d = R.get((e, m, s, k)); return d and d['surfaces'][x]['h']
def short(v, w=70):
    if isinstance(v, dict): v = ', '.join('%s %s' % (a, b) for a, b in v.items() if a not in ('hash',))
    v = str(v); return v if len(v) <= w else v[:w - 1] + '…'
L = ['| Engine, window | Surface | Two sites | Two sessions | Normal vs private | What it gave (session 1, site a) |', '|---|---|---|---|---|---|']
diff = lambda a, b: '—' if a is None or b is None else ('differs' if a != b else 'same')
for e in ENG:
    for m in MODES[e]:
        for x in SURF:
            if x == 'iframe': continue
            d = R.get((e, m, 1, 'a'))
            L.append('| %s %s | %s | %s | %s | %s | %s |' % (e, m, x, diff(h(e, m, 1, 'a', x), h(e, m, 1, 'b', x)), diff(h(e, m, 1, 'a', x), h(e, m, 2, 'a', x)),
                     '' if m != 'private' else diff(h(e, 'normal', 1, 'a', x), h(e, m, 1, 'a', x)), short(d['surfaces'][x]['v']).replace('|', '/') if d else '—'))
for e in ENG:
    tot = [R.get((e, m, s, k)) and R[(e, m, s, k)]['all'] for m in MODES[e] for s in (1, 2) for k in 'ab']
    L.append(''); L.append('%s: the whole fingerprint (all but the iframe and the worker) in each window, session and site: %s' % (e, ', '.join(sorted(set(str(t) for t in tot)))))
    ms = [R[(e, m, s, k)]['ms'] for m in MODES[e] for s in (1, 2) for k in 'ab' if R.get((e, m, s, k))]
    if ms: L.append('%s: the page took %d to %d ms' % (e, min(ms), max(ms)))
open(os.path.join(OUT, 'fp164.md'), 'w').write('\n'.join(L) + '\n')
print('\n'.join(L)); print('%d/%d passed' % (ok, n)); sys.exit(0 if ok == n else 1)
