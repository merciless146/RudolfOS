/* (included by rudolfd.c after rudolfd-trash.inc, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 20,
 * item 4): live updates: the folders open in File Explorer and on the desktop, watched
 *
 *   POST fs/watch[?grant=G], the body one folder a line (at most 32): an answer that stays open, one JSON object a line
 *   (application/x-ndjson), read as it comes:
 *
 *     {"ready":true,"folders":[{"path":P[,"remote":true]}],"refused":[{"path":P,"code":403,"error":W}]}
 *           the first line, once everything is watched: the page lists its folders after it, so nothing falls in between.
 *           "remote": a network share: what this computer changes there is seen, what another one changes is not
 *     {"changed":[{"path":P,"names":["a.txt"]},{"path":Q,"all":true}]}
 *           what was made, saved, renamed, deleted or had its permissions changed in P since the last line (P as the page wrote
 *           it); "all": too much to name, the folder is read again
 *     {"gone":P,"why":"deleted"|"moved"|"unmounted"|"refused"}    P is no longer watched (refused: no longer this account's to read)
 *     {"end":"session"|"released"|"locked"|"again"|"gone"|"error"}    the last line. again: an hour is over, ask anew; gone: no folder left
 *
 *   Another set of folders is another request, and the old one closed after the new one's first line. One page needs one stream,
 *   whatever number of windows it draws: a browser engine holds at most 6 connections to rudolfd, and with all 6 held nothing else is
 *   answered (measured: Chromium 158, WebKitGTK 2.52; Chromium's desktop holds one for events/wait), so at most 3 streams are open
 *   at once on the computer (429: the page then reads its folders again when its window is used, as before). An answer that ends
 *   without an "end" line (rudolfd started again, the account's programs stopped) is "again".
 *
 * Done as the signed-in account's own Linux user, never root (fsu_become, in the request's own process: one process a stream), with
 * the places, the links and the never-shown places exactly fs/list's: each folder is checked as written, as it really is and as
 * opened, and the kernel lets a user watch only what it may read. A hidden name is never sent, nor that something hidden
 * changed. Another account's folder: only with the window's permission (fs/open), as that account's user, in a stream of its own.
 *
 * It ends, by itself, when the window closes (the connection), and at once when the session ends (a sign-out, another sign-in,
 * Guest's end), when the window's permission is released or over, or when that folder is locked: a watch holds the folders'
 * inodes, and an encrypted folder's key is wiped only once nothing does. So rudolfd's own marks for these (RUN's session files, the
 * permission, HOME_KEYS) are set first, as root, and a stream without them is never started. (A sign-out also stops every
 * process of the account's user before it locks the folder: au_session_stop.) No folder is kept open, so a drive can be taken out. */
#include <sys/inotify.h>
#include <sys/file.h>
#define FSW_MAX FSU_MAXP          /* folders in one stream */
#define FSW_STREAMS 3         /* streams on the computer */
#define FSW_NAMES 64          /* names told of one folder at a time; more: "all" */
#define FSW_DIR RUN "/fs-watch"
#ifndef FSW_LIFE
#define FSW_LIFE 3600         /* seconds; then the page asks again (and is checked again) */
#endif
#define FSW_SOON 120          /* ms from a change to its line, so that a save's several steps are one */
#define FSW_APART 500         /* ms between two lines, however much changes */
#define FSW_MASK (IN_CREATE | IN_DELETE | IN_MOVED_FROM | IN_MOVED_TO | IN_CLOSE_WRITE | IN_ATTRIB | IN_DELETE_SELF | IN_MOVE_SELF | IN_ONLYDIR | IN_EXCL_UNLINK)
static char *fsw_path[FSW_MAX]; static int fsw_n;
typedef struct { int wd, dirty, all, nn; dev_t dev; ino_t ino; char *name[FSW_NAMES]; } fsw_t;
static fsw_t fsw[FSW_MAX];

