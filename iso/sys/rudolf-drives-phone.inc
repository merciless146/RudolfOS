/* (included by rudolf-drives.c, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 20, item 6): phones and
 * cameras by USB, opened for the account signed in
 *
 *   drives phone-open BBB-DDD         a phone or camera (its USB bus and number) mounted at /media/phone-NAME for the sign-in there is now
 *   drives phone-close BBB-DDD        closed, unless a file on it is still open (5)
 *   drives phone-owner                those opened for another sign-in closed (drive-owner does it too, and home-lock closes all)
 *
 * Nothing but the device's number is taken from rudolfd: what it is (MTP, PTP), whose sign-in it is and where it goes are found
 * here again. Refused: with nobody signed in, and while the screen is locked (4: Part 13 holds new devices then; one already in is
 * not opened either).
 *
 * phone-open gives the device's node to the phones' user (phonefs, 955; its group kept, so adb still works), mounts a FUSE folder
 * that the kernel shows to the account's user alone (no allow_other: not even root sees into it; nosuid, nodev, noexec) and starts
 * rudolf-phonefs on it as phonefs, with no capabilities, no groups and only its descriptors 3 (the folder) and 4 (a socket to the
 * keeper). The keeper is this program, staying as root while the phone is open, and does only this: hands out files without a name
 * in the account's own folder (O_TMPFILE: encrypted as it is, gone when closed) for a file on its way; keeps the state rudolf-phonefs
 * tells (RUN/phones/BBB-DDD.state, for rudolfd); and when it ends, however it ends (closed, unplugged, the program stopped),
 * unmounts the folder, gives the node back and deletes the records.
 *
 * RUN/phones/BBB-DDD: the record, locked (flock) by its keeper while it lives, so a record whose keeper is gone is known. */
#include <poll.h>
#include <signal.h>
#include <sys/file.h>
#include <sys/inotify.h>
#include <sys/statvfs.h>
#include <sys/syscall.h>
#include <sys/wait.h>
#include "rudolf-phone.h"
#define PHONEFS rr_env("RR_TEST_PHONEFS", "/usr/lib/rudolf/rudolf-phonefs")
#define PHONE_UID ((uid_t)atoi(rr_env("RR_TEST_PHONEFS_UID", "955")))   /* (phonefs: etc/passwd, iso/systools/addphone.sh) */
#define PHONE_IDS rr_env("RR_TEST_PHONE_IDS", PH_IDS)
#define PHONE_OPENMAX 4
#define PHONE_SPOOLS 64          /* files on their way handed to one phone's program a second, at most */

static void phone_path(char *o, size_t n, const char *dev, const char *ext) { snprintf(o, n, "%s/phones/%s%s", RUNDIR, dev, ext); }
/* which sign-in it is: the session files' inodes and times (as devplug's session_mark), "" with nobody signed in; the account, or
   "guest", into id */
static void phone_mark(char *o, size_t n, char *id, size_t in)
{
	char p[PATH_MAX]; struct stat st; o[0] = id[0] = 0;
	snprintf(p, sizeof p, "%s/home-session", RUNDIR); fmt_line(p, id, in);
	if (!*id) { snprintf(p, sizeof p, "%s/guest-session", RUNDIR); if (access(p, F_OK)) return; snprintf(id, in, "guest"); }
	if (stat(p, &st)) { id[0] = 0; return; }
	snprintf(o, n, "%llu.%lld", (unsigned long long)st.st_ino, (long long)st.st_mtim.tv_sec);
}
static void phone_event(const char *a, const char *dev)
{
	char p[PATH_MAX], l[100]; snprintf(p, sizeof p, "%s/events", RUNDIR); int k = snprintf(l, sizeof l, "phone {\"a\":\"%s\",\"dev\":\"%s\"}\n", a, dev);
	int f = open(p, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC | O_NOFOLLOW, 0644); if (f >= 0) { if (write(f, l, (size_t)k) < 0) {} close(f); }
}
static int phone_write(const char *path, const char *b, size_t n)
{
	char t[PATH_MAX]; if (snprintf(t, sizeof t, "%s.new", path) >= (int)sizeof t) return -1;
	int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC | O_NOFOLLOW, 0644); if (f < 0) return -1;
	int ok = write(f, b, n) == (ssize_t)n; close(f);
	if (!ok || rename(t, path)) { unlink(t); return -1; }
	return 0;
}
/* VALUE of "KEY":"VALUE" or "KEY":N in a record this helper wrote (nothing escaped in those it asks for) */
static int phone_field(const char *rec, const char *key, char *o, size_t n)
{
	char k[40]; snprintf(k, sizeof k, "\"%s\":", key); o[0] = 0; const char *p = strstr(rec, k); if (!p) return 0;
	p += strlen(k); const char *end = *p == '"' ? "\"" : ",}"; if (*p == '"') p++;
	size_t l = strcspn(p, end); if (l >= n) return 0;
	memcpy(o, p, l); o[l] = 0; return 1;
}
static int phone_node_ok(const struct stat *st)
{
#ifdef RR_TEST
	if (S_ISREG(st->st_mode)) return 1;   /* (the host test's stand-in node: a file) */
#endif
	return S_ISCHR(st->st_mode) && major(st->st_rdev) == 189;   /* (usbfs) */
}
/* what is left of a phone: the folder unmounted (lazily: a program that still has a file open on it gets errors), the node given
   back, the records deleted (a failure's kept, for File Explorer to say why) */
