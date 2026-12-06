#!/usr/bin/env python3
"""prqueue.py: the queue of open pull requests, one merge order, and bringing each one up to date with main
(the owner, 2026-12-06).

    python3 iso/systools/prqueue.py plan          every open PR, its state, and the MERGE ORDER
    python3 iso/systools/prqueue.py fix 1067 1068 bring these up to date with main, resolving the known conflicts
    python3 iso/systools/prqueue.py fix --all     every open PR whose base is main, in merge order

The order (the brief's rules, in this order):
  a. a PR that changes no shared file comes first: it cannot conflict with anything;
  b. then a PR another depends on (its head is an ancestor of the other's, or the other's body says "merge #N
     first") before the one that depends on it;
  c. then by importance: a fix for a failing check of main, or a PR the HANDOFF says the beta waits for, before
     plans and docs; within that, oldest first.
A draft, a PR with failing checks, or one marked "needs Claude's review" that has no Claude review comment yet is
listed apart -- "not ready" -- and never in the order. Every PR that touches a shared file says which earlier one
it will need fixing after.

fix merges origin/main into each PR's head -- never a rebase, never a force-push -- and resolves only these
conflicts:
  - CHANGELOG.md: both sides kept, under the version in progress, below its Summary: line (never under a released
    version); and on any merge that changes it -- a clean one as much as a conflict -- one entry per opening **title**
    under that version, or -- for an entry with no bold title at all -- one per exact text: one of them stays and the
    duplicate is dropped (a copy branch re-adding a line must not double it);
  - the page: iso/www/index.html and iso/www/a/* (a rename/rename too) take main's, then are rebuilt;
  - the generated lists (desktop/settings-disp.json, desktop/settings-index.json, iso/systools/htmlsinks.json,
    iso/sys/rudolfd-confine-pure.h, iso/sys/rudolfd-winapi.h): main's, then regenerated.
Any other conflict (code, tests, docs other than CHANGELOG) stops that PR: the merge is aborted and the conflicting
files and hunks are reported. A code conflict is never guessed.

Where the merge goes:
  - Freebuff's own PR (the body's last line is Freebuff's): pushed to its own branch;
  - anyone else's (Claude's, the owner's, another agent's): never pushed to. A copy branch <branch>-b (or -c, ...)
    takes it, a replacement PR is opened ("<title> (copy, up to date with main)"), and the original gets a comment
    "Replaced by #M: ...".
A rejected push means someone else pushed: the tool says so and never forces.

It never merges, closes or approves a PR -- the owner does. GPL-2.0-or-later.
"""
import argparse, datetime, json, os, re, shutil, subprocess, sys, tempfile

SLUG = os.environ.get('PRQUEUE_SLUG', 'merciless146/RudolfOS')
VERBOSE = False

# the files every PR touches: a PR with one of these is in the second group, and needs fixing after another
SHARED = ('CHANGELOG.md',
          'desktop/settings-disp.json', 'desktop/settings-index.json',
          'iso/systools/htmlsinks.json',
          'iso/sys/rudolfd-confine-pure.h', 'iso/sys/rudolfd-winapi.h')
PAGE_PREFIX = 'iso/www/'
PAGE = re.compile(r'^iso/www/(index\.html|a/[^/]+\.html)$')
GENERATED = SHARED[1:]

BAD = ('failure', 'timed_out', 'action_required', 'startup_failure')
FIX_WORDS = re.compile(r'\b(fix|fixes|fixed|repair|repairs|repaired)\b', re.I)
CHECK_WORDS = re.compile(r'\b(check|checks|failing|red|failure|failures|workflow)\b', re.I)
DOCS_TITLE = re.compile(r'^\s*(plan|plans|docs?|documentation|handoff|changelog|brief)\b', re.I)
FIRST_RE = re.compile(r'merge\s+#(\d+)\s+first', re.I)
NEEDS_REVIEW = re.compile(r"needs\s+claude'?s?\s+review", re.I)
FREEBUFF = 'Freebuff'


class Fail(Exception):
    pass


def out(msg=''):
    print(msg, flush=True)


def note(msg):
    if VERBOSE:
        print(msg, flush=True)


# ---- processes -------------------------------------------------------------------------------------------------
def run(cmd, cwd=None, env=None, timeout=300):
    e = dict(os.environ)
    e.setdefault('GIT_EDITOR', 'true')
    if env:
        e.update(env)
    try:
        return subprocess.run(cmd, cwd=cwd, env=e, capture_output=True, text=True, timeout=timeout)
    except FileNotFoundError:
        raise Fail('%s: not found on PATH' % cmd[0])
    except subprocess.TimeoutExpired:
        raise Fail('%s: no answer in %d s' % (' '.join(cmd[:3]), timeout))


def git(repo, *args, **kw):
    kw.pop('check', None)  # every caller reads returncode itself; run() has no such switch
    return run(['git', '-C', repo] + list(args), timeout=kw.pop('timeout', 300), **kw)


