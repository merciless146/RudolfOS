# 1.6.4 Part 17, items 1 and 2 (docs/plan-1.6.4.md): the fingerprint test's answers (OUT/ENGINE-MODE-sSESSION-SITE.json, from
# fp164_chromium.js, fp164_shell.js and fp164_lite.py) checked and summed up. Checks: every answer arrived and every surface answered; canvas, WebGL and audio give the
# same answer drawn twice in one page; the iframe's canvas, WebGL and audio are the page's; the worker answered; a Tor window gives no
# WebRTC address and its pages came through the (stand-in) proxy. Then, for each surface, whether it differs between two sites, two
# sessions, and a normal and a private window, with what it gave: written to OUT/fp164.md (the plan's table: Part 17, item 1).
# Item 1 records what is: nothing here fails because a surface is the same everywhere in Chromium's own tabs (which nothing protects).
# Items 3 and 4 (the protection, in Oracle's real tabs: "shell", and Lite's: "lite"): canvas, WebGL and audio differ between two sites,
# two sessions, and a normal and a private window, and are the same for one site in one session (another tab; the same tab after a
# navigation to another site and back to this one's); the worker's processors are the page's; WebGL's names by family; nothing of the
# protection left in a page (its script element, its attribute); a page with a strict policy of its own (and a report-only one) is
# protected all the same, keeps its cookie, and no report is sent; Tor windows (two fresh profiles, two sites) give one answer: blank
# canvas and WebGL readback, the fixed numbers, UTC, en-US, the window letterboxed (1050 x 730 shown as 1000 x 700) and the screen its size.
# Item 5's (the account's setting): Strict's blanks and bundled fonts, a site set to Off giving the real values, the setting never
# found by a page; Tor windows given a setting stay uniform (the Tor checks above).
# Item 2's check: no answer gives an address of this computer's own adapters to a site (WebRTC's IP handling policy; fp164_rtc_t.sh
# shows it with a private address in a network namespace of its own).
#   python3 fp164_report.py OUT [chromium,shell,lite]
import json, os, sys
OUT = sys.argv[1]; ENG = [e for e in (sys.argv[2] if len(sys.argv) > 2 else 'chromium,shell,lite').split(',') if e]
MODES = {'chromium': ['normal', 'private', 'tor'], 'shell': ['normal', 'private', 'tor'], 'lite': ['normal', 'private']}
PROT = [e for e in ENG if e in ('shell', 'lite')]   # (items 3 and 4: the engines the protection is in)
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
# items 3 and 4: the protection
def sv(d, x, y=None):
    v = d['surfaces'][x]['v']; return v.get(y) if (y and isinstance(v, dict)) else v
DRAWN = [('canvas', 'toDataURL'), ('canvas', 'getImageData'), ('canvas', 'offscreen'), ('webgl', 'readPixels'), ('audio', 'hash'), ('worker', 'offscreen')]
def extra(name):
    try: return json.load(open(os.path.join(OUT, name + '.json')))
    except Exception: return None
def HB(b):   # (the test page's hash, cyrb53, of bytes: for the white readback's)
    M = 0xffffffff; im = lambda a, c: (a * c) & M; h1, h2 = 0xdeadbeef, 0x41c6ce57
    for c in b: h1 = im(h1 ^ c, 2654435761); h2 = im(h2 ^ c, 1597334677)
    h1 = im(h1 ^ (h1 >> 16), 2246822507) ^ im(h2 ^ (h2 >> 13), 3266489909); h2 = im(h2 ^ (h2 >> 16), 2246822507) ^ im(h1 ^ (h1 >> 13), 3266489909)
    return '%014x' % (4294967296 * (2097151 & h2) + h1)