/* the body's folders, into fsw_path (before fsu_setup, which looks at whose they are). 0, or why not */
static const char *fsw_parse(struct req *r)
{
	fsw_n = 0; if (!r->body || !r->blen) return "a folder a line, in the body";
	if (r->blen > 65536 || memchr(r->body, 0, r->blen)) return "too long, or not text";
	char *b = strndup(r->body, r->blen), *sv = NULL; if (!b) return "no memory";
	for (char *l = strtok_r(b, "\n", &sv); l; l = strtok_r(NULL, "\n", &sv)) {
		size_t n = strlen(l); if (n && l[n - 1] == '\r') l[--n] = 0;
		if (!n) continue;
		int had = 0; for (int i = 0; i < fsw_n; i++) if (!strcmp(fsw_path[i], l)) had = 1;
		if (had) continue;
		if (fsw_n >= FSW_MAX) return "too many folders at once";
		fsw_path[fsw_n++] = l;
	}
	return fsw_n ? NULL : "a folder a line, in the body";
}
/* to the page; never held up by one that does not read (5 s, then the stream ends and the page asks again). 0: gone */
static int fsw_send(int fd, str *s)
{
	const char *p = s->b; size_t n = s->n; int ok = 1;
	while (ok && n) {
		ssize_t w = send(fd, p, n, MSG_NOSIGNAL | MSG_DONTWAIT);
		if (w >= 0) { p += w; n -= (size_t)w; continue; }
		if (errno == EINTR) continue;
		struct pollfd pf = { fd, POLLOUT, 0 };
		ok = (errno == EAGAIN || errno == EWOULDBLOCK) && poll(&pf, 1, 5000) > 0;
	}
	free(s->b); memset(s, 0, sizeof *s); return ok;
}
static int fsw_end(int fd, const char *why) { str s = {0}; sadd(&s, "{\"end\":\"%s\"}\n", why); fsw_send(fd, &s); return 0; }
/* one of the computer's streams: a file locked while this process lives. -1: all are taken */
static int fsw_slot(void)
{
	mkdir(FSW_DIR, 0700);
	for (int i = 0; i < FSW_STREAMS; i++) {
		char p[200]; snprintf(p, sizeof p, FSW_DIR "/%d", i);
		int f = open(p, O_RDWR | O_CREAT | O_NOFOLLOW | O_CLOEXEC, 0600); if (f < 0) continue;
		if (!flock(f, LOCK_EX | LOCK_NB)) return f;
		close(f);
	}
	return -1;
}

/* ---- what ends a stream: marked as root, read by the user it becomes (the descriptor only) */
typedef struct { int fd, run, sess, grant, keys; } fsw_ctl_t;
static int fsw_ctl(fsw_ctl_t *c, const char *grant)
{
	c->run = c->sess = c->grant = c->keys = -1;
	if ((c->fd = inotify_init1(IN_CLOEXEC | IN_NONBLOCK)) < 0) return 0;
	if ((c->run = inotify_add_watch(c->fd, RUN, IN_CREATE | IN_DELETE | IN_MOVED_FROM | IN_MOVED_TO | IN_ONLYDIR)) < 0) return 0;
	if (fsu.kind == 1 && (c->sess = inotify_add_watch(c->fd, HOME_SESSION, IN_MODIFY | IN_ATTRIB | IN_MOVE_SELF | IN_DELETE_SELF)) < 0) return 0;
	if (*fsu.other) {
		char p[200]; snprintf(p, sizeof p, FSU_GRANT "/%s", grant);
		if ((c->grant = inotify_add_watch(c->fd, p, IN_ATTRIB | IN_DELETE_SELF | IN_MOVE_SELF)) < 0) return 0;
		mkdir(HOME_KEYS, 0700);
		if ((c->keys = inotify_add_watch(c->fd, HOME_KEYS, IN_DELETE | IN_MOVED_FROM | IN_ONLYDIR)) < 0) return 0;
	}
	return 1;
}
/* why the stream ends now, or NULL */
static const char *fsw_ctl_read(const fsw_ctl_t *c)
{
	char b[8192] __attribute__((aligned(8))); ssize_t n; const char *why = NULL;
	while (!why && (n = read(c->fd, b, sizeof b)) > 0)
		for (char *q = b; !why && q < b + n; ) {
			const struct inotify_event *e = (const struct inotify_event *)q; q += sizeof *e + e->len;
			if (e->mask & IN_Q_OVERFLOW) why = "again";
			else if (c->grant >= 0 && e->wd == c->grant) why = "released";
			else if (c->keys >= 0 && e->wd == c->keys) { if (!e->len || !strcmp(e->name, fsu.other)) why = "locked"; }
			else if (c->sess >= 0 && e->wd == c->sess) why = "session";
			else if (e->wd == c->run && (!e->len || !strcmp(e->name, strrchr(HOME_SESSION, '/') + 1) || !strcmp(e->name, strrchr(GUEST_SESSION, '/') + 1))) why = "session";
		}
	return why;
}
/* when GRANT is over (the clock), or 0 */
static long long fsw_grant_until(const char *g)
{
	char p[200]; snprintf(p, sizeof p, FSU_GRANT "/%s", g); char *c = slurp(p, NULL); if (!c) return 0;
	char *l = strchr(c, '\n'); l = l ? strchr(l + 1, '\n') : NULL; long long u = l ? atoll(l + 1) : 0; free(c); return u;
}