def gitq(repo, *args, **kw):
    r = git(repo, *args, **kw)
    if r.returncode != 0:
        raise Fail('git %s: %s' % (' '.join(args), (r.stderr or r.stdout).strip()[:400]))
    return r.stdout.strip()


def api(path, fields=None, body_file=None):
    cmd = ['gh', 'api', path]
    for k, v in (fields or []):
        cmd += ['-f', '%s=%s' % (k, v)]
    if body_file:
        cmd += ['-F', 'body=@%s' % body_file]
    r = run(cmd, timeout=180)
    if r.returncode != 0:
        raise Fail('gh api %s: %s' % (path, (r.stderr or r.stdout).strip()[:500]))
    text = r.stdout.strip()
    return json.loads(text) if text else None


# ---- the pull requests -----------------------------------------------------------------------------------------
def last_line(body):
    lines = [l.strip() for l in (body or '').splitlines() if l.strip()]
    return lines[-1] if lines else ''


def agent_of(pr):
    """the agent from the PR body's last line (the repository's rule), never from the author"""
    line = last_line(pr.get('body'))
    if FREEBUFF.lower() in line.lower():
        return 'Freebuff'
    if 'claude' in line.lower():
        return 'Claude Code'
    return 'other'


def prs_open():
    got = api('repos/%s/pulls?state=open&per_page=100' % SLUG)
    return got if isinstance(got, list) else []


def files_of(n):
    got = api('repos/%s/pulls/%d/files?per_page=100' % (SLUG, n))
    return [f.get('filename', '') for f in (got if isinstance(got, list) else [])]


def checks_of(sha):
    got = api('repos/%s/commits/%s/check-runs?per_page=100' % (SLUG, sha))
    return (got or {}).get('check_runs', [])


def handoff_text(repo):
    """the HANDOFF.md of the private devlink repository (main), or the fork's own; '' when neither is readable"""
    local = os.path.join(repo, 'HANDOFF.md')
    if os.path.exists(local):
        try:
            return open(local, encoding='utf-8', errors='ignore').read()
        except OSError:
            return ''
    if not os.environ.get('PRQUEUE_OFFLINE') and shutil.which('devlink'):
        tmp = tempfile.mkdtemp(prefix='prqueue-handoff-')
        try:
            r = run(['devlink', 'handoff', '--save', os.path.join(tmp, 'HANDOFF.md')], timeout=120)
            p = os.path.join(tmp, 'HANDOFF.md')
            if r.returncode == 0 and os.path.exists(p):
                return open(p, encoding='utf-8', errors='ignore').read()
        except Fail:
            pass
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
    return ''


def handoff_waits(text):
    """the PR numbers the HANDOFF says wait on the owner (a line naming #N and a merge or a wait)"""
    nums = set()
    for line in (text or '').splitlines():
        low = line.lower()
        if '#' not in line or not re.search(r'\b(waits?|waiting|merge|merges)\b', low):
            continue
        for n in re.findall(r'#(\d+)', line):
            nums.add(int(n))
    return nums


def fetch_main(repo):
    r = git(repo, 'fetch', '-q', 'origin', 'main', check=False)
    if r.returncode != 0:
        note('fetch origin main: ' + (r.stderr or '').strip()[:200])
        return False
    return True


def fetch_pr(repo, n):
    ref = 'refs/prqueue/%d' % n
    r = git(repo, 'fetch', '-q', 'origin', '+refs/pull/%d/head:%s' % (n, ref), check=False)
    if r.returncode != 0:
        return None
    return gitq(repo, 'rev-parse', ref)


def behind_count(repo, sha):
    r = git(repo, 'rev-list', '--count', '%s..origin/main' % sha, check=False)
    if r.returncode != 0:
        return None
    try:
        return int(r.stdout.strip())
    except ValueError:
        return None


def is_ancestor(repo, a, b):
    return git(repo, 'merge-base', '--is-ancestor', a, b, check=False).returncode == 0


def is_shared(path):
    """the files every PR touches, the page included (iso/www/index.html and iso/www/a/*.html)"""
    return path in SHARED or bool(PAGE.match(path))


def changes_shared(files):
    return any(is_shared(f) for f in files)


def tier_of(pr, files, waits):
    """c: a fix for a failing check of main, or a PR the HANDOFF says waits, before plans and docs"""
    text = (pr.get('title') or '') + '\n' + (pr.get('body') or '')[:4000]
    if pr['number'] in waits:
        return 0
    if FIX_WORDS.search(text) and CHECK_WORDS.search(text):
        return 0
    docs = bool(files) and not changes_shared(files) and all((f.startswith('docs/') or f.endswith('.md'))
                                                             for f in files)
    if docs or DOCS_TITLE.search(pr.get('title') or ''):
        return 2
    return 1


def needs_claude_review(pr):
    return bool(NEEDS_REVIEW.search(pr.get('body') or ''))


