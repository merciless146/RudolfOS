#!/usr/bin/env python3
"""1.6.4 (docs/plan-1.6.4.md Part 9, item 4): iso/sys/rudolf-debs.h (the C string rudolf-debian runs inside Debian) from
iso/sys/rudolf-debs.sh, the script as it is read and edited. Its comment lines at the top stay in the .sh file only.
  python3 iso/systools/mkdebsh.py           write the header
  python3 iso/systools/mkdebsh.py --check   exit 1 when the header is not the script's (debs164_t.sh runs this)"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'sys', 'rudolf-debs.sh'); OUT = os.path.join(HERE, '..', 'sys', 'rudolf-debs.h')

def header():
    lines = open(SRC).read().split('\n')
    while lines and lines[0].startswith('#'): lines.pop(0)
    while lines and not lines[-1]: lines.pop()
    body = []
    for l in lines:
        l = l.replace('\\', '\\\\').replace('"', '\\"').replace('\t', '\\t')
        body.append('\t"' + l + '\\n"')
    return ('/* 1.6.4 (docs/plan-1.6.4.md Part 9, item 4): what rudolf-debian runs inside Debian, as Debian\'s root, to give it the\n'
            ' * Rudolf OS Library\'s packages of Debian packages (rpk kind "debs") and to give Debian its own back. MADE by\n'
            ' * iso/systools/mkdebsh.py from iso/sys/rudolf-debs.sh, which says what it does: edit that file, then run the tool. */\n'
            '#ifndef RUDOLF_DEBS_H\n#define RUDOLF_DEBS_H\n#define DEBS_SH \\\n' + ' \\\n'.join(body) + '\n#endif\n')

h = header()
if '--check' in sys.argv:
    ok = os.path.exists(OUT) and open(OUT).read() == h
    print('rudolf-debs.h matches rudolf-debs.sh' if ok else 'rudolf-debs.h is not rudolf-debs.sh: run iso/systools/mkdebsh.py'); sys.exit(0 if ok else 1)
open(OUT, 'w').write(h); print('wrote', os.path.relpath(OUT))
