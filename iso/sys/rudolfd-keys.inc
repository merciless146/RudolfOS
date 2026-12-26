/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.5 (docs/plan-1.6.5.md Part 8, item 1): what rudolf-display
 * needs of root, and what is shown, between the two.
 *
 * 1. "hotkey": the volume, brightness and microphone keys, the charger, the lid, the power button and the two emergency keys.
 *    rudolf-display reads them and is no longer root; it asks here. Not over port 8080 with the desktop's requests: over a socket of
 *    its own (DISP_ASK), which only its user may open, one byte a request: the number of one of the twelve commands written in
 *    rudolf-dispfile.h (DISP_KEYS). Nothing of the request's is ever part of a command. The kernel says who sent each one
 *    (SCM_CREDENTIALS): any user but rdisplay is refused and said in the health log. At most 15 a second are done (a key held down asks 8
 *    times). Answered by a process of rudolfd's own, which does nothing else, so a key is never behind anything rudolfd does and
 *    works on while the desktop's requests do not. Its commands run as they always did, as root, in rudolfd's first confinement.
 * 2. Which window is shown. The desktop asks (wm_put: RUN/wm-ask), rudolf-display does it and writes what is shown in its folder
 *    ("wm"), with the ask it has done ("wm-seen"). wm_now: an ask not done yet, else its word, checked. */
#define DISP_RUN RUN
#include "rudolf-dispfile.h"
#include <sys/un.h>
static void health_add(const char *kind, const char *fmt, ...) __attribute__((format(printf, 2, 3)));

static void keys_run(int k)
{
	char sh[80]; snprintf(sh, sizeof sh, "/usr/lib/rudolf/%s", DISP_KEYS[k].script);
	pid_t p = fork();
	if (p == 0) {
		if (fork() == 0) {
			setsid(); int nul = open("/dev/null", O_RDWR); if (nul >= 0) { dup2(nul, 0); dup2(nul, 1); }
			for (int f = 3; f < 64; f++) close(f);
			signal(SIGPIPE, SIG_DFL); execl("/bin/sh", "sh", sh, DISP_KEYS[k].a, DISP_KEYS[k].b, (char *)NULL); _exit(127);
		}
		_exit(0);
	}
	if (p > 0) waitpid(p, NULL, 0);
	/* (Ctrl+Alt+Del: the desktop opens Task Manager; without the power script, it asks what the power button is to do) */
	char ev[40] = ""; if (k == DK_TASKMGR) snprintf(ev, sizeof ev, "taskmgr\n"); else if (k == DK_BUTTON && access(sh, R_OK)) snprintf(ev, sizeof ev, "power %lld000\n", (long long)time(NULL));
	if (*ev) { int f = open(RUN "/events", O_WRONLY | O_APPEND | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0644); if (f >= 0) { if (write(f, ev, strlen(ev)) < 0) {} close(f); } }
}
static void keys_serve(int s, uid_t who)
{
	double have = 15; struct timespec was; clock_gettime(CLOCK_MONOTONIC, &was); time_t said = 0;
	for (;;) {
		unsigned char b[8]; char c[CMSG_SPACE(sizeof(struct ucred))]; struct iovec io = { b, sizeof b };
		struct msghdr m = { .msg_iov = &io, .msg_iovlen = 1, .msg_control = c, .msg_controllen = sizeof c };
		ssize_t n = recvmsg(s, &m, MSG_CMSG_CLOEXEC); if (n < 0) { if (errno == EINTR) continue; return; }
		struct ucred u = { 0, (uid_t)-1, (gid_t)-1 }; struct cmsghdr *h = CMSG_FIRSTHDR(&m);
		if (h && h->cmsg_level == SOL_SOCKET && h->cmsg_type == SCM_CREDENTIALS && h->cmsg_len == CMSG_LEN(sizeof u)) memcpy(&u, CMSG_DATA(h), sizeof u);
		if (u.uid == 0 && n == 1 && b[0] == 0) return;   /* (another rudolfd has started: this one's keys are its) */
		if (u.uid != who || n != 1 || b[0] < 1 || b[0] >= DK_N) {
			if (time(NULL) - said >= 60) { said = time(NULL); health_add("security", u.uid != who ? "a program that is not the display (Linux user %u) asked for a hotkey: refused" : "the display (Linux user %u) asked for a hotkey there is not: refused", (unsigned)u.uid); }
			continue;
		}
		struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); have += 15 * ((double)(t.tv_sec - was.tv_sec) + (double)(t.tv_nsec - was.tv_nsec) / 1e9); was = t; if (have > 15) have = 15;
		if (have < 1) continue;
		have -= 1; keys_run(b[0]);
	}
}
static pid_t keys_pid;
/* at rudolfd's start, once it is confined and before it does anything long */
static void keys_start(void)
{
	struct passwd *pw = geteuid() ? NULL : getpwnam(DISP_USER); if (!pw || pw->pw_uid != DISP_UID) return;   /* (rudolf-display is root then, and asks nobody) */
	uid_t who = pw->pw_uid; gid_t grp = pw->pw_gid;
	struct sockaddr_un a = { .sun_family = AF_UNIX }; snprintf(a.sun_path, sizeof a.sun_path, "%s", DISP_ASK);
	int s = socket(AF_UNIX, SOCK_DGRAM | SOCK_CLOEXEC, 0), one = 1; if (s < 0) return;
	if (sendto(s, "", 1, MSG_DONTWAIT | MSG_NOSIGNAL, (struct sockaddr *)&a, sizeof a) < 0) {}
	unlink(DISP_ASK);
	mode_t um = umask(0177); int bad = setsockopt(s, SOL_SOCKET, SO_PASSCRED, &one, sizeof one) || bind(s, (struct sockaddr *)&a, sizeof a); umask(um);
	if (bad || chown(DISP_ASK, 0, grp) || chmod(DISP_ASK, 0620)) { static int once; if (!once++) health_add("security", "the display's keys (volume, brightness, power, Ctrl+Alt+Del) could not be listened for: %s", strerror(errno)); close(s); return; }
	pid_t p = fork();
	if (p == 0) { if (dup2(s, 3) < 0) _exit(1); for (int f = 4; f < 256; f++) close(f); fcntl(3, F_SETFD, FD_CLOEXEC); keys_serve(3, who); _exit(0); }
	close(s); keys_pid = p;
}
/* (every second: started again if it ended) */
static void keys_tick(void)
{
	static time_t last; time_t now = time(NULL);
	if (keys_pid > 0 && now != last && kill(keys_pid, 0) && errno == ESRCH) { last = now; keys_start(); }
}

