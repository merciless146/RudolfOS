#!/usr/bin/env python3
"""A pull request's checks stop the moment it closes (the owner, 2026-12-27), with no runner needed.

.github/workflows/pr-closed-cancel.yml cancels a closed pull request's runs, but its own job waits for a runner behind the very
runs it is to cancel: on 2026-12-27, 708 runs of merged pull requests were queued or running here and in the Library. GitHub cancels
a run by itself, at once, when a newer run enters its concurrency group. So each check also starts on `closed`, in the group its
earlier runs are in, with every job skipped (a skipped job takes no runner): that run ends the others and is over.

What each workflow needs (this file checks it, and --update writes it):
  on pull_request:
    - `types` with closed beside the three usual ones;
    - the group by the pull request's number: when one has MERGED, github.ref is the branch it went into, so by github.ref the
      closing run would enter main's group, leave the pull request's runs alone and drop main's waiting one;
    - cancel-in-progress true for a pull_request event (github.ref is refs/heads/main there too).
  on push to any branch, and not on pull_request:
    - pull_request with types [closed] only and the push's own paths; the group names the closed pull request's branch as its
      pushes do (never main or kryptonite, never a fork's branch, which may have the same name).
  both: every job's `if` begins with GATE.
A workflow on both events with pushes to any branch stops its pull_request runs so; its push runs, and those of a workflow kept to
certain branches, are left to pr-closed-cancel.yml, which stays for them.

  closedruns.py [DIR]            check (exit 1 and what is missing)
  closedruns.py --update [DIR]   write it (then read the diff)"""
import glob, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
WF = next((p for p in (os.path.join(HERE, '..', '..', '.github', 'workflows'), os.path.join(HERE, '..', '.github', 'workflows')) if os.path.isdir(p)), '')   # (the Library keeps a copy in tools/)
GATE = "github.event.action != 'closed'"
TYPES = ['opened', 'synchronize', 'reopened', 'closed']
OWN = {'pr-closed-cancel.yml', 'pr-replaced-cancel.yml'}   # (they act on pull requests; they are not checks of one)
REF = 'github.ref'
PRREF = 'github.event.pull_request.number || github.ref'
BRREF = ("github.event.pull_request.head.repo.full_name == github.repository && github.head_ref != 'main' && github.head_ref != 'kryptonite' "
         "&& format('refs/heads/{0}', github.head_ref) || github.event.pull_request.number || github.ref")
NOTMAIN = "github.ref != 'refs/heads/main'"
CANCEL = "${{ github.event_name == 'pull_request' || github.ref != 'refs/heads/main' }}"


def load(text):
    import yaml
    d = yaml.safe_load(text) or {}
    on = d.get(True, d.get('on'))
    on = {on: None} if isinstance(on, str) else {k: None for k in on} if isinstance(on, list) else on or {}
    return d, on


def kind(name, on):
    """'pr', 'push' (any branch, no pull_request of its own) or '' (nothing to do)"""
    if name in OWN:
        return ''
    pr = on.get('pull_request') or {}
    if 'pull_request' in on and pr.get('types') != ['closed']:
        return 'pr'
    if 'push' in on and not any(k in (on['push'] or {}) for k in ('branches', 'branches-ignore', 'tags')):
        return 'push'
    return ''


def problems(name, text):
    d, on = load(text)
    k = kind(name, on)
    if not k:
        return []
    out, pr = [], on.get('pull_request') or {}
    if k == 'pr' and 'closed' not in (pr.get('types') or []):
        out.append('pull_request: types without closed')
    if k == 'push' and (pr.get('types') != ['closed'] or pr.get('paths') != (on['push'] or {}).get('paths')):
        out.append("no pull_request: types [closed] with the push's paths")
    c = d.get('concurrency')
    c = c if isinstance(c, dict) else {}
    if (PRREF if k == 'pr' else BRREF) not in str(c.get('group')):
        out.append('the concurrency group')
    if c.get('cancel-in-progress') not in (True, CANCEL):
        out.append('cancel-in-progress')
    out += [f'job {j}: its if does not begin with the gate' for j, v in (d.get('jobs') or {}).items()
            if not re.sub(r'^\$\{\{\s*', '', str(v.get('if', ''))).startswith(GATE)]
    return out


