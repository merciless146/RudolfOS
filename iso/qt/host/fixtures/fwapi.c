/* 1.6.3 (docs/plan-1.6.3.md Part 32): rudolfd's firmware list (rudolfd-fw.inc), compiled from rudolfd.c itself with
   RD_ROOT_DIR (the fwupd helper there, built with a stand-in fwupdtool). No rudolf-rootd: rudolfd runs the helper itself,
   as root, as it does without one.
   fwapi CACHE LOCK "METHOD what?query"...: each request's status line and body, one per line ("STATUS|BODY"). */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static void one(const char *spec)
{
	struct req r; memset(&r, 0, sizeof r);
	char sp[4096]; snprintf(sp, sizeof sp, "%s", spec);
	char *sp2 = strchr(sp, ' '); if (!sp2) return; *sp2 = 0;
	snprintf(r.method, sizeof r.method, "%s", sp);
	char *q = strchr(sp2 + 1, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "%s", sp2 + 1);
	char tf[] = "/tmp/fwapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	int post = !strcmp(r.method, "POST");
	if (!strncmp(r.path, "fw/", 3)) api_fw(&r, r.path + 3, post); else reply_err(r.fd, 404, "not a firmware request");
	lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t n; size_t tot = 0; char *all = NULL;
	while ((n = read(r.fd, b, sizeof b)) > 0) { all = realloc(all, tot + n + 1); memcpy(all + tot, b, n); tot += n; }
	close(r.fd); if (all) all[tot] = 0;
	char *st = all ? all : ""; char *e = strstr(st, "\r\n"); char *bd = strstr(st, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - st) : 0, st, bd ? bd + 4 : "");
	fflush(stdout); free(all);
}
int main(int argc, char **argv)
{
	if (argc < 3) return 2;
	snprintf(fw_cache, sizeof fw_cache, "%s", argv[1]); snprintf(fw_lockp, sizeof fw_lockp, "%s", argv[2]);
	for (int i = 3; i < argc; i++) one(argv[i]);
	return 0;
}
