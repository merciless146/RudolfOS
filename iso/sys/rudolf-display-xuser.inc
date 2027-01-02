/* (included by rudolf-display.c, not built on its own: hence .inc) ------------ the X server, not as root
 * 1.6.5 (docs/plan-1.6.5.md Part 8, item 3; docs/xorg-rootless-1.6.5.md). The X server reads what every program of the desktop sends it, and a
 * mistake in how it reads that was a way to root. Root (the session) now starts it by "rudolf-display --xuser Xorg|Xvfb ARGS": what it
 * needs is given to it, this process becomes the user rxorg (962) for good, and then becomes the X server. It is one process, as
 * before, so nothing is added to a key or a frame.
 *
 * What it keeps of root is one right, CAP_IPC_OWNER: programs draw through shared memory that is their own user's alone (MIT-SHM), and
 * Xorg checks itself that the program asking may use it. Without that right drawing takes several times longer. It is given as an
 * "ambient" right, the only kind that is still there after the X server's program is started.
 *
 * What it is given (x_give):
 *   Xorg   the graphics cards' own nodes, as their owner (whoever opens a card first drives it); the text console as its own terminal, without
 *          which the kernel refuses it the console's modes
 *   Xvfb   one file, for its picture: the folder stays root's
 *   both   a folder of its own, new each time (XU_DIR: the cookie's copy, the log, Mesa's cache); the keyboard maps' folder
 * --xback takes it all back. Before either, every process of that user is ended.
 *
 * Nobody opens a file in its folder by its path: it could be a link, or a pipe nobody writes to. --xlog copies the log, read with care, to
 * where it always was (XU_LOG), for the session, Settings, the self-test and the logs kept of the last starts.
 *
 * If this cannot be done: exit status 3, nothing started. What the session then does, and why that is no way back to root: x_up there. */
