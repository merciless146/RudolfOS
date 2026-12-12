/* (included by rudolfd.c, not built on its own: hence .inc) ---------- 1.6.4 (docs/plan-1.6.4.md Part 18, item 1): DVD and
 * CD drives and their discs.
 * A disc drive (/dev/srN) is root's and the cdrom group's, and no account is in that group: an account's request reaches a
 * disc only here, through the drives helper's disc-open (rudolf-drives.c), which opens the drive read-only and hands its
 * descriptor back over a socket pair; rudolfd never opens the drive by its name. What is in each drive is told by devplug
 * (udev's events; RUN/discs/srN), and the eject is the "eject" request's (devplug eject: the disc unmounted, then the tray
 * opened).
 *   GET discs                 devplug discs: {"ok":true,"drives":[{"dev","model","usb","media","kind","label","fs","path",
 *                             "bytes","audio","datatracks","boot"}],"ports":[...],"controllers":[...],"atapi","why"}
 *                             (with no drive, "why" says what to check: the HP desktop's report, 2026-12-08)
 *   GET discs/toc?dev=srN     the disc's table of contents: {"ok":true,"dev","first","last","tracks":[{"n","audio","start",
 *                             "frames","seconds"}],"leadout","seconds"} (CD frames, 75 a second); 409 with no disc
 * The descriptor is kept only while the request runs.
 * 1.6.4 (Part 18, item 4): the disc read and played by the confined reader (rudolf-discread.c), which the drives helper's
 * disc-read starts as its own user on the drive (rudolfd never parses a disc, and never starts the reader itself: these
 * requests stay in the narrow confinement, reaching the drive only through rudolf-rootd):
 *   GET discs/info?dev=srN    the reader's account of the disc: a DVD-Video's titles (chapters, angles, length, audio and
 *                             subtitle tracks, the main title, whether it is protected) or an audio CD's tracks (length,
 *                             CD-Text's titles and performers); 409 with why when it can be neither
 *   POST discs/link?dev=srN&title=T&chapter=C&audio=A[&subs=S] | &track=N   (S: the subtitle track, 0 none; 1.6.4 Part 18 step 3)
 *                             a link the media player's <video> or <audio> can use: {"ok":true,"url":"/dsc/ID","type"}
 *                             (128 random bits; at most DSC_MAX of them, the oldest let go; gone at the next start)
 *   /dsc/ID                   (no token, as Downloads' /dlf/ links; the desktop's processes only, as the page) the stream:
 *                             a DVD's title as WebM (VP8, Opus), an audio CD's track as WAV, written by the reader straight
 *                             into this connection; read once from the start (no ranges: a new chapter is a new link)
 * 1.6.4 (Part 18, item 4 step 4): the disc's menus, through libdvdnav in the same reader:
 *   POST discs/link?dev=srN&menu=1   a link to the whole disc played from its start, its menus and all (WebM)
 *   POST discs/key?link=ID&key=K[&x=X&y=Y]   a key for that stream while it plays: K one of up, down, left, right, enter,
 *                             menu, title, back, next, prev, or click/hover with X and Y in thousandths of the picture
 *                             (0-1000); 409 when that link is not playing. The key reaches the running reader as one line
 *                             appended to RUN/dsc/ID.k, a file of rudolfd's own (0600, its run folder) that /dsc/ID made
 *                             when the stream started, hands the reader read-only as its standard input, and removes when
 *                             the stream ends: no pipe, socket or new kind of file, so both requests stay in the narrow
 *                             confinement as they were; the reader reads lines from it and nothing else.
 * 1.6.4 (Part 18, item 6): "DVD playback (libdvdcss)", the Library's rudolf-dvdcss, from the Media Player's "Get it":
 *   GET  discs/playback       {"ok":true,"package":{"offered","installed","version","update","libdvdcss"},"built":{rudolf-dvdcss
 *                             status},"from":"download.videolan.org","job":bool}: what the Library offers (rpk info), whether
 *                             this computer built the library (rudolf-dvdcss status), and whether its job is running
 *   POST discs/playback?op=install|remove   body {"n","p"}: an administrator's name and password, checked here
 *                             (desk_admin_check; also on Part 12's list, rudolfd-fresh.inc), since it adds code every account's
 *                             DVDs run through; then a job ("dvdcss", followed with GET job): install = rpk refresh, then rpk
 *                             install --dvdcss rudolf-dvdcss (or, installed and current, rudolf-dvdcss build again), ending 0
 *                             only once the library is built; remove = rpk remove rudolf-dvdcss (the built library with it).
 *                             The security log says who asked. 409 while another job runs.
 *   Its own line in api(), before the discs/ prefix: it runs programs, so it is never narrow, and the rest of discs/ stays
 *   narrow as before (confinepure.py). */
