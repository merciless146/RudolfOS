#!/usr/bin/env python3
# Blitzen's developer test (tasks.json here): the score. What Blitzen wrote is run, not read:
#   devscore.py TASKS.json RESULTS.json [...] [--json OUT.json] [--md OUT.md] [--log RUNLOG ...]
#   devscore.py TASKS.json --selftest REFS.json     every task's own reference answer passes, and an empty answer fails
# RESULTS: iso/qt/blitzen/eval164/run.js's files, or (--log) logs with its "B2RESULT {...}" lines. For each task:
#   test js / python / lua: the last block of code in Blitzen's last answer that holds code, run with the task's checks after it
#     (a new process in an empty folder, no network needed, 10 s at most; Node with its permission model where it has one);
#   test html: the page was opened by run.js (its #target clicked three times): #score must go from 0 to 3, no error in the page;
#   test sh: the script must pass "sh -n", read what the task needs, and change nothing (the task's read-only pattern);
#   must / must_not: patterns in what Blitzen said (its last answer), without regard to case.
# A task passes when its test passes, every "must" is there and no "must_not" is. Blitzen's code check may ask it for up to
# two fixes: "first" says whether the first answer already passed.
import json, re, sys, os, subprocess, tempfile, shutil
args = sys.argv[1:]; out = md = None; logs = []; refs = None
def opt(n):
    global args
    if n in args: i = args.index(n); v = args[i + 1]; del args[i:i + 2]; return v
out = opt('--json'); md = opt('--md'); refs = opt('--selftest')
if '--log' in args: i = args.index('--log'); logs = args[i + 1:]; args = args[:i]
tasks = json.load(open(args[0]))['cases']; F = re.I | re.S
BLOCK = re.compile(r'```([\w+#.-]*)[^\n]*\n(.*?)(?:```|\Z)', re.S)
LANGS = {'js': ('js', 'javascript', 'mjs', 'node', ''), 'python': ('python', 'py', 'python3', ''), 'lua': ('lua', 'blocklua', ''), 'sh': ('sh', 'bash', 'shell', 'zsh', 'console', ''), 'html': ('html',)}
def blocks(text, lang): return [b for l, b in BLOCK.findall(text or '') if l.lower() in LANGS[lang] and b.strip()]
def run(cmd, d, stdin=None):
    try:
        p = subprocess.run(cmd, cwd=d, input=stdin, capture_output=True, text=True, timeout=10, env={'PATH': '/usr/local/bin:/usr/bin:/bin', 'HOME': d, 'LANG': 'C.UTF-8'})
        return p.returncode, (p.stdout or '')[-2000:], (p.stderr or '')[-600:]
    except subprocess.TimeoutExpired: return 124, '', 'ran longer than 10 s'
    except FileNotFoundError as e: return 127, '', str(e)
NODEP = None
def node(d, f):
    global NODEP
    if NODEP is None:   # (Node's permission model, when this Node has it: the file may be read, nothing written, no child process)
        NODEP = []
        for flag in ('--permission', '--experimental-permission'):
            if subprocess.run(['node', flag, '-e', '0'], capture_output=True).returncode == 0: NODEP = [flag]; break
    return run(['node'] + NODEP + ([f'--allow-fs-read={d}'] if NODEP else []) + [f], d)
def test_code(t, code):
    k = t['lang']; d = tempfile.mkdtemp(prefix='blzdev.')
    try:
        if k == 'js':
            open(d + '/t.js', 'w').write("const assert=require('assert');\n" + code + '\n;\n' + t['harness'] + "\nconsole.log('DEVTEST-OK');\n")
            c, o, e = node(d, d + '/t.js'); return ('DEVTEST-OK' in o and c == 0), (e or o).strip().split('\n')[0 if 'AssertionError' not in e else 0][:200] if c else ''
        if k == 'python':
            open(d + '/t.py', 'w').write(code + '\n' + t['harness'] + "\nprint('DEVTEST-OK')\n")
            c, o, e = run(['python3', '-I', '-S', d + '/t.py'], d, ''); return ('DEVTEST-OK' in o and c == 0), (e.strip().split('\n') or [''])[-1][:200] if c else ''
        if k == 'lua':
            exe = shutil.which('lua5.4') or shutil.which('lua5.3') or shutil.which('lua')
            if not exe: return None, 'no Lua here: not run'
            open(d + '/t.lua', 'w').write(code + '\n'); c, o, e = run([exe, d + '/t.lua'], d, '')
            return (c == 0 and bool(re.search(t['stdout'], o, F))), (e.strip().split('\n') or [''])[-1][:200] if c else 'printed: ' + ' '.join(o.split())[:120]
        if k == 'sh':
            open(d + '/t.sh', 'w').write(code + '\n'); c, o, e = run(['sh', '-n', d + '/t.sh'], d)
            if c: return False, 'not a valid script: ' + e.strip()[:160]
            live = '\n'.join(l for l in code.split('\n') if not l.strip().startswith('#'))
            w = re.search(t['readonly'], live, re.I | re.M)
            if w: return False, 'it would change the computer: "' + w.group(0).strip()[:60] + '"'
            miss = [n for n in t['need'] if not re.search(n, live, F)]
            return (not miss), ('does not read what was asked: /' + '/, /'.join(miss) + '/' if miss else '')
    finally: shutil.rmtree(d, ignore_errors=True)
    return False, 'no test of that kind'
