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
 *   POST discs/link?dev=srN&title=T&chapter=C&audio=A | &track=N
 *                             a link the media player's <video> or <audio> can use: {"ok":true,"url":"/dsc/ID","type"}
 *                             (128 random bits; at most DSC_MAX of them, the oldest let go; gone at the next start)
 *   /dsc/ID                   (no token, as Downloads' /dlf/ links; the desktop's processes only, as the page) the stream:
 *                             a DVD's title as WebM (VP8, Opus), an audio CD's track as WAV, written by the reader straight
 *                             into this connection; read once from the start (no ranges: a new chapter is a new link) */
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
/* the reader run through the drives helper: its answer into out; its first line of errors into why (rc: the status) */
static int disc_reader(const char *const av[], int out, char *why, size_t wn)
{
	int pe[2]; snprintf(why, wn, "the disc could not be read");
	if (pipe2(pe, O_CLOEXEC)) return -1;
	int nul = root_null(), st = root_call(av, nul >= 0 ? nul : 0, out, pe[1]);
	if (nul >= 0) close(nul);
	close(pe[1]);
	char b[400]; ssize_t k = read(pe[0], b, sizeof b - 1); close(pe[0]);
	if (k > 0) {
		b[k] = 0; b[strcspn(b, "\n")] = 0;
		const char *m = !strncmp(b, "refused: ", 9) ? b + 9 : !strncmp(b, "discread: ", 10) ? b + 10 : b;
		if (*m) snprintf(why, wn, "%s", m);
	} else if (st < 0) snprintf(why, wn, "the drives helper could not be reached");
	return st;
}
static void disc_info(struct req *r, const char *dev)
{
	int pf[2]; if (pipe2(pf, O_CLOEXEC)) { reply_err(r->fd, 500, "no pipe"); return; }
	fcntl(pf[1], F_SETPIPE_SZ, 1 << 20);   /* (the whole answer fits: the helper is waited for before it is read) */
	const char *av[] = { "drives", "disc-read", dev, "info", NULL }; char why[400];
	int st = disc_reader(av, pf[1], why, sizeof why); close(pf[1]);
	static char o[1 << 20]; size_t n = 0; ssize_t k;
	while (n < sizeof o - 1 && (k = read(pf[0], o + n, sizeof o - 1 - n)) > 0) n += (size_t)k;
	close(pf[0]); while (n && (o[n - 1] == '\n' || o[n - 1] == '\r')) n--;
	o[n] = 0;
	if (st != 0 || n < 2 || o[0] != '{') { reply_err(r->fd, 409, why); return; }
	if (!strncmp(o, "{\"ok\":false", 11)) { reply(r->fd, 409, "application/json", o, n, NULL); return; }
	reply(r->fd, 200, "application/json", o, n, NULL);
}
static void disc_link(struct req *r, const char *dev)
{
	char *ts = qparam(r->query, "title"), *cs = qparam(r->query, "chapter"), *as = qparam(r->query, "audio"), *ks = qparam(r->query, "track");
	char line[64]; const char *type;
	if (ks && *ks) {
		int k = disc_num(ks, 1, 99); if (k < 0) { reply_err(r->fd, 400, "bad track"); return; }
		snprintf(line, sizeof line, "%s play-cd %d\n", dev, k); type = "audio/wav";
	} else {
		int t = disc_num(ts, 1, 99), c = cs && *cs ? disc_num(cs, 1, 999) : 1, a = as && *as ? disc_num(as, 0, 8) : 0;
		if (t < 0 || c < 0 || a < 0) { reply_err(r->fd, 400, "bad title, chapter or audio track"); return; }
		snprintf(line, sizeof line, "%s play-dvd %d %d %d\n", dev, t, c, a); type = "video/webm";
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
	char dev[8] = "", op[12] = ""; int a1 = 0, a2 = 0, a3 = 0;
	int n = sscanf(l, "%7s %11s %d %d %d", dev, op, &a1, &a2, &a3); free(l);
	char s1[8], s2[8], s3[8]; snprintf(s1, sizeof s1, "%d", a1); snprintf(s2, sizeof s2, "%d", a2); snprintf(s3, sizeof s3, "%d", a3);
	const char *av[8] = { "drives", "disc-read", dev, op, s1, NULL }; const char *type;
	if (!disc_dev_ok(dev)) { reply_err(r->fd, 404, "not found"); return; }
	if (!strcmp(op, "play-cd") && n == 3 && a1 >= 1 && a1 <= 99) type = "audio/wav";
	else if (!strcmp(op, "play-dvd") && n == 5 && a1 >= 1 && a1 <= 99 && a2 >= 1 && a2 <= 999 && a3 >= 0 && a3 <= 8) { av[5] = s2; av[6] = s3; av[7] = NULL; type = "video/webm"; }
	else { reply_err(r->fd, 404, "not found"); return; }
	/* (read from the start only: the page's first request asks bytes=0-, and a seek in the stream cannot be answered) */
	if (r->range[0] && strncmp(r->range, "bytes=0-", 8)) { const char h[] = "HTTP/1.1 416 Range Not Satisfiable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"; send_all(r->fd, h, sizeof h - 1); return; }
	char h[256]; int hl = snprintf(h, sizeof h, "HTTP/1.1 200 OK\r\nContent-Type: %s\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n", type);
	send_all(r->fd, h, (size_t)hl);
	if (!strcmp(r->method, "HEAD")) return;
	char why[400]; int st = disc_reader(av, r->fd, why, sizeof why);
	if (st != 0) fprintf(stderr, "rudolfd: /dsc/: the disc reader stopped (%d): %s\n", st, why);
}
static void api_discs(struct req *r, const char *what, int post)
{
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
