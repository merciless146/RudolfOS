#!/usr/bin/env python3
"""1.6.5 (docs/plan-1.6.5.md, Part 23, item 1): no task's answer is in anything Blitzen looks up.
  langlook.py RUDOLF-KNOW KNOW-DIR        (run-eval.sh runs it on the very index a measure uses, before the first question)
Looked through: every piece rudolf-know kept (the source, the logs), the documents (iso/www/blitzen-docs.json) and what every question
carries (desktop/blitzpacks26.js); and what the search really gives for each of the questions, the pieces Blitzen is shown.
An answer is: what the program prints together with what the task names (langs.json: given), or RUN words and signs of a right answer's
code in a row, in any of the languages. First, an answer put there on purpose must be found in both ways. GPL-2.0-or-later."""
import json, os, re, subprocess, sys
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(H, '../../../..'); RUN = 24
sys.path.insert(0, H); import langrun
tok = lambda s: re.findall(r'\w+|[^\w\s]', s.lower())
DOC = json.load(open(H + '/langs.json')); REF = json.load(open(H + '/langs-refs.json'))
DAYS = ', '.join(f'"{d}day"' for d in 'Mon Tues Wednes Thurs Fri Satur Sun'.split())   # (the week's days in a row are in many programs: no answer)
SKIP = {tuple(tok(s)[i:i + RUN]) for s in ['#include <iostream>\n#include <vector>\n#include <string>\n#include <algorithm>\n#include <map>\n#include <sstream>\nint main() {', '<!DOCTYPE html>\n<html lang="en">\n<head><meta charset="utf-8"><title>Page</title></head>\n<body>', DAYS] for i in range(len(tok(s)) - RUN + 1)}   # (how every such program and page begins)
GRAM = {}
for k, r in REF.items():
    for l, c in r['right'].items():
        t = tok(c)
        for i in range(max(1, len(t) - RUN + 1)):
            g = tuple(t[i:i + RUN])
            if len(g) == RUN and g not in SKIP: GRAM.setdefault(g, f'{k} ({l})')
OUTS = [(t['id'], ' ' + ' '.join(tok(t['out'])) + ' ', [' ' + g + ' ' for g in t.get('given', [])]) for t in DOC['programs']]
def found(text):
    t = tok(text); s = ' ' + ' '.join(t) + ' '
    hits = {GRAM[g] + ': its code' for g in (tuple(t[i:i + RUN]) for i in range(len(t) - RUN + 1)) if g in GRAM}
    return hits | {i + ': what it prints' for i, o, g in OUTS if o in s and all(x in s for x in g)}
def main(rk, kd):
    for i, o, g in OUTS: assert i + ': what it prints' in found('before ' + ' , '.join(g) + ' it is ' + o + ' after'), i   # (made from the lists: a sample written out here would be looked up itself)
    for k, r in REF.items():
        for l, c in r['right'].items():
            if len(tok(c)) >= RUN + 8 and l in ('rust', 'html', 'blood'): assert any(k in h or 'code' in h for h in found('before ' + c + ' after')), (k, l)
    bad = []; n = 0; P = [('the packs', open(R + '/desktop/blitzpacks26.js', encoding='utf-8').read())]
    for f in sorted(os.listdir(kd)):
        p = os.path.join(kd, f)
        if os.path.isfile(p) and 'chunks' in f:
            for c in open(p, encoding='utf-8', errors='replace').read().split('\x1e'):
                if c.strip(): P.append((c.split('\n')[0].replace('\t', ' '), c))
    assert len(P) > 1000, f'only {len(P)} pieces: the index is not whole'; n = len(P)
    P += [(d['s'] + ' ' + d['h'], d['t']) for d in json.load(open(R + '/iso/www/blitzen-docs.json', encoding='utf-8'))['docs']]
    for w, t in P: bad += [f'{h}, in {w}' for h in found(t)]
    q = s = 0
    for l in DOC['languages']:
        for t in langrun.tasks(l):
            o = json.loads(subprocess.run([rk, 'search', '--n', '8', '--', t['ask'][:900]], env={**os.environ, 'RUDOLF_KNOW_DIR': kd}, capture_output=True, text=True, errors='replace').stdout or '[]'); q += 1; s += len(o)
            for x in o:
                if re.search(r'langs(-refs)?\.json', x['src']): bad.append(f"{t['id']} ({l}): the search gives {x['src']}")
                bad += [f"{h}, given for {t['id']} ({l}) from {x['src']} {x['where']}" for h in found(x['text'])]
    print(f'langlook: {n} pieces of the index and the packs, {len(P) - n} of the documents, {s} pieces given for {q} questions: ' + ('no answer in them' if not bad else 'ANSWERS FOUND:\n  ' + '\n  '.join(sorted(set(bad))[:40])))
    return 1 if bad else 0
if __name__ == '__main__': sys.exit(main(*sys.argv[1:3]))
