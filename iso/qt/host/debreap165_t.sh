#!/bin/sh
# 1.6.5 (the owner's ThinkPad, 2026-12-28): Debian's pid 1 (rudolf-debian.c's keeper) clears away every process that ends inside, also after a moment
# with none. rudolf-debian.c's own reap_all() as pid 1 of a PID namespace made here; processes left behind by their parents, in two lots.
#   sudo sh debreap165_t.sh [SYSDIR]        (root, for the namespace; gcc). DEBREAP_OLD=1: the loop as it was before, which must fail
HERE=$(cd "$(dirname "$0")" && pwd); SYS=${1:-$HERE/../../sys}; T=$(mktemp -d /tmp/debreap165.XXXXXX); trap 'rm -rf $T' EXIT
[ "$(id -u)" = 0 ] || { echo "SKIP: needs root"; exit 0; }
cat > $T/t.c <<'C'
#define main rudolf_debian_main
#include "rudolf-debian.c"
#undef main
static int count(char want, int *all)
{
	int n = 0; *all = 0; DIR *d = opendir("/proc"); struct dirent *e;
	while (d && (e = readdir(d))) { int p = atoi(e->d_name); if (p < 1) continue; char f[64], b[400] = ""; snprintf(f, sizeof f, "/proc/%d/stat", p);
		int h = open(f, O_RDONLY); if (h < 0) continue; if (read(h, b, sizeof b - 1) < 0) b[0] = 0; close(h); char *q = strrchr(b, ')'); if (!q) continue; (*all)++; if (q[2] == want) n++; }
	if (d) closedir(d); return n;
}
/* n processes that outlive their parent, so that pid 1 gets them, and end */
static void lot(int n) { for (int i = 0; i < n; i++) { pid_t p = fork(); if (!p) { if (!fork()) { usleep(50000); _exit(0); } _exit(0); } waitpid(p, NULL, 0); } usleep(400000); }
int main(void)
{
	int s[2]; if (pipe(s) || unshare(CLONE_NEWPID | CLONE_NEWNS)) { perror("unshare"); return 2; }
	pid_t k = fork();
	if (!k) { mount(NULL, "/", NULL, MS_REC | MS_PRIVATE, NULL); mount("proc", "/proc", "proc", 0, NULL); char c = 1; if (write(s[1], &c, 1)) {}
#ifdef OLD
		for (;;) { if (wait(NULL) < 0 && errno == ECHILD) pause(); }
#else
		reap_all();
#endif
	}
	char c; if (read(s[0], &c, 1) != 1) return 2; usleep(300000);   /* (pid 1 has no child yet: it sleeps) */
	pid_t w = fork();   /* (unshare: the children of this process are inside, and /proc is theirs) */
	if (!w) { int all, z; lot(40); z = count('Z', &all); printf("first %d of %d\n", z, all); usleep(300000); lot(40); z = count('Z', &all); printf("second %d of %d\n", z, all); fflush(stdout); _exit(0); }
	int st; waitpid(w, &st, 0); kill(k, SIGKILL); return WIFEXITED(st) ? WEXITSTATUS(st) : 4;
}
C
gcc -O2 -w ${DEBREAP_OLD:+-DOLD} -I$SYS -o $T/t $T/t.c -lcrypto 2>$T/e || { head -20 $T/e; echo "FAIL build"; exit 1; }
O=$($T/t); N=0; F=0
ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $3"; F=$((F+1)); fi; }
ok "1. 40 processes left behind have ended: none stays in the list" "$(echo "$O" | grep -q '^first 0 ' && echo 1)" "$O"
ok "2. 40 more, after a moment with none: none stays" "$(echo "$O" | grep -q '^second 0 ' && echo 1)" "$O"
echo "$((N-F))/$N passed"; [ $F = 0 ]