#include "rudolf-disc.h"
static int disc_dev_ok(const char *d)
{
	if (!d || strncmp(d, "sr", 2) || !d[2] || strlen(d) > 4) return 0;
	for (const char *c = d + 2; *c; c++) if (*c < '0' || *c > '9') return 0;
	return 1;
}
/* the drive's descriptor (read-only) from the drives helper, or -1 with why in err */
static int disc_fd(const char *dev, char *err, size_t en)
{
	int sp[2], pe[2]; snprintf(err, en, "the drive could not be opened");
	if (socketpair(AF_UNIX, SOCK_SEQPACKET | SOCK_CLOEXEC, 0, sp)) return -1;
	if (pipe2(pe, O_CLOEXEC)) { close(sp[0]); close(sp[1]); return -1; }
	const char *av[] = { "drives", "disc-open", dev, NULL };
	int nul = root_null(), st = root_call(av, nul >= 0 ? nul : 0, sp[1], pe[1]);
	if (nul >= 0) close(nul);
	close(sp[1]); close(pe[1]);
	char b[300]; ssize_t k = read(pe[0], b, sizeof b - 1); close(pe[0]);
	if (k > 0) { b[k] = 0; b[strcspn(b, "\n")] = 0; if (!strncmp(b, "refused: ", 9)) memmove(b, b + 9, strlen(b + 9) + 1); }
	int fd = -1;
	if (st == 0) {
		struct pollfd pf = { sp[0], POLLIN, 0 }; char m[4]; int fds[1], nf = 0;
		if (poll(&pf, 1, 2000) == 1 && rr_recv(sp[0], m, sizeof m, fds, &nf, 1) == 1 && m[0] == 'D' && nf == 1) fd = fds[0];
		else for (int i = 0; i < nf; i++) close(fds[i]);
	}
	close(sp[0]);
	if (fd < 0) snprintf(err, en, "%s", k > 0 && *b ? b : st < 0 ? "the drives helper could not be reached" : "the drive could not be opened");
	return fd;
}
#define DSC_DIR RUN "/dsc"
#define DSC_MAX 32
/* a number of 1 to 3 digits within lo..hi, else -1 */
static int disc_num(const char *s, int lo, int hi)
{
	if (!s || !*s || strlen(s) > 3 || strspn(s, "0123456789") != strlen(s)) return -1;
	int v = atoi(s); return v < lo || v > hi ? -1 : v;
}
/* an unnamed file in rudolfd's run folder (never a pipe: rudolfd waits for the helper before it reads, and a pipe that fills
   would stall the reader and this request together); -1 when none can be made */
static int disc_tmp(void)
{
	mkdir(DSC_DIR, 0700);
	int f = open(DSC_DIR, O_TMPFILE | O_RDWR | O_CLOEXEC, 0600);
	if (f >= 0) return f;
	char t[] = DSC_DIR "/.out-XXXXXX"; f = mkostemp(t, O_CLOEXEC); if (f >= 0) unlink(t);
	return f;
}
/* the reader run through the drives helper: its answer into out, its standard input in (-1: nothing); its first line of
   notes into why (rc: the status) */
