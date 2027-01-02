/* (included by rudolf-display.c, not built on its own: hence .inc) ------------ not as root
 * 1.6.5 (docs/plan-1.6.5.md Part 8, item 1). Any app's window can be read by this program, and a mistake in how it reads one was a
 * way to root. Now "rudolf-display --user ..." is started by root (the session) and, before it opens the display or a device, is the
 * user rdisplay (960) for good: its own group alone, no capability and none to be had (the bounding set empty), no new privileges,
 * nothing open, nothing of the session's environment. It is one process, as before: what a key or a frame passes through is the same.
 * Behind that, what a user could still do is taken away too, once it is running: rudolf-display-fence.inc.
 *
 * What it needs is given by root just before (give_*): the input devices (the group rdisplay's; a controller, which the accounts may
 * read too, is rdisplay's as its owner), a backlight's bl_power, the list of the apps that hold the screen on, and on the software
 * display alone the framebuffer, Xvfb's picture and the text console switched off. A device plugged in later is given by udev's rule
 * (90-rudolf.rules; mdev.conf). Not the groups "input" and "video": every account's programs are in those.
 *
 * What it writes is in a folder of its own (rudolf-dispfile.h), new each time: whatever an earlier one left there, or was made to
 * leave there, is gone, and so is every process of that user. What it asks of root is a number of rudolfd (rudolfd-keys.inc).
 *
 * If this cannot be done: exit status 3 before anything is drawn, or no "ready" in the folder; the session then has its way out (see
 * disp_start and disp_settle there). */

/* ---- root's part, before */
static gid_t disp_gid = DISP_UID;
/* the input devices there are now: given to rdisplay as udev's rule gives one that comes */
static void give_devices(void)
{
	/* (a computer with no input device yet: the folder is made now, so that the fence can name it; the kernel uses it as it is) */
	if (mkdir("/dev/input", 0755)) {}
	DIR *d = opendir("/dev/input"); struct dirent *e;
	while (d && (e = readdir(d))) {
		if (strncmp(e->d_name, "event", 5)) continue;
		char p[300]; struct stat st; snprintf(p, sizeof p, "/dev/input/%s", e->d_name);
		if (lstat(p, &st) || !S_ISCHR(st.st_mode)) continue;
		if (st.st_gid == 1000) { if (st.st_uid != DISP_UID && chown(p, DISP_UID, 1000)) {} }   /* (a controller: joyperm's group, the accounts') */
		else if (st.st_gid != disp_gid || (st.st_mode & 0777) != 0640) { if (chown(p, 0, disp_gid) || chmod(p, 0640)) {} }
	}
	if (d) closedir(d);
	d = opendir("/sys/class/backlight");
	while (d && (e = readdir(d))) {
		if (e->d_name[0] == '.') continue;
		char p[300]; snprintf(p, sizeof p, "/sys/class/backlight/%s/bl_power", e->d_name); if (chown(p, 0, disp_gid) || chmod(p, 0664)) {}
	}
	if (d) closedir(d);
	/* (anyone may add there and only root listed it: and this program, whose question it answers) */
	if (chown(DISP_RUN "/inhibit", 0, disp_gid) || chmod(DISP_RUN "/inhibit", 01773)) {}
}
/* the screen's own memory: the software display's while it is used, else root's alone as udev made it */
static void give_screen(int soft)
{
	if (chown("/dev/fb0", 0, soft ? disp_gid : 0) || chmod("/dev/fb0", soft ? 0660 : 0600)) {}
	if (chown("/run/xvfb", 0, soft ? disp_gid : 0) || chmod("/run/xvfb", soft ? 0710 : 0700)) {}
}
/* ---- the graphics cards' own nodes (/dev/dri/card*; the render nodes, renderD*, are everybody's and show nobody's screen).
 * Whoever opens a card while nobody drives its screens drives them (the kernel's "DRM master"), whoever they are. Xorg does while it runs, so
 * only while it runs are the nodes open to all, as before 1.6.5; the software display drives no card, so there they are root's alone.
 * --cards open     Xorg drives the card: everybody's (CARDS_OPEN tells udev's rule the same, for a card or a monitor that comes)
 * --cards closed   root's alone. What is open already stays open, but cannot begin to drive a card
 * --cards free     closed, and Xorg ended by itself: its programs have gone with it, and what still has a card open is ended. It may have driven it
 *                  in between, and one that did may do so again later, which nothing in the kernel shows. Exit status 0; 4 a program was driving a
 *                  card and is gone; 1 one still is */
