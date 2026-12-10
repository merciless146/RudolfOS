#!/usr/bin/env python3
"""1.6.4 (docs/plan-1.6.4.md Part 17, items 3 and 4): iso/sys/rudolf-fp.h (FP_JS, the C string rudolf-webkit gives every frame of
Lite's tabs as a user script) from iso/shell/fp.js, the fingerprinting protection's one script, which the shell loads as it is: edit
that file, then run this tool. FP_JS is the function alone, "(function rudolfFp(G, c, NAT0) {...})", ready to be called.
  python3 iso/systools/mkfph.py           write the header
  python3 iso/systools/mkfph.py --check   exit 1 when the header is not fp.js's (fp164_t.sh runs this)"""
import os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'shell', 'fp.js'); OUT = os.path.join(HERE, '..', 'sys', 'rudolf-fp.h')

def header():
    s = open(SRC, encoding='utf-8').read()
    m = re.search(r'^self\.RUDOLF_FP = (function rudolfFp\([\s\S]*\});\s*$', s, re.M)
    if not m: sys.exit('mkfph.py: fp.js does not hold "self.RUDOLF_FP = function rudolfFp(...) {...};"')
    fn = '(' + m.group(1) + ')'
    if any(ord(ch) > 126 for ch in fn): sys.exit('mkfph.py: keep fp.js ASCII (its hash is the same in every engine)')
    body = []
    for l in fn.split('\n'):
        body.append('\t"' + l.replace('\\', '\\\\').replace('"', '\\"').replace('\t', '\\t') + '\\n"')
    return ('/* 1.6.4 (docs/plan-1.6.4.md Part 17, items 3 and 4): the fingerprinting protection\'s one script, as Lite gives it to every\n'
            ' * frame of its tabs (rudolf-webkit.c tab_new). MADE by iso/systools/mkfph.py from iso/shell/fp.js, which says what it does:\n'
            ' * edit that file, then run the tool. */\n'
            '#ifndef RUDOLF_FP_H\n#define RUDOLF_FP_H\n#define FP_JS \\\n' + ' \\\n'.join(body) + '\n#endif\n')

h = header()
if '--check' in sys.argv:
    ok = os.path.exists(OUT) and open(OUT).read() == h
    print('rudolf-fp.h matches fp.js' if ok else 'rudolf-fp.h is not fp.js: run iso/systools/mkfph.py'); sys.exit(0 if ok else 1)
open(OUT, 'w').write(h); print('wrote', os.path.relpath(OUT))