static int disc_reader(const char *const av[], int in, int out, char *why, size_t wn)
{
	snprintf(why, wn, "the disc could not be read");
	int ef = disc_tmp(); if (ef < 0) return -1;
	int nul = in >= 0 ? -1 : root_null(), st = root_call(av, in >= 0 ? in : nul >= 0 ? nul : 0, out, ef);
	if (nul >= 0) close(nul);
	/* the reason: the helper's refusal, or the reader's last note (it says why it stopped last; the reader writes at most
	   21 notes, so they fit here) */
	char b[8192]; ssize_t k = pread(ef, b, sizeof b - 1, 0); close(ef);
	if (k > 0) {
		b[k] = 0; while (k && (b[k - 1] == '\n' || b[k - 1] == '\r')) b[--k] = 0;
		char *l = strrchr(b, '\n'); l = l ? l + 1 : b;
		const char *m = !strncmp(l, "refused: ", 9) ? l + 9 : !strncmp(l, "discread: ", 10) ? l + 10 : l;
		if (*m) snprintf(why, wn, "%s", m);
	} else if (st < 0) snprintf(why, wn, "the drives helper could not be reached");
	return st;
}
static void disc_info(struct req *r, const char *dev)
{
	int of = disc_tmp(); if (of < 0) { reply_err(r->fd, 500, "no room for the disc's account"); return; }
	const char *av[] = { "drives", "disc-read", dev, "info", NULL }; char why[400];
	int st = disc_reader(av, -1, of, why, sizeof why);
	static char o[1 << 20]; ssize_t n = pread(of, o, sizeof o - 1, 0); close(of);
	if (n < 0) n = 0;
	while (n && (o[n - 1] == '\n' || o[n - 1] == '\r')) n--;
	o[n] = 0;
	if (st != 0 || n < 2 || o[0] != '{') { reply_err(r->fd, 409, why); return; }
	if (!strncmp(o, "{\"ok\":false", 11)) { reply(r->fd, 409, "application/json", o, (size_t)n, NULL); return; }
	reply(r->fd, 200, "application/json", o, (size_t)n, NULL);
}
static void disc_link(struct req *r, const char *dev)
{
	char *ts = qparam(r->query, "title"), *cs = qparam(r->query, "chapter"), *as = qparam(r->query, "audio"), *ks = qparam(r->query, "track"), *ss = qparam(r->query, "subs"), *ms = qparam(r->query, "menu");
	char line[64]; const char *type;
	if (ms && *ms) {
		if (strcmp(ms, "1") || (ts && *ts) || (ks && *ks)) { reply_err(r->fd, 400, "menu=1 alone"); return; }
		snprintf(line, sizeof line, "%s play-menu\n", dev); type = "video/webm";
	} else if (ks && *ks) {
		int k = disc_num(ks, 1, 99); if (k < 0) { reply_err(r->fd, 400, "bad track"); return; }
		snprintf(line, sizeof line, "%s play-cd %d\n", dev, k); type = "audio/wav";
	} else {
		int t = disc_num(ts, 1, 99), c = cs && *cs ? disc_num(cs, 1, 999) : 1, a = as && *as ? disc_num(as, 0, 8) : 0, sb = ss && *ss ? disc_num(ss, 0, 32) : 0;
		if (t < 0 || c < 0 || a < 0 || sb < 0) { reply_err(r->fd, 400, "bad title, chapter, audio or subtitle track"); return; }
		snprintf(line, sizeof line, "%s play-dvd %d %d %d %d\n", dev, t, c, a, sb); type = "video/webm";
	}
	mkdir(DSC_DIR, 0700);
	/* at most DSC_MAX links: the oldest let go */
	DIR *d = opendir(DSC_DIR); char old[80] = ""; time_t ot = 0; int nl = 0;
	for (struct dirent *e; d && (e = readdir(d));) {
		if (strlen(e->d_name) != 32) continue;
		char p[128]; struct stat st; snprintf(p, sizeof p, DSC_DIR "/%s", e->d_name);
		if (stat(p, &st)) continue;
		nl++; if (!old[0] || st.st_mtime < ot) { snprintf(old, sizeof old, "%s", e->d_name); ot = st.st_mtime; }
	}
	if (d) closedir(d);
	if (nl >= DSC_MAX && old[0]) { char p[128]; snprintf(p, sizeof p, DSC_DIR "/%s", old); unlink(p); }
	unsigned char rb[16]; char id[33]; int rf = open("/dev/urandom", O_RDONLY | O_CLOEXEC);
	if (rf < 0 || read(rf, rb, 16) != 16) { if (rf >= 0) close(rf); reply_err(r->fd, 500, "no randomness"); return; }
	close(rf); for (int i = 0; i < 16; i++) sprintf(id + i * 2, "%02x", rb[i]);
	char lf[128]; snprintf(lf, sizeof lf, DSC_DIR "/%s", id);
	if (write_str(lf, line)) { reply_err(r->fd, 500, "the link could not be kept"); return; }
	str s = {0}; sadd(&s, "{\"ok\":true,\"url\":\"/dsc/%s\",\"type\":\"%s\"}", id, type); reply_json(r->fd, &s);
}
/* /dsc/ID: the stream (the desktop's processes only, checked by the caller) */
static void disc_stream(struct req *r, const char *id)
{
	if (strlen(id) != 32 || strspn(id, "0123456789abcdef") != 32) { reply_err(r->fd, 404, "not found"); return; }
	char lf[128]; snprintf(lf, sizeof lf, DSC_DIR "/%s", id);
	char *l = slurp(lf, NULL); if (!l) { reply_err(r->fd, 404, "not found"); return; }
	char dev[8] = "", op[12] = ""; int a1 = 0, a2 = 0, a3 = 0, a4 = 0;
	int n = sscanf(l, "%7s %11s %d %d %d %d", dev, op, &a1, &a2, &a3, &a4); free(l);
	char s1[8], s2[8], s3[8], s4[8]; snprintf(s1, sizeof s1, "%d", a1); snprintf(s2, sizeof s2, "%d", a2); snprintf(s3, sizeof s3, "%d", a3); snprintf(s4, sizeof s4, "%d", a4);
	const char *av[9] = { "drives", "disc-read", dev, op, s1, NULL }; const char *type;
	if (!disc_dev_ok(dev)) { reply_err(r->fd, 404, "not found"); return; }
	int menu = 0;
	if (!strcmp(op, "play-menu") && n == 2) { av[4] = NULL; type = "video/webm"; menu = 1; }
	else if (!strcmp(op, "play-cd") && n == 3 && a1 >= 1 && a1 <= 99) type = "audio/wav";
	else if (!strcmp(op, "play-dvd") && (n == 5 || n == 6) && a1 >= 1 && a1 <= 99 && a2 >= 1 && a2 <= 999 && a3 >= 0 && a3 <= 8 && a4 >= 0 && a4 <= 32) {
		av[5] = s2; av[6] = s3; av[7] = n == 6 ? s4 : NULL; av[8] = NULL; type = "video/webm";
	}
	else { reply_err(r->fd, 404, "not found"); return; }
	/* (read from the start only: the page's first request asks bytes=0-, and a seek in the stream cannot be answered) */
	if (r->range[0] && strncmp(r->range, "bytes=0-", 8)) { const char h[] = "HTTP/1.1 416 Range Not Satisfiable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"; send_all(r->fd, h, sizeof h - 1); return; }
	if (menu) { char kp0[140]; struct stat k0; snprintf(kp0, sizeof kp0, DSC_DIR "/%s.k", id); if (!lstat(kp0, &k0)) { reply_err(r->fd, 409, "that disc's menu is already playing"); return; } }
	char h[256]; int hl = snprintf(h, sizeof h, "HTTP/1.1 200 OK\r\nContent-Type: %s\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n", type);
	send_all(r->fd, h, (size_t)hl);
	if (!strcmp(r->method, "HEAD")) return;
	/* (step 4: the menus' keys: RUN/dsc/ID.k, made empty now, the reader's standard input, read-only; removed at the end) */
	/* (one menu stream per link: a second one while the first plays would take its keys) */
	int kf = -1; char kp[140]; struct stat ks;
	if (menu) {
		snprintf(kp, sizeof kp, DSC_DIR "/%s.k", id);
		int w = open(kp, O_WRONLY | O_CREAT | O_EXCL | O_CLOEXEC | O_NOFOLLOW, 0600);
		if (w < 0 && errno == EEXIST) { fprintf(stderr, "rudolfd: /dsc/: that disc's menu is already playing\n"); return; }
		if (w >= 0) { close(w); kf = open(kp, O_RDONLY | O_CLOEXEC | O_NOFOLLOW); }
		if (kf < 0 || fstat(kf, &ks)) { if (kf >= 0) close(kf); kf = -1; unlink(kp); fprintf(stderr, "rudolfd: /dsc/: the menu's keys could not be kept: played without them\n"); }
	}
	char why[400]; int st = disc_reader(av, kf, r->fd, why, sizeof why);
	if (kf >= 0) {   /* (removed only if it is still this stream's own file) */
		struct stat now; if (!lstat(kp, &now) && now.st_dev == ks.st_dev && now.st_ino == ks.st_ino) unlink(kp);
		close(kf);
	}
	if (st != 0) fprintf(stderr, "rudolfd: /dsc/: the disc reader stopped (%d): %s\n", st, why);
}
/* a number of thousandths, 0 to 1000 (1 to 4 digits), else -1 */
static int disc_thou(const char *s)
{
	if (!s || !*s || strlen(s) > 4 || strspn(s, "0123456789") != strlen(s)) return -1;
	int v = atoi(s); return v > 1000 ? -1 : v;
}
/* POST discs/key?link=ID&key=K[&x=X&y=Y] (step 4): one line appended to the playing menu stream's key file */
static void disc_key(struct req *r)
{
	char *id = qparam(r->query, "link"), *k = qparam(r->query, "key"), *xs = qparam(r->query, "x"), *ys = qparam(r->query, "y");
	static const char *const KEYS[] = { "up", "down", "left", "right", "enter", "menu", "title", "back", "next", "prev", "click", "hover", NULL };
	if (!id || strlen(id) != 32 || strspn(id, "0123456789abcdef") != 32) { reply_err(r->fd, 400, "bad link"); return; }
	int ki = -1; for (int i = 0; k && KEYS[i]; i++) if (!strcmp(k, KEYS[i])) ki = i;
	if (ki < 0) { reply_err(r->fd, 400, "bad key"); return; }
	char line[32]; int pt = !strcmp(k, "click") || !strcmp(k, "hover");
	if (pt) {
		int x = disc_thou(xs), y = disc_thou(ys);
		if (x < 0 || y < 0) { reply_err(r->fd, 400, "x and y: 0 to 1000"); return; }
		snprintf(line, sizeof line, "%s %d %d\n", KEYS[ki], x, y);
	} else if ((xs && *xs) || (ys && *ys)) { reply_err(r->fd, 400, "x and y only with click or hover"); return; }
	else snprintf(line, sizeof line, "%s\n", KEYS[ki]);
	char kp[140]; snprintf(kp, sizeof kp, DSC_DIR "/%s.k", id);
	int w = open(kp, O_WRONLY | O_APPEND | O_CLOEXEC | O_NOFOLLOW | O_NONBLOCK);
	if (w < 0) { reply_err(r->fd, 409, "that disc is not playing from its menu"); return; }
	struct stat st;
	if (fstat(w, &st) || !S_ISREG(st.st_mode)) { close(w); reply_err(r->fd, 409, "that disc is not playing from its menu"); return; }
	if (st.st_size > (4 << 20)) { close(w); reply_err(r->fd, 429, "too many keys"); return; }   /* (a page that sends without end: 4 MB is some 300,000 keys) */
	ssize_t n = write(w, line, strlen(line)); close(w);
	if (n != (ssize_t)strlen(line)) { reply_err(r->fd, 500, "the key could not be passed on"); return; }
	str s = {0}; sadd(&s, "{\"ok\":true}"); reply_json(r->fd, &s);
}
static void api_discs(struct req *r, const char *what, int post)
{
	if (!strcmp(what, "key")) { if (!post) { reply_err(r->fd, 405, "POST (it sends a key)"); return; } disc_key(r); return; }
	if (!strcmp(what, "info") || !strcmp(what, "link")) {
		if (post != !strcmp(what, "link")) { reply_err(r->fd, 405, post ? "GET (a disc is only read)" : "POST (it makes a link)"); return; }
		char *dev = qparam(r->query, "dev");
		if (!disc_dev_ok(dev)) { reply_err(r->fd, 400, "bad disc drive"); return; }
		if (post) disc_link(r, dev); else disc_info(r, dev);
		return;
	}
	if (strcmp(what, "toc")) { reply_err(r->fd, 404, "unknown API"); return; }
	if (post) { reply_err(r->fd, 405, "GET (a disc is only read)"); return; }
	char *dev = qparam(r->query, "dev");
	if (!disc_dev_ok(dev)) { reply_err(r->fd, 400, "bad disc drive"); return; }
	char why[300]; int fd = disc_fd(dev, why, sizeof why);
	if (fd < 0) { reply_err(r->fd, 409, why); return; }
	struct disc_toc t; int rc = disc_toc(fd, &t); close(fd);
	if (rc) { reply_err(r->fd, 409, t.why); return; }
	str s = {0}; sadd(&s, "{\"ok\":true,\"dev\":"); sjson(&s, dev);
	sadd(&s, ",\"first\":%d,\"last\":%d,\"tracks\":[", t.first, t.last);
	for (int i = 0; i < t.count; i++)
		sadd(&s, "%s{\"n\":%d,\"audio\":%s,\"start\":%ld,\"frames\":%ld,\"seconds\":%.2f}", i ? "," : "", t.t[i].n, t.t[i].audio ? "true" : "false", t.t[i].start, t.t[i].frames, t.t[i].frames / 75.0);
	sadd(&s, "],\"leadout\":%ld,\"seconds\":%.2f}", t.leadout, t.leadout / 75.0);
	reply_json(r->fd, &s);
}

