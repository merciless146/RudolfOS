/* 1.6.4 (docs/plan-1.6.4.md Part 11, item 5, step 2): launchd164_t.sh's stand-in for rudolfd for its command lines moved to
 * rudolf-launchd, compiled from rudolfd.c itself (main renamed, as usersapi.c), started by rudolf-rootd as rudolfd is, with
 * rudolfd's layer 1 "on" (LP_CONFINE=on, as launchprobe.c). What it runs is rudolfd's own code: rudolfd-launchrun.inc's
 * ld_run and ld_run_out, and rudolfd-users.inc's au_session_progs (the account's D-Bus, portal and keyring).
 *   launchrun run UID ENVFILE LOG MS PROG ARG...   ld_run: "status N" (LOG "-": /dev/null)
 *   launchrun out UID ENVFILE ERR MS PROG ARG...   ld_run_out (ERR 1: its errors too): "out[...]" and "status N"
 *   launchrun session ID MAP HOMES RUNUSER        au_session_progs for the account ID (its session's file already written,
 *                                                 as drives-home writes it): the file after it; then the account's
 *                                                 programs ended as at sign-out (ld_end_account): "ended N"
 * (step 2's second part: rudolfd.c's places)
 *   launchrun acct NAME                           ld_acct_uid: "acct N"
 *   launchrun spawn UID ENVFILE LOG PROG ARG...    ld_spawn (extra: XTRA=1): "pid N" (-1: not started)
 *   launchrun group UID PROG ARG...               ld_start, then ld_kill_group(SIGTERM) after 1 s: "status N"
 *   launchrun job UID PROG ARG...                 start_job_as (extra: GAMES_TMP=/g): job.status and job.log once it ends
 *   launchrun pkg ID MAP HOMES RUNUSER ACTION QUERY   rudolfd's own api_pkg (exec or run) for the signed-in account ID
 *                                                 (HOME_SESSION written): the reply's body; for run, native.pid's pid
 * Every line on stdout. */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
