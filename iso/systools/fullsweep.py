#!/usr/bin/env python3
# Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 14, item 1): the full sweep. A check workflow runs only when its own files
# change, so on 2026-12-06 a run of every check on main found 24 failing that nobody had seen. This runs them all, on a
# branch at main's head, and writes one summary. .github/workflows/full-sweep.yml runs it weekly and on demand; a beta is
# built only from a commit whose sweep is green (the plan, Part 14).
#
#   fullsweep.py classify [--json]                 which workflows the sweep runs, and why each other one is left out
#   fullsweep.py start --repo O/R --sha SHA        branch full-sweep-YYYYMMDD-HHMM-SHA12 at SHA; every swept check dispatched on it
#   fullsweep.py report --repo O/R [--sha SHA | --branch B] [--out DIR]
#                                                  the newest sweep (of SHA): passed, failed (its first failing step), still
#                                                  running; summary.md and summary.json in DIR, the .md also into the run's
#                                                  summary ($GITHUB_STEP_SUMMARY). Prints "final" when nothing is running.
#   fullsweep.py tidy --repo O/R [--dry-run]      cancels queued runs of the swept checks whose commit is no longer their
#                                                  branch's head (superseded), and deletes sweep branches past the newest 3
#
# What is swept, decided from each workflow's own text (never a hand list that goes stale):
#   - never rudolf-release3.yml, and never this sweep;
#   - only a workflow whose token can write nothing: a permissions block at the top, every permission "read" or "none",
#     none written in a job. Such a token cannot publish a release, push, write Pages, an issue or a package, so even a
#     workflow misnamed a check cannot publish when the sweep starts it;
#   - no job that would run on a dispatch uses a secret or an environment (a job kept to `github.event_name == 'push'`
#     does not run on a dispatch);
#   - it can be dispatched (workflow_dispatch), with no required input lacking a default;
#   - not a measurement or benchmark started by hand only (NOT_CHECKS).
# Talks to GitHub through `gh api` (REST): on the runner gh reads GH_TOKEN; a session's own gh works as it is. This
# script never reads, prints or stores a token.
import argparse, datetime, glob, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WF = os.path.join(ROOT, '.github', 'workflows')
NEVER = {'rudolf-release3.yml': 'publishes the releases: never swept',
         'rudolf-release2.yml': 'the release workflow before 12-12 (its run held by GitHub): never swept',
         'rudolf-release.yml': 'the release workflow before 12-11 (its runs held by GitHub): never swept',
         'full-sweep.yml': 'this sweep'}
NOT_CHECKS = {'weight-bench.yml': 'a benchmark, started by hand only (docs/weight-benchmark.md)',
              'zstd-measure.yml': 'a measurement (plan-1.6.2 Part 31), not a check',
              'cfg-measure.yml': 'a measurement (measured as Mint was, 2026-12-11), not a check'}
PREFIX = 'full-sweep-'
KEEP_BRANCHES = 3
STALE_MIN = 60            # a queued run is cancelled only once it has waited this long (minutes)
CANCEL_EVENTS = ('push', 'pull_request', 'workflow_dispatch')
WAITING = ('queued', 'waiting', 'pending', 'requested')
SECRET = re.compile(r'(?<![\w-])secrets\s*\.\s*\w|secrets\s*\[|secrets:\s*inherit')   # ${{ secrets.X }}, not rudolf-secrets.h


def load_yaml(path):
    import yaml
    with open(path) as f:
        return yaml.safe_load(f)


def _perm_writes(p):
    """What a permissions value grants beyond reading ([] when nothing)."""
    if p is None:
        return []
    if isinstance(p, str):
        return [] if p in ('read-all', '{}') else [p]
    if isinstance(p, dict):
        return [f'{k}: {v}' for k, v in p.items() if str(v) not in ('read', 'none')]
    return [repr(p)]


def _runs_on_dispatch(job):
    cond = str(job.get('if', '')).replace('${{', '').replace('}}', '').strip()
    m = re.fullmatch(r"github\.event\.action != 'closed' && \((.*)\)", cond)   # (closedruns.py's gate: true on a dispatch)
    cond = m[1].strip() if m else cond
    return cond not in ("github.event_name == 'push'", 'github.event_name == "push"')


