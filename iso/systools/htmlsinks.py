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
Item 3: Trusted Types is ENFORCED (rudolfd.c's CSP_TT, the page's own policy), so a place given a plain string (an empty one too) throws
on a computer instead of drawing: the check fails while there is one, on every engine, before a pull request.
    python3 iso/systools/htmlsinks.py --tt [F]   every place Trusted Types would refuse, per file (or in F):
                                                 the HTML sinks with any value (a plain string too), DOMParser's parseFromString,
                                                 a script element's src, a worker's or service worker's address; and how many of
                                                 each file's places are converted already.
Item 4 (frames of their own): a page in a sandboxed frame goes in with ttFrame(FRAME, html), and HTML into a parsed, inert document
with ttInert(EL, html) (tt64.js; both write the sink themselves). The frames' own scripts (desktop/frames63/) have the page's policy
too: a sink there fails the check unless it is in frame-tt.js, their one policy. And build19.py's replacements and
oapage61.py's loader, which make the page's text after this list has read it, may hand no sink a plain string either (a module of
the apps' page runs through ttModule, the one place text becomes a script). OWNFRAME: code that is text here and runs elsewhere (a
sample .RAPP app's own page, www/lib/rapp-frame.html, served with a policy of its own): never the page's, so not listed."""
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
TTX = re.compile(r"(setAttribute\(\s*['\"]srcdoc['\"]\s*,|setHTMLUnsafe\s*\(|parseHTMLUnsafe\s*\(|\.parseFromString\s*\(|createContextualFragment\s*\(|new\s+(?:Shared)?Worker\s*\(|serviceWorker\.register\s*\(|importScripts\s*\()")
OWNFRAME = {'apps25a.js': ('.innerHTML=md(t.value)', 2)}   # (the Markdown Notes .RAPP's page)
FRAMES = os.path.join(DESK, 'frames63')
def ttsinks(text, name=''):
    out = []
    for m in list(SINK.finditer(text)) + list(TTX.finditer(text)):
        v = value(text, m.end()); out.append((text.count('\n', 0, m.start()) + 1, converted(v), (m.group(0) + v)[:160]))
    # a script element's src: within the statement after createElement('script')
    for m in re.finditer(r"createElement\(\s*['\"]script['\"]\s*\)", text):
        n = re.search(r"\.src\s*=(?!=)", text[m.end():m.end() + 300])
        if n: v = value(text, m.end() + n.end()); out.append((text.count('\n', 0, m.end() + n.start()) + 1, converted(v), ('.src=' + v)[:160]))
    # (1.6.4 Part 1, item 4) a script element given its code as text
    for m in re.finditer(r"(\w+)\s*=\s*document\.createElement\(\s*['\"]script['\"]\s*\)", text):
        n = re.search(r'\b' + m.group(1) + r'\.(?:textContent|text|innerText)\s*=(?!=)', text[m.end():m.end() + 300])
        if n: out.append((text.count('\n', 0, m.end() + n.start()) + 1, False, text[m.end() + n.start():m.end() + n.end() + 80].split('\n')[0]))
    for m in re.finditer(r'\b(?:ttFrame|ttInert|ttModule)\(', text): out.append((text.count('\n', 0, m.start()) + 1, True, text[m.start():m.start() + 120].split('\n')[0]))
    own = OWNFRAME.get(name)
    if own and sum(1 for x in out if x[2] == own[0]) == own[1]: out = [x for x in out if x[2] != own[0]]
    return sorted(out)
def ttchecks():
    bad = []
    for n in sorted(os.listdir(FRAMES)):
        if not n.endswith('.js'): continue
        t = open(os.path.join(FRAMES, n), encoding='utf8').read()
        if n != 'frame-tt.js' and re.search(r'createPolicy\s*\(', t): bad.append(f'desktop/frames63/{n} makes a Trusted Types policy: the frames have one, frame-tt.js')
        for l, c, v in ttsinks(t):
            if n == 'frame-tt.js' and v.startswith('.parseFromString(p.createHTML('): continue
            bad.append(f"desktop/frames63/{n}:{l}: {v[:80]}: a frame's script gives no sink a string: build nodes, or ftShow (frame-tt.js)")
    for n in ('build19.py', 'oapage61.py'):   # (what makes the page's text: their replacements and the apps' page's own loader)
        t = open(os.path.join(DESK, n), encoding='utf8').read()
        for l, c, v in ttsinks(t):
            ln = t.split('\n')[l - 1]
            if c or ln.startswith("for _a,_b in (('page.innerHTML = pageCacheHtml;','ttInert("): continue   # (Readability's two places, replaced)
            bad.append(f'desktop/{n}:{l}: puts a plain string at a sink into the page: {v[:80]}')
    for n in files():
        t = open(os.path.join(DESK, n), encoding='utf8').read()
        if n != 'tt64.js' and re.search(r'createPolicy\s*\(', t): bad.append(f'desktop/{n} makes a Trusted Types policy: the page has one reviewed policy, desktop/tt64.js')
        for m in re.finditer(r'\bttUi\s*\(', t):
            if n == 'tt64.js': continue
            bad.append(f'desktop/{n}:{t.count(chr(10), 0, m.start()) + 1}: ttUi called with a string: use it only as a tag, ttUi`...`')
        if n != 'tt64.js':   # (item 3: enforced, so what is not converted is refused on a computer)
            bad += [f"desktop/{n}:{l}: {v[:80]}: Trusted Types refuses this: give the sink ttUi`...`, ttDoc(...) or ttUrl(...), an emptied element replaceChildren(), text textContent" for l, c, v in ttsinks(t, n) if not c]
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
            r = ttsinks(open(os.path.join(DESK, n), encoding='utf8').read(), n); d = sum(1 for x in r if x[1])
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
    if not bad and not tb: print(f'htmlsinks: {sum(now.values())} places, all reviewed')
    sys.exit(1 if bad or tb else 0)
