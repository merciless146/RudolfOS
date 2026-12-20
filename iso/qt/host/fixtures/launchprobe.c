/* 1.6.4 (docs/plan-1.6.4.md Part 11, item 5): launchd164_t.sh's stand-in for rudolfd, started by rudolf-rootd as rudolfd is,
 * with rudolfd's own client of rudolf-launchd (rudolfd-launchd.inc, built in unchanged). With LP_CONFINE=on it first puts
 * on rudolfd's layer 1 (rudolfd-confine-tables.h's CONFINE_TREE_DENY, "on"), as rudolfd does at its start; with
 * LP_HELPER=NAME (the "old way" of the account's session, which drives-home starts inside the drives helper) also that
 * helper's filter (rudolf-rootd-confine.h), and then it asks no launcher (rudolfd's own way, before 1.6.4).
 *   launchprobe seccomp                      its own Seccomp line
 *   launchprobe run UID KID-ARG... [-e ENV]  starts KID (the test's launchkid) for UID, stdout to its own; "status N"
 *   launchprobe raw UID PATH [ENV...]        starts PATH as given (refusals): "started", "refused", "failed"
 *   launchprobe pvm UID KID                  two KIDs for UID: one holds, the other reads its memory: the reader's status
 *   launchprobe signal UID KID               a KID that holds, sent SIGTERM by its pidfd: its status (143)
 *   launchprobe signout UID OTHER KID        two KIDs for UID, one for OTHER; UID's ended (as at sign-out): how many, their
 *                                            statuses, and whether OTHER's still runs
 *   launchprobe caps UID KID                 a KID that holds: its parent's (the launcher's) capabilities, then ended
 *   launchprobe foreign COPY UID KID         a copy of this program at COPY (another file) asks with this one's descriptor
 * Every line on stdout. */
