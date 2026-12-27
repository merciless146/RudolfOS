#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 11, item 4): compsw165_t.sh shown to notice: each guard of compswitch.h and compguard.h taken out of a
# copy, and the checks that must then fail do.   sh compsw165_out.sh   GPL-2.0-or-later.
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d /tmp/compsw165out.XXXXXX) || exit 1; trap 'rm -rf "${T:?}"' EXIT; R=0
# out NAME RULES-ONLY FILE SED CHECK...: with SED done to FILE, each CHECK (the start of its line) fails
out() {
	n=$1; only=$2; f=$3; e=$4; shift 4; cp $HERE/../../sys/compswitch.h $HERE/../../sys/compguard.h $T/; sed -i "$e" $T/$f
	cmp -s $T/$f $HERE/../../sys/$f && { echo "FAIL $n: nothing was taken out"; R=1; return; }
	COMPSW_SYS=$T COMPSW_RULES=$only sh $HERE/compsw165_t.sh > $T/o 2>&1; for c in "$@"; do if grep -q "^FAIL $c" $T/o; then echo "PASS without $n: check $c fails"; else echo "FAIL without $n: check $c does not notice"; tail -3 $T/o; R=1; fi; done
}
out "the look at what the state file is" 1 compswitch.h 's/|| !S_ISREG(t.st_mode) || t.st_uid != geteuid() || t.st_nlink != 1 || (t.st_mode \& 022)//' "27. a second name" "27. one that others may write"
out "refusing a link" 1 compswitch.h 's/O_RDONLY | O_NOFOLLOW/O_RDONLY/; s/ || t.st_nlink != 1//' "27. a link"
out "the one letter's list" 1 compswitch.h 's/if (!strchr("tkoa-", r.st)/if (0/' "27. a letter"
out "the start that never got confirmed" 1 compswitch.h "s/if (s.st == 't' \&\& !comp_mine)/if (0)/" "21." "22." "23."
out "the start it sits out" 1 compswitch.h 's/if (s.rest > 0) {/if (0) {/' "12."
out "two in a row" 1 compswitch.h 's/if (s.fails >= COMP_FAILS_MAX) return/if (0) return/' "15." "22."
out "the kernel's word" 1 compswitch.h 's/else if (comp_kernel_off())/else if (0)/' "7."
out "root's file" 1 compswitch.h 's/else if (!lstat(COMP_OFFFILE, \&t) || (errno != ENOENT \&\& errno != ENOTDIR))/else if (lstat(COMP_OFFFILE, \&t) == 9)/' "5." "6."
out "Settings only looking" 1 compswitch.h 's/if (now) is = COMP_STARTING; else w = CW_START;/w = comp_state_no();/' "25d." "25e."
out "the refusal kept for Settings" 1 compswitch.h 's/if (w == CW_REFUSED) s.why = w; //' "25h."
out "the timer, the look and the memory's limit" "" compguard.h 's/setitimer(ITIMER_REAL, \&t, NULL);//; s/return !lit \&\& own >= 8;/return 0;/; s/> CG_MEM_MB \* 1024L/< 0/' "35. says it draws, and all is black" "35. takes too much memory" "36."
out "the keeper's own clock" "" compguard.h 's/) why = CW_START;   \/\* (asleep/ \&\& 0) why = CW_START;   \/* (asleep/' "35. takes the screen and sleeps"
exit $R