def has_claude_comment(n):
    for path in ('repos/%s/pulls/%d/reviews?per_page=100' % (SLUG, n),
                 'repos/%s/issues/%d/comments?per_page=100' % (SLUG, n)):
        try:
            got = api(path)
        except Fail:
            continue
        for c in (got if isinstance(got, list) else []):
            body = c.get('body') or ''
            who = (c.get('user') or {}).get('login') or ''
            if re.search(r'\bclaude\b', body, re.I) or 'claude' in who.lower():
                return True
    return False


def gather(repo, do_fetch=True):
    """every open PR with what the order needs: files, checks, behind main, dependencies"""
    if do_fetch:
        fetch_main(repo)
    prs = prs_open()
    info = []
    for pr in prs:
        n = pr['number']
        sha = pr['head']['sha']
        files = files_of(n)
        runs = checks_of(sha)
        head = fetch_pr(repo, n) if do_fetch else None
        d = {'number': n, 'title': pr.get('title') or '', 'body': pr.get('body') or '',
             'branch': pr['head']['ref'], 'base': pr['base']['ref'],
             'author': (pr.get('user') or {}).get('login') or '', 'draft': bool(pr.get('draft')),
             'mergeable': pr.get('mergeable_state') or 'unknown',
             'created': pr.get('created_at') or '', 'sha': sha, 'head': head or sha,
             'files': files, 'checks': runs,
             'behind': behind_count(repo, head or sha) if do_fetch else 0,
             'agent': agent_of(pr)}
        d['shared'] = changes_shared(files)
        d['bad'] = [r.get('name') for r in runs if r.get('status') == 'completed' and r.get('conclusion') in BAD]
        d['running'] = [r.get('name') for r in runs if r.get('status') != 'completed']
        d['passed'] = [r for r in runs if r.get('status') == 'completed' and r.get('conclusion') == 'success']
        d['cancelled'] = [r.get('name') for r in runs if r.get('conclusion') == 'cancelled']
        info.append(d)
    # dependencies among the base-main ones: the body's "merge #N first", and an ancestor's head
    main_prs = {d['number']: d for d in info if d['base'] == 'main'}
    for d in info:
        d['deps'] = set()
        for m in FIRST_RE.findall(d['body'] or ''):
            if int(m) in main_prs and int(m) != d['number']:
                d['deps'].add(int(m))
    ns = sorted(main_prs)
    for a in ns:
        for b in ns:
            if a == b or main_prs[a]['head'] == main_prs[b]['head']:
                continue  # the same head (a copy, or a fixture): neither is an ancestor of the other
            if is_ancestor(repo, main_prs[a]['head'], main_prs[b]['head']):
                main_prs[b]['deps'].add(a)
    waits = handoff_waits(handoff_text(repo))
    for d in info:
        d['tier'] = tier_of(d, d['files'], waits)
        d['waits'] = d['number'] in waits
    return info


def not_ready(d, unready_deps=()):
    why = []
    if d['draft']:
        why.append('draft')
    if d['bad']:
        why.append('checks failed: ' + ', '.join(sorted(d['bad'])))
    if needs_claude_review(d) and not has_claude_comment(d['number']):
        why.append("needs Claude's review (no review comment yet)")
    if d['base'] != 'main':
        why.append('base is %s, not main' % d['base'])
    if unready_deps:
        why.append('depends on ' + ', '.join('#%d' % n for n in sorted(unready_deps)) + ' (not ready)')
    return why


def unready_deps(d, info):
    """its dependencies that are themselves not ready: the PR waits for them and cannot be in the order"""
    bad = {x['number'] for x in info if not_ready(x)}
    return d['deps'] & bad


def order_of(info):
    """ready PRs, the rules' order: a (no shared file), b (a dependency first), c (importance, oldest first)"""
    ready = [d for d in info if not not_ready(d) and not unready_deps(d, info)]
    key = lambda d: (0 if not d['shared'] else 1, d['tier'], d['created'] or '', d['number'])
    left = sorted(ready, key=key)
    in_ready = {d['number'] for d in ready}
    ordered, placed = [], set()
    while left:
        for i, d in enumerate(left):
            if (d['deps'] & in_ready) <= placed:
                ordered.append(d)
                placed.add(d['number'])
                del left[i]
                break
        else:  # a cycle of "merge #N first" claims: the rules' own order decides, never a loop
            ordered.extend(left)
            break
    return ordered


def check_line(d):
    parts = []
    if d['passed']:
        parts.append('%d passed' % len(d['passed']))
    if d['bad']:
        parts.append('%d failed: %s' % (len(d['bad']), ', '.join(sorted(d['bad']))))
    if d['running']:
        parts.append('%d still running' % len(d['running']))
    if d['cancelled']:
        parts.append('%d cancelled' % len(d['cancelled']))
    return '; '.join(parts) if parts else 'unknown (no check runs)'