#define CARDS_OPEN DISP_RUN "/cards-open"
#define CARDS_XORG DISP_RUN "/cards-xorg"   /* (Xorg is starting as its own user, which has the cards until they are open: rudolf-display-xuser.inc; udev's rule keeps to it) */
#define XORG_UID 962
#ifndef CARD_DIR
#define CARD_DIR "/dev/dri"
#endif
typedef struct { char p[64]; dev_t rdev, dev; ino_t ino; } card_t;
static int cards(card_t *c, int max)
{
	DIR *d = opendir(CARD_DIR); struct dirent *e; int n = 0;
	while (d && n < max && (e = readdir(d))) {
		struct stat st; if (strncmp(e->d_name, "card", 4) || !e->d_name[4] || strlen(e->d_name) > 12 || e->d_name[4 + strspn(e->d_name + 4, "0123456789")]) continue;
		snprintf(c[n].p, sizeof c[n].p, "%s/%.12s", CARD_DIR, e->d_name); if (lstat(c[n].p, &st) || !S_ISCHR(st.st_mode)) continue;
		c[n].rdev = st.st_rdev; c[n].dev = st.st_dev; c[n++].ino = st.st_ino;
	}
	if (d) closedir(d);
	return n;
}
/* does somebody else drive this card? (With nobody driving it, opening it made it ours, and closing it gives it back) */
static int card_taken(const card_t *c)
{
	int f = open(c->p, O_RDWR | O_CLOEXEC | O_NONBLOCK | O_NOCTTY); if (f < 0) return 0;
	int t = ioctl(f, _IO('d', 0x1e), 0) && errno == EBUSY;   /* DRM_IOCTL_SET_MASTER */
	close(f); return t;
}
/* has this process the card open, in any of its threads (one can have a table of its own), or a piece of its memory mapped (which keeps it
   open after it was closed)? */
static int has_card(const char *pid, const card_t *c)
{
	char p[900], l[600]; struct stat st; int y = 0; snprintf(p, sizeof p, "/proc/%s/task", pid); DIR *t = opendir(p), *d; struct dirent *e, *g;
	while (t && !y && (g = readdir(t))) {
		if (!isdigit((unsigned char)g->d_name[0])) continue;
		snprintf(p, sizeof p, "/proc/%s/task/%s/fd", pid, g->d_name); d = opendir(p);
		while (d && !y && (e = readdir(d))) { snprintf(p, sizeof p, "/proc/%s/task/%s/fd/%s", pid, g->d_name, e->d_name); y = !stat(p, &st) && S_ISCHR(st.st_mode) && st.st_rdev == c->rdev; }
		if (d) closedir(d);
	}
	if (t) closedir(t);
	snprintf(p, sizeof p, "/proc/%s/maps", pid); FILE *f = y ? NULL : fopen(p, "r");
	while (f && !y && fgets(l, sizeof l, f)) { unsigned ma, mi; unsigned long long in; y = sscanf(l, "%*s %*s %*s %x:%x %llu", &ma, &mi, &in) == 3 && in == c->ino && makedev(ma, mi) == c->dev; }
	if (f) fclose(f);
	return y;
}
/* the programs that have it ended, root's aside (Xorg on its way out); "all": every program of the accounts' own users (one can keep a file
   open where no process shows it: sent to a socket nobody reads). How many */
