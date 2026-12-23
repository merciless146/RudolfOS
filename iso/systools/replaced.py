#!/usr/bin/env python3
# Rudolf OS 1.6.4 (the CI queue of 2026-12-10). A pull request that another one replaces is finished with, and its queued
# and running checks only take runners from the pull request that replaces it: sessions here replace one pull request with a
# copy on a fresh base ("Replaces #1221", "(replaces #1209)", "a copy of #1221 with main merged in", "Replaced by #1239"), and
# the replaced one stays open until the owner merges the copy. Those runs say nothing new -- the same commits, or the same
# commits plus main -- so this ends them, and then makes sure the replacing pull request has each of those checks queued (a
# cancelled run leaves a gap where a check the replacement still needs would not run). The queue is GitHub's: nothing here
# reorders it, but freeing a replaced pull request's slots and giving each of its checks to the replacement is what "the
# replacement's checks first" means in practice.
#
#   replaced.py plan  [--repo O/R] [--json]     which open pull requests another open one replaces, and what apply would do
#   replaced.py apply [--repo O/R] [--max N]    cancel the replaced ones' queued and running runs, dispatch the replacement's
#                                              missing checks (at most N, 40 by default), and print what it did
#
# What counts as "replaced", from the pull requests' own titles and bodies (this repository's wording, no label needed):
#   - in A: "replaces #N", "supersedes #N", "a copy of #N"        -> A replaces N
#   - in B: "replaced by #A", "superseded by #A"                  -> A replaces B
# Only when both are open: a closed N is .github/workflows/pr-closed-cancel.yml's job, and a number that names no open pull
# request (a merged one, an issue) is left alone. When several open ones claim the same N, the newest replaces it; when two
# name each other, neither is taken as replaced, and the run says so rather than guess.
#
# A branch another open pull request still uses is never cancelled: the replacing copy often sits on a branch of its own,
# but two pull requests can share one, and then the runs belong to both (the count is in the summary either way).
# Talks to GitHub through `gh api` (REST), reusing fullsweep.py's Gh; it reads no token and prints none.
import argparse, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fullsweep as fs          # its Gh: the same REST calls, gh api, no token read or printed

LIVE = ('queued', 'waiting', 'pending', 'requested', 'in_progress')
# "(replaces #1209, with native Settings' AutoPlay rows)", "Replaces **#1209** (Freebuff's, F5)", "a copy of #1221 with
# main merged in", "Replaced by #1239": the number within 40 characters after the words, no second "#" in between.
REPLACES = re.compile(r'(?i)\b(?:replaces|supersedes)\b[^\n#]{0,40}#(\d+)')
COPY = re.compile(r'(?i)\ba\s+copy\s+of\b[^\n#]{0,20}#(\d+)')
REPLACED_BY = re.compile(r'(?i)\b(?:replaced|superseded)\s+by\b[^\n#]{0,40}#(\d+)')


def markers(pr):
    """(replaces, replaced_by) numbers of one pull request, from its title and body."""
    text = (pr.get('title') or '') + '\n' + (pr.get('body') or '')
    mine = {int(n) for n in REPLACES.findall(text)} | {int(n) for n in COPY.findall(text)}
    theirs = {int(n) for n in REPLACED_BY.findall(text)}
    n = pr['number']
    return mine - {n}, theirs - {n}


def pairs_of(prs):
    """{replaced number: replacing number} among these open pull requests, and the notes that explain what was left out."""
    by = {p['number']: p for p in prs}
    claims, notes = {}, []                     # replaced -> [replacing numbers]
    for p in prs:
        mine, theirs = markers(p)
        for n in sorted(mine):
            if n in by:
                claims.setdefault(n, []).append(p['number'])
            else:
                notes.append(f'#{p["number"]} names #{n}, which is not open: left to pr-closed-cancel.yml')
        for n in sorted(theirs):        # B says "replaced by #A": A replaces B
            if n in by and n != p['number']:
                claims.setdefault(p['number'], []).append(n)
    out = {}
    for b, who in claims.items():
        who = sorted(set(who))
        if any(w in claims and b in claims[w] for w in who):     # two name each other: neither is taken as replaced
            notes.append(f'#{b} and #{", #".join(str(w) for w in who if w in claims and b in claims[w])} name each other: '
                         'left alone')
            continue
        if len(who) > 1:
            notes.append(f'#{b} is claimed by {", #".join(str(w) for w in who)}: the newest replaces it')
        out[b] = who[-1]
    return out, notes


def runs_of(api, branch, page=1):
    """One branch's runs, newest first (100 a page; the newest 300 at most)."""
    if (branch, page) in runs_of.cache:
        return runs_of.cache[(branch, page)]
    d = api.get(f'repos/{{repo}}/actions/runs?branch={branch}&per_page=100&page={page}')
    got = d.get('workflow_runs', []) if isinstance(d, dict) else []
    runs_of.cache[(branch, page)] = got
    return got
runs_of.cache = {}


def branch_runs(api, branch):
    """Every run of one branch this reads: its newest 300."""
    out, page = [], 1
    while page <= 3:
        got = runs_of(api, branch, page)
        out += got
        if len(got) < 100:
            break
        page += 1
    return out


def live_runs(api, branch):
    """Every queued or running run of one branch, but the one this is running in (it would end itself half-way)."""
    me = os.environ.get('GITHUB_RUN_ID', '')
    return [r for r in branch_runs(api, branch) if r.get('status') in LIVE and str(r.get('id')) != me]


