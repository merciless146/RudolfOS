#!/bin/sh
# 1.6.4 (the owner, 2026-12-01, on the Dell: "I have npm installing on the Dell laptop with the terminal minimized. The loading
# visual is not showing on the taskbar button for it"): the Linux terminal says whether a command is running, so its minimized
# taskbar button shows the creeping fill (tbprog61.js). rudolf-debian's terminal server answers each read with "OFFSET BUSY":
# t_fg, the terminal's foreground process group against its session, asked on the master side. Here t_fg itself, taken from
# rudolf-debian.c as it is, is built into a small program that holds a real interactive bash on a pty, as the server does (the
# sandbox needs Debian's tree, so the server itself is not started): 0 at the prompt, 1 while a command runs (in the
# foreground, and a pipeline), 0 again after it, 0 for a command sent to the background with &, 0 once the shell has ended.
# And rudolfd passes it on as term/read's "busy".   Needs gcc and bash.   sh termbusy164_t.sh
for t in gcc bash; do command -v $t >/dev/null || { echo "SKIP: needs $t"; exit 0; }; done
HERE=$(cd "$(dirname "$0")" && pwd); SYS=$HERE/../../sys; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1${3:+ - $3}"; F=$((F+1)); fi; }
{ printf '#define _GNU_SOURCE\n#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n#include <unistd.h>\n#include <termios.h>\n#include <pty.h>\n#include <poll.h>\n#include <sys/wait.h>\n'
  sed -n '/^static int t_m = -1;$/p; /^static int t_fg(int done)/p' $SYS/rudolf-debian.c
  cat <<'X'
static void drain(int m, int ms) { char b[4096]; struct pollfd p = {m, POLLIN, 0}; for (int t = 0; t < ms; t += 50) if (poll(&p, 1, 50) > 0 && read(m, b, sizeof b) <= 0) return; }
static void say(int m, const char *s) { if (write(m, s, strlen(s)) < 0) {} }
int main(void)
{
	int m; pid_t sh = forkpty(&m, NULL, NULL, NULL); if (sh < 0) return 1;
	if (!sh) { setenv("PS1", "$ ", 1); execlp("bash", "bash", "--norc", "--noprofile", "-i", (char *)NULL); _exit(127); }
	t_m = m; drain(m, 800);
	printf("prompt %d\n", t_fg(0));
	say(m, "sleep 2\n"); drain(m, 600); printf("running %d\n", t_fg(0)); drain(m, 2200); printf("after %d\n", t_fg(0));
	say(m, "sleep 2 | cat\n"); drain(m, 600); printf("pipeline %d\n", t_fg(0)); drain(m, 2200); printf("after2 %d\n", t_fg(0));
	say(m, "sleep 2 &\n"); drain(m, 600); printf("background %d\n", t_fg(0));
	say(m, "exit\n"); drain(m, 2600); printf("ended %d\n", t_fg(1));
	waitpid(sh, NULL, 0); return 0;
}
X
} > $W/t.c
gcc -O2 -Wall -o $W/t $W/t.c -lutil 2>$W/err || { echo "FAIL build: $(head -c 400 $W/err)"; exit 1; }
o=$($W/t 2>&1 | tr '\n' ' ')
ok "1. t_fg, as rudolf-debian.c has it: 0 at the prompt, 1 while a command runs, 0 again after it" "$(echo "$o" | grep -q 'prompt 0 running 1 after 0' && echo 1)" "$o"
ok "2. ...1 for a pipeline in the foreground, 0 for a command sent to the background (&), 0 once the shell has ended" "$(echo "$o" | grep -q 'pipeline 1 after2 0 background 0 ended 0' && echo 1)" "$o"
ok "3. the server sends it after each read's offset; rudolfd passes it on as term/read's busy (true only for 1)" "$(grep -q 'dprintf(fd, "%lld %d\\n", tend, t_fg(done));' $SYS/rudolf-debian.c && grep -q '"busy\\":%s' $SYS/rudolfd.c && grep -q "bz && bz\[1\] == '1' ? \"true\" : \"false\"" $SYS/rudolfd.c && echo 1)"
echo "$((N-F))/$N passed"; [ $F = 0 ]
