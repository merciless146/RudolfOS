/* (included by rudolf-drives.c, after rudolf-drives-phone.inc, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md
 * Part 20, item 8): a cloud (WebDAV, Nextcloud) opened as a folder for the account signed in
 *
 *   drives cloud-open ID NAME          the cloud's address, the name and the password on standard input (a line each, never an argument),
 *                                      mounted at /media/cloud-NAME for the account signed in now
 *   drives cloud-close ID              closed, unless a file in it is still open (5)
 *   drives cloud-owner                 those opened for another sign-in closed (drive-owner does it too, and home-lock closes all)
 *
 * rudolfd checks which of the account's clouds it is and takes the password from its keyring; the account (whose sign-in it is, its
 * Linux user, its folder) is found here again, never taken from rudolfd. Refused: with nobody or Guest signed in (2). The address is
 * checked here too (https:// only; rudolf-davfs checks it whole).
 * cloud-open mounts a FUSE folder that the kernel shows to the account's user alone (no allow_other: not even root sees into it;
 * nosuid, nodev, noexec) and starts rudolf-davfs on it as davfs (957), with no capabilities, no groups and only its descriptors 3
 * (the folder) and 4 (a socket to the keeper). The keeper is this program, staying as root while the cloud is open, and does only
 * this: hands rudolf-davfs the folder's owner and the sign-in (then forgets the password), hands out files without a name in the
 * account's own folder (O_TMPFILE: encrypted as it is, gone when closed) for a file on its way, keeps the state rudolf-davfs tells
 * (RUN/clouds/ID.state, for rudolfd), and when it ends, however it ends (closed, the sign-in refused, the program stopped), unmounts
 * the folder and deletes the record.
 *
 * RUN/clouds/ID: the record, locked (flock) by its keeper while it lives, so a record whose keeper is gone is known. */
#define DAVFS rr_env("RR_TEST_DAVFS", "/usr/lib/rudolf/rudolf-davfs")
#define DAVFS_UID ((uid_t)atoi(rr_env("RR_TEST_DAVFS_UID", "957")))   /* (davfs: etc/passwd, iso/systools/addcloud.sh) */
#define CLOUD_OPENMAX 8

static int cloud_id_ok(const char *s) { if (!s || strlen(s) != 16) return 0; for (const char *c = s; *c; c++) if (!((*c >= '0' && *c <= '9') || (*c >= 'a' && *c <= 'f'))) return 0; return 1; }
/* a cloud's name, as File Explorer shows it: printable, at most 60 bytes, no "/" */
static int cloud_name_ok(const char *s)
{
	size_t n = s ? strlen(s) : 0; if (!n || n > 60) return 0;
	for (const unsigned char *c = (const unsigned char *)s; *c; c++) if (*c < 0x20 || *c == 0x7f || *c == '/' || *c == '\\') return 0;
	return 1;
}
static void cloud_path(char *o, size_t n, const char *id, const char *ext) { snprintf(o, n, "%s/clouds/%s%s", RUNDIR, id, ext); }
static void cloud_event(const char *a, const char *id)
{
	char p[PATH_MAX], l[100]; snprintf(p, sizeof p, "%s/events", RUNDIR); int k = snprintf(l, sizeof l, "cloud {\"a\":\"%s\",\"id\":\"%s\"}\n", a, id);
	int f = open(p, O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC | O_NOFOLLOW, 0644); if (f >= 0) { if (write(f, l, (size_t)k) < 0) {} close(f); }
}
/* what is left of a cloud: the folder unmounted (lazily: a program that still has a file open on it gets errors), the records deleted
   (a failure's kept, for File Explorer to say why) */