static void phone_clean(const char *dev, const char *rec, int keep)
{
	char v[PATH_MAX], own[16], p[PATH_MAX]; struct stat st;
	if (phone_field(rec, "path", v, sizeof v) && !strncmp(v, MEDIA, strlen(MEDIA)) && strstr(v, "/phone-")) { umount2(v, MNT_DETACH | UMOUNT_NOFOLLOW); if (rmdir(v)) {} }
	if (phone_field(rec, "nodeuid", own, sizeof own)) {
		snprintf(p, sizeof p, "%s/bus/usb/%.3s/%.3s", DEVDIR, dev, dev + 4);
		int f = open(p, O_PATH | O_NOFOLLOW | O_CLOEXEC);
		if (f >= 0) { if (!fstat(f, &st) && phone_node_ok(&st) && st.st_uid == PHONE_UID && fchownat(f, "", (uid_t)atoi(own), (gid_t)-1, AT_EMPTY_PATH)) {} close(f); }
	}
	phone_path(p, sizeof p, dev, ""); unlink(p); if (!keep) { phone_path(p, sizeof p, dev, ".state"); unlink(p); }
}
/* the record of DEV; its lock tried: *live 1 when its keeper is there */
static char *phone_rec(const char *dev, int *live)
{
	static char b[2048]; char p[PATH_MAX]; phone_path(p, sizeof p, dev, ""); *live = 0;
	int f = open(p, O_RDONLY | O_CLOEXEC | O_NOFOLLOW); if (f < 0) return NULL;
	ssize_t n = read(f, b, sizeof b - 1); b[n > 0 ? n : 0] = 0;
	if (flock(f, LOCK_EX | LOCK_NB)) *live = errno == EWOULDBLOCK;
	close(f); return b;
}
/* DEV closed: 0, or 5 when a file on it is open (not with now) */
static int phone_close(const char *dev, int now)
{
	int live; char *r = phone_rec(dev, &live); if (!r) return 0;
	char rec[2048], v[PATH_MAX], pid[16]; snprintf(rec, sizeof rec, "%s", r);
	if (!live) { phone_clean(dev, rec, 0); return 0; }
	if (!now && phone_field(rec, "path", v, sizeof v) && umount2(v, UMOUNT_NOFOLLOW) && errno == EBUSY) { fprintf(stderr, "a file on the phone is still open\n"); return 5; }
	/* (the keeper told: it ends the program, and cleans up; this waits until its lock is free) */
	if (phone_field(rec, "pid", pid, sizeof pid) && atoi(pid) > 1) kill(atoi(pid), SIGTERM);
	for (int i = 0; i < 100; i++) { if (!phone_rec(dev, &live) || !live) return 0; usleep(80000); }
	if (atoi(pid) > 1) kill(atoi(pid), SIGKILL);
	usleep(100000); phone_clean(dev, rec, 0); return 0;
}
/* every phone closed that was not opened for this sign-in (all: every one) */
static void phone_close_old(int all)
{
	char d[PATH_MAX], m[100], id[80], was[100]; snprintf(d, sizeof d, "%s/phones", RUNDIR); phone_mark(m, sizeof m, id, sizeof id);
	DIR *h = opendir(d); struct dirent *e; char v[32][8]; int n = 0;
	while (h && n < 32 && (e = readdir(h))) if (ph_dev_ok(e->d_name)) memcpy(v[n++], e->d_name, 8);
	if (h) closedir(h);
	for (int i = 0; i < n; i++) { int live; char *r = phone_rec(v[i], &live); if (!r) continue;
		if (all || !live || !*m || !phone_field(r, "sess", was, sizeof was) || strcmp(was, m)) phone_close(v[i], 1); }
}

