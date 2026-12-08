#!/usr/bin/env python3
"""1.5.9 (plan 15.2): every place the desktop page turns data into HTML, counted per file and checked against the list
of those already reviewed (htmlsinks.json), so a new one cannot come in unseen. Run before each pull request, as
deadcheck.py:
    python3 iso/systools/htmlsinks.py            check: fails when a file has more than its reviewed number
    python3 iso/systools/htmlsinks.py --list F   each one in file F (desktop/NAME.js), to review
    python3 iso/systools/htmlsinks.py --update   after reviewing: write the numbers as they are now
A sink is innerHTML, outerHTML, insertAdjacentHTML, srcdoc, document.write or execCommand('insertHTML') given anything
but a plain string: a template with ${...} or a string joined with +. A reviewed one either escapes what goes in
(esc, esc2, lxEsc, textContent afterwards), passes it through safeHtml (desktop/sanitize59.js), or shows it in a
frame with sandbox and no allow-same-origin.
Fewer than the reviewed number is fine (the check says so; --update keeps the list tight).
1.6.4 (docs/plan-1.6.4.md Part 1): Trusted Types. A sink given a policy's output (ttUi`...`, ttDoc(...), desktop/tt64.js) is
converted: it is not counted above. Two more checks, always run: trustedTypes.createPolicy only in desktop/tt64.js (the one
reviewed policy), and ttUi only as a tag (ttUi`...`, never ttUi(...), whose literal parts would not be the page's own).
    python3 iso/systools/htmlsinks.py --tt [F]   every place Trusted Types will refuse until it is converted, per file (or in F):
                                                 the HTML sinks with any value (a plain string too), DOMParser's parseFromString,
                                                 a script element's src, a worker's or service worker's address; and how many of
                                                 each file's places are converted already. The list item 2's conversions follow."""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
DESK = os.path.join(ROOT, 'desktop'); LIST = os.path.join(HERE, 'htmlsinks.json')
SINK = re.compile(r"(\.innerHTML\s*\+?=(?!=)|\.outerHTML\s*=(?!=)|insertAdjacentHTML\s*\(|\.srcdoc\s*=(?!=)|document\.write(?:ln)?\s*\(|execCommand\(\s*['\"]insertHTML['\"])")
def sinks(text):
    out = []
    for m in SINK.finditer(text):
        tail = text[m.end():m.end() + 400]
        # the value: up to the end of the statement at the same depth (roughly: the first ; or newline outside brackets)
        depth, val, q = 0, '', None
        for ch in tail:
            if q:
                val += ch
                if ch == q: q = None
                continue
            if ch in '`\'"': q = ch; val += ch; continue
            if ch in '([{': depth += 1
            elif ch in ')]}':
                if depth == 0: break
                depth -= 1
            elif ch in ';\n' and depth == 0: break
            val += ch
        v = val.strip()
        plain = re.fullmatch(r"""(['"])[^'"\\]*\1|``|`[^`$]*`""", v) is not None or v in ("''", '""', '')
        if not plain and not converted(v): out.append((text.count('\n', 0, m.start()) + 1, (m.group(0) + v)[:160]))
    return out
# 1.6.4 (Part 1): a value made by the page's policies (desktop/tt64.js)
def converted(v): return re.match(r'(?:ttUi`|ttDoc\(|ttUrl\()', v.strip()) is not None
def value(text, at):
    tail = text[at:at + 400]; depth, val, q = 0, '', None
    for ch in tail:
        if q:
            val += ch
            if ch == q: q = None
            continue
        if ch in '`\'"': q = ch; val += ch; continue
        if ch in '([{': depth += 1
        elif ch in ')]}':
            if depth == 0: break
            depth -= 1
        elif ch in ';\n,' and depth == 0: break
        val += ch
    return val.strip()
# what Trusted Types refuses unless it comes from a policy: the HTML sinks (any value), parseFromString, createContextualFragment,
# a script element's src, a worker's and a service worker's address, importScripts
TTX = re.compile(r"(\.parseFromString\s*\(|createContextualFragment\s*\(|new\s+(?:Shared)?Worker\s*\(|serviceWorker\.register\s*\(|importScripts\s*\()")
def ttsinks(text):
    out = []
    for m in list(SINK.finditer(text)) + list(TTX.finditer(text)):
        v = value(text, m.end()); out.append((text.count('\n', 0, m.start()) + 1, converted(v), (m.group(0) + v)[:160]))
    # a script element's src: within the statement after createElement('script')
    for m in re.finditer(r"createElement\(\s*['\"]script['\"]\s*\)", text):
        n = re.search(r"\.src\s*=(?!=)", text[m.end():m.end() + 300])
        if n: v = value(text, m.end() + n.end()); out.append((text.count('\n', 0, m.end() + n.start()) + 1, converted(v), ('.src=' + v)[:160]))
    return sorted(out)
def ttchecks():
    bad = []
    for n in files():
        t = open(os.path.join(DESK, n), encoding='utf8').read()
        if n != 'tt64.js' and re.search(r'createPolicy\s*\(', t): bad.append(f'desktop/{n} makes a Trusted Types policy: the page has one reviewed policy, desktop/tt64.js')
        for m in re.finditer(r'\bttUi\s*\(', t):
            if n == 'tt64.js': continue
            bad.append(f'desktop/{n}:{t.count(chr(10), 0, m.start()) + 1}: ttUi called with a string: use it only as a tag, ttUi`...`')
    return bad
def files():
    for n in sorted(os.listdir(DESK)):
        if n.endswith('.js') or n == 'base_v24.html': yield n
def counts(): return {n: len(sinks(open(os.path.join(DESK, n), encoding='utf8').read())) for n in files()}
if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['--list']:
        n = os.path.basename(a[1]); [print(f'{n}:{l}: {t}') for l, t in sinks(open(os.path.join(DESK, n), encoding='utf8').read())]; sys.exit(0)
    if a[:1] == ['--tt']:
        tot = done = 0
        for n in ([os.path.basename(a[1])] if len(a) > 1 else list(files())):
            if n == 'tt64.js': continue
            r = ttsinks(open(os.path.join(DESK, n), encoding='utf8').read()); d = sum(1 for x in r if x[1])
            if not r: continue
            tot += len(r); done += d
            if len(a) > 1: [print(f'{n}:{l}: {"converted  " if c else ""}{t}') for l, c, t in r]
            else: print(f'{n}: {len(r) - d} to convert' + (f', {d} converted' if d else ''))
        print(f'Trusted Types: {tot - done} places to convert, {done} converted'); sys.exit(0)
    tb = ttchecks()
    for x in tb: print('htmlsinks: ' + x)
    now = {k: v for k, v in counts().items() if v}
    if a[:1] == ['--update']:
        json.dump(now, open(LIST, 'w'), indent=0, sort_keys=True); print(f'htmlsinks: {sum(now.values())} reviewed in {len(now)} files written'); sys.exit(0)
    seen = json.load(open(LIST)) if os.path.exists(LIST) else {}
    bad = [(k, v, seen.get(k, 0)) for k, v in now.items() if v > seen.get(k, 0)]
    less = [k for k, v in seen.items() if now.get(k, 0) < v]
    for k, v, w in bad: print(f'htmlsinks: desktop/{k} has {v} places that make HTML from data, {w} reviewed: review the new ones (--list desktop/{k}), then --update')
    if less: print('htmlsinks: fewer than reviewed in ' + ', '.join(less) + ' (fine; --update to keep the list tight)')
    if not bad: print(f'htmlsinks: {sum(now.values())} places, all reviewed')
    sys.exit(1 if bad or tb else 0)
