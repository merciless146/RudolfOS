#!/usr/bin/env python3
# Rudolf OS 1.6.4 (the CI queue of 2026-12-10: over 900 runs queued or running at once). What GitHub's checks cost,
# printed on demand: runs per workflow, the queue wait (run_started_at - created_at), the run's own duration, and how many
# ended cancelled; runs per push; and the runs that were still going after their pull request had closed or merged.
# docs/checks-cost.md holds one measurement of it, taken 2026-12-11, and says what was done about it.
#
#   checkscost.py measure [--repo O/R] [--days 7] [--top N] [--markdown] [--json]
#
# It only reads (gh api, GET) and writes to stdout: it never cancels a run, dispatches a check or pushes anything, so it is
# safe on a schedule (full-sweep.yml runs it weekly, with the sweep's own read-only token). A day at a time, so that new runs
# landing on the first page do not shift the pages under it; GitHub returns at most 1,000 runs per query, so a busier day
# than that is measured to its newest 1,000 and the table says so.
import argparse, datetime, json, os, re, statistics, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fullsweep as fs          # its Gh: the same REST calls, gh api, no token read or printed


def day_runs(api, day):
    """Every run created on that UTC day, newest 1,000 at most (GitHub's cap for the endpoint)."""
    out, page = [], 1
    while page <= 10:
        d = api.get(f'repos/{{repo}}/actions/runs?created={day}..{day}&per_page=100&page={page}')
        got = d.get('workflow_runs', [])
        out += got
        if len(got) < 100:
            break
        page += 1
    return out[:1000], len(out) > 1000


def collect(api, days, today=None):
    today = today or datetime.datetime.now(datetime.timezone.utc).date()
    runs, capped = {}, []
    for i in range(days):
        day = (today - datetime.timedelta(days=i)).isoformat()
        got, was_capped = day_runs(api, day)
        if was_capped:
            capped.append(day)
        for r in got:
            runs[r['id']] = r
    return list(runs.values()), sorted(capped)


def _t(s):
    return None if not s else datetime.datetime.strptime(s, '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=datetime.timezone.utc)


def measure(api, days=7, today=None):
    runs, capped = collect(api, days, today)
    q, du, n, cancelled = {}, {}, {}, {}
    for r in runs:
        w = os.path.basename(r['path'] or '?')
        n[w] = n.get(w, 0) + 1
        c, s, u = _t(r['created_at']), _t(r['run_started_at']), _t(r['updated_at'])
        if c and s:
            q.setdefault(w, []).append((s - c).total_seconds())
        if s and u and r['conclusion']:
            du.setdefault(w, []).append((u - s).total_seconds())
        if r['conclusion'] == 'cancelled':
            cancelled[w] = cancelled.get(w, 0) + 1
    allq = [x for v in q.values() for x in v]
    alld = [x for v in du.values() for x in v]
    by_push = {}
    for r in runs:
        if r['event'] in ('push', 'pull_request'):
            by_push.setdefault((r['head_branch'], r['head_sha']), []).append(r)
    per_push = sorted(len(v) for v in by_push.values())
    return {
        'window': {'to': max((r['created_at'] for r in runs), default=''),
                   'from': min((r['created_at'] for r in runs), default=''), 'days': days, 'capped_days': capped},
        'runs': len(runs),
        'workflows': sorted(({'file': w, 'runs': n[w], 'cancelled': cancelled.get(w, 0),
                              'queue_median_s': statistics.median(q[w]) if q.get(w) else 0,
                              'queue_max_s': max(q[w]) if q.get(w) else 0,
                              'duration_median_s': statistics.median(du[w]) if du.get(w) else 0}
                             for w in n), key=lambda x: -x['runs']),
        'queue': {'n': len(allq), 'median_s': statistics.median(allq) if allq else 0,
                  'p90_s': sorted(allq)[int(.9 * len(allq))] if allq else 0,
                  'max_s': max(allq) if allq else 0,
                  'over_5min': sum(1 for x in allq if x > 300), 'over_30min': sum(1 for x in allq if x > 1800)},
        'duration': {'median_s': statistics.median(alld) if alld else 0,
                     'p90_s': sorted(alld)[int(.9 * len(alld))] if alld else 0,
                     'max_s': max(alld) if alld else 0, 'hours': round(sum(alld) / 3600)},
        'cancelled': sum(cancelled.values()),
        'per_push': {'pushes': len(per_push), 'median': statistics.median(per_push) if per_push else 0,
                     'mean': round(statistics.mean(per_push), 1) if per_push else 0,
                     'p90': per_push[int(.9 * len(per_push))] if per_push else 0,
                     'max': max(per_push) if per_push else 0,
                     'over_30': sum(1 for x in per_push if x > 30), 'over_100': sum(1 for x in per_push if x > 100)},
    }


def _hm(s):
    s = int(s)
    return f'{s // 3600}h{(s % 3600) // 60:02d}m' if s >= 3600 else f'{s // 60}m{(s % 60):02d}s'


def print_measure(m, top=25):
    w = m['window']
    print(f"Rudolf OS's checks, {w['from']} to {w['to']} ({w['days']} days): {m['runs']} runs")
    if w['capped_days']:
        print(f"  (days measured to their newest 1,000 runs, GitHub's cap: {', '.join(w['capped_days'])})")
    q, d, pp = m['queue'], m['duration'], m['per_push']
    print(f"  queue wait: median {_hm(q['median_s'])}, p90 {_hm(q['p90_s'])}, longest {_hm(q['max_s'])}; "
          f"{q['over_5min']} runs waited over 5 min, {q['over_30min']} over 30 min")
    print(f"  duration:   median {_hm(d['median_s'])}, p90 {_hm(d['p90_s'])}, longest {_hm(d['max_s'])}; "
          f"{d['hours']} run-hours in all")
    print(f"  cancelled:  {m['cancelled']} of {m['runs']} ({100 * m['cancelled'] / max(1, m['runs']):.0f}%)")
    print(f"  one push:   {pp['pushes']} pushes started runs; per push median {pp['median']}, mean {pp['mean']}, "
          f"p90 {pp['p90']}, most {pp['max']}; {pp['over_30']} pushes started over 30 runs, {pp['over_100']} over 100")
    print()
    print(f"| workflow | runs | queue median | queue longest | duration median | cancelled |")
    print('| --- | ---: | ---: | ---: | ---: | ---: |')
    for x in m['workflows'][:top]:
        print(f"| {x['file']} | {x['runs']} | {_hm(x['queue_median_s'])} | {_hm(x['queue_max_s'])} | "
              f"{_hm(x['duration_median_s'])} | {x['cancelled']} |")
    if top < len(m['workflows']):
        print(f"| ... {len(m['workflows']) - top} more workflows (--top {len(m['workflows'])}) | | | | | |")


def main(argv):
    ap = argparse.ArgumentParser(description='What GitHub\'s checks cost, measured from the runs API (read only).')
    ap.add_argument('cmd', choices=['measure'])
    ap.add_argument('--repo', default=os.environ.get('GH_REPO') or 'merciless146/RudolfOS')
    ap.add_argument('--days', type=int, default=7)
    ap.add_argument('--top', type=int, default=25)
    ap.add_argument('--json', action='store_true')
    a = ap.parse_args(argv)
    m = measure(fs.Gh(a.repo), a.days)
    if a.json:
        print(json.dumps(m, indent=1))
    else:
        print_measure(m, a.top)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