for e in PROT:
    for m in ('normal', 'private'):
        for s_ in (1, 2):
            a, b = R.get((e, m, s_, 'a')), R.get((e, m, s_, 'b'))
            if a and b: check('%s %s session %d: canvas, WebGL and audio differ between two sites' % (e, m, s_), all(sv(a, x, y) != sv(b, x, y) for x, y in DRAWN), [(x, y, sv(a, x, y)) for x, y in DRAWN if sv(a, x, y) == sv(b, x, y)])
    a1, a2, p1 = R.get((e, 'normal', 1, 'a')), R.get((e, 'normal', 2, 'a')), R.get((e, 'private', 1, 'a'))
    if a1 and a2: check('%s: canvas, WebGL and audio differ between two sessions' % e, all(sv(a1, x, y) != sv(a2, x, y) for x, y in DRAWN), [(x, y) for x, y in DRAWN if sv(a1, x, y) == sv(a2, x, y)])
    if a1 and p1: check('%s: canvas, WebGL and audio differ between a normal and a private window' % e, all(sv(a1, x, y) != sv(p1, x, y) for x, y in DRAWN), [(x, y) for x, y in DRAWN if sv(a1, x, y) == sv(p1, x, y)])
    rep_ = extra('%s-normal-s1-a2' % e)
    check('%s: the same site in another tab of the same session gives the same answers' % e, rep_ and a1 and all(sv(rep_, x, y) == sv(a1, x, y) for x, y in DRAWN) and sv(rep_, 'navigator') == sv(a1, 'navigator'), rep_ and [(x, y) for x, y in DRAWN if sv(rep_, x, y) != sv(a1, x, y)])
    for (e_, m, s_, k), d in R.items():
        if e_ != e or not d: continue
        check('%s %s session %d site %s: nothing of the protection left in the page, the worker\'s processors the page\'s' % (e, m, s_, k),
              d.get('scripts') == 1 and d.get('attrs') == 0 and sv(d, 'worker', 'hardwareConcurrency') == sv(d, 'navigator', 'hardwareConcurrency'), [d.get('scripts'), d.get('attrs'), sv(d, 'worker', 'hardwareConcurrency'), sv(d, 'navigator', 'hardwareConcurrency')])
        if e == 'shell' and m != 'tor': check('shell %s session %d site %s: WebGL names the graphics card\'s family only' % (m, s_, k), str(sv(d, 'webgl', 'unmaskedRenderer')).startswith('ANGLE (Software, Software graphics') and sv(d, 'webgl', 'unmaskedVendor') == 'Google Inc. (Software)', [sv(d, 'webgl', 'unmaskedVendor'), sv(d, 'webgl', 'unmaskedRenderer')])
if 'shell' in PROT:
    go, b1, c, a1 = extra('shell-normal-s1-bgo'), R.get(('shell', 'normal', 1, 'b')), extra('shell-csp-s1-a'), R.get(('shell', 'normal', 1, 'a'))
    check("shell: a tab gone to another site (op go: another process) gives that site's answers there", go and b1 and all(sv(go, x, y) == sv(b1, x, y) for x, y in DRAWN), go and [(x, y) for x, y in DRAWN if sv(go, x, y) != sv(b1, x, y)])
    check('shell: a page with a strict policy of its own is protected all the same (its answers are the site\'s), keeps its cookie, nothing left in it',
          c and a1 and all(sv(c, x, y) == sv(a1, x, y) for x, y in DRAWN) and c.get('cookie') is True and c.get('scripts') == 1 and c.get('attrs') == 0, c and [c.get('cookie'), c.get('scripts'), c.get('attrs'), [(x, y) for x, y in DRAWN if sv(c, x, y) != sv(a1, x, y)]])
    try: rp = open(os.path.join(OUT, 'csp-reports.log')).read().strip()
    except Exception: rp = ''
    check('shell: no report of the policies sent to the site', not rp, rp[:300])
    T = [R.get(('shell', 'tor', s_, k)) for s_ in (1, 2) for k in 'ab']
    if all(T):
        for x in ('canvas', 'webgl', 'audio', 'navigator', 'screen', 'time', 'fonts', 'worker'):
            check('shell tor: %s the same in two fresh Tor windows on two sites' % x, len(set(t['surfaces'][x]['h'] for t in T)) == 1, [t['surfaces'][x]['v'] for t in T][:2])
        t = T[0]
        check('shell tor: canvas and WebGL readback white, WebGL names fixed', sv(t, 'canvas', 'getImageData') == HB(bytes([255]) * (280 * 60 * 4)) and sv(t, 'webgl', 'readPixels') == HB(bytes([255]) * (64 * 64 * 4)) and sv(t, 'webgl', 'unmaskedRenderer') == 'ANGLE (Rudolf OS, WebGL, OpenGL)', [sv(t, 'canvas'), sv(t, 'webgl')])
        check('shell tor: processors 2, memory 8, en-US, UTC (the page and its worker)', sv(t, 'navigator', 'hardwareConcurrency') == 2 and sv(t, 'navigator', 'deviceMemory') == 8 and sv(t, 'navigator', 'languages') == 'en-US,en' and sv(t, 'time', 'timeZone') == 'UTC' and sv(t, 'worker', 'timeZone') == 'UTC' and sv(t, 'worker', 'hardwareConcurrency') == 2, [sv(t, 'navigator'), sv(t, 'time'), sv(t, 'worker')])
        check('shell tor: the page letterboxed (1050 x 730 shown as 1000 x 700), the screen and the window its size', sv(t, 'screen', 'inner') == '1000x700' and sv(t, 'screen', 'screen') == '1000x700' and sv(t, 'screen', 'outer') == '1000x700', sv(t, 'screen'))
    else: check('shell tor: four answers (two Tor windows, two sites)', False, [bool(x) for x in T])
    # a Tor window's first page that a redirect took to another site (a process its start did not choose): the same answers, from its first script
    for s_ in (1, 2):
        hp = extra('shell-tor-s%d-hop' % s_)
        check('shell tor session %d: a first page redirected to another site answers as every Tor window does, from its first script' % s_, hp and T[0]
              and all(hp['surfaces'][x]['stable'] for x in ('canvas', 'webgl', 'audio'))
              and all(hp['surfaces'][x]['h'] == T[0]['surfaces'][x]['h'] for x in ('canvas', 'webgl', 'audio', 'navigator', 'screen', 'worker'))
              and hp['surfaces']['iframe']['v'] == T[0]['surfaces']['iframe']['v'], hp and {x: [hp['surfaces'][x]['stable'], hp['surfaces'][x]['h'] == (T[0] or {'surfaces': {x: {}}})['surfaces'][x].get('h')] for x in ('canvas', 'webgl', 'audio', 'navigator', 'screen', 'worker')})
