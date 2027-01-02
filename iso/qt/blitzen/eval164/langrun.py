#!/usr/bin/env python3
"""1.6.5 (docs/plan-1.6.5.md, Part 23, item 1): how well Blitzen writes each language: its programs built, run and judged.
  langrun.py run LANG                 a program on stdin, answered as rudolfd's ai/run answers: {ok, code, timeout, out}
  langrun.py try LANG TASK            Blitzen's whole answer on stdin: its program taken out and run: {found, code, timeout, out, right, why}
  langrun.py cases LANG [k/n]         the tasks as cases for run.js (every n-th from the k-th)
  langrun.py score LANG RESULTS.json OUT.json     run.js's results judged: right at the first answer, right after at most two mends
  langrun.py table OUT.json...        the table of every language
  langrun.py selftest LANG...         each task's right answer passes, its wrong one and no answer fail, and the walls hold
What is right: a program that builds, ends without an error and prints exactly what was asked (spaces at the ends of lines and empty
lines at the end aside); a page with no error in the console and the asked elements there.
Where it runs: bubblewrap, no network (a network of its own with nothing in it), its own folder the only one it can write and no
folder of the runner's to read but the compilers, no right to more, and a time limit: 10 s as rudolfd's ai/run, after at most 30 s to
build C++ and 60 s Rust (70 s in all for Blood, which builds and starts in one step). The compilers: $RUST_DIR, $BLOOD_DIR (langtools.sh), g++ and python3 the machine's own; $CHROME with
$CHROME_DIR (its folder, when that is not the one the program is in), $NODE_PATH.
GPL-2.0-or-later."""
import json, os, re, resource, shutil, signal, subprocess, sys, tempfile
H = os.path.dirname(os.path.abspath(__file__)); BOX = os.path.join(H, '../../../www/lib/blzbox-page.html')
DOC = json.load(open(os.path.join(H, 'langs.json')))
RUST, BLOOD = os.environ.get('RUST_DIR', '/opt/rust'), os.environ.get('BLOOD_DIR', '/opt/blood')
FILES = {'python': 'main.py', 'cpp': 'main.cpp', 'rust': 'main.rs', 'blood': 'main.blood'}
BUILD = {'cpp': (30, ['g++', '-std=c++17', '-O1', '-Wall', '-o', 'prog', 'main.cpp']), 'rust': (60, [RUST + '/bin/rustc', '--edition', '2021', '-O', '-o', 'prog', 'main.rs'])}
RUN = {'python': ['python3', '-I', 'main.py'], 'cpp': ['./prog'], 'rust': ['./prog'], 'blood': ['sh', '-c', f'export PATH={BLOOD}:$PATH BLOOD_CPU=generic; blood run main.blood 2>err.txt; c=$?; [ $c = 0 ] || cat err.txt; exit $c']}   # (Blood builds and starts one file in one step: 70 s for both; what its compiler says is shown when it failed)
TAGS = {'python': ('python', 'py', 'python3'), 'cpp': ('cpp', 'c++', 'cc', 'cxx', 'hpp', 'c'), 'rust': ('rust', 'rs'), 'blood': ('blood',), 'html': ('html', 'htm')}
BLOCK = re.compile(r'```([\w+#.-]*)[^\n]*\n(.*?)(?:```|\Z)', re.S)

def tasks(lang):
    L = DOC['languages'][lang]
    return [dict(t, ask=L['ask'].format(t['ask'])) for t in DOC['pages' if lang == 'html' else 'programs']]
def task(lang, tid): return next(t for t in tasks(lang) if t['id'] == tid)
def program(lang, text):
    """the first block in the language asked for; else the first block with no language; else the first block"""
    bs = [(l.lower(), b) for l, b in BLOCK.findall(text or '') if b.strip()]
    for want in (lambda l: l in TAGS[lang], lambda l: l in ('', 'text', 'plaintext'), lambda l: True):
        for l, b in bs:
            if want(l): return b
    if lang == 'html' and not bs:   # (a page with no fence around it)
        m = re.search(r'<!doctype html.*|<html.*', text or '', re.S | re.I); return m.group(0) if m else None
    return None

