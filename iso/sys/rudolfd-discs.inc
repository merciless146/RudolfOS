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
 * The descriptor is kept only while the request runs; Part 18's reader (item 4) is handed one the same way. */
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
static void api_discs(struct req *r, const char *what, int post)
{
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
