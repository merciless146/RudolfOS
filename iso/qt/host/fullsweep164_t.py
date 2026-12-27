# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 14, item 1): the full sweep (iso/systools/fullsweep.py, .github/workflows/
# full-sweep.yml). Here, with no network: which of this tree's workflows it sweeps (never rudolf-release3.yml or anything
# whose token can write, never a job that would use a secret on a dispatch; every swept job with its timeout), the same
# rules on made-up workflows, and start / report / tidy against a stand-in GitHub (recorded calls, made-up runs and jobs).
#   python3 fullsweep164_t.py
import os, sys, json, tempfile, shutil, datetime, re
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
sys.path.insert(0, os.path.join(ROOT, 'iso', 'systools'))
import fullsweep as fs
import yaml
R = []
def ok(n, c, d=''):
    R.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (' - ' + str(d)[:600] if d != '' and not c else ''), flush=True)

# ---- 1. this tree's workflows
ws = fs.classify(); by = {w['file']: w for w in ws}
sw = [w for w in ws if w['swept']]
ok('1a. rudolf-release3.yml is never swept', not by['rudolf-release3.yml']['swept'], by['rudolf-release3.yml'])
ok('1b. nor the sweep itself', not by['full-sweep.yml']['swept'])
pub = [f for f in by if f in ('blitzen-model.yml', 'blitzen-windows.yml', 'extensions.yml', 'disc-whole.yml', 'sb-parts.yml',
                              'test-kernel.yml', 'system-reports.yml', 'security-check.yml') and by[f]['swept']]
ok('1c. every workflow that publishes or writes (releases, Pages, issues) is left out', not pub, pub)
bad = []
for w in sw:
    d = yaml.safe_load(open(os.path.join(fs.WF, w['file'])))
    if fs._perm_writes(d.get('permissions', 'missing')) or any(fs._perm_writes(j.get('permissions')) for j in d['jobs'].values()):
        bad.append(w['file'])
ok('1d. every swept workflow\'s token reads only', not bad, bad)
sec = [w['file'] for w in sw if re.search(r'environment:|\$\{\{\s*secrets\.', open(os.path.join(fs.WF, w['file'])).read())]
ok('1e. the one swept workflow naming a secret keeps it to a push (keyswitch-check: its signing-key job)', sec == ['keyswitch-check.yml'], sec)
ks = yaml.safe_load(open(os.path.join(fs.WF, 'keyswitch-check.yml')))['jobs']['signing-key']
ok('1f. ... and that job runs only on a push, never on the sweep\'s dispatch', ks.get('if') == "github.event.action != 'closed' && (github.event_name == 'push')", ks.get('if'))
nd = [w['file'] for w in ws if 'no workflow_dispatch' in w['reason']]
ok('1g. every check can be dispatched (none left out for want of workflow_dispatch)', not nd, nd)
nt = {w['file']: w['no_timeout'] for w in sw if w['no_timeout']}
ok('1h. every job of every swept check has timeout-minutes', not nt, nt)
ok('1i. so it sweeps the checks: 140 or more', len(sw) >= 140, len(sw))
nc = [w['file'] for w in ws if not w['swept'] and w['file'].endswith('-check.yml')]
ok('1j. the only "-check" workflows left out: the extension keys\' (main only, the release environment) and the daily security check (it writes an issue)',
   nc == ['crxkeys-check.yml', 'security-check.yml'], nc)
bw = yaml.safe_load(open(os.path.join(fs.WF, 'blitzen-windows.yml')))['jobs']
ok('1k. Blitzen for Windows (a build on pull requests) has its timeouts now', all('timeout-minutes' in j for j in bw.values()), bw.keys())

