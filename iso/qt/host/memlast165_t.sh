#!/bin/sh
# 1.6.5 (docs/plan-1.6.5.md Part 6, item 6): who the kernel ends last when the memory runs out. The native desktop's and Lite's own program as
# Chromium mode's browser (-800); what they start (a page's process, Oracle, a settings window), which gets the same place by starting from them,
# an ordinary program's again (0), except what has set its own. A program of the same name without --rudolf-kiosk, and anything else: untouched.
# Stand-ins under their names; the guard sets it once (--protect) and must be root.      sh memlast165_t.sh   (root; needs gcc)
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); PIDS=""; N=0; F=0
trap 'for p in $PIDS; do pkill -9 -P $p; kill -9 $p; done 2>/dev/null; rm -rf $T' EXIT
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
[ "$(id -u)" = 0 ] || { echo "FAIL root is needed"; exit 1; }
(echo -800 > /proc/self/oom_score_adj) 2>/dev/null || { echo "FAIL not allowed here to put a program last (oom_score_adj, CAP_SYS_RESOURCE): run it on a real kernel"; exit 1; }
pgrep -x 'rudolf-native|rudolf-webkit|Xorg|rudolfd' >/dev/null && { echo "FAIL a real desktop runs here: not on this computer"; exit 1; }
gcc -O2 -Wall -o $T/mg $HERE/../../sys/rudolf-memguard.c || { echo "FAIL build"; exit 1; }
# NAME [ADJ] : waits; with a child of the name CHILD (its own place set to CADJ, if given), started once the file GO is there
cat > $T/p.c <<'C'
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
int main(int c, char **v)
{
	char *k = getenv("CHILD"), *g = getenv("GO"), *a = getenv("CADJ");
	if (k) { while (g && access(g, F_OK)) usleep(20000);
		if (!fork()) { unsetenv("CHILD"); if (a) { FILE *f = fopen("/proc/self/oom_score_adj", "w"); if (f) { fputs(a, f); fclose(f); } } execl(k, k, c > 2 ? v[2] : NULL, NULL); _exit(1); } }
	for (;;) pause();
}
C
gcc -O2 -o $T/p $T/p.c; for n in rudolf-native rudolf-webkit WebKitWebProcess chrome settings other; do cp $T/p $T/$n; done
adj() { cat /proc/$1/oom_score_adj; }; kid() { pgrep -P $1 | head -1; }
CHILD=$T/WebKitWebProcess GO=$T/go $T/rudolf-native --rudolf-kiosk & A=$!; CHILD=$T/chrome CADJ=300 GO=$T/go $T/rudolf-webkit --rudolf-kiosk & B=$!
$T/rudolf-webkit --lite & C=$!; $T/other --rudolf-kiosk & D=$!; PIDS="$A $B $C $D"; timeout 1 tail -f /dev/null
W=$(adj $D); $T/mg --protect
ok "1. the native desktop and Lite's: ended last, as Chromium mode's browser (-800)" $([ "$(adj $A) $(adj $B)" = "-800 -800" ] && echo 1) "$(adj $A) $(adj $B)"
ok "2. a window of the same program that is not the desktop, and another program: as they were" $([ "$(adj $C) $(adj $D)" = "$W $W" ] && echo 1) "$(adj $C) $(adj $D), before $W"
touch $T/go; timeout 1 tail -f /dev/null; K=$(kid $A); L=$(kid $B)
ok "3. what the desktop starts takes its place over at first (what 4 puts right)" $([ "$(adj $K)" = -800 ] && echo 1) "$(adj $K)"
$T/mg --protect
ok "4. ...and is an ordinary program again: the kernel can end a page, not the desktop" $([ "$(adj $K) $(adj $A)" = "0 -800" ] && echo 1) "$(adj $K) $(adj $A)"
ok "5. a place that a program set itself is left alone (Chromium's own for its pages)" $([ "$(adj $L)" = 300 ] && echo 1) "$(adj $L)"
echo -800 > /proc/$D/oom_score_adj; $T/mg --protect
ok "6. ...also one whose parent has gone (started apart from the desktop)" $([ "$(adj $D)" = 0 ] && echo 1) "$(adj $D)"
kill -9 $A $B; pkill -9 -P $A; pkill -9 -P $B; timeout 1 tail -f /dev/null; echo -800 > /proc/$D/oom_score_adj; $T/mg --protect
ok "7. without such a desktop (Chromium mode) nothing of this is done" $([ "$(adj $D)" = -800 ] && echo 1) "$(adj $D)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
