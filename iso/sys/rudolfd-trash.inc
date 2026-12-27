/* (included by rudolfd.c after rudolfd-fsuser.inc, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 20,
 * item 5): a Trash for every drive
 * The Trash other Linux desktops use (freedesktop.org's Trash specification 1.0), so what File Explorer deletes a Linux app's file
 * manager can give back, and the other way round:
 *
 *   the account's home     ~/.local/share/Trash (with /home/rudolf's shared folders while they are the home's own, bound there)
 *   a drive (/media/NAME)  /media/NAME/.Trash-UID, the account's own user's, 0700 (the Windows partition's too)
 *
 *   GET  fs/trash?path=P                       would P go to a Trash? {"trash":true,"top":T} or {"trash":false,"final":true,"why":W}
 *   POST fs/trash?path=P                       P (a file, a folder with what is in it, a link itself) moved there: {"trash":T,"name":N,
 *                                              "path":P}; without one 409 {"ok":false,"final":true,"error":W}: the page asks, then fs/delete
 *   GET  fs/trash-list                         every Trash this account has: {"trashes":[{"top","kind","items","other"}],"items":[{"trash",
 *                                              "name","path","dir","size","partial","deleted"}],"truncated"}
 *   POST fs/trash-restore?trash=T&name=N[&to=P]  put back where it was (missing folders made again), or at P on the same drive; never over
 *                                              something that is there (409)
 *   POST fs/trash-empty[?trash=T[&name=N]]     every Trash, one, or one item: deleted for good
 *
 * No Trash (Delete is final, and asked first): a network share, a drive that is read only or that this account may not write at
 * its top, a shared folder that is not the home's, Guest and nobody signed in (every Guest is the same Linux user: the next would
 * find the last one's files).
 * All of it is done by the child that became the account's user (api_fs), never root. A Trash's folder on a stick is whatever the
 * stick holds, so it is opened without following a link, must be this user's own and on the drive itself, and the place an item
 * says it came from is checked as any path a request names (fsu_ok). An item from a place File Explorer never shows (a hidden file:
 * a Linux app's ~/.ssh in the Trash) is counted ("other"), never named, and never put back by these requests, so that the Trash is no
 * way round to it; emptying deletes it too. (1.6.5 Part 18, item 1: with hid=1 the account's own hidden files are put here, named
 * and put back too, but for the secret ones and the folders that stay where they are: rudolfd-fsuser.inc, fsu_hid_*.) A drive's /.Trash/UID (a folder an administrator makes by hand) is not used. */
#include <sys/statfs.h>
typedef struct { char top[440], show[440]; int home, tfd, dfd, ifd, ffd; dev_t dev; } fsut_t;
enum { FSUT_LOOK = 0, FSUT_PROBE = 1, FSUT_MAKE = 2 };
static void fsut_close(fsut_t *t) { int *f[] = { &t->tfd, &t->dfd, &t->ifd, &t->ffd }; for (int i = 0; i < 4; i++) { if (*f[i] >= 0) close(*f[i]); *f[i] = -1; } }
static void fsut_final(struct req *r, const char *why)
{
	str o = {0}; sadd(&o, "{\"ok\":false,\"final\":true,\"error\":"); sjson(&o, why); sadd(&o, "}");
	reply(r->fd, 409, "application/json", o.b, o.n, NULL); free(o.b);
}

/* the account's home: the folder itself (top: PERSIST/accounts/ID) and as Linux apps know it (show: /home/acctUID); 0 without one */
static int fsut_home(fsut_t *t)
{
	if (fsu.kind != 1 || *fsu.other) return 0;
	const char *a = NULL, *b = NULL; for (int i = 0; i < fsu.nr; i++) if (fsu.r[i].home) { if (!a) a = fsu.r[i].p; b = fsu.r[i].p; }
	struct stat x, y; if (!b || stat(b, &y) || !S_ISDIR(y.st_mode)) return 0;
	if (stat(a, &x) || x.st_dev != y.st_dev || x.st_ino != y.st_ino) a = b;
	snprintf(t->top, sizeof t->top, "%s", b); snprintf(t->show, sizeof t->show, "%s", a); t->home = 1; return 1;
}
/* C (a path as it really is, fsu_canon's): which Trash is its, and where it is below that Trash's top (rel, "" the top itself).
   0, or why it has none */