# ---- 2. the rules on made-up workflows
T = tempfile.mkdtemp(); W = os.path.join(T, 'wf'); os.makedirs(W)
def wf(name, body): open(os.path.join(W, name), 'w').write(body)
JOB = "jobs:\n  a:\n    runs-on: ubuntu-24.04\n    timeout-minutes: 5\n    steps: [{run: 'true'}]\n"
wf('good.yml', "name: Good\non: {workflow_dispatch: {}, push: {}}\npermissions: {contents: read, actions: read}\n" + JOB)
wf('nobody.yml', "name: No permissions\non: [workflow_dispatch]\n" + JOB)
wf('writer.yml', "name: Writer\non: [workflow_dispatch]\npermissions: {contents: write}\n" + JOB)
wf('writeall.yml', "name: Write all\non: [workflow_dispatch]\npermissions: write-all\n" + JOB)
wf('jobwrite.yml', "name: Job writes\non: [workflow_dispatch]\npermissions: {contents: read}\njobs:\n  a:\n    runs-on: x\n    permissions: {pages: write}\n    steps: [{run: 'true'}]\n")
wf('secret.yml', "name: Secret\non: [workflow_dispatch]\npermissions: {contents: read}\njobs:\n  a:\n    runs-on: x\n    steps: [{run: 'echo', env: {K: '${{ secrets.K }}'}}]\n")
wf('envjob.yml', "name: Env\non: [workflow_dispatch]\npermissions: {contents: read}\njobs:\n  a:\n    runs-on: x\n    environment: release\n    steps: [{run: 'true'}]\n")
wf('pushsecret.yml', "name: Push secret\non: [workflow_dispatch, push]\npermissions: {contents: read}\n" + JOB +
   "  b:\n    if: github.event_name == 'push'\n    runs-on: x\n    environment: release\n    steps: [{run: 'echo', env: {K: '${{ secrets.K }}'}}]\n")
wf('topsecret.yml', "name: Top secret\non: [workflow_dispatch, push]\npermissions: {contents: read}\nenv: {K: '${{ secrets.K }}'}\n" + JOB)
wf('pathname.yml', "name: Path\non: {workflow_dispatch: {}, push: {paths: ['iso/sys/rudolf-secrets.h']}}\npermissions: {contents: read}\n" + JOB)
wf('nodispatch.yml', "name: Push only\non: [push]\npermissions: {contents: read}\n" + JOB)
wf('input.yml', "name: Input\non:\n  workflow_dispatch:\n    inputs:\n      v: {required: true}\npermissions: {contents: read}\n" + JOB)
wf('inputdef.yml', "name: Input with default\non:\n  workflow_dispatch:\n    inputs:\n      v: {required: true, default: '1'}\npermissions: {contents: read}\n" + JOB)
wf('rudolf-release3.yml', "name: Release\non: [workflow_dispatch]\npermissions: {contents: read}\n" + JOB)
wf('weight-bench.yml', "name: Bench\non: [workflow_dispatch]\npermissions: {contents: read}\n" + JOB)
wf('broken.yml', "name: [unclosed\n")
c = {w['file']: w for w in fs.classify(W)}
exp = {'good.yml': True, 'nobody.yml': False, 'writer.yml': False, 'writeall.yml': False, 'jobwrite.yml': False,
       'secret.yml': False, 'envjob.yml': False, 'pushsecret.yml': True, 'topsecret.yml': False, 'pathname.yml': True,
       'nodispatch.yml': False, 'input.yml': False, 'inputdef.yml': True, 'rudolf-release3.yml': False,
       'weight-bench.yml': False, 'broken.yml': False}
wrong = {f: (c[f]['swept'], c[f]['reason']) for f, v in exp.items() if c[f]['swept'] != v}
ok('2a. swept only: read-only token, no secret on a dispatch, dispatchable, inputs defaulted; never a release or a benchmark', not wrong, wrong)
ok('2b. each left-out workflow says why', all(c[f]['reason'] for f, v in exp.items() if not v),
   {f: c[f]['reason'] for f in exp if not exp[f]})
ok('2c. a job without timeout-minutes is named', fs.classify(W) and c['jobwrite.yml']['no_timeout'] == ['a'], c['jobwrite.yml'])
SW = sorted(f for f, v in exp.items() if v)

