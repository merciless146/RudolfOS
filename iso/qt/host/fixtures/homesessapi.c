/* 1.6.3 (docs/plan-1.6.3.md Part 25): rudolfd's home/* requests with an account signed in, compiled from rudolfd.c itself (main
   renamed), as homeapi.c and admincheckapi.c are. homesessapi ROOT LSFILE "METHOD what?query[ <body-file]"...: each request's status
   line and body, one per line. ROOT is the accounts' folder, LSFILE the page's accounts (fixtures/deskls.js).
   "DLD ACCT" prints whether the downloads store gives ACCT a folder (dl_acct_dir: 1 or 0). Run as root in a private mount namespace. */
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
	if (!strcmp(r.method, "DLD")) { char o[400]; printf("DLD %d\n", dl_acct_dir(sp2 + 1, o, sizeof o)); return; }
	char *q = strchr(sp2 + 1, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "%s", sp2 + 1);
	if (body) { FILE *f = fopen(body, "rb"); if (f) { r.body = malloc(1 << 20); r.blen = fread(r.body, 1, (1 << 20) - 1, f); r.body[r.blen] = 0; fclose(f); } }
	char tf[] = "/tmp/homesessapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	int post = !strcmp(r.method, "POST");
	dl_store_state();
	if (!strcmp(r.path, "home")) api_home(&r, "", post); else api_home(&r, r.path + 5, post);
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
	snprintf(home_root, sizeof home_root, "%s", argv[1]); snprintf(desk_ls, sizeof desk_ls, "%s", argv[2]);
	home_nobind = 1; home_uid = 1000;
	for (int i = 3; i < argc; i++) one(argv[i]);
	return 0;
}
