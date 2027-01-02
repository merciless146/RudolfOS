/* rudolf-svc (1.6.5, docs/plan-1.6.5.md Part 10, item 1): packages' services inside Debian, and its systemctl.
 *
 * Debian in Rudolf OS has no systemd: its first process is rudolf-debian's keeper. This one static program, which rudolf-debian binds
 * read only into Debian (/run/rudolf-os/svc, and /usr/local/bin/systemctl, before Debian's own), reads the packages' own .service and
 * .timer files and runs the simple kinds. It is run inside Debian only, with the rights of whoever runs it there, and talks to nothing
 * outside: no request of rudolfd's, no socket, no service of its own that waits for orders.
 *
 *   systemctl start|stop|restart|reload|enable|disable|status|...   as Debian's (--user: a service of the person's own)
 *   svc --boot [--user]          what the account enabled, started (rudolf-debian, when Debian starts)
 *   svc --shutdown               all told to end (rudolf-debian, before Debian stops)
 *   svc --list [--user]          what has run since Debian started and what is enabled, for Task Manager (rudolf-debian services)
 *   svc --supervise UNIT [--user]   one service or timer kept: started by "systemctl start", never by hand
 *
 * How: one process for each running service, its supervisor: it starts the service's program, keeps its log, starts it again as Restart=
 * says and ends it. It is the "subreaper" of all that the service starts, so a program that forks away is still found and ended with it.
 * There is no central daemon: with no service running, nothing of this runs. systemctl finds a supervisor by the lock it holds on
 * RUN/UNIT.lock (the kernel says which process holds it; a stale file says nothing), reads RUN/UNIT.state and sends it signals: TERM
 * ends the service, HUP reloads it. A supervisor is a child of whoever ran systemctl, so a program kept in a cage (Blitzen's, a Windows
 * program) that starts a service starts it inside that cage.
 *
 * Whose: a system service is Debian's root's to start (sudo), and runs as the user its unit names, of Debian's own: outside Debian each
 * is an unprivileged number (rudolf-debian.c). "enable" is kept for the signed-in account alone (its number outside Debian, from
 * /proc/self/uid_map; a number is never given again): another account, a guest or the lock screen never starts it. What a package
 * enables for itself is not started (Debian's policy in Rudolf OS: packages start nothing): the person enables it.
 * What a unit asks for that Debian does not have is refused and said (rudolf-svcunit.h, su_refuse), in the service's log too.
 * Copyright (C) 2026 the Rudolf OS authors. SPDX-License-Identifier: GPL-2.0-or-later */
#define _GNU_SOURCE
#include <dirent.h>
#include <fcntl.h>
#include <fnmatch.h>
#include <grp.h>
#include <linux/capability.h>
#include <linux/sched.h>
#include <net/if.h>
#include <poll.h>
#include <sched.h>
#include <signal.h>
#include <stdarg.h>
#include <sys/file.h>
#include <sys/ioctl.h>
#include <sys/mount.h>
#include <sys/prctl.h>
#include <sys/resource.h>
#include <sys/signalfd.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <sys/timerfd.h>
#include <sys/un.h>
#include <sys/wait.h>
#include <unistd.h>
#include "rudolf-svcunit.h"

#define LOGMAX (1024 * 1024)   /* a service's log: this much, and as much again of what was before it */
#define STOPMAX 90             /* the seconds a service is given to end, whatever its unit says */

static int g_user;                     /* --user: the person's own services */
static char g_run[200], g_log[400], g_en[400], g_home[300], g_acct[16], g_stamp[400];
static const char *const SYSDIRS[] = {"/etc/systemd/system", "/run/systemd/system", "/usr/local/lib/systemd/system", "/usr/lib/systemd/system", NULL};
static char g_ud[3][360]; static const char *g_dirs[8];

static int say_err(const char *f, ...) { va_list a; va_start(a, f); vfprintf(stderr, f, a); fputc('\n', stderr); va_end(a); return 1; }
static char *slurp(const char *p, size_t max, size_t *len)
{
	int f = open(p, O_RDONLY | O_CLOEXEC | O_NONBLOCK | O_NOCTTY); if (f < 0) return NULL;
	struct stat st; if (fstat(f, &st) || (!S_ISREG(st.st_mode))) { close(f); errno = EINVAL; return NULL; }
	char *b = malloc(max + 1); size_t n = 0; ssize_t r; if (!b) abort();
	while (n < max && (r = read(f, b + n, max - n)) != 0) { if (r < 0) { if (errno == EINTR) continue; free(b); close(f); return NULL; } n += (size_t)r; }
	close(f); b[n] = 0; if (len) *len = n; return b;
}
static void mkdirs(const char *d, mode_t m) { char t[700]; snprintf(t, sizeof t, "%s", d); for (char *p = t + 1; *p; p++) if (*p == '/') { *p = 0; mkdir(t, 0755); *p = '/'; } mkdir(t, m); }
static int put_file(const char *p, const char *s, mode_t m)
{
	char t[900]; snprintf(t, sizeof t, "%s.new%d", p, (int)getpid()); int f = open(t, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, m); if (f < 0) return -1;
	size_t l = strlen(s); int ok = write(f, s, l) == (ssize_t)l; close(f); if (!ok || rename(t, p)) { unlink(t); return -1; } return 0;
}
/* the files a pattern names (its last part alone may hold * ? [: glob(3) would bring the whole name service into a static program) */
static int matches(const char *p, char o[][700], int max)
{
	const char *b = strrchr(p, '/'); if (!b) return 0; if (!strpbrk(p, "*?[")) { if (access(p, F_OK)) return 0; snprintf(o[0], 700, "%s", p); return 1; }
	char d[700]; snprintf(d, sizeof d, "%.*s", b == p ? 1 : (int)(b - p), p); DIR *h = opendir(d); struct dirent *e; int n = 0;
	while (h && n < max && (e = readdir(h))) if (!fnmatch(b + 1, e->d_name, FNM_PERIOD)) snprintf(o[n++], 700, "%.440s/%s", b == p ? "" : d, e->d_name);
	if (h) closedir(h); qsort(o, (size_t)n, sizeof *o, (int (*)(const void *, const void *))strcmp); return n;
}
static long long now_ms(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1000LL + t.tv_nsec / 1000000; }
static const char *ends(const char *s, const char *e) { size_t a = strlen(s), b = strlen(e); return a > b && !strcmp(s + a - b, e) ? s + a - b : NULL; }

/* ------------------------------------------------------------------ Debian's users (a static program has no name service: the files) */
typedef struct { char name[64], home[300], shell[100]; unsigned uid, gid; } person;
static int find_user(const char *who, person *p)
{
	char *t = slurp("/etc/passwd", 1 << 20, NULL), *sv; int ok = 0; char *e; unsigned long num = strtoul(who, &e, 10); int isnum = *who && !*e;
	for (char *l = t ? strtok_r(t, "\n", &sv) : NULL; l && !ok; l = strtok_r(NULL, "\n", &sv)) {
		char *f[7]; int n = 0; for (char *q = l; q && n < 7;) { f[n++] = q; if ((q = strchr(q, ':'))) *q++ = 0; } if (n < 7) continue;
		unsigned u = (unsigned)strtoul(f[2], NULL, 10); if (isnum ? u != num : strcmp(f[0], who)) continue;
		snprintf(p->name, sizeof p->name, "%s", f[0]); snprintf(p->home, sizeof p->home, "%s", f[5]); snprintf(p->shell, sizeof p->shell, "%s", *f[6] ? f[6] : "/bin/sh");
		p->uid = u; p->gid = (unsigned)strtoul(f[3], NULL, 10); ok = 1;
	}
	free(t); return ok ? 0 : -1;
}
static int find_group(const char *who, unsigned *gid)
{
	char *t = slurp("/etc/group", 1 << 20, NULL), *sv, *e; int ok = 0; unsigned long num = strtoul(who, &e, 10); int isnum = *who && !*e;
	for (char *l = t ? strtok_r(t, "\n", &sv) : NULL; l && !ok; l = strtok_r(NULL, "\n", &sv)) {
		char *q = strchr(l, ':'); if (!q) continue; *q++ = 0; q = strchr(q, ':'); if (!q) continue; unsigned g = (unsigned)strtoul(q + 1, NULL, 10);
		if (isnum ? g == num : !strcmp(l, who)) { *gid = g; ok = 1; } }
	free(t); if (!ok && isnum) { *gid = (unsigned)num; ok = 1; } return ok ? 0 : -1;
}
static int groups_of(const char *user, gid_t *g, int max)
{
	char *t = slurp("/etc/group", 1 << 20, NULL), *sv; int n = 0;
	for (char *l = t ? strtok_r(t, "\n", &sv) : NULL; l && n < max; l = strtok_r(NULL, "\n", &sv)) {
		char *f[4]; int k = 0; for (char *q = l; q && k < 4;) { f[k++] = q; if ((q = strchr(q, ':'))) *q++ = 0; } if (k < 4) continue;
		char *s2; for (char *m = strtok_r(f[3], ",", &s2); m; m = strtok_r(NULL, ",", &s2)) if (!strcmp(m, user)) { g[n++] = (gid_t)strtoul(f[2], NULL, 10); break; } }
	free(t); return n;
}
/* who Debian's user 1000 is outside Debian: the signed-in account's number (rudolf-debian's map), or 1000 when nobody with a user of their
   own is signed in */
static unsigned account_uid(void)
{
	FILE *f = fopen("/proc/self/uid_map", "re"); unsigned a, b, c, r = 0; while (f && fscanf(f, "%u %u %u", &a, &b, &c) == 3) if (a <= 1000 && 1000 - a < c) r = b + (1000 - a);
	if (f) fclose(f); return r;
}
/* where things are. 0, or -1 with the reason said */
static int places(void)
{
	snprintf(g_acct, sizeof g_acct, "%u", account_uid()); int n = 0;
	if (!g_user) {
		snprintf(g_run, sizeof g_run, "/run/rudolf-services"); snprintf(g_log, sizeof g_log, "/var/log/rudolf-services/%s", g_acct);
		snprintf(g_en, sizeof g_en, "/etc/rudolf-services/%s", g_acct); snprintf(g_stamp, sizeof g_stamp, "/var/lib/rudolf-services/%s", g_acct); snprintf(g_home, sizeof g_home, "/root");
		for (int i = 0; SYSDIRS[i]; i++) g_dirs[n++] = SYSDIRS[i];
	} else {
		person p; char id[16]; snprintf(id, sizeof id, "%u", (unsigned)getuid());
		if (!getuid()) { say_err("systemctl --user is for your own services: run it without sudo"); return -1; }
		if (find_user(id, &p)) { say_err("systemctl: no user %s in Debian", id); return -1; }
		snprintf(g_home, sizeof g_home, "%s", p.home); snprintf(g_run, sizeof g_run, "/run/user/%s/rudolf-services", id);
		snprintf(g_log, sizeof g_log, "%s/.local/state/rudolf-services", g_home); snprintf(g_en, sizeof g_en, "%s/.config/rudolf-services", g_home); snprintf(g_stamp, sizeof g_stamp, "%s/.local/share/rudolf-services", g_home);
		snprintf(g_ud[0], sizeof g_ud[0], "%s/.config/systemd/user", g_home); snprintf(g_ud[1], sizeof g_ud[1], "/run/user/%s/systemd/user", id); snprintf(g_ud[2], sizeof g_ud[2], "%s/.local/share/systemd/user", g_home);
		g_dirs[n++] = g_ud[0]; g_dirs[n++] = "/etc/systemd/user"; g_dirs[n++] = g_ud[1]; g_dirs[n++] = g_ud[2]; g_dirs[n++] = "/usr/local/lib/systemd/user"; g_dirs[n++] = "/usr/lib/systemd/user";
	}
	g_dirs[n] = NULL; return 0;
}

/* ------------------------------------------------------------------ a unit, found and read with its drop-ins */
static int cmpstr(const void *a, const void *b) { return strcmp(*(char *const *)a, *(char *const *)b); }
static void dropins(su_unit *u, const char *name)
{
	char *nm[64], *at[64]; int n = 0;   /* (the first folder's wins when two have a drop-in of the same name) */
	for (int i = 0; g_dirs[i]; i++) {
		char d[800]; snprintf(d, sizeof d, "%s/%s.d", g_dirs[i], name); DIR *h = opendir(d); struct dirent *e;
		while (h && (e = readdir(h)) && n < 64) { if (!ends(e->d_name, ".conf")) continue; int had = 0; for (int k = 0; k < n; k++) if (!strcmp(nm[k], e->d_name)) had = 1; if (had) continue;
			char p[1100]; snprintf(p, sizeof p, "%s/%s", d, e->d_name); nm[n] = su_dupn(e->d_name, strlen(e->d_name)); at[n++] = su_dupn(p, strlen(p)); }
		if (h) closedir(h);
	}
	char *ord[64]; for (int i = 0; i < n; i++) ord[i] = nm[i]; qsort(ord, (size_t)n, sizeof *ord, cmpstr);
	for (int i = 0; i < n; i++) for (int k = 0; k < n; k++) if (nm[k] == ord[i]) { size_t l; char *b = slurp(at[k], SU_MAXFILE + 1, &l); if (b && !*u->bad) su_parse(u, b, l, at[k]); free(b); }
	for (int i = 0; i < n; i++) { free(nm[i]); free(at[i]); }
}
/* the unit called name (its other names followed): found 1, or 0 */
static int load(su_unit *u, const char *name)
{
	memset(u, 0, sizeof *u); snprintf(u->name, sizeof u->name, "%.*s", SU_NAME, name); if (!su_name_ok(name)) return 0;
	char want[SU_NAME + 2], tmpl[SU_NAME + 2] = ""; snprintf(want, sizeof want, "%.*s", SU_NAME, name); su_template(name, tmpl, sizeof tmpl);
	for (int pass = 0; pass < 2; pass++) for (int i = 0; g_dirs[i]; i++) {
		if (pass && !*tmpl) return 0;
		char p[700], r[PATH_MAX]; struct stat st; snprintf(p, sizeof p, "%s/%s", g_dirs[i], pass ? tmpl : want); if (lstat(p, &st)) continue;
		if (!realpath(p, r)) continue;
		if (!strcmp(r, "/dev/null") || (!stat(r, &st) && S_ISREG(st.st_mode) && !st.st_size)) { u->found = u->masked = 1; snprintf(u->path, sizeof u->path, "%s", p); return 1; }
		const char *b = strrchr(r, '/') + 1;
		if (!pass && strcmp(b, want) && su_name_ok(b) && !su_is_template(b) && !strcmp(su_kind(b), su_kind(want))) snprintf(u->name, sizeof u->name, "%s", b);   /* (an alias: redis.service is redis-server.service) */
		size_t l = 0; char *t = slurp(r, SU_MAXFILE + 1, &l); u->found = 1; snprintf(u->path, sizeof u->path, "%.1090s", r);
		if (!t) { snprintf(u->bad, sizeof u->bad, "%.200s cannot be read (%s)", p, strerror(errno)); return 1; }
		su_parse(u, t, l, p); free(t);
		if (*tmpl) dropins(u, tmpl);
		dropins(u, u->name); return 1;
	}
	return 0;
}
static const char *desc_of(const su_unit *u) { return su_val(u, "Unit", "Description", u->name); }