# ---- a stand-in GitHub
class Fake:
    repo = 'o/r'
    def __init__(s, runs=(), jobs=None, branches=None, refs=()):
        s.calls = []; s.runs = list(runs); s.jobs = jobs or {}; s.branches = branches or {}; s.refs = list(refs)
    def call(s, m, path, body=None):
        path = path.replace('{repo}', s.repo); s.calls.append((m, path, body))
        if m == 'GET':
            return s.get(path)
        if m == 'POST' and path.endswith('/git/refs'):
            if body['ref'] in ['refs/heads/' + r for r in s.refs]:
                raise fs.ApiError('Reference already exists (HTTP 422)', 422)
            s.refs.append(body['ref'][11:]); return {}
        if m == 'POST' and 'dispatches' in path and 'refused' in path:
            raise fs.ApiError('HTTP 422', 422)
        return {}
    def get(s, path):
        path = path.replace('{repo}', s.repo)
        if s.calls[-1:] != [('GET', path, None)]:
            s.calls.append(('GET', path, None))
        if '/git/matching-refs/heads/' in path:
            return [{'ref': 'refs/heads/' + r} for r in s.refs]
        m = re.search(r'/branches/([^?]+)$', path)
        if m:
            if m.group(1) not in s.branches:
                raise fs.ApiError('Branch not found (HTTP 404)', 404)
            return {'commit': {'sha': s.branches[m.group(1)]}}
        m = re.search(r'/runs/(\d+)/jobs', path)
        if m:
            return {'jobs': s.jobs.get(int(m.group(1)), [])}
        if '/actions/runs?' in path:
            q = dict(x.split('=', 1) for x in path.split('?', 1)[1].split('&'))
            rs = [r for r in s.runs if ('branch' not in q or r['head_branch'] == q['branch']) and
                  ('event' not in q or r['event'] == q['event']) and ('status' not in q or r['status'] == q['status'])]
            n = int(q.get('page', 1)); return {'workflow_runs': rs[(n - 1) * 100:n * 100]}
        raise AssertionError('unexpected GET ' + path)
    def pages(s, path, key):
        return fs.Gh.pages(s, path, key)

# ---- 3. start
SHA = 'a' * 40; NOW = datetime.datetime(2026, 12, 12, 7, 37, tzinfo=datetime.timezone.utc)
f = Fake(); b, sent, failed = fs.start(f, SHA, W, NOW, log=lambda *a: None)
ok('3a. the branch is full-sweep-DATE-TIME-SHA12, made at the commit', b == 'full-sweep-20261212-0737-aaaaaaaaaaaa' and
   f.calls[0] == ('POST', 'repos/o/r/git/refs', {'ref': 'refs/heads/' + b, 'sha': SHA}), f.calls[:1])
disp = sorted(p.split('/')[-2] for m, p, _ in f.calls if p.endswith('/dispatches'))
ok('3b. every swept workflow dispatched on that branch, and nothing else', disp == SW and
   all(body == {'ref': b} for m, p, body in f.calls if p.endswith('/dispatches')), disp)
ok('3c. rudolf-release3.yml is never dispatched', not any('rudolf-release' in p for m, p, _ in f.calls))
ok('3d. only the branch and the dispatches are written: no other call that changes anything',
   all(m == 'GET' or p.endswith('/dispatches') or p.endswith('/git/refs') for m, p, _ in f.calls), f.calls)
f2 = Fake(refs=['full-sweep-20261212-0737-aaaaaaaaaaaa'])
try:
    fs.start(f2, SHA, W, NOW, log=lambda *a: None); r = 'went on'
except fs.ApiError as e:
    r = 'stopped'
ok('3e. a branch of that name already there: stops, never moves it, dispatches nothing', r == 'stopped' and
   not any(p.endswith('/dispatches') for m, p, _ in f2.calls), f2.calls)
try:
    fs.start(Fake(), 'main', W, NOW, log=lambda *a: None); r = 'went on'
except SystemExit:
    r = 'refused'
ok('3f. only a full commit id is swept', r == 'refused')