/* ---- what is shown */
/* root's file for rudolf-display, whole at once (it looks every 15 ms while a window is dragged) */
static int wm_file(const char *path, const char *t)
{
	char n[200]; snprintf(n, sizeof n, "%s.%d", path, (int)getpid());
	int f = open(n, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0644); if (f < 0) return -1;
	int ok = write(f, t, strlen(t)) == (ssize_t)strlen(t); close(f);
	if (ok && !rename(n, path)) return 0;
	unlink(n); return -1;
}
static int wm_put(const char *mode) { return wm_file(RUN "/wm-ask", mode); }
/* what it says is one of the four words, with a window's number and place and nothing else */
static int wm_ok(const char *m)
{
	if (!strcmp(m, "desktop") || !strcmp(m, "game") || !strcmp(m, "web")) return 1;
	return !strncmp(m, "win ", 4) && strlen(m) < 64 && isxdigit((unsigned char)m[4]) && strspn(m + 4, "0123456789abcdef -mx") == strlen(m + 4);
}
/* (free it) "desktop", "game", "web" or "win HEX ...", never NULL */
static char *wm_now(void)
{
	disp_key k = disp_keyof(RUN "/wm-ask"); char b[64]; snprintf(b, sizeof b, "%lld.%llu\n", k.t, k.i);
	char *seen = k.t >= 0 ? disp_slurp("wm-seen") : NULL, *m = k.t >= 0 && (!seen || strcmp(seen, b)) ? slurp(RUN "/wm-ask", NULL) : disp_slurp("wm");
	free(seen); if (m) m[strcspn(m, "\n")] = 0;
	if (m && wm_ok(m)) return m;
	free(m); return strdup("desktop");
}
static long long disp_ll(const char *name, long long def) { char *t = disp_slurp(name); long long v = t ? atoll(t) : def; free(t); return v; }
