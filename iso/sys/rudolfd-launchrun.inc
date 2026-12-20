/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 11, item 5, step 2):
 * rudolfd's `su ACCOUNT -c '...'` command lines as argv and an environment, through rudolf-launchd (rudolfd-launchd.inc)
 *   ld_run(uid, kind, argv, envfile, log, ms, end)   what `su ACCOUNT -c 'set -a; . ENVFILE;
 *                       set +a; exec ARGV...' </dev/null >>LOG 2>&1` did, without a shell: ld_start with the environment
 *                       su gave (ld_env_build), standard input /dev/null, output and errors appended to LOG (NULL:
 *                       /dev/null); ms: how long it is waited for (0: not at all, it runs on; -1: until it ends; past ms:
 *                       124, as `timeout` gave, and with end it is ended, TERM then KILL, as `timeout` did; without, it
 *                       is let run: in a narrow request, whose filter has no signal to send, as a sign-in's or a
 *                       sign-out's, where what is left is ended with the account's programs). Its exit status, or -1
 *   ld_run_out(...)     the same with its output (and its errors with err_too) read back, as popen did (let run past ms)
 *   ld_privfds_close()  in a child of rudolfd's that becomes another user: its descriptors to rudolf-launchd and
 *                       rudolf-rootd closed, so that the child cannot ask either (track L's review of #1366) */
#include <poll.h>
/* in a child of rudolfd's that is to become another user (or run another's code): rudolf-launchd's and rudolf-rootd's
   descriptors closed. Both are close-on-exec, so a program the child execs never has them; this is for a child that runs
   rudolfd's own code after its change of user (File Explorer's requests, the game library's copy, the Library's runs),
   which must not be able to ask either for anything (the review of #1366, 2026-12-19) */
static void ld_privfds_close(void)
{
	if (ld_fd >= 0) { close(ld_fd); ld_fd = -1; }
	if (root_fd >= 0) { close(root_fd); root_fd = -1; }
}

/* ---- 1.6.4 (Part 11, item 5, step 2): rudolfd's `su ACCOUNT -c '...'` command lines as argv and an environment */
/* the environment busybox's su gave: rudolfd's own (su kept it), but HOME, SHELL, USER and LOGNAME (su set them: the launcher
   does, from the account), the loader's LD_* (refused by the launcher) and rudolfd's descriptors' numbers; then the session
   file's NAME=VALUE lines (`set -a; . FILE; set +a`: each one exported; a value taken as it is written, never expanded);
   later entries replace earlier ones of the same name. NULL-ended in e->v; free with ld_env_free. */
typedef struct { char *v[RL_MAXENV + 1]; int n; } ld_env;
static int ld_env_name(const char *s, size_t *nl)
{
	const char *q = strchr(s, '='); if (!q || q == s || (size_t)(q - s) > 128 || (*s >= '0' && *s <= '9')) return 0;
	for (const char *c = s; c < q; c++) if (!((*c >= 'A' && *c <= 'Z') || (*c >= 'a' && *c <= 'z') || (*c >= '0' && *c <= '9') || *c == '_')) return 0;
	*nl = (size_t)(q - s); return 1;
}
LD_FN void ld_env_set(ld_env *e, const char *kv)
{
	size_t nl; if (!kv || !ld_env_name(kv, &nl) || strlen(kv) > 2048) return;
	if (!strncmp(kv, "LD_", 3) || (!strncmp(kv, "RUDOLF_", 7) && strstr(kv, "_FD="))) return;
	char *d = strdup(kv); if (!d) return;
	for (int i = 0; i < e->n; i++) if (!strncmp(e->v[i], kv, nl + 1)) { free(e->v[i]); e->v[i] = d; return; }
	if (e->n < RL_MAXENV) { e->v[e->n++] = d; e->v[e->n] = NULL; } else free(d);
}
LD_FN void ld_env_free(ld_env *e) { for (int i = 0; i < e->n; i++) free(e->v[i]); e->n = 0; e->v[0] = NULL; }
LD_FN void ld_env_build(ld_env *e, const char *file)
{
	extern char **environ;
	e->n = 0; e->v[0] = NULL;
	static const char *const SU[] = { "HOME=", "SHELL=", "USER=", "LOGNAME=", NULL };
	for (char **p = environ; p && *p; p++) { int skip = 0; for (int i = 0; SU[i]; i++) if (!strncmp(*p, SU[i], strlen(SU[i]))) skip = 1; if (!skip) ld_env_set(e, *p); }
	char *t = file ? slurp(file, NULL) : NULL;
	for (char *l = t, *nx; l && *l; l = nx) {
		nx = strchr(l, '\n'); if (nx) *nx++ = 0; else nx = l + strlen(l);
		ld_env_set(e, l);
	}
	free(t);
}
static int ld_nul(int wr) { return open("/dev/null", (wr ? O_WRONLY : O_RDONLY) | O_CLOEXEC); }
/* the program's end awaited up to ms (as `timeout`: past it 124, and with end: TERM, then KILL 2 s later) */
static int ld_reap(ld_proc *p, int ms, int end)
{
	int st = ld_wait(p, ms);
	if (st == -1 && ms >= 0) { if (end) { ld_kill(p, SIGTERM); if (ld_wait(p, 2000) == -1) { ld_kill(p, SIGKILL); ld_wait(p, 5000); } } st = 124; }
	ld_done(p); return st;
}
LD_FN int ld_run(unsigned uid, const char *kind, const char *const argv[], const char *envfile, const char *log, int ms, int end)
{
	int in = ld_nul(0), out = log ? open(log, O_WRONLY | O_CREAT | O_APPEND | O_NOFOLLOW | O_CLOEXEC, 0644) : ld_nul(1);
	if (out < 0 && log) out = ld_nul(1);
	if (in < 0 || out < 0) { if (in >= 0) close(in); if (out >= 0) close(out); return -1; }
	ld_env e; ld_env_build(&e, envfile);
	ld_proc p; char why[300]; int r = ld_start(uid, kind, argv, (const char *const *)e.v, "/", in, out, out, &p, why, sizeof why);
	ld_env_free(&e); close(in); close(out);
	if (r) { fprintf(stderr, "rudolfd: %s (an account's program) was not started: %s\n", kind, why); return -1; }
	if (!ms) { ld_done(&p); return 0; }
	return ld_reap(&p, ms, end);
}
LD_FN char *ld_run_out(unsigned uid, const char *kind, const char *const argv[], const char *envfile, int err_too, int ms, int *status)
{
	str s = {0}; sadd(&s, "%s", ""); if (status) *status = -1;
	int po[2]; if (pipe2(po, O_CLOEXEC)) return s.b;
	int in = ld_nul(0), er = err_too ? po[1] : ld_nul(1);
	if (in < 0 || er < 0) { if (in >= 0) close(in); if (er >= 0 && er != po[1]) close(er); close(po[0]); close(po[1]); return s.b; }
	ld_env e; ld_env_build(&e, envfile);
	ld_proc p; char why[300]; int r = ld_start(uid, kind, argv, (const char *const *)e.v, "/", in, po[1], er, &p, why, sizeof why);
	ld_env_free(&e); close(in); if (er != po[1]) close(er); close(po[1]);
	if (r) { close(po[0]); fprintf(stderr, "rudolfd: %s (an account's program) was not started: %s\n", kind, why); return s.b; }
	char b[4096]; struct timespec t0; clock_gettime(CLOCK_MONOTONIC, &t0);
	for (;;) {
		struct timespec t1; clock_gettime(CLOCK_MONOTONIC, &t1);
		long left = ms < 0 ? -1 : ms - ((t1.tv_sec - t0.tv_sec) * 1000 + (t1.tv_nsec - t0.tv_nsec) / 1000000);
		if (ms >= 0 && left <= 0) break;
		struct pollfd pf = { po[0], POLLIN, 0 }; int k = poll(&pf, 1, left < 0 ? -1 : (int)left);
		if (k < 0 && errno == EINTR) continue;
		if (k <= 0) break;
		ssize_t n = read(po[0], b, sizeof b - 1); if (n < 0 && errno == EINTR) continue;
		if (n <= 0) break;
		if (s.n < (1u << 20)) { b[n] = 0; sadd(&s, "%s", b); }
	}
	close(po[0]);
	int st = ld_reap(&p, 2000, 0); if (status) *status = st;
	return s.b;
}