/* a file without a name in the folder HD */
static int phone_spool(int hd)
{
	int f = openat(hd, ".", O_TMPFILE | O_RDWR | O_CLOEXEC, 0600); if (f >= 0) return f;
	for (int i = 0; i < 8; i++) {   /* (a file system without O_TMPFILE: made, and its name taken away at once) */
		unsigned long long x = 0; char n[48]; if (syscall(SYS_getrandom, &x, sizeof x, 0) != (long)sizeof x) return -1;
		snprintf(n, sizeof n, ".phone-%016llx", x);
		if ((f = openat(hd, n, O_RDWR | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600)) >= 0) { unlinkat(hd, n, 0); return f; }
		if (errno != EEXIST) return -1;
	}
	return -1;
}
static volatile sig_atomic_t phone_stop;
static void phone_term(int s) { (void)s; phone_stop = 1; }
/* the keeper: until the program ends, the device is gone or it is told to stop */
static void phone_keep(const char *dev, const char *name, const char *rec, int sk, int hd, pid_t c, int fl)
{
	struct sigaction sa; memset(&sa, 0, sizeof sa); sa.sa_handler = phone_term; sigaction(SIGTERM, &sa, NULL); sigaction(SIGINT, &sa, NULL); signal(SIGHUP, SIG_IGN); signal(SIGPIPE, SIG_IGN);
	char dir[PATH_MAX], st[PATH_MAX], was[4096] = ""; snprintf(dir, sizeof dir, "%s/bus/usb/%.3s/%.3s", DEVDIR, dev, dev + 4); phone_path(st, sizeof st, dev, ".state");
	int in = inotify_init1(IN_CLOEXEC | IN_NONBLOCK); dir[strlen(dir) - 4] = 0; if (in >= 0) inotify_add_watch(in, dir, IN_DELETE); dir[strlen(dir)] = '/';
	struct stat ds; int ws = 0, done = 0, told = 0, failed = 0, spools = 0, beats = 0; time_t sec = 0;
	while (!done) {
		struct pollfd pf[2] = { { sk, POLLIN, 0 }, { in, POLLIN, 0 } };
		poll(pf, 2, told ? 100 : 1000);
		if (pf[1].revents) { char b[4096]; if (read(in, b, sizeof b) < 0) {} }
		if (waitpid(c, &ws, WNOHANG) == c) { done = 1; }
		if (!told && (phone_stop || stat(dir, &ds))) { told = 1; kill(c, SIGTERM); }   /* (closed, or unplugged) */
		if (told && ++beats > 60) kill(c, SIGKILL);   /* (6 s to let go of the device as it should be) */
		for (;;) {
			char b[4096]; int fd, nf; pf[0].revents = 0; if (poll(pf, 1, 0) < 1 || !(pf[0].revents & POLLIN)) break;
			ssize_t n = rr_recv(sk, b, sizeof b - 1, &fd, &nf, 0); if (n <= 0) break;
			b[n] = 0;
			if (b[0] == 'S' && n == 1) {
				if (time(NULL) != sec) { sec = time(NULL); spools = 0; }
				int f = ++spools > PHONE_SPOOLS || told ? -1 : phone_spool(hd);
				if (f >= 0) { rr_send(sk, "F", 1, &f, 1); close(f); } else rr_send(sk, "N", 1, NULL, 0);
			} else if (b[0] == 'J' && b[1] == '{' && b[n - 1] == '}' && strlen(b) == (size_t)n) {
				int ok = 1; for (ssize_t i = 1; i < n; i++) if ((unsigned char)b[i] < 0x20 || b[i] == 0x7f) ok = 0;
				if (ok && strcmp(b, was)) { snprintf(was, sizeof was, "%s", b); phone_write(st, b + 1, (size_t)n - 1); phone_event("state", dev); if (strstr(b, "\"state\":\"failed\"")) failed = 1; }
			}
		}
	}
	int gone = stat(dir, &ds) != 0;
	if (!failed && !told && !(WIFEXITED(ws) && !WEXITSTATUS(ws))) {
		static const char W[] = "{\"state\":\"failed\",\"why\":\"the program that talks to the phone stopped: open the phone again\"}";
		failed = 1; phone_write(st, W, sizeof W - 1); rr_health("hardware", "%.80s: the program that talks to it stopped (%s %d)", name, WIFSIGNALED(ws) ? "signal" : "status", WIFSIGNALED(ws) ? WTERMSIG(ws) : WEXITSTATUS(ws));
	}
	phone_clean(dev, rec, failed && !gone); phone_event(gone ? "remove" : "close", dev); close(fl);
}