/* ---- the folders */
/* 0 watched; else the status, and why */
static int fsw_add(int in, int i, const char **why)
{
	const char *p = fsw_path[i]; fsw[i].wd = -1;
	*why = "not a place this account can reach"; if (!fsu_ok(p, FSU_RO)) return 403;
	int d = open(p, O_PATH | O_DIRECTORY | O_CLOEXEC); struct stat st;
	if (d < 0) { int no = errno == EACCES || errno == EPERM; *why = no ? "this account may not open that folder" : "no such folder"; return no ? 403 : 404; }
	if (!fsu_fd_ok(d, FSU_RO) || fstat(d, &st)) { close(d); return 403; }
	/* (what was opened and checked, not what its path may be by now; the kernel asks that this user may read it) */
	char l[64]; snprintf(l, sizeof l, "/proc/self/fd/%d", d);
	fsw[i].wd = inotify_add_watch(in, l, FSW_MASK); int e = errno; close(d);
	if (fsw[i].wd < 0) { *why = e == EACCES ? "this account may not open that folder" : e == ENOSPC ? "too many folders are watched on this computer" : "this folder cannot be watched"; return e == EACCES ? 403 : e == ENOSPC ? 429 : 500; }
	fsw[i].dev = st.st_dev; fsw[i].ino = st.st_ino; return 0;
}
/* still that folder, by the same path, and this account's to read: NULL, or why it is gone */
static const char *fsw_still(int i)
{
	struct stat st; if (stat(fsw_path[i], &st) || st.st_dev != fsw[i].dev || st.st_ino != fsw[i].ino) return "moved";
	return fsu_ok(fsw_path[i], FSU_RO) && !fsu_never(&st) && !access(fsw_path[i], R_OK | X_OK) ? NULL : "refused";
}
static int fsw_remote(const char *p)
{
	struct statfs fs; if (fsu_under(p, SHARES_DIR)) return 1;
	if (statfs(p, &fs)) return 0;
	char c[PATH_MAX]; if (realpath(p, c) && (fsu_phone_fs(&fs, c) || fsu_cloud_fs(&fs, c))) return 1;   /* (item 6: a phone says nothing of its own changes; item 8: nor a cloud) */
	unsigned long m = (unsigned long)fs.f_type & 0xffffffffUL;
	return m == 0xFF534D42UL || m == 0xFE534D42UL || m == 0x6969UL || m == 0x517BUL || m == 0x01021997UL;   /* (cifs, smb2, nfs, smb, 9p: as fsut_open) */
}
static void fsw_clear(fsw_t *w) { for (int k = 0; k < w->nn; k++) free(w->name[k]); w->nn = w->dirty = w->all = 0; }
/* NAME changed in folder I: noted, unless fs/list would not name it */
static void fsw_note(int i, const char *name)
{
	fsw_t *w = &fsw[i]; size_t n = strlen(name); static const char TMP[] = ".rudolf-tmp";
	if (!n) { w->dirty = w->all = 1; return; }   /* (the folder itself: its permissions) */
	if (name[0] == '.' || (n >= sizeof TMP - 1 && !strcmp(name + n - (sizeof TMP - 1), TMP))) return;   /* (hidden; a file rudolfd is still writing: its rename is told) */
	char fp[PATH_MAX]; struct stat st; const char *p = fsw_path[i]; size_t l = strlen(p);
	if (snprintf(fp, sizeof fp, "%s%s%s", p, l && p[l - 1] == '/' ? "" : "/", name) >= (int)sizeof fp) return;
	if (!fsu_listed(fp) || (!lstat(fp, &st) && fsu_never(&st))) return;
	w->dirty = 1; if (w->all) return;
	for (int k = 0; k < w->nn; k++) if (!strcmp(w->name[k], name)) return;
	if (w->nn >= FSW_NAMES || !(w->name[w->nn] = strdup(name))) { w->all = 1; return; }
	w->nn++;
}
static long long fsw_ms(void) { return clk_ms(CLOCK_MONOTONIC); }

