/* rudolf-svchook.h (1.6.5, docs/plan-1.6.5.md Part 10, item 1; included by rudolf-debian.c only): services inside Debian. The program that runs
 * them is rudolf-svc.c, inside Debian; here it is given to Debian, told to start what the signed-in account enabled, and told to end
 * all before Debian stops. Nothing of it runs outside Debian's namespaces, and with nothing enabled nothing is started.
 * SPDX-License-Identifier: GPL-2.0-or-later */
#ifndef SVC_BIN
#define SVC_BIN "/usr/lib/rudolf/rudolf-svc"
#endif
#define SVC_IN "/run/rudolf-os/svc"   /* its place inside */
#define SVC_ENDS 50                   /* tenths of a second the services are given to end before Debian is stopped */
static int svc_ro(const char *p) { return bindmnt(SVC_BIN, p, 0) ? -1 : mount(NULL, p, NULL, MS_REMOUNT | MS_BIND | MS_RDONLY, NULL); }
/* (the keeper, before it is ready) the program, and systemctl before Debian's own in PATH; one the person put there is left alone */
static void svc_bind(void)
{
	const char *p = ROOT "/usr/local/bin/systemctl"; struct stat st; if (access(SVC_BIN, X_OK)) return;
	mkdirs(ROOT "/run/rudolf-os", 0755); svc_ro(ROOT SVC_IN);
	mkdirs(ROOT "/usr/local/bin", 0755); if (!lstat(p, &st) && !(S_ISREG(st.st_mode) && !st.st_size)) return;   /* (the empty file is this bind's own place) */
	svc_ro(p);
}
static pid_t enter(int root, const char *cwd);
static pid_t enter_k;   /* enter: into this one, already running, without starting it */
static int nonet, cage_ns; static const char *only_dir;   /* (rudolf-debian.c's, for the program it was asked to run: never for these) */
static pid_t svc_enter(pid_t k, int root, const char *what)
{
	int n = nonet, g = cage_ns; const char *o = only_dir; nonet = cage_ns = 0; only_dir = NULL; enter_k = k;
	pid_t c = enter(root, NULL);
	if (!c) {
		int nul = open("/dev/null", O_RDWR); dup2(nul, 0); dup2(nul, 1); dup2(nul, 2); for (int i = 3; i < 1024; i++) close(i);
		execl(SVC_IN, "svc", what, root ? (char *)NULL : "--user", (char *)NULL); _exit(127);
	}
	enter_k = 0; nonet = n; cage_ns = g; only_dir = o; return c;
}
/* Debian has just started for the signed-in account: what this account enabled. Each list is the account's alone (its number outside
   Debian, never given again; its own home), so nobody else's sign-in, no guest and no lock screen starts it */
static void svc_boot(pid_t k)
{
	char p[400]; int st; if (!acct_mode() || access(SVC_BIN, X_OK)) return;
	snprintf(p, sizeof p, ROOT "/etc/rudolf-services/%u", d_uid); if (!access(p, F_OK)) waitpid(svc_enter(k, 1, "--boot"), &st, 0);   /* (it goes to the background by itself) */
	snprintf(p, sizeof p, "%s/.config/rudolf-services", d_home); if (!access(p, F_OK)) waitpid(svc_enter(k, 0, "--boot"), &st, 0);
}
/* before Debian is ended: its services told to end, so that a database closes its files. Five seconds, then Debian ends with what is left */
static void svc_shutdown(pid_t k)
{
	char a[80], b[80]; int st; snprintf(a, sizeof a, "/proc/%d/root/run/rudolf-services", (int)k); snprintf(b, sizeof b, "/proc/%d/root/run/user/1000/rudolf-services", (int)k);
	if (access(a, F_OK) && access(b, F_OK)) return;   /* (none was ever started) */
	pid_t c = svc_enter(k, 1, "--shutdown"); for (int i = 0; i < SVC_ENDS; i++) { if (waitpid(c, &st, WNOHANG) == c) return; usleep(100000); }
	kill(c, SIGKILL); waitpid(c, &st, 0);
}

