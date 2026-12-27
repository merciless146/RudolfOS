#!/usr/bin/env python3
"""iso/systools/closedruns.py: a pull request's checks stop when it closes. Every workflow's own group, cancel-in-progress and jobs' ifs are
worked out for each event as GitHub does (github.ref of a merged pull request is the branch it went into), and which runs a closing one
ends is read from them. No network."""
import glob, os, re, sys, tempfile
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')
sys.path.insert(0, os.path.join(ROOT, 'iso', 'systools'))
import closedruns as C, fullsweep as F
R = []


def ok(n, c, d=''):
    R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + ('' if c else f' - {str(d)[:600]}'))


class N(dict):   # (a missing property is null, and so is anything of null)
    def __getattr__(self, k):
        v = self.get(k)
        return N(v) if isinstance(v, dict) else N() if v is None else v

    def __bool__(self): return len(self) > 0
    def __eq__(self, o): return (not self and o in (None, '')) if not isinstance(o, dict) else dict.__eq__(self, o)
    def __ne__(self, o): return not self == o
    __hash__ = None


def ev(s, gh):
    """an expression, or a text with ${{ }} in it"""
    if s is True or s is False:
        return s
    def one(e):
        e = e.strip().replace('&&', ' and ').replace('||', ' or ')
        return eval(e, {'__builtins__': {}}, {'github': gh, 'format': lambda f, *a: f.format(*a), 'always': lambda: True, 'inputs': N(), 'needs': N()})
    m = re.fullmatch(r'\$\{\{((?:(?!\}\}).)*)\}\}', s.strip())
    return one(m[1]) if m else re.sub(r'\$\{\{(.*?)\}\}', lambda m: str(one(m[1])), s)


def push(b): return dict(event_name='push', ref='refs/heads/' + b, ref_name=b, head_ref='', event={})
def pr(num, b, act, merged=False, base='main', repo='o/r'):
    return dict(event_name='pull_request', ref='refs/heads/' + base if merged else f'refs/pull/{num}/merge', head_ref=b,
                event={'action': act, 'pull_request': {'number': num, 'head': {'repo': {'full_name': repo}}}})
def dispatch(b): return dict(event_name='workflow_dispatch', ref='refs/heads/' + b, ref_name=b, head_ref='', event={'inputs': {}})


W = []
for p in sorted(glob.glob(os.path.join(C.WF, '*.yml'))):
    d, on = C.load(open(p).read())
    k = C.kind(os.path.basename(p), on)
    if k: W.append((os.path.basename(p), k, d))


def st(d, name, e):
    g = N(dict(e, workflow=name, repository='o/r'))
    c = d['concurrency']
    j = [bool(ev('${{' + re.sub(r'^\$\{\{|\}\}$', '', str(v.get('if', "'x'")).strip()) + '}}', g)) for v in d['jobs'].values()]
    return ev(c['group'], g), bool(ev(c['cancel-in-progress'], g)), j


def ends(new, old, need_cancel=True):
    """in which workflows of a kind the run `new` ends the running run `old`"""
    return lambda k: [n for n, kk, d in W if kk == k and st(d, n, new)[0] == st(d, n, old)[0] and (st(d, n, new)[1] or not need_cancel)]