static int end_holders(const card_t *c, int all)
{
	DIR *d = opendir("/proc"); struct dirent *e; int n = 0;
	while (d && (e = readdir(d))) {
		char p[300], l[200]; unsigned u = 0; int dead = 0; if (!isdigit((unsigned char)e->d_name[0])) continue;
		snprintf(p, sizeof p, "/proc/%s/status", e->d_name); FILE *s = fopen(p, "r"); if (!s) continue;
		while (fgets(l, sizeof l, s)) { if (!strncmp(l, "State:\tZ", 8)) dead = 1; if (sscanf(l, "Uid: %u", &u) == 1) break; }
		fclose(s); if (dead || !u) continue;
		if (!(all && u >= 1001 && u <= 59999) && !has_card(e->d_name, c)) continue;   /* (rudolfd-users.inc: AU_FIRST, AU_LAST) */
		if (!kill(atoi(e->d_name), SIGKILL)) { n++; fprintf(stderr, "rudolf-display: Xorg has ended, and process %s of the user %u %s %s: ended\n", e->d_name, u, all ? "may still have" : "still had", c->p); }
	}
	if (d) closedir(d);
	return n;
}
static int end_all(uid_t uid);
static int cards_cmd(const char *how)
{
	card_t c[16]; int n, rc = 0, open_ = !strcmp(how, "open"), free_ = !strcmp(how, "free");
	if (geteuid() || (!open_ && !free_ && strcmp(how, "closed"))) return 2;
	/* (the word first, for udev; then what is there) */
	if (open_) { int f = open(CARDS_OPEN, O_WRONLY | O_CREAT | O_NOFOLLOW | O_CLOEXEC, 0644); if (f >= 0) close(f); } else unlink(CARDS_OPEN);
	unlink(CARDS_XORG);
	/* (the X server as its own user has gone: what is left of it is on its way out, never a program that took the card) */
	if (free_) end_all(XORG_UID);
	n = cards(c, 16);
	for (int i = 0; i < n; i++) if (chown(c[i].p, 0, open_ ? 44 : 0) || chmod(c[i].p, open_ ? 0666 : 0600)) { fprintf(stderr, "rudolf-display: %s: %s\n", c[i].p, strerror(errno)); if (!free_) rc = 1; }
	int was[16], who = 0; for (int i = 0; free_ && i < n; i++) was[i] = card_taken(&c[i]);   /* (each looked at before anybody is ended: one program can have several) */
	for (int i = 0; free_ && i < n; i++) {
		int t = 1;   /* (up to 5 s: Xorg may be ending still; what holds it in no process's sight is looked for after 2) */
		for (int k = 0; k < 100; k++) { int left = end_holders(&c[i], t && k >= 40); if (left && was[i]) who = 1; t = card_taken(&c[i]); if (!t && !left) break; usleep(50000); }
		if (t) { fprintf(stderr, "rudolf-display: %s is still driven by another program\n", c[i].p); rc = 1; }
	}
	if (who && !rc) rc = 4;
	return rc;
}
/* the text console: 0 kept from drawing over the software display and from reading its keys; 1 as it was */
static void console(int text)
{
	int f = open("/dev/tty1", O_RDWR | O_NOCTTY | O_CLOEXEC); if (f < 0) return;
	if (text) { ioctl(f, KDSKBMODE, K_UNICODE); ioctl(f, KDSETMODE, KD_TEXT); } else { ioctl(f, KDSETMODE, KD_GRAPHICS); ioctl(f, KDSKBMODE, K_OFF); }
	close(f);
}
/* is any process of this user left (a finished one not yet collected aside)? With "end", root ends each */
static int any_left(uid_t uid, int end)
{
	DIR *d = opendir("/proc"); struct dirent *e; int left = 0;
	while (d && (e = readdir(d))) {
		if (!isdigit((unsigned char)e->d_name[0])) continue;
		char f[300], l[200]; unsigned u = 0; int dead = 0; snprintf(f, sizeof f, "/proc/%s/status", e->d_name);
		FILE *s = fopen(f, "r"); if (!s) continue;
		while (fgets(l, sizeof l, s)) { if (!strncmp(l, "State:\tZ", 8) || !strncmp(l, "State:\tX", 8)) dead = 1; if (sscanf(l, "Uid: %u", &u) == 1) break; }
		fclose(s); if (u == uid && !dead) { left = 1; if (end) kill(atoi(e->d_name), SIGKILL); }
	}
	if (d) closedir(d);
	return left;
}
/* every process of this user ended, so nobody is left who could change the folder while root makes it: 0, or -1 when one would not end in a
   second. The first try ends all at once, as that user; one of them could end that helper first (the same user may), so what the helper says
   is never taken for the answer: root looks, and ends what is left itself */