static int phone_open(const char *dev)
{
	char p[PATH_MAX], mark[100], id[80], usb[PATH_MAX]; struct ph_dev d; struct stat st;
	if (!ph_dev_ok(dev)) return refuse("a phone's number that is not one", dev);
	snprintf(p, sizeof p, "%s/usbhold/locked", RUNDIR); if (!access(p, F_OK)) { fprintf(stderr, "the screen is locked\n"); return 4; }
	phone_mark(mark, sizeof mark, id, sizeof id);
	if (!*mark || (strcmp(id, "guest") && !acct_ok(id))) return refuse("a phone with nobody signed in", dev);
	uid_t u = RR_DESK_UID; char home[PATH_MAX]; snprintf(home, sizeof home, "%s", HOME);
	if (strcmp(id, "guest")) {
		int ret = 0; unsigned au = acct_uid(id, &ret); if (ret && !au) return refuse("a phone for a removed account", id);
		if (au) u = au;
		snprintf(home, sizeof home, "%s/%s", HOMEROOT, id);
	}
	snprintf(usb, sizeof usb, "%s/bus/usb/devices", SYSFS);
	if (!ph_find(usb, PHONE_IDS, dev, &d)) { gone("a phone or camera that is not plugged in"); return 3; }
	snprintf(p, sizeof p, "%s/phones", RUNDIR); mkdir(p, 0755); if (lstat(p, &st) || !S_ISDIR(st.st_mode)) return 1;
	/* one at a time; open already for this sign-in: done */
	snprintf(p, sizeof p, "%s/phones/.lock", RUNDIR); int lk = open(p, O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0600); if (lk < 0 || flock(lk, LOCK_EX)) return 1;
	int live; char *r = phone_rec(dev, &live), was[100];
	if (r && live) { if (phone_field(r, "sess", was, sizeof was) && !strcmp(was, mark)) return 0; phone_close(dev, 1); }
	else if (r) phone_clean(dev, r, 0);
	{ int k = 0; snprintf(p, sizeof p, "%s/phones", RUNDIR); DIR *h = opendir(p); struct dirent *e; while (h && (e = readdir(h))) k += ph_dev_ok(e->d_name); if (h) closedir(h);
	  if (k >= PHONE_OPENMAX) { fprintf(stderr, "too many phones are open: close one first\n"); return 5; } }

	int hd = open(home, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (hd < 0) { fprintf(stderr, "the account's folder: %s\n", strerror(errno)); return 1; }
	/* the device's node, given to the phones' user */
	snprintf(p, sizeof p, "%s/bus/usb/%.3s/%.3s", DEVDIR, dev, dev + 4);
	int nd = open(p, O_PATH | O_NOFOLLOW | O_CLOEXEC); if (nd < 0 || fstat(nd, &st) || !phone_node_ok(&st)) return refuse("a device file that is not a USB device's", dev);
	uid_t nodeuid = st.st_uid == PHONE_UID ? 0 : st.st_uid;
	if (fchownat(nd, "", PHONE_UID, (gid_t)-1, AT_EMPTY_PATH) || ((st.st_mode & 0600) != 0600 && chmod(p, (st.st_mode & 0777) | 0600))) { fprintf(stderr, "the device could not be given to its program: %s\n", strerror(errno)); return 1; }
	close(nd);
	/* its folder */
	char fo[60], mnt[PATH_MAX]; ph_folder(d.name, fo, sizeof fo); int made = -1;
	for (int i = 1; i < 10 && made; i++) { if (i == 1) snprintf(mnt, sizeof mnt, "%s/%s", MEDIA, fo); else snprintf(mnt, sizeof mnt, "%s/%s-%d", MEDIA, fo, i);
		made = mkdir(mnt, 0700); if (made && errno != EEXIST) break; if (made && !rmdir(mnt)) made = mkdir(mnt, 0700); }
	char rec[2048]; int rn = snprintf(rec, sizeof rec, "{\"dev\":\"%s\",\"how\":\"%s\",\"uid\":%u,\"sess\":\"%s\",\"path\":\"%s\",\"nodeuid\":%u,\"pid\":%d}\n", dev, d.kind == PH_MTP ? "mtp" : "ptp", (unsigned)u, mark, mnt, (unsigned)nodeuid, 0);
	if (made) { fprintf(stderr, "no folder for it: %s\n", strerror(errno)); mnt[0] = 0; phone_clean(dev, rec, 0); return 1; }
	int ff = open(rr_env("RR_TEST_FUSE", "/dev/fuse"), O_RDWR | O_CLOEXEC); char opt[120]; snprintf(opt, sizeof opt, "fd=%d,rootmode=40000,user_id=%u,group_id=%u", ff, (unsigned)u, (unsigned)u);
	if (ff < 0 || mount("rudolf-phone", mnt, "fuse.rudolf-phone", MS_NOSUID | MS_NODEV | MS_NOEXEC | MS_NOATIME, opt)) { fprintf(stderr, "its folder could not be mounted: %s\n", strerror(errno)); if (ff >= 0) close(ff); phone_clean(dev, rec, 0); return 1; }

	int sv[2], ready[2]; if (socketpair(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0, sv) || pipe2(ready, O_CLOEXEC)) { phone_clean(dev, rec, 0); return 1; }
	pid_t k = fork();
	if (k < 0) { phone_clean(dev, rec, 0); return 1; }
	if (k) {   /* (the answer once the keeper has its record; what the phone says comes after, in its state) */
		close(ready[1]); char b; ssize_t n; do n = read(ready[0], &b, 1); while (n < 0 && errno == EINTR);
		if (n != 1) { phone_clean(dev, rec, 0); fprintf(stderr, "the phone's program could not be started\n"); return 1; }
		rr_health("hardware", "%.80s (USB %s) opened for the account signed in", d.name, d.id); phone_event("open", dev); return 0;
	}
	/* the keeper: nothing of the caller's kept (its answer goes on without it) */
	setsid(); int nul = open("/dev/null", O_RDWR | O_CLOEXEC); for (int i = 0; i < 3; i++) dup2(nul, i);
	close(lk); close(ready[0]);
	pid_t c = fork();
	if (!c) {
		if (dup2(ff, 13) != 13 || dup2(sv[1], 14) != 14 || dup2(13, 3) != 3 || dup2(14, 4) != 4) _exit(1);
		for (int f = 5; f < 1024; f++) close(f);
		uid_t pu = PHONE_UID;
		if (setgroups(0, NULL) || setresgid(pu, pu, pu) || setresuid(pu, pu, pu) || getuid() != pu || (pu && (!setuid(0) || !seteuid(0)))) _exit(1);
		if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) || chdir("/")) _exit(1);
		char bus[4], num[4]; snprintf(bus, sizeof bus, "%.3s", dev); snprintf(num, sizeof num, "%.3s", dev + 4);
		char *av[] = { "rudolf-phonefs", d.kind == PH_MTP ? "mtp" : "ptp", bus, num, NULL }, *env[8] = { NULL };
#ifdef RR_TEST
		static const char *const E[] = { "RUDOLF_PHONEFS_PORT", "RUDOLF_PHONEFS_DIR", "LD_LIBRARY_PATH", "PHONEFS_STUB", NULL }; static char ev[4][600]; int en = 0;
		for (int i = 0; E[i]; i++) if (*rr_env(E[i], "")) { snprintf(ev[en], sizeof ev[en], "%s=%s", E[i], rr_env(E[i], "")); env[en] = ev[en]; en++; }
#endif
		execve(PHONEFS, av, env); _exit(127);
	}
	close(sv[1]); close(ff); if (c < 0) _exit(1);
	snprintf(rec + rn - 4, sizeof rec - (size_t)rn + 4, ":%d}\n", (int)getpid());
	char rp[PATH_MAX], sp[PATH_MAX], ow[60]; phone_path(rp, sizeof rp, dev, ""); phone_path(sp, sizeof sp, dev, ".state"); unlink(sp);
	int fl = phone_write(rp, rec, strlen(rec)) ? -1 : open(rp, O_RDONLY | O_CLOEXEC);
	int on = snprintf(ow, sizeof ow, "O %u %u", (unsigned)u, (unsigned)u);
	if (fl < 0 || flock(fl, LOCK_EX | LOCK_NB) || rr_send(sv[0], ow, (size_t)on, NULL, 0)) { kill(c, SIGKILL); waitpid(c, NULL, 0); _exit(1); }
	if (write(ready[1], "k", 1) < 0) {} close(ready[1]);
	phone_keep(dev, d.name, rec, sv[0], hd, c, fl); _exit(0);
}