def classify_one(path):
    """(swept, reason, info) for one workflow file."""
    name = os.path.basename(path)
    if name in NEVER:
        return False, NEVER[name], {}
    try:
        d = load_yaml(path) or {}
    except Exception as e:  # a workflow GitHub cannot read is not dispatched
        return False, f'not readable YAML ({e.__class__.__name__})', {}
    on = d.get(True, d.get('on'))
    if isinstance(on, str):
        on = {on: None}
    elif isinstance(on, list):
        on = {k: None for k in on}
    on = on or {}
    jobs = d.get('jobs') or {}
    info = {'name': d.get('name') or name, 'jobs': len(jobs),
            'no_timeout': [j for j, v in jobs.items() if isinstance(v, dict) and 'uses' not in v and 'timeout-minutes' not in v]}
    if name in NOT_CHECKS:
        return False, NOT_CHECKS[name], info
    if 'permissions' not in d:
        return False, 'no permissions block (its token could write)', info
    w = _perm_writes(d['permissions'])
    for j, v in jobs.items():
        if isinstance(v, dict) and 'permissions' in v:
            w += [f'{j}: ' + x for x in _perm_writes(v['permissions'])]
    if w:
        return False, 'its token can write (' + ', '.join(w) + ')', info
    for j, v in jobs.items():
        if not isinstance(v, dict) or not _runs_on_dispatch(v):
            continue
        body = json.dumps(v)
        if 'environment' in v or SECRET.search(body):
            return False, f'job {j} uses a secret or an environment', info
    if SECRET.search(json.dumps({k: v for k, v in d.items() if k != 'jobs'}, default=str)):
        return False, 'uses a secret outside its jobs', info
    if 'workflow_dispatch' not in on:
        return False, 'cannot be dispatched (no workflow_dispatch)', info
    inputs = ((on.get('workflow_dispatch') or {}).get('inputs') or {})
    need = [k for k, v in inputs.items() if (v or {}).get('required') and (v or {}).get('default') in (None, '')]
    if need:
        return False, 'needs an input with no default (' + ', '.join(need) + ')', info
    return True, '', info


def classify(wf_dir=WF):
    out = []
    for p in sorted(glob.glob(os.path.join(wf_dir, '*.yml')) + glob.glob(os.path.join(wf_dir, '*.yaml'))):
        s, r, i = classify_one(p)
        out.append({'file': os.path.basename(p), 'swept': s, 'reason': r, **i})
    return out


# ---- GitHub, through gh's REST calls
class ApiError(Exception):
    def __init__(self, msg, status=None):
        super().__init__(msg); self.status = status


class Gh:
    def __init__(self, repo):
        self.repo = repo

    def call(self, method, path, body=None):
        cmd = ['gh', 'api', '-X', method, '-H', 'Accept: application/vnd.github+json', path.replace('{repo}', self.repo)]
        if body is not None:
            cmd += ['--input', '-']
        p = subprocess.run(cmd, input=json.dumps(body) if body is not None else None, capture_output=True, text=True,
                           stdin=None if body is not None else subprocess.DEVNULL)
        if p.returncode != 0:
            m = re.search(r'HTTP (\d{3})', p.stderr + p.stdout)
            raise ApiError((p.stderr or p.stdout).strip()[:400], int(m.group(1)) if m else None)
        return json.loads(p.stdout) if p.stdout.strip() else None

    def get(self, path):
        return self.call('GET', path)

    def pages(self, path, key):
        out, n = [], 1
        sep = '&' if '?' in path else '?'
        while True:
            d = self.get(f'{path}{sep}per_page=100&page={n}')
            items = d.get(key, []) if isinstance(d, dict) else (d or [])
            out += items
            if len(items) < 100 or n >= 30:
                return out
            n += 1


def _now():
    return datetime.datetime.now(datetime.timezone.utc)