# ---- 4. report
def run(i, wf, st, con=None, br=b, ev='workflow_dispatch', sha=SHA, num=1, at='2026-12-12T07:40:00Z', repo='o/r'):
    return {'id': i, 'path': f'.github/workflows/{wf}', 'status': st, 'conclusion': con, 'head_branch': br, 'event': ev,
            'head_sha': sha, 'run_number': num, 'run_attempt': 1, 'html_url': f'https://x/{i}', 'created_at': at,
            'head_repository': {'full_name': repo}}
runs = [run(1, 'good.yml', 'completed', 'failure', num=1), run(2, 'good.yml', 'completed', 'success', num=2),
        run(3, 'pathname.yml', 'completed', 'failure'), run(4, 'pushsecret.yml', 'in_progress'),
        run(5, 'inputdef.yml', 'completed', 'timed_out'), run(9, 'good.yml', 'completed', 'failure', br='elsewhere', num=3)]
jobs = {3: [{'name': 'ok-job', 'conclusion': 'success', 'steps': []},
            {'name': 'check', 'conclusion': 'failure', 'steps': [{'name': 'build', 'conclusion': 'success'},
             {'name': 'the pictures | Chromium', 'conclusion': 'failure'}, {'name': 'upload', 'conclusion': 'failure'}]}],
        5: [{'name': 'qemu', 'conclusion': 'timed_out', 'steps': [{'name': 't160', 'conclusion': 'cancelled'}]}]}
rep = fs.report(Fake(runs, jobs), b, W); rows = {r['file']: r for r in rep['rows']}
ok('4a. a check\'s newest run counts (an earlier failure re-run green is passed)', rows['good.yml']['state'] == 'passed', rows['good.yml'])
ok('4b. failed: its first failing job and step', rows['pathname.yml']['state'] == 'failed' and
   rows['pathname.yml']['detail'] == 'check › the pictures | Chromium', rows['pathname.yml'])
ok('4c. a timed-out job: the step it stopped in, said so', rows['inputdef.yml']['detail'] == 'qemu › t160 (cancelled)', rows['inputdef.yml'])
ok('4d. still running, and not started yet', rows['pushsecret.yml']['state'] == 'running' and
   rows['pushsecret.yml']['detail'] == 'in_progress', rows)
ok('4e. counts, verdict red, not final while one runs', rep['counts'] == {'passed': 1, 'failed': 2, 'running': 1} and
   rep['verdict'] == 'red' and rep['final'] is False and rep['sha12'] == 'a' * 12, (rep['counts'], rep['verdict']))
md = fs.markdown(rep)
ok('4f. the summary: counts, the red line, the failures\' table with their steps (a | kept in its cell), the left-out ones with why',
   '1 passed, 2 failed, 1 still running' in md and '**Red:**' in md and 'the pictures \\| Chromium' in md and
   '`rudolf-release3.yml`: publishes the releases' in md and '### Still running' in md, md)
green = fs.report(Fake([run(i, w, 'completed', 'success') for i, w in enumerate(SW, 10)]), b, W)
ok('4g. every check passed: green and final, "a beta may be built from this commit"', green['verdict'] == 'green' and
   green['final'] and 'a beta may be built from this commit' in fs.markdown(green), green['counts'])
run_ = fs.report(Fake([run(10, 'good.yml', 'completed', 'success')]), b, W)
ok('4h. none failed but some not started: "still running", not green', run_['verdict'] == 'running' and not run_['final'], run_['counts'])
ok('4i. a run on another branch never counts', 9 not in [r.get('id') for r in rep['rows']] and rows['good.yml']['url'] == 'https://x/2')