def print_plan(info):
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')
    out('# Open pull requests, base main -- %s' % stamp)
    if not info:
        out('(none)')
        return
    for d in sorted(info, key=lambda x: -x['number']):
        out('#%d  %s  by %s [%s]' % (d['number'], d['branch'], d['author'], d['agent']))
        out('      %s | checks: %s | behind main: %s commit%s' %
            (d['mergeable'], check_line(d), 'unknown' if d['behind'] is None else d['behind'],
             '' if d['behind'] == 1 else 's'))
        out('      files: %d%s' % (len(d['files']),
                                  (' (' + ', '.join(d['files'][:6]) + (', ...' if len(d['files']) > 6 else '') + ')')
                                  if d['files'] else ''))
        if d['shared']:
            out('      shared: ' + ', '.join(sorted(f for f in d['files'] if is_shared(f))))
        if d['deps']:
            out('      depends on: ' + ', '.join('#%d' % n for n in sorted(d['deps'])))
    ordered = order_of(info)
    out('')
    out('MERGE ORDER')
    if not ordered:
        out('  (nothing is ready to merge)')
    earlier_shared = []
    for i, d in enumerate(ordered, 1):
        out('  %d. #%d -- %s' % (i, d['number'], (d['title'] or d['branch'])[:110]))
        if d['shared']:
            if earlier_shared:
                out('     will need fixing after ' + ', '.join('#%d' % n for n in earlier_shared) + ' merges')
            earlier_shared.append(d['number'])
    rest = [(d, not_ready(d) + ([] if not unready_deps(d, info) or not_ready(d)
                                else ['depends on ' + ', '.join('#%d' % n for n in sorted(unready_deps(d, info)))
                                      + ' (not ready)'])) for d in info]
    rest = [(d, why) for d, why in rest if why]
    out('')
    out('NOT READY')
    if not rest:
        out('  (none)')
    for d, why in sorted(rest, key=lambda x: x[0]['number']):
        out('  #%d -- %s' % (d['number'], '; '.join(why)))


# ---- the conflicts fix resolves --------------------------------------------------------------------------------
def in_progress_heading(lines):
    for i, l in enumerate(lines):
        if l.startswith('## ') and re.search(r'\(in progress\)', l, re.I):
            return i
    return None


def summary_end(lines, head):
    """the line after the in-progress heading's Summary: block (where new lines go)"""
    i = head + 1
    seen = False
    while i < len(lines):
        l = lines[i]
        if l.lstrip().lower().startswith('summary:'):
            seen = True
        elif seen and not l.startswith('  '):
            return i
        elif not seen and l.startswith('## '):
            return i
        i += 1
    return i


LABEL = re.compile(r'^[A-Za-z][^*:]{0,60}: ')  # "Fixed: ", "New (first part): ", "Security: "


def entry_title(line):
    """an entry's opening title: the **...** its text starts with, after an optional "Fixed: "/"New: " label,
    lowercased; a bold word further into the sentence is not a title, and an entry with none is never dropped (two
    entries that cannot be told apart must not be)"""
    if not line.startswith('- '):
        return None
    rest = line[2:]
    m = LABEL.match(rest)
    if m:
        rest = rest[m.end():]
    m = re.match(r'\*\*(.+?)\*\*', rest)
    return ' '.join(m.group(1).lower().split()) if m else None


def entry_span(lines, start, end):
    """the entry at start: its "- " line and the indented lines that belong to it (an entry wraps over several
    lines in this file, so a duplicate is dropped with all of them, never leaving a tail behind)"""
    j = start + 1
    while j < end and lines[j].strip() and (lines[j].startswith('  ') or lines[j].startswith('\t')):
        j += 1
    return j


def drop_duplicate_entries(lines):
    """one entry per opening **title** under the version in progress: of two with the same title, the fuller entry
    stays and the shorter is dropped whole; an entry with no bold title has no key but its own text, so one whose text
    is the same word for word (a copy branch re-adding it) is dropped too; (lines, dropped)"""
    head = in_progress_heading(lines)
    if head is None:
        return lines, 0
    end = len(lines)
    for i in range(head + 1, len(lines)):
        if lines[i].startswith('## '):
            end = i
            break
    kept, drop, dropped = {}, set(), 0
    i = head + 1
    while i < end:
        if not lines[i].startswith('- '):
            i += 1
            continue
        stop = entry_span(lines, i, end)
        t = entry_title(lines[i])
        # two entries with the same **title** are the same entry; one with no title can be told from another only by
        # its exact text, so a word-for-word re-add is dropped and a different entry is left alone
        key = ('title', t) if t is not None else ('text', ''.join(lines[i:stop]).rstrip('\n'))
        size = sum(len(l.strip()) for l in lines[i:stop])
        if key not in kept:
            kept[key] = (i, stop, size)
        elif size > kept[key][2]:
            drop.update(range(*kept[key][:2]))
            kept[key] = (i, stop, size)
            dropped += 1
        else:
            drop.update(range(i, stop))
            dropped += 1
        i = stop
    if not drop:
        return lines, 0
    return [l for k, l in enumerate(lines) if k not in drop], dropped


