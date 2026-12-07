/* rudolf-fwupd - the firmware list, read-only: the "fwupd" root helper for rudolfd (Rudolf OS 1.6.3, docs/plan-1.6.3.md
 * Part 32, gap 4). GPL-2.0-or-later.
 *
 *   fwupd list      {"tool":true|false,"devices":FWUPDTOOL-JSON|null,"updates":FWUPDTOOL-JSON|null,"why":"..."}
 *
 * Nothing else. The device list and the updates fwupd knows of are read by running fwupdtool (fwupd's own program, with
 * no daemon: nothing listens, nothing runs at idle; rudolfd asks only when Settings or the system report does) with
 * two fixed verbs, `get-devices --json` and `get-updates --json`, never with a word from the request: there is no way
 * through this helper to install, update, downgrade, activate, refresh or write anything to a device's firmware.
 *
 * Before fwupdtool runs, this helper confines itself and everything it starts:
 *   - every capability dropped (rudolf-rootd starts it with CAP_DAC_READ_SEARCH alone, for nothing; the devices it
 *     reads are root's), no_new_privs;
 *   - with the confinement switch on (rudolfd's: the build's RUDOLFD_CONFINE, /persist/etc/rudolf-confine), Landlock:
 *     the files may be read and programs run, devices read and asked (ioctl), and only fwupd's own folders (its state
 *     and cache, in PERSIST) written; no TCP connection made or taken, no signal to anything outside.
 * fwupd's state and cache live in /persist/var/lib/rudolf-fwupd (/run/rudolf/fwupd without a data partition), given to
 * fwupdtool as STATE_DIRECTORY and CACHE_DIRECTORY, with nothing else of any environment. Each run ends after 90 s.
 *
 * Tests: iso/qt/host/fwupd163_t.sh builds it with -DFW_TOOL (a stand-in fwupdtool) and -DFW_STATE. */
#define _GNU_SOURCE
#include "rudolf-root.h"
#include "rudolf-confine.h"
#include <signal.h>
#include <poll.h>
#include <sys/wait.h>
#include <sys/stat.h>
#include <time.h>
#ifndef RUDOLFD_CONFINE
#define RUDOLFD_CONFINE "log"   /* (1.6.4 Part 11, item 2: rudolfd's default, rudolfd-confine.inc) */
#endif
#ifndef FW_STATE
#define FW_STATE ""   /* (chosen below: PERSIST's, or RUN's without a data partition) */
#endif
#define FW_MAX (4u << 20)   /* what is read of each answer */
#define FW_SECS 90
static const char *const TOOLS[] = {
#ifdef FW_TOOL
	FW_TOOL,
#endif
#ifndef FW_NO_SYS_TOOLS   /* (a test's: the computer has fwupdtool where the test runs; its "none on this computer" case builds this) */
	"/usr/libexec/fwupd/fwupdtool", "/usr/bin/fwupdtool",
#endif
	NULL };

static const char *tool(void) { for (int i = 0; TOOLS[i]; i++) if (!access(TOOLS[i], X_OK)) return TOOLS[i]; return NULL; }
static char STATE[256];

static void confine_self(void)
{
	cf_caps(0);   /* (fails harmlessly when already without them) */
	prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0);
	int m = cf_mode_read(RUDOLFD_CONFINE, "/persist/etc/rudolf-confine");
	if (m != CF_ON) return;
	const struct cf_rule rules[] = { { "/", CF_R | CF_FS_EXECUTE }, { STATE, CF_W }, { "/dev", CF_R | CF_FS_IOCTL_DEV }, { "/dev/null", CF_WF } };
	if (cf_landlock(rules, (int)(sizeof rules / sizeof rules[0]), "", CF_SCOPE_ABSTRACT | CF_SCOPE_SIGNAL, 1, NULL) < 0) {
		rr_health("security", "the firmware list's helper could not confine itself (Landlock: %s): not run", strerror(errno));
		exit(3);
	}
}