/* ------------------------------------------------------------------ its supervisor: the lock, the state */
static void fpath(char *o, size_t n, const char *unit, const char *ext) { snprintf(o, n, "%s/%.*s.%s", g_run, SU_NAME, unit, ext); }
/* the process that keeps the unit, 0 when none does: only one that may write here can hold the lock, and only its holder is named */
static pid_t keeper_of(const char *unit)
{
	char p[500]; fpath(p, sizeof p, unit, "lock"); int f = open(p, O_RDONLY | O_NOFOLLOW | O_CLOEXEC | O_NONBLOCK); if (f < 0) return 0;
	struct flock l = {.l_type = F_RDLCK, .l_whence = SEEK_SET}; int r = fcntl(f, F_GETLK, &l); close(f); return r || l.l_type == F_UNLCK ? 0 : l.l_pid;
}
typedef struct { char active[20], sub[24], result[60], desc[200]; long since, next; int pid, code, restarts, stopmax, reloads, reloadrc; } st_file;
static int read_state(const char *unit, st_file *s)
{
	memset(s, 0, sizeof *s); snprintf(s->active, sizeof s->active, "inactive"); snprintf(s->sub, sizeof s->sub, "dead"); s->stopmax = STOPMAX;
	char p[500]; fpath(p, sizeof p, unit, "state"); char *t = slurp(p, 8192, NULL), *sv; if (!t) return -1;
	for (char *l = strtok_r(t, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
		char *v = strchr(l, '='); if (!v) continue; *v++ = 0;
		if (!strcmp(l, "active")) snprintf(s->active, sizeof s->active, "%s", v); else if (!strcmp(l, "sub")) snprintf(s->sub, sizeof s->sub, "%s", v); else if (!strcmp(l, "result")) snprintf(s->result, sizeof s->result, "%s", v);
		else if (!strcmp(l, "desc")) snprintf(s->desc, sizeof s->desc, "%s", v); else if (!strcmp(l, "since")) s->since = atol(v); else if (!strcmp(l, "next")) s->next = atol(v); else if (!strcmp(l, "pid")) s->pid = atoi(v);
		else if (!strcmp(l, "code")) s->code = atoi(v); else if (!strcmp(l, "restarts")) s->restarts = atoi(v); else if (!strcmp(l, "stopmax")) s->stopmax = atoi(v); else if (!strcmp(l, "reloads")) s->reloads = atoi(v); else if (!strcmp(l, "reloadrc")) s->reloadrc = atoi(v);
	}
	free(t);
	/* (one whose supervisor is gone without a word, killed or with Debian: not running, whatever its file says) */
	if (strcmp(s->active, "inactive") && strcmp(s->active, "failed") && !keeper_of(unit)) { snprintf(s->active, sizeof s->active, "failed"); snprintf(s->sub, sizeof s->sub, "failed"); snprintf(s->result, sizeof s->result, "supervisor-gone"); s->pid = 0; }
	return 0;
}
/* a signal to the unit's supervisor, by a handle taken before it is asked again who it is; the handle, or -1 */
static int keeper_signal(const char *unit, int sig)
{
	pid_t p = keeper_of(unit); if (p <= 1) return -1;
	int h = (int)syscall(SYS_pidfd_open, p, 0); if (h < 0) return -1;
	if (keeper_of(unit) != p || syscall(SYS_pidfd_send_signal, h, sig, NULL, 0)) { close(h); return -1; }
	return h;
}

/* ================================================================== the supervisor */
static struct {
	su_unit u; su_spec sp; person who; int hasuser; unsigned gid; char uids[16], gids[16], host[70];
	char *env[600]; int nenv; st_file st;
	int sig, logp[2], logf, notify, ready; long long logn; char line[2048]; size_t nline;
	pid_t main, ctl; int main_gone, main_st, ctl_gone, ctl_st, stop, reload, ready_note; int client;
} S;

static void log_open(void)
{
	char p[700]; mkdirs(g_log, g_user ? 0700 : 0750); if (!g_user && chown(g_log, 0, 4)) {}
	snprintf(p, sizeof p, "%s/%s.log", g_log, S.u.name); S.logf = open(p, O_WRONLY | O_CREAT | O_APPEND | O_NOFOLLOW | O_CLOEXEC, g_user ? 0600 : 0640);
	struct stat st; S.logn = S.logf >= 0 && !fstat(S.logf, &st) ? st.st_size : 0; if (S.logf >= 0 && !g_user && fchown(S.logf, 0, 4)) {}
}
static void log_line(const char *s, size_t n)
{
	if (S.logf < 0) return;
	if (S.logn > LOGMAX) { char p[700], q[710]; snprintf(p, sizeof p, "%s/%s.log", g_log, S.u.name); snprintf(q, sizeof q, "%s.1", p); rename(p, q); close(S.logf); log_open(); if (S.logf < 0) return; }
	char b[2200], t[40]; time_t c = time(NULL); struct tm tm; localtime_r(&c, &tm); strftime(t, sizeof t, "%Y-%m-%d %H:%M:%S", &tm);
	int k = snprintf(b, sizeof b, "%s %.*s\n", t, (int)(n > 2048 ? 2048 : n), s); if (k > 0) { ssize_t w = write(S.logf, b, (size_t)(k < (int)sizeof b ? k : (int)sizeof b - 1)); if (w > 0) S.logn += w; }
}
static void note(const char *f, ...) { char b[1200]; va_list a; va_start(a, f); int n = vsnprintf(b, sizeof b, f, a); va_end(a); log_line(b, n < 0 ? 0 : n < (int)sizeof b ? (size_t)n : sizeof b - 1); }
static void log_pump(void)
{
	char b[8192]; ssize_t n = read(S.logp[0], b, sizeof b);
	for (ssize_t i = 0; i < n; i++) { if (b[i] == '\n' || S.nline == sizeof S.line) { log_line(S.line, S.nline); S.nline = 0; if (b[i] == '\n') continue; } S.line[S.nline++] = b[i]; }
}
static void save(const char *active, const char *sub)
{
	if (strcmp(S.st.active, active) || strcmp(S.st.sub, sub)) S.st.since = (long)time(NULL);
	snprintf(S.st.active, sizeof S.st.active, "%s", active); snprintf(S.st.sub, sizeof S.st.sub, "%s", sub); S.st.pid = S.main;
	char b[1200], p[500]; fpath(p, sizeof p, S.u.name, "state");
	snprintf(b, sizeof b, "active=%s\nsub=%s\nresult=%s\nsince=%ld\nnext=%ld\npid=%d\ncode=%d\nrestarts=%d\nstopmax=%d\nreloads=%d\nreloadrc=%d\ndesc=%.190s\n", active, sub, S.st.result, S.st.since, S.st.next, S.st.pid, S.st.code, S.st.restarts, S.st.stopmax, S.st.reloads, S.st.reloadrc, desc_of(&S.u));
	put_file(p, b, 0644);
}
/* what the one who ran "systemctl start" waits for: "ok", or why not */
static void tell(const char *f, ...)
{
	if (S.client < 0) return; char b[700]; va_list a; va_start(a, f); int n = vsnprintf(b, sizeof b, f, a); va_end(a);
	if (n > 0 && write(S.client, b, (size_t)(n < (int)sizeof b ? n : (int)sizeof b - 1))) {} close(S.client); S.client = -1;
}

/* ---- all that the service started: every process below this one (it is their subreaper, so one that forked away is too) */
static pid_t parent_of(pid_t p)
{
	char f[64], b[512]; snprintf(f, sizeof f, "/proc/%d/stat", (int)p); int h = open(f, O_RDONLY | O_CLOEXEC); if (h < 0) return 0;
	ssize_t n = read(h, b, sizeof b - 1); close(h); if (n <= 0) return 0; b[n] = 0; char *q = strrchr(b, ')'); char c; int pp; return q && sscanf(q + 1, " %c %d", &c, &pp) == 2 && c != 'Z' ? pp : 0;
}
static int ours(pid_t p) { pid_t me = getpid(); for (int i = 0; i < 200 && p > 1; i++) { p = parent_of(p); if (p == me) return 1; } return 0; }
static int each(int sig, pid_t but)   /* how many there are; sig: sent to each, but one (by a handle, looked at again after it is taken) */
{
	DIR *d = opendir("/proc"); struct dirent *e; int n = 0;
	while (d && (e = readdir(d))) { pid_t p = isdigit((unsigned char)e->d_name[0]) ? atoi(e->d_name) : 0; if (p <= 1 || !ours(p)) continue; n++;
		if (!sig || p == but) continue; int h = (int)syscall(SYS_pidfd_open, p, 0); if (h < 0) continue; if (ours(p)) syscall(SYS_pidfd_send_signal, h, sig, NULL, 0); close(h); }
	if (d) closedir(d); return n;
}
static void reap(void)
{
	int st; pid_t p; while ((p = waitpid(-1, &st, WNOHANG)) > 0) { if (p == S.main) { S.main_gone = 1; S.main_st = st; } if (p == S.ctl) { S.ctl_gone = 1; S.ctl_st = st; } }
}
static void notified(void)
{
	char b[4096], cb[CMSG_SPACE(sizeof(struct ucred))] = {0}; struct iovec io = {b, sizeof b - 1}; struct msghdr m = {.msg_iov = &io, .msg_iovlen = 1, .msg_control = cb, .msg_controllen = sizeof cb};
	ssize_t n = recvmsg(S.notify, &m, MSG_DONTWAIT | MSG_CMSG_CLOEXEC); if (n <= 0) return; b[n] = 0;
	struct cmsghdr *c = CMSG_FIRSTHDR(&m); pid_t from = c && c->cmsg_type == SCM_CREDENTIALS ? ((struct ucred *)CMSG_DATA(c))->pid : 0;
	const char *na = su_val(&S.u, "Service", "NotifyAccess", "main"); if (from != S.main && !(from > 1 && strcmp(na, "main") && strcmp(na, "none") && ours(from))) return;   /* (nobody else speaks for it) */
	for (char *sv, *l = strtok_r(b, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
		if (!strcmp(l, "READY=1")) S.ready = 1;
		else if (!strncmp(l, "MAINPID=", 8)) { pid_t p = atoi(l + 8); if (p > 1 && p != S.main && ours(p)) { S.main = p; S.main_gone = 0; } } }
}
/* a moment of it: what has come from the service is taken. ms < 0: until something comes */
static void step(int ms)
{
	struct pollfd p[3] = { {S.sig, POLLIN, 0}, {S.logp[0], POLLIN, 0}, {S.notify, POLLIN, 0} };
	if (poll(p, 3, ms) <= 0) return;
	if (p[1].revents & POLLIN) log_pump();
	if (S.notify >= 0 && p[2].revents & POLLIN) notified();
	if (p[0].revents & POLLIN) { struct signalfd_siginfo i; while (read(S.sig, &i, sizeof i) == sizeof i) { if (i.ssi_signo == SIGCHLD) reap(); else if (i.ssi_signo == SIGHUP) S.reload = 1; else S.stop = 1; } }
}

/* ---- the environment */
static void env_put(const char *k, const char *v)
{
	size_t l = strlen(k); char *s = malloc(l + strlen(v) + 2); if (!s) abort(); sprintf(s, "%s=%s", k, v);
	for (int i = 0; i < S.nenv; i++) if (!strncmp(S.env[i], k, l) && S.env[i][l] == '=') { free(S.env[i]); S.env[i] = s; return; }
	if (S.nenv < 598) { S.env[S.nenv++] = s; S.env[S.nenv] = NULL; } else free(s);
}
static void env_del(const char *k) { size_t l = strlen(k); for (int i = 0; i < S.nenv; i++) if (!strncmp(S.env[i], k, l) && S.env[i][l] == '=') { free(S.env[i]); S.env[i] = S.env[--S.nenv]; S.env[S.nenv] = NULL; i--; } }
static void env_word(const char *w) { const char *e = strchr(w, '='); if (!e || e == w || e - w > 200) return; for (const char *c = w; c < e; c++) if (!isalnum((unsigned char)*c) && *c != '_') return; char k[204]; snprintf(k, sizeof k, "%.*s", (int)(e - w), w); env_put(k, e + 1); }
static int env_file(const char *v)
{
	int opt = *v == '-'; if (opt) v++; char *p = su_expand(v, &S.sp, NULL); if (!p) return -1;
	static char g[32][700]; int any = 0, gn = *p == '/' ? matches(p, g, 32) : 0;
	for (int i = 0; i < gn; i++) {
		size_t n; char *t = slurp(g[i], SU_MAXFILE, &n); if (!t) continue; any = 1;
		for (char *sv, *l = strtok_r(t, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
			while (isspace((unsigned char)*l)) l++; if (!*l || *l == '#' || *l == ';') continue; if (!strncmp(l, "export ", 7)) l += 7;
			char *e = strchr(l, '='); if (!e) continue; char *q = e + 1; size_t m = strlen(q); while (m && isspace((unsigned char)q[m - 1])) q[--m] = 0;
			if (m > 1 && (*q == '"' || *q == '\'') && q[m - 1] == *q) { char qc = *q; q[m - 1] = 0; q++; if (qc == '"') { char *w = q; for (char *r = q; *r; r++) { if (*r == '\\' && r[1] && strchr("\\\"$`", r[1])) r++; *w++ = *r; } *w = 0; } }
			memmove(e + 1, q, strlen(q) + 1); env_word(l); }
		free(t); }
	if (!any && !opt) { note("its settings are not there: %s", p); tell("its settings are not there (EnvironmentFile=%.300s)", p); free(p); return -1; }
	free(p); return 0;
}
static int make_env(void)
{
	while (S.nenv) free(S.env[--S.nenv]); S.env[0] = NULL;
	env_put("PATH", g_user ? "/usr/local/bin:/usr/bin:/bin:/usr/local/games:/usr/games" : "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin"); env_put("LANG", "C.UTF-8");
	if (S.hasuser || g_user) { env_put("HOME", S.who.home); env_put("USER", S.who.name); env_put("LOGNAME", S.who.name); env_put("SHELL", S.who.shell); }
	if (g_user) { env_put("XDG_RUNTIME_DIR", S.sp.rt); if (!access("/run/user/1000/bus", F_OK)) env_put("DBUS_SESSION_BUS_ADDRESS", "unix:path=/run/user/1000/bus");
		if (!access("/run/user/1000/pulse/native", F_OK)) env_put("PULSE_SERVER", "unix:/run/user/1000/pulse/native"); env_put("DISPLAY", ":0"); }
	{ unsigned char r[16] = {0}; char h[33]; int f = open("/dev/urandom", O_RDONLY | O_CLOEXEC); if (f >= 0) { if (read(f, r, 16)) {} close(f); } for (int i = 0; i < 16; i++) sprintf(h + 2 * i, "%02x", r[i]); env_put("INVOCATION_ID", h); }
	const char *v[64]; int n = su_list(&S.u, "Service", "Environment", v, 64); su_words w;
	for (int i = 0; i < n; i++) { char *x = su_expand(v[i], &S.sp, NULL); if (!x || su_split(x, &w) < 0) { free(x); note("Environment= cannot be read: %s", v[i]); continue; } for (int k = 0; k < w.n; k++) env_word(w.v[k]); su_words_free(&w); free(x); }
	n = su_list(&S.u, "Service", "EnvironmentFile", v, 64); for (int i = 0; i < n; i++) if (env_file(v[i])) return -1;
	n = su_list(&S.u, "Service", "UnsetEnvironment", v, 64); for (int i = 0; i < n; i++) if (su_split(v[i], &w) >= 0) { for (int k = 0; k < w.n; k++) env_del(w.v[k]); su_words_free(&w); }
	return 0;
}

/* ---- its folders (RuntimeDirectory= and the others): made below the base one step at a time, no link followed, its own user's */
static const struct { const char *key, *env; } DIRS[] = { {"RuntimeDirectory", "RUNTIME_DIRECTORY"}, {"StateDirectory", "STATE_DIRECTORY"}, {"CacheDirectory", "CACHE_DIRECTORY"}, {"LogsDirectory", "LOGS_DIRECTORY"}, {"ConfigurationDirectory", "CONFIGURATION_DIRECTORY"} };
static const char *dir_base(int k) { const char *b[] = {S.sp.rt, S.sp.state, S.sp.cache, S.sp.logs, S.sp.conf}; return b[k]; }
static int make_dirs(void)
{
	for (int k = 0; k < 5; k++) {
		const char *v[16]; int n = su_list(&S.u, "Service", DIRS[k].key, v, 16); if (!n) continue;
		char mk[60]; snprintf(mk, sizeof mk, "%sMode", DIRS[k].key); mode_t m = (mode_t)strtoul(su_val(&S.u, "Service", mk, "755"), NULL, 8) & 07777; char all[2048] = ""; su_words w;
		for (int i = 0; i < n; i++) { char *x = su_expand(v[i], &S.sp, NULL); if (!x || su_split(x, &w) < 0) { free(x); return -1; } free(x);
			for (int j = 0; j < w.n; j++) {
				char *rel = w.v[j]; rel[strcspn(rel, ":")] = 0; if (!*rel || *rel == '/' || strstr(rel, "..") || strlen(rel) > 300) { note("a folder's name is not right: %s", rel); su_words_free(&w); return -1; }
				if (g_user) mkdirs(dir_base(k), 0755);
				int d = open(dir_base(k), O_RDONLY | O_DIRECTORY | O_CLOEXEC); char t[320]; snprintf(t, sizeof t, "%s", rel); char *sv;
				for (char *c = strtok_r(t, "/", &sv); c && d >= 0; c = strtok_r(NULL, "/", &sv)) { mkdirat(d, c, 0755); int e = openat(d, c, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); close(d); d = e; }
				if (d < 0 || (!g_user && fchown(d, S.who.uid, S.gid)) || fchmod(d, m)) { note("the folder %s/%s could not be made (%s)", dir_base(k), rel, strerror(errno)); if (d >= 0) close(d); su_words_free(&w); return -1; }
				close(d); size_t l = strlen(all); snprintf(all + l, sizeof all - l, "%s%s/%s", l ? ":" : "", dir_base(k), rel); }
			su_words_free(&w); }
		env_put(DIRS[k].env, all);
	}
	return 0;
}
static void drop_dirs(void)   /* the runtime folder goes with the service */
{
	const char *pv = su_val(&S.u, "Service", "RuntimeDirectoryPreserve", "no"), *v[16]; if (su_true(pv) || !strcmp(pv, "restart")) return;
	int n = su_list(&S.u, "Service", "RuntimeDirectory", v, 16); su_words w;
	for (int i = 0; i < n; i++) { char *x = su_expand(v[i], &S.sp, NULL); if (x && su_split(x, &w) >= 0) { for (int j = 0; j < w.n; j++) { w.v[j][strcspn(w.v[j], ":")] = 0; if (!*w.v[j] || strstr(w.v[j], "..")) continue;
		pid_t c = fork(); if (c > 0) { waitpid(c, NULL, 0); continue; } if (c < 0) continue;
		/* (the folders above it step by step, no link followed: one of them may be the service's own user's) */
		int d = open(S.sp.rt, O_RDONLY | O_DIRECTORY | O_CLOEXEC); char *last = strrchr(w.v[j], '/'), *sv; if (last) { *last++ = 0; for (char *q = strtok_r(w.v[j], "/", &sv); q && d >= 0; q = strtok_r(NULL, "/", &sv)) { int e = openat(d, q, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); close(d); d = e; } } else last = w.v[j];
		if (d >= 0 && *last && !fchdir(d)) execl("/bin/rm", "rm", "-rf", "--one-file-system", "--", last, (char *)NULL); _exit(127); } su_words_free(&w); } free(x); }
}

/* ---- a program of the service's, from fork to exec. What fails is told through e: which step, and errno */
static int ro(const char *p) { struct mount_attr a = {.attr_set = MOUNT_ATTR_RDONLY}; return (int)syscall(SYS_mount_setattr, AT_FDCWD, p, AT_RECURSIVE, &a, sizeof a); }
static int self_bind(const char *p) { return mount(p, p, NULL, MS_BIND | MS_REC, NULL); }
/* the walls a system service's unit asks for, in a mount namespace of its own: only ever less than Debian's root has. What its unit leaves
   writable below a read-only part is taken hold of first and put back on top; what is closed below one of those is then closed again. */
static struct { char p[300]; int opt; } wa[96]; static int nwa, wfd[96];
static int wa_list(const char *key, int dir)   /* dir: one of DIRS, its folders below its base */
{
	const char *v[64]; su_words w; int n = su_list(&S.u, "Service", key, v, 64);
	for (int i = 0; i < n; i++) {
		char *x = su_expand(v[i], &S.sp, NULL); int k = x ? su_split(x, &w) : -1; free(x); if (k < 0) return -1;
		for (int j = 0; j < w.n && nwa < 96; j++) { const char *p = w.v[j]; wa[nwa].opt = 0;
			if (dir >= 0) { w.v[j][strcspn(w.v[j], ":")] = 0; snprintf(wa[nwa++].p, 300, "%.150s/%.140s", dir_base(dir), p); continue; }
			for (; *p == '-' || *p == '+'; p++) if (*p == '-') wa[nwa].opt = 1;
			if (*p == '/' && strlen(p) < 300) snprintf(wa[nwa++].p, 300, "%s", p); else if (*p == '/') { su_words_free(&w); return -1; } }
		su_words_free(&w); }
	return 0;
}
static int under(const char *p, int nrw) { for (int i = 0; i < nrw; i++) { size_t l = strlen(wa[i].p); while (l > 1 && wa[i].p[l - 1] == '/') l--; if (l == 1 || (!strncmp(p, wa[i].p, l) && p[l] == '/')) return 1; } return 0; }
static int shut(const char *p, int how, int opt)   /* 0 read only, 1 not to be entered, 2 an empty one */
{
	struct stat st; if (stat(p, &st)) return opt ? 0 : -1;
	if (!how) return self_bind(p) || ro(p); if (!S_ISDIR(st.st_mode)) return mount("/dev/null", p, NULL, MS_BIND, NULL);
	return mount("tmpfs", p, "tmpfs", MS_NOSUID | MS_NODEV | MS_NOEXEC, how == 1 ? "mode=000,size=4k" : "mode=755,size=4k");
}
static int yes_or(const char *v) { return v && *v && strcasecmp(v, "no") && strcasecmp(v, "false") && strcasecmp(v, "off") && strcmp(v, "0"); }
static int walls(void)
{
	static const char *const K[] = {"PrivateTmp", "ProtectSystem", "ProtectHome", "ReadOnlyPaths", "InaccessiblePaths", "ReadOnlyDirectories", "InaccessibleDirectories", NULL}; int want = 0;
	for (int i = 0; K[i]; i++) want |= yes_or(su_get(&S.u, "Service", K[i]));
	if (!want) return 0;
	if (unshare(CLONE_NEWNS) || mount(NULL, "/", NULL, MS_REC | MS_SLAVE, NULL)) return -1;
	const char *ps = su_val(&S.u, "Service", "ProtectSystem", "no"), *ph = su_val(&S.u, "Service", "ProtectHome", "no"); int tmp = yes_or(su_get(&S.u, "Service", "PrivateTmp"));
	nwa = 0; if (wa_list("ReadWritePaths", -1) || wa_list("ReadWriteDirectories", -1)) return -1; for (int k = 0; k < 5; k++) if (wa_list(DIRS[k].key, k)) return -1;
	int rw = nwa; if (wa_list("ReadOnlyPaths", -1) || wa_list("ReadOnlyDirectories", -1)) return -1; int rd = nwa; if (wa_list("InaccessiblePaths", -1) || wa_list("InaccessibleDirectories", -1)) return -1;
	if (nwa >= 96) { errno = E2BIG; return -1; }
	if (tmp && (mount("tmpfs", "/tmp", "tmpfs", MS_NOSUID | MS_NODEV, "mode=1777") || mount("tmpfs", "/var/tmp", "tmpfs", MS_NOSUID | MS_NODEV, "mode=1777"))) return -1;
	for (int i = 0; i < rw; i++) wfd[i] = (int)syscall(SYS_open_tree, AT_FDCWD, wa[i].p, 1 /* OPEN_TREE_CLONE */ | AT_RECURSIVE | O_CLOEXEC);
	for (int again = 0; again < 2; again++) {
#define SHUT(p, how, opt) do { if ((!again || under(p, rw)) && shut(p, how, opt)) return -1; } while (0)
		if (!strcmp(ps, "strict")) {
			DIR *d = opendir("/"); struct dirent *e; if (!d) return -1;
			while ((e = readdir(d))) { char p[300]; struct stat st; snprintf(p, sizeof p, "/%s", e->d_name); if (e->d_name[0] == '.' || lstat(p, &st) || !S_ISDIR(st.st_mode) || !strcmp(p, "/dev") || !strcmp(p, "/proc") || !strcmp(p, "/sys") || (tmp && !strcmp(p, "/tmp"))) continue;
				if (!again && (self_bind(p) || ro(p))) { closedir(d); return -1; } }
			closedir(d); struct mount_attr a = {.attr_set = MOUNT_ATTR_RDONLY}; if (!again && syscall(SYS_mount_setattr, AT_FDCWD, "/", 0, &a, sizeof a)) return -1;
			if (tmp && !again && mount("tmpfs", "/var/tmp", "tmpfs", MS_NOSUID | MS_NODEV, "mode=1777")) return -1;
		} else if (yes_or(ps)) { SHUT("/usr", 0, 1); SHUT("/boot", 0, 1); if (!strcmp(ps, "full")) SHUT("/etc", 0, 1); }
		if (yes_or(ph)) { int how = !strcmp(ph, "read-only") ? 0 : !strcmp(ph, "tmpfs") ? 2 : 1; SHUT("/home", how, 1); SHUT("/root", how, 1); SHUT("/run/user", how, 1); }
		for (int i = rw; i < nwa; i++) SHUT(wa[i].p, i >= rd, wa[i].opt);
#undef SHUT
		if (!again) for (int i = 0; i < rw; i++) if (wfd[i] >= 0) { if (syscall(SYS_move_mount, wfd[i], "", AT_FDCWD, wa[i].p, 4 /* MOVE_MOUNT_F_EMPTY_PATH */)) return -1; close(wfd[i]); }
	}
	return 0;
}
static int cap_num(const char *n)
{
	static const char *const C[] = {"chown", "dac_override", "dac_read_search", "fowner", "fsetid", "kill", "setgid", "setuid", "setpcap", "linux_immutable", "net_bind_service", "net_broadcast", "net_admin", "net_raw", "ipc_lock", "ipc_owner", "sys_module",
		"sys_rawio", "sys_chroot", "sys_ptrace", "sys_pacct", "sys_admin", "sys_boot", "sys_nice", "sys_resource", "sys_time", "sys_tty_config", "mknod", "lease", "audit_write", "audit_control", "setfcap", "mac_override", "mac_admin", "syslog", "wake_alarm", "block_suspend", "audit_read", "perfmon", "bpf", "checkpoint_restore"};
	if (strncasecmp(n, "CAP_", 4)) return -1; for (int i = 0; i < (int)(sizeof C / sizeof *C); i++) if (!strcasecmp(C[i], n + 4)) return i;
	return -1;
}
/* the capabilities a key names (def: when it is not there) */
static unsigned long long caps_of(const char *key, unsigned long long def)
{
	if (!su_get(&S.u, "Service", key)) return def; unsigned long long r = 0; int first = 1; su_words w;
	for (int i = 0; i < S.u.n; i++) { if (strcmp(S.u.kv[i].key, key) || strcmp(S.u.kv[i].sec, "Service")) continue; const char *v = S.u.kv[i].val; if (!*v) { r = 0; first = 1; continue; }
		int inv = *v == '~'; unsigned long long m = 0; if (su_split(v + inv, &w) < 0) continue; for (int k = 0; k < w.n; k++) { int c = cap_num(w.v[k]); if (c >= 0) m |= 1ULL << c; } su_words_free(&w);
		if (inv) { if (first) r = ~0ULL; r &= ~m; } else r |= m; first = 0; }
	return r;
}
static int out_open(const char *v, int err)   /* StandardOutput=: -1 for the log */
{
	int fl = !strncmp(v, "append:", 7) ? O_APPEND : !strncmp(v, "truncate:", 9) ? O_TRUNC : !strncmp(v, "file:", 5) ? 0 : -1;
	if (!strcmp(v, "null")) return open("/dev/null", O_WRONLY); if (fl < 0) return -1;
	char *p = su_expand(strchr(v, ':') + 1, &S.sp, NULL); int f = p && *p == '/' ? open(p, O_WRONLY | O_CREAT | O_NOCTTY | fl, 0644) : -1; (void)err; free(p); return f < 0 ? -2 : f;
}
static const char *const STAGE[] = {"", "its log", "its walls", "its own network", "its user's groups", "its user", "its capabilities", "its working folder", "the program"};
static void child(const su_cmd *c, int e)
{
#define DIE(n) do { int x_[2] = {n, errno}; if (write(e, x_, sizeof x_)) {} _exit(n == 8 ? 203 : 200); } while (0)
	sigset_t none; sigemptyset(&none); sigprocmask(SIG_SETMASK, &none, NULL); for (int i = 1; i < 32; i++) signal(i, SIG_DFL);
	setsid(); int nul = open("/dev/null", O_RDONLY); dup2(nul, 0);
	const char *so = su_val(&S.u, "Service", "StandardOutput", "journal"), *se = su_val(&S.u, "Service", "StandardError", "inherit");
	int o = out_open(so, 0); if (o == -2) DIE(1); dup2(o < 0 ? S.logp[1] : o, 1); if (!strcmp(se, "inherit")) dup2(1, 2); else { o = out_open(se, 1); if (o == -2) DIE(1); dup2(o < 0 ? S.logp[1] : o, 2); }
	umask((mode_t)strtoul(su_val(&S.u, "Service", "UMask", "0022"), NULL, 8) & 0777);
	{ const char *v = su_get(&S.u, "Service", "Nice"); if (v && *v && setpriority(PRIO_PROCESS, 0, atoi(v))) {} }
	{ static const struct { const char *k; int r; } L[] = { {"LimitNOFILE", RLIMIT_NOFILE}, {"LimitNPROC", RLIMIT_NPROC}, {"LimitCORE", RLIMIT_CORE} };   /* (never above what Debian has: as much as there is, then) */
	  for (int i = 0; i < 3; i++) { const char *v = su_get(&S.u, "Service", L[i].k); struct rlimit r; if (!v || !*v || getrlimit(L[i].r, &r)) continue; const char *h = strchr(v, ':'); rlim_t s = !strncmp(v, "infinity", 8) ? RLIM_INFINITY : strtoull(v, NULL, 10), m = h ? (!strcmp(h + 1, "infinity") ? RLIM_INFINITY : strtoull(h + 1, NULL, 10)) : s;
		if (m < r.rlim_max) r.rlim_max = m; r.rlim_cur = s < r.rlim_max ? s : r.rlim_max; setrlimit(L[i].r, &r); } }
	{ const char *v = su_get(&S.u, "Service", "OOMScoreAdjust"); int f = v && *v ? open("/proc/self/oom_score_adj", O_WRONLY | O_CLOEXEC) : -1; if (f >= 0) { if (write(f, v, strlen(v))) {} close(f); } }
	if (!g_user) {
		if (!c->full && walls()) DIE(2);
		if (su_bool(&S.u, "Service", "PrivateNetwork", 0)) { if (unshare(CLONE_NEWNET)) DIE(3); int s = socket(AF_INET, SOCK_DGRAM | SOCK_CLOEXEC, 0); struct ifreq r; memset(&r, 0, sizeof r); snprintf(r.ifr_name, IFNAMSIZ, "lo"); r.ifr_flags = IFF_UP | IFF_RUNNING; if (s < 0 || ioctl(s, SIOCSIFFLAGS, &r)) DIE(3); close(s); }
		unsigned long long keep = caps_of("CapabilityBoundingSet", ~0ULL), amb = caps_of("AmbientCapabilities", 0) & keep;
		if (!c->full) for (int i = 0; i < 64; i++) if (!(keep >> i & 1) && prctl(PR_CAPBSET_READ, i) == 1 && prctl(PR_CAPBSET_DROP, i)) DIE(6);
		int drop = (S.hasuser || su_get(&S.u, "Service", "Group")) && !c->full;
		if (drop) {
			gid_t g[64]; int n = groups_of(S.who.name, g, 48); const char *v[16]; int k = su_list(&S.u, "Service", "SupplementaryGroups", v, 16); su_words w;
			for (int i = 0; i < k; i++) if (su_split(v[i], &w) >= 0) { for (int j = 0; j < w.n && n < 64; j++) { unsigned x; if (find_group(w.v[j], &x)) { errno = ENOENT; DIE(4); } g[n++] = x; } su_words_free(&w); }
			if (setgroups((size_t)n, g) || setresgid(S.gid, S.gid, S.gid)) DIE(4);
			if (amb && prctl(PR_SET_KEEPCAPS, 1)) DIE(6);
			if (setresuid(S.who.uid, S.who.uid, S.who.uid)) DIE(5);
		} else if (setgroups(0, NULL)) DIE(4);
		if (amb && drop) { struct __user_cap_header_struct h = {_LINUX_CAPABILITY_VERSION_3, 0}; struct __user_cap_data_struct d[2]; for (int i = 0; i < 2; i++) d[i].effective = d[i].permitted = d[i].inheritable = (unsigned)(amb >> (32 * i));
			if (syscall(SYS_capset, &h, d)) DIE(6); for (int i = 0; i < 64; i++) if (amb >> i & 1 && prctl(PR_CAP_AMBIENT, PR_CAP_AMBIENT_RAISE, i, 0, 0)) DIE(6); }
	}
	if (su_bool(&S.u, "Service", "NoNewPrivileges", 0) && prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) DIE(6);
	{ const char *v = su_val(&S.u, "Service", "WorkingDirectory", g_user ? "~" : "/"); int opt = *v == '-'; if (opt) v++; char *p = !strcmp(v, "~") ? strdup(S.who.home) : su_expand(v, &S.sp, NULL); if (!p || chdir(p)) { if (!opt) DIE(7); if (chdir("/")) {} } }
	su_cmd r = *c; if (!r.lit && su_vars(&r.w, S.env)) { errno = EINVAL; DIE(8); }
	char *prog = r.w.v[0], **av = r.w.v; if (!prog) { errno = ENOENT; DIE(8); } if (r.arg0 && av[1]) av++;
	if (strchr(prog, '/')) execve(prog, av, S.env);
	else { const char *pa = su_env(S.env, "PATH", 4); char b[PATH_MAX]; for (const char *q = pa; q && *q; q += strcspn(q, ":"), q += *q == ':') { snprintf(b, sizeof b, "%.*s/%.*s", (int)strcspn(q, ":"), q, 300, prog); if (!access(b, X_OK)) { execve(b, av, S.env); break; } } }
	DIE(8);
#undef DIE
}
static char *printable(const char *s, char *o, size_t n) { size_t k = 0; for (; *s && k + 1 < n; s++) o[k++] = (unsigned char)*s < 32 || *s == 127 ? '?' : *s; o[k] = 0; return o; }
/* started: its number, or -1 with the reason in the log and told */
static pid_t spawn(const su_cmd *c)
{
	int e[2]; if (pipe2(e, O_CLOEXEC)) return -1;
	pid_t p = fork(); if (!p) { close(e[0]); child(c, e[1]); }
	close(e[1]); int x[2]; ssize_t n = p > 0 ? read(e[0], x, sizeof x) : 0; close(e[0]); if (p < 0) return -1;
	if (n != sizeof x) return p;
	waitpid(p, NULL, 0); char q[200]; printable(c->w.v[0] ? c->w.v[0] : "", q, sizeof q); int s = x[0] > 0 && x[0] < 9 ? x[0] : 8;
	note("%s could not be started: %s: %s", q, STAGE[s], strerror(x[1])); tell("%s could not be started: %s: %s", q, STAGE[s], strerror(x[1])); S.st.code = s == 8 ? 203 : 200; snprintf(S.st.result, sizeof S.st.result, "exit-code"); return -1;
}
static int status_listed(const char *key, int st)
{
	const char *v[32]; int n = su_list(&S.u, "Service", key, v, 32), hit = 0; su_words w;
	for (int i = 0; i < n; i++) if (su_split(v[i], &w) >= 0) { for (int k = 0; k < w.n; k++) { const char *x = w.v[k]; if (isdigit((unsigned char)*x) ? WIFEXITED(st) && WEXITSTATUS(st) == atoi(x) : WIFSIGNALED(st) && !strcmp(strncmp(x, "SIG", 3) ? x : x + 3, sigabbrev_np(WTERMSIG(st)) ? sigabbrev_np(WTERMSIG(st)) : "")) hit = 1; } su_words_free(&w); }
	return hit;
}
static int clean(int st, int oneshot)
{
	if (WIFEXITED(st) && !WEXITSTATUS(st)) return 1;
	if (!oneshot && WIFSIGNALED(st) && (WTERMSIG(st) == SIGTERM || WTERMSIG(st) == SIGHUP || WTERMSIG(st) == SIGINT || WTERMSIG(st) == SIGPIPE)) return 1;
	return status_listed("SuccessExitStatus", st);
}
static void result_of(int st) { S.st.code = WIFEXITED(st) ? WEXITSTATUS(st) : WTERMSIG(st); snprintf(S.st.result, sizeof S.st.result, "%s", WIFEXITED(st) ? "exit-code" : WCOREDUMP(st) ? "core-dump" : "signal"); }
static long long tmo(const char *key, long long def_us) { const char *v = su_get(&S.u, "Service", key); if (!v || !*v) v = su_get(&S.u, "Service", "TimeoutSec"); if (!v || !*v) return def_us; long long t = su_time(v); return t < 0 ? def_us : t ? t : SU_INF; }
static long long left(long long end) { long long l = end - now_ms(); return l < 0 ? 0 : l > 3600000 ? 3600000 : l; }
/* the commands of a key, one after the other: 0, or how the first that counts failed (-1: not started, stopped, or out of time) */
static int commands(const char *key, long long us, int *st, int stopping)
{
	const char *v[64]; int n = su_list(&S.u, "Service", key, v, 64); long long end = us == SU_INF ? LLONG_MAX : now_ms() + us / 1000; if (st) *st = 0;
	for (int i = 0; i < n; i++) {
		char bad = 0, *x = su_expand(v[i], &S.sp, &bad); if (!x) { note("%s= uses %%%c, which is not known here", key, bad); tell("%s= uses %%%c, which is not known here", key, bad); return -1; }
		const char *s = x; su_cmd c; int r = 0;
		while ((r = su_cmd_next(&s, &c)) > 0) {
			if (!strcmp(key, "ExecStart")) note("starting %s", c.w.v[0]);
			S.ctl_gone = 0; S.ctl = spawn(&c); int ign = c.ign; su_words_free(&c.w); if (S.ctl < 0) { if (ign) continue; free(x); return -1; }
			if (!strcmp(key, "ExecStart")) { S.main = S.ctl; save("activating", "start"); }
			while (!S.ctl_gone && (stopping || !S.stop) && left(end)) step((int)left(end));
			if (!S.ctl_gone) { int k = S.stop && !stopping; kill(S.ctl, k ? SIGTERM : SIGKILL); long long e2 = now_ms() + 5000; while (!S.ctl_gone && left(e2)) step((int)left(e2)); if (!S.ctl_gone) { kill(S.ctl, SIGKILL); while (!S.ctl_gone) step(1000); }
				if (!k) { note("%s= took too long", key); tell("it took too long (%s=)", key); snprintf(S.st.result, sizeof S.st.result, "timeout"); } S.ctl = 0; free(x); return -1; }
			S.ctl = 0; if (!clean(S.ctl_st, 1) && !ign) { if (st) *st = S.ctl_st; free(x); return 1; }
		}
		free(x); if (r < 0) { note("%s= cannot be read: %s", key, v[i]); tell("%s= cannot be read", key); return -1; }
	}
	return 0;
}
/* ends what the service started: as KillMode= and the time it may take say */
static void end_all(void)
{
	const char *km = su_val(&S.u, "Service", "KillMode", "control-group"); long long us = tmo("TimeoutStopSec", STOPMAX * 1000000LL), cap = S.st.stopmax * 1000LL; long long end = now_ms() + (us / 1000 > cap ? cap : us / 1000);
	if (!strcmp(km, "none")) return; int whole = !strcmp(km, "control-group") || !strcmp(km, "mixed"), sig = SIGTERM; const char *ks = su_val(&S.u, "Service", "KillSignal", "SIGTERM");
	for (int i = 1; i < 32; i++) if (sigabbrev_np(i) && !strcmp(sigabbrev_np(i), strncmp(ks, "SIG", 3) ? ks : ks + 3)) sig = i;
	if (isdigit((unsigned char)*ks) && atoi(ks) > 0 && atoi(ks) < 32) sig = atoi(ks);
	if (!strcmp(km, "control-group")) { each(sig, 0); if (sig != SIGCONT) each(SIGCONT, 0); } else if (S.main > 1 && !S.main_gone && ours(S.main)) kill(S.main, sig);
	while (left(end) && (whole ? each(0, 0) : S.main > 1 && !S.main_gone && ours(S.main))) { long long l = left(end); step(l > 200 ? 200 : (int)l); }
	if (!su_bool(&S.u, "Service", "SendSIGKILL", 1)) return;
	if (whole) { for (int i = 0; i < 100 && each(SIGKILL, 0); i++) { if (!i) note("it did not end in time: ended by force"); step(50); } } else if (S.main > 1 && !S.main_gone && ours(S.main)) { kill(S.main, SIGKILL); for (int i = 0; i < 40 && !S.main_gone; i++) step(50); }
}
static pid_t only_child(void)   /* (a forking service with no PIDFile=: its main program, when one is left) */
{
	DIR *d = opendir("/proc"); struct dirent *e; pid_t r = 0, me = getpid(); int n = 0;
	while (d && (e = readdir(d))) { pid_t p = isdigit((unsigned char)e->d_name[0]) ? atoi(e->d_name) : 0; if (p > 1 && parent_of(p) == me) { r = p; n++; } } if (d) closedir(d); return n == 1 ? r : 0;
}
static void main_env(void) { char b[16]; if (S.main > 1 && !S.main_gone) { snprintf(b, sizeof b, "%d", (int)S.main); env_put("MAINPID", b); } else env_del("MAINPID"); }
/* started, and ready as its Type= says: 0; 1: a oneshot that is done; 2: its ExecCondition= said no; -1: it failed */
static int activate(void)
{
	const char *t = su_val(&S.u, "Service", "Type", "simple"); int one = !strcmp(t, "oneshot"), noti = !strncmp(t, "notify", 6), st = 0;
	long long lim = tmo("TimeoutStartSec", one ? SU_INF : 90000000LL); S.main = 0; S.main_gone = 0; S.ready = 0; snprintf(S.st.result, sizeof S.st.result, "success"); S.st.code = 0;
	save("activating", "start-pre"); if (make_env() || make_dirs()) { tell("its folders or settings could not be made ready"); snprintf(S.st.result, sizeof S.st.result, "resources"); return -1; }
	if (noti) { char p[500]; fpath(p, sizeof p, S.u.name, "notify"); env_put("NOTIFY_SOCKET", p); }
	int r = commands("ExecCondition", lim, &st, 0); if (r == 1 && WIFEXITED(st) && WEXITSTATUS(st) < 255) { note("not started: ExecCondition= says no"); tell("ok"); return 2; } if (r) goto bad;
	if ((r = commands("ExecStartPre", lim, &st, 0))) goto bad;
	if (one) { if ((r = commands("ExecStart", lim, &st, 0))) goto bad; S.main = 0; }
	else {
		const char *v[1]; if (!su_list(&S.u, "Service", "ExecStart", v, 1)) goto post;
		char b = 0, *x = su_expand(v[0], &S.sp, &b); const char *s = x; su_cmd c; if (!x) { note("ExecStart= uses %%%c, which is not known here", b); tell("ExecStart= uses %%%c, which is not known here", b); return -1; }
		if (su_cmd_next(&s, &c) < 1) { free(x); note("ExecStart= cannot be read"); tell("ExecStart= cannot be read"); return -1; }
		note("starting %s", c.w.v[0]); pid_t p = spawn(&c); su_words_free(&c.w); free(x); if (p < 0) return -1;
		S.main = p; save("activating", "start"); long long end = lim == SU_INF ? LLONG_MAX : now_ms() + lim / 1000;
		if (noti) { while (!S.ready && !S.main_gone && !S.stop && left(end)) step((int)left(end));
			if (!S.ready && S.main_gone) { st = S.main_st; r = 1; if (clean(st, 1)) { note("it ended before it said that it was ready"); tell("it ended before it said that it was ready"); snprintf(S.st.result, sizeof S.st.result, "protocol"); return -1; } goto bad; }
			if (!S.ready) { if (!S.stop) { note("it did not say in time that it was ready"); tell("it did not say in time that it was ready"); snprintf(S.st.result, sizeof S.st.result, "timeout"); } return -1; } }
		else if (!strcmp(t, "forking")) {
			while (!S.main_gone && !S.stop && left(end)) step((int)left(end));
			if (!S.main_gone) { if (!S.stop) { note("it did not go to the background in time (Type=forking)"); tell("it did not go to the background in time (Type=forking)"); snprintf(S.st.result, sizeof S.st.result, "timeout"); } return -1; }
			if (!clean(S.main_st, 1)) { st = S.main_st; r = 1; goto bad; }
			S.main = 0; S.main_gone = 0; const char *pf = su_val(&S.u, "Service", "PIDFile", ""); char f[700]; char *y = su_expand(pf, &S.sp, NULL); snprintf(f, sizeof f, "%s%.600s", y && *y == '/' ? "" : g_user ? "/run/user/1000/" : "/run/", y ? y : ""); free(y);
			if (*pf) { long long e2 = now_ms() + 10000; if (e2 > end) e2 = end; while (!S.main && !S.stop && left(e2)) { char *q = slurp(f, 64, NULL); pid_t m = q ? atoi(q) : 0; free(q); if (m > 1 && ours(m)) S.main = m; else { if (!each(0, 0)) break; step(100); } }
				if (!S.main) note("no process of this service is named in %s", f); }
			if (!S.main && su_bool(&S.u, "Service", "GuessMainPID", 1)) S.main = only_child();
			if (!S.main && !each(0, 0)) { note("nothing of it was left running"); tell("nothing of it was left running"); snprintf(S.st.result, sizeof S.st.result, "protocol"); return -1; } }
	}
post:	if (S.stop) return -1;
	main_env(); r = commands("ExecStartPost", lim, &st, 0); if (r) goto bad;
	return one ? 1 : 0;
bad:	if (r == 1) { result_of(st); note("it failed (%s %d)", WIFEXITED(st) ? "exit status" : "signal", S.st.code); tell("it failed (%s %d)", WIFEXITED(st) ? "exit status" : "signal", S.st.code); }
	else if (!S.stop) { if (!strcmp(S.st.result, "success")) snprintf(S.st.result, sizeof S.st.result, "exit-code"); tell("it failed"); }
	return -1;
}
static void do_reload(void)
{
	S.reload = 0; int st = 0, r; main_env(); save("reloading", "reload"); const char *v[1]; int has = su_list(&S.u, "Service", "ExecReload", v, 1);
	if (!has && !strcmp(su_val(&S.u, "Service", "Type", ""), "notify-reload") && S.main > 1) { kill(S.main, SIGHUP); r = 0; } else r = has ? commands("ExecReload", tmo("TimeoutStartSec", 90000000LL), &st, 0) : -1;
	note(r ? "the reload failed" : "reloaded"); S.st.reloads++; S.st.reloadrc = r ? 1 : 0; save("active", S.main ? "running" : "exited");
}
/* the units of a .timer */
static int timer_loop(void);
static int start_unit(const char *name, int depth, int wait, char *why, size_t wn);

static int supervise(const char *name)
{
	S.client = fcntl(3, F_GETFD) >= 0 ? 3 : -1; if (S.client >= 0) fcntl(3, F_SETFD, FD_CLOEXEC);
	if (places()) return 1; if (!load(&S.u, name) || S.u.masked || *S.u.bad) { tell("%s", *S.u.bad ? S.u.bad : "it is not there any more"); return 1; }
	umask(022); mkdirs(g_run, 0755); char p[500]; fpath(p, sizeof p, S.u.name, "lock");
	int l = open(p, O_RDWR | O_CREAT | O_NOFOLLOW | O_CLOEXEC, 0644); struct flock fl = {.l_type = F_WRLCK, .l_whence = SEEK_SET};
	if (l < 0) { tell("%s could not be made (%s)", p, strerror(errno)); return 1; } if (fcntl(l, F_SETLK, &fl)) { tell("ok"); return 0; }   /* (kept already) */
	prctl(PR_SET_NAME, "rudolf-svc"); int timer = !strcmp(su_kind(S.u.name), "timer"); if (!timer) prctl(PR_SET_CHILD_SUBREAPER, 1);
	log_open(); S.notify = -1; if (pipe2(S.logp, O_CLOEXEC | O_NONBLOCK)) return 1; fcntl(S.logp[1], F_SETFL, 0);
	sigset_t m; sigemptyset(&m); sigaddset(&m, SIGCHLD); sigaddset(&m, SIGTERM); sigaddset(&m, SIGINT); sigaddset(&m, SIGHUP); sigprocmask(SIG_SETMASK, &m, NULL); signal(SIGCHLD, SIG_DFL); S.sig = signalfd(-1, &m, SFD_CLOEXEC | SFD_NONBLOCK);
	/* who it runs as */
	char me[16]; const char *un = su_val(&S.u, "Service", "User", ""); snprintf(me, sizeof me, "%u", (unsigned)getuid()); S.hasuser = !g_user && *un;
	S.sp = (su_spec){S.u.name, g_home, g_user ? "rudolf" : "root", me, me, "/run", "/var/lib", "/var/cache", "/var/log", "/etc", S.host}; gethostname(S.host, sizeof S.host - 1);
	char *uw = S.hasuser ? su_expand(un, &S.sp, NULL) : NULL;
	if (find_user(S.hasuser ? (uw ? uw : "") : me, &S.who)) { if (S.hasuser) { note("there is no user %s in Debian", un); tell("there is no user %.60s in Debian", un); snprintf(S.st.result, sizeof S.st.result, "resources"); save("failed", "failed"); return 1; } snprintf(S.who.name, sizeof S.who.name, "root"); snprintf(S.who.home, sizeof S.who.home, "/root"); snprintf(S.who.shell, sizeof S.who.shell, "/bin/sh"); }
	free(uw); S.gid = S.who.gid; { const char *g = su_val(&S.u, "Service", "Group", ""); char *x = *g ? su_expand(g, &S.sp, NULL) : NULL; if (x && !g_user && find_group(x, &S.gid)) { note("there is no group %s in Debian", x); tell("there is no group %.60s in Debian", x); snprintf(S.st.result, sizeof S.st.result, "resources"); save("failed", "failed"); return 1; } free(x); }
	snprintf(S.uids, sizeof S.uids, "%u", S.who.uid); snprintf(S.gids, sizeof S.gids, "%u", S.gid); S.sp.user = S.who.name; S.sp.uid = S.uids; S.sp.gid = S.gids;
	static char ust[4][400]; if (g_user) { S.sp.home = S.who.home; snprintf(ust[0], 400, "/run/user/%s", me); snprintf(ust[1], 400, "%s/.local/state", S.who.home); snprintf(ust[2], 400, "%s/.cache", S.who.home); snprintf(ust[3], 400, "%s/.config", S.who.home); S.sp.rt = ust[0]; S.sp.state = ust[1]; S.sp.cache = ust[2]; S.sp.logs = ust[1]; S.sp.conf = ust[3]; }
	else if (S.hasuser) S.sp.home = S.who.home;
	{ long long t = tmo("TimeoutStopSec", STOPMAX * 1000000LL) / 1000000; S.st.stopmax = t > STOPMAX ? STOPMAX : t < 1 ? 1 : (int)t; }
	snprintf(S.st.result, sizeof S.st.result, "success");
	if (timer) return timer_loop();
	{ char u[900]; su_undone(&S.u, g_user, u, sizeof u); if (*u) note("read but not done here: %s", u); }
	if (!strncmp(su_val(&S.u, "Service", "Type", ""), "notify", 6)) {
		struct sockaddr_un a = {.sun_family = AF_UNIX}; fpath(p, sizeof p, S.u.name, "notify"); unlink(p); S.notify = socket(AF_UNIX, SOCK_DGRAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0); int on = 1; setsockopt(S.notify, SOL_SOCKET, SO_PASSCRED, &on, sizeof on);
		if (strlen(p) >= sizeof a.sun_path) { tell("its name is too long for Type=notify"); return 1; } memcpy(a.sun_path, p, strlen(p) + 1); if (bind(S.notify, (struct sockaddr *)&a, sizeof a) || chmod(p, 0666)) { tell("its ready signal could not be set up (%s)", strerror(errno)); return 1; } }
	const char *pol = su_val(&S.u, "Service", "Restart", "no"); int burst = atoi(su_val(&S.u, "Unit", "StartLimitBurst", su_val(&S.u, "Service", "StartLimitBurst", "5"))); long long iv = su_time(su_val(&S.u, "Unit", "StartLimitIntervalSec", su_val(&S.u, "Unit", "StartLimitInterval", su_val(&S.u, "Service", "StartLimitInterval", "10s"))));
	long long rs = su_time(su_val(&S.u, "Service", "RestartSec", "100ms")); if (rs < 100000) rs = 100000; if (rs > 86400000000LL) rs = 86400000000LL; if (burst < 1 || iv <= 0) { burst = 1000; iv = 10000000; } if (burst > 1000) burst = 1000;
	static long long when[1000]; int nw = 0, failed = 0;
	for (;;) {
		when[nw++ % burst] = now_ms();
		int r = activate(), st = 0, ok = r >= 0, rem = su_bool(&S.u, "Service", "RemainAfterExit", 0), by_hand;
		if (!r || (r == 1 && rem)) {
			save("active", r == 1 ? "exited" : "running"); tell("ok"); int gone = r == 1;
			while (!S.stop) {
				if (!gone && (S.main ? S.main_gone : !each(0, 0))) { gone = 1; st = S.main ? S.main_st : 0; S.main = 0; if (!clean(st, 0)) { ok = 0; result_of(st); note("it ended by itself (%s %d)", WIFEXITED(st) ? "exit status" : "signal", S.st.code); break; } note("it ended"); if (!rem) break; save("active", "exited"); continue; }
				if (S.reload) { do_reload(); continue; }
				step(!gone && !S.main ? 2000 : -1);
			}
			save("deactivating", "stop"); if (ok) { main_env(); commands("ExecStop", S.st.stopmax * 1000000LL, NULL, 1); }
		} else { if (ok) tell("ok"); save("deactivating", "stop"); }
		end_all(); S.main = 0; S.main_gone = 0; main_env(); commands("ExecStopPost", S.st.stopmax * 1000000LL, NULL, 1); end_all();
		for (int i = 0; i < 50; i++) { struct pollfd q = {S.logp[0], POLLIN, 0}; if (poll(&q, 1, 0) > 0 && q.revents & POLLIN) log_pump(); else break; } if (S.nline) { log_line(S.line, S.nline); S.nline = 0; }
		step(0); by_hand = S.stop;
		drop_dirs(); failed = !ok && !by_hand; if (by_hand) { note("stopped"); snprintf(S.st.result, sizeof S.st.result, "success"); }
		int again = !by_hand && (!strcmp(pol, "always") || (!strcmp(pol, "on-success") && ok) || (!strcmp(pol, "on-failure") && !ok) || ((!strcmp(pol, "on-abnormal") || !strcmp(pol, "on-abort")) && !ok && strcmp(S.st.result, "exit-code")));
		if (!by_hand && status_listed("RestartPreventExitStatus", st)) again = 0; if (!by_hand && status_listed("RestartForceExitStatus", st)) again = 1;
		if (!again) break;
		if (nw >= burst && now_ms() - when[nw % burst] < iv / 1000) { note("it was started again too often: left alone"); snprintf(S.st.result, sizeof S.st.result, "start-limit-hit"); failed = 1; tell("it was started again too often"); break; }
		save("activating", "auto-restart"); long long end = now_ms() + rs / 1000; while (!S.stop && now_ms() < end) step((int)left(end)); if (S.stop) { failed = 0; snprintf(S.st.result, sizeof S.st.result, "success"); note("stopped"); break; }
		S.st.restarts++; note("started again (%d)", S.st.restarts);
	}
	save(failed ? "failed" : "inactive", failed ? "failed" : "dead"); tell(failed ? "it failed" : "ok"); fpath(p, sizeof p, S.u.name, "notify"); unlink(p); return 0;
}

/* ---- timers */
/* the second it is by the clock that a timer waits for: time() may still say the one before for some milliseconds after it (it reads the
   kernel's last tick), and a timer that looked there was started again and again until the tick came */
static time_t clock_s(void) { struct timespec t; clock_gettime(CLOCK_REALTIME, &t); return t.tv_sec; }
static time_t debian_started(void)
{
	char b[1024]; int f = open("/proc/1/stat", O_RDONLY | O_CLOEXEC); ssize_t n = f >= 0 ? read(f, b, sizeof b - 1) : 0; if (f >= 0) close(f); if (n <= 0) return time(NULL); b[n] = 0;
	char *q = strrchr(b, ')'); unsigned long long t = 0; if (q) for (int i = 0; (q = strchr(q + 1, ' ')); ) if (++i == 20) { t = strtoull(q + 1, NULL, 10); break; }
	struct timespec u; clock_gettime(CLOCK_BOOTTIME, &u); return time(NULL) - u.tv_sec + (time_t)(t / (unsigned long long)sysconf(_SC_CLK_TCK));
}
static int timer_loop(void)
{
	char target[SU_NAME + 20], part[SU_NAME + 2], stamp[700]; su_part(S.u.name, 'N', part, sizeof part); snprintf(target, sizeof target, "%.*s", SU_NAME, su_val(&S.u, "Timer", "Unit", "")); if (!*target) snprintf(target, sizeof target, "%s.service", part);
	su_cal cal[16]; int nc = 0; const char *v[16]; int n = su_list(&S.u, "Timer", "OnCalendar", v, 16);
	for (int i = 0; i < n; i++) if (su_cal_parse(v[i], &cal[nc])) { note("OnCalendar=%s is not understood here", v[i]); tell("OnCalendar=%.100s is not understood here", v[i]); snprintf(S.st.result, sizeof S.st.result, "resources"); save("failed", "failed"); return 1; } else nc++;
	static const char *const K[] = {"OnActiveSec", "OnBootSec", "OnStartupSec", "OnUnitActiveSec", "OnUnitInactiveSec"}; long long rel[5]; int any = nc;
	for (int i = 0; i < 5; i++) { const char *x = su_get(&S.u, "Timer", K[i]); rel[i] = x && *x ? su_time(x) : -1; if (rel[i] == SU_INF) rel[i] = -1; if (rel[i] >= 0) any++; }
	if (!any) { tell("it has no time to start at"); return 1; }
	time_t began = clock_s(), boot = debian_started(), last = 0; int first = 1; long long rnd = su_time(su_val(&S.u, "Timer", "RandomizedDelaySec", "0")); if (rnd < 0 || rnd > 86400000000LL * 7) rnd = 0;
	snprintf(stamp, sizeof stamp, "%s/%s.stamp", g_stamp, S.u.name); int pers = su_bool(&S.u, "Timer", "Persistent", 0); time_t base = began;
	if (pers) { struct stat st; if (!stat(stamp, &st)) base = st.st_mtime < began ? st.st_mtime : began; else { mkdirs(g_stamp, 0755); put_file(stamp, "", 0644); } }
	int tf = timerfd_create(CLOCK_REALTIME, TFD_CLOEXEC | TFD_NONBLOCK); note("waiting to start %s", target); tell("ok");
	while (!S.stop) {
		time_t now = clock_s(), nx = 0; st_file t; read_state(target, &t); int busy = !strcmp(t.active, "active") || !strcmp(t.active, "activating") || !strcmp(t.active, "deactivating");
#define AT(x) do { time_t y_ = (x); if (!nx || y_ < nx) nx = y_; } while (0)
		for (int i = 0; i < nc; i++) { time_t c = su_cal_next(&cal[i], last ? last : base); if (c) AT(c); }
		if (first) { if (rel[0] >= 0) AT(began + rel[0] / 1000000); if (rel[1] >= 0) AT(boot + rel[1] / 1000000); if (rel[2] >= 0) AT(boot + rel[2] / 1000000); }
		if (rel[3] >= 0 && last) AT(last + rel[3] / 1000000);
		if (rel[4] >= 0 && last && !busy) AT((t.since > last ? t.since : last) + rel[4] / 1000000);
#undef AT
		int again = rel[4] >= 0 && busy;   /* (looked at again soon: it counts from the service's end) */
		if (nx && nx < now) nx = now; if (last && nx && nx <= last) nx = last + 1;
		if (nx && rnd >= 1000000) { unsigned x = 0; int f = open("/dev/urandom", O_RDONLY | O_CLOEXEC); if (f >= 0) { if (read(f, &x, sizeof x)) {} close(f); } nx += (time_t)(x % (unsigned)(rnd / 1000000 + 1)); }
		S.st.next = (long)nx; save("active", nx ? "waiting" : "elapsed");
		struct itimerspec it = {.it_value = {nx ? nx : 1, nx ? 1 : 0}}; if (!nx) memset(&it, 0, sizeof it); timerfd_settime(tf, TFD_TIMER_ABSTIME | TFD_TIMER_CANCEL_ON_SET, &it, NULL);
		int due = 0; while (!S.stop && !due) {
			struct pollfd p[2] = { {S.sig, POLLIN, 0}, {tf, POLLIN, 0} }; int k = poll(p, 2, again ? 2000 : -1); if (p[0].revents) { struct signalfd_siginfo i; while (read(S.sig, &i, sizeof i) == sizeof i) { if (i.ssi_signo == SIGCHLD) reap(); else if (i.ssi_signo != SIGHUP) S.stop = 1; } }
			if (p[1].revents) { unsigned long long x; if (read(tf, &x, sizeof x) < 0) { due = errno == ECANCELED ? 2 : 0; if (!due && errno != EAGAIN) break; } else due = 1; }   /* (the clock was set: worked out again) */
			if (!k && again) due = 2; }
		if (S.stop || due != 1) continue;
		last = clock_s(); if (last < nx) last = nx; first = 0; char why[600] = ""; note("starting %s", target); if (pers) { mkdirs(g_stamp, 0755); put_file(stamp, "", 0644); }
		if (start_unit(target, 0, 0, why, sizeof why)) note("%s was not started: %s", target, why);
	}
	S.st.next = 0; note("stopped"); save("inactive", "dead"); return 0;
}

/* ================================================================== starting and stopping, for systemctl, a timer and Debian's start */
static int is_dev(const char *p) { struct stat st; return !strncmp(p, "/dev/", 5) && !strstr(p, "..") && !stat(p, &st); }
static int enabled(const char *unit) { char p[700]; struct stat st; snprintf(p, sizeof p, "%s/%.*s", g_en, SU_NAME, unit); return !lstat(p, &st); }
static int conditions(const su_unit *u, char *why, size_t wn)   /* Condition...= and Assert...=: those about files; others count as met */
{
	static const char *const K[] = {"PathExists", "PathExistsGlob", "PathIsDirectory", "PathIsSymbolicLink", "FileNotEmpty", "DirectoryNotEmpty", "FileIsExecutable", "PathIsReadWrite", "Virtualization", "User"}; int any = 0, one = 0; char miss[300] = "";
	for (int i = 0; i < u->n; i++) {
		const char *k = u->kv[i].key, *v = u->kv[i].val; if (strcmp(u->kv[i].sec, "Unit") || !*v) continue; if (!strncmp(k, "Condition", 9)) k += 9; else if (!strncmp(k, "Assert", 6)) k += 6; else continue;
		int w = -1; for (int j = 0; j < 10; j++) if (!strcmp(K[j], k)) w = j; if (w < 0) continue;
		int trig = *v == '|'; if (trig) v++; int neg = *v == '!'; if (neg) v++; struct stat st; int r = 0; static char g[1][700];
		if (w == 0) r = !access(v, F_OK); else if (w == 1) r = matches(v, g, 1) > 0; else if (w == 2) r = !stat(v, &st) && S_ISDIR(st.st_mode); else if (w == 3) r = !lstat(v, &st) && S_ISLNK(st.st_mode); else if (w == 4) r = !stat(v, &st) && S_ISREG(st.st_mode) && st.st_size > 0;
		else if (w == 5) { DIR *d = opendir(v); struct dirent *e; while (d && (e = readdir(d))) if (strcmp(e->d_name, ".") && strcmp(e->d_name, "..")) r = 1; if (d) closedir(d); } else if (w == 6) r = !stat(v, &st) && S_ISREG(st.st_mode) && st.st_mode & 0111; else if (w == 7) r = !access(v, W_OK);
		else if (w == 8) r = su_true(v) || !strcmp(v, "container") || !strcmp(v, "private-users"); else r = g_user ? !!strcmp(v, "root") && strcmp(v, "@system") && strcmp(v, "0") : !strcmp(v, "root") || !strcmp(v, "@system") || !strcmp(v, "0");
		if (neg) r = !r; if (trig) { any = 1; if (r) one = 1; } if (!r && (!trig || !*miss)) { snprintf(miss, sizeof miss, "%.60s=%.200s", u->kv[i].key, u->kv[i].val); if (!trig) { snprintf(why, wn, "%s is not met", miss); return 0; } } }
	if (any && !one) { snprintf(why, wn, "%s is not met", miss); return 0; }
	return 1;
}
static void refused_log(const su_unit *u, const char *why) { S.u = *u; log_open(); note("not started: %s", why); if (S.logf >= 0) close(S.logf); S.logf = -1; memset(&S.u, 0, sizeof S.u); }
static int stop_unit(const char *name, int wait);
static char seen[64][SU_NAME + 2]; static int nseen;
/* 0: it runs (or is done); else why not. wait: until it is ready */
static int start_unit(const char *name, int depth, int wait, char *why, size_t wn)
{
	su_unit u; const char *k = su_kind(name); if (!strcmp(k, "target") || !strcmp(k, "slice")) return 0;   /* (what they stand for is there: the network, the disks) */
	if (strcmp(k, "service") && strcmp(k, "timer")) { snprintf(why, wn, "Rudolf OS runs .service and .timer units, not .%s", k); return 1; }
	if (!load(&u, name)) { snprintf(why, wn, "there is no such unit"); return 5; }
	if (u.masked) { snprintf(why, wn, "it is masked (%.400s leads nowhere)", u.path); return 1; } if (*u.bad) { snprintf(why, wn, "%s", u.bad); su_free(&u); return 1; } if (su_is_template(u.name)) { snprintf(why, wn, "it is a template: give it a name after the @"); su_free(&u); return 1; }
	if (depth > 8 || keeper_of(u.name)) { su_free(&u); return 0; }
	if (!depth) nseen = 0; for (int i = 0; i < nseen; i++) if (!strcmp(seen[i], u.name)) { su_free(&u); return 0; } if (nseen < 64) snprintf(seen[nseen++], sizeof *seen, "%s", u.name);
	if (su_refuse(&u, g_user, is_dev, why, wn)) { refused_log(&u, why); su_free(&u); return 1; }
	if (!conditions(&u, why, wn)) { refused_log(&u, why); if (!depth && wait) printf("%s was not started: %s\n", u.name, why); su_free(&u); return 0; }
	/* what it needs first. Its "After=" alone starts nothing, as in systemd */
	static const char *const D[] = {"Requires", "BindsTo", "Requisite", "Wants"}; const char *v[64]; su_words w; char after[16][SU_NAME + 2]; int na = 0;
	for (int i = 0; i < 4; i++) { int n = su_list(&u, "Unit", D[i], v, 64); for (int j = 0; j < n; j++) { if (su_split(v[j], &w) < 0) continue;
		for (int q = 0; q < w.n; q++) { const char *d = w.v[q]; if (!strcmp(su_kind(d), "target") || !strcmp(su_kind(d), "slice") || !su_name_ok(d)) continue; if (i == 3 && !strncmp(d, "systemd-", 8)) continue;
			if (i == 2) { if (keeper_of(d)) continue; snprintf(why, wn, "it needs %.100s, which is not running", d); goto no; }
			su_unit o; int there = load(&o, d), late = 0; const char *a[32]; int m = there ? su_list(&o, "Unit", "After", a, 32) : 0; for (int z = 0; z < m; z++) { const char *h = strstr(a[z], u.name); if (h) late = 1; } su_free(&o);
			if (late) { if (na < 16) snprintf(after[na++], sizeof *after, "%.*s", SU_NAME, d); continue; }
			char y[500] = ""; int r = start_unit(d, depth + 1, 1, y, sizeof y); if (r && i < 3) { snprintf(why, wn, "it needs %.100s, which did not start: %.300s", d, y); goto no; } }
		su_words_free(&w); } }
	{ int n = su_list(&u, "Unit", "Conflicts", v, 64); for (int j = 0; j < n; j++) if (su_split(v[j], &w) >= 0) { for (int q = 0; q < w.n; q++) if (!strcmp(su_kind(w.v[q]), "service") && su_name_ok(w.v[q]) && keeper_of(w.v[q])) stop_unit(w.v[q], 1); su_words_free(&w); } }
	/* its supervisor: this program anew, with a clean environment (nothing of the terminal's, its tab's mark included, so it does not end
	   with the tab), a session of its own, no file of the caller's */
	int p[2]; if (pipe2(p, O_CLOEXEC)) { snprintf(why, wn, "%s", strerror(errno)); su_free(&u); return 1; }
	fflush(stdout); pid_t c = fork();
	if (!c) {
		setsid(); pid_t g = fork(); if (g) _exit(g < 0); int nul = open("/dev/null", O_RDWR); dup2(nul, 0); dup2(nul, 1); dup2(nul, 2); dup2(p[1], 3); if (p[1] == 3) fcntl(3, F_SETFD, 0); syscall(SYS_close_range, 4U, ~0U, 0); if (chdir("/")) {}
		sigset_t none; sigemptyset(&none); sigprocmask(SIG_SETMASK, &none, NULL); for (int i = 1; i < 32; i++) signal(i, SIG_DFL);
		char *env[] = {"PATH=/usr/sbin:/usr/bin:/sbin:/bin", "LANG=C.UTF-8", NULL}, *av[] = {"rudolf-svc", "--supervise", u.name, g_user ? "--user" : NULL, NULL}; execve("/proc/self/exe", av, env); _exit(127);
	}
	close(p[1]); if (c > 0) waitpid(c, NULL, 0); int rc = 0;
	if (wait) { char b[700]; size_t n = 0; ssize_t r; while (n < sizeof b - 1 && (r = read(p[0], b + n, sizeof b - 1 - n)) != 0) { if (r < 0) { if (errno == EINTR) continue; break; } n += (size_t)r; } b[n] = 0; if (strcmp(b, "ok")) { snprintf(why, wn, "%s", *b ? b : "it ended at once"); rc = 1; } }
	close(p[0]); for (int i = 0; !rc && i < na; i++) { char y[300]; start_unit(after[i], depth + 1, 1, y, sizeof y); }
	su_free(&u); return rc;
no:	su_words_free(&w); refused_log(&u, why); su_free(&u); return 1;
}
static int stop_unit(const char *name, int wait)
{
	st_file s; read_state(name, &s); int h = keeper_signal(name, SIGTERM); if (h < 0) return 0;
	int left_s = (s.stopmax > 0 && s.stopmax <= STOPMAX ? s.stopmax : STOPMAX) * 3 + 10; struct pollfd p = {h, POLLIN, 0}; int r = wait ? poll(&p, 1, left_s * 1000) : 1; close(h); return r > 0 ? 0 : 1;
}
static int names_in(const char *dir, const char *ext, char o[][SU_NAME + 2], int max)
{
	DIR *d = opendir(dir); struct dirent *e; int n = 0;
	while (d && (e = readdir(d)) && n < max) { char b[SU_NAME + 2]; const char *x = *ext ? ends(e->d_name, ext) : e->d_name + strlen(e->d_name); if (!x || x - e->d_name > SU_NAME) continue; snprintf(b, sizeof b, "%.*s", (int)(x - e->d_name), e->d_name); if (su_name_ok(b)) memcpy(o[n++], b, sizeof b); }
	if (d) closedir(d); qsort(o, (size_t)n, sizeof *o, (int (*)(const void *, const void *))strcmp); return n;
}
static char L[512][SU_NAME + 2];
/* Debian starts: what the account enabled, in the background, those named in another's After= before it */
static int boot_one(int i, int n, char *done)
{
	if (done[i]) return 0; done[i] = 1; su_unit u; if (!load(&u, L[i])) { su_free(&u); return 0; } const char *v[32]; int m = su_list(&u, "Unit", "After", v, 32);
	for (int j = 0; j < m; j++) { su_words w; if (su_split(v[j], &w) < 0) continue; for (int q = 0; q < w.n; q++) for (int k = 0; k < n; k++) if (!strcmp(L[k], w.v[q])) boot_one(k, n, done); su_words_free(&w); }
	su_free(&u); char why[600]; start_unit(L[i], 0, 1, why, sizeof why); return 0;
}
static int boot(void)
{
	if (places()) return 1; if (account_uid() == 1000 || !account_uid()) return 0;   /* (nobody with a user of their own is signed in) */
	int n = names_in(g_en, "", L, 512); if (!n) return 0;
	pid_t p = fork(); if (p) return p < 0; setsid(); int nul = open("/dev/null", O_RDWR); dup2(nul, 0); dup2(nul, 1); dup2(nul, 2); syscall(SYS_close_range, 3U, ~0U, 0);
	char done[512] = {0}; for (int i = 0; i < n; i++) boot_one(i, n, done);
	return 0;
}
/* Debian is about to stop: all told to end, and waited for (rudolf-debian gives this a few seconds, then ends Debian). The person's own are
   told by Debian's root too, each only when it is a process of theirs */
static int shutdown_all(void)
{
	struct pollfd p[512]; int n = 0;
	for (int k = 0; k < 2; k++) { snprintf(g_run, sizeof g_run, "%s", k ? "/run/user/1000/rudolf-services" : "/run/rudolf-services"); int m = names_in(g_run, ".lock", L, 512);
		for (int i = 0; i < m && n < 512; i++) { pid_t w = keeper_of(L[i]); char f[40]; struct stat st; snprintf(f, sizeof f, "/proc/%d", (int)w); if (w <= 1 || stat(f, &st) || st.st_uid != (k ? 1000u : 0u)) continue; int h = keeper_signal(L[i], SIGTERM); if (h >= 0) { p[n].fd = h; p[n++].events = POLLIN; } } }
	for (long long end = now_ms() + 30000; n && left(end);) { if (poll(p, (nfds_t)n, (int)left(end)) <= 0) break; for (int i = 0; i < n; i++) if (p[i].revents) { close(p[i].fd); p[i--] = p[--n]; } }
	return 0;
}

/* ================================================================== systemctl */
static int quiet, all, nowf, full_lines = 10, noblock, value, nolegend; static const char *o_type, *o_state, *o_sig, *o_props[32]; static int nprops;
static const char *unit_state(const su_unit *u)
{
	if (u->masked) return "masked"; if (enabled(u->name)) return "enabled"; const char *v[1];
	return su_list(u, "Install", "WantedBy", v, 1) || su_list(u, "Install", "RequiredBy", v, 1) || su_list(u, "Install", "UpheldBy", v, 1) || su_list(u, "Install", "Also", v, 1) || su_list(u, "Install", "Alias", v, 1) ? "disabled" : "static";
}
static void when_str(long t, char *o, size_t n) { time_t x = t; struct tm tm; localtime_r(&x, &tm); strftime(o, n, "%a %Y-%m-%d %H:%M:%S %Z", &tm); }
static void ago(long s, char *o, size_t n) { if (s < 0) s = 0; if (s < 60) snprintf(o, n, "%lds", s); else if (s < 3600) snprintf(o, n, "%ldmin %lds", s / 60, s % 60); else if (s < 86400) snprintf(o, n, "%ldh %ldmin", s / 3600, s % 3600 / 60); else snprintf(o, n, "%ldd %ldh", s / 86400, s % 86400 / 3600); }
static void tail(const char *unit, int lines)
{
	char p[700]; snprintf(p, sizeof p, "%s/%s.log", g_log, unit); int f = open(p, O_RDONLY | O_CLOEXEC | O_NOFOLLOW | O_NONBLOCK);
	if (f < 0) { if (errno == EACCES) printf("\n(its log is for Debian's root: sudo systemctl status %s)\n", unit); return; }
	static char b[65537]; off_t z = lseek(f, 0, SEEK_END); off_t at = z > 65536 ? z - 65536 : 0; ssize_t n = pread(f, b, 65536, at); close(f); if (n <= 0 || lines < 1) return; b[n] = 0;
	ssize_t i = n - 1; if (b[i] == '\n') i--; for (int k = 0; i > 0; i--) if (b[i] == '\n' && ++k == lines) { i++; break; } if (i < 0) i = 0;
	putchar('\n'); for (; i < n; i++) putchar(b[i] == '\n' || b[i] == '\t' ? b[i] : (unsigned char)b[i] < 32 || b[i] == 127 ? '?' : b[i]);   /* (nothing a program wrote may steer the terminal) */
}
static int status_one(const char *name)
{
	su_unit u; if (!load(&u, name)) { fprintf(stderr, "Unit %s could not be found.\n", name); return 4; }
	st_file s; read_state(u.name, &s); char d[300], t[80], a[60], pr[1100]; int on = !strcmp(s.active, "active") || !strcmp(s.active, "reloading"); printable(desc_of(&u), d, sizeof d);
	printf("%s %s - %s\n     Loaded: %s (%s; %s)\n     Active: %s (%s)", on ? "\xe2\x97\x8f" : !strcmp(s.active, "failed") ? "\xc3\x97" : "\xe2\x97\x8b", u.name, d, u.masked ? "masked" : *u.bad ? "bad-setting" : "loaded", printable(u.path, pr, sizeof pr), unit_state(&u), s.active, s.sub);
	if (*s.result && strcmp(s.result, "success")) { printf(" (Result: %s", s.result); if (s.code) printf(", %d", s.code); putchar(')'); }
	if (s.since) { when_str(s.since, t, sizeof t); ago((long)time(NULL) - s.since, a, sizeof a); printf(" since %s; %s ago", t, a); } putchar('\n');
	if (s.next) { when_str(s.next, t, sizeof t); ago(s.next - (long)time(NULL), a, sizeof a); printf("    Trigger: %s; %s left\n", t, a); }
	if (s.pid > 0) { char c[64] = "", f[40]; snprintf(f, sizeof f, "/proc/%d/comm", s.pid); int h = open(f, O_RDONLY | O_CLOEXEC); if (h >= 0) { ssize_t n = read(h, c, sizeof c - 1); if (n > 0) c[n] = 0; c[strcspn(c, "\n")] = 0; close(h); } char cc[64]; printf("   Main PID: %d (%s)\n", s.pid, printable(c, cc, sizeof cc)); }
	if (s.restarts) printf("   Restarts: %d\n", s.restarts);
	char why[500]; if (!u.masked && !*u.bad && su_refuse(&u, g_user, is_dev, why, sizeof why)) printf("       Note: it cannot run here: %s\n", why);
	printf("        Log: %s/%s.log\n", g_log, u.name); tail(u.name, full_lines); su_free(&u); return on || !strcmp(s.active, "activating") ? 0 : 3;
}
static int in_list(const char *l, const char *w) { if (!l) return 1; size_t n = strlen(w); for (const char *p = l; p; p = strchr(p, ','), p = p ? p + 1 : NULL) if (!strncmp(p, w, n) && (!p[n] || p[n] == ',')) return 1; return 0; }
static int list_units(void)
{
	int n = names_in(g_run, ".state", L, 512), k = 0; if (!nolegend) printf("%-38s %-7s %-12s %-12s %s\n", "UNIT", "LOAD", "ACTIVE", "SUB", "DESCRIPTION");
	for (int i = 0; i < n; i++) { st_file s; read_state(L[i], &s); char d[200]; if (!in_list(o_type, su_kind(L[i])) || (o_state ? !in_list(o_state, s.active) && !in_list(o_state, s.sub) : !all && !strcmp(s.active, "inactive"))) continue; printf("%-38s %-7s %-12s %-12s %s\n", L[i], "loaded", s.active, s.sub, printable(s.desc, d, sizeof d)); k++; }
	if (!nolegend) printf("\n%d unit%s listed.%s Services that are installed: systemctl list-unit-files\n", k, k == 1 ? "" : "s", all ? "" : " Pass --all to see those that have ended."); return 0;
}
static int list_files(void)
{
	static char F[2048][SU_NAME + 2]; int n = 0; for (int i = 0; g_dirs[i]; i++) { char (*t)[SU_NAME + 2] = F + n; n += names_in(g_dirs[i], "", t, 2048 - n); }
	qsort(F, (size_t)n, sizeof *F, (int (*)(const void *, const void *))strcmp); int k = 0; if (!nolegend) printf("%-52s %s\n", "UNIT FILE", "STATE");
	for (int i = 0; i < n; i++) { if ((i && !strcmp(F[i], F[i - 1])) || !(strcmp(su_kind(F[i]), "service") == 0 || strcmp(su_kind(F[i]), "timer") == 0) || !in_list(o_type, su_kind(F[i]))) continue;
		su_unit u; if (!load(&u, F[i])) continue; const char *s = strcmp(u.name, F[i]) ? "alias" : unit_state(&u); if (!o_state || in_list(o_state, s)) { printf("%-52s %s\n", F[i], s); k++; } su_free(&u); }
	if (!nolegend) printf("\n%d unit files listed.\n", k); return 0;
}
/* for Task Manager (rudolf-svchook.h reads it, and trusts none of it): UNIT, ACTIVE, SUB, since when, 1 when enabled and its description,
   with tabs between, a line each: what was started since Debian started, whether it runs or not, and what is enabled */
static void list_line(const char *unit)
{
	st_file s; char d[200]; if (read_state(unit, &s)) { su_unit u; if (load(&u, unit) && !u.masked) snprintf(s.desc, sizeof s.desc, "%.190s", desc_of(&u)); su_free(&u); }
	printf("%s\t%s\t%s\t%ld\t%d\t%s\n", unit, s.active, s.sub, s.since, enabled(unit), printable(s.desc, d, sizeof d));
}
static int list_for_tm(void)
{
	static char E[512][SU_NAME + 2]; int n = names_in(g_run, ".state", L, 512), m = names_in(g_en, "", E, 512);
	for (int i = 0; i < n; i++) list_line(L[i]);
	for (int i = 0; i < m; i++) { int had = 0; for (int k = 0; k < n; k++) had |= !strcmp(L[k], E[i]); if (!had) list_line(E[i]); }
	return 0;
}
static int list_timers(void)
{
	int n = names_in(g_run, ".state", L, 512), k = 0; if (!nolegend) printf("%-30s %-14s %s\n", "NEXT", "LEFT", "UNIT");
	for (int i = 0; i < n; i++) { if (strcmp(su_kind(L[i]), "timer")) continue; st_file s; read_state(L[i], &s); if (!all && strcmp(s.active, "active")) continue; char t[80] = "-", a[60] = "-"; if (s.next) { when_str(s.next, t, sizeof t); ago(s.next - (long)time(NULL), a, sizeof a); } printf("%-30s %-14s %s\n", t, a, L[i]); k++; }
	if (!nolegend) printf("\n%d timer%s listed.\n", k, k == 1 ? "" : "s"); return 0;
}
static int show_one(const char *name)
{
	su_unit u; int there = load(&u, name); st_file s; read_state(u.name, &s); char d[300], pid[16], rs[16], code[16]; snprintf(pid, sizeof pid, "%d", s.pid); snprintf(rs, sizeof rs, "%d", s.restarts); snprintf(code, sizeof code, "%d", s.code);
	const char *const P[][2] = { {"Id", u.name}, {"Names", u.name}, {"Description", printable(desc_of(&u), d, sizeof d)}, {"LoadState", !there ? "not-found" : u.masked ? "masked" : *u.bad ? "bad-setting" : "loaded"}, {"ActiveState", s.active}, {"SubState", s.sub}, {"Result", *s.result ? s.result : "success"}, {"MainPID", pid}, {"NRestarts", rs}, {"ExecMainStatus", code},
		{"UnitFileState", there ? unit_state(&u) : ""}, {"FragmentPath", u.path}, {"Type", su_val(&u, "Service", "Type", "simple")}, {"User", su_val(&u, "Service", "User", "")} };
	for (int i = 0; i < (int)(sizeof P / sizeof *P); i++) { int want = !nprops; for (int k = 0; k < nprops; k++) if (in_list(o_props[k], P[i][0])) want = 1; if (want) { if (value) puts(P[i][1]); else printf("%s=%s\n", P[i][0], P[i][1]); } }
	su_free(&u); return 0;
}
static int enable_one(const char *name, int on, int depth)
{
	su_unit u; if (!load(&u, name)) { if (!on && enabled(name)) { char p[700]; snprintf(p, sizeof p, "%s/%s", g_en, name); return unlink(p) ? 1 : 0; } return say_err("Failed to %s unit: Unit %s does not exist", on ? "enable" : "disable", name); }
	int r = 0; char p[700]; snprintf(p, sizeof p, "%s/%s", g_en, u.name); const char *k = su_kind(u.name), *v[16]; unsigned a = account_uid();
	if (strcmp(k, "service") && strcmp(k, "timer")) { if (!depth) { say_err("%s: Rudolf OS runs .service and .timer units, not .%s", u.name, k); r = 1; } su_free(&u); return r; }
	if (!on) { if (!unlink(p)) { if (!quiet) printf("%s no longer starts with Debian.\n", u.name); } else if (errno != ENOENT) r = say_err("%s: %s", p, strerror(errno)); }
	else if (u.masked) r = say_err("Failed to enable unit: %s is masked", u.name); else if (su_is_template(u.name)) r = say_err("%s is a template: give it a name after the @", u.name);
	else if (a == 1000 || !a) r = say_err("%s was not enabled: what starts by itself is kept for the account that is signed in, and nobody with an account of their own is (a guest, or an account whose files are not in its own folder yet). systemctl start works.", u.name);
	else if (!strcmp(unit_state(&u), "static")) { if (!quiet) fprintf(stderr, "%s has no [Install] part: it is started by another unit, or by hand.\n", u.name); }
	else { char why[500]; if (su_refuse(&u, g_user, is_dev, why, sizeof why)) r = say_err("%s was not enabled: %s", u.name, why); else if (!enabled(u.name)) { mkdirs(g_en, 0755); int f = open(p, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644); if (f < 0) r = say_err("%s: %s", p, strerror(errno)); else { close(f); if (!quiet) printf("%s starts with Debian from now on, when this account is signed in.\n", u.name); } } }
	if (depth < 2 && !r) { int n = su_list(&u, "Install", "Also", v, 16); su_words w; for (int i = 0; i < n; i++) if (su_split(v[i], &w) >= 0) { for (int j = 0; j < w.n; j++) if (su_name_ok(w.v[j])) enable_one(w.v[j], on, depth + 1); su_words_free(&w); } }
	su_free(&u); return r;
}
static int start_say(const char *name)
{
	char why[700] = ""; if (!strcmp(su_kind(name), "target")) return say_err("%s: targets are not used in Rudolf OS's Debian: start the services themselves", name);
	int r = start_unit(name, 0, !noblock, why, sizeof why); if (r == 5) { fprintf(stderr, "Failed to start %s: Unit %s not found.\n", name, name); return 5; } if (r) { char q[700]; fprintf(stderr, "Failed to start %s: %s.\nSee \"systemctl status %s\" for its log.\n", name, printable(why, q, sizeof q), name); } return r;
}
static int reload_one(const char *name)
{
	su_unit u; if (!load(&u, name)) return say_err("Failed to reload %s: Unit %s not found.", name, name); const char *v[1]; int can = su_list(&u, "Service", "ExecReload", v, 1) || !strcmp(su_val(&u, "Service", "Type", ""), "notify-reload"); char n[SU_NAME + 2]; snprintf(n, sizeof n, "%s", u.name); su_free(&u);
	if (!can) return say_err("Failed to reload %s: it cannot be reloaded (no ExecReload=): systemctl restart", n); st_file a, b; read_state(n, &a); int h = keeper_signal(n, SIGHUP); if (h < 0) return say_err("%s is not running, so it cannot be reloaded.", n); close(h);
	for (long long end = now_ms() + 95000; left(end);) { struct timespec t = {0, 50000000}; nanosleep(&t, NULL); read_state(n, &b); if (b.reloads != a.reloads) return b.reloadrc ? say_err("%s: the reload failed: systemctl status %s", n, n) : 0; if (!keeper_of(n)) break; }
	return say_err("%s: the reload did not end", n);
}
static int usage(void)
{
	printf("systemctl [--user] COMMAND [UNIT...]   (Rudolf OS's own: Debian has no systemd here)\n\n"
		"  start, stop, restart, reload, status    a package's .service or .timer\n  enable, disable [--now]                 start it with Debian, while this account is signed in\n"
		"  is-active, is-enabled, is-failed, show, cat, kill, reset-failed\n  list-units [--all], list-unit-files, list-timers\n\n"
		"With --user they are your own services (~/.config/systemd/user); the others need sudo. A service runs until you stop it,\nDebian stops or you sign out. Sockets, targets, mounts and limits on memory or processor are not done.\n"); return 0;
}
int main(int argc, char **argv)
{
	S.client = S.logf = S.notify = -1; signal(SIGPIPE, SIG_IGN);
	if (argc > 1 && !strncmp(argv[1], "--", 2)) { for (int i = 2; i < argc; i++) if (!strcmp(argv[i], "--user")) g_user = 1;
		if (!strcmp(argv[1], "--supervise") && argc > 2) return supervise(argv[2]); g_user = argc > 2 && !strcmp(argv[2], "--user"); if (!strcmp(argv[1], "--boot")) return boot(); if (!strcmp(argv[1], "--shutdown")) return shutdown_all(); if (!strcmp(argv[1], "--list")) return places() ? 1 : list_for_tm(); g_user = 0; }
	const char *verb = NULL, *un[128]; int n = 0, other = 0;
	for (int i = 1; i < argc; i++) {
		const char *a = argv[i], *e = strchr(a, '='); char o[40] = ""; int two = 0; if (a[0] != '-' || !a[1]) { if (!verb) verb = a; else if (n < 128) un[n++] = a; continue; }
		if (a[1] == '-') snprintf(o, sizeof o, "%.*s", (int)(e && e - a < 38 ? e - a : 38), a); else { snprintf(o, sizeof o, "%.2s", a); e = a[2] ? a + 1 : NULL; }
#define IS(x, y) (!strcmp(o, x) || !strcmp(o, y))
#define ARG (two = 1, e ? e + 1 : i + 1 < argc ? argv[++i] : "")
		if (!strcmp(a, "--")) { while (++i < argc) { if (!verb) verb = argv[i]; else if (n < 128) un[n++] = argv[i]; } }
		else if (!strcmp(o, "--user")) g_user = 1; else if (!strcmp(o, "--system") || !strcmp(o, "--no-pager") || !strcmp(o, "--no-ask-password") || !strcmp(o, "--plain") || !strcmp(o, "--no-reload") || !strcmp(o, "--no-wall") || !strcmp(o, "--no-warn") || IS("--force", "-f") || IS("--full", "-l")) {}
		else if (!strcmp(o, "--now")) nowf = 1; else if (!strcmp(o, "--no-block")) noblock = 1; else if (IS("--quiet", "-q")) quiet = 1; else if (IS("--all", "-a")) all = 1; else if (!strcmp(o, "--no-legend") || !strcmp(o, "--legend")) nolegend = 1; else if (!strcmp(o, "--value")) value = 1; else if (!strcmp(o, "--failed")) o_state = "failed";
		else if (IS("--type", "-t")) o_type = ARG; else if (!strcmp(o, "--state")) o_state = ARG; else if (IS("--lines", "-n")) full_lines = atoi(ARG); else if (IS("--signal", "-s")) o_sig = ARG; else if (IS("--output", "-o") || !strcmp(o, "--job-mode") || !strcmp(o, "--kill-who") || !strcmp(o, "--kill-whom")) (void)ARG;
		else if (IS("--property", "-p") || !strcmp(o, "-P")) { const char *x = ARG; if (!strcmp(o, "-P")) value = 1; if (nprops < 32) o_props[nprops++] = x; } else if (IS("--help", "-h")) return usage();
		else if (!strcmp(o, "--version")) { puts("systemd 257 (Rudolf OS's stand-in for systemctl; there is no systemd here)"); return 0; }
		else other = 1; (void)two;
	}
#undef IS
#undef ARG
	if (!verb) verb = "list-units";
#define V(x) (!strcmp(verb, x))
	if (other) { if (!access("/usr/bin/systemctl", X_OK)) { execv("/usr/bin/systemctl", argv); } return say_err("systemctl: an option is not known to Rudolf OS's systemctl (systemctl --help)"); }   /* (such as --root=, which works on files: Debian's own can, when it is there) */
	if (V("poweroff") || V("reboot") || V("halt") || V("suspend") || V("hibernate") || V("kexec") || V("soft-reboot") || V("hybrid-sleep") || V("rescue") || V("emergency") || V("exit")) return say_err("systemctl %s: Debian cannot turn the computer off or put it to sleep: use the Start menu", verb);
	if (V("help")) return usage(); if (places()) return 1;
	/* a package's own script, while it is installed: nothing is started or enabled for it (the person does, with sudo) */
	int script = getenv("DPKG_MAINTSCRIPT_PACKAGE") != NULL;
	if (script && !V("stop") && !V("disable") && strncmp(verb, "is-", 3) && !V("show") && !V("cat") && !V("status")) { if ((V("start") || V("enable")) && n) printf("Rudolf OS starts no service by itself: sudo systemctl enable --now %s\n", un[0]); return 0; }
	if (V("list-units")) return list_units(); if (V("list-unit-files")) return list_files(); if (V("list-timers")) return list_timers(); if (V("daemon-reload") || V("daemon-reexec")) return 0;   /* (units are read anew each time) */
	if (V("is-system-running")) { int k = names_in(g_run, ".state", L, 512), bad = 0; for (int i = 0; i < k; i++) { st_file s; read_state(L[i], &s); if (!strcmp(s.active, "failed")) bad = 1; } if (!quiet) puts(bad ? "degraded" : "running"); return bad; }
	static char N[128][SU_NAME + 20];
	if (V("reset-failed") && !n) { int k = names_in(g_run, ".state", L, 512); for (int i = 0; i < k && n < 128; i++) { st_file s; read_state(L[i], &s); if (!strcmp(s.active, "failed")) { snprintf(N[n], sizeof *N, "%.*s", SU_NAME, L[i]); un[n] = N[n]; n++; } } if (!n) return 0; }
	static const char *const KNOWN[] = {"start", "stop", "restart", "try-restart", "condrestart", "reload", "reload-or-restart", "try-reload-or-restart", "force-reload", "enable", "disable", "reenable", "status", "is-active", "is-enabled", "is-failed", "show", "cat", "kill", "reset-failed", NULL}; int kn = 0; for (int i = 0; KNOWN[i]; i++) kn |= V(KNOWN[i]);
	if (!kn) return say_err("systemctl %.60s is not done in Rudolf OS's Debian (systemctl --help)", verb);
	if (!n) { if (V("status")) { printf("\xe2\x97\x8f Debian in Rudolf OS\n    Services: started by systemctl, one supervisor each\n\n"); return list_units(); } if (V("show")) return 0; return say_err("systemctl %s: which unit?", verb); }
	int look = V("status") || V("show") || V("cat") || !strncmp(verb, "is-", 3);
	if (!look && !g_user && getuid()) return say_err("systemctl %s: this needs Debian's root: sudo systemctl %s %s\n(your own services: systemctl --user %s ...)", verb, verb, un[0], verb);
	int rc = V("is-active") ? 3 : V("is-failed") ? 1 : 0;
	for (int i = 0; i < n; i++) {
		const char *a = un[i]; if (a != N[i]) snprintf(N[i], sizeof *N, "%.200s%s", a, strchr(a, '/') || (strrchr(a, '.') && su_name_ok(a)) ? "" : ".service"); const char *u = N[i]; int r = 0;
		if (!su_name_ok(u)) { say_err("systemctl: %.100s is not a unit's name", a); rc = rc ? rc : 1; continue; }
		char real[SU_NAME + 2]; { su_unit x; load(&x, u); snprintf(real, sizeof real, "%s", x.name); su_free(&x); }
		if (V("start")) r = start_say(u); else if (V("stop")) { if (stop_unit(real, !noblock)) r = say_err("%s has not ended yet", real); else { su_unit x; if (!load(&x, u)) { st_file s; if (read_state(u, &s)) { fprintf(stderr, "Failed to stop %s: Unit %s not loaded.\n", u, u); r = 5; } } su_free(&x); } }
		else if (V("restart") || ((V("try-restart") || V("condrestart")) && keeper_of(real))) { stop_unit(real, 1); r = start_say(u); } else if (V("try-restart") || V("condrestart")) {}
		else if (V("reload")) r = reload_one(u); else if (V("reload-or-restart") || V("force-reload") || V("try-reload-or-restart")) { su_unit x; const char *v[1]; int can = load(&x, u) && su_list(&x, "Service", "ExecReload", v, 1); su_free(&x); int on = keeper_of(real) > 0; if (on && can) r = reload_one(u); else if (on || !V("try-reload-or-restart")) { stop_unit(real, 1); r = start_say(u); } }
		else if (V("enable") || V("reenable")) { r = enable_one(u, 1, 0); if (!r && nowf) r = start_say(u); } else if (V("disable")) { r = enable_one(u, 0, 0); if (nowf) stop_unit(real, 1); }
		else if (V("status")) { if (i) putchar('\n'); r = status_one(u); } else if (V("show")) { if (i) putchar('\n'); show_one(u); }
		else if (V("cat")) { su_unit x; if (!load(&x, u)) r = say_err("No files found for %s.", u); else { char *t = slurp(x.path, SU_MAXFILE, NULL); printf("# %s\n%s\n", x.path, t ? t : ""); free(t); } su_free(&x); }
		else if (V("is-active") || V("is-failed")) { st_file s; read_state(real, &s); if (!quiet) puts(s.active); if (!strcmp(s.active, V("is-active") ? "active" : "failed") || (V("is-active") && !strcmp(s.active, "reloading"))) rc = 0; continue; }
		else if (V("is-enabled")) { su_unit x; int there = load(&x, u); const char *s = there ? unit_state(&x) : "not-found"; if (!quiet) puts(s); r = strcmp(s, "enabled") && strcmp(s, "static") ? 1 : 0; if (!there) r = 4; su_free(&x); }
		else if (V("kill")) { st_file s; read_state(real, &s); int sig = SIGTERM; for (int k = 1; o_sig && k < 32; k++) if (sigabbrev_np(k) && !strcmp(sigabbrev_np(k), strncmp(o_sig, "SIG", 3) ? o_sig : o_sig + 3)) sig = k; if (o_sig && isdigit((unsigned char)*o_sig) && atoi(o_sig) > 0 && atoi(o_sig) < 65) sig = atoi(o_sig);
			if (s.pid <= 1 || !keeper_of(real) || kill(s.pid, sig)) r = say_err("%s has no main process to signal", real); }
		else if (V("reset-failed")) { st_file s; if (!read_state(real, &s) && !strcmp(s.active, "failed") && !keeper_of(real)) { char p[500]; fpath(p, sizeof p, real, "state"); unlink(p); } }
		if (r && !rc) rc = r;
	}
#undef V
	return rc;
}
