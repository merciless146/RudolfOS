/*
 * rudolf-launchd - starts the accounts' programs for rudolfd, outside rudolfd's filters (Rudolf OS 1.6.4,
 * docs/plan-1.6.4.md Part 11, item 5).
 *
 *   rudolf-launchd FD /PATH/OF/RUDOLFD      (started by rudolf-rootd only)
 *
 * rudolfd's confinement (rudolfd-confine.inc) and the root helpers' (rudolf-rootd.c) are seccomp filters, which every
 * process started under them inherits and can never leave. Until 1.6.4 the accounts' programs were started by rudolfd (su)
 * or by the drives helper (the account's session), so Steam, Proton's wineserver and every Linux app carried filters meant
 * for root's processes: process_vm_readv and ptrace among them, which Proton and Steam's web helper make. The filters are
 * not shortened (security already built is never weakened); the programs are started from here instead: rudolf-rootd
 * starts this program before it starts rudolfd and before anything is confined, with one end of a socket pair, and gives
 * rudolfd the other (rudolf-launchd.h has the messages). This program has no filter of Rudolf OS's, so neither has what it
 * starts: the account's programs are what the kernel lets the account's own user do, as on any Linux (no capabilities,
 * Yama's ptrace scope, lockdown, the fscrypt home; Flatpak's and bwrap's own filters still apply).
 *
 * It is root only to become the account's user: it never runs anything as root. What it checks itself, never trusting
 * rudolfd: who made the request's socket pair (root or the desktop's user, in a process running the rudolfd that
 * rudolf-rootd started: SO_PEERCRED and /proc/PID/exe, as rudolf-rootd checks), the account (its own Linux user, read from
 * /etc/passwd and /etc/group here), the program's path (absolute), the environment (no LD_PRELOAD, LD_LIBRARY_PATH,
 * LD_AUDIT). In the child: the account's groups (never root's), its group, its user, the check that root cannot be had
 * back, a session of its own (setsid), the working folder (as the account's user), and execve: no shell between.
 * It is the programs' parent, so it waits for them and tells rudolfd their exit status; rudolfd gets each one's pid and
 * pidfd (to signal it, and to see it end). At sign-out rudolfd asks it to end an account's programs (their sessions).
 * It ends when rudolfd's end of the first socket is closed and every program it started has ended (so Flatpak's
 * --die-with-parent keeps its meaning: the launcher is the parent, as su was).
 *
 * Copyright (C) 2026 Rudolf OS contributors. GPL-2.0-or-later.
 */
#define _GNU_SOURCE
#include "rudolf-launchd.h"
#include <grp.h>
#include <poll.h>
#include <dirent.h>
#include <sys/signalfd.h>
#include <sys/syscall.h>
#include <sys/wait.h>
#include <sys/prctl.h>
#include <linux/capability.h>
#ifndef SYS_pidfd_open
#define SYS_pidfd_open 434
#endif

#define RL_MAXKIDS 768   /* (each holds its pair open until it ends: well inside the usual 1024 descriptors) */
static struct { pid_t pid; unsigned uid; int ch; } kid[RL_MAXKIDS];
static int nkid;
static char prog_exe[PATH_MAX];

/* 1.6.4 (track L's review of #1366, 2026-12-19): its own capabilities only what it does: CAP_SETUID and CAP_SETGID (the
   child's switch to the account's user), CAP_KILL (sign-out: an account's sessions, set-user-ID programs in them too),
   and CAP_SYS_PTRACE, permitted but effective only while it reads a request's peer's /proc/PID/exe (the kernel lets a
   process with fewer capabilities than rudolfd read that only with it). Nothing else of root's: no CAP_DAC_OVERRIDE, no
   CAP_SYS_ADMIN, no CAP_NET_*. The bounding set is left as it is, so that the accounts' programs are what they are on any
   Linux: a set-user-ID program they run (fusermount3 for Flatpak's documents, bwrap where it is one) gets what it
   always got. The child's change of user (rl_become) clears every capability it had: none reach the program. */
