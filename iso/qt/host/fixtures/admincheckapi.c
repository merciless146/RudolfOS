/* 1.6.3 (docs/plan-1.6.3.md Part 15, item 7): rudolfd's sys/developer and pkg/key (and Part 12, item 3: install/beside*), compiled from rudolfd.c itself (main
   renamed), as devlinkapi.c. Built with -DRPK_BIN='"FAKE"' (a stand-in rpk).
   admincheckapi LSFILE "METHOD what?query[ <body-file]"... : each request's status line and body, one per line */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static void one(const char *spec)
{
	struct req r; memset(&r, 0, sizeof r);
	char sp[8192]; snprintf(sp, sizeof sp, "%s", spec);
	char *body = strstr(sp, " <"); if (body) { *body = 0; body += 2; }
	char *sp2 = strchr(sp, ' '); if (!sp2) return; *sp2 = 0;
	snprintf(r.method, sizeof r.method, "%s", sp);
	char *q = strchr(sp2 + 1, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "%s", sp2 + 1);
	if (body) { FILE *f = fopen(body, "rb"); if (f) { r.body = malloc(1 << 20); r.blen = fread(r.body, 1, (1 << 20) - 1, f); r.body[r.blen] = 0; fclose(f); } }
	char tf[] = "/tmp/admincheckapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	if (!strcmp(r.path, "sys/developer")) api_sysdev(&r);
	else if (!strncmp(r.path, "pkg/", 4)) api_pkg(&r, r.path + 4);
	else if (!strncmp(r.path, "install/beside", 14)) api_beside(&r, r.path, !strcmp(r.method, "POST"));   /* (1.6.3 Part 12, item 3) */
	else if (!strncmp(r.path, "install/grow", 12)) api_grow(&r, r.path, !strcmp(r.method, "POST"));   /* (1.6.4 Part 9, item 1) */
	else if (!strncmp(r.path, "install/shrink", 14)) api_shrink(&r, r.path, !strcmp(r.method, "POST"));   /* (1.6.4 Part 5, item 2) */
	lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t n; size_t tot = 0; char *all = NULL;
	while ((n = read(r.fd, b, sizeof b)) > 0) { all = realloc(all, tot + n + 1); memcpy(all + tot, b, n); tot += n; }
	close(r.fd); if (all) all[tot] = 0;
	char *st = all ? all : ""; char *e = strstr(st, "\r\n"); char *bd = strstr(st, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - st) : 0, st, bd ? bd + 4 : "");
	free(all); free(r.body);
}
int main(int argc, char **argv)
{
	if (argc < 3) return 2;
	snprintf(desk_ls, sizeof desk_ls, "%s", argv[1]);
	for (int i = 2; i < argc; i++) { if (!strcmp(argv[i], "RECOVERY")) { recovery = 1; continue; } one(argv[i]); }   /* (RECOVERY: this start is Recovery mode, as rudolfd reads it from the start-up's options) */
	return 0;
}
