/* 1.6.3 (docs/plan-1.6.3.md Part 33): rudolfd's debian/setup with the starting tools and debian/tools, compiled from rudolfd.c
   itself, run in a private mount namespace (debtools163_t.sh: /run/rudolf a folder of the test's, /usr/bin/rudolf-debian a
   stand-in). debtoolsapi "METHOD what?query[ <body-file]"...: each request's status line and body, one per line. */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static void one(const char *spec)
{
	struct req r; memset(&r, 0, sizeof r);
	char sp[4096]; snprintf(sp, sizeof sp, "%s", spec);
	char *body = strstr(sp, " <"); if (body) { *body = 0; body += 2; }
	char *sp2 = strchr(sp, ' '); if (!sp2) return; *sp2 = 0;
	snprintf(r.method, sizeof r.method, "%s", sp);
	char *q = strchr(sp2 + 1, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "%s", sp2 + 1);
	if (body) { FILE *f = fopen(body, "rb"); if (f) { r.body = malloc(1 << 16); r.blen = fread(r.body, 1, (1 << 16) - 1, f); r.body[r.blen] = 0; fclose(f); } }
	char tf[] = "/tmp/dtapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	if (!strncmp(r.path, "debian/", 7)) api_debian(&r, r.path + 7); else reply_err(r.fd, 404, "not a debian request");
	lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t n; size_t tot = 0; char *all = NULL;
	while ((n = read(r.fd, b, sizeof b)) > 0) { all = realloc(all, tot + n + 1); memcpy(all + tot, b, n); tot += n; }
	close(r.fd); if (all) all[tot] = 0;
	char *st = all ? all : ""; char *e = strstr(st, "\r\n"); char *bd = strstr(st, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - st) : 0, st, bd ? bd + 4 : "");
	fflush(stdout); free(all); free(r.body);
}
int main(int argc, char **argv) { for (int i = 1; i < argc; i++) one(argv[i]); return 0; }