static const int KEEP[] = { CAP_SETUID, CAP_SETGID, CAP_KILL, CAP_SYS_PTRACE };
static int caps_set(int ptrace_on)
{
	struct __user_cap_header_struct h = { _LINUX_CAPABILITY_VERSION_3, 0 };
	struct __user_cap_data_struct d[2]; memset(d, 0, sizeof d);
	for (size_t i = 0; i < sizeof KEEP / sizeof *KEEP; i++) {
		int c = KEEP[i]; d[c / 32].permitted |= 1u << (c % 32);
		if (c != CAP_SYS_PTRACE || ptrace_on) d[c / 32].effective |= 1u << (c % 32);
	}
	return syscall(SYS_capset, &h, d) ? -1 : 0;
}
static void close_except(int lo, int keep)
{
	DIR *d = opendir("/proc/self/fd"); struct dirent *e; int me = d ? dirfd(d) : -1;
	if (d) { while ((e = readdir(d))) { int f = atoi(e->d_name); if (f >= lo && f != me && f != keep) close(f); } closedir(d); }
	else for (int f = lo; f < 65536; f++) if (f != keep) close(f);
}
/* an answer, never waiting on rudolfd (its end may be full or gone: then it is dropped) */
static void answer(int ch, const char *magic, int st, int pid, int err, int fd)
{
	struct rl_answer a; memcpy(a.magic, magic, 4); a.st = st; a.pid = pid; a.err = err;
	struct iovec iov = { &a, sizeof a };
	union { char b[CMSG_SPACE(sizeof(int))]; struct cmsghdr c; } u;
	struct msghdr m = { .msg_iov = &iov, .msg_iovlen = 1 };
	if (fd >= 0) {
		memset(&u, 0, sizeof u); m.msg_control = u.b; m.msg_controllen = sizeof u.b;
		struct cmsghdr *c = CMSG_FIRSTHDR(&m); c->cmsg_level = SOL_SOCKET; c->cmsg_type = SCM_RIGHTS; c->cmsg_len = CMSG_LEN(sizeof(int));
		memcpy(CMSG_DATA(c), &fd, sizeof fd);
	}
	ssize_t r; do r = sendmsg(ch, &m, MSG_NOSIGNAL | MSG_DONTWAIT); while (r < 0 && errno == EINTR);
}
/* who made this request's socket pair: root or the desktop's user, in a process running the rudolfd rudolf-rootd started */
static int peer_ok(int ch, char *why, size_t wn)
{
	struct ucred uc; socklen_t l = sizeof uc;
	if (getsockopt(ch, SOL_SOCKET, SO_PEERCRED, &uc, &l) || l != sizeof uc) { snprintf(why, wn, "no credentials on the request"); return 0; }
	unsigned want = (unsigned)atoi(rr_env("RR_TEST_UID", "1000"));
	if (uc.uid != 0 && uc.uid != want) { snprintf(why, wn, "a request from uid %u", (unsigned)uc.uid); return 0; }
	char p[64], e[PATH_MAX]; snprintf(p, sizeof p, "/proc/%d/exe", (int)uc.pid);
	if (caps_set(1)) { snprintf(why, wn, "its capabilities could not be set (%s)", strerror(errno)); return 0; }
	ssize_t k = readlink(p, e, sizeof e - 1); int ke = errno;
	if (caps_set(0)) { rr_health("security", "rudolf-launchd could not drop CAP_SYS_PTRACE again: it ends"); _exit(2); }
	errno = ke;
	if (k < 0) { snprintf(why, wn, "a request from a process that is gone (%d)", (int)uc.pid); return 0; }
	e[k] = 0;
	if (strcmp(e, prog_exe)) { snprintf(why, wn, "a request from %.200s, not %.200s", e, prog_exe); return 0; }
	return 1;
}
/* the next zero-ended string of b[0..n) at *at, or NULL */
static char *next(char *b, ssize_t n, ssize_t *at)
{
	if (*at >= n) return NULL;
	char *s = b + *at; size_t L = strnlen(s, (size_t)(n - *at));
	if ((ssize_t)L >= n - *at || L > RR_MAXARG) return NULL;
	*at += (ssize_t)L + 1; return s;
}