/* ---- for Task Manager (1.6.5, the same item, second part; rudolfd-debsvc.inc asks): rudolf-debian services, and service stop|restart UNIT
 * [--user]. Debian is never started for it, and another account's (one still ending) is not looked into. The work is done by
 * rudolf-svc inside Debian, with the rights its own root or its person has there and no more.
 * All that comes back is a stranger's: whoever is root in Debian can put another program in that one's place. So it is read with an end to
 * its length and its time, each line must be of the shape below or is left out, and nothing of it is ever a command or a path here. */
#define SVC_LISTMAX 65536   /* bytes of a list that are read */
#define SVC_ROWS 200        /* services shown */
#ifndef SVC_WAIT
#define SVC_WAIT 20000      /* ms a stop or a restart is waited for; it goes on by itself after that */
#endif
#define SVC_LISTMS 3000     /* ms a list may take */
static pid_t keeper_pid(void); static unsigned keeper_uid(void); static void who(void); static void jstr(FILE *o, const char *s);
static pid_t svc_keeper(void) { who(); pid_t k = keeper_pid(); return k && keeper_uid() == d_uid && !access(SVC_BIN, X_OK) ? k : 0; }
static long long svc_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000LL + t.tv_nsec / 1000000; }
/* rudolf-svc in the running Debian K, as its root or its person, what it says in OUT: its status, or -1 when MS went by first (or it says more than
   fits). ENDS: it is ended then, and with us; else it goes on by itself (a service may take its time to stop) */
