/* Rudolf OS 1.6.5 (docs/xorg-rootless-1.6.5.md): TESTS ONLY, never in a release. Stands in Xorg's place in the session's line and
 * starts it in one of the ways the write-up weighs, in the same process (so the session's $! is Xorg's):
 *   root    as today
 *   user    the user 962 with its group alone, no capability, no new privileges; it opens the graphics card itself
 *   ipc     the same with CAP_IPC_OWNER alone (programs' shared memory pictures, MIT-SHM, whoever made them)
 *   fd      as ipc, but the card is opened here, as root, and passed on (-masterfd)
 *   nocap   still uid 0, no capability but CAP_IPC_OWNER
 * The way is the word in /persist/xl/way, else in /usr/lib/rudolf/xl-way.   xas --as WAY PROGRAM ARGS...  runs a program that way (it is
 * what somebody who has taken the X server over would be).   GPL-2.0-or-later. */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <grp.h>
#include <linux/capability.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <termios.h>
#include <sys/prctl.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <unistd.h>
#define ID 962
#define DIR_ "/run/rudolf/xorg"
static void die(const char *w) { fprintf(stderr, "xas: %s: %s\n", w, strerror(errno)); exit(111); }
static void copy(const char *a, const char *b) {
	char t[65536]; int f = open(a, O_RDONLY), g; ssize_t n; if (f < 0) return;
	unlink(b); g = open(b, O_WRONLY | O_CREAT | O_EXCL, 0400); if (g < 0) die(b);
	while ((n = read(f, t, sizeof t)) > 0) if (write(g, t, n) != n) die(b);
	if (fchown(g, ID, ID)) die(b);
	close(f); close(g);
}
static void become(int uid, int ipc) {
	struct __user_cap_header_struct h = { _LINUX_CAPABILITY_VERSION_3, 0 }; struct __user_cap_data_struct d[2]; int c;
	for (c = 0; c < 64; c++) if (!(ipc && c == CAP_IPC_OWNER) && prctl(PR_CAPBSET_DROP, c, 0, 0, 0) && errno != EINVAL) die("the bounding set");
	if (uid) { prctl(PR_SET_KEEPCAPS, 1, 0, 0, 0); gid_t g = uid; if (setgroups(0, &g) || setresgid(uid, uid, uid) || setresuid(uid, uid, uid)) die("the user"); }
	memset(d, 0, sizeof d); if (ipc) d[0].effective = d[0].permitted = d[0].inheritable = 1u << CAP_IPC_OWNER;
	if (syscall(SYS_capset, &h, d)) die("the capabilities");
	if (ipc && prctl(PR_CAP_AMBIENT, PR_CAP_AMBIENT_RAISE, CAP_IPC_OWNER, 0, 0)) die("the ambient capability");
	if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) die("no new privileges");
}
static void go(const char *way, int prep) {
	int user = !strcmp(way, "user") || !strcmp(way, "ipc") || !strcmp(way, "fd");
	if (prep && user) {
		mkdir(DIR_, 0755); if (chown(DIR_, ID, ID) || chown("/dev/tty1", ID, 0)) die("its folder and the console");
		mkdir("/tmp/.X11-unix", 01777); chmod("/tmp/.X11-unix", 01777); copy("/run/rudolf/xauth", DIR_ "/xauth");
	}
	if (prep && strcmp(way, "root")) {
		/* the text console: Xorg may change it without a capability when it is its own terminal, so it is made that here (Xorg's own
		 * attempt fails in the session, whose process group is 0: "setsid failed", as root too), and Xorg told to keep it (-keeptty) */
		int t; if (setsid() < 0) die("a session of its own"); t = open("/dev/tty1", O_RDWR | O_NOCTTY | O_CLOEXEC); if (t < 0 || ioctl(t, TIOCSCTTY, 1)) die("the console as its terminal");
	}
	if (user) become(ID, strcmp(way, "user")); else if (!strcmp(way, "nocap")) become(0, 1);
}
int main(int c, char **v) {
	char way[16] = "root", *a[64], fd[16]; int i, n = 0; FILE *f;
	if (c > 3 && !strcmp(v[1], "--as")) { go(v[2], 0); execvp(v[3], v + 3); die(v[3]); }
	if ((f = fopen("/persist/xl/way", "r")) || (f = fopen("/usr/lib/rudolf/xl-way", "r"))) { if (fscanf(f, "%15s", way) != 1) strcpy(way, "root"); fclose(f); }
	int user = !strcmp(way, "user") || !strcmp(way, "ipc") || !strcmp(way, "fd");
	a[n++] = "Xorg";
	for (i = 1; i < c && n < 60; i++) {
		if (user && i + 1 < c && !strcmp(v[i], "-auth")) { a[n++] = v[i++]; a[n++] = DIR_ "/xauth"; }
		else if (user && i + 1 < c && !strcmp(v[i], "-logfile")) { a[n++] = v[i++]; a[n++] = DIR_ "/Xorg.log"; unlink("/run/rudolf/Xorg.log"); if (symlink(DIR_ "/Xorg.log", "/run/rudolf/Xorg.log")) die("the log's link"); }
		else a[n++] = v[i];
	}
	if (!strcmp(way, "fd")) { int m = open("/dev/dri/card0", O_RDWR); if (m < 0) die("/dev/dri/card0"); snprintf(fd, sizeof fd, "%d", m); a[n++] = "-masterfd"; a[n++] = fd; }
	if (strcmp(way, "root")) a[n++] = "-keeptty";
	a[n] = 0; go(way, 1); fprintf(stderr, "xas: Xorg, the way \"%s\"\n", way);
	if (!access("/persist/xl/trace", F_OK)) {   /* (every file opened and every ioctl, with what was refused) */
		char *t[80] = { "/persist/xl/ld.so", "--library-path", "/persist/xl/lib", "/persist/xl/strace", "-D", "-f", "-y", "-e", "trace=%file,ioctl,shmat,setpriority,sched_setscheduler,socket,iopl,ioperm,kill", "-o", "/persist/xl/tr/t", "/usr/bin/Xorg" };
		for (i = 1; i <= n; i++) t[11 + i] = a[i];
		execv(t[0], t);
	}
	execv("/usr/bin/Xorg", a); die("Xorg"); return 0;
}