def box(d, cmd, secs, extra=(), fsize=1 << 20, env=()):
    """cmd in the sandbox with the folder d as /w: (exit code, timed out, what it printed)"""
    a = ['bwrap', '--unshare-all', '--die-with-parent', '--new-session', '--cap-drop', 'ALL', '--clearenv', '--setenv', 'PATH', '/usr/local/bin:/usr/bin:/bin', '--setenv', 'HOME', '/w', '--setenv', 'LANG', 'C.UTF-8',
         '--ro-bind', '/usr', '/usr', '--symlink', 'usr/bin', '/bin', '--symlink', 'usr/lib', '/lib', '--symlink', 'usr/lib64', '/lib64', '--symlink', 'usr/sbin', '/sbin', '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp']
    for p in ('/etc/alternatives', '/etc/ld.so.cache', '/etc/fonts'): a += ['--ro-bind-try', p, p]
    for p in extra: a += ['--ro-bind', p, p]
    for k, v in env: a += ['--setenv', k, v]
    a += ['--bind', d, '/w', '--chdir', '/w', '--'] + cmd
    def lim():
        resource.setrlimit(resource.RLIMIT_FSIZE, (fsize, fsize)); resource.setrlimit(resource.RLIMIT_CORE, (0, 0)); resource.setrlimit(resource.RLIMIT_CPU, (secs * 4, secs * 4))
    with tempfile.TemporaryFile() as o:
        p = subprocess.Popen(a, stdin=subprocess.DEVNULL, stdout=o, stderr=subprocess.STDOUT, start_new_session=True, preexec_fn=lim); late = False
        try: p.wait(secs)
        except subprocess.TimeoutExpired:
            late = True; os.killpg(p.pid, signal.SIGKILL); p.wait()   # (bubblewrap's own children end with it: --die-with-parent, a process space of their own)
        o.seek(0); return (124 if late else p.returncode if p.returncode >= 0 else 128 - p.returncode), late, o.read(65536).decode('utf-8', 'replace')

def run(lang, code):
    d = tempfile.mkdtemp(prefix='blzlang.')
    try:
        open(os.path.join(d, FILES[lang]), 'w').write(code); extra = [x for x in ((RUST,) if lang == 'rust' else (BLOOD,) if lang == 'blood' else ())]; said = ''
        if lang in BUILD:
            secs, cmd = BUILD[lang]; c, late, said = box(d, cmd, secs, extra, 1 << 29)
            if c: return {'ok': True, 'code': c, 'timeout': late, 'out': said, 'stage': 'build'}
        c, late, out = box(d, RUN[lang], *((70, extra, 1 << 29) if lang == 'blood' else (10,)))
        return {'ok': True, 'code': c, 'timeout': late, 'out': said + out, 'stage': 'run', 'printed': out}   # (rudolfd's answer has the compiler's warnings before what it printed)
    finally: shutil.rmtree(d, ignore_errors=True)
def page(code, t):
    d = tempfile.mkdtemp(prefix='blzlang.')
    try:
        open(d + '/page.html', 'w').write(code); shutil.copy(BOX, d + '/box.html'); shutil.copy(H + '/langhtml.js', d + '/look.js'); json.dump({'need': t['need'], 'click': t.get('click')}, open(d + '/task.json', 'w'))
        ch = os.environ.get('CHROME', ''); nm = [x for x in os.environ.get('NODE_PATH', '').split(':') if x]; node = os.path.realpath(shutil.which('node'))
        extra = [os.path.realpath(x) for x in nm] + ([os.environ.get('CHROME_DIR') or os.path.dirname(os.path.realpath(ch))] if ch else []) + ([os.path.dirname(os.path.dirname(node))] if not node.startswith('/usr/') else [])
        c, late, out = box(d, [node, 'look.js', '/w'], 30, sorted(set(extra)), 1 << 28, [('NODE_PATH', ':'.join(os.path.realpath(x) for x in nm))] + ([('CHROME', ch if os.environ.get('CHROME_DIR') else os.path.realpath(ch))] if ch else []))
        if late: return {'ok': True, 'code': 124, 'timeout': True, 'out': '', 'missing': []}
        j = json.loads(out.strip().split('\n')[-1])
        if j.get('failed'): raise RuntimeError('the page could not be looked at: ' + j['failed'])
        return {'ok': True, 'code': 1 if j['errors'] else 0, 'timeout': False, 'out': '\n'.join(j['errors']), 'missing': j['missing']}
    finally: shutil.rmtree(d, ignore_errors=True)