def dedupe_changelog(path):
    """one entry per opening title under the version in progress, on any merge that changes CHANGELOG: a clean merge
    doubles the same line as surely as a conflict does; (error, dropped)"""
    try:
        text = open(path, encoding='utf-8').read()
    except OSError as e:
        return 'cannot read %s: %s' % (path, e), 0
    lines, dropped = drop_duplicate_entries(text.splitlines(keepends=True))
    if dropped:
        open(path, 'w', encoding='utf-8').write(''.join(lines))
        out('%s: %d duplicate entr%s dropped (the same title, or the same text where there is no title)'
            % (path, dropped, 'y' if dropped == 1 else 'ies'))
    return None, dropped


def resolve_changelog(path):
    """both sides of every hunk, under the version in progress; refuse anything but added lines on both sides"""
    try:
        text = open(path, encoding='utf-8').read()
    except OSError as e:
        return 'cannot read %s: %s' % (path, e)
    if '<<<<<<<' not in text:
        return None
    lines = text.splitlines(keepends=True)
    head = in_progress_heading(lines)
    kept_out, moved = [], []
    i, hunks = 0, 0
    while i < len(lines):
        line = lines[i]
        if not line.startswith('<<<<<<<'):
            kept_out.append(line)
            i += 1
            continue
        hunks += 1
        ours, base, theirs = [], [], []
        i += 1
        while i < len(lines) and not lines[i].startswith('|||||||') and not lines[i].startswith('======='):
            ours.append(lines[i]); i += 1
        if i < len(lines) and lines[i].startswith('|||||||'):
            i += 1
            while i < len(lines) and not lines[i].startswith('======='):
                base.append(lines[i]); i += 1
        if i >= len(lines) or not lines[i].startswith('======='):
            return 'a conflict hunk in %s has no ======= line' % path
        i += 1
        while i < len(lines) and not lines[i].startswith('>>>>>>>'):
            theirs.append(lines[i]); i += 1
        if i >= len(lines):
            return 'a conflict hunk in %s has no >>>>>>> line' % path
        i += 1
        if any(b.strip() for b in base):
            return ('%s: a hunk is not only added lines on both sides (its common ancestor has content) -- '
                    'resolved by hand' % path)
        keep = []
        for l in ours + theirs:
            if l not in keep:
                keep.append(l)
        section = None
        for l in reversed(kept_out):
            if l.startswith('## '):
                section = l
                break
        if head is not None and section is not None and '(in progress)' not in section.lower():
            moved.extend(keep)
        elif head is None:
            return '%s: no "## <version> (in progress)" heading -- resolved by hand' % path
        else:
            kept_out.extend(keep)
    if moved:
        lines2 = kept_out
        h = in_progress_heading(lines2)
        at = summary_end(lines2, h)
        add = list(moved)
        if at > 0 and not lines2[at - 1].endswith('\n'):
            lines2[at - 1] += '\n'
        if at == 0 or not lines2[at - 1].strip() == '':
            add = ['\n'] + add
        if at < len(lines2) and lines2[at].strip():
            add = add + ['\n']
        lines2[at:at] = add
        kept_out = lines2
    text = ''.join(kept_out)
    if re.search(r'^(<<<<<<<|>>>>>>>|\|\|\|\|\|\|\|)', text, re.M):
        return '%s: a conflict marker is left after resolving' % path
    open(path, 'w', encoding='utf-8').write(text)
    note('%s: kept both sides of %d hunk%s' % (path, hunks, '' if hunks == 1 else 's'))
    return None


def take_main(repo, path):
    """main's version of path in the working tree and the index; a path main does not have is removed"""
    if git(repo, 'cat-file', '-e', 'origin/main:%s' % path, check=False).returncode == 0:
        r = git(repo, 'checkout', 'origin/main', '--', path, check=False)
        return r.returncode == 0
    git(repo, 'rm', '-f', '--ignore-unmatch', '--quiet', '--', path, check=False)
    full = os.path.join(repo, path)
    if os.path.exists(full):
        os.remove(full)
    return True


def regenerate(repo, what):
    """the generated files, from the generators the AGENTS.md names; (ok, message)"""
    wt = repo
    if what in ('settings', 'page'):
        node = shutil.which('node')
        if not node:
            return False, 'node is not on PATH (desktop/settings-*.json cannot be written)'
        r = run([node, 'iso/qt/shell2/setsearch59_t.js', '--write'], cwd=wt)
        if r.returncode != 0:
            return False, 'setsearch59_t.js --write failed: ' + (r.stderr or r.stdout).strip()[-500:]
        if not rebuild_page(wt):
            return False, 'the page could not be rebuilt'
    if what == 'htmlsinks':
        r = run([sys.executable, 'systools/htmlsinks.py', '--update'], cwd=os.path.join(wt, 'iso'))
        if r.returncode != 0:
            return False, 'htmlsinks.py --update failed: ' + (r.stderr or r.stdout).strip()[-500:]
    if what in ('confinepure', 'winapi'):
        script = 'confinepure.py' if what == 'confinepure' else 'winapi.py'
        r = run([sys.executable, 'iso/systools/' + script, '--update'], cwd=wt)
        if r.returncode != 0:
            return False, script + ' --update failed: ' + (r.stderr or r.stdout).strip()[-500:]
    return True, ''


