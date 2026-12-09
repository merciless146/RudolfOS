/* 1.6.4 (docs/plan-1.6.4.md Part 13, items 1 and 2): rudolfd's usb/hold requests, through api() itself, compiled from
   rudolfd.c (main renamed), as freshapi.c. Built with RD_ROOT_DIR (where the devices helper is, so rudolfd asks it).
   usbholdapi RUNDIR "METHOD what?query"... : each request's status line and body, one per line (RUNDIR: the native
   desktop's files, native-locked among them) */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static void one(const char *spec)
{
	struct req r; memset(&r, 0, sizeof r);
	char sp[8192]; snprintf(sp, sizeof sp, "%s", spec);
	char *g = strstr(sp, " !"); if (g) { *g = 0; snprintf(r.fresh, sizeof r.fresh, "%s", g + 2); }
	char *body = strstr(sp, " <"); if (body) { *body = 0; body += 2; }
	char *sp2 = strchr(sp, ' '); if (!sp2) return; *sp2 = 0;
	snprintf(r.method, sizeof r.method, "%s", sp);
	char *q = strchr(sp2 + 1, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "/api/%s", sp2 + 1);
	if (body) { FILE *f = fopen(body, "rb"); if (f) { r.body = malloc(1 << 20); r.blen = fread(r.body, 1, (1 << 20) - 1, f); r.body[r.blen] = 0; fclose(f); } }
	char tf[] = "/tmp/usbholdapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	/* (each request in a process of its own, as rudolfd's connections are: what one remembers is not the next one's) */
	pid_t pid = fork();
	if (pid == 0) { api(&r); _exit(0); }
	int st; waitpid(pid, &st, 0);
	lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t n; size_t tot = 0; char *all = NULL;
	while ((n = read(r.fd, b, sizeof b)) > 0) { all = realloc(all, tot + n + 1); memcpy(all + tot, b, n); tot += n; }
	close(r.fd); if (all) all[tot] = 0;
	char *s = all ? all : ""; char *e = strstr(s, "\r\n"); char *bd = strstr(s, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - s) : 0, s, bd ? bd + 4 : "");
	free(all); free(r.body);
}
int main(int argc, char **argv)
{
	if (argc < 3) return 2;
	snprintf(desk_run, sizeof desk_run, "%s", argv[1]);
	for (int i = 2; i < argc; i++) { one(argv[i]); fflush(stdout); }
	return 0;
}
