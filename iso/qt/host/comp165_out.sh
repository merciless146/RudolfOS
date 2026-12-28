#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11): comp165_t.sh shown to notice: guards of native-comp.inc taken out of a copy of this tree's sources, and the
# checks that must then fail do. Two copies, so that nothing taken out hides another.   sh comp165_out.sh [1|2]   GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/comp165out.XXXXXX) || exit 1; trap 'rm -rf "${T:?}"' EXIT; R=0
out() {
	n=$1; shift; mkdir $T/$n && cp -r $HERE/../../sys $T/$n/ && python3 - $T/$n/sys/native-comp.inc $n <<'PY' || { echo "FAIL $n: a guard is not where it was"; R=1; return; }
import sys
p, n = sys.argv[1:]; s = open(p).read()
def out(a, b):
    global s
    if s.count(a) != 1: sys.exit(f'{s.count(a)} times: {a}')
    s = s.replace(a, b)
if n == '1':
    out('{ if (!NLOCK) return 1; for (int i = 0; i < NLN; i++)', '{ return 1; for (int i = 0; i < NLN; i++)')     # the list, while locked
    out('if (e && r && e[8]) {', 'if (0) {')                                                                      # a window's own shape
    out('p->argb ? CAIRO_OPERATOR_OVER : CAIRO_OPERATOR_SOURCE', 'CAIRO_OPERATOR_SOURCE')                         # a see-through window mixed
    out('if (nc_shown(o) && !o->argb)', 'if (0)')                                                                 # nothing painted for what is hidden
    out('if (other) {', 'if (0) {')                                                                               # another compositor's name
else:
    out('if (e->response_type & 0x80) return;', 'e->response_type &= 0x7f;')                                      # events any program can make up
    out('#define NC_LOCK_MS 500 ', '#define NC_LOCK_MS 20000 ')                                                   # the lock does not wait for a stuck one
open(p, 'w').write(s)
PY
	COMP165_CFLAGS=-w COMP165_SYS=$T/$n/sys sh $HERE/comp165_t.sh > $T/o 2>&1; cut -c1-200 $T/o | grep '^FAIL'
	for c in "$@"; do if grep -q "^FAIL $c\." $T/o; then echo "PASS without the guards of $n: check $c fails"; else echo "FAIL without the guards of $n: check $c does not notice"; R=1; fi; done
}
[ "$1" = 2 ] || out 1 3 8 11 15 24
[ "$1" = 1 ] || out 2 16 19
exit $R