static const char *fsut_of(const char *c, fsut_t *t, char *rel, size_t rn)
{
	memset(t, 0, sizeof *t); t->tfd = t->dfd = t->ifd = t->ffd = -1; rel[0] = 0;
	if (fsu.kind != 1) return fsu.kind == 2 ? "Guest has no Trash: what is deleted is gone for good" : "nobody is signed in, so there is no Trash: what is deleted is gone for good";
	if (fsut_home(t)) {
		for (int i = 0; i < fsu.nr; i++) if (fsu.r[i].home && fsu_under(c, fsu.r[i].p)) { const char *e = c + strlen(fsu.r[i].p); snprintf(rel, rn, "%s", *e ? e + 1 : e); return NULL; }
		/* (/home/rudolf/Documents and the others while the home's own folder is bound there: the same folder, so the home's Trash) */
		static const char *const S[] = { "Documents", "Pictures", "Downloads", "Games", NULL };
		for (int i = 0; S[i]; i++) {
			char a[460], b[460]; struct stat x, y; snprintf(a, sizeof a, "%s/%s", fsu_shared_top, S[i]); if (!fsu_under(c, a)) continue;
			snprintf(b, sizeof b, "%s/%s", t->top, S[i]);
			if (stat(a, &x) || lstat(b, &y) || x.st_dev != y.st_dev || x.st_ino != y.st_ino) break;
			snprintf(rel, rn, "%s%s", S[i], c + strlen(a)); return NULL;
		}
	}
	t->home = 0; size_t ml = strlen(FSU_MEDIA);
	if (!strncmp(c, FSU_MEDIA, ml) && c[ml] == '/' && c[ml + 1]) {
		size_t k = strcspn(c + ml + 1, "/"); if (k > 255) return "this drive has no Trash: what is deleted is gone for good";
		snprintf(t->top, sizeof t->top, "%.*s", (int)(ml + 1 + k), c); snprintf(t->show, sizeof t->show, "%s", t->top);
		const char *e = c + ml + 1 + k; snprintf(rel, rn, "%s", *e ? e + 1 : e); return NULL;
	}
	if (fsu_under(c, SHARES_DIR)) return "a network share has no Trash: what is deleted is gone for good";
	return "this shared folder has no Trash: what is deleted is gone for good";
}
/* a folder inside a Trash: never through a link, the account's own user's, on the same file system */
static int fsut_sub(const fsut_t *t, int pd, const char *name, int make)
{
	for (int k = 0; k < 2; k++) {
		int d = openat(pd, name, O_PATH | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); struct stat st;
		if (d >= 0) { if (!fstat(d, &st) && S_ISDIR(st.st_mode) && st.st_uid == fsu.uid && st.st_dev == t->dev && !fsu_never(&st)) return d; close(d); errno = ELOOP; return -1; }
		if (errno != ENOENT || !make || k) return -1;
		if (mkdirat(pd, name, 0700) && errno != EEXIST) return -1;
	}
	return -1;
}
/* T's folders opened (FSUT_MAKE: made when missing; FSUT_PROBE: NULL too when they could be made). NULL, or why there is none */
static const char *fsut_open(fsut_t *t, int how)
{
	static const char NOTOP[] = "this account may not write at the top of this drive, so it has no Trash there: what is deleted is gone for good";
	t->tfd = open(t->top, O_PATH | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); struct stat st; struct statfs fs;
	if (t->tfd < 0 || fstat(t->tfd, &st) || !fsu_fd_ok(t->tfd, FSU_RW)) return "this drive has no Trash: what is deleted is gone for good";
	t->dev = st.st_dev;
	if (fstatfs(t->tfd, &fs)) return "this drive has no Trash: what is deleted is gone for good";
	unsigned long m = (unsigned long)fs.f_type & 0xffffffffUL;
	if (m == 0xFF534D42UL || m == 0xFE534D42UL || m == 0x6969UL || m == 0x517BUL || m == 0x01021997UL) return "a network share has no Trash: what is deleted is gone for good";   /* (cifs, smb2, nfs, smb, 9p) */
	if (fsu_phone_fd(&fs, t->tfd)) return "a phone has no Trash: what is deleted is gone for good";   /* (item 6) */
	if (fsu_cloud_fd(&fs, t->tfd)) return "a cloud has no Trash here: what is deleted is gone for good (a Nextcloud keeps its own Deleted files, on its website)";   /* (item 8) */
	if (how != FSUT_LOOK && (fs.f_flags & 1 /* ST_RDONLY */)) return "this drive is read only: nothing on it can be deleted";
	char u[40]; snprintf(u, sizeof u, ".Trash-%u", (unsigned)fsu.uid);
	const char *const HC[] = { ".local", "share", "Trash", NULL }, *const DC[] = { u, NULL }, *const *C = t->home ? HC : DC;
	int cur = t->tfd;
	for (int i = 0; C[i]; i++) {
		int d = fsut_sub(t, cur, C[i], how == FSUT_MAKE); int e = errno;
		if (d < 0 && e == ENOENT && how == FSUT_PROBE) { int w = !faccessat(cur, ".", W_OK | X_OK, 0); if (cur != t->tfd) close(cur); return w ? NULL : NOTOP; }
		if (cur != t->tfd) close(cur);
		if (d < 0) return e == ENOSPC ? "this drive is full, so nothing more can be kept in its Trash: what is deleted is gone for good"
			: e == ELOOP || e == ENOTDIR ? "the Trash on this drive is not this account's own folder, so it is not used: what is deleted is gone for good" : NOTOP;
		cur = d;
	}
	t->dfd = cur;
	t->ffd = fsut_sub(t, cur, "files", how == FSUT_MAKE); t->ifd = t->ffd < 0 && how != FSUT_PROBE ? -1 : fsut_sub(t, cur, "info", how == FSUT_MAKE);
	if (how != FSUT_PROBE && (t->ffd < 0 || t->ifd < 0)) return "the Trash on this drive cannot be used: what is deleted is gone for good";
	return NULL;
}
/* the folder REL below T's top, one name at a time, never through a link nor into a place never shown; MAKE: what is missing made */
static int fsut_walk(const fsut_t *t, const char *rel, int make)
{
	int cur = fcntl(t->tfd, F_DUPFD_CLOEXEC, 3); char b[PATH_MAX]; if (cur < 0 || strlen(rel) >= sizeof b) { if (cur >= 0) close(cur); errno = ENAMETOOLONG; return -1; }
	snprintf(b, sizeof b, "%s", rel); char *sv;
	for (char *n = strtok_r(b, "/", &sv); n; n = strtok_r(NULL, "/", &sv)) {
		struct stat st; int d = openat(cur, n, O_PATH | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
		if (d < 0 && errno == ENOENT && make && (!mkdirat(cur, n, 0775) || errno == EEXIST)) d = openat(cur, n, O_PATH | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
		int e = errno; close(cur); if (d < 0) { errno = e; return -1; }
		if (fstat(d, &st) || fsu_never(&st)) { close(d); errno = EPERM; return -1; }
		cur = d;
	}
	return cur;
}
/* P as its folder really is (c) and its own name; 0 when it has none */
static int fsut_split(const char *p, char *c, size_t cn, char *name, size_t nn)
{
	char d[PATH_MAX]; if (strlen(p) >= sizeof d) return 0;
	snprintf(d, sizeof d, "%s", p); size_t n = strlen(d); while (n > 1 && d[n - 1] == '/') d[--n] = 0;
	char *sl = strrchr(d, '/'); if (!sl || !sl[1] || strlen(sl + 1) >= nn) return 0;
	snprintf(name, nn, "%s", sl + 1); if (sl == d) sl[1] = 0; else *sl = 0;
	return fsu_canon(d, c, cn);
}

/* ---- an item's record, info/NAME.trashinfo: "[Trash Info]", "Path=" (percent-encoded; the home's from /, a drive's from its top),
   "DeletionDate=" (local time) */
static void fsut_enc(str *o, const char *s)
{
	for (; *s; s++) { unsigned char c = (unsigned char)*s; if (isalnum(c) || strchr("-_.~/", c)) sadd(o, "%c", c); else sadd(o, "%%%02X", c); }
}
static int fsut_dec(char *s)
{
	char *o = s; for (; *s; s++) {
		if (*s == '%') { if (!isxdigit((unsigned char)s[1]) || !isxdigit((unsigned char)s[2])) return 0; char h[3] = { s[1], s[2], 0 }; int v = (int)strtol(h, NULL, 16); if (v < 32 || v == 127) return 0; *o++ = (char)v; s += 2; }
		else *o++ = *s; }
	*o = 0; return 1;
}
/* hid=1: P (as a path that is as it really is: its folder resolved) is a hidden name of the home's (1), or one that stays where it is (-1) */
static int fsut_hid(const char *p)
{
	char c[PATH_MAX], n[NAME_MAX + 2], f[PATH_MAX + NAME_MAX + 4]; if (!fsut_split(p, c, sizeof c, n, sizeof n)) return -1;
	snprintf(f, sizeof f, "%s/%s", c, n); return fsu_level(f) != FSU_RW ? -1 : !fsu_hid_is(f) ? 0 : fsu_hid_why(f) ? -1 : 1;
}
/* NAME's record read: where it was (a path these requests may put it back to; else 0) and when it was deleted (ms) */
static int fsut_info(const fsut_t *t, const char *name, char *orig, size_t on, long long *when)
{
	char in[NAME_MAX + 2]; orig[0] = 0; *when = 0; if (snprintf(in, sizeof in, "%s.trashinfo", name) > NAME_MAX) return 0;
	int f = openat(t->ifd, in, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC); struct stat st; char b[8192]; if (f < 0) return 0;
	if (fstat(f, &st) || !S_ISREG(st.st_mode)) { close(f); return 0; }
	ssize_t n = read(f, b, sizeof b - 1); close(f); if (n <= 0) return 0; b[n] = 0; if (strlen(b) != (size_t)n) return 0;
	char *sv, *l = strtok_r(b, "\n", &sv), *path = NULL, *date = NULL; if (!l || strncmp(l, "[Trash Info]", 12)) return 0;
	while ((l = strtok_r(NULL, "\n", &sv)) && *l != '[') { size_t k = strlen(l); if (k && l[k - 1] == '\r') l[k - 1] = 0;
		if (!path && !strncmp(l, "Path=", 5)) path = l + 5; else if (!date && !strncmp(l, "DeletionDate=", 13)) date = l + 13; }
	struct tm tm; memset(&tm, 0, sizeof tm); tm.tm_isdst = -1;
	if (date && sscanf(date, "%d-%d-%dT%d:%d:%d", &tm.tm_year, &tm.tm_mon, &tm.tm_mday, &tm.tm_hour, &tm.tm_min, &tm.tm_sec) == 6) { tm.tm_year -= 1900; tm.tm_mon--; time_t w = mktime(&tm); if (w != (time_t)-1) *when = (long long)w * 1000; }
	if (!path || !*path || !fsut_dec(path)) return 0;
	int k = *path == '/' ? snprintf(orig, on, "%s", path) : t->home ? -1 : snprintf(orig, on, "%s/%s", t->show, path);
	if (k <= 0 || (size_t)k >= on || (!t->home && (!fsu_under(orig, t->show) || !orig[strlen(t->show) + 1])) || strstr(orig, ".rudolf-tmp") || !fsu_lex(orig) || fsu_level(orig) != FSU_RW || fsu_is_root(orig) || (fsu_hid && fsut_hid(orig) < 0)) { orig[0] = 0; return 0; }
	return 1;
}
/* a name in a Trash's files/ as a request gives it (a folder's own entry, never a path) */
static int fsut_name_ok(const char *n)
{
	if (!n || !*n || strlen(n) > NAME_MAX || strchr(n, '/') || !strcmp(n, ".") || !strcmp(n, "..")) return 0;
	for (const char *c = n; *c; c++) if ((unsigned char)*c < 32 || *c == 127) return 0;
	return 1;
}
static DIR *fsut_dir(int d) { int f = openat(d, ".", O_RDONLY | O_DIRECTORY | O_CLOEXEC); DIR *x = f < 0 ? NULL : fdopendir(f); if (f >= 0 && !x) close(f); return x; }

/* ---- fs/trash */
static void fsut_put(struct req *r, const char *path)
{
	int look = strcmp(r->method, "POST") != 0; char c[PATH_MAX], name[NAME_MAX + 2], rel[PATH_MAX]; fsut_t t; struct stat st, s2;
	if (fsu_is_root(path)) { reply_err(r->fd, 403, "that place itself cannot be deleted"); return; }
	if (strstr(path, ".rudolf-tmp") || !fsut_split(path, c, sizeof c, name, sizeof name)) { reply_err(r->fd, 403, "not a place this account can reach"); return; }
	if (lstat(path, &st)) { reply_err(r->fd, 404, "not found"); return; }
	if (fsu_never(&st)) { reply_err(r->fd, 403, "not a place this account can reach"); return; }
	int hid = 0; if (fsu_hid) { char f[PATH_MAX + NAME_MAX + 4]; const char *hw; snprintf(f, sizeof f, "%s/%s", c, name);
		if ((hid = fsu_hid_is(f)) && (hw = fsu_hid_why(f))) { reply_err(r->fd, 403, hw); return; } }
	const char *why = fsut_of(c, &t, rel, sizeof rel);
	if (!why && t.home && !*rel) {   /* (the home's own folders: the desktop and Linux apps expect them there) */
		static const char *const OWN[] = { "Games", "Drive C", NULL }; int own = 0;
		for (int i = 0; HOME_SUB[i]; i++) own |= !strcmp(name, HOME_SUB[i]);
		for (int i = 0; OWN[i]; i++) own |= !strcmp(name, OWN[i]);
		if (own) { reply_err(r->fd, 403, "that folder is part of the account's home: what is in it can be deleted, not the folder itself"); return; }
	}
	if (!why) why = fsut_open(&t, look ? FSUT_PROBE : FSUT_MAKE);
	if (hid && look) { int hd = fsu_hid_dir(c); const char *hw = hd < 0 ? "not a place this account can reach" : fsu_hid_in(hd, name, NULL); if (hd >= 0) close(hd); if (hw) { fsut_close(&t); reply_err(r->fd, 403, hw); return; } }
	if (look) {
		str o = {0}; sadd(&o, "{\"ok\":true,\"trash\":%s", why ? "false,\"final\":true,\"why\":" : "true,\"top\":"); sjson(&o, why ? why : t.show); sadd(&o, "}");
		fsut_close(&t); reply_json(r->fd, &o); return;
	}
	if (why) { fsut_close(&t); fsut_final(r, why); return; }
	/* (the folder it is in, opened below the Trash's own top -- the same mount, so a rename -- and still the file that was checked) */
	int pd = fsut_walk(&t, rel, 0);
	if (pd < 0 || !fsu_fd_ok(pd, FSU_RW) || fstatat(pd, name, &s2, AT_SYMLINK_NOFOLLOW) || s2.st_dev != st.st_dev || s2.st_ino != st.st_ino) {
		if (pd >= 0) close(pd);
		fsut_close(&t); reply_err(r->fd, 409, "it changed while it was being deleted: try again"); return; }
	{ const char *hw = hid ? fsu_hid_in(pd, name, &st) : NULL; if (hw) { close(pd); fsut_close(&t); reply_err(r->fd, 403, hw); return; } }
	if (st.st_dev != t.dev) { close(pd); fsut_close(&t); fsut_final(r, "this is another drive inside this folder, without a Trash: what is deleted is gone for good"); return; }
	char orig[PATH_MAX * 2]; snprintf(orig, sizeof orig, "%s%s%s%s%s", t.home ? t.show : "", t.home ? "/" : "", rel, *rel ? "/" : "", name);
	time_t now = time(NULL); struct tm tm; localtime_r(&now, &tm); char d[40]; strftime(d, sizeof d, "%Y-%m-%dT%H:%M:%S", &tm);
	str in = {0}; sadd(&in, "[Trash Info]\nPath="); fsut_enc(&in, orig); sadd(&in, "\nDeletionDate=%s\n", d);
	/* its name there: its own, or with a number when that one is taken (room left for ".trashinfo"; a cut never inside a character) */
	char base[NAME_MAX + 2], tn[NAME_MAX + 2], inf[NAME_MAX + 24]; snprintf(base, sizeof base, "%s", name);
	size_t bl = strlen(base); if (bl > 230) { bl = 230; while (bl && ((unsigned char)base[bl] & 0xC0) == 0x80) bl--; base[bl] = 0; }
	int done = 0, e = 0;
	for (int k = 1; k < 100000 && !done; k++) {
		if (k == 1) snprintf(tn, sizeof tn, "%s", base); else snprintf(tn, sizeof tn, "%.240s.%d", base, k);
		snprintf(inf, sizeof inf, "%s.trashinfo", tn);
		int f = openat(t.ifd, inf, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
		if (f < 0) { if (errno == EEXIST) continue; e = errno; break; }
		/* (the record whole on the drive before the file moves: a stick pulled out in between leaves the file where it was) */
		int bad = write(f, in.b, in.n) != (ssize_t)in.n ? (errno ? errno : ENOSPC) : fsync(f) ? errno : 0; close(f);
		if (bad) { e = bad; unlinkat(t.ifd, inf, 0); break; }
		if (!dl_renameat(pd, name, t.ffd, tn)) {
			/* (hidden: another thing put under that name since it was looked through goes back, as a move has it) */
			if (hid && (fstatat(t.ffd, tn, &s2, AT_SYMLINK_NOFOLLOW) || s2.st_dev != st.st_dev || s2.st_ino != st.st_ino)) {
				/* (its name taken again meanwhile: it stays in the Trash, and its record with it, so it is counted there and not lost from view) */
				if (!dl_renameat(t.ffd, tn, pd, name) || errno == ENOENT) unlinkat(t.ifd, inf, 0);
				e = ESTALE; break; }
			done = 1; break; }
		e = errno; unlinkat(t.ifd, inf, 0); if (e != EEXIST) break;
	}
	free(in.b); close(pd);
	if (done) {
		str o = {0}; sadd(&o, "{\"ok\":true,\"message\":\"moved to the Trash\",\"trash\":"); sjson(&o, t.show); sadd(&o, ",\"name\":"); sjson(&o, tn);
		snprintf(orig, sizeof orig, "%s/%s%s%s", t.show, rel, *rel ? "/" : "", name); sadd(&o, ",\"path\":"); sjson(&o, orig); sadd(&o, "}"); reply_json(r->fd, &o);
	}
	else if (e == ENOSPC || e == EDQUOT) fsut_final(r, "this drive is full, so nothing more can be kept in its Trash: what is deleted is gone for good");
	else if (e == EXDEV) fsut_final(r, "this is another drive inside this folder, without a Trash: what is deleted is gone for good");
	else if (e == ESTALE) reply_err(r->fd, 409, "it changed while it was being deleted: try again");
	else if (e == EACCES || e == EPERM) reply_err(r->fd, 403, "this account may not delete that");
	else reply_err(r->fd, e == EBUSY ? 409 : 500, e == EBUSY ? "something is open there, or a drive is mounted in it" : strerror(e));
	fsut_close(&t);
}

/* ---- fs/trash-list */
#define FSUT_MAX 5000
static long long fsut_size(int pd, const char *name, dev_t dev, int *left, int depth)
{
	struct stat st; long long n = 0; if (*left <= 0) return 0;
	int d = openat(pd, name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); DIR *x = d < 0 ? NULL : fdopendir(d); if (!x) { if (d >= 0) close(d); return 0; }
	struct dirent *e; if (depth > 64 || fstat(d, &st) || st.st_dev != dev || fsu_never(&st)) { closedir(x); return 0; }
	while (*left > 0 && (e = readdir(x))) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
		(*left)--; if (fstatat(d, e->d_name, &st, AT_SYMLINK_NOFOLLOW)) continue;
		n += S_ISDIR(st.st_mode) ? fsut_size(d, e->d_name, dev, left, depth + 1) : (long long)st.st_size;
	}
	closedir(x); return n;
}
static void fsut_list1(fsut_t *t, str *tr, str *it, int *nt, int *ni, int *left, int *cut)
{
	if (fsut_open(t, FSUT_LOOK)) { fsut_close(t); return; }
	int items = 0, other = 0; DIR *x = fsut_dir(t->ffd); struct dirent *e; struct stat st; char orig[PATH_MAX]; long long when;
	while (x && (e = readdir(x))) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..") || fstatat(t->ffd, e->d_name, &st, AT_SYMLINK_NOFOLLOW)) continue;
		if (!fsut_name_ok(e->d_name) || fsu_never(&st) || !fsut_info(t, e->d_name, orig, sizeof orig, &when)) { other++; continue; }
		items++; if (*ni >= FSUT_MAX) { *cut = 1; continue; }
		int isd = S_ISDIR(st.st_mode); long long sz = isd ? fsut_size(t->ffd, e->d_name, t->dev, left, 0) : (long long)st.st_size;
		sadd(it, "%s{\"trash\":", (*ni)++ ? "," : ""); sjson(it, t->show); sadd(it, ",\"name\":"); sjson(it, e->d_name); sadd(it, ",\"path\":"); sjson(it, orig);
		sadd(it, ",\"dir\":%s,\"size\":%lld,\"partial\":%s,\"deleted\":%lld}", isd ? "true" : "false", sz, isd && *left <= 0 ? "true" : "false", when);
	}
	if (x) closedir(x);
	sadd(tr, "%s{\"top\":", (*nt)++ ? "," : ""); sjson(tr, t->show); sadd(tr, ",\"kind\":\"%s\",\"items\":%d,\"other\":%d}", t->home ? "home" : "drive", items, other);
	fsut_close(t);
}
/* each Trash this account may have: the home's, then one on each drive it may reach (f returns 1 to stop) */
static void fsut_each(int (*f)(fsut_t *, void *), void *a)
{
	fsut_t t; memset(&t, 0, sizeof t); t.tfd = t.dfd = t.ifd = t.ffd = -1; if (fsu.kind != 1) return;
	if (fsut_home(&t) && f(&t, a)) return;
	DIR *d = opendir(FSU_MEDIA); struct dirent *e; char p[440], rel[8];
	while (d && (e = readdir(d))) {
		struct stat st; if (e->d_name[0] == '.' || snprintf(p, sizeof p, "%s/%s", FSU_MEDIA, e->d_name) >= (int)sizeof p) continue;
		if (fsu_level(p) != FSU_RW || lstat(p, &st) || !S_ISDIR(st.st_mode) || fsu_never(&st) || fsut_of(p, &t, rel, sizeof rel)) continue;
		if (f(&t, a)) break;
	}
	if (d) closedir(d);
}
struct fsut_l { str tr, it; int nt, ni, left, cut; };
static int fsut_list_one(fsut_t *t, void *a) { struct fsut_l *l = a; fsut_list1(t, &l->tr, &l->it, &l->nt, &l->ni, &l->left, &l->cut); return 0; }
static void fsut_list(struct req *r)
{
	struct fsut_l l; memset(&l, 0, sizeof l); l.left = 50000; sadd(&l.tr, "{\"ok\":true,\"trashes\":["); sadd(&l.it, "],\"items\":[");
	fsut_each(fsut_list_one, &l);
	sadd(&l.tr, "%s", l.it.b); free(l.it.b); sadd(&l.tr, "],\"truncated\":%s}", l.cut ? "true" : "false"); reply_json(r->fd, &l.tr);
}

/* ---- fs/trash-restore, fs/trash-empty */
struct fsut_f { const char *top; fsut_t t; int ok; };
static int fsut_find_one(fsut_t *t, void *a)
{
	struct fsut_f *f = a; if (strcmp(f->top, t->show) && strcmp(f->top, t->top)) return 0;
	f->t = *t; f->ok = 1; return 1;
}
static void fsut_restore(struct req *r)
{
	const char *top = qparam(r->query, "trash"), *name = qparam(r->query, "name"), *to = qparam(r->query, "to"); char orig[PATH_MAX]; long long when;
	if (!top || !fsut_name_ok(name)) { reply_err(r->fd, 400, "trash and name: an item of fs/trash-list"); return; }
	struct fsut_f f = { .top = top }; fsut_each(fsut_find_one, &f);
	if (!f.ok || fsut_open(&f.t, FSUT_LOOK)) { if (f.ok) fsut_close(&f.t); reply_err(r->fd, 404, "this account has no Trash there"); return; }
	fsut_t *t = &f.t, t2; struct stat st; char c[PATH_MAX], nm[NAME_MAX + 2], rel[PATH_MAX]; const char *w;
	if (fstatat(t->ffd, name, &st, AT_SYMLINK_NOFOLLOW)) { fsut_close(t); reply_err(r->fd, 404, "it is no longer in the Trash"); return; }
	/* (one that came from a place never shown is put back by no request, to wherever: the Trash is no way round to it) */
	if (fsu_never(&st) || !fsut_info(t, name, orig, sizeof orig, &when)) { fsut_close(t); reply_err(r->fd, 403, "this came from a place File Explorer does not show: the Linux app that deleted it can restore it"); return; }
	const char *dest = to && *to ? to : orig;
	int hid = fsu_hid ? (fsut_hid(orig) > 0) | (fsut_hid(dest) > 0) : 0;
	if ((!fsu_hid && strstr(dest, "/.")) || (fsu_hid && fsut_hid(dest) < 0) || strstr(dest, ".rudolf-tmp") || !fsu_ok(dest, FSU_RW) || fsu_is_root(dest) || !fsut_split(dest, c, sizeof c, nm, sizeof nm)) { fsut_close(t); reply_err(r->fd, 403, "not a place this account can reach"); return; }
	if ((w = fsut_of(c, &t2, rel, sizeof rel)) || strcmp(t2.top, t->top)) { fsut_close(t); reply_err(r->fd, 409, "that is on another drive: restore it on its own drive, then move it"); return; }
	{ const char *hw = hid ? fsu_hid_in(t->ffd, name, &st) : NULL; if (hw) { fsut_close(t); reply_err(r->fd, 403, hw); return; } }
	int pd = fsut_walk(t, rel, 1); int e = errno;
	if (pd < 0 || !fsu_fd_ok(pd, FSU_RW)) { if (pd >= 0) { close(pd); e = EPERM; } fsut_close(t); reply_err(r->fd, e == EACCES || e == EPERM ? 403 : 409, e == EACCES || e == EPERM ? "this account may not write there" : "the folder it was in cannot be made again"); return; }
	if (dl_renameat(t->ffd, name, pd, nm)) { e = errno; close(pd); fsut_close(t);
		if (e == EEXIST || e == ENOTEMPTY) reply_err(r->fd, 409, "something with that name is already there");
		else reply_err(r->fd, e == EXDEV ? 409 : e == EACCES || e == EPERM ? 403 : 500, e == EXDEV ? "that is on another drive: restore it on its own drive, then move it" : e == EACCES || e == EPERM ? "this account may not write there" : strerror(e));
		return; }
	struct stat s2; if (hid && (fstatat(pd, nm, &s2, AT_SYMLINK_NOFOLLOW) || s2.st_dev != st.st_dev || s2.st_ino != st.st_ino)) {   /* (as in fsut_put) */
		dl_renameat(pd, nm, t->ffd, name); close(pd); fsut_close(t); reply_err(r->fd, 409, "it changed while it was being looked at: try again"); return; }
	char in[NAME_MAX + 24]; snprintf(in, sizeof in, "%s.trashinfo", name); unlinkat(t->ifd, in, 0); close(pd); fsut_close(t);
	str o = {0}; sadd(&o, "{\"ok\":true,\"message\":\"restored\",\"path\":"); sjson(&o, dest); sadd(&o, "}"); reply_json(r->fd, &o);
}
/* NAME in pd deleted with everything in it: never through a link, never onto another file system or into a place never shown; a
   folder of the account's that was read only is made writable first, as other desktops' Trash does. 0 when it is gone */
static int fsut_rm(int pd, const char *name, dev_t dev, int depth)
{
	struct stat st; if (fstatat(pd, name, &st, AT_SYMLINK_NOFOLLOW)) return errno == ENOENT ? 0 : -1;
	if (!S_ISDIR(st.st_mode)) return unlinkat(pd, name, 0) && errno != ENOENT ? -1 : 0;
	if (st.st_dev != dev || fsu_never(&st) || depth > 800) return -1;
	if (!unlinkat(pd, name, AT_REMOVEDIR)) return 0;
	if ((st.st_mode & 0700) != 0700 && st.st_uid == fsu.uid && fchmodat(pd, name, 0700, 0)) {}
	for (int pass = 0; pass < 1000; pass++) {
		int d = openat(pd, name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); DIR *x = d < 0 ? NULL : fdopendir(d); if (!x) { if (d >= 0) close(d); return -1; }
		struct dirent *e; int gone = 0; struct stat s2;
		if (fstat(d, &s2) || s2.st_dev != st.st_dev || s2.st_ino != st.st_ino) { closedir(x); return -1; }
		while ((e = readdir(x))) { if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue; if (!fsut_rm(d, e->d_name, dev, depth + 1)) gone++; }
		closedir(x); if (!unlinkat(pd, name, AT_REMOVEDIR)) return 0;
		if (!gone) return -1;   /* (a pass that deleted nothing: the rest cannot be) */
	}
	return -1;
}
struct fsut_e { const char *top, *name; int hit, gone, failed; };
static int fsut_empty_one(fsut_t *t, void *a)
{
	struct fsut_e *q = a; if (q->top && strcmp(q->top, t->show) && strcmp(q->top, t->top)) return 0;
	if (fsut_open(t, FSUT_LOOK)) { fsut_close(t); return q->top != NULL; }
	q->hit = 1; char in[NAME_MAX + 24]; struct stat st;
	if (q->name) {
		if (fstatat(t->ffd, q->name, &st, AT_SYMLINK_NOFOLLOW)) q->hit = 0;
		else if (fsut_rm(t->ffd, q->name, t->dev, 0)) q->failed++;
		else { q->gone++; snprintf(in, sizeof in, "%s.trashinfo", q->name); unlinkat(t->ifd, in, 0); }
		fsut_close(t); return 1;
	}
	/* (the file first, then its record, so one stopped halfway is still listed) */
	DIR *x; struct dirent *e;
	for (int more = 1, pass = 0; more && pass < 1000; pass++) {
		more = 0; int bad = 0; x = fsut_dir(t->ffd);
		while (x && (e = readdir(x))) { if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
			if (fsut_rm(t->ffd, e->d_name, t->dev, 0)) { bad++; continue; }
			q->gone++; more = 1; if (snprintf(in, sizeof in, "%s.trashinfo", e->d_name) < (int)sizeof in) unlinkat(t->ifd, in, 0); }
		if (x) closedir(x);
		if (!more) q->failed += bad;
	}
	/* (records without their file, a minute old: one just written is a deletion under way) */
	x = fsut_dir(t->ifd); time_t now = time(NULL);
	while (x && (e = readdir(x))) { size_t l = strlen(e->d_name); if (l <= 10 || l > NAME_MAX || strcmp(e->d_name + l - 10, ".trashinfo")) continue;
		snprintf(in, sizeof in, "%.*s", (int)(l - 10), e->d_name);
		if (fstatat(t->ffd, in, &st, AT_SYMLINK_NOFOLLOW) && !fstatat(t->ifd, e->d_name, &st, AT_SYMLINK_NOFOLLOW) && st.st_mtime < now - 60) unlinkat(t->ifd, e->d_name, 0); }
	if (x) closedir(x);
	unlinkat(t->dfd, "directorysizes", 0);   /* (other desktops' note of the folders' sizes) */
	fsut_close(t); return q->top != NULL;
}
static void fsut_empty(struct req *r)
{
	struct fsut_e q = { .top = qparam(r->query, "trash"), .name = qparam(r->query, "name") };
	if ((q.name && (!q.top || !fsut_name_ok(q.name))) || (q.top && !*q.top)) { reply_err(r->fd, 400, "trash and name: an item of fs/trash-list"); return; }
	fsut_each(fsut_empty_one, &q);
	if (q.top && !q.hit) { reply_err(r->fd, 404, q.name ? "it is no longer in the Trash" : "this account has no Trash there"); return; }
	str o = {0}; sadd(&o, "{\"ok\":%s,\"deleted\":%d,\"failed\":%d", q.failed ? "false" : "true", q.gone, q.failed);
	if (q.failed) sadd(&o, ",\"error\":\"%d item%s could not be deleted\"", q.failed, q.failed == 1 ? "" : "s");
	sadd(&o, "}"); reply(r->fd, q.failed ? 500 : 200, "application/json", o.b, o.n, NULL); free(o.b);
}