def _when(s):
    return datetime.datetime.strptime(s, '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=datetime.timezone.utc)


def branch_name(sha, now=None):
    return PREFIX + (now or _now()).strftime('%Y%m%d-%H%M') + '-' + sha[:12]


def start(api, sha, wf_dir=WF, now=None, log=print):
    if not re.fullmatch(r'[0-9a-f]{40}', sha):
        raise SystemExit('start: --sha must be a full commit id')
    b = branch_name(sha, now)
    api.call('POST', 'repos/{repo}/git/refs', {'ref': 'refs/heads/' + b, 'sha': sha})
    log(f'branch {b} at {sha}')
    sent, failed = [], []
    for w in classify(wf_dir):
        if not w['swept']:
            continue
        try:
            api.call('POST', f'repos/{{repo}}/actions/workflows/{w["file"]}/dispatches', {'ref': b})
            sent.append(w['file'])
        except ApiError as e:
            failed.append((w['file'], str(e)))
    log(f'dispatched {len(sent)} checks on {b}' + (f'; {len(failed)} refused' if failed else ''))
    for f, e in failed:
        log(f'  refused: {f}: {e}')
    return b, sent, failed


def sweep_branches(api):
    refs = api.get('repos/{repo}/git/matching-refs/heads/' + PREFIX) or []
    names = [r['ref'][len('refs/heads/'):] for r in refs]
    return sorted((n for n in names if re.fullmatch(PREFIX + r'\d{8}-\d{4}-[0-9a-f]{12}', n)), reverse=True)


def first_failure(api, run_id):
    jobs = api.get(f'repos/{{repo}}/actions/runs/{run_id}/jobs?per_page=100').get('jobs', [])
    for j in jobs:
        if j.get('conclusion') in ('success', 'skipped', 'neutral', None):
            continue
        for s in j.get('steps') or []:
            if s.get('conclusion') in ('failure', 'timed_out', 'cancelled'):
                return f'{j["name"]} › {s["name"]}' + ('' if s['conclusion'] == 'failure' else f' ({s["conclusion"]})')
        return f'{j["name"]} ({j.get("conclusion")})'
    return ''


def report(api, branch, wf_dir=WF):
    sha = branch[-12:]
    swept = [w for w in classify(wf_dir)]
    runs = api.pages(f'repos/{{repo}}/actions/runs?branch={branch}&event=workflow_dispatch', 'workflow_runs')
    newest = {}
    for r in runs:
        f = os.path.basename(r.get('path', '').split('@')[0])
        if f not in newest or r['run_number'] > newest[f]['run_number'] or (
                r['run_number'] == newest[f]['run_number'] and r.get('run_attempt', 1) > newest[f].get('run_attempt', 1)):
            newest[f] = r
    rows = []
    for w in swept:
        if not w['swept']:
            continue
        r = newest.get(w['file'])
        if r is None:
            rows.append({'file': w['file'], 'name': w['name'], 'state': 'running', 'detail': 'not started yet', 'url': ''})
        elif r['status'] != 'completed':
            rows.append({'file': w['file'], 'name': w['name'], 'state': 'running', 'detail': r['status'], 'url': r['html_url']})
        elif r.get('conclusion') in ('success', 'skipped', 'neutral'):
            rows.append({'file': w['file'], 'name': w['name'], 'state': 'passed', 'detail': '', 'url': r['html_url']})
        else:
            rows.append({'file': w['file'], 'name': w['name'], 'state': 'failed', 'url': r['html_url'],
                         'detail': (first_failure(api, r['id']) or r.get('conclusion') or 'failed')})
    if runs:
        sha = runs[0]['head_sha'][:12]
    left = [{'file': w['file'], 'reason': w['reason']} for w in swept if not w['swept']]
    n = {k: sum(1 for r in rows if r['state'] == k) for k in ('passed', 'failed', 'running')}
    verdict = 'red' if n['failed'] else ('running' if n['running'] else 'green')
    return {'branch': branch, 'sha12': sha, 'counts': n, 'verdict': verdict, 'final': n['running'] == 0,
            'rows': rows, 'not_swept': left, 'written': _now().strftime('%Y-%m-%d %H:%M UTC')}


def _cell(s):
    return str(s).replace('|', '\\|').replace('\n', ' ')


def markdown(rep):
    n = rep['counts']
    head = {'green': f'**Green:** every check passed on `{rep["sha12"]}`: a beta may be built from this commit.',
            'red': f'**Red:** {n["failed"]} failed on `{rep["sha12"]}`: no beta from this commit until they are fixed and swept again.',
            'running': f'**Still running:** none failed yet on `{rep["sha12"]}`; {n["running"]} to go.'}[rep['verdict']]
    out = [f'## Full sweep of `{rep["sha12"]}` ({rep["branch"]})', '',
           f'{n["passed"]} passed, {n["failed"]} failed, {n["running"]} still running (written {rep["written"]}).', '', head, '']
    for state, title in (('failed', 'Failed (the first failing step)'), ('running', 'Still running')):
        rs = [r for r in rep['rows'] if r['state'] == state]
        if rs:
            out += [f'### {title}', '', '| Check | Workflow | ' + ('First failing step' if state == 'failed' else 'State') + ' |', '|---|---|---|']
            out += [f'| {"[" + _cell(r["name"]) + "](" + r["url"] + ")" if r["url"] else _cell(r["name"])} | `{r["file"]}` | {_cell(r["detail"])} |' for r in rs]
            out.append('')
    ps = [r for r in rep['rows'] if r['state'] == 'passed']
    if ps:
        out += [f'<details><summary>Passed ({len(ps)})</summary>', '', ', '.join(f'`{r["file"]}`' for r in ps), '', '</details>', '']
    if rep['not_swept']:
        out += [f'<details><summary>Not swept ({len(rep["not_swept"])})</summary>', '']
        out += [f'- `{w["file"]}`: {_cell(w["reason"])}' for w in rep['not_swept']]
        out += ['', '</details>', '']
    return '\n'.join(out)


def tidy(api, wf_dir=WF, now=None, dry=False, log=print):
    now = now or _now()
    swept = {w['file'] for w in classify(wf_dir) if w['swept']}
    heads, cancelled, kept = {}, [], 0

    def head(b):
        if b not in heads:
            try:
                heads[b] = api.get(f'repos/{{repo}}/branches/{b}')['commit']['sha']
            except ApiError as e:
                if e.status != 404:
                    raise
                heads[b] = None    # the branch is gone: nothing will ever look at its runs
        return heads[b]

    for st in WAITING:
        for r in api.pages(f'repos/{{repo}}/actions/runs?status={st}', 'workflow_runs'):
            f = os.path.basename(r.get('path', '').split('@')[0])
            if f not in swept or r.get('event') not in CANCEL_EVENTS:
                continue
            if (r.get('head_repository') or {}).get('full_name', api.repo).lower() != api.repo.lower():
                continue    # a fork's pull request: its branch is not ours to read
            if (now - _when(r['created_at'])).total_seconds() < STALE_MIN * 60:
                continue
            h = head(r['head_branch'])
            if h == r['head_sha']:
                kept += 1
                continue
            cancelled.append(r['id'])
            log(f'cancel {r["id"]} {f} on {r["head_branch"]} at {r["head_sha"][:12]} (head now {(h or "gone")[:12]})')
            if not dry:
                try:
                    api.call('POST', f'repos/{{repo}}/actions/runs/{r["id"]}/cancel')
                except ApiError as e:
                    log(f'  not cancelled: {e}')
    gone = []
    for b in sweep_branches(api)[KEEP_BRANCHES:]:
        busy = [r for r in api.pages(f'repos/{{repo}}/actions/runs?branch={b}', 'workflow_runs') if r['status'] != 'completed']
        if busy:
            continue
        gone.append(b)
        log(f'delete branch {b}')
        if not dry:
            api.call('DELETE', f'repos/{{repo}}/git/refs/heads/{b}')
    log(f'tidy: {len(cancelled)} superseded runs cancelled, {kept} queued at their branch head kept, {len(gone)} old sweep branches deleted')
    return cancelled, gone


def main(argv=None):
    ap = argparse.ArgumentParser(description='The full sweep: every check workflow on a branch at a commit.')
    sp = ap.add_subparsers(dest='cmd', required=True)
    c = sp.add_parser('classify'); c.add_argument('--json', action='store_true')
    s = sp.add_parser('start'); s.add_argument('--repo', required=True); s.add_argument('--sha', required=True)
    r = sp.add_parser('report'); r.add_argument('--repo', required=True); r.add_argument('--sha', default='')
    r.add_argument('--branch', default=''); r.add_argument('--out', default='full-sweep')
    t = sp.add_parser('tidy'); t.add_argument('--repo', required=True); t.add_argument('--dry-run', action='store_true')
    a = ap.parse_args(argv)
    if a.cmd == 'classify':
        ws = classify()
        if a.json:
            print(json.dumps(ws, indent=1))
        else:
            for w in ws:
                print(('swept   ' if w['swept'] else 'left out') + f'  {w["file"]}' + ('' if w['swept'] else f'  ({w["reason"]})'))
            print(f'{sum(w["swept"] for w in ws)} swept, {sum(not w["swept"] for w in ws)} left out')
        return 0
    api = Gh(a.repo)
    if a.cmd == 'start':
        _, sent, failed = start(api, a.sha)
        return 0 if sent and not failed else 1
    if a.cmd == 'tidy':
        tidy(api, dry=a.dry_run)
        return 0
    b = a.branch
    if not b:
        bs = [x for x in sweep_branches(api) if not a.sha or x.endswith('-' + a.sha[:12])]
        if not bs:
            print('no sweep' + (f' of {a.sha[:12]}' if a.sha else '') + ' found'); return 1
        b = bs[0]
    rep = report(api, b)
    md = markdown(rep)
    os.makedirs(a.out, exist_ok=True)
    open(os.path.join(a.out, 'summary.md'), 'w').write(md + '\n')
    open(os.path.join(a.out, 'summary.json'), 'w').write(json.dumps(rep, indent=1) + '\n')
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        open(os.environ['GITHUB_STEP_SUMMARY'], 'a').write(md + '\n')
    if os.environ.get('GITHUB_OUTPUT'):
        open(os.environ['GITHUB_OUTPUT'], 'a').write(f'branch={b}\nsha12={rep["sha12"]}\nverdict={rep["verdict"]}\nfinal={str(rep["final"]).lower()}\n')
    print(md)
    print('final' if rep['final'] else 'still running')
    return 0


if __name__ == '__main__':
    sys.exit(main())