static int end_all(uid_t uid)
{
	for (int i = 0; i < 200; i++) {
		pid_t p = fork();
		if (p == 0) { if (setgroups(0, NULL) || setresgid(uid, uid, uid) || setresuid(uid, uid, uid)) _exit(1); kill(-1, SIGKILL); _exit(0); }
		if (p > 0) { int st; while (waitpid(p, &st, 0) < 0 && errno == EINTR) {} }
		if (!any_left(uid, 1)) return 0;
		usleep(5000);
	}
	return any_left(uid, 0) ? -1 : 0;
}
static int rm_one(const char *p, const struct stat *s, int t, struct FTW *f) { (void)s; (void)t; (void)f; return remove(p); }
/* the folder, new, with what a start carries on from (what was shown, the last input); and the names before 1.6.5 as links into it,
   for one release: for what is run by hand and the tests. Rudolf OS's own programs do not follow them */
static int folder_make(uid_t uid, gid_t gid, int alone)
{
	static const char *const KEEP[] = { "wm", "wm-seen", "input-ms" };
	static const char *const OLD[] = { "inputs", "input-ms", "lid-switch", "screen-off", "monitors", "windows", "winprog", "wm", "wmask", "desktop-window-gone" };
	char *kept[3], was[64]; struct stat st;
	for (int i = 0; i < 3; i++) kept[i] = disp_slurp(KEEP[i]);
	snprintf(was, sizeof was, DISP_RUN "/.display-%d", (int)getpid());
	if (!lstat(DISP_DIR, &st) && rename(DISP_DIR, was)) return -1;
	int bad = mkdir(DISP_DIR, 0755) || chown(DISP_DIR, uid, gid) || chmod(DISP_DIR, 0755);
	for (int i = 0; i < 3; i++) if (kept[i]) {
		char p[128]; snprintf(p, sizeof p, "%s/%s", DISP_DIR, KEEP[i]); int f = open(p, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644);
		if (f >= 0) { if (write(f, kept[i], strlen(kept[i])) < 0 || fchown(f, uid, gid)) {} close(f); }
		free(kept[i]);
	}
	/* (only when none of that user's processes is left: one could put a link in place of a folder there while root goes through it) */
	if (alone) nftw(was, rm_one, 16, FTW_DEPTH | FTW_PHYS);
	for (size_t i = 0; i < sizeof OLD / sizeof *OLD; i++) {
		char p[128], t[128], to[64]; snprintf(p, sizeof p, DISP_RUN "/%s", OLD[i]); snprintf(t, sizeof t, DISP_RUN "/.%s.link", OLD[i]); snprintf(to, sizeof to, "display/%s", OLD[i]);
		if (!lstat(p, &st)) { if (S_ISDIR(st.st_mode)) continue;
			if (S_ISREG(st.st_mode) && !strcmp(OLD[i], "wm")) { char n[128]; snprintf(n, sizeof n, "%s/wm", DISP_DIR); if (rename(p, n) || lchown(n, uid, gid)) {} } }
		unlink(t); if (!symlink(to, t) && rename(t, p)) unlink(t);
	}
	return bad ? -1 : 0;
}
/* root becomes rdisplay: 0, or -1 with why on standard error (then nothing more is done as anybody) */
static int no_way(const char *w) { fprintf(stderr, "rudolf-display: cannot run as %s: %s (%s)\n", DISP_USER, w, strerror(errno)); return -1; }
static int become_user(int input_only)
{
	errno = 0; struct passwd *pw = getpwnam(DISP_USER);
	if (geteuid()) return no_way("not started by root");
	if (!pw || pw->pw_uid != DISP_UID || pw->pw_gid != DISP_UID) return no_way("this system has no such user");
	disp_gid = pw->pw_gid;
	int alone = !end_all(DISP_UID); if (!alone) fprintf(stderr, "rudolf-display: an earlier process of %s would not end: its folder is put aside, not removed\n", DISP_USER);
	if (folder_make(DISP_UID, disp_gid, alone)) return no_way("no folder");
	give_devices(); give_screen(!input_only); if (!input_only) console(0);
	fence_mode = cf_mode_read("on", FENCE_SWITCH);
	/* nothing open, nothing of the session's environment but the display's name and how often it is drawn */
	const char *d = getenv("DISPLAY"), *f = getenv("RUDOLF_FPS"); char dv[64], fv[16]; snprintf(dv, sizeof dv, "%s", d ? d : ":0"); snprintf(fv, sizeof fv, "%s", f ? f : "");
	clearenv(); setenv("DISPLAY", dv, 1); if (*fv) setenv("RUDOLF_FPS", fv, 1);
	umask(022); if (chdir("/")) return no_way("/");
	setsid();
	struct rlimit fs = { 4 << 20, 4 << 20 }, no = { 0, 0 }; signal(SIGXFSZ, SIG_IGN);   /* (its files are small: a folder in memory is not to be filled by one) */
	if (setrlimit(RLIMIT_FSIZE, &fs) || setrlimit(RLIMIT_CORE, &no)) return no_way("limits");
	if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0)) return no_way("no new privileges");
	prctl(PR_CAP_AMBIENT, PR_CAP_AMBIENT_CLEAR_ALL, 0, 0, 0);
	for (int c = 0; prctl(PR_CAPBSET_READ, c, 0, 0, 0) >= 0; c++) if (prctl(PR_CAPBSET_DROP, c, 0, 0, 0)) return no_way("the bounding set");
	if (setgroups(0, NULL) || setresgid(disp_gid, disp_gid, disp_gid) || setresuid(DISP_UID, DISP_UID, DISP_UID)) return no_way("the user");
	struct __user_cap_header_struct h = { _LINUX_CAPABILITY_VERSION_3, 0 }; struct __user_cap_data_struct c[2]; memset(c, 0, sizeof c);
	if (syscall(SYS_capset, &h, c) || syscall(SYS_capget, &h, c) || c[0].effective || c[1].effective || c[0].permitted || c[1].permitted || c[0].inheritable || c[1].inheritable) return no_way("capabilities");
	if (!setuid(0) || !seteuid(0) || geteuid() != DISP_UID || getuid() != DISP_UID || getegid() != disp_gid) { errno = 0; return no_way("root could be had back"); }
	prctl(PR_SET_DUMPABLE, 0, 0, 0, 0);
	/* its words into a log of its own: the session's is root's, and the session acts on what it reads there */
	int nul = open("/dev/null", O_RDWR), lg = open(DISP_DIR "/log", O_WRONLY | O_CREAT | O_APPEND | O_NOFOLLOW, 0644);
	if (nul < 0 || lg < 0 || dup2(nul, 0) < 0 || dup2(lg, 1) < 0 || dup2(lg, 2) < 0) return no_way("its log");
	if (syscall(SYS_close_range, 3u, ~0u, 0u)) for (int i = 3; i < 1024; i++) close(i);
	return 0;
}

