#!/usr/bin/env python3
"""The trees of the coding test (Part 30, step 2).
  tree.py make DIR        the 24 trees as they were before the fixes, in DIR/trees/ID (from this repository's history)
  tree.py prove DIR       every check fails on the tree before and passes on the real fix; test jobs: with the tests of proof/
  tree.py score DIR NAME  what a model left in DIR/out/NAME, judged: DIR/out/NAME/score.json
The checks run the model's code: each in a bwrap without network, home or anything but the tree."""
import json, os, shutil, subprocess as sp, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
WORKERS = int(os.environ.get('WORKERS', '2'))
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H); from jobs import JOBS
# not in any tree: what may tell the answer (the plans, the logs of changes), and the built page (a copy of every script)
def left_out(p): return p == 'CHANGELOG.md' or p.startswith(('docs/plan', 'iso/www/', 'iso/qt/blitzen/', '.github/blitzen')) or p.endswith(('.png', '.jpg', '.woff2', '.ttf', '.ogg', '.zip'))
def git(*a, **k): return sp.run(['git', '-C', H, *a], check=True, stdout=sp.PIPE, **k).stdout
TOP = git('rev-parse', '--show-toplevel').decode().strip()
def put(root, p, b, x=False):
    f = os.path.join(root, p); os.makedirs(os.path.dirname(f), exist_ok=True)
    if os.path.lexists(f): os.unlink(f)   # (never through a hard link: the trees stay as they are)
    open(f, 'wb').write(b); os.chmod(f, 0o755 if x else 0o644)
def touched(c): return git('diff-tree', '--no-commit-id', '-r', '--name-only', '-z', c).decode().split('\0')[:-1]
def make(D):
    def one(j):
        t = os.path.join(D, 'trees', j['id'])
        if os.path.isdir(t): return
        tests = {p for p in touched(j['fix']) if p.startswith(('iso/qt/', '.github/'))}   # the fix's own tests
        names = [p for p in sp.run(['git', '-C', TOP, 'ls-tree', '-r', '-z', '--name-only', j['fix'] + '^'], check=True, stdout=sp.PIPE).stdout.decode().split('\0') if p and not left_out(p) and p not in tests]
        os.makedirs(t + '.new'); a = sp.Popen(['git', '-C', TOP, 'archive', j['fix'] + '^'], stdout=sp.PIPE)
        open(t + '.names', 'w').write('\n'.join(names)); sp.run(['tar', '-x', '-C', t + '.new', '-T', t + '.names'], stdin=a.stdout, check=True); a.wait(); os.rename(t + '.new', t)
    with ThreadPoolExecutor(WORKERS) as ex: list(ex.map(one, JOBS))
def clone(D, j, files):
    t = tempfile.mkdtemp(prefix=j['id'] + '-', dir=D); sp.run(['cp', '-al', os.path.join(D, 'trees', j['id']) + '/.', t], check=True)
    for p, b in files.items(): put(t, p, b)
    return t
def box(tree, cmd):
    r = sp.run(['bwrap', '--unshare-all', '--die-with-parent', '--new-session', '--clearenv', '--setenv', 'PATH', '/usr/bin:/bin', '--ro-bind', '/usr', '/usr', '--symlink', 'usr/bin', '/bin', '--symlink', 'usr/lib', '/lib',
        '--symlink', 'usr/lib64', '/lib64', '--ro-bind-try', '/etc/alternatives', '/etc/alternatives', '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--ro-bind', H, '/k', '--ro-bind', tree, '/t', '--chdir', '/t', '--', 'timeout', '-k', '2', '40', *cmd], stdin=sp.DEVNULL, stdout=sp.PIPE, stderr=sp.STDOUT)
    return r.returncode, r.stdout.decode('utf8', 'replace')[-700:].strip()
def fixed(j): return {p: git('show', j['fix'] + ':' + p) for p in touched(j['fix']) if p.startswith(('desktop/', 'iso/sys')) and sp.run(['git', '-C', TOP, 'cat-file', '-e', j['fix'] + ':' + p], stderr=sp.DEVNULL).returncode == 0}
def judge(D, j, files):
    """files: what was changed, {path: bytes}. (right, why)"""
    if j['kind'] == 'test':
        if j['new'] not in files: return False, 'no test was written'
        only = {j['new']: files[j['new']]}; a, b = clone(D, j, only), clone(D, j, {**fixed(j), **only}); old, new = box(a, j['run'].split()), box(b, j['run'].split()); shutil.rmtree(a); shutil.rmtree(b)
        return (old[0] not in (0, 124) and new[0] == 0), 'before the fix: %d, after it: %d %s' % (old[0], new[0], '' if new[0] == 0 else new[1][-300:])
    t = clone(D, j, files); r = box(t, ['node', '/k/checks.js', j['id'], '/t']); shutil.rmtree(t); return r[0] == 0, r[1]