def rebuild_page(repo):
    build = os.path.join(repo, 'desktop', 'build19.py')
    if not os.path.exists(build):
        return False
    r = run([sys.executable, 'build19.py', '../iso/www/index.html'], cwd=os.path.join(repo, 'desktop'))
    if r.returncode != 0:
        out('build19.py failed: ' + (r.stderr or r.stdout).strip()[-800:])
        return False
    return True


def worktree_for(repo, n, sha):
    base = os.path.join(tempfile.gettempdir(), 'prqueue-%d' % os.getpid())
    os.makedirs(base, exist_ok=True)
    wt = os.path.join(base, 'wt-%d' % n)
    if os.path.exists(wt):
        git(repo, 'worktree', 'remove', '--force', wt, check=False)
        shutil.rmtree(wt, ignore_errors=True)
    git(repo, 'worktree', 'prune', check=False)
    r = git(repo, 'worktree', 'add', '--detach', wt, sha, check=False)
    if r.returncode != 0:
        raise Fail('git worktree add for #%d failed: %s' % (n, (r.stderr or r.stdout).strip()[:300]))
    return wt


def drop_worktree(repo, wt):
    git(repo, 'worktree', 'remove', '--force', wt, check=False)
    shutil.rmtree(wt, ignore_errors=True)


def free_copy_branch(repo, branch, sha):
    """<branch>-b, or -c ... if taken -- the same copy reused when it already holds this merge"""
    existing = git(repo, 'ls-remote', '--heads', 'origin', check=False).stdout
    heads = {}
    for line in existing.splitlines():
        p = line.split()
        if len(p) == 2 and p[1].startswith('refs/heads/%s-' % branch):
            heads[p[1][len('refs/heads/'):]] = p[0]
    for suffix in 'bcdefghijklmnopqrstuvwxyz':
        name = '%s-%s' % (branch, suffix)
        if name not in heads:
            return name
        if heads[name] == sha:
            return name
    raise Fail('no free copy branch for %s (%s-b..-z are taken)' % (branch, branch))


def copy_body(pr, path):
    body = ('\u2747\ufe0f Approval/merge only.\n\n'
            'A copy of #%d with main merged in (what was resolved). Close #%d unmerged when this one is merged.\n\n'
            '%s\n\n\U0001f916 Generated with [Freebuff](https://freebuff.com)\n'
            % (pr['number'], pr['number'], (pr['body'] or '').rstrip()))
    open(path, 'w', encoding='utf-8').write(body)