nk = {k: [n for n, kk, _ in W if kk == k] for k in ('pr', 'push')}
ok(f'1. every workflow on pull requests, or on pushes to any branch, has it ({len(nk["pr"])} and {len(nk["push"])})', C.main([]) == 0 and len(nk['pr']) > 100 and len(nk['push']) > 40)
op, me, cl = pr(7, 'fix', 'synchronize'), pr(7, 'fix', 'closed', True), pr(7, 'fix', 'closed')
ok('2. merged, and closed without a merge: each ends its pull request\'s running runs, in every workflow on pull requests', ends(me, op)('pr') == nk['pr'] and ends(cl, op)('pr') == nk['pr'], set(nk['pr']) - set(ends(me, op)('pr')))
ok('3. ...and the branch\'s push runs, in every workflow on pushes alone', ends(me, push('fix'))('push') == nk['push'] and ends(cl, push('fix'))('push') == nk['push'])
ok('4. the closing run itself has every job skipped: no runner', all(not any(st(d, n, e)[2]) for n, _, d in W for e in (me, cl)), [n for n, _, d in W if any(st(d, n, me)[2])])
M = lambda e, o: ends(e, o, False)('pr') + ends(e, o, False)('push')
ok('5. a merge into main, or into kryptonite, never touches that branch\'s runs, waiting ones included', not M(me, push('main')) and not M(me, dispatch('main')) and not M(pr(7, 'fix', 'closed', True, 'kryptonite'), push('kryptonite')), M(me, push('main')))
ok('6. nor does the close of a pull request made from main or kryptonite', not M(pr(8, 'main', 'closed', True, 'kryptonite'), push('main')) and not M(pr(8, 'kryptonite', 'closed', True), push('kryptonite')))
ok('7. nor another pull request\'s runs, nor (a fork\'s branch of the same name) this repository\'s', not M(me, pr(9, 'other', 'opened')) and not M(me, push('other')) and not M(pr(9, 'fix', 'closed', repo='x/r'), push('fix')) and not M(pr(9, 'main', 'closed', repo='x/r'), push('main')))
bad = [n for n, k, d in W if st(d, n, push('main'))[1] and n not in ('chromiumnet164-check.yml', 'tz164-check.yml')]
ok('8. main as before: a push to it lets a running check end; a new push to a pull request ends the one before', not bad and ends(pr(7, 'fix', 'synchronize'), pr(7, 'fix', 'opened'))('pr') == nk['pr'], bad)
dead = [n for n, k, d in W if not any(st(d, n, op if k == 'pr' else push('fix'))[2]) or not any(st(d, n, dispatch('main'))[2])]
ok('9. the checks still run on what they ran on (a pull request or a push, and by hand)', not dead, dead)
with tempfile.TemporaryDirectory() as t:
    def w(n, s): open(os.path.join(t, n), 'w').write(s)
    w('a.yml', "name: A\non:\n  pull_request:\n    paths: ['x']\npermissions: {contents: read}\njobs:\n  one:\n    runs-on: u\n    steps: [{run: 'true'}]\n  two:\n    if: always() && x\n    needs: one\n    runs-on: u\n")
    w('b.yml', "name: B\non:\n  push:\n    paths:\n      - 'x'\n      - 'y'\n  workflow_dispatch:\nconcurrency:\n  group: ${{ github.workflow }}-${{ github.ref }}\n  cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}\njobs:\n  one:\n    runs-on: u\n")
    w('c.yml', "name: C\non:\n  push:\n    branches: [main]\njobs:\n  one:\n    runs-on: u\n")
    c0 = open(os.path.join(t, 'c.yml')).read(); r0 = C.main([t]); r1 = C.main(['--update', t]); a1 = open(os.path.join(t, 'a.yml')).read(); C.main(['--update', t])
    b = C.load(open(os.path.join(t, 'b.yml')).read())[1]
    ok('10. a new workflow without it is said, and --update writes it once (one kept to a branch is left alone)', r0 == 1 and r1 == 0 and a1 == open(os.path.join(t, 'a.yml')).read() and b['pull_request'] == {'types': ['closed'], 'paths': ['x', 'y']} and c0 == open(os.path.join(t, 'c.yml')).read(), (r0, r1, b))
g = lambda c: F._runs_on_dispatch({'if': c})
ok("11. the full sweep reads a job kept to pushes behind the gate as before", not g(C.GATE + " && (github.event_name == 'push')") and g(C.GATE) and g(C.GATE + " && (github.event_name != 'pull_request')"))
print(f'{sum(R)}/{len(R)} passed'); sys.exit(0 if all(R) else 1)