static void cloud_clean(const char *id, const char *rec, int keep)
{
	char v[PATH_MAX], p[PATH_MAX];
	if (phone_field(rec, "path", v, sizeof v) && !strncmp(v, MEDIA, strlen(MEDIA)) && strstr(v, "/cloud-")) { umount2(v, MNT_DETACH | UMOUNT_NOFOLLOW); if (rmdir(v)) {} }
	cloud_path(p, sizeof p, id, ""); unlink(p); if (!keep) { cloud_path(p, sizeof p, id, ".state"); unlink(p); }
}
static char *cloud_rec(const char *id, int *live)
{
	static char b[2048]; char p[PATH_MAX]; cloud_path(p, sizeof p, id, ""); *live = 0;
	int f = open(p, O_RDONLY | O_CLOEXEC | O_NOFOLLOW); if (f < 0) return NULL;
	ssize_t n = read(f, b, sizeof b - 1); b[n > 0 ? n : 0] = 0;
	if (flock(f, LOCK_EX | LOCK_NB)) *live = errno == EWOULDBLOCK;
	close(f); return b;
}
/* ID closed: 0, or 5 when a file in it is open (not with now) */
static int cloud_close(const char *id, int now)
{
	int live; char *r = cloud_rec(id, &live); if (!r) return 0;
	char rec[2048], v[PATH_MAX], pid[16]; snprintf(rec, sizeof rec, "%s", r);
	if (!live) { cloud_clean(id, rec, 0); return 0; }
	if (!now && phone_field(rec, "path", v, sizeof v) && umount2(v, UMOUNT_NOFOLLOW) && errno == EBUSY) { fprintf(stderr, "a file in the cloud's folder is still open\n"); return 5; }
	if (phone_field(rec, "pid", pid, sizeof pid) && atoi(pid) > 1) kill(atoi(pid), SIGTERM);
	for (int i = 0; i < 100; i++) { if (!cloud_rec(id, &live) || !live) return 0; usleep(80000); }
	if (atoi(pid) > 1) kill(atoi(pid), SIGKILL);
	usleep(100000); cloud_clean(id, rec, 0); return 0;
}
/* every cloud closed that was not opened for this sign-in (all: every one) */
static void cloud_close_old(int all)
{
	char d[PATH_MAX], m[100], id[80], was[100]; snprintf(d, sizeof d, "%s/clouds", RUNDIR); phone_mark(m, sizeof m, id, sizeof id);
	DIR *h = opendir(d); struct dirent *e; char v[32][17]; int n = 0;
	while (h && n < 32 && (e = readdir(h))) if (cloud_id_ok(e->d_name)) memcpy(v[n++], e->d_name, 17);
	if (h) closedir(h);
	for (int i = 0; i < n; i++) { int live; char *r = cloud_rec(v[i], &live); if (!r) continue;
		if (all || !live || !*m || !phone_field(r, "sess", was, sizeof was) || strcmp(was, m)) cloud_close(v[i], 1); }
}
static void cloud_keep(const char *id, const char *rec, int sk, int hd, pid_t c, int fl)
{
	struct sigaction sa; memset(&sa, 0, sizeof sa); sa.sa_handler = phone_term; sigaction(SIGTERM, &sa, NULL); sigaction(SIGINT, &sa, NULL); signal(SIGHUP, SIG_IGN); signal(SIGPIPE, SIG_IGN);
	char st[PATH_MAX], was[4096] = ""; cloud_path(st, sizeof st, id, ".state");
	int ws = 0, done = 0, told = 0, failed = 0, spools = 0, beats = 0; time_t sec = 0;
	while (!done) {
		struct pollfd pf[1] = { { sk, POLLIN, 0 } };
		poll(pf, 1, told ? 100 : 1000);
		if (waitpid(c, &ws, WNOHANG) == c) done = 1;
		if (!told && phone_stop) { told = 1; kill(c, SIGTERM); }
		if (told && ++beats > 60) kill(c, SIGKILL);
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
				if (ok && strcmp(b, was)) { snprintf(was, sizeof was, "%s", b); phone_write(st, b + 1, (size_t)n - 1); cloud_event("state", id); if (strstr(b, "\"state\":\"failed\"")) failed = 1; }
			}
		}
	}
	if (!failed && !told && !(WIFEXITED(ws) && !WEXITSTATUS(ws))) {
		static const char W[] = "{\"state\":\"failed\",\"why\":\"stopped\"}";
		failed = 1; phone_write(st, W, sizeof W - 1); rr_health("network", "a cloud's folder: the program that talks to it stopped (%s %d)", WIFSIGNALED(ws) ? "signal" : "status", WIFSIGNALED(ws) ? WTERMSIG(ws) : WEXITSTATUS(ws));
	}
	cloud_clean(id, rec, failed); cloud_event("close", id); close(fl);
}
/* a line of standard input, at most n-1 bytes (more: -1), its newline taken off */
static int cloud_line(char *o, size_t n)
{
	size_t k = 0; char c; int over = 0;
	for (;;) { ssize_t r = read(0, &c, 1); if (r < 0 && errno == EINTR) continue; if (r <= 0 || c == '\n') break; if (k + 1 < n) o[k++] = c; else over = 1; }
	o[k] = 0; if (k && o[k - 1] == '\r') o[--k] = 0;
	return over ? -1 : 0;
}
static int cloud_open(const char *id, const char *name)
{
	char p[PATH_MAX], mark[100], acct[80], url[1100], user[260], pass[1100]; struct stat st;
	if (!cloud_id_ok(id) || !cloud_name_ok(name)) return refuse("a cloud that is not one", id);
	int bad = cloud_line(url, sizeof url) || cloud_line(user, sizeof user) || cloud_line(pass, sizeof pass);
	if (bad || strncmp(url, "https://", 8) || !*user) { explicit_bzero(pass, sizeof pass); return refuse("a cloud's address that is not https://, or no name", id); }
	for (const unsigned char *c = (const unsigned char *)url; *c; c++) if (*c <= 0x20 || *c >= 0x7f) { explicit_bzero(pass, sizeof pass); return refuse("a cloud's address that is not one", id); }
	for (const unsigned char *c = (const unsigned char *)user; *c; c++) if (*c < 0x20 || *c == 0x7f) { explicit_bzero(pass, sizeof pass); return refuse("a cloud's name that is not one", id); }
	phone_mark(mark, sizeof mark, acct, sizeof acct);
	if (!*mark || !acct_ok(acct)) { explicit_bzero(pass, sizeof pass); return refuse("a cloud with no account signed in", id); }
	int ret = 0; unsigned au = acct_uid(acct, &ret); if (ret && !au) { explicit_bzero(pass, sizeof pass); return refuse("a cloud for a removed account", acct); }
	uid_t u = au ? au : RR_DESK_UID; char home[PATH_MAX]; snprintf(home, sizeof home, "%s/%s", HOMEROOT, acct);
	snprintf(p, sizeof p, "%s/clouds", RUNDIR); mkdir(p, 0755); if (lstat(p, &st) || !S_ISDIR(st.st_mode)) { explicit_bzero(pass, sizeof pass); return 1; }
	snprintf(p, sizeof p, "%s/clouds/.lock", RUNDIR); int lk = open(p, O_RDWR | O_CREAT | O_CLOEXEC | O_NOFOLLOW, 0600); if (lk < 0 || flock(lk, LOCK_EX)) { explicit_bzero(pass, sizeof pass); return 1; }
	int live; char *r = cloud_rec(id, &live), was[100];
	if (r && live) { if (phone_field(r, "sess", was, sizeof was) && !strcmp(was, mark)) { explicit_bzero(pass, sizeof pass); return 0; } cloud_close(id, 1); }
	else if (r) cloud_clean(id, r, 0);
	{ int k = 0; snprintf(p, sizeof p, "%s/clouds", RUNDIR); DIR *h = opendir(p); struct dirent *e; while (h && (e = readdir(h))) k += cloud_id_ok(e->d_name); if (h) closedir(h);
	  if (k >= CLOUD_OPENMAX) { explicit_bzero(pass, sizeof pass); fprintf(stderr, "too many clouds are open: close one first\n"); return 5; } }
	int hd = open(home, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (hd < 0) { explicit_bzero(pass, sizeof pass); fprintf(stderr, "the account's folder: %s\n", strerror(errno)); return 1; }
	/* its folder: cloud-NAME, in letters, digits and "-" */
	char fo[60]; ph_folder(name, fo, sizeof fo); memcpy(fo, "cloud", 5);
	char mnt[PATH_MAX]; int made = -1;
	for (int i = 1; i < 10 && made; i++) { if (i == 1) snprintf(mnt, sizeof mnt, "%s/%s", MEDIA, fo); else snprintf(mnt, sizeof mnt, "%s/%s-%d", MEDIA, fo, i);
		made = mkdir(mnt, 0700); if (made && errno != EEXIST) break; if (made && !rmdir(mnt)) made = mkdir(mnt, 0700); }
	char rec[2048]; int rn = snprintf(rec, sizeof rec, "{\"id\":\"%s\",\"uid\":%u,\"sess\":\"%s\",\"path\":\"%s\",\"pid\":%d}\n", id, (unsigned)u, mark, mnt, 0);
	if (made) { explicit_bzero(pass, sizeof pass); fprintf(stderr, "no folder for it: %s\n", strerror(errno)); mnt[0] = 0; return 1; }
	int ff = open(rr_env("RR_TEST_FUSE", "/dev/fuse"), O_RDWR | O_CLOEXEC); char opt[120]; snprintf(opt, sizeof opt, "fd=%d,rootmode=40000,user_id=%u,group_id=%u", ff, (unsigned)u, (unsigned)u);
	if (ff < 0 || mount("rudolf-cloud", mnt, "fuse.rudolf-cloud", MS_NOSUID | MS_NODEV | MS_NOEXEC | MS_NOATIME, opt)) { explicit_bzero(pass, sizeof pass); fprintf(stderr, "its folder could not be mounted: %s\n", strerror(errno)); if (ff >= 0) close(ff); cloud_clean(id, rec, 0); return 1; }

	int sv[2], ready[2]; if (socketpair(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0, sv) || pipe2(ready, O_CLOEXEC)) { explicit_bzero(pass, sizeof pass); cloud_clean(id, rec, 0); return 1; }
	pid_t k = fork();
	if (k < 0) { explicit_bzero(pass, sizeof pass); cloud_clean(id, rec, 0); return 1; }
	if (k) {   /* (the answer once the keeper has its record; what the server says comes after, in its state) */
		explicit_bzero(pass, sizeof pass); close(ready[1]); char b; ssize_t n; do n = read(ready[0], &b, 1); while (n < 0 && errno == EINTR);
		if (n != 1) { cloud_clean(id, rec, 0); fprintf(stderr, "the cloud's program could not be started\n"); return 1; }
		rr_health("network", "a cloud was opened for the account signed in (%.80s)", name); cloud_event("open", id); printf("%s\n", mnt); return 0;
	}
	/* the keeper: nothing of the caller's kept (its answer goes on without it) */
	setsid(); int nul = open("/dev/null", O_RDWR | O_CLOEXEC); for (int i = 0; i < 3; i++) dup2(nul, i);
	close(lk); close(ready[0]);
	pid_t c = fork();
	if (!c) {
		explicit_bzero(pass, sizeof pass);
#ifdef RR_TEST
		if (*rr_env("RR_TEST_DAVFS_LOG", "")) { int lg = open(rr_env("RR_TEST_DAVFS_LOG", ""), O_WRONLY | O_CREAT | O_APPEND | O_CLOEXEC, 0644); if (lg >= 0) { dup2(lg, 2); close(lg); } }   /* (its errors, for the host test) */
#endif
		if (dup2(ff, 13) != 13 || dup2(sv[1], 14) != 14 || dup2(13, 3) != 3 || dup2(14, 4) != 4) _exit(1);
		for (int f = 5; f < 1024; f++) close(f);
		uid_t pu = DAVFS_UID;
		if (setgroups(0, NULL) || setresgid(pu, pu, pu) || setresuid(pu, pu, pu) || getuid() != pu || (pu && (!setuid(0) || !seteuid(0)))) _exit(1);
		if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) || chdir("/")) _exit(1);
		char *av[] = { "rudolf-davfs", "mount", NULL }, *env[4] = { NULL };
#ifdef RR_TEST
		static char ev[2][600]; int en = 0;
		if (*rr_env("RUDOLF_DAVFS_CA", "")) { snprintf(ev[en], sizeof ev[en], "RUDOLF_DAVFS_CA=%s", rr_env("RUDOLF_DAVFS_CA", "")); env[en] = ev[en]; en++; }
#endif
		execve(DAVFS, av, env); _exit(127);
	}
	close(sv[1]); close(ff); if (c < 0) { explicit_bzero(pass, sizeof pass); _exit(1); }
	snprintf(rec + rn - 4, sizeof rec - (size_t)rn + 4, ":%d}\n", (int)getpid());
	char rp[PATH_MAX], sp[PATH_MAX], ow[60], a[2500]; cloud_path(rp, sizeof rp, id, ""); cloud_path(sp, sizeof sp, id, ".state"); unlink(sp);
	int fl = phone_write(rp, rec, strlen(rec)) ? -1 : open(rp, O_RDONLY | O_CLOEXEC);
	int on = snprintf(ow, sizeof ow, "O %u %u", (unsigned)u, (unsigned)u), an = snprintf(a, sizeof a, "A%s\n%s\n%s", url, user, pass);
	explicit_bzero(pass, sizeof pass);
	if (fl < 0 || flock(fl, LOCK_EX | LOCK_NB) || rr_send(sv[0], ow, (size_t)on, NULL, 0) || an >= (int)sizeof a || rr_send(sv[0], a, (size_t)an, NULL, 0)) { explicit_bzero(a, sizeof a); kill(c, SIGKILL); waitpid(c, NULL, 0); cloud_clean(id, rec, 0); _exit(1); }
	explicit_bzero(a, sizeof a);
	if (write(ready[1], "k", 1) < 0) {} close(ready[1]);
	cloud_keep(id, rec, sv[0], hd, c, fl); _exit(0);
}
