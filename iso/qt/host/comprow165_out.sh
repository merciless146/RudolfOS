#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11, item 4, step 3): native_comprow165_t.sh shown to notice: what it guards taken out of a copy of iso/sys,
# and the checks that must then fail do.   sh comprow165_out.sh   GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); TOP=$(cd "$HERE/../../.." && pwd); T=$(mktemp -d /tmp/comprow165out.XXXXXX) || exit 1; trap 'rm -rf "${T:?}"' EXIT; R=0
mkdir -p $T/iso; cp -r $TOP/iso/sys $T/iso/sys; ln -s $TOP/desktop $T/desktop; ln -s $TOP/iso/www $T/iso/www; for d in $(ls $TOP/iso | grep -v '^sys$\|^www$'); do ln -s $TOP/iso/$d $T/iso/$d; done
cut() { sed -i "$2" $T/iso/sys/$1; cmp -s $T/iso/sys/$1 $TOP/iso/sys/$1 && { echo "FAIL nothing was taken out of $1: $2"; R=1; }; }
back() { cp $TOP/iso/sys/$1 $T/iso/sys/$1; }
run() { n=$1; shift; COMPSW_SYS=$T/iso/sys COMPSW_UNTIL=$UNTIL sh $HERE/native_comprow165_t.sh > $T/o 2>&1; for c in "$@"; do if grep -q "^FAIL $c" $T/o; then echo "PASS without $n: check $c fails"; else echo "FAIL without $n: check $c does not notice"; tail -5 $T/o; R=1; fi; done; }
cut rudolfd-desktop.inc 's/"trm", "compos", NULL/"trm", NULL/'; UNTIL=3; run "rudolfd's list naming the setting" "3."; back rudolfd-desktop.inc
f=apps/settings_comp.c
cut $f 's/int bad = on \&\& comp_again();/int bad = 0;/'; cut $f 's/w <= CW_FILE) gtk/w < 0) gtk/'; cut $f 's/return !strcmp(set_engine_now(), "native");/return set_engine_now() != NULL;/'
cut apps/settings_disp.c 's/comp_row_reset();//'; UNTIL=; run "asking again, the box greyed, the engine's name, Reset's part" "7b." "9." "13." "15."
back $f; back apps/settings_disp.c; cut apps/settings.c 's/memcpy(p, CUR, sizeof p); return p;/(void)p; return CUR;/'; UNTIL=7; run "the page's name kept when it is shown again" "7b."
exit $R
