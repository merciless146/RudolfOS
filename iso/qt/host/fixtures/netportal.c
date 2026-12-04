/* 1.6.3 (docs/plan-1.6.3.md Part 24): rudolfd's check for networks that ask you to sign in first (rudolfd-netportal.inc),
   compiled from rudolfd.c itself (main renamed), as formatapi.c.
   netportal check            one check now, as the main loop's would be: the state file afterwards (the child's pid on stderr)
   netportal tick SECONDS     the main loop's tick, every 0.2 s, for SECONDS (the API's files are read as rudolfd reads them)
   netportal "METHOD what?query"...   each request's status line and body, one per line (net/portal, net) */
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
	char tf[] = "/tmp/netportal-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	if (!strcmp(r.path, "net/portal")) api_netportal(&r);
	else if (!strcmp(r.path, "net")) api_net(&r);
	lseek(r.fd, 0, SEEK_SET); char b[1 << 16]; ssize_t n; size_t tot = 0; char *all = NULL;
	while ((n = read(r.fd, b, sizeof b)) > 0) { all = realloc(all, tot + n + 1); memcpy(all + tot, b, n); tot += n; }
	close(r.fd); if (all) all[tot] = 0;
	char *st = all ? all : ""; char *e = strstr(st, "\r\n"); char *bd = strstr(st, "\r\n\r\n");
	printf("%.*s|%s\n", e ? (int)(e - st) : 0, st, bd ? bd + 4 : "");
	free(all);
}
int main(int argc, char **argv)
{
	if (argc > 1 && !strcmp(argv[1], "check")) {
		np_network(np.net, sizeof np.net); np_start(); fprintf(stderr, "child %d\n", (int)np.pid);
		while (np.fd >= 0) { struct pollfd p = { np.fd, POLLIN, 0 }; poll(&p, 1, 1000); netportal_tick(); }
		char *t = slurp(NP_STATE, NULL); printf("%s\n", t ? t : ""); return 0;
	}
	if (argc > 2 && !strcmp(argv[1], "tick")) {
		struct timespec t0, t1; clock_gettime(CLOCK_MONOTONIC, &t0);
		for (;;) { netportal_tick(); while (waitpid(-1, NULL, WNOHANG) > 0) {}   /* (the main loop's reap) */
			clock_gettime(CLOCK_MONOTONIC, &t1); if (t1.tv_sec - t0.tv_sec >= atoi(argv[2])) break;
			struct timespec z = { 0, 200000000 }; nanosleep(&z, NULL); }
		return 0;
	}
	for (int i = 1; i < argc; i++) one(argv[i]);
	return 0;
}
