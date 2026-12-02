/* 1.6.3 (docs/plan-1.6.3.md Part 16): rudolfd's drives/format and drives/format-info, compiled from rudolfd.c itself (main renamed),
   as admincheckapi.c. Built with -DRD_ROOT_DIR (the drives helper: the real one, built with -DRR_TEST on the test's stand-in tree)
   and -DFMT_SYS, -DFMT_ETC, -DFMT_MOUNTS, -DFMT_SWAPS (that tree).
   formatapi "METHOD what?query"... : each request's status line and body, one per line */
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
	char tf[] = "/tmp/formatapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	if (!strncmp(r.path, "drives/format", 13)) api_format(&r, r.path, !strcmp(r.method, "POST"));
	else if (!strcmp(r.path, "job")) api_job(&r);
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
	return 0;
}