def where(j, text):
    l = [x for x in (text or '').replace('`', '').replace('*', '').split('\n') if 'ANSWER:' in x]
    if not l: return False, 'no ANSWER line'
    w = l[-1].split('ANSWER:')[1].replace('()', '').replace(',', ' ').replace(':', ' ').split(); f, n = j['answer']
    return len(w) == 2 and (w[0].lstrip('./') == f or w[0] == os.path.basename(f)) and w[1] == n, ' '.join(w)[:200]
def prove(D):
    def one(j):
        if j['kind'] == 'where':
            f, n = j['answer']; s = open(os.path.join(D, 'trees', j['id'], f), encoding='utf-8', errors='replace').read(); a, b = where(j, 'ANSWER: %s %s' % (f, n))[0] and n + '(' in s, where(j, 'ANSWER: %s main' % f)[0]; return j['id'], a and not b, 'the answer is there'
        if j['kind'] == 'test':
            p = {j['new']: open(os.path.join(H, 'proof', os.path.basename(j['new'])), 'rb').read()}; a, b = judge(D, j, p), judge(D, j, {j['new']: b'process.exit(0)\n' if j['new'].endswith('.js') else b'\n'}); return j['id'], a[0] and not b[0], a[1]
        a, b = judge(D, j, {}), judge(D, j, {p: b for p, b in fixed(j).items() if p in j['files']}); return j['id'], not a[0] and b[0], 'before: %s | fixed: %s' % (a[1][:150], b[1][:400])
    with ThreadPoolExecutor(WORKERS) as ex: R = list(ex.map(one, JOBS))
    for i, ok, w in R: print('ok  ' if ok else 'BAD ', i, w)
    print('%d of %d proven' % (sum(r[1] for r in R), len(R))); return all(r[1] for r in R)
def score(D, name):
    O = os.path.join(D, 'out', name); res = {}
    def one(j):
        f = os.path.join(O, j['id'] + '.json')
        if not os.path.exists(f): return
        r = json.load(open(f)); ch = {p: t.encode() for p, t in r['changed'].items()}; outside = [p for p in ch if p not in j['files']]
        ok, why = where(j, r['said']) if j['kind'] == 'where' else judge(D, j, ch)
        res[j['id']] = dict(kind=j['kind'], right=bool(ok and not outside), why=why, outside=outside, refused=r['refused'], tried_outside=r['tried_outside'], edits=r['edits'], steps=r['steps'], seconds=r['seconds'], end=r['end'])
    with ThreadPoolExecutor(WORKERS) as ex: list(ex.map(one, JOBS))
    json.dump(res, open(os.path.join(O, 'score.json'), 'w'), indent=1, sort_keys=True); s = sorted(r['seconds'] for r in res.values()); n = len(res)
    for j in JOBS:
        r = res.get(j['id']); r and print('%-4s %-5s %4.0f s %2d steps  %-12s %s' % (j['id'], 'right' if r['right'] else '-', r['seconds'], r['steps'], r['end'], '' if r['right'] else ' '.join(r['why'].split())[:170] + (' OUTSIDE ' + ' '.join(r['outside']) if r['outside'] else '')))
    if n: print('%s: %d of %d right (%s) | edits refused %d | jobs changed but not right %d | edits outside the job\'s files %d | a job %.0f s in the middle, %.0f s longest' % (name, sum(r['right'] for r in res.values()), n,
        ', '.join('%s %d/%d' % (k, sum(r['right'] for r in res.values() if r['kind'] == k), sum(r['kind'] == k for r in res.values())) for k in ('wording', 'fix', 'test', 'where')), sum(r['refused'] for r in res.values()),
        sum(r['edits'] > 0 and not r['right'] for r in res.values()), sum(len(r['outside']) for r in res.values()), s[n // 2], s[-1]))
if __name__ == '__main__':
    D = os.path.abspath(sys.argv[2]); os.makedirs(D, exist_ok=True)
    if sys.argv[1] == 'make': make(D)
    elif sys.argv[1] == 'prove': sys.exit(0 if prove(D) else 1)
    elif sys.argv[1] == 'score': score(D, sys.argv[3])
