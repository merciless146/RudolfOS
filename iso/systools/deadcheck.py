#!/usr/bin/env python3
"""deadcheck.py: nothing unused gets into a release (1.4.4). Run by ci_release.sh before anything is built, and as a
host test. Exits 1 and names what it found:
  - a top-level function (or arrow function) in desktop/*.js that nothing else in desktop/ names (its own module, another
    one, build19.py's patches or the base page base_v24.html);
  - a C program in sys/ with an unused static function (gcc -Wunused-function);
  - a C program in sys/ that ci_release.sh does not build, or a file they include that is not in its list of what rebuilds the base layer (1.6.5);
  - build output committed into sys/root (such as Chromium's _metadata cache of an extension);
  - a program listed in systools/base-remove.txt that mkrootfs.sh still copies;
  - a script from another site in the desktop's page or an app window (noremote.py, 1.6.2).
GPL-2.0-or-later."""
import glob, os, re, subprocess, sys

ISO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOP = os.path.dirname(ISO)
DESK = os.path.join(TOP, 'desktop')
bad = []

# ---- desktop functions
texts = {}
for f in sorted(glob.glob(os.path.join(DESK, '*.js')) + [os.path.join(DESK, 'build19.py'), os.path.join(DESK, 'base_v24.html')]):
    if os.path.exists(f):
        texts[f] = open(f, encoding='utf-8', errors='ignore').read()
alltext = '\n'.join(texts.values())
WORD = set('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_$')
def uses(n, stop=2):
    """how often n is named as itself: not part of a longer name, not a property of the same name (x.n), but ...n counts"""
    c, i = 0, alltext.find(n)
    while i >= 0 and c < stop:
        a, b = alltext[i - 1] if i else ' ', alltext[i + len(n)] if i + len(n) < len(alltext) else ' '
        if a not in WORD and b not in WORD and (a != '.' or alltext[max(0, i - 3):i] == '...'):
            c += 1
        i = alltext.find(n, i + 1)
    return c
for f, s in texts.items():
    if not f.endswith('.js'):
        continue
    names = set(re.findall(r'^(?:async\s+)?function\s+(\w+)\s*\(', s, re.M))
    names |= set(re.findall(r'^(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>', s, re.M))
    for n in sorted(names):
        if uses(n) <= 1:
            bad.append(f'desktop/{os.path.basename(f)}: {n} is defined but never used')

# ---- every C program of sys/ is built by the release (ci_release.sh asks the same, but only half an hour into a build: a beta failed on it, 2027-01-02)
rel = open(os.path.join(ISO, 'systools', 'ci_release.sh'), encoding='utf-8').read()
for c in sorted(os.path.basename(x) for x in glob.glob(os.path.join(ISO, 'sys', '*.c'))):
    if not re.search(r'gcc[^#\n]*sys/' + re.escape(c) + r'\b', rel):
        bad.append(f'sys/{c} is not built by systools/ci_release.sh: add it there (base programs), so that an update carries it')
for c in sorted(os.path.basename(x) for e in ('inc', 'h') for x in glob.glob(os.path.join(ISO, 'sys', '*.' + e))):
    if not re.search(r'sys/' + re.escape(c) + r'(?![\w.])', rel):
        bad.append(f'sys/{c} is not in BSRC of systools/ci_release.sh: add it there, or a change to it alone would rebuild nothing and reach no computer')

# ---- C programs
gio = subprocess.run(['pkg-config', '--cflags', 'gio-2.0', 'gio-unix-2.0'], capture_output=True, text=True).stdout.split()
for c in sorted(glob.glob(os.path.join(ISO, 'sys', '*.c'))):
    r = subprocess.run(['gcc', '-c', '-o', '/dev/null', '-Wunused-function'] + gio + [c], capture_output=True, text=True)   # (-fsyntax-only does not report these)
    for line in r.stderr.splitlines():
        if 'defined but not used' in line:
            bad.append('sys/' + line.split('/sys/', 1)[-1])

# ---- build output committed into sys/root (Chromium's extension cache, Python caches, editor files)
GEN = re.compile(r'(^|/)(_metadata|__pycache__)/|\.pyc$|~$|\.swp$|(^|/)\.DS_Store$')
r = subprocess.run(['git', '-C', TOP, 'ls-files', 'iso/sys/root'], capture_output=True, text=True)
for f in r.stdout.split():
    if GEN.search(f):
        bad.append(f'{f}: build output committed into sys/root (it is made where it is used)')

# ---- removed programs still copied by full builds
rm = [l.strip() for l in open(os.path.join(ISO, 'systools', 'base-remove.txt')) if l.strip() and not l.startswith('#')]
mk = open(os.path.join(ISO, 'mkrootfs.sh')).read()
for p in rm:
    if p.startswith('usr/bin/') and re.search(r'(?<![\w.-])' + re.escape(os.path.basename(p)) + r'(?![\w.-])', mk):
        bad.append(f'mkrootfs.sh still copies {p}, which base-remove.txt removes')

# ---- 1.5.9 (plan 15.2): every place the page makes HTML from data is one that was reviewed (htmlsinks.py)
import subprocess as _sp
_h = _sp.run([sys.executable, os.path.join(ISO, 'systools', 'htmlsinks.py')], capture_output=True, text=True)
if _h.returncode: bad.extend(l for l in _h.stdout.splitlines() if 'review the new ones' in l)

# ---- 1.6.2 (docs/plan-1.6.2.md Part 14): no script from another site in the desktop's page or an app window (noremote.py)
_r = _sp.run([sys.executable, os.path.join(ISO, 'systools', 'noremote.py')], capture_output=True, text=True)
if _r.returncode: bad.extend('noremote: ' + l for l in _r.stdout.splitlines() if not l.startswith('noremote:'))

# ---- 1.6.2: every workflow file without a key given twice (GitHub runs nothing of such a workflow: wfkeys.py)
_w = _sp.run([sys.executable, os.path.join(ISO, 'systools', 'wfkeys.py')], capture_output=True, text=True)
if _w.returncode: bad.extend(l for l in _w.stdout.splitlines() if not l.startswith('wfkeys: FAILED'))

# ---- 1.6.3 Part 0: the release key list is one the tools read (keyswitch.py --check): one to four public keys (as
# mkuki.py puts them in recovery.efi), no key twice, and at least one of the two official release keys -- a list without
# one makes every computer refuse this tree's releases
_s = _sp.run([sys.executable, os.path.join(ISO, 'systools', 'keyswitch.py'), '--check'], capture_output=True, text=True)
if _s.returncode: bad.extend(l for l in _s.stdout.splitlines() if not l.startswith('keyswitch: FAILED'))

# ---- 1.6.2: every listener the sources start is in the list of listeners (listeners59_t.sh, as the release build runs it;
# rudolf-shares' finding stopped the release build of 2026-11-23 although every pull request's own checks passed)
_l = _sp.run(['sh', os.path.join(ISO, 'qt', 'host', 'listeners59_t.sh')], capture_output=True, text=True, cwd=ISO)
if _l.returncode: bad.extend('listeners: ' + l for l in _l.stdout.splitlines() if l.startswith('FAIL'))

for b in bad:
    print('deadcheck:', b)
print(f'deadcheck: {"FAILED" if bad else "ok"} ({len(bad)} found)')
sys.exit(1 if bad else 0)
