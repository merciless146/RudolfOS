/* 1.6.4 (docs/plan-1.6.4.md Part 18, item 1): rudolfd's discs/... requests (rudolfd-discs.inc), compiled from rudolfd.c itself
   (main renamed), as formatapi.c. Built with -DRD_ROOT_DIR (the drives helper: the real one, built with -DRR_TEST on the
   test's stand-in tree); run as root, so rudolfd runs the helper itself, as it does without rudolf-rootd.
   discsapi "METHOD what?query"... : each request's status line and body, one per line; then "fds N", the descriptors this
   process has open at the end (a drive handed over and not closed would show).
   (1.6.4 Part 18, item 4) "GET /dsc/ID" (or "LINK", the last discs/link answer's id, "HEAD"/"RANGE" for the method or a
   later range): the stream through disc_stream, its status line and its body's length; the body kept in $DISCSAPI_BODY */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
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