def fix_one(repo, d):
    """merge origin/main into one PR: (state, detail)"""
    n, branch = d['number'], d['branch']
    out('')
    out('#%d  %s  [%s]' % (n, branch, d['agent']))
    sha = fetch_pr(repo, n) or d['sha']
    if d['base'] != 'main':
        return 'skipped', 'base is %s, not main' % d['base']
    wt = worktree_for(repo, n, sha)
    try:
        # --no-commit: a merge with no conflict is committed by itself otherwise, and then MERGE_HEAD is gone -- it
        # could not be told from "already up to date", and no line of it could be dropped before the commit
        r = git(wt, '-c', 'merge.conflictStyle=diff3', 'merge', '--no-ff', '--no-commit', 'origin/main', check=False)
        conflicted = git(wt, 'diff', '--name-only', '--diff-filter=U', check=False).stdout.split()
        if r.returncode == 0 and not conflicted:
            if git(wt, 'rev-parse', '-q', '--verify', 'MERGE_HEAD', check=False).returncode != 0:
                return 'current', 'already up to date with main'
        if r.returncode != 0 and not conflicted:
            git(wt, 'merge', '--abort', check=False)
            return 'failed', 'the merge failed: ' + (r.stderr or r.stdout).strip()[-500:]
        changelog, page, gen = [], [], []
        if conflicted:
            changelog = [p for p in conflicted if p == 'CHANGELOG.md']
            page = [p for p in conflicted if PAGE.match(p)]
            gen = [p for p in conflicted if p in GENERATED]
            other = [p for p in conflicted if p not in changelog + page + gen]
            if other:
                hunks = git(wt, 'diff', '--diff-filter=U', check=False).stdout
                git(wt, 'merge', '--abort', check=False)
                shown = [l for l in hunks.splitlines() if l.startswith(('<<<<<<<', '=======', '>>>>>>>'))
                         or l.startswith(('+++', '---', '@@'))]
                return 'refused', ('conflicting files: %s -- the merge is aborted, never guessed\n%s'
                                   % (', '.join(other), '\n'.join(shown[:40])))
            for p in changelog:
                err = resolve_changelog(os.path.join(wt, p))
                if err:
                    git(wt, 'merge', '--abort', check=False)
                    return 'refused', err
                git(wt, 'add', '--', p)
        # one entry per opening title, whichever way the merge went -- a clean merge doubles a line as surely as a
        # conflict -- and before the page is rebuilt from the file, or the page would keep the dropped line
        merged = git(wt, 'diff', '--cached', '--name-only', check=False).stdout.split()
        dropped = 0
        if 'CHANGELOG.md' in merged:
            err, dropped = dedupe_changelog(os.path.join(wt, 'CHANGELOG.md'))
            if err:
                git(wt, 'merge', '--abort', check=False)
                return 'refused', err
            if dropped:
                git(wt, 'add', '--', 'CHANGELOG.md')
        if page:
            for p in page:
                take_main(wt, p)
            if not rebuild_page(wt):
                git(wt, 'merge', '--abort', check=False)
                return 'failed', 'the page could not be rebuilt (desktop/build19.py)'
            git(wt, 'add', '-A', 'iso/www')
        if gen:
            need = set()
            for p in gen:
                take_main(wt, p)
                if p.startswith('desktop/settings-'):
                    need.add('settings')
                elif p.endswith('htmlsinks.json'):
                    need.add('htmlsinks')
                elif 'confine-pure' in p:
                    need.add('confinepure')
                elif 'winapi' in p:
                    need.add('winapi')
            for what in ('settings', 'htmlsinks', 'confinepure', 'winapi'):
                if what in need:
                    ok, msg = regenerate(wt, what)
                    if not ok:
                        git(wt, 'merge', '--abort', check=False)
                        return 'failed', msg
            git(wt, 'add', '-A', 'desktop', 'iso/systools', 'iso/sys')
            if 'settings' in need:
                git(wt, 'add', '-A', 'iso/www')
        if 'CHANGELOG.md' in merged and not page and (changelog or dropped):
            if not rebuild_page(wt):
                git(wt, 'merge', '--abort', check=False)
                return 'failed', 'CHANGELOG changed but the page could not be rebuilt'
            git(wt, 'add', '-A', 'iso/www')
        changed = git(wt, 'diff', '--cached', '--name-only', check=False).stdout.split()
        if any(p.startswith('iso/sys/rudolfd') for p in changed):
            for what in ('confinepure', 'winapi'):
                ok, msg = regenerate(wt, what)
                if not ok:
                    git(wt, 'merge', '--abort', check=False)
                    return 'failed', msg
            git(wt, 'add', '-A', 'iso/sys')
        dead = run([sys.executable, 'iso/systools/deadcheck.py'], cwd=wt)
        if dead.returncode != 0:
            git(wt, 'merge', '--abort', check=False)
            return 'failed', 'deadcheck.py: ' + (dead.stdout or dead.stderr).strip()[-800:]
        if git(wt, 'cat-file', '-e', 'origin/main:iso/www/blitzen-docs.json', check=False).returncode == 0:
            git(wt, 'checkout', 'origin/main', '--', 'iso/www/blitzen-docs.json', check=False)
        marks = git(wt, 'grep', '-n', '-E', r'^(<<<<<<<|>>>>>>>|\|\|\|\|\|\|\|)', check=False)
        if marks.stdout.strip():
            git(wt, 'merge', '--abort', check=False)
            return 'failed', 'conflict markers are left:\n' + marks.stdout.strip()[:600]
        r = git(wt, 'commit', '--no-edit', check=False)
        if r.returncode != 0 and 'nothing to commit' not in (r.stdout + r.stderr):
            git(wt, 'merge', '--abort', check=False)
            return 'failed', 'the merge commit failed: ' + (r.stderr or r.stdout).strip()[-500:]
        parents = gitq(wt, 'rev-list', '--parents', '-n', '1', 'HEAD').split()
        if len(parents) != 3:
            return 'failed', 'the merge commit does not have two parents'
        new = gitq(wt, 'rev-parse', 'HEAD')
        # every desktop/*.js the merge itself changed must still parse
        inmerge = git(wt, 'diff', '--name-only', 'HEAD^1', 'HEAD', check=False).stdout.split()
        for p in [x for x in inmerge if x.startswith('desktop/') and x.endswith('.js')]:
            if not os.path.exists(os.path.join(wt, p)):
                continue
            r2 = run(['node', '--check', p], cwd=wt)
            if r2.returncode != 0:
                return 'failed', 'node --check %s: %s (not pushed)' % (p, (r2.stderr or r2.stdout).strip()[-400:])
        own = d['agent'] == 'Freebuff'
        target = branch if own else free_copy_branch(wt, branch, new)
        if not own:
            before = git(wt, 'ls-remote', '--heads', 'origin', 'refs/heads/%s' % target, check=False).stdout
            if before.split()[:1] == [new]:
                return 'copy', 'the copy %s already holds this merge (nothing pushed, no new PR)' % target
        push = git(wt, 'push', 'origin', 'HEAD:refs/heads/%s' % target, check=False)
        if push.returncode != 0:
            return 'failed', ('the push was rejected (someone else pushed): %s -- fetched and looked, never forced'
                              % (push.stderr or push.stdout).strip()[-400:])
        if own:
            return 'pushed', 'merge pushed to %s (%s)' % (target, new[:8])
        url, msg = open_copy_pr(d, target)
        comment_copy(d, url, msg)
        return 'copy', 'pushed to %s and opened %s' % (target, url or msg)
    finally:
        drop_worktree(repo, wt)