/* ---------------------------------------------------------------- (item 6) DVD playback (libdvdcss) */
#include "rudolf-dvdcss.h"   /* (DVDCSS_PKG: the one package of kind dvdcss) */
#ifndef DVDCSS_BIN
#define DVDCSS_BIN "/usr/lib/rudolf/rudolf-dvdcss"   /* (the host test, dvdplay164_t.sh, gives a stand-in) */
#endif
#ifndef DVDCSS_RPK
#define DVDCSS_RPK "/usr/bin/rpk"
#endif
/* the value of rpk info's line KEY ("version    1.4.3-1"), else "" */
static void disc_info_line(const char *o, const char *key, char *v, size_t vn)
{
	v[0] = 0; size_t kl = strlen(key);
	for (const char *l = o; l && *l; l = strchr(l, '\n') ? strchr(l, '\n') + 1 : NULL) {
		if (strncmp(l, key, kl) || (l[kl] != ' ' && l[kl] != '\t')) continue;
		const char *b = l + kl; while (*b == ' ' || *b == '\t') b++;
		size_t n = strcspn(b, "\r\n"); if (n >= vn) n = vn - 1;
		size_t i = 0; for (; i < n; i++) { char c = b[i]; if (!isalnum((unsigned char)c) && !strchr(".-+~_", c)) break; } /* (a version only) */
		memcpy(v, b, i); v[i] = 0; return;
	}
}
static void disc_playback(struct req *r, int post)
{
	if (access(DVDCSS_BIN, X_OK) || access(DVDCSS_RPK, X_OK)) { reply_err(r->fd, 404, "this Rudolf OS cannot build DVD playback (no rudolf-dvdcss or no package manager)"); return; }
	if (!post) {
		char *st = run_out(DVDCSS_BIN " status 2>/dev/null"), *in = run_out(DVDCSS_RPK " info " DVDCSS_PKG " 2>/dev/null");
		if (st) trim(st);
		if (!st || strncmp(st, "{\"ok\":true", 10) || st[strlen(st) - 1] != '}') { free(st); free(in); reply_err(r->fd, 500, "rudolf-dvdcss did not answer"); return; }
		char ver[64], upd[64], dc[64], kind[32]; const char *o = in ? in : "";
		disc_info_line(o, "version", ver, sizeof ver); disc_info_line(o, "update", upd, sizeof upd);
		disc_info_line(o, "dvdcss", dc, sizeof dc); disc_info_line(o, "kind", kind, sizeof kind);
		int offered = ver[0] && !strcmp(kind, "dvdcss"), installed = offered && !strstr(o, "(not installed)");
		char *jn = slurp(RUN "/job.name", NULL); if (jn) trim(jn);
		int job = job_running() && jn && !strcmp(jn, "dvdcss"); free(jn);
		str s = {0}; sadd(&s, "{\"ok\":true,\"package\":{\"offered\":%s,\"installed\":%s,\"version\":", offered ? "true" : "false", installed ? "true" : "false");
		sjson(&s, offered ? ver : ""); sadd(&s, ",\"update\":"); sjson(&s, installed ? upd : ""); sadd(&s, ",\"libdvdcss\":"); sjson(&s, installed ? dc : "");
		sadd(&s, "},\"built\":%s,\"from\":\"download.videolan.org\",\"job\":%s}", st, job ? "true" : "false");
		free(st); free(in); reply_json(r->fd, &s); return;
	}
	const char *op = qparam(r->query, "op"); char o[16]; snprintf(o, sizeof o, "%s", op ? op : "");
	if (strcmp(o, "install") && strcmp(o, "remove")) { reply_err(r->fd, 400, "op is install or remove"); return; }
	char *an = NULL, *ap = NULL, why[200] = "";
	if (r->body && r->blen && r->body[0] == '{') { an = dbody_field(r, "n"); ap = dbody_field(r, "p"); }
	int adm = an && ap && *an && *ap ? desk_admin_check(an, ap, why, sizeof why) : -1;
	dfree_secret(ap);
	if (adm) { free(an); reply_err(r->fd, adm == 429 ? 429 : 403, why[0] ? why : "an administrator's name and password are needed"); return; }
	if (job_running()) { free(an); reply_err(r->fd, 409, "another task is still running"); return; }
	char who[64]; size_t i = 0; for (; an[i] && i < sizeof who - 1; i++) who[i] = (unsigned char)an[i] >= ' ' && an[i] != 0x7f ? an[i] : '_'; who[i] = 0; free(an);
	if (!strcmp(o, "install")) {
		health_add("security", "DVD playback (libdvdcss) installed by %s: its source is fetched from download.videolan.org and built on this computer", who);
		/* the Library's index first (offline, the one it has); installed already and current: built again (a build that failed) */
		start_job("dvdcss", "( " DVDCSS_RPK " refresh; I=$(" DVDCSS_RPK " info " DVDCSS_PKG " 2>/dev/null); "
			"if printf '%s\\n' \"$I\" | grep -qx '(not installed)' || printf '%s\\n' \"$I\" | grep -q '^update '; then " DVDCSS_RPK " install --dvdcss " DVDCSS_PKG " || exit 1; "
			"else " DVDCSS_BIN " build || exit 1; fi; "
			DVDCSS_BIN " status | grep -q '\"installed\":true' || { echo 'DVD playback was not built.'; exit 1; }; echo 'DVD playback is ready.' )");
	} else {
		health_add("security", "DVD playback (libdvdcss) removed by %s", who);
		start_job("dvdcss", "( " DVDCSS_RPK " remove " DVDCSS_PKG " || exit 1; " DVDCSS_BIN " status | grep -q '\"installed\":false' || " DVDCSS_BIN " remove )");
	}
	reply_ok(r->fd, "started");
}