#define _GNU_SOURCE
#include "rudolf-confine.h"
#include <poll.h>
#include <signal.h>
#include <sys/wait.h>
#include <sys/socket.h>
#ifndef RUN
#define RUN "/run/rudolf"
#endif
#ifndef PERSIST
#define PERSIST "/persist"
#endif
#include "rudolfd-confine-tables.h"
#include "rudolf-rootd-confine.h"
static void health_add(const char *kind, const char *fmt, ...) __attribute__((format(printf, 2, 3)));
#include "rudolfd-launchd.inc"
static void health_add(const char *kind, const char *fmt, ...)
{
	char m[600]; va_list a; va_start(a, fmt); vsnprintf(m, sizeof m, fmt, a); va_end(a);
	printf("health %s: %s\n", kind, m); fflush(stdout);
}
static void seccomp_line(const char *who)
{
	FILE *f = fopen("/proc/self/status", "r"); char l[300];
	while (f && fgets(l, sizeof l, f)) if (!strncmp(l, "Seccomp:", 8)) { char *v = l + 8; while (*v == ' ' || *v == '\t') v++; printf("%s seccomp=%s", who, v); }
	if (f) fclose(f);
	fflush(stdout);
}
static const char *ENV0[] = { "LANG=C.UTF-8", NULL };
static int out_fd(void) { return 1; }
static int nul(void) { return open("/dev/null", O_RDONLY | O_CLOEXEC); }
static int go(unsigned uid, const char *const argv[], const char *const env[], int out, ld_proc *p)
{
	char why[300]; int in = nul();
	int r = ld_start(uid, "test", argv, env ? env : ENV0, "/", in, out, 2, p, why, sizeof why);
	close(in);
	if (r) printf("%s: %s\n", r == RR_REFUSED ? "refused" : "failed", why);
	fflush(stdout); return r;
}
int main(int argc, char **argv)
{
	setvbuf(stdout, NULL, _IOLBF, 0);
	ld_init(); ld_say(1);   /* (as rudolfd with its confinement on) */
	printf("launcher=%s\n", ld_fd >= 0 ? "yes" : "no");
	const char *cm = getenv("LP_CONFINE");
	if (cm && !strcmp(cm, "on")) {
		int nd = 0, nd32 = 0; while (CONFINE_TREE_DENY[nd] >= 0) nd++; while (CONFINE_TREE_DENY32[nd32] >= 0) nd32++;
		if (cf_seccomp(CONFINE_TREE_DENY, nd, CONFINE_TREE_DENY32, nd32, 0, CF_ON)) { printf("layer 1 could not be put on\n"); return 1; }
	}
	const char *hp = getenv("LP_HELPER");
	if (hp && *hp) {   /* (as rudolf-rootd's helper_confine does for that helper, "on"; then rudolfd's own way, no launcher) */
		int deny[sizeof CF_HELPER_DENY / sizeof CF_HELPER_DENY[0]], n = 0;
		for (int i = 0; CF_HELPER_DENY[i] >= 0; i++) { int ok = 0; for (int k = 0; HELPER_ALLOW[k].name; k++) if (HELPER_ALLOW[k].nr == CF_HELPER_DENY[i] && !strcmp(HELPER_ALLOW[k].name, hp)) ok = 1; if (!ok) deny[n++] = CF_HELPER_DENY[i]; }
		int d32[sizeof CF_HELPER_DENY32 / sizeof CF_HELPER_DENY32[0]], n32 = 0;
		for (int i = 0; CF_HELPER_DENY32[i].nr32 >= 0; i++) d32[n32++] = CF_HELPER_DENY32[i].nr32;
		if (cf_seccomp(deny, n, d32, n32, 0, CF_ON)) { printf("the helper's filter could not be put on\n"); return 1; }
		if (ld_fd >= 0) close(ld_fd);
		ld_fd = -1; printf("launcher=no (the helper's old way)\n");
	}
	seccomp_line("probe");
	if (argc < 2) return 2;
	const char *c = argv[1];
	if (!strcmp(c, "seccomp")) return 0;
	if (!strcmp(c, "run") && argc >= 4) {
		const char *av[64], *ev[64]; int na = 0, ne = 0;
		for (int i = 3; i < argc && na < 62 && ne < 62; i++) { if (!strcmp(argv[i], "-e") && i + 1 < argc) ev[ne++] = argv[++i]; else av[na++] = argv[i]; }
		av[na] = NULL; ev[ne] = NULL;
		ld_proc p; if (go((unsigned)atoi(argv[2]), av, ne ? ev : NULL, out_fd(), &p)) return 0;
		printf("started pid=%d pidfd=%s\n", (int)p.pid, p.pidfd >= 0 ? "yes" : "no");
		printf("status %d\n", ld_wait(&p, 20000)); ld_done(&p); return 0;
	}
	if (!strcmp(c, "raw") && argc >= 4) {
		const char *av[] = { argv[3], "status", NULL }, *ev[64]; int ne = 0;
		for (int i = 4; i < argc && ne < 62; i++) ev[ne++] = argv[i];
		ev[ne] = NULL;
		ld_proc p; if (go((unsigned)atoi(argv[2]), av, ne ? ev : NULL, out_fd(), &p)) return 0;
		printf("started\nstatus %d\n", ld_wait(&p, 20000)); ld_done(&p); return 0;
	}
	if (!strcmp(c, "pvm") && argc >= 4) {
		unsigned u = (unsigned)atoi(argv[2]); int pp[2]; if (pipe2(pp, O_CLOEXEC)) return 1;
		const char *ha[] = { argv[3], "hold", NULL }; ld_proc h, rd;
		if (go(u, ha, NULL, pp[1], &h)) return 0;
		close(pp[1]);
		char addr[64] = ""; struct pollfd pf = { pp[0], POLLIN, 0 }; ssize_t n = poll(&pf, 1, 10000) > 0 ? read(pp[0], addr, sizeof addr - 1) : -1;
		if (n <= 0) { printf("the holder said nothing\n"); ld_kill(&h, SIGKILL); return 0; }
		addr[n] = 0; addr[strcspn(addr, "\n")] = 0;
		char pid[16]; snprintf(pid, sizeof pid, "%d", (int)h.pid);
		const char *ra[] = { argv[3], "read", pid, addr, NULL };
		if (!go(u, ra, NULL, out_fd(), &rd)) { printf("reader status %d\n", ld_wait(&rd, 20000)); ld_done(&rd); }
		ld_kill(&h, SIGKILL); printf("holder status %d\n", ld_wait(&h, 20000)); ld_done(&h); return 0;
	}
	if (!strcmp(c, "signal") && argc >= 4) {
		const char *ha[] = { argv[3], "hold", NULL }; ld_proc h; int pp[2]; if (pipe2(pp, O_CLOEXEC)) return 1;
		if (go((unsigned)atoi(argv[2]), ha, NULL, pp[1], &h)) return 0;
		close(pp[1]); char b[64]; struct pollfd pf = { pp[0], POLLIN, 0 }; if (poll(&pf, 1, 10000) > 0 && read(pp[0], b, sizeof b) > 0) {}
		printf("still running: %s\n", ld_wait(&h, 300) == -1 ? "yes" : "no");
		printf("signalled by its pidfd: %s\n", h.pidfd >= 0 && !ld_kill(&h, SIGTERM) ? "yes" : "no");
		printf("status %d\n", ld_wait(&h, 20000)); ld_done(&h); return 0;
	}
	if (!strcmp(c, "signout") && argc >= 5) {
		unsigned u = (unsigned)atoi(argv[2]), o = (unsigned)atoi(argv[3]); const char *ha[] = { argv[4], "hold", NULL };
		ld_proc a, b, x; int pp[2]; if (pipe2(pp, O_CLOEXEC)) return 1;
		if (go(u, ha, NULL, pp[1], &a) || go(u, ha, NULL, pp[1], &b) || go(o, ha, NULL, pp[1], &x)) return 0;
		close(pp[1]); char buf[256]; size_t got = 0; int lines = 0;
		while (lines < 3) { struct pollfd pf = { pp[0], POLLIN, 0 }; if (poll(&pf, 1, 10000) <= 0) break; ssize_t n = read(pp[0], buf + got, sizeof buf - 1 - got); if (n <= 0) break; for (ssize_t i = 0; i < n; i++) if (buf[got + i] == '\n') lines++; got += (size_t)n; }
		printf("ended %d\n", ld_end_account(u, SIGTERM));
		printf("statuses %d %d\n", ld_wait(&a, 20000), ld_wait(&b, 20000));
		printf("other still running: %s\n", ld_wait(&x, 300) == -1 ? "yes" : "no");
		ld_kill(&x, SIGKILL); ld_wait(&x, 20000); ld_done(&a); ld_done(&b); ld_done(&x); return 0;
	}
	if (!strcmp(c, "caps") && argc >= 4) {   /* (track L's review of #1366: the launcher's own capabilities cut) */
		const char *ha[] = { argv[3], "hold", NULL }; ld_proc h; int pp[2]; if (pipe2(pp, O_CLOEXEC)) return 1;
		if (go((unsigned)atoi(argv[2]), ha, NULL, pp[1], &h)) return 0;
		close(pp[1]); char b[64]; struct pollfd pf = { pp[0], POLLIN, 0 }; if (poll(&pf, 1, 10000) > 0 && read(pp[0], b, sizeof b) > 0) {}
		char p[64], l[300]; int par = 0; snprintf(p, sizeof p, "/proc/%d/status", (int)h.pid);
		FILE *f = fopen(p, "r"); while (f && fgets(l, sizeof l, f)) if (!strncmp(l, "PPid:", 5)) par = atoi(l + 5);
		if (f) fclose(f);
		snprintf(p, sizeof p, "/proc/%d/status", par); f = fopen(p, "r");
		while (f && fgets(l, sizeof l, f)) if (!strncmp(l, "Cap", 3) || !strncmp(l, "Uid:", 4)) { char *v = strchr(l, ':'); *v++ = 0; while (*v == ' ' || *v == '\t') v++; v[strcspn(v, "\n")] = 0; for (char *t = v; *t; t++) if (*t == '\t') *t = ' '; printf("launcher %s=%s\n", l, v); }
		if (f) fclose(f);
		ld_kill(&h, SIGKILL); ld_wait(&h, 20000); ld_done(&h); return 0;
	}
	if (!strcmp(c, "foreign") && argc >= 5) {
		if (ld_fd < 0) { printf("no launcher\n"); return 0; }
		int f = fcntl(ld_fd, F_DUPFD, 3); char v[16]; snprintf(v, sizeof v, "%d", f); setenv("RUDOLF_LAUNCHD_FD", v, 1);
		char *na[] = { argv[2], "run", argv[3], argv[4], "status", NULL };
		execv(argv[2], na); printf("exec: %s\n", strerror(errno)); return 1;
	}
	printf("usage\n"); return 2;
}