# ---- 5. tidy
old = '2026-12-12T05:00:00Z'; young = '2026-12-12T07:20:00Z'; NOW2 = datetime.datetime(2026, 12, 12, 7, 40, tzinfo=datetime.timezone.utc)
H = 'b' * 40; O = 'c' * 40
runs = [run(21, 'good.yml', 'queued', br='main', ev='push', sha=O, at=old),           # superseded on main: cancelled
        run(22, 'good.yml', 'queued', br='main', ev='push', sha=H, at=old),           # main's head: kept
        run(23, 'pathname.yml', 'queued', br='feat', ev='pull_request', sha=O, at=old),  # the PR moved on: cancelled
        run(24, 'pathname.yml', 'queued', br='gone', ev='push', sha=O, at=old),       # branch deleted: cancelled
        run(25, 'good.yml', 'queued', br='main', ev='push', sha=O, at=young),         # waited under an hour: kept
        run(26, 'rudolf-release3.yml', 'queued', br='main', ev='workflow_dispatch', sha=O, at=old),  # never touched
        run(27, 'good.yml', 'queued', br='main', ev='schedule', sha=O, at=old),       # a scheduled run: not ours
        run(28, 'good.yml', 'queued', br='feat', ev='pull_request', sha=O, at=old, repo='fork/r'),  # a fork's: never
        run(29, 'good.yml', 'in_progress', br='main', ev='push', sha=O, at=old)]      # running: never cancelled
brs = ['full-sweep-20261212-0737-' + 'a' * 12, 'full-sweep-20261205-0737-' + 'b' * 12, 'full-sweep-20261128-0737-' + 'c' * 12,
       'full-sweep-20261121-0737-' + 'd' * 12, 'full-sweep-20261114-0737-' + 'e' * 12, 'full-sweep-mine', 'main']
runs += [run(30, 'good.yml', 'in_progress', br=brs[4], at=old)]
f = Fake(runs, branches={'main': H, 'feat': H}, refs=brs)
can, gone = fs.tidy(f, W, NOW2, log=lambda *a: None)
ok('5a. cancelled: queued over an hour, its commit no longer its branch\'s head (main too), or its branch gone', sorted(can) == [21, 23, 24], can)
ok('5b. never: the head\'s runs, young ones, release or other non-swept workflows, schedules, forks, running ones',
   not set(can) & {22, 25, 26, 27, 28, 29, 30})
ok('5c. the cancels are the API\'s cancel, one per run', sorted(int(p.split('/')[-2]) for m, p, _ in f.calls if p.endswith('/cancel')) == [21, 23, 24])
ok('5d. old sweep branches past the newest 3 deleted, not one with a run still going, never another branch',
   gone == [brs[3]] and [p for m, p, _ in f.calls if m == 'DELETE'] == ['repos/o/r/git/refs/heads/' + brs[3]], (gone, brs))
f = Fake(runs, branches={'main': H, 'feat': H}, refs=brs); can, gone = fs.tidy(f, W, NOW2, dry=True, log=lambda *a: None)
ok('5e. --dry-run changes nothing', sorted(can) == [21, 23, 24] and all(m == 'GET' for m, p, _ in f.calls), [c for c in f.calls if c[0] != 'GET'])

# ---- 6. the workflow
y = yaml.safe_load(open(os.path.join(fs.WF, 'full-sweep.yml'))); txt = open(os.path.join(fs.WF, 'full-sweep.yml')).read()
on = y[True]
ok('6a. weekly and on demand (start), and every three hours (report, tidy)',
   sorted(c['cron'] for c in on['schedule']) == ['13 */3 * * *', '37 7 * * 6'] and 'workflow_dispatch' in on)
ok('6b. no write for the workflow as a whole; the report reads only', y['permissions'] == {} and
   y['jobs']['report']['permissions'] == {'contents': 'read', 'actions': 'read'})
ok('6c. every job only from main, with a timeout', all("github.ref == 'refs/heads/main'" in j['if'] and j.get('timeout-minutes')
   for j in y['jobs'].values()))
code = '\n'.join(l for l in txt.splitlines() if not l.lstrip().startswith('#'))
ok('6d. it names no secret, no release and no publishing step', not re.search(r'secrets\.|gh release|rudolf-release|pages:', code))
ok('6e. the summary is the run\'s and an artifact; superseded runs are tidied', 'upload-artifact' in txt and
   'fullsweep.py tidy' in txt and 'fullsweep.py report' in txt and 'fullsweep.py start' in txt)
shutil.rmtree(T)
print(f'{sum(R)}/{len(R)} passed')
sys.exit(0 if R and all(R) else 1)