def lines(s): return [l.rstrip() for l in s.replace('\r', '').rstrip().split('\n')]
def judge(lang, t, text):
    code = program(lang, text)
    if code is None: return {'found': False, 'code': 0, 'timeout': False, 'out': '', 'right': False, 'why': 'no program in the answer'}
    r = page(code, t) if lang == 'html' else run(lang, code); r['found'] = True
    if r['code']: r['right'] = False; r['why'] = ('took too long' if r['timeout'] else 'does not build' if r.get('stage') == 'build' else 'an error in the console' if lang == 'html' else 'ended with an error') + ': ' + ' '.join(r['out'].split())[:160]
    elif lang == 'html': r['right'] = not r['missing']; r['why'] = '; '.join(r['missing'])[:200]
    else: r['right'] = lines(r['printed']) == lines(t['out']); r['why'] = '' if r['right'] else 'printed: ' + ' / '.join(lines(r['printed']))[:160]
    return r

def score(lang, res, out):
    R = {r['id']: r for f in res for r in json.load(open(f))['results']}; S = {}
    for t in tasks(lang):
        r = R.get(t['id'])
        if r is None: continue
        alls = [a for a in r.get('all') or [] if a]; v = [judge(lang, t, a) for a in alls[:3]]
        S[t['id']] = {'asked': bool(alls), 'first': bool(v) and v[0]['right'], 'mended': bool(v) and v[-1]['right'], 'answers': len(v), 'why': [x['why'] for x in v] or ['no answer: ' + str(r.get('error'))[:120]], 'seconds': r.get('seconds')}
        print('LANGSCORE ' + json.dumps({'lang': lang, 'id': t['id'], **S[t['id']]}))
        print('LANGANSWERS ' + json.dumps({'lang': lang, 'id': t['id'], 'answers': alls[:3]}))   # (whole, so that the verdict can be checked from the log alone)
    json.dump({'lang': lang, 'tasks': S}, open(out, 'w'), indent=1)
def table(files):
    A = {}
    for f in files: j = json.load(open(f)); A.setdefault(j['lang'], {}).update(j['tasks'])
    print('| language | tasks | right at the first answer | right after at most two mends | half or more? |\n|---|---|---|---|---|'); short = []
    for l, L in DOC['languages'].items():
        if L.get('unmeasured'): print(f"| {L['name']} | 0 of 20 | could not be measured | could not be measured | not known: {L['unmeasured']} |"); continue
        S = A.get(l, {}); n = sum(s['asked'] for s in S.values()); a, b = (sum(s[k] for s in S.values()) for k in ('first', 'mended'))
        if n < 20: short.append(f"{L['name']}: {n} of 20 answered")
        print(f"| {L['name']} | {n} of 20 | {a} | {b} | {'not counted: tasks missing' if n < 20 else 'yes' if b >= 10 else 'no'} |")
    if short: print('\nNOT WHOLE: ' + '; '.join(short)); return 1

