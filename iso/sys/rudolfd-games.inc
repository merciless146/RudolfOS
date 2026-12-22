/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 20, item 1's last step):
 * Emu's game library in the account's own home
 * Until 1.6.4 the game library was one folder for every account, /home/rudolf/Games, outside every encrypted folder: each account
 * (and Guest) could read, change and delete every other's games and saves. Now it is a folder of the account's home: ~/Games
 * (PERSIST/accounts/ID/Games, the account's user's, under its key), bound over /home/rudolf/Games while the account is signed in, as
 * its Documents and Pictures are. So Emu, File Explorer's "Games (Emu library)", the native emulators' sandboxes and every kept
 * path go on as they were, and reach the account's own files.
 *
 * The move, once per account, in the background after a sign-in (gf_start, from home_bind: root, in the drives helper's
 * drives-home). The copying is done by a child that has become the account's user, for good, so nothing the account (or another one,
 * in the shared folder) puts in the way is ever written or read as root; links and special files are never followed nor copied:
 *   1. every file of the shared library copied into a hidden folder of the home (.games-fold), each written out, read back and
 *      compared (SHA-256), its time kept; repeated until a pass finds nothing new (a game saved meanwhile). What an earlier,
 *      stopped move had copied is not copied again. Room for it is asked first (and 256 MB left over).
 *   2. only when all of it is there: moved into ~/Games (renames). A file of the account's own already there under that name stays,
 *      the library's beside it as "NAME (Emu library).EXT"; the same file is not kept twice.
 *   3. the account noted as moved (GF_LIST) and its folder bound; then what was saved in the shared library in between is brought over.
 * A move that is stopped (a sign-out, the computer off, a full disk) changes nothing anyone uses: the shared library stays the
 * library until the next sign-in finishes it. A sign-out stops it first (gf_stop). System health says how it went.
 *
 * Nothing is deleted from the shared library until every account has moved, and then 7 days later (as C:\'s old record): gf_sweep,
 * at a sign-in. What was put there after the last account moved (Guest's: Guest has no home on the disk and still uses the shared
 * folder) is left. An account that never signs in keeps it there.
 *
 * GF_LIST: "ID UID TIME" a line, root's; the uid too, so an account made again under an old name is not taken for a moved one. */
#include <sys/mman.h>
#include <sys/syscall.h>
#define GF_STAGE ".games-fold"
#define GF_LOCK RUN "/games-fold.lock"
#define GF_STATE RUN "/games-fold.json"
#ifndef GF_KEEP   /* (the host test: a few seconds) */
#define GF_KEEP (7 * 86400)
#endif
#ifndef GF_ROOM   /* (the host test's drive is small) */
#define GF_ROOM (256LL << 20)
#endif
#define GF_DEEP 32
#ifndef RENAME_EXCHANGE
#define RENAME_EXCHANGE 2
#endif
#ifndef RENAME_NOREPLACE
#define RENAME_NOREPLACE 1
#endif
static char gf_list[256] = PERSIST "/etc/rudolf/games-fold", gf_shared[256] = "/home/rudolf/Games";

typedef struct { char id[80]; unsigned uid; long long t; } gf_ent;
static int gf_read(gf_ent *e, int max)
{
	char *c = slurp(gf_list, NULL), *sv = NULL; int n = 0;
	for (char *l = c ? strtok_r(c, "\n", &sv) : NULL; l && n < max; l = strtok_r(NULL, "\n", &sv)) {
		memset(&e[n], 0, sizeof e[n]);
		if (sscanf(l, "%79s %u %lld", e[n].id, &e[n].uid, &e[n].t) == 3 && home_acct_ok(e[n].id)) n++;
	}
	free(c); return n;
}
/* the user the account's files belong to: its own, or the desktop's where accounts have none */
static unsigned gf_uid(const char *acct) { unsigned u = au_uid(acct); return u ? u : 1000; }
static int gf_folded(const char *acct)
{
	gf_ent e[AU_MAX]; int n = gf_read(e, AU_MAX); unsigned u = gf_uid(acct);
	for (int i = 0; i < n; i++) if (!strcmp(e[i].id, acct) && e[i].uid == u) return 1;
	return 0;
}
static int gf_mark(const char *acct)
{
	gf_ent e[AU_MAX]; int n = gf_read(e, AU_MAX); str s = {0};
	for (int i = 0; i < n; i++) if (strcmp(e[i].id, acct)) sadd(&s, "%s %u %lld\n", e[i].id, e[i].uid, e[i].t);
	sadd(&s, "%s %u %lld\n", acct, gf_uid(acct), (long long)time(NULL));
	char t[300]; snprintf(t, sizeof t, "%s", gf_list); char *sl = strrchr(t, '/'); if (sl) { *sl = 0; mkdir(t, 0755); }
	snprintf(t, sizeof t, "%s.tmp", gf_list);
	int f = open(t, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0644), ok = f >= 0 && write(f, s.b, s.n) == (ssize_t)s.n && !fsync(f);
	if (f >= 0) close(f);
	free(s.b); if (ok && !rename(t, gf_list)) return 0;
	unlink(t); return -1;
}

/* ---- walking a tree: every folder and plain file below DFD, never through a link, never onto another file system. CB's answer
   other than 0 ends it (a folder is given before what is in it) */
typedef int (*gf_cb)(int dfd, const char *name, const char *rel, const struct stat *st, void *a);
static int gf_walk_at(int dfd, const char *rel, int deep, dev_t dev, gf_cb cb, void *a)
{
	if (deep > GF_DEEP) return 0;
	int f = openat(dfd, ".", O_RDONLY | O_DIRECTORY | O_CLOEXEC); DIR *d = f >= 0 ? fdopendir(f) : NULL; int r = 0; struct dirent *e;
	if (!d) { if (f >= 0) close(f); return 0; }
	while (!r && (e = readdir(d))) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
		struct stat st; if (fstatat(dfd, e->d_name, &st, AT_SYMLINK_NOFOLLOW) || st.st_dev != dev) continue;
		char p[4000]; if (snprintf(p, sizeof p, "%s%s%s", rel, *rel ? "/" : "", e->d_name) >= (int)sizeof p) continue;
		if (S_ISREG(st.st_mode)) r = cb(dfd, e->d_name, p, &st, a);
		else if (S_ISDIR(st.st_mode)) {
			if ((r = cb(dfd, e->d_name, p, &st, a))) break;
			int n = openat(dfd, e->d_name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
			if (n >= 0) { r = gf_walk_at(n, p, deep + 1, dev, cb, a); close(n); }
		}
	}
	closedir(d); return r;
}
static int gf_walk(int root, gf_cb cb, void *a) { struct stat st; return fstat(root, &st) ? 0 : gf_walk_at(root, "", 0, st.st_dev, cb, a); }
static int gf_any_cb(int d, const char *n, const char *rel, const struct stat *st, void *a) { (void)d; (void)n; (void)rel; (void)a; return S_ISREG(st->st_mode); }
/* (root) everything in the shared library the desktop user's and its group's to read and change (the rudolf group, every account's
   user in it), so each account's user may use it, and copy it: set only where it is not so already (the change time tells gf_sweep
   what came after the last move), by descriptor, never through a link, a plain file only when it has no other name */
static int gf_fix_cb(int d, const char *n, const char *rel, const struct stat *st, void *a)
{
	(void)rel; (void)a; int dir = S_ISDIR(st->st_mode); mode_t want = dir ? 02070 : 0060;
	if (st->st_uid == 1000 && st->st_gid == 1000 && (st->st_mode & want) == want) return 0;
	int f = openat(d, n, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC | (dir ? O_DIRECTORY : 0)); struct stat s;
	if (f >= 0 && !fstat(f, &s) && (dir || (S_ISREG(s.st_mode) && s.st_nlink == 1))) {
		if (fchown(f, 1000, 1000)) {}
		if (fchmod(f, (s.st_mode & 01777) | want)) {}
	}
	if (f >= 0) close(f);
	return 0;
}

/* ---- what the copying child and the one that waits for it share */
/* (put: each file the move put in ~/Games under its own name, as it was then: the only ones the last step may replace) */
#define GF_PUT 200000
typedef struct { ino_t i; struct timespec m; } gf_put;
typedef struct { int n, total, late, beside, nput; long long b, of; char err[200]; gf_put put[GF_PUT]; } gf_sh;
static int gf_was_put(const gf_sh *s, const struct stat *st)
{
	for (int i = 0; i < s->nput; i++) if (s->put[i].i == st->st_ino && s->put[i].m.tv_sec == st->st_mtim.tv_sec && s->put[i].m.tv_nsec == st->st_mtim.tv_nsec) return 1;
	return 0;
}
typedef struct { int src, home, st, games; gf_sh *s; int copied; time_t t0; long long need; } gf_ctx;
static int gf_fail(gf_ctx *c, const char *rel, const char *what)
{
	snprintf(c->s->err, sizeof c->s->err, "%s%.120s%s%s", *rel ? "\"" : "", rel, *rel ? "\" " : "", what); return 1;
}
static int gf_fail_errno(gf_ctx *c, const char *rel) { return errno == ENOSPC || errno == EDQUOT ? gf_fail(c, "", "the disk is full") : gf_fail(c, rel, strerror(errno)); }
static int gf_sum(int f, uint8_t h[32], long long *len)
{
	static uint8_t b[1 << 17]; dsha256 s; dsha256_init(&s); ssize_t n; long long t = 0;
	if (lseek(f, 0, SEEK_SET)) return -1;
	while ((n = read(f, b, sizeof b)) > 0) { dsha256_add(&s, b, (size_t)n); t += n; }
	dsha256_end(&s, h); if (len) *len = t; return n ? -1 : 0;
}
static int gf_open_in(int root, const char *rel)
{
	char last[256]; int pf = home_parent(root, rel, last, sizeof last, 0); if (pf < 0) return -1;
	int f = openat(pf, last, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC), er = errno; close(pf); struct stat st;
	if (f >= 0 && (fstat(f, &st) || !S_ISREG(st.st_mode))) { close(f); f = -1; er = EISDIR; }
	errno = er; return f;
}
/* are the plain files A and B (open) the same bytes? */
static int gf_same(int a, int b)
{
	struct stat x, y; uint8_t h[32], i[32];
	return !fstat(a, &x) && !fstat(b, &y) && x.st_size == y.st_size && !gf_sum(a, h, NULL) && !gf_sum(b, i, NULL) && !memcmp(h, i, 32);
}
/* 1: REL of the shared library is in ROOT as it is there (the stage: its size and time, which are set only once it was read back
   and compared; ~/Games: the bytes) */
static int gf_staged(gf_ctx *c, const char *rel, const struct stat *st)
{
	int f = gf_open_in(c->st, rel); if (f < 0) return 0;
	struct stat x; int ok = !fstat(f, &x) && x.st_size == st->st_size && x.st_mtim.tv_sec == st->st_mtim.tv_sec && x.st_mtim.tv_nsec == st->st_mtim.tv_nsec;
	close(f); return ok;
}
static int gf_merged(gf_ctx *c, int d, const char *name, const char *rel)
{
	if (c->games < 0) return 0;
	int g = gf_open_in(c->games, rel); if (g < 0) return 0;
	int s = openat(d, name, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC), same = s >= 0 && gf_same(s, g);
	if (s >= 0) close(s);
	close(g); return same;
}
/* one file of the shared library into the stage: copied, written out, read back, compared, then its time set. 1: an error (said);
   a file that changed or went while it was copied is left for the next pass */
static int gf_copy(gf_ctx *c, int d, const char *name, const char *rel)
{
	static uint8_t b[1 << 17]; char last[256]; struct stat st, en;
	int s = openat(d, name, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
	if (s < 0) return errno == ENOENT ? 0 : gf_fail(c, rel, "could not be read");
	if (fstat(s, &st) || !S_ISREG(st.st_mode)) { close(s); return 0; }
	int pf = home_parent(c->st, rel, last, sizeof last, 1); if (pf < 0) { int er = errno; close(s); errno = er; return gf_fail_errno(c, rel); }
	unlinkat(pf, last, 0);
	int o = openat(pf, last, O_RDWR | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0644), bad = o < 0; long long t = 0; ssize_t n = 0;
	dsha256 hs; uint8_t h[32], back[32]; dsha256_init(&hs);
	while (!bad && (n = read(s, b, sizeof b)) > 0) {
		dsha256_add(&hs, b, (size_t)n); t += n; c->s->b += n;
		for (ssize_t w = 0, k; w < n; w += k) if ((k = write(o, b + w, (size_t)(n - w))) < 0) { if (errno == EINTR) { k = 0; continue; } bad = 1; break; }
	}
	dsha256_end(&hs, h); int er = errno;
	if (!bad && n < 0) { gf_fail(c, rel, "could not be read"); bad = 2; }
	if (!bad && fsync(o)) { bad = 1; er = errno; }
	int moved = !bad && (fstat(s, &en) || en.st_size != st.st_size || en.st_mtim.tv_sec != st.st_mtim.tv_sec || en.st_mtim.tv_nsec != st.st_mtim.tv_nsec || t != st.st_size);
	if (!bad && !moved) {
		long long bl = 0; posix_fadvise(o, 0, 0, POSIX_FADV_DONTNEED);   /* (read back from the disk, not from memory) */
		if (gf_sum(o, back, &bl) || bl != t || memcmp(h, back, 32)) { gf_fail(c, rel, "did not arrive as it was"); bad = 2; }
		struct timespec tv[2] = { { 0, UTIME_OMIT }, st.st_mtim };
		if (!bad && futimens(o, tv)) { bad = 1; er = errno; }
	}
	if (o >= 0) close(o);
	close(s);
	if (bad || moved) unlinkat(pf, last, 0);
	close(pf); c->copied++;
	if (bad == 1) { errno = er; return gf_fail_errno(c, rel); }
	return bad ? 1 : 0;
}
/* (the walks' callbacks, as the account's user) what is still to copy; the copy; what the stage has and the library no longer */
static int gf_need_cb(int d, const char *n, const char *rel, const struct stat *st, void *a)
{
	gf_ctx *c = a; if (!S_ISREG(st->st_mode)) return 0;
	c->s->total++; c->s->of += st->st_size; if (!gf_staged(c, rel, st) && !gf_merged(c, d, n, rel)) c->need += st->st_size;
	return 0;
}
static int gf_copy_cb(int d, const char *n, const char *rel, const struct stat *st, void *a)
{
	gf_ctx *c = a; char in[4100], l[256];
	if (S_ISDIR(st->st_mode)) {
		int t = openat(d, n, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (t < 0) return errno == ENOENT ? 0 : gf_fail(c, rel, "could not be read");   /* (never passed over: what is not copied must not be deleted later) */
		close(t); snprintf(in, sizeof in, "%s/x", rel); int f = home_parent(c->st, in, l, sizeof l, 1); if (f < 0) return gf_fail_errno(c, rel); close(f); return 0; }
	if (gf_staged(c, rel, st)) return 0;
	if (gf_merged(c, d, n, rel)) return 0;
	if (gf_copy(c, d, n, rel)) return 1;
	c->s->n++; return 0;
}
static int gf_prune_cb(int d, const char *n, const char *rel, const struct stat *st, void *a)
{
	gf_ctx *c = a; if (!S_ISREG(st->st_mode)) return 0;
	int f = gf_open_in(c->src, rel); if (f >= 0) close(f); else if (errno == ENOENT) unlinkat(d, n, 0);
	return 0;
}
/* a file of the stage to its place in ~/Games: beside the account's own of that name when they differ. LATE (the last step): in the
   place of the copy the move itself put there, and only of that one, not changed since: the two exchanged, and what came out looked
   at, so a file of the account's own saved at that moment is put back, never lost */
static int gf_place(gf_ctx *c, int d, const char *n, const char *rel, int late)
{
	char last[256]; int pf = home_parent(c->games, rel, last, sizeof last, 1);
	if (pf < 0) return errno == ENOTDIR || errno == ELOOP ? gf_fail(c, rel, "has no place in your Games folder: something else has its folder's name") : gf_fail_errno(c, rel);
	int r = 0;
	if (late && !syscall(SYS_renameat2, d, n, pf, last, RENAME_EXCHANGE)) {
		struct stat o;
		if (!fstatat(d, n, &o, AT_SYMLINK_NOFOLLOW) && S_ISREG(o.st_mode) && gf_was_put(c->s, &o)) { unlinkat(d, n, 0); close(pf); return 0; }
		if (syscall(SYS_renameat2, d, n, pf, last, RENAME_EXCHANGE)) { r = gf_fail_errno(c, rel); close(pf); return r; }
	}
	for (int i = 0; i < 100; i++) {
		char to[256]; const char *dot = strrchr(last, '.'); int bl = dot && dot != last ? (int)(dot - last) : (int)strlen(last);
		if (!i) snprintf(to, sizeof to, "%s", last);
		else { char ad[40]; if (i == 1) snprintf(ad, sizeof ad, " (Emu library)"); else snprintf(ad, sizeof ad, " (Emu library %d)", i);
			int room = 255 - (int)strlen(ad) - (int)strlen(last + bl); if (bl > room) bl = room;
			if (bl < 1 || snprintf(to, sizeof to, "%.*s%s%s", bl, last, ad, strrchr(last, '.') && strrchr(last, '.') != last ? strrchr(last, '.') : "") >= (int)sizeof to) { r = gf_fail(c, rel, "has a name too long to keep beside your own"); break; } }
		if (!syscall(SYS_renameat2, d, n, pf, to, RENAME_NOREPLACE)) {
			struct stat o; if (i) c->s->beside++; else if (!late && c->s->nput < GF_PUT && !fstatat(pf, to, &o, AT_SYMLINK_NOFOLLOW)) { c->s->put[c->s->nput].i = o.st_ino; c->s->put[c->s->nput++].m = o.st_mtim; }
			break; }
		if (errno != EEXIST) { r = gf_fail_errno(c, rel); break; }
		int x = openat(d, n, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC), y = openat(pf, to, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC); struct stat ys;
		int same = x >= 0 && y >= 0 && !fstat(y, &ys) && S_ISREG(ys.st_mode) && gf_same(x, y);
		if (x >= 0) close(x);
		if (y >= 0) close(y);
		if (same) { unlinkat(d, n, 0); break; }
		if (i == 99) r = gf_fail(c, rel, "has too many copies beside it");
	}
	close(pf); return r;
}
static int gf_merge_cb(int d, const char *n, const char *rel, const struct stat *st, void *a)
{
	gf_ctx *c = a;
	if (S_ISDIR(st->st_mode)) { char in[4100], l[256]; snprintf(in, sizeof in, "%s/x", rel); int f = home_parent(c->games, in, l, sizeof l, 1);
		if (f < 0) return gf_fail(c, rel, "has no place in your Games folder: something else has that name");
		close(f); return 0; }
	return gf_place(c, d, n, rel, 0);
}
/* (after the bind) a file saved in the shared library since the last pass began: over the copy the move made, never over a file of
   the account's own (gf_place) */
static int gf_late_cb(int d, const char *n, const char *rel, const struct stat *st, void *a)
{
	gf_ctx *c = a; char l[256]; if (!S_ISREG(st->st_mode) || st->st_ctim.tv_sec < c->t0 - 2 || gf_merged(c, d, n, rel)) return 0;
	if (gf_copy(c, d, n, rel)) return 1;
	int pf = home_parent(c->st, rel, l, sizeof l, 0); if (pf < 0) return 0;
	struct stat x; int r = fstatat(pf, l, &x, AT_SYMLINK_NOFOLLOW) ? 0 : gf_place(c, pf, l, rel, 1); close(pf); if (!r) c->s->late++; return r;
}
/* in the child: the account's user, for good (as fsu_become), low priority, ended with the one that waits for it */
static int gf_become(unsigned uid, pid_t parent)
{
	if (!uid) return -1;
	ld_privfds_close();   /* (1.6.4 Part 11, item 5: nothing of rudolf-launchd's or rudolf-rootd's in the account's child) */
	if (geteuid() == 0) {
		char nm[32]; gid_t g[FSU_MAXG]; int ng = FSU_MAXG, k = 0; struct passwd *pw = getpwuid(uid); gid_t gid = pw ? pw->pw_gid : (gid_t)uid;
		snprintf(nm, sizeof nm, "%s", pw ? pw->pw_name : ""); if (!gid) return -1;
		if (!*nm || getgrouplist(nm, gid, g, &ng) < 0) { ng = 1; g[0] = gid; }
		for (int i = 0; i < ng; i++) if (g[i]) g[k++] = g[i];   /* (never root's group) */
		if (setgroups((size_t)k, g) || setresgid(gid, gid, gid) || setresuid(uid, uid, uid)) return -1;
	}
	if (getuid() != uid || geteuid() != uid || !getgid() || !setresuid(0, 0, 0) || !setuid(0)) return -1;
	if (prctl(PR_SET_PDEATHSIG, SIGKILL) || getppid() != parent) return -1;   /* (after the change of user, which clears it) */
	umask(022); return 0;
}
static int gf_child(const char *acct, unsigned uid, int src, gf_sh *s, time_t *t0, int late, pid_t parent)
{
	if (gf_become(uid, parent)) { snprintf(s->err, sizeof s->err, "the account's own user could not be used"); return 1; }
	gf_ctx c = { .src = src, .home = home_root_fd(acct), .st = -1, .games = -1, .s = s, .t0 = *t0 };
	if (c.home < 0) return gf_fail(&c, "", "the account's folder is not open");
	if (mkdirat(c.home, GF_STAGE, 0700) && errno != EEXIST) return gf_fail_errno(&c, "");
	c.st = openat(c.home, GF_STAGE, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (c.st < 0) return gf_fail(&c, GF_STAGE, "is in the way in your home");
	c.games = openat(c.home, "Games", O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);
	if (c.games < 0 && errno != ENOENT) return gf_fail(&c, "Games", "in your home is not a folder: rename it");
	if (!late) {
		gf_walk(src, gf_need_cb, &c);
		struct statvfs v; long long fr = fstatvfs(c.home, &v) ? 0 : (long long)v.f_bavail * v.f_frsize;
		if (c.need && fr < c.need + GF_ROOM) { snprintf(s->err, sizeof s->err, "%lld MB more free space is needed for it", (c.need + GF_ROOM - fr) / 1048576 + 1); return 1; }
		for (int pass = 0; ; pass++) {
			*t0 = time(NULL); c.copied = 0;
			if (gf_walk(src, gf_copy_cb, &c)) return 1;
			if (!c.copied) break;
			if (pass == 20) return gf_fail(&c, "", "the library keeps changing");
		}
		gf_walk(c.st, gf_prune_cb, &c);
		if (c.games < 0) { if (mkdirat(c.home, "Games", 0755)) return gf_fail_errno(&c, ""); c.games = openat(c.home, "Games", O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (c.games < 0) return gf_fail_errno(&c, ""); }
		if (gf_walk(c.st, gf_merge_cb, &c)) return 1;
	} else { if (c.games < 0 || gf_walk(src, gf_late_cb, &c)) return 1; }
	home_rm_at(c.home, GF_STAGE); fsync(c.games); fsync(c.home);
	return 0;
}

/* ---- the bind: the account's Games over /home/rudolf/Games */
static int gf_bound(const char *acct)
{
	int d = home_root_fd(acct); if (d < 0) return 0;
	struct stat a, b; int ok = !fstatat(d, "Games", &a, AT_SYMLINK_NOFOLLOW) && S_ISDIR(a.st_mode) && !stat(gf_shared, &b) && a.st_dev == b.st_dev && a.st_ino == b.st_ino;
	close(d); return ok;
}
static int gf_bind(const char *acct)
{
	if (home_nobind || gf_bound(acct)) return 0;
	int d = home_root_fd(acct), g = -1; uid_t u = gf_uid(acct);
	if (d >= 0) { if (!mkdirat(d, "Games", 0755)) { if (fchownat(d, "Games", u, u, AT_SYMLINK_NOFOLLOW)) {} } g = openat(d, "Games", O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); close(d); }
	if (g < 0) { health_add("account", "the account %.80s's Games folder could not be its game library: something else of that name is in its home", acct); return -1; }
	umount2(gf_shared, MNT_DETACH | UMOUNT_NOFOLLOW);   /* (one left from a folder that was deleted or renamed) */
	if (!mkdir(gf_shared, 02775)) { if (chown(gf_shared, 1000, 1000)) {} }
	char s[64]; snprintf(s, sizeof s, "/proc/self/fd/%d", g);   /* (the folder itself, whatever its name leads to by now) */
	struct stat t; int r = lstat(gf_shared, &t) || !S_ISDIR(t.st_mode) || mount(s, gf_shared, NULL, MS_BIND, NULL); int er = errno; close(g);
	if (r) health_add("account", "the account %.80s's Games folder could not be its game library (%s)", acct, strerror(er));
	return r ? -1 : 0;
}

/* ---- the shared library deleted, once every account has its own and the last moved 7 days ago; what is newer than that stays */
typedef struct { time_t before; int n; long long b; } gf_sw;
static int gf_sweep_cb(int d, const char *n, const char *rel, const struct stat *st, void *a)
{
	(void)rel; gf_sw *w = a; if (!S_ISREG(st->st_mode) || st->st_ctim.tv_sec >= w->before) return 0;
	if (!unlinkat(d, n, 0)) { w->n++; w->b += st->st_size; }
	return 0;
}
static void gf_rmdirs(int dfd, int deep)
{
	int f = openat(dfd, ".", O_RDONLY | O_DIRECTORY | O_CLOEXEC); DIR *d = f >= 0 ? fdopendir(f) : NULL; struct dirent *e;
	if (!d) { if (f >= 0) close(f); return; }
	while (deep < GF_DEEP && (e = readdir(d))) {
		if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
		int n = openat(dfd, e->d_name, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (n < 0) continue;
		gf_rmdirs(n, deep + 1); close(n); unlinkat(dfd, e->d_name, AT_REMOVEDIR);
	}
	closedir(d);
}
/* when the last account moved, if every one has (else 0) */
static time_t gf_all_moved(void)
{
	au_ent a[AU_MAX]; gf_ent e[AU_MAX]; int n = au_on ? au_read(a, AU_MAX) : 0, m = gf_read(e, AU_MAX), any = 0; long long last = 0;
	for (int i = 0; i < n; i++) {
		if (a[i].retired) continue;
		int k = 0; while (k < m && (strcmp(e[k].id, a[i].id) || e[k].uid != a[i].uid)) k++;
		if (k == m) return 0;
		any = 1; if (e[k].t > last) last = e[k].t;
	}
	return any ? (time_t)last : 0;
}
/* never an account's own folder, whatever is mounted where: SRC is the desktop user's, and none of the accounts' */
static int gf_is_shared(int src)
{
	struct stat s, x; if (fstat(src, &s) || s.st_uid != 1000) return 0;
	DIR *d = opendir(home_root); struct dirent *e; int ok = d != NULL || errno == ENOENT;   /* (no accounts on this disk: none of theirs) */
	while (d && ok && (e = readdir(d))) { if (!home_acct_ok(e->d_name)) continue; int h = home_root_fd(e->d_name); if (h < 0) continue;
		if (!fstatat(h, "Games", &x, AT_SYMLINK_NOFOLLOW) && x.st_dev == s.st_dev && x.st_ino == s.st_ino) ok = 0;
		close(h); }
	if (d) closedir(d);
	return ok;
}
static void gf_sweep(int src)
{
	time_t last = gf_all_moved(); if (!last || time(NULL) < last + GF_KEEP || !gf_is_shared(src)) return;
	gf_sw w = { .before = last }; gf_walk(src, gf_sweep_cb, &w); if (!w.n) return;
	gf_rmdirs(src, 0);
	health_add("account", "the old shared game library was deleted (%d files, %lld MB): every account has had it in its own home for 7 days%s", w.n, w.b / 1048576,
		gf_walk(src, gf_any_cb, NULL) ? "; games added to it since then were left" : "");
}

static void gf_state(const char *st, const gf_sh *s)
{
	str o = {0}; sadd(&o, "{\"state\":\"%s\",\"copied\":%lld,\"of\":%lld", st, s->b < s->of ? s->b : s->of, s->of);
	if (*s->err) { sadd(&o, ",\"why\":"); sjson(&o, s->err); }
	sadd(&o, "}"); char t[] = GF_STATE ".tmp"; unlink(t);
	int f = open(t, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC, 0644); if (f >= 0) { if (write(f, o.b, o.n) < 0) {} close(f); if (rename(t, GF_STATE)) {} }
	free(o.b);
}
/* the one move (or clean-up) there is: a lock of the process that does it, so a sign-out knows whom to stop */
static int gf_lock(void)
{
	int f = open(GF_LOCK, O_RDWR | O_CREAT | O_NOFOLLOW | O_CLOEXEC, 0600); if (f < 0) return -1;
	struct flock l = { .l_type = F_WRLCK, .l_whence = SEEK_SET }; if (fcntl(f, F_SETLK, &l)) { close(f); return -1; }
	return f;
}
static pid_t gf_holder(void)
{
	int f = open(GF_LOCK, O_RDWR | O_NOFOLLOW | O_CLOEXEC); if (f < 0) return 0;
	struct flock l = { .l_type = F_WRLCK, .l_whence = SEEK_SET }; int r = fcntl(f, F_GETLK, &l); close(f);
	return !r && l.l_type != F_UNLCK && l.l_pid > 1 ? l.l_pid : 0;
}
static int gf_wait(pid_t c, const gf_sh *s)
{
	for (int st, i = 0; ; i++) {
		pid_t r = waitpid(c, &st, WNOHANG); if (r == c) return WIFEXITED(st) && !WEXITSTATUS(st) ? 0 : -1;
		if (r < 0 && errno != EINTR) return -1;
		if (s && i % 5 == 0) gf_state("moving", s);
		usleep(200000);
	}
}
static pid_t gf_fork(const char *acct, int src, gf_sh *s, time_t *t0, int late)
{
	pid_t me = getpid(), c = fork(); if (c) return c;
	_exit(gf_child(acct, gf_uid(acct), src, s, t0, late, me));
}
static void gf_move(const char *acct, int src)
{
	struct { gf_sh s; time_t t0; } *m = mmap(NULL, sizeof *m, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS | MAP_NORESERVE, -1, 0); if (m == MAP_FAILED) return;
	time_t t = time(NULL); gf_walk(src, gf_fix_cb, NULL);
	pid_t c = gf_fork(acct, src, &m->s, &m->t0, 0);
	if (c < 0 || gf_wait(c, &m->s) || *m->s.err) {
		if (!*m->s.err) snprintf(m->s.err, sizeof m->s.err, "the copy stopped");
		gf_state("failed", &m->s);
		health_add("account", "the game library could not be moved into the account %.80s's home: %s. It stays where it was; tried again at the next sign-in", acct, m->s.err); return;
	}
	if (gf_mark(acct)) { snprintf(m->s.err, sizeof m->s.err, "the list of moved accounts could not be written"); gf_state("failed", &m->s); health_add("account", "the game library of the account %.80s: %s", acct, m->s.err); return; }
	unlink(GF_STATE);
	if (gf_bind(acct)) return;
	if ((c = gf_fork(acct, src, &m->s, &m->t0, 1)) > 0 && gf_wait(c, NULL)) health_add("account", "games saved while the library moved into the account %.80s's home may be in the old shared library only (%s)", acct, *m->s.err ? m->s.err : "the copy stopped");
	char bs[100] = ""; if (m->s.beside) snprintf(bs, sizeof bs, "; %d kept beside files of its own with the same name", m->s.beside);
	health_add("account", "the game library moved into the account %.80s's home, its Games folder: %d files, %lld MB, %lld s%s", acct, m->s.total, m->s.of / 1048576, (long long)(time(NULL) - t), bs);
}

/* at the end of a sign-in's binds (home_bind, as root): the account's library bound when it has moved; else the move started in the
   background, or, with nothing in the shared library, done at once */
static void gf_start(const char *acct)
{
	if (home_nobind || geteuid()) return;
	unlink(GF_STATE);
	int src = open(gf_shared, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC);   /* (opened before the bind covers it) */
	int have = src >= 0 && gf_walk(src, gf_any_cb, NULL), folded = gf_folded(acct);
	if (!folded && !have) folded = !gf_mark(acct);
	if (folded) gf_bind(acct);
	if (have && (!folded || gf_all_moved())) {
		/* (out of the way, holding nothing it was started with: home_lock's way) */
		int pp[2]; if (pipe2(pp, O_CLOEXEC)) { close(src); return; }
		pid_t c = fork();
		if (!c) {
			if (!fork()) {
				setsid(); int nul = open("/dev/null", O_RDWR); if (nul >= 0) { dup2(nul, 0); dup2(nul, 1); dup2(nul, 2); }
				int s = fcntl(src, F_DUPFD_CLOEXEC, 64), w = fcntl(pp[1], F_DUPFD_CLOEXEC, 64); for (int i = 3; i < 1024; i++) if (i != s && i != w) close(i);
				if (s < 0 || gf_lock() < 0) _exit(0);
				close(w);   /* (locked: the sign-in goes on, and from here a sign-out finds and stops this) */
				if (nice(10)) {}
				syscall(SYS_ioprio_set, 1, 0, 3 << 13);   /* (the disk when nobody else wants it) */
				if (folded) gf_sweep(s); else gf_move(acct, s);
				_exit(0);
			}
			_exit(0);
		}
		if (c > 0) waitpid(c, NULL, 0);
		close(pp[1]); char b; while (read(pp[0], &b, 1) < 0 && errno == EINTR) {}
		close(pp[0]);
	}
	if (src >= 0) close(src);
}
/* before anything of a sign-out: the move stopped (its child ends with it), so that no bind comes after */
static void gf_stop(void)
{
	if (home_nobind) return;
	pid_t p = gf_holder(); if (p && p != getpid()) { kill(p, SIGKILL); for (int i = 0; i < 100 && gf_holder() == p; i++) usleep(20000); }
	unlink(GF_STATE);
}
static void gf_unbind(void) { if (umount2(gf_shared, MNT_DETACH | UMOUNT_NOFOLLOW)) {} }
/* (drives-home games ACCT) the signed-in account's library bound again: its Games folder was deleted or renamed meanwhile */
static int gf_again(const char *acct)
{
	char *cur = slurp(HOME_SESSION, NULL); if (cur) trim(cur); int mine = cur && !strcmp(cur, acct); free(cur);
	if (!mine || !home_acct_ok(acct) || !gf_folded(acct)) return -1;
	return gf_bind(acct);
}

/* ---- for rudolfd's requests (games/..., native/run): the account whose library /home/rudolf/Games is now, its Linux user's name in
   NM; 0: the shared library. A library that lost its bind is bound again first (the drives helper) */
static int gf_mine(char *nm, size_t n)
{
	char s[80]; dlz_sess(s, sizeof s); nm[0] = 0;
	if (!*s || !strcmp(s, "guest") || !home_acct_ok(s) || !gf_folded(s)) return 0;
	if (!gf_bound(s)) {
		if (root_home_fwd()) { const char *av[] = { "drives", "home-games", s, NULL }; char o[200]; root_home_ask(av, NULL, 0, o, sizeof o); } else gf_again(s);
		if (!gf_bound(s)) return -1;   /* (its own, and not there: never the shared one in its place) */
	}
	unsigned u = au_uid(s); if (u) au_name(u, nm, n); else snprintf(nm, n, "rudolf");
	return 1;
}
/* (games/info, the shared library) made where it is missing, step by step and never through a link; its standard folders' owner and modes, and what is in it, right for every account */
static void gf_fix_shared(void)
{
	int f = open(gf_shared, O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC); if (f < 0) return;
	{ struct stat st; if (!fstat(f, &st) && !st.st_uid && fchown(f, 1000, 1000)) {} }   /* (made by root) */
	if (gf_is_shared(f)) {
		static const char *const D[] = { "GB", "NES/Saves", "NES/States", "SNES/Saves", "SNES/States", "DS/Saves", "DS/States", "DC", "N64", "MD/Saves", "MD/States", "PS1/Saves", "PS1/States", "PS1/BIOS", NULL };   /* (as games/info's own library) */
		for (int i = 0; D[i]; i++) { char in[40], l[256]; snprintf(in, sizeof in, "%s/x", D[i]); int d = home_parent(f, in, l, sizeof l, 1); if (d >= 0) close(d); }
		struct stat st; if (!fstat(f, &st) && (st.st_mode & 02070) != 02070 && fchmod(f, (st.st_mode & 01777) | 02070)) {} gf_walk(f, gf_fix_cb, NULL); }
	close(f);
}
static char *gf_move_state(void) { return slurp(GF_STATE, NULL); }