static int svc_ask(pid_t k, int root, char *const av[], char *out, size_t max, int ms, int ends)
{
	int p[2]; *out = 0; if (pipe2(p, O_CLOEXEC)) return -1;
	enter_k = k; pid_t c = enter(root, NULL);
	if (!c) {
		if (ends) prctl(PR_SET_PDEATHSIG, SIGKILL);
		int nul = open("/dev/null", O_RDWR); dup2(nul, 0); dup2(p[1], 1); dup2(p[1], 2); for (int i = 3; i < 1024; i++) close(i);
		signal(SIGPIPE, SIG_IGN); execv(SVC_IN, av); _exit(127);
	}
	enter_k = 0; close(p[1]); size_t n = 0; long long end = svc_ms() + ms; int st = 0, over = 0, r;
	for (;;) {
		long long l = end - svc_ms(); struct pollfd f = {p[0], POLLIN, 0}; if (l <= 0 || poll(&f, 1, (int)l) <= 0) { over = 1; break; }
		ssize_t g = read(p[0], out + n, max - 1 - n); if (g <= 0) break; n += (size_t)g; if (n >= max - 1) { over = ends; break; }
	}
	out[n] = 0; close(p[0]);
	while (!(r = waitpid(c, &st, WNOHANG)) && !over) { if (svc_ms() >= end) over = 1; else usleep(5000); }
	if (over) { if (!r && ends) { kill(c, SIGKILL); waitpid(c, NULL, 0); } return -1; }
	return WIFEXITED(st) ? WEXITSTATUS(st) : 1;
}
/* a unit's name as systemd allows it, of the two kinds that run here: never an option or a path */
static int svc_name_ok(const char *u)
{
	size_t l = strlen(u); const char *d = strrchr(u, '.'); if (!isalnum((unsigned char)*u) && *u != '_') return 0;
	return l < 200 && strspn(u, "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:-_.\\@") == l && d && d != u && (!strcmp(d, ".service") || !strcmp(d, ".timer"));
}
static int svc_word_ok(const char *w) { size_t l = strlen(w); return l && l < 24 && strspn(w, "abcdefghijklmnopqrstuvwxyz-") == l; }
/* what is no whole UTF-8 character, or steers (a control character), becomes a ? */
static void svc_clean(char *t)
{
	for (unsigned char *s = (unsigned char *)t; *s;) {
		int n = *s < 0x80 ? 1 : *s >= 0xc2 && *s < 0xe0 ? 2 : (*s & 0xf0) == 0xe0 ? 3 : *s >= 0xf0 && *s < 0xf5 ? 4 : 0, ok = n && *s >= 32 && *s != 127;
		for (int i = 1; ok && i < n; i++) ok = (s[i] & 0xc0) == 0x80;
		if (ok && ((s[0] == 0xe0 && s[1] < 0xa0) || (s[0] == 0xed && s[1] > 0x9f) || (s[0] == 0xf0 && s[1] < 0x90) || (s[0] == 0xf4 && s[1] > 0x8f) || (s[0] == 0xc2 && s[1] < 0xa0))) ok = 0;
		/* (the marks that turn the writing around: what follows a name on its line is never theirs to move) */
		if (ok && s[0] == 0xe2 && ((s[1] == 0x80 && ((s[2] >= 0x8e && s[2] <= 0x8f) || (s[2] >= 0xa8 && s[2] <= 0xae))) || (s[1] == 0x81 && s[2] >= 0xa6 && s[2] <= 0xa9))) ok = 0;
		if (ok) s += n; else *s++ = '?';
	}
}
/* the lines of one list as JSON: how many */
static int svc_rows(FILE *o, char *t, int own, int had)
{
	int n = 0; char *sv;
	for (char *l = strtok_r(t, "\n", &sv); l && had + n < SVC_ROWS; l = strtok_r(NULL, "\n", &sv)) {
		char *f[6], *q = l, *e; int k = 0; for (; q && k < 6; k++) { f[k] = q; if (k < 5 && (q = strchr(q, '\t'))) *q++ = 0; }
		if (k < 6 || !svc_name_ok(f[0]) || !svc_word_ok(f[1]) || !svc_word_ok(f[2]) || strlen(f[5]) > 400) continue;
		errno = 0; long since = strtol(f[3], &e, 10); if (*e || e == f[3] || errno || since < 0) since = 0;
		fprintf(o, "%s{\"unit\":", had + n ? "," : ""); jstr(o, f[0]); fprintf(o, ",\"own\":%s,\"active\":\"%s\",\"sub\":\"%s\",\"since\":%ld,\"enabled\":%s,\"desc\":", own ? "true" : "false", f[1], f[2], since, !strcmp(f[4], "1") ? "true" : "false");
		svc_clean(f[5]); jstr(o, f[5]); fputc('}', o); n++;
	}
	return n;
}
static int cmd_services(void)
{
	static char t[SVC_LISTMAX]; pid_t k = svc_keeper(); int n = 0, bad = 0; printf("{\"ok\":true,\"running\":%s,\"services\":[", k ? "true" : "false");
	for (int own = 0; k && own < 2; own++) { char *av[] = {"svc", "--list", own ? "--user" : NULL, NULL}; if (svc_ask(k, !own, av, t, sizeof t, SVC_LISTMS, 1) < 0) bad = 1; else n += svc_rows(stdout, t, own, n); }
	printf("],\"incomplete\":%s}\n", bad ? "true" : "false"); return 0;
}
/* 0 done; 2 still at it (it goes on by itself); 1 not done, and why is said */
static int cmd_service(int argc, char **argv)
{
	int own = argc == 3 && !strcmp(argv[2], "--user"); static char t[4096];
	if (argc < 2 || argc > 3 || (argc == 3 && !own) || (strcmp(argv[0], "stop") && strcmp(argv[0], "restart"))) die("service stop|restart UNIT [--user]");
	if (!svc_name_ok(argv[1])) die("not a service's name");
	pid_t k = svc_keeper(); if (!k) die("Debian is not running");
	char *sys[] = {"systemctl", argv[0], "--", argv[1], NULL}, *me[] = {"systemctl", "--user", argv[0], "--", argv[1], NULL};
	int r = svc_ask(k, !own, own ? me : sys, t, sizeof t, SVC_WAIT, 0); if (r < 0) return 2;
	if (r) { char *nl = strchr(t, '\n'); if (nl) *nl = 0; if (strlen(t) > 300) t[300] = 0; svc_clean(t); fprintf(stderr, "%s\n", *t ? t : "it did not work"); return 1; }
	return 0;
}