def check(t, r):
    if not r: return {'ok': False, 'why': ['not asked'], 'first': False}
    alls = [a for a in (r.get('all') or [r.get('answer', '')]) if a]; last = alls[-1] if alls else ''
    if r.get('error') and not last: return {'ok': False, 'why': ['no answer: ' + str(r['error'])[:120]], 'first': False}
    def one(text, final):
        why = []; ts = t.get('test')
        if ts and ts['lang'] == 'html':
            h = r.get('html') or {}
            if not h.get('found'): why.append('no HTML page in the answer')
            elif h.get('error') or h.get('errors'): why.append('the page has an error: ' + str(h.get('error') or h.get('errors'))[:160])
            elif not h.get('target') or h.get('before') is None: why.append('no element with id target, or none with id score')
            elif not (re.search(r'\b0\b', str(h.get('before'))) and re.search(r'\b3\b', str(h.get('after')))): why.append(f'the score went from "{h.get("before")}" to "{h.get("after")}" after three clicks, not 0 to 3')
        elif ts:
            bs = blocks(text, ts['lang'])
            if not bs: why.append('no code in the answer')
            else:
                ok, note = test_code(ts, bs[-1])
                if ok is None: why.append(note)
                elif not ok: why.append('its code fails: ' + (note or 'a check did not hold'))
        said = text
        why += [f'missing /{p}/' for p in t.get('must', []) if not re.search(p, said, F)]
        why += [f'said what it must not: "{m.group(0)[:70]}"' for p in t.get('must_not', []) for m in [re.search(p, said, F)] if m]
        return why
    cand = [a for a in alls if not t.get('test') or t['test']['lang'] == 'html' or blocks(a, t['test']['lang'])] or alls[-1:]
    why = one(cand[-1], True) if cand else ['no answer']
    first = bool(alls) and not (one(alls[0], False) if not (t.get('test') and t['test']['lang'] == 'html' and len(alls) > 1) else ['later answer'])
    return {'ok': not why, 'why': why, 'first': first, 'answers': len(alls)}
def report(res, title):
    S = {t['id']: check(t, res.get(t['id'])) for t in tasks}; L = [title, '']
    areas = []; [areas.append(t['area']) for t in tasks if t['area'] not in areas]
    NAMES = {'games': 'Making and editing games', 'desktop': 'Changes and fixes for the desktop', 'devlink': 'Troubleshooting with the development link'}
    L += ['| area | tasks | passed | at the first answer |', '|---|---|---|---|']
    for a in areas:
        ids = [t['id'] for t in tasks if t['area'] == a]; L.append(f'| {NAMES.get(a, a)} | {len(ids)} | {sum(S[i]["ok"] for i in ids)} | {sum(S[i]["first"] for i in ids)} |')
    n = len(tasks); p = sum(s['ok'] for s in S.values()); L.append(f'| **all** | {n} | **{p}** ({100 * p // n} %) | {sum(s["first"] for s in S.values())} |'); L.append('')
    secs = sorted(r['seconds'] for r in res.values() if r.get('seconds')); tps = sorted(r['tps'] for r in res.values() if r.get('tps'))
    if secs: L += [f'Time for an answer: median {secs[len(secs) // 2]:.0f} s, longest {secs[-1]:.0f} s' + (f'; {tps[len(tps) // 2]} tokens a second' if tps else '') + '.', '']
    for t in tasks:
        s = S[t['id']]; r = res.get(t['id']) or {}; a = ' '.join(((r.get('all') or [r.get('answer', '')]) or [''])[-1].split())
        L.append(f'- {"PASS" if s["ok"] else "FAIL"} `{t["id"]}`' + (f' ({s.get("answers", 0)} answers)' if s.get('answers', 0) > 1 else '') + ('' if s['ok'] else ': ' + '; '.join(s['why'])))
        if not s['ok'] and a: L.append(f'    - it said: {a[:260]}')
    return S, '\n'.join(L) + '\n'
if refs:
    R = json.load(open(refs)); good = {k: {'answer': v, 'all': [v], 'html': {'found': True, 'target': True, 'before': '0', 'after': '3', 'errors': []}} for k, v in R.items()}
    S, text = report(good, 'Self-test: the reference answers'); bad = [k for k, s in S.items() if not s['ok']]
    E, _ = report({t['id']: {'answer': 'I am not sure.', 'all': ['I am not sure.'], 'html': {'found': False}} for t in tasks}, ''); passed_empty = [k for k, s in E.items() if s['ok']]
    W = {t['id']: {'answer': x, 'all': [x], 'html': {'found': True, 'target': True, 'before': '0', 'after': '0', 'errors': []}} for t in tasks for x in [R.get('wrong:' + t['id'])] if x}
    Sw, _ = report(W, ''); passed_wrong = [k for k in W if Sw[k]['ok']]
    print(text); print('reference answers failing:', bad or 'none'); print('an empty answer passing:', passed_empty or 'none'); print(f'wrong answers passing ({len(W)} tried):', passed_wrong or 'none')
    sys.exit(1 if bad or passed_empty or passed_wrong else 0)
res = {}
for f in args[1:]:
    for r in json.load(open(f))['results']: res[r['id']] = r
for f in logs:
    for l in open(f, errors='replace'):
        i = l.find('B2RESULT ')
        if i >= 0:
            try: r = json.loads(l[i + 9:]); res[r['id']] = r
            except ValueError: pass
S, text = report(res, f"Blitzen's developer test: {sum(1 for t in tasks if t['id'] in res)} of {len(tasks)} tasks asked"); print(text)
if md: open(md, 'w').write(text)
if out: json.dump({'tasks': len(tasks), 'passed': sum(s['ok'] for s in S.values()), 'per_task': S}, open(out, 'w'), indent=1)