/* ---- root's scripts read a file of it: --read NAME. Only what its own words can be is passed on for the two that are used as they are */
static int read_cmd(const char *name)
{
	char *t = disp_slurp(name); if (!t) return 1;
	if (!strcmp(name, "monitors")) { t[strcspn(t, "\n")] = 0; size_t n = strlen(t);
		if (n > 4000 || strncmp(t, "{\"key\":\"", 8) || t[n - 1] != '}' || t[strspn(t, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789{}[]\":,._+-")]) return 1; puts(t); }
	else if (!strcmp(name, "wm")) { t[strcspn(t, " \n")] = 0; if (strcmp(t, "win") && strcmp(t, "game") && strcmp(t, "web")) strcpy(t, *t ? "desktop" : ""); puts(t); }
	else fputs(t, stdout);
	return 0;
}

/* ---- this user's part: what root is asked for (DISP_KEYS), and what it says of its devices */
/* (as root, in the tests and the session's way out: run here in the background, as before 1.6.5: a double fork, so no child is left to reap) */
static void runbg(const char *script, const char *a, const char *b)
{
	pid_t p = fork();
	if (p == 0) {
		char s[64]; snprintf(s, sizeof s, "/usr/lib/rudolf/%s", script);
		if (fork() == 0) { setsid(); execl("/bin/sh", "sh", s, a, b, (char *)NULL); _exit(127); }
		_exit(0);
	}
	if (p > 0) waitpid(p, NULL, 0);
}
static long long ask_until[DK_N], ask_at;   /* (asked again until then: rudolfd starts at the same time as the display) */
static int ask_send(int k)   /* (k 0: only the socket, made before the fence, which lets none be made) */
{
	static int s = -1; if (s < 0) s = socket(AF_UNIX, SOCK_DGRAM | SOCK_NONBLOCK | SOCK_CLOEXEC, 0);
	if (!k) return s;
	struct sockaddr_un a = { .sun_family = AF_UNIX }; snprintf(a.sun_path, sizeof a.sun_path, "%s", DISP_ASK); unsigned char b = (unsigned char)k;
	return s >= 0 && sendto(s, &b, 1, MSG_DONTWAIT | MSG_NOSIGNAL, (struct sockaddr *)&a, sizeof a) == 1 ? 0 : -1;
}
static void ask(int k)
{
	if (geteuid() == 0) {
		runbg(DISP_KEYS[k].script, DISP_KEYS[k].a, DISP_KEYS[k].b);
		if (k == DK_TASKMGR) { int f = open(DISP_RUN "/events", O_WRONLY | O_APPEND | O_CREAT | O_CLOEXEC, 0644); if (f >= 0) { dprintf(f, "taskmgr\n"); close(f); } }
		return;
	}
	if (ask_send(k)) ask_until[k] = now_ms() + 10000; else ask_until[k] = 0;
}
static void ask_again(long long t)
{
	if (t - ask_at < 200) return;
	ask_at = t;
	for (int k = 1; k < DK_N; k++) if (ask_until[k]) {
		if (!ask_send(k)) ask_until[k] = 0;
		else if (t > ask_until[k]) { ask_until[k] = 0; fprintf(stderr, "rudolf-display: %s %s: nobody answered\n", DISP_KEYS[k].script, DISP_KEYS[k].a); }
	}
}
/* after each look at the devices: no of them (names) may not be opened. One that has just come may not have its owner yet: looked at again
   at once for a moment. "ready" (the first look found nothing it may not open) and "denied" are for the session */
static long long scan_soon;
static void devices_seen(int no, const char *names)
{
	static long long since; static int said, told; long long t = now_ms();
	scan_soon = 0; if (geteuid() == 0) return;
	if (!no) {
		since = 0; if (told) { told = 0; unlink(DISP_DIR "/denied"); }
		if (!said) { DIR *d = opendir(DISP_RUN "/inhibit"); if (d || errno == ENOENT) {} else fprintf(stderr, "rudolf-display: the apps that hold the screen on cannot be seen: the screen may turn off during a video\n");   /* (not worth root) */
			if (d) closedir(d); said = !dput("ready", "", 0); }
		return;
	}
	if (!since) since = t;
	if (t - since < 1500) scan_soon = t + 100;
	else if (!told) { told = !dput("denied", names, strlen(names)); fprintf(stderr, "rudolf-display: may not open %s", names); }
}