/* the stream, as the account's user: until the page closes it or something above ends it */
static void fsw_run(int fd, int in, const fsw_ctl_t *c, long long until)
{
	long long due = 0, last = 0; str s = {0};
	for (;;) {
		long long now = fsw_ms(); if (now >= until) { fsw_end(fd, "again"); return; }
		long long t = until - now; if (due) t = due > now ? due - now : 0;
		struct pollfd pf[3] = { { c->fd, POLLIN, 0 }, { fd, POLLRDHUP, 0 }, { in, POLLIN, 0 } };
		if (poll(pf, 3, (int)t) < 0 && errno != EINTR) { fsw_end(fd, "error"); return; }
		if (pf[0].revents) { const char *w = fsw_ctl_read(c); if (w) { fsw_end(fd, w); return; } }
		if (pf[1].revents) return;   /* (the window closed) */
		const char *gone[FSW_MAX] = { 0 };
		if (pf[2].revents & POLLIN) {
			char b[16384] __attribute__((aligned(8))); ssize_t n = read(in, b, sizeof b);
			for (char *q = b; n > 0 && q < b + n; ) {
				const struct inotify_event *e = (const struct inotify_event *)q; q += sizeof *e + e->len;
				for (int i = 0; i < fsw_n; i++) {   /* (a folder by two of its names is one watch) */
					if (fsw[i].wd < 0) continue;
					if (e->mask & IN_Q_OVERFLOW) { fsw[i].dirty = fsw[i].all = 1; continue; }
					if (fsw[i].wd != e->wd) continue;
					if (e->mask & (IN_UNMOUNT | IN_DELETE_SELF | IN_MOVE_SELF | IN_IGNORED)) { if (!gone[i]) gone[i] = e->mask & IN_UNMOUNT ? "unmounted" : e->mask & IN_MOVE_SELF ? "moved" : "deleted"; }
					else fsw_note(i, e->len ? e->name : "");
				}
			}
		} else if (pf[2].revents) { fsw_end(fd, "error"); return; }
		int any = 0; for (int i = 0; i < fsw_n; i++) any |= fsw[i].wd >= 0 && fsw[i].dirty;
		now = fsw_ms(); if (any && !due) due = now + FSW_SOON > last + FSW_APART ? now + FSW_SOON : last + FSW_APART;
		if (due && now >= due) {
			int k = 0;
			for (int i = 0; i < fsw_n; i++) {
				fsw_t *w = &fsw[i]; if (w->wd < 0 || !w->dirty || gone[i]) continue;
				if ((gone[i] = fsw_still(i))) continue;   /* (a folder above it moved, or its permissions: no name of it is told) */
				sadd(&s, "%s{\"path\":", k++ ? "," : "{\"changed\":["); sjson(&s, fsw_path[i]);
				if (w->all) sadd(&s, ",\"all\":true}");
				else { for (int j = 0; j < w->nn; j++) { sadd(&s, "%s", j ? "," : ",\"names\":["); sjson(&s, w->name[j]); } sadd(&s, "]}"); }
				fsw_clear(w);
			}
			if (k) sadd(&s, "]}\n");
			due = 0; last = now;
		}
		int left = 0;
		for (int i = 0; i < fsw_n; i++) {
			if (fsw[i].wd >= 0 && gone[i]) {
				int wd = fsw[i].wd, shared = 0; fsw[i].wd = -1; fsw_clear(&fsw[i]);
				for (int j = 0; j < fsw_n; j++) shared |= fsw[j].wd == wd;
				if (!shared) inotify_rm_watch(in, wd);   /* (a moved one still is; the others are already off: EINVAL) */
				sadd(&s, "{\"gone\":"); sjson(&s, fsw_path[i]); sadd(&s, ",\"why\":\"%s\"}\n", gone[i]);
			}
			left += fsw[i].wd >= 0;
		}
		if (s.n && !fsw_send(fd, &s)) return;
		if (!left) { fsw_end(fd, "gone"); return; }
	}
}

