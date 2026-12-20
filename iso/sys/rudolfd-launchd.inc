/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 11, item 5): the
 * accounts' programs started by rudolf-launchd, outside rudolfd's filters
 * rudolf-rootd starts rudolf-launchd before rudolfd and gives rudolfd a descriptor to it (RUDOLF_LAUNCHD_FD, made
 * close-on-exec here, so nothing rudolfd starts has it). A program started through it is the account's own user's, with
 * none of rudolfd's (or the root helpers') system-call filters: Proton's wineserver may read its games' memory
 * (process_vm_readv) and Steam's web helper trace (ptrace), as on any Linux, while rudolfd keeps every layer it has.
 * Without the launcher (an older rudolf-rootd, the host tests' old setups, rudolfd started by hand) and running as root,
 * rudolfd starts the program itself, the same way and with the same checks (no shell); it then carries rudolfd's filters,
 * as every program rudolfd started did before 1.6.4, and the health log says so (when the confinement is not off: ld_say).
 *   ld_start(uid, kind, argv, env, cwd, in, out, err, &p, why, wn)
 *                       0 (p.pid, p.pidfd), RR_REFUSED (why: the launcher's refusal or the same check here), -1 (why)
 *   ld_wait(&p, ms)     its exit status as a shell gives it (0-255, 128+N for signal N; 253: not started), -1 while it
 *                       runs (after ms milliseconds; ms < 0: until it ends); only in the process that started it
 *   ld_kill(&p, sig)    a signal to it by its pidfd (never to a pid that may since be another's); 0, or -1
 *   ld_done(&p)         its descriptors closed (it runs on; its exit status is no longer told)
 *   ld_end_account(uid, sig)   at sign-out: every program the launcher started for that account (their sessions) sent
 *                       SIGTERM or SIGKILL; how many, or -1 (no launcher: the sign-out's own way stays)
 * (rudolfd-launchrun.inc: rudolfd's command lines through these, and ld_privfds_close) */
#include "rudolf-launchd.h"
#include <sys/syscall.h>
#ifndef SYS_pidfd_open
#define SYS_pidfd_open 434
#endif
#ifndef SYS_pidfd_send_signal
#define SYS_pidfd_send_signal 424
#endif
static void health_add(const char *kind, const char *fmt, ...) __attribute__((format(printf, 2, 3)));
static int ld_fd = -1;
#define LD_FN static __attribute__((unused))   /* (the root helpers built from rudolfd.c use only some) */
typedef struct { pid_t pid; int pidfd, ch; } ld_proc;   /* ch: the launcher's pair (the exit status comes there); -1: rudolfd's own child */
static void ld_init(void)
{
	const char *v = getenv("RUDOLF_LAUNCHD_FD");
	if (v && *v) { int f = atoi(v); if (f > 2 && fcntl(f, F_SETFD, FD_CLOEXEC) == 0) ld_fd = f; }
	unsetenv("RUDOLF_LAUNCHD_FD");
	fprintf(stderr, "rudolfd: the accounts' programs %s\n", ld_fd >= 0 ? "through rudolf-launchd (outside rudolfd's filters)" : "started by rudolfd itself (no rudolf-launchd)");
}
/* rudolfd's main, once its confinement is set (filtered: its mode is not "off"): without the launcher, said in the health log */
static int ld_filtered;   /* (set by rudolfd's main only: in the root helpers built from rudolfd.c and in rudolfd's own children
                              started with an option, as --cursor-theme, a program started without the launcher is by design) */
static void ld_say(int filtered)
{
	ld_filtered = filtered;
	if (ld_fd < 0 && filtered) health_add("security", "rudolf-launchd is not running: the accounts' programs are started by rudolfd itself and carry its confinement's filters");
}
LD_FN void ld_proc_clear(ld_proc *p) { p->pid = 0; p->pidfd = -1; p->ch = -1; }
LD_FN int ld_start(unsigned uid, const char *kind, const char *const argv[], const char *const env[], const char *cwd, int in, int out, int err, ld_proc *p, char *why, size_t wn)
{
	ld_proc_clear(p); snprintf(why, wn, "%s", "");
	int na = 0, ne = 0; while (argv && argv[na]) na++; while (env && env[ne]) ne++;
	if (!na || na > RL_MAXARGS || ne > RL_MAXENV) { snprintf(why, wn, "%d arguments and %d environment entries", na, ne); return RR_REFUSED; }
	if (ld_fd >= 0) {
		char msg[RR_MAXMSG]; size_t n = 0; char num[3][24];
		snprintf(num[0], sizeof num[0], "%u", uid); snprintf(num[1], sizeof num[1], "%d", na); snprintf(num[2], sizeof num[2], "%d", ne);
		const char *head[] = { RL_START, num[0], kind ? kind : "", cwd ? cwd : "", num[1] };
#define LD_PUT(s) do { size_t L_ = strlen(s) + 1; if (L_ > RR_MAXARG + 1 || n + L_ > sizeof msg) { snprintf(why, wn, "a request over %d bytes", RR_MAXMSG); return RR_REFUSED; } memcpy(msg + n, s, L_); n += L_; } while (0)
		for (int i = 0; i < 5; i++) LD_PUT(head[i]);
		for (int i = 0; i < na; i++) LD_PUT(argv[i]);
		LD_PUT(num[2]);
		for (int i = 0; i < ne; i++) LD_PUT(env[i]);
#undef LD_PUT
		int sp[2]; if (socketpair(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0, sp)) { snprintf(why, wn, "socketpair: %s", strerror(errno)); return -1; }
		int fds[3] = { in, out, err };
		/* (the request into the pair first, then the pair's other end to the launcher: it never waits for a request) */
		int ok = !rr_send(sp[0], msg, n, fds, 3) && !rr_send(ld_fd, "c", 1, &sp[1], 1); close(sp[1]);
		struct rl_answer a; int pf[1], npf = 0; ssize_t r = -1;
		if (ok) { struct timeval tv = { 10, 0 }; setsockopt(sp[0], SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv); r = rr_recv(sp[0], &a, sizeof a, pf, &npf, 1); }
		if (r != (ssize_t)sizeof a || memcmp(a.magic, RL_ANSWER, 4)) { for (int i = 0; i < npf; i++) close(pf[i]); close(sp[0]); snprintf(why, wn, "rudolf-launchd did not answer");
			static int gone; if (!gone++) health_add("security", "rudolf-launchd did not answer: an account's program (%.40s) was not started", kind ? kind : "?"); return -1; }
		if (a.st) { for (int i = 0; i < npf; i++) close(pf[i]); close(sp[0]); snprintf(why, wn, "%s", a.st == RR_REFUSED ? "refused by rudolf-launchd (the health log says why)" : strerror(a.err)); return a.st == RR_REFUSED ? RR_REFUSED : -1; }
		struct timeval t0 = { 0, 0 }; setsockopt(sp[0], SOL_SOCKET, SO_RCVTIMEO, &t0, sizeof t0);
		p->pid = a.pid; p->pidfd = npf ? pf[0] : -1; p->ch = sp[0];
		return 0;
	}
	/* (no launcher: rudolfd itself, root only, with the same checks) */
	if (geteuid() != 0) { snprintf(why, wn, "no rudolf-launchd, and rudolfd is not root"); return -1; }
	rl_acct ac; char *av[RL_MAXARGS + 1], *ev[RL_MAXENV + 8], eb[4][300];
	for (int i = 0; i <= na; i++) av[i] = (char *)argv[i];
	char *e0[RL_MAXENV + 1]; for (int i = 0; i <= ne; i++) e0[i] = env ? (char *)env[i] : NULL;
	if (rl_account(uid, &ac, why, wn) || rl_check(av, e0, cwd, kind, why, wn)) return RR_REFUSED;
	rl_env_make(&ac, e0, ev, RL_MAXENV + 8, eb);
	pid_t c = fork();
	if (c < 0) { snprintf(why, wn, "fork: %s", strerror(errno)); return -1; }
	if (c == 0) {
		int fd[3] = { in, out, err };
		for (int i = 0; i < 3; i++) if ((fd[i] = fcntl(fd[i], F_DUPFD_CLOEXEC, 10)) < 0) _exit(RR_NOSTART);
		for (int i = 0; i < 3; i++) if (dup2(fd[i], i) < 0) _exit(RR_NOSTART);
		for (int f = 3; f < 1024; f++) close(f);
		sigset_t none; sigemptyset(&none); sigprocmask(SIG_SETMASK, &none, NULL);
		for (int s = 1; s < 65; s++) if (s != SIGKILL && s != SIGSTOP) signal(s, SIG_DFL);
		const char *stage = "its session";
		if (setsid() < 0) goto fail;
		stage = "the account's own user"; if (rl_become(&ac)) goto fail;
		umask(022);
		stage = "its working folder"; if (chdir(cwd)) goto fail;
		stage = "the program"; execve(av[0], av, ev);
	fail:
		dprintf(2, "rudolfd: %s could not be started (%s: %s)\n", av[0], stage, strerror(errno));
		_exit(RR_NOSTART);
	}
	p->pid = c; p->pidfd = (int)syscall(SYS_pidfd_open, c, 0);
	static int said; if (ld_filtered && !said++) health_add("security", "a program of an account's (%.40s) was started by rudolfd itself, with its filters: rudolf-launchd is not running", kind);
	return 0;
}
LD_FN int ld_wait(ld_proc *p, int ms)
{
	if (p->pid <= 0) return -1;
	if (p->ch >= 0) {
		struct pollfd pf = { p->ch, POLLIN, 0 };
		int r; do r = poll(&pf, 1, ms); while (r < 0 && errno == EINTR);
		if (r <= 0) return -1;
		struct rl_answer a; ssize_t n; do n = recv(p->ch, &a, sizeof a, MSG_DONTWAIT); while (n < 0 && errno == EINTR);
		close(p->ch); p->ch = -1;
		if (n != (ssize_t)sizeof a || memcmp(a.magic, RL_EXIT, 4) || a.pid != p->pid) { p->pid = -p->pid; return RR_NOSTART; }   /* (the launcher gone: not known) */
		p->pid = -p->pid; return a.st;
	}
	int st = 0; pid_t w;
	for (int left = ms; ; ) {
		do w = waitpid(p->pid, &st, ms < 0 ? 0 : WNOHANG); while (w < 0 && errno == EINTR);
		if (w == p->pid) break;
		if (w < 0) { p->pid = -p->pid; return RR_NOSTART; }
		if (ms >= 0 && left <= 0) return -1;
		struct timespec ts = { 0, 20 * 1000000L }; nanosleep(&ts, NULL); left -= 20;
	}
	p->pid = -p->pid;
	return WIFEXITED(st) ? WEXITSTATUS(st) : WIFSIGNALED(st) ? 128 + WTERMSIG(st) : RR_NOSTART;
}
LD_FN int ld_kill(ld_proc *p, int sig)
{
	if (p->pidfd >= 0) return syscall(SYS_pidfd_send_signal, p->pidfd, sig, NULL, 0) ? -1 : 0;
	return p->pid > 0 && p->ch < 0 ? kill(p->pid, sig) : -1;   /* (rudolfd's own child, not yet waited for: its pid is still its own) */
}
LD_FN void ld_done(ld_proc *p)
{
	if (p->pidfd >= 0) close(p->pidfd);
	if (p->ch >= 0) close(p->ch);
	p->pidfd = p->ch = -1;
}
LD_FN int ld_end_account(unsigned uid, int sig)
{
	if (ld_fd < 0 || (sig != SIGTERM && sig != SIGKILL)) return -1;
	char msg[64]; int n = snprintf(msg, sizeof msg, "%s%c%u%c%d", RL_END, 0, uid, 0, sig) + 1;
	int sp[2]; if (socketpair(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0, sp)) return -1;
	int ok = !rr_send(sp[0], msg, (size_t)n, NULL, 0) && !rr_send(ld_fd, "c", 1, &sp[1], 1); close(sp[1]);
	struct rl_answer a; ssize_t r = -1;
	if (ok) { struct timeval tv = { 10, 0 }; setsockopt(sp[0], SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof tv); do r = recv(sp[0], &a, sizeof a, 0); while (r < 0 && errno == EINTR); }
	close(sp[0]);
	return r == (ssize_t)sizeof a && !memcmp(a.magic, RL_END, 4) && !a.st ? a.pid : -1;
}

