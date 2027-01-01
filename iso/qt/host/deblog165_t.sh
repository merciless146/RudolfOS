#!/bin/sh
# 1.6.5: the log of a program of Debian's (in memory) has an end: rudolf-debian's own log_watch() on a program that says a line for
# every picture it draws. Past the limit only the last part is kept, the program goes on writing at its new end, a short log is left
# alone, and the watcher ends with the program.   sh deblog165_t.sh
HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d); trap 'rm -rf $T' EXIT; N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
cat > $T/h.c <<X
#define RUDOLF_DEBIAN_NO_MAIN
#include "$HERE/../../sys/rudolf-debian.c"
int main(int c, char **v)   /* LOG SCRIPT */
{
	(void)c; int lf = open(v[1], O_RDWR | O_APPEND | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
	pid_t p = fork(); if (!p) { dup2(lf, 1); dup2(lf, 2); execl("/bin/sh", "sh", "-c", v[2], (char *)NULL); _exit(127); }
	log_watch(lf, p, "no-such-mark"); int st; waitpid(p, &st, 0); return WEXITSTATUS(st);
}
X
gcc -O1 -w -o $T/h $T/h.c -DLOG_MAX=300000 -DLOG_EVERY=1 -lcrypto -ldl || { echo "FAIL build"; exit 1; }
$T/h $T/a.log 'i=0; while [ $i -lt 60 ]; do i=$((i+1)); seq -f "line %.0f of a picture that could not be timed" $((i*1000)) $((i*1000+400)); timeout 0.1 tail -f /dev/null; done; echo THE-END'; r=$?
timeout 1.5 tail -f /dev/null; s=$(stat -c %s $T/a.log)
ok "1. a program that never stops talking: its log stays small (1.1 MB said, $s bytes kept)" "$([ $s -lt 700000 ] && echo 1)" "$s"
ok "2. ...the newest lines are there, and it says that the rest was left out" "$([ "$(tail -1 $T/a.log)" = THE-END ] && head -1 $T/a.log | grep -q 'what came before was left out' && echo 1)" "$(head -2 $T/a.log)"
ok "3. ...whole lines and no gap in it (written at its new end)" "$([ "$(tr -d '\0' < $T/a.log | wc -c)" = $s ] && ! sed 1d $T/a.log | grep -vqE '^line [0-9]+ of a picture that could not be timed$|^THE-END$' && echo 1)" "$(sed 1d $T/a.log | grep -vE '^line [0-9]+ of a' | head -3)"
ok "4. ...and the program never noticed (its own answer, 0)" "$([ $r = 0 ] && echo 1)" $r
$T/h $T/b.log 'echo one; echo two; timeout 2.5 tail -f /dev/null; exit 3'; r=$?
ok "5. a short log is left as it is, and how the program ended is known" "$([ "$(cat $T/b.log | tr '\n' ' ')" = 'one two ' ] && [ $r = 3 ] && echo 1)" "$r $(cat $T/b.log)"
timeout 2.5 tail -f /dev/null; ok "6. the watcher ends with the program" "$(pgrep -f "^$T/h " >/dev/null || echo 1)" "$(pgrep -af "^$T/h ")"
echo "$((N-F))/$N passed"; [ $F = 0 ]