def open_copy_pr(d, target):
    tmp = tempfile.mkdtemp(prefix='prqueue-body-')
    try:
        body = os.path.join(tmp, 'body.md')
        copy_body(d, body)
        got = api('repos/%s/pulls' % SLUG,
                  fields=[('title', '%s (copy, up to date with main)' % (d['title'] or d['branch'])),
                          ('head', target), ('base', 'main')], body_file=body)
        num = (got or {}).get('number')
        url = (got or {}).get('html_url') or ('#%s' % num if num else '')
        return url, ('#%s' % num if num else '')
    except Fail as e:
        return '', str(e)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def comment_copy(d, url, num):
    if not num:
        return
    try:
        api('repos/%s/issues/%d/comments' % (SLUG, d['number']),
            fields=[('body', 'Replaced by %s: %s\n\n%s' % (num, url, 'main is merged in; close #%d unmerged when it is merged.'
                                                           % d['number']))])
    except Fail as e:
        out('the comment on #%d failed: %s' % (d['number'], e))


# ---- the commands ----------------------------------------------------------------------------------------------
def cmd_plan(repo, args):
    info = gather(repo)
    print_plan(info)


def cmd_fix(repo, args):
    info = gather(repo)
    by_num = {d['number']: d for d in info}
    if args.all:
        # every open PR with base main: the ready ones in merge order, then the rest (a red check does not stop
        # bringing a PR up to date; it only keeps it out of the order)
        ready = [d['number'] for d in order_of(info)]
        nums = ready + [d['number'] for d in sorted(info, key=lambda x: x['number'])
                        if d['base'] == 'main' and d['number'] not in ready]
        if not nums:
            out('no open PR has base main')
    else:
        nums = []
        for a in args.numbers:
            n = int(a.lstrip('#'))
            if n not in by_num:
                out('#%d is not an open PR with base main' % n)
                continue
            nums.append(n)
    results = []
    for n in nums:
        try:
            state, detail = fix_one(repo, by_num[n])
        except Fail as e:
            state, detail = 'failed', str(e)
        results.append((n, state, detail))
        out('  -> %s: %s' % (state, detail))
    out('')
    out('RESULTS')
    for n, state, detail in results:
        out('  #%d: %s -- %s' % (n, state, detail.splitlines()[0][:200]))
    out('')
    out('MERGE ORDER (now)')
    try:
        after = gather(repo, do_fetch=False)
        copies = {}
        for n, state, detail in results:
            m = re.search(r'opened #(\d+)', detail)
            if m:
                copies[n] = int(m.group(1))
        for i, d in enumerate(order_of(after), 1):
            tag = ('  (copy #%d)' % copies[d['number']]) if d['number'] in copies else ''
            out('  %d. #%d -- %s%s' % (i, d['number'], (d['title'] or d['branch'])[:110], tag))
        closers = [n for n, s, _ in results if s == 'copy']
        out('')
        out('CLOSE UNMERGED (their copies merged): ' + (', '.join('#%d' % n for n in closers) if closers else '(none)'))
    except Fail as e:
        out('the order could not be re-read: %s' % e)


def main(argv):
    global VERBOSE
    p = argparse.ArgumentParser(prog='prqueue.py', description=__doc__.splitlines()[0])
    p.add_argument('--repo', default=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
                   help='the git checkout to work in (default: this repository)')
    p.add_argument('-v', '--verbose', action='store_true')
    sub = p.add_subparsers(dest='cmd', required=True)
    sub.add_parser('plan', help='read-only: every open PR and the merge order')
    fx = sub.add_parser('fix', help='merge main into the named PRs (or --all)')
    fx.add_argument('numbers', nargs='*', help='PR numbers')
    fx.add_argument('--all', action='store_true', help='every ready open PR whose base is main, in merge order')
    args = p.parse_args(argv)
    VERBOSE = args.verbose
    repo = args.repo
    if git(repo, 'rev-parse', '--git-dir', check=False).returncode != 0:
        raise Fail('%s is not a git checkout' % repo)
    if args.cmd == 'plan':
        cmd_plan(repo, args)
    else:
        if not args.all and not args.numbers:
            raise Fail('fix needs PR numbers or --all')
        cmd_fix(repo, args)
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main(sys.argv[1:]))
    except Fail as e:
        print('prqueue: %s' % e, file=sys.stderr)
        sys.exit(1)