def has_check(api, branch, sha, wf):
    """Has that check already run, or is it running, on the copy's own head commit? Then nothing is started again."""
    return any(os.path.basename(r.get('path') or '') == wf and r.get('head_sha') == sha for r in branch_runs(api, branch))


def plan(api, prs, max_dispatch=40, allowed=None):
    """What to do, with the API read but nothing changed: cancels, dispatches and the notes for the summary.

    allowed: the workflow files a dispatch may start (None: any). The run passes fullsweep.py's swept checks, so nothing
    that publishes -- rudolf-release3.yml, extensions.yml, disc-whole.yml -- can be started from here; a replaced pull
    request's runs of those are still cancelled, which publishes nothing."""
    pairs, notes = pairs_of(prs)
    by = {p['number']: p for p in prs}
    refs = {}
    for p in prs:
        refs.setdefault(p['head'], []).append(p['number'])
    replaced = set(pairs)
    cancels, dispatches, kept = [], [], []
    for b, a in sorted(pairs.items()):
        other = [n for n in refs.get(by[b]['head'], []) if n != b and n not in replaced]
        if other:
            kept.append((b, a, f'an open #{other[0]} still uses {by[b]["head"]}: nothing cancelled'))
            continue
        runs = live_runs(api, by[b]['head'])
        if not runs:
            continue
        wfs = []
        for r in runs:
            wf = os.path.basename(r.get('path') or '')
            if wf and wf not in wfs:
                wfs.append(wf)
            cancels.append((b, r['id'], ' '.join((r.get('name') or wf).split())[:60]))
        for wf in wfs:
            if allowed is not None and wf not in allowed:
                notes.append(f'#{b} was running {wf}, which nothing here dispatches (it publishes or writes): not started for #{a}')
                continue
            if len(dispatches) >= max_dispatch:
                notes.append(f'{len(wfs)} checks for #{a} but only {max_dispatch} are dispatched in one run: the rest next time')
                break
            if not has_check(api, by[a]['head'], by[a].get('sha', ''), wf):
                dispatches.append((a, wf))
    return {'pairs': sorted(pairs.items()), 'cancels': cancels, 'dispatches': dispatches, 'kept': kept, 'notes': notes}


def apply(api, p, out=None):
    """Cancels and dispatches; one failure does not stop the rest. Returns (cancelled, failures, dispatched)."""
    out = out or sys.stdout
    c = f = d = 0
    for b, rid, name in p['cancels']:
        try:
            api.call('POST', f'repos/{{repo}}/actions/runs/{rid}/cancel')
            c += 1
        except fs.ApiError:
            f += 1                                   # it ended meanwhile: not a failure worth stopping for
    for a, wf in p['dispatches']:
        try:
            api.call('POST', f'repos/{{repo}}/actions/workflows/{wf}/dispatches', {'ref': p['head_of'][a]})
            d += 1
        except fs.ApiError as e:
            p['notes'].append(f'{wf} on #{a} could not be dispatched ({str(e)[:80]})')
    print(f'cancelled {c} run(s) of {len(p["pairs"])} replaced pull request(s); started {d} check(s) for their '
          f'replacements; {f} could not be cancelled (they may have ended meanwhile)', file=out)
    for b, a, name in p['cancels']:
        print(f'  #{b} (replaced by #{a}): {name}', file=out)
    for a, wf in p['dispatches']:
        print(f'  #{a} (the replacement): {wf} started', file=out)
    for b, a, why in p['kept']:
        print(f'  #{b} (replaced by #{a}): {why}', file=out)
    return c, f, d


def main(argv=None):
    ap = argparse.ArgumentParser(description='End the checks of a pull request another one replaces, and start the replacement\'s.')
    ap.add_argument('mode', choices=['plan', 'apply'])
    ap.add_argument('--repo', default=os.environ.get('GH_REPO', ''))
    ap.add_argument('--max', type=int, default=40, help='the most checks dispatched in one run (40)')
    ap.add_argument('--json', action='store_true')
    a = ap.parse_args(argv)
    if not a.repo:
        sys.exit('replaced.py: --repo O/R (or GH_REPO) is needed')
    api = fs.Gh(a.repo)
    prs = [dict(number=p['number'], title=p.get('title') or '', body=p.get('body') or '', head=p['head']['ref'],
               sha=p['head'].get('sha') or '')
           for p in api.pages('repos/{repo}/pulls?state=open', '')]
    allowed = {w['file'] for w in fs.classify() if w['swept']}
    p = plan(api, prs, a.max, allowed)
    p['head_of'] = {q['number']: q['head'] for q in prs}
    runs_of.cache.clear()
    if a.mode == 'plan' or a.json:
        print(json.dumps(p, indent=2))
        return 0
    res = apply(api, p)
    for line in p['notes']:
        print(f'  note: {line}')
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as s:
            s.write(f'### A replaced pull request\'s runs\n\n{res[0]} run(s) cancelled, {res[2]} check(s) started, '
                    f'{len(p["pairs"])} replaced pull request(s).\n\n')
            for b, a, name in p['cancels']:
                s.write(f'- #{b} (replaced by #{a}): {name}\n')
            for b, a, why in p['kept']:
                s.write(f'- #{b} (replaced by #{a}): {why}\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