/* fwupdtool VERB --json: its standard output (JSON only, at most FW_MAX), NULL when it gave none */
static char *run_tool(const char *t, const char *verb)
{
	int p[2]; if (pipe2(p, O_CLOEXEC)) return NULL;
	pid_t c = fork();
	if (c < 0) { close(p[0]); close(p[1]); return NULL; }
	if (c == 0) {
		int n = open("/dev/null", O_RDWR | O_CLOEXEC);
		if (n < 0 || dup2(n, 0) < 0 || dup2(p[1], 1) < 0 || dup2(n, 2) < 0) _exit(127);
		setsid();
		char se[300], ce[300]; snprintf(se, sizeof se, "STATE_DIRECTORY=%s", STATE); snprintf(ce, sizeof ce, "CACHE_DIRECTORY=%s/cache", STATE);
		char *env[] = { RR_PATH, se, ce, "LANG=C.UTF-8", "HOME=/nonexistent", NULL };
		/* (the only two words fwupdtool is ever given here) */
		char *argv[] = { (char *)t, (char *)verb, "--json", NULL };
		if (chdir(STATE)) _exit(127);
		execve(t, argv, env); _exit(127);
	}
	close(p[1]);
	char *b = malloc(FW_MAX + 1); size_t got = 0; time_t end = time(NULL) + FW_SECS; int over = 0;
	if (!b) { kill(-c, SIGKILL); close(p[0]); waitpid(c, NULL, 0); return NULL; }
	for (;;) {
		long left = (long)(end - time(NULL)); if (left <= 0) { kill(-c, SIGKILL); kill(c, SIGKILL); break; }
		struct pollfd pf = { p[0], POLLIN, 0 }; int r = poll(&pf, 1, (int)(left * 1000));
		if (r < 0 && errno == EINTR) continue;
		if (r <= 0) continue;
		char t2[65536]; ssize_t k = read(p[0], t2, sizeof t2);
		if (k < 0 && errno == EINTR) continue;
		if (k <= 0) break;
		if (got + (size_t)k > FW_MAX) { over = 1; kill(-c, SIGKILL); kill(c, SIGKILL); break; }
		memcpy(b + got, t2, (size_t)k); got += (size_t)k;
	}
	close(p[0]); int st = 0; while (waitpid(c, &st, 0) < 0 && errno == EINTR) {}
	b[got] = 0;
	size_t s = 0; while (s < got && strchr(" \t\r\n", b[s])) s++;
	if (over || s >= got || b[s] != '{' || strlen(b) != got) { free(b); return NULL; }   /* (JSON's object only, no NUL inside) */
	memmove(b, b + s, got - s + 1); return b;
}

int main(int argc, char **argv)
{
	if (argc != 2 || strcmp(argv[1], "list")) { fprintf(stderr, "usage: fwupd list (the firmware list, read-only; nothing else)\n"); return 2; }
	if (*FW_STATE) snprintf(STATE, sizeof STATE, "%s", FW_STATE);
	else snprintf(STATE, sizeof STATE, "%s", access("/run/rudolf/persistent", F_OK) ? "/run/rudolf/fwupd" : "/persist/var/lib/rudolf-fwupd");
	if (!access("/run/rudolf/persistent", F_OK) && !*FW_STATE) { mkdir("/persist/var", 0755); mkdir("/persist/var/lib", 0755); }
	mkdir(STATE, 0700); { char c[300]; snprintf(c, sizeof c, "%s/cache", STATE); mkdir(c, 0700); }
	struct stat sb; if (lstat(STATE, &sb) || !S_ISDIR(sb.st_mode) || sb.st_uid != geteuid()) { fprintf(stderr, "fwupd: %s is not this helper's folder\n", STATE); return 1; }
	confine_self();
	const char *t = tool();
	if (!t) { printf("{\"tool\":false,\"devices\":null,\"updates\":null,\"why\":\"fwupd is not on this computer\"}\n"); return 0; }
	char *d = run_tool(t, "get-devices"), *u = run_tool(t, "get-updates");
	printf("{\"tool\":true,\"devices\":%s,\"updates\":%s,\"why\":\"%s\"}\n", d ? d : "null", u ? u : "null",
	       !d ? "fwupd could not list the devices" : !u ? "fwupd knows of no updates (no firmware list from the vendors yet, or none for these devices)" : "");
	free(d); free(u); return 0;
}
