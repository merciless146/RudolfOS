/* 1.6.4 (docs/plan-1.6.4.md Part 20, item 1's last step: rudolfd-games.inc): the game library in the account's own home, compiled from
   rudolfd.c itself (main renamed), with the binds on. Each argument is one request, "METHOD what?query[ <body-file]" (home/..., fs/...,
   games/...), answered as "STATUS LINE|BODY", or:
     WAIT        until no move is running (at most 30 s): "WAIT done"
     LATE ACCT [REL]   (REL: a file the move is to have put there) the move's last step alone, from /persist/home/rudolf/Games (the shared library under the bind)
     PRELOCK     a lock as another move would hold it, kept by a process that sleeps (a sign-out must stop it): "PRELOCK PID"
   GAPI_ROOT: the accounts' folder; GAPI_MAP: the accounts' users. Root, in a private mount namespace (gamesfold164_t.sh). */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static void one(const char *a)
{
	if (!strcmp(a, "WAIT")) { int i = 0; while (gf_holder() && i++ < 300) usleep(100000); printf("WAIT %s\n", gf_holder() ? "still running" : "done"); return; }
	if (!strcmp(a, "PRELOCK")) { int p[2]; if (pipe(p)) return; pid_t c = fork(); if (!c) { setsid(); for (int i = 0; i < 3; i++) close(i); int l = gf_lock(); if (write(p[1], l >= 0 ? "y" : "n", 1) < 0) {} close(p[1]); for (;;) pause(); } char b; if (read(p[0], &b, 1) < 0) {} printf("PRELOCK %d\n", (int)c); return; }
	if (!strncmp(a, "LATE ", 5)) {   /* (the last step alone: what was saved in the shared library, under the bind, since the copy) */
		struct { gf_sh s; time_t t0; } *m = mmap(NULL, sizeof *m, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0); m->t0 = time(NULL) - 1;
		char who[80], rel[300] = ""; if (sscanf(a + 5, "%79s %299s", who, rel) < 1) return;
		if (*rel) { char f[700]; struct stat st; snprintf(f, sizeof f, "%s/%s/Games/%s", home_root, who, rel); if (!stat(f, &st)) { m->s.put[0].i = st.st_ino; m->s.put[0].m = st.st_mtim; m->s.nput = 1; } }
		int src = open("/persist/home/rudolf/Games", O_RDONLY | O_DIRECTORY | O_CLOEXEC); pid_t c = gf_fork(who, src, &m->s, &m->t0, 1); int r = gf_wait(c, NULL);
		printf("LATE %d late=%d %s\n", r, m->s.late, m->s.err); return;
	}
	struct req r; memset(&r, 0, sizeof r); char sp[8192]; snprintf(sp, sizeof sp, "%s", a);
	char *body = strstr(sp, " <"); if (body) { *body = 0; body += 2; }
	char *w = strchr(sp, ' '); if (!w) return; *w++ = 0; snprintf(r.method, sizeof r.method, "%s", sp);
	char *q = strchr(w, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	snprintf(r.path, sizeof r.path, "%s", w);
	if (body) { FILE *f = fopen(body, "rb"); if (f) { r.body = malloc(1 << 20); r.blen = fread(r.body, 1, 1 << 20, f); fclose(f); } }
	char tf[] = "/tmp/gamesapi-XXXXXX"; r.fd = mkstemp(tf); unlink(tf); dl_store_state();
	if (!strncmp(w, "home/", 5)) api_home(&r, w + 5, !strcmp(r.method, "POST"));
	else if (!strncmp(w, "fs/", 3)) api_fs(&r, w + 3);
	else if (!strncmp(w, "games/", 6)) api_games(&r, w + 6);
	lseek(r.fd, 0, SEEK_SET); static char b[1 << 20]; ssize_t n = read(r.fd, b, sizeof b - 1); close(r.fd); b[n > 0 ? n : 0] = 0;
	char *e = strstr(b, "\r\n"), *bd = strstr(b, "\r\n\r\n"); printf("%.*s|%s\n", e ? (int)(e - b) : 0, b, bd ? bd + 4 : ""); free(r.body);
}
int main(int argc, char **argv)
{
	const char *v; setvbuf(stdout, NULL, _IONBF, 0);
	if ((v = getenv("GAPI_ROOT"))) snprintf(home_root, sizeof home_root, "%s", v);
	if ((v = getenv("GAPI_MAP"))) { snprintf(au_map, sizeof au_map, "%s", v); au_on = 1; }
	home_uid = 1000; live = 0;
	for (int i = 1; i < argc; i++) one(argv[i]);
	return 0;
}