def update(name, text):
    if not problems(name, text):
        return text
    d, on = load(text)
    k = kind(name, on)
    want = PRREF if k == 'pr' else BRREF
    if k == 'pr' and not (on['pull_request'] or {}).get('types'):
        text, n = re.subn(r'^(  pull_request:)[ ]*(#.*)?$', lambda m: m[1] + (' ' + m[2] if m[2] else '') + '\n    types: [' + ', '.join(TYPES) + ']', text, count=1, flags=re.M)
        if n != 1:
            raise SystemExit(f'{name}: its pull_request is written in a way this does not know')
    if k == 'push' and 'pull_request' not in on:
        m = re.search(r'^  push:[^\n]*\n((?:    .*\n|  *#.*\n)*)', text, re.M)
        body = m and m[1] or ''
        if (on['push'] or {}).get('paths'):
            body2, n = re.subn(r'^    paths:', '    paths: &pushpaths', body, count=1, flags=re.M)
            if n != 1:
                raise SystemExit(f'{name}: its push paths are written in a way this does not know')
            text = text[:m.start(1)] + body2 + '  pull_request:   # (its runs stop when it closes: iso/systools/closedruns.py)\n    types: [closed]\n    paths: *pushpaths\n' + text[m.end(1):]
        else:
            text = text[:m.end()] + '  pull_request:   # (its runs stop when it closes: iso/systools/closedruns.py)\n    types: [closed]\n' + text[m.end():]
    if want not in str((d.get('concurrency') or {}).get('group') if isinstance(d.get('concurrency'), dict) else ''):
        if d.get('concurrency') is None:
            text = re.sub(r'^jobs:', 'concurrency:\n  group: ${{ github.workflow }}-${{ ' + want + ' }}\n  cancel-in-progress: ' + CANCEL + '\njobs:', text, count=1, flags=re.M)
        else:
            text, n = re.subn(r'^(  group: .*)\$\{\{ github\.ref \}\}', lambda m: m[1] + '${{ ' + want + ' }}', text, count=1, flags=re.M)
            if n != 1:
                raise SystemExit(f'{name}: its concurrency group is written in a way this does not know')
    text = re.sub(r'^(  cancel-in-progress: )\$\{\{ (?:' + re.escape(NOTMAIN) + r"|github\.event_name == 'pull_request') \}\}", lambda m: m[1] + CANCEL, text, count=1, flags=re.M)
    head, jobs = re.split(r'(?<=\njobs:)', text, maxsplit=1)
    for j, v in d['jobs'].items():
        old = str(v.get('if', ''))
        if re.sub(r'^\$\{\{\s*', '', old).startswith(GATE):
            continue
        a = re.search(r'^  ' + re.escape(j) + r':[^\n]*\n', jobs, re.M)
        z = re.search(r'^  [\w-]+:', jobs[a.end():], re.M)
        end = a.end() + z.start() if z else len(jobs)
        part = jobs[a.end():end]
        if 'if' in v:
            inner = re.sub(r'^\$\{\{\s*(.*?)\s*\}\}$', r'\1', old.strip(), flags=re.S)
            part, n = re.subn(r'^    if:.*\n(?:      +.*\n)*', lambda _: f'    if: {GATE} && ({" ".join(inner.split())})\n', part, count=1, flags=re.M)
            if n != 1:
                raise SystemExit(f'{name}: job {j}: its if is written in a way this does not know')
        else:
            part = f'    if: {GATE}\n' + part
        jobs = jobs[:a.end()] + part + jobs[end:]
    text = head + jobs
    if problems(name, text):
        raise SystemExit(f'{name}: still {problems(name, text)}')
    return text


def main(a):
    up = '--update' in a
    a = [x for x in a if x != '--update']
    bad = n = 0
    for p in sorted(glob.glob(os.path.join(a[0] if a else WF, '*.y*ml'))):
        name = os.path.basename(p)
        with open(p) as f:
            t = f.read()
        if up:
            u = update(name, t)
            if u != t:
                n += 1
                with open(p, 'w') as f:
                    f.write(u)
            t = u
        for x in problems(name, t):
            bad += 1
            print(f'{name}: {x}')
    if up:
        print(f'{n} workflow(s) changed')
    print('closedruns: ' + ('ok' if not bad else f'{bad} missing (python3 iso/systools/closedruns.py --update)'))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