int main(int argc, char **argv)
{
	setvbuf(stdout, NULL, _IOLBF, 0);
	ld_init();
	printf("launcher=%s\n", ld_fd >= 0 ? "yes" : "no");
	const char *cm = getenv("LP_CONFINE");
	if (cm && !strcmp(cm, "on")) {
		int nd = 0, nd32 = 0; while (CONFINE_TREE_DENY[nd] >= 0) nd++; while (CONFINE_TREE_DENY32[nd32] >= 0) nd32++;
		if (cf_seccomp(CONFINE_TREE_DENY, nd, CONFINE_TREE_DENY32, nd32, 0, CF_ON)) { printf("layer 1 could not be put on\n"); return 1; }
	}
	{ FILE *f = fopen("/proc/self/status", "r"); char l[300]; while (f && fgets(l, sizeof l, f)) if (!strncmp(l, "Seccomp:", 8)) printf("rudolfd seccomp=%d\n", atoi(l + 8)); if (f) fclose(f); }
	if (argc >= 7 && (!strcmp(argv[1], "run") || !strcmp(argv[1], "out"))) {
		unsigned uid = (unsigned)atoi(argv[2]); int ms = atoi(argv[5]);
		const char *env = strcmp(argv[3], "-") ? argv[3] : NULL;
		const char *av[64]; int n = 0; for (int i = 6; i < argc && n < 63; i++) av[n++] = argv[i];
		av[n] = NULL;
		if (!strcmp(argv[1], "run")) { printf("status %d\n", ld_run(uid, "test", av, env, strcmp(argv[4], "-") ? argv[4] : NULL, ms, 1)); return 0; }
		int st = -2; char *o = ld_run_out(uid, "test", av, env, !strcmp(argv[4], "1"), ms, &st);
		printf("out[%s]\nstatus %d\n", o, st); free(o); return 0;
	}
	if (argc == 6 && !strcmp(argv[1], "session")) {
		au_on = 1; snprintf(au_map, sizeof au_map, "%s", argv[3]); snprintf(au_homes, sizeof au_homes, "%s", argv[4]); snprintf(au_runuser, sizeof au_runuser, "%s", argv[5]);
		unsigned uid = au_uid(argv[2]); printf("uid %u\n", uid);
		au_session_progs(argv[2]);
		char *e = slurp(AU_ENV, NULL); printf("env[%s]\n", e ? e : ""); free(e);
		au_session_progs(argv[2]);   /* (again: the bus is not started twice) */
		struct timespec ts = { 1, 0 }; nanosleep(&ts, NULL);
		printf("ended %d\n", ld_end_account(uid, SIGTERM));
		return 0;
	}
	if (argc == 3 && !strcmp(argv[1], "acct")) { printf("acct %u\n", ld_acct_uid(argv[2])); return 0; }
	if (argc >= 6 && !strcmp(argv[1], "spawn")) {
		const char *av[64]; int n = 0; for (int i = 5; i < argc && n < 63; i++) av[n++] = argv[i];
		av[n] = NULL; static const char *const EX[] = { "XTRA=1", NULL };
		printf("pid %d\n", (int)ld_spawn((unsigned)atoi(argv[2]), "test", av, strcmp(argv[3], "-") ? argv[3] : NULL, EX, strcmp(argv[4], "-") ? argv[4] : NULL));
		return 0;
	}
	if (argc >= 4 && !strcmp(argv[1], "group")) {
		const char *av[64]; int n = 0; for (int i = 3; i < argc && n < 63; i++) av[n++] = argv[i];
		av[n] = NULL; static const char *const EV[] = { "PATH=/usr/bin:/bin", NULL };
		int in = ld_nul(0), out = ld_nul(1); ld_proc p; char why[300];
		if (ld_start((unsigned)atoi(argv[2]), "test", av, EV, "/", in, out, out, &p, why, sizeof why)) { printf("not started: %s\n", why); return 0; }
		close(in); close(out);
		struct timespec ts = { 1, 0 }; nanosleep(&ts, NULL);
		printf("pgid %d\n", (int)getpgid(p.pid) == (int)p.pid);
		ld_kill_group(&p, SIGTERM); printf("status %d\n", ld_wait(&p, 5000)); ld_done(&p);
		printf("after %d\n", ld_kill_group(&p, SIGTERM));   /* (its pidfd closed, it waited for: nothing signalled) */
		return 0;
	}
	if (argc >= 4 && !strcmp(argv[1], "job")) {
		const char *av[64]; int n = 0; for (int i = 3; i < argc && n < 63; i++) av[n++] = argv[i];
		av[n] = NULL; static const char *const EX[] = { "GAMES_TMP=/g", NULL };
		mkdir(RUN, 0755);
		start_job_as("test-job", (unsigned)atoi(argv[2]), av, EX);
		printf("running %d\n", job_running());
		for (int i = 0; i < 200 && access(RUN "/job.status", F_OK); i++) { struct timespec ts = { 0, 50000000 }; nanosleep(&ts, NULL); }
		char *st = slurp(RUN "/job.status", NULL), *lg = slurp(RUN "/job.log", NULL), *nm = slurp(RUN "/job.name", NULL);
		printf("name %s\njob.status %s", nm ? nm : "", st ? st : "-\n"); printf("job.log[%s]\n", lg ? lg : ""); printf("running %d\n", job_running());
		free(st); free(lg); free(nm); return 0;
	}
	if (argc == 8 && !strcmp(argv[1], "pkg")) {
		au_on = 1; snprintf(au_map, sizeof au_map, "%s", argv[3]); snprintf(au_homes, sizeof au_homes, "%s", argv[4]); snprintf(au_runuser, sizeof au_runuser, "%s", argv[5]);
		write_str(HOME_SESSION, argv[2]);
		int sv[2]; if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, sv)) return 1;
		static struct req r; r.fd = sv[0]; snprintf(r.method, sizeof r.method, "POST"); snprintf(r.query, sizeof r.query, "%s", argv[7]);
		api_pkg(&r, argv[6]); close(sv[0]);
		char b[65536]; size_t n = 0; ssize_t k; while (n < sizeof b - 1 && (k = read(sv[1], b + n, sizeof b - 1 - n)) > 0) n += (size_t)k;
		b[n] = 0; char *body = strstr(b, "\r\n\r\n"); printf("reply %s\n", body ? body + 4 : b);
		if (!strcmp(argv[6], "run")) {   /* (then ended as native/stop ends it: its group) */
			char *pf = slurp(RUN "/native.pid", NULL); int np = pf ? atoi(pf) : 0; free(pf); printf("native.pid %d\n", np);
			struct timespec ts = { 1, 0 }; nanosleep(&ts, NULL);
			char f[64], l[300]; snprintf(f, sizeof f, "/proc/%d/status", np); FILE *st = np > 1 ? fopen(f, "r") : NULL; unsigned u = 0; int sc = -1;
			while (st && fgets(l, sizeof l, st)) { if (!strncmp(l, "Uid:", 4)) u = (unsigned)atoi(l + 4); if (!strncmp(l, "Seccomp:", 8)) sc = atoi(l + 8); }
			if (st) fclose(st);
			printf("native uid=%u seccomp=%d leader=%d\n", u, sc, np > 1 && getpgid(np) == np);
			char *lg = slurp(RUN "/native.log", NULL); printf("native.log[%s]\n", lg ? lg : ""); free(lg);
			if (np > 1) { kill(-np, SIGTERM); printf("stopped %d\n", kill(np, 0) == 0 ? 0 : 1); }
		}
		return 0;
	}
	printf("usage\n"); return 2;
}