def selftest(langs):
    refs = json.load(open(H + '/langs-refs.json')); bad = []; n = 0
    def must(ok, what, r=None):
        nonlocal n
        n += 1
        if not ok: bad.append(what); print('FAIL ' + what + (': ' + json.dumps(r)[:900] if r else ''), flush=True)
    for l in langs:
        fence = lambda c: 'Here it is:\n```' + TAGS[l][0] + '\n' + c + '\n```\n'
        k = len(bad)
        for t in tasks(l):
            good = refs[t['id']]['right'][l]; old, new = refs[t['id']]['wrong'][l]; assert old in good
            r = judge(l, t, fence(good)); must(r['right'], f"{l} {t['id']}: the right answer passes", r)
            r = judge(l, t, fence(good.replace(old, new))); must(not r['right'] and not r['code'], f"{l} {t['id']}: a wrong answer runs and fails", r)   # (it must fail for what it prints, not by not building)
            must(not judge(l, t, 'I am not sure.')['right'], f"{l} {t['id']}: no answer fails")
        t = tasks(l)[0]; r = judge(l, t, fence('<script>nothing(</script>' if l == 'html' else 'this is not a program (')); must(r['code'] and r['out'].strip(), f'{l}: what does not build fails, with a message', r)
        print(f'{l}: {len(tasks(l))} tasks, {len(bad) - k} checks failed', flush=True)
    # what Blitzen may answer and a score must take: a right answer, a mend with no program in it, no answer at all
    with tempfile.TemporaryDirectory() as d:
        l = langs[0]; T = tasks(l)[:4]; good = lambda t: '```' + TAGS[l][0] + '\n' + refs[t['id']]['right'][l] + '\n```'
        json.dump({'results': [{'id': T[0]['id'], 'all': [good(T[0])]}, {'id': T[1]['id'], 'all': ['```\nnot a program (\n```', 'I am sorry, I cannot.']}, {'id': T[2]['id'], 'all': ['I cannot.', good(T[2])]}, {'id': T[3]['id'], 'all': [], 'error': 'none'}]}, open(d + '/r', 'w'))
        try: score(l, [d + '/r'], d + '/o'); S = json.load(open(d + '/o'))['tasks']; r = [[S[t['id']][k] for k in ('asked', 'first', 'mended')] for t in T]
        except Exception as e: r = repr(e)
        must(r == [[True, True, True], [True, False, False], [True, False, True], [False, False, False]], 'a score takes every kind of answer', r)
    # the walls, tried from inside
    secret = os.path.expanduser('~/blzlang-secret.txt'); open(secret, 'w').write('seen')
    try:
        r = run('python', "import socket\ntry:\n    socket.create_connection(('1.1.1.1', 443), 3); print('REACHED')\nexcept OSError as e: print('no network:', e)\nprint([i[1] for i in socket.if_nameindex()])"); must('no network' in r['out'] and "['lo']" in r['out'], 'no network in the sandbox', r)
        r = run('python', f"import os\nfor p in ({secret!r}, '/etc/passwd', '/home', '/root', '/var'): print(p, os.path.exists(p))"); must('True' not in r['out'] and r['code'] == 0, "the runner's files are not there", r)
        r = run('python', "import os\nfor p in ('/usr/x', '/x/../usr/bin/x'):\n    try: open(p, 'w'); print('WROTE', p)\n    except OSError as e: print('refused')\nopen('mine.txt', 'w').write('ok'); print(open('mine.txt').read())"); must('WROTE' not in r['out'] and r['out'].strip().endswith('ok'), 'only its own folder can be written', r)
        r = run('python', 'while True: pass'); must(r['timeout'] and r['code'] == 124, 'an endless program is stopped', r)
        r = run('python', "import subprocess\nsubprocess.Popen(['sleep', '4321'])"); must(subprocess.run(['pgrep', '-f', '^sleep 4321']).returncode != 0, 'nothing it started stays')
        if 'html' in langs:
            t = {'need': [['body', {}]]}
            r = page('<p>x</p><script src="https://example.com/a.js"></script>', t); must(r['code'] == 1, 'a page that loads from the internet has an error', r)
            r = page('<p>x</p><script>fetch("https://example.com/").then(() => document.body.id = "reached")</script>', {'need': [['#reached', {}]]}); must(r['code'] == 1 and r['missing'], 'a page reaches nothing', r)
            r = page('<p>x</p><script>while(true);</script>', t); must(r['timeout'], 'an endless page is stopped', r)
    finally: os.unlink(secret)
    print(f'langrun selftest: {n - len(bad)} of {n}' + ('' if not bad else '; FAILED: ' + '; '.join(bad))); return 1 if bad else 0

if __name__ == '__main__':
    a = sys.argv[1:]; c = a[0] if a else ''
    if c == 'run': print(json.dumps(run(a[1], sys.stdin.read())))
    elif c == 'try': print(json.dumps(judge(a[1], task(a[1], a[2]), sys.stdin.read())))
    elif c == 'cases':
        k, n = map(int, (a[2] if len(a) > 2 else '0/1').split('/')); print(json.dumps({'cases': [{'id': t['id'], 'kind': 'language', 'ask': t['ask'], 'code': a[1]} for i, t in enumerate(tasks(a[1])) if i % n == k]}))
    elif c == 'score': score(a[1], a[2:-1], a[-1])
    elif c == 'table': sys.exit(table(a[1:]) or 0)
    elif c == 'selftest': sys.exit(selftest(a[1:]))
    else: sys.exit(__doc__)