/* the request, after fsu_setup and fsu_di_setup (as root), in the connection's own process, which becomes the account's user for
   good: nothing but the stream is done after it */
static void fsw_watch(struct req *r)
{
	int slot = fsw_slot(); if (slot < 0) { reply_err(r->fd, 429, "too many windows are watching folders: this one shows changes when it is read again"); return; }
	const char *q = qparam(r->query, "grant"); char g[40]; snprintf(g, sizeof g, "%s", q ? q : "");
	fsw_ctl_t c; if (!fsw_ctl(&c, g)) { if (c.fd >= 0) close(c.fd); close(slot); reply_err(r->fd, 500, "folders cannot be watched now"); return; }
	/* (the session and the permission again, now that their end would be seen) */
	char s[80]; dlz_sess(s, sizeof s); int same = fsu.kind == 1 ? !strcmp(s, fsu.acct) : fsu.kind == 2 ? !strcmp(s, "guest") : (!*s || !home_acct_ok(s));
	long long now = fsw_ms(), until = now + FSW_LIFE * 1000LL;
	if (same && *fsu.other) { same = fsu_grant_ok(g, fsu.other) && fsu_unlocked(fsu.other); long long u = now + (fsw_grant_until(g) - (long long)time(NULL)) * 1000; if (u < until) until = u; }
	explicit_bzero(g, sizeof g);
	if (!same) { close(c.fd); close(slot); reply_err(r->fd, 409, "the session changed: ask again"); return; }
	if (fsu_become()) { reply_err(r->fd, 500, "could not act as the account's own user"); close(c.fd); close(slot); return; }
	/* (a process that stays: nothing of rudolfd's left in it but what it uses -- not the API's token, not rudolf-rootd's socket) */
	explicit_bzero(token, strlen(token)); explicit_bzero(r->tok, sizeof r->tok); explicit_bzero(r->query, sizeof r->query); explicit_bzero(r->fresh, sizeof r->fresh);
	for (int i = 3; i < 1024; i++) if (i != r->fd && i != c.fd && i != slot) close(i);
	prctl(PR_SET_NAME, "rudolf-fswatch", 0, 0, 0);
	int in = inotify_init1(IN_CLOEXEC | IN_NONBLOCK), code = 0, k = 0; const char *why = "", *why1 = "";
	if (in < 0) { reply_err(r->fd, 500, "folders cannot be watched now"); return; }
	str a = {0}, b = {0}; int nb = 0;
	for (int i = 0; i < fsw_n; i++) {
		int e = fsw_add(in, i, &why);
		if (!e) { sadd(&a, "%s{\"path\":", k++ ? "," : ""); sjson(&a, fsw_path[i]); sadd(&a, "%s}", fsw_remote(fsw_path[i]) ? ",\"remote\":true" : ""); continue; }
		if (!code) { code = e; why1 = why; }
		sadd(&b, "%s{\"path\":", nb++ ? "," : ""); sjson(&b, fsw_path[i]); sadd(&b, ",\"code\":%d,\"error\":", e); sjson(&b, why); sadd(&b, "}");
	}
	if (!k) { reply_err(r->fd, code, why1); free(a.b); free(b.b); return; }
	str o = {0};
	sadd(&o, "HTTP/1.1 200 OK\r\nContent-Type: application/x-ndjson\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n");
	sadd(&o, "{\"ready\":true,\"folders\":[%s],\"refused\":[%s]}\n", a.b, b.b ? b.b : ""); free(a.b); free(b.b);
	if (fsw_send(r->fd, &o)) fsw_run(r->fd, in, &c, until);
}
