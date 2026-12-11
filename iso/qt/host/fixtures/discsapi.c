/* 1.6.4 (docs/plan-1.6.4.md Part 18, item 1): rudolfd's discs/... requests (rudolfd-discs.inc), compiled from rudolfd.c itself
   (main renamed), as formatapi.c. Built with -DRD_ROOT_DIR (the drives helper: the real one, built with -DRR_TEST on the
   test's stand-in tree); run as root, so rudolfd runs the helper itself, as it does without rudolf-rootd.
   discsapi "METHOD what?query"... : each request's status line and body, one per line; then "fds N", the descriptors this
   process has open at the end (a drive handed over and not closed would show).
   (1.6.4 Part 18, item 4) "GET /dsc/ID" (or "LINK", the last discs/link answer's id, "HEAD"/"RANGE" for the method or a
   later range): the stream through disc_stream, its status line and its body's length; the body kept in $DISCSAPI_BODY
   (1.6.4 Part 18, item 4 step 4) with $DISCSAPI_KEYS ("SECS:KEY[:X:Y],..." from the stream's start) the stream goes into a
   socket read by another process, which also sends each key as POST discs/key at its moment (each answer printed as
   "key ..."), and closes the socket $DISCSAPI_SECS seconds after the start, as a page that goes away: the reader must stop */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
