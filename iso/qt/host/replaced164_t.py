# Rudolf OS 1.6.4 (the CI queue of 2026-12-10): a pull request another open one replaces (iso/systools/replaced.py,
# .github/workflows/pr-replaced-cancel.yml). Here, with no network: which pull requests count as replaced from their own
# titles and bodies, what is left alone and why, and -- against a stand-in GitHub -- which runs are cancelled, which checks
# are started for the replacement, and that a branch another open pull request still uses is never cancelled.
#   python3 replaced164_t.py
import os, re, subprocess, sys, tempfile, io, json
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
sys.path.insert(0, os.path.join(ROOT, 'iso', 'systools'))
import replaced as rp
import fullsweep as fs
R = []
def ok(n, c, d=''):
    R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:600] if d != '' and not c else ''), flush=True)


def pr(n, title='', body='', head=None):
    h = head or f'branch-{n}'
    return {'number': n, 'title': title, 'body': body, 'head': h, 'sha': 'sha-' + h}


class Fake:
    """A stand-in for fulsweep.py's Gh: runs per branch, and every call it is asked to make."""
    def __init__(self, runs=None):
        self.runs = runs or {}          # branch -> [(id, status, path)]
        self.calls = []
    def get(self, path):
        b = None
        if '/actions/runs?branch=' in path:
            b = path.split('/actions/runs?branch=')[1].split('&')[0]
        got = [{'id': x[0], 'status': x[1], 'path': '.github/workflows/' + x[2], 'name': x[2],
                'head_sha': x[3] if len(x) > 3 else 'sha-' + b} for x in self.runs.get(b, [])]
        rp.runs_of.cache.clear()
        return {'workflow_runs': got}
    def call(self, method, path, body=None):
        self.calls.append((method, path.replace('repos/{repo}/', ''), body))
        return {}


# ---- 1. what the markers say
ok('1a. "replaces #N" in the body pairs them', rp.pairs_of([pr(1), pr(2, body='Replaces **#1** (Freebuff\'s, F5)')])[0] == {1: 2})
ok('1b. "(replaces #N, ...)" in the title too',
   rp.pairs_of([pr(1), pr(2, title='Part 18, item 3: AutoPlay (replaces #1, with native rows)')])[0] == {1: 2})
ok('1c. "supersedes #N"', rp.pairs_of([pr(1), pr(2, body='This supersedes #1.')])[0] == {1: 2})
ok('1d. "a copy of #N with main merged in"',
   rp.pairs_of([pr(1), pr(2, body='A copy of #1 with main merged in (what was resolved).')])[0] == {1: 2})
ok('1e. "Replaced by #N" in the older one, the other way round',
   rp.pairs_of([pr(3, body='Replaced by #9: closed unmerged when it merges.'), pr(9)])[0] == {3: 9})
ok('1f. a number that is not an open pull request is left alone, and said',
   rp.pairs_of([pr(2, body='Replaces #1209 (Freebuff\'s)')])[0] == {},
   rp.pairs_of([pr(2, body='Replaces #1209 (Freebuff\'s)')])[1])
ok('1g. a pull request naming itself is not a pair', rp.pairs_of([pr(4, body='Replaces #4')])[0] == {})
ok('1h. two claiming the same one: the newest replaces it, and the note says so',
   rp.pairs_of([pr(1), pr(5, body='Replaces #1'), pr(6, body='Replaces #1 again')])[0] == {1: 6})
ok('1i. two naming each other: neither is replaced (not guessed)',
   rp.pairs_of([pr(7, body='Replaces #8'), pr(8, body='Replaces #7')])[0] == {})
ok('1j. no marker at all: nothing to do', rp.pairs_of([pr(1, body='A fix.'), pr(2, body='Another fix.')])[0] == {})
ok('1k. a "#" far from the words (a second reference) is not the replaced one',
   rp.pairs_of([pr(1), pr(2), pr(3, body='Replaces #1. See #2 for the tests.')])[0] == {1: 3})

# ---- 2. what is cancelled and what is started
runs = {'branch-1': [(11, 'queued', 'emu-check.yml'), (12, 'in_progress', 'emu-check.yml'), (13, 'completed', 'emu-check.yml'),
                     (14, 'in_progress', 'qr-check.yml')],  # and branch-2, the copy, below
        'branch-2': [(21, 'queued', 'emu-check.yml'), (22, 'completed', 'otp-check.yml', 'sha-branch-2'),
                     (23, 'completed', 'qr-check.yml', 'sha-branch-2-old')]}
f = Fake(runs)
p = rp.plan(f, [pr(1), pr(2, body='Replaces #1')], allowed={'emu-check.yml', 'qr-check.yml', 'otp-check.yml'})
ids = srt = sorted(i for _, i, _ in p['cancels'])
ok('2a. every queued and running run of the replaced branch is cancelled, the finished one is not', ids == [11, 12, 14], ids)
ok('2b. the replacement gets qr-check (its own run of it was on an older commit), and not emu-check (already queued) or '
   'otp-check (already finished on its head commit)',
   p['dispatches'] == [(2, 'qr-check.yml')], p['dispatches'])
p['head_of'] = {1: 'branch-1', 2: 'branch-2'}
out = io.StringIO()
c, bad, d = rp.apply(f, p, out)
ok('2c. the calls: two cancels and one dispatch, on the replacement\'s own branch', c == 3 and d == 1 and
   ('POST', 'actions/workflows/qr-check.yml/dispatches', {'ref': 'branch-2'}) in f.calls, f.calls)
ok('2d. nothing else is called (no close, no comment, no delete)', len(f.calls) == 4, f.calls)
ok('2e. the summary says what was cancelled and what was started',
   'cancelled 3 run(s)' in out.getvalue() and '#2 (the replacement): qr-check.yml started' in out.getvalue(), out.getvalue())