#include <grp.h>
#include <termios.h>
#define XU_USER "rxorg"   /* (iso/systools/adddisplay.sh) */
#define XU_UID XORG_UID
#define XU_DIR DISP_RUN "/xorg"
#define XU_LOG DISP_RUN "/Xorg.log"
#define XU_LOGMAX (4 << 20)
#ifndef XU_FB
#define XU_FB "/run/xvfb"
#endif
#ifndef XU_TTY
#define XU_TTY "/dev/tty1"
#endif
#ifndef XU_SOCK
#define XU_SOCK "/tmp/.X11-unix"
#endif
#ifndef XU_MAPS
#define XU_MAPS "/var/lib/xkb"
#endif
static int x_no(const char *w) { fprintf(stderr, "rudolf-display: the X server cannot run as %s: %s (%s)\n", XU_USER, w, strerror(errno)); return -1; }
/* everything in a folder removed, and the folder itself unless it is to stay (never through a link; only when that user has no process left) */
static void x_clear(const char *dir, int stay)
{
	DIR *d = stay ? opendir(dir) : NULL; struct dirent *e; char p[600];
	if (!stay) { nftw(dir, rm_one, 16, FTW_DEPTH | FTW_PHYS); return; }
	while (d && (e = readdir(d))) { if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue; snprintf(p, sizeof p, "%s/%s", dir, e->d_name); nftw(p, rm_one, 16, FTW_DEPTH | FTW_PHYS); }
	if (d) closedir(d);
}
/* a file of root's copied into its folder for it alone to read */
static int x_copy(const char *from, const char *to)
{
	char b[4096]; ssize_t n; int bad = 0, f = open(from, O_RDONLY | O_NOFOLLOW | O_CLOEXEC), g = f < 0 ? -1 : open(to, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0400);
	while (g >= 0 && (n = read(f, b, sizeof b)) > 0) if (write(g, b, (size_t)n) != n) bad = 1;
	if (g < 0 || fchown(g, XU_UID, XU_UID)) bad = 1;
	if (f >= 0) close(f);
	if (g >= 0) close(g);
	return bad ? -1 : 0;
}
/* taken back: 0, or 1 when a process of that user would not end */
static int x_back(int all)
{
	int left = end_all(XU_UID) != 0; struct stat st;
	/* (the session's last way out: the X server has gone and will not start as its user. Every program of the desktop's and the accounts' ended
	   first, so that none of them can be why) */
	/* (Debian's programs too: its own root and system users are users from 200000 on here, rudolf-debian.c's SHIFT; of the system's own users only nobody, 65534,
	   has a number this high. Looked again until none is left: one may be starting another meanwhile) */
	for (int t = 0, more = all; more && t < 20; t++) { DIR *d = opendir("/proc"); struct dirent *e; more = 0;
		while (d && (e = readdir(d))) { char p[300], l[200]; unsigned u = 0; if (!isdigit((unsigned char)e->d_name[0])) continue;
			snprintf(p, sizeof p, "/proc/%s/status", e->d_name); FILE *f = fopen(p, "r"); if (!f) continue;
			char z = 0; while (fgets(l, sizeof l, f)) { if (sscanf(l, "State: %c", &z) == 1) continue; if (sscanf(l, "Uid: %u", &u) == 1) break; }
			fclose(f); if (u >= 1000 && u != 65534 && z != 'Z' && !kill(atoi(e->d_name), SIGKILL)) more = 1; }
		if (d) closedir(d);
		if (more) usleep(50000); }
	unlink(CARDS_XORG);
	card_t c[16]; int n = cards(c, 16);
	for (int i = 0; i < n; i++) if (!lstat(c[i].p, &st) && st.st_uid == XU_UID && (chown(c[i].p, 0, 0) || chmod(c[i].p, 0600))) {}
	if (!lstat(XU_TTY, &st) && st.st_uid == XU_UID && (chown(XU_TTY, 0, 5) || chmod(XU_TTY, 0620))) {}
	if (!left) {
		if (!lstat(XU_MAPS, &st) && S_ISDIR(st.st_mode) && st.st_uid == XU_UID) { x_clear(XU_MAPS, 1); if (chown(XU_MAPS, 0, 0)) {} }
		x_clear(XU_DIR, 0);
		if (!lstat(XU_FB, &st) && S_ISDIR(st.st_mode)) x_clear(XU_FB, 1);
	}
	return left;
}
static int x_give(int xvfb)
{
	struct stat st; int f;
	if (mkdir(XU_DIR, 0700) || chown(XU_DIR, XU_UID, XU_UID)) return x_no("no folder");
	/* (where programs look for the display's socket: root's, and nobody can take another's name away there) */
	if (mkdir(XU_SOCK, 01777) && errno != EEXIST) return x_no("no folder for its socket");
	f = open(XU_SOCK, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (f < 0 || fchown(f, 0, 0) || fchmod(f, 01777)) return x_no("the folder for its socket");
	close(f);
	/* (where it makes the keyboard's map; a user without that folder makes it in /tmp, by a name everybody knows) */
	if (!lstat(XU_MAPS, &st) && S_ISDIR(st.st_mode) && chown(XU_MAPS, XU_UID, 0)) {}
	if (xvfb) {
		/* (made here, so that it needs no right to the folder, which give_screen closes to it) */
		if ((mkdir(XU_FB, 0711) && errno != EEXIST) || lstat(XU_FB, &st) || !S_ISDIR(st.st_mode) || chown(XU_FB, 0, 0) || chmod(XU_FB, 0711)) return x_no("no folder for its picture");
		f = open(XU_FB "/Xvfb_screen0", O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0640); if (f < 0 || fchown(f, XU_UID, DISP_UID)) return x_no("no file for its picture");
		close(f); return 0;
	}
	/* (the word first, for udev's rule: a monitor that comes in between must not take the card back) */
	f = open(CARDS_XORG, O_WRONLY | O_CREAT | O_NOFOLLOW | O_CLOEXEC, 0644); if (f >= 0) close(f);
	card_t c[16]; int n = cards(c, 16);
	for (int i = 0; i < n; i++) if (chown(c[i].p, XU_UID, 0) || chmod(c[i].p, 0600)) return x_no("the graphics card");
	/* (the kernel asks no right for the console's modes of the one whose own terminal it is; Xorg's own attempt at that fails in the session) */
	if (chown(XU_TTY, XU_UID, 5) || chmod(XU_TTY, 0600)) return x_no("the console");
	f = open(XU_TTY, O_RDWR | O_NOCTTY | O_CLOEXEC); if (f < 0 || ioctl(f, TIOCSCTTY, 1)) return x_no("the console as its terminal");
	return 0;   /* (left open until the X server starts: closed by O_CLOEXEC) */
}
static int x_become(void)
{
	struct __user_cap_header_struct h = { _LINUX_CAPABILITY_VERSION_3, 0 }; struct __user_cap_data_struct c[2], want[2]; memset(want, 0, sizeof want);
	want[0].effective = want[0].permitted = want[0].inheritable = 1u << CAP_IPC_OWNER;
	prctl(PR_CAP_AMBIENT, PR_CAP_AMBIENT_CLEAR_ALL, 0, 0, 0);
	for (int i = 0; prctl(PR_CAPBSET_READ, i, 0, 0, 0) >= 0; i++) if (i != CAP_IPC_OWNER && prctl(PR_CAPBSET_DROP, i, 0, 0, 0)) return x_no("the bounding set");
	if (prctl(PR_SET_KEEPCAPS, 1, 0, 0, 0) || setgroups(0, NULL) || setresgid(XU_UID, XU_UID, XU_UID) || setresuid(XU_UID, XU_UID, XU_UID)) return x_no("the user");
	memcpy(c, want, sizeof c);
	if (syscall(SYS_capset, &h, c) || prctl(PR_CAP_AMBIENT, PR_CAP_AMBIENT_RAISE, CAP_IPC_OWNER, 0, 0)) return x_no("its one right");
	if (prctl(PR_SET_KEEPCAPS, 0, 0, 0, 0) || prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) return x_no("no new privileges");
	h.pid = 0; if (syscall(SYS_capget, &h, c) || memcmp(c, want, sizeof c)) return x_no("its rights are not as they should be");
	if (!setuid(0) || !seteuid(0) || getuid() != XU_UID || geteuid() != XU_UID || getegid() != XU_UID) { errno = 0; return x_no("root could be had back"); }
	return 0;
}
static int xuser_cmd(int c, char **v)   /* Xorg|Xvfb ARGS...: exit status 3 when it cannot, else the X server's own */
{
	int xvfb = c > 0 && !strcmp(v[0], "Xvfb"), n = 0; char *a[64]; errno = 0;
	if (geteuid() || c < 1 || c > 48 || (!xvfb && strcmp(v[0], "Xorg"))) { fprintf(stderr, "usage (root): rudolf-display --xuser Xorg|Xvfb ARGS\n"); return 2; }
	struct passwd *pw = getpwnam(XU_USER);
	if (!pw || pw->pw_uid != XU_UID || pw->pw_gid != XU_UID) { x_no("this system has no such user"); return 3; }
	setsid();
	if (x_back(0)) { errno = 0; x_no("an earlier one would not end"); return 3; }
	umask(022); if (chdir("/") || x_give(xvfb)) return 3;
	for (int i = 0; i < c; i++) {
		a[n++] = v[i];
		if (i + 1 < c && !strcmp(v[i], "-auth")) { if (x_copy(v[++i], XU_DIR "/xauth")) { x_no("the authorization file"); return 3; } a[n++] = XU_DIR "/xauth"; }
	}
	if (!xvfb) {
		/* (the last one's log is kept beside it, as Xorg does itself when it is root) */
		struct stat st; if (!stat(XU_LOG, &st) && S_ISREG(st.st_mode) && st.st_size) { unlink(XU_LOG ".old"); int f = open(XU_LOG, O_RDONLY | O_CLOEXEC), g = open(XU_LOG ".old", O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0644); char b[8192]; ssize_t r;
			while (f >= 0 && g >= 0 && (r = read(f, b, sizeof b)) > 0) if (write(g, b, (size_t)r) < 0) break;
			if (f >= 0) close(f);
			if (g >= 0) close(g);
			if (truncate(XU_LOG, 0)) {} }
		a[n++] = "-logfile"; a[n++] = XU_DIR "/Xorg.log"; a[n++] = "-keeptty"; }
	a[n] = NULL;
	/* (its words go to a file of its own: the session acts on what it reads in the session's) */
	int nul = open("/dev/null", O_RDWR | O_CLOEXEC), lg = open(XU_DIR "/out", O_WRONLY | O_CREAT | O_EXCL | O_APPEND | O_NOFOLLOW | O_CLOEXEC, 0600);
	if (nul < 0 || lg < 0 || fchown(lg, XU_UID, XU_UID)) { x_no("its log"); return 3; }
	/* (nothing of the session's environment but where programs are found) */
	const char *e = getenv("PATH"); char path[4096]; snprintf(path, sizeof path, "%s", e && strlen(e) < sizeof path ? e : "/usr/sbin:/usr/bin:/sbin:/bin");
	clearenv(); setenv("PATH", path, 1); setenv("HOME", XU_DIR, 1); setenv("XDG_CACHE_HOME", XU_DIR "/cache", 1);
	if (x_become()) return 3;
	int say = fcntl(2, F_DUPFD_CLOEXEC, 3);
	if (dup2(nul, 0) < 0 || dup2(lg, 1) < 0 || dup2(lg, 2) < 0) return 3;
	if (syscall(SYS_close_range, 3u, ~0u, 4u /* CLOSE_RANGE_CLOEXEC */)) for (int i = 3; i < 1024; i++) fcntl(i, F_SETFD, FD_CLOEXEC);
	execvp(a[0], a);
	dprintf(say, "rudolf-display: %s could not be started as %s: %s\n", a[0], XU_USER, strerror(errno)); return 3;
}
/* a file of its folder, open for reading: a plain file of its own, with one name, not too large; or -1 */
static int x_open(const char *name, struct stat *st)
{
	int d = open(XU_DIR, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (d < 0) return -1;
	int f = openat(d, name, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_NOCTTY | O_CLOEXEC); close(d); if (f < 0) return -1;
	if (fstat(f, st) || !S_ISREG(st->st_mode) || st->st_uid != XU_UID || st->st_nlink != 1 || st->st_size > XU_LOGMAX) { close(f); return -1; }
	return f;
}
/* --xlog: the log to where everybody reads it. Written over in place (it only grows), so nobody finds it half there, and with the log's own time,
   so the session sees by the times alone when there is more. --xlog say: the last lines it said beside its log, letters alone */
static int xlog_cmd(int say)
{
	struct stat st; char b[16384]; ssize_t n; off_t at = 0; if (geteuid()) return 2;
	int f = x_open(say ? "out" : "Xorg.log", &st); if (f < 0) return 1;
	if (say) {
		if (st.st_size > 2000) lseek(f, st.st_size - 2000, SEEK_SET);
		n = read(f, b, 2000); close(f);
		for (ssize_t i = 0; i < n; i++) putchar(b[i] == '\n' || (b[i] >= ' ' && b[i] < 127) ? b[i] : '?');
		if (n > 0 && b[n - 1] != '\n') putchar('\n');
		return 0;
	}
	int g = open(XU_LOG, O_WRONLY | O_CREAT | O_CLOEXEC, 0644); if (g < 0) { close(f); return 1; }
	while (at < XU_LOGMAX && (n = read(f, b, sizeof b)) > 0) { if (pwrite(g, b, (size_t)n, at) != n) break; at += n; }
	struct timespec t[2] = { st.st_mtim, st.st_mtim }; int rc = ftruncate(g, at) || futimens(g, t); close(f); close(g); return rc;
}