#include <sys/wait.h>
static void one(const char *spec)
{
	struct req r; memset(&r, 0, sizeof r);
	char sp[8192]; snprintf(sp, sizeof sp, "%s", spec);
	char *sp2 = strchr(sp, ' '); if (!sp2) return; *sp2 = 0;
	snprintf(r.method, sizeof r.method, "%s", sp);
	char *q = strchr(sp2 + 1, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "%s", sp2 + 1);
	static char last[40];
	if (!strcmp(r.path, "/dsc/LINK")) snprintf(r.path, sizeof r.path, "/dsc/%s", last);
	if (!strcmp(r.method, "RANGE")) { snprintf(r.method, sizeof r.method, "GET"); snprintf(r.range, sizeof r.range, "bytes=100-"); }
	char tf[] = "/tmp/discsapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	if (!strncmp(r.path, "/dsc/", 5) && getenv("DISCSAPI_KEYS")) {
		int sp[2]; socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, sp); close(r.fd);
		double secs = atof(getenv("DISCSAPI_SECS") ? getenv("DISCSAPI_SECS") : "10"); int tmp = r.fd = -1;
		char bf[] = "/tmp/discsapi-body-XXXXXX"; tmp = mkstemp(bf); unlink(bf);
		pid_t rd = fork();
		if (rd == 0) {   /* the page: reads the stream until its time is up, then goes away */
			close(sp[0]); struct timespec t0; clock_gettime(CLOCK_MONOTONIC, &t0);
			for (;;) {
				struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); double el = t.tv_sec - t0.tv_sec + (t.tv_nsec - t0.tv_nsec) / 1e9;
				if (el >= secs) break;
				struct pollfd pf = { sp[1], POLLIN, 0 }; if (poll(&pf, 1, 100) <= 0) continue;
				char b[65536]; ssize_t k = read(sp[1], b, sizeof b); if (k <= 0) break; if (write(tmp, b, (size_t)k) < 0) {}
			}
			close(sp[1]); _exit(0);
		}
		pid_t ks = fork();
		if (ks == 0) {   /* the person: keys at their moments */
			close(sp[0]); close(sp[1]); char ksp[1024]; snprintf(ksp, sizeof ksp, "%s", getenv("DISCSAPI_KEYS")); double at = 0;
			for (char *it = strtok(ksp, ","); it; it = strtok(NULL, ",")) {
				double w = atof(it); char key[16] = "", *c = strchr(it, ':'); if (!c) continue;
				int x = -1, y = -1; sscanf(c + 1, "%15[^:]:%d:%d", key, &x, &y);
				if (w > at) { struct timespec t = { (time_t)(w - at), (long)((w - at - (long)(w - at)) * 1e9) }; nanosleep(&t, NULL); at = w; }
				struct req k2; memset(&k2, 0, sizeof k2); snprintf(k2.method, sizeof k2.method, "POST");
				if (x >= 0) snprintf(k2.query, sizeof k2.query, "link=%s&key=%s&x=%d&y=%d", last, key, x, y); else snprintf(k2.query, sizeof k2.query, "link=%s&key=%s", last, key);
				char kf[] = "/tmp/discsapi-key-XXXXXX"; k2.fd = mkstemp(kf); unlink(kf);
				api_discs(&k2, "key", 1);
				lseek(k2.fd, 0, SEEK_SET); char b[512]; ssize_t n = read(k2.fd, b, sizeof b - 1); b[n > 0 ? n : 0] = 0; close(k2.fd);
				char *e = strstr(b, "\r\n"), *bd = strstr(b, "\r\n\r\n");
				printf("key %s: %.*s|%s\n", key, e ? (int)(e - b) : 0, b, bd ? bd + 4 : ""); fflush(stdout);
			}
			_exit(0);
		}
		close(sp[1]); r.fd = sp[0];
		struct timespec a0, a1; clock_gettime(CLOCK_MONOTONIC, &a0);
		disc_stream(&r, r.path + 5);
		clock_gettime(CLOCK_MONOTONIC, &a1); close(sp[0]);
		waitpid(rd, NULL, 0); waitpid(ks, NULL, 0);
		struct stat st; fstat(tmp, &st); lseek(tmp, 0, SEEK_SET);
		char *all = malloc(st.st_size + 1); ssize_t k = read(tmp, all, st.st_size); all[k > 0 ? k : 0] = 0; close(tmp);
		char *e = strstr(all, "\r\n"), *bd = strstr(all, "\r\n\r\n");
		long bl = bd ? (long)(k - (bd + 4 - all)) : 0; const char *bp = getenv("DISCSAPI_BODY");
		if (bp && bd && bl > 0) { FILE *f = fopen(bp, "wb"); if (f) { fwrite(bd + 4, 1, (size_t)bl, f); fclose(f); } }
		printf("%.*s|%ld bytes|stopped %.1f s after the page went away\n", e ? (int)(e - all) : 0, all, bl, (a1.tv_sec - a0.tv_sec + (a1.tv_nsec - a0.tv_nsec) / 1e9) - secs);
		free(all); return;
	}
	if (!strncmp(r.path, "discs/", 6)) api_discs(&r, r.path + 6, !strcmp(r.method, "POST"));
	if (!strncmp(r.path, "/dsc/", 5)) {
		disc_stream(&r, r.path + 5);
		struct stat st; fstat(r.fd, &st); lseek(r.fd, 0, SEEK_SET);
		char *all = malloc(st.st_size + 1); ssize_t k = read(r.fd, all, st.st_size); all[k > 0 ? k : 0] = 0; close(r.fd);
		char *e = strstr(all, "\r\n"), *bd = strstr(all, "\r\n\r\n"), *ct = strstr(all, "Content-Type: ");
		long bl = bd ? (long)(k - (bd + 4 - all)) : 0;
		const char *bp = getenv("DISCSAPI_BODY");
		if (bp && bd && bl > 0 && !strncmp(all, "HTTP/1.1 200", 12)) { FILE *f = fopen(bp, "wb"); if (f) { fwrite(bd + 4, 1, (size_t)bl, f); fclose(f); } }
		printf("%.*s|%.*s|%ld bytes\n", e ? (int)(e - all) : 0, all, ct ? (int)strcspn(ct + 14, "\r") : 0, ct ? ct + 14 : "", bl);
		free(all); return;
	}
	lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t n; size_t tot = 0; char *all = NULL;
	while ((n = read(r.fd, b, sizeof b)) > 0) { all = realloc(all, tot + n + 1); memcpy(all + tot, b, n); tot += n; }
	close(r.fd); if (all) all[tot] = 0;
	char *st = all ? all : ""; char *e = strstr(st, "\r\n"); char *bd = strstr(st, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - st) : 0, st, bd ? bd + 4 : "");
	{ const char *u = bd ? strstr(bd, "/dsc/") : NULL; if (u) snprintf(last, sizeof last, "%.32s", u + 5); }
	free(all);
}
int main(int argc, char **argv)
{
	for (int i = 1; i < argc; i++) one(argv[i]);
	int k = 0; for (int f = 3; f < 1024; f++) if (fcntl(f, F_GETFD) >= 0) k++;
	printf("fds %d\n", k);
	return 0;
}
