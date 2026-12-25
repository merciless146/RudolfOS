# 1.6.5 (docs/plan-1.6.5.md Part 16, item 8): lsrace164_t.js 5 and 6 failed now and then on GitHub (5 of 46 runs: none, or only 25, of
# the 50 keys two windows wrote at once reached the copy; then marks of the sign-in's keys left unsent). The loss was the test's stand-in
# rudolfd, same_rd.py, not Rudolf OS: it merged a page's part into the copy it had read when the request came in, outside any lock, and
# every save used the same temporary file. rudolfd itself reads and writes under its flock (host/lsyncget163_t.sh case 7). This checks
# the stand-in alone, with its own wait between reading and writing (DIR/lsdelay) so that sends at once always overlap:
#   1. 8 senders at the same moment, 25 keys each, 4 rounds: every key in the copy
#   2. the copy is whole JSON after every round, and no temporary file is left
#   3. a send naming one of the page's own keys (__rudolf_ls_*) is still refused, the copy unchanged
#   4. the test's "ahead" (keys changed in the copy alone, its number 1000 ahead) keeps what was sent just before it
#                                                                                    python3 lsrd165_t.py [PORT]
import json, os, subprocess, sys, tempfile, threading, time, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
D = tempfile.mkdtemp(); R = []
def ok(n, c, d=None):
    R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + ('' if c or d is None else ' - ' + json.dumps(d)[:600]))
json.dump({'gen': 5, 'data': {'bd95user': '{"accts":[]}', 'keep': 'me'}}, open(os.path.join(D, 'ls.json'), 'w'))
open(os.path.join(D, 'lsdelay'), 'w').write('0.15')
P = subprocess.Popen([sys.executable, os.path.join(HERE, 'same_rd.py'), str(PORT), D], stdout=subprocess.DEVNULL, stderr=open(os.path.join(D, 'rd.log'), 'w'))
def post(body, q=''):
    rq = urllib.request.Request('http://127.0.0.1:%d/api/lsync%s' % (PORT, q), data=json.dumps(body).encode(), method='POST', headers={'X-Rudolf-Token': 'tok160same', 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(rq, timeout=30) as r: return r.status
    except urllib.error.HTTPError as e: return e.code
    except Exception as e: return str(e)
def copy():
    try: return json.load(open(os.path.join(D, 'ls.json')))
    except ValueError: return None
try:
    for _ in range(100):
        try: urllib.request.urlopen('http://127.0.0.1:%d/' % PORT, timeout=1); break
        except urllib.error.HTTPError: break
        except Exception: time.sleep(0.1)
    miss, bad, codes = [], [], []
    for rnd in range(4):
        go = threading.Event(); th = []
        def send(w, rnd=rnd):
            go.wait(); codes.append(post({'gen': 6 + rnd, 'part': 1, 'set': {'k%d:%d:%d' % (rnd, w, i): 'v%d' % i for i in range(25)}, 'del': []}))
        for w in range(8): t = threading.Thread(target=send, args=(w,)); t.start(); th.append(t)
        go.set(); [t.join() for t in th]
        c = copy()
        if c is None: bad.append(rnd); continue
        d = c.get('data') or {}
        n = sum(1 for w in range(8) for i in range(25) if d.get('k%d:%d:%d' % (rnd, w, i)) != 'v%d' % i)
        if n or d.get('keep') != 'me' or 'bd95user' not in d: miss.append({'round': rnd, 'missing': n, 'keep': d.get('keep')})
    ok('1. 8 senders at the same moment, 25 keys each, 4 rounds: every key in the copy', not miss and all(x == 200 for x in codes), {'miss': miss, 'codes': sorted(set(map(str, codes)))})
    left = [f for f in os.listdir(D) if f.startswith('ls.json') and f != 'ls.json']
    ok('2. the copy whole JSON after every round, no temporary file left', not bad and not left, {'bad': bad, 'left': left})
    c0 = open(os.path.join(D, 'ls.json')).read()
    a = post({'gen': 50, 'part': 1, 'set': {'__rudolf_ls_d:x': 't', 'x': '1'}, 'del': []}); b = post({'gen': 50, 'part': 1, 'set': {}, 'del': ['__rudolf_ls_gen']})
    ok("3. a send naming the page's own keys: refused (400), the copy unchanged", a == 400 and b == 400 and open(os.path.join(D, 'ls.json')).read() == c0, [a, b])
    g0 = (copy() or {}).get('gen') or 0; res = {}
    t = threading.Thread(target=lambda: res.update(s=post({'gen': 1, 'part': 1, 'set': {'late': 'kept'}, 'del': []}))); t.start(); time.sleep(0.05)
    res['a'] = post({'set': {'fromSettings': 'yes'}}, '?ahead=1'); t.join(); c = copy() or {}; d = c.get('data') or {}
    ok('4. the test\'s "ahead" keeps a send made at the same moment, and takes its number 1000 ahead', res.get('s') == 200 and res.get('a') == 200 and d.get('late') == 'kept' and d.get('fromSettings') == 'yes' and c.get('gen', 0) >= g0 + 1000, {'res': res, 'gen': [g0, c.get('gen')], 'late': d.get('late')})
finally:
    P.terminate(); P.wait()
n = sum(R); print('%d/%d passed' % (n, len(R))); sys.exit(0 if n == len(R) else 1)