/* a start: checked, then the child; answered with its pid and pidfd (or the refusal) */
static void start(int ch, char *b, ssize_t n, int *fds, int nfd)
{
	char why[480] = ""; ssize_t at = 5; unsigned long uid = 0, na = 0, ne = 0;
	char *us = next(b, n, &at), *kind = next(b, n, &at), *cwd = next(b, n, &at), *ns = next(b, n, &at);
	char *argv[RL_MAXARGS + 1], *env[RL_MAXENV + 1];
	if (nfd != 3) { snprintf(why, sizeof why, "a start with %d descriptors, not 3", nfd); goto refuse; }
	if (!us || !rl_digits(us, &uid) || !kind || !cwd || !ns || !rl_digits(ns, &na) || na < 1 || na > RL_MAXARGS) { snprintf(why, sizeof why, "a malformed start"); goto refuse; }
	for (unsigned long i = 0; i < na; i++) if (!(argv[i] = next(b, n, &at))) { snprintf(why, sizeof why, "a malformed start (its arguments)"); goto refuse; }
	argv[na] = NULL;
	char *es = next(b, n, &at);
	if (!es || !rl_digits(es, &ne) || ne > RL_MAXENV) { snprintf(why, sizeof why, "a malformed start (its environment)"); goto refuse; }
	for (unsigned long i = 0; i < ne; i++) if (!(env[i] = next(b, n, &at))) { snprintf(why, sizeof why, "a malformed start (its environment)"); goto refuse; }
	env[ne] = NULL;
	if (at != n) { snprintf(why, sizeof why, "a malformed start (%zd bytes after it)", n - at); goto refuse; }
	rl_acct a;
	if (rl_account((unsigned)uid, &a, why, sizeof why) || rl_check(argv, env, cwd, kind, why, sizeof why)) goto refuse;
	if (nkid >= RL_MAXKIDS) { for (int i = 0; i < 3; i++) close(fds[i]); answer(ch, RL_ANSWER, RR_NOSTART, 0, EAGAIN, -1); close(ch); return; }
	char *ev[RL_MAXENV + 8], eb[4][300]; rl_env_make(&a, env, ev, RL_MAXENV + 8, eb);
	pid_t p = fork();
	if (p == 0) {
		/* (the three descriptors out of the way of 0-2 first, then onto them; nothing else of the launcher's kept) */
		int fd[3];
		for (int i = 0; i < 3; i++) if ((fd[i] = fcntl(fds[i], F_DUPFD_CLOEXEC, 10)) < 0) _exit(RR_NOSTART);
		for (int i = 0; i < 3; i++) if (dup2(fd[i], i) < 0) _exit(RR_NOSTART);
		close_except(3, -1);
		sigset_t none; sigemptyset(&none); sigprocmask(SIG_SETMASK, &none, NULL);
		for (int s = 1; s < 65; s++) if (s != SIGKILL && s != SIGSTOP) signal(s, SIG_DFL);
		const char *stage = "its session";
		if (setsid() < 0) goto fail;
		stage = "the account's own user"; if (rl_become(&a)) goto fail;
		umask(022);
		stage = "its working folder"; if (chdir(cwd)) goto fail;
		stage = "the program"; execve(argv[0], argv, ev);
	fail:
		dprintf(2, "rudolf-launchd: %s could not be started (%s: %s)\n", argv[0], stage, strerror(errno));
		_exit(RR_NOSTART);
	}
	for (int i = 0; i < 3; i++) close(fds[i]);
	if (p < 0) { answer(ch, RL_ANSWER, RR_NOSTART, 0, errno, -1); close(ch); return; }
	/* (its pidfd: the child is ours and not yet waited for, so the pid is still its) */
	int pf = (int)syscall(SYS_pidfd_open, p, 0);
	answer(ch, RL_ANSWER, 0, (int)p, 0, pf);
	if (pf >= 0) close(pf);
	kid[nkid].pid = p; kid[nkid].uid = (unsigned)uid; kid[nkid].ch = ch; nkid++;
	return;
refuse:
	for (int i = 0; i < nfd; i++) close(fds[i]);
	rr_health("security", "rudolf-launchd refused a start: %s", why);
	answer(ch, RL_ANSWER, RR_REFUSED, 0, EPERM, -1); close(ch);
}
/* sign-out: the account's programs ended (each one's session: what it started in it too) */
static void end_acct(int ch, char *b, ssize_t n, int nfd)
{
	char why[480] = ""; ssize_t at = 5; unsigned long uid = 0, sig = 0;
	char *us = next(b, n, &at), *ss = next(b, n, &at);
	rl_acct a;
	if (nfd || !us || !ss || at != n || !rl_digits(us, &uid) || !rl_digits(ss, &sig) || (sig != SIGTERM && sig != SIGKILL)) { snprintf(why, sizeof why, "a malformed end"); goto refuse; }
	if (rl_account((unsigned)uid, &a, why, sizeof why)) goto refuse;
	int k = 0;
	for (int i = 0; i < nkid; i++) if (kid[i].uid == uid) { if (kill(-kid[i].pid, (int)sig) && kill(kid[i].pid, (int)sig)) continue; k++; }
	answer(ch, RL_END, 0, k, 0, -1); close(ch); return;
refuse:
	rr_health("security", "rudolf-launchd refused an end: %s", why);
	answer(ch, RL_END, RR_REFUSED, 0, EPERM, -1); close(ch);
}
/* one request's socket pair, its request already in it */
static void serve(int ch)
{
	char why[480] = "";
	int fl = fcntl(ch, F_GETFL); if (fl < 0 || fcntl(ch, F_SETFL, fl | O_NONBLOCK)) { close(ch); return; }
	static char b[RR_MAXMSG + 1]; int fds[4], nfd = 0;
	ssize_t n = rr_recv(ch, b, RR_MAXMSG, fds, &nfd, 3);
	if (!peer_ok(ch, why, sizeof why)) { for (int i = 0; i < nfd; i++) close(fds[i]); rr_health("security", "rudolf-launchd refused a request: %s", why); answer(ch, RL_ANSWER, RR_REFUSED, 0, EPERM, -1); close(ch); return; }
	if (n >= 6 && !b[n - 1] && !memcmp(b, RL_START, 5)) { start(ch, b, n, fds, nfd); return; }
	if (n >= 6 && !b[n - 1] && !memcmp(b, RL_END, 5)) { for (int i = 0; i < nfd; i++) close(fds[i]); end_acct(ch, b, n, nfd); return; }   /* (an end takes no descriptors: refused with any) */
	for (int i = 0; i < nfd; i++) close(fds[i]);
	rr_health("security", "rudolf-launchd refused a request: a malformed request (%zd bytes, %d descriptors)", n, nfd);
	answer(ch, RL_ANSWER, RR_REFUSED, 0, EPERM, -1); close(ch);
}
/* the programs that ended: their exit status to rudolfd, their pairs closed */
static void reap(void)
{
	int st; pid_t w;
	while ((w = waitpid(-1, &st, WNOHANG)) > 0) {
		for (int i = 0; i < nkid; i++) if (kid[i].pid == w) {
			answer(kid[i].ch, RL_EXIT, WIFEXITED(st) ? WEXITSTATUS(st) : WIFSIGNALED(st) ? 128 + WTERMSIG(st) : RR_NOSTART, (int)w, st, -1);
			close(kid[i].ch); kid[i] = kid[--nkid]; break;
		}
	}
}

