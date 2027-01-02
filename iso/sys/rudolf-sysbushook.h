/* rudolf-sysbushook.h (1.6.5, docs/plan-1.6.5.md Part 10, item 2; included by rudolf-debian.c only): the system D-Bus in Debian. The bus is
 * rudolf-sysbus.c, a process of its own outside Debian that answers by itself and passes nothing on; here its socket is placed in Debian, before
 * anything of the account's runs there, and it is started and ended with Debian. For a signed-in account's Debian only: with nobody signed in,
 * and for a guest, there is none, as before. A Debian whose root starts a dbus-daemon of its own has that one: the socket is a file of Debian's
 * own /run, which dbus-daemon replaces.
 * SPDX-License-Identifier: GPL-2.0-or-later */
#include <sys/fsuid.h>
#ifndef SYSBUS_BIN
#define SYSBUS_BIN "/usr/lib/rudolf/rudolf-sysbus"
#endif
#define SYSBUS_IN "/run/dbus/system_bus_socket"   /* its place inside (/var/run is a link to /run) */
#define SYSBUS_PID RUND "/sysbus.pid"
#define SYSBUS_INO RUND "/sysbus.ino"
static unsigned long long sysbus_ino;             /* (cage_bus: is the socket there ours, or Debian's own dbus-daemon's) */
static void sysbus_stop(void)
{
	char *s = slurp(SYSBUS_PID, NULL); pid_t p = s ? (pid_t)atoi(s) : 0; free(s); char x[64], b[32] = "";
	if (p > 0) { snprintf(x, sizeof x, "/proc/%d/comm", (int)p); int f = open(x, O_RDONLY | O_CLOEXEC); if (f >= 0) { ssize_t n = read(f, b, sizeof b - 1); b[n > 0 ? n : 0] = 0; close(f); } if (!strncmp(b, "rudolf-sysbus", 13)) kill(p, SIGKILL); }
	unlink(SYSBUS_PID); unlink(SYSBUS_INO);
}
/* Debian K has just started. Without it Debian is as it was before 1.6.5: no system bus */
static void sysbus_start(pid_t k)
{
	sysbus_stop(); if (!acct_mode() || access(SYSBUS_BIN, X_OK)) return;
	char p[64]; snprintf(p, sizeof p, "/proc/%d/ns/mnt", (int)k); int ns = open(p, O_RDONLY | O_CLOEXEC), life = (int)syscall(SYS_pidfd_open, k, 0), l = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0), st = 1, q[2]; unsigned long long ino = 0;
	if (ns < 0 || life < 0 || l < 0 || pipe2(q, O_CLOEXEC)) { if (ns >= 0) close(ns); if (life >= 0) close(life); if (l >= 0) close(l); return; }
	pid_t c = fork();
	if (!c) {
		/* (in Debian's mounts, whose /run is new and empty: nothing of Debian's has run yet) */
		struct sockaddr_un a = {.sun_family = AF_UNIX}; snprintf(a.sun_path, sizeof a.sun_path, "%s", SYSBUS_IN); struct stat s;
		if (setns(ns, CLONE_NEWNS)) _exit(1);
		setfsgid(200000); setfsuid(200000); umask(0);   /* (made as Debian's root would: Rudolf OS's has no number in there) */
		if ((mkdir("/run/dbus", 0755) && errno != EEXIST) || bind(l, (struct sockaddr *)&a, sizeof a) || chmod(SYSBUS_IN, 0666) || lstat(SYSBUS_IN, &s)) _exit(1);
		ino = s.st_ino; _exit(write(q[1], &ino, sizeof ino) == sizeof ino ? 0 : 1);
	}
	close(q[1]); close(ns); int got = c > 0 && read(q[0], &ino, sizeof ino) == sizeof ino; close(q[0]); if (c > 0) waitpid(c, &st, 0);
	if (!got || st || listen(l, 64)) { fprintf(stderr, "rudolf-debian: no system bus in Debian (it could not be placed)\n"); close(l); close(life); return; }
	c = fork();
	if (!c) {
		setsid(); int nul = open("/dev/null", O_RDWR), a = fcntl(l, F_DUPFD, 10), b = fcntl(life, F_DUPFD, 10); char u[16]; snprintf(u, sizeof u, "%u", d_uid);
		if (nul < 0 || a < 0 || b < 0 || chdir("/")) _exit(1);
		dup2(nul, 0); dup2(nul, 1); dup2(nul, 2); dup2(a, 3); dup2(b, 4); for (int i = 5; i < 1024; i++) close(i);
		clearenv(); execl(SYSBUS_BIN, "rudolf-sysbus", "--serve", u, (char *)NULL); _exit(127);
	}
	close(l); close(life); if (c < 0) return;
	char s[32]; snprintf(s, sizeof s, "%d\n", (int)c); write_str(SYSBUS_PID, s); snprintf(s, sizeof s, "%llu\n", ino); write_str(SYSBUS_INO, s);
}
/* A Windows program started from the desktop is kept from it, as from the session's bus: Wine would take drives and Bluetooth from it, and it had none before.
   sysbus_mine: outside Debian, which socket is ours; sysbus_cover: in the program's own mounts */
static void sysbus_mine(void) { char *s = slurp(SYSBUS_INO, NULL); sysbus_ino = s ? strtoull(s, NULL, 10) : 0; free(s); }
static int sysbus_cover(void) { struct stat s; return sysbus_ino && !lstat(SYSBUS_IN, &s) && S_ISSOCK(s.st_mode) && s.st_ino == sysbus_ino ? mount("/dev/null", SYSBUS_IN, NULL, MS_BIND, NULL) : 0; }