# ---- 3. what is never done
f2 = Fake({'shared': [(31, 'queued', 'emu-check.yml')]})
p2 = rp.plan(f2, [pr(1, head='shared'), pr(2, head='shared', body='A copy of #1 with main merged in'), pr(3, head='shared')],
             allowed={'emu-check.yml'})
ok('3a. a branch another open pull request still uses is not cancelled', p2['cancels'] == [] and p2['kept'],
   (p2['cancels'], p2['kept']), )
f3 = Fake({'b1': [(41, 'queued', 'rudolf-release3.yml'), (42, 'queued', 'emu-check.yml')]})
p3 = rp.plan(f3, [pr(1, head='b1'), pr(2, body='Replaces #1')], allowed={'emu-check.yml'})
ok('3b. a publishing workflow is never started for the replacement, only a check', [w for _, w in p3['dispatches']] == ['emu-check.yml'],
   p3['dispatches'])
ok('3c. and its note says why', any('publishes' in n for n in p3['notes']), p3['notes'])
f4 = Fake({'b1': [(51, 'queued', 'emu-check.yml'), (52, 'queued', 'qr-check.yml'), (53, 'queued', 'otp-check.yml')]})
p4 = rp.plan(f4, [pr(1, head='b1'), pr(2, body='Replaces #1')], max_dispatch=2,
             allowed={'emu-check.yml', 'qr-check.yml', 'otp-check.yml'})
ok('3d. at most --max checks are started in one run', len(p4['dispatches']) == 2, p4['dispatches'])
ok('3e. a cancelled run that ends meanwhile is not a failure', rp.apply(Fake({}), {'cancels': [(1, 9, 'x')], 'dispatches': [],
   'kept': [], 'notes': [], 'pairs': [(1, 2)], 'head_of': {}}, io.StringIO())[2] == 0)

# ---- 4. this tree's own files
txt = open(os.path.join(ROOT, '.github', 'workflows', 'pr-replaced-cancel.yml')).read()
sw = {w['file'] for w in fs.classify() if w['swept']}
ok('4a. the workflow is not swept (its token can write), so the sweep starts nothing here',
   'pr-replaced-cancel.yml' not in sw)
ok('4b. it never runs the pull request\'s code: main checked out by name, no pull request ref; not on pull_request_target, which GitHub blocks',
   '  pull_request:\n' in txt and '  pull_request_target:' not in txt and re.search(r'actions/checkout@v5\n\s+with: \{ref: main\}', txt) and not re.search(r'pull_request\.head\.(ref|sha)', txt) and
   'refs/pull' not in txt)
ok('4c. one write permission only, and it is actions', 'actions: write' in txt and 'contents: read' in txt and 'pull-requests: read' in txt
   and 'write-all' not in txt)
ok('4d. it has a schedule and workflow_dispatch, so a marker added any other way still counts',
   "cron: '23 * * * *'" in txt and 'workflow_dispatch:' in txt)
ok('4e. it runs the tool on main\'s copy of it', 'python3 iso/systools/replaced.py apply' in txt)
ok('4f. the tool only reads and cancels: no close, no comment, no delete, no push',
   not any(w in open(os.path.join(ROOT, 'iso', 'systools', 'replaced.py')).read() for w in
           ('/merge', '/close', 'issues/', 'comments', 'DELETE', 'git push', 'gh release')))

ok('4g. a fork\'s pull request, whose token cannot write, is left to the hourly run', 'head.repo.full_name == github.repository' in txt)

# ---- 5. (2026-12-22) neither helper ends its own run
os.environ['GITHUB_RUN_ID'] = '61'
p5 = rp.plan(Fake({'b1': [(61, 'in_progress', 'pr-replaced-cancel.yml'), (62, 'queued', 'emu-check.yml')]}), [pr(1, head='b1', body='Replaced by #2'), pr(2)], allowed=set())
ok('5a. replaced.py leaves the run it is in', [i for _, i, _ in p5['cancels']] == [62], p5['cancels'])
# (the closed pull request's: its own script, with a stand-in gh: page 1 is 100 runs, few of them live; page 2 has more)
y = open(os.path.join(ROOT, '.github', 'workflows', 'pr-closed-cancel.yml')).read()
sc = '\n'.join(l[10:] for l in y.split('        run: |\n')[1].split('\n'))
with tempfile.TemporaryDirectory() as t:
    open(t + '/gh', 'w').write('''#!/bin/sh
case "$*" in
*"/cancel"*) echo "$*" | sed 's/.*runs.\\([0-9]*\\).cancel.*/\\1/' >> "$T/cancelled";;
*"pulls?"*) ;;
*"&page=1"*) echo "71 in_progress"; echo "72 queued"; i=100; while [ $i -lt 198 ]; do echo "$i completed"; i=$((i+1)); done;;
*"&page=2"*) echo "73 pending"; echo "74 completed"; echo "75 in_progress";;
esac
'''); os.chmod(t + '/gh', 0o755)
    r = subprocess.run(['bash', '-e', '-c', sc], env=dict(os.environ, PATH=t + ':' + os.environ['PATH'], T=t, GH_REPO='o/r', BR='b', GITHUB_RUN_ID='71', GITHUB_STEP_SUMMARY=t + '/s'), capture_output=True, text=True)
    got = open(t + '/cancelled').read().split() if os.path.exists(t + '/cancelled') else []
ok('5b. a closed pull request\'s: every page\'s live runs, not its own; and it ends well', got == ['72', '73', '75'] and r.returncode == 0 and 'cancelled 3 run(s)' in r.stdout, (got, r.stdout, r.stderr))

print(f'{sum(R)}/{len(R)} passed')
sys.exit(0 if R and all(R) else 1)