int main(int argc, char **argv)
{
	unsigned long fdn;
	if (argc != 3 || !rl_digits(argv[1], &fdn) || fdn < 3 || argv[2][0] != '/' || !realpath(argv[2], prog_exe)) { fprintf(stderr, "usage: rudolf-launchd FD /PATH/OF/RUDOLFD (rudolf-rootd starts it)\n"); return 2; }
	int s = (int)fdn;
	if (fcntl(s, F_SETFD, FD_CLOEXEC)) { perror("rudolf-launchd: its socket"); return 2; }
	if (geteuid() != 0) { fprintf(stderr, "rudolf-launchd: not root\n"); return 2; }
	close_except(3, s);
	/* (no ambient capabilities to hand on, and its own cut to KEEP's: refused to run without that) */
	prctl(PR_CAP_AMBIENT, PR_CAP_AMBIENT_CLEAR_ALL, 0, 0, 0);
	if (caps_set(0)) { rr_health("security", "rudolf-launchd could not drop its capabilities (%s): not started", strerror(errno)); fprintf(stderr, "rudolf-launchd: capset: %s\n", strerror(errno)); return 2; }
	signal(SIGPIPE, SIG_IGN);
	/* (no filter of Rudolf OS's may be on this process, or every program it starts carries it: said, should one ever be) */
	{ FILE *f = fopen("/proc/self/status", "re"); char l[200]; int sc = 0;
	  while (f && fgets(l, sizeof l, f)) if (!strncmp(l, "Seccomp:", 8)) sc = atoi(l + 8);
	  if (f) fclose(f);
	  if (sc) rr_health("security", "rudolf-launchd was started with a system-call filter (Seccomp %d): the accounts' programs carry it", sc); }
	sigset_t cs; sigemptyset(&cs); sigaddset(&cs, SIGCHLD);
	if (sigprocmask(SIG_BLOCK, &cs, NULL)) return 2;
	int sf = signalfd(-1, &cs, SFD_CLOEXEC | SFD_NONBLOCK); if (sf < 0) { perror("rudolf-launchd: signalfd"); return 2; }
	int open_ = 1;
	while (open_ || nkid) {
		struct pollfd pf[2] = { { sf, POLLIN, 0 }, { open_ ? s : -1, POLLIN, 0 } };
		int r = poll(pf, 2, -1);
		if (r < 0) { if (errno == EINTR) continue; break; }
		if (pf[0].revents) { struct signalfd_siginfo si; while (read(sf, &si, sizeof si) > 0) {} reap(); }
		if (!open_ || !pf[1].revents) continue;
		int fd[2], nfd = 0; char c[8];
		errno = 0; ssize_t n = rr_recv(s, c, sizeof c, fd, &nfd, 1);
		if (n < 0 && !errno) continue;   /* (a message cut short, its descriptors closed: dropped, the socket kept) */
		if (n == 0 || (n < 0 && errno != EINTR && errno != EAGAIN)) { open_ = 0; close(s); continue; }   /* (rudolfd and all that held its end are gone) */
		if (n != 1 || c[0] != 'c' || nfd != 1) { for (int i = 0; i < nfd; i++) close(fd[i]); continue; }
		serve(fd[0]);
		reap();
	}
	return 0;
}