# item 5: the account's setting (Strict, and site b set to Off), sent as the desktop sends it: Strict's blanks and fonts on site a, the
# real values on site b (the same in two sessions, where Standard's differ, and Chromium's own unprotected tab's), in a private window
# too, and the page finds nothing of the setting
OWNF = ('DejaVu', 'Liberation', 'Noto', 'FreeSans', 'FreeSerif')
for e in PROT:
    S1 = [extra('%s-set-s%d-a' % (e, s_)) for s_ in (1, 2)]; O1 = [extra('%s-set-s%d-b' % (e, s_)) for s_ in (1, 2)]; P1 = [extra('%s-setp-s%d-b' % (e, s_)) for s_ in (1, 2)]
    if not (all(S1) and all(O1)) and not any(S1 + O1): continue
    check('%s setting: four answers (Strict on site a, Off on site b, two sessions)' % e, all(S1) and all(O1), [bool(x) for x in S1 + O1])
    if not (all(S1) and all(O1)): continue
    W = HB(bytes([255]) * (280 * 60 * 4))
    for s_, d in zip((1, 2), S1):
        pr = [f for f in str(sv(d, 'fonts', 'present')).split(',') if f]
        check('%s setting session %d: Strict on site a: canvas and WebGL readback white, audio silent, only bundled fonts' % (e, s_), sv(d, 'canvas', 'getImageData') == W and sv(d, 'webgl', 'readPixels') == HB(bytes([255]) * (64 * 64 * 4))
              and float(d['surfaces']['audio']['v'].get('sum', 1)) == 0 and pr and all(f.startswith(OWNF) for f in pr), [sv(d, 'canvas', 'getImageData'), d['surfaces']['audio']['v'].get('sum'), pr])
    check('%s setting: Off on site b: the same real values in two sessions' % e, all(sv(O1[0], x, y) == sv(O1[1], x, y) for x, y in DRAWN) and O1[0]['all'] == O1[1]['all'], [(x, y) for x, y in DRAWN if sv(O1[0], x, y) != sv(O1[1], x, y)])
    st = R.get((e, 'normal', 1, 'b'))
    if st: check('%s setting: Off on site b is not Standard\'s answer there' % e, all(sv(O1[0], x, y) != sv(st, x, y) for x, y in DRAWN), [(x, y) for x, y in DRAWN if sv(O1[0], x, y) == sv(st, x, y)])
    ch = R.get(('chromium', 'normal', 1, 'b'))
    if e == 'shell' and ch: check("shell setting: Off on site b gives what Chromium's own unprotected tab gives", all(sv(O1[0], x, y) == sv(ch, x, y) for x, y in DRAWN), [(x, y) for x, y in DRAWN if sv(O1[0], x, y) != sv(ch, x, y)])
    if all(P1): check('%s setting: Off in a private window too (the real values)' % e, all(sv(P1[0], x, y) == sv(O1[0], x, y) for x, y in DRAWN) and all(sv(P1[1], x, y) == sv(O1[0], x, y) for x, y in DRAWN), [(x, y) for x, y in DRAWN if sv(P1[0], x, y) != sv(O1[0], x, y)])
    F = [d.get('found') for d in S1 + O1 + [p for p in P1 if p]]
    check('%s setting: no page finds the setting (a site name only the setting holds) anywhere it can look' % e, all(f is False for f in F), F)
    check('%s setting: nothing of the protection left in a page' % e, all(d.get('scripts') == 1 and d.get('attrs') == 0 for d in S1 + O1), [(d.get('scripts'), d.get('attrs')) for d in S1 + O1])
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
