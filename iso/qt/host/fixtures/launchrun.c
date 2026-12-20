/* 1.6.4 (docs/plan-1.6.4.md Part 11, item 5, step 2): launchd164_t.sh's stand-in for rudolfd for its command lines moved to
 * rudolf-launchd, compiled from rudolfd.c itself (main renamed, as usersapi.c), started by rudolf-rootd as rudolfd is, with
 * rudolfd's layer 1 "on" (LP_CONFINE=on, as launchprobe.c). What it runs is rudolfd's own code: rudolfd-launchrun.inc's
 * ld_run and ld_run_out, and rudolfd-users.inc's au_session_progs (the account's D-Bus, portal and keyring).
 *   launchrun run UID ENVFILE LOG MS PROG ARG...   ld_run: "status N" (LOG "-": /dev/null)
 *   launchrun out UID ENVFILE ERR MS PROG ARG...   ld_run_out (ERR 1: its errors too): "out[...]" and "status N"
 *   launchrun session ID MAP HOMES RUNUSER        au_session_progs for the account ID (its session's file already written,
 *                                                 as drives-home writes it): the file after it; then the account's
 *                                                 programs ended as at sign-out (ld_end_account): "ended N"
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
	printf("usage\n"); return 2;
}
