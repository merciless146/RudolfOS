/* 1.6.4 (docs/plan-1.6.4.md Part 20, item 2): rudolfd's fs/... requests done as the signed-in account's own Linux user,
   compiled from rudolfd.c itself (main renamed). Each argument is one request, "METHOD what?query[ <body-file]", or:
     unlock ACCT HEX128   the account's folder made (the first time) and opened with that key, as home/unlock does
     lock ACCT            its key taken out again: the folder locked
     ticket ACCT          an administrator's one-time answer for ACCT, as home/admit gives it once the password is right
                          (desk_admin_check is home/admit's own, tested by homeapi_t.sh): "TICKET HEX"
     watch OUT QUERY|- BODY   POST fs/watch with that body over a socket, as a page has it: what comes written to OUT as it comes,
                          "EOF" when the stream ends; stopping this process closes the socket (the window closed). OUT.pid: the stream's
                          own process
   Run inside a private mount namespace (fsuser164_t.sh); FSU_ROOT is the accounts' folder, FSU_MAP the accounts' users,
   FSU_DEBIAN Debian's root, FSU_LS the accounts' record (fs/perm's administrator prompt: fsperm164_t.sh). */
#define main rudolfd_main
#include "../../../sys/rudolfd.c"
#undef main
static void req1(const char *a)
{
	struct req r; memset(&r, 0, sizeof r);
	char sp[4096]; snprintf(sp, sizeof sp, "%s", a);
	char *body = strstr(sp, " <"); if (body) { *body = 0; body += 2; }
	char *w = strchr(sp, ' '); if (!w) return; *w++ = 0; snprintf(r.method, sizeof r.method, "%s", sp);
	char *q = strchr(w, '?'); if (q) { *q = 0; snprintf(r.query, sizeof r.query, "%s", q + 1); }
	if (body) { FILE *f = fopen(body, "rb"); if (f) { r.body = malloc(1 << 20); r.blen = fread(r.body, 1, 1 << 20, f); fclose(f); } }
	char tf[] = "/tmp/fsuser-XXXXXX"; r.fd = mkstemp(tf); unlink(tf);
	if (!strncmp(w, "fs/", 3)) api_fs(&r, w + 3);
	lseek(r.fd, 0, SEEK_SET); static char b[1 << 20]; ssize_t n = read(r.fd, b, sizeof b - 1); close(r.fd); b[n > 0 ? n : 0] = 0;
	char *e = strstr(b, "\r\n"), *bd = strstr(b, "\r\n\r\n"); printf("%.*s|%s\n", e ? (int)(e - b) : 0, b, bd ? bd + 4 : "");
	free(r.body);
}
static void watch1(const char *a)
{
	char out[400], q[2000], bf[400], pf[420]; if (sscanf(a, "%399s %1999s %399s", out, q, bf) != 3) { puts("bad"); return; }
	int sv[2]; if (socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, sv)) return;
	pid_t c = fork();
	if (!c) {
		close(sv[0]); struct req r; memset(&r, 0, sizeof r); r.fd = sv[1]; snprintf(r.method, sizeof r.method, "POST");
		if (strcmp(q, "-")) snprintf(r.query, sizeof r.query, "%s", q);
		FILE *f = fopen(bf, "rb"); if (f) { r.body = malloc(1 << 20); r.blen = fread(r.body, 1, 1 << 20, f); fclose(f); }
		api_fs(&r, "watch"); _exit(0);
	}
	close(sv[1]); snprintf(pf, sizeof pf, "%s.pid", out); FILE *f = fopen(pf, "w"); if (f) { fprintf(f, "%d\n", (int)c); fclose(f); }
	int o = open(out, O_WRONLY | O_CREAT | O_TRUNC, 0644); char b[65536]; ssize_t n;
	while ((n = read(sv[0], b, sizeof b)) > 0) if (write(o, b, n) < 0) break;
	if (write(o, "EOF\n", 4) < 0) {} close(o); waitpid(c, NULL, 0);
}
int main(int argc, char **argv)
{
	const char *v;
	if ((v = getenv("FSU_ROOT"))) snprintf(home_root, sizeof home_root, "%s", v);
	if ((v = getenv("FSU_MAP"))) { snprintf(au_map, sizeof au_map, "%s", v); au_on = 1; }
	if ((v = getenv("FSU_DEBIAN"))) snprintf(fsu_debian, sizeof fsu_debian, "%s", v);
	if ((v = getenv("FSU_LS"))) snprintf(desk_ls, sizeof desk_ls, "%s", v);
	home_nobind = 1;
	for (int i = 1; i < argc; i++) {
		if (!strncmp(argv[i], "unlock ", 7)) {
			char acct[80], hx[200]; unsigned char k[64]; if (sscanf(argv[i] + 7, "%79s %199s", acct, hx) != 2 || strlen(hx) != 128) { puts("bad"); continue; }
			for (int j = 0; j < 64; j++) { unsigned x; sscanf(hx + 2 * j, "%2x", &x); k[j] = (unsigned char)x; }
			char err[200] = ""; int made = 0; int rc = home_unlock(acct, k, 0, err, sizeof err, &made); printf("UNLOCK %d %s\n", rc, err); continue;
		}
		if (!strncmp(argv[i], "lock ", 5)) { int busy = 0, rc = home_lock(argv[i] + 5, &busy); printf("LOCK %d%s\n", rc, busy ? " busy" : ""); continue; }
		if (!strncmp(argv[i], "watch ", 6)) { watch1(argv[i] + 6); continue; }
		if (!strncmp(argv[i], "ticket ", 7)) {
			const char *acct = argv[i] + 7; char m[200], p[400], l[400];
			if (!home_sess_mark(m, sizeof m)) { puts("TICKET none"); continue; }
			mkdir(HOME_ADMIT, 0700); snprintf(p, sizeof p, HOME_ADMIT "/%s.t", acct);
			snprintf(l, sizeof l, "0123456789abcdef0123456789abcdef %lld %s\n", (long long)time(NULL) + 60, m);
			write_str(p, l); chmod(p, 0600); puts("TICKET 0123456789abcdef0123456789abcdef"); continue;
		}
		req1(argv[i]);
	}
	return 0;
}
