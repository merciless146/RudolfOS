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
