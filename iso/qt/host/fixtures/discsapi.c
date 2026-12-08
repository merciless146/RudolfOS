/* 1.6.4 (docs/plan-1.6.4.md Part 18, item 1): rudolfd's discs/... requests (rudolfd-discs.inc), compiled from rudolfd.c itself
   (main renamed), as formatapi.c. Built with -DRD_ROOT_DIR (the drives helper: the real one, built with -DRR_TEST on the
   test's stand-in tree); run as root, so rudolfd runs the helper itself, as it does without rudolf-rootd.
   discsapi "METHOD what?query"... : each request's status line and body, one per line; then "fds N", the descriptors this
   process has open at the end (a drive handed over and not closed would show) */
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
	char tf[] = "/tmp/discsapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	if (!strncmp(r.path, "discs/", 6)) api_discs(&r, r.path + 6, !strcmp(r.method, "POST"));
	lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t n; size_t tot = 0; char *all = NULL;
	while ((n = read(r.fd, b, sizeof b)) > 0) { all = realloc(all, tot + n + 1); memcpy(all + tot, b, n); tot += n; }
	close(r.fd); if (all) all[tot] = 0;
	char *st = all ? all : ""; char *e = strstr(st, "\r\n"); char *bd = strstr(st, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - st) : 0, st, bd ? bd + 4 : "");
	free(all);
}
int main(int argc, char **argv)
{
	for (int i = 1; i < argc; i++) one(argv[i]);
	int k = 0; for (int f = 3; f < 1024; f++) if (fcntl(f, F_GETFD) >= 0) k++;
	printf("fds %d\n", k);
	return 0;
}
